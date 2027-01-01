// 全チームスタッツ（各タブ・シチュエーション別）の、良い数値の上位3チーム（緑）・悪い数値の下位3チーム（赤）の色（設計書448章）。
// 順位の決め方・向き・色なしの項目はチーム詳細（407・408章）と同じ（compareRank.ts の teamRanksOf + rankDirection.ts）。
// 1位・最下位がいちばん濃い（tier-top-1〜3・tier-bot-1〜3）。画面・通信に依存しない純粋な関数だけ（保存キーの対象外）
import type { Column } from "../components/SortableTable";
import { teamRanksOf, TEAM_RANK_TIER_SIZE } from "./compareRank";
import { rankPositions } from "./seasonCompare";
import type { AllTeamsRow, TeamPerspective } from "./teamStatsColumns";

/** 視点によらず自チームの勝敗そのものを表す列（勝率）。opp でも反転しない */
const OWN_RESULT_KEYS = new Set(["winPct", "w", "l"]);
/** 色を付けない列（チーム名・試合数・勝敗の表記・延長のあった試合数） */
const NO_TIER_KEYS = new Set(["team", "g", "record", "otGames"]);

/** 列のマスに付けるクラス（上位3位は tier-top-1〜3、下位3位は tier-bot-1〜3）。teamId → クラス */
export function tierCellClasses<R extends AllTeamsRow>(rows: readonly R[], col: Column<R>, perspective: TeamPerspective): Map<string, string> {
  const out = new Map<string, string>();
  if (NO_TIER_KEYS.has(col.key)) return out;
  const own = OWN_RESULT_KEYS.has(col.key);
  // 負けの数は少ないほど良い（向きを決める表には「l」が無いので、少ないほど良い項目の TOV の向きを借りる）
  const target = (col.key === "l" ? { ...col, key: "tov" } : col) as unknown as Column<AllTeamsRow>;
  // 良し悪しのない項目（MIN・POSS・PACE・構成比など）も順位を付け、多い上位3は緑・少ない下位3は赤（多い・少ないを表す）（DESIGN.md 461章）
  const ranks = teamRanksOf(rows, target, own ? "own" : perspective, true, true);
  if (!ranks) return out;
  for (const [teamId, r] of ranks) {
    const prefix = r.kind === "count" ? ["count-hi", "count-lo"] : ["tier-top", "tier-bot"];
    if (r.tier === "top") out.set(teamId, `${prefix[0]}-${r.rank}`);
    else if (r.tier === "bottom") out.set(teamId, `${prefix[1]}-${r.bottomRank}`);
  }
  return out;
}

/** 各列に、順位の色のクラスを足した列を返す（並べ替えても色はその値に付いたまま。クラスは行の teamId で引く） */
export function withTierColors<R extends AllTeamsRow>(columns: readonly Column<R>[], rows: readonly R[], perspective: TeamPerspective): Column<R>[] {
  return columns.map((col) => {
    const classes = tierCellClasses(rows, col, perspective);
    if (classes.size === 0) return col;
    return { ...col, cellClass: (r: R) => classes.get(r.team.teamId) };
  });
}

/** 値だけで色を付ける表の、列ごとの向き。higher＝多いほど良い／lower＝少ないほど良い／count＝良し悪しなし（多い＝緑・少ない＝赤）／null＝色なし */
export type ValueTierDirection = "higher" | "lower" | "count" | null;

/** 下の withValueTierColors の表だけ: 同じ表示の値でこの数以上のチームが並んだら、そのチームには色を付けない（0 が並ぶ列で、ほとんどのチームが緑や赤になるのを防ぐ） */
export const VALUE_TIER_TIE_LIMIT = 5;

/**
 * 試合ログの合計（AllTeamsRow）を持たない表（Shooting・Forced TOV・On-Court Foreign）用。各列に、画面に出している値から決めた色のクラスを足した列を返す。
 * 決まりは withTierColors と同じ（同じ表示の値は同じ順位・「-」は入れない・6チーム以下は色なし）。ただし同じ値が VALUE_TIER_TIE_LIMIT チーム以上並んだ所は塗らない（順位は詰めない）。リーグ平均の行は rows に入れない
 */
export function withValueTierColors<R extends { team: { teamId: string } }>(
  columns: readonly Column<R>[],
  rows: readonly R[],
  directionOf: (col: Column<R>) => ValueTierDirection,
): Column<R>[] {
  return columns.map((col) => {
    const direction = NO_TIER_KEYS.has(col.key) ? null : directionOf(col);
    if (direction === null) return col;
    const entries = rows.map((r) => {
      const value = Number(col.sortValue(r));
      return { id: r.team.teamId, value, text: col.format ? col.format(r) : String(value) };
    });
    const classes = tierClassesFromValues(entries, direction !== "lower", direction === "count" ? "count" : "quality");
    const sameText = new Map<string, number>();
    for (const e of entries) sameText.set(e.text, (sameText.get(e.text) ?? 0) + 1);
    for (const e of entries) if (sameText.get(e.text)! >= VALUE_TIER_TIE_LIMIT) classes.delete(e.id);
    if (classes.size === 0) return col;
    return { ...col, cellClass: (r: R) => classes.get(r.team.teamId) };
  });
}

/**
 * 値と表示の文字だけから上位3・下位3の色を出す（Time to Shot の秒の列など、列の定義を持たない表用）。
 * 並べ方・同じ値の扱い・6つ以下は色なしは teamRanksOf と同じ。値の無いもの（NaN・「-」）は入れない
 */
export function tierClassesFromValues(entries: readonly { id: string; value: number; text: string }[], higherIsBetter: boolean, kind: "quality" | "count" = "quality"): Map<string, string> {
  const out = new Map<string, string>();
  const [topClass, bottomClass] = kind === "count" ? ["count-hi", "count-lo"] : ["tier-top", "tier-bot"];
  const ranked = entries.filter((e) => !Number.isNaN(e.value) && e.text !== "-");
  if (ranked.length <= TEAM_RANK_TIER_SIZE * 2) return out;
  const best = [...ranked].sort((a, b) => (higherIsBetter ? b.value - a.value : a.value - b.value));
  const fromTop = rankPositions(best.map((e) => e.text));
  const fromBottom = rankPositions([...best].reverse().map((e) => e.text));
  best.forEach((e, i) => {
    const rank = fromTop[i]!;
    const bottomRank = fromBottom[best.length - 1 - i]!;
    if (rank <= TEAM_RANK_TIER_SIZE) out.set(e.id, `${topClass}-${rank}`);
    else if (bottomRank <= TEAM_RANK_TIER_SIZE) out.set(e.id, `${bottomClass}-${bottomRank}`);
  });
  return out;
}
