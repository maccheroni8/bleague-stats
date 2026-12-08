// data/league-team-rankings.json（Phase H7、2026-08-29）を生成する。
//
// data/{season}/team-games/{teamId}.json.gz を全B.PREMIERシーズン・全クラブ横断で読み込み、
// 通算成績（CAREER_TOTAL_DEFS）・クラブレコード（TEAM_RECORD_STATS）・シーズン単位の特殊記録
// （最多勝利数・最多連勝）それぞれについて、リーグ全クラブ中の順位を算出する。teamIdはクラブ
// 改称をまたいで不変（2-8章）なので、過去に降格・改称したクラブも含めteamId単位でそのまま
// 合算・比較する。レギュラーシーズンのみ/プレーオフのみ/合算の3パターンを算出する。
//
// 夜間実行（update-stats.yml のディープrecheck）で aggregate.ts のあとに毎晩実行する（2026-09-25から。それまでは手動実行。
// 作った時刻以外が前回と同じならファイルを書き換えない。DESIGN.md 143-4）。手動でも npm run aggregate:league-rankings で実行できる。B.PREMIERのみが対象（既存の「通算成績」「クラブレコード」タブと同じ
// スコープ。B.ONEは対象外）。
//
// 使い方:
//   npm run aggregate:league-rankings

import path from "node:path";
import { existsSync, readdirSync } from "node:fs";
import { DATA_DIR, readJson, writeJsonIfChanged } from "./lib/storage.ts";
import { crossCategory, crossDirOf, crossSeasons, seasonDirOf } from "./lib/crossLeague.ts";

const CATEGORY = crossCategory();
import { filterByGameType } from "../shared/gameType.ts";
import { currentSeason } from "./lib/season.ts";
import { CHECKED_LATEST_SEASONS, SHORTENED_REGULAR_SEASONS, isRegularSeasonComplete } from "../shared/regularSeasonComplete.ts";
import { resultOnlyLogsForTeam } from "../shared/resultOnlyLogs.ts";
import type { ResultOnlyGameEntry, ScheduleFileExtended } from "../shared/resultOnlyGames.ts";
import { isOffseasonMonth, rankStreakRuns, streakRunsOfSeason } from "../shared/streakRecords.ts";
import { CAREER_TOTAL_DEFS, TEAM_AGAINST_RECORD_STATS, TEAM_RECORD_STATS, buildTeamCareerTotals, longestWinStreak, teamRecordDetail } from "../shared/teamRecords.ts";
import {
  PERIOD_AVERAGE_STATS,
  OVERTIME_MIN_TEAM_GAMES,
  PERIOD_KEYS,
  PERIOD_RECORD_KINDS,
  periodAverage,
  periodAverageStatKey,
  periodRecordStatKey,
  rankPeriodGames,
} from "../shared/teamPeriodRecords.ts";
import type {
  LeaguePeriodClubBestEntry,
  LeagueRankingGameType,
  LeagueRecordEntry,
  LeagueTeamRankEntry,
  LeagueTeamRankingsFile,
  GameSummary,
  TeamGameLog,
} from "../shared/types.ts";
import type { LeagueSeasonWorstEntry, LeagueSeasonWorstTop20 } from "../shared/leagueSeasonWorst.ts";

const SEASON_DIR_PATTERN = /^\d{4}-\d{2}$/;
const GAME_TYPES: LeagueRankingGameType[] = ["regular", "playoff", "both"];

function listSeasonDirs(): string[] {
  return crossSeasons(CATEGORY);
}

interface TeamSeasonLogs {
  season: string;
  logs: TeamGameLog[];
}

/**
 * teamId単位で全シーズン分のTeamGameLogを集める。オールスター/エキシビション専用の
 * 擬似チームID（B.LEAGUE ASIA ALL-STARS等）は、実データ調査で「そのteamIdのTeamGameLogは
 * 全件gameTypeが未分類（null）のまま」という特徴を持つことを確認済み（通常のB.PREMIERクラブは
 * 常にgameType===regular/playoffのいずれかで、これは既存のprocessTeams()の副産物であり
 * team-games自体のバグではない）。そのためgameTypeがregular/playoffの試合が1件も無いteamIdは
 * ここで除外する
 */
