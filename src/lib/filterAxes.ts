// フィルタUI（FilterBar）に渡す「軸」の定義。
//
// 設計方針（DESIGN.md 105章）:
// - 1軸＝1ドロップダウン。SituationalFilter等の既存のデータ型・stateは変えず、ページが持つ値と
//   setterを「軸」として包んでFilterBarに渡すだけにする（軸の値は常に文字列。未指定は既定値の"" 等）
// - 既定値（defaultValue）を軸が持つことで、「既定値から変更した軸だけをチップで出す」を
//   FilterBar側で一律に判定できる
// - ドロップダウンの選択肢・チップの文言は、既存の条件ラベル（conditionLabels.ts、
//   playerSeasonBoxscore.tsのSEASON_*_LABELS等）と同じ表記を使い、ConditionTitleとずれないようにする
// - 軸はtier（primary=常時表示 / advanced=「詳細フィルタ」に折りたたむ）を持つ

import { sortByTeamOrder } from "./teamOrder";
import { halfLabel, type SeasonHalves } from "./seasonHalves";
import { opponentStrengthChoices, type OpponentSeasonTier } from "./opponentStrength";
import type { ReactNode } from "react";
import { teamShortName } from "../../shared/teamNames";
import type { Category, Division } from "../../shared/types";
import { DIVISION_LABELS, divisionPresets, summarizeClubSelection } from "./divisionGroups";
import { LEAGUE_VENUE_LABELS, periodLabels, type LeagueVenue } from "./conditionLabels";
import {
  bulkIntlTokens,
  classificationFilterLabel,
  classTokens,
  COMBINED_INTL_GROUP,
  composeGroupFilter,
  isRookieFilter,
  joinClassTokens,
  SPLIT_CLASSIFICATION_GROUPS,
  SPLIT_CLASSIFICATION_UNAVAILABLE_REASON,
  splitClassificationSeason,
  withRookieKind,
  rookieKindOf,
  type PlayerGroupFilter,
} from "./classificationFilter";
import type { PeriodRangeOption, PeriodRangeValue } from "./periodRange";
import {
  MARGIN_CONDITION_LABELS,
  RECENT_N_OPTIONS,
  type MarginCondition,
  type BiweekPeriod,
  type SituationalAndFilters,
  type SituationalFilter,
} from "./situational";
import { biweekPeriodIndexOfRange, biweekPeriodRange } from "./biweekSituation";
import { SEASON_DISPLAY_MODE_LABELS, SEASON_GAME_TYPE_KEYS, type SeasonDisplayMode, type SeasonGameTypeFilter } from "./playerSeasonBoxscore";
import { seasonGameTypeLabels } from "./postseasonLabels";
import { TEAM_PERSPECTIVE_LABELS, type TeamPerspective } from "./teamStatsColumns";
import { statJa, type StatNameScope } from "./statNames";

export interface FilterAxisOption {
  value: string;
  label: string;
  /** 指定すると select 内で `<optgroup>` にまとめる（条件別順位表の条件のように選択肢が多い軸用）。
   * groupを持たない選択肢は先頭にグループなしで並ぶ */
  group?: string;
  /** trueのとき選べない（select の option を無効にする） */
  disabled?: boolean;
  /** 選べない理由。disabled の選択肢に付けると、バーの下の注記に出る（軸全体が無効のときの disabledReason とは別） */
  disabledReason?: string;
}

interface FilterAxisBase {
  /** 軸の識別子（チップ・詳細フィルタ内のkeyに使う。1つのFilterBar内で一意） */
  id: string;
  /** ドロップダウンの上に出すラベル。チップにも「ラベル: 値」の形で出す */
  label: string;
  /** primary=常時表示、advanced=「詳細フィルタ」内 */
  tier: "primary" | "advanced";
  /** 常時表示（primary）の軸を2段目の行に出す（図解の散布図で、軸を指定する項目を2段目にまとめる。DESIGN.md 475章）。指定しなければ1段目 */
  row?: 2 | 3;
  value: string;
  /** 既定値。value !== defaultValue の軸だけがチップとして出る */
  defaultValue: string;
  onChange: (value: string) => void;
  /**
   * この軸が今のタブ・カテゴリでは効かないときの理由。指定すると操作不可（disabled）になり、
   * チップにも出さない。内部の値は保持されるので、効くカテゴリに戻すと復元される
   */
  disabledReason?: string;
  /** trueのとき、disabledReasonはツールチップにだけ出し、バー下の「対象外」の注記には出さない
   * （期間指定の日付のように、状態次第で有効になる軸用） */
  quietDisabled?: boolean;
  /** falseのとき、変更されていてもチップに出さない（同じ内容を別の軸のチップが表すとき） */
  chip?: boolean;
  /** チップに出す値の文言。未指定なら選択肢のlabel */
  chipValue?: string;
}

export interface FilterSelectAxis extends FilterAxisBase {
  kind: "select";
  options: FilterAxisOption[];
}

