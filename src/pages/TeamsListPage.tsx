import { SaveTeamChip } from "../components/SaveTeamChip";
import { PAINT2_NOTE, withoutCoverageColumn } from "../lib/teamPaint2";
import { useDropUnavailableHalf } from "../lib/useDropUnavailableHalf";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { useFoulConditionCleanup, useSeasonFilterCleanup } from "../lib/seasonFilterCleanup";
import { foulColumnsSplit } from "../lib/ruleChange";
import { GLOSSARY_ANCHORS } from "../lib/glossaryAnchors";
import { GlossaryNote } from "../components/GlossaryNote";
import { statConditionsBarExtra } from "../components/StatConditionsEditor";
import { biweekScopeLabel, leagueBiweekPeriods } from "../lib/biweekSituation";
import { choiceNumberParam, clearUrlParams, enumParam, situationalParam, statConditionsParam, stringParam, useUrlState } from "../lib/urlState";
import { CLASSIFICATION_PARAM, DISPLAY_MODE_PARAM, GAME_TYPE_PARAM, PERSPECTIVE_PARAM, TEAM_SEASON_PERIOD_PARAM, VENUE_PARAM } from "../lib/urlFilterParams";
import { classificationFilterLabel } from "../lib/classificationFilter";
import { classPeriodAvailable, hasUnclassifiedRows, maskClassSplitColumns, splitClassOfFilter, sumClassTotals, withOppMinutes, type TeamClassSelection } from "../lib/teamClassSplit";
import { useClassSplitSource } from "../lib/teamClassSplitLoad";
import { SEASON_PERIOD_OPTIONS, shortGamesPeriodNote, MANUAL_BOXSCORE_PERIOD_NOTE, hasManualBoxscoreSeason, hasShortGameSeason, seasonPeriodOption } from "../lib/seasonPeriod";
import { sumTeamPeriodTotals, useTeamPeriodSource, type TeamPeriodSource, type TeamPeriodValue } from "../lib/teamPeriodTotals";
import { FOREIGN_COUNTS, hasForeignColumns, logsHaveForeignSeconds, sumForeignCourt, type ForeignPeriodValue } from "../lib/teamForeignCourt";
import { formatMinutesFromSeconds } from "../lib/boxscoreAggregate";
import {
  buildStatConditionItems,
  DEFAULT_STAT_CONDITIONS,
  filterByStatConditions,
  hasActiveStatConditions,
  mergedStatConditionParts,
  mergedStatConditionsTitle,
} from "../lib/statConditions";
import { buildTeamConditionDefs } from "../lib/teamConditionItems";
import { postseasonLabel } from "../lib/postseasonLabels";
import { Navigate, useLocation } from "react-router-dom";
import { LEAGUE_SPAN_LABELS, useLeague, type League } from "../lib/league";
import { ONE_RANKING_FORCED_TOV_REASON, ONE_RANKING_SHOOTING_REASON, ONE_TEAMS_TAB_REASONS } from "../lib/leagueAvailability";
import { SPLIT_CLASSIFICATION_UNAVAILABLE_REASON, splitClassificationBlocked } from "../lib/classificationFilter";
import { ClassificationNotes } from "../components/ClassificationNotes";
import { seasonRuleFor } from "../../shared/seasonRules";
import { legacyTeamRecordsTarget } from "../lib/legacyRecordsUrl";
import {
  fetchClubHonors,
  fetchDivisionHistory,
  fetchTeamHistory,
  fetchLeagueAverage,
  fetchSchedule,
  fetchLeagueTeamRankings,
  fetchSeasonRules,
  fetchLeagueSeasons,
  fetchTeams,
} from "../lib/data";
import { LEAGUE_TEAM_ID, LEAGUE_TEAM_NAME } from "../lib/leagueAverage";
import { leagueRowOf } from "../lib/leagueRow";
import { scopedTurnovers } from "../lib/teamTurnoverScoped";
import { useJsonData } from "../lib/useJsonData";
import { tovBallsBlock, TOV_BALLS_CLASS_REASON, TOV_BALLS_FAILED, useTovBalls, withTovBalls } from "../lib/tovBalls";
import { CATEGORY_LABELS } from "../lib/categoryLabels";
import { useYahooPbpCoverage } from "../lib/useSeasonCoverage";
import type {
  ClubHonor,
  ClubHonorsFile,
  DivisionHistoryFile,
  LeagueTeamRankEntry,
  LeagueTeamRankingsFile,
  TeamForcedTurnovers,
  TeamGameLog,
  TeamSummary,
} from "../../shared/types";
import { SortableTable, type Column } from "../components/SortableTable";
import { TeamLogo } from "../components/TeamLogo";
import { LeagueLogo } from "../components/LeagueLogo";
import { LeagueLogoSeasonContext } from "../lib/leagueLogo";
import { SeasonLink } from "../components/SeasonLink";
import { FilterBar } from "../components/FilterBar";
import { ConditionTitle } from "../components/ConditionTitle";
import type { BaseDateSpec } from "../lib/dataBaseDate";
import { perspectiveFilePart, perspectiveTitleSuffix, type TitlePerspective } from "../lib/titlePerspective";
import { sortOrderLabel } from "../components/SortMark";
import { withTierColors } from "../lib/teamTierColors";
import { ResultOnlyNote } from "../components/ResultOnlyNote";
import { LeagueSeasonRecords } from "../components/LeagueSeasonRecords";
import { RecordValue } from "../components/RecordValue";
import { FGA_ORDER_LABELS, FgaCompositionChart, type FgaChartTeam, type FgaShareOrder } from "../components/FgaCompositionChart";
import { fgaShare, foreignShareFromSeconds, teamClassificationShareFromTotals, teamScoringShareFromTotals, type ForeignShare } from "../lib/shareCharts";
import {
  classificationAxis,
  displayModeAxis,
  gameTypeAxis,
  leagueVenueAxis,
  periodAxis,
  perspectiveAxis,
  simpleSelectAxis,
  situationalAxes,
  statItemAxis,
  type FilterAxis,
} from "../lib/filterAxes";
import { RuleChangeFootnote } from "../components/RuleChangeFootnote";
import {
  composeLabels,
  displayModeLabels,
  gameTypeLabels,
  leagueVenueLabels,
  periodLabels,
  periodTitleHead,
  perspectiveLabels,
  teamClassLabels,
  SEASON_TOTAL_ONLY_LABELS,
  situationalFilterLabels,
  type LeagueVenue,
} from "../lib/conditionLabels";
import {
  computeOpponentWinPctAvg,
  filterGameLogs,
  type SituationalFilter,
} from "../lib/situational";
import {
  filterByGameType,
  type SeasonGameTypeFilter,
} from "../lib/playerSeasonBoxscore";
import { BOXSCORE_TABS, type BoxscoreTabKey } from "../components/BoxscoreTable";
import {
  FOREIGN_COURT_ORDER_LABELS,
  ForeignPlayerCourtTimeChart,
  type ForeignCourtOrder,
} from "../components/ForeignPlayerCourtTimeChart";
import { usePageState } from "../lib/pageStateCache";
import { ExportImageButton, type ExportChoice } from "../components/ExportImageButton";
import { TeamSituationTab } from "../components/TeamSituationTab";
import { TeamSituationRecordTab } from "../components/TeamSituationRecordTab";
import { PageTitleRow } from "../components/HeaderActions";
import { ExportTarget } from "../components/ExportTarget";
import { buildOpponentSeasonWinRates, matchesOpponentStrength, opponentStrengthLabel } from "../lib/opponentStrength";
import { logsHaveOn4, ON4_ALL_LABEL, ON4_GAMES_AXIS_LABEL, ON4_NO_DATA_REASON, ON4_ONLY_LABEL, ON4_UNAVAILABLE_REASON, on4Supported, onlyOn4Games } from "../lib/on4Core";
import { buildExportFilename } from "../lib/conditionLabels";
import { addGameFlow } from "../lib/gameFlowTotals";
import { AssistSelfChart, type AssistSelfChartTeam } from "../components/AssistSelfChart";
import { ASSIST_SELF_ORDER_LABELS, SELF_SHOT_KIND_LABELS, assistSelfShare, type AssistSelfOrder, type SelfShotKind } from "../lib/selfScoring";
import { SCORING_ORDER_LABELS, ScoringCompositionChart, type PointsShareOrder } from "../components/ScoringCompositionChart";
import {
  CLASSIFICATION_ORDER_LABELS,
  ClassificationCompositionChart,
  type ClassificationShareOrder,
} from "../components/ClassificationCompositionChart";
import { formatDecimal, formatPct, formatRecord, formatSigned, formatWinPct } from "../lib/format";
import { offensiveRating, safeDiv } from "../../shared/formulas";
import { SHOT_TYPE_DISPLAY_ORDER, shotTypeDiffColumns, shotTypeEntityColumns, sortShotTypeKeys } from "../lib/shotTypeBreakdown";
import {
  CAREER_TOTAL_DEFS,
  TEAM_RECORD_STATS,
  currentStreak,
  formatTeamStreak,
  type TeamStreak,
} from "../../shared/teamRecords";
import { leagueTeamCurrentCategoryLabel, leagueTeamDisplayName, leagueTeamLinkPath } from "../lib/leagueTeamNames";
import { RECORD_MODE_PARAM, teamGameRecordRankingUrl } from "../lib/teamRecordRankingUrl";
import { CareerLeaderCard } from "../components/CareerLeaderCard";
import { careerRecordRankingUrl } from "../components/CareerRecordRanking";
import { TEAM_SEASON_RECORD_ITEMS, teamSeasonRecordEntries, teamSeasonRecordRankingUrl } from "../components/TeamSeasonRecordRanking";
import { TeamRecordLeaderCard } from "../components/TeamRecordLeaderCard";
import { TEAM_RECORD_MODE_LABELS, allTimeTeamRecordRows, teamRecordItems, type TeamRecordMode } from "../lib/teamGameRecords";
import { opponentDivisionChoices } from "../lib/divisionGroups";
import {
  buildAdvancedColumns,
  buildMiscColumns,
  withLiveDeadTovColumns,
  buildScoringColumns,
  withoutSelfPctColumns,
  teamShotMadeSource,
  buildTraditionalColumns,
  DEFAULT_SORT_KEY,
  sumTeamGameLogs,
  type AllTeamsRow,
  EMPTY_TOTALS,
  type TeamPerspective,
  type TeamTotals,
} from "../lib/teamStatsColumns";
import { statDescription } from "../lib/statDescriptions";
import { useAllTeamGameLogs, useLeagueSituationalContext } from "../lib/teamRankingData";
import { ResponsiveTeamName } from "../components/ResponsiveTeamName";
import { OtherRuns, StreakPeriod } from "../components/StreakRecordCard";
import { useCompletedRegularSeasons } from "../lib/regularSeasonComplete";
import { withResultOnlyLogs } from "../lib/resultOnlyGames";
import { isPastSeason } from "../lib/season";
import { isOffseasonMonth } from "../lib/streakRecords";
import { buildStreakTeamRow, signedStreak, STREAKS_CATEGORY_LABEL, type StreakTeamRow } from "../lib/streaksTab";
import { teamNameInSeason, useTeamText, teamNameSortValue } from "../lib/teamLabel";
import { aggregatePeriodScoring, type PeriodScoringRow } from "../lib/teamPeriodScoring";
import { buildPeriodColumns } from "../lib/teamPeriodColumns";
import { periodScoringNote } from "../components/TeamPeriodCells";
import { TtsNameLegend, TtsTable, TtsViewControls, type TtsLeadingColumn } from "../components/TtsTable";
import { useTtsView } from "../lib/ttsView";
import {
  addTtsTotals,
  emptyTtsTotals,
  TTS_CATEGORY_LABEL,
  ttsRowValues,
  ttsSeasonSupported,
  sumTtsTotals,
  TTS_UNSUPPORTED_NOTE,
  TTS_CLUTCH_UNSUPPORTED_REASON,
  useTtsSource,
  type TtsPeriodValue,
  type TtsRowValues,
  type TtsTotals,
} from "../lib/teamTts";
import { SortTh } from "../components/SortTh";
import { recordSortValue, sortRowsBy, useTableSort } from "../lib/useTableSort";

type TeamsPageTab = "stats" | "records" | "champions" | "recent" | "situation" | "situationRecord";

/**
 * チーム一覧のURLのキー（DESIGN.md 163章）。view＝ページのタブ、tab＝全チームスタッツのカテゴリ、tov＝Forced TOV の向き、
 * scope＝記録の範囲、cat・venue・stat＝歴代の記録のカテゴリ・会場・項目、n＝直近成績の試合数
 */
const TEAMS_VIEW_PARAM = enumParam<TeamsPageTab>("view", ["stats", "records", "champions", "recent", "situation", "situationRecord"], "stats");
type TeamsBoxTab = BoxscoreTabKey | "shooting" | "forcedTurnovers" | "foreignPlayers" | "scoringComposition" | "periods" | "timeToShot" | "streaks";
const TEAMS_BOX_TAB_PARAM = enumParam<TeamsBoxTab>(
  "tab",
  ["traditional", "advanced", "misc", "scoring", "shooting", "forcedTurnovers", "foreignPlayers", "scoringComposition", "periods", "timeToShot", "streaks"],
  "traditional",
  { traditional: "trad", advanced: "adv", shooting: "shoot", forcedTurnovers: "tov", foreignPlayers: "oc", scoringComposition: "share", timeToShot: "tts" },
);
const TURNOVER_PERSPECTIVE_PARAM = enumParam<"forced" | "committed">("tov", ["forced", "committed"], "forced");
/** Scoring % の8つのグラフ（保存は1グラフ1枚。設計書451章）。name＝画像のタイトル・ファイル名に入れるグラフ名 */
const SHARE_GRAPHS = [
  { key: "score-own", name: "得点構成", group: "score" },
  { key: "score-opp", name: "失点構成", group: "score" },
  { key: "fga-own", name: "FG試投構成", group: "fga" },
  { key: "fga-opp", name: "opp FG試投構成", group: "fga" },
  { key: "assist-own", name: "アシストの有無", group: "assist" },
  { key: "assist-opp", name: "相手のアシストの有無", group: "assist" },
  { key: "class-own", name: "得点構成（登録区分）", group: "class" },
  { key: "class-opp", name: "失点構成（登録区分）", group: "class" },
] as const;
type ShareGraphKey = (typeof SHARE_GRAPHS)[number]["key"];
const shareGraphOf = (key: string | null) => SHARE_GRAPHS.find((g) => g.key === key);

/** まとめて保存で選べるタブ（設計書449章。この並びで1タブ1枚） */
const SAVE_TABS: { key: TeamsBoxTab; label: string }[] = [
  { key: "traditional", label: "Traditional" },
  { key: "advanced", label: "Advanced" },
  { key: "misc", label: "Misc" },
  { key: "scoring", label: "Scoring" },
  { key: "shooting", label: "Shooting" },
  { key: "forcedTurnovers", label: "Forced TOV" },
  { key: "foreignPlayers", label: "On-Court Foreign" },
  { key: "scoringComposition", label: "Scoring %" },
  { key: "periods", label: "Periods" },
  { key: "timeToShot", label: "Time to Shot" },
  { key: "streaks", label: "Streaks" },
];
const DEFAULT_TEAMS_FILTER: SituationalFilter = { range: { kind: "all" } };

// 「チーム」ページのタブ構成。「全チームスタッツ」は元々の「一覧」（ロゴ＋シーズン成績の表）を
// 統合したもの（各行の先頭にロゴ・試合数・勝敗・勝率を置き、その後ろにトラディショナル/
// アドバンスド/Misc/スコアリングの項目を続ける、チーム詳細ページ「シーズン別成績」と同じ
// 載せ方）。「歴代記録」はdata/league-team-rankings.json（Phase H7）を使った過去在籍全クラブ
// 横断のランキング、「歴代王者」はdata/club-honors.jsonを使ったシーズン軸の年間王者年表、
// 「直近成績」は現行26クラブを対象に直近5/10試合の成績・ORtg/DRtg/NetRtg・現在の連勝/連敗で
// 順位付けする。
// タブはURLのクエリ（view）に持つ（DESIGN.md 163章）。旧/teams/statsへのリンクは既定のタブ（全チームスタッツ）の
// /teams に送る（下記TeamsStatsRedirect参照）
function TeamsListPageInner({ season }: { season: string }) {
  const league = useLeague();
  // ページのタブはURLのクエリ（view）に持つ（DESIGN.md 163章）。切り替えたら前のタブのフィルタのクエリは消す
  const [urlTab, setTabParam] = useUrlState(TEAMS_VIEW_PARAM, "stats");
  // B.ONE で見られないタブが URL にあるときは全チームスタッツにする（タブのボタンには理由を出す）
  const tab: TeamsPageTab = league === "one" && ONE_TEAMS_TAB_REASONS[urlTab] ? "stats" : urlTab;
  const setTab = (next: TeamsPageTab) => {
    if (next === tab) return;
    clearUrlParams();
    setTabParam(next);
  };

  return (
    <div data-design="v2">
      <PageTitleRow subtitle={`${season}シーズン`}>チーム</PageTitleRow>
      <div className="tab-bar">
        <button
          className={`tab-button${tab === "stats" ? " active" : ""}`}
          onClick={() => setTab("stats")}
          type="button"
        >
          全チームスタッツ
        </button>
        <button
          className={`tab-button${tab === "situationRecord" ? " active" : ""}`}
          onClick={() => setTab("situationRecord")}
          type="button"
        >
          シチュエーション別勝敗
        </button>
        <button
          className={`tab-button${tab === "situation" ? " active" : ""}`}
          onClick={() => setTab("situation")}
          type="button"
        >
          シチュエーション別成績
        </button>
        <button
          className={`tab-button${tab === "records" ? " active" : ""}`}
          onClick={() => setTab("records")}
          type="button"
        >
          記録
        </button>
        <button
          className={`tab-button${tab === "champions" ? " active" : ""}`}
          onClick={() => setTab("champions")}
          type="button"
        >
          歴代王者
        </button>
        <button
          className={`tab-button${tab === "recent" ? " active" : ""}`}
          onClick={() => setTab("recent")}
          type="button"
        >
          直近成績
        </button>
      </div>
      {league === "one" && ONE_TEAMS_TAB_REASONS[urlTab] && <p className="standings-tab-note">{ONE_TEAMS_TAB_REASONS[urlTab]}</p>}
      {tab === "stats" ? (
        <AllTeamsStatsTab season={season} league={league} />
      ) : tab === "records" ? (
        <RecordsTab season={season} />
      ) : tab === "champions" ? (
        <ChampionsTab />
      ) : tab === "situation" ? (
        <TeamSituationTab season={season} league={league} />
      ) : tab === "situationRecord" ? (
        <TeamSituationRecordTab season={season} league={league} />
      ) : (
        <RecentFormTab season={season} league={league} />
      )}
    </div>
  );
}

// 旧/teams/statsへの既存リンク・ブックマークが壊れないようにするリダイレクト用ルート。
// ?season=等の既存クエリはそのまま引き継ぎ、Navigateのstateで「全チームスタッツ」タブを
// 初期表示するよう指定する
export function TeamsStatsRedirect() {
  const location = useLocation();
  // 「全チームスタッツ」はページの既定のタブ（URLの view なし）
  return <Navigate to={`/teams${location.search}`} replace />;
}