async function loadCareerDataByTeam(): Promise<Map<string, TeamSeasonLogs[]>> {
  const byTeam = new Map<string, TeamSeasonLogs[]>();
  for (const season of listSeasonDirs()) {
    const dir = path.join(seasonDirOf(season, CATEGORY), "team-games");
    if (!existsSync(dir)) continue;
    const files = readdirSync(dir).filter((f) => f.endsWith(".json.gz"));
    for (const file of files) {
      const teamId = file.replace(/\.json\.gz$/, "");
      const logs = await readJson<TeamGameLog[]>(path.join(dir, `${teamId}.json`));
      if (!logs) continue;
      const real = logs.filter((g) => g.gameType === "regular" || g.gameType === "playoff");
      if (real.length === 0) continue;
      const arr = byTeam.get(teamId) ?? [];
      arr.push({ season, logs: real });
      byTeam.set(teamId, arr);
    }
  }
  return byTeam;
}

/**
 * 結果だけの試合（不戦勝など）を足した、teamId単位・シーズン単位の試合ログ。連勝・連敗の数え方を、順位表・Streaks・クラブレコードと
 * そろえるために使う（DESIGN.md 269章）。勝敗の数（最多勝利数・最多敗戦数）には足さない
 */
async function loadResultOnlyBySeason(seasons: string[]): Promise<Map<string, ResultOnlyGameEntry[]>> {
  const out = new Map<string, ResultOnlyGameEntry[]>();
  for (const season of seasons) {
    const schedule = await readJson<ScheduleFileExtended>(path.join(seasonDirOf(season, CATEGORY), "schedule.json"));
    out.set(season, schedule?.resultOnlyGames ?? []);
  }
  return out;
}

/**
 * レギュラーシーズンの全試合が終わったシーズン（チーム詳細「クラブレコード」と同じ判定。新しい2シーズンだけ日程と試合の一覧で確かめ、
 * それより古いシーズンは終わっている扱い）。読めなかったシーズンは終わっていない扱い
 */
async function loadCompletedRegularSeasons(seasons: string[]): Promise<Set<string>> {
  const sorted = [...seasons].sort();
  const checked = sorted.slice(-CHECKED_LATEST_SEASONS);
  const completed = new Set(sorted.slice(0, -CHECKED_LATEST_SEASONS));
  for (const season of checked) {
    const schedule = await readJson<ScheduleFileExtended>(path.join(seasonDirOf(season, CATEGORY), "schedule.json"));
    const summaries = await readJson<GameSummary[]>(path.join(seasonDirOf(season, CATEGORY), "games-summary.json"));
    if (schedule && summaries && isRegularSeasonComplete({ schedule, summaries })) completed.add(season);
  }
  return completed;
}

/**
 * クラブ間の順位。同じ値は同じ順位にし、次の順位はその分飛ばす（1位・2位・2位・4位。2026-09-25にユーザー指示で、
 * それまでの「同じ値も teamId 昇順で連番」から変更。DESIGN.md 143-3）。同じ値の中の並びは teamId 昇順で決定的にする
 */
function buildRankTable(
  entries: { teamId: string; value: number; seasons?: string[]; made?: number; attempted?: number }[],
  lowerIsBetter = false,
): Record<string, LeagueTeamRankEntry> {
  const sorted = [...entries].sort((a, b) => (lowerIsBetter ? a.value - b.value : b.value - a.value) || Number(a.teamId) - Number(b.teamId));
  const totalTeams = sorted.length;
  const table: Record<string, LeagueTeamRankEntry> = {};
  let rank = 0;
  sorted.forEach((e, i) => {
    if (i === 0 || e.value !== sorted[i - 1]!.value) rank = i + 1;
    table[e.teamId] = {
      value: e.value,
      rank,
      totalTeams,
      ...(e.seasons ? { seasons: e.seasons } : {}),
      ...(e.attempted !== undefined ? { made: e.made, attempted: e.attempted } : {}),
    };
  });
  return table;
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort();
}

interface CategoryRankings {
  career: Record<LeagueRankingGameType, Record<string, Record<string, LeagueTeamRankEntry>>>;
  clubRecord: Record<LeagueRankingGameType, Record<string, Record<string, LeagueTeamRankEntry>>>;
  seasonSpecial: Record<LeagueRankingGameType, Record<"wins" | "streak", Record<string, LeagueTeamRankEntry>>>;
}

/**
 * career/clubRecord/seasonSpecial（レギュラー/プレーオフ/合算×各項目）を、渡されたteamId別
 * 試合ログ（既にホーム/アウェイ等の絞り込みが済んでいる想定）から算出する。
 * 「歴代記録」タブのホーム/アウェイ/トータル切り替え（2026-08-29）用に、venue絞り込み前の
 * 入力を渡すだけで同じロジックを3回（トータル・ホーム・アウェイ）再利用できるよう関数化した
 */
