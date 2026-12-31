// 図解の散布図の「傾向線」の検証。傾き・切片・r を別の式で計算した値と比べ、線を引けない場合・枠の中に収まる端・文字・URL を確かめる。
// 使い方: npm run validate:figure-trend
import assert from "node:assert/strict";
import { buildTrend, trendCodec, trendSegment, trendText } from "../src/lib/figureTrend";

const near = (a: number, b: number, label: string) => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${label}: ${a} と ${b}`);
let seed = 7;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// 別の式（平均との差を使わず、合計だけで解く）と一致する
for (let k = 0; k < 200; k++) {
  const pts = Array.from({ length: 2 + Math.floor(rand() * 60) }, () => ({ x: rand() * 40 - 10, y: rand() * 100 - 30 }));
  const s = (f: (p: { x: number; y: number }) => number) => pts.reduce((a, p) => a + f(p), 0), n = pts.length;
  const cov = n * s(p => p.x * p.y) - s(p => p.x) * s(p => p.y), vx = n * s(p => p.x ** 2) - s(p => p.x) ** 2, vy = n * s(p => p.y ** 2) - s(p => p.y) ** 2;
  const t = buildTrend(pts), slope = cov / vx;
  assert.ok(Math.abs(t.line!.slope - slope) < 1e-6 * Math.max(1, Math.abs(slope)) && Math.abs(t.r! - cov / Math.sqrt(vx * vy)) < 1e-6, "傾き・r");
  assert.ok(Math.abs(t.line!.intercept - (s(p => p.y) - slope * s(p => p.x)) / n) < 1e-5 * Math.max(1, Math.abs(slope)), "切片");
  assert.equal(t.count, n);
  // 枠に収まる端: 範囲の中にあり、線の上にある
  const box = { x: { min: rand() * 10 - 10, max: 5 + rand() * 10 }, y: { min: rand() * 30, max: 31 + rand() * 40 } };
  const seg = trendSegment(t.line!, box.x, box.y);
  const hits = Array.from({ length: 2001 }, (_, i) => t.line!.intercept + t.line!.slope * (box.x.min + (box.x.max - box.x.min) * i / 2000)).some(y => y > box.y.min && y < box.y.max);
  if (hits) assert.ok(seg, "枠を通る線は出す");
  for (const p of seg ?? []) {
    near(p.y, t.line!.intercept + t.line!.slope * p.x, "線の上");
    assert.ok(p.x >= box.x.min - 1e-9 && p.x <= box.x.max + 1e-9 && p.y >= box.y.min - 1e-6 && p.y <= box.y.max + 1e-6, "枠の中");
  }
}
// 線を引けない・r を出せない
assert.deepEqual(buildTrend([]), { count: 0, line: null, r: null });
assert.deepEqual(buildTrend([{ x: 1, y: 2 }]), { count: 1, line: null, r: null });
assert.deepEqual(buildTrend([0.1, 0.1, 0.1].map((x, y) => ({ x, y }))), { count: 3, line: null, r: null }, "横軸が全部同じ（0.1 の平均は小数の誤差が出る）");
assert.deepEqual(buildTrend([1, 2, 3].map(x => ({ x, y: 0.1 }))), { count: 3, line: { slope: 0, intercept: 0.1 }, r: null }, "縦軸が全部同じ");
// 枠を通らない線・水平の線
assert.equal(trendSegment({ slope: 0, intercept: 5 }, { min: 0, max: 1 }, { min: 6, max: 7 }), null);
assert.deepEqual(trendSegment({ slope: 0, intercept: 5 }, { min: 0, max: 1 }, { min: 4, max: 7 }), [{ x: 0, y: 5 }, { x: 1, y: 5 }]);
assert.equal(trendSegment({ slope: 1, intercept: 100 }, { min: 0, max: 1 }, { min: 0, max: 1 }), null);
// 文字と URL
assert.equal(trendText({ count: 26, line: null, r: 0.584 }, "チーム"), "r = +0.58（26チーム）");
assert.equal(trendText({ count: 216, line: null, r: -0.596 }, "人"), "r = -0.60（216人）");
assert.equal(trendText({ count: 1, line: null, r: null }, "人"), "r = -（1人）");
const q = new URLSearchParams(); trendCodec.write(q, "off"); assert.equal(q.toString(), "", "「なし」は URL に書かない");
trendCodec.write(q, "on"); assert.equal(q.toString(), "tl=on"); assert.equal(trendCodec.read(q), "on");
console.log("傾向線: 傾き・切片・r（別の式と200組）、引けない場合、枠の中の端、文字、URL OK");
