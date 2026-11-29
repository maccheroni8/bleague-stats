import { type ReactNode } from "react";
import { RookieContext, YouthContext, useRookieLookup } from "../lib/rookieFilter";
import { useLeague } from "../lib/league";

/**
 * ルーキー・ユース育成特別枠の導出データをアプリ全体で1回ずつ読み、名前の右の印（RookieBadge・YouthBadge）を出す画面に渡す（DESIGN.md 217-3章・486章）。
 * B.ONE の画面では、B.ONE の台帳（shared/rookieLedger.ts）の選手に印を出す
 */
export function RookieProvider({ children }: { children: ReactNode }) {
  const league = useLeague();
  const isRookie = useRookieLookup(league, "rookie");
  const isYouth = useRookieLookup(league, "youth");
  return (
    <RookieContext.Provider value={isRookie}>
      <YouthContext.Provider value={isYouth}>{children}</YouthContext.Provider>
    </RookieContext.Provider>
  );
}
