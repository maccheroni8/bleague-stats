// サイト上部の検索（DESIGN.md 529章）の一覧と照合の検証。npm run validate:site-search
// 1. 一覧の選手・チームが、各シーズンの players.json・teams.json（別の経路の集計）と一致する
// 2. 依頼にある探し方（「メイ」「るーく」「ルークメイ」・旧名称・読み）で当たり、リンク先の季・リーグが合う
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { canonicalPlayerId } from "../src/lib/playerIdAlias.ts";
import type { SearchLeague } from "../src/lib/searchIndex.ts";
import { normalizeSearchText, searchPlayers, searchTeams } from "../src/lib/siteSearch.ts";
import { buildSearchIndex } from "./lib/searchIndexBuild.ts";

const DATA = join(import.meta.dirname, "..", "data");
const read = <T>(file: string): T => JSON.parse(gunzipSync(readFileSync(file)).toString("utf8")) as T;

let failures = 0;
const check = (ok: boolean, message: string) => {
  if (ok) return;
  failures++;
  if (failures <= 30) console.error(`NG ${message}`);
};

const { file, missing } = buildSearchIndex(DATA);
check(missing.length === 0, `索引が無いシーズン: ${missing.join("・")}`);

// 1. players.json・teams.json との一致
const seasonsOf = new Map<string, Map<string, SearchLeague[]>>();
const teamsSeen = new Map<string, { season: string; name: string; league: SearchLeague }>();
for (const season of readdirSync(DATA).filter((d) => /^\d{4}-\d{2}$/.test(d)).sort()) {
  for (const [league, dir] of [[0, ""], [1, "one"]] as const) {
    const playersFile = join(DATA, season, dir, "players.json.gz");
    if (!existsSync(playersFile)) continue;
    for (const p of read<{ playerId: string }[]>(playersFile)) {
      const id = canonicalPlayerId(p.playerId);
      const bySeason = seasonsOf.get(id) ?? seasonsOf.set(id, new Map()).get(id)!;
      (bySeason.get(season) ?? bySeason.set(season, []).get(season)!).push(league);
    }
    for (const t of read<{ teamId: string; teamName: string }[]>(join(DATA, season, dir, "teams.json.gz"))) {
      teamsSeen.set(t.teamId, { season, name: t.teamName, league });
    }
  }
}
check(file.players.length === seasonsOf.size, `選手の数: 一覧 ${file.players.length} / players.json ${seasonsOf.size}`);
for (const p of file.players) {
  const bySeason = seasonsOf.get(p.id);
  if (!bySeason) {
    check(false, `players.json に無い選手 ${p.id} ${p.name}`);
    continue;
  }
  const seasons = [...bySeason.keys()].sort();
  check(p.from === seasons[0] && p.to === seasons.at(-1) && p.seasons === seasons.length, `${p.name}: 季 ${p.from}〜${p.to}(${p.seasons}) / ${seasons.join(",")}`);
  check(!!bySeason.get(p.page)?.includes(p.league), `${p.name}: リンク先の季・リーグに成績の表の行が無い（${p.page}）`);
}
check(file.teams.length === teamsSeen.size, `チームの数: 一覧 ${file.teams.length} / teams.json ${teamsSeen.size}`);
for (const t of file.teams) {
  const seen = teamsSeen.get(t.id);
  check(!!seen && seen.season === t.season && seen.name === t.name && seen.league === t.league, `チーム ${t.id} ${t.name}: ${t.season} / ${JSON.stringify(seen)}`);
}

// 2. 探し方
check(normalizeSearchText("ルーク・メイ") === normalizeSearchText("るーく　めい"), "そろえ方（ひらがな・空白・・）");
check(normalizeSearchText("ﾙｰｸ･ﾒｲ") === normalizeSearchText("ルークメイ"), "そろえ方（半角カナ）");
check(normalizeSearchText("Ａ東京") === normalizeSearchText("a東京"), "そろえ方（全角英字）");
const luke = file.players.find((p) => p.name === "ルーク・メイ");
check(!!luke, "ルーク・メイが一覧にある");
for (const q of ["メイ", "るーく", "ルークメイ", "ﾙｰｸ ﾒｲ"]) {
  check(searchPlayers(file, q).slice(0, 10).some((p) => p.id === luke?.id), `「${q}」でルーク・メイが上位10人に出る`);
}
const teamCase = (q: string, id: string, season: string, league: SearchLeague) => {
  const hit = searchTeams(file, q).find((h) => h.team.id === id);
  check(!!hit && hit.season === season && hit.league === league, `「${q}」→ ${id} ${season}: ${JSON.stringify(hit && { season: hit.season, league: hit.league })}`);
};
const latest = (id: string) => file.teams.find((t) => t.id === id)!;
// 2020-21 の東京エクセレンスは B3 なのでデータが無い。最後の季は 2019-20
teamCase("東京エクセレンス", "714", "2019-20", 1);
teamCase("栃木", "703", "2018-19", 0);
teamCase("西宮", "718", "2022-23", 1);
teamCase("サンロッカーズ渋谷", "726", "2025-26", 0);
for (const q of ["ちば", "千葉ジェッツ", "千葉J", "ちばじぇっつ"]) teamCase(q, "704", latest("704").season, latest("704").league);
teamCase("ちば", "2486", latest("2486").season, latest("2486").league);
teamCase("エクセレンス", "714", latest("714").season, latest("714").league);

const bytes = gzipSync(JSON.stringify(file)).length;
console.log(`選手 ${file.players.length}人・チーム ${file.teams.length}・${Math.round(bytes / 1024)}KB`);
check(bytes < 200 * 1024, "一覧が 200KB 以上になった（読み込みの重さを見直す）");
if (failures > 0) {
  console.error(`NG: ${failures}件`);
  process.exit(1);
}
console.log("OK: 検索の一覧と探し方");
