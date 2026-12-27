// 個人詳細の「表示するチーム」（すべて／各チーム／合算）。シーズンの途中で移籍した選手だけに出す。
// 選んだチームの試合だけの試合ログを今の集計に渡すので、割合・平均は、チームごとの値を平均せず元の本数・時間を足してから計算される。
// 保存キーの対象外。
import type { GameSummary, PlayerGameLog } from "../../shared/types";
import { teamShortName } from "../../shared/teamNames";
import { buildGameTeamsByScheduleKey, resolveOwnTeam, type GameTeamInfo } from "./situational";

export type PlayerTeamSelection =
  | { kind: "all" }
  | { kind: "combined"; season: string }
  /** season は、選んだときのページのシーズン */
  | { kind: "team"; teamId: string; label: string; season: string };

export const ALL_TEAMS: PlayerTeamSelection = { kind: "all" };
export const COMBINED_LABEL = "合算";

export interface PlayerTeamOption {
  teamId: string;
  /** 略称（そのシーズンの名称） */
  label: string;
}

/** 試合ごとの所属チーム（出場しなかった試合の行を含む） */
export function ownTeamsOf(logs: readonly PlayerGameLog[], summaries: GameSummary[]): Map<string, GameTeamInfo> {
  const gameTeams = buildGameTeamsByScheduleKey(summaries);
  const map = new Map<string, GameTeamInfo>();
  for (const log of logs) {
    const own = resolveOwnTeam(log, gameTeams);
    if (own) map.set(log.scheduleKey, own);
  }
  return map;
}

/** 出場した試合の所属チームの一覧（最初に出場した試合の日付順） */
export function teamOptionsOf(logs: readonly PlayerGameLog[], ownBy: ReadonlyMap<string, GameTeamInfo>): PlayerTeamOption[] {
  const byId = new Map<string, string>();
  for (const g of logs.filter((x) => x.min > 0).sort((a, b) => a.date.localeCompare(b.date))) {
    const own = ownBy.get(g.scheduleKey);
    if (own && !byId.has(own.teamId)) byId.set(own.teamId, teamShortName(own.teamId, own.teamName));
  }
  return [...byId].map(([teamId, label]) => ({ teamId, label }));
}

/** 選んだチームの試合だけにする（チームを選んでいなければ渡されたまま） */
export function logsOfTeam(logs: PlayerGameLog[], ownBy: ReadonlyMap<string, GameTeamInfo> | undefined, teamId: string | null): PlayerGameLog[] {
  return teamId === null ? logs : logs.filter((g) => ownBy?.get(g.scheduleKey)?.teamId === teamId);
}

/**
 * 今のページで効かせる選択。シーズンを変えて、選んでいたチームがそのシーズンの所属に無ければ「すべて」に戻す。
 * seasonTeams が null（読み込み中）のあいだは、同じシーズンで選んだものだけを使う
 */
export function resolveTeamSelection(sel: PlayerTeamSelection, season: string, seasonTeams: readonly PlayerTeamOption[] | null): PlayerTeamSelection {
  if (sel.kind === "all") return ALL_TEAMS;
  if (seasonTeams === null) return sel.season === season ? sel : ALL_TEAMS;
  if (seasonTeams.length < 2) return ALL_TEAMS;
  if (sel.kind === "combined" || sel.season === season) return sel;
  return seasonTeams.some((t) => t.teamId === sel.teamId) ? sel : ALL_TEAMS;
}

/** 見出し・ファイル名に付ける名前（「すべて」は付けない） */
export function teamSelectionLabel(sel: PlayerTeamSelection): string | null {
  return sel.kind === "all" ? null : sel.kind === "combined" ? COMBINED_LABEL : sel.label;
}

export const withTeamLabel = (name: string, label: string | null | undefined): string => (label ? `${name}（${label}）` : name);