function computeCategoryRankings(careerDataByTeam: Map<string, TeamSeasonLogs[]>, streakDataByTeam: Map<string, TeamSeasonLogs[]>): CategoryRankings {
  const career: CategoryRankings["career"] = { regular: {}, playoff: {}, both: {} };
  const clubRecord: CategoryRankings["clubRecord"] = { regular: {}, playoff: {}, both: {} };
  const seasonSpecial: CategoryRankings["seasonSpecial"] = {
    regular: { wins: {}, streak: {} },
    playoff: { wins: {}, streak: {} },
    both: { wins: {}, streak: {} },
  };

  for (const gameType of GAME_TYPES) {
    const careerCollected = new Map<string, { teamId: string; value: number }[]>();
    const recordCollected = new Map<string, { teamId: string; value: number; seasons: string[]; made?: number; attempted?: number }[]>();
    const winsCollected: { teamId: string; value: number; seasons: string[] }[] = [];
    const streakCollected: { teamId: string; value: number; seasons: string[] }[] = [];

    for (const [teamId, seasons] of careerDataByTeam) {
      const flat = seasons.flatMap((s) => s.logs);
      // 記録を出したシーズン（画面でクラブ名を当時の名称にするため。2026-09-26）
      const seasonOfLog = new Map(seasons.flatMap((s) => s.logs.map((g) => [g, s.season] as const)));
      const filtered = filterByGameType(flat, gameType);

      if (filtered.length > 0) {
        const totals = buildTeamCareerTotals(filtered);
        for (const def of CAREER_TOTAL_DEFS) {
          const arr = careerCollected.get(def.key) ?? [];
          arr.push({ teamId, value: def.value(totals) });
          careerCollected.set(def.key, arr);
        }

        for (const def of TEAM_RECORD_STATS) {
          const pool = def.filter ? filtered.filter(def.filter) : filtered;
          if (pool.length === 0) continue;
          const values = pool.map(def.value);
          const best = def.lowerIsBetter ? Math.min(...values) : Math.max(...values);
          const bestGames = pool.filter((g) => def.value(g) === best);
          const bestSeasons = uniqueSorted(bestGames.map((g) => seasonOfLog.get(g)!));
          // 成功率は、同じ率の試合のうち試投数の多い試合（同じなら新しい試合）の成功数／試投数を添える
          const fractionGame = def.fraction
            ? [...bestGames].sort((a, b) => def.fraction!(b)[1] - def.fraction!(a)[1] || b.date.localeCompare(a.date))[0]
            : undefined;
          const arr = recordCollected.get(def.key) ?? [];
          arr.push({
            teamId,
            value: best,
            seasons: bestSeasons,
            ...(def.fraction && fractionGame ? { made: def.fraction(fractionGame)[0], attempted: def.fraction(fractionGame)[1] } : {}),
          });
          recordCollected.set(def.key, arr);
        }
      }

      // シーズン単位の特殊記録（最多勝利数・最多連勝）はシーズンごとに絞ってから求め、
      // その最高値をこのチームの代表値とする（bestTeamSeasonRecord()のvalueだけを使うのと同じ、
      // TeamDetailPage.tsxのclubSeasonAggregates/mostWinsSeasonRecord/longestStreakSeasonRecordと
      // 同じロジック）
      // 連勝は、結果だけの試合（不戦勝など）も数える（順位表・Streaks・クラブレコードと同じ。DESIGN.md 269章）。勝利数には足さない
      const streakSeasons = new Map((streakDataByTeam.get(teamId) ?? []).map((s) => [s.season, s.logs] as const));
      const seasonAggregates = seasons
        .map((s) => {
          const f = filterByGameType(s.logs, gameType);
          const withExtra = filterByGameType(streakSeasons.get(s.season) ?? s.logs, gameType);
          return { season: s.season, wins: f.filter((g) => g.win).length, streak: longestWinStreak(withExtra), games: f.length };
        })
        .filter((a) => a.games > 0);
      if (seasonAggregates.length > 0) {
        const bestWins = Math.max(...seasonAggregates.map((a) => a.wins));
        const bestStreak = Math.max(...seasonAggregates.map((a) => a.streak));
        winsCollected.push({ teamId, value: bestWins, seasons: uniqueSorted(seasonAggregates.filter((a) => a.wins === bestWins).map((a) => a.season)) });
        streakCollected.push({
          teamId,
          value: bestStreak,
          seasons: uniqueSorted(seasonAggregates.filter((a) => a.streak === bestStreak).map((a) => a.season)),
        });
      }
    }

    for (const [key, entries] of careerCollected) career[gameType][key] = buildRankTable(entries);
    for (const [key, entries] of recordCollected) {
      const lowerIsBetter = TEAM_RECORD_STATS.find((def) => def.key === key)?.lowerIsBetter ?? false;
      clubRecord[gameType][key] = buildRankTable(entries, lowerIsBetter);
    }
    seasonSpecial[gameType].wins = buildRankTable(winsCollected);
    seasonSpecial[gameType].streak = buildRankTable(streakCollected);
  }

  return { career, clubRecord, seasonSpecial };
}