// 全26チーム分の「チームスタッツ」一覧タブ。元の「一覧」タブを統合し（各行の先頭にロゴ・
// 試合数・勝敗・勝率を置く、チーム詳細ページ「シーズン別成績」と同じ載せ方）、チーム詳細
// ページ「チームスタッツ」タブと同じ項目（トラディショナル/アドバンスド/Misc/スコアリング、
// 平均/合計、レギュラー/プレーオフ/合算、自チーム/opp/+/-）を全チーム横並びの表に展開する。
// ただし詳細ページのタブは試合の生データ（PlayByPlays込み）を使って正確な値を出しているのに
// 対し、26チーム分を毎回その方式で再集計すると通信量が26倍近くに膨らみ実用的でないため、
// こちらはteam-games/{teamId}.json（TeamGameLog、既に集計済みの軽量な試合ログ。相手チームの
// カウント統計も含む）だけで完結する項目に絞っている。BSR（被ブロック）・EFF（貢献度）・
// AND1・UFOUL/DQFOUL・被アシスト内訳・LIVETOV/DEADTOV・ペイント内外分割等、生データが無いと
// 算出できない項目はこの一覧には含めていない（DESIGN.md参照、既知の制約）。自チーム/opp/+/-
// トグルはチーム詳細ページ「チームスタッツ」タブと同じ3値の切り替えUIを再利用しつつ、値は
// この軽量な試合ログ（相手チームのカウント統計は既に持っている）から own-opp/own/oppを
// 計算する形にした（生データベースのbuildTeamMultiGameBoxTotalsを26チーム分呼ぶのは
// 上記と同じ理由で採用しない）
const BOX_TABS = BOXSCORE_TABS;

/** 「全チームスタッツ」タブの各カテゴリ（BOXSCORE_TABS＋専用ビュー）の表示名。タイトルに使う */
const TEAMS_STATS_CATEGORY_LABELS: Record<string, string> = { ...CATEGORY_LABELS, streaks: STREAKS_CATEGORY_LABEL, timeToShot: TTS_CATEGORY_LABEL };

/** 強制ターンオーバーの視点（タイトルの表示）。自チーム＝相手から奪った分、opp＝相手に強制された（自チームが記録した）分、+/-＝奪った分−記録した分 */
const TURNOVER_PERSPECTIVE_LABELS: Record<TeamPerspective, string> = {
  own: "自チーム：相手から奪った（自チームが強制）",
  opp: "opp：自チームが記録（相手に強制された）",
  diff: "+/-：奪った−記録（相手に強制された）",
};

const teamColumn: Column<AllTeamsRow> = {
  key: "team",
  label: "チーム",
  align: "left",
  sortValue: (r) => teamNameSortValue(r.team.teamId, r.team.teamName),
  render: (r) => (
    <span className="team-name-cell">
      {r.team.teamId !== LEAGUE_TEAM_ID ? <TeamLogo teamId={r.team.teamId} size={20} /> : <LeagueLogo size={20} invertOnDark />}
      <ResponsiveTeamName teamId={r.team.teamId} name={r.team.teamName} />
      <SaveTeamChip teamId={r.team.teamId} name={r.team.teamName} />
    </span>
  ),
};

// リーグ平均の行（DESIGN.md 149章）は試合数・勝敗・勝率を出さない
const gamesColumn: Column<AllTeamsRow> = {
  key: "g",
  label: "G",
  sortValue: (r) => r.gamesPlayed,
  format: (r) => (r.team.teamId === LEAGUE_TEAM_ID ? "-" : String(r.gamesPlayed)),
};

const recordColumn: Column<AllTeamsRow> = {
  key: "record",
  label: "勝敗",
  sortValue: (r) => r.wins - r.losses,
  format: (r) => (r.team.teamId === LEAGUE_TEAM_ID ? "-" : formatRecord(r.wins, r.losses)),
};

const winPctColumn: Column<AllTeamsRow> = {
  key: "winPct",
  label: "勝率",
  sortValue: (r) => safeDiv(r.wins, r.wins + r.losses),
  format: (r) => (r.team.teamId === LEAGUE_TEAM_ID ? "-" : formatWinPct(safeDiv(r.wins, r.wins + r.losses))),
};

// 各行の先頭にロゴ・試合数・勝敗・勝率を置く（チーム詳細ページ「シーズン別成績」と同じ載せ方）
const LEADING_COLUMNS: Column<AllTeamsRow>[] = [teamColumn, gamesColumn, recordColumn, winPctColumn];

/** Time to Shot の表の行（DESIGN.md 290章）。values が null のときは「-」（対象外のシーズン） */
interface TtsTeamRow {
  team: AllTeamsRow["team"];
  gamesPlayed: number;
  values: TtsRowValues | null;
  own: TtsTotals | null;
}

const TTS_TEAM_LEADING: TtsLeadingColumn<TtsTeamRow>[] = [
  {
    key: "team",
    label: "チーム",
    align: "left",
    sortValue: (r) => teamNameSortValue(r.team.teamId, r.team.teamName),
    render: (r) => (
      <span className="team-name-cell">
        {r.team.teamId !== LEAGUE_TEAM_ID ? <TeamLogo teamId={r.team.teamId} size={20} /> : <LeagueLogo size={20} invertOnDark />}
        <ResponsiveTeamName teamId={r.team.teamId} name={r.team.teamName} />
        <SaveTeamChip teamId={r.team.teamId} name={r.team.teamName} />
      </span>
    ),
  },
  {
    key: "g",
    label: "G",
    sortValue: (r) => r.gamesPlayed,
    render: (r) => (r.team.teamId === LEAGUE_TEAM_ID ? "-" : r.values ? String(r.gamesPlayed) : "-"),
  },
];

/** 「Periods」の行。全チームスタッツの行（AllTeamsRow）に、選んだ条件の試合の区間別の得点・失点の合計を足したもの（DESIGN.md 226章） */
interface PeriodTeamRow extends AllTeamsRow {
  scoring: PeriodScoringRow;
}

// 「シューティング（シュートタイプ別）」一覧用の行。TeamSummary.shotTypesをそのまま使う。
// 各シュートタイプを2P/3P別・成功数/試投数/成功率の6列に分けて表示する
// （個人詳細ページ・チーム詳細ページの内訳表示、ボックススコアのFG/2P/3P/FT分離と同じパターン）
interface ShootingRow {
  team: TeamSummary;
}

interface TurnoverRow {
  team: TeamSummary;
  data: TeamForcedTurnovers;
}

/** 強制ターンオーバーの視点ごとの値。自チーム＝奪った分、opp＝記録した分、+/-＝奪った分−記録した分（どちらかが無いときは出さない） */
function turnoverDataFor(
  forced: TeamForcedTurnovers | undefined,
  committed: TeamForcedTurnovers | undefined,
  perspective: TeamPerspective,
): TeamForcedTurnovers | undefined {
  if (perspective === "own") return forced;
  if (perspective === "opp") return committed;
  if (!forced || !committed) return undefined;
  return {
    gamesWithData: forced.gamesWithData,
    offensiveFoul: forced.offensiveFoul - committed.offensiveFoul,
    violation24sec: forced.violation24sec - committed.violation24sec,
    backcourtViolation: forced.backcourtViolation - committed.backcourtViolation,
    violation5sec: forced.violation5sec - committed.violation5sec,
    violation8sec: forced.violation8sec - committed.violation8sec,
    otherDead: forced.otherDead - committed.otherDead,
    live: forced.live - committed.live,
  };
}

function turnoverTotal(data: TeamForcedTurnovers): number {
  return (
    data.offensiveFoul +
    data.violation24sec +
    data.backcourtViolation +
    data.violation5sec +
    data.violation8sec +
    data.otherDead +
    data.live
  );
}

// On-Court Foreign の「対戦相手の強さ」（相手の最新勝率が6割以上の試合だけ）。チーム詳細のシチュエーション別成績「対戦相手の強さ」と同じ出し方
// 対戦相手の強さ。ge60＝最新勝率（前からの値）、ge60at＝試合時点の勝率（設計書450章で追加）
const OC_OPPONENT_PARAM = enumParam<"all" | "ge60" | "ge60at">("ocopp", ["all", "ge60", "ge60at"], "all");
const OC_OPPONENT_LABELS = { ge60: opponentStrengthLabel("atLeast60", "latest"), ge60at: opponentStrengthLabel("atLeast60", "atGame") } as const;

/** On-Court Foreign の表の行（絞り込んだ試合・区間の、人数別の在コート時間の合計。DESIGN.md 256章の段階3） */
interface ForeignCourtRow {
  team: TeamSummary;
  games: number;
  share: ForeignShare;
}

/** On-Court Foreign の表の列: チーム・G・OC0〜OC◯（時間。平均／合計）・OC0%〜OC◯%（割合）・平均人数。人数は規定の上限まで（上限を超える時間がある人数は残す） */
function foreignCourtColumns(mode: "perGame" | "total", counts: readonly number[]): Column<ForeignCourtRow>[] {
  return [
    {
      key: "team",
      label: "チーム",
      align: "left",
      sortValue: (r) => teamNameSortValue(r.team.teamId, r.team.teamName),
      render: (r) => (
        <span className="team-name-cell">
          {r.team.teamId !== LEAGUE_TEAM_ID ? <TeamLogo teamId={r.team.teamId} size={20} /> : <LeagueLogo size={20} invertOnDark />}
          <ResponsiveTeamName teamId={r.team.teamId} name={r.team.teamName} />
          <SaveTeamChip teamId={r.team.teamId} name={r.team.teamName} />
        </span>
      ),
    },
    { key: "g", label: "G", sortValue: (r) => r.games, format: (r) => (r.team.teamId === LEAGUE_TEAM_ID ? "-" : String(r.games)) },
    ...counts.map(
      (n): Column<ForeignCourtRow> => ({
        key: `oc${n}`,
        label: `OC${n}`,
        scalesWithGames: true,
        sortValue: (r) => (mode === "total" ? r.share.seconds[n]! : r.share.secondsPerGame[n]!),
        format: (r) => formatMinutesFromSeconds(mode === "total" ? r.share.seconds[n]! : r.share.secondsPerGame[n]!),
      }),
    ),
    ...counts.map(
      (n): Column<ForeignCourtRow> => ({
        key: `oc${n}Pct`,
        label: `OC${n}%`,
        sortValue: (r) => r.share.pct[n]!,
        format: (r) => formatDecimal(r.share.pct[n]!),
      }),
    ),
    { key: "avgCount", label: "平均人数", sortValue: (r) => r.share.average, format: (r) => r.share.average.toFixed(2) },
  ];
}

/** チームの合計を足し合わせる（リーグ平均の材料。全チームの試合ログを足した値と同じ） */
function sumTotalsOf(list: readonly TeamTotals[]): TeamTotals {
  const sum: TeamTotals = { ...EMPTY_TOTALS };
  for (const t of list) {
    for (const k of Object.keys(sum) as (keyof TeamTotals)[]) if (k !== "flow") (sum[k] as number) += t[k] as number;
    sum.flow = addGameFlow(sum.flow, t.flow);
  }
  return sum;
}

/** 区間の値（索引）を使えるか。試合全体は試合ログ、区間は索引の人数別の列が要る */
function foreignCourtReady(period: ForeignPeriodValue, source: TeamPeriodSource | null, logsSupported: boolean): boolean {
  return period === "all" ? logsSupported : hasForeignColumns(source);
}

