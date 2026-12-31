// 画面専用（図解の散布図の「傾向線」）。選手・チームの散布図、ORtg・DRtg、日本人・外国籍の得点で共通。初期は「なし」。
// 計算は「勝率と登録区分別の得失点」と同じ linearFit（単回帰と Pearson の r）。渡す点は平均線と同じ選手・チーム（強調・目盛りの範囲で変えない）。
import type { UrlCodec } from './urlState';
import { enumParam } from './urlState';
import type { FilterAxis } from './filterAxes';
import { linearFit, WIN_PCT_METRIC_COLORS } from './figureWinPct';

export type TrendChoice = 'off' | 'on';
export const trendCodec: UrlCodec<TrendChoice> = enumParam<TrendChoice>('tl', ['off', 'on'], 'off');
export const TREND_COLOR = WIN_PCT_METRIC_COLORS.pts;

export function trendAxis(value: TrendChoice, onChange: (v: TrendChoice) => void): FilterAxis {
  return {
    kind: 'select', id: 'figTrend', label: '傾向線', tier: 'primary', value, defaultValue: 'off',
    options: [{ value: 'off', label: 'なし' }, { value: 'on', label: 'あり' }], onChange: v => onChange(v as TrendChoice),
  };
}

/** 小数の計算の誤差だけの違いは「同じ値」とみなす */
const allSame = (values: readonly number[]) => {
  const lo = Math.min(...values), hi = Math.max(...values);
  return hi - lo <= 1e-9 * Math.max(1, Math.abs(lo), Math.abs(hi));
};

export interface Trend { count: number; /** 引けないとき（2つ未満・横軸の値が全部同じ）は null */ line: { slope: number; intercept: number } | null; r: number | null }
export function buildTrend(points: readonly { x: number; y: number }[]): Trend {
  const xs = points.map(p => p.x), ys = points.map(p => p.y), count = points.length;
  const fit = count < 2 || allSame(xs) ? null : linearFit(xs, ys);
  if (!fit) return { count, line: null, r: null };
  if (allSame(ys)) return { count, line: { slope: 0, intercept: ys[0]! }, r: null };
  return { count, line: { slope: fit.slope, intercept: fit.intercept }, r: fit.r };
}
/** 図の右上の文字。r が出せないときは「-」 */
export const trendText = (t: Trend, unit: '人' | 'チーム') => `r = ${t.r === null ? '-' : `${t.r >= 0 ? '+' : '-'}${Math.abs(t.r).toFixed(2)}`}（${t.count}${unit}）`;

interface Range { min: number; max: number }
/** 傾向線のうち、軸の範囲の中に入る部分の両端（軸の値）。範囲を通らなければ null */
export function trendSegment(line: { slope: number; intercept: number }, x: Range, y: Range): [{ x: number; y: number }, { x: number; y: number }] | null {
  const at = (v: number) => line.intercept + line.slope * v;
  let from = x.min, to = x.max;
  if (line.slope === 0) { if (line.intercept < y.min || line.intercept > y.max) return null; }
  else {
    const a = (y.min - line.intercept) / line.slope, b = (y.max - line.intercept) / line.slope;
    from = Math.max(from, Math.min(a, b)); to = Math.min(to, Math.max(a, b));
    if (!(from < to)) return null;
  }
  return [{ x: from, y: at(from) }, { x: to, y: at(to) }];
}
