// 2026-27以降だけの表に出す TF（TF1＋TF2）の検証（検証専用。`npm run build:data` のあとに実行する。validate:all に自動で入る）。DESIGN.md 604章。
//
// 確かめること:
//  1. 列: 2026-27以降だけの表は TF・TF1・TF2・FLAG・DISR・DQFOUL の並びで UFOUL が無い。2025-26以前を含む表は UFOUL・TF・DQFOUL だけで、並びが今までどおり
//  2. 値（2026-27以降・両リーグ）: TF1＋TF2＝TF が、選手の全試合・チームの全試合（自チーム・相手）・シーズン合計の列の表示（合計。自チーム／opp／+/-）・
//     ピリオド別の索引（区間ごと）・登録区分別・試合詳細（選手・TEAM / COACHES・チーム合計。試合全体と各Q）で一致する。選手の TF は区間を足すと試合全体と一致する
//  3. 条件の後片付け: シーズンを替えても TF は外れず、TF1・TF2・FLAG・DISR・UFOUL は今までどおり外れる。TF の前シーズン比較は選べる
// 使い方: npm run validate:tf-total。1つでも食い違いがあれば終了コード1
import path from "node:path";
import { readdirSync } from "node:fs";
import { DATA_DIR, readAllGames, readJson } from "./lib/storage.ts";
import type { PlayerGameLog, TeamGameLog, TeamSummary } from "../shared/types.ts";
import type { PlayerGameIndexFile, TeamGameIndexFile } from "../shared/gameIndex.ts";
import { PERIOD_ATOMS, PERIOD_GAME_ATOMS, type PlayerPeriodIndexFile, type TeamPeriodIndexFile } from "../shared/periodIndex.ts";
import { gamePeriodScores } from "../shared/gamePeriods.ts";
import { boxscoreColumnsFor, buildBoxscoreTeamData, gameDetailColumnsFor } from "../src/components/BoxscoreTable";
import { foulKeyVisible, isMixedTableTf } from "../src/lib/foulColumns";
import { buildPeriodRangeOptions } from "../src/lib/periodRange";
import { seasonBoxColumnsFor } from "../src/lib/playerColumnsView";
import { buildSeasonBoxscoreCtx, EMPTY_TEAM_TOTALS, sumPlayerGameLogs } from "../src/lib/playerSeasonBoxscore";
import { foulColumnsSplit } from "../src/lib/ruleChange";
import { buildPeriodCtxForLogs, type SeasonPeriodSource } from "../src/lib/seasonPeriod";
import { viewPlayerGameIndex, viewTeamGameIndex } from "../src/lib/gameIndex";
import { viewPlayerPeriodIndex } from "../src/lib/periodIndex";
import { GAME_FLAG_SHORT } from "../shared/gameIndex.ts";
import { compareUnsupportedReason } from "../src/lib/seasonCompare";
import { dropUnavailableFoulConditions } from "../src/lib/seasonFilterCleanup";
import { teamGameTableColumnsFor } from "../src/lib/teamBoxscoreColumns";
import { buildClassFoulSplit, buildClassSplitSource, sumClassTotals } from "../src/lib/teamClassSplit";
import { sumTeamPeriodTotals, type TeamPeriodSource } from "../src/lib/teamPeriodTotals";
import { buildMiscColumns, sumTeamGameLogs, type AllTeamsRow, type TeamPerspective, type TeamTotals } from "../src/lib/teamStatsColumns";
import { playerCompareDefs } from "../src/lib/playerCompareExtra";
import { teamCompareDefs } from "../src/lib/compareShared";

let failures = 0;
const bad = (m: string) => {
  failures += 1;
  if (failures <= 60) console.log(`NG ${m}`);
};
const eq = (label: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) !== JSON.stringify(want)) bad(`${label}: ${JSON.stringify(got)} ≠ ${JSON.stringify(want)}`);
};

