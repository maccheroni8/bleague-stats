import { teamNameSortValue } from "../lib/teamLabel";
import { useState } from "react";
import { postseasonLabel } from "../lib/postseasonLabels";
import { SeasonLink as Link } from "../components/SeasonLink";
import { fetchGameSummaries, fetchPlayers, fetchStandingsHistory, fetchTeamColors, fetchTeams } from "../lib/data";
import { teamColorsForSeason } from "../lib/teamSeasonColors";
import { useJsonData } from "../lib/useJsonData";
import { leagueName, useLeague } from "../lib/league";
import { pageAvailability } from "../lib/leagueAvailability";
import { leaderStatLabel, PLAYER_STAT_DEFS, TEAM_STAT_DEFS, type StatDef } from "../lib/statDefs";
import { EXTRA_ELIGIBILITY_RULES, MIN_GAMES_PLAYED_RATIO_FOR_RANKING, filterEligiblePlayers } from "../lib/playerRankingEligibility";
import { TeamLogo } from "../components/TeamLogo";
import { ConditionLine } from "../components/ConditionTitle";
import { composeLabels, displayModeLabels, eligibilityLabels, gameTypeLabels } from "../lib/conditionLabels";
import { PlayerPhoto } from "../components/PlayerPhoto";
import { SortableTable, type Column } from "../components/SortableTable";
import { formatDateHeading, formatSigned, formatWinPct } from "../lib/format";
import { teamShortName } from "../../shared/teamNames";
import { ResponsiveTeamName } from "../components/ResponsiveTeamName";
import { ResponsivePlayerName } from "../components/ResponsivePlayerName";
import { DIVISION_LABELS, groupByDivision } from "../lib/divisionGroups";
import type { GameSummary, PlayerSummary, StandingsTeamSnapshot, TeamSummary } from "../../shared/types";

type LeaderMode = "player" | "team";

// B.PREMIERは26チーム÷2で同日最大13試合になりうる。直近日の試合が13に満たない場合は
// 同じ横1列の枠内でより古い日程の試合を足して埋める（date desc, scheduleKey descの上位を
// そのまま並べれば、直近日の試合がまとまり、足りない分だけ自然に1つ前の日程が続く）
const RECENT_GAMES_COUNT = 13;
const LEADER_TOP_N = 5;
// 1行3項目×4行（得点/REB/AST、BLK/STL/FG%、3P%/2P%/FT%、MIN/eFG%/PER）
const LEADER_STAT_KEYS = ["pts", "reb", "ast", "blk", "stl", "fgPct", "tpPct", "twoPct", "ftPct", "min", "efgPct", "per"];
// 1行3項目×5行（得点/REB/AST、BLK/STL/FG%、3P%/2P%/FT%、eFG%/失点/ベンチポイント、ORtg/DRtg/NetRtg）
const TEAM_LEADER_STAT_KEYS = [
  "pts",
  "reb",
  "ast",
  "blk",
  "stl",
  "fgPct",
  "tpPct",
  "twoPct",
  "ftPct",
  "efgPct",
  "oppPts",
  "benchPoints",
  "offRtg",
  "defRtg",
  "netRtg",
];

function recentFinishedGames(summaries: GameSummary[]): GameSummary[] {
  return [...summaries]
    .filter((g) => g.gameEndedFlg)
    .sort((a, b) => (a.date === b.date ? b.scheduleKey.localeCompare(a.scheduleKey) : b.date.localeCompare(a.date)))
    .slice(0, RECENT_GAMES_COUNT);
}

/** DRtg・失点のようにhigherIsBetter=falseの項目は昇順（数値が小さい方が上位）でソートする */
function compareByStat<T>(def: StatDef<T>, a: T, b: T): number {
  return def.higherIsBetter === false ? def.value(a) - def.value(b) : def.value(b) - def.value(a);
}

/**
 * ランキングページ選手版と同じ掲載基準（出場率85%以上＋3P%等の試投数基準、
 * src/lib/playerRankingEligibility.ts）を適用してから上位N人を返す（2026-09、全項目に適用）。
 * 閾値はスライダーを持たないため、EXTRA_ELIGIBILITY_RULESのdefaultValueをそのまま使う
 */
