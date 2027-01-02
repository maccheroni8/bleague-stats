// 「選択中の条件」をタイトル・画像ファイル名に反映するための共通ヘルパー。
//
// 設計方針:
// - 軸ごとに「ラベル配列（string[]）を返す関数」を用意する（シチュエーション・G・P・D・V・
//   登録区分・掲載基準等）。配列にしているのは、1つの軸が複数のラベルを持つ場合
//   （シチュエーションのAND合成など）があるため
// - ページ側は必要な軸のラベル配列を composeLabels() で並べて合成する。どの軸をどの順で
//   出すかはページごとに決める（軸の組み合わせがページごとに異なるため）
// - タイトル表示（joinLabels）と画像ファイル名（buildExportFilename）は同じラベル配列から作る。
//   これにより「画像に写っている条件」と「ファイル名の条件」が食い違わない
// - ConditionalStandingsTable.tsxのdescribeCondition()は単一軸（1つ選ぶと他が外れる）専用の
//   別実装で、こちらとは統合しない
//
// 軸の略称（DESIGN.md 95章）: S=シチュエーション（SituationalFilter）、G=レギュラー/プレーオフ/合算、
// P=Q別/前後半、D=平均/合計/30分換算、V=自チーム/opp/+/-

import { fixedFirstHalfGames, halfLabel } from "./seasonHalves";
import { opponentStrengthLabel } from "./opponentStrength";
import { ratioRangeLabel } from "./gamesPlayedRatio";
import type { PeriodRangeOption } from "./periodRange";
import { biweekPeriodIndexOfRange } from "./biweekSituation";
import { MARGIN_CONDITION_LABELS, type BiweekPeriod, type ShotChartGameFilters, type SituationalAndFilters, type SituationalFilter } from "./situational";
import { SEASON_DISPLAY_MODE_LABELS, type SeasonDisplayMode, type SeasonGameTypeFilter } from "./playerSeasonBoxscore";
import { postseasonLabel, seasonGameTypeLabels } from "./postseasonLabels";
import { TEAM_PERSPECTIVE_LABELS, type TeamPerspective } from "./teamStatsColumns";
import { classificationFilterLabel, classPartOf, isRookieFilter, rookieKindOf, type PlayerGroupFilter } from "./classificationFilter";
import { CATEGORY_LABELS } from "./categoryLabels";
import { DIVISION_LABELS, summarizeClubSelection } from "./divisionGroups";

/** 何も絞り込んでいない状態のシチュエーション・ラベル（既存のdescribe系関数と同じ文言） */
export const SITUATIONAL_DEFAULT_LABEL = "シーズン全体";

export interface SituationalLabelOptions {
  /** 表示中のシーズン。前半戦・後半戦の呼び名がシーズンで変わる */
  season: string | null;
  /** 試合種別。"both"（合算）のときは、前半戦・後半戦がレギュラーシーズンだけであることを呼び名に添える（561章） */
  gameType?: SeasonGameTypeFilter;
  /** trueのとき、filter.includePlayoffsを「PO込み」ラベルとして含める。
   * G軸（レギュラー/プレーオフ/合算）を別トグルとして持つページ（ランキング等）では
   * filter.includePlayoffsを使わないためfalse（既定）のままにする */
  includePlayoffs?: boolean;
  /** 期間指定がバイウィークの区間とちょうど同じなら、日付ではなく区間の呼び名を書く（ランキング。設計書524章） */
  biweekPeriods?: readonly BiweekPeriod[];
}

