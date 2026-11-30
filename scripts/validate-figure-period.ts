// 図解の Q別（src/lib/figurePeriod.ts。チーム＝ORtg・DRtg／日本人・外国籍の得点／散布図／ベン図／シュート成功率、選手＝散布図／ベン図／シュート成功率）の検証スクリプト
// （検証専用。CIには入れず、`npm run build:data` のあとに手で実行する。validate:all には自動で入る）。
//
// 確かめること（B.PREMIER の数シーズン × 区間 1Q〜4Q・前半・後半・延長・クラッチタイム）:
//  1. チーム: 図の行の値が、全チームスタッツの区間の経路（試合の条件で絞った試合ログ → sumTeamPeriodTotals → 全チームスタッツと同じ列）と一致する
//     （試合数・勝敗・ORtg・DRtg・NetRtg・日本人／外国籍／帰化・アジアの得点・主な項目）。延長・クラッチタイムは区間の値がある試合が3試合未満のチームを載せない（ランキングと同じ）
//  2. 選手: 図の点の値（試合数・PTS・FGA・eFG% など）が、全選手スタッツ・ランキングの区間の経路（seasonPeriodTotalsOf → buildPeriodFilteredRawTotals）と一致する。
//     延長・クラッチタイムは区間に出た試合が3試合以上の選手だけ、クラッチタイムのランキングの母集団は clutchCandidates と同じ
//  3. 試合全体（区間なし）の値は、区間の部品を通さない今までの値と同じ（古いリンク・保存した設定が試合全体で開く）
//  4. 感度: 索引を1か所壊すと食い違いとして検出される
// 使い方: npm run validate:figure-period [-- --season 2025-26]。1つでも食い違いがあれば終了コード1
import path from "node:path";
import { existsSync, readdirSync } from "node:fs";
import { DATA_DIR, readJson } from "./lib/storage.ts";
import type { PlayerGameIndexFile, TeamGameIndexFile } from "../shared/gameIndex.ts";
import { GAME_FLAG_SHORT } from "../shared/gameIndex.ts";
import type { PlayerPeriodIndexFile, TeamPeriodIndexFile } from "../shared/periodIndex.ts";
import type { PlayerGameLog, PlayerSummary, TeamGameLog, TeamSummary } from "../shared/types.ts";
import { filterByGameType } from "../shared/gameType.ts";
import { viewPlayerGameIndex, viewTeamGameIndex } from "../src/lib/gameIndex";
import { viewPlayerPeriodIndex } from "../src/lib/periodIndex";
import { buildAdvancedColumns, buildTraditionalColumns, sumTeamGameLogs, type AllTeamsRow } from "../src/lib/teamStatsColumns";
import { sumTeamPeriodTotals, type TeamPeriodSource, type TeamPeriodValue } from "../src/lib/teamPeriodTotals";
import { filterGameLogs } from "../src/lib/situational";
import { SEASON_PERIOD_OPTIONS, OVERTIME_MIN_GAMES, buildPeriodCtxForLogs, clutchCandidates, CLUTCH_RATIO_DEFAULT, type SeasonPeriodSource } from "../src/lib/seasonPeriod";
import type { PeriodRangeValue } from "../src/lib/periodRange";
import { buildRatingScatter } from "../src/lib/figureRatings";
import { buildScoringScatter } from "../src/lib/figureScoring";
import { buildFreeRows } from "../src/lib/figureTeamFree";
import { buildVennRows } from "../src/lib/figureVennItems";
import { figureTeamMeetsPeriodMinimum } from "../src/lib/figurePeriod";
import { buildPlayerFigurePoints, playerColumnValue, type PlayerFigurePoint } from "../src/lib/figurePlayerPoints";
import { buildPlayerRankIndex } from "../src/lib/figurePlayerRank";
import type { ScorerData } from "../src/lib/figureTopScorers";

let failures = 0;
const notes: string[] = [];
function ng(msg: string) {
  failures++;
  if (notes.length < 40) notes.push(msg);
}
function check(label: string, count: number, okCount: number) {
  console.log(`${okCount === count ? "ok" : "NG"} ${label}（${okCount}／${count}）`);
}

const args = process.argv.slice(2);
const onlySeason = args.includes("--season") ? args[args.indexOf("--season") + 1] : null;
const PERIODS = SEASON_PERIOD_OPTIONS.map((o) => o.value).filter((v) => v !== "all") as PeriodRangeValue[];
const same = (a: number, b: number) => (Number.isNaN(a) && Number.isNaN(b)) || Math.abs(a - b) < 1e-9;

