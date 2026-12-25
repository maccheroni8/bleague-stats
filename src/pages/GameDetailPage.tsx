import { reconstructedPeriodPlusMinus } from "../lib/playerSeasonBoxscore";
import { SaveMenu } from "../components/SaveMenu";
import { Fragment, useEffect, type CSSProperties, type ThHTMLAttributes } from "react";
import { usePageState } from "../lib/pageStateCache";
import { GLOSSARY_ANCHORS } from "../lib/glossaryAnchors";
import { GlossaryNote } from "../components/GlossaryNote";
import { useNavigationType, useParams } from "react-router-dom";
import { replacementGameOf } from "../lib/replacementGames";
import { SeasonLink as Link } from "../components/SeasonLink";
import { fetchGame, fetchPlayers, fetchSchedule, fetchSeasonRules, fetchTeamColors, fetchYahooGamePbp } from "../lib/data";
import { teamColorsForSeason } from "../lib/teamSeasonColors";
import { CATEGORY_LABELS } from "../lib/categoryLabels";
import { useJsonData } from "../lib/useJsonData";
import { leagueName, useLeague } from "../lib/league";
import { seasonRuleFor } from "../../shared/seasonRules";
import { isPbpSupported, isShotChartSupported, useSeasonCoverage, useYahooPbpCoverage } from "../lib/useSeasonCoverage";
import { formatPct } from "../lib/format";
import { CLASSIFICATION_COLORS, classificationGroup, splitClassificationSeason, splitGroupOf } from "../lib/classificationFilter";
import { NATURALIZED_ASIA_LABEL } from "../lib/statNames";
import { makeClassifier } from "../../shared/registration";
import { loadSeasonRegistrations } from "../lib/registrationScope";
import type { BoxscoreRow, PlayByPlayEvent, PlayerSummary, ShotTypeBreakdown } from "../../shared/types";
import { bigRunMarks, gameFlowFor } from "../lib/gameFlowForGame";
import { KeyStatsSection } from "../components/KeyStatsSection";
import { GameImagesButton } from "../components/GameImagesButton";
import { GameMdButton } from "../components/GameMdButton";
import { LeadTrackerChart } from "../components/LeadTrackerChart";
import { SubstitutionBarChart, type SubstitutionRow } from "../components/SubstitutionBarChart";
import { orderPlayersByPlayTime } from "../lib/boxscoreOrder";
import { ShotChartPanel } from "../components/ShotChart";
import { TeamLogo } from "../components/TeamLogo";
import { PlayerPhoto } from "../components/PlayerPhoto";
import { MobileCollapse } from "../components/MobileCollapse";
import { ResponsiveTeamName } from "../components/ResponsiveTeamName";
import { useMediaQuery } from "../lib/useMediaQuery";
import { PeriodRangeToggle } from "../components/PeriodRangeToggle";
import { GameLineupTable } from "../components/GameLineupTable";
import { lineupProfile, lineupProfileMap } from "../lib/lineupProfile";
import { buildSurnameMap } from "../lib/playerSurname";
import { isUnknownPlayerId } from "../lib/unknownPlayer";
import { ResponsivePlayerName } from "../components/ResponsivePlayerName";
import { buildGameLineups, rangeTotals, type GameLineupRow } from "../lib/gameLineups";
import { ConditionLine, ConditionTitle } from "../components/ConditionTitle";
import { RuleChangeFootnote } from "../components/RuleChangeFootnote";
import { classificationLabels, composeLabels, periodLabels, periodTitleHead } from "../lib/conditionLabels";
import { BOXSCORE_TABS, BoxscoreTable, type BoxscoreTabKey } from "../components/BoxscoreTable";
import { buildPeriodBoundaries, buildScoreTimeline, buildTimeoutMarks, totalGameSeconds } from "../lib/leadTracker";
import { buildShotEvents } from "../lib/shotChart";
import { distinctTeamColors } from "../lib/teamColorPairs";
import { MONO_FALLBACK_COLOR } from "../lib/color";
import { buildOfficialPaintSplit, type PaintSplitCounts } from "../../shared/paintSplit";
import { buildPeriodRangeOptions, periodInRange, type PeriodRangeValue } from "../lib/periodRange";
import { gamePeriodScores } from "../lib/gamePeriods";
import {
  computeOnCourtRatings,
  onCourtPeriodCount,
  reconstructOnCourt,
  substitutionModelForSeason,
  type LineupStint,
  type PlayerOnCourtRatings,
} from "../../shared/onCourt";
import { foreignCountInLineup, foreignOnCourtIntervals, type CourtInterval } from "../../shared/foreignOnCourt";
import { computePointsInPaint } from "../../shared/playTypePoints";
import { teamShortName } from "../../shared/teamNames";
import { CompositionPieChart, type PieSegmentInput } from "../components/CompositionPieChart";
import { playTimeToSeconds } from "../lib/boxscoreAggregate";
import { statDescription } from "../lib/statDescriptions";
import {
  buildShotTypeBreakdownByPlayer,
  formatShotTypeAttempted,
  formatShotTypeMade,
  formatShotTypePct,
  shotTypeLabel,
  sortShotTypeKeys,
  sumShotTypeCounts,
} from "../lib/shotTypeBreakdown";
import { SortTh } from "../components/SortTh";
import { cellSortValue, sortRowsBy, useTableSort } from "../lib/useTableSort";

function periodLabel(index: number, total: number): string {
  if (index < 4) return `${index + 1}Q`;
  const otCount = total - 4;
  return otCount > 1 ? `OT${index - 4 + 1}` : "OT";
}

function playerRows(rows: BoxscoreRow[]): BoxscoreRow[] {
  return rows.filter((r) => r.Category === 1 && r.PeriodCategory === 18);
}

function teamTotalRow(rows: BoxscoreRow[]): BoxscoreRow | undefined {
  return rows.find((r) => r.Category === 3 && r.PeriodCategory === 18);
}

/** Q別得点（非累積）から、そのQ終了時点までの累積スコアを求める */
function cumulativeScores(quarterScores: number[]): number[] {
  let sum = 0;
  return quarterScores.map((s) => (sum += s));
}

function byMax<T>(items: T[], keyFn: (item: T) => number): T[] {
  const max = Math.max(...items.map(keyFn));
  return items.filter((item) => keyFn(item) === max);
}

/**
 * タイになった選手群から代表者を1人選ぶ。プレータイムが長い方→EFFが高い方の順で
 * 絞り込み、それでも決まらなければ背番号昇順で確定させる（表示を一意にするための
 * 最終フォールバック。スタッツ・プレータイム・EFFが全員完全一致する状況は現実的には稀）
 */
function pickTieBreakWinner(tied: BoxscoreRow[]): BoxscoreRow {
  if (tied.length === 1) return tied[0]!;
  const byPlayTime = byMax(tied, (r) => playTimeToSeconds(r.PlayTime));
  if (byPlayTime.length === 1) return byPlayTime[0]!;
  const byEff = byMax(byPlayTime, (r) => r.EFF);
  if (byEff.length === 1) return byEff[0]!;
  return [...byEff].sort((a, b) => Number(a.PlayerNo) - Number(b.PlayerNo))[0]!;
}

interface LeaderDisplayRow {
  player: BoxscoreRow;
  value: number;
  /** このグループを代表者+「他◯人」の1行にまとめている場合の残り人数（分割表示時は常に0） */
  otherCount: number;
  /** 値グループの順位（0始まり、1位グループ=0）。行位置ではなくこれで文字サイズ等の強調度を決める */
  groupIndex: number;
}

/** pickTieBreakWinnerと同じ優先順位（プレータイム→EFF→背番号）の比較関数版。タイ内の表示順を揃えるのに使う */
function compareTieBreak(a: BoxscoreRow, b: BoxscoreRow): number {
  const playTimeDiff = playTimeToSeconds(b.PlayTime) - playTimeToSeconds(a.PlayTime);
  if (playTimeDiff !== 0) return playTimeDiff;
  const effDiff = b.EFF - a.EFF;
  if (effDiff !== 0) return effDiff;
  return Number(a.PlayerNo) - Number(b.PlayerNo);
}

const LEADER_TOP3_SLOTS = 3;

/**
 * スタッツ上位（表示枠3行）を、同値タイの扱いを含めて求める。値の大きいグループから順に、
 * 残り枠にグループ全員が収まるならそれぞれ別の行で表示し、収まらない場合のみ
 * pickTieBreakWinnerで代表者を1人選び「他◯人」を付けた1行にまとめる（この行が最後の表示行になる。
 * 例えば残り2枠にタイ5人のグループが来た場合も、代表者1行にまとめて打ち切る＝以降のグループは
 * 表示しない。複数行に分割されたグループ内の順序もcompareTieBreakで揃える）。
 * 各行のgroupIndexは「何番目に大きい値のグループか」を表し、行位置ではなくこれをCSSの
 * 強調度（文字サイズ等）に対応させる
 */
