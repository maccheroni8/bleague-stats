// バイウィークの区間の並び（設計書533章）の検証。全シーズン・両リーグの実データで、
// ・重ならない区間は時期の順（終わりの日が早い順）に並ぶ
// ・またぐ区間は、それがまたいでいる区間のうち最後の区間（終わりが同じ区間）のすぐ後ろ
// ・区間の番号（no）は並びを変える前の番号（重ならない区間が 0…、続けてまたぐ区間）で、重ならず、キー（p0・biweek-0）がそのまま作れる
// を確かめる。画面だけの部品の検証（保存キーに関係しない）。
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import type { GameSummary } from "../shared/types";
import { leagueBiweekPeriods, biweekSituationGroup } from "../src/lib/biweekSituation";
import { biweekPeriodNo } from "../src/lib/situational";

const DATA = path.resolve("data");
const rj = (p: string) => {
  if (existsSync(p)) return JSON.parse(p.endsWith(".gz") ? gunzipSync(readFileSync(p)).toString("utf8") : readFileSync(p, "utf8"));
  if (existsSync(p + ".gz")) return JSON.parse(gunzipSync(readFileSync(p + ".gz")).toString("utf8"));
  return null;
};
let ok = 0, failures = 0, spanSeasons = 0;
const check = (label: string, good: boolean, detail = "") => {
  if (good) ok += 1;
  else { failures += 1; if (failures <= 40) console.error(`NG ${label} ${detail}`); }
};
const endKey = (end: string | null) => end ?? "9999-99-99";

const seasons = readdirSync(DATA).filter((d) => /^\d{4}-\d{2}$/.test(d)).sort();
for (const season of seasons) {
  for (const league of ["premier", "one"] as const) {
    const dir = league === "premier" ? path.join(DATA, season) : path.join(DATA, season, "one");
    const summaries = rj(path.join(dir, "games-summary.json")) as GameSummary[] | null;
    if (!summaries) continue;
    const schedule = rj(path.join(dir, "schedule.json"));
    const periods = leagueBiweekPeriods(summaries, schedule);
    const label = `${season} ${league}`;
    if (periods.length === 0) continue;
    const plain = periods.filter((p) => !p.spansBreak);
    const spans = periods.filter((p) => p.spansBreak);
    if (spans.length) spanSeasons += 1;
    // 重ならない区間は時期の順
    for (let i = 1; i < plain.length; i++) check(`${label} 重ならない区間の並び`, endKey(plain[i - 1]!.end) < endKey(plain[i]!.end), `${plain[i - 1]!.label} → ${plain[i]!.label}`);
    // またぐ区間は、終わりが同じ重ならない区間のすぐ後ろ（同じ所に複数あれば始まりの早い順）
    for (const span of spans) {
      const i = periods.indexOf(span);
      let j = i - 1;
      while (j >= 0 && periods[j]!.spansBreak) j -= 1;
      const before = periods[j];
      check(`${label} またぐ区間の位置`, !!before && endKey(before.end) === endKey(span.end), `${span.label} の前: ${before?.label ?? "なし"}`);
    }
    // 番号: 重ならない区間は時期の順に 0…、またぐ区間はそのあと。重ならない
    const nos = periods.map((p, i) => biweekPeriodNo(p, i));
    check(`${label} 番号が重ならない`, new Set(nos).size === nos.length, nos.join(","));
    plain.forEach((p, i) => check(`${label} 重ならない区間の番号`, p.no === i, `${p.label} ${p.no}`));
    check(`${label} またぐ区間の番号`, spans.every((p) => (p.no ?? -1) >= plain.length), spans.map((p) => `${p.label}:${p.no}`).join(","));
    // 呼び名（設計書535章）: 季の中で重ならない・同じ休みは前の区間の「〜X前」と次の区間の「X以降〜」で同じ X
    const labels = periods.map((p) => p.label);
    check(`${label} 区間名が重ならない`, new Set(labels).size === labels.length, labels.join(","));
    for (let i = 1; i < plain.length; i++) {
      const prev = plain[i - 1]!.label;
      const next = plain[i]!.label;
      const endName = prev.slice(prev.lastIndexOf("〜") + 1).replace(/前$/, "");
      const startName = next.slice(0, next.indexOf("以降〜"));
      check(`${label} 前後の区間で同じ休みの名前`, endName !== "" && endName === startName, `${prev} → ${next}`);
    }
    const keys: string[] =biweekSituationGroup<{ date: string }>(periods).rows.map((r: { key: string }) => r.key);
    check(`${label} シチュエーションのキー`, keys.every((k: string, i: number) => k === `p${nos[i]}`), keys.join(","));
  }
}
console.log(`validate:biweek-order ${ok}件OK、失敗${failures}件（またぐ区間のある季・リーグ ${spanSeasons}）`);
if (failures > 0 || spanSeasons === 0) process.exit(1);