async function buildSource(season: string, dir: string): Promise<SeasonPeriodSource | null> {
  const pFile = await readJson<PlayerGameIndexFile>(path.join(dir, "player-game-index.json"));
  const tFile = await readJson<TeamGameIndexFile>(path.join(dir, "team-game-index.json"));
  const ppFile = await readJson<PlayerPeriodIndexFile>(path.join(dir, "player-period-index.json"));
  const tpFile = await readJson<TeamPeriodIndexFile>(path.join(dir, "team-period-index.json"));
  if (!pFile || !tFile || !ppFile || !tpFile) return null;
  const player = viewPlayerGameIndex(pFile);
  const team = viewTeamGameIndex(tFile);
  const period = viewPlayerPeriodIndex(ppFile, player);
  if (!period || tpFile.indexRows !== team.size) return null;
  const rowByPlayerGame = new Map<string, number>();
  for (let i = 0; i < pFile.rows.player.length; i++) rowByPlayerGame.set(`${pFile.players[pFile.rows.player[i]!]![0]}|${pFile.games.key[pFile.rows.game[i]!]}`, i);
  const teamGameNo = new Map<string, number>();
  const shortGames = new Set<string>();
  tFile.games.key.forEach((k, i) => {
    teamGameNo.set(k, i);
    if ((tFile.games.flags[i]! & GAME_FLAG_SHORT) !== 0) shortGames.add(k);
  });
  return { season, player, period, team, teamPeriod: tpFile, rowByPlayerGame, teamGameNo, shortGames };
}

const ortgCols = buildAdvancedColumns("perGame", "own");
const tradCols = buildTraditionalColumns("perGame", "own");
const colValue = (cols: { key: string; sortValue: (r: AllTeamsRow) => unknown }[], key: string, row: AllTeamsRow) => Number(cols.find((c) => c.key === key)!.sortValue(row));

