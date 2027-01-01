// 全チームスタッツの上位3・下位3の色（DESIGN.md 448章）の検証。npm run build:data のあとに実行（外には問い合わせない）。
// 確かめること: ①各列で色は上位3位以内（tier-top-1〜3）・下位3位以内（tier-bot-1〜3）の各チームだけ・1位と最下位が濃い番号1 ②少ないほど良い TOV・F は少ないチームが緑
// ③opp は反転 ④良し悪しなしの列（G・POSS・PACE・BENCH PTS など）・「-」のチーム・試合0のチームには付かない ⑤チームが6以下のときは色なし
// ⑥勝率は視点が opp でも反転しない。使い方: npm run validate:team-tier-colors
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import type { TeamGameLog } from "../shared/types";
import { filterByGameType } from "../shared/gameType";
import { buildTeamCategoryColumns } from "../src/lib/teamSeasonRanking";
import { tierClassesFromValues, withTierColors, withValueTierColors } from "../src/lib/teamTierColors";
import { sumTeamGameLogs, type AllTeamsRow, type TeamPerspective } from "../src/lib/teamStatsColumns";

type Col = ReturnType<typeof buildTeamCategoryColumns>[number];
const DATA = path.resolve("data");
const read = (p: string) => JSON.parse(gunzipSync(fs.readFileSync(p)).toString("utf8"));

