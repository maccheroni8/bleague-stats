// 全選手の試合ログを1つにまとめたファイル（形は src/lib/playerLogsFile.ts）を、選手ごとの試合ログ（data/{season}/player-games/）から作る（DESIGN.md 582章）。
// 呼ぶのは vite.config.ts（公開用のビルドと確認用サーバー）と検証だけで、導出データの作成（scripts/build-data.ts）からは読まれない＝保存キーの対象外
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import type { PlayerGameLog } from "../../shared/types.ts";
import { encodePlayerLogs, type PlayerLogsFile } from "../../src/lib/playerLogsFile.ts";

type League = "premier" | "one";
const logsDir = (dataDir: string, season: string, league: League) => join(dataDir, season, ...(league === "one" ? ["one"] : []), "player-games");

/** 選手ごとの試合ログがあるシーズンとリーグ */
export function playerLogsTargets(dataDir: string): { season: string; league: League }[] {
  return readdirSync(dataDir)
    .filter((d) => /^\d{4}-\d{2}$/.test(d))
    .sort()
    .flatMap((season) => (["premier", "one"] as const).filter((league) => existsSync(logsDir(dataDir, season, league))).map((league) => ({ season, league })));
}

export function readPlayerLogs(dataDir: string, season: string, league: League): [string, PlayerGameLog[]][] {
  const dir = logsDir(dataDir, season, league);
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json.gz"))
    .sort()
    .map((f) => [f.slice(0, -".json.gz".length), JSON.parse(gunzipSync(readFileSync(join(dir, f))).toString("utf8")) as PlayerGameLog[]]);
}

export function buildPlayerLogs(dataDir: string, season: string, league: League): PlayerLogsFile {
  return encodePlayerLogs(season, league, readPlayerLogs(dataDir, season, league));
}
