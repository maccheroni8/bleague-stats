// チーム画像（10種類）の材料を読み込む。順位はランキング（チーム・シーズン成績）・チーム詳細と同じ集計（レギュラーシーズン・平均・条件なし）
import { useEffect, useMemo, useState } from "react";
import { filterByGameType } from "../../../shared/gameType";
import { fetchGameSummaries, fetchSchedule, fetchStandingsHistory, fetchTeamColors, fetchTeams } from "../../lib/data";
import { seasonBaseDate } from "../../lib/dataBaseDate";
import { loadLogoDataUrl } from "../../lib/gameImages/render";
import { leagueName, type League } from "../../lib/league";
import { resultOnlyLogsForTeam } from "../../lib/resultOnlyGames";
import { DEFAULT_STAT_CONDITIONS } from "../../lib/statConditions";
import { teamCardAccent } from "../../lib/teamCard/accent";
import { buildTeamCardModel, teamCardSeasonDone, type TeamCardModel } from "../../lib/teamCard/model";
import { teamColorOf } from "../../lib/teamSeasonColors";
import { useTeamSeasonRanking } from "../../lib/teamSeasonRanking";
import { useJsonData } from "../../lib/useJsonData";
import type { Logos } from "./parts";
import { useWideData, type WideData } from "./useWideData";

export interface TeamCardData {
  model: TeamCardModel;
  wide: WideData;
  logos: Logos;
}
/** empty＝まだ試合が無い */
export type TeamCardState = { status: "loading" } | { status: "empty" } | { status: "error" } | { status: "ready"; data: TeamCardData };

const FILTER = { range: { kind: "all" } } as const;

export function useTeamCard(season: string, league: League, teamId: string): TeamCardState {
  const ranking = useTeamSeasonRanking(
    season,
    { category: "traditional", statKey: "", displayMode: "perGame", gameType: "regular", perspective: "own", filter: FILTER, turnoverDirection: "forced", period: "all", statConditions: DEFAULT_STAT_CONDITIONS, classFilter: "all" },
    { skipConditionItems: true, league },
  );
  const base = useJsonData(async () => {
    const [teams, schedule, summaries, standings, colors, baseDate] = await Promise.all([
      fetchTeams(season, league),
      fetchSchedule(season, league),
      fetchGameSummaries(season, league),
      fetchStandingsHistory(season, league),
      fetchTeamColors(),
      seasonBaseDate(season, "regular", league),
    ]);
    return { teams, schedule, summaries, standings, colors, baseDate };
  }, [season, league]);
  const { data: wide, error: wideError } = useWideData(season, league, teamId, ranking.gameLogsByTeam);

  const rows = ranking.boxRows;
  const logs = ranking.gameLogsByTeam?.get(teamId);
  const model = useMemo(() => {
    if (!base.data || !logs || ranking.gameLogsLoading || rows.length === 0) return null;
    const { teams, schedule, summaries, standings, colors, baseDate } = base.data;
    const color = teamColorOf(colors, teamId, season);
    return buildTeamCardModel({
      teamId,
      season,
      leagueLabel: leagueName(league, season),
      color: color?.primary,
      accent: teamCardAccent(color),
      rows,
      logs: filterByGameType(logs, "regular"),
      resultOnlyLogs: filterByGameType(resultOnlyLogsForTeam(schedule.resultOnlyGames, teamId, logs), "regular"),
      baseDate: baseDate ?? undefined,
      seasonDone: teamCardSeasonDone({ schedule, summaries, teams }),
      standingsHistory: standings,
    });
  }, [base.data, logs, rows, ranking.gameLogsLoading, teamId, season, league]);

  const teamIds = base.data?.teams.map((t) => t.teamId).join(",") ?? "";
  const [logos, setLogos] = useState<Logos | null>(null);
  useEffect(() => {
    if (!teamIds) return;
    let alive = true;
    const ids = teamIds.split(",");
    void Promise.all(ids.map((id) => loadLogoDataUrl(id, season))).then((list) => {
      if (alive) setLogos(Object.fromEntries(ids.map((id, i) => [id, list[i]])));
    });
    return () => {
      alive = false;
    };
  }, [teamIds, season]);

  if (base.data?.teams.find((t) => t.teamId === teamId)?.gamesPlayed === 0) return { status: "empty" };
  // 材料は読めたのに、このチームの試合の記録だけが無いときも、読み込み中のままにしない
  const missing = !base.loading && !!base.data && !ranking.gameLogsLoading && !!ranking.gameLogsByTeam && !logs;
  if (base.error || wideError || ranking.teamsError || missing) return { status: "error" };
  return model && wide && logos ? { status: "ready", data: { model, wide, logos } } : { status: "loading" };
}
