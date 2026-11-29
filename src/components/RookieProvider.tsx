import { type ReactNode } from "react";
import { RookieContext, useRookieLookup } from "../lib/rookieFilter";
import { useLeague } from "../lib/league";

/**
 * ルーキーの導出データをアプリ全体で1回だけ読み、名前の右の印（RookieBadge）を出す画面に渡す（DESIGN.md 217-3章）。
 * B.ONE の画面では、B.ONE の台帳（shared/rookieLedger.ts）のルーキーに印を出す
 */
export function RookieProvider({ children }: { children: ReactNode }) {
  const league = useLeague();
  const isRookie = useRookieLookup(league);
  return <RookieContext.Provider value={isRookie}>{children}</RookieContext.Provider>;
}
