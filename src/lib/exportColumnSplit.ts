// 横に長い表を、列で分けて複数枚の保存画像にする（DESIGN.md 545章）。
// 画面の部品は触らず、保存のときの複製側（html2canvas の iframe の中）の表から、ほかの枚の列を外して使う。
// 左に固定する列（シーズン・チーム など）はどの枚にも残し、見出しの上の段（まとまりの名前）・合計の行・縦の線も同じ表の中でそのまま残る。
// 分け方（何列ずつか）は列の幅だけで決める純粋な関数（planColumnParts）。複製側の DOM を読む部分は別の関数に分けてある（画面・通信に依存しない）

/** 1枚の表の幅（CSSピクセル）の上限の既定。これを超える表だけ分ける（画像は3倍なので、4,800px 前後まで） */
export const COLUMN_SPLIT_MAX_WIDTH = 1600;

/** 分け方の指定（保存の窓から、複製側の処理へ渡す） */
export interface ColumnPartSpec {
  /** 何枚目か（0 から） */
  index: number;
  /** 左に固定して、どの枚にも残す列の数 */
  fixed: number;
  /** 1枚の表の幅の上限（省略は COLUMN_SPLIT_MAX_WIDTH） */
  maxWidth?: number;
  /** 複製側で分け方が決まったとき、全部で何枚になるかを伝える（1枚で収まるときは 1） */
  report?: (count: number) => void;
}

/**
 * 分け方を決める。widths は表の列ごとの幅、fixed は左に固定する列の数。返すのは固定の列を除いた、各枚の列の範囲 [始まり, 終わり)。
 * 固定の列を除いた幅が maxWidth（固定の列の幅を引いた残り）に収まれば 1 つだけ。分けるときは、まとまり（boundaries の切れ目の間）を
 * 途中で切らずに、いちばん広い枚がなるべく狭くなる（＝枚の幅がそろう）ように、枚数をいちばん少なくして分ける。
 * 1つのまとまりだけで1枚に収まらないときだけ、そのまとまりを列の間で切る（boundaries が無いときは、どの列の間でも切れる）
 */
export function planColumnParts(
  widths: readonly number[],
  fixed: number,
  maxWidth: number = COLUMN_SPLIT_MAX_WIDTH,
  boundaries?: ReadonlySet<number>,
): Array<[number, number]> {
  const total = widths.length;
  if (total <= fixed) return [[fixed, total]];
  const fixedWidth = widths.slice(0, fixed).reduce((sum, w) => sum + w, 0);
  const dataWidth = widths.slice(fixed).reduce((sum, w) => sum + w, 0);
  const capacity = Math.max(maxWidth - fixedWidth, 300);
  if (dataWidth <= capacity + 1e-9) return [[fixed, total]];
  const widthOf = (start: number, end: number) => widths.slice(start, end).reduce((sum, w) => sum + w, 0);
  // 切れない最小の単位（まとまり）。1つで capacity を超えるまとまりは、列ごとに切れる単位にする
  const atoms: Array<[number, number]> = [];
  const edges = [fixed, ...[...(boundaries ?? [])].filter((c) => c > fixed && c < total).sort((x, y) => x - y), total];
  for (let i = 0; i + 1 < edges.length; i += 1) {
    const start = edges[i]!;
    const end = edges[i + 1]!;
    if (boundaries && boundaries.size > 0 && widthOf(start, end) <= capacity) atoms.push([start, end]);
    else for (let c = start; c < end; c += 1) atoms.push([c, c + 1]);
  }
  if (atoms.length < 2) return [[fixed, total]];
  const atomWidth = atoms.map(([start, end]) => widthOf(start, end));
  const prefix: number[] = [0];
  for (const w of atomWidth) prefix.push(prefix[prefix.length - 1]! + w);
  // 枚数 n のとき、いちばん広い枚の幅が最小になる分け方（動的計画法。atoms は多くても数十）
  const solve = (n: number) => {
    const best: number[][] = [];
    const from: number[][] = [];
    for (let k = 0; k <= n; k += 1) {
      best.push(new Array<number>(atoms.length + 1).fill(Infinity));
      from.push(new Array<number>(atoms.length + 1).fill(0));
    }
    best[0]![0] = 0;
    for (let k = 1; k <= n; k += 1) {
      for (let i = k; i <= atoms.length; i += 1) {
        for (let j = k - 1; j < i; j += 1) {
          const value = Math.max(best[k - 1]![j]!, prefix[i]! - prefix[j]!);
          if (value < best[k]![i]!) {
            best[k]![i] = value;
            from[k]![i] = j;
          }
        }
      }
    }
    return { max: best[n]![atoms.length]!, from };
  };
  let count = Math.min(atoms.length, Math.max(2, Math.ceil(dataWidth / capacity - 1e-9)));
  let solved = solve(count);
  while (solved.max > capacity + 1e-9 && count < atoms.length) {
    count += 1;
    solved = solve(count);
  }
  const cutAtoms: number[] = [];
  let i = atoms.length;
  for (let k = count; k >= 1; k -= 1) {
    cutAtoms.unshift(i);
    i = solved.from[k]![i]!;
  }
  const parts: Array<[number, number]> = [];
  let startAtom = 0;
  for (const endAtom of cutAtoms) {
    parts.push([atoms[startAtom]![0], atoms[endAtom - 1]![1]]);
    startAtom = endAtom;
  }
  return parts;
}

/** 表の1つのセルと、その表での列の位置（colspan・rowspan を考えて数えた） */
interface GridCell {
  el: HTMLTableCellElement;
  col: number;
  span: number;
  inHead: boolean;
}

