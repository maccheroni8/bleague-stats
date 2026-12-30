// data/{season}/games/*.json（生データ）から teams.json / players.json を再生成する。
// 生データを正とし、集計は都度作り直す（DESIGN.md 5章）。ティアAの基本＋一部アドバンスドスタッツが対象。
//
// 使い方:
//   npm run aggregate -- --season 2025-26                # B.PREMIER（従来通り、data/{season}/配下）
//   npm run aggregate -- --season 2025-26 --category one # B.ONE（data/{season}/one/配下。DESIGN.md 14章）

import { classifyForcedTurnover } from "../shared/forcedTurnover.ts";
import path from "node:path";
import { existsSync, readdirSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { DATA_DIR, gamesDir, readAllGames, readJson, seasonDirName, writeJson, writeJsonIfChanged } from "./lib/storage.ts";
import {
  eff,
  efgPct,
  estimatedPossessions,
  finalizePer,
  ftRate,
  individualDefRtg,
  individualOffRtg,
  offensiveRating,
  orbPct,
  pace,
  parsePlayTime,
  perConstants,
  safeDiv,
  tovPct,
  tsPct,
  uPer,
  usagePct,
  type OliverBoxStats,
  type PerLeagueTotals,
  playerPpp,
} from "../shared/formulas.ts";
import {
  STINT_COUNT_KEYS,
  computeOnCourtRatings,
  onCourtPeriodCount,
  periodRangeSeconds,
  reconstructOnCourt,
  PLAYER_EVENT_KEYS,
  sumCountsByPeriod,
  substitutionModelForSeason,
  type OnCourtReconstruction,
  type PlayerOnCourtRatings,
} from "../shared/onCourt.ts";
import { playedForeignCounts, playedForeignFields, type PlayedForeignCount } from "../shared/playedForeignCount.ts";
import { benchForeignCounts, on4Feasible, on4RuleApplies } from "../shared/on4Possible.ts";
import { judgeClutch } from "../shared/clutchTime.ts";
import { computeForeignPlayerCourtSeconds, foreignCourtSecondsArray, playerForeignOnCourt, type ForeignOverLimitTally, type PlayerForeignOnCourt } from "../shared/foreignOnCourt.ts";
import { buildMiscEventCounts, countTechnicalFouls, teamPointsBreakdown, type MiscEventCounts } from "../shared/teamGameEvents.ts";
import { computePointsOffTurnovers } from "../shared/pointsOffTurnovers.ts";
import { computeFastbreakPoints, computePointsInPaint, computeSecondChancePoints } from "../shared/playTypePoints.ts";
import { assistPointsByAssister, computeAssistedScoring, type AssistedScoringCounts } from "../shared/assistedScoring.ts";
import { gameShotStreakSummary } from "../shared/shotStreaks.ts";
import { hasOnCourtValues, fgAssistsByPlayer, playerOnCourtByPeriod, sumOverPeriods, teamOnCourtQuality, teamStintTotals } from "../shared/playerOnCourt.ts";
import { buildOfficialPaintSplit, type PaintSplitCounts as OfficialPaintSplitCounts } from "../shared/paintSplit.ts";
import { TEAM_NAMES, teamDivisionForSeason } from "./lib/divisions.ts";
import { computeClinchEvents, computePremierRace, premierChampion, type RaceTeamInput } from "./lib/playoffRace.ts";
import { clinchTypesForSeason, isInWildcardPool, postseasonFormat } from "../shared/postseasonFormat.ts";
import { rankStandingsTeams, recordHeadToHeadResult, type HeadToHeadTable } from "../shared/standingsRank.ts";
import { seasonCoverage } from "./lib/seasonCoverage.ts";
import { currentSeason } from "./lib/season.ts";
import { measureOrUndefined, resolveSeasonProfile } from "../shared/seasonProfile.ts";
import { makeClassifier, type ClassifyAt, type SeasonRegistrationFile } from "../shared/registration.ts";
import { seasonRuleFor } from "../shared/seasonRules.ts";
import { sumTeamSeasonMisc } from "../shared/teamSeasonMisc.ts";
import { filterByGameType } from "../shared/gameType.ts";
import { opponentOliverBox, teamOliverBox } from "../shared/teamSeasonTotals.ts";
import { teamTotalsForTransferredPlayer } from "../shared/transferredTeamTotals.ts";
import { teamTotalsForPlayedGames } from "../shared/playedTeamTotals.ts";
import { gameMaxMargins } from "../shared/gameMargins.ts";
import { clutchByPlayer, maxRuns, scoringSequence, type TeamRun } from "../shared/gameFlow.ts";
import { buildAssistPairsFile, sortedAssistPairRows, type AssistPairRow } from "../shared/assistPairs.ts";
import { overtimeCount } from "../shared/gamePeriods.ts";
import {
  nonZeroFoulCategoryFields,
  opponentFoulCategoryFields,
} from "../shared/foulCodes.ts";
import { isExhibitionGame } from "./lib/exhibitionGames.ts";
import { classifyGameType } from "./lib/gameType.ts";
import type {
  SeasonRules,
  BoxscoreRow,
  Category,
  CurrentRosterFile,
  PlayerPageSeasonsFile,
  Division,
  DivisionHistoryFile,
  GameSummary,
  GameType,
  HeadToHeadRecord,
  HeadToHeadTeamRow,
  LineupAggregate,
  PlayByPlayEvent,
  PlayerGameLog,
  PlayerForeignFile,
  PlayerMasterEntry,
  PlayoffRaceFile,
  ScheduleFile,
  SeasonEntry,
  SeasonPositionsFile,
  SeasonProfilesFile,
  SeasonRostersFile,
  StandingsSnapshot,
  StandingsTeamSnapshot,
  ShotTypeBreakdown,
  StoredGame,
  TeamForcedTurnovers,
  TeamGameLog,
  TeamSeasonRawTotals,
  TeamLineupsFile,
  TeamStintsFile,
  LeagueAverageFile,
  TeamSummary,
  YahooGamePbp,
  YahooShotEvent,
  YahooTurnoverEvent,
} from "../shared/types.ts";
import { toResultOnlyScore, type ResultOnlyGameEntry, type ResultOnlyScore, type ScheduleFileExtended } from "../shared/resultOnlyGames.ts";
import { isMainModule } from "./lib/isMain.ts";
import { regulationPeriodScores } from "../shared/periodPoints.ts";
import { buildPeriodAveragesFile } from "./lib/periodAverages.ts";
import { nextSeasonName, normalizePlayerName, type SeasonNameSource } from "../shared/playerName.ts";

const SEASON_DIR_PATTERN = /^\d{4}-\d{2}$/;

/**
 * そのシーズンに実際の試合データ（games/配下に.json.gzが1件以上）があるか確認する。
 * data/{season}/ディレクトリ自体はscrape-schedule.tsが開幕前から日程だけ先行収集するため
 * シーズン開始前でも存在しうる（2026-08時点の2026-27シーズンで実際に発生）。ディレクトリの
 * 存在有無だけでseasons.jsonに載せると、試合が1件も無い「開幕前の次シーズン」が
 * 文字列ソートの末尾＝「最新シーズン」としてフロントエンドのデフォルト値解決
 * （src/App.tsxのAppShell）に誤って採用されてしまう（2026-08-18に発覚した不具合）
 */
function seasonHasGames(season: string): boolean {
  const dir = gamesDir(season);
  if (!existsSync(dir)) return false;
  return readdirSync(dir).some((f) => f.endsWith(".json.gz"));
}

/**
 * 開幕前でも、scrape-schedule.tsが先行収集した日程（schedule.jsonのscheduleKeys/
 * upcomingGames）が1件以上あるか。日程ページでシーズン選択できるようにするため、
 * seasonHasGames()がfalseの開幕前シーズンでもこちらがtrueならseasonsFileに含める
 * （hasCompletedGames: falseとして。DESIGN.md参照）
 */
async function seasonHasSchedule(season: string): Promise<boolean> {
  const file = await readJson<ScheduleFile>(path.join(DATA_DIR, seasonDirName(season), "schedule.json"));
  if (!file) return false;
  return file.scheduleKeys.length > 0 || file.upcomingGames.length > 0;
}

/** data/{season}/yahoo/配下に実際に取得済みのYahoo PBPファイルが1件以上あるか（DESIGN.md参照） */
function seasonHasYahooPbp(season: string): boolean {
  const dir = path.join(DATA_DIR, season, "yahoo");
  if (!existsSync(dir)) return false;
  return readdirSync(dir).some((f) => f.endsWith(".json.gz") && f !== "_validation-report.json.gz");
}

function emptyForcedTurnovers(): TeamForcedTurnovers {
  return {
    gamesWithData: 0,
    offensiveFoul: 0,
    violation24sec: 0,
    backcourtViolation: 0,
    violation5sec: 0,
    violation8sec: 0,
    otherDead: 0,
    live: 0,
  };
}

/**
 * シーズン中の各試合について、取得済みのYahoo PBPデータ（data/{season}/yahoo/{scheduleKey}.json）
 * があれば読み込み、チーム単位でターンオーバーの種類別カウントを両方向で積算する
 * （Phase H6）。B.ONE等ではYahoo PBPデータ自体が存在しないため、呼び出し側で
 * category==="premier"の時のみ呼ぶ想定（未取得試合は静かにスキップし、gamesWithDataで
 * 実際にカバーできた試合数を残す）
 * - forced: 相手に強制した＝相手から奪ったターンオーバー（自チームのディフェンス成果）
 * - committed: 自チームが犯した＝相手に強制されたターンオーバー（自チームのオフェンス課題）
 */
async function buildForcedTurnoversByTeam(
  season: string,
  games: StoredGame[],
): Promise<{
  forced: Map<string, TeamForcedTurnovers>;
  committed: Map<string, TeamForcedTurnovers>;
  /** 試合ごとの自チームの forced・committed（"チームID|ScheduleKey"。全試合区分。記録の無い試合は無し。DESIGN.md 333章） */
  byTeamGame: Map<string, { forced: TeamForcedTurnovers; committed: TeamForcedTurnovers }>;
}> {
  const forced = new Map<string, TeamForcedTurnovers>();
  const committed = new Map<string, TeamForcedTurnovers>();
  const byTeamGame = new Map<string, { forced: TeamForcedTurnovers; committed: TeamForcedTurnovers }>();
  const ensure = (byTeam: Map<string, TeamForcedTurnovers>, teamId: string): TeamForcedTurnovers => {
    let t = byTeam.get(teamId);
    if (!t) {
      t = emptyForcedTurnovers();
      byTeam.set(teamId, t);
    }
    return t;
  };
  for (const game of games) {
    const pbp = await readJson<YahooGamePbp>(path.join(DATA_DIR, season, "yahoo", `${game.scheduleKey}.json`));
    if (!pbp) continue;
    // 試合ごとの値（試合全体。全試合区分）。試合ログに保存し、画面は期間・相手・試合種別で絞ってから足す
    const ids = [game.homeTeam.id, game.awayTeam.id];
    const perGame = new Map<string, { forced: TeamForcedTurnovers; committed: TeamForcedTurnovers }>(
      ids.map((id) => [id, { forced: { ...emptyForcedTurnovers(), gamesWithData: 1 }, committed: { ...emptyForcedTurnovers(), gamesWithData: 1 } }]),
    );
    for (const to of pbp.turnovers) {
      // toの主体（teamId）はターンオーバーを犯した側＝相手にとっての「強制した」側は対戦相手の方
      const forcingTeamId = to.teamId === game.homeTeam.id ? game.awayTeam.id : game.homeTeam.id;
      const bucket = classifyForcedTurnover(to);
      const f = perGame.get(forcingTeamId);
      const c = perGame.get(to.teamId);
      if (f) f.forced[bucket] += 1;
      if (c) c.committed[bucket] += 1;
    }
    for (const [id, v] of perGame) byTeamGame.set(`${id}|${game.scheduleKey}`, v);
    // teams.jsonの他フィールド（totals等）と同じくレギュラーシーズンのみをシーズンの合計にする
    // （processTeams()がgameType==="regular"のみ加算するのと同じ方針）。合計は試合ごとの値を足したもの
    if (classifyGameType(game.raw.Game.ConventionNameJ) !== "regular") continue;
    const addTo = (t: TeamForcedTurnovers, add: TeamForcedTurnovers) => {
      for (const k of Object.keys(add) as (keyof TeamForcedTurnovers)[]) t[k] += add[k];
    };
    for (const [id, v] of perGame) {
      addTo(ensure(forced, id), v.forced);
      addTo(ensure(committed, id), v.committed);
    }
  }
  return { forced, committed, byTeamGame };
}

/** buildShotTypeBreakdownsの内部ヘルパー。1本のショットをキー（playerIdまたはteamId）単位の内訳に加算する */
function accumulateShotType(byKey: Map<string, ShotTypeBreakdown>, key: string, shot: YahooShotEvent): void {
  const breakdown = byKey.get(key) ?? {};
  const split = breakdown[shot.shotType] ?? {
    twoPoint: { made: 0, attempted: 0 },
    threePoint: { made: 0, attempted: 0 },
  };
  const counts = shot.shotValue === 3 ? split.threePoint : split.twoPoint;
  counts.attempted += 1;
  if (shot.made) counts.made += 1;
  breakdown[shot.shotType] = split;
  byKey.set(key, breakdown);
}

/**
 * シュートタイプ別の成功/試投カウントを選手ごと・チームごとにシーズン集計する（Yahoo!スポーツ
 * play-by-play由来、レギュラーシーズンのみ・取得済み試合のみ。DESIGN.md参照）。teams.jsonの
 * forcedTurnoversと同じく、B.ONE等（Yahoo PBPデータ自体が存在しない）では
 * category==="premier"の時のみ呼ぶ想定。チーム集計（byTeam）はplayer.jsonのshotTypesと同じ
 * データを選手単位ではなくteamId単位で合算したもの（TeamSummary.shotTypes用）
 */
async function buildShotTypeBreakdowns(
  season: string,
  games: StoredGame[],
): Promise<{
  byPlayer: Map<string, ShotTypeBreakdown>;
  byTeam: Map<string, ShotTypeBreakdown>;
  /** 相手チームのシュートタイプ別（同じ試合の相手のショットを自チームの側に足す。レギュラーシーズン。DESIGN.md 304章） */
  opponentByTeam: Map<string, ShotTypeBreakdown>;
  /** スポーツナビの記録がある試合の数（レギュラーシーズン。全チームスタッツ Shooting の平均の分母） */
  gamesByTeam: Map<string, number>;
  /** 試合ごとの自チーム・相手（"チームID|ScheduleKey"。全試合区分。記録の無い試合は無し） */
  byTeamGame: Map<string, { own: ShotTypeBreakdown; opp: ShotTypeBreakdown }>;
}> {
  const byPlayer = new Map<string, ShotTypeBreakdown>();
  const byTeam = new Map<string, ShotTypeBreakdown>();
  const opponentByTeam = new Map<string, ShotTypeBreakdown>();
  const gamesByTeam = new Map<string, number>();
  const byTeamGame = new Map<string, { own: ShotTypeBreakdown; opp: ShotTypeBreakdown }>();
  for (const game of games) {
    const regular = classifyGameType(game.raw.Game.ConventionNameJ) === "regular";
    const pbp = await readJson<YahooGamePbp>(path.join(DATA_DIR, season, "yahoo", `${game.scheduleKey}.json`));
    if (!pbp) continue;
    const ids = [game.homeTeam.id, game.awayTeam.id];
    const perGame = new Map<string, ShotTypeBreakdown>();
    const perGameOpp = new Map<string, ShotTypeBreakdown>();
    for (const id of ids) {
      perGame.set(id, {});
      perGameOpp.set(id, {});
      if (regular) gamesByTeam.set(id, (gamesByTeam.get(id) ?? 0) + 1);
    }
    for (const shot of pbp.shots) {
      if (!shot.shotType) continue;
      if (regular) {
        accumulateShotType(byTeam, shot.teamId, shot);
        if (shot.playerId) accumulateShotType(byPlayer, shot.playerId, shot);
      }
      // 相手の側: この試合の2チームのどちらかのショットだけ（知らないチームIDを相手として扱わない）
      if (!ids.includes(shot.teamId)) continue;
      const opponentId = shot.teamId === ids[0] ? ids[1]! : ids[0]!;
      if (regular) accumulateShotType(opponentByTeam, opponentId, shot);
      accumulateShotType(perGame, shot.teamId, shot);
      accumulateShotType(perGameOpp, opponentId, shot);
    }
    for (const id of ids) byTeamGame.set(`${id}|${game.scheduleKey}`, { own: perGame.get(id)!, opp: perGameOpp.get(id)! });
  }
  return { byPlayer, byTeam, opponentByTeam, gamesByTeam, byTeamGame };
}

/**
 * data/配下に存在する、かつ実際の試合データ（または開幕前の先行収集済み日程）がある
 * シーズンディレクトリを走査してdata/seasons.jsonを再生成する。どのシーズンをaggregateしても
 * 全シーズン分を書き直す（冪等）ため、専用の実行手順は不要。
 *
 * 確定済み試合が1件も無い開幕前シーズンも、schedule.jsonに日程が先行登録されていれば
 * （scrape-schedule.tsの仕様。DESIGN.md参照）含める（日程ページでシーズン選択できるように
 * するため）。ただし`hasCompletedGames: false`として区別し、src/App.tsxの「?season=未指定時の
 * デフォルトシーズン」解決はこのフラグがtrueの最新シーズンを使う（23章のバグの再発防止）。
 */
/**
 * 選手ごとの、個人ページがある（players.json に居る）一番新しいシーズン（B.PREMIER。DESIGN.md 174章）。
 * どのシーズンを集計しても全シーズンの players.json から作り直すので、進行中のシーズンで初めて出場した選手もすぐ反映される
 */
export async function regeneratePlayerPageSeasonsFile(): Promise<void> {
  const entries = await readdir(DATA_DIR, { withFileTypes: true });
  const seasons = entries.filter((e) => e.isDirectory() && SEASON_DIR_PATTERN.test(e.name)).map((e) => e.name).sort();
  const latestSeason: Record<string, string> = {};
  for (const season of seasons) {
    const players = await readJson<{ playerId: string }[]>(path.join(DATA_DIR, season, "players.json"));
    for (const p of players ?? []) latestSeason[p.playerId] = season;
  }
  const file: PlayerPageSeasonsFile = {
    latestSeason: Object.fromEntries(Object.entries(latestSeason).sort(([a], [b]) => a.localeCompare(b))),
  };
  await writeJsonIfChanged(path.join(DATA_DIR, "player-page-seasons.json"), file as unknown as Record<string, unknown>);
}

export async function regenerateSeasonsFile(): Promise<void> {
  const entries = await readdir(DATA_DIR, { withFileTypes: true });
  const candidates = entries
    .filter((e) => e.isDirectory() && SEASON_DIR_PATTERN.test(e.name))
    .map((e) => e.name)
    .sort();
  const seasons: string[] = [];
  for (const season of candidates) {
    if (seasonHasGames(season) || (await seasonHasSchedule(season))) seasons.push(season);
  }
  const seasonsFile: SeasonEntry[] = seasons.map((season) => ({
    season,
    coverage: seasonCoverage(season),
    yahooPbp: seasonHasYahooPbp(season),
    hasCompletedGames: seasonHasGames(season),
  }));
  await writeJson(path.join(DATA_DIR, "seasons.json"), seasonsFile);
}

interface StatTotals {
  gamesPlayed: number;
  gamesStarted: number;
  min: number;
  pts: number;
  oreb: number;
  dreb: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  tov: number;
  pf: number;
  fgm: number;
  fga: number;
  tpm: number;
  tpa: number;
  ftm: number;
  fta: number;
  /** ファウルドローン（相手にファウルを誘発した回数）。EFF計算のFDに対応 */
  foulsDrawn: number;
  /** 被ブロック数。EFF計算のBSRに対応 */
  blockedAgainst: number;
  /**
   * 推定ポゼッション。生データのチーム行に公式POSS値がある試合（fullティア、2022-23シーズン
   * 以降）はその値を、無い試合（pbpNoShotChartティア、2022-23シーズンより前）は
   * gamePossession()でformulas.tsのestimatedPossessions()を試合単位で適用した推定値を、
   * それぞれ試合ごとに合算する（シーズン合計値に対して式を再適用すると比率項の非線形性で
   * 誤差が出るため、必ず試合単位で確定させた値を合算する方針を踏襲する）。
   * 個人行にはPOSSが存在しないため選手集計では常に0のまま
   */
  poss: number;
  /**
   * 個人+/-。生データのPLUSMINUS値をそのまま合算する（Bリーグ公式フィールド。DESIGN.md 2-2章で
   * フィールドの存在自体は確認済みだったが未活用だった。POSS等と同様、算出ロジックの
   * 再実装は不要）。チーム合計行（Category=3）にはPLUSMINUSが存在しないため
   * チーム集計では常に0のまま
   */
  plusMinus: number;
  /**
   * 出場した試合における「その試合のチーム得失点差」の合計（オンコート/オフコート純得失点の
   * 算出用アキュムレータ。個人+/-＝オンコート純得失点そのものなので、この値からplusMinusを
   * 引けばオフコート純得失点になる）。チーム合計行（Category=3）を集計する際は常に0を渡すため
   * チーム集計では使わない
   */
  teamNetSum: number;
  /**
   * テクニカルファウル数（EFF計算専用のアキュムレータ。formulas.tsのeff()参照）。
   * ボックススコアの`FOUL`（=pf）には既に含まれている値だが、公式EFFはテクニカルファウルを
   * 2倍の重みで減点しているため、追加で1回分ずつ加算する必要がある。`PlayByPlays`から
   * countTechnicalFouls()で個別にカウントする（DESIGN.md 14-6章、2026-08-16発見）
   */
  technicalFouls: number;
  /**
   * ベンチ得点（DESIGN.md 12章、2026-08-17実装）。当初はGeniusAPIの`Summaries`に直接
   * 含まれると想定していたが実際には無かったため、既存のボックススコア個人行
   * （Category=1・PeriodCategory=18）の`StartingFlg`と`Point`から、試合単位で
   * 「先発以外（StartingFlg!==1）の選手のPoint合計」を算出しシーズン合計する方式で導出する
   * （benchPointsForGame()参照）。個人集計では常に0のまま（チーム集計専用）
   */
  benchPoints: number;
  /**
   * スタメン得点（DESIGN.md 12章のBENCH PTSと対の指標、Phase H8）。benchPointsForGame()と
   * 同じ試合単位個人行から、先発（StartingFlg===1）のPointを合計する。個人集計では常に0のまま
   */
  starterPoints: number;
  /**
   * 日本人選手の得点（Phase H8）。既存のボックススコア「内訳集計」（日本人選手合計/
   * 外国籍+帰化+アジア特別枠合計、BoxscoreTable.tsx）と同じ選手マスタclassification突合を
   * 試合単位で適用しシーズン合計する。個人集計では常に0のまま
   */
  japanesePoints: number;
  /** 外国籍+帰化+アジア特別枠選手の得点（Phase H8）。japanesePointsと対になる集計 */
  internationalPoints: number;
  /**
   * 外国籍選手のみの得点（Batch 1）。internationalPointsは外国籍+帰化+アジア特別枠を
   * 合算した2分割版だが、これは帰化選手・アジア特別枠を含まない3分割版
   */
  foreignPoints: number;
  /** 帰化選手+アジア特別枠選手の得点（Batch 1）。foreignPointsと対になる集計 */
  naturalizedOrAsianPoints: number;
  /**
   * ペイント内での得点（Phase H10、得点構成の可視化用）。shared/playTypePoints.tsの
   * computePointsInPaint()（得点イベントのPlayTextタグ集計方式、全シーズン対応・ショット
   * チャート座標に依存しない）を試合単位でシーズン合計する。個人集計では常に0のまま。
   * ミッドレンジ得点はこの値と2P得点（(fgm-tpm)*2）の差分として導出するため、
   * 別途フィールドは持たない
   */
  paintPoints: number;
  /**
   * ダブルダブル/トリプルダブル数（PTS/REB/AST/STL/BLKの2桁到達部門数が2以上でDD、3以上でTD。
   * src/lib/boxscoreAggregate.tsのcomputeStatBadge()と同じ閾値をprocessPlayers()内で適用する。
   * チーム集計では意味を持たない値になる（チーム合計は常にほぼ全項目が2桁）ため、
   * processTeams()側では加算しない＝常に0のまま）
   */
  doubleDoubles: number;
  tripleDoubles: number;
  /** 二桁得点試合（PTS10。選手だけ。レギュラーシーズンの出場試合のうち PTS が10以上。DESIGN.md 304章） */
  points10Games?: number;
}

function emptyTotals(): StatTotals {
  return {
    gamesPlayed: 0,
    gamesStarted: 0,
    min: 0,
    pts: 0,
    oreb: 0,
    dreb: 0,
    reb: 0,
    ast: 0,
    stl: 0,
    blk: 0,
    tov: 0,
    pf: 0,
    fgm: 0,
    fga: 0,
    tpm: 0,
    tpa: 0,
    ftm: 0,
    fta: 0,
    foulsDrawn: 0,
    blockedAgainst: 0,
    poss: 0,
    plusMinus: 0,
    teamNetSum: 0,
    technicalFouls: 0,
    benchPoints: 0,
    starterPoints: 0,
    japanesePoints: 0,
    internationalPoints: 0,
    foreignPoints: 0,
    naturalizedOrAsianPoints: 0,
    paintPoints: 0,
    doubleDoubles: 0,
    tripleDoubles: 0,
  };
}

interface OffensiveFoulCounts {
  offensiveFoulsCommitted: number;
  chargesDrawn: number;
}

const ZERO_OFFENSIVE_FOUL_COUNTS: OffensiveFoulCounts = { offensiveFoulsCommitted: 0, chargesDrawn: 0 };

const OFFENSIVE_FOUL_ACTION_CD1 = 23;
const FOUL_DRAWN_ACTION_CD1 = 15;
const MAX_CHARGE_PAIRING_FORWARD_STEPS = 3;

/**
 * オフェンスファウルを犯した回数・チャージを取った回数を選手単位で集計する
 * （src/lib/boxscoreAggregate.tsのbuildOffensiveFoulCounts()と同じロジック。
 * ActionCD1=23〔オフェンスファウル〕の直後・配列内3件以内に出現する相手チームの
 * ActionCD1=15〔ファウルドローン〕とペアリングし、その相手選手をチャージを取った選手とする）
 */
function buildOffensiveFoulCounts(playByPlays: PlayByPlayEvent[]): Map<string, OffensiveFoulCounts> {
  const byPlayer = new Map<string, OffensiveFoulCounts>();
  const bump = (playerId: string | null, key: keyof OffensiveFoulCounts) => {
    if (!playerId) return;
    const entry = byPlayer.get(playerId) ?? { ...ZERO_OFFENSIVE_FOUL_COUNTS };
    entry[key] += 1;
    byPlayer.set(playerId, entry);
  };
  for (let i = 0; i < playByPlays.length; i++) {
    const foulEvent = playByPlays[i];
    if (!foulEvent || foulEvent.ActionCD1 !== OFFENSIVE_FOUL_ACTION_CD1) continue;
    bump(foulEvent.PlayerID1, "offensiveFoulsCommitted");
    for (let j = i + 1; j < playByPlays.length && j <= i + MAX_CHARGE_PAIRING_FORWARD_STEPS; j++) {
      const candidate = playByPlays[j];
      if (!candidate) continue;
      if (candidate.ActionCD1 !== FOUL_DRAWN_ACTION_CD1) continue;
      if (candidate.TeamID && candidate.TeamID !== foulEvent.TeamID) {
        bump(candidate.PlayerID1, "chargesDrawn");
      }
      break;
    }
  }
  return byPlayer;
}

interface PaintSplitCounts {
  paint2m: number;
  paint2a: number;
  mid2m: number;
  mid2a: number;
}

const ZERO_PAINT_SPLIT: PaintSplitCounts = { paint2m: 0, paint2a: 0, mid2m: 0, mid2a: 0 };

/**
 * 選手ごと・チームごとのペイント内外2P内訳（src/lib/boxscoreAggregate.ts と同じ）。2026-09-26 から、ショットチャートの座標ではなく
 * プレーバイプレーの公式の区分（インサイドペイント／アウトサイドペイント、shared/paintSplit.ts）で数える。全シーズンで数えられる
 */
function buildPaintSplitByPlayer(playByPlays: PlayByPlayEvent[]): { byPlayer: Map<string, PaintSplitCounts>; byTeam: Map<string, PaintSplitCounts> } {
  const official = buildOfficialPaintSplit(playByPlays);
  const toMid = (c: OfficialPaintSplitCounts): PaintSplitCounts => ({ paint2m: c.paint2m, paint2a: c.paint2a, mid2m: c.nonPaint2m, mid2a: c.nonPaint2a });
  return {
    byPlayer: new Map([...official.byPlayer].map(([k, v]) => [k, toMid(v)])),
    byTeam: new Map([...official.byTeam].map(([k, v]) => [k, toMid(v)])),
  };
}

/**
 * 外国籍選手同時出場人数の試合単位代表値（DESIGN.md参照）。
 * computeForeignPlayerCourtSeconds()の結果から、チームごとに最も長い時間を占めた
 * バケットをその試合の代表値とする（呼び出し側は`.get(teamId)`がundefinedになることで
 * 「代表値なし」を扱う）
 */
function computeForeignPlayerCounts(secondsByTeamBucket: Map<string, Map<number, number>>): Map<string, number> {
  const result = new Map<string, number>();
  for (const [teamId, bucketSeconds] of secondsByTeamBucket) {
    let bestBucket = 0;
    let bestSeconds = -1;
    for (const [bucket, seconds] of bucketSeconds) {
      if (seconds > bestSeconds) {
        bestSeconds = seconds;
        bestBucket = bucket;
      }
    }
    result.set(teamId, bestBucket);
  }
  return result;
}

function addBoxscoreRow(
  totals: StatTotals,
  row: BoxscoreRow,
  countGame: boolean,
  teamNetForGame: number,
  reconstructedPlusMinus?: number,
  // チーム集計のみ、gamePossession()で試合単位で確定させた値を渡す（個人集計は常に未指定＝0のまま）
  possForGame?: number,
  // countTechnicalFouls()で試合単位に求めた値（個人はbyPlayer、チームはbyTeamの参照）。EFF補正専用
  technicalFoulsForRow = 0,
): void {
  if (countGame) {
    totals.gamesPlayed += 1;
    totals.teamNetSum += teamNetForGame;
  }
  if (row.StartingFlg === 1) totals.gamesStarted += 1;
  totals.min += parsePlayTime(row.PlayTime);
  totals.pts += row.Point;
  totals.oreb += row.RB_OFF;
  totals.dreb += row.RB_DEF;
  totals.reb += row.RB_TOT;
  totals.ast += row.AS;
  totals.stl += row.ST;
  totals.blk += row.BS;
  totals.tov += row.TO;
  totals.pf += row.FOUL;
  totals.technicalFouls += technicalFoulsForRow;
  totals.fgm += row.PT2M + row.PT3M;
  totals.fga += row.PT2A + row.PT3A;
  totals.tpm += row.PT3M;
  totals.tpa += row.PT3A;
  totals.ftm += row.FTM;
  totals.fta += row.FTA;
  totals.foulsDrawn += row.FOULON;
  totals.blockedAgainst += row.BSON;
  totals.poss += possForGame ?? row.POSS ?? 0;
  // 公式PLUSMINUSが無いシーズン（2016-17〜2021-22）はshared/onCourt.tsによる自前復元値を使う
  // （DESIGN.md 2-7章。信頼度が公式値より一段低い旨をフロントエンドで注記する）
  totals.plusMinus += row.PLUSMINUS ?? reconstructedPlusMinus ?? 0;
}

function buildStatBlock(totals: StatTotals, seasonStartYear: number) {
  const gp = totals.gamesPlayed || 1; // 0除算防止（gamesPlayed=0ならperGameは全て0になる）
  return {
    gamesPlayed: totals.gamesPlayed,
    gamesStarted: totals.gamesStarted,
    totals,
    perGame: {
      min: totals.min / gp,
      pts: totals.pts / gp,
      oreb: totals.oreb / gp,
      dreb: totals.dreb / gp,
      reb: totals.reb / gp,
      ast: totals.ast / gp,
      stl: totals.stl / gp,
      blk: totals.blk / gp,
      tov: totals.tov / gp,
      pf: totals.pf / gp,
      plusMinus: totals.plusMinus / gp,
    },
    shooting: {
      fgPct: safeDiv(totals.fgm, totals.fga),
      tpPct: safeDiv(totals.tpm, totals.tpa),
      ftPct: safeDiv(totals.ftm, totals.fta),
      pt2Pct: safeDiv(totals.fgm - totals.tpm, totals.fga - totals.tpa),
      efgPct: efgPct(totals.fgm, totals.tpm, totals.fga),
      tsPct: tsPct(totals.pts, totals.fga, totals.fta),
      ftRate: ftRate(totals.fta, totals.fga),
    },
    advanced: {
      eff: eff(seasonStartYear, totals, gp),
    },
  };
}

/**
 * シーズン合計のStatTotalsを、個人ORtg計算式（shared/formulas.tsのindividualOffRtg、
 * ボックススコア試合詳細ページの個人ORtgと同じDean Oliver方式）の入力形に変換する。
 * ボックススコア側のtoOliverBox()（src/lib/boxscoreAggregate.ts）と同じフィールド対応だが、
 * こちらは1試合分ではなくシーズン合計値を渡す
 */
function toOliverBoxFromTotals(totals: StatTotals): OliverBoxStats {
  return {
    min: totals.min,
    fgm: totals.fgm,
    fga: totals.fga,
    fg3m: totals.tpm,
    ftm: totals.ftm,
    fta: totals.fta,
    pts: totals.pts,
    ast: totals.ast,
    oreb: totals.oreb,
    dreb: totals.dreb,
    tov: totals.tov,
    stl: totals.stl,
    blk: totals.blk,
    pf: totals.pf,
  };
}

interface PlayerAccumulator {
  playerId: string;
  /** シーズンの選手名と、その元にした試合（2026-27 以降は最後に出た試合。DESIGN.md 591章） */
  nameSource: SeasonNameSource;
  teamId: string;
  teamName: string;
  totals: StatTotals;
  gameLogs: PlayerGameLog[];
  /** 試合（ScheduleKey）ごとの、選手の所属チーム。シーズンの途中で移籍した選手の分母（所属期間ごとのチーム合計）を求めるのに使う（保存しない） */
  teamOfGame: Map<string, string>;
}

/** 同じ形の数値のオブジェクト（入れ子・配列を含む）を足す。片方にしか無いキーはそのまま残す（リーグ平均用） */
function addNumbers<T>(a: T, b: T): T {
  if (typeof a === "number" && typeof b === "number") return (a + b) as T;
  if (Array.isArray(a) && Array.isArray(b)) return a.map((v, i) => addNumbers(v, b[i])) as T;
  if (a && b && typeof a === "object" && typeof b === "object") {
    const out: Record<string, unknown> = { ...(a as Record<string, unknown>) };
    for (const [k, v] of Object.entries(b as Record<string, unknown>)) out[k] = k in out ? addNumbers(out[k], v) : v;
    return out as T;
  }
  return a ?? b;
}

/** 数値のオブジェクト（入れ子・配列を含む）の数値をすべて factor 倍する（リーグ平均用） */
function scaleNumbers<T>(v: T, factor: number): T {
  if (typeof v === "number") return (v * factor) as T;
  if (Array.isArray(v)) return v.map((x) => scaleNumbers(x, factor)) as T;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, scaleNumbers(x, factor)])) as T;
  return v;
}

