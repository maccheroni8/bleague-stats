import { isTovBallKey, tovBallsBlock, tovBallsShortReason, TOV_BALLS_CLASS_REASON, TOV_BALLS_FAILED, TOV_BALLS_SEASON_REASON } from "../lib/tovBalls";
import { useDropUnavailableHalf } from "../lib/useDropUnavailableHalf";
import { PageTitleRow } from "../components/HeaderActions";
import { RankedList, type RankableStat } from "../components/RankedList";
import { teamChipColor } from "../lib/teamChipColors";
import { teamColorOf } from "../lib/teamSeasonColors";
import { RankingPresets } from "../components/RankingPresets";
import { PlayerGameRecordRanking } from "../components/PlayerGameRecordRanking";
import { TeamGameRecordRanking } from "../components/TeamGameRecordRanking";
import { TeamAttendanceRanking, ATTENDANCE_SCOPE_PARAM } from "../components/TeamAttendanceRanking";
import { TeamSeasonRecordRanking } from "../components/TeamSeasonRecordRanking";
import { PlayerCareerRecordRanking, TeamCareerRecordRanking } from "../components/CareerRecordRanking";
import { ALLTIME_HEAVY_REASON, PlayerAllTimeRanking, TeamAllTimeRanking, type TeamRowsOf } from "../components/AllTimeSeasonRanking";
import { DEFAULT_ROLE_SHARE_PERCENT, ROLE_PARAM, ROLE_SHARE_PARAM, roleAxis, roleLabels } from "../lib/appearanceRole";
import { canonicalStatKey, MOVED_TO_SCORING_KEYS } from "../lib/statKeyAliases";
import { isPaint2Key, paintOf, paintRankable, paintRecord } from "../lib/teamPaint2";
import { noGamesRanking, teamRecordText, yahooRecordByTeam } from "../lib/teamRankingRecord";
import type { AllTeamsRow } from "../lib/teamStatsColumns";
import { useCompareCleanup, useFoulConditionCleanup, useFoulStatKeyCleanup, useRookieFilterCleanup, useSeasonFilterCleanup } from "../lib/seasonFilterCleanup";
import { CompareNotes, compareAxis, compareView } from "../components/SeasonCompareParts";
import { otherLeagueNote, otherLeagueOf, otherLeaguePrevBlocked } from "../lib/otherLeaguePrev";
import { COMPARE_LABEL, COMPARE_PARAM, compareUnsupportedReason, oneCompareReason, previousSeason } from "../lib/seasonCompare";
import { postseasonLabel } from "../lib/postseasonLabels";
import { isPastSeason } from "../lib/season";
import { useEffect, useMemo, useRef, useState } from "react";
import { formerSeasonSuffix, isFormerOneSeason, useLeague, type League } from "../lib/league";
import {
  ONE_RANKING_FORCED_TOV_REASON,
  ONE_RANKING_SHOOTING_REASON,
} from "../lib/leagueAvailability";
import { useAchievableSupport } from "../lib/achievableSupport";
import { ACHIEVABLE_PARAM } from "../lib/achievableGames";
import { AchievableCheckbox } from "../components/AchievableCheckbox";
import { EligibilitySlider } from "../components/EligibilitySlider";
import { GamesPlayedRatioSlider } from "../components/GamesPlayedRatioSlider";
import { CATEGORY_LABELS } from "../lib/categoryLabels";
import { fetchPlayerPageSeasons, fetchTeamColors } from "../lib/data";
import { useJsonData } from "../lib/useJsonData";
import { useLeagueBiweekPeriods } from "../lib/useLeagueBiweekPeriods";
import { ExportImageButton } from "../components/ExportImageButton";
import { ExportTarget } from "../components/ExportTarget";
import { ConditionTitle } from "../components/ConditionTitle";
import { RuleChangeFootnote } from "../components/RuleChangeFootnote";
import { isMixedTableTf, playerPeriodFoulUnavailable } from "../lib/foulColumns";
import { isRuleChangeStatKey } from "../lib/ruleChange";
import { TeamLogo } from "../components/TeamLogo";
import { PlayerPhoto } from "../components/PlayerPhoto";
import { BOXSCORE_TABS } from "../components/BoxscoreTable";
import { FilterBar } from "../components/FilterBar";
import {
  classificationAxis,
  rookieAxis,
 
  displayModeAxis,
  gameTypeAxis,
  multiSelectAxis,
  periodAxis,
  perspectiveAxis,
  simpleSelectAxis,
  situationalAxes,
  statItemAxis,
  type FilterAxis,
} from "../lib/filterAxes";
import { statJa } from "../lib/statNames";
import { teamShortName } from "../../shared/teamNames";
import { TeamChip } from "../components/TeamChip";
import type { SituationalFilter } from "../lib/situational";
import { biweekPeriodIndexOfRange } from "../lib/biweekSituation";
import { ACHIEVABLE_HIDDEN_REASONS, isSeasonRatio, ratioScopeOf, scopedRatioLabels, type RatioScope } from "../lib/playerSituationScope";
import { SEASON_BOX_TABS } from "../lib/playerSeasonBoxscore";
import { SHOT_TYPE_DISPLAY_ORDER, shotTypeLabel } from "../lib/shotTypeBreakdown";
import {
  isSplitClassificationGroup,
  includesSplitClassification,
  isRookieFilter,
  rookieKindOf,
  withRookie,
  classPartOf,
  classificationFilterLabel,
  positionFilterOptions,
  selectedPositionLabels,
  SPLIT_CLASSIFICATION_UNAVAILABLE_REASON,
  splitClassificationBlocked,
  splitClassificationSeason,
  type PlayerGroupFilter,
} from "../lib/classificationFilter";
import { ClassificationNotes } from "../components/ClassificationNotes";
import type { TeamPerspective } from "../lib/teamStatsColumns";
import type { SeasonDisplayMode } from "../lib/playerSeasonBoxscore";
import { criterionArgs, criterionConditionsParam, criterionItem, legacyExtraThreshold, seedConditions, withoutCriterion } from "../lib/minCriterion";
import { SHOT_PCT_MIN_ATTEMPTS_FACTOR } from "../lib/playerRankingEligibility";
import { EXTRA_ELIGIBILITY_RULES, MIN_GAMES_PLAYED_RATIO_FOR_RANKING } from "../lib/playerRankingEligibility";
import {
  buildExportFilename,
  classificationLabels,
  classificationConditionLabels,
  composeLabels,
  displayModeLabels,
  eligibilityLabels,
  multiSelectLabels,
  gameTypeLabels,
  perspectiveLabels,
  periodLabels,
  periodTitleHead,
  type PeriodTitleHead,
  teamClassLabels,
  SEASON_TOTAL_ONLY_LABELS,
  SITUATIONAL_DEFAULT_LABEL,
  rangeScopeLabel,
  situationalFilterLabels,
  LABEL_SEPARATOR,
} from "../lib/conditionLabels";
import { hasRelatedStats } from "../lib/rankingRelatedStats";
import { HeightWeightNote } from "../components/HeightWeightNote";
import { AGE_BASE_NOTE, ageBaseDateLabel } from "../lib/age";
import { positionText } from "../lib/profileMark";
import type { PlayerSummary, TeamColors } from "../../shared/types";
import { useTeamLabel } from "../lib/teamLabel";
import { usePlayerLabel } from "../lib/playerLabel";
import { CRITERION_KEY, DEFAULT_STAT_CONDITIONS, mergedStatConditionParts, mergedStatConditionsTitle } from "../lib/statConditions";
import { statConditionsBarExtra } from "../components/StatConditionsEditor";
import { RANK_SITUATION_PARAM, rankSituationAxis, situationCompareReason } from "../lib/rankingSituation";
import { clearUrlParams, deleteUrlParams, enumParam, numberParam, situationalParam, statConditionsParam, stringParam, useUrlState, type UrlCodec } from "../lib/urlState";
import { opponentDivisionChoices, seasonDivisions } from "../lib/divisionGroups";
import { CLASSIFICATION_PARAM, DISPLAY_MODE_PARAM, GAME_TYPE_PARAM, PAIR_UNIT_PARAM, PERSPECTIVE_PARAM, PLAYER_SEASON_PERIOD_PARAM, POSITION_PARAM, RECORDS_SCOPE_PARAM, PLAYER_GROUP_PARAM, TEAM_SEASON_PERIOD_PARAM } from "../lib/urlFilterParams";
import { CLUTCH_RATIO_DEFAULT, CLUTCH_RATIO_STEP, clutchRatioLabel, OVERTIME_ELIGIBILITY_LABEL, OVERTIME_ELIGIBILITY_REASON, OVERTIME_GAMES_NOTE, OVERTIME_MIN_GAMES, SEASON_PERIOD_OPTIONS, subsetEligibilityLabel, subsetEligibilityReason, shortGamesPeriodNote, MANUAL_BOXSCORE_PERIOD_NOTE, hasManualBoxscoreSeason, hasShortGameSeason } from "../lib/seasonPeriod";
import { OVERTIME_MIN_TEAM_GAMES_FOR_RANKING } from "../lib/teamPeriodTotals";
import { PeriodIndexFailure } from "../components/PeriodIndexFailure";
import { PAIR_UNITS, PAIR_UNIT_LABELS } from "../lib/clutchQuery";
import { THRESHOLD_UNITS, THRESHOLD_UNIT_LABELS, THRESHOLD_UNIT_PARAM } from "../lib/thresholdParams";
import { PlayerClutchRanking } from "../components/PlayerClutchRanking";
import { PlayerThresholdRanking } from "../components/PlayerThresholdRanking";
import { PlayerLineupRanking } from "../components/PlayerLineupRanking";
import { LINEUP_UNITS, LINEUP_UNIT_LABELS } from "../lib/lineupRanking";
import { LINEUP_RANGE_PARAM, LINEUP_UNIT_PARAM } from "../lib/lineupParams";
import { AssistPairRanking } from "../components/AssistPairRanking";
import { rookieNote, ROOKIE_UNSUPPORTED_REASON, rookieSupportedSeason, useSeasonRookies } from "../lib/rookieFilter";
import {
  FORCED_TURNOVER_ITEMS,
  TURNOVER_DIRECTION_LABELS,
  isBoxscoreCategory,
  teamDefaultStatKey,
  useTeamSeasonRanking,
  MOVED_TO_MISC_KEYS,
  isClassUnavailableRankingStat,
  type TeamRankingCategory,
  type TurnoverDirection,
} from "../lib/teamSeasonRanking";
import {
  careerNote,
  DDTD_PERIOD_REASON,
  ON_COURT_SHARE_LEGACY_REASON,
  ON_COURT_SHARE_STAT_KEYS,
  onCourtShareSeasonUnsupported,
  PLAYER_CONDITION_KEYS_NEEDING_LOGS,
  PLAYER_RANK_TOP_N,
  extraRuleKey,
  PER_CONDITION_OFF_MESSAGE,
  PER_CONDITION_OFF_REASON,
  usePlayerSeasonRanking,
  type PlayerRankCategory,
} from "../lib/playerSeasonRanking";

type Mode = "team" | "player";

/** チームのランキングの保存の選択肢（全チームを出す表。保存のとき「ロゴ あり／なし」「全チーム／上位10チーム」） */
const TEAM_EXPORT_CHOICES = { media: "ロゴ", unit: "チーム", top: null } as const;


/**
 * ランキングの表・画像出力の直上に出すタイトルと、画像ファイル名。選択中の全軸を条件ラベルとして
 * 持ち、タイトル表示とファイル名を同じラベル配列から作る（src/lib/conditionLabels.ts参照）
 */
interface RankingTitleInfo {
  title: string;
  conditions: string[];
  filename: string;
}

function makeRankingTitle(
  kind: "チーム" | "個人",
  season: string,
  statLabel: string,
  conditions: string[],
  /** 個人で登録区分を選んでいるとき、タイトルの頭に付ける区分名（「日本人 スティールランキング」。DESIGN.md 470章） */
  classLabel?: string,
  /** Q別・前後半を選んでいるとき（periodTitleHead）。見出しの頭（区分名のあと）に「4Q」を付け、条件の行からは外す（DESIGN.md 548章）。ファイル名の並びは変えない */
  periodHead?: PeriodTitleHead,
): RankingTitleInfo {
  // 「4Q」と項目名の頭が別の行に離れないよう、間は改行できない空白（NBSP）にする（見出しは ConditionTitle で半角スペースと文節の切れ目だけで折り返す）
  const head = periodHead ? `${periodHead.head}\u00A0` : "";
  return {
    // 見出しは「2026-27シーズン 得点ランキング」。個人／チームの別と件数は書かない（行を見れば分かる。DESIGN.md 239章）
    title: `${season}シーズン ${classLabel ? `${classLabel} ` : ""}${head}${statLabel}ランキング`,
    conditions: periodHead ? conditions.filter((label) => label !== periodHead.conditionLabel) : conditions,
    filename: buildExportFilename([`${kind}ランキング`, season, statLabel, ...(classLabel ? [classLabel] : []), ...conditions]),
  };
}

/** 歴代（シーズン成績を過去のシーズンも合わせて並べる。DESIGN.md 494章）の見出し。「歴代 得点ランキング（シーズン成績）」 */
function allTimeTitle(statLabel: string, classLabel?: string): string {
  return `歴代 ${classLabel ? `${classLabel} ` : ""}${statLabel}ランキング（シーズン成績）`;
}
/** 歴代で個人に選べるカテゴリ（Traditional・Advanced だけ） */
const PLAYER_ALLTIME_CATEGORIES: ReadonlySet<string> = new Set(["traditional", "advanced"]);
/** 歴代で個人に選べない項目（試合ログから数える PACE・POSS） */
const PLAYER_ALLTIME_HEAVY_STATS: ReadonlySet<string> = new Set(["pace", "poss"]);
/** 歴代で選べない Shooting・Profile・Career の理由（重さではなく、シーズンの成績として並べられないため） */
const PLAYER_ALLTIME_OTHER_REASON = "歴代では選べません（シーズンごとの成績のタブではないか、記録が2023-24シーズン以降だけのため）";
/** 歴代で「合計」を選んだときの注記（シーズンの試合数がそろっていない） */
const ALLTIME_TOTAL_NOTE =
  "合計は、シーズンごとの試合数の違いをそろえていません（2019-20 は途中で打ち切り、2020-21・2021-22 は中止の試合があり、試合数が少ない。今季はシーズン途中）。詳しくは用語集。";

/** シューティングの項目（キー「{シュート種別}_2pm」等）を、シュート種別ごとのグループにする（項目数が多いため） */
function shootingStatItems(columns: { key: string; label: string }[]): { key: string; label: string; group: string }[] {
  return columns.map((c) => ({
    key: c.key,
    label: c.label,
    group: shotTypeLabel(c.key.replace(/_(2pm|2pa|2ppct|3pm|3pa|3ppct)$/, "")),
  }));
}

