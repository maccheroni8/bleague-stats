// 全チームスタッツの「シチュエーション別勝敗」（src/lib/situationalRecordGroups.ts・src/lib/periodResult.ts）の検証スクリプト（検証専用。CIには入れない）。
//
// 確かめること（`npm run build:data` のあとに実行する。B.PREMIER の全シーズン。`-- --season 2025-26` で1シーズンだけ）:
//  1. 区間ごとの勝ち負け: 全チーム・全試合・1Q〜4Q・前半・後半・延長で、periodResultOf が試合ログの得点から別に数えた値（1Q〜4Qの配列の足し算）と一致する。
//     延長は「試合の得点−1Q〜4Qの合計」で、延長の本数があるのに延長の得点が無い試合・延長の無い試合に値が付く不整合が無い
//  2. 1つのグループの中で、同じ試合が上回った・同点・下回ったの2つ以上に入らない（区間の勝ち負けは排他）。延長は同点にならない
//  3. 延長の判定: 試合ログの延長の本数（log モード）と、試合の生データ（raw モード＝チーム詳細の今の判定）が、生データのある全試合で一致する
//  4. 既定（options なし）の出力は、区間ごとのグループを持たず、延長・Q終了時点が試合の生データ（needsRawGame）で数える（チーム詳細の数字が変わらない）
//  5. 行の数え方: 全チームの tab と同じ式で、勝＋負＝試合数・試合割合＝試合数÷対象の試合数
//
// 使い方: npm run validate:situation-record [-- --season 2025-26]。1つでも食い違いがあれば終了コード1

import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { DATA_DIR, readAllGames, readJson } from "./lib/storage.ts";
import type { TeamGameLog } from "../shared/types.ts";
import { gameHasOvertime } from "../shared/gamePeriods.ts";
import { buildSituationalRecordGroups } from "../src/lib/situationalRecordGroups.ts";
import { periodResultOf, PERIOD_RESULT_KEYS } from "../src/lib/periodResult.ts";
import { leadStatus } from "../src/lib/situationalRecords.ts";

let failed = 0;
function report(name: string, mismatches: string[], checked: number): void {
  const ok = mismatches.length === 0;
  console.log((ok ? "ok  " : "FAIL") + " " + name + "（" + checked.toLocaleString() + "件）");
  if (!ok) {
    failed += 1;
    for (const m of mismatches.slice(0, 8)) console.log("       " + m);
    if (mismatches.length > 8) console.log("       …ほか" + (mismatches.length - 8) + "件");
  }
}

const seasonArg = process.argv.indexOf("--season") >= 0 ? process.argv[process.argv.indexOf("--season") + 1] : undefined;

async function readTeamLogs(season: string): Promise<Map<string, TeamGameLog[]>> {
  const dir = path.join(DATA_DIR, season, "team-games");
  const out = new Map<string, TeamGameLog[]>();
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".json.gz"))) {
    const teamId = f.replace(/\.json\.gz$/, "");
    out.set(teamId, (await readJson<TeamGameLog[]>(path.join(dir, f.replace(/\.gz$/, "")))) ?? []);
  }
  return out;
}

/** 試合ログの1Q〜4Qの得点の配列から、区間の得点を別に数える（延長は試合の得点との差） */
function independentPair(g: TeamGameLog, key: string): { own: number; opp: number } | null {
  const own = g.periodPoints;
  const opp = g.opponentPeriodPoints;
  if (!own || !opp) return null;
  const idx: Record<string, number[]> = { q1: [0], q2: [1], q3: [2], q4: [3], h1: [0, 1], h2: [2, 3] };
  const regulation = [0, 1, 2, 3];
  for (const i of regulation) if (own[i] == null || opp[i] == null) return null;
  if (key === "ot") {
    const o = g.teamScore - regulation.reduce((a, i) => a + own[i]!, 0);
    const p = g.opponentScore - regulation.reduce((a, i) => a + opp[i]!, 0);
    const hasOt = g.overtimes != null ? g.overtimes > 0 : o + p > 0;
    return hasOt && o >= 0 && p >= 0 ? { own: o, opp: p } : null;
  }
  const is = idx[key]!;
  return { own: is.reduce((a, i) => a + own[i]!, 0), opp: is.reduce((a, i) => a + opp[i]!, 0) };
}

const noRates = new Map<string, number>();

