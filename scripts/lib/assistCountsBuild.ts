// アシストペアの「アシスト数」のファイル（形は src/lib/assistCountsFile.ts）を、試合の生データから作る。
// 数え方は個人詳細「誰へのアシストが多いか」と同じ関数（src/lib/assistDistribution.ts。1回のアシスト＝1回。相手が見つからないアシストは組にならないので入らない）。
// 呼ぶのは vite.config.ts（公開用のビルドと確認用サーバー）と検証だけで、導出データの作成（scripts/build-data.ts）からは読まれない＝保存キーの対象外
import { countAssistDistribution } from "../../src/lib/assistDistribution.ts";
import { ASSIST_COUNTS_VERSION, type AssistCountsFile } from "../../src/lib/assistCountsFile.ts";
import { readAllGames } from "./storage.ts";

export async function buildAssistCounts(season: string, league: "premier" | "one"): Promise<AssistCountsFile> {
  const games = (await readAllGames(season, league))
    .filter((g) => g.gameEndedFlg && (g.raw.PlayByPlays?.length ?? 0) > 0)
    .sort((a, b) => Number(a.scheduleKey) - Number(b.scheduleKey));
  const keys: string[] = [];
  const players: string[] = [];
  const index = new Map<string, number>();
  const no = (id: string) => {
    let i = index.get(id);
    if (i === undefined) {
      i = players.push(id) - 1;
      index.set(id, i);
    }
    return i;
  };
  const rows: AssistCountsFile["rows"] = { game: [], assister: [], scorer: [], n: [], ft: [] };
  for (const game of games) {
    const g = keys.push(String(game.scheduleKey)) - 1;
    for (const [assister, d] of countAssistDistribution(game.raw.PlayByPlays)) {
      for (const [scorer, n] of d.byScorer) {
        rows.game.push(g);
        rows.assister.push(no(assister));
        rows.scorer.push(no(scorer));
        rows.n.push(n);
        rows.ft.push(d.ftByScorer.get(scorer) ?? 0);
      }
    }
  }
  return { version: ASSIST_COUNTS_VERSION, season, league, keys, players, rows };
}