const TOP_N = 20;

/**
 * 1シーズン・1チームの最長の連勝（または連敗）。logs は試合区分で絞り済みで、結果だけの試合を含む。
 * 長さが同じ連続が複数あるときは、続いているものを優先して ongoing を決める（チーム詳細「クラブレコード」と同じ部品を使う）。連が無ければ null
 */
function longestRun(season: string, logs: TeamGameLog[], kind: "win" | "loss", seasonRunning: boolean): { length: number; ongoing: boolean } | null {
  const top = rankStreakRuns(streakRunsOfSeason(season, logs, kind, seasonRunning, 1), 1)[0];
  return top ? { length: top.length, ongoing: top.runs.some((r) => r.ongoing) } : null;
}

/** 試合ログに、そのシーズンの結果だけの試合（不戦勝など）の勝敗の行を足す */
function withResultOnly(teamId: string, season: string, logs: TeamGameLog[], resultOnlyBySeason: Map<string, ResultOnlyGameEntry[]>): TeamGameLog[] {
  const extra = resultOnlyLogsForTeam(resultOnlyBySeason.get(season), teamId, new Set(logs.map((l) => l.scheduleKey)));
  return extra.length > 0 ? [...logs, ...extra] : logs;
}

/** 結果だけの試合を足した版の careerDataByTeam（連勝・連敗用） */
function addResultOnly(careerDataByTeam: Map<string, TeamSeasonLogs[]>, resultOnlyBySeason: Map<string, ResultOnlyGameEntry[]>): Map<string, TeamSeasonLogs[]> {
  return new Map(
    [...careerDataByTeam].map(([teamId, seasons]) => [
      teamId,
      seasons.map((s) => ({ season: s.season, logs: withResultOnly(teamId, s.season, s.logs, resultOnlyBySeason) })),
    ]),
  );
}

type TeamGameLogWithSeason = TeamGameLog & { season: string };

interface RawRecordCandidate {
  value: number;
  teamId: string;
  season: string;
  scheduleKey?: string;
  date?: string;
  opponentTeamId?: string;
  isHome?: boolean;
  made?: number;
  attempted?: number;
  /** 逆転勝利・逆転負け・最大のランのみ（teamRecordDetail） */
  finalOwn?: number;
  finalOpp?: number;
  runFromSec?: number;
  runToSec?: number;
  runOwnBefore?: number;
  runOppBefore?: number;
}

/**
 * 「B.PREMIER（旧B1）レコード」用（Batch 5）。競技順位方式（同値は同順位、次の順位は
 * その分飛ばす）で上位20位までを返す（20位タイが複数あれば20位超の行数になりうる）。
 * 同値のタイブレークはteamId昇順→日付/シーズン昇順で決定的にする（既存のbuildRankTable()の
 * 「同値はteamId昇順」という方針を踏襲）
 */
function rankTopEntries(candidates: RawRecordCandidate[], lowerIsBetter: boolean): LeagueRecordEntry[] {
  const sorted = [...candidates].sort((a, b) => {
    const diff = lowerIsBetter ? a.value - b.value : b.value - a.value;
    if (diff !== 0) return diff;
    // 成功率は、同じ率の中で試投数の多い試合を上に、同じなら新しい試合から（2026-09-27）
    if (a.attempted !== undefined && b.attempted !== undefined) {
      return b.attempted - a.attempted || (b.date ?? b.season).localeCompare(a.date ?? a.season) || Number(a.teamId) - Number(b.teamId);
    }
    const teamDiff = Number(a.teamId) - Number(b.teamId);
    if (teamDiff !== 0) return teamDiff;
    return (a.date ?? a.season).localeCompare(b.date ?? b.season);
  });
  const result: LeagueRecordEntry[] = [];
  let rank = 0;
  let prevValue: number | null = null;
  for (let i = 0; i < sorted.length; i++) {
    const c = sorted[i]!;
    if (prevValue === null || c.value !== prevValue) {
      rank = i + 1;
      prevValue = c.value;
    }
    if (rank > TOP_N) break;
    result.push({ rank, ...c });
  }
  return result;
}

/**
 * 「B.PREMIER（旧B1）レコード」タブ用（Batch 5）。career/clubRecord/seasonSpecial
 * （既存、各クラブの自己ベスト値でクラブ間を順位付け・クラブ数上限）とは異なり、
 * こちらは個々の試合・シーズンの記録をチーム横断でそのままトップ20化する
 * （同一クラブが複数回登場しうる）。対象はTEAM_RECORD_STATS・最多勝利数/最多連勝のみ
 * （通算成績・ホーム/アウェイ限定版は対象外、ユーザー指定）
 */
