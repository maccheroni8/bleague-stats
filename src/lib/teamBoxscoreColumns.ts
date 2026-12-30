// チームの表（チーム詳細の比較・日程結果・シチュエーション別成績、比較ページのチーム）で使う、ボックススコアのカテゴリタブの列。
// 試合詳細のボックススコア（BoxscoreTable の COLUMNS_BY_TAB）は選手の行とチーム合計の行を同じ列に並べるため、
// Scoring の %系（%PTS〜%FTA）は「個人 ÷ チーム全体」の定義のまま選手の行だけに値を出し、チーム合計の行は「-」にしている。
// チームだけの表ではその「-」が行ごと並んでしまうので、列定義そのものは変えず、チームの表の側でだけ次のように直す（DESIGN.md 136章・65-4章）:
// - %3PM・%2PM は「FGMに占める割合」（100×該当÷FGM）、%3PA・%2PA は「FGAに占める割合」（100×該当÷FGA）に差し替える（全チームスタッツ・ランキング・チーム詳細のシーズン別成績と同じ式）
// - %PTS・%FGM・%FGA・%FTM・%FTA: チームでは常に100%になるため、列ごと外す（%FTAに相当するFTA/FGAはアドバンスドのFTR）
import { FTR_BOX_COLUMN, boxscoreColumnsFor, type BoxscoreColumn, type BoxscoreTabKey, type ColumnCtx } from "../components/BoxscoreTable";
import { orbPct, safeDiv } from "../../shared/formulas";
import type { BoxscoreCounts } from "./boxscoreAggregate";
import type { TeamGameBoxTotals } from "./playerSeasonBoxscore";
import { formatPct100 } from "./format";
import { arrangeScoringColumns } from "./scoringGroups";

/** チームの表では出さない列（選手の「個人 ÷ チーム全体」で、チームの値にすると常に100%になる） */
export const TEAM_HIDDEN_BOXSCORE_COLUMN_KEYS: ReadonlySet<string> = new Set(["pctpts", "pctfgm", "pctfga", "pctftm", "pctfta"]);

/** チームの表での、FGM（成功）または FGA（試投）に占める割合（0〜100）。選手の行の「チーム内の割合」とは別の意味の項目 */
const FGA_SHARE: Record<string, (c: BoxscoreCounts) => number> = {
  pct3pm: (c) => safeDiv(100 * c.pt3m, c.pt2m + c.pt3m),
  pct3pa: (c) => safeDiv(100 * c.pt3a, c.pt2a + c.pt3a),
  pct2pm: (c) => safeDiv(100 * c.pt2m, c.pt2m + c.pt3m),
  pct2pa: (c) => safeDiv(100 * c.pt2a, c.pt2a + c.pt3a),
};

/** ボックススコアのカテゴリタブの列を、チームの表向けに直したもの。自チーム・opp・+/- のどの視点でも、その側の合計から値を出す */
/** チームの表での名前（選手の %3PM・%3PA などは「個人÷チーム」の別の意味なので、チームは公式の書き方にそろえた名前にする。468章） */
const TEAM_SHARE_LABELS: Record<string, string> = { pct3pm: "%FGM3P", pct3pa: "%FGA3P", pct2pm: "%FGM2P", pct2pa: "%FGA2P" };

export function teamBoxscoreColumnsFor(tab: BoxscoreTabKey, foulSplit: boolean): BoxscoreColumn[] {
  const cols: BoxscoreColumn[] = boxscoreColumnsFor(tab, foulSplit)
    .filter((col) => !TEAM_HIDDEN_BOXSCORE_COLUMN_KEYS.has(col.key))
    .map((col) => {
      const share = FGA_SHARE[col.key];
      if (!share) return col;
      return { ...col, label: TEAM_SHARE_LABELS[col.key] ?? col.label, format: (c: BoxscoreCounts) => formatPct100(share(c)), value: (c: BoxscoreCounts) => share(c) };
    });
  // チームの %3PM・%3PA などは「ショット分布」なので、チームの列として並べ直す（DESIGN.md 539章）
  return tab === "scoring" ? arrangeScoringColumns(cols, "team") : cols;
}

/** チームの OR%＝OR ÷（OR＋相手のDR）。試合詳細のチーム合計の行と同じ式。相手のDRが渡っていない・分母が0なら値なし */
function teamOrPct(c: BoxscoreCounts, ctx: ColumnCtx): number | undefined {
  return ctx.oppDreb !== undefined && c.oreb + ctx.oppDreb > 0 ? orbPct(c.oreb, ctx.oppDreb) : undefined;
}

const TEAM_OR_PCT_COLUMN: BoxscoreColumn = {
  key: "orbpct",
  label: "OR%",
  format: (c, ctx) => {
    const v = teamOrPct(c, ctx);
    return v === undefined ? "-" : formatPct100(v);
  },
  value: teamOrPct,
};

/**
 * チーム詳細の日程結果・シチュエーション別成績の列。アドバンスドは TOV% の右に FTR・OR%（シーズン別成績と同じ並び。DESIGN.md 588章）。
 * 比較の表は FTR・OR% を別の定義で持つので、teamBoxscoreColumnsFor には入れない。OR% を出すには合計を withOpponentDreb に通す
 */
export function teamGameTableColumnsFor(tab: BoxscoreTabKey, foulSplit: boolean): BoxscoreColumn[] {
  const cols = teamBoxscoreColumnsFor(tab, foulSplit);
  if (tab !== "advanced") return cols;
  const i = cols.findIndex((c) => c.key === "tovpct");
  return [...cols.slice(0, i + 1), FTR_BOX_COLUMN, TEAM_OR_PCT_COLUMN, ...cols.slice(i + 1)];
}

/** OR% の分母に使う相手のDRを添える（自チームの行には相手の、相手の行には自チームの DR） */
export function withOpponentDreb(t: TeamGameBoxTotals): TeamGameBoxTotals {
  return { ...t, ownCtx: { ...t.ownCtx, oppDreb: t.opp.dreb }, oppCtx: { ...t.oppCtx, oppDreb: t.own.dreb } };
}