function AllTeamsStatsTab({ season, league }: { season: string; league: League }) {
  const { data: seasonTeams, loading: teamsLoading, error: teamsError } = useJsonData(() => fetchTeams(season, league), [season, league]);
  // スポーツナビの記録は B.PREMIER だけ
  const { supported: premierYahooPbpSupported } = useYahooPbpCoverage(season);
  const yahooPbpSupported = league === "premier" && premierYahooPbpSupported;
  // ペイント内外の内訳は、プレーバイプレーの公式の区分で数えるため全シーズンで出る（2026-09-26。DESIGN.md 155章）
  const paintSupported = true;

  const { gameLogsByTeam, loading: gameLogsLoading } = useAllTeamGameLogs(season, seasonTeams, league);
  // リーグ平均（data/{season}/league-average.json。シュートタイプ・強制TOV・棒グラフで使う。DESIGN.md 149章）
  const { data: leagueAverage } = useJsonData(() => fetchLeagueAverage(season, league).catch(() => null), [season, league]);
  // 結果だけの試合（ボックススコアが公式に無い試合・不戦勝）。この表は試合ログ（スタッツのある試合）から数えるので、順位表と勝敗が1試合違うことがある
  const { data: scheduleForNote } = useJsonData(() => fetchSchedule(season, league).catch(() => null), [season, league]);
  const { summaries, divisionHistory, opponentRecords } = useLeagueSituationalContext(season, true, league);
  // 対象期間で選べるバイウィークの区間（ランキングのシーズン成績と同じ区切り・呼び名）
  const biweekPeriods = useMemo(() => leagueBiweekPeriods(summaries, scheduleForNote), [summaries, scheduleForNote]);

  // タブ・フィルタはURLのクエリに持つ（DESIGN.md 163章）。変えても履歴は増やさず、別のページから戻るとURLから元に戻る
  const [boxTab, setBoxTab] = useUrlState(TEAMS_BOX_TAB_PARAM, "traditional");
  const [displayMode, setDisplayMode] = useUrlState(DISPLAY_MODE_PARAM, "perGame");
  const [gameType, setGameType] = useUrlState(GAME_TYPE_PARAM, "regular");
  const [filter, setFilter] = useUrlState(situationalParam, DEFAULT_TEAMS_FILTER);
  // 後半戦を選んでいるときは、後半戦に届いていないチームを表に出さない（561章）
  const secondHalfIds = filter.range.kind === "half" && filter.range.half === 2 ? opponentRecords?.halves?.secondHalfTeamIds : undefined;
  const teams = useMemo(() => (secondHalfIds ? (seasonTeams?.filter((t) => secondHalfIds.has(t.teamId)) ?? seasonTeams) : seasonTeams), [seasonTeams, secondHalfIds]);
  const [teamPerspective, setTeamPerspective] = useUrlState(PERSPECTIVE_PARAM, "own");
  // 旧い強制ターンオーバーの切り替え（tov=committed）で開いたURLは、視点の opp に読み替える
  const [turnoverPerspective, setTurnoverPerspective] = useUrlState(TURNOVER_PERSPECTIVE_PARAM, "forced");
  useEffect(() => {
    if (turnoverPerspective !== "committed") return;
    setTurnoverPerspective("forced");
    setTeamPerspective("opp");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turnoverPerspective]);
  // 区間（試合全体・1Q〜4Q・前半・後半・延長。DESIGN.md 256章の段階2）。Traditional〜Scoring の4つのタブだけで効く。区間の値はチームのピリオド別の索引から出す
  const [urlPeriod, setPeriod] = useUrlState(TEAM_SEASON_PERIOD_PARAM, "all");
  // Q別・前後半は B.ONE でも選べる（B.ONE の区間の索引から出す）
  const period = urlPeriod;
  const periodOption = seasonPeriodOption(period);
  // On-Court Foreign・Scoring % も区間を選べる（256章の段階3。On-Court Foreign は人数別の在コート時間、Scoring % は得点・試投の構成）
  const periodTab =
    boxTab === "traditional" ||
    boxTab === "advanced" ||
    boxTab === "misc" ||
    boxTab === "scoring" ||
    boxTab === "foreignPlayers" ||
    boxTab === "scoringComposition" ||
    boxTab === "timeToShot";
  const periodActive = periodTab && period !== "all";
  // Q別・前後半は見出しの頭に出す（設計書549章。試合全体・クラッチタイムは今のまま）
  const periodHead = periodTab ? periodTitleHead(periodOption) : undefined;
  // 登録区分別（DESIGN.md 288章）。Traditional〜Scoring の4つのタブだけで効く。区間（Q別・前後半・延長）とも一緒に選べる（344章。選手のピリオド別の記録を区分ごとに足す）
  const [urlClassFilter, setClassFilter] = useUrlState(CLASSIFICATION_PARAM, "all");
  const classFilter = urlClassFilter;
  const classTab = boxTab === "traditional" || boxTab === "advanced" || boxTab === "misc" || boxTab === "scoring";
  // 2025-26 以前で外国籍・帰化・アジア特別枠を選んでいるときは、表の代わりに理由を出す（DESIGN.md 298章）
  const classBlocked = classTab && splitClassificationBlocked(classFilter, season);
  const classActive = classTab && classFilter !== "all" && !classBlocked;
  const splitClass: TeamClassSelection = splitClassOfFilter(classFilter) ?? "jp";
  const { state: classState, retry: retryClass } = useClassSplitSource(season, classActive, league);
  const classSource = classActive && classState.status === "ready" ? classState.source : null;
  const { source: periodSource, loading: periodLoading } = useTeamPeriodSource(season, periodActive && !classActive, league);
  // On-Court Foreignの並び順（DESIGN.md 135章）。ブラウザバックで戻ったときも保持する（usePageState、シーズンをまたいで共通）
  const [storedForeignOrder, setForeignOrder] = usePageState<ForeignCourtOrder>("teams:foreignOrder", "foreignDesc");
  // 選択肢の変更（2026-09-25）より前に保持した値（foreignAsc）が残っていても、初期値に戻して扱う
  const foreignOrder: ForeignCourtOrder = storedForeignOrder in FOREIGN_COURT_ORDER_LABELS ? storedForeignOrder : "foreignDesc";
  // Scoring %（得点構成・得点構成（登録区分））の並び順（DESIGN.md 141章）。On-Court Foreign と同じく「並び順」の選択肢で選び、
  // ブラウザバックで戻ったときも保持する。得点構成と失点構成は同じ並び順を使う（失点構成の「得点（失点）が多い順」は失点が多い順）
  const [storedScoringOrder, setScoringOrder] = usePageState<PointsShareOrder>("teams:scoringOrder", "total");
  const scoringOrder: PointsShareOrder = storedScoringOrder in SCORING_ORDER_LABELS ? storedScoringOrder : "total";
  // FG試投構成の並び順（2026-09-27）。FG試投構成と opp FG試投構成は同じ並び順を使う
  const [storedFgaOrder, setFgaOrder] = usePageState<FgaShareOrder>("teams:fgaOrder", "total");
  const fgaOrder: FgaShareOrder = storedFgaOrder in FGA_ORDER_LABELS ? storedFgaOrder : "total";
  // アシストの有無（Scoring %）: シュートの種類と並び順
  const [storedAssistKind, setAssistKind] = usePageState<SelfShotKind>("teams:assistSelfKind", "pts");
  const assistKind: SelfShotKind = storedAssistKind in SELF_SHOT_KIND_LABELS ? storedAssistKind : "pts";
  const [storedAssistOrder, setAssistOrder] = usePageState<AssistSelfOrder>("teams:assistSelfOrder", "total");
  const assistOrder: AssistSelfOrder = storedAssistOrder in ASSIST_SELF_ORDER_LABELS ? storedAssistOrder : "total";
  const [storedClassificationOrder, setClassificationOrder] = usePageState<ClassificationShareOrder>("teams:classificationOrder", "total");
  const classificationOrder: ClassificationShareOrder =
    storedClassificationOrder in CLASSIFICATION_ORDER_LABELS ? storedClassificationOrder : "total";
  // 並べ替えで規定上ありえない人数の区分を飛ばすため、シーズンごとのオンザコートの規定を読む
  const { data: foreignRules } = useJsonData(() => (boxTab === "foreignPlayers" ? fetchSeasonRules() : Promise.resolve(null)), [boxTab]);
  // 対象の試合（すべての試合／on4 が可能だった試合だけ。DESIGN.md 352章）。同時出場の上限が4人の B.PREMIER のシーズンだけ選べる
  // On-Court Foreign の画像保存で、保存の間だけ「棒グラフだけ」「一覧だけ」に切り替える
  const [ocSavePart, setOcSavePart] = useState<"chart" | "table" | ShareGraphKey | null>(null);
  // 表の並び順（保存画像のサブタイトルに出す。どのタブの並びかも持ち、タブを替えたら古い並びは出さない）
  const [sortInfo, setSortInfo] = useState<{ tab: string; text: string }>({ tab: "", text: "" });
  const onTableSort = useCallback(
    (tab: string) => (s: { label: string; dir: "asc" | "desc" }) => setSortInfo((prev) => { const text = sortOrderLabel(s.label, s.dir === "desc"); return prev.tab === tab && prev.text === text ? prev : { tab, text }; }),
    [],
  );
  const [storedForeignGames, setForeignGames] = usePageState<"all" | "on4">("teams:foreignGames", "all");
  const foreignMax = foreignRules ? seasonRuleFor(foreignRules, season, league)?.maxForeignOnCourt : undefined;
  const on4Ok = on4Supported(league, foreignMax);
  // 試合ログに on4 の判定が無い古いデータでは、切り替えは効かない（すべての試合のまま）
  const on4Logs = useMemo(() => !!gameLogsByTeam && [...gameLogsByTeam.values()].some((logs) => logsHaveOn4(logs)), [gameLogsByTeam]);
  const on4Active = boxTab === "foreignPlayers" && on4Ok && on4Logs && storedForeignGames === "on4";
  // 相手の最新勝率が6割以上の試合だけ（teams.json の勝敗。結果だけの試合を含む最新の成績）
  const [ocOpponent, setOcOpponent] = useUrlState(OC_OPPONENT_PARAM, "all");
  const ocOpponentActive = boxTab === "foreignPlayers" && ocOpponent !== "all";
  const ocOpponentRates = useMemo(() => buildOpponentSeasonWinRates(seasonTeams), [seasonTeams]);
  const exportRef = useRef<HTMLDivElement>(null);
  // まとめて保存（設計書449章）: タブを切り替えながら1タブ1枚を保存し、終わったら元のタブに戻す
  const boxTabRef = useRef(boxTab);
  boxTabRef.current = boxTab;
  const renderedSaveTab = useRef<{ tab: TeamsBoxTab; part: "chart" | "table" | ShareGraphKey | null }>({ tab: boxTab, part: ocSavePart });
  useEffect(() => {
    renderedSaveTab.current = { tab: boxTab, part: ocSavePart };
  });
  const originalSaveTab = useRef<TeamsBoxTab | null>(null);
  const saveFilenameRef = useRef("");
  /** 保存の途中か（Scoring % のグラフは画面の枠の幅を測って描くので、保存の間だけ枠を画像と同じ幅にして、スマホ幅からでも PC 幅と同じ画像にする。全選手スタッツと同じ） */
  const [saving, setSaving] = useState(false);
  const restoreSaveTab = useCallback(() => {
    if (originalSaveTab.current) setBoxTab(originalSaveTab.current);
    originalSaveTab.current = null;
    setOcSavePart(null);
    setSaving(false);
  }, [setBoxTab]);

  // Misc の DEADTOV と、区間の LIVETOV は、試合ログ・索引に無いので小さなファイルから足す（Misc のタブを開いたときだけ読む。登録区分では出せない）
  const { source: ballSource, loading: ballsLoading, failed: ballsFailed } = useTovBalls(season, boxTab === "misc" && !classActive, league);

  // 選んだ条件（シチュエーション別のフィルタ・試合区分）に当てはまる、チームごとの試合ログ。表の集計と Periods の区間別の得点が同じ試合を使う
  const scopedLogsByTeam = useMemo(() => {
    const map = new Map<string, TeamGameLog[]>();
    if (!teams || !gameLogsByTeam) return map;
    for (const team of teams) {
      const logs = gameLogsByTeam.get(team.teamId) ?? [];
      const situational = filterGameLogs(logs, { ...filter, includePlayoffs: true }, opponentRecords, divisionHistory, season, () => team.teamId, league);
      map.set(team.teamId, filterByGameType(situational, gameType));
    }
    return map;
  }, [teams, gameLogsByTeam, filter, gameType, opponentRecords, divisionHistory, season, league]);
  // 区分が付かない行（マスタに無い選手）があるか。あれば、どちらの区分にも入らない分があると注記する
  const classUnclassified = useMemo(() => {
    if (!classSource) return false;
    for (const logs of scopedLogsByTeam.values()) if (hasUnclassifiedRows(classSource, logs)) return true;
    return false;
  }, [classSource, scopedLogsByTeam]);
  const rows: AllTeamsRow[] = useMemo(() => {
    if (!teams || !gameLogsByTeam) return [];
    if (periodActive && !classActive && !periodSource) return [];
    if (classActive && !classSource) return [];
    if (classActive && periodActive && classSource && !classPeriodAvailable(classSource)) return [];
    return teams.map((team) => {
      const scoped = scopedLogsByTeam.get(team.teamId) ?? [];
      // 登録区分を選んでいるときは、その区分の選手の合計（opp は相手の同じ区分の選手）。勝敗は試合の勝敗
      if (classActive && classSource) {
        const { games, totals } = sumClassTotals(classSource, scoped, splitClass, periodActive ? (period as TeamPeriodValue) : "all");
        const wins = games.filter((g) => g.win).length;
        return { team, gamesPlayed: games.length, wins, losses: games.length - wins, totals: teamPerspective === "opp" ? withOppMinutes(totals) : totals };
      }
      // 区間を選んでいるときは、その区間の値がある試合（1Q〜後半は前後半5分の特別な試合を除く全試合、延長は延長のあった試合）の合計。勝敗は試合の勝敗のまま
      if (periodActive && periodSource && !classActive) {
        const { games, totals } = sumTeamPeriodTotals(periodSource, scoped, period as TeamPeriodValue);
        const wins = games.filter((g) => g.win).length;
        return { team, gamesPlayed: games.length, wins, losses: games.length - wins, totals: withTovBalls(totals, ballSource, games, period) };
      }
      const wins = scoped.filter((g) => g.win).length;
      return { team, gamesPlayed: scoped.length, wins, losses: scoped.length - wins, totals: withTovBalls(sumTeamGameLogs(scoped), ballSource, scoped, "all") };
    });
  }, [teams, gameLogsByTeam, scopedLogsByTeam, periodActive, periodSource, period, classActive, classSource, splitClass, teamPerspective, ballSource]);

  // リーグ平均の行（DESIGN.md 149章）。選択中の条件で絞った全チームの合計から出す（割合は合計÷合計、1試合平均は合計÷延べ試合数）。
  // カウント系はチーム数で割り、「合計」表示では平均的な1チームの合計にする。自チームの視点のときだけ出す（opp・+/-では出さない）
  const leagueRow: AllTeamsRow | null = useMemo(() => leagueRowOf(rows), [rows]);

  // Periods（DESIGN.md 226章）: 区間別の得点・失点の合計。リーグ平均の行は、全チームの合計をチーム数で割る（平均は区間の値のある試合数で割るので、試合数も同じ割合で割る）
  const periodRows: PeriodTeamRow[] = useMemo(
    () => (boxTab === "periods" ? rows.map((r) => ({ ...r, scoring: aggregatePeriodScoring(scopedLogsByTeam.get(r.team.teamId) ?? []) })) : []),
    [boxTab, rows, scopedLogsByTeam],
  );
  const periodLeagueRow: PeriodTeamRow | null = useMemo(() => {
    const played = periodRows.filter((r) => r.gamesPlayed > 0);
    if (!leagueRow || played.length === 0) return null;
    const n = played.length;
    const cells = (key: string) => {
      const sum = { games: 0, own: 0, opp: 0 };
      for (const r of played) {
        const c = key === "full" ? r.scoring.full : r.scoring.periods[key as keyof PeriodScoringRow["periods"]];
        sum.games += c.games;
        sum.own += c.own;
        sum.opp += c.opp;
      }
      return { games: sum.games / n, own: sum.own / n, opp: sum.opp / n };
    };
    const scoring: PeriodScoringRow = {
      games: leagueRow.gamesPlayed,
      full: cells("full"),
      periods: { q1: cells("q1"), q2: cells("q2"), q3: cells("q3"), q4: cells("q4"), h1: cells("h1"), h2: cells("h2"), ot: cells("ot") },
      withoutPeriods: 0,
    };
    return { ...leagueRow, scoring };
  }, [periodRows, leagueRow]);
  const periodColumns = useMemo(
    () => [...LEADING_COLUMNS, ...buildPeriodColumns<PeriodTeamRow>(displayMode === "total" ? "total" : "perGame", teamPerspective)] as Column<PeriodTeamRow>[],
    [displayMode, teamPerspective],
  );
  const periodsWithoutValue = periodRows.reduce((sum, r) => sum + r.scoring.withoutPeriods, 0) / 2; // 2チーム分で1試合

  // Time to Shot（DESIGN.md 290章）: 選んだ試合区分・試合の条件・区間の試合の、攻撃の始まりから最初のFGの試投までの秒数。視点は自チーム／opp（同じ試合の相手のシュート）／+/-
  const ttsTab = boxTab === "timeToShot";
  const ttsSupported = ttsSeasonSupported(season);
  const [ttsView, setTtsView] = useTtsView();
  const { source: ttsSource, loading: ttsLoading, retry: retryTts } = useTtsSource(season, ttsTab && ttsSupported, league);
  const ttsRows: TtsTeamRow[] = useMemo(() => {
    if (!ttsTab || !teams) return [];
    return teams.map((team) => {
      if (!ttsSource) return { team, gamesPlayed: 0, values: null, own: null };
      const scoped = scopedLogsByTeam.get(team.teamId) ?? [];
      const own = sumTtsTotals(ttsSource, scoped, period as TtsPeriodValue | "all", "own");
      const opp = sumTtsTotals(ttsSource, scoped, period as TtsPeriodValue | "all", "opp");
      return { team, gamesPlayed: own.games, values: ttsRowValues(own, opp, teamPerspective), own };
    });
  }, [ttsTab, teams, ttsSource, scopedLogsByTeam, period, teamPerspective]);
  // リーグ平均の行: 全チームの自チームのシュートの合計から出す（秒数の合計÷本数。自チームの視点のときだけ出す）
  const ttsLeagueRow: TtsTeamRow | null = useMemo(() => {
    const played = ttsRows.filter((r) => r.own && r.gamesPlayed > 0);
    if (played.length === 0) return null;
    const sum: TtsTotals = emptyTtsTotals();
    for (const r of played) addTtsTotals(sum, r.own!);
    return { team: { teamId: LEAGUE_TEAM_ID, teamName: LEAGUE_TEAM_NAME }, gamesPlayed: sum.games / played.length, values: ttsRowValues(sum, emptyTtsTotals(), "own"), own: null };
  }, [ttsRows]);

  // スタッツの条件（DESIGN.md 162章）。ブラウザバックで戻っても保持する。表のタブ（4カテゴリ・Shooting・Forced TOV）の行を絞り込む。
  // Shooting・Forced TOV のタブでは上の絞り込みが効かないため、絞り込みの無いレギュラーシーズン全体の値で判定する
  const [statConditions, setStatConditions] = useUrlState(statConditionsParam, DEFAULT_STAT_CONDITIONS);
  // ファウルの列は、2026-27以降だけの表ではTF1・TF2・FLAG・DISR、それ以外ではUFOUL・TF（DESIGN.md 16-8章）
  const foulSplit = foulColumnsSplit([season]);
  useFoulConditionCleanup(season, statConditions, setStatConditions);
  // シーズンで意味が変わるフィルタ（地区・月・期間指定・ポストシーズン）は、そのシーズンに無ければ外す（DESIGN.md 164・165章）
  useSeasonFilterCleanup({ season, filter, setFilter, gameType, setGameType, league });
  useDropUnavailableHalf(filter, setFilter, opponentRecords?.halves, gameType === "playoff");
  const mainTab = boxTab === "traditional" || boxTab === "advanced" || boxTab === "misc" || boxTab === "scoring";
  const conditionTab = mainTab || boxTab === "shooting" || boxTab === "forcedTurnovers";
  const seasonRows: AllTeamsRow[] = useMemo(() => {
    if (!teams || !gameLogsByTeam) return [];
    return teams.map((team) => {
      const logs = filterByGameType(gameLogsByTeam.get(team.teamId) ?? [], "regular");
      const wins = logs.filter((g) => g.win).length;
      return { team, gamesPlayed: logs.length, wins, losses: logs.length - wins, totals: sumTeamGameLogs(logs) };
    });
  }, [teams, gameLogsByTeam]);
  const conditionRows = mainTab ? rows : seasonRows;
  // 登録区分別では出せない列（と、+/- の視点の全列）は「-」にする。条件の選択肢の値も同じ列から作るので同じ列を通す
  const maskCols = useCallback(
    (cols: Column<AllTeamsRow>[]) => (classActive ? maskClassSplitColumns(cols, teamPerspective === "diff") : cols),
    [classActive, teamPerspective],
  );
  const teamById = useMemo(() => new Map((teams ?? []).map((t) => [t.teamId, t])), [teams]);
  const conditionItems = useMemo(
    () =>
      buildStatConditionItems(
        buildTeamConditionDefs({
          mode: displayMode,
          columnsFor: (tab, mode, p) =>
            maskCols(
              tab === "traditional"
                ? buildTraditionalColumns(mode, p)
                : tab === "advanced"
                  ? buildAdvancedColumns(mode, p)
                  : tab === "misc"
                    ? withoutCoverageColumn(buildMiscColumns(mode, p, true, foulSplit))
                    : withoutSelfPctColumns(buildScoringColumns(mode, p, paintSupported)),
            ),
          sampleRows: conditionRows,
          shotTypesOf: (r) => teamById.get(r.team.teamId)?.shotTypes,
          shotGamesOf: (r) => teamById.get(r.team.teamId)?.shotTypeGames ?? teamById.get(r.team.teamId)?.gamesPlayed ?? 0,
          shotTypeKeys: SHOT_TYPE_DISPLAY_ORDER,
        }),
        conditionRows,
        displayMode,
      ),
    [displayMode, paintSupported, foulSplit, conditionRows, teamById, maskCols],
  );
  const conditionActive = conditionTab && hasActiveStatConditions(statConditions, conditionItems);
  const passingTeamIds = useMemo(
    () =>
      conditionActive ? new Set(filterByStatConditions(conditionRows, statConditions, conditionItems).map((r) => r.team.teamId)) : null,
    [conditionActive, conditionRows, statConditions, conditionItems],
  );
  const passes = (teamId: string) => !passingTeamIds || passingTeamIds.has(teamId);

  const columns = useMemo(() => {
    switch (boxTab) {
      case "traditional":
        return [...LEADING_COLUMNS, ...maskCols(buildTraditionalColumns(displayMode, teamPerspective))];
      case "advanced":
        return [...LEADING_COLUMNS, ...maskCols(buildAdvancedColumns(displayMode, teamPerspective))];
      case "misc":
        return [...LEADING_COLUMNS, ...maskCols(withLiveDeadTovColumns(withoutCoverageColumn(buildMiscColumns(displayMode, teamPerspective, true, foulSplit)), displayMode, teamPerspective))];
      case "scoring":
        return [...LEADING_COLUMNS, ...maskCols(withoutSelfPctColumns(buildScoringColumns(displayMode, teamPerspective, paintSupported)))];
      case "shooting":
      case "forcedTurnovers":
      case "foreignPlayers":
      case "scoringComposition":
      case "periods":
      case "timeToShot":
      case "streaks":
        return [];
    }
  }, [boxTab, displayMode, teamPerspective, paintSupported, foulSplit, maskCols]);

  // 「Streaks」（DESIGN.md 261章）: レギュラーシーズンの連勝・連敗。結果だけの試合（不戦勝など）も数える（順位表・クラブレコードと同じ部品）。
  // 続いている連続は、そのシーズンがまだ終わっていないとき（今のシーズンで、7・8月のオフでなく、レギュラーシーズンの全試合が終わっていない）に「継続中」
  const streaksCompleted = useCompletedRegularSeasons([season], boxTab === "streaks", league);
  const streaksRunning = !isOffseasonMonth() && !isPastSeason(season) && !streaksCompleted?.has(season);
  const streakLogsByTeam = useMemo(
    () => (boxTab === "streaks" ? withResultOnlyLogs(gameLogsByTeam, scheduleForNote?.resultOnlyGames) : null),
    [boxTab, gameLogsByTeam, scheduleForNote],
  );
  const streakRows: StreakTeamRow[] = useMemo(() => {
    if (boxTab !== "streaks" || !seasonTeams || !streakLogsByTeam) return [];
    return seasonTeams.map((team) =>
      buildStreakTeamRow(team, season, filterByGameType(streakLogsByTeam.get(team.teamId) ?? [], "regular"), streaksRunning),
    );
  }, [boxTab, seasonTeams, streakLogsByTeam, season, streaksRunning]);
  const streakColumns: Column<StreakTeamRow>[] = useMemo(() => {
    const venueCell = (v: { maxWin: number; maxLoss: number } | null, key: "maxWin" | "maxLoss") => (v ? String(v[key]) : "-");
    const periodColumn = (key: "maxWin" | "maxLoss", label: string): Column<StreakTeamRow> => {
      const kind = key === "maxWin" ? "win" : "loss";
      return {
        key: `${key}Period`,
        label,
        align: "left",
        // 終わった日付の新しい順（継続中が一番上）
        sortValue: (r) => (r.all[key]?.runs[0] ? (r.all[key]!.runs[0]!.ongoing ? "9999-99-99" : r.all[key]!.runs[0]!.last.date) : ""),
        render: (r) => {
          const max = r.all[key];
          if (!max || max.length === 0) return "-";
          return (
            <span className="streak-table-period">
              <StreakPeriod run={max.runs[0]!} kind={kind} />
              <OtherRuns runs={max.runs.slice(1)} kind={kind} />
            </span>
          );
        },
      };
    };
    return [
      teamColumn as unknown as Column<StreakTeamRow>,
      { key: "g", label: "G", sortValue: (r) => r.games, format: (r) => String(r.games) },
      { key: "record", label: "勝敗", sortValue: (r) => r.wins - r.losses, format: (r) => formatRecord(r.wins, r.losses) },
      { key: "current", label: "連勝/連敗", sortValue: (r) => signedStreak(r.all.current), format: (r) => formatTeamStreak(r.all.current) },
      { key: "maxWin", label: "最多連勝", sortValue: (r) => r.all.maxWin?.length ?? 0, format: (r) => String(r.all.maxWin?.length ?? 0) },
      periodColumn("maxWin", "連勝の期間"),
      { key: "maxLoss", label: "最多連敗", sortValue: (r) => r.all.maxLoss?.length ?? 0, format: (r) => String(r.all.maxLoss?.length ?? 0) },
      periodColumn("maxLoss", "連敗の期間"),
      { key: "homeMaxWin", label: "ホーム最多連勝", sortValue: (r) => r.home?.maxWin ?? -1, format: (r) => venueCell(r.home, "maxWin") },
      { key: "homeMaxLoss", label: "ホーム最多連敗", sortValue: (r) => r.home?.maxLoss ?? -1, format: (r) => venueCell(r.home, "maxLoss") },
      { key: "awayMaxWin", label: "アウェー最多連勝", sortValue: (r) => r.away?.maxWin ?? -1, format: (r) => venueCell(r.away, "maxWin") },
      { key: "awayMaxLoss", label: "アウェー最多連敗", sortValue: (r) => r.away?.maxLoss ?? -1, format: (r) => venueCell(r.away, "maxLoss") },
    ];
  }, []);

  const shootingRows: ShootingRow[] = (seasonTeams ?? []).filter((t) => t.shotTypes && passes(t.teamId)).map((team) => ({ team }));
  const shotTypeKeys = sortShotTypeKeys([
    ...new Set(shootingRows.flatMap((r) => [...Object.keys(r.team.shotTypes ?? {}), ...Object.keys(r.team.opponentShotTypes ?? {})])),
  ]);
  // 平均の分母は、スポーツナビの記録がある試合の数（記録の無い試合を入れない。古いデータは出場試合数。DESIGN.md 304章）
  const shotGamesOf = (r: ShootingRow) => r.team.shotTypeGames ?? r.team.gamesPlayed;
  const shotMode = displayMode === "total" ? "total" : "perGame";
  const shootingColumns: Column<ShootingRow>[] = [
    {
      key: "team",
      label: "チーム",
      align: "left",
      sortValue: (r) => teamNameSortValue(r.team.teamId, r.team.teamName),
      render: (r) => (
        <span className="team-name-cell">
          {r.team.teamId !== LEAGUE_TEAM_ID ? <TeamLogo teamId={r.team.teamId} size={20} /> : <LeagueLogo size={20} invertOnDark />}
          <ResponsiveTeamName teamId={r.team.teamId} name={r.team.teamName} />
          <SaveTeamChip teamId={r.team.teamId} name={r.team.teamName} />
        </span>
      ),
    },
    // 視点（自チーム／opp／+/-）は Forced TOV と同じ切り替え。opp は相手のショット、+/- は自チーム − 相手（成功率はパーセントポイントの差）
    ...(teamPerspective === "diff"
      ? shotTypeDiffColumns<ShootingRow>(shotTypeKeys, (r) => r.team.shotTypes, (r) => r.team.opponentShotTypes, shotMode, shotGamesOf)
      : shotTypeEntityColumns<ShootingRow>(
          shotTypeKeys,
          (r) => (teamPerspective === "opp" ? r.team.opponentShotTypes : r.team.shotTypes),
          shotMode,
          shotGamesOf,
        )),
  ];

  // Forced TOV は、選んだ条件（試合区分・試合の条件）に当てはまる試合ログの合計から出す（DESIGN.md 339章。区間・登録区分は選べない）。
  // 試合ログに試合ごとの値が無い古いデータのときだけ、teams.json のシーズン合計のまま出す
  const scopedTov = useMemo(
    () => (boxTab === "forcedTurnovers" && teams && gameLogsByTeam ? scopedTurnovers(scopedLogsByTeam) : null),
    [boxTab, teams, gameLogsByTeam, scopedLogsByTeam],
  );
  const turnoverRows: TurnoverRow[] = ((scopedTov ? teams : seasonTeams) ?? []).flatMap((team) => {
    if (scopedTov) {
      const r = scopedTov.teams.get(team.teamId);
      const data = r && turnoverDataFor(r.forced, r.committed, teamPerspective);
      return r && data && passes(team.teamId) ? [{ team: { ...team, gamesPlayed: r.games }, data }] : [];
    }
    const data = turnoverDataFor(team.forcedTurnovers, team.turnoversCommitted, teamPerspective);
    return data && passes(team.teamId) ? [{ team, data }] : [];
  });
  // Scoring %（得点構成・FG試投構成・得点構成（登録区分））は、選んだ条件（試合区分・試合の条件）に当てはまる試合ログの合計から出す（DESIGN.md 256章。
  // 以前は teams.json のレギュラーシーズン合計だけで、絞り込みと連動しなかった）。リーグ平均は全チームの合計を延べ試合数で割る。条件に当てはまる試合が無いチームは出さない
  // 区間（1Q〜4Q・前半・後半・延長）を選んだときは、チームのピリオド別の索引の合計（全チームの表の区間別と同じ。特別な試合は除き、延長は延長のあった試合だけ）
  const shareTotals = useMemo(() => {
    if (!teams || !gameLogsByTeam) return null;
    if (boxTab === "scoringComposition" && periodActive && !periodSource) return null;
    const perTeam = teams
      .map((team) => {
        const logs = scopedLogsByTeam.get(team.teamId) ?? [];
        if (periodActive && periodSource) {
          const { games, totals } = sumTeamPeriodTotals(periodSource, logs, period as TeamPeriodValue);
          return { team, games: games.length, totals };
        }
        return { team, games: logs.length, totals: sumTeamGameLogs(logs) };
      })
      .filter((r) => r.games > 0);
    const leagueTotal =
      perTeam.length > 0
        ? { games: perTeam.reduce((a, r) => a + r.games, 0), totals: sumTotalsOf(perTeam.map((r) => r.totals)) }
        : null;
    return { perTeam, league: leagueTotal };
  }, [teams, gameLogsByTeam, scopedLogsByTeam, boxTab, periodActive, periodSource, period]);
  const scoringTeams = useMemo<TeamSummary[]>(() => {
    if (!shareTotals) return [];
    const list = shareTotals.perTeam.map((r) => r.team);
    return shareTotals.league && leagueAverage ? [...list, { ...leagueAverage.team, teamId: LEAGUE_TEAM_ID, teamName: LEAGUE_TEAM_NAME }] : list;
  }, [shareTotals, leagueAverage]);
  const scoringShareOf = useMemo(() => {
    const byTeam = new Map((shareTotals?.perTeam ?? []).map((r) => [r.team.teamId, r]));
    if (shareTotals?.league) byTeam.set(LEAGUE_TEAM_ID, { team: { teamId: LEAGUE_TEAM_ID } as TeamSummary, ...shareTotals.league });
    return {
      scoring: (t: TeamSummary, mode: "own" | "opponent") => {
        const r = byTeam.get(t.teamId);
        return teamScoringShareFromTotals(r?.totals ?? EMPTY_TOTALS, r?.games ?? 0, mode);
      },
      classification: (t: TeamSummary, mode: "own" | "opponent") => {
        const r = byTeam.get(t.teamId);
        return teamClassificationShareFromTotals(r?.totals ?? EMPTY_TOTALS, r?.games ?? 0, mode);
      },
    };
  }, [shareTotals]);
  // FG試投構成（Scoring %）。teams.json にペイント内外の試投数が無いため、もとから試合ログの合計から出している（ペイント内外はプレーバイプレーの公式の区分）
  const fgaTeams = useMemo(() => {
    if (!shareTotals) return null;
    const perTeam = shareTotals.perTeam;
    const build = (mode: "own" | "opponent"): FgaChartTeam[] => {
      const pick = (games: number, t: ReturnType<typeof sumTeamGameLogs>) =>
        mode === "own"
          ? { games, tpa: t.tpa, mid2a: t.mid2a, paint2a: t.paint2a }
          : { games, tpa: t.oppTpa, mid2a: t.oppMid2a, paint2a: t.oppPaint2a };
      const list = perTeam.map((r) => ({ teamId: r.team.teamId, teamName: r.team.teamName, share: fgaShare(pick(r.games, r.totals)) }));
      const leagueTotal = perTeam.reduce(
        (acc, r) => {
          const v = pick(r.games, r.totals);
          return { games: acc.games + v.games, tpa: acc.tpa + v.tpa, mid2a: acc.mid2a + v.mid2a, paint2a: acc.paint2a + v.paint2a };
        },
        { games: 0, tpa: 0, mid2a: 0, paint2a: 0 },
      );
      return leagueTotal.games > 0 ? [...list, { teamId: LEAGUE_TEAM_ID, teamName: LEAGUE_TEAM_NAME, share: fgaShare(leagueTotal) }] : list;
    };
    return { own: build("own"), opponent: build("opponent") };
  }, [shareTotals]);
  // アシストの有無（Scoring %）。自チームの成功のうち・相手の成功のうちの、アシストあり／セルフ。試合の流れの記録が無い試合（1810）は除いて、残りの試合数で割る
  const assistSelfTeams = useMemo(() => {
    if (!shareTotals) return null;
    const build = (opp: boolean): AssistSelfChartTeam[] => {
      const share = (t: ReturnType<typeof sumTotalsOf>, games: number) =>
        assistSelfShare(teamShotMadeSource(t, opp), assistKind, games - (t.noFlowGames ?? 0));
      const list = shareTotals.perTeam.map((r) => ({ teamId: r.team.teamId, teamName: r.team.teamName, share: share(r.totals, r.games) }));
      return shareTotals.league
        ? [...list, { teamId: LEAGUE_TEAM_ID, teamName: LEAGUE_TEAM_NAME, share: share(shareTotals.league.totals, shareTotals.league.games) }]
        : list;
    };
    return { own: build(false), opponent: build(true) };
  }, [shareTotals, assistKind]);
  // On-Court Foreign（DESIGN.md 256章の段階3）: 選んだ試合区分・試合の条件・区間の、人数別の在コート時間の合計。視点は自チーム／相手（相手のコート上の人数）。
  // 試合全体は試合ログ、区間は索引から。人数を数えられた時間が無いチームは出さない。リーグ平均は全チームの合計を延べ試合数で割る。
  // 試合ログに人数別の時間が無い古いデータのときは、teams.json（レギュラーシーズンの合計）のまま出す（絞り込みは連動しない）
  const foreignSide: "own" | "opp" = teamPerspective === "opp" ? "opp" : "own";
  const foreignPeriod: ForeignPeriodValue = periodActive ? (period as ForeignPeriodValue) : "all";
  const foreignLogsSupported = useMemo(
    () => !!gameLogsByTeam && [...gameLogsByTeam.values()].some((logs) => logsHaveForeignSeconds(logs)),
    [gameLogsByTeam],
  );
  const foreignRows = useMemo<ForeignCourtRow[] | null>(() => {
    if (boxTab !== "foreignPlayers" || !teams || !gameLogsByTeam) return null;
    if (!foreignCourtReady(foreignPeriod, periodSource, foreignLogsSupported)) return null;
    const list: ForeignCourtRow[] = [];
    const leagueSeconds = [0, 0, 0, 0, 0];
    let leagueGames = 0;
    for (const team of teams) {
      const teamLogs = scopedLogsByTeam.get(team.teamId) ?? [];
      const on4Logs2 = on4Active ? onlyOn4Games(teamLogs) : teamLogs;
      const logs = ocOpponentActive
        ? on4Logs2.filter((g) => matchesOpponentStrength(g, "atLeast60", ocOpponent === "ge60at" ? "atGame" : "latest", { latest: ocOpponentRates, atGame: opponentRecords }))
        : on4Logs2;
      const sum = sumForeignCourt(periodSource, logs, foreignPeriod, foreignSide);
      if (!sum || sum.games === 0 || sum.seconds.every((v) => v === 0)) continue;
      list.push({ team, games: sum.games, share: foreignShareFromSeconds(sum.seconds, sum.games) });
      for (const n of FOREIGN_COUNTS) leagueSeconds[n]! += sum.seconds[n]!;
      leagueGames += sum.games;
    }
    if (list.length > 0) {
      list.push({
        team: { teamId: LEAGUE_TEAM_ID, teamName: LEAGUE_TEAM_NAME } as TeamSummary,
        games: leagueGames / list.length,
        share: foreignShareFromSeconds(leagueSeconds.map((v) => Math.round(v / list.length)), leagueGames / list.length),
      });
    }
    return list;
  }, [boxTab, teams, gameLogsByTeam, foreignPeriod, periodSource, foreignLogsSupported, scopedLogsByTeam, foreignSide, on4Active, ocOpponentActive, ocOpponent, ocOpponentRates, opponentRecords]);
  const foreignShareById = useMemo(() => new Map((foreignRows ?? []).map((r) => [r.team.teamId, r.share])), [foreignRows]);
  // 表の人数の列は規定の上限まで。上限を超える人数でも、時間のあるチームがあれば出す
  const foreignCounts = FOREIGN_COUNTS.filter(
    (n) => foreignMax === undefined || n <= foreignMax || (foreignRows ?? []).some((r) => r.share.seconds[n]! > 0),
  );

  // 棒グラフ（On-Court Foreign・Scoring %）は、リーグ平均の棒を並び順の中の該当する位置に入れる（DESIGN.md 149章）
  const withLeague = (list: TeamSummary[] | null | undefined): TeamSummary[] =>
    leagueAverage ? [...(list ?? []), { ...leagueAverage.team, teamId: LEAGUE_TEAM_ID, teamName: LEAGUE_TEAM_NAME }] : (list ?? []);
  const leagueTurnoverData = scopedTov
    ? scopedTov.league ? turnoverDataFor(scopedTov.league.forced, scopedTov.league.committed, teamPerspective) : undefined
    : leagueAverage
      ? turnoverDataFor(leagueAverage.team.forcedTurnovers, leagueAverage.team.turnoversCommitted, teamPerspective)
      : undefined;
  // +/- の視点は符号つきで出す
  // 平均は、スポーツナビの記録がある試合の数（gamesWithData。ランキングと同じ。条件で絞ったときは、その条件に合う記録のある試合数。リーグ平均の行も同じ）で割る。
  // 記録のある試合数が分からない（0）ときは「-」。合計は整数のまま
  const turnoverAverage = displayMode !== "total";
  const turnoverValue = (r: TurnoverRow, pick: (d: TeamForcedTurnovers) => number) =>
    turnoverAverage ? (r.data.gamesWithData > 0 ? pick(r.data) / r.data.gamesWithData : NaN) : pick(r.data);
  const turnoverText = (v: number) => {
    if (Number.isNaN(v)) return "-";
    const digits = turnoverAverage ? 2 : 0;
    return teamPerspective === "diff" ? formatSigned(v, digits) : formatDecimal(v, digits);
  };
  const leagueTurnoverRow: TurnoverRow | null =
    leagueAverage && leagueTurnoverData
      ? { team: scopedTov?.league ? { ...leagueAverage.team, gamesPlayed: scopedTov.league.games } : leagueAverage.team, data: leagueTurnoverData }
      : null;
  const turnoverColumns: Column<TurnoverRow>[] = [
    {
      key: "team",
      label: "チーム",
      align: "left",
      sortValue: (r) => teamNameSortValue(r.team.teamId, r.team.teamName),
      render: (r) => (
        <span className="team-name-cell">
          {r.team.teamId !== LEAGUE_TEAM_ID ? <TeamLogo teamId={r.team.teamId} size={20} /> : <LeagueLogo size={20} invertOnDark />}
          <ResponsiveTeamName teamId={r.team.teamId} name={r.team.teamName} />
          <SaveTeamChip teamId={r.team.teamId} name={r.team.teamName} />
        </span>
      ),
    },
    ...(
      [
        ["offensiveFoul", "オフェンスファウル", (d: TeamForcedTurnovers) => d.offensiveFoul],
        ["violation24sec", "24秒バイオレーション", (d: TeamForcedTurnovers) => d.violation24sec],
        ["backcourtViolation", "バックコート", (d: TeamForcedTurnovers) => d.backcourtViolation],
        ["violation5sec", "5秒バイオレーション", (d: TeamForcedTurnovers) => d.violation5sec],
        ["violation8sec", "8秒バイオレーション", (d: TeamForcedTurnovers) => d.violation8sec],
        ["otherDead", "その他デッドボール", (d: TeamForcedTurnovers) => d.otherDead],
        ["live", "ライブボール（LIVETOV）", (d: TeamForcedTurnovers) => d.live],
        ["total", "合計", turnoverTotal],
      ] as const
    ).map(
      ([key, label, pick]): Column<TurnoverRow> => ({
        key,
        label,
        sortValue: (r) => turnoverValue(r, pick),
        format: (r) => turnoverText(turnoverValue(r, pick)),
      }),
    ),
    // リーグ平均の行は、ほかのタブの試合数（G）と同じく「-」（平均の計算には使う）
    {
      key: "gamesWithData",
      label: "データあり試合数",
      sortValue: (r) => r.data.gamesWithData,
      format: (r) => (r.team.teamId === LEAGUE_TEAM_ID ? "-" : String(r.data.gamesWithData)),
    },
  ];

  if (teamsLoading) return <p className="loading">読み込み中...</p>;
  if (teamsError) return <p className="error-message">{teamsError}</p>;
  if (!teams || teams.length === 0) return <p className="empty-message">データがありません</p>;

  // フィルタバー（DESIGN.md 105章）。カテゴリによって効かない軸は操作不可にして理由を出す。
  // 通常4カテゴリ=全軸が有効、シューティング=表示（平均/合計）のみ有効、それ以外の専用ビュー=すべて対象外
  const isMainCategory = boxTab === "traditional" || boxTab === "advanced" || boxTab === "misc" || boxTab === "scoring" || boxTab === "periods";
  // Scoring % は、試合区分・試合の条件が連動する（DESIGN.md 256章）。得点構成と失点構成を並べて出すので視点は切り替えず、割合のグラフなので平均/合計も切り替えない
  const isShareCategory = boxTab === "scoringComposition";
  // On-Court Foreign は、試合区分・試合の条件・区間・視点（自チーム／相手）・平均／合計（表の時間）が連動する（256章の段階3）
  const isForeignCategory = boxTab === "foreignPlayers";
  const seasonTotalOnlyReason = "このタブはシーズン通算値のみ対応のため、上の絞り込みは連動しません。";
  // Streaks は、レギュラーシーズンの連勝・連敗だけ（ホーム・アウェイ別も同じ）。試合区分などの選択欄は使えない（DESIGN.md 261章）
  const streaksOnlyReason = "このタブはレギュラーシーズンの連勝・連敗だけのため、上の絞り込みは連動しません。";
  // Time to Shot は、試合区分・試合の条件・区間・視点（自チーム／opp／+/-）が連動する（290章）。平均／合計・登録区分・スタッツの条件は使わない
  const isTtsCategory = boxTab === "timeToShot";
  const filterDisabledReason = isMainCategory || isShareCategory || isForeignCategory || isTtsCategory || (boxTab === "forcedTurnovers" && !!scopedTov)
    ? undefined
    : boxTab === "shooting"
      ? "このタブはシーズン通算値のみ対応です（表示の平均/合計だけ連動します）。"
      : boxTab === "streaks"
        ? streaksOnlyReason
        : seasonTotalOnlyReason;
  const displayDisabledReason = isMainCategory || isForeignCategory || boxTab === "shooting" || boxTab === "forcedTurnovers"
    ? undefined
    : isShareCategory
      ? "このタブは割合のグラフのため、平均/合計の切り替えは連動しません（右端の得点・失点は1試合平均です）。"
      : isTtsCategory
        ? "このタブは平均の秒数と割合のため、平均/合計の切り替えは連動しません。"
        : boxTab === "streaks"
        ? streaksOnlyReason
        : seasonTotalOnlyReason;
  const perspectiveDisabledReason = isShareCategory
    ? "このタブは自チームの得点構成と、相手の得点（失点構成）の両方を並べて出すため、視点は切り替えません。"
    : boxTab === "forcedTurnovers" || boxTab === "shooting"
      ? undefined
      : filterDisabledReason;
  const filterAxes: FilterAxis[] = [
    gameTypeAxis(gameType, setGameType, season, { disabledReason: filterDisabledReason }),
    perspectiveAxis(teamPerspective, setTeamPerspective, {
      disabledReason: perspectiveDisabledReason,
      disabledValues: isForeignCategory ? ["diff"] : undefined,
    }),
    classificationAxis(classFilter, setClassFilter, {
      teamCombined: true,
      disabledReason: !classTab ? "登録区分別の値は Traditional〜Scoring のタブでだけ見られます。" : undefined,
      season,
    }),
    displayModeAxis(displayMode, setDisplayMode, { disabledReason: displayDisabledReason }),
    periodAxis(period, setPeriod, SEASON_PERIOD_OPTIONS, {
      disabledReason: periodTab
        ? undefined
        : boxTab === "periods"
          ? "このタブは区間別の得点の表のため、区間の選択はほかのタブでだけ効きます。"
          : boxTab === "streaks"
            ? streaksOnlyReason
            : boxTab === "forcedTurnovers" && scopedTov
              ? "Forced TOV は試合全体の記録のため、区間（Q別・前後半）は選べません。"
              : "このタブはシーズン合計の値だけのため、区間は選べません。",
    }),
    ...situationalAxes(filter, setFilter, {
      biweekPeriods,
      halves: opponentRecords?.halves,
      playoffOnly: gameType === "playoff",
      opponentWinRateSupported: !!opponentRecords,
      opponentLatestWinRateSupported: !!opponentRecords?.latestWinRates,
      ownTeamDivisionSupported: !!divisionHistory,
      opponentDivisions: opponentDivisionChoices(divisionHistory, season, league),
      disabledReason: filterDisabledReason,
    }),
  ];
  const clearAllFilters = () => {
    setGameType("regular");
    setTeamPerspective("own");
    setDisplayMode("perGame");
    setFilter({ range: { kind: "all" } });
    setPeriod("all");
    setOcOpponent("all");
    setClassFilter("all");
    setStatConditions({ ...statConditions, conditions: [] });
  };

  // 主表の見出し。カテゴリごとに実際に効いている軸だけを条件として並べる（シューティング以降の
  // 専用ビューはシーズン通算値のみで、S・G・Vは対象外。その旨を固定ラベルで明示する）
  const titlePerspective: TitlePerspective =
    boxTab === "foreignPlayers"
      ? foreignSide
      : boxTab === "scoringComposition" || boxTab === "streaks"
        ? "own"
        : teamPerspective;
  const statsTitle = {
    // On-Court Foreign は「オンザコート割合」（設計書425章。保存画像は一覧だけのとき「（一覧）」を付ける。画面は両方を出すので付けない）
    // 視点（相手・差）はタイトルに入れる（設計書449章。サブタイトルには入れない）
    title:
      boxTab === "foreignPlayers"
        ? `${season}シーズン ${ocSavePart === "table" ? "オンザコート割合（一覧）" : "オンザコート割合"}${perspectiveTitleSuffix(titlePerspective)}`
        : `${season}シーズン 全チームスタッツ：${TEAMS_STATS_CATEGORY_LABELS[boxTab]}${boxTab === "scoringComposition" && shareGraphOf(ocSavePart) ? `　${shareGraphOf(ocSavePart)!.name}` : ""}${perspectiveTitleSuffix(titlePerspective)}`,
    conditions:
      boxTab === "traditional" || boxTab === "advanced" || boxTab === "misc" || boxTab === "scoring" || boxTab === "periods"
        ? composeLabels(
            displayModeLabels(displayMode),
            gameTypeLabels(gameType, season),
            classActive ? teamClassLabels(classFilter, teamPerspective) : [],
            situationalFilterLabels(filter, { season, gameType: gameType, biweekPeriods }),
            periodTab ? periodLabels(periodOption) : [],
          )
        : boxTab === "timeToShot"
          ? composeLabels(gameTypeLabels(gameType, season), situationalFilterLabels(filter, { season, gameType: gameType, biweekPeriods }), periodLabels(periodOption), "公式の記録の時刻から計算")
        : boxTab === "shooting"
          ? composeLabels(displayModeLabels(displayMode), SEASON_TOTAL_ONLY_LABELS)
          : boxTab === "streaks"
            ? composeLabels(gameTypeLabels("regular", season), "シーズン内の連続")
            : boxTab === "forcedTurnovers"
            ? scopedTov
              ? composeLabels(displayModeLabels(displayMode), gameTypeLabels(gameType, season), TURNOVER_PERSPECTIVE_LABELS[teamPerspective], situationalFilterLabels(filter, { season, gameType: gameType, biweekPeriods }))
              : composeLabels(displayModeLabels(displayMode), TURNOVER_PERSPECTIVE_LABELS[teamPerspective], SEASON_TOTAL_ONLY_LABELS)
            : boxTab === "foreignPlayers"
              ? foreignRows || foreignPeriod !== "all"
                ? composeLabels(
                    displayModeLabels(displayMode),
                    gameTypeLabels(gameType, season),
                    situationalFilterLabels(filter, { season, gameType: gameType, biweekPeriods }),
                    periodLabels(periodOption),
                    on4Active ? ON4_ONLY_LABEL : [],
                    ocOpponent !== "all" && ocOpponentActive ? OC_OPPONENT_LABELS[ocOpponent] : [],
                    "在コート時間ベース",
                  )
                : composeLabels(SEASON_TOTAL_ONLY_LABELS, "在コート時間ベース")
              : composeLabels(gameTypeLabels(gameType, season), situationalFilterLabels(filter, { season, gameType: gameType, biweekPeriods }), periodLabels(periodOption)),
  };

  // 保存画像の見出しの2行目に出すバイウィークの区間名（対象期間が効いているタブだけ＝条件の行に書いてあるとき）
  const biweekLabel = biweekScopeLabel(filter.range, biweekPeriods);
  const biweekScope = biweekLabel && statsTitle.conditions.includes(biweekLabel) ? biweekLabel : undefined;

  // スタッツの条件の書き方はランキングと同じ（同じ項目の下限と上限は「3PM 1.0〜1.49」。平均の項目は整数でも「1.0」）
  const statLabelOpts = { decimalRate: true, integerCounts: displayMode === "total", mergeByKey: true };
  const statConditionSummary = mergedStatConditionParts(statConditions, conditionItems, statLabelOpts).others.join(statConditions.match === "any" ? " または " : "／");
  const savedConditions = [...statsTitle.conditions, ...(sortInfo.tab === boxTab && sortInfo.text ? [sortInfo.text] : [])];
  // Scoring % のグラフの出し分け（保存の間だけ1つに絞る。画面は8つとも出す。設計書451章）
  const sharePart = boxTab === "scoringComposition" ? shareGraphOf(ocSavePart) : undefined;
  const showShare = (key: ShareGraphKey) => !sharePart || sharePart.key === key;
  const showShareGroup = (group: string) => !sharePart || sharePart.group === group;
  // 保存のファイル名（視点・条件・並び順を入れる。切り替えた画面の値を保存の直前に読む）
  const perspectiveFile = perspectiveFilePart(titlePerspective);
  saveFilenameRef.current =
    boxTab === "foreignPlayers"
      ? buildExportFilename([
          `${season}シーズン ${ocSavePart === "table" ? "オンザコート割合（一覧）" : "オンザコート割合"}`,
          ...(ocSavePart === "table" ? [] : ["棒グラフ"]),
          ...(perspectiveFile ? [perspectiveFile] : []),
          ...savedConditions,
        ])
      : buildExportFilename([`${season}シーズン`, "全チームスタッツ", `${TEAMS_STATS_CATEGORY_LABELS[boxTab] ?? ""}タブ`, ...(boxTab === "scoringComposition" && shareGraphOf(ocSavePart) ? [shareGraphOf(ocSavePart)!.name] : []), ...(perspectiveFile ? [perspectiveFile] : []), ...savedConditions]);
  const waitForSaveTab = async (tab: TeamsBoxTab, part: "chart" | "table" | ShareGraphKey | null) => {
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const started = Date.now();
    while (Date.now() - started < 40000) {
      const rendered = renderedSaveTab.current;
      const target = exportRef.current;
      if (rendered.tab === tab && rendered.part === part && target && !target.querySelector(".loading")) {
        // 並べ替えの記録・描き直しが落ち着くまで少し待ってから、まだ読み込み中でないことを確かめる
        await sleep(500);
        if (exportRef.current && !exportRef.current.querySelector(".loading") && renderedSaveTab.current.tab === tab) return;
      }
      await sleep(150);
    }
    throw new Error("タブの表示が終わらなかったため、保存を止めました");
  };
  const saveChoices: ExportChoice[] = SAVE_TABS.flatMap((t) => {
    const make = (key: string, label: string, part: "chart" | "table" | ShareGraphKey | null): ExportChoice => ({
      key,
      label,
      targetRef: exportRef,
      filename: "",
      baseDate: { kind: "season", season, gameType },
      filenameOf: () => saveFilenameRef.current,
      activate: async () => {
        if (originalSaveTab.current === null) originalSaveTab.current = boxTabRef.current;
        setSaving(true);
        setOcSavePart(part);
        if (boxTabRef.current !== t.key) setBoxTab(t.key);
        await waitForSaveTab(t.key, part);
      },
    });
    if (t.key === "foreignPlayers") return [make(t.key, "On-Court Foreign", "chart"), make(`${t.key}:table`, "On-Court Foreign（一覧だけ）", "table")];
    // Scoring % は8つのグラフを1つずつ選べる（1グラフ1枚）
    if (t.key === "scoringComposition") return SHARE_GRAPHS.map((g) => make(`${t.key}:${g.key}`, `Scoring %：${g.name}`, g.key));
    return [make(t.key, t.label, null)];
  });
  const saveDefaultKeys = boxTab === "scoringComposition" ? SHARE_GRAPHS.map((g) => `scoringComposition:${g.key}`) : [boxTab];
  const tierRows = passingTeamIds ? rows.filter((r) => passes(r.team.teamId)) : rows;

  return (
    <div>
      <p className="page-subtitle">全{teams.length}チーム</p>

      <FilterBar
        axes={filterAxes}
        stateKey="teams:stats"
        onClearAll={clearAllFilters}
        advancedExtra={statConditionsBarExtra(statConditions, setStatConditions, conditionItems, {
          defaultKey: "pts",
          summary: statConditionSummary,
          disabledReason: conditionTab
            ? undefined
            : boxTab === "periods"
              ? "このタブは区間別の得点の表のため、スタッツの条件は Traditional〜Forced TOV のタブでだけ効きます。"
              : boxTab === "timeToShot"
              ? "このタブは秒数と割合の表のため、スタッツの条件は Traditional〜Forced TOV のタブでだけ効きます。"
              : boxTab === "streaks"
                ? "このタブは連勝・連敗の表のため、スタッツの条件は Traditional〜Forced TOV のタブでだけ効きます。"
                : "このタブはグラフのため、スタッツの条件は表のタブ（Traditional〜Forced TOV）でだけ効きます。",
        })}
      />
      {classActive && teamPerspective === "opp" && (
        <p className="page-subtitle">相手チームの{classificationFilterLabel(classFilter)}選手の成績です（自チームではなく、対戦相手の同じ区分の選手の合計）。</p>
      )}
      {classActive && teamPerspective === "diff" && (
        <p className="page-subtitle">+/- の視点は、登録区分別では出せません。「自チーム」か「opp」を選んでください。</p>
      )}
      <div>
        <div className="tab-bar">
          {BOX_TABS.map((t) => (
            <button
              key={t.key}
              className={`tab-button${boxTab === t.key ? " active" : ""}`}
              onClick={() => setBoxTab(t.key)}
              type="button"
            >
              {t.label}
            </button>
          ))}
          <button
            className={`tab-button${boxTab === "shooting" ? " active" : ""}`}
            onClick={() => setBoxTab("shooting")}
            type="button"
          >
            {CATEGORY_LABELS.shooting}
          </button>
          <button
            className={`tab-button${boxTab === "forcedTurnovers" ? " active" : ""}`}
            onClick={() => setBoxTab("forcedTurnovers")}
            type="button"
          >
            {CATEGORY_LABELS.forcedTurnovers}
          </button>
          <button
            className={`tab-button${boxTab === "foreignPlayers" ? " active" : ""}`}
            onClick={() => setBoxTab("foreignPlayers")}
            type="button"
          >
            {CATEGORY_LABELS.foreignPlayers}
          </button>
          <button
            className={`tab-button${boxTab === "scoringComposition" ? " active" : ""}`}
            onClick={() => setBoxTab("scoringComposition")}
            type="button"
          >
            {CATEGORY_LABELS.scoringComposition}
          </button>
          <button
            className={`tab-button${boxTab === "periods" ? " active" : ""}`}
            onClick={() => setBoxTab("periods")}
            type="button"
          >
            {CATEGORY_LABELS.periods}
          </button>
          <button
            className={`tab-button${boxTab === "timeToShot" ? " active" : ""}`}
            onClick={() => setBoxTab("timeToShot")}
            type="button"
          >
            {TTS_CATEGORY_LABEL}
          </button>
          <button
            className={`tab-button${boxTab === "streaks" ? " active" : ""}`}
            onClick={() => setBoxTab("streaks")}
            type="button"
          >
            {STREAKS_CATEGORY_LABEL}
          </button>
        </div>
      </div>

      {/* 保存（設計書449章）: 保存の窓でタブをチェックで選んで、まとめて保存できる。On-Court Foreign は見出しも保存画像の範囲の中に入れる（下の ExportTarget） */}
      <ExportImageButton
        multi
        teamLabels
        choicesLabel="保存するタブ"
        choices={saveChoices}
        defaultChoiceKey={boxTab}
        defaultChoiceKeys={saveDefaultKeys}
        restoreAfterSave={restoreSaveTab}
        disabledReason={gameLogsLoading || !gameLogsByTeam ? "データを読み込み中です。表が出てから保存してください。" : undefined}
      />
      <StatsExportTarget enabled={boxTab !== "foreignPlayers"} className={boxTab === "scoringComposition" ? `export-target-share${saving ? " teams-saving" : ""}` : "export-target-standings"} exportRef={exportRef} baseDate={{ kind: "season", season, gameType }}>
      {!(boxTab === "foreignPlayers" && foreignRows) && (
        <ConditionTitle
          title={statsTitle.title}
          exportScopeExtra={biweekScope}
          periodHead={periodHead}
          exportScope={`${season}シーズン`}
          conditions={savedConditions}
          statConditions={conditionTab ? mergedStatConditionsTitle(statConditions, conditionItems, statLabelOpts) : undefined}
        />
      )}

      {boxTab === "shooting" ? (
        !yahooPbpSupported ? (
          <p className="empty-message">{league === "one" ? ONE_RANKING_SHOOTING_REASON : "このシーズンのデータには対応していません"}</p>
        ) : (
          <>
            <div className="table-scroll">
              <SortableTable
                rowNumbers
                statScope="team"
                onSortChange={onTableSort(boxTab)}
                columns={shootingColumns}
                rows={shootingRows}
                rowKey={(r) => r.team.teamId}
                defaultSortKey="team"
                defaultSortDir="asc"
                linkTo={(r) => `/teams/${r.team.teamId}`}
                pinnedRows={leagueAverage?.team.shotTypes ? [{ team: leagueAverage.team }] : undefined}
              />
            </div>
            <GlossaryNote anchor={GLOSSARY_ANCHORS.shotTypes} label="シュートタイプ" scope="レギュラーシーズンのみの値です（平均/合計・視点だけ連動し、ほかの絞り込みとは連動しません）。平均はスポーツナビの記録がある試合の数で割ります。+/- の成功率はパーセントポイントの差です。" />
          </>
        )
      ) : boxTab === "forcedTurnovers" ? (
        !yahooPbpSupported ? (
          <p className="empty-message">{league === "one" ? ONE_RANKING_FORCED_TOV_REASON : "このシーズンのデータには対応していません"}</p>
        ) : (
          <>
            <div className="table-scroll">
              <SortableTable
                rowNumbers
                statScope="team"
                onSortChange={onTableSort(boxTab)}
                columns={turnoverColumns}
                rows={turnoverRows}
                rowKey={(r) => r.team.teamId}
                defaultSortKey="total"
                linkTo={(r) => `/teams/${r.team.teamId}`}
                pinnedRows={leagueTurnoverRow ? [leagueTurnoverRow] : undefined}
              />
            </div>
            <p className="page-subtitle">
              {scopedTov
                ? "選んだ試合区分・試合の条件に当てはまる試合の合計（平均は当てはまる試合のうち記録のある試合数で割る。区間・登録区分は選べない）。自チーム＝相手から奪った分、opp＝自チームが記録した分、+/-＝その差"
                : "レギュラーシーズンのみ（平均/合計・視点だけ連動し、平均は記録のある試合数で割る。上部のシチュエーション別フィルタ・レギュラー/" + postseasonLabel(season) + "/合算とは連動しない。自チーム＝相手から奪った分、opp＝自チームが記録した分、+/-＝その差）"}
            </p>
          </>
        )
      ) : boxTab === "foreignPlayers" ? (
        <>
          <FilterBar
            simple
            stateKey="teams:foreignOrder"
            axes={[
              simpleSelectAxis({
                id: "foreignOrder",
                label: "並び順",
                options: (Object.keys(FOREIGN_COURT_ORDER_LABELS) as ForeignCourtOrder[]).map((o) => ({
                  value: o,
                  label: FOREIGN_COURT_ORDER_LABELS[o],
                })),
                value: foreignOrder,
                defaultValue: "foreignDesc",
                onChange: (v) => setForeignOrder(v as ForeignCourtOrder),
              }),
              simpleSelectAxis({
                id: "foreignGames",
                label: ON4_GAMES_AXIS_LABEL,
                options: [
                  { value: "all", label: ON4_ALL_LABEL },
                  { value: "on4", label: ON4_ONLY_LABEL },
                ],
                value: on4Ok ? storedForeignGames : "all",
                defaultValue: "all",
                onChange: (v) => setForeignGames(v as "all" | "on4"),
                disabledReason: !foreignRules ? undefined : !on4Ok ? ON4_UNAVAILABLE_REASON : !on4Logs && gameLogsByTeam ? ON4_NO_DATA_REASON : undefined,
              }),
              simpleSelectAxis({
                id: "foreignOpponent",
                label: "対戦相手の強さ",
                options: [
                  { value: "all", label: "すべての相手" },
                  { value: "ge60", label: OC_OPPONENT_LABELS.ge60 },
                  { value: "ge60at", label: OC_OPPONENT_LABELS.ge60at },
                ],
                value: ocOpponent,
                defaultValue: "all",
                onChange: (v) => setOcOpponent(v as "all" | "ge60" | "ge60at"),
              }),
            ]}
          />
          {foreignRows ? (
            <>
              <ExportTarget ref={exportRef} className={`export-target-oc${ocSavePart ? ` oc-save-${ocSavePart}` : ""}`} baseDate={{ kind: "season", season, gameType }}>
                <ConditionTitle title={statsTitle.title} exportScopeExtra={biweekScope} periodHead={periodHead} conditions={statsTitle.conditions} />
                <div className="oc-save-chart-part">
                  <ForeignPlayerCourtTimeChart
                    teams={foreignRows.map((r) => r.team)}
                    order={foreignOrder}
                    maxOnCourt={foreignMax}
                    shareOf={(t) => foreignShareById.get(t.teamId) ?? foreignShareFromSeconds(undefined, 0)}
                  />
                </div>
                <div className="table-scroll">
                  <SortableTable
                    rowNumbers
                    statScope="team"
                    key={`foreign-${displayMode}`}
                    columns={foreignCourtColumns(displayMode === "total" ? "total" : "perGame", foreignCounts)}
                    rows={foreignRows.filter((r) => r.team.teamId !== LEAGUE_TEAM_ID)}
                    rowKey={(r) => r.team.teamId}
                    defaultSortKey="avgCount"
                    linkTo={(r) => `/teams/${r.team.teamId}`}
                    pinnedRows={foreignRows.filter((r) => r.team.teamId === LEAGUE_TEAM_ID)}
                  />
                </div>
              </ExportTarget>
              {foreignPeriod === "ot" && (
                <p className="page-subtitle">延長は、延長のあった試合だけの値です（すべての延長の合計）。G は延長のあった試合数で、平均はその試合数で割っています。</p>
              )}
              {foreignPeriod !== "all" && foreignPeriod !== "ot" && foreignPeriod !== "clutch" && gameType !== "regular" && hasShortGameSeason([season]) && (
                <p className="page-subtitle">{shortGamesPeriodNote(league)}</p>
              )}
              {foreignPeriod !== "all" && foreignPeriod !== "ot" && foreignPeriod !== "clutch" && gameType !== "playoff" && hasManualBoxscoreSeason([season]) && (
                <p className="page-subtitle">{MANUAL_BOXSCORE_PERIOD_NOTE}</p>
              )}
              <GlossaryNote
                anchor={GLOSSARY_ANCHORS.foreignCourt}
                label="在コート時間"
                scope={`上部で選んだ試合区分・試合の条件・区間に当てはまる試合の合計の値です${foreignSide === "opp" ? "（相手チームのコート上の人数）" : ""}。`}
              />
            </>
          ) : foreignPeriod !== "all" && periodLoading ? (
            <p className="loading">読み込み中...</p>
          ) : foreignPeriod !== "all" ? (
            <p className="empty-message">このシーズンの区間別の値を読み込めませんでした。時間をおいて開き直すか、区間を「試合全体」にしてください。</p>
          ) : gameLogsLoading || !gameLogsByTeam ? (
            <p className="loading">読み込み中...</p>
          ) : (
            <>
              <ForeignPlayerCourtTimeChart teams={withLeague(teams)} order={foreignOrder} maxOnCourt={foreignMax} />
              <GlossaryNote anchor={GLOSSARY_ANCHORS.foreignCourt} label="在コート時間" scope="レギュラーシーズン・シーズン合計の値です（上部の絞り込みとは連動しません）。" />
            </>
          )}
        </>
      ) : boxTab === "scoringComposition" && periodActive && !periodLoading && !periodSource ? (
        <p className="empty-message">このシーズンの区間別の値を読み込めませんでした。時間をおいて開き直すか、区間を「試合全体」にしてください。</p>
      ) : boxTab === "scoringComposition" && shareTotals ? (
        <>
          <div className="export-hide">
          <FilterBar
            simple
            stateKey="teams:scoringOrder"
            axes={[
              simpleSelectAxis({
                id: "scoringOrder",
                label: "得点構成の並び順",
                options: (Object.keys(SCORING_ORDER_LABELS) as PointsShareOrder[]).map((o) => ({ value: o, label: SCORING_ORDER_LABELS[o] })),
                value: scoringOrder,
                defaultValue: "total",
                onChange: (v) => setScoringOrder(v as PointsShareOrder),
              }),
              simpleSelectAxis({
                id: "fgaOrder",
                label: "FG試投構成の並び順",
                options: (Object.keys(FGA_ORDER_LABELS) as FgaShareOrder[]).map((o) => ({ value: o, label: FGA_ORDER_LABELS[o] })),
                value: fgaOrder,
                defaultValue: "total",
                onChange: (v) => setFgaOrder(v as FgaShareOrder),
              }),
              simpleSelectAxis({
                id: "assistSelfKind",
                label: "アシストの有無のシュート",
                options: (Object.keys(SELF_SHOT_KIND_LABELS) as SelfShotKind[]).map((o) => ({ value: o, label: SELF_SHOT_KIND_LABELS[o] })),
                value: assistKind,
                defaultValue: "pts",
                onChange: (v) => setAssistKind(v as SelfShotKind),
              }),
              simpleSelectAxis({
                id: "assistSelfOrder",
                label: "アシストの有無の並び順",
                options: (Object.keys(ASSIST_SELF_ORDER_LABELS) as AssistSelfOrder[]).map((o) => ({ value: o, label: ASSIST_SELF_ORDER_LABELS[o] })),
                value: assistOrder,
                defaultValue: "total",
                onChange: (v) => setAssistOrder(v as AssistSelfOrder),
              }),
              simpleSelectAxis({
                id: "classificationOrder",
                label: "登録区分の並び順",
                options: (Object.keys(CLASSIFICATION_ORDER_LABELS) as ClassificationShareOrder[]).map((o) => ({
                  value: o,
                  label: CLASSIFICATION_ORDER_LABELS[o],
                })),
                value: classificationOrder,
                defaultValue: "total",
                onChange: (v) => setClassificationOrder(v as ClassificationShareOrder),
              }),
            ]}
          />
          </div>
          {showShare("score-own") && (
            <>
              <h3>得点構成（総得点に占める割合）</h3>
              <ScoringCompositionChart teams={scoringTeams} mode="own" order={scoringOrder} shareOf={scoringShareOf.scoring} />
            </>
          )}
          {showShare("score-opp") && (
            <>
              <h3>失点構成（このチームが奪われた得点の割合）</h3>
              <ScoringCompositionChart teams={scoringTeams} mode="opponent" order={scoringOrder} shareOf={scoringShareOf.scoring} />
            </>
          )}
          {showShareGroup("score") && <GlossaryNote anchor={GLOSSARY_ANCHORS.composition} label="得点構成" scope="上部で選んだ試合区分・試合の条件・区間に当てはまる試合の合計の値です。" />}
          {showShare("fga-own") && (
            <>
              <h3>FG試投構成（FGAに占める割合）</h3>
              {fgaTeams ? <FgaCompositionChart teams={fgaTeams.own} mode="own" order={fgaOrder} /> : <p className="loading">読み込み中...</p>}
            </>
          )}
          {showShare("fga-opp") && (
            <>
              <h3>opp FG試投構成（相手のFGAに占める割合）</h3>
              {fgaTeams ? <FgaCompositionChart teams={fgaTeams.opponent} mode="opponent" order={fgaOrder} /> : <p className="loading">読み込み中...</p>}
            </>
          )}
          {showShareGroup("fga") && <GlossaryNote anchor={GLOSSARY_ANCHORS.composition} label="FG試投構成" scope="上部で選んだ試合区分・試合の条件・区間に当てはまる試合の合計の値です。" />}
          {showShare("assist-own") && (
            <>
              <h3>アシストの有無（{SELF_SHOT_KIND_LABELS[assistKind]}の成功のうちアシストありとセルフの割合）</h3>
              {assistSelfTeams ? <AssistSelfChart teams={assistSelfTeams.own} mode="own" kind={assistKind} order={assistOrder} /> : <p className="loading">読み込み中...</p>}
            </>
          )}
          {showShare("assist-opp") && (
            <>
              <h3>相手のアシストの有無（相手の成功のうちアシストありとセルフの割合）</h3>
              {assistSelfTeams ? <AssistSelfChart teams={assistSelfTeams.opponent} mode="opponent" kind={assistKind} order={assistOrder} /> : <p className="loading">読み込み中...</p>}
            </>
          )}
          {showShareGroup("assist") && <GlossaryNote anchor={GLOSSARY_ANCHORS.composition} label="アシストの有無" scope="上部で選んだ試合区分・試合の条件・区間に当てはまる試合の合計の値です。" />}
          {showShare("class-own") && (
            <>
              <h3>得点構成（登録区分）</h3>
              <ClassificationCompositionChart teams={scoringTeams} mode="own" order={classificationOrder} shareOf={scoringShareOf.classification} />
            </>
          )}
          {showShare("class-opp") && (
            <>
              <h3>失点構成（登録区分）</h3>
              <ClassificationCompositionChart teams={scoringTeams} mode="opponent" order={classificationOrder} shareOf={scoringShareOf.classification} />
            </>
          )}
          {showShareGroup("class") && <GlossaryNote anchor={GLOSSARY_ANCHORS.composition} label="得点構成（登録区分）" scope="上部で選んだ試合区分・試合の条件・区間に当てはまる試合の合計の値です。" />}
          {periodActive && period === "ot" && (
            <p className="page-subtitle">延長は、延長のあった試合だけの値です（すべての延長の合計）。右端の得点・失点は、延長のあった試合で割った1試合平均です。</p>
          )}
          {periodActive && period !== "ot" && period !== "clutch" && gameType !== "regular" && hasShortGameSeason([season]) && <p className="page-subtitle">{shortGamesPeriodNote(league)}</p>}
          {periodActive && period !== "ot" && period !== "clutch" && gameType !== "playoff" && hasManualBoxscoreSeason([season]) && <p className="page-subtitle">{MANUAL_BOXSCORE_PERIOD_NOTE}</p>}
        </>
      ) : gameLogsLoading || !gameLogsByTeam || boxTab === "scoringComposition" ? (
        <p className="loading">読み込み中...</p>
      ) : boxTab === "timeToShot" ? (
        period === "clutch" ? (
          <p className="empty-message">{TTS_CLUTCH_UNSUPPORTED_REASON}</p>
        ) : ttsSupported && ttsLoading ? (
          <p className="loading">読み込み中...</p>
        ) : ttsSupported && !ttsSource ? (
          <p className="empty-message">
            このシーズンの Time to Shot を読み込めませんでした。
            <button type="button" onClick={retryTts}>
              もう一度読み込む
            </button>
          </p>
        ) : (
          <>
            <TtsViewControls view={ttsView} onChange={setTtsView} />
            <div className="table-scroll">
              <TtsTable
                view={ttsView}
                onViewChange={setTtsView}
                rowNumbers
                tierColors
                key={`${boxTab}-${teamPerspective}`}
                leading={TTS_TEAM_LEADING}
                rows={ttsRows}
                rowKey={(r) => r.team.teamId}
                valuesOf={(r) => r.values}
                perspective={teamPerspective}
                linkTo={(r) => `/teams/${r.team.teamId}`}
                defaultSortKey="avg:all"
                defaultSortDir="asc"
                pinnedRows={ttsLeagueRow && teamPerspective === "own" ? [ttsLeagueRow] : undefined}
              />
            </div>
            {!ttsSupported && <p className="page-subtitle">{TTS_UNSUPPORTED_NOTE}</p>}
            <p className="page-subtitle">
              秒＝攻撃が始まってから最初のFGを打つまでの平均、%＝計測できたFGの総数に占める割合です（1st Shot%＋After OR%＝100%）。
              どれも攻撃の始まりから数え、途中のファウルでショットクロックが戻っても数え直しません。相手の得点後はスローインの時間を含みます。デッドボールTOはスティールの付いていないTOです。公式の記録の時刻（1秒単位）から計算した値です。
              {period === "ot" ? "延長は、延長のあった試合だけの値です（すべての延長の合計）。" : ""}
            </p>
            <TtsNameLegend />
            <GlossaryNote anchor={GLOSSARY_ANCHORS.timeToShot} label="Time to Shot" scope="上部で選んだ試合区分・試合の条件・区間に当てはまる試合の合計の値です。" />
          </>
        )
      ) : boxTab === "streaks" ? (
        <>
          <div className="table-scroll">
            <SortableTable
              rowNumbers
              statScope="team"
              key={boxTab}
              onSortChange={onTableSort(boxTab)}
              columns={streakColumns}
              rows={streakRows}
              rowKey={(r) => r.team.teamId}
              defaultSortKey="maxWin"
              linkTo={(r) => `/teams/${r.team.teamId}`}
            />
          </div>
          <p className="page-subtitle">
            レギュラーシーズンの連勝・連敗です（そのシーズンの中だけ。ホーム・アウェー別は、その会場の試合だけを並べた連続）。今も続いている連続は終わりを「継続中」と書きます。
          </p>
          <GlossaryNote anchor={GLOSSARY_ANCHORS.teamStreaks} label="Streaks" scope="結果だけの試合（不戦勝など）も数えます（上部の絞り込みとは連動しません）。" />
        </>
      ) : boxTab === "periods" ? (
        <>
          <div className="table-scroll">
            <SortableTable
              rowNumbers
              statScope="team"
              key={`${boxTab}-${teamPerspective}`}
              onSortChange={onTableSort(boxTab)}
              columns={withTierColors(periodColumns, periodRows, teamPerspective as TeamPerspective)}
              rows={periodRows}
              rowKey={(r) => r.team.teamId}
              defaultSortKey="full"
              linkTo={(r) => `/teams/${r.team.teamId}`}
              pinnedRows={periodLeagueRow && teamPerspective === "own" ? [periodLeagueRow] : undefined}
            />
          </div>
          <p className="page-subtitle">{periodScoringNote(periodsWithoutValue)}</p>
          <GlossaryNote anchor={GLOSSARY_ANCHORS.boxscoreColumns} label="全チームスタッツ" scope="各チームの試合ログから、選んだ条件で集計し直した値です。" />
        </>
      ) : classBlocked ? (
        <p className="empty-message">{SPLIT_CLASSIFICATION_UNAVAILABLE_REASON}</p>
      ) : classActive && classState.status === "loading" ? (
        <p className="loading">読み込み中...</p>
      ) : classActive && classState.status === "unreadable" ? (
        <p className="empty-message">
          このシーズンの登録区分別の値を読み込めませんでした。
          <button type="button" onClick={retryClass}>
            もう一度読み込む
          </button>
          または登録区分を「全選手」にしてください。
        </p>
      ) : classActive && periodActive && classSource && !classPeriodAvailable(classSource) ? (
        <p className="empty-message">このシーズンの区間別の登録区分の値を読み込めませんでした。時間をおいて開き直すか、区間を「試合全体」にしてください。</p>
      ) : (periodActive && !classActive && periodLoading) || ballsLoading ? (
        <p className="loading">読み込み中...</p>
      ) : periodActive && !classActive && !periodSource ? (
        <p className="empty-message">このシーズンの区間別の値を読み込めませんでした。時間をおいて開き直すか、区間を「試合全体」にしてください。</p>
      ) : (
        <>
          <div className="table-scroll">
            <SortableTable
              rowNumbers
              statScope="team"
              key={`${boxTab}-${teamPerspective}`}
              onSortChange={onTableSort(boxTab)}
              columns={withTierColors(columns, tierRows, teamPerspective as TeamPerspective)}
              rows={tierRows}
              rowKey={(r) => r.team.teamId}
              defaultSortKey={DEFAULT_SORT_KEY[boxTab]}
              linkTo={(r) => `/teams/${r.team.teamId}`}
              pinnedRows={leagueRow && teamPerspective === "own" ? [leagueRow] : undefined}
            />
          </div>
          {boxTab === "scoring" && <p className="page-subtitle">{PAINT2_NOTE}</p>}
          {boxTab === "misc" && (
            <>
              <p className="page-subtitle">{PAINT2_NOTE}</p>
              <RuleChangeFootnote seasons={[season]} />
              {ballsFailed ? <p className="error-message export-hide">{TOV_BALLS_FAILED}</p> : tovBallsBlock(season, league) ? <p className="page-subtitle">{tovBallsBlock(season, league)}。</p> : classActive ? <p className="page-subtitle">{TOV_BALLS_CLASS_REASON}（LIVETOV・DEADTOV・LIVE TOV%・DEAD TOV% は「-」）。</p> : null}
            </>
          )}
          {classActive && classSource && (
            <>
              <p className="page-subtitle">
                {classificationFilterLabel(classFilter)}選手の合計です。勝敗は試合の勝敗です。OR・DR・TR・TOV・F・TF は選手の分だけです（チームリバウンド・チームターンオーバー・ベンチ／コーチのファウルを含みません）。
                PACE・ORtg・DRtg・NetRtg・OR%・+/-・TF1/TF2/FLAG/DISR・ベンチ／スタメン得点・登録区分別得点は、区分では出せないので「-」にしています。{periodActive && "Q別・前後半・延長を選んでいるときは、その区間に出た選手の記録の合計です。"}
              </p>
              {classUnclassified && (
                <p className="page-subtitle">登録区分が付いていない選手（選手マスタに無い選手）の記録は、どの区分にも入れていません。</p>
              )}
              <ClassificationNotes filter={classFilter} scope="season" />
            </>
          )}
          {periodActive && period === "ot" && (
            <p className="page-subtitle">延長は、延長のあった試合だけの値です（すべての延長の合計）。G は延長のあった試合数で、平均はその試合数で割っています。勝敗は試合の勝敗です。</p>
          )}
          {periodActive && period !== "ot" && <p className="page-subtitle">区間を選んだときも、勝敗は試合の勝敗です。</p>}
          {periodActive && period !== "clutch" && gameType !== "regular" && hasShortGameSeason([season]) && <p className="page-subtitle">{shortGamesPeriodNote(league)}</p>}
          {periodActive && period !== "clutch" && gameType !== "playoff" && hasManualBoxscoreSeason([season]) && <p className="page-subtitle">{MANUAL_BOXSCORE_PERIOD_NOTE}</p>}
          <GlossaryNote anchor={GLOSSARY_ANCHORS.boxscoreColumns} label="全チームスタッツ" scope="各チームの試合ログから、選んだ条件で集計し直した値です。" />
        </>
      )}
      {boxTab !== "foreignPlayers" && boxTab !== "scoringComposition" && <ResultOnlyNote variant={boxTab === "streaks" ? "record" : "stats"} games={scheduleForNote?.resultOnlyGames} />}
      </StatsExportTarget>
    </div>
  );
}

