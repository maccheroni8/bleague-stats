import { addGameFlowLog, EMPTY_GAME_FLOW, formatGameFlow, GAME_FLOW_LABELS, gameFlowValue, opponentRunOf, type GameFlowKey, type GameFlowTotals } from "./gameFlowTotals";
import { hasFlowRecord, SELF_COUNT_DEFS, SELF_PCT_DEFS, selfCountsOf, selfPct, selfSplitOf, type SelfShotKind, type ShotMadeSource } from "./selfScoring";
import type { Column } from "../components/SortableTable";
import type { BoxscoreTabKey } from "../components/BoxscoreTable";
import type { StoredGame, TeamGameLog } from "../../shared/types";
import { buildTeamGameBoxTotals, type SeasonDisplayMode } from "./playerSeasonBoxscore";
import type { PeriodRangeOption } from "./periodRange";
import { formatDecimal, formatPct, formatPct100 } from "./format";
import { formatSigned } from "./signedFormat";
import { formatMinutesFromSeconds } from "./boxscoreAggregate";
import { arrangeScoringInPlace } from "./scoringGroups";
import { PAINT2_COVERAGE_KEY, midPtsColumn, paintColumns, paintOf, paintValidPoints, pointsShareValue, summarizePaintLogs, withPaint, type PointsShareKind } from "./teamPaint2";
import { eff as effFormula, efgPct, ftRate, offensiveRating, orbPct, pace, safeDiv, tovPartPct, tovPct, tsPct } from "../../shared/formulas";

/**
 * チーム詳細ページ「チームスタッツ」タブ（Phase H4）・「チーム」ページ「全チームスタッツ」タブと
 * 同じ、team-games/{teamId}.json（TeamGameLog）だけで完結するトラディショナル/アドバンスド/
 * Misc/スコアリング項目のカラム定義。全チームスタッツ一覧（TeamsListPage.tsx）とランキング
 * ページ（RankingsPage.tsx）の両方から共通利用する（元はTeamsListPage.tsxに実装されていたものを
 * 2026-09ページで抽出）。
 *
 * ここで返す列は「チーム名/試合数/勝敗/勝率」等の先頭列（LEADING_COLUMNS）を含まない、純粋な
 * スタッツ列のみ。先頭列はJSX（TeamLogo）に依存するため呼び出し側（.tsxファイル）で用意し、
 * 必要に応じて結合する。
 */

export type TeamPerspective = "own" | "opp" | "diff";
export const TEAM_PERSPECTIVE_LABELS: Record<TeamPerspective, string> = {
  own: "自チーム",
  opp: "opp",
  diff: "+/-",
};

export function perspectiveValue(own: number, opp: number, perspective: TeamPerspective): number {
  return perspective === "own" ? own : perspective === "opp" ? opp : own - opp;
}

/**
 * 「自チームにとってこの項目は値が大きいほど良いか」（ownHigherIsBetter、例: PTS=true・
 * TOV=false）を、選択中の視点（自チーム/opp/+/-）に応じた実際の向きに変換する。
 * - own/diff: そのままownHigherIsBetterを使う（+/-は自チーム視点の差分のため、
 *   同じ向きで良い/悪いが決まる）
 * - opp: 向きを反転する（相手が同じ項目を多く記録するのは、通常こちらにとって逆の
 *   意味になるため。例: 相手PTSは低いほど良い＝反転してfalse。ownHigherIsBetterが
 *   falseのTOV等は、相手TOV＝相手に強制したターンオーバーとなり反転してtrue、という
 *   DRtg/oppTOVで既に使われている「低い方が良い」判定の一般化）
 */
function higherIsBetterForPerspective(ownHigherIsBetter: boolean, perspective: TeamPerspective): boolean {
  return perspective === "opp" ? !ownHigherIsBetter : ownHigherIsBetter;
}

export interface TeamTotals {
  /** 登録区分別のときだけ入る、その区分の選手の +/- の合計（自チーム・相手） */
  plusMinus?: number;
  oppPlusMinus?: number;
  pts: number;
  oppPts: number;
  fgm: number;
  fga: number;
  tpm: number;
  tpa: number;
  ftm: number;
  fta: number;
  oreb: number;
  dreb: number;
  reb: number;
  ast: number;
  tov: number;
  stl: number;
  blk: number;
  pf: number;
  fd: number;
  min: number;
  poss: number;
  oppFgm: number;
  oppFga: number;
  oppTpm: number;
  oppTpa: number;
  oppFtm: number;
  oppFta: number;
  oppOreb: number;
  oppDreb: number;
  oppTov: number;
  oppAst: number;
  oppStl: number;
  oppBlk: number;
  oppPf: number;
  oppFd: number;
  pt2in: number;
  fb: number;
  pt2nd: number;
  pft: number;
  dunks: number;
  oppPt2in: number;
  oppFb: number;
  oppPt2nd: number;
  oppPft: number;
  oppDunks: number;
  /** オフェンスファウル・チャージ（チームのピリオド別の索引から出すときだけ値が入る。試合ログの合計では 0） */
  offFoul: number;
  charge: number;
  oppOffFoul: number;
  oppCharge: number;
  // Misc/スコアリングタブ拡張（2026-08-29）
  technicalFouls: number;
  basketCounts: number;
  unsportsmanlikeFouls: number;
  disqualifyingFouls: number;
  /** 新しい区分の件数（2026-27〜。TF・UFOULの内訳。古いシーズンは0） */
  technicalFoulsCat1: number;
  technicalFoulsCat2: number;
  flagrantFouls: number;
  disruptiveFouls: number;
  assisted2m: number;
  assisted3m: number;
  assistedFtm: number;
  paint2m: number;
  paint2a: number;
  mid2m: number;
  mid2a: number;
  oppTechnicalFouls: number;
  oppBasketCounts: number;
  oppUnsportsmanlikeFouls: number;
  oppDisqualifyingFouls: number;
  oppTechnicalFoulsCat1: number;
  oppTechnicalFoulsCat2: number;
  oppFlagrantFouls: number;
  oppDisruptiveFouls: number;
  oppAssisted2m: number;
  oppAssisted3m: number;
  oppAssistedFtm: number;
  /**
   * SELF2PM・SELF3PM・SELFFTM（アシストが付かなかった成功数）の材料。試合の流れ（プレーバイプレーの記録）が無い試合（2017-18 の1810）は、
   * アシストの数が0になってしまうので Self の合計から除く。noFlowGames＝その試合数、noFlow*＝その試合の2PM・3PM・FTM（自チーム・相手）
   */
  /** 最大リード・最大ビハインド・最大ランの合計（試合の流れの記録がある試合だけ。gameFlowTotals.ts） */
  flow: GameFlowTotals;
  noFlowGames: number;
  noFlow2m: number;
  noFlow3m: number;
  noFlowFtm: number;
  oppNoFlow2m: number;
  oppNoFlow3m: number;
  oppNoFlowFtm: number;
  oppPaint2m: number;
  oppPaint2a: number;
  oppMid2m: number;
  oppMid2a: number;
  /**
   * 登録区分別得点（日本人/外国籍・帰化・アジアの2分割）。TeamGameLog由来
   * （foreignPoints + naturalizedOrAsianPointsを合算して2区分に統一する。
   * src/lib/classificationFilter.ts参照）
   */
  japanesePoints: number;
  internationalPoints: number;
  oppJapanesePoints: number;
  oppInternationalPoints: number;
  /** ベンチ得点・スタメン得点（TeamGameLog由来。国籍区分別得点と同じく試合全体のみ。2026-09-26） */
  benchPoints: number;
  starterPoints: number;
  oppBenchPoints: number;
  oppStarterPoints: number;
  /** 外国籍・帰化とアジア特別枠の得点（試合ログの試合ごとの区分で集計済みの値。internationalPoints はこの2つにあたる合計。ランキングの比較用の項目。DESIGN.md 405章） */
  foreignPoints: number;
  naturalizedAsiaPoints: number;
  oppForeignPoints: number;
  oppNaturalizedAsiaPoints: number;
  /**
   * ライブボールのターンオーバー（スポーツナビの記録。試合ログの turnoversCommitted〔自チームが記録〕・forcedTurnovers〔相手が記録〕の live）。
   * tovRecordGames＝その記録がある試合数（0ならこの項目は「-」。登録区分では出さない）。区間の値とデッドボールは tovBalls.ts の withTovBalls が入れる
   */
  liveTov: number;
  oppLiveTov: number;
  tovRecordGames: number;
  /** デッドボールのターンオーバー（分類不能は含めない。比較ページと同じ）。試合ログには無く、withTovBalls で入れたときだけ deadTovRecordGames が1以上になる */
  deadTov: number;
  oppDeadTov: number;
  deadTovRecordGames: number;
}

