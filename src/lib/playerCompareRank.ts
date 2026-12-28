// 比較ページ（個人）の順位。ランキング > 個人 > シーズン成績（条件なし・レギュラーシーズン・平均）と同じ決め方
// （選手 md と同じ buildRankLines。掲載基準・追加の基準・同じ値の扱いも同じ）。20位以内だけ出し、出場率が基準に届かない選手は「◯位相当」。
// 画面の部品（読み込みのフック）と純粋な関数を同じファイルに置く。保存キーの対象外。
import { useEffect, useState } from "react";
import { fetchGameSummaries, fetchPlayerGameLogs, fetchPlayers, fetchTeamGameLogs, fetchTeams } from "./data";
import { zeroDenominator } from "./aiPlayerCommon";
import { EXTRA_ELIGIBILITY_RULES, MIN_GAMES_PLAYED_RATIO_FOR_RANKING, meetsExtraRule } from "./playerRankingEligibility";
import { rankDirectionOf } from "./rankDirection";
import { DEFAULT_STAT_CONDITIONS } from "./statConditions";
import { ON_COURT_SHARE_STAT_KEYS, extraRuleKey, usePlayerSeasonRanking } from "./playerSeasonRanking";
import type { SituationalRange } from "./situational";
import { buildRankLines, rankLogPlayers, sortAndRank, type AiPlayerRankData, type RankLine } from "./aiPlayerRank";
import { COMPARE_PLAYER_RANK_LIMIT, rankText } from "./compareRank";
import { leagueCacheKey, type League } from "./league";
import type { PlayerGameLog, PlayerSummary, TeamGameLog } from "../../shared/types";
import { fetchPlayerCareers } from "./data";
import { buildRegisteredRankLines, loadRegisteredPool, type PlayerCompareTabKey } from "./playerCompareExtra";

async function mapLimited<T>(items: T[], fn: (item: T) => Promise<void>, limit: number): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) await fn(items[next++]!);
    }),
  );
}

const baseCache = new Map<string, Promise<AiPlayerRankData>>();

/** 1シーズン分の順位の材料。Misc・Scoring・Advanced は試合ログから出す項目があるので、掲載基準を満たす選手の試合ログも読む（Traditional は読まない） */
function loadRankData(season: string, league: League, withLogs: boolean): Promise<AiPlayerRankData> {
  const key = `${leagueCacheKey(season, league)}:${withLogs ? "logs" : "plain"}`;
  let p = baseCache.get(key);
  if (!p) {
    p = (async () => {
      const [players, teams, summaries] = await Promise.all([
        fetchPlayers(season, league),
        fetchTeams(season, league),
        withLogs ? fetchGameSummaries(season, league) : Promise.resolve([]),
      ]);
      const logs = new Map<string, PlayerGameLog[]>();
      const teamLogs = new Map<string, TeamGameLog[]>();
      if (withLogs) {
        await mapLimited(rankLogPlayers(players, teams), async (q) => void logs.set(q.playerId, await fetchPlayerGameLogs(season, q.playerId, league)), 16);
        await mapLimited(teams, async (t) => void teamLogs.set(t.teamId, await fetchTeamGameLogs(season, t.teamId, league)), 8);
      }
      return { season, players, teams, summaries, logs, teamLogs } satisfies AiPlayerRankData;
    })();
    p.catch(() => baseCache.delete(key));
    baseCache.set(key, p);
  }
  return p;
}

export type PlayerRankLabels = ReadonlyMap<string, string>;

/** 項目のキー → 「3位」「5位相当」。20位より下・良し悪しなしの項目・基準に届かない項目は入れない */
export function playerRankLabels(lines: readonly RankLine[], neutral: (key: string) => boolean): PlayerRankLabels {
  const out = new Map<string, string>();
  for (const l of lines) {
    if (l.rank === null || l.rank > COMPARE_PLAYER_RANK_LIMIT || neutral(l.key)) continue;
    out.set(l.key, rankText(l.rank, !!l.equivalent));
  }
  return out;
}

/**
 * 1人分の順位の表示（項目のキー → 文字）。enabled が false の間・読み込み中・読み込みに失敗したときは null（順位を出さない）
 */
export function usePlayerCompareRanks(opts: {
  season: string;
  league: League;
  tab: PlayerCompareTabKey;
  playerId: string;
  enabled: boolean;
  neutral: (key: string) => boolean;
}): PlayerRankLabels | null {
  const { season, league, tab, playerId, enabled, neutral } = opts;
  const [state, setState] = useState<{ key: string; labels: PlayerRankLabels } | null>(null);
  // Traditional・Shooting は試合ログを読まない（Profile・Career は登録選手の一覧で決まる）
  const withLogs = tab === "advanced" || tab === "misc" || tab === "scoring";
  const key = `${league}:${season}:${tab}:${playerId}`;
  useEffect(() => {
    if (!enabled || !playerId) return;
    let cancelled = false;
    (async () => {
      if (tab === "profile" || tab === "career") {
        // 登録していた選手全員（試合に出ていない選手を含む）の中での順位（ランキングの Profile・Career と同じ）
        const pool = await loadRegisteredPool(season, league);
        const target = pool.find((p) => p.playerId === playerId);
        if (!target) return;
        const careers = tab === "career" ? await fetchPlayerCareers(league) : null;
        const careerBySeason = careers?.seasons[season];
        const lines = buildRegisteredRankLines(tab, season, pool, (p) => careerBySeason?.[p.playerId], target);
        if (!cancelled) setState({ key, labels: playerRankLabels(lines, neutral) });
        return;
      }
      const base = await loadRankData(season, league, withLogs);
      const target = base.players.find((p: PlayerSummary) => p.playerId === playerId);
      if (!target) return;
      // 出場率が届かない選手は掲載基準の試合ログに入っていないので、本人の分を足す
      let data = base;
      if (withLogs && !base.logs.has(playerId)) {
        const logs = new Map(base.logs);
        logs.set(playerId, await fetchPlayerGameLogs(season, playerId, league));
        data = { ...base, logs };
      }
      const lines = buildRankLines(data, target, { only: [tab], equivalent: true });
      if (!cancelled) setState({ key, labels: playerRankLabels(lines, neutral) });
    })().catch(() => {
      if (!cancelled) setState(null);
    });
    return () => {
      cancelled = true;
    };
    // neutral は定義への参照で変わらない
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key, withLogs, league, season, tab, playerId]);
  return enabled && state?.key === key ? state.labels : null;
}

