import { teamNameSortValue, teamReadingSortValue } from "../lib/teamLabel";
import { ALL_TEAMS, COMBINED_LABEL, logsOfTeam, ownTeamsOf, resolveTeamSelection, teamOptionsOf, teamSelectionLabel, withTeamLabel, type PlayerTeamSelection } from "../lib/playerTeamSelect";
import { combinedRowsOnly, groupConsecutive, hasMergedGroup, mergedRowClass, mergedRows, sortGroups } from "../lib/mergedRows";
import { PlayerTeamSelector } from "../components/PlayerTeamSelector";
import { ScoringGroupRow } from "../components/ScoringGroupRow";
import { groupOfColumn, groupStartClass } from "../lib/scoringGroups";
import { seasonBoxColumnsWithFtrPpp } from "../lib/pppColumn";
import { useHalfForGameType, useTabSituationalFilter } from "../lib/tabSituationalFilter";
import { PlayerSeasonTtsTable } from "../components/PlayerSeasonTtsTable";
import { PLAYER_TTS_TAB_LABEL } from "../lib/playerTts";
import { useOpponentRecords } from "../lib/useOpponentRecords";
import { SaveMenu } from "../components/SaveMenu";
import { ExportImageButton, type ExportChoice, type ExportVariant } from "../components/ExportImageButton";
import { ExportTarget } from "../components/ExportTarget";
import { RankedList } from "../components/RankedList";
import { PlayerNamePool } from "../components/PlayerNamePool";
import { ResponsivePlayerName } from "../components/ResponsivePlayerName";
import { PlayerGameRecordLine } from "../components/PlayerGameRecordLine";
import type { PlayerRecordRow } from "../lib/gameRecordQuery";
import { teamChipColor } from "../lib/teamChipColors";
import { ExportScopeLine } from "../components/ConditionTitle";
import { selectorRef, waitForSaveRender, waitForSaveSelector } from "../lib/saveWait";
import { buildExportFilename } from "../lib/conditionLabels";
import { playedMonths, playerSituationGroupDefs, recentPlayedKeys } from "../lib/playerSituationGroups";
import { leagueBiweekPeriods } from "../lib/biweekSituation";
import { AiPlayerExportButton } from "../components/AiPlayerExportButton";
import { opponentDivisionChoices } from "../lib/divisionGroups";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { GLOSSARY_ANCHORS } from "../lib/glossaryAnchors";
import { GlossaryNote } from "../components/GlossaryNote";
import { RawGamesFailure } from "../components/RawGamesFailure";
import { PeriodIndexFailure } from "../components/PeriodIndexFailure";
import {
  OVERTIME_GAMES_NOTE,
  SEASON_PERIOD_OPTIONS,
  SEASON_PERIOD_OPTIONS_NO_CLUTCH,
  SHOOTING_CLUTCH_UNSUPPORTED_REASON,
  shortGamesPeriodNote, MANUAL_BOXSCORE_PERIOD_NOTE, hasManualBoxscoreSeason,
  buildTeamSplitRowsFromPeriodSource,
  hasShortGameSeason,
  periodRawTotalsFromSources,
  seasonPeriodOption,
  useSeasonPeriodSources,
  type SeasonPeriodSource,
} from "../lib/seasonPeriod";
import { postseasonLabel } from "../lib/postseasonLabels";
import { useParams } from "react-router-dom";
import { SeasonLink as RouterLink } from "../components/SeasonLink";
import { LEAGUE_SPAN_LABELS, leagueName, leagueNameForSeasons, ONE_DATA_SEASONS, ONE_SEASONS, compareSeasonLabel, formerSeasonSuffix, isLeagueCompareSeason, leagueSeasonList, useLeague, type League } from "../lib/league";
import { ONE_PLAYER_DETAIL_TAB_REASONS } from "../lib/leagueAvailability";
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
} from "recharts";
import { SeasonLink as Link } from "../components/SeasonLink";
import { usePageState, useSkipFirstEffectRun } from "../lib/pageStateCache";
import { CATEGORY_LABELS } from "../lib/categoryLabels";
import {
  fetchPlayerCareers,
  fetchDivisionHistory,
  fetchGame,
  fetchGameSummaries,
  fetchSchedule,
  fetchPlayerGameLogs,
  fetchPlayerAwards,
  fetchPlayerHistory,
  fetchPlayers,
  fetchSeasons,
  fetchTeamColors,
  fetchTeamGameLogs,
  fetchTeams,
  fetchYahooGamePbp,
} from "../lib/data";
import { teamColorOf, teamColorsForSeason } from "../lib/teamSeasonColors";
import { useJsonData } from "../lib/useJsonData";
import { useNearViewport } from "../lib/useNearViewport";
import { isShotChartSupported, useSeasonCoverage, useYahooPbpCoverage } from "../lib/useSeasonCoverage";
import type {
  Category,
  DivisionHistoryFile,
  GameType,
  PlayerGameLog,
  PlayerSummary,
  ShotTypeBreakdown,
  StoredGame,
  TeamGameLog,
  TeamSummary,
  YahooShotEvent,
} from "../../shared/types";
import { teamShortName } from "../../shared/teamNames";
import { SortableTable, type Column } from "../components/SortableTable";
import { BOXSCORE_TABS, gameLogBoxColumnsFor, type BoxscoreColumn, type BoxscoreTabKey } from "../components/BoxscoreTable";
import { foulColumnsSplit } from "../lib/ruleChange";
import { buildPlayerGameBoxscoreRow, type PlayerGameBoxscoreRow } from "../lib/playerGameBoxscore";
import { CompareSlotFilter } from "../components/CompareSlotFilter";
import { FilterBar } from "../components/FilterBar";
import {
  displayModeAxis,
  gameTypeAxis,
  periodAxis,
  simpleSelectAxis,
  situationalAndAxes,
  type FilterAxis,
} from "../lib/filterAxes";
import { PlayerPhoto } from "../components/PlayerPhoto";
import { ResponsiveTeamName } from "../components/ResponsiveTeamName";
import { TeamChip } from "../components/TeamChip";
import { RookieBadge, YouthBadge } from "../components/RookieBadge";
import { StickyHeaderScroll } from "../components/StickyHeaderScroll";
import { useIsRookie, useIsYouth } from "../lib/rookieFilter";
import { useMediaQuery } from "../lib/useMediaQuery";
import { buildSurnameMap } from "../lib/playerSurname";
import { ExternalLinkIcon } from "../components/ExternalLinkIcon";
import { bleaguePlayerUrl } from "../lib/externalLinks";
import { formatDecimal, formatPct, formatPct100, formatSigned, formatWinPct } from "../lib/format";
import { formatMinutesFromSeconds, astToTovRatio, buildAssistPairs } from "../lib/boxscoreAggregate";
import type { AssistPair } from "../../shared/assistedScoring";
import { onCourtPeriodCount, reconstructOnCourt, substitutionModelForSeason } from "../../shared/onCourt";
import { onCourtShareSeasonUnsupported } from "../lib/onCourtShareSeason";
import { computeGameOnOffSplit, mergeOnOffSplits, onOffSplitFromLogs, type OnOffBucket, type OnOffSplit } from "../lib/onCourtSplit";
import { buildShotTypeBreakdown, shotTypeEntityColumns, sortShotTypeKeys } from "../lib/shotTypeBreakdown";
import { ShotChartPanel } from "../components/ShotChart";
import { buildShotEvents, withSeasonShotNames, type ShotEvent } from "../lib/shotChart";
import { periodInRange, type PeriodRangeValue } from "../lib/periodRange";
import { addAssistDistribution, assistSharePct, countAssistDistribution, emptyAssistDistribution } from "../lib/assistDistribution";
import { gameWithClutchView } from "../../shared/clutchGame";
import { filterPlayersByGamesPlayedRatio } from "../lib/statDefs";
import { EXTRA_ELIGIBILITY_RULES, MIN_GAMES_PLAYED_RATIO_FOR_RANKING, filterEligiblePlayers } from "../lib/playerRankingEligibility";
import { safeDiv, eff, efgPct, tsPct } from "../../shared/formulas";
import {
  EMPTY_TEAM_TOTALS,
  SEASON_BOX_TABS,
  buildSeasonBoxscoreCtx,
  buildTeamSplitRows,
  countDigits,
  countDoubleTripleDoubles,
  filterByGameType,
  modeFactor,
  seasonTotalEff,
  sumPlayerGameLogs,
  sumTeamGameLogsFor,
  sumTeamSeasonTotals,
  sumTeamTotalsForLogs,
  type SeasonBoxTabKey,
  type SeasonBoxscoreColumn,
  type SeasonBoxscoreCtx,
  type SeasonDisplayMode,
  type SeasonGameTypeFilter,
  type TeamSeasonRawTotals,
  type TeamSplitRow,
} from "../lib/playerSeasonBoxscore";
import {
  buildBackToBackStatus,
  buildGameTeamsByScheduleKey,
  buildRecordsBeforeGame,
  computeOpponentWinPctAvg,
  computePlayerSituationalStats,
  filterGameLogs,
  isDefaultFilter,
  matchesShotChartGameFilters,
  resolveOwnTeam,
  type GameTeamInfo,
  type ShotChartGameFilters,
  type SituationalFilter,
  type BiweekPeriod,
} from "../lib/situational";
import { useLeagueBiweekPeriods } from "../lib/useLeagueBiweekPeriods";
import { ConditionLine, ConditionTitle } from "../components/ConditionTitle";
import { RuleChangeFootnote } from "../components/RuleChangeFootnote";
import { OnCourtShareNote } from "../components/OnCourtShareNote";
import { OnOffNote } from "../components/OnOffNote";
import { ONOFF_TAB_LABEL, SEASON_ONOFF_COLUMNS, mergeOnOffTotals, onOffTotalsFromLogs, onOffUnavailableReason } from "../lib/playerOnOffColumns";
import {
  composeLabels,
  displayModeLabels,
  gameTypeLabels,
  joinLabels,
  periodLabels,
  periodTitleHead,
  shotChartGameFilterLabels,
  situationalFilterLabels,
  SEASON_TOTAL_ONLY_LABELS,
} from "../lib/conditionLabels";
import { splitClassificationSeason } from "../lib/classificationFilter";
import { registrationLabel } from "../lib/registrationLabel";
import { loadSeasonRegistrations } from "../lib/registrationScope";
import type { SeasonRegistrationEntry } from "../../shared/registration";
import { CompareCategoryBar } from "../components/CompareCategoryBar";
import { ComparisonTable, type ComparisonRow } from "../components/ComparisonTable";
import { HeightWeightNote } from "../components/HeightWeightNote";
import { AGE_BASE_NOTE, ageForSeason } from "../lib/age";
import { heightText, positionText, weightText } from "../lib/profileMark";
import { recordOfLogs, type CompareColumnData } from "../lib/compareShared";
import { playerCompareDefs, playerCompareTabs, tabIgnoresFilters, usePlayerCompareExtra, isBoxTab, type PlayerCompareTabKey } from "../lib/playerCompareExtra";
import { statDescription } from "../lib/statDescriptions";
import { PlayerSeasonScoringChart } from "../components/PlayerScoringShareCharts";
import { PlayerOpponentSplit } from "../components/PlayerOpponentSplit";
import { PlayerPlayedSplit } from "../components/PlayerPlayedSplit";
import { PlayerQuarterTab } from "../components/PlayerQuarterTab";
import { PlayerForeignTab } from "../components/PlayerForeignTab";
import { gamesPlayedRatioPercent, formatGamesPlayedRatio } from "../lib/gamesPlayedRatio";
import { formatPlayerRecord, formatPlayerWinPct, playerRecordOfLogs, playerWinPct, type PlayerRecord } from "../lib/playerQuarterSplit";
import type { PlayerOpponentCategory } from "../lib/playerOpponentSplit";
import {
  attemptsFirst,
  computeTopRecordEntries,
  sortTiedGames,
  TOP_RECORD_WORST_BAD_N,
  type TopRecordEntry,
} from "../lib/topRecords";
import { RecordValue } from "../components/RecordValue";
import { PLAYER_PCT_MIN_MADE, PLAYER_PCT_FRACTIONS, playerPctFilters } from "../../shared/playerGameRecords";
import { SortMark } from "../components/SortMark";
import { SortTh } from "../components/SortTh";
import { sortRowsBy, useTableSort } from "../lib/useTableSort";

/**
 * 「試合ログ」タブの1行。ボックススコアが取れた試合（box）と、個人スタッツが無い試合
 * （missing。DNPとして0記録されている場合・box score行自体が存在しない場合の両方を含む）を
 * 区別する。missing行は日付・対戦相手・チームの勝敗のみを表示し、スタッツ列は全て「-」にする
 * （所属チームの全試合を対象にする、DESIGN.md参照）
 */
type GameLogTableRow =
  | { kind: "box"; box: PlayerGameBoxscoreRow }
  | {
      kind: "missing";
      scheduleKey: string;
      date: string;
      opponentTeamId: string;
      opponentTeamName: string;
      isHome: boolean;
      win: boolean;
      gameType: GameType;
      teamId?: string;
    };

function gameLogRowInfo(r: GameLogTableRow) {
  return r.kind === "box"
    ? {
        scheduleKey: r.box.gameLog.scheduleKey,
        date: r.box.gameLog.date,
        opponentTeamId: r.box.gameLog.opponentTeamId,
        opponentTeamName: r.box.gameLog.opponentTeamName,
        isHome: r.box.gameLog.isHome,
        win: r.box.gameLog.win,
        gameType: r.box.gameLog.gameType,
      }
    : r;
}

/** 試合詳細ページのボックススコア列定義（BoxscoreColumn）を、試合ログテーブル用のColumnに変換する */
function toGameLogColumns(tabKey: BoxscoreTabKey, foulSplit: boolean): Column<GameLogTableRow>[] {
  const fixed: Column<GameLogTableRow>[] = [
    { key: "date", label: "日付", sortValue: (r) => gameLogRowInfo(r).date, align: "left" },
    {
      key: "opponent",
      label: "対戦相手",
      sortValue: (r) => teamNameSortValue(gameLogRowInfo(r).opponentTeamId, gameLogRowInfo(r).opponentTeamName),
      align: "left",
      render: (r) => {
        const info = gameLogRowInfo(r);
        return (
          <>
            {info.isHome ? "vs" : "@"} <ResponsiveTeamName teamId={info.opponentTeamId} name={info.opponentTeamName} chip />
            {info.gameType === "playoff" && <span className="playoff-badge">PO</span>}
          </>
        );
      },
    },
    {
      key: "result",
      label: "結果",
      sortValue: (r) => (gameLogRowInfo(r).win ? 1 : 0),
      render: (r) => {
        const win = gameLogRowInfo(r).win;
        return <span className={`result-badge ${win ? "win" : "loss"}`}>{win ? "W" : "L"}</span>;
      },
    },
  ];
  // AST%（NBA式）はチームの行だけの列なので、選手の試合ログには出さない（選手のAST%は未対応。DESIGN.md 139章）
  const statColumns: Column<GameLogTableRow>[] = gameLogBoxColumnsFor(tabKey, foulSplit)
    .filter((col) => col.key !== "astpct")
    .map((col: BoxscoreColumn) => ({
    key: col.key,
    label: col.label,
    group: groupOfColumn(col),
    sortValue: (r) => (r.kind === "box" ? (col.value?.(r.box.counts, r.box.ctx) ?? col.format(r.box.counts, r.box.ctx)) : -Infinity),
    format: (r) => (r.kind === "box" ? col.format(r.box.counts, r.box.ctx) : "-"),
  }));
  return [...fixed, ...statColumns];
}

/** 保存の窓で選べる表の種類（DESIGN.md 545章）。split は、横に長いとき複数枚に分けてよい種類（Traditional・Advanced は1枚に収める） */
interface SaveTypeDef {
  key: string;
  label: string;
  split: boolean;
}
const BOX4_SAVE_TYPES: SaveTypeDef[] = [
  { key: "traditional", label: CATEGORY_LABELS.traditional, split: false },
  { key: "advanced", label: CATEGORY_LABELS.advanced, split: false },
  { key: "misc", label: CATEGORY_LABELS.misc, split: true },
  { key: "scoring", label: CATEGORY_LABELS.scoring, split: true },
];
const SEASON_SAVE_TYPES: SaveTypeDef[] = [
  ...BOX4_SAVE_TYPES,
  { key: "shooting", label: CATEGORY_LABELS.shooting, split: true },
  { key: "onoff", label: ONOFF_TAB_LABEL, split: true },
  { key: "tts", label: PLAYER_TTS_TAB_LABEL, split: true },
];
const OPPONENT_SAVE_TYPES: SaveTypeDef[] = [
  ...BOX4_SAVE_TYPES,
  { key: "shooting", label: CATEGORY_LABELS.shooting, split: true },
  { key: "scoringComposition", label: CATEGORY_LABELS.scoringComposition, split: true },
];

type DetailTab = "stats" | "quarter" | "playedSplit" | "foreign" | "gamelog" | "opponentSplit" | "career" | "highs" | "compare";

const TAB_LABELS: Record<DetailTab, string> = {
  stats: "スタッツ",
  quarter: "Q別",
  playedSplit: "出場有無",
  foreign: "On-Court Foreign",
  gamelog: "試合ログ",
  opponentSplit: "対戦相手別",
  career: "通算成績",
  highs: "キャリアハイ",
  compare: "比較",
};

// 「通算成績」「キャリアハイ」のカテゴリ選択。合算／B1・B.PREMIER／B2・B.ONE（506-8章・507章）。
// 初めは見ているリーグだけ。B.NEXT は未実装のためスコープ外
type CareerCategory = Category | "both";
const CAREER_CATEGORY_OPTIONS: CareerCategory[] = ["both", "premier", "one"];
const CAREER_CATEGORY_LABELS: Record<CareerCategory, string> = {
  both: "合算",
  premier: LEAGUE_SPAN_LABELS.premier,
  one: LEAGUE_SPAN_LABELS.one,
};

/**
 * 通算成績・キャリアハイの条件に出すリーグ名。含まれるシーズンで名前を変える（2025-26 以前だけなら「B1」「B2」、両方含むなら「B1・B.PREMIER」）。
 * 選択肢のリーグ名（CAREER_CATEGORY_LABELS）は変えない
 */
function careerCategoryLabel(category: CareerCategory, premierSeasons: readonly string[], oneSeasons: readonly string[]): string {
  const premierName = leagueNameForSeasons("premier", premierSeasons);
  const oneName = leagueNameForSeasons("one", oneSeasons);
  if (category === "one") return oneName;
  if (category === "premier") return premierName;
  return `合算（${premierName}＋${oneName}）`;
}

interface PlayerStatDef {
  key: string;
  label: string;
  value: (p: PlayerSummary) => number;
  format: (p: PlayerSummary) => string;
  /** falseならTOVのように値が小さいほど良い項目。パーセンタイル換算・順位算出の向きに使う */
  higherIsBetter: boolean;
}

/** (FGM-3PM)/(FGA-3PA)。ShootingStatsに2P%が無いため内訳から算出する */
function pt2Pct(p: PlayerSummary): number {
  return safeDiv(p.totals.fgm - p.totals.tpm, p.totals.fga - p.totals.tpa);
}

// ヘッダーのスタッツタイル用。レーダーチャートはこのうち一部（後述RADAR_STAT_KEYS）を流用する
const TILE_STAT_DEFS: PlayerStatDef[] = [
  {
    key: "min",
    label: "MIN",
    value: (p) => p.perGame.min,
    format: (p) => formatMinutesFromSeconds(Math.round(p.perGame.min * 60)),
    higherIsBetter: true,
  },
  { key: "pts", label: "PTS", value: (p) => p.perGame.pts, format: (p) => formatDecimal(p.perGame.pts), higherIsBetter: true },
  { key: "reb", label: "TR", value: (p) => p.perGame.reb, format: (p) => formatDecimal(p.perGame.reb), higherIsBetter: true },
  { key: "ast", label: "AST", value: (p) => p.perGame.ast, format: (p) => formatDecimal(p.perGame.ast), higherIsBetter: true },
  { key: "stl", label: "STL", value: (p) => p.perGame.stl, format: (p) => formatDecimal(p.perGame.stl), higherIsBetter: true },
  { key: "blk", label: "BLK", value: (p) => p.perGame.blk, format: (p) => formatDecimal(p.perGame.blk), higherIsBetter: true },
  { key: "tov", label: "TOV", value: (p) => p.perGame.tov, format: (p) => formatDecimal(p.perGame.tov), higherIsBetter: false },
  {
    key: "plusMinus",
    label: "+/-",
    value: (p) => p.perGame.plusMinus,
    format: (p) => formatSigned(p.perGame.plusMinus),
    higherIsBetter: true,
  },
  { key: "fgPct", label: "FG%", value: (p) => p.shooting.fgPct, format: (p) => formatPct(p.shooting.fgPct), higherIsBetter: true },
  { key: "tpPct", label: "3P%", value: (p) => p.shooting.tpPct, format: (p) => formatPct(p.shooting.tpPct), higherIsBetter: true },
  { key: "pt2Pct", label: "2P%", value: (p) => pt2Pct(p), format: (p) => formatPct(pt2Pct(p)), higherIsBetter: true },
  { key: "ftPct", label: "FT%", value: (p) => p.shooting.ftPct, format: (p) => formatPct(p.shooting.ftPct), higherIsBetter: true },
  { key: "efgPct", label: "eFG%", value: (p) => p.shooting.efgPct, format: (p) => formatPct(p.shooting.efgPct), higherIsBetter: true },
  { key: "tsPct", label: "TS%", value: (p) => p.shooting.tsPct, format: (p) => formatPct(p.shooting.tsPct), higherIsBetter: true },
  { key: "eff", label: "EFF", value: (p) => p.advanced.eff, format: (p) => formatDecimal(p.advanced.eff), higherIsBetter: true },
  { key: "per", label: "PER", value: (p) => p.advanced.per, format: (p) => formatDecimal(p.advanced.per), higherIsBetter: true },
  {
    key: "doubleDoubles",
    label: "DD2",
    value: (p) => p.totals.doubleDoubles,
    format: (p) => String(p.totals.doubleDoubles),
    higherIsBetter: true,
  },
  {
    key: "tripleDoubles",
    label: "TD3",
    value: (p) => p.totals.tripleDoubles,
    format: (p) => String(p.totals.tripleDoubles),
    higherIsBetter: true,
  },
];

// レーダーチャート用の12項目（MIN/PTS/REB/AST/STL/BLK/TOV/3P%/2P%/FT%/EFF/eFG%）。TILE_STAT_DEFSの
// 定義済みaccessorをそのまま流用し、二重定義を避ける
const RADAR_STAT_KEYS = ["min", "pts", "reb", "ast", "stl", "blk", "tov", "tpPct", "pt2Pct", "ftPct", "eff", "efgPct"];
const RADAR_STAT_DEFS = TILE_STAT_DEFS.filter((d) => RADAR_STAT_KEYS.includes(d.key));

// 「アシストの関係性」（Batch 3）の上位表示件数。それ以下は「全パターン表示」ボタンで展開する
const MAX_ASSIST_RELATIONSHIP_ROWS = 5;

// 「誰からのアシストで得点が多いか」テーブルで、アシスト無しの得点を他の選手と同じ行形式で
// 統合表示するためのassisterId用センチネル値
const UNASSISTED_SENTINEL = "__unassisted__";

// 「誰へのアシストが多いか」の各行: count はアシストの数（1回のアシストを1回。FT が2本入っても1回。
// src/lib/assistDistribution.ts）。割合はこの選手の同じ条件のアシスト合計（相手不明を含む）に占める割合。
// 2P・3P・FT 成功数と得点は、アシストされた得点の集計（buildAssistPairs）のまま
interface GivenAssistRow extends AssistPair {
  /** この選手のアシスト合計に対する割合。分母が0なら null */
  sharePct: number | null;
}

// 「誰からのアシストで得点が多いか」の各行に追加する割合(%): 回数・得点それぞれについて、
// 受け手（この選手自身）の全アシスト被数・全アシスト経由得点に対する割合。
// 「アシストなし」行（UNASSISTED_SENTINEL）はアシスト経由の値ではないためnull（表示は「-」）
interface ReceivedAssistRow extends AssistPair {
  countSharePct: number | null;
  pointsSharePct: number | null;
}

// 「オンコート/オフコート比較」（Batch 4）: ポゼッションあたり得点(×100)としてORtg/DRtgを算出する
function onOffOffRtg(b: OnOffBucket): number {
  return safeDiv(b.ownPts, b.ownPoss) * 100;
}
function onOffDefRtg(b: OnOffBucket): number {
  return safeDiv(b.oppPts, b.oppPoss) * 100;
}

interface RankResult {
  rank: number;
  total: number;
}

/** リーグ全選手中でのplayerの順位を返す（1位=最良）。higherIsBetterがfalseの項目は昇順で評価する */
function rankAmong(player: PlayerSummary, allPlayers: PlayerSummary[], def: PlayerStatDef): RankResult {
  const total = allPlayers.length;
  const sorted = [...allPlayers].sort((a, b) => (def.higherIsBetter ? def.value(b) - def.value(a) : def.value(a) - def.value(b)));
  const rank = sorted.findIndex((p) => p.playerId === player.playerId) + 1;
  return { rank, total };
}

function formatRank({ rank, total }: RankResult): string {
  return `${rank}位/${total}人`;
}

interface TileRankResult extends RankResult {
  /** false: 選手本人がランキングページと同じ掲載基準（85%出場率等）を満たしていない。
   * その場合rank/totalは「基準を満たす選手たちの中にplayerの値を仮に含めた場合の順位」を表す */
  isEligible: boolean;
}

// TILE_STAT_DEFSのkeyとplayerRankingEligibility.tsのEXTRA_ELIGIBILITY_RULESのkeyが異なる
// 唯一の項目（2P%）だけ変換する。他はfgPct/tpPct/ftPct等そのまま一致する
const TILE_KEY_TO_ELIGIBILITY_KEY: Record<string, string> = { pt2Pct: "twoPct" };

/**
 * ランキングページ（RankingsPage）と同じ掲載基準（所属チーム試合数の85%以上出場、および
 * 3P%・FT%・FG%・2P%については追加の試投/成功数基準）を満たす選手の中でのplayerの順位を返す。
 * playerが基準を満たしていない場合は「除外」ではなく、基準を満たす選手たちの中にplayerの値を
 * 仮に含めた場合の順位を返し、isEligible=falseで示す（呼び出し側は「◯位相当」表示に使う）
 */
function rankAmongEligible(
  player: PlayerSummary,
  allPlayers: PlayerSummary[],
  teams: Pick<TeamSummary, "teamId" | "gamesPlayed">[],
  def: PlayerStatDef,
): TileRankResult {
  const ruleKey = TILE_KEY_TO_ELIGIBILITY_KEY[def.key] ?? def.key;
  const extraThreshold = EXTRA_ELIGIBILITY_RULES[ruleKey]?.defaultValue ?? 0;
  const eligiblePlayers = filterEligiblePlayers(allPlayers, teams, MIN_GAMES_PLAYED_RATIO_FOR_RANKING, ruleKey, extraThreshold);
  const isEligible = eligiblePlayers.some((p) => p.playerId === player.playerId);
  const pool = isEligible ? eligiblePlayers : [...eligiblePlayers, player];
  return { ...rankAmong(player, pool, def), isEligible };
}

function formatTileRank({ rank, total, isEligible }: TileRankResult): string {
  return isEligible ? `${rank}位/${total}人` : `${rank}位相当/${total}人`;
}

interface RadarDataPoint {
  key: string;
  label: string;
  percentile: number;
  rank: number;
  total: number;
  actualValue: string;
}

/** リーグ全選手中でのplayerの各項目の順位を0〜100のパーセンタイルに変換する（TeamDetailPageの
 * buildRadarData()と同じ考え方を選手向けに転用したもの。TOV等は向きを反転） */
function buildPlayerRadarData(player: PlayerSummary, allPlayers: PlayerSummary[]): RadarDataPoint[] {
  const total = allPlayers.length;
  return RADAR_STAT_DEFS.map((def) => {
    const { rank } = rankAmong(player, allPlayers, def);
    const percentile = total > 1 ? (100 * (total - rank)) / (total - 1) : 50;
    return { key: def.key, label: def.label, percentile, rank, total, actualValue: def.format(player) };
  });
}


interface CareerSeasonLogs {
  season: string;
  logs: PlayerGameLog[];
  /** 通算成績・キャリアハイの「B1+B2 合算」で、どちらのリーグの季か（試合へのリンクに使う） */
  league?: League;
}

/**
 * 1シーズン分の「試合ログから動的に導出した所属チーム」情報。ownTeamByScheduleKeyは
 * resolveOwnTeam()の結果をscheduleKeyごとにキャッシュしたもの（シーズン内移籍で複数チームに
 * 分かれうる）、teamTotalsByTeamIdは%-share/USG%の分母となるチーム総計をチームごとに持つ
 * （移籍前後どちらのチームの試合かで正しい分母を出し分けるため、シーズン単位ではなくチーム単位で持つ）
 */
interface CareerSeasonTeamInfo {
  ownTeamByScheduleKey: Map<string, GameTeamInfo>;
  /** 出場しなかった試合の行も含めた、試合ごとの所属チーム（表示するチームの選択で試合ログを絞るのに使う） */
  ownTeamAllByScheduleKey: Map<string, GameTeamInfo>;
  teamTotalsByTeamId: Map<string, TeamSeasonRawTotals>;
  /** チーム総計の元になった試合ログ。絞り込み（シチュエーション別・レギュラー/プレーオフ）後の
   * 試合だけに分母を揃える再集計に使う（sumTeamTotalsForLogs） */
  teamLogsByTeamId: Map<string, TeamGameLog[]>;
}

/** 「通算成績」タブ: 全シーズン合算の単一の合計値（平均ではない） */
interface CareerCountTotals {
  gamesPlayed: number;
  minSeconds: number;
  pts: number;
  fgm: number;
  tpm: number;
  twoPm: number;
  ftm: number;
  ast: number;
  reb: number;
  blk: number;
  stl: number;
  dd: number;
  td: number;
  /** 二桁得点試合（PTS10） */
  p10: number;
  oreb: number;
  dreb: number;
  pf: number;
  foulsDrawn: number;
  pt2in: number;
  ptfb: number;
  pt2nd: number;
  ptsOffTov: number;
  dunks: number;
  basketCounts: number;
  unsportsmanlikeFouls: number;
  technicalFouls: number;
  /** 新しい区分の件数（2026-27〜。2025-26以前は0） */
  technicalFoulsCat1: number;
  technicalFoulsCat2: number;
  flagrantFouls: number;
  disruptiveFouls: number;
}

type CareerHighGame = PlayerGameLog & { season: string; league?: League };

interface CareerHighDef {
  key: string;
  label: string;
  value: (g: CareerHighGame) => number;
  format?: (v: number) => string;
  /**
   * %系の指標（FG%等）やAST/TOVのような比率は、試投数の少ない1試合でたまたま0%や
   * 極端な値になりやすく「ワースト記録」として意味を持ちにくいため、キャリアワースト
   * 一覧からは除外する（DESIGN.md参照。ユーザー確認済み）。デフォルトはtrue
   */
  worstEligible?: boolean;
  /** 対象の試合。成功率は最低成功数を満たす試合だけ（shared/playerGameRecords.ts。2026-10-18に試投数から成功数に変更） */
  filter?: (g: CareerHighGame) => boolean;
  /** 成功率の項目: 成功数と試投数（「100.0%（6/6）」と添え、同じ率の中は試投数の多い試合を上にする） */
  fraction?: (g: CareerHighGame) => readonly [number, number];
  /**
   * キャリアハイのトップ10展開（Batch 3、2026-09-16）の対象にするか。デフォルトはtrue。
   * 現在この値をfalseにしている項目は無い（%系の低試投数対策は別途検討する前提で撤回した。
   * shared/teamRecords.tsのTeamRecordValueDef.topNEligibleと同じ経緯）
   */
  topNEligible?: boolean;
  /**
   * 「少ない方が良い」項目（TOV・F・UFOUL・TF）はtrue。キャリアハイ（最高記録）は最小値、
   * キャリアワーストは最大値になる（デフォルトはfalse＝最大値がハイ・最小値がワースト）。
   * shared/teamRecords.tsのTeamRecordValueDef.lowerIsBetterと同じ考え方（2026-09-16追加）
   */
  lowerIsBetter?: boolean;
  /** ファウルの項目: "merged"＝UFOUL・TF（新旧の合計）、"split"＝TF（TF1＋TF2）と新しい区分（TF1・TF2・FLAG・DISR）。どちらを出すかは通算のシーズンで決める */
  foulGroup?: "merged" | "split";
}

