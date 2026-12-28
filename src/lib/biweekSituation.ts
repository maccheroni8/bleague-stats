// シチュエーション別の「バイウィーク」（設計書519章）。条件別順位表のバイウィークと同じ区切り・同じ呼び名・同じ判定。
// 区切りはリーグ全体の試合実施日の10日以上の空白（situational.ts の buildBiweekPeriods）で、材料も条件別順位表と同じ
// （そのシーズン・リーグの試合の概要＋結果だけの試合＋これからの試合の日付。設計書520章）。画面だけの部品（保存キーの対象外）。
import type { GameSummary } from "../../shared/types";
import type { ResultOnlyGameEntry } from "../../shared/resultOnlyGames";
import type { UpcomingGameEntry } from "../../shared/types";
import { pendingUpcomingGames } from "../../shared/pendingUpcoming";
import { resultOnlySummaries } from "./resultOnlyGames";
import { biweekPeriodNo, buildBiweekPeriods, matchesBiweekPeriod, type BiweekPeriod } from "./situational";

/** 区切りに使う日程（schedule.json のうち、結果だけの試合と、これからの試合） */
export interface BiweekScheduleInput {
  resultOnlyGames?: ResultOnlyGameEntry[] | null;
  upcomingGames?: readonly UpcomingGameEntry[] | null;
}

/**
 * 条件別順位表・図解の条件付きの勝率・シチュエーション別で共通の、バイウィークで区切った区間の一覧。
 * 材料は試合の概要＋結果だけの試合（終わった試合）と、これからの試合の日付（取り込み済みの予定の試合＋まだ終わっていない試合。設計書520章）。
 * これからの試合も合わせて10日以上の空白を探すので、今季の区間も次のバイウィークまでで区切れる。延期などで日程が変わると区切りも変わる。
 * 終わった季は予定の試合が無いので、終わった試合だけで区切ったときと同じになる
 */
export function leagueBiweekPeriods(
  summaries: readonly GameSummary[] | null | undefined,
  schedule: BiweekScheduleInput | null | undefined,
): BiweekPeriod[] {
  if (!summaries) return [];
  const extra = resultOnlySummaries(schedule?.resultOnlyGames ?? undefined, [...summaries]);
  const games = extra.length > 0 ? [...summaries, ...extra] : [...summaries];
  const scheduledDates = [
    ...pendingUpcomingGames(schedule?.upcomingGames ?? undefined, games).map((g) => g.date),
    ...summaries.filter((g) => !g.gameEndedFlg).map((g) => g.date),
  ];
  return buildBiweekPeriods(games, scheduledDates);
}

/** バイウィークの区間を「期間指定」（dateRange）の形にする。開幕から・シーズンの終わりまでは空の日付（ランキングの対象期間。設計書524章） */
export function biweekPeriodRange(period: BiweekPeriod): { kind: "dateRange"; start: string; end: string } {
  return { kind: "dateRange", start: period.start ?? "", end: period.end ?? "" };
}

/** 期間指定の開始日・終了日がちょうどバイウィークの区間と同じなら、その区間の番号。違えば -1 */
export function biweekPeriodIndexOfRange(
  range: { kind: string; start?: string; end?: string },
  periods: readonly BiweekPeriod[] | null | undefined,
): number {
  if (range.kind !== "dateRange" || !periods) return -1;
  return periods.findIndex((p) => (p.start ?? "") === (range.start ?? "") && (p.end ?? "") === (range.end ?? ""));
}

/** 選んでいる対象期間がバイウィークの区間ならその呼び名（保存画像の見出しの1行目の下の行に載せる。DESIGN.md 525章） */
export function biweekScopeLabel(range: { kind: string; start?: string; end?: string }, periods: readonly BiweekPeriod[] | null | undefined): string | undefined {
  const i = biweekPeriodIndexOfRange(range, periods);
  return i >= 0 ? periods![i]!.label : undefined;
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
      // キーは区間の番号（並びを変えても前の URL が同じ区間を指す。設計書533章）
      key: `p${biweekPeriodNo(period, index)}`,
      label: period.label,
      predicate: (g: T) => matchesBiweekPeriod(g, period),
    })),
  };
}
