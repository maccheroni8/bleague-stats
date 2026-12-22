// 選手の「場面」と「所属していた間のチームの試合」の数え方（DESIGN.md 522・533章）。画面だけの部品（保存キーの対象外）。
// 全選手スタッツのシチュエーション（522章）・図解（選手）のシチュエーションとバイウィーク・ランキング（個人）のバイウィークで共通。
import type { PlayerGameLog, TeamGameLog } from "../../shared/types";
import { findSituationRow, playedMonths, playerSituationGroupDefs, recentPlayedKeys, type PlayerSituationContext } from "./playerSituationGroups";

/** 場面の一覧を作るのに要る材料のうち、選手ごとに決まらないもの */
export type PlayerSituationBase = Omit<PlayerSituationContext, "monthsWithData" | "recentKeys" | "ownTeamOf">;

export interface PlayerTenureScope {
  /** 場面に当てはまる、この選手の試合（場面を選んでいなければ scopedLogs のまま） */
  logs: PlayerGameLog[];
  /** 出場率の分母: 所属していた間の所属チームの試合のうち、対象期間・試合区分（scopeTeam）と場面に当てはまる試合の数 */
  teamGames: number;
  /** teamGames のチームごとの内訳 */
  teamGamesByTeam: Map<string, number>;
}

/**
 * 出場率の分母を「所属していた間（その選手の試合ログに、そのチームの試合として最初に載った日〜最後の日。最後に載ったチーム〔今の所属〕はシーズンの終わりまで）の所属チームの試合」で数える。
 * situation を渡すと、個人詳細のシチュエーション別成績と同じ一覧・判定を、この選手の試合（scopedLogs）で作り直して当てる
 * （直近N試合はこの選手の出場した試合の最後のN試合。チームの試合にも同じ行の判定を当てる）。行が見つからなければ空
 */
export function playerTenureScope(opts: {
  /** この選手の試合ログ（登録区分で絞ったあと・対象期間などで絞る前） */
  allLogs: readonly PlayerGameLog[];
  /** 対象期間・試合区分などで絞ったこの選手の試合ログ */
  scopedLogs: PlayerGameLog[];
  ownTeamOf: (g: { scheduleKey: string; isHome: boolean }) => string | undefined;
  teamLogs: ReadonlyMap<string, readonly TeamGameLog[]>;
  /** 所属していた間のチームの試合に、選手と同じ対象期間・試合区分などを掛ける */
  scopeTeam: (list: TeamGameLog[], teamId: string) => TeamGameLog[];
  situation?: { base: PlayerSituationBase; value: string } | null;
}): PlayerTenureScope {
  const { allLogs, scopedLogs, ownTeamOf, teamLogs, scopeTeam, situation } = opts;
  const spans = new Map<string, { from: string; to: string }>();
  const teamOfKey = new Map<string, string>();
  for (const g of allLogs) {
    const t = ownTeamOf(g);
    if (!t) continue;
    teamOfKey.set(g.scheduleKey, t);
    const sp = spans.get(t);
    if (!sp) spans.set(t, { from: g.date, to: g.date });
    else {
      if (g.date < sp.from) sp.from = g.date;
      if (g.date > sp.to) sp.to = g.date;
    }
  }
  // 最後に試合ログに載ったチーム（今の所属）は、シーズンの終わりまで所属していたとみなす（けがなどで試合ログに載らない間も分母に入れる。設計書533章）。
  // 移籍した選手の前のチームは、そのチームで最後に載った日まで
  let lastTeam: string | undefined;
  let lastDate = "";
  for (const g of allLogs) {
    const t = ownTeamOf(g);
    if (t && g.date >= lastDate) {
      lastDate = g.date;
      lastTeam = t;
    }
  }
  if (lastTeam) spans.get(lastTeam)!.to = "9999-12-31";
  const teamLogsInSpan = [...spans].map(([t, sp]) => {
    const list = (teamLogs.get(t) ?? []).filter((l) => l.date >= sp.from && l.date <= sp.to);
    for (const l of list) if (!teamOfKey.has(l.scheduleKey)) teamOfKey.set(l.scheduleKey, t);
    return [t, list] as const;
  });
  let predicate: ((g: PlayerGameLog) => boolean) | null = null;
  if (situation) {
    const defs = playerSituationGroupDefs({
      ...situation.base,
      monthsWithData: playedMonths(scopedLogs),
      recentKeys: recentPlayedKeys(scopedLogs),
      ownTeamOf: (key) => teamOfKey.get(key),
    });
    const row = findSituationRow(defs, situation.value)?.row;
    if (!row) return { logs: [], teamGames: 0, teamGamesByTeam: new Map() };
    predicate = row.predicate;
  }
  let teamGames = 0;
  const teamGamesByTeam = new Map<string, number>();
  for (const [t, list] of teamLogsInSpan) {
    const scopedTeam = scopeTeam(list, t);
    // 判定に使う項目（勝敗・日付・会場・相手・試合中の点差・外国籍の人数）はチームの試合ログにも同じ名前である
    const n = predicate ? scopedTeam.filter((l) => predicate!(l as unknown as PlayerGameLog)).length : scopedTeam.length;
    teamGamesByTeam.set(t, (teamGamesByTeam.get(t) ?? 0) + n);
    teamGames += n;
  }
  return { logs: predicate ? scopedLogs.filter(predicate) : scopedLogs, teamGames, teamGamesByTeam };
}

/** 出場率の数え方の範囲（season＝今までどおり、situation＝場面の試合、biweek＝バイウィークの区間の試合） */
export type RatioScope = "season" | "situation" | "biweek" | "half1" | "half2";

/** 場面・バイウィークの区間を選んだときの掲載基準の書き方（全選手スタッツの「場面の試合の出場率60%以上」と同じ形） */
export function scopedRatioLabels(scope: RatioScope | undefined, labels: string[]): string[] {
  const prefix = scope === "situation" ? "場面の試合の" : scope === "biweek" ? "区間の試合の" : scope === "half1" ? "前半戦の試合の" : scope === "half2" ? "後半戦の試合の" : "";
  return prefix ? labels.map((l) => (l.startsWith("出場率") ? `${prefix}${l}` : l)) : labels;
}

/** 「達成可能」を出さない理由（掲載基準の小窓に出す） */
export const ACHIEVABLE_HIDDEN_REASONS: Record<Exclude<RatioScope, "season">, string> = {
  situation: "シチュエーションを選んでいるときは「達成可能」を使えません（これからの試合がその場面に当てはまるか分からないため）。出場率は、所属していた間のチームの試合のうち、その場面の試合で数えます。",
  half1: "前半戦を選んでいるときは「達成可能」を使えません（残り試合数はシーズン全体の数のため）。出場率は、所属していた間のチームの試合のうち、前半戦の試合で数えます。",
  half2: "後半戦を選んでいるときは「達成可能」を使えません（残り試合数はシーズン全体の数のため）。出場率は、所属していた間のチームの試合のうち、後半戦の試合で数えます。",
  biweek: "バイウィークの区間を選んでいるときは「達成可能」を使えません（残り試合数はシーズン全体の数のため）。出場率は、所属していた間のチームの試合のうち、その区間の試合で数えます。",
};
