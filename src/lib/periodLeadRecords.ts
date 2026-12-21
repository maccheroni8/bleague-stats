// チーム詳細 概要タブ「区間ごとの得点 上回り／下回り」（「Q別・延長リード状況」とは別の表）の、期間ごとの得点が相手を上回った／同点／下回った試合の勝敗（設計書550章）。
// 期間は 1Q〜4Q（10分）・前半・後半（20分）・延長。値は試合ログの periodPoints から出す（teamPeriodScoring.ts の gamePeriodPair。生データは読まない）。
// 試合割合の分母は「その期間の値がある試合」（延長は延長のあった試合）。値の無い試合（前後半5分の特別な試合・欠けた区間）は分母に入れない。
// 延長は「同点」にならない（延長の得点差＝最終の点差）ので、延長の同点の行は出さない。画面だけの部品（保存キーの対象外）。
import type { TeamGameLog } from "../../shared/types";
import { PERIOD_SCORING_KEYS, type PeriodScoringKey } from "./teamPeriodScoring";
import type { Lead } from "./situationalRecords";
import { periodResultOf } from "./periodResult";

export const PERIOD_LEAD_LABELS: Record<PeriodScoringKey, string> = {
  q1: "1Q（10分）",
  q2: "2Q（10分）",
  q3: "3Q（10分）",
  q4: "4Q（10分）",
  h1: "前半（20分）",
  h2: "後半（20分）",
  ot: "延長",
};

export const PERIOD_LEAD_ROW_LABELS: Record<Lead, string> = { lead: "上回った試合", tie: "同点の試合", behind: "下回った試合" };

export interface PeriodLeadRow {
  key: string;
  label: string;
  games: number;
  wins: number;
  losses: number;
  winPct: number;
  gameShare: number;
}

export interface PeriodLeadGroup {
  key: string;
  label: string;
  /** 見出し行に添える試合数の説明 */
  note: string;
  rows: PeriodLeadRow[];
}

/** 期間ごとのグループ。値のある試合が1つも無い期間は出さない。行は試合が1つ以上ある状態だけ（今の表と同じ） */
export function buildPeriodLeadGroups(logs: readonly TeamGameLog[]): PeriodLeadGroup[] {
  const groups: PeriodLeadGroup[] = [];
  for (const k of PERIOD_SCORING_KEYS) {
    const withValue: { lead: Lead; win: boolean }[] = [];
    for (const g of logs) {
      // 区間ごとの勝ち負けの判定は periodResult.ts の1か所（全チームスタッツのシチュエーション別勝敗タブと同じ）
      const lead = periodResultOf(g, k);
      if (lead) withValue.push({ lead, win: g.win });
    }
    if (withValue.length === 0) continue;
    const statuses: Lead[] = k === "ot" ? ["lead", "behind"] : ["lead", "tie", "behind"];
    const rows: PeriodLeadRow[] = [];
    for (const s of statuses) {
      const matched = withValue.filter((x) => x.lead === s);
      if (matched.length === 0) continue;
      const wins = matched.filter((x) => x.win).length;
      rows.push({
        key: `${k}_${s}`,
        label: PERIOD_LEAD_ROW_LABELS[s],
        games: matched.length,
        wins,
        losses: matched.length - wins,
        winPct: wins / matched.length,
        gameShare: matched.length / withValue.length,
      });
    }
    groups.push({
      key: `periodLead_${k}`,
      label: PERIOD_LEAD_LABELS[k] ?? k,
      note: k === "ot" ? `延長のあった${withValue.length}試合（全${logs.length}試合）` : `${withValue.length}試合`,
      rows,
    });
  }
  return groups;
}