interface TeamAccumulator {
  teamId: string;
  teamName: string;
  /** レギュラーシーズンの勝敗。ボックススコアの無い試合（resultOnlyGames）も数える */
  wins: number;
  losses: number;
  /** wins・losses に数えた、結果だけの試合の数 */
  resultOnlyGames?: number;
  totals: StatTotals;
  opponentTotals: StatTotals;
  gameLogs: TeamGameLog[];
  /** 自チーム外国籍選手同時出場人数別（0/1/2/3/4人以上）の在コート秒数の合算（Phase H9） */
  foreignPlayerCourtSeconds: [number, number, number, number, number];
}

interface LineupAccumulator {
  playerIds: string[];
  secondsPlayed: number;
  netPoints: number;
  ownPoints: number;
  oppPoints: number;
  /** 実際のポゼッション数（スティントの数え上げの合計。全シーズン。DESIGN.md 207・372章）。数え上げが無い試合だけのときは hasPoss が false のまま */
  ownPoss: number;
  oppPoss: number;
  hasPoss: boolean;
  games: Set<string>;
}

function pickTeamRow(rows: BoxscoreRow[], category: 1 | 3): BoxscoreRow[] {
  return rows.filter((r) => r.Category === category && r.PeriodCategory === 18);
}

/**
 * 1試合分のポゼッション数を確定する。公式POSS値がある試合（fullティア）はそれをそのまま使う。
 * 無い試合（pbpNoShotChartティア、2022-23シーズンより前）は、その試合のホーム/アウェイ
 * チーム行のボックススコア（FGA/FGM/FTA/OREB/DREB/TOV）からestimatedPossessions()
 * （公式のポゼッション推定式）で算出する。必ず試合単位で1つの値に確定させてから
 * シーズン合計に加算する（シーズン合計値に対して式を再適用すると比率項の非線形性で誤差が出るため）
 */
