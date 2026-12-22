// プレイタイムラインの絵（上: 平均点差、下: 選手ごとの30秒ごとの濃淡）。左の欄の幅を上下で同じにして時間軸をそろえる
import { useLayoutEffect, useRef, useState } from "react";
import { Area, CartesianGrid, ComposedChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMinutesFromSeconds } from "../lib/boxscoreAggregate";
import { formatSigned } from "../lib/format";
import { buildPeriodBoundaries, periodDurationSeconds, totalGameSeconds, type PeriodBoundary } from "../lib/leadTracker";
import { CELL_SECONDS, CELLS_PER_MINUTE, gamesOfCell, shareOfCells, type MarginPoint, type PlayTimeline, type PlayTimelineRow } from "../lib/playTimeline";

function clockAt(sec: number, boundaries: PeriodBoundary[], end = false): string {
  let cur = boundaries[0]!;
  for (const b of boundaries) if (end ? b.startSec < sec : b.startSec <= sec) cur = b;
  const rest = Math.max(0, periodDurationSeconds(cur.period) - (sec - cur.startSec));
  return `${cur.label} 残り${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, "0")}`;
}

/** 選手名の欄。fit（保存画像）のときは、欄に入りきらない名前だけ字を小さくして最後まで出す。欄の幅は変えないので時間軸はずれない */
function PtlName({ width, title, fit, children }: { width: number; title: string; fit: boolean; children: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // スマホ幅から保存するときも、測る時点の画面はスマホ幅の見た目（11px・折り返し）なので、保存画像と同じ12px・1行にしてから測る
    el.style.fontSize = fit ? "12px" : "";
    el.style.whiteSpace = fit ? "nowrap" : "";
    if (!fit) return;
    // 欄の端（余白の外側）より右は切れる。そこまでに収まる名前は今の見た目のままにし、はみ出す名前だけを余白の内側に収まる大きさにする
    const range = document.createRange();
    range.selectNodeContents(el);
    const text = range.getBoundingClientRect().width;
    if (text <= el.clientWidth) return;
    const padding = parseFloat(getComputedStyle(el).paddingRight);
    el.style.fontSize = `${Math.floor(((12 * (el.clientWidth - padding - 1)) / text) * 100) / 100}px`;
  }, [fit, width, children]);
  return (
    <div ref={ref} className="ptl-name" style={{ width }} title={title}>
      {children}
    </div>
  );
}

/** 縦軸の片側の大きさ（平均なので1試合の Lead Tracker より細かい） */
function halfRangeOf(points: readonly MarginPoint[]): number {
  const max = points.reduce((m, p) => Math.max(m, Math.abs(p.own ?? 0)), 0);
  return [2, 4, 6, 8, 10, 15, 20, 30, 40].find((v) => v >= max * 1.05) ?? Math.ceil(max / 10) * 10;
}

