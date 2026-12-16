import { useLayoutEffect, useRef } from "react";
import { hasScoringGroups, scoringGroupRuns } from "../lib/scoringGroups";

/**
 * Scoring の表の、列の見出しの上の段（まとまりの名前）。列に印（group）が無ければ何も出さない。
 * leading は列の配列より前にある見出しの数（名前・シーズンなど）、trailing は後ろにある見出しの数（会場など）。
 * 表を横に動かしても名前が見えるように、名前は固定列のすぐ右に貼り付ける（固定列の幅を測って --group-label-left に入れる）
 */
export function ScoringGroupRow({ columns, leading = 0, trailing = 0 }: { columns: readonly { key: string }[]; leading?: number; trailing?: number }) {
  const ref = useRef<HTMLTableRowElement>(null);
  useLayoutEffect(() => {
    const row = ref.current;
    const head = row?.nextElementSibling?.firstElementChild;
    if (!row || !head) return;
    // 左に固定した列（1列か2列）の幅を足す。固定した列は left が指定されている（見出しは縦の固定だけでも sticky になる）
    const update = () => {
      let width = 0;
      for (const cell of row.nextElementSibling?.children ?? []) {
        const style = getComputedStyle(cell);
        if (style.position !== "sticky" || style.left === "auto") break;
        width += cell.getBoundingClientRect().width;
      }
      row.style.setProperty("--group-label-left", `${width + 6}px`);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(head);
    return () => observer.disconnect();
  });
  if (!hasScoringGroups(columns)) return null;
  const runs = scoringGroupRuns(columns);
  return (
    <tr className="col-group-row" ref={ref}>
      {Array.from({ length: leading }, (_, i) => (
        <th key={`lead-${i}`} />
      ))}
      {runs.map((r) => {
        const prevGrouped = r.start > 0 && runs.some((x) => x.group !== undefined && x.start + x.span === r.start);
        return (
          <th key={r.start} colSpan={r.span > 1 ? r.span : undefined} className={r.group || prevGrouped ? "col-group-start" : undefined}>
            {r.label && <span className="col-group-label">{r.label}</span>}
          </th>
        );
      })}
      {Array.from({ length: trailing }, (_, i) => (
        <th key={`trail-${i}`} className={i === 0 && runs[runs.length - 1]?.group ? "col-group-start" : undefined} />
      ))}
    </tr>
  );
}