/** 日付入力（期間指定の開始・終了）。valueは"YYYY-MM-DD"、未指定は"" */
export interface FilterDateAxis extends FilterAxisBase {
  kind: "date";
}

/**
 * ドロップダウンでは表せない軸（出場率のスライダー等）。ボタン（summaryを表示）を押すとcontentを
 * ポップオーバーに出す。値（value/defaultValue）は状態を文字列にしたもので、チップの表示判定にだけ使う。
 * チップの×（onChange(defaultValue)）が呼ばれたら、ページ側でその軸を既定値に戻す
 */
export interface FilterPopoverAxis extends FilterAxisBase {
  kind: "popover";
  /** ボタンに出す現在値の要約（例: 出場率85%以上） */
  summary: string;
  content: ReactNode;
}

/**
 * 複数選択（ポジション・クラブ・対象クラブ等）。ボタンを押すとチェックボックスのポップオーバーが開く。
 * 未選択＝絞り込みなし（既定値）。値（value）は選択をソートして","で結んだ文字列で、チップの表示判定に使う
 * （チップの×は onChange("") ＝全解除）
 */
export interface FilterMultiAxis extends FilterAxisBase {
  kind: "multi";
  options: FilterAxisOption[];
  selected: string[];
  onChangeSelected: (values: string[]) => void;
  /** 未選択のときボタンに出す文言（例: 全ポジション） */
  allLabel: string;
  /**
   * 一括選択のプリセット（例: 東地区のクラブ全部）。ボタンは「{label}を選択」で、押すとそのクラブを今の選択に加える。
   * すべて選択済みのときは「{label}を解除」になり、押すとそのクラブだけを外す
   */
  presets?: { label: string; values: string[]; title?: string }[];
  /** trueのとき、選択肢を絞り込む検索欄を出す（選択肢が多いクラブ用） */
  searchable?: boolean;
  /** ボタン・チップに出す選択内容（未選択は allLabel） */
  summary: string;
}

/** スライダー（整数）。value は数を文字にしたもの。display は今の値の表示（スライダーの横とチップ） */
export interface FilterRangeAxis extends FilterAxisBase {
  kind: "range";
  min: number;
  max: number;
  step: number;
  display: string;
}

export type FilterAxis = FilterSelectAxis | FilterDateAxis | FilterPopoverAxis | FilterMultiAxis | FilterRangeAxis;

const MULTI_SHOWN_LABELS = 3;

/** 複数選択の要約。maxShown件（既定3件）までは「、」で並べ、それ以上は「他N」に省略する（multiSelectLabels と同じ考え方） */
function summarizeMulti(labels: string[], allLabel: string, maxShown = MULTI_SHOWN_LABELS): string {
  if (labels.length === 0) return allLabel;
  if (labels.length <= maxShown) return labels.join("、");
  return `${labels.slice(0, maxShown).join("、")} 他${labels.length - maxShown}`;
}

export function multiSelectAxis(input: {
  id: string;
  label: string;
  tier?: "primary" | "advanced";
  options: FilterAxisOption[];
  selected: string[];
  onChangeSelected: (values: string[]) => void;
  allLabel: string;
  presets?: { label: string; values: string[]; title?: string }[];
  searchable?: boolean;
  disabledReason?: string;
  /** ボタン・チップに並べる件数の上限（超えた分は「他N」）。省略時は3件。Infinity で省略しない */
  maxShown?: number;
  /** クラブの選択で、地区のクラブが全部選ばれているときに「東地区」のように地区名で書く地区ごとの一括選択（presets のうち地区のもの） */
  collapseGroups?: { label: string; values: string[] }[];
}): FilterAxis {
  const selectedSet = new Set(input.selected);
  // 選択順ではなく選択肢の並び順で要約する（ボタン・チップの表示が選択の順序に左右されない）
  const summary = input.collapseGroups
    ? summarizeClubSelection(input.selected, input.options, input.collapseGroups, input.maxShown) || input.allLabel
    : summarizeMulti(
        input.options.filter((o) => selectedSet.has(o.value)).map((o) => o.label),
        input.allLabel,
        input.maxShown,
      );
  return {
    kind: "multi",
    id: input.id,
    label: input.label,
    tier: input.tier ?? "primary",
    options: input.options,
    selected: input.selected,
    onChangeSelected: input.onChangeSelected,
    allLabel: input.allLabel,
    presets: input.presets,
    searchable: input.searchable,
    summary,
    value: [...input.selected].sort().join(","),
    defaultValue: "",
    onChange: (v) => input.onChangeSelected(v === "" ? [] : v.split(",")),
    disabledReason: input.disabledReason,
    chipValue: summary,
  };
}

/**
 * 地区の複数選択（ランキングの「地区」・図解の「地区」）。クラブの複数選択（teamMultiAxis）と同じ部品（multiSelectAxis）で、
 * 何も選ばなければ全地区。選択肢は呼び出し側がそのシーズン・リーグにある地区だけを渡す（B.ONE は北・東・中・西・南。seasonDivisions）。
 * extra は地区以外の選択肢（図解の「地区不明」）
 */
