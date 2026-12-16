import { fetchPlayers, type League } from "./data";
import { lineupProfileMap, type LineupProfileMap } from "./lineupProfile";
import { useJsonData } from "./useJsonData";

/** 複数のシーズンの表（歴代・通算）で使う、シーズンごとの選手の年齢・身長。seasons が空なら読まない */
export function useLineupProfiles(seasons: readonly string[], league: League) {
  const key = seasons.join(",");
  return useJsonData<ReadonlyMap<string, LineupProfileMap>>(
    async () => new Map(await Promise.all(seasons.map(async (s) => [s, lineupProfileMap(await fetchPlayers(s, league), s)] as const))),
    [key, league],
  );
}