function gamePossession(homeRow: BoxscoreRow, awayRow: BoxscoreRow): number {
  if (homeRow.POSS !== undefined) return homeRow.POSS;
  const toPossessionTotals = (row: BoxscoreRow) => ({
    fga: row.PT2A + row.PT3A,
    fgm: row.PT2M + row.PT3M,
    fta: row.FTA,
    oreb: row.RB_OFF,
    dreb: row.RB_DEF,
    tov: row.TO,
  });
  return estimatedPossessions(toPossessionTotals(homeRow), toPossessionTotals(awayRow));
}

export async function aggregateSeason(season: string, category: Category = "premier"): Promise<void> {
  const seasonDir = seasonDirName(season, category);
  // シーズン対応版地区マスタ（data/division-history.json、scrape-division-history.tsが
  // bleague.jp/standings/から全シーズン分機械的に取得したもの）。standings-history.json・
  // head-to-head.jsonの地区別集計で使う（teamDivisionForSeason()参照）
  const divisionHistory = (await readJson<DivisionHistoryFile>(path.join(DATA_DIR, "division-history.json"))) ?? {
    premier: {},
    one: {},
  };
  // On-Court Foreignで規定上ありえない人数の区間を外すための、同時に出られる外国籍・特別枠の最大人数（DESIGN.md 84-7章・135章）
  const seasonRules = (await readJson<SeasonRules[]>(path.join(DATA_DIR, "season-rules.json"))) ?? [];
  const maxForeignOnCourt = seasonRuleFor(seasonRules, season, category)?.maxForeignOnCourt;
  const foreignOverLimit: ForeignOverLimitTally = { stints: 0, seconds: 0 };
  /** 出場した外国籍の人数で、区分が分からず数えなかった選手（のべ人数・試合。設計書392章） */
  const playedUnknownTally = { players: 0, games: new Set<string>() };
  const rawGames = await readAllGames(season, category);
  // 結果だけの試合（ボックススコアが公式に無い試合・不戦勝。schedule.json の resultOnlyGames、DESIGN.md 228章）のうちレギュラーシーズンの分。
  // 勝敗・得失点（teams.json の wins/losses・順位表・星取り表）にだけ数える。スタッツ・試合ログ・ランキングには入れない。生データがある試合は除く
  const scheduleFile = await readJson<ScheduleFileExtended>(path.join(DATA_DIR, seasonDir, "schedule.json"));
  const storedKeys = new Set(rawGames.map((g) => g.scheduleKey));
  const resultOnlyRegular = (scheduleFile?.resultOnlyGames ?? []).filter(
    (g) => !storedKeys.has(g.scheduleKey) && g.gameType === "regular",
  );
  const allGames = rawGames.filter((g) => g.gameEndedFlg);
  const games = allGames.filter((g) => !isExhibitionGame(g.raw.Game.ConventionNameJ));
  const excludedCount = allGames.length - games.length;
  // players.json/teams.json・standings-history.json・head-to-head.jsonのデフォルト集計は
  // レギュラーシーズンのみとする（プレーオフ込みで合算すると選手スタッツが60試合超になる等の
  // バグの原因だった。2026-08-16）。プレーオフは除外せずgameLogsにgameType付きで残し、
  // フロントエンドのシチュエーション別フィルタ（src/lib/situational.ts）で任意に合算できるようにする
  const playoffCount = games.filter((g) => classifyGameType(g.raw.Game.ConventionNameJ) === "playoff").length;
  console.log(
    `[${season}] 集計対象: ${games.length}試合（終了済みのみ、レギュラー${games.length - playoffCount}／プレーオフ${playoffCount}）` +
      (excludedCount > 0 ? ` ／ オールスター等${excludedCount}試合を除外` : ""),
  );

  // 日程ページ（#/schedule）用。進行中（box scoreはあるがgameEndedFlgがまだfalse）の試合も
  // 含めるため、gameEndedFlgで絞り込む前のrawGamesを使う（exhibitionのみ除外）
  const scheduleGames = rawGames.filter((g) => !isExhibitionGame(g.raw.Game.ConventionNameJ));
  const gameSummaries = buildGameSummaries(scheduleGames);
  await writeJson(path.join(DATA_DIR, seasonDir, "games-summary.json"), gameSummaries);

  // EFFの計算式は年度で異なる（DESIGN.md 6章）。シーズン文字列("2025-26")から開始年を取り出す
  const seasonStartYear = Number(season.split("-")[0]);

  // 選手マスタ（シーズン非依存。scrape-roster.tsが生成）。未生成でも集計自体は動く
  const playersMaster = (await readJson<PlayerMasterEntry[]>(path.join(DATA_DIR, "players-master.json"))) ?? [];
  const masterById = new Map(playersMaster.map((p) => [p.playerId, p]));
  // 登録区分（試合ごと）。2026-27 以降はそのシーズン・リーグの登録区分の記録、2025-26 以前は選手マスタ（shared/registration.ts。DESIGN.md 295章）
  const registrations = await readJson<SeasonRegistrationFile>(path.join(DATA_DIR, seasonDir, "registrations.json"));
  const classifyAt = makeClassifier(season, registrations, masterById);
  // 当時のポジション（scrape-season-rosters.tsが構築。season→playerId→position）。B.PREMIERで
  // このシーズンのキーがあれば、マスタ（現在値1つ）ではなくこちらだけを使う。当時の一覧で空欄
  // だった選手はマスタの現在値で補完せず未定義のままにする。シーズンのキー自体が無い
  // （未アーカイブの進行中シーズン）場合、およびB.ONE等のB.PREMIER以外はマスタにフォールバックする
  const seasonPositionsFile = (await readJson<SeasonPositionsFile>(path.join(DATA_DIR, "season-positions.json"))) ?? {};
  const seasonPositions = category === "premier" ? seasonPositionsFile[season] : undefined;
  // 身長・体重・ポジションは当時の値を使う（B.PREMIER。終了したシーズンは Wayback・固定した値、進行中のシーズンは1月15日以降に固定した値。
  // shared/seasonProfile.ts。DESIGN.md 148章）
  const seasonProfilesFile = await readJson<SeasonProfilesFile>(path.join(DATA_DIR, "season-profiles.json"));
  // B.ONE は 2026-27 から（1月15日の固定に B.ONE の名簿の選手も入る。それ以前の旧B2は当時の値が無いので選手マスタのまま。DESIGN.md 295章）
  const useSeasonProfile = category === "premier" || season >= PREMIER_2026_FIRST_SEASON;
  const pastSeason = season < currentSeason();

  const players = new Map<string, PlayerAccumulator>();
  const teams = new Map<string, TeamAccumulator>();
  const teamLineups = new Map<string, Map<string, LineupAccumulator>>();
  /** チームごとの、ラインナップを集計した試合（ScheduleKey）の集合 */
  const teamLineupGames = new Map<string, Set<string>>();
  /** チームごとの出場区間の数え上げ（全シーズン。team-stints/ に保存する。DESIGN.md 204・372章）。数え上げの無い試合（PBP の無い試合・旧形式の前後半5分の特別な試合）は入らない */
  const teamStints = new Map<string, TeamStintsBuilder>();
  const writeTeamStints = true;
  /** アシストペアの試合ごとの行（B.PREMIERのレギュラーシーズン・ポストシーズン。assist-pairs.json.gz） */
  const assistPairGames: { key: string; rows: AssistPairRow[] }[] = [];

  const ensureTeam = (teamId: string, teamName: string): TeamAccumulator => {
    let team = teams.get(teamId);
    if (!team) {
      team = {
        teamId,
        teamName,
        wins: 0,
        losses: 0,
        totals: emptyTotals(),
        opponentTotals: emptyTotals(),
        gameLogs: [],
        foreignPlayerCourtSeconds: [0, 0, 0, 0, 0],
      };
      teams.set(teamId, team);
    }
    return team;
  };

  const playerForeignByPlayer = new Map<string, Record<string, PlayerForeignOnCourt>>();
  for (const game of games) {
    const gameType = classifyGameType(game.raw.Game.ConventionNameJ);
    const periods = onCourtPeriodCount(game.season, game.quarterScores.home.length, game.raw.PlayByPlays);
    const onCourt =
      game.raw.PlayByPlays.length > 0
        ? reconstructOnCourt(
            game.raw.PlayByPlays,
            game.raw.HomeBoxscores,
            game.raw.AwayBoxscores,
            game.homeTeam.id,
            game.awayTeam.id,
            periods,
            substitutionModelForSeason(game.season),
            // 選手の On-Court Foreign の人数別の本人の成績に、区間ごとの本人の記録を使う（ほかの値は変わらない。DESIGN.md 304章）
            { trackPlayerEvents: true },
          )
        : null;
    const onCourtMaterials = buildGameOnCourtMaterials(game, onCourt, periods, (id) => classifyAt(id, game.date), maxForeignOnCourt);
    const technicalFouls = countTechnicalFouls(game.raw.PlayByPlays);
    const foreignPlayerCourtSeconds = onCourt
      ? computeForeignPlayerCourtSeconds(onCourt.lineupStints, (id) => classifyAt(id, game.date), maxForeignOnCourt, foreignOverLimit)
      : new Map<string, Map<number, number>>();
    const foreignPlayerCounts = computeForeignPlayerCounts(foreignPlayerCourtSeconds);
    // 出場した外国籍・帰化・アジア特別枠の人数（試合の日の登録区分。区分の分からない選手は数えない。設計書392章）
    const playedCounts = playedForeignCounts([...game.raw.HomeBoxscores, ...game.raw.AwayBoxscores], (id) => classifyAt(id, game.date));
    for (const c of playedCounts.values()) {
      if (c.unknown > 0) {
        playedUnknownTally.players += c.unknown;
        playedUnknownTally.games.add(game.scheduleKey);
      }
    }
    // on4 が可能だった試合（ベンチ入りの人数から。353章）。同時出場の上限が4人のシーズンだけ
    const on4Counts = on4RuleApplies(maxForeignOnCourt) ? benchForeignCounts(game, (id, date) => classifyAt(id, date)) : null;
    // 個人PACE用の在コート区間ポゼッション（DESIGN.md参照）。既存のPACE表示ポリシー
    // （17-4章）と同じくcoverage==="full"（2022-23シーズン以降）のみ算出する
    const onCourtRatingsByPlayer: Record<string, PlayerOnCourtRatings> =
      onCourt && seasonCoverage(game.season) === "full" ? computeOnCourtRatings(onCourt.intervals) : {};
    // シーズン集計ボックススコア（playerSeasonBoxscore.ts）でPTSOFFTO・DUNK・AND1・UFOUL・
    // DQFOUL・AST2M/AST3M/ASTFTM・PAINT2M/PAINT2A・MID2M/MID2Aを実数値表示するための追加集計。
    // いずれも試合単位の単純な合算値のため、ここで1回だけ計算しPlayerGameLogに永続化する
    const ptsOffTov = computePointsOffTurnovers(game.raw.PlayByPlays);
    // PT2IN/PTFB/PT2ND（row.PT2IN等の生フィールド）は「シュート成功本数」でありSummaries公式
    // フィールド（得点）とスケールが異なるため、ptsOffTovと同じPBPタグ集計方式で得点を算出する
    // （shared/playTypePoints.ts参照）
    const pitp = computePointsInPaint(game.raw.PlayByPlays);
    const fbps = computeFastbreakPoints(game.raw.PlayByPlays);
    const secondChance = computeSecondChancePoints(game.raw.PlayByPlays);
    const ptsOffTovByPlayer = ptsOffTov.byPlayer;
    const pitpByPlayer = pitp.byPlayer;
    const fbpsByPlayer = fbps.byPlayer;
    const secondChanceByPlayer = secondChance.byPlayer;
    const assistedScoring = computeAssistedScoring(game.raw.PlayByPlays);
    // ポイントクリエイト（PC）の材料: 本人のアシストから生まれた得点（アシストした側で足す。DESIGN.md 333章）。プレーバイプレーが無い試合は持たない
    const assistPointsByPlayer = game.raw.PlayByPlays && game.raw.PlayByPlays.length > 0 ? assistPointsByAssister(assistedScoring.pairs.values()) : null;
    // 得点の流れ（最大のラン・勝ち越し弾・同点弾・決勝弾。shared/gameFlow.ts、DESIGN.md 221章）。アシストペアの試合ごとの行は assist-pairs.json.gz に書く
    const flow = scoringSequence(game.raw.PlayByPlays);
    const teamRuns = maxRuns(flow.events);
    const clutch = clutchByPlayer(flow.events, game.homeScore, game.awayScore);
    if (gameType === "regular" || gameType === "playoff") {
      const rows = sortedAssistPairRows(assistedScoring.pairs.values());
      if (rows.length > 0) assistPairGames.push({ key: game.scheduleKey, rows });
    }
    const miscEvents = buildMiscEventCounts(game.raw.PlayByPlays);
    const offensiveFoulCountsByPlayer = buildOffensiveFoulCounts(game.raw.PlayByPlays);
    const paintSplit = buildPaintSplitByPlayer(game.raw.PlayByPlays);
    processPlayers(
      game,
      gameType,
      players,
      onCourt,
      technicalFouls.byPlayer,
      foreignPlayerCounts,
      ptsOffTovByPlayer,
      pitpByPlayer,
      fbpsByPlayer,
      secondChanceByPlayer,
      assistedScoring.byScorer,
      assistPointsByPlayer,
      miscEvents.byPlayer,
      paintSplit.byPlayer,
      onCourtRatingsByPlayer,
      offensiveFoulCountsByPlayer,
      clutch,
      onCourtMaterials,
      playedCounts,
    );
    // 選手の On-Court Foreign の人数別の材料（別のファイル player-foreign.json に書く。試合ログを読む画面を重くしないため。DESIGN.md 304章）
    for (const team of onCourtMaterials?.byTeam.values() ?? []) {
      for (const [pid, v] of team.foreign) {
        if (Object.keys(v.own).length === 0 && Object.keys(v.opp).length === 0) continue;
        let byGame = playerForeignByPlayer.get(pid);
        if (!byGame) playerForeignByPlayer.set(pid, (byGame = {}));
        byGame[game.scheduleKey] = v;
      }
    }
    processTeams(
      game,
      gameType,
      teams,
      ensureTeam,
      technicalFouls.byTeam,
      foreignPlayerCounts,
      foreignPlayerCourtSeconds,
      pitp.byTeam,
      fbps.byTeam,
      ptsOffTov.byTeam,
      secondChance.byTeam,
      miscEvents.byTeam,
      assistedScoring.byTeam,
      paintSplit.byTeam,
      classifyAt,
      teamRuns,
      onCourtMaterials,
      on4Counts,
      playedCounts,
    );
    processLineups(game, teamLineups, teamLineupGames, onCourt);
    if (writeTeamStints) collectTeamStints(game, teamStints, onCourt);
  }
  // 結果だけの試合は、勝敗にだけ数える（上の試合ごとの集計には入らない）
  for (const g of resultOnlyRegular) {
    const home = ensureTeam(g.homeTeamId, g.homeTeamName);
    const away = ensureTeam(g.awayTeamId, g.awayTeamName);
    const homeWin = g.homeScore > g.awayScore;
    if (homeWin) {
      home.wins += 1;
      away.losses += 1;
    } else {
      away.wins += 1;
      home.losses += 1;
    }
    home.resultOnlyGames = (home.resultOnlyGames ?? 0) + 1;
    away.resultOnlyGames = (away.resultOnlyGames ?? 0) + 1;
  }
  if (resultOnlyRegular.length > 0) {
    console.log(`[${season}] 結果だけの試合（勝敗にだけ数える）: ${resultOnlyRegular.map((g) => g.scheduleKey).join(", ")}`);
  }
  if (playedUnknownTally.players > 0) {
    console.log(`[${season}] 出場した外国籍の人数: 区分が分からず数えなかった選手 のべ${playedUnknownTally.players}人・${playedUnknownTally.games.size}試合`);
  }
  if (foreignOverLimit.stints > 0) {
    console.log(
      `[${season}] On-Court Foreign: 規定の最大人数（${maxForeignOnCourt}名）を超える5人組を除外 ${foreignOverLimit.stints}区間・${foreignOverLimit.seconds}秒`,
    );
  }

  // ターンオーバーの種類別カウント（相手に強制した／自チームが犯した、の両方向。Yahoo!スポーツ
  // play-by-play由来、2023-24シーズン以降・取得済み試合のみ。DESIGN.md参照）。B.ONE等では
  // Yahoo PBPデータ自体が存在しないため、premierカテゴリのみ計算する
  const { forced: forcedTurnoversByTeam, committed: turnoversCommittedByTeam, byTeamGame: forcedTurnoversByTeamGame } =
    category === "premier"
      ? await buildForcedTurnoversByTeam(season, games)
      : {
          forced: new Map<string, TeamForcedTurnovers>(),
          committed: new Map<string, TeamForcedTurnovers>(),
          byTeamGame: new Map<string, { forced: TeamForcedTurnovers; committed: TeamForcedTurnovers }>(),
        };
  // シュートタイプ別の成功/試投カウント（Yahoo!スポーツplay-by-play由来。選手別・チーム別を
  // 1回の走査で同時に集計する。DESIGN.md参照）
  const {
    byPlayer: shotTypesByPlayer,
    byTeam: shotTypesByTeam,
    opponentByTeam: opponentShotTypesByTeam,
    gamesByTeam: shotTypeGamesByTeam,
    byTeamGame: shotTypesByTeamGame,
  } =
    category === "premier"
      ? await buildShotTypeBreakdowns(season, games)
      : {
          byPlayer: new Map<string, ShotTypeBreakdown>(),
          byTeam: new Map<string, ShotTypeBreakdown>(),
          opponentByTeam: new Map<string, ShotTypeBreakdown>(),
          gamesByTeam: new Map<string, number>(),
          byTeamGame: new Map<string, { own: ShotTypeBreakdown; opp: ShotTypeBreakdown }>(),
        };

  // PER（Hollinger方式、NBA/Basketball-Reference流。DESIGN.md参照）。
  // リーグ全体の合計値（自チーム視点のteams.totalsを全チーム分足し合わせたもの。相手チーム視点の
  // opponentTotalsを混ぜると二重集計になるため使わない）からfactor/VOP/DRBP・lgPaceを1回だけ求め、
  // 各選手のuPERを算出したあと、出場時間で加重平均したリーグ平均uPERを求めて15に正規化する
  const lgTotals: PerLeagueTotals = { ast: 0, fgm: 0, fga: 0, ftm: 0, fta: 0, pts: 0, oreb: 0, trb: 0, tov: 0, pf: 0 };
  let lgPoss = 0;
  let lgMin = 0;
  for (const team of teams.values()) {
    lgTotals.ast += team.totals.ast;
    lgTotals.fgm += team.totals.fgm;
    lgTotals.fga += team.totals.fga;
    lgTotals.ftm += team.totals.ftm;
    lgTotals.fta += team.totals.fta;
    lgTotals.pts += team.totals.pts;
    lgTotals.oreb += team.totals.oreb;
    lgTotals.trb += team.totals.reb;
    lgTotals.tov += team.totals.tov;
    lgTotals.pf += team.totals.pf;
    lgPoss += team.totals.poss;
    lgMin += team.totals.min;
  }
  const perConst = perConstants(lgTotals);
  const lgPace = pace(lgPoss, lgMin);

  // シーズンの途中で移籍した選手（試合ログが2チーム以上にまたがる）の分母。所属期間ごとの、所属した各チームの合計（レギュラーシーズン。DESIGN.md 216章）。
  // 画面の計算（src/lib/transferredPlayerTotals.ts）と同じ関数を使う。1チームだけの選手は含めない
  const regularTeamLogsByTeamId = new Map([...teams.values()].map((t) => [t.teamId, filterByGameType(t.gameLogs, "regular")] as const));
  const transferredTotalsByPlayer = new Map<string, TeamSeasonRawTotals>();
  for (const p of players.values()) {
    const totals = teamTotalsForTransferredPlayer(
      p.gameLogs,
      filterByGameType(p.gameLogs, "regular"),
      (g) => p.teamOfGame.get(g.scheduleKey),
      regularTeamLogsByTeamId,
    );
    if (totals) transferredTotalsByPlayer.set(p.playerId, totals);
  }
  // USG%・PPP（個人ORtg）・DRtg の分母: 本人が出場したレギュラーシーズンの試合だけの、その試合の所属チームの合計（移籍した選手も同じ。DESIGN.md 333章）。
  // 画面（全選手スタッツの条件あり・個人詳細・ランキングなど）と同じ関数。PER は上の所属期間の合計のまま
  const playedTotalsByPlayer = new Map<string, TeamSeasonRawTotals>();
  for (const p of players.values()) {
    playedTotalsByPlayer.set(
      p.playerId,
      teamTotalsForPlayedGames(filterByGameType(p.gameLogs, "regular"), (g) => p.teamOfGame.get(g.scheduleKey), regularTeamLogsByTeamId),
    );
  }

  const uPerByPlayer = new Map<string, number>();
  let sumWeightedUPer = 0;
  let sumMinForUPer = 0;
  for (const p of players.values()) {
    const team = teams.get(p.teamId);
    const teamAstFgRatio = team ? safeDiv(team.totals.ast, team.totals.fgm) : 0;
    const uPerValue = uPer({ ...p.totals, trb: p.totals.reb }, teamAstFgRatio, lgTotals, perConst);
    uPerByPlayer.set(p.playerId, uPerValue);
    sumWeightedUPer += uPerValue * p.totals.min;
    sumMinForUPer += p.totals.min;
  }
  const lgAvgUPer = safeDiv(sumWeightedUPer, sumMinForUPer);

  const playersJson = [...players.values()]
    .map((p) => {
      const statBlock = buildStatBlock(p.totals, seasonStartYear);
      const team = teams.get(p.teamId);
      // PER の分母: 移籍した選手は、所属期間ごとの、所属した各チームの合計（DESIGN.md 216章）。1チームだけの選手は、所属チームのシーズン合計
      const transferred = transferredTotalsByPlayer.get(p.playerId);
      // USG%・PPP・DRtg は、本人が出場した試合だけのチーム合計（DESIGN.md 333章）
      const played = playedTotalsByPlayer.get(p.playerId)!;
      const usage = played.min > 0 ? usagePct(p.totals, played) : 0;
      const teamPaceForPlayer = transferred ? pace(transferred.poss, transferred.min) : team ? pace(team.totals.poss, team.totals.min) : 0;
      // PERのリーグ平均（lgAvgUPer）は、従来の値（移籍した選手は最新の所属チームで算出したuPER）のまま使う。
      // 移籍した選手のuPERを変えると、全選手のPERが少しずつ動いてしまい、1チームだけの選手の値が変わるため
      const uPerValueOfPlayer = transferred
        ? uPer({ ...p.totals, trb: p.totals.reb }, safeDiv(transferred.ast, transferred.fgm), lgTotals, perConst)
        : (uPerByPlayer.get(p.playerId) ?? 0);
      const per = teamPaceForPlayer > 0 ? finalizePer(uPerValueOfPlayer, teamPaceForPlayer, lgPace, lgAvgUPer) : 0;
      // PPP = 個人ORtg（Dean Oliver方式、試合詳細ページの個人ORtgと同じindividualOffRtg()）/ 100。
      // シーズン合計値をそのまま渡す（チームは本人が出場した試合だけの合計）。
      // 出場時間4分未満（シーズン合計）ではindividualOffRtg()自体がundefinedを返す
      const individualSeasonOffRtg =
        played.min > 0 ? individualOffRtg(toOliverBoxFromTotals(p.totals), teamOliverBox(played), opponentOliverBox(played)) : undefined;
      // PPP は一般的な式 PTS ÷ (FGA + 0.44×FTA + TOV)（DESIGN.md 334章）。個人ORtgは individualOrtg に別に残す
      const ppp = playerPpp(p.totals.pts, p.totals.fga, p.totals.fta, p.totals.tov);
      // 個人DRtg（Dean Oliver方式。individualDefRtg）。ORtgと同じ合計（本人が出場した試合だけのチーム合計）と、
      // そのチームのPOSSの合計を使う。出場時間4分未満（シーズン合計）はundefined。NetRtgは保存せず、画面で丸める前のORtg−DRtgで出す
      const individualDrtg =
        played.min > 0 ? individualDefRtg(toOliverBoxFromTotals(p.totals), teamOliverBox(played), opponentOliverBox(played), played.poss) : undefined;
      // 国籍・身長体重・生年月日・ポジションはplayers-master.jsonから突合（未登録選手は全て未定義のまま）
      const master = masterById.get(p.playerId);
      const profile = useSeasonProfile
        ? resolveSeasonProfile(p.playerId, season, { master, positions: seasonPositionsFile, profiles: seasonProfilesFile, past: pastSeason })
        : { position: seasonPositions ? seasonPositions[p.playerId] : master?.position, heightCm: measureOrUndefined(master?.heightCm), weightKg: measureOrUndefined(master?.weightKg), fallback: undefined };
      return {
        playerId: p.playerId,
        name: p.nameSource.name,
        teamId: p.teamId,
        teamName: p.teamName,
        position: profile.position,
        nationality: master?.nationality,
        // 1つだけ出す区分は、そのシーズンの最初の出場試合の日の区分（DESIGN.md 388章。出場が無ければシーズンの初めの区分）。
        // 途中の変更は試合ごとの値で見る（registrationScope.ts）
        classification: classifyAt(p.playerId, firstPlayedDate(p.gameLogs)) ?? master?.classification,
        heightCm: profile.heightCm,
        weightKg: profile.weightKg,
        ...(profile.fallback ? { profileFallback: profile.fallback } : {}),
        birthDate: master?.birthDate,
        shotTypes: shotTypesByPlayer.get(p.playerId),
        ...statBlock,
        ...(transferred ? { transferredTeamTotals: transferred } : {}),
        ...(played.min > 0 ? { playedTeamTotals: played } : {}),
        advanced: {
          eff: statBlock.advanced.eff,
          usagePct: usage,
          // オンコート純得失点＝個人+/-（PLUSMINUS）合計そのもの。オフコートはそこから
          // 「出場試合のチーム得失点差合計(teamNetSum)」を差し引いた残りとして導出する
          onCourtNet: p.totals.plusMinus,
          onCourtNetPerGame: statBlock.perGame.plusMinus,
          offCourtNet: p.totals.teamNetSum - p.totals.plusMinus,
          offCourtNetPerGame: (p.totals.teamNetSum - p.totals.plusMinus) / (p.totals.gamesPlayed || 1),
          per,
          ppp,
          individualOrtg: individualSeasonOffRtg,
          individualDrtg,
        },
      };
    })
    .sort((a, b) => b.perGame.pts - a.perGame.pts);

  for (const p of players.values()) {
    const gameLogs = [...p.gameLogs].sort((a, b) => a.date.localeCompare(b.date));
    await writeJson(path.join(DATA_DIR, seasonDir, "player-games", `${p.playerId}.json`), gameLogs);
  }

  // 1チーム分の teams.json の要素を作る。リーグ平均（league-average.json）も同じ作り方にする（DESIGN.md 149章）
  const summarizeTeam = (
    t: TeamAccumulator,
    forcedTurnovers = forcedTurnoversByTeam.get(t.teamId),
    turnoversCommitted = turnoversCommittedByTeam.get(t.teamId),
    shotTypes = shotTypesByTeam.get(t.teamId),
  ) => {
      const ownStats = buildStatBlock(t.totals, seasonStartYear);
      const oppStats = buildStatBlock(t.opponentTotals, seasonStartYear);
      // POSSはgamePossession()で試合単位で確定・合算済みの値（totals.poss）を使う。
      // 自チーム/相手チーム行に同じ値を加算しているため、opponentTotals.possも同じ値になる
      const poss = t.totals.poss;
      const offRtg = offensiveRating(t.totals.pts, poss);
      const defRtg = offensiveRating(t.opponentTotals.pts, poss);
      // 得点構成（Phase H10）: 3P/ペイント内/ミッドレンジ/FTの得点をシーズン合計値から算出する。
      // ミッドレンジ得点 = 2P得点(自チームtotals基準) − ペイント内得点。3項目の合計は
      // 常に2P得点に一致し、3P・FTと合わせるとtotals.ptsに一致する（内部整合性はDESIGN.md参照）
      const ownThreePoints = t.totals.tpm * 3;
      const ownTwoPoints = (t.totals.fgm - t.totals.tpm) * 2;
      const ownFtPoints = t.totals.ftm;
      const ownPaintPoints = t.totals.paintPoints;
      const ownMidRangePoints = ownTwoPoints - ownPaintPoints;
      const oppThreePoints = t.opponentTotals.tpm * 3;
      const oppTwoPoints = (t.opponentTotals.fgm - t.opponentTotals.tpm) * 2;
      const oppFtPoints = t.opponentTotals.ftm;
      const oppPaintPoints = t.opponentTotals.paintPoints;
      const oppMidRangePoints = oppTwoPoints - oppPaintPoints;
      return {
        teamId: t.teamId,
        teamName: t.teamName,
        wins: t.wins,
        losses: t.losses,
        ...(t.resultOnlyGames ? { resultOnlyGames: t.resultOnlyGames } : {}),
        ...ownStats,
        advanced: {
          eff: ownStats.advanced.eff,
          poss,
          pace: pace(poss, t.totals.min),
          offRtg,
          defRtg,
          netRtg: offRtg - defRtg,
          orbPct: orbPct(t.totals.oreb, t.opponentTotals.dreb),
          opponentOrbPct: orbPct(t.opponentTotals.oreb, t.totals.dreb),
          tovPct: tovPct(t.totals.tov, t.totals.fga, t.totals.fta),
          opponentTovPct: tovPct(t.opponentTotals.tov, t.opponentTotals.fga, t.opponentTotals.fta),
          benchPointsPerGame: safeDiv(t.totals.benchPoints, ownStats.gamesPlayed),
          opponentBenchPointsPerGame: safeDiv(t.opponentTotals.benchPoints, ownStats.gamesPlayed),
          starterPointsPerGame: safeDiv(t.totals.starterPoints, ownStats.gamesPlayed),
          opponentStarterPointsPerGame: safeDiv(t.opponentTotals.starterPoints, ownStats.gamesPlayed),
          benchPointsSharePct: safeDiv(100 * t.totals.benchPoints, t.totals.pts),
          starterPointsSharePct: safeDiv(100 * t.totals.starterPoints, t.totals.pts),
          japanesePointsPerGame: safeDiv(t.totals.japanesePoints, ownStats.gamesPlayed),
          internationalPointsPerGame: safeDiv(t.totals.internationalPoints, ownStats.gamesPlayed),
          opponentJapanesePointsPerGame: safeDiv(t.opponentTotals.japanesePoints, ownStats.gamesPlayed),
          opponentInternationalPointsPerGame: safeDiv(t.opponentTotals.internationalPoints, ownStats.gamesPlayed),
          foreignPointsPerGame: safeDiv(t.totals.foreignPoints, ownStats.gamesPlayed),
          naturalizedOrAsianPointsPerGame: safeDiv(t.totals.naturalizedOrAsianPoints, ownStats.gamesPlayed),
          opponentForeignPointsPerGame: safeDiv(t.opponentTotals.foreignPoints, ownStats.gamesPlayed),
          opponentNaturalizedOrAsianPointsPerGame: safeDiv(t.opponentTotals.naturalizedOrAsianPoints, ownStats.gamesPlayed),
          japanesePointsSharePct: safeDiv(100 * t.totals.japanesePoints, t.totals.pts),
          foreignPointsSharePct: safeDiv(100 * t.totals.foreignPoints, t.totals.pts),
          naturalizedOrAsianPointsSharePct: safeDiv(100 * t.totals.naturalizedOrAsianPoints, t.totals.pts),
          opponentJapanesePointsSharePct: safeDiv(100 * t.opponentTotals.japanesePoints, t.opponentTotals.pts),
          opponentForeignPointsSharePct: safeDiv(100 * t.opponentTotals.foreignPoints, t.opponentTotals.pts),
          opponentNaturalizedOrAsianPointsSharePct: safeDiv(100 * t.opponentTotals.naturalizedOrAsianPoints, t.opponentTotals.pts),
          threePointPointsSharePct: safeDiv(100 * ownThreePoints, t.totals.pts),
          paintPointsSharePct: safeDiv(100 * ownPaintPoints, t.totals.pts),
          midRangePointsSharePct: safeDiv(100 * ownMidRangePoints, t.totals.pts),
          ftPointsSharePct: safeDiv(100 * ownFtPoints, t.totals.pts),
          opponentThreePointPointsSharePct: safeDiv(100 * oppThreePoints, t.opponentTotals.pts),
          opponentPaintPointsSharePct: safeDiv(100 * oppPaintPoints, t.opponentTotals.pts),
          opponentMidRangePointsSharePct: safeDiv(100 * oppMidRangePoints, t.opponentTotals.pts),
          opponentFtPointsSharePct: safeDiv(100 * oppFtPoints, t.opponentTotals.pts),
        },
        opponentPerGame: oppStats.perGame,
        opponentShooting: oppStats.shooting,
        netPerGame: Object.fromEntries(
          Object.entries(ownStats.perGame).map(([key, value]) => [
            key,
            value - oppStats.perGame[key as keyof typeof oppStats.perGame],
          ]),
        ),
        forcedTurnovers,
        turnoversCommitted,
        shotTypes,
        ...(shotTypeGamesByTeam.has(t.teamId)
          ? { opponentShotTypes: opponentShotTypesByTeam.get(t.teamId) ?? {}, shotTypeGames: shotTypeGamesByTeam.get(t.teamId)! }
          : {}),
        foreignPlayerCourtSeconds: t.foreignPlayerCourtSeconds,
      };
  };
  const teamsJson = [...teams.values()].map((t) => summarizeTeam(t)).sort((a, b) => b.wins - a.wins);

  // リーグ平均（DESIGN.md 149章。NBA準拠）: 全チームの合計から、1チームと同じ作り方で出す。割合は合計÷合計、1試合平均は合計÷試合数
  // （試合数はチーム単位の延べ数）。カウント系はチーム数で割り、「合計」表示ではリーグの平均的な1チームの合計になるようにする
  // （割合・1試合平均は、全体を同じ数で割っても変わらない）。レギュラーシーズンのみ（teams.json と同じ）
  const leagueTeams = [...teams.values()].filter((t) => t.totals.gamesPlayed > 0);
  if (leagueTeams.length > 0) {
    const n = leagueTeams.length;
    const avg = <T,>(values: (T | undefined)[]): T | undefined => {
      const present = values.filter((v): v is T => v !== undefined);
      return present.length === 0 ? undefined : scaleNumbers(present.reduce((a, b) => addNumbers(a, b)), 1 / n);
    };
    const leagueAcc: TeamAccumulator = {
      teamId: "league",
      teamName: "リーグ平均",
      wins: leagueTeams.reduce((sum, t) => sum + t.wins, 0) / n,
      losses: leagueTeams.reduce((sum, t) => sum + t.losses, 0) / n,
      totals: avg(leagueTeams.map((t) => t.totals))!,
      opponentTotals: avg(leagueTeams.map((t) => t.opponentTotals))!,
      gameLogs: [],
      foreignPlayerCourtSeconds: avg(leagueTeams.map((t) => t.foreignPlayerCourtSeconds))!,
    };
    const leagueFile: LeagueAverageFile = {
      season,
      teamsCount: n,
      team: summarizeTeam(
        leagueAcc,
        avg(leagueTeams.map((t) => forcedTurnoversByTeam.get(t.teamId))),
        avg(leagueTeams.map((t) => turnoversCommittedByTeam.get(t.teamId))),
        avg(leagueTeams.map((t) => shotTypesByTeam.get(t.teamId))),
      ) as unknown as TeamSummary,
      misc: scaleNumbers(sumTeamSeasonMisc(leagueTeams.flatMap((t) => t.gameLogs)), 1 / n),
    };
    // Shooting の相手側・対象試合数（チームの値と同じく、各チームの値の平均。DESIGN.md 304章）
    const leagueOppShots = avg(leagueTeams.map((t) => opponentShotTypesByTeam.get(t.teamId)));
    const leagueShotGames = avg(leagueTeams.map((t) => shotTypeGamesByTeam.get(t.teamId)));
    if (leagueOppShots && leagueShotGames !== undefined) {
      leagueFile.team.opponentShotTypes = leagueOppShots;
      leagueFile.team.shotTypeGames = leagueShotGames;
    }
    await writeJson(path.join(DATA_DIR, seasonDir, "league-average.json"), leagueFile);
  }

  for (const t of teams.values()) {
    // 試合ごとのシュートタイプ別（自チーム・相手。スポーツナビの記録がある試合だけ。DESIGN.md 304章）
    for (const log of t.gameLogs) {
      const shot = shotTypesByTeamGame.get(`${t.teamId}|${log.scheduleKey}`);
      if (shot) {
        log.shotTypes = shot.own;
        log.opponentShotTypes = shot.opp;
      }
      // 試合ごとのターンオーバーの種類別（自チームが強制した／記録した。試合全体。スポーツナビの記録がある試合だけ。DESIGN.md 333章）
      const tov = forcedTurnoversByTeamGame.get(`${t.teamId}|${log.scheduleKey}`);
      if (tov) {
        log.forcedTurnovers = tov.forced;
        log.turnoversCommitted = tov.committed;
      }
    }
    const gameLogs = [...t.gameLogs].sort((a, b) => a.date.localeCompare(b.date));
    await writeJson(path.join(DATA_DIR, seasonDir, "team-games", `${t.teamId}.json`), gameLogs);
  }

  if (playerForeignByPlayer.size > 0) {
    const file: PlayerForeignFile = {
      version: 1,
      generatedAt: new Date().toISOString(),
      season,
      eventKeys: [...PLAYER_EVENT_KEYS],
      players: Object.fromEntries([...playerForeignByPlayer].sort(([a], [b]) => a.localeCompare(b))),
    };
    await writeJsonIfChanged(path.join(DATA_DIR, seasonDir, "player-foreign.json"), file as unknown as Record<string, unknown>, ["generatedAt"], false);
  }

  // アシストペアの試合ごとの行（DESIGN.md 221章。B.ONE も同じ形で one/ に書く。295章）。列ごとに数値を並べるので字下げなしで書く
  {
    const pairsFile = buildAssistPairsFile(season, assistPairGames);
    await writeJsonIfChanged(path.join(DATA_DIR, seasonDir, "assist-pairs.json"), pairsFile as unknown as Record<string, unknown>, ["generatedAt"], false);
  }

  // クォーター別・前後半別の1試合平均とリーグ内順位（DESIGN.md 143章）
  const periodAverages = buildPeriodAveragesFile(season, new Map([...teams.values()].map((t) => [t.teamId, t.gameLogs])));
  await writeJson(path.join(DATA_DIR, seasonDir, "period-averages.json"), periodAverages);

  // 順位表・星取り表はプレーオフの結果に左右されないよう、レギュラーシーズンの試合のみで作る
  const regularGames = games.filter((g) => classifyGameType(g.raw.Game.ConventionNameJ) === "regular");
  const standingsHistory = buildStandingsHistory(
    [...regularGames, ...resultOnlyRegular.map(toResultOnlyScore)],
    category,
    divisionHistory,
    season,
  );
  await writeJson(path.join(DATA_DIR, seasonDir, "standings-history.json"), standingsHistory);

  const headToHead = buildHeadToHead(teams, category, divisionHistory, season, resultOnlyRegular);
  await writeJson(path.join(DATA_DIR, seasonDir, "head-to-head.json"), headToHead);

  // マジックナンバー・進出/敗退・年間優勝（scripts/lib/playoffRace.ts。B.ONE は 2026-27 から。旧B2は形式を登録していないので作らない。DESIGN.md 295章）
  if (category === "premier" || season >= PREMIER_2026_FIRST_SEASON) {
    const playoffRace = await buildPlayoffRace(season, seasonDir, games, standingsHistory, divisionHistory, category);
    await writeJson(path.join(DATA_DIR, seasonDir, "playoff-race.json"), playoffRace);
  }

  for (const [teamId, lineupMap] of teamLineups) {
    const team = teams.get(teamId);
    const teamPoss = team?.totals.poss ?? 0;
    const teamMin = team?.totals.min ?? 0;
    const lineups: LineupAggregate[] = [...lineupMap.entries()]
      .map(([lineupKey, acc]) => {
        // 推定Net Rating: スティント単位の実ポゼッション数は記録されていないため、
        // チームのシーズン平均「POSS / MIN(5人合計分)」からスティント時間分を按分推定する
        const estimatedPoss = teamMin > 0 ? (teamPoss * 5 * (acc.secondsPlayed / 60)) / teamMin : 0;
        return {
          lineupKey,
          playerIds: acc.playerIds,
          secondsPlayed: acc.secondsPlayed,
          netPoints: acc.netPoints,
          ownPoints: acc.ownPoints,
          oppPoints: acc.oppPoints,
          gamesPlayed: acc.games.size,
          estimatedNetRtg: safeDiv(100 * acc.netPoints, estimatedPoss),
          estimatedOffRtg: safeDiv(100 * acc.ownPoints, estimatedPoss),
          estimatedDefRtg: safeDiv(100 * acc.oppPoints, estimatedPoss),
          // 実際のポゼッション数（数え上げのあるシーズンだけ。画面はこれがあれば「推定」を付けずに実際の値で出す）
          ...(acc.hasPoss ? { ownPoss: acc.ownPoss, oppPoss: acc.oppPoss } : {}),
        };
      })
      .sort((a, b) => b.secondsPlayed - a.secondsPlayed);
    const file: TeamLineupsFile = {
      teamId,
      teamName: team?.teamName ?? "",
      season,
      gamesCount: teamLineupGames.get(teamId)?.size ?? 0,
      lineups,
    };
    await writeJson(path.join(DATA_DIR, seasonDir, "lineups", `${teamId}.json`), file);
  }
  if (writeTeamStints) {
    for (const [teamId, builder] of teamStints) {
      const file: TeamStintsFile = {
        teamId,
        teamName: teams.get(teamId)?.teamName ?? "",
        season,
        countKeys: [...STINT_COUNT_KEYS],
        games: builder.games,
        players: builder.players,
        rows: builder.rows,
      };
      await writeJson(path.join(DATA_DIR, seasonDir, "team-stints", `${teamId}.json`), file);
    }
  }

  // ランキングの Profile（身長・体重・年齢）の対象に加える「そのシーズンに登録していたが players.json に居ない（試合に一度も名前が無い）選手」
  // （DESIGN.md 173章）。終了したシーズンは当時の選手一覧（season-rosters.json）、進行中のシーズンは公式の「在籍中」の一覧
  // （current-roster.json。夜間実行で保存）。身長・体重・ポジションは players.json と同じく当時の値。スタッツは0のまま
  const registeredPlayersJson: typeof playersJson = [];
  // B.ONE は 2026-27 から（終了したシーズンの当時の名簿 season-rosters.json は B.PREMIER だけなので、旧B2は作らない。DESIGN.md 295章）
  if (category === "premier" || season >= PREMIER_2026_FIRST_SEASON) {
    const registeredEntries: { playerId: string; teamId: string; teamName?: string }[] = [];
    if (pastSeason && category === "premier") {
      const seasonRosters = (await readJson<SeasonRostersFile>(path.join(DATA_DIR, "season-rosters.json"))) ?? {};
      for (const t of seasonRosters[season] ?? []) for (const id of t.playerIds) registeredEntries.push({ playerId: id, teamId: t.teamId, teamName: t.teamName });
    } else {
      const roster = await readJson<CurrentRosterFile>(path.join(DATA_DIR, "current-roster.json"));
      // 名簿は両リーグの選手を持つ（league が無い行は B.PREMIER）。そのリーグの選手だけ
      if (roster?.season === season) registeredEntries.push(...roster.players.filter((p) => (p.league ?? "premier") === category));
    }
    const emptyBlock = buildStatBlock(emptyTotals(), seasonStartYear);
    const seen = new Set(playersJson.map((p) => p.playerId));
    for (const e of registeredEntries) {
      const master = masterById.get(e.playerId);
      if (seen.has(e.playerId) || !master) continue;
      seen.add(e.playerId);
      const profile = resolveSeasonProfile(e.playerId, season, { master, positions: seasonPositionsFile, profiles: seasonProfilesFile, past: pastSeason });
      registeredPlayersJson.push({
        playerId: e.playerId,
        name: normalizePlayerName(master.name),
        teamId: e.teamId,
        teamName: e.teamName ?? teams.get(e.teamId)?.teamName ?? master.teamName,
        position: profile.position,
        nationality: master.nationality,
        classification: classifyAt(e.playerId) ?? master.classification,
        heightCm: profile.heightCm,
        weightKg: profile.weightKg,
        ...(profile.fallback ? { profileFallback: profile.fallback } : {}),
        birthDate: master.birthDate,
        shotTypes: undefined,
        ...emptyBlock,
        advanced: { eff: 0, usagePct: 0, onCourtNet: 0, onCourtNetPerGame: 0, offCourtNet: 0, offCourtNetPerGame: 0, per: 0, ppp: undefined, individualOrtg: undefined, individualDrtg: undefined },
      });
    }
    registeredPlayersJson.sort((a, b) => a.teamId.localeCompare(b.teamId) || a.playerId.localeCompare(b.playerId));
    await writeJson(path.join(DATA_DIR, seasonDir, "registered-players.json"), registeredPlayersJson);
  }

  await writeJson(path.join(DATA_DIR, seasonDir, "players.json"), playersJson);
  await writeJson(path.join(DATA_DIR, seasonDir, "teams.json"), teamsJson);
  await regenerateSeasonsFile();
  if (category === "premier") await regeneratePlayerPageSeasonsFile();
  console.log(
    `保存完了: players.json(${playersJson.length}名) / registered-players.json(${registeredPlayersJson.length}名) / teams.json(${teamsJson.length}チーム) / ` +
      `standings-history.json(${standingsHistory.length}日分) / head-to-head.json(${headToHead.length}チーム) / ` +
      `lineups/(${teamLineups.size}チーム) / games-summary.json(${gameSummaries.length}試合)`,
  );
}