export function divisionMultiAxis<T extends string = Division>(input: {
  id: string;
  label?: string;
  divisions: Division[];
  extra?: { value: T; label: string }[];
  selected: (Division | T)[];
  onChange: (next: (Division | T)[]) => void;
  tier?: "primary" | "advanced";
  disabledReason?: string;
}): FilterAxis {
  const options = [
    ...input.divisions.map((d) => ({ value: d as Division | T, label: DIVISION_LABELS[d] })),
    ...(input.extra ?? []).map((e) => ({ value: e.value as Division | T, label: e.label })),
  ];
  return multiSelectAxis({
    id: input.id,
    label: input.label ?? "地区",
    tier: input.tier ?? "primary",
    options,
    selected: input.selected,
    onChangeSelected: (values) => input.onChange(options.filter((o) => values.includes(o.value)).map((o) => o.value)),
    allLabel: "全地区",
    maxShown: Infinity,
    disabledReason: input.disabledReason,
  });
}

export const FILTER_ALL_LABEL = "すべて";

/**
 * クラブの複数選択（順位表の星取り・条件別順位表・日程）。選択状態は「null＝全クラブ」の Set で持つページ側に合わせ、
 * 何も選ばなければ全クラブ（他の複数選択軸と同じ）。プリセットは東/中/西地区・プレーオフ進出圏など
 */
export function teamMultiAxis(input: {
  id?: string;
  label?: string;
  options: { teamId: string; teamName: string }[];
  /** 選択肢の並びに使うシーズン（複数のシーズンをまとめた欄は null。teamOrder.ts） */
  season: string | null;
  selected: Set<string> | null;
  onChange: (next: Set<string> | null) => void;
  presets?: { label: string; teamIds: string[]; title?: string }[];
  /** そのシーズンの各クラブの地区。指定すると、選択肢の先頭に地区ごとの一括選択（divisionPresets）を置く */
  divisionOf?: (teamId: string) => Division | null | undefined;
  /** 地区の並びのリーグ（B.ONE は北→東→中→西→南。DESIGN.md 297章）。省略時は B.PREMIER */
  league?: Category;
  tier?: "primary" | "advanced";
}): FilterAxis {
  const divisions = input.divisionOf ? divisionPresets(input.options.map((t) => t.teamId), input.divisionOf, input.league) : [];
  const presets: { label: string; teamIds: string[]; title?: string }[] = [...divisions, ...(input.presets ?? [])];
  return multiSelectAxis({
    id: input.id ?? "teams",
    label: input.label ?? "対象クラブ",
    tier: input.tier,
    options: sortByTeamOrder(input.options, (t) => t.teamId, input.season).map((t) => ({ value: t.teamId, label: teamShortName(t.teamId, t.teamName) })),
    selected: input.selected ? [...input.selected] : [],
    onChangeSelected: (values) => input.onChange(values.length === 0 ? null : new Set(values)),
    allLabel: "全クラブ",
    presets: presets.map((p) => ({ label: p.label, values: p.teamIds, title: p.title })),
    collapseGroups: divisions.map((p) => ({ label: p.label, values: p.teamIds })),
    searchable: true,
  });
}

function optionsFromLabels<K extends string>(labels: Record<K, string>, keys: K[]): FilterAxisOption[] {
  return keys.map((k) => ({ value: k, label: labels[k] }));
}

/** 軸の現在値に対応する選択肢のラベル（チップ表示用）。該当なしは値そのもの */
export function axisValueLabel(axis: FilterAxis): string {
  if (axis.chipValue !== undefined) return axis.chipValue;
  if (axis.kind === "date") return axis.value;
  if (axis.kind === "range") return axis.display;
  if (axis.kind === "popover" || axis.kind === "multi") return axis.summary;
  return axis.options.find((o) => o.value === axis.value)?.label ?? axis.value;
}

/** チップに出す軸（既定値から変更されていて、今のタブで有効で、チップ対象の軸）か */
export function isAxisChipped(axis: FilterAxis): boolean {
  return axis.value !== axis.defaultValue && !axis.disabledReason && axis.chip !== false;
}

interface SimpleAxisOptions {
  tier?: "primary" | "advanced";
  disabledReason?: string;
  /** 既定値がページ固有のとき（日程結果の試合種別は「合算」が既定）。チップ・変更強調の基準になる */
  defaultValue?: string;
}

/**
 * G軸: レギュラーシーズン/ポストシーズン/合算。ポストシーズンの表示名はシーズンで変わる
 * （〜2025-26「CS」、2026-27〜「プレーオフ」）ため、seasonを必ず渡す。通算成績・歴代記録など
 * 複数シーズンをまたぐ表示ではnullを渡し「ポストシーズン」と表示する（DESIGN.md 128章）
 */
