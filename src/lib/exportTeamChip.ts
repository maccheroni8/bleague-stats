// 保存画像のチームの欄を、ロゴと正式名称の代わりに、チームカラーの四角（略称か正式名称）にする。
// 写し取った側（html2canvas の iframe の中）だけを変え、画面の表は変えない。四角の部品は components/SaveTeamChip.tsx。
// 画像の幅・行の高さは「ロゴ＋正式名称」のときと同じにし、チームの欄が狭くなった分はほかの列へ配る
import type { SaveTeamLabel } from "./exportFormat";
import { teamNameUnits } from "./nameLayout";

const HEADER = 'th[data-col="team"], th[data-col="teamName"], th.save-team-head';
/** 四角の左右の余白（index.css の .save-team-chip の inset）の合計 */
const CHIP_INSET = 14;
/** 四角の中の、文字の左右に最低限空ける幅の合計 */
const TEXT_PAD = { abbr: 20, full: 16 };
const FONT_PX = { abbr: 17, full: 15 };
/** 略称の欄の幅の下限 */
const ABBR_MIN_WIDTH = 112;

/** 図解のチームの欄に入りきらない正式名称の、1行のまま小さくする下限。これより小さくなるときは地名とクラブ名の間で2行にする */
const LINE_MIN_PX = 12;
/** チームの欄（表のマスか、年齢分布のチームの欄） */
const CELL = "td, .figure-team-cell";

/** 今の保存画像に、チームカラーの四角に替えられるチームの欄が出ているか（グラフだけの画像では false） */
export function hasSaveTeamChip(target: HTMLElement): boolean {
  return Array.from(target.querySelectorAll<HTMLElement>(".save-team-chip")).some((c) => (c.closest(CELL)?.getClientRects().length ?? 0) > 0);
}

/**
 * 図解の四角（年齢分布と、列の幅を固定した表）。欄の幅は変えず、入りきらない正式名称だけ、字を小さくするか2行にして収める。
 * heights・widths は、四角に替える前（ロゴ版）の欄の大きさ
 */
function fitChipsInFixedCells(cells: { chip: HTMLElement }[], widths: number[], heights: number[], label: "abbr" | "full"): void {
  cells.forEach(({ chip }, i) => {
    const base = Math.min(FONT_PX[label], Math.floor(heights[i]! * 0.45));
    chip.style.fontSize = `${base}px`;
    const text = chip.querySelector<HTMLElement>(`.save-team-chip-${label}`)!;
    const room = widths[i]! - CHIP_INSET - TEXT_PAD[label];
    const fitted = () => Math.floor(((base * room) / text.getBoundingClientRect().width) * 2) / 2;
    const line = fitted();
    if (line >= base) return;
    const units = teamNameUnits(text.textContent ?? "");
    if (line >= LINE_MIN_PX || units.length < 2) {
      chip.style.fontSize = `${line}px`;
      return;
    }
    text.replaceChildren(...units.flatMap((unit, k) => (k > 0 ? [text.ownerDocument.createElement("br"), unit] : [unit])));
    text.classList.add("save-team-chip-lines");
    chip.style.fontSize = `${Math.min(fitted(), LINE_MIN_PX + 1, Math.floor((heights[i]! - 3) / units.length / 1.15))}px`;
  });
}

/** 表ではない図（年齢分布）。列の位置（点・縦線・目盛り・人数など）はロゴ版のまま、チームの欄だけを四角にする。欄の幅が決まっているので、地区ごとの画像でも四角の幅は同じ */
function applyToRows(root: HTMLElement, label: "abbr" | "full"): boolean {
  const cells = Array.from(root.querySelectorAll<HTMLElement>(".figure-team-cell .save-team-chip"))
    .map((chip) => ({ chip, cell: chip.closest<HTMLElement>(".figure-team-cell")! }))
    .filter(({ cell }) => cell.getClientRects().length > 0);
  if (cells.length === 0) return false;
  const rows = cells.map(({ cell }) => cell.parentElement!);
  const heights = rows.map((row) => row.getBoundingClientRect().height);
  const widths = cells.map(({ cell }) => cell.getBoundingClientRect().width);
  root.classList.add(`export-teamchip-${label}`);
  rows.forEach((row, i) => {
    row.style.boxSizing = "border-box";
    row.style.height = `${heights[i]}px`;
  });
  fitChipsInFixedCells(cells, widths, heights, label);
  return true;
}

