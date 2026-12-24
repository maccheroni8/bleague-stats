// チーム紹介の保存画像（横長）のオンザコート・シチュエーション別勝敗の読み込み。材料と計算の順番はチーム詳細（TeamDetailPage）と同じ（レギュラーシーズン・条件なし）
import { useMemo } from "react";
import { filterByGameType } from "../../../shared/gameType";
import { seasonRuleFor } from "../../../shared/seasonRules";
import type { TeamGameLog } from "../../../shared/types";
import { leagueBiweekPeriods } from "../../lib/biweekSituation";
import { fetchDivisionHistory, fetchGameSummaries, fetchPlayers, fetchSchedule, fetchSeasonRules, fetchTeams, fetchTeamStints } from "../../lib/data";
import type { League } from "../../lib/league";
import { buildOpponentRecords, buildOpponentSeasonWinRates } from "../../lib/opponentStrength";
import { buildSeasonHalves } from "../../lib/seasonHalves";
import { buildBackToBackStatus } from "../../lib/situational";
import { buildSituationalRecordGroups } from "../../lib/situationalRecordGroups";
import { foreignShareFromSeconds } from "../../lib/shareCharts";
import { sumForeignCourt, sumForeignDetail } from "../../lib/teamForeignCourt";
import { seasonOnCourtSummaryFromDetail } from "../../lib/teamLineupOnCourt";
import { loadTeamPeriodSource } from "../../lib/teamPeriodTotals";
import { CONDITION_COLUMNS, FLOW_COLUMNS, FOREIGN_SPLIT_GROUP, buildRecordColumns, buildWideLineups, type OnCourtData, type RecordGroup } from "../../lib/teamCard/wideData";
import { loadLeaders, type LeadersData } from "../../lib/teamCard/leaders";
import { useJsonData } from "../../lib/useJsonData";

export interface WideData {
  onCourt: OnCourtData | null;
  conditions: RecordGroup[][];
  flow: RecordGroup[][];
  leaders: LeadersData;
}

export function useWideData(season: string, league: League, teamId: string, logsByTeam: ReadonlyMap<string, readonly TeamGameLog[]> | null | undefined): { data: WideData | null; error: string | null } {
  const allLogs = logsByTeam?.get(teamId);
  const { data, error } = useJsonData(async () => {
    const [players, teams, summaries, schedule, divisions, rules, stints, period] = await Promise.all([
      fetchPlayers(season, league),
      fetchTeams(season, league),
      fetchGameSummaries(season, league),
      fetchSchedule(season, league),
      fetchDivisionHistory(),
      fetchSeasonRules(),
      fetchTeamStints(season, teamId, league).catch(() => null),
      loadTeamPeriodSource(season, league),
    ]);
    const leaders = loadLeaders(players, teams, teamId);
    return { players, teams, summaries, schedule, divisions, rules, stints, period, leaders };
  }, [season, league, teamId]);

  const wide = useMemo(() => {
    if (!data || !allLogs || !logsByTeam) return null;
    const { players, teams, summaries, schedule, divisions, rules, stints, period } = data;
    const logs = filterByGameType([...allLogs], "regular");
    const played = logs.filter((g) => g.min > 0);
    const max = seasonRuleFor(rules, season, league)?.maxForeignOnCourt;
    const detail = max !== undefined ? sumForeignDetail(period, played, "all") : null;
    const summary = detail && max !== undefined ? seasonOnCourtSummaryFromDetail(detail, max) : null;
    const shareOf = (list: readonly TeamGameLog[]) => {
      const sum = sumForeignCourt(null, list, "all", "own")!;
      return foreignShareFromSeconds(sum.seconds, sum.games);
    };
    const leagueLogs = [...logsByTeam.values()].flatMap((l) => filterByGameType([...l], "regular").filter((g) => g.min > 0));
    const defs = buildSituationalRecordGroups(
      logs,
      teamId,
      buildBackToBackStatus(summaries),
      buildOpponentSeasonWinRates(teams),
      divisions,
      season,
      league,
      buildOpponentRecords(summaries, teams, buildSeasonHalves(season, league, summaries, schedule.resultOnlyGames)),
      // 区切りをまたぐ区間（前後の区間と重なる）は出さない
      leagueBiweekPeriods(summaries, schedule).filter((p) => !p.spansBreak),
      { overtime: "log" },
    );
    return {
      onCourt: summary && stints ? { rows: summary.rows, total: summary.total, games: summary.games, lineups: buildWideLineups(stints, played, players, teamId), share: shareOf(played), leagueShare: shareOf(leagueLogs), maxCount: max! } : null,
      conditions: buildRecordColumns([...defs, FOREIGN_SPLIT_GROUP], logs, CONDITION_COLUMNS),
      flow: buildRecordColumns(defs, logs, FLOW_COLUMNS),
      leaders: data.leaders,
    };
  }, [data, allLogs, logsByTeam, season, league, teamId]);
  return { data: wide, error };
}
