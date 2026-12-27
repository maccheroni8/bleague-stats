// ランキング > 個人 > 達成記録の「選手の条件」（年齢・身長など。src/lib/thresholdPlayerConditions.ts。DESIGN.md 573章）の検証。
// 画面と同じ集計・絞り込みの結果を、players.json・選手マスタ・player-careers.json の値からこのスクリプトの中で直接判定した結果と比べる
// 使い方: npm run validate:threshold-player-conditions。1つでも食い違いがあれば終了コード1
import path from "node:path";
import { existsSync, readdirSync } from "node:fs";
import { DATA_DIR, readJson } from "./lib/storage.ts";
import type { PlayerGameIndexFile } from "../shared/gameIndex.ts";
import type { PlayerCareersFile, PlayerMasterEntry, PlayerSummary } from "../shared/types.ts";
import { viewPlayerGameIndex, type PlayerGameIndexView } from "../shared/gameIndexRead.ts";
import { DEFAULT_GAME_RECORD_CONDITIONS } from "../src/lib/gameRecordConditions.ts";
import { buildPlayerConditionDefs } from "../src/lib/playerSeasonRanking.ts";
import { buildStatConditionItems, filterByStatConditions, type StatCondition, type StatConditionsState } from "../src/lib/statConditions.ts";
import { queryThresholdAge, queryThresholdCount, queryThresholdStreaks } from "../src/lib/thresholdQuery.ts";
import { filterRowsByPlayer, playerConditionJudge, playerConditionLabels, thresholdPlayerItems, thresholdPlayerParam, type ThresholdPlayer } from "../src/lib/thresholdPlayerConditions.ts";

let failures = 0;
function check(label: string, ok: boolean, detail = ""): void {
  console.log(`${ok ? "ok" : "NG"} ${label}${ok ? "" : `\n   ${detail}`}`);
  if (!ok) failures += 1;
}
const SEASON = readdirSync(DATA_DIR).filter((s) => /^\d{4}-\d{2}$/.test(s) && existsSync(path.join(DATA_DIR, s, "player-game-index.json.gz"))).sort().pop()!;
const load = async (base: string, s: string): Promise<PlayerGameIndexView> => viewPlayerGameIndex((await readJson<PlayerGameIndexFile>(path.join(DATA_DIR, s, base, "player-game-index.json")))!);
const seasons = readdirSync(DATA_DIR).filter((s) => /^\d{4}-\d{2}$/.test(s) && existsSync(path.join(DATA_DIR, s, "player-game-index.json.gz"))).sort();
const views = await Promise.all(seasons.map((s) => load("", s)));
const master = (await readJson<PlayerMasterEntry[]>(path.join(DATA_DIR, "players-master.json")))!;
const careers = (await readJson<PlayerCareersFile>(path.join(DATA_DIR, "player-careers.json")))!;

const st = (match: "all" | "any", ...c: [string, "gte" | "lte", string][]): StatConditionsState => ({ match, conditions: c.map(([key, op, value], i): StatCondition => ({ id: i + 1, key, op, value })) });
const base = { gameType: "regular" as const, conditions: DEFAULT_GAME_RECORD_CONDITIONS, group: "all" as const, positions: [] as string[], rookies: null, activeIds: null, currentNames: null, includeSpecial: false };