export function gameTypeAxis(
  value: SeasonGameTypeFilter,
  onChange: (v: SeasonGameTypeFilter) => void,
  season: string | null,
  opts: SimpleAxisOptions = {},
): FilterAxis {
  return {
    kind: "select",
    id: "gameType",
    label: "試合種別",
    tier: opts.tier ?? "primary",
    options: optionsFromLabels(seasonGameTypeLabels(season), SEASON_GAME_TYPE_KEYS),
    value,
    defaultValue: opts.defaultValue ?? "regular",
    onChange: (v) => onChange(v as SeasonGameTypeFilter),
    disabledReason: opts.disabledReason,
  };
}

/** V軸: 自チーム/opp/+/- */
export function perspectiveAxis(
  value: TeamPerspective,
  onChange: (v: TeamPerspective) => void,
  opts: SimpleAxisOptions & { /** 選べなくする視点（「+/-」は対象外の項目など） */ disabledValues?: TeamPerspective[] } = {},
): FilterAxis {
  return {
    kind: "select",
    id: "perspective",
    label: "視点",
    tier: opts.tier ?? "primary",
    options: optionsFromLabels(TEAM_PERSPECTIVE_LABELS, ["own", "opp", "diff"]).map((o) =>
      opts.disabledValues?.includes(o.value as TeamPerspective) ? { ...o, disabled: true } : o,
    ),
    value,
    defaultValue: "own",
    onChange: (v) => onChange(v as TeamPerspective),
    disabledReason: opts.disabledReason,
  };
}

/** D軸: 平均/合計（30分換算は現状どのページでも選択肢に出していない） */
export function displayModeAxis(
  value: SeasonDisplayMode,
  onChange: (v: SeasonDisplayMode) => void,
  opts: SimpleAxisOptions = {},
): FilterAxis {
  return {
    kind: "select",
    id: "displayMode",
    label: "表示",
    tier: opts.tier ?? "primary",
    options: optionsFromLabels(SEASON_DISPLAY_MODE_LABELS, ["perGame", "total"]),
    value,
    defaultValue: "perGame",
    onChange: (v) => onChange(v as SeasonDisplayMode),
    disabledReason: opts.disabledReason,
  };
}

/** 区間の選択欄の名前（サイト内で1か所だけ定義。ほかの場所の文言はこの名前に合わせる） */
export const PERIOD_AXIS_LABEL = "Q別・前後半";

/** P軸: 試合全体/1Q〜4Q/試合前半/試合後半（表記はConditionTitleと同じ periodLabels） */
export function periodAxis(
  value: PeriodRangeValue,
  onChange: (v: PeriodRangeValue) => void,
  options: PeriodRangeOption[],
  opts: SimpleAxisOptions & { label?: string } = {},
): FilterAxis {
  return {
    kind: "select",
    id: "period",
    label: opts.label ?? PERIOD_AXIS_LABEL,
    tier: opts.tier ?? "primary",
    // クラッチタイムの選択肢の名前は、サブタイトル・保存画像と同じ「クラッチタイム」（設計書387章）
    options: options.map((o) => ({ value: o.value, label: o.value === "clutch" ? o.label : (periodLabels(o)[0] ?? o.label) })),
    value,
    defaultValue: "all",
    onChange: (v) => onChange(v as PeriodRangeValue),
    disabledReason: opts.disabledReason,
  };
}

/**
 * 登録区分: 日本人／外国籍／帰化／アジア特別枠のチェック（複数選べる。何も選ばなければ全選手）。選んだ区分の選手を合わせて数える。
 * 値（value・onChange）は classificationFilter.ts の絞り込みの値（"帰化,アジア特別枠" のような文字列。ルーキーのスイッチが入っていれば "rookie" を含む）。
 * 分けた区分を選べないシーズンでは外国籍・帰化・アジア特別枠は選べず（理由を出す）、まとめの「外国籍・帰化・アジア」を1つの選択肢として出す（388章から当てはまるシーズンは無い）。
 * 通算・歴代（season が null）では分けた区分もまとめも選べる（全シーズンの試合を試合の日の区分で数える）。
 * 「外国籍・帰化・アジア特別枠」の一括ボタン付き（DESIGN.md 298章・324章）
 */
