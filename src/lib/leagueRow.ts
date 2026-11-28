// リーグ平均の行（DESIGN.md 149章）。全チームスタッツと、比較（比較ページ・チーム詳細の比較タブ）で同じ部品を使う。
// 選んでいる条件で絞った全チームの行から、割合は合計÷合計・1試合平均は合計÷延べ試合数になるように出す（カウント系をチーム数で割る）。
import { averageTotals, LEAGUE_TEAM_ID, LEAGUE_TEAM_NAME } from "./leagueAverage";
import { mergePaint, withPaint } from "./teamPaint2";
import type { BoxscoreTabKey } from "../components/BoxscoreTable";
import type { Column } from "../components/SortableTable";
import { splitClassificationSeason } from "./classificationFilter";
import { foulColumnsSplit } from "./ruleChange";
import { buildTeamCategoryColumns, type TeamColumnContext } from "./teamSeasonRanking";
import type { AllTeamsRow, TeamPerspective } from "./teamStatsColumns";

/** 試合のあるチームの行からリーグ平均の行を作る。試合のあるチームが無ければ null */
export function leagueRowOf(rows: readonly AllTeamsRow[]): AllTeamsRow | null {
  const played = rows.filter((r) => r.gamesPlayed > 0);
  if (played.length === 0) return null;
  return {
    team: { teamId: LEAGUE_TEAM_ID, teamName: LEAGUE_TEAM_NAME },
    gamesPlayed: played.reduce((sum, r) => sum + r.gamesPlayed, 0) / played.length,
    wins: 0,
    losses: 0,
    totals: withPaint(averageTotals(played.map((r) => r.totals)), mergePaint(played.map((r) => r.totals))),
  };
}

/**
 * 比較の Scoring の表に並ぶ MIN・PTS は Traditional の列の式で出す（ランキングの Scoring には無い）。
 * 比較のリーグ平均の列で、Scoring のこの2項目が「-」にならないよう、Traditional の列を足す。ほかのタブでは足さない
 */
export function leagueExtraColumns(cat: BoxscoreTabKey, perspective: TeamPerspective, season: string): Column<AllTeamsRow>[] {
  if (cat !== "scoring") return [];
  const context: TeamColumnContext = { seasonStartYear: Number(season.split("-")[0]), classPointsSupported: splitClassificationSeason(season) };
  return buildTeamCategoryColumns("traditional", "perGame", perspective, true, true, foulColumnsSplit([season]), context);
}
