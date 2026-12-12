// シチュエーション別の「バイウィーク」（設計書519章）。条件別順位表のバイウィークと同じ区切り・同じ呼び名・同じ判定。
// 区切りはリーグ全体の試合実施日の10日以上の空白（situational.ts の buildBiweekPeriods）で、材料も条件別順位表と同じ
// （そのシーズン・リーグの試合の概要＋結果だけの試合）。画面だけの部品（保存キーの対象外）。
import type { GameSummary } from "../../shared/types";
import type { ResultOnlyGameEntry } from "../../shared/resultOnlyGames";
import { resultOnlySummaries } from "./resultOnlyGames";
import { buildBiweekPeriods, matchesBiweekPeriod, type BiweekPeriod } from "./situational";

/** 条件別順位表と同じ材料（試合の概要＋結果だけの試合）から作った、バイウィークで区切った区間の一覧 */
export function leagueBiweekPeriods(
  summaries: GameSummary[] | null | undefined,
  resultOnlyGames: ResultOnlyGameEntry[] | null | undefined,
): BiweekPeriod[] {
  if (!summaries) return [];
  const extra = resultOnlySummaries(resultOnlyGames ?? undefined, summaries);
  return buildBiweekPeriods(extra.length > 0 ? [...summaries, ...extra] : summaries);
}

export const BIWEEK_GROUP_KEY = "biweek";
export const BIWEEK_GROUP_LABEL = "バイウィーク";

/** シチュエーション別の「バイウィーク」のグループ。区間が無いシーズンは行が無い（グループごと出ない） */
export function biweekSituationGroup<T extends { date: string }>(
  periods: readonly BiweekPeriod[] | undefined,
): { key: string; label: string; rows: { key: string; label: string; predicate: (g: T) => boolean }[] } {
  return {
    key: BIWEEK_GROUP_KEY,
    label: BIWEEK_GROUP_LABEL,
    rows: (periods ?? []).map((period, index) => ({
      key: `p${index}`,
      label: period.label,
      predicate: (g: T) => matchesBiweekPeriod(g, period),
    })),
  };
}
