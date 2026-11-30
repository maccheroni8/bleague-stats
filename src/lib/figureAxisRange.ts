// 画面専用（図解の散布図の「目盛りを手で決める」）。縦軸・横軸それぞれで最小・最大・刻みを手で入れる。空欄の項目は今までの自動。
// 入力の単位は軸の表示と同じ（%の項目は 30＝30%、勝率は .5、時間は分で 20 や 20:15）。URL は軸ごとに `fxr`・`fyr`（チーム）／`pxr`・`pyr`（選手）で、「最小,最大,刻み」（空欄は自動）。
import type { AxisDomain } from './figureAxis';
import { autoStepFor, type FreeAxisKind } from './figureTeamFree';
import { toHalfWidthNumberText } from './numberTextInput';
import { formatMinutesColon } from './minutesFormat';
import type { UrlCodec } from './urlState';

export interface AxisRangeInput { min: number | null; max: number | null; step: number | null }
export const NO_AXIS_RANGE: AxisRangeInput = { min: null, max: null, step: null };
export const isAxisRangeSet = (r: AxisRangeInput) => r.min !== null || r.max !== null || r.step !== null;

const finite = (s: string | undefined) => { if (!s) return null; const n = Number(s); return Number.isFinite(n) ? n : null; };
export const axisRangeCodec = (key: string): UrlCodec<AxisRangeInput> => ({
  keys: [key],
  read: p => {
    const raw = p.get(key);
    if (!raw) return undefined;
    const [a, b, c] = raw.split(',');
    const out = { min: finite(a), max: finite(b), step: finite(c) };
    return isAxisRangeSet(out) ? out : undefined;
  },
  write: (p, v) => { if (isAxisRangeSet(v)) p.set(key, `${v.min ?? ''},${v.max ?? ''},${v.step ?? ''}`); },
});

/** 入力の文字を値にする（読めなければ null＝自動）。時間は分（20・20.5・20:15） */
export function parseAxisInput(text: string, kind: FreeAxisKind): number | null {
  const t = toHalfWidthNumberText(text);
  if (!t) return null;
  if (kind.unit === 'time') {
    const m = /^(\d+):(\d{1,2})$/.exec(t);
    if (m && Number(m[2]) < 60) return Number(m[1]) + Number(m[2]) / 60;
  }
  if (!/^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
}
/** 入力欄に出す文字 */
export const axisInputText = (v: number | null, kind: FreeAxisKind) => (v === null ? '' : kind.unit === 'time' ? formatMinutesColon(v) : String(v));
/** 入力の値を、図の軸の値（点の値は表示の単位。時間は秒）にする */
export const axisInputToValue = (v: number, kind: FreeAxisKind) => (kind.unit === 'time' ? v * 60 : kind.unit === 'rate' && Math.abs(v) > 1 ? v / 100 : v);

const round6 = (v: number) => Number(v.toFixed(6));
/** 数字を出す目盛りの数の上限（PC幅／スマホ幅。保存画像は PC 幅） */
export const MAX_AXIS_TICKS = { wide: 14, narrow: 8 };

export interface AppliedAxis {
  domain: AxisDomain;
  /** 手で決めた値が使われているか */
  custom: boolean;
  /** 入れた刻みが細かすぎて、この刻みに間引いた（間引いていなければ null） */
  thinnedTo: number | null;
  /** 入れた値が使えなかった理由（最小が最大以上・刻みが0以下など） */
  problem: string | null;
}

/** 自動の範囲に、手で入れた最小・最大・刻みを重ねる。数字・補助線の目盛りは刻みの倍数に置き、範囲の端は入れた値のまま */
export function applyAxisRange(auto: AxisDomain, input: AxisRangeInput, kind: FreeAxisKind, maxTicks: number): AppliedAxis {
  if (!isAxisRangeSet(input)) return { domain: auto, custom: false, thinnedTo: null, problem: null };
  let problem: string | null = null;
  let min = input.min === null ? null : axisInputToValue(input.min, kind), max = input.max === null ? null : axisInputToValue(input.max, kind);
  let step = input.step === null ? null : axisInputToValue(input.step, kind);
  if (step !== null && !(step > 0)) { step = null; problem = '刻みは0より大きい値にしてください（自動にしています）'; }
  if (min !== null && max !== null && !(min < max)) { min = null; max = null; problem = '最小は最大より小さい値にしてください（自動にしています）'; }
  else if (min !== null && max === null && !(min < auto.max)) { max = min + (auto.max - auto.min); }
  else if (max !== null && min === null && !(max > auto.min)) { min = max - (auto.max - auto.min); }
  if (min === null && max === null && step === null) return { domain: auto, custom: false, thinnedTo: null, problem };
  // 刻みだけ入れたときは、自動の範囲が収まるように刻みの倍数まで広げる
  let lo = min ?? (step !== null ? Math.floor(auto.min / step + 1e-9) * step : auto.min);
  let hi = max ?? (step !== null ? Math.ceil(auto.max / step - 1e-9) * step : auto.max);
  let useStep = step ?? (min !== null || max !== null ? autoStepFor(hi - lo, kind) : auto.step);
  let thinnedTo: number | null = null;
  const count = (s: number) => Math.floor((hi - lo) / s + 1e-9) + 1;
  if (count(useStep) > maxTicks) {
    const requested = useStep;
    useStep *= Math.ceil((count(useStep) - 1) / Math.max(1, maxTicks - 1));
    if (step !== null) thinnedTo = round6(useStep);
    else useStep = Math.max(requested, useStep);
  }
  lo = round6(lo); hi = round6(hi);
  const first = Math.ceil(lo / useStep - 1e-9);
  const last = Math.floor(hi / useStep + 1e-9);
  const ticks = Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => round6((first + i) * useStep));
  return { domain: { min: lo, max: hi, step: round6(useStep), ticks, labelAll: true }, custom: true, thinnedTo, problem };
}

/** 範囲に入っているか（端は入る） */
export const inAxisDomain = (v: number, d: AxisDomain) => {
  const eps = (d.max - d.min) * 1e-9;
  return v >= d.min - eps && v <= d.max + eps;
};

/** 欄に出す要約 */
export function axisRangeSummary(input: AxisRangeInput, kind: FreeAxisKind): string {
  if (!isAxisRangeSet(input)) return '自動';
  const t = (v: number | null) => axisInputText(v, kind);
  const parts = [input.min !== null || input.max !== null ? `${input.min !== null ? t(input.min) : '自動'}〜${input.max !== null ? t(input.max) : '自動'}` : '', input.step !== null ? `${t(input.step)}刻み` : ''].filter(Boolean);
  return parts.join('・');
}
