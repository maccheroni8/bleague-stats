// 個人の通算記録の「平均」（ランキング > 個人 > 通算記録）の元になる、選手ごとの通算の合計のファイル（data/parts/career-totals.json.gz。B.ONE は data/one/parts/…）の形と置き場所。
// 元は選手ごとの試合ログ（data/{season}/player-games/）で、公開用のビルドと確認用サーバー（vite.config.ts）が毎回作る（scripts/lib/careerTotalsBuild.ts）。
// data/ には書かないので、導出データの仕分け・保存キーに関係しない。画面とビルドの両方が読むので、ここには画面の部品を import しない
import type { LeaguePlayerInfo } from "../../shared/types.ts";

export const CAREER_TOTALS_VERSION = 1;

/** 試合ログの合計のうち、ファイルに持つもの（どれも整数。minSec は出場時間の秒）。2P は FG から3P を引いて出す */
export const CAREER_TOTAL_COLUMNS = [
  "games", "minSec", "pts", "fgm", "fga", "tpm", "tpa", "ftm", "fta", "oreb", "dreb", "reb", "ast", "tov", "stl", "blk", "pf", "foulsDrawn",
  "blockedAgainst", "plusMinus", "fbps", "pitp", "secondChancePts", "ptsOffTov", "dunks",
] as const;
export type CareerTotalColumn = (typeof CAREER_TOTAL_COLUMNS)[number];
export type CareerSums = Record<CareerTotalColumn, number>;

/** 試合の日の登録区分（行の番号）。unknown は登録区分の分からない試合（区分を選ばないときだけ数える） */
export const CAREER_CLASSES = ["jp", "foreign", "naturalized", "asia", "unknown"] as const;
export type CareerClass = (typeof CAREER_CLASSES)[number];

export interface CareerTotalsFile {
  version: number;
  league: "premier" | "one";
  /** 選手ID・表示用の情報・現役か。行の player はこの並びの番号 */
  players: { id: string; info: LeaguePlayerInfo; active: boolean }[];
  /** 行＝選手 × 登録区分 × 試合区分（0＝レギュラー・1＝ポスト）× 会場（0＝アウェイ・1＝ホーム） */
  rows: { player: number[]; cls: number[]; playoff: number[]; home: number[] };
  sums: Record<CareerTotalColumn, number[]>;
}

export const careerTotalsPath = (league: "premier" | "one"): string => `${league === "one" ? "one/" : ""}parts/career-totals.json`;

/**
 * 平均に載せる出場試合数の下限（つまみの範囲・刻み・最初の値）。ホーム・アウェイはその会場の試合数で数えるので、最初の値だけ半分にする。
 * 最初の値は条件ごとにすべて違う（レギュラーと合算は同じ）ので、URL の値は条件を変えたときに読み直される
 */
export interface CareerMinRange {
  min: number;
  max: number;
  step: number;
  initial: number;
}
export function careerMinRange(gameType: "regular" | "playoff" | "both", venue: "total" | "home" | "away"): CareerMinRange {
  const base = gameType === "playoff" ? { min: 5, max: 30, step: 5, initial: 10 } : { min: 10, max: 300, step: 10, initial: 120 };
  return venue === "total" ? base : { ...base, initial: base.initial / 2 };
}
