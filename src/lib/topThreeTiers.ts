// 表の「各項目の上位3位（良い数値＝緑）・下位3位（反対側＝赤）」に色を付けるための判定（画面だけ。保存キーの対象外。設計書438章）。
// 同じ値は同じ順位で、自分より良い値のチームが3つ未満なら上位3位（1位・2位・2位・4位のように次を飛ばす順位の付け方。143-3章）。
// 値の無い行（undefined・NaN）は数えず、色も付けない

export type BetterDirection = "high" | "low";

/** rows のうち、valueOf の値が上位3位に入る行の位置（0始まり）と、その順位（1〜3。同じ値は同じ順位）。色の濃さを順位で変えるのに使う */
export function topThreeRanks<T>(rows: readonly T[], valueOf: (row: T) => number | undefined, better: BetterDirection): Map<number, 1 | 2 | 3> {
  const values = rows.map((r) => {
    const v = valueOf(r);
    return v === undefined || Number.isNaN(v) ? undefined : v;
  });
  const result = new Map<number, 1 | 2 | 3>();
  values.forEach((v, i) => {
    if (v === undefined) return;
    const strictlyBetter = values.filter((w) => w !== undefined && (better === "high" ? w > v : w < v)).length;
    if (strictlyBetter < 3) result.set(i, (strictlyBetter + 1) as 1 | 2 | 3);
  });
  return result;
}

/** rows のうち、valueOf の値が上位3位に入る行の位置（0始まり）の集合 */
export function topThreeIndexes<T>(rows: readonly T[], valueOf: (row: T) => number | undefined, better: BetterDirection): Set<number> {
  return new Set(topThreeRanks(rows, valueOf, better).keys());
}

/** 上位3位（緑）のマスのクラス。1位がいちばん濃い（rank-tier-1〜3） */
export const topTierClass = (rank: 1 | 2 | 3): string => `rank-tier-top rank-tier-${rank}`;
/** 反対側の3位（赤）のマスのクラス。いちばん悪い値がいちばん濃い */
export const bottomTierClass = (rank: 1 | 2 | 3): string => `rank-tier-bottom rank-tier-${rank}`;

/** 値のある行がすべて同じ値の列（比べる差が無いので、色を塗らない） */
export function isUniform<T>(rows: readonly T[], valueOf: (row: T) => number | undefined): boolean {
  const values = rows.map(valueOf).filter((v) => v !== undefined && !Number.isNaN(v));
  return new Set(values).size <= 1;
}

/**
 * rows の位置（0始まり）→ マスのクラス。上位3位は緑、反対側から数えた3位は赤。
 * 両方に入るマス（同じ値が多いときや、比べるクラブが少ないとき）は緑だけにする（全チームスタッツの teamTierColors.ts と同じ）。
 * 全クラブが同じ値の列は塗らない
 */
export function tierClasses<T>(rows: readonly T[], valueOf: (row: T) => number | undefined, better: BetterDirection): Map<number, string> {
  const result = new Map<number, string>();
  if (isUniform(rows, valueOf)) return result;
  for (const [i, rank] of topThreeRanks(rows, valueOf, better === "high" ? "low" : "high")) result.set(i, bottomTierClass(rank));
  for (const [i, rank] of topThreeRanks(rows, valueOf, better)) result.set(i, topTierClass(rank));
  return result;
}