function computeTopRecords(
  careerDataByTeam: Map<string, TeamSeasonLogs[]>,
  streakDataByTeam: Map<string, TeamSeasonLogs[]>,
  completedRegularSeasons: Set<string>,
): {
  clubRecordTop20: LeagueTeamRankingsFile["clubRecordTop20"];
  seasonSpecialTop20: LeagueTeamRankingsFile["seasonSpecialTop20"];
  seasonWorstTop20: LeagueSeasonWorstTop20;
} {
  const seasonWorstTop20: LeagueSeasonWorstTop20 = {
    regular: { losses: [], lossStreak: [] },
    playoff: { losses: [], lossStreak: [] },
    both: { losses: [], lossStreak: [] },
  };
  const offseason = isOffseasonMonth();
  const clubRecordTop20: LeagueTeamRankingsFile["clubRecordTop20"] = { regular: {}, playoff: {}, both: {} };
  const seasonSpecialTop20: LeagueTeamRankingsFile["seasonSpecialTop20"] = {
    regular: { wins: [], streak: [] },
    playoff: { wins: [], streak: [] },
    both: { wins: [], streak: [] },
  };

  for (const gameType of GAME_TYPES) {
    const recordCandidates = new Map<string, RawRecordCandidate[]>();
    const winsCandidates: RawRecordCandidate[] = [];
    const streakCandidates: RawRecordCandidate[] = [];
    const lossesCandidates: RawRecordCandidate[] = [];
    const lossStreakCandidates: (RawRecordCandidate & { ongoing: boolean })[] = [];
    const streakSeasonsOf = (teamId: string) => new Map((streakDataByTeam.get(teamId) ?? []).map((s) => [s.season, s.logs] as const));

    for (const [teamId, seasons] of careerDataByTeam) {
      const flat: TeamGameLogWithSeason[] = seasons.flatMap((s) => s.logs.map((g) => ({ ...g, season: s.season })));
      const filtered = filterByGameType(flat, gameType) as TeamGameLogWithSeason[];

      for (const def of TEAM_RECORD_STATS) {
        const pool = def.filter ? filtered.filter(def.filter) : filtered;
        for (const g of pool) {
          const arr = recordCandidates.get(def.key) ?? [];
          arr.push({
            value: def.value(g),
            teamId,
            season: g.season,
            scheduleKey: g.scheduleKey,
            date: g.date,
            opponentTeamId: g.opponentTeamId,
            isHome: g.isHome,
            ...(def.fraction ? { made: def.fraction(g)[0], attempted: def.fraction(g)[1] } : {}),
            ...teamRecordDetail(def.key, g),
          });
          recordCandidates.set(def.key, arr);
        }
      }

      for (const s of seasons) {
        const f = filterByGameType(s.logs, gameType);
        if (f.length === 0) continue;
        winsCandidates.push({ value: f.filter((g) => g.win).length, teamId, season: s.season });
        // 連勝は結果だけの試合も数える（DESIGN.md 269章）
        const withExtra = filterByGameType(streakSeasonsOf(teamId).get(s.season) ?? s.logs, gameType);
        streakCandidates.push({ value: longestWinStreak(withExtra), teamId, season: s.season });
        if (gameType === "regular") {
          // ワースト側（チーム詳細「クラブレコード」のシーズン記録のワーストと同じ対象）。最多敗戦数は、レギュラーシーズンの全試合が終わった
          // シーズンだけで、試合数のそろわないシーズンを外す（勝敗の数に結果だけの試合は足さない）。最多連敗は全シーズンで、進行中のシーズンも含める
          if (completedRegularSeasons.has(s.season) && !SHORTENED_REGULAR_SEASONS.includes(s.season)) {
            lossesCandidates.push({ value: f.filter((g) => !g.win).length, teamId, season: s.season });
          }
          const running = !offseason && s.season >= currentSeason() && !completedRegularSeasons.has(s.season);
          const run = longestRun(s.season, withExtra, "loss", running);
          if (run) lossStreakCandidates.push({ value: run.length, teamId, season: s.season, ongoing: run.ongoing });
        }
      }
    }

    for (const def of TEAM_RECORD_STATS) {
      const candidates = recordCandidates.get(def.key) ?? [];
      clubRecordTop20[gameType][def.key] = rankTopEntries(candidates, def.lowerIsBetter ?? false);
    }
    seasonSpecialTop20[gameType].wins = rankTopEntries(winsCandidates, false);
    seasonSpecialTop20[gameType].streak = rankTopEntries(streakCandidates, false);
    seasonWorstTop20[gameType].losses = rankTopEntries(lossesCandidates, false);
    seasonWorstTop20[gameType].lossStreak = rankTopEntries(lossStreakCandidates, false) as LeagueSeasonWorstEntry[];
  }

  return { clubRecordTop20, seasonSpecialTop20, seasonWorstTop20 };
}