const FOUL_KEYS = new Set(["tf", "tf1", "tf2", "flag", "disr", "ufoul", "dqfoul"]);
const foulOrder = (cols: readonly { key: string }[]) => cols.map((c) => c.key).filter((k) => FOUL_KEYS.has(k));
const NEW_ORDER = ["tf", "tf1", "tf2", "flag", "disr", "dqfoul"];
const PERSPECTIVES: TeamPerspective[] = ["own", "opp", "diff"];

// ---- 1. 列 ----
for (const [label, build, oldOrder] of [
  ["選手の表", (split: boolean) => seasonBoxColumnsFor("misc", split), ["ufoul", "dqfoul", "tf"]],
  ["ボックススコア", (split: boolean) => boxscoreColumnsFor("misc", split), ["ufoul", "dqfoul", "tf"]],
  ["試合詳細", (split: boolean) => gameDetailColumnsFor("misc", split), ["ufoul", "dqfoul", "tf"]],
  ["チームの試合の表", (split: boolean) => teamGameTableColumnsFor("misc", split), ["ufoul", "dqfoul", "tf"]],
  ["選手の比較", (split: boolean) => playerCompareDefs("misc", split), ["ufoul", "dqfoul", "tf"]],
  ...PERSPECTIVES.flatMap((p) => [
    [`全チームの表 ${p}`, (split: boolean) => buildMiscColumns("perGame", p, true, split), ["tf", "ufoul", "dqfoul"]],
    [`チームの比較 ${p}`, (split: boolean) => teamCompareDefs("misc", p, split), ["ufoul", "dqfoul", "tf"]],
  ]),
] as [string, (split: boolean) => readonly { key: string; higherIsBetter?: boolean }[], string[]][]) {
  eq(`${label}（2026-27以降だけ）の並び`, foulOrder(build(true)), NEW_ORDER);
  eq(`${label}（2025-26以前を含む）の並び`, foulOrder(build(false)), oldOrder);
  const dir = (k: string) => build(true).find((c) => c.key === k)?.higherIsBetter;
  eq(`${label}: TF の向きが TF1 と同じ`, dir("tf"), dir("tf1"));
}

// ---- 3. 条件の後片付け ----
const keysAfter = (season: string) => {
  const conditions = [...FOUL_KEYS].map((key) => ({ key, op: "gte", value: "1" }));
  const state = { match: "all", conditions } as unknown as Parameters<typeof dropUnavailableFoulConditions>[0];
  return (dropUnavailableFoulConditions(state, season) ?? state).conditions.map((c) => c.key).sort();
};
eq("2026-27 へ切り替えたときに残る条件", keysAfter("2026-27"), [...NEW_ORDER].sort());
eq("2025-26 へ切り替えたときに残る条件", keysAfter("2025-26"), ["dqfoul", "tf", "ufoul"]);
eq("TF の項目はどのシーズンでも残る", [foulKeyVisible("tf", true), foulKeyVisible("tf", false)], [true, true]);
eq(
  "順位などを付けない TF は、2025-26以前を含む表の2026-27以降の行だけ",
  [isMixedTableTf("tf", "2026-27", false), isMixedTableTf("tf", "2026-27", true), isMixedTableTf("tf", "2025-26", false), isMixedTableTf("tf1", "2026-27", false)],
  [true, false, false, false],
);
const compareReason = (statKey: string) =>
  compareUnsupportedReason({ season: "2026-27", categoryKind: "boxscore", statKey, subject: "team", fromGameLogs: true, filter: { range: { kind: "all" } }, gameType: "regular", period: "all", prevDivisions: null });
eq("2026-27 の TF の前シーズン比較は選べる", compareReason("tf"), null);
eq("2026-27 の TF1 の前シーズン比較は選べない", compareReason("tf1") !== null, true);

