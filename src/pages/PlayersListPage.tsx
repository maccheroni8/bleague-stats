import { sortByTeamOrder } from "../lib/teamOrder";
import { SEASON_ADVANCED_COLUMNS_WITH_FTR } from "../lib/ftrColumn";
import { useDropUnavailableHalf } from "../lib/useDropUnavailableHalf";
import { buildSeasonHalves } from "../lib/seasonHalves";
import { groupOfColumn } from "../lib/scoringGroups";
import { teamNameSortValue } from "../lib/teamLabel";
import { formatPlayerTtsSeconds, PLAYER_TTS_FILTER_NOTE, PLAYER_TTS_TAB_LABEL, playerTtsAvg, playerTtsEligible, playerTtsByTeam, playerTtsRanks, playerTtsSeasonTotal, usePlayerTts } from "../lib/playerTts";
import { seasonBoxColumnsFor } from "../lib/playerColumnsView";
import { buildOpponentRecords } from "../lib/opponentStrength";
import { GamesPlayedRatioSlider } from "../components/GamesPlayedRatioSlider";
import { AchievableCheckbox } from "../components/AchievableCheckbox";
import { useAchievableSupport } from "../lib/achievableSupport";
import { ACHIEVABLE_PARAM, useRemainingGames } from "../lib/achievableGames";
import { DEFAULT_MIN_RATIO, DEFAULT_MAX_RATIO, matchesGamesPlayedRatioRange, gamesPlayedRatioPercent, formatGamesPlayedRatio } from "../lib/gamesPlayedRatio";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFoulConditionCleanup, useRookieFilterCleanup, useSeasonFilterCleanup } from "../lib/seasonFilterCleanup";
import { rookieNote, ROOKIE_UNSUPPORTED_REASON, rookieSupportedSeason, useSeasonRookies } from "../lib/rookieFilter";
import { PLAYER_PERIOD_FOUL_REASON, playerPeriodFoulUnavailable } from "../lib/foulColumns";
import { foulColumnsSplit } from "../lib/ruleChange";
import { teamTotalsForPlayedGames } from "../../shared/playedTeamTotals";
import { GLOSSARY_ANCHORS } from "../lib/glossaryAnchors";
import { GlossaryNote } from "../components/GlossaryNote";
import { postseasonLabel } from "../lib/postseasonLabels";
import { Navigate, useLocation } from "react-router-dom";
import { SeasonLink as Link } from "../components/SeasonLink";
import { leagueScopeLabel, useLeague, type League } from "../lib/league";
import { ONE_PLAYERS_TAB_REASONS } from "../lib/leagueAvailability";
import { legacyPlayerRecordsTarget } from "../lib/legacyRecordsUrl";
import {
  fetchDivisionHistory,
  fetchGameSummaries,
  fetchPlayerAwards,
  fetchPlayerCareers,
  fetchPlayerGameLogs,
  fetchPlayers,
  fetchPlayersMaster,
  fetchSchedule,
  fetchTeamGameLogs,
  fetchTeams,
} from "../lib/data";
import { findSituationRow, playedMonths, playerSituationGroupDefs, recentPlayedKeys, situationText, situationValue } from "../lib/playerSituationGroups";
import { leagueBiweekPeriods } from "../lib/biweekSituation";
import { playerTenureScope } from "../lib/playerSituationScope";
import { useJsonData } from "../lib/useJsonData";
import { BOX_CATEGORY_TABS, CATEGORY_LABELS, type BoxCategoryKey } from "../lib/categoryLabels";
import { useYahooPbpCoverage } from "../lib/useSeasonCoverage";
import type {
  GameSummary,
  PlayerAwardsFile,
  PlayerGameLog,
  PlayerMasterEntry,
  PlayerSummary,
  TeamGameLog,
} from "../../shared/types";
import type { PlayerCareerCounts } from "../../shared/types";
import { SortableTable, type Column } from "../components/SortableTable";
import { FilterBar } from "../components/FilterBar";
import {
  classificationAxis,
  rookieAxis,
 
  displayModeAxis,
  gameTypeAxis,
  leagueVenueAxis,
  multiSelectAxis,
  periodAxis,
  simpleSelectAxis,
  situationalAxes,
  type FilterAxis,
} from "../lib/filterAxes";
import { teamDivisionForSeason } from "../../scripts/lib/divisions";
import { divisionPresets, opponentDivisionChoices } from "../lib/divisionGroups";
import { ConditionTitle } from "../components/ConditionTitle";
import { ExportImageButton, type ExportChoice } from "../components/ExportImageButton";
import { PageTitleRow } from "../components/HeaderActions";
import { sortOrderLabel } from "../components/SortMark";
import { waitForSaveRender } from "../lib/saveWait";
import { RuleChangeFootnote } from "../components/RuleChangeFootnote";
import { OnCourtShareNote } from "../components/OnCourtShareNote";
import { OnOffNote } from "../components/OnOffNote";
import { ONOFF_TAB_LABEL, SEASON_ONOFF_COLUMNS, onOffTotalsFromLogs, onOffUnavailableReason } from "../lib/playerOnOffColumns";
import {
  classificationLabels,
  composeLabels,
  displayModeLabels,
  gamesPlayedRatioRangeLabels,
  gameTypeLabels,
  leagueVenueLabels,
  clubSelectionLabels,
  multiSelectLabels,
  SEASON_TOTAL_ONLY_LABELS,
  situationalFilterLabels,
  eligibilityLabels,
  periodLabels,
  periodTitleHead,
  buildExportFilename,
  classTitleLabel,
  classificationConditionLabels,
} from "../lib/conditionLabels";
import {
  MANUAL_BOXSCORE_PERIOD_NOTE,
  OVERTIME_GAMES_NOTE,
  OVERTIME_MIN_GAMES,
  SEASON_PERIOD_OPTIONS,
  shortGamesPeriodNote,
  hasManualBoxscoreSeason,
  hasShortGameSeason,
  overtimeCandidates,
  seasonPeriodOption,
  subsetEligibilityLabel,
  subsetEligibilityReason,
  useSeasonPeriodSources,
} from "../lib/seasonPeriod";
import { isPeriodSelected, isSubsetPeriodValue, periodRowMeetsMinimum, playersListPeriodCtx } from "../lib/playersListPeriod";
import { PeriodIndexFailure } from "../components/PeriodIndexFailure";
import { PlayerPhoto } from "../components/PlayerPhoto";
import { formatDecimal, formatPct, formatPct100, formatSigned } from "../lib/format";
import { astToTovRatio, formatAstToRatio, formatMinutesFromSeconds } from "../lib/boxscoreAggregate";
import { efgPct, eff, safeDiv, tovPct, tsPct } from "../../shared/formulas";
import { teamShortName } from "../../shared/teamNames";
import {
  buildBackToBackStatus,
  buildGameTeamsByScheduleKey,
  buildRecordsBeforeGame,
  ownTeamResolverFromGames,
  computeOpponentWinPctAvg,
  filterGameLogs,
  isDefaultFilter,
  type RecordBeforeGame,
  type SituationalFilter,
} from "../lib/situational";
import {
  type PlayerGroupFilter,
  isRookieFilter,
  rookieKindOf,
  withRookie,
  matchesPositionFilter,
  positionFilterOptions,
  selectedPositionLabels,
  SPLIT_CLASSIFICATION_UNAVAILABLE_REASON,
  splitClassificationBlocked,
} from "../lib/classificationFilter";
import { needsClassificationRecompute, scopedPlayerMatches, scopeLogsByClassification, useClassScopedPlayers } from "../lib/registrationScope";
import { ClassificationNotes } from "../components/ClassificationNotes";
import { shotTypeEntityColumns, sortShotTypeKeys } from "../lib/shotTypeBreakdown";
import { PLAYER_CAREER_TOTAL_DEFS } from "../../shared/playerRecords";
import { filterByGameType } from "../../shared/gameType";
import {
  PlayersFgaShareChart,
  PlayersAssistSelfChart,
  PlayersScoringShareChart,
  playerLogsAssistSource,
  playerLogsFgaShare,
  playerLogsScoringShare,
  type PlayerShareListRow,
} from "../components/PlayerScoringShareCharts";
import { FGA_ORDER_LABELS, type FgaShareOrder } from "../components/FgaCompositionChart";
import { SCORING_ORDER_LABELS, type PointsShareOrder } from "../components/ScoringCompositionChart";
import {
  MIN_GAMES_FOR_PLAYER_RECENT_FORM,
  RECENT_FORM_N_OPTIONS,
  SCORING_SHARE_MIN_MPG,
  SCORING_SHARE_MIN_TOTAL_MIN,
  type PlayerRecentFormRecentN,
} from "../lib/tableThresholds";
import { usePageState } from "../lib/pageStateCache";
import { ASSIST_SELF_ORDER_LABELS, SELF_SHOT_KIND_LABELS, type AssistSelfOrder, type SelfShotKind } from "../lib/selfScoring";
import { choiceNumberParam, clearUrlParams, enumParam, rangeParam, situationalParam, statConditionsParam, stringParam, useUrlState } from "../lib/urlState";
import { VENUE_PARAM, CLUB_PARAM, DISPLAY_MODE_PARAM, GAME_TYPE_PARAM, POSITION_PARAM, PLAYER_GROUP_PARAM, PLAYER_SEASON_PERIOD_PARAM } from "../lib/urlFilterParams";
import { statConditionsBarExtra } from "../components/StatConditionsEditor";
import {
  activeStatConditionKeys,
  buildStatConditionItems,
  DEFAULT_STAT_CONDITIONS,
  filterByStatConditions,
  hasActiveStatConditions,
  mergedStatConditionParts,
  mergedStatConditionsTitle,
  type StatConditionItemDef,
} from "../lib/statConditions";
import {
  CAREER_CONDITION_KEY_PREFIX,
  mapConditionDefs,
  playerCareerConditionDefs,
  playerProfileConditionDefs,
} from "../lib/playerConditionItems";
import { filterPlayersByGamesPlayedRatio } from "../lib/statDefs";
import {
  buildSeasonBoxscoreCtx,
  EMPTY_TEAM_TOTALS,
  SEASON_BOX_TABS,
  SEASON_SCORING_COLUMNS,
  SEASON_TRADITIONAL_COLUMNS,
  countDoubleTripleDoubles,
  sumPlayerGameLogs,
  type SeasonBoxTabKey,
  type SeasonBoxscoreColumn,
  type SeasonBoxscoreCtx,
  type SeasonDisplayMode,
  type TeamSeasonRawTotals,
} from "../lib/playerSeasonBoxscore";
import { ResponsivePlayerName } from "../components/ResponsivePlayerName";
import { PlayerNamePool } from "../components/PlayerNamePool";
import { PlayerSeasonRecords } from "../components/PlayerSeasonRecords";
import { formatLeaguePlayerRecordValue } from "../lib/careerRecords";
import { CareerLeaderCard } from "../components/CareerLeaderCard";
import { ResponsiveTeamName } from "../components/ResponsiveTeamName";
import { TeamChip } from "../components/TeamChip";
import { PLAYER_COUNT_ITEMS, careerRecordRankingUrl } from "../components/CareerRecordRanking";
import { fetchLeaguePlayerCareerTop } from "../lib/data";
import { LeaguePlayerGameRecords } from "../components/LeaguePlayerGameRecords";
import { statJa } from "../lib/statNames";

// 「個人」ページ。「全選手スタッツ」タブ（チーム版の「全チームスタッツ」と同じ考え方）・
// 「歴代記録」タブ（チーム版の「歴代記録」から通算成績部分のみ、ユーザー依頼2026-09-04）・
// 「歴代アワード」タブ（data/player-awards.json、チーム版の「歴代王者」と同じ発想のシーズン軸
// 年表、ユーザー依頼2026-09-04）・「直近成績」タブ（チーム版の「直近成績」と同じ考え方、
// ユーザー依頼2026-09-05）の4タブ構成。「歴代記録」のクラブレコード相当（1試合単位の
// 最高記録）は今回対象外（別途RankingsページのTaskとして進める予定）。

type PlayersOuterTab = "stats" | "records" | "awards" | "recent";

const OUTER_TAB_LABELS: Record<PlayersOuterTab, string> = {
  stats: "全選手スタッツ",
  records: "記録",
  awards: "歴代アワード",
  recent: "直近成績",
};

/**
 * 「記録」タブ（2026-09-27、旧「歴代記録」）。範囲「歴代」は通算成績の歴代順位、「シーズン」は選んだシーズンの選手の1試合の記録。
 * タブの内部のキー（records）は旧名のまま
 */
function PlayerRecordsTab({ season }: { season: string }) {
  const [scope, setScope] = useUrlState(RECORDS_SCOPE_PARAM, "allTime");
  const { search } = useLocation();
  // 記録をランキングへまとめる前の、項目を指す旧URL（ブックマーク等）は、ランキングの同じ項目へ送る（DESIGN.md 196章）
  const legacy = legacyPlayerRecordsTarget(new URLSearchParams(search));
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
      {scope === "allTime" ? <LeaguePlayerRecordsTab /> : <PlayerSeasonRecords defaultSeason={season} />}
    </div>
  );
}

/** シチュエーション（URL sit。「グループ:行」。個人詳細のシチュエーション別成績と同じ場面。設計書521章） */
const PLAYER_SITUATION_PARAM = stringParam("sit", "", (v) => /^\w+:\w+$/.test(v));

export function PlayersListPage({ season }: { season: string }) {
  const league = useLeague();
  const [urlTab, setTab] = useUrlState(PLAYERS_VIEW_PARAM, "stats");
  // B.ONE で見られないタブが URL にあるときは全選手スタッツにする（タブのボタンには理由を出す）
  const tab: PlayersOuterTab = league === "one" && ONE_PLAYERS_TAB_REASONS[urlTab] ? "stats" : urlTab;

  return (
    <div data-design="v2">
      {/* 保存ボタンは見出しの行の右端（全チームスタッツ・ランキング・順位表と同じ。ExportImageButton は HeaderActions でここへ移る） */}
      <PageTitleRow>個人スタッツ</PageTitleRow>
      <div className="tab-bar">
        {(Object.keys(OUTER_TAB_LABELS) as PlayersOuterTab[]).map((t) => (
          <button
            key={t}
            className={`tab-button${tab === t ? " active" : ""}`}
            onClick={() => {
              if (t === tab) return;
              clearUrlParams();
              setTab(t);
            }}
            type="button"
          >
            {OUTER_TAB_LABELS[t]}
          </button>
        ))}
      </div>
      {league === "one" && ONE_PLAYERS_TAB_REASONS[urlTab] && <p className="standings-tab-note">{ONE_PLAYERS_TAB_REASONS[urlTab]}</p>}
      {/* 全選手スタッツはシーズンごとに作り直す（key）。作り直さないと、新しいシーズンの選手一覧を読み込む前の古い一覧（useJsonData は読み込み中も
          前の値を持つ）で新しいシーズンの試合ログを取りに行って「取得済み」の印を付け、そのあと選手一覧が替わって取得が取り消されるため、「読み込み中」のまま止まる */}
      {tab === "stats" ? (
        <AllPlayersStatsTab key={`${league}-${season}`} season={season} league={league} />
      ) : tab === "records" ? (
        <PlayerRecordsTab season={season} />
      ) : tab === "awards" ? (
        <PlayerAwardsTimelineTab />
      ) : (
        <PlayerRecentFormTab season={season} league={league} />
      )}
    </div>
  );
}

