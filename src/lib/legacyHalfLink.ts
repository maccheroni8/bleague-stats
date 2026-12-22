import { useEffect, useRef } from "react";
import type { SeasonHalfBoundary, SituationalFilter } from "./situational";

/** 前の分け方（リーグ全体の日付の境目で分けた期間指定）の前半戦・後半戦なら、どちらか。それ以外は null */
function legacyHalfOf(range: SituationalFilter["range"], boundary: SeasonHalfBoundary): 1 | 2 | null {
  if (range.kind !== "dateRange") return null;
  if (range.start === "" && range.end === boundary.firstHalfEnd) return 1;
  if (range.start === boundary.secondHalfStart && range.end === "") return 2;
  return null;
}

/**
 * 前の分け方で作ったリンク（URL に日付の期間指定として入っている前半戦・後半戦）を、今の前半戦・後半戦として開く（561章）。
 * 開いたときの条件だけを見る（あとから期間指定で同じ日付を入れても読み替えない）
 */
export function useOpenLegacyHalfLink(
  filter: SituationalFilter,
  boundary: SeasonHalfBoundary | null,
  onFilter: (next: SituationalFilter) => void,
): void {
  const initial = useRef(filter);
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !boundary) return;
    done.current = true;
    const half = filter === initial.current || JSON.stringify(filter) === JSON.stringify(initial.current) ? legacyHalfOf(filter.range, boundary) : null;
    if (half) onFilter({ ...filter, range: { kind: "half", half } });
    // boundary が読めたときに1回だけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boundary]);
}