export const EMPTY_TOTALS: TeamTotals = {
  pts: 0,
  oppPts: 0,
  fgm: 0,
  fga: 0,
  tpm: 0,
  tpa: 0,
  ftm: 0,
  fta: 0,
  oreb: 0,
  dreb: 0,
  reb: 0,
  ast: 0,
  tov: 0,
  stl: 0,
  blk: 0,
  pf: 0,
  fd: 0,
  min: 0,
  poss: 0,
  oppFgm: 0,
  oppFga: 0,
  oppTpm: 0,
  oppTpa: 0,
  oppFtm: 0,
  oppFta: 0,
  oppOreb: 0,
  oppDreb: 0,
  oppTov: 0,
  oppAst: 0,
  oppStl: 0,
  oppBlk: 0,
  oppPf: 0,
  oppFd: 0,
  pt2in: 0,
  fb: 0,
  pt2nd: 0,
  pft: 0,
  dunks: 0,
  oppPt2in: 0,
  oppFb: 0,
  oppPt2nd: 0,
  oppPft: 0,
  oppDunks: 0,
  offFoul: 0,
  charge: 0,
  oppOffFoul: 0,
  oppCharge: 0,
  technicalFouls: 0,
  basketCounts: 0,
  unsportsmanlikeFouls: 0,
  disqualifyingFouls: 0,
  technicalFoulsCat1: 0,
  technicalFoulsCat2: 0,
  flagrantFouls: 0,
  disruptiveFouls: 0,
  assisted2m: 0,
  assisted3m: 0,
  assistedFtm: 0,
  paint2m: 0,
  paint2a: 0,
  mid2m: 0,
  mid2a: 0,
  oppTechnicalFouls: 0,
  oppBasketCounts: 0,
  oppUnsportsmanlikeFouls: 0,
  oppDisqualifyingFouls: 0,
  oppTechnicalFoulsCat1: 0,
  oppTechnicalFoulsCat2: 0,
  oppFlagrantFouls: 0,
  oppDisruptiveFouls: 0,
  oppAssisted2m: 0,
  flow: EMPTY_GAME_FLOW,
  noFlowGames: 0,
  noFlow2m: 0,
  noFlow3m: 0,
  noFlowFtm: 0,
  oppNoFlow2m: 0,
  oppNoFlow3m: 0,
  oppNoFlowFtm: 0,
  oppAssisted3m: 0,
  oppAssistedFtm: 0,
  oppPaint2m: 0,
  oppPaint2a: 0,
  oppMid2m: 0,
  oppMid2a: 0,
  japanesePoints: 0,
  internationalPoints: 0,
  oppJapanesePoints: 0,
  oppInternationalPoints: 0,
  benchPoints: 0,
  starterPoints: 0,
  oppBenchPoints: 0,
  oppStarterPoints: 0,
  foreignPoints: 0,
  naturalizedAsiaPoints: 0,
  oppForeignPoints: 0,
  oppNaturalizedAsiaPoints: 0,
  liveTov: 0,
  oppLiveTov: 0,
  tovRecordGames: 0,
  deadTov: 0,
  oppDeadTov: 0,
  deadTovRecordGames: 0,
};

function addNoFlow(acc: TeamTotals, g: TeamGameLog): Pick<TeamTotals, "noFlowGames" | "noFlow2m" | "noFlow3m" | "noFlowFtm" | "oppNoFlow2m" | "oppNoFlow3m" | "oppNoFlowFtm"> {
  const no = !hasFlowRecord(g);
  return {
    noFlowGames: acc.noFlowGames + (no ? 1 : 0),
    noFlow2m: acc.noFlow2m + (no ? g.fgm - g.tpm : 0),
    noFlow3m: acc.noFlow3m + (no ? g.tpm : 0),
    noFlowFtm: acc.noFlowFtm + (no ? g.ftm : 0),
    oppNoFlow2m: acc.oppNoFlow2m + (no ? g.opponentFgm - g.opponentTpm : 0),
    oppNoFlow3m: acc.oppNoFlow3m + (no ? g.opponentTpm : 0),
    oppNoFlowFtm: acc.oppNoFlowFtm + (no ? g.opponentFtm : 0),
  };
}

function addTovBalls(acc: TeamTotals, g: TeamGameLog): Pick<TeamTotals, "liveTov" | "oppLiveTov" | "tovRecordGames"> {
  const own = g.turnoversCommitted;
  const against = g.forcedTurnovers;
  const has = !!own && !!against;
  return {
    liveTov: acc.liveTov + (has ? own.live : 0),
    oppLiveTov: acc.oppLiveTov + (has ? against.live : 0),
    tovRecordGames: acc.tovRecordGames + (has ? 1 : 0),
  };
}

export function sumTeamGameLogs(logs: TeamGameLog[]): TeamTotals {
  const totals = logs.reduce<TeamTotals>(
    (acc, g) => ({
      pts: acc.pts + g.teamScore,
      oppPts: acc.oppPts + g.opponentScore,
      fgm: acc.fgm + g.fgm,
      fga: acc.fga + g.fga,
      tpm: acc.tpm + g.tpm,
      tpa: acc.tpa + g.tpa,
      ftm: acc.ftm + g.ftm,
      fta: acc.fta + g.fta,
      oreb: acc.oreb + g.oreb,
      dreb: acc.dreb + g.dreb,
      reb: acc.reb + g.reb,
      ast: acc.ast + g.ast,
      tov: acc.tov + g.tov,
      stl: acc.stl + g.stl,
      blk: acc.blk + g.blk,
      pf: acc.pf + g.pf,
      fd: acc.fd + g.foulsDrawn,
      min: acc.min + g.min,
      poss: acc.poss + g.poss,
      oppFgm: acc.oppFgm + g.opponentFgm,
      oppFga: acc.oppFga + g.opponentFga,
      oppTpm: acc.oppTpm + g.opponentTpm,
      oppTpa: acc.oppTpa + g.opponentTpa,
      oppFtm: acc.oppFtm + g.opponentFtm,
      oppFta: acc.oppFta + g.opponentFta,
      oppOreb: acc.oppOreb + g.opponentOreb,
      oppDreb: acc.oppDreb + g.opponentDreb,
      oppTov: acc.oppTov + g.opponentTov,
      oppAst: acc.oppAst + g.opponentAst,
      oppStl: acc.oppStl + g.opponentStl,
      oppBlk: acc.oppBlk + g.opponentBlk,
      oppPf: acc.oppPf + g.opponentPf,
      oppFd: acc.oppFd + g.opponentFoulsDrawn,
      pt2in: acc.pt2in + g.pt2in,
      fb: acc.fb + g.fb,
      pt2nd: acc.pt2nd + g.pt2nd,
      pft: acc.pft + g.pft,
      dunks: acc.dunks + g.dunks,
      oppPt2in: acc.oppPt2in + g.opponentPt2in,
      oppFb: acc.oppFb + g.opponentFb,
      oppPt2nd: acc.oppPt2nd + g.opponentPt2nd,
      oppPft: acc.oppPft + g.opponentPft,
      oppDunks: acc.oppDunks + g.opponentDunks,
      technicalFouls: acc.technicalFouls + g.technicalFouls,
      basketCounts: acc.basketCounts + g.basketCounts,
      unsportsmanlikeFouls: acc.unsportsmanlikeFouls + g.unsportsmanlikeFouls,
      disqualifyingFouls: acc.disqualifyingFouls + g.disqualifyingFouls,
      technicalFoulsCat1: acc.technicalFoulsCat1 + (g.technicalFoulsCat1 ?? 0),
      technicalFoulsCat2: acc.technicalFoulsCat2 + (g.technicalFoulsCat2 ?? 0),
      flagrantFouls: acc.flagrantFouls + (g.flagrantFouls ?? 0),
      disruptiveFouls: acc.disruptiveFouls + (g.disruptiveFouls ?? 0),
      assisted2m: acc.assisted2m + g.assisted2m,
      assisted3m: acc.assisted3m + g.assisted3m,
      assistedFtm: acc.assistedFtm + g.assistedFtm,
      paint2m: acc.paint2m + g.paint2m,
      paint2a: acc.paint2a + g.paint2a,
      mid2m: acc.mid2m + g.mid2m,
      mid2a: acc.mid2a + g.mid2a,
      oppTechnicalFouls: acc.oppTechnicalFouls + g.opponentTechnicalFouls,
      oppBasketCounts: acc.oppBasketCounts + g.opponentBasketCounts,
      oppUnsportsmanlikeFouls: acc.oppUnsportsmanlikeFouls + g.opponentUnsportsmanlikeFouls,
      oppDisqualifyingFouls: acc.oppDisqualifyingFouls + g.opponentDisqualifyingFouls,
      oppTechnicalFoulsCat1: acc.oppTechnicalFoulsCat1 + (g.opponentTechnicalFoulsCat1 ?? 0),
      oppTechnicalFoulsCat2: acc.oppTechnicalFoulsCat2 + (g.opponentTechnicalFoulsCat2 ?? 0),
      oppFlagrantFouls: acc.oppFlagrantFouls + (g.opponentFlagrantFouls ?? 0),
      oppDisruptiveFouls: acc.oppDisruptiveFouls + (g.opponentDisruptiveFouls ?? 0),
      oppAssisted2m: acc.oppAssisted2m + g.opponentAssisted2m,
      ...addNoFlow(acc, g),
      flow: addGameFlowLog(acc.flow, g, opponentRunOf(g)),
      oppAssisted3m: acc.oppAssisted3m + g.opponentAssisted3m,
      oppAssistedFtm: acc.oppAssistedFtm + g.opponentAssistedFtm,
      oppPaint2m: acc.oppPaint2m + g.opponentPaint2m,
      oppPaint2a: acc.oppPaint2a + g.opponentPaint2a,
      oppMid2m: acc.oppMid2m + g.opponentMid2m,
      oppMid2a: acc.oppMid2a + g.opponentMid2a,
      japanesePoints: acc.japanesePoints + g.japanesePoints,
      internationalPoints: acc.internationalPoints + g.foreignPoints + g.naturalizedOrAsianPoints,
      oppJapanesePoints: acc.oppJapanesePoints + g.opponentJapanesePoints,
      oppInternationalPoints: acc.oppInternationalPoints + g.opponentForeignPoints + g.opponentNaturalizedOrAsianPoints,
      benchPoints: acc.benchPoints + g.benchPoints,
      starterPoints: acc.starterPoints + g.starterPoints,
      oppBenchPoints: acc.oppBenchPoints + (g.opponentBenchPoints ?? 0),
      oppStarterPoints: acc.oppStarterPoints + (g.opponentStarterPoints ?? 0),
      foreignPoints: acc.foreignPoints + g.foreignPoints,
      naturalizedAsiaPoints: acc.naturalizedAsiaPoints + g.naturalizedOrAsianPoints,
      oppForeignPoints: acc.oppForeignPoints + g.opponentForeignPoints,
      oppNaturalizedAsiaPoints: acc.oppNaturalizedAsiaPoints + g.opponentNaturalizedOrAsianPoints,
      ...addTovBalls(acc, g),
      deadTov: acc.deadTov,
      oppDeadTov: acc.oppDeadTov,
      deadTovRecordGames: acc.deadTovRecordGames,
      offFoul: acc.offFoul,
      charge: acc.charge,
      oppOffFoul: acc.oppOffFoul,
      oppCharge: acc.oppCharge,
    }),
    { ...EMPTY_TOTALS },
  );
  return withPaint(totals, summarizePaintLogs(logs));
}