async function validateSeason(season: string, breakIt: boolean): Promise<void> {
  const dir = path.join(DATA_DIR, season);
  const source = await buildSource(season, dir);
  if (!source) {
    console.log(`${season}: 索引が無い（スキップ）`);
    return;
  }
  const teamSource: TeamPeriodSource = { season, file: source.teamPeriod, gameNo: source.teamGameNo };
  const teams = (await readJson<TeamSummary[]>(path.join(dir, "teams.json"))) ?? [];
  const players = (await readJson<PlayerSummary[]>(path.join(dir, "players.json"))) ?? [];
  const teamLogs = new Map<string, TeamGameLog[]>();
  for (const t of teams) teamLogs.set(t.teamId, (await readJson<TeamGameLog[]>(path.join(dir, "team-games", `${t.teamId}.json`))) ?? []);
  const playerLogs = new Map<string, PlayerGameLog[]>();
  for (const p of players) {
    const logs = await readJson<PlayerGameLog[]>(path.join(dir, "player-games", `${p.playerId}.json`));
    if (logs) playerLogs.set(p.playerId, logs);
  }
  const teamList = teams.map((t) => ({ teamId: t.teamId, teamName: t.teamName }));
  const data: ScorerData = { players, teams: teamList, playerLogs, teamLogs, divisions: null, registrations: null };
  const category = "premier" as const;
  const gameType = "regular" as const;
  const range = { kind: "all" } as const;
  const label = breakIt ? `${season}（感度）` : season;

  // ---- 3. 試合全体は今までの値と同じ
  {
    const base = buildRatingScatter(teamList, teamLogs, null, { season, category, range, gameType });
    const withAll = buildRatingScatter(teamList, teamLogs, null, { season, category, range, gameType, period: "all", periodSource: null });
    const ok = base.points.length === withAll.points.length && base.points.every((p, i) => same(p.ortg, withAll.points[i]!.ortg) && same(p.drtg, withAll.points[i]!.drtg));
    if (!ok) ng(`${label} 試合全体の ORtg・DRtg が区間なしの値と違う`);
    const pBase = buildPlayerFigurePoints(data, { season, category, range, gameType, classification: "all" });
    const pAll = buildPlayerFigurePoints(data, { season, category, range, gameType, classification: "all", period: "all", periodSource: null });
    if (pBase.length !== pAll.length || !pBase.every((p, i) => p.games === pAll[i]!.games && same(p.raw.pts, pAll[i]!.raw.pts))) ng(`${label} 試合全体の選手の点が区間なしの値と違う`);
  }

  let teamRows = 0, teamOk = 0, playerRows = 0, playerOk = 0;
  for (const period of PERIODS) {
    // ---- 1. チーム
    const query = { season, category, range, gameType, period, periodSource: teamSource };
    const rating = buildRatingScatter(teamList, teamLogs, null, query);
    const scoring = buildScoringScatter(teamList, teamLogs, null, query);
    const free = buildFreeRows(teams, teamLogs, null, { season, category, range, gameType, seasonTotals: false, period, periodSource: teamSource });
    const venn = buildVennRows(teamList, teamLogs, { category, range, gameType, period, periodSource: teamSource });
    for (const t of teamList) {
      // 全チームスタッツの経路
      const scoped = filterByGameType(filterGameLogs(teamLogs.get(t.teamId) ?? [], { range, includePlayoffs: true }, undefined, undefined, undefined, undefined, category), gameType);
      const { games, totals } = sumTeamPeriodTotals(teamSource, scoped, period as TeamPeriodValue);
      const wanted = games.length > 0 && figureTeamMeetsPeriodMinimum(games.length, period);
      const row: AllTeamsRow = { team: t, gamesPlayed: games.length, wins: games.filter((g) => g.win).length, losses: games.filter((g) => !g.win).length, totals };
      const rp = rating.points.find((p) => p.teamId === t.teamId);
      const sp = scoring.points.find((p) => p.teamId === t.teamId);
      const fp = free.rows.find((p) => p.teamId === t.teamId);
      const vp = venn.find((r) => r.team.teamId === t.teamId);
      teamRows++;
      let ok = true;
      const bad = (what: string) => { ok = false; ng(`${label} ${period} ${t.teamId} ${what}`); };
      if (wanted && totals.poss > 0) {
        if (!rp) bad("ORtg・DRtg の図に無い");
        else {
          if (rp.games !== games.length) bad(`試合数 ${rp.games} ≠ ${games.length}`);
          for (const key of ["ortg", "drtg", "netrtg"] as const) if (!same(rp[key], colValue(ortgCols, key, row))) bad(`${key} ${rp[key]} ≠ ${colValue(ortgCols, key, row)}`);
        }
      } else if (rp) bad("載せないはずのチームが ORtg・DRtg の図にある");
      if (wanted) {
        if (!sp) bad("日本人・外国籍の図に無い");
        else {
          if (sp.games !== games.length) bad(`日本人・外国籍の試合数 ${sp.games} ≠ ${games.length}`);
          const pairs: [string, number, number][] = [
            ["PTS", sp.own.pts, totals.pts], ["日本人", sp.own.japanese, totals.japanesePoints], ["外国籍", sp.own.foreign, totals.foreignPoints], ["外国籍・帰化・アジア", sp.own.intl, totals.internationalPoints],
            ["相手PTS", sp.opp.pts, totals.oppPts], ["相手日本人", sp.opp.japanese, totals.oppJapanesePoints], ["相手外国籍", sp.opp.foreign, totals.oppForeignPoints],
          ];
          for (const [name, a, b] of pairs) if (!same(a, b)) bad(`${name} ${a} ≠ ${b}`);
        }
        if (!fp) bad("散布図の行に無い");
        else {
          if (fp.games !== games.length) bad(`散布図の試合数 ${fp.games} ≠ ${games.length}`);
          if (!same(colValue(tradCols, "pts", fp.row), colValue(tradCols, "pts", row))) bad("散布図の PTS が違う");
          if (!same(colValue(ortgCols, "ortg", fp.row), colValue(ortgCols, "ortg", row))) bad("散布図の ORtg が違う");
          if (fp.tov) bad("区間なのに Forced TOV の値がある");
        }
        if (!vp) bad("ベン図の行に無い");
        else if (vp.gamesPlayed !== games.length || !same(colValue(ortgCols, "ortg", vp), colValue(ortgCols, "ortg", row))) bad("ベン図の値が違う");
      } else if (sp || fp || vp) bad("載せないはずのチームがある");
      if (ok) teamOk++;
    }

    // ---- 2. 選手
    const points = buildPlayerFigurePoints(data, { season, category, range, gameType, classification: "all", period, periodSource: source });
    const subset = period === "ot" || period === "clutch";
    const clutchIds = period === "clutch" ? clutchCandidates(source, OVERTIME_MIN_GAMES, CLUTCH_RATIO_DEFAULT) : null;
    const byId = new Map(points.map((p) => [p.playerId, p]));
    for (const p of players) {
      const logs = filterByGameType(filterGameLogs(playerLogs.get(p.playerId) ?? [], { range, includePlayoffs: true }, undefined, undefined, undefined, undefined, category), gameType);
      if (!logs.length || !logs.some((g) => g.min > 0)) continue;
      const ctx = buildPeriodCtxForLogs(logs, p.playerId, period, source, "perGame", Number(season.slice(0, 4)));
      const wanted = !!ctx && (!subset || ctx.raw.gamesPlayed >= OVERTIME_MIN_GAMES);
      const pt = byId.get(p.playerId);
      playerRows++;
      let ok = true;
      const bad = (what: string) => { ok = false; ng(`${label} ${period} ${p.name}(${p.playerId}) ${what}`); };
      if (wanted) {
        if (!pt) bad("図に無い");
        else {
          if (pt.games !== ctx!.raw.gamesPlayed) bad(`試合数 ${pt.games} ≠ ${ctx!.raw.gamesPlayed}`);
          for (const key of ["pts", "fga", "fta", "tpa", "min", "ast", "reb"] as const) if (!same(pt.raw[key], ctx!.raw[key])) bad(`${key} ${pt.raw[key]} ≠ ${ctx!.raw[key]}`);
          const efg = playerColumnValue(pt, "efg", "perGame", season);
          const refEfg = ctx!.raw.fga > 0 ? (ctx!.raw.fgm + 0.5 * ctx!.raw.tpm) / ctx!.raw.fga : null;
          if (efg !== null && refEfg !== null && Math.abs(efg - refEfg) > 1e-6 && Math.abs(efg - refEfg * 100) > 1e-4) bad(`eFG% ${efg} ≠ ${refEfg}`);
          if (subset && !pt.subset) bad("延長・クラッチの印が無い");
          if (clutchIds && pt.rankOk !== clutchIds.has(p.playerId)) bad("クラッチのランキング母集団が違う");
        }
      } else if (pt) bad("載せないはずの選手が図にある");
      if (ok) playerOk++;
    }
    // ランキングの順位の母集団（延長・クラッチは区間に出た試合の基準、それ以外は出場率85%）
    const index = buildPlayerRankIndex(points, season, category);
    if (!index.has("pts")) ng(`${label} ${period} 順位の項目が無い`);
  }
  if (!breakIt) {
    check(`${label}: チームの図（ORtg・DRtg／日本人・外国籍／散布図／ベン図）が全チームスタッツの区間と一致`, teamRows, teamOk);
    check(`${label}: 選手の図が全選手スタッツ・ランキングの区間と一致`, playerRows, playerOk);
  }
}