interface TeamStintsBuilder {
  games: string[];
  players: string[];
  playerIndex: Map<string, number>;
  rows: number[][];
}

/**
 * 1試合分のスティントの数え上げを、チームごとの team-stints の行（ピリオドごとに分割）に追加する。
 * 行: [試合番号, ピリオド, 開始秒, 終了秒, 選手番号×5, own×STINT_COUNT_KEYS, opp×STINT_COUNT_KEYS]
 */
function collectTeamStints(game: StoredGame, store: Map<string, TeamStintsBuilder>, onCourt: OnCourtReconstruction | null): void {
  if (!onCourt?.teamTotals) return;
  const totalPeriods = onCourtPeriodCount(game.season, game.quarterScores.home.length, game.raw.PlayByPlays);
  for (const stint of onCourt.lineupStints) {
    let b = store.get(stint.teamId);
    if (!b) {
      b = { games: [], players: [], playerIndex: new Map(), rows: [] };
      store.set(stint.teamId, b);
    }
    let gameIndex = b.games.indexOf(game.scheduleKey);
    if (gameIndex < 0) {
      gameIndex = b.games.length;
      b.games.push(game.scheduleKey);
    }
    const playerNumbers = stint.playerIds.map((id) => {
      let n = b.playerIndex.get(id);
      if (n === undefined) {
        n = b.players.length;
        b.players.push(id);
        b.playerIndex.set(id, n);
      }
      return n;
    });
    const byPeriod = stint.countsByPeriod ?? {};
    // 時間はピリオドごとに分ける。時間の重なりが無いピリオドの数え上げ（ピリオドの境目の記録）は、スティントの終わりの長さ0秒の行に入れる
    for (let p = 1; p <= totalPeriods; p += 1) {
      const [ps, pe] = periodRangeSeconds(p);
      const from = Math.max(stint.startSec, ps);
      const to = Math.min(stint.endSec, pe);
      const pair = byPeriod[p];
      // 得点（pts）は、ラインナップ別成績と同じ、得点の推移から求めた値（stint.pointsByPeriod）で持つ。プレーバイプレーの記録の種類から数えた値
      // （pair.own.pts）は、記録が欠けた試合でラインナップ別成績の得点と食い違うことがあるため（2024-25 越谷で48点）。DESIGN.md 207章
      const scored = stint.pointsByPeriod[p];
      const hasOverlap = to > from;
      if (!hasOverlap && !pair && !scored) continue;
      if (!hasOverlap && !scored?.own && !scored?.opp && !(pair && STINT_COUNT_KEYS.some((k) => pair.own[k] !== 0 || pair.opp[k] !== 0))) continue;
      const start = hasOverlap ? from : stint.endSec;
      const end = hasOverlap ? to : stint.endSec;
      b.rows.push([
        gameIndex,
        p,
        start,
        end,
        ...playerNumbers,
        ...STINT_COUNT_KEYS.map((k) => (k === "pts" ? (scored?.own ?? 0) : (pair?.own[k] ?? 0))),
        ...STINT_COUNT_KEYS.map((k) => (k === "pts" ? (scored?.opp ?? 0) : (pair?.opp[k] ?? 0))),
      ]);
    }
  }
}