/** このスクリプトの中だけの年齢の数え方（6月30日と今日〔日本時間〕の早い方） */
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const ageAt = (birth: string, season: string): number => {
  const end = `${Number(season.slice(0, 4)) + 1}-06-30`;
  const on = today < end ? today : end;
  return Number(on.slice(0, 4)) - Number(birth.slice(0, 4)) - (on.slice(5) < birth.slice(5) ? 1 : 0);
};
type Raw = { h?: number; w?: number; a?: number; t?: number };
interface Case {
  label: string;
  cond: StatConditionsState;
  needs: (keyof Raw)[];
  ok: (r: Raw) => boolean;
}
const CASES: Case[] = [
  { label: "身長200cm以上", cond: st("all", ["height", "gte", "200"]), needs: ["h"], ok: (r) => r.h! >= 200 },
  { label: "年齢25歳以下", cond: st("all", ["age", "lte", "25"]), needs: ["a"], ok: (r) => r.a! <= 25 },
  { label: "身長200cm以上／年齢30歳以上", cond: st("all", ["height", "gte", "200"], ["age", "gte", "30"]), needs: ["h", "a"], ok: (r) => r.h! >= 200 && r.a! >= 30 },
  { label: "年齢25〜30歳", cond: st("all", ["age", "gte", "25"], ["age", "lte", "30"]), needs: ["a"], ok: (r) => r.a! >= 25 && r.a! <= 30 },
  { label: "体重100kg以下／身長190cm以上", cond: st("all", ["weight", "lte", "100"], ["height", "gte", "190"]), needs: ["w", "h"], ok: (r) => r.w! <= 100 && r.h! >= 190 },
  { label: "リーグ優勝1回以上", cond: st("all", ["career_titles", "gte", "1"]), needs: ["t"], ok: (r) => r.t! >= 1 },
];
const rawOf = (p: { heightCm?: number; weightKg?: number; birthDate?: string } | undefined, season: string, titles: number | undefined): Raw =>
  ({ h: p?.heightCm || undefined, w: p?.weightKg || undefined, a: p?.birthDate ? ageAt(p.birthDate, season) : undefined, t: titles });

interface Row { rank: number; value: number; playerId: string }
/** 絞った結果が「元の行のうち、値から直接判定して合う選手だけ」で、値は元のまま・順位は数え直しと同じか */
function compare(label: string, rows: readonly Row[], c: Case, items: ReturnType<typeof thresholdPlayerItems>, players: Map<string, ThresholdPlayer>, raw: Map<string, Raw>): { n: number; unknown: number } {
  const got = filterRowsByPlayer(rows, playerConditionJudge(c.cond, items)!, (id) => players.get(id));
  // 登録の無い値があり、分かっている値だけでは外れない選手（無い値をどちらの端にしても見て、合いうるか）
  const verdict = (id: string) => {
    const r = raw.get(id) ?? {};
    if (c.needs.every((k) => r[k] !== undefined)) return c.ok(r) ? "pass" : "fail";
    // 登録の無い値を項目ごとに 0・27・大きい数で埋めた組み合わせのどれかで合うか
    let fills: Raw[] = [r];
    for (const k of c.needs) if (r[k] === undefined) fills = fills.flatMap((f) => [0, 27, 1e9].map((v) => ({ ...f, [k]: v })));
    return fills.some((f) => c.ok(f)) ? "unknown" : "fail";
  };
  const want = rows.filter((r) => verdict(r.playerId) === "pass");
  const wantUnknown = rows.filter((r) => verdict(r.playerId) === "unknown").length;
  const same = got.rows.length === want.length && got.rows.every((g, i) => g.playerId === want[i]!.playerId && g.value === want[i]!.value && g.rank === 1 + want.findIndex((x) => x.value === g.value));
  check(`${label}｜${c.label}: ${rows.length}人 → ${want.length}人・登録なし ${wantUnknown}人`, same && got.unknown === wantUnknown, `結果 ${got.rows.length}人・登録なし ${got.unknown}人`);
  return { n: want.length, unknown: wantUnknown };
}

const PTS20 = st("all", ["pts", "gte", "20"]);
const ANY = st("any", ["pts", "gte", "20"], ["ast", "gte", "10"]);