function topPlayersForStat(
  players: PlayerSummary[],
  teams: TeamSummary[],
  def: StatDef<PlayerSummary>,
  count: number,
): PlayerSummary[] {
  const extraThreshold = EXTRA_ELIGIBILITY_RULES[def.key]?.defaultValue ?? 0;
  const pool = filterEligiblePlayers(players, teams, MIN_GAMES_PLAYED_RATIO_FOR_RANKING, def.key, extraThreshold);
  return [...pool].sort((a, b) => compareByStat(def, a, b)).slice(0, count);
}

function topTeamsForStat(teams: TeamSummary[], def: StatDef<TeamSummary>, count: number): TeamSummary[] {
  return [...teams].sort((a, b) => compareByStat(def, a, b)).slice(0, count);
}

const standingsColumns: Column<StandingsTeamSnapshot>[] = [
  {
    key: "divisionRank",
    label: "順位",
    sortValue: (t) => t.divisionRank ?? 0,
    format: (t) => String(t.divisionRank ?? "-"),
  },
  {
    key: "logo",
    label: "",
    sortValue: () => 0,
    render: (t) => <TeamLogo teamId={t.teamId} size={24} />,
  },
  {
    key: "teamName",
    label: "チーム",
    sortValue: (t) => teamNameSortValue(t.teamId, t.teamName),
    align: "left",
    format: (t) => teamShortName(t.teamId, t.teamName),
  },
  { key: "games", label: "試合数", sortValue: (t) => t.wins + t.losses },
  { key: "wins", label: "勝", sortValue: (t) => t.wins },
  { key: "losses", label: "負", sortValue: (t) => t.losses },
  { key: "winPct", label: "勝率", sortValue: (t) => t.winPct, format: (t) => formatWinPct(t.winPct) },
  {
    key: "pointDiff",
    label: "得失点",
    sortValue: (t) => t.pointDiff,
    format: (t) => formatSigned(t.pointDiff, 0),
  },
];