/**
 * 1試合分の出場中の材料（在コート基準の再集計。shared/playerOnCourt.ts・DESIGN.md 304章）。数え上げのある試合（プレーバイプレーのある試合。旧形式の前後半5分の特別な試合を除く。372章）だけ。
 * チームごとの品質・出場区間の合計・選手のピリオド別の材料と、FGにつながったアシスト
 */
interface GameOnCourtMaterials {
  byTeam: Map<string, { quality: number; stintTotals: number[]; byPlayer: Map<string, Map<number, number[]>>; foreign: Map<string, PlayerForeignOnCourt> }>;
  fgAssists: Map<string, number>;
}

function buildGameOnCourtMaterials(
  game: StoredGame,
  onCourt: OnCourtReconstruction | null,
  periods: number,
  classify: (id: string) => string | undefined,
  maxForeignOnCourt: number | undefined,
): GameOnCourtMaterials | null {
  if (!onCourt?.teamTotals) return null;
  const byTeam: GameOnCourtMaterials["byTeam"] = new Map();
  for (const home of [true, false]) {
    const teamId = home ? game.homeTeam.id : game.awayTeam.id;
    const opponentId = home ? game.awayTeam.id : game.homeTeam.id;
    const ownRows = home ? game.raw.HomeBoxscores : game.raw.AwayBoxscores;
    const oppRows = home ? game.raw.AwayBoxscores : game.raw.HomeBoxscores;
    byTeam.set(teamId, {
      quality: teamOnCourtQuality(onCourt, teamId, opponentId, ownRows, oppRows, home ? game.homeScore : game.awayScore, home ? game.awayScore : game.homeScore, periods),
      stintTotals: teamStintTotals(onCourt.lineupStints, teamId, periods),
      byPlayer: playerOnCourtByPeriod(onCourt.lineupStints, teamId, periods),
      foreign: playerForeignOnCourt(onCourt.lineupStints, teamId, opponentId, classify, maxForeignOnCourt),
    });
  }
  const fgAssists = new Map<string, number>();
  for (const [id, byPeriod] of fgAssistsByPlayer(game.raw.PlayByPlays)) fgAssists.set(id, [...byPeriod.values()].reduce((a, b) => a + b, 0));
  return { byTeam, fgAssists };
}

function playerOnCourtFields(
  m: GameOnCourtMaterials | null,
  teamId: string,
  playerId: string,
): Pick<PlayerGameLog, "onCourt" | "onCourtQuality" | "fgAssists"> {
  const team = m?.byTeam.get(teamId);
  if (!m || !team) return {};
  const byPeriod = team.byPlayer.get(playerId);
  return {
    ...(hasOnCourtValues(byPeriod) ? { onCourt: sumOverPeriods(byPeriod) } : {}),
    onCourtQuality: team.quality,
    fgAssists: m.fgAssists.get(playerId) ?? 0,
  };
}

/** FT・3P の連続成功の試合の要約（shared/shotStreaks.ts。プレーバイプレーが無い・本数が公式と合わない種類は持たない） */
function shotStreakFields(game: StoredGame, playerId: string): Pick<PlayerGameLog, "ftStreak" | "tpStreak"> {
  const rows = [...game.raw.HomeBoxscores, ...game.raw.AwayBoxscores];
  const ft = gameShotStreakSummary(game.raw.PlayByPlays, rows, playerId, "ft");
  const tp = gameShotStreakSummary(game.raw.PlayByPlays, rows, playerId, "tp");
  return { ...(ft ? { ftStreak: ft } : {}), ...(tp ? { tpStreak: tp } : {}) };
}

function teamOnCourtFields(m: GameOnCourtMaterials | null, teamId: string): Pick<TeamGameLog, "stintTotals" | "onCourtQuality"> {
  const team = m?.byTeam.get(teamId);
  if (!team) return {};
  return { stintTotals: team.stintTotals, onCourtQuality: team.quality };
}