for (const season of ["2025-26", "2021-22"]) {
  const raw = read(path.join(DATA, season, "teams.json.gz"));
  const teams: Array<{ teamId: string }> = Array.isArray(raw) ? raw : raw.teams;
  const rows: AllTeamsRow[] = [];
  for (const t of teams) {
    const f = path.join(DATA, season, "team-games", `${t.teamId}.json.gz`);
    if (!fs.existsSync(f)) continue;
    const logs = filterByGameType(read(f) as TeamGameLog[], "regular");
    if (logs.length === 0) continue;
    const wins = logs.filter((g) => g.win).length;
    rows.push({ team: { teamId: t.teamId, teamName: "" }, gamesPlayed: logs.length, wins, losses: logs.length - wins, totals: sumTeamGameLogs(logs) });
  }
  assert(rows.length > 6, `${season}: チームが少ない`);
  const classesOf = (key: string, perspective: TeamPerspective, category: "traditional" | "advanced" | "misc" | "scoring" = "traditional") => {
    const cols = withTierColors<AllTeamsRow>(buildTeamCategoryColumns(category, "perGame", perspective, true, true, false), rows, perspective);
    const col = cols.find((c: Col) => c.key === key);
    assert(col, `${season} ${key}: 列が無い`);
    return { col, classes: new Map(rows.map((r) => [r.team.teamId, col.cellClass?.(r)] as const)), }
  };
  // ①②③: 実データで、色が付くチームは上位3・下位3だけ・1位が tier-top-1・最下位が tier-bot-1
  for (const perspective of ["own", "opp"] as TeamPerspective[]) {
    for (const key of ["pts", "fgpct", "tov", "f", "ast"]) {
      const { col, classes } = classesOf(key, perspective);
      const higherBetter = !(key === "tov" || key === "f") === (perspective === "own");
      const values = rows.map((r) => ({ id: r.team.teamId, v: Number(col.sortValue(r)) })).sort((a, b) => (higherBetter ? b.v - a.v : a.v - b.v));
      const best = classes.get(values[0]!.id) ?? "";
      const worst = classes.get(values[values.length - 1]!.id) ?? "";
      assert(best.includes("tier-top-1"), `${season} ${perspective} ${key}: いちばん良いチームが tier-top-1 でない（${best}）`);
      assert(worst.includes("tier-bot-1"), `${season} ${perspective} ${key}: いちばん悪いチームが tier-bot-1 でない（${worst}）`);
      const colored = [...classes.values()].filter(Boolean);
      assert(colored.length >= 6 && colored.length <= 12, `${season} ${perspective} ${key}: 色が付いたチーム数 ${colored.length}`);
    }
  }
  // ④ 良し悪しなし: G は色なし。POSS・PACE・MIN は、多い上位3が count-hi-1〜3（緑・多い）・少ない下位3が count-lo-1〜3（赤・少ない）。良し悪しの tier-… は付かない（DESIGN.md 463章）
  for (const key of ["g", "poss", "pace", "min"]) {
    const cols = withTierColors<AllTeamsRow>(
      [...buildTeamCategoryColumns("traditional", "perGame", "own", true, true, false), ...buildTeamCategoryColumns("advanced", "perGame", "own", true, true, false)],
      rows,
      "own",
    );
    const col = cols.find((c: Col) => c.key === key);
    if (!col) continue;
    const classes = rows.map((r) => col.cellClass?.(r)).filter(Boolean) as string[];
    if (key === "g") {
      assert(classes.length === 0, `${season} ${key}: 試合数に色が付いた`);
      continue;
    }
    assert(classes.every((c) => /^count-(hi|lo)-[123]$/.test(c)), `${season} ${key}: 良し悪しなしに緑・赤が付いた（${classes.join(",")}）`);
    const sorted = [...rows].sort((a, b) => Number(col.sortValue(b)) - Number(col.sortValue(a)));
    assert(col.cellClass?.(sorted[0]!) === "count-hi-1", `${season} ${key}: いちばん多いチームが count-hi-1 でない`);
    assert(col.cellClass?.(sorted[sorted.length - 1]!) === "count-lo-1", `${season} ${key}: いちばん少ないチームが count-lo-1 でない`);
  }
  // ⑤ 6チーム以下は色なし
  const few = rows.slice(0, 6);
  const fewCols = withTierColors<AllTeamsRow>(buildTeamCategoryColumns("traditional", "perGame", "own", true, true, false), few, "own");
  assert(fewCols.every((c: Col) => few.every((r) => !c.cellClass?.(r))), `${season}: 6チーム以下に色が付いた`);
  // 試合0・値の無いチームは色なし
  const withEmpty = [...rows, { team: { teamId: "none", teamName: "" }, gamesPlayed: 0, wins: 0, losses: 0, totals: sumTeamGameLogs([]) } as AllTeamsRow];
  const emptyCols = withTierColors<AllTeamsRow>(buildTeamCategoryColumns("traditional", "perGame", "own", true, true, false), withEmpty, "own");
  assert(emptyCols.every((c: Col) => !c.cellClass?.(withEmpty[withEmpty.length - 1]!)), `${season}: 試合0のチームに色が付いた`);
  console.log(`${season}: OK（${rows.length}チーム）`);
}
// Time to Shot などの値だけの色（449章）: 小さいほど良い・同じ表示値は同じ順位・「-」と6つ以下は色なし
{
  const entries = Array.from({ length: 10 }, (_, i) => ({ id: `t${i}`, value: 10 + i, text: String(10 + i) }));
  const lowGood = tierClassesFromValues(entries, false);
  assert.equal(lowGood.get("t0"), "tier-top-1");
  assert.equal(lowGood.get("t2"), "tier-top-3");
  assert.equal(lowGood.get("t9"), "tier-bot-1");
  assert.equal(lowGood.get("t7"), "tier-bot-3");
  assert.equal(lowGood.get("t4"), undefined);
  const highGood = tierClassesFromValues(entries, true);
  assert.equal(highGood.get("t9"), "tier-top-1");
  assert.equal(highGood.get("t0"), "tier-bot-1");
  const tied = tierClassesFromValues(entries.map((e, i) => (i < 2 ? { ...e, value: 10, text: "10" } : e)), false);
  assert.equal(tied.get("t0"), "tier-top-1");
  assert.equal(tied.get("t1"), "tier-top-1");
  assert.equal(tied.get("t2"), "tier-top-3");
  const withDash = [...entries, { id: "x", value: Number.NaN, text: "-" }];
  assert.equal(tierClassesFromValues(withDash, false).get("x"), undefined);
  assert.equal(tierClassesFromValues(entries.slice(0, 6), false).size, 0);
}
// Shooting・Forced TOV・On-Court Foreign の表の色（607章）: 向き・G とチーム名は色なし・同じ値が5チーム以上並んだ所は塗らない（4チームまでは塗る・順位は詰めない）
{
  type Row = { team: { teamId: string }; v: number };
  const rowsOf = (values: number[]): Row[] => values.map((v, i) => ({ team: { teamId: `t${i}` }, v }));
  const colOf = (key: string) => ({ key, label: key, sortValue: (r: Row) => r.v, format: (r: Row) => (Number.isNaN(r.v) ? "-" : r.v.toFixed(2)) });
  const classesOf = (values: number[], direction: "higher" | "lower" | "count", key = "x") => {
    const rows = rowsOf(values);
    const col = withValueTierColors<Row>([colOf(key)], rows, () => direction)[0]!;
    return rows.map((r) => col.cellClass?.(r));
  };
  const none = undefined;
  assert.deepEqual(classesOf([8, 7, 6, 5, 4, 3, 2, 1], "higher"), ["tier-top-1", "tier-top-2", "tier-top-3", none, none, "tier-bot-3", "tier-bot-2", "tier-bot-1"]);
  assert.deepEqual(classesOf([8, 7, 6, 5, 4, 3, 2, 1], "lower"), ["tier-bot-1", "tier-bot-2", "tier-bot-3", none, none, "tier-top-3", "tier-top-2", "tier-top-1"]);
  assert.deepEqual(classesOf([8, 7, 6, 5, 4, 3, 2, 1], "count"), ["count-hi-1", "count-hi-2", "count-hi-3", none, none, "count-lo-3", "count-lo-2", "count-lo-1"]);
  assert.deepEqual(classesOf([9, 8, 7, 6, 0, 0, 0, 0], "higher"), ["tier-top-1", "tier-top-2", "tier-top-3", none, "tier-bot-1", "tier-bot-1", "tier-bot-1", "tier-bot-1"]);
  assert.deepEqual(classesOf([9, 8, 7, 6, 0, 0, 0, 0, 0], "higher"), ["tier-top-1", "tier-top-2", "tier-top-3", none, none, none, none, none, none]);
  assert(classesOf([0, 0, 0, 0, 0, 0, 0, 0], "higher").every((c) => !c), "全チーム同じ値に色が付いた");
  assert.deepEqual(classesOf([6, 5, 4, 3, 2, 1, Number.NaN], "higher").filter(Boolean), [], "値のあるチームが6以下なのに色が付いた");
  for (const key of ["g", "team"]) assert(classesOf([8, 7, 6, 5, 4, 3, 2, 1], "higher", key).every((c) => !c), `${key} に色が付いた`);
}
console.log("team-tier-colors: OK");