export function HomePage({ season }: { season: string }) {
  const [leaderMode, setLeaderMode] = useState<LeaderMode>("player");
  const league = useLeague();
  // 「◯◯を見る」のリンクは、そのリーグで見られるページだけに出す（B.ONE の順位表・ランキングは準備中・段階3。DESIGN.md 297章）
  const canOpen = (page: "rankings" | "standings") => pageAvailability(page, league).ready;
  const {
    data: games,
    loading: gamesLoading,
    error: gamesError,
  } = useJsonData(() => fetchGameSummaries(season, league), [season, league]);
  const {
    data: players,
    loading: playersLoading,
    error: playersError,
  } = useJsonData(() => fetchPlayers(season, league), [season, league]);
  const {
    data: teams,
    loading: teamsLoading,
    error: teamsError,
  } = useJsonData(() => fetchTeams(season, league), [season, league]);
  const {
    data: history,
    loading: standingsLoading,
    error: standingsError,
  } = useJsonData(() => fetchStandingsHistory(season, league), [season, league]);
  const { data: currentTeamColors } = useJsonData(() => fetchTeamColors(), []);
  // そのシーズンのチームカラー（シーズンで変わる色を重ねる。teamSeasonColors.ts）
  const teamColors = teamColorsForSeason(currentTeamColors, season);

  const recentGames = games ? recentFinishedGames(games) : [];
  const latestSnapshot = history && history.length > 0 ? history[history.length - 1]! : null;
  const divisionGroups = latestSnapshot ? groupByDivision(latestSnapshot.teams, league) : [];

  // 各セクションに出す「選択中の条件」（Batch 5、DESIGN.md 99章）。ホームには絞り込みトグルが無く、
  // 個人/チームの切り替えだけが表示内容を変える。掲載基準等の固定条件も明示する
  const recentGamesConditions = composeLabels(`直近${RECENT_GAMES_COUNT}試合`, "終了した試合", `レギュラー+${postseasonLabel(season)}`);
  const leaderConditions =
    leaderMode === "player"
      ? composeLabels(
          `${season}シーズン`,
          "個人",
          gameTypeLabels("regular", null),
          displayModeLabels("perGame"),
          eligibilityLabels({ gamesRatio: MIN_GAMES_PLAYED_RATIO_FOR_RANKING }),
          "項目により試投数等の追加基準あり",
          `上位${LEADER_TOP_N}名`,
        )
      : composeLabels(
          `${season}シーズン`,
          "チーム",
          gameTypeLabels("regular", null),
          displayModeLabels("perGame"),
          `上位${LEADER_TOP_N}チーム`,
        );
  const standingsConditions = composeLabels(
    `${season}シーズン`,
    latestSnapshot ? `${latestSnapshot.date}時点` : null,
    gameTypeLabels("regular", null),
    "地区内順位",
  );

  return (
    <div data-design="v2">
      <h1>B.LEAGUE Stats</h1>
      <p className="page-subtitle">{leagueName(league, season)} {season}シーズン</p>

      <section className="home-section">
        <div className="home-section-head">
          <h2>直近の試合結果</h2>
          <Link to="/schedule" className="home-section-more">
            日程を見る
          </Link>
        </div>
        <ConditionLine conditions={recentGamesConditions} />
        {gamesLoading ? (
          <p className="loading">読み込み中...</p>
        ) : gamesError ? (
          <p className="error-message">{gamesError}</p>
        ) : recentGames.length === 0 ? (
          <p className="empty-message">試合結果がありません</p>
        ) : (
          <div className="recent-games-grid">
            {recentGames.map((g) => (
              <Link key={g.scheduleKey} to={`/games/${g.scheduleKey}`} className="recent-game-card">
                <div className="recent-game-date">
                  {formatDateHeading(g.date)}
                  {g.gameType === "playoff" && <span className="playoff-badge">PO</span>}
                </div>
                <RecentGameTeamRow
                  teamId={g.homeTeamId}
                  teamName={g.homeTeamName}
                  score={g.homeScore}
                  color={teamColors?.[g.homeTeamId]?.primary}
                />
                <RecentGameTeamRow
                  teamId={g.awayTeamId}
                  teamName={g.awayTeamName}
                  score={g.awayScore}
                  color={teamColors?.[g.awayTeamId]?.primary}
                />
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="home-section">
        <div className="home-section-head">
          <h2>シーズンスタッツリーダー</h2>
          {canOpen("rankings") && (
            <Link to="/rankings" className="home-section-more">
              ランキングを見る
            </Link>
          )}
        </div>
        <ConditionLine conditions={leaderConditions} />
        <div className="mode-toggle">
          <button className={leaderMode === "player" ? "active" : ""} onClick={() => setLeaderMode("player")}>
            個人
          </button>
          <button className={leaderMode === "team" ? "active" : ""} onClick={() => setLeaderMode("team")}>
            チーム
          </button>
        </div>
        {leaderMode === "player" ? (
          playersLoading ? (
            <p className="loading">読み込み中...</p>
          ) : playersError ? (
            <p className="error-message">{playersError}</p>
          ) : !players || players.length === 0 ? (
            <p className="empty-message">選手データがありません</p>
          ) : (
            <div className="leaders-grid">
              {LEADER_STAT_KEYS.map((key) => {
                const def = PLAYER_STAT_DEFS.find((d) => d.key === key);
                if (!def) return null;
                const top = topPlayersForStat(players, teams ?? [], def, LEADER_TOP_N);
                const leader = top[0];
                if (!leader) return null;
                return (
                  <div key={key} className="leader-card">
                    <div className="leader-stat-label">{leaderStatLabel(def)}</div>
                    <Link to={`/players/${leader.playerId}`} className="leader-top1">
                      {/* 表示中のシーズンの写真（374章の台帳。無ければ今の写真。DESIGN.md 500章） */}
                      <PlayerPhoto playerId={leader.playerId} season={season} teamId={leader.teamId} size={56} className="leader-photo" />
                      <div className="leader-info">
                        <div className="leader-value">{def.format(leader)}</div>
                        <div className="leader-name"><ResponsivePlayerName name={leader.name} among={top.map((x) => x.name)} /></div>
                        <div className="leader-team">
                          <ResponsiveTeamName teamId={leader.teamId} name={leader.teamName} />
                        </div>
                      </div>
                    </Link>
                    {top.length > 1 && (
                      <div className="leader-rest-list">
                        {top.slice(1).map((p, i) => (
                          <div key={p.playerId} className="leader-rest-item">
                            <Link to={`/players/${p.playerId}`} className="leader-rest-item-link">
                              <span className="leader-rest-rank">{i + 2}</span>
                              <span className="leader-rest-name"><ResponsivePlayerName name={p.name} among={top.map((x) => x.name)} /></span>
                            </Link>
                            <span className="leader-rest-value">{def.format(p)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )
        ) : teamsLoading ? (
          <p className="loading">読み込み中...</p>
        ) : teamsError ? (
          <p className="error-message">{teamsError}</p>
        ) : !teams || teams.length === 0 ? (
          <p className="empty-message">チームデータがありません</p>
        ) : (
          <div className="leaders-grid">
            {TEAM_LEADER_STAT_KEYS.map((key) => {
              const def = TEAM_STAT_DEFS.find((d) => d.key === key);
              if (!def) return null;
              const top = topTeamsForStat(teams, def, LEADER_TOP_N);
              const leader = top[0];
              if (!leader) return null;
              return (
                <div key={key} className="leader-card">
                  <div className="leader-stat-label">{leaderStatLabel(def)}</div>
                  <Link to={`/teams/${leader.teamId}`} className="leader-top1">
                    <TeamLogo teamId={leader.teamId} size={56} className="leader-photo" />
                    <div className="leader-info">
                      <div className="leader-value">{def.format(leader)}</div>
                      <div className="leader-name">
                        <ResponsiveTeamName teamId={leader.teamId} name={leader.teamName} />
                      </div>
                    </div>
                  </Link>
                  {top.length > 1 && (
                    <div className="leader-rest-list">
                      {top.slice(1).map((t, i) => (
                        <div key={t.teamId} className="leader-rest-item">
                          <Link to={`/teams/${t.teamId}`} className="leader-rest-item-link">
                            <span className="leader-rest-rank">{i + 2}</span>
                            <span className="leader-rest-name">
                              <ResponsiveTeamName teamId={t.teamId} name={t.teamName} />
                            </span>
                          </Link>
                          <span className="leader-rest-value">{def.format(t)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="home-section">
        <div className="home-section-head">
          <h2>順位表</h2>
          {canOpen("standings") && (
            <Link to="/standings" className="home-section-more">
              順位表を見る
            </Link>
          )}
        </div>
        <ConditionLine conditions={standingsConditions} />
        {standingsLoading ? (
          <p className="loading">読み込み中...</p>
        ) : standingsError ? (
          <p className="error-message">{standingsError}</p>
        ) : !latestSnapshot || divisionGroups.length === 0 ? (
          <p className="empty-message">チームデータがありません</p>
        ) : (
          <div className="home-standings-grid">
            {divisionGroups.map(({ division, teams }) => (
              <div key={division}>
                <h3>{DIVISION_LABELS[division]}</h3>
                <div className="table-scroll home-standings-table">
                  <SortableTable
                    statScope="team"
                    columns={standingsColumns}
                    rows={teams}
                    rowKey={(t) => t.teamId}
                    defaultSortKey="divisionRank"
                    defaultSortDir="asc"
                    linkTo={(t) => `/teams/${t.teamId}`}
                    rowAccentColor={(t) => teamColors?.[t.teamId]?.primary}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function RecentGameTeamRow({
  teamId,
  teamName,
  score,
  color,
}: {
  teamId: string;
  teamName: string;
  score: number;
  color?: string;
}) {
  return (
    <div className="recent-game-team" style={color ? { borderLeftColor: color } : undefined}>
      <TeamLogo teamId={teamId} size={28} />
      <span className="recent-game-team-name">{teamShortName(teamId, teamName)}</span>
      <span className="recent-game-score">{score}</span>
    </div>
  );
}