/** S軸: シチュエーション別フィルタ（range＋AND合成の各軸）。何も選ばれていなければ["シーズン全体"] */
export function situationalFilterLabels(filter: SituationalFilter, options: SituationalLabelOptions): string[] {
  const { season, gameType, includePlayoffs = false, biweekPeriods } = options;
  const biweekIndex = biweekPeriodIndexOfRange(filter.range, biweekPeriods);
  const parts: string[] = [];
  switch (filter.range.kind) {
    case "all":
      break;
    case "recent":
      parts.push(`直近${filter.range.n}試合`);
      break;
    case "half":
      parts.push(halfLabel(filter.range.half, fixedFirstHalfGames(season), gameType === "both"));
      break;
    case "dateRange":
      if (biweekIndex >= 0) parts.push(biweekPeriods![biweekIndex]!.label);
      else if (!filter.range.start && !filter.range.end) parts.push("期間指定");
      else parts.push(`${filter.range.start || "…"}〜${filter.range.end || "…"}`);
      break;
  }
  parts.push(...situationalAndFilterParts(filter));
  if (includePlayoffs && filter.includePlayoffs) parts.push("PO込み");
  return parts.length > 0 ? parts : [SITUATIONAL_DEFAULT_LABEL];
}

/**
 * 選んでいる対象期間の呼び名（「直近5試合」「前半戦（〜30戦目）」「2026-11-01〜2026-12-31」・バイウィークの区間名）。条件の行に出す文字と同じ。
 * 保存画像の見出しの1行目の下に出す（ConditionTitle の exportScopeExtra）。「シーズン全体」と、期間指定で日付をまだ入れていないときは undefined
 */
export function rangeScopeLabel(range: SituationalFilter["range"], options: SituationalLabelOptions): string | undefined {
  if (range.kind === "all" || (range.kind === "dateRange" && !range.start && !range.end)) return undefined;
  return situationalFilterLabels({ range }, options)[0];
}

const DIVISION_FILTER_LABELS: Record<NonNullable<SituationalAndFilters["division"]>, string> = {
  east: "対東地区",
  west: "対西地区",
  central: "対中地区",
  north: "対北地区",
  south: "対南地区",
  same: "対同地区",
  other: "対他地区",
};

/** AND合成の各軸（勝敗・会場・地区・月別・年明け前後・平日開催・対勝率別）。SituationalFilterと
 * ShotChartGameFiltersが共有する（situational.tsのmatchesSituationalAndFiltersと同じ軸） */
function situationalAndFilterParts(filter: SituationalAndFilters): string[] {
  const parts: string[] = [];
  if (filter.result) parts.push(filter.result === "win" ? "勝った試合" : "負けた試合");
  if (filter.homeAway) parts.push(filter.homeAway === "home" ? "ホーム" : "アウェイ");
  if (filter.division) parts.push(DIVISION_FILTER_LABELS[filter.division]);
  // 自チームの地区は、指定したときだけ「地区: 東地区」の形で書く（登録区分・ポジションと同じ見出し付き。ファイル名では値だけになる）
  if (filter.ownDivisions?.length) parts.push(`地区: ${filter.ownDivisions.map((d) => DIVISION_LABELS[d]).join("・")}`);
  if (filter.months?.length) parts.push([...filter.months].sort((a, b) => a - b).map((m) => `${m}月`).join("・"));
  if (filter.newYear) parts.push(filter.newYear === "before" ? "年明け前" : "年明け後");
  if (filter.weekday) parts.push("平日開催");
  if (filter.weekend) parts.push("土日祝開催");
  if (filter.opponentWinRate) parts.push(opponentStrengthLabel(filter.opponentWinRate, "atGame"));
  if (filter.opponentLatestWinRate) parts.push(opponentStrengthLabel(filter.opponentLatestWinRate, "latest"));
  if (filter.margin) parts.push(MARGIN_CONDITION_LABELS[filter.margin]);
  return parts;
}

/**
 * 選手詳細ページのショットチャート固有の試合絞り込み（ShotChartFilterPicker。AND条件＋シーズン内移籍時の
 * チーム別）。何も選ばれていなければ["シーズン全体"]。ownTeamNameは選択中のチーム名（呼び出し側で解決）
 */
export function shotChartGameFilterLabels(filters: ShotChartGameFilters, ownTeamName?: string): string[] {
  const parts = situationalAndFilterParts(filters);
  if (filters.ownTeamId) parts.push(ownTeamName ?? "チーム指定");
  return parts.length > 0 ? parts : [SITUATIONAL_DEFAULT_LABEL];
}