function effTotalsOfGame(g: PlayerGameLog) {
  return {
    pts: g.pts,
    ast: g.ast,
    blk: g.blk,
    stl: g.stl,
    reb: g.reb,
    tov: g.tov,
    pf: g.pf,
    fgm: g.fgm,
    fga: g.fga,
    ftm: g.ftm,
    fta: g.fta,
    foulsDrawn: g.foulsDrawn,
    blockedAgainst: g.blockedAgainst,
    technicalFouls: g.technicalFouls,
  };
}

/** 成功率の項目の最低成功数の条件（リーグ全体の記録・ランキングと同じ基準。2026-10-18に、キャリアハイ用の低めの試投数基準をやめて統一） */
const PCT_MIN_ATTEMPTS_FILTERS = playerPctFilters(PLAYER_PCT_MIN_MADE);

const CAREER_HIGH_STATS_BASE: CareerHighDef[] = [
  {
    key: "min",
    label: "MIN",
    value: (g) => g.min,
    format: (v) => formatMinutesFromSeconds(Math.round(v * 60)),
    worstEligible: false,
  },
  { key: "pts", label: "PTS", value: (g) => g.pts },
  { key: "fgm", label: "FGM", value: (g) => g.fgm },
  { key: "fga", label: "FGA", value: (g) => g.fga },
  { key: "fgPct", label: "FG%", value: (g) => safeDiv(g.fgm, g.fga), format: formatPct, worstEligible: false },
  { key: "2pm", label: "2PM", value: (g) => g.fgm - g.tpm },
  { key: "2pa", label: "2PA", value: (g) => g.fga - g.tpa },
  {
    key: "2pPct",
    label: "2P%",
    value: (g) => safeDiv(g.fgm - g.tpm, g.fga - g.tpa),
    format: formatPct,
    worstEligible: false,
  },
  { key: "tpm", label: "3PM", value: (g) => g.tpm },
  { key: "tpa", label: "3PA", value: (g) => g.tpa },
  { key: "tpPct", label: "3P%", value: (g) => safeDiv(g.tpm, g.tpa), format: formatPct, worstEligible: false },
  { key: "ftm", label: "FTM", value: (g) => g.ftm },
  { key: "fta", label: "FTA", value: (g) => g.fta },
  { key: "ftPct", label: "FT%", value: (g) => safeDiv(g.ftm, g.fta), format: formatPct, worstEligible: false },
  {
    key: "efgPct",
    label: "eFG%",
    value: (g) => efgPct(g.fgm, g.tpm, g.fga),
    format: formatPct,
    worstEligible: false,
  },
  {
    key: "tsPct",
    label: "TS%",
    value: (g) => tsPct(g.pts, g.fga, g.fta),
    format: formatPct,
    worstEligible: false,
  },
  { key: "oreb", label: "OR", value: (g) => g.oreb },
  { key: "dreb", label: "DR", value: (g) => g.dreb },
  { key: "reb", label: "TR", value: (g) => g.reb },
  { key: "ast", label: "AST", value: (g) => g.ast },
  { key: "tov", label: "TOV", value: (g) => g.tov, lowerIsBetter: true },
  {
    key: "astTov",
    label: "AST/TOV",
    value: (g) => astToTovRatio(g.ast, g.tov),
    format: (v) => v.toFixed(2),
    worstEligible: false,
  },
  { key: "stl", label: "STL", value: (g) => g.stl },
  { key: "blk", label: "BLK", value: (g) => g.blk },
  { key: "stocks", label: "STOCKS", value: (g) => g.stl + g.blk },
  { key: "blockedAgainst", label: "BSR", value: (g) => g.blockedAgainst },
  { key: "pf", label: "F", value: (g) => g.pf, lowerIsBetter: true },
  { key: "foulsDrawn", label: "FD", value: (g) => g.foulsDrawn },
  {
    key: "eff",
    label: "EFF",
    value: (g) => eff(Number(g.season.split("-")[0]), effTotalsOfGame(g), 1),
    format: (v) => v.toFixed(0),
  },
  { key: "plusMinus", label: "+/-", value: (g) => g.plusMinus, format: (v) => formatSigned(v, 0) },
  { key: "pt2in", label: "PITP", value: (g) => g.pt2in },
  { key: "ptfb", label: "FBPS", value: (g) => g.ptfb },
  { key: "pt2nd", label: "2ND PTS", value: (g) => g.pt2nd },
  { key: "ptsOffTov", label: "PTSOFFTO", value: (g) => g.ptsOffTov },
  { key: "dunks", label: "DUNK", value: (g) => g.dunks },
  { key: "basketCounts", label: "AND1", value: (g) => g.basketCounts },
  // ファウルは、通算のシーズンがすべて2026-27以降ならTF・TF1・TF2・FLAG・DISR（foulGroup: "split"）、そうでなければUFOUL・TF（"merged"）。DESIGN.md 16-8章・604章
  { key: "technicalFouls", label: "TF", value: (g) => g.technicalFouls, lowerIsBetter: true, foulGroup: "split" },
  { key: "technicalFoulsCat1", label: "TF1", value: (g) => g.technicalFoulsCat1 ?? 0, lowerIsBetter: true, foulGroup: "split" },
  { key: "technicalFoulsCat2", label: "TF2", value: (g) => g.technicalFoulsCat2 ?? 0, lowerIsBetter: true, foulGroup: "split" },
  { key: "flagrantFouls", label: "FLAG", value: (g) => g.flagrantFouls ?? 0, lowerIsBetter: true, foulGroup: "split" },
  { key: "disruptiveFouls", label: "DISR", value: (g) => g.disruptiveFouls ?? 0, lowerIsBetter: true, foulGroup: "split" },
  { key: "unsportsmanlikeFouls", label: "UFOUL", value: (g) => g.unsportsmanlikeFouls, lowerIsBetter: true, foulGroup: "merged" },
  { key: "technicalFouls", label: "TF", value: (g) => g.technicalFouls, lowerIsBetter: true, foulGroup: "merged" },
];

const CAREER_HIGH_STATS: CareerHighDef[] = CAREER_HIGH_STATS_BASE.map((d) => ({
  ...d,
  filter: PCT_MIN_ATTEMPTS_FILTERS.get(d.key),
  fraction: PLAYER_PCT_FRACTIONS.get(d.key),
}));

interface CompareSlotState {
  season: string;
  filter: SituationalFilter;
}

function defaultCompareSlots(season: string): [CompareSlotState, CompareSlotState] {
  return [
    { season, filter: { range: { kind: "all" } } },
    { season: "", filter: { range: { kind: "all" } } },
  ];
}

/**
 * シチュエーション別フィルタの選択内容を、比較表の列見出しに出す短い日本語ラベルに変換する。
 * 前半戦/後半戦は内部的には「期間指定」（dateRange）として保持されている（situational.ts参照）ため、
 * 境界日と一致するかどうかで判定し直す（SituationalFilterPickerのactive判定と同じロジック）。
 * 2026-08-29、複数選択（AND条件）対応に伴い、range＋AND条件の各軸で同時に選択されている全ての
 * 部分を「・」区切りで列挙する形に変更した（1つも選択が無ければ「シーズン全体」）
 */
function describeSituationalFilter(season: string | null, filter: SituationalFilter, gameType: SeasonGameTypeFilter, biweekPeriods?: readonly BiweekPeriod[]): string {
  return joinLabels(situationalFilterLabels(filter, { season, gameType, includePlayoffs: true, biweekPeriods }));
}

/**
 * 「シチュエーション別成績」の1グループ（会場・地区・曜日・時期・月別・対戦相手の強さ、等）。
 * 将来項目7（外国籍選手同時出場人数別）・項目8（連戦GAME1/GAME2）を追加する際は、この配列に
 * グループを1つ足すだけでよい構造にしている（DESIGN.md参照）
 */
interface SituationalStatsRowDef {
  key: string;
  label: string;
  predicate: (g: PlayerGameLog) => boolean;
}
interface SituationalStatsGroupDef {
  key: string;
  label: string;
  rows: SituationalStatsRowDef[];
}
interface SituationalStatsRow {
  key: string;
  label: string;
  /** シーズン内移籍対応: 試合ログから動的に導出した所属チーム（略称）。1チームのみなら
   * そのチーム名、複数チームにまたがる場合は「複数チーム」（buildTeamSplitRows参照） */
  teamLabel: string;
  /** teamLabelのリンク先（チーム詳細ページ）用。「複数チーム」合計行・未解決行はnull */
  teamId: string | null;
  ctx: SeasonBoxscoreCtx;
  isCombined: boolean;
  /** シューティングタブ用: この行に属する試合ログ（scheduleKey列挙のみに使う） */
  logs: PlayerGameLog[];
  /** この行に属する試合の、対戦相手の「その試合時点までの」勝率の単純平均（相手の強さの目安）。
   * buildRecordsBeforeGame()の結果が無い、または算出対象の試合が0件ならundefined */
  oppWinPctAvg: number | undefined;
  /** 本人が出場した試合のチームの勝敗（区間を選んでいるときは、Gと同じ試合） */
  record: PlayerRecord;
  /** シューティングタブ選択時のみ、この行に属する試合のショットから組み立てる */
  breakdown?: ShotTypeBreakdown;
}
interface SituationalStatsGroup {
  key: string;
  label: string;
  rows: SituationalStatsRow[];
}

function formatBirthDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return `${y}年${m}月${d}日`;
}


const SHOOTING_TAB_TOOLTIP =
  "Yahoo!スポーツplay-by-play由来のシュートタイプ別成功/試投（2023-24シーズン以降のみ）。「キャッチアンドシュート」に相当する独立分類はデータ上存在せず、無印の「Jump Shot」に一括りになっている点に注意";

/** 所属チームの情報が読めなかったシーズンの「対戦相手別」用（分母は空） */
const EMPTY_OWN_TEAMS = new Map<string, GameTeamInfo>();
const EMPTY_TEAM_LOGS = new Map<string, TeamGameLog[]>();