export function classificationAxis<V extends PlayerGroupFilter>(
  value: V,
  onChange: (v: V) => void,
  opts: SimpleAxisOptions & { season?: string | null; /** チームの表: 「外国籍・帰化・アジア」を日本人の次の選択肢に置き、細かい区分をそのあとに並べる */ teamCombined?: boolean } = {},
): FilterAxis {
  const season = opts.season ?? null;
  const splitOk = season === null || splitClassificationSeason(season);
  const rookie = isRookieFilter(value);
  const teamCombined = !!opts.teamCombined;
  // 分けて選べるシーズンでは、まとめ（URL の intl）は外国籍・帰化・アジア特別枠の3つにチェックが入った状態として表示する（チームの表はまとめを1つの選択肢として持つ）
  const tokens = classTokens(value).flatMap((t) => (t === COMBINED_INTL_GROUP && season !== null && splitOk && !teamCombined ? [...SPLIT_CLASSIFICATION_GROUPS] : [t]));
  const options: FilterAxisOption[] = [
    { value: "日本人", label: "日本人" },
    ...(teamCombined ? [{ value: COMBINED_INTL_GROUP, label: COMBINED_INTL_GROUP }] : []),
    ...SPLIT_CLASSIFICATION_GROUPS.map((c) => ({ value: c, label: c, disabled: !splitOk, disabledReason: splitOk ? undefined : SPLIT_CLASSIFICATION_UNAVAILABLE_REASON })),
    ...(!teamCombined && (season === null || !splitOk) ? [{ value: COMBINED_INTL_GROUP, label: COMBINED_INTL_GROUP }] : []),
  ];
  const axis = multiSelectAxis({
    id: "classification",
    label: "登録区分",
    tier: opts.tier ?? "primary",
    options,
    selected: tokens,
    onChangeSelected: (values) => onChange(composeGroupFilter(joinClassTokens(values), rookie) as V),
    allLabel: "全選手",
    presets: teamCombined ? [] : [{ label: "外国籍・帰化・アジア特別枠", values: bulkIntlTokens(season) }],
    maxShown: Infinity,
    disabledReason: opts.disabledReason,
  });
  // ボタン・チップの書き方は、タイトルの下・保存画像の見出しと同じ（固定の並び・「・」でつなぐ）
  const label = classificationFilterLabel(value);
  return { ...axis, summary: label, chipValue: label } as FilterAxis;
}

/** ルーキーのみのスイッチ（登録区分のチェックとは別。ルーキーを選べる場所だけに置く。DESIGN.md 217章・324章） */
export function rookieAxis<V extends PlayerGroupFilter>(
  value: V,
  onChange: (v: V) => void,
  opts: SimpleAxisOptions & { disabledReason?: string } = {},
): FilterAxis {
  return {
    kind: "select",
    id: "rookie",
    label: "ルーキーのみ",
    tier: opts.tier ?? "primary",
    options: [
      { value: "off", label: "しない" },
      { value: "on", label: "する", disabled: !!opts.disabledReason, disabledReason: opts.disabledReason },
    ],
    value: rookieKindOf(value) === "rookie" ? "on" : "off",
    defaultValue: "off",
    onChange: (v) => onChange(v === "on" ? (withRookieKind(value, "rookie") as V) : rookieKindOf(value) === "rookie" ? (withRookieKind(value, null) as V) : value),
  };
}

/** 汎用の単一選択軸（カテゴリ・直近N試合など、ページ固有の選択肢用） */
export function simpleSelectAxis(input: {
  id: string;
  label: string;
  options: FilterAxisOption[];
  value: string;
  defaultValue?: string;
  onChange: (v: string) => void;
  tier?: "primary" | "advanced";
  disabledReason?: string;
}): FilterAxis {
  return {
    kind: "select",
    id: input.id,
    label: input.label,
    tier: input.tier ?? "primary",
    options: input.options,
    value: input.value,
    defaultValue: input.defaultValue ?? input.options[0]?.value ?? "",
    onChange: input.onChange,
    disabledReason: input.disabledReason,
  };
}

/**
 * ランキングの「スタッツ項目」選択（PTS/REB/AST等）。カテゴリタブごとに項目が変わるので、呼び出し側が
 * 現在のカテゴリの項目を渡す。value が項目に無いとき（カテゴリ切替直後など）は先頭を選択中として扱う。
 * 「絞り込み」ではなく表示項目の選択なので、simple のバーに単独で置いてチップには出さない（chip: false）
 */
export function statItemAxis(
  items: { key: string; label: string; group?: string; disabled?: boolean; disabledReason?: string }[],
  value: string,
  onChange: (key: string) => void,
  /** 項目名の意味がチームと選手で違う項目（+/-・%3PM 等）の日本語名の引き方 */
  scope: StatNameScope = "player",
): FilterAxis {
  const selected = items.some((i) => i.key === value) ? value : (items[0]?.key ?? "");
  return {
    ...simpleSelectAxis({
      id: "statItem",
      label: "スタッツ項目",
      // 項目の選択には日本語名を出す（表の見出しは略称のまま。名前の定義は statNames.ts）
      options: items.map((i) => ({ value: i.key, label: statJa(i.label, scope), group: i.group, disabled: i.disabled, disabledReason: i.disabledReason })),
      value: selected,
      defaultValue: selected,
      onChange,
    }),
    chip: false,
  };
}

/** 歴代記録の会場: トータル/ホーム/アウェイ（既定はトータル） */
export function leagueVenueAxis(value: LeagueVenue, onChange: (v: LeagueVenue) => void): FilterAxis {
  return simpleSelectAxis({
    id: "leagueVenue",
    label: "会場",
    options: (Object.keys(LEAGUE_VENUE_LABELS) as LeagueVenue[]).map((v) => ({ value: v, label: LEAGUE_VENUE_LABELS[v] })),
    value,
    defaultValue: "total",
    onChange: (v) => onChange(v as LeagueVenue),
  });
}