/**
 * G軸: レギュラーシーズン/ポストシーズン/合算。トグルのボタン表示は「合算」だが、タイトルでは
 * 何と何の合算か分かるよう「レギュラー+CS」「レギュラー+プレーオフ」のように表記する。
 * ポストシーズンの名称はシーズンで変わるため、season（複数シーズンをまたぐ表示ではnull＝
 * 「ポストシーズン」）を必ず渡す（DESIGN.md 128章）
 */
export function gameTypeLabels(gameType: SeasonGameTypeFilter, season: string | null): string[] {
  return [gameType === "both" ? `レギュラー+${postseasonLabel(season)}` : seasonGameTypeLabels(season)[gameType]];
}

/** サブタイトル・保存画像でのクラッチタイムの名前（選択肢の名前も同じ。設計書387章） */
export const CLUTCH_TIME_LABEL = "クラッチタイム";
/** 保存画像のフッターに書くクラッチタイムの定義（設計書375章と同じ中身。クラッチタイムの条件が条件の行にあるときだけ） */
export const CLUTCH_TIME_DEFINITION = "クラッチタイム：第4Q・延長の残り5:00以下で、点差5点以内の時間帯";
/** 条件の行のラベルがクラッチタイムの話か（「クラッチタイム」「クラッチタイムに出た試合が…」「クラッチタイムになった試合」） */
export function hasClutchTimeLabel(labels: readonly string[]): boolean {
  return labels.some((l) => l.startsWith(CLUTCH_TIME_LABEL));
}

/**
 * P軸: Q別/前後半。「試合」（絞り込みなし）は「試合全体」と明示する（Q別と区別できるように）。
 * 前半/後半は、S軸の「前半戦/後半戦」（シーズンの前半・後半）と紛らわしいため、
 * 「試合前半/試合後半」（1試合の中の前半・後半）と表記する
 */
export function periodLabels(option: PeriodRangeOption | undefined): string[] {
  if (!option || option.periods === null) return ["試合全体"];
  if (option.value === "h1") return ["試合前半"];
  if (option.value === "h2") return ["試合後半"];
  // サブタイトル・保存画像でも選択肢と同じ「クラッチタイム」（設計書387章・クラッチタイム表記の統一）
  if (option.value === "clutch") return [CLUTCH_TIME_LABEL];
  return [option.label];
}

/**
 * Q別・前後半（1Q〜4Q・OT・前半・後半）を選んでいるときの、タイトルの頭に付ける呼び名（「4Q ネットレーティングランキング」）。
 * 試合全体・クラッチタイム（Q別・前後半ではない）は undefined。conditionLabel は、同じ区分が条件の行に出すラベル（periodLabels の1つ目）で、
 * タイトルの頭に移したぶんだけ条件の行から外すのに使う。
 */
export interface PeriodTitleHead {
  head: string;
  conditionLabel: string;
}
export function periodTitleHead(option: PeriodRangeOption | undefined): PeriodTitleHead | undefined {
  if (!option || option.periods === null || option.value === "clutch") return undefined;
  return { head: option.value === "h1" ? "前半" : option.value === "h2" ? "後半" : option.label, conditionLabel: periodLabels(option)[0]! };
}

/**
 * 見出しに Q別・前後半の頭（「4Q」）を入れる（設計書549章）。先頭に範囲（「2026-27シーズン」「歴代」「通算」）があるときはその後ろ、
 * after（登録区分名の後ろの空白まで・「チーム名　」など。そのまま続いているときだけ）を渡したときはさらにその後ろ。範囲が無ければ見出しの頭。間は改行できない空白（NBSP）
 */
export function insertPeriodHead(title: string, head: PeriodTitleHead | undefined, after?: string): string {
  if (!head) return title;
  const m = /^(?:\d{4}-\d{2}シーズン|歴代|通算(?:（[^）]*）)?) /.exec(title);
  let at = m ? m[0].length : 0;
  if (after && title.startsWith(after, at)) at += after.length;
  return `${title.slice(0, at)}${head.head}\u00A0${title.slice(at)}`;
}