// ---- 2. 値 ----
async function checkLeague(season: string, league: "premier" | "one"): Promise<void> {
  const dir = league === "one" ? path.join(DATA_DIR, season, "one") : path.join(DATA_DIR, season);
  const index = await readJson<PlayerGameIndexFile>(path.join(dir, "player-game-index.json"));
  const teamIndex = await readJson<TeamGameIndexFile>(path.join(dir, "team-game-index.json"));
  const pPeriod = await readJson<PlayerPeriodIndexFile>(path.join(dir, "player-period-index.json"));
  const tPeriod = await readJson<TeamPeriodIndexFile>(path.join(dir, "team-period-index.json"));
  if (!index || !teamIndex || !pPeriod || !tPeriod) return bad(`${season} ${league}: 導出データが無い`);
  const n = { playerPeriods: 0, playerGames: 0, players: 0, teamGames: 0, teams: 0, periods: 0, classes: 0, boxRows: 0, games: 0, tfPlayer: 0, tfTeam: 0 };

  // 選手の試合ログと、シーズン合計の表示
  const idsIn = (sub: string) => readdirSync(path.join(dir, sub)).filter((f) => /\.json(\.gz)?$/.test(f)).map((f) => f.replace(/\.json(\.gz)?$/, ""));
  const playerLogs = new Map<string, PlayerGameLog[]>();
  const playerTfByGame = new Map<string, number>();
  const col = (key: string) => seasonBoxColumnsFor("misc", true).find((c) => c.key === key)!;
  for (const id of idsIn("player-games")) {
    const logs = (await readJson<PlayerGameLog[]>(path.join(dir, "player-games", `${id}.json`))) ?? [];
    playerLogs.set(id, logs);
    for (const g of logs) {
      n.playerGames += 1;
      if ((g.technicalFoulsCat1 ?? 0) + (g.technicalFoulsCat2 ?? 0) !== g.technicalFouls) bad(`${season} ${league} 選手 ${id} 試合 ${g.scheduleKey}: TF ${g.technicalFouls}・TF1 ${g.technicalFoulsCat1 ?? 0}・TF2 ${g.technicalFoulsCat2 ?? 0}`);
      const k = `${g.scheduleKey}|${g.isHome ? 0 : 1}`;
      playerTfByGame.set(k, (playerTfByGame.get(k) ?? 0) + g.technicalFouls);
      n.tfPlayer += g.technicalFouls;
    }
    const raw = sumPlayerGameLogs(logs);
    if (raw.gamesPlayed === 0) continue;
    n.players += 1;
    const ctx = buildSeasonBoxscoreCtx(raw, EMPTY_TEAM_TOTALS, "total", Number(season.slice(0, 4)));
    const v = (key: string) => Number(col(key).format(ctx, "total"));
    if (v("tf1") + v("tf2") !== v("tf")) bad(`${season} ${league} 選手 ${id} のシーズン合計の表示: TF ${v("tf")}・TF1 ${v("tf1")}・TF2 ${v("tf2")}`);
  }

  // チームの試合ログと、全チームスタッツの表示（自チーム・opp・+/-）。区間（各Q・前後半・延長・クラッチ）と登録区分別も
  const teams = (await readJson<TeamSummary[]>(path.join(dir, "teams.json"))) ?? [];
  const source: TeamPeriodSource = { season, file: tPeriod, gameNo: new Map(teamIndex.games.key.map((k, i) => [k, i])) };
  const classSource = buildClassSplitSource(index, pPeriod);
  const classFoul = buildClassFoulSplit(index, playerLogs);
  const checkTotals = (tag: string, totals: TeamTotals, games: number) => {
    for (const p of PERSPECTIVES) {
      const cols = buildMiscColumns("total", p, true, true);
      const v = (key: string) => Number(cols.find((c) => c.key === key)!.format!({ team: {} as TeamSummary, gamesPlayed: games, wins: 0, losses: 0, totals } as AllTeamsRow));
      if (v("tf1") + v("tf2") !== v("tf")) bad(`${tag} ${p} の表示: TF ${v("tf")}・TF1 ${v("tf1")}・TF2 ${v("tf2")}`);
    }
  };
  for (const team of teams) {
    const logs = (await readJson<TeamGameLog[]>(path.join(dir, "team-games", `${team.teamId}.json`))) ?? [];
    if (logs.length === 0) continue;
    n.teams += 1;
    const tag = `${season} ${league} ${team.teamName}`;
    for (const g of logs) {
      n.teamGames += 1;
      n.tfTeam += g.technicalFouls;
      const t = sumTeamGameLogs([g]);
      if (t.technicalFoulsCat1 + t.technicalFoulsCat2 !== t.technicalFouls) bad(`${tag} 試合 ${g.scheduleKey}: TF ${t.technicalFouls}・TF1 ${t.technicalFoulsCat1}・TF2 ${t.technicalFoulsCat2}`);
      if (t.oppTechnicalFoulsCat1 + t.oppTechnicalFoulsCat2 !== t.oppTechnicalFouls) bad(`${tag} 試合 ${g.scheduleKey} 相手: TF ${t.oppTechnicalFouls}・TF1 ${t.oppTechnicalFoulsCat1}・TF2 ${t.oppTechnicalFoulsCat2}`);
      const players = playerTfByGame.get(`${g.scheduleKey}|${g.isHome ? 0 : 1}`) ?? 0;
      if (g.technicalFouls < players) bad(`${tag} 試合 ${g.scheduleKey}: チームの TF ${g.technicalFouls} が選手の合計 ${players} より少ない`);
    }
    const whole = sumTeamGameLogs(logs);
    checkTotals(tag, whole, logs.length);
    let sum = 0;
    for (const period of ["q1", "q2", "q3", "q4", "ot", "h1", "h2", "clutch"] as const) {
      const { games, totals } = sumTeamPeriodTotals(source, logs, period);
      if (games.length === 0) continue;
      n.periods += 1;
      checkTotals(`${tag} ${period}`, totals, games.length);
      if ((PERIOD_GAME_ATOMS as readonly string[]).includes(period)) sum += totals.technicalFouls;
    }
    if (sum !== whole.technicalFouls) bad(`${tag}: 区間の TF の合計 ${sum} ≠ 試合全体 ${whole.technicalFouls}`);
    for (const cls of ["jp", "intl"] as const) {
      n.classes += 1;
      const { games, totals } = sumClassTotals(classSource, logs, cls, "all", classFoul);
      checkTotals(`${tag} 登録区分 ${cls}`, totals, games.length);
      const parts = PERIOD_GAME_ATOMS.reduce((s, a) => s + sumClassTotals(classSource, logs, cls, a).totals.technicalFouls, 0);
      if (parts !== totals.technicalFouls) bad(`${tag} 登録区分 ${cls}: 区間の TF の合計 ${parts} ≠ 試合全体 ${totals.technicalFouls}`);
    }
  }

  // 選手の区間: 足すと試合全体と一致する
  const whole = new Map<number, number>();
  index.rows.player.forEach((_, i) => whole.set(i, index.rows.stats.technicalFouls[i]!));
  const byRow = new Map<number, number>();
  pPeriod.rows.row.forEach((r, i) => {
    if ((PERIOD_GAME_ATOMS as readonly string[]).includes(PERIOD_ATOMS[pPeriod.rows.period[i]!]!)) byRow.set(r, (byRow.get(r) ?? 0) + pPeriod.rows.stats.technicalFouls[i]!);
  });
  for (const [r, v] of whole) if ((byRow.get(r) ?? 0) !== v) bad(`${season} ${league} 選手の1試合行 ${r}: 区間の TF の合計 ${byRow.get(r) ?? 0} ≠ 試合全体 ${v}`);

  // 選手の区間の表: TF は索引の値の合計、TF1・TF2・FLAG・DISR は値が無いので「-」（0 と出さない）
  const team = viewTeamGameIndex(teamIndex);
  const player = viewPlayerGameIndex(index);
  const period = viewPlayerPeriodIndex(pPeriod, player);
  if (!period) bad(`${season} ${league}: 選手のピリオド別の索引が読めない`);
  else {
    const rowByPlayerGame = new Map(index.rows.player.map((x, i) => [`${index.players[x]![0]}|${index.games.key[index.rows.game[i]!]}`, i] as const));
    const src: SeasonPeriodSource = {
      season, player, period, team, teamPeriod: tPeriod, rowByPlayerGame,
      teamGameNo: new Map(teamIndex.games.key.map((k, i) => [k, i] as const)),
      shortGames: new Set(teamIndex.games.key.filter((_, i) => (teamIndex.games.flags[i]! & GAME_FLAG_SHORT) !== 0)),
    };
    for (const [id, logs] of playerLogs) {
      const played = logs.filter((g) => g.min > 0);
      let sum = 0;
      for (const p of ["q1", "q2", "q3", "q4", "ot", "h1", "h2", "clutch"] as const) {
        const ctx = buildPeriodCtxForLogs(played, id, p, src, "total", 2026);
        if (!ctx) continue;
        n.playerPeriods += 1;
        for (const k of ["tf1", "tf2", "flag", "disr"]) if (col(k).format(ctx, "total") !== "-") bad(`${season} ${league} 選手 ${id} ${p}: ${k} が「-」でない（${col(k).format(ctx, "total")}）`);
        if (col("tf").format(ctx, "total") === "-") bad(`${season} ${league} 選手 ${id} ${p}: TF が出ていない`);
        if ((PERIOD_GAME_ATOMS as readonly string[]).includes(p)) sum += ctx.raw.technicalFouls;
      }
      const want = played.reduce((a, g) => a + g.technicalFouls, 0);
      if (sum !== want) bad(`${season} ${league} 選手 ${id}: 区間の表の TF の合計 ${sum} ≠ 試合ログ ${want}`);
    }
  }

  // 試合詳細のボックススコア（選手・TEAM / COACHES・チーム合計。試合全体と各区間）
  const columns = gameDetailColumnsFor("misc", true).filter((c) => FOUL_KEYS.has(c.key));
  for (const game of await readAllGames(season, league)) {
    if (!game.raw.HomeBoxscores?.length) continue;
    n.games += 1;
    const { HomeBoxscores: home, AwayBoxscores: away, PlayByPlays: playByPlays } = game.raw;
    const periods = gamePeriodScores(game).home.length;
    for (const [ownRows, oppRows, side] of [[home, away, "home"], [away, home, "away"]] as const) {
      for (const periodOption of buildPeriodRangeOptions(periods)) {
        const d = buildBoxscoreTeamData({ ownRows, oppRows, side, summaries: game.raw.Summaries ?? [], playByPlays, yahooTurnovers: [], periodOption, columns, onCourtRatings: {}, lineupStints: [], totalPeriods: periods });
        let parts = 0;
        for (const [who, c] of [...d.players.map((p) => [p.nameJ, p.counts] as const), ["TEAM / COACHES", d.coaches] as const, ["チーム合計", d.teamTotal] as const]) {
          n.boxRows += 1;
          const tf = c.technicalFouls, t1 = c.technicalFoulsCat1 ?? 0, t2 = c.technicalFoulsCat2 ?? 0;
          if (t1 + t2 !== tf) bad(`${season} ${league} 試合 ${game.scheduleKey} ${side} ${periodOption.label} ${who}: TF ${tf}・TF1 ${t1}・TF2 ${t2}`);
          if (who !== "チーム合計") parts += tf;
          else if (parts !== tf) bad(`${season} ${league} 試合 ${game.scheduleKey} ${side} ${periodOption.label}: 選手と TEAM / COACHES の TF の合計 ${parts} ≠ チーム合計 ${tf}`);
        }
      }
    }
  }
  console.log(`${season} ${league}: 選手 ${n.players}人・${n.playerGames}行（TF ${n.tfPlayer}）、チーム ${n.teams}・${n.teamGames}行（TF ${n.tfTeam}）、チームの区間 ${n.periods}・登録区分 ${n.classes}、選手の区間 ${n.playerPeriods}、試合詳細 ${n.games}試合・${n.boxRows}行を照合`);
}

async function main(): Promise<void> {
  const seasons = readdirSync(DATA_DIR).filter((s) => /^\d{4}-\d{2}$/.test(s) && foulColumnsSplit([s]));
  eq("2026-27以降のシーズンがある", seasons.length > 0, true);
  for (const season of seasons) for (const league of ["premier", "one"] as const) await checkLeague(season, league);
  console.log(failures === 0 ? "OK: TF の列・値・条件の後片付けは、すべて一致しました" : `NG: ${failures}件`);
  process.exit(failures === 0 ? 0 : 1);
}
void main();