/**
 * ランキングページ・「チームスタッツ」タブ等のQ別/前後半トグル用。sumTeamGameLogs
 * （TeamGameLogの永続集計、試合全体固定）の期間限定版で、生データ（StoredGame）から
 * buildTeamGameBoxTotals（「日程結果」タブ・「比較」タブと同じ1試合単位のロジック）を
 * 呼んで合算する。プレータイプ内訳（PITP/FBPS/2ND PTS/PTSOFFTO）はSummaries由来の
 * ownPlayType/oppPlayTypeを使う（65章・66章で確立済みの「チーム合計はSummaries値を使う」
 * 方針をそのまま踏襲）。国籍区分別得点（japanesePoints等）はTeamGameLogにのみ永続化された
 * シーズン集計値で試合単位では算出できないため、常に0のまま返す（呼び出し側が
 * buildScoringColumns()にclassificationSupported=falseを渡し、該当列を「-」表示にする）。
 * Yahoo PBP由来のLIVETOV/DEADTOVはTeamTotalsに含まれないフィールドのため、Yahoo!スポーツ
 * データの取得自体が不要（yahooTurnoversは常に空配列で渡す）
 */
export function sumTeamGameBoxTotalsForPeriod(
  entries: { game: StoredGame; isHome: boolean }[],
  option: PeriodRangeOption,
): TeamTotals {
  return entries.reduce<TeamTotals>((acc, { game, isHome }) => {
    const { own, opp, ownCtx, oppCtx } = buildTeamGameBoxTotals(game, isHome, option, [], true, true);
    const ownPlayType = ownCtx.ownPlayType;
    const oppPlayType = oppCtx.ownPlayType;
    return {
      ...acc,
      pts: acc.pts + own.pts,
      oppPts: acc.oppPts + opp.pts,
      fgm: acc.fgm + own.pt2m + own.pt3m,
      fga: acc.fga + own.pt2a + own.pt3a,
      tpm: acc.tpm + own.pt3m,
      tpa: acc.tpa + own.pt3a,
      ftm: acc.ftm + own.ftm,
      fta: acc.fta + own.fta,
      oreb: acc.oreb + own.oreb,
      dreb: acc.dreb + own.dreb,
      reb: acc.reb + own.treb,
      ast: acc.ast + own.ast,
      tov: acc.tov + own.tov,
      stl: acc.stl + own.stl,
      blk: acc.blk + own.blk,
      pf: acc.pf + own.foul,
      fd: acc.fd + own.foulon,
      min: acc.min + own.minSec / 60,
      poss: acc.poss + (ownCtx.ratings?.poss ?? 0),
      oppFgm: acc.oppFgm + opp.pt2m + opp.pt3m,
      oppFga: acc.oppFga + opp.pt2a + opp.pt3a,
      oppTpm: acc.oppTpm + opp.pt3m,
      oppTpa: acc.oppTpa + opp.pt3a,
      oppFtm: acc.oppFtm + opp.ftm,
      oppFta: acc.oppFta + opp.fta,
      oppOreb: acc.oppOreb + opp.oreb,
      oppDreb: acc.oppDreb + opp.dreb,
      oppTov: acc.oppTov + opp.tov,
      oppAst: acc.oppAst + opp.ast,
      oppStl: acc.oppStl + opp.stl,
      oppBlk: acc.oppBlk + opp.blk,
      oppPf: acc.oppPf + opp.foul,
      oppFd: acc.oppFd + opp.foulon,
      pt2in: acc.pt2in + ownPlayType.pt2in,
      fb: acc.fb + ownPlayType.fb,
      pt2nd: acc.pt2nd + ownPlayType.pt2nd,
      pft: acc.pft + ownPlayType.pft,
      dunks: acc.dunks + own.dunks,
      oppPt2in: acc.oppPt2in + oppPlayType.pt2in,
      oppFb: acc.oppFb + oppPlayType.fb,
      oppPt2nd: acc.oppPt2nd + oppPlayType.pt2nd,
      oppPft: acc.oppPft + oppPlayType.pft,
      oppDunks: acc.oppDunks + opp.dunks,
      technicalFouls: acc.technicalFouls + own.technicalFouls,
      basketCounts: acc.basketCounts + own.basketCounts,
      unsportsmanlikeFouls: acc.unsportsmanlikeFouls + own.unsportsmanlikeFouls,
      disqualifyingFouls: acc.disqualifyingFouls + own.disqualifyingFouls,
      technicalFoulsCat1: acc.technicalFoulsCat1 + (own.technicalFoulsCat1 ?? 0),
      technicalFoulsCat2: acc.technicalFoulsCat2 + (own.technicalFoulsCat2 ?? 0),
      flagrantFouls: acc.flagrantFouls + (own.flagrantFouls ?? 0),
      disruptiveFouls: acc.disruptiveFouls + (own.disruptiveFouls ?? 0),
      assisted2m: acc.assisted2m + own.assisted2m,
      assisted3m: acc.assisted3m + own.assisted3m,
      assistedFtm: acc.assistedFtm + own.assistedFtm,
      paint2m: acc.paint2m + own.paint2m,
      paint2a: acc.paint2a + own.paint2a,
      mid2m: acc.mid2m + own.nonPaint2m,
      mid2a: acc.mid2a + own.nonPaint2a,
      oppTechnicalFouls: acc.oppTechnicalFouls + opp.technicalFouls,
      oppBasketCounts: acc.oppBasketCounts + opp.basketCounts,
      oppUnsportsmanlikeFouls: acc.oppUnsportsmanlikeFouls + opp.unsportsmanlikeFouls,
      oppDisqualifyingFouls: acc.oppDisqualifyingFouls + opp.disqualifyingFouls,
      oppTechnicalFoulsCat1: acc.oppTechnicalFoulsCat1 + (opp.technicalFoulsCat1 ?? 0),
      oppTechnicalFoulsCat2: acc.oppTechnicalFoulsCat2 + (opp.technicalFoulsCat2 ?? 0),
      oppFlagrantFouls: acc.oppFlagrantFouls + (opp.flagrantFouls ?? 0),
      oppDisruptiveFouls: acc.oppDisruptiveFouls + (opp.disruptiveFouls ?? 0),
      oppAssisted2m: acc.oppAssisted2m + opp.assisted2m,
      ...(game.raw.PlayByPlays.length === 0
        ? {
            noFlowGames: acc.noFlowGames + 1,
            noFlow2m: acc.noFlow2m + own.pt2m,
            noFlow3m: acc.noFlow3m + own.pt3m,
            noFlowFtm: acc.noFlowFtm + own.ftm,
            oppNoFlow2m: acc.oppNoFlow2m + opp.pt2m,
            oppNoFlow3m: acc.oppNoFlow3m + opp.pt3m,
            oppNoFlowFtm: acc.oppNoFlowFtm + opp.ftm,
          }
        : {}),
      oppAssisted3m: acc.oppAssisted3m + opp.assisted3m,
      oppAssistedFtm: acc.oppAssistedFtm + opp.assistedFtm,
      oppPaint2m: acc.oppPaint2m + opp.paint2m,
      oppPaint2a: acc.oppPaint2a + opp.paint2a,
      oppMid2m: acc.oppMid2m + opp.nonPaint2m,
      oppMid2a: acc.oppMid2a + opp.nonPaint2a,
    };
  }, { ...EMPTY_TOTALS });
}

