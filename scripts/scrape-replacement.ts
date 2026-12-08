// 入替戦（B1・B2入替戦、B2・B3入替戦）の試合を取得して、取り込み保留の置き場所 data/{season}/replacement/games/ に保存する（DESIGN.md 506-9章）。
//
// 入替戦はレギュラーシーズンの成績に入れない（B1 の CS と同じ扱い）。どのリーグの記録として数えるか（B1・B2入替戦は両リーグにまたがる）が決まるまでは、
// 集計（aggregate.ts など）が読む data/{season}/games/・data/{season}/one/games/ には置かず、ここに分けて置く。
// 置き場所は元データ（A）として残すが、保存キーには含めない（scripts/lib/dataLayout.ts の SEASON_HELD_RAW_ENTRIES）。
//
// 使い方: node --experimental-strip-types scripts/scrape-replacement.ts --season 2018-19
//         node --experimental-strip-types scripts/scrape-replacement.ts --season 2016-17 --keys 1310,1311
//         （--keys: 日程の問い合わせで出ない試合〔2016-17 の B1残留プレーオフ。大会の event 番号が分からない〕を、試合番号を指定して取る。
//          試合の無い番号は no-data で何も書かない。DESIGN.md 506-12章）
// 日程の問い合わせ: tab=1（B1）の event=11（B1・B2入替戦）、tab=2（B2）の event=11 と event=17（B2・B3入替戦）。同じ試合は1回だけ取る。
// 問い合わせは scrape-schedule.ts・scrape-boxscore.ts と同じ間隔を空けた直列（createThrottledFetch）。

import type { Category } from "../shared/types.ts";
import { scrapeAndSaveGame } from "./scrape-boxscore.ts";
import { scrapeSeasonScheduleWithCancelled } from "./scrape-schedule.ts";

/** 取り込み保留の入替戦の置き場所のカテゴリ名（data/{season}/replacement/）。集計のカテゴリ（premier・one）ではない */
export const REPLACEMENT_HOLD_DIR = "replacement";

const QUERIES: { tab: number; events: number[] }[] = [
  { tab: 1, events: [11] },
  { tab: 2, events: [11, 17] },
];

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const i = args.indexOf("--season");
  const season = i !== -1 ? args[i + 1] : undefined;
  if (!season || !/^\d{4}-\d{2}$/.test(season)) throw new Error("--season 2018-19 の形で指定してください");

  const keysIndex = args.indexOf("--keys");
  if (keysIndex !== -1) {
    const given = (args[keysIndex + 1] ?? "").split(",").filter((k) => /^\d+$/.test(k));
    if (given.length === 0) throw new Error("--keys 1310,1311 の形で指定してください");
    for (const key of given) {
      const result = await scrapeAndSaveGame(key, REPLACEMENT_HOLD_DIR as Category);
      console.log(`[replacement ${season}] ${key}: ${result.outcome}${"season" in result && result.season ? ` (${result.season})` : ""}`);
      if ("season" in result && result.season && result.season !== season) console.warn(`  ⚠ ${key} は ${result.season} の試合`);
    }
    return;
  }

  const keys = new Set<string>();
  const cancelled = new Set<string>();
  for (const q of QUERIES) {
    const r = await scrapeSeasonScheduleWithCancelled(season, q.events, q.tab);
    for (const k of r.keys) keys.add(k);
    for (const k of r.cancelledKeys) cancelled.add(k);
    if (r.forfeits.length > 0) console.log(`[replacement ${season}] 不戦 ${r.forfeits.length}件（tab=${q.tab}）`);
  }
  console.log(`[replacement ${season}] 試合 ${keys.size}件${cancelled.size > 0 ? ` ／ 中止 ${[...cancelled].join(",")}` : ""}`);

  for (const key of [...keys].sort()) {
    const result = await scrapeAndSaveGame(key, REPLACEMENT_HOLD_DIR as Category);
    console.log(`[replacement ${season}] ${key}: ${result.outcome}${"season" in result && result.season ? ` (${result.season})` : ""}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
