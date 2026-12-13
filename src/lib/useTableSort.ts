import { useState } from "react";
import { usePageState } from "./pageStateCache";

/**
 * 表の並べ替え（項目名を押すと昇順・降順が切り替わる。DESIGN.md 525章）。
 * 並べ替えていないときは渡された行の順のまま。別の項目を押すと大きい順（▼）から、もう一度押すと反転する。
 * 値が無い行（null・undefined・NaN。「-」の表示）は、向きによらず最後。同じ値は元の順のまま
 */
export type SortValue = number | string | null | undefined;
export type SortDir = "asc" | "desc";
export type SortState = { key: string; dir: SortDir };

export interface TableSort {
  sort: SortState | null;
  toggle: (key: string) => void;
}

export function sortRowsBy<T>(rows: T[], sort: SortState | null, values: Record<string, (row: T) => SortValue>): T[] {
  const value = sort ? values[sort.key] : undefined;
  if (!sort || !value) return rows;
  const factor = sort.dir === "asc" ? 1 : -1;
  const missing = (v: SortValue): v is null | undefined => v === null || v === undefined || (typeof v === "number" && Number.isNaN(v));
  return [...rows].sort((a, b) => {
    const av = value(a);
    const bv = value(b);
    if (missing(av) || missing(bv)) return missing(av) === missing(bv) ? 0 : missing(av) ? 1 : -1;
    if (typeof av === "number" && typeof bv === "number") return (av - bv) * factor;
    return String(av).localeCompare(String(bv), "ja") * factor;
  });
}

/** initial は「今の並びがその項目の順そのもの」のときだけ渡す（印が付くだけで行の順は変わらない） */
export function useTableSort(initial: SortState | null = null): TableSort {
  const [sort, setSort] = useState<SortState | null>(initial);
  return { sort, toggle: (key) => setSort((s) => nextSort(s, key)) };
}

/** 保存画像が画面と別の部品を描くとき用。並びをページの状態に持ち、あとから描く部品も同じ並びで始まる */
export function usePageTableSort(pageKey: string): TableSort {
  const [sort, setSort] = usePageState<SortState | null>(pageKey, null);
  return { sort, toggle: (key) => setSort((s) => nextSort(s, key)) };
}

const nextSort = (s: SortState | null, key: string): SortState =>
  s?.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "desc" };

/** 表に出ている文字から並べ替えの値を作る（「-」は値なし・「分:秒」は秒・%や+は外す） */
export function cellSortValue(text: string): number | null {
  const t = text.replace(/[,%＊]/g, "").replace(/^[−–]/, "-").trim();
  const time = /^([+-]?)(\d+):(\d{2})$/.exec(t);
  if (time) return (time[1] === "-" ? -1 : 1) * (Number(time[2]) * 60 + Number(time[3]));
  const n = Number.parseFloat(t);
  return Number.isNaN(n) ? null : n;
}

/** 勝敗の並び（勝ち越しの多い順。同じ勝ち越しなら勝ち数の多いほうが上） */
export const recordSortValue = (wins: number, losses: number): number | null => (wins + losses === 0 ? null : wins - losses + wins / 1000);