/**
 * ランキングのURLのキー（DESIGN.md 163章）。m＝チーム/個人、cat＝カテゴリ、stat＝項目、tov＝Forced TOV の向き、
 * elig＝掲載基準の出場率（%）、ex＝項目ごとの追加の基準。共通のキー（mode・gt・v・q・cls・pos・シチュエーション・スタッツの条件）は
 * src/lib/urlFilterParams.ts・src/lib/urlState.ts
 */
const CLUTCH_RATIO_PARAM = numberParam("cr", CLUTCH_RATIO_DEFAULT, { min: 0, max: 100 });
const RANKING_MODE_PARAM = enumParam<Mode>("m", ["team", "player"], "team");
/** 種類（DESIGN.md 190〜192章）: シーズン成績（今までのランキング）／1試合記録／通算記録（過去に在籍した全選手・全クラブの全シーズン合算） */
type RankingKind = "season" | "game" | "career" | "special" | "attendance" | "clutch" | "assistPair" | "threshold" | "lineup";
const RANKING_KIND_PARAM = enumParam<RankingKind>("k", ["season", "game", "career", "special", "attendance", "clutch", "assistPair", "threshold", "lineup"], "season", { assistPair: "pair", threshold: "thr", lineup: "lu", attendance: "att" });
/** シーズン成績の範囲（span=all＝歴代: 過去のシーズンも合わせた1シーズンの成績。DESIGN.md 494章） */
type SeasonSpan = "season" | "allTime";
const SEASON_SPAN_PARAM = enumParam<SeasonSpan>("span", ["season", "allTime"], "season", { allTime: "all" });
/** 歴代に切り替えたときに消す条件（歴代では選べない、読み込みが重くなる条件） */
const ALLTIME_CLEARED_PARAMS: string[] = [
  ...GAME_TYPE_PARAM.keys,
  ...PLAYER_SEASON_PERIOD_PARAM.keys,
  ...situationalParam.keys,
  ...ROLE_PARAM.keys,
  ...ROLE_SHARE_PARAM.keys,
  ...ACHIEVABLE_PARAM.keys,
  ...COMPARE_PARAM.keys,
];
const RANKING_KIND_LABELS: Record<RankingKind, string> = {
  season: "シーズン成績",
  game: "1試合記録",
  career: "通算記録",
  special: "1シーズン記録",
  attendance: "観客動員",
  clutch: "勝負所",
  assistPair: "アシストペア",
  threshold: "達成記録",
  lineup: "On/Off・組み合わせ",
};
const TEAM_CATEGORY_PARAM = enumParam<TeamRankingCategory>(
  "cat",
  ["traditional", "advanced", "misc", "scoring", "shooting", "forcedTurnovers"],
  "traditional",
  { traditional: "trad", advanced: "adv", shooting: "shoot", forcedTurnovers: "tov" },
);
const PLAYER_CATEGORY_PARAM = enumParam<PlayerRankCategory>(
  "cat",
  ["traditional", "advanced", "misc", "scoring", "shooting", "profile", "career"],
  "traditional",
  { traditional: "trad", advanced: "adv", shooting: "shoot" },
);
const FORCED_MODE_PARAM = enumParam<"total" | "perGame">("fm", ["total", "perGame"], "total", { perGame: "avg" });
/**
 * チームのランキングの視点（v=own／opp／diff）。Forced TOV の「奪った／記録した」は、ほかのタブと同じ視点の切り替えにそろえた
 * （奪った＝自チーム、記録した〔相手に強制された〕＝opp）。前の書き方の tov=committed は、Forced TOV のタブで opp として読む
 */
const TEAM_RANK_PERSPECTIVE_PARAM: UrlCodec<TeamPerspective> = {
  keys: [...PERSPECTIVE_PARAM.keys, "tov"],
  read: (p) => {
    const v = PERSPECTIVE_PARAM.read(p);
    if (v !== undefined) return v;
    return p.get("tov") === "committed" && p.get("cat") === "tov" ? "opp" : undefined;
  },
  write: (p, v) => PERSPECTIVE_PARAM.write(p, v),
};
const DEFAULT_RANKING_FILTER: SituationalFilter = { range: { kind: "all" } };
const EMPTY_POSITIONS: string[] = [];
/** 項目のキーとして読める値か（シュートタイプの項目は日本語を含む） */
function isStatKeyLike(v: string): boolean {
  return v.length <= 64 && !/[\s,&=]/.test(v);
}
function playerDefaultStatKey(category: PlayerRankCategory): string {
  return category === "shooting" ? `${SHOT_TYPE_DISPLAY_ORDER[0]}_2pm` : category === "profile" ? "height" : category === "career" ? "titles" : "pts";
}
/** 掲載基準の出場率の上限。URLでは%の整数（eligmax=84）、書かなければ100＝上限なし（古いURLは下限だけで今までどおり開ける。DESIGN.md 476章） */
const GAMES_RATIO_MAX_PARAM: UrlCodec<number> = {
  keys: ["eligmax"],
  read: (p) => {
    const v = Number(p.get("eligmax"));
    return p.get("eligmax") !== null && Number.isFinite(v) && v >= 0 && v <= 100 ? v / 100 : undefined;
  },
  write: (p, v) => {
    if (Math.round(v * 100) < 100) p.set("eligmax", String(Math.round(v * 100)));
  },
};
/** チームのランキングで、場面の試合が◯試合以上のチームだけを並べる（最初は0＝絞らない） */
const TEAM_MIN_GAMES_PARAM = numberParam("sitmin", 0, { min: 0, max: 60 });
const SITUATION_SEASON_ONLY_REASON = "このカテゴリはシーズン全体の値しか無いため、シチュエーションは選べません。";
/** 掲載基準の出場率（下限）は、URLでは%の整数（elig=70）、中では割合（0.7） */
const GAMES_RATIO_ELIG_PARAM: UrlCodec<number> = {
  keys: ["elig"],
  read: (p) => {
    const v = Number(p.get("elig"));
    return p.get("elig") !== null && Number.isFinite(v) && v >= 0 && v <= 100 ? v / 100 : undefined;
  },
  write: (p, v) => {
    if (Math.round(v * 100) !== Math.round(MIN_GAMES_PLAYED_RATIO_FOR_RANKING * 100)) p.set("elig", String(Math.round(v * 100)));
  },
};


/** 場面を選んだときだけ出す「試合数」の絞り込み（◯試合以上） */
function teamMinGamesAxis(value: number, onChange: (v: number) => void): FilterAxis {
  const text = value > 0 ? `${value}試合以上` : "絞らない";
  return {
    kind: "popover",
    id: "situationMinGames",
    label: "試合数",
    tier: "primary",
    value: String(value),
    defaultValue: "0",
    onChange: () => onChange(0),
    summary: text,
    chipValue: text,
    content: <EligibilitySlider label="選んだ条件の試合数" value={value} min={0} max={60} step={1} format={(v) => `${v}試合`} onChange={onChange} />,
  };
}

/**
 * ランキングページのチーム版。チーム詳細ページ「チームスタッツ」タブ・「チーム」ページ
 * 「全チームスタッツ」タブと同じ項目（トラディショナル/アドバンスド/Misc/スコアリング、
 * シチュエーション別成績、自チーム/opp/+/-、平均/合計、レギュラー/プレーオフ/合算）を
 * 使い、スタッツ項目を1つ選んで全所属チームをランキング表示する形にしたもの（DESIGN.md参照）。
 * データ計算そのものはTeamsListPage.tsxの「全チームスタッツ」タブと同じ
 * src/lib/teamStatsColumns.ts・src/lib/teamRankingData.tsを共通利用しており、
 * 見せ方だけが「多数列の一覧表」か「1項目ずつのランキング」かで異なる
 */