export interface AllTeamsRow {
  team: { teamId: string; teamName: string };
  gamesPlayed: number;
  wins: number;
  losses: number;
  totals: TeamTotals;
}

export function scaledValue(total: number, gamesPlayed: number, mode: SeasonDisplayMode): number {
  return mode === "total" ? total : safeDiv(total, gamesPlayed);
}

// カウント系（試合数で割る/割らないをmodeが決める）。own/oppそれぞれのpickerを渡し、
// 自チーム/opp/+/-トグルに応じた値を返す。signed=trueの列（+/-等）は自チーム/opp表示も
// 符号付きにする
function countColumn(
  key: string,
  label: string,
  pickOwn: (t: TeamTotals) => number,
  pickOpp: (t: TeamTotals) => number,
  mode: SeasonDisplayMode,
  perspective: TeamPerspective,
  opts: { digits?: number; signed?: boolean; higherIsBetter?: boolean } = {},
): Column<AllTeamsRow> {
  const { digits = 2, signed = false, higherIsBetter: ownHigherIsBetter = true } = opts;
  const valueFor = (r: AllTeamsRow) =>
    perspectiveValue(
      scaledValue(pickOwn(r.totals), r.gamesPlayed, mode),
      scaledValue(pickOpp(r.totals), r.gamesPlayed, mode),
      perspective,
    );
  return {
    key,
    label,
    sortValue: valueFor,
    format: (r) => {
      const v = valueFor(r);
      const d = mode === "total" ? 0 : digits;
      return signed || perspective === "diff" ? formatSigned(v, d) : formatDecimal(v, d);
    },
    higherIsBetter: higherIsBetterForPerspective(ownHigherIsBetter, perspective),
    scalesWithGames: true,
  };
}

// 比率系（mode非依存）。own/oppそれぞれの計算式を渡す
function numberColumn(
  key: string,
  label: string,
  calcOwn: (t: TeamTotals) => number,
  calcOpp: (t: TeamTotals) => number,
  perspective: TeamPerspective,
  format: (v: number) => string,
  diffFormat: (v: number) => string,
  ownHigherIsBetter = true,
): Column<AllTeamsRow> {
  const valueFor = (r: AllTeamsRow) => perspectiveValue(calcOwn(r.totals), calcOpp(r.totals), perspective);
  return {
    key,
    label,
    sortValue: valueFor,
    format: (r) => {
      const v = valueFor(r);
      return perspective === "diff" ? diffFormat(v) : format(v);
    },
    higherIsBetter: higherIsBetterForPerspective(ownHigherIsBetter, perspective),
  };
}

function pctColumn(
  key: string,
  label: string,
  calcOwn: (t: TeamTotals) => number,
  calcOpp: (t: TeamTotals) => number,
  perspective: TeamPerspective,
  ownHigherIsBetter = true,
): Column<AllTeamsRow> {
  return numberColumn(
    key,
    label,
    calcOwn,
    calcOpp,
    perspective,
    (v) => formatPct(v),
    (v) => `${formatSigned(v * 100, 2)}%`,
    ownHigherIsBetter,
  );
}

function pct100Column(
  key: string,
  label: string,
  calcOwn: (t: TeamTotals) => number,
  calcOpp: (t: TeamTotals) => number,
  perspective: TeamPerspective,
  ownHigherIsBetter = true,
): Column<AllTeamsRow> {
  return numberColumn(
    key,
    label,
    calcOwn,
    calcOpp,
    perspective,
    (v) => formatPct100(v),
    (v) => (Number.isNaN(v) ? "-" : `${formatSigned(v, 2)}%`),
    ownHigherIsBetter,
  );
}

/**
 * 得点の割合（%PTSPITP・%PTSMID・%PTS3P・%PTSFT・%PTS2P）。分母・分子とも、内訳の記録がそろった試合だけで数える（teamPaint2.ts の pointsShareValue）。
 * 内訳の対象が無い合計（区分別など）は、全試合の合計から出す式（fallback）。DESIGN.md 468章
 */
function pointsShareColumn(
  key: string,
  label: string,
  kind: PointsShareKind,
  fallbackOwn: (t: TeamTotals) => number,
  fallbackOpp: (t: TeamTotals) => number,
  perspective: TeamPerspective,
): Column<AllTeamsRow> {
  const valueFor = (r: AllTeamsRow): number => {
    const v = pointsShareValue(paintOf(r.totals), kind, perspective);
    return v !== undefined ? v : perspectiveValue(fallbackOwn(r.totals), fallbackOpp(r.totals), perspective);
  };
  return {
    key,
    label,
    sortValue: valueFor,
    format: (r) => (perspective === "diff" ? `${formatSigned(valueFor(r), 2)}%` : formatPct100(valueFor(r))),
    higherIsBetter: higherIsBetterForPerspective(true, perspective),
  };
}

/** 速攻・セカンドチャンス・ターンオーバー後の得点の割合。分母は、内訳の記録がそろった試合の得点（得点の割合の4つと同じ試合）にそろえる */
function otherPointsShareColumn(
  key: string,
  label: string,
  pickOwn: (t: TeamTotals) => number,
  pickOpp: (t: TeamTotals) => number,
  perspective: TeamPerspective,
): Column<AllTeamsRow> {
  const valueFor = (r: AllTeamsRow): number => {
    const t = r.totals;
    const d = paintValidPoints(paintOf(t), perspective);
    const own = safeDiv(100 * pickOwn(t), d ? d.own : t.pts);
    const opp = safeDiv(100 * pickOpp(t), d?.opp ?? t.oppPts);
    return perspectiveValue(own, opp, perspective);
  };
  return {
    key,
    label,
    sortValue: valueFor,
    format: (r) => (perspective === "diff" ? `${formatSigned(valueFor(r), 2)}%` : formatPct100(valueFor(r))),
    higherIsBetter: higherIsBetterForPerspective(true, perspective),
  };
}

function decimalColumn(
  key: string,
  label: string,
  calcOwn: (t: TeamTotals) => number,
  calcOpp: (t: TeamTotals) => number,
  perspective: TeamPerspective,
  digits = 2,
  ownHigherIsBetter = true,
): Column<AllTeamsRow> {
  return numberColumn(
    key,
    label,
    calcOwn,
    calcOpp,
    perspective,
    (v) => formatDecimal(v, digits),
    (v) => formatSigned(v, digits),
    ownHigherIsBetter,
  );
}

function signedColumn(
  key: string,
  label: string,
  calcOwn: (t: TeamTotals) => number,
  calcOpp: (t: TeamTotals) => number,
  perspective: TeamPerspective,
  digits = 2,
): Column<AllTeamsRow> {
  return numberColumn(key, label, calcOwn, calcOpp, perspective, (v) => formatSigned(v, digits), (v) => formatSigned(v, digits));
}

