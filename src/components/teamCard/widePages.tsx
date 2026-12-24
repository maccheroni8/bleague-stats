// チーム画像（10種類）の枠と攻守マップ。16:9 で、1600×900 の座標で描き 2400×1350 で書き出す
import type { ReactNode } from "react";
import { EXPORT_ACCOUNT_NAME } from "../../lib/exportImage";
import type { CardStat, TeamCardModel } from "../../lib/teamCard/model";
import { statJa } from "../../lib/statNames";
import { BAD, BOTTOM_BG, GOOD, INK, InlineText, LINE, Logo, MUTED, RankChip, SOFT, T, TOP_BG, mix, textWidth, type Logos } from "./parts";

export const WIDE_W = 1600;
export const WIDE_H = 900;
export const WIDE_OUT_W = 2400;
export const WIDE_OUT_H = 1350;
const P = 44;
const IN = WIDE_W - P * 2;
const TOP = 144;

export interface PageProps {
  model: TeamCardModel;
  logos: Logos;
}

export const rankNote = (m: TeamCardModel) => "順位は" + m.leagueLabel + " " + m.teamCount + "チーム中（緑＝上位3・赤＝下位3）";

/** 横に等分した枠の位置 */
function cols<I>(items: I[], x: number, w: number, gap = 14): { item: I; x: number; w: number }[] {
  const cw = (w - gap * (items.length - 1)) / items.length;
  return items.map((item, i) => ({ item, x: x + i * (cw + gap), w: cw }));
}

export function WideFrame({ model, logos, title, note, average = true, children }: PageProps & { title: string; note?: string; /** false なら「1試合平均」を書かない（勝敗・合計の画像） */ average?: boolean; children: ReactNode }) {
  const games = model.resultOnlyLabel ? `${model.wins + model.losses}試合（うち${model.resultOnlyLabel}。${average ? "平均は" : "集計は"}${model.games}試合）` : `${model.games}試合${average ? "・1試合平均" : ""}`;
  const sub = `${model.leagueLabel} ${model.season}シーズン　レギュラーシーズン ${games}`;
  const titleW = textWidth(title, 32, 800);
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={"0 0 " + WIDE_W + " " + WIDE_H} width={WIDE_W} height={WIDE_H} className="game-image-svg">
      <rect x={0} y={0} width={WIDE_W} height={WIDE_H} fill="#ffffff" />
      <rect x={0} y={0} width={WIDE_W} height={10} fill={model.color} />
      <Logo logos={logos} teamId={model.teamId} x={P} y={24} size={92} />
      <T x={P + 110} y={72} size={44} weight={900} maxWidth={WIDE_W - P * 2 - 130 - titleW - 40}>
        {model.teamName}
      </T>
      <T x={P + 110} y={108} size={20} fill={MUTED}>
        {sub}
      </T>
      <T x={WIDE_W - P} y={110} size={20} weight={800} anchor="end">
        {model.asOf}
      </T>
      <rect x={WIDE_W - P - titleW - 22} y={38} width={8} height={36} rx={4} fill={model.accent} />
      <T x={WIDE_W - P} y={68} size={32} weight={800} anchor="end">
        {title}
      </T>
      <line x1={P} y1={128} x2={WIDE_W - P} y2={128} stroke={LINE} strokeWidth={1.5} />
      {children}
      <line x1={P} y1={850} x2={WIDE_W - P} y2={850} stroke={LINE} strokeWidth={1.5} />
      {note && (
        <T x={P} y={880} size={17} fill={MUTED} maxWidth={IN - 220}>
          {note}
        </T>
      )}
      <T x={WIDE_W - P} y={882} size={24} weight={800} anchor="end">
        {EXPORT_ACCOUNT_NAME}
      </T>
    </svg>
  );
}

