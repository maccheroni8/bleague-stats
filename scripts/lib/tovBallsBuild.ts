// ライブボール／デッドボールのターンオーバーの、試合×チーム×区間ごとの数（形は src/lib/tovBallsFile.ts）を、試合の生データとスポーツナビの記録から作る。
// 呼ぶのは vite.config.ts（公開用のビルドと確認用サーバー）と検証だけで、導出データの作成（scripts/build-data.ts）からは読まれない＝保存キーの対象外。
// 数え方は比較ページ・試合詳細と同じ: ライブ／デッドはスポーツナビの記録の種類、チームのターンオーバー（24秒など）も含める。分類不能はどちらにも入れない
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { judgeClutch } from "../../shared/clutchTime.ts";
import type { PlayByPlayEvent, StoredGame, YahooGamePbp } from "../../shared/types.ts";
import { TOV_BALL_ATOMS, TOV_BALLS_VERSION, type TovBallRow, type TovBallsFile } from "../../src/lib/tovBallsFile.ts";
import { DATA_DIR, readAllGames, readJson } from "./storage.ts";

type Turnover = YahooGamePbp["turnovers"][number];
const CLUTCH = TOV_BALL_ATOMS.indexOf("clutch");
const kindOf = (t: Turnover) => (t.ballType === "live" ? 0 : t.ballType === "dead" ? 1 : 2);

/** スポーツナビの記録がある収録シーズン（B.PREMIER だけ） */
export function tovBallSeasons(dataDir = DATA_DIR): string[] {
  return readdirSync(dataDir)
    .filter((d) => /^\d{4}-\d{2}$/.test(d) && existsSync(path.join(dataDir, d, "yahoo")))
    .sort();
}

/**
 * クラッチタイムのターンオーバー。クラッチタイムかどうかは公式のプレーバイプレーの判定（プレーの直前の点差）を使い、
 * 公式のターンオーバーとスポーツナビの記録を、チーム・ピリオド・残り時間（・選手）で結び付ける。結び付かないものは数えない
 */
function clutchTurnovers(game: StoredGame, turnovers: readonly Turnover[]): Turnover[] {
  const judged = judgeClutch(game.raw.PlayByPlays, game.homeTeam.id, game.homeScore, game.awayScore);
  if (!judged.ok) return [];
  const used = new Set<Turnover>();
  const out: Turnover[] = [];
  judged.judgement.playByPlays.forEach((e: PlayByPlayEvent, i) => {
    // 13＝選手・17＝チームのターンオーバー
    if ((e.ActionCD1 !== 13 && e.ActionCD1 !== 17) || !/ターンオーバー/.test(e.PlayText ?? "")) return;
    const [m, s] = (e.RestTime ?? "0:0").split(":").map(Number);
    const same = turnovers.filter((t) => !used.has(t) && t.teamId === e.TeamID && t.period === e.Period && t.remainingSec === m! * 60 + s!);
    const hit = same.find((t) => (t.isTeamTurnover ? !e.PlayerID1 : t.playerId === e.PlayerID1)) ?? same[0];
    if (!hit) return;
    used.add(hit);
    if (judged.judgement.flags[i]) out.push(hit);
  });
  return out;
}

export function tovBallRowsOf(game: StoredGame, turnovers: readonly Turnover[]): [TovBallRow, TovBallRow] {
  const rows: [TovBallRow, TovBallRow] = [new Array(TOV_BALL_ATOMS.length * 3).fill(0), new Array(TOV_BALL_ATOMS.length * 3).fill(0)];
  const add = (t: Turnover, atom: number) => {
    const side = t.teamId === game.homeTeam.id ? 0 : t.teamId === game.awayTeam.id ? 1 : -1;
    if (side >= 0) rows[side as 0 | 1][atom * 3 + kindOf(t)]! += 1;
  };
  for (const t of turnovers) add(t, Math.min(t.period, 5) - 1);
  for (const t of clutchTurnovers(game, turnovers)) add(t, CLUTCH);
  return rows;
}

export async function buildTovBalls(season: string): Promise<TovBallsFile> {
  const games: TovBallsFile["games"] = {};
  for (const game of await readAllGames(season)) {
    if (!game.gameEndedFlg) continue;
    const yahoo = await readJson<YahooGamePbp>(path.join(DATA_DIR, season, "yahoo", `${game.scheduleKey}.json`));
    if (yahoo) games[String(game.scheduleKey)] = tovBallRowsOf(game, yahoo.turnovers);
  }
  return { version: TOV_BALLS_VERSION, season, games };
}
