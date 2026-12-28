// 選手の「場面」と、場面・区間を選んだときの出場率の分母（今のチームの全試合）の数え方（DESIGN.md 522・533章）。画面だけの部品（保存キーの対象外）。
// 全選手スタッツのシチュエーション（522章）・図解（選手）のシチュエーションとバイウィーク・ランキング（個人）のバイウィークで共通。
import type { PlayerGameLog, TeamGameLog } from "../../shared/types";
import type { SeasonGameTypeFilter } from "../../shared/gameType";
import type { SituationalRange } from "./situational";
import { findSituationRow, playedMonths, playerSituationGroupDefs, recentPlayedKeys, type PlayerSituationContext } from "./playerSituationGroups";

/** 場面の一覧を作るのに要る材料のうち、選手ごとに決まらないもの */
export type PlayerSituationBase = Omit<PlayerSituationContext, "monthsWithData" | "recentKeys" | "ownTeamOf">;

export interface PlayerTenureScope {
  /** 場面に当てはまる、この選手の試合（場面を選んでいなければ scopedLogs のまま。移籍した選手は両チームの試合） */
  logs: PlayerGameLog[];
  /** 出場率の分母: 今のチーム（対象の試合の中で最後に所属したチーム）が終えた全試合のうち、対象期間・試合区分（scopeTeam）と場面に当てはまる試合の数。加入前の試合も含む */
  teamGames: number;
}

/**
 * 出場率の分母を「今のチーム（対象期間・場面に当てはまる試合の中で、その選手の試合ログに最後に載ったチーム）が終えた、対象期間・場面の全試合」で数える
 * （2026-12-28 のユーザーの決定。加入前の試合も含む。出場は移籍前のチームの試合も合わせて数えるので、分母を上回ることがある。出場率を出すときは100%を上限にする）。
 * situation を渡すと、個人詳細のシチュエーション別成績と同じ一覧・判定を、この選手の試合（scopedLogs）で作り直して当てる
 * （直近N試合はこの選手の出場した試合の最後のN試合。チームの試合にも同じ行の判定を当てる）。行が見つからなければ空
 */
export function playerTenureScope(opts: {
  /** この選手の試合ログ（登録区分で絞ったあと・対象期間などで絞る前。出場0分の試合も含む） */
  allLogs: readonly PlayerGameLog[];
  /** 対象期間・試合区分などで絞ったこの選手の試合ログ */
  scopedLogs: PlayerGameLog[];
  ownTeamOf: (g: { scheduleKey: string; isHome: boolean }) => string | undefined;
  teamLogs: ReadonlyMap<string, readonly TeamGameLog[]>;
  /** チームの試合に、選手と同じ対象期間・試合区分などを掛ける */
  scopeTeam: (list: TeamGameLog[], teamId: string) => TeamGameLog[];
  situation?: { base: PlayerSituationBase; value: string } | null;
}): PlayerTenureScope {
  const { allLogs, scopedLogs, ownTeamOf, teamLogs, scopeTeam, situation } = opts;
  const teamOfKey = new Map<string, string>();
  for (const g of allLogs) {
    const t = ownTeamOf(g);
    if (t) teamOfKey.set(g.scheduleKey, t);
  }
  /** 場面の判定。連戦は所属チームで変わるので、チームの試合に当てるときはそのチームを渡す。行が見つからなければ null */
  const predicateFor = (teamOf: (key: string) => string | undefined): ((g: PlayerGameLog) => boolean) | null => {
    if (!situation) return () => true;
    const defs = playerSituationGroupDefs({
      ...situation.base,
      monthsWithData: playedMonths(scopedLogs),
      recentKeys: recentPlayedKeys(scopedLogs),
      ownTeamOf: teamOf,
    });
    return findSituationRow(defs, situation.value)?.row.predicate ?? null;
  };
  const own = predicateFor((key) => teamOfKey.get(key));
  if (!own) return { logs: [], teamGames: 0 };
  const logs = situation ? scopedLogs.filter(own) : scopedLogs;
  if (logs.length === 0) return { logs, teamGames: 0 };

  // 今のチーム: 対象の試合のうち、この選手の試合ログ（出場0分も含む）に最後に載った試合のチーム
  let teamGames = 0;
  let lastDate = "";
  for (const t of new Set(teamOfKey.values())) {
    const matches = predicateFor(() => t)!;
    // 判定に使う項目（勝敗・日付・会場・相手・試合中の点差・外国籍の人数）はチームの試合ログにも同じ名前である
    const games = scopeTeam([...(teamLogs.get(t) ?? [])], t).filter((l) => matches(l as unknown as PlayerGameLog));
    for (const l of games) {
      if (teamOfKey.get(l.scheduleKey) !== t || l.date <= lastDate) continue;
      lastDate = l.date;
      teamGames = games.length;
    }
  }
  return { logs, teamGames };
}