/**
 * 1試合の記録のワースト・被記録（ランキングページの個人／チーム > 1試合記録 > 歴代。DESIGN.md 191章）。clubRecordTop20 と同じ作り方で、
 * 項目の定義と向きだけが違う。ワーストは TEAM_RECORD_STATS のうちワーストの対象の項目（worstEligible が false でないもの）を、
 * 少ない方が良い項目（失点・ターンオーバー・ファウル）は多い方、それ以外は少ない方から並べる。被記録は TEAM_AGAINST_RECORD_STATS
 * （対戦相手がそのチーム相手に記録した値）の多い方から並べる。ホーム/アウェイ限定版は作らない
 */
function computeWorstAndAgainstTop20(careerDataByTeam: Map<string, TeamSeasonLogs[]>): {
  clubRecordWorstTop20: NonNullable<LeagueTeamRankingsFile["clubRecordWorstTop20"]>;
  clubRecordAgainstTop20: NonNullable<LeagueTeamRankingsFile["clubRecordAgainstTop20"]>;
} {
  const clubRecordWorstTop20: NonNullable<LeagueTeamRankingsFile["clubRecordWorstTop20"]> = { regular: {}, playoff: {}, both: {} };
  const clubRecordAgainstTop20: NonNullable<LeagueTeamRankingsFile["clubRecordAgainstTop20"]> = { regular: {}, playoff: {}, both: {} };

  const collect = (
    defs: typeof TEAM_RECORD_STATS,
    lowerIsBetterOf: (def: (typeof TEAM_RECORD_STATS)[number]) => boolean,
    filtered: TeamGameLogWithSeason[][],
    teamIds: string[],
  ): Record<string, LeagueRecordEntry[]> => {
    const out: Record<string, LeagueRecordEntry[]> = {};
    for (const def of defs) {
      const candidates: RawRecordCandidate[] = [];
      filtered.forEach((logs, i) => {
        const pool = def.filter ? logs.filter(def.filter) : logs;
        for (const g of pool) {
          candidates.push({
            value: def.value(g),
            teamId: teamIds[i]!,
            season: g.season,
            scheduleKey: g.scheduleKey,
            date: g.date,
            opponentTeamId: g.opponentTeamId,
            isHome: g.isHome,
            ...(def.fraction ? { made: def.fraction(g)[0], attempted: def.fraction(g)[1] } : {}),
          });
        }
      });
      out[def.key] = rankTopEntries(candidates, lowerIsBetterOf(def));
    }
    return out;
  };

  for (const gameType of GAME_TYPES) {
    const teamIds = [...careerDataByTeam.keys()];
    const filtered = teamIds.map((teamId) => {
      const flat: TeamGameLogWithSeason[] = careerDataByTeam.get(teamId)!.flatMap((s) => s.logs.map((g) => ({ ...g, season: s.season })));
      return filterByGameType(flat, gameType) as TeamGameLogWithSeason[];
    });
    clubRecordWorstTop20[gameType] = collect(
      TEAM_RECORD_STATS.filter((d) => d.worstEligible !== false),
      (d) => !(d.lowerIsBetter ?? false),
      filtered,
      teamIds,
    );
    clubRecordAgainstTop20[gameType] = collect(TEAM_AGAINST_RECORD_STATS, () => false, filtered, teamIds);
  }
  return { clubRecordWorstTop20, clubRecordAgainstTop20 };
}

/**
 * クォーター別・前後半別（DESIGN.md 143章。延長戦は含めない）。記録側の3種（最多得点・最少失点・最大得失点差）×6区間について、
 * 各クラブの自己ベストでの順位（periodRecord）とリーグ史上の試合の上位20位（periodRecordTop20）、
 * 通算の区間別1試合平均の各クラブの順位（periodCareerAverage）を作る。ホーム/アウェイ限定版は作らない
 */