/** ショットチャート座標が無いシーズン向けの「-」固定列（%PAINT2M等）。DESIGN.md参照 */
function unavailableColumn(key: string, label: string): Column<AllTeamsRow> {
  return { key, label, sortValue: () => 0, format: () => "-" };
}

/**
 * ランキング（チーム）の自チーム視点に足す「opp PTS（失点）」。値は opp 視点の PTS と同じ（相手の得点）。少ないほうが上位。
 * 視点の切り替えには出さない（opp・+/- 視点では PTS がすでに失点・得失点差を表すため）
 */
export function buildOppPtsColumn(mode: SeasonDisplayMode): Column<AllTeamsRow> {
  return countColumn("opppts", "opp PTS", (t) => t.oppPts, (t) => t.oppPts, mode, "own", { higherIsBetter: false });
}

export function buildTraditionalColumns(mode: SeasonDisplayMode, perspective: TeamPerspective): Column<AllTeamsRow>[] {
  return [
    {
      key: "min",
      label: "MIN",
      sortValue: (r) => scaledValue(r.totals.min, r.gamesPlayed, mode),
      format: (r) => formatMinutesFromSeconds(Math.round(scaledValue(r.totals.min, r.gamesPlayed, mode) * 60)),
      scalesWithGames: true,
    },
    countColumn("pts", "PTS", (t) => t.pts, (t) => t.oppPts, mode, perspective),
    countColumn("fgm", "FGM", (t) => t.fgm, (t) => t.oppFgm, mode, perspective),
    countColumn("fga", "FGA", (t) => t.fga, (t) => t.oppFga, mode, perspective),
    pctColumn("fgpct", "FG%", (t) => safeDiv(t.fgm, t.fga), (t) => safeDiv(t.oppFgm, t.oppFga), perspective),
    countColumn("2pm", "2PM", (t) => t.fgm - t.tpm, (t) => t.oppFgm - t.oppTpm, mode, perspective),
    countColumn("2pa", "2PA", (t) => t.fga - t.tpa, (t) => t.oppFga - t.oppTpa, mode, perspective),
    pctColumn(
      "2ppct",
      "2P%",
      (t) => safeDiv(t.fgm - t.tpm, t.fga - t.tpa),
      (t) => safeDiv(t.oppFgm - t.oppTpm, t.oppFga - t.oppTpa),
      perspective,
    ),
    countColumn("3pm", "3PM", (t) => t.tpm, (t) => t.oppTpm, mode, perspective),
    countColumn("3pa", "3PA", (t) => t.tpa, (t) => t.oppTpa, mode, perspective),
    pctColumn("3ppct", "3P%", (t) => safeDiv(t.tpm, t.tpa), (t) => safeDiv(t.oppTpm, t.oppTpa), perspective),
    countColumn("ftm", "FTM", (t) => t.ftm, (t) => t.oppFtm, mode, perspective),
    countColumn("fta", "FTA", (t) => t.fta, (t) => t.oppFta, mode, perspective),
    pctColumn("ftpct", "FT%", (t) => safeDiv(t.ftm, t.fta), (t) => safeDiv(t.oppFtm, t.oppFta), perspective),
    countColumn("or", "OR", (t) => t.oreb, (t) => t.oppOreb, mode, perspective),
    countColumn("dr", "DR", (t) => t.dreb, (t) => t.oppDreb, mode, perspective),
    countColumn("tr", "TR", (t) => t.reb, (t) => t.oppOreb + t.oppDreb, mode, perspective),
    countColumn("ast", "AST", (t) => t.ast, (t) => t.oppAst, mode, perspective),
    countColumn("tov", "TOV", (t) => t.tov, (t) => t.oppTov, mode, perspective, { higherIsBetter: false }),
    decimalColumn("asttov", "AST/TOV", (t) => safeDiv(t.ast, t.tov), (t) => safeDiv(t.oppAst, t.oppTov), perspective),
    countColumn("stl", "STL", (t) => t.stl, (t) => t.oppStl, mode, perspective),
    countColumn("blk", "BLK", (t) => t.blk, (t) => t.oppBlk, mode, perspective),
    countColumn("stocks", "STOCKS", (t) => t.stl + t.blk, (t) => t.oppStl + t.oppBlk, mode, perspective),
    countColumn("f", "F", (t) => t.pf, (t) => t.oppPf, mode, perspective, { higherIsBetter: false }),
    countColumn("fd", "FD", (t) => t.fd, (t) => t.oppFd, mode, perspective),
    // 登録区分別のときは、その区分の選手の +/- の合計（plusMinus。opp は相手の同じ区分の選手）。それ以外はチームの得点差
    countColumn("plusminus", "+/-", (t) => t.plusMinus ?? t.pts - t.oppPts, (t) => t.oppPlusMinus ?? t.oppPts - t.pts, mode, perspective, { signed: true }),
  ];
}

export function buildAdvancedColumns(mode: SeasonDisplayMode, perspective: TeamPerspective): Column<AllTeamsRow>[] {
  return [
    pct100Column(
      "tovpct",
      "TOV%",
      (t) => tovPct(t.tov, t.fga, t.fta),
      (t) => tovPct(t.oppTov, t.oppFga, t.oppFta),
      perspective,
      false,
    ),
    pctColumn("ftr", "FTR", (t) => ftRate(t.fta, t.fga), (t) => ftRate(t.oppFta, t.oppFga), perspective),
    pct100Column("orbpct", "OR%", (t) => orbPct(t.oreb, t.oppDreb), (t) => orbPct(t.oppOreb, t.dreb), perspective),
    pctColumn(
      "efg",
      "eFG%",
      (t) => efgPct(t.fgm, t.tpm, t.fga),
      (t) => efgPct(t.oppFgm, t.oppTpm, t.oppFga),
      perspective,
    ),
    pctColumn(
      "ts",
      "TS%",
      (t) => tsPct(t.pts, t.fga, t.fta),
      (t) => tsPct(t.oppPts, t.oppFga, t.oppFta),
      perspective,
    ),
    decimalColumn("pps", "PPS", (t) => safeDiv(t.pts, t.fga), (t) => safeDiv(t.oppPts, t.oppFga), perspective, 2),
    {
      key: "poss",
      label: "POSS",
      sortValue: (r) => scaledValue(r.totals.poss, r.gamesPlayed, mode),
      format: (r) => formatDecimal(scaledValue(r.totals.poss, r.gamesPlayed, mode), mode === "total" ? 0 : 2),
      scalesWithGames: true,
    },
    {
      key: "pace",
      label: "PACE",
      sortValue: (r) => pace(r.totals.poss, r.totals.min),
      format: (r) => formatDecimal(pace(r.totals.poss, r.totals.min)),
    },
    decimalColumn("ortg", "ORtg", (t) => offensiveRating(t.pts, t.poss), (t) => offensiveRating(t.oppPts, t.poss), perspective, 2),
    decimalColumn(
      "drtg",
      "DRtg",
      (t) => offensiveRating(t.oppPts, t.poss),
      (t) => offensiveRating(t.pts, t.poss),
      perspective,
      2,
      false,
    ),
    signedColumn(
      "netrtg",
      "NetRtg",
      (t) => offensiveRating(t.pts, t.poss) - offensiveRating(t.oppPts, t.poss),
      (t) => offensiveRating(t.oppPts, t.poss) - offensiveRating(t.pts, t.poss),
      perspective,
    ),
  ];
}

/**
 * foulSplit=true（表がすべて2026-27以降のシーズン）のとき、ファウルの列はTF・UFOULではなくTF・TF1・TF2・FLAG・DISRにする
 * （DESIGN.md 16-8章・604章。TFはTF1＋TF2の合計）。既定は従来のTF・UFOUL（新旧の合計）
 */
