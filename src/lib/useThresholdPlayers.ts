// 達成記録の「選手の条件」が読むデータ（条件を選んでいるときだけ。DESIGN.md 573章）。シーズンの表はそのシーズンの選手一覧（シーズン成績ランキングと同じ）、
// 全シーズンの表は選手マスタ（今の登録の値）。キャリアの条件を使うときだけ経歴も読む
import { useCallback, useState } from "react";
import { fetchPlayerCareers, fetchPlayers, fetchPlayersMaster } from "./data";
import type { League } from "./league";
import type { ThresholdPlayer } from "./thresholdPlayerConditions";
import { useJsonData } from "./useJsonData";
import type { PlayerCareerCounts } from "../../shared/types";

export function useThresholdPlayers(
  enabled: boolean,
  opts: { allTime: boolean; season: string; league: League; careers: boolean },
): { players: ReadonlyMap<string, ThresholdPlayer> | null; loading: boolean; error: string | null; retry: () => void } {
  const { allTime, season, league, careers } = opts;
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const { data, loading, error } = useJsonData(
    async () => {
      if (!enabled) return null;
      const [list, file] = await Promise.all([allTime ? fetchPlayersMaster() : fetchPlayers(season, league), careers ? fetchPlayerCareers(league) : null]);
      const careerOf = new Map<string, PlayerCareerCounts>();
      // 全シーズンの表: 最後に登録していたシーズンまでの累計（古い順に上書き）
      for (const s of file ? (allTime ? Object.keys(file.seasons).sort() : [season]) : []) for (const [id, c] of Object.entries(file!.seasons[s] ?? {})) careerOf.set(id, c);
      return new Map<string, ThresholdPlayer>(list.map((p) => [p.playerId, { profile: p, career: careerOf.get(p.playerId) }]));
    },
    [enabled, allTime, season, league, careers, attempt],
    { discardStale: true },
  );
  return {
    players: enabled ? data : null,
    loading: enabled && loading,
    error: enabled && error ? `選手の身長・年齢などを読み込めませんでした（${error}）` : null,
    retry,
  };
}