/** 「対戦相手の勝率」の選択欄で、最新勝率の選択肢の値の頭 */
const LATEST_PREFIX = "latest:";

export interface SituationalAxesContext {
  /** 前半戦/後半戦の一覧（opponentRecords.halves）。渡した画面だけに選択肢を出す（561章） */
  halves?: SeasonHalves;
  /** 試合種別がポストシーズンだけ（前半戦・後半戦はレギュラーシーズンだけなので選択肢に出さない） */
  playoffOnly?: boolean;
  /** 「対戦相手の勝率」の試合時点の勝率の選択肢の表示可否（対戦相手の勝率算出にシーズン全体の試合日程が必要なため） */
  opponentWinRateSupported?: boolean;
  /** 「対戦相手の勝率」の最新勝率の選択肢の表示可否（teams.json の勝敗が要る。opponentRecords.latestWinRates があるとき。設計書450章） */
  opponentLatestWinRateSupported?: boolean;
  /**
   * 「対戦地区」の同地区・他地区の表示可否。自チームの地区を試合ごとに引く必要があるため、
   * 呼び出し側がfilterGameLogsにOwnTeamResolverを渡せるページだけtrueにする
   */
  ownTeamDivisionSupported?: boolean;
  /**
   * 「地区」（自チームの地区）の選択肢。そのシーズンにある地区だけを渡す（seasonDivisions）。空・未指定なら軸を出さない。
   * ランキング（シーズン成績）だけが渡す（DESIGN.md 213章）。判定に OwnTeamResolver が要るので、呼び出し側は filterGameLogs に渡すこと
   */
  ownDivisions?: Division[];
  /**
   * 「対戦地区」の「対◯地区」の選択肢（そのシーズン・リーグにある地区。seasonDivisions）。未指定なら東・西。
   * 「同地区」「他地区」は ownTeamDivisionSupported のときだけ
   */
  opponentDivisions?: Division[];
  /** S軸すべてが今のタブで効かないときの理由 */
  disabledReason?: string;
  /**
   * 対象期間に「バイウィーク」の区間（条件別順位表と同じ区切り・呼び名。leagueBiweekPeriods）を出す。値は期間指定（開始日・終了日）として持つ。
   * ランキング（シーズン成績）だけが渡す（設計書524章）
   */
  biweekPeriods?: readonly BiweekPeriod[];
}

const RANGE_ALL = "all";
const RANGE_CUSTOM = "custom";
const RANGE_FIRST_HALF = "firstHalf";
const RANGE_SECOND_HALF = "secondHalf";
/** 対象期間の選択欄の前半戦・後半戦の値（561章） */
export const HALF_VALUES: readonly string[] = [RANGE_FIRST_HALF, RANGE_SECOND_HALF];

const recentValue = (n: number) => `recent:${n}`;

const biweekValue = (index: number) => `biweek:${index}`;

function rangeValueOf(filter: SituationalFilter, biweekPeriods?: readonly BiweekPeriod[]): string {
  const { range } = filter;
  if (range.kind === "half") return range.half === 1 ? RANGE_FIRST_HALF : RANGE_SECOND_HALF;
  if (range.kind === "all") return RANGE_ALL;
  if (range.kind === "recent") return recentValue(range.n);
  const biweekIndex = biweekPeriodIndexOfRange(range, biweekPeriods);
  if (biweekIndex >= 0) return biweekValue(biweekIndex);
  return RANGE_CUSTOM;
}

function rangeFromValue(
  value: string,
  filter: SituationalFilter,
  biweekPeriods?: readonly BiweekPeriod[],
): SituationalFilter["range"] {
  if (value === RANGE_ALL) return { kind: "all" };
  if (value.startsWith("biweek:")) {
    const period = biweekPeriods?.[Number(value.slice("biweek:".length))];
    if (period) return biweekPeriodRange(period);
  }
  if (value.startsWith("recent:")) return { kind: "recent", n: Number(value.slice("recent:".length)) };
  if (value === RANGE_FIRST_HALF) return { kind: "half", half: 1 };
  if (value === RANGE_SECOND_HALF) return { kind: "half", half: 2 };
  // 期間指定: 既に日付が入っていれば引き継ぐ
  const dates = filter.range.kind === "dateRange" ? filter.range : { start: "", end: "" };
  return { kind: "dateRange", start: dates.start, end: dates.end };
}

/** 会場・勝敗・対戦地区・月・年明け前後・曜日・対戦相手の勝率（AND合成の軸）。SituationalFilter のほか、
 * ショットチャートの ShotChartGameFilters も同じ軸定義から作る（範囲・期間指定の軸は含まない） */
