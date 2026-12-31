import { TREND_COLOR, trendSegment, type Trend } from '../lib/figureTrend';
import './WinPctScatterFigure.css';
import './TrendLine.css';

interface Range { min: number; max: number }
/** 散布図の傾向線（見た目は「勝率と登録区分別の得失点」と同じ。点の後ろ）。left・top は点と同じ、軸の値 → 位置（%）の関数なので、軸を反転しても点と同じ向きになる */
export function TrendLine({ trend, xDomain, yDomain, left, top }: { trend: Trend; xDomain: Range; yDomain: Range; left: (v: number) => number; top: (v: number) => number }) {
  const segment = trend.line && trendSegment(trend.line, xDomain, yDomain);
  if (!segment) return null;
  const [a, b] = segment;
  return <div className="ratings-guide-clip winpct-trend trend-line" aria-hidden="true"><svg viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height="100%">
    <line x1={left(a.x)} y1={top(a.y)} x2={left(b.x)} y2={top(b.y)} stroke={TREND_COLOR} strokeWidth={3} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
  </svg></div>;
}