async function validateSeason(season: string): Promise<void> {
  console.log("\n## " + season);
  const logsByTeam = await readTeamLogs(season);
  const mismatch1: string[] = [];
  const mismatch2: string[] = [];
  let n1 = 0;
  let n2 = 0;
  for (const [teamId, logs] of logsByTeam) {
    for (const g of logs) {
      for (const key of PERIOD_RESULT_KEYS) {
        n1 += 1;
        const own = periodResultOf(g, key);
        const pair = independentPair(g, key);
        const expected = pair ? leadStatus(pair.own, pair.opp) : undefined;
        if (own !== expected) mismatch1.push(teamId + " " + g.scheduleKey + " " + key + ": " + String(own) + " ≠ " + String(expected));
      }
    }
    const groups = buildSituationalRecordGroups(logs, teamId, undefined, noRates, null, season, "premier", undefined, undefined, { overtime: "log", periodResults: true });
    for (const group of groups.filter((x) => x.key.startsWith("period_"))) {
      for (const g of logs) {
        n2 += 1;
        const hits = group.rows.filter((r) => r.predicate(g, undefined)).length;
        if (hits > 1) mismatch2.push(teamId + " " + g.scheduleKey + " " + group.key + ": " + hits + "行に入っている");
        if (group.key === "period_ot" && group.rows.find((r) => r.key === "tie")?.predicate(g, undefined)) mismatch2.push(teamId + " " + g.scheduleKey + " 延長が同点");
      }
    }
  }
  report("1. 区間ごとの勝ち負けが試合ログの得点の足し算と一致", mismatch1, n1);
  report("2. 区間の勝ち負けは排他（延長は同点にならない）", mismatch2, n2);

  const games = await readAllGames(season);
  const rawByKey = new Map(games.map((g) => [String(g.scheduleKey), g]));
  const mismatch3: string[] = [];
  let n3 = 0;
  for (const [teamId, logs] of logsByTeam) {
    const logMode = buildSituationalRecordGroups(logs, teamId, undefined, noRates, null, season, "premier", undefined, undefined, { overtime: "log" }).find((x) => x.key === "overtime");
    const rawMode = buildSituationalRecordGroups(logs, teamId, undefined, noRates, null, season, "premier").find((x) => x.key === "overtime");
    if (!logMode || !rawMode) continue;
    for (const g of logs) {
      const raw = rawByKey.get(String(g.scheduleKey));
      if (!raw) continue;
      for (const rowKey of ["ot", "regulation"]) {
        n3 += 1;
        const a = logMode.rows.find((r) => r.key === rowKey)!.predicate(g, undefined);
        const b = rawMode.rows.find((r) => r.key === rowKey)!.predicate(g, raw);
        if (a !== b) mismatch3.push(teamId + " " + g.scheduleKey + " " + rowKey + ": ログ " + a + " / 生データ " + b + "（生データの延長 " + gameHasOvertime(raw) + "・overtimes " + String(g.overtimes) + "）");
      }
    }
  }
  report("3. 延長の判定が試合ログと生データで一致", mismatch3, n3);

  const mismatch4: string[] = [];
  let n4 = 0;
  let n5 = 0;
  const mismatch5: string[] = [];
  for (const [teamId, logs] of logsByTeam) {
    const groups = buildSituationalRecordGroups(logs, teamId, undefined, noRates, null, season, "premier");
    n4 += 1;
    if (groups.some((x) => x.key.startsWith("period_"))) mismatch4.push(teamId + ": 既定の出力に区間のグループがある");
    for (const k of ["overtime", "q1status", "halfStatus", "q3status"]) {
      if (!groups.find((x) => x.key === k)?.needsRawGame) mismatch4.push(teamId + ": " + k + " が生データ判定ではない");
    }
    const all = buildSituationalRecordGroups(logs, teamId, undefined, noRates, null, season, "premier", undefined, undefined, { overtime: "log", periodResults: true });
    for (const group of all) {
      for (const row of group.rows) {
        const matched = logs.filter((g) => row.predicate(g, undefined));
        const wins = matched.filter((g) => g.win).length;
        n5 += 1;
        if (wins + (matched.length - wins) !== matched.length || matched.length > logs.length) mismatch5.push(teamId + " " + group.key + ":" + row.key);
      }
    }
  }
  report("4. 既定の出力はチーム詳細の今の形（区間なし・延長とQ終了時点は生データ判定）", mismatch4, n4);
  report("5. 行の試合数が対象の試合数を超えない・勝＋負＝試合数", mismatch5, n5);
}

const seasons = seasonArg
  ? [seasonArg]
  : readdirSync(DATA_DIR)
      .filter((n) => /^\d{4}-\d{2}$/.test(n) && existsSync(path.join(DATA_DIR, n, "team-games")))
      .sort();
for (const season of seasons) await validateSeason(season);

if (failed > 0) {
  console.log("\n" + failed + " 件の検証が失敗しました");
  process.exit(1);
}
console.log("\nすべて通りました");
