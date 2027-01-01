// 画面専用（図解の Q別）。図解のチーム・選手の図で、区間（試合全体・1Q〜4Q・前半・後半・延長・クラッチタイム）を選べるようにする共通の部品。
// 値は全チームスタッツ・全選手スタッツ・ランキングの Q別と同じ関数（sumTeamPeriodTotals・buildPeriodFilteredRawTotals）で、ピリオド別の索引から出す。別の計算は作らない。
// URL は他のページと同じ `q`。書かなければ試合全体（古いリンク・保存した設定はそのまま試合全体で開く）。
import type { TeamGameLog } from "../../shared/types";
import { PLAYER_SEASON_PERIOD_PARAM } from "./urlFilterParams";
import { periodAxis, type FilterAxis } from "./filterAxes";
import { periodLabels, periodTitleHead, type PeriodTitleHead } from "./conditionLabels";
import { SEASON_PERIOD_OPTIONS, OVERTIME_MIN_GAMES, seasonPeriodOption, subsetEligibilityLabel, useSeasonPeriodSources, type SeasonPeriodSource } from "./seasonPeriod";
import type { PeriodRangeValue } from "./periodRange";
import { OVERTIME_MIN_TEAM_GAMES_FOR_RANKING, sumTeamPeriodTotals, useTeamPeriodSource, type TeamPeriodSource, type TeamPeriodValue } from "./teamPeriodTotals";
import { sumTeamGameLogs, type TeamTotals } from "./teamStatsColumns";
import type { League } from "./league";

/** 図解の区間の URL（`q`。ランキング・全チームスタッツ・全選手スタッツと同じ） */
export const FIGURE_PERIOD_PARAM = PLAYER_SEASON_PERIOD_PARAM;

/** 区間を選んでいるか（試合全体でない） */
export const figurePeriodActive = (period: PeriodRangeValue): boolean => period !== "all";

/** 延長・クラッチタイム（その区間に出た試合が基準以上の行だけを載せる区間） */
export const figurePeriodIsSubset = (period: PeriodRangeValue): boolean => period === "ot" || period === "clutch";

/** 図の上の「区間」の選択欄。選べない図・項目のときは理由を渡す（ほかのページと同じ名前・同じ選択肢） */
export function figurePeriodAxis(period: PeriodRangeValue, onChange: (v: PeriodRangeValue) => void, disabledReason?: string): FilterAxis {
  return periodAxis(period, onChange, SEASON_PERIOD_OPTIONS, { disabledReason });
}

/** サブタイトル・保存画像の条件に入れる区間（試合全体のときは書かない） */
export function figurePeriodLabels(period: PeriodRangeValue): string[] {
  return figurePeriodActive(period) ? periodLabels(seasonPeriodOption(period)) : [];
}

/** 図の見出しの頭に付ける区間（Q別・前後半。試合全体・クラッチタイムは付けない。設計書549章） */
export function figurePeriodHead(period: PeriodRangeValue): PeriodTitleHead | undefined {
  return figurePeriodActive(period) ? periodTitleHead(seasonPeriodOption(period)) : undefined;
}

/** 区間を選んだときだけチームのピリオド別の索引を読む（全チームスタッツと同じ）。読めなかったとき failed */
export function useFigureTeamPeriod(season: string, league: League, period: PeriodRangeValue): { source: TeamPeriodSource | null; loading: boolean; failed: boolean; retry: () => void; waiting: boolean } {
  const active = figurePeriodActive(period);
  const { source, loading, retry } = useTeamPeriodSource(season, active, league);
  return { source, loading, failed: active && !loading && !source, retry, waiting: active && !source };
}

/**
 * 1チームの試合ログ（試合区分・期間などで絞り終えたもの）から、図に使う試合と合計を出す。
 * 試合全体は今までどおり sumTeamGameLogs。区間を選んだときは全チームスタッツと同じ sumTeamPeriodTotals（区間の値がある試合だけ）。
 * 区間を選んでいて索引が無いときは null（呼び出し側は読み込み中・読めなかったを出す）
 */