/** 全チームスタッツの画像にする範囲（見出し・表・注記）。On-Court Foreign は自前の ExportTarget を持つので包まない（設計書449章） */
function StatsExportTarget({
  enabled,
  className,
  exportRef,
  baseDate,
  children,
}: {
  enabled: boolean;
  className: string;
  exportRef: RefObject<HTMLDivElement>;
  baseDate: BaseDateSpec;
  children: ReactNode;
}) {
  if (!enabled) return <>{children}</>;
  return (
    <ExportTarget ref={exportRef} className={className} baseDate={baseDate}>
      {children}
    </ExportTarget>
  );
}

// 「歴代記録」タブ。data/league-team-rankings.json（Phase H7）を使い、過去在籍した全30クラブ
// 横断で通算成績（CAREER_TOTAL_DEFS・27項目）・クラブレコード（TEAM_RECORD_STATS・29項目）・
// シーズン記録（最多勝利数・最多連勝・2項目）それぞれのランキングを表示する。順位・対象クラブ数は
// JSON側で既に算出済みのため、フロントエンドは項目・レギュラー/プレーオフ/合算を選んで該当の
// [statKey][teamId]テーブルをrank昇順に並べ替えるだけでよい
type RecordsCategory = "career" | "clubRecord" | "seasonSpecial" | "premierRecord" | "periodRecord";
const RECORDS_CATEGORY_PARAM = enumParam<RecordsCategory>(
  "cat",
  ["career", "clubRecord", "seasonSpecial", "premierRecord", "periodRecord"],
  "career",
  { clubRecord: "club", seasonSpecial: "special", premierRecord: "premier", periodRecord: "period" },
);
const TEAM_RECORDS_STAT_PARAM = stringParam("stat", "wins", (v) => /^[\w%]+$/.test(v));

