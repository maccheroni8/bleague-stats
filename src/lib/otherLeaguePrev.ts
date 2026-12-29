// 前シーズン比較で、前季に別のリーグ（B1 と B2 の間）にいたチーム・選手の値を参考として出すための決まり（DESIGN.md 584章）。
// 画面だけの部品（保存キーの対象外）。値の集計は、前季と同じ部品をもう一方のリーグに掛ける
import { includesSplitClassification } from "./classificationFilter";
import { isFormerOneSeason, leagueName, type League } from "./league";
import type { SituationalFilter } from "./situational";
import { foreignSituationalGroups } from "./situationalRecords";
import { isTovBallKey } from "./tovBalls";

export const otherLeagueOf = (league: League): League => (league === "one" ? "premier" : "one");

/** B2 は外国籍・帰化・アジア特別枠を分けて確かめていない（oneCompareReason と同じ理由）ので、分けた得点の項目は出さない */
const SPLIT_CLASS_POINT_KEYS: ReadonlySet<string> = new Set(["foreignPts3", "naturalizedAsiaPts3", "pctforeign3", "pctnaturalizedAsia3"]);

/** リーグで分け方・上限が違う場面（対戦地区・外国籍などの出場人数）のグループ */
const LEAGUE_SPECIFIC_SITUATIONS: ReadonlySet<string> = new Set(["division", ...foreignSituationalGroups(["own", "opp"]).map((g) => g.key)]);

/**
 * もう一方のリーグの前季の値を出せないか（出せないときは、前季・差とも「-」のまま）。
 * B2・B.ONE に記録が無い項目（シュートの種類・ターンオーバーの種類・LIVE／DEAD）と、リーグで数え方が違う区分（地区・外国籍の人数・B2 の分けた登録区分）
 */
export function otherLeaguePrevBlocked(input: {
  league: League;
  prevSeason: string;
  category: string;
  statKey: string;
  classFilter: string;
  filter: SituationalFilter;
  /** 場面（sit の値。指定なしは ""） */
  situation: string;
}): boolean {
  const { league, prevSeason, category, statKey, classFilter, filter, situation } = input;
  if (category === "shooting" || category === "forcedTurnovers" || isTovBallKey(statKey)) return true;
  const prevIsB2 = otherLeagueOf(league) === "one" && isFormerOneSeason(prevSeason);
  if (prevIsB2 && (includesSplitClassification(classFilter) || SPLIT_CLASS_POINT_KEYS.has(statKey))) return true;
  if (filter.division || filter.ownDivisions?.length) return true;
  return LEAGUE_SPECIFIC_SITUATIONS.has(situation.split(":")[0]!);
}

/** 表の下の注記。チームは名前を並べ、選手（names が null）は並べない。reference＝「（参考値）」を付ける */
export function otherLeagueNote(names: readonly string[] | null, league: League, prevSeason: string, reference: boolean): string {
  return `※ ${names ? `${names.join("・")}の` : ""}前季は${leagueName(otherLeagueOf(league), prevSeason)}のデータです${reference ? "（参考値）" : ""}。`;
}