export function buildMiscColumns(
  mode: SeasonDisplayMode,
  perspective: TeamPerspective,
  pointsBreakdownSupported = true,
  foulSplit = false,
): Column<AllTeamsRow>[] {
  const foulColumns: Column<AllTeamsRow>[] = foulSplit
    ? [
        countColumn("tf", "TF", (t) => t.technicalFouls, (t) => t.oppTechnicalFouls, mode, perspective, { higherIsBetter: false }),
        countColumn("tf1", "TF1", (t) => t.technicalFoulsCat1, (t) => t.oppTechnicalFoulsCat1, mode, perspective, { higherIsBetter: false }),
        countColumn("tf2", "TF2", (t) => t.technicalFoulsCat2, (t) => t.oppTechnicalFoulsCat2, mode, perspective, { higherIsBetter: false }),
        countColumn("flag", "FLAG", (t) => t.flagrantFouls, (t) => t.oppFlagrantFouls, mode, perspective, { higherIsBetter: false }),
        countColumn("disr", "DISR", (t) => t.disruptiveFouls, (t) => t.oppDisruptiveFouls, mode, perspective, { higherIsBetter: false }),
      ]
    : [
        countColumn("tf", "TF", (t) => t.technicalFouls, (t) => t.oppTechnicalFouls, mode, perspective, { higherIsBetter: false }),
        countColumn("ufoul", "UFOUL", (t) => t.unsportsmanlikeFouls, (t) => t.oppUnsportsmanlikeFouls, mode, perspective, {
          higherIsBetter: false,
        }),
      ];
  return [
    // 「記録のある試合数」は画面では隠し、md の書き出しにだけ出る（PAINT2・MID2 の列は Scoring に移した。539章）
    ...paintColumns(mode, perspective).filter((c) => c.key === PAINT2_COVERAGE_KEY),
    countColumn("pitp", "PITP", (t) => t.pt2in, (t) => t.oppPt2in, mode, perspective),
    midPtsColumn(mode, perspective),
    countColumn("fbps", "FBPS", (t) => t.fb, (t) => t.oppFb, mode, perspective),
    countColumn("2ndpts", "2ND PTS", (t) => t.pt2nd, (t) => t.oppPt2nd, mode, perspective),
    countColumn("ptsofftov", "PTSOFFTO", (t) => t.pft, (t) => t.oppPft, mode, perspective),
    countColumn("dunk", "DUNK", (t) => t.dunks, (t) => t.oppDunks, mode, perspective),
    ...foulColumns,
    countColumn("dqfoul", "DQFOUL", (t) => t.disqualifyingFouls, (t) => t.oppDisqualifyingFouls, mode, perspective, {
      higherIsBetter: false,
    }),
    countColumn("and1", "AND1", (t) => t.basketCounts, (t) => t.oppBasketCounts, mode, perspective),
    pct100Column("astpct", "AST%", (t) => safeDiv(100 * t.ast, t.fgm), (t) => safeDiv(100 * t.oppAst, t.oppFgm), perspective),
    // ベンチ得点・スタメン得点（チーム詳細のシーズン別成績と同じくMiscの末尾。自チーム/opp/+/-に対応。2026-09-26）。
    // TeamGameLogにだけある値のため、Q別/前後半の表示では「-」
    pointsBreakdownSupported
      ? countColumn("benchPts", "BENCH PTS", (t) => t.benchPoints, (t) => t.oppBenchPoints, mode, perspective)
      : unavailableColumn("benchPts", "BENCH PTS"),
    pointsBreakdownSupported
      ? countColumn("starterPts", "STARTER PTS", (t) => t.starterPoints, (t) => t.oppStarterPoints, mode, perspective)
      : unavailableColumn("starterPts", "STARTER PTS"),
    ...buildFlowColumns(perspective),
  ];
}

/**
 * 最大リード・最大ランの列（Misc の末尾。画面専用。DESIGN.md 362章）。値は試合ごとの最大リード・最大ランの、1試合平均（AVG）とシーズン最大（MAX）。
 * 平均／合計の切り替えには従わない。opp の視点は相手側（最大リード→自チームの最大ビハインド、最大ラン→相手の最大ラン）。
 * 試合の流れの記録が無い試合（1810）は数えない。対象の試合が無い・相手の最大ランを添えていない値は「-」
 */
function buildFlowColumns(perspective: TeamPerspective): Column<AllTeamsRow>[] {
  return (Object.keys(GAME_FLOW_LABELS) as GameFlowKey[]).map((key) => {
    const valueFor = (r: AllTeamsRow) => gameFlowValue(r.totals.flow ?? EMPTY_GAME_FLOW, key, perspective);
    return {
      key,
      label: GAME_FLOW_LABELS[key],
      sortValue: (r) => valueFor(r) ?? Number.NaN,
      format: (r) => formatGameFlow(valueFor(r), key, perspective),
      higherIsBetter: higherIsBetterForPerspective(true, perspective),
    };
  });
}

// %PAINT2M/%PAINT2A/%MID2M/%MID2Aはショットチャート座標（X/Y/AreaCD）由来のため
// 2022-23シーズン以降のみ対応（paintSupported、呼び出し元でseasonから判定）。
// modeは国籍区分別得点（Batch 2）の実数値列（countColumn）にのみ必要。
// classificationSupportedは国籍区分別得点（TeamGameLogにのみ永続化されたシーズン集計値）が
// 算出可能かどうか。Q別/前後半トグル選択時（sumTeamGameBoxTotalsForPeriod経由）は試合単位では
// 算出できないためfalseを渡す（DESIGN.md参照。既定はtrueで既存呼び出し元は無変更のまま動作する）
/** チームの成功数とアシスト付きの数。試合の流れの記録が無い試合（1810）は除いた値 */
export function teamShotMadeSource(t: TeamTotals, opp: boolean): ShotMadeSource {
  // 試合ログの合計以外（リーグ平均など、この項目を持たない合計）は、除く試合が無いものとして読む
  const n = (v: number | undefined) => v ?? 0;
  return opp
    ? {
        made2: t.oppFgm - t.oppTpm - n(t.oppNoFlow2m),
        made3: t.oppTpm - n(t.oppNoFlow3m),
        madeFt: t.oppFtm - n(t.oppNoFlowFtm),
        ast2: t.oppAssisted2m,
        ast3: t.oppAssisted3m,
        astFt: t.oppAssistedFtm,
      }
    : {
        made2: t.fgm - t.tpm - n(t.noFlow2m),
        made3: t.tpm - n(t.noFlow3m),
        madeFt: t.ftm - n(t.noFlowFtm),
        ast2: t.assisted2m,
        ast3: t.assisted3m,
        astFt: t.assistedFtm,
      };
}

/** アシストあり／セルフの割合の列。その種類の成功が0本のときは「-」（試合詳細の列と同じ） */
function selfPctColumn(key: string, label: string, kind: SelfShotKind, side: "ast" | "self", perspective: TeamPerspective): Column<AllTeamsRow> {
  const valueFor = (r: AllTeamsRow): number | null => {
    const part = (opp: boolean) => {
      const sp = selfSplitOf(teamShotMadeSource(r.totals, opp), kind);
      return sp.total > 0 ? selfPct(side === "ast" ? sp.ast : sp.self, sp.total) : null;
    };
    const own = part(false);
    const opp = part(true);
    return perspective === "own" ? own : perspective === "opp" ? opp : own === null || opp === null ? null : own - opp;
  };
  return {
    key,
    label,
    sortValue: (r) => valueFor(r) ?? Number.NaN,
    format: (r) => {
      const v = valueFor(r);
      return v === null ? "-" : perspective === "diff" ? `${formatSigned(v, 2)}%` : formatPct100(v);
    },
    higherIsBetter: higherIsBetterForPerspective(true, perspective),
  };
}

function teamSelfPct(t: TeamTotals, opp: boolean, kind: SelfShotKind, side: "ast" | "self"): number {
  const sp = selfSplitOf(teamShotMadeSource(t, opp), kind);
  return selfPct(side === "ast" ? sp.ast : sp.self, sp.total);
}

/** 全チームスタッツの Scoring の表では、アシストあり／セルフの割合は列でなく Scoring % の帯グラフで見せる */
export function withoutSelfPctColumns<T extends { key: string }>(cols: T[]): T[] {
  const drop = new Set<string>([...SELF_PCT_DEFS.flatMap((d) => [d.astKey, d.selfKey]), "pctptsself"]);
  return cols.filter((c) => !drop.has(c.key));
}

/** SELF2PM・SELF3PM・SELFFTM・ASTFGM・SELFFGM・ASTPTS・SELFPTS。平均は、試合の流れの記録がある試合の数で割る（その試合は合計にも入れない） */
function buildSelfCountColumns(mode: SeasonDisplayMode, perspective: TeamPerspective): Column<AllTeamsRow>[] {
  return SELF_COUNT_DEFS.map(({ key, label, pick }) => {
    const valueFor = (r: AllTeamsRow) => {
      const games = r.gamesPlayed - (r.totals.noFlowGames ?? 0);
      const own = scaledValue(pick(selfCountsOf(teamShotMadeSource(r.totals, false))), games, mode);
      const opp = scaledValue(pick(selfCountsOf(teamShotMadeSource(r.totals, true))), games, mode);
      return perspectiveValue(own, opp, perspective);
    };
    return {
      key,
      label,
      sortValue: valueFor,
      format: (r: AllTeamsRow) => {
        const v = valueFor(r);
        const d = mode === "total" ? 0 : 2;
        return perspective === "diff" ? formatSigned(v, d) : formatDecimal(v, d);
      },
      higherIsBetter: higherIsBetterForPerspective(true, perspective),
      scalesWithGames: true,
    };
  });
}

