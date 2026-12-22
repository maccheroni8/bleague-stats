import { useEffect } from "react";
import type { SeasonHalves } from "./seasonHalves";
import type { SituationalFilter } from "./situational";

/**
 * 前半戦・後半戦を選べなくなったら「シーズン全体」に戻す（561章）。
 * ポストシーズンだけを選んだとき、または後半戦に入ったチームの無いシーズンで後半戦を選んでいるとき。
 * halves が読めていない間は、後半戦の有無を判定しない
 */
export function useDropUnavailableHalf(
  filter: SituationalFilter,
  setFilter: (next: SituationalFilter) => void,
  halves: SeasonHalves | undefined,
  playoffOnly: boolean,
): void {
  const half = filter.range.kind === "half" ? filter.range.half : null;
  const drop = half !== null && (playoffOnly || (half === 2 && halves !== undefined && halves.secondHalfTeamIds.size === 0));
  useEffect(() => {
    if (drop) setFilter({ ...filter, range: { kind: "all" } });
    // filter・setFilter は呼び出しごとに変わるので、戻すかどうかだけで動かす
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drop]);
}
