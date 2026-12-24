// チーム内リーダーの画像で、今までの大きさでは入らない長い名前の置き方（DESIGN.md 563章）。
// 順番は ①名前と数字の間を詰める ②文字を小さくする ③2行にする。それでも入らないときだけ null（今までどおり名字だけ）

/** 文字の幅（px）を測る関数（画面では gameImages/parts の textWidth） */
export type Measure = (text: string, size: number, weight: number) => number;

export interface NameSlot {
  weight: number;
  /** ふだんの文字の大きさ */
  size: number;
  /** 1行で名前に使える幅（詰めたあと） */
  width: number;
  /** 1行で縮める下限 */
  minOneLine: number;
  /** 2行にするときの大きさの上限と下限 */
  maxTwoLine: number;
  minTwoLine: number;
}

export interface NameLayout {
  /** 1行か2行 */
  lines: string[];
  size: number;
}

/** 2つに分ける位置。「・」は1行目の末尾に残し、空白は落とす */
function splits(name: string, separator: "・" | "space"): [string, string][] {
  const out: [string, string][] = [];
  for (let i = 1; i < name.length - 1; i += 1) {
    if (separator === "・" && name[i] === "・") out.push([name.slice(0, i + 1), name.slice(i + 1)]);
    if (separator === "space" && /[ 　]/.test(name[i]!)) out.push([name.slice(0, i), name.slice(i + 1)]);
  }
  return out;
}

export function layoutLongName(name: string, slot: NameSlot, measure: Measure): NameLayout | null {
  const widthAtFull = measure(name, slot.size, slot.weight);
  const oneLine = Math.min(slot.size, (slot.size * slot.width) / widthAtFull);
  if (oneLine >= slot.minOneLine) return { lines: [name], size: oneLine };
  // 「・」で分けられるならそちらを先に（「エル ダーウィッチ」のような姓の中の空白では切らない）
  for (const separator of ["・", "space"] as const) {
    let best: NameLayout | null = null;
    for (const lines of splits(name, separator)) {
      const widest = Math.max(...lines.map((l) => measure(l, slot.maxTwoLine, slot.weight)));
      const size = Math.min(slot.maxTwoLine, (slot.maxTwoLine * slot.width) / widest);
      if (size >= slot.minTwoLine && (!best || size > best.size)) best = { lines, size };
    }
    if (best) return best;
  }
  return null;
}
