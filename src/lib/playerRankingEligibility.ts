// ランキングページ選手版の掲載基準（DESIGN.md参照、2026-09）。
//
// 基本ルール: 所属チーム試合数の85%以上に出場した選手のみを対象とする
// （statDefs.tsのfilterPlayersByGamesPlayedRatio・MIN_GAMES_PLAYED_RATIO_FOR_RANKINGをそのまま
// 再利用）。3P%・FT%・FG%・2P%はこれに加えて「1試合あたりの試投/成功数」の最低ラインを
// 併用する（極端に試投数が少ない選手が異常値で上位に出るのを防ぐ）。2026-10-18: FG%・2P% は試投数でなく成功数の基準にそろえた（下の注）。eFG%・TS%はこの追加基準を
// 設けず、85%出場のみで足りるとした（PTS/FGA/FTAという総合的な母数のため、他の個別シュート
// 系%より小サンプルの影響を受けにくいと判断）。EFF・Usage%・FTR・PER・PPS・PPPのような
// レーティング系スタッツも85%出場ルールのみに統合し、旧来のminMinutesForRanking
// （PERのみ設定されていた絶対分数の足切り）は廃止した。
//
// 追加基準のデフォルト値は、2025-26シーズンの85%出場ルール適用後の母集団（191名）における
// 試投/成功数の分布を確認した上で決定した（tpPct: 1試合平均3P成功1.5本以上→対象49名、
// fgPct: 1試合平均FGA3.0本以上→対象160名、twoPct: 1試合平均2PA2.0本以上→対象122名、
// ftPct: 1試合平均FT成功1.0本以上→対象89名。掲載基準を厳しくしすぎず、極端な小サンプルだけを
// 除く水準を狙った）

import type { PlayerSummary, TeamSummary } from "../../shared/types";
import type { SeasonGameTypeFilter } from "../../shared/gameType";
import { MIN_GAMES_PLAYED_RATIO_FOR_RANKING, filterPlayersByGamesPlayedRatio } from "./statDefs";
import { safeDiv } from "../../shared/formulas";
import { matchesGamesPlayedRatioRange } from "./gamesPlayedRatio";

export { MIN_GAMES_PLAYED_RATIO_FOR_RANKING };

/** 追加の基準の判定に使う合計（シーズン全体なら PlayerSummary、期間・場面を選んだときは選んだ試合の合計） */
export interface ExtraRuleBasis {
  gamesPlayed: number;
  totals: { fgm: number; tpm: number; ftm: number };
}

export interface ExtraEligibilityRule {
  /** スライダーのラベル（例: "3P成功数"） */
  label: string;
  /** スライダー値の単位表記（例: "本/試合"） */
  unit: string;
  defaultValue: number;
  min: number;
  max: number;
  step: number;
  /** 合計から1試合あたりの値を求める。期間・場面を選ばないときはシーズン全体の値、選んだときは選んだ試合だけの値を渡す（meetsExtraRule） */
  perGameValue: (p: ExtraRuleBasis) => number;
}

export const EXTRA_ELIGIBILITY_RULES: Partial<Record<string, ExtraEligibilityRule>> = {
  tpPct: {
    label: "3PM",
    unit: "本/試合",
    defaultValue: 1.5,
    min: 0,
    max: 4,
    step: 0.1,
    perGameValue: (p) => safeDiv(p.totals.tpm, p.gamesPlayed),
  },
  ftPct: {
    label: "FTM",
    unit: "本/試合",
    defaultValue: 1.0,
    min: 0,
    max: 4,
    step: 0.1,
    perGameValue: (p) => safeDiv(p.totals.ftm, p.gamesPlayed),
  },
  // FG%・2P% は成功数の基準（2026-10-18 ユーザー決定。公式の3P%・FT%〔1試合平均の成功数〕にならったこのサイトの決まり。以前は FGA 3.0・2PA 2.0）。
  // 2025-26 の対象191名で、FGM 1.5以上＝141名（以前の FGA 3.0以上は160名）、2PM 1.0以上＝120名（以前の 2PA 2.0以上は122名）。2026-11-24 に 2PM の下限の最初の値を 1.0 から 1.5 に変えた（473章）
  fgPct: {
    label: "FGM",
    unit: "本/試合",
    defaultValue: 1.5,
    min: 0,
    max: 6,
    step: 0.5,
    perGameValue: (p) => safeDiv(p.totals.fgm, p.gamesPlayed),
  },
  twoPct: {
    label: "2PM",
    unit: "本/試合",
    defaultValue: 1.5,
    min: 0,
    max: 5,
    step: 0.5,
    perGameValue: (p) => safeDiv(p.totals.fgm - p.totals.tpm, p.gamesPlayed),
  },
};