export function buildScoringColumns(
  mode: SeasonDisplayMode,
  perspective: TeamPerspective,
  paintSupported: boolean,
  classificationSupported = true,
): Column<AllTeamsRow>[] {
  return arrangeScoringInPlace<Column<AllTeamsRow>>([
    // PAINT2・MID2（ショットゾーン。以前は Misc にあった。DESIGN.md 539章）
    ...paintColumns(mode, perspective).filter((c) => c.key !== PAINT2_COVERAGE_KEY),
    // 得点の割合（先頭の4つ＋%PTS2P。ペイント内＋ミッドレンジ＋3P＋FT＝100%。468章）。%PTSMID は %FGAMID2M と同じく、内訳を出せないシーズンは「-」
    pointsShareColumn("pitppct", "%PTSPITP", "pitp", (t) => safeDiv(100 * t.pt2in, t.pts), (t) => safeDiv(100 * t.oppPt2in, t.oppPts), perspective),
    paintSupported
      ? pointsShareColumn("midptspct", "%PTSMID", "mid", (t) => safeDiv(100 * t.mid2m * 2, t.pts), (t) => safeDiv(100 * t.oppMid2m * 2, t.oppPts), perspective)
      : unavailableColumn("midptspct", "%PTSMID"),
    pointsShareColumn("pct3p", "%PTS3P", "p3", (t) => safeDiv(100 * t.tpm * 3, t.pts), (t) => safeDiv(100 * t.oppTpm * 3, t.oppPts), perspective),
    pointsShareColumn("pctft", "%PTSFT", "ft", (t) => safeDiv(100 * t.ftm, t.pts), (t) => safeDiv(100 * t.oppFtm, t.oppPts), perspective),
    pointsShareColumn(
      "pct2p",
      "%PTS2P",
      "p2",
      (t) => safeDiv(100 * (t.fgm - t.tpm) * 2, t.pts),
      (t) => safeDiv(100 * (t.oppFgm - t.oppTpm) * 2, t.oppPts),
      perspective,
    ),
    otherPointsShareColumn("fbppct", "%PTSFBP", (t) => t.fb, (t) => t.oppFb, perspective),
    otherPointsShareColumn("2ndptspct", "%PTS2ND", (t) => t.pt2nd, (t) => t.oppPt2nd, perspective),
    otherPointsShareColumn("ptsofftovpct", "%PTSOFFTO", (t) => t.pft, (t) => t.oppPft, perspective),
    // アシストからの得点（得点の内訳のまとまりとしてMiscから移設。DESIGN.md 140章）
    countColumn("ast2m", "AST2PM", (t) => t.assisted2m, (t) => t.oppAssisted2m, mode, perspective),
    countColumn("ast3m", "AST3PM", (t) => t.assisted3m, (t) => t.oppAssisted3m, mode, perspective),
    countColumn("astftm", "ASTFTM", (t) => t.assistedFtm, (t) => t.oppAssistedFtm, mode, perspective),
    ...buildSelfCountColumns(mode, perspective),
    ...SELF_PCT_DEFS.flatMap((d) => [
      selfPctColumn(d.astKey, d.astLabel, d.kind, "ast", perspective),
      selfPctColumn(d.selfKey, d.selfLabel, d.kind, "self", perspective),
    ]),
    pct100Column(
      "pctptsasted",
      "%PTSAST",
      (t) => safeDiv(100 * (t.assisted2m * 2 + t.assisted3m * 3 + t.assistedFtm), t.pts),
      (t) => safeDiv(100 * (t.oppAssisted2m * 2 + t.oppAssisted3m * 3 + t.oppAssistedFtm), t.oppPts),
      perspective,
    ),
    selfPctColumn("pctptsself", "%PTSSELF", "pts", "self", perspective),
    // 総得点に占めるベンチ得点・スタメン得点の割合（チーム詳細のシーズン別成績と同じくScoring。2026-09-26）
    classificationSupported
      ? pct100Column(
          "pctbenchpts",
          "%PTSBENCH",
          (t) => safeDiv(100 * t.benchPoints, t.benchPoints + t.starterPoints),
          (t) => safeDiv(100 * t.oppBenchPoints, t.oppBenchPoints + t.oppStarterPoints),
          perspective,
        )
      : unavailableColumn("pctbenchpts", "%PTSBENCH"),
    classificationSupported
      ? pct100Column(
          "pctstarterpts",
          "%PTSSTARTER",
          (t) => safeDiv(100 * t.starterPoints, t.benchPoints + t.starterPoints),
          (t) => safeDiv(100 * t.oppStarterPoints, t.oppBenchPoints + t.oppStarterPoints),
          perspective,
        )
      : unavailableColumn("pctstarterpts", "%PTSSTARTER"),
    // 登録区分別得点（日本人/外国籍・帰化・アジアの2分割）。実数値＋総得点に占める割合(%)を追加する
    classificationSupported
      ? countColumn("japanesePts3", "日本人 PTS", (t) => t.japanesePoints, (t) => t.oppJapanesePoints, mode, perspective)
      : unavailableColumn("japanesePts3", "日本人 PTS"),
    classificationSupported
      ? countColumn(
          "internationalPts3",
          "外国籍・帰化・アジア PTS",
          (t) => t.internationalPoints,
          (t) => t.oppInternationalPoints,
          mode,
          perspective,
        )
      : unavailableColumn("internationalPts3", "外国籍・帰化・アジア PTS"),
    classificationSupported
      ? pct100Column(
          "pctjapanese3",
          "%PTS日本人",
          (t) => safeDiv(100 * t.japanesePoints, t.pts),
          (t) => safeDiv(100 * t.oppJapanesePoints, t.oppPts),
          perspective,
        )
      : unavailableColumn("pctjapanese3", "%PTS日本人"),
    classificationSupported
      ? pct100Column(
          "pctinternational3",
          "%PTS外国籍・帰化・アジア",
          (t) => safeDiv(100 * t.internationalPoints, t.pts),
          (t) => safeDiv(100 * t.oppInternationalPoints, t.oppPts),
          perspective,
        )
      : unavailableColumn("pctinternational3", "%PTS外国籍・帰化・アジア"),
    // ここから下は「自チーム/相手チームの全FGAに対する割合」（シュート選択構成比）。
    // 上記PITP%等（総得点に対する割合）とは分母が異なる別系統の指標
    pct100Column("pct3pm", "%FGM3P", (t) => safeDiv(100 * t.tpm, t.fgm), (t) => safeDiv(100 * t.oppTpm, t.oppFgm), perspective),
    pct100Column("pct3pa", "%FGA3P", (t) => safeDiv(100 * t.tpa, t.fga), (t) => safeDiv(100 * t.oppTpa, t.oppFga), perspective),
    pct100Column(
      "pct2pm",
      "%FGM2P",
      (t) => safeDiv(100 * (t.fgm - t.tpm), t.fgm),
      (t) => safeDiv(100 * (t.oppFgm - t.oppTpm), t.oppFgm),
      perspective,
    ),
    pct100Column(
      "pct2pa",
      "%FGA2P",
      (t) => safeDiv(100 * (t.fga - t.tpa), t.fga),
      (t) => safeDiv(100 * (t.oppFga - t.oppTpa), t.oppFga),
      perspective,
    ),
    paintSupported
      ? pct100Column(
          "pctpaint2m",
          "%FGAPAINT2M",
          (t) => safeDiv(100 * t.paint2m, t.fga),
          (t) => safeDiv(100 * t.oppPaint2m, t.oppFga),
          perspective,
        )
      : unavailableColumn("pctpaint2m", "%FGAPAINT2M"),
    paintSupported
      ? pct100Column(
          "pctpaint2a",
          "%FGAPAINT2",
          (t) => safeDiv(100 * t.paint2a, t.fga),
          (t) => safeDiv(100 * t.oppPaint2a, t.oppFga),
          perspective,
        )
      : unavailableColumn("pctpaint2a", "%FGAPAINT2"),
    paintSupported
      ? pct100Column(
          "pctmid2m",
          "%FGAMID2M",
          (t) => safeDiv(100 * t.mid2m, t.fga),
          (t) => safeDiv(100 * t.oppMid2m, t.oppFga),
          perspective,
        )
      : unavailableColumn("pctmid2m", "%FGAMID2M"),
    paintSupported
      ? pct100Column(
          "pctmid2a",
          "%FGAMID2",
          (t) => safeDiv(100 * t.mid2a, t.fga),
          (t) => safeDiv(100 * t.oppMid2a, t.oppFga),
          perspective,
        )
      : unavailableColumn("pctmid2a", "%FGAMID2"),
  ], "team");
}