// 「全選手スタッツ」タブ。チーム版の「全チームスタッツ」（TeamsListPage.tsx）と同じ考え方で
// 「個人」ページを統合したもの（ユーザー依頼、2026-09-04）。
//
// チーム版との違い（依頼で明示されたスコープ）:
// - カテゴリタブはトラディショナル/アドバンスド/Misc/スコアリング/シューティングの5つ
//   （個人には無関係な「強制ターンオーバー」は対象外）
// - 自チーム/opp/+/-トグルは実装しない（個人版では不要）
// - 選手名の左に写真、チーム名は略称表記
// - 出場試合率（所属チームの試合数に対する出場試合数の割合）で絞り込む範囲スライダーを
//   設置し、デフォルトは60%以上
// - 初期表示はPTS降順の上位50人（PAGE_SIZE）。「もっと見る」で同じ人数ずつ表示人数を増やす。列ヘッダークリックでの
//   ソートは常にフィルタ後の全選手が対象（SortableTable.tsxのlimitプロパティ、2026-09-04追加。
//   全選手を先にソートしてから先頭N件だけ描画する設計にしたため、「もっと見る」を押さなくても
//   正しい全選手中の順位で並び替えられる）
//
// データソース:
// - トラディショナル/アドバンスド/シューティング: fetchPlayers(season)で一括取得済みの
//   PlayerSummary（totals/perGame/shooting/advanced/shotTypes）だけで完結し、追加の
//   通信は発生しない
// - Misc/スコアリング: PlayerSummaryにはPlayByPlays由来の項目（PITP・DUNK・被アシスト内訳等）が
//   無いため、これらのタブを初めて開いたときに全選手分のplayer-games/{playerId}.jsonを
//   まとめて取得し、個人詳細ページ「シーズン別成績」等と同じsumPlayerGameLogs/
//   buildSeasonBoxscoreCtx/SEASON_MISC_COLUMNS/SEASON_SCORING_COLUMNSをそのまま再利用する
//   （表示件数に関わらず常に全選手分を取得するため、「もっと見る」で表示人数を増やしても
//   追加の通信は発生しない）。スコアリングタブの%-share系（%PTS等）の分母は、移籍選手も
//   直近所属チームで近似する既存方針（PPP実装時と同じ）を踏襲し、fetchTeams(season)で
//   一括取得済みのteams.jsonのシーズン合計値をそのまま使う（26チーム分のteam-games
//   個別取得はしない）

type PlayersPageTab = SeasonBoxTabKey | "shooting" | "scoringComposition" | "onoff" | "tts";

interface PlayerRow {
  /** 表のシーズン（名前の右のルーキーの印を、このシーズンで判定する。DESIGN.md 217-3章） */
  season: string;
  player: PlayerSummary;
  ctx?: SeasonBoxscoreCtx;
  /** DD2・TD3・PTS10（絞り込み中は、絞り込んだ試合のうち出場した試合から数える。個人詳細と同じ数え方）。無ければシーズンの値（players.json） */
  ddtd?: { dd: number; td: number; p10: number } | null;
  /** 区間（Q別・前後半・延長・クラッチタイム）を選んでいるときは true。DD2・TD3・PTS10 は試合全体でしか判定できないので「-」 */
  periodRow?: boolean;
  /** シチュエーションを選んでいるとき: その場面で出場した試合数（出場率の上限100%に合わせ、分母まで）と、今のチームのその場面の全試合数（掲載基準・出場率の列。設計書522章） */
  situationGames?: { games: number; teamGames: number };
}

/** DD2・TD3・PTS10 の列。平均／合計に関わらず回数（個人詳細のシーズン別成績と同じ値） */
function doubleDigitColumns(): Column<PlayerRow>[] {
  const dd = (r: PlayerRow) => r.ddtd?.dd ?? r.player.totals.doubleDoubles ?? 0;
  const td = (r: PlayerRow) => r.ddtd?.td ?? r.player.totals.tripleDoubles ?? 0;
  const p10 = (r: PlayerRow): number | undefined => r.ddtd?.p10 ?? r.player.totals.points10Games;
  return [
    { key: "dd2", label: "DD2", sortValue: (r) => (r.periodRow ? -1 : dd(r)), format: (r) => (r.periodRow ? "-" : String(dd(r))) },
    { key: "td3", label: "TD3", sortValue: (r) => (r.periodRow ? -1 : td(r)), format: (r) => (r.periodRow ? "-" : String(td(r))) },
    // 二桁得点試合（PTS10）。players.json に値の無い古いデータは「-」（0回にしない）
    { key: "pts10", label: "PTS10", sortValue: (r) => (r.periodRow ? -1 : p10(r) ?? -1), format: (r) => (r.periodRow || p10(r) === undefined ? "-" : String(p10(r))) },
  ];
}

// チーム版「全チームスタッツ」（TeamsListPage.tsx）と同じ仕組みの平均/合計トグル
// （ユーザー依頼、2026-09-04）。ctxベースの列（buildCtxColumns経由）は
// playerSeasonBoxscore.tsのSeasonDisplayMode/col.value(ctx, mode)がそのまま対応しているため、
// このmodeをそのまま渡すだけでよい。fast path（PlayerSummary直接参照）側はscaledValue()で
// 生の合計値を試合数で割るかどうかを切り替える

function scaledValue(total: number, games: number, mode: SeasonDisplayMode): number {
  return mode === "total" ? total : safeDiv(total, games);
}

const nameColumn: Column<PlayerRow> = {
  key: "name",
  label: "選手",
  align: "left",
  sortValue: (r) => r.player.name,
  render: (r) => (
    <span className="player-cell">
      <PlayerPhoto playerId={r.player.playerId} size={44} className="player-cell-photo player-cell-photo-lg" season={r.season} teamId={r.player.teamId} />
      <span className="player-cell-name">
        <ResponsivePlayerName name={r.player.name} />
      </span>
    </span>
  ),
};

const teamColumn: Column<PlayerRow> = {
  key: "team",
  label: "チーム",
  align: "left",
  sortValue: (r) => teamNameSortValue(r.player.teamId, r.player.teamName),
  format: (r) => teamShortName(r.player.teamId, r.player.teamName),
  // 保存画像だけチームの色で塗る（TeamChip）
  render: (r) => <TeamChip teamId={r.player.teamId}>{teamShortName(r.player.teamId, r.player.teamName)}</TeamChip>,
};

const gamesColumn: Column<PlayerRow> = {
  key: "g",
  label: "G",
  sortValue: (r) => r.player.gamesPlayed,
  format: (r) => String(r.player.gamesPlayed),
};

const gamesStartedColumn: Column<PlayerRow> = {
  key: "gs",
  label: "GS",
  sortValue: (r) => r.player.gamesStarted,
  format: (r) => String(r.player.gamesStarted),
};

function buildMinColumn(mode: SeasonDisplayMode): Column<PlayerRow> {
  return {
    key: "min",
    label: "MIN",
    sortValue: (r) => scaledValue(r.player.totals.min, r.player.gamesPlayed, mode),
    format: (r) => formatMinutesFromSeconds(Math.round(scaledValue(r.player.totals.min, r.player.gamesPlayed, mode) * 60)),
  };
}

function buildPtsColumn(mode: SeasonDisplayMode): Column<PlayerRow> {
  return {
    key: "pts",
    label: "PTS",
    sortValue: (r) => scaledValue(r.player.totals.pts, r.player.gamesPlayed, mode),
    format: (r) => formatDecimal(scaledValue(r.player.totals.pts, r.player.gamesPlayed, mode), mode === "total" ? 0 : 2),
  };
}

// 登録区分・身長・体重は絞り込みフィルタとしては使うが、一覧の列としては全カテゴリタブとも
// 表示しない（ユーザー依頼、2026-09-04）
const LEADING_COLUMNS: Column<PlayerRow>[] = [nameColumn, teamColumn, gamesColumn, gamesStartedColumn];

// シチュエーション別フィルタ選択時（ctxベースの列に切り替わる）用の先頭列。G/MIN/PTSは
// SEASON_*_COLUMNS自体が既に含んでいるため、ここでは選手名・チームのみ持つ
const LEADING_COLUMNS_MINIMAL: Column<PlayerRow>[] = [nameColumn, teamColumn];

/**
 * playerSeasonBoxscore.tsのSeasonBoxscoreColumn（ctx.raw/ctx.scaledベース）を、この一覧の
 * Column<PlayerRow>にそのまま変換する。個人詳細ページの「シーズン別成績」「シチュエーション別
 * 成績」と同じ列定義を再利用することで、シチュエーション別フィルタ選択時も表示項目の意味が
 * 揃う（DESIGN.md参照）。modeはSeasonBoxscoreColumn.value/format自体が既に対応済みの
 * SeasonDisplayMode（total/perGame/per30）をそのまま渡すだけでよい
 */
function buildCtxColumns(cols: SeasonBoxscoreColumn[], mode: SeasonDisplayMode): Column<PlayerRow>[] {
  return [
    ...LEADING_COLUMNS_MINIMAL,
    ...cols.map((col) => ({
      key: col.key,
      label: col.label,
      group: groupOfColumn(col),
      sortValue: (r: PlayerRow) => (r.ctx ? col.value(r.ctx, mode) : 0),
      format: (r: PlayerRow) => (r.ctx ? col.format(r.ctx, mode) : "-"),
    })),
  ];
}

// カウント系（絞り込み後の生合計値を渡し、mode（平均/合計）に応じてscaledValue()で
// 試合数で割るかどうかを切り替える。チーム版「全チームスタッツ」のcountColumnと同じ方式）
function countColumn(key: string, label: string, pickTotal: (p: PlayerSummary) => number, mode: SeasonDisplayMode): Column<PlayerRow> {
  return {
    key,
    label,
    sortValue: (r) => scaledValue(pickTotal(r.player), r.player.gamesPlayed, mode),
    format: (r) => formatDecimal(scaledValue(pickTotal(r.player), r.player.gamesPlayed, mode), mode === "total" ? 0 : 2),
  };
}

function pctColumn(key: string, label: string, pick: (p: PlayerSummary) => number): Column<PlayerRow> {
  return { key, label, sortValue: (r) => pick(r.player), format: (r) => formatPct(pick(r.player)) };
}

/** modeに関わらず値が変わらない列（率・比率系）はcountColumnを使わずそのまま返す */
function plusMinusColumn(mode: SeasonDisplayMode): Column<PlayerRow> {
  return {
    key: "plusminus",
    label: "+/-",
    sortValue: (r) => scaledValue(r.player.totals.plusMinus, r.player.gamesPlayed, mode),
    format: (r) => formatSigned(scaledValue(r.player.totals.plusMinus, r.player.gamesPlayed, mode), mode === "total" ? 0 : 2),
  };
}

// トラディショナル/アドバンスドはPlayerSummaryのみで完結する（追加の通信なし）。
// 列構成・ラベルはplayerSeasonBoxscore.tsのSEASON_TRADITIONAL_COLUMNS/SEASON_ADVANCED_COLUMNSを
// 踏襲しているが、値の出所はPlayerGameLogの積み上げ（ctx）ではなくPlayerSummaryの既存集計値
// （シーズン平均）をそのまま使う。ORtg/DRtg/NetRtg/PACE/POSSは、リーグ全選手分を正確に出すには
// 選手ごとのplayer-gamesとチームごとのteam-games（相手チーム分含む）が必要で通信量が
// 大きくなりすぎるため、advanced.individualOrtg（季集計済みの正確な値）から求まるORtgのみ
// 含め、DRtg/NetRtg/PACE/POSSはこの一覧には含めていない。平均/合計トグル
// はカウント系の列のみ対象（率・比率・レート系の列はmodeに関わらず同じ値のまま）
function buildTraditionalColumns(mode: SeasonDisplayMode): Column<PlayerRow>[] {
  return [
    ...LEADING_COLUMNS,
    buildMinColumn(mode),
    buildPtsColumn(mode),
    countColumn("fgm", "FGM", (p) => p.totals.fgm, mode),
    countColumn("fga", "FGA", (p) => p.totals.fga, mode),
    pctColumn("fgpct", "FG%", (p) => p.shooting.fgPct),
    countColumn("2pm", "2PM", (p) => p.totals.fgm - p.totals.tpm, mode),
    countColumn("2pa", "2PA", (p) => p.totals.fga - p.totals.tpa, mode),
    pctColumn("2ppct", "2P%", (p) => p.shooting.pt2Pct),
    countColumn("3pm", "3PM", (p) => p.totals.tpm, mode),
    countColumn("3pa", "3PA", (p) => p.totals.tpa, mode),
    pctColumn("3ppct", "3P%", (p) => p.shooting.tpPct),
    countColumn("ftm", "FTM", (p) => p.totals.ftm, mode),
    countColumn("fta", "FTA", (p) => p.totals.fta, mode),
    pctColumn("ftpct", "FT%", (p) => p.shooting.ftPct),
    countColumn("or", "OR", (p) => p.totals.oreb, mode),
    countColumn("dr", "DR", (p) => p.totals.dreb, mode),
    countColumn("tr", "TR", (p) => p.totals.reb, mode),
    countColumn("ast", "AST", (p) => p.totals.ast, mode),
    countColumn("tov", "TOV", (p) => p.totals.tov, mode),
    {
      key: "asttov",
      label: "AST/TOV",
      sortValue: (r) => astToTovRatio(r.player.totals.ast, r.player.totals.tov),
      format: (r) => formatAstToRatio(r.player.totals.ast, r.player.totals.tov),
    },
    countColumn("stl", "STL", (p) => p.totals.stl, mode),
    countColumn("blk", "BLK", (p) => p.totals.blk, mode),
    countColumn("stocks", "STOCKS", (p) => p.totals.stl + p.totals.blk, mode),
    countColumn("bsr", "BSR", (p) => p.totals.blockedAgainst, mode),
    countColumn("f", "F", (p) => p.totals.pf, mode),
    countColumn("fd", "FD", (p) => p.totals.foulsDrawn, mode),
    // EFFはeff()の式自体が線形（試合数で割るだけ）のため、p.advanced.eff（1試合あたり）に
    // gamesPlayedを掛け戻した値をcountColumnに渡せば、mode="total"でシーズン合計EFFに、
    // mode="perGame"で元のeff()の値に正しく一致する
    countColumn("eff", "EFF", (p) => p.advanced.eff * p.gamesPlayed, mode),
    plusMinusColumn(mode),
    ...doubleDigitColumns(),
  ];
}

function buildAdvancedColumns(mode: SeasonDisplayMode): Column<PlayerRow>[] {
  return [
    ...LEADING_COLUMNS,
    buildMinColumn(mode),
    buildPtsColumn(mode),
    {
      key: "usg",
      label: "USG%",
      sortValue: (r) => r.player.advanced.usagePct,
      format: (r) => formatPct100(r.player.advanced.usagePct),
    },
    {
      key: "tovpct",
      label: "TOV%",
      sortValue: (r) => tovPct(r.player.totals.tov, r.player.totals.fga, r.player.totals.fta),
      format: (r) => formatPct100(tovPct(r.player.totals.tov, r.player.totals.fga, r.player.totals.fta)),
    },
    pctColumn("efg", "eFG%", (p) => p.shooting.efgPct),
    pctColumn("ts", "TS%", (p) => p.shooting.tsPct),
    pctColumn("ftr", "FTR", (p) => p.shooting.ftRate),
    // PPP（339章: FTR と PPS の間）。分母が0なら「-」で、並べ替えは最後（NaN）。絞り込み中は表から消える（PER と同じ）
    {
      key: "ppp",
      label: "PPP",
      sortValue: (r) => r.player.advanced.ppp ?? Number.NaN,
      format: (r) => (r.player.advanced.ppp !== undefined ? formatDecimal(r.player.advanced.ppp, 2) : "-"),
    },
    {
      key: "pps",
      label: "PPS",
      sortValue: (r) => safeDiv(r.player.totals.pts, r.player.totals.fga),
      format: (r) => formatDecimal(safeDiv(r.player.totals.pts, r.player.totals.fga), 2),
    },
    // PERはリーグ全体を出場時間で加重平均して正規化したレート指標のため、mode（平均/合計）に
    // 関わらず値は変わらない
    {
      key: "per",
      label: "PER",
      sortValue: (r) => r.player.advanced.per,
      format: (r) => formatDecimal(r.player.advanced.per),
    },
    // ORtg・DRtg・NetRtg（Dean Oliver方式）。出せない選手（出場4分未満・DRtgを持たない古いデータ）は「-」で、
    // 並べ替えの値を NaN にして、昇順・降順どちらでも最後に並べる（「-」が DRtg の良い順に入らない）
    {
      key: "ortg",
      label: "ORtg",
      sortValue: (r) => individualOrtgOf(r) ?? Number.NaN,
      format: (r) => {
        const v = individualOrtgOf(r);
        return v !== undefined ? formatDecimal(v) : "-";
      },
    },
    {
      key: "drtg",
      label: "DRtg",
      sortValue: (r) => r.player.advanced.individualDrtg ?? Number.NaN,
      format: (r) => {
        const v = r.player.advanced.individualDrtg;
        return v !== undefined ? formatDecimal(v) : "-";
      },
      higherIsBetter: false,
    },
    {
      key: "netrtg",
      label: "NetRtg",
      sortValue: (r) => individualNetRtgOf(r) ?? Number.NaN,
      format: (r) => {
        const v = individualNetRtgOf(r);
        return v !== undefined ? formatSigned(v) : "-";
      },
    },
  ];
}