/** ボックススコア列キー（SEASON_TRADITIONAL_COLUMNS等、小文字。例: "fgpct"）→掲載基準
 * （EXTRA_ELIGIBILITY_RULES、statDefs.ts由来のキャメルケース。例: "fgPct"）キーの対応 */
const BOX_KEY_TO_EXTRA_RULE_KEY: Record<string, string> = {
  fgpct: "fgPct",
  "2ppct": "twoPct",
  "3ppct": "tpPct",
  ftpct: "ftPct",
};
export function extraRuleKey(statKey: string): string {
  return BOX_KEY_TO_EXTRA_RULE_KEY[statKey] ?? statKey;
}

/**
 * 項目ごとの追加の基準を、選んだ試合だけの1試合平均で判定するか（ランキングと図解の順位で共通）。
 * 対象期間・場面を選んだときと、ポストシーズンだけを選んだとき。それ以外（レギュラーシーズン・合算で何も選ばない）はレギュラーシーズン全体の値
 */
export function extraRuleUsesSelectedGames(s: { filterActive: boolean; gameType: SeasonGameTypeFilter }): boolean {
  return s.filterActive || s.gameType === "playoff";
}

/** 項目ごとの追加の基準（1試合平均の成功数の下限・上限）を、渡した合計で満たすか。基準の無い項目は常に満たす */
export function meetsExtraRule(basis: ExtraRuleBasis, statKey: string, min: number, max?: number): boolean {
  const rule = EXTRA_ELIGIBILITY_RULES[statKey];
  if (!rule) return true;
  const v = rule.perGameValue(basis);
  return v >= min && (max === undefined || v <= max);
}

/**
 * 「達成可能」の掲載基準（ランキングの「85%以上達成可能」）: （今の出場試合数＋チームの残り試合数）÷ チームの全試合数 が minRatio 以上。
 * チームの全試合数は、今までの試合数（スタッツのある試合）に残り試合数を足したもの。残り試合が無い（終わったシーズン）と、
 * 今の掲載基準（出場試合数÷チームの試合数が minRatio 以上）と同じ結果になる。残り試合数が分からないチームは0として扱う
 */
/** 「達成可能」の判定の式（出場率は 0〜1。残り試合数が分からないチームは 0）。図解・全選手スタッツ・チーム内リーダーもこの式を使う（achievableGames.ts） */
export function isAchievable(gamesPlayed: number, teamGames: number, remaining: number, minRatio: number): boolean {
  if (teamGames <= 0) return false;
  return (gamesPlayed + remaining) / (teamGames + remaining) >= minRatio;
}

export function filterAchievablePlayers<T extends { teamId: string; gamesPlayed: number }>(
  players: T[],
  teams: Pick<TeamSummary, "teamId" | "gamesPlayed">[],
  remainingByTeam: ReadonlyMap<string, number>,
  minRatio: number,
): T[] {
  const teamGamesById = new Map(teams.map((t) => [t.teamId, t.gamesPlayed]));
  return players.filter((p) => {
    const teamGames = teamGamesById.get(p.teamId);
    if (teamGames === undefined) return false;
    return isAchievable(p.gamesPlayed, teamGames, remainingByTeam.get(p.teamId) ?? 0, minRatio);
  });
}

