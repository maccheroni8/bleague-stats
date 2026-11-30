// 図解の散布図の「目盛りを手で決める」「重なり順」の検証（データは読まない）。使い方: npm run validate:figure-axis-range
import assert from "node:assert/strict";
import { applyAxisRange, axisRangeCodec, inAxisDomain, NO_AXIS_RANGE, parseAxisInput } from "../src/lib/figureAxisRange";
import { effectiveOverlap, orderByOverlap, overlapCodec } from "../src/lib/figureOverlap";
import { freeAxisDomain, type FreeAxisKind } from "../src/lib/figureTeamFree";

const num: FreeAxisKind = { unit: "number", scale: 1, signed: false, digits: 2 };
const time: FreeAxisKind = { unit: "time", scale: 60, signed: false, digits: 0 };
const auto = freeAxisDomain([1.2, 14.7], num, false);

// 空欄は今の自動のまま
assert.equal(applyAxisRange(auto, NO_AXIS_RANGE, num, 14).domain, auto);
// 刻みだけ: 倍数に置き、数字・補助線はすべての刻みに出す
const s = applyAxisRange(auto, { min: null, max: null, step: 2 }, num, 14);
assert.ok(s.domain.labelAll && s.domain.step === 2 && s.domain.ticks.every(t => t % 2 === 0));
assert.ok(s.domain.min <= auto.min && s.domain.max >= auto.max);
// 最小・最大・刻み
const r = applyAxisRange(auto, { min: 2, max: 12, step: 2 }, num, 14);
assert.deepEqual(r.domain.ticks, [2, 4, 6, 8, 10, 12]);
assert.ok(inAxisDomain(12, r.domain) && !inAxisDomain(12.5, r.domain) && !inAxisDomain(1.9, r.domain));
// 細かすぎる刻みは間引く
const t = applyAxisRange(auto, { min: 0, max: 20, step: 0.5 }, num, 8);
assert.ok(t.thinnedTo !== null && t.domain.ticks.length <= 8);
// 矛盾は自動に戻す
const bad = applyAxisRange(auto, { min: 10, max: 5, step: null }, num, 14);
assert.ok(bad.problem && bad.domain.min === auto.min);
assert.ok(applyAxisRange(auto, { min: null, max: null, step: 0 }, num, 14).problem);
// 時間は分で入れる
assert.equal(parseAxisInput("20:15", time), 20.25);
assert.equal(parseAxisInput("２０", time), 20);
assert.equal(applyAxisRange(freeAxisDomain([600, 1500], time, false), { min: 10, max: 25, step: 5 }, time, 14).domain.min, 600);
// URL
const p = new URLSearchParams();
axisRangeCodec("k").write(p, { min: null, max: 30, step: 5 });
assert.equal(p.get("k"), ",30,5");
assert.deepEqual(axisRangeCodec("k").read(p), { min: null, max: 30, step: 5 });
assert.equal(axisRangeCodec("k").read(new URLSearchParams("k=,,")), undefined);

// 重なり順: あとに描くほど上。第1で同値なら第2、値なしは最下
const pts = [{ id: "a", v: 3, w: 1, h: false }, { id: "b", v: 5, w: 9, h: false }, { id: "c", v: 5, w: 2, h: true }, { id: "d", v: null as number | null, w: 0, h: false }];
const val = (rule: { item: string }, q: (typeof pts)[number]) => (rule.item === "hl" ? (q.h ? 1 : 0) : rule.item === "v" ? q.v : q.w);
assert.deepEqual(orderByOverlap(pts, [{ item: "v", dir: "desc" }, { item: "w", dir: "desc" }], val).map(q => q.id), ["d", "a", "c", "b"]);
assert.deepEqual(orderByOverlap(pts, [{ item: "v", dir: "asc" }], val).map(q => q.id), ["d", "b", "c", "a"]);
assert.deepEqual(orderByOverlap(pts, [{ item: "hl", dir: "desc" }], val).map(q => q.id), ["a", "b", "d", "c"]);
assert.deepEqual(orderByOverlap(pts, [], val).map(q => q.id), ["a", "b", "c", "d"]);
const oc = overlapCodec("o"), op = new URLSearchParams();
oc.write(op, [{ item: "traditional.pts", dir: "desc" }, null, { item: "hl", dir: "desc" }]);
assert.equal(op.get("o"), "traditional.pts:d,,hl");
assert.deepEqual(oc.read(op), [{ item: "traditional.pts", dir: "desc" }, null, { item: "hl", dir: "desc" }]);
assert.equal(oc.read(new URLSearchParams("o=,,")), undefined);
assert.deepEqual(effectiveOverlap([{ item: "x", dir: "asc" }, { item: "hl", dir: "desc" }, null], i => i === "y"), [{ item: "hl", dir: "desc" }]);
console.log("図解の散布図の目盛り・重なり順の検証: OK");