/** D軸: 平均/合計/30分換算 */
export function displayModeLabels(mode: SeasonDisplayMode): string[] {
  return [SEASON_DISPLAY_MODE_LABELS[mode]];
}

/** V軸: 自チーム/opp/+/- */
export function perspectiveLabels(perspective: TeamPerspective): string[] {
  return [TEAM_PERSPECTIVE_LABELS[perspective]];
}

/**
 * チームの成績の登録区分別（全チームスタッツ。DESIGN.md 288章・298章）。「全選手」は出さない。
 * 自チームの視点は「日本人選手」「帰化選手」など、opp の視点は相手の同じ区分の選手なので「相手の日本人選手」など
 */
export function teamClassLabels(filter: PlayerGroupFilter, perspective: TeamPerspective): string[] {
  if (classPartOf(filter) === "all") return [];
  return [`${perspective === "opp" ? "相手の" : ""}${classificationFilterLabel(filter)}選手`];
}

/**
 * 登録区分フィルタ（全選手／日本人／外国籍／帰化／アジア特別枠／外国籍・帰化・アジア）。指定したときは「登録区分: 日本人」の形にする（「外国籍・帰化・アジア」の「・」が
 * 条件の区切りと紛れないよう、ポジション・クラブと同じ見出し付き）。「全選手」はタイトルの下の行・ファイル名には出ない（visibleConditionLabels）
 */
export function classificationLabels(filter: PlayerGroupFilter): string[] {
  if (filter === "all") return ["全選手"];
  const labels = classPartOf(filter) === "all" ? [] : [`登録区分: ${classificationFilterLabel(filter)}`];
  if (isRookieFilter(filter)) labels.push(rookieKindOf(filter) === "youth" ? "ユース育成特別枠" : "ルーキー");
  return labels;
}

/**
 * 保存画像のタイトルの頭に付ける登録区分名（「日本人 スティールランキング」。DESIGN.md 470・471章）。区分を選んでいないとき・ルーキーだけのときは undefined
 */
export function classTitleLabel(filter: PlayerGroupFilter): string | undefined {
  return filter !== "all" && classPartOf(filter) !== "all" ? classificationFilterLabel(filter) : undefined;
}

/** classificationLabels から「登録区分: …」を除いたもの（区分名はタイトルの頭に付けるので、条件の行には書かない。ルーキーは残す） */
export function classificationConditionLabels(filter: PlayerGroupFilter): string[] {
  return classificationLabels(filter).filter((l) => !l.startsWith("登録区分:"));
}

export interface EligibilityLabelInput {
  /** 出場率の下限（0〜1） */
  gamesRatio: number;
  /** 出場率の上限（0〜1。省略・1は上限なし＝「〜以上」。下げると「0〜84%」の書き方。DESIGN.md 476章） */
  gamesRatioMax?: number;
  /** 出場率の「85%以上達成可能」（今の出場試合数＋チームの残り試合数で85%以上に届く）も条件にしている。指定したときだけ「達成可能」と書く */
  achievable?: boolean;
  /** スタッツ固有の追加基準（EXTRA_ELIGIBILITY_RULESの該当ルールがあるときのみ） */
  extra?: { label: string; unit: string } | null;
  extraThreshold?: number;
}

/** ランキングの掲載基準（出場率＋スタッツ固有の追加基準） */
export function eligibilityLabels({ gamesRatio, gamesRatioMax, achievable, extra, extraThreshold }: EligibilityLabelInput): string[] {
  const labels = [ratioRangeLabel(gamesRatio * 100, (gamesRatioMax ?? 1) * 100, !!achievable)];
  // 追加の基準を外している（0）ときは「基準なし」と書く（出場率の基準は別なので、「掲載基準なし」とは書かない）
  if (extra && extraThreshold !== undefined) labels.push(extraThreshold <= 0 ? `${extra.label} 基準なし` : `${extra.label} ${extraThreshold.toFixed(1)}以上`);
  return labels;
}

