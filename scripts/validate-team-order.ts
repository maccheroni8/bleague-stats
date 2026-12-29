/**
 * チームを選ぶ欄の並び（src/lib/teamOrder.ts。DESIGN.md 585章）の確認:
 * ①クラブの一覧に重複が無い ②サイトに出るすべてのクラブが一覧にある（無いと最後に並ぶので、ここで気づく）
 * ③全シーズン・両リーグで、データのクラブを並べた順が、公式の選択欄の控え（docs/team-order/official.json）と同じ
 * ④画面の側に、略称や名称の順で並べるチームの選択欄が戻っていない
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { ONE_TEAM_NAMES, TEAM_NAMES } from "./lib/divisions.ts";
import { PAST_HOMES, sortByTeamOrder, TEAM_ORDER } from "../src/lib/teamOrder.ts";

let failed = 0;
const fail = (message: string) => {
  failed += 1;
  console.error(`NG ${message}`);
};
const readJson = (path: string) => JSON.parse(gunzipSync(readFileSync(path)).toString()) as unknown;

const duplicated = TEAM_ORDER.filter((id, i) => TEAM_ORDER.indexOf(id) !== i);
if (duplicated.length > 0) fail(`一覧に同じクラブが2回あります: ${duplicated.join(",")}`);
for (const p of PAST_HOMES) {
  if (!TEAM_ORDER.includes(p.teamId) || !TEAM_ORDER.includes(p.before)) fail(`PAST_HOMES のクラブが一覧にありません: ${p.teamId} / ${p.before}`);
}

// ② サイトに出るクラブ
const seen = new Map<string, string>();
for (const [id, name] of [...Object.entries(TEAM_NAMES), ...Object.entries(ONE_TEAM_NAMES)]) seen.set(id, name);
const history = readJson("data/division-history.json.gz") as Record<string, Record<string, Record<string, string>>>;
for (const [league, seasons] of Object.entries(history)) {
  for (const [season, teams] of Object.entries(seasons)) for (const id of Object.keys(teams)) if (!seen.has(id)) seen.set(id, `${league} ${season}`);
}

// ③ 全シーズン・両リーグ
const official = (JSON.parse(readFileSync("docs/team-order/official.json", "utf8")) as { lists: Record<string, { id: string; name: string }[]> }).lists;
let checked = 0;
for (const league of ["premier", "one"] as const) {
  for (const season of readdirSync("data").filter((d) => /^\d{4}-\d{2}$/.test(d)).sort()) {
    const file = `data/${season}/${league === "one" ? "one/" : ""}teams.json.gz`;
    if (!existsSync(file)) continue;
    const teams = readJson(file) as { teamId: string; teamName: string }[];
    for (const t of teams) if (!seen.has(t.teamId)) seen.set(t.teamId, t.teamName);
    const sorted = sortByTeamOrder(teams, (t) => t.teamId, season).map((t) => t.teamId);
    if (sorted.length !== teams.length || new Set(sorted).size !== teams.length) fail(`${league} ${season}: 抜けか重複があります`);
    const list = official[`${league}/${season}`];
    if (!list) continue; // 控えより後のシーズンは、②で一覧の漏れだけを見る
    const expected = list.map((o) => o.id).filter((id) => sorted.includes(id));
    const actual = sorted.filter((id) => expected.includes(id));
    if (expected.join() !== actual.join()) fail(`${league} ${season}: 公式の選択欄と順が違います\n  公式 ${expected.join(",")}\n  実際 ${actual.join(",")}`);
    checked += 1;
  }
}
for (const [id, where] of seen) if (!TEAM_ORDER.includes(id)) fail(`並びが決まっていないクラブ: ${id}（${where}）。src/lib/teamOrder.ts に本拠地の位置で足してください`);
if (checked < 22) fail(`公式の控えと突き合わせたシーズンが少なすぎます（${checked}）。先に npm run build:data を流してください`);

// ④ 並べ直しの書き戻し
const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
for (const file of walk("src").filter((f) => /\.tsx?$/.test(f))) {
  const source = readFileSync(file, "utf8");
  if (/\.sort\(\(a, b\) => teamShortName\(a\.teamId/.test(source)) fail(`${file}: チームを略称の順で並べています。選ぶ欄なら teamOrder.ts を使ってください`);
}

if (failed > 0) {
  console.error(`チームの並び: ${failed} 件の問題があります`);
  process.exit(1);
}
console.log(`チームの並び: OK（クラブ ${seen.size}・公式の控えと一致 ${checked} シーズン×リーグ）`);
