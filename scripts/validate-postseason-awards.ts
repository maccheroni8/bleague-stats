// ポストシーズンの個人賞の一覧（src/lib/postseasonAwards.ts。DESIGN.md 544章）の検証。
// ・件数（チャンピオンシップMVP 9・ファイナル賞 6・プレーオフMVP 9。2019-20 は無し）
// ・選手IDが選手マスタにあり、名前が一覧の表記と同じ（空白・「・」の違いは無視）
// ・その季の試合のボックススコアに、その選手が出ている（B.PREMIER は data/{season}/games、B.ONE は data/{season}/one/games）
// ・同じ賞は1季に1人だけ
// 使い方: npm run validate:postseason-awards
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { DATA_DIR } from "./lib/storage.ts";
import { CS_MVPS, FINAL_AWARDS, PLAYOFF_MVPS, withPostseasonAwards, type PostseasonAward } from "../src/lib/postseasonAwards.ts";

let failed = 0;
function check(name: string, ok: boolean, detail = ""): void {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? `（${detail}）` : ""}`);
  if (!ok) failed += 1;
}
const norm = (s: string) => s.replace(/[\s\u3000・･.．]/g, "");
const readGz = <T>(file: string): T => JSON.parse(gunzipSync(readFileSync(file)).toString("utf-8")) as T;

const master = readGz<{ playerId: string; name: string }[]>(path.join(DATA_DIR, "players-master.json.gz"));
const masterById = new Map(master.map((p) => [p.playerId, p]));

/** その季の試合に出ている選手ID */
function playersInSeason(season: string, one: boolean): Set<string> {
  const dir = path.join(DATA_DIR, season, ...(one ? ["one"] : []), "games");
  const ids = new Set<string>();
  if (!existsSync(dir)) return ids;
  for (const f of readdirSync(dir)) {
    const g = readGz<{ raw?: { HomeBoxscores?: { PlayerID: string }[]; AwayBoxscores?: { PlayerID: string }[] } }>(path.join(dir, f));
    for (const b of [...(g.raw?.HomeBoxscores ?? []), ...(g.raw?.AwayBoxscores ?? [])]) ids.add(b.PlayerID);
  }
  return ids;
}

check("チャンピオンシップMVP は9件", CS_MVPS.length === 9, String(CS_MVPS.length));
check("ファイナル賞は6件", FINAL_AWARDS.length === 6, String(FINAL_AWARDS.length));
check("プレーオフMVP は9件", PLAYOFF_MVPS.length === 9, String(PLAYOFF_MVPS.length));

const cache = new Map<string, Set<string>>();
function run(label: string, list: PostseasonAward[], one: boolean): void {
  const seasons = new Set<string>();
  let dup = 0;
  for (const a of list) {
    if (seasons.has(a.season)) dup += 1;
    seasons.add(a.season);
    const m = masterById.get(a.playerId);
    check(`${label} ${a.season} ${a.name}: 選手マスタにある`, !!m);
    if (m) check(`${label} ${a.season} ${a.name}: マスタの名前と一致`, norm(m.name) === norm(a.name), m.name);
    const key = `${one ? "one" : "premier"}|${a.season}`;
    if (!cache.has(key)) cache.set(key, playersInSeason(a.season, one));
    check(`${label} ${a.season} ${a.name}: その季の試合に出場`, cache.get(key)!.has(a.playerId));
  }
  check(`${label}: 同じ季に2人いない`, dup === 0);
  check(`${label}: 2019-20 は無い`, !seasons.has("2019-20"));
}
run("チャンピオンシップMVP", CS_MVPS, false);
run("ファイナル賞", FINAL_AWARDS, false);
run("プレーオフMVP", PLAYOFF_MVPS, true);

// 足し方: 元のファイルは変えない・二重に足さない・公式の個人ページがいつか載せても二重にならない
const base = { "33085": [{ season: "2024-25", name: "チャンピオンシップMVP" }] };
const merged = withPostseasonAwards(base, "premier");
check("元のオブジェクトを変えない", base["33085"].length === 1);
check("ニュービルは 2024-25 に2件（CS MVP・ファイナル賞）", (merged["33085"] ?? []).filter((e) => e.season === "2024-25").length === 2);
check("B.PREMIER にはプレーオフMVP を足さない", !Object.values(merged).flat().some((e) => e.name === "プレーオフMVP"));
check("B.ONE にはCS MVP・ファイナル賞を足さない", !Object.values(withPostseasonAwards({}, "one")).flat().some((e) => e.name !== "プレーオフMVP"));
const chiba = withPostseasonAwards({}, "premier");
check("B.PREMIER の合計は15件", Object.values(chiba).flat().length === 15);

if (failed > 0) {
  console.error(`\n${failed} 件失敗`);
  process.exitCode = 1;
}
