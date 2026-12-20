// シーズンの最終戦が終わった夜に、今の名簿（data/current-roster.json）をリーグごとに data/final-rosters.json へ写して固定する（DESIGN.md 547-2章）。
// 図解の年齢分布の「退団した選手」は、固定した名簿があればそれを使う（シーズン終了後に契約満了で名簿から消えた選手・9月1日の来季の名簿への置き換えの影響を受けない）。
//
// - 夜間実行の名簿の取得（scrape-roster.ts）のあとに動かす。リーグごとに「ポストシーズンの試合がある・開催予定の試合が残っていない・
//   取り込んだ試合がすべて終了している」の3つがそろった最初の夜に写す
// - 固定した名簿は上書きしない。ただし、固定したときの最後の試合の日より新しい試合が載った（日程の公開が遅れて早く写した）ときは、
//   またそろった夜に写し直す
// - 名簿のシーズンが違う・そのリーグの行が1つも無いときは写さない
// - 集計は読まない元データ（保存キーの対象外のファイル。dataLayout.ts の GLOBAL_RAW_ENTRIES）
//
// 使い方:
//   node --experimental-strip-types scripts/freeze-final-roster.ts --season 2026-27 [--dry-run]
import path from "node:path";
import { DATA_DIR, readAllGames, readJson, seasonDirName, writeJson } from "./lib/storage.ts";
import { isMainModule } from "./lib/isMain.ts";
import { isExhibitionGame } from "./lib/exhibitionGames.ts";
import { classifyGameType } from "./lib/gameType.ts";
import { todayJst } from "./lib/gameWatch.ts";
import { applyFinalRoster, decideFinalRoster, type FreezeGame } from "./lib/finalRoster.ts";
import type { Category, CurrentRosterFile } from "../shared/types.ts";
import type { FinalRostersFile } from "../shared/finalRosters.ts";
import type { ScheduleFileExtended } from "../shared/resultOnlyGames.ts";

export const FINAL_ROSTERS_PATH = path.join(DATA_DIR, "final-rosters.json");
const LEAGUES: Category[] = ["premier", "one"];

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const i = args.indexOf("--season");
  const season = i >= 0 ? args[i + 1] : undefined;
  const dryRun = args.includes("--dry-run");
  if (!season || !/^\d{4}-\d{2}$/.test(season)) {
    console.error("使い方: freeze-final-roster.ts --season 2026-27 [--dry-run]");
    process.exitCode = 1;
    return;
  }
  const roster = await readJson<CurrentRosterFile>(path.join(DATA_DIR, "current-roster.json"));
  let file = await readJson<FinalRostersFile>(FINAL_ROSTERS_PATH);
  let changed = false;
  for (const league of LEAGUES) {
    const stored = await readAllGames(season, league);
    const games: FreezeGame[] = stored
      .filter((g) => !isExhibitionGame(g.raw.Game.ConventionNameJ))
      .map((g) => ({ scheduleKey: g.scheduleKey, date: g.date, gameType: classifyGameType(g.raw.Game.ConventionNameJ), ended: g.gameEndedFlg }));
    const schedule = await readJson<ScheduleFileExtended>(path.join(DATA_DIR, seasonDirName(season, league), "schedule.json"));
    const decision = decideFinalRoster({
      season,
      league,
      roster,
      existing: file?.seasons?.[season]?.[league],
      games,
      upcomingKeys: (schedule?.upcomingGames ?? []).map((g) => g.scheduleKey),
      resultOnlyKeys: (schedule?.resultOnlyGames ?? []).map((g) => g.scheduleKey),
      today: todayJst(),
    });
    console.log(`[final-roster] ${season} ${league}: ${decision.action === "write" ? `写す（${decision.entry.players.length}人）` : "写さない"} — ${decision.reason}`);
    if (decision.action === "write") {
      file = applyFinalRoster(file, season, league, decision.entry);
      changed = true;
    }
  }
  if (changed && !dryRun) {
    await writeJson(FINAL_ROSTERS_PATH, file);
    console.log("[final-roster] data/final-rosters.json.gz を保存しました");
  }
}

if (isMainModule(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