function topRankedLeaderRows(rows: BoxscoreRow[], statKey: "Point" | "RB_TOT" | "AS"): LeaderDisplayRow[] {
  const candidates = rows.filter((r) => r.PlayTime !== "DNP");
  if (candidates.length === 0) return [];
  const distinctValues = Array.from(new Set(candidates.map((r) => r[statKey]))).sort((a, b) => b - a);

  const result: LeaderDisplayRow[] = [];
  let remaining = LEADER_TOP3_SLOTS;
  for (let groupIndex = 0; groupIndex < distinctValues.length && remaining > 0; groupIndex++) {
    const value = distinctValues[groupIndex]!;
    const tied = candidates.filter((r) => r[statKey] === value);
    if (tied.length <= remaining) {
      for (const player of [...tied].sort(compareTieBreak)) {
        result.push({ player, value, otherCount: 0, groupIndex });
      }
      remaining -= tied.length;
    } else {
      const representative = pickTieBreakWinner(tied);
      result.push({ player: representative, value, otherCount: tied.length - 1, groupIndex });
      remaining = 0;
    }
  }
  return result;
}

function safeDiv(a: number, b: number): number {
  return b === 0 ? 0 : a / b;
}

// FG試投構成・得点構成の円グラフで使う配色（TeamDetailPageの得点構成/失点構成セクションと
// 同じ配色パターン。3P=青・IP(ペイント内)=赤・OP(ペイント外)=黄、PTS構成のみFT=緑を追加）
const GAME_COMPOSITION_PIE_COLORS = {
  threeP: "#5b9bd5",
  paint: "#e06666",
  midRange: "#f6c453",
  ft: "#93c47d",
};

/**
 * FG試投割合の円グラフ用データ（1試合分）。3P試投・ペイント内試投・ペイント外(ミッドレンジ)試投の3分割。
 * ペイント内外はプレーバイプレーの公式の区分（インサイドペイント／アウトサイドペイント、shared/paintSplit.ts）で数える
 * （2026-09-26 から。全シーズン。それまではショットチャートの座標から判定し、2022-23 より前は2P/3Pの2分割だった）
 */
function buildGameFgaCompositionSegments(total: BoxscoreRow | undefined, split: PaintSplitCounts | undefined): PieSegmentInput[] {
  if (!total) return [];
  const tpa = total.PT3A;
  return [
    { key: "3p", label: "3P", color: GAME_COMPOSITION_PIE_COLORS.threeP, value: tpa },
    { key: "ip", label: "Paint", color: GAME_COMPOSITION_PIE_COLORS.paint, value: split?.paint2a ?? 0 },
    { key: "op", label: "Mid-range", color: GAME_COMPOSITION_PIE_COLORS.midRange, value: split?.nonPaint2a ?? 0 },
  ];
}

/**
 * 得点割合の円グラフ用データ（1試合分）。3P点・ペイント内(IP)点・ペイント外(OP・ミッドレンジ)点・
 * FT点の4分割。ペイント内得点はPBPタグ集計（shared/playTypePoints.ts）ベースのため
 * ショットチャート座標に依存せず全シーズン算出できる（TeamDetailPageの同名関数と同じ考え方）
 */
function buildGamePtsCompositionSegments(
  total: BoxscoreRow | undefined,
  teamId: string | undefined,
  paintPointsByTeam: Map<string, number>,
): PieSegmentInput[] {
  if (!total) return [];
  const threeP = total.PT3M * 3;
  const ft = total.FTM;
  const twoP = total.PT2M * 2;
  const paint = teamId ? (paintPointsByTeam.get(teamId) ?? 0) : 0;
  const midRange = Math.max(0, twoP - paint);
  return [
    { key: "3p", label: "3P", color: GAME_COMPOSITION_PIE_COLORS.threeP, value: threeP },
    { key: "ip", label: "Paint", color: GAME_COMPOSITION_PIE_COLORS.paint, value: paint },
    { key: "op", label: "Mid-range", color: GAME_COMPOSITION_PIE_COLORS.midRange, value: midRange },
    { key: "ft", label: "FT", color: GAME_COMPOSITION_PIE_COLORS.ft, value: ft },
  ];
}


/**
 * 登録区分別得点割合の円グラフ用データ（1試合分）。日本人/外国籍・帰化・アジアの2分割
 * （src/lib/classificationFilter.ts参照）。既存のボックススコア「内訳集計」（日本人選手合計/
 * 外国籍・帰化・アジア合計）と同じ区分だが、円グラフ用に専用に集計する。classification未定義の
 * 選手の得点はどのセグメントにも計上しない（既存の「参考値」注記と同じ方針。DESIGN.md参照）
 */
function buildGameClassificationPtsSegments(
  rows: BoxscoreRow[],
  classificationById: Map<string, PlayerSummary["classification"]>,
  split: boolean,
): { segments: PieSegmentInput[]; unclassifiedPlayedCount: number } {
  let unclassifiedPlayedCount = 0;
  // 2026-27 以降の試合は、その試合の日の区分で集計し、円グラフは帰化とアジア特別枠を足して1つにする（DESIGN.md 298章）
  const points = { 日本人: 0, 外国籍: 0, 帰化: 0, アジア特別枠: 0 };
  for (const r of rows) {
    const group = splitGroupOf(classificationById.get(r.PlayerID));
    if (group) points[group] += r.Point;
    else if (r.PlayTime !== "DNP") unclassifiedPlayedCount += 1;
  }
  const segments: PieSegmentInput[] = split
    ? [
        { key: "jp", label: "日本人", color: CLASSIFICATION_COLORS.japanese, value: points.日本人 },
        { key: "foreign", label: "外国籍", color: CLASSIFICATION_COLORS.foreign, value: points.外国籍 },
        { key: "naturalizedAsia", label: NATURALIZED_ASIA_LABEL, color: CLASSIFICATION_COLORS.naturalizedAsia, value: points.帰化 + points.アジア特別枠 },
      ]
    : [
        { key: "jp", label: "日本人", color: CLASSIFICATION_COLORS.japanese, value: points.日本人 },
        { key: "international", label: "外国籍・帰化・アジア", color: CLASSIFICATION_COLORS.international, value: points.外国籍 + points.帰化 + points.アジア特別枠 },
      ];
  return { segments, unclassifiedPlayedCount };
}

/** ゲームリーダー拡張セクション（PTS/OR/DR/TR/AST/STL/BLK/TOV/2P%/3P%/FT%）の項目定義 */
interface GameLeaderStatDef {
  key: string;
  label: string;
  value: (r: BoxscoreRow) => number;
  format: (r: BoxscoreRow) => string;
  /** 2P%/3P%/FT%用。試投0の選手をリーダー候補から除外するための試投数 */
  attempts?: (r: BoxscoreRow) => number;
  /**
   * 2P%/3P%/FT%用。%が同値タイの場合、プレータイム/EFFより先にこの値（成功数）が
   * 多い方を優先する（例: 3P%は 3P% → 3P成功数 → プレータイム → EFF の順）
   */
  tieBreakValue?: (r: BoxscoreRow) => number;
  /**
   * 「少ない方が良い」項目（TO）はtrue。詳細比較で両チームのリーダーの値を比べるとき、少ない方を
   * 良い方として強調する（shared/teamRecords.tsのTeamRecordValueDef.lowerIsBetterと同じ考え方）
   */
  lowerIsBetter?: boolean;
}

const GAME_LEADER_STAT_DEFS: GameLeaderStatDef[] = [
  { key: "min", label: "MIN", value: (r) => playTimeToSeconds(r.PlayTime), format: (r) => r.PlayTime },
  { key: "pts", label: "PTS", value: (r) => r.Point, format: (r) => String(r.Point) },
  { key: "oreb", label: "OR", value: (r) => r.RB_OFF, format: (r) => String(r.RB_OFF) },
  { key: "dreb", label: "DR", value: (r) => r.RB_DEF, format: (r) => String(r.RB_DEF) },
  { key: "treb", label: "TR", value: (r) => r.RB_OFF + r.RB_DEF, format: (r) => String(r.RB_OFF + r.RB_DEF) },
  { key: "ast", label: "AST", value: (r) => r.AS, format: (r) => String(r.AS) },
  { key: "stl", label: "STL", value: (r) => r.ST, format: (r) => String(r.ST) },
  { key: "blk", label: "BLK", value: (r) => r.BS, format: (r) => String(r.BS) },
  { key: "to", label: "TOV", value: (r) => r.TO, format: (r) => String(r.TO), lowerIsBetter: true },
  {
    key: "fg2pct",
    label: "2P%",
    value: (r) => safeDiv(r.PT2M, r.PT2A),
    format: (r) => formatPct(safeDiv(r.PT2M, r.PT2A)),
    attempts: (r) => r.PT2A,
    tieBreakValue: (r) => r.PT2M,
  },
  {
    key: "fg3pct",
    label: "3P%",
    value: (r) => safeDiv(r.PT3M, r.PT3A),
    format: (r) => formatPct(safeDiv(r.PT3M, r.PT3A)),
    attempts: (r) => r.PT3A,
    tieBreakValue: (r) => r.PT3M,
  },
  {
    key: "ftpct",
    label: "FT%",
    value: (r) => safeDiv(r.FTM, r.FTA),
    format: (r) => formatPct(safeDiv(r.FTM, r.FTA)),
    attempts: (r) => r.FTA,
    tieBreakValue: (r) => r.FTM,
  },
];

interface GameLeaderResult {
  player: BoxscoreRow;
  /** 同スタッツ値でタイだった、表示選手以外の人数（"他◯人"表記用） */
  otherCount: number;
}

/**
 * 該当スタッツの最大値を出した選手を1人選ぶ。%系スタッツ（2P%/3P%/FT%）は同値タイの場合、
 * pickTieBreakWinner（プレータイム→EFF→背番号）より先にtieBreakValue（成功数）で絞り込む。
 * 元のスタッツ値でタイだった人数はotherCountとして保持し、"他◯人"表記に使う
 */