// ---- バイウィークの区間だけを選んだ枠の順位（DESIGN.md 558章） ----
// ランキング（個人・シーズン成績）の対象期間にその区間を選んだときと同じ集計（usePlayerSeasonRanking）を使う。
// 掲載基準は区間の試合の出場率（533章）と、項目ごとの追加の基準。基準に届かない選手は、今の比較と同じく「◯位相当」

/** PER はシーズン全体の値しか無いので、区間の順位は出さない */
const SECTION_UNRANKED_KEYS: ReadonlySet<string> = new Set(["per"]);
/** G・GS・MIN・PTS の順位は Traditional の表だけ（buildRankLines と同じ） */
const TRADITIONAL_ONLY_KEYS: ReadonlySet<string> = new Set(["g", "gs", "min", "pts"]);

export function useCompareSectionRanking(opts: { season: string; league: League; tab: "traditional" | "advanced" | "misc" | "scoring" | null; range: SituationalRange; enabled: boolean }) {
  const { season, league, tab, range, enabled } = opts;
  const category = tab ?? "traditional";
  const result = usePlayerSeasonRanking(
    season,
    {
      category,
      statKey: "",
      gamesRatio: MIN_GAMES_PLAYED_RATIO_FOR_RANKING,
      achievable: false,
      scopedRatio: true,
      extraThreshold: 0,
      group: "all",
      rookieIds: null,
      positions: [],
      filter: { range },
      gameType: "regular",
      displayMode: "perGame",
      period: "all",
      statConditions: DEFAULT_STAT_CONDITIONS,
    },
    { enabled, league, skipConditionItems: true },
  );
  return {
    ready: enabled && !result.waiting && !!result.players && !!result.teams,
    category,
    players: result.players,
    teams: result.teams,
    rows: result.rows,
    items: result.currentItems,
    ctxByPlayer: result.ctxByPlayer,
  };
}

/** 1人分の区間の順位（項目のキー → 文字）。20位以内だけ */
export function sectionRankLabels(source: ReturnType<typeof useCompareSectionRanking>, playerId: string, neutral: (key: string) => boolean): PlayerRankLabels {
  const out = new Map<string, string>();
  const { players, teams, rows, items, ctxByPlayer, category } = source;
  const target = players?.find((p) => p.playerId === playerId);
  if (!target || !teams || !ctxByPlayer || !ctxByPlayer.get(playerId)?.raw.gamesPlayed) return out;
  for (const item of items) {
    if (SECTION_UNRANKED_KEYS.has(item.key) || neutral(item.key)) continue;
    if (category !== "traditional" && TRADITIONAL_ONLY_KEYS.has(item.key)) continue;
    const ctxOf = (p: PlayerSummary) => ctxByPlayer.get(p.playerId) ?? null;
    const num = (p: PlayerSummary) => item.value(p, ctxOf(p));
    const text = (p: PlayerSummary) => {
      const c = ctxOf(p);
      return c && zeroDenominator(item.key, item.label, c.raw) ? "-" : item.format(p, c);
    };
    const keep = (p: PlayerSummary) => {
      const c = ctxOf(p);
      if (!c || c.raw.gamesPlayed < 1 || text(p) === "-") return false;
      if (item.key === "ftr") return c.raw.fga > 0;
      if (ON_COURT_SHARE_STAT_KEYS.has(item.key)) return c.raw.ocGames > 0;
      if (item.key === "dd2" || item.key === "td3" || item.key === "pts10") return num(p) > 0;
      return true;
    };
    const rule = extraRuleKey(item.key);
    // 項目ごとの追加の基準も、区間の試合だけの1試合平均で判定する（ランキングと同じ）
    const meetsExtra = (list: PlayerSummary[]) =>
      list.filter((p) => {
        const raw = ctxOf(p)?.raw;
        return !!raw && meetsExtraRule({ gamesPlayed: raw.gamesPlayed, totals: raw }, rule, EXTRA_ELIGIBILITY_RULES[rule]?.defaultValue ?? 0);
      });
    const pool = meetsExtra(rows).filter(keep);
    const listed = pool.some((p) => p.playerId === playerId);
    // 出場率だけが足りない選手は、基準を満たした人たちの中に入れたときの順位（追加の基準を満たさないときは付けない）
    const equivalent = !listed && !rows.some((p) => p.playerId === playerId) && meetsExtra([target]).length === 1 && keep(target);
    if (!listed && !equivalent) continue;
    const { sorted, ranks } = sortAndRank(equivalent ? [...pool, target] : pool, num, text, rankDirectionOf(item.key) !== "lower");
    const rank = ranks[sorted.findIndex((x) => x.p.playerId === playerId)]!;
    if (rank <= COMPARE_PLAYER_RANK_LIMIT) out.set(item.key, rankText(rank, equivalent));
  }
  return out;
}
