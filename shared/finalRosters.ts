// data/final-rosters.json: シーズンの最終戦が終わった夜の名簿（今の名簿 current-roster をリーグごとに写して固定したもの。DESIGN.md 547-2章）。
// 夜間実行の scripts/freeze-final-roster.ts が書き、画面（図解の年齢分布の「退団した選手」）が読む。集計は読まない（保存キーの対象外のファイル）
import type { Category } from "./types.ts";

export interface FinalRosterEntry {
  /** 写した夜（日本時間の YYYY-MM-DD） */
  frozenAt: string;
  /** 写したときの、そのリーグの最後の試合の日（日本時間の YYYY-MM-DD）。これより新しい試合が載ったら写し直す */
  lastGameDate: string;
  players: { playerId: string; teamId: string }[];
}

export interface FinalRostersFile {
  /** シーズン → リーグ → 固定した名簿 */
  seasons: Record<string, Partial<Record<Category, FinalRosterEntry>>>;
}
