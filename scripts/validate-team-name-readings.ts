/**
 * チーム名の読み仮名（src/lib/teamNameReadings.ts）の確認:
 * 略称のすべてに読みがあり、余分な項目が無く、読みはひらがな（と長音記号）だけ
 */
import { readFileSync } from "node:fs";
import { TEAM_NAME_READINGS } from "../src/lib/teamNameReadings.ts";
import { TEAM_SHORT_NAMES } from "../shared/teamNames.ts";

// 旧名称の略称は export されていない。shared/teamNames.ts は保存キーの対象で、ここのためには変えないので、定義の文字を読む
const source = readFileSync(new URL("../shared/teamNames.ts", import.meta.url), "utf8");
const block = source.match(/const FORMER_NAME_SHORT_NAMES[^=]*=\s*\{([\s\S]*?)\n\};/)?.[1] ?? "";
const former = [...block.matchAll(/:\s*"([^"]+)"/g)].map((m) => m[1]!);
if (former.length === 0) {
  console.log("NG 旧名称の略称の定義が読めない");
  process.exit(1);
}

const shortNames = new Set([...Object.values(TEAM_SHORT_NAMES), ...former]);
const missing = [...shortNames].filter((n) => !TEAM_NAME_READINGS[n]);
const extra = Object.keys(TEAM_NAME_READINGS).filter((n) => !shortNames.has(n));
const notKana = Object.entries(TEAM_NAME_READINGS).filter(([, r]) => !/^[ぁ-ゖー]+$/.test(r));

console.log(`略称 ${shortNames.size}件 / 読み仮名 ${Object.keys(TEAM_NAME_READINGS).length}件`);
if (missing.length) console.log("NG 読みが無い:", missing.join("・"));
if (extra.length) console.log("NG 略称に無い項目:", extra.join("・"));
if (notKana.length) console.log("NG ひらがなでない:", notKana.map(([n, r]) => `${n}=${r}`).join("・"));
if (missing.length || extra.length || notKana.length) process.exit(1);
console.log("すべて通りました");