function gameLeaderPlayer(rows: BoxscoreRow[], def: GameLeaderStatDef): GameLeaderResult | undefined {
  const candidates = rows.filter((r) => r.PlayTime !== "DNP" && (def.attempts ? def.attempts(r) > 0 : true));
  if (candidates.length === 0) return undefined;
  const byStat = byMax(candidates, def.value);
  const narrowed = def.tieBreakValue ? byMax(byStat, def.tieBreakValue) : byStat;
  return { player: pickTieBreakWinner(narrowed), otherCount: byStat.length - 1 };
}

// 試合ごとのスクロール位置（タブを開いている間だけ）
const gameScrollCache = new Map<string, number>();

export function GameDetailPage({ season }: { season: string }) {
  const league = useLeague();
  const { scheduleKey } = useParams<{ scheduleKey: string }>();
  // 入替戦（成績には入らない試合。日程と試合詳細だけに出す。src/lib/replacementGames.ts）
  const replacement = scheduleKey ? replacementGameOf(season, scheduleKey) : undefined;
  const { data: game, loading, error } = useJsonData(
    () => (scheduleKey ? fetchGame(season, scheduleKey, league) : Promise.reject(new Error("試合が指定されていません"))),
    [season, scheduleKey, league],
  );
  // 公式の日程で中止になった試合（schedule.json の cancelledGames）。試合の生データに空の枠があっても、中止とだけ出す（DESIGN.md 411章）
  const { data: scheduleFile, loading: scheduleLoading } = useJsonData(
    () => fetchSchedule(season, league).catch(() => null),
    [season, league],
  );
  const cancelledEntry = scheduleKey ? scheduleFile?.cancelledGames?.find((g) => g.scheduleKey === scheduleKey) : undefined;
  // 不戦勝／不戦敗の試合（schedule.json の resultOnlyGames の forfeit。試合の記録は無く、勝敗と得点だけがある。DESIGN.md 228・431章）
  const forfeitEntry = scheduleKey
    ? scheduleFile?.resultOnlyGames?.find((g) => g.scheduleKey === scheduleKey && g.reason === "forfeit")
    : undefined;
  const { coverage, loading: coverageLoading } = useSeasonCoverage(season);
  // スポーツナビの記録は B.PREMIER だけ取っている（B.ONE には無い。DESIGN.md 297章）
  const { supported: yahooPremierSupported } = useYahooPbpCoverage(season);
  const yahooSeasonSupported = league === "premier" && yahooPremierSupported;
  const { data: yahooPbp, loading: yahooLoading } = useJsonData(
    () => (yahooSeasonSupported && scheduleKey ? fetchYahooGamePbp(season, scheduleKey, league) : Promise.resolve(null)),
    [season, scheduleKey, yahooSeasonSupported, league],
  );
  // シーズン単位で対応範囲でも、この試合自体が未取得（Yahoo側500エラー等でスキップ）のことが
  // あるため、実際にデータが取れているかで最終判定する（DESIGN.md参照）
  const yahooPbpAvailable = yahooPbp !== null;
  // players-master.json由来の国籍・登録区分（players.jsonに突合済み）をボックススコア集計に流用する。
  // 2016-17〜2025-26シーズンの退団済み選手はscrape-season-rosters.tsのバックフィルで概ね
  // カバー済みだが、それ以外（バックフィル対象外の選手・legacy期間の一覧漏れ等）は
  // classification未定義のままになりうる
  const { data: players, loading: playersLoading } = useJsonData(() => fetchPlayers(season, league), [season, league]);
  // 試合の日の登録区分（登録区分の記録 registrations.json。シーズン途中の変更・見做し日本人を含む。388章から全シーズン。DESIGN.md 298章）
  const classificationSplit = splitClassificationSeason(season);
  const { data: registrations, loading: registrationsLoading } = useJsonData(
    () => (classificationSplit ? loadSeasonRegistrations(season, league).catch(() => null) : Promise.resolve(null)),
    [season, league, classificationSplit],
  );
  // シーズン非依存の静的データなので空配列depsで一度だけ取得する。無くても表示は成立する
  // （ロゴ・写真と同じくグレースフルデグラデーション。デフォルト色にフォールバックする）ため
  // ローディング/エラーで画面全体をブロックしない
  const { data: currentTeamColors } = useJsonData(() => fetchTeamColors(), []);
  // そのシーズンのチームカラー（シーズンで変わる色を重ねる。teamSeasonColors.ts）
  const teamColors = teamColorsForSeason(currentTeamColors, season);
  const { data: seasonRules } = useJsonData(() => fetchSeasonRules().catch(() => null), []);
  // 戻ったときに復元するための保存キー（チーム詳細・個人詳細と同じ仕組み）
  const pk = (field: string) => `game:${scheduleKey}:${field}`;
  const [shotPeriodRange, setShotPeriodRange] = usePageState<PeriodRangeValue>(pk("shotPeriodRange"), "all");
  const [showExtendedLeaders, setShowExtendedLeaders] = usePageState<boolean>(pk("showExtendedLeaders"), true);
  const [leaderDisplayMode, setLeaderDisplayMode] = usePageState<"all" | "japanese">(pk("leaderDisplayMode"), "all");
  // ボックススコアのカテゴリタブに「シューティング」を5つ目の選択肢として統合したもの
  // （DESIGN.md参照）。トラディショナル/アドバンスド/Misc/スコアリングはBoxscoreTable本体へ
  // 制御を委譲し、シューティング選択時はBoxscoreTableの代わりに既存のシュートタイプ内訳
  // テーブル（横スライド形式のUIはそのまま）を表示する
  const [boxscoreTab, setBoxscoreTab] = usePageState<BoxscoreTabKey | "shooting">(pk("boxscoreTab"), "traditional");
  // Q別/前後半トグルの選択（BoxscoreTable内蔵のトグルをここから制御し、見出しの条件行に反映する）
  const [boxscorePeriodRange, setBoxscorePeriodRange] = usePageState<PeriodRangeValue>(pk("boxscorePeriodRange"), "all");
  // ラインナップ別成績のQ別/前後半（ボックススコアのトグルとは独立）
  const [lineupPeriodRange, setLineupPeriodRange] = usePageState<PeriodRangeValue>(pk("lineupPeriodRange"), "all");

  // ブラウザの「戻る」で戻ったとき、スクロールの位置も元に戻す（他のページの戻り方に合わせる）
  const navType = useNavigationType();
  useEffect(() => {
    const key = pk("scrollY");
    const onScroll = () => gameScrollCache.set(key, window.scrollY);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scheduleKey]);
  const hasGame = Boolean(game);
  useEffect(() => {
    if (!hasGame || navType !== "POP") return;
    const y = gameScrollCache.get(pk("scrollY"));
    if (y) window.requestAnimationFrame(() => window.scrollTo({ top: y }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasGame, scheduleKey]);

  if (scheduleLoading) return <p className="loading">読み込み中...</p>;
  if (cancelledEntry) {
    return (
      <div className="game-cancelled">
        <h2>
          {cancelledEntry.homeTeamName} vs {cancelledEntry.awayTeamName}
        </h2>
        <p>
          <span className="cancelled-badge">中止</span> {cancelledEntry.date.replaceAll("-", "/")}
        </p>
        <p>この試合は中止になりました。</p>
      </div>
    );
  }
  if (forfeitEntry) {
    const homeWon = forfeitEntry.homeScore > forfeitEntry.awayScore;
    const winner = homeWon ? { name: forfeitEntry.homeTeamName, score: forfeitEntry.homeScore } : { name: forfeitEntry.awayTeamName, score: forfeitEntry.awayScore };
    const loser = homeWon ? { name: forfeitEntry.awayTeamName, score: forfeitEntry.awayScore } : { name: forfeitEntry.homeTeamName, score: forfeitEntry.homeScore };
    return (
      <div className="game-cancelled">
        <h2>
          {forfeitEntry.homeTeamName} vs {forfeitEntry.awayTeamName}
        </h2>
        <p>
          <span className="cancelled-badge">不戦勝</span> {forfeitEntry.date.replaceAll("-", "/")}
        </p>
        <p>
          {winner.name}：不戦勝 {winner.score}-{loser.score}　／　{loser.name}：不戦敗 {loser.score}-{winner.score}
        </p>
        <p>この試合は行われず、勝敗と得点だけが記録されています。選手・チームのスタッツはありません。</p>
      </div>
    );
  }
  if (loading || coverageLoading || playersLoading || registrationsLoading) return <p className="loading">読み込み中...</p>;
  if (error) return <p className="error-message">{error}</p>;
  if (!game) return <p className="error-message">試合が見つかりませんでした</p>;

  const pbpSupported = isPbpSupported(coverage);
  const shotChartSupported = isShotChartSupported(coverage);
  // 選手の区分（集計と同じ shared/registration.ts の決め方。2026-27 以降は記録にある選手は試合の日の区分、記録に無い選手と 2025-26 以前は players.json の区分）
  const classifyAt = makeClassifier(season, registrations, new Map((players ?? []).map((p) => [p.playerId, p] as const)));
  const classificationById = new Map<string, PlayerSummary["classification"]>(
    [...game.raw.HomeBoxscores, ...game.raw.AwayBoxscores].map((r) => [r.PlayerID, classifyAt(r.PlayerID, game.date)] as const),
  );
  // シューティングタブの内訳集計の区分（ボックススコアの内訳集計と同じ分け方。登録区分は試合の日の区分）
  const shootingClassGroups: ShootingClassGroup[] = [
    { label: "日本人選手合計", includes: (id: string) => classificationGroup(classificationById.get(id)) === "日本人" },
    { label: "外国籍・帰化・アジア合計", includes: (id: string) => classificationGroup(classificationById.get(id)) === "外国籍・帰化・アジア" },
  ];
  const shootingUnclassifiedCount = [...game.raw.HomeBoxscores, ...game.raw.AwayBoxscores].filter(
    (r) => r.PlayTime !== "DNP" && classificationById.get(r.PlayerID) === undefined,
  ).length;
  const shootingClassificationNote =
    (classificationSplit ? "※試合の日の登録区分（日本人は見做し日本人を含む）" : "※現在の登録情報に基づく参考値") +
    (shootingUnclassifiedCount > 0 ? `／${shootingUnclassifiedCount}名分のデータ欠落あり` : "");
  // 両チームの色が近いときは、アウェイをサブカラーにする（src/lib/teamColorPairs.ts。DESIGN.md 156章）
  const [homeColor, awayColor] = distinctTeamColors([teamColors?.[game.homeTeam.id] ?? {}, teamColors?.[game.awayTeam.id] ?? {}]);

  const homePlayers = playerRows(game.raw.HomeBoxscores);
  const awayPlayers = playerRows(game.raw.AwayBoxscores);
  // 出場交代・ボックススコアの並び（スタメン上固定・出場時間の長い順・出場なしは末尾）。他の表は元の並びのまま
  const homePlayersByPlayTime = orderPlayersByPlayTime(homePlayers);
  const awayPlayersByPlayTime = orderPlayersByPlayTime(awayPlayers);
  const homeTotal = teamTotalRow(game.raw.HomeBoxscores);
  const awayTotal = teamTotalRow(game.raw.AwayBoxscores);
  const gameSummary = game.raw.Summaries.find((s) => s.PeriodCategory === 18);

  const allShots = shotChartSupported ? buildShotEvents(game.raw.PlayByPlays) : [];
  const homeShots = allShots.filter((s) => s.teamId === game.homeTeam.id);
  const awayShots = allShots.filter((s) => s.teamId === game.awayTeam.id);

  // シュートタイプ内訳（Yahoo!スポーツplay-by-play由来。DESIGN.md参照）
  const shotTypeBreakdownByPlayer = yahooPbp ? buildShotTypeBreakdownByPlayer(yahooPbp.shots) : new Map<string, ShotTypeBreakdown>();
  const shotTypeKeys = yahooPbp
    ? sortShotTypeKeys([...new Set(yahooPbp.shots.map((s) => s.shotType).filter((t) => t.length > 0))])
    : [];

  // ピリオド別の得点（公式のクォーター別スコアに延長が入っていない古い試合は補う）。延長を含むピリオド数
  const quarterScores = gamePeriodScores(game);
  const periods = quarterScores.home.length;

  const shotPeriodOptions = buildPeriodRangeOptions(periods);
  const selectedShotPeriodOption = shotPeriodOptions.find((o) => o.value === shotPeriodRange);
  const shotPeriodHomeShots = homeShots.filter((s) => periodInRange(selectedShotPeriodOption, s.period));
  const shotPeriodAwayShots = awayShots.filter((s) => periodInRange(selectedShotPeriodOption, s.period));

  // ボックススコア見出しの「選択中の条件」（Batch 5、DESIGN.md 99章）。1試合のページのため、
  // 選択軸はカテゴリとQ別/前後半のみ。シューティングタブはYahoo PBPのシュート単位の集計で、
  // Q別/前後半の選択（BoxscoreTable側のトグル）には連動しないため、その旨を明示する
  const boxscoreCategoryLabel =
    boxscoreTab === "shooting" ? CATEGORY_LABELS.shooting : (BOXSCORE_TABS.find((t) => t.key === boxscoreTab)?.label ?? boxscoreTab);
  const boxscoreConditions = composeLabels(
    boxscoreTab === "shooting"
      ? "試合全体（Q別/前後半は対象外）"
      : periodLabels(buildPeriodRangeOptions(periods).find((o) => o.value === boxscorePeriodRange)),
  );

  const scoreTimeline = buildScoreTimeline(
    game.raw.PlayByPlays,
    { home: game.homeScore, away: game.awayScore },
    periods,
  );
  const timeoutMarks = buildTimeoutMarks(game.raw.PlayByPlays);
  const runMarks = bigRunMarks(game);
  const periodBoundaries = buildPeriodBoundaries(periods);

  let homeStarters: SubstitutionRow[] = [];
  let homeBench: SubstitutionRow[] = [];
  let awayStarters: SubstitutionRow[] = [];
  let awayBench: SubstitutionRow[] = [];
  // 個人OFFRTG/DEFRTG/NETRTG/PACE（在コート中のチームレーティング）。検証手段が無く精度を
  // 保証できないため、coverage==="full"（ショットチャートと同じ2022-23シーズン以降）のみ算出する
  // （DESIGN.md 17章参照）
  let onCourtRatings: Record<string, PlayerOnCourtRatings> = {};
  // オンザコート4（日本人以外の選手が4人同時に在コート）の時間帯。在コート復元のラインナップ
  // スティントを、On-Court Foreignチャート等と同じ判定（shared/foreignOnCourt.ts）で区間にする
  let homeForeignFourIntervals: CourtInterval[] = [];
  let awayForeignFourIntervals: CourtInterval[] = [];
  let lineupStints: LineupStint[] = [];

  if (pbpSupported) {
    const onCourt = reconstructOnCourt(
      game.raw.PlayByPlays,
      game.raw.HomeBoxscores,
      game.raw.AwayBoxscores,
      game.homeTeam.id,
      game.awayTeam.id,
      onCourtPeriodCount(game.season, periods, game.raw.PlayByPlays),
      substitutionModelForSeason(game.season),
    );
    if (shotChartSupported) {
      onCourtRatings = computeOnCourtRatings(onCourt.intervals);
    }
    lineupStints = onCourt.lineupStints;
    const classify = (playerId: string) => classificationById.get(playerId);
    homeForeignFourIntervals = foreignOnCourtIntervals(onCourt.lineupStints, game.homeTeam.id, classify, 4);
    awayForeignFourIntervals = foreignOnCourtIntervals(onCourt.lineupStints, game.awayTeam.id, classify, 4);
    const intervalsByPlayer = new Map<string, SubstitutionRow["intervals"]>();
    for (const iv of onCourt.intervals) {
      const list = intervalsByPlayer.get(iv.playerId) ?? [];
      list.push({ startSec: iv.startSec, endSec: iv.endSec, ownPts: iv.ownPts, oppPts: iv.oppPts });
      intervalsByPlayer.set(iv.playerId, list);
    }
    // 選手名は名字のみ（ラインナップ別成績のスマホ表示と同じ判定。同じチーム内で名字が重複する選手はフルネーム）
    const substitutionSurnames = buildSurnameMap(
      [homePlayers, awayPlayers].map((rows) => rows.map((r) => ({ id: r.PlayerID, name: r.PlayerNameJ }))),
    );
    const toSubstitutionRows = (rows: BoxscoreRow[]): SubstitutionRow[] =>
      rows.map((r) => ({
        playerId: r.PlayerID,
        name: substitutionSurnames.get(r.PlayerID) ?? r.PlayerNameJ,
        fullName: r.PlayerNameJ,
        playTime: r.PlayTime,
        intervals: (intervalsByPlayer.get(r.PlayerID) ?? []).sort((a, b) => a.startSec - b.startSec),
      }));
    homeStarters = toSubstitutionRows(homePlayersByPlayTime.filter((r) => r.StartingFlg === 1));
    homeBench = toSubstitutionRows(homePlayersByPlayTime.filter((r) => r.StartingFlg !== 1));
    awayStarters = toSubstitutionRows(awayPlayersByPlayTime.filter((r) => r.StartingFlg === 1));
    awayBench = toSubstitutionRows(awayPlayersByPlayTime.filter((r) => r.StartingFlg !== 1));
  }

  // ラインナップ別成績（1試合単位。チーム詳細の「よく使われるラインナップ」と同じくlineupStintsを5人組ごとに積算）
  const lineupPeriodOptions = buildPeriodRangeOptions(periods);
  const selectedLineupPeriodOption = lineupPeriodOptions.find((o) => o.value === lineupPeriodRange);
  const homeLineups = buildGameLineups(lineupStints, game.homeTeam.id, selectedLineupPeriodOption, periodBoundaries);
  const awayLineups = buildGameLineups(lineupStints, game.awayTeam.id, selectedLineupPeriodOption, periodBoundaries);
  const lineupPlayerNames = new Map([...homePlayers, ...awayPlayers].map((r) => [r.PlayerID, r.PlayerNameJ] as const));
  const lineupPlayerOrder = new Map([...homePlayers, ...awayPlayers].map((r, i) => [r.PlayerID, i] as const));
  // 5人組のオンザコート（外国籍・帰化・アジア特別枠の人数。出場交代の枠と同じ判定。shared/foreignOnCourt.ts）
  const lineupForeignCount = (row: GameLineupRow) => foreignCountInLineup(row.playerIds, (id) => classificationById.get(id));
  // 同時に出られる人数の上限はリーグごと（B.ONE 2026-27 は3人。DESIGN.md 295・297章）
  const maxForeignOnCourt = seasonRules ? seasonRuleFor(seasonRules, game.season, league)?.maxForeignOnCourt : undefined;
  const homeLineupTotals = rangeTotals(selectedLineupPeriodOption, periodBoundaries, quarterScores.home, quarterScores.away);
  const awayLineupTotals = rangeTotals(selectedLineupPeriodOption, periodBoundaries, quarterScores.away, quarterScores.home);
  const lineupProfiles = lineupProfileMap(players ?? [], game.season);
  const lineupProfileOf = (ids: readonly string[]) => lineupProfile(ids, lineupProfiles);
  const lineupPlayerSurnames = buildSurnameMap(
    [homePlayers, awayPlayers].map((rows) => rows.map((r) => ({ id: r.PlayerID, name: r.PlayerNameJ }))),
  );

  const homeCum = cumulativeScores(quarterScores.home);
  const awayCum = cumulativeScores(quarterScores.away);

  return (
    <div className="game-detail-page" data-design="v2">
      <div className="game-detail-top-actions">
        <Link to="/teams" className="back-link">
          ← チーム一覧に戻る
        </Link>
        <div className="game-detail-top-buttons">
          <SaveMenu />
          <GameMdButton
            ready={!yahooLoading}
            input={{
              game,
              league,
              leagueLabel: leagueName(league, game.season),
              classificationById,
              homeColor,
              awayColor,
              pbpSupported,
              shotChartSupported,
              maxForeignOnCourt,
              yahooPbp,
              exportedAt: new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10),
            }}
          />
          <GameImagesButton
            input={{
              game,
              leagueLabel: leagueName(league, game.season),
              classificationById,
              homeColor,
              awayColor,
              pbpSupported,
              shotChartSupported,
              maxForeignOnCourt,
            }}
          />
        </div>
      </div>

      <div className="scoreboard">
        <div className="scoreboard-team" style={homeColor ? { borderTopColor: homeColor } : undefined}>
          <TeamLogo teamId={game.homeTeam.id} size={44} className="scoreboard-logo" />
          {replacement ? (
            <ResponsiveTeamName teamId={game.homeTeam.id} name={game.homeTeam.name} />
          ) : (
            <Link to={`/teams/${game.homeTeam.id}`}>
              <ResponsiveTeamName teamId={game.homeTeam.id} name={game.homeTeam.name} />
            </Link>
          )}
          <div className="scoreboard-score">{game.homeScore}</div>
        </div>
        <div className="scoreboard-vs">
          <a
            href={`https://www.bleague.jp/game_detail/?ScheduleKey=${game.scheduleKey}&tab=2`}
            target="_blank"
            rel="noreferrer"
            className="scoreboard-date"
            title="公式サイトのボックススコアを見る（bleague.jp）"
          >
            {game.date}
          </a>
          <div>{game.gameEndedFlg ? "FINAL" : "試合中"}</div>
          {game.raw.Game.Attendance != null && (
            <div className="scoreboard-attendance">来場者数 {game.raw.Game.Attendance.toLocaleString()}人</div>
          )}
          {game.raw.Game.StadiumNameJ && (
            <div className="scoreboard-venue">{game.raw.Game.StadiumNameJ}</div>
          )}
        </div>
        <div className="scoreboard-team" style={awayColor ? { borderTopColor: awayColor } : undefined}>
          <TeamLogo teamId={game.awayTeam.id} size={44} className="scoreboard-logo" />
          {replacement ? (
            <ResponsiveTeamName teamId={game.awayTeam.id} name={game.awayTeam.name} />
          ) : (
            <Link to={`/teams/${game.awayTeam.id}`}>
              <ResponsiveTeamName teamId={game.awayTeam.id} name={game.awayTeam.name} />
            </Link>
          )}
          <div className="scoreboard-score">{game.awayScore}</div>
        </div>
      </div>

      {replacement && (
        <p className="result-only-note">
          {replacement.kind}の試合です。レギュラーシーズン・プレーオフの成績、順位、ランキング、記録には入りません。
        </p>
      )}

      {typeof (game.meta as { source?: unknown } | undefined)?.source === "string" &&
        String((game.meta as { source?: string }).source).startsWith("manual:") && (
          <p className="result-only-note">
            この試合は公式サイトにボックススコアが無いため、他の公開記録の試合合計（クォーター別得点と選手の基本スタッツ）から作っています。
            Q別・前半／後半の選手スタッツ、出場交代、プレー記録、ペイント内などPBPから数える項目、チームリバウンド、+/- は含まれません。
          </p>
        )}

      <div className="quarter-tables-grid">
        <section className="gd-card">
          <h2>Q別得点</h2>
          <div className="table-scroll">
            <table className="quarter-table">
              <thead>
                <tr>
                  <th className="align-left">チーム</th>
                  {Array.from({ length: periods }, (_, i) => (
                    <th key={i}>{periodLabel(i, periods)}</th>
                  ))}
                  <th>合計</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="align-left">
                    <Link to={`/teams/${game.homeTeam.id}`}>
                      <ResponsiveTeamName teamId={game.homeTeam.id} name={game.homeTeam.name} />
                    </Link>
                  </td>
                  {quarterScores.home.map((s, i) => (
                    <td key={i}>{s}</td>
                  ))}
                  <td>
                    <strong>{game.homeScore}</strong>
                  </td>
                </tr>
                <tr>
                  <td className="align-left">
                    <Link to={`/teams/${game.awayTeam.id}`}>
                      <ResponsiveTeamName teamId={game.awayTeam.id} name={game.awayTeam.name} />
                    </Link>
                  </td>
                  {quarterScores.away.map((s, i) => (
                    <td key={i}>{s}</td>
                  ))}
                  <td>
                    <strong>{game.awayScore}</strong>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="gd-card">
          <h2>累積スコア</h2>
          <div className="table-scroll">
            <table className="quarter-table">
              <thead>
                <tr>
                  <th className="align-left">チーム</th>
                  {Array.from({ length: periods }, (_, i) => (
                    <th key={i}>{periodLabel(i, periods)}終了</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="align-left">
                    <Link to={`/teams/${game.homeTeam.id}`}>
                      <ResponsiveTeamName teamId={game.homeTeam.id} name={game.homeTeam.name} />
                    </Link>
                  </td>
                  {homeCum.map((s, i) => (
                    <td key={i}>{s}</td>
                  ))}
                </tr>
                <tr>
                  <td className="align-left">
                    <Link to={`/teams/${game.awayTeam.id}`}>
                      <ResponsiveTeamName teamId={game.awayTeam.id} name={game.awayTeam.name} />
                    </Link>
                  </td>
                  {awayCum.map((s, i) => (
                    <td key={i}>{s}</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="gd-card">
        <h2>出場交代・Lead Tracker</h2>
        {pbpSupported ? (
          <SubstitutionBarChart
            homeTeamName={game.homeTeam.name}
            awayTeamName={game.awayTeam.name}
            homeShortName={teamShortName(game.homeTeam.id, game.homeTeam.name)}
            awayShortName={teamShortName(game.awayTeam.id, game.awayTeam.name)}
            homeStarters={homeStarters}
            homeBench={homeBench}
            awayStarters={awayStarters}
            awayBench={awayBench}
            periodBoundaries={periodBoundaries}
            totalSeconds={totalGameSeconds(periods)}
            homeColor={homeColor}
            awayColor={awayColor}
            timeouts={timeoutMarks}
            homeForeignFourIntervals={homeForeignFourIntervals}
            awayForeignFourIntervals={awayForeignFourIntervals}
            leadTracker={
              <LeadTrackerChart
                embedded
                height={220}
                points={scoreTimeline}
                timeouts={timeoutMarks}
                periodBoundaries={periodBoundaries}
                totalSeconds={totalGameSeconds(periods)}
                homeTeamName={game.homeTeam.name}
                awayTeamName={game.awayTeam.name}
                homeShortName={teamShortName(game.homeTeam.id, game.homeTeam.name)}
                awayShortName={teamShortName(game.awayTeam.id, game.awayTeam.name)}
                homeColor={homeColor}
                awayColor={awayColor}
                runs={runMarks}
              />
            }
          />
        ) : (
          <p className="empty-message">このシーズンのデータには対応していません</p>
        )}
      </section>

      <ConditionTitle section title={`ボックススコア：${boxscoreCategoryLabel}`} periodHead={boxscoreTab === "shooting" ? undefined : periodTitleHead(buildPeriodRangeOptions(periods).find((o) => o.value === boxscorePeriodRange))} conditions={boxscoreConditions} />
      <div className="mode-toggle boxscore-category-tabs">
        {BOXSCORE_TABS.map((tab) => (
          <button key={tab.key} className={tab.key === boxscoreTab ? "active" : ""} onClick={() => setBoxscoreTab(tab.key)}>
            {tab.label}
          </button>
        ))}
        <button className={boxscoreTab === "shooting" ? "active" : ""} onClick={() => setBoxscoreTab("shooting")}>
          {CATEGORY_LABELS.shooting}
        </button>
      </div>
      {boxscoreTab === "shooting" ? (
        !yahooPbpAvailable ? (
          <p className="empty-message">このシーズンのデータには対応していません</p>
        ) : (
          <>
            <ShootingBreakdownTable
              teamName={game.homeTeam.name}
              players={homePlayersByPlayTime}
              breakdownByPlayer={shotTypeBreakdownByPlayer}
              shotTypeKeys={shotTypeKeys}
              accentColor={homeColor}
              season={season}
              classGroups={shootingClassGroups}
              classificationNote={shootingClassificationNote}
            />
            <ShootingBreakdownTable
              teamName={game.awayTeam.name}
              players={awayPlayersByPlayTime}
              breakdownByPlayer={shotTypeBreakdownByPlayer}
              shotTypeKeys={shotTypeKeys}
              accentColor={awayColor}
              season={season}
              classGroups={shootingClassGroups}
              classificationNote={shootingClassificationNote}
            />
            <GlossaryNote anchor={GLOSSARY_ANCHORS.shotTypes} label="シュートタイプ" />
          </>
        )
      ) : (
        <BoxscoreTable
          homeTeamName={game.homeTeam.name}
          awayTeamName={game.awayTeam.name}
          homeRows={game.raw.HomeBoxscores}
          awayRows={game.raw.AwayBoxscores}
          summaries={game.raw.Summaries}
          playByPlays={game.raw.PlayByPlays}
          yahooTurnovers={yahooPbp?.turnovers ?? []}
          yahooPbpSupported={yahooPbpAvailable}
          periods={periods}
          classificationById={classificationById}
          shotChartSupported={shotChartSupported}
          onCourtRatings={onCourtRatings}
          homeColor={homeColor}
          awayColor={awayColor}
          season={game.season}
          activeTab={boxscoreTab}
          onTabChange={setBoxscoreTab}
          hideTabBar
          periodRange={boxscorePeriodRange}
          onPeriodRangeChange={setBoxscorePeriodRange}
          lineupStints={lineupStints}
          reconstructedPlusMinus={reconstructedPeriodPlusMinus(game)}
          manualBoxscore={String((game.meta as { source?: string }).source).startsWith("manual:")}
        />
      )}
      {boxscoreTab === "misc" && <RuleChangeFootnote seasons={[game.season]} />}

      <ConditionTitle section title="ラインナップ別成績" periodHead={periodTitleHead(selectedLineupPeriodOption)} conditions={composeLabels(periodLabels(selectedLineupPeriodOption))} />
      {pbpSupported ? (
        <>
          <PeriodRangeToggle options={lineupPeriodOptions} value={lineupPeriodRange} onChange={setLineupPeriodRange} />
          <div className="game-lineups">
            <GameLineupTable
              teamName={game.homeTeam.name}
              rows={homeLineups}
              playerOrder={lineupPlayerOrder}
              playerNames={lineupPlayerNames}
              playerSurnames={lineupPlayerSurnames}
              color={homeColor}
              foreignCountOf={lineupForeignCount}
              maxForeignOnCourt={maxForeignOnCourt}
              profileOf={lineupProfileOf}
              totals={homeLineupTotals}
            />
            <GameLineupTable
              teamName={game.awayTeam.name}
              rows={awayLineups}
              playerOrder={lineupPlayerOrder}
              playerNames={lineupPlayerNames}
              playerSurnames={lineupPlayerSurnames}
              color={awayColor}
              foreignCountOf={lineupForeignCount}
              maxForeignOnCourt={maxForeignOnCourt}
              profileOf={lineupProfileOf}
              totals={awayLineupTotals}
            />
          </div>
          <GlossaryNote anchor={GLOSSARY_ANCHORS.gameLineups} label="ラインナップ別成績" />
        </>
      ) : (
        <p className="empty-message">このシーズンのデータには対応していません</p>
      )}

      <ConditionTitle section title="ゲームリーダー" conditions={composeLabels("試合全体", "全選手")} />
      <div className="game-leaders">
        <GameLeadersTeam teamName={game.homeTeam.name} rows={homePlayers} accentColor={homeColor} season={season} />
        <GameLeadersTeam teamName={game.awayTeam.name} rows={awayPlayers} accentColor={awayColor} season={season} />
      </div>
      <div className="leader-matchup-toggle">
        <button onClick={() => setShowExtendedLeaders((v) => !v)}>
          {showExtendedLeaders ? "隠す" : "詳細"}
        </button>
        <button onClick={() => setLeaderDisplayMode((v) => (v === "all" ? "japanese" : "all"))}>
          {leaderDisplayMode === "all" ? "全選手" : "日本人"}
        </button>
      </div>
      {showExtendedLeaders && (
        <ConditionLine
          conditions={composeLabels("詳細比較", "試合全体", classificationLabels(leaderDisplayMode === "japanese" ? "日本人" : "all"))}
        />
      )}
      {showExtendedLeaders && (
        <GameLeadersMatchup
          homeTeamName={game.homeTeam.name}
          awayTeamName={game.awayTeam.name}
          homeTeamId={game.homeTeam.id}
          awayTeamId={game.awayTeam.id}
          homeRows={
            leaderDisplayMode === "japanese"
              ? homePlayers.filter((r) => classificationById.get(r.PlayerID) === "日本人")
              : homePlayers
          }
          awayRows={
            leaderDisplayMode === "japanese"
              ? awayPlayers.filter((r) => classificationById.get(r.PlayerID) === "日本人")
              : awayPlayers
          }
          homeColor={homeColor}
          awayColor={awayColor}
          season={season}
        />
      )}

      {homeTotal && awayTotal && (
        <KeyStatsSection
          homeTotal={homeTotal}
          awayTotal={awayTotal}
          homeRows={game.raw.HomeBoxscores}
          awayRows={game.raw.AwayBoxscores}
          hasOvertime={periods > 4}
          homePlayers={homePlayers}
          awayPlayers={awayPlayers}
          gameSummary={gameSummary}
          homeColor={homeColor}
          awayColor={awayColor}
          flow={gameFlowFor(game)}
        />
      )}

      {homeTotal && awayTotal && (
        <GameCompositionSection
          homeTeamName={game.homeTeam.name}
          awayTeamName={game.awayTeam.name}
          homeTotal={homeTotal}
          awayTotal={awayTotal}
          homeTeamId={game.homeTeam.id}
          awayTeamId={game.awayTeam.id}
          homePlayers={homePlayers}
          awayPlayers={awayPlayers}
          playByPlays={game.raw.PlayByPlays}
          classificationById={classificationById}
          classificationSplit={classificationSplit}
          homeColor={homeColor}
          awayColor={awayColor}
        />
      )}

      <ConditionTitle section title="ショットチャート" periodHead={periodTitleHead(selectedShotPeriodOption)} conditions={composeLabels(periodLabels(selectedShotPeriodOption))} />
      {shotChartSupported ? (
        <>
          <MobileCollapse label="ショットチャート">
            <PeriodRangeToggle options={shotPeriodOptions} value={shotPeriodRange} onChange={setShotPeriodRange} />
            <div className="shot-chart-grid">
              <ShotChartPanel
                teamName={game.homeTeam.name}
                shortName={teamShortName(game.homeTeam.id, game.homeTeam.name)}
                players={homePlayers}
                shots={shotPeriodHomeShots}
                color={homeColor ?? "var(--accent)"}
                accentColor={homeColor}
                popupPeriods={periodBoundaries}
              />
              <ShotChartPanel
                teamName={game.awayTeam.name}
                shortName={teamShortName(game.awayTeam.id, game.awayTeam.name)}
                players={awayPlayers}
                shots={shotPeriodAwayShots}
                color={awayColor ?? "var(--muted)"}
                accentColor={awayColor}
                popupPeriods={periodBoundaries}
              />
            </div>
          </MobileCollapse>
        </>
      ) : (
        <p className="empty-message">このシーズンのデータには対応していません</p>
      )}
    </div>
  );
}

/**
 * FG試投構成・得点構成の円グラフセクション（1試合分。DESIGN.md Batch 4参照）。
 * TeamDetailPageの得点構成/失点構成セクション（シーズン集計）と同じCompositionPieChart
 * をそのまま再利用し、1試合分の生データに対応させたもの
 */
function GameCompositionSection({
  homeTeamName,
  awayTeamName,
  homeTotal,
  awayTotal,
  homeTeamId,
  awayTeamId,
  homePlayers,
  awayPlayers,
  playByPlays,
  classificationById,
  classificationSplit,
  homeColor,
  awayColor,
}: {
  /** 円グラフの塗り色のもと（チームカラー。両チームの色が近いときはアウェイがサブカラー。DESIGN.md 156・182章） */
  homeColor: string | undefined;
  awayColor: string | undefined;
  homeTeamName: string;
  awayTeamName: string;
  homeTotal: BoxscoreRow;
  awayTotal: BoxscoreRow;
  homeTeamId: string;
  awayTeamId: string;
  homePlayers: BoxscoreRow[];
  awayPlayers: BoxscoreRow[];
  playByPlays: PlayByPlayEvent[];
  classificationById: Map<string, PlayerSummary["classification"]>;
  /** 外国籍・帰化・アジア特別枠を分けるか（2026-27 以降の試合） */
  classificationSplit: boolean;
}) {
  // 円グラフの表題「◯◯ 得点割合」等は固定の接尾語がつくため、スマホ幅（560px以下）では略称にして折り返しを避ける
  const narrow = useMediaQuery("(max-width: 560px)");
  const homePieName = narrow ? teamShortName(homeTeamId, homeTeamName) : homeTeamName;
  const awayPieName = narrow ? teamShortName(awayTeamId, awayTeamName) : awayTeamName;
  const paintPointsByTeam = computePointsInPaint(playByPlays).byTeam;
  const paintSplitByTeam = buildOfficialPaintSplit(playByPlays).byTeam;
  const homeFga = buildGameFgaCompositionSegments(homeTotal, paintSplitByTeam.get(homeTeamId));
  const awayFga = buildGameFgaCompositionSegments(awayTotal, paintSplitByTeam.get(awayTeamId));
  const homePts = buildGamePtsCompositionSegments(homeTotal, homeTeamId, paintPointsByTeam);
  const awayPts = buildGamePtsCompositionSegments(awayTotal, awayTeamId, paintPointsByTeam);
  const homeClassificationPts = buildGameClassificationPtsSegments(homePlayers, classificationById, classificationSplit);
  const awayClassificationPts = buildGameClassificationPtsSegments(awayPlayers, classificationById, classificationSplit);
  const classificationUnclassifiedCount = homeClassificationPts.unclassifiedPlayedCount + awayClassificationPts.unclassifiedPlayedCount;

  return (
    <section className="key-stats-card">
      <h3>シュート試投構成 / 得点構成</h3>
      <MobileCollapse label="円グラフ">
        <h4 className="composition-pie-group-title">FG試投構成</h4>
        <div className="composition-pie-row">
          <CompositionPieChart title={`${homePieName} FG試投割合`} segments={homeFga} valueDigits={0} baseColor={homeColor ?? MONO_FALLBACK_COLOR} />
          <CompositionPieChart title={`${awayPieName} FG試投割合`} segments={awayFga} valueDigits={0} baseColor={awayColor ?? MONO_FALLBACK_COLOR} />
        </div>
        <h4 className="composition-pie-group-title">得点構成</h4>
        <div className="composition-pie-row">
          <CompositionPieChart title={`${homePieName} 得点割合`} segments={homePts} valueDigits={0} baseColor={homeColor ?? MONO_FALLBACK_COLOR} />
          <CompositionPieChart title={`${awayPieName} 得点割合`} segments={awayPts} valueDigits={0} baseColor={awayColor ?? MONO_FALLBACK_COLOR} />
        </div>
        <h4 className="composition-pie-group-title">得点構成（登録区分）</h4>
        <p className="page-subtitle">
          {classificationSplit ? "※試合の日の登録区分（日本人は見做し日本人を含む）" : "※現在の登録情報に基づく参考値"}
          {classificationUnclassifiedCount > 0 && `／${classificationUnclassifiedCount}名分のデータ欠落あり`}
        </p>
        <div className="composition-pie-row">
          <CompositionPieChart title={`${homePieName} 得点割合`} segments={homeClassificationPts.segments} valueDigits={0} baseColor={homeColor ?? MONO_FALLBACK_COLOR} />
          <CompositionPieChart title={`${awayPieName} 得点割合`} segments={awayClassificationPts.segments} valueDigits={0} baseColor={awayColor ?? MONO_FALLBACK_COLOR} />
        </div>
      </MobileCollapse>
    </section>
  );
}

const EMPTY_SHOT_TYPE_COUNTS = { made: 0, attempted: 0 };

/** シューティングの内訳集計に出す登録区分の行（ボックススコアの内訳集計と同じ分け方） */
interface ShootingClassGroup {
  label: string;
  includes: (playerId: string) => boolean;
}

/** 複数選手のシュートタイプ別の成功／試投を足し合わせる */
function sumShotTypeBreakdowns(parts: (ShotTypeBreakdown | undefined)[], shotTypeKeys: string[]): ShotTypeBreakdown {
  const out: ShotTypeBreakdown = {};
  for (const key of shotTypeKeys) {
    let two = EMPTY_SHOT_TYPE_COUNTS;
    let three = EMPTY_SHOT_TYPE_COUNTS;
    for (const b of parts) {
      const c = b?.[key];
      if (!c) continue;
      two = sumShotTypeCounts(two, c.twoPoint);
      three = sumShotTypeCounts(three, c.threePoint);
    }
    out[key] = { twoPoint: two, threePoint: three };
  }
  return out;
}

/** シュートタイプ別の列のセル（タイプごとの 2PM〜3P% と、全タイプの合計） */
function ShotTypeCells({ breakdown, shotTypeKeys }: { breakdown: ShotTypeBreakdown; shotTypeKeys: string[] }) {
  const totalTwo = shotTypeKeys.reduce((acc, key) => {
    const c = breakdown[key];
    return c ? sumShotTypeCounts(acc, c.twoPoint) : acc;
  }, EMPTY_SHOT_TYPE_COUNTS);
  const totalThree = shotTypeKeys.reduce((acc, key) => {
    const c = breakdown[key];
    return c ? sumShotTypeCounts(acc, c.threePoint) : acc;
  }, EMPTY_SHOT_TYPE_COUNTS);
  return (
    <>
      {shotTypeKeys.map((key) => (
        <Fragment key={key}>
          <td className="align-right">{formatShotTypeMade(breakdown[key]?.twoPoint)}</td>
          <td className="align-right">{formatShotTypeAttempted(breakdown[key]?.twoPoint)}</td>
          <td className="align-right">{formatShotTypePct(breakdown[key]?.twoPoint)}</td>
          <td className="align-right">{formatShotTypeMade(breakdown[key]?.threePoint)}</td>
          <td className="align-right">{formatShotTypeAttempted(breakdown[key]?.threePoint)}</td>
          <td className="align-right">{formatShotTypePct(breakdown[key]?.threePoint)}</td>
        </Fragment>
      ))}
      <td className="align-right">{formatShotTypeMade(totalTwo)}</td>
      <td className="align-right">{formatShotTypeAttempted(totalTwo)}</td>
      <td className="align-right">{formatShotTypePct(totalTwo)}</td>
      <td className="align-right">{formatShotTypeMade(totalThree)}</td>
      <td className="align-right">{formatShotTypeAttempted(totalThree)}</td>
      <td className="align-right">{formatShotTypePct(totalThree)}</td>
    </>
  );
}

function ShootingBreakdownTable({
  teamName,
  players,
  breakdownByPlayer,
  shotTypeKeys,
  accentColor,
  season,
  classGroups,
  classificationNote,
}: {
  teamName: string;
  players: BoxscoreRow[];
  breakdownByPlayer: Map<string, ShotTypeBreakdown>;
  shotTypeKeys: string[];
  accentColor?: string;
  season: string;
  classGroups: ShootingClassGroup[];
  classificationNote: string;
}) {
  // 選手の行の並び（スタメン・ベンチの中だけで並べ替える。内訳集計の表は行の並びが決まっている）
  const table = useTableSort();
  const columnKeys = [...shotTypeKeys, null];
  const sortValues = Object.fromEntries([
    ["__name", (p: BoxscoreRow) => p.PlayerNameJ],
    ...columnKeys.flatMap((key) =>
      (["2PM", "2PA", "2P%", "3PM", "3PA", "3P%"] as const).map((stat) => [
        `${key ?? "total"}:${stat}`,
        (p: BoxscoreRow) => {
          const breakdown = breakdownByPlayer.get(p.PlayerID) ?? {};
          const points = stat.startsWith("2") ? "twoPoint" : "threePoint";
          const counts =
            key === null
              ? shotTypeKeys.reduce((acc, k) => (breakdown[k] ? sumShotTypeCounts(acc, breakdown[k]![points]) : acc), EMPTY_SHOT_TYPE_COUNTS)
              : breakdown[key]?.[points];
          const format = stat.endsWith("M") ? formatShotTypeMade : stat.endsWith("A") ? formatShotTypeAttempted : formatShotTypePct;
          return cellSortValue(format(counts));
        },
      ] as const),
    ),
  ]);
  const renderRows = (rows: BoxscoreRow[]) =>
    sortRowsBy(rows, table.sort, sortValues).map((p) => {
      const breakdown = breakdownByPlayer.get(p.PlayerID) ?? {};
      return (
        <tr key={p.PlayerID}>
          <td className="align-left">
            {isUnknownPlayerId(p.PlayerID) ? (
              <ResponsivePlayerName name={p.PlayerNameJ} among={players.map((x) => x.PlayerNameJ)} />
            ) : (
              <Link to={`/players/${p.PlayerID}`} className="cell-link">
                <ResponsivePlayerName name={p.PlayerNameJ} among={players.map((x) => x.PlayerNameJ)} />
              </Link>
            )}
          </td>
          <ShotTypeCells breakdown={breakdown} shotTypeKeys={shotTypeKeys} />
        </tr>
      );
    });
  const starters = players.filter((p) => p.StartingFlg === 1);
  const bench = players.filter((p) => p.StartingFlg !== 1);
  const sumOf = (rows: BoxscoreRow[]) => sumShotTypeBreakdowns(rows.map((p) => breakdownByPlayer.get(p.PlayerID)), shotTypeKeys);
  const summaryRow = (label: string, rows: BoxscoreRow[], className: string, note?: string) => (
    <tr key={label} className={className}>
      <td className="align-left" title={note}>{label}</td>
      <ShotTypeCells breakdown={sumOf(rows)} shotTypeKeys={shotTypeKeys} />
    </tr>
  );
  const headOf = (sortable: boolean) => {
    // 見出し1つ分。内訳集計の表は行の並びが決まっているので、ふつうの見出しにする
    const th = (sortKey: string, label: string, { key, ...rest }: ThHTMLAttributes<HTMLTableCellElement> & { key?: string }) =>
      sortable ? (
        <SortTh key={key} table={table} sortKey={sortKey} {...rest}>
          {label}
        </SortTh>
      ) : (
        <th key={key} {...rest}>
          {label}
        </th>
      );
    return (
    <thead>
      <tr>
        {th("__name", "選手", { className: "align-left", rowSpan: 2 })}
        {shotTypeKeys.map((key) => (
          <th key={key} colSpan={6} title={statDescription(shotTypeLabel(key))}>
            {shotTypeLabel(key)}
          </th>
        ))}
        <th colSpan={6}>合計</th>
      </tr>
      <tr>
        {[...shotTypeKeys, null].map((key) => (
          <Fragment key={key ?? "total"}>
            {th(`${key ?? "total"}:2PM`, "2PM", { className: "align-right", title: statDescription("2PM") })}
            {th(`${key ?? "total"}:2PA`, "2PA", { className: "align-right", title: statDescription("2PA") })}
            {th(`${key ?? "total"}:2P%`, "2P%", { className: "align-right", title: statDescription("2P%") })}
            {th(`${key ?? "total"}:3PM`, "3PM", { className: "align-right", title: statDescription("3PM") })}
            {th(`${key ?? "total"}:3PA`, "3PA", { className: "align-right", title: statDescription("3PA") })}
            {th(`${key ?? "total"}:3P%`, "3P%", { className: "align-right", title: statDescription("3P%") })}
          </Fragment>
        ))}
      </tr>
    </thead>
  );
  };
  return (
    <>
      <div className="boxscore-section" style={accentColor ? { borderLeftColor: accentColor } : undefined}>
        <h3>{teamName}</h3>
        {shotTypeKeys.length === 0 ? (
          <p className="empty-message">この試合のデータがありません</p>
        ) : (
          <div className="table-scroll">
            <table className="boxscore-table boxscore-table-wide">
              {headOf(true)}
              <tbody>
                {renderRows(starters)}
                {renderRows(bench)}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {shotTypeKeys.length > 0 && (
        <div
          className={accentColor ? "boxscore-summary-section accented" : "boxscore-summary-section"}
          style={accentColor ? { borderLeftColor: accentColor } : undefined}
        >
          <h4>内訳集計</h4>
          <div className="table-scroll">
            <table className="boxscore-table boxscore-table-wide">
              {headOf(false)}
              <tbody>
                {summaryRow("スタメン合計", starters, "boxscore-summary-row")}
                {summaryRow("ベンチ合計", bench, "boxscore-summary-row")}
                {summaryRow("チーム合計", players, "boxscore-summary-row boxscore-summary-grand-total")}
                <tr className="boxscore-summary-spacer" aria-hidden="true">
                  <td colSpan={shotTypeKeys.length * 6 + 7} />
                </tr>
                {classGroups.map((g) =>
                  summaryRow(g.label, players.filter((p) => g.includes(p.PlayerID)), "boxscore-summary-row", classificationNote),
                )}
                {summaryRow("チーム合計", players, "boxscore-summary-row boxscore-summary-grand-total")}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}

function GameLeadersTeam({
  teamName,
  rows,
  accentColor,
  season,
}: {
  teamName: string;
  rows: BoxscoreRow[];
  accentColor?: string;
  season: string;
}) {
  return (
    <div className="game-leaders-team" style={accentColor ? { borderLeftColor: accentColor } : undefined}>
      <h3>{teamName}</h3>
      <LeaderTop3Row label="PTS" rows={topRankedLeaderRows(rows, "Point")} teamNames={rows.map((r) => r.PlayerNameJ)} season={season} />
      <LeaderTop3Row label="TR" rows={topRankedLeaderRows(rows, "RB_TOT")} teamNames={rows.map((r) => r.PlayerNameJ)} season={season} />
      <LeaderTop3Row label="AST" rows={topRankedLeaderRows(rows, "AS")} teamNames={rows.map((r) => r.PlayerNameJ)} season={season} />
    </div>
  );
}

function LeaderTop3Row({ label, rows, teamNames, season }: { label: string; rows: LeaderDisplayRow[]; teamNames: string[]; season: string }) {
  const top1 = rows[0];
  return (
    <div className="leader-top3-row">
      <span className="leader-top3-label">{label}</span>
      {top1 && !isUnknownPlayerId(top1.player.PlayerID) ? (
        <PlayerPhoto playerId={top1.player.PlayerID} size={60} className="leader-top3-photo" season={season} teamId={top1.player.TeamID} />
      ) : (
        <div className="leader-top3-photo-placeholder" />
      )}
      <div className="leader-top3-list">
        {rows.map((row) => (
          <div key={row.player.PlayerID} className={`leader-top3-item leader-top3-rank-${row.groupIndex + 1}`}>
            {isUnknownPlayerId(row.player.PlayerID) ? (
              <span className="leader-top3-name">
                <ResponsivePlayerName name={row.player.PlayerNameJ} among={teamNames} />
                {row.otherCount > 0 && <span className="leader-top3-others"> 他{row.otherCount}人</span>}
              </span>
            ) : (
              <Link to={`/players/${row.player.PlayerID}`} className="leader-top3-name">
                <ResponsivePlayerName name={row.player.PlayerNameJ} among={teamNames} />
                {row.otherCount > 0 && <span className="leader-top3-others"> 他{row.otherCount}人</span>}
              </Link>
            )}
            <span className="leader-top3-value">{row.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function GameLeadersMatchup({
  homeTeamName,
  awayTeamName,
  homeTeamId,
  awayTeamId,
  homeRows,
  awayRows,
  homeColor,
  awayColor,
  season,
}: {
  homeTeamName: string;
  awayTeamName: string;
  homeTeamId: string;
  awayTeamId: string;
  homeRows: BoxscoreRow[];
  awayRows: BoxscoreRow[];
  homeColor?: string;
  awayColor?: string;
  season: string;
}) {
  // スマホ幅（560px以下）では名字のみ表記（ラインナップ別成績・出場交代と同じ判定。同チーム内の重複はフルネーム）
  const narrow = useMediaQuery("(max-width: 560px)");
  const surnames = buildSurnameMap(
    [homeRows, awayRows].map((rows) => rows.map((r) => ({ id: r.PlayerID, name: r.PlayerNameJ }))),
  );
  const displayName = (r: BoxscoreRow) => (narrow ? (surnames.get(r.PlayerID) ?? r.PlayerNameJ) : r.PlayerNameJ);
  return (
    <div className="leader-matchup">
      <div className="leader-matchup-header">
        <span className="leader-matchup-header-team leader-matchup-header-team-home">
          <ResponsiveTeamName teamId={homeTeamId} name={homeTeamName} />
        </span>
        <span />
        <span className="leader-matchup-header-team leader-matchup-header-team-away">
          <ResponsiveTeamName teamId={awayTeamId} name={awayTeamName} />
        </span>
      </div>
      {GAME_LEADER_STAT_DEFS.map((def) => {
        const homeLeader = gameLeaderPlayer(homeRows, def);
        const awayLeader = gameLeaderPlayer(awayRows, def);
        // 良い方（数値が大きい方。lowerIsBetterの項目は少ない方。割合の項目は割合そのもの）の側の行端
        // （ホームは左端、アウェイは右端）に、そのチームのチームカラーの縦線を付ける。同値・片方のみの場合は付けない
        const homeValue = homeLeader ? def.value(homeLeader.player) : null;
        const awayValue = awayLeader ? def.value(awayLeader.player) : null;
        const better =
          homeValue === null || awayValue === null || homeValue === awayValue
            ? null
            : (def.lowerIsBetter ? homeValue < awayValue : homeValue > awayValue)
              ? "home"
              : "away";
        return (
          <div
            key={def.key}
            className={better ? `leader-matchup-row better-${better}` : "leader-matchup-row"}
            style={
              better
                ? ({
                    "--leader-team-color": better === "home" ? (homeColor ?? "var(--accent)") : (awayColor ?? "var(--muted)"),
                  } as CSSProperties)
                : undefined
            }
          >
            <div className="leader-matchup-side leader-matchup-side-home">
              <LeaderMatchupPlayer leader={homeLeader} displayName={displayName} season={season} />
              <span className="leader-matchup-value">{homeLeader ? def.format(homeLeader.player) : "—"}</span>
            </div>
            <span className="leader-matchup-label">{def.label}</span>
            <div className="leader-matchup-side leader-matchup-side-away">
              <span className="leader-matchup-value">{awayLeader ? def.format(awayLeader.player) : "—"}</span>
              <LeaderMatchupPlayer leader={awayLeader} displayName={displayName} season={season} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function LeaderMatchupPlayer({
  leader,
  displayName,
  season,
}: {
  leader: GameLeaderResult | undefined;
  displayName: (r: BoxscoreRow) => string;
  season: string;
}) {
  if (!leader) return <div className="leader-matchup-player" />;
  const { player, otherCount } = leader;
  const unknown = isUnknownPlayerId(player.PlayerID);
  const content = (
    <>
      {!unknown && <PlayerPhoto playerId={player.PlayerID} size={44} className="leader-matchup-player-photo" season={season} teamId={player.TeamID} />}
      <span className="leader-matchup-player-name">
        <span className="leader-matchup-player-name-text">{displayName(player)}</span>
        {otherCount > 0 && <span className="leader-matchup-player-others"> 他{otherCount}人</span>}
      </span>
    </>
  );
  return (
    <div className="leader-matchup-player">
      {unknown ? (
        <span className="leader-matchup-player-link">{content}</span>
      ) : (
        <Link to={`/players/${player.PlayerID}`} className="leader-matchup-player-link">
          {content}
        </Link>
      )}
    </div>
  );
}