// 1. シーズンの表（B.PREMIER・B.ONE）
const seen = { hit: 0, unknown: 0 };
for (const [league, dir] of [["premier", ""], ["one", "one"]] as const) {
  const view = league === "premier" ? views[views.length - 1]! : await load(dir, SEASON);
  const list = (await readJson<PlayerSummary[]>(path.join(DATA_DIR, SEASON, dir, "players.json")))!;
  const cf = league === "premier" ? careers : (await readJson<PlayerCareersFile>(path.join(DATA_DIR, "one", "player-careers.json")))!;
  const players = new Map<string, ThresholdPlayer>(list.map((p): [string, ThresholdPlayer] => [p.playerId, { profile: p, career: cf.seasons[SEASON]?.[p.playerId] }]));
  const raw = new Map(list.map((p) => [p.playerId, rawOf(p, SEASON, cf.seasons[SEASON]?.[p.playerId]?.titles)]));
  const items = thresholdPlayerItems(SEASON, false, false);
  check(`${league}: 索引の選手は全員 players.json にいる`, view.file.players.every((p) => players.has(p[0])));
  // シーズン成績ランキングの条件の項目（同じ定義）で、選手の一覧を絞る
  const rankItems = buildStatConditionItems(buildPlayerConditionDefs(SEASON, "perGame", () => null, [], [], (p) => cf.seasons[SEASON]?.[p.playerId], () => undefined, false, league), list, "perGame");
  for (const i of items) {
    const r = rankItems.find((x) => x.key === i.key);
    if (!r || r.label !== i.label || r.group !== i.group || r.suffix !== i.suffix) check(`${league}: ${i.key} の呼び名・まとまり・単位がランキングと同じ`, false, JSON.stringify([r?.label, r?.group, r?.suffix, i.suffix]));
  }
  const variants = [
    { name: "20得点以上", q: { ...base, threshold: PTS20 } },
    { name: "20得点以上または10アシスト以上", q: { ...base, threshold: ANY } },
    { name: "20得点以上・PF/C とホームだけ", q: { ...base, threshold: PTS20, positions: ["PF", "C", "C/PF"], conditions: { ...DEFAULT_GAME_RECORD_CONDITIONS, venue: "home" as const } } },
    { name: "20得点以上・対戦相手3チーム・勝った試合", q: { ...base, threshold: PTS20, conditions: { ...DEFAULT_GAME_RECORD_CONDITIONS, opponents: view.file.teams.slice(0, 3).map((t) => t[0]), result: "win" as const } } },
    { name: "10得点以上・外国籍", q: { ...base, threshold: st("all", ["pts", "gte", "10"]), group: "foreign" as never } },
  ];
  for (const v of variants) {
    for (const sort of ["count", "rate"] as const) {
      const rows = queryThresholdCount({ ...v.q, views: [view], sort, career: false })!.rows;
      for (const c of CASES) {
        const r = compare(`${league} ${SEASON} ${v.name}（${sort}）`, rows, c, items, players, raw);
        seen.hit += r.n;
        seen.unknown += r.unknown;
        const pass = new Set(filterByStatConditions(list, c.cond, rankItems).map((p) => p.playerId));
        const got = filterRowsByPlayer(rows, playerConditionJudge(c.cond, items)!, (id) => players.get(id)).rows.map((x) => x.playerId);
        if (got.join() !== rows.filter((x) => pass.has(x.playerId)).map((x) => x.playerId).join()) check(`${league} ${v.name}（${sort}）｜${c.label}: シーズン成績ランキングの条件と同じ選手`, false);
      }
    }
  }
}
check(`シーズンの表で、条件に合う選手がいる（のべ ${seen.hit}人）`, seen.hit > 100);

