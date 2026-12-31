import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useMediaQuery } from "../lib/useMediaQuery";
import { fetchTeamColors } from "../lib/data";
import { useJsonData } from "../lib/useJsonData";
import type { TeamColors } from "../../shared/types";
import { playerNameLines } from "../lib/nameLayout";
import { teamColorsForSeason, useTeamColorSeason } from "../lib/teamSeasonColors";

/**
 * 割合の100%積み上げ棒グラフ（1行＝1本の横棒）の共通部品（DESIGN.md 141章）。On-Court Foreign・得点構成・得点構成（登録区分）を、
 * 全チーム（1行＝1チーム）・チーム詳細と個人詳細のシーズン別推移（1行＝1シーズン）・選手一覧（1行＝1選手）で同じ見た目にする。
 * - 棒の中の文字: 広い画面は「割合 (内訳)」、スマホ幅（560px以下）は割合だけ。実際の文字の幅を測り、区分に入りきらないときは割合だけ、それも入らないときは出さない。
 *   広い画面は縁取りまで、スマホ幅は文字そのものが入るかで決める。
 *   幅が wideMinSegment（On-Court Foreign は62px、得点構成などは46px）・スマホ幅は34px に満たない区分には、文字が入るときも出さない。
 *   白文字＋黒縁取りで、背景色を問わず読めるようにする
 * - 右端に行ごとの値（平均人数・1試合平均の得点等）を出せる
 * - 行の見出しは2行まで（シーズン＋規定の上限人数、シーズン＋所属チーム等）。スマホ幅で欄に入らない選手名だけ、折り返すか字を小さくする（fitRowName）。
 *   チームの行は、チーム名の下側に薄めのチームカラーの線を引く
 */
const PCT_TICKS = [0, 25, 50, 75, 100];
const GUIDE_TICKS = [25, 50, 75];
/** 25・50・75% の点線を棒の上に出す（2026-09-26 採用。On-Court Foreign・Scoring % の両方） */
const SHOW_GUIDE_LINES = true;

export interface ShareBarCategory {
  label: string;
  color: string;
}

export interface ShareBarRow {
  key: string;
  /** 行の見出し（1〜2行） */
  labelLines: string[];
  /** "league": リーグ平均の行（棒を薄く・見出しを太字にして区別する。DESIGN.md 149章） */
  variant?: "league";
  /** 区分ごとの割合（0〜100、categories と同じ順） */
  pct: number[];
  /** 広い画面で割合の後ろに括弧で添える内訳（1試合平均の得点・出場時間等）。区分ごと */
  details: string[];
  /** ツールチップの各区分の行で、割合の後ろに添える文字 */
  tooltipDetails: string[];
  /** 右端に出す値（広い画面・スマホ幅） */
  rightLabel?: { wide: string; narrow: string };
  tooltipTitle: string;
  tooltipFooter?: string;
}

interface ChartDatum {
  key: string;
  label: string;
  right: string;
  [pctKey: `pct${number}`]: number;
}

