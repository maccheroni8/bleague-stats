// チーム紹介の保存画像のチーム内リーダー。項目・並び・掲載基準はチーム詳細の「チーム内リーダー」（TeamDetailPage）の最初の表示と同じで、人数だけ上位3人にする
import type { PlayerSummary, TeamSummary } from "../../../shared/types";
import { EXTRA_ELIGIBILITY_RULES, MIN_GAMES_PLAYED_RATIO_FOR_RANKING, filterEligiblePlayers } from "../playerRankingEligibility";
import { teamCardNames } from "./shortName";
import { PLAYER_STAT_DEFS, leaderStatLabel } from "../statDefs";

/** TeamDetailPage の TEAM_INTERNAL_LEADER_STAT_KEYS と同じ並び */
const LEADER_KEYS = ["pts", "reb", "ast", "blk", "stl", "fgPct", "tpPct", "twoPct", "ftPct", "min", "efgPct", "per"];
const LEADER_COUNT = 3;

export interface LeaderPlayer {
  playerId: string;
  name: string;
  surname: string;
  /** surname が入らないときの表記（「ジュニア」などが付く名前だけ） */
  shortest?: string;
  text: string;
}
export interface LeaderGroup {
  key: string;
  label: string;
  players: LeaderPlayer[];
}
export interface LeadersData {
  groups: LeaderGroup[];
  /** 掲載基準の説明 */
  note: string;
}

export function buildLeaderGroups(players: readonly PlayerSummary[], teams: readonly TeamSummary[], teamId: string): LeaderGroup[] {
  const pool = players.filter((p) => p.teamId === teamId);
  const names = teamCardNames(pool.map((p) => ({ id: p.playerId, name: p.name })));
  return LEADER_KEYS.flatMap((key) => {
    const def = PLAYER_STAT_DEFS.find((d) => d.key === key);
    if (!def) return [];
    const top = filterEligiblePlayers(pool, [...teams], MIN_GAMES_PLAYED_RATIO_FOR_RANKING, key, EXTRA_ELIGIBILITY_RULES[key]?.defaultValue ?? 0)
      .sort((a, b) => def.value(b) - def.value(a))
      .slice(0, LEADER_COUNT);
    return [{ key, label: leaderStatLabel(def), players: top.map((p) => ({ playerId: p.playerId, name: p.name, surname: names.get(p.playerId)?.short ?? p.name, shortest: names.get(p.playerId)?.shortest, text: def.format(p) })) }];
  });
}

function leaderNote(): string {
  const rules = ["fgPct", "twoPct", "tpPct", "ftPct"].map((key) => {
    const r = EXTRA_ELIGIBILITY_RULES[key]!;
    return `${r.label} ${r.defaultValue.toFixed(1)}`;
  });
  return `対象は出場率${Math.round(MIN_GAMES_PLAYED_RATIO_FOR_RANKING * 100)}%以上の選手　FG%・2P%・3P%・FT%は1試合平均で ${rules.join("・")} 本以上も条件`;
}

export function loadLeaders(players: readonly PlayerSummary[], teams: readonly TeamSummary[], teamId: string): LeadersData {
  return { groups: buildLeaderGroups(players, teams, teamId), note: leaderNote() };
}
