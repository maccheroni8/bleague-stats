// 入替戦の一覧（src/lib/replacementGames.ts の REPLACEMENT_GAMES）と、生データの置き場所 data/{season}/replacement/games/ の突き合わせ（DESIGN.md 506-10章）。
//
// 確かめること:
// - 一覧の試合の生データがある・季と ScheduleKey が生データと同じ・終了した試合
// - 置き場所にある生データは、すべて一覧に載っている（載せ忘れると日程にも試合詳細にも出ない）
// - 大会名（ConventionNameJ）が一覧の種類（B1・B2／B2・B3）と合う
// - 出すリーグが決まりどおり（B1・B2 入替戦＝B.PREMIER と B.ONE の両方〔案A〕、B2・B3 入替戦＝B.ONE だけ、B1残留プレーオフ＝B.PREMIER だけ。506-12章）
// - 同じ試合が集計の置き場所（games/・one/games/）に混ざっていない（混ざると成績に入る）
//
// 使い方: npm run validate:replacement-games
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import path from "node:path";
import { REPLACEMENT_GAMES } from "../src/lib/replacementGames.ts";

const DATA = path.resolve("data");
const errors: string[] = [];
const rj = (p: string) => JSON.parse(gunzipSync(readFileSync(p)).toString("utf8"));

const listed = new Set<string>();
for (const g of REPLACEMENT_GAMES) {
  const id = `${g.season}:${g.scheduleKey}`;
  if (listed.has(id)) errors.push(`${id}: 一覧に2回載っている`);
  listed.add(id);
  const file = path.join(DATA, g.season, "replacement", "games", `${g.scheduleKey}.json.gz`);
  if (!existsSync(file)) {
    errors.push(`${id}: 生データが無い（${file}）`);
    continue;
  }
  const game = rj(file);
  if (game.season !== g.season || String(game.scheduleKey) !== g.scheduleKey) errors.push(`${id}: 生データの季・ScheduleKey が違う（${game.season}:${game.scheduleKey}）`);
  if (!game.gameEndedFlg) errors.push(`${id}: 終了していない試合`);
  const name: string = game.raw?.Game?.ConventionNameJ ?? "";
  const kindOk = g.kind === "B1・B2入替戦" ? /B1・B2/.test(name) : g.kind === "B2・B3入替戦" ? /B2・B3/.test(name) : /B1 REMAINING PLAYOFFS/.test(name);
  if (!kindOk) errors.push(`${id}: 大会名「${name}」が種類「${g.kind}」と合わない`);
  const leagues = [...g.leagues].sort().join(",");
  const expected = g.kind === "B1・B2入替戦" ? "one,premier" : g.kind === "B2・B3入替戦" ? "one" : "premier";
  if (leagues !== expected) errors.push(`${id}: 出すリーグが ${leagues}（決まりは ${expected}）`);
  for (const dir of ["games", path.join("one", "games")]) {
    if (existsSync(path.join(DATA, g.season, dir, `${g.scheduleKey}.json.gz`))) errors.push(`${id}: 集計の置き場所 ${dir}/ にも同じ試合がある`);
  }
}

for (const season of readdirSync(DATA)) {
  const dir = path.join(DATA, season, "replacement", "games");
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir)) {
    if (!f.endsWith(".json.gz")) continue;
    const id = `${season}:${f.replace(/\.json\.gz$/, "")}`;
    if (!listed.has(id)) errors.push(`${id}: 生データはあるが一覧（REPLACEMENT_GAMES）に無い`);
  }
}

if (errors.length > 0) {
  console.error(`入替戦の一覧と生データの食い違い: ${errors.length}件`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(`OK: 入替戦・残留プレーオフ ${REPLACEMENT_GAMES.length}試合（一覧・生データ・出すリーグ・集計の置き場所に混ざっていない）`);
