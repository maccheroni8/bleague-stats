// チーム詳細の比較タブの「リーグ平均」の枠。値は、枠の条件（シーズン・試合区分・絞り込み）で絞った全チームの集計
// （ランキング・全チームスタッツと同じ useTeamSeasonRanking）から、全チームスタッツと同じ部品（leagueRowOf）で出す
import type { BoxscoreTabKey } from "../components/BoxscoreTable";
import type { TeamCompareOverride } from "./compareShared";
import type { League } from "./league";
import { leagueExtraColumns, leagueRowOf } from "./leagueRow";
import type { SeasonGameTypeFilter } from "./playerSeasonBoxscore";
import type { SituationalFilter } from "./situational";
import type { TeamPerspective } from "./teamStatsColumns";
import { useTeamSeasonRanking, type TeamRankingParams } from "./teamSeasonRanking";
import { DEFAULT_STAT_CONDITIONS } from "./statConditions";

export type LeagueCompareRowState =
  | { status: "idle" | "loading" | "empty" }
  | { status: "error"; error: string }
  | { status: "ready"; override: TeamCompareOverride };

export function useLeagueCompareRow({
  season,
  gameType,
  perspective,
  filter,
  cat,
  enabled,
  league,
}: {
  season: string;
  gameType: SeasonGameTypeFilter;
  perspective: TeamPerspective;
  filter: SituationalFilter;
  cat: BoxscoreTabKey;
  enabled: boolean;
  league: League;
}): LeagueCompareRowState {
  const paramsFor = (category: BoxscoreTabKey): TeamRankingParams => ({
    category,
    statKey: "",
    displayMode: "perGame",
    gameType,
    perspective,
    filter,
    turnoverDirection: "forced",
    period: "all",
    statConditions: DEFAULT_STAT_CONDITIONS,
    classFilter: "all",
  });
  const on = enabled && !!season;
  const main = useTeamSeasonRanking(season, paramsFor(cat), { enabled: on, skipConditionItems: true, league, foulIndex: cat === "misc", tovBalls: cat === "misc" });
  // 比較の Scoring には、ランキングでは Misc にある項目も並ぶ。2つ目は Traditional 以外で、列の式を探す先を増やすためだけに使う
  const second = useTeamSeasonRanking(season, paramsFor(cat === "scoring" ? "misc" : "traditional"), {
    enabled: on && cat !== "traditional",
    skipConditionItems: true,
    league,
    foulIndex: false,
  });
  if (!on) return { status: "idle" };
  if (main.teamsError || main.rawGamesFailedCount > 0) return { status: "error", error: "この条件の記録を読み込めませんでした" };
  if (main.teamsLoading || main.gameLogsLoading || !main.gameLogsByTeam || main.rawGamesLoading) return { status: "loading" };
  const row = leagueRowOf(main.boxRows);
  if (!row) return { status: "empty" };
  return {
    status: "ready",
    override: {
      row,
      columns: [...main.columns, ...second.columns, ...leagueExtraColumns(cat, perspective, season)],
      // リーグ平均は +/- を出さない（全チームスタッツと同じ）
      unavailable: () => perspective === "diff",
    },
  };
}
