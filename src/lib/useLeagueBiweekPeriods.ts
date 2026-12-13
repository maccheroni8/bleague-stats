// ランキング（シーズン成績）の対象期間に出す、バイウィークで区切った区間（設計書524章）。
// 区切り・呼び名は条件別順位表・シチュエーション別と同じ leagueBiweekPeriods（材料も同じ。試合の概要＋日程）。画面だけの部品（保存キーの対象外）。
import { useMemo } from "react";
import type { League } from "./league";
import { fetchGameSummaries, fetchSchedule } from "./data";
import { useJsonData } from "./useJsonData";
import { leagueBiweekPeriods } from "./biweekSituation";
import type { BiweekPeriod } from "./situational";

/** enabled が false のときは読まない（歴代など、対象期間を選べないとき） */
export function useLeagueBiweekPeriods(season: string, league: League, enabled = true): BiweekPeriod[] {
  const { data: summaries } = useJsonData(
    () => (enabled ? fetchGameSummaries(season, league).catch(() => null) : Promise.resolve(null)),
    [season, league, enabled],
    { discardStale: true },
  );
  const { data: schedule } = useJsonData(
    () => (enabled ? fetchSchedule(season, league).catch(() => null) : Promise.resolve(null)),
    [season, league, enabled],
    { discardStale: true },
  );
  return useMemo(() => leagueBiweekPeriods(summaries, schedule), [summaries, schedule]);
}
