// data/{season}/margin-timeline.json.gz（B.ONE は data/{season}/one/）を作る。形は shared/marginTimeline.ts。
// 使い方: npm run aggregate:margin-timeline -- --season 2026-27 [--category one]
import path from "node:path";
import { DATA_DIR, readAllGames, writeJsonIfChanged } from "./lib/storage.ts";
import { encodeMarginEvents, type MarginTimelineFile } from "../shared/marginTimeline.ts";

const argOf = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const season = argOf("--season");
if (!season) throw new Error("--season が必要です");
const one = argOf("--category") === "one";
const games = await readAllGames(season, one ? "one" : "premier");
const file: MarginTimelineFile = { version: 1, season, games: {} };
let missing = 0;
for (const g of games) {
  const encoded = encodeMarginEvents(g.raw?.PlayByPlays ?? []);
  if (encoded) file.games[g.scheduleKey] = encoded;
  else missing += 1;
}
await writeJsonIfChanged(path.join(DATA_DIR, season, ...(one ? ["one"] : []), "margin-timeline.json"), file as unknown as Record<string, unknown>, ["generatedAt"], false);
console.log(`${season}${one ? " B.ONE" : ""}: ${Object.keys(file.games).length}試合（得点の記録なし ${missing}）`);
