// シーズンの最終戦が終わった夜に、今の名簿をリーグごとに固定する判定（scripts/freeze-final-roster.ts から使う。DESIGN.md 547-2章）。
// 集計からは読まない（保存キーの対象外）
import type { Category, CurrentRosterFile } from "../../shared/types.ts";
import type { FinalRosterEntry, FinalRostersFile } from "../../shared/finalRosters.ts";

/** 判定に使う試合（エキシビションと中止の空の枠を除いた、取り込み済みの試合） */
export interface FreezeGame {
  scheduleKey: string;
  date: string;
  gameType: "regular" | "playoff";
  ended: boolean;
}

export type FreezeDecision =
  | { action: "write"; entry: FinalRosterEntry; reason: string }
  | { action: "skip"; reason: string };

/**
 * そのリーグのシーズンが終わったか: ポストシーズンの試合がある・開催予定の試合（取り込み済み・結果だけの試合を除く）が残っていない・
 * 取り込んだ試合がすべて終了している、の3つがそろったとき
 */
export function isSeasonFinished(games: readonly FreezeGame[], upcomingKeys: readonly string[], resultOnlyKeys: readonly string[]): { finished: boolean; lastGameDate?: string; reason: string } {
  if (!games.length) return { finished: false, reason: "試合がありません" };
  const lastGameDate = games.reduce((m, g) => (g.date > m ? g.date : m), "");
  if (!games.some((g) => g.gameType === "playoff")) return { finished: false, lastGameDate, reason: "ポストシーズンの試合がまだありません" };
  const stored = new Set(games.map((g) => g.scheduleKey));
  const resultOnly = new Set(resultOnlyKeys);
  const pending = upcomingKeys.filter((k) => !stored.has(k) && !resultOnly.has(k));
  if (pending.length) return { finished: false, lastGameDate, reason: `開催予定の試合が${pending.length}試合残っています` };
  const notEnded = games.filter((g) => !g.ended).length;
  if (notEnded) return { finished: false, lastGameDate, reason: `終了していない試合が${notEnded}試合あります` };
  return { finished: true, lastGameDate, reason: "最終戦まで終わっています" };
}

/**
 * 固定するかを決める。写すのは、シーズンが終わっていて、まだ固定していないか、固定したときより新しい試合が載ったときだけ（それ以外は上書きしない）。
 * 安全策: 名簿のシーズンが違う・そのリーグの行が1つも無いときは写さない
 */
export function decideFinalRoster(input: {
  season: string;
  league: Category;
  roster: CurrentRosterFile | null;
  existing: FinalRosterEntry | undefined;
  games: readonly FreezeGame[];
  upcomingKeys: readonly string[];
  resultOnlyKeys: readonly string[];
  today: string;
}): FreezeDecision {
  const { season, league, roster, existing } = input;
  const state = isSeasonFinished(input.games, input.upcomingKeys, input.resultOnlyKeys);
  if (!state.finished || !state.lastGameDate) return { action: "skip", reason: state.reason };
  if (existing && existing.lastGameDate >= state.lastGameDate) return { action: "skip", reason: `固定済み（${existing.frozenAt}・最後の試合 ${existing.lastGameDate}）` };
  if (!roster || !Array.isArray(roster.players)) return { action: "skip", reason: "今の名簿を読めません" };
  if (roster.season !== season) return { action: "skip", reason: `今の名簿のシーズン（${roster.season}）が違います` };
  const players = roster.players
    .filter((p) => (p.league ?? "premier") === league)
    .map((p) => ({ playerId: p.playerId, teamId: p.teamId }))
    .sort((a, b) => a.teamId.localeCompare(b.teamId) || a.playerId.localeCompare(b.playerId));
  if (!players.length) return { action: "skip", reason: "今の名簿にこのリーグの選手がいません" };
  return {
    action: "write",
    entry: { frozenAt: input.today, lastGameDate: state.lastGameDate, players },
    reason: existing ? `最後の試合が ${existing.lastGameDate} → ${state.lastGameDate} に変わったので写し直します` : "最終戦まで終わったので固定します",
  };
}

/** 決定をファイルに当てる（新しいオブジェクトを返す） */
export function applyFinalRoster(file: FinalRostersFile | null, season: string, league: Category, entry: FinalRosterEntry): FinalRostersFile {
  const seasons = { ...(file?.seasons ?? {}) };
  seasons[season] = { ...(seasons[season] ?? {}), [league]: entry };
  return { seasons: Object.fromEntries(Object.entries(seasons).sort(([a], [b]) => a.localeCompare(b))) };
}