export function figureTeamTotals(scoped: TeamGameLog[], period: PeriodRangeValue, source: TeamPeriodSource | null | undefined): { games: TeamGameLog[]; totals: TeamTotals } | null {
  if (!figurePeriodActive(period)) return { games: scoped, totals: sumTeamGameLogs(scoped) };
  if (!source) return null;
  return sumTeamPeriodTotals(source, scoped, period as TeamPeriodValue);
}

/** 延長・クラッチタイムの掲載基準（ランキングと同じ。区間の値のある試合が3試合以上のチームだけ） */
export function figureTeamMeetsPeriodMinimum(games: number, period: PeriodRangeValue): boolean {
  return !figurePeriodIsSubset(period) || games >= OVERTIME_MIN_TEAM_GAMES_FOR_RANKING;
}

/** 選手の延長・クラッチタイムの掲載基準（ランキングと同じ。出場率ではなく、区間に出た試合が3試合以上） */
export const FIGURE_PLAYER_SUBSET_MIN_GAMES = OVERTIME_MIN_GAMES;

export const FIGURE_TEAM_SUBSET_NOTE = `延長・クラッチタイムは、その区間の値がある試合が${OVERTIME_MIN_TEAM_GAMES_FOR_RANKING}試合以上のチームだけを載せています。`;

/** 選手の図: 区間を選んだときだけ、選手・チームのピリオド別の索引を読む（全選手スタッツ・ランキングと同じ）。読めなかったとき failed */
export function useFigurePlayerPeriod(season: string, league: League, period: PeriodRangeValue): { source: SeasonPeriodSource | null; loading: boolean; failed: boolean; retry: () => void; waiting: boolean } {
  const active = figurePeriodActive(period);
  const { sources, loading, failedSeasons, retry } = useSeasonPeriodSources([season], active, league);
  const source = sources.get(season) ?? null;
  return { source, loading: active && loading && !source, failed: active && failedSeasons.length > 0, retry, waiting: active && !source };
}

export const FIGURE_PLAYER_SUBSET_NOTE = `延長・クラッチタイムは、出場率ではなく、その区間に出た試合が${OVERTIME_MIN_GAMES}試合以上の選手だけを載せています。`;
export const FIGURE_PLAYER_SUBSET_RATIO_REASON = `延長・クラッチタイムは、出場率ではなく、その区間に出た試合が${OVERTIME_MIN_GAMES}試合以上の選手が対象です（出場率の基準は使いません）。`;
/** 選手の図で区間を選んでいるとき、試合全体の記録でしか出せない項目の理由 */
export const FIGURE_PLAYER_ALL_GAME_ONLY_REASON = (label: string) => `「${label}」は試合全体の記録でしか出せないため、区間（Q別・前後半・延長・クラッチタイム）は選べません。`;
/** 選手の図で区間を選んでいるとき、TF1・TF2・FLAG・DISR を出せない理由（DESIGN.md 604章） */
export const FIGURE_PLAYER_PERIOD_FOUL_REASON = (label: string) => `「${label}」は、選手の区間（Q別・前後半・延長・クラッチタイム）の記録に区分ごとの数が無いため出せません。`;

/** 選手の図の掲載基準の表示。延長・クラッチタイムは出場率の代わりに「区間に出た試合が3試合以上」 */
export function figurePlayerEligibilityLabels(period: PeriodRangeValue, ratioLabels: string[]): string[] {
  const subset = subsetEligibilityLabel(period);
  return subset ? [subset] : ratioLabels;
}
/** 掲載基準の欄を、延長・クラッチタイムのとき使えなくする（理由つき） */
export function withSubsetRatioReason(axis: FilterAxis, period: PeriodRangeValue): FilterAxis {
  return figurePeriodIsSubset(period) ? { ...axis, disabledReason: FIGURE_PLAYER_SUBSET_RATIO_REASON } : axis;
}