export function applyTeamChips(root: HTMLElement, label: SaveTeamLabel): void {
  if (label === "logo") return;
  if (applyToRows(root, label)) return;
  const tables = Array.from(root.querySelectorAll("table"))
    .map((table) => ({
      table,
      header: table.querySelector<HTMLElement>(HEADER),
      cells: Array.from(table.querySelectorAll<HTMLElement>(".save-team-chip"))
        .map((chip) => ({ chip, td: chip.closest("td")! }))
        .filter(({ td }) => td.getClientRects().length > 0),
    }))
    .filter((t) => t.cells.length > 0)
    .map((t) => ({
      ...t,
      width: t.table.getBoundingClientRect().width,
      column: t.cells[0]!.td.getBoundingClientRect().width,
      heights: t.cells.map(({ td }) => td.getBoundingClientRect().height),
      // 図解の表（見出しに save-team-head を付けている）は、列の幅を固定している
      fixed: !!t.header?.classList.contains("save-team-head"),
    }));
  if (tables.length === 0) return;
  const rootWidth = root.getBoundingClientRect().width;
  root.classList.add(`export-teamchip-${label}`);
  root.style.boxSizing = "border-box";
  root.style.width = `${rootWidth}px`;

  // 1枚に複数の表があるとき（地区ごとの順位表など）も、四角の幅は全部で同じにする
  let text = 0;
  let marks = 0;
  for (const t of tables) {
    t.cells.forEach(({ chip, td }, i) => {
      chip.style.fontSize = `${Math.min(FONT_PX[label], Math.floor(t.heights[i]! * 0.45))}px`;
      text = Math.max(text, chip.querySelector(`.save-team-chip-${label}`)!.getBoundingClientRect().width);
      // 四角の右に残す印（★・王冠など）
      const mark = td.querySelector<HTMLElement>(".race-marks");
      if (mark) marks = Math.max(marks, mark.getBoundingClientRect().width + 6);
    });
  }
  const need = Math.ceil(text) + TEXT_PAD[label] + CHIP_INSET + marks;
  const column = label === "abbr" ? Math.max(ABBR_MIN_WIDTH + marks, need) : Math.max(need, ...tables.map((t) => t.column));
  root.style.setProperty("--save-chip-right", `${marks}px`);
  for (const t of tables) {
    // 列の幅を固定した図解の表: 正式名称はロゴ版の列の幅のまま（入りきらない名前は字を小さくする）。略称は欄を狭めて、残りをほかの列へ配る
    if (t.fixed) {
      if (label === "abbr" && t.header) {
        const col = t.table.querySelectorAll<HTMLElement>("col")[(t.header as HTMLTableCellElement).cellIndex];
        for (const el of [t.header, col]) if (el) el.style.width = `${column}px`;
      }
      t.cells.forEach(({ td }, i) => (td.style.height = `${t.heights[i]}px`));
      fitChipsInFixedCells(t.cells, t.cells.map(({ td }) => td.getBoundingClientRect().width), t.heights, label);
      continue;
    }
    t.table.style.width = `${t.width}px`;
    t.table.style.minWidth = `${t.width}px`;
    for (const el of [t.header, ...t.cells.map((c) => c.td)]) {
      if (!el) continue;
      el.style.boxSizing = "border-box";
      el.style.width = el.style.minWidth = el.style.maxWidth = `${column}px`;
    }
    t.cells.forEach(({ td }, i) => (td.style.height = `${t.heights[i]}px`));
  }
}