export function situationalAndAxes<T extends SituationalAndFilters>(
  filter: T,
  onChange: (filter: T) => void,
  ctx: {
    opponentWinRateSupported?: boolean;
    opponentLatestWinRateSupported?: boolean;
    ownTeamDivisionSupported?: boolean;
    ownDivisions?: Division[];
    opponentDivisions?: Division[];
    disabledReason?: string;
  } = {},
): FilterAxis[] {
  const {
    opponentWinRateSupported = false,
    opponentLatestWinRateSupported = false,
    ownTeamDivisionSupported = false,
    ownDivisions = [],
    opponentDivisions = ["east", "west"] as Division[],
    disabledReason,
  } = ctx;
  const andAxis = (
    id: string,
    label: string,
    tier: "primary" | "advanced",
    value: string,
    options: FilterAxisOption[],
    set: (next: T, v: string) => T,
  ): FilterAxis => ({
    kind: "select",
    id,
    label,
    tier,
    options: [{ value: "", label: FILTER_ALL_LABEL }, ...options],
    value,
    defaultValue: "",
    onChange: (v) => onChange(set(filter, v)),
    disabledReason,
  });

  const axes: FilterAxis[] = [
    andAxis("s.homeAway", "会場", "primary", filter.homeAway ?? "", [
      { value: "home", label: "ホーム" },
      { value: "away", label: "アウェイ" },
    ], (f, v) => ({ ...f, homeAway: v === "" ? undefined : (v as "home" | "away") })),
    // 自チームの地区（ランキングのシーズン成績だけ。そのシーズンにある地区だけを選択肢にする。履歴に地区が無いシーズンは軸ごと出さない）
    ...(ownDivisions.length > 0
      ? [
          divisionMultiAxis({
            id: "s.ownDivision",
            divisions: ownDivisions,
            selected: filter.ownDivisions ?? [],
            onChange: (next) => onChange({ ...filter, ownDivisions: next.length === 0 ? undefined : next }),
            disabledReason,
          }),
        ]
      : []),
    andAxis("s.result", "勝敗", "advanced", filter.result ?? "", [
      { value: "win", label: "勝った試合" },
      { value: "loss", label: "負けた試合" },
    ], (f, v) => ({ ...f, result: v === "" ? undefined : (v as "win" | "loss") })),
    andAxis("s.division", "対戦地区", "advanced", filter.division ?? "", [
      ...opponentDivisions.map((d) => ({ value: d, label: `対${DIVISION_LABELS[d]}` })),
      ...(ownTeamDivisionSupported
        ? [
            { value: "same", label: "同地区" },
            { value: "other", label: "他地区" },
          ]
        : []),
    ], (f, v) => ({ ...f, division: v === "" ? undefined : (v as NonNullable<SituationalAndFilters["division"]>) })),
    multiSelectAxis({
      id: "s.month",
      label: "月",
      tier: "advanced",
      options: Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `${i + 1}月` })),
      selected: (filter.months ?? []).map(String),
      onChangeSelected: (values) =>
        onChange({ ...filter, months: values.length === 0 ? undefined : values.map(Number).sort((a, b) => a - b) }),
      allLabel: FILTER_ALL_LABEL,
      disabledReason,
    }),
    andAxis("s.newYear", "年明け前後", "advanced", filter.newYear ?? "", [
      { value: "before", label: "年明け前" },
      { value: "after", label: "年明け後" },
    ], (f, v) => ({ ...f, newYear: v === "" ? undefined : (v as "before" | "after") })),
    andAxis("s.weekday", "曜日", "advanced", filter.weekday ? "weekday" : filter.weekend ? "weekend" : "", [
      { value: "weekday", label: "平日開催のみ（祝日を除く）" },
      { value: "weekend", label: "土日祝開催" },
    ], (f, v) => ({ ...f, weekday: v === "weekday" ? true : undefined, weekend: v === "weekend" ? true : undefined })),
  ];
  // 試合中の点差（DESIGN.md 150章）
  axes.push(
    andAxis(
      "s.margin",
      "点差",
      "advanced",
      filter.margin ?? "",
      (Object.keys(MARGIN_CONDITION_LABELS) as MarginCondition[]).map((k) => ({ value: k, label: MARGIN_CONDITION_LABELS[k] })),
      (f, v) => ({ ...f, margin: v === "" ? undefined : (v as MarginCondition) }),
    ),
  );
  // 対戦相手の勝率（設計書450章）: 最新勝率と試合時点の勝率を同じ選択欄に、同じ区切りを隣り合わせに並べる。どちらか1つだけ選ぶ。
  // 値は試合時点の勝率が前からの「under50」など、最新勝率が「latest:under50」など
  if (opponentWinRateSupported || opponentLatestWinRateSupported) {
    const value = filter.opponentLatestWinRate ? `${LATEST_PREFIX}${filter.opponentLatestWinRate}` : filter.opponentWinRate ?? "";
    axes.push(
      andAxis(
        "s.opponentWinRate",
        "対戦相手の勝率",
        "advanced",
        value,
        opponentStrengthChoices()
          .filter((c) => (c.basis === "latest" ? opponentLatestWinRateSupported : opponentWinRateSupported))
          .map((c) => ({ value: c.basis === "latest" ? `${LATEST_PREFIX}${c.tier}` : c.tier, label: c.label.replace(/^対/, "") })),
        (f, v) => {
          const latest = v.startsWith(LATEST_PREFIX) ? (v.slice(LATEST_PREFIX.length) as OpponentSeasonTier) : undefined;
          const atGame = v !== "" && !latest ? (v as OpponentSeasonTier) : undefined;
          return { ...f, opponentWinRate: atGame, opponentLatestWinRate: latest };
        },
      ),
    );
  }
  return axes;
}

