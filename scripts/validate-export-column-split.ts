// 横に長い表を列で分けて複数枚の保存画像にする計算（DESIGN.md 545章）の検証。画面・通信なしの純粋な部分だけを確かめる。
// 使い方: npm run validate:export-column-split。1つでも食い違いがあれば終了コード1
import { COLUMN_SPLIT_MAX_WIDTH, partFilename, planColumnParts } from "../src/lib/exportColumnSplit.ts";

let failures = 0;
function eq(label: string, actual: unknown, expected: unknown): void {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) {
    failures += 1;
    console.log(`NG ${label}\n   実際: ${JSON.stringify(actual)}\n   期待: ${JSON.stringify(expected)}`);
  } else console.log(`OK ${label}`);
}

const cols = (n: number, w: number) => Array.from({ length: n }, () => w);

// 1枚に収まる表は分けない
eq("収まるときは1枚", planColumnParts([100, 100, ...cols(10, 100)], 2), [[2, 12]]);
eq("上限ちょうどは1枚", planColumnParts([100, 100, ...cols(14, 100)], 2, 1600), [[2, 16]]);
eq("固定の列しか無い表は分けない", planColumnParts([100, 100], 2), [[2, 2]]);

// 分ける: 固定の列を除いた幅が上限の残りを超えたら、最小の枚数で、幅がそろうように
const wide = [100, 100, ...cols(27, 100)];
const parts = planColumnParts(wide, 2);
eq("枚数は最小（27列×100・上限の残り1400 → 2枚）", parts.length, 2);
eq("すべての列がちょうど1回ずつ入る", parts.flat().length === 4 && parts[0]![0] === 2 && parts[0]![1] === parts[1]![0] && parts[1]![1] === 29, true);
eq("どの枚も上限の残りに収まる", parts.every(([s, e]) => (e - s) * 100 <= COLUMN_SPLIT_MAX_WIDTH - 200), true);

// まとまりの境目で切る
eq("まとまりを途中で切らない（8列×3まとまりで1枚13列まで → 3枚）", planColumnParts([100, 100, ...cols(24, 100)], 2, 1500, new Set([10, 18])).map(([s, e]) => e - s), [8, 8, 8]);
eq("境目で切って2枚（6列・9列・12列で上限の残り21列 → 6+9 と 12）", planColumnParts([100, 100, ...cols(27, 100)], 2, 2300, new Set([8, 17])), [[2, 17], [17, 29]]);

// 1つのまとまりが1枚に収まらなければ列の間で切る
const big = planColumnParts([100, ...cols(40, 100)], 1, 1100, new Set());
eq("境目の指定が空でも収まるように切る", big.every(([s, e]) => (e - s) * 100 <= 1000), true);
eq("切った枚数は最小", big.length, 4);

// ファイル名
eq("1枚のときは名前を変えない", partFilename("a.png", 0, 1), "a.png");
eq("2枚目", partFilename("a_b.png", 1, 3), "a_b_2of3.png");
eq("拡張子が無いとき", partFilename("abc", 0, 2), "abc_1of2");

if (failures > 0) {
  console.log(`\n${failures}件の食い違いがあります`);
  process.exit(1);
}
console.log("\nすべて一致しました");
