// 1シーズン・1リーグの全選手の試合ログを1つにまとめたファイル（data/parts/player-logs/{season}.json.gz。B.ONE は data/one/parts/…）の形と置き場所（DESIGN.md 582章）。
// 元は選手ごとの試合ログ（data/{season}/player-games/）で、公開用のビルドと確認用サーバー（vite.config.ts）が毎回作る（scripts/lib/playerLogsBuild.ts）。
// data/ には書かないので、導出データの仕分け・保存キーに関係しない。画面（src/lib/playerLogsBundle.ts）とビルドの両方が読むので、ここには画面の部品を import しない
import type { PlayerGameLog } from "../../shared/types.ts";

export const PLAYER_LOGS_VERSION = 1;

/**
 * 項目ごとに全選手・全試合の値を並べた形（同じ種類の値が続くので、選手ごとのファイルの合計の約3割の大きさになる）。
 * 元に戻すと、値・項目の有無・項目の並びまで選手ごとのファイルと同じになる
 */
export interface PlayerLogsFile {
  version: number;
  season: string;
  league: "premier" | "one";
  /** ファイルの選手ID と、その選手の試合数。行はこの順に続けて並ぶ */
  players: [string, number][];
  /** 1試合の行が持つ項目の名前の組み合わせ（行によって、持っていない項目がある） */
  shapes: string[][];
  /** 行ごとの、shapes の番号 */
  shapeOf: number[];
  /** 項目 → 行ごとの値（その項目を持たない行は null。持っているかは shapes で決める） */
  columns: Record<string, unknown[]>;
}

export const playerLogsPath = (season: string, league: "premier" | "one"): string => `${league === "one" ? "one/" : ""}parts/player-logs/${season}.json`;

export function encodePlayerLogs(season: string, league: "premier" | "one", entries: readonly (readonly [string, readonly PlayerGameLog[]])[]): PlayerLogsFile {
  const rows = entries.flatMap(([, logs]) => logs as readonly unknown[] as readonly Record<string, unknown>[]);
  const shapeIndex = new Map<string, number>();
  const shapes: string[][] = [];
  const shapeOf = rows.map((row) => {
    const keys = Object.keys(row);
    const name = JSON.stringify(keys);
    let i = shapeIndex.get(name);
    if (i === undefined) {
      i = shapes.push(keys) - 1;
      shapeIndex.set(name, i);
    }
    return i;
  });
  const columns: Record<string, unknown[]> = {};
  for (const key of new Set(shapes.flat())) columns[key] = rows.map((row) => row[key] ?? null);
  return { version: PLAYER_LOGS_VERSION, season, league, players: entries.map(([id, logs]) => [id, logs.length]), shapes, shapeOf, columns };
}

/** 選手ID → その選手の試合ログ（求められた選手の分だけ元に戻す）。ファイルに居ない選手は null */
export function playerLogsReader(file: PlayerLogsFile): (playerId: string) => PlayerGameLog[] | null {
  const range = new Map<string, [number, number]>();
  let start = 0;
  for (const [id, count] of file.players) {
    range.set(id, [start, start + count]);
    start += count;
  }
  if (start !== file.shapeOf.length) throw new Error("まとめた試合ログの行の数が合いません");
  return (playerId) => {
    const at = range.get(playerId);
    if (!at) return null;
    const out: PlayerGameLog[] = [];
    for (let i = at[0]; i < at[1]; i++) {
      const row: Record<string, unknown> = {};
      for (const key of file.shapes[file.shapeOf[i]!]!) row[key] = file.columns[key]![i];
      out.push(row as unknown as PlayerGameLog);
    }
    return out;
  };
}