const RECORDS_CATEGORY_LABELS: Record<RecordsCategory, string> = {
  career: "通算成績",
  clubRecord: "クラブレコード",
  seasonSpecial: "1シーズン記録",
  premierRecord: `${LEAGUE_SPAN_LABELS.premier} レコード`,
  periodRecord: "クォーター別レコード",
};

/** 記録の種類の名前。B.ONE・B2 の「リーグのレコード」は B2＋B.ONE の記録（DESIGN.md 506-14章・507章） */
function recordsCategoryLabel(category: RecordsCategory, league: League): string {
  return league === "one" && category === "premierRecord" ? `${LEAGUE_SPAN_LABELS.one} レコード` : RECORDS_CATEGORY_LABELS[category];
}

interface RecordsStatOption {
  key: string;
  label: string;
}

const SEASON_SPECIAL_STAT_OPTIONS: RecordsStatOption[] = [
  { key: "wins", label: "最多勝利数（1シーズン）" },
  { key: "streak", label: "最多連勝（シーズン内）" },
];

function recordsStatOptions(category: RecordsCategory): RecordsStatOption[] {
  switch (category) {
    case "career":
      return CAREER_TOTAL_DEFS.map((d) => ({ key: d.key, label: d.label }));
    case "clubRecord":
      return TEAM_RECORD_STATS.map((d) => ({ key: d.key, label: d.label }));
    case "seasonSpecial":
      return SEASON_SPECIAL_STAT_OPTIONS;
    case "premierRecord":
      // 1試合の記録・1シーズンの記録ともカード（ランキングページへ移る。DESIGN.md 191・194章）
      return [];
    case "periodRecord":
      return [];
  }
}

