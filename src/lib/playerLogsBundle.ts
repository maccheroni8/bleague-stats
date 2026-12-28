// ランキング（個人・シーズン成績）が、多くの選手の試合ログを一度に読むときの読み方（DESIGN.md 582章）。
// 読む人数がそのシーズンの選手の3分の1以上なら、全選手を1つにまとめたファイル（playerLogsFile.ts。選手ごとのファイルの合計の約3割の大きさ）を1回だけ読む。
// それより少ないとき、まとめたファイルが読めない・版が違う・その選手が入っていないときは、今までどおり選手ごとに読む
import type { PlayerGameLog } from "../../shared/types";
import { fetchPlayerGameLogs, fetchPlayerLogsFile, mergePlayerLogs, type League } from "./data";
import { sourcePlayerIds } from "./playerIdAlias";
import { PLAYER_LOGS_VERSION, playerLogsReader } from "./playerLogsFile";

export type PlayerLogsReader = (playerId: string) => PlayerGameLog[] | null;

/** まとめたファイルを読む。読めない・版やシーズンが違うときは null（呼び出し側は選手ごとに読む） */
export async function loadPlayerLogsBundle(season: string, league: League): Promise<PlayerLogsReader | null> {
  try {
    const file = await fetchPlayerLogsFile(season, league);
    if (file.version !== PLAYER_LOGS_VERSION || file.season !== season || file.league !== league) return null;
    const read = playerLogsReader(file);
    return (playerId) => {
      const found = sourcePlayerIds(playerId).flatMap((id) => {
        const logs = read(id);
        return logs ? [logs] : [];
      });
      return found.length === 0 ? null : mergePlayerLogs(found);
    };
  } catch {
    return null;
  }
}

/** まとめたファイルを使うか（選手ごとに読むより、通信の量が少なくなる人数か） */
export const usesPlayerLogsBundle = (missing: number, playersInSeason: number): boolean => missing * 3 >= playersInSeason;

/** 選手ごとの試合ログ。reader があればそこから、無い・入っていない選手は選手ごとのファイルから。どちらも読めない選手は空 */
export function loadPlayerLogs(season: string, league: League, playerIds: readonly string[], reader: PlayerLogsReader | null): Promise<(readonly [string, PlayerGameLog[]])[]> {
  return Promise.all(
    playerIds.map(async (id) => {
      try {
        return [id, reader?.(id) ?? (await fetchPlayerGameLogs(season, id, league))] as const;
      } catch {
        return [id, [] as PlayerGameLog[]] as const;
      }
    }),
  );
}