/** 個人ORtg（players.json の individualOrtg。丸めない） */
function individualOrtgOf(r: PlayerRow): number | undefined {
  return r.player.advanced.individualOrtg;
}

/** 個人NetRtg＝丸める前の ORtg − DRtg（保存しない）。どちらかが無ければ undefined */
function individualNetRtgOf(r: PlayerRow): number | undefined {
  const ortg = individualOrtgOf(r);
  const drtg = r.player.advanced.individualDrtg;
  return ortg !== undefined && drtg !== undefined ? ortg - drtg : undefined;
}

const TAB_LABELS: { key: PlayersPageTab; label: string }[] = [
  ...SEASON_BOX_TABS,
  { key: "shooting", label: CATEGORY_LABELS.shooting },
  { key: "scoringComposition", label: CATEGORY_LABELS.scoringComposition },
  { key: "onoff", label: ONOFF_TAB_LABEL },
  { key: "tts", label: PLAYER_TTS_TAB_LABEL },
];

const DEFAULT_SORT: Record<PlayersPageTab, { key: string; dir: "asc" | "desc" }> = {
  traditional: { key: "pts", dir: "desc" },
  advanced: { key: "pts", dir: "desc" },
  misc: { key: "pts", dir: "desc" },
  scoring: { key: "pts", dir: "desc" },
  shooting: { key: "name", dir: "asc" },
  scoringComposition: { key: "pts", dir: "desc" },
  onoff: { key: "onoffnetrtg", dir: "desc" },
  tts: { key: "ptts", dir: "asc" },
};

const PAGE_SIZE = 50;
/** Scoring % の3つのグラフ（保存は1グラフ1枚。設計書469章） */
const PLAYER_SHARE_GRAPHS = [
  { key: "score", name: "得点構成" },
  { key: "fga", name: "FG試投構成" },
  { key: "assist", name: "アシストの有無" },
] as const;

const DEFAULT_SITUATIONAL_FILTER: SituationalFilter = { range: { kind: "all" } };

function matchesTeamFilter(p: PlayerSummary, selected: Set<string>): boolean {
  return selected.size === 0 || selected.has(p.teamId);
}

/**
 * 個人一覧のスタッツの条件に選べる項目（DESIGN.md 162章）。今のタブに限らず、Traditional〜Scoring・Shooting・Profile・Career から選べる。
 * Traditional〜Scoring は表と同じ列（絞り込みの有無で列の作り方が変わるのも表と同じ）。PER・PPP は表でもシーズン通算の値
 */
const SEASON_ONLY_KEYS = new Set(["per", "ppp"]);

function playerListTabColumns(tab: BoxCategoryKey, mode: SeasonDisplayMode, filterActive: boolean, foulSplit: boolean): Column<PlayerRow>[] {
  const cols =
    tab === "traditional"
      ? filterActive
        ? [...buildCtxColumns(SEASON_TRADITIONAL_COLUMNS, mode), ...doubleDigitColumns()]
        : buildTraditionalColumns(mode)
      : tab === "advanced"
        ? filterActive
          ? buildCtxColumns(SEASON_ADVANCED_COLUMNS_WITH_FTR, mode)
          : buildAdvancedColumns(mode)
        : tab === "misc"
          ? buildCtxColumns(seasonBoxColumnsFor("misc", foulSplit), mode)
          : buildCtxColumns(SEASON_SCORING_COLUMNS, mode);
  return cols.filter((c) => c.key !== "name" && c.key !== "team");
}

/** Misc・Scoring のタブにしかない項目（選手の試合ログの読み込みが要る） */
function playerListKeysNeedingLogs(filterActive: boolean, foulSplit: boolean): Set<string> {
  const light = new Set(
    (["traditional", "advanced"] as const).flatMap((t) => playerListTabColumns(t, "perGame", filterActive, foulSplit).map((c) => c.key)),
  );
  return new Set(
    (["misc", "scoring"] as const).flatMap((t) => playerListTabColumns(t, "perGame", filterActive, foulSplit).map((c) => c.key)).filter((k) => !light.has(k)),
  );
}

function buildPlayerListConditionDefs(opts: {
  mode: SeasonDisplayMode;
  filterActive: boolean;
  shotTypeKeys: string[];
  season: string;
  careerOf: (p: PlayerSummary) => PlayerCareerCounts | undefined;
  league: League;
  /** Q別・前後半・延長・クラッチタイムを選んでいる */
  periodActive: boolean;
}): StatConditionItemDef<PlayerRow>[] {
  const { mode, filterActive, shotTypeKeys, season, careerOf, league, periodActive } = opts;
  const foulSplit = foulColumnsSplit([season]);
  const otherMode: SeasonDisplayMode = mode === "total" ? "perGame" : "total";
  const text = (c: Column<PlayerRow>, r: PlayerRow) => (c.format ? c.format(r) : String(c.sortValue(r)));
  const defs: StatConditionItemDef<PlayerRow>[] = [];
  for (const tab of BOX_CATEGORY_TABS) {
    const cols = playerListTabColumns(tab.key, mode, filterActive, foulSplit);
    const others = playerListTabColumns(tab.key, otherMode, filterActive, foulSplit);
    // 絞り込み中は表から消える PER・PPP 等（シーズン通算の値だけの列）も選べるようにする
    const seasonCols =
      filterActive && (tab.key === "traditional" || tab.key === "advanced")
        ? playerListTabColumns(tab.key, mode, false, foulSplit).filter((c) => !cols.some((x) => x.key === c.key))
        : [];
    for (const c of cols) {
      const other = others.find((o) => o.key === c.key);
      defs.push({
        key: c.key,
        label: c.label,
        group: tab.label,
        display: (r) => text(c, r),
        displayOther: other ? (r) => text(other, r) : undefined,
        seasonTotal: SEASON_ONLY_KEYS.has(c.key),
        disabledReason: playerPeriodFoulUnavailable(c.key, periodActive) ? PLAYER_PERIOD_FOUL_REASON : undefined,
      });
    }
    for (const c of seasonCols) {
      defs.push({ key: c.key, label: c.label, group: tab.label, display: (r) => text(c, r), seasonTotal: true });
    }
  }
  const shootMode = mode === "total" ? "total" : "perGame";
  const shooting = shotTypeEntityColumns<PlayerRow>(shotTypeKeys, (r) => r.player.shotTypes, shootMode, (r) => r.player.gamesPlayed);
  const shootingOther = shotTypeEntityColumns<PlayerRow>(
    shotTypeKeys,
    (r) => r.player.shotTypes,
    shootMode === "total" ? "perGame" : "total",
    (r) => r.player.gamesPlayed,
  );
  shooting.forEach((c, i) => {
    const other = shootingOther[i];
    defs.push({
      key: c.key,
      label: c.label,
      group: CATEGORY_LABELS.shooting,
      display: (r) => text(c, r),
      displayOther: other ? (r) => text(other, r) : undefined,
      seasonTotal: true,
    });
  });
  const pick = (r: PlayerRow) => r.player;
  defs.push(
    ...mapConditionDefs(playerProfileConditionDefs(season), pick),
    // 通算の項目はそのリーグの通算成績（player-careers.json。B.ONE は旧B2＋B.ONE）から出す
    ...mapConditionDefs(playerCareerConditionDefs(careerOf), pick),
  );
  return defs;
}

/**
 * 個人一覧のURLのキー（DESIGN.md 163章）。view＝ページのタブ、tab＝全選手スタッツのカテゴリ、gp＝出場試合率、
 * scope＝記録の範囲、venue・stat＝歴代の記録の会場・項目、n＝直近成績の試合数
 */
const RECORDS_SCOPE_PARAM = enumParam<"allTime" | "season">("scope", ["allTime", "season"], "allTime", { allTime: "all" });
const RECENT_N_PARAM = choiceNumberParam<PlayerRecentFormRecentN>("n", RECENT_FORM_N_OPTIONS, 5);
const PLAYERS_VIEW_PARAM = enumParam<PlayersOuterTab>("view", ["stats", "records", "awards", "recent"], "stats");
const PLAYERS_TAB_PARAM = enumParam<PlayersPageTab>(
  "tab",
  ["traditional", "advanced", "misc", "scoring", "shooting", "scoringComposition", "onoff", "tts"],
  "traditional",
  { traditional: "trad", advanced: "adv", shooting: "shoot", scoringComposition: "share" },
);
const DEFAULT_RATIO_RANGE: [number, number] = [DEFAULT_MIN_RATIO, DEFAULT_MAX_RATIO];
const GAMES_RATIO_PARAM = rangeParam("gp", DEFAULT_RATIO_RANGE, [0, 100]);
const EMPTY_LIST: string[] = [];