/**
 * 出場率（gamesRatio＝下限、gamesRatioMax＝上限。0〜1。上限は省略で上限なし）とスタッツ固有の追加基準（statKeyに応じてEXTRA_ELIGIBILITY_RULESから
 * 引く。extraThresholdはスライダーで動かした現在値）を両方満たす選手だけを残す。
 * remainingByTeam を渡すと、出場率の範囲に加えて「85%以上達成可能」（残り試合に全部出れば85%以上。基準は動かない）も条件にする（matchesGamesPlayedRatioRange。DESIGN.md 476章）
 */
export function filterEligiblePlayers(
  players: PlayerSummary[],
  teams: Pick<TeamSummary, "teamId" | "gamesPlayed">[],
  gamesRatio: number,
  statKey: string,
  extraThreshold: number,
  remainingByTeam?: ReadonlyMap<string, number>,
  gamesRatioMax = 1,
  /** 追加の基準の上限（詳細フィルタの基準の行の「以下」。省略は上限なし） */
  extraMax?: number,
): PlayerSummary[] {
  const teamGamesById = new Map(teams.map((t) => [t.teamId, t.gamesPlayed]));
  const lo = Math.round(gamesRatio * 100);
  const hi = Math.round(gamesRatioMax * 100);
  const base = players.filter((p) =>
    matchesGamesPlayedRatioRange(p.gamesPlayed, teamGamesById.get(p.teamId), lo, hi, remainingByTeam ? remainingByTeam.get(p.teamId) ?? 0 : undefined),
  );
  return base.filter((p) => meetsExtraRule(p, statKey, extraThreshold, extraMax));
}

/**
 * シュートタイプ・エリア別の成功率（キーが「…_2ppct」「…_3ppct」）の最低試投数: その期間の「チームの試合数の半分以上」（端数は切り上げ。
 * 60試合なら30本、5試合なら3本）。届かない選手には順位を付けない。チームには最低ラインを付けない。FG%・2P%・3P%・FT% は上の追加基準のまま
 */
export function shotPctMinAttempts(teamGames: number, factor = SHOT_PCT_MIN_ATTEMPTS_FACTOR): number {
  return Math.ceil(teamGames * factor);
}

/** 最低試投数の最初の基準: チームの試合数の半分（詳細フィルタの基準の行の最初の値。倍率で持つ） */
export const SHOT_PCT_MIN_ATTEMPTS_FACTOR = 0.5;

/** シュートタイプ・エリア別の成功率の項目なら、その選手の試投数（それ以外の項目は null＝この基準の対象外） */
export function shotPctAttemptsOf(p: PlayerSummary, statKey: string): number | null {
  const m = /^(.+)_([23])ppct$/.exec(statKey);
  if (!m) return null;
  return p.shotTypes?.[m[1]!]?.[m[2] === "2" ? "twoPoint" : "threePoint"]?.attempted ?? 0;
}

/**
 * 上の最低試投数を満たす選手だけを残す（対象外の項目は何もしない。チームの試合数が分からない選手は残さない）。
 * minFactor＝下限（チームの試合数に掛ける倍率。0は基準なし）、maxFactor＝上限（省略は上限なし）
 */
export function filterShotPctMinAttempts(
  players: PlayerSummary[],
  teams: Pick<TeamSummary, "teamId" | "gamesPlayed">[],
  statKey: string,
  minFactor = SHOT_PCT_MIN_ATTEMPTS_FACTOR,
  maxFactor?: number,
): PlayerSummary[] {
  if (!/_[23]ppct$/.test(statKey)) return players;
  const games = new Map(teams.map((t) => [t.teamId, t.gamesPlayed]));
  return players.filter((p) => {
    const g = games.get(p.teamId);
    const a = shotPctAttemptsOf(p, statKey);
    return g !== undefined && a !== null && a >= shotPctMinAttempts(g, minFactor) && (maxFactor === undefined || a <= Math.floor(g * maxFactor));
  });
}
