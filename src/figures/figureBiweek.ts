// 図解の「対象期間」にバイウィークの区間を並べる（DESIGN.md 531章）。
// 区切り・呼び名・またぐ区間はランキング・条件別順位表と同じ部品（useLeagueBiweekPeriods → leagueBiweekPeriods。524章）。
// 値は期間指定（rng の日付）として持ち、区間とちょうど同じ日付なら区間名で書く（biweekPeriodIndexOfRange）。画面だけの部品（保存キーの対象外）。
import type { SeasonGameTypeFilter } from "../../shared/gameType";
import type { Category } from "../../shared/types";
import { rangeScopeLabel } from "../lib/conditionLabels";
import { HALF_VALUES, type FilterAxis, type FilterAxisOption } from "../lib/filterAxes";
import { biweekPeriodIndexOfRange } from "../lib/biweekSituation";
import type { BiweekPeriod, SituationalFilter } from "../lib/situational";
import { useLeagueBiweekPeriods } from "../lib/useLeagueBiweekPeriods";

/** 図で前から選べる対象期間（シーズン全体・直近5／10試合・期間指定） */
const FIGURE_BASE_RANGE_VALUES: readonly string[] = ["all", "recent:5", "recent:10", "custom"];
/** situationalAxes がバイウィークの区間に付けるまとまりの名前 */
const BIWEEK_GROUP = "バイウィーク";

export interface FigureBiweek {
  periods: BiweekPeriod[];
  /** 選んでいる対象期間がバイウィークの区間ならその呼び名 */
  scopeExtra: string | undefined;
  /** 選んでいる対象期間の呼び名（直近N試合・前半戦と後半戦・期間指定・バイウィークの区間。保存画像の見出しの1行目の下に出す）。「シーズン全体」なら undefined */
  rangeLabel: string | undefined;
}

export function useFigureBiweek(season: string, category: Category, filter: SituationalFilter, gameType: SeasonGameTypeFilter, enabled = true): FigureBiweek {
  const periods = useLeagueBiweekPeriods(season, category, enabled);
  const i = biweekPeriodIndexOfRange(filter.range, periods);
  return { periods, scopeExtra: i >= 0 ? periods[i]!.label : undefined, rangeLabel: rangeScopeLabel(filter.range, { season, gameType, biweekPeriods: periods }) };
}

/** 図の対象期間の選択肢: 前からの4つ＋前半戦・後半戦（561章）＋バイウィークの区間 */
export function isFigureRangeOption(option: FilterAxisOption): boolean {
  return FIGURE_BASE_RANGE_VALUES.includes(option.value) || HALF_VALUES.includes(option.value) || option.group === BIWEEK_GROUP;
}

/** 対象期間の選択欄の選択肢を図で選べるものに絞る（select 以外の軸はそのまま） */
export function figureRangeAxis(axis: FilterAxis): FilterAxis {
  return axis.kind === "select" && axis.id === "s.range" ? { ...axis, options: axis.options.filter(isFigureRangeOption) } : axis;
}

/**
 * 条件の行の「季＋対象期間」（「2026-27 直近5試合」）。バイウィークの区間を選んでいるときは、
 * 保存画像で区間名だけを見出しの下へ移せるよう、季と区間名を別のラベルにする
 */
export function figureScopeLabels(season: string, periodLabel: string | undefined, biweek: FigureBiweek): string[] {
  if (biweek.scopeExtra) return [season, biweek.scopeExtra];
  return [`${season} ${periodLabel ?? ""}`.trim()];
}

/** 保存画像の見出しの1行目の下に出す名前（選んでいる対象期間と場面。同じ言葉〔両方とも「直近5試合」など〕は1回だけ。どちらも無ければ undefined） */
export function figureScopeExtras(biweek: FigureBiweek, situationLabel?: string): string[] | undefined {
  const list = [...new Set([biweek.rangeLabel, situationLabel].filter((v): v is string => !!v))];
  return list.length > 0 ? list : undefined;
}
