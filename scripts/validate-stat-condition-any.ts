// スタッツの条件の書き方（DESIGN.md 494章）: 合わせ方が「すべて」のときは同じ項目の以上・以下を「3PM 3〜5」の範囲にまとめ、
// 「どれか」のときはまとめずに「3PM 3以上 または 3PM 5以下」と1つずつ書く（1試合記録・シーズン成績・達成記録で同じ）
import { mergedStatConditionLabels, statConditionJoiner, type StatConditionItem, type StatConditionsState } from "../src/lib/statConditions.ts";

type Row = { tpm: number; pts: number };
const item = (key: keyof Row, label: string): StatConditionItem<Row> => ({
  key,
  label,
  group: "Traditional",
  kind: "count",
  unit: "",
  suffix: "",
  display: (r: Row) => String(r[key]),
});
const ITEMS = [item("tpm", "3PM"), item("pts", "PTS")];

let failures = 0;
function check(name: string, state: StatConditionsState, expected: string, opts: { mergeByKey?: boolean } = {}) {
  const got = mergedStatConditionLabels(state, ITEMS, opts).join(statConditionJoiner(state.match));
  const ok = got === expected;
  if (!ok) failures += 1;
  console.log(`${ok ? "ok" : "NG"}  ${name}: ${got}${ok ? "" : `（期待: ${expected}）`}`);
}
const cond = (id: number, key: string, op: "gte" | "lte", value: string) => ({ id, key, op, value });
const range = [cond(1, "tpm", "gte", "3"), cond(2, "tpm", "lte", "5")];

for (const mergeByKey of [false, true]) {
  const tag = mergeByKey ? "（達成記録）" : "";
  check(`すべて・範囲にまとめる${tag}`, { match: "all", conditions: range }, "3PM 3〜5", { mergeByKey });
  check(`どれか・1つずつ書く${tag}`, { match: "any", conditions: range }, "3PM 3以上 または 3PM 5以下", { mergeByKey });
  check(`どれか・別の項目${tag}`, { match: "any", conditions: [cond(1, "tpm", "gte", "3"), cond(2, "pts", "gte", "20")] }, "3PM 3以上 または PTS 20以上", { mergeByKey });
  check(`すべて・別の項目${tag}`, { match: "all", conditions: [cond(1, "tpm", "gte", "3"), cond(2, "pts", "gte", "20")] }, "3PM 3以上／PTS 20以上", { mergeByKey });
}

if (failures > 0) {
  console.error(`NG: ${failures} 件`);
  process.exit(1);
}
console.log("OK: スタッツの条件の書き方");
