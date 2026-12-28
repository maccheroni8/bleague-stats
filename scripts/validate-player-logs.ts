// 全選手の試合ログを1つにまとめたファイル（scripts/lib/playerLogsBuild.ts。公開用のビルドが作る）と、ランキングの読み方（src/lib/playerLogsBundle.ts）の照合（検証専用。DESIGN.md 582章）。
// 1) 全シーズン・両リーグで、まとめたファイルから戻した試合ログが、選手ごとのファイルと1文字も違わない（値・項目の有無・並び）
// 2) まとめたファイルから読んだ結果が、選手ごとに読んだ結果と同じ（選手IDが2つある選手も）。読むのは1回だけ
// 3) まとめたファイルが無い・壊れている・版が違う・別のシーズンのもの・その選手が入っていないときは、選手ごとに読む
// 4) ランキングは、読む人数が多いときだけまとめたファイルを読む。公開用のビルドが毎回作る
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { DATA_DIR } from "./lib/storage.ts";
import { buildPlayerLogs, playerLogsTargets, readPlayerLogs } from "./lib/playerLogsBuild.ts";
import { playerLogsPath, playerLogsReader, type PlayerLogsFile } from "../src/lib/playerLogsFile";
import { loadPlayerLogs, loadPlayerLogsBundle, usesPlayerLogsBundle } from "../src/lib/playerLogsBundle";
import { canonicalPlayerId, PLAYER_ID_ALIASES } from "../src/lib/playerIdAlias";

const targets = playerLogsTargets(DATA_DIR);
assert.ok(targets.length >= 22, `シーズン×リーグが少ない: ${targets.length}`);

// 1)
let players = 0;
let rows = 0;
for (const { season, league } of targets) {
  const file = JSON.parse(JSON.stringify(buildPlayerLogs(DATA_DIR, season, league))) as PlayerLogsFile;
  const read = playerLogsReader(file);
  const raw = readPlayerLogs(DATA_DIR, season, league);
  assert.equal(file.players.length, raw.length);
  for (const [id, logs] of raw) {
    assert.equal(JSON.stringify(read(id)), JSON.stringify(logs), `${season} ${league} ${id} が元のファイルと違う`);
    players += 1;
    rows += logs.length;
  }
  assert.equal(read("0"), null);
}
console.log(`ok まとめたファイル＝選手ごとのファイル（${targets.length}個・延べ${players}人・${rows}行）`);

// 2)・3) 通信を手元のファイルに差し替えて読む
const realFetch = globalThis.fetch;
let asked: string[] = [];
let bundleBytes: (season: string, league: "premier" | "one") => Buffer | null = () => null;
globalThis.fetch = (async (input: unknown) => {
  const url = String(input).replace(/^.*\/data\//, "");
  asked.push(url);
  const m = url.match(/^(one\/)?parts\/player-logs\/(\d{4}-\d{2})\.json\.gz$/);
  const file = path.join(DATA_DIR, url);
  const body = m ? bundleBytes(m[2]!, m[1] ? "one" : "premier") : fs.existsSync(file) ? fs.readFileSync(file) : null;
  return body ? new Response(new Uint8Array(body)) : new Response("", { status: 404 });
}) as typeof fetch;

const pack = (file: unknown) => gzipSync(JSON.stringify(file));
const made = new Map<string, Buffer>();
const good = (season: string, league: "premier" | "one") => {
  const key = `${season}|${league}`;
  const bytes = made.get(key) ?? pack(buildPlayerLogs(DATA_DIR, season, league));
  made.set(key, bytes);
  return bytes;
};
const isBundle = (u: string) => u.includes("parts/player-logs/");
const cases = [
  { season: "2025-26", league: "premier" },
  { season: "2026-27", league: "premier" },
  { season: "2026-27", league: "one" },
  { season: "2025-26", league: "one" },
] as const;
for (const { season, league } of cases) {
  const ids = [...new Set(readPlayerLogs(DATA_DIR, season, league).map(([id]) => canonicalPlayerId(id)))];
  const single = await loadPlayerLogs(season, league, ids, null);
  const load = async () => {
    asked = [];
    const out = await loadPlayerLogs(season, league, ids, await loadPlayerLogsBundle(season, league));
    return { same: JSON.stringify(out) === JSON.stringify(single), bundle: asked.filter(isBundle).length, others: asked.filter((u) => !isBundle(u)).length };
  };
  bundleBytes = good;
  assert.deepEqual(await load(), { same: true, bundle: 1, others: 0 }, `${season} ${league}`);
  const file = buildPlayerLogs(DATA_DIR, season, league);
  const bad: [string, () => Buffer | null][] = [
    ["無い", () => null],
    ["壊れている", () => good(season, league).subarray(0, 5000)],
    ["中身が違う", () => pack({ hello: 1 })],
    ["版が違う", () => pack({ ...file, version: 0 })],
    ["別のシーズン", () => pack({ ...file, season: "2000-01" })],
    ["行の数が合わない", () => pack({ ...file, shapeOf: file.shapeOf.slice(1) })],
  ];
  for (const [name, bytes] of bad) {
    bundleBytes = bytes;
    const r = await load();
    assert.ok(r.same && r.others >= ids.length, `${season} ${league} まとめたファイルが「${name}」とき、選手ごとに読んでいない: ${JSON.stringify(r)}`);
  }
  // 1人だけ入っていない
  const lone = ids.find((id) => !PLAYER_ID_ALIASES.some((a) => a.newId === id))!;
  bundleBytes = () => pack({ ...file, players: file.players.map(([id, n]) => [id === lone ? "x" : id, n]) });
  assert.deepEqual(await load(), { same: true, bundle: 1, others: 1 });
}
globalThis.fetch = realFetch;
console.log("ok 読んだ結果は選手ごとに読んだときと同じ。まとめたファイルが使えないときは選手ごとに読む");

// 4)
assert.ok(usesPlayerLogsBundle(200, 416) && !usesPlayerLogsBundle(20, 416));
const src = (p: string) => fs.readFileSync(p, "utf8");
assert.match(src("src/lib/playerSeasonRanking.ts"), /if \(!needsGameLogRecompute \|\| eligible\.length === 0\) return;[\s\S]{0,1500}usesPlayerLogsBundle\(missing\.length, playerCount\)\) logsBundleRef\.current = loadPlayerLogsBundle/);
assert.match(src("vite.config.ts"), /^ {4}playerLogs\(\),$/m);
const deploy = src(".github/workflows/deploy.yml");
const order = ["build-data.ts restore", "build-data.ts --season ${{ steps.plan.outputs.current }}", "run: npm run build\n", "upload-pages-artifact"].map((s) => deploy.indexOf(s));
assert.ok(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1]!)), "公開の手順が「データを用意 → npm run build → 公開」の順になっていない");
assert.equal(playerLogsPath("2026-27", "one"), "one/parts/player-logs/2026-27.json");
console.log("OK: すべて一致");