function computePeriodRankings(careerDataByTeam: Map<string, TeamSeasonLogs[]>): {
  periodRecord: NonNullable<LeagueTeamRankingsFile["periodRecord"]>;
  periodRecordTop20: NonNullable<LeagueTeamRankingsFile["periodRecordTop20"]>;
  periodCareerAverage: NonNullable<LeagueTeamRankingsFile["periodCareerAverage"]>;
} {
  const periodRecord: NonNullable<LeagueTeamRankingsFile["periodRecord"]> = { regular: {}, playoff: {}, both: {} };
  const periodRecordTop20: NonNullable<LeagueTeamRankingsFile["periodRecordTop20"]> = { regular: {}, playoff: {}, both: {} };
  const periodCareerAverage: NonNullable<LeagueTeamRankingsFile["periodCareerAverage"]> = { regular: {}, playoff: {}, both: {} };
  // 上位20位は記録・ワーストの6種すべて、クラブごとの自己ベスト（periodRecord）は記録側の3種だけ

  for (const gameType of GAME_TYPES) {
    const teamLogs = [...careerDataByTeam].map(([teamId, seasons]) => ({
      teamId,
      logs: filterByGameType(
        seasons.flatMap((s) => s.logs.map((g) => ({ ...g, season: s.season }))),
        gameType,
      ) as TeamGameLogWithSeason[],
    }));

    for (const period of PERIOD_KEYS) {
      for (const kind of PERIOD_RECORD_KINDS) {
        const statKey = periodRecordStatKey(period, kind.key);
        const bests: { teamId: string; value: number; entry: Omit<LeaguePeriodClubBestEntry, "rank" | "totalTeams"> }[] = [];
        const candidates: (RawRecordCandidate & { ownPoints: number; oppPoints: number; fromPbp: boolean })[] = [];
        for (const { teamId, logs } of teamLogs) {
          const ranked = rankPeriodGames(logs, period, kind.key);
          if (ranked.length === 0) continue;
          const top = ranked[0]!;
          bests.push({
            teamId,
            value: top.value,
            entry: {
              value: top.value,
              scheduleKey: top.game.scheduleKey,
              season: top.game.season,
              date: top.game.date,
              opponentTeamId: top.game.opponentTeamId,
              isHome: top.game.isHome,
              ownPoints: top.score.pts,
              oppPoints: top.score.oppPts,
              otherGames: ranked.filter((r) => r.rank === 1).length - 1,
            },
          });
          for (const r of ranked) {
            candidates.push({
              value: r.value,
              teamId,
              season: r.game.season,
              scheduleKey: r.game.scheduleKey,
              date: r.game.date,
              opponentTeamId: r.game.opponentTeamId,
              isHome: r.game.isHome,
              ownPoints: r.score.pts,
              oppPoints: r.score.oppPts,
              fromPbp: r.score.fromPbp,
            });
          }
        }
        // クォーター別は同じ値のクラブが多いので、既存の通算成績・クラブレコード（teamId 順の連番）と違い、同じ値は同じ順位にする
        // （次の順位はその分飛ばす。同じ値の中は記録した日付の古い順）
        const sortedBests = [...bests].sort(
          (a, b) => (kind.lowerFirst ? a.value - b.value : b.value - a.value) || a.entry.date.localeCompare(b.entry.date),
        );
        const table: Record<string, LeaguePeriodClubBestEntry> = {};
        let rank = 0;
        sortedBests.forEach((b, i) => {
          if (i === 0 || b.value !== sortedBests[i - 1]!.value) rank = i + 1;
          table[b.teamId] = { ...b.entry, rank, totalTeams: sortedBests.length };
        });
        if (kind.mode === "record") periodRecord[gameType][statKey] = table;
        periodRecordTop20[gameType][statKey] = rankTopEntries(candidates, kind.lowerFirst).map((e) => {
          // rankTopEntries は候補の追加の項目（区間の得点・失点）も引き継ぐ。fromPbp は補った試合だけ残す
          const { fromPbp, ...rest } = e as LeagueRecordEntry & { fromPbp?: boolean };
          return fromPbp ? { ...rest, fromPbp } : rest;
        });
      }

      const averages = teamLogs
        .map(({ teamId, logs }) => ({ teamId, avg: periodAverage(logs, period) }))
        .filter((a): a is { teamId: string; avg: NonNullable<typeof a.avg> } => a.avg !== null)
        // 延長は、延長のあった試合が3試合以上のクラブだけで順位を付ける（DESIGN.md 256章の決定4）
        .filter((a) => period !== "ot" || a.avg.games >= OVERTIME_MIN_TEAM_GAMES);
      for (const stat of PERIOD_AVERAGE_STATS) {
        periodCareerAverage[gameType][periodAverageStatKey(period, stat.key)] = buildRankTable(
          averages.map((a) => ({ teamId: a.teamId, value: a.avg[stat.key] })),
          stat.lowerFirst,
        );
      }
    }
  }
  return { periodRecord, periodRecordTop20, periodCareerAverage };
}