// クラブレコードの%系4項目（TeamDetailPage.tsxのTEAM_RECORD_PCT_FORMATSと同じ対象）のみ%表記、
// それ以外は桁区切り数値。通算成績は常に桁区切り数値、シーズン記録は「◯勝」「◯連勝」表記にする
const CLUB_RECORD_PCT_KEYS = new Set(["fgPct", "twoPct", "tpPct", "ftPct"]);

function formatLeagueRecordValue(category: RecordsCategory, statKey: string, value: number): string {
  if (category === "clubRecord" && CLUB_RECORD_PCT_KEYS.has(statKey)) return formatPct(value);
  if (category === "seasonSpecial") return statKey === "wins" ? `${value}勝` : `${value}連勝`;
  return value.toLocaleString();
}

// 「歴代記録」タブのホーム/アウェイ/トータル切り替え（2026-08-29）。トータルは既存の
// career/clubRecord/seasonSpecial、ホーム/アウェイはaggregate-league-rankings.tsが別途
// 算出済みのcareerHome/careerAway等（scripts参照）を参照するだけで、フロントエンド側の
// 追加集計は不要

function leagueEntriesFor(
  rankings: LeagueTeamRankingsFile | null,
  category: RecordsCategory,
  venue: LeagueVenue,
  gameType: SeasonGameTypeFilter,
  statKey: string,
): Record<string, LeagueTeamRankEntry> | undefined {
  if (!rankings) return undefined;
  if (category === "seasonSpecial") {
    if (statKey !== "wins" && statKey !== "streak") return undefined;
    const table = venue === "total" ? rankings.seasonSpecial : venue === "home" ? rankings.seasonSpecialHome : rankings.seasonSpecialAway;
    return table[gameType][statKey];
  }
  if (category === "career") {
    const table = venue === "total" ? rankings.career : venue === "home" ? rankings.careerHome : rankings.careerAway;
    return table[gameType][statKey];
  }
  const table = venue === "total" ? rankings.clubRecord : venue === "home" ? rankings.clubRecordHome : rankings.clubRecordAway;
  return table[gameType][statKey];
}