/** レーティングの札（略称・日本語の説明・値。順位は右上） */
function RatingTile({ x, y, w, h, label, stat }: { x: number; y: number; w: number; h: number; label: string; stat: CardStat | undefined }) {
  const fill = stat?.tier === "top" ? mix(TOP_BG, 0.45) : stat?.tier === "bottom" ? mix(BOTTOM_BG, 0.45) : SOFT;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={14} fill={fill} />
      <T x={x + 16} y={y + 36} size={27} weight={800}>
        {label}
      </T>
      <RankChip stat={stat} x={x + w - 10} y={y + 11} size={22} anchor="end" />
      <T x={x + 16} y={y + 62} size={18} fill={MUTED} maxWidth={w - 32}>
        {statJa(label, "team")}
      </T>
      <T x={x + 16} y={y + 112} size={44} weight={900} maxWidth={w - 32}>
        {stat?.text ?? "-"}
      </T>
    </g>
  );
}

/** 上位・下位の項目（1列）。1項目は3行: 略称／日本語の説明（比較ページと同じ statJa）／値と順位 */
function RankedList({ x, y, w, rowH, title, stats, good, empty }: { x: number; y: number; w: number; rowH: number; title: string; stats: CardStat[]; good: boolean; empty: string }) {
  const ink = good ? GOOD : BAD;
  return (
    <g>
      <rect x={x} y={y} width={w} height={44} rx={10} fill={good ? TOP_BG : BOTTOM_BG} />
      <T x={x + 14} y={y + 31} size={25} weight={800} fill={ink}>
        {title}
      </T>
      {stats.length === 0 && (
        <T x={x + 14} y={y + 88} size={24} fill={MUTED}>
          {empty}
        </T>
      )}
      {stats.map((s, i) => {
        const top = y + 48 + i * rowH;
        const rankInk = s.tier ? ink : INK;
        const rankW = textWidth(String(s.rank), 38, 900) + textWidth("位", 22, 800);
        return (
          <g key={s.side + s.key}>
            {i > 0 && <line x1={x} y1={top} x2={x + w} y2={top} stroke={LINE} strokeWidth={1.5} />}
            <T x={x + 14} y={top + 30} size={27} weight={800} maxWidth={w - 28}>
              {s.label}
            </T>
            <T x={x + 14} y={top + 52} size={18} fill={MUTED} maxWidth={w - 28}>
              {statJa(s.label, "team")}
            </T>
            <T x={x + 14} y={top + 89} size={28} weight={700}>
              {s.text}
            </T>
            <InlineText
              x={x + w - 14 - rankW}
              y={top + 94}
              parts={[
                { text: String(s.rank), size: 38, weight: 900, fill: rankInk },
                { text: "位", size: 22, weight: 800, fill: rankInk },
              ]}
            />
          </g>
        );
      })}
    </g>
  );
}