export function PlayerDetailPage({ season }: { season: string }) {
  const league = useLeague();
  const isRookie = useIsRookie();
  const isYouth = useIsYouth();
  const { playerId } = useParams<{ playerId: string }>();
  const {
    data: players,
    loading: playersLoading,
    error: playersError,
  } = useJsonData(() => fetchPlayers(season, league), [season, league]);
  const { data: gameLogs, loading: logsLoading } = useJsonData(
    () => (playerId ? fetchPlayerGameLogs(season, playerId, league) : Promise.resolve([])),
    [season, playerId, league],
    { discardStale: true },
  );
  const { data: currentTeamColors } = useJsonData(() => fetchTeamColors(), []);
  // そのシーズンのチームカラー（シーズンで変わる色を重ねる。行ごとにシーズンが違う表は teamColorOf で行のシーズンを渡す）
  const teamColors = teamColorsForSeason(currentTeamColors, season);
  // レーダーチャートのランキング母集団の足切り（所属チーム試合数の85%以上出場）に使う
  const { data: teams } = useJsonData(() => fetchTeams(season, league), [season, league]);
  const { data: allSeasons } = useJsonData(() => fetchSeasons(), []);
  // このリーグ・シーズンに出場が無い選手は、もう一方のリーグに出場があればそこへのリンクを出す
  const otherLeague: League = league === "one" ? "premier" : "one";
  const notInThisLeague = !!players && !players.some((p) => p.playerId === playerId);
  const { data: otherLeaguePlayers } = useJsonData(
    () => (notInThisLeague ? fetchPlayers(season, otherLeague).catch(() => []) : Promise.resolve([])),
    [notInThisLeague, season, otherLeague],
  );
  const playerInOtherLeague = !!otherLeaguePlayers?.some((p) => p.playerId === playerId);
  // ヘッダーのリーグのシーズン（B.ONE は旧B2 の季を含む ONE_DATA_SEASONS。seasons.json は B.PREMIER の一覧。スポーツナビの記録は B.PREMIER だけ）
  const seasons = useMemo(() => (allSeasons ? leagueSeasonList(league, allSeasons) : allSeasons), [allSeasons, league]);
  const { data: playerHistory } = useJsonData(() => fetchPlayerHistory(), []);
  // 個人賞・優勝は選手の経歴なので、見ているリーグによらず両リーグのものを出す（B.ONE 側は旧B2 の MVP・B2 の優勝。DESIGN.md 506-14章）
  const { data: playerAwards } = useJsonData(() => fetchPlayerAwards("premier"), []);
  const { data: onePlayerAwards } = useJsonData(() => fetchPlayerAwards("one").catch(() => null), []);
  const { data: onePlayerCareers } = useJsonData(() => fetchPlayerCareers("one").catch(() => null), []);
  // 優勝回数: レギュラーシーズン終了時に優勝チームに所属していたシーズン（data/player-careers.json。DESIGN.md 147章）
  const { data: playerCareers, error: playerCareersError } = useJsonData(() => fetchPlayerCareers("premier"), []);
  // B.PREMIER で在籍（登録）していたことが分かっているシーズン。通算成績などで全シーズンの試合ログを順に問い合わせると、在籍していないシーズンが 404 になるため、
  // 在籍が分かっているシーズンだけを読む。履歴が読み込めない・この選手の履歴が無いときは null（従来どおり全シーズンを試す）。
  // careersSettled＝履歴の読み込みが終わった（成功か失敗）。終わるまでは全シーズンの取得を始めない
  const careersSettled = playerCareers !== null || playerCareersError !== null;
  const premierEnrolledSeasons = useMemo(() => {
    if (!playerCareers || !playerId) return null;
    const set = new Set<string>();
    for (const [s, byPlayer] of Object.entries(playerCareers.seasons)) if (byPlayer?.[playerId]) set.add(s);
    return set.size > 0 ? set : null;
  }, [playerCareers, playerId]);
  const { data: divisionHistory } = useJsonData(() => fetchDivisionHistory(), []);
  const { coverage } = useSeasonCoverage(season);
  const shotChartSupported = league === "premier" && isShotChartSupported(coverage);
  const { supported: premierYahooSeasonSupported } = useYahooPbpCoverage(season);
  const yahooSeasonSupported = league === "premier" && premierYahooSeasonSupported;

  // ブラウザバック等で本コンポーネントが一度アンマウント・再マウントされても、直前の
  // フィルタ条件を復元するためのキャッシュキー（src/lib/pageStateCache.ts参照）。
  // playerId単位でキャッシュするため、season切り替えでは維持されたまま
  // （既存の[season]依存effectがリセットする一部項目を除く）、別の選手ページに遷移すれば
  // 既存の[playerId]依存effectが従来通り既定値にリセットする
  const pk = (field: string) => `player:${playerId}:${field}`;

  const [gameTypeFilter, setGameTypeFilter] = usePageState<SeasonGameTypeFilter>(pk("gameTypeFilter"), "regular");
  // 「シーズン別成績」の平均/合計切り替え（従来は「平均」固定だったが、選べるようにする要望）
  const [seasonDisplayMode, setSeasonDisplayMode] = usePageState<SeasonDisplayMode>(pk("seasonDisplayMode"), "perGame");
  // 「シーズン別成績」のQ別/前後半トグル。「試合」選択時は追加取得不要（既存のPlayerGameLog
  // 永続集計をそのまま使う）だが、Q別/前後半選択時のみ、必要な試合の生データ（PlayByPlays込み）を
  // 遅延取得する（periodRawGamesキャッシュは「シチュエーション別成績」のQ別トグルとも共有する。
  // scheduleKeyはサイト全体で一意のため、シーズンをまたいだキャッシュ共有でも衝突しない）
  const [seasonBreakdownPeriod, setSeasonBreakdownPeriod] = usePageState<PeriodRangeValue>(
    pk("seasonBreakdownPeriod"),
    "all",
  );
  const periodRawGamesRequestedRef = useRef<Set<string>>(new Set());
  // 保存の窓（9つの内容）の保存の枠と、保存の間に切り替えた画面を元に戻すための記録
  const headerSaveRef = useRef<HTMLDivElement>(null);
  const seasonSaveRef = useRef<HTMLDivElement>(null);
  const situationalSaveRef = useRef<HTMLDivElement>(null);
  const assistSaveRef = useRef<HTMLDivElement>(null);
  const onOffSaveRef = useRef<HTMLDivElement>(null);
  const quarterSaveRef = useRef<HTMLDivElement>(null);
  const highsSaveRef = useRef<HTMLDivElement>(null);
  const gameLogSaveRef = useRef<HTMLDivElement>(null);
  const opponentSaveRef = useRef<HTMLDivElement>(null);
  const careerSaveRef = useRef<HTMLDivElement>(null);
  const saveOriginalRef = useRef<{
    tab: DetailTab;
    scrollY: number;
    season: SeasonBoxTabKey | "shooting" | "scoringComposition" | "onoff" | "tts";
    quarter: SeasonBoxTabKey;
    opponent: PlayerOpponentCategory;
    gameBox: BoxscoreTabKey;
  } | null>(null);
  // 保存の窓で選んだ表の種類（内容ごと。base は選んだときに画面で見ていた種類。画面の種類が変わったら選び直し＝いま見ている種類だけに戻る）
  const [saveTypePick, setSaveTypePick] = useState<Record<string, { base: string; picked: string[] }>>({});
  // 画面を種類に切り替えたあとに求めるファイル名（切り替えと描き直しのあとの最新の画面の条件から作る）
  const saveNamesRef = useRef<Record<string, string>>({});
  // シチュエーション別成績の保存画像に載せない項目（区分の見出しの key。空なら全部載せる）
  const [situationalSaveOff, setSituationalSaveOff] = useState<string[]>([]);
  const [periodRawGames, setPeriodRawGames] = useState<Map<string, StoredGame>>(new Map());
  const [periodRawGamesLoading, setPeriodRawGamesLoading] = useState(false);
  // 1回やり直しても読めなかった試合は、取得済みにせず失敗として持つ（二度と読まれず、表が「読み込み中」のまま止まるのを防ぐ。再読み込みで取り直す。DESIGN.md 218-8）
  const [periodRawGamesFailed, setPeriodRawGamesFailed] = useState<ReadonlySet<string>>(new Set());
  const [periodRawGamesRetryNonce, setPeriodRawGamesRetryNonce] = useState(0);
  const periodRawGamesInFlightRef = useRef(0);
  const retryPeriodRawGames = useCallback(() => setPeriodRawGamesRetryNonce((n) => n + 1), []);
  // 「シーズン別成績」「シチュエーション別成績」の両方の取得で使う。要求済みの記録・読み込み中・失敗の記録をここで一元的に扱う
  const loadPeriodRawGames = useCallback((needed: { season: string; scheduleKey: string }[]) => {
    for (const n of needed) periodRawGamesRequestedRef.current.add(n.scheduleKey);
    const keys = needed.map((n) => n.scheduleKey);
    periodRawGamesInFlightRef.current += 1;
    setPeriodRawGamesLoading(true);
    setPeriodRawGamesFailed((prev) => (keys.some((k) => prev.has(k)) ? new Set([...prev].filter((k) => !keys.includes(k))) : prev));
    Promise.all(
      needed.map(async ({ season: s, scheduleKey }): Promise<readonly [string, StoredGame] | null> => {
        // 同時に多数読むと一部が失敗することがあるので、1回だけやり直す
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            return [scheduleKey, await fetchGame(s, scheduleKey, league)] as const;
          } catch {
            if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 500));
          }
        }
        return null;
      }),
    )
      .then((results) => {
        setPeriodRawGames((prev) => {
          const next = new Map(prev);
          for (const r of results) if (r) next.set(r[0], r[1]);
          return next;
        });
        const failed = keys.filter((_, i) => results[i] === null);
        if (failed.length > 0) {
          for (const k of failed) periodRawGamesRequestedRef.current.delete(k);
          setPeriodRawGamesFailed((prev) => new Set([...prev, ...failed]));
        }
      })
      .finally(() => {
        periodRawGamesInFlightRef.current -= 1;
        if (periodRawGamesInFlightRef.current === 0) setPeriodRawGamesLoading(false);
      });
  }, [league]);

  // 表示するチーム（すべて／各チーム／合算）。シーズンの途中で移籍した選手だけに出し、全タブに効かせる
  const [storedTeamSel, setTeamSel] = usePageState<PlayerTeamSelection>(pk("teamSel"), ALL_TEAMS);
  const { data: pageSeasonSummaries } = useJsonData(() => fetchGameSummaries(season, league), [season, league], { discardStale: true });
  const pageSeasonOwnTeams = useMemo(
    () => (gameLogs && pageSeasonSummaries ? ownTeamsOf(gameLogs, pageSeasonSummaries) : null),
    [gameLogs, pageSeasonSummaries],
  );
  const seasonTeamOptions = useMemo(
    () => (gameLogs && pageSeasonOwnTeams ? teamOptionsOf(gameLogs, pageSeasonOwnTeams) : null),
    [gameLogs, pageSeasonOwnTeams],
  );
  const teamSel = resolveTeamSelection(storedTeamSel, season, seasonTeamOptions);
  // シーズンを変えて無くなった選択は、前のシーズンに戻したときに復活しないよう、保存した値も「すべて」にする
  useEffect(() => {
    if (seasonTeamOptions && resolveTeamSelection(storedTeamSel, season, seasonTeamOptions).kind !== storedTeamSel.kind) setTeamSel(ALL_TEAMS);
  }, [seasonTeamOptions, storedTeamSel, season, setTeamSel]);
  const selTeamId = teamSel.kind === "team" ? teamSel.teamId : null;
  const combinedOnly = teamSel.kind === "combined";
  const teamSelLabel = teamSelectionLabel(teamSel);

  const [storedTab, setTab] = usePageState<DetailTab>(pk("tab"), "stats");
  // B.ONE で見られないタブが残っているときはスタッツにする（タブのボタンには理由を出す）
  const tab: DetailTab = league === "one" && ONE_PLAYER_DETAIL_TAB_REASONS[storedTab] ? "stats" : storedTab;
  const [careerData, setCareerData] = useState<CareerSeasonLogs[] | null>(null);
  const [careerLoading, setCareerLoading] = useState(false);
  const [careerError, setCareerError] = useState<string | null>(null);
  // 上の表（通算・シーズン別成績）の読み込みが終わってから、下の欄に近づいたかを見る（読み込み中は上の表が短く、欄が一時的に画面の近くに来るため）
  const [assistSectionRef, assistSectionNear] = useNearViewport("800px 0px", 1500, careerData !== null && !careerLoading);
  // 「シーズン別成績」テーブルのカテゴリタブ（トラディショナル/アドバンスド/Misc/スコアリング）用に、
  // careerData全シーズン分の「試合ログから動的に導出した所属チーム」情報を取得する
  // （シーズン内移籍でチームが複数に分かれうるため、teamIdごとに%-share/USG%の分母を持つ）
  const [careerTeamData, setCareerTeamData] = useState<Map<string, CareerSeasonTeamInfo> | null>(null);
  const careerTeamDataFetchStartedRef = useRef(false);
  // 通算成績・キャリアハイ両タブで共有するレギュラー/プレーオフ/合算トグル（既存のgameType軸を再利用）
  const [careerGameTypeFilter, setCareerGameTypeFilter] = usePageState<SeasonGameTypeFilter>(
    pk("careerGameTypeFilter"),
    "regular",
  );
  // キャリアハイ/ワーストで同値の試合が複数ある場合の「他◯試合」展開状態。
  // "high:${key}" / "worst:${key}" のプレフィックス付きキーで管理する（highs/worstsで同じdef.keyを使うため）
  const [expandedCareerTieCards, setExpandedCareerTieCards] = usePageState<Set<string>>(
    pk("expandedCareerTieCards"),
    () => new Set(),
  );
  const toggleCareerTieCard = (key: string) => {
    setExpandedCareerTieCards((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // キャリアハイの項目名クリックで展開するトップ10（Batch 3、2026-09-16）の開閉状態。
  // 既存の「他◯試合」展開（expandedCareerTieCards、同値タイの他試合展開）とは別の動線のため
  // 独立したSetで管理する
  const [expandedTopNCareerCards, setExpandedTopNCareerCards] = usePageState<Set<string>>(
    pk("expandedTopNCareerCards"),
    () => new Set(),
  );
  const toggleTopNCareerCard = (key: string) => {
    setExpandedTopNCareerCards((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // 「通算成績」「キャリアハイ」両タブで共有するカテゴリ選択（B.PREMIER/B.ONE）。上のcareerData
  // （比較・シーズン別成績等、他タブ全部が参照する共有state）はB.PREMIER専用のまま変更しない。
  // B.ONE選択時だけ別途careerDataOneを遅延取得する（B.ONEは現状data/seasons.json相当の
  // 季一覧が無いため、ONE_DATA_SEASONS（league.ts の B.ONE のデータがあるシーズン。旧B2 を含む）を直接ループする）
  const [careerCategory, setCareerCategory] = usePageState<CareerCategory>(pk("careerCategory"), league);
  const [careerDataOne, setCareerDataOne] = useState<CareerSeasonLogs[] | null>(null);
  const [careerOneLoading, setCareerOneLoading] = useState(false);
  const careerOneFetchStartedRef = useRef(false);
  // ヘッダーが B.ONE のとき、通算成績・キャリアハイで B.PREMIER を選んだときだけ、B.PREMIER の全シーズンを別に読む（careerData はヘッダーのリーグのシーズン）
  const [careerDataAlt, setCareerDataAlt] = useState<CareerSeasonLogs[] | null>(null);
  const [careerAltLoading, setCareerAltLoading] = useState(false);
  const careerAltFetchStartedRef = useRef(false);

  // 試合ログタブのボックススコア形式表示（試合詳細ページと同じトラディショナル/アドバンスド/
  // Misc/スコアリング切り替え）。各試合の生データ（PlayByPlays込み）を選手の出場試合数分
  // フェッチする必要があるため、タブを開いたときだけ遅延取得する（careerと同じ方針）
  const [gameBoxTab, setGameBoxTab] = usePageState<BoxscoreTabKey>(pk("gameBoxTab"), "traditional");
  const [gameBoxRows, setGameBoxRows] = useState<PlayerGameBoxscoreRow[] | null>(null);
  const [gameBoxLoading, setGameBoxLoading] = useState(false);
  const gameBoxFetchStartedRef = useRef(false);

  // シーズン集計ショットチャート: 選手の出場試合数分の生データ（PlayByPlays込み）を
  // フェッチする必要があるため、試合ログタブと同じ方針で「ユーザーが表示を求めたときだけ」
  // 遅延取得する（「スタッツ」タブはデフォルトタブのため、ここだけ自動取得にすると
  // ページを開くたびに毎回重い取得が走ってしまう）
  const [seasonShotChartExpanded, setSeasonShotChartExpanded] = usePageState(pk("seasonShotChartExpanded"), false);
  const [seasonShotGameData, setSeasonShotGameData] = useState<{ log: PlayerGameLog; shots: ShotEvent[] }[] | null>(
    null,
  );
  const [seasonShotChartLoading, setSeasonShotChartLoading] = useState(false);
  const seasonShotChartFetchStartedRef = useRef(false);
  // ショットチャート専用の複数選択フィルタ（対勝率別・地区別・会場・時期・曜日・月別をAND合成）と
  // Q別/前後半（試合ごとのPeriod番号ベース、FilterBarのQ別/前後半（periodAxis）で選ぶ）
  const [shotChartFilters, setShotChartFilters] = usePageState<ShotChartGameFilters>(pk("shotChartFilters"), () => ({}));
  const [shotChartPeriod, setShotChartPeriod] = usePageState<PeriodRangeValue>(pk("shotChartPeriod"), "all");

  // 比較タブ: 2スロット分の{シーズン, シチュエーション別フィルタ}。スロット1は現在選択中の
  // シーズン・シーズン全体、スロット2は未選択（ユーザーが選ぶ）がデフォルト
  const [compareSlots, setCompareSlots] = usePageState<[CompareSlotState, CompareSlotState]>(pk("compareSlots"), () =>
    defaultCompareSlots(season),
  );
  // 比較タブ: トラディショナル/アドバンスド/Misc/スコアリングのカテゴリ切り替え（既存の
  // SEASON_BOX_TABS/SEASON_BOX_COLUMNSを再利用）と、レギュラー/プレーオフ/合算トグル
  // （既存のSeasonGameTypeFilter軸を再利用）。両スロット共通の1セットのみ持つ（各スロットの
  // シチュエーション別フィルタ自体はスロットごとに独立のまま）
  const [compareTab, setCompareTab] = usePageState<PlayerCompareTabKey>(pk("compareTab"), "traditional");
  const [compareGameType, setCompareGameType] = usePageState<SeasonGameTypeFilter>(pk("compareGameType"), "regular");

  // 「スタッツ」タブの「シチュエーション別成績」セクション: 独立したシーズン選択・
  // レギュラー/プレーオフ/合算トグル・ボックススコアのカテゴリタブを持つ
  // （ページ本体の現在シーズンとは別のシーズンを選べるため、上のシーズン成績/シーズン別成績とは
  // 独立させている）。デフォルトは現在選択中のシーズン
  const [situationalStatsSeason, setSituationalStatsSeason] = usePageState(pk("situationalStatsSeason"), () => season);
  // ファウルの列は、このシーズンが2026-27以降ならTF・TF1・TF2・FLAG・DISR、それ以前ならUFOUL・TF（DESIGN.md 16-8章）
  const situationalFoulSplit = foulColumnsSplit([situationalStatsSeason]);
  const [situationalStatsGameType, setSituationalStatsGameType] = usePageState<SeasonGameTypeFilter>(
    pk("situationalStatsGameType"),
    "regular",
  );
  const [situationalStatsTab, setSituationalStatsTab] = usePageState<SeasonBoxTabKey | "shooting">(
    pk("situationalStatsTab"),
    "traditional",
  );
  const [situationalStatsDisplayMode, setSituationalStatsDisplayMode] = usePageState<SeasonDisplayMode>(
    pk("situationalStatsDisplayMode"),
    "perGame",
  );
  // 「対戦相手別」タブ: 選んだシーズンの対戦相手ごとの成績。シーズン・カテゴリ・試合区分・平均/合計は、このタブ専用の独立した状態を持つ
  const [opponentSplitSeasonState, setOpponentSplitSeason] = usePageState<string>(pk("opponentSplitSeason"), () => season);
  const [opponentSplitCategory, setOpponentSplitCategory] = usePageState<PlayerOpponentCategory>(pk("opponentSplitCategory"), "traditional");
  const [opponentSplitGameType, setOpponentSplitGameType] = usePageState<SeasonGameTypeFilter>(pk("opponentSplitGameType"), "regular");
  const [opponentSplitDisplayMode, setOpponentSplitDisplayMode] = usePageState<SeasonDisplayMode>(pk("opponentSplitDisplayMode"), "perGame");
  // 「Q別」タブ: ページで選んでいるシーズンの1Q〜4Q・前半・後半・延長。カテゴリ・試合区分・平均/合計は、このタブ専用の独立した状態を持つ
  const [quarterCategory, setQuarterCategory] = usePageState<SeasonBoxTabKey>(pk("quarterCategory"), "traditional");
  const [quarterGameType, setQuarterGameType] = usePageState<SeasonGameTypeFilter>(pk("quarterGameType"), "regular");
  const [quarterDisplayMode, setQuarterDisplayMode] = usePageState<SeasonDisplayMode>(pk("quarterDisplayMode"), "perGame");
  // Q別/前後半トグル（periodRawGamesキャッシュ・fetchロジックは「シーズン別成績」と共有。上の
  // seasonBreakdownPeriod参照）
  const [situationalStatsPeriod, setSituationalStatsPeriod] = usePageState<PeriodRangeValue>(
    pk("situationalStatsPeriod"),
    "all",
  );
  // 「各グループの説明」はデフォルト非表示。「説明」ボタンで開閉する
  const [situationalGroupsLegendExpanded, setSituationalGroupsLegendExpanded] = usePageState(
    pk("situationalGroupsLegendExpanded"),
    false,
  );
  // 「アシストの関係性」（Batch 3）の上位5パターン/全パターン表示トグル
  const assistGivenSort = useTableSort();
  const assistReceivedSort = useTableSort();
  const [assistGivenExpanded, setAssistGivenExpanded] = usePageState(pk("assistGivenExpanded"), false);
  const [assistReceivedExpanded, setAssistReceivedExpanded] = usePageState(pk("assistReceivedExpanded"), false);
  // 列ヘッダークリックソート。会場・地区・曜日等のグループ構造そのものを崩すと比較の意味が
  // 失われるため、グループの並び順・見出し行は維持したまま「各グループ内の行だけ」をソートする
  // （SeasonBreakdownTableと同じ「1回目クリックで降順、もう一度クリックで昇順」の方式。DESIGN.md参照）
  const [situationalStatsSortKey, setSituationalStatsSortKey] = usePageState<string | null>(
    pk("situationalStatsSortKey"),
    null,
  );
  const [situationalStatsSortDir, setSituationalStatsSortDir] = usePageState<"asc" | "desc">(
    pk("situationalStatsSortDir"),
    "desc",
  );

  // 「シューティング」タブ: 従来の独立セクション（自前のシーズン選択・チーム別ボタンを持つ）を
  // 廃止し、「シーズン別成績」「シチュエーション別成績」それぞれのカテゴリタブ（トラディショナル/
  // アドバンスド/Misc/スコアリング）に5つ目の選択肢として統合した（試合詳細ページのシューティング
  // タブ統合パターンを踏襲。DESIGN.md参照）。「シーズン別成績」はSeasonBreakdownTable内部の
  // タブ状態をactiveTab/onTabChangeで親（このコンポーネント）に持ち上げ、どちらかで
  // シューティングタブが選ばれたら、この選手のYahoo PBP対応シーズン分の出場試合のショットを
  // 遅延取得する（両セクションで共有。scheduleKeyごとにキャッシュするため二重取得しない）
  const [seasonBreakdownTab, setSeasonBreakdownTab] = usePageState<SeasonBoxTabKey | "shooting" | "scoringComposition" | "onoff" | "tts">(
    pk("seasonBreakdownTab"),
    "traditional",
  );
  const [careerShots, setCareerShots] = useState<Map<string, YahooShotEvent[]>>(new Map());
  const [careerShotsLoading, setCareerShotsLoading] = useState(false);
  const careerShotsFetchStartedRef = useRef(false);

  // careerLoading/careerDataをdeps配列に含めると、setCareerLoading(true)自体がeffectを
  // 再発火させcleanupで直前のfetchをcancelしてしまう（自己キャンセルのループ）。
  // そのためfetch開始済みかどうかはstateではなくrefで管理する
  const careerFetchStartedRef = useRef(false);
  // 選手・リーグが変わるたびに増やす。前の選手・リーグの通算の読み込みが後から返ってきても、今の表示に使わないための印
  const careerGenerationRef = useRef(0);

  // usePageStateで復元した直後の値を、この選手の初回マウント時に上書きしてしまわないよう
  // スキップする（src/lib/pageStateCache.ts参照）。実際に選手が変わった2回目以降の発火では
  // 通常通りリセットする
  const skipFirstPlayerReset = useSkipFirstEffectRun(playerId);
  useEffect(() => {
    if (skipFirstPlayerReset()) return;
    careerGenerationRef.current += 1;
    setTab("stats");
    setTeamSel(ALL_TEAMS);
    setCareerData(null);
    setCareerError(null);
    careerFetchStartedRef.current = false;
    setCareerTeamData(null);
    careerTeamDataFetchStartedRef.current = false;
    setCareerCategory(league);
    setCareerDataOne(null);
    setCareerDataAlt(null);
    careerAltFetchStartedRef.current = false;
    careerOneFetchStartedRef.current = false;
    setGameBoxRows(null);
    gameBoxFetchStartedRef.current = false;
    setSeasonShotChartExpanded(false);
    setSeasonShotGameData(null);
    seasonShotChartFetchStartedRef.current = false;
    setShotChartFilters({});
    setShotChartPeriod("all");
    setCompareSlots(defaultCompareSlots(season));
    setSituationalStatsSeason(season);
    setSeasonBreakdownTab("traditional");
    setCareerShots(new Map());
    careerShotsFetchStartedRef.current = false;
    setSeasonBreakdownPeriod("all");
    setSituationalStatsPeriod("all");
    setPeriodRawGames(new Map());
    periodRawGamesRequestedRef.current = new Set();
    setPeriodRawGamesFailed(new Set());
    setPeriodRawGamesLoading(false);
    // 選手が変わった時だけリセットする（season変更では比較タブ・シチュエーション別成績・
    // シューティングの選択を維持したいため、依存配列にseasonは含めない。ここで参照するのは
    // リセット時点の最新値でよい）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerId, league]);

  // シーズン切り替え時も試合ログボックススコアを再取得する必要がある（careerは全シーズン
  // 横断のため season 変更の影響を受けないが、こちらは選択中シーズンのgameLogsに依存する）。
  // こちらも初回マウント時はusePageStateで復元した値を上書きしないようスキップする
  const skipFirstSeasonReset = useSkipFirstEffectRun(season);
  useEffect(() => {
    if (skipFirstSeasonReset()) return;
    setGameBoxRows(null);
    gameBoxFetchStartedRef.current = false;
    setSeasonShotChartExpanded(false);
    setSeasonShotGameData(null);
    seasonShotChartFetchStartedRef.current = false;
    setShotChartFilters({});
    setShotChartPeriod("all");
  }, [season]);

  // 「シーズン成績」のレギュラー/プレーオフ/合算トグル（gameTypeFilter、直上のボックススコアと
  // 同じstateを共有）が変わったら取り直す。上のYahoo由来シュートタイプ表はレギュラーシーズン
  // 固定（バックエンド集計）だが、こちらは生PBPからその場集計するため同じトグルに追従できる
  useEffect(() => {
    setSeasonShotGameData(null);
    seasonShotChartFetchStartedRef.current = false;
  }, [gameTypeFilter]);

  useEffect(() => {
    if (!seasonShotChartExpanded || !playerId || !gameLogs || !shotChartSupported) return;
    // 条件（選手・リーグ・シーズン・試合区分）が変わったら前の読み込みの結果は捨てる
    let cancelled = false;
    setSeasonShotChartLoading(true);
    Promise.all(
      filterByGameType(gameLogs, gameTypeFilter)
        .filter((log) => log.min > 0)
        .map(async (log) => {
          try {
            const game = await fetchGame(season, log.scheduleKey, league);
            const shots = buildShotEvents(game.raw.PlayByPlays).filter((s) => s.playerId === playerId);
            return { log, shots };
          } catch {
            return { log, shots: [] as ShotEvent[] };
          }
        }),
    )
      .then((results) => {
        if (!cancelled) setSeasonShotGameData(results);
      })
      .finally(() => {
        if (!cancelled) setSeasonShotChartLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [seasonShotChartExpanded, playerId, season, gameLogs, shotChartSupported, gameTypeFilter, league]);

  // ショットチャートの「対勝率別」フィルタ用の試合日程（対応シーズンでのみ取得。ページ本体の
  // 現在シーズンに紐づくため、シチュエーション別成績セクションが別シーズンを選んでいても影響しない）
  const { data: shotChartGameSummaries } = useJsonData(
    () => (seasonShotChartExpanded ? fetchGameSummaries(season, league) : Promise.resolve(null)),
    [seasonShotChartExpanded, season, league],
    { discardStale: true },
  );
  const shotChartOpponentRecords = useOpponentRecords(shotChartGameSummaries, season, league);
  // シーズン内移籍対応: 所属チームを試合ログから動的に導出する（resolveOwnTeam参照）。
  // ページ上部の「表示するチーム」で絞るのに使う
  const shotChartGameTeams = useMemo(
    () => (shotChartGameSummaries ? buildGameTeamsByScheduleKey(shotChartGameSummaries) : new Map()),
    [shotChartGameSummaries],
  );
  const shotChartOwnTeamByScheduleKey = useMemo(() => {
    const map = new Map<string, GameTeamInfo>();
    for (const { log } of seasonShotGameData ?? []) {
      const own = resolveOwnTeam(log, shotChartGameTeams);
      if (own) map.set(log.scheduleKey, own);
    }
    return map;
  }, [seasonShotGameData, shotChartGameTeams]);

  // ショットはピリオド番号で絞るので、クラッチタイムは選べない（設計書375章）
  const shotChartPeriodOption = SEASON_PERIOD_OPTIONS_NO_CLUTCH.find((o) => o.value === shotChartPeriod);
  const filteredSeasonShotGames = useMemo(() => {
    if (!seasonShotGameData) return [];
    return seasonShotGameData
      .filter(({ log }) => selTeamId === null || shotChartOwnTeamByScheduleKey.get(log.scheduleKey)?.teamId === selTeamId)
      .filter(({ log }) =>
        matchesShotChartGameFilters(
          log,
          shotChartFilters,
          shotChartOpponentRecords,
          shotChartOwnTeamByScheduleKey,
          divisionHistory,
          season,
          league,
        ),
      )
      .map(({ log, shots }) => ({
        teamId: shotChartOwnTeamByScheduleKey.get(log.scheduleKey)?.teamId ?? null,
        shots: shots.filter((s) => periodInRange(shotChartPeriodOption, s.period)),
      }));
  }, [seasonShotGameData, shotChartFilters, shotChartOpponentRecords, shotChartOwnTeamByScheduleKey, shotChartPeriodOption, league, selTeamId]);
  const filteredSeasonShotEvents = useMemo(() => filteredSeasonShotGames.flatMap((g) => g.shots), [filteredSeasonShotGames]);

  useEffect(() => {
    if (tab !== "gamelog" || !playerId || !gameLogs) return;
    // 条件（選手・リーグ・シーズン）が変わったら前の読み込みの結果は捨てる（遅れて返ってきても表示に使わない）
    let cancelled = false;
    setGameBoxLoading(true);
    // DNP（出場0分）の試合はスタッツが全て0のため、生データ取得の必要が無い（下のgameLogTableRowsで
    // 「-」表示のmissing行として扱う）。出場した試合のみボックススコアを取得する
    Promise.all(
      gameLogs
        .filter((log) => log.min > 0)
        .map(async (log) => {
          try {
            const [game, yahooPbp] = await Promise.all([
              fetchGame(season, log.scheduleKey, league),
              yahooSeasonSupported ? fetchYahooGamePbp(season, log.scheduleKey, league) : Promise.resolve(null),
            ]);
            return buildPlayerGameBoxscoreRow(game, log, playerId, yahooPbp, shotChartSupported);
          } catch {
            return null;
          }
        }),
    )
      .then((results) => {
        if (!cancelled) setGameBoxRows(results.filter((r): r is PlayerGameBoxscoreRow => r !== null));
      })
      .finally(() => {
        if (!cancelled) setGameBoxLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tab, playerId, season, gameLogs, yahooSeasonSupported, shotChartSupported, league]);

  // 「試合ログ」タブのDNP試合表示: 出場していない試合も、日付・対戦カード・チームの勝敗が
  // 分かる形で一覧に含める（既存の「シーズン別成績」「シチュエーション別成績」と同じ
  // resolveOwnTeamベースの所属チーム判定を流用し、その選手の所属チームの全試合を対象にする）。
  // gameLogs自体に既に記録されている試合（min===0のDNPを含む）はそのまま使えるが、
  // box score行自体が存在しない試合（生データにこの選手の行が無い）はgameLogsに現れないため、
  // 所属チームの試合結果一覧（fetchTeamGameLogs）と突き合わせて補完する
  const { data: gameLogGameSummaries } = useJsonData(
    () => (tab === "gamelog" ? fetchGameSummaries(season, league) : Promise.resolve(null)),
    [tab, season, league],
    { discardStale: true },
  );
  const gameLogGameTeams = useMemo(
    () => (gameLogGameSummaries ? buildGameTeamsByScheduleKey(gameLogGameSummaries) : new Map()),
    [gameLogGameSummaries],
  );
  // シーズン内移籍対応: DNPとして記録済みの試合も含め、gameLogsの全エントリから所属チームを
  // 解決する（buildTeamSplitRows等は出場試合のみを対象にするが、ここではチームごとの在籍期間
  // （最初/最後に確認できた試合日）をなるべく正確に見積もるため、DNP記録も判定材料に使う）
  const gameLogOwnTeamByScheduleKey = useMemo(() => {
    const map = new Map<string, GameTeamInfo>();
    for (const log of gameLogs ?? []) {
      const own = resolveOwnTeam(log, gameLogGameTeams);
      if (own) map.set(log.scheduleKey, own);
    }
    return map;
  }, [gameLogs, gameLogGameTeams]);
  // チームごとの在籍期間（既知の試合日の最小〜最大）。移籍選手で他チームの全試合を
  // 誤って「欠場」扱いしないよう、この期間内の試合のみ補完対象にする
  const gameLogTeamDateRangeById = useMemo(() => {
    const map = new Map<string, { min: string; max: string }>();
    for (const log of gameLogs ?? []) {
      const own = gameLogOwnTeamByScheduleKey.get(log.scheduleKey);
      if (!own) continue;
      const range = map.get(own.teamId);
      if (!range) {
        map.set(own.teamId, { min: log.date, max: log.date });
      } else {
        if (log.date < range.min) range.min = log.date;
        if (log.date > range.max) range.max = log.date;
      }
    }
    return map;
  }, [gameLogs, gameLogOwnTeamByScheduleKey]);
  const gameLogTeamIds = [...new Set([...gameLogOwnTeamByScheduleKey.values()].map((t) => t.teamId))];
  const { data: gameLogTeamGameLogsByTeam, loading: gameLogTeamGameLogsLoading } = useJsonData(
    () =>
      tab === "gamelog" && gameLogTeamIds.length > 0
        ? Promise.all(gameLogTeamIds.map(async (teamId) => [teamId, await fetchTeamGameLogs(season, teamId, league)] as const)).then(
            (entries) => new Map(entries),
          )
        : Promise.resolve(new Map<string, TeamGameLog[]>()),
    [tab, season, gameLogTeamIds.join("|"), league],
    { discardStale: true },
  );
  const gameLogTableRows: GameLogTableRow[] = useMemo(() => {
    if (!gameLogs) return [];
    const rows: GameLogTableRow[] = (gameBoxRows ?? []).map((box) => ({ kind: "box", box }));
    const known = new Set(gameLogs.map((l) => l.scheduleKey));
    for (const log of gameLogs) {
      if (log.min > 0) continue;
      rows.push({
        kind: "missing",
        scheduleKey: log.scheduleKey,
        date: log.date,
        opponentTeamId: log.opponentTeamId,
        opponentTeamName: log.opponentTeamName,
        isHome: log.isHome,
        win: log.win,
        gameType: log.gameType,
        teamId: gameLogOwnTeamByScheduleKey.get(log.scheduleKey)?.teamId,
      });
    }
    if (gameLogTeamGameLogsByTeam) {
      for (const [teamId, teamLogs] of gameLogTeamGameLogsByTeam) {
        const range = gameLogTeamDateRangeById.get(teamId);
        for (const t of teamLogs) {
          if (known.has(t.scheduleKey)) continue;
          if (range && (t.date < range.min || t.date > range.max)) continue;
          rows.push({
            kind: "missing",
            scheduleKey: t.scheduleKey,
            date: t.date,
            opponentTeamId: t.opponentTeamId,
            opponentTeamName: t.opponentTeamName,
            isHome: t.isHome,
            win: t.win,
            gameType: t.gameType,
            teamId,
          });
        }
      }
    }
    return rows;
  }, [gameLogs, gameBoxRows, gameLogTeamGameLogsByTeam, gameLogTeamDateRangeById, gameLogOwnTeamByScheduleKey]);
  const gameLogTeamOf = (r: GameLogTableRow): string | undefined =>
    r.kind === "box" ? gameLogOwnTeamByScheduleKey.get(r.box.gameLog.scheduleKey)?.teamId : r.teamId;

  useEffect(() => {
    if (
      (tab !== "stats" && tab !== "quarter" && tab !== "foreign" && tab !== "opponentSplit" && tab !== "playedSplit" && tab !== "career" && tab !== "highs" && tab !== "compare") ||
      !playerId ||
      !seasons ||
      !careersSettled ||
      careerFetchStartedRef.current
    )
      return;
    careerFetchStartedRef.current = true;
    const generation = careerGenerationRef.current;
    setCareerLoading(true);
    setCareerError(null);
    // B.ONE は旧B2 のシーズン（ONE_DATA_SEASONS）も読む（比較タブ・シーズン別成績で旧B2 の季を選べるように。506-7章）
    const careerSeasons =
      league === "one"
        ? ONE_DATA_SEASONS.map((season) => ({ season }))
        : premierEnrolledSeasons
          ? seasons.filter((s) => premierEnrolledSeasons.has(s.season))
          : seasons;
    Promise.all(
      careerSeasons.map(async (s) => {
        try {
          const logs = await fetchPlayerGameLogs(s.season, playerId, league);
          return { season: s.season, logs };
        } catch {
          return { season: s.season, logs: [] as PlayerGameLog[] };
        }
      }),
    )
      .then((results) => {
        if (generation === careerGenerationRef.current) setCareerData(results.filter((r) => r.logs.length > 0));
      })
      .catch(() => {
        if (generation === careerGenerationRef.current) setCareerError("通算成績の取得に失敗しました");
      })
      .finally(() => {
        if (generation === careerGenerationRef.current) setCareerLoading(false);
      });
  }, [tab, playerId, seasons, league, careersSettled, premierEnrolledSeasons]);

  // 「通算成績」「キャリアハイ」タブでB.ONEを選んだ時だけ遅延取得する（ONE_DATA_SEASONSは
  // 既知の取得済みシーズンの列挙。data/{season}/one/player-games/{playerId}.jsonが存在しない
  // （＝その選手がそのシーズンB.ONEに出場していない）試合はfetchが失敗するため、
  // 上のcareerData取得と同様catchしてlogsを空配列にし、結果からフィルタして除外する
  useEffect(() => {
    if ((tab !== "career" && tab !== "highs") || careerCategory === "premier" || !playerId || careerOneFetchStartedRef.current) return;
    careerOneFetchStartedRef.current = true;
    const generation = careerGenerationRef.current;
    setCareerOneLoading(true);
    Promise.all(
      ONE_DATA_SEASONS.map(async (s) => {
        try {
          const logs = await fetchPlayerGameLogs(s, playerId, "one");
          return { season: s, logs };
        } catch {
          return { season: s, logs: [] as PlayerGameLog[] };
        }
      }),
    )
      .then((results) => {
        if (generation === careerGenerationRef.current) setCareerDataOne(results.filter((r) => r.logs.length > 0));
      })
      .finally(() => {
        if (generation === careerGenerationRef.current) setCareerOneLoading(false);
      });
  }, [tab, careerCategory, playerId]);

  useEffect(() => {
    if (league !== "one" || (tab !== "career" && tab !== "highs") || careerCategory === "one" || !playerId || !allSeasons || !careersSettled || careerAltFetchStartedRef.current) return;
    careerAltFetchStartedRef.current = true;
    const generation = careerGenerationRef.current;
    setCareerAltLoading(true);
    const altSeasons = premierEnrolledSeasons ? allSeasons.filter((s) => premierEnrolledSeasons.has(s.season)) : allSeasons;
    Promise.all(
      altSeasons.map(async (s) => {
        try {
          return { season: s.season, logs: await fetchPlayerGameLogs(s.season, playerId, "premier") };
        } catch {
          return { season: s.season, logs: [] as PlayerGameLog[] };
        }
      }),
    )
      .then((results) => {
        if (generation === careerGenerationRef.current) setCareerDataAlt(results.filter((r) => r.logs.length > 0));
      })
      .finally(() => {
        if (generation === careerGenerationRef.current) setCareerAltLoading(false);
      });
  }, [league, tab, careerCategory, playerId, allSeasons, careersSettled, premierEnrolledSeasons]);

  // 「シーズン別成績」テーブルのUSG%・%-shareスタッツ用に、careerData取得済みの各シーズンについて
  // 所属チームを試合ログから動的に導出（games-summary.jsonのhomeTeamId/awayTeamId×isHome、
  // resolveOwnTeam参照）してからチーム総計を取得する。players.jsonの単一teamId（直近所属チームで
  // 上書き済み）には頼らない（シーズン内移籍で複数チームに分かれる選手を正しく扱うため）。
  // careerData自体が揃うまで待つ必要があるため別effectに分離。careerFetchStartedRefと同じ
  // 「一度だけ・playerId変更時のみリセット」パターン
  useEffect(() => {
    if (!careerData || careerTeamDataFetchStartedRef.current) return;
    careerTeamDataFetchStartedRef.current = true;
    const generation = careerGenerationRef.current;
    Promise.all(
      careerData.map(async (cd) => {
        try {
          const summaries = await fetchGameSummaries(cd.season, league);
          const gameTeams = buildGameTeamsByScheduleKey(summaries);
          const playedLogs = cd.logs.filter((g) => g.min > 0);
          const ownTeamByScheduleKey = new Map<string, GameTeamInfo>();
          for (const log of playedLogs) {
            const own = resolveOwnTeam(log, gameTeams);
            if (own) ownTeamByScheduleKey.set(log.scheduleKey, own);
          }
          const teamIds = [...new Set([...ownTeamByScheduleKey.values()].map((t) => t.teamId))];
          const teamTotalsByTeamId = new Map<string, TeamSeasonRawTotals>();
          const teamLogsByTeamId = new Map<string, TeamGameLog[]>();
          await Promise.all(
            teamIds.map(async (teamId) => {
              try {
                const teamLogs = await fetchTeamGameLogs(cd.season, teamId, league);
                const scheduleKeys = new Set(
                  playedLogs.filter((g) => ownTeamByScheduleKey.get(g.scheduleKey)?.teamId === teamId).map((g) => g.scheduleKey),
                );
                teamTotalsByTeamId.set(teamId, sumTeamGameLogsFor(teamLogs, scheduleKeys));
                teamLogsByTeamId.set(teamId, teamLogs);
              } catch {
                // 取得失敗時はこのteamIdの分だけ空欄（呼び出し側でEMPTY_TEAM_TOTALSにフォールバック）
              }
            }),
          );
          return [cd.season, { ownTeamByScheduleKey, ownTeamAllByScheduleKey: ownTeamsOf(cd.logs, summaries), teamTotalsByTeamId, teamLogsByTeamId }] as const;
        } catch {
          return null;
        }
      }),
    ).then((entries) => {
      if (generation !== careerGenerationRef.current) return;
      setCareerTeamData(new Map(entries.filter((e): e is readonly [string, CareerSeasonTeamInfo] => e !== null)));
    });
  }, [careerData, playerId, league]);

  // 「シーズン別成績」「シチュエーション別成績」いずれかでシューティングタブが選ばれたら、
  // Yahoo PBP対応シーズン（data/seasons.jsonのyahooPbpフラグ）の出場試合分だけ、この選手の
  // ショットを遅延取得する（両セクションで共有。scheduleKeyごとにキャッシュするため二重取得しない）
  useEffect(() => {
    const needed = seasonBreakdownTab === "shooting" || situationalStatsTab === "shooting";
    if (!needed || careerShotsFetchStartedRef.current || !careerData || !seasons || !playerId) return;
    careerShotsFetchStartedRef.current = true;
    setCareerShotsLoading(true);
    const yahooSeasons = new Set(seasons.filter((s) => s.yahooPbp).map((s) => s.season));
    const targets: { season: string; scheduleKey: string }[] = [];
    for (const cd of careerData) {
      if (!yahooSeasons.has(cd.season)) continue;
      for (const log of cd.logs) {
        if (log.min <= 0) continue;
        targets.push({ season: cd.season, scheduleKey: log.scheduleKey });
      }
    }
    Promise.all(
      targets.map(async ({ season: s, scheduleKey }) => {
        try {
          const pbp = await fetchYahooGamePbp(s, scheduleKey, league);
          return [scheduleKey, pbp?.shots.filter((sh) => sh.playerId === playerId) ?? []] as const;
        } catch {
          return [scheduleKey, [] as YahooShotEvent[]] as const;
        }
      }),
    )
      .then((results) => setCareerShots(new Map(results)))
      .finally(() => setCareerShotsLoading(false));
  }, [seasonBreakdownTab, situationalStatsTab, careerData, seasons, playerId, league]);

  // 通算成績・キャリアハイ共通: DNP（出場0分）を除いた上で、選択中のレギュラー/プレーオフ/合算
  // トグルで絞り込む（既存のSeasonGameTypeFilter/filterByGameTypeをそのまま再利用）
  const playedFilteredLogs = (logs: PlayerGameLog[]) => filterByGameType(logs.filter((g) => g.min > 0), careerGameTypeFilter);

  // 通算成績タブ: 全シーズン合算の単一の合計値（平均ではなく合計）。PlayerSituationalStatsは
  // 平均値と割合しか持たないため、FGM/3PM/FTM等の合計はgameLogから直接合算し直す
  // 通算成績・キャリアハイの B.PREMIER の分（ヘッダーが B.PREMIER ならその careerData、B.ONE なら別に読んだ分）
  const careerPremierData = league === "premier" ? careerData : careerDataAlt;
  const careerPremierLoading = league === "premier" ? careerLoading : careerAltLoading;
  // 「B1+B2 合算」は両方が読めてから（どちらかが null のあいだは読み込み中の扱い）。季ごとにリーグを付けて並べる
  const careerAllTeamsSource = useMemo((): CareerSeasonLogs[] | null => {
    if (careerCategory === "one") return careerDataOne;
    if (careerCategory === "premier") return careerPremierData;
    if (!careerDataOne || !careerPremierData) return null;
    return [
      ...careerPremierData.map((cd) => ({ ...cd, league: "premier" as const })),
      ...careerDataOne.map((cd) => ({ ...cd, league: "one" as const })),
    ].sort((a, b) => a.season.localeCompare(b.season) || (a.league === "premier" ? -1 : 1));
  }, [careerCategory, careerDataOne, careerPremierData]);
  // 表示するチームの選択用: ヘッダーと違うリーグの季の、試合ごとの所属チーム（ヘッダーのリーグの分は careerTeamData が持つ）
  const teamSelectable = (seasonTeamOptions?.length ?? 0) >= 2;
  const careerOtherLeagueData = league === "one" ? careerDataAlt : careerDataOne;
  const { data: careerOtherOwnTeams } = useJsonData(
    async () => {
      if (!teamSelectable || !careerOtherLeagueData) return null;
      const entries = await Promise.all(
        careerOtherLeagueData
          .filter((cd) => cd.logs.length > 0)
          .map(async (cd) => [cd.season, ownTeamsOf(cd.logs, await fetchGameSummaries(cd.season, otherLeague))] as const),
      );
      return new Map(entries);
    },
    [teamSelectable, careerOtherLeagueData, otherLeague],
    { discardStale: true },
  );
  const careerOwnTeamsOf = (cdSeason: string, cdLeague: League): ReadonlyMap<string, GameTeamInfo> | undefined =>
    cdLeague === league ? careerTeamData?.get(cdSeason)?.ownTeamAllByScheduleKey : careerOtherOwnTeams?.get(cdSeason);
  const careerSingleLeague: League = careerCategory === "one" ? "one" : "premier";
  // チームを選んでいるのに、試合ごとの所属チームがまだ読めていない
  const careerTeamsPending =
    selTeamId !== null && ((careerCategory !== otherLeague && !careerTeamData) || (careerCategory !== league && !careerOtherOwnTeams));
  const careerCategoryLoading =
    (careerCategory === "one" ? careerOneLoading : careerCategory === "premier" ? careerPremierLoading : careerOneLoading || careerPremierLoading) ||
    (careerTeamsPending && !!careerAllTeamsSource);
  // 通算成績・キャリアハイは全期間が対象。選んだチームでの試合だけに絞る
  const careerCountTotalsSource = useMemo((): CareerSeasonLogs[] | null => {
    if (selTeamId === null || !careerAllTeamsSource) return careerAllTeamsSource;
    if (careerTeamsPending) return null;
    return careerAllTeamsSource
      .map((cd) => ({ ...cd, logs: logsOfTeam(cd.logs, careerOwnTeamsOf(cd.season, cd.league ?? careerSingleLeague), selTeamId) }))
      .filter((cd) => cd.logs.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [careerAllTeamsSource, selTeamId, careerTeamsPending, careerTeamData, careerOtherOwnTeams, careerSingleLeague, league]);
  // シーズン別成績の元（ヘッダーのリーグの全シーズン）。チームを選んでいるときはその試合だけ（所属チームが読めるまで null）
  const careerDataOfTeam = useMemo((): CareerSeasonLogs[] | null => {
    if (selTeamId === null || !careerData) return careerData;
    if (!careerTeamData) return null;
    return careerData
      .map((cd) => ({ ...cd, logs: logsOfTeam(cd.logs, careerTeamData.get(cd.season)?.ownTeamAllByScheduleKey, selTeamId) }))
      .filter((cd) => cd.logs.length > 0);
  }, [careerData, careerTeamData, selTeamId]);
  // ほかのシーズンに所属したチーム（新しい順）。通算成績・キャリアハイなど全期間を出す項目で選ぶ
  const otherSeasonTeamOptions = useMemo(() => {
    if (!teamSelectable) return [];
    const byId = new Map<string, string>();
    const add = (list: CareerSeasonLogs[] | null, lg: League) => {
      for (const cd of [...(list ?? [])].sort((a, b) => b.season.localeCompare(a.season))) {
        const ownBy = careerOwnTeamsOf(cd.season, lg);
        if (ownBy) for (const o of teamOptionsOf(cd.logs, ownBy)) if (!byId.has(o.teamId)) byId.set(o.teamId, o.label);
      }
    };
    add(careerData, league);
    add(careerOtherLeagueData, otherLeague);
    return [...byId].map(([teamId, label]) => ({ teamId, label })).filter((o) => !seasonTeamOptions?.some((t) => t.teamId === o.teamId));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teamSelectable, careerData, careerOtherLeagueData, careerTeamData, careerOtherOwnTeams, seasonTeamOptions, league, otherLeague]);
  // ファウルの列・項目は、通算のシーズンがすべて2026-27以降のときだけTFと新しい区分（TF1・TF2・FLAG・DISR）にする（DESIGN.md 16-8章・604章）
  const careerFoulSplit = foulColumnsSplit((careerCountTotalsSource ?? []).map((cd) => cd.season));
  const careerHighStats = CAREER_HIGH_STATS.filter((d) => !d.foulGroup || (d.foulGroup === "split") === careerFoulSplit);
  const careerCountTotals = useMemo((): CareerCountTotals | null => {
    if (!careerCountTotalsSource) return null;
    const allPlayed = careerCountTotalsSource.flatMap((cd) => playedFilteredLogs(cd.logs));
    if (allPlayed.length === 0) return null;
    const sums = allPlayed.reduce(
      (acc, g) => ({
        min: acc.min + g.min,
        pts: acc.pts + g.pts,
        fgm: acc.fgm + g.fgm,
        tpm: acc.tpm + g.tpm,
        ftm: acc.ftm + g.ftm,
        ast: acc.ast + g.ast,
        reb: acc.reb + g.reb,
        blk: acc.blk + g.blk,
        stl: acc.stl + g.stl,
        oreb: acc.oreb + g.oreb,
        dreb: acc.dreb + g.dreb,
        pf: acc.pf + g.pf,
        foulsDrawn: acc.foulsDrawn + g.foulsDrawn,
        pt2in: acc.pt2in + g.pt2in,
        ptfb: acc.ptfb + g.ptfb,
        pt2nd: acc.pt2nd + g.pt2nd,
        ptsOffTov: acc.ptsOffTov + g.ptsOffTov,
        dunks: acc.dunks + g.dunks,
        basketCounts: acc.basketCounts + g.basketCounts,
        unsportsmanlikeFouls: acc.unsportsmanlikeFouls + g.unsportsmanlikeFouls,
        technicalFouls: acc.technicalFouls + g.technicalFouls,
        technicalFoulsCat1: acc.technicalFoulsCat1 + (g.technicalFoulsCat1 ?? 0),
        technicalFoulsCat2: acc.technicalFoulsCat2 + (g.technicalFoulsCat2 ?? 0),
        flagrantFouls: acc.flagrantFouls + (g.flagrantFouls ?? 0),
        disruptiveFouls: acc.disruptiveFouls + (g.disruptiveFouls ?? 0),
      }),
      {
        min: 0,
        pts: 0,
        fgm: 0,
        tpm: 0,
        ftm: 0,
        ast: 0,
        reb: 0,
        blk: 0,
        stl: 0,
        oreb: 0,
        dreb: 0,
        pf: 0,
        foulsDrawn: 0,
        pt2in: 0,
        ptfb: 0,
        pt2nd: 0,
        ptsOffTov: 0,
        dunks: 0,
        basketCounts: 0,
        unsportsmanlikeFouls: 0,
        technicalFouls: 0,
        technicalFoulsCat1: 0,
        technicalFoulsCat2: 0,
        flagrantFouls: 0,
        disruptiveFouls: 0,
      },
    );
    const { dd, td, p10 } = countDoubleTripleDoubles(allPlayed);
    return {
      gamesPlayed: allPlayed.length,
      minSeconds: Math.round(sums.min * 60),
      pts: sums.pts,
      fgm: sums.fgm,
      tpm: sums.tpm,
      twoPm: sums.fgm - sums.tpm,
      ftm: sums.ftm,
      ast: sums.ast,
      reb: sums.reb,
      blk: sums.blk,
      stl: sums.stl,
      dd,
      td,
      p10,
      oreb: sums.oreb,
      dreb: sums.dreb,
      pf: sums.pf,
      foulsDrawn: sums.foulsDrawn,
      pt2in: sums.pt2in,
      ptfb: sums.ptfb,
      pt2nd: sums.pt2nd,
      ptsOffTov: sums.ptsOffTov,
      dunks: sums.dunks,
      basketCounts: sums.basketCounts,
      unsportsmanlikeFouls: sums.unsportsmanlikeFouls,
      technicalFouls: sums.technicalFouls,
      technicalFoulsCat1: sums.technicalFoulsCat1,
      technicalFoulsCat2: sums.technicalFoulsCat2,
      flagrantFouls: sums.flagrantFouls,
      disruptiveFouls: sums.disruptiveFouls,
    };
  }, [careerCountTotalsSource, careerGameTypeFilter]);

  // 「キャリアハイ」タブのDD/TD達成数カードで引き続き使用（通算成績タブの表示自体は
  // 上のcareerCountTotalsに置き換え済み）。通算成績タブと同じくcareerCountTotalsSource
  // （careerCategoryに応じてcareerData/careerDataOneを切り替え）を参照する
  const careerTotal = useMemo(() => {
    if (!careerCountTotalsSource) return null;
    const allPlayed = careerCountTotalsSource.flatMap((cd) => playedFilteredLogs(cd.logs));
    const stats = computePlayerSituationalStats(allPlayed);
    return stats ? { stats, ddtd: countDoubleTripleDoubles(allPlayed) } : null;
  }, [careerCountTotalsSource, careerGameTypeFilter]);

  // 同値タイの試合を新しい順（日付降順）に並べる。代表試合（先頭）を各カードの主表示に使い、
  // 残り（otherGames）を「他◯試合」展開に使う
  function sortGamesByDateDesc(games: CareerHighGame[]): CareerHighGame[] {
    return [...games].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }

  const careerHighs = useMemo(() => {
    if (!careerCountTotalsSource) return [];
    const allGames = careerCountTotalsSource.flatMap((cd) =>
      playedFilteredLogs(cd.logs).map((g): CareerHighGame => ({ ...g, season: cd.season, league: cd.league })),
    );
    return careerHighStats.map((def) => {
      // 成功率は最低成功数を満たす試合だけ。満たす試合が1つも無ければ、カードは残して「-」にする
      const pool = def.filter ? allGames.filter(def.filter) : allGames;
      if (def.filter && pool.length === 0 && allGames.length > 0) {
        return { ...def, game: undefined, otherGames: [], topEntries: [], display: "-" };
      }
      let bestValue: number | null = null;
      for (const g of pool) {
        const v = def.value(g);
        if (bestValue === null || (def.lowerIsBetter ? v < bestValue : v > bestValue)) bestValue = v;
      }
      if (bestValue === null) return null;
      const matches = sortTiedGames(pool.filter((g) => def.value(g) === bestValue), def.fraction);
      const [game, ...otherGames] = matches;
      const topEntries =
        def.topNEligible === false
          ? []
          : computeTopRecordEntries(pool, def.value, def.lowerIsBetter ?? false, undefined, attemptsFirst(def.fraction));
      return { ...def, game, otherGames, topEntries, display: def.format ? def.format(bestValue) : String(bestValue) };
    }).filter(
      (
        r,
      ): r is CareerHighDef & {
        game: CareerHighGame | undefined;
        otherGames: CareerHighGame[];
        topEntries: TopRecordEntry<CareerHighGame>[];
        display: string;
      } => r !== null,
    );
  }, [careerCountTotalsSource, careerGameTypeFilter, careerFoulSplit]);

  // 「キャリアワースト」: %系の指標・AST/TOV（worstEligible: false）を除いた項目について、
  // 同じ試合ログ集合から最小値を求める（キャリアハイと対になる一覧。DESIGN.md参照）。
  // TOV/F/UFOUL/TF（lowerIsBetter: true）は「多い方が悪い」項目のため、方向を反転して
  // 最大値を求める（2026-09-16、クラブワーストと揃えた）。トップ◯展開（Batch 3拡張）も
  // 同じ反転した方向で計算し、lowerIsBetter項目のみ件数をトップ5にする
  const careerWorsts = useMemo(() => {
    if (!careerCountTotalsSource) return [];
    const allGames = careerCountTotalsSource.flatMap((cd) =>
      playedFilteredLogs(cd.logs).map((g): CareerHighGame => ({ ...g, season: cd.season, league: cd.league })),
    );
    return careerHighStats.filter((def) => def.worstEligible !== false)
      .map((def) => {
        let worstValue: number | null = null;
        for (const g of allGames) {
          const v = def.value(g);
          if (worstValue === null || (def.lowerIsBetter ? v > worstValue : v < worstValue)) worstValue = v;
        }
        if (worstValue === null) return null;
        const matches = sortGamesByDateDesc(allGames.filter((g) => def.value(g) === worstValue));
        const [game, ...otherGames] = matches;
        const topEntries = computeTopRecordEntries(
          allGames,
          def.value,
          !(def.lowerIsBetter ?? false),
          def.lowerIsBetter ? TOP_RECORD_WORST_BAD_N : undefined,
        );
        return { ...def, game, otherGames, topEntries, display: def.format ? def.format(worstValue) : String(worstValue) };
      })
      .filter(
        (
          r,
        ): r is CareerHighDef & {
          game: CareerHighGame;
          otherGames: CareerHighGame[];
          topEntries: TopRecordEntry<CareerHighGame>[];
          display: string;
        } => r !== null,
      );
  }, [careerCountTotalsSource, careerGameTypeFilter, careerFoulSplit]);

  // 比較タブ: 各スロットの「前半戦/後半戦」ボタン用に、スロットで選ばれたシーズンの試合日程を
  // 都度取得する（2スロットのみなので配列化せず個別にuseJsonDataを呼ぶ）。比較タブを開いている
  // 間だけ取得する（タブを開くまで無駄な通信をしないため）
  const { data: compareSummaries0 } = useJsonData(
    () => (tab === "compare" && compareSlots[0].season ? fetchGameSummaries(compareSlots[0].season, league) : Promise.resolve(null)),
    [tab, compareSlots[0].season, league],
    { discardStale: true },
  );
  const { data: compareSummaries1 } = useJsonData(
    () => (tab === "compare" && compareSlots[1].season ? fetchGameSummaries(compareSlots[1].season, league) : Promise.resolve(null)),
    [tab, compareSlots[1].season, league],
    { discardStale: true },
  );
  // 対象期間のバイウィークの区間（スロットのシーズンごと。比較タブを開いたときだけ読む。設計書558章）
  const compareBiweek = [
    useLeagueBiweekPeriods(compareSlots[0].season, league, tab === "compare" && !!compareSlots[0].season),
    useLeagueBiweekPeriods(compareSlots[1].season, league, tab === "compare" && !!compareSlots[1].season),
  ];
  // 「対勝率別」フィルタ用（対戦相手のその試合時点までの勝率が必要。前半戦/後半戦の境界日と同じく
  // スロットごとのシーズンの試合日程から求める）
  const compareOpponentRecords = [
    useOpponentRecords(compareSummaries0, compareSlots[0].season, league),
    useOpponentRecords(compareSummaries1, compareSlots[1].season, league),
  ];

  // 「シチュエーション別成績」セクション用データ。選択中シーズンの試合日程（対勝率別・連戦・
  // 所属チーム解決に使う）と、チーム総計（%-share・USG%の分母）。「スタッツ」タブを
  // 開いている間だけ取得する
  const { data: situationalStatsSummaries } = useJsonData(
    () => (tab === "stats" ? fetchGameSummaries(situationalStatsSeason, league) : Promise.resolve(null)),
    [tab, situationalStatsSeason, league],
  );
  const situationalStatsOpponentRecords = useOpponentRecords(situationalStatsSummaries, situationalStatsSeason, league);
  // シチュエーション別の「バイウィーク」の区切り（条件別順位表と同じ材料＝試合の概要＋結果だけの試合＋これからの試合の日付。日程はそのために読む。設計書519・520章）
  const { data: situationalStatsSchedule } = useJsonData(
    () => (tab === "stats" ? fetchSchedule(situationalStatsSeason, league).catch(() => null) : Promise.resolve(null)),
    [tab, situationalStatsSeason, league],
  );
  const situationalStatsBiweekPeriods = useMemo(
    () => leagueBiweekPeriods(situationalStatsSummaries, situationalStatsSchedule),
    [situationalStatsSummaries, situationalStatsSchedule],
  );
  // 「アシストの関係性」（Batch 3）の相手選手名解決用。ページ本体のseason（自身のヘッダー用）とは
  // 独立にsituationalStatsSeasonのplayers.jsonを取得する（他選手の在籍シーズンが自身のページの
  // シーズンと異なりうるため）
  const { data: situationalStatsPlayers } = useJsonData(
    () => (tab === "stats" ? fetchPlayers(situationalStatsSeason, league) : Promise.resolve(null)),
    [tab, situationalStatsSeason, league],
  );
  const situationalStatsPlayerNameById = useMemo(
    () => new Map((situationalStatsPlayers ?? []).map((p) => [p.playerId, p.name])),
    [situationalStatsPlayers],
  );
  // 「アシストの関係性」の選手名: スマホ幅（560px以下）は名字のみ（試合詳細・チーム詳細と同じ buildSurnameMap。
  // 同じチームに同じ名字の選手がいる場合はフルネームのまま）
  const narrow = useMediaQuery("(max-width: 560px)");
  const assistSurnameById = useMemo(() => {
    const byTeam = new Map<string, { id: string; name: string }[]>();
    for (const p of situationalStatsPlayers ?? []) byTeam.set(p.teamId, [...(byTeam.get(p.teamId) ?? []), { id: p.playerId, name: p.name }]);
    return buildSurnameMap([...byTeam.values()]);
  }, [situationalStatsPlayers]);
  const assistPlayerName = (playerId: string): string =>
    (narrow ? assistSurnameById.get(playerId) : undefined) ?? situationalStatsPlayerNameById.get(playerId) ?? playerId;
  // 選手の所属チームはシーズン内移籍で複数に分かれうるため、players.jsonの単一teamIdには頼らず
  // 試合ログから動的に導出する（resolveOwnTeam参照）。situationalStatsLogsは本来この下の
  // 早期returnの後で計算していたが、この節のフックが参照する必要があるため早期returnより前に
  // 前倒しした（player/playersには依存しないため安全）
  const situationalStatsLogs = careerData?.find((cd) => cd.season === situationalStatsSeason)?.logs;

  // 「シチュエーション別成績」のQ別/前後半トグル用: 選択中シーズン（situationalStatsSeason）の
  // 出場試合のみが対象（careerData全体ではなく、こちらは1シーズン分のみで済む）。上の
  // 「シーズン別成績」用effectとperiodRawGames・periodRawGamesRequestedRefを共有する
  // （scheduleKeyはサイト全体で一意のため衝突しない）
  useEffect(() => {
    // 「アシストの関係性」（Batch 3）はPlayByPlaysが常に必要なため、「スタッツ」タブが
    // 開いている間はQ別/前後半トグルの選択に関わらず取得する（チーム詳細ページの
    // 「選手スタッツ」タブと同じ「Misc系の正確性を優先し0コスト経路は設けない」方針）
    const option = seasonPeriodOption(situationalStatsPeriod);
    // 「アシストの関係性」「オンコート/オフコート比較」は画面の下のほうにあるので、その欄に近づいたとき（assistSectionNear）に試合の元ファイルを読む
    const needsRawGames = (tab === "stats" && assistSectionNear) || (!!option && option.periods !== null);
    if (!needsRawGames || !situationalStatsLogs) return;
    const needed = situationalStatsLogs
      .filter((g) => g.min > 0 && !periodRawGamesRequestedRef.current.has(g.scheduleKey))
      .map((g) => ({ season: situationalStatsSeason, scheduleKey: g.scheduleKey }));
    if (needed.length === 0) return;
    loadPeriodRawGames(needed);
  }, [situationalStatsPeriod, situationalStatsLogs, situationalStatsSeason, tab, assistSectionNear, periodRawGamesRetryNonce, loadPeriodRawGames]);

  // やり直しても読めなかった試合の数（読み込み中は0）。「シーズン別成績」は、期間が「試合」以外のとき全シーズンの出場試合、
  // 「シチュエーション別成績」は、選択中シーズンの出場試合（アシストの関係性・オンコート/オフコートは「スタッツ」タブでは常に生データを使う）が対象
  // 「シーズン別成績」「シチュエーション別成績」の表の Q別・前後半は、シーズンごとのピリオド別の索引から組み立てる（DESIGN.md 256章。
  // 以前は出場した全試合の生データを読んでいた）。区間を選んだときだけ読む
  const careerSeasons = useMemo(() => (careerData ?? []).map((cd) => cd.season), [careerData]);
  const breakdownPeriodSources = useSeasonPeriodSources(careerSeasons, seasonBreakdownPeriod !== "all", league);
  const situationalPeriodSeasons = useMemo(() => [situationalStatsSeason], [situationalStatsSeason]);
  const situationalPeriodSources = useSeasonPeriodSources(situationalPeriodSeasons, situationalStatsPeriod !== "all", league);
  const situationalFailedCount = useMemo(() => {
    if (periodRawGamesLoading || !situationalStatsLogs) return 0;
    return situationalStatsLogs.filter((l) => l.min > 0 && periodRawGamesFailed.has(l.scheduleKey)).length;
  }, [periodRawGamesLoading, situationalStatsLogs, periodRawGamesFailed]);

  const situationalStatsGameTeams = useMemo(
    () => (situationalStatsSummaries ? buildGameTeamsByScheduleKey(situationalStatsSummaries) : new Map()),
    [situationalStatsSummaries],
  );
  const situationalStatsOwnTeamByScheduleKey = useMemo(() => {
    const map = new Map<string, GameTeamInfo>();
    for (const log of situationalStatsLogs ?? []) {
      if (log.min <= 0) continue;
      const own = resolveOwnTeam(log, situationalStatsGameTeams);
      if (own) map.set(log.scheduleKey, own);
    }
    return map;
  }, [situationalStatsLogs, situationalStatsGameTeams]);
  const situationalStatsTeamIds = [...new Set([...situationalStatsOwnTeamByScheduleKey.values()].map((t) => t.teamId))];
  const { data: situationalStatsTeamGameLogsByTeam } = useJsonData(
    () =>
      tab === "stats" && situationalStatsTeamIds.length > 0
        ? Promise.all(
            situationalStatsTeamIds.map(
              async (teamId) => [teamId, await fetchTeamGameLogs(situationalStatsSeason, teamId, league)] as const,
            ),
          ).then((entries) => new Map(entries))
        : Promise.resolve(new Map<string, TeamGameLog[]>()),
    [tab, situationalStatsSeason, situationalStatsTeamIds.join("|"), league],
  );
  const situationalStatsBackToBack = useMemo(
    () => (situationalStatsSummaries ? buildBackToBackStatus(situationalStatsSummaries) : undefined),
    [situationalStatsSummaries],
  );

  // 「対戦相手別」タブ: 試合ログ・所属チームごとの分母は、通算成績と同じ全シーズン分の読み込み（careerData・careerTeamData）を使い回す。
  // Shooting だけは、選んだシーズンの出場した試合のスポーツナビの記録（この選手のシュート）を読む
  // 「Q別」タブ: 試合ログ・所属チームごとの分母は、通算成績と同じ全シーズン分の読み込みを使い回す
  const quarterLogsAllTeams = careerData?.find((cd) => cd.season === season)?.logs;
  const quarterTeamInfo = careerTeamData?.get(season);
  const quarterLogs = useMemo(
    () => quarterLogsAllTeams && logsOfTeam(quarterLogsAllTeams, quarterTeamInfo?.ownTeamAllByScheduleKey, selTeamId),
    [quarterLogsAllTeams, quarterTeamInfo, selTeamId],
  );
  const opponentSplitSeasons = useMemo(() => [...(careerData ?? [])].map((cd) => cd.season).reverse(), [careerData]);
  const opponentSplitSeason = opponentSplitSeasons.includes(opponentSplitSeasonState) ? opponentSplitSeasonState : (opponentSplitSeasons[0] ?? opponentSplitSeasonState);
  const opponentSplitLogsAllTeams = careerData?.find((cd) => cd.season === opponentSplitSeason)?.logs;
  const opponentSplitTeamInfo = careerTeamData?.get(opponentSplitSeason);
  const opponentSplitLogs = useMemo(
    () => opponentSplitLogsAllTeams && logsOfTeam(opponentSplitLogsAllTeams, opponentSplitTeamInfo?.ownTeamAllByScheduleKey, selTeamId),
    [opponentSplitLogsAllTeams, opponentSplitTeamInfo, selTeamId],
  );
  const opponentSplitYahooSupported = seasons?.find((s) => s.season === opponentSplitSeason)?.yahooPbp ?? false;

  // 試合ログ・Q別・On-Court Foreign・出場有無・対戦相手別の詳細フィルタ（比較タブと同じ軸。試合を絞ってから今の集計に渡す。DESIGN.md 517章）。
  // 対戦相手の勝率・前半戦／後半戦の境目は、そのタブのシーズンの日程から出す（対戦相手別はタブのシーズン、ほかはページのシーズン）
  const tabFilterSeason = tab === "opponentSplit" ? opponentSplitSeason : season;
  const tabFilterWanted = tab === "gamelog" || tab === "quarter" || tab === "foreign" || tab === "playedSplit" || tab === "opponentSplit";
  const { data: tabFilterSummaries } = useJsonData(
    () => (tabFilterWanted ? fetchGameSummaries(tabFilterSeason, league) : Promise.resolve(null)),
    [tabFilterWanted, tabFilterSeason, league],
    { discardStale: true },
  );
  const tabFilterOpponentRecords = useOpponentRecords(tabFilterSummaries, tabFilterSeason, league);
  const tabFilterCtx = {
    season: tabFilterSeason,
    league,
    opponentRecords: tabFilterOpponentRecords,
    divisionHistory,
    opponentDivisions: opponentDivisionChoices(divisionHistory, tabFilterSeason, league),
  };
  // 試合ログはポストシーズンも並ぶので、前半戦・後半戦の呼び名は合算と同じ書き方にする（561章）
  const gameLogSituational = useHalfForGameType(useTabSituationalFilter(pk("gameLogSituationalFilter"), tabFilterCtx), "both");
  const quarterSituational = useHalfForGameType(useTabSituationalFilter(pk("quarterSituationalFilter"), tabFilterCtx), quarterGameType);
  const foreignSituational = useTabSituationalFilter(pk("foreignSituationalFilter"), tabFilterCtx);
  const playedSituational = useTabSituationalFilter(pk("playedSituationalFilter"), tabFilterCtx);
  const opponentSplitSituational = useHalfForGameType(useTabSituationalFilter(pk("opponentSplitSituationalFilter"), tabFilterCtx), opponentSplitGameType);
  const quarterOwnTeamOf = (g: { scheduleKey: string }) => quarterTeamInfo?.ownTeamByScheduleKey.get(g.scheduleKey)?.teamId;
  // 試合区分で絞ってから詳細フィルタ（比較タブ・チーム詳細と同じ順。直近N試合は、選んだ区分の中の最後のN試合）
  const quarterLogsFiltered = useMemo(
    () => (quarterLogs && quarterSituational.active ? quarterSituational.apply(filterByGameType(quarterLogs, quarterGameType), quarterOwnTeamOf) : quarterLogs),
    [quarterLogs, quarterSituational, quarterTeamInfo, quarterGameType], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const opponentSplitLogsFiltered = useMemo(
    () =>
      opponentSplitLogs && opponentSplitSituational.active
        ? opponentSplitSituational.apply(filterByGameType(opponentSplitLogs, opponentSplitGameType), (g) => opponentSplitTeamInfo?.ownTeamByScheduleKey.get(g.scheduleKey)?.teamId)
        : opponentSplitLogs,
    [opponentSplitLogs, opponentSplitSituational, opponentSplitTeamInfo, opponentSplitGameType],
  );
  // 試合ログ: 選んでいるときは、条件に合う出場した試合だけ（出場しなかった試合・記録の無い試合は条件で判定できないので出さない）
  const gameLogSituationalKeys = useMemo(
    () =>
      gameLogs && gameLogSituational.active
        ? new Set(gameLogSituational.apply(logsOfTeam(gameLogs, gameLogOwnTeamByScheduleKey, selTeamId), (g) => gameLogOwnTeamByScheduleKey.get(g.scheduleKey)?.teamId).map((g) => g.scheduleKey))
        : null,
    [gameLogs, gameLogSituational, gameLogOwnTeamByScheduleKey, selTeamId],
  );
  const gameLogRowsShown = useMemo(
    () =>
      (gameLogSituationalKeys
        ? gameLogTableRows.filter((r) => r.kind === "box" && gameLogSituationalKeys.has(gameLogRowInfo(r).scheduleKey))
        : gameLogTableRows
      ).filter((r) => selTeamId === null || gameLogTeamOf(r) === selTeamId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gameLogTableRows, gameLogSituationalKeys, selTeamId],
  );
  const opponentSplitNeedsShots =
    tab === "opponentSplit" && opponentSplitCategory === "shooting" && opponentSplitYahooSupported && !!opponentSplitLogsAllTeams && !!playerId;
  const { data: opponentSplitShots, loading: opponentSplitShotsLoading } = useJsonData(
    () =>
      opponentSplitNeedsShots && opponentSplitLogsAllTeams
        ? Promise.all(
            opponentSplitLogsAllTeams
              .filter((g) => g.min > 0)
              .map(async (g) => {
                const pbp = await fetchYahooGamePbp(opponentSplitSeason, g.scheduleKey, league);
                return [g.scheduleKey, pbp?.shots.filter((sh) => sh.playerId === playerId) ?? []] as const;
              }),
          ).then((entries) => new Map(entries))
        : Promise.resolve(null),
    [opponentSplitNeedsShots, opponentSplitSeason, playerId, opponentSplitLogsAllTeams, league],
  );

  // アシストの関係性（Batch 3）: 「誰へのアシストが多いか」「誰からのアシストで得点が多いか」を、
  // シチュエーション別成績と同じ絞り込み（レギュラー/プレーオフ/合算・Q別/前後半）で集計する。
  // buildAssistPairs()（18章）を試合ごとに呼び、assisterId/scorerIdがこの選手のペアだけ拾い出す
  const situationalStatsAssistPeriodOption = seasonPeriodOption(situationalStatsPeriod);
  // 表示するチームで絞ったもの（所属チームが読めるまで undefined）
  const situationalTeamLogs = useMemo(
    () =>
      selTeamId === null || !situationalStatsLogs
        ? situationalStatsLogs
        : situationalStatsSummaries
          ? logsOfTeam(situationalStatsLogs, situationalStatsOwnTeamByScheduleKey, selTeamId)
          : undefined,
    [selTeamId, situationalStatsLogs, situationalStatsSummaries, situationalStatsOwnTeamByScheduleKey],
  );
  const assistRelationships = useMemo(() => {
    if (!playerId || !situationalTeamLogs) return null;
    const scopedLogs = filterByGameType(situationalTeamLogs, situationalStatsGameType).filter((g) => g.min > 0);
    const given = new Map<string, AssistPair>();
    const received = new Map<string, AssistPair>();
    // この選手のアシストの数（相手ごと・相手不明）。PBP の無い試合（手入力の試合など）は分子・分母の両方から外す
    const ownAssists = emptyAssistDistribution();
    const assistPeriods = situationalStatsAssistPeriodOption.periods;
    let assistGames = 0;
    let assistNoPbpGames = 0;
    let ownMade2m = 0;
    let ownMade3m = 0;
    let ownMadeFtm = 0;
    let readyCount = 0;
    for (const g of scopedLogs) {
      const rawGame = periodRawGames.get(g.scheduleKey);
      if (!rawGame) continue;
      readyCount++;
      // クラッチタイムは、試合の生データにクラッチタイムのプレー（仮のピリオド）を足した写しで数える。クラッチタイムにならなかった試合は数えない（設計書375章）
      const game = situationalStatsPeriod === "clutch" && rawGame.raw.PlayByPlays.length > 0 ? gameWithClutchView(rawGame) : rawGame;
      if (!game) continue;
      if (game.raw.PlayByPlays.length === 0) {
        assistNoPbpGames++;
      } else {
        assistGames++;
        const own = countAssistDistribution(game.raw.PlayByPlays, assistPeriods).get(playerId);
        if (own) addAssistDistribution(ownAssists, own);
      }
      for (const pair of buildAssistPairs(game.raw.PlayByPlays, situationalStatsAssistPeriodOption)) {
        if (pair.assisterId === playerId) {
          const entry = given.get(pair.scorerId) ?? {
            assisterId: playerId,
            scorerId: pair.scorerId,
            count: 0,
            assisted2m: 0,
            assisted3m: 0,
            assistedFtm: 0,
          };
          entry.count += pair.count;
          entry.assisted2m += pair.assisted2m;
          entry.assisted3m += pair.assisted3m;
          entry.assistedFtm += pair.assistedFtm;
          given.set(pair.scorerId, entry);
        }
        if (pair.scorerId === playerId) {
          const entry = received.get(pair.assisterId) ?? {
            assisterId: pair.assisterId,
            scorerId: playerId,
            count: 0,
            assisted2m: 0,
            assisted3m: 0,
            assistedFtm: 0,
          };
          entry.count += pair.count;
          entry.assisted2m += pair.assisted2m;
          entry.assisted3m += pair.assisted3m;
          entry.assistedFtm += pair.assistedFtm;
          received.set(pair.assisterId, entry);
        }
      }
      for (const e of game.raw.PlayByPlays) {
        if (e.PlayerID1 !== playerId || !periodInRange(situationalStatsAssistPeriodOption, e.Period)) continue;
        if (e.ActionCD1 === 3 || e.ActionCD1 === 4) ownMade2m++;
        else if (e.ActionCD1 === 1) ownMade3m++;
        else if (e.ActionCD1 === 7) ownMadeFtm++;
      }
    }
    const givenList: GivenAssistRow[] = [...ownAssists.byScorer]
      .map(([scorerId, count]) => {
        const pair = given.get(scorerId) ?? { assisterId: playerId, scorerId, count: 0, assisted2m: 0, assisted3m: 0, assistedFtm: 0 };
        return { ...pair, count, sharePct: assistSharePct(count, ownAssists.total) };
      })
      .sort((a, b) => b.count - a.count);

    const receivedRaw = [...received.values()];
    const assisted2mSum = receivedRaw.reduce((s, r) => s + r.assisted2m, 0);
    const assisted3mSum = receivedRaw.reduce((s, r) => s + r.assisted3m, 0);
    const assistedFtmSum = receivedRaw.reduce((s, r) => s + r.assistedFtm, 0);
    const ownReceivedCountTotal = assisted2mSum + assisted3mSum + assistedFtmSum;
    const ownReceivedPointsTotal = assisted2mSum * 2 + assisted3mSum * 3 + assistedFtmSum;
    const receivedList: ReceivedAssistRow[] = receivedRaw.map((entry) => {
      const points = entry.assisted2m * 2 + entry.assisted3m * 3 + entry.assistedFtm;
      return {
        ...entry,
        countSharePct: ownReceivedCountTotal > 0 ? (100 * entry.count) / ownReceivedCountTotal : null,
        pointsSharePct: ownReceivedPointsTotal > 0 ? (100 * points) / ownReceivedPointsTotal : null,
      };
    });
    const unassisted = {
      assisted2m: Math.max(0, ownMade2m - assisted2mSum),
      assisted3m: Math.max(0, ownMade3m - assisted3mSum),
      assistedFtm: Math.max(0, ownMadeFtm - assistedFtmSum),
    };
    const unassistedCount = unassisted.assisted2m + unassisted.assisted3m + unassisted.assistedFtm;
    if (unassistedCount > 0) {
      receivedList.push({
        assisterId: UNASSISTED_SENTINEL,
        scorerId: playerId,
        count: unassistedCount,
        assisted2m: unassisted.assisted2m,
        assisted3m: unassisted.assisted3m,
        assistedFtm: unassisted.assistedFtm,
        countSharePct: null,
        pointsSharePct: null,
      });
    }
    receivedList.sort((a, b) => b.count - a.count);
    return {
      given: givenList,
      givenTotal: ownAssists.total,
      givenUnknown: ownAssists.unknown,
      givenUnknownPct: assistSharePct(ownAssists.unknown, ownAssists.total),
      givenGames: assistGames,
      givenNoPbpGames: assistNoPbpGames,
      received: receivedList,
      dataReady: readyCount === scopedLogs.length,
    };
  }, [playerId, situationalTeamLogs, situationalStatsGameType, periodRawGames, situationalStatsAssistPeriodOption, situationalStatsPeriod]);

  // オンコート/オフコート比較（Batch 4）: reconstructOnCourt()の在コート区間と、
  // 「よく使われるラインナップ」（78章）と同じポゼッション推定ロジックを再利用し、選手が
  // オンコート/オフコートだった時間帯それぞれの自チーム・相手チームのORtg/DRtg・シュート
  // 成功率を集計する。この選手が出場した試合のみを対象にする（既存の個人オンコート/
  // オフコート純得失点＝advanced.onCourtNet/offCourtNetと同じ「出場試合内で完結させる」方針）
  const onOffSplit = useMemo((): { merged: OnOffSplit; dataReady: boolean } | null => {
    if (!playerId || !situationalTeamLogs) return null;
    const scopedLogs = filterByGameType(situationalTeamLogs, situationalStatsGameType).filter((g) => g.min > 0);
    const substitutionModel = substitutionModelForSeason(situationalStatsSeason);
    // 試合ログの出場中の材料から、ランキングの On/Off と同じ計算で出す（DESIGN.md 304章。372章で 2016-17〜2019-20 も）。
    // 出場中の数え上げが無いシーズン（今は無い）だけ、今までの計算（在コートの復元から推定）のまま
    if (!onCourtShareSeasonUnsupported(situationalStatsSeason)) {
      if (!situationalStatsTeamGameLogsByTeam) return { merged: mergeOnOffSplits([]), dataReady: false };
      const teamLogOf = (g: PlayerGameLog) => {
        const teamId = situationalStatsOwnTeamByScheduleKey.get(g.scheduleKey)?.teamId;
        return teamId ? situationalStatsTeamGameLogsByTeam.get(teamId)?.find((t) => t.scheduleKey === g.scheduleKey) : undefined;
      };
      return { merged: onOffSplitFromLogs(scopedLogs, teamLogOf), dataReady: true };
    }
    const splits: OnOffSplit[] = [];
    let readyCount = 0;
    for (const g of scopedLogs) {
      const game = periodRawGames.get(g.scheduleKey);
      if (!game) continue;
      readyCount++;
      const ownTeamId = situationalStatsOwnTeamByScheduleKey.get(g.scheduleKey)?.teamId;
      if (!ownTeamId || game.raw.PlayByPlays.length === 0) continue;
      const onCourt = reconstructOnCourt(
        game.raw.PlayByPlays,
        game.raw.HomeBoxscores,
        game.raw.AwayBoxscores,
        game.homeTeam.id,
        game.awayTeam.id,
        onCourtPeriodCount(game.season, game.quarterScores.home.length, game.raw.PlayByPlays),
        substitutionModel,
      );
      const playerIntervals = onCourt.intervals.filter((iv) => iv.playerId === playerId && iv.teamId === ownTeamId);
      splits.push(computeGameOnOffSplit(game, ownTeamId, playerIntervals));
    }
    return { merged: mergeOnOffSplits(splits), dataReady: readyCount === scopedLogs.length };
  }, [
    playerId,
    situationalTeamLogs,
    situationalStatsGameType,
    situationalStatsSeason,
    situationalStatsOwnTeamByScheduleKey,
    situationalStatsTeamGameLogsByTeam,
    periodRawGames,
  ]);

  // 各スロットのctxを組み立てる。レギュラー/プレーオフ/合算はcompareGameType（共有トグル）で
  // 先に絞り込んでから、スロットごとのシチュエーション別フィルタ（kindのみ。includePlayoffsは
  // compareGameTypeに一本化するため常にtrueを渡し、filterGameLogs内の二重絞り込みを避ける）を
  // 適用する。シーズン内移籍で複数チームに分かれる場合はbuildTeamSplitRowsの「複数チーム」合算行
  // （常に配列の最後）を1スロット1列として使う
  // PER・Shooting・Profile・Career の元（選手のシーズンの記録。試合ログの絞り込みに左右されない）。枠は2つ固定
  const compareExtras = ([0, 1] as const).map((i) =>
    // eslint-disable-next-line react-hooks/rules-of-hooks
    usePlayerCompareExtra({ season: compareSlots[i].season, league, playerId: playerId ?? "", active: tab === "compare" && !!compareSlots[i].season, needCareer: compareTab === "career" }),
  );
  const compareFiltered = ([0, 1] as const).map((i) => selTeamId !== null || compareGameType !== "regular" || !isDefaultFilter(compareSlots[i].filter));
  const compareRows: ComparisonRow<CompareColumnData>[] = compareSlots
    .map((slot, i): ComparisonRow<CompareColumnData> | null => {
      if (!slot.season || !careerData) return null;
      const logs = careerData.find((cd) => cd.season === slot.season)?.logs;
      if (!logs) return null;
      const teamInfo = careerTeamData?.get(slot.season);
      const gameTypeScoped = filterByGameType(logsOfTeam(logs, teamInfo?.ownTeamAllByScheduleKey, selTeamId), compareGameType);
      const filtered = filterGameLogs(
        gameTypeScoped,
        { ...slot.filter, includePlayoffs: true },
        compareOpponentRecords[i],
        divisionHistory,
        slot.season,
        (g) => teamInfo?.ownTeamByScheduleKey.get(g.scheduleKey)?.teamId,
        league,
      );
      if (filtered.length === 0) return null;
      const seasonStartYear = Number(slot.season.split("-")[0]);
      // USG%・%-shareの分母は、絞り込み後の試合（かつそのチームの試合）だけに限定する
      // （usePlayerCompareSlotと同じ。シーズン全体のチーム総計だと分子と食い違う）
      const slotTeamTotals = teamInfo
        ? sumTeamTotalsForLogs(filtered, teamInfo.ownTeamByScheduleKey, teamInfo.teamLogsByTeamId)
        : new Map<string, TeamSeasonRawTotals>();
      const splitRows = buildTeamSplitRows(
        `slot${i}`,
        filtered,
        teamInfo?.ownTeamByScheduleKey ?? new Map(),
        slotTeamTotals,
        "perGame",
        seasonStartYear,
      );
      const combined = splitRows[splitRows.length - 1];
      if (!combined) return null;
      return {
        item: {
          key: `slot${i}`,
          label: describeSituationalFilter(slot.season ?? null, slot.filter, compareGameType, compareBiweek[i]),
          ctx: combined.ctx,
          // G（出場した試合）と同じ試合での所属チームの勝敗
          record: recordOfLogs(combined.logs),
          // DD2・TD3（個人詳細のシーズン別成績と同じ数え方・同じ試合）
          ddtd: countDoubleTripleDoubles(combined.logs),
          summary: compareExtras[i]!.summary,
          career: compareExtras[i]!.career,
          filtered: compareFiltered[i]!,
          season: slot.season,
        },
        season: slot.season,
      };
    })
    .filter((r): r is ComparisonRow<CompareColumnData> => r !== null);

  // 2026-27 以降は、そのシーズン・リーグの登録区分の記録（外国籍・帰化・アジア特別枠・見做し日本人・シーズン途中の変更。DESIGN.md 298章）
  const { data: seasonRegistrations } = useJsonData(
    () => (splitClassificationSeason(season) ? loadSeasonRegistrations(season, league).catch(() => null) : Promise.resolve(null)),
    [season, league],
  );
  // 読み込み中・エラーの早期リターンも v2 の範囲に入れる（ページ見出し等の見た目を揃える）
  const v2 = (node: ReactNode) => (
    <div className="player-detail-page" data-design="v2">
      {node}
    </div>
  );
  if (playersLoading) return v2(<p className="loading">読み込み中...</p>);
  if (playersError) return v2(<p className="error-message">{playersError}</p>);

  const player = players?.find((p) => p.playerId === playerId);
  if (!player) {
    return v2(
      <>
        <p className="error-message">
          {playerId && playerInOtherLeague
            ? `この選手は、${leagueName(league, season)} の${season}シーズンには出場がありません`
            : "選手が見つかりませんでした"}
        </p>
        {playerId && playerInOtherLeague && (
          <p>
            {/* もう一方のリーグには出場がある（昇格・降格・移籍した選手） */}
            <Link to={`/players/${playerId}?season=${season}&league=${otherLeague}`}>
              {leagueName(otherLeague, season)} {season}シーズンの成績を見る
            </Link>
          </p>
        )}
      </>,
    );
  }

  const accentColor = teamColors?.[player.teamId]?.primary;
  // チームを選んでいるときは、そのシーズンのそのチームの色
  const shotChartColor = (selTeamId !== null ? teamColorOf(currentTeamColors, selTeamId, season)?.primary : undefined) ?? accentColor;
  // 全チームの合算（「すべて」「合算」）では、シュートの印を、その試合で所属していたチームの色にする
  const shotChartTeams =
    selTeamId === null && seasonTeamOptions && seasonTeamOptions.length >= 2
      ? seasonTeamOptions
          .map((t) => ({
            label: t.label,
            color: teamColorOf(currentTeamColors, t.teamId, season)?.primary ?? "var(--accent)",
            shots: new Set(filteredSeasonShotGames.filter((g) => g.teamId === t.teamId).flatMap((g) => g.shots)),
          }))
          .filter((t) => t.shots.size > 0)
      : undefined;
  // 見出し・保存ファイル名に使う名前。チームを選んでいるときは「選手名（東京SR）」
  const playerTitle = withTeamLabel(player.name, teamSelLabel);
  const nameHistory = playerHistory?.find((h) => h.playerId === player.playerId)?.names ?? [];
  // 両リーグの個人賞（B.ONE 側の年間表彰〔B2 レギュラーシーズンMVP〕は「(B2)」を添える。部門別表彰は両方のファイルにあるので1つにまとめる）
  const playerAwardList = (() => {
    const seen = new Set<string>();
    const list: { season: string; name: string; category?: string }[] = [];
    const oneAwards = (onePlayerAwards?.[player.playerId] ?? []).map((a) => ({ ...a, category: a.category ?? (a.season < "2026-27" ? "B2" : "B.ONE") }));
    for (const a of [...(playerAwards?.[player.playerId] ?? []), ...oneAwards]) {
      const key = `${a.season}|${a.name}|${a.category ?? ""}`;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(a);
    }
    return list.sort((a, b) => b.season.localeCompare(a.season));
  })();

  // 優勝回数: レギュラーシーズン終了時に優勝チームに所属していたシーズン（出場0試合を含む）。判定はランキングの Career と同じ
  // （scripts/aggregate-player-careers.ts の championships。DESIGN.md 147章）
  const championshipSeasons: { season: string; teamId: string; teamName: string }[] = [
    ...(playerCareers?.championships[player.playerId] ?? []),
  ];
  championshipSeasons.sort((a, b) => b.season.localeCompare(a.season));
  // B.ONE 側（旧B2 のプレーオフ・B.ONE のプレーオフ）の優勝。B.PREMIER（旧B1）の優勝とは別の欄
  const oneChampionshipSeasons = [...(onePlayerCareers?.championships[player.playerId] ?? [])].sort((a, b) => b.season.localeCompare(a.season));

  // レーダーチャートのパーセンタイル算出対象は、所属チーム試合数の85%以上に出場した選手のみに
  // 絞り込む（出場が少なく数値が振れやすい選手を母集団から除くため。DESIGN.md参照）。
  // ただし閲覧中の選手自身は、この条件を満たさなくても常にプロット対象に含める
  // （比較先の母集団を絞るだけで、自分の値が消えるわけではないようにする）
  const radarEligiblePool = players ? filterPlayersByGamesPlayedRatio(players, teams ?? []) : [];
  const radarPool = radarEligiblePool.some((p) => p.playerId === player.playerId)
    ? radarEligiblePool
    : [...radarEligiblePool, player];
  const radarData = radarPool.length > 1 ? buildPlayerRadarData(player, radarPool) : [];

  // 「シチュエーション別成績」: 選択中シーズンの試合ログをレギュラー/プレーオフ/合算で絞った上で、
  // 各グループ・各行（例: ホーム/アウェイ）ごとに、試合ログから動的に導出した所属チーム単位で
  // 個別のSeasonBoxscoreCtxを組み立てる（シーズン内移籍でチームが複数に分かれる場合は
  // buildTeamSplitRowsがチーム別行＋合計行に分ける。1チームのみなら1行のみ）。
  // 表示は常に平均（1試合あたり）固定（合計だと行ごとの試合数の違いで比較しづらいため）
  const situationalStatsScopedLogs = situationalTeamLogs
    ? filterByGameType(situationalTeamLogs, situationalStatsGameType)
    : [];

  const situationalStatsPeriodOption = seasonPeriodOption(situationalStatsPeriod);

  const rowsForSelection = (rows: SituationalStatsRow[]) => (combinedOnly ? combinedRowsOnly(rows) : rows);
  const buildSituationalStatsRows = (rowKey: string, rowLabel: string, matched: PlayerGameLog[]): SituationalStatsRow[] => {
    const seasonStartYear = Number(situationalStatsSeason.split("-")[0]);
    // USG%・%-shareの分母は、この行のmatched（絞り込み後）の試合だけに限定する（行ごとに再集計）
    const rowTeamTotals = sumTeamTotalsForLogs(
      matched,
      situationalStatsOwnTeamByScheduleKey,
      situationalStatsTeamGameLogsByTeam ?? new Map<string, TeamGameLog[]>(),
    );
    return buildTeamSplitRowsFromPeriodSource(
      rowKey,
      matched,
      situationalStatsOwnTeamByScheduleKey,
      rowTeamTotals,
      situationalStatsDisplayMode,
      seasonStartYear,
      player.playerId,
      situationalStatsPeriod,
      situationalPeriodSources.sources.get(situationalStatsSeason),
    ).map((r) => ({
      key: r.key,
      label: rowLabel,
      teamLabel: r.teamLabel,
      teamId: r.teamId,
      ctx: r.ctx,
      isCombined: r.isCombined,
      logs: r.logs,
      oppWinPctAvg: computeOpponentWinPctAvg(r.logs, situationalStatsOpponentRecords),
      record: playerRecordOfLogs(r.logs, player.playerId, situationalStatsPeriod, situationalPeriodSources.sources.get(situationalStatsSeason)),
    }));
  };

  // 場面の一覧はチーム詳細の選手スタッツタブと共通（設計書518章）
  const situationalStatsGroupDefs: SituationalStatsGroupDef[] = playerSituationGroupDefs({
    season: situationalStatsSeason,
    league,
    divisionHistory,
    opponentRecords: situationalStatsOpponentRecords,
    backToBack: situationalStatsBackToBack,
    monthsWithData: playedMonths(situationalStatsScopedLogs),
    recentKeys: recentPlayedKeys(situationalStatsScopedLogs),
    ownTeamOf: (key) => situationalStatsOwnTeamByScheduleKey.get(key)?.teamId,
    biweekPeriods: situationalStatsBiweekPeriods,
  });

  // シューティングタブ選択時のみ、グループ横断で各行のショット内訳（breakdown）を組み立てる。
  // 列（シュートタイプ×2P/3P×M/A/%）はグループ横断の全行に出現するシュートタイプの和集合から作る
  // （TeamsListPage・shotTypeEntityColumnsと同じ「エンティティ1行=1エンティティ」パターン）
  const situationalStatsRawGroups = situationalStatsGroupDefs
    .map((group) => ({
      key: group.key,
      label: group.label,
      rows: group.rows.flatMap((row) => rowsForSelection(buildSituationalStatsRows(row.key, row.label, situationalStatsScopedLogs.filter(row.predicate)))),
    }))
    .filter((group) => group.rows.length > 0);

  if (situationalStatsTab === "shooting") {
    for (const group of situationalStatsRawGroups) {
      for (const row of group.rows) {
        row.breakdown = buildShotTypeBreakdown(row.logs.flatMap((l) => careerShots.get(l.scheduleKey) ?? []));
      }
    }
  }
  const situationalStatsShotTypeKeys =
    situationalStatsTab === "shooting"
      ? sortShotTypeKeys([
          ...new Set(situationalStatsRawGroups.flatMap((g) => g.rows.flatMap((r) => Object.keys(r.breakdown ?? {})))),
        ])
      : [];
  const situationalStatsShotColumns: Column<SituationalStatsRow>[] =
    situationalStatsTab === "shooting"
      ? shotTypeEntityColumns<SituationalStatsRow>(
          situationalStatsShotTypeKeys,
          (r) => r.breakdown,
          situationalStatsDisplayMode === "total" ? "total" : "perGame",
          (r) => r.ctx.raw.gamesPlayed,
        )
      : [];

  const situationalStatsRowSortValue = (row: SituationalStatsRow, key: string): number | string => {
    switch (key) {
      case "label":
        return row.label;
      case "team":
        return teamReadingSortValue(row.teamLabel);
      case "oppWinPct":
        return row.oppWinPctAvg ?? -1;
      case "record":
        return row.record.wins - row.record.losses + row.record.wins / 1000;
      case "winpct":
        return playerWinPct(row.record) ?? -1;
      default: {
        if (situationalStatsTab === "shooting") {
          const col = situationalStatsShotColumns.find((c) => c.key === key);
          return col ? col.sortValue(row) : 0;
        }
        const col = seasonBoxColumnsWithFtrPpp(situationalStatsTab, foulColumnsSplit([situationalStatsSeason])).find((c) => c.key === key);
        return col ? col.value(row.ctx, situationalStatsDisplayMode) : 0;
      }
    }
  };
  // 並べ替えは、同じ区分の行（チーム別の行と合計行）をひとまとまりにして動かす
  const sortSituationalStatsRows = (rows: SituationalStatsRow[]): SituationalStatsRow[][] =>
    sortGroups(
      groupConsecutive(rows, (r) => r.key.slice(0, r.key.lastIndexOf("|"))),
      situationalStatsSortKey ? { key: situationalStatsSortKey, dir: situationalStatsSortDir } : null,
      situationalStatsSortKey ? { [situationalStatsSortKey]: (r) => situationalStatsRowSortValue(r, situationalStatsSortKey) } : {},
    );
  const handleSituationalStatsHeaderClick = (key: string) => {
    if (key === situationalStatsSortKey) {
      setSituationalStatsSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSituationalStatsSortKey(key);
      setSituationalStatsSortDir("desc");
    }
  };
  const situationalStatsSortIndicator = (key: string) => (
    <SortMark active={situationalStatsSortKey === key} descending={situationalStatsSortDir === "desc"} />
  );
  const situationalStatsSortAria = (key: string) =>
    situationalStatsSortKey === key ? (situationalStatsSortDir === "asc" ? "ascending" : "descending") : undefined;

  // 保存画像の「チーム」の列は、複数のチームの成績が並ぶときだけ出す（1チームだけなら隠す。画面は変えない）
  const situationalMultiTeam = situationalStatsRawGroups.some(
    (g) => g.rows.some((r) => r.isCombined) || new Set(g.rows.map((r) => r.teamId ?? r.teamLabel)).size > 1,
  );
  const situationalStatsGroups = situationalStatsRawGroups.map((group) => ({ ...group, rowGroups: sortSituationalStatsRows(group.rows) }));
  const situationalMerged = situationalStatsGroups.some((g) => hasMergedGroup(g.rowGroups));

  // 各セクションに出す「選択中の条件」（Batch 4、DESIGN.md 98章）。ラベルは、そのセクションの
  // useMemo/useEffectが実際に参照しているステートから作る（タイトルと実際の絞り込みを食い違わせない）。
  // 「スタッツ」タブ内でも、セクションごとに従うトグルが違う（離れたトグルに連動するセクションがある）:
  //   シーズン別成績 → gameTypeFilter/seasonBreakdownPeriod/seasonDisplayMode/seasonBreakdownTab
  //   シチュエーション別成績・アシスト・オンコート → situationalStatsSeason/GameType（アシストのみPも）
  //   ショットチャート → gameTypeFilter（シーズン別成績と共通）・ページのseason・shotChartFilters/shotChartPeriod
  const seasonBoxCategoryLabel = (key: SeasonBoxTabKey | "shooting" | "scoringComposition" | "onoff" | "tts"): string =>
    key === "tts"
      ? PLAYER_TTS_TAB_LABEL
      : key === "onoff"
      ? ONOFF_TAB_LABEL
      : key === "shooting"
      ? CATEGORY_LABELS.shooting
      : key === "scoringComposition"
        ? CATEGORY_LABELS.scoringComposition
        : (SEASON_BOX_TABS.find((t) => t.key === key)?.label ?? key);
  // シューティングタブはシュート単位の集計のためQ別/前後半に対応していない（試合全体のときは通常どおりP軸を出す）
  const shootingPeriodNote = `※${CATEGORY_LABELS.shooting}はQ別/前後半の対象外`;
  const scoringShareReason = `${CATEGORY_LABELS.scoringComposition}のグラフはレギュラーシーズン・シーズン合計の割合で、この項目は連動しません。`;
  const seasonBreakdownConditions =
    seasonBreakdownTab === "scoringComposition"
      ? composeLabels(seasonBoxCategoryLabel(seasonBreakdownTab), SEASON_TOTAL_ONLY_LABELS)
      : seasonBreakdownTab === "tts"
      ? composeLabels(seasonBoxCategoryLabel(seasonBreakdownTab), gameTypeLabels(gameTypeFilter, null))
      : composeLabels(
    seasonBoxCategoryLabel(seasonBreakdownTab),
    displayModeLabels(seasonDisplayMode),
    // シーズン別成績は複数シーズンをまたぐ表のため「ポストシーズン」表記（DESIGN.md 128章）
    gameTypeLabels(gameTypeFilter, null),
    seasonBreakdownTab === "shooting" && seasonBreakdownPeriod !== "all"
      ? shootingPeriodNote
      : periodLabels(seasonPeriodOption(seasonBreakdownPeriod)),
  );
  const situationalSeasonLabel = compareSeasonLabel(situationalStatsSeason, league);
  const situationalStatsConditions = composeLabels(
    situationalSeasonLabel,
    seasonBoxCategoryLabel(situationalStatsTab),
    displayModeLabels(situationalStatsDisplayMode),
    gameTypeLabels(situationalStatsGameType, situationalStatsSeason),
    situationalStatsTab === "shooting" && situationalStatsPeriod !== "all"
      ? shootingPeriodNote
      : periodLabels(situationalStatsPeriodOption),
  );
  const assistConditions = composeLabels(
    situationalSeasonLabel,
    gameTypeLabels(situationalStatsGameType, situationalStatsSeason),
    periodLabels(situationalStatsAssistPeriodOption),
  );
  // オンコート/オフコート比較はQ別/前後半に対応していない（onOffSplitはsituationalStatsPeriodを参照しない）ため、
  // トグルの選択に関わらず常に試合全体で、その旨を明示する
  const onOffConditions = composeLabels(
    situationalSeasonLabel,
    gameTypeLabels(situationalStatsGameType, situationalStatsSeason),
    "試合全体（Q別/前後半は対象外）",
  );
  const shotChartConditions = composeLabels(
    `${season}シーズン`,
    gameTypeLabels(gameTypeFilter, season),
    shotChartGameFilterLabels(shotChartFilters),
    periodLabels(shotChartPeriodOption),
  );
  // フィルタバー（DESIGN.md 105章 B5）。ショットチャートは AND 条件の軸（対象期間の range は元々無い）を
  // 共通の軸定義から作り、勝敗を主要軸に上げる。チームはページ上部の「表示するチーム」で選ぶ
  const shotChartFilterAxes: FilterAxis[] = [
    ...situationalAndAxes(shotChartFilters, setShotChartFilters, {
      opponentWinRateSupported: !!shotChartGameSummaries,
      opponentLatestWinRateSupported: !!shotChartOpponentRecords?.latestWinRates,
      ownTeamDivisionSupported: !!divisionHistory && !!shotChartGameSummaries,
      opponentDivisions: opponentDivisionChoices(divisionHistory, season, league),
    }).map((a): FilterAxis => (a.id === "s.result" ? { ...a, tier: "primary" } : a)),
    periodAxis(shotChartPeriod, setShotChartPeriod, SEASON_PERIOD_OPTIONS_NO_CLUTCH),
  ];
  const clearShotChartFilters = () => {
    setShotChartFilters({});
    setShotChartPeriod("all");
  };
  // 通算成績・キャリアハイ（2タブで同じ状態を共有）
  const careerFilterAxes: FilterAxis[] = [
    simpleSelectAxis({
      id: "careerCategory",
      label: "カテゴリ",
      options: CAREER_CATEGORY_OPTIONS.map((c) => ({ value: c, label: CAREER_CATEGORY_LABELS[c] })),
      value: careerCategory,
      onChange: (v) => setCareerCategory(v as CareerCategory),
    }),
    gameTypeAxis(careerGameTypeFilter, setCareerGameTypeFilter, null),
  ];
  const careerRangeSeasons = [...new Set((careerCountTotalsSource ?? []).map((cd) => cd.season))];
  const careerRangeLabel =
    careerRangeSeasons.length === 0
      ? null
      : careerRangeSeasons[0] === careerRangeSeasons[careerRangeSeasons.length - 1]
        ? `${careerRangeSeasons[0]}シーズン`
        : `${careerRangeSeasons[0]}〜${careerRangeSeasons[careerRangeSeasons.length - 1]}シーズン`;
  const careerBaseConditions = composeLabels(
    careerCategoryLabel(
      careerCategory,
      (careerCountTotalsSource ?? []).filter((cd) => (cd.league ?? careerCategory) === "premier").map((cd) => cd.season),
      (careerCountTotalsSource ?? []).filter((cd) => (cd.league ?? careerCategory) === "one").map((cd) => cd.season),
    ),
    careerRangeLabel,
    gameTypeLabels(careerGameTypeFilter, null),
  );
  const careerConditions = composeLabels(careerBaseConditions, displayModeLabels("total"));
  // 試合ログはシーズン内の全試合（レギュラー+プレーオフ）を1試合ずつ並べる表で、G・Pのトグルは無い
  const gameLogTitle = {
    title: `${season}シーズン ${withTeamLabel("試合ログ", teamSelLabel)}：${BOXSCORE_TABS.find((t) => t.key === gameBoxTab)?.label ?? gameBoxTab}`,
    exportTitle: `${season}シーズン ${playerTitle}　試合ログ：${BOXSCORE_TABS.find((t) => t.key === gameBoxTab)?.label ?? gameBoxTab}`,
    conditions: composeLabels(`レギュラー+${postseasonLabel(season)}`, "試合全体", gameLogSituational.labels),
  };
  // 「比較」タブ: スロットごとのシーズン・シチュエーションをタイトルに、共通の軸（カテゴリ・平均・G）を条件行に出す。
  // ロジック上、ComparisonTableは常に平均（perGame）・試合全体で組み立てている（seasonBoxCompareDefs/compareRows）
  const compareSlotDescriptions = compareSlots
    .map((slot, i) => (slot.season ? `${slot.season}${formerSeasonSuffix(slot.season, league)}（${describeSituationalFilter(slot.season ?? null, slot.filter, compareGameType, compareBiweek[i])}）` : null))
    .filter((d): d is string => d !== null);
  const compareTitle = {
    title: `${playerTitle} 比較：${compareSlotDescriptions.join(" vs ")}`,
    conditions: composeLabels(
      (CATEGORY_LABELS as Record<string, string>)[compareTab] ?? compareTab,
      displayModeLabels("perGame"),
      gameTypeLabels(compareGameType, null),
      "試合全体",
    ),
  };

  // ---- 保存の窓（サイト共通の「保存」から開く。9つの内容をチェックで選んで1項目1枚）----
  // 保存の間だけ画面のタブを切り替え、描き終わるのを待ち、終わったら元のタブ・位置に戻す（チーム詳細の保存と同じ作り）
  const showForSave = async (target: DetailTab, ref: { readonly current: HTMLElement | null } | null, key: string | null, selector?: string) => {
    if (saveOriginalRef.current === null) {
      saveOriginalRef.current = {
        tab,
        scrollY: window.scrollY,
        season: seasonBreakdownTab,
        quarter: quarterCategory,
        opponent: opponentSplitCategory,
        gameBox: gameBoxTab,
      };
    }
    setTab(target);
    if (selector) {
      await waitForSaveSelector(selector);
      return;
    }
    const started = Date.now();
    while (ref && !ref.current && Date.now() - started < 10000) await new Promise((r) => setTimeout(r, 100));
    ref?.current?.scrollIntoView({ block: "center" });
    if (ref && key) await waitForSaveRender(() => ref.current, key);
  };
  const restorePlayerSave = () => {
    const original = saveOriginalRef.current;
    saveOriginalRef.current = null;
    if (!original) return;
    setTab(original.tab);
    setSeasonBreakdownTab(original.season);
    setQuarterCategory(original.quarter);
    setOpponentSplitCategory(original.opponent);
    setGameBoxTab(original.gameBox);
    setSaveTypePick({});
    window.setTimeout(() => window.scrollTo({ top: original.scrollY }), 50);
  };
  const withoutSeasonLabel = (labels: string[], label: string) => labels.filter((l) => l !== label);
  const saveName = [`${season}シーズン`, playerTitle];
  const gameTypeOfMark = (selector: string): "regular" | "playoff" | "both" => {
    const v = document.querySelector<HTMLElement>(`${selector} [data-save-game-type]`)?.dataset.saveGameType;
    return v === "playoff" || v === "both" ? v : "regular";
  };
  // キャリアハイ: 項目を開いたときに出るランキング（いちばん最近開いた項目）
  const openedHighRef = (() => {
    const keys = [...expandedTopNCareerCards].reverse();
    for (const k of keys) {
      const i = k.indexOf(":");
      const kind = k.slice(0, i);
      const key = k.slice(i + 1);
      const h = (kind === "high" ? careerHighs : kind === "worst" ? careerWorsts : []).find((x) => x.key === key);
      if (h && h.topEntries.length > 1) return { kind: kind as "high" | "worst", h };
    }
    return null;
  })();
  // 表の種類のチェック（窓の中。内容にチェックを入れたときだけ出る）と、選んだ種類ごとの保存（DESIGN.md 545章）。
  // 初めは、いま画面で見ている種類だけが入っている
  const pickedSaveTypes = (content: string, current: string, defs: SaveTypeDef[]): string[] => {
    const pick = saveTypePick[content];
    const list = pick && pick.base === current ? pick.picked : [current];
    return defs.filter((d) => list.includes(d.key)).map((d) => d.key);
  };
  const saveTypeOptions = (content: string, label: string, current: string, defs: SaveTypeDef[]) => {
    const picked = pickedSaveTypes(content, current, defs);
    const set = (next: string[]) => setSaveTypePick((prev) => ({ ...prev, [content]: { base: current, picked: next } }));
    const splitLabels = defs.filter((d) => d.split && picked.includes(d.key)).map((d) => d.label);
    return (
      <span className="export-option-group export-multi-group" role="group" aria-label={`${label}の表の種類`}>
        <span className="export-option-label">{label}の表の種類</span>
        <label className="export-multi-item export-multi-all">
          <input type="checkbox" checked={picked.length === defs.length} onChange={(e) => set(e.target.checked ? defs.map((d) => d.key) : [])} />
          すべて選ぶ
        </label>
        {defs.map((d) => (
          <label key={d.key} className="export-multi-item">
            <input type="checkbox" checked={picked.includes(d.key)} onChange={(e) => set(e.target.checked ? [...picked, d.key] : picked.filter((k) => k !== d.key))} />
            {d.label}
          </label>
        ))}
        <span className="export-option-hint">
          {picked.length === 0
            ? "表の種類を1つ以上選んでください。"
            : splitLabels.length > 0
              ? `${splitLabels.join("・")}は、表が横に長いと複数枚（「_1of3」のように番号付き）に分けて保存します。Traditional・Advanced は1枚です。`
              : "選んだ種類ごとに1枚ずつ保存します。"}
        </span>
      </span>
    );
  };
  const typeVariants = (o: {
    content: string;
    label: string;
    current: string;
    defs: SaveTypeDef[];
    tab: DetailTab;
    saveKey: string;
    ref: { readonly current: HTMLElement | null };
    fixed: number;
    setType: (key: string) => void;
  }): ExportVariant[] => {
    const picked = pickedSaveTypes(o.content, o.current, o.defs);
    if (picked.length === 0) {
      return [
        {
          key: `${o.content}:none`,
          activate: async () => {
            throw new Error(`${o.label}の表の種類を1つ以上選んでください`);
          },
        },
      ];
    }
    return picked.map((k) => {
      const def = o.defs.find((d) => d.key === k)!;
      return {
        key: `${o.content}:${k}`,
        label: `${o.label}（${def.label}）`,
        activate: async () => {
          o.setType(k);
          await showForSave(o.tab, o.ref, o.saveKey);
        },
        filenameOf: () => saveNamesRef.current[o.content] ?? "",
        splitFixedColumns: def.split ? o.fixed : undefined,
        // 「対応していません」などの表示になる種類（シュートの記録が無い季など）は、画像にせず最後に知らせる
        skipWhenSelector: ".empty-message",
      };
    });
  };
  const oneBlocked = (t: DetailTab) => (league === "one" ? ONE_PLAYER_DETAIL_TAB_REASONS[t] : undefined);
  const seasonTypeLabel = seasonBoxCategoryLabel(seasonBreakdownTab);
  // 既定の種類（Traditional など）の名前は条件のラベルから外れるので、ファイル名には「◯◯タブ」と書く（Q別と同じ）
  const typeTab = (label: string) => `${label}タブ`;
  saveNamesRef.current = {
    season: buildExportFilename([...saveName, "シーズン別成績", typeTab(seasonTypeLabel), ...seasonBreakdownConditions.filter((l) => l !== seasonTypeLabel)]),
    quarter: buildExportFilename([...saveName, "Q別", typeTab(CATEGORY_LABELS[quarterCategory])]),
    gamelog: buildExportFilename([...saveName, "試合ログ", typeTab(CATEGORY_LABELS[gameBoxTab]), ...gameLogTitle.conditions]),
    opponent: buildExportFilename([...saveName, "対戦相手別", typeTab(CATEGORY_LABELS[opponentSplitCategory])]),
  };
  const playerSaveChoices: ExportChoice[] = [
    {
      key: "header",
      label: "ヘッダー（経歴・レーダーチャート・スタッツタイル）",
      targetRef: headerSaveRef,
      // ヘッダーはチームで分けられないシーズン全体の値なので、チーム名を付けない
      filename: buildExportFilename([`${season}シーズン`, player.name, "ヘッダー"]),
      baseDate: { kind: "season", season, gameType: "both" },
    },
    {
      key: "season",
      label: "シーズン別成績",
      targetRef: seasonSaveRef,
      filename: buildExportFilename([...saveName, "シーズン別成績", ...seasonBreakdownConditions]),
      baseDate: { kind: "allTime", gameType: gameTypeFilter },
      activate: () => showForSave("stats", seasonSaveRef, "season"),
      variants: () =>
        typeVariants({
          content: "season",
          label: "シーズン別成績",
          current: seasonBreakdownTab,
          defs: SEASON_SAVE_TYPES,
          tab: "stats",
          saveKey: "season",
          ref: seasonSaveRef,
          fixed: 2,
          setType: (k) => setSeasonBreakdownTab(k as typeof seasonBreakdownTab),
        }),
    },
    {
      key: "situational",
      label: "シチュエーション別成績",
      targetRef: situationalSaveRef,
      filename: buildExportFilename([...saveName, "シチュエーション別成績", ...situationalStatsConditions]),
      baseDate: { kind: "season", season: situationalStatsSeason, gameType: situationalStatsGameType },
      activate: async () => {
        if (situationalStatsGroups.length > 0 && situationalStatsGroups.every((g) => situationalSaveOff.includes(g.key))) {
          throw new Error("シチュエーション別成績に載せる項目を1つ以上選んでください");
        }
        await showForSave("stats", situationalSaveRef, "situational");
      },
    },
    {
      key: "assist",
      label: "アシストの関係性",
      targetRef: assistSaveRef,
      filename: buildExportFilename([...saveName, "アシストの関係性", ...assistConditions]),
      baseDate: { kind: "season", season: situationalStatsSeason, gameType: situationalStatsGameType },
      activate: () => showForSave("stats", assistSaveRef, "assist"),
    },
    {
      key: "onoff",
      label: "オンコート／オフコート比較",
      targetRef: onOffSaveRef,
      filename: buildExportFilename([...saveName, "オンコート・オフコート比較", ...onOffConditions]),
      baseDate: { kind: "season", season: situationalStatsSeason, gameType: situationalStatsGameType },
      activate: () => showForSave("stats", onOffSaveRef, "onoff"),
    },
    {
      key: "quarter",
      label: "Q別スタッツ",
      targetRef: quarterSaveRef,
      filename: buildExportFilename([...saveName, "Q別", `${CATEGORY_LABELS[quarterCategory]}タブ`]),
      baseDate: { kind: "season", season, gameType: quarterGameType },
      disabledReason: oneBlocked("quarter"),
      activate: () => showForSave("quarter", quarterSaveRef, "quarter"),
      variants: () =>
        typeVariants({
          content: "quarter",
          label: "Q別スタッツ",
          current: quarterCategory,
          defs: BOX4_SAVE_TYPES,
          tab: "quarter",
          saveKey: "quarter",
          ref: quarterSaveRef,
          fixed: 2,
          setType: (k) => setQuarterCategory(k as SeasonBoxTabKey),
        }),
    },
    {
      key: "played",
      label: "出場有無のスタッツ",
      targetRef: selectorRef(".export-target-ps"),
      filename: buildExportFilename([...saveName, "出場有無"]),
      baseDate: { kind: "season", season, gameType: "regular" },
      baseDateOf: () => ({ kind: "season", season, gameType: gameTypeOfMark(".export-target-ps") }),
      disabledReason: oneBlocked("playedSplit"),
      activate: () => showForSave("playedSplit", null, null, ".export-target-ps"),
    },
    {
      key: "foreign",
      label: "オンザコート割合",
      targetRef: selectorRef(".export-target-oc"),
      filename: buildExportFilename([...saveName, "オンザコート割合"]),
      baseDate: { kind: "season", season, gameType: "regular" },
      baseDateOf: () => ({ kind: "season", season, gameType: gameTypeOfMark(".export-target-oc") }),
      disabledReason: oneBlocked("foreign"),
      activate: () => showForSave("foreign", null, null, ".export-target-oc"),
    },
    {
      key: "gamelog",
      label: "試合ログ",
      targetRef: gameLogSaveRef,
      filename: buildExportFilename([...saveName, "試合ログ", typeTab(CATEGORY_LABELS[gameBoxTab])]),
      baseDate: { kind: "season", season, gameType: "both" },
      disabledReason: oneBlocked("gamelog"),
      activate: () => showForSave("gamelog", gameLogSaveRef, "gamelog"),
      variants: () =>
        typeVariants({
          content: "gamelog",
          label: "試合ログ",
          current: gameBoxTab,
          defs: BOX4_SAVE_TYPES,
          tab: "gamelog",
          saveKey: "gamelog",
          ref: gameLogSaveRef,
          fixed: 3,
          setType: (k) => setGameBoxTab(k as BoxscoreTabKey),
        }),
    },
    {
      key: "opponent",
      label: "対戦相手別",
      targetRef: opponentSaveRef,
      filename: buildExportFilename([...saveName, "対戦相手別", typeTab(CATEGORY_LABELS[opponentSplitCategory])]),
      baseDate: { kind: "season", season: opponentSplitSeason, gameType: opponentSplitGameType },
      disabledReason: oneBlocked("opponentSplit"),
      activate: () => showForSave("opponentSplit", opponentSaveRef, "opponent"),
      variants: () =>
        typeVariants({
          content: "opponent",
          label: "対戦相手別",
          current: opponentSplitCategory,
          defs: OPPONENT_SAVE_TYPES,
          tab: "opponentSplit",
          saveKey: "opponent",
          ref: opponentSaveRef,
          fixed: 3,
          setType: (k) => setOpponentSplitCategory(k as PlayerOpponentCategory),
        }),
    },
    {
      key: "career",
      label: "通算成績",
      targetRef: careerSaveRef,
      filename: buildExportFilename([playerTitle, "通算成績", ...careerConditions]),
      baseDate: { kind: "allTime", gameType: careerGameTypeFilter },
      disabledReason: oneBlocked("career"),
      activate: () => showForSave("career", careerSaveRef, "career"),
      variants: () => [
        {
          key: "career",
          label: "通算成績",
          activate: () => showForSave("career", careerSaveRef, "career"),
          skipWhenSelector: ".empty-message, .error-message",
        },
      ],
    },
    {
      key: "highs",
      label: "キャリアハイ（開いた項目のランキング）",
      targetRef: highsSaveRef,
      filename: buildExportFilename([
        playerTitle,
        openedHighRef ? `キャリア${openedHighRef.kind === "high" ? "ハイ" : "ワースト"}` : "キャリアハイ",
        openedHighRef?.h.label ?? "",
        ...careerBaseConditions,
      ].filter((p) => p !== "")),
      baseDate: { kind: "allTime", gameType: careerGameTypeFilter },
      disabledReason: oneBlocked("highs") ?? (openedHighRef ? undefined : "キャリアハイの項目を開くと保存できます。"),
      activate: () => showForSave("highs", highsSaveRef, "highs"),
    },
  ];
  const playerSaveDefaultKeys: string[] =
    tab === "stats" ? ["season", "situational", "assist", "onoff"] : tab === "quarter" ? ["quarter"] : tab === "playedSplit" ? ["played"] : tab === "foreign" ? ["foreign"] : tab === "gamelog" ? ["gamelog"] : tab === "opponentSplit" ? ["opponent"] : tab === "career" ? ["career"] : tab === "highs" && openedHighRef ? ["highs"] : ["header"];
  // キャリアハイのランキングの1行（個人1試合記録のランキングと同じ部品に渡す形。当時のチームは試合ログから）
  const highRowOf = (g: CareerHighGame): PlayerRecordRow => {
    const own = careerOwnTeamsOf(g.season, g.league ?? careerSingleLeague)?.get(g.scheduleKey);
    return {
      teamId: own?.teamId ?? player.teamId,
      teamName: own?.teamName ?? player.teamName,
      date: g.date,
      isHome: g.isHome,
      opponentTeamId: g.opponentTeamId,
      opponentTeamName: g.opponentTeamName,
      season: g.season,
      scheduleKey: g.scheduleKey,
      playerId: player.playerId,
      playerName: player.name,
    } as unknown as PlayerRecordRow;
  };

  // 試合ログの帯: 日付順に並べているときだけ、チームごとの試合の先頭に見出しとして出す（2チーム以上の試合が並ぶときだけ）
  const gameLogBand = (rows: readonly GameLogTableRow[], index: number, sort: { key: string; dir: "asc" | "desc" }): ReactNode => {
    if (sort.key !== "date") return null;
    const teamId = gameLogTeamOf(rows[index]!);
    if (!teamId || (index > 0 && gameLogTeamOf(rows[index - 1]!) === teamId)) return null;
    let end = index;
    while (end + 1 < rows.length && gameLogTeamOf(rows[end + 1]!) === teamId) end += 1;
    const atTop = index === 0;
    const atBottom = end === rows.length - 1;
    if (atTop && atBottom) return null;
    const asc = sort.dir === "asc";
    const first = gameLogRowInfo(rows[asc ? index : end]!).date;
    const last = gameLogRowInfo(rows[asc ? end : index]!).date;
    // 3チーム以上のときの間のチームは、前でも後でもあるので期間だけ
    const note = (asc ? atTop : atBottom) ? `移籍前・〜${last}` : (asc ? atBottom : atTop) ? `移籍後・${first}〜` : `${first}〜${last}`;
    return (
      <>
        <TeamChip teamId={teamId} season={season}>
          {seasonTeamOptions?.find((t) => t.teamId === teamId)?.label ?? teamShortName(teamId, "")}
        </TeamChip>
        <span className="table-band-note">（{note}）</span>
      </>
    );
  };

  return (
    <div className="player-detail-page" data-design="v2">
      <div className="team-detail-top-actions">
        <Link to="/players" className="back-link">
          ← 個人一覧に戻る
        </Link>
        <AiPlayerExportButton
          season={season}
          playerId={player.playerId}
          league={league}
          team={
            teamSel.kind === "combined"
              ? { teamId: null, label: COMBINED_LABEL }
              : teamSel.kind === "team" && seasonTeamOptions?.some((t) => t.teamId === teamSel.teamId)
                ? { teamId: teamSel.teamId, label: teamSel.label }
                : undefined
          }
        />
        <SaveMenu />
      </div>
      <div ref={headerSaveRef} className="player-save-target" data-save-key="header">
      <ExportScopeLine scope={`${season}シーズン`} />
      <div className="player-detail-title" style={accentColor ? { borderTopColor: accentColor } : undefined}>
        <h1>
          {player.name}
          {isRookie(player.playerId, season) && <RookieBadge />}
          {isYouth(player.playerId, season) && <YouthBadge />}
          <span className="export-hide">
            <ExternalLinkIcon href={bleaguePlayerUrl(player.playerId)} title="Bリーグ公式サイトで見る（新しいタブで開く）" />
          </span>
        </h1>
        <p className="page-subtitle">
          <TeamChip teamId={player.teamId}>{player.teamName}</TeamChip>・{season}シーズン・{player.gamesPlayed}試合出場
        </p>
        {nameHistory.length > 1 && (
          <p className="page-subtitle">
            登録名変更履歴:{" "}
            {nameHistory.map((n, i) => (
              <span key={n.name}>
                {i > 0 && " → "}
                {n.name}
                {n.fromSeason || n.toSeason ? (
                  <>
                    （{n.fromSeason ?? ""}
                    {n.fromSeason && n.toSeason ? "〜" : ""}
                    {n.toSeason ?? (n.fromSeason ? "〜" : "")}）
                  </>
                ) : null}
              </span>
            ))}
          </p>
        )}
      </div>

      <div className="player-header-columns">
        <div className="player-header-photo">
          <PlayerPhoto playerId={player.playerId} size={280} season={season} teamId={player.teamId} />
        </div>

        <div className="player-header-profile">
          <div className="player-profile-grid">
            {player.position && <ProfileItem label="ポジション" value={positionText(player)!} />}
            {(player.classification || seasonRegistrations?.players[player.playerId]) && (
              <ProfileItem label="登録区分" value={registrationLabel(season, player.classification, seasonRegistrations?.players[player.playerId])} />
            )}
            {player.nationality && <ProfileItem label="国籍" value={player.nationality} />}
            {/* 身長・体重が無い（公式に載っていない）選手は「-」（DESIGN.md 174章） */}
            <ProfileItem label="身長" value={heightText(player) ?? "-"} />
            <ProfileItem label="体重" value={weightText(player) ?? "-"} />
            {player.birthDate && (
              <ProfileItem
                label="生年月日"
                value={`${formatBirthDate(player.birthDate)}（${ageForSeason(player.birthDate, season)}歳）`}
              />
            )}
          </div>
          {(!!player.position || !!player.heightCm || !!player.weightKg) && <HeightWeightNote players={players} />}
          {player.birthDate && <p className="rule-change-footnote">※ {AGE_BASE_NOTE}</p>}
          {playerAwardList.length > 0 && (
            <div className="player-awards">
              <div className="player-awards-title">個人賞受賞歴</div>
              <ul className="player-awards-list">
                {playerAwardList.map((a, i) => (
                  <li key={i}>
                    {a.season} {a.name}
                    {a.category ? `(${a.category})` : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {championshipSeasons.length > 0 && (
            <div className="player-awards">
              <div className="player-awards-title">優勝回数（{championshipSeasons.length}回）</div>
              <ul className="player-awards-list">
                {championshipSeasons.map((c) => (
                  <li key={c.season}>
                    {c.season} <ResponsiveTeamName teamId={c.teamId} name={c.teamName} chip season={c.season} />優勝
                  </li>
                ))}
              </ul>
            </div>
          )}
          {oneChampionshipSeasons.length > 0 && (
            <div className="player-awards">
              <div className="player-awards-title">B2・B.ONE 優勝回数（{oneChampionshipSeasons.length}回）</div>
              <ul className="player-awards-list">
                {oneChampionshipSeasons.map((c) => (
                  <li key={`${c.season}-${c.teamId}`}>
                    {c.season} <ResponsiveTeamName teamId={c.teamId} name={c.teamName} chip season={c.season} />
                    {c.season < "2026-27" ? "B2優勝" : "B.ONE優勝"}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="player-header-radar">
          {radarData.length === 0 ? (
            <p className="empty-message">比較対象の選手がいません</p>
          ) : (
            <div className="radar-chart-wrapper">
              <ResponsiveContainer width="100%" height={280}>
                <RadarChart data={radarData} outerRadius="72%">
                  <PolarGrid stroke="var(--border)" />
                  <PolarAngleAxis dataKey="label" tick={{ fill: "var(--muted)", fontSize: 12 }} />
                  <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                  <Radar
                    name={player.name}
                    dataKey="percentile"
                    stroke={accentColor ?? "var(--accent)"}
                    fill={accentColor ?? "var(--accent)"}
                    fillOpacity={0.35}
                  />
                  <RechartsTooltip
                    formatter={(_value: number, _name, props: { payload?: RadarDataPoint }) => {
                      const point = props.payload;
                      return point ? [`${point.rank}位/${point.total}（${point.actualValue}）`, point.label] : ["", ""];
                    }}
                    contentStyle={{ background: "var(--bg)", border: "1px solid var(--border)", color: "var(--fg)" }}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className={`stat-grid player-header-stat-grid${teamSelectable ? " with-note" : ""}`}>
        {TILE_STAT_DEFS.map((def) => (
          <StatTile
            key={def.key}
            label={def.label}
            value={def.format(player)}
            rank={players && players.length > 0 ? formatTileRank(rankAmongEligible(player, players, teams ?? [], def)) : undefined}
          />
        ))}
      </div>
      {/* 「表示するチーム」の欄が出る選手にだけ、どれを選んでいても出す（保存画像にも入る） */}
      {teamSelectable && <p className="rule-change-footnote player-header-note">※ レーダーチャートとスタッツタイルはシーズン全体の値</p>}

      </div>

      {seasonTeamOptions && seasonTeamOptions.length >= 2 && (
        <PlayerTeamSelector season={season} options={seasonTeamOptions} otherOptions={otherSeasonTeamOptions} value={teamSel} onChange={setTeamSel} />
      )}

      <div className="tab-bar">
        {(Object.keys(TAB_LABELS) as DetailTab[]).map((t) => (
          <button
            key={t}
            className={`tab-button${tab === t ? " active" : ""}`}
            onClick={() => setTab(t)}
            type="button"
            disabled={league === "one" && !!ONE_PLAYER_DETAIL_TAB_REASONS[t]}
            title={league === "one" ? ONE_PLAYER_DETAIL_TAB_REASONS[t] : undefined}
          >
            {TAB_LABELS[t]}
          </button>
        ))}
      </div>

      {tab === "stats" && (
        <div className="player-tab-panel">
          <div ref={seasonSaveRef} className="player-save-target" data-save-key="season">
          <ConditionTitle section title={withTeamLabel("シーズン別成績", teamSelLabel)} periodHead={periodTitleHead(seasonPeriodOption(seasonBreakdownPeriod))} periodHeadAfter={`${playerTitle}　`} exportTitle={`${playerTitle}　シーズン別成績：${seasonBoxCategoryLabel(seasonBreakdownTab)}`} exportScope="通算" conditions={seasonBreakdownConditions} />
          <FilterBar
            simple
            stateKey={pk("seasonBreakdownFilter")}
            axes={[
              gameTypeAxis(gameTypeFilter, setGameTypeFilter, null, {
                disabledReason: seasonBreakdownTab === "scoringComposition" ? scoringShareReason : undefined,
              }),
              periodAxis(seasonBreakdownPeriod, setSeasonBreakdownPeriod, SEASON_PERIOD_OPTIONS, {
                disabledReason:
                  seasonBreakdownTab === "shooting"
                    ? `${CATEGORY_LABELS.shooting}はQ別/前後半の対象外です。`
                    : seasonBreakdownTab === "scoringComposition"
                      ? scoringShareReason
                      : undefined,
              }),
              displayModeAxis(seasonDisplayMode, setSeasonDisplayMode, {
                disabledReason: seasonBreakdownTab === "scoringComposition" ? scoringShareReason : undefined,
              }),
            ]}
          />
          {seasonBreakdownPeriod !== "all" && seasonBreakdownTab !== "shooting" && seasonBreakdownTab !== "scoringComposition" && seasonBreakdownTab !== "tts" && breakdownPeriodSources.failedSeasons.length > 0 ? (
            <PeriodIndexFailure onRetry={breakdownPeriodSources.retry} />
          ) : seasonBreakdownPeriod !== "all" && seasonBreakdownTab !== "shooting" && seasonBreakdownTab !== "scoringComposition" && seasonBreakdownTab !== "tts" && breakdownPeriodSources.loading ? (
            <p className="loading">この期間の再集計中...</p>
          ) : seasonBreakdownTab === "shooting" && seasonBreakdownPeriod === "clutch" ? (
            <p className="empty-message">{SHOOTING_CLUTCH_UNSUPPORTED_REASON}</p>
          ) : careerData && !careerDataOfTeam ? (
            <p className="loading">読み込み中...</p>
          ) : (
            <SeasonBreakdownTable
              league={league}
              careerData={careerDataOfTeam}
              teamId={selTeamId}
              combinedOnly={combinedOnly}
              gameTypeFilter={gameTypeFilter}
              teamData={careerTeamData}
              displayMode={seasonDisplayMode}
              playerId={player.playerId}
              playerName={playerTitle}
              period={seasonBreakdownPeriod}
              periodSources={breakdownPeriodSources.sources}
              activeTab={seasonBreakdownTab}
              onTabChange={setSeasonBreakdownTab}
              careerShots={careerShots}
              careerShotsLoading={careerShotsLoading}
            />
          )}
          {seasonBreakdownTab === "misc" && <RuleChangeFootnote seasons={(careerData ?? []).map((cd) => cd.season)} playerPeriod={seasonBreakdownPeriod !== "all"} />}
          {seasonBreakdownPeriod === "ot" && seasonBreakdownTab !== "shooting" && seasonBreakdownTab !== "scoringComposition" && (
            <p className="rule-change-footnote">※ {OVERTIME_GAMES_NOTE}</p>
          )}
          {seasonBreakdownPeriod !== "all" && seasonBreakdownPeriod !== "clutch" && gameTypeFilter !== "regular" && seasonBreakdownTab !== "shooting" && seasonBreakdownTab !== "scoringComposition" && hasShortGameSeason(careerSeasons) && (
            <p className="rule-change-footnote">※ {shortGamesPeriodNote(league)}</p>
          )}
          {seasonBreakdownPeriod !== "all" && seasonBreakdownPeriod !== "clutch" && gameTypeFilter !== "playoff" && seasonBreakdownTab !== "shooting" && seasonBreakdownTab !== "scoringComposition" && hasManualBoxscoreSeason(careerSeasons) && (
            <p className="rule-change-footnote">※ {MANUAL_BOXSCORE_PERIOD_NOTE}</p>
          )}
          </div>

          <div ref={situationalSaveRef} className="player-save-target" data-save-key="situational">
          <ConditionTitle
            section
            title={withTeamLabel("シチュエーション別成績", teamSelLabel)}
            periodHead={periodTitleHead(situationalStatsPeriodOption)}
            periodHeadAfter={`${playerTitle}　`}
            exportTitle={`${playerTitle}　シチュエーション別成績`}
            exportScope={situationalSeasonLabel}
            conditions={situationalStatsConditions}
            exportConditions={withoutSeasonLabel(situationalStatsConditions, situationalSeasonLabel)}
          />
          <FilterBar
            simple
            stateKey={pk("situationalStatsFilter")}
            axes={[
              simpleSelectAxis({
                id: "situationalStatsSeason",
                label: "シーズン",
                options: [...(careerData ?? [])]
                  .map((cd) => cd.season)
                  .reverse()
                  .map((sn) => ({ value: sn, label: compareSeasonLabel(sn, league) })),
                value: situationalStatsSeason,
                // どのシーズンも既定値扱い（対象を選ぶ軸で、変更強調の対象にしない）
                defaultValue: situationalStatsSeason,
                onChange: setSituationalStatsSeason,
              }),
              gameTypeAxis(situationalStatsGameType, setSituationalStatsGameType, situationalStatsSeason),
              periodAxis(situationalStatsPeriod, setSituationalStatsPeriod, SEASON_PERIOD_OPTIONS, {
                disabledReason: situationalStatsTab === "shooting" ? `${CATEGORY_LABELS.shooting}はQ別/前後半の対象外です。` : undefined,
              }),
              displayModeAxis(situationalStatsDisplayMode, setSituationalStatsDisplayMode),
            ]}
          />
          {(periodRawGamesLoading || situationalPeriodSources.loading) && situationalStatsPeriod !== "all" && (
            <p className="loading">この期間の再集計中...</p>
          )}
          <div className="tab-bar">
            {SEASON_BOX_TABS.map((t) => (
              <button
                key={t.key}
                className={`tab-button${situationalStatsTab === t.key ? " active" : ""}`}
                onClick={() => setSituationalStatsTab(t.key)}
                type="button"
              >
                {t.label}
              </button>
            ))}
            <button
              className={`tab-button${situationalStatsTab === "shooting" ? " active" : ""}`}
              onClick={() => setSituationalStatsTab("shooting")}
              title={SHOOTING_TAB_TOOLTIP}
              type="button"
            >
              {CATEGORY_LABELS.shooting}
            </button>
          </div>
          {!careerData || (situationalStatsLogs && !situationalTeamLogs) ? (
            <p className="loading">読み込み中...</p>
          ) : situationalStatsTab === "shooting" && situationalStatsPeriod === "clutch" ? (
            <p className="empty-message">{SHOOTING_CLUTCH_UNSUPPORTED_REASON}</p>
          ) : situationalStatsTab === "shooting" && careerShotsLoading ? (
            <p className="loading">読み込み中...</p>
          ) : situationalPeriodSources.failedSeasons.length > 0 && situationalStatsTab !== "shooting" && situationalStatsPeriod !== "all" ? (
            <PeriodIndexFailure onRetry={situationalPeriodSources.retry} />
          ) : situationalPeriodSources.loading && situationalStatsTab !== "shooting" && situationalStatsPeriod !== "all" ? (
            <p className="loading">読み込み中...</p>
          ) : situationalStatsGroups.length === 0 ? (
            <p className="empty-message">該当する試合がありません</p>
          ) : situationalStatsTab === "shooting" && situationalStatsShotTypeKeys.length === 0 ? (
            <p className="empty-message">このシーズンのデータには対応していません</p>
          ) : (
            <StickyHeaderScroll className="player-sticky-2 player-sticky-situation">
              <table className={`stats-table save-wide-label${situationalMultiTeam ? "" : " save-hide-team"}${situationalMerged ? " merged-table" : ""}`}>
                <thead>
                  <ScoringGroupRow columns={situationalStatsTab === "shooting" ? situationalStatsShotColumns : seasonBoxColumnsWithFtrPpp(situationalStatsTab, situationalFoulSplit)} leading={5} />
                  <tr>
                    <th
                      className="align-left sortable-col"
                      onClick={() => handleSituationalStatsHeaderClick("label")}
                      aria-sort={situationalStatsSortAria("label")}
                    >
                      区分{situationalStatsSortIndicator("label")}
                    </th>
                    <th
                      className="align-left sortable-col"
                      onClick={() => handleSituationalStatsHeaderClick("team")}
                      aria-sort={situationalStatsSortAria("team")}
                    >
                      チーム{situationalStatsSortIndicator("team")}
                    </th>
                    <th className="align-right sortable-col" title={statDescription("勝敗")} onClick={() => handleSituationalStatsHeaderClick("record")} aria-sort={situationalStatsSortAria("record")}>
                      勝敗{situationalStatsSortIndicator("record")}
                    </th>
                    <th className="align-right sortable-col" title={statDescription("勝率")} onClick={() => handleSituationalStatsHeaderClick("winpct")} aria-sort={situationalStatsSortAria("winpct")}>
                      勝率{situationalStatsSortIndicator("winpct")}
                    </th>
                    <th
                      className="align-right sortable-col"
                      title={statDescription("対戦相手勝率")}
                      onClick={() => handleSituationalStatsHeaderClick("oppWinPct")}
                      aria-sort={situationalStatsSortAria("oppWinPct")}
                    >
                      対戦相手勝率{situationalStatsSortIndicator("oppWinPct")}
                    </th>
                    {(situationalStatsTab === "shooting" ? situationalStatsShotColumns : seasonBoxColumnsWithFtrPpp(situationalStatsTab, situationalFoulSplit)).map(
                      (col, i, all) => (
                        <th
                          key={col.key}
                          className={`align-right sortable-col ${groupStartClass(all, i)}`}
                          title={statDescription(col.label)}
                          onClick={() => handleSituationalStatsHeaderClick(col.key)}
                          aria-sort={situationalStatsSortAria(col.key)}
                        >
                          {col.label}
                          {situationalStatsSortIndicator(col.key)}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {situationalStatsGroups.map((group) => (
                    <Fragment key={group.key}>
                      <tr className={`situational-group-heading${situationalSaveOff.includes(group.key) ? " export-hide" : ""}`}>
                        <td
                          colSpan={
                            (situationalStatsTab === "shooting" ? situationalStatsShotColumns : seasonBoxColumnsWithFtrPpp(situationalStatsTab, situationalFoulSplit))
                              .length + 5
                          }
                        >
                          {/* 横スクロールしても区分の見出しが左に残るよう、チーム詳細と同じ固定ラベル */}
                          <span className="sticky-group-label">{group.label}</span>
                        </td>
                      </tr>
                      {mergedRows(group.rowGroups).map(({ row, span }) => (
                        <tr key={row.key} className={mergedRowClass(span, row.isCombined && "season-team-total-row", situationalSaveOff.includes(group.key) && "export-hide")}>
                          {span > 0 && (
                            <td className="align-left" rowSpan={span > 1 ? span : undefined}>
                              {row.label}
                            </td>
                          )}
                          <td className="align-left player-team-cell">
                            {row.teamId ? (
                              <RouterLink to={`/teams/${row.teamId}?season=${situationalStatsSeason}&league=${league}`} className="cell-link">
                                <TeamChip teamId={row.teamId} season={situationalStatsSeason}>{row.teamLabel}</TeamChip>
                              </RouterLink>
                            ) : (
                              row.teamLabel
                            )}
                          </td>
                          <td className="align-right">{formatPlayerRecord(row.record)}</td>
                          <td className="align-right">{formatPlayerWinPct(row.record)}</td>
                          <td className="align-right">
                            {row.oppWinPctAvg !== undefined ? formatWinPct(row.oppWinPctAvg) : "-"}
                          </td>
                          {situationalStatsTab === "shooting"
                            ? situationalStatsShotColumns.map((col) => (
                                <td key={col.key} className="align-right">
                                  {col.format!(row)}
                                </td>
                              ))
                            : seasonBoxColumnsWithFtrPpp(situationalStatsTab, situationalFoulSplit).map((col, i, all) => (
                                <td key={col.key} className={`align-right ${groupStartClass(all, i)}`}>
                                  {col.format(row.ctx, situationalStatsDisplayMode)}
                                </td>
                              ))}
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </StickyHeaderScroll>
          )}
          {situationalStatsTab === "misc" && situationalStatsGroups.length > 0 && (
            <RuleChangeFootnote seasons={[situationalStatsSeason]} playerPeriod={situationalStatsPeriod !== "all"} />
          )}
          <div className="situational-groups-legend">
            <h3
              className="collapsible-heading"
              onClick={() => setSituationalGroupsLegendExpanded((v) => !v)}
            >
              {situationalGroupsLegendExpanded ? "▼ " : "▶ "}
              説明
            </h3>
            {situationalGroupsLegendExpanded && (
            <dl>
              <dt>勝敗</dt>
              <dd>勝った試合／負けた試合を分けて集計します。</dd>
              <dt>直近試合</dt>
              <dd>選択中のシーズン・レギュラー/{postseasonLabel(situationalStatsSeason)}絞り込みの範囲内で、直近5試合／直近10試合を分けて集計します。</dd>
              <dt>会場</dt>
              <dd>ホーム開催／アウェイ開催の試合を分けて集計します。</dd>
              <dt>地区</dt>
              <dd>対戦相手の所属地区（東地区／西地区）別の成績です。シーズンごとの実際の地区分けを反映しています。</dd>
              <dt>曜日</dt>
              <dd>平日開催（祝日を除く）／休日開催（土日祝。振替休日・国民の休日を含む）の試合を分けて集計します。</dd>
              <dt>時期</dt>
              <dd>年明け（1月）を境に、シーズン前半・後半の試合を分けて集計します。</dd>
              <dt>月別</dt>
              <dd>開催月ごとの成績です。試合が無い月は表示されません。</dd>
              <dt>対戦相手の強さ</dt>
              <dd>
                その試合に入る時点での対戦相手の勝率（対5割未満／対5割以上／対6割以上）別の成績です。
                相手の消化試合数が5試合未満の対戦は、勝率が極端な値になりやすいため集計から除外しています。
              </dd>
              <dt>連戦</dt>
              <dd>同じ相手と中1日以内（連日または1日空き）に続けて行った試合の、1試合目（GAME1）・2試合目（GAME2）別の成績です。3試合以上続くとき（プレーオフなど）は GAME3・GAME4…と番号を続けます。相手が違う試合や中2日以上空いた試合は連戦に数えません。</dd>
              <dt>バイウィーク</dt>
              <dd>リーグ全体で10日以上試合が無い期間（バイウィーク）でシーズンを区切った、区間ごとの成績です（例: 「開幕〜11月バイウィーク前」「11月バイウィーク以降〜オールスター前」「2月バイウィーク以降〜」）。区切りは順位表の「条件別」と同じで、区間の数はシーズンごとに変わります。バイウィークは休みが始まった月（休みの前の最後の試合の翌日の月）で呼び、同じ休みは前の区間（「〜11月バイウィーク前」）でも後ろの区間（「11月バイウィーク以降〜」）でも同じ名前です。10日以上の空白のうち、天皇杯・オールスター・EASL でリーグ戦が空いているだけの区切り（空白の中にそれらの試合がある区切り。中止になったオールスターの週も含む）は、本来のバイウィーク（代表活動の期間）と分けて「オールスター前」「天皇杯以降」「EASL以降」のように呼びます（天皇杯とオールスターの両方あるときはオールスター）。さらに、その区切りをまたいで前後の本来のバイウィーク（または開幕・シーズンの終わり）で区切った区間（例: 「11月バイウィーク以降〜2月バイウィーク前」）を最後に足します。この区間は前後の区間と重なるので、区間ごとの成績を足してもシーズン全体にはなりません。区切りが見つからないシーズンは行を出しません。開催中のシーズンは、終わった試合に加えて、取り込み済みのこれからの試合の日程も合わせて空白を探します。そのため、まだ始まっていない区間も出ます。延期などで日程が変わると、区切りも変わります。B.ONE は、日程がまだ出そろっていないクラブがあるため、日程が出そろうまで区切りが変わることがあります。</dd>
              <dt>外国籍の出場人数</dt>
              <dd>
                その試合に自チームで出場した（出場時間が0秒より長い）外国籍選手の人数（0〜3人）別の成績です。帰化選手・アジア特別枠は含めません。
              </dd>
              <dt>外国籍・帰化・アジアの出場人数</dt>
              <dd>その試合に自チームで出場した、外国籍・帰化選手・アジア特別枠の選手の合計人数（0〜4人）別の成績です。</dd>
              <dt>最長のオンザコート人数</dt>
              <dd>
                その試合で自チームが最も長くコートに立たせていた、外国籍・帰化選手・アジア特別枠選手の同時出場人数（0〜4人）別の成績です。
              </dd>
              <dd>
                3つとも、区分は試合の日の登録区分で数え、出場しなかった選手は数えません。「相手の」が付いたものは、同じ数え方で相手チームの人数を見た成績です。
              </dd>
              <dt>対戦相手勝率</dt>
              <dd>
                その行に属する各試合について、対戦相手の「その試合時点までの」勝率を求め単純平均した値です
                （対戦相手の強さの目安。「対戦相手の勝率」フィルタと同じ計算）。
              </dd>
            </dl>
            )}
          </div>

          {situationalStatsPeriod === "ot" && situationalStatsTab !== "shooting" && <p className="rule-change-footnote">※ {OVERTIME_GAMES_NOTE}</p>}
          {situationalStatsPeriod !== "all" && situationalStatsPeriod !== "clutch" && situationalStatsGameType !== "regular" && situationalStatsTab !== "shooting" && hasShortGameSeason([situationalStatsSeason]) && (
            <p className="rule-change-footnote">※ {shortGamesPeriodNote(league)}</p>
          )}
          {situationalStatsPeriod !== "all" && situationalStatsPeriod !== "clutch" && situationalStatsGameType !== "playoff" && situationalStatsTab !== "shooting" && hasManualBoxscoreSeason([situationalStatsSeason]) && (
            <p className="rule-change-footnote">※ {MANUAL_BOXSCORE_PERIOD_NOTE}</p>
          )}
          </div>
          <div ref={assistSectionRef} aria-hidden="true" />
          <div ref={assistSaveRef} className="player-save-target" data-save-key="assist">
          <ConditionTitle
            section
            title={withTeamLabel("アシストの関係性", teamSelLabel)}
            periodHead={periodTitleHead(situationalStatsAssistPeriodOption)}
            periodHeadAfter={`${playerTitle}　`}
            exportTitle={`${playerTitle}　アシストの関係性`}
            exportScope={situationalSeasonLabel}
            conditions={assistConditions}
            exportConditions={withoutSeasonLabel(assistConditions, situationalSeasonLabel)}
          />
          {!assistRelationships ? (
            <p className="loading">読み込み中...</p>
          ) : !assistRelationships.dataReady ? (
            situationalFailedCount > 0 ? (
              <RawGamesFailure count={situationalFailedCount} onRetry={retryPeriodRawGames} target="この表" />
            ) : (
              <p className="loading">読み込み中...</p>
            )
          ) : (
            <>
              <h3>誰へのアシストが多いか</h3>
              {assistRelationships.givenTotal === 0 ? (
                <p className="empty-message">アシストの記録がありません</p>
              ) : (
                <>
                  <p className="rule-change-footnote">
                    アシスト {assistRelationships.givenTotal}回・対象 {assistRelationships.givenGames}試合
                    {assistRelationships.givenNoPbpGames > 0 && `（プレーバイプレーの無い${assistRelationships.givenNoPbpGames}試合を除く）`}
                  </p>
                  <div className="table-scroll">
                    <table className="sortable-table">
                      <thead>
                        <tr>
                          <SortTh table={assistGivenSort} sortKey="name" className="align-left">得点選手</SortTh>
                          <SortTh table={assistGivenSort} sortKey="count" className="align-right" title={statDescription("アシスト回数")}>アシスト回数</SortTh>
                          <SortTh table={assistGivenSort} sortKey="share" className="align-right" title={statDescription("占める割合")}>占める割合</SortTh>
                          <SortTh table={assistGivenSort} sortKey="points" className="align-right" title={statDescription("アシスト経由得点数")}>アシスト経由得点数</SortTh>
                          <SortTh table={assistGivenSort} sortKey="m2" className="align-right" title={statDescription("2P成功数")}>2P成功数</SortTh>
                          <SortTh table={assistGivenSort} sortKey="m3" className="align-right" title={statDescription("3P成功数")}>3P成功数</SortTh>
                          <SortTh table={assistGivenSort} sortKey="ft" className="align-right" title={statDescription("FT成功数")}>FT成功数</SortTh>
                        </tr>
                      </thead>
                      <tbody>
                        {sortRowsBy(assistRelationships.given, assistGivenSort.sort, {
                          name: (p) => assistPlayerName(p.scorerId),
                          count: (p) => p.count,
                          share: (p) => p.sharePct,
                          points: (p) => p.assisted2m * 2 + p.assisted3m * 3 + p.assistedFtm,
                          m2: (p) => p.assisted2m,
                          m3: (p) => p.assisted3m,
                          ft: (p) => p.assistedFtm,
                        })
                          .slice(0, assistGivenExpanded ? undefined : MAX_ASSIST_RELATIONSHIP_ROWS)
                          .map((p) => (
                          <tr key={p.scorerId}>
                            <td className="align-left">{assistPlayerName(p.scorerId)}</td>
                            <td className="align-right">{p.count}</td>
                            <td className="align-right">{p.sharePct != null ? formatPct100(p.sharePct) : "-"}</td>
                            <td className="align-right">{p.assisted2m * 2 + p.assisted3m * 3 + p.assistedFtm}</td>
                            <td className="align-right">{p.assisted2m}</td>
                            <td className="align-right">{p.assisted3m}</td>
                            <td className="align-right">{p.assistedFtm}</td>
                          </tr>
                        ))}
                        {assistRelationships.givenUnknown > 0 && (
                          <tr>
                            <td className="align-left" title={statDescription("相手不明")}>相手不明</td>
                            <td className="align-right">{assistRelationships.givenUnknown}</td>
                            <td className="align-right">{assistRelationships.givenUnknownPct != null ? formatPct100(assistRelationships.givenUnknownPct) : "-"}</td>
                            <td className="align-right">-</td>
                            <td className="align-right">-</td>
                            <td className="align-right">-</td>
                            <td className="align-right">-</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  {assistRelationships.given.length > MAX_ASSIST_RELATIONSHIP_ROWS && (
                    <button className="load-more-button" type="button" onClick={() => setAssistGivenExpanded((v) => !v)}>
                      {assistGivenExpanded
                        ? `上位${MAX_ASSIST_RELATIONSHIP_ROWS}パターンのみ表示`
                        : `全パターン表示（全${assistRelationships.given.length}パターン）`}
                    </button>
                  )}
                </>
              )}

              <h3>誰からのアシストで得点が多いか</h3>
              {assistRelationships.received.length === 0 ? (
                <p className="empty-message">アシストされた得点の記録がありません</p>
              ) : (
                <>
                  <div className="table-scroll">
                    <table className="sortable-table">
                      <thead>
                        <tr>
                          <SortTh table={assistReceivedSort} sortKey="name" className="align-left">アシスト元選手</SortTh>
                          <SortTh table={assistReceivedSort} sortKey="count" className="align-right" title={statDescription("アシスト経由成功数")}>アシスト経由成功数</SortTh>
                          <SortTh table={assistReceivedSort} sortKey="share" className="align-right" title={statDescription("回数割合")}>回数割合</SortTh>
                          <SortTh table={assistReceivedSort} sortKey="points" className="align-right" title={statDescription("アシスト経由得点数")}>アシスト経由得点数</SortTh>
                          <SortTh table={assistReceivedSort} sortKey="pointsShare" className="align-right" title={statDescription("得点割合")}>得点割合</SortTh>
                          <SortTh table={assistReceivedSort} sortKey="m2" className="align-right" title={statDescription("2P成功数")}>2P成功数</SortTh>
                          <SortTh table={assistReceivedSort} sortKey="m3" className="align-right" title={statDescription("3P成功数")}>3P成功数</SortTh>
                          <SortTh table={assistReceivedSort} sortKey="ft" className="align-right" title={statDescription("FT成功数")}>FT成功数</SortTh>
                        </tr>
                      </thead>
                      <tbody>
                        {sortRowsBy(assistRelationships.received, assistReceivedSort.sort, {
                          name: (p) => (p.assisterId === UNASSISTED_SENTINEL ? "アシストなし" : assistPlayerName(p.assisterId)),
                          count: (p) => p.count,
                          share: (p) => p.countSharePct,
                          points: (p) => p.assisted2m * 2 + p.assisted3m * 3 + p.assistedFtm,
                          pointsShare: (p) => p.pointsSharePct,
                          m2: (p) => p.assisted2m,
                          m3: (p) => p.assisted3m,
                          ft: (p) => p.assistedFtm,
                        })
                          .slice(0, assistReceivedExpanded ? undefined : MAX_ASSIST_RELATIONSHIP_ROWS)
                          .map((p) => (
                          <tr key={p.assisterId}>
                            <td className="align-left">
                              {p.assisterId === UNASSISTED_SENTINEL
                                ? "アシストなし"
                                : assistPlayerName(p.assisterId)}
                            </td>
                            <td className="align-right">{p.count}</td>
                            <td className="align-right">{p.countSharePct != null ? formatPct100(p.countSharePct) : "-"}</td>
                            <td className="align-right">{p.assisted2m * 2 + p.assisted3m * 3 + p.assistedFtm}</td>
                            <td className="align-right">{p.pointsSharePct != null ? formatPct100(p.pointsSharePct) : "-"}</td>
                            <td className="align-right">{p.assisted2m}</td>
                            <td className="align-right">{p.assisted3m}</td>
                            <td className="align-right">{p.assistedFtm}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {assistRelationships.received.length > MAX_ASSIST_RELATIONSHIP_ROWS && (
                    <button className="load-more-button" type="button" onClick={() => setAssistReceivedExpanded((v) => !v)}>
                      {assistReceivedExpanded
                        ? `上位${MAX_ASSIST_RELATIONSHIP_ROWS}パターンのみ表示`
                        : `全パターン表示（全${assistRelationships.received.length}パターン）`}
                    </button>
                  )}
                </>
              )}
              <GlossaryNote anchor={GLOSSARY_ANCHORS.assists} label="アシストの組み合わせ" scope={`選んだシーズン・レギュラー/${postseasonLabel(situationalStatsSeason)}/合算・Q別/前後半に連動します。`} />
            </>
          )}
          </div>

          <div ref={onOffSaveRef} className="player-save-target" data-save-key="onoff">
          <ConditionTitle
            section
            title={withTeamLabel("オンコート/オフコート比較", teamSelLabel)}
            exportTitle={`${playerTitle}　オンコート／オフコート比較`}
            exportScope={situationalSeasonLabel}
            conditions={onOffConditions}
            exportConditions={withoutSeasonLabel(onOffConditions, situationalSeasonLabel)}
          />
          {!onOffSplit ? (
            <p className="loading">読み込み中...</p>
          ) : !onOffSplit.dataReady ? (
            situationalFailedCount > 0 ? (
              <RawGamesFailure count={situationalFailedCount} onRetry={retryPeriodRawGames} target="この表" />
            ) : (
              <p className="loading">読み込み中...</p>
            )
          ) : onOffSplit.merged.on.seconds === 0 ? (
            <p className="empty-message">出場記録がありません</p>
          ) : (
            (() => {
              const { on, off } = onOffSplit.merged;
              const rows: { label: string; onValue: number; offValue: number; isPct: boolean }[] = [
                { label: "ORtg", onValue: onOffOffRtg(on), offValue: onOffOffRtg(off), isPct: false },
                { label: "DRtg", onValue: onOffDefRtg(on), offValue: onOffDefRtg(off), isPct: false },
                { label: "NetRtg", onValue: onOffOffRtg(on) - onOffDefRtg(on), offValue: onOffOffRtg(off) - onOffDefRtg(off), isPct: false },
                {
                  label: "自チームFG%",
                  onValue: safeDiv(on.ownShooting.fgm, on.ownShooting.fga),
                  offValue: safeDiv(off.ownShooting.fgm, off.ownShooting.fga),
                  isPct: true,
                },
                {
                  label: "自チーム3P%",
                  onValue: safeDiv(on.ownShooting.tpm, on.ownShooting.tpa),
                  offValue: safeDiv(off.ownShooting.tpm, off.ownShooting.tpa),
                  isPct: true,
                },
                {
                  label: "自チームFT%",
                  onValue: safeDiv(on.ownShooting.ftm, on.ownShooting.fta),
                  offValue: safeDiv(off.ownShooting.ftm, off.ownShooting.fta),
                  isPct: true,
                },
                {
                  label: "相手チームFG%",
                  onValue: safeDiv(on.oppShooting.fgm, on.oppShooting.fga),
                  offValue: safeDiv(off.oppShooting.fgm, off.oppShooting.fga),
                  isPct: true,
                },
                {
                  label: "相手チーム3P%",
                  onValue: safeDiv(on.oppShooting.tpm, on.oppShooting.tpa),
                  offValue: safeDiv(off.oppShooting.tpm, off.oppShooting.tpa),
                  isPct: true,
                },
                {
                  label: "相手チームFT%",
                  onValue: safeDiv(on.oppShooting.ftm, on.oppShooting.fta),
                  offValue: safeDiv(off.oppShooting.ftm, off.oppShooting.fta),
                  isPct: true,
                },
              ];
              return (
                <>
                  <p className="page-subtitle">
                    オンコート {formatMinutesFromSeconds(Math.round(on.seconds))} ／ オフコート{" "}
                    {formatMinutesFromSeconds(Math.round(off.seconds))}
                  </p>
                  <div className="table-scroll">
                    <table className="sortable-table">
                      <thead>
                        <tr>
                          <th className="align-left">指標</th>
                          <th className="align-right" title={statDescription("オンコート")}>オンコート</th>
                          <th className="align-right" title={statDescription("オフコート")}>オフコート</th>
                          <th className="align-right" title={statDescription("差分（オン-オフ）")}>差分（オン-オフ）</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row) => (
                          <tr key={row.label}>
                            <td className="align-left">{row.label}</td>
                            <td className="align-right">{row.isPct ? formatPct(row.onValue) : formatDecimal(row.onValue)}</td>
                            <td className="align-right">{row.isPct ? formatPct(row.offValue) : formatDecimal(row.offValue)}</td>
                            <td className="align-right">
                              {row.isPct
                                ? `${formatSigned((row.onValue - row.offValue) * 100, 2)}pt`
                                : formatSigned(row.onValue - row.offValue, 2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <GlossaryNote anchor={GLOSSARY_ANCHORS.onOff} label="オンコート／オフコート" scope={`選んだシーズン・レギュラー/${postseasonLabel(situationalStatsSeason)}/合算に連動します（Q別/前後半には対応していません）。`} />
                </>
              );
            })()
          )}
          </div>

          <h2
            className={shotChartSupported ? "collapsible-heading" : undefined}
            onClick={shotChartSupported ? () => setSeasonShotChartExpanded((v) => !v) : undefined}
          >
            {shotChartSupported ? (seasonShotChartExpanded ? "▼ " : "▶ ") : ""}
            {withTeamLabel("ショットチャート", teamSelLabel)}
          </h2>
          {shotChartSupported && seasonShotChartExpanded && <ConditionLine conditions={shotChartConditions} />}
          {!shotChartSupported ? (
            <p className="empty-message">このシーズンのデータには対応していません</p>
          ) : !seasonShotChartExpanded ? null : seasonShotChartLoading || !seasonShotGameData ? (
            <p className="loading">読み込み中...</p>
          ) : (
            <>
              <FilterBar axes={shotChartFilterAxes} stateKey={pk("shotChartFilter")} onClearAll={clearShotChartFilters} />
              {shotChartPeriod === "ot" && filteredSeasonShotEvents.length === 0 && (
                <p className="empty-message">延長に出た試合のショットがありません</p>
              )}
              <div className="shot-chart-grid shot-chart-grid-single">
                <ShotChartPanel
                  teamName={playerTitle}
                  players={[]}
                  shots={withSeasonShotNames(filteredSeasonShotEvents, season, () => player.name)}
                  color={shotChartColor ?? "var(--accent)"}
                  accentColor={shotChartColor}
                  teams={shotChartTeams}
                  showPlayerSelector={false}
                />
              </div>
              <GlossaryNote anchor={GLOSSARY_ANCHORS.shotChart} label="ショットチャート" scope={`上の「シーズン別成績」のレギュラー/${postseasonLabel(null)}/合算に連動します。`} />
            </>
          )}
        </div>
      )}

      {tab === "gamelog" &&
        (logsLoading ? (
          <p className="loading">読み込み中...</p>
        ) : !gameLogs || gameLogs.length === 0 ? (
          <p className="empty-message">試合ログがありません</p>
        ) : (
          <div className="player-tab-panel">
            <div ref={gameLogSaveRef} className="player-save-target" data-save-key="gamelog">
            <ConditionTitle title={gameLogTitle.title} exportTitle={gameLogTitle.exportTitle} conditions={gameLogTitle.conditions} />
            <FilterBar stateKey={pk("gameLogFilter")} axes={gameLogSituational.axes} onClearAll={gameLogSituational.clear} />
            <div className="tab-bar">
              {BOXSCORE_TABS.map((t) => (
                <button
                  key={t.key}
                  className={`tab-button${gameBoxTab === t.key ? " active" : ""}`}
                  onClick={() => setGameBoxTab(t.key)}
                  type="button"
                >
                  {t.label}
                </button>
              ))}
            </div>
            {gameBoxLoading || !gameBoxRows || gameLogTeamGameLogsLoading ? (
              <p className="loading">読み込み中...</p>
            ) : (
              <div className="table-scroll player-sticky-2 player-sticky-gamelog">
                <SortableTable
                  key={gameBoxTab}
                  columns={toGameLogColumns(gameBoxTab, foulColumnsSplit([season]))}
                  rows={gameLogRowsShown}
                  rowKey={(r) => gameLogRowInfo(r).scheduleKey}
                  defaultSortKey="date"
                  linkTo={(r) => `/games/${gameLogRowInfo(r).scheduleKey}`}
                  rowBand={gameLogBand}
                />
              </div>
            )}
            {gameLogSituational.active && !gameBoxLoading && gameBoxRows && (
              <p className="page-subtitle">
                詳細フィルタを選んでいるときは、条件に合う出場した試合（{gameLogRowsShown.length}試合）だけを出しています（出場しなかった試合は出しません）。
              </p>
            )}
            {gameBoxTab === "misc" && <RuleChangeFootnote seasons={[season]} />}
            </div>
          </div>
        ))}

      {tab === "quarter" && playerId && (
        <div ref={quarterSaveRef} className="player-save-target" data-save-key="quarter">
        <PlayerQuarterTab
          playerName={playerTitle}
          teamLabel={teamSelLabel}
          combinedOnly={combinedOnly}
          playerId={playerId}
          season={season}
          league={league}
          logs={quarterLogsFiltered}
          ownTeamByScheduleKey={quarterTeamInfo?.ownTeamByScheduleKey ?? (careerTeamData ? EMPTY_OWN_TEAMS : undefined)}
          teamLogsByTeamId={quarterTeamInfo?.teamLogsByTeamId ?? (careerTeamData ? EMPTY_TEAM_LOGS : undefined)}
          loading={careerLoading || !careerData || !careerTeamData}
          situational={quarterSituational}
          category={quarterCategory}
          onCategoryChange={setQuarterCategory}
          gameType={quarterGameType}
          onGameTypeChange={setQuarterGameType}
          displayMode={quarterDisplayMode}
          onDisplayModeChange={setQuarterDisplayMode}
        />
        </div>
      )}

      {tab === "foreign" && playerId && (
        <PlayerForeignTab
          playerId={playerId}
          playerName={playerTitle}
          season={season}
          league={league}
          logs={quarterLogs}
          ownTeamByScheduleKey={quarterTeamInfo?.ownTeamByScheduleKey ?? (careerTeamData ? EMPTY_OWN_TEAMS : undefined)}
          teamLogsByTeamId={quarterTeamInfo?.teamLogsByTeamId ?? (careerTeamData ? EMPTY_TEAM_LOGS : undefined)}
          loading={careerLoading || !careerData || !careerTeamData}
          situational={foreignSituational}
        />
      )}

      {tab === "playedSplit" && playerId && (
        <PlayerPlayedSplit
          playerId={playerId}
          playerName={playerTitle}
          season={season}
          league={league}
          logs={quarterLogsAllTeams}
          teamSelection={teamSel}
          loading={careerLoading || !careerData}
          situational={playedSituational}
        />
      )}

      {tab === "opponentSplit" && playerId && (
        <div ref={opponentSaveRef} className="player-save-target" data-save-key="opponent">
        <PlayerOpponentSplit
          playerId={playerId}
          playerName={playerTitle}
          teamLabel={teamSelLabel}
          teamSelected={selTeamId !== null}
          season={opponentSplitSeason}
          seasonOptions={opponentSplitSeasons}
          onSeasonChange={setOpponentSplitSeason}
          logs={opponentSplitLogsFiltered}
          situational={opponentSplitSituational}
          ownTeamByScheduleKey={opponentSplitTeamInfo?.ownTeamByScheduleKey ?? (careerTeamData ? EMPTY_OWN_TEAMS : undefined)}
          teamLogsByTeamId={opponentSplitTeamInfo?.teamLogsByTeamId ?? (careerTeamData ? EMPTY_TEAM_LOGS : undefined)}
          loading={careerLoading || !careerData || !careerTeamData}
          category={opponentSplitCategory}
          onCategoryChange={setOpponentSplitCategory}
          gameType={opponentSplitGameType}
          onGameTypeChange={setOpponentSplitGameType}
          displayMode={opponentSplitDisplayMode}
          onDisplayModeChange={setOpponentSplitDisplayMode}
          shotsByScheduleKey={opponentSplitShots ?? undefined}
          shotsLoading={opponentSplitShotsLoading}
          yahooSupported={opponentSplitYahooSupported}
        />
        </div>
      )}

      {tab === "career" && (
        <div className="player-tab-panel">
          <div ref={careerSaveRef} className="player-save-target" data-save-key="career">
          <FilterBar simple stateKey={pk("careerFilter")} axes={careerFilterAxes} />
          <ConditionTitle title={withTeamLabel("通算成績", teamSelLabel)} exportTitle={`${playerTitle}　通算成績`} exportScope="通算" conditions={careerConditions} />
          {careerCategoryLoading ? (
            <p className="loading">読み込み中...</p>
          ) : careerCategory === "premier" && league === "premier" && careerError ? (
            <p className="error-message">{careerError}</p>
          ) : !careerCountTotals ? (
            <p className="empty-message">
              {careerCategory === "one" ? "この選手のB2・B.ONE での出場歴はありません" : "通算成績がありません"}
            </p>
          ) : (
            <div className="stat-grid">
              <StatTile label="PTS" value={formatDecimal(careerCountTotals.pts, 0)} />
              <StatTile label="FGM" value={formatDecimal(careerCountTotals.fgm, 0)} />
              <StatTile label="3PM" value={formatDecimal(careerCountTotals.tpm, 0)} />
              <StatTile label="2PM" value={formatDecimal(careerCountTotals.twoPm, 0)} />
              <StatTile label="FTM" value={formatDecimal(careerCountTotals.ftm, 0)} />
              <StatTile label="AST" value={formatDecimal(careerCountTotals.ast, 0)} />
              <StatTile label="TR" value={formatDecimal(careerCountTotals.reb, 0)} />
              <StatTile label="BLK" value={formatDecimal(careerCountTotals.blk, 0)} />
              <StatTile label="STL" value={formatDecimal(careerCountTotals.stl, 0)} />
              <StatTile label="G" value={String(careerCountTotals.gamesPlayed)} />
              <StatTile label="MIN" value={formatMinutesFromSeconds(careerCountTotals.minSeconds)} />
              <StatTile label="DD2" value={String(careerCountTotals.dd)} />
              <StatTile label="TD3" value={String(careerCountTotals.td)} />
              <StatTile label="OR" value={formatDecimal(careerCountTotals.oreb, 0)} />
              <StatTile label="DR" value={formatDecimal(careerCountTotals.dreb, 0)} />
              <StatTile label="F" value={formatDecimal(careerCountTotals.pf, 0)} />
              <StatTile label="FD" value={formatDecimal(careerCountTotals.foulsDrawn, 0)} />
              <StatTile label="PITP" value={formatDecimal(careerCountTotals.pt2in, 0)} />
              <StatTile label="FBPS" value={formatDecimal(careerCountTotals.ptfb, 0)} />
              <StatTile label="2ND PTS" value={formatDecimal(careerCountTotals.pt2nd, 0)} />
              <StatTile label="PTSOFFTO" value={formatDecimal(careerCountTotals.ptsOffTov, 0)} />
              <StatTile label="DUNK" value={formatDecimal(careerCountTotals.dunks, 0)} />
              <StatTile label="AND1" value={formatDecimal(careerCountTotals.basketCounts, 0)} />
              {careerFoulSplit ? (
                <>
                  <StatTile label="TF" value={formatDecimal(careerCountTotals.technicalFouls, 0)} />
                  <StatTile label="TF1" value={formatDecimal(careerCountTotals.technicalFoulsCat1, 0)} />
                  <StatTile label="TF2" value={formatDecimal(careerCountTotals.technicalFoulsCat2, 0)} />
                  <StatTile label="FLAG" value={formatDecimal(careerCountTotals.flagrantFouls, 0)} />
                  <StatTile label="DISR" value={formatDecimal(careerCountTotals.disruptiveFouls, 0)} />
                </>
              ) : (
                <>
                  <StatTile label="UFOUL" value={formatDecimal(careerCountTotals.unsportsmanlikeFouls, 0)} />
                  <StatTile label="TF" value={formatDecimal(careerCountTotals.technicalFouls, 0)} />
                </>
              )}
            </div>
          )}
          {careerCountTotals && <RuleChangeFootnote seasons={(careerCountTotalsSource ?? []).map((cd) => cd.season)} />}
          </div>
        </div>
      )}

      {tab === "highs" && (
        <div className="player-tab-panel">
          <FilterBar simple stateKey={pk("careerFilter")} axes={careerFilterAxes} />
          <ConditionTitle title={withTeamLabel("キャリアハイ・ワースト", teamSelLabel)} exportScope="通算" conditions={careerBaseConditions} />
          {careerCategoryLoading ? (
            <p className="loading">読み込み中...</p>
          ) : careerCategory === "premier" && league === "premier" && careerError ? (
            <p className="error-message">{careerError}</p>
          ) : !careerCountTotalsSource || (careerHighs.length === 0 && !careerTotal) ? (
            <p className="empty-message">
              {careerCategory === "one" ? "この選手のB2・B.ONE での出場歴はありません" : "キャリアハイのデータがありません"}
            </p>
          ) : (
            <>
              <h3 className="career-highs-subheading">キャリアハイ</h3>
              <div className="career-highs-grid">
                {careerHighs.map((h) => (
                  <CareerHighCard
                    gameLeague={careerCategory === "both" ? league : careerCategory}
                    key={h.key}
                    tieKey={`high:${h.key}`}
                    label={h.label}
                    display={h.display}
                    game={h.game}
                    otherGames={h.otherGames}
                    expandedKeys={expandedCareerTieCards}
                    onToggle={toggleCareerTieCard}
                    topEntries={h.topEntries}
                    format={h.format}
                    fraction={h.fraction}
                    topNExpandedKeys={expandedTopNCareerCards}
                    onToggleTopN={toggleTopNCareerCard}
                  />
                ))}
                {careerTotal && (
                  <>
                    <div className="career-high-card" key="dd2">
                      <div className="career-high-label">ダブルダブル達成数</div>
                      <div className="career-high-value">{careerTotal.ddtd.dd}</div>
                    </div>
                    <div className="career-high-card" key="td3">
                      <div className="career-high-label">トリプルダブル達成数</div>
                      <div className="career-high-value">{careerTotal.ddtd.td}</div>
                    </div>
                  </>
                )}
              </div>
              <GlossaryNote anchor={GLOSSARY_ANCHORS.records} label="キャリアハイ" />
              <h3 className="career-highs-subheading">キャリアワースト</h3>
              <div className="career-highs-grid">
                {careerWorsts.map((h) => (
                  <CareerHighCard
                    gameLeague={careerCategory === "both" ? league : careerCategory}
                    key={h.key}
                    tieKey={`worst:${h.key}`}
                    label={h.label}
                    display={h.display}
                    game={h.game}
                    otherGames={h.otherGames}
                    expandedKeys={expandedCareerTieCards}
                    onToggle={toggleCareerTieCard}
                    topEntries={h.topEntries}
                    format={h.format}
                    topNExpandedKeys={expandedTopNCareerCards}
                    onToggleTopN={toggleTopNCareerCard}
                  />
                ))}
              </div>
              <RuleChangeFootnote seasons={careerCountTotalsSource.map((cd) => cd.season)} />
            </>
          )}
          {openedHighRef && (
            // 保存の間だけ使う画面外の枠（ランキングの個人の保存画像と同じ形。開いた項目の上位の試合を並べる）
            <ExportTarget
              ref={highsSaveRef}
              className="export-target-compact export-target-rankings-player export-target-teamcol player-save-hidden"
              baseDate={{ kind: "allTime", gameType: careerGameTypeFilter }}
            >
              <div data-save-key="highs">
                <ConditionTitle
                  title={`通算 ${playerTitle} キャリア${openedHighRef.kind === "high" ? "ハイ" : "ワースト"} ${openedHighRef.h.label}ランキング`}
                  conditions={careerBaseConditions}
                />
                <PlayerNamePool names={[player.name]}>
                  <RankedList
                    rows={openedHighRef.h.topEntries}
                    def={{
                      key: openedHighRef.h.key,
                      label: openedHighRef.h.label,
                      value: (e) => e.value,
                      format: (e) => (openedHighRef.h.format ? openedHighRef.h.format(e.value) : String(e.value)),
                      higherIsBetter: openedHighRef.kind === "high" ? !(openedHighRef.h.lowerIsBetter ?? false) : !!(openedHighRef.h.lowerIsBetter ?? false),
                    }}
                    renderValue={(e) => (
                      <RecordValue
                        text={openedHighRef.h.format ? openedHighRef.h.format(e.value) : String(e.value)}
                        fraction={openedHighRef.h.fraction?.(e.game)}
                      />
                    )}
                    tieKey={(e) => String(e.value)}
                    rowKey={(e) => `${e.rank}-${e.game.scheduleKey}`}
                    name={() => <ResponsivePlayerName name={player.name} exportLineFirst />}
                    subLabel={(e) => <PlayerGameRecordLine e={highRowOf(e.game)} season={e.game.season} />}
                    linkTo={(e) => `/players/${player.playerId}?season=${e.game.season}`}
                    subLinkTo={(e) => `/games/${e.game.scheduleKey}?season=${e.game.season}`}
                    teamColor={(e) => teamColorOf(currentTeamColors, highRowOf(e.game).teamId, e.game.season)?.primary}
                    chipColor={(e) => teamChipColor(highRowOf(e.game).teamId, currentTeamColors, e.game.season)}
                    colorSeason={(e) => e.game.season}
                    avatar={(e) => (
                      <PlayerPhoto playerId={player.playerId} size={56} className="player-cell-photo" placeholder season={e.game.season} teamId={highRowOf(e.game).teamId} />
                    )}
                    exportKeepSub
                    teamCol={{
                      abbr: (e) => teamShortName(highRowOf(e.game).teamId, highRowOf(e.game).teamName),
                      subWide: (e) => <PlayerGameRecordLine e={highRowOf(e.game)} season={e.game.season} withoutTeam />,
                    }}
                    nameLineFirst
                    unit="試合"
                    sortable={false}
                    compact
                  />
                </PlayerNamePool>
              </div>
            </ExportTarget>
          )}
        </div>
      )}

      {tab === "compare" && (
        <div className="player-tab-panel">
          <div className="player-compare-slots">
            {([0, 1] as const).map((i) => {
              const slot = compareSlots[i];
              const updateSlot = (patch: Partial<CompareSlotState>) =>
                setCompareSlots((prev) => {
                  const next: [CompareSlotState, CompareSlotState] = [...prev];
                  next[i] = { ...next[i], ...patch };
                  return next;
                });
              return (
                <div className="player-compare-slot" key={i}>
                  <CompareSlotFilter
                    stateKey={pk(`compareSlot${i}`)}
                    selects={[
                      {
                        id: "season",
                        label: "シーズン",
                        value: slot.season,
                        options: [
                          { value: "", label: "未選択" },
                          ...[...(careerData ?? [])]
                            .map((cd) => cd.season)
                            // 比較は同じリーグの中どうしだけ。B.ONE は B.ONE と旧B2 のシーズンを選べる（旧B2 は「（旧B2）」を付ける。506-7章）
                            .filter((s) => isLeagueCompareSeason(league, s, seasons))
                            .reverse()
                            .map((s) => ({ value: s, label: compareSeasonLabel(s, league) })),
                        ],
                        onChange: (nextSeason) => updateSlot({ season: nextSeason, filter: { range: { kind: "all" } } }),
                      },
                    ]}
                    enabled={!!slot.season}
                    disabledNote="シーズンを選択してください"
                    filter={slot.filter}
                    onFilter={(f) => updateSlot({ filter: f })}
                    halves={compareOpponentRecords[i]?.halves}
                    commonGameType={compareGameType}
                    biweekPeriods={compareBiweek[i]}
                    opponentWinRateSupported={!!compareOpponentRecords[i]}
                    opponentLatestWinRateSupported={!!compareOpponentRecords[i]?.latestWinRates}
                    ownTeamDivisionSupported={!!divisionHistory && !!careerTeamData?.get(slot.season)}
                    opponentDivisions={opponentDivisionChoices(divisionHistory, slot.season, league)}
                  />
                </div>
              );
            })}
          </div>
          <FilterBar simple stateKey={pk("compareCommon")} axes={[gameTypeAxis(compareGameType, setCompareGameType, null)]} />
          <CompareCategoryBar tabs={playerCompareTabs(league)} category={compareTab} onCategory={setCompareTab} />
          {compareSlotDescriptions.length > 0 && (
            <ConditionTitle title={compareTitle.title} conditions={compareTitle.conditions} />
          )}
          {careerLoading ? (
            <p className="loading">読み込み中...</p>
          ) : careerError ? (
            <p className="error-message">{careerError}</p>
          ) : (
            <ComparisonTable
              rows={compareRows}
              defs={playerCompareDefs(compareTab, foulColumnsSplit(compareSlots.map((slot) => slot.season).filter((s): s is string => !!s)))}
              rowKey={(r) => r.key}
              name={(r) => r.label}
              linkTo={() => `/players/${player.playerId}`}
              teamColor={() => accentColor}
              jaNames
            />
          )}
          {tabIgnoresFilters(compareTab) && compareTab === "shooting" && compareFiltered.some(Boolean) && (
            <p className="page-subtitle">この表の項目は、{selTeamId !== null ? "チーム・" : ""}試合区分・シチュエーションの絞り込みを掛けられないため、絞り込みのある枠は「-」です（シーズン全体の記録）。</p>
          )}
          {compareTab === "misc" && (
            <RuleChangeFootnote seasons={compareSlots.map((slot) => slot.season).filter((s): s is string => !!s)} />
          )}
        </div>
      )}
      {/* 保存の窓（9つの内容）。右端の行（戻る・md・保存）には置かない（行の並びが崩れる） */}
      <div className="player-save-launcher">
        <ExportImageButton
          multi
          choicesLabel="保存する内容"
          choices={playerSaveChoices}
          defaultChoiceKey="header"
          defaultChoiceKeys={playerSaveDefaultKeys.filter((k) => !playerSaveChoices.find((c) => c.key === k)?.disabledReason)}
          restoreAfterSave={restorePlayerSave}
          choiceOptions={{
            season: saveTypeOptions("season", "シーズン別成績", seasonBreakdownTab, SEASON_SAVE_TYPES),
            quarter: saveTypeOptions("quarter", "Q別スタッツ", quarterCategory, BOX4_SAVE_TYPES),
            gamelog: saveTypeOptions("gamelog", "試合ログ", gameBoxTab, BOX4_SAVE_TYPES),
            opponent: saveTypeOptions("opponent", "対戦相手別", opponentSplitCategory, OPPONENT_SAVE_TYPES),
            situational: (
              <span className="export-option-group export-multi-group" role="group" aria-label="シチュエーション別成績に載せる項目">
                <span className="export-option-label">シチュエーション別成績に載せる項目</span>
                <label className="export-multi-item export-multi-all">
                  <input
                    type="checkbox"
                    checked={situationalSaveOff.length === 0}
                    onChange={(e) => setSituationalSaveOff(e.target.checked ? [] : situationalStatsGroups.map((g) => g.key))}
                  />
                  すべて選ぶ
                </label>
                {situationalStatsGroups.map((g) => (
                  <label key={g.key} className="export-multi-item">
                    <input
                      type="checkbox"
                      checked={!situationalSaveOff.includes(g.key)}
                      onChange={(e) => setSituationalSaveOff((prev) => (e.target.checked ? prev.filter((k) => k !== g.key) : [...prev, g.key]))}
                    />
                    {g.label}
                  </label>
                ))}
              </span>
            ),
          }}
        />
      </div>
    </div>
  );
}

/**
 * シーズンごとの内訳（レギュラー/プレーオフ/合算トグル込み）を表示するテーブル。
 * 「シーズン成績」（当該シーズン単体のボックススコア）で使っていたのと同じ
 * トラディショナル/アドバンスド/Misc/スコアリングのカテゴリタブをこちらに統合し、
 * 「シーズン成績」セクション自体は削除した（47章・49章で指摘した「片方にしかカテゴリ
 * 切り替えが無い」食い違いの解消。DESIGN.md参照）。表示モードは平均/合計を選べる
 * （当初は「平均」固定だったが、切り替えられるようにする要望を受けて解除した）。
 * DD2/TD3のみ列定義に無いため、末尾に独自の列として追加する。
 */
function SeasonBreakdownTable({
  league,
  careerData,
  teamId,
  combinedOnly,
  gameTypeFilter,
  teamData,
  displayMode,
  playerId,
  playerName,
  period,
  periodSources,
  activeTab: controlledActiveTab,
  onTabChange,
  careerShots,
  careerShotsLoading,
}: {
  league: League;
  /** 表示するチームを選んでいるときは、そのチームの試合だけの試合ログ */
  careerData: CareerSeasonLogs[] | null;
  teamId: string | null;
  /** 「合算」のとき、移籍したシーズンは合計行だけを出す */
  combinedOnly: boolean;
  gameTypeFilter: SeasonGameTypeFilter;
  teamData: Map<string, CareerSeasonTeamInfo> | null;
  /** 試合種別・Q別/前後半・表示は親のFilterBarで選ぶ（表示モードは読むだけ） */
  displayMode: SeasonDisplayMode;
  playerId: string;
  /** 保存画像の見出し（Scoring %）に入れる選手名 */
  playerName: string;
  period: PeriodRangeValue;
  /** Q別・前後半のときの、シーズンごとのピリオド別の索引（DESIGN.md 256章） */
  periodSources: ReadonlyMap<string, SeasonPeriodSource | null>;
  /**
   * カテゴリタブ（シューティングを含む）を外部から制御する場合に指定する（試合詳細ページの
   * BoxscoreTable.tsxのactiveTab/onTabChangeと同じパターン。DESIGN.md参照）。未指定なら
   * コンポーネント内部のstateでタブを管理する
   */
  activeTab?: SeasonBoxTabKey | "shooting" | "scoringComposition" | "onoff" | "tts";
  onTabChange?: (tab: SeasonBoxTabKey | "shooting" | "scoringComposition" | "onoff" | "tts") => void;
  /** シューティングタブ用: scheduleKeyごとのこの選手のショット（Yahoo PBP対応シーズンのみ） */
  careerShots: Map<string, YahooShotEvent[]>;
  careerShotsLoading: boolean;
}) {
  const isRookie = useIsRookie();
  const isYouth = useIsYouth();
  const [internalTab, setInternalTab] = useState<SeasonBoxTabKey | "shooting" | "scoringComposition" | "onoff" | "tts">("traditional");
  const tab = controlledActiveTab ?? internalTab;
  const setTab = onTabChange ?? setInternalTab;
  // 列ヘッダークリックソート（RankingsPage等のSortableTableと同じ「1回目クリックで降順、
  // もう一度クリックで昇順」の切り替え方式を踏襲。DESIGN.md参照）。未選択（null）時は
  // 元の並び順（シーズン降順）のまま。「通算」行は常に最下部に固定し、ソート対象に含めない。
  // ブラウザバックでの再マウント後も維持されるよう、playerId単位でキャッシュする
  // （src/lib/pageStateCache.ts参照）
  const [sortKey, setSortKey] = usePageState<string | null>(`player:${playerId}:seasonBreakdownSortKey`, null);
  const [sortDir, setSortDir] = usePageState<"asc" | "desc">(`player:${playerId}:seasonBreakdownSortDir`, "desc");
  const playedFilteredLogs = (logs: PlayerGameLog[]) => filterByGameType(logs.filter((g) => g.min > 0), gameTypeFilter);
  const periodOption = seasonPeriodOption(period);

  // シーズン内移籍対応: 所属チームごとにbuildTeamSplitRowsForPeriodで分割する（1チームのみなら
  // 1行、複数チームにまたがる場合はチーム別の行＋「複数チーム」の合計行）。「試合」選択時は
  // 追加取得不要の既存ロジックにそのまま委譲し、Q別/前後半選択時のみgamesByScheduleKeyの
  // 生データから再集計する（DESIGN.md参照）。通算（total）の集計対象はisCombinedがtrueの行、
  // または単一チームの行のみ（countsTowardTotal）にし、チーム別の内訳行を二重に足し込まないようにする
  const seasonRows = useMemo(() => {
    if (!careerData) return [];
    const rows: (TeamSplitRow & { season: string; ddtd: { dd: number; td: number; p10: number }; countsTowardTotal: boolean; record: PlayerRecord; playedGames: number; teamGames: number | undefined })[] = [];
    for (const cd of [...careerData].reverse()) {
      const played = playedFilteredLogs(cd.logs);
      if (played.length === 0) continue;
      const info = teamData?.get(cd.season);
      const seasonStartYear = Number(cd.season.split("-")[0]);
      // 移籍した選手の「複数チーム」の行（と通算）の USG%・PPP・DRtg の分母も、本人が出場した試合の所属チームの合計（チーム別の行の合計。DESIGN.md 333章）
      const splitRows = buildTeamSplitRowsFromPeriodSource(
        cd.season,
        played,
        info?.ownTeamByScheduleKey ?? new Map(),
        // USG%・%-shareの分母は、レギュラー/プレーオフ絞り込み後の試合だけに限定する
        info ? sumTeamTotalsForLogs(played, info.ownTeamByScheduleKey, info.teamLogsByTeamId) : new Map(),
        displayMode,
        seasonStartYear,
        playerId,
        period,
        periodSources.get(cd.season),
      );
      // on/off タブ: 試合ごとの所属チームの試合ログで Off を出す（試合全体だけ。DESIGN.md 304・372章）
      const onOffTeamLogOf = (g: PlayerGameLog) => {
        const teamId = info?.ownTeamByScheduleKey.get(g.scheduleKey)?.teamId;
        return teamId ? info?.teamLogsByTeamId.get(teamId)?.find((t) => t.scheduleKey === g.scheduleKey) : undefined;
      };
      const onOffOk = tab === "onoff" && !onOffUnavailableReason(cd.season, period !== "all");
      for (const row of splitRows) {
        rows.push({
          ...row,
          ctx: { ...row.ctx, onOff: onOffOk ? onOffTotalsFromLogs(row.logs, onOffTeamLogOf) : null },
          season: cd.season,
          ddtd: countDoubleTripleDoubles(row.logs),
          countsTowardTotal: row.isCombined || splitRows.length === 1,
          // 本人が出場した試合のチームの勝敗（区間を選んでいるときは、Gと同じ試合）
          record: playerRecordOfLogs(row.logs, playerId, period, periodSources.get(cd.season)),
          // 出場率: 出場した試合数（区間を選んでいても試合全体で数える）÷その所属チームの試合数（レギュラー/プレーオフの絞り込みに合わせる）。複数チームの合計行は出さない
          playedGames: row.logs.filter((g) => g.min > 0).length,
          teamGames: row.isCombined || !row.teamId ? undefined : filterByGameType(info?.teamLogsByTeamId.get(row.teamId) ?? [], gameTypeFilter).length || undefined,
        });
      }
    }
    return rows;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [careerData, gameTypeFilter, teamData, displayMode, playerId, period, periodSources, tab]);

  // 通算行のEFFは、複数シーズンの生カウント値を先に合算してから1回だけeff()を呼ぶと
  // 年度で異なる計算式（DESIGN.md参照）を誤って混在適用してしまうため、シーズンごとに
  // 正しい式で算出した合計EFFをここで合算してから、表示モードに応じた係数（modeFactor、
  // 平均/合計とも同じ考え方）をかける（seasonTotalEff参照）。通算行のraw合計は、「試合」選択時は
  // 既存のsumPlayerGameLogs（永続集計）、Q別/前後半選択時は全シーズンの出場試合の生データから
  // 再集計したbuildPeriodFilteredRawTotalsを使う（seasonRows自体が既にどちらの方式でも
  // 期間フィルタ反映済みのため、EFF合算部分はperiod分岐不要でそのまま動く）
  const total = useMemo(() => {
    if (!careerData || seasonRows.length === 0) return null;
    const allPlayed = careerData.flatMap((cd) => playedFilteredLogs(cd.logs));
    if (allPlayed.length === 0) return null;
    const totalRows = seasonRows.filter((r) => r.countsTowardTotal);
    const totalTeam = totalRows.reduce((acc, r) => sumTeamSeasonTotals(acc, r.ctx.team), EMPTY_TEAM_TOTALS);
    const latestSeasonStartYear = Math.max(...seasonRows.map((r) => r.ctx.seasonStartYear));

    const totalRaw =
      period === "all"
        ? sumPlayerGameLogs(allPlayed)
        : periodRawTotalsFromSources(
            careerData.flatMap((cd) => playedFilteredLogs(cd.logs).map((log) => ({ season: cd.season, log }))),
            playerId,
            period,
            periodSources,
          ).raw;
    if (totalRaw.gamesPlayed === 0) return null;
    const ctx = { ...buildSeasonBoxscoreCtx(totalRaw, totalTeam, displayMode, latestSeasonStartYear), onOff: mergeOnOffTotals(totalRows.map((r) => r.ctx.onOff)) };
    const totalEffSum = totalRows.reduce((sum, r) => sum + seasonTotalEff(r.ctx.raw, r.ctx.seasonStartYear), 0);
    const record = careerData.reduce<PlayerRecord>(
      (acc, cd) => {
        const r = playerRecordOfLogs(playedFilteredLogs(cd.logs), playerId, period, periodSources.get(cd.season));
        return { wins: acc.wins + r.wins, losses: acc.losses + r.losses };
      },
      { wins: 0, losses: 0 },
    );
    return {
      ctx,
      ddtd: countDoubleTripleDoubles(allPlayed),
      effValue: totalEffSum * modeFactor(totalRaw, displayMode),
      record,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [careerData, gameTypeFilter, seasonRows, displayMode, playerId, period, periodSources]);

  const columns =
    tab === "shooting" || tab === "scoringComposition" || tab === "tts"
      ? []
      : tab === "onoff"
        ? SEASON_ONOFF_COLUMNS
        : seasonBoxColumnsWithFtrPpp(tab, foulColumnsSplit((careerData ?? []).map((cd) => cd.season)));
  // DD2・TD3 は試合全体の記録でしか判定できないため、Q別/前後半を選んでいるときは「-」（ベンチ得点の列と同じ扱い。DESIGN.md 180章）
  const ddtdUnavailable = !!periodOption && periodOption.periods !== null;

  // シューティングタブ: 各行（シーズン・チーム別内訳）に属する試合ログのscheduleKeyから
  // careerShotsを引いてShotTypeBreakdownを組み立てる。列（シュートタイプ×2P/3P×M/A/%）は
  // 全行（通算行込み）を横断したシュートタイプの和集合から作る
  const seasonShotBreakdownByKey = useMemo(() => {
    if (tab !== "shooting") return new Map<string, ShotTypeBreakdown>();
    const map = new Map<string, ShotTypeBreakdown>();
    for (const r of seasonRows) {
      map.set(r.key, buildShotTypeBreakdown(r.logs.flatMap((l) => careerShots.get(l.scheduleKey) ?? [])));
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, seasonRows, careerShots]);
  const seasonTotalShotBreakdown = useMemo(() => {
    if (tab !== "shooting") return {};
    const totalRows = seasonRows.filter((r) => r.countsTowardTotal);
    return buildShotTypeBreakdown(totalRows.flatMap((r) => r.logs.flatMap((l) => careerShots.get(l.scheduleKey) ?? [])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, seasonRows, careerShots]);
  const seasonTotalShotGamesPlayed = seasonRows.filter((r) => r.countsTowardTotal).reduce((sum, r) => sum + r.ctx.raw.gamesPlayed, 0);
  const seasonShotTypeKeys = useMemo(
    () =>
      sortShotTypeKeys([
        ...new Set([...seasonShotBreakdownByKey.values(), seasonTotalShotBreakdown].flatMap((b) => Object.keys(b))),
      ]),
    [seasonShotBreakdownByKey, seasonTotalShotBreakdown],
  );
  const seasonShotColumns = shotTypeEntityColumns<{ breakdown?: ShotTypeBreakdown; gamesPlayed?: number }>(
    seasonShotTypeKeys,
    (r) => r.breakdown,
    displayMode === "total" ? "total" : "perGame",
    (r) => r.gamesPlayed ?? 0,
  );

  const seasonRowSortValue = (r: (typeof seasonRows)[number], key: string): number | string => {
    switch (key) {
      case "season":
        return r.season;
      case "team":
        return teamReadingSortValue(r.teamLabel);
      case "record":
        return r.record.wins - r.record.losses + r.record.wins / 1000;
      case "winpct":
        return playerWinPct(r.record) ?? -1;
      case "gpRatio":
        return gamesPlayedRatioPercent(r.playedGames, r.teamGames) ?? -1;
      case "dd2":
        return ddtdUnavailable ? 0 : r.ddtd.dd;
      case "td3":
        return ddtdUnavailable ? 0 : r.ddtd.td;
      case "pts10":
        return ddtdUnavailable ? 0 : r.ddtd.p10;
      default: {
        if (tab === "shooting") {
          const col = seasonShotColumns.find((c) => c.key === key);
          return col ? col.sortValue({ breakdown: seasonShotBreakdownByKey.get(r.key), gamesPlayed: r.ctx.raw.gamesPlayed }) : 0;
        }
        const col = columns.find((c) => c.key === key);
        return col ? col.value(r.ctx, displayMode) : 0;
      }
    }
  };

  // 並べ替えは、同じシーズンの行（チーム別の行と合計行）をひとまとまりにして動かす
  const seasonGroups = useMemo(
    () =>
      sortGroups(
        groupConsecutive(combinedOnly ? seasonRows.filter((r) => r.countsTowardTotal) : seasonRows, (r) => r.season),
        sortKey ? { key: sortKey, dir: sortDir } : null,
        sortKey ? { [sortKey]: (r) => seasonRowSortValue(r, sortKey) } : {},
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [seasonRows, sortKey, sortDir, columns, displayMode, tab, seasonShotColumns, seasonShotBreakdownByKey, combinedOnly],
  );

  const handleHeaderClick = (key: string) => {
    if (key === sortKey) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  };
  const sortIndicator = (key: string) => <SortMark active={sortKey === key} descending={sortDir === "desc"} />;
  const sortAria = (key: string) => (sortKey === key ? (sortDir === "asc" ? "ascending" : "descending") : undefined);

  if (!careerData || seasonRows.length === 0) {
    return <p className="empty-message">通算成績がありません</p>;
  }

  const tabBar = (
    <div className="tab-bar-with-toggle">
      <div className="tab-bar">
        {SEASON_BOX_TABS.map((t) => (
          <button key={t.key} className={`tab-button${tab === t.key ? " active" : ""}`} onClick={() => setTab(t.key)} type="button">
            {t.label}
          </button>
        ))}
        <button
          className={`tab-button${tab === "shooting" ? " active" : ""}`}
          onClick={() => setTab("shooting")}
          title={SHOOTING_TAB_TOOLTIP}
          type="button"
        >
          {CATEGORY_LABELS.shooting}
        </button>
        <button
          className={`tab-button${tab === "scoringComposition" ? " active" : ""}`}
          onClick={() => setTab("scoringComposition")}
          type="button"
        >
          {CATEGORY_LABELS.scoringComposition}
        </button>
        <button className={`tab-button${tab === "onoff" ? " active" : ""}`} onClick={() => setTab("onoff")} type="button">
          {ONOFF_TAB_LABEL}
        </button>
        <button className={`tab-button${tab === "tts" ? " active" : ""}`} onClick={() => setTab("tts")} type="button">
          {PLAYER_TTS_TAB_LABEL}
        </button>
      </div>
    </div>
  );

  // 選手の Time to Shot（DESIGN.md 480章）。シーズン全体の値だけ（区間を選んだときは「-」）
  if (tab === "tts") {
    return (
      <>
        {tabBar}
        <PlayerSeasonTtsTable
          playerId={playerId}
          seasons={careerData.map((cd) => cd.season)}
          gameType={gameTypeFilter}
          league={league}
          blocked={period !== "all"}
          teamId={teamId}
          combinedOnly={combinedOnly}
          playerName={playerName}
          teamNameOf={(season, teamId) => {
            for (const t of teamData?.get(season)?.ownTeamByScheduleKey.values() ?? []) if (t.teamId === teamId) return t.teamName;
            return teamId;
          }}
        />
      </>
    );
  }

  // Scoring %（得点構成）のシーズン別推移（DESIGN.md 141章）。1行＝1シーズン、新しいシーズンが上、移籍したシーズンは1本
  if (tab === "scoringComposition") {
    return (
      <>
        {tabBar}
        <PlayerSeasonScoringChart
          playerName={playerName}
          seasons={[...careerData]
            .sort((a, b) => b.season.localeCompare(a.season))
            .map((cd) => ({ season: cd.season, logs: cd.logs, ownTeamByScheduleKey: teamData?.get(cd.season)?.ownTeamByScheduleKey }))}
        />
      </>
    );
  }

  if (tab === "shooting" && careerShotsLoading) {
    return (
      <>
        {tabBar}
        <p className="loading">読み込み中...</p>
      </>
    );
  }
  if (tab === "shooting" && seasonShotTypeKeys.length === 0) {
    return (
      <>
        {tabBar}
        <p className="empty-message">このシーズンのデータには対応していません</p>
      </>
    );
  }

  return (
    <>
      {tabBar}
      <div className="table-scroll player-sticky-2 player-sticky-season">
        <table className={`stats-table${hasMergedGroup(seasonGroups) ? " merged-table" : ""}`}>
          <thead>
            <ScoringGroupRow columns={tab === "shooting" ? seasonShotColumns : columns} leading={2} trailing={3} />
            <tr>
              <th className="align-left sortable-col" onClick={() => handleHeaderClick("season")} aria-sort={sortAria("season")}>
                シーズン{sortIndicator("season")}
              </th>
              <th className="align-left sortable-col" onClick={() => handleHeaderClick("team")} aria-sort={sortAria("team")}>
                チーム{sortIndicator("team")}
              </th>
              {(tab === "shooting" ? seasonShotColumns : columns).map((col, i, all) => (
                <Fragment key={col.key}>
                  <th
                    className={`align-right sortable-col ${groupStartClass(all, i)}`}
                    title={statDescription(col.label)}
                    onClick={() => handleHeaderClick(col.key)}
                    aria-sort={sortAria(col.key)}
                  >
                    {col.label}
                    {sortIndicator(col.key)}
                  </th>
                  {/* 出場率・勝敗・勝率: Gの右（トラディショナルだけ） */}
                  {tab === "traditional" && col.key === "g" && (
                    <>
                      <th className="align-right sortable-col" title={statDescription("出場率")} onClick={() => handleHeaderClick("gpRatio")} aria-sort={sortAria("gpRatio")}>
                        出場率{sortIndicator("gpRatio")}
                      </th>
                      <th className="align-right sortable-col" title={statDescription("勝敗")} onClick={() => handleHeaderClick("record")} aria-sort={sortAria("record")}>
                        勝敗{sortIndicator("record")}
                      </th>
                      <th className="align-right sortable-col" title={statDescription("勝率")} onClick={() => handleHeaderClick("winpct")} aria-sort={sortAria("winpct")}>
                        勝率{sortIndicator("winpct")}
                      </th>
                    </>
                  )}
                </Fragment>
              ))}
              <th className="align-right sortable-col" title={statDescription("DD2")} onClick={() => handleHeaderClick("dd2")} aria-sort={sortAria("dd2")}>
                DD2{sortIndicator("dd2")}
              </th>
              <th className="align-right sortable-col" title={statDescription("TD3")} onClick={() => handleHeaderClick("td3")} aria-sort={sortAria("td3")}>
                TD3{sortIndicator("td3")}
              </th>
              <th className="align-right sortable-col" title={statDescription("PTS10")} onClick={() => handleHeaderClick("pts10")} aria-sort={sortAria("pts10")}>
                PTS10{sortIndicator("pts10")}
              </th>
            </tr>
          </thead>
          <tbody>
            {mergedRows(seasonGroups).map(({ row: r, span }) => (
              <tr key={r.key} className={mergedRowClass(span, r.isCombined && "season-team-total-row")}>
                {span > 0 && (
                  <td className="align-left" rowSpan={span > 1 ? span : undefined}>
                    {r.season}
                    {isRookie(playerId, r.season) && <RookieBadge />}
                    {isYouth(playerId, r.season) && <YouthBadge />}
                  </td>
                )}
                <td className="align-left player-team-cell">
                  {r.teamId ? (
                    <RouterLink to={`/teams/${r.teamId}?season=${r.season}&league=${league}`} className="cell-link">
                      <TeamChip teamId={r.teamId} season={r.season}>{r.teamLabel}</TeamChip>
                    </RouterLink>
                  ) : (
                    r.teamLabel
                  )}
                </td>
                {tab === "shooting"
                  ? seasonShotColumns.map((col) => (
                      <td key={col.key} className="align-right">
                        {col.format!({ breakdown: seasonShotBreakdownByKey.get(r.key), gamesPlayed: r.ctx.raw.gamesPlayed })}
                      </td>
                    ))
                  : columns.map((col, i) => (
                      <Fragment key={col.key}>
                        <td className={`align-right ${groupStartClass(columns, i)}`}>{col.format(r.ctx, displayMode)}</td>
                        {tab === "traditional" && col.key === "g" && (
                          <>
                            <td className="align-right">{formatGamesPlayedRatio(r.playedGames, r.teamGames)}</td>
                            <td className="align-right">{formatPlayerRecord(r.record)}</td>
                            <td className="align-right">{formatPlayerWinPct(r.record)}</td>
                          </>
                        )}
                      </Fragment>
                    ))}
                <td className="align-right">{ddtdUnavailable ? "-" : r.ddtd.dd}</td>
                <td className="align-right">{ddtdUnavailable ? "-" : r.ddtd.td}</td>
                <td className="align-right">{ddtdUnavailable ? "-" : r.ddtd.p10}</td>
              </tr>
            ))}
            {total && (
              <tr className="career-total-row">
                <td className="align-left">通算</td>
                <td className="align-left" />
                {tab === "shooting"
                  ? seasonShotColumns.map((col) => (
                      <td key={col.key} className="align-right">
                        {col.format!({ breakdown: seasonTotalShotBreakdown, gamesPlayed: seasonTotalShotGamesPlayed })}
                      </td>
                    ))
                  : columns.map((col, i) => (
                      <Fragment key={col.key}>
                        <td className={`align-right ${groupStartClass(columns, i)}`}>
                          {col.key === "eff"
                            ? formatDecimal(total.effValue, countDigits(displayMode))
                            : col.format(total.ctx, displayMode)}
                        </td>
                        {tab === "traditional" && col.key === "g" && (
                          <>
                            <td className="align-right">-</td>
                            <td className="align-right">{formatPlayerRecord(total.record)}</td>
                            <td className="align-right">{formatPlayerWinPct(total.record)}</td>
                          </>
                        )}
                      </Fragment>
                    ))}
                <td className="align-right">{ddtdUnavailable ? "-" : total.ddtd.dd}</td>
                <td className="align-right">{ddtdUnavailable ? "-" : total.ddtd.td}</td>
                <td className="align-right">{ddtdUnavailable ? "-" : total.ddtd.p10}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {tab === "onoff" && <OnOffNote seasons={seasonRows.map((r) => r.season)} periodSelected={period !== "all"} />}
      <OnCourtShareNote
        tab={tab}
        rows={seasonRows.filter((r) => r.countsTowardTotal).map((r) => ({ season: r.season, gamesPlayed: r.ctx.raw.gamesPlayed, ocGames: r.ctx.raw.ocGames }))}
      />
    </>
  );
}

function ProfileItem({ label, value }: { label: string; value: string }) {
  return (
    <span className="profile-item">
      <span className="label">{label}</span>
      <span className="value">{value}</span>
    </span>
  );
}

function StatTile({ label, value, rank }: { label: string; value: string; rank?: string }) {
  return (
    <div className="stat-tile">
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      {rank && <div className="rank">{rank}</div>}
    </div>
  );
}

/**
 * キャリアハイ/ワーストの1項目カード。同値の試合が複数ある場合、代表試合（最新）を主表示にし、
 * 残りは「他◯試合」ボタンで展開できるようにする（日付・対戦カードの一覧、各試合は試合詳細へリンク）。
 * `topEntries`が渡された場合（キャリアハイ・キャリアワースト双方、Batch 3・2026-09-16に
 * ワーストへも拡大）、項目名自体をクリックするとトップ◯（同値タイの末尾は全員含む。件数は
 * 呼び出し側が決める。TOV等「多い方が悪い」項目のワースト側はトップ5、それ以外はトップ10）
 * が別途展開できる。デフォルトは非表示
 */
function CareerHighCard({
  gameLeague,
  tieKey,
  label,
  display,
  game,
  otherGames,
  expandedKeys,
  onToggle,
  topEntries = [],
  format,
  fraction,
  topNExpandedKeys,
  onToggleTopN,
}: {
  /** 試合へのリンクのリーグ（通算成績・キャリアハイのカテゴリ） */
  gameLeague: League;
  tieKey: string;
  label: string;
  display: string;
  fraction?: (g: CareerHighGame) => readonly [number, number];
  /** 無いときは、成功率の最低成功数を満たす試合が1つも無い */
  game: CareerHighGame | undefined;
  otherGames: CareerHighGame[];
  expandedKeys: Set<string>;
  onToggle: (key: string) => void;
  topEntries?: TopRecordEntry<CareerHighGame>[];
  format?: (v: number) => string;
  topNExpandedKeys?: Set<string>;
  onToggleTopN?: (key: string) => void;
}) {
  const expanded = expandedKeys.has(tieKey);
  const topNExpanded = topNExpandedKeys?.has(tieKey) ?? false;
  const topNAvailable = topEntries.length > 1 && !!onToggleTopN;
  return (
    <div className="career-high-card">
      {topNAvailable ? (
        <button
          type="button"
          className="career-high-label career-high-label-clickable"
          onClick={() => onToggleTopN(tieKey)}
        >
          {label}
          {topNExpanded ? " ▲" : " ▼"}
        </button>
      ) : (
        <div className="career-high-label">{label}</div>
      )}
      <div className="career-high-value">
        <RecordValue text={display} fraction={game && fraction ? fraction(game) : undefined} />
      </div>
      {game ? (
        <RouterLink to={`/games/${game.scheduleKey}?season=${game.season}&league=${game.league ?? gameLeague}`} className="career-high-game-link">
          {game.date}　{game.isHome ? "vs" : "@"}
          <ResponsiveTeamName teamId={game.opponentTeamId} name={game.opponentTeamName} always chip />
        </RouterLink>
      ) : (
        <div className="career-high-game-link">基準を満たす試合なし</div>
      )}
      {otherGames.length > 0 && (
        <>
          <button type="button" className="career-high-others-toggle" onClick={() => onToggle(tieKey)}>
            {expanded ? "閉じる" : `他${otherGames.length}試合`}
          </button>
          {expanded && (
            <ul className="career-high-others-list">
              {otherGames.map((g) => (
                <li key={g.scheduleKey}>
                  <RouterLink to={`/games/${g.scheduleKey}?season=${g.season}&league=${g.league ?? gameLeague}`} className="career-high-game-link">
                    {g.date}　{g.isHome ? "vs" : "@"}
                    <ResponsiveTeamName teamId={g.opponentTeamId} name={g.opponentTeamName} always chip />
                  </RouterLink>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {topNAvailable && topNExpanded && (
        <table className="career-top-n-table">
          <tbody>
            {topEntries.map((e) => (
              <tr key={`${e.rank}-${e.game.scheduleKey}`}>
                <td>{e.rank}</td>
                <td>
                  <RecordValue text={format ? format(e.value) : String(e.value)} fraction={fraction?.(e.game)} />
                </td>
                <td>
                  <RouterLink to={`/games/${e.game.scheduleKey}?season=${e.game.season}&league=${e.game.league ?? gameLeague}`} className="career-high-game-link">
                    <span className="record-date-nowrap">{e.game.date}</span>　{e.game.isHome ? "vs" : "@"}
                    <ResponsiveTeamName teamId={e.game.opponentTeamId} name={e.game.opponentTeamName} always chip />
                  </RouterLink>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