/**
 * 出場率の数え方の範囲。season＝シーズン全体、recent＝直近N試合を選んだとき（数え方は season と同じシーズン全体）、
 * selected＝ポストシーズン・会場・日付の期間指定で選んだ試合、situation＝場面の試合、biweek＝バイウィークの区間の試合、half1・half2＝前半戦・後半戦の試合
 */
export type RatioScope = "season" | "recent" | "selected" | "situation" | "biweek" | "half1" | "half2";

/**
 * 選んでいる条件から、出場率をどの試合で数えるかを決める（ランキング〔個人〕と図解〔選手〕で共通の1か所）。
 * - 直近N試合は、ほかに何を重ねてもシーズン全体（欠場した試合が「直近N試合」に入らず、出場率の意味がなくなるため）
 * - ポストシーズンだけ・ホーム／アウェイ・日付の期間指定は、重ねた条件を全部当てはめた試合の中（playerTenureScope）
 * - どれも選んでいないとき（合算・勝敗や月などの条件だけを含む）はシーズン全体
 */
export function ratioScopeOf(s: {
  range: SituationalRange;
  gameType: SeasonGameTypeFilter;
  /** ホームだけ・アウェイだけを選んでいる */
  venue?: boolean;
  /** 日付の期間指定が、バイウィークの区間とちょうど同じ */
  biweek?: boolean;
  /** 図解のシチュエーションを選んでいる */
  situation?: boolean;
}): RatioScope {
  if (s.range.kind === "recent") return "recent";
  if (s.situation) return "situation";
  if (s.range.kind === "half") return s.range.half === 1 ? "half1" : "half2";
  if (s.biweek) return "biweek";
  if (s.gameType === "playoff" || s.venue || (s.range.kind === "dateRange" && (s.range.start || s.range.end))) return "selected";
  return "season";
}

/** 出場率をシーズン全体で数える範囲か（「達成可能」を使えるのはこのときだけ） */
export const isSeasonRatio = (scope: RatioScope | undefined): boolean => !scope || scope === "season" || scope === "recent";

/** 場面・バイウィークの区間を選んだときの掲載基準の書き方（全選手スタッツの「場面の試合の出場率60%以上」と同じ形） */
export function scopedRatioLabels(scope: RatioScope | undefined, labels: string[]): string[] {
  const prefix = scope === "situation" ? "場面の試合の" : scope === "biweek" ? "区間の試合の" : scope === "half1" ? "前半戦の試合の" : scope === "half2" ? "後半戦の試合の" : scope === "selected" ? "選んだ試合の" : scope === "recent" ? "シーズン全体の" : "";
  return prefix ? labels.map((l) => (l.startsWith("出場率") ? `${prefix}${l}` : l)) : labels;
}

/** 「達成可能」を出さない理由（掲載基準の小窓に出す） */
export const ACHIEVABLE_HIDDEN_REASONS: Record<Exclude<RatioScope, "season" | "recent">, string> = {
  selected: "ポストシーズン・会場・期間指定を選んでいるときは「達成可能」を使えません（残り試合数はシーズン全体の数のため）。出場率は、出場した試合 ÷ 今のチームの、選んだ条件に当てはまる全試合です。",
  situation: "シチュエーションを選んでいるときは「達成可能」を使えません（これからの試合がその場面に当てはまるか分からないため）。出場率は、出場した試合 ÷ 今のチームのその場面の全試合です。",
  half1: "前半戦を選んでいるときは「達成可能」を使えません（残り試合数はシーズン全体の数のため）。出場率は、出場した試合 ÷ 今のチームの前半戦の全試合です。",
  half2: "後半戦を選んでいるときは「達成可能」を使えません（残り試合数はシーズン全体の数のため）。出場率は、出場した試合 ÷ 今のチームの後半戦の全試合です。",
  biweek: "バイウィークの区間を選んでいるときは「達成可能」を使えません（残り試合数はシーズン全体の数のため）。出場率は、出場した試合 ÷ 今のチームのその区間の全試合です。",
};
