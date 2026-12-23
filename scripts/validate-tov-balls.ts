// LIVETOV・DEADTOV の小さなファイル（scripts/lib/tovBallsBuild.ts。公開用のビルドが作る）と、それを使う画面の値の照合（検証専用。DESIGN.md 562章）。
// 1) 1試合ずつ: 比較ページと同じ数え方（buildTeamGameBoxTotals）と、試合全体・1Q〜4Q・延長で LIVE・DEAD が一致する
// 2) 試合ログの LIVE・相手の Forced TOV のライブボールと一致する（同じ数）。TOV との差は、分類不能と、公式とスポーツナビの件数の違いだけ
// 3) チームの値: 条件なし・アウェー・前半戦と後半戦・バイウィークの区間・1Q で、比較の表の値と、ランキング・全チームスタッツ（同じ列）・散布図・ベン図の値が、自チーム・相手とも一致する。リーグ平均も出る
// 4) ファイルが無いときは「-」（0にしない）。登録区分・スタッツの条件の一覧に出ない。区間の足し算が合う
import fs from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { DATA_DIR, readAllGames, readJson } from "./lib/storage.ts";
import { buildTovBalls, tovBallSeasons } from "./lib/tovBallsBuild.ts";
import type { StoredGame, TeamGameLog, YahooGamePbp } from "../shared/types.ts";
import { filterByGameType } from "../shared/gameType";
import { buildTeamGameBoxTotals, buildTeamMultiGameBoxTotals } from "../src/lib/playerSeasonBoxscore";
import { buildPeriodRangeOptions } from "../src/lib/periodRange";
import { teamCompareDefs } from "../src/lib/compareShared";
import { filterGameLogs, type SituationalRange } from "../src/lib/situational";
import { buildFreeRows, freeColumns } from "../src/lib/figureTeamFree";
import { buildVennRows, vennColumns } from "../src/lib/figureVennItems";
import { leagueRowOf } from "../src/lib/leagueRow";
import { CLASS_SPLIT_UNAVAILABLE_COLUMN_KEYS } from "../src/lib/teamClassSplit";
import { buildLiveDeadTovColumns, buildMiscColumns, EMPTY_TOTALS, sumTeamGameLogs, type AllTeamsRow, type TeamPerspective } from "../src/lib/teamStatsColumns";
import { venueFilter, type FigureVenue } from "../src/lib/figureVenue";
import { biweekPeriodRange, leagueBiweekPeriods } from "../src/lib/biweekSituation";
import { buildSeasonHalves } from "../src/lib/seasonHalves";
import { sumTeamPeriodTotals } from "../src/lib/teamPeriodTotals";
import { foulColumnsSplit } from "../src/lib/ruleChange";
import { tovBallsBlock, withTovBalls } from "../src/lib/tovBalls";
import { TOV_BALL_ATOMS } from "../src/lib/tovBallsFile";

const KEYS = ["livetov", "deadtov", "livetovpct", "deadtovpct"];
const read = (p: string) => JSON.parse(gunzipSync(fs.readFileSync(p)).toString("utf8"));
let failures = 0;
let checked = 0;
function same(what: string, a: unknown, b: unknown): void {
  checked += 1;
  if (a === b || (typeof a === "number" && typeof b === "number" && Math.abs(a - b) < 1e-9)) return;
  failures += 1;
  if (failures <= 30) console.error(`NG ${what}: ${String(a)} ≠ ${String(b)}`);
}