/**
 * SituationalFilter（range＋AND合成の各軸）を軸の配列に展開する。SituationalFilterPickerの
 * 代わりに使う。対象期間・会場を常時表示、それ以外（勝敗・対戦地区・月・年明け前後・曜日・
 * 対戦相手の勝率・期間指定の日付）を詳細フィルタに置く。filter.includePlayoffsは扱わない
 * （G軸は別途 gameTypeAxis を渡す運用。旧Pickerの hideGameTypeToggle 指定に相当）
 */
export function situationalAxes(
  filter: SituationalFilter,
  onChange: (filter: SituationalFilter) => void,
  ctx: SituationalAxesContext = {},
): FilterAxis[] {
  const { halves, playoffOnly = false, opponentWinRateSupported = false, opponentLatestWinRateSupported = false, ownTeamDivisionSupported = false, ownDivisions, opponentDivisions, disabledReason, biweekPeriods } = ctx;
  const rangeValue = rangeValueOf(filter, biweekPeriods);
  const dateRange = filter.range.kind === "dateRange" ? filter.range : null;
  const dateDisabledReason = disabledReason ?? (dateRange ? undefined : "対象期間で「期間指定」を選ぶと入力できます");

  const rangeOptions: FilterAxisOption[] = [
    { value: RANGE_ALL, label: "シーズン全体" },
    ...RECENT_N_OPTIONS.map((n) => ({ value: recentValue(n), label: `直近${n}試合` })),
    // 後半戦は、後半戦に入ったチームがあるシーズンだけ
    ...(halves && !playoffOnly
      ? [
          { value: RANGE_FIRST_HALF, label: halfLabel(1, halves.size) },
          ...(halves.secondHalfTeamIds.size > 0 ? [{ value: RANGE_SECOND_HALF, label: halfLabel(2, halves.size) }] : []),
        ]
      : []),
    { value: RANGE_CUSTOM, label: "期間指定" },
    // バイウィークの区間（条件別順位表の「バイウィーク」と同じ並び・呼び名。天皇杯・オールスター・EASL をまたぐ区間は後ろ）
    ...(biweekPeriods ?? []).map((period, index) => ({ value: biweekValue(index), label: period.label, group: "バイウィーク" })),
  ];

  const axes: FilterAxis[] = [
    {
      kind: "select",
      id: "s.range",
      label: "対象期間",
      tier: "primary",
      options: rangeOptions,
      value: rangeValue,
      defaultValue: RANGE_ALL,
      onChange: (v) => onChange({ ...filter, range: rangeFromValue(v, filter, biweekPeriods) }),
      disabledReason,
      // 期間指定の日付が入っているときは、チップには日付を出す（開始日・終了日の軸はチップに出さない）
      chipValue:
        rangeValue === RANGE_CUSTOM && dateRange && (dateRange.start || dateRange.end)
          ? `${dateRange.start || "…"}〜${dateRange.end || "…"}`
          : undefined,
    },
    ...situationalAndAxes(filter, onChange, { opponentWinRateSupported, opponentLatestWinRateSupported, ownTeamDivisionSupported, ownDivisions, opponentDivisions, disabledReason }),
  ];

  const dateAxis = (id: string, label: string, key: "start" | "end"): FilterAxis => ({
    kind: "date",
    id,
    label,
    tier: "advanced",
    value: dateRange ? dateRange[key] : "",
    defaultValue: "",
    onChange: (v) => {
      const cur = filter.range.kind === "dateRange" ? filter.range : { start: "", end: "" };
      onChange({ ...filter, range: { kind: "dateRange", start: cur.start, end: cur.end, [key]: v } });
    },
    disabledReason: dateDisabledReason,
    quietDisabled: !disabledReason,
    chip: false,
  });
  axes.push(dateAxis("s.dateStart", "期間指定（開始）", "start"), dateAxis("s.dateEnd", "期間指定（終了）", "end"));

  return axes;
}

/** 指定した id の軸を2段目の行に移す（FilterBar。常時表示の軸のうち、軸を指定する項目だけを2段目にまとめる） */
export function inSecondRow(axes: FilterAxis[], ids: readonly string[], thirdIds: readonly string[] = []): FilterAxis[] {
  return axes.map((a) => (ids.includes(a.id) ? { ...a, row: 2 as const } : thirdIds.includes(a.id) ? { ...a, row: 3 as const } : a));
}