// --- ランキング（チーム・シーズン成績）に、比較ページの項目をそろえて足す列（DESIGN.md 405章） ---

/** 値が無いことを示す数（表は「-」、順位は付けない） */
const NO_VALUE = Number.NaN;

/** Traditional の BSR（相手のBLK＝自チームのシュートが止められた数）。少ないほど良い */
export function buildBsrColumn(mode: SeasonDisplayMode, perspective: TeamPerspective): Column<AllTeamsRow> {
  return countColumn("bsr", "BSR", (t) => t.oppBlk, (t) => t.blk, mode, perspective, { higherIsBetter: false });
}

/** チームの EFF の合計（シーズン成績の式。BSR・TF は相手側の値を使う）。opp が true なら相手側の EFF */
function teamEffOf(t: TeamTotals, opp: boolean, seasonStartYear: number): number {
  const pick = (own: number, against: number) => (opp ? against : own);
  return effFormula(
    seasonStartYear,
    {
      pts: pick(t.pts, t.oppPts),
      ast: pick(t.ast, t.oppAst),
      blk: pick(t.blk, t.oppBlk),
      stl: pick(t.stl, t.oppStl),
      reb: opp ? t.oppOreb + t.oppDreb : t.reb,
      tov: pick(t.tov, t.oppTov),
      pf: pick(t.pf, t.oppPf),
      fgm: pick(t.fgm, t.oppFgm),
      fga: pick(t.fga, t.oppFga),
      ftm: pick(t.ftm, t.oppFtm),
      fta: pick(t.fta, t.oppFta),
      foulsDrawn: pick(t.fd, t.oppFd),
      blockedAgainst: pick(t.oppBlk, t.blk),
      technicalFouls: pick(t.technicalFouls, t.oppTechnicalFouls),
    },
    1,
  );
}

/** Traditional の EFF（シチュエーション別成績・比較と同じ式の、合計を試合数で割った値） */
export function buildEffColumn(mode: SeasonDisplayMode, perspective: TeamPerspective, seasonStartYear: number): Column<AllTeamsRow> {
  return countColumn("eff", "EFF", (t) => teamEffOf(t, false, seasonStartYear), (t) => teamEffOf(t, true, seasonStartYear), mode, perspective);
}

/** Misc の OFF FOUL・CHARGE（値はチームのピリオド別の索引から。索引に無いときは NaN＝「-」）。OFF FOUL は少ないほど良い */
export function buildOffFoulChargeColumns(mode: SeasonDisplayMode, perspective: TeamPerspective): Column<AllTeamsRow>[] {
  return [
    countColumn("offfoul", "OFF FOUL", (t) => t.offFoul, (t) => t.oppOffFoul, mode, perspective, { higherIsBetter: false }),
    countColumn("charge", "CHARGE", (t) => t.charge, (t) => t.oppCharge, mode, perspective),
  ];
}

/**
 * Misc の LIVETOV・DEADTOV・LIVE TOV%・DEAD TOV%（比較ページと同じ並び・同じ値。スポーツナビの記録がある試合の合計）。記録が無い・読めないときは「-」。
 * DEADTOV と、区間の LIVETOV は、呼び出し側が withTovBalls（tovBalls.ts）で入れた値
 */
export function buildLiveDeadTovColumns(mode: SeasonDisplayMode, perspective: TeamPerspective): Column<AllTeamsRow>[] {
  type Pick = (t: TeamTotals) => number;
  const kinds: { key: string; label: string; own: Pick; opp: Pick }[] = [
    { key: "livetov", label: "LIVETOV", own: (t) => (t.tovRecordGames > 0 ? t.liveTov : NO_VALUE), opp: (t) => (t.tovRecordGames > 0 ? t.oppLiveTov : NO_VALUE) },
    { key: "deadtov", label: "DEADTOV", own: (t) => (t.deadTovRecordGames > 0 ? t.deadTov : NO_VALUE), opp: (t) => (t.deadTovRecordGames > 0 ? t.oppDeadTov : NO_VALUE) },
  ];
  const part = (n: number, tov: number, fga: number, fta: number) => (Number.isNaN(n) ? NO_VALUE : tovPartPct(n, tov, fga, fta));
  const pctLabel = { livetov: "LIVE TOV%", deadtov: "DEAD TOV%" } as Record<string, string>;
  return [
    ...kinds.map((k) => countColumn(k.key, k.label, k.own, k.opp, mode, perspective, { higherIsBetter: false })),
    ...kinds.map((k) =>
      pct100Column(
        `${k.key}pct`,
        pctLabel[k.key]!,
        (t) => part(k.own(t), t.tov, t.fga, t.fta),
        (t) => part(k.opp(t), t.oppTov, t.oppFga, t.oppFta),
        perspective,
        false,
      ),
    ),
  ];
}

/** Misc の列の AST% の右に LIVETOV など4列を足す（ランキング・全チームスタッツ・図解で共通。ほかの表は buildMiscColumns のまま） */
export function withLiveDeadTovColumns(columns: Column<AllTeamsRow>[], mode: SeasonDisplayMode, perspective: TeamPerspective): Column<AllTeamsRow>[] {
  const at = columns.findIndex((c) => c.key === "astpct") + 1;
  return [...columns.slice(0, at), ...buildLiveDeadTovColumns(mode, perspective), ...columns.slice(at)];
}

/** Misc の登録区分別の得点（日本人・外国籍・帰化・アジア・外国籍・帰化・アジアの合計）。区分を分けて記録していないシーズンは「-」 */
export function buildClassPointColumns(mode: SeasonDisplayMode, perspective: TeamPerspective, supported: boolean): Column<AllTeamsRow>[] {
  const n = (v: number) => (supported ? v : NO_VALUE);
  return [
    countColumn("japanesePts3", "日本人 PTS", (t) => n(t.japanesePoints), (t) => n(t.oppJapanesePoints), mode, perspective),
    countColumn("internationalPts3", "外国籍・帰化・アジア PTS", (t) => n(t.internationalPoints), (t) => n(t.oppInternationalPoints), mode, perspective),
    countColumn("foreignPts3", "外国籍 PTS", (t) => n(t.foreignPoints), (t) => n(t.oppForeignPoints), mode, perspective),
    countColumn("naturalizedAsiaPts3", "帰化・アジア特別枠 PTS", (t) => n(t.naturalizedAsiaPoints), (t) => n(t.oppNaturalizedAsiaPoints), mode, perspective),
  ];
}

/** Scoring の外国籍・帰化とアジア特別枠の得点の割合（総得点に占める割合） */
export function buildSplitClassPointShareColumns(perspective: TeamPerspective, supported: boolean): Column<AllTeamsRow>[] {
  const n = (v: number) => (supported ? v : NO_VALUE);
  return [
    pct100Column("pctforeign3", "%PTS外国籍", (t) => n(safeDiv(100 * t.foreignPoints, t.pts)), (t) => n(safeDiv(100 * t.oppForeignPoints, t.oppPts)), perspective),
    pct100Column(
      "pctnaturalizedAsia3",
      "%PTS帰化・アジア特別枠",
      (t) => n(safeDiv(100 * t.naturalizedAsiaPoints, t.pts)),
      (t) => n(safeDiv(100 * t.oppNaturalizedAsiaPoints, t.oppPts)),
      perspective,
    ),
  ];
}

/**
 * 試投の構成比のうち、ペイント外の試投の割合（%FGAOPA。チーム詳細のシーズン別成績の %FGAOPA と同じ式）を、試合ログの合計（TeamTotals）から出す
 * （比較ページ・比較タブの条件つきの値用。全チームスタッツには無い項目）。
 * 得点の割合（%PTSPITP・%PTSMID・%PTS3P・%PTSFT・%PTS2P）は buildScoringColumns に移した（468章。旧 %PoutP は %PTSMID にまとめた）。
 * ペイント内の試投の割合は %FGAPAINT2 と同じ値なので、ここには置かない（DESIGN.md 236章）
 */
export function buildPointsShareColumns(perspective: TeamPerspective): Column<AllTeamsRow>[] {
  return [
    pct100Column(
      "pctopa",
      "%FGAOPA",
      (t) => safeDiv(100 * (t.fga - t.paint2a), t.fga),
      (t) => safeDiv(100 * (t.oppFga - t.oppPaint2a), t.oppFga),
      perspective,
    ),
  ];
}

export const DEFAULT_SORT_KEY: Record<BoxscoreTabKey, string> = {
  traditional: "pts",
  advanced: "netrtg",
  misc: "pitp",
  scoring: "pitppct",
};
