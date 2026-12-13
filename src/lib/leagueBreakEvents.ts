// バイウィークの区切りのうち、天皇杯・オールスターでリーグ戦が空いているだけの空白を見分けるための日程（設計書523章。EASL・中止の大会は台帳 leagueBreakLedger.ts）。
// 10日以上の空白（findBiweekGaps）の中にここの試合の日が入っていれば、その区切りは本来のバイウィーク（代表活動の期間）ではなく、
// オールスター（両方入っていればオールスター）か天皇杯の区切りとして呼び名を変え、前後の本来のバイウィークで区切った「またぐ区間」も足す。
// 日付は日本時間の YYYY-MM-DD。開催された試合の日だけ（中止になった大会の週・ここに無い大会は台帳 leagueBreakLedger.ts に書き、そちらを優先する）。画面だけの部品（保存キーの対象外）。
// オールスターは手元の試合の生データ（オールスターの試合）の日付、天皇杯は大会の発表・報道の日程（523章に出典）。
// 新しい季は年間スケジュールの大会日程（手で更新している大会の日程の台帳）と同じ日付をここにも足す。

import { LEAGUE_BREAK_LEDGER, type LeagueBreakLedgerEntry, type LedgerBreakKind } from "./leagueBreakLedger";

export type LeagueBreakKind = "allstar" | "cup";

export interface LeagueBreakEvent {
  kind: LeagueBreakKind;
  /** 最初の日（含む） */
  start: string;
  /** 最後の日（含む） */
  end: string;
}

export const LEAGUE_BREAK_EVENTS: readonly LeagueBreakEvent[] = [
  // 2016-17
  { kind: "allstar", start: "2017-01-15", end: "2017-01-15" },
  // 2017-18
  { kind: "allstar", start: "2018-01-14", end: "2018-01-14" },
  // 2018-19（天皇杯ファイナルラウンド 1/10〜13。オールスター 1/19 は空白の外）
  { kind: "cup", start: "2019-01-10", end: "2019-01-13" },
  { kind: "allstar", start: "2019-01-19", end: "2019-01-19" },
  // 2019-20（天皇杯ファイナルラウンド 1/9〜12。オールスター 1/18 は空白の外）
  { kind: "cup", start: "2020-01-09", end: "2020-01-12" },
  { kind: "allstar", start: "2020-01-18", end: "2020-01-18" },
  // 2020-21（天皇杯 準々決勝 1/13・準決勝 3/12・決勝 3/13。オールスター〔1/15〜16 予定〕は中止なので台帳 leagueBreakLedger.ts の側）
  { kind: "cup", start: "2021-01-13", end: "2021-01-13" },
  { kind: "cup", start: "2021-03-12", end: "2021-03-13" },
  // 2021-22（天皇杯 準々決勝 1/5・延期分 1/19・準決勝 2/9。オールスター〔1/14〜15 予定〕は中止なので台帳 leagueBreakLedger.ts の側）
  { kind: "cup", start: "2022-01-05", end: "2022-01-05" },
  { kind: "cup", start: "2022-01-19", end: "2022-01-19" },
  { kind: "cup", start: "2022-02-09", end: "2022-02-09" },
  // 2022-23
  { kind: "allstar", start: "2023-01-13", end: "2023-01-14" },
  // 2023-24（天皇杯 決勝 3/16）
  { kind: "allstar", start: "2024-01-13", end: "2024-01-14" },
  { kind: "cup", start: "2024-03-16", end: "2024-03-16" },
  // 2024-25
  { kind: "allstar", start: "2025-01-18", end: "2025-01-19" },
  // 2025-26（天皇杯ファイナルラウンド 1/6〜12）
  { kind: "cup", start: "2026-01-06", end: "2026-01-12" },
  { kind: "allstar", start: "2026-01-16", end: "2026-01-18" },
  // 2026-27（年間スケジュールの大会日程と同じ）
  { kind: "cup", start: "2027-01-05", end: "2027-01-11" },
  { kind: "allstar", start: "2027-01-15", end: "2027-01-17" },
];

/**
 * 空白（before の翌日〜after の前日）の区切りの呼び名の種類。
 * 先に手で書く台帳（leagueBreakLedger.ts。中止の大会・サイトに日程が無い大会）を見て、入っていればそれを使う。
 * 無ければここの試合の日付で、オールスターが入っていればオールスター、天皇杯だけなら天皇杯。どれも無ければ null（本来のバイウィーク）
 */
export function breakKindInGap(
  before: string,
  after: string,
  events: readonly LeagueBreakEvent[] = LEAGUE_BREAK_EVENTS,
  ledger: readonly LeagueBreakLedgerEntry[] = LEAGUE_BREAK_LEDGER,
): BreakKind | null {
  const fromLedger = ledger.filter((e) => e.end > before && e.start < after);
  for (const kind of ["allstar", "easl", "cup"] as const) if (fromLedger.some((e) => e.kind === kind)) return kind;
  const inside = events.filter((e) => e.end > before && e.start < after);
  if (inside.some((e) => e.kind === "allstar")) return "allstar";
  if (inside.some((e) => e.kind === "cup")) return "cup";
  return null;
}

/** 区切りの呼び名の種類（台帳の EASL を含む） */
export type BreakKind = LeagueBreakKind | LedgerBreakKind;

export const LEAGUE_BREAK_LABELS: Record<BreakKind, string> = { allstar: "オールスター", cup: "天皇杯", easl: "EASL" };
