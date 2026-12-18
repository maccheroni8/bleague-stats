/** 順位表の推移グラフの「強調するクラブ」で共通の定数・並び（設計書543章） */

/** 強調していないチームの線・ロゴの濃さ */
export const DIM_OPACITY = 0.2;

/** 描く順（あとのものが手前）。もとは順位が良いチームほど手前（逆順に描く）。強調するチームはさらにその手前 */
export function drawOrder<T extends { teamId: string }>(teams: T[], highlight: Set<string> | null): T[] {
  const rev = [...teams].reverse();
  if (!highlight) return rev;
  return [...rev.filter((t) => !highlight.has(t.teamId)), ...rev.filter((t) => highlight.has(t.teamId))];
}
