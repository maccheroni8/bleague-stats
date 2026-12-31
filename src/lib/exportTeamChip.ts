// 保存画像のチームの欄を、ロゴと正式名称の代わりに、チームカラーの四角（略称か正式名称）にする。
// 写し取った側（html2canvas の iframe の中）だけを変え、画面の表は変えない。四角の部品は components/SaveTeamChip.tsx。
// 画像の幅・行の高さは「ロゴ＋正式名称」のときと同じにし、チームの欄が狭くなった分はほかの列へ配る
import type { SaveTeamLabel } from "./exportFormat";

const HEADER = 'th[data-col="team"], th[data-col="teamName"]';
/** 四角の左右の余白（index.css の .save-team-chip の inset）の合計 */
const CHIP_INSET = 14;
/** 四角の中の、文字の左右に最低限空ける幅の合計 */
const TEXT_PAD = { abbr: 20, full: 16 };
const FONT_PX = { abbr: 17, full: 15 };
/** 略称の欄の幅の下限 */
const ABBR_MIN_WIDTH = 112;

/** 今の保存画像に、チームカラーの四角に替えられるチームの欄が出ているか（グラフだけの画像では false） */
export function hasSaveTeamChip(target: HTMLElement): boolean {
  return Array.from(target.querySelectorAll<HTMLElement>(".save-team-chip")).some((c) => (c.closest("td")?.getClientRects().length ?? 0) > 0);
}

export function applyTeamChips(root: HTMLElement, label: SaveTeamLabel): void {
  if (label === "logo") return;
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
