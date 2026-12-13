// リーグ戦が休みになる特別な期間の台帳（設計書523章）。手で書く。
// 天皇杯・オールスター・EASL の試合で見つけられない休み（中止になった大会の週、サイトに日程が入っていない大会など）を補う。
// バイウィークの区切りの判定では、ここに書いた期間をいちばん先に使う（leagueBreakEvents.ts の breakKindInGap）。
// 新しい季で同じことがあれば、1行足すだけでよい。外のカレンダー（FIBA など）は読みにいかない。画面だけの部品（保存キーの対象外）。
// 日付は日本時間の YYYY-MM-DD（start・end を含む）。判定は日付で行う（その日を含む10日以上の空白の区切りの呼び名が kind になる）。
// league は記録のため（その期間にリーグ戦が休みになったリーグ。premier＝B1・B.PREMIER、one＝B2・B.ONE、all＝両方）。

export type LedgerBreakKind = "allstar" | "cup" | "easl";

export interface LeagueBreakLedgerEntry {
  /** 季（例 "2020-21"） */
  season: string;
  league: "premier" | "one" | "all";
  kind: LedgerBreakKind;
  start: string;
  end: string;
  /** 理由・根拠 */
  reason: string;
}

export const LEAGUE_BREAK_LEDGER: readonly LeagueBreakLedgerEntry[] = [
  {
    season: "2020-21",
    league: "all",
    kind: "allstar",
    start: "2021-01-15",
    end: "2021-01-16",
    reason: "オールスター（中止）。予定されていた週はリーグ戦が組まれていなかった（ユーザー指定）",
  },
  {
    season: "2021-22",
    league: "all",
    kind: "allstar",
    start: "2022-01-14",
    end: "2022-01-15",
    reason: "オールスター（中止）。予定されていた週はリーグ戦が組まれていなかった（ユーザー指定）",
  },
  {
    season: "2025-26",
    league: "premier",
    kind: "easl",
    start: "2026-03-18",
    end: "2026-03-22",
    reason:
      "EASL Finals（マカオ。準々決勝 3/18・準決勝 3/20・3位決定戦と決勝 3/22。EASL 公式 2026-02-25 のお知らせ）。日本の3チームが出場し、B1 のリーグ戦が休み（ユーザー指定）",
  },
];