/** 1試合分のラインナップスティント（shared/onCourt.ts）をチームごとに積算する */
function processLineups(
  game: StoredGame,
  teamLineups: Map<string, Map<string, LineupAccumulator>>,
  teamLineupGames: Map<string, Set<string>>,
  onCourt: OnCourtReconstruction | null,
): void {
  if (!onCourt) return;
  for (const teamId of [game.homeTeam.id, game.awayTeam.id]) {
    const keys = teamLineupGames.get(teamId) ?? new Set<string>();
    keys.add(game.scheduleKey);
    teamLineupGames.set(teamId, keys);
  }
  for (const stint of onCourt.lineupStints) {
    let lineupMap = teamLineups.get(stint.teamId);
    if (!lineupMap) {
      lineupMap = new Map();
      teamLineups.set(stint.teamId, lineupMap);
    }
    let acc = lineupMap.get(stint.lineupKey);
    if (!acc) {
      acc = { playerIds: stint.playerIds, secondsPlayed: 0, netPoints: 0, ownPoints: 0, oppPoints: 0, ownPoss: 0, oppPoss: 0, hasPoss: false, games: new Set() };
      lineupMap.set(stint.lineupKey, acc);
    }
    acc.secondsPlayed += stint.endSec - stint.startSec;
    acc.netPoints += stint.netPoints;
    acc.ownPoints += stint.ownPoints;
    acc.oppPoints += stint.oppPoints;
    if (stint.countsByPeriod) {
      const total = sumCountsByPeriod(stint.countsByPeriod);
      acc.ownPoss += total.own.poss;
      acc.oppPoss += total.opp.poss;
      acc.hasPoss = true;
    }
    acc.games.add(game.scheduleKey);
  }
}

/**
 * 出場時間0の行の +/- も含めて全部数えない試合（season:scheduleKey）。2016-17 の試合101は、出場していない選手9人に
 * 公式がPF1を付けた誤りの試合で、在コートの復元がその誤った記録を追った +/- を作ってしまうため（DESIGN.md 277・289章）
 */
const DNP_ROWS_IGNORED_ENTIRELY = new Set(["2016-17:101"]);

function processPlayers(
  game: StoredGame,
  gameType: GameType,
  players: Map<string, PlayerAccumulator>,
  onCourt: OnCourtReconstruction | null,
  technicalFoulsByPlayer: Map<string, number>,
  foreignPlayerCounts: Map<string, number>,
  ptsOffTovByPlayer: Map<string, number>,
  pitpByPlayer: Map<string, number>,
  fbpsByPlayer: Map<string, number>,
  secondChanceByPlayer: Map<string, number>,
  assistedScoringByPlayer: Map<string, AssistedScoringCounts>,
  assistPointsByPlayer: Map<string, number> | null,
  miscEventsByPlayer: Map<string, MiscEventCounts>,
  paintSplitByPlayer: Map<string, PaintSplitCounts>,
  onCourtRatingsByPlayer: Record<string, PlayerOnCourtRatings>,
  offensiveFoulCountsByPlayer: Map<string, OffensiveFoulCounts>,
  clutchByPlayerId: Map<string, number[]>,
  onCourtMaterials: GameOnCourtMaterials | null,
  playedCounts: Map<string, PlayedForeignCount>,
): void {
  const rows = [...game.raw.HomeBoxscores, ...game.raw.AwayBoxscores];
  for (const row of pickTeamRow(rows, 1)) {
    if (!row.PlayerID) continue;
    let acc = players.get(row.PlayerID);
    if (!acc) {
      acc = {
        playerId: row.PlayerID,
        nameSource: nextSeasonName(game.season, undefined, game, row.PlayerNameJ),
        teamId: row.TeamID ?? "",
        teamName: row.TeamNameJ,
        totals: { ...emptyTotals(), points10Games: 0 },
        gameLogs: [],
        teamOfGame: new Map(),
      };
      players.set(row.PlayerID, acc);
    } else {
      acc.nameSource = nextSeasonName(game.season, acc.nameSource, game, row.PlayerNameJ);
    }
    // 直近の試合のチーム所属で上書き（移籍対応。DESIGN.mdでは選手マスタでの厳密な履歴管理は未対応）
    acc.teamId = row.TeamID ?? acc.teamId;
    acc.teamName = row.TeamNameJ;
    if (row.TeamID) acc.teamOfGame.set(game.scheduleKey, row.TeamID);
    const isHome = row.TeamID === game.homeTeam.id;
    const teamNetForGame = isHome ? game.homeScore - game.awayScore : game.awayScore - game.homeScore;
    // 公式PLUSMINUSが無いシーズンはshared/onCourt.tsの自前復元値をフォールバックとして使う
    const reconstructedPlusMinus = onCourt?.plusMinus[row.PlayerID];
    // players.jsonのシーズン集計（totals）はレギュラーシーズンのみ加算する。プレーオフの試合も
    // gameLogsには残すため、フロントエンドのシチュエーション別フィルタでは合算参照できる
    if (gameType === "regular") {
      // 出場判定はPlayingFlgではなくPlayTime基準（実データ検証でPlayingFlg=falseでも
      // 得点等が記録されている選手が見つかったため。DESIGN.md 2-2章の記述は誤りだった）
      const countGame = row.PlayTime !== "DNP";
      if (countGame) {
        addBoxscoreRow(
          acc.totals,
          row,
          countGame,
          teamNetForGame,
          reconstructedPlusMinus,
          undefined,
          technicalFoulsByPlayer.get(row.PlayerID) ?? 0,
        );
      } else {
        // 出場時間0（DNP）の行は、成績（PF など）をシーズン合計に数えない。+/- が0でない行だけは、公式（または復元）の
        // 正しい値なので plusMinus に足し、Off-Court Net（teamNetSum − plusMinus）が崩れないよう teamNetSum にも足す。
        // gamesPlayed（出場試合数）には足さない。試合ログ（gameLogs）には今までどおり残す。DESIGN.md 289章
        const dnpPlusMinus = row.PLUSMINUS ?? reconstructedPlusMinus ?? 0;
        if (dnpPlusMinus !== 0 && !DNP_ROWS_IGNORED_ENTIRELY.has(`${game.season}:${game.scheduleKey}`)) {
          acc.totals.plusMinus += dnpPlusMinus;
          acc.totals.teamNetSum += teamNetForGame;
        }
      }
      // ダブルダブル/トリプルダブル判定（src/lib/boxscoreAggregate.tsのcomputeStatBadge()と
      // 同じ閾値。PTS/REB/AST/STL/BLKのうち2桁到達部門数が2以上でDD、3以上でTD）
      if (countGame) {
        const doubleDigitCount = [row.Point, row.RB_TOT, row.AS, row.ST, row.BS].filter((v) => v >= 10).length;
        if (doubleDigitCount >= 2) acc.totals.doubleDoubles += 1;
        if (doubleDigitCount >= 3) acc.totals.tripleDoubles += 1;
        if (row.Point >= 10) acc.totals.points10Games = (acc.totals.points10Games ?? 0) + 1;
      }
    }

    const opponent = isHome ? game.awayTeam : game.homeTeam;
    const win = isHome ? game.homeScore > game.awayScore : game.awayScore > game.homeScore;
    // 所属チームから見た最大リード・最大ビハインド（シチュエーション別の点差の条件用。DESIGN.md 150章）
    const margins = gameMaxMargins(game);
    acc.gameLogs.push({
      scheduleKey: game.scheduleKey,
      date: game.date,
      opponentTeamId: opponent.id,
      opponentTeamName: opponent.name,
      isHome,
      win,
      ...(margins
        ? { maxLead: isHome ? margins.homeMaxLead : margins.awayMaxLead, maxDeficit: isHome ? margins.awayMaxLead : margins.homeMaxLead }
        : {}),
      overtimes: overtimeCount(game),
      finalMargin: teamNetForGame,
      ...(clutchByPlayerId.has(row.PlayerID) ? { clutch: clutchByPlayerId.get(row.PlayerID) } : {}),
      isStarter: row.StartingFlg === 1,
      min: parsePlayTime(row.PlayTime),
      pts: row.Point,
      oreb: row.RB_OFF,
      dreb: row.RB_DEF,
      reb: row.RB_TOT,
      ast: row.AS,
      stl: row.ST,
      blk: row.BS,
      tov: row.TO,
      pf: row.FOUL,
      fgm: row.PT2M + row.PT3M,
      fga: row.PT2A + row.PT3A,
      tpm: row.PT3M,
      tpa: row.PT3A,
      ftm: row.FTM,
      fta: row.FTA,
      plusMinus: row.PLUSMINUS ?? reconstructedPlusMinus ?? 0,
      gameType,
      foulsDrawn: row.FOULON,
      blockedAgainst: row.BSON,
      technicalFouls: technicalFoulsByPlayer.get(row.PlayerID) ?? 0,
      pt2in: pitpByPlayer.get(row.PlayerID) ?? 0,
      ptfb: fbpsByPlayer.get(row.PlayerID) ?? 0,
      pt2nd: secondChanceByPlayer.get(row.PlayerID) ?? 0,
      foreignPlayerCount: foreignPlayerCounts.get(isHome ? game.homeTeam.id : game.awayTeam.id),
      opponentForeignPlayerCount: foreignPlayerCounts.get(opponent.id),
      ...playedForeignFields(playedCounts, isHome ? game.homeTeam.id : game.awayTeam.id, opponent.id),
      ptsOffTov: ptsOffTovByPlayer.get(row.PlayerID) ?? 0,
      dunks: miscEventsByPlayer.get(row.PlayerID)?.dunks ?? 0,
      basketCounts: miscEventsByPlayer.get(row.PlayerID)?.basketCounts ?? 0,
      unsportsmanlikeFouls: miscEventsByPlayer.get(row.PlayerID)?.unsportsmanlikeFouls ?? 0,
      disqualifyingFouls: miscEventsByPlayer.get(row.PlayerID)?.disqualifyingFouls ?? 0,
      ...nonZeroFoulCategoryFields(miscEventsByPlayer.get(row.PlayerID)),
      offensiveFoulsCommitted: offensiveFoulCountsByPlayer.get(row.PlayerID)?.offensiveFoulsCommitted ?? 0,
      chargesDrawn: offensiveFoulCountsByPlayer.get(row.PlayerID)?.chargesDrawn ?? 0,
      assisted2m: assistedScoringByPlayer.get(row.PlayerID)?.assisted2m ?? 0,
      assisted3m: assistedScoringByPlayer.get(row.PlayerID)?.assisted3m ?? 0,
      assistedFtm: assistedScoringByPlayer.get(row.PlayerID)?.assistedFtm ?? 0,
      ...(assistPointsByPlayer ? { assistPoints: assistPointsByPlayer.get(row.PlayerID) ?? 0 } : {}),
      paint2m: paintSplitByPlayer.get(row.PlayerID)?.paint2m ?? 0,
      paint2a: paintSplitByPlayer.get(row.PlayerID)?.paint2a ?? 0,
      mid2m: paintSplitByPlayer.get(row.PlayerID)?.mid2m ?? 0,
      mid2a: paintSplitByPlayer.get(row.PlayerID)?.mid2a ?? 0,
      onCourtOwnPoss: onCourtRatingsByPlayer[row.PlayerID]?.ownPoss ?? 0,
      onCourtOppPoss: onCourtRatingsByPlayer[row.PlayerID]?.oppPoss ?? 0,
      onCourtSeconds: onCourtRatingsByPlayer[row.PlayerID]?.onCourtSec ?? 0,
      ...playerOnCourtFields(onCourtMaterials, row.TeamID ?? "", row.PlayerID),
      ...shotStreakFields(game, row.PlayerID),
    });
  }
}

/** チーム行（Category=3）から試合ログ用のボックススコア詳細を抽出する。possはgamePossession()で試合単位で確定済みの値を渡す */
function teamGameLogStats(row: BoxscoreRow, poss: number) {
  return {
    min: parsePlayTime(row.PlayTime),
    oreb: row.RB_OFF,
    dreb: row.RB_DEF,
    reb: row.RB_TOT,
    ast: row.AS,
    stl: row.ST,
    blk: row.BS,
    tov: row.TO,
    pf: row.FOUL,
    fgm: row.PT2M + row.PT3M,
    fga: row.PT2A + row.PT3A,
    tpm: row.PT3M,
    tpa: row.PT3A,
    ftm: row.FTM,
    fta: row.FTA,
    foulsDrawn: row.FOULON,
    poss,
  };
}

/**
 * 相手チームのボックススコアから、個人DRtg（Dean Oliver方式）の「opponent」役として必要な
 * フィールドのみ抽出する（DESIGN.md参照。全項目はtoOliverBoxFromTotals()のopponent入力を
 * 参照）。ptsはopponentScoreで別途持つため含めない
 */
function opponentGameLogStats(row: BoxscoreRow) {
  return {
    opponentMin: parsePlayTime(row.PlayTime),
    opponentFgm: row.PT2M + row.PT3M,
    opponentFga: row.PT2A + row.PT3A,
    opponentFtm: row.FTM,
    opponentFta: row.FTA,
    opponentOreb: row.RB_OFF,
    opponentDreb: row.RB_DEF,
    opponentTov: row.TO,
    opponentTpm: row.PT3M,
    opponentTpa: row.PT3A,
    opponentAst: row.AS,
    opponentStl: row.ST,
    opponentBlk: row.BS,
    opponentPf: row.FOUL,
    opponentFoulsDrawn: row.FOULON,
  };
}

/**
 * Misc/スコアリングタブ拡張（2026-08-29）用の追加フィールドを、自チーム・相手チーム分まとめて
 * 組み立てる（home/away両方のgameLogs.push()で使う共通ヘルパー。DESIGN.md参照）
 */
function teamMiscExtraGameLogStats(
  ownId: string,
  opponentId: string,
  technicalFoulsByTeam: Map<string, number>,
  miscEventsByTeam: Map<string, MiscEventCounts>,
  assistedScoringByTeam: Map<string, AssistedScoringCounts>,
  paintSplitByTeam: Map<string, PaintSplitCounts>,
) {
  const ownMisc = miscEventsByTeam.get(ownId);
  const oppMisc = miscEventsByTeam.get(opponentId);
  const ownAssisted = assistedScoringByTeam.get(ownId);
  const oppAssisted = assistedScoringByTeam.get(opponentId);
  const ownPaint = paintSplitByTeam.get(ownId);
  const oppPaint = paintSplitByTeam.get(opponentId);
  return {
    technicalFouls: technicalFoulsByTeam.get(ownId) ?? 0,
    basketCounts: ownMisc?.basketCounts ?? 0,
    unsportsmanlikeFouls: ownMisc?.unsportsmanlikeFouls ?? 0,
    disqualifyingFouls: ownMisc?.disqualifyingFouls ?? 0,
    ...nonZeroFoulCategoryFields(ownMisc),
    assisted2m: ownAssisted?.assisted2m ?? 0,
    assisted3m: ownAssisted?.assisted3m ?? 0,
    assistedFtm: ownAssisted?.assistedFtm ?? 0,
    paint2m: ownPaint?.paint2m ?? 0,
    paint2a: ownPaint?.paint2a ?? 0,
    mid2m: ownPaint?.mid2m ?? 0,
    mid2a: ownPaint?.mid2a ?? 0,
    opponentTechnicalFouls: technicalFoulsByTeam.get(opponentId) ?? 0,
    opponentBasketCounts: oppMisc?.basketCounts ?? 0,
    opponentUnsportsmanlikeFouls: oppMisc?.unsportsmanlikeFouls ?? 0,
    opponentDisqualifyingFouls: oppMisc?.disqualifyingFouls ?? 0,
    ...opponentFoulCategoryFields(oppMisc),
    opponentAssisted2m: oppAssisted?.assisted2m ?? 0,
    opponentAssisted3m: oppAssisted?.assisted3m ?? 0,
    opponentAssistedFtm: oppAssisted?.assistedFtm ?? 0,
    opponentPaint2m: oppPaint?.paint2m ?? 0,
    opponentPaint2a: oppPaint?.paint2a ?? 0,
    opponentMid2m: oppPaint?.mid2m ?? 0,
    opponentMid2a: oppPaint?.mid2a ?? 0,
  };
}

/** 試合ログの人数別の在コート秒数（自チーム・相手。値が無い側は項目を持たない。DESIGN.md 256章） */
function foreignCourtFields(own: Map<number, number> | undefined, opp: Map<number, number> | undefined): Pick<TeamGameLog, "foreignCourtSeconds" | "opponentForeignCourtSeconds"> {
  const ownSeconds = foreignCourtSecondsArray(own);
  const oppSeconds = foreignCourtSecondsArray(opp);
  return { ...(ownSeconds ? { foreignCourtSeconds: ownSeconds } : {}), ...(oppSeconds ? { opponentForeignCourtSeconds: oppSeconds } : {}) };
}

/** on4 が可能だった試合か（上限が4人のシーズンだけ。ボックススコアにそのチームの選手行が無いときは付けない） */
function on4Fields(counts: ReturnType<typeof benchForeignCounts> | null, teamId: string): Pick<TeamGameLog, "on4Possible"> {
  const c = counts?.get(teamId);
  return c ? { on4Possible: on4Feasible(c) } : {};
}

