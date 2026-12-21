// 区間ごとの勝ち負け（その区間だけの得点を、自チームと相手で比べて「上回った／同点／下回った」）。
// 全チームスタッツの「シチュエーション別勝敗」で使う。チーム詳細の「Q別・延長リード状況」など、別の画面から使ってもよい
// （値の出どころは Periods タブと同じ gamePeriodPair。累計で比べる「Q終了時点のリード」は situationalRecords.ts の leadStatusFromLog）。
// 画面だけの部品（保存キーの対象外）。
import { leadStatus, LEAD_LABELS, type Lead } from "./situationalRecords";
import { gamePeriodPair, PERIOD_SCORING_KEYS, PERIOD_SCORING_LABELS, type PeriodScoringKey } from "./teamPeriodScoring";

/** 区間の並び（1Q〜4Q・前半・後半・延長）。ラベルは「1Q」「前半」「OT」 */
export const PERIOD_RESULT_KEYS: readonly PeriodScoringKey[] = PERIOD_SCORING_KEYS;
export const PERIOD_RESULT_LABELS: Record<PeriodScoringKey, string> = PERIOD_SCORING_LABELS;
export const PERIOD_RESULT_STATUS_LABELS: Record<Lead, string> = { lead: "上回った", tie: "同点", behind: "下回った" };
/** 見出し・ファイル名で区間名のあとに付ける言い方（「1Qで相手を上回った試合」） */
export const PERIOD_RESULT_TITLE_SUFFIX: Record<Lead, string> = { lead: "で相手を上回った試合", tie: "が同点の試合", behind: "で相手を下回った試合" };
export { LEAD_LABELS };

/**
 * その試合のその区間の勝ち負け。区間の得点がそろわない試合（前後半5分の特別な試合・公式のクォーター別得点が欠けて補えなかった試合）と、
 * 延長の無い試合の延長は undefined（どの行にも入れない）
 */
export function periodResultOf(g: Parameters<typeof gamePeriodPair>[0], key: PeriodScoringKey): Lead | undefined {
  const pair = gamePeriodPair(g, key);
  return pair ? leadStatus(pair.own, pair.opp) : undefined;
}

export function matchesPeriodResult(g: Parameters<typeof periodResultOf>[0], key: PeriodScoringKey, status: Lead): boolean {
  return periodResultOf(g, key) === status;
}
