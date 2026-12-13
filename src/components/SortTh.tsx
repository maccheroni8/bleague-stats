import type { ReactNode, ThHTMLAttributes } from "react";
import type { TableSort } from "../lib/useTableSort";
import { SortMark } from "./SortMark";

/** 押すと並べ替わる見出し（DESIGN.md 525章）。印と色はランキングの達成記録と同じ */
export function SortTh({
  table,
  sortKey,
  className,
  children,
  ...rest
}: { table: TableSort; sortKey: string; children?: ReactNode } & ThHTMLAttributes<HTMLTableCellElement>) {
  const active = table.sort?.key === sortKey;
  const descending = table.sort?.dir === "desc";
  return (
    <th
      {...rest}
      className={className ? `${className} sortable-col` : "sortable-col"}
      onClick={() => table.toggle(sortKey)}
      aria-sort={active ? (descending ? "descending" : "ascending") : undefined}
    >
      {children}
      <SortMark active={active} descending={descending} />
    </th>
  );
}