/** 表のセルを、列の位置つきで並べる（見出しの rowspan が下の行の列をふさぐことを考える） */
export function tableGrid(table: HTMLTableElement): GridCell[] {
  const cells: GridCell[] = [];
  const pending: number[] = [];
  for (const row of Array.from(table.rows)) {
    const inHead = row.parentElement?.tagName === "THEAD";
    let col = 0;
    for (const el of Array.from(row.cells)) {
      while ((pending[col] ?? 0) > 0) col += 1;
      const span = Math.max(1, el.colSpan);
      cells.push({ el, col, span, inHead });
      if (el.rowSpan > 1) for (let k = col; k < col + span; k += 1) pending[k] = el.rowSpan;
      col += span;
    }
    for (let k = 0; k < pending.length; k += 1) if ((pending[k] ?? 0) > 0) pending[k] = pending[k]! - 1;
  }
  return cells;
}

/** 表の列の幅（1列だけのセルから測る。どの行にも1列だけのセルが無い列は、そのセルの幅を列数で割る） */
function columnWidths(cells: readonly GridCell[]): number[] {
  const total = cells.reduce((max, c) => Math.max(max, c.col + c.span), 0);
  const widths: number[] = new Array<number>(total).fill(0);
  const known: boolean[] = new Array<boolean>(total).fill(false);
  for (const c of cells) {
    if (c.span !== 1 || known[c.col]) continue;
    const width = c.el.getBoundingClientRect().width;
    if (width > 0) {
      widths[c.col] = width;
      known[c.col] = true;
    }
  }
  for (const c of cells) {
    if (c.span === 1) continue;
    const unknown: number[] = [];
    for (let k = c.col; k < c.col + c.span; k += 1) if (!known[k]) unknown.push(k);
    if (unknown.length === 0) continue;
    const rest = Math.max(0, c.el.getBoundingClientRect().width - widths.slice(c.col, c.col + c.span).reduce((s, w) => s + w, 0));
    for (const k of unknown) {
      widths[k] = rest / unknown.length;
      known[k] = true;
    }
  }
  return widths;
}

/** 切れ目に使える列（まとまりの始まり・終わり）。見出しの colspan が2以上のセルと、縦の線の印（col-group-start）の位置 */
function groupBoundaries(cells: readonly GridCell[], fixed: number): Set<number> {
  const set = new Set<number>();
  for (const c of cells) {
    if (c.el.classList.contains("col-group-start")) set.add(c.col);
    if (c.inHead && c.span > 1) {
      set.add(c.col);
      set.add(c.col + c.span);
    }
  }
  for (const c of [...set]) if (c <= fixed) set.delete(c);
  return set;
}

/** 保存する範囲の中で、いちばん幅の広い表 */
export function widestTable(root: HTMLElement): HTMLTableElement | null {
  let widest: HTMLTableElement | null = null;
  let widestWidth = 0;
  for (const table of Array.from(root.querySelectorAll<HTMLTableElement>("table"))) {
    const width = table.getBoundingClientRect().width;
    if (width > widestWidth) {
      widest = table;
      widestWidth = width;
    }
  }
  return widest;
}

/**
 * 複製側の保存範囲の中の、いちばん幅の広い表を列で分けて、spec.index 枚目の列だけにする。全部で何枚になるかを spec.report に伝える。
 * 戻り値は全部で何枚か（分けないときは 1）
 */
export function applyColumnPart(root: HTMLElement, spec: ColumnPartSpec): number {
  // 長い注記の行（保存範囲の幅が内容の最大幅になるため）に引き伸ばされない、表そのものの幅で分け方を決める。注記は表の幅で折り返す
  root.style.width = "min-content";
  const table = widestTable(root);
  if (!table) {
    spec.report?.(1);
    return 1;
  }
  const cells = tableGrid(table);
  const widths = columnWidths(cells);
  const parts = planColumnParts(widths, spec.fixed, spec.maxWidth ?? COLUMN_SPLIT_MAX_WIDTH, groupBoundaries(cells, spec.fixed));
  spec.report?.(parts.length);
  if (parts.length <= 1) return 1;
  const [start, end] = parts[Math.min(spec.index, parts.length - 1)]!;
  const kept = (col: number) => col < spec.fixed || (col >= start && col < end);
  for (const c of cells) {
    let keptSpan = 0;
    for (let k = c.col; k < c.col + c.span; k += 1) if (kept(k)) keptSpan += 1;
    if (keptSpan === 0) c.el.remove();
    else if (keptSpan !== c.span) c.el.colSpan = keptSpan;
  }
  return parts.length;
}

/** 見出しの名前の行に「（2/3）」を足す（複数枚に分けたときだけ） */
export function labelColumnPart(root: HTMLElement, index: number, count: number): void {
  if (count <= 1) return;
  const heading = root.querySelector<HTMLElement>(".export-heading h2");
  if (!heading) return;
  const span = heading.ownerDocument.createElement("span");
  span.className = "export-part-label";
  span.textContent = `（${index + 1}/${count}）`;
  heading.append(" ", span);
}

/** ファイル名に「_2of3」を足す（拡張子の前） */
export function partFilename(filename: string, index: number, count: number): string {
  if (count <= 1) return filename;
  const dot = filename.lastIndexOf(".");
  const body = dot === -1 ? filename : filename.slice(0, dot);
  const ext = dot === -1 ? "" : filename.slice(dot);
  return `${body}_${index + 1}of${count}${ext}`;
}