/**
 * シーズン通算値（レギュラーシーズンのみ）しか使えないカテゴリ（シューティング・強制ターンオーバー等）で
 * 固定になる、G軸と「S・V・P等は対象外」の明示ラベル
 */
export const SEASON_TOTAL_ONLY_LABELS: string[] = [...gameTypeLabels("regular", null), "シーズン通算値"];

/**
 * G軸（SituationalFilterのincludePlayoffsトグルで表現するページ用）。SituationalFilterPickerの
 * 末尾トグル（レギュラーシーズンのみ/レギュラー+ポストシーズン）に対応する。3値トグル
 * （SeasonGameTypeFilter）を別に持つページはgameTypeLabels()を使う
 */
export function includePlayoffsGameTypeLabels(includePlayoffs: boolean | undefined, season: string | null): string[] {
  return [includePlayoffs ? `レギュラー+${postseasonLabel(season)}` : "レギュラーシーズン"];
}

/**
 * 複数選択フィルタ（クラブ・ポジション等）。未選択（＝絞り込みなし）は「全◯◯」と明示する。
 * 選択数が多いとタイトルが長くなりすぎるため、maxShown件を超えた分は「他N」にまとめる。
 * ラベル自体に「・」（条件の区切り）が入らないよう、選択値の区切りは「、」にする
 */
export function multiSelectLabels(prefix: string, values: string[], allLabel: string, maxShown = 3): string[] {
  if (values.length === 0) return [allLabel];
  const shown = values.slice(0, maxShown).join("、");
  const rest = values.length - maxShown;
  return [`${prefix}: ${shown}${rest > 0 ? ` 他${rest}` : ""}`];
}

/**
 * クラブの複数選択（日程・星取り表・条件別順位表の「対象クラブ」、全選手スタッツの「クラブ」）。地区のクラブが全部選ばれていれば
 * 「東地区」のように地区名で書き、地区に入りきらない個別のクラブはクラブ名で足す（「対象クラブ: 東地区、広島」。DESIGN.md 252章）。
 * 未選択（＝絞り込みなし）は allLabel
 */
export function clubSelectionLabels(
  prefix: string,
  selectedIds: readonly string[],
  options: readonly { value: string; label: string }[],
  groups: readonly { label: string; values: readonly string[] }[],
  allLabel = "全クラブ",
): string[] {
  const text = summarizeClubSelection(selectedIds, options, groups);
  return [text ? `${prefix}: ${text}` : allLabel];
}

/** 出場率の範囲スライダー（下限〜上限、%）。ランキングの掲載基準と同じ書き方 */
export function gamesPlayedRatioRangeLabels(minPct: number, maxPct: number, achievable = false): string[] {
  return [ratioRangeLabel(minPct, maxPct, achievable)];
}

/** 歴代記録の会場（トータル/ホーム/アウェイ）。歴代記録タブのボタン表示と共通 */
export type LeagueVenue = "total" | "home" | "away";
export const LEAGUE_VENUE_LABELS: Record<LeagueVenue, string> = { total: "トータル", home: "ホーム", away: "アウェイ" };
export function leagueVenueLabels(venue: LeagueVenue): string[] {
  return [LEAGUE_VENUE_LABELS[venue]];
}

/** 各軸のラベル配列（または単独の文字列）を1本のラベル配列に合成する。空・未指定は無視する */
export function composeLabels(...groups: (string[] | string | null | undefined | false)[]): string[] {
  const result: string[] = [];
  for (const g of groups) {
    if (!g) continue;
    if (typeof g === "string") result.push(g);
    else result.push(...g);
  }
  return result;
}

/**
 * タイトルの下の行・画像ファイル名に書かないラベル（DESIGN.md 170章）。初期値のままの項目（シーズン全体・試合全体・自チーム・全ポジション・
 * 全クラブ・全選手）と、カテゴリ名（Traditional 等。表の中身で分かる）は書かない。登録区分は指定したときだけ「登録区分: 日本人」の形で書く。
 * 軸ごとのラベル関数は従来どおり全軸のラベルを返し、表示とファイル名の直前でここを通して除く（どの表も同じ扱いになるように）
 */