/** 歴代記録のファイルを最後に書き換えた日（日本時間）。内容に変化が無い日は書き換えないので、最後に順位や値が変わった日になる */
function formatRankingsUpdatedAt(iso: string): string {
  return new Date(iso).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" });
}


// 上記lastPremierSeasonForの結果に応じて、現行B.PREMIERクラブはSeasonLink（現在の?season=を
// 引き継ぐ）、それ以外は明示的な?season=付きのLinkでチーム詳細ページへ遷移する共通リンク。
// 「歴代記録」タブと「歴代王者」タブの両方から使う
function TeamNavLink({
  teamId,
  divisionHistory,
  className,
  children,
}: {
  teamId: string;
  divisionHistory: DivisionHistoryFile | null | undefined;
  className?: string;
  children: ReactNode;
}) {
  const league = useLeague();
  return (
    <SeasonLink to={leagueTeamLinkPath(divisionHistory, teamId, league)} className={className}>
      {children}
    </SeasonLink>
  );
}

type RecordsScope = "allTime" | "season";
const TEAM_RECORDS_SCOPE_PARAM = enumParam<RecordsScope>("scope", ["allTime", "season"], "allTime", { allTime: "all" });

/**
 * 「記録」タブ（2026-09-27、旧「歴代記録」）。範囲「歴代」は今までの全シーズン横断の記録、「シーズン」は選んだシーズンの中の記録。
 * タブの内部のキー（records）と絞り込みの保存キー（teams:records）は旧名のまま変えていない
 */
function RecordsTab({ season }: { season: string }) {
  const [scope, setScope] = useUrlState(TEAM_RECORDS_SCOPE_PARAM, "allTime");
  const { search } = useLocation();
  // 記録をランキングへまとめる前の、項目を指す旧URL（ブックマーク等）は、ランキングの同じ項目へ送る（DESIGN.md 196章）
  const legacy = legacyTeamRecordsTarget(new URLSearchParams(search));
  if (legacy) return <Navigate to={legacy} replace />;
  return (
    <div>
      <div className="mode-toggle records-scope-toggle">
        {(
          [
            ["allTime", "歴代"],
            ["season", "シーズン"],
          ] as const
        ).map(([key, label]) => (
          <button key={key} type="button" className={scope === key ? "active" : ""} onClick={() => setScope(key)}>
            {label}
          </button>
        ))}
      </div>
      {scope === "allTime" ? <LeagueRecordsTab /> : <LeagueSeasonRecords defaultSeason={season} />}
    </div>
  );
}

/** 成功率の記録に添える成功数／試投数（歴代の順位ファイルにあるときだけ） */
function fractionOfEntry(e: { made?: number; attempted?: number }): readonly [number, number] | undefined {
  return e.made !== undefined && e.attempted !== undefined ? [e.made, e.attempted] : undefined;
}

interface LeagueRecordRow {
  teamId: string;
  entry: LeagueTeamRankEntry;
}

