// 画面専用。今の名簿（data/current-roster.json）と最終戦の時点で固定した名簿（data/final-rosters.json）を読むだけで、導出データは変えない（保存キーの対象外。DESIGN.md 547章）。
import type { Category, CurrentRosterFile } from "../../shared/types";
import type { FinalRostersFile } from "../../shared/finalRosters";
import type { SituationalRange } from "./situational";
import { canonicalPlayerId } from "./playerIdAlias";
import { enumParam } from "./urlState";

/** 図解「年齢分布」の在籍の切り替え。current＝在籍中のみ（初期値）・all＝退団した選手も含む。URL は ros=all */
export type FigureRosterMode = "current" | "all";
export const FIGURE_ROSTER_PARAM = enumParam<FigureRosterMode>("ros", ["current", "all"], "current");

/** チームごとの今の名簿（teamId → 選手ID）。名簿に1人も居ないチームは入れない（そのチームは外さない） */
export type FigureRosterMembers = ReadonlyMap<string, ReadonlySet<string>>;

export type FigureRosterState =
  | { kind: "active"; members: FigureRosterMembers }
  | { kind: "unavailable"; reason: string };

export const ROSTER_REASON_SEASON = "名簿で判定できるのは、今の名簿と同じシーズンか、最終戦の時点の名簿を残したシーズンだけです。このシーズンは出場した全員を出します。";
export const ROSTER_REASON_MISSING = "今の名簿を読み込めなかったため、出場した全員を出します。";
export const ROSTER_REASON_PAST_RANGE = "選んだ対象期間に最新の試合が含まれないため、その期間に出場した全員を出します。";

/** 判定に使う名簿と、それが最終戦の時点で固定した名簿か */
export interface FigureRosterSource {
  roster: CurrentRosterFile | null;
  /** 最終戦の時点で固定した名簿を使うか */
  frozen: boolean;
}

/**
 * 判定に使う名簿を選ぶ。そのシーズン・リーグの固定した名簿（最終戦の夜に写したもの）があればそれ、無ければ今の名簿
 */
export function figureRosterSource(current: CurrentRosterFile | null | undefined, finals: FinalRostersFile | null | undefined, season: string, league: Category): FigureRosterSource {
  const entry = finals?.seasons?.[season]?.[league];
  if (entry && Array.isArray(entry.players) && entry.players.length) {
    return { roster: { generatedAt: entry.frozenAt, season, players: entry.players.map((p) => ({ playerId: p.playerId, teamId: p.teamId, league })) }, frozen: true };
  }
  return { roster: current ?? null, frozen: false };
}

/**
 * 名簿から、外す判定に使うチームごとの選手を作る。安全策（外さない）:
 * 名簿が無い・名簿のシーズンが図のシーズンと違う・そのリーグの行が1つも無い → 判定しない。
 * 名簿に1人も居ないチーム → そのチームは外さない（members に入れない）
 */
export function figureRosterState(roster: CurrentRosterFile | null | undefined, season: string, league: Category): FigureRosterState {
  if (!roster || !Array.isArray(roster.players)) return { kind: "unavailable", reason: ROSTER_REASON_MISSING };
  if (roster.season !== season) return { kind: "unavailable", reason: ROSTER_REASON_SEASON };
  const members = new Map<string, Set<string>>();
  for (const p of roster.players) {
    // league の無い行は B.PREMIER（B.ONE を足す前の版）
    if ((p.league ?? "premier") !== league) continue;
    const set = members.get(p.teamId) ?? new Set<string>();
    set.add(canonicalPlayerId(p.playerId));
    members.set(p.teamId, set);
  }
  if (!members.size) return { kind: "unavailable", reason: ROSTER_REASON_MISSING };
  return { kind: "active", members };
}

/**
 * 対象期間が最新の試合を含むか。シーズン全体・直近N試合は含む。日付の範囲（前半戦・後半戦・バイウィークの区間・期間指定）は、
 * 終わりの日がそのシーズン・リーグの最新の試合の日以降なら含む。最新の試合の日が分からない（試合が無い）ときは含むとみなす
 */
export function rangeIncludesLatest(range: SituationalRange, latestDate: string | undefined): boolean {
  // 前半戦は、後半戦の試合が1つでもあれば最新の試合を含まない
  if (range.kind === "half") return range.half === 2 || ![...(range.byGame?.values() ?? [])].includes(2);
  if (range.kind !== "dateRange") return true;
  if (!latestDate) return true;
  return range.end >= latestDate;
}

/** 在籍中で外すかどうか。外さない理由があれば reason（選択欄を押せなくして出す） */
export function figureRosterFilter(state: FigureRosterState | undefined, range: SituationalRange, latestDate: string | undefined): { members?: FigureRosterMembers; reason?: string } {
  if (!state) return {};
  if (state.kind === "unavailable") return { reason: state.reason };
  if (!rangeIncludesLatest(range, latestDate)) return { reason: ROSTER_REASON_PAST_RANGE };
  return { members: state.members };
}

/** その選手×チームの点を、在籍中のみのときに外すか（名簿に居ないチームは外さない） */
export function isDepartedFromTeam(members: FigureRosterMembers, playerId: string, teamId: string): boolean {
  const set = members.get(teamId);
  return !!set && !set.has(canonicalPlayerId(playerId));
}
