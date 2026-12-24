// チーム画像（10種類）の共通の部品。文字・色は試合の保存画像（gameImages/parts.tsx）と同じ部品を使う
import type { CardStat } from "../../lib/teamCard/model";
import { BAD, GOOD, INK, LINE, Logo, MUTED, SOFT, T, inkOn, mix, teamInk, textWidth, type Logos } from "../gameImages/parts";

export const TOP_BG = "#d7f0de";
export const BOTTOM_BG = "#fbdcd8";

export function tierInk(stat: CardStat | undefined, fallback = INK): string {
  return stat?.tier === "top" ? GOOD : stat?.tier === "bottom" ? BAD : fallback;
}

export function rankLabel(stat: CardStat | undefined): string {
  return stat?.rank != null ? `${stat.rank}位` : "";
}

/** 順位の札（上位3＝緑・下位3＝赤・それ以外＝灰・良し悪しなしの順位＝白に枠）。anchor で置き方を選ぶ。順位が無ければ描かない */
export function RankChip({ stat, x, y, size = 26, anchor = "start" }: { stat: CardStat | undefined; x: number; y: number; size?: number; anchor?: "start" | "middle" | "end" }) {
  if (!stat || stat.rank == null) return null;
  const text = rankLabel(stat);
  const w = textWidth(text, size, 800) + size * 0.9;
  const h = size * 1.5;
  const left = anchor === "start" ? x : anchor === "middle" ? x - w / 2 : x - w;
  const neutral = stat.direction === "neutral";
  const fill = stat.tier === "top" ? TOP_BG : stat.tier === "bottom" ? BOTTOM_BG : neutral ? "#ffffff" : "#e2e6ea";
  return (
    <g>
      <rect x={left} y={y} width={w} height={h} rx={h / 2} fill={fill} stroke={neutral ? LINE : "none"} strokeWidth={2} />
      <T x={left + w / 2} y={y + h / 2 + size * 0.36} size={size} weight={800} anchor="middle" fill={tierInk(stat, neutral ? MUTED : INK)}>
        {text}
      </T>
    </g>
  );
}

/** 小見出し（左にチームの色の線） */
export function Section({ x, y, color, children, size = 26 }: { x: number; y: number; color: string; children: string; size?: number }) {
  return (
    <g>
      <rect x={x} y={y - size + 2} width={7} height={size + 2} rx={3} fill={color} />
      <T x={x + 18} y={y} size={size} weight={800}>
        {children}
      </T>
    </g>
  );
}

/** 文字を横に続けて並べる（大きさの違う文字を1行に置く）。下の線をそろえる */
export function InlineText({ x, y, parts }: { x: number; y: number; parts: { text: string; size: number; weight?: number; fill?: string; gap?: number }[] }) {
  let cx = x;
  return (
    <g>
      {parts.map((p, i) => {
        const el = (
          <T key={i} x={cx} y={y} size={p.size} weight={p.weight ?? 400} fill={p.fill ?? INK}>
            {p.text}
          </T>
        );
        cx += textWidth(p.text, p.size, p.weight ?? 400) + (p.gap ?? 0);
        return el;
      })}
    </g>
  );
}

export { BAD, GOOD, INK, LINE, MUTED, SOFT, T, inkOn, mix, teamInk, textWidth, Logo };
export type { Logos };