function TeamRankingSection({ season, league, teamColors, allTime = false }: { season: string; league: League; teamColors: Record<string, TeamColors> | undefined; allTime?: boolean }) {
  const teamLabel = useTeamLabel();
  const exportRef = useRef<HTMLDivElement>(null);

  // ブラウザバック等でページが一度アンマウント・再マウントされても、直前のフィルタ条件を
  // 復元する（src/lib/pageStateCache.ts参照。個人・チーム詳細ページと同じ仕組み。
  // RankingsPageはteamId/playerIdのような動的パラメータを持たないため固定キーを使う）
  // カテゴリ・項目・フィルタはURLのクエリに持つ（DESIGN.md 163章）。変えても履歴は増やさず、別のページから戻るとURLから元に戻る
  const [urlTeamCategory, setCategory] = useUrlState(TEAM_CATEGORY_PARAM, "traditional");
  // B.ONE には、シュートの種類・強制ターンオーバーの分類の記録が無いので選べない（URL に書いてあっても Traditional で出す）
  const teamCategoryBlocked = league === "one" && (urlTeamCategory === "shooting" || urlTeamCategory === "forcedTurnovers");
  // 登録区分別の得点（日本人 PTS など）は Misc に移した。古い URL（Scoring ＋ その項目）は Misc で開く
  const baseCategory: TeamRankingCategory = teamCategoryBlocked ? "traditional" : urlTeamCategory;
  const [rawUrlStatKey, setStatKey] = useUrlState(stringParam("stat", teamDefaultStatKey(baseCategory), isStatKeyLike), teamDefaultStatKey(baseCategory));
  // 古い URL の項目のキー（%PoutP の pctpoutp など）は今のキーに読み替える
  const urlStatKey = canonicalStatKey(rawUrlStatKey);
  const movedToMisc = baseCategory === "scoring" && MOVED_TO_MISC_KEYS.has(urlStatKey);
  // PAINT2・MID2 は Scoring に移した。古い URL（Misc ＋ その項目）は Scoring で開く（DESIGN.md 539章）
  const movedToScoring = baseCategory === "misc" && MOVED_TO_SCORING_KEYS.has(urlStatKey);
  const category: TeamRankingCategory = movedToMisc ? "misc" : movedToScoring ? "scoring" : baseCategory;
  const defaultTeamStat = teamDefaultStatKey(category);
  const statKey = urlStatKey;
  // OFF FOUL・CHARGE は試合ログに無く、ピリオド別の索引から出す（その項目を選んだときだけ索引を読む）
  const foulIndex = statKey === "offfoul" || statKey === "charge";
  const [urlDisplayMode, setUrlDisplayMode] = useUrlState(DISPLAY_MODE_PARAM, "perGame");
  // Forced TOV は、今までの合計が初めの表示（古いURL・保存した条件は合計で開く）。平均に切り替えたときだけ fm=avg を書く。ほかのタブの平均/合計（mode）とは別に持つ
  const [forcedMode, setForcedMode] = useUrlState(FORCED_MODE_PARAM, "total");
  const forcedTab = category === "forcedTurnovers";
  const displayMode: SeasonDisplayMode = forcedTab ? forcedMode : urlDisplayMode;
  const setDisplayMode = (v: SeasonDisplayMode) => (forcedTab ? setForcedMode(v === "total" ? "total" : "perGame") : setUrlDisplayMode(v));
  const [urlGameType, setGameType] = useUrlState(GAME_TYPE_PARAM, "regular");
  // 歴代（DESIGN.md 494章）では、試合種別・試合の条件・Q別・前季比較は選べない（読み込みが重い。各シーズンのレギュラーシーズン全体で並べる）
  const gameType = allTime ? "regular" : urlGameType;
  const [urlPerspective, setPerspective] = useUrlState(TEAM_RANK_PERSPECTIVE_PARAM, "own");
  const twoSided = category === "shooting" || category === "forcedTurnovers";
  const perspective: TeamPerspective = urlPerspective;
  const [urlFilter, setFilter] = useUrlState(situationalParam, DEFAULT_RANKING_FILTER);
  const filter = allTime ? DEFAULT_RANKING_FILTER : urlFilter;
  // 対象期間の「バイウィーク」の区間（条件別順位表と同じ区切り・呼び名。設計書524章）
  const biweekPeriods = useLeagueBiweekPeriods(season, league, !allTime);
  // Forced TOV の方向: 自チーム＝奪った分、opp＝記録した分（相手に強制された）、+/-＝奪った−記録した
  const turnoverDirection: TurnoverDirection = perspective === "opp" ? "committed" : perspective === "diff" ? "diff" : "forced";
  // Q別・前後半。「試合」（既定値）選択時は、既存の TeamGameLog の合計（sumTeamGameLogs）をそのまま使う。
  // 区間を選んだときは、そのシーズンのチームのピリオド別の索引から出す（DESIGN.md 256章の段階2。以前は対象チーム全員分の試合の生データを読んでいた）
  const [urlPeriod, setPeriod] = useUrlState(TEAM_SEASON_PERIOD_PARAM, "all");
  const period = allTime ? "all" : urlPeriod;
  // スタッツの条件（DESIGN.md 162章）。ブラウザバックで戻っても保持する
  const [statConditions, setStatConditions] = useUrlState(statConditionsParam, DEFAULT_STAT_CONDITIONS);
  // 登録区分別（全チームスタッツと同じ選択肢・同じ集計。Traditional〜Scoring のタブだけで効く）
  const [urlClassFilter, setClassFilter] = useUrlState(CLASSIFICATION_PARAM, "all");
  // 歴代では登録区分を選べない（11シーズン分の選手の区間の索引を読むので重い。PCの手元で約3秒・11MB。DESIGN.md 494章）
  const classFilter = allTime ? "all" : urlClassFilter;

  // シチュエーション（全チームスタッツのシチュエーション別と同じ場面）。歴代では使わない
  const [urlSituation, setSituation] = useUrlState(RANK_SITUATION_PARAM, "");
  const situationValue = allTime ? "" : urlSituation;
  const [urlMinGames, setMinGames] = useUrlState(TEAM_MIN_GAMES_PARAM, 0);
  const situationParam = useMemo(() => (allTime ? undefined : { value: situationValue, biweekPeriods }), [allTime, situationValue, biweekPeriods]);
  const minGames = situationValue !== "" && category !== "shooting" ? urlMinGames : 0;

  // 集計に渡す条件。歴代は、同じ条件を各シーズンに渡す（DESIGN.md 494章）
  const teamParams = useMemo(
    () => ({ category, statKey, displayMode, gameType, perspective, filter, turnoverDirection, period, statConditions, classFilter, situation: situationParam, minGames }),
    [category, statKey, displayMode, gameType, perspective, filter, turnoverDirection, period, statConditions, classFilter, situationParam, minGames],
  );
  // 集計（行・値の定義・スタッツの条件の項目）は src/lib/teamSeasonRanking.ts。前シーズン比較の前季でも同じ処理を使う（DESIGN.md 218章）
  const {
    teams,
    teamsLoading,
    teamsError,
    gameLogsByTeam,
    gameLogsLoading,
    divisionHistory,
    opponentRecords,
    periodOption,
    situation,
    foulSplit,
    rawGamesLoading,
    rawGamesFailedCount,
    retryRawGames,
    periodDataReady,
    classBlocked,
    classActive,
    classLoading,
    classUnreadable,
    classPeriodMissing,
    retryClass,
    conditionItems,
    conditionActive,
    columns,
    teamDef,
    boxRows,
    shootingColumns,
    shootingDef,
    teamsWithShotTypes,
    forcedTurnoverDef,
    forcedTurnoverValue,
    teamsWithForcedTurnovers,
    forcedTurnoverScoped,
    scopedLogsByTeam: teamScopedLogs,
    tovBallsFailed,
  } = useTeamSeasonRanking(season, teamParams, { league, foulIndex });
  // Shooting・Forced TOV は、スポーツナビの記録がある試合（レギュラーシーズン）の試合数と勝敗
  const yahooRecords = useMemo(
    () => yahooRecordByTeam(category === "forcedTurnovers" && forcedTurnoverScoped ? teamScopedLogs : gameLogsByTeam, category === "forcedTurnovers" && forcedTurnoverScoped),
    [gameLogsByTeam, category, forcedTurnoverScoped, teamScopedLogs],
  );
  // 前シーズン比較（DESIGN.md 218章）。試合の条件・試合区分・視点・平均/合計は前季にも同じように当てはめ、スタッツの条件は今季だけに当てはめる。
  // 前季のデータは、比較をオンにしたときだけ読む
  const [compareParam, setCompareParam] = useUrlState(COMPARE_PARAM, "off");
  const prevSeason = previousSeason(season);
  // B.ONE の前季が旧B2（2025-26 以前）のときは、旧B2 を前季にして比べる。B.PREMIER（旧B1）から移ったチームは前季が「-」
  const compareReason = allTime ? ALLTIME_HEAVY_REASON : oneCompareReason(league, prevSeason, includesSplitClassification(classFilter)) ?? (situation.active ? situationCompareReason(situationValue, season, prevSeason && divisionHistory ? seasonDivisions(divisionHistory, prevSeason, league) : null) : null) ?? compareUnsupportedReason({
    season,
    categoryKind: isBoxscoreCategory(category) ? "boxscore" : "seasonTotal",
    statKey,
    subject: "team",
    fromGameLogs: false,
    filter,
    gameType,
    period,
    prevDivisions: prevSeason && divisionHistory ? seasonDivisions(divisionHistory, prevSeason, league) : null,
    league,
  });
  const compareActive = compareParam === "on" && !compareReason && prevSeason !== null;
  useCompareCleanup(season, compareParam, () => setCompareParam("off"));
  const prevRanking = useTeamSeasonRanking(
    prevSeason ?? season,
    { category, statKey, displayMode, gameType, perspective, filter, turnoverDirection, period, statConditions: DEFAULT_STAT_CONDITIONS, classFilter, situation: situationParam },
    { enabled: compareActive, skipConditionItems: true, league, foulIndex },
  );
  // 前季にもう一方のリーグ（B1 と B2 の間）にいたチーム（DESIGN.md 584章）。そのリーグの前季を同じ条件で集計し、参考値として出す。
  // 前季の今のリーグに無いチームがあるときだけ読む
  const otherBlocked =
    !compareActive || otherLeaguePrevBlocked({ league, prevSeason: prevSeason!, category, statKey, classFilter, filter, situation: situationValue });
  const movedTeamIds = useMemo(() => {
    if (otherBlocked || !teams || !prevRanking.teams) return new Set<string>();
    const stayed = new Set(prevRanking.teams.map((t) => t.teamId));
    return new Set(teams.filter((t) => !stayed.has(t.teamId)).map((t) => t.teamId));
  }, [otherBlocked, teams, prevRanking.teams]);
  const otherActive = movedTeamIds.size > 0;
  const otherRanking = useTeamSeasonRanking(
    prevSeason ?? season,
    { category, statKey, displayMode, gameType, perspective, filter, turnoverDirection, period, statConditions: DEFAULT_STAT_CONDITIONS, classFilter, situation: situationParam },
    { enabled: otherActive, skipConditionItems: true, league: otherLeagueOf(league), foulIndex, onlyTeamIds: movedTeamIds },
  );
  // ファウルの列は、2026-27以降のシーズンではTF・TF1・TF2・FLAG・DISR、それ以前ではUFOUL・TF。そのシーズンに無い項目・条件は外す（DESIGN.md 16-8章）
  useFoulConditionCleanup(season, statConditions, setStatConditions);
  useFoulStatKeyCleanup(season, statKey, () => setStatKey(defaultTeamStat));
  // シーズンで意味が変わるフィルタ（地区・月・期間指定・ポストシーズン）は、そのシーズンに無ければ外す（DESIGN.md 164・165章）
  useSeasonFilterCleanup({ season, filter, setFilter, gameType, setGameType, league });
  useDropUnavailableHalf(filter, setFilter, opponentRecords?.halves, gameType === "playoff");
  // 登録区分別では出せない項目（PACE・ORtg など）と +/- の視点は選べない。URL に書いてあれば、既定の項目・自チームに戻す
  useEffect(() => {
    if (!classActive) return;
    if (isClassUnavailableRankingStat(statKey, period)) setStatKey(defaultTeamStat);
  }, [classActive, statKey, period, defaultTeamStat, setStatKey]);

  // 選んだ場面がこのシーズンに無い（まだ試合の無い月など）ときは、ほかの条件と同じく外す
  useEffect(() => {
    if (situation.missing) setSituation("");
  }, [situation.missing, setSituation]);

  const selectCategory = (next: TeamRankingCategory) => {
    setCategory(next);
    setStatKey(teamDefaultStatKey(next));
  };

  if (teamsLoading) return <p className="loading">読み込み中...</p>;
  if (teamsError) return <p className="error-message">{teamsError}</p>;
  if (!teams || teams.length === 0) return <p className="empty-message">データがありません</p>;

  const isBoxscore = isBoxscoreCategory(category);

  // 前シーズン比較の行と列。前季が読み込めるまでは「読み込み中」、前季の読み込みに失敗したときはエラーを出す
  const prevPending =
    compareActive &&
    (prevRanking.teamsLoading ||
      !prevRanking.teams ||
      (isBoxscore && (prevRanking.gameLogsLoading || !prevRanking.gameLogsByTeam)) ||
      (otherActive &&
        (otherRanking.teamsLoading || !otherRanking.teams || otherRanking.gameLogsLoading || !otherRanking.gameLogsByTeam || otherRanking.rawGamesLoading || otherRanking.classLoading)));
  const comparable = compareActive && !!prevSeason && !prevPending;
  const boxCompare =
    comparable && isBoxscore && teamDef && prevRanking.teamDef
      ? compareView({
          currentRows: boxRows,
          currentKey: (r) => r.team.teamId,
          currentDef: teamDef,
          prevRows: prevRanking.boxRows.filter(
            (r) => !isPaint2Key(teamDef.key) || paintRankable(paintOf(r.totals), teamDef.key, perspective),
          ),
          prevKey: (r) => r.team.teamId,
          prevDef: prevRanking.teamDef,
          // 条件に当てはまる試合が、今季か前季で0のチーム（例: ポストシーズンに出ていない）は、値が0になるだけなので比べない
          accept: (r, prev) => r.gamesPlayed > 0 && prev.gamesPlayed > 0,
          other:
            otherActive && otherRanking.teamDef
              ? {
                  rows: otherRanking.boxRows.filter((r) => !isPaint2Key(teamDef.key) || paintRankable(paintOf(r.totals), teamDef.key, perspective)),
                  def: otherRanking.teamDef,
                  colored: false,
                  note: (shown) => otherLeagueNote(shown.map((r) => teamShortName(r.team.teamId, r.team.teamName)), league, prevSeason, true),
                }
              : null,
        })
      : null;
  const shootingCompare =
    comparable && category === "shooting" && shootingDef && prevRanking.shootingDef
      ? compareView({
          currentRows: teamsWithShotTypes,
          currentKey: (t) => t.teamId,
          currentDef: shootingDef,
          prevRows: prevRanking.teamsWithShotTypes,
          prevKey: (t) => t.teamId,
          prevDef: prevRanking.shootingDef,
        })
      : null;
  const turnoverCompare =
    comparable && category === "forcedTurnovers"
      ? compareView({
          currentRows: teamsWithForcedTurnovers,
          currentKey: (t) => t.teamId,
          currentDef: forcedTurnoverDef,
          prevRows: prevRanking.teamsWithForcedTurnovers,
          prevKey: (t) => t.teamId,
          prevDef: prevRanking.forcedTurnoverDef,
        })
      : null;
  const compareNotes = (empty: boolean) => (
    <CompareNotes season={season} prevSeason={prevSeason ?? ""} mode={displayMode === "total" ? "total" : "perGame"} narrowed={conditionActive} kind="team" empty={empty} league={league} withOther={!otherBlocked} />
  );

  // 場面の名前と、「◯試合以上」で絞っているときの書き方（条件の行・保存画像・ファイル名）
  const situationLabels = situation.active && situation.label ? [situation.label, ...(minGames > 0 ? [`${minGames}試合以上`] : [])] : [];
  // 表・画像出力に出すタイトル。カテゴリごとに実際に効いている軸だけを並べる
  // （シューティング・強制ターンオーバーはシーズン通算値のみで、シチュエーション別フィルタ・
  // レギュラー/プレーオフ・自チーム/opp・Q別/前後半は対象外。その旨をラベルで明示する）
  const boxscoreCategoryLabel = BOXSCORE_TABS.find((t) => t.key === category)?.label ?? category;
  const teamBoxscoreTitle = makeRankingTitle(
    "チーム",
    season,
    // 相手（opp）の値のランキングは、見出し・ファイル名とも「相手の3P%」の形にする（自チーム視点の失点などはそのまま）
    `${perspective === "opp" ? "相手の" : ""}${statJa(teamDef?.label ?? "", "team")}`,
    composeLabels(
      boxscoreCategoryLabel,
      compareActive && COMPARE_LABEL,
      displayModeLabels(displayMode),
      gameTypeLabels(gameType, season),
      perspectiveLabels(perspective),
      classActive ? teamClassLabels(classFilter, perspective) : [],
      situationLabels,
      situationalFilterLabels(filter, { season, gameType, biweekPeriods }),
      periodLabels(periodOption),
    ),
    undefined,
    periodTitleHead(periodOption),
  );
  const teamShootingTitle = makeRankingTitle(
    "チーム",
    season,
    // 相手の視点は、ほかのタブと同じく見出し・ファイル名とも「相手の…」の形にし、条件の行にも「相手のスタッツ」を書く
    `${perspective === "opp" ? "相手の" : ""}${statJa(shootingDef?.label ?? "", "team")}`,
    composeLabels(CATEGORY_LABELS.shooting, compareActive && COMPARE_LABEL, displayModeLabels(displayMode), perspectiveLabels(perspective), SEASON_TOTAL_ONLY_LABELS),
  );
  const teamForcedTurnoverTitle = makeRankingTitle(
    "チーム",
    season,
    // 項目名は「合計」「24秒バイオレーション」等で、そのままでは何のランキングか分からないので、カテゴリ名を添える
    `強制ターンオーバー（${statJa(forcedTurnoverDef.label, "team")}）`,
    composeLabels(
      CATEGORY_LABELS.forcedTurnovers,
      compareActive && COMPARE_LABEL,
      displayModeLabels(displayMode),
      // 差（+/-）は視点の「+/-」だけで書く（「差」と「+/-」を2回出さない。意味は画面の下の注記に書く）
      turnoverDirection === "diff" ? [] : TURNOVER_DIRECTION_LABELS[turnoverDirection],
      perspectiveLabels(perspective),
      ...(forcedTurnoverScoped ? [gameTypeLabels(gameType, season), situationLabels, situationalFilterLabels(filter, { season, gameType, biweekPeriods })] : [SEASON_TOTAL_ONLY_LABELS]),
    ),
  );

  // 歴代（DESIGN.md 494章）の見出しと条件の行（今のシーズンの表と同じ書き方。シーズンは書かない）
  const teamAllTimeInfo =
    category === "shooting"
      ? { stat: `${perspective === "opp" ? "相手の" : ""}${statJa(shootingDef?.label ?? "", "team")}`, conditions: teamShootingTitle.conditions }
      : category === "forcedTurnovers"
        ? { stat: `強制ターンオーバー（${statJa(forcedTurnoverDef.label, "team")}）`, conditions: teamForcedTurnoverTitle.conditions }
        : { stat: `${perspective === "opp" ? "相手の" : ""}${statJa(teamDef?.label ?? "", "team")}`, conditions: teamBoxscoreTitle.conditions };
  // 歴代の各シーズンの行（今のシーズンの表と同じ値・同じ「順位を付けない行」の決め方・同じ試合数の書き方。順位を付けない行は載せない）
  const teamAllTimeRowsOf: TeamRowsOf = (r, rowSeason) => {
    // 歴代は2025-26以前を含む表なので、TF には以前と同じく2026-27以降の行を入れない
    if (isMixedTableTf(statKey, rowSeason, false)) return null;
    if (category === "shooting") {
      const def = r.shootingDef;
      if (!def) return null;
      const recs = yahooRecordByTeam(r.gameLogsByTeam, false);
      return {
        def,
        rows: r.teamsWithShotTypes.map((t) => {
          const rec = recs.get(t.teamId);
          return { teamId: t.teamId, teamName: t.teamName, value: def.value(t), text: def.format(t), recordText: rec ? teamRecordText(rec) : undefined };
        }),
      };
    }
    if (category === "forcedTurnovers") {
      const def = r.forcedTurnoverDef;
      const recs = yahooRecordByTeam(r.forcedTurnoverScoped ? r.scopedLogsByTeam : r.gameLogsByTeam, r.forcedTurnoverScoped);
      return {
        def,
        rows: r.teamsWithForcedTurnovers
          .filter((t) => r.forcedTurnoverValue(t) !== null)
          .map((t) => {
            const rec = recs.get(t.teamId);
            return { teamId: t.teamId, teamName: t.teamName, value: def.value(t), text: def.format(t), recordText: rec ? teamRecordText(rec) : undefined };
          }),
      };
    }
    const def = r.teamDef;
    if (!def) return null;
    return {
      def,
      rows: r.boxRows
        .filter((row) => row.gamesPlayed > 0 && !(isPaint2Key(def.key) && !paintRankable(paintOf(row.totals), def.key, perspective)))
        .map((row) => {
          const paint = isPaint2Key(def.key) ? paintRecord(paintOf(row.totals), perspective) : undefined;
          return { teamId: row.team.teamId, teamName: row.team.teamName, value: def.value(row), text: def.format(row), recordText: teamRecordText(paint ?? { games: row.gamesPlayed, wins: row.wins }) };
        }),
    };
  };

  // フィルタバー（DESIGN.md 105章）。シューティングは表示（平均/合計）のみ、強制ターンオーバーは
  // すべて対象外（シーズン通算値のみ。方向の切替はタブ右のトグルに残す）
  const isTeamShooting = category === "shooting";
  const teamFilterDisabledReason = isBoxscore
    ? undefined
    : isTeamShooting
      ? "このカテゴリはレギュラーシーズンの通算集計値のみ対応です（表示の平均/合計と視点だけ連動します。2023-24シーズン以降のみ対応）。"
      : "このカテゴリはレギュラーシーズンの通算集計値のみ対応で、視点・表示の平均/合計以外の絞り込みは連動しません（2023-24シーズン以降のみ対応）。";
  const teamDisplayDisabledReason = isBoxscore || twoSided ? undefined : teamFilterDisabledReason;
  // Forced TOV は試合ごとの値から出すので、試合区分・試合の条件は連動する（DESIGN.md 339章）。視点は上のトグル、区間は選べない
  const turnoverScopedOk = category === "forcedTurnovers" && forcedTurnoverScoped;
  const teamScopedReason = turnoverScopedOk ? undefined : teamFilterDisabledReason;
  const teamFilterAxes: FilterAxis[] = [
    gameTypeAxis(gameType, setGameType, season, { disabledReason: allTime ? ALLTIME_HEAVY_REASON : teamScopedReason }),
    perspectiveAxis(perspective, setPerspective, { disabledReason: isBoxscore || twoSided ? undefined : teamFilterDisabledReason }),
    classificationAxis(classFilter, setClassFilter, {
      teamCombined: true,
      disabledReason: allTime ? ALLTIME_HEAVY_REASON : isBoxscore ? undefined : "登録区分別の値は Traditional〜Scoring のタブでだけ見られます。",
      season,
    }),
    displayModeAxis(displayMode, setDisplayMode, { disabledReason: teamDisplayDisabledReason }),
    periodAxis(period, setPeriod, SEASON_PERIOD_OPTIONS, { disabledReason: allTime ? ALLTIME_HEAVY_REASON : teamFilterDisabledReason }),
    // 複数のシーズンをまたぐ表（歴代）には出さない
    ...(allTime
      ? []
      : [
          rankSituationAxis(situation, situationValue, setSituation, isTeamShooting ? SITUATION_SEASON_ONLY_REASON : teamScopedReason),
          ...(situation.active && situation.label ? [teamMinGamesAxis(minGames, setMinGames)] : []),
        ]),
    ...situationalAxes(filter, setFilter, {
      opponentWinRateSupported: !!opponentRecords,
      opponentLatestWinRateSupported: !!opponentRecords?.latestWinRates,
      ownTeamDivisionSupported: !!divisionHistory,
      ownDivisions: seasonDivisions(divisionHistory, season, league),
      opponentDivisions: opponentDivisionChoices(divisionHistory, season, league),
      disabledReason: allTime ? ALLTIME_HEAVY_REASON : teamScopedReason,
      biweekPeriods,
      halves: opponentRecords?.halves,
      playoffOnly: gameType === "playoff",
    }),
    compareAxis(compareParam, setCompareParam, compareReason),
  ];
  const clearTeamFilters = () => {
    setGameType("regular");
    setPerspective("own");
    setDisplayMode("perGame");
    setPeriod("all");
    setClassFilter("all");
    setSituation("");
    setMinGames(0);
    setFilter({ range: { kind: "all" } });
    setCompareParam("off");
    setStatConditions({ ...statConditions, conditions: [] });
  };

  return (
    <>
      <FilterBar
        axes={teamFilterAxes}
        stateKey="rankings:team"
        onClearAll={clearTeamFilters}
        advancedExtra={statConditionsBarExtra(statConditions, setStatConditions, conditionItems, { defaultKey: "pts", summary: mergedStatConditionParts(statConditions, conditionItems).others.join(statConditions.match === "any" ? " または " : "／") })}
      />
      <div className="tab-bar-with-toggle">
        <div className="tab-bar">
          {BOXSCORE_TABS.map((t) => (
            <button
              key={t.key}
              className={`tab-button${category === t.key ? " active" : ""}`}
              onClick={() => selectCategory(t.key)}
              type="button"
            >
              {t.label}
            </button>
          ))}
          <button
            className={`tab-button${category === "shooting" ? " active" : ""}`}
            onClick={() => selectCategory("shooting")}
            type="button"
            disabled={league === "one"}
            title={league === "one" ? ONE_RANKING_SHOOTING_REASON : undefined}
          >
            {CATEGORY_LABELS.shooting}
          </button>
          <button
            className={`tab-button${category === "forcedTurnovers" ? " active" : ""}`}
            onClick={() => selectCategory("forcedTurnovers")}
            type="button"
            disabled={league === "one"}
            title={league === "one" ? ONE_RANKING_FORCED_TOV_REASON : undefined}
          >
            {CATEGORY_LABELS.forcedTurnovers}
          </button>
        </div>
      </div>
      {teamCategoryBlocked && <p className="standings-tab-note">{urlTeamCategory === "shooting" ? ONE_RANKING_SHOOTING_REASON : ONE_RANKING_FORCED_TOV_REASON}</p>}

      <FilterBar
        axes={[
          statItemAxis(
            category === "shooting"
              ? shootingStatItems(shootingColumns)
              : category === "forcedTurnovers"
                ? FORCED_TURNOVER_ITEMS
                : columns
                    .filter((c) => c.key !== "paint2games")
                    // クラッチタイムの被ファウルは「値なし」なので選べない（設計書375章）
                    .map((c) => (period === "clutch" && c.key === "fd" ? { ...c, label: `${c.label}（クラッチタイムは対象外）`, disabled: true } : c))
                    // LIVETOV・DEADTOV は、記録の無いシーズン・リーグでは選べない（歴代は記録のあるシーズンだけを並べる）
                    .map((c) => (!allTime && isTovBallKey(c.key) && tovBallsShortReason(season, league) ? { ...c, label: `${c.label}${tovBallsShortReason(season, league)}`, disabled: true } : c))
                    // 登録区分別では出せない項目は選べない
                    .map((c) => (classActive && isClassUnavailableRankingStat(c.key, period) ? { ...c, label: `${c.label}（登録区分別は対象外）`, disabled: true } : c)),
            statKey,
            setStatKey,
            "team",
          ),
        ]}
        stateKey="rankings:team:stat"
        simple
        wide
      />
      {category === "misc" && classActive && <p className="standings-tab-note">{TOV_BALLS_CLASS_REASON}。</p>}
      {isTovBallKey(statKey) && !allTime && tovBallsBlock(season, league) && <p className="standings-tab-note">{tovBallsBlock(season, league)}。</p>}
      {tovBallsFailed && !allTime && <p className="error-message">{TOV_BALLS_FAILED}</p>}

      {allTime ? (
        <TeamAllTimeRanking
          league={league}
          params={teamParams}
          foulIndex={foulIndex}
          rowsOf={teamAllTimeRowsOf}
          teamColors={teamColors}
          title={allTimeTitle(teamAllTimeInfo.stat)}
          conditions={teamAllTimeInfo.conditions}
          statConditions={mergedStatConditionsTitle(statConditions, conditionItems)}
          filename={buildExportFilename(["チームランキング", "歴代シーズン成績", teamAllTimeInfo.stat, ...teamAllTimeInfo.conditions])}
          notes={displayMode === "total" && !(category === "shooting" || category === "forcedTurnovers") ? <p className="rule-change-footnote">※ {isTovBallKey(statKey) ? `${TOV_BALLS_SEASON_REASON}。` : ""}{ALLTIME_TOTAL_NOTE}</p> : category === "shooting" || category === "forcedTurnovers" ? <p className="rule-change-footnote">※ {CATEGORY_LABELS[category]}は、記録のある2023-24シーズン以降だけです。{displayMode === "total" ? ALLTIME_TOTAL_NOTE : ""}</p> : isTovBallKey(statKey) ? <p className="rule-change-footnote">※ {TOV_BALLS_SEASON_REASON}。</p> : null}
        />
      ) : compareActive && (prevRanking.teamsError || (otherActive && otherRanking.teamsError)) ? (
        <p className="error-message">前のシーズンのデータを読み込めませんでした。{prevRanking.teamsError ?? otherRanking.teamsError}</p>
      ) : ((conditionActive || category === "shooting" || category === "forcedTurnovers") && (gameLogsLoading || !gameLogsByTeam)) || prevPending ? (
        <p className="loading">読み込み中...</p>
      ) : category === "shooting" ? (
        !shootingDef || teamsWithShotTypes.length === 0 ? (
          <p className="empty-message">このシーズンのデータには対応していません</p>
        ) : (
          <>
            <ExportImageButton targetRef={exportRef} filename={teamShootingTitle.filename} baseDate={{ kind: "season", season, gameType: "regular" }} ranking={TEAM_EXPORT_CHOICES} />
            <ExportTarget ref={exportRef} baseDate={{ kind: "season", season, gameType: "regular" }} className={`export-target-compact export-target-rankings-team${shootingCompare ? " export-target-compare" : ""}`}>
              <ConditionTitle title={teamShootingTitle.title} conditions={teamShootingTitle.conditions} statConditions={mergedStatConditionsTitle(statConditions, conditionItems)} />
              <RankedList
                statScope="team"
                rows={shootingCompare ? shootingCompare.rows : teamsWithShotTypes}
                compare={shootingCompare?.compare}
                def={shootingDef}
                recordTextOf={(t) => {
                  const r = yahooRecords.get(t.teamId);
                  return r ? teamRecordText(r) : undefined;
                }}
                rowKey={(t) => t.teamId}
                name={(t) => teamLabel(t.teamId, t.teamName)}
                linkTo={(t) => `/teams/${t.teamId}`}
                teamColor={(t) => teamColorOf(teamColors, t.teamId, season)?.primary}
                chipColor={(t) => teamChipColor(t.teamId, teamColors, season)}
                saveAbbr={(t) => teamShortName(t.teamId, t.teamName)}
                avatar={(t) => <TeamLogo teamId={t.teamId} size={48} />}
                compact
              />
              {shootingCompare && compareNotes(shootingCompare.rows.length === 0)}
            </ExportTarget>
          </>
        )
      ) : category === "forcedTurnovers" ? (
        teamsWithForcedTurnovers.length === 0 ? (
          <p className="empty-message">このシーズンのデータには対応していません</p>
        ) : (
          <>
            <ExportImageButton targetRef={exportRef} filename={teamForcedTurnoverTitle.filename} baseDate={{ kind: "season", season, gameType: forcedTurnoverScoped ? gameType : "regular" }} ranking={TEAM_EXPORT_CHOICES} />
            <ExportTarget ref={exportRef} baseDate={{ kind: "season", season, gameType: forcedTurnoverScoped ? gameType : "regular" }} className={`export-target-compact export-target-rankings-team${turnoverCompare ? " export-target-compare" : ""}`}>
              <ConditionTitle title={teamForcedTurnoverTitle.title} conditions={teamForcedTurnoverTitle.conditions} exportScopeExtra={forcedTurnoverScoped ? rangeScopeLabel(filter.range, { season, gameType, biweekPeriods }) : undefined} statConditions={mergedStatConditionsTitle(statConditions, conditionItems)} />
              <RankedList
                statScope="team"
                rows={turnoverCompare ? turnoverCompare.rows : teamsWithForcedTurnovers}
                compare={turnoverCompare?.compare}
                def={forcedTurnoverDef}
                // 平均の分母（記録のある試合数）が分からない行は「-」にして順位を付けず、末尾に並べる
                unranked={(t) => forcedTurnoverValue(t) === null}
                unrankedLabel={() => "-"}
                recordTextOf={(t) => {
                  const r = yahooRecords.get(t.teamId);
                  return r ? teamRecordText(r) : undefined;
                }}
                rowKey={(t) => t.teamId}
                name={(t) => teamLabel(t.teamId, t.teamName)}
                linkTo={(t) => `/teams/${t.teamId}`}
                teamColor={(t) => teamColorOf(teamColors, t.teamId, season)?.primary}
                chipColor={(t) => teamChipColor(t.teamId, teamColors, season)}
                saveAbbr={(t) => teamShortName(t.teamId, t.teamName)}
                avatar={(t) => <TeamLogo teamId={t.teamId} size={48} />}
                compact
              />
              {turnoverCompare && compareNotes(turnoverCompare.rows.length === 0)}
            </ExportTarget>
          </>
        )
      ) : classBlocked ? (
        <p className="empty-message">{SPLIT_CLASSIFICATION_UNAVAILABLE_REASON}</p>
      ) : classLoading ? (
        <p className="loading">読み込み中...</p>
      ) : classUnreadable ? (
        <div className="error-message">
          <p>このシーズンの登録区分別の値を読み込めませんでした。</p>
          <button type="button" className="load-more-button" onClick={retryClass}>
            再読み込み
          </button>
        </div>
      ) : classPeriodMissing ? (
        <p className="empty-message">このシーズンの区間別の登録区分の値を読み込めませんでした。時間をおいて開き直すか、区間を「試合全体」にしてください。</p>
      ) : rawGamesFailedCount > 0 ? (
        <div className="error-message">
          <p>このシーズンの区間別の値を読み込めませんでした。Q別・前後半の表は表示していません。</p>
          <button type="button" className="load-more-button" onClick={retryRawGames}>
            再読み込み
          </button>
        </div>
      ) : gameLogsLoading || !gameLogsByTeam || !teamDef || rawGamesLoading || !periodDataReady ? (
        <p className="loading">読み込み中...</p>
      ) : situation.active && boxRows.every((r) => r.gamesPlayed === 0) ? (
        <p className="empty-message">「{situation.label}」に当てはまる試合がまだないか、試合数などの条件に合うチームがありません。</p>
      ) : (
        <>
          <ExportImageButton targetRef={exportRef} filename={teamBoxscoreTitle.filename} baseDate={{ kind: "season", season, gameType }} ranking={TEAM_EXPORT_CHOICES} />
          <ExportTarget ref={exportRef} baseDate={{ kind: "season", season, gameType }} className={`export-target-compact export-target-rankings-team${boxCompare ? " export-target-compare" : ""}`}>
            <ConditionTitle title={teamBoxscoreTitle.title} conditions={teamBoxscoreTitle.conditions} exportScopeExtra={rangeScopeLabel(filter.range, { season, gameType, biweekPeriods })} statConditions={mergedStatConditionsTitle(statConditions, conditionItems)} />
            <RankedList
                statScope="team"
              rows={boxCompare ? boxCompare.rows : boxRows}
              // 試合が0のチームは、値を「-」にして順位を付けず末尾に並べる（2P内訳の対象外は「参考」）
              {...noGamesRanking<AllTeamsRow>(teamDef.format, (r) => isPaint2Key(teamDef.key) && !paintRankable(paintOf(r.totals), teamDef.key, perspective))}
              compare={boxCompare?.compare}
              def={teamDef}
              recordTextOf={(r) => {
                // 2P内訳は、内訳の記録が揃う試合（視点ごと）で数える
                const paint = isPaint2Key(teamDef.key) ? paintRecord(paintOf(r.totals), perspective) : undefined;
                return teamRecordText(paint ?? { games: r.gamesPlayed, wins: r.wins });
              }}
              rowKey={(r) => r.team.teamId}
              name={(r) => teamLabel(r.team.teamId, r.team.teamName)}
              linkTo={(r) => `/teams/${r.team.teamId}`}
              teamColor={(r) => teamColorOf(teamColors, r.team.teamId, season)?.primary}
              chipColor={(r) => teamChipColor(r.team.teamId, teamColors, season)}
              saveAbbr={(r) => teamShortName(r.team.teamId, r.team.teamName)}
              avatar={(r) => <TeamLogo teamId={r.team.teamId} size={48} />}
              compact
            />
            {category === "misc" && isRuleChangeStatKey(teamDef.key) && <RuleChangeFootnote seasons={[season]} />}
            {period === "ot" && <p className="rule-change-footnote">※ 延長は、延長のあった試合が{OVERTIME_MIN_TEAM_GAMES_FOR_RANKING}試合以上のチームが対象です。延長のあった試合だけの値（すべての延長の合計）で、平均はその試合数で割っています。勝敗は試合の勝敗です。</p>}
            {period !== "all" && period !== "clutch" && gameType !== "regular" && hasShortGameSeason([season]) && <p className="rule-change-footnote">※ {shortGamesPeriodNote(league)}</p>}
            {period !== "all" && period !== "clutch" && gameType !== "playoff" && hasManualBoxscoreSeason([season]) && <p className="rule-change-footnote">※ {MANUAL_BOXSCORE_PERIOD_NOTE}</p>}
            {boxCompare && compareNotes(boxCompare.rows.length === 0)}
          </ExportTarget>
        </>
      )}
    </>
  );
}


