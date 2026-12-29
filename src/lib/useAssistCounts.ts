// アシストペアの「アシスト数」のファイル（assistCountsFile.ts）を、項目でアシスト数を選んだときだけ読み、試合ごとの行と索引（useAssistPairData）に添える。画面だけの部品（保存キーの対象外）
import { useMemo } from "react";
import { ASSIST_COUNTS_VERSION, type AssistCountsFile } from "./assistCountsFile";
import type { PairSeasonData } from "./clutchQuery";
import { fetchAssistCounts } from "./data";
import { leagueCacheKey, type League } from "./league";
import { useJsonData } from "./useJsonData";

const cache = new Map<string, Promise<AssistCountsFile>>();
function loadAssistCounts(season: string, league: League): Promise<AssistCountsFile> {
  const key = leagueCacheKey(season, league);
  let p = cache.get(key);
  if (!p) {
    p = fetchAssistCounts(season, league).then((f) => {
      if (f?.version !== ASSIST_COUNTS_VERSION || !f.rows) throw new Error(`${season}のアシスト数のデータを読み込めませんでした`);
      return f;
    });
    // 失敗は覚えず、次に選んだときに読み直す
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

export function useAssistCounts(data: PairSeasonData[] | null, league: League, enabled: boolean): { data: PairSeasonData[] | null; loading: boolean; error: string | null } {
  const seasons = data?.map((d) => d.index.season).join(",") ?? "";
  const { data: files, error } = useJsonData(
    () => (enabled && seasons ? Promise.all(seasons.split(",").map((s) => loadAssistCounts(s, league))) : Promise.resolve(null)),
    [enabled, seasons, league],
    { discardStale: true },
  );
  const merged = useMemo(() => {
    if (!enabled) return data;
    if (!data || !files || files.length !== data.length) return null;
    return data.map((d, i) => ({ ...d, counts: files[i]! }));
  }, [enabled, data, files]);
  return { data: merged, loading: enabled && !merged && !error, error: enabled ? error : null };
}
