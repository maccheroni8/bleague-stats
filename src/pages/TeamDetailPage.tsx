import { seasonBoxColumnsWithFtrPpp } from "../lib/pppColumn";
import { useTabSituationalFilter } from "../lib/tabSituationalFilter";
import { eff as effFormulaOf } from "../../shared/formulas";
import { SaveMenu } from "../components/SaveMenu";
import { AiExportButton } from "../components/AiExportButton";
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { GLOSSARY_ANCHORS } from "../lib/glossaryAnchors";
import { TeamSeasonTtsTable } from "../components/TeamSeasonTtsTable";
import { TTS_CATEGORY_LABEL, type TtsPeriodValue } from "../lib/teamTts";
import { gameWithClutchView } from "../../shared/clutchGame";
import { GlossaryNote } from "../components/GlossaryNote";
import { EMPTY_TEAM_SEASON_MISC, sumTeamSeasonMisc, type TeamSeasonMiscTotals } from "../../shared/teamSeasonMisc";
import { postseasonLabel } from "../lib/postseasonLabels";
import { useParams } from "react-router-dom";
import { leagueName, leagueNameForSeasons, ONE_DATA_SEASONS, ONE_SEASONS, compareSeasonLabel, formerSeasonSuffix, isLeagueCompareSeason, leagueSeasonList, useLeague, type League } from "../lib/league";
import { seasonRuleFor } from "../../shared/seasonRules";
import { opponentDivisionChoices } from "../lib/divisionGroups";
import { buildTeamSituationGroupDefs, opponentDivisionRows, type TeamSituationGroupDef as TeamSituationalGroupDef } from "../lib/teamSituationGroups";
import { ONE_TEAM_DETAIL_TAB_REASONS } from "../lib/leagueAvailability";
import type { Division } from "../../shared/types";
import { SeasonLink as RouterLink } from "../components/SeasonLink";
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
import { OpposedBarRow } from "../components/OpposedBar";
import { CompositionPieChart, type PieSegmentInput } from "../components/CompositionPieChart";
import { MONO_FALLBACK_COLOR } from "../lib/color";
import { usePageState, useSkipFirstEffectRun } from "../lib/pageStateCache";
import { CATEGORY_LABELS } from "../lib/categoryLabels";
import {
  fetchClubHonors,
  fetchDivisionHistory,
  fetchGame,
  fetchGameSummaries,
  fetchLeagueTeamRankings,
  fetchPlayerGameLogs,
  fetchPlayers,
  fetchPlayersMaster,
  fetchSchedule,
  fetchSeasons,
  fetchStandingsHistory,
  fetchTeamColors,
  fetchTeamGameLogs,
  fetchTeamHistory,
  fetchTeamLineups,
  fetchTeamStints,
  fetchTeams,
  fetchYahooGamePbp,
  fetchSeasonRules,
} from "../lib/data";
import { teamColorsForSeason } from "../lib/teamSeasonColors";
import { LEAGUE_COLOR, LEAGUE_TEAM_NAME } from "../lib/leagueAverage";
import { useLeagueCompareRow } from "../lib/useLeagueCompareRow";
import { useJsonData } from "../lib/useJsonData";
import { NATURALIZED_ASIA_LABEL, statJa } from "../lib/statNames";
import { isPastSeason } from "../lib/season";
import { useAchievableSupport } from "../lib/achievableSupport";
import { useRemainingGames } from "../lib/achievableGames";
import { AchievableCheckbox } from "../components/AchievableCheckbox";
import { useResultOnlyBySeason } from "../lib/resultOnlyBySeason";
import { OtherRuns, StreakPeriod, StreakRecordCard } from "../components/StreakRecordCard";
import { buildStreakTeamRow, STREAKS_CATEGORY_LABEL } from "../lib/streaksTab";
import { isOffseasonMonth, rankStreakRuns, streakRunsOfSeason, type StreakRun } from "../lib/streakRecords";
import { formatBasisSeconds, isFrequentLineup, lineupMinAvgSeconds, lineupsByCondition } from "../lib/lineupsByCondition";
import { SHORTENED_REGULAR_SEASONS, useCompletedRegularSeasons } from "../lib/regularSeasonComplete";
import { isPbpSupported, isShotChartSupported, useSeasonCoverage, useYahooPbpCoverage } from "../lib/useSeasonCoverage";
import type {
  ClubHonor,
  DivisionHistoryFile,
  GameSummary,
  GameType,
  LeagueTeamRankEntry,
  LeagueTeamRankingsFile,
  PlayerGameLog,
  PlayerMasterEntry,
  PlayerSummary,
  ShotTypeBreakdown,
  StandingsSnapshot,
  StoredGame,
  TeamGameLog,
  TeamStintsFile,
  TeamSummary,
  UpcomingGameEntry,
  YahooGamePbp,
  YahooTurnoverEvent,
} from "../../shared/types";
import { CompareSlotFilter } from "../components/CompareSlotFilter";
import { FilterBar } from "../components/FilterBar";
import {
  displayModeAxis,
  gameTypeAxis,
  periodAxis,
  perspectiveAxis,
  situationalAxes,
  simpleSelectAxis,
  type FilterAxis,
} from "../lib/filterAxes";
import { periodInRange, type PeriodRangeValue } from "../lib/periodRange";
import { gameHasOvertime } from "../lib/gamePeriods";
import { buildPeriodLeadGroups } from "../lib/periodLeadRecords";
import { isCenturyGame, leadStatusFromLog, marginAtLeast, foreignSituationalGroups, matchesBothScores, matchesTeamScore } from "../lib/situationalRecords";
import { PlayerPhoto } from "../components/PlayerPhoto";
import { TeamDetailPublicMediaScope, TeamDetailPublicLogo, TeamDetailPublicPlayerPhoto } from "../components/TeamDetailPublicMedia";
import { formatDecimal, formatPct, formatPct100, formatRecord, formatSigned, formatWinPct } from "../lib/format";
import { formatRecordShort } from "../lib/recordFormat";
import type { ResultOnlyGameEntry, ResultOnlyReason } from "../../shared/resultOnlyGames";
import { ResultOnlyNote } from "../components/ResultOnlyNote";
import { TeamRecordShort } from "../components/TeamRecordShort";
import { resultOnlyCompareNote, resultOnlyLogsForTeam, resultOnlyReasonLabel } from "../lib/resultOnlyGames";
import { MIN_LINEUP_AVG_SECONDS, MIN_LINEUP_GAME_SHARE } from "../lib/tableThresholds";
import { ESTIMATED_RATING_NOTE, lineupRatingsOf, lineupsHaveRealPossessions } from "../lib/lineupRatings";
import { LineupSearch } from "../components/LineupSearch";
import { StartingLineupsTable } from "../components/StartingLineupsTable";
import { buildStartingLineups } from "../lib/startingLineups";
import { highlightStrength } from "../components/GameLineupTable";
import { LineupAverageValue } from "../components/LineupAverageValue";
import { LINEUP_PROFILE_NOTE, lineupProfile, lineupProfileMap } from "../lib/lineupProfile";
import { TeamLineupOnCourtSummary } from "../components/TeamLineupOnCourtSummary";
import { lineupBucket, lineupForeignCount, lineupSeasonTotals, seasonOnCourtSummary, seasonOnCourtSummaryFromDetail } from "../lib/teamLineupOnCourt";
import { teamPeriodHasFoulColumns, useTeamPeriodSource, type TeamPeriodValue } from "../lib/teamPeriodTotals";
import { hasForeignColumns, sumForeignCourt, sumForeignDetail, type ForeignPeriodValue } from "../lib/teamForeignCourt";
import {
  OVERTIME_GAMES_NOTE,
  SEASON_PERIOD_OPTIONS,
  SEASON_PERIOD_OPTIONS_NO_CLUTCH,
  SHOOTING_CLUTCH_UNSUPPORTED_REASON,
  shortGamesPeriodNote, MANUAL_BOXSCORE_PERIOD_NOTE, hasManualBoxscoreSeason,
  buildTeamSplitRowsFromPeriodSource,
  hasShortGameSeason,
  seasonPeriodOption,
  useSeasonPeriodSources,
} from "../lib/seasonPeriod";
import {
  buildBackToBackStatus,
  backToBackGameLabels,
  buildGameTeamsByScheduleKey,
  buildRecordsBeforeGame,
  computeOpponentWinPctAvg,
  filterGameLogs,
  matchesDivision,
  matchesMonth,
  matchesNewYearHalf,
  resolveOwnTeam,
  isDefaultFilter,
  type BackToBackGame,
  type GameTeamInfo,
  type SituationalFilter,
  MARGIN_CONDITION_LABELS,
  matchesMargin,
  type MarginCondition,
  type BiweekPeriod,
} from "../lib/situational";
import { biweekSituationGroup, leagueBiweekPeriods } from "../lib/biweekSituation";
import { ConditionLine, ConditionTitle } from "../components/ConditionTitle";
import { ExportImageButton, type ExportChoice } from "../components/ExportImageButton";
import { ExportTarget } from "../components/ExportTarget";
import { waitForSaveRender } from "../lib/saveWait";
import { findSituationRow, playedMonths, playerSituationGroupDefs, recentPlayedKeys, situationText, situationValue } from "../lib/playerSituationGroups";
import { perspectiveFilePart, perspectiveTitleSuffix, type TitlePerspective } from "../lib/titlePerspective";
import { RuleChangeFootnote } from "../components/RuleChangeFootnote";
import { OnCourtShareNote } from "../components/OnCourtShareNote";
import { OnOffNote } from "../components/OnOffNote";
import { ONOFF_TAB_LABEL, SEASON_ONOFF_COLUMNS, onOffTotalsFromLogs, onOffUnavailableReason } from "../lib/playerOnOffColumns";
import { filterFoulColumns, foulColumnsSplit } from "../lib/ruleChange";
import { HeightWeightNote } from "../components/HeightWeightNote";
import { AGE_BASE_NOTE, ageForSeason } from "../lib/age";
import { heightText, positionText, weightText } from "../lib/profileMark";
import {
  classificationLabels,
  composeLabels,
  displayModeLabels,
  eligibilityLabels,
  buildExportFilename,
  gameTypeLabels,
  joinLabels,
  perspectiveLabels,
  periodLabels,
  situationalFilterLabels,
  LABEL_SEPARATOR,
  periodTitleHead,
} from "../lib/conditionLabels";
import { isWeekdayGame, isWeekendGame } from "../lib/japaneseHolidays";
import {
  buildOpponentRecords,
  buildOpponentSeasonWinRates,
  isOpponentStrengthUnclassified,
  matchesOpponentStrength,
  MIN_GAMES_FOR_OPPONENT_WIN_RATE,
  OPPONENT_BASIS_LABELS,
  opponentStrengthChoices,
  type OpponentRecords,
} from "../lib/opponentStrength";
import { useOpponentRecords } from "../lib/useOpponentRecords";
import { leaderStatLabel, PLAYER_STAT_DEFS } from "../lib/statDefs";
import { EXTRA_ELIGIBILITY_RULES, MIN_GAMES_PLAYED_RATIO_FOR_RANKING, filterEligiblePlayers } from "../lib/playerRankingEligibility";
import { safeDiv } from "../../shared/formulas";
import {
  CAREER_TOTAL_DEFS,
  TEAM_AGAINST_RECORD_STATS as TEAM_AGAINST_RECORD_VALUE_DEFS,
  TEAM_RECORD_STATS as TEAM_RECORD_VALUE_DEFS,
  bestTeamSeasonRecord,
  buildTeamCareerTotals,
  formatTeamStreak,
  longestWinStreak,
  teamRecordDetail,
  type TeamSeasonSpecialAggregate,
} from "../../shared/teamRecords";
import { TEAM_MARGIN_DEF, formatTeamRecordDetail, formatTeamRecordValue } from "../lib/teamGameRecords";
import {
  SEASON_BOX_TABS,
  buildTeamGameBoxTotals,
  buildTeamMultiGameBoxTotals,
  buildTeamPointsBreakdown,
  countDoubleTripleDoubles,
  filterByGameType,
  sumTeamGameLogsFor,
  type SeasonBoxTabKey,
  type SeasonBoxscoreCtx,
  type SeasonDisplayMode,
  type SeasonGameTypeFilter,
  type TeamGameBoxTotals,
  type TeamPointsBreakdown,
  type TeamPointsBreakdownResult,
} from "../lib/playerSeasonBoxscore";
import { BOXSCORE_TABS, type BoxscoreColumn, type BoxscoreTabKey, type ColumnCtx } from "../components/BoxscoreTable";
import { teamBoxscoreColumnsFor } from "../lib/teamBoxscoreColumns";
import { astToTovRatio, buildAssistPairs, formatMinutesFromSeconds } from "../lib/boxscoreAggregate";
import { formatMinutesColon } from "../lib/minutesFormat";
import type { BoxscoreCounts } from "../lib/boxscoreAggregate";
import type { AssistPair } from "../../shared/assistedScoring";
import { ShotChartPanel } from "../components/ShotChart";
import { buildShotEvents, type ShotEvent } from "../lib/shotChart";
import {
  buildShotTypeBreakdown,
  formatShotTypeAttempted,
  formatShotTypeMade,
  formatShotTypePct,
  scaleShotTypeCounts,
  shotTypeEntityColumns,
  shotTypeLabel,
  sortShotTypeKeys,
  sumShotTypeCounts,
} from "../lib/shotTypeBreakdown";
import { CompareCategoryBar } from "../components/CompareCategoryBar";
import { ComparisonTable, type ComparisonRow } from "../components/ComparisonTable";
import { useMediaQuery } from "../lib/useMediaQuery";
import { PeriodScoringCells, PeriodScoringHeaderCells, periodScoringSortValues, periodScoringNote } from "../components/TeamPeriodCells";
import {
  aggregatePeriodScoring,
  formatLinescoreCell,
  gameLinescore,
  linescoreOvertimeLabels,
  type Linescore,
  type PeriodScoringRow,
} from "../lib/teamPeriodScoring";
import { MobileCollapse } from "../components/MobileCollapse";
import { GamesPlayedRatioSlider } from "../components/GamesPlayedRatioSlider";
import { StickyHeaderScroll } from "../components/StickyHeaderScroll";
import { ResponsiveTeamName } from "../components/ResponsiveTeamName";
import { teamShortName } from "../../shared/teamNames";
import { ClubPeriodRecords, SeasonPeriodAverages } from "../components/TeamPeriodRecords";
import {
  cleanNumericString,
  formatColumnDiff,
  recordOfLogs,
  teamCompareDefs,
  type TeamCompareColumnData,
} from "../lib/compareShared";
import { CLASSIFICATION_COLORS } from "../lib/classificationFilter";
import { statDescription } from "../lib/statDescriptions";
import { StatHeaderLabel } from "../components/StatHeaderLabel";
import { TeamQuarterTab } from "../components/TeamQuarterTab";
import { TeamSeasonForeignChart, TeamSeasonScoringCharts } from "../components/TeamSeasonShareCharts";
import { OPPONENT_PARAM, TeamHeadToHead } from "../components/TeamHeadToHead";
import { TeamOpponentSplit } from "../components/TeamOpponentSplit";
import { enumParam, useUrlState } from "../lib/urlState";
import { fgaShare, foreignShareFromSeconds, teamClassificationShareFromTotals, teamScoringShareFromTotals, type ForeignShare } from "../lib/shareCharts";
import { buildScoringColumns, EMPTY_TOTALS, sumTeamGameLogs, type AllTeamsRow, type TeamTotals } from "../lib/teamStatsColumns";
import { addGameFlowLog, EMPTY_GAME_FLOW, opponentRunOf, formatGameFlow, GAME_FLOW_LABELS, gameFlowOf, gameFlowValue, sumGameFlow, withGameFlow, type GameFlowKey } from "../lib/gameFlowTotals";
import { noFlowOf, noFlowTotalsOf, SELF_COUNT_DEFS, selfCountsOf, selfPct, selfSplitOf, SELF_PCT_DEFS, withNoFlow, type SelfCounts, type SelfShotKind, type ShotMadeSource } from "../lib/selfScoring";
import { midPtsColumn, paintColumns, paintOf, summarizePaintLogs, withPaint, PAINT2_COVERAGE_KEY, PAINT2_NOTE, withoutCoverageColumn } from "../lib/teamPaint2";
import { arrangeScoringColumns, arrangeScoringInPlace, groupOfColumn, groupStartClass } from "../lib/scoringGroups";
import { ScoringGroupRow } from "../components/ScoringGroupRow";
import { FORCED_TURNOVER_COLUMNS } from "../lib/forcedTurnoverColumns";
import { categoryNeedsYahoo, type OpponentSplitCategory } from "../lib/opponentSplit";
import { useClassSplitSources } from "../lib/teamClassSplitLoad";
import { JAPANESE_DEEMED_NOTE, splitClassificationSeason } from "../lib/classificationFilter";
import { hasUnclassifiedRows, SPLIT_CLASS_LABELS } from "../lib/teamClassSplit";
import { buildSeasonClassRow, classRowLabel, seasonClassFormatters, seasonSplitClasses } from "../lib/teamSeasonClassSplit";
import { buildSeasonPeriodRow, seasonPeriodCell, seasonPeriodFormatters, unavailableSeasonPeriodLabels, useTeamPeriodSources } from "../lib/teamSeasonPeriod";
import { TeamSpecialRankScope } from "../components/TeamSpecialRankScope";
import { TeamRankScope, TeamRankText, rankTierClass, type TeamRankLookup } from "../components/TeamRankScope";
import { buildTeamPeriodRowValues, indexUnavailableKeys, withIndexUnavailableColumns } from "../lib/teamSituationalPeriod";
import {
  attemptsFirst,
  computeTopRecordEntries,
  sortTiedGames,
  TOP_RECORD_WORST_BAD_N,
  type TopRecordEntry,
} from "../lib/topRecords";
import { RecordValue } from "../components/RecordValue";
import { ResponsivePlayerName } from "../components/ResponsivePlayerName";
import { PlayerNamePool } from "../components/PlayerNamePool";
import { usePlayerLabel } from "../lib/playerLabel";
import { useTeamLabel, teamNameSortValue } from "../lib/teamLabel";
import { SortMark } from "../components/SortMark";
import { SortTh } from "../components/SortTh";
import { cellSortValue, recordSortValue, sortRowsBy, useTableSort, type SortValue } from "../lib/useTableSort";

const TEAM_SHOOTING_TAB_TOOLTIP =
  "Yahoo!スポーツplay-by-play由来のシュートタイプ別成功/試投（チーム全選手合算、2023-24シーズン以降のみ）。「キャッチアンドシュート」に相当する独立分類はデータ上存在せず、無印の「Jump Shot」に一括りになっている点に注意";

// アシストペア分析（チーム版）も同じ上位20件・展開方式を踏襲する
const MAX_ASSIST_PAIR_ROWS = 20;

const FORCED_TURNOVER_ROW_LABELS = {
  forced: "相手から奪った（自チームが強制）",
  committed: "自チームが記録（相手に強制された）",
} as const;

/**
 * 「シーズン別成績」の強制ターンオーバータブ。シーズンごとに「相手から奪った」「自チームが記録」の2行。
 * teams.json のシーズン別集計（Yahoo PBP由来）は2023-24シーズン以降のみのため、それ以前は非対応の行を出す
 * （値が出るシーズンの制約をそのまま見せる）。平均/合計トグルは効かない（種類別の合計件数のみ）
 */
/** 区間を選んだシーズン別成績の行のうち、読み込めなかったシーズンと、その区間の試合が無いシーズン */
function periodRowIssues(rows: Map<string, { status: string }> | null): { unreadable: string[]; empty: string[] } {
  const unreadable: string[] = [];
  const empty: string[] = [];
  for (const [season, r] of rows ?? []) {
    if (r.status === "unreadable") unreadable.push(season);
    else if (r.status === "empty") empty.push(season);
  }
  return { unreadable, empty };
}

/** シーズン別成績で区間を選んだときの表の下の注記 */
function SeasonPeriodNotes({
  period,
  advanced = false,
  chart = false,
  unavailable = [],
  unreadable,
  empty,
}: {
  period: PeriodRangeValue;
  advanced?: boolean;
  /** グラフ（試合数・勝敗の列が無い）のとき true */
  chart?: boolean;
  unavailable?: string[];
  unreadable: string[];
  empty: string[];
}) {
  return (
    <>
      {period === "ot" && chart && (
        <p className="page-subtitle">延長は、延長のあった試合だけの値です（すべての延長の合計）。延長のあった試合が無いシーズンは出していません。</p>
      )}
      {period === "ot" && !chart && (
        <p className="page-subtitle">
          延長は、延長のあった試合だけの値です（すべての延長の合計）。試合数は延長のあった試合数で、平均はその試合数で割っています。勝敗は試合の勝敗です。延長のあった試合が無いシーズンは「-」です。
        </p>
      )}
      {advanced && <p className="page-subtitle">区間のPOSS・PACE・ORtg・DRtg・NetRtgは、その区間の記録から推定した値です。</p>}
      {unavailable.length > 0 && (
        <p className="page-subtitle">区間を選んだときは表示できない項目があります（{unavailable.join("・")}）。その項目は「-」です。</p>
      )}
      {empty.length > 0 && period !== "ot" && <p className="page-subtitle">この区間の記録が無いシーズン: {empty.join("、")}</p>}
      {unreadable.length > 0 && <p className="page-subtitle">この区間の記録を読み込めなかったシーズン: {unreadable.join("、")}</p>}
    </>
  );
}

function TeamSeasonForcedTurnoversTable({ rows, teamId, league, rankOn, displayMode }: { rows: SeasonRecord[]; teamId: string; league: League; rankOn: boolean; displayMode: SeasonDisplayMode }) {
  // シーズンの2行は組のまま、シーズン単位で並べる（値は「相手から奪った」の行）
  const table = useTableSort({ key: "season", dir: "desc" });
  const sortedRows = sortRowsBy(rows, table.sort, {
    season: (r) => r.season,
    ...Object.fromEntries(
      FORCED_TURNOVER_COLUMNS.map((col) => [col.key, (r: SeasonRecord) => (r.team.forcedTurnovers ? cellSortValue(String(col.value(r.team.forcedTurnovers))) : null)]),
    ),
  });
  return (
    <div className="table-scroll">
      <table className="stats-table">
        <thead>
          <tr>
            <SortTh table={table} sortKey="season" className="align-left">シーズン</SortTh>
            <th className="align-left">区分</th>
            {FORCED_TURNOVER_COLUMNS.map((col) => (
              <SortTh key={col.key} table={table} sortKey={col.key} className="align-right" title={col.title}>
                {col.label}
              </SortTh>
            ))}
          </tr>
        </thead>
        <tbody>
          {sortedRows.map((r) => {
            const { forcedTurnovers: forced, turnoversCommitted: committed } = r.team;
            if (!forced || !committed) {
              return (
                <tr key={r.season}>
                  <td className="align-left">{r.season}</td>
                  <td className="align-left season-unsupported-cell" colSpan={FORCED_TURNOVER_COLUMNS.length + 1}>
                    このシーズンのデータには対応していません（2023-24シーズン以降のみ）
                  </td>
                </tr>
              );
            }
            return (
              <TeamSpecialRankScope key={r.season} season={r.season} league={league} teamId={teamId} kind="forcedTurnovers" mode={displayMode} enabled={rankOn}>
                {(rankOf) =>
                  (["forced", "committed"] as const).map((kind) => (
                    <tr key={`${r.season}-${kind}`} className={kind === "committed" ? "season-row-cont" : undefined}>
                      <td className="align-left">{r.season}</td>
                      <td className="align-left">{FORCED_TURNOVER_ROW_LABELS[kind]}</td>
                      {FORCED_TURNOVER_COLUMNS.map((col) => {
                        const rank = col.key === "gamesWithData" ? undefined : rankOf(`${kind}:${col.key}`);
                        return (
                          <td key={col.key} className={`align-right${rankTierClass(rank)}`}>
                            {col.value(kind === "forced" ? forced : committed)}
                            <TeamRankText rank={rank} />
                          </td>
                        );
                      })}
                    </tr>
                  ))
                }
              </TeamSpecialRankScope>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/**
 * 「シーズン別成績」のシューティングタブ。シーズンごとに2P/3Pの2行（シュートタイプ別のM/A/%）。
 * シュートタイプ別の集計はYahoo PBP由来で2023-24シーズン以降のみのため、それ以前は非対応の行を出す。
 * 列は全シーズンに現れたシュートタイプの和集合。平均/合計トグルはシーズンの試合数で割る/割らない
 */
function TeamSeasonShotTypeTable({ rows, displayMode, teamId, league, rankOn }: { rows: SeasonRecord[]; displayMode: SeasonDisplayMode; teamId: string; league: League; rankOn: boolean }) {
  const keys = sortShotTypeKeys([...new Set(rows.flatMap((r) => Object.keys(r.team.shotTypes ?? {})))]);
  const digits = displayMode === "total" ? 0 : 2;
  // シーズンの2P・3Pの2行は組のまま、シーズン単位で並べる（値は2P＋3P）
  const table = useTableSort({ key: "season", dir: "desc" });
  const pairCounts = (r: SeasonRecord, key: string) => {
    const b = r.team.shotTypes;
    if (!b) return null;
    const list = key === "total" ? Object.values(b) : b[key] ? [b[key]] : [];
    if (list.length === 0) return null;
    const factor = displayMode === "total" || r.team.gamesPlayed <= 0 ? 1 : 1 / r.team.gamesPlayed;
    return scaleShotTypeCounts(
      list.reduce((acc, c) => sumShotTypeCounts(acc, sumShotTypeCounts(c.twoPoint, c.threePoint)), { made: 0, attempted: 0 }),
      factor,
    );
  };
  const sortedRows = sortRowsBy(rows, table.sort, {
    season: (r) => r.season,
    ...Object.fromEntries(
      [...keys, "total"].flatMap((key) => [
        [`${key}:m`, (r: SeasonRecord) => pairCounts(r, key)?.made ?? null],
        [`${key}:a`, (r: SeasonRecord) => pairCounts(r, key)?.attempted ?? null],
        [
          `${key}:pct`,
          (r: SeasonRecord) => {
            const c = pairCounts(r, key);
            return c && c.attempted > 0 ? c.made / c.attempted : null;
          },
        ],
      ]),
    ),
  });
  return (
    <div className="table-scroll">
      <table className="stats-table">
        <thead>
          <tr>
            <SortTh table={table} sortKey="season" rowSpan={2} className="align-left">
              シーズン
            </SortTh>
            <th rowSpan={2} className="align-left">
              区分
            </th>
            {keys.map((key) => (
              <th key={key} colSpan={3} title={statDescription(shotTypeLabel(key))}>
                {shotTypeLabel(key)}
              </th>
            ))}
            <th colSpan={3}>合計</th>
          </tr>
          <tr>
            {[...keys, "total"].map((key) => (
              <Fragment key={key}>
                <SortTh table={table} sortKey={`${key}:m`} className="align-right">M</SortTh>
                <SortTh table={table} sortKey={`${key}:a`} className="align-right">A</SortTh>
                <SortTh table={table} sortKey={`${key}:pct`} className="align-right">%</SortTh>
              </Fragment>
            ))}
          </tr>
        </thead>
        <tbody>
          {sortedRows.map((r) => {
            const breakdown = r.team.shotTypes;
            if (!breakdown) {
              return (
                <tr key={r.season}>
                  <td className="align-left">{r.season}</td>
                  <td className="align-left season-unsupported-cell" colSpan={1 + (keys.length + 1) * 3}>
                    このシーズンのデータには対応していません（2023-24シーズン以降のみ）
                  </td>
                </tr>
              );
            }
            const factor = displayMode === "total" || r.team.gamesPlayed <= 0 ? 1 : 1 / r.team.gamesPlayed;
            return (
              <TeamSpecialRankScope key={r.season} season={r.season} league={league} teamId={teamId} kind="shooting" mode={displayMode} enabled={rankOn}>
                {(rankOf) =>
                  (["twoPoint", "threePoint"] as const).map((split) => {
              const total = scaleShotTypeCounts(
                Object.values(breakdown).reduce((acc, c) => sumShotTypeCounts(acc, c[split]), { made: 0, attempted: 0 }),
                factor,
              );
              return (
                <tr key={`${r.season}-${split}`} className={split === "threePoint" ? "season-row-cont" : undefined}>
                  <td className="align-left">{r.season}</td>
                  <td className="align-left">{split === "twoPoint" ? "2P" : "3P"}</td>
                  {keys.map((key) => {
                    const counts = breakdown[key];
                    if (!counts) {
                      return (
                        <Fragment key={key}>
                          <td className="align-right">-</td>
                          <td className="align-right">-</td>
                          <td className="align-right">-</td>
                        </Fragment>
                      );
                    }
                    const c = scaleShotTypeCounts(counts[split], factor);
                    return (
                      <Fragment key={key}>
                        {([["m", formatShotTypeMade(c, digits)], ["a", formatShotTypeAttempted(c, digits)], ["pct", formatShotTypePct(c)]] as const).map(([part, text]) => {
                          const rank = text === "-" ? undefined : rankOf(`${key}_${split === "twoPoint" ? "2p" : "3p"}${part}`);
                          return (
                            <td key={part} className={`align-right${rankTierClass(rank)}`}>
                              {text}
                              <TeamRankText rank={rank} />
                            </td>
                          );
                        })}
                      </Fragment>
                    );
                  })}
                  <td className="align-right">{formatShotTypeMade(total, digits)}</td>
                  <td className="align-right">{formatShotTypeAttempted(total, digits)}</td>
                  <td className="align-right">{formatShotTypePct(total)}</td>
                </tr>
              );
            })
                }
              </TeamSpecialRankScope>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// 得点構成の円グラフで使う配色（添付画像のFG試投割合の円グラフと同じ配色パターン。
// 3P=青・IP(ペイント内)=赤・OP(ペイント外)=黄、PTS構成のみFT=緑を追加）
const COMPOSITION_PIE_COLORS = {
  threeP: "#5b9bd5",
  paint: "#e06666",
  midRange: "#f6c453",
  ft: "#93c47d",
};

/**
 * FG試投割合の円グラフ用データ（自チーム/相手チーム）。3P試投・ペイント内試投・ペイント外(ミッドレンジ)試投の3分割。
 * paint2a・mid2a はプレーバイプレーの公式の区分（インサイドペイント／アウトサイドペイント）で数えた値（2026-09-26 から。
 * 全シーズン。DESIGN.md 155章）。試投数ベースのため1試合あたり平均値をラベルに表示する
 */
function buildFgaCompositionSegments(logs: TeamGameLog[], perspective: "own" | "opp"): PieSegmentInput[] {
  const games = logs.length || 1;
  const sum = (own: (g: TeamGameLog) => number, opp: (g: TeamGameLog) => number) =>
    logs.reduce((s, g) => s + (perspective === "own" ? own(g) : opp(g)), 0);
  const tpa = sum((g) => g.tpa, (g) => g.opponentTpa);
  const paintA = sum((g) => g.paint2a, (g) => g.opponentPaint2a);
  const midA = sum((g) => g.mid2a, (g) => g.opponentMid2a);
  return [
    { key: "3p", label: "3P", color: COMPOSITION_PIE_COLORS.threeP, value: tpa / games },
    { key: "ip", label: "Paint", color: COMPOSITION_PIE_COLORS.paint, value: paintA / games },
    { key: "op", label: "Mid-range", color: COMPOSITION_PIE_COLORS.midRange, value: midA / games },
  ];
}

/**
 * 得点割合の円グラフ用データ（自チーム/相手チーム）。3P点・ペイント内(IP)点・
 * ペイント外(OP・ミッドレンジ)点・FT点の4分割。既存のteam.advanced.*SharePct
 * （Phase H10、PBPタグ集計ベースの構成比・全シーズン対応）をそのまま使い、
 * 1試合あたり平均得点＝perGame.pts × シェア比率でラベル用の実数値を逆算する
 */
function buildPtsCompositionSegments(team: TeamSummary, perspective: "own" | "opp"): PieSegmentInput[] {
  const totalPerGame = perspective === "own" ? team.perGame.pts : team.opponentPerGame.pts;
  const shares =
    perspective === "own"
      ? {
          threeP: team.advanced.threePointPointsSharePct,
          paint: team.advanced.paintPointsSharePct,
          midRange: team.advanced.midRangePointsSharePct,
          ft: team.advanced.ftPointsSharePct,
        }
      : {
          threeP: team.advanced.opponentThreePointPointsSharePct,
          paint: team.advanced.opponentPaintPointsSharePct,
          midRange: team.advanced.opponentMidRangePointsSharePct,
          ft: team.advanced.opponentFtPointsSharePct,
        };
  return [
    { key: "3p", label: "3P", color: COMPOSITION_PIE_COLORS.threeP, value: (shares.threeP / 100) * totalPerGame },
    { key: "ip", label: "Paint", color: COMPOSITION_PIE_COLORS.paint, value: (shares.paint / 100) * totalPerGame },
    { key: "op", label: "Mid-range", color: COMPOSITION_PIE_COLORS.midRange, value: (shares.midRange / 100) * totalPerGame },
    { key: "ft", label: "FT", color: COMPOSITION_PIE_COLORS.ft, value: (shares.ft / 100) * totalPerGame },
  ];
}


/**
 * 登録区分別得点割合の円グラフ用データ（自チーム/相手チーム）。日本人/外国籍・帰化・アジアの
 * 2分割（src/lib/classificationFilter.ts参照）。team.advanced.japanesePointsPerGame等
 * （internationalはforeignPointsPerGame+naturalizedOrAsianPointsPerGameを合算して導出）を使う
 */
function buildClassificationPtsCompositionSegments(team: TeamSummary, perspective: "own" | "opp"): PieSegmentInput[] {
  const japanese = perspective === "own" ? team.advanced.japanesePointsPerGame : team.advanced.opponentJapanesePointsPerGame;
  const international =
    perspective === "own"
      ? team.advanced.foreignPointsPerGame + team.advanced.naturalizedOrAsianPointsPerGame
      : team.advanced.opponentForeignPointsPerGame + team.advanced.opponentNaturalizedOrAsianPointsPerGame;
  return [
    { key: "jp", label: "日本人", color: CLASSIFICATION_COLORS.japanese, value: japanese },
    { key: "international", label: "外国籍・帰化・アジア", color: CLASSIFICATION_COLORS.international, value: international },
  ];
}

/** 2026-27 以降の登録区分別得点割合（日本人／外国籍／帰化・アジア特別枠〔帰化とアジア特別枠の合計〕。レギュラーシーズンの試合ログの1試合平均） */
function buildSplitClassificationPtsSegments(logs: readonly TeamGameLog[], perspective: "own" | "opp"): PieSegmentInput[] {
  const n = logs.length || 1;
  const sum = (f: (g: TeamGameLog) => number) => logs.reduce((a, g) => a + (f(g) ?? 0), 0) / n;
  const own = perspective === "own";
  return [
    { key: "jp", label: "日本人", color: CLASSIFICATION_COLORS.japanese, value: sum((g) => (own ? g.japanesePoints : g.opponentJapanesePoints)) },
    { key: "foreign", label: "外国籍", color: CLASSIFICATION_COLORS.foreign, value: sum((g) => (own ? g.foreignPoints : g.opponentForeignPoints)) },
    {
      key: "naturalizedAsia",
      label: NATURALIZED_ASIA_LABEL,
      color: CLASSIFICATION_COLORS.naturalizedAsia,
      value: sum((g) => (own ? g.naturalizedPoints + g.asianQuotaPoints : g.opponentNaturalizedPoints + g.opponentAsianQuotaPoints)),
    },
  ];
}

/**
 * 得点構成/失点構成（Batch 4、2026-09-08）。対向バーから円グラフ形式に作り直した
 * （添付画像＝FG試投割合の円グラフと同じ形式）。FG試投構成（3P/IP/OP）・得点構成
 * （3P/IP/OP/FT）それぞれ自チーム・相手チームの円グラフを横に並べて表示する
 */
function ScoringCompositionSection({ team, gameLogs, color, season, exportRef }: { team: TeamSummary; gameLogs: TeamGameLog[]; color: string | undefined; season: string; exportRef: React.RefObject<HTMLDivElement> }) {
  // 2026-27 以降は、登録区分を日本人／外国籍／帰化・アジア特別枠の3つに分ける（試合ログの試合ごとの区分の得点。DESIGN.md 298章）
  const classSplit = splitClassificationSeason(season);
  // 自チームの円グラフはチームカラーの濃淡、opp は対戦相手全体なので無彩色の濃淡（DESIGN.md 182章）
  const ownColor = color ?? MONO_FALLBACK_COLOR;
  const regularLogs = useMemo(() => gameLogs.filter((g) => g.gameType === "regular"), [gameLogs]);
  const ownFga = useMemo(() => buildFgaCompositionSegments(regularLogs, "own"), [regularLogs]);
  const oppFga = useMemo(() => buildFgaCompositionSegments(regularLogs, "opp"), [regularLogs]);
  const ownPts = useMemo(() => buildPtsCompositionSegments(team, "own"), [team]);
  const oppPts = useMemo(() => buildPtsCompositionSegments(team, "opp"), [team]);
  const ownClassificationPts = useMemo(
    () => (classSplit ? buildSplitClassificationPtsSegments(regularLogs, "own") : buildClassificationPtsCompositionSegments(team, "own")),
    [classSplit, regularLogs, team],
  );
  const oppClassificationPts = useMemo(
    () => (classSplit ? buildSplitClassificationPtsSegments(regularLogs, "opp") : buildClassificationPtsCompositionSegments(team, "opp")),
    [classSplit, regularLogs, team],
  );

  return (
    <div className="key-stats-card">
      <ExportTarget ref={exportRef} className="export-target-pies" baseDate={{ kind: "season", season, gameType: "regular" }}>
      <div data-save-key="pie">
      <ConditionTitle title={`${season}シーズン ${team.teamName}　得点構成／失点構成`} exportScope={`${season}シーズン`} conditions={composeLabels(gameTypeLabels("regular", season))} />
      <h4 className="composition-pie-group-title">シュート試投構成</h4>
      <div className="composition-pie-row">
        <CompositionPieChart title="FG 試投割合" segments={ownFga} baseColor={ownColor} />
        <CompositionPieChart title="opp FG 試投割合" segments={oppFga} baseColor={MONO_FALLBACK_COLOR} />
      </div>
      <h4 className="composition-pie-group-title">得点構成</h4>
      <div className="composition-pie-row">
        <CompositionPieChart title="得点割合" segments={ownPts} baseColor={ownColor} />
        <CompositionPieChart title="opp 得点割合" segments={oppPts} baseColor={MONO_FALLBACK_COLOR} />
      </div>
      <h4 className="composition-pie-group-title">得点構成（登録区分）</h4>
      <p className="page-subtitle">{classSplit ? "※試合の日の登録区分（日本人は見做し日本人を含む）" : "※現在の登録情報に基づく参考値"}</p>
      <div className="composition-pie-row">
        <CompositionPieChart title="得点割合" segments={ownClassificationPts} baseColor={ownColor} />
        <CompositionPieChart title="opp 得点割合" segments={oppClassificationPts} baseColor={MONO_FALLBACK_COLOR} />
      </div>
      </div>
      </ExportTarget>
      <GlossaryNote anchor={GLOSSARY_ANCHORS.composition} label="得点構成・FG試投構成" scope="レギュラーシーズンの値です。" />
    </div>
  );
}

// 「チーム内リーダー」（Phase H3②）。ホーム画面の「シーズンスタッツリーダー」個人モードと
// 同じ構成（各項目トップ5・1位のみ写真付き）・同じ12項目をチームの選手のみに絞って表示する。
// 掲載基準はランキングページ選手版と同じ出場率85%以上＋3P%等の試投数基準
// （src/lib/playerRankingEligibility.ts、2026-09にホーム画面リーダーと合わせて適用）
const TEAM_INTERNAL_LEADER_STAT_KEYS = ["pts", "reb", "ast", "blk", "stl", "fgPct", "tpPct", "twoPct", "ftPct", "min", "efgPct", "per"];
const TEAM_LEADERS_TOP_N = 5;
// スマホ幅で既定表示するリーダー項目数（TEAM_INTERNAL_LEADER_STAT_KEYSの先頭＝PTS/REB/AST）
const TEAM_LEADERS_MOBILE_DEFAULT_COUNT = 3;

interface RadarStatDef {
  key: string;
  label: string;
  value: (t: TeamSummary) => number;
  format: (t: TeamSummary) => string;
  /** falseならDRtgのように値が小さいほど良い項目。パーセンタイル換算・順位算出の向きに使う */
  higherIsBetter: boolean;
}

// ヘッダーのレーダーチャート用の16項目（0時の位置から時計回り: 得点/リバウンド/アシスト/
// スティール/ブロック/2P%/3P%/FT%/失点/eFG%/TOV%/FTR/OR%/ORtg/DRtg/NetRtg）
const RADAR_STAT_DEFS: RadarStatDef[] = [
  { key: "pts", label: "PTS", value: (t) => t.perGame.pts, format: (t) => formatDecimal(t.perGame.pts), higherIsBetter: true },
  { key: "reb", label: "TR", value: (t) => t.perGame.reb, format: (t) => formatDecimal(t.perGame.reb), higherIsBetter: true },
  { key: "ast", label: "AST", value: (t) => t.perGame.ast, format: (t) => formatDecimal(t.perGame.ast), higherIsBetter: true },
  { key: "stl", label: "STL", value: (t) => t.perGame.stl, format: (t) => formatDecimal(t.perGame.stl), higherIsBetter: true },
  { key: "blk", label: "BLK", value: (t) => t.perGame.blk, format: (t) => formatDecimal(t.perGame.blk), higherIsBetter: true },
  { key: "pt2Pct", label: "2P%", value: (t) => t.shooting.pt2Pct, format: (t) => formatPct(t.shooting.pt2Pct), higherIsBetter: true },
  { key: "tpPct", label: "3P%", value: (t) => t.shooting.tpPct, format: (t) => formatPct(t.shooting.tpPct), higherIsBetter: true },
  { key: "ftPct", label: "FT%", value: (t) => t.shooting.ftPct, format: (t) => formatPct(t.shooting.ftPct), higherIsBetter: true },
  {
    key: "oppPts",
    label: "opp PTS",
    value: (t) => t.opponentPerGame.pts,
    format: (t) => formatDecimal(t.opponentPerGame.pts),
    higherIsBetter: false,
  },
  {
    key: "efgPct",
    label: "eFG%",
    value: (t) => t.shooting.efgPct,
    format: (t) => formatPct(t.shooting.efgPct),
    higherIsBetter: true,
  },
  {
    key: "tovPct",
    label: "TOV%",
    value: (t) => t.advanced.tovPct,
    format: (t) => formatPct100(t.advanced.tovPct),
    higherIsBetter: false,
  },
  {
    key: "ftRate",
    label: "FTR",
    value: (t) => t.shooting.ftRate,
    format: (t) => formatPct(t.shooting.ftRate),
    higherIsBetter: true,
  },
  {
    key: "orbPct",
    label: "OR%",
    value: (t) => t.advanced.orbPct,
    format: (t) => formatPct100(t.advanced.orbPct),
    higherIsBetter: true,
  },
  {
    key: "offRtg",
    label: "ORtg",
    value: (t) => t.advanced.offRtg,
    format: (t) => formatDecimal(t.advanced.offRtg),
    higherIsBetter: true,
  },
  {
    key: "defRtg",
    label: "DRtg",
    value: (t) => t.advanced.defRtg,
    format: (t) => formatDecimal(t.advanced.defRtg),
    higherIsBetter: false,
  },
  {
    key: "netRtg",
    label: "NetRtg",
    value: (t) => t.advanced.netRtg,
    format: (t) => formatSigned(t.advanced.netRtg),
    higherIsBetter: true,
  },
];

interface RadarDataPoint {
  key: string;
  label: string;
  percentile: number;
  rank: number;
  total: number;
  actualValue: string;
}

/** リーグ全チーム中でのteamの各項目の順位を0〜100のパーセンタイルに変換する（DRtg等は向きを反転） */
function buildRadarData(team: TeamSummary, allTeams: TeamSummary[]): RadarDataPoint[] {
  const total = allTeams.length;
  return RADAR_STAT_DEFS.map((def) => {
    const sorted = [...allTeams].sort((a, b) =>
      def.higherIsBetter ? def.value(b) - def.value(a) : def.value(a) - def.value(b),
    );
    const rank = sorted.findIndex((t) => t.teamId === team.teamId) + 1;
    const percentile = total > 1 ? (100 * (total - rank)) / (total - 1) : 50;
    return { key: def.key, label: def.label, percentile, rank, total, actualValue: def.format(team) };
  });
}

interface TeamHeaderStatDef {
  key: string;
  label: string;
  value: (t: TeamSummary) => number;
  format: (t: TeamSummary) => string;
  /** falseなら値が小さいほど良い項目（oppPTS等）。順位算出の向きに使う。
   * oppTOVのみ「相手に強制したターンオーバー」の意味なので例外的にtrue */
  higherIsBetter: boolean;
}

// ヘッダーのスタッツタイル（Phase H8で4段9列に並べ替え。1〜2段目が自チーム、3〜4段目が
// 相手＝opp）。シーズン合計（フィルタなし）固定で表示し、各タイルにリーグ内順位を併記する。
// スタメン/ベンチ得点比率・国籍区分別得点はBatch 1でタイルから削除し、「シーズン別成績」
// 「当該シーズン成績」「シチュエーション別成績」の列に移設した（DESIGN.md参照）
const TEAM_HEADER_STAT_ROWS: TeamHeaderStatDef[][] = [
  [
    { key: "pts", label: "PTS", value: (t) => t.perGame.pts, format: (t) => formatDecimal(t.perGame.pts), higherIsBetter: true },
    { key: "reb", label: "TR", value: (t) => t.perGame.reb, format: (t) => formatDecimal(t.perGame.reb), higherIsBetter: true },
    { key: "ast", label: "AST", value: (t) => t.perGame.ast, format: (t) => formatDecimal(t.perGame.ast), higherIsBetter: true },
    { key: "stl", label: "STL", value: (t) => t.perGame.stl, format: (t) => formatDecimal(t.perGame.stl), higherIsBetter: true },
    { key: "blk", label: "BLK", value: (t) => t.perGame.blk, format: (t) => formatDecimal(t.perGame.blk), higherIsBetter: true },
    { key: "tov", label: "TOV", value: (t) => t.perGame.tov, format: (t) => formatDecimal(t.perGame.tov), higherIsBetter: false },
    {
      key: "benchPts",
      label: "BENCH PTS",
      value: (t) => t.advanced.benchPointsPerGame,
      format: (t) => formatDecimal(t.advanced.benchPointsPerGame),
      higherIsBetter: true,
    },
    { key: "offRtg", label: "ORtg", value: (t) => t.advanced.offRtg, format: (t) => formatDecimal(t.advanced.offRtg), higherIsBetter: true },
    { key: "netRtg", label: "NetRtg", value: (t) => t.advanced.netRtg, format: (t) => formatSigned(t.advanced.netRtg), higherIsBetter: true },
  ],
  [
    { key: "fgPct", label: "FG%", value: (t) => t.shooting.fgPct, format: (t) => formatPct(t.shooting.fgPct), higherIsBetter: true },
    { key: "tpPct", label: "3P%", value: (t) => t.shooting.tpPct, format: (t) => formatPct(t.shooting.tpPct), higherIsBetter: true },
    { key: "pt2Pct", label: "2P%", value: (t) => t.shooting.pt2Pct, format: (t) => formatPct(t.shooting.pt2Pct), higherIsBetter: true },
    { key: "ftPct", label: "FT%", value: (t) => t.shooting.ftPct, format: (t) => formatPct(t.shooting.ftPct), higherIsBetter: true },
    { key: "tsPct", label: "TS%", value: (t) => t.shooting.tsPct, format: (t) => formatPct(t.shooting.tsPct), higherIsBetter: true },
    { key: "efgPct", label: "eFG%", value: (t) => t.shooting.efgPct, format: (t) => formatPct(t.shooting.efgPct), higherIsBetter: true },
    { key: "ftr", label: "FTR", value: (t) => t.shooting.ftRate, format: (t) => formatPct(t.shooting.ftRate), higherIsBetter: true },
    { key: "tovPct", label: "TOV%", value: (t) => t.advanced.tovPct, format: (t) => formatPct100(t.advanced.tovPct), higherIsBetter: false },
    { key: "orbPct", label: "OR%", value: (t) => t.advanced.orbPct, format: (t) => formatPct100(t.advanced.orbPct), higherIsBetter: true },
  ],
  [
    { key: "oppPts", label: "opp PTS", value: (t) => t.opponentPerGame.pts, format: (t) => formatDecimal(t.opponentPerGame.pts), higherIsBetter: false },
    { key: "oppReb", label: "opp TR", value: (t) => t.opponentPerGame.reb, format: (t) => formatDecimal(t.opponentPerGame.reb), higherIsBetter: false },
    { key: "oppAst", label: "opp AST", value: (t) => t.opponentPerGame.ast, format: (t) => formatDecimal(t.opponentPerGame.ast), higherIsBetter: false },
    { key: "oppStl", label: "opp STL", value: (t) => t.opponentPerGame.stl, format: (t) => formatDecimal(t.opponentPerGame.stl), higherIsBetter: false },
    { key: "oppBlk", label: "opp BLK", value: (t) => t.opponentPerGame.blk, format: (t) => formatDecimal(t.opponentPerGame.blk), higherIsBetter: false },
    { key: "oppTov", label: "opp TOV", value: (t) => t.opponentPerGame.tov, format: (t) => formatDecimal(t.opponentPerGame.tov), higherIsBetter: true },
    {
      key: "oppBenchPts",
      label: "opp BENCH PTS",
      value: (t) => t.advanced.opponentBenchPointsPerGame,
      format: (t) => formatDecimal(t.advanced.opponentBenchPointsPerGame),
      higherIsBetter: false,
    },
    { key: "defRtg", label: "DRtg", value: (t) => t.advanced.defRtg, format: (t) => formatDecimal(t.advanced.defRtg), higherIsBetter: false },
    { key: "pace", label: "PACE", value: (t) => t.advanced.pace, format: (t) => formatDecimal(t.advanced.pace), higherIsBetter: true },
  ],
  [
    { key: "oppFgPct", label: "opp FG%", value: (t) => t.opponentShooting.fgPct, format: (t) => formatPct(t.opponentShooting.fgPct), higherIsBetter: false },
    { key: "oppTpPct", label: "opp 3P%", value: (t) => t.opponentShooting.tpPct, format: (t) => formatPct(t.opponentShooting.tpPct), higherIsBetter: false },
    { key: "oppPt2Pct", label: "opp 2P%", value: (t) => t.opponentShooting.pt2Pct, format: (t) => formatPct(t.opponentShooting.pt2Pct), higherIsBetter: false },
    { key: "oppFtPct", label: "opp FT%", value: (t) => t.opponentShooting.ftPct, format: (t) => formatPct(t.opponentShooting.ftPct), higherIsBetter: false },
    { key: "oppTsPct", label: "opp TS%", value: (t) => t.opponentShooting.tsPct, format: (t) => formatPct(t.opponentShooting.tsPct), higherIsBetter: false },
    { key: "oppEfgPct", label: "opp eFG%", value: (t) => t.opponentShooting.efgPct, format: (t) => formatPct(t.opponentShooting.efgPct), higherIsBetter: false },
    {
      key: "oppFtr",
      label: "opp FTR",
      value: (t) => t.opponentShooting.ftRate,
      format: (t) => formatPct(t.opponentShooting.ftRate),
      higherIsBetter: false,
    },
    {
      key: "oppTovPct",
      label: "opp TOV%",
      value: (t) => t.advanced.opponentTovPct,
      format: (t) => formatPct100(t.advanced.opponentTovPct),
      higherIsBetter: true,
    },
    {
      key: "oppOrbPct",
      label: "opp OR%",
      value: (t) => t.advanced.opponentOrbPct,
      format: (t) => formatPct100(t.advanced.opponentOrbPct),
      higherIsBetter: false,
    },
  ],
];

interface TeamRankResult {
  rank: number;
  total: number;
}

/** リーグ全チーム中でのteamの順位を返す（1位=最良）。higherIsBetterがfalseの項目は昇順で評価する */
/** そのシーズンのリーグ内順位。同じ値は同じ順位にし、次の順位はその分飛ばす（1位・2位・2位・4位。歴代記録と同じ。DESIGN.md 143-3） */
function rankAmongTeams(team: TeamSummary, allTeams: TeamSummary[], def: TeamHeaderStatDef): TeamRankResult {
  const total = allTeams.length;
  const value = def.value(team);
  const better = allTeams.filter((t) => (def.higherIsBetter ? def.value(t) > value : def.value(t) < value)).length;
  return { rank: better + 1, total };
}

function formatTeamRank({ rank, total }: TeamRankResult): string {
  return `${rank}位/${total}チーム`;
}

const DIVISION_LABELS: Record<string, string> = {
  east: "東地区",
  west: "西地区",
  north: "北地区",
  central: "中地区",
  south: "南地区",
};

// ヘッダーの試合数/勝敗/勝率+順位の1行表示（例:「60試合45勝15敗.750 東地区1位 全体2位（参考）」）。
// 地区順位・全体順位は既存のstandings-history.json（順位表ページと同じデータ源）から引く。
// 全体順位は公式の順位ではなく、全クラブを1つの表に並べた参考の並びなので、本体と分けて返し、画面で「（参考）」を添える
function buildTeamRecordLine(
  team: TeamSummary,
  standingsHistory: StandingsSnapshot[] | null | undefined,
): { line: string; overallRank: number | null } {
  const winPct = safeDiv(team.wins, team.wins + team.losses);
  // 試合数は勝敗の試合数（勝＋敗）。スタッツの無い試合（結果だけの試合）を含むシーズンは、スタッツの試合数を添える（DESIGN.md 228章）
  let line = `${team.wins + team.losses}試合${team.wins}勝${team.losses}敗${formatWinPct(winPct)}`;
  if (team.resultOnlyGames) line += `（スタッツは${team.gamesPlayed}試合）`;

  const latest = standingsHistory && standingsHistory.length > 0 ? standingsHistory[standingsHistory.length - 1] : undefined;
  const entry = latest?.teams.find((t) => t.teamId === team.teamId);
  if (entry) {
    if (entry.division && entry.divisionRank) {
      const divisionLabel = DIVISION_LABELS[entry.division] ?? entry.division;
      line += ` ${divisionLabel}${entry.divisionRank}位`;
    }
    return { line, overallRank: entry.rank };
  }
  return { line, overallRank: null };
}

// 「チームスタッツ」タブの自チーム／opp／+/-トグル（ヘッダーの自チーム行/opp行の対比構造
// ＝TEAM_HEADER_STAT_ROWSと同じ考え方）。「日程結果」「比較」タブとも共有する汎用の型・ラベル
type TeamPerspective = "own" | "opp" | "diff";


const HONOR_CATEGORY_LABELS: Record<ClubHonor["category"], string> = {
  overall: "年間優勝",
  emperors_cup: "天皇杯",
  division: "地区優勝",
  international: "国際大会",
};
const HONOR_CATEGORY_ORDER: ClubHonor["category"][] = ["overall", "emperors_cup", "division", "international"];

// Phase H4（2026-08-29）: 「スタッツ」タブを「チームスタッツ」に改名し、概要と選手スタッツの間に
// 移動した。オブジェクトのキー順序がそのままタブバーの表示順になる（DetailTabの並びに準拠）
type DetailTab = "overview" | "teamStats" | "quarterSplit" | "playerStats" | "lineups" | "schedule" | "opponentSplit" | "headToHead" | "career" | "clubRecord" | "compare";

const TAB_LABELS: Record<DetailTab, string> = {
  overview: "概要",
  teamStats: "チームスタッツ",
  quarterSplit: "Q別",
  playerStats: "選手スタッツ",
  lineups: "ラインナップ",
  schedule: "日程結果",
  opponentSplit: "対戦相手別",
  headToHead: "対戦成績",
  career: "通算成績",
  clubRecord: "クラブレコード",
  compare: "比較",
};

/** チーム詳細の Streaks（レギュラーシーズンの連勝・連敗だけ）で効かない選択欄の理由 */
const STREAKS_FILTER_DISABLED_REASON = "このタブはレギュラーシーズンの連勝・連敗だけのため、視点・平均/合計は連動しません。";

/** タイトルに出すカテゴリ名（BOXSCORE_TABS＋シューティング・強制ターンオーバー） */
function teamBoxCategoryLabel(key: string): string {
  if (key === "shooting") return CATEGORY_LABELS.shooting;
  if (key === "forcedTurnovers") return CATEGORY_LABELS.forcedTurnovers;
  if (key === "foreignPlayers") return CATEGORY_LABELS.foreignPlayers;
  if (key === "scoringComposition") return CATEGORY_LABELS.scoringComposition;
  if (key === "periods") return CATEGORY_LABELS.periods;
  if (key === "timeToShot") return TTS_CATEGORY_LABEL;
  if (key === "streaks") return STREAKS_CATEGORY_LABEL;
  if (key === "onoff") return ONOFF_TAB_LABEL;
  return BOXSCORE_TABS.find((t) => t.key === key)?.label ?? key;
}

interface SeasonRecord {
  season: string;
  teamName: string;
  team: TeamSummary;
}


interface TeamSeasonBoxColumn {
  key: string;
  label: string;
  format: (r: SeasonRecord, misc: TeamSeasonMiscTotals, mode: SeasonDisplayMode, perspective: TeamPerspective) => string;
}

// カウント系の値（1シーズン合計値total・1試合平均perGameのペア）を、平均/合計トグルの
// 選択に応じてformatDecimalで整形する。合計モードは他の箇所（シューティング等）の既存の
// 「合計モードは整数表示」という慣例に揃え、桁数を0にする
function formatTeamSeasonCount(total: number, gamesPlayed: number, mode: SeasonDisplayMode): string {
  return mode === "total" ? formatDecimal(total, 0) : formatDecimal(safeDiv(total, gamesPlayed));
}

// 自チーム/opp/+/-トグル（Phase H8-2）。own/oppの値ペアを受け取り、選択中のperspectiveに
// 応じた値を返す（own-opp=+/-）。「チームスタッツ」「日程結果」タブのTeamPerspective/
// perspectiveValue（own/opp/diff）と同じ考え方
function teamSeasonPerspectiveValue(own: number, opp: number, perspective: TeamPerspective): number {
  return perspective === "own" ? own : perspective === "opp" ? opp : own - opp;
}

// カウント系own/opp/+/-（平均/合計トグルにも従う）
function formatTeamSeasonCountPerspective(
  ownTotal: number,
  oppTotal: number,
  gamesPlayed: number,
  mode: SeasonDisplayMode,
  perspective: TeamPerspective,
  opts: { digits?: number; signed?: boolean } = {},
): string {
  const { digits = 2, signed = false } = opts;
  const ownScaled = mode === "total" ? ownTotal : safeDiv(ownTotal, gamesPlayed);
  const oppScaled = mode === "total" ? oppTotal : safeDiv(oppTotal, gamesPlayed);
  const v = teamSeasonPerspectiveValue(ownScaled, oppScaled, perspective);
  const d = mode === "total" ? 0 : digits;
  return signed || perspective === "diff" ? formatSigned(v, d) : formatDecimal(v, d);
}

// 比率系own/opp/+/-（mode非依存）
function formatTeamSeasonRatioPerspective(
  ownVal: number,
  oppVal: number,
  perspective: TeamPerspective,
  format: (v: number) => string,
  diffFormat: (v: number) => string,
): string {
  const v = teamSeasonPerspectiveValue(ownVal, oppVal, perspective);
  return perspective === "diff" ? diffFormat(v) : format(v);
}

function formatTeamSeasonPct(ownVal: number, oppVal: number, perspective: TeamPerspective): string {
  return formatTeamSeasonRatioPerspective(ownVal, oppVal, perspective, (v) => formatPct(v), (v) => `${formatSigned(v * 100, 2)}%`);
}

function formatTeamSeasonPct100(ownVal: number, oppVal: number, perspective: TeamPerspective): string {
  return formatTeamSeasonRatioPerspective(ownVal, oppVal, perspective, (v) => formatPct100(v), (v) => `${formatSigned(v, 2)}%`);
}

function formatTeamSeasonDecimal(ownVal: number, oppVal: number, perspective: TeamPerspective, digits = 2): string {
  return formatTeamSeasonRatioPerspective(ownVal, oppVal, perspective, (v) => formatDecimal(v, digits), (v) => formatSigned(v, digits));
}

function formatTeamSeasonSigned(ownVal: number, oppVal: number, perspective: TeamPerspective, digits = 2): string {
  return formatTeamSeasonRatioPerspective(ownVal, oppVal, perspective, (v) => formatSigned(v, digits), (v) => formatSigned(v, digits));
}

// 「シーズン別成績」の4カテゴリタブ（Phase H3①）。既存のSEASON_BOX_COLUMNS（選手向け、
// PlayerGameLog由来）とは別に、チーム向けの列定義をここで新設する。トラディショナル/
// アドバンスドはTeamSummary（seasonHistory、既に取得済みのシーズン集計）だけで完結する
// （新規バックエンド集計は不要）。MiscはTeamGameLog（careerData）側のPITP/FBPS/2ND PTS/
// PTSOFFTO/DUNKに加え、2026-08-29にTF/UFOUL/DQFOUL/AND1・被アシスト内訳（AST2PM/AST3PM/
// ASTFTM/AST%）もTeamGameLogへ追加集計した（DESIGN.md参照。以前は「試合単位のPlayByPlaysから
// のみ算出できチーム単位のシーズン集計としては永続化していない」という制約があったが解消済み）。
// LIVETOV/DEADTOVのみ、Yahoo!スポーツPBP由来でチーム単位の永続化対象に含めていないため
// 引き続き列を設けていない。スコアリングタブは%-share（個人の数値／チームの数値）という概念が
// チーム自身の行には適用できないため、「得点の内訳構成比」（PITP/FBPS/2ND PTS/PTSOFFTOが
// チーム総得点に占める割合）に加え、2026-08-29に「シュート選択構成比」（%3PM/%3PA/%PAINT2M/
// %PAINT2A/%MID2M/%MID2A、いずれもチーム自身の全FGAに占める割合）を追加した。
// %PAINT2M/%PAINT2A/%MID2M/%MID2Aは、2026-09-26 からプレーバイプレーの公式の区分で数えるため全シーズンで出る
// （それまではショットチャート座標由来で2022-23シーズン以降限定だった。DESIGN.md 155章）。
// 平均/合計トグル: カウント系の列（MIN〜+/-）は選択に応じて値を切り替え、%系・比率系
// （FG%等、AST/TOV、POSS以外のアドバンスド指標、スコアリングタブ全項目）は総量に対する比率・
// 100ポゼッションあたり等の正規化済み指標のため両モードで同じ値のまま変化しない。
// 自チーム/opp/+/-トグル（Phase H8-2）: G・MIN・POSS・PACEは両チーム共通の値（試合数・
// 試合時間・ポゼッション・ペースはどちらのチーム視点でも同一）のためトグルの影響を受けない。
// EFFはBリーグ公式式にテクニカルファウルの重み付け（TF項）が必要だが、相手チームの
// テクニカルファウル数はTeamGameLogに永続化していないため正確な相手視点の値を算出できない。
// 近似式を黙って採用しないという方針（CLAUDE.md）に従い、EFFのみ自チームの値のまま固定する
const TEAM_SEASON_TRADITIONAL_COLUMNS: TeamSeasonBoxColumn[] = [
  { key: "g", label: "G", format: (r) => String(r.team.gamesPlayed) },
  {
    key: "min",
    label: "MIN",
    format: (r, _m, mode) =>
      formatMinutesFromSeconds(Math.round((mode === "total" ? r.team.totals.min : r.team.perGame.min) * 60)),
  },
  {
    key: "pts",
    label: "PTS",
    format: (r, m, mode, p) => formatTeamSeasonCountPerspective(r.team.totals.pts, m.oppPts, r.team.gamesPlayed, mode, p),
  },
  {
    key: "fgm",
    label: "FGM",
    format: (r, m, mode, p) => formatTeamSeasonCountPerspective(r.team.totals.fgm, m.oppFgm, r.team.gamesPlayed, mode, p),
  },
  {
    key: "fga",
    label: "FGA",
    format: (r, m, mode, p) => formatTeamSeasonCountPerspective(r.team.totals.fga, m.oppFga, r.team.gamesPlayed, mode, p),
  },
  {
    key: "fgpct",
    label: "FG%",
    format: (r, _m, _mode, p) => formatTeamSeasonPct(r.team.shooting.fgPct, r.team.opponentShooting.fgPct, p),
  },
  {
    key: "2pm",
    label: "2PM",
    format: (r, m, mode, p) =>
      formatTeamSeasonCountPerspective(r.team.totals.fgm - r.team.totals.tpm, m.oppFgm - m.oppTpm, r.team.gamesPlayed, mode, p),
  },
  {
    key: "2pa",
    label: "2PA",
    format: (r, m, mode, p) =>
      formatTeamSeasonCountPerspective(r.team.totals.fga - r.team.totals.tpa, m.oppFga - m.oppTpa, r.team.gamesPlayed, mode, p),
  },
  {
    key: "2ppct",
    label: "2P%",
    format: (r, _m, _mode, p) => formatTeamSeasonPct(r.team.shooting.pt2Pct, r.team.opponentShooting.pt2Pct, p),
  },
  {
    key: "3pm",
    label: "3PM",
    format: (r, m, mode, p) => formatTeamSeasonCountPerspective(r.team.totals.tpm, m.oppTpm, r.team.gamesPlayed, mode, p),
  },
  {
    key: "3pa",
    label: "3PA",
    format: (r, m, mode, p) => formatTeamSeasonCountPerspective(r.team.totals.tpa, m.oppTpa, r.team.gamesPlayed, mode, p),
  },
  {
    key: "3ppct",
    label: "3P%",
    format: (r, _m, _mode, p) => formatTeamSeasonPct(r.team.shooting.tpPct, r.team.opponentShooting.tpPct, p),
  },
  {
    key: "ftm",
    label: "FTM",
    format: (r, m, mode, p) => formatTeamSeasonCountPerspective(r.team.totals.ftm, m.oppFtm, r.team.gamesPlayed, mode, p),
  },
  {
    key: "fta",
    label: "FTA",
    format: (r, m, mode, p) => formatTeamSeasonCountPerspective(r.team.totals.fta, m.oppFta, r.team.gamesPlayed, mode, p),
  },
  {
    key: "ftpct",
    label: "FT%",
    format: (r, _m, _mode, p) => formatTeamSeasonPct(r.team.shooting.ftPct, r.team.opponentShooting.ftPct, p),
  },
  {
    key: "or",
    label: "OR",
    format: (r, m, mode, p) => formatTeamSeasonCountPerspective(r.team.totals.oreb, m.oppOreb, r.team.gamesPlayed, mode, p),
  },
  {
    key: "dr",
    label: "DR",
    format: (r, m, mode, p) => formatTeamSeasonCountPerspective(r.team.totals.dreb, m.oppDreb, r.team.gamesPlayed, mode, p),
  },
  {
    key: "tr",
    label: "TR",
    format: (r, m, mode, p) =>
      formatTeamSeasonCountPerspective(r.team.totals.reb, m.oppOreb + m.oppDreb, r.team.gamesPlayed, mode, p),
  },
  {
    key: "ast",
    label: "AST",
    format: (r, m, mode, p) => formatTeamSeasonCountPerspective(r.team.totals.ast, m.oppAst, r.team.gamesPlayed, mode, p),
  },
  {
    key: "tov",
    label: "TOV",
    format: (r, m, mode, p) => formatTeamSeasonCountPerspective(r.team.totals.tov, m.oppTov, r.team.gamesPlayed, mode, p),
  },
  {
    key: "asttov",
    label: "AST/TOV",
    format: (r, m, _mode, p) =>
      formatTeamSeasonDecimal(
        astToTovRatio(r.team.totals.ast, r.team.totals.tov),
        astToTovRatio(m.oppAst, m.oppTov),
        p,
      ),
  },
  {
    key: "stl",
    label: "STL",
    format: (r, m, mode, p) => formatTeamSeasonCountPerspective(r.team.totals.stl, m.oppStl, r.team.gamesPlayed, mode, p),
  },
  {
    key: "blk",
    label: "BLK",
    format: (r, m, mode, p) => formatTeamSeasonCountPerspective(r.team.totals.blk, m.oppBlk, r.team.gamesPlayed, mode, p),
  },
  {
    key: "stocks",
    label: "STOCKS",
    format: (r, m, mode, p) =>
      formatTeamSeasonCountPerspective(r.team.totals.stl + r.team.totals.blk, m.oppStl + m.oppBlk, r.team.gamesPlayed, mode, p),
  },
  {
    key: "bsr",
    label: "BSR",
    // opp視点のBSR（相手チームの被ブロック数）＝自チームのブロック数（totals.blk）。
    // TeamGameLogに「相手の被ブロック数」という専用フィールドは無いが、自チームが
    // ブロックした本数＝相手からすれば被ブロックされた本数という表裏の関係で導出できる
    format: (r, _m, mode, p) => formatTeamSeasonCountPerspective(r.team.totals.blockedAgainst, r.team.totals.blk, r.team.gamesPlayed, mode, p),
  },
  {
    key: "f",
    label: "F",
    format: (r, m, mode, p) => formatTeamSeasonCountPerspective(r.team.totals.pf, m.oppPf, r.team.gamesPlayed, mode, p),
  },
  {
    key: "fd",
    label: "FD",
    format: (r, m, mode, p) =>
      formatTeamSeasonCountPerspective(r.team.totals.foulsDrawn, m.oppFoulsDrawn, r.team.gamesPlayed, mode, p),
  },
  {
    key: "eff",
    label: "EFF",
    // opp＝相手のEFF（同じ式に相手の値を入れる。BSR・TFは相手側の値）、+/-＝自チーム−相手。順位は視点どおりの値で付くので、値もそろえる
    format: (r, m, mode, p) =>
      formatTeamSeasonCountPerspective(
        r.team.advanced.eff * r.team.gamesPlayed,
        effFormulaOf(
          Number(r.season.split("-")[0]),
          {
            pts: m.oppPts,
            ast: m.oppAst,
            blk: m.oppBlk,
            stl: m.oppStl,
            reb: m.oppOreb + m.oppDreb,
            tov: m.oppTov,
            pf: m.oppPf,
            fgm: m.oppFgm,
            fga: m.oppFga,
            ftm: m.oppFtm,
            fta: m.oppFta,
            foulsDrawn: m.oppFoulsDrawn,
            blockedAgainst: r.team.totals.blk,
            technicalFouls: m.oppTechnicalFouls,
          },
          1,
        ),
        r.team.gamesPlayed,
        mode,
        p,
      ),
  },
  {
    key: "plusminus",
    label: "+/-",
    format: (r, _m, mode, p) => {
      const ownTotal = r.team.netPerGame.pts * r.team.gamesPlayed;
      return formatTeamSeasonCountPerspective(ownTotal, -ownTotal, r.team.gamesPlayed, mode, p, { signed: true });
    },
  },
];

/**
 * シチュエーション別成績の +/- は、平均のときは小数第2位（サイトのほかの平均と同じ書き方。DESIGN.md 480章）。合計は整数のまま。
 * 試合詳細のボックススコアの +/- の列（整数）は変えない
 */
function withAveragedPlusMinus(cols: BoxscoreColumn[], averaged: boolean): BoxscoreColumn[] {
  if (!averaged) return cols;
  return cols.map((c) => (c.key === "plusminus" ? { ...c, format: (x: BoxscoreCounts) => (x.hasPlusMinus ? formatSigned(x.plusMinus, 2) : "-") } : c));
}

/**
 * チームの +/- は得失点差（シーズン別成績の +/- と同じ定義）。試合ログの合計には +/- の値が無い（区間の索引から出すときだけある）ので、
 * 無いときは PTS − 相手の PTS で埋める（DESIGN.md 480章）
 */
function withTeamPlusMinus(c: BoxscoreCounts, opp: BoxscoreCounts): BoxscoreCounts {
  return c.hasPlusMinus ? c : { ...c, plusMinus: c.pts - opp.pts, hasPlusMinus: true };
}

/** 視点が +/- のときの差。平均の +/- だけ小数第2位にする（ほかは比較の表と同じ formatColumnDiff） */
function formatSituationalDiff(col: BoxscoreColumn, own: BoxscoreCounts, ownCtx: ColumnCtx, opp: BoxscoreCounts, oppCtx: ColumnCtx, averaged: boolean): string {
  if (averaged && col.key === "plusminus" && col.value) {
    const a = col.value(own, ownCtx);
    const b = col.value(opp, oppCtx);
    return a === undefined || b === undefined ? "-" : formatSigned(a - b, 2);
  }
  return formatColumnDiff(col, own, ownCtx, opp, oppCtx);
}

const TEAM_SEASON_ADVANCED_COLUMNS: TeamSeasonBoxColumn[] = [
  { key: "g", label: "G", format: (r) => String(r.team.gamesPlayed) },
  {
    key: "tovpct",
    label: "TOV%",
    format: (r, _m, _mode, p) => formatTeamSeasonPct100(r.team.advanced.tovPct, r.team.advanced.opponentTovPct, p),
  },
  {
    key: "ftr",
    label: "FTR",
    format: (r, _m, _mode, p) => formatTeamSeasonPct(r.team.shooting.ftRate, r.team.opponentShooting.ftRate, p),
  },
  {
    key: "orbpct",
    label: "OR%",
    format: (r, _m, _mode, p) => formatTeamSeasonPct100(r.team.advanced.orbPct, r.team.advanced.opponentOrbPct, p),
  },
  {
    key: "efg",
    label: "eFG%",
    format: (r, _m, _mode, p) => formatTeamSeasonPct(r.team.shooting.efgPct, r.team.opponentShooting.efgPct, p),
  },
  {
    key: "ts",
    label: "TS%",
    format: (r, _m, _mode, p) => formatTeamSeasonPct(r.team.shooting.tsPct, r.team.opponentShooting.tsPct, p),
  },
  {
    key: "pps",
    label: "PPS",
    format: (r, m, _mode, p) =>
      formatTeamSeasonDecimal(safeDiv(r.team.totals.pts, r.team.totals.fga), safeDiv(m.oppPts, m.oppFga), p, 2),
  },
  {
    key: "poss",
    label: "POSS",
    format: (r, _m, mode) =>
      mode === "total"
        ? formatDecimal(r.team.advanced.poss, 0)
        : formatDecimal(safeDiv(r.team.advanced.poss, r.team.gamesPlayed)),
  },
  { key: "pace", label: "PACE", format: (r) => formatDecimal(r.team.advanced.pace) },
  {
    key: "ortg",
    label: "ORtg",
    // opp視点のORtg＝自チームのDRtg（同じPOSSを分母にした「相手の得点効率」という意味で、
    // 「チームスタッツ」「日程結果」タブのopp視点ORtg/DRtg入れ替えと同じ考え方）
    format: (r, _m, _mode, p) => formatTeamSeasonDecimal(r.team.advanced.offRtg, r.team.advanced.defRtg, p),
  },
  {
    key: "drtg",
    label: "DRtg",
    format: (r, _m, _mode, p) => formatTeamSeasonDecimal(r.team.advanced.defRtg, r.team.advanced.offRtg, p),
  },
  {
    key: "netrtg",
    label: "NetRtg",
    format: (r, _m, _mode, p) => formatTeamSeasonSigned(r.team.advanced.netRtg, -r.team.advanced.netRtg, p),
  },
];

// ファウルの列は、UFOUL・TF（新旧の合計）と新しい区分の4列（TF1・TF2・FLAG・DISR）の両方を持つ。表に出すときに foulKeyVisible で選ぶ
/** 全チームスタッツの内訳の列（記録のある試合数・PAINT2・MID2）を、シーズン別成績の列にする */
const teamSeasonPaintColumns = (keep: (key: string) => boolean): TeamSeasonBoxColumn[] =>
  paintColumns("perGame", "own")
    .filter((col) => keep(col.key))
    .map((col) => ({
      key: col.key,
      label: col.label,
      format: (_r, m, mode, p) => paintColumns(mode, p).find((c) => c.key === col.key)!.format!({ totals: m } as unknown as AllTeamsRow),
    }));

const ALL_TEAM_SEASON_MISC_COLUMNS: TeamSeasonBoxColumn[] = [
  // 「記録のある試合数」は画面では隠し、md の書き出しにだけ出る（PAINT2・MID2 の列は Scoring。539章）
  ...teamSeasonPaintColumns((k) => k === PAINT2_COVERAGE_KEY),
  { key: "g", label: "G", format: (r) => String(r.team.gamesPlayed) },
  {
    key: "pitp",
    label: "PITP",
    format: (r, m, mode, p) => formatTeamSeasonCountPerspective(m.pt2in, m.oppPt2in, r.team.gamesPlayed, mode, p),
  },
  // ミッドレンジの得点（MID2M×2）。MID2M と同じ内訳の対象の試合で数える（DESIGN.md 467章）
  {
    key: "midpts",
    label: "MID PTS",
    format: (_r, m, mode, p) => midPtsColumn(mode, p).format!({ totals: m } as unknown as AllTeamsRow),
  },
  {
    key: "fbps",
    label: "FBPS",
    format: (r, m, mode, p) => formatTeamSeasonCountPerspective(m.fb, m.oppFb, r.team.gamesPlayed, mode, p),
  },
  {
    key: "2ndpts",
    label: "2ND PTS",
    format: (r, m, mode, p) => formatTeamSeasonCountPerspective(m.pt2nd, m.oppPt2nd, r.team.gamesPlayed, mode, p),
  },
  {
    key: "ptsofftov",
    label: "PTSOFFTO",
    format: (r, m, mode, p) => formatTeamSeasonCountPerspective(m.pft, m.oppPft, r.team.gamesPlayed, mode, p),
  },
  {
    key: "dunk",
    label: "DUNK",
    format: (r, m, mode, p) => formatTeamSeasonCountPerspective(m.dunks, m.oppDunks, r.team.gamesPlayed, mode, p),
  },
  // 最大リード・最大ランの1試合平均とシーズン最大（試合ログの値。全チームスタッツの Misc と同じ。DESIGN.md 362章）
  ...(Object.keys(GAME_FLOW_LABELS) as GameFlowKey[]).map(
    (key): TeamSeasonBoxColumn => ({
      key,
      label: GAME_FLOW_LABELS[key],
      format: (_r, m, _mode, p) => formatGameFlow(gameFlowValue(gameFlowOf(m), key, p), key, p),
    }),
  ),
  // ベンチ/スタメン得点・国籍区分別得点（Batch 1でヘッダータイルから移設）。r.team.advancedに
  // 既にシーズン平均値が集計済みのため、+/-列と同じ「perGame×gamesPlayedで合計値を復元する」
  // 方式でmode（平均/合計）・perspective（own/opp/diff）に対応する
  {
    key: "benchPts",
    label: "BENCH PTS",
    format: (r, _m, mode, p) =>
      formatTeamSeasonCountPerspective(
        r.team.advanced.benchPointsPerGame * r.team.gamesPlayed,
        r.team.advanced.opponentBenchPointsPerGame * r.team.gamesPlayed,
        r.team.gamesPlayed,
        mode,
        p,
      ),
  },
  {
    key: "starterPts",
    label: "STARTER PTS",
    format: (r, _m, mode, p) =>
      formatTeamSeasonCountPerspective(
        r.team.advanced.starterPointsPerGame * r.team.gamesPlayed,
        r.team.advanced.opponentStarterPointsPerGame * r.team.gamesPlayed,
        r.team.gamesPlayed,
        mode,
        p,
      ),
  },
  {
    key: "japanesePts",
    label: "日本人 PTS",
    format: (r, _m, mode, p) =>
      formatTeamSeasonCountPerspective(
        r.team.advanced.japanesePointsPerGame * r.team.gamesPlayed,
        r.team.advanced.opponentJapanesePointsPerGame * r.team.gamesPlayed,
        r.team.gamesPlayed,
        mode,
        p,
      ),
  },
  {
    key: "internationalPts",
    label: "外国籍・帰化・アジア PTS",
    format: (r, _m, mode, p) =>
      formatTeamSeasonCountPerspective(
        r.team.advanced.internationalPointsPerGame * r.team.gamesPlayed,
        r.team.advanced.opponentInternationalPointsPerGame * r.team.gamesPlayed,
        r.team.gamesPlayed,
        mode,
        p,
      ),
  },
  {
    key: "tf1",
    label: "TF1",
    format: (r, m, mode, p) =>
      formatTeamSeasonCountPerspective(m.technicalFoulsCat1 ?? 0, m.opponentTechnicalFoulsCat1 ?? 0, r.team.gamesPlayed, mode, p),
  },
  {
    key: "tf2",
    label: "TF2",
    format: (r, m, mode, p) =>
      formatTeamSeasonCountPerspective(m.technicalFoulsCat2 ?? 0, m.opponentTechnicalFoulsCat2 ?? 0, r.team.gamesPlayed, mode, p),
  },
  {
    key: "flag",
    label: "FLAG",
    format: (r, m, mode, p) =>
      formatTeamSeasonCountPerspective(m.flagrantFouls ?? 0, m.opponentFlagrantFouls ?? 0, r.team.gamesPlayed, mode, p),
  },
  {
    key: "disr",
    label: "DISR",
    format: (r, m, mode, p) =>
      formatTeamSeasonCountPerspective(m.disruptiveFouls ?? 0, m.opponentDisruptiveFouls ?? 0, r.team.gamesPlayed, mode, p),
  },
  {
    key: "tf",
    label: "TF",
    format: (r, m, mode, p) => formatTeamSeasonCountPerspective(m.technicalFouls, m.oppTechnicalFouls, r.team.gamesPlayed, mode, p),
  },
  {
    key: "ufoul",
    label: "UFOUL",
    format: (r, m, mode, p) =>
      formatTeamSeasonCountPerspective(m.unsportsmanlikeFouls, m.oppUnsportsmanlikeFouls, r.team.gamesPlayed, mode, p),
  },
  {
    key: "dqfoul",
    label: "DQFOUL",
    format: (r, m, mode, p) =>
      formatTeamSeasonCountPerspective(m.disqualifyingFouls, m.oppDisqualifyingFouls, r.team.gamesPlayed, mode, p),
  },
  {
    key: "and1",
    label: "AND1",
    format: (r, m, mode, p) => formatTeamSeasonCountPerspective(m.basketCounts, m.oppBasketCounts, r.team.gamesPlayed, mode, p),
  },
  {
    key: "astpct",
    label: "AST%",
    format: (r, m, _mode, p) =>
      formatTeamSeasonPct100(safeDiv(100 * r.team.totals.ast, r.team.totals.fgm), safeDiv(100 * m.oppAst, m.oppFgm), p),
  },
];

/** シーズン別成績の Self 系の材料（成功数とアシスト付きの数）。試合の流れの記録が無い試合の分は除く */
function seasonShotSource(r: SeasonRecord, m: TeamSeasonMiscTotals, opp: boolean): ShotMadeSource {
  const nf = noFlowOf(m);
  const t = r.team.totals;
  return opp
    ? { made2: m.oppFgm - m.oppTpm - nf.opp2m, made3: m.oppTpm - nf.opp3m, madeFt: m.oppFtm - nf.oppFtm, ast2: m.oppAssisted2m, ast3: m.oppAssisted3m, astFt: m.oppAssistedFtm }
    : { made2: t.fgm - t.tpm - nf.own2m, made3: t.tpm - nf.own3m, madeFt: t.ftm - nf.ownFtm, ast2: m.assisted2m, ast3: m.assisted3m, astFt: m.assistedFtm };
}

function seasonSelfPctText(r: SeasonRecord, m: TeamSeasonMiscTotals, kind: SelfShotKind, side: "ast" | "self", p: TeamPerspective): string {
  const pick = (opp: boolean) => {
    const sp = selfSplitOf(seasonShotSource(r, m, opp), kind);
    return selfPct(side === "ast" ? sp.ast : sp.self, sp.total);
  };
  return formatTeamSeasonPct100(pick(false), pick(true), p);
}

/** 全チームスタッツの Scoring の列の式で、シーズン別成績の1つの列の表示を出す（自チームの得点・FGM・3PM・FTM はシーズンの合計から、相手・内訳は misc から） */
function seasonScoringColumnText(key: string, r: SeasonRecord, m: TeamSeasonMiscTotals, p: TeamPerspective): string {
  const own = r.team.totals;
  const totals = { ...m, pts: own.pts, fgm: own.fgm, tpm: own.tpm, ftm: own.ftm } as unknown as TeamTotals;
  const paint = paintOf(m);
  if (paint) withPaint(totals, paint);
  const col = buildScoringColumns("perGame", p, true, true).find((c) => c.key === key)!;
  return col.format!({ totals } as unknown as AllTeamsRow);
}

const TEAM_SEASON_SCORING_COLUMNS: TeamSeasonBoxColumn[] = arrangeScoringInPlace<TeamSeasonBoxColumn>([
  { key: "g", label: "G", format: (r) => String(r.team.gamesPlayed) },
  ...teamSeasonPaintColumns((k) => k !== PAINT2_COVERAGE_KEY),
  // 得点の割合（ペイント内＋ミッドレンジ＋3P＋FT＝100%。分母・分子とも、内訳の記録がそろった試合だけ。全チームスタッツと同じ列の式。DESIGN.md 468章）
  ...(
    [
      ["pitppct", "%PTSPITP"],
      ["midptspct", "%PTSMID"],
      ["pct3p", "%PTS3P"],
      ["pctft", "%PTSFT"],
      ["pct2p", "%PTS2P"],
      ["fbppct", "%PTSFBP"],
      ["2ndptspct", "%PTS2ND"],
      ["ptsofftovpct", "%PTSOFFTO"],
    ] as const
  ).map(
    ([key, label]): TeamSeasonBoxColumn => ({
      key,
      label,
      format: (r, m, _mode, p) => seasonScoringColumnText(key, r, m, p),
    }),
  ),
  // アシストからの得点（得点の内訳のまとまりとしてMiscから移設。DESIGN.md 140章）
  {
    key: "ast2m",
    label: "AST2PM",
    format: (r, m, mode, p) => formatTeamSeasonCountPerspective(m.assisted2m, m.oppAssisted2m, r.team.gamesPlayed, mode, p),
  },
  {
    key: "ast3m",
    label: "AST3PM",
    format: (r, m, mode, p) => formatTeamSeasonCountPerspective(m.assisted3m, m.oppAssisted3m, r.team.gamesPlayed, mode, p),
  },
  {
    key: "astftm",
    label: "ASTFTM",
    format: (r, m, mode, p) => formatTeamSeasonCountPerspective(m.assistedFtm, m.oppAssistedFtm, r.team.gamesPlayed, mode, p),
  },
  ...SELF_COUNT_DEFS.map(
    ({ key, label, pick }): TeamSeasonBoxColumn => ({
      key,
      label,
      format: (r, m, mode, p) =>
        formatTeamSeasonCountPerspective(
          pick(selfCountsOf(seasonShotSource(r, m, false))),
          pick(selfCountsOf(seasonShotSource(r, m, true))),
          r.team.gamesPlayed - noFlowOf(m).games,
          mode,
          p,
        ),
    }),
  ),
  ...SELF_PCT_DEFS.flatMap((d): TeamSeasonBoxColumn[] => [
    { key: d.astKey, label: d.astLabel, format: (r, m, _mode, p) => seasonSelfPctText(r, m, d.kind, "ast", p) },
    { key: d.selfKey, label: d.selfLabel, format: (r, m, _mode, p) => seasonSelfPctText(r, m, d.kind, "self", p) },
  ]),
  {
    key: "pctptsasted",
    label: "%PTSAST",
    format: (r, m, _mode, p) =>
      formatTeamSeasonPct100(
        safeDiv(100 * (m.assisted2m * 2 + m.assisted3m * 3 + m.assistedFtm), r.team.totals.pts),
        safeDiv(100 * (m.oppAssisted2m * 2 + m.oppAssisted3m * 3 + m.oppAssistedFtm), m.oppPts),
        p,
      ),
  },
  { key: "pctptsself", label: "%PTSSELF", format: (r, m, _mode, p) => seasonSelfPctText(r, m, "pts", "self", p) },
  // %BENCH PTS・%STARTER PTS（Batch 1でヘッダータイルから移設）。2026-09-26、全チームスタッツ・ランキングに合わせて
  // 自チーム/opp/+/- に切り替わるようにした（それまでは常に自チームの値。DESIGN.md 152章）
  {
    key: "benchptspct",
    label: "%PTSBENCH",
    format: (r, _m, _mode, p) =>
      formatTeamSeasonPct100(
        r.team.advanced.benchPointsSharePct,
        safeDiv(
          100 * r.team.advanced.opponentBenchPointsPerGame,
          r.team.advanced.opponentBenchPointsPerGame + r.team.advanced.opponentStarterPointsPerGame,
        ),
        p,
      ),
  },
  {
    key: "starterptspct",
    label: "%PTSSTARTER",
    format: (r, _m, _mode, p) =>
      formatTeamSeasonPct100(
        r.team.advanced.starterPointsSharePct,
        safeDiv(
          100 * r.team.advanced.opponentStarterPointsPerGame,
          r.team.advanced.opponentBenchPointsPerGame + r.team.advanced.opponentStarterPointsPerGame,
        ),
        p,
      ),
  },
  // Batch 3（2026-09-08）: 得点傾向の%系（総得点に対する割合）。own/opp/diffに対応する
  // シーズン合計値ベースの構成比（Phase H10・85章で追加済みのteam.advanced.*SharePct、
  // PBPタグ集計方式のためショットチャート座標に依存せず全シーズン対応）
  // 登録区分別得点（日本人/外国籍・帰化・アジアの2分割）。team.advanced.foreignPointsPerGame等
  // （旧3分割版の内部フィールド）を合算して2区分に統一する（src/lib/classificationFilter.ts参照）
  {
    key: "japanesePts3",
    label: "日本人 PTS",
    format: (r, _m, mode, p) =>
      formatTeamSeasonCountPerspective(
        r.team.advanced.japanesePointsPerGame * r.team.gamesPlayed,
        r.team.advanced.opponentJapanesePointsPerGame * r.team.gamesPlayed,
        r.team.gamesPlayed,
        mode,
        p,
      ),
  },
  {
    key: "internationalPts3",
    label: "外国籍・帰化・アジア PTS",
    format: (r, _m, mode, p) =>
      formatTeamSeasonCountPerspective(
        (r.team.advanced.foreignPointsPerGame + r.team.advanced.naturalizedOrAsianPointsPerGame) * r.team.gamesPlayed,
        (r.team.advanced.opponentForeignPointsPerGame + r.team.advanced.opponentNaturalizedOrAsianPointsPerGame) *
          r.team.gamesPlayed,
        r.team.gamesPlayed,
        mode,
        p,
      ),
  },
  {
    key: "pctjapanese3",
    label: "%PTS日本人",
    format: (r, _m, _mode, p) =>
      formatTeamSeasonPct100(r.team.advanced.japanesePointsSharePct, r.team.advanced.opponentJapanesePointsSharePct, p),
  },
  {
    key: "pctinternational3",
    label: "%PTS外国籍・帰化・アジア",
    format: (r, _m, _mode, p) =>
      formatTeamSeasonPct100(
        r.team.advanced.foreignPointsSharePct + r.team.advanced.naturalizedOrAsianPointsSharePct,
        r.team.advanced.opponentForeignPointsSharePct + r.team.advanced.opponentNaturalizedOrAsianPointsSharePct,
        p,
      ),
  },
  // ここから下は「自チーム/相手チームの全FGAに対する割合」（シュート選択構成比）。
  // 上記PITP%等（総得点に対する割合）とは分母が異なる別系統の指標
  {
    key: "pct3pm",
    label: "%FGM3P",
    format: (r, m, _mode, p) =>
      formatTeamSeasonPct100(safeDiv(100 * r.team.totals.tpm, r.team.totals.fgm), safeDiv(100 * m.oppTpm, m.oppFgm), p),
  },
  {
    key: "pct3pa",
    label: "%FGA3P",
    format: (r, m, _mode, p) =>
      formatTeamSeasonPct100(safeDiv(100 * r.team.totals.tpa, r.team.totals.fga), safeDiv(100 * m.oppTpa, m.oppFga), p),
  },
  {
    key: "pct2pm",
    label: "%FGM2P",
    format: (r, m, _mode, p) =>
      formatTeamSeasonPct100(
        safeDiv(100 * (r.team.totals.fgm - r.team.totals.tpm), r.team.totals.fgm),
        safeDiv(100 * (m.oppFgm - m.oppTpm), m.oppFgm),
        p,
      ),
  },
  {
    key: "pct2pa",
    label: "%FGA2P",
    format: (r, m, _mode, p) =>
      formatTeamSeasonPct100(
        safeDiv(100 * (r.team.totals.fga - r.team.totals.tpa), r.team.totals.fga),
        safeDiv(100 * (m.oppFga - m.oppTpa), m.oppFga),
        p,
      ),
  },
  // %OPA（ペイント外試投割合。= 100 − %PAINT2A）。ペイント内外の試投数は 2026-09-26 からプレーバイプレーの公式の区分で数える（全シーズン。DESIGN.md 155章）。
  // ペイント内試投割合（旧 %IPA）は %PAINT2A と同じ値なので、%PAINT2A にまとめた（DESIGN.md 236章）
  {
    key: "pctopa",
    label: "%FGAOPA",
    format: (r, m, _mode, p) =>
      formatTeamSeasonPct100(
        safeDiv(100 * (r.team.totals.fga - m.paint2a), r.team.totals.fga),
        safeDiv(100 * (m.oppFga - m.oppPaint2a), m.oppFga),
        p,
      ),
  },
  {
    key: "pctpaint2m",
    label: "%FGAPAINT2M",
    format: (r, m, _mode, p) =>
      formatTeamSeasonPct100(safeDiv(100 * m.paint2m, r.team.totals.fga), safeDiv(100 * m.oppPaint2m, m.oppFga), p),
  },
  {
    key: "pctpaint2a",
    label: "%FGAPAINT2",
    format: (r, m, _mode, p) =>
      formatTeamSeasonPct100(safeDiv(100 * m.paint2a, r.team.totals.fga), safeDiv(100 * m.oppPaint2a, m.oppFga), p),
  },
  {
    key: "pctmid2m",
    label: "%FGAMID2M",
    format: (r, m, _mode, p) =>
      formatTeamSeasonPct100(safeDiv(100 * m.mid2m, r.team.totals.fga), safeDiv(100 * m.oppMid2m, m.oppFga), p),
  },
  {
    key: "pctmid2a",
    label: "%FGAMID2",
    format: (r, m, _mode, p) =>
      formatTeamSeasonPct100(safeDiv(100 * m.mid2a, r.team.totals.fga), safeDiv(100 * m.oppMid2a, m.oppFga), p),
  },
], "team");

/** 表のシーズンがすべて2026-27以降（foulSplit）なら、Miscのファウルの列はTF1・TF2・FLAG・DISR、そうでなければTF・UFOUL（新旧の合計） */
function teamSeasonBoxColumns(tab: SeasonBoxTabKey, foulSplit: boolean): TeamSeasonBoxColumn[] {
  // 「G」は表の「試合数」の列と必ず同じ値（行の試合数）なので、画面の表には出さない（DESIGN.md 462章）。md の書き出しは別に列を持つ
  return withoutCoverageColumn(teamSeasonBoxColumnsWithG(tab, foulSplit).filter((c) => c.key !== "g"));
}

function teamSeasonBoxColumnsWithG(tab: SeasonBoxTabKey, foulSplit: boolean): TeamSeasonBoxColumn[] {
  switch (tab) {
    case "traditional":
      return TEAM_SEASON_TRADITIONAL_COLUMNS;
    case "advanced":
      return TEAM_SEASON_ADVANCED_COLUMNS;
    case "misc":
      return filterFoulColumns(ALL_TEAM_SEASON_MISC_COLUMNS, foulSplit);
    case "scoring":
      return TEAM_SEASON_SCORING_COLUMNS;
  }
}

/** AI向け書き出し（詳しい版）が使う、シーズン別成績の列の名前（Miscはファウルの新旧どちらの列も含む） */
export function teamSeasonColumnLabels(): Record<string, string[]> {
  const names = (cols: TeamSeasonBoxColumn[]) => cols.map(c => c.label);
  return {
    Traditional: names(TEAM_SEASON_TRADITIONAL_COLUMNS),
    Advanced: names(TEAM_SEASON_ADVANCED_COLUMNS),
    Misc: names(ALL_TEAM_SEASON_MISC_COLUMNS),
    Scoring: names(TEAM_SEASON_SCORING_COLUMNS),
  };
}

// ---- 「シチュエーション別勝敗」（Phase H3③、概要タブ） ----

const SITUATIONAL_RECORD_STATUS_LABELS: Record<"lead" | "tie" | "behind", string> = {
  lead: "リード",
  tie: "同点",
  behind: "ビハインド",
};

interface SituationalRecordRow {
  key: string;
  label: string;
  /** rawGameが必要な区分（Q別・延長リード状況）は、未取得の試合に対してはこの関数を呼ばない
   * （呼び出し側でrawGames.has(scheduleKey)の試合だけに絞り込んでから呼ぶ） */
  predicate: (g: TeamGameLog, rawGame: StoredGame | undefined) => boolean;
}

interface SituationalRecordGroupDef {
  key: string;
  label: string;
  /** trueの区分は試合の生データ（quarterScores）が無いと判定できないため、rawGamesに
   * 存在する試合だけを母集団にする（DESIGN.md参照。日程結果/スタッツタブと同じstatsRawGamesを再利用） */
  needsRawGame?: boolean;
  rows: SituationalRecordRow[];
}

/** 1ポゼッションあたりの平均得点（両チーム合計点 / (POSS×2)）。「点差決着」グループの
 * 3点差以内・6点差以内判定では現在使用していない（2026-08-29、固定点差方式に変更したため。
 * 下記marginWithinPossessions()参照）。他の用途で再利用する可能性があるため残してある */
function pointsPerPossession(g: TeamGameLog): number {
  return safeDiv(g.teamScore + g.opponentScore, 2 * g.poss);
}

/** その試合の実際のPOSSデータから算出したポゼッション差判定（現在未使用。2026-08-29、
 * 「点差決着」グループの3点差以内・6点差以内は固定点差（3点/6点）方式に変更したため、
 * marginWithinFixedPoints()に置き換えた。関数自体は削除せず残してある） */
function marginWithinPossessions(g: TeamGameLog, n: number): boolean {
  const ppp = pointsPerPossession(g);
  if (ppp <= 0) return false;
  return Math.abs(g.teamScore - g.opponentScore) <= Math.round(ppp * n);
}

/** 3点差以内・6点差以内の判定基準（固定点差）。ユーザー指定により2026-08-29、POSSベースの
 * marginWithinPossessions()から固定点差方式に変更した: 3点差以内・6点差以内 */
function marginWithinFixedPoints(g: TeamGameLog, points: number): boolean {
  return Math.abs(g.teamScore - g.opponentScore) <= points;
}

/** 指定Q終了時点でのリード/同点/ビハインド。試合ログの1Q〜4Qの得点（periodPoints）から判定する
 * （条件別順位表と同じ関数。lib/situationalRecords.ts。公式のクォーター別スコアが欠けた試合も、補った得点で判定できる。設計書387章） */
function statusAtCheckpoint(
  g: TeamGameLog,
  _rawGame: StoredGame | undefined,
  throughQuarter: number,
): "lead" | "tie" | "behind" | undefined {
  return leadStatusFromLog(g, throughQuarter);
}

/**
 * 昇格・降格したクラブ（新潟・FE名古屋・越谷・福岡など）のための、もう一方のリーグのシーズンへのリンク。
 * リーグ×シーズンの組で在籍が分かれるので、地区の履歴（division-history.json）からもう一方のリーグにいたシーズンを探す。B.PREMIER から見るときは B.ONE の 2026-27 以降、B.ONE から見るときは B.PREMIER の全シーズン
 */
function OtherLeagueSeasonLinks({
  teamId,
  league,
  divisionHistory,
}: {
  teamId: string;
  league: League;
  divisionHistory: DivisionHistoryFile | null | undefined;
}) {
  const other: League = league === "one" ? "premier" : "one";
  const seasons = Object.entries(divisionHistory?.[other] ?? {})
    .filter(([season, byTeam]) => !!byTeam[teamId] && (other === "premier" || ONE_DATA_SEASONS.includes(season)))
    .map(([season]) => season)
    .sort()
    .reverse();
  if (seasons.length === 0) return null;
  return (
    <p className="page-subtitle other-league-seasons">
      {leagueNameForSeasons(other, seasons)}では：
      {seasons.map((s, i) => (
        <span key={s}>
          {i > 0 && "　"}
          <RouterLink to={`/teams/${teamId}?season=${s}${other === "one" ? "&league=one" : "&league=premier"}`}>{s}</RouterLink>
        </span>
      ))}
    </p>
  );
}

export function buildSituationalRecordGroups(
  logs: TeamGameLog[],
  teamId: string,
  backToBack: Map<string, Map<string, BackToBackGame>> | undefined,
  opponentWinRates: ReadonlyMap<string, number>,
  divisionHistory: DivisionHistoryFile | null | undefined,
  season: string,
  league: League = "premier",
  /** 試合時点の勝率（チームスタッツの表と同じ。渡したときだけ「対戦相手の強さ」に試合時点の勝率の行を足す。設計書450章） */
  opponentAtGameRecords?: OpponentRecords,
  /** バイウィークで区切った区間（条件別順位表と同じ。設計書519章）。渡さなければ行が出ない */
  biweekPeriods?: readonly BiweekPeriod[],
): SituationalRecordGroupDef[] {
  const monthsWithData = new Set(logs.map((g) => Number(g.date.slice(5, 7))));
  return [
    {
      key: "venue",
      label: "会場",
      rows: [
        { key: "home", label: "ホーム", predicate: (g) => g.isHome },
        { key: "away", label: "アウェイ", predicate: (g) => !g.isHome },
      ],
    },
    {
      key: "division",
      label: "地区",
      rows: [
        ...opponentDivisionRows(divisionHistory, season, league),
      ],
    },
    {
      key: "weekday",
      label: "曜日",
      rows: [
        { key: "weekday", label: "平日開催（祝日を除く）", predicate: (g) => isWeekdayGame(g.date) },
        { key: "weekend", label: "土日祝開催", predicate: (g) => isWeekendGame(g.date) },
      ],
    },
    {
      key: "month",
      label: "月別",
      rows: Array.from({ length: 12 }, (_, i) => ((i + 8) % 12) + 1)
        .filter((m) => monthsWithData.has(m))
        .map((m) => ({ key: `m${m}`, label: `${m}月`, predicate: (g: TeamGameLog) => matchesMonth(g, m) })),
    },
    {
      // 対戦相手の強さ（設計書450章）: 最新勝率と試合時点の勝率を、同じ区切りを隣り合わせに並べる。
      // 行のキーは最新勝率が前のまま（under50 など）、試合時点の勝率は「atGame_」を付ける。試合時点の勝率は opponentAtGameRecords が無ければ出さない
      key: "opponentStrength",
      label: "対戦相手の強さ",
      rows: [
        ...opponentStrengthChoices()
          .filter((c) => c.basis === "latest" || !!opponentAtGameRecords)
          .map(({ tier, basis, label }) => ({
            key: basis === "latest" ? tier : `atGame_${tier}`,
            label,
            predicate: (g: TeamGameLog) => matchesOpponentStrength(g, tier, basis, { latest: opponentWinRates, atGame: opponentAtGameRecords }),
          })),
        ...(["latest", "atGame"] as const)
          .filter((basis) => basis === "latest" || !!opponentAtGameRecords)
          .map((basis) => ({
            key: basis === "latest" ? "unclassified" : "atGame_unclassified",
            label: `対象外（${OPPONENT_BASIS_LABELS[basis]}）`,
            predicate: (g: TeamGameLog) => isOpponentStrengthUnclassified(g, basis, { latest: opponentWinRates, atGame: opponentAtGameRecords }),
          })),
      ],
    },
    {
      key: "backToBack",
      label: "連戦",
      rows: backToBack
        ? backToBackGameLabels(backToBack, new Set(logs.map((g) => g.scheduleKey))).map((status) => ({
            key: status,
            label: status,
            predicate: (g: TeamGameLog) => backToBack.get(g.scheduleKey)?.get(teamId) === status,
          }))
        : [],
    },
    // バイウィーク（条件別順位表と同じ区切り・呼び名。設計書519章）
    biweekSituationGroup<TeamGameLog>(biweekPeriods),
    // 外国籍の人数（外国籍の出場人数・外国籍・帰化・アジアの出場人数・最長のオンザコート人数。条件別順位表と同じ判定。設計書392章）
    ...foreignSituationalGroups<TeamGameLog>(["own"]),
    {
      key: "score",
      label: "得点/失点",
      rows: [
        { key: "score80plus", label: "80得点以上", predicate: (g: TeamGameLog) => matchesTeamScore(g, "own", "ge", 80) },
        { key: "score80under", label: "80得点未満", predicate: (g: TeamGameLog) => !matchesTeamScore(g, "own", "ge", 80) },
        { key: "allow80under", label: "80失点未満", predicate: (g: TeamGameLog) => !matchesTeamScore(g, "opp", "ge", 80) },
        { key: "allow80plus", label: "80失点以上", predicate: (g: TeamGameLog) => matchesTeamScore(g, "opp", "ge", 80) },
        {
          key: "both80plus",
          label: "お互い80点以上",
          predicate: (g: TeamGameLog) => matchesBothScores(g, "ge"),
        },
        {
          key: "both80under",
          label: "お互い80点未満",
          predicate: (g: TeamGameLog) => matchesBothScores(g, "lt"),
        },
        { key: "century", label: "100点ゲーム", predicate: (g: TeamGameLog) => isCenturyGame(g) },
      ],
    },
    {
      key: "margin",
      label: "点差決着",
      rows: [
        { key: "margin10", label: "10点差以上", predicate: (g: TeamGameLog) => marginAtLeast(g, 10) },
        { key: "margin20", label: "20点差以上", predicate: (g: TeamGameLog) => marginAtLeast(g, 20) },
        { key: "poss1", label: "3点差以内", predicate: (g: TeamGameLog) => marginWithinFixedPoints(g, 3) },
        { key: "poss2", label: "6点差以内", predicate: (g: TeamGameLog) => marginWithinFixedPoints(g, 6) },
      ],
    },
    // 試合中の最大リード・最大ビハインド（延長戦を含む。DESIGN.md 150章）。同じ試合が複数の行に入ることがある
    {
      key: "inGameMargin",
      label: "試合中の点差",
      rows: (Object.keys(MARGIN_CONDITION_LABELS) as MarginCondition[]).map((c) => ({
        key: c,
        label: MARGIN_CONDITION_LABELS[c],
        predicate: (g: TeamGameLog) => matchesMargin(g, c),
      })),
    },
    {
      key: "overtime",
      label: "延長",
      needsRawGame: true,
      rows: [
        { key: "ot", label: "OT試合", predicate: (_g, raw) => !!raw && gameHasOvertime(raw) },
        { key: "regulation", label: "レギュレーション決着", predicate: (_g, raw) => !!raw && !gameHasOvertime(raw) },
      ],
    },
    {
      key: "q1status",
      label: "Q1終了時点",
      needsRawGame: true,
      rows: (["lead", "tie", "behind"] as const).map((status) => ({
        key: status,
        label: SITUATIONAL_RECORD_STATUS_LABELS[status],
        predicate: (g, raw) => statusAtCheckpoint(g, raw, 1) === status,
      })),
    },
    {
      key: "halfStatus",
      label: "前半終了時点",
      needsRawGame: true,
      rows: (["lead", "tie", "behind"] as const).map((status) => ({
        key: status,
        label: SITUATIONAL_RECORD_STATUS_LABELS[status],
        predicate: (g, raw) => statusAtCheckpoint(g, raw, 2) === status,
      })),
    },
    {
      key: "q3status",
      label: "3Q終了時点",
      needsRawGame: true,
      rows: (["lead", "tie", "behind"] as const).map((status) => ({
        key: status,
        label: SITUATIONAL_RECORD_STATUS_LABELS[status],
        predicate: (g, raw) => statusAtCheckpoint(g, raw, 3) === status,
      })),
    },
  ];
}

interface SituationalRecordStats {
  key: string;
  label: string;
  games: number;
  wins: number;
  losses: number;
  winPct: number;
  /** 試合割合＝その区分の試合数 ÷ 表の対象の試合数（347章） */
  gameShare: number;
}

/** 勝率に応じた背景色（緑=高勝率〜赤=低勝率のグラデーション）。h2h-win/h2h-lossと同じ
 * 基調色（緑#2e7d32・赤系var(--accent)）をcolor-mix()で連続的に補間する */
function winPctBackground(winPct: number): string {
  const greenPct = Math.round(Math.max(0, Math.min(1, winPct)) * 100);
  return `color-mix(in srgb, color-mix(in srgb, #2e7d32 ${greenPct}%, var(--accent) ${100 - greenPct}%) 22%, transparent)`;
}

interface TeamScheduleRow {
  scheduleKey: string;
  date: string;
  opponentName: string;
  /** 略称表示（スマホ幅）に使う。未消化の試合（UpcomingGameEntry）はチーム名しか持たないため未設定 */
  opponentTeamId?: string;
  isHome: boolean;
  status: "final" | "live" | "upcoming";
  teamScore?: number;
  opponentScore?: number;
  venue?: string;
  gameType?: GameType;
  /** 結果だけの試合（ボックススコアが公式に無い試合・不戦勝）。得点は出すが、試合詳細へのリンクとスタッツは無い */
  resultOnly?: ResultOnlyReason;
  /** 開催予定の試合のティップオフ時刻（日本時間。公式の日程に時刻が載っている試合だけ。DESIGN.md 166章） */
  tipoffTime?: string;
}

function averageOf(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

/** 選手名セル: サムネイル写真＋名前＋簡易プロフィール（ポジション・身長・体重）をまとめて表示する */
function playerProfileLine(p: PlayerSummary): string | null {
  const parts: string[] = [];
  const position = positionText(p);
  const height = heightText(p);
  const weight = weightText(p);
  if (position) parts.push(position);
  if (height) parts.push(height);
  if (weight) parts.push(weight);
  return parts.length > 0 ? parts.join("・") : null;
}

function buildTeamScheduleRows(
  summaries: GameSummary[],
  upcoming: UpcomingGameEntry[],
  teamId: string,
  teamName: string,
  resultOnly: ResultOnlyGameEntry[] = [],
): TeamScheduleRow[] {
  const summaryKeys = new Set(summaries.map((g) => g.scheduleKey));
  const finishedRows: TeamScheduleRow[] = summaries
    .filter((g) => g.homeTeamId === teamId || g.awayTeamId === teamId)
    .map((g) => {
      const isHome = g.homeTeamId === teamId;
      return {
        scheduleKey: g.scheduleKey,
        date: g.date,
        opponentName: isHome ? g.awayTeamName : g.homeTeamName,
        opponentTeamId: isHome ? g.awayTeamId : g.homeTeamId,
        isHome,
        status: g.gameEndedFlg ? "final" : "live",
        teamScore: isHome ? g.homeScore : g.awayScore,
        opponentScore: isHome ? g.awayScore : g.homeScore,
        venue: g.venue,
        gameType: g.gameType,
      };
    });
  const upcomingRows: TeamScheduleRow[] = upcoming
    .filter((g) => !summaryKeys.has(g.scheduleKey) && (g.homeTeamName === teamName || g.awayTeamName === teamName))
    .map((g) => {
      const isHome = g.homeTeamName === teamName;
      return {
        scheduleKey: g.scheduleKey,
        date: g.date,
        opponentName: isHome ? g.awayTeamName : g.homeTeamName,
        isHome,
        status: "upcoming",
        venue: g.venue,
        tipoffTime: g.tipoffTime,
      };
    });
  // 結果だけの試合（DESIGN.md 228章）。結果は出すが、リンクもスタッツも無い
  const resultOnlyRows: TeamScheduleRow[] = resultOnly
    .filter((g) => !summaryKeys.has(g.scheduleKey) && (g.homeTeamId === teamId || g.awayTeamId === teamId))
    .map((g) => {
      const isHome = g.homeTeamId === teamId;
      return {
        scheduleKey: g.scheduleKey,
        date: g.date,
        opponentName: isHome ? g.awayTeamName : g.homeTeamName,
        opponentTeamId: isHome ? g.awayTeamId : g.homeTeamId,
        isHome,
        status: "final" as const,
        teamScore: isHome ? g.homeScore : g.awayScore,
        opponentScore: isHome ? g.awayScore : g.homeScore,
        venue: g.venue,
        gameType: g.gameType,
        resultOnly: g.reason,
      };
    });
  return [...finishedRows, ...resultOnlyRows, ...upcomingRows].sort(
    (a, b) => a.date.localeCompare(b.date) || a.scheduleKey.localeCompare(b.scheduleKey),
  );
}

/**
 * 「シチュエーション別成績」（チーム版）の1グループ（会場・地区・曜日・時期・月別・
 * 対戦相手の強さ・連戦・外国籍人数）。個人詳細ページの同名セクションと違い、チームの
 * TeamGameLogは既にそのチーム自身の試合ログ（シーズン内移籍のような「所属チームの動的解決」が
 * 不要）なので、行はpredicateで絞った試合の生データからbuildTeamMultiGameBoxTotalsを直接
 * 呼ぶだけでよい（Phase H4④、上部集計表と同じCOLUMNS_BY_TAB/カテゴリタブに変更）
 */
interface TeamSituationalStatsRow {
  key: string;
  label: string;
  gamesPlayed: number;
  /** この行に属する試合の勝ち数・負け数（試合数の横の「勝敗」列） */
  wins: number;
  losses: number;
  boxTotals: TeamGameBoxTotals;
  /** シューティングタブ用: この行に属する試合のscheduleKey一覧 */
  scheduleKeys: string[];
  /** この行に属する試合の、対戦相手の「その試合時点までの」勝率の単純平均（相手の強さの目安）。
   * buildRecordsBeforeGame()の結果が無い、または算出対象の試合が0件ならundefined */
  oppWinPctAvg: number | undefined;
  /** ベンチ/スタメン得点・国籍区分別得点（Batch 1、Miscタブ末尾に列として表示）。boxTotalsと
   * 同じ試合集合から算出する */
  points: TeamPointsBreakdownResult | null;
}
interface TeamSituationalStatsGroup {
  key: string;
  label: string;
  rows: TeamSituationalStatsRow[];
}

// 「通算成績」タブ（Phase TF）・「クラブレコード」タブ（Phase TG）の値関数（TeamCareerTotals/
// buildTeamCareerTotals/longestWinStreak/CAREER_TOTAL_DEFS/TEAM_RECORD_STATS/
// bestTeamSeasonRecord）は、歴代クラブ横断の順位算出バッチ（scripts/aggregate-league-rankings.ts、
// Phase H7）からも同じ定義を参照する必要があるため、shared/teamRecords.tsに移設した
// （二重管理を避けるため。DESIGN.md参照）。TEAM_RECORD_STATSのみ、フロントエンド表示専用の
// %フォーマット（format）をこのファイル側で追加でマージしている（shared側はvalue/filterのみで
// 完結させ、表示整形の関心事を持ち込まないようにした）

/**
 * 「クラブレコード」タブ（Phase TG）: 個人詳細ページのキャリアハイ/ワースト（CareerHighGame/
 * CAREER_HIGH_STATS）と同じ方式をチーム版に転用したもの。1試合単位の最高/最低記録を扱う
 */
type TeamRecordGame = TeamGameLog & { season: string };

interface TeamRecordDef {
  key: string;
  label: string;
  value: (g: TeamRecordGame) => number;
  format?: (v: number) => string;
  worstEligible?: boolean;
  filter?: (g: TeamRecordGame) => boolean;
  lowerIsBetter?: boolean;
  topNEligible?: boolean;
  /** 成功率の項目: 成功数と試投数（shared/teamRecords.ts） */
  fraction?: (g: TeamRecordGame) => readonly [number, number];
}

const TEAM_RECORD_PCT_FORMATS: Partial<Record<string, (v: number) => string>> = {
  fgPct: formatPct,
  twoPct: formatPct,
  tpPct: formatPct,
  ftPct: formatPct,
};

const TEAM_RECORD_STATS: TeamRecordDef[] = TEAM_RECORD_VALUE_DEFS.map((d) => ({
  ...d,
  format: TEAM_RECORD_PCT_FORMATS[d.key],
}));

/** 「被記録」（Phase H8）: TEAM_RECORD_STATSと同じ%フォーマットのマージだけを行う */
const TEAM_AGAINST_RECORD_STATS: TeamRecordDef[] = TEAM_AGAINST_RECORD_VALUE_DEFS.map((d) => ({
  ...d,
  format: TEAM_RECORD_PCT_FORMATS[d.key],
}));

/** 同じ記録値の試合が複数ある場合、新しい順（日付降順）に並べる（個人版と同じ方式） */
function sortTeamRecordGamesByDateDesc(games: TeamRecordGame[]): TeamRecordGame[] {
  return [...games].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** 「◯位/◯チーム」表示。formatTeamRank()と同じフォーマット規則（rankAmongTeamsとは別に
 * データ自体に順位が既に含まれているLeagueTeamRankEntry用） */
function formatLeagueRank(entry: LeagueTeamRankEntry | undefined): string | undefined {
  return entry ? `${entry.rank}位/${entry.totalTeams}チーム` : undefined;
}

/**
 * 「比較」タブ（Phase TH）: 個人詳細ページの比較タブ（describeSituationalFilter）と同じ
 * ラベル生成ロジック。チーム版はシーズン前半戦/後半戦フィルタに対応していない
 * （チーム詳細の比較スロットがseasonHalfBoundaryを渡していないため、
 * dateRangeは常に「期間指定」/日付範囲表記になる）。2026-08-29、複数選択（AND条件）対応に伴い、
 * range＋AND条件の各軸で同時に選択されている全ての部分を「／」区切りで列挙する形に変更した
 * （1つも選択が無ければ「シーズン全体」）
 */
function describeTeamSituationalFilter(filter: SituationalFilter): string {
  return joinLabels(situationalFilterLabels(filter, { includePlayoffs: true }));
}

interface TeamCompareSlotState {
  season: string;
  filter: SituationalFilter;
  /** true のとき、このチームではなくリーグ平均（シーズン全体。シチュエーションの絞り込みは無し。DESIGN.md 149章） */
  league?: boolean;
}

function defaultTeamCompareSlots(season: string): [TeamCompareSlotState, TeamCompareSlotState] {
  return [
    { season, filter: { range: { kind: "all" } } },
    { season: "", filter: { range: { kind: "all" } } },
  ];
}

/**
 * 「当該シーズン成績」（チームスタッツタブ上部集計表）・「シチュエーション別成績」（チーム版）の
 * Misc/スコアリングタブ末尾に追加するベンチ/スタメン得点・国籍区分別得点の列（Batch 1・2）。
 * COLUMNS_BY_TAB自体（試合詳細ページ等と共有）は変更せず、この2箇所でだけ手動で追加描画する。
 * kind: "count"は自チーム/opp/+/-トグルに従う実数値、"sharePct"は常に自チームの値のみ%表示する
 * （%BENCH PTS等と同じ既存方針。Batch 2で追加した国籍区分別%列もこの方針を踏襲）
 */
interface TeamPointsExtraColumn {
  key: string;
  label: string;
  value: (b: TeamPointsBreakdown) => number;
  /** sharePctPerspective: 自チーム/opp/+/- に切り替わる%（%BENCH PTS・%STARTER PTS。2026-09-26） */
  kind: "count" | "sharePct" | "sharePctPerspective";
}

const TEAM_POINTS_MISC_COLUMNS: TeamPointsExtraColumn[] = [
  { key: "benchPts", label: "BENCH PTS", value: (b) => b.bench, kind: "count" },
  { key: "starterPts", label: "STARTER PTS", value: (b) => b.starter, kind: "count" },
  { key: "japanesePts", label: "日本人 PTS", value: (b) => b.japanese, kind: "count" },
  { key: "internationalPts", label: "外国籍・帰化・アジア PTS", value: (b) => b.international, kind: "count" },
];

// %BENCH PTS・%STARTER PTSは自チームの得点構成比のみを意味のある指標として扱い、
// ヘッダータイル時代・「シーズン別成績」と同じくown/opp/diffの切り替え対象外にする。
// 登録区分別得点（日本人/外国籍・帰化・アジアの2分割）を実数値＋割合(%)で追加
const TEAM_POINTS_SHARE_COLUMNS: TeamPointsExtraColumn[] = [
  { key: "benchPtsShare", label: "%PTSBENCH", value: (b) => safeDiv(100 * b.bench, b.bench + b.starter), kind: "sharePctPerspective" },
  {
    key: "starterPtsShare",
    label: "%PTSSTARTER",
    value: (b) => safeDiv(100 * b.starter, b.bench + b.starter),
    kind: "sharePctPerspective",
  },
  { key: "japanesePts3", label: "日本人 PTS", value: (b) => b.japanese, kind: "count" },
  { key: "internationalPts3", label: "外国籍・帰化・アジア PTS", value: (b) => b.international, kind: "count" },
  {
    key: "japanesePtsShare3",
    label: "%PTS日本人",
    value: (b) => safeDiv(100 * b.japanese, b.bench + b.starter),
    kind: "sharePct",
  },
  {
    key: "internationalPtsShare3",
    label: "%PTS外国籍・帰化・アジア",
    value: (b) => safeDiv(100 * b.international, b.bench + b.starter),
    kind: "sharePct",
  },
];

/** 日程結果の Misc に足す、1試合ごとの最大リード・最大ラン（自チームの視点。opp は相手側、+/- は差。試合の流れの記録が無い試合は「-」） */
type ScheduleFlowKey = "maxlead" | "maxrun";
const SCHEDULE_FLOW_LABELS: Record<ScheduleFlowKey, string> = { maxlead: "MAX LEAD", maxrun: "MAX RUN" };
const SCHEDULE_FLOW_DESCRIPTIONS: Record<ScheduleFlowKey, string> = {
  maxlead: "その試合で最も大きくリードした点差（延長を含む）。opp は相手のリード（自チームの最大ビハインド）、+/- は差",
  maxrun: "その試合の最大ラン（相手が無得点の間の連続得点）。opp は相手の最大ラン、+/- は差",
};

function scheduleFlowText(log: TeamGameLog | undefined, key: ScheduleFlowKey, perspective: TeamPerspective): string {
  if (!log) return "-";
  return formatGameFlow(gameFlowValue(addGameFlowLog({ ...EMPTY_GAME_FLOW }, log, opponentRunOf(log)), key, perspective), key, perspective);
}

function teamPointsExtraColumnsForTab(tab: BoxscoreTabKey | "shooting" | "forcedTurnovers"): TeamPointsExtraColumn[] {
  return tab === "misc" ? TEAM_POINTS_MISC_COLUMNS : tab === "scoring" ? arrangeScoringColumns(TEAM_POINTS_SHARE_COLUMNS, "team") : [];
}

/** 追加の列を差し込む位置。Scoring は得点内訳のまとまりの右端、ほかのタブは末尾 */
function pointsInsertAt(columns: readonly unknown[]): number {
  const i = columns.map(groupOfColumn).lastIndexOf("points");
  return i < 0 ? columns.length : i + 1;
}

/** ボックススコアの列と追加の列を、表に出す順に1本にする（flow は日程結果の最大リード・ラン） */
type TeamTableCell =
  | { kind: "box"; key: string; col: BoxscoreColumn }
  | { kind: "pts"; key: string; col: TeamPointsExtraColumn }
  | { kind: "flow"; key: string; flow: ScheduleFlowKey };
function teamTableCells(columns: readonly BoxscoreColumn[], points: readonly TeamPointsExtraColumn[], flows: readonly ScheduleFlowKey[] = []) {
  const at = pointsInsertAt(columns);
  const box = (col: BoxscoreColumn) => ({ kind: "box" as const, key: col.key, col, group: groupOfColumn(col) });
  return [
    ...columns.slice(0, at).map(box),
    ...points.map((col) => ({ kind: "pts" as const, key: `pts:${col.key}`, col, group: groupOfColumn(col) })),
    ...columns.slice(at).map(box),
    ...flows.map((flow) => ({ kind: "flow" as const, key: `f:${flow}`, flow, group: undefined })),
  ] satisfies (TeamTableCell & { group?: unknown })[];
}

// 「日程結果」タブはベンチ得点・スタメン得点（とその%）だけを追加する（2026-09-26）
const SCHEDULE_POINTS_COLUMN_KEYS: ReadonlySet<string> = new Set(["benchPts", "starterPts", "benchPtsShare", "starterPtsShare"]);

/** 「日程結果」タブの1試合分のベンチ得点・スタメン得点。集計時に TeamGameLog へ入れた値を使う（国籍区分別はこのタブでは出さない） */
function scheduleGamePointsBreakdown(log: TeamGameLog | undefined): TeamPointsBreakdownResult | null {
  if (!log) return null;
  return {
    own: { bench: log.benchPoints, starter: log.starterPoints, japanese: 0, international: 0 },
    opp: { bench: log.opponentBenchPoints, starter: log.opponentStarterPoints, japanese: 0, international: 0 },
    gamesPlayed: 1,
  };
}

function formatTeamPointsCount(
  result: TeamPointsBreakdownResult | null,
  col: TeamPointsExtraColumn,
  perspective: TeamPerspective,
  mode: SeasonDisplayMode,
): string {
  if (!result) return "-";
  const digits = mode === "total" ? 0 : 2;
  const ownVal = col.value(result.own);
  const oppVal = col.value(result.opp);
  return perspective === "own" ? formatDecimal(ownVal, digits) : perspective === "opp" ? formatDecimal(oppVal, digits) : formatSigned(ownVal - oppVal, digits);
}

// 国籍区分別%は常に自チームの値を表示する（%BENCH PTS・%STARTER PTS は 2026-09-26 から自チーム/opp/+/- に切り替わる）
function formatTeamPointsSharePct(result: TeamPointsBreakdownResult | null, col: TeamPointsExtraColumn): string {
  return result ? formatPct100(col.value(result.own)) : "-";
}

// Scoring/Miscタブの追加列を、列ごとのkindに応じてcount/sharePctいずれかの表示関数へ振り分ける
function formatTeamPointsExtraColumn(
  result: TeamPointsBreakdownResult | null,
  col: TeamPointsExtraColumn,
  perspective: TeamPerspective,
  mode: SeasonDisplayMode,
): string {
  if (col.kind === "sharePct") return formatTeamPointsSharePct(result, col);
  if (col.kind === "sharePctPerspective") {
    if (!result) return "-";
    return formatTeamSeasonPct100(col.value(result.own), col.value(result.opp), perspective);
  }
  return formatTeamPointsCount(result, col, perspective, mode);
}

/** オンザコート別の合計で、条件の切り替えに要るデータが読めなかったとき（古いデータ）の理由。そのときの選択欄は、選んであった値ではなく出している値（合算・試合全体・合計）を見せる */
const LINEUP_OC_CONDITION_UNAVAILABLE = "このシーズンのデータでは条件を切り替えられません（合算・試合全体・合計だけを出しています）。";

export function TeamDetailPage({ season }: { season: string }) {
  const { teamId } = useParams<{ teamId: string }>();
  const league = useLeague();
  // ブラウザバック等で本コンポーネントが一度アンマウント・再マウントされても、直前の
  // フィルタ条件を復元するためのキャッシュキー（src/lib/pageStateCache.ts参照。
  // 個人詳細ページと同じ仕組み）
  const pk = (field: string) => `team:${teamId}:${field}`;
  // 表ごとの並べ替え（DESIGN.md 526章）
  const recordSort = useTableSort();
  const leadSort = useTableSort();
  const lineupSort = useTableSort();
  const scheduleSort = useTableSort({ key: "date", dir: "asc" });
  const seasonSort = useTableSort({ key: "season", dir: "desc" });
  const streakSort = useTableSort({ key: "season", dir: "desc" });
  const runSort = useTableSort();
  const situationalSort = useTableSort();
  const assistPairSort = useTableSort();
  const lineupOcSort = useTableSort();
  // スタメンの全パターンの並び（保存画像の版は別の部品なので、画面の並びを引き継ぐ）
  const startingSortRef = useRef<{ key: string; dir: "asc" | "desc" } | null>(null);
  const { data: teamsTagged, loading: teamsLoading, error: teamsError } = useJsonData(
    () => fetchTeams(season, league).then((list) => ({ season, list })),
    [season, league],
  );
  const teams = teamsTagged?.season === season ? teamsTagged.list : null;
  const opponentSeasonWinRates = useMemo(() => buildOpponentSeasonWinRates(teams), [teams]);
  const { data: players, loading: playersLoading } = useJsonData(() => fetchPlayers(season, league), [season, league]);
  // スマホ幅では名字だけ（同じチームで名字が重なる選手はフルネーム）。表の中の ResponsivePlayerName は PlayerNamePool で同じ一覧を受け取る
  const teamLabel = useTeamLabel();
  const playerLabel = usePlayerLabel((players ?? []).filter((p) => p.teamId === teamId).map((p) => p.name));
  const { data: gameLogs, loading: gameLogsLoading } = useJsonData(
    () => (teamId ? fetchTeamGameLogs(season, teamId, league) : Promise.resolve([])),
    [season, teamId, league],
  );
  const { data: lineupsFile } = useJsonData(
    () => (teamId ? fetchTeamLineups(season, teamId, league) : Promise.resolve(null)),
    [season, teamId, league],
  );
  const { data: currentTeamColors } = useJsonData(() => fetchTeamColors(), []);
  // そのシーズンのチームカラー（シーズンで変わる色を重ねる。行ごとにシーズンが違う表は teamColorOf で行のシーズンを渡す）
  const teamColors = teamColorsForSeason(currentTeamColors, season);
  const { data: teamHistory } = useJsonData(() => fetchTeamHistory(), []);
  // 王者・地区優勝はリーグごと（B.ONE は旧B2＋B.ONE。data/one/club-honors.json。DESIGN.md 506-14章）
  const { data: clubHonors } = useJsonData(() => fetchClubHonors(league), [league]);
  const { data: divisionHistory } = useJsonData(() => fetchDivisionHistory(), []);
  // 「当該シーズン成績」「シチュエーション別成績」のBENCH PTS等（Batch 1）の国籍区分別集計用。
  // 季非依存の単一ファイルのため、クラブ・シーズンを問わず1回だけ取得する
  const { data: playersMaster } = useJsonData(() => fetchPlayersMaster(), []);
  const masterById = useMemo(() => new Map((playersMaster ?? []).map((p) => [p.playerId, p])), [playersMaster]);
  // 通算成績・クラブレコードの歴代クラブ横断順位（Phase H7）。scripts/aggregate-league-rankings.tsが
  // 夜間実行で作り直す単一ファイル。ファイルが未生成でもfetchJsonが
  // エラーを投げるだけでページ全体は壊れない（leagueRankingsがnullのまま＝順位バッジ非表示になる）
  const { data: allSeasons } = useJsonData(() => fetchSeasons(), []);
  // このリーグのシーズン（B.ONE は旧B2 の季を含む ONE_DATA_SEASONS。seasons.json は B.PREMIER の一覧）。通算・シーズン別の取得はこの一覧を使う
  const seasons = useMemo(() => (allSeasons ? leagueSeasonList(league, allSeasons) : allSeasons), [allSeasons, league]);
  // GameSummary自体にはseasonが無いため、どのシーズンの取得結果かをここで付けておく。useJsonDataは
  // 依存（season）が変わっても新しい取得が終わるまで古いdataを保持するため、その間に走る副作用が
  // 旧シーズンのsummariesを新シーズンのものと取り違えないよう、副作用側でsummariesSeasonを照合する
  const { data: summariesTagged, loading: summariesLoading } = useJsonData(
    () => fetchGameSummaries(season, league).then((list) => ({ season, list })),
    [season, league],
  );
  const summaries = summariesTagged?.list ?? null;
  const summariesSeason = summariesTagged?.season;
  const { data: schedule, loading: scheduleLoading } = useJsonData(() => fetchSchedule(season, league), [season, league]);
  // ヘッダーの地区順位・全体順位表示用（既存の順位表ページと同じstandings-history.jsonを再利用）
  const { data: standingsHistory } = useJsonData(() => fetchStandingsHistory(season, league), [season, league]);
  // シチュエーション別フィルタの「対勝率別」用（対戦相手のその試合時点までの勝率が必要）
  // 最新勝率（teams.json）も添える（設計書450章。絞り込みとシチュエーション別成績で両方の条件を選べるように）
  const opponentRecords = useMemo(() => (summaries ? buildOpponentRecords(summaries, teams) : undefined), [summaries, teams]);
  // シチュエーション別の「バイウィーク」の区切り（条件別順位表と同じ材料＝試合の概要＋結果だけの試合＋これからの試合の日付。設計書519・520章）
  const biweekPeriods = useMemo(() => leagueBiweekPeriods(summaries, schedule), [summaries, schedule]);
  // 対戦相手別・Q別タブの詳細フィルタ（選手スタッツタブと同じ軸。試合を絞ってから今の集計に渡す。DESIGN.md 517章）
  const tabFilterCtx = { season, league, opponentRecords, divisionHistory, opponentDivisions: opponentDivisionChoices(divisionHistory, season, league) };
  const opponentSplitSituational = useTabSituationalFilter(pk("opponentSplitSituationalFilter"), tabFilterCtx);
  const quarterSituational = useTabSituationalFilter(pk("quarterSituationalFilter"), tabFilterCtx);

  // 「ショットチャート」専用の詳細フィルタ（試合種別・Q別/前後半とともに、シチュエーション別成績とは独立して持つ）
  const [teamShotChartFilter, setTeamShotChartFilter] = usePageState<SituationalFilter>(pk("teamShotChartFilter"), { range: { kind: "all" } });
  const { coverage, loading: coverageLoading } = useSeasonCoverage(season);
  const pbpSupported = isPbpSupported(coverage);

  const [storedTab, setTabState] = usePageState<DetailTab>(pk("tab"), "overview");
  // B.ONE で見られないタブが残っているときは概要にする（タブのボタンには理由を出す）
  const tab: DetailTab = league === "one" && ONE_TEAM_DETAIL_TAB_REASONS[storedTab] ? "overview" : storedTab;
  // 順位バッジを出すのは「通算成績」「クラブレコード」タブだけ。そのタブを開いたときに読み、一度読んだら他のタブへ移っても保持する
  const [leagueRankingsWanted, setLeagueRankingsWanted] = useState(false);
  if (!leagueRankingsWanted && (tab === "career" || tab === "clubRecord")) setLeagueRankingsWanted(true);
  const { data: leagueRankings } = useJsonData(
    () => (leagueRankingsWanted ? fetchLeagueTeamRankings(league) : Promise.resolve(null)),
    [leagueRankingsWanted, league],
  );
  // 「対戦成績」「ラインナップ」タブはURLにも載せる（?tab=h2h&vs=相手のID、?tab=lineups。DESIGN.md 185章・207章）。そのURLを開いたときはこのタブから始める
  const [urlTab, setUrlTab] = useUrlState(enumParam<"" | "h2h" | "lineups">("tab", ["", "h2h", "lineups"], ""), "");
  const setTab = (next: DetailTab) => {
    setTabState(next);
    setUrlTab(next === "headToHead" ? "h2h" : next === "lineups" ? "lineups" : "");
  };
  useEffect(() => {
    if (urlTab === "h2h") setTabState("headToHead");
    if (urlTab === "lineups") setTabState("lineups");
    // 開いたときのURLだけを見る
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // 「シーズン別成績」のカテゴリ切り替え（Phase H3①）。トラディショナル/アドバンスド/Misc/
  // スコアリングの4タブは既存の選手スタッツ/日程結果タブと同じSEASON_BOX_TABS/SeasonBoxTabKeyを
  // 再利用するが、列自体はTeamSummary（seasonHistory）＋TeamGameLog（careerData、Misc用）から
  // 直接組み立てる専用の列定義（TEAM_SEASON_*_COLUMNS）を使う（DESIGN.md参照）
  const [seasonBoxTab, setSeasonBoxTab] = usePageState<
    SeasonBoxTabKey | "shooting" | "forcedTurnovers" | "foreignPlayers" | "scoringComposition" | "periods" | "timeToShot" | "streaks"
  >(pk("seasonBoxTab"), "traditional");
  // On-Court Foreign・Scoring % のシーズン別推移（DESIGN.md 141章）: 規定の上限人数
  const seasonShareTab = seasonBoxTab === "foreignPlayers" || seasonBoxTab === "scoringComposition";
  const { data: seasonRulesForTrend } = useJsonData(
    () => (seasonShareTab || tab === "lineups" ? fetchSeasonRules() : Promise.resolve(null)),
    [seasonShareTab || tab === "lineups"],
  );
  // よく使われるラインナップのオンザコート別の合計で選んだ行（人数、集計外は null、未選択は undefined）。一覧をその人数の組だけに絞る
  // 選んだときのチーム・シーズンも持ち、別のチーム・シーズンに移ったら（同じ画面のまま切り替わっても）絞り込みを外す
  const [lineupOcFilterState, setLineupOcFilterState] = usePageState<{ teamId: string; season: string; count: number | null } | null>(pk("lineupOcFilter"), null);
  // オンザコート別の合計の条件（試合区分・区間・合計／1試合平均。DESIGN.md 256章の段階3）。初期値は今までと同じ「合算・試合全体・合計」
  const [lineupOcGameType, setLineupOcGameType] = usePageState<SeasonGameTypeFilter>(pk("lineupOcGameType"), "both");
  const [lineupOcPeriod, setLineupOcPeriod] = usePageState<PeriodRangeValue>(pk("lineupOcPeriod"), "all");
  const [lineupOcDisplay, setLineupOcDisplay] = usePageState<SeasonDisplayMode>(pk("lineupOcDisplay"), "perGame");
  // オンザコート別・よく使われるラインナップ・スタメンの全パターンの詳細フィルタ（選手スタッツタブと同じ項目。試合を絞ってから、今までどおり試合ごとの記録を足し直す）
  const [lineupSituationalFilter, setLineupSituationalFilter] = usePageState<SituationalFilter>(pk("lineupSituationalFilter"), { range: { kind: "all" } });
  const { source: lineupPeriodSource, loading: lineupPeriodLoading } = useTeamPeriodSource(season, tab === "lineups", league);
  // 5人組ごとの数字を条件別に出す材料（出場区間ごとの数え上げ。全シーズン。372章で 2016-17〜2019-20 も）。ラインナップ検索と共有する
  const lineupStintsSupported = pbpSupported;
  const {
    data: lineupStintsRaw,
    loading: lineupStintsLoading,
    error: lineupStintsError,
  } = useJsonData<TeamStintsFile | null>(
    () => (tab === "lineups" && lineupStintsSupported && teamId ? fetchTeamStints(season, teamId, league) : Promise.resolve(null)),
    [tab === "lineups", lineupStintsSupported, season, teamId, league],
  );
  const lineupStints = lineupStintsRaw && lineupStintsRaw.season === season && lineupStintsRaw.teamId === teamId ? lineupStintsRaw : null;
  const lineupOcFilter =
    lineupOcFilterState && lineupOcFilterState.teamId === teamId && lineupOcFilterState.season === season ? lineupOcFilterState.count : undefined;
  const setLineupOcFilter = (count: number | null | undefined) =>
    setLineupOcFilterState(count === undefined || !teamId ? null : { teamId, season, count });

  // 「通算成績」タブ（Phase TF）: 個人詳細ページのcareerDataと同じパターンで、このチームが
  // 存在する全シーズン分のTeamGameLogをタブを開いたときだけ遅延取得する
  const [careerData, setCareerData] = useState<{ season: string; logs: TeamGameLog[] }[] | null>(null);
  const [careerLoading, setCareerLoading] = useState(false);
  const [careerError, setCareerError] = useState<string | null>(null);
  // 取得を始めたクラブのteamId（取得前はnull）。/teams/:teamId は同じ部品が使い回されるため、
  // 「取得済みかどうか」だけでなくどのクラブの分かを持ち、クラブが変わったら読み直す
  const careerFetchTeamIdRef = useRef<string | null>(null);
  const [careerGameTypeFilter, setCareerGameTypeFilter] = usePageState<SeasonGameTypeFilter>(pk("careerGameTypeFilter"), "regular");

  // 別クラブへ移ったら前のクラブの試合ログを捨てる（残すと通算成績・クラブレコード等に前のクラブの値が出る）
  // リーグを切り替えたときも同じ（同じクラブでも B.PREMIER と B.ONE で数える季が違う。DESIGN.md 506-14章）
  useEffect(() => {
    careerFetchTeamIdRef.current = null;
    setCareerData(null);
    setCareerError(null);
    setCareerLoading(false);
  }, [teamId, league]);

  useEffect(() => {
    if (
      (tab !== "teamStats" && tab !== "career" && tab !== "clubRecord" && tab !== "compare") ||
      !teamId ||
      !seasons ||
      careerFetchTeamIdRef.current === `${league}:${teamId}`
    )
      return;
    const fetchTeamId = teamId;
    const fetchKey = `${league}:${teamId}`;
    careerFetchTeamIdRef.current = fetchKey;
    setCareerLoading(true);
    setCareerError(null);
    // B.ONE は旧B2 のシーズン（ONE_DATA_SEASONS）も読む（比較タブ・通算で旧B2 の季を選べるように。506-7章）
    const careerSeasons = league === "one" ? ONE_DATA_SEASONS.map((season) => ({ season })) : seasons;
    Promise.all(
      careerSeasons.map(async (s) => {
        try {
          const logs = await fetchTeamGameLogs(s.season, fetchTeamId, league);
          return { season: s.season, logs };
        } catch {
          return { season: s.season, logs: [] as TeamGameLog[] };
        }
      }),
    )
      // 取得中に別クラブへ移った場合、前のクラブの結果は捨てる
      .then((results) => {
        if (careerFetchTeamIdRef.current === fetchKey) setCareerData(results.filter((r) => r.logs.length > 0));
      })
      .catch(() => {
        if (careerFetchTeamIdRef.current === fetchKey) setCareerError("通算成績の取得に失敗しました");
      })
      .finally(() => {
        if (careerFetchTeamIdRef.current === fetchKey) setCareerLoading(false);
      });
  }, [tab, teamId, seasons, league]);

  // 「シーズン別成績」Miscタブ用（Phase H3①）。シーズンごとにレギュラーシーズンの
  // TeamGameLogだけを合算する（careerDataは「チームスタッツ」タブで通算成績等と同じものを取得済みのため追加取得なし）
  const teamSeasonMiscBySeason = useMemo(
    () =>
      new Map(
        (careerData ?? []).map((cd) => [
          cd.season,
          withGameFlow(withNoFlow(withPaint(sumTeamSeasonMisc(cd.logs), summarizePaintLogs(filterByGameType(cd.logs, "regular"))), noFlowTotalsOf(filterByGameType(cd.logs, "regular"))), sumGameFlow(filterByGameType(cd.logs, "regular"))),
        ]),
      ),
    [careerData],
  );

  // Scoring % のシーズン別推移の FG試投構成（2026-09-27）。teams.json にペイント内外の試投数が無いため、レギュラーシーズンの試合ログを合計する
  const teamSeasonFgaBySeason = useMemo(
    () =>
      careerData
        ? new Map(
            careerData.map((cd) => {
              const logs = filterByGameType(cd.logs, "regular");
              const t = sumTeamGameLogs(logs);
              return [
                cd.season,
                {
                  own: fgaShare({ games: logs.length, tpa: t.tpa, mid2a: t.mid2a, paint2a: t.paint2a }),
                  opponent: fgaShare({ games: logs.length, tpa: t.oppTpa, mid2a: t.oppMid2a, paint2a: t.oppPaint2a }),
                },
              ] as const;
            }),
          )
        : null,
    [careerData],
  );

  // アシストの有無（Scoring % のシーズン別推移）: シーズンごとのレギュラーシーズンの試合ログの合計
  const teamSeasonLogTotals = useMemo(
    () =>
      careerData
        ? new Map(
            careerData.map((cd) => {
              const logs = filterByGameType(cd.logs, "regular");
              return [cd.season, { games: logs.length, totals: sumTeamGameLogs(logs) }] as const;
            }),
          )
        : null,
    [careerData],
  );

  const careerFilteredLogs = useMemo(
    () => (careerData ? filterByGameType(careerData.flatMap((cd) => cd.logs), careerGameTypeFilter) : []),
    [careerData, careerGameTypeFilter],
  );
  const careerTotals = useMemo(() => buildTeamCareerTotals(careerFilteredLogs), [careerFilteredLogs]);
  const careerLongestWinStreak = useMemo(() => longestWinStreak(careerFilteredLogs), [careerFilteredLogs]);

  // 「クラブレコード」タブ（Phase TG）: 「通算成績」タブと同じcareerData・careerGameTypeFilter
  // を共有する（個人詳細ページのキャリアハイ/通算成績タブが1つのトグルを共有するのと同じ方針）
  const [expandedClubRecordTieCards, setExpandedClubRecordTieCards] = usePageState<Set<string>>(pk("expandedClubRecordTieCards"), new Set());
  const toggleClubRecordTieCard = (key: string) => {
    setExpandedClubRecordTieCards((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // クラブレコードの項目名クリックで展開するトップ10（Batch 3、2026-09-16）の開閉状態。
  // 既存の「他◯試合」展開（expandedClubRecordTieCards、同値タイの他試合展開）とは別の動線
  const [expandedTopNRecordCards, setExpandedTopNRecordCards] = usePageState<Set<string>>(
    pk("expandedTopNRecordCards"),
    () => new Set(),
  );
  const toggleTopNRecordCard = (key: string) => {
    setExpandedTopNRecordCards((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const clubRecordAllGames = useMemo<TeamRecordGame[]>(() => {
    if (!careerData) return [];
    return filterByGameType(
      careerData.flatMap((cd) => cd.logs.map((g) => ({ ...g, season: cd.season }))),
      careerGameTypeFilter,
    );
  }, [careerData, careerGameTypeFilter]);

  const clubRecords = useMemo(() => {
    return TEAM_RECORD_STATS.map((def) => {
      const pool = def.filter ? clubRecordAllGames.filter(def.filter) : clubRecordAllGames;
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
      ): r is TeamRecordDef & {
        game: TeamRecordGame;
        otherGames: TeamRecordGame[];
        topEntries: TopRecordEntry<TeamRecordGame>[];
        display: string;
      } => r !== null,
    );
  }, [clubRecordAllGames]);

  // クラブワーストのトップ◯展開（Batch 3拡張、2026-09-16）: oppPts/TOV/PF
  // （lowerIsBetter: true、「多い方が悪い」項目）はワースト方向がMAXになるため、
  // 展開件数もトップ10ではなくトップ5にする（ユーザー指定）
  const clubWorsts = useMemo(() => {
    return TEAM_RECORD_STATS.filter((def) => def.worstEligible !== false)
      .map((def) => {
        const pool = def.filter ? clubRecordAllGames.filter(def.filter) : clubRecordAllGames;
        let worstValue: number | null = null;
        for (const g of pool) {
          const v = def.value(g);
          if (worstValue === null || (def.lowerIsBetter ? v > worstValue : v < worstValue)) worstValue = v;
        }
        if (worstValue === null) return null;
        const matches = sortTiedGames(pool.filter((g) => def.value(g) === worstValue), def.fraction);
        const [game, ...otherGames] = matches;
        const topEntries = computeTopRecordEntries(
          pool,
          def.value,
          !(def.lowerIsBetter ?? false),
          def.lowerIsBetter ? TOP_RECORD_WORST_BAD_N : undefined,
        );
        return { ...def, game, otherGames, topEntries, display: def.format ? def.format(worstValue) : String(worstValue) };
      })
      .filter(
        (
          r,
        ): r is TeamRecordDef & {
          game: TeamRecordGame;
          otherGames: TeamRecordGame[];
          topEntries: TopRecordEntry<TeamRecordGame>[];
          display: string;
        } => r !== null,
      );
  }, [clubRecordAllGames]);

  // 「被記録」（Phase H8）: 「対戦相手の多かった試合」＝TEAM_AGAINST_RECORD_STATS（TeamGameLogの
  // opponent*フィールド）についても最大値を求める。clubRecordsと同じロジックだが対象defsが異なる。
  // トップ◯展開（Batch 3拡張、2026-09-16）も同じベスト方向（MAX）でトップ10まで対象にする
  const clubAgainstRecords = useMemo(() => {
    return TEAM_AGAINST_RECORD_STATS.map((def) => {
      const pool = def.filter ? clubRecordAllGames.filter(def.filter) : clubRecordAllGames;
      let bestValue: number | null = null;
      for (const g of pool) {
        const v = def.value(g);
        if (bestValue === null || v > bestValue) bestValue = v;
      }
      if (bestValue === null) return null;
      const matches = sortTiedGames(pool.filter((g) => def.value(g) === bestValue), def.fraction);
      const [game, ...otherGames] = matches;
      const topEntries =
        def.topNEligible === false ? [] : computeTopRecordEntries(pool, def.value, false, undefined, attemptsFirst(def.fraction));
      return { ...def, game, otherGames, topEntries, display: def.format ? def.format(bestValue) : String(bestValue) };
    }).filter(
      (
        r,
      ): r is TeamRecordDef & {
        game: TeamRecordGame;
        otherGames: TeamRecordGame[];
        topEntries: TopRecordEntry<TeamRecordGame>[];
        display: string;
      } => r !== null,
    );
  }, [clubRecordAllGames]);

  // 最大得点差勝利・最大得点差敗戦（1試合。ランキングの「得失点差」と同じ値〔TEAM_MARGIN_DEF〕）。試合区分の選択に従う。
  // 試合ログだけから出すので、結果だけの試合（スコアはあるがボックススコアが無い試合・不戦勝）は入らない（他のクラブレコードと同じ）。
  // シーズン記録のワーストの「レギュラーシーズンが終わったシーズンだけ」は数を数える記録向けなので、1試合の記録には当てはめない
  const clubMarginRecords = useMemo(() => {
    const build = (kind: "win" | "loss") => {
      const pool = clubRecordAllGames.filter((g) => (kind === "win" ? TEAM_MARGIN_DEF.value(g) > 0 : TEAM_MARGIN_DEF.value(g) < 0));
      if (pool.length === 0) return null;
      const values = pool.map((g) => TEAM_MARGIN_DEF.value(g));
      const best = kind === "win" ? Math.max(...values) : Math.min(...values);
      const [game, ...otherGames] = sortTiedGames(pool.filter((g) => TEAM_MARGIN_DEF.value(g) === best));
      const topEntries = computeTopRecordEntries(pool, TEAM_MARGIN_DEF.value, kind === "loss");
      return { game: game!, otherGames, topEntries, display: formatTeamRecordValue("margin", best) };
    };
    return { win: build("win"), loss: build("loss") };
  }, [clubRecordAllGames]);

  // シーズン単位の特殊集計（最多勝利数・最多連勝）。既存のlongestWinStreak()をシーズンごとの
  // 試合ログに絞って呼ぶだけで「シーズン内」の記録になる（シーズンをまたいだ通算成績タブの
  // 最多連勝＝careerLongestWinStreakとは別の値）
  const clubSeasonAggregates = useMemo<TeamSeasonSpecialAggregate[]>(() => {
    if (!careerData) return [];
    return careerData
      .map((cd) => {
        const filtered = filterByGameType(cd.logs, careerGameTypeFilter);
        return { season: cd.season, wins: filtered.filter((g) => g.win).length, streak: longestWinStreak(filtered), games: filtered.length };
      })
      .filter((s) => s.games > 0);
  }, [careerData, careerGameTypeFilter]);

  const mostWinsSeasonRecord = useMemo(
    () => bestTeamSeasonRecord(clubSeasonAggregates, (a) => a.wins),
    [clubSeasonAggregates],
  );

  // シーズン記録のワースト側（最少勝利数・最多敗戦数・最低勝率）。レギュラーシーズンだけで、
  // レギュラーシーズンの全試合が終わったシーズンだけを対象にする（ベスト側は進行中のシーズンも含めたまま）。
  // 最少勝利数・最多敗戦数は、試合数のそろわないシーズン（SHORTENED_REGULAR_SEASONS）を外す。
  // 最多連敗（と最多連勝）のトップ10は、進行中のシーズンも含め、続いている連続は「継続中」と書く（全試合が終わったかは「継続中」の判定に使う）
  const seasonNames = useMemo(() => (seasons ? seasons.map((s) => s.season) : null), [seasons]);
  const streaksTabOpen = tab === "teamStats" && seasonBoxTab === "streaks";
  const completedRegularSeasons = useCompletedRegularSeasons(seasonNames, tab === "clubRecord" || streaksTabOpen, league);
  // 連勝・連敗には、結果だけの試合（不戦勝など。試合の記録は無いが勝敗はある）も数える（順位表・チームスタッツの「シーズン記録」と同じ。DESIGN.md 261章）
  const resultOnlyBySeason = useResultOnlyBySeason(seasonNames, tab === "clubRecord" || streaksTabOpen, league);
  const clubSeasonWorsts = useMemo(() => {
    if (!careerData || !completedRegularSeasons) return null;
    const all = careerData
      .filter((cd) => completedRegularSeasons.has(cd.season))
      .map((cd) => {
        const regular = filterByGameType(cd.logs, "regular");
        const wins = regular.filter((g) => g.win).length;
        return { season: cd.season, wins, losses: regular.length - wins, games: regular.length };
      })
      .filter((a) => a.games > 0);
    const counted = all.filter((a) => !SHORTENED_REGULAR_SEASONS.includes(a.season));
    return {
      fewestWins: bestTeamSeasonRecord(counted, (a) => a.wins, true),
      mostLosses: bestTeamSeasonRecord(counted, (a) => a.losses),
      // 同じ値かは勝利数÷試合数の値そのもので比べる（表示が同じ .083 でも値が違えば別）
      lowestWinPct: bestTeamSeasonRecord(all, (a) => a.wins / a.games, true),
    };
  }, [careerData, completedRegularSeasons]);

  // 最多連勝・最多連敗のトップ10（シーズン内・2連以上。連勝は試合区分の選択に従い、連敗はレギュラーシーズンだけ）。
  // 続いている連続（シーズンの最後の試合まで続き、そのシーズンがまだ終わっていない）は終わりを「継続中」にする。
  // 試合区分がレギュラーシーズンのときは、レギュラーシーズンの全試合が終わっていれば続いていない扱い（7・8月のオフも続いていない）
  const streakRows = useMemo(() => {
    if (!careerData) return null;
    const offseason = isOffseasonMonth();
    const running = (season: string, selection: SeasonGameTypeFilter) =>
      !offseason && !isPastSeason(season) && !(selection === "regular" && !!completedRegularSeasons?.has(season));
    const logsOf = (cd: { season: string; logs: TeamGameLog[] }, selection: SeasonGameTypeFilter) =>
      filterByGameType(
        [...cd.logs, ...resultOnlyLogsForTeam(resultOnlyBySeason?.get(cd.season), teamId ?? "", new Set(cd.logs.map((l) => l.scheduleKey)))],
        selection,
      );
    const runsOf = (kind: "win" | "loss", selection: SeasonGameTypeFilter): StreakRun<TeamGameLog>[] =>
      careerData.flatMap((cd) => streakRunsOfSeason(cd.season, logsOf(cd, selection), kind, running(cd.season, selection)));
    return {
      win: rankStreakRuns(runsOf("win", careerGameTypeFilter)),
      loss: careerGameTypeFilter === "regular" ? rankStreakRuns(runsOf("loss", "regular")) : [],
    };
  }, [careerData, careerGameTypeFilter, completedRegularSeasons, resultOnlyBySeason, teamId]);

  // 歴代クラブ横断順位（Phase H7）: leagueRankingsは[gameType][statKey][teamId]のルックアップ構造
  // （scripts/aggregate-league-rankings.ts参照）。「通算成績」「クラブレコード」タブは同じ
  // careerGameTypeFilterを共有しているため、gameTypeの取り違えが起きない
  const careerRank = (statKey: string): LeagueTeamRankEntry | undefined =>
    teamId ? leagueRankings?.career[careerGameTypeFilter]?.[statKey]?.[teamId] : undefined;
  const clubRecordRank = (statKey: string): LeagueTeamRankEntry | undefined =>
    teamId ? leagueRankings?.clubRecord[careerGameTypeFilter]?.[statKey]?.[teamId] : undefined;
  const seasonSpecialRank = (statKey: "wins" | "streak"): LeagueTeamRankEntry | undefined =>
    teamId ? leagueRankings?.seasonSpecial[careerGameTypeFilter]?.[statKey]?.[teamId] : undefined;

  // 「比較」タブ（Phase TH）: 個人詳細ページの比較タブと同じ構成をチーム版に転用したもの。
  // careerData（通算成績/クラブレコードタブと共有、全シーズン分のTeamGameLog）から
  // スロットごとに選んだシーズンの試合ログを取り出し、シチュエーション別フィルタで絞り込む。
  // 自チーム/opp/+/-トグル・トラディショナル/アドバンスド/Misc/スコアリングのカテゴリタブは
  // 「日程結果」タブと同じCOLUMNS_BY_TAB/buildTeamGameBoxTotals系を再利用する
  const [compareSlots, setCompareSlots] = usePageState<[TeamCompareSlotState, TeamCompareSlotState]>(pk("compareSlots"), () =>
    defaultTeamCompareSlots(season),
  );
  // usePageStateで復元した直後の値を、このチームの初回マウント時に上書きしてしまわないよう
  // スキップする（src/lib/pageStateCache.ts参照）。実際にチームが変わった2回目以降の発火では
  // 通常通りリセットする
  const skipFirstCompareSlotsReset = useSkipFirstEffectRun(teamId);
  useEffect(() => {
    if (skipFirstCompareSlotsReset()) return;
    setCompareSlots(defaultTeamCompareSlots(season));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teamId]);
  const [comparePerspective, setComparePerspective] = usePageState<TeamPerspective>(pk("comparePerspective"), "own");
  const [compareGameType, setCompareGameType] = usePageState<SeasonGameTypeFilter>(pk("compareGameType"), "regular");
  const [compareTab, setCompareTab] = usePageState<BoxscoreTabKey>(pk("compareTab"), "traditional");

  // 各スロットの「対勝率別」フィルタ用（対戦相手のその試合時点までの勝率が必要）。
  // スロットごとに異なるシーズンを選べるため、個人詳細ページの比較タブと同様、
  // 配列化せず2つ個別にuseJsonDataを呼ぶ。「比較」タブを開いている間だけ取得する
  const { data: compareSummaries0 } = useJsonData(
    () => (tab === "compare" && compareSlots[0].season ? fetchGameSummaries(compareSlots[0].season, league) : Promise.resolve(null)),
    [tab, compareSlots[0].season, league],
  );
  const { data: compareSummaries1 } = useJsonData(
    () => (tab === "compare" && compareSlots[1].season ? fetchGameSummaries(compareSlots[1].season, league) : Promise.resolve(null)),
    [tab, compareSlots[1].season, league],
  );
  const compareOpponentRecords = [
    useOpponentRecords(compareSummaries0, compareSlots[0].season, league),
    useOpponentRecords(compareSummaries1, compareSlots[1].season, league),
  ];

  // トラディショナル/アドバンスド/Misc/スコアリングの全列（PTSOFFTO・DUNK・被アシスト内訳・
  // ライブ/デッドTOV・ペイント内外分割等）を出すには、シーズン集計済みのTeamGameLogだけでは
  // 足りず生データ（StoredGame）・Yahoo PBPが必要（「日程結果」タブ・DESIGN.md 64章と同じ理由）。
  // スロットが選んだシーズン単位でまとめて取得し（situational filterでの絞り込みは
  // クライアント側で行うため、フィルタを変えるたびの再取得は発生しない）、scheduleKeyで
  // 一意なので両スロットのキャッシュを共有する
  const compareRawGamesRequestedRef = useRef<Set<string>>(new Set());
  const [compareRawGames, setCompareRawGames] = useState<Map<string, StoredGame>>(new Map());
  const [compareRawGamesLoading, setCompareRawGamesLoading] = useState(false);
  const compareYahooPbpRequestedRef = useRef<Set<string>>(new Set());
  const [compareYahooPbp, setCompareYahooPbp] = useState<Map<string, YahooGamePbp>>(new Map());
  const [compareYahooPbpLoading, setCompareYahooPbpLoading] = useState(false);

  useEffect(() => {
    compareRawGamesRequestedRef.current = new Set();
    setCompareRawGames(new Map());
    compareYahooPbpRequestedRef.current = new Set();
    setCompareYahooPbp(new Map());
  }, [teamId, league]);

  useEffect(() => {
    if (tab !== "compare" || !careerData) return;
    const pairs: { season: string; scheduleKey: string }[] = [];
    for (const slot of compareSlots) {
      if (!slot.season || slot.league) continue;
      const logs = careerData.find((cd) => cd.season === slot.season)?.logs ?? [];
      for (const g of logs) {
        if (g.min > 0 && !compareRawGamesRequestedRef.current.has(g.scheduleKey)) {
          pairs.push({ season: slot.season, scheduleKey: g.scheduleKey });
        }
      }
    }
    const needed = [...new Map(pairs.map((p) => [p.scheduleKey, p])).values()];
    if (needed.length === 0) return;
    for (const p of needed) compareRawGamesRequestedRef.current.add(p.scheduleKey);
    setCompareRawGamesLoading(true);
    Promise.all(
      needed.map(async ({ season: s, scheduleKey }) => {
        try {
          return [scheduleKey, await fetchGame(s, scheduleKey, league)] as const;
        } catch {
          return null;
        }
      }),
    )
      .then((results) => {
        setCompareRawGames((prev) => {
          const next = new Map(prev);
          for (const r of results) if (r) next.set(r[0], r[1]);
          return next;
        });
      })
      .finally(() => setCompareRawGamesLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, careerData, compareSlots[0].season, compareSlots[1].season, league]);

  useEffect(() => {
    if (tab !== "compare" || !careerData || !seasons) return;
    const pairs: { season: string; scheduleKey: string }[] = [];
    for (const slot of compareSlots) {
      if (!slot.season || slot.league) continue;
      if (league !== "premier" || !(seasons.find((s) => s.season === slot.season)?.yahooPbp ?? false)) continue;
      const logs = careerData.find((cd) => cd.season === slot.season)?.logs ?? [];
      for (const g of logs) {
        if (g.min > 0 && !compareYahooPbpRequestedRef.current.has(g.scheduleKey)) {
          pairs.push({ season: slot.season, scheduleKey: g.scheduleKey });
        }
      }
    }
    const needed = [...new Map(pairs.map((p) => [p.scheduleKey, p])).values()];
    if (needed.length === 0) return;
    for (const p of needed) compareYahooPbpRequestedRef.current.add(p.scheduleKey);
    setCompareYahooPbpLoading(true);
    Promise.all(
      needed.map(async ({ season: s, scheduleKey }) => {
        try {
          return [scheduleKey, await fetchYahooGamePbp(s, scheduleKey, league)] as const;
        } catch {
          return null;
        }
      }),
    )
      .then((results) => {
        setCompareYahooPbp((prev) => {
          const next = new Map(prev);
          for (const r of results) if (r && r[1]) next.set(r[0], r[1]);
          return next;
        });
      })
      .finally(() => setCompareYahooPbpLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, careerData, seasons, compareSlots[0].season, compareSlots[1].season, league]);


  // 「リーグ平均」を選んだ枠の値: 枠の条件（シーズン・試合区分・絞り込み）で絞った全チームの集計から、全チームスタッツと同じ部品で出す。枠は2つで固定なので2つ呼ぶ
  const compareLeague0 = useLeagueCompareRow({ season: compareSlots[0].season, gameType: compareGameType, perspective: comparePerspective, filter: compareSlots[0].filter, cat: compareTab, enabled: tab === "compare" && !!compareSlots[0].league, league });
  const compareLeague1 = useLeagueCompareRow({ season: compareSlots[1].season, gameType: compareGameType, perspective: comparePerspective, filter: compareSlots[1].filter, cat: compareTab, enabled: tab === "compare" && !!compareSlots[1].league, league });
  const compareLeagueRows = [compareLeague0, compareLeague1] as const;
  const compareDataLoading = compareRawGamesLoading || compareYahooPbpLoading || compareLeagueRows.some((r) => r.status === "loading");


  // 結果だけの試合（228章）。枠のシーズンが2つあるので2つ呼ぶ（G の勝敗の横の「※」の説明用。取得に失敗しても比較は止めない）
  const loadResultOnly = (slot: TeamCompareSlotState) =>
    tab === "compare" && slot.season && !slot.league
      ? fetchSchedule(slot.season, league)
          .then((file) => ({ season: slot.season, entries: file.resultOnlyGames ?? [] }))
          .catch(() => ({ season: slot.season, entries: [] as ResultOnlyGameEntry[] }))
      : Promise.resolve(null);
  const compareResultOnly0 = useJsonData(() => loadResultOnly(compareSlots[0]), [tab, compareSlots[0].league, compareSlots[0].season, league]);
  const compareResultOnly1 = useJsonData(() => loadResultOnly(compareSlots[1]), [tab, compareSlots[1].league, compareSlots[1].season, league]);
  const compareResultOnlyFiles = [compareResultOnly0.data, compareResultOnly1.data] as const;

  const compareRows: ComparisonRow<TeamCompareColumnData>[] = useMemo(() => {
    return ([0, 1] as const)
      .map((i): ComparisonRow<TeamCompareColumnData> | null => {
        const slot = compareSlots[i];
        if (slot.league) {
          const state = compareLeagueRows[i];
          if (!slot.season || state.status !== "ready") return null;
          return {
            item: {
              key: `slot${i}`,
              label: LEAGUE_TEAM_NAME,
              boxTotals: {} as TeamCompareColumnData["boxTotals"],
              gamesCount: state.override.row.gamesPlayed,
              isLeague: true,
              override: state.override,
            },
            season: slot.season,
          };
        }
        if (!slot.season || !careerData) return null;
        const logs = careerData.find((cd) => cd.season === slot.season)?.logs;
        if (!logs) return null;
        const gameTypeScoped = filterByGameType(logs, compareGameType);
        const filtered = filterGameLogs(
          gameTypeScoped,
          { ...slot.filter, includePlayoffs: true },
          compareOpponentRecords[i],
          divisionHistory,
          slot.season,
          () => teamId,
          league,
        );
        const entries = filtered
          .map((g) => {
            const game = compareRawGames.get(g.scheduleKey);
            return game ? { game, isHome: g.isHome } : null;
          })
          .filter((e): e is { game: StoredGame; isHome: boolean } => e !== null);
        if (entries.length === 0) return null;
        // B.ONE にはスポーツナビの記録が無い（seasons.json は B.PREMIER の一覧なので使わない）
        const shotChartSupported = league === "premier" && seasons?.find((s) => s.season === slot.season)?.coverage === "full";
        const yahooPbpSupported = league === "premier" && (seasons?.find((s) => s.season === slot.season)?.yahooPbp ?? false);
        const yahooTurnoversByScheduleKey = new Map(
          entries.map(({ game }) => [game.scheduleKey, compareYahooPbp.get(game.scheduleKey)?.turnovers ?? []]),
        );
        const boxTotals = buildTeamMultiGameBoxTotals(entries, yahooTurnoversByScheduleKey, shotChartSupported, yahooPbpSupported);
        if (!boxTotals) return null;
        return {
          item: {
            key: `slot${i}`,
            label: describeTeamSituationalFilter(slot.filter),
            boxTotals,
            gamesCount: entries.length,
            // G（entries＝生データのある試合）と同じ試合の勝敗
            record: recordOfLogs(filtered.filter((g) => compareRawGames.has(g.scheduleKey))),
            // 全チームスタッツと同じ式で出す項目（FTR・OR%・ベンチ得点・登録区分別得点・得点の割合など）の元。絞り込み後の試合ログの合計
            logTotals: { totals: sumTeamGameLogs(filtered), games: filtered.length },
            resultOnlyNote: resultOnlyCompareNote(
              compareResultOnlyFiles[i]?.season === slot.season ? compareResultOnlyFiles[i]!.entries : null,
              teamId ?? "",
              compareGameType,
              recordOfLogs(filtered.filter((g) => compareRawGames.has(g.scheduleKey))),
              isDefaultFilter(slot.filter),
            ),
          },
          season: slot.season,
        };
      })
      .filter((r): r is ComparisonRow<TeamCompareColumnData> => r !== null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compareSlots, careerData, compareGameType, compareOpponentRecords, compareRawGames, compareYahooPbp, seasons, teamId, divisionHistory, compareLeague0, compareLeague1, comparePerspective, compareTab, compareResultOnly0.data, compareResultOnly1.data, league]);

  // 「チームスタッツ」タブの「シチュエーション別成績」（チーム版）専用の自チーム/opp/+/-トグル・Q別/前後半トグル。
  // 「ショットチャート」のQ別/前後半（teamShotChartPeriod）とは独立して持つ（旧・概要タブの選択シーズン集計表と
  // 共有していた絞り込みは、集計表を削除した際にそれぞれ専用の状態へ分けた。DESIGN.md 118章）。
  // 「試合」選択時は追加取得不要だが、Q別/前後半選択時のみ生データを遅延取得する
  const [situationalTeamPerspective, setSituationalTeamPerspective] = usePageState<TeamPerspective>(pk("situationalTeamPerspective"), "own");
  const [situationalTeamPeriod, setSituationalTeamPeriod] = usePageState<PeriodRangeValue>(pk("situationalTeamPeriod"), "all");
  const situationalTeamPeriodOption = SEASON_PERIOD_OPTIONS.find((o) => o.value === situationalTeamPeriod);
  // 「ショットチャート」専用のQ別/前後半
  const [teamShotChartPeriod, setTeamShotChartPeriod] = usePageState<PeriodRangeValue>(pk("teamShotChartPeriod"), "all");
  // ショットはピリオド番号で絞るので、クラッチタイムは選べない（設計書375章）
  const teamShotChartPeriodOption = SEASON_PERIOD_OPTIONS_NO_CLUTCH.find((o) => o.value === teamShotChartPeriod);
  const [situationalTeamBoxTab, setSituationalTeamBoxTab] = usePageState<BoxscoreTabKey | "shooting" | "periods">(pk("situationalTeamBoxTab"), "traditional");
  // Traditional〜Scoring の区間（Q別・前後半）は、試合の生データではなくチームのピリオド別の索引から出す（全チームスタッツの区間別と同じ値。DESIGN.md 273章）。
  // Shooting（スポーツナビの記録）と Periods は今までどおり
  const situationalIndexMode =
    !!situationalTeamPeriodOption?.periods && situationalTeamBoxTab !== "shooting" && situationalTeamBoxTab !== "periods";
  const {
    source: situationalPeriodSource,
    loading: situationalPeriodLoading,
    retry: retrySituationalPeriod,
  } = useTeamPeriodSource(season, tab === "teamStats" && situationalIndexMode, league);
  // 「選手スタッツ」タブのカテゴリタブ（シューティングを含む）。シューティングタブ選択時のみ
  // teamYahooPbpの遅延取得をトリガーする必要があるため、親（このコンポーネント）で状態を持つ
  // （BoxscoreTable.tsxのactiveTab/onTabChangeと同じパターン。DESIGN.md参照）
  const [playerStatsBoxTab, setPlayerStatsBoxTab] = usePageState<SeasonBoxTabKey | "shooting" | "onoff">(pk("playerStatsBoxTab"), "traditional");
  // 「ショットチャート」専用のレギュラー/プレーオフ/合算トグル（Phase H4②）。FilterBarの
  // 試合種別は専用のteamShotChartGameTypeで持ち、詳細フィルタには常にincludePlayoffs: trueを渡した上で
  // filterByGameTypeで絞り込む（個人・チーム双方の「比較」タブと同じ設計）
  const [teamShotChartGameType, setTeamShotChartGameType] = usePageState<SeasonGameTypeFilter>(pk("teamShotChartGameType"), "regular");
  const statsRawGamesRequestedRef = useRef<Set<string>>(new Set());
  const [statsRawGames, setStatsRawGames] = useState<Map<string, StoredGame>>(new Map());
  const [statsRawGamesLoading, setStatsRawGamesLoading] = useState(false);
  // 「チーム内リーダー」（概要タブ、Phase H3②）専用のチーム全体/日本人選手限定トグル
  const [teamLeadersJpOnly, setTeamLeadersJpOnly] = usePageState(pk("teamLeadersJpOnly"), false);
  // 「チーム内リーダー」の掲載基準（出場率）。ランキングページの掲載基準スライダーと同じ部品・同じ既定値（85%）。
  // 3P%等の追加基準（試投/成功数）は項目ごとの既定値のまま（スライダーは出場率のみ）
  const [teamLeadersGamesRatio, setTeamLeadersGamesRatio] = usePageState(pk("teamLeadersGamesRatio"), MIN_GAMES_PLAYED_RATIO_FOR_RANKING);
  const [teamLeadersGamesRatioMax, setTeamLeadersGamesRatioMax] = usePageState(pk("teamLeadersGamesRatioMax"), 1);
  // 掲載基準の「◯%以上達成可能」（ランキングと同じ。初期はチェックなし。B.ONE は日程がそろうまで出さない）
  const [teamLeadersAchievableChecked, setTeamLeadersAchievable] = usePageState(pk("teamLeadersAchievable"), false);
  const teamLeadersAchievableSupported = useAchievableSupport(season, league);
  const teamLeadersAchievable = teamLeadersAchievableChecked && teamLeadersAchievableSupported;
  const { remainingByTeam: teamLeadersRemaining } = useRemainingGames(season, league, teamLeadersAchievable);
  // 「シチュエーション別成績」（チーム版）専用のレギュラー/プレーオフ/合算トグル。
  // ショットチャートのteamShotChartGameTypeとは独立（個人詳細ページの同名セクションと同じ設計）
  const [situationalTeamGameType, setSituationalTeamGameType] = usePageState<SeasonGameTypeFilter>(pk("situationalTeamGameType"), "regular");
  // 「シチュエーション別勝敗」（概要タブ、Phase H3③）専用のレギュラー/プレーオフ/合算トグル。
  // 他のシチュエーション別セクションと同じく独立した状態を持つ
  const [situationalRecordGameType, setSituationalRecordGameType] = usePageState<SeasonGameTypeFilter>(pk("situationalRecordGameType"), "regular");

  // 「シーズン別成績」（概要タブ）の平均/合計トグル。個人詳細ページのSeasonBreakdownTableと
  // 同じ仕組み（TeamSeasonBoxColumn.formatにmodeを渡す）を再利用する
  const [seasonBoxDisplayMode, setSeasonBoxDisplayMode] = usePageState<SeasonDisplayMode>(pk("seasonBoxDisplayMode"), "perGame");
  // 「シーズン別成績」の自チーム/opp/+/-トグル（Phase H8-2）。「チームスタッツ」「日程結果」
  // タブと同じTeamPerspective型・同じ3値切り替えの仕組みを再利用する
  const [seasonBoxPerspective, setSeasonBoxPerspective] = usePageState<TeamPerspective>(pk("seasonBoxPerspective"), "own");
  // 数字の下に順位を出すか（チームスタッツタブの表。最初は出す）
  const [showTeamRank, setShowTeamRank] = usePageState<boolean>(pk("showTeamRank"), true);
  // 「シチュエーション別成績」（チーム版）の平均/合計トグル
  const [situationalTeamDisplayMode, setSituationalTeamDisplayMode] = usePageState<SeasonDisplayMode>(pk("situationalTeamDisplayMode"), "perGame");
  // 「シューティング」セクション用: Q別/前後半選択時・非デフォルトフィルタ選択時のみ、
  // このチームの全試合のYahoo PBPを遅延取得する（既定の「試合」×フィルタ無しはteams.jsonの
  // shotTypesを0コストで使うため取得不要。DESIGN.md参照）
  const { supported: yahooPbpSupported } = useYahooPbpCoverage(season);
  const teamYahooPbpRequestedRef = useRef<Set<string>>(new Set());
  const [teamYahooPbp, setTeamYahooPbp] = useState<Map<string, YahooGamePbp>>(new Map());
  const [teamYahooPbpLoading, setTeamYahooPbpLoading] = useState(false);
  // スポーツナビの記録の取得が一通り終わったか（「対戦相手別」の Shooting・Forced TOV が、取得前の空の状態を0件として出さないため）
  const [teamYahooPbpDone, setTeamYahooPbpDone] = useState(false);

  // 「ショットチャート」セクション: 個人詳細ページの季集計ショットチャートと同じく、
  // 開いたときだけ生データ（PlayByPlays込み）を遅延取得する。取得自体はstatsRawGames
  // （Q別/前後半トグルと共有するキャッシュ）を再利用する
  const [teamShotChartExpanded, setTeamShotChartExpanded] = usePageState(pk("teamShotChartExpanded"), false);
  // 「よく使われるラインナップ」「アシストペア分析」の上位◯件表示/全パターン表示トグル（Batch 1・2）
  const [lineupsExpanded, setLineupsExpanded] = usePageState(pk("lineupsExpanded"), false);
  const [assistPairsExpanded, setAssistPairsExpanded] = usePageState(pk("assistPairsExpanded"), false);
  // 「シチュエーション別勝敗」（概要タブ）の延長・Q1/前半/3Q終了時点のリード状況は
  // quarterScores（試合の生データ）が必要なため、ショットチャートと同じ折りたたみ式にし、
  // 展開したときだけstatsRawGamesを取得する（DESIGN.md参照。初回表示時の通信を抑える）
  const [situationalRecordRawExpanded, setSituationalRecordRawExpanded] = usePageState(pk("situationalRecordRawExpanded"), false);
  // 保存（DESIGN.md 463章）: タブごとに1つの保存の窓で、表・グラフをチェックで選ぶ
  const situationalSaveRef = useRef<HTMLDivElement>(null);
  const playerStatsSaveRef = useRef<HTMLDivElement>(null);
  const playerStatsSaveOriginal = useRef<SeasonBoxTabKey | "shooting" | "onoff" | null>(null);
  const playerStatsSaveFilename = useRef("");
  const situationalSaveOriginal = useRef<string | null>(null);
  const situationalSaveFilename = useRef("");
  const overviewPieRef = useRef<HTMLDivElement>(null);
  const overviewRecordRef = useRef<HTMLDivElement>(null);
  const overviewLeadRef = useRef<HTMLDivElement>(null);
  const overviewLeadWasOpen = useRef<boolean | null>(null);
  // ラインナップタブの保存（オンザコート別・よく使われるラインナップ・ラインナップ検索。保存の間だけ画面外の枠に描く。DESIGN.md 483章）
  const lineupSaveRef = useRef<HTMLDivElement>(null);
  const [lineupSaveKey, setLineupSaveKey] = useState<"oc" | "common" | "starting" | "search" | null>(null);
  const [lineupSearchInfo, setLineupSearchInfo] = useState<{ selected: number; gameType: SeasonGameTypeFilter }>({ selected: 0, gameType: "regular" });
  // 「シチュエーション別勝敗」（概要タブ）「シチュエーション別成績」（チームスタッツタブ）の
  // 各グループの説明文。個人詳細ページの同名セクションと同じ「デフォルト非表示・▶説明ボタンで
  // 開閉」の仕組みをそのまま踏襲する

  // 「日程結果」タブ: 自チーム/opp/+/-トグル・レギュラー/プレーオフ/合算トグル・Q別/前後半トグル・
  // トラディショナル/アドバンスド/Misc/スコアリングのカテゴリタブ（試合詳細ページのボックススコアと
  // 全く同じCOLUMNS_BY_TAB/ColumnCtxをbuildTeamGameBoxTotals経由で再利用する。DESIGN.md参照）。
  // 「選手スタッツ」タブ（60章）と同様、このタブ専用の独立したトグル状態を持つ（「チームスタッツ」
  // タブのfilter/statsPeriodとは連動しない）。ゲーム種別トグルの既定は「合算」にし、既存の日程結果タブの
  // 見た目（予定を含む全試合表示）を変えないようにしている点が他のトグルと異なる。
  // Misc/スコアリングタブのPBPタグ集計・座標ゾーン分割はQ別/前後半に関わらず生データが必要なため、
  // このタブが開いている間は常にstatsRawGames/teamYahooPbpを取得する（0コストの高速経路は無い）
  const [scheduleTeamPerspective, setScheduleTeamPerspective] = usePageState<TeamPerspective>(pk("scheduleTeamPerspective"), "own");
  const [scheduleGameType, setScheduleGameType] = usePageState<SeasonGameTypeFilter>(pk("scheduleGameType"), "both");
  const [schedulePeriod, setSchedulePeriod] = usePageState<PeriodRangeValue>(pk("schedulePeriod"), "all");
  // 日程結果の詳細フィルタ（選手スタッツタブと同じ項目）。選んでいるときは、記録のある終わった試合だけを出す（開催予定・結果だけの試合は試合ログが無く、条件を判定できない）
  const [scheduleSituationalFilter, setScheduleSituationalFilter] = usePageState<SituationalFilter>(pk("scheduleSituationalFilter"), { range: { kind: "all" } });
  const schedulePeriodOption = SEASON_PERIOD_OPTIONS.find((o) => o.value === schedulePeriod);
  const [scheduleBoxTab, setScheduleBoxTab] = usePageState<BoxscoreTabKey | "periods">(pk("scheduleBoxTab"), "traditional");

  // 「対戦相手別」タブ: 選んだシーズンの対戦相手ごとの成績。カテゴリ・試合区分・視点・平均/合計は、このタブ専用の独立した状態を持つ
  // 「Q別」タブ（1Q〜4Q・前半・後半・延長の行別の表）専用の状態
  const [quarterGameType, setQuarterGameType] = usePageState<SeasonGameTypeFilter>(pk("quarterGameType"), "regular");
  const [quarterDisplayMode, setQuarterDisplayMode] = usePageState<SeasonDisplayMode>(pk("quarterDisplayMode"), "perGame");
  const [quarterCategory, setQuarterCategory] = usePageState<BoxscoreTabKey>(pk("quarterCategory"), "traditional");
  // Q別タブのスタッツの視点（自チーム／opp／+/-）。「Q別得失点」には効かない
  const [quarterPerspective, setQuarterPerspective] = usePageState<TeamPerspective>(pk("quarterPerspective"), "own");
  const [opponentSplitCategory, setOpponentSplitCategory] = usePageState<OpponentSplitCategory>(pk("opponentSplitCategory"), "traditional");
  const [opponentSplitGameType, setOpponentSplitGameType] = usePageState<SeasonGameTypeFilter>(pk("opponentSplitGameType"), "regular");
  const [opponentSplitPerspective, setOpponentSplitPerspective] = usePageState<TeamPerspective>(pk("opponentSplitPerspective"), "own");
  const [opponentSplitDisplayMode, setOpponentSplitDisplayMode] = usePageState<SeasonDisplayMode>(pk("opponentSplitDisplayMode"), "perGame");
  // 相手の名前を押したときは、対戦成績タブ（その相手）へ移る（対戦成績タブは ?vs= の相手を最初に選ぶ）
  const [, setHeadToHeadOpponent] = useUrlState(OPPONENT_PARAM, "");

  useEffect(() => {
    statsRawGamesRequestedRef.current = new Set();
    setStatsRawGames(new Map());
    teamYahooPbpRequestedRef.current = new Set();
    setTeamYahooPbp(new Map());
    setTeamYahooPbpDone(false);
    setTeamShotChartExpanded(false);
    setSituationalRecordRawExpanded(false);
  }, [teamId, season, league]);

  useEffect(() => {
    // 「概要」タブの「シチュエーション別勝敗」のうち延長・Q1/前半/3Q終了時点のリード状況は
    // quarterScores（試合の生データ）が無いと判定できないため、他タブと同じstatsRawGamesを
    // このタブでも取得する。ショットチャートと同じ折りたたみ式にしてあり、展開したときだけ
    // 取得する（DESIGN.md参照。初回表示時に自動で通信が走らないようにする判断）
    // 「選手スタッツ」タブの「アシストペア分析」（Batch 1）は選手個人ではなくチーム全体の
    // PlayByPlaysを必要とするため、日程結果/チームスタッツと同じstatsRawGamesをこのタブでも
    // 常時取得する（64-1章で確立済みの「Misc系の正確性を優先し0コスト経路は設けない」方針を踏襲）
    const needsRawGames =
      teamShotChartExpanded ||
      tab === "schedule" ||
      tab === "teamStats" ||
      tab === "playerStats" ||
      (tab === "overview" && situationalRecordRawExpanded);
    if ((tab !== "teamStats" && tab !== "schedule" && tab !== "overview" && tab !== "playerStats") || !needsRawGames || !gameLogs) return;
    const needed = [
      ...new Set(
        gameLogs.filter((g) => g.min > 0 && !statsRawGamesRequestedRef.current.has(g.scheduleKey)).map((g) => g.scheduleKey),
      ),
    ];
    if (needed.length === 0) return;
    for (const k of needed) statsRawGamesRequestedRef.current.add(k);
    setStatsRawGamesLoading(true);
    Promise.all(
      needed.map(async (scheduleKey) => {
        try {
          return [scheduleKey, await fetchGame(season, scheduleKey, league)] as const;
        } catch {
          return null;
        }
      }),
    )
      .then((results) => {
        setStatsRawGames((prev) => {
          const next = new Map(prev);
          for (const r of results) if (r) next.set(r[0], r[1]);
          return next;
        });
      })
      .finally(() => setStatsRawGamesLoading(false));
  }, [tab, gameLogs, season, teamShotChartExpanded, situationalRecordRawExpanded, league]);

  useEffect(() => {
    // 「チームスタッツ」タブ（シチュエーション別成績）はMiscタブの
    // LIVETOV/DEADTOV等でYahoo PBPが常に必要なため、「日程結果」タブと同じく無条件で取得する
    // （0コストの高速経路は無い。DESIGN.md参照）。「選手スタッツ」タブはシューティングタブを
    // 選んだ時だけ遅延取得する（既存のロースター候補取得と同じ「必要になってから取る」方針）
    const playerStatsNeedsShots = tab === "playerStats" && playerStatsBoxTab === "shooting";
    // 「対戦相手別」は Shooting・Forced TOV を選んだときだけ（種類別の記録が要る）
    const opponentSplitNeedsYahoo = tab === "opponentSplit" && categoryNeedsYahoo(opponentSplitCategory);
    if ((tab !== "teamStats" && tab !== "schedule" && !playerStatsNeedsShots && !opponentSplitNeedsYahoo) || !yahooPbpSupported || !gameLogs) return;
    const needed = [
      ...new Set(
        gameLogs.filter((g) => g.min > 0 && !teamYahooPbpRequestedRef.current.has(g.scheduleKey)).map((g) => g.scheduleKey),
      ),
    ];
    if (needed.length === 0) {
      setTeamYahooPbpDone(true);
      return;
    }
    for (const k of needed) teamYahooPbpRequestedRef.current.add(k);
    setTeamYahooPbpLoading(true);
    Promise.all(
      needed.map(async (scheduleKey) => {
        try {
          return [scheduleKey, await fetchYahooGamePbp(season, scheduleKey, league)] as const;
        } catch {
          return null;
        }
      }),
    )
      .then((results) => {
        setTeamYahooPbp((prev) => {
          const next = new Map(prev);
          for (const r of results) if (r && r[1]) next.set(r[0], r[1]);
          return next;
        });
      })
      .finally(() => {
        setTeamYahooPbpLoading(false);
        setTeamYahooPbpDone(true);
      });
  }, [tab, playerStatsBoxTab, opponentSplitCategory, yahooPbpSupported, gameLogs, season, league]);

  // careerLoading/careerDataをdeps配列に含めると自己キャンセルのループになるため
  // （PlayerDetailPageと同じ理由）、fetch開始済みかどうかはrefで管理する
  // 取得を始めたクラブのteamId（careerFetchTeamIdRefと同じ理由で、取得中に別クラブへ移ったときの結果を捨てるのにも使う）
  const seasonHistoryFetchTeamIdRef = useRef<string | null>(null);
  const [seasonHistory, setSeasonHistory] = useState<SeasonRecord[] | null>(null);
  const [seasonHistoryLoading, setSeasonHistoryLoading] = useState(false);
  // シーズン別成績の区間（Q別・前後半）。区間を選んだときだけ、そのクラブが在籍したシーズンの索引をまとめて読む。
  // 区間を選べないカテゴリ（Shooting・Forced TOV・Periods・Streaks）では「試合全体」に固定する
  const [seasonBoxPeriod, setSeasonBoxPeriod] = usePageState<PeriodRangeValue>(pk("seasonBoxPeriod"), "all");
  const seasonBoxPeriodSupported =
    seasonBoxTab === "traditional" ||
    seasonBoxTab === "advanced" ||
    seasonBoxTab === "misc" ||
    seasonBoxTab === "scoring" ||
    seasonBoxTab === "foreignPlayers" ||
    seasonBoxTab === "scoringComposition" ||
    seasonBoxTab === "timeToShot";
  const seasonBoxPeriodValue: PeriodRangeValue =
    seasonBoxPeriodSupported && SEASON_PERIOD_OPTIONS.some((o) => o.value === seasonBoxPeriod) ? seasonBoxPeriod : "all";
  const seasonBoxPeriodOn = seasonBoxPeriodValue !== "all";
  const seasonPeriodSources = useTeamPeriodSources(
    (seasonHistory ?? []).map((r) => r.season),
    tab === "teamStats" && seasonBoxPeriodOn && seasonBoxTab !== "timeToShot", // Time to Shot は専用の導出データを読む
    league,
  );

  // シーズン別成績の登録区分別（DESIGN.md 288章）。開いたシーズンの行だけ、区分別の索引を読む（初期表示では読まない）。区間（Q別・前後半・延長）とも一緒に出せる
  const [openClassSeasons, setOpenClassSeasons] = usePageState<Set<string>>(pk("seasonBoxClassOpen"), new Set());
  const classSeasonList = [...openClassSeasons].sort();
  const classSplitSources = useClassSplitSources(classSeasonList, tab === "teamStats" && classSeasonList.length > 0, league);

  useEffect(() => {
    seasonHistoryFetchTeamIdRef.current = null;
    setSeasonHistory(null);
    setSeasonHistoryLoading(false);
  }, [teamId]);

  useEffect(() => {
    if (tab !== "teamStats" || !teamId || !seasons || seasonHistoryFetchTeamIdRef.current === teamId) return;
    const fetchTeamId = teamId;
    seasonHistoryFetchTeamIdRef.current = fetchTeamId;
    setSeasonHistoryLoading(true);
    Promise.all(
      seasons.map(async (s) => {
        try {
          const teamsOfSeason = await fetchTeams(s.season, league);
          const found = teamsOfSeason.find((t) => t.teamId === fetchTeamId);
          return found ? { season: s.season, teamName: found.teamName, team: found } : null;
        } catch {
          return null;
        }
      }),
    )
      .then((results) => {
        if (seasonHistoryFetchTeamIdRef.current === fetchTeamId) setSeasonHistory(results.filter((r): r is SeasonRecord => r !== null));
      })
      .finally(() => {
        if (seasonHistoryFetchTeamIdRef.current === fetchTeamId) setSeasonHistoryLoading(false);
      });
  }, [tab, teamId, seasons, league]);

  // 「選手スタッツ」タブ: そのシーズン、このチームで一度でもプレーした選手の一覧
  // （シーズン内移籍選手も含む）。lineupsFile（在コート復元済みのラインナップ、既に
  // このページで取得済み）に登場する全playerIdの和集合をロースター候補として使う
  // （プレー時間ゼロなら在コート区間自体に一切登場しないため、「一度でもプレーした」の
  // 判定として使える。DESIGN.md参照）。候補ごとに個人の試合ログ・所属チーム解決結果だけを
  // 先に取得しておき（レギュラー/プレーオフ/合算トグル・Q別/前後半トグルの切り替えで
  // 再フェッチしなくて済むように）、最終的な表示行は下のuseMemoで組み立てる
  const playerStatsCandidatesFetchKeyRef = useRef<string | null>(null);
  const [playerStatsCandidates, setPlayerStatsCandidates] = useState<PlayerStatsCandidate[] | null>(null);
  const [playerStatsCandidatesLoading, setPlayerStatsCandidatesLoading] = useState(false);
  const [playerStatsGameType, setPlayerStatsGameType] = usePageState<SeasonGameTypeFilter>(pk("playerStatsGameType"), "regular");
  // 「選手スタッツ」タブの平均/合計トグル。ctx.scaledがbuildTeamSplitRowsFromPeriodSource呼び出し時の
  // modeで確定するため、render時にcol.format(ctx, mode)へ渡すだけでは反映されない
  // （SeasonBoxscoreCtx.scaledは構築時に1回だけ計算される）。playerStatsRowsのuseMemo側で
  // このstateを使ってctxを再構築する必要があるため、TeamPlayerStatsTable内のローカルstateでは
  // なく親コンポーネントで持つ
  const [playerStatsDisplayMode, setPlayerStatsDisplayMode] = usePageState<SeasonDisplayMode>(pk("playerStatsDisplayMode"), "perGame");
  // Q別・前後半トグル。「試合」選択時は追加取得不要（既存のTeamGameLog/PlayerGameLog永続集計をそのまま使う）。
  // 区間を選んだときだけ、選手のピリオド別の索引（1シーズン1ファイル）を読む
  const [playerStatsPeriod, setPlayerStatsPeriod] = usePageState<PeriodRangeValue>(pk("playerStatsPeriod"), "all");
  // シチュエーション別フィルタ（シーズン全体/直近N試合/勝敗別/期間指定/ホーム・アウェイ/
  // 対東西地区/月別/年明け前後/平日開催/対勝率別）。FilterBar（situationalAxes）で
  // 絞り込み、、選手一覧の全選手に一括で適用する（個別選手ごとの選択ではない）。レギュラー/
  // プレーオフ/合算は既存のplayerStatsGameType（3値トグル）に一本化するため、
  // filterGameLogsへは常にincludePlayoffs: trueを渡す（比較タブ・43章と同じパターン）
  const [playerStatsFilter, setPlayerStatsFilter] = usePageState<SituationalFilter>(pk("playerStatsFilter"), { range: { kind: "all" } });
  // シチュエーション（個人詳細の「シチュエーション別成績」と同じ場面。「グループ:行」、"" は選ばない。設計書518章）。
  // 選ぶと、その場面の試合だけで選手全員の値を出す（試合区分 → 詳細フィルタ → 場面の順に絞る）
  const [playerStatsSituation, setPlayerStatsSituation] = usePageState<string>(pk("playerStatsSituation"), "");
  const playerStatsBackToBack = useMemo(() => (summaries ? buildBackToBackStatus(summaries) : undefined), [summaries]);
  // 選択欄の一覧（月はチームの試合がある月。直近N試合・連戦の所属チームは選手ごとに下で決め直す）
  const playerStatsSituationGroups = useMemo(
    () =>
      playerSituationGroupDefs({
        season,
        league,
        divisionHistory,
        opponentRecords,
        backToBack: playerStatsBackToBack,
        monthsWithData: new Set((gameLogs ?? []).map((g) => Number(g.date.slice(5, 7)))),
        recentKeys: new Map(),
        ownTeamOf: () => teamId,
        biweekPeriods,
      }).filter((g) => g.rows.length > 0),
    [season, league, divisionHistory, opponentRecords, playerStatsBackToBack, gameLogs, teamId, biweekPeriods],
  );
  const playerStatsSituationFound = findSituationRow(playerStatsSituationGroups, playerStatsSituation);
  const playerStatsPeriodOption = SEASON_PERIOD_OPTIONS.find((o) => o.value === playerStatsPeriod);
  // 区間（Q別・前後半）は、試合の生データではなく選手のピリオド別の索引から出す（個人詳細・ランキングの同じ区間と同じ値。DESIGN.md 273章）。
  // シューティングは区間の対象外なので、そのタブでは試合全体の行を使う
  const playerStatsPeriod2: PeriodRangeValue =
    playerStatsBoxTab === "shooting" || !playerStatsPeriodOption?.periods ? "all" : playerStatsPeriodOption.value;
  const {
    sources: playerStatsPeriodSources,
    loading: playerStatsPeriodLoading,
    failedSeasons: playerStatsPeriodFailed,
    retry: retryPlayerStatsPeriod,
  } = useSeasonPeriodSources([season], tab === "playerStats" && playerStatsPeriod2 !== "all", league);

  // 切り替え直後、新しいデータの取得完了を待つ間に前のシーズン・チームの候補を出し続けないよう破棄する。
  // fetchKeyも消しておく（消さないと、別タブにいる間に A→B→A と戻った場合に「取得済み」と
  // 誤判定して候補がnullのまま残る）。取得中だった前の結果は下の.thenでキー照合して捨てる
  useEffect(() => {
    playerStatsCandidatesFetchKeyRef.current = null;
    setPlayerStatsCandidates(null);
  }, [season, teamId]);

  useEffect(() => {
    if (tab !== "playerStats" || !teamId || !pbpSupported || !lineupsFile || !summaries) return;
    // season/teamIdの切り替え直後は、lineupsFile・summariesがまだ前のシーズン・チームのままの間に
    // この副作用が走る。その状態で候補選手を確定するとfetchKeyが新しい値で固定され、新しいデータが
    // 届いても再取得されず「選手スタッツがありません」のままになるため、両方が現在の
    // season/teamIdのものに揃うまで待つ（DESIGN.md 103章）
    if (lineupsFile.season !== season || lineupsFile.teamId !== teamId || summariesSeason !== season) return;
    const fetchKey = `${season}|${teamId}`;
    if (playerStatsCandidatesFetchKeyRef.current === fetchKey) return;
    playerStatsCandidatesFetchKeyRef.current = fetchKey;
    setPlayerStatsCandidatesLoading(true);
    setPlayerStatsCandidates(null);
    const candidateIds = [...new Set(lineupsFile.lineups.flatMap((l) => l.playerIds))];
    const gameTeams = buildGameTeamsByScheduleKey(summaries);
    Promise.all(
      candidateIds.map(async (playerId): Promise<PlayerStatsCandidate | null> => {
        try {
          const logs = await fetchPlayerGameLogs(season, playerId, league);
          const ownTeamByScheduleKey = new Map<string, GameTeamInfo>();
          for (const log of logs) {
            if (log.min <= 0) continue;
            const own = resolveOwnTeam(log, gameTeams);
            if (own) ownTeamByScheduleKey.set(log.scheduleKey, own);
          }
          const playsForThisTeam = [...ownTeamByScheduleKey.values()].some((t) => t.teamId === teamId);
          if (!playsForThisTeam) return null;
          return { playerId, logs, ownTeamByScheduleKey };
        } catch {
          return null;
        }
      }),
    )
      .then((results) => {
        if (playerStatsCandidatesFetchKeyRef.current !== fetchKey) return;
        setPlayerStatsCandidates(results.filter((r): r is PlayerStatsCandidate => r !== null));
      })
      .finally(() => {
        if (playerStatsCandidatesFetchKeyRef.current === fetchKey) setPlayerStatsCandidatesLoading(false);
      });
  }, [tab, teamId, season, pbpSupported, lineupsFile, summaries, summariesSeason, league]);

  const playerStatsRows = useMemo((): TeamPlayerStatsRow[] | null => {
    if (!playerStatsCandidates || !players || !gameLogs || !teamId) return null;
    // 区間の索引を読み込んでいる間は、行を出さず「読み込み中」にする（読めなかったときは行が無いまま、親が理由を出す）
    if (playerStatsPeriod2 !== "all" && !playerStatsPeriodSources.has(season)) return null;
    const seasonStartYear = Number(season.split("-")[0]);
    const playerById = new Map(players.map((p) => [p.playerId, p]));
    const teamLogByKey = new Map(gameLogs.map((l) => [l.scheduleKey, l] as const));
    const rows: TeamPlayerStatsRow[] = [];
    for (const c of playerStatsCandidates) {
      const gameTypeFilteredLogs = filterByGameType(c.logs, playerStatsGameType);
      const situationalFilteredLogs = filterGameLogs(
        gameTypeFilteredLogs,
        { ...playerStatsFilter, includePlayoffs: true },
        opponentRecords,
        divisionHistory,
        season,
        (g) => c.ownTeamByScheduleKey.get(g.scheduleKey)?.teamId,
        league,
      );
      // 場面: 個人詳細と同じ一覧・判定を、この選手の試合で作り直して当てる（直近N試合はこの選手の出場した試合の最後のN試合）
      let matchedLogs = situationalFilteredLogs;
      if (playerStatsSituationFound) {
        const defs = playerSituationGroupDefs({
          season,
          league,
          divisionHistory,
          opponentRecords,
          backToBack: playerStatsBackToBack,
          monthsWithData: playedMonths(situationalFilteredLogs),
          recentKeys: recentPlayedKeys(situationalFilteredLogs),
          ownTeamOf: (key) => c.ownTeamByScheduleKey.get(key)?.teamId,
          biweekPeriods,
        });
        const row = findSituationRow(defs, playerStatsSituation)?.row;
        matchedLogs = row ? situationalFilteredLogs.filter(row.predicate) : [];
      }
      const scheduleKeys = new Set(
        matchedLogs
          .filter((g) => g.min > 0 && c.ownTeamByScheduleKey.get(g.scheduleKey)?.teamId === teamId)
          .map((g) => g.scheduleKey),
      );
      if (scheduleKeys.size === 0) continue;
      const teamTotals = sumTeamGameLogsFor(gameLogs, scheduleKeys);
      const splitRows = buildTeamSplitRowsFromPeriodSource(
        c.playerId,
        matchedLogs,
        c.ownTeamByScheduleKey,
        new Map([[teamId, teamTotals]]),
        playerStatsDisplayMode,
        seasonStartYear,
        c.playerId,
        playerStatsPeriod2,
        playerStatsPeriodSources.get(season),
      );
      const row = splitRows.find((r) => r.teamId === teamId);
      const player = playerById.get(c.playerId);
      if (!row || !player) continue;
      // on/off タブ: このチームにいた試合だけ（row.logs）。Off はこのチームの試合ログの出場区間の合計 − On（試合全体だけ。DESIGN.md 304・372章）
      const onOff =
        playerStatsBoxTab === "onoff" && !onOffUnavailableReason(season, playerStatsPeriod2 !== "all")
          ? onOffTotalsFromLogs(
              row.logs.filter((g) => c.ownTeamByScheduleKey.get(g.scheduleKey)?.teamId === teamId),
              (g) => teamLogByKey.get(g.scheduleKey),
            )
          : null;
      rows.push({ player, ctx: { ...row.ctx, onOff }, ddtd: countDoubleTripleDoubles(row.logs), logs: row.logs });
    }
    return rows;
  }, [
    playerStatsCandidates,
    players,
    gameLogs,
    teamId,
    season,
    playerStatsGameType,
    playerStatsFilter,
    opponentRecords,
    divisionHistory,
    playerStatsDisplayMode,
    playerStatsPeriod2,
    playerStatsPeriodSources,
    playerStatsBoxTab,
    league,
    playerStatsSituation,
    playerStatsSituationFound,
    playerStatsBackToBack,
    biweekPeriods,
  ]);

  // 「スタメン平均」見出しに追記する、当該シーズン（レギュラーシーズンのみ、avgHeightCm等と
  // 同じ基準）で実際に起用されたスタメン5人の組み合わせ種類数。playerStatsCandidates
  // （「選手スタッツ」タブ用に既に取得済みのPlayerGameLog、isStarterを持つ）から
  // scheduleKeyごとのスタメン集合を組み立て、正規化キーの種類数を数える
  const startingLineupComboCount = useMemo(() => {
    if (!playerStatsCandidates || !teamId) return null;
    const startersByGame = new Map<string, Set<string>>();
    for (const c of playerStatsCandidates) {
      for (const log of c.logs) {
        if (!log.isStarter || log.gameType !== "regular") continue;
        if (c.ownTeamByScheduleKey.get(log.scheduleKey)?.teamId !== teamId) continue;
        if (!startersByGame.has(log.scheduleKey)) startersByGame.set(log.scheduleKey, new Set());
        startersByGame.get(log.scheduleKey)!.add(c.playerId);
      }
    }
    const combos = new Set([...startersByGame.values()].map((ids) => [...ids].sort().join(",")));
    return combos.size;
  }, [playerStatsCandidates, teamId]);

  // アシストペア分析（チーム版、Batch 1）: レギュラーシーズンの取得済み生データ（statsRawGames）
  // からPlayByPlaysを集め、buildAssistPairs()（18章）をチーム全試合分合算する。
  // buildAssistPairsは試合全体（両チーム分）のペアを返すため、g.isHomeから該当試合の
  // 自チーム側Boxscore（HomeBoxscores/AwayBoxscores）を特定し、assisterId・scorerIdが
  // 両方ともそのPlayerID集合に含まれるペアだけを採用する（相手チーム内のアシスト連鎖が
  // 混入しないようにするための修正。アシストは常にチームメイト間で成立するため、
  // 片方だけがこのチームというケースは無い）
  const teamAssistPairs = useMemo((): AssistPair[] => {
    if (!teamId || !gameLogs) return [];
    const merged = new Map<string, AssistPair>();
    for (const g of gameLogs) {
      if (g.gameType !== "regular") continue;
      const game = statsRawGames.get(g.scheduleKey);
      if (!game) continue;
      const ownBoxscores = g.isHome ? game.raw.HomeBoxscores : game.raw.AwayBoxscores;
      const ownPlayerIds = new Set(ownBoxscores.map((r) => r.PlayerID));
      for (const pair of buildAssistPairs(game.raw.PlayByPlays, undefined)) {
        if (!ownPlayerIds.has(pair.assisterId) || !ownPlayerIds.has(pair.scorerId)) continue;
        const existing = merged.get(`${pair.assisterId}:${pair.scorerId}`);
        if (existing) {
          existing.count += pair.count;
          existing.assisted2m += pair.assisted2m;
          existing.assisted3m += pair.assisted3m;
          existing.assistedFtm += pair.assistedFtm;
        } else {
          merged.set(`${pair.assisterId}:${pair.scorerId}`, { ...pair });
        }
      }
    }
    return [...merged.values()].sort((a, b) => b.count - a.count);
  }, [teamId, gameLogs, statsRawGames]);

  // 得点選手（scorerId）ごとの全アシスト被数・被得点（Batch 1）。teamAssistPairs自体を
  // scorerId単位で合算するだけで求まる（アシストは常にチームメイト間で成立するため、
  // teamAssistPairsに含まれる特定scorerIdの行を全て合算すれば、そのscorerIdの選手が
  // 受けた全アシストの合計になる）
  const teamAssistScorerTotals = useMemo(() => {
    const totals = new Map<string, { count: number; points: number }>();
    for (const p of teamAssistPairs) {
      const points = p.assisted2m * 2 + p.assisted3m * 3 + p.assistedFtm;
      const entry = totals.get(p.scorerId) ?? { count: 0, points: 0 };
      entry.count += p.count;
      entry.points += points;
      totals.set(p.scorerId, entry);
    }
    return totals;
  }, [teamAssistPairs]);

  if (teamsLoading || playersLoading || (teamsTagged?.season !== season && !teamsError)) return <p className="loading">読み込み中...</p>;
  if (teamsError) return <p className="error-message">{teamsError}</p>;

  const team = teams?.find((t) => t.teamId === teamId);
  if (!team) {
    return (
      <div>
        <p className="error-message">{league === "one" ? `このクラブは、${leagueName(league, season)} のこのシーズンにはいません` : "チームが見つかりませんでした"}</p>
        {teamId && <OtherLeagueSeasonLinks teamId={teamId} league={league} divisionHistory={divisionHistory} />}
      </div>
    );
  }

  const accentColor = teamColors?.[team.teamId]?.primary;
  const teamPlayers = (players ?? []).filter((p) => p.teamId === teamId);
  const teamLeadersPool = teamLeadersJpOnly ? teamPlayers.filter((p) => p.classification === "日本人") : teamPlayers;

  // 「スタメン選手」は現状このアプリに現在の先発5人という概念が無いため、シーズン中に
  // 1度でも先発出場した選手（gamesStarted > 0）を近似として使う
  const starters = teamPlayers.filter((p) => p.gamesStarted > 0);
  // 身長・体重の 0 は値なしとして平均から外す（DESIGN.md 174章）
  const avgHeightCm = averageOf(starters.flatMap((p) => (p.heightCm ? [p.heightCm] : [])));
  const avgWeightKg = averageOf(starters.flatMap((p) => (p.weightKg ? [p.weightKg] : [])));
  const avgAge = averageOf(starters.flatMap((p) => (p.birthDate ? [ageForSeason(p.birthDate, season)] : [])));

  // Phase H4②: 「ショットチャート」のレギュラー/プレーオフ/合算は専用のteamShotChartGameTypeで管理する。
  // 詳細フィルタには常にincludePlayoffs: trueを渡して「地区/月別等の絞り込みだけ適用した全試合」を得た上で、
  // filterByGameTypeで最終的なレギュラー/プレーオフ/合算の絞り込みを行う（個人・チーム双方の「比較」タブと同じ設計）
  const filteredLogs = gameLogs
    ? filterByGameType(
        filterGameLogs(gameLogs, { ...teamShotChartFilter, includePlayoffs: true }, opponentRecords, divisionHistory, season, () => teamId, league),
        teamShotChartGameType,
      )
    : [];
  const teamStatsShotChartSupported = isShotChartSupported(coverage);
  const yahooTurnoversByScheduleKey = new Map([...teamYahooPbp].map(([k, v]) => [k, v.turnovers] as const));

  // 「ショットチャート」セクション: 全選手のショットをteamId一致で合算する（個人詳細ページの
  // シーズン集計ショットチャートと同じ生データ・同じbuildShotEvents()を再利用し、選手個別の
  // フィルタを外しただけ）。ショットチャート専用の絞り込み（試合種別・Q別/前後半・詳細フィルタ）に連動する
  const teamShotEvents: ShotEvent[] = teamShotChartExpanded
    ? filteredLogs
        .filter((g) => g.min > 0)
        .flatMap((g) => {
          const game = statsRawGames.get(g.scheduleKey);
          if (!game) return [];
          return buildShotEvents(game.raw.PlayByPlays)
            .filter((s) => s.teamId === team.teamId)
            .filter((s) => periodInRange(teamShotChartPeriodOption, s.period));
        })
    : [];
  // 延長は、延長のあった試合のショットだけ（すべての延長の合計）。その試合数を添える
  const teamShotChartOvertimeGames =
    teamShotChartPeriod === "ot" ? filteredLogs.filter((g) => g.min > 0 && (g.overtimes ?? 0) > 0).length : null;
  const teamShotChartPlayerOptions = teamPlayers.map((p) => ({ PlayerID: p.playerId, PlayerNameJ: p.name }));

  // 「シチュエーション別勝敗」（概要タブ、Phase H3③）。延長・Q1/前半/3Q終了時点の区分は
  // 試合の生データ（quarterScores）が必要なため、ショットチャートと同じ折りたたみ式にし、
  // 展開したときだけstatsRawGamesを取得する（DESIGN.md参照）。それ以外の区分（会場・地区・
  // 月別等）はgameLogsだけで完結するため常に表示する
  const situationalRecordScopedLogs = gameLogs ? filterByGameType(gameLogs, situationalRecordGameType) : [];
  const situationalRecordBackToBack = summaries ? buildBackToBackStatus(summaries) : undefined;
  const situationalRecordGroupDefs = teamId
    ? buildSituationalRecordGroups(
        situationalRecordScopedLogs,
        teamId,
        situationalRecordBackToBack,
        opponentSeasonWinRates,
        divisionHistory,
        season,
        league,
        opponentRecords,
        biweekPeriods,
      )
    : [];
  const situationalRecordRawGamesReady =
    situationalRecordScopedLogs.length > 0 && situationalRecordScopedLogs.every((g) => statsRawGames.has(g.scheduleKey));
  const situationalRecordAllGroups = situationalRecordGroupDefs
    .map((group) => {
      const pool = group.needsRawGame
        ? situationalRecordScopedLogs.filter((g) => statsRawGames.has(g.scheduleKey))
        : situationalRecordScopedLogs;
      const rows: SituationalRecordStats[] = group.rows.flatMap((row) => {
        const matched = pool.filter((g) => row.predicate(g, statsRawGames.get(g.scheduleKey)));
        if (matched.length === 0) return [];
        const wins = matched.filter((g) => g.win).length;
        return [
          {
            key: row.key,
            label: row.label,
            games: matched.length,
            wins,
            losses: matched.length - wins,
            winPct: safeDiv(wins, matched.length),
            gameShare: safeDiv(matched.length, situationalRecordScopedLogs.length),
          },
        ];
      });
      return { key: group.key, label: group.label, needsRawGame: group.needsRawGame, rows };
    })
    .filter((group) => group.rows.length > 0);
  const situationalRecordGroups = situationalRecordAllGroups.filter((g) => !g.needsRawGame);
  // 期間（1Q〜4Q・前半・後半・延長）ごとに、得点が相手を上回った／同点／下回った試合の勝敗（試合ログだけで出せる）。リード状況の表の後ろに足す
  const situationalRecordRawGroups: { key: string; label: string; note?: string; rows: SituationalRecordStats[] }[] = [
    ...situationalRecordAllGroups.filter((g) => g.needsRawGame),
    ...buildPeriodLeadGroups(situationalRecordScopedLogs),
  ];

  // 「シチュエーション別成績」（チーム版）: 会場・地区・曜日・時期・月別・対戦相手の強さ・連戦・
  // 外国籍人数の8グループ。チームのTeamGameLogは既にそのチーム自身の試合ログのため、
  // 個人詳細ページのようなシーズン内移籍の動的チーム解決（resolveOwnTeam等）は不要
  const situationalTeamScopedLogs = gameLogs ? filterByGameType(gameLogs, situationalTeamGameType) : [];
  const situationalTeamBackToBack = summaries ? buildBackToBackStatus(summaries) : undefined;
  const situationalTeamGroupDefs: TeamSituationalGroupDef[] = buildTeamSituationGroupDefs({
    scopedLogs: situationalTeamScopedLogs,
    teamId: team.teamId,
    backToBack: situationalTeamBackToBack,
    opponentRecords,
    divisionHistory,
    season,
    league,
    biweekPeriods,
  });
  const situationalTeamGroups: TeamSituationalStatsGroup[] = situationalTeamGroupDefs
    .map((group) => ({
      key: group.key,
      label: group.label,
      rows: group.rows.flatMap((row) => {
        const predicated = situationalTeamScopedLogs.filter(row.predicate);
        // 区間の値の出し方は全チームスタッツの区間別と同じ（索引から。DESIGN.md 273章）
        if (situationalIndexMode) {
          if (!situationalPeriodSource) return [];
          const values = buildTeamPeriodRowValues(
            situationalPeriodSource,
            predicated,
            situationalTeamPeriod as TeamPeriodValue,
            situationalTeamDisplayMode,
            { shotChartSupported: teamStatsShotChartSupported, yahooPbpSupported },
          );
          if (!values) return [];
          return [
            {
              key: row.key,
              label: row.label,
              gamesPlayed: values.games.length,
              wins: values.games.filter((g) => g.win).length,
              losses: values.games.filter((g) => !g.win).length,
              boxTotals: values.boxTotals,
              scheduleKeys: values.games.map((g) => g.scheduleKey),
              oppWinPctAvg: computeOpponentWinPctAvg(values.games, opponentRecords),
              points: values.points,
            },
          ];
        }
        // 延長は延長のあった試合だけを数える（Shooting。Q別・前後半は試合全体の分母のまま）
        const matched = situationalTeamPeriod === "ot" ? predicated.filter((g) => (g.overtimes ?? 0) > 0) : predicated;
        const entries = matched
          .map((g) => {
            const game = statsRawGames.get(g.scheduleKey);
            return game ? { game, isHome: g.isHome } : null;
          })
          .filter((e): e is { game: StoredGame; isHome: boolean } => e !== null);
        const boxTotals = buildTeamMultiGameBoxTotals(
          entries,
          yahooTurnoversByScheduleKey,
          teamStatsShotChartSupported,
          yahooPbpSupported,
          situationalTeamPeriodOption,
          situationalTeamDisplayMode,
        );
        return boxTotals
          ? [
              {
                key: row.key,
                label: row.label,
                gamesPlayed: matched.length,
                wins: matched.filter((g) => g.win).length,
                losses: matched.filter((g) => !g.win).length,
                boxTotals,
                scheduleKeys: matched.map((g) => g.scheduleKey),
                oppWinPctAvg: computeOpponentWinPctAvg(matched, opponentRecords),
                // ベンチ・スタメン・登録区分別の得点は試合全体のボックススコアから数えるため、Q別/前後半の表示では「-」（他の表と同じ）
                points: situationalTeamPeriodOption?.periods
                  ? null
                  : buildTeamPointsBreakdown(entries, masterById, situationalTeamDisplayMode),
              },
            ]
          : [];
      }),
    }))
    .filter((group) => group.rows.length > 0);

  // Periods（DESIGN.md 226章）: 同じ区分の行を、試合ログの区間別の得点から作る（生データの読み込みを待たない）
  const situationalPeriodGroups =
    situationalTeamBoxTab === "periods"
      ? situationalTeamGroupDefs
          .map((group) => ({
            key: group.key,
            label: group.label,
            rows: group.rows.flatMap((row) => {
              const matched = situationalTeamScopedLogs.filter(row.predicate);
              if (matched.length === 0) return [];
              return [
                {
                  key: row.key,
                  label: row.label,
                  gamesPlayed: matched.length,
                  wins: matched.filter((g) => g.win).length,
                  losses: matched.filter((g) => !g.win).length,
                  oppWinPctAvg: computeOpponentWinPctAvg(matched, opponentRecords),
                  scoring: aggregatePeriodScoring(matched),
                },
              ];
            }),
          }))
          .filter((group) => group.rows.length > 0)
      : [];

  // シチュエーション別成績（チーム版）のシューティングタブ: 各行のscheduleKeysからteamYahooPbpの
  // ショットを引いてShotTypeBreakdownを組み立てる（行キーはグループ横断で重複しない設計。DESIGN.md参照）
  const situationalTeamShotBreakdownByRowKey = new Map<string, ShotTypeBreakdown>();
  if (situationalTeamBoxTab === "shooting") {
    for (const group of situationalTeamGroups) {
      for (const row of group.rows) {
        const shots = row.scheduleKeys
          .flatMap((sk) => teamYahooPbp.get(sk)?.shots ?? [])
          .filter((s) => s.teamId === team.teamId && periodInRange(situationalTeamPeriodOption, s.period));
        situationalTeamShotBreakdownByRowKey.set(row.key, buildShotTypeBreakdown(shots));
      }
    }
  }
  const situationalTeamShotTypeKeys =
    situationalTeamBoxTab === "shooting"
      ? sortShotTypeKeys([...new Set([...situationalTeamShotBreakdownByRowKey.values()].flatMap((b) => Object.keys(b)))])
      : [];
  // 読んだ索引に OFF FOUL・CHARGE の列があるか（275章 段階3より前の索引には無く、その列は「-」）
  const situationalIndexUnavailable = indexUnavailableKeys(!situationalPeriodSource || teamPeriodHasFoulColumns(situationalPeriodSource.file));
  // Traditional〜Scoring の列。区間を索引から出すときは、索引に無い項目（LIVETOV・DEADTOV 等。古い索引は OFF FOUL・CHARGE も）は「-」にする
  const situationalTeamMainColumns = withAveragedPlusMinus(
    situationalTeamBoxTab === "shooting" || situationalTeamBoxTab === "periods"
      ? []
      : situationalIndexMode
        ? withIndexUnavailableColumns(teamBoxscoreColumnsFor(situationalTeamBoxTab, foulColumnsSplit([season])), !situationalIndexUnavailable.has("offfoul"))
        : teamBoxscoreColumnsFor(situationalTeamBoxTab, foulColumnsSplit([season])),
    situationalTeamDisplayMode !== "total",
  );
  const situationalTeamShotColumns = shotTypeEntityColumns<TeamSituationalStatsRow>(
    situationalTeamShotTypeKeys,
    (r) => situationalTeamShotBreakdownByRowKey.get(r.key),
    situationalTeamDisplayMode === "total" ? "total" : "perGame",
    (r) => r.gamesPlayed,
  );
  // ベンチ/スタメン得点・国籍区分別得点（Batch 1）。Misc/スコアリングタブのみ末尾に追加する
  const situationalTeamPointsColumns = situationalTeamBoxTab === "periods" ? [] : teamPointsExtraColumnsForTab(situationalTeamBoxTab);

  // 詳細フィルタの「直近N試合」は日付の昇順が前提（filterGameLogs）。ラインナップ・日程結果で使う
  const gameLogsByDate = [...(gameLogs ?? [])].sort((a, b) => a.date.localeCompare(b.date) || a.scheduleKey.localeCompare(b.scheduleKey));
  const playerNameById = new Map((players ?? []).map((p) => [p.playerId, p.name]));
  // ラインナップの表の平均年齢・平均身長（スタメンの全パターン・よく使われるラインナップ・ラインナップ検索で同じもの）
  const lineupProfiles = lineupProfileMap(players ?? [], season);
  const lineupProfileOf = (ids: readonly string[]) => lineupProfile(ids, lineupProfiles);
  // よく使われるラインナップ: 使われた試合の平均で一定秒数以上、かつ使われた試合数がチームの試合数の一定割合以上（DESIGN.md 203章）。
  // 満たさない組み合わせは普段は隠し、「全パターンを表示」で開く。チームの試合数は、集計した試合の数（無い古いデータは試合ログの数）
  const allLineups = lineupsFile?.lineups ?? [];
  const lineupTeamGames = lineupsFile?.gamesCount ?? (gameLogs ?? []).filter((g) => g.min > 0).length;
  const eligibleLineups = allLineups.filter(
    (l) => l.gamesPlayed > 0 && l.secondsPlayed / l.gamesPlayed >= MIN_LINEUP_AVG_SECONDS && l.gamesPlayed >= MIN_LINEUP_GAME_SHARE * lineupTeamGames,
  );
  // 実際のポゼッションで計算できるとき（全シーズン。372章）は「推定」を付けず、できないとき（古い導出データ）は推定値と分かるようにする（DESIGN.md 207章）
  // オンザコート（5人のうち外国籍・帰化・アジアの選手の人数）。試合詳細のラインナップ別成績と同じ数え方で、区分はシーズンの選手一覧から引く
  const classificationById = new Map((players ?? []).map((p) => [p.playerId, p.classification] as const));
  const classifyLineupPlayer = (id: string) => classificationById.get(id);
  const lineupMaxForeign = seasonRulesForTrend ? seasonRuleFor(seasonRulesForTrend, season, league)?.maxForeignOnCourt : undefined;
  // オンザコート別の合計は、チームのピリオド別の索引から、選んだ試合区分・区間で出す（256章の段階3）。索引が古い・読めないときは、
  // 今までのラインナップのファイルからの値（合算・試合全体・合計だけ）に戻す
  const lineupOcPeriodValue: ForeignPeriodValue = (SEASON_PERIOD_OPTIONS_NO_CLUTCH.some((o) => o.value === lineupOcPeriod) ? lineupOcPeriod : "all") as ForeignPeriodValue;
  const lineupGameTypeLogs = filterByGameType(gameLogsByDate.filter((g) => g.min > 0), lineupOcGameType);
  // 詳細フィルタは、出場区間・索引から条件で出せるとき（lineupOcFromIndex）だけ効かせる（古いデータの表は合算・試合全体のまま）
  const lineupSituationalOn = !isDefaultFilter(lineupSituationalFilter);
  const lineupSituationalLogs = lineupSituationalOn
    ? filterGameLogs(lineupGameTypeLogs, { ...lineupSituationalFilter, includePlayoffs: true }, opponentRecords, divisionHistory, season, () => teamId ?? undefined, league)
    : lineupGameTypeLogs;
  const lineupOcLogs = lineupSituationalLogs;
  const lineupOcDetail =
    tab === "lineups" && lineupMaxForeign !== undefined && allLineups.length > 0 && lineupPeriodSource
      ? sumForeignDetail(lineupPeriodSource, lineupOcLogs, lineupOcPeriodValue)
      : null;
  const lineupOcFromIndex = lineupOcDetail && lineupMaxForeign !== undefined ? seasonOnCourtSummaryFromDetail(lineupOcDetail, lineupMaxForeign) : null;
  const lineupOcTotals = lineupOcFromIndex?.totals ?? lineupSeasonTotals(gameLogs ?? []);
  const lineupOcSummary =
    lineupMaxForeign === undefined || allLineups.length === 0
      ? null
      : (lineupOcFromIndex ??
        (lineupPeriodLoading
          ? null
          : seasonOnCourtSummary(allLineups, classifyLineupPlayer, lineupMaxForeign, lineupOcTotals, team ? { teamPoss: team.advanced.poss, teamMin: team.totals.min } : null)));
  const lineupOcPerGame = lineupOcFromIndex && lineupOcDisplay === "perGame" ? lineupOcFromIndex.games : undefined;
  const activeLineupOc = lineupMaxForeign === undefined ? undefined : lineupOcFilter;
  const ocFilteredLineups = (list: typeof allLineups) =>
    activeLineupOc === undefined ? list : list.filter((l) => lineupBucket(l, classifyLineupPlayer, lineupMaxForeign!) === activeLineupOc);
  // 5人組の表は、上の条件（試合区分・区間・合計／平均）に合わせる。出場区間から足し直す。出場区間を読めなかったときは、
  // 条件を選べず、ラインナップのファイルの値（合算・試合全体）のまま。条件を選べないとき（上の選択欄が使えない古いデータ）も初期値で出す
  const lineupCondActive = !!lineupOcFromIndex;
  const lineupTableGameType: SeasonGameTypeFilter = lineupCondActive ? lineupOcGameType : "both";
  const lineupTablePeriod: ForeignPeriodValue = lineupCondActive ? lineupOcPeriodValue : "all";
  const lineupGameTypeByKey = new Map((gameLogs ?? []).map((g) => [g.scheduleKey, g.gameType] as const));
  // 詳細フィルタが効いているときは、絞った試合だけを出場区間から足す
  const lineupSituationalKeys = lineupCondActive && lineupSituationalOn ? new Set(lineupSituationalLogs.map((g) => g.scheduleKey)) : null;
  const lineupIncludeGame = (key: string) => {
    if (lineupSituationalKeys) return lineupSituationalKeys.has(key);
    const t = lineupGameTypeByKey.get(key);
    return lineupTableGameType === "both" || (t !== undefined && t === lineupTableGameType);
  };
  const stintLineups =
    lineupStints && gameLogs
      ? lineupsByCondition(lineupStints, {
          includeGame: lineupIncludeGame,
          periods: seasonPeriodOption(lineupTablePeriod).periods,
        })
      : null;
  const lineupTableByCondition = stintLineups !== null;
  const tableLineups = stintLineups ? stintLineups.lineups : allLineups;
  // 見出しの「推定」は、表に出す組（出場区間から足し直したときはその組）で決める。ラインナップのファイルの組で決めると、数え上げない試合（旧形式の前後半5分の特別な試合）にだけ出た組があるチームで、表全体が「推定」になる（372章）
  const lineupRatingsReal = lineupsHaveRealPossessions(tableLineups);
  const lineupBasisGames = stintLineups ? stintLineups.teamGames : lineupTeamGames;
  const tableEligibleLineups = stintLineups
    ? stintLineups.lineups.filter((l) => isFrequentLineup(l, lineupTablePeriod, stintLineups.teamGames))
    : eligibleLineups;
  const lineupTableDefaultCondition = lineupTableGameType === "both" && lineupTablePeriod === "all" && !lineupSituationalKeys;
  // 列の見出しは略称のまま（平均か合計かは、表のタイトルの下の行に書く）。合計／平均は、条件を選べない表（古いシーズン）でも選べる
  const lineupTableColumns: "total" | "perGame" = lineupCondActive && lineupOcDisplay === "perGame" ? "perGame" : "total";
  // スタメンの全パターン（試合種別・区間・表示は上の条件に連動。計算はラインナップ検索と同じ出場区間の材料）
  const startingLineupRows =
    lineupStints && gameLogs
      ? buildStartingLineups(lineupStints, {
          includeGame: lineupIncludeGame,
          periodValue: lineupTablePeriod,
          periods: seasonPeriodOption(lineupTablePeriod).periods,
        })
      : null;
  // スタメン平均の見出しの「◯通り」: レギュラーシーズンの試合開始の5人の種類の数。出場区間が読めればそこから（試合開始の5人は公式の先発の印と同じ）、
  // 読めなければ選手スタッツタブで読んだ選手の試合ログから
  const starterComboCount =
    lineupStints && gameLogs
      ? buildStartingLineups(lineupStints, {
          includeGame: (key) => lineupGameTypeByKey.get(key) === "regular",
          periodValue: "all",
          periods: null,
        }).length
      : startingLineupComboCount;
  const startingGameInfo = new Map(
    (gameLogs ?? []).map((g) => [g.scheduleKey, { date: g.date, opponentTeamId: g.opponentTeamId, opponentShortName: teamShortName(g.opponentTeamId, g.opponentTeamName), isHome: g.isHome }] as const),
  );
  // OC で絞ったときは、見出しのパターン数・「全パターンを表示」の数も、その人数の組だけで数える
  const ocAllLineups = ocFilteredLineups(tableLineups);
  const ocEligibleLineups = ocFilteredLineups(tableEligibleLineups);
  // シチュエーション別成績の1マスの文字（表と並べ替えで同じもの）
  const situationalCellText = (row: TeamSituationalStatsRow, key: string): string => {
    if (situationalTeamBoxTab === "shooting") return String(situationalTeamShotColumns.find((c) => c.key === key)!.format!(row));
    const col = situationalTeamMainColumns.find((c) => c.key === key)!;
    const own = withTeamPlusMinus(row.boxTotals.own, row.boxTotals.opp);
    const opp = withTeamPlusMinus(row.boxTotals.opp, row.boxTotals.own);
    // +/- は符号付きの書き方のまま（cleanNumericString は符号を落とすので通さない）
    const clean = col.key === "plusminus" ? (x: string) => x : cleanNumericString;
    return situationalTeamPerspective === "own"
      ? clean(col.format(own, row.boxTotals.ownCtx))
      : situationalTeamPerspective === "opp"
        ? clean(col.format(opp, row.boxTotals.oppCtx))
        : formatSituationalDiff(col, own, row.boxTotals.ownCtx, opp, row.boxTotals.oppCtx, situationalTeamDisplayMode !== "total");
  };
  const displayedLineups = lineupsExpanded ? ocAllLineups : ocEligibleLineups;
  const lineupOcLabel = activeLineupOc === undefined ? null : activeLineupOc === null ? "集計外" : `OC ${activeLineupOc}`;

  const topAssistPairs = teamAssistPairs.slice(0, MAX_ASSIST_PAIR_ROWS);
  const displayedAssistPairs = assistPairsExpanded ? teamAssistPairs : topAssistPairs;
  const assistPairsDataReady =
    !!gameLogs && gameLogs.filter((g) => g.gameType === "regular" && g.min > 0).every((g) => statsRawGames.has(g.scheduleKey));

  const winPct = safeDiv(team.wins, team.wins + team.losses);
  const { line: recordLine, overallRank: overallRankInLeague } = buildTeamRecordLine(team, standingsHistory);

  const nameHistory = teamHistory?.find((h) => h.teamId === team.teamId)?.names ?? [];
  const honors = clubHonors?.[team.teamId] ?? [];

  const scheduleRows =
    summaries && teamId
      ? buildTeamScheduleRows(summaries, schedule?.upcomingGames ?? [], teamId, team.teamName, schedule?.resultOnlyGames ?? [])
      : [];
  // 「日程結果」タブのレギュラー/プレーオフ/合算トグル用: scheduleKey→TeamGameLogの引き当て
  // （未消化・進行中の試合はTeamGameLogが存在しないため「合算」選択時以外は自然に除外される）
  const gameLogsByScheduleKey = new Map((gameLogs ?? []).map((g) => [g.scheduleKey, g]));
  const scheduleGameTypeOnlyRows =
    scheduleGameType === "both"
      ? scheduleRows
      : scheduleRows.filter((row) => (gameLogsByScheduleKey.get(row.scheduleKey)?.gameType ?? row.gameType) === scheduleGameType);
  const scheduleSituationalOn = !isDefaultFilter(scheduleSituationalFilter);
  const scheduleSituationalKeys = scheduleSituationalOn
    ? new Set(
        filterGameLogs(
          filterByGameType(gameLogsByDate.filter((g) => g.min > 0), scheduleGameType),
          { ...scheduleSituationalFilter, includePlayoffs: true },
          opponentRecords,
          divisionHistory,
          season,
          () => teamId ?? undefined,
          league,
        ).map((g) => g.scheduleKey),
      )
    : null;
  const scheduleGameTypeRows = scheduleSituationalKeys ? scheduleGameTypeOnlyRows.filter((row) => scheduleSituationalKeys.has(row.scheduleKey)) : scheduleGameTypeOnlyRows;
  // 延長（Periods 以外のカテゴリ）を選んだときは、延長のあった試合だけを出す（その試合数を添える）
  const scheduleOvertimeOnly = schedulePeriod === "ot" && scheduleBoxTab !== "periods";
  // クラッチタイムも、クラッチタイムになった試合だけを出す（値は試合の生データにクラッチタイムの行を足した写しから。shared/clutchGame.ts。設計書375章）
  const scheduleClutchOnly = schedulePeriod === "clutch" && scheduleBoxTab !== "periods";
  const scheduleFilteredRows = scheduleOvertimeOnly
    ? scheduleGameTypeRows.filter((row) => (gameLogsByScheduleKey.get(row.scheduleKey)?.overtimes ?? 0) > 0)
    : scheduleClutchOnly
      ? scheduleGameTypeRows.filter((row) => gameLogsByScheduleKey.get(row.scheduleKey)?.clutchGame === true)
      : scheduleGameTypeRows;
  // 「日程結果」タブのカテゴリタブ用の列定義。試合詳細ページのボックススコアの列から、チームの表向けに Scoring の %系だけ直したもの
  // （%3PM〜%2PA は FGA に占める割合、%PTS・%FGM・%FGA・%FTM・%FTA は外す。teamBoxscoreColumns.ts。DESIGN.md 136章）
  // ファウルの列は、このシーズンが2026-27以降ならTF1・TF2・FLAG・DISR、それ以前ならUFOUL・TF（DESIGN.md 16-8章）
  const foulSplit = foulColumnsSplit([season]);
  const scheduleBoxColumns = scheduleBoxTab === "periods" ? [] : teamBoxscoreColumnsFor(scheduleBoxTab, foulSplit);
  // Misc・Scoringタブの末尾にベンチ得点・スタメン得点を足す（他の表と同じ置き場所）。TeamGameLogにだけある値のため、Q別/前後半の表示では「-」
  const scheduleFlowKeys: ScheduleFlowKey[] = scheduleBoxTab === "misc" ? ["maxlead", "maxrun"] : [];
  const schedulePointsColumns = scheduleBoxTab === "periods" ? [] : teamPointsExtraColumnsForTab(scheduleBoxTab).filter((c) => SCHEDULE_POINTS_COLUMN_KEYS.has(c.key));
  // 日程結果の1試合のボックススコアの合計（表と並べ替えで使う。同じ試合は1回だけ作る）
  const scheduleBoxTotalsByKey = new Map<string, TeamGameBoxTotals | null>();
  const scheduleBoxTotalsOf = (row: TeamScheduleRow): TeamGameBoxTotals | null => {
    const cached = scheduleBoxTotalsByKey.get(row.scheduleKey);
    if (cached !== undefined) return cached;
    const rawGame = statsRawGames.get(row.scheduleKey);
    const game = rawGame && scheduleClutchOnly ? gameWithClutchView(rawGame) : rawGame;
    const totals = game
      ? buildTeamGameBoxTotals(
          game,
          row.isHome,
          schedulePeriodOption,
          teamYahooPbp.get(row.scheduleKey)?.turnovers ?? [],
          scheduleShotChartSupported,
          yahooPbpSupported,
        )
      : null;
    scheduleBoxTotalsByKey.set(row.scheduleKey, totals);
    return totals;
  };
  const scheduleLeadSortValues: Record<string, (row: TeamScheduleRow) => SortValue> = {
    date: (row) => `${row.date} ${row.tipoffTime ?? ""}`,
    opponent: (row) => teamNameSortValue(row.opponentTeamId, row.opponentName),
    result: (row) => (row.status === "final" && row.teamScore != null && row.opponentScore != null ? row.teamScore - row.opponentScore : null),
    venue: (row) => row.venue,
  };
  // Periods（DESIGN.md 226章）: ラインスコア。1Q〜4Qと延長が1本までは試合ログから、2本以上の延長は読み込み済みの生データの公式のクォーター別スコアから
  const scheduleLinescores = new Map<string, Linescore | null>();
  if (scheduleBoxTab === "periods") {
    for (const row of scheduleFilteredRows) {
      const log = gameLogsByScheduleKey.get(row.scheduleKey);
      scheduleLinescores.set(row.scheduleKey, log ? gameLinescore(log, statsRawGames.get(row.scheduleKey)) : null);
    }
  }
  const scheduleOvertimeLabels = linescoreOvertimeLabels(Math.max(0, ...[...scheduleLinescores.values()].map((l) => l?.overtimes ?? 0)));
  const scheduleLinescoreFromPbp = [...scheduleLinescores.values()].some((l) => (l?.fromPbp.length ?? 0) > 0);
  const scheduleLinescoreMissing = scheduleFilteredRows.filter((r) => r.status === "final" && !r.resultOnly && scheduleLinescores.get(r.scheduleKey) === null).length;
  const schedulePointsSupported = !schedulePeriodOption?.periods;
  const scheduleShotChartSupported = isShotChartSupported(coverage);
  // Misc/スコアリングタブのPBPタグ集計にはYahoo PBPも必要。season対応でも該当試合の取得が
  // 終わっていない間は誤って「0件」と表示しないよう、読み込み中はテーブル全体を「読み込み中」にする
  const scheduleDataLoading = statsRawGamesLoading || (yahooPbpSupported && teamYahooPbpLoading);

  // 各タブの表・セクションに出す「選択中の条件」（Batch 3、DESIGN.md 97章）。
  // 軸ごとのラベル関数（src/lib/conditionLabels.ts）を、セクションごとに実際に効いている軸だけ並べて合成する。
  // 効かない軸（シーズン通算値のみのセクション等）は固定ラベルで明示する
  const seasonLabel = `${season}シーズン`;
  // 「シーズン別成績」は新しいシーズンから順に表示する（seasons.json由来の並びは古い順）
  const seasonHistoryDesc = seasonHistory ? [...seasonHistory].sort((a, b) => b.season.localeCompare(a.season)) : null;
  // Periods（DESIGN.md 226章）: シーズンごとの区間別の得点・失点。レギュラーシーズンの試合ログ（通算成績と同じ careerData）から合計する
  const seasonPeriodRows: { season: string; scoring: PeriodScoringRow }[] =
    seasonBoxTab === "periods" && seasonHistoryDesc && careerData
      ? seasonHistoryDesc.map((r) => ({
          season: r.season,
          scoring: aggregatePeriodScoring(filterByGameType(careerData.find((c) => c.season === r.season)?.logs ?? [], "regular")),
        }))
      : [];
  // Streaks（DESIGN.md 261・262章）: シーズンごとの連勝・連敗。レギュラーシーズンだけ・結果だけの試合（不戦勝など）も数える（全チームの Streaks・順位表・クラブレコードと同じ部品）。
  // 続いている連続は、そのシーズンがまだ終わっていないとき（今のシーズンで、7・8月のオフでなく、レギュラーシーズンの全試合が終わっていない）に「継続中」
  const streaksSeasonRunning = (s: string) => !isOffseasonMonth() && !isPastSeason(s) && !completedRegularSeasons?.has(s);
  const streaksLogsOf = (s: string): TeamGameLog[] => {
    const logs = careerData?.find((c) => c.season === s)?.logs ?? [];
    return filterByGameType([...logs, ...resultOnlyLogsForTeam(resultOnlyBySeason?.get(s), team.teamId, new Set(logs.map((l) => l.scheduleKey)))], "regular");
  };
  const seasonStreakRows =
    seasonBoxTab === "streaks" && seasonHistoryDesc && careerData
      ? seasonHistoryDesc.map((r) => ({
          season: r.season,
          teamName: r.teamName,
          row: buildStreakTeamRow({ teamId: team.teamId, teamName: r.teamName }, r.season, streaksLogsOf(r.season), streaksSeasonRunning(r.season)),
        }))
      : [];
  // 選んだシーズンのすべての連勝・連敗（2連以上）。始まった順（古い順）
  const selectedSeasonRuns =
    seasonBoxTab === "streaks" && careerData
      ? (["win", "loss"] as const)
          .flatMap((kind) => streakRunsOfSeason(season, streaksLogsOf(season), kind, streaksSeasonRunning(season)).map((run) => ({ kind, run })))
          .sort((a, b) => a.run.first.date.localeCompare(b.run.first.date) || a.run.first.scheduleKey.localeCompare(b.run.first.scheduleKey))
      : [];
  // シーズン別成績のMiscは、表のシーズンがすべて2026-27以降のときだけ、ファウルの列をTF1・TF2・FLAG・DISRにする（DESIGN.md 16-8章）
  const seasonBoxFoulSplit = foulColumnsSplit((seasonHistoryDesc ?? []).map((r) => r.season));
  // 区間を選んでいるときの、シーズンごとの行（索引から。レギュラーシーズンだけ）。選んでいないときは null
  const seasonPeriodTableRows =
    seasonBoxPeriodOn && seasonBoxTab !== "timeToShot" && seasonHistoryDesc && careerData
      ? new Map(
          seasonHistoryDesc.map((r) => [
            r.season,
            buildSeasonPeriodRow(
              r.season,
              seasonPeriodSources.states.get(r.season),
              filterByGameType(careerData.find((c) => c.season === r.season)?.logs ?? [], "regular"),
              seasonBoxPeriodValue as TeamPeriodValue,
              EMPTY_TOTALS,
            ),
          ]),
        )
      : null;
  // 区間を選んだとき、列の値は全チームスタッツと同じ列の式で出す（名前で引く）。引けない列は「-」
  const seasonPeriodFmt = seasonPeriodTableRows
    ? seasonPeriodFormatters(seasonBoxDisplayMode, seasonBoxPerspective, seasonBoxFoulSplit)
    : null;
  const seasonClassFmt = seasonClassFormatters(seasonBoxDisplayMode, seasonBoxPerspective, seasonBoxFoulSplit);
  const seasonTableColumns =
    seasonBoxTab === "traditional" || seasonBoxTab === "advanced" || seasonBoxTab === "misc" || seasonBoxTab === "scoring"
      ? teamSeasonBoxColumns(seasonBoxTab, seasonBoxFoulSplit)
      : [];
  // 数字の下の順位と、上位3位・下位3位の色（DESIGN.md 406章）。表の条件（シーズン・平均／合計・視点・Q別・登録区分）での、そのリーグの全チームの中の順位
  const rankCategories: readonly [BoxscoreTabKey] | readonly [BoxscoreTabKey, BoxscoreTabKey] =
    seasonBoxTab === "scoring" ? ["scoring", "misc"] : seasonBoxTab === "traditional" || seasonBoxTab === "advanced" || seasonBoxTab === "misc" ? [seasonBoxTab] : ["traditional"];
  const seasonRankOn = showTeamRank && tab === "teamStats" && seasonTableColumns.length > 0;
  // シーズン別の表で共通の、左側の列の並べ替えの値
  const seasonBaseSortValues: Record<string, (r: SeasonRecord) => SortValue> = {
    season: (r) => r.season,
    team: (r) => teamNameSortValue(teamId, r.teamName),
    games: (r) => r.team.gamesPlayed,
    record: (r) => recordSortValue(r.team.wins, r.team.losses),
    winPct: (r) => safeDiv(r.team.wins, r.team.wins + r.team.losses),
  };
  // On-Court Foreign のグラフ（区間）: 各シーズンの人数別の在コート時間を索引から足す。値が出せないシーズンは理由つきで注記する
  const seasonForeignPeriodShares: Map<string, ForeignShare> | undefined = (() => {
    if (!seasonPeriodTableRows || seasonBoxTab !== "foreignPlayers") return undefined;
    const m = new Map<string, ForeignShare>();
    for (const r of seasonPeriodTableRows.values()) {
      const st = seasonPeriodSources.states.get(r.season);
      if (st?.status !== "ready" || !hasForeignColumns(st.source)) continue;
      const logs = filterByGameType(careerData?.find((c) => c.season === r.season)?.logs ?? [], "regular");
      const sum = sumForeignCourt(st.source, logs, seasonBoxPeriodValue as ForeignPeriodValue, "own");
      if (sum && sum.games > 0) m.set(r.season, foreignShareFromSeconds(sum.seconds, sum.games));
    }
    return m;
  })();
  const seasonForeignPeriodIssues = (() => {
    const unreadable: string[] = [];
    const empty: string[] = [];
    if (!seasonPeriodTableRows || seasonBoxTab !== "foreignPlayers") return { unreadable, empty };
    for (const r of seasonPeriodTableRows.values()) {
      const st = seasonPeriodSources.states.get(r.season);
      if (st?.status === "loading" || !st) continue;
      if (st.status === "unreadable" || !hasForeignColumns(st.source)) unreadable.push(r.season);
      else if (!seasonForeignPeriodShares?.has(r.season)) empty.push(r.season);
    }
    return { unreadable, empty };
  })();
  // Scoring % のグラフ（区間）: 各シーズンの区間の合計から得点構成・登録区分・FG試投構成を出す
  const seasonPeriodShareTotals = seasonPeriodTableRows
    ? new Map([...seasonPeriodTableRows.values()].filter((r) => r.status === "ready").map((r) => [r.season, { games: r.games.length, totals: r.totals }] as const))
    : undefined;
  const seasonPeriodFgaBySeason = seasonPeriodTableRows
    ? new Map(
        [...seasonPeriodTableRows.values()]
          .filter((r) => r.status === "ready")
          .map((r) => [
            r.season,
            {
              own: fgaShare({ games: r.games.length, tpa: r.totals.tpa, mid2a: r.totals.mid2a, paint2a: r.totals.paint2a }),
              opponent: fgaShare({ games: r.games.length, tpa: r.totals.oppTpa, mid2a: r.totals.oppMid2a, paint2a: r.totals.oppPaint2a }),
            },
          ] as const),
      )
    : null;
  const seasonBoxConditions = composeLabels(
    teamBoxCategoryLabel(seasonBoxTab),
    seasonBoxPeriodOn && periodLabels(seasonPeriodOption(seasonBoxPeriodValue)),
    seasonBoxTab !== "forcedTurnovers" && seasonBoxTab !== "streaks" && !seasonShareTab && displayModeLabels(seasonBoxDisplayMode),
    seasonBoxTab !== "shooting" && seasonBoxTab !== "forcedTurnovers" && seasonBoxTab !== "foreignPlayers" && seasonBoxTab !== "streaks" && perspectiveLabels(seasonBoxPerspective),
    gameTypeLabels("regular", null),
  );
  const teamLeadersConditions = composeLabels(
    seasonLabel,
    classificationLabels(teamLeadersJpOnly ? "日本人" : "all"),
    gameTypeLabels("regular", null),
    ...eligibilityLabels({ gamesRatio: teamLeadersGamesRatio, gamesRatioMax: teamLeadersGamesRatioMax, achievable: teamLeadersAchievable }),
  );
  const situationalRecordConditions = composeLabels(seasonLabel, gameTypeLabels(situationalRecordGameType, season));
  const situationalRecordSaveConditions = composeLabels(gameTypeLabels(situationalRecordGameType, season));
  // 「チーム内リーダー」の掲載基準（出場率）。ランキングページと同じ popover＋EligibilitySlider
  const teamLeadersEligibilitySummary = eligibilityLabels({ gamesRatio: teamLeadersGamesRatio, gamesRatioMax: teamLeadersGamesRatioMax, achievable: teamLeadersAchievable }).join(LABEL_SEPARATOR);
  const teamLeadersEligibilityAxis: FilterAxis = {
    kind: "popover",
    id: "teamLeadersEligibility",
    label: "掲載基準",
    tier: "primary",
    value: `${Math.round(teamLeadersGamesRatio * 100)}-${Math.round(teamLeadersGamesRatioMax * 100)}|${teamLeadersAchievable ? "ach" : ""}`,
    defaultValue: `${Math.round(MIN_GAMES_PLAYED_RATIO_FOR_RANKING * 100)}-100|`,
    onChange: () => {
      setTeamLeadersGamesRatio(MIN_GAMES_PLAYED_RATIO_FOR_RANKING);
      setTeamLeadersGamesRatioMax(1);
      setTeamLeadersAchievable(false);
    },
    summary: teamLeadersEligibilitySummary,
    chipValue: teamLeadersEligibilitySummary,
    content: (
      <>
        <GamesPlayedRatioSlider
          label="出場率"
          min={Math.round(teamLeadersGamesRatio * 100)}
          max={Math.round(teamLeadersGamesRatioMax * 100)}
          onChange={(a, b) => {
            setTeamLeadersGamesRatio(a / 100);
            setTeamLeadersGamesRatioMax(b / 100);
          }}
        />
        {teamLeadersAchievableSupported && (
          <AchievableCheckbox checked={teamLeadersAchievable} onChange={setTeamLeadersAchievable} />
        )}
      </>
    ),
  };
  // 「シチュエーション別成績」: 行がシチュエーション自体のため、S軸（詳細フィルタ）は持たない
  // 保存画像のタイトルに表の名前と視点を入れ、サブタイトルには効いている条件だけを置く（全チームスタッツと同じ書き方。DESIGN.md 456章）
  const situationalTeamConditions = composeLabels(
    displayModeLabels(situationalTeamDisplayMode),
    gameTypeLabels(situationalTeamGameType, season),
    situationalTeamBoxTab !== "periods" && periodLabels(situationalTeamPeriodOption),
  );
  const situationalTeamTitlePerspective: TitlePerspective = situationalTeamBoxTab === "shooting" ? "own" : situationalTeamPerspective;
  const situationalTeamTitle = `${season}シーズン ${team.teamName}　シチュエーション別成績：${teamBoxCategoryLabel(situationalTeamBoxTab)}${perspectiveTitleSuffix(situationalTeamTitlePerspective)}`;
  const situationalTeamSaveFilename = buildExportFilename([
    `${season}シーズン`,
    team.teamName,
    "シチュエーション別成績",
    `${teamBoxCategoryLabel(situationalTeamBoxTab)}タブ`,
    ...(perspectiveFilePart(situationalTeamTitlePerspective) ? [perspectiveFilePart(situationalTeamTitlePerspective)!] : []),
    ...situationalTeamConditions,
  ]);
  const situationalTeamSaveReason =
    (situationalIndexMode ? situationalPeriodLoading : statsRawGamesLoading && situationalTeamBoxTab !== "periods") || (situationalTeamBoxTab === "shooting" && teamYahooPbpLoading)
      ? "記録を読み込み中です。"
      : (situationalTeamBoxTab === "periods" ? situationalPeriodGroups.length === 0 : situationalTeamGroups.length === 0)
        ? "保存できる表がありません。"
        : undefined;
  situationalSaveFilename.current = situationalTeamSaveFilename;
  const situationalSaveKeys: (BoxscoreTabKey | "shooting" | "periods")[] = [...BOXSCORE_TABS.map((t) => t.key), "shooting", "periods"];
  const situationalSaveChoices: ExportChoice[] = situationalSaveKeys.map((key) => ({
    key,
    label: teamBoxCategoryLabel(key),
    targetRef: situationalSaveRef,
    filename: "",
    baseDate: { kind: "season", season, gameType: situationalTeamGameType },
    filenameOf: () => situationalSaveFilename.current,
    activate: async () => {
      if (situationalSaveOriginal.current === null) situationalSaveOriginal.current = situationalTeamBoxTab;
      setSituationalTeamBoxTab(key);
      await waitForSaveRender(() => situationalSaveRef.current, key);
    },
  }));
  // 概要タブの保存: 円グラフ・シチュエーション別勝敗・Q別・延長リード状況（延長リード状況は閉じていれば保存の間だけ開く）
  const overviewBase = { kind: "season", season, gameType: situationalRecordGameType } as const;
  const overviewName = [`${season}シーズン`, team.teamName];
  const overviewSaveChoices: ExportChoice[] = [
    { key: "pie", label: "得点構成／失点構成（円グラフ）", targetRef: overviewPieRef, filename: buildExportFilename([...overviewName, "得点構成・失点構成", ...composeLabels(gameTypeLabels("regular", season))]), baseDate: { kind: "season", season, gameType: "regular" } },
    { key: "record", label: "シチュエーション別勝敗", targetRef: overviewRecordRef, filename: buildExportFilename([...overviewName, "シチュエーション別勝敗", ...situationalRecordSaveConditions]), baseDate: overviewBase },
    {
      key: "lead",
      label: "Q別・延長リード状況",
      targetRef: overviewLeadRef,
      filename: buildExportFilename([...overviewName, "Q別・延長リード状況", ...situationalRecordSaveConditions]),
      baseDate: overviewBase,
      activate: async () => {
        if (overviewLeadWasOpen.current === null) overviewLeadWasOpen.current = situationalRecordRawExpanded;
        setSituationalRecordRawExpanded(true);
        await waitForSaveRender(() => overviewLeadRef.current, "lead");
      },
    },
  ];
  const overviewSaveDefaultKeys = ["pie", "record", ...(situationalRecordRawExpanded ? ["lead"] : [])];
  const restoreOverviewLead = () => {
    if (overviewLeadWasOpen.current === false) setSituationalRecordRawExpanded(false);
    overviewLeadWasOpen.current = null;
  };
  const restoreSituationalTab = () => {
    if (situationalSaveOriginal.current !== null) setSituationalTeamBoxTab(situationalSaveOriginal.current as BoxscoreTabKey | "shooting" | "periods");
    situationalSaveOriginal.current = null;
  };
  // フィルタバー（DESIGN.md 105章 B4）。ショットチャート専用の絞り込み（旧・チームスタッツの共有バーから独立させた。118章）
  const teamShotChartFilterAxes: FilterAxis[] = [
    gameTypeAxis(teamShotChartGameType, setTeamShotChartGameType, season),
    periodAxis(teamShotChartPeriod, setTeamShotChartPeriod, SEASON_PERIOD_OPTIONS_NO_CLUTCH),
    ...situationalAxes(teamShotChartFilter, setTeamShotChartFilter, {
      opponentWinRateSupported: !!opponentRecords,
      opponentLatestWinRateSupported: !!opponentRecords?.latestWinRates,
      ownTeamDivisionSupported: !!divisionHistory,
      opponentDivisions: opponentDivisionChoices(divisionHistory, season, league),
    }),
  ];
  const clearTeamShotChartFilters = () => {
    setTeamShotChartGameType("regular");
    setTeamShotChartPeriod("all");
    setTeamShotChartFilter({ range: { kind: "all" } });
  };
  const playerStatsShooting = playerStatsBoxTab === "shooting";
  const playerStatsFilterAxes: FilterAxis[] = [
    gameTypeAxis(playerStatsGameType, setPlayerStatsGameType, season),
    displayModeAxis(playerStatsDisplayMode, setPlayerStatsDisplayMode),
    periodAxis(playerStatsPeriod, setPlayerStatsPeriod, SEASON_PERIOD_OPTIONS, {
      disabledReason: playerStatsShooting ? `${CATEGORY_LABELS.shooting}はQ別/前後半の対象外です。` : undefined,
    }),
    {
      kind: "select",
      id: "situation",
      label: "シチュエーション",
      tier: "primary",
      value: playerStatsSituationFound ? playerStatsSituation : "",
      defaultValue: "",
      onChange: setPlayerStatsSituation,
      chipValue: playerStatsSituationFound ? situationText(playerStatsSituationFound.group, playerStatsSituationFound.row) : undefined,
      options: [
        { value: "", label: "指定なし" },
        ...playerStatsSituationGroups.flatMap((g) => g.rows.map((r) => ({ value: situationValue(g.key, r.key), label: r.label, group: g.label }))),
      ],
    },
    ...situationalAxes(playerStatsFilter, setPlayerStatsFilter, {
      opponentWinRateSupported: !!opponentRecords,
      opponentLatestWinRateSupported: !!opponentRecords?.latestWinRates,
      ownTeamDivisionSupported: !!divisionHistory,
      opponentDivisions: opponentDivisionChoices(divisionHistory, season, league),
    }),
  ];
  const clearPlayerStatsFilters = () => {
    setPlayerStatsGameType("regular");
    setPlayerStatsDisplayMode("perGame");
    setPlayerStatsPeriod("all");
    setPlayerStatsFilter({ range: { kind: "all" } });
    setPlayerStatsSituation("");
  };
  const teamShotChartConditions = composeLabels(
    seasonLabel,
    gameTypeLabels(teamShotChartGameType, season),
    situationalFilterLabels(teamShotChartFilter),
    periodLabels(teamShotChartPeriodOption),
  );
  // シューティングタブは試合単位のシュートを集計するだけでQ別/前後半に対応していないため、
  // Q別/前後半が選ばれているときはその旨を明示する（試合全体のときは通常どおりP軸を出す）
  const playerStatsTitle = {
    title: `${seasonLabel} 選手スタッツ：${teamBoxCategoryLabel(playerStatsBoxTab)}`,
    conditions: composeLabels(
      playerStatsSituationFound ? situationText(playerStatsSituationFound.group, playerStatsSituationFound.row) : null,
      displayModeLabels(playerStatsDisplayMode),
      gameTypeLabels(playerStatsGameType, season),
      situationalFilterLabels(playerStatsFilter),
      playerStatsBoxTab === "shooting" && playerStatsPeriodOption?.periods
        ? `※${CATEGORY_LABELS.shooting}はQ別/前後半の対象外`
        : periodLabels(playerStatsPeriodOption),
    ),
  };
  // 選手スタッツの保存（タブをチェックで選ぶ。シチュエーション別成績の保存と同じ形。設計書518章）
  const playerStatsExportTitle = `${season}シーズン ${team.teamName}　選手スタッツ：${teamBoxCategoryLabel(playerStatsBoxTab)}`;
  playerStatsSaveFilename.current = buildExportFilename([
    `${season}シーズン`,
    team.teamName,
    "選手スタッツ",
    `${teamBoxCategoryLabel(playerStatsBoxTab)}タブ`,
    ...playerStatsTitle.conditions,
  ]);
  const playerStatsSaveKeys: (SeasonBoxTabKey | "shooting" | "onoff")[] = [...SEASON_BOX_TABS.map((t) => t.key), "shooting", "onoff"];
  const playerStatsSaveChoices: ExportChoice[] = playerStatsSaveKeys.map((key) => ({
    key,
    label: teamBoxCategoryLabel(key),
    targetRef: playerStatsSaveRef,
    filename: "",
    baseDate: { kind: "season", season, gameType: playerStatsGameType },
    filenameOf: () => playerStatsSaveFilename.current,
    activate: async () => {
      if (playerStatsSaveOriginal.current === null) playerStatsSaveOriginal.current = playerStatsBoxTab;
      setPlayerStatsBoxTab(key);
      await waitForSaveRender(() => playerStatsSaveRef.current, key);
    },
  }));
  const restorePlayerStatsTab = () => {
    if (playerStatsSaveOriginal.current !== null) setPlayerStatsBoxTab(playerStatsSaveOriginal.current);
    playerStatsSaveOriginal.current = null;
  };
  const playerStatsSaveReason =
    playerStatsCandidatesLoading || !playerStatsRows || playerStatsPeriodLoading
      ? "記録を読み込み中です。"
      : playerStatsRows.length === 0
        ? "保存できる表がありません。"
        : undefined;
  const clearScheduleFilters = () => {
    setScheduleTeamPerspective("own");
    setScheduleGameType("both");
    setSchedulePeriod("all");
    setScheduleSituationalFilter({ range: { kind: "all" } });
  };
  const scheduleTitle = {
    title: `${seasonLabel} 日程結果：${teamBoxCategoryLabel(scheduleBoxTab)}`,
    conditions:
      scheduleBoxTab === "periods"
        ? composeLabels(gameTypeLabels(scheduleGameType, season), situationalFilterLabels(scheduleSituationalFilter))
        : composeLabels(
            perspectiveLabels(scheduleTeamPerspective),
            gameTypeLabels(scheduleGameType, season),
            situationalFilterLabels(scheduleSituationalFilter),
            periodLabels(schedulePeriodOption),
          ),
  };
  const careerRangeLabel =
    careerData && careerData.length > 0 ? `${careerData[0]!.season}〜${careerData[careerData.length - 1]!.season}シーズン` : null;
  const careerConditions = composeLabels(careerRangeLabel, gameTypeLabels(careerGameTypeFilter, null));
  // 「比較」タブ: 各スロットの選択内容（シーズン・シチュエーション）をタイトルに、共通の軸（カテゴリ・V・G）を条件行に出す
  const compareSlotDescriptions = compareSlots
    .filter((slot) => slot.season)
    .map((slot) => `${slot.league ? `${LEAGUE_TEAM_NAME} ` : ""}${slot.season}${formerSeasonSuffix(slot.season!, league)}（${joinLabels(situationalFilterLabels(slot.filter))}）`);
  const compareTitle = {
    title: `${team.teamName} 比較：${compareSlotDescriptions.join(" vs ")}`,
    conditions: composeLabels(
      teamBoxCategoryLabel(compareTab),
      perspectiveLabels(comparePerspective),
      gameTypeLabels(compareGameType, null),
    ),
  };

  const radarData = teams && teams.length > 1 ? buildRadarData(team, teams) : [];

  const clearLineupFilters = () => {
    setLineupOcGameType("both");
    setLineupOcPeriod("all");
    setLineupOcDisplay("perGame");
    setLineupSituationalFilter({ range: { kind: "all" } });
  };
  const lineupSaveName = [`${season}シーズン`, team.teamName];
  const lineupSaveChoices: ExportChoice[] = (
    [
      {
        key: "oc",
        label: "オンザコート別",
        gameType: lineupOcFromIndex ? lineupOcGameType : "both",
        disabledReason: lineupOcSummary ? undefined : "オンザコート別の表がありません。",
      },
      { key: "common", label: "よく使われるラインナップ", gameType: lineupTableGameType, disabledReason: undefined },
      {
        key: "starting",
        label: "スタメンの全パターン",
        gameType: lineupTableGameType,
        disabledReason: startingLineupRows && startingLineupRows.length > 0 ? undefined : "スタメンの全パターンの表がありません。",
      },
      {
        key: "search",
        label: "ラインナップ検索の検索結果",
        gameType: lineupSearchInfo.gameType,
        disabledReason: !lineupStintsSupported ? "このシーズンはラインナップ検索を使えません。" : lineupSearchInfo.selected === 0 ? "ラインナップ検索で選手を選ぶと保存できます。" : undefined,
      },
    ] as const
  ).map((c) => ({
    key: c.key,
    label: c.label,
    targetRef: lineupSaveRef,
    filename: buildExportFilename([...lineupSaveName, c.key === "search" ? "ラインナップ検索" : c.label]),
    baseDate: { kind: "season", season, gameType: c.gameType },
    disabledReason: c.disabledReason,
    activate: async () => {
      setLineupSaveKey(c.key);
      await waitForSaveRender(() => lineupSaveRef.current, c.key);
    },
  }));
  const lineupSaveBaseGameType =
    lineupSaveKey === "oc" ? (lineupOcFromIndex ? lineupOcGameType : "both") : lineupSaveKey === "search" ? lineupSearchInfo.gameType : lineupTableGameType;

  // ラインナップタブの「オンザコート別」「よく使われるラインナップ」。画面と保存画像（exporting。見出しを保存画像の形にし、操作の部品を出さない）で同じ中身（DESIGN.md 483章）
  const renderLineupOc = (exporting: boolean, summary: NonNullable<typeof lineupOcSummary>) => (
    <>
                  {exporting ? (
                    <ConditionTitle title={`${season}シーズン ${team.teamName}　オンザコート別`} periodHead={lineupOcFromIndex ? periodTitleHead(seasonPeriodOption(lineupOcPeriodValue)) : undefined} periodHeadAfter={`${team.teamName}　`} exportScope={`${season}シーズン`} conditions={composeLabels(
                      lineupOcFromIndex ? displayModeLabels(lineupOcDisplay) : displayModeLabels("total"),
                      lineupOcFromIndex ? gameTypeLabels(lineupOcGameType, season) : gameTypeLabels("both", season),
                      lineupOcFromIndex ? situationalFilterLabels(lineupSituationalFilter) : null,
                      lineupOcFromIndex ? periodLabels(seasonPeriodOption(lineupOcPeriodValue)) : null,
                    )} />
                  ) : (
                    <>
                      <h4 className="lineup-oc-heading">オンザコート別</h4>
                  <ConditionLine
                    conditions={composeLabels(
                      lineupOcFromIndex ? displayModeLabels(lineupOcDisplay) : displayModeLabels("total"),
                      lineupOcFromIndex ? gameTypeLabels(lineupOcGameType, season) : gameTypeLabels("both", season),
                      lineupOcFromIndex ? situationalFilterLabels(lineupSituationalFilter) : null,
                      lineupOcFromIndex ? periodLabels(seasonPeriodOption(lineupOcPeriodValue)) : null,
                    )}
                  />
                    </>
                  )}
                  {lineupOcFromIndex && lineupOcFromIndex.games === 0 ? (
                    <p className="empty-message">この条件に当てはまる試合はありません</p>
                  ) : (
                    <TeamLineupOnCourtSummary
                      rows={summary.rows}
                      totals={lineupOcTotals}
                      totalRatings={summary.total}
                      real={summary.real}
                      color={accentColor ?? "var(--accent)"}
                      selected={activeLineupOc}
                      onSelect={exporting ? () => undefined : (c) => setLineupOcFilter(activeLineupOc === c ? undefined : c)}
                      perGame={lineupOcPerGame}
                      table={lineupOcSort}
                    />
                  )}
                  {lineupOcFromIndex && lineupOcDisplay === "perGame" && (
                    <p className="rule-change-footnote">
                      ※ 1試合平均は、
                      {lineupOcPeriodValue === "ot"
                        ? `延長のあった${lineupOcFromIndex.games}試合`
                        : lineupOcPeriodValue === "clutch"
                          ? `クラッチタイムになった${lineupOcFromIndex.games}試合`
                          : `この条件のチームの全${lineupOcFromIndex.games}試合`}
                      で割っています（その人数の時間が無かった試合も含みます）。
                    </p>
                  )}
                  {lineupOcFromIndex && lineupOcPeriodValue === "ot" && lineupOcDisplay !== "perGame" && (
                    <p className="rule-change-footnote">※ 延長は、延長のあった{lineupOcFromIndex.games}試合のすべての延長の合計です。</p>
                  )}
                  {lineupOcFromIndex && lineupOcPeriodValue !== "all" && lineupOcPeriodValue !== "ot" && lineupOcPeriodValue !== "clutch" && lineupOcGameType !== "regular" && hasShortGameSeason([season]) && (
                    <p className="rule-change-footnote">※ {shortGamesPeriodNote(league)}</p>
                  )}
                  {lineupOcFromIndex && lineupOcPeriodValue !== "all" && lineupOcPeriodValue !== "ot" && lineupOcPeriodValue !== "clutch" && lineupOcGameType !== "playoff" && hasManualBoxscoreSeason([season]) && (
                    <p className="rule-change-footnote">※ {MANUAL_BOXSCORE_PERIOD_NOTE}</p>
                  )}
                  {!summary.real && (
                    <p className="rule-change-footnote">
                      ※ ORtg・DRtg・NetRtg は、{ESTIMATED_RATING_NOTE}
                      {lineupOcFromIndex ? "（この条件のチームの攻撃回数を、時間の割合で人数ごとに分けています）" : "（チームのシーズン平均のペースで時間から按分）"}
                    </p>
                  )}
                </>
  );
  // ラインナップタブの「スタメンの全パターン」。画面と保存画像で同じ中身
  const renderStartingLineups = (exporting: boolean) => {
    const conditions = composeLabels(
      displayModeLabels(lineupTableColumns),
      gameTypeLabels(lineupTableGameType, season),
      lineupSituationalKeys ? situationalFilterLabels(lineupSituationalFilter) : null,
      periodLabels(seasonPeriodOption(lineupTablePeriod)),
    );
    const patterns = startingLineupRows ? `${startingLineupRows.length}パターン` : null;
    const sectionStart =
      lineupTablePeriod === "all" ? "試合開始" : lineupTablePeriod === "ot" ? "それぞれの延長の開始" : `${seasonPeriodOption(lineupTablePeriod).label}の開始`;
    return (
      <>
        {exporting ? (
          <ConditionTitle
            title={`${season}シーズン ${team.teamName}　スタメンの全パターン`}
            periodHead={periodTitleHead(seasonPeriodOption(lineupTablePeriod))}
            periodHeadAfter={`${team.teamName}　`}
            exportScope={`${season}シーズン`}
            conditions={[...(patterns ? [patterns] : []), ...conditions]}
          />
        ) : (
          <>
            <h4 className="lineup-oc-heading lineup-frequent-heading">{`スタメンの全パターン${patterns ? ` ${patterns}` : ""}`}</h4>
            <ConditionLine conditions={conditions} />
          </>
        )}
        {lineupStintsLoading && !startingLineupRows ? (
          <p className="loading">読み込み中...</p>
        ) : !startingLineupRows ? (
          <p className="empty-message">{lineupStintsError ? "出場区間のデータを読み込めませんでした" : "このシーズンのデータには対応していません"}</p>
        ) : startingLineupRows.length === 0 ? (
          <p className="empty-message">この条件に当てはまる試合はありません</p>
        ) : (
          <>
            <StartingLineupsTable
              rows={startingLineupRows}
              mode={lineupTableColumns}
              overtime={lineupTablePeriod === "ot"}
              gameInfo={startingGameInfo}
              playerName={(id) => (exporting ? (playerNameById.get(id) ?? id) : playerLabel(playerNameById.get(id) ?? id))}
              foreignCount={(ids) => lineupForeignCount({ playerIds: ids }, classifyLineupPlayer)}
              maxForeign={lineupMaxForeign}
              profileOf={lineupProfileOf}
              accentColor={accentColor}
              exporting={exporting}
              initialSort={startingSortRef.current}
              onSortChange={exporting ? undefined : (s) => (startingSortRef.current = s)}
            />
            <p className="rule-change-footnote">
              {`※ スタメンは${sectionStart}にコートにいた5人で、数字は最初に誰かが代わるまでの成績です。リード・同点・ビハインドは、最初に誰かが代わった瞬間の試合の点差で数えます。交代なしは、区間の終わりまで誰も代わらなかった回数で、その回は区間の終わりの点差で数えています。`}
            </p>
            {lineupTablePeriod === "ot" && <p className="rule-change-footnote">※ 延長は、延長ごとに1回と数えます。</p>}
            {lineupTableColumns === "perGame" && <p className="rule-change-footnote">※ 平均は、そのスタメンを使った試合で割った平均です。</p>}
            <p className="rule-change-footnote">※ {LINEUP_PROFILE_NOTE}</p>
          </>
        )}
      </>
    );
  };

  const renderLineupCommon = (exporting: boolean) => (
    <>
              {exporting ? (
                <ConditionTitle
                  title={`${season}シーズン ${team.teamName}　よく使われるラインナップ`}
                  periodHead={periodTitleHead(seasonPeriodOption(lineupTablePeriod))}
                  periodHeadAfter={`${team.teamName}　`}
                  exportScope={`${season}シーズン`}
                  conditions={[`${ocEligibleLineups.length}パターン（全${ocAllLineups.length}パターン中）`, ...composeLabels(
                  displayModeLabels(lineupTableColumns),
                  gameTypeLabels(lineupTableGameType, season),
                  lineupSituationalKeys ? situationalFilterLabels(lineupSituationalFilter) : null,
                  periodLabels(seasonPeriodOption(lineupTablePeriod)),
                  `使われた試合の平均${formatBasisSeconds(lineupTableByCondition ? lineupMinAvgSeconds(lineupTablePeriod) : MIN_LINEUP_AVG_SECONDS)}秒以上`,
                  lineupTableByCondition && !lineupTableDefaultCondition
                    ? `使われた試合数が、条件に合うチームの${lineupBasisGames}試合の${Math.round(MIN_LINEUP_GAME_SHARE * 100)}%以上`
                    : `使われた試合数がチームの${Math.round(MIN_LINEUP_GAME_SHARE * 100)}%以上`,
                  lineupOcLabel ? `${lineupOcLabel}の組み合わせ` : null,
                  !lineupTableByCondition && !lineupStintsSupported ? "このシーズンは条件を選べません（この表は合算・試合全体）" : null,
                )]}
                />
              ) : (
                <>
              <h4 className="lineup-oc-heading lineup-frequent-heading">{`よく使われるラインナップ ${ocEligibleLineups.length}パターン（全${ocAllLineups.length}パターン中）`}</h4>
              <ConditionLine
                conditions={composeLabels(
                  displayModeLabels(lineupTableColumns),
                  gameTypeLabels(lineupTableGameType, season),
                  lineupSituationalKeys ? situationalFilterLabels(lineupSituationalFilter) : null,
                  periodLabels(seasonPeriodOption(lineupTablePeriod)),
                  `使われた試合の平均${formatBasisSeconds(lineupTableByCondition ? lineupMinAvgSeconds(lineupTablePeriod) : MIN_LINEUP_AVG_SECONDS)}秒以上`,
                  lineupTableByCondition && !lineupTableDefaultCondition
                    ? `使われた試合数が、条件に合うチームの${lineupBasisGames}試合の${Math.round(MIN_LINEUP_GAME_SHARE * 100)}%以上`
                    : `使われた試合数がチームの${Math.round(MIN_LINEUP_GAME_SHARE * 100)}%以上`,
                  lineupOcLabel ? `${lineupOcLabel}の組み合わせ` : null,
                  !lineupTableByCondition && !lineupStintsSupported ? "このシーズンは条件を選べません（この表は合算・試合全体）" : null,
                )}
              />
                </>
              )}
              {lineupStintsSupported && !lineupTableByCondition && lineupStintsError && (
                <p className="rule-change-footnote">※ 条件別のデータを読めなかったため、合算・試合全体で表示しています。</p>
              )}
              {lineupOcLabel && !exporting && (
                <p className="game-oc-filter-note">
                  {lineupOcLabel}の組み合わせだけを表示しています
                  <button type="button" onClick={() => setLineupOcFilter(undefined)}>
                    すべて表示
                  </button>
                </p>
              )}
          {displayedLineups.length === 0 ? (
            <>
              <p className="empty-message">
                {lineupTableByCondition && tableLineups.length === 0
                  ? "この条件に当てはまる試合はありません"
                  : lineupOcLabel
                    ? "条件を満たす組み合わせはありません"
                    : "条件を満たす組み合わせがまだありません（試合数が増えると表示されます）"}
              </p>
              {!lineupsExpanded && ocAllLineups.length > 0 && !exporting && (
                <button className="load-more-button" type="button" onClick={() => setLineupsExpanded(true)}>
                  {`全パターンを表示（全${ocAllLineups.length}パターン）`}
                </button>
              )}
            </>
          ) : (
            <>
              <div className="table-scroll">
                <table className="sortable-table team-lineups-table">
                  <thead>
                    <tr>
                      <SortTh table={lineupSort} sortKey="oc" className="align-left" title={statDescription("OC", "team")}>OC</SortTh>
                      <SortTh table={lineupSort} sortKey="names" className="align-left">5人の組み合わせ</SortTh>
                      <SortTh table={lineupSort} sortKey="games" className="align-right" title={statDescription("試合数")}>試合数</SortTh>
                      <SortTh table={lineupSort} sortKey="time" className="align-right" title={statDescription(lineupTableColumns === "perGame" ? "平均出場時間" : "出場時間")}>出場時間</SortTh>
                      <SortTh table={lineupSort} sortKey="pts" className="align-right" title={statDescription(lineupTableColumns === "perGame" ? "平均得点" : "得点")}>得点</SortTh>
                      <SortTh table={lineupSort} sortKey="opp" className="align-right" title={statDescription(lineupTableColumns === "perGame" ? "平均失点" : "失点")}>失点</SortTh>
                      <SortTh table={lineupSort} sortKey="net" className="align-right" title={statDescription(lineupTableColumns === "perGame" ? "平均得失点" : "得失点")}>得失点</SortTh>
                      <SortTh table={lineupSort} sortKey="ortg" className="align-right" title={statDescription(lineupRatingsReal ? "ラインナップORtg" : "ORtg（推定）")}>{lineupRatingsReal ? "ORtg" : "ORtg（推定）"}</SortTh>
                      <SortTh table={lineupSort} sortKey="drtg" className="align-right" title={statDescription(lineupRatingsReal ? "ラインナップDRtg" : "DRtg（推定）")}>{lineupRatingsReal ? "DRtg" : "DRtg（推定）"}</SortTh>
                      <SortTh table={lineupSort} sortKey="netrtg" className="align-right" title={statDescription(lineupRatingsReal ? "ラインナップNetRtg" : "NetRtg（推定）")}>{lineupRatingsReal ? "NetRtg" : "NetRtg（推定）"}</SortTh>
                      <SortTh table={lineupSort} sortKey="age" className="align-right" title={statDescription("平均年齢", "team")}>平均年齢</SortTh>
                      <SortTh table={lineupSort} sortKey="height" className="align-right" title={statDescription("平均身長", "team")}>平均身長</SortTh>
                    </tr>
                  </thead>
                  <tbody>
                    {sortRowsBy(displayedLineups, lineupSort.sort, {
                      oc: (l) => lineupForeignCount(l, classifyLineupPlayer),
                      names: (l) => l.playerIds.map((id) => playerLabel(playerNameById.get(id) ?? id)).join(" / "),
                      games: (l) => l.gamesPlayed,
                      time: (l) => (lineupTableColumns === "perGame" ? safeDiv(l.secondsPlayed, l.gamesPlayed) : l.secondsPlayed),
                      pts: (l) => (lineupTableColumns === "perGame" ? safeDiv(l.ownPoints, l.gamesPlayed) : l.ownPoints),
                      opp: (l) => (lineupTableColumns === "perGame" ? safeDiv(l.oppPoints, l.gamesPlayed) : l.oppPoints),
                      net: (l) => (lineupTableColumns === "perGame" ? safeDiv(l.netPoints, l.gamesPlayed) : l.netPoints),
                      ortg: (l) => lineupRatingsOf(l).off,
                      drtg: (l) => lineupRatingsOf(l).def,
                      netrtg: (l) => lineupRatingsOf(l).net,
                      age: (l) => lineupProfileOf(l.playerIds).age.value,
                      height: (l) => lineupProfileOf(l.playerIds).height.value,
                    }).map((l) => {
                      const ratings = lineupRatingsOf(l);
                      const oc = lineupForeignCount(l, classifyLineupPlayer);
                      const profile = lineupProfileOf(l.playerIds);
                      // 試合詳細のラインナップ別成績と同じ塗り（4人はチームカラー、3人はその半分の濃さ）
                      const strength = highlightStrength(oc, lineupMaxForeign);
                      return (
                      <tr
                        key={l.lineupKey}
                        className={[strength ? "row-highlight" : "", strength === "half" ? "row-highlight-half" : ""].filter(Boolean).join(" ") || undefined}
                        style={strength ? ({ "--row-highlight-color": accentColor ?? "var(--accent)" } as CSSProperties) : undefined}
                      >
                        <td className="align-left">{oc === null ? "−" : oc}</td>
                        <td className="align-left">{l.playerIds.map((id) => playerLabel(playerNameById.get(id) ?? id)).join(" / ")}</td>
                        <td className="align-right">{l.gamesPlayed}</td>
                        {/* 平均は、そのラインナップが使われた試合の数（試合数の列）で割る（DESIGN.md 184章） */}
                        {lineupTableColumns === "perGame" ? (
                          <>
                            <td className="align-right">{formatMinutesColon(safeDiv(l.secondsPlayed / 60, l.gamesPlayed))}</td>
                            <td className="align-right">{formatDecimal(safeDiv(l.ownPoints, l.gamesPlayed))}</td>
                            <td className="align-right">{formatDecimal(safeDiv(l.oppPoints, l.gamesPlayed))}</td>
                            <td className="align-right">{formatSigned(safeDiv(l.netPoints, l.gamesPlayed))}</td>
                          </>
                        ) : (
                          <>
                            <td className="align-right">{formatMinutesColon(l.secondsPlayed / 60)}</td>
                            <td className="align-right">{l.ownPoints}</td>
                            <td className="align-right">{l.oppPoints}</td>
                            <td className="align-right">{formatSigned(l.netPoints, 0)}</td>
                          </>
                        )}
                        <td className="align-right">{ratings.off !== null ? formatDecimal(ratings.off) : "-"}</td>
                        <td className="align-right">{ratings.def !== null ? formatDecimal(ratings.def) : "-"}</td>
                        <td className="align-right">{ratings.net !== null ? formatSigned(ratings.net) : "-"}</td>
                        <td className="align-right"><LineupAverageValue kind="age" average={profile.age} /></td>
                        <td className="align-right"><LineupAverageValue kind="height" average={profile.height} /></td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {lineupTableColumns === "perGame" && <p className="rule-change-footnote">※ 平均は、その組み合わせが一緒に出た試合で割った平均です。</p>}
              {!lineupRatingsReal && <p className="rule-change-footnote">※ {ESTIMATED_RATING_NOTE}</p>}
              <p className="rule-change-footnote">※ {LINEUP_PROFILE_NOTE}</p>
              {ocAllLineups.length > ocEligibleLineups.length && !exporting && (
                <button className="load-more-button" type="button" onClick={() => setLineupsExpanded((v) => !v)}>
                  {lineupsExpanded ? "条件を満たすパターンだけを表示" : `全パターンを表示（全${ocAllLineups.length}パターン）`}
                </button>
              )}
            </>
          )}

            </>
  );

  return (
    <TeamDetailPublicMediaScope season={season} pageTeamId={teamId ?? ""}>
    <PlayerNamePool names={teamPlayers.map((p) => p.name)}>
    <div className="team-detail-page" data-design="v2">
      <div className="team-detail-top-actions">
        <Link to="/teams" className="back-link">
          ← チーム一覧に戻る
        </Link>
        <AiExportButton season={season} teamId={team.teamId} league={league} />
        <SaveMenu />
      </div>

      <div className="team-detail-header" style={accentColor ? { borderTopColor: accentColor } : undefined}>
        <TeamDetailPublicLogo season={season} pageTeamId={teamId ?? ""} teamId={team.teamId} size={56} />
        <div>
          <h1>{team.teamName}</h1>
          <p className="page-subtitle">
            {season}シーズン・{recordLine}
            {overallRankInLeague !== null && (
              <>
                {" "}
                <span title="公式の順位ではなく、全クラブを1つの表に並べた参考の並びです">全体{overallRankInLeague}位（参考）</span>
              </>
            )}
          </p>
          <ResultOnlyNote games={schedule?.resultOnlyGames} teamId={team.teamId} />
          <OtherLeagueSeasonLinks teamId={team.teamId} league={league} divisionHistory={divisionHistory} />
        </div>
      </div>

      <div className="team-header-columns">
        <div className="team-header-info">
          {honors.length > 0 && (
            <div className="honors-groups">
              {HONOR_CATEGORY_ORDER.map((category) => {
                const items = honors.filter((h) => h.category === category);
                if (items.length === 0) return null;
                return (
                  <div className="honors-group" key={category}>
                    <h3>{HONOR_CATEGORY_LABELS[category]}</h3>
                    <ul>
                      {items.map((h, i) => (
                        <li key={`${h.season}-${h.competition}-${i}`} className="honor-item">
                          <span className="honor-season">{h.season}</span>
                          {h.competition}
                          {h.note && category !== "international" && category !== "emperors_cup" && (
                            <span className="honor-note">（{h.note}）</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="team-header-radar">
          {radarData.length === 0 ? (
            <p className="empty-message">比較対象のチームがありません</p>
          ) : (
            <div className="radar-chart-wrapper">
              <ResponsiveContainer width="100%" height={280}>
                <RadarChart data={radarData} outerRadius="72%">
                  <PolarGrid stroke="var(--border)" />
                  <PolarAngleAxis dataKey="label" tick={{ fill: "var(--muted)", fontSize: 12 }} />
                  <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                  <Radar
                    name={team.teamName}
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

      <div className="tab-bar">
        {(Object.keys(TAB_LABELS) as DetailTab[]).map((t) => {
          const reason = league === "one" ? ONE_TEAM_DETAIL_TAB_REASONS[t] : undefined;
          return (
            <button
              key={t}
              className={`tab-button${tab === t ? " active" : ""}`}
              onClick={() => setTab(t)}
              type="button"
              disabled={!!reason}
              title={reason}
            >
              {TAB_LABELS[t]}
            </button>
          );
        })}
      </div>

      {tab === "overview" && (
        <div className="team-tab-panel">
          {TEAM_HEADER_STAT_ROWS.map((row, i) => (
            <div className="stat-grid team-header-stat-grid" key={i}>
              {row.map((def) => (
                <StatTile
                  key={def.key}
                  label={def.label}
                  value={def.format(team)}
                  rank={teams && teams.length > 0 ? formatTeamRank(rankAmongTeams(team, teams, def)) : undefined}
                />
              ))}
            </div>
          ))}

          <MobileCollapse label="円グラフ">
            <ScoringCompositionSection team={team} gameLogs={gameLogs ?? []} color={accentColor} season={season} exportRef={overviewPieRef} />
          </MobileCollapse>

          <ConditionTitle section title="チーム内リーダー" exportScope={`${season}シーズン`} conditions={teamLeadersConditions} />
          <FilterBar
            simple
            stateKey={pk("teamLeadersFilter")}
            axes={[
              simpleSelectAxis({
                id: "teamLeadersScope",
                label: "対象選手",
                options: [
                  { value: "all", label: "チーム全体" },
                  { value: "jp", label: "日本人選手限定" },
                ],
                value: teamLeadersJpOnly ? "jp" : "all",
                onChange: (v) => setTeamLeadersJpOnly(v === "jp"),
              }),
              teamLeadersEligibilityAxis,
            ]}
          />
          {teamLeadersPool.length === 0 ? (
            <p className="empty-message">選手データがありません</p>
          ) : (
            <div className="leaders-grid">
              {(() => {
                const cards = TEAM_INTERNAL_LEADER_STAT_KEYS.map((key) => {
                const def = PLAYER_STAT_DEFS.find((d) => d.key === key);
                if (!def) return null;
                const extraThreshold = EXTRA_ELIGIBILITY_RULES[key]?.defaultValue ?? 0;
                const eligiblePool = filterEligiblePlayers(
                  teamLeadersPool,
                  teams ?? [],
                  teamLeadersGamesRatio,
                  key,
                  extraThreshold,
                  teamLeadersRemaining,
                  teamLeadersGamesRatioMax,
                );
                const top = [...eligiblePool].sort((a, b) => def.value(b) - def.value(a)).slice(0, TEAM_LEADERS_TOP_N);
                const leader = top[0];
                if (!leader) return null;
                return (
                  <div key={key} className="leader-card">
                    <div className="leader-stat-label">{leaderStatLabel(def)}</div>
                    <Link to={`/players/${leader.playerId}`} className="leader-top1">
                      <PlayerPhoto playerId={leader.playerId} size={56} className="leader-photo" season={season} teamId={teamId} />
                      <div className="leader-info">
                        <div className="leader-value">{def.format(leader)}</div>
                        <div className="leader-name">
                          <ResponsivePlayerName name={leader.name} />
                        </div>
                      </div>
                    </Link>
                    {top.length > 1 && (
                      <div className="leader-rest-list">
                        {top.slice(1).map((p, i) => (
                          <div key={p.playerId} className="leader-rest-item">
                            <Link to={`/players/${p.playerId}`} className="leader-rest-item-link">
                              <span className="leader-rest-rank">{i + 2}</span>
                              <span className="leader-rest-name">
                                <ResponsivePlayerName name={p.name} />
                              </span>
                            </Link>
                            <span className="leader-rest-value">{def.format(p)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
                });
                // スマホ幅では PTS/REB/AST の3項目だけを既定で出し、残りはボタンで展開する（広い画面は全項目）
                return (
                  <>
                    {cards.slice(0, TEAM_LEADERS_MOBILE_DEFAULT_COUNT)}
                    <MobileCollapse label="その他の項目">{cards.slice(TEAM_LEADERS_MOBILE_DEFAULT_COUNT)}</MobileCollapse>
                  </>
                );
              })()}
            </div>
          )}

          <ExportImageButton
            multi
            choicesLabel="保存する表・グラフ"
            choices={overviewSaveChoices}
            defaultChoiceKey="record"
            defaultChoiceKeys={overviewSaveDefaultKeys}
            restoreAfterSave={restoreOverviewLead}
            disabledReason={gameLogsLoading ? "記録を読み込み中です。" : undefined}
          />
          <FilterBar
            simple
            stateKey={pk("situationalRecordFilter")}
            axes={[gameTypeAxis(situationalRecordGameType, setSituationalRecordGameType, season)]}
          />
          <ExportTarget ref={overviewRecordRef} className="export-target-standings export-target-narrow" baseDate={{ kind: "season", season, gameType: situationalRecordGameType }}>
          <div data-save-key="record">
          <ConditionTitle title={`${season}シーズン ${team.teamName}　シチュエーション別勝敗`} exportScope={`${season}シーズン`} conditions={situationalRecordSaveConditions} />
          {situationalRecordGroups.some((group) => group.key === "opponentStrength") && (
            <p className="rule-change-footnote">対戦相手の強さの「最新勝率」は相手の対象シーズンの最新勝率（終了後は最終勝率）、「試合時点の勝率」はその試合の前の時点の相手の勝率（相手が{MIN_GAMES_FOR_OPPONENT_WIN_RATE}試合以上を消化した試合だけ）で判定します。「対5割以上」には「対6割以上」も含みます。勝率を出せない相手との試合は対象外です。</p>
          )}
          {gameLogsLoading ? (
            <p className="loading">読み込み中...</p>
          ) : situationalRecordGroups.length === 0 ? (
            <p className="empty-message">対象試合がありません</p>
          ) : (
            <div className="table-scroll">
              <table className="stats-table situational-record-table">
                <thead>
                  <tr>
                    <SortTh table={recordSort} sortKey="label" className="align-left">区分</SortTh>
                    <SortTh table={recordSort} sortKey="games" className="align-right" title={statDescription("試合数")}>試合数</SortTh>
                    <SortTh table={recordSort} sortKey="record" className="align-right" title={statDescription("勝敗")}>勝敗</SortTh>
                    <SortTh table={recordSort} sortKey="winPct" className="align-right" title={statDescription("勝率")}>勝率</SortTh>
                    <SortTh table={recordSort} sortKey="share" className="align-right" title={statDescription("試合割合")}>試合割合</SortTh>
                  </tr>
                </thead>
                <tbody>
                  {situationalRecordGroups.map((group) => (
                    <Fragment key={group.key}>
                      <tr className="situational-group-heading">
                        <td colSpan={5}>{group.label}</td>
                      </tr>
                      {sortRowsBy(group.rows, recordSort.sort, {
                        label: (row) => group.rows.indexOf(row),
                        games: (row) => row.games,
                        record: (row) => recordSortValue(row.wins, row.losses),
                        winPct: (row) => row.winPct,
                        share: (row) => row.gameShare,
                      }).map((row) => (
                        <tr key={row.key}>
                          <td className="align-left">{row.label}</td>
                          <td className="align-right">{row.games}</td>
                          <td className="align-right">{formatRecord(row.wins, row.losses)}</td>
                          <td className="align-right" style={{ background: winPctBackground(row.winPct) }}>
                            {formatWinPct(row.winPct)}
                          </td>
                          <td className="align-right">{formatPct(row.gameShare)}</td>
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          </div>
          </ExportTarget>

          <h3
            className="collapsible-heading"
            onClick={() => setSituationalRecordRawExpanded((v) => !v)}
          >
            {situationalRecordRawExpanded ? "▼ " : "▶ "}
            Q別・延長リード状況
          </h3>
          {!situationalRecordRawExpanded ? null : statsRawGamesLoading || !situationalRecordRawGamesReady ? (
            <>
              <ConditionLine conditions={situationalRecordConditions} />
              <p className="loading">読み込み中...</p>
            </>
          ) : situationalRecordRawGroups.length === 0 ? (
            <>
              <ConditionLine conditions={situationalRecordConditions} />
              <p className="empty-message">対象試合がありません</p>
            </>
          ) : (
            <>
              <ExportTarget ref={overviewLeadRef} className="export-target-standings" baseDate={{ kind: "season", season, gameType: situationalRecordGameType }}>
              <div data-save-key="lead">
              <ConditionTitle title={`${season}シーズン ${team.teamName}　Q別・延長リード状況`} exportScope={`${season}シーズン`} conditions={situationalRecordSaveConditions} />
              <div className="table-scroll">
                <table className="stats-table situational-record-table">
                  <thead>
                    <tr>
                      <SortTh table={leadSort} sortKey="label" className="align-left">区分</SortTh>
                      <SortTh table={leadSort} sortKey="games" className="align-right" title={statDescription("試合数")}>試合数</SortTh>
                      <SortTh table={leadSort} sortKey="record" className="align-right" title={statDescription("勝敗")}>勝敗</SortTh>
                      <SortTh table={leadSort} sortKey="winPct" className="align-right" title={statDescription("勝率")}>勝率</SortTh>
                    <SortTh table={leadSort} sortKey="share" className="align-right" title={statDescription("試合割合")}>試合割合</SortTh>
                    </tr>
                  </thead>
                  <tbody>
                    {situationalRecordRawGroups.map((group) => (
                      <Fragment key={group.key}>
                        <tr className="situational-group-heading">
                          <td colSpan={5}>
                            {group.label}
                            {group.note ? <span className="situational-group-note">{group.note}</span> : null}
                          </td>
                        </tr>
                        {sortRowsBy(group.rows, leadSort.sort, {
                        label: (row) => group.rows.indexOf(row),
                        games: (row) => row.games,
                        record: (row) => recordSortValue(row.wins, row.losses),
                        winPct: (row) => row.winPct,
                        share: (row) => row.gameShare,
                      }).map((row) => (
                          <tr key={row.key}>
                            <td className="align-left">{row.label}</td>
                            <td className="align-right">{row.games}</td>
                            <td className="align-right">{formatRecord(row.wins, row.losses)}</td>
                            <td className="align-right" style={{ background: winPctBackground(row.winPct) }}>
                              {formatWinPct(row.winPct)}
                            </td>
                            <td className="align-right">{formatPct(row.gameShare)}</td>
                          </tr>
                        ))}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
              </div>
              </ExportTarget>
              <GlossaryNote anchor={GLOSSARY_ANCHORS.situational} label="シチュエーション別成績" />
            </>
          )}

        </div>
      )}

      {tab === "schedule" &&
        (summariesLoading || scheduleLoading ? (
          <p className="loading">読み込み中...</p>
        ) : scheduleRows.length === 0 ? (
          <p className="empty-message">日程データがありません</p>
        ) : (
          <div className="team-tab-panel">
            <FilterBar
              stateKey={pk("scheduleFilter")}
              onClearAll={clearScheduleFilters}
              axes={[
                perspectiveAxis(scheduleTeamPerspective, setScheduleTeamPerspective, {
                  disabledReason: scheduleBoxTab === "periods" ? "ラインスコアは自チームと相手の得点を並べて出すため、視点は選べません。" : undefined,
                }),
                gameTypeAxis(scheduleGameType, setScheduleGameType, season, { defaultValue: "both" }),
                periodAxis(schedulePeriod, setSchedulePeriod, SEASON_PERIOD_OPTIONS, {
                  disabledReason: scheduleBoxTab === "periods" ? `${CATEGORY_LABELS.periods}は区間ごとに出すため、Q別・前後半は選べません。` : undefined,
                }),
                ...situationalAxes(scheduleSituationalFilter, setScheduleSituationalFilter, {
                  opponentWinRateSupported: !!opponentRecords,
                  opponentLatestWinRateSupported: !!opponentRecords?.latestWinRates,
                  ownTeamDivisionSupported: !!divisionHistory,
                  opponentDivisions: opponentDivisionChoices(divisionHistory, season, league),
                }),
              ]}
            />
            <div className="tab-bar">
              {BOXSCORE_TABS.map((t) => (
                <button
                  key={t.key}
                  className={`tab-button${scheduleBoxTab === t.key ? " active" : ""}`}
                  onClick={() => setScheduleBoxTab(t.key)}
                  type="button"
                >
                  {t.label}
                </button>
              ))}
              <button
                className={`tab-button${scheduleBoxTab === "periods" ? " active" : ""}`}
                onClick={() => setScheduleBoxTab("periods")}
                type="button"
              >
                {CATEGORY_LABELS.periods}
              </button>
            </div>
            <ConditionTitle title={scheduleTitle.title} periodHead={periodTitleHead(schedulePeriodOption)} conditions={scheduleTitle.conditions} />
            {scheduleDataLoading && scheduleBoxTab !== "periods" && <p className="loading">読み込み中...</p>}
            {scheduleFilteredRows.length === 0 ? (
              <p className="empty-message">{scheduleOvertimeOnly ? "延長のあった試合はありません" : "該当する試合がありません"}</p>
            ) : scheduleBoxTab === "periods" ? (
              <>
                <div className="table-scroll">
                  <table className="sortable-table schedule-table linescore-table">
                    <thead>
                      <tr>
                        <SortTh table={scheduleSort} sortKey="date" className="align-left">日付</SortTh>
                        <SortTh table={scheduleSort} sortKey="opponent" className="align-left">対戦相手</SortTh>
                        <SortTh table={scheduleSort} sortKey="result" className="align-right">結果</SortTh>
                        {["1Q", "2Q", "3Q", "4Q", ...scheduleOvertimeLabels].map((label) => (
                          <SortTh table={scheduleSort} sortKey={`q:${label}`} key={label} className="align-right">
                            {label}
                          </SortTh>
                        ))}
                        <SortTh table={scheduleSort} sortKey="venue" className="align-left">会場</SortTh>
                      </tr>
                    </thead>
                    <tbody>
                      {sortRowsBy(scheduleFilteredRows, scheduleSort.sort, {
                        ...scheduleLeadSortValues,
                        ...Object.fromEntries(
                          ["1Q", "2Q", "3Q", "4Q", ...scheduleOvertimeLabels].map((label, i) => [
                            `q:${label}`,
                            // 区間は得点差で並べる（自チーム-相手）
                            (row: TeamScheduleRow) => {
                              const line = scheduleLinescores.get(row.scheduleKey);
                              if (!line) return null;
                              if (i < 4) return (line.own[i] ?? Number.NaN) - (line.opp[i] ?? Number.NaN);
                              const ot = i - 4 < line.overtimes ? line.ot?.[i - 4] : undefined;
                              return ot ? (ot.own ?? Number.NaN) - (ot.opp ?? Number.NaN) : null;
                            },
                          ]),
                        ),
                      }).map((row) => (
                        <TeamScheduleLinescoreRowView
                          key={row.scheduleKey}
                          row={row}
                          line={scheduleLinescores.get(row.scheduleKey) ?? null}
                          overtimeColumns={scheduleOvertimeLabels.length}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="page-subtitle">
                  各区間は「自チーム-相手」の得点です。
                  {scheduleOvertimeLabels.length > 1 && "延長が2回以上あった試合があるため、延長は OT1・OT2… に分けて出しています（延長が1回の試合は OT1）。"}
                  {scheduleLinescoreMissing > 0 && `前後半5分の特別な試合（${scheduleLinescoreMissing}試合）は、クォーターごとの得点がありません。`}
                  {scheduleLinescoreFromPbp && "＊は、公式のクォーター別スコアが欠けている区間のため、プレーバイプレーの得点から出した値です。"}
                </p>
              </>
            ) : (
              <div className="table-scroll">
                <table className="sortable-table schedule-table">
                  <thead>
                    <ScoringGroupRow columns={teamTableCells(scheduleBoxColumns, schedulePointsColumns, scheduleFlowKeys)} leading={3} trailing={1} />
                    <tr>
                      <SortTh table={scheduleSort} sortKey="date" className="align-left">日付</SortTh>
                      <SortTh table={scheduleSort} sortKey="opponent" className="align-left">対戦相手</SortTh>
                      <SortTh table={scheduleSort} sortKey="result" className="align-right">結果</SortTh>
                      {teamTableCells(scheduleBoxColumns, schedulePointsColumns, scheduleFlowKeys).map((cell, i, cells) =>
                        cell.kind === "flow" ? (
                          <SortTh table={scheduleSort} sortKey={cell.key} key={cell.key} className="align-right" title={SCHEDULE_FLOW_DESCRIPTIONS[cell.flow]}>
                            {SCHEDULE_FLOW_LABELS[cell.flow]}
                          </SortTh>
                        ) : (
                          <SortTh
                            table={scheduleSort}
                            sortKey={cell.kind === "box" ? `c:${cell.col.key}` : cell.key}
                            key={cell.key}
                            className={`align-right ${groupStartClass(cells, i)}`}
                            title={statDescription(cell.col.label, "team")}
                          >
                            <StatHeaderLabel label={cell.col.label} />
                          </SortTh>
                        ),
                      )}
                      <SortTh table={scheduleSort} sortKey="venue" className="align-left">会場</SortTh>
                    </tr>
                  </thead>
                  <tbody>
                    {sortRowsBy(scheduleFilteredRows, scheduleSort.sort, {
                      ...scheduleLeadSortValues,
                      ...Object.fromEntries(
                        scheduleBoxColumns.map((col) => [
                          `c:${col.key}`,
                          (row: TeamScheduleRow) => {
                            const t = scheduleBoxTotalsOf(row);
                            if (!t) return null;
                            return cellSortValue(
                              scheduleTeamPerspective === "own"
                                ? col.format(t.own, t.ownCtx)
                                : scheduleTeamPerspective === "opp"
                                  ? col.format(t.opp, t.oppCtx)
                                  : formatColumnDiff(col, t.own, t.ownCtx, t.opp, t.oppCtx),
                            );
                          },
                        ]),
                      ),
                      ...Object.fromEntries(
                        schedulePointsColumns.map((col) => [
                          `pts:${col.key}`,
                          (row: TeamScheduleRow) =>
                            schedulePointsSupported
                              ? cellSortValue(formatTeamPointsExtraColumn(scheduleGamePointsBreakdown(gameLogsByScheduleKey.get(row.scheduleKey)), col, scheduleTeamPerspective, "total"))
                              : null,
                        ]),
                      ),
                      ...Object.fromEntries(
                        scheduleFlowKeys.map((key) => [
                          `f:${key}`,
                          (row: TeamScheduleRow) => cellSortValue(scheduleFlowText(gameLogsByScheduleKey.get(row.scheduleKey), key, scheduleTeamPerspective)),
                        ]),
                      ),
                    }).map((row) => {
                      const boxTotals = scheduleBoxTotalsOf(row);
                      return (
                        <TeamScheduleRowView
                          key={row.scheduleKey}
                          row={row}
                          perspective={scheduleTeamPerspective}
                          columns={scheduleBoxColumns}
                          boxTotals={boxTotals}
                          pointsColumns={schedulePointsColumns}
                          points={schedulePointsSupported ? scheduleGamePointsBreakdown(gameLogsByScheduleKey.get(row.scheduleKey)) : null}
                          flowKeys={scheduleFlowKeys}
                          flowLog={gameLogsByScheduleKey.get(row.scheduleKey)}
                        />
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {scheduleSituationalOn && scheduleFilteredRows.length > 0 && (
              <p className="page-subtitle">詳細フィルタを選んでいるときは、記録のある終わった試合（{scheduleFilteredRows.length}試合）だけを出しています（開催予定の試合・結果だけの試合は出しません）。</p>
            )}
            {scheduleOvertimeOnly && scheduleFilteredRows.length > 0 && (
              <p className="page-subtitle">延長のあった試合（{scheduleFilteredRows.length}試合）だけを出しています。値はすべての延長の合計です。</p>
            )}
            {scheduleBoxTab === "misc" && scheduleFilteredRows.length > 0 && <RuleChangeFootnote seasons={[season]} />}
            <GlossaryNote
              anchor={GLOSSARY_ANCHORS.boxscoreColumns}
              label="日程結果"
              scope={
                scheduleBoxTab === "periods"
                  ? `上部のレギュラー/${postseasonLabel(season)}・詳細フィルタと連動します。`
                  : `上部の自チーム/opp/+/-・レギュラー/${postseasonLabel(season)}・Q別/前後半・詳細フィルタと連動します。`
              }
            />
          </div>
        ))}

      {tab === "opponentSplit" && (
        <TeamOpponentSplit
          teamId={team.teamId}
          season={season}
          logs={gameLogs ?? null}
          logsLoading={gameLogsLoading}
          category={opponentSplitCategory}
          onCategoryChange={setOpponentSplitCategory}
          gameType={opponentSplitGameType}
          onGameTypeChange={setOpponentSplitGameType}
          perspective={opponentSplitPerspective}
          onPerspectiveChange={setOpponentSplitPerspective}
          displayMode={opponentSplitDisplayMode}
          onDisplayModeChange={setOpponentSplitDisplayMode}
          yahooPbp={teamYahooPbp}
          yahooSupported={yahooPbpSupported}
          yahooReady={teamYahooPbpDone && !teamYahooPbpLoading}
          resultOnlyGames={schedule?.resultOnlyGames}
          situational={opponentSplitSituational}
          onSelectOpponent={(opponentTeamId) => {
            setHeadToHeadOpponent(opponentTeamId);
            setTab("headToHead");
          }}
        />
      )}

      {tab === "headToHead" && (
        <TeamHeadToHead
          teamId={team.teamId}
          seasons={seasons ?? []}
          currentTeams={teams ?? []}
          nextOpponentName={scheduleRows.find((r) => r.status === "upcoming")?.opponentName}
          league={league}
        />
      )}

      {tab === "career" && (
        <div className="team-tab-panel">
          <FilterBar
            simple
            stateKey={pk("careerFilter")}
            axes={[gameTypeAxis(careerGameTypeFilter, setCareerGameTypeFilter, null)]}
          />
          {careerLoading && !careerData ? (
            <p className="loading">読み込み中...</p>
          ) : careerError ? (
            <p className="error-message">{careerError}</p>
          ) : !careerData || careerData.length === 0 ? (
            <p className="empty-message">通算成績のデータがありません</p>
          ) : (
            <>
              <ConditionTitle title="通算成績" conditions={careerConditions} />
              <div className="stat-grid">
                {CAREER_TOTAL_DEFS.map((def) => (
                  <StatTile
                    key={def.key}
                    label={def.label}
                    value={def.value(careerTotals).toLocaleString()}
                    rank={formatLeagueRank(careerRank(def.key))}
                  />
                ))}
                <StatTile label="最多連勝" value={`${careerLongestWinStreak}連勝`} />
              </div>
              <GlossaryNote anchor={GLOSSARY_ANCHORS.records} label="通算成績" scope={`${careerData[0]?.season}〜${careerData[careerData.length - 1]?.season}シーズンの合計値です。`} />

              <h3 className="career-highs-subheading">クォーター別・前後半別の1試合平均</h3>
              <SeasonPeriodAverages
                teamId={teamId ?? ""}
                careerData={careerData}
                gameType={careerGameTypeFilter}
                leagueRankings={leagueRankings}
                stateKey={pk("periodAverages")}
              />
              <GlossaryNote anchor={GLOSSARY_ANCHORS.periodRecords} label="クォーター別・前後半別の1試合平均" />
            </>
          )}
        </div>
      )}

      {tab === "clubRecord" && (
        <div className="team-tab-panel">
          <FilterBar
            simple
            stateKey={pk("careerFilter")}
            axes={[gameTypeAxis(careerGameTypeFilter, setCareerGameTypeFilter, null)]}
          />
          {careerLoading && !careerData ? (
            <p className="loading">読み込み中...</p>
          ) : careerError ? (
            <p className="error-message">{careerError}</p>
          ) : !careerData || careerData.length === 0 ? (
            <p className="empty-message">クラブレコードのデータがありません</p>
          ) : (
            <>
              <ConditionTitle title="クラブレコード" exportScope="通算" conditions={careerConditions} />
              <h3 className="career-highs-subheading">シーズン記録</h3>
              <div className="career-highs-grid">
                {mostWinsSeasonRecord && (
                  <SeasonRecordCard
                    teamId={teamId ?? ""}
                    tieKey="season:wins"
                    label={`最多${statJa("勝", "team")}（1シーズン）`}
                    display={`${mostWinsSeasonRecord.value}勝`}
                    season={mostWinsSeasonRecord.season}
                    otherSeasons={mostWinsSeasonRecord.otherSeasons}
                    rank={formatLeagueRank(seasonSpecialRank("wins"))}
                    expandedKeys={expandedClubRecordTieCards}
                    onToggle={toggleClubRecordTieCard}
                  />
                )}
                {streakRows && streakRows.win.length > 0 && (
                  <StreakRecordCard kind="win" label="最多連勝（シーズン内）" rows={streakRows.win} rank={formatLeagueRank(seasonSpecialRank("streak"))} />
                )}
              </div>

              <h3 className="career-highs-subheading">シーズン記録（ワースト）</h3>
              {careerGameTypeFilter !== "regular" ? (
                <p className="empty-message">レギュラーシーズンだけの記録です</p>
              ) : !clubSeasonWorsts ? (
                <p className="loading">読み込み中...</p>
              ) : (
                <div className="career-highs-grid">
                  {(
                    [
                      { key: "fewestWins", label: `最少${statJa("勝", "team")}（1シーズン）`, record: clubSeasonWorsts.fewestWins, display: (v: number) => `${v}勝`, note: SHORTENED_SEASONS_NOTE },
                      { key: "mostLosses", label: `最多${statJa("負", "team")}（1シーズン）`, record: clubSeasonWorsts.mostLosses, display: (v: number) => `${v}敗`, note: SHORTENED_SEASONS_NOTE },
                      { key: "lowestWinPct", label: `最低${statJa("勝率", "team")}（1シーズン）`, record: clubSeasonWorsts.lowestWinPct, display: (v: number) => formatWinPct(v) },
                    ] as const
                  ).map(
                    (item) =>
                      item.record && (
                        <SeasonRecordCard
                          key={item.key}
                          teamId={teamId ?? ""}
                          tieKey={`seasonWorst:${item.key}`}
                          label={item.label}
                          display={item.display(item.record.value)}
                          season={item.record.season}
                          otherSeasons={item.record.otherSeasons}
                          note={"note" in item ? item.note : undefined}
                          expandedKeys={expandedClubRecordTieCards}
                          onToggle={toggleClubRecordTieCard}
                        />
                      ),
                  )}
                  {streakRows && streakRows.loss.length > 0 && (
                    <StreakRecordCard kind="loss" label="最多連敗（シーズン内）" rows={streakRows.loss} />
                  )}
                </div>
              )}

              <h3 className="career-highs-subheading">クラブレコード</h3>
              <div className="career-highs-grid">
                {clubMarginRecords.win && (
                  <ClubRecordCard
                    recordKey="margin"
                    tieKey="high:margin"
                    label={statJa("最大得点差勝利", "team")}
                    display={clubMarginRecords.win.display}
                    game={clubMarginRecords.win.game}
                    otherGames={clubMarginRecords.win.otherGames}
                    expandedKeys={expandedClubRecordTieCards}
                    onToggle={toggleClubRecordTieCard}
                    topEntries={clubMarginRecords.win.topEntries}
                    format={(v) => formatTeamRecordValue("margin", v)}
                    topNExpandedKeys={expandedTopNRecordCards}
                    onToggleTopN={toggleTopNRecordCard}
                    showScore
                  />
                )}
                {clubRecords.map((r) => (
                  <ClubRecordCard
                    key={r.key}
                    recordKey={r.key}
                    tieKey={`high:${r.key}`}
                    label={r.label}
                    display={r.display}
                    game={r.game}
                    otherGames={r.otherGames}
                    rank={formatLeagueRank(clubRecordRank(r.key))}
                    expandedKeys={expandedClubRecordTieCards}
                    onToggle={toggleClubRecordTieCard}
                    topEntries={r.topEntries}
                    format={r.format}
                    fraction={r.fraction}
                    topNExpandedKeys={expandedTopNRecordCards}
                    onToggleTopN={toggleTopNRecordCard}
                  />
                ))}
              </div>

              <h3 className="career-highs-subheading">クラブワースト</h3>
              <div className="career-highs-grid">
                {clubMarginRecords.loss && (
                  <ClubRecordCard
                    recordKey="margin"
                    tieKey="worst:margin"
                    label={statJa("最大得点差敗戦", "team")}
                    display={clubMarginRecords.loss.display}
                    game={clubMarginRecords.loss.game}
                    otherGames={clubMarginRecords.loss.otherGames}
                    expandedKeys={expandedClubRecordTieCards}
                    onToggle={toggleClubRecordTieCard}
                    topEntries={clubMarginRecords.loss.topEntries}
                    format={(v) => formatTeamRecordValue("margin", v)}
                    topNExpandedKeys={expandedTopNRecordCards}
                    onToggleTopN={toggleTopNRecordCard}
                    showScore
                  />
                )}
                {clubWorsts.map((r) => (
                  <ClubRecordCard
                    key={r.key}
                    recordKey={r.key}
                    tieKey={`worst:${r.key}`}
                    label={r.label}
                    display={r.display}
                    game={r.game}
                    otherGames={r.otherGames}
                    expandedKeys={expandedClubRecordTieCards}
                    onToggle={toggleClubRecordTieCard}
                    topEntries={r.topEntries}
                    format={r.format}
                    fraction={r.fraction}
                    topNExpandedKeys={expandedTopNRecordCards}
                    onToggleTopN={toggleTopNRecordCard}
                  />
                ))}
              </div>

              <h3 className="career-highs-subheading">被記録</h3>
              <div className="career-highs-grid">
                {clubAgainstRecords.map((r) => (
                  <ClubRecordCard
                    key={r.key}
                    recordKey={r.key}
                    tieKey={`against:${r.key}`}
                    label={r.label}
                    display={r.display}
                    game={r.game}
                    otherGames={r.otherGames}
                    expandedKeys={expandedClubRecordTieCards}
                    onToggle={toggleClubRecordTieCard}
                    topEntries={r.topEntries}
                    format={r.format}
                    fraction={r.fraction}
                    topNExpandedKeys={expandedTopNRecordCards}
                    onToggleTopN={toggleTopNRecordCard}
                  />
                ))}
              </div>
              <GlossaryNote anchor={GLOSSARY_ANCHORS.records} label="クラブレコード" scope={`${careerData[0]?.season}〜${careerData[careerData.length - 1]?.season}シーズンの中での1試合の最高／最低記録です。`} />

              <h3 className="career-highs-subheading">クォーター別レコード</h3>
              <ClubPeriodRecords games={clubRecordAllGames} stateKey={pk("periodRecords")} wholeGame />
              <GlossaryNote anchor={GLOSSARY_ANCHORS.periodRecords} label="クォーター別レコード" />
            </>
          )}
        </div>
      )}

      {tab === "teamStats" && (
        <div className="team-tab-panel">
          <ConditionTitle section title="シーズン別成績" periodHead={seasonBoxPeriodOn ? periodTitleHead(seasonPeriodOption(seasonBoxPeriodValue)) : undefined} conditions={seasonBoxConditions} />
          {nameHistory.length > 1 && (
            <p className="page-subtitle">
              名称変更履歴:{" "}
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
          <FilterBar
            simple
            stateKey={pk("seasonBoxFilter")}
            axes={[
              perspectiveAxis(seasonBoxPerspective, setSeasonBoxPerspective, {
                disabledReason:
                  seasonBoxTab === "streaks"
                    ? STREAKS_FILTER_DISABLED_REASON
                    : seasonBoxTab === "shooting"
                    ? `${CATEGORY_LABELS.shooting}は自チームの値のみです。`
                    : seasonBoxTab === "forcedTurnovers"
                      ? `${CATEGORY_LABELS.forcedTurnovers}は種類別の通算件数のみで、視点は連動しません。`
                      : seasonBoxTab === "foreignPlayers"
                        ? `${teamBoxCategoryLabel(seasonBoxTab)}のグラフは自チームの値で、視点は連動しません。`
                        : undefined,
                // Scoring % は自チーム（得点構成）と opp（失点構成）に切り替わる。+/- は対象外
                disabledValues: seasonBoxTab === "scoringComposition" ? ["diff"] : undefined,
              }),
              displayModeAxis(seasonBoxDisplayMode, setSeasonBoxDisplayMode, {
                disabledReason:
                  seasonBoxTab === "streaks"
                    ? STREAKS_FILTER_DISABLED_REASON
                    : seasonBoxTab === "forcedTurnovers"
                    ? `${CATEGORY_LABELS.forcedTurnovers}は種類別の通算件数のみで、平均/合計は連動しません。`
                    : seasonShareTab
                      ? `${teamBoxCategoryLabel(seasonBoxTab)}のグラフは割合で、平均/合計は連動しません。`
                      : seasonBoxTab === "timeToShot"
                        ? `${TTS_CATEGORY_LABEL}は平均の秒数と割合のため、平均/合計は連動しません。`
                        : undefined,
              }),
              periodAxis(seasonBoxPeriodValue, setSeasonBoxPeriod, SEASON_PERIOD_OPTIONS, {
                disabledReason: seasonBoxPeriodSupported
                  ? undefined
                  : seasonBoxTab === "periods"
                    ? `${CATEGORY_LABELS.periods}は区間ごとに出すため、Q別・前後半は選べません。`
                    : seasonBoxTab === "streaks"
                      ? `${STREAKS_CATEGORY_LABEL}は試合の並びで出すため、Q別・前後半は選べません。`
                      : `${teamBoxCategoryLabel(seasonBoxTab)}はシーズン全体の記録のため、Q別・前後半は選べません。`,
              }),
            ]}
          />
          {seasonBoxPeriodOn && seasonBoxTab !== "timeToShot" && seasonPeriodSources.loadedCount < seasonPeriodSources.total && (
            <p className="loading">区間の記録を読み込み中...（{seasonPeriodSources.loadedCount}/{seasonPeriodSources.total}シーズン）</p>
          )}
          <div className="tab-bar-with-toggle compare-category-bar">
          <div className="tab-bar">
            {SEASON_BOX_TABS.map((t) => (
              <button
                key={t.key}
                className={`tab-button${seasonBoxTab === t.key ? " active" : ""}`}
                onClick={() => setSeasonBoxTab(t.key)}
                type="button"
              >
                {t.label}
              </button>
            ))}
            <button
              className={`tab-button${seasonBoxTab === "shooting" ? " active" : ""}`}
              onClick={() => setSeasonBoxTab("shooting")}
              title={TEAM_SHOOTING_TAB_TOOLTIP}
              type="button"
            >
              {CATEGORY_LABELS.shooting}
            </button>
            <button
              className={`tab-button${seasonBoxTab === "forcedTurnovers" ? " active" : ""}`}
              onClick={() => setSeasonBoxTab("forcedTurnovers")}
              type="button"
            >
              {CATEGORY_LABELS.forcedTurnovers}
            </button>
            <button
              className={`tab-button${seasonBoxTab === "foreignPlayers" ? " active" : ""}`}
              onClick={() => setSeasonBoxTab("foreignPlayers")}
              type="button"
            >
              {CATEGORY_LABELS.foreignPlayers}
            </button>
            <button
              className={`tab-button${seasonBoxTab === "scoringComposition" ? " active" : ""}`}
              onClick={() => setSeasonBoxTab("scoringComposition")}
              type="button"
            >
              {CATEGORY_LABELS.scoringComposition}
            </button>
            <button
              className={`tab-button${seasonBoxTab === "periods" ? " active" : ""}`}
              onClick={() => setSeasonBoxTab("periods")}
              type="button"
            >
              {CATEGORY_LABELS.periods}
            </button>
            <button
              className={`tab-button${seasonBoxTab === "timeToShot" ? " active" : ""}`}
              onClick={() => setSeasonBoxTab("timeToShot")}
              type="button"
            >
              {TTS_CATEGORY_LABEL}
            </button>
            <button
              className={`tab-button${seasonBoxTab === "streaks" ? " active" : ""}`}
              onClick={() => setSeasonBoxTab("streaks")}
              type="button"
            >
              {STREAKS_CATEGORY_LABEL}
            </button>
          </div>
          {(seasonBoxTab === "traditional" || seasonBoxTab === "advanced" || seasonBoxTab === "misc" || seasonBoxTab === "scoring" || seasonBoxTab === "shooting" || seasonBoxTab === "forcedTurnovers") && (
            <label className="compare-rank-toggle">
              <input type="checkbox" checked={showTeamRank} onChange={(e) => setShowTeamRank(e.target.checked)} /> 順位を表示
            </label>
          )}
          </div>
          {seasonHistoryLoading || careerLoading ? (
            <p className="loading">読み込み中...</p>
          ) : !seasonHistoryDesc || seasonHistoryDesc.length === 0 ? (
            <p className="empty-message">シーズン別成績がありません</p>
          ) : seasonBoxTab === "shooting" ? (
            <TeamSeasonShotTypeTable rows={seasonHistoryDesc} displayMode={seasonBoxDisplayMode} teamId={team.teamId} league={league} rankOn={showTeamRank && tab === "teamStats"} />
          ) : seasonBoxTab === "forcedTurnovers" ? (
            <TeamSeasonForcedTurnoversTable rows={seasonHistoryDesc} teamId={team.teamId} league={league} rankOn={showTeamRank && tab === "teamStats"} displayMode={seasonBoxDisplayMode} />
          ) : seasonBoxTab === "foreignPlayers" ? (
            <>
              <TeamSeasonForeignChart rows={seasonHistoryDesc} rules={seasonRulesForTrend ?? null} league={league} periodShares={seasonForeignPeriodShares} />
              {seasonBoxPeriodOn && <SeasonPeriodNotes chart period={seasonBoxPeriodValue} {...seasonForeignPeriodIssues} />}
            </>
          ) : seasonBoxTab === "timeToShot" ? (
            <TeamSeasonTtsTable
              teamId={team.teamId}
              seasons={seasonHistoryDesc.map((r) => r.season)}
              teamNameOf={(s) => seasonHistoryDesc.find((r) => r.season === s)?.teamName ?? ""}
              logsOf={(s) => careerData?.find((c) => c.season === s)?.logs ?? []}
              perspective={seasonBoxPerspective}
              period={seasonBoxPeriodValue as TtsPeriodValue | "all"}
              league={league}
              teamName={team.teamName}
              conditions={seasonBoxConditions}
            />
          ) : seasonBoxTab === "periods" ? (
            <>
              <div className="table-scroll">
                <table className="stats-table">
                  <thead>
                    <tr>
                      <SortTh table={seasonSort} sortKey="season" className="align-left">シーズン</SortTh>
                      <SortTh table={seasonSort} sortKey="team" className="align-left">チーム名</SortTh>
                      <SortTh table={seasonSort} sortKey="games" className="align-right" title={statDescription("試合数")}>試合数</SortTh>
                      <SortTh table={seasonSort} sortKey="record" className="align-right" title={statDescription("勝敗")}>勝敗</SortTh>
                      <SortTh table={seasonSort} sortKey="winPct" className="align-right" title={statDescription("勝率")}>勝率</SortTh>
                      <PeriodScoringHeaderCells table={seasonSort} />
                    </tr>
                  </thead>
                  <tbody>
                    {sortRowsBy(seasonHistoryDesc, seasonSort.sort, {
                      ...seasonBaseSortValues,
                      ...periodScoringSortValues<(typeof seasonHistoryDesc)[number]>(
                        (r) => seasonPeriodRows.find((p) => p.season === r.season)?.scoring,
                        seasonBoxPerspective,
                        seasonBoxDisplayMode === "total" ? "total" : "perGame",
                      ),
                    }).map((r) => {
                      const scoring = seasonPeriodRows.find((p) => p.season === r.season)?.scoring;
                      return (
                        <tr key={r.season}>
                          <td className="align-left">
                            <RouterLink to={`/teams/${team.teamId}?season=${r.season}`} className="cell-link">
                              {r.season}
                            </RouterLink>
                          </td>
                          <td className="align-left">
                            <ResponsiveTeamName teamId={team.teamId} name={r.teamName} nowrap />
                          </td>
                          <td className="align-right">{r.team.gamesPlayed}</td>
                          <td className="align-right"><TeamRecordShort wins={r.team.wins} losses={r.team.losses} resultOnlyGames={r.team.resultOnlyGames} /></td>
                          <td className="align-right">{formatWinPct(safeDiv(r.team.wins, r.team.wins + r.team.losses))}</td>
                          {scoring ? (
                            <PeriodScoringCells scoring={scoring} perspective={seasonBoxPerspective} mode={seasonBoxDisplayMode === "total" ? "total" : "perGame"} />
                          ) : (
                            <td className="align-right" colSpan={9}>-</td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="page-subtitle">{periodScoringNote(seasonPeriodRows.reduce((sum, p) => sum + p.scoring.withoutPeriods, 0) / 2)}</p>
            </>
          ) : seasonBoxTab === "streaks" ? (
            <>
              <div className="table-scroll">
                <table className="stats-table">
                  <thead>
                    <tr>
                      <SortTh table={streakSort} sortKey="season" className="align-left">シーズン</SortTh>
                      <SortTh table={streakSort} sortKey="team" className="align-left">チーム名</SortTh>
                      <SortTh table={streakSort} sortKey="games" className="align-right" title={statDescription("試合数")}>試合数</SortTh>
                      <SortTh table={streakSort} sortKey="record" className="align-right" title={statDescription("勝敗")}>勝敗</SortTh>
                      <SortTh table={streakSort} sortKey="current" className="align-right" title={statDescription("連勝/連敗", "team")}>連勝/連敗</SortTh>
                      <SortTh table={streakSort} sortKey="maxWin" className="align-right" title={statDescription("最多連勝", "team")}>最多連勝</SortTh>
                      <SortTh table={streakSort} sortKey="maxWinAt" className="align-left" title={statDescription("連勝の期間", "team")}>連勝の期間</SortTh>
                      <SortTh table={streakSort} sortKey="maxLoss" className="align-right" title={statDescription("最多連敗", "team")}>最多連敗</SortTh>
                      <SortTh table={streakSort} sortKey="maxLossAt" className="align-left" title={statDescription("連敗の期間", "team")}>連敗の期間</SortTh>
                      <SortTh table={streakSort} sortKey="homeWin" className="align-right" title={statDescription("ホーム最多連勝", "team")}>ホーム最多連勝</SortTh>
                      <SortTh table={streakSort} sortKey="homeLoss" className="align-right" title={statDescription("ホーム最多連敗", "team")}>ホーム最多連敗</SortTh>
                      <SortTh table={streakSort} sortKey="awayWin" className="align-right" title={statDescription("アウェー最多連勝", "team")}>アウェー最多連勝</SortTh>
                      <SortTh table={streakSort} sortKey="awayLoss" className="align-right" title={statDescription("アウェー最多連敗", "team")}>アウェー最多連敗</SortTh>
                    </tr>
                  </thead>
                  <tbody>
                    {sortRowsBy(seasonStreakRows, streakSort.sort, {
                      season: (r) => r.season,
                      team: (r) => teamNameSortValue(teamId, r.teamName),
                      games: (r) => r.row.games,
                      record: (r) => recordSortValue(r.row.wins, r.row.losses),
                      current: (r) => cellSortValue(formatTeamStreak(r.row.all.current).replace(/^(\d+)連勝$/, "$1").replace(/^(\d+)連敗$/, "-$1")),
                      maxWin: (r) => (r.row.games === 0 ? null : (r.row.all.maxWin?.length ?? 0)),
                      maxWinAt: (r) => r.row.all.maxWin?.runs[0]?.first.date,
                      maxLoss: (r) => (r.row.games === 0 ? null : (r.row.all.maxLoss?.length ?? 0)),
                      maxLossAt: (r) => r.row.all.maxLoss?.runs[0]?.first.date,
                      homeWin: (r) => r.row.home?.maxWin,
                      homeLoss: (r) => r.row.home?.maxLoss,
                      awayWin: (r) => r.row.away?.maxWin,
                      awayLoss: (r) => r.row.away?.maxLoss,
                    }).map(({ season: rowSeason, teamName, row }) => {
                      const periodCell = (kind: "win" | "loss") => {
                        const max = kind === "win" ? row.all.maxWin : row.all.maxLoss;
                        if (!max || max.length === 0) return "-";
                        return (
                          <span className="streak-table-period">
                            <StreakPeriod run={max.runs[0]!} kind={kind} />
                            <OtherRuns runs={max.runs.slice(1)} kind={kind} />
                          </span>
                        );
                      };
                      const venue = (v: { maxWin: number; maxLoss: number } | null, key: "maxWin" | "maxLoss") => (v ? String(v[key]) : "-");
                      return (
                        <tr key={rowSeason}>
                          <td className="align-left">
                            <RouterLink to={`/teams/${team.teamId}?season=${rowSeason}`} className="cell-link">
                              {rowSeason}
                            </RouterLink>
                          </td>
                          <td className="align-left">
                            <ResponsiveTeamName teamId={team.teamId} name={teamName} nowrap />
                          </td>
                          <td className="align-right">{row.games}</td>
                          <td className="align-right">{formatRecord(row.wins, row.losses)}</td>
                          <td className="align-right">{formatTeamStreak(row.all.current)}</td>
                          <td className="align-right">{row.games === 0 ? "-" : (row.all.maxWin?.length ?? 0)}</td>
                          <td className="align-left">{periodCell("win")}</td>
                          <td className="align-right">{row.games === 0 ? "-" : (row.all.maxLoss?.length ?? 0)}</td>
                          <td className="align-left">{periodCell("loss")}</td>
                          <td className="align-right">{venue(row.home, "maxWin")}</td>
                          <td className="align-right">{venue(row.home, "maxLoss")}</td>
                          <td className="align-right">{venue(row.away, "maxWin")}</td>
                          <td className="align-right">{venue(row.away, "maxLoss")}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="page-subtitle">レギュラーシーズンだけです。結果だけの試合（不戦勝など）も数えます。今も続いている連続は終わりを「継続中」と書きます。</p>
              <h3 className="streak-season-heading">{`${season}シーズンの連勝・連敗`}</h3>
              <p className="page-subtitle">2連以上を、始まった順に並べています。</p>
              {selectedSeasonRuns.length === 0 ? (
                <p className="empty-message">このシーズンには、2連以上の連勝・連敗がありません</p>
              ) : (
                <div className="table-scroll">
                  <table className="stats-table">
                    <thead>
                      <tr>
                        <SortTh table={runSort} sortKey="kind" className="align-left">種類</SortTh>
                        <SortTh table={runSort} sortKey="length" className="align-right">長さ</SortTh>
                        <SortTh table={runSort} sortKey="date" className="align-left">期間</SortTh>
                      </tr>
                    </thead>
                    <tbody>
                      {sortRowsBy(selectedSeasonRuns, runSort.sort, {
                        kind: (r) => r.kind,
                        length: (r) => r.run.length,
                        date: (r) => r.run.first.date,
                      }).map(({ kind, run }) => (
                        <tr key={`${kind}:${run.first.scheduleKey}`}>
                          <td className="align-left">{kind === "win" ? "連勝" : "連敗"}</td>
                          <td className="align-right">{run.length}</td>
                          <td className="align-left">
                            <span className="streak-table-period">
                              <StreakPeriod run={run} kind={kind} />
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <GlossaryNote anchor={GLOSSARY_ANCHORS.teamStreaks} label="Streaks" />
            </>
          ) : seasonBoxTab === "scoringComposition" ? (
            seasonBoxPerspective === "diff" ? (
              <p className="empty-message">視点の「+/-」では、構成のグラフは出しません。自チームまたはoppを選んでください。</p>
            ) : (
              <>
                <TeamSeasonScoringCharts
                  perspective={seasonBoxPerspective}
                  rows={seasonHistoryDesc}
                  fgaBySeason={seasonPeriodTableRows ? seasonPeriodFgaBySeason : teamSeasonFgaBySeason}
                  periodTotals={seasonPeriodTableRows ? seasonPeriodShareTotals : undefined}
                  logTotals={teamSeasonLogTotals}
                />
                {seasonBoxPeriodOn && <SeasonPeriodNotes chart period={seasonBoxPeriodValue} {...periodRowIssues(seasonPeriodTableRows)} />}
              </>
            )
          ) : (
            <>
            <div className="table-scroll">
              <table className="stats-table">
                <thead>
                  <ScoringGroupRow columns={seasonTableColumns} leading={5} />
                  <tr>
                    <SortTh table={seasonSort} sortKey="season" className="align-left">シーズン</SortTh>
                    <SortTh table={seasonSort} sortKey="team" className="align-left">チーム名</SortTh>
                    <SortTh table={seasonSort} sortKey="games" className="align-right" title={statDescription("試合数")}>試合数</SortTh>
                    <SortTh table={seasonSort} sortKey="record" className="align-right" title={statDescription("勝敗")}>勝敗</SortTh>
                    <SortTh table={seasonSort} sortKey="winPct" className="align-right" title={statDescription("勝率")}>勝率</SortTh>
                    {seasonTableColumns.map((c, i) => (
                      <SortTh table={seasonSort} sortKey={`c:${c.key}`} className={`align-right ${groupStartClass(seasonTableColumns, i)}`} key={c.key} title={statDescription(c.label, "team")}>
                        <StatHeaderLabel label={c.label} />
                      </SortTh>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sortRowsBy(seasonHistoryDesc, seasonSort.sort, {
                    ...seasonBaseSortValues,
                    ...(seasonPeriodTableRows && seasonPeriodFmt
                      ? // 区間を選んでいるときは、試合数・勝敗・勝率も区間の値
                        {
                          games: (r: SeasonRecord) => seasonPeriodTableRows.get(r.season)?.games.length ?? null,
                          record: (r: SeasonRecord) => {
                            const p = seasonPeriodTableRows.get(r.season);
                            return p ? recordSortValue(p.wins, p.losses) : null;
                          },
                          winPct: (r: SeasonRecord) => {
                            const p = seasonPeriodTableRows.get(r.season);
                            return p ? safeDiv(p.wins, p.wins + p.losses) : null;
                          },
                        }
                      : {}),
                    ...Object.fromEntries(
                      seasonTableColumns.map((c) => [
                        `c:${c.key}`,
                        (r: SeasonRecord) => {
                          const p = seasonPeriodTableRows?.get(r.season);
                          return cellSortValue(
                            p && seasonPeriodFmt
                              ? seasonPeriodCell(seasonPeriodFmt, c.label, p, team.teamId, r.teamName)
                              : c.format(r, teamSeasonMiscBySeason.get(r.season) ?? EMPTY_TEAM_SEASON_MISC, seasonBoxDisplayMode, seasonBoxPerspective),
                          );
                        },
                      ]),
                    ),
                  }).map((r) => {
                    const misc = teamSeasonMiscBySeason.get(r.season) ?? EMPTY_TEAM_SEASON_MISC;
                    const pr = seasonPeriodTableRows?.get(r.season);
                    const classPeriod = seasonBoxPeriodOn ? (seasonBoxPeriodValue as TeamPeriodValue) : "all";
                    const classOpen = openClassSeasons.has(r.season);
                    const classToggle = (
                      <button
                        type="button"
                        className="season-class-toggle"
                        aria-expanded={classOpen}
                        aria-label={`${r.season}の登録区分別を${classOpen ? "閉じる" : "開く"}`}
                        title="登録区分別（日本人／外国籍・帰化・アジア）"
                        onClick={() =>
                          setOpenClassSeasons((prev) => {
                            const next = new Set(prev);
                            if (next.has(r.season)) next.delete(r.season);
                            else next.add(r.season);
                            return next;
                          })
                        }
                      >
                        {classOpen ? "▾" : "▸"}
                      </button>
                    );
                    const classRows = classOpen
                      ? seasonSplitClasses(r.season).map((cls) => {
                          const cr = buildSeasonClassRow(
                            r.season,
                            classSplitSources.states.get(r.season),
                            filterByGameType(careerData?.find((c) => c.season === r.season)?.logs ?? [], "regular"),
                            cls,
                            seasonBoxPerspective,
                            EMPTY_TOTALS,
                            classPeriod,
                          );
                          const ready = cr.status === "ready";
                          return (
                            <TeamRankScope
                              key={`${r.season}:${cls}`}
                              season={r.season}
                              league={league}
                              teamId={team.teamId}
                              categories={rankCategories}
                              mode={seasonBoxDisplayMode}
                              perspective={seasonBoxPerspective}
                              period={seasonBoxPeriodValue}
                              classFilter={SPLIT_CLASS_LABELS[cls]}
                              enabled={seasonRankOn && ready}
                              rankAllNeutral
                            >
                              {(rankOf) => (
                            <tr className="season-class-row">
                              <td className="align-left" />
                              <td className="align-left">{classRowLabel(cls, seasonBoxPerspective)}</td>
                              <td className="align-right">{ready ? cr.games.length : "-"}</td>
                              <td className="align-right">{ready ? <TeamRecordShort wins={cr.wins} losses={cr.losses} /> : "-"}</td>
                              <td className="align-right">{ready ? formatWinPct(safeDiv(cr.wins, cr.wins + cr.losses)) : "-"}</td>
                              {cr.status === "loading" || cr.status === "unreadable" ? (
                                <td className="align-left" colSpan={seasonTableColumns.length}>
                                  {cr.status === "loading" ? "読み込み中..." : "この登録区分の記録を読み込めませんでした"}
                                </td>
                              ) : (
                                seasonTableColumns.map((c, i) => (
                                  <RankedValueCell key={c.key} column={c} className={groupStartClass(seasonTableColumns, i)} rankOf={rankOf} value={seasonPeriodCell(seasonClassFmt, c.label, cr, team.teamId, r.teamName)} />
                                ))
                              )}
                            </tr>
                              )}
                            </TeamRankScope>
                          );
                        })
                      : null;
                    const rankScope = (children: (rankOf: TeamRankLookup) => ReactNode, enabled: boolean) => (
                      <TeamRankScope
                        key={r.season}
                        season={r.season}
                        league={league}
                        teamId={team.teamId}
                        categories={rankCategories}
                        mode={seasonBoxDisplayMode}
                        perspective={seasonBoxPerspective}
                        period={seasonBoxPeriodValue}
                        enabled={seasonRankOn && enabled}
                        rankAllNeutral
                      >
                        {children}
                      </TeamRankScope>
                    );
                    if (pr && seasonPeriodFmt) {
                      const ready = pr.status === "ready";
                      return rankScope(
                        (rankOf) => (
                          <>
                            <tr>
                              <td className="align-left season-class-cell">
                                {classToggle}
                                <RouterLink to={`/teams/${team.teamId}?season=${r.season}`} className="cell-link">
                                  {r.season}
                                </RouterLink>
                              </td>
                              <td className="align-left">
                                <ResponsiveTeamName teamId={team.teamId} name={r.teamName} nowrap />
                              </td>
                              <td className="align-right">{ready ? pr.games.length : "-"}</td>
                              <td className="align-right">{ready ? <TeamRecordShort wins={pr.wins} losses={pr.losses} /> : "-"}</td>
                              <td className="align-right">{ready ? formatWinPct(safeDiv(pr.wins, pr.wins + pr.losses)) : "-"}</td>
                              {pr.status === "unreadable" || pr.status === "loading" ? (
                                <td className="align-left" colSpan={seasonTableColumns.length}>
                                  {pr.status === "loading" ? "読み込み中..." : "この区間の記録を読み込めませんでした"}
                                </td>
                              ) : (
                                seasonTableColumns.map((c, i) => (
                                  <RankedValueCell key={c.key} column={c} className={groupStartClass(seasonTableColumns, i)} rankOf={rankOf} value={seasonPeriodCell(seasonPeriodFmt, c.label, pr, team.teamId, r.teamName)} />
                                ))
                              )}
                            </tr>
                            {classRows}
                          </>
                        ),
                        ready,
                      );
                    }
                    return rankScope(
                      (rankOf) => (
                        <>
                          <tr>
                            <td className="align-left season-class-cell">
                              {classToggle}
                              <RouterLink to={`/teams/${team.teamId}?season=${r.season}`} className="cell-link">
                                {r.season}
                              </RouterLink>
                            </td>
                            <td className="align-left">
                              <ResponsiveTeamName teamId={team.teamId} name={r.teamName} nowrap />
                            </td>
                            <td className="align-right">{r.team.gamesPlayed}</td>
                            <td className="align-right"><TeamRecordShort wins={r.team.wins} losses={r.team.losses} resultOnlyGames={r.team.resultOnlyGames} /></td>
                            <td className="align-right">{formatWinPct(safeDiv(r.team.wins, r.team.wins + r.team.losses))}</td>
                            {seasonTableColumns.map((c, i) => (
                              <RankedValueCell key={c.key} column={c} className={groupStartClass(seasonTableColumns, i)} rankOf={rankOf} value={c.format(r, misc, seasonBoxDisplayMode, seasonBoxPerspective)} />
                            ))}
                          </tr>
                          {classRows}
                        </>
                      ),
                      true,
                    );
                  })}
                </tbody>
              </table>
            </div>
            {seasonBoxTab === "scoring" && <p className="page-subtitle">{PAINT2_NOTE}</p>}
            {seasonBoxTab === "misc" && (
              <>
                <p className="page-subtitle">{PAINT2_NOTE}</p>
                <RuleChangeFootnote seasons={seasonHistoryDesc.map((r) => r.season)} />
              </>
            )}
            {openClassSeasons.size > 0 && (
              <>
                <p className="page-subtitle">
                  ▸ を押したシーズンの登録区分別の行です。{seasonBoxPerspective === "opp" ? "opp の視点は、相手チームの同じ区分の選手の合計です。" : "その区分の選手の合計です。"}
                  {seasonBoxPeriodOn && "Q別・前後半・延長を選んでいるときは、その区間に出た選手の記録の合計です。"}OR・DR・TR・TOV・F・TF は選手の分だけです（チームリバウンド等を含みません）。PACE・ORtg・DRtg・NetRtg・OR%・BSR・+/-・TF1/TF2/FLAG/DISR・ベンチ／スタメン得点・登録区分別得点は、区分では出せないので「-」にしています。
                  {seasonBoxPerspective === "diff" && " +/- の視点は、登録区分別では出せません。"}
                </p>
                {[...openClassSeasons].some((sn) => {
                  const st = classSplitSources.states.get(sn);
                  return st?.status === "ready" && hasUnclassifiedRows(st.source, filterByGameType(careerData?.find((c) => c.season === sn)?.logs ?? [], "regular"));
                }) && <p className="page-subtitle">登録区分が付いていない選手（選手マスタに無い選手）の記録は、どの区分にも入れていません。</p>}
                <p className="page-subtitle">
                  {[...openClassSeasons].some((sn) => splitClassificationSeason(sn))
                    ? "外国籍・帰化・アジアは、試合ごとの区分で数えています。"
                    : ""}
                  {JAPANESE_DEEMED_NOTE}
                </p>
              </>
            )}
            {seasonBoxPeriodOn && (
              <SeasonPeriodNotes
                {...periodRowIssues(seasonPeriodTableRows)}
                period={seasonBoxPeriodValue}
                advanced={seasonBoxTab === "advanced"}
                unavailable={seasonPeriodFmt ? unavailableSeasonPeriodLabels(seasonTableColumns.map((c) => c.label), seasonPeriodFmt) : []}
              />
            )}
            </>
          )}

          {(situationalIndexMode ? situationalPeriodLoading : statsRawGamesLoading && situationalTeamBoxTab !== "periods") && (
            <p className="loading">読み込み中...</p>
          )}
          <FilterBar
            simple
            stateKey={pk("situationalTeamFilter")}
            axes={[
              gameTypeAxis(situationalTeamGameType, setSituationalTeamGameType, season),
              perspectiveAxis(situationalTeamPerspective, setSituationalTeamPerspective, {
                disabledReason:
                  situationalTeamBoxTab === "shooting" ? `${CATEGORY_LABELS.shooting}は自チームの値のみです。` : undefined,
              }),
              displayModeAxis(situationalTeamDisplayMode, setSituationalTeamDisplayMode),
              periodAxis(situationalTeamPeriod, setSituationalTeamPeriod, SEASON_PERIOD_OPTIONS, {
                disabledReason: situationalTeamBoxTab === "periods" ? `${CATEGORY_LABELS.periods}は区間ごとに出すため、Q別・前後半は選べません。` : undefined,
              }),
            ]}
          />
          <div className="tab-bar">
            {BOXSCORE_TABS.map((t) => (
              <button
                key={t.key}
                className={`tab-button${situationalTeamBoxTab === t.key ? " active" : ""}`}
                onClick={() => setSituationalTeamBoxTab(t.key)}
                type="button"
              >
                {t.label}
              </button>
            ))}
            <button
              className={`tab-button${situationalTeamBoxTab === "shooting" ? " active" : ""}`}
              onClick={() => setSituationalTeamBoxTab("shooting")}
              title={TEAM_SHOOTING_TAB_TOOLTIP}
              type="button"
            >
              {CATEGORY_LABELS.shooting}
            </button>
            <button
              className={`tab-button${situationalTeamBoxTab === "periods" ? " active" : ""}`}
              onClick={() => setSituationalTeamBoxTab("periods")}
              type="button"
            >
              {CATEGORY_LABELS.periods}
            </button>
          </div>
          <ExportImageButton
            multi
            choicesLabel="保存するタブ"
            choices={situationalSaveChoices}
            defaultChoiceKey={situationalTeamBoxTab}
            restoreAfterSave={restoreSituationalTab}
            disabledReason={situationalTeamSaveReason}
          />
          <ExportTarget ref={situationalSaveRef} className="export-target-standings" baseDate={{ kind: "season", season, gameType: situationalTeamGameType }}>
          <div data-save-key={situationalTeamBoxTab}>
          <ConditionTitle title={situationalTeamTitle} periodHead={periodTitleHead(situationalTeamPeriodOption)} periodHeadAfter={`${team.teamName}　`} exportScope={`${season}シーズン`} conditions={situationalTeamConditions} />
          {situationalTeamBoxTab === "periods" ? (
            situationalPeriodGroups.length === 0 ? (
              <p className="empty-message">該当する試合がありません</p>
            ) : (
              <>
                <StickyHeaderScroll>
                  <table className="stats-table">
                    <thead>
                      <tr>
                        <SortTh table={situationalSort} sortKey="label" className="align-left">区分</SortTh>
                        <SortTh table={situationalSort} sortKey="games" className="align-right" title={statDescription("試合数")}>試合数</SortTh>
                        <SortTh table={situationalSort} sortKey="record" className="align-right" title={statDescription("勝敗")}>勝敗</SortTh>
                        <SortTh table={situationalSort} sortKey="oppWinPct" className="align-right" title={statDescription("対戦相手勝率")}>
                          対戦相手勝率
                        </SortTh>
                        <PeriodScoringHeaderCells table={situationalSort} />
                      </tr>
                    </thead>
                    <tbody>
                      {situationalPeriodGroups.map((group) => (
                        <Fragment key={group.key}>
                          <tr className="situational-group-heading">
                            <td colSpan={13}>
                              <span className="sticky-group-label">{group.label}</span>
                            </td>
                          </tr>
                          {sortRowsBy(group.rows, situationalSort.sort, {
                            label: (row) => group.rows.indexOf(row),
                            games: (row) => row.gamesPlayed,
                            record: (row) => recordSortValue(row.wins, row.losses),
                            oppWinPct: (row) => row.oppWinPctAvg,
                            ...periodScoringSortValues<(typeof group.rows)[number]>(
                              (row) => row.scoring,
                              situationalTeamPerspective,
                              situationalTeamDisplayMode === "total" ? "total" : "perGame",
                            ),
                          }).map((row) => (
                            <tr key={row.key}>
                              <td className="align-left">{row.label}</td>
                              <td className="align-right">{row.gamesPlayed}</td>
                              <td className="align-right">{formatRecordShort(row.wins, row.losses)}</td>
                              <td className="align-right">{row.oppWinPctAvg !== undefined ? formatWinPct(row.oppWinPctAvg) : "-"}</td>
                              <PeriodScoringCells
                                scoring={row.scoring}
                                perspective={situationalTeamPerspective}
                                mode={situationalTeamDisplayMode === "total" ? "total" : "perGame"}
                              />
                            </tr>
                          ))}
                        </Fragment>
                      ))}
                    </tbody>
                  </table>
                </StickyHeaderScroll>
                <p className="page-subtitle">
                  {periodScoringNote(aggregatePeriodScoring(situationalTeamScopedLogs).withoutPeriods)}
                </p>
              </>
            )
          ) : situationalTeamBoxTab === "shooting" && situationalTeamPeriod === "clutch" ? (
            <p className="empty-message">{SHOOTING_CLUTCH_UNSUPPORTED_REASON}</p>
          ) : situationalTeamBoxTab === "shooting" && teamYahooPbpLoading ? (
            <p className="loading">読み込み中...</p>
          ) : situationalIndexMode && situationalPeriodLoading ? null : situationalIndexMode && !situationalPeriodSource ? (
            <p className="empty-message">
              Q別・前後半のデータを読み込めませんでした{" "}
              <button type="button" onClick={retrySituationalPeriod}>
                再読み込み
              </button>
            </p>
          ) : situationalTeamGroups.length === 0 ? (
            <p className="empty-message">{situationalTeamPeriod === "ot" ? "延長のあった試合はありません" : "該当する試合がありません"}</p>
          ) : situationalTeamBoxTab === "shooting" && situationalTeamShotTypeKeys.length === 0 ? (
            <p className="empty-message">このシーズンのデータには対応していません</p>
          ) : (
            <StickyHeaderScroll>
              <table className="stats-table">
                <thead>
                  {situationalTeamBoxTab !== "shooting" && (
                    <ScoringGroupRow columns={teamTableCells(situationalTeamMainColumns, situationalTeamPointsColumns)} leading={4} />
                  )}
                  <tr>
                    <SortTh table={situationalSort} sortKey="label" className="align-left">区分</SortTh>
                    <SortTh table={situationalSort} sortKey="games" className="align-right" title={statDescription("試合数")}>試合数</SortTh>
                    <SortTh table={situationalSort} sortKey="record" className="align-right" title={statDescription("勝敗")}>勝敗</SortTh>
                    <SortTh table={situationalSort} sortKey="oppWinPct" className="align-right" title={statDescription("対戦相手勝率")}>
                          対戦相手勝率
                        </SortTh>
                    {situationalTeamBoxTab === "shooting"
                      ? situationalTeamShotColumns.map((col) => (
                          <SortTh table={situationalSort} sortKey={`c:${col.key}`} key={col.key} className="align-right" title={statDescription(col.label, "team")}>
                            <StatHeaderLabel label={col.label} />
                          </SortTh>
                        ))
                      : teamTableCells(situationalTeamMainColumns, situationalTeamPointsColumns).map(
                          (cell, i, cells) =>
                            cell.kind !== "flow" && (
                              <SortTh
                                table={situationalSort}
                                sortKey={cell.kind === "box" ? `c:${cell.col.key}` : cell.key}
                                key={cell.key}
                                className={`align-right ${groupStartClass(cells, i)}`}
                                title={statDescription(cell.col.label, "team")}
                              >
                                <StatHeaderLabel label={cell.col.label} />
                              </SortTh>
                            ),
                        )}
                  </tr>
                </thead>
                <tbody>
                  {situationalTeamGroups.map((group) => (
                    <Fragment key={group.key}>
                      <tr className="situational-group-heading">
                        <td
                          colSpan={
                            (situationalTeamBoxTab === "shooting" ? situationalTeamShotColumns : situationalTeamMainColumns).length +
                            situationalTeamPointsColumns.length +
                            4
                          }
                        >
                          <span className="sticky-group-label">{group.label}</span>
                        </td>
                      </tr>
                      {sortRowsBy(group.rows, situationalSort.sort, {
                        label: (row) => group.rows.indexOf(row),
                        games: (row) => row.gamesPlayed,
                        record: (row) => recordSortValue(row.wins, row.losses),
                        oppWinPct: (row) => row.oppWinPctAvg,
                        ...Object.fromEntries(
                          (situationalTeamBoxTab === "shooting" ? situationalTeamShotColumns : situationalTeamMainColumns).map((col) => [
                            `c:${col.key}`,
                            (row: TeamSituationalStatsRow) => cellSortValue(situationalCellText(row, col.key)),
                          ]),
                        ),
                        ...Object.fromEntries(
                          situationalTeamPointsColumns.map((col) => [
                            `pts:${col.key}`,
                            (row: TeamSituationalStatsRow) => cellSortValue(formatTeamPointsExtraColumn(row.points, col, situationalTeamPerspective, situationalTeamDisplayMode)),
                          ]),
                        ),
                      }).map((row) => (
                        <tr key={row.key}>
                          <td className="align-left">{row.label}</td>
                          <td className="align-right">{row.gamesPlayed}</td>
                          <td className="align-right">{formatRecordShort(row.wins, row.losses)}</td>
                          <td className="align-right">
                            {row.oppWinPctAvg !== undefined ? formatWinPct(row.oppWinPctAvg) : "-"}
                          </td>
                          {situationalTeamBoxTab === "shooting"
                            ? situationalTeamShotColumns.map((col) => (
                                <td key={col.key} className="align-right">
                                  {situationalCellText(row, col.key)}
                                </td>
                              ))
                            : teamTableCells(situationalTeamMainColumns, situationalTeamPointsColumns).map(
                                (cell, i, cells) =>
                                  cell.kind !== "flow" && (
                                    <td key={cell.key} className={`align-right ${groupStartClass(cells, i)}`}>
                                      {cell.kind === "box"
                                        ? situationalCellText(row, cell.col.key)
                                        : formatTeamPointsExtraColumn(row.points, cell.col, situationalTeamPerspective, situationalTeamDisplayMode)}
                                    </td>
                                  ),
                              )}
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </StickyHeaderScroll>
          )}
          {situationalTeamBoxTab === "misc" && situationalTeamGroups.length > 0 && <RuleChangeFootnote seasons={[season]} />}
          {situationalTeamPeriod === "ot" && situationalTeamBoxTab !== "periods" && situationalTeamGroups.length > 0 && (
            <p className="page-subtitle">
              延長は、延長のあった試合だけの値です（すべての延長の合計）。試合数は延長のあった試合数で、平均はその試合数で割っています。勝敗は試合の勝敗です。
            </p>
          )}
          {situationalTeamPeriod !== "all" &&
            situationalTeamPeriod !== "ot" &&
            situationalTeamPeriod !== "clutch" &&
            situationalTeamBoxTab !== "periods" &&
            situationalTeamGameType !== "regular" &&
            hasShortGameSeason([season]) && <p className="page-subtitle">{shortGamesPeriodNote(league)}</p>}
          {situationalTeamPeriod !== "all" &&
            situationalTeamPeriod !== "ot" &&
            situationalTeamPeriod !== "clutch" &&
            situationalTeamBoxTab !== "periods" &&
            situationalTeamGameType !== "playoff" &&
            hasManualBoxscoreSeason([season]) && <p className="page-subtitle">{MANUAL_BOXSCORE_PERIOD_NOTE}</p>}
          {situationalIndexMode && situationalTeamGroups.length > 0 && situationalTeamMainColumns.some((c) => situationalIndexUnavailable.has(c.key)) && (
            <p className="page-subtitle">
              区間を選んだときは表示できない項目があります（{situationalTeamMainColumns.filter((c) => situationalIndexUnavailable.has(c.key)).map((c) => c.label).join("・")}）。その項目は「-」です。
            </p>
          )}

          </div>
          </ExportTarget>
          <GlossaryNote anchor={GLOSSARY_ANCHORS.situational} label="シチュエーション別成績" />

          <h2
            className={isShotChartSupported(coverage) ? "collapsible-heading" : undefined}
            onClick={isShotChartSupported(coverage) ? () => setTeamShotChartExpanded((v) => !v) : undefined}
          >
            {isShotChartSupported(coverage) ? (teamShotChartExpanded ? "▼ " : "▶ ") : ""}
            ショットチャート
          </h2>
          {isShotChartSupported(coverage) && teamShotChartExpanded && <ConditionLine conditions={teamShotChartConditions} />}
          {isShotChartSupported(coverage) && teamShotChartExpanded && (
            <FilterBar axes={teamShotChartFilterAxes} stateKey={pk("teamShotChartFilterBar")} onClearAll={clearTeamShotChartFilters} />
          )}
          {!isShotChartSupported(coverage) ? (
            <p className="empty-message">このシーズンのデータには対応していません</p>
          ) : !teamShotChartExpanded ? null : statsRawGamesLoading ? (
            <p className="loading">読み込み中...</p>
          ) : teamShotChartOvertimeGames === 0 ? (
            <p className="empty-message">延長のあった試合はありません</p>
          ) : (
            <>
              {teamShotChartOvertimeGames !== null && (
                <p className="page-subtitle">延長のあった{teamShotChartOvertimeGames}試合の、すべての延長のショットです。</p>
              )}
              <div className="shot-chart-grid shot-chart-grid-single">
                <ShotChartPanel
                  teamName={team.teamName}
                  shortName={teamShortName(team.teamId, team.teamName)}
                  players={teamShotChartPlayerOptions}
                  shots={teamShotEvents}
                  color={accentColor ?? "var(--accent)"}
                  accentColor={accentColor}
                />
              </div>
              <GlossaryNote anchor={GLOSSARY_ANCHORS.shotChart} label="ショットチャート" scope="上の絞り込み（試合種別・Q別/前後半・詳細フィルタ）に連動します。" />
            </>
          )}

        </div>
      )}

      {tab === "quarterSplit" && (
        <TeamQuarterTab
          teamId={team.teamId}
          teamName={team.teamName}
          season={season}
          league={league}
          logs={gameLogs ?? null}
          logsLoading={gameLogsLoading}
          gameType={quarterGameType}
          onGameTypeChange={setQuarterGameType}
          displayMode={quarterDisplayMode}
          onDisplayModeChange={setQuarterDisplayMode}
          category={quarterCategory}
          onCategoryChange={setQuarterCategory}
          perspective={quarterPerspective}
          onPerspectiveChange={setQuarterPerspective}
          situational={quarterSituational}
          columns={teamSeasonBoxColumns(
            quarterCategory === "advanced" || quarterCategory === "misc" || quarterCategory === "scoring" ? quarterCategory : "traditional",
            foulColumnsSplit([season]),
          )}
          enabled={tab === "quarterSplit"}
        />
      )}

      {tab === "playerStats" && (
        <div className="team-tab-panel">
          {coverageLoading ? (
            <p className="loading">読み込み中...</p>
          ) : !pbpSupported ? (
            <p className="empty-message">このシーズンのデータには対応していません</p>
          ) : (
            <>
              <FilterBar axes={playerStatsFilterAxes} stateKey={pk("playerStatsFilter")} onClearAll={clearPlayerStatsFilters} />
              <ExportImageButton
                multi
                choicesLabel="保存するタブ"
                choices={playerStatsSaveChoices}
                defaultChoiceKey={playerStatsBoxTab}
                restoreAfterSave={restorePlayerStatsTab}
                disabledReason={playerStatsSaveReason}
              />
              {playerStatsPeriodLoading && <p className="loading">この期間の再集計中...</p>}
              {playerStatsPeriodFailed.length > 0 && (
                <p className="empty-message">
                  Q別・前後半のデータを読み込めませんでした{" "}
                  <button type="button" onClick={retryPlayerStatsPeriod}>
                    再読み込み
                  </button>
                </p>
              )}
              {playerStatsCandidatesLoading || !playerStatsRows ? (
                <p className="loading">読み込み中...</p>
              ) : (
                <>
                <ExportTarget ref={playerStatsSaveRef} className="export-target-standings" baseDate={{ kind: "season", season, gameType: playerStatsGameType }}>
                <div data-save-key={playerStatsBoxTab}>
                <ConditionTitle title={playerStatsTitle.title} exportTitle={playerStatsExportTitle} periodHead={periodTitleHead(playerStatsPeriodOption)} periodHeadAfter={`${team.teamName}　`} exportScope={`${season}シーズン`} conditions={playerStatsTitle.conditions} />
                <TeamPlayerStatsTable
                  rows={playerStatsRows}
                  pageTeamId={teamId ?? ""}
                  displayMode={playerStatsDisplayMode}
                  periodSelected={!!playerStatsPeriodOption && playerStatsPeriodOption.periods !== null}
                  emptyMessage={
                    playerStatsPeriod2 === "ot" && !playerStatsPeriodLoading && playerStatsPeriodFailed.length === 0
                      ? "延長のあった試合はありません"
                      : playerStatsSituationFound
                        ? "この場面に出場した選手はいません"
                        : undefined
                  }
                  activeTab={playerStatsBoxTab}
                  onTabChange={setPlayerStatsBoxTab}
                  teamYahooPbp={teamYahooPbp}
                  teamYahooPbpLoading={teamYahooPbpLoading}
                  foulSplit={foulSplit}
                  season={season}
                />
                {playerStatsSituationFound && (
                  <p className="page-subtitle">
                    {playerStatsSituationFound.group.key === "recent"
                      ? "直近の試合は、選手ごとに、試合区分と詳細フィルタで絞った試合のうち本人が出場した最後の試合で数えています（個人詳細のシチュエーション別成績と同じ数え方）。"
                      : "シチュエーションは、個人詳細のシチュエーション別成績と同じ場面・同じ数え方です。その場面に出場した試合が無い選手は出しません。"}
                  </p>
                )}
                </div>
                </ExportTarget>
                {playerStatsRows.length > 0 && playerStatsPeriod2 === "ot" && <p className="page-subtitle">{OVERTIME_GAMES_NOTE}</p>}
                {playerStatsRows.length > 0 &&
                  playerStatsPeriod2 !== "all" &&
                  playerStatsPeriod2 !== "ot" &&
                  playerStatsPeriod2 !== "clutch" &&
                  playerStatsGameType !== "regular" &&
                  hasShortGameSeason([season]) && <p className="page-subtitle">{shortGamesPeriodNote(league)}</p>}
                {playerStatsRows.length > 0 &&
                  playerStatsPeriod2 !== "all" &&
                  playerStatsPeriod2 !== "ot" &&
                  playerStatsPeriod2 !== "clutch" &&
                  playerStatsGameType !== "playoff" &&
                  hasManualBoxscoreSeason([season]) && <p className="page-subtitle">{MANUAL_BOXSCORE_PERIOD_NOTE}</p>}
                {playerStatsRows.length > 0 && <HeightWeightNote players={players} />}
                {playerStatsBoxTab === "misc" && <RuleChangeFootnote seasons={[season]} />}
                {playerStatsBoxTab === "onoff" && <OnOffNote seasons={[season]} periodSelected={playerStatsPeriod2 !== "all"} />}
                <OnCourtShareNote
                  tab={playerStatsBoxTab}
                  rows={(playerStatsRows ?? []).map((r) => ({ season, gamesPlayed: r.ctx.raw.gamesPlayed, ocGames: r.ctx.raw.ocGames }))}
                />
                </>
              )}
            </>
          )}

          <ConditionTitle
            section
            title="アシスト経由の得点パターン"
            exportScope={`${season}シーズン`}
            conditions={composeLabels(seasonLabel, gameTypeLabels("regular", null), periodLabels(undefined))}
          />
          {coverageLoading ? (
            <p className="loading">読み込み中...</p>
          ) : !pbpSupported ? (
            <p className="empty-message">このシーズンのデータには対応していません</p>
          ) : !assistPairsDataReady ? (
            <p className="loading">読み込み中...</p>
          ) : teamAssistPairs.length === 0 ? (
            <p className="empty-message">アシスト経由の得点パターンがありません</p>
          ) : (
            <>
              <div className="table-scroll">
                <table className="sortable-table">
                  <thead>
                    <tr>
                      <SortTh table={assistPairSort} sortKey="assister" className="align-left">アシスト元選手</SortTh>
                      <SortTh table={assistPairSort} sortKey="scorer" className="align-left">得点選手</SortTh>
                      <SortTh table={assistPairSort} sortKey="count" className="align-right" title={statDescription("アシスト経由成功数")}>アシスト経由成功数</SortTh>
                      <SortTh table={assistPairSort} sortKey="countShare" className="align-right" title={statDescription("回数割合")}>回数割合</SortTh>
                      <SortTh table={assistPairSort} sortKey="points" className="align-right" title={statDescription("アシスト経由得点数")}>アシスト経由得点数</SortTh>
                      <SortTh table={assistPairSort} sortKey="pointsShare" className="align-right" title={statDescription("得点割合")}>得点割合</SortTh>
                      <SortTh table={assistPairSort} sortKey="m2" className="align-right" title={statDescription("2P成功数")}>2P成功数</SortTh>
                      <SortTh table={assistPairSort} sortKey="s2" className="align-right" title={statDescription("2P割合")}>2P割合</SortTh>
                      <SortTh table={assistPairSort} sortKey="m3" className="align-right" title={statDescription("3P成功数")}>3P成功数</SortTh>
                      <SortTh table={assistPairSort} sortKey="s3" className="align-right" title={statDescription("3P割合")}>3P割合</SortTh>
                      <SortTh table={assistPairSort} sortKey="ft" className="align-right" title={statDescription("FT成功数")}>FT成功数</SortTh>
                      <SortTh table={assistPairSort} sortKey="sft" className="align-right" title={statDescription("FT割合")}>FT割合</SortTh>
                    </tr>
                  </thead>
                  <tbody>
                    {sortRowsBy(teamAssistPairs, assistPairSort.sort, {
                      assister: (p) => playerLabel(playerNameById.get(p.assisterId) ?? p.assisterId),
                      scorer: (p) => playerLabel(playerNameById.get(p.scorerId) ?? p.scorerId),
                      count: (p) => p.count,
                      countShare: (p) => {
                        const t = teamAssistScorerTotals.get(p.scorerId);
                        return t && t.count > 0 ? p.count / t.count : null;
                      },
                      points: (p) => p.assisted2m * 2 + p.assisted3m * 3 + p.assistedFtm,
                      pointsShare: (p) => {
                        const t = teamAssistScorerTotals.get(p.scorerId);
                        return t && t.points > 0 ? (p.assisted2m * 2 + p.assisted3m * 3 + p.assistedFtm) / t.points : null;
                      },
                      m2: (p) => p.assisted2m,
                      s2: (p) => p.assisted2m / p.count,
                      m3: (p) => p.assisted3m,
                      s3: (p) => p.assisted3m / p.count,
                      ft: (p) => p.assistedFtm,
                      sft: (p) => p.assistedFtm / p.count,
                    })
                      .slice(0, displayedAssistPairs.length)
                      .map((p) => {
                      const points = p.assisted2m * 2 + p.assisted3m * 3 + p.assistedFtm;
                      const scorerTotal = teamAssistScorerTotals.get(p.scorerId);
                      const countSharePct = scorerTotal && scorerTotal.count > 0 ? (100 * p.count) / scorerTotal.count : null;
                      const pointsSharePct = scorerTotal && scorerTotal.points > 0 ? (100 * points) / scorerTotal.points : null;
                      return (
                        <tr key={`${p.assisterId}:${p.scorerId}`}>
                          <td className="align-left">{playerLabel(playerNameById.get(p.assisterId) ?? p.assisterId)}</td>
                          <td className="align-left">{playerLabel(playerNameById.get(p.scorerId) ?? p.scorerId)}</td>
                          <td className="align-right">{p.count}</td>
                          <td className="align-right">{countSharePct != null ? formatPct100(countSharePct) : "-"}</td>
                          <td className="align-right">{points}</td>
                          <td className="align-right">{pointsSharePct != null ? formatPct100(pointsSharePct) : "-"}</td>
                          <td className="align-right">{p.assisted2m}</td>
                          <td className="align-right">{formatPct100((100 * p.assisted2m) / p.count)}</td>
                          <td className="align-right">{p.assisted3m}</td>
                          <td className="align-right">{formatPct100((100 * p.assisted3m) / p.count)}</td>
                          <td className="align-right">{p.assistedFtm}</td>
                          <td className="align-right">{formatPct100((100 * p.assistedFtm) / p.count)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {teamAssistPairs.length > MAX_ASSIST_PAIR_ROWS && (
                <button className="load-more-button" type="button" onClick={() => setAssistPairsExpanded((v) => !v)}>
                  {assistPairsExpanded
                    ? `上位${MAX_ASSIST_PAIR_ROWS}パターンのみ表示`
                    : `全パターン表示（全${teamAssistPairs.length}パターン）`}
                </button>
              )}
              <GlossaryNote anchor={GLOSSARY_ANCHORS.assists} label="アシストの組み合わせ" scope="レギュラーシーズンの値です。" />
            </>
          )}
        </div>
      )}

      {tab === "lineups" && (
        <div className="team-tab-panel team-lineups-panel">
          <ConditionTitle title="ラインナップ" exportScope={`${season}シーズン`} conditions={composeLabels(seasonLabel)} />
          {pbpSupported && allLineups.length > 0 && (
            <ExportImageButton
              multi
              choicesLabel="保存する表"
              choices={lineupSaveChoices}
              defaultChoiceKey={lineupSaveChoices.find((c) => !c.disabledReason)?.key ?? "common"}
              restoreAfterSave={() => setLineupSaveKey(null)}
              disabledReason={coverageLoading ? "記録を読み込み中です。" : undefined}
            />
          )}
          {coverageLoading ? (
            <p className="loading">読み込み中...</p>
          ) : !pbpSupported ? (
            <p className="empty-message">このシーズンのデータには対応していません</p>
          ) : allLineups.length === 0 ? (
            <p className="empty-message">ラインナップデータがありません</p>
          ) : (
            <>
              {lineupMaxForeign !== undefined && lineupPeriodLoading && !lineupOcSummary && <p className="loading">読み込み中...</p>}
              {lineupOcSummary && (
                <FilterBar
                  stateKey={pk("lineupOcSummaryFilter")}
                  onClearAll={clearLineupFilters}
                  axes={[
                    gameTypeAxis(lineupOcFromIndex ? lineupOcGameType : "both", setLineupOcGameType, season, { defaultValue: "both", disabledReason: lineupOcFromIndex ? undefined : LINEUP_OC_CONDITION_UNAVAILABLE }),
                    // 下の5人組の表（出場区間をピリオドで絞る）にも効くので、クラッチタイムは選べない（設計書375章）
                    periodAxis(lineupOcFromIndex ? lineupOcPeriod : "all", setLineupOcPeriod, SEASON_PERIOD_OPTIONS_NO_CLUTCH, {
                      disabledReason: lineupOcFromIndex ? undefined : LINEUP_OC_CONDITION_UNAVAILABLE,
                    }),
                    { ...displayModeAxis(lineupOcFromIndex ? lineupOcDisplay : "total", setLineupOcDisplay, { disabledReason: lineupOcFromIndex ? undefined : LINEUP_OC_CONDITION_UNAVAILABLE }), defaultValue: "perGame" },
                    ...situationalAxes(lineupSituationalFilter, setLineupSituationalFilter, {
                      opponentWinRateSupported: !!opponentRecords,
                      opponentLatestWinRateSupported: !!opponentRecords?.latestWinRates,
                      ownTeamDivisionSupported: !!divisionHistory,
                      opponentDivisions: opponentDivisionChoices(divisionHistory, season, league),
                      disabledReason: lineupOcFromIndex ? undefined : LINEUP_OC_CONDITION_UNAVAILABLE,
                    }),
                  ]}
                />
              )}
              {lineupOcSummary && renderLineupOc(false, lineupOcSummary)}
              {renderLineupCommon(false)}
              <GlossaryNote anchor={GLOSSARY_ANCHORS.teamLineups} label="よく使われるラインナップ" />
            </>
          )}

          {(avgHeightCm != null || avgWeightKg != null || avgAge != null) && (
            <>
              <h2>
                スタメン平均（先発出場経験のある選手
                {starterComboCount != null && `・今シーズン${starterComboCount}通りの組み合わせを起用`}）
              </h2>
              <div className="stat-grid">
                <StatTile label="平均身長" value={avgHeightCm != null ? `${formatDecimal(avgHeightCm)}cm` : "-"} />
                <StatTile label="平均体重" value={avgWeightKg != null ? `${formatDecimal(avgWeightKg)}kg` : "-"} />
                <StatTile label="平均年齢" value={avgAge != null ? `${formatDecimal(avgAge)}歳` : "-"} />
              </div>
              {(avgHeightCm != null || avgWeightKg != null) && <HeightWeightNote players={players} />}
              {avgAge != null && <p className="rule-change-footnote">※ {AGE_BASE_NOTE}</p>}
            </>
          )}

          {pbpSupported && allLineups.length > 0 && renderStartingLineups(false)}


          <LineupSearch
            profiles={lineupProfiles}
            season={season}
            teamId={teamId ?? ""}
            playerNameById={playerNameById}
            games={(gameLogs ?? []).map((g) => ({ scheduleKey: g.scheduleKey, gameType: g.gameType, isHome: g.isHome }))}
            stateKey={pk}
            playerLabel={playerLabel}
            supported={lineupStintsSupported}
            stints={lineupStints}
            stintsLoading={lineupStintsLoading}
            stintsError={!!lineupStintsError}
            onSaveInfo={setLineupSearchInfo}
          />
          {lineupSaveKey && (
            <ExportTarget ref={lineupSaveRef} className="export-target-standings lineup-save-target" baseDate={{ kind: "season", season, gameType: lineupSaveBaseGameType }}>
              <div data-save-key={lineupSaveKey}>
                {lineupSaveKey === "oc" && lineupOcSummary && renderLineupOc(true, lineupOcSummary)}
                {lineupSaveKey === "common" && renderLineupCommon(true)}
                {lineupSaveKey === "starting" && renderStartingLineups(true)}
                {lineupSaveKey === "search" && (
                  <LineupSearch
                    profiles={lineupProfiles}
                    season={season}
                    teamId={teamId ?? ""}
                    playerNameById={playerNameById}
                    games={(gameLogs ?? []).map((g) => ({ scheduleKey: g.scheduleKey, gameType: g.gameType, isHome: g.isHome }))}
                    stateKey={pk}
                    playerLabel={(name) => name}
                    supported={lineupStintsSupported}
                    stints={lineupStints}
                    stintsLoading={lineupStintsLoading}
                    stintsError={!!lineupStintsError}
                    exportTitle={`${season}シーズン ${team.teamName}　ラインナップ検索`}
                  />
                )}
              </div>
            </ExportTarget>
          )}
        </div>
      )}

      {tab === "compare" && (
        <div className="team-tab-panel">
          <div className="player-compare-slots">
            {([0, 1] as const).map((i) => {
              const slot = compareSlots[i];
              const updateSlot = (patch: Partial<TeamCompareSlotState>) =>
                setCompareSlots((prev) => {
                  const next: [TeamCompareSlotState, TeamCompareSlotState] = [...prev];
                  next[i] = { ...next[i], ...patch };
                  return next;
                });
              return (
                <div className="player-compare-slot" key={i}>
                  <CompareSlotFilter
                    stateKey={pk(`compareSlot${i}`)}
                    selects={[
                      {
                        id: "target",
                        label: "対象",
                        value: slot.league ? "league" : "team",
                        options: [
                          { value: "team", label: teamLabel(team.teamId, team.teamName) },
                          { value: "league", label: LEAGUE_TEAM_NAME },
                        ],
                        onChange: (v) => updateSlot({ league: v === "league", filter: { range: { kind: "all" } } }),
                      },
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
                    opponentWinRateSupported={!!compareOpponentRecords[i]}
                    opponentLatestWinRateSupported={!!compareOpponentRecords[i]?.latestWinRates}
                    ownTeamDivisionSupported={!!divisionHistory}
                    opponentDivisions={opponentDivisionChoices(divisionHistory, slot.season, league)}
                  />
                </div>
              );
            })}
          </div>
          <FilterBar
            simple
            stateKey={pk("compareCommon")}
            axes={[
              gameTypeAxis(compareGameType, setCompareGameType, null),
            ]}
          />
          <CompareCategoryBar
            category={compareTab}
            onCategory={setCompareTab}
            perspective={comparePerspective}
            onPerspective={setComparePerspective}
          />
          {compareSlotDescriptions.length > 0 && (
            <ConditionTitle title={compareTitle.title} conditions={compareTitle.conditions} />
          )}
          {compareDataLoading && <p className="loading">データ取得中...</p>}
          {careerLoading && !careerData ? (
            <p className="loading">読み込み中...</p>
          ) : careerError ? (
            <p className="error-message">{careerError}</p>
          ) : (
            <ComparisonTable
              statScope="team"
              rows={compareRows}
              defs={teamCompareDefs(compareTab, comparePerspective, foulColumnsSplit(compareSlots.map((slot) => slot.season).filter((s): s is string => !!s)))}
              rowKey={(r) => r.key}
              name={(r) => r.label}
              linkTo={(r) => (r.isLeague ? undefined : `/teams/${teamId}`)}
              teamColor={(r) => (r.isLeague ? LEAGUE_COLOR : accentColor)}
              jaNames
            />
          )}
          {compareTab === "misc" && (
            <RuleChangeFootnote seasons={compareSlots.map((slot) => slot.season).filter((s): s is string => !!s)} />
          )}
          <GlossaryNote anchor={GLOSSARY_ANCHORS.boxscoreColumns} label="比較" scope="選んだシチュエーション別の絞り込みで絞った試合の1試合平均です。" />
        </div>
      )}
    </div>
    </PlayerNamePool>
    </TeamDetailPublicMediaScope>
  );
}

/** 値の下に順位を添え、上位3位・下位3位は色を付けるマス（チーム詳細のチームスタッツ。値が「-」のマスには付けない） */
function RankedValueCell({ column, rankOf, value, className }: { column: { key: string; label: string }; rankOf: TeamRankLookup; value: ReactNode; className?: string }) {
  const rank = value === "-" ? undefined : rankOf(column);
  return (
    <td className={`align-right${rankTierClass(rank)}${className ? ` ${className}` : ""}`}>
      {value}
      <TeamRankText rank={rank} />
    </td>
  );
}

function TeamScheduleRowView({
  row,
  perspective,
  columns,
  boxTotals,
  pointsColumns,
  points,
  flowKeys,
  flowLog,
}: {
  row: TeamScheduleRow;
  perspective: TeamPerspective;
  columns: BoxscoreColumn[];
  boxTotals: TeamGameBoxTotals | null;
  pointsColumns: TeamPointsExtraColumn[];
  points: TeamPointsBreakdownResult | null;
  flowKeys: ScheduleFlowKey[];
  flowLog: TeamGameLog | undefined;
}) {
  return (
    <tr className={`schedule-row status-${row.status}`}>
      <ScheduleLeadCells row={row} />
      {teamTableCells(columns, pointsColumns, flowKeys).map((cell, i, cells) => (
        <td key={cell.key} className={`align-right ${groupStartClass(cells, i)}`}>
          {cell.kind === "flow"
            ? scheduleFlowText(flowLog, cell.flow, perspective)
            : cell.kind === "pts"
              ? formatTeamPointsExtraColumn(points, cell.col, perspective, "total")
              : !boxTotals
                ? "-"
                : perspective === "own"
                  ? cell.col.format(boxTotals.own, boxTotals.ownCtx)
                  : perspective === "opp"
                    ? cell.col.format(boxTotals.opp, boxTotals.oppCtx)
                    : formatColumnDiff(cell.col, boxTotals.own, boxTotals.ownCtx, boxTotals.opp, boxTotals.oppCtx)}
        </td>
      ))}
      <td className="align-left">{row.venue ?? "-"}</td>
    </tr>
  );
}

/** 日程結果の各行の先頭の3つのセル（日付・対戦相手・結果）。カテゴリタブによらず共通 */
function ScheduleLeadCells({ row, shortDate = false }: { row: TeamScheduleRow; /** 年を2桁にする（スマホ幅のラインスコア） */ shortDate?: boolean }) {
  const linkTo = row.status === "upcoming" || row.resultOnly ? undefined : `/games/${row.scheduleKey}`;
  const teamLabel = useTeamLabel();
  return (
    <>
      <td className="align-left">{linkTo ? <Link to={linkTo} className="cell-link">{shortDate ? row.date.slice(2) : row.date}</Link> : shortDate ? row.date.slice(2) : row.date}</td>
      <td className="align-left">
        <MaybeLink to={linkTo}>
          {row.isHome ? "vs" : "@"}{" "}
          {row.opponentTeamId ? <ResponsiveTeamName teamId={row.opponentTeamId} name={row.opponentName} nowrap /> : (
            // これからの試合は相手のチームIDが無いので、名前から略称を引く（スマホ幅だけ）
            <span className="record-date-nowrap">{teamLabel(null, row.opponentName)}</span>
          )}
          {row.gameType === "playoff" && <span className="playoff-badge">PO</span>}
        </MaybeLink>
      </td>
      <td className="align-right">
        <MaybeLink to={linkTo}>
          {row.status === "final" && (
            <span
              className={`result-badge ${(row.teamScore ?? 0) > (row.opponentScore ?? 0) ? "win" : "loss"}`}
              title={row.resultOnly ? resultOnlyReasonLabel(row.resultOnly) : undefined}
            >
              {row.teamScore}-{row.opponentScore}
            </span>
          )}
          {row.resultOnly === "forfeit" && <span className="cancelled-badge">{(row.teamScore ?? 0) > (row.opponentScore ?? 0) ? "不戦勝" : "不戦敗"}</span>}
          {row.status === "live" && <span className="live-badge">進行中</span>}
          {row.status === "upcoming" &&
            (row.tipoffTime ? (
              <span className="schedule-tipoff">{row.tipoffTime}</span>
            ) : (
              <span className="upcoming-badge">予定</span>
            ))}
        </MaybeLink>
      </td>
    </>
  );
}

/** 日程結果のカテゴリタブ「Periods」の行（ラインスコア。DESIGN.md 226章）。各区間は「自チーム-相手」。延長は overtimeColumns 列（試合の延長の本数が少なければ「-」） */
function TeamScheduleLinescoreRowView({ row, line, overtimeColumns }: { row: TeamScheduleRow; line: Linescore | null; overtimeColumns: number }) {
  const narrow = useMediaQuery("(max-width: 560px)");
  return (
    <tr className={`schedule-row status-${row.status}`}>
      <ScheduleLeadCells row={row} shortDate={narrow} />
      {[0, 1, 2, 3].map((q) => (
        <td key={q} className="align-right">
          {line ? `${formatLinescoreCell(line.own[q], line.opp[q])}${line.fromPbp.includes(q + 1) ? "＊" : ""}` : "-"}
        </td>
      ))}
      {Array.from({ length: overtimeColumns }, (_, i) => {
        const ot = line && i < line.overtimes ? line.ot?.[i] : undefined;
        return (
          <td key={i} className="align-right">
            {ot ? formatLinescoreCell(ot.own, ot.opp) : "-"}
          </td>
        );
      })}
      <td className="align-left">{row.venue ?? "-"}</td>
    </tr>
  );
}

function MaybeLink({ to, children }: { to?: string; children: ReactNode }) {
  return to ? (
    <Link to={to} className="cell-link">
      {children}
    </Link>
  ) : (
    <>{children}</>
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
 * 「クラブレコード」タブの1試合記録カード。個人詳細ページのCareerHighCardと同じ方式
 * （同値タイの試合が複数ある場合、代表試合〔最新〕を主表示にし、残りを「他◯試合」で展開する）。
 * `topEntries`が渡された場合（クラブレコード・クラブワースト・被記録の全て、Batch 3・
 * 2026-09-16にクラブレコード以外へも拡大）、項目名自体をクリックするとトップ◯（同値タイの
 * 末尾は全員含む。件数は呼び出し側が決める。TOV・失点等「多い方が悪い」項目のワースト側は
 * トップ5、それ以外はトップ10）が別途展開できる。デフォルトは非表示
 */
function ClubRecordCard({
  recordKey,
  tieKey,
  label,
  display,
  game,
  otherGames,
  rank,
  expandedKeys,
  onToggle,
  topEntries = [],
  format,
  fraction,
  topNExpandedKeys,
  onToggleTopN,
  showScore = false,
}: {
  /** 項目のキー（逆転勝利・逆転負け・最大のランは、最終スコアなどを添える） */
  recordKey: string;
  tieKey: string;
  label: string;
  display: string;
  game: TeamRecordGame;
  otherGames: TeamRecordGame[];
  /** 歴代クラブ横断順位（Phase H7）。「◯位/◯チーム」形式。未算出（league-team-rankings.json
   * 未生成、またはクラブワースト等の非対象項目）の場合は表示しない */
  rank?: string;
  expandedKeys: Set<string>;
  onToggle: (key: string) => void;
  topEntries?: TopRecordEntry<TeamRecordGame>[];
  format?: (v: number) => string;
  fraction?: (g: TeamRecordGame) => readonly [number, number];
  topNExpandedKeys?: Set<string>;
  onToggleTopN?: (key: string) => void;
  /** 試合の日付・対戦相手の後ろに、最終スコア（自チーム-相手）を添える */
  showScore?: boolean;
}) {
  const expanded = expandedKeys.has(tieKey);
  const topNExpanded = topNExpandedKeys?.has(tieKey) ?? false;
  const topNAvailable = topEntries.length > 1 && !!onToggleTopN;
  const detailOf = (g: TeamRecordGame, value: number): string | null => {
    const d = teamRecordDetail(recordKey, g);
    return d ? formatTeamRecordDetail(d, value) : null;
  };
  const firstDetail = detailOf(game, game.maxRun ?? 0);
  const scoreOf = (g: TeamRecordGame) => (showScore ? `　${g.teamScore}-${g.opponentScore}` : "");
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
        <RecordValue text={display} fraction={fraction?.(game)} />
      </div>
      {rank && <div className="career-high-rank">{rank}</div>}
      <RouterLink to={`/games/${game.scheduleKey}?season=${game.season}`} className="career-high-game-link">
        {game.date}　{game.isHome ? "vs" : "@"}
        <ResponsiveTeamName teamId={game.opponentTeamId} name={game.opponentTeamName} always nowrap />
        {scoreOf(game)}
      </RouterLink>
      {firstDetail && <div>{firstDetail}</div>}
      {otherGames.length > 0 && (
        <>
          <button type="button" className="career-high-others-toggle" onClick={() => onToggle(tieKey)}>
            {expanded ? "閉じる" : `他${otherGames.length}試合`}
          </button>
          {expanded && (
            <ul className="career-high-others-list">
              {otherGames.map((g) => (
                <li key={g.scheduleKey}>
                  <RouterLink to={`/games/${g.scheduleKey}?season=${g.season}`} className="career-high-game-link">
                    {g.date}　{g.isHome ? "vs" : "@"}
                    <ResponsiveTeamName teamId={g.opponentTeamId} name={g.opponentTeamName} always nowrap />
                    {scoreOf(g)}
                  </RouterLink>
                  {detailOf(g, g.maxRun ?? 0) && <div>{detailOf(g, g.maxRun ?? 0)}</div>}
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
                  <RouterLink to={`/games/${e.game.scheduleKey}?season=${e.game.season}`} className="career-high-game-link">
                    <span className="record-date-nowrap">{e.game.date}</span>　{e.game.isHome ? "vs" : "@"}
                    <ResponsiveTeamName teamId={e.game.opponentTeamId} name={e.game.opponentTeamName} always nowrap />
                    {scoreOf(e.game)}
                  </RouterLink>
                  {detailOf(e.game, e.value) && <div>{detailOf(e.game, e.value)}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/**
 * 「クラブレコード」タブのシーズン単位記録カード（最多勝利数・最多連勝）。ClubRecordCardと同じ
 * タイ表示方式だが、試合ではなくシーズン単位（同値タイの他シーズンを展開）で扱う
 */
/** 最少勝利数・最多敗戦数のカードの下の注記 */
const SHORTENED_SEASONS_NOTE = "2019-20〜2021-22は中止の試合が多く試合数がそろわないため対象外";

function SeasonRecordCard({
  teamId,
  tieKey,
  label,
  display,
  season,
  otherSeasons,
  rank,
  note,
  expandedKeys,
  onToggle,
}: {
  teamId: string;
  tieKey: string;
  label: string;
  display: string;
  season: string;
  otherSeasons: string[];
  /** 歴代クラブ横断順位（Phase H7）。「◯位/◯チーム」形式 */
  rank?: string;
  /** カードの下に添える一言 */
  note?: string;
  expandedKeys: Set<string>;
  onToggle: (key: string) => void;
}) {
  const expanded = expandedKeys.has(tieKey);
  return (
    <div className="career-high-card">
      <div className="career-high-label">{label}</div>
      <div className="career-high-value">{display}</div>
      {rank && <div className="career-high-rank">{rank}</div>}
      <RouterLink to={`/teams/${teamId}?season=${season}`} className="career-high-game-link">
        {season}シーズン
      </RouterLink>
      {otherSeasons.length > 0 && (
        <>
          <button type="button" className="career-high-others-toggle" onClick={() => onToggle(tieKey)}>
            {expanded ? "閉じる" : `他${otherSeasons.length}シーズン`}
          </button>
          {expanded && (
            <ul className="career-high-others-list">
              {otherSeasons.map((s) => (
                <li key={s}>
                  <RouterLink to={`/teams/${teamId}?season=${s}`} className="career-high-game-link">
                    {s}シーズン
                  </RouterLink>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {note && <div className="career-high-note">{note}</div>}
    </div>
  );
}

interface PlayerStatsCandidate {
  playerId: string;
  logs: PlayerGameLog[];
  ownTeamByScheduleKey: Map<string, GameTeamInfo>;
}

interface TeamPlayerStatsRow {
  player: PlayerSummary;
  ctx: SeasonBoxscoreCtx;
  ddtd: { dd: number; td: number; p10: number };
  /** シューティングタブ用: この行（選手×このチーム在籍分）に属する試合ログ */
  logs: PlayerGameLog[];
}

/**
 * 「選手スタッツ」タブ: 選択中シーズンに一度でもこのチームでプレーした選手の一覧
 * （シーズン内移籍選手は移籍前後どちらのチームでも、そのチーム在籍分のみのスタッツで表示する。
 * 集計自体は個人詳細ページ「シーズン別成績」と同じbuildTeamSplitRowsFromPeriodSource（選手のピリオド別の索引から）を再利用し、
 * 対象チームの行だけを抽出している。呼び出し元のfetch・行構築ロジック参照）。カテゴリタブ切り替え・
 * 列ヘッダーソートは個人詳細ページのSeasonBreakdownTableと同じ方式を踏襲する。
 * レギュラー/プレーオフ/合算・Q別/前後半・表示は親のFilterBarで選ぶ
 */
function TeamPlayerStatsTable({
  rows,
  pageTeamId,
  displayMode,
  periodSelected,
  emptyMessage,
  activeTab: controlledActiveTab,
  onTabChange,
  teamYahooPbp,
  teamYahooPbpLoading,
  foulSplit,
  season,
}: {
  rows: TeamPlayerStatsRow[];
  pageTeamId: string;
  /** 表のシーズン（名前の右のルーキーの印用） */
  season: string;
  /** Miscのファウルの列をTF1・TF2・FLAG・DISRにするか（このシーズンが2026-27以降） */
  foulSplit: boolean;
  /** Q別/前後半を選んでいる。DD2・TD3 は試合全体の記録でしか判定できないため「-」にする（DESIGN.md 180章） */
  periodSelected: boolean;
  /** 行が無いときの文言（未指定は「選手スタッツがありません」） */
  emptyMessage?: string;
  /** 試合種別・表示・Q別/前後半・S軸は親のFilterBarで選ぶ（このコンポーネントは表示モードを読むだけ） */
  displayMode: SeasonDisplayMode;
  /** カテゴリタブ（シューティングを含む）を外部から制御する（BoxscoreTable.tsxのactiveTab/
   * onTabChangeと同じパターン。DESIGN.md参照）。シューティングタブ選択時のteamYahooPbp遅延取得を
   * 親コンポーネント側でトリガーする必要があるため */
  activeTab?: SeasonBoxTabKey | "shooting" | "onoff";
  onTabChange?: (tab: SeasonBoxTabKey | "shooting" | "onoff") => void;
  teamYahooPbp: Map<string, YahooGamePbp>;
  teamYahooPbpLoading: boolean;
}) {
  const [internalTab, setInternalTab] = useState<SeasonBoxTabKey | "shooting" | "onoff">("traditional");
  const tab = controlledActiveTab ?? internalTab;
  const setTab = onTabChange ?? setInternalTab;
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const columns = tab === "shooting" ? [] : tab === "onoff" ? SEASON_ONOFF_COLUMNS : seasonBoxColumnsWithFtrPpp(tab, foulSplit);
  const ddtdUnavailable = periodSelected;

  // シューティングタブ: 各行（選手×このチーム在籍分）に属する試合のscheduleKeyから
  // teamYahooPbpのショットを引いてShotTypeBreakdownを組み立てる
  const shotBreakdownByPlayerId = new Map<string, ShotTypeBreakdown>();
  if (tab === "shooting") {
    for (const r of rows) {
      const shots = r.logs
        .flatMap((l) => teamYahooPbp.get(l.scheduleKey)?.shots ?? [])
        .filter((s) => s.playerId === r.player.playerId);
      shotBreakdownByPlayerId.set(r.player.playerId, buildShotTypeBreakdown(shots));
    }
  }
  const shotTypeKeys =
    tab === "shooting"
      ? sortShotTypeKeys([...new Set([...shotBreakdownByPlayerId.values()].flatMap((b) => Object.keys(b)))])
      : [];
  const shotColumns = shotTypeEntityColumns<TeamPlayerStatsRow>(
    shotTypeKeys,
    (r) => shotBreakdownByPlayerId.get(r.player.playerId),
    displayMode === "total" ? "total" : "perGame",
    (r) => r.ctx.raw.gamesPlayed,
  );

  const rowSortValue = (r: TeamPlayerStatsRow, key: string): number | string => {
    switch (key) {
      case "player":
        return r.player.name;
      case "dd2":
        return ddtdUnavailable ? 0 : r.ddtd.dd;
      case "td3":
        return ddtdUnavailable ? 0 : r.ddtd.td;
      case "pts10":
        return ddtdUnavailable ? 0 : r.ddtd.p10;
      default: {
        if (tab === "shooting") {
          const col = shotColumns.find((c) => c.key === key);
          return col ? col.sortValue(r) : 0;
        }
        const col = columns.find((c) => c.key === key);
        return col ? col.value(r.ctx, displayMode) : 0;
      }
    }
  };

  const sortedRows = useMemo(() => {
    if (!sortKey) return rows;
    const factor = sortDir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const av = rowSortValue(a, sortKey);
      const bv = rowSortValue(b, sortKey);
      if (typeof av === "number" && typeof bv === "number") return (av - bv) * factor;
      return String(av).localeCompare(String(bv), "ja") * factor;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sortKey, sortDir, columns, displayMode, tab, shotColumns, shotBreakdownByPlayerId]);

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

  return (
    <>
      {rows.length === 0 ? (
        <p className="empty-message">{emptyMessage ?? "選手スタッツがありません"}</p>
      ) : (
        <>
          <div className="tab-bar export-hide">
            {SEASON_BOX_TABS.map((t) => (
              <button key={t.key} className={`tab-button${tab === t.key ? " active" : ""}`} onClick={() => setTab(t.key)} type="button">
                {t.label}
              </button>
            ))}
            <button
              className={`tab-button${tab === "shooting" ? " active" : ""}`}
              onClick={() => setTab("shooting")}
              title={TEAM_SHOOTING_TAB_TOOLTIP}
              type="button"
            >
              {CATEGORY_LABELS.shooting}
            </button>
            <button className={`tab-button${tab === "onoff" ? " active" : ""}`} onClick={() => setTab("onoff")} type="button">
              {ONOFF_TAB_LABEL}
            </button>
          </div>
          {tab === "shooting" && teamYahooPbpLoading ? (
            <p className="loading">読み込み中...</p>
          ) : tab === "shooting" && shotTypeKeys.length === 0 ? (
            <p className="empty-message">このシーズンのデータには対応していません</p>
          ) : (
            <div className="table-scroll">
              <table className="stats-table">
                <thead>
                  <ScoringGroupRow columns={tab === "shooting" ? shotColumns : columns} leading={1} trailing={3} />
                  <tr>
                    <th className="align-left sortable-col" onClick={() => handleHeaderClick("player")} aria-sort={sortAria("player")}>
                      選手{sortIndicator("player")}
                    </th>
                    {(tab === "shooting" ? shotColumns : columns).map((col, i, all) => (
                      <th
                        key={col.key}
                        className={`align-right sortable-col ${groupStartClass(all, i)}`}
                        title={statDescription(col.label)}
                        onClick={() => handleHeaderClick(col.key)}
                        aria-sort={sortAria(col.key)}
                      >
                        {col.label}
                        {sortIndicator(col.key)}
                      </th>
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
                  {sortedRows.map((r) => (
                    <tr key={r.player.playerId}>
                      <td className="align-left">
                        <Link to={`/players/${r.player.playerId}`} className="cell-link">
                          <div className="player-cell">
                            <TeamDetailPublicPlayerPhoto season={season} pageTeamId={pageTeamId} playerId={r.player.playerId} size={32} className="player-cell-photo" />
                            <div className="player-cell-info">
                              <div className="player-cell-name">
                                <ResponsivePlayerName name={r.player.name} />
                              </div>
                              {playerProfileLine(r.player) && <div className="player-cell-profile">{playerProfileLine(r.player)}</div>}
                            </div>
                          </div>
                        </Link>
                      </td>
                      {tab === "shooting"
                        ? shotColumns.map((col) => (
                            <td key={col.key} className="align-right">
                              {col.format!(r)}
                            </td>
                          ))
                        : columns.map((col, i) => (
                            <td key={col.key} className={`align-right ${groupStartClass(columns, i)}`}>
                              {col.format(r.ctx, displayMode)}
                            </td>
                          ))}
                      <td className="align-right">{ddtdUnavailable ? "-" : r.ddtd.dd}</td>
                      <td className="align-right">{ddtdUnavailable ? "-" : r.ddtd.td}</td>
                      <td className="align-right">{ddtdUnavailable ? "-" : r.ddtd.p10}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </>
  );
}