/**
 * ランキングページの選手版。掲載基準（所属チーム試合数の85%以上に出場、3P%/FT%/FG%/2P%は
 * さらに1試合あたりの試投/成功数の下限を併用）をスライダーで調整できるようにし、トップ20を
 * 表示する（DESIGN.md参照）。国籍区分の複数選択フィルタ・シチュエーション別フィルタにも対応する。
 *
 * 項目はチーム版ランキング・チーム詳細ページ「選手スタッツ」タブと同じトラディショナル/
 * アドバンスド/Misc/スコアリング（src/lib/playerSeasonBoxscore.ts）＋シューティング
 * （src/lib/shotTypeBreakdown.ts、shotTypeEntityColumns）のカテゴリから選べる。シチュエーション
 * 別フィルタ・レギュラー/プレーオフ選択が既定値のときは対象選手のPlayerSummary（既に取得済み）
 * だけで完結する0コスト経路を使い、フィルタが有効、またはMisc/スコアリングカテゴリ選択時
 * （PlayByPlays由来の項目のみでPlayerSummaryに存在しないため常に必要）だけ、対象選手
 * （掲載基準・国籍区分フィルタ通過後）分のPlayerGameLogを取得する
 * （PlayersListPage.tsxの「全選手スタッツ」タブと同じ「フィルタ選択時のみ取得する」遅延方式）
 */