/** 攻守マップ＋レーティング＋上位・下位の主な項目 */
export function WideMap({ model, logos }: PageProps) {
  const list = { y: TOP + 138, rowH: 103 };
  const pts = model.scatter.filter((p) => Number.isFinite(p.ortg) && Number.isFinite(p.drtg));
  const left = 104;
  const right = 800;
  const top = TOP + 6;
  const bottom = 780;
  const range = (vals: number[]) => {
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const pad = (max - min) * 0.09 || 1;
    return [min - pad, max + pad] as const;
  };
  const [x0, x1] = range(pts.map((p) => p.ortg));
  const [y0, y1] = range(pts.map((p) => p.drtg));
  const sx = (v: number) => left + ((v - x0) / (x1 - x0)) * (right - left);
  const sy = (v: number) => top + ((v - y0) / (y1 - y0)) * (bottom - top);
  const avg = (vals: number[]) => vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length);
  const ax = avg(pts.map((p) => p.ortg));
  const ay = avg(pts.map((p) => p.drtg));
  const ticks = (a: number, b: number) => {
    const out: number[] = [];
    for (let v = Math.ceil(a / 5) * 5; v <= b; v += 5) out.push(v);
    return out;
  };
  const me = pts.find((p) => p.teamId === model.teamId);
  const midY = (top + bottom) / 2;
  const rx = 850;
  const rw = WIDE_W - P - rx;
  const cw = (rw - 20) / 2;
  const ratings: [string, CardStat | undefined][] = [
    ["ORtg", model.stat("own", "ortg")],
    ["DRtg", model.stat("own", "drtg")],
    ["NetRtg", model.stat("own", "netrtg")],
  ];
  return (
    <WideFrame model={model} logos={logos} title="攻守マップ：ORtg × DRtg" note={"点線＝" + model.teamCount + "チームの平均　" + rankNote(model) + "　失点・ファウルなどは少ないほど上位"}>
      <rect x={left} y={top} width={right - left} height={bottom - top} fill="#fafbfc" stroke={LINE} strokeWidth={1.5} />
      {ticks(x0, x1).map((v) => (
        <g key={"x" + v}>
          <line x1={sx(v)} y1={top} x2={sx(v)} y2={bottom} stroke={LINE} strokeWidth={1} />
          <T x={sx(v)} y={bottom + 26} size={19} fill={MUTED} anchor="middle">
            {v}
          </T>
        </g>
      ))}
      {ticks(y0, y1).map((v) => (
        <g key={"y" + v}>
          <line x1={left} y1={sy(v)} x2={right} y2={sy(v)} stroke={LINE} strokeWidth={1} />
          <T x={left - 10} y={sy(v) + 7} size={19} fill={MUTED} anchor="end">
            {v}
          </T>
        </g>
      ))}
      <line x1={sx(ax)} y1={top} x2={sx(ax)} y2={bottom} stroke="#9aa0a6" strokeWidth={2} strokeDasharray="8 7" />
      <line x1={left} y1={sy(ay)} x2={right} y2={sy(ay)} stroke="#9aa0a6" strokeWidth={2} strokeDasharray="8 7" />
      <T x={right - 10} y={top + 26} size={20} weight={800} fill={GOOD} anchor="end">
        攻守とも良い
      </T>
      <T x={left + 10} y={bottom - 12} size={20} weight={800} fill={BAD}>
        攻守とも課題
      </T>
      {me && <circle cx={sx(me.ortg)} cy={sy(me.drtg)} r={38} fill="#ffffff" stroke={model.accent} strokeWidth={6} />}
      {pts
        .filter((p) => p.teamId !== model.teamId)
        .map((p) => (
          <g key={p.teamId} opacity={0.62}>
            <Logo logos={logos} teamId={p.teamId} x={sx(p.ortg) - 22} y={sy(p.drtg) - 22} size={44} />
          </g>
        ))}
      {me && (
        <Logo logos={logos} teamId={me.teamId} x={sx(me.ortg) - 28} y={sy(me.drtg) - 28} size={56} />
      )}
      <T x={(left + right) / 2} y={bottom + 54} size={20} weight={800} anchor="middle">
        ORtg（100回の攻撃あたりの得点）→
      </T>
      <g transform={"rotate(-90 36 " + midY + ")"}>
        <T x={36} y={midY} size={20} weight={800} anchor="middle">
          DRtg（上ほど失点が少ない）→
        </T>
      </g>
      {cols(ratings, rx, rw, 12).map(({ item: [label, stat], x, w }) => (
        <RatingTile key={label} x={x} y={TOP} w={w} h={126} label={label} stat={stat} />
      ))}
      <RankedList x={rx} y={list.y} w={cw} rowH={list.rowH} title="上位の主な項目" stats={model.strengths} empty={`${model.traitRange}位以内なし`} good />
      <RankedList x={rx + cw + 20} y={list.y} w={cw} rowH={list.rowH} title="下位の主な項目" stats={model.weaknesses} empty={`${model.teamCount - model.traitRange + 1}位以下なし`} good={false} />
    </WideFrame>
  );
}