/** careerDataByTeamの各チームの試合ログを、指定venue（ホーム/アウェイ）のみに絞り込む。
 * venue===nullはそのまま（トータル、絞り込みなし） */
function filterCareerDataByVenue(
  careerDataByTeam: Map<string, TeamSeasonLogs[]>,
  venue: "home" | "away" | null,
): Map<string, TeamSeasonLogs[]> {
  if (venue === null) return careerDataByTeam;
  const isHome = venue === "home";
  return new Map(
    [...careerDataByTeam].map(([teamId, seasons]) => [
      teamId,
      seasons.map((s) => ({ season: s.season, logs: s.logs.filter((g) => g.isHome === isHome) })),
    ]),
  );
}

async function main() {
  const careerDataByTeam = await loadCareerDataByTeam();
  console.log(`対象クラブ数（オールスター等の擬似チームを除く）: ${careerDataByTeam.size}`);

  const seasonNames = [...new Set([...careerDataByTeam.values()].flatMap((seasons) => seasons.map((s) => s.season)))].sort();
  const resultOnlyBySeason = await loadResultOnlyBySeason(seasonNames);
  const completedRegularSeasons = await loadCompletedRegularSeasons(seasonNames);
  const streakDataByTeam = addResultOnly(careerDataByTeam, resultOnlyBySeason);

  const total = computeCategoryRankings(careerDataByTeam, streakDataByTeam);
  const home = computeCategoryRankings(filterCareerDataByVenue(careerDataByTeam, "home"), filterCareerDataByVenue(streakDataByTeam, "home"));
  const away = computeCategoryRankings(filterCareerDataByVenue(careerDataByTeam, "away"), filterCareerDataByVenue(streakDataByTeam, "away"));
  const { clubRecordTop20, seasonSpecialTop20, seasonWorstTop20 } = computeTopRecords(careerDataByTeam, streakDataByTeam, completedRegularSeasons);
  const { periodRecord, periodRecordTop20, periodCareerAverage } = computePeriodRankings(careerDataByTeam);
  const { clubRecordWorstTop20, clubRecordAgainstTop20 } = computeWorstAndAgainstTop20(careerDataByTeam);
  console.log(
    `[クォーター別レコード] 1Q最多得点の対象クラブ数(regular)=${Object.keys(periodRecord.regular["q1:mostPts"] ?? {}).length} / ` +
      `上位20位の件数(regular, 1Q最多得点)=${periodRecordTop20.regular["q1:mostPts"]?.length ?? 0}`,
  );
  console.log(
    `[B.PREMIERレコード] 得点トップ20件数(regular)=${clubRecordTop20.regular.pts?.length ?? 0} / ` +
      `最多勝利数トップ20件数(regular)=${seasonSpecialTop20.regular.wins.length}`,
  );

  for (const [label, r] of [
    ["total", total],
    ["home", home],
    ["away", away],
  ] as const) {
    console.log(
      `[${label}] career対象クラブ数(wins基準/regular)=${Object.keys(r.career.regular.wins ?? {}).length} / ` +
        `clubRecord対象クラブ数(pts基準/regular)=${Object.keys(r.clubRecord.regular.pts ?? {}).length} / ` +
        `seasonSpecial対象クラブ数(wins基準/regular)=${Object.keys(r.seasonSpecial.regular.wins).length}`,
    );
  }

  const file: LeagueTeamRankingsFile & { seasonWorstTop20: LeagueSeasonWorstTop20 } = {
    generatedAt: new Date().toISOString(),
    career: total.career,
    clubRecord: total.clubRecord,
    seasonSpecial: total.seasonSpecial,
    careerHome: home.career,
    careerAway: away.career,
    clubRecordHome: home.clubRecord,
    clubRecordAway: away.clubRecord,
    seasonSpecialHome: home.seasonSpecial,
    seasonSpecialAway: away.seasonSpecial,
    clubRecordTop20,
    clubRecordWorstTop20,
    clubRecordAgainstTop20,
    seasonSpecialTop20,
    seasonWorstTop20,
    periodRecord,
    periodRecordTop20,
    periodCareerAverage,
  };

  // 作った時刻以外が前回と同じなら書き換えない（夜間実行で変化の無い日にコミット・デプロイを起こさない。DESIGN.md 143-4）
  const changed = await writeJsonIfChanged(path.join(crossDirOf(CATEGORY), "league-team-rankings.json"), file as unknown as Record<string, unknown>);
  if (!changed) {
    console.log("\n内容に変化が無いため、data/league-team-rankings.jsonは書き換えませんでした");
    return;
  }
  console.log("\ndata/league-team-rankings.jsonに保存しました");
}

main();
