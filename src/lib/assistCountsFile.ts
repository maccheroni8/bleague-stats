// アシストペアの「アシスト数」（1回のアシスト＝1回。フリースローが2本入っても1回）を、試合ごと・組ごとに数えたファイル（data/parts/assist-counts/{season}.json.gz。B.ONE は data/one/parts/…）の形と置き場所。
// 元は試合の生データで、公開用のビルドと確認用サーバー（vite.config.ts）が毎回作る（scripts/lib/assistCountsBuild.ts）。導出データの assist-pairs は成功した本数（得点）だけを持ち、アシストの回数を正確に出せないため。
// data/ には書かないので、導出データの仕分け・保存キーに関係しない。画面とビルドの両方が読むので、ここには画面の部品を import しない
export const ASSIST_COUNTS_VERSION = 1;

export interface AssistCountsFile {
  version: number;
  season: string;
  league: "premier" | "one";
  /** 試合番号（プレーバイプレーのある試合だけ） */
  keys: string[];
  players: string[];
  /** 1行 = 1試合×1組（アシストした選手 → 得点した選手）。game は keys、assister・scorer は players の番号。n＝アシスト数、ft＝そのうちフリースローにつながった数 */
  rows: { game: number[]; assister: number[]; scorer: number[]; n: number[]; ft: number[] };
}

export const assistCountsPath = (season: string, league: "premier" | "one"): string => `${league === "one" ? "one/" : ""}parts/assist-counts/${season}.json`;
