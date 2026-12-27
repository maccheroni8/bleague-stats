// 「項目・所属チーム・スタッツ」と並ぶ表で、同じ項目（シーズン・区分・区間）が続く行を1つのまとまりとして扱う。
// 並べ替えは、まとまりの単位で行う（値は合計行のもの。1チームだけのまとまりはその行のもの）。まとまりの中の「チーム別の行 → 合計行」の順は変えない。
import { sortRowsBy, type SortState, type SortValue } from "./useTableSort";

export interface TeamRow {
  /** 「複数チーム」の合計行か */
  isCombined: boolean;
}

/** 続いている同じ項目の行をまとめる */
export function groupConsecutive<T>(rows: readonly T[], keyOf: (row: T) => string): T[][] {
  const out: T[][] = [];
  let last: string | null = null;
  for (const row of rows) {
    const key = keyOf(row);
    if (last === key && out.length > 0) out[out.length - 1]!.push(row);
    else out.push([row]);
    last = key;
  }
  return out;
}

/** まとまりを代表する行（合計行。1チームだけならその行） */
export function groupHead<T extends TeamRow>(group: readonly T[]): T {
  return group.find((r) => r.isCombined) ?? group[0]!;
}

/** 「合算」を選んでいるときに残す行（合計行。1チームだけの項目はその行） */
export function combinedRowsOnly<T extends TeamRow>(rows: T[]): T[] {
  return rows.some((r) => r.isCombined) ? rows.filter((r) => r.isCombined) : rows;
}

/** まとまりの単位で並べ替える。チームの列（team）は、まとまりの先頭のチームで並べる */
export function sortGroups<T extends TeamRow>(groups: T[][], sort: SortState | null, values: Record<string, (row: T) => SortValue>): T[][] {
  const wrapped = Object.fromEntries(
    Object.entries(values).map(([key, value]) => [key, (g: T[]) => value(key === "team" ? g[0]! : groupHead(g))]),
  );
  return sortRowsBy(groups, sort, wrapped);
}

export interface MergedRow<T> {
  row: T;
  /** 項目のセルの rowSpan。0 は、上の行のセルに含まれている（この行には項目のセルを出さない） */
  span: number;
}

export function mergedRows<T>(groups: readonly T[][]): MergedRow<T>[] {
  return groups.flatMap((g) => g.map((row, i) => ({ row, span: i === 0 ? g.length : 0 })));
}

/** 2行以上のまとまりがある表か（あるときだけ、項目の境目の線を出す） */
export const hasMergedGroup = (groups: readonly unknown[][]): boolean => groups.some((g) => g.length > 1);

/** 行に付けるクラス（項目の始まりの行・上のセルに含まれている行） */
export const mergedRowClass = (span: number, ...extra: (string | false | undefined)[]): string =>
  [span === 0 ? "merged-follow" : "merged-start", ...extra].filter(Boolean).join(" ");