// 2. 全シーズンの表（通算・連続・達成時の年齢）: 選手マスタの今の値
const lastCareer = new Map<string, number>();
for (const s of Object.keys(careers.seasons).sort()) for (const [id, c] of Object.entries(careers.seasons[s]!)) lastCareer.set(id, c.titles);
const careerRow = new Map<string, ThresholdPlayer["career"]>();
for (const s of Object.keys(careers.seasons).sort()) for (const [id, c] of Object.entries(careers.seasons[s]!)) careerRow.set(id, c);
const all = new Map<string, ThresholdPlayer>(master.map((p): [string, ThresholdPlayer] => [p.playerId, { profile: p, career: careerRow.get(p.playerId) }]));
const rawAll = new Map(master.map((p) => [p.playerId, rawOf(p, SEASON, lastCareer.get(p.playerId))]));
const itemsAll = thresholdPlayerItems(SEASON, true, false);
const count = queryThresholdCount({ ...base, views, threshold: PTS20, sort: "count", career: true })!;
const rate = queryThresholdCount({ ...base, views, threshold: PTS20, sort: "rate", career: true })!;
const streak = queryThresholdStreaks({ ...base, views, threshold: st("all", ["pts", "gte", "10"]), rosters: careers.seasons, currentIds: null, ongoingOnly: false })!;
const age = queryThresholdAge({ ...base, views, threshold: PTS20, which: "young" })!;
for (const c of CASES) {
  compare("通算 20得点以上", count.rows, c, itemsAll, all, rawAll);
  compare("通算の達成率 20得点以上", rate.rows, c, itemsAll, all, rawAll);
  compare("連続記録 10得点以上（長さは条件なしと同じ）", streak.rows, c, itemsAll, all, rawAll);
  if (!c.needs.includes("a")) compare("達成時の年齢 20得点以上", age.rows, c, thresholdPlayerItems(SEASON, true, true), all, rawAll);
}
check("達成時の年齢では、年齢の条件を使わない", playerConditionJudge(st("all", ["age", "lte", "25"]), thresholdPlayerItems(SEASON, true, true)) === null);
check("通算の表の選手は、全員が選手マスタにいる", count.rows.every((r) => all.has(r.playerId)), count.rows.filter((r) => !all.has(r.playerId)).map((r) => r.playerName).join("・"));

// 3. 登録の無い値は 0 として数えない（「以下」の条件でも残らない）
const noHeight: ThresholdPlayer = { profile: { heightCm: 0, birthDate: undefined } };
const j = (c: StatConditionsState, p: ThresholdPlayer) => playerConditionJudge(c, thresholdPlayerItems(SEASON, false, false))!(p).verdict;
check("身長 0・未登録は「200cm以下」でも合わない（登録なし）", j(st("all", ["height", "lte", "200"]), noHeight) === "unknown");
check("生年月日の未登録は「30歳以下」でも合わない（登録なし）", j(st("all", ["age", "lte", "30"]), noHeight) === "unknown");
check("ほかの条件で外れる選手は、登録なしに数えない", j(st("all", ["height", "lte", "200"], ["age", "gte", "30"]), { profile: { birthDate: `${Number(today.slice(0, 4)) - 20}-01-01` } }) === "fail");

// 4. URL とサブタイトル
const both = st("all", ["height", "gte", "200"], ["age", "gte", "25"], ["age", "lte", "30"]);
const p = new URLSearchParams();
thresholdPlayerParam.write(p, both);
check(`URL を開き直しても同じ条件（${p}）`, JSON.stringify(thresholdPlayerParam.read(p)) === JSON.stringify(both));
const empty = new URLSearchParams();
thresholdPlayerParam.write(empty, { match: "all", conditions: [] });
check("条件が無いときは URL に何も載らない", empty.toString() === "" && playerConditionJudge({ match: "all", conditions: [] }, itemsAll) === null);
const season = thresholdPlayerItems(SEASON, false, false);
const labels = [playerConditionLabels(both, season), playerConditionLabels(both, itemsAll), playerConditionLabels(st("all", ["career_awardMvp", "gte", "1"], ["career_seasons", "gte", "2"]), season)].map((x) => x.join("／"));
check(`サブタイトル: ${labels.join(" | ")}`, labels.join() === "身長200cm以上／年齢25〜30歳,身長200cm以上／今の年齢25〜30歳,MVP 1回以上／在籍シーズン 2シーズン以上", labels.join());

console.log(failures === 0 ? "\nすべて一致しました" : `\n${failures}件の食い違いがあります`);
process.exit(failures === 0 ? 0 : 1);