function AllPlayersStatsTab({ season, league }: { season: string; league: League }) {
  const { data: players, loading: playersLoading, error: playersError } = useJsonData(() => fetchPlayers(season, league), [season, league]);
  const { data: teams } = useJsonData(() => fetchTeams(season, league), [season, league]);
  // スポーツナビの記録は B.PREMIER だけ
  const { supported: premierYahooPbpSupported } = useYahooPbpCoverage(season);
  const yahooPbpSupported = league === "premier" && premierYahooPbpSupported;
  // シチュエーション別フィルタ（地区・対勝率別）用。いずれもシーズン非依存/軽量なため
  // タブの開閉に関わらず常に取得する（チーム詳細ページ・個人詳細ページと同じ方針）
  const { data: divisionHistory } = useJsonData(() => fetchDivisionHistory(), []);
  const { data: gameSummaries } = useJsonData(() => fetchGameSummaries(season, league), [season, league]);
  // 最新勝率（teams.json）も添える（設計書450章）
  const { data: situationSchedule } = useJsonData(() => fetchSchedule(season, league).catch(() => null), [season, league], { discardStale: true });
  const opponentRecords = useMemo(
    () =>
      gameSummaries
        ? buildOpponentRecords(gameSummaries, teams, situationSchedule ? buildSeasonHalves(season, league, gameSummaries, situationSchedule.resultOnlyGames) : undefined)
        : undefined,
    [gameSummaries, teams, situationSchedule, season, league],
  );
  // 対戦地区の「同地区/他地区」用。試合ごとの自チーム（シーズン内移籍対応）を日程から引く
  const ownTeamOf = useMemo(
    () => ownTeamResolverFromGames(gameSummaries ? buildGameTeamsByScheduleKey(gameSummaries) : undefined),
    [gameSummaries],
  );
  // シチュエーション（個人詳細の「シチュエーション別成績」と同じ場面・同じ数え方。場面の一覧は playerSituationGroups.ts。設計書521章）。
  // 連戦は試合の概要、バイウィークは日程（約10KB。条件別順位表と同じ区切り）から作る
  const situationBackToBack = useMemo(() => (gameSummaries ? buildBackToBackStatus(gameSummaries) : undefined), [gameSummaries]);
  const situationBiweekPeriods = useMemo(() => leagueBiweekPeriods(gameSummaries, situationSchedule), [gameSummaries, situationSchedule]);

  // タブ・フィルタはURLのクエリに持つ（DESIGN.md 163章）。変えても履歴は増やさず、別のページから戻るとURLから元に戻る。
  // シーズンを変えても残す
  const [tab, setTab] = useUrlState(PLAYERS_TAB_PARAM, "traditional");
  const [displayMode, setDisplayMode] = useUrlState(DISPLAY_MODE_PARAM, "perGame");
  const [ratioRange, setRatioRange] = useUrlState(GAMES_RATIO_PARAM, DEFAULT_RATIO_RANGE);
  const [minRatio, maxRatio] = ratioRange;
  const setRatio = (mn: number, mx: number) => setRatioRange([mn, mx]);
  // 出場試合率の下限を「◯%以上達成可能」で判定する（ランキングと同じ。URL `ach=1`・初期はチェックなし・B.ONE は日程がそろうまで出さない）
  const [urlAchievable, setAchievable] = useUrlState(ACHIEVABLE_PARAM, false);
  const achievableSupported = useAchievableSupport(season, league);
  const achievableUrl = urlAchievable && achievableSupported;
  const { remainingByTeam: remainingByTeamRaw } = useRemainingGames(season, league, achievableUrl);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  // ---- 保存の窓（全チームスタッツと同じ形。タブをチェックで選んで1タブ1枚。Scoring % はグラフ1つで1枚）----
  // 保存の間だけ画面のタブ（と Scoring % のグラフ）を切り替え、描き終わったら保存し、終わったら元のタブ・位置に戻す
  const saveRef = useRef<HTMLDivElement>(null);
  const [savePart, setSavePart] = useState<string | null>(null);
  /** 保存画像に載せる人数（null＝画面と同じ）。画面の表は変わらない */
  const [saveRows, setSaveRows] = useState<number | null>(null);
  const saveOriginalRef = useRef<{ tab: PlayersPageTab; scrollY: number } | null>(null);
  /** 保存の途中か（Scoring % のグラフは画面の枠の幅を測って描くので、保存の間だけ枠を画像と同じ幅にして、スマホ幅からでも PC 幅と同じ画像にする） */
  const [saving, setSaving] = useState(false);
  // 表の並び順（保存画像のサブタイトルに出す。どのタブの並びかも持ち、タブを替えたら古い並びは出さない）
  const [sortInfo, setSortInfo] = useState<{ tab: string; text: string }>({ tab: "", text: "" });
  const saveFilenameRef = useRef("");

  // 登録区分（全選手・日本人・外国籍/帰化/アジア）と、4つ目の「ルーキー」（cls=rookie。DESIGN.md 217章）。ルーキーを選べないシーズン（2016-17）では「全選手」として扱う
  const [groupFilter, setGroupFilter] = useUrlState(PLAYER_GROUP_PARAM, "all");
  const rookieSupported = rookieSupportedSeason(season);
  const classificationFilter: PlayerGroupFilter = isRookieFilter(groupFilter) && !rookieSupported ? withRookie(groupFilter, false) : groupFilter;
  const rookieActive = isRookieFilter(classificationFilter);
  const rookies = useSeasonRookies(season, rookieActive, league, rookieKindOf(classificationFilter) ?? "rookie");
  useRookieFilterCleanup(season, groupFilter, () => setGroupFilter(withRookie(groupFilter, false)));
  // 2025-26 以前で外国籍・帰化・アジア特別枠を選んでいるときは、表の代わりに理由を出す（DESIGN.md 298章）
  const classBlocked = splitClassificationBlocked(classificationFilter, season);
  // 登録区分を選んだときは、シーズンの途中で区分が変わった選手を、その区分で出場した試合だけの値にする（DESIGN.md 298章）
  const classScope = useClassScopedPlayers(season, league, players, classificationFilter);
  const scopedPlayers = classScope.players;
  // 途中で区分が変わった選手がいるときは、試合ログから足し直す経路（条件で絞ったときと同じ）で表を作る
  const classRecompute = needsClassificationRecompute(players ?? [], classificationFilter, classScope.changed);
  const groupOk = (p: PlayerSummary) =>
    (!rookieActive || (rookies.ids !== null && rookies.ids.has(p.playerId))) && scopedPlayerMatches(p, classificationFilter, classScope.changed);
  /** 試合ログ（途中で区分が変わった選手は、選んだ区分の試合だけ） */
  const classLogs = (map: Map<string, PlayerGameLog[]>, id: string) => scopeLogsByClassification(map.get(id) ?? [], id, classificationFilter, classScope.changed);
  const [clubList, setClubList] = useUrlState(CLUB_PARAM, EMPTY_LIST);
  const [positionList, setPositionList] = useUrlState(POSITION_PARAM, EMPTY_LIST);
  const teamFilter = useMemo(() => new Set(clubList), [clubList]);
  const positionFilter = useMemo(() => new Set(positionList), [positionList]);
  // 選択肢: 登録どおり（そのシーズンに実際にある PG・PG/SG 等。DESIGN.md 171章）
  const positionOptions = useMemo(() => positionFilterOptions(players, positionList), [players, positionList]);
  const [situationalFilter, setSituationalFilter] = useUrlState(situationalParam, DEFAULT_SITUATIONAL_FILTER);
  // 試合種別（レギュラー/プレーオフ/合算）。従来はシチュエーション別フィルタ内の2値（レギュラーのみ/
  // +プレーオフ）だったが、他ページと同じ3値に揃えた（DESIGN.md 105章）
  const [gameType, setGameType] = useUrlState(GAME_TYPE_PARAM, "regular");
  // シチュエーション（URL sit＝「グループ:行」。"" は選ばない）。選択欄の一覧（月はリーグの試合がある月。直近N試合・連戦の所属チームは選手ごとに下で決め直す）
  const [situationRaw, setSituation] = useUrlState(PLAYER_SITUATION_PARAM, "");
  const situationGroups = useMemo(
    () =>
      playerSituationGroupDefs({
        season,
        league,
        divisionHistory,
        opponentRecords,
        backToBack: situationBackToBack,
        monthsWithData: new Set((gameSummaries ?? []).filter((g) => g.gameEndedFlg).map((g) => Number(g.date.slice(5, 7)))),
        recentKeys: new Map(),
        ownTeamOf: () => undefined,
        biweekPeriods: situationBiweekPeriods,
      }).filter((g) => g.rows.length > 0),
    [season, league, divisionHistory, opponentRecords, situationBackToBack, gameSummaries, situationBiweekPeriods],
  );
  // シューティング・得点構成のタブでは場面を使わない（URL に残っていても無視する）
  const situationFound = tab !== "shooting" && tab !== "scoringComposition" ? findSituationRow(situationGroups, situationRaw) : null;
  const situationActive = situationRaw !== "" && tab !== "shooting" && tab !== "scoringComposition";
  const situationLabel = situationFound ? situationText(situationFound.group, situationFound.row) : null;
  /**
   * 場面で絞る: 個人詳細と同じ一覧・判定を、この選手の試合（試合区分・詳細フィルタで絞ったあと）で作り直して当てる（直近N試合はこの選手の出場した試合の最後のN試合）。
   * 掲載基準（出場率）の分母に、今のチーム（対象の試合の中で最後に所属したチーム）の全試合のうち、
   * 試合区分・詳細フィルタ・場面に当てはまる試合の数を返す（設計書522章）
   */
  // 前半戦・後半戦も、場面・バイウィークの区間と同じく、出場率の分母を「その区間のチームの試合」にする（561章）
  const halfRange = situationalFilter.range.kind === "half" && tab !== "shooting" && tab !== "scoringComposition" ? situationalFilter.range.half : null;
  const ratioScoped = situationActive || halfRange !== null;
  const applySituation = (scopedLogs: PlayerGameLog[], allLogs: PlayerGameLog[]): { logs: PlayerGameLog[]; teamGames: number } => {
    if (!ratioScoped) return { logs: scopedLogs, teamGames: 0 };
    if (situationActive && !situationFound) return { logs: [], teamGames: 0 };
    const { logs, teamGames } = playerTenureScope({
      allLogs,
      scopedLogs,
      ownTeamOf: (g) => ownTeamOf?.(g),
      teamLogs: teamGameLogsByTeam ?? new Map(),
      scopeTeam: (list, t) =>
        filterByGameType(
          filterGameLogs(list, { ...situationalFilter, includePlayoffs: true }, opponentRecords, divisionHistory, season, () => t, league),
          gameType,
        ),
      situation: situationActive
        ? {
            base: { season, league, divisionHistory, opponentRecords, backToBack: situationBackToBack, biweekPeriods: situationBiweekPeriods },
            value: situationRaw,
          }
        : null,
    });
    return { logs, teamGames };
  };
  const filterActive = !isDefaultFilter(situationalFilter) || gameType !== "regular" || classRecompute || situationActive;
  // 場面を選んでいるときは「達成可能」を使わない（場面の残り試合は数えられない）。掲載基準は場面の試合の出場率（設計書522章）
  const achievable = achievableUrl && !ratioScoped;
  const remainingByTeam = achievable ? remainingByTeamRaw : undefined;
  const ratioScopeWord = situationActive ? "場面の試合の" : halfRange === 1 ? "前半戦の試合の" : halfRange === 2 ? "後半戦の試合の" : "";
  const ratioLabels = gamesPlayedRatioRangeLabels(minRatio, maxRatio, achievable).map((l) => `${ratioScopeWord}${l}`);
  // スタッツの条件（DESIGN.md 162章）
  const [statConditions, setStatConditions] = useUrlState(statConditionsParam, DEFAULT_STAT_CONDITIONS);
  // Q別・前後半・延長・クラッチタイム（URL q。ランキングと同じ選択肢。設計書376章）。値はピリオド別の索引から組み立てる。
  // シューティング（シーズン通算の値）・得点構成（レギュラーシーズン・シーズン合計）のタブでは使えない（URL に残っていても無視する）
  const [urlPeriod, setPeriod] = useUrlState(PLAYER_SEASON_PERIOD_PARAM, "all");
  const periodTabOk = tab !== "shooting" && tab !== "scoringComposition";
  const period = periodTabOk ? urlPeriod : "all";
  const periodOption = seasonPeriodOption(period);
  const periodActive = isPeriodSelected(period);
  const subsetPeriod = periodActive && isSubsetPeriodValue(period);
  // 区間を選んだときだけ、そのシーズンのピリオド別の索引を読む
  const { sources: periodSources, loading: periodSourceLoading, failedSeasons: periodFailedSeasons, retry: retryPeriodSource } = useSeasonPeriodSources([season], periodActive, league);
  const periodSource = periodSources.get(season) ?? null;
  const periodFailed = periodActive && periodFailedSeasons.length > 0;
  // 延長・クラッチタイムは、出場率の代わりに「その区間に出た試合が3試合以上」の選手（シーズン全体で先に選び、条件で絞ったあとの試合数でもう一度確かめる）
  const subsetIds = useMemo(() => (subsetPeriod && periodSource ? overtimeCandidates(periodSource, OVERTIME_MIN_GAMES, period === "clutch" ? "clutch" : "ot") : null), [subsetPeriod, periodSource, period]);
  // 試合ログから集計し直す表（条件を付けたとき、または区間を選んだとき）。区間だけを選んだときは、チームの試合ログは要らない
  const recompute = filterActive || periodActive;
  // 選手の Time to Shot（480章）: 試合区分以外の条件・区間・登録区分の足し直しがあるときは「-」
  const playerTtsBlocked = !isDefaultFilter(situationalFilter) || classRecompute || periodActive || situationActive;
  const { file: playerTtsFile, loading: playerTtsLoading } = usePlayerTts(season, tab === "tts", league);
  const playerTtsMap = useMemo(() => (playerTtsFile ? playerTtsByTeam(playerTtsFile, gameType) : null), [playerTtsFile, gameType]);
  // ファウルの列は、2026-27以降だけの表ではTF・TF1・TF2・FLAG・DISR、それ以外ではUFOUL・TF（DESIGN.md 16-8章）
  const foulSplit = foulColumnsSplit([season]);
  useFoulConditionCleanup(season, statConditions, setStatConditions);
  // シーズンで意味が変わるフィルタ（クラブ・地区・月・期間指定・ポストシーズン）は、そのシーズンに無ければ外す（DESIGN.md 164・165章）
  useSeasonFilterCleanup({
    season,
    league,
    filter: situationalFilter,
    setFilter: setSituationalFilter,
    clubs: clubList,
    setClubs: setClubList,
    gameType,
    setGameType,
  });
  useDropUnavailableHalf(situationalFilter, setSituationalFilter, opponentRecords?.halves, gameType === "playoff");
  const conditionKeys = activeStatConditionKeys(statConditions);
  // Misc・Scoringのタブにしかない項目は、選手の試合ログから出す（読み込みが要る）
  const conditionNeedsLogs = conditionKeys.some((k) => playerListKeysNeedingLogs(recompute, foulSplit).has(k));
  // 通算の項目（player-careers.json）。B.ONE は旧B2＋B.ONE の経歴（data/one/。DESIGN.md 506-14章）
  const conditionNeedsCareers = conditionKeys.some((k) => k.startsWith(CAREER_CONDITION_KEY_PREFIX));
  const { data: careers, loading: careersLoading } = useJsonData(
    () => (conditionNeedsCareers ? fetchPlayerCareers(league) : Promise.resolve(null)),
    [conditionNeedsCareers, league],
  );

  const [gameLogs, setGameLogs] = useState<Map<string, PlayerGameLog[]> | null>(null);
  const [gameLogsLoading, setGameLogsLoading] = useState(false);
  // 取得済みの選手（区間を選んだときは、掲載基準などで残った選手の分だけを、足りない分から読む）
  const fetchedLogIdsRef = useRef<Set<string>>(new Set());
  const inFlightLogsRef = useRef(0);

  // シチュエーション別フィルタ選択時のみ、USG%・ORtg/DRtg等に必要なチーム総計
  // （sumTeamGameLogsFor、個人詳細ページ「シチュエーション別成績」と同じ方式）のため
  // 全チーム分のTeamGameLogをまとめて取得する
  const [teamGameLogsByTeam, setTeamGameLogsByTeam] = useState<Map<string, TeamGameLog[]> | null>(null);
  const [teamGameLogsLoading, setTeamGameLogsLoading] = useState(false);
  const teamGameLogsFetchedForSeasonRef = useRef<string | null>(null);

  // シーズンが変わったら読み込んだデータを捨てる（タブ・フィルタはURLに持ち、シーズンを変えても残す。DESIGN.md 163章）
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
    setGameLogs(null);
    fetchedLogIdsRef.current = new Set();
    setTeamGameLogsByTeam(null);
    teamGameLogsFetchedForSeasonRef.current = null;
  }, [season]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [minRatio, maxRatio, classificationFilter, teamFilter, positionFilter, rookieActive]);

  useEffect(() => {
    // on/off タブは、Off（チームの出場区間の合計 − On）に所属チームの試合ログが要る
    // 区間を選んでいるときの on/off は「-」なので、チームの試合ログは要らない
    if ((!filterActive && !(tab === "onoff" && !periodActive)) || !teams || teamGameLogsFetchedForSeasonRef.current === season) return;
    teamGameLogsFetchedForSeasonRef.current = season;
    let cancelled = false;
    setTeamGameLogsLoading(true);
    Promise.all(
      teams.map(async (t): Promise<readonly [string, TeamGameLog[]]> => {
        try {
          return [t.teamId, await fetchTeamGameLogs(season, t.teamId, league)] as const;
        } catch {
          return [t.teamId, [] as TeamGameLog[]] as const;
        }
      }),
    )
      .then((results) => {
        if (!cancelled) setTeamGameLogsByTeam(new Map(results));
      })
      .finally(() => {
        if (!cancelled) setTeamGameLogsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filterActive, teams, season, league, tab, periodActive]);

  const teamGamesById = useMemo(() => new Map((teams ?? []).map((t) => [t.teamId, t.gamesPlayed])), [teams]);
  const teamTotalsById = useMemo(() => new Map((teams ?? []).map((t) => [t.teamId, t.totals])), [teams]);
  const seasonStartYear = Number(season.split("-")[0]);

  const filteredPlayers = useMemo(() => {
    if (!scopedPlayers) return [];
    // ルーキーの一覧を読み込むまでは空にする
    if (rookieActive && !rookies.ids) return [];
    return scopedPlayers.filter((p) => {
      const teamGames = teamGamesById.get(p.teamId);
      // 延長・クラッチタイム: 出場率の代わりに、その区間に出た試合が基準以上の選手（索引を読み込むまでは空）
      if (subsetPeriod) {
        if (!subsetIds || !subsetIds.has(p.playerId)) return false;
      } else if (
        !ratioScoped &&
        !matchesGamesPlayedRatioRange(p.gamesPlayed, teamGames, minRatio, maxRatio, remainingByTeam ? remainingByTeam.get(p.teamId) ?? 0 : undefined)
      )
        return false;
      if (!groupOk(p)) return false;
      if (!matchesTeamFilter(p, teamFilter)) return false;
      if (!matchesPositionFilter(p, positionFilter)) return false;
      return true;
    });
    // groupOk は classificationFilter・rookies.ids・classScope.changed から決まる
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopedPlayers, teamGamesById, minRatio, maxRatio, remainingByTeam, classificationFilter, teamFilter, positionFilter, rookieActive, rookies.ids, classScope.changed, subsetPeriod, subsetIds, ratioScoped]);

  // 選手の試合ログ。Misc・Scoring・On/Off・条件付き・区間を選んだときと、スタッツの条件に Misc・Scoring の項目を使うときに読む。
  // 区間を選んだときは、掲載基準・登録区分・ポジション・クラブで残った選手の分だけを読む（絞り込みを変えたら足りない分を足す）
  const logsNeeded = tab === "misc" || tab === "scoring" || tab === "scoringComposition" || tab === "onoff" || recompute || conditionNeedsLogs;
  useEffect(() => {
    if (!logsNeeded || !players) return;
    if (periodActive && !periodSource) return;
    const targets = (periodActive ? filteredPlayers : players).filter((p) => !fetchedLogIdsRef.current.has(p.playerId));
    if (targets.length === 0) return;
    for (const p of targets) fetchedLogIdsRef.current.add(p.playerId);
    inFlightLogsRef.current += 1;
    setGameLogsLoading(true);
    void Promise.all(
      targets.map(async (p): Promise<readonly [string, PlayerGameLog[]]> => {
        try {
          return [p.playerId, await fetchPlayerGameLogs(season, p.playerId, league)] as const;
        } catch {
          return [p.playerId, [] as PlayerGameLog[]] as const;
        }
      }),
    )
      .then((results) => {
        setGameLogs((prev) => {
          const next = new Map(prev ?? []);
          for (const [id, logs] of results) next.set(id, logs);
          return next;
        });
      })
      .finally(() => {
        inFlightLogsRef.current -= 1;
        if (inFlightLogsRef.current === 0) setGameLogsLoading(false);
      });
  }, [logsNeeded, players, season, league, periodActive, periodSource, filteredPlayers]);

  // Scoring %（得点構成、DESIGN.md 141章）の対象: 所属チームの試合数の85%以上に出場、かつ1試合平均10分以上、かつ合計300分以上
  // （出場試合率のスライダーの代わりに固定。登録区分・ポジション・クラブの絞り込みは効く）。値はレギュラーシーズンの試合ログの合計
  const [storedScoringOrder, setScoringOrder] = usePageState<PointsShareOrder>("players:scoringOrder", "total");
  const scoringOrder: PointsShareOrder = storedScoringOrder in SCORING_ORDER_LABELS ? storedScoringOrder : "total";
  // FG試投構成の並び順と「もっと見る」（2026-09-27）。対象の選手は得点構成と同じ
  const [storedFgaOrder, setFgaOrder] = usePageState<FgaShareOrder>("players:fgaOrder", "total");
  const fgaOrder: FgaShareOrder = storedFgaOrder in FGA_ORDER_LABELS ? storedFgaOrder : "total";
  const [fgaVisibleCount, setFgaVisibleCount] = useState(PAGE_SIZE);
  // アシストの有無（設計書469章）: シュートの種類（最初は得点全体）・並び順・「もっと見る」。対象の選手は得点構成と同じ
  const [storedAssistKind, setAssistKind] = usePageState<SelfShotKind>("players:assistSelfKind", "pts");
  const assistKind: SelfShotKind = storedAssistKind in SELF_SHOT_KIND_LABELS ? storedAssistKind : "pts";
  const [storedAssistOrder, setAssistOrder] = usePageState<AssistSelfOrder>("players:assistSelfOrder", "total");
  const assistOrder: AssistSelfOrder = storedAssistOrder in ASSIST_SELF_ORDER_LABELS ? storedAssistOrder : "total";
  const [assistVisibleCount, setAssistVisibleCount] = useState(PAGE_SIZE);
  useEffect(() => {
    setAssistVisibleCount(PAGE_SIZE);
  }, [season, classificationFilter, teamFilter, positionFilter, rookieActive, assistKind]);
  useEffect(() => {
    setFgaVisibleCount(PAGE_SIZE);
  }, [season, classificationFilter, teamFilter, positionFilter, rookieActive]);
  const scoringShareRows: PlayerShareListRow[] = useMemo(() => {
    if (tab !== "scoringComposition" || !scopedPlayers || !teams || !gameLogs) return [];
    if (rookieActive && !rookies.ids) return [];
    return filterPlayersByGamesPlayedRatio(scopedPlayers, teams)
      .filter(
        (p) =>
          p.perGame.min >= SCORING_SHARE_MIN_MPG &&
          p.totals.min >= SCORING_SHARE_MIN_TOTAL_MIN &&
          groupOk(p) &&
          matchesTeamFilter(p, teamFilter) &&
          matchesPositionFilter(p, positionFilter),
      )
      .map((p) => ({
        playerId: p.playerId,
        name: p.name,
        teamId: p.teamId,
        teamName: p.teamName,
        share: playerLogsScoringShare(classLogs(gameLogs, p.playerId)),
        fga: playerLogsFgaShare(classLogs(gameLogs, p.playerId)),
        assist: playerLogsAssistSource(classLogs(gameLogs, p.playerId)),
      }))
      .filter((r) => r.share.perGame > 0);
    // groupOk・classLogs は classificationFilter・rookies.ids・classScope.changed から決まる
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, scopedPlayers, teams, gameLogs, classificationFilter, teamFilter, positionFilter, rookieActive, rookies.ids, season, classScope.changed]);

  // limit（SortableTable側で全件ソートしてから先頭visibleCount件だけ描画する）と組み合わせる
  // ため、rowsは常にフィルタ後の全選手分を作る（もっと見るを押す前でも列ソートが正しく
  // 全選手を対象に機能するようにするため）。シチュエーション別フィルタ選択時は、絞り込んだ
  // 試合ログの合算値（+その試合に絞ったチーム総計、個人詳細ページ「シチュエーション別成績」と
  // 同じsumTeamGameLogsFor方式）からctxを組み立てる

  // on/off タブ: 試合ごとの所属チームの試合ログ（移籍した選手は試合ごとのチーム）で Off を出す（DESIGN.md 304章。372章で全シーズン）
  const teamLogIndex = useMemo(() => {
    if (tab !== "onoff" || !teamGameLogsByTeam) return null;
    return new Map([...teamGameLogsByTeam].map(([id, list]) => [id, new Map(list.map((l) => [l.scheduleKey, l] as const))] as const));
  }, [tab, teamGameLogsByTeam]);
  const onOffOf = (logs: PlayerGameLog[], fallbackTeamId: string) => {
    if (tab !== "onoff" || !teamLogIndex || onOffUnavailableReason(season, false)) return null;
    return onOffTotalsFromLogs(logs, (g) => teamLogIndex.get(ownTeamOf?.({ scheduleKey: g.scheduleKey, isHome: g.isHome }) ?? fallbackTeamId)?.get(g.scheduleKey));
  };

  const rows: PlayerRow[] = useMemo(
    () =>
      filteredPlayers.map((p) => {
        if (!gameLogs) return { season, player: p };
        const logs = classLogs(gameLogs, p.playerId);
        if (periodActive) {
          // Q別・前後半・延長・クラッチタイム: 試合の条件で絞った試合の、区間の値をピリオド別の索引から足す（ランキングと同じ。値のある試合が無ければ ctx なし）
          const sit = applySituation(
            filterByGameType(
              filterGameLogs(logs, { ...situationalFilter, includePlayoffs: true }, opponentRecords, divisionHistory, season, ownTeamOf, league),
              gameType,
            ),
            logs,
          );
          const scoped = sit.logs;
          const ctx = periodSource ? playersListPeriodCtx(p.playerId, scoped, period, periodSource, displayMode, seasonStartYear) : null;
          return {
            season,
            player: p,
            ctx: ctx ? { ...ctx, onOff: null } : undefined,
            ddtd: null,
            periodRow: true,
            situationGames: ratioScoped ? { games: Math.min(scoped.length, sit.teamGames), teamGames: sit.teamGames } : undefined,
          };
        }
        if (filterActive) {
          // 試合種別は filterGameLogs のあとに3値で絞り込む（includePlayoffs は常に true で全試合を通す）
          const sit = applySituation(
            filterByGameType(
              filterGameLogs(logs, { ...situationalFilter, includePlayoffs: true }, opponentRecords, divisionHistory, season, ownTeamOf, league),
              gameType,
            ),
            logs,
          );
          const filteredLogs = sit.logs;
          const raw = sumPlayerGameLogs(filteredLogs);
          // USG%・PPP・DRtg の分母: 本人が出場した試合の、その試合の所属チームの合計（移籍した選手も同じ。DESIGN.md 333章）
          const team = teamTotalsForPlayedGames(filteredLogs, ownTeamOf ?? (() => p.teamId), teamGameLogsByTeam ?? new Map());
          return {
            season,
            player: p,
            ctx: { ...buildSeasonBoxscoreCtx(raw, team, displayMode, seasonStartYear), onOff: onOffOf(filteredLogs, p.teamId) },
            ddtd: countDoubleTripleDoubles(filteredLogs.filter((g) => g.min > 0)),
            situationGames: ratioScoped ? { games: Math.min(filteredLogs.length, sit.teamGames), teamGames: sit.teamGames } : undefined,
          };
        }
        // 絞り込みなし（試合種別＝レギュラー）の経路。チーム総計（teams.json）がレギュラーのみのため、
        // 選手側の試合ログもレギュラーに揃える（Misc/スコアリングタブはこの経路）
        const raw = sumPlayerGameLogs(filterByGameType(logs, "regular"));
        const teamTotals = teamTotalsById.get(p.teamId);
        // USG%・PPP・DRtg の分母は、集計済みの値（players.json の playedTeamTotals。本人が出場した試合の所属チームの合計。DESIGN.md 333章）を使う
        const team: TeamSeasonRawTotals = p.playedTeamTotals
          ? p.playedTeamTotals
          : teamTotals
          ? {
              ...EMPTY_TEAM_TOTALS,
              pts: teamTotals.pts,
              fgm: teamTotals.fgm,
              fga: teamTotals.fga,
              tpm: teamTotals.tpm,
              tpa: teamTotals.tpa,
              ftm: teamTotals.ftm,
              fta: teamTotals.fta,
            }
          : EMPTY_TEAM_TOTALS;
        return {
          season,
          player: p,
          ctx: { ...buildSeasonBoxscoreCtx(raw, team, displayMode, seasonStartYear), onOff: onOffOf(filterByGameType(logs, "regular"), p.teamId) },
        };
      }),
    [
      filteredPlayers,
      gameLogs,
      teamTotalsById,
      seasonStartYear,
      filterActive,
      situationalFilter,
      gameType,
      opponentRecords,
      ownTeamOf,
      divisionHistory,
      season,
      teamGameLogsByTeam,
      displayMode,
      teamLogIndex,
      tab,
      league,
      classificationFilter,
      classScope.changed,
      periodActive,
      period,
      periodSource,
      situationActive,
      ratioScoped,
      situationFound,
      situationRaw,
      situationBackToBack,
      situationBiweekPeriods,
    ],
  );
  // 区間を選んだときは、区間の値がある試合が基準（延長・クラッチタイム3試合、それ以外1試合）に届いた選手だけ
  const periodRowsOk = useMemo(
    () =>
      rows.filter(
        (r) =>
          (!periodActive || periodRowMeetsMinimum(r.ctx ?? null, period)) &&
          // 場面を選んでいるとき: その場面のチームの試合のうちの出場率で掲載基準を判定する（延長・クラッチタイムはその区間の基準のまま。設計書522章）
          (!ratioScoped ||
            (!!r.situationGames &&
              r.situationGames.games > 0 &&
              (subsetPeriod || matchesGamesPlayedRatioRange(r.situationGames.games, r.situationGames.teamGames, minRatio, maxRatio)))),
      ),
    [periodActive, period, rows, ratioScoped, subsetPeriod, minRatio, maxRatio],
  );

  // スタッツの条件の項目（今のタブに限らず全カテゴリ）と、条件で絞り込んだ行。判定は表と同じ表示の値で行う
  const conditionItems = useMemo(() => {
    const allShotTypeKeys = sortShotTypeKeys([...new Set((players ?? []).flatMap((p) => Object.keys(p.shotTypes ?? {})))]);
    const defs = buildPlayerListConditionDefs({
      mode: displayMode,
      filterActive: recompute,
      shotTypeKeys: allShotTypeKeys,
      season,
      careerOf: (p) => careers?.seasons[season]?.[p.playerId],
      league,
      periodActive,
    });
    return buildStatConditionItems(defs, periodRowsOk, displayMode);
  }, [players, displayMode, recompute, season, careers, periodRowsOk, league, periodActive]);
  const conditionActive = tab !== "scoringComposition" && hasActiveStatConditions(statConditions, conditionItems);
  const conditionedRows = useMemo(
    () => (conditionActive ? filterByStatConditions(periodRowsOk, statConditions, conditionItems) : periodRowsOk),
    [conditionActive, periodRowsOk, statConditions, conditionItems],
  );

  const shootingRows = conditionedRows.filter((r) => r.player.shotTypes);
  // 選手の Time to Shot（DESIGN.md 480章）: シーズン全体の値だけ（試合区分は選べる）。並べ替え・順位は FGA の1試合平均 1.0以上の選手だけ
  const playerTtsTotalOf = (r: PlayerRow) => (playerTtsMap && !playerTtsBlocked ? playerTtsSeasonTotal(playerTtsMap, r.player.playerId) : null);
  // 順位の対象: ボックススコアの FGA の1試合平均が基準以上（試合区分で絞ったときは、その試合の値）
  const ttsEligible = (r: PlayerRow) => {
    const raw = r.ctx?.raw;
    return playerTtsEligible(raw ? raw.fga : r.player.totals.fga, raw ? raw.gamesPlayed : r.player.gamesPlayed);
  };
  const playerTtsRankMap =
    tab === "tts"
      ? playerTtsRanks(conditionedRows.map((r) => ({ id: r.player.playerId, avg: playerTtsAvg(playerTtsTotalOf(r), "fg"), eligible: ttsEligible(r) })))
      : new Map<string, number>();
  const playerTtsColumns: Column<PlayerRow>[] = [
    nameColumn,
    teamColumn,
    {
      key: "pttsrank",
      label: "順位",
      sortValue: (r) => playerTtsRankMap.get(r.player.playerId) ?? Number.NaN,
      format: (r) => String(playerTtsRankMap.get(r.player.playerId) ?? "-"),
    },
    {
      key: "ptts",
      label: "Player TTS",
      sortValue: (r) => (ttsEligible(r) ? (playerTtsAvg(playerTtsTotalOf(r), "fg") ?? Number.NaN) : Number.NaN),
      format: (r) => formatPlayerTtsSeconds(playerTtsAvg(playerTtsTotalOf(r), "fg")),
    },
    {
      key: "pttsn",
      label: "Player TTS N",
      sortValue: (r) => (ttsEligible(r) ? (playerTtsTotalOf(r)?.fgN ?? Number.NaN) : Number.NaN),
      format: (r) => {
        const t = playerTtsTotalOf(r);
        return t ? String(t.fgN) : "-";
      },
    },
  ];
  const shotTypeKeys = sortShotTypeKeys([...new Set(shootingRows.flatMap((r) => Object.keys(r.player.shotTypes ?? {})))]);
  const shootingColumns: Column<PlayerRow>[] = [
    nameColumn,
    teamColumn,
    ...shotTypeEntityColumns<PlayerRow>(
      shotTypeKeys,
      (r) => r.player.shotTypes,
      displayMode === "total" ? "total" : "perGame",
      (r) => r.player.gamesPlayed,
    ),
  ];

  const baseColumns =
    tab === "tts"
      ? playerTtsColumns
      : tab === "shooting"
      ? shootingColumns
      : tab === "traditional"
        ? recompute
          ? [...buildCtxColumns(SEASON_TRADITIONAL_COLUMNS, displayMode), ...doubleDigitColumns()]
          : buildTraditionalColumns(displayMode)
        : tab === "advanced"
          ? recompute
            ? buildCtxColumns(SEASON_ADVANCED_COLUMNS_WITH_FTR, displayMode)
            : buildAdvancedColumns(displayMode)
          : tab === "misc"
            ? buildCtxColumns(seasonBoxColumnsFor("misc", foulSplit), displayMode)
            : tab === "onoff"
              ? buildCtxColumns(SEASON_ONOFF_COLUMNS, displayMode)
              : buildCtxColumns(SEASON_SCORING_COLUMNS, displayMode);

  // 出場率（出場試合数÷チームの試合数。掲載基準の絞り込みと同じ式・同じ値。DESIGN.md 476章）。Gの右（Gが無い表はチームの右）に足す
  const ratioColumn: Column<PlayerRow> = {
    key: "gpRatio",
    label: "出場率",
    // 場面を選んでいるときは、その場面のチームの試合のうちの出場率（掲載基準と同じ値。設計書522章）
    sortValue: (r) =>
      (r.situationGames
        ? gamesPlayedRatioPercent(r.situationGames.games, r.situationGames.teamGames)
        : gamesPlayedRatioPercent(r.player.gamesPlayed, teamGamesById.get(r.player.teamId))) ?? -1,
    format: (r) =>
      r.situationGames
        ? formatGamesPlayedRatio(r.situationGames.games, r.situationGames.teamGames)
        : formatGamesPlayedRatio(r.player.gamesPlayed, teamGamesById.get(r.player.teamId)),
  };
  const ratioAfter = Math.max(
    baseColumns.findIndex((c) => c.key === "g"),
    baseColumns.findIndex((c) => c.key === "team"),
  );
  const columns = [...baseColumns.slice(0, ratioAfter + 1), ratioColumn, ...baseColumns.slice(ratioAfter + 1)];

  const tableRows = tab === "shooting" ? shootingRows : conditionedRows;
  const defaultSort = DEFAULT_SORT[tab];
  const needsGameLogs = logsNeeded;
  // 区間を選んでいるときは、残った選手の試合ログがそろい、索引が読めるまで待つ
  const periodWaiting = periodActive && !periodFailed && (periodSourceLoading || !periodSource || filteredPlayers.some((p) => !gameLogs?.has(p.playerId)));
  const gameDataLoading = needsGameLogs && (gameLogsLoading || !gameLogs || periodWaiting);
  const careersDataLoading = conditionActive && conditionNeedsCareers && (careersLoading || !careers);
  const teamDataLoading = (filterActive || (tab === "onoff" && !periodActive)) && (teamGameLogsLoading || !teamGameLogsByTeam);

  if (playersLoading) return <p className="loading">読み込み中...</p>;
  if (playersError) return <p className="error-message">{playersError}</p>;
  if (!players || players.length === 0) return <p className="empty-message">データがありません</p>;

  const clubOptions = sortByTeamOrder(teams ?? [], (t) => t.teamId, season)
    .map((t) => ({ value: t.teamId, label: teamShortName(t.teamId, t.teamName) }));
  const clubPresets = divisionPresets(
    (teams ?? []).map((t) => t.teamId),
    (id) => teamDivisionForSeason(divisionHistory, id, season, league),
    league,
  ).map((p) => ({ label: p.label, values: p.teamIds }));
  // タイトルの下の行・ボタンの「クラブ」の表示。地区のクラブが全部選ばれていれば「東地区」のように地区名で書く（DESIGN.md 252章）
  const clubFilterLabels = clubSelectionLabels(
    "クラブ",
    [...teamFilter],
    clubOptions,
    clubPresets,
  );

  // 主表の見出し。絞り込みの軸（登録区分・ポジション・クラブ・出場試合率）は全タブ共通。
  // シチュエーション別フィルタとG（レギュラー/プレーオフ）はシューティングタブでは対象外
  // （シーズン通算値のみ）
  // 条件の行。画面は「登録区分: 日本人」を書き、保存画像はタイトルの頭に区分名を付けるので書かない（ランキングの個人と同じ。DESIGN.md 472章）
  const conditionsFor = (classLabels: string[]) => {
    const filterAxisLabels = composeLabels(
      classLabels,
      multiSelectLabels("ポジション", selectedPositionLabels(positionOptions, positionList), "全ポジション"),
      clubFilterLabels,
      // 延長・クラッチタイムは、出場率の代わりに「その区間に出た試合が3試合以上」（ランキングと同じ書き方）
      subsetPeriod ? (subsetEligibilityLabel(period) ?? []) : ratioLabels,
    );
    return tab === "scoringComposition"
      ? composeLabels(
          classLabels,
          multiSelectLabels("ポジション", selectedPositionLabels(positionOptions, positionList), "全ポジション"),
          clubFilterLabels,
          eligibilityLabels({ gamesRatio: 0.85 }),
          `平均${SCORING_SHARE_MIN_MPG}分以上`,
          `合計${SCORING_SHARE_MIN_TOTAL_MIN}分以上`,
          SEASON_TOTAL_ONLY_LABELS,
        )
      : tab === "shooting"
        ? composeLabels(displayModeLabels(displayMode), filterAxisLabels, SEASON_TOTAL_ONLY_LABELS)
        : composeLabels(
            situationLabel,
            displayModeLabels(displayMode),
            filterAxisLabels,
            gameTypeLabels(gameType, season),
            situationalFilterLabels(situationalFilter, { season, gameType: gameType }),
            periodActive ? periodLabels(periodOption) : [],
          );
  };
  const tabLabel = TAB_LABELS.find((t) => t.key === tab)?.label ?? tab;
  const statsTitle = {
    title: `${season}シーズン 全選手スタッツ：${tabLabel}`,
    conditions: conditionsFor(classificationLabels(classificationFilter)),
  };
  // スタッツの条件の書き方はランキングと同じ（同じ項目の下限と上限は「3PM 1.0〜1.49」。平均の項目は整数でも「1.0」・上限は丸めない）
  const statLabelOpts = { decimalRate: true, integerCounts: displayMode === "total", mergeByKey: true };
  const statConditionsShown = tab === "scoringComposition" ? undefined : mergedStatConditionsTitle(statConditions, conditionItems, statLabelOpts);
  const statConditionSummary = mergedStatConditionParts(statConditions, conditionItems, statLabelOpts).others.join(statConditions.match === "any" ? " または " : "／");

  // 保存画像の見出し（ランキングの個人の保存画像と同じ形: 登録区分はタイトルの頭・サブタイトルは1行〔スタッツの条件・並び順も同じ行〕）
  // Q別・前後半は見出しの頭に出す（設計書549章）。条件の行に区間を入れるタブだけ（Scoring %・Shooting は入れない）
  const periodHead = periodActive && tab !== "scoringComposition" && tab !== "shooting" ? periodTitleHead(periodOption) : undefined;
  const saveGraph = tab === "scoringComposition" ? PLAYER_SHARE_GRAPHS.find((g) => g.key === savePart) : undefined;
  const classTitle = classTitleLabel(classificationFilter);
  const exportTitle = `${season}シーズン ${classTitle ? `${classTitle} ` : ""}全選手スタッツ：${tabLabel}${saveGraph ? `　${saveGraph.name}` : ""}`;
  const sortText = tab !== "scoringComposition" && sortInfo.tab === tab ? sortInfo.text : "";
  const exportConditions = [
    ...conditionsFor(classificationConditionLabels(classificationFilter)),
    ...(statConditionsShown && statConditionSummary ? [statConditionSummary] : []),
    ...(sortText ? [sortText] : []),
  ];
  const saveFilename = buildExportFilename([
    `${season}シーズン`,
    "全選手スタッツ",
    `${tabLabel}タブ`,
    ...(saveGraph ? [saveGraph.name] : []),
    ...(classTitle ? [classTitle] : []),
    ...exportConditions,
  ]);
  saveFilenameRef.current = saveFilename;
  const saveKey = `${tab}:${saveGraph?.key ?? ""}`;
  const showGraph = (key: string) => !saveGraph || saveGraph.key === key;
  const showForSave = async (target: PlayersPageTab, part: string | null) => {
    if (saveOriginalRef.current === null) saveOriginalRef.current = { tab, scrollY: window.scrollY };
    setSaving(true);
    setSavePart(part);
    setTab(target);
    await waitForSaveRender(() => saveRef.current, `${target}:${part ?? ""}`);
  };
  const restoreSave = () => {
    const original = saveOriginalRef.current;
    saveOriginalRef.current = null;
    setSavePart(null);
    setSaving(false);
    if (!original) return;
    setTab(original.tab);
    window.setTimeout(() => window.scrollTo({ top: original.scrollY }), 50);
  };
  const shootingUnavailable = !yahooPbpSupported ? (league === "one" ? "B2・B.ONE には、シュートの種類の記録が無いため見られません。" : "このシーズンのデータには対応していません。") : undefined;
  const saveChoices: ExportChoice[] = TAB_LABELS.flatMap((t) => {
    const make = (key: string, label: string, part: string | null): ExportChoice => ({
      key,
      label,
      targetRef: saveRef,
      filename: "",
      baseDate: { kind: "season", season, gameType: t.key === "scoringComposition" ? "regular" : gameType },
      filenameOf: () => saveFilenameRef.current,
      activate: () => showForSave(t.key, part),
      disabledReason: t.key === "shooting" ? shootingUnavailable : undefined,
    });
    // Scoring % は3つのグラフを1つずつ選べる（1グラフ1枚）
    if (t.key === "scoringComposition") return PLAYER_SHARE_GRAPHS.map((g) => make(`${t.key}:${g.key}`, `${t.label}：${g.name}`, g.key));
    return [make(t.key, t.label, null)];
  });
  const saveDefaultKeys = tab === "scoringComposition" ? PLAYER_SHARE_GRAPHS.map((g) => `scoringComposition:${g.key}`) : [tab];
  // 載せる人数の選択肢（画面に出している人数より少ないものだけ）
  const saveRowChoices = [10, 20, 30].filter((n) => n < visibleCount);

  // フィルタバー（DESIGN.md 105章）。シューティングタブは表示（平均/合計）と選手の絞り込み
  // （登録区分・ポジション・クラブ・出場試合率）だけが有効で、試合種別・S軸は対象外（シーズン通算値のみ）
  const shootingReason =
    tab === "shooting"
      ? "このタブはシーズン通算値のみ対応です（表示の平均/合計と、登録区分（ルーキーを含む）・ポジション・クラブ・出場試合率の絞り込みだけ連動します）。"
      : tab === "scoringComposition"
        ? `${CATEGORY_LABELS.scoringComposition}はレギュラーシーズン・シーズン合計の割合です（登録区分（ルーキーを含む）・ポジション・クラブの絞り込みだけ連動します）。`
        : undefined;
  const ratioDefault = `${DEFAULT_MIN_RATIO}|${DEFAULT_MAX_RATIO}`;
  const ratioAxis: FilterAxis = {
    kind: "popover",
    id: "gamesRatio",
    label: "出場試合率",
    tier: "advanced",
    value: `${minRatio}|${maxRatio}|${achievable ? "ach" : ""}`,
    defaultValue: `${ratioDefault}|`,
    onChange: () => {
      setRatio(DEFAULT_MIN_RATIO, DEFAULT_MAX_RATIO);
      setAchievable(false);
    },
    summary: ratioLabels.join(""),
    chipValue: ratioLabels.join(""),
    content: (
      <>
        <GamesPlayedRatioSlider
          min={minRatio}
          max={maxRatio}
          onChange={(mn, mx) => {
            setRatio(mn, mx);
          }}
        />
        {achievableSupported && !ratioScoped && <AchievableCheckbox checked={achievable} onChange={setAchievable} />}
      </>
    ),
  };
  const filterAxes: FilterAxis[] = [
    classificationAxis(groupFilter, setGroupFilter, { season }),
    rookieAxis(groupFilter, setGroupFilter, { disabledReason: rookieSupported ? undefined : ROOKIE_UNSUPPORTED_REASON }),
    multiSelectAxis({
      id: "position",
      label: "ポジション",
      options: positionOptions,
      selected: [...positionFilter],
      onChangeSelected: (v) => setPositionList(v),
      allLabel: "全ポジション",
    }),
    multiSelectAxis({
      id: "club",
      label: "クラブ",
      options: clubOptions,
      selected: [...teamFilter],
      onChangeSelected: (v) => setClubList(v),
      allLabel: "全クラブ",
      presets: clubPresets,
      collapseGroups: clubPresets,
      searchable: true,
    }),
    gameTypeAxis(gameType, setGameType, season, { disabledReason: shootingReason }),
    displayModeAxis(displayMode, setDisplayMode, { disabledReason: tab === "scoringComposition" ? shootingReason : undefined }),
    periodAxis(period, setPeriod, SEASON_PERIOD_OPTIONS, { disabledReason: shootingReason }),
    {
      kind: "select",
      id: "situation",
      label: "シチュエーション",
      tier: "primary",
      value: situationFound ? situationRaw : "",
      defaultValue: "",
      onChange: setSituation,
      chipValue: situationLabel ?? undefined,
      disabledReason: shootingReason,
      options: [
        { value: "", label: "指定なし" },
        ...situationGroups.flatMap((g) => g.rows.map((r) => ({ value: situationValue(g.key, r.key), label: r.label, group: g.label }))),
      ],
    },
    ...situationalAxes(situationalFilter, setSituationalFilter, {
      halves: opponentRecords?.halves,
      playoffOnly: gameType === "playoff",
      opponentWinRateSupported: !!gameSummaries,
      opponentLatestWinRateSupported: !!opponentRecords?.latestWinRates,
      ownTeamDivisionSupported: !!divisionHistory && !!gameSummaries,
      opponentDivisions: opponentDivisionChoices(divisionHistory, season, league),
      disabledReason: shootingReason,
    }),
    tab === "scoringComposition"
      ? {
          ...ratioAxis,
          disabledReason: `${CATEGORY_LABELS.scoringComposition}の対象は、所属チームの試合数の85%以上に出場し、1試合平均10分以上・合計300分以上出場した選手に固定しています。`,
        }
      : subsetPeriod
        ? { ...ratioAxis, disabledReason: subsetEligibilityReason(period) ?? undefined }
        : ratioAxis,
  ];
  const clearAllFilters = () => {
    setGroupFilter("all");
    setPositionList([]);
    setClubList([]);
    setRatio(DEFAULT_MIN_RATIO, DEFAULT_MAX_RATIO);
    setGameType("regular");
    setDisplayMode("perGame");
    setPeriod("all");
    setSituation("");
    setSituationalFilter(DEFAULT_SITUATIONAL_FILTER);
    setStatConditions({ ...statConditions, conditions: [] });
  };

  return (
    <div>
      <p className="page-subtitle">
        {season}シーズン・全{players.length}選手
      </p>

      <FilterBar
        axes={filterAxes}
        stateKey="players:stats"
        onClearAll={clearAllFilters}
        advancedExtra={statConditionsBarExtra(statConditions, setStatConditions, conditionItems, {
          defaultKey: "min",
          summary: statConditionSummary,
          disabledReason:
            tab === "scoringComposition" ? `${CATEGORY_LABELS.scoringComposition}はグラフのため、スタッツの条件は表のタブでだけ効きます。` : undefined,
        })}
      />
      {recompute && tab !== "shooting" && (
        <GlossaryNote anchor={GLOSSARY_ANCHORS.boxscoreColumns} label="全選手スタッツ" scope="試合種別・シチュエーション別・Q別・前後半・延長・クラッチタイムの絞り込みの選択中は、試合ログから集計し直した値です（シューティングは対象外）。" />
      )}

      <div className="tab-bar">
        {TAB_LABELS.map((t) => (
          <button key={t.key} className={`tab-button${tab === t.key ? " active" : ""}`} onClick={() => setTab(t.key)} type="button">
            {t.label}
          </button>
        ))}
      </div>

      {/* 保存（全チームスタッツと同じ形）: 保存の窓でタブ（Scoring % はグラフ）をチェックで選んで、1つ1枚で保存する */}
      <ExportImageButton
        multi
        choicesLabel="保存するタブ"
        choices={saveChoices}
        defaultChoiceKey={saveDefaultKeys[0]}
        defaultChoiceKeys={saveDefaultKeys}
        restoreAfterSave={restoreSave}
        options={
          saveRowChoices.length > 0 ? (
            <span className="export-option-group" role="group" aria-label="載せる行">
              <span className="export-option-label">載せる行</span>
              <button type="button" className={saveRows === null ? "active" : ""} onClick={() => setSaveRows(null)}>
                画面と同じ（上位{visibleCount}人）
              </button>
              {saveRowChoices.map((n) => (
                <button key={n} type="button" className={saveRows === n ? "active" : ""} onClick={() => setSaveRows(n)}>
                  上位{n}人
                </button>
              ))}
            </span>
          ) : undefined
        }
        disabledReason={playersLoading || !players ? "データを読み込み中です。表が出てから保存してください。" : undefined}
      />
      {/* 選んだ人数より下の行は保存画像の中でだけ隠す（画面の表は変わらない） */}
      {saveRows !== null && saveRows < visibleCount && (
        <style>{`.export-rendering.players-save-target .players-save-table tbody tr:nth-child(n+${saveRows + 1}){display:none}`}</style>
      )}
      <div ref={saveRef} className={`player-save-target players-save-target${tab === "scoringComposition" ? " export-target-share" : ""}${saving ? " players-saving" : ""}`} data-save-key={saveKey}>
      {/* Scoring % は、見出しをグラフの並び順の選択の下に置く（読み込み中・使えないときだけここに出す） */}
      {(tab !== "scoringComposition" || classBlocked || rookies.error || gameDataLoading || rookies.loading || classScope.loading) && (
        <ConditionTitle
          title={statsTitle.title}
          periodHead={periodHead}
          periodHeadAfter={classTitle ? `${classTitle} ` : undefined}
          conditions={statsTitle.conditions}
          exportTitle={exportTitle}
          exportConditions={exportConditions}
          statConditions={statConditionsShown}
          statConditionsScreenOnly
        />
      )}

      {classBlocked ? (
        <p className="empty-message">{SPLIT_CLASSIFICATION_UNAVAILABLE_REASON}</p>
      ) : rookies.error ? (
        <p className="error-message">ルーキーの一覧を読み込めませんでした。{rookies.error}</p>
      ) : tab === "scoringComposition" ? (
        gameDataLoading || rookies.loading || classScope.loading ? (
          <p className="loading">読み込み中...</p>
        ) : (
          <>
            <FilterBar
              simple
              stateKey="players:scoringOrder"
              axes={[
                simpleSelectAxis({
                  id: "scoringOrder",
                  label: "得点構成の並び順",
                  options: (Object.keys(SCORING_ORDER_LABELS) as PointsShareOrder[]).map((o) => ({
                    value: o,
                    label: o === "total" ? "得点が多い順" : SCORING_ORDER_LABELS[o],
                  })),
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
              ]}
            />
            <ConditionTitle title={saveGraph ? `${statsTitle.title}　${saveGraph.name}` : statsTitle.title} periodHead={periodHead} periodHeadAfter={classTitle ? `${classTitle} ` : undefined} conditions={statsTitle.conditions} exportTitle={exportTitle} exportConditions={exportConditions} />
            {((show: (key: string) => boolean) => (
                <>
                    {show("score") && (
                      <>
                    <h3>得点構成（総得点に占める割合）</h3>
                    <PlayersScoringShareChart
                      rows={scoringShareRows}
                      order={scoringOrder}
                      visibleCount={visibleCount}
                      onMore={() => setVisibleCount((c) => c + PAGE_SIZE)}
                    />
                    <GlossaryNote anchor={GLOSSARY_ANCHORS.composition} label="得点構成" scope={`レギュラーシーズン・シーズン合計の値です（対象${scoringShareRows.length}人）。`} />
                      </>
                    )}
                    {show("fga") && (
                      <>
                    <h3>FG試投構成（FGAに占める割合）</h3>
                    <PlayersFgaShareChart
                      rows={scoringShareRows}
                      order={fgaOrder}
                      visibleCount={fgaVisibleCount}
                      onMore={() => setFgaVisibleCount((c) => c + PAGE_SIZE)}
                    />
                    <GlossaryNote anchor={GLOSSARY_ANCHORS.composition} label="FG試投構成" scope="対象の選手は得点構成と同じです。" />
                      </>
                    )}
                    {show("assist") && (
                      <>
                    <h3>アシストの有無（{SELF_SHOT_KIND_LABELS[assistKind]}の成功のうちアシストありとセルフの割合）</h3>
                    <PlayersAssistSelfChart
                      rows={scoringShareRows}
                      kind={assistKind}
                      order={assistOrder}
                      visibleCount={assistVisibleCount}
                      onMore={() => setAssistVisibleCount((c) => c + PAGE_SIZE)}
                    />
                    <GlossaryNote anchor={GLOSSARY_ANCHORS.composition} label="アシストの有無" scope="対象の選手は得点構成と同じです。試合の流れの記録が無い試合（2017-18の試合ID 1810）で点を取った選手はそのシーズンは出しません。" />
                      </>
                    )}

                  {rookieKindOf(classificationFilter) === "rookie" && <p className="rule-change-footnote">※ {rookieNote(league)}</p>}
                  <ClassificationNotes filter={classificationFilter} scope="season" />
                </>
              ))(showGraph)}
          </>
        )
      ) : tab === "shooting" && !yahooPbpSupported ? (
        <p className="empty-message">{league === "one" ? "B2・B.ONE には、シュートの種類の記録が無いため見られません。" : "このシーズンのデータには対応していません"}</p>
      ) : periodFailed ? (
        <PeriodIndexFailure onRetry={retryPeriodSource} />
      ) : gameDataLoading || teamDataLoading || careersDataLoading || rookies.loading || classScope.loading ? (
        <p className="loading">読み込み中...</p>
      ) : filteredPlayers.length === 0 || (periodActive && tableRows.length === 0) || (conditionActive && tableRows.length === 0) ? (
        <p className="empty-message">条件に該当する選手がいません</p>
      ) : (
        <>
          <PlayerNamePool names={tableRows.map((r) => r.player.name)}>
          <div className="table-scroll players-save-table">
            <SortableTable
              rowNumbers
              key={`${tab}|${tab === "traditional" || tab === "advanced" ? recompute : false}`}
              columns={columns}
              rows={tableRows}
              rowKey={(r) => r.player.playerId}
              defaultSortKey={defaultSort.key}
              defaultSortDir={defaultSort.dir}
              linkTo={(r) => `/players/${r.player.playerId}`}
              limit={visibleCount}
              onSortChange={(sv) => setSortInfo((prev) => {
                const text = sortOrderLabel(sv.label, sv.dir === "desc");
                return prev.tab === tab && prev.text === text ? prev : { tab, text };
              })}
            />
          </div>
          </PlayerNamePool>
          {visibleCount < tableRows.length && (
            <button className="load-more-button" type="button" onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}>
              もっと見る（あと{tableRows.length - visibleCount}人）
            </button>
          )}
          {tab === "misc" && <RuleChangeFootnote seasons={[season]} playerPeriod={periodActive} />}
          <OnCourtShareNote tab={tab} rows={tableRows.map((r) => ({ season, gamesPlayed: r.ctx?.raw.gamesPlayed ?? 0, ocGames: r.ctx?.raw.ocGames ?? 0 }))} />
          {tab === "onoff" && <OnOffNote seasons={[season]} periodSelected={periodActive} />}
          {tab === "tts" && (
            <>
              {playerTtsBlocked && <p className="page-subtitle">{PLAYER_TTS_FILTER_NOTE}</p>}
              {!playerTtsLoading && !playerTtsFile && <p className="page-subtitle">このシーズンの選手の Time to Shot を読み込めませんでした（「-」にしています）。</p>}
            </>
          )}
          {periodActive && period === "ot" && <p className="rule-change-footnote">※ {OVERTIME_GAMES_NOTE}</p>}
          {periodActive && period !== "clutch" && gameType !== "regular" && hasShortGameSeason([season]) && <p className="rule-change-footnote">※ {shortGamesPeriodNote(league)}</p>}
          {periodActive && period !== "clutch" && gameType !== "playoff" && hasManualBoxscoreSeason([season]) && <p className="rule-change-footnote">※ {MANUAL_BOXSCORE_PERIOD_NOTE}</p>}
          {periodActive && <p className="rule-change-footnote">※ G と平均の分母は、{subsetPeriod ? "その区間に出た試合" : "出場した試合"}の数です。DD2・TD3・PTS10 は試合全体でしか判定できないので「-」です。</p>}
          {rookieKindOf(classificationFilter) === "rookie" && <p className="rule-change-footnote">※ {rookieNote(league)}</p>}
          <ClassificationNotes filter={classificationFilter} scope="season" />
        </>
      )}
      </div>
    </div>
  );
}

/** 歴代記録のファイルを最後に書き換えた日（日本時間）。内容に変化が無い日は書き換えないので、最後に順位や値が変わった日になる */
function formatRankingsUpdatedAt(iso: string): string {
  return new Date(iso).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" });
}

// 「歴代記録」タブ。data/league-player-rankings.json（scripts/aggregate-league-player-rankings.ts、
// 夜間実行で毎晩作り直す）を使い、過去在籍した全選手横断で通算成績（PLAYER_CAREER_TOTAL_DEFS）の
// ランキングを表示する。チーム版のLeagueRecordsTabと同じ構成（ホーム/アウェイ/トータル・
// レギュラー/プレーオフ/合算の切り替え＋項目ピッカー）だが、通算成績のみでカテゴリ切り替えは
// 無い（クラブレコード相当は今回のスコープ外、ユーザー指定）。順位・対象選手数はJSON側で
// 既に算出済みのため、フロントエンドは項目・ホーム/アウェイ/トータル・レギュラー/プレーオフ/
// 合算を選んで該当の[gameType][statKey][playerId]テーブルをrank昇順に並べ替えるだけでよい

const PLAYER_RECORDS_CATEGORY_PARAM = enumParam<"career" | "premier">("cat", ["career", "premier"], "career");

/** 範囲「歴代」。カテゴリ: 通算成績（全選手の通算の順位）／B.PREMIER（旧B1）レコード（全シーズンの1試合の記録。DESIGN.md 188章） */
function LeaguePlayerRecordsTab() {
  const league = useLeague();
  const [category, setCategory] = useUrlState(PLAYER_RECORDS_CATEGORY_PARAM, "career");
  const categoryAxis = simpleSelectAxis({
    id: "playerRecordsCategory",
    label: "カテゴリ",
    options: [
      { value: "career", label: "通算成績" },
      { value: "premier", label: `${leagueScopeLabel(league, true)} レコード` },
    ],
    value: category,
    defaultValue: "career",
    onChange: (v) => setCategory(v as "career" | "premier"),
  });
  return category === "premier" ? <LeaguePlayerGameRecords categoryAxis={categoryAxis} /> : <LeaguePlayerCareerRecords categoryAxis={categoryAxis} />;
}

function LeaguePlayerCareerRecords({ categoryAxis }: { categoryAxis: FilterAxis }) {
  const league = useLeague();
  const { data: file, loading } = useJsonData(() => fetchLeaguePlayerCareerTop(league), [league]);

  const [venue, setVenue] = useUrlState(VENUE_PARAM, "total");
  const [gameType, setGameType] = useUrlState(GAME_TYPE_PARAM, "regular");

  const table = file ? (venue === "total" ? file.career : venue === "home" ? file.careerHome : file.careerAway)[gameType] : undefined;
  // 各項目の1位（同じ値の選手が複数いれば、先頭の1人と「ほか◯人」）
  const cards = PLAYER_CAREER_TOTAL_DEFS.flatMap((def) => {
    const top = (table?.[def.key] ?? []).filter((e) => e.rank === 1);
    const first = top[0];
    const info = first ? file?.players[first.playerId] : undefined;
    return first && info ? [{ def, first, info, others: top.length - 1 }] : [];
  });

  // 回数・在籍の項目（各選手の最新の累計。会場・試合区分には依らない）の1位
  const countCards = PLAYER_COUNT_ITEMS.flatMap((def) => {
    const top = (file?.careerCounts?.[def.key] ?? []).filter((e) => e.rank === 1);
    const first = top[0];
    const info = first ? file?.players[first.playerId] : undefined;
    return first && info ? [{ def, first, info, others: top.length - 1 }] : [];
  });

  return (
    <div>
      <p className="page-subtitle">
        過去在籍した全選手横断の通算成績（毎日1回、前日までの試合結果を取り込んだあとに作り直します。最終更新
        {" "}{file ? formatRankingsUpdatedAt(file.generatedAt) : "-"}）。各項目の1位です。押すとランキングの個人「通算記録」の同じ項目へ移ります
      </p>

      <FilterBar
        simple
        stateKey="players:records"
        axes={[categoryAxis, leagueVenueAxis(venue, setVenue), gameTypeAxis(gameType, setGameType, null)]}
      />

      <ConditionTitle title="歴代記録 通算成績：各項目の1位" conditions={composeLabels(leagueVenueLabels(venue), gameTypeLabels(gameType, null))} />

      {loading ? (
        <p className="loading">読み込み中...</p>
      ) : cards.length === 0 ? (
        <p className="empty-message">データがありません</p>
      ) : (
        <PlayerNamePool names={[...cards, ...countCards].map((c) => c.info.name)}>
          <div className="career-highs-grid">
            {cards.map(({ def, first, info, others }) => (
              <CareerLeaderCard
                key={def.key}
                label={statJa(def.label)}
                valueText={formatLeaguePlayerRecordValue(def.key, first.value)}
                name={<ResponsivePlayerName name={info.name} />}
                sub={
                  <>
                    <ResponsiveTeamName teamId={info.teamId} name={info.teamName} always chip />・{info.latestSeason}シーズンまで
                  </>
                }
                otherCount={others}
                unit="人"
                to={careerRecordRankingUrl({ mode: "player", venue, gameType, statKey: def.key })}
              />
            ))}
          </div>
          {countCards.length > 0 && (
            <>
              <h3 className="career-highs-subheading">回数・在籍（各選手の最新の累計。会場・試合区分には依りません）</h3>
              <div className="career-highs-grid">
                {countCards.map(({ def, first, info, others }) => (
                  <CareerLeaderCard
                    key={def.key}
                    label={def.label}
                    valueText={`${first.value}${def.unit}`}
                    name={<ResponsivePlayerName name={info.name} />}
                    sub={
                      <>
                        <ResponsiveTeamName teamId={info.teamId} name={info.teamName} always chip />・{info.latestSeason}シーズンまで
                      </>
                    }
                    otherCount={others}
                    unit="人"
                    to={careerRecordRankingUrl({ mode: "player", venue, gameType, statKey: `${CAREER_CONDITION_KEY_PREFIX}${def.key}` })}
                  />
                ))}
              </div>
            </>
          )}
        </PlayerNamePool>
      )}
    </div>
  );
}

// 「歴代アワード」タブ。data/player-awards.json（PlayerAwardsFile、シーズン非依存のRecord<
// playerId, PlayerAwardEntry[]>）を、チーム版の「歴代王者」タブ（ChampionsTab）と同じ発想で
// シーズン軸の年表として表示する（ユーザー依頼2026-09-04）。取得済みの全区分
// （MVP・ベストファイブ・新人賞・各部門王等）が対象。
//
// 部門別表彰（得点王等）は末尾に"(B1)"のような`category`を持ち、年間表彰（MVP・ベストファイブ・
// 新人賞等）は`category`を持たない、という既存データの性質（44-2章）をそのままグループ分けの
// 判定に使う（要件2: 年間表彰と部門別表彰を分ける）。
//
// PlayerAwardEntryにはplayerIdとseason・賞名・categoryしか無く、選手名・所属チームは
// 含まれていないため、その受賞シーズンのplayers.json（PlayerSummary、B.PREMIER=B1のみ）から
// 解決する（players-master.jsonは「最近確認できた」所属のスナップショットのため、受賞シーズン
// 時点の所属とズレうる。歴代記録タブと同じ理由でシーズン別のplayers.jsonを優先する）。
// ただし部門別表彰にはB2区分（例:「得点王(B2)」）も含まれ、その受賞者はB.PREMIER側の
// players.jsonには登場しない（B.ONEのシーズン別バックフィルは2025-26のみ、DESIGN.md参照）。
// この場合のみ、季非依存のplayers-master.jsonから名前・チームをフォールバック解決する
// （「最近確認できた」値のため、受賞当時と異なるチーム名になりうる点は許容する）。個人詳細ページへの
// リンクは、歴代記録タブのlatestSeason方式とは異なり、その受賞シーズン自体をそのまま
// `?season=`に付ける（要件1。B.PREMIER受賞者はそのシーズンのplayers.jsonに選手が存在するため、
// 引退・移籍済み選手でも「選手が見つかりませんでした」を確実に回避できる）。
// ⚠️ 既知の制約: B2区分の受賞者はPlayerDetailPage側が常にcategory="premier"のplayers.jsonしか
// 参照しないため（サイト全体の既存の仕様、B.ONEの個人詳細ページ自体が未対応）、リンク自体は
// 生成されるが遷移先は「選手が見つかりませんでした」になる。今回のタブ固有の不具合ではなく、
// B.ONEバックフィルが2025-26シーズンのみ（DESIGN.md 14章）という既存のスコープ制約のため対応外
const ANNUAL_AWARD_ORDER = [
  "レギュラーシーズン最優秀選手賞",
  "チャンピオンシップMVP",
  "ファイナル賞",
  "プレーオフMVP",
  "レギュラーシーズンベストファイブ",
  "最優秀新人賞",
  "新人賞ベストファイブ",
];
const STAT_AWARD_ORDER = ["得点王", "リバウンド王", "アシスト王", "スティール王", "ブロック王", "ベスト3P成功率賞", "ベストFT成功率賞"];

interface AwardTimelineEntry {
  playerId: string;
  name: string;
  category?: string;
}

function awardsBySeasonFrom(awards: PlayerAwardsFile): Map<string, AwardTimelineEntry[]> {
  const map = new Map<string, AwardTimelineEntry[]>();
  for (const [playerId, entries] of Object.entries(awards)) {
    for (const e of entries) {
      const arr = map.get(e.season) ?? [];
      arr.push({ playerId, name: e.name, category: e.category });
      map.set(e.season, arr);
    }
  }
  return map;
}

function awardSortIndex(order: string[], name: string): number {
  const idx = order.indexOf(name);
  return idx === -1 ? order.length : idx;
}

function awardLabel(name: string, category: string | undefined): string {
  return category ? `${name}(${category})` : name;
}

function PlayerAwardsTimelineTab() {
  const league = useLeague();
  // B.ONE は旧B2＋B.ONE の個人賞（data/one/player-awards.json。DESIGN.md 506-14章）
  const { data: awards, loading: awardsLoading, error: awardsError } = useJsonData(() => fetchPlayerAwards(league), [league]);
  const { data: playersMaster } = useJsonData(() => fetchPlayersMaster(), []);
  const playersMasterById = useMemo(
    () => new Map((playersMaster ?? []).map((p) => [p.playerId, p])),
    [playersMaster],
  );

  const awardsBySeason = useMemo(
    () => (awards ? awardsBySeasonFrom(awards) : new Map<string, AwardTimelineEntry[]>()),
    [awards],
  );
  const seasonsDesc = useMemo(() => [...awardsBySeason.keys()].sort().reverse(), [awardsBySeason]);

  const [playersBySeason, setPlayersBySeason] = useState<Map<string, PlayerSummary[]> | null>(null);
  const [playersLoading, setPlayersLoading] = useState(true);

  useEffect(() => {
    if (seasonsDesc.length === 0) {
      setPlayersBySeason(new Map());
      setPlayersLoading(false);
      return;
    }
    let cancelled = false;
    setPlayersLoading(true);
    Promise.all(
      seasonsDesc.map(async (s): Promise<readonly [string, PlayerSummary[]]> => {
        try {
          return [s, await fetchPlayers(s, league)] as const;
        } catch {
          return [s, []] as const;
        }
      }),
    )
      .then((results) => {
        if (!cancelled) setPlayersBySeason(new Map(results));
      })
      .finally(() => {
        if (!cancelled) setPlayersLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [seasonsDesc, league]);

  if (awardsLoading) return <p className="loading">読み込み中...</p>;
  if (awardsError) return <p className="error-message">{awardsError}</p>;
  if (!awards) return <p className="empty-message">データがありません</p>;

  return (
    <div>
      <p className="page-subtitle">
        シーズン別の個人受賞歴年表（MVP・チャンピオンシップMVP・ファイナル賞・プレーオフMVP・ベストファイブ・新人賞・各部門王等、取得済みの全区分）。選手名クリックで受賞シーズン時点の個人詳細ページへ遷移できる
      </p>

      {playersLoading && !playersBySeason ? (
        <p className="loading">読み込み中...</p>
      ) : seasonsDesc.length === 0 ? (
        <p className="empty-message">受賞データがありません</p>
      ) : (
        <div className="award-timeline">
          {seasonsDesc.map((season) => {
            const entries = awardsBySeason.get(season) ?? [];
            const annual = entries
              .filter((e) => e.category === undefined)
              .sort((a, b) => awardSortIndex(ANNUAL_AWARD_ORDER, a.name) - awardSortIndex(ANNUAL_AWARD_ORDER, b.name));
            const stat = entries
              .filter((e) => e.category !== undefined)
              .sort((a, b) => {
                const byName = awardSortIndex(STAT_AWARD_ORDER, a.name) - awardSortIndex(STAT_AWARD_ORDER, b.name);
                return byName !== 0 ? byName : (a.category ?? "").localeCompare(b.category ?? "");
              });
            const playerLookup = new Map((playersBySeason?.get(season) ?? []).map((p) => [p.playerId, p]));

            const seasonNames = entries.map((e) => playerLookup.get(e.playerId)?.name ?? playersMasterById.get(e.playerId)?.name ?? "");
            return (
              <PlayerNamePool names={seasonNames} key={season}>
              <div className="award-season-block">
                <h2 className="award-season-heading">{season}</h2>
                <div className="award-season-groups">
                  {annual.length > 0 && (
                    <div className="honors-group award-group">
                      <h3>年間表彰</h3>
                      <ul>
                        {annual.map((e, i) => (
                          <AwardEntryRow
                            key={`${e.playerId}-${e.name}-${i}`}
                            entry={e}
                            season={season}
                            player={playerLookup.get(e.playerId)}
                            master={playersMasterById.get(e.playerId)}
                          />
                        ))}
                      </ul>
                    </div>
                  )}
                  {stat.length > 0 && (
                    <div className="honors-group award-group">
                      <h3>部門別表彰</h3>
                      <ul>
                        {stat.map((e, i) => (
                          <AwardEntryRow
                            key={`${e.playerId}-${e.name}-${e.category}-${i}`}
                            entry={e}
                            season={season}
                            player={playerLookup.get(e.playerId)}
                            master={playersMasterById.get(e.playerId)}
                          />
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
              </PlayerNamePool>
            );
          })}
        </div>
      )}
    </div>
  );
}

function AwardEntryRow({
  entry,
  season,
  player,
  master,
}: {
  entry: AwardTimelineEntry;
  season: string;
  player: PlayerSummary | undefined;
  master: PlayerMasterEntry | undefined;
}) {
  const name = player?.name ?? master?.name ?? entry.playerId;
  const team = player
    ? teamShortName(player.teamId, player.teamName)
    : master
      ? teamShortName(master.teamId, master.teamName)
      : undefined;
  const teamId = player?.teamId ?? master?.teamId;
  return (
    <li className="award-entry">
      <Link to={`/players/${entry.playerId}?season=${season}`} className="cell-link">
        <span className="player-cell">
          <PlayerPhoto playerId={entry.playerId} size={32} className="player-cell-photo" season={season} teamId={teamId} />
          <span className="rank-name-cell">
            <span className="rank-name">
              <ResponsivePlayerName name={name} />
            </span>
            <span className="rank-sublabel">
              {awardLabel(entry.name, entry.category)}
              {team ? "・" : ""}
              {team && teamId ? <TeamChip teamId={teamId}>{team}</TeamChip> : team}
            </span>
          </span>
        </span>
      </Link>
    </li>
  );
}

// 「直近成績」タブ。チーム版RecentFormTab（TeamsListPage.tsx）と同じ考え方で、直近5試合/
// 直近10試合の成績を軸にした選手ランキングを表示する（ユーザー依頼2026-09-05）。対象は
// このシーズンのplayers.jsonに登場する全選手（移籍選手も直近所属チームでそのまま扱う、
// 既存の「全選手スタッツ」タブと同じ前提）。表示項目はチーム版の構成（得点/失点/勝率/
// レーティング等）を選手向けに読み替え、基本スタッツ（PTS/REB/AST/STL/BLK/TOV）・シュート
// 効率（FG%/3P%/FT%/eFG%/TS%）・EFF（貢献度）・+/-・対戦相手の加重平均勝率を対象にした（要件2）。
//
// データソース: 全選手分のPlayerGameLogを一括取得し（既存のMisc/スコアリングタブと同じ方式、
// タブを開いたときに1回だけ取得する）、situational.tsのfilterGameLogs({range:{kind:"recent",
// n}, includePlayoffs:true})でその選手の直近N試合に絞り込む。EFFはshared/formulas.tsのeff()を、
// 絞り込んだ直近N試合分のEffTotals合計値に対して1回だけ適用する（シーズン集計・チーム版
// ORtg/DRtgと同じ「合計してから式を1回適用する」方針、非線形性を避けるため）。対戦相手の
// 加重平均勝率は、チーム版と全く同じbuildRecordsBeforeGame()（48章）をそのまま再利用する
// （対戦相手はチーム単位のため、選手のopponentTeamIdでそのまま引ける）。
//
// 要件4: 出場機会が極端に少ない選手（直近5試合中1試合のみ出場等）が上位に出やすい問題への
// 対処として、直近N試合中の出場試合数がN/2未満（切り上げ。N=5→3試合未満、N=10→5試合未満）の
// 選手はランキング対象から除外する。ランキングページ本体の掲載基準
// （statDefs.tsのMIN_GAMES_PLAYED_RATIO_FOR_RANKING）と同じ「出場が少ない選手を除いてから
// 比較する」考え方を、「直近N試合」という短い窓に合わせて適用したもの

interface PlayerRecentFormRow {
  player: PlayerSummary;
  gamesPlayed: number;
  gamesStarted: number;
  minAvg: number;
  ptsAvg: number;
  rebAvg: number;
  astAvg: number;
  stlAvg: number;
  blkAvg: number;
  stocksAvg: number;
  tovAvg: number;
  fgPct: number;
  tpPct: number;
  ftPct: number;
  efgPctValue: number;
  tsPctValue: number;
  effValue: number;
  plusMinusAvg: number;
  /** 対戦相手のその試合時点までの勝率の単純平均。算出対象の試合が1件も無ければundefined */
  oppWinPctAvg: number | undefined;
}

function PlayerRecentFormTab({ season, league }: { season: string; league: League }) {
  const { data: players, loading: playersLoading, error: playersError } = useJsonData(() => fetchPlayers(season, league), [season, league]);

  const [gameLogs, setGameLogs] = useState<Map<string, PlayerGameLog[]> | null>(null);
  const [gameLogsLoading, setGameLogsLoading] = useState(true);
  const [summaries, setSummaries] = useState<GameSummary[] | null>(null);
  const [recentN, setRecentN] = useUrlState(RECENT_N_PARAM, 5);

  useEffect(() => {
    if (!players) return;
    let cancelled = false;
    setGameLogsLoading(true);
    setGameLogs(null);
    Promise.all(
      players.map(async (p): Promise<readonly [string, PlayerGameLog[]]> => {
        try {
          return [p.playerId, await fetchPlayerGameLogs(season, p.playerId, league)] as const;
        } catch {
          return [p.playerId, [] as PlayerGameLog[]] as const;
        }
      }),
    )
      .then((results) => {
        if (!cancelled) setGameLogs(new Map(results));
      })
      .finally(() => {
        if (!cancelled) setGameLogsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [players, season, league]);

  // 「対戦相手の加重平均勝率」用。チーム版RecentFormTabと同じbuildRecordsBeforeGame()（48章の
  // 対勝率別フィルタと同じロジック）をそのまま再利用し、各対戦相手のその試合時点までの
  // 勝敗数を求める
  useEffect(() => {
    let cancelled = false;
    setSummaries(null);
    fetchGameSummaries(season, league)
      .then((s) => {
        if (!cancelled) setSummaries(s);
      })
      .catch(() => {
        // 対戦相手の加重平均勝率が算出できなくなるだけなので、失敗しても他の項目は継続する
      });
    return () => {
      cancelled = true;
    };
  }, [season, league]);

  const opponentRecords = useMemo<Map<string, Map<string, RecordBeforeGame>> | undefined>(
    () => (summaries ? buildRecordsBeforeGame(summaries) : undefined),
    [summaries],
  );

  const seasonStartYear = Number(season.split("-")[0]);
  const minGames = MIN_GAMES_FOR_PLAYER_RECENT_FORM[recentN];

  const rows: PlayerRecentFormRow[] = useMemo(() => {
    if (!players || !gameLogs) return [];
    return players
      .map((player): PlayerRecentFormRow => {
        const logs = gameLogs.get(player.playerId) ?? [];
        const recentLogs = filterGameLogs(logs, { range: { kind: "recent", n: recentN }, includePlayoffs: true }, undefined, undefined, undefined, undefined, league);
        const gamesPlayed = recentLogs.length;
        const sum = (pick: (g: PlayerGameLog) => number) => recentLogs.reduce((s, g) => s + pick(g), 0);
        const ptsSum = sum((g) => g.pts);
        const fgmSum = sum((g) => g.fgm);
        const fgaSum = sum((g) => g.fga);
        const tpmSum = sum((g) => g.tpm);
        const tpaSum = sum((g) => g.tpa);
        const ftmSum = sum((g) => g.ftm);
        const ftaSum = sum((g) => g.fta);
        const effValue = eff(
          seasonStartYear,
          {
            pts: ptsSum,
            ast: sum((g) => g.ast),
            blk: sum((g) => g.blk),
            stl: sum((g) => g.stl),
            reb: sum((g) => g.reb),
            tov: sum((g) => g.tov),
            pf: sum((g) => g.pf),
            fgm: fgmSum,
            fga: fgaSum,
            ftm: ftmSum,
            fta: ftaSum,
            foulsDrawn: sum((g) => g.foulsDrawn),
            blockedAgainst: sum((g) => g.blockedAgainst),
            technicalFouls: sum((g) => g.technicalFouls),
          },
          gamesPlayed,
        );
        const oppWinPctAvg = computeOpponentWinPctAvg(recentLogs, opponentRecords);
        return {
          player,
          gamesPlayed,
          gamesStarted: recentLogs.filter((g) => g.isStarter).length,
          minAvg: safeDiv(sum((g) => g.min), gamesPlayed),
          ptsAvg: safeDiv(ptsSum, gamesPlayed),
          rebAvg: safeDiv(sum((g) => g.reb), gamesPlayed),
          astAvg: safeDiv(sum((g) => g.ast), gamesPlayed),
          stlAvg: safeDiv(sum((g) => g.stl), gamesPlayed),
          blkAvg: safeDiv(sum((g) => g.blk), gamesPlayed),
          stocksAvg: safeDiv(sum((g) => g.stl) + sum((g) => g.blk), gamesPlayed),
          tovAvg: safeDiv(sum((g) => g.tov), gamesPlayed),
          fgPct: safeDiv(fgmSum, fgaSum),
          tpPct: safeDiv(tpmSum, tpaSum),
          ftPct: safeDiv(ftmSum, ftaSum),
          efgPctValue: efgPct(fgmSum, tpmSum, fgaSum),
          tsPctValue: tsPct(ptsSum, fgaSum, ftaSum),
          effValue,
          plusMinusAvg: safeDiv(sum((g) => g.plusMinus), gamesPlayed),
          oppWinPctAvg,
        };
      })
      .filter((r) => r.gamesPlayed >= minGames);
  }, [players, gameLogs, recentN, opponentRecords, seasonStartYear, minGames, league]);

  const columns: Column<PlayerRecentFormRow>[] = [
    {
      key: "name",
      label: "選手",
      align: "left",
      sortValue: (r) => r.player.name,
      render: (r) => (
        <span className="player-cell">
          <PlayerPhoto playerId={r.player.playerId} size={44} className="player-cell-photo player-cell-photo-lg" season={season} teamId={r.player.teamId} />
          <span className="player-cell-name">
        <ResponsivePlayerName name={r.player.name} />
      </span>
        </span>
      ),
    },
    {
      key: "team",
      label: "チーム",
      align: "left",
      sortValue: (r) => teamNameSortValue(r.player.teamId, r.player.teamName),
      format: (r) => teamShortName(r.player.teamId, r.player.teamName),
      render: (r) => <TeamChip teamId={r.player.teamId}>{teamShortName(r.player.teamId, r.player.teamName)}</TeamChip>,
    },
    { key: "g", label: "G", sortValue: (r) => r.gamesPlayed, format: (r) => String(r.gamesPlayed) },
    { key: "gs", label: "GS", sortValue: (r) => r.gamesStarted, format: (r) => String(r.gamesStarted) },
    {
      key: "min",
      label: "MIN",
      sortValue: (r) => r.minAvg,
      format: (r) => formatMinutesFromSeconds(Math.round(r.minAvg * 60)),
    },
    { key: "pts", label: "PTS", sortValue: (r) => r.ptsAvg, format: (r) => formatDecimal(r.ptsAvg) },
    { key: "reb", label: "TR", sortValue: (r) => r.rebAvg, format: (r) => formatDecimal(r.rebAvg) },
    { key: "ast", label: "AST", sortValue: (r) => r.astAvg, format: (r) => formatDecimal(r.astAvg) },
    { key: "stl", label: "STL", sortValue: (r) => r.stlAvg, format: (r) => formatDecimal(r.stlAvg) },
    { key: "blk", label: "BLK", sortValue: (r) => r.blkAvg, format: (r) => formatDecimal(r.blkAvg) },
    { key: "stocks", label: "STOCKS", sortValue: (r) => r.stocksAvg, format: (r) => formatDecimal(r.stocksAvg) },
    { key: "tov", label: "TOV", sortValue: (r) => r.tovAvg, format: (r) => formatDecimal(r.tovAvg) },
    { key: "fgpct", label: "FG%", sortValue: (r) => r.fgPct, format: (r) => formatPct(r.fgPct) },
    { key: "3ppct", label: "3P%", sortValue: (r) => r.tpPct, format: (r) => formatPct(r.tpPct) },
    { key: "ftpct", label: "FT%", sortValue: (r) => r.ftPct, format: (r) => formatPct(r.ftPct) },
    { key: "efgpct", label: "eFG%", sortValue: (r) => r.efgPctValue, format: (r) => formatPct(r.efgPctValue) },
    { key: "tspct", label: "TS%", sortValue: (r) => r.tsPctValue, format: (r) => formatPct(r.tsPctValue) },
    { key: "eff", label: "EFF", sortValue: (r) => r.effValue, format: (r) => formatDecimal(r.effValue) },
    { key: "plusMinus", label: "+/-", sortValue: (r) => r.plusMinusAvg, format: (r) => formatSigned(r.plusMinusAvg) },
    {
      key: "oppWinPct",
      label: "対戦相手の加重平均勝率",
      sortValue: (r) => r.oppWinPctAvg ?? -1,
      format: (r) => (r.oppWinPctAvg !== undefined ? formatPct(r.oppWinPctAvg) : "-"),
    },
  ];

  if (playersLoading) return <p className="loading">読み込み中...</p>;
  if (playersError) return <p className="error-message">{playersError}</p>;
  if (!players || players.length === 0) return <p className="empty-message">データがありません</p>;

  return (
    <div>
      <GlossaryNote anchor={GLOSSARY_ANCHORS.recentForm} label="直近成績" scope={`${season}シーズン、直近${recentN}試合中${minGames}試合以上出場した選手の成績です（レギュラーシーズン・${postseasonLabel(season)}合算）。`} />
      <FilterBar
        simple
        stateKey="players:recent"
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
        title={`${season}シーズン 個人直近成績`}
        conditions={composeLabels(`直近${recentN}試合`, gameTypeLabels("both", season), `直近${recentN}試合中${minGames}試合以上出場`)}
      />
      {gameLogsLoading || !gameLogs ? (
        <p className="loading">読み込み中...</p>
      ) : rows.length === 0 ? (
        <p className="empty-message">この条件では該当選手がいません</p>
      ) : (
        <PlayerNamePool names={rows.map((r) => r.player.name)}>
          <div className="table-scroll">
            <SortableTable
              rowNumbers
              columns={columns}
              rows={rows}
              rowKey={(r) => r.player.playerId}
              defaultSortKey="pts"
              linkTo={(r) => `/players/${r.player.playerId}`}
            />
          </div>
        </PlayerNamePool>
      )}
    </div>
  );
}