function LeagueRecordsTab() {
  const league = useLeague();
  const { data: teamHistory } = useJsonData(() => fetchTeamHistory(), []);
  const seasonName = (teamId: string, season: string) => teamNameInSeason(teamHistory, teamId, season, leagueTeamDisplayName(teamId));
  // クラブ単位の一覧（クラブレコード・シーズン記録）は、記録を出したシーズンの名称。同じ値が名称の違う複数のシーズンにあれば今の名称。
  // 通算成績は今の名称（seasons が無い）
  const clubRowName = (teamId: string, seasons: string[] | undefined) => {
    const names = new Set((seasons ?? []).map((season) => seasonName(teamId, season)));
    return names.size === 1 ? [...names][0]! : leagueTeamDisplayName(teamId);
  };
  const {
    data: rankings,
    loading: rankingsLoading,
    error: rankingsError,
  } = useJsonData(() => fetchLeagueTeamRankings(league), [league]);
  const { data: divisionHistory } = useJsonData(() => fetchDivisionHistory(), []);

  const [category, setCategory] = useUrlState(RECORDS_CATEGORY_PARAM, "career");
  const [venue, setVenue] = useUrlState(VENUE_PARAM, "total");
  const [gameType, setGameType] = useUrlState(GAME_TYPE_PARAM, "regular");
  const [statKey, setStatKey] = useUrlState(TEAM_RECORDS_STAT_PARAM, "wins");
  // 記録の種類（B.PREMIERレコード・クォーター別レコードのカード）。クォーター別レコードに被記録は無いので記録にする
  const [recordMode, setRecordMode] = useUrlState(RECORD_MODE_PARAM, "record");
  const rankingSort = useTableSort();

  const statOptions = recordsStatOptions(category);

  const selectCategory = (next: RecordsCategory) => {
    setCategory(next);
    setStatKey(recordsStatOptions(next)[0]?.key ?? "wins");
  };

  if (rankingsLoading) return <p className="loading">読み込み中...</p>;
  if (rankingsError) return <p className="error-message">{rankingsError}</p>;
  if (!rankings) return <p className="empty-message">データがありません</p>;

  const isPremierRecord = category === "premierRecord";
  const isPeriodRecord = category === "periodRecord";
  const isCareer = category === "career";
  const entries = isPremierRecord || isPeriodRecord ? undefined : leagueEntriesFor(rankings, category, venue, gameType, statKey);
  const rows: LeagueRecordRow[] = entries
    ? Object.entries(entries)
        .map(([teamId, entry]) => ({ teamId, entry }))
        // 同じ順位（成功率の同じ率）の中は、試投数の多い記録を上に（2026-09-27）
        .sort((a, b) => a.entry.rank - b.entry.rank || (b.entry.attempted ?? 0) - (a.entry.attempted ?? 0) || Number(a.teamId) - Number(b.teamId))
    : [];
  const totalTeams = Object.keys(rankings.career.regular.wins ?? {}).length;
  const activeLabel = statOptions.find((d) => d.key === statKey)?.label ?? statKey;
  // 1試合の記録のカード（各項目の1位。押すとランキングページの同じ項目へ移る。DESIGN.md 191章）
  const cardMode: TeamRecordMode = isPeriodRecord && recordMode === "against" ? "record" : recordMode;
  const recordCards =
    isPremierRecord || isPeriodRecord
      ? teamRecordItems(cardMode)
          .filter((i) => (isPeriodRecord ? !!i.group : !i.group))
          .map((item) => ({
            item,
            rows: allTimeTeamRecordRows(rankings, teamHistory, cardMode, gameType, item.key, leagueTeamDisplayName),
          }))
          .filter((c) => c.rows.length > 0)
      : [];
  // 通算成績のカード（各項目の1位。同じ値のクラブが複数あれば先頭の1クラブと「ほか◯チーム」。押すとランキングの通算記録の同じ項目へ移る）
  const careerCards = isCareer
    ? CAREER_TOTAL_DEFS.flatMap((def) => {
        const table = leagueEntriesFor(rankings, "career", venue, gameType, def.key) ?? {};
        const top = Object.entries(table)
          .filter(([, e]) => e.rank === 1)
          .sort((a, b) => Number(a[0]) - Number(b[0]));
        const first = top[0];
        return first ? [{ def, teamId: first[0], entry: first[1], others: top.length - 1 }] : [];
      })
    : [];
  // 1シーズンの記録のカード（最多勝利数・最多連勝・最多敗戦数・最多連敗。全シーズンの中の1位。同じ記録のシーズンが複数あれば先頭の1件と「ほか◯シーズン」）
  const seasonSpecialCards = isPremierRecord
    ? TEAM_SEASON_RECORD_ITEMS.flatMap((def) => {
        const top = teamSeasonRecordEntries(rankings, gameType, def.key).filter((e) => e.rank === 1);
        const first = top[0];
        return first ? [{ def, entry: first, others: top.length - 1 }] : [];
      })
    : [];
  const recordCardsBlock = (
    <>
      <h3 className="career-highs-subheading">
        {isPeriodRecord ? "クォーター別・前後半別" : "1試合"}の{TEAM_RECORD_MODE_LABELS[cardMode]}（各項目の1位。押すとランキングへ）
      </h3>
      <div className="career-highs-grid">
        {recordCards.map(({ item, rows: cardRows }) => (
          <TeamRecordLeaderCard
            key={item.key}
            itemKey={item.key}
            label={item.label}
            rows={cardRows}
            to={teamGameRecordRankingUrl({ scope: "allTime", gameType, mode: cardMode, statKey: item.key })}
          />
        ))}
      </div>
    </>
  );

  return (
    <div>
      <p className="page-subtitle">
        過去在籍した全{totalTeams}クラブ横断のランキング（毎日1回、前日までの試合結果を取り込んだあとに作り直します。最終更新
        {" "}{formatRankingsUpdatedAt(rankings.generatedAt)}）。チーム名の下は現在の所属カテゴリです。{" "}
        <SeasonLink to={`/glossary#${GLOSSARY_ANCHORS.records}`} aria-label="記録の説明">
          説明
        </SeasonLink>
      </p>

      <FilterBar
        simple
        stateKey="teams:records"
        axes={[
          simpleSelectAxis({
            id: "recordsCategory",
            label: "カテゴリ",
            options: (Object.keys(RECORDS_CATEGORY_LABELS) as RecordsCategory[]).map((c) => ({
              value: c,
              label: recordsCategoryLabel(c, league),
            })),
            value: category,
            onChange: (v) => selectCategory(v as RecordsCategory),
          }),
          // B.PREMIERレコード・クォーター別レコードは会場別の集計が無い（ホーム/アウェイ限定版は対象外）ため会場の軸自体を出さない
          ...(isPremierRecord || isPeriodRecord ? [] : [leagueVenueAxis(venue, setVenue)]),
          gameTypeAxis(gameType, setGameType, null),
          ...(isPremierRecord || isPeriodRecord
            ? [
                simpleSelectAxis({
                  id: "recordMode",
                  label: "記録の種類",
                  options: (isPeriodRecord ? (["record", "worst"] as const) : (["record", "worst", "against"] as const)).map((m) => ({
                    value: m,
                    label: TEAM_RECORD_MODE_LABELS[m],
                  })),
                  value: cardMode,
                  defaultValue: "record",
                  onChange: (v) => setRecordMode(v as TeamRecordMode),
                }),
              ]
            : []),
        ]}
      />
      {!isPeriodRecord && !isPremierRecord && !isCareer && <FilterBar axes={[statItemAxis(statOptions, statKey, setStatKey)]} stateKey="teams:records:stat" simple wide />}

      <ConditionTitle
        title={
          isPeriodRecord || isPremierRecord
            ? `歴代記録 ${recordsCategoryLabel(category, league)}`
            : isCareer
              ? `歴代記録 ${recordsCategoryLabel(category, league)}：各項目の1位`
            : `歴代記録 ${recordsCategoryLabel(category, league)}：${activeLabel}`
        }
        conditions={composeLabels(
          !isPremierRecord && !isPeriodRecord && leagueVenueLabels(venue),
          (isPremierRecord || isPeriodRecord) && TEAM_RECORD_MODE_LABELS[cardMode],
          gameTypeLabels(gameType, null),
        )}
      />

      {isPeriodRecord ? (
        <>
          {recordCardsBlock}
          <GlossaryNote anchor={GLOSSARY_ANCHORS.periodRecords} label="クォーター別レコード" />
        </>
      ) : isPremierRecord ? (
        <>
        {recordCardsBlock}
        <h3 className="career-highs-subheading">1シーズンの記録（各項目の1位。押すとランキングへ）</h3>
        <div className="career-highs-grid">
          {seasonSpecialCards.map(({ def, entry, others }) => (
            <CareerLeaderCard
              key={def.key}
              label={def.key === "wins" ? "最多勝利数（1シーズン）" : def.label}
              valueText={`${entry.value}${def.unit}`}
              name={<ResponsiveTeamName teamId={entry.teamId} name={seasonName(entry.teamId, entry.season)} always />}
              sub={`${entry.season}シーズン${entry.ongoing ? "・継続中" : ""}`}
              otherCount={others}
              unit="シーズン"
              to={teamSeasonRecordRankingUrl({ gameType, statKey: def.key })}
            />
          ))}
        </div>
        </>
      ) : isCareer ? (
        <div className="career-highs-grid">
          {careerCards.map(({ def, teamId, entry, others }) => (
            <CareerLeaderCard
              key={def.key}
              label={def.label}
              valueText={entry.value.toLocaleString()}
              name={<ResponsiveTeamName teamId={teamId} name={leagueTeamDisplayName(teamId)} always />}
              sub={leagueTeamCurrentCategoryLabel(teamId)}
              otherCount={others}
              unit="チーム"
              to={careerRecordRankingUrl({ mode: "team", venue, gameType, statKey: def.key })}
            />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="empty-message">この条件（ホーム/アウェイ/トータル・レギュラー/{postseasonLabel(null)}区分・項目）では該当クラブがありません</p>
      ) : (
        <div className="table-scroll">
          <table className="sortable-table rankings-table">
            <thead>
              <tr>
                <SortTh table={rankingSort} sortKey="rank" className="align-right">#</SortTh>
                <SortTh table={rankingSort} sortKey="team" className="align-left">チーム</SortTh>
                <SortTh table={rankingSort} sortKey="value" className="align-right rank-value-head" title={statDescription(activeLabel, "team")}>{activeLabel}</SortTh>
              </tr>
            </thead>
            <tbody>
              {sortRowsBy(rows, rankingSort.sort, {
                rank: (r) => r.entry.rank,
                team: (r) => teamNameSortValue(r.teamId, clubRowName(r.teamId, r.entry.seasons)),
                value: (r) => r.entry.value,
              }).map((r) => (
                <tr key={r.teamId}>
                  <td className="align-right rank-cell">{r.entry.rank}</td>
                  <td className="align-left">
                    <TeamNavLink teamId={r.teamId} divisionHistory={divisionHistory} className="cell-link">
                      <span className="team-name-cell">
                        <TeamLogo teamId={r.teamId} size={20} />
                        <span className="rank-name-cell">
                          <span className="rank-name">
                              <ResponsiveTeamName teamId={r.teamId} name={clubRowName(r.teamId, r.entry.seasons)} />
                            </span>
                        </span>
                      </span>
                    </TeamNavLink>
                  </td>
                  <td className="align-right rank-value">
                    <RecordValue text={formatLeagueRecordValue(category, statKey, r.entry.value)} fraction={fractionOfEntry(r.entry)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// 「歴代王者」タブ。data/club-honors.json（category="overall"）をシーズン軸の年表として表示する。
// 各シーズンの優勝チームには、そのシーズンのteams.json（通算成績）とdata/season-rules.json
// （オンザコートルールの変遷。eraLabelがDESIGN.md記載の4区分＝2016-17〜2017-18・2018-19〜
// 2019-20・2020-21〜2025-26・2026-27〜をそのまま表す）を併記する。地区優勝・天皇杯・国際大会は
// 別セクションとしてまとめて表示する（要件4で許容されている構成。国際大会の一部実績は
// "2019"のような暦年表記のシーズン値を持ち、B.LEAGUEシーズン軸の年表とは単位が異なるため、
// 無理に季キーへ正規化せず素直に別リストで示す）
const OTHER_HONOR_CATEGORY_LABELS: Record<Exclude<ClubHonor["category"], "overall">, string> = {
  emperors_cup: "天皇杯",
  division: "地区優勝",
  international: "国際大会",
};
const OTHER_HONOR_CATEGORY_ORDER: Exclude<ClubHonor["category"], "overall">[] = [
  "emperors_cup",
  "division",
  "international",
];

interface ChampionEntry {
  teamId: string;
  note?: string;
}

/** シーズンごとの年間優勝クラブ。2クラブが同時に優勝した季（旧B2 の 2024-25）は2つ並ぶ */
function championsBySeasonFrom(clubHonors: ClubHonorsFile): Map<string, ChampionEntry[]> {
  const map = new Map<string, ChampionEntry[]>();
  for (const [teamId, honors] of Object.entries(clubHonors)) {
    for (const h of honors) {
      if (h.category === "overall") (map.get(h.season) ?? map.set(h.season, []).get(h.season)!).push({ teamId, note: h.note });
    }
  }
  for (const list of map.values()) list.sort((a, b) => a.teamId.localeCompare(b.teamId));
  return map;
}

interface OtherHonorRow extends ClubHonor {
  teamId: string;
}

function otherHonorsFrom(clubHonors: ClubHonorsFile): OtherHonorRow[] {
  const rows: OtherHonorRow[] = [];
  for (const [teamId, honors] of Object.entries(clubHonors)) {
    for (const h of honors) {
      if (h.category !== "overall") rows.push({ ...h, teamId });
    }
  }
  return rows.sort((a, b) => (a.season < b.season ? 1 : a.season > b.season ? -1 : 0));
}

function ChampionsTab() {
  const league = useLeague();
  const teamText = useTeamText();
  // 優勝・表彰のクラブ名は、そのシーズンの名称（スマホ幅は当時の略称）
  const { data: teamHistory } = useJsonData(() => fetchTeamHistory(), []);
  const {
    data: seasons,
    loading: seasonsLoading,
    error: seasonsError,
  } = useJsonData(() => fetchLeagueSeasons(league), [league]);
  const {
    data: clubHonors,
    loading: honorsLoading,
    error: honorsError,
  } = useJsonData(() => fetchClubHonors(league), [league]);
  const { data: seasonRules } = useJsonData(() => fetchSeasonRules(), []);
  const { data: divisionHistory } = useJsonData(() => fetchDivisionHistory(), []);

  const championsBySeason = useMemo(
    () => (clubHonors ? championsBySeasonFrom(clubHonors) : new Map<string, ChampionEntry[]>()),
    [clubHonors],
  );
  const otherHonors = useMemo(() => (clubHonors ? otherHonorsFrom(clubHonors) : []), [clubHonors]);

  // 新しいシーズンを上に表示する
  const seasonsDesc = useMemo(
    () => (seasons ? [...seasons].map((s) => s.season).sort().reverse() : []),
    [seasons],
  );
  const championSeasons = useMemo(
    () => seasonsDesc.filter((s) => championsBySeason.has(s)),
    [seasonsDesc, championsBySeason],
  );
  // 地区優勝の各項目にそのシーズンの成績（勝敗・勝率）を併記するため、年間王者の対象シーズンに
  // 加えて地区優勝の対象シーズンもteams.jsonの取得対象に含める
  const neededSeasons = useMemo(
    () => [
      ...new Set([...championSeasons, ...otherHonors.filter((h) => h.category === "division").map((h) => h.season)]),
    ],
    [championSeasons, otherHonors],
  );

  const [teamsBySeason, setTeamsBySeason] = useState<Map<string, TeamSummary[]> | null>(null);
  const [teamsLoading, setTeamsLoading] = useState(true);
  // 最初はシーズンの新しい順（今の並び）
  const championSort = useTableSort({ key: "season", dir: "desc" });
  // 名称の履歴に無い季（旧B2 の季のクラブなど）は、その季のチームの一覧の名前、それも無ければ今の名称
  const seasonName = (teamId: string, season: string) =>
    teamNameInSeason(teamHistory, teamId, season, teamsBySeason?.get(season)?.find((t) => t.teamId === teamId)?.teamName ?? leagueTeamDisplayName(teamId));

  useEffect(() => {
    if (neededSeasons.length === 0) {
      setTeamsBySeason(new Map());
      setTeamsLoading(false);
      return;
    }
    let cancelled = false;
    setTeamsLoading(true);
    Promise.all(
      neededSeasons.map(async (s): Promise<readonly [string, TeamSummary[]]> => {
        try {
          return [s, await fetchTeams(s, league)] as const;
        } catch {
          return [s, []] as const;
        }
      }),
    )
      .then((results) => {
        if (!cancelled) setTeamsBySeason(new Map(results));
      })
      .finally(() => {
        if (!cancelled) setTeamsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [neededSeasons, league]);

  if (seasonsLoading || honorsLoading) return <p className="loading">読み込み中...</p>;
  if (seasonsError) return <p className="error-message">{seasonsError}</p>;
  if (honorsError) return <p className="error-message">{honorsError}</p>;
  if (!seasons || !clubHonors) return <p className="empty-message">データがありません</p>;

  const championRows = seasonsDesc.flatMap((season) => {
    const champions: (ChampionEntry | undefined)[] = championsBySeason.get(season) ?? [undefined];
    // B.ONE は、そのリーグの規則がある季だけ（旧B2 の季の規則は記録していないので「-」）
    const rule = seasonRules?.find((r) => r.season === season && (r.league ?? "premier") === league);
    return champions.map((champion) => ({
      season,
      champion,
      team: champion ? teamsBySeason?.get(season)?.find((t) => t.teamId === champion.teamId) : undefined,
      rule,
    }));
  });

  return (
    <div>
      <p className="page-subtitle">
        {league === "one"
          ? "シーズン別の年間王者（2025-26シーズンまではB2プレーオフ、2026-27シーズンからはB.LEAGUE ONEプレーオフの優勝クラブ）年表。チーム名クリックでチーム詳細ページへ遷移できる"
          : "シーズン別の年間王者（2025-26シーズンまではBリーグチャンピオンシップ〈CS〉、2026-27シーズンからはB.LEAGUE PREMIERプレーオフの優勝クラブ）年表。チーム名クリックでチーム詳細ページへ遷移できる"}
      </p>

      {teamsLoading && !teamsBySeason ? (
        <p className="loading">読み込み中...</p>
      ) : (
        <div className="table-scroll">
          <table className="sortable-table champions-table">
            <thead>
              <tr>
                <SortTh table={championSort} sortKey="season" className="align-left">シーズン</SortTh>
                <SortTh table={championSort} sortKey="champion" className="align-left">優勝チーム</SortTh>
                <SortTh table={championSort} sortKey="record" className="align-right">成績</SortTh>
                <SortTh table={championSort} sortKey="pts" className="align-right" title={statDescription("PTS", "team")}>PTS</SortTh>
                <SortTh table={championSort} sortKey="tr" className="align-right" title={statDescription("TR", "team")}>TR</SortTh>
                <SortTh table={championSort} sortKey="ast" className="align-right" title={statDescription("AST", "team")}>AST</SortTh>
                <SortTh table={championSort} sortKey="fg" className="align-right" title={statDescription("FG%", "team")}>FG%</SortTh>
                <SortTh table={championSort} sortKey="tp" className="align-right" title={statDescription("3P%", "team")}>3P%</SortTh>
                <SortTh table={championSort} sortKey="rule" className="align-left">オンザコートルール</SortTh>
              </tr>
            </thead>
            <tbody>
              {sortRowsBy(championRows, championSort.sort, {
                season: (r) => r.season,
                champion: (r) => (r.champion ? teamNameSortValue(r.champion.teamId, seasonName(r.champion.teamId, r.season)) : null),
                record: (r) => (r.team ? recordSortValue(r.team.wins, r.team.losses) : null),
                pts: (r) => r.team?.perGame.pts,
                tr: (r) => r.team?.perGame.reb,
                ast: (r) => r.team?.perGame.ast,
                fg: (r) => r.team?.shooting.fgPct,
                tp: (r) => r.team?.shooting.tpPct,
                rule: (r) => r.rule?.eraLabel,
              }).map(({ season, champion, team, rule }) => (
                  <tr key={`${season}-${champion?.teamId ?? ""}`}>
                    <td className="align-left">{season}</td>
                    {champion && team ? (
                      <>
                        <td className="align-left">
                          <TeamNavLink teamId={champion.teamId} divisionHistory={divisionHistory} className="cell-link">
                            <span className="team-name-cell">
                              <TeamLogo teamId={champion.teamId} season={season} size={20} />
                              <ResponsiveTeamName teamId={champion.teamId} name={seasonName(champion.teamId, season)} />
                            </span>
                          </TeamNavLink>
                          {champion.note && <span className="honor-note">（{teamText(champion.note)}）</span>}
                        </td>
                        <td className="align-right">
                          {formatRecord(team.wins, team.losses)}（
                          {formatWinPct(safeDiv(team.wins, team.wins + team.losses))}）
                        </td>
                        <td className="align-right">{formatDecimal(team.perGame.pts)}</td>
                        <td className="align-right">{formatDecimal(team.perGame.reb)}</td>
                        <td className="align-right">{formatDecimal(team.perGame.ast)}</td>
                        <td className="align-right">{formatPct(team.shooting.fgPct)}</td>
                        <td className="align-right">{formatPct(team.shooting.tpPct)}</td>
                      </>
                    ) : champion ? (
                      <td className="align-left" colSpan={7}>
                        <span className="team-name-cell">
                          <TeamLogo teamId={champion.teamId} season={season} size={20} />
                          <ResponsiveTeamName teamId={champion.teamId} name={seasonName(champion.teamId, season)} />
                        </span>
                        <span className="honor-note">（成績データ取得中/未対応）</span>
                      </td>
                    ) : (
                      <td className="align-left" colSpan={7}>
                        <span className="rank-sublabel">
                          {season === "2019-20"
                            ? `優勝チームなし（新型コロナウイルスの影響で${league === "one" ? "プレーオフ" : "チャンピオンシップ"}中止）`
                            : "優勝チームなし"}
                        </span>
                      </td>
                    )}
                    <td className="align-left">{rule?.eraLabel ?? "-"}</td>
                  </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2>{league === "one" ? "地区優勝" : "地区優勝・天皇杯・国際大会"}</h2>
      {otherHonors.length === 0 ? (
        <p className="empty-message">記録がありません</p>
      ) : (
        <div className="honors-groups">
          {OTHER_HONOR_CATEGORY_ORDER.map((category) => {
            const items = otherHonors.filter((h) => h.category === category);
            if (items.length === 0) return null;
            return (
              <div className="honors-group" key={category}>
                {/* B.ONE は地区優勝だけなので、見出し（h2「地区優勝」）と同じ小見出しは出さない */}
                {league !== "one" && <h3>{OTHER_HONOR_CATEGORY_LABELS[category]}</h3>}
                <ul>
                  {items.map((h, i) => {
                    const team =
                      category === "division" ? teamsBySeason?.get(h.season)?.find((t) => t.teamId === h.teamId) : undefined;
                    return (
                      <li key={`${h.teamId}-${h.season}-${h.competition}-${i}`} className="honor-item">
                        <span className="honor-season">{h.season}</span>
                        <TeamNavLink teamId={h.teamId} divisionHistory={divisionHistory} className="honor-team-link">
                          <ResponsiveTeamName teamId={h.teamId} name={seasonName(h.teamId, h.season)} />
                        </TeamNavLink>
                        {team && (
                          <span className="honor-note">
                            （{formatRecord(team.wins, team.losses)} {formatWinPct(safeDiv(team.wins, team.wins + team.losses))}）
                          </span>
                        )}
                        {"　"}
                        {h.competition}
                        {h.note && <span className="honor-note">（{teamText(h.note)}）</span>}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// 「直近成績」タブ。現行26クラブ（過去在籍クラブは対象外、fetchTeams(season)が
// そのまま現行クラブのみを返すため追加のフィルタは不要）を対象に、直近5試合/直近10試合の
// 成績（situational.tsの「直近N試合」フィルタ＝{kind:"recent",n}をそのまま再利用。
// レギュラーシーズン・プレーオフを合算して「直近」を数える）でランキング表示する。
// ORtg/DRtg/NetRtgは、既存のチーム集計（teams.jsonのadvanced、6章のPOSS方式）と同じ
// 「試合単位で確定済みのPOSS値をそのまま合算してから式を1回だけ適用する」方針を、直近N試合
// の範囲に絞り込んだ上で再利用する（AllTeamsStatsTabのbuildAdvancedColumnsと同じ考え方）。
// 対戦相手の加重平均勝率は算出方法未確定のため未実装（別途対応）。現在の連勝/連敗は
// shared/teamRecords.tsのcurrentStreak()（longestWinStreak()と同じロジックを「シーズン最長」
// ではなく「末尾から遡った現在進行中の記録」に応用したもの）で、直近N試合の絞り込みとは
// 独立にそのチームの今シーズン全試合から算出する
const RECENT_FORM_N_OPTIONS = [5, 10] as const;
type RecentFormRecentN = (typeof RECENT_FORM_N_OPTIONS)[number];
const TEAM_RECENT_N_PARAM = choiceNumberParam<RecentFormRecentN>("n", RECENT_FORM_N_OPTIONS, 5);

interface RecentFormRow {
  team: TeamSummary;
  gamesPlayed: number;
  wins: number;
  losses: number;
  ptsAvg: number;
  oppPtsAvg: number;
  netAvg: number;
  ortg: number;
  drtg: number;
  netrtg: number;
  /** 対戦相手のその試合時点までの勝率の単純平均。算出対象の試合が1件も無ければundefined */
  oppWinPctAvg: number | undefined;
  streak: TeamStreak | null;
}

function RecentFormTab({ season, league }: { season: string; league: League }) {
  const { data: teams, loading: teamsLoading, error: teamsError } = useJsonData(() => fetchTeams(season, league), [season, league]);

  const [recentN, setRecentN] = useUrlState(TEAM_RECENT_N_PARAM, 5);

  const { gameLogsByTeam, loading: gameLogsLoading } = useAllTeamGameLogs(season, teams, league);
  // 「対戦相手の加重平均勝率」用。既存のbuildRecordsBeforeGame()（対勝率別フィルタ・48章と
  // 同じロジック）をそのまま再利用し、各対戦相手のその試合時点までの勝敗数を求める
  const { opponentRecords } = useLeagueSituationalContext(season, true, league);

  const rows: RecentFormRow[] = useMemo(() => {
    if (!teams || !gameLogsByTeam) return [];
    return teams.map((team) => {
      const logs = gameLogsByTeam.get(team.teamId) ?? [];
      const recentLogs = filterGameLogs(logs, { range: { kind: "recent", n: recentN }, includePlayoffs: true }, undefined, undefined, undefined, undefined, league);
      const wins = recentLogs.filter((g) => g.win).length;
      const gamesPlayed = recentLogs.length;
      const ptsSum = recentLogs.reduce((s, g) => s + g.teamScore, 0);
      const oppPtsSum = recentLogs.reduce((s, g) => s + g.opponentScore, 0);
      const possSum = recentLogs.reduce((s, g) => s + g.poss, 0);
      const ptsAvg = safeDiv(ptsSum, gamesPlayed);
      const oppPtsAvg = safeDiv(oppPtsSum, gamesPlayed);
      const ortg = offensiveRating(ptsSum, possSum);
      const drtg = offensiveRating(oppPtsSum, possSum);
      const oppWinPctAvg = computeOpponentWinPctAvg(recentLogs, opponentRecords);
      return {
        team,
        gamesPlayed,
        wins,
        losses: gamesPlayed - wins,
        ptsAvg,
        oppPtsAvg,
        netAvg: ptsAvg - oppPtsAvg,
        ortg,
        drtg,
        netrtg: ortg - drtg,
        oppWinPctAvg,
        streak: currentStreak(logs),
      };
    });
  }, [teams, gameLogsByTeam, opponentRecords, recentN, league]);

  const columns: Column<RecentFormRow>[] = [
    {
      key: "team",
      label: "チーム",
      align: "left",
      sortValue: (r) => teamNameSortValue(r.team.teamId, r.team.teamName),
      render: (r) => (
        <span className="team-name-cell">
          {r.team.teamId !== LEAGUE_TEAM_ID ? <TeamLogo teamId={r.team.teamId} size={20} /> : <LeagueLogo size={20} invertOnDark />}
          <ResponsiveTeamName teamId={r.team.teamId} name={r.team.teamName} />
        </span>
      ),
    },
    { key: "g", label: "G", sortValue: (r) => r.gamesPlayed, format: (r) => String(r.gamesPlayed) },
    {
      key: "record",
      label: "勝敗",
      sortValue: (r) => r.wins - r.losses,
      format: (r) => formatRecord(r.wins, r.losses),
    },
    {
      key: "winPct",
      label: "勝率",
      sortValue: (r) => safeDiv(r.wins, r.wins + r.losses),
      format: (r) => formatWinPct(safeDiv(r.wins, r.wins + r.losses)),
    },
    { key: "pts", label: "平均得点", sortValue: (r) => r.ptsAvg, format: (r) => formatDecimal(r.ptsAvg) },
    { key: "oppPts", label: "平均失点", sortValue: (r) => r.oppPtsAvg, format: (r) => formatDecimal(r.oppPtsAvg) },
    { key: "net", label: "平均得失点", sortValue: (r) => r.netAvg, format: (r) => formatSigned(r.netAvg) },
    { key: "ortg", label: "ORtg", sortValue: (r) => r.ortg, format: (r) => formatDecimal(r.ortg) },
    { key: "drtg", label: "DRtg", sortValue: (r) => r.drtg, format: (r) => formatDecimal(r.drtg) },
    { key: "netrtg", label: "NetRtg", sortValue: (r) => r.netrtg, format: (r) => formatSigned(r.netrtg) },
    {
      key: "oppWinPct",
      label: "対戦相手の加重平均勝率",
      sortValue: (r) => r.oppWinPctAvg ?? -1,
      format: (r) => (r.oppWinPctAvg !== undefined ? formatWinPct(r.oppWinPctAvg) : "-"),
    },
    {
      key: "streak",
      label: "連勝/連敗",
      sortValue: (r) => (r.streak ? (r.streak.type === "win" ? r.streak.count : -r.streak.count) : 0),
      format: (r) => formatTeamStreak(r.streak),
    },
  ];

  if (teamsLoading) return <p className="loading">読み込み中...</p>;
  if (teamsError) return <p className="error-message">{teamsError}</p>;
  if (!teams || teams.length === 0) return <p className="empty-message">データがありません</p>;

  return (
    <div>
      <GlossaryNote
        anchor={GLOSSARY_ANCHORS.recentForm}
        label="直近成績"
        scope={`現行${teams.length}クラブの直近${recentN}試合の成績です（レギュラーシーズン・${postseasonLabel(season)}合算）。`}
      />
      <FilterBar
        simple
        stateKey="teams:recent"
        axes={[
          simpleSelectAxis({
            id: "recentN",
            label: "対象期間",
            options: RECENT_FORM_N_OPTIONS.map((n) => ({ value: String(n), label: `直近${n}試合` })),
            value: String(recentN),
            onChange: (v) => setRecentN(Number(v) as (typeof RECENT_FORM_N_OPTIONS)[number]),
          }),
        ]}
      />
      <ConditionTitle
        title={`${season}シーズン チーム直近成績`}
        conditions={composeLabels(`直近${recentN}試合`, gameTypeLabels("both", season))}
      />
      {gameLogsLoading || !gameLogsByTeam ? (
        <p className="loading">読み込み中...</p>
      ) : (
        <div className="table-scroll">
          <SortableTable
            rowNumbers
            statScope="team"
            columns={columns}
            rows={rows}
            rowKey={(r) => r.team.teamId}
            defaultSortKey="winPct"
            linkTo={(r) => `/teams/${r.team.teamId}`}
          />
        </div>
      )}
    </div>
  );
}

export function TeamsListPage({ season }: { season: string }) {
  return (
    <LeagueLogoSeasonContext.Provider value={season}>
      <TeamsListPageInner season={season} />
    </LeagueLogoSeasonContext.Provider>
  );
}