function processTeams(
  game: StoredGame,
  gameType: GameType,
  teams: Map<string, TeamAccumulator>,
  ensureTeam: (teamId: string, teamName: string) => TeamAccumulator,
  technicalFoulsByTeam: Map<string, number>,
  foreignPlayerCounts: Map<string, number>,
  foreignPlayerCourtSeconds: Map<string, Map<number, number>>,
  pitpByTeam: Map<string, number>,
  fbpsByTeam: Map<string, number>,
  ptsOffTovByTeam: Map<string, number>,
  secondChanceByTeam: Map<string, number>,
  miscEventsByTeam: Map<string, MiscEventCounts>,
  assistedScoringByTeam: Map<string, AssistedScoringCounts>,
  paintSplitByTeam: Map<string, PaintSplitCounts>,
  classifyAt: ClassifyAt,
  teamRuns: [TeamRun | null, TeamRun | null],
  onCourtMaterials: GameOnCourtMaterials | null,
  on4Counts: ReturnType<typeof benchForeignCounts> | null,
  playedCounts: Map<string, PlayedForeignCount>,
): void {
  const homeRow = pickTeamRow(game.raw.HomeBoxscores, 3)[0];
  const awayRow = pickTeamRow(game.raw.AwayBoxscores, 3)[0];
  if (!homeRow || !awayRow) return;

  const home = ensureTeam(game.homeTeam.id, game.homeTeam.name);
  const away = ensureTeam(game.awayTeam.id, game.awayTeam.name);

  const homeWin = game.homeScore > game.awayScore;
  const awayWin = game.awayScore > game.homeScore;

  // この試合のポゼッション数を1つに確定させる（公式POSS値、無ければ推定値）。
  // 自チーム/相手チーム行のいずれに合算する場合も同じ値を使う
  const gamePoss = gamePossession(homeRow, awayRow);

  // teams.jsonのシーズン集計（totals・wins/losses）はレギュラーシーズンのみ加算する。
  // プレーオフの試合もgameLogsには残すため、フロントエンドのシチュエーション別フィルタでは
  // 合算参照できる
  // ベンチ得点・スタメン得点・国籍区分別得点（Batch 1・2、全チームスタッツ「スコアリング」
  // タブ等のシチュエーション別フィルタ再集計用にレギュラー/プレーオフ問わず必要なため
  // gameTypeゲートの外で算出する）
  // 個人行（Category=1・PeriodCategory=18）から試合単位で求める（shared/teamGameEvents.ts。ピリオド別の索引も同じ関数で区間ごとに出す）
  const individualRows = [...game.raw.HomeBoxscores, ...game.raw.AwayBoxscores];
  const classify = (id: string) => classifyAt(id, game.date);
  const homeBreakdown = teamPointsBreakdown(individualRows, game.homeTeam.id, classify);
  const awayBreakdown = teamPointsBreakdown(individualRows, game.awayTeam.id, classify);
  const homeBench = homeBreakdown.bench;
  const awayBench = awayBreakdown.bench;
  const homeStarter = homeBreakdown.starter;
  const awayStarter = awayBreakdown.starter;
  const homeClassification = homeBreakdown;
  const awayClassification = awayBreakdown;

  if (gameType === "regular") {
    // opponentTotalsもgamesPlayedを数える（perGame算出の分母は「自チームの試合数」と一致させる必要がある）。
    // teamNetForGame（オンコート/オフコート算出用）は個人集計専用なのでチーム集計では常に0を渡す
    const homeTechnicalFouls = technicalFoulsByTeam.get(game.homeTeam.id) ?? 0;
    const awayTechnicalFouls = technicalFoulsByTeam.get(game.awayTeam.id) ?? 0;
    addBoxscoreRow(home.totals, homeRow, true, 0, undefined, gamePoss, homeTechnicalFouls);
    addBoxscoreRow(home.opponentTotals, awayRow, true, 0, undefined, gamePoss, awayTechnicalFouls);
    addBoxscoreRow(away.totals, awayRow, true, 0, undefined, gamePoss, awayTechnicalFouls);
    addBoxscoreRow(away.opponentTotals, homeRow, true, 0, undefined, gamePoss, homeTechnicalFouls);

    // ベンチ得点・スタメン得点・国籍区分別得点はaddBoxscoreRow経由のチーム行集計とは別に、
    // 個人行から直接算出する（Phase H8。opponentTotals側にも相手チームの視点で加算する）
    home.totals.benchPoints += homeBench;
    away.totals.benchPoints += awayBench;
    home.opponentTotals.benchPoints += awayBench;
    away.opponentTotals.benchPoints += homeBench;

    home.totals.starterPoints += homeStarter;
    away.totals.starterPoints += awayStarter;
    home.opponentTotals.starterPoints += awayStarter;
    away.opponentTotals.starterPoints += homeStarter;

    const homeNaturalizedOrAsian = homeClassification.naturalized + homeClassification.asianQuota;
    const awayNaturalizedOrAsian = awayClassification.naturalized + awayClassification.asianQuota;
    const homeInternational = homeClassification.foreign + homeNaturalizedOrAsian;
    const awayInternational = awayClassification.foreign + awayNaturalizedOrAsian;
    home.totals.japanesePoints += homeClassification.japanese;
    home.totals.internationalPoints += homeInternational;
    home.totals.foreignPoints += homeClassification.foreign;
    home.totals.naturalizedOrAsianPoints += homeNaturalizedOrAsian;
    away.totals.japanesePoints += awayClassification.japanese;
    away.totals.internationalPoints += awayInternational;
    away.totals.foreignPoints += awayClassification.foreign;
    away.totals.naturalizedOrAsianPoints += awayNaturalizedOrAsian;
    home.opponentTotals.japanesePoints += awayClassification.japanese;
    home.opponentTotals.internationalPoints += awayInternational;
    home.opponentTotals.foreignPoints += awayClassification.foreign;
    home.opponentTotals.naturalizedOrAsianPoints += awayNaturalizedOrAsian;
    away.opponentTotals.japanesePoints += homeClassification.japanese;
    away.opponentTotals.internationalPoints += homeInternational;
    away.opponentTotals.foreignPoints += homeClassification.foreign;
    away.opponentTotals.naturalizedOrAsianPoints += homeNaturalizedOrAsian;

    // ペイント内得点（Phase H10、得点構成の可視化用）。既存のpitpByTeam（PBPタグ集計）を
    // シーズン合計する。個人単位のPITP（processPlayers側）とは独立した集計
    const homePitpForSeason = pitpByTeam.get(game.homeTeam.id) ?? 0;
    const awayPitpForSeason = pitpByTeam.get(game.awayTeam.id) ?? 0;
    home.totals.paintPoints += homePitpForSeason;
    away.totals.paintPoints += awayPitpForSeason;
    home.opponentTotals.paintPoints += awayPitpForSeason;
    away.opponentTotals.paintPoints += homePitpForSeason;

    // 自チーム外国籍選手同時出場人数別の在コート秒数（Phase H9、DESIGN.md参照）。
    // バケットは0〜5（非日本人の人数）で出てくるが、4人を超える組み合わせは
    // 「4人」バケットにまとめる（2026-09-23に「3人以上」から3人/4人に分割。5人はオールスター戦の
    // アジアオールスターズでしか発生せず、オールスター戦は集計対象外のため実質的には4人ちょうど）
    const homeForeignBuckets = foreignPlayerCourtSeconds.get(game.homeTeam.id);
    if (homeForeignBuckets) {
      for (const [bucket, seconds] of homeForeignBuckets) {
        const clamped = Math.min(bucket, 4);
        home.foreignPlayerCourtSeconds[clamped] = home.foreignPlayerCourtSeconds[clamped]! + seconds;
      }
    }
    const awayForeignBuckets = foreignPlayerCourtSeconds.get(game.awayTeam.id);
    if (awayForeignBuckets) {
      for (const [bucket, seconds] of awayForeignBuckets) {
        const clamped = Math.min(bucket, 4);
        away.foreignPlayerCourtSeconds[clamped] = away.foreignPlayerCourtSeconds[clamped]! + seconds;
      }
    }

    if (homeWin) {
      home.wins += 1;
      away.losses += 1;
    } else if (awayWin) {
      away.wins += 1;
      home.losses += 1;
    }
  }

  const attendance = game.raw.Game.Attendance ?? undefined;

  // 1Q〜4Qの得点（クォーター別・前後半別の記録・平均用。延長は含めない。DESIGN.md 143章）
  const periodScores = regulationPeriodScores(game);
  const homePeriods = periodScores
    ? {
        periodPoints: periodScores.home,
        opponentPeriodPoints: periodScores.away,
        ...(periodScores.fromPbp.length > 0 ? { periodPointsFromPbp: periodScores.fromPbp } : {}),
      }
    : {};
  const awayPeriods = periodScores
    ? {
        periodPoints: periodScores.away,
        opponentPeriodPoints: periodScores.home,
        ...(periodScores.fromPbp.length > 0 ? { periodPointsFromPbp: periodScores.fromPbp } : {}),
      }
    : {};

  // 延長の本数（DESIGN.md 219章）
  const overtimes = overtimeCount(game);
  // クラッチタイムになった試合か（第4Q・延長の残り5:00以下で5点差以内の時間かプレーがあった。判定できない試合〔プレーバイプレーが無い・前後半5分の特別な試合など〕は持たない。設計書375章）
  const clutchJudged = game.raw.PlayByPlays.length > 0 ? judgeClutch(game.raw.PlayByPlays, game.homeTeam.id, game.homeScore, game.awayScore) : null;
  const clutchFields = clutchJudged?.ok ? { clutchGame: clutchJudged.judgement.isClutchGame } : {};

  // 最大リード・最大ビハインド（延長戦を含む。DESIGN.md 150章）
  const margins = gameMaxMargins(game);
  const homeMargins = margins ? { maxLead: margins.homeMaxLead, maxDeficit: margins.awayMaxLead } : {};
  const awayMargins = margins ? { maxLead: margins.awayMaxLead, maxDeficit: margins.homeMaxLead } : {};
  // 最大のラン（DESIGN.md 221章）
  const runFields = (run: TeamRun | null) =>
    run ? { maxRun: run.points, maxRunFromSec: run.fromSec, maxRunToSec: run.toSec, maxRunOwnBefore: run.ownBefore, maxRunOppBefore: run.oppBefore } : {};

  home.gameLogs.push({
    scheduleKey: game.scheduleKey,
    date: game.date,
    opponentTeamId: game.awayTeam.id,
    opponentTeamName: game.awayTeam.name,
    isHome: true,
    teamScore: game.homeScore,
    opponentScore: game.awayScore,
    win: homeWin,
    gameType,
    overtimes,
    ...clutchFields,
    ...homePeriods,
    ...homeMargins,
    ...runFields(teamRuns[0]),
    foreignPlayerCount: foreignPlayerCounts.get(game.homeTeam.id),
    opponentForeignPlayerCount: foreignPlayerCounts.get(game.awayTeam.id),
    ...playedForeignFields(playedCounts, game.homeTeam.id, game.awayTeam.id),
    ...foreignCourtFields(foreignPlayerCourtSeconds.get(game.homeTeam.id), foreignPlayerCourtSeconds.get(game.awayTeam.id)),
    ...on4Fields(on4Counts, game.homeTeam.id),
    ...teamOnCourtFields(onCourtMaterials, game.homeTeam.id),
    ...teamGameLogStats(homeRow, gamePoss),
    ...opponentGameLogStats(awayRow),
    pt2in: pitpByTeam.get(game.homeTeam.id) ?? 0,
    fb: fbpsByTeam.get(game.homeTeam.id) ?? 0,
    pt2nd: secondChanceByTeam.get(game.homeTeam.id) ?? 0,
    pft: ptsOffTovByTeam.get(game.homeTeam.id) ?? 0,
    dunks: miscEventsByTeam.get(game.homeTeam.id)?.dunks ?? 0,
    opponentPt2in: pitpByTeam.get(game.awayTeam.id) ?? 0,
    opponentFb: fbpsByTeam.get(game.awayTeam.id) ?? 0,
    opponentPt2nd: secondChanceByTeam.get(game.awayTeam.id) ?? 0,
    opponentPft: ptsOffTovByTeam.get(game.awayTeam.id) ?? 0,
    opponentDunks: miscEventsByTeam.get(game.awayTeam.id)?.dunks ?? 0,
    ...teamMiscExtraGameLogStats(
      game.homeTeam.id,
      game.awayTeam.id,
      technicalFoulsByTeam,
      miscEventsByTeam,
      assistedScoringByTeam,
      paintSplitByTeam,
    ),
    attendance,
    benchPoints: homeBench,
    starterPoints: homeStarter,
    opponentBenchPoints: awayBench,
    opponentStarterPoints: awayStarter,
    japanesePoints: homeClassification.japanese,
    foreignPoints: homeClassification.foreign,
    naturalizedPoints: homeClassification.naturalized,
    asianQuotaPoints: homeClassification.asianQuota,
    naturalizedOrAsianPoints: homeClassification.naturalized + homeClassification.asianQuota,
    opponentJapanesePoints: awayClassification.japanese,
    opponentForeignPoints: awayClassification.foreign,
    opponentNaturalizedPoints: awayClassification.naturalized,
    opponentAsianQuotaPoints: awayClassification.asianQuota,
    opponentNaturalizedOrAsianPoints: awayClassification.naturalized + awayClassification.asianQuota,
  });
  away.gameLogs.push({
    scheduleKey: game.scheduleKey,
    date: game.date,
    opponentTeamId: game.homeTeam.id,
    opponentTeamName: game.homeTeam.name,
    isHome: false,
    teamScore: game.awayScore,
    opponentScore: game.homeScore,
    win: awayWin,
    overtimes,
    ...clutchFields,
    ...awayPeriods,
    ...awayMargins,
    ...runFields(teamRuns[1]),
    foreignPlayerCount: foreignPlayerCounts.get(game.awayTeam.id),
    opponentForeignPlayerCount: foreignPlayerCounts.get(game.homeTeam.id),
    ...playedForeignFields(playedCounts, game.awayTeam.id, game.homeTeam.id),
    ...foreignCourtFields(foreignPlayerCourtSeconds.get(game.awayTeam.id), foreignPlayerCourtSeconds.get(game.homeTeam.id)),
    ...on4Fields(on4Counts, game.awayTeam.id),
    ...teamOnCourtFields(onCourtMaterials, game.awayTeam.id),
    gameType,
    ...teamGameLogStats(awayRow, gamePoss),
    ...opponentGameLogStats(homeRow),
    pt2in: pitpByTeam.get(game.awayTeam.id) ?? 0,
    fb: fbpsByTeam.get(game.awayTeam.id) ?? 0,
    pt2nd: secondChanceByTeam.get(game.awayTeam.id) ?? 0,
    pft: ptsOffTovByTeam.get(game.awayTeam.id) ?? 0,
    dunks: miscEventsByTeam.get(game.awayTeam.id)?.dunks ?? 0,
    opponentPt2in: pitpByTeam.get(game.homeTeam.id) ?? 0,
    opponentFb: fbpsByTeam.get(game.homeTeam.id) ?? 0,
    opponentPt2nd: secondChanceByTeam.get(game.homeTeam.id) ?? 0,
    opponentPft: ptsOffTovByTeam.get(game.homeTeam.id) ?? 0,
    opponentDunks: miscEventsByTeam.get(game.homeTeam.id)?.dunks ?? 0,
    ...teamMiscExtraGameLogStats(
      game.awayTeam.id,
      game.homeTeam.id,
      technicalFoulsByTeam,
      miscEventsByTeam,
      assistedScoringByTeam,
      paintSplitByTeam,
    ),
    attendance,
    benchPoints: awayBench,
    starterPoints: awayStarter,
    opponentBenchPoints: homeBench,
    opponentStarterPoints: homeStarter,
    japanesePoints: awayClassification.japanese,
    foreignPoints: awayClassification.foreign,
    naturalizedPoints: awayClassification.naturalized,
    asianQuotaPoints: awayClassification.asianQuota,
    naturalizedOrAsianPoints: awayClassification.naturalized + awayClassification.asianQuota,
    opponentJapanesePoints: homeClassification.japanese,
    opponentForeignPoints: homeClassification.foreign,
    opponentNaturalizedPoints: homeClassification.naturalized,
    opponentAsianQuotaPoints: homeClassification.asianQuota,
    opponentNaturalizedOrAsianPoints: homeClassification.naturalized + homeClassification.asianQuota,
  });
}

