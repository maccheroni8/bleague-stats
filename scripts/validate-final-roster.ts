// 最終戦の名簿の固定（scripts/freeze-final-roster.ts・scripts/lib/finalRoster.ts。DESIGN.md 547-2章）の確認。データだけで動く（外に問い合わせない）。
//  1. 人工の例: 終わったかの判定（ポストシーズン・開催予定・終了していない試合）、写す／写さない（固定済み・写し直し・名簿のシーズン違い・行なし）
//  2. 実データ: 終わったシーズン（2025-26）は両リーグとも「終わった」、今のシーズンの判定が手元の日程と食い違わない
//  3. data/final-rosters.json.gz があれば、形が正しい（シーズン・リーグごとに選手がいる・日付の形）
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { applyFinalRoster, decideFinalRoster, isSeasonFinished, type FreezeGame } from "./lib/finalRoster.ts";
import { DATA_DIR, readAllGames, readJson, seasonDirName } from "./lib/storage.ts";
import { isExhibitionGame } from "./lib/exhibitionGames.ts";
import { classifyGameType } from "./lib/gameType.ts";
import type { Category, CurrentRosterFile } from "../shared/types.ts";
import type { FinalRostersFile } from "../shared/finalRosters.ts";
import type { ScheduleFileExtended } from "../shared/resultOnlyGames.ts";

const g = (k: string, date: string, gameType: "regular" | "playoff", ended = true): FreezeGame => ({ scheduleKey: k, date, gameType, ended });
const games = [g("1", "2027-04-01", "regular"), g("2", "2027-05-20", "playoff"), g("3", "2027-05-25", "playoff")];

// 1. 判定
assert.equal(isSeasonFinished([], [], []).finished, false, "試合なし");
assert.equal(isSeasonFinished([g("1", "2027-04-01", "regular")], [], []).finished, false, "ポストシーズンなし");
assert.equal(isSeasonFinished(games, ["9"], []).finished, false, "開催予定が残る");
assert.equal(isSeasonFinished(games, ["3"], []).finished, true, "取り込み済みの試合は開催予定に数えない");
assert.equal(isSeasonFinished(games, ["9"], ["9"]).finished, true, "結果だけの試合は開催予定に数えない");
assert.equal(isSeasonFinished([...games, g("4", "2027-05-26", "playoff", false)], [], []).finished, false, "終了していない試合がある");
const done = isSeasonFinished(games, [], []);
assert.equal(done.finished, true);
assert.equal(done.lastGameDate, "2027-05-25");

const roster: CurrentRosterFile = {
  generatedAt: "x",
  season: "2026-27",
  players: [
    { playerId: "b", teamId: "t2", league: "premier" },
    { playerId: "a", teamId: "t1" },
    { playerId: "c", teamId: "t3", league: "one" },
  ],
};
const base = { season: "2026-27", league: "premier" as Category, roster, existing: undefined, games, upcomingKeys: [], resultOnlyKeys: [], today: "2027-05-26" };
const first = decideFinalRoster(base);
assert.equal(first.action, "write");
if (first.action === "write") {
  assert.deepEqual(first.entry.players, [{ playerId: "a", teamId: "t1" }, { playerId: "b", teamId: "t2" }], "league の無い行は B.PREMIER・チームと選手の順");
  assert.equal(first.entry.lastGameDate, "2027-05-25");
  assert.equal(first.entry.frozenAt, "2027-05-26");
  // 固定済みは上書きしない（同じ最後の試合の日）
  assert.equal(decideFinalRoster({ ...base, existing: first.entry, roster: { ...roster, players: [] }, today: "2027-07-01" }).action, "skip", "固定済みは上書きしない");
  // 新しい試合が載ったら写し直す
  const later = decideFinalRoster({ ...base, existing: first.entry, games: [...games, g("5", "2027-06-01", "playoff")], today: "2027-06-02" });
  assert.equal(later.action, "write", "新しい試合が載ったら写し直す");
  // 新しい試合が載っても、終わっていなければ写さない
  assert.equal(decideFinalRoster({ ...base, existing: first.entry, games: [...games, g("5", "2027-06-01", "playoff", false)] }).action, "skip");
  const file = applyFinalRoster(applyFinalRoster(null, "2026-27", "premier", first.entry), "2025-26", "one", first.entry);
  assert.deepEqual(Object.keys(file.seasons), ["2025-26", "2026-27"], "シーズンの順");
  assert.equal(applyFinalRoster(file, "2026-27", "one", first.entry).seasons["2026-27"]!.premier, first.entry, "ほかのリーグは残す");
}
assert.equal(decideFinalRoster({ ...base, games: [g("1", "2027-04-01", "regular")] }).action, "skip", "終わっていなければ写さない");
assert.equal(decideFinalRoster({ ...base, roster: { ...roster, season: "2027-28" } }).action, "skip", "名簿のシーズンが違えば写さない");
assert.equal(decideFinalRoster({ ...base, roster: null }).action, "skip", "名簿が無ければ写さない");
assert.equal(decideFinalRoster({ ...base, roster: { ...roster, players: roster.players.filter((p) => p.league === "one") } }).action, "skip", "そのリーグの行が無ければ写さない");
console.log("人工の例: 終わったかの判定・写す／写さないを確認");

// 2. 実データ
async function finishedOf(season: string, league: Category) {
  const stored = await readAllGames(season, league);
  const list = stored
    .filter((x) => !isExhibitionGame(x.raw.Game.ConventionNameJ))
    .map((x) => g(x.scheduleKey, x.date, classifyGameType(x.raw.Game.ConventionNameJ), x.gameEndedFlg));
  const schedule = await readJson<ScheduleFileExtended>(path.join(DATA_DIR, seasonDirName(season, league), "schedule.json"));
  return isSeasonFinished(list, (schedule?.upcomingGames ?? []).map((x) => x.scheduleKey), (schedule?.resultOnlyGames ?? []).map((x) => x.scheduleKey));
}
for (const league of ["premier", "one"] as Category[]) {
  const past = await finishedOf("2025-26", league);
  assert.equal(past.finished, true, `2025-26 ${league} は終わっている（${past.reason}）`);
  console.log(`2025-26 ${league}: 終わっている（最後の試合 ${past.lastGameDate}）`);
}
const current = (await readJson<CurrentRosterFile>(path.join(DATA_DIR, "current-roster.json")))?.season;
if (current) {
  for (const league of ["premier", "one"] as Category[]) {
    const now = await finishedOf(current, league);
    console.log(`${current} ${league}: ${now.finished ? "終わっている" : "終わっていない"}（${now.reason}）`);
  }
}

// 3. 保存したファイルの形
const filePath = path.join(DATA_DIR, "final-rosters.json.gz");
if (existsSync(filePath)) {
  const file = JSON.parse(gunzipSync(readFileSync(filePath)).toString()) as FinalRostersFile;
  for (const [season, leagues] of Object.entries(file.seasons ?? {})) {
    assert.match(season, /^\d{4}-\d{2}$/);
    for (const [league, entry] of Object.entries(leagues ?? {})) {
      assert.ok(league === "premier" || league === "one", `${season}: リーグ ${league}`);
      assert.match(entry!.frozenAt, /^\d{4}-\d{2}-\d{2}$/);
      assert.match(entry!.lastGameDate, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(entry!.players.length > 0, `${season} ${league}: 選手がいる`);
    }
  }
  console.log("data/final-rosters.json.gz の形を確認");
} else {
  console.log("data/final-rosters.json.gz はまだありません（最終戦が終わった夜に作られます）");
}
console.log("OK");