function PlayerRankingSection({ season, league, teamColors, allTime = false }: { season: string; league: League; teamColors: Record<string, TeamColors> | undefined; allTime?: boolean }) {
  // 前シーズン比較で「差」で並べているときの向き（RankedList から受け取る。保存画像のサブタイトルに書く）
  const [diffSortDir, setDiffSortDir] = useState<"asc" | "desc" | null>(null);
  const exportRef = useRef<HTMLDivElement>(null);

  // ブラウザバック等でページが一度アンマウント・再マウントされても、直前のフィルタ条件を
  // 復元する（src/lib/pageStateCache.ts参照）
  // カテゴリ・項目・フィルタはURLのクエリに持つ（DESIGN.md 163章）。elig＝掲載基準の出場率（%）、ex＝項目ごとの追加の基準
  const [urlPlayerCategory, setCategory] = useUrlState(PLAYER_CATEGORY_PARAM, "traditional");
  // B.ONE には、シュートの種類（Shooting）の記録が無いので選べない（URL に書いてあっても Traditional で出す）。Career は旧B2＋B.ONE の経歴（506-14章）
  const playerCategoryBlocked = league === "one" && urlPlayerCategory === "shooting";
  // 歴代（DESIGN.md 494章）は Traditional・Advanced だけ（Misc・Scoring は選手ごとの試合ログを全シーズン分読むので重い。Shooting は 2023-24 以降だけ、Profile・Career はシーズンの成績でない）
  const allTimeCategoryBlocked = allTime && !PLAYER_ALLTIME_CATEGORIES.has(urlPlayerCategory);
  const category: PlayerRankCategory = playerCategoryBlocked || allTimeCategoryBlocked ? "traditional" : urlPlayerCategory;
  const defaultPlayerStat = playerDefaultStatKey(category);
  const [rawPlayerStatKey, setStatKey] = useUrlState(stringParam("stat", defaultPlayerStat, isStatKeyLike), defaultPlayerStat);
  const urlStatKey = canonicalStatKey(rawPlayerStatKey);
  // 歴代では、試合ログから数える項目（PACE・POSS）は選べない（URL に書いてあれば既定の項目で出す）
  const statKey = allTime && PLAYER_ALLTIME_HEAVY_STATS.has(urlStatKey) ? defaultPlayerStat : urlStatKey;
  const [gamesRatio, setGamesRatio] = useUrlState(GAMES_RATIO_ELIG_PARAM, MIN_GAMES_PLAYED_RATIO_FOR_RANKING);
  const [gamesRatioMax, setGamesRatioMax] = useUrlState(GAMES_RATIO_MAX_PARAM, 1);
  const [rawUrlAchievable, setAchievable] = useUrlState(ACHIEVABLE_PARAM, false);
  const urlAchievable = rawUrlAchievable && !allTime;
  // 掲載基準の「達成可能」は、残り試合数が正しいときだけ（B.ONE は、クラブの日程が60試合そろうまで出さない）
  const achievableSupported = useAchievableSupport(season, league);
  const achievableRaw = urlAchievable && achievableSupported;
  // 項目ごとの追加の基準（3P% なら 3PM 1.5・Shooting の成功率なら試投数がチームの試合数の半分）は、詳細フィルタのスタッツの条件の1行目に最初から入っている。
  // 数を変える・以下の行で上限をつける・行を消して基準なしにする、を詳細フィルタだけでできる（DESIGN.md 478章）
  const extraRule = EXTRA_ELIGIBILITY_RULES[extraRuleKey(statKey)];
  const shotMinApplies = category === "shooting" && /_[23]ppct$/.test(statKey);
  const critSeed = extraRule ? extraRule.defaultValue : shotMinApplies ? SHOT_PCT_MIN_ATTEMPTS_FACTOR : null;
  const critCodec = useMemo(() => criterionConditionsParam(critSeed, legacyExtraThreshold(shotMinApplies ? ["sa"] : ["ex"])), [critSeed, shotMinApplies]);
  const critInitial = useMemo(() => seedConditions(critSeed), [critSeed]);
  // 登録区分（全選手・日本人・外国籍/帰化/アジア）と、4つ目の「ルーキー」（cls=rookie。DESIGN.md 217章）。ルーキーを選べないシーズン（2016-17）では「全選手」として扱う
  const [selectedGroup, setSelectedGroup] = useUrlState(PLAYER_GROUP_PARAM, "all");
  const rookieSupported = rookieSupportedSeason(season);
  const selectedClassification: PlayerGroupFilter = isRookieFilter(selectedGroup) && !rookieSupported ? withRookie(selectedGroup, false) : selectedGroup;
  const rookieActive = isRookieFilter(selectedClassification);
  // そのシーズンのルーキー（登録区分でルーキーを選んだときの絞り込み用）
  const rookies = useSeasonRookies(season, rookieActive, league, rookieKindOf(selectedClassification) ?? "rookie");
  useRookieFilterCleanup(season, selectedGroup, () => setSelectedGroup(withRookie(selectedGroup, false)));
  // ポジション（複数選択、未選択＝全ポジション）。登録どおり（PG・PG/SG 等の完全一致）で、どれかに当てはまる選手（DESIGN.md 171章）
  const [positions, setPositions] = useUrlState(POSITION_PARAM, EMPTY_POSITIONS);
  const [urlFilter, setFilter] = useUrlState(situationalParam, DEFAULT_RANKING_FILTER);
  const [urlGameType, setGameType] = useUrlState(GAME_TYPE_PARAM, "regular");
  // 歴代では、試合種別・試合の条件・Q別・スタメン／ベンチ・前季比較は選べない（選手ごとの試合ログを全シーズン分読むので重い。DESIGN.md 494章）
  const filter = allTime ? DEFAULT_RANKING_FILTER : urlFilter;
  // 対象期間の「バイウィーク」の区間（条件別順位表と同じ区切り・呼び名。設計書524章）
  const biweekPeriods = useLeagueBiweekPeriods(season, league, !allTime);
  const gameType = allTime ? "regular" : urlGameType;
  // 平均/合計（チーム版と同じ URL のキー mode。DESIGN.md 179章）
  const [displayMode, setDisplayMode] = useUrlState(DISPLAY_MODE_PARAM, "perGame");
  // Q別・前後半。「試合」（既定値）選択時は、既存の PlayerSummary/PlayerGameLog ベースの経路をそのまま使う。
  // 区間を選んだときは、そのシーズンのピリオド別の索引から組み立てる（DESIGN.md 256章。以前は対象選手全員分の試合の生データを読んでいた）
  const [urlPeriod, setPeriod] = useUrlState(PLAYER_SEASON_PERIOD_PARAM, "all");
  const period = allTime ? "all" : urlPeriod;
  // 掲載基準の出場率をどの試合で数えるか（図解〔選手〕と共通の ratioScopeOf）。バイウィークの区間・前半戦と後半戦・ポストシーズン・会場・日付の期間指定は、
  // 選んだ試合の中だけで数え（出場した試合 ÷ 今のチームの、選んだ条件に当てはまる全試合）、「達成可能」は使わない。
  // 期間が効かないカテゴリ（Shooting・Profile・Career）・延長（試合数の基準）は対象外。クラッチタイムは、クラッチタイム出場率と一緒にかける
  // シチュエーション（全選手スタッツと同じ場面）。歴代では使わない。場面を選んでいるときの出場率は、その場面のチームの全試合で数える
  const [urlPlayerSituation, setSituation] = useUrlState(RANK_SITUATION_PARAM, "");
  const situationValue = allTime ? "" : urlPlayerSituation;
  const situationParam = useMemo(() => (allTime ? undefined : { value: situationValue, biweekPeriods }), [allTime, situationValue, biweekPeriods]);
  const ratioScope: RatioScope =
    allTime || category === "shooting" || category === "profile" || category === "career" || period === "ot"
      ? "season"
      : ratioScopeOf({ range: filter.range, gameType, venue: !!filter.homeAway, biweek: biweekPeriodIndexOfRange(filter.range, biweekPeriods) >= 0, situation: situationValue !== "" });
  const scopedRatio = !isSeasonRatio(ratioScope);
  const achievable = achievableRaw && !scopedRatio;
  // スタッツの条件（DESIGN.md 162章）。ブラウザバックで戻っても保持する。歴代では、試合ログから判定する項目の条件は使わない（選べなくする）
  const [urlAllConditions, setStatConditions] = useUrlState(critCodec, critInitial);
  const allConditions = useMemo(
    () => (allTime ? { ...urlAllConditions, conditions: urlAllConditions.conditions.filter((c) => !PLAYER_CONDITION_KEYS_NEEDING_LOGS.has(c.key)) } : urlAllConditions),
    [allTime, urlAllConditions],
  );
  const crit = criterionArgs(allConditions, critSeed);
  const statConditions = useMemo(() => withoutCriterion(allConditions), [allConditions]);
  const extraThreshold = extraRule ? crit.min : 0;
  // スタメン出場時／ベンチ出場時（設計書433章）
  const [urlRole, setRole] = useUrlState(ROLE_PARAM, "both");
  const role = allTime ? "both" : urlRole;
  // クラッチタイムの掲載基準: チームのクラッチタイムになった試合のうち、この割合（%）以上に出た選手（最低3試合。書かないと50。前の URL・保存した検索条件もこの初期値で開く。設計書479章）
  const [clutchRatio, setClutchRatio] = useUrlState(CLUTCH_RATIO_PARAM, CLUTCH_RATIO_DEFAULT);
  const [rolePercent, setRolePercent] = useUrlState(ROLE_SHARE_PARAM, DEFAULT_ROLE_SHARE_PERCENT);

  // 集計に渡す条件（ルーキーの一覧を除く）。歴代は、同じ条件を各シーズンに渡す（DESIGN.md 494章）
  const playerParams = {
    category,
    statKey,
    gamesRatio,
    gamesRatioMax,
    achievable,
    scopedRatio,
    extraThreshold,
    extraMax: extraRule ? crit.max : undefined,
    ...(shotMinApplies ? { shotMin: crit.min, shotMax: crit.max } : {}),
    group: selectedClassification,
    positions,
    filter,
    gameType,
    displayMode,
    period,
    statConditions,
    role,
    rolePercent,
    clutchRatio,
    situation: situationParam,
  };
  // 集計（掲載基準・試合ログの読み込み・行・値の定義・スタッツの条件の項目）は src/lib/playerSeasonRanking.ts。前シーズン比較の前季でも同じ処理を使う（DESIGN.md 218章）
  const {
    players,
    playersLoading,
    playersError,
    eligible,
    shownRows,
    selectedItem,
    currentItems,
    rankDef,
    related,
    rankMode,
    modeApplies,
    gamesDividedBy,
    ddtdPeriodOff,
    perOff,
    perSeasonOnly,
    effPeriodActive,
    periodActive,
    filterActive,
    roleActive,
    gameTypeActive,
    periodOption,
    situation,
    needsGameLogRecompute,
    conditionItems,
    conditionActive,
    conditionKeys,
    clubOf,
    registeredTarget,
    registeredPlayers,
    divisionHistory,
    opponentRecords,
    waiting,
    overtimeActive,
    periodFailed,
    retryPeriodSource,
  } = usePlayerSeasonRanking(season, { ...playerParams, rookieIds: rookies.ids }, { league });
  const positionOptions = useMemo(() => positionFilterOptions(players, positions), [players, positions]);

  // 前シーズン比較（DESIGN.md 218章）。試合の条件・試合区分・平均/合計・登録区分（日本人／外国籍・帰化・アジア）・ポジション・掲載基準は前季にも同じように当てはめ、
  // スタッツの条件とルーキーは今季だけに当てはめる（前季に条件を満たさなかった選手を、比較から外さないため）。前季のデータは、比較をオンにしたときだけ読む
  const [compareParam, setCompareParam] = useUrlState(COMPARE_PARAM, "off");
  const prevSeason = previousSeason(season);
  // 前季が 2025-26 以前のときは、外国籍・帰化・アジア特別枠を分けた区分で前季と比べられない（前季は区分を分けて記録していない）
  const splitCompareReason =
    includesSplitClassification(selectedClassification) && prevSeason !== null && !splitClassificationSeason(prevSeason)
      ? `前のシーズン（${prevSeason}）は外国籍・帰化・アジア特別枠を分けて記録していないため、前シーズンと比べられません。`
      : null;
  const compareReason = allTime ? ALLTIME_HEAVY_REASON : oneCompareReason(league, prevSeason, includesSplitClassification(selectedClassification)) ?? splitCompareReason ?? (situation.active ? situationCompareReason(situationValue, season, prevSeason && divisionHistory ? seasonDivisions(divisionHistory, prevSeason, league) : null) : null) ?? compareUnsupportedReason({
    season,
    categoryKind: category === "profile" || category === "career" ? "registered" : category === "shooting" ? "seasonTotal" : "boxscore",
    statKey,
    subject: "player",
    fromGameLogs: needsGameLogRecompute,
    filter,
    gameType,
    period,
    prevDivisions: prevSeason && divisionHistory ? seasonDivisions(divisionHistory, prevSeason, league) : null,
    league,
  });
  const compareActive = compareParam === "on" && !compareReason && prevSeason !== null;
  useCompareCleanup(season, compareParam, () => setCompareParam("off"));
  const prevRanking = usePlayerSeasonRanking(
    prevSeason ?? season,
    {
      category,
      statKey,
      // 掲載基準（出場率・達成可能・追加の基準）は今季だけに当てはめる。前季は、基準を満たしていなくても値を出す
      gamesRatio: 0,
      gamesRatioMax: 1,
      achievable: false,
      extraThreshold: 0,
      group: classPartOf(selectedClassification),
      rookieIds: null,
      positions,
      filter,
      gameType,
      displayMode,
      period,
      statConditions: DEFAULT_STAT_CONDITIONS,
      role,
      rolePercent: 0,
      clutchRatio: 0,
      situation: situationParam,
    },
    { enabled: compareActive, skipConditionItems: true, skipEligibility: true, league },
  );
  // 前季にもう一方のリーグ（B1 と B2 の間）だけでプレーした選手（DESIGN.md 584章）。両方でプレーした選手は、選んでいるリーグの値だけを出す（混ぜない）。
  // 同じ選手かどうかは選手IDで決める
  const otherBlocked =
    !compareActive || otherLeaguePrevBlocked({ league, prevSeason: prevSeason!, category, statKey, classFilter: selectedClassification, filter, situation: situationValue });
  const movedPlayerIds = useMemo(() => {
    if (otherBlocked || !players || !prevRanking.players) return new Set<string>();
    const played = new Set(prevRanking.players.filter((p) => p.gamesPlayed > 0).map((p) => p.playerId));
    return new Set(players.filter((p) => !played.has(p.playerId)).map((p) => p.playerId));
  }, [otherBlocked, players, prevRanking.players, league, prevSeason]);
  const otherActive = movedPlayerIds.size > 0;
  const otherRanking = usePlayerSeasonRanking(
    prevSeason ?? season,
    {
      category,
      statKey,
      gamesRatio: 0,
      gamesRatioMax: 1,
      achievable: false,
      extraThreshold: 0,
      group: classPartOf(selectedClassification),
      rookieIds: null,
      positions,
      filter,
      gameType,
      displayMode,
      period,
      statConditions: DEFAULT_STAT_CONDITIONS,
      role,
      rolePercent: 0,
      clutchRatio: 0,
      situation: situationParam,
    },
    { enabled: otherActive, skipConditionItems: true, skipEligibility: true, league: otherLeagueOf(league), onlyPlayerIds: movedPlayerIds },
  );
  // ファウルの列は、2026-27以降のシーズンではTF・TF1・TF2・FLAG・DISR、それ以前ではUFOUL・TF。そのシーズンに無い項目・条件は外す（DESIGN.md 16-8章）
  useFoulConditionCleanup(season, allConditions, setStatConditions);
  useFoulStatKeyCleanup(season, statKey, () => setStatKey(defaultPlayerStat));
  // シーズンで意味が変わるフィルタ（地区・月・期間指定・ポストシーズン）は、そのシーズンに無ければ外す（DESIGN.md 164・165章）
  useSeasonFilterCleanup({ season, filter, setFilter, gameType, setGameType, league });
  useDropUnavailableHalf(filter, setFilter, opponentRecords?.halves, gameType === "playoff");

  // 選んだ場面がこのシーズンに無い（まだ試合の無い月など）ときは、ほかの条件と同じく外す
  useEffect(() => {
    if (situation.missing) setSituation("");
  }, [situation.missing, setSituation]);

  const selectCategory = (next: PlayerRankCategory) => {
    setCategory(next);
    const nextKey = playerDefaultStatKey(next);
    setStatKey(nextKey);
    // 項目を変えたら、別の項目の基準の行（と前の書き方の基準）を引き継がない
    deleteUrlParams(["sk", "ex", "sa"]);
  };
  const selectStat = (next: string) => {
    setStatKey(next);
    deleteUrlParams(["sk", "ex", "sa"]);
  };

  const registeredOnlyIds = useMemo(() => new Set((registeredPlayers ?? []).map((p) => p.playerId)), [registeredPlayers]);
  // 名簿から足した選手（このシーズンに個人ページが無い）の名前は、個人ページがある一番新しいシーズンへつなぐ（表示は待たない。DESIGN.md 174章）
  const { data: playerPageSeasons } = useJsonData(
    () => (registeredTarget ? fetchPlayerPageSeasons() : Promise.resolve(null)),
    [registeredTarget],
  );

  // スマホ幅では名字だけ（同じ一覧で名字が重なる選手はフルネーム）
  const playerLabel = usePlayerLabel(shownRows.map((p) => p.name));
  const teamLabel = useTeamLabel();
  // その選手の試合数（名前の下の行・写真なしの保存画像の名前の横に入れる。「6試合」）。前季と比べているときは、すぐ隣に
  // 「継続」（前季の最後のチームと今季の今のチームが同じ）か「移籍」（違う）を添える。シーズン途中の移籍は、どちらも最後に所属したチームで比べる
  const prevTeamByPlayer = useMemo(() => new Map([...prevRanking.rows, ...(otherActive ? otherRanking.rows : [])].map((r) => [r.playerId, r.teamId])), [prevRanking.rows, otherActive, otherRanking.rows]);
  const moveText = (p: PlayerSummary) => {
    const prevTeam = compareActive ? prevTeamByPlayer.get(p.playerId) : undefined;
    return prevTeam === undefined ? undefined : prevTeam === p.teamId ? "継続" : "移籍";
  };
  const gamesText = (p: PlayerSummary) => {
    const g = gamesDividedBy(p);
    const move = moveText(p);
    return [g === undefined ? undefined : `${g}試合`, move].filter(Boolean).join("・") || undefined;
  };

  // 「プロフィール」カテゴリの年齢の基準日ラベル（表・画像出力に出す。そのシーズンの6月30日か今日の早い方。DESIGN.md 172章）。
  // 身長・体重は当時の値（補った値には＊。DESIGN.md 148章）なので基準日は出さない
  const profileBaseDateLabel = category === "profile" && selectedItem.key === "age" ? ageBaseDateLabel(season) : null;

  // 掲載基準の行（詳細フィルタ）。同じ項目は1つにまとめて書く。シーズン成績は、最初の基準のままでも出場率と並べて書く
  // 歴代では、試合ログから判定する項目（Misc・Scoring の項目など）は条件に選べない
  const usableConditionItems = useMemo(
    () => (allTime ? conditionItems.filter((i) => !PLAYER_CONDITION_KEYS_NEEDING_LOGS.has(i.key)) : conditionItems),
    [allTime, conditionItems],
  );
  const critItems = useMemo(
    () =>
      critSeed === null
        ? usableConditionItems
        : [
            extraRule
              ? criterionItem(extraRule.label, "1試合平均", { thresholdText: (v) => (Number.isInteger(Math.round(v * 1000) / 100) && Math.round(v * 10) / 10 === v ? v.toFixed(1) : String(Number(v.toFixed(3)))) })
              : criterionItem("試投数", "チームの試合数に対する倍率", {
                  thresholdText: (v) => (v === SHOT_PCT_MIN_ATTEMPTS_FACTOR ? "チームの試合数の半分" : `チームの試合数の${v}倍`),
                }),
            ...usableConditionItems,
          ],
    [critSeed, extraRule, usableConditionItems],
  );
  const critOpts = { criterionSeed: critSeed, showDefaultCriterion: true };
  const critParts = mergedStatConditionParts(allConditions, critItems, critOpts);
  const critTitle = mergedStatConditionsTitle(allConditions, critItems, critOpts);
  const critSummary = [...critParts.criterion, ...critParts.others].join(critTitle.joiner);
  const waitingForGameLogs = (rookieActive && rookies.loading) || waiting || (compareActive && prevRanking.waiting && !prevRanking.playersError) || (otherActive && otherRanking.waiting && !otherRanking.nobody && !otherRanking.playersError);
  const comparison =
    compareActive && prevSeason && !waitingForGameLogs && !ddtdPeriodOff
      ? compareView({
          currentRows: shownRows,
          currentKey: (p) => p.playerId,
          currentDef: rankDef,
          prevRows: prevRanking.rows,
          prevKey: (p) => p.playerId,
          prevDef: prevRanking.rankDef,
          other: otherActive ? { rows: otherRanking.rows, def: otherRanking.rankDef, colored: false, note: () => otherLeagueNote(null, league, prevSeason, true) } : null,
        })
      : null;

  if (playersLoading) return <p className="loading">読み込み中...</p>;
  if (playersError) return <p className="error-message">{playersError}</p>;
  if (!players || players.length === 0) return <p className="empty-message">データがありません</p>;

  // 「対象◯名」: すべての条件（区間の出場率・試合の条件・スタメン／ベンチの割合など）で絞ったあとの、順位の表に並ぶ人数。
  // Profile・Career は「対象＝登録していた選手全員、値の無い・0の選手は並べない」（DESIGN.md 173・175章）なので、スタッツの条件が無ければ登録選手の人数のまま
  const targetCount = registeredTarget && !conditionActive && !comparison ? eligible.length : shownRows.length;

  // PER は試合の条件を選んでいる間は値が無いので、表の代わりに理由を出す（設計書559章）
  const perBlocked = perOff && selectedItem.key === "per";
  const playerCategoryLabel =
    category === "shooting"
      ? CATEGORY_LABELS.shooting
      : category === "profile" || category === "career"
        ? CATEGORY_LABELS[category]
        : (SEASON_BOX_TABS.find((t) => t.key === category)?.label ?? category);
  const playerScopeLabels =
    category === "shooting"
      ? SEASON_TOTAL_ONLY_LABELS
      : category === "profile"
        ? []
        : category === "career"
          ? ["Bリーグ（2016-17）以降の累計"]
        : composeLabels(gameTypeLabels(gameType, season), situation.active && situation.label ? [situation.label] : [], situationalFilterLabels(filter, { season, gameType, biweekPeriods }), periodLabels(periodOption), roleLabels(role, rolePercent));
  // 保存画像の見出しの1行目の下に出す対象期間。期間が効かないカテゴリ（Shooting・Profile・Career）と、条件の行に無いときは出さない
  const playerRangeLabel = rangeScopeLabel(filter.range, { season, gameType, biweekPeriods });
  const playerRangeScope = playerRangeLabel && playerScopeLabels.includes(playerRangeLabel) ? playerRangeLabel : undefined;
  // 掲載基準の書き方。クラッチタイムは、普通の出場率とクラッチタイム出場率の両方
  const eligibilityTexts = [
    ...scopedRatioLabels(ratioScope, eligibilityLabels({ gamesRatio, gamesRatioMax, achievable })),
    ...(period === "clutch" && !registeredTarget ? [clutchRatioLabel(clutchRatio)] : []),
  ];
  // 条件の行: 画面は今までどおり（「登録区分: 日本人」を書く）。保存画像はタイトルの頭に区分名を付け、差で並べているときは「差の大きい順」を足す（DESIGN.md 472章）
  const playerConditions = (forExport: boolean) =>
    composeLabels(
        playerCategoryLabel,
        compareActive && COMPARE_LABEL,
        // 前シーズン比較で「差」を並べ替えの基準にしているとき（保存画像だけ。画面は変えない）
        forExport && compareActive && diffSortDir ? (diffSortDir === "desc" ? "差の大きい順" : "差の小さい順") : [],
        // Career は、そのシーズンの登録選手を、そのシーズン終了時点の累計で並べる（通算記録の「歴代」と区別する。DESIGN.md 193章）
        category === "career" ? "シーズン終了時点の累計" : [],
        // 登録区分は選手名の下に書かないので、指定したときはタイトルの下の行に書く（「全選手」は書かない。DESIGN.md 170章）
        forExport ? classificationConditionLabels(selectedClassification) : classificationLabels(selectedClassification),
        // ポジションは選択肢が9つだけなので、選んだものを省略せずに全部書く（「他N」にしない。DESIGN.md 178章）
        multiSelectLabels("ポジション", selectedPositionLabels(positionOptions, positions), "全ポジション", Infinity),
        // 平均/合計は初期値（平均）でも必ず書く（画像だけ見ても分かるように。初期値を書かないルールの例外。DESIGN.md 179章）。
        // 切り替えの対象外の項目（割合・Profile・Career）では書かない
        modeApplies ? displayModeLabels(rankMode) : [],
        playerScopeLabels,
        registeredTarget ? "登録選手" : overtimeActive ? (period === "clutch" ? eligibilityTexts : (subsetEligibilityLabel(period) ?? OVERTIME_ELIGIBILITY_LABEL)) : [...eligibilityTexts, ...critParts.criterion],
      );
  const playerStatJa = statJa(selectedItem.label);
  // Q別・前後半は、条件の行に periodLabels を入れる場合（下の else）だけ、見出しの頭に移す
  const playerPeriodHead = category === "shooting" || category === "profile" || category === "career" ? undefined : periodTitleHead(periodOption);
  const playerScreenTitle = makeRankingTitle("個人", season, playerStatJa, playerConditions(false), undefined, playerPeriodHead);
  const playerTitle = makeRankingTitle(
    "個人",
    season,
    playerStatJa,
    playerConditions(true),
    selectedClassification !== "all" && classPartOf(selectedClassification) !== "all" ? classificationFilterLabel(selectedClassification) : undefined,
    playerPeriodHead,
  );

  // フィルタバー（DESIGN.md 105章）。掲載基準（出場率＋項目固有の追加基準）はスライダーを
  // ポップオーバーに入れた軸として置く。シューティング・プロフィールは試合種別・S軸・Q別/前後半が対象外
  const playerFilterDisabledReason =
    category === "shooting"
      ? "このカテゴリはレギュラーシーズンの通算集計値のみ対応です（登録区分・掲載基準のみ連動します。2023-24シーズン以降のみ対応）。"
      : category === "profile"
        ? "このカテゴリは試合種別・シチュエーション別フィルタ・Q別/前後半の対象外です（登録区分・ポジションのみ適用されます）。"
        : category === "career"
          ? "このカテゴリは試合種別・シチュエーション別フィルタ・Q別/前後半の対象外です（登録区分・ポジションのみ適用されます）。"
        : undefined;
  const clutchEligibility = period === "clutch" && !registeredTarget;
  const eligibilitySummary = eligibilityTexts.join(LABEL_SEPARATOR);
  // 選択欄のボタンの文字。スマホ幅でも切れないよう、長くなる組み合わせだけ短く書く（全部の書き方は、下の「対象◯名」の行と条件の行に出る）
  const eligibilityButton =
    clutchEligibility && eligibilityTexts.length > 1
      ? eligibilityTexts.map((t) => t.replace(/^.*出場率/, "")).join(LABEL_SEPARATOR)
      : eligibilitySummary.replace("場面の試合の出場率", "場面の");
  const eligibilityAxis: FilterAxis = {
    kind: "popover",
    id: "eligibility",
    label: "掲載基準",
    tier: "primary",
    disabledReason: registeredTarget
      ? "このカテゴリは、このシーズンに登録していた選手全員が対象です（出場の有無を問わず、掲載基準は使いません）。"
      : overtimeActive && !clutchEligibility
        ? (subsetEligibilityReason(period) ?? OVERTIME_ELIGIBILITY_REASON)
        : undefined,
    value: `${Math.round(gamesRatio * 100)}-${Math.round(gamesRatioMax * 100)}|${achievable ? "ach" : ""}${clutchEligibility ? `|clutch-${clutchRatio}` : ""}`,
    defaultValue: `${Math.round(MIN_GAMES_PLAYED_RATIO_FOR_RANKING * 100)}-100|${clutchEligibility ? `|clutch-${CLUTCH_RATIO_DEFAULT}` : ""}`,
    onChange: () => {
      setClutchRatio(CLUTCH_RATIO_DEFAULT);
      setGamesRatio(MIN_GAMES_PLAYED_RATIO_FOR_RANKING);
      setGamesRatioMax(1);
      setAchievable(false);
    },
    summary: eligibilityButton,
    chipValue: eligibilitySummary,
    content: (
      <>
        <GamesPlayedRatioSlider
          label="出場率"
          min={Math.round(gamesRatio * 100)}
          max={Math.round(gamesRatioMax * 100)}
          onChange={(a, b) => {
            setGamesRatio(a / 100);
            setGamesRatioMax(b / 100);
          }}
        />
        {achievableSupported && !allTime && !scopedRatio && (
          <AchievableCheckbox checked={achievable} onChange={setAchievable} />
        )}
        {achievableSupported && !allTime && scopedRatio && <p className="filter-bar-note ratio-scope-note">{ACHIEVABLE_HIDDEN_REASONS[ratioScope as Exclude<RatioScope, "season" | "recent">]}</p>}
        {clutchEligibility && (
          <EligibilitySlider label="クラッチタイム出場率" value={clutchRatio} min={0} max={100} step={CLUTCH_RATIO_STEP} format={(v) => `${v}%`} onChange={setClutchRatio} />
        )}
      </>
    ),
  };
  const playerFilterAxes: FilterAxis[] = [
    classificationAxis(selectedGroup, setSelectedGroup, { season }),
    rookieAxis(selectedGroup, setSelectedGroup, { disabledReason: rookieSupported ? undefined : ROOKIE_UNSUPPORTED_REASON }),
    multiSelectAxis({
      id: "position",
      label: "ポジション",
      options: positionOptions,
      selected: positions,
      onChangeSelected: setPositions,
      allLabel: "全ポジション",
      maxShown: Infinity,
    }),
    gameTypeAxis(gameType, setGameType, season, { disabledReason: allTime ? ALLTIME_HEAVY_REASON : playerFilterDisabledReason }),
    // 対象外の項目では無効にし、平均のまま見せる（URL の mode は残すので、対象の項目に戻ると合計に戻る）
    displayModeAxis(rankMode, setDisplayMode, {
      disabledReason: modeApplies
        ? undefined
        : ddtdPeriodOff
          ? playerPeriodFoulUnavailable(selectedItem.key, true)
            ? `「${statJa(selectedItem.label)}」は、選手のQ別・前後半などの区分ごとの記録が無いため対象外です。`
            : DDTD_PERIOD_REASON(statJa(selectedItem.label))
          : category === "profile" || category === "career"
          ? "このカテゴリは平均/合計の切り替えの対象外です。"
          : `「${statJa(selectedItem.label)}」は割合・率（または試合数）の項目のため、平均/合計の切り替えの対象外です。`,
    }),
    periodAxis(period, setPeriod, SEASON_PERIOD_OPTIONS, { disabledReason: allTime ? ALLTIME_HEAVY_REASON : playerFilterDisabledReason }),
    // 複数のシーズンをまたぐ表（歴代）には出さない
    ...(allTime ? [] : [rankSituationAxis(situation, situationValue, setSituation, playerFilterDisabledReason ? SITUATION_SEASON_ONLY_REASON : undefined)]),
    roleAxis({
      role,
      onChange: setRole,
      share: { value: rolePercent, onChange: setRolePercent },
      disabledReason: allTime ? ALLTIME_HEAVY_REASON : playerFilterDisabledReason,
    }),
    ...situationalAxes(filter, setFilter, {
      opponentWinRateSupported: !!opponentRecords,
      opponentLatestWinRateSupported: !!opponentRecords?.latestWinRates,
      ownTeamDivisionSupported: !!divisionHistory,
      ownDivisions: seasonDivisions(divisionHistory, season, league),
      opponentDivisions: opponentDivisionChoices(divisionHistory, season, league),
      disabledReason: allTime ? ALLTIME_HEAVY_REASON : playerFilterDisabledReason,
      biweekPeriods,
      halves: opponentRecords?.halves,
      playoffOnly: gameType === "playoff",
    }),
    eligibilityAxis,
    compareAxis(compareParam, setCompareParam, compareReason),
  ];
  const clearPlayerFilters = () => {
    setSelectedGroup("all");
    setPositions([]);
    setGameType("regular");
    setDisplayMode("perGame");
    setPeriod("all");
    setRole("both");
    setRolePercent(DEFAULT_ROLE_SHARE_PERCENT);
    setSituation("");
    setFilter({ range: { kind: "all" } });
    setCompareParam("off");
    eligibilityAxis.onChange("");
    setStatConditions(critInitial);
  };

  return (
    <>
      <FilterBar
        axes={playerFilterAxes}
        stateKey="rankings:player"
        onClearAll={clearPlayerFilters}
        advancedExtra={statConditionsBarExtra(allConditions, setStatConditions, critItems, { defaultKey: critSeed !== null ? CRITERION_KEY : "min", initial: critInitial, summary: critSummary })}
      />

      <div className="tab-bar">
        {SEASON_BOX_TABS.map((t) => (
          <button
            key={t.key}
            className={`tab-button${category === t.key ? " active" : ""}`}
            onClick={() => selectCategory(t.key)}
            type="button"
            disabled={allTime && !PLAYER_ALLTIME_CATEGORIES.has(t.key)}
            title={allTime && !PLAYER_ALLTIME_CATEGORIES.has(t.key) ? ALLTIME_HEAVY_REASON : undefined}
          >
            {t.label}
          </button>
        ))}
        <button
          className={`tab-button${category === "shooting" ? " active" : ""}`}
          onClick={() => selectCategory("shooting")}
          type="button"
          disabled={league === "one" || allTime}
          title={league === "one" ? ONE_RANKING_SHOOTING_REASON : allTime ? PLAYER_ALLTIME_OTHER_REASON : undefined}
        >
          {CATEGORY_LABELS.shooting}
        </button>
        <button
          className={`tab-button${category === "profile" ? " active" : ""}`}
          onClick={() => selectCategory("profile")}
          type="button"
          disabled={allTime}
          title={allTime ? PLAYER_ALLTIME_OTHER_REASON : undefined}
        >
          {CATEGORY_LABELS.profile}
        </button>
        <button
          className={`tab-button${category === "career" ? " active" : ""}`}
          onClick={() => selectCategory("career")}
          type="button"
          disabled={allTime}
          title={allTime ? PLAYER_ALLTIME_OTHER_REASON : undefined}
        >
          {CATEGORY_LABELS.career}
        </button>
      </div>
      {playerCategoryBlocked && <p className="standings-tab-note">{ONE_RANKING_SHOOTING_REASON}</p>}
      {allTimeCategoryBlocked && !playerCategoryBlocked && (
        <p className="standings-tab-note">{CATEGORY_LABELS[urlPlayerCategory as keyof typeof CATEGORY_LABELS] ?? urlPlayerCategory}は{urlPlayerCategory === "misc" || urlPlayerCategory === "scoring" ? ALLTIME_HEAVY_REASON : PLAYER_ALLTIME_OTHER_REASON}。Traditional を出しています。</p>
      )}

      <FilterBar
        axes={[
          statItemAxis(
            category === "shooting"
              ? shootingStatItems(currentItems)
              : currentItems.map((i) =>
                  allTime && PLAYER_ALLTIME_HEAVY_STATS.has(i.key)
                    ? { ...i, label: `${statJa(i.label)}（${ALLTIME_HEAVY_REASON}）`, disabled: true }
                    : effPeriodActive && (i.key === "dd2" || i.key === "td3" || i.key === "pts10" || playerPeriodFoulUnavailable(i.key, true))
                    ? { ...i, label: `${statJa(i.label)}（Q別・前後半は対象外）`, disabled: true }
                    : effPeriodActive && period === "clutch" && (i.key === "fd" || i.key === "eff")
                      ? { ...i, label: `${statJa(i.label)}（クラッチタイムは対象外）`, disabled: true }
                    : perOff && i.key === "per"
                      ? { ...i, label: `${statJa(i.label)}（${PER_CONDITION_OFF_REASON}）`, disabled: true }
                      : i,
                ),
            statKey,
            selectStat,
          ),
        ]}
        stateKey="rankings:player:stat"
        simple
        wide
      />

      {allTime ? (
        <PlayerAllTimeRanking
          league={league}
          params={playerParams}
          teamColors={teamColors}
          title={allTimeTitle(playerStatJa)}
          conditions={playerConditions(false)}
          exportTitle={allTimeTitle(playerStatJa, selectedClassification !== "all" && classPartOf(selectedClassification) !== "all" ? classificationFilterLabel(selectedClassification) : undefined)}
          exportConditions={playerConditions(true)}
          statConditions={critTitle}
          filename={buildExportFilename(["個人ランキング", "歴代シーズン成績", playerStatJa, ...playerConditions(true)])}
          notes={
            <>
              {rankMode === "total" && <p className="rule-change-footnote">※ {ALLTIME_TOTAL_NOTE}</p>}
              {rookieKindOf(selectedClassification) === "rookie" && <p className="rule-change-footnote">※ {rookieNote(league)}</p>}
              <ClassificationNotes filter={selectedClassification} scope="season" />
            </>
          }
        />
      ) : (
      <>
      <div className="filter-block">
        {!perBlocked && (
          <p className="page-subtitle">
            {/* 試合ログを読み終えるまでは人数が決まらないので、途中の数を出さない */}
            {waitingForGameLogs ? "" : `対象${targetCount}名中、`}上位{PLAYER_RANK_TOP_N}名を表示
            {clutchEligibility && `（掲載基準: ${eligibilitySummary}・クラッチタイムに出た試合が${OVERTIME_MIN_GAMES}試合以上）`}
            {comparison && `（今季の掲載基準を満たす選手。前季に記録がない選手は「-」）`}
            {conditionActive && "（スタッツの条件で絞り込んだ中での順位）"}
          </p>
        )}
      </div>

      {splitClassificationBlocked(selectedClassification, season) ? (
        <p className="empty-message">{SPLIT_CLASSIFICATION_UNAVAILABLE_REASON}</p>
      ) : rookieActive && rookies.error ? (
        <p className="error-message">ルーキーの一覧を読み込めませんでした。{rookies.error}</p>
      ) : compareActive && (prevRanking.playersError || (otherActive && otherRanking.playersError)) ? (
        <p className="error-message">前のシーズンのデータを読み込めませんでした。{prevRanking.playersError ?? otherRanking.playersError}</p>
      ) : periodFailed || (compareActive && prevRanking.periodFailed) || (otherActive && otherRanking.periodFailed) ? (
        <PeriodIndexFailure onRetry={() => (retryPeriodSource(), prevRanking.retryPeriodSource(), otherRanking.retryPeriodSource())} />
      ) : waitingForGameLogs ? (
        <p className="loading">読み込み中...</p>
      ) : ddtdPeriodOff ? (
        <p className="empty-message">Q別・前後半を選んでいるため、「{statJa(selectedItem.label)}」の順位は表示しません。</p>
      ) : perBlocked ? (
        <p className="empty-message">{PER_CONDITION_OFF_MESSAGE}</p>
      ) : ON_COURT_SHARE_STAT_KEYS.has(selectedItem.key) && onCourtShareSeasonUnsupported(season) ? (
        <p className="empty-message">{ON_COURT_SHARE_LEGACY_REASON(statJa(selectedItem.label))}</p>
      ) : situation.active && targetCount === 0 ? (
        // まだ試合がない場面（シーズン途中の「年明け後」など）で、空の表だけが出ないようにする
        <p className="empty-message">「{situation.label}」に当てはまる試合がまだないか、掲載基準などの条件に合う選手がいません。</p>
      ) : (
        <>
          <ExportImageButton
            targetRef={exportRef}
            filename={playerTitle.filename}
            baseDate={{ kind: "season", season, gameType }}
            ranking={{ media: "写真", unit: "名", top: PLAYER_RANK_TOP_N }}
          />
          <ExportTarget
            ref={exportRef}
            baseDate={{ kind: "season", season, gameType }}
            className={`export-target-compact export-target-rankings-player export-target-teamcol${comparison ? " export-target-compare" : ""}${related ? " export-target-related" : ""}${related && related.labels.length >= 3 ? " export-target-related3" : ""}`}
          >
            <ConditionTitle
              title={playerScreenTitle.title}
              conditions={playerScreenTitle.conditions}
              exportTitle={playerTitle.title}
              exportConditions={playerTitle.conditions}
              exportScopeExtra={playerRangeScope}
              statConditions={critTitle}
            />
            {profileBaseDateLabel && <p className="rule-change-footnote ranking-base-date">{profileBaseDateLabel}</p>}
            <RankedList
              rows={comparison ? comparison.rows : shownRows}
              compare={comparison?.compare}
              def={rankDef}
              gamesOf={gamesDividedBy}
              rowKey={(p) => p.playerId}
              related={related ?? undefined}
              name={(p) => playerLabel(p.name)}
              // 選手名の下はチーム名とポジション（登録区分はタイトルの下の行）。ポジションの「＊」（当時の値でない印）と注意書きは、
              // 身長・体重・年齢を並べる Profile でだけ出す（DESIGN.md 170章）
              subLabel={(p) => {
                // チーム名は保存画像だけチームの色で塗る（TeamChip。画面は今のまま）
                const team = teamLabel(clubOf(p).teamId, clubOf(p).teamName);
                const rest = [category === "profile" ? positionText(p) : p.position, gamesText(p)].filter(Boolean).join("・");
                return (
                  <>
                    {team && <TeamChip teamId={clubOf(p).teamId} season={season}>{team}</TeamChip>}
                    {team && rest ? "・" : ""}
                    {rest}
                  </>
                );
              }}
              linkTo={(p) => {
                if (!registeredOnlyIds.has(p.playerId)) return `/players/${p.playerId}`;
                const s = playerPageSeasons?.latestSeason[p.playerId];
                return s ? `/players/${p.playerId}?season=${s}` : undefined;
              }}
              teamColor={(p) => teamColorOf(teamColors, clubOf(p).teamId, season)?.primary}
              chipColor={(p) => teamChipColor(clubOf(p).teamId, teamColors, season)}
              avatar={(p) => <PlayerPhoto playerId={p.playerId} size={56} className="player-cell-photo" placeholder season={season} teamId={clubOf(p).teamId} />}
              teamCol={{
                abbr: (p) => teamShortName(clubOf(p).teamId, clubOf(p).teamName),
                // PC幅・保存画像は名前の下の行を出さない（名前を大きくするため。ポジション・試合数は出さない）。前シーズン比較のときだけ「継続」「移籍」を添える
                // 場面を選んでいるときは、その場面の試合数も添える
                subWide: (p) => (situation.active ? gamesText(p) : moveText(p)),
              }}
              nameLineFirst
              onDiffSort={setDiffSortDir}
              exportKeepSub={!!comparison || situation.active}
              limit={PLAYER_RANK_TOP_N}
              compact
            />
            {selectedItem.key === "per" && perSeasonOnly && <p className="rule-change-footnote">※ PERはシーズン全体の値です</p>}
            {category === "profile" && <HeightWeightNote players={eligible} />}
            {/* 年齢の基準日の注意書きは、年齢を表示しているとき（Profile の年齢）と、スタッツの条件で年齢を使っているときだけ（DESIGN.md 172章） */}
            {((category === "profile" && selectedItem.key === "age") || conditionKeys.includes("age")) && (
              <p className="rule-change-footnote">※ {AGE_BASE_NOTE}</p>
            )}
            {category === "career" && <p className="rule-change-footnote">※ {careerNote(league)}</p>}
            {category === "misc" && isRuleChangeStatKey(selectedItem.key) && <RuleChangeFootnote seasons={[season]} />}
            {rookieKindOf(selectedClassification) === "rookie" && <p className="rule-change-footnote">※ {rookieNote(league)}</p>}
            <ClassificationNotes filter={selectedClassification} scope="season" />
            {overtimeActive && period === "ot" && <p className="rule-change-footnote">※ {OVERTIME_GAMES_NOTE}</p>}
            {effPeriodActive && period !== "clutch" && gameType !== "regular" && hasShortGameSeason(compareActive && prevSeason ? [season, prevSeason] : [season]) && (
              <p className="rule-change-footnote">※ {shortGamesPeriodNote(league)}</p>
            )}
            {effPeriodActive && period !== "clutch" && gameType !== "playoff" && hasManualBoxscoreSeason(compareActive && prevSeason ? [season, prevSeason] : [season]) && (
              <p className="rule-change-footnote">※ {MANUAL_BOXSCORE_PERIOD_NOTE}</p>
            )}
            {comparison && <CompareNotes season={season} prevSeason={prevSeason!} mode={hasRelatedStats(category, selectedItem.key) ? "perGame" : rankMode} narrowed={rookieActive || conditionActive} kind="player" empty={comparison.rows.length === 0} league={league} withOther={!otherBlocked} />}
          </ExportTarget>
        </>
      )}
      </>
      )}
    </>
  );
}