export function ShareBarChart({
  rows,
  categories,
  labelWidth = { wide: 64, narrow: 64 },
  rightWidth = { wide: 72, narrow: 44 },
  emptyMessage = "このシーズンのデータには対応していません",
  footer,
  wideMinSegment = 62,
}: {
  rows: ShareBarRow[];
  categories: ShareBarCategory[];
  labelWidth?: { wide: number; narrow: number };
  rightWidth?: { wide: number; narrow: number };
  emptyMessage?: string;
  /** 凡例の下に添える要素（「もっと見る」等） */
  footer?: ReactNode;
  /** 広い画面で棒の中に文字を出す最小の区分の幅（px）。これより広くても、文字が入りきらない区分には出さない */
  wideMinSegment?: number;
}) {
  const narrow = useMediaQuery("(max-width: 560px)");
  // 行の見出しのチーム名に、薄めのチームカラーで蛍光ペンの線を引く（行の key がチームIDのグラフだけ。DESIGN.md 169章）
  const { data: currentTeamColors } = useJsonData(() => fetchTeamColors().catch(() => ({})), []);
  const teamColors = teamColorsForSeason(currentTeamColors, useTeamColorSeason());
  if (rows.length === 0) return <p className="empty-message">{emptyMessage}</p>;

  const twoLines = rows.some((r) => r.labelLines.length > 1);
  const rowHeight = twoLines ? 38 : 30;
  const height = Math.max(twoLines ? 120 : 240, rows.length * rowHeight + 40);
  const hasRight = rows.some((r) => r.rightLabel);
  const data: ChartDatum[] = rows.map((r) => {
    const d: ChartDatum = { key: r.key, label: r.key, right: r.rightLabel ? (narrow ? r.rightLabel.narrow : r.rightLabel.wide) : "" };
    r.pct.forEach((p, i) => {
      d[`pct${i}`] = p;
    });
    return d;
  });
  const rowByKey = new Map(rows.map((r) => [r.key, r]));

  return (
    <div className="foreign-count-chart">
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} layout="vertical" margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" horizontal={false} />
          {/* 目盛りは 0・25・50・75・100% に固定（自動だと右端の値の列の幅によって 0・30・60・100% 等になる） */}
          <XAxis
            type="number"
            domain={[0, 100]}
            ticks={PCT_TICKS}
            tickFormatter={(v: number) => `${Math.round(v)}%`}
            tick={{ fontSize: 11 }}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={narrow ? labelWidth.narrow : labelWidth.wide}
            tick={<RowLabelTick rowByKey={rowByKey} narrow={narrow} teamColors={teamColors ?? undefined} />}
            tickLine={false}
            axisLine={false}
            interval={0}
          />
          {hasRight && (
            <YAxis
              yAxisId="right"
              orientation="right"
              type="category"
              dataKey="right"
              width={narrow ? rightWidth.narrow : rightWidth.wide}
              tick={{ fontSize: 11, fill: "var(--fg)" }}
              tickLine={false}
              axisLine={false}
              interval={0}
            />
          )}
          <Tooltip content={<ShareBarTooltip rowByKey={rowByKey} categories={categories} />} cursor={{ fill: "var(--row-hover)" }} />
          {categories.map((c, i) => (
            <Bar
              key={c.label}
              dataKey={`pct${i}`}
              name={c.label}
              stackId="share"
              fill={c.color}
              isAnimationActive={false}
              label={<SegmentLabel category={i} rows={rows} narrow={narrow} wideMin={wideMinSegment} />}
            >
              {/* リーグ平均の棒は、区分の色を薄めて点線の枠で囲む。薄め方はテーマで変える（ライトは背景の白へ、ダークは白へ寄せる。
                  ダークで背景へ寄せると黒に沈んで中の数字が読みにくいため）。色は CSS（.share-bar-league）で付ける */}
              {rows.map((r) => (
                <Cell
                  key={r.key}
                  className={r.variant === "league" ? "share-bar-league" : undefined}
                  style={r.variant === "league" ? ({ "--share-bar-color": c.color } as CSSProperties) : undefined}
                  stroke={r.variant === "league" ? "var(--fg)" : undefined}
                  strokeDasharray={r.variant === "league" ? "3 2" : undefined}
                  strokeWidth={r.variant === "league" ? 1 : 0}
                />
              ))}
            </Bar>
          ))}
          {/* 25・50・75% の点線（棒の上に重ねる） */}
          {SHOW_GUIDE_LINES &&
            GUIDE_TICKS.map((x) => (
              <ReferenceLine key={x} x={x} stroke="var(--fg)" strokeOpacity={0.45} strokeDasharray="2 3" ifOverflow="visible" />
            ))}
        </BarChart>
      </ResponsiveContainer>
      <div className="foreign-count-legend">
        {categories.map((c) => (
          <span key={c.label} className="foreign-count-legend-item">
            <span className="foreign-count-legend-swatch" style={{ background: c.color }} />
            {c.label}
          </span>
        ))}
      </div>
      {footer}
    </div>
  );
}

const ROW_NAME_FONT_SIZE = 11;

/**
 * スマホ幅の行の見出しの1行目（選手名）を、欄（available px）に入る形にする。入る名前はそのまま。
 * 入らない名前は、サイトで決めている折り返しの位置（nameLayout.ts）で2行にし、折り返す位置の無い名前・それでも入らない名前だけ字を小さくする
 * （「エル ダーウィッチ」のような名字の中では折り返さない）
 */
function fitRowName(name: string, available: number): { lines: string[]; fontSize: number } {
  const widest = (lines: string[]) => Math.max(...lines.map((l) => textWidth(l, ROW_NAME_FONT_SIZE)));
  if (widest([name]) <= available) return { lines: [name], fontSize: ROW_NAME_FONT_SIZE };
  const lines = playerNameLines(name);
  const width = widest(lines);
  const fontSize = width <= available ? ROW_NAME_FONT_SIZE : Math.floor(((ROW_NAME_FONT_SIZE * (available - 0.5)) / width) * 100) / 100;
  return { lines, fontSize };
}

