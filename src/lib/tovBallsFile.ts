// ライブボール／デッドボールのターンオーバーの、試合×チーム×区間ごとの数（data/parts/tov-balls/{season}.json.gz）の形と置き場所。
// 元はスポーツナビの記録（data/{season}/yahoo/）で、公開用のビルドと確認用サーバー（vite.config.ts）が作る（scripts/lib/tovBallsBuild.ts）。
// data/ には書かないので、導出データの仕分け・保存キーに関係しない。画面（src/lib/tovBalls.ts）とビルドの両方が読むので、ここには画面の部品を import しない
export const TOV_BALLS_VERSION = 1;

/** 区間の並び（shared/periodIndex.ts の PERIOD_ATOMS と同じ: 1Q・2Q・3Q・4Q・延長・クラッチタイム） */
export const TOV_BALL_ATOMS = ["q1", "q2", "q3", "q4", "ot", "clutch"] as const;

/** 1チーム分。区間ごとの [ライブ, デッド, 分類不能] を TOV_BALL_ATOMS の順に並べた18個の数（クラッチタイムは試合全体に足さない） */
export type TovBallRow = number[];

export interface TovBallsFile {
  version: number;
  season: string;
  /** scheduleKey → [ホーム, アウェー]。スポーツナビの記録が無い試合は入れない */
  games: Record<string, [TovBallRow, TovBallRow]>;
}

export const tovBallsPath = (season: string): string => `parts/tov-balls/${season}.json`;