export function PlayTimelineView({
  timeline,
  points,
  showOvertime,
  byMinute,
  departed,
  nameOf,
  fullNameOf,
  color,
  teamLabel,
  gutter,
  fitNames = false,
}: {
  timeline: PlayTimeline;
  /** null は点差の記録を読めなかったとき */
  points: MarginPoint[] | null;
  showOvertime: boolean;
  /** 1分刻みで描く（スマホ幅で延長を表示したとき。30秒のマスだと1px ほどになるため） */
  byMinute: boolean;
  departed: ReadonlySet<string>;
  nameOf: (playerId: string) => string;
  fullNameOf: (playerId: string) => string;
  color: string;
  teamLabel: string;
  /** 左の欄（選手名＋平均＋試合数）の幅 */
  gutter: { name: number; min: number; games: number };
  /** 長い選手名を欄に収まる大きさに縮める（保存画像） */
  fitNames?: boolean;
}) {
  const overtimes = showOvertime ? timeline.overtimeGames.length : 0;
  const boundaries = buildPeriodBoundaries(4 + overtimes);
  const totalSeconds = totalGameSeconds(4 + overtimes);
  const minutes = 40 + overtimes * 5;
  /** 1つのマスにまとめる30秒の数 */
  const step = byMinute ? CELLS_PER_MINUTE : 1;
  const left = gutter.name + gutter.min + gutter.games;
  const [tip, setTip] = useState<{ x: number; y: number; lines: string[] } | null>(null);
  const active = timeline.rows.filter((r) => !departed.has(r.playerId));
  const gone = timeline.rows.filter((r) => departed.has(r.playerId));

  const showTip = (el: HTMLElement, row: PlayTimelineRow, cell: number) => {
    const rect = el.getBoundingClientRect();
    const share = shareOfCells(row.shares, cell, step);
    const n = gamesOfCell(cell, timeline.games, timeline.overtimeGames);
    setTip({
      x: Math.min(Math.max(rect.left + rect.width / 2, 90), window.innerWidth - 90),
      y: rect.top,
      lines: [fullNameOf(row.playerId), `${clockAt(cell * CELL_SECONDS, boundaries)}〜${clockAt((cell + step) * CELL_SECONDS, boundaries, true).split("残り")[1]}`, `コートにいた割合 ${(share * 100).toFixed(2)}%（${n}試合）`],
    });
  };

  const renderRow = (row: PlayTimelineRow) => (
    <div className="ptl-row" key={row.playerId}>
      <PtlName width={gutter.name} title={fullNameOf(row.playerId)} fit={fitNames}>{nameOf(row.playerId)}</PtlName>
      <div className="ptl-num" style={{ width: gutter.min }}>{formatMinutesFromSeconds(Math.round(row.avgSeconds))}</div>
      <div className="ptl-num ptl-games" style={{ width: gutter.games }}>{row.games}</div>
      <div className="ptl-track" onMouseLeave={() => setTip(null)}>
        {Array.from({ length: minutes }, (_, m) => {
          const cells = Array.from({ length: CELLS_PER_MINUTE / step }, (_, i) => m * CELLS_PER_MINUTE + i * step);
          const shares = cells.map((c) => shareOfCells(row.shares, c, step));
          // 1分の枠を薄いほうの濃さで通して塗り、濃いマスだけ差の分を重ねる。マスごとに塗ると、保存画像で境目に細い線が出る
          const base = Math.min(...shares);
          return (
            <div
              key={m}
              className={`ptl-cell${m > 0 && (m < 40 ? m % 10 === 0 : (m - 40) % 5 === 0) ? " ptl-cell-period" : ""}`}
            >
              <div className="ptl-fill-base" style={{ background: color, opacity: base }} />
              {cells.map((cell, i) => (
                <div
                  key={cell}
                  className="ptl-fill"
                  style={{ background: color, opacity: base >= 1 ? 0 : (shares[i]! - base) / (1 - base) }}
                  onMouseEnter={(e) => showTip(e.currentTarget, row, cell)}
                  onClick={(e) => showTip(e.currentTarget, row, cell)}
                />
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );

  const at40 = points?.find((p) => p.sec === 2400 && p.own !== null);
  const own = points?.flatMap((p) => (p.own === null ? [] : [p.own])) ?? [];
  const max = Math.max(...own, 0);
  const min = Math.min(...own, 0);
  const zero = max <= 0 ? 0 : min >= 0 ? 1 : max / (max - min);
  const half = points ? halfRangeOf(points) : 0;
  const labels = new Map(boundaries.map((b) => [b.startSec, b.label]));

  return (
    <div className="ptl">
      {points && (
        <div className="ptl-lead">
          <div className="ptl-legend" style={{ paddingLeft: left }}>
            <span>
              <i className="ptl-legend-dot" style={{ background: color }} />
              {teamLabel}の平均点差{at40?.own != null && <b>（4Q終了 {formatSigned(at40.own)}）</b>}
            </span>
          </div>
          <ResponsiveContainer width="100%" height={200}>
            <ComposedChart data={points} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="ptlGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset={zero} stopColor={color} stopOpacity={0.9} />
                  <stop offset={zero} stopColor="var(--muted)" stopOpacity={0.9} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis type="number" dataKey="sec" domain={[0, totalSeconds]} ticks={boundaries.map((b) => b.startSec)} tickFormatter={(v: number) => labels.get(v) ?? ""} tick={{ fontSize: 11 }} tickLine={false} />
              <YAxis domain={[-half, half]} ticks={[-half, -half / 2, 0, half / 2, half]} tickFormatter={(v: number) => (v > 0 ? `+${v}` : String(v))} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={left} />
              <Tooltip
                content={({ active: on, payload }) => {
                  const p = on ? (payload?.[0]?.payload as MarginPoint | undefined) : undefined;
                  if (!p || p.own === null) return null;
                  return (
                    <div className="lead-tracker-tooltip">
                      <div className="lead-tracker-tooltip-time">{clockAt(p.sec, boundaries, p.sec > 0)}</div>
                      <div className="lead-tracker-tooltip-score">平均点差 {formatSigned(p.own)}</div>
                    </div>
                  );
                }}
              />
              <ReferenceLine y={0} stroke="var(--fg)" strokeOpacity={0.5} />
              {boundaries.filter((b) => b.startSec > 0).map((b) => (
                <ReferenceLine key={b.period} x={b.startSec} stroke="var(--border)" />
              ))}
              <Area type="linear" dataKey="own" stroke="url(#ptlGradient)" fill="url(#ptlGradient)" fillOpacity={0.15} strokeWidth={2} dot={false} isAnimationActive={false} connectNulls={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
      <div className="ptl-row ptl-head">
        <div className="ptl-name" style={{ width: gutter.name }}>選手</div>
        <div className="ptl-num" style={{ width: gutter.min }}>平均</div>
        <div className="ptl-num" style={{ width: gutter.games }}>G</div>
        <div className="ptl-track ptl-axis">
          {boundaries.map((b) => (
            <span key={b.period} style={{ left: `${(b.startSec / totalSeconds) * 100}%` }}>
              {b.label}
              {b.period > 4 && <small className="ptl-ot-games">（{timeline.overtimeGames[b.period - 5]}）</small>}
            </span>
          ))}
        </div>
      </div>
      {active.map(renderRow)}
      {gone.length > 0 && <div className="ptl-divider">シーズン途中で退団した選手</div>}
      {gone.map(renderRow)}
      <div className="ptl-scale" style={{ paddingLeft: left }}>
        <span>コートにいた割合</span>
        <span>0%</span>
        <i style={{ background: `linear-gradient(to right, transparent, ${color})` }} />
        <span>100%</span>
      </div>
      {tip && (
        <div className="sub-bar-tooltip" style={{ left: tip.x, top: tip.y }}>
          {tip.lines.map((l, i) => (
            <div key={i}>{l}</div>
          ))}
        </div>
      )}
    </div>
  );
}
