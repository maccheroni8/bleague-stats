// 図解・条件別順位表の「前半戦・後半戦」（DESIGN.md 561章）。判定は seasonHalves の1か所で、ここでは選んでいる対象期間に
// 「どの試合が前半戦か」の対応表を添えて返すだけ（集計の部品は applySituationalRange を通るので、そのまま効く）。
import { useMemo } from "react";
import type { SeasonGameTypeFilter } from "../../shared/gameType";
import type { League } from "./league";
import type { SeasonHalves } from "./seasonHalves";
import type { SituationalFilter } from "./situational";
import { useLeagueSituationalContext } from "./teamRankingData";
import { useDropUnavailableHalf } from "./useDropUnavailableHalf";

export function useHalfRange(
  season: string,
  league: League,
  urlFilter: SituationalFilter,
  setFilter: (next: SituationalFilter) => void,
  gameType: SeasonGameTypeFilter,
  /** false の間は読まない（歴代・通算など、対象期間を選べないとき） */
  enabled = true,
): { filter: SituationalFilter; halves: SeasonHalves | undefined; playoffOnly: boolean } {
  const halves = useLeagueSituationalContext(season, enabled, league).opponentRecords?.halves;
  const playoffOnly = gameType === "playoff";
  useDropUnavailableHalf(urlFilter, setFilter, halves, enabled && playoffOnly);
  const filter = useMemo<SituationalFilter>(
    () => (urlFilter.range.kind === "half" && halves ? { ...urlFilter, range: { ...urlFilter.range, byGame: halves.bySide } } : urlFilter),
    [urlFilter, halves],
  );
  return { filter, halves, playoffOnly };
}
