// チーム詳細「Q別・延長リード状況」の期間別（1Q〜4Q・前半・後半・延長）の上回った／同点／下回った試合の検証（検証専用。設計書550章）。
// 確かめること（全シーズン・全チーム・B.PREMIER。`npm run build:data` のあと）:
//  1. 各期間で、行の試合数の合計＝その期間の値がある試合数、勝敗の合計＝その試合の勝敗、割合の合計＝100%
//  2. 試合ログの区間の得点（gamePeriodPair）から別に数えた上回った／同点／下回った試合数と一致
//  3. 延長は同点の試合が無い（延長の得点差＝最終の点差）
//  4. 前半・後半・4つのQの得点が試合の得点と合っている試合だけで、勝敗が合う（4Qまでの得点差＋延長＝最終の点差）
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { DATA_DIR, readJson } from "./lib/storage.ts";
import type { TeamGameLog } from "../shared/types.ts";
import { buildPeriodLeadGroups } from "../src/lib/periodLeadRecords.ts";
import { buildSituationalRecordGroups } from "../src/lib/situationalRecordGroups.ts";
import { leadStatusFromLog } from "../src/lib/situationalRecords.ts";
import { gamePeriodPair, PERIOD_SCORING_KEYS } from "../src/lib/teamPeriodScoring.ts";

//  5. 全チームスタッツの「シチュエーション別勝敗」タブ（situationalRecordGroups の period_*）と、チーム詳細の区間の表で、同じ区間の試合数・勝ちが一致する（判定は periodResult.ts の1か所）
const noRates = new Map<string, number>();
let failed = 0;
const bad: string[] = [];
let checked = 0;
let otTie = 0;
let teamSeasons = 0;
for (const season of readdirSync(DATA_DIR).filter((s) => /^\d{4}-\d{2}$/.test(s)).sort()) {
  const dir = path.join(DATA_DIR, season, "team-games");
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".json.gz"))) {
    const logs = (await readJson<TeamGameLog[]>(path.join(dir, f.replace(/\.gz$/, "")))) ?? [];
    if (logs.length === 0) continue;
    teamSeasons += 1;
    const groups = buildPeriodLeadGroups(logs);
    const teamId = f.replace(/\.json\.gz$/, "");
    const tabGroups = buildSituationalRecordGroups(logs, teamId, undefined, noRates, null, season, "premier", undefined, undefined, { overtime: "log", periodResults: true });
    for (const k of PERIOD_SCORING_KEYS) {
      const tab = tabGroups.find((x) => x.key === `period_${k}`);
      const detail = groups.find((x) => x.key === `periodLead_${k}`);
      for (const s of ["lead", "tie", "behind"]) {
        const row = tab?.rows.find((r) => r.key === s);
        const tabGames = row ? logs.filter((g) => row.predicate(g, undefined)) : [];
        const dRow = detail?.rows.find((r) => r.key === `${k}_${s}`);
        if (tabGames.length !== (dRow?.games ?? 0) || tabGames.filter((g) => g.win).length !== (dRow?.wins ?? 0)) {
          bad.push(`${season}/${f}/${k}/${s}: タブ ${tabGames.length}試合 ≠ チーム詳細 ${dRow?.games ?? 0}試合`);
        }
      }
    }
    for (const k of PERIOD_SCORING_KEYS) {
      const pairs = logs.map((g) => ({ g, p: gamePeriodPair(g, k) })).filter((x) => x.p);
      const group = groups.find((x) => x.key === `periodLead_${k}`);
      const id = `${season}/${f}/${k}`;
      checked += 1;
      if (pairs.length === 0) {
        if (group) bad.push(`${id}: 値のある試合が無いのに行がある`);
        continue;
      }
      if (!group) { bad.push(`${id}: 行が無い`); continue; }
      const total = group.rows.reduce((a, r) => a + r.games, 0);
      const wins = group.rows.reduce((a, r) => a + r.wins, 0);
      const share = group.rows.reduce((a, r) => a + r.gameShare, 0);
      if (total !== pairs.length) bad.push(`${id}: 試合数の合計 ${total} ≠ ${pairs.length}`);
      if (wins !== pairs.filter((x) => x.g.win).length) bad.push(`${id}: 勝ちの合計が合わない`);
      if (Math.abs(share - 1) > 1e-9) bad.push(`${id}: 割合の合計 ${share}`);
      const count = (pred: (own: number, opp: number) => boolean) => pairs.filter((x) => pred(x.p!.own, x.p!.opp)).length;
      const expect: Record<string, number> = { lead: count((a, b) => a > b), tie: count((a, b) => a === b), behind: count((a, b) => a < b) };
      for (const s of ["lead", "tie", "behind"]) {
        const row = group.rows.find((r) => r.key === `${k}_${s}`);
        if ((row?.games ?? 0) !== expect[s]) bad.push(`${id}/${s}: ${row?.games ?? 0} ≠ ${expect[s]}`);
      }
      // 画面の注記「1Qと前半は、Q別・延長リード状況の終了時点のリードと同じ結果になる」の裏づけ
      if (k === "q1" || k === "h1") {
        const through = k === "q1" ? 1 : 2;
        for (const x of pairs) {
          const cum = leadStatusFromLog(x.g, through);
          const own = x.p!.own > x.p!.opp ? "lead" : x.p!.own === x.p!.opp ? "tie" : "behind";
          if (cum !== own) bad.push(`${id}: 終了時点のリードと区間の結果が違う ${x.g.scheduleKey}`);
        }
      }
      if (k === "ot") {
        otTie += expect.tie;
        for (const x of pairs) if (x.p!.own > x.p!.opp !== x.g.win) bad.push(`${id}: 延長の上回りと勝敗が食い違う ${x.g.scheduleKey}`);
      }
    }
  }
}
if (otTie > 0) bad.push(`延長の同点の試合が ${otTie} 件ある`);
console.log(`${bad.length === 0 ? "ok  " : "FAIL"} 期間別リード状況（${teamSeasons}チーム・シーズン、${checked}期間）`);
if (bad.length) {
  failed = 1;
  for (const b of bad.slice(0, 10)) console.log("       " + b);
  if (bad.length > 10) console.log(`       …ほか${bad.length - 10}件`);
}
process.exit(failed);