/** 日程ページ（#/schedule）用の1試合1行サマリを作る。日付→ScheduleKey順にソートする */
function buildGameSummaries(games: StoredGame[]): GameSummary[] {
  return [...games]
    .map((g) => ({
      scheduleKey: g.scheduleKey,
      date: g.date,
      homeTeamId: g.homeTeam.id,
      homeTeamName: g.homeTeam.name,
      awayTeamId: g.awayTeam.id,
      awayTeamName: g.awayTeam.name,
      homeScore: g.homeScore,
      awayScore: g.awayScore,
      gameEndedFlg: g.gameEndedFlg,
      gameType: classifyGameType(g.raw.Game.ConventionNameJ),
      venue: g.raw.Game.StadiumNameJ || undefined,
      attendance: g.raw.Game.Attendance ?? undefined,
      tipoffTime: tipoffTimeJst(g.raw.Game.GameDateTime),
      overtimes: overtimeCount(g),
    }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.scheduleKey.localeCompare(b.scheduleKey));
}

/** Game.GameDateTime（"/Date(ミリ秒+0900)/" または Unix 秒の数値文字列）を日本時間の "HH:MM" にする。読めなければ undefined */
function tipoffTimeJst(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const aspNet = /\/Date\((\d+)/.exec(value);
  const ms = aspNet ? Number(aspNet[1]) : /^\d+$/.test(value) ? Number(value) * 1000 : NaN;
  if (!Number.isFinite(ms)) return undefined;
  return new Date(ms + 9 * 3600 * 1000).toISOString().slice(11, 16);
}

interface StandingsAccumulator {
  teamId: string;
  teamName: string;
  wins: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
}

/** 2026-27〜のB.PREMIERフォーマット（東西2地区・各地区上位3＋ワイルドカード2、全チーム60試合） */
const PREMIER_2026_FIRST_SEASON = "2026-27";
const PREMIER_2026_GAMES_PER_TEAM = 60;

/** クラブごとのレギュラーシーズンの終了済み試合（日付順）。確定日を試合に対応付けるのに使う */
function regularGamesByTeam(games: StoredGame[]): Map<string, { date: string; scheduleKey: string }[]> {
  const byTeam = new Map<string, { date: string; scheduleKey: string }[]>();
  for (const g of games) {
    if (!g.gameEndedFlg || classifyGameType(g.raw.Game.ConventionNameJ) !== "regular") continue;
    if (isExhibitionGame(g.raw.Game.ConventionNameJ)) continue;
    for (const id of [g.homeTeam.id, g.awayTeam.id]) {
      const list = byTeam.get(id) ?? [];
      list.push({ date: g.date, scheduleKey: g.scheduleKey });
      byTeam.set(id, list);
    }
  }
  for (const list of byTeam.values()) list.sort((a, b) => a.date.localeCompare(b.date) || a.scheduleKey.localeCompare(b.scheduleKey));
  return byTeam;
}

/**
 * data/{season}/playoff-race.jsonを作る。2026-27〜はマジックナンバーと進出/敗退判定、それ以前の
 * シーズンは地区制・CS形式が毎年異なるため年間優勝のみ（club-honors.jsonのCS優勝から引く）
 */
async function buildPlayoffRace(
  season: string,
  seasonDir: string,
  games: StoredGame[],
  standingsHistory: StandingsSnapshot[],
  divisionHistory: DivisionHistoryFile,
  category: Category,
): Promise<PlayoffRaceFile> {
  const latest = standingsHistory.at(-1);
  const asOf = latest?.date ?? null;

  if (season < PREMIER_2026_FIRST_SEASON) {
    // B.ONE（旧B2）は data/one/club-honors.json の年間優勝（2クラブ同時優勝の季もある。DESIGN.md 506-14章）
    const honors = (await readJson<Record<string, { competition: string; season: string; category?: string }[]>>(
      path.join(DATA_DIR, ...(category === "one" ? ["one"] : []), "club-honors.json"),
    )) ?? {};
    const championIds = new Set(
      Object.entries(honors)
        .filter(([, list]) =>
          list.some((h) => h.season === season && (category === "one" ? h.category === "overall" : h.competition.includes("チャンピオンシップ優勝"))),
        )
        .map(([teamId]) => teamId),
    );
    // 確定マーク: 終了済みのシーズンなので、総試合数は各クラブが実際に消化した数
    const types = clinchTypesForSeason(season);
    const format = postseasonFormat(season, category) ?? { divisionTop: 2, wildcardSlots: 2 };
    const finalTeams = (latest?.teams ?? []).filter((t) => t.division);
    const clinchEvents =
      types.length > 0 && finalTeams.length === (latest?.teams.length ?? 0) && finalTeams.length > 0
        ? computeClinchEvents({
            snapshots: standingsHistory,
            teams: finalTeams.map((t) => ({ teamId: t.teamId, division: t.division!, totalGames: t.wins + t.losses })),
            gamesByTeam: regularGamesByTeam(games),
            // ポストシーズン進出は出場形式を確認できたシーズンだけ（clinchTypesForSeason）
            types: types.filter((type) => type !== "playoffs" || postseasonFormat(season, category) !== null),
            format,
            seasonComplete: true,
          })
        : undefined;
    return {
      season,
      format: "legacy",
      asOf,
      ...(clinchEvents ? { clinchEvents } : {}),
      teams: (latest?.teams ?? []).map((t) => ({
        teamId: t.teamId,
        teamName: t.teamName,
        division: t.division,
        wins: t.wins,
        losses: t.losses,
        remaining: 0,
        ...(championIds.has(t.teamId) ? { champion: true } : {}),
      })),
    };
  }

  const seasonDivisions = divisionHistory[category]?.[season] ?? {};
  const format = postseasonFormat(season, category) ?? { divisionTop: 3, wildcardSlots: 2, finalWinsNeeded: 3 };
  const raceFormat: PlayoffRaceFile["format"] = category === "one" ? "one-2026" : "premier-2026";
  // B.ONE は準々決勝のホームの区別が無い（全ラウンド出場順位の上位がホーム）ので、ホームコートの確定は出さない
  const clinchTypes = clinchTypesForSeason(season).filter((t) => category === "premier" || t !== "homeCourt");
  const teamIds = Object.keys(seasonDivisions);
  const standingById = new Map((latest?.teams ?? []).map((t) => [t.teamId, t]));

  // 残り試合: 日程（upcomingGames）から、生データを取得済みの試合を除く。upcomingGamesは
  // 日程取得のタイミングによって消化済みの試合が残っていることがある
  const storedKeys = new Set(games.map((g) => g.scheduleKey));
  const schedule = await readJson<ScheduleFileExtended>(path.join(DATA_DIR, seasonDir, "schedule.json"));
  // 結果だけの試合（勝敗には数え済み）は残り試合に数えない
  const resultOnlyKeys = new Set((schedule?.resultOnlyGames ?? []).map((g) => g.scheduleKey));
  const idByName = new Map<string, string>(Object.entries(TEAM_NAMES).map(([id, name]) => [name, id]));
  for (const g of games) {
    idByName.set(g.homeTeam.name, g.homeTeam.id);
    idByName.set(g.awayTeam.name, g.awayTeam.id);
  }
  const remaining = new Map<string, number>();
  const unknownNames = new Set<string>();
  for (const g of schedule?.upcomingGames ?? []) {
    if (storedKeys.has(g.scheduleKey) || resultOnlyKeys.has(g.scheduleKey)) continue;
    for (const name of [g.homeTeamName, g.awayTeamName]) {
      const id = idByName.get(name);
      if (!id) unknownNames.add(name);
      else remaining.set(id, (remaining.get(id) ?? 0) + 1);
    }
  }

  const inputs: RaceTeamInput[] = teamIds.map((teamId) => {
    const s = standingById.get(teamId);
    return {
      teamId,
      teamName: s?.teamName ?? TEAM_NAMES[teamId],
      division: seasonDivisions[teamId]!,
      wins: s?.wins ?? 0,
      losses: s?.losses ?? 0,
      remaining: remaining.get(teamId) ?? 0,
      divisionRank: s?.divisionRank,
      wildcardRank: s?.wildcardRank ?? s?.rank,
    };
  });

  // 日程が欠けていると残り試合を少なく見積もり、誤って確定を出してしまう。安全側に倒し、
  // 全チームの「勝ち＋負け＋残り」が規定の試合数に一致しない場合は判定を出さない
  let unavailableReason: string | undefined;
  if (unknownNames.size > 0) {
    unavailableReason = `日程のチーム名を特定できない: ${[...unknownNames].join("、")}`;
  } else {
    const mismatched = inputs.filter((t) => t.wins + t.losses + t.remaining !== PREMIER_2026_GAMES_PER_TEAM);
    if (teamIds.length === 0) unavailableReason = "地区データが無い";
    else if (mismatched.length > 0) {
      unavailableReason =
        `日程データが不完全（勝ち＋負け＋残りが${PREMIER_2026_GAMES_PER_TEAM}試合にならない: ` +
        mismatched.map((t) => `${TEAM_NAMES[t.teamId] ?? t.teamId}=${t.wins + t.losses + t.remaining}`).join("、") +
        "）";
    }
  }

  const championId = premierChampion(
    games
      .filter((g) => classifyGameType(g.raw.Game.ConventionNameJ) === "playoff" && g.gameEndedFlg)
      .map((g) => ({
        date: g.date,
        homeTeamId: g.homeTeam.id,
        awayTeamId: g.awayTeam.id,
        homeScore: g.homeScore,
        awayScore: g.awayScore,
      })),
    format.finalWinsNeeded ?? 3,
  );

  if (unavailableReason) {
    console.warn(`[${season}] playoff-race: 進出/敗退判定を出さない（${unavailableReason}）`);
    return {
      season,
      format: raceFormat,
      asOf,
      unavailableReason,
      teams: inputs.map((t) => ({
        teamId: t.teamId,
        teamName: t.teamName,
        division: t.division,
        wins: t.wins,
        losses: t.losses,
        remaining: t.remaining,
        ...(t.teamId === championId ? { champion: true } : {}),
      })),
    };
  }

  const race = computePremierRace(season, asOf, inputs, format, raceFormat);
  for (const t of race.teams) if (t.teamId === championId) t.champion = true;
  race.clinchEvents = computeClinchEvents({
    snapshots: standingsHistory,
    teams: inputs.map((t) => ({ teamId: t.teamId, division: t.division, totalGames: PREMIER_2026_GAMES_PER_TEAM })),
    gamesByTeam: regularGamesByTeam(games),
    types: clinchTypes,
    format,
    seasonComplete: inputs.every((t) => t.remaining === 0),
  });
  return race;
}

/**
 * シーズン全試合を日付順に走査し、日付ごとの各チームの累積成績スナップショットを作る。
 * 同率の順位付けは`rankStandingsTeams()`（shared/standingsRank.ts。公式タイブレークルール、DESIGN.md参照）に
 * 集約してある。全体順位・地区内順位・ワイルドカード順位のどれもこの1関数を経由する。
 */
/** 順位表の計算に渡す試合（生データのある試合と、結果だけの試合の両方がこの形で渡せる） */
type StandingsGameInput = Pick<StoredGame, "scheduleKey" | "date" | "homeTeam" | "awayTeam" | "homeScore" | "awayScore"> | ResultOnlyScore;

function buildStandingsHistory(
  games: StandingsGameInput[],
  category: Category,
  divisionHistory: DivisionHistoryFile,
  season: string,
): StandingsSnapshot[] {
  const sorted = [...games].sort(
    (a, b) => a.date.localeCompare(b.date) || a.scheduleKey.localeCompare(b.scheduleKey),
  );
  const accumulators = new Map<string, StandingsAccumulator>();
  const headToHead: HeadToHeadTable = new Map();

  const ensure = (teamId: string, teamName: string): StandingsAccumulator => {
    let acc = accumulators.get(teamId);
    if (!acc) {
      acc = { teamId, teamName, wins: 0, losses: 0, pointsFor: 0, pointsAgainst: 0 };
      accumulators.set(teamId, acc);
    }
    acc.teamName = teamName;
    return acc;
  };

  const history: StandingsSnapshot[] = [];
  let i = 0;
  while (i < sorted.length) {
    const date = sorted[i]!.date;

    while (i < sorted.length && sorted[i]!.date === date) {
      const game = sorted[i]!;
      const home = ensure(game.homeTeam.id, game.homeTeam.name);
      const away = ensure(game.awayTeam.id, game.awayTeam.name);
      home.pointsFor += game.homeScore;
      home.pointsAgainst += game.awayScore;
      away.pointsFor += game.awayScore;
      away.pointsAgainst += game.homeScore;
      const homeWin = game.homeScore > game.awayScore;
      if (homeWin) {
        home.wins += 1;
        away.losses += 1;
      } else {
        away.wins += 1;
        home.losses += 1;
      }
      recordHeadToHeadResult(headToHead, home.teamId, away.teamId, homeWin, game.homeScore, game.awayScore);
      recordHeadToHeadResult(headToHead, away.teamId, home.teamId, !homeWin, game.awayScore, game.homeScore);
      i += 1;
    }

    const withStats = [...accumulators.values()].map((t) => ({
      teamId: t.teamId,
      teamName: t.teamName,
      wins: t.wins,
      losses: t.losses,
      winPct: safeDiv(t.wins, t.wins + t.losses),
      pointsFor: t.pointsFor,
      pointsAgainst: t.pointsAgainst,
      pointDiff: t.pointsFor - t.pointsAgainst,
    }));
    const ranked = rankStandingsTeams(withStats, headToHead);

    const leader = ranked[0];
    const teams = ranked.map((t, idx) => ({
      ...t,
      rank: idx + 1,
      gamesBehind: leader ? (leader.wins - t.wins + (t.losses - leader.losses)) / 2 : 0,
    }));

    history.push({
      date,
      teams: attachWildcardRanks(attachDivisionRanks(teams, category, divisionHistory, season, headToHead), category, season, headToHead),
    });
  }

  return history;
}

/**
 * 全体ランキング済みのteamsに、地区（東/西）ごとの順位・地区首位とのゲーム差を付与する。
 * タイブレークは全体順位と全く同じ`rankStandingsTeams()`を地区内メンバーだけに適用する
 * （DESIGN.md参照）。divisionHistory（data/division-history.json、シーズン対応版マスタ）に
 * そのシーズンのデータが無いチーム（未取得の未来シーズン等）はdivision系が未定義のまま
 */
function attachDivisionRanks(
  teams: Omit<StandingsTeamSnapshot, "division" | "divisionRank" | "divisionGamesBehind">[],
  category: Category,
  divisionHistory: DivisionHistoryFile,
  season: string,
  headToHead: HeadToHeadTable,
): StandingsTeamSnapshot[] {
  const withDivision: StandingsTeamSnapshot[] = teams.map((t) => ({
    ...t,
    division: teamDivisionForSeason(divisionHistory, t.teamId, season, category),
  }));

  const byDivision = new Map<Division, StandingsTeamSnapshot[]>();
  for (const t of withDivision) {
    if (!t.division) continue;
    const list = byDivision.get(t.division) ?? [];
    list.push(t);
    byDivision.set(t.division, list);
  }

  for (const list of byDivision.values()) {
    const ranked = rankStandingsTeams(list, headToHead);
    const divLeader = ranked[0]!;
    ranked.forEach((t, idx) => {
      t.divisionRank = idx + 1;
      t.divisionGamesBehind = (divLeader.wins - t.wins + (t.losses - divLeader.losses)) / 2;
    });
  }

  return withDivision;
}

/**
 * ワイルドカード争いのプール（各地区の自動出場圏＝地区上位 divisionTop を除いたクラブ。出場形式は
 * shared/postseasonFormat.ts）の順位を、**プールのクラブだけで**同率を判定し直して付ける（`wildcardRank`。1始まり）。
 * 公式は比べる対象の集合ごとにタイブレークを判定する（プールの順位は、プールのクラブ間の直接対決で決まる）ので、
 * 全体順位（全クラブで判定）の部分集合とは、プール外のクラブを含む3クラブ以上の同率で順序が変わりうる
 * （2025-26の群馬と琉球。DESIGN.md 229章）。B.PREMIER以外・出場形式の無いシーズン（2019-20）は付けない
 */
function attachWildcardRanks(
  teams: StandingsTeamSnapshot[],
  category: Category,
  season: string,
  headToHead: HeadToHeadTable,
): StandingsTeamSnapshot[] {
  const format = postseasonFormat(season, category);
  if (!format) return teams;
  const pool = teams.filter((t) => isInWildcardPool(t, format));
  rankStandingsTeams(pool, headToHead).forEach((t, idx) => {
    t.wildcardRank = idx + 1;
  });
  return teams;
}

/**
 * チームごとのgameLogs（team-games/{teamId}.json相当）から、対戦相手ごとのペアワイズ成績
 * （W-L・合計得失点差）と、地区別（対東地区/対西地区）のまとめを作る（星取り表ページ用）。
 * 対戦していない相手はvsに含めない（フロントエンドでダッシュ/空欄表示にする）。
 *
 * ⚠️ vsEast/vsWestはB.PREMIERの東西2地区専用のフィールドのまま（B.ONEの5地区
 * （北/東/中/西/南）には未対応）。B.ONEでcategoryを渡してもteamDivisionForSeason()自体は
 * 正しい地区値（north/east/central/west/south）を返すが、この関数が集計するのは
 * division==="east"/"west"の2つのみのため、B.ONEの北/中/南地区との対戦成績はvsEast/vsWestに
 * 含まれず事実上欠落する（vs自体・overallには影響なし）。フロントエンドでB.ONEの地区別集計を
 * 表示する段になったら、5地区対応の汎用的な集計に拡張すること
 */
function buildHeadToHead(
  teams: Map<string, TeamAccumulator>,
  category: Category,
  divisionHistory: DivisionHistoryFile,
  season: string,
  /** 結果だけの試合（レギュラーシーズン）。勝敗・得失点差にだけ数える（teams の wins/losses には数え済み） */
  resultOnly: ResultOnlyGameEntry[] = [],
): HeadToHeadTeamRow[] {
  const withPct = (wins: number, losses: number) => ({ wins, losses, winPct: safeDiv(wins, wins + losses) });

  const rows = [...teams.values()].map((team) => {
    const vs = new Map<string, HeadToHeadRecord>();
    // 星取り表もプレーオフの結果に左右されないよう、レギュラーシーズンの試合のみ集計する
    for (const log of team.gameLogs.filter((l) => l.gameType === "regular")) {
      let rec = vs.get(log.opponentTeamId);
      if (!rec) {
        rec = { wins: 0, losses: 0, pointDiff: 0 };
        vs.set(log.opponentTeamId, rec);
      }
      if (log.win) rec.wins += 1;
      else rec.losses += 1;
      rec.pointDiff += log.teamScore - log.opponentScore;
    }
    for (const g of resultOnly) {
      const isHome = g.homeTeamId === team.teamId;
      if (!isHome && g.awayTeamId !== team.teamId) continue;
      const opponentTeamId = isHome ? g.awayTeamId : g.homeTeamId;
      const own = isHome ? g.homeScore : g.awayScore;
      const opp = isHome ? g.awayScore : g.homeScore;
      let rec = vs.get(opponentTeamId);
      if (!rec) {
        rec = { wins: 0, losses: 0, pointDiff: 0 };
        vs.set(opponentTeamId, rec);
      }
      if (own > opp) rec.wins += 1;
      else rec.losses += 1;
      rec.pointDiff += own - opp;
    }

    let eastWins = 0;
    let eastLosses = 0;
    let westWins = 0;
    let westLosses = 0;
    // 地区ごとの対戦成績（B.ONE の北・東・中・西・南の5地区も落とさない。vsEast・vsWest は B.PREMIER の画面の互換のために残す。DESIGN.md 295章）
    const byDivision = new Map<Division, { wins: number; losses: number }>();
    for (const [opponentTeamId, rec] of vs) {
      const division = teamDivisionForSeason(divisionHistory, opponentTeamId, season, category);
      if (division === "east") {
        eastWins += rec.wins;
        eastLosses += rec.losses;
      } else if (division === "west") {
        westWins += rec.wins;
        westLosses += rec.losses;
      }
      if (division) {
        const d = byDivision.get(division) ?? { wins: 0, losses: 0 };
        d.wins += rec.wins;
        d.losses += rec.losses;
        byDivision.set(division, d);
      }
    }

    return {
      teamId: team.teamId,
      teamName: team.teamName,
      division: teamDivisionForSeason(divisionHistory, team.teamId, season, category),
      vs: Object.fromEntries(vs),
      overall: withPct(team.wins, team.losses),
      vsEast: withPct(eastWins, eastLosses),
      vsWest: withPct(westWins, westLosses),
      vsDivision: Object.fromEntries([...byDivision].sort(([a], [b]) => a.localeCompare(b)).map(([d, r]) => [d, withPct(r.wins, r.losses)])),
    };
  });

  return rows.sort((a, b) => b.overall.wins - a.overall.wins);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  // 全シーズンの集計が終わったあとに、収録シーズンの一覧と選手ごとの最新シーズンだけを作り直す（npm run build:data が使う。DESIGN.md 206章）
  if (args.includes("--index-only")) {
    await regenerateSeasonsFile();
    await regeneratePlayerPageSeasonsFile();
    return;
  }
  const seasonIndex = args.indexOf("--season");
  const season = seasonIndex !== -1 ? args[seasonIndex + 1] : undefined;
  if (!season) {
    console.error("使い方: aggregate.ts --season 2025-26 [--category one]（または --index-only）");
    process.exitCode = 1;
    return;
  }
  const categoryIndex = args.indexOf("--category");
  const category: Category = categoryIndex !== -1 ? (args[categoryIndex + 1] as Category) : "premier";
  await aggregateSeason(season, category);
}

if (isMainModule(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}

/** そのシーズンの最初の出場試合（出場時間が0より大きい試合）の日。出場が無ければ undefined（＝シーズンの初めの区分。DESIGN.md 388章） */
function firstPlayedDate(logs: readonly PlayerGameLog[]): string | undefined {
  let first: string | undefined;
  for (const g of logs) if (g.min > 0 && (first === undefined || g.date < first)) first = g.date;
  return first;
}