export function RankingsPage({ season }: { season: string }) {
  const league = useLeague();
  // チーム/個人はURLのクエリ（m=player）に持つ。切り替えたら前の側のフィルタのクエリは消す（DESIGN.md 163章）
  const [mode, setModeParam] = useUrlState(RANKING_MODE_PARAM, "team");
  const [urlKindParam, setKindParam] = useUrlState(RANKING_KIND_PARAM, "season");
  // B.ONE も B.PREMIER と同じ種類を選べる（通算・歴代は旧B2＋B.ONE の季だけで数える。DESIGN.md 506-14章）
  const kindParam: RankingKind = urlKindParam;
  const [urlScope, setScopeParam] = useUrlState(RECORDS_SCOPE_PARAM, "allTime");
  const scope = urlScope;
  const [attendanceScope] = useUrlState(ATTENDANCE_SCOPE_PARAM, "season");
  const [seasonSpan, setSeasonSpanParam] = useUrlState(SEASON_SPAN_PARAM, "season");
  // 個人には1シーズン記録が無く、チームには勝負所・アシストペアが無いので、URLにそのkがあっても通常のシーズン成績にする
  const kind: RankingKind =
    (mode === "player" && (kindParam === "special" || kindParam === "attendance")) || (mode === "team" && (kindParam === "clutch" || kindParam === "assistPair" || kindParam === "threshold" || kindParam === "lineup")) ? "season" : kindParam;
  const [urlPairUnit, setPairUnit] = useUrlState(PAIR_UNIT_PARAM, "season");
  const pairUnit = urlPairUnit;
  const [thresholdUnit, setThresholdUnit] = useUrlState(THRESHOLD_UNIT_PARAM, "count");
  const [lineupUnit, setLineupUnit] = useUrlState(LINEUP_UNIT_PARAM, "onoff");
  const [urlLineupRange, setLineupRange] = useUrlState(LINEUP_RANGE_PARAM, "season");
  const lineupRange = urlLineupRange;
  const setMode = (next: Mode) => {
    if (next === mode) return;
    clearUrlParams();
    setModeParam(next);
  };
  // 種類を切り替えたら、前の種類のフィルタのクエリは消す（チーム／個人は残す）
  const setKind = (next: RankingKind) => {
    if (next === kind) return;
    clearUrlParams();
    setModeParam(mode);
    setKindParam(next);
  };
  const { data: teamColors } = useJsonData(() => fetchTeamColors(), []);
  const gameRecords = kind === "game";
  // 1シーズン記録はチームだけ（個人には1シーズンの記録の項目が無い）
  const kinds: RankingKind[] = mode === "team" ? ["season", "game", "career", "special", "attendance"] : ["season", "game", "career", "clutch", "assistPair", "threshold", "lineup"];
  // 歴代（通算記録は常に歴代）はシーズンに依らないので、シーズンを出さない。勝負所は通算（歴代）かシーズン、アシストペアは1試合・通算（歴代）かシーズン
  const seasonAllTime = kind === "season" && seasonSpan === "allTime";
  // シーズン／歴代を切り替えたら、選べる条件が違うので、チーム／個人・種類・カテゴリ・項目・平均／合計・登録区分などは残して、歴代で選べない条件だけ消す
  const setSeasonSpan = (next: SeasonSpan) => {
    if (next === seasonSpan) return;
    if (next === "allTime") deleteUrlParams(ALLTIME_CLEARED_PARAMS);
    setSeasonSpanParam(next);
  };
  const allTimeRecords =
    seasonAllTime ||
    kind === "career" ||
    kind === "special" ||
    (kind === "attendance" && attendanceScope === "allTime") ||
    ((gameRecords || kind === "clutch") && scope === "allTime") ||
    (kind === "assistPair" && pairUnit !== "season") ||
    (kind === "threshold" && (thresholdUnit !== "count" || scope === "allTime")) ||
    (kind === "lineup" && lineupRange === "career");

  return (
    <div data-design="v2" className="rankings-page">
      <PageTitleRow subtitle={allTimeRecords ? "歴代" : `${season}シーズン`}>ランキング</PageTitleRow>

      <div className="mode-toggle">
        <button className={mode === "team" ? "active" : ""} onClick={() => setMode("team")}>
          チーム
        </button>
        <button className={mode === "player" ? "active" : ""} onClick={() => setMode("player")}>
          個人
        </button>
      </div>

      {kinds.length > 1 && (
        <div className="mode-toggle ranking-kind-toggle">
          {kinds.map((k) => (
            <button
              key={k}
              type="button"
              className={kind === k ? "active" : ""}
              onClick={() => setKind(k)}
            >
              {RANKING_KIND_LABELS[k]}
            </button>
          ))}
        </div>
      )}
      {kind === "season" && (
        <div className="mode-toggle records-scope-toggle">
          {(
            [
              ["season", "シーズン"],
              ["allTime", "歴代"],
            ] as const
          ).map(([key, label]) => (
            <button key={key} type="button" className={seasonSpan === key ? "active" : ""} onClick={() => setSeasonSpan(key)}>
              {label}
            </button>
          ))}
        </div>
      )}
      {kind === "clutch" && (
        <div className="mode-toggle records-scope-toggle">
          {(
            [
              ["allTime", "通算"],
              ["season", "シーズン"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={scope === key ? "active" : ""}
              onClick={() => setScopeParam(key)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {kind === "assistPair" && (
        <div className="mode-toggle records-scope-toggle">
          {PAIR_UNITS.map((u) => (
            <button
              key={u}
              type="button"
              className={pairUnit === u ? "active" : ""}
              onClick={() => setPairUnit(u)}
            >
              {PAIR_UNIT_LABELS[u]}
            </button>
          ))}
        </div>
      )}
      {kind === "threshold" && (
        <>
          <div className="mode-toggle records-scope-toggle">
            {THRESHOLD_UNITS.map((u) => (
              <button key={u} type="button" className={thresholdUnit === u ? "active" : ""} onClick={() => setThresholdUnit(u)}>
                {THRESHOLD_UNIT_LABELS[u]}
              </button>
            ))}
          </div>
          {thresholdUnit === "count" && (
            <div className="mode-toggle records-scope-toggle">
              {(
                [
                  ["allTime", "通算"],
                  ["season", "シーズン"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={scope === key ? "active" : ""}
                  onClick={() => setScopeParam(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {kind === "lineup" && (
        <>
          <div className="mode-toggle records-scope-toggle">
            {LINEUP_UNITS.map((u) => (
              <button key={u} type="button" className={lineupUnit === u ? "active" : ""} onClick={() => setLineupUnit(u)}>
                {LINEUP_UNIT_LABELS[u]}
              </button>
            ))}
          </div>
          <div className="mode-toggle records-scope-toggle">
            {(
              [
                ["season", "シーズン"],
                ["career", "通算"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={lineupRange === key ? "active" : ""}
                onClick={() => setLineupRange(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </>
      )}
      {gameRecords && (
        <div className="mode-toggle records-scope-toggle">
          {(
            [
              ["allTime", "歴代"],
              ["season", "シーズン"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={scope === key ? "active" : ""}
              onClick={() => setScopeParam(key)}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <RankingPresets />

      {/* カテゴリのタブを「ページの主タブ」ではなく従のタブとして扱うため、ルート直下に置かない（v2のCSSは > .tab-bar だけを主タブにする） */}
      <div>
        {kind === "lineup" ? (
          <PlayerLineupRanking key={`${league}-${season}`} season={season} teamColors={teamColors ?? undefined} />
        ) : kind === "threshold" ? (
          <PlayerThresholdRanking key={`${league}-${season}`} season={season} teamColors={teamColors ?? undefined} />
        ) : kind === "clutch" ? (
          <PlayerClutchRanking key={`${league}-${season}`} season={season} teamColors={teamColors ?? undefined} />
        ) : kind === "assistPair" ? (
          <AssistPairRanking key={`${league}-${season}`} season={season} teamColors={teamColors ?? undefined} />
        ) : kind === "special" ? (
          <TeamSeasonRecordRanking teamColors={teamColors ?? undefined} />
        ) : kind === "attendance" ? (
          <TeamAttendanceRanking season={season} teamColors={teamColors ?? undefined} />
        ) : kind === "career" ? (
          mode === "player" ? (
            <PlayerCareerRecordRanking teamColors={teamColors ?? undefined} />
          ) : (
            <TeamCareerRecordRanking teamColors={teamColors ?? undefined} />
          )
        ) : gameRecords ? (
          mode === "player" ? (
            <PlayerGameRecordRanking key={`${league}-${season}`} season={season} teamColors={teamColors ?? undefined} />
          ) : (
            <TeamGameRecordRanking key={`${league}-${season}`} season={season} teamColors={teamColors ?? undefined} />
          )
        ) : mode === "team" ? (
          <TeamRankingSection key={`${league}-${season}`} season={season} league={league} teamColors={teamColors ?? undefined} allTime={seasonAllTime} />
        ) : (
          <PlayerRankingSection key={`${league}-${season}`} season={season} league={league} teamColors={teamColors ?? undefined} allTime={seasonAllTime} />
        )}
      </div>
    </div>
  );
}