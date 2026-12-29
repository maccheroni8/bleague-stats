// 1人にまとめた選手（shared/mergedPlayerIds.ts）の検証（DESIGN.md 586-2章）。データだけで動く（外のサイトに問い合わせない）。
//
// 1. 取り込みの訂正が、選手・シーズン・チーム・名前がすべて合う行だけに当たる。今のIDの行が同じ試合にあれば止まる
// 2. 名簿の一覧に古いIDで載っても、今のIDの1行になる
// 3. 元データ（試合・選手の一覧・登録区分・台帳・名簿・身長体重・所属履歴・受賞・写真）に古いIDが残っていない
// 4. 古いIDのURLは今のIDに読み替わる（画面で2つのファイルを足す一覧には入っていない）
//   npm run validate:merged-player-ids
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { DATA_DIR } from "./lib/storage.ts";
import { applyPlayerIdCorrections } from "./lib/playerIdCorrections.ts";
import { parseRosterList } from "./scrape-roster.ts";
import { MERGED_PLAYER_IDS, mergedPlayerId } from "../shared/mergedPlayerIds.ts";
import { canonicalPlayerId, sourcePlayerIds } from "../src/lib/playerIdAlias.ts";
import type { GeniusContext } from "../shared/types.ts";

const text = (file: string) => (file.endsWith(".gz") ? gunzipSync(readFileSync(file)).toString("utf8") : readFileSync(file, "utf8"));

// 1)
const game = (year: number, home: string, homeRows: [string, string][], awayRows: [string, string][] = []) =>
  ({
    Game: { Year: year, HomeTeamID: home, AwayTeamID: "999" },
    HomeBoxscores: homeRows.map(([PlayerID, PlayerNameJ]) => ({ PlayerID, PlayerNameJ })),
    AwayBoxscores: awayRows.map(([PlayerID, PlayerNameJ]) => ({ PlayerID, PlayerNameJ })),
    PlayByPlays: [...homeRows, ...awayRows].map(([PlayerID1]) => ({ PlayerID1, PlayerID2: null })),
    Summaries: [],
  }) as unknown as GeniusContext;
const ids = (c: GeniusContext) => [...c.HomeBoxscores, ...c.AwayBoxscores].map((b) => b.PlayerID).concat(c.PlayByPlays.map((p) => p.PlayerID1 as never));
for (const m of MERGED_PLAYER_IDS) {
  const year = Number(m.season.slice(0, 4));
  const same = (c: GeniusContext, why: string) => assert.deepEqual(ids(applyPlayerIdCorrections("0", c)), ids(c), `${m.name}: ${why}なのに直した`);
  assert.deepEqual(ids(applyPlayerIdCorrections("0", game(year, m.teamId, [[m.oldId, m.name], ["1", "別の 選手"]]))), [m.newId, "1", m.newId, "1"], `${m.name}: 直っていない`);
  same(game(year + 1, m.teamId, [[m.oldId, m.name]]), "別のシーズン");
  same(game(year, "998", [[m.oldId, m.name]]), "別のチーム");
  same(game(year, m.teamId, [["1", "別の 選手"]], [[m.oldId, m.name]]), "相手チームの行");
  same(game(year, m.teamId, [[m.oldId, "別の 選手"]]), "別の名前");
  assert.throws(() => applyPlayerIdCorrections("0", game(year, m.teamId, [[m.oldId, m.name], [m.newId, m.name]])), /両方にあります/, `${m.name}: 二重の行で止まらない`);

  // 2)
  const li = (id: string) => `<a class="playerInfo-player" href="/roster_detail/?PlayerID=${id}"><span class="playerInfo-player-name">${m.name}</span></a>`;
  assert.deepEqual(parseRosterList(li(m.oldId) + li("1") + li(m.newId)).map((i) => i.playerId), [m.newId, "1"], `${m.name}: 名簿の読み替え`);

  // 4)
  assert.equal(mergedPlayerId(m.oldId), m.newId);
  assert.equal(canonicalPlayerId(m.oldId), m.newId);
  assert.deepEqual(sourcePlayerIds(m.newId), [m.newId]);
}

// 3)
const oldIds = MERGED_PLAYER_IDS.map((m) => m.oldId);
// 選手IDは文字列で入っている（"33044"・"700-33044.webp"・"33044_8666" など）。集計の数値がたまたま同じ数になることがあるので、裸の数は見ない
const pattern = new RegExp(`["|/_-](${oldIds.join("|")})["|/_.-]`);
const files: string[] = [];
for (const name of readdirSync(DATA_DIR)) if (/\.json(\.gz)?$/.test(name)) files.push(path.join(DATA_DIR, name));
for (const m of new Set(MERGED_PLAYER_IDS.map((x) => x.season))) {
  for (const dir of [path.join(DATA_DIR, m), path.join(DATA_DIR, m, "one")]) {
    for (const name of readdirSync(dir)) if (/\.json(\.gz)?$/.test(name)) files.push(path.join(dir, name));
    for (const name of readdirSync(path.join(dir, "games"))) files.push(path.join(dir, "games", name));
  }
  for (const dir of ["docs/registration-history", "docs/registration-history/one", "public/media/player-photos"]) files.push(path.join(DATA_DIR, "..", dir, `${m}.json`));
}
const games = new Map(MERGED_PLAYER_IDS.map((m) => [m.newId, 0]));
for (const file of files) {
  const body = text(file);
  const hit = pattern.exec(body);
  if (hit) assert.fail(`${path.relative(DATA_DIR, file)} に古いID ${hit[1]} が残っている`);
  if (!file.includes(`${path.sep}games${path.sep}`) || !MERGED_PLAYER_IDS.some((m) => body.includes(m.newId))) continue;
  const raw = (JSON.parse(body) as { raw: GeniusContext }).raw;
  for (const m of MERGED_PLAYER_IDS) {
    // 試合全体の行（PeriodCategory 18）は1人1行
    const rows = [...raw.HomeBoxscores, ...raw.AwayBoxscores].filter((b) => String(b.PlayerID) === m.newId && Number(b.PeriodCategory) === 18);
    assert.ok(rows.length <= 1, `${path.basename(file)}: ${m.name}の行が${rows.length}つある`);
    if (rows.length === 1) games.set(m.newId, games.get(m.newId)! + 1);
  }
}
for (const m of MERGED_PLAYER_IDS) {
  assert.ok(!existsSync(path.join(DATA_DIR, "player-photos", `${m.oldId}.webp`)), `${m.name}: 古いIDの写真が残っている`);
  assert.ok(!existsSync(path.join(DATA_DIR, `../public/media/player-photos/${m.season}/${m.teamId}-${m.oldId}.webp`)), `${m.name}: 古いIDの写真が残っている`);
  console.log(`ok   ${m.name}: ${m.season} の試合 ${games.get(m.newId)}（1試合1行・古いIDなし）`);
}
console.log("ok   1人にまとめた選手の検証");