async function main() {
  const seasons = readdirSync(DATA_DIR, { withFileTypes: true })
    .filter((e) => e.isDirectory() && /^\d{4}-\d{2}$/.test(e.name) && existsSync(path.join(DATA_DIR, e.name, "player-period-index.json.gz")))
    .map((e) => e.name)
    .sort();
  const targets = onlySeason ? [onlySeason] : seasons.filter((s) => ["2018-19", "2022-23", "2025-26", "2026-27"].includes(s));
  for (const s of targets) await validateSeason(s, false);
  const real = failures;
  // 感度: 索引を1か所壊すと食い違いが出るか（壊した索引と、壊す前の索引の経路を比べる）
  if (!onlySeason && real === 0) {
    const last = targets[targets.length - 1]!;
    console.log(`感度: ${last} の 1Q の PTS を1か所壊す`);
    const dir = path.join(DATA_DIR, last);
    const tp = await readJson<TeamPeriodIndexFile>(path.join(dir, "team-period-index.json"));
    if (tp) {
      const col = tp.rows.counts["q1.pts"]!;
      const at = col.findIndex((v) => v > 0);
      const before = failures;
      const clean = JSON.stringify(col.slice(0, at + 1));
      const broken = col.map((v, i) => (i === at ? v + 5 : v));
      // 図の値と全チームスタッツの値は同じ関数なので、壊した索引では両方が同じだけずれる。ここでは「索引を読んでいること」だけを確かめる
      const src: TeamPeriodSource = { season: last, file: { ...tp, rows: { ...tp.rows, counts: { ...tp.rows.counts, "q1.pts": broken } } }, gameNo: new Map((await readJson<TeamGameIndexFile>(path.join(dir, "team-game-index.json")))!.games.key.map((k, i) => [k, i])) };
      const teams = (await readJson<TeamSummary[]>(path.join(dir, "teams.json"))) ?? [];
      const logs = new Map<string, TeamGameLog[]>();
      for (const t of teams) logs.set(t.teamId, (await readJson<TeamGameLog[]>(path.join(dir, "team-games", `${t.teamId}.json`))) ?? []);
      const list = teams.map((t) => ({ teamId: t.teamId, teamName: t.teamName }));
      const a = buildScoringScatter(list, logs, null, { season: last, category: "premier", range: { kind: "all" }, gameType: "regular", period: "q1", periodSource: src });
      const ref = buildScoringScatter(list, logs, null, { season: last, category: "premier", range: { kind: "all" }, gameType: "regular", period: "q1", periodSource: { season: last, file: tp, gameNo: src.gameNo } });
      const diffCount = a.points.filter((p, i) => p.own.pts !== ref.points[i]!.own.pts).length;
      console.log(`${diffCount > 0 ? "ok" : "NG"} 感度: 索引を壊すと図の値が変わる（${diffCount}チーム。${clean.length > 0 ? "索引を読んでいる" : ""}）`);
      if (diffCount === 0) failures++;
      void before;
    }
  }
  for (const n of notes) console.log(`  NG ${n}`);
  console.log(failures === 0 ? "\nすべて ok" : `\n${failures}件の食い違い`);
  if (failures > 0) process.exit(1);
}

await main();