/** 行の見出し（1〜2行。スマホ幅で折り返した選手名は3行）。文字の大きさは recharts の既定と同じ、色は本文と同じ（右端の値と揃える） */
function RowLabelTick({
  x,
  y,
  payload,
  rowByKey,
  narrow,
  teamColors,
}: {
  x?: number;
  y?: number;
  payload?: { value: string };
  narrow?: boolean;
  rowByKey: Map<string, ShareBarRow>;
  teamColors?: Record<string, TeamColors>;
}) {
  const textRef = useRef<SVGTextElement>(null);
  const [box, setBox] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const b = textRef.current?.getBBox();
    if (b) setBox((prev) => (prev && prev.x === b.x && prev.width === b.width && prev.y === b.y ? prev : { x: b.x, y: b.y, width: b.width, height: b.height }));
  });
  if (x == null || y == null || !payload) return null;
  const marker = teamColors?.[payload.value]?.primary;
  const row = rowByKey.get(payload.value);
  const labelLines = row?.labelLines ?? [payload.value];
  const name = narrow ? fitRowName(labelLines[0]!, x) : { lines: [labelLines[0]!], fontSize: ROW_NAME_FONT_SIZE };
  const lines = [...name.lines, ...labelLines.slice(1)];
  // 名前を折り返して3行になる行は、行の高さ（38px）に収まるように行の間を詰める
  const lineHeight = lines.length > 2 ? 12 : 13;
  const firstDy = -((lines.length - 1) * lineHeight) / 2;
  const league = row?.variant === "league";
  return (
    <g>
      {marker && box && (
        // 蛍光ペン: 文字の下側1/5ほどにかかる帯（チームカラーを45%に薄める）。少し傾けて手で引いたように見せる。
        // 位置は描いた文字の大きさ（getBBox）から決める。リーグ平均やシーズン・選手の行（key がチームIDでない）には引かない
        <rect
          x={box.x - 3}
          y={box.y + box.height * 0.82}
          width={box.width + 6}
          height={box.height * 0.2}
          rx={2}
          fill={`color-mix(in srgb, ${marker} 45%, transparent)`}
          transform={`rotate(-1.5 ${box.x + box.width / 2} ${box.y + box.height / 2})`}
        />
      )}
    <text
      ref={textRef}
      x={x}
      y={y}
      textAnchor="end"
      dominantBaseline="central"
      fontSize={ROW_NAME_FONT_SIZE}
      fill="var(--fg)"
      fontWeight={league ? 700 : undefined}
    >
      {lines.map((line, i) => (
        <tspan key={i} x={x} dy={i === 0 ? firstDy : lineHeight} fontSize={i < name.lines.length ? name.fontSize : 10}>
          {line}
        </tspan>
      ))}
    </text>
    </g>
  );
}

/** 棒の中の文字の大きさと、縁取りの太さ。文字の外に出る縁取りの分（片側は太さの半分）を、広い画面では区分の端との余白にする */
const SEGMENT_FONT_SIZE = 10;
const SEGMENT_STROKE_WIDTH = 2.5;

let measureCtx: CanvasRenderingContext2D | null | undefined;
const textWidths = new Map<string, number>();

/** 文字の実際の幅（px）。画面と同じ書体で測る */
function textWidth(text: string, fontSize: number): number {
  const key = `${fontSize}|${text}`;
  const known = textWidths.get(key);
  if (known !== undefined) return known;
  if (measureCtx === undefined) measureCtx = document.createElement("canvas").getContext("2d");
  if (measureCtx) measureCtx.font = `${fontSize}px ${getComputedStyle(document.body).fontFamily}`;
  const width = measureCtx ? measureCtx.measureText(text).width : text.length * fontSize * 0.65;
  textWidths.set(key, width);
  return width;
}

function SegmentLabel({
  x,
  y,
  width,
  height,
  index,
  category,
  rows,
  narrow,
  wideMin,
}: {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  index?: number;
  category: number;
  rows: ShareBarRow[];
  narrow: boolean;
  wideMin: number;
}) {
  if (x == null || y == null || width == null || height == null || index == null || width < (narrow ? 34 : wideMin)) return null;
  const row = rows[index];
  if (!row) return null;
  const pct = row.pct[category] ?? 0;
  const detail = row.details[category];
  const pctText = `${pct.toFixed(2)}%`;
  const candidates = narrow || !detail ? [pctText] : [`${pctText} (${detail})`, pctText];
  // スマホ幅は、縁取りが端に掛かっても文字そのものが入れば出す（帯が狭く、縁取りの分まで空けると読める割合まで消えるため）。
  // 1/64px は、画面の文字の幅が 1/64px 単位に切り上げられる分
  const margin = narrow ? 1 / 64 : SEGMENT_STROKE_WIDTH;
  const label = candidates.find((t) => textWidth(t, SEGMENT_FONT_SIZE) + margin <= width);
  if (!label) return null;
  return (
    <text
      x={x + width / 2}
      y={y + height / 2}
      textAnchor="middle"
      dominantBaseline="central"
      fontSize={SEGMENT_FONT_SIZE}
      fill="#fff"
      stroke="#000"
      strokeWidth={SEGMENT_STROKE_WIDTH}
      paintOrder="stroke"
    >
      {label}
    </text>
  );
}

function ShareBarTooltip({
  active,
  payload,
  rowByKey,
  categories,
}: {
  active?: boolean;
  payload?: { payload: ChartDatum }[];
  rowByKey: Map<string, ShareBarRow>;
  categories: ShareBarCategory[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = rowByKey.get(payload[0]!.payload.key);
  if (!row) return null;
  return (
    <div className="foreign-count-tooltip">
      <div className="foreign-count-tooltip-team">{row.tooltipTitle}</div>
      {categories.map((c, i) => (
        <div key={c.label} className="foreign-count-tooltip-row">
          <span className="foreign-count-tooltip-swatch" style={{ background: c.color }} />
          {c.label}: {(row.pct[i] ?? 0).toFixed(2)}%{row.tooltipDetails[i] ?? ""}
        </div>
      ))}
      {row.tooltipFooter && <div className="foreign-count-tooltip-total">{row.tooltipFooter}</div>}
    </div>
  );
}