const OMITTED_CONDITION_LABELS: ReadonlySet<string> = new Set([
  SITUATIONAL_DEFAULT_LABEL,
  "試合全体",
  TEAM_PERSPECTIVE_LABELS.own,
  "全ポジション",
  "全クラブ",
  "全選手",
  ...Object.values(CATEGORY_LABELS),
]);

/** タイトルの下の行・画像ファイル名に書くラベルだけを残す */
export function visibleConditionLabels(labels: string[]): string[] {
  return labels.filter((label) => !OMITTED_CONDITION_LABELS.has(label));
}

/** タイトルの条件行に出す区切り文字（全角の「／」。値の中の「・」〔外国籍・帰化・アジア〕やポジションの半角「/」〔C/PF〕と紛れない） */
export const LABEL_SEPARATOR = "／";

export function joinLabels(labels: string[]): string {
  return labels.join(LABEL_SEPARATOR);
}

// ファイル名に使えない文字は、見た目が近い全角文字に置き換える（"+/-"の"/"が区切りに化けない等）
const FILENAME_UNSAFE_CHARS: Record<string, string> = {
  "/": "／",
  "\\": "＼",
  ":": "：",
  "*": "＊",
  "?": "？",
  '"': "＂",
  "<": "＜",
  ">": "＞",
  "|": "｜",
};

/**
 * ファイル名の本体部分の最大バイト数。OSの上限（255バイト前後）に対し、保存先のフォルダ名の長さや、同名のときにOSが付ける「 (1)」、
 * 共有先での扱いに余裕を持たせる（日本語で約50文字。DESIGN.md 170章。以前は200バイト）
 */
const MAX_FILENAME_BODY_BYTES = 150;

/**
 * 条件が多いと150バイトでは後ろの条件が切れる保存（チーム詳細のラインナップ・プレータイム。DESIGN.md 557章）の上限。
 * OSの上限255バイトから、先頭のリーグ名・拡張子・「 (1)」の分を引いた値
 */
export const WIDE_FILENAME_MAX_BYTES = 230;

/**
 * 達成記録の保存ファイル名の本体の上限（DESIGN.md 569章）。条件はいくつでも足せるので、いちばん長いときでも
 * 「B.PREMIER_」10＋本体210＋「_写真なし_上位10」22＋「.png」4＋「 (99)」5＝251バイトで、OSの上限255バイトに収まる
 */
export const THRESHOLD_FILENAME_MAX_BYTES = 210;

function sanitizeFilenamePart(part: string): string {
  // 先に NFC にそろえる（濁点・半濁点が分かれた形のままだと、保存先や共有先で「ランキンク」のように落ちることがあるため）。
  // 「登録区分: 日本人」「ポジション: PG」のような見出し付きのラベルは、ファイル名では値だけにする（「登録区分：_日本人」にしない）
  return part
    .normalize("NFC")
    .replace(/^[^:：]+:\s*/, "")
    .replace(/[/\\:*?"<>|]/g, (c) => FILENAME_UNSAFE_CHARS[c]!).replace(/\s+/g, "_");
}

/** ラベル配列（タイトルと同じもの）から画像ファイル名を作る。長すぎる場合は末尾を切り詰める */
export function buildExportFilename(parts: string[], ext = "png", maxBodyBytes = MAX_FILENAME_BODY_BYTES): string {
  const encoder = new TextEncoder();
  let body = visibleConditionLabels(parts)
    .map(sanitizeFilenamePart).filter((p) => p.length > 0).join("_");
  if (encoder.encode(body).length > maxBodyBytes) {
    const chars = Array.from(body);
    while (chars.length > 0 && encoder.encode(chars.join("")).length > maxBodyBytes - 3) chars.pop();
    body = `${chars.join("")}...`;
  }
  return `${body}.${ext}`.normalize("NFC");
}