async function main(): Promise<void> {
  for (const season of tovBallSeasons()) {
    const file = await buildTovBalls(season);
    const games = new Map<string, StoredGame>((await readAllGames(season)).filter((g) => g.gameEndedFlg).map((g) => [String(g.scheduleKey), g]));
    const yahoo = new Map<string, YahooGamePbp["turnovers"]>();
    let gap = 0;
    let unknown = 0;
    for (const [key, g] of games) {
      const y = await readJson<YahooGamePbp>(path.join(DATA_DIR, season, "yahoo", `${key}.json`));
      same(`${season} ${key} ファイルに入っているか`, !!file.games[key], !!y);
      if (!y) continue;
      yahoo.set(key, y.turnovers);
      const periods = Math.max(4, ...g.raw.PlayByPlays.map((e) => e.Period ?? 0));
      const options = buildPeriodRangeOptions(periods);
      for (const [name, atoms] of [["all", [0, 1, 2, 3, 4]], ["q1", [0]], ["q2", [1]], ["q3", [2]], ["q4", [3]], ["ot", [4]]] as [string, number[]][]) {
        const option = name === "all" ? undefined : options.find((o) => o.value === name);
        if (name !== "all" && !option) continue;
        const box = buildTeamGameBoxTotals(g, true, option, y.turnovers, true, true);
        [box.own, box.opp].forEach((c, side) => {
          const row = file.games[key]![side as 0 | 1];
          const sum = (kind: number) => atoms.reduce((s, a) => s + row[a * 3 + kind]!, 0);
          same(`${season} ${key} ${name} ${side} LIVE`, sum(0), c.liveTov);
          same(`${season} ${key} ${name} ${side} DEAD`, sum(1), c.deadTov);
          if (name === "all") {
            unknown += sum(2);
            if (c.tov !== c.liveTov + c.deadTov) gap += 1;
            const clutch = [0, 1, 2].reduce((s, k) => s + row[TOV_BALL_ATOMS.indexOf("clutch") * 3 + k]!, 0);
            if (clutch > sum(0) + sum(1) + sum(2)) same(`${season} ${key} クラッチが試合全体より多い`, clutch, 0);
          }
        });
      }
    }

    // チームの値（ランキング・全チームスタッツ・図解の列は同じ関数から）
    const dir = path.join(DATA_DIR, season);
    const rawTeams = read(path.join(dir, "teams.json.gz"));
    const teams = Array.isArray(rawTeams) ? rawTeams : rawTeams.teams;
    const logs = new Map<string, TeamGameLog[]>(teams.map((t: { teamId: string }) => [t.teamId, read(path.join(dir, "team-games", `${t.teamId}.json.gz`))]));
    for (const list of logs.values())
      for (const g of list) {
        const row = file.games[g.scheduleKey];
        if (!row || !g.forcedTurnovers || !g.turnoversCommitted) continue;
        const [own, opp] = g.isHome ? row : [row[1], row[0]];
        const live = (r: number[]) => [0, 1, 2, 3, 4].reduce((s, a) => s + r[a * 3]!, 0);
        same(`${season} ${g.scheduleKey} 試合ログの LIVE`, live(own), g.turnoversCommitted.live);
        same(`${season} ${g.scheduleKey} Forced TOV のライブボール＝相手の LIVETOV`, live(opp), g.forcedTurnovers.live);
      }
    const dates = [...new Set([...logs.values()].flat().map((g) => g.date))].sort();
    const middle = dates[Math.floor(dates.length / 3)]!;
    const schedule = read(path.join(dir, "schedule.json.gz"));
    const summaries = read(path.join(dir, "games-summary.json.gz"));
    const halves = buildSeasonHalves(season, "premier", summaries, schedule.resultOnlyGames);
    // 試合のあるバイウィークの区間すべて（ランキング・比較ページと同じ区切り。値は期間指定の日付）
    const biweeks = leagueBiweekPeriods(summaries, schedule).filter((p) => dates.some((d) => d >= (p.start ?? "") && (!p.end || d <= p.end)));
    same(`${season} バイウィークの区間があるか`, biweeks.length > 0, true);
    console.log(`${season} バイウィーク: ${biweeks.map((p) => p.label).join("／")}`);
    const gameIndex = read(path.join(dir, "team-game-index.json.gz"));
    const periodSource = { season, file: read(path.join(dir, "team-period-index.json.gz")), gameNo: new Map<string, number>((gameIndex.games.key as string[]).map((k, i) => [k, i])) };
    const q1Option = buildPeriodRangeOptions(4).find((o) => o.value === "q1")!;
    // クラッチタイムは比較の表に材料が無いので、公式のクラッチタイムの TOV（ピリオド別の索引）との差を件数で出す
    const clutch = { tov: 0, file: 0 };
    for (const list of logs.values()) {
      const t = sumTeamPeriodTotals(periodSource, list, "clutch");
      const b = withTovBalls({ ...EMPTY_TOTALS }, file, t.games, "clutch");
      clutch.tov += t.totals.tov;
      clutch.file += b.liveTov + b.deadTov;
    }
    console.log(`${season} クラッチタイム: 公式の TOV ${clutch.tov}・LIVE＋DEAD ${clutch.file}`);
    const cases: { name: string; range: SituationalRange; venue: FigureVenue; period: "all" | "q1" }[] = [
      { name: "1Q", range: { kind: "all" }, venue: "all", period: "q1" },
      { name: "アウェーの1Q", range: { kind: "all" }, venue: "away", period: "q1" },
      { name: "前半戦", range: { kind: "half", half: 1, byGame: halves.bySide } as SituationalRange, venue: "all", period: "all" },
      ...(halves.secondHalfTeamIds.size > 0 ? [{ name: "後半戦", range: { kind: "half", half: 2, byGame: halves.bySide } as SituationalRange, venue: "all" as const, period: "all" as const }] : []),
      { name: "条件なし", range: { kind: "all" }, venue: "all", period: "all" },
      { name: "アウェー", range: { kind: "all" }, venue: "away", period: "all" },
      { name: "期間", range: { kind: "dateRange", start: middle, end: dates[Math.floor(dates.length / 2)]! } as SituationalRange, venue: "all", period: "all" },
      ...biweeks.map((p) => ({ name: `バイウィーク「${p.label}」`, range: biweekPeriodRange(p) as SituationalRange, venue: "all" as const, period: "all" as const })),
    ];
    const foulSplit = foulColumnsSplit([season]);
    for (const c of cases) {
      const q = { category: "premier" as const, range: c.range, gameType: "regular" as const, venue: c.venue, period: c.period, periodSource, tovBalls: file };
      const venn = buildVennRows(teams, logs, q);
      const free = buildFreeRows(teams, logs, null, { ...q, season, seasonTotals: false });
      const league = leagueRowOf(venn);
      for (const perspective of ["own", "opp"] as TeamPerspective[]) {
        const defs = teamCompareDefs("misc", perspective, foulSplit).filter((d) => KEYS.includes(d.key));
        same(`${season} 比較の項目の数`, defs.length, 4);
        const columns = buildLiveDeadTovColumns("perGame", perspective);
        for (const row of venn) {
          const id = row.team.teamId;
          const scoped = filterByGameType(filterGameLogs(logs.get(id)!, { range: c.range, includePlayoffs: true, ...venueFilter(c.venue) }, undefined, undefined, undefined, undefined, "premier"), "regular");
          same(`${season} ${c.name} ${id} 試合数`, scoped.length, row.gamesPlayed);
          const entries = scoped.flatMap((g) => (games.has(g.scheduleKey) ? [{ game: games.get(g.scheduleKey)!, isHome: g.isHome }] : []));
          const boxTotals = buildTeamMultiGameBoxTotals(entries, new Map(entries.map((e) => [e.game.scheduleKey, yahoo.get(String(e.game.scheduleKey)) ?? []])), true, true, ...(c.period === "q1" ? [q1Option] : []))!;
          const item = { key: "slot0", label: id, boxTotals, gamesCount: scoped.length, logTotals: { totals: sumTeamGameLogs(scoped), games: scoped.length, classPoints: null } };
          const freeRow = free.rows.find((r) => r.teamId === id)!;
          for (const def of defs) {
            const text = def.format(item);
            same(`${season} ${c.name} ${id} ${perspective} ${def.key} 列`, columns.find((x) => x.key === def.key)!.format!(row), text);
            same(`${season} ${c.name} ${id} ${perspective} ${def.key} 散布図`, freeColumns("misc", perspective, "perGame", season).find((x) => x.key === def.key)!.text(freeRow), text);
            same(`${season} ${c.name} ${id} ${perspective} ${def.key} ベン図`, vennColumns("misc", perspective, season).find((x) => x.key === def.key)!.format!(row), text);
          }
        }
        for (const col of columns) same(`${season} ${c.name} ${perspective} ${col.key} リーグ平均が出るか`, Number.isFinite(Number(col.sortValue(league!))), true);
      }
    }
    console.log(`${season}: ${Object.keys(file.games).length}試合。TOV と LIVE＋DEAD が合わないチーム×試合 ${gap}・分類不能 ${unknown}件`);
  }

  // ファイルが無いとき・ほかの表
  const empty: AllTeamsRow = { team: { teamId: "x", teamName: "" }, gamesPlayed: 3, wins: 0, losses: 0, totals: withTovBalls({ ...EMPTY_TOTALS, tov: 30, fga: 200, fta: 50, oppTov: 30, oppFga: 200, oppFta: 50 }, null, [], "all") };
  for (const p of ["own", "opp", "diff"] as TeamPerspective[]) for (const col of buildLiveDeadTovColumns("perGame", p)) same(`記録が無いとき ${p} ${col.key}`, col.format!(empty), "-");
  for (const key of KEYS) {
    same(`登録区分では「-」 ${key}`, CLASS_SPLIT_UNAVAILABLE_COLUMN_KEYS.has(key), true);
    same(`対戦相手別などの Misc には入れない ${key}`, buildMiscColumns("perGame", "own", true, true).some((c) => c.key === key), false);
  }
  same("2022-23 は選べない", !!tovBallsBlock("2022-23", "premier"), true);
  same("B.ONE は選べない", !!tovBallsBlock("2026-27", "one"), true);
  same("2023-24 は選べる", tovBallsBlock("2023-24", "premier"), undefined);
  if (failures > 0) {
    console.error(`validate-tov-balls: NG ${failures}件（${checked}件中）`);
    process.exit(1);
  }
  console.log(`validate-tov-balls: OK（${checked}件）`);
}
main();
