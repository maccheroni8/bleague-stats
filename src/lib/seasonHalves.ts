// 前半戦・後半戦の分け方（DESIGN.md 561章）。画面と md の共通の部品。画面・通信に依存しない純粋な関数だけ（保存キーの対象外）。
//
// - 区切りは30戦目まで／31戦目から（60試合の半分）。一部のチームだけ数試合少ないシーズンも同じ番号で区切る
// - 中止で試合数が大きく減った 2019-20〜2021-22（B1・B2）は、各チームが実際に行った試合数の半分で区切る（奇数なら前半戦を1試合多く）
// - 何試合目かは、そのチームのレギュラーシーズンの結果が確定した試合（終わった試合＋結果だけの試合）を、日付→ScheduleKey の順（実際に行われた順）に数える。
//   中止の試合は数えない。移籍した選手は、試合ごとの所属チームの番号で判定する
// - ポストシーズンは前半戦にも後半戦にも入らない
import type { GameSummary } from "../../shared/types";
import type { ResultOnlyGameEntry } from "../../shared/resultOnlyGames";
import type { League } from "./league";

export type HalfNo = 1 | 2;

/** 中止で試合数が大きく減ったシーズン。チームごとの試合数の半分で区切る */
const HALF_BY_ACTUAL_SEASONS: ReadonlySet<string> = new Set(["2019-20", "2020-21", "2021-22"]);
/** それ以外のシーズンの前半戦の試合数（60試合の半分） */
const DEFAULT_FIRST_HALF_GAMES = 30;

/** 全チーム共通の前半戦の試合数。チームごとの半分で区切るシーズンは null */
export function fixedFirstHalfGames(season: string | null | undefined): number | null {
  return season && HALF_BY_ACTUAL_SEASONS.has(season) ? null : DEFAULT_FIRST_HALF_GAMES;
}

/** そのチームの前半戦の試合数。teamGames はそのチームが行ったレギュラーシーズンの試合数（結果だけの試合も含む） */
export function firstHalfGames(season: string, teamGames: number): number {
  return fixedFirstHalfGames(season) ?? Math.ceil(teamGames / 2);
}

export interface SeasonHalves {
  /** 全チーム共通の前半戦の試合数。チームごとの半分で区切るシーズンは null */
  size: number | null;
  /** `teamId|scheduleKey` → そのチームにとって前半戦か後半戦か */
  byTeamGame: ReadonlyMap<string, HalfNo>;
  /** `scheduleKey|isHome` → 同じ判定。自チームIDを持たない試合ログ・索引の行（図解・条件別順位表）で引く */
  bySide: ReadonlyMap<string, HalfNo>;
  /** 後半戦の試合があるチーム */
  secondHalfTeamIds: ReadonlySet<string>;
}

type HalfSourceGame = { scheduleKey: string; date: string; homeTeamId: string; awayTeamId: string };

export function buildSeasonHalves(
  season: string,
  league: League,
  summaries: readonly GameSummary[],
  resultOnlyGames: readonly ResultOnlyGameEntry[] | undefined,
): SeasonHalves {
  const games = new Map<string, HalfSourceGame>();
  for (const g of summaries) if (g.gameType === "regular" && g.gameEndedFlg) games.set(g.scheduleKey, g);
  for (const g of resultOnlyGames ?? []) if (g.gameType === "regular" && !games.has(g.scheduleKey)) games.set(g.scheduleKey, g);

  const sorted = [...games.values()].sort((a, b) => a.date.localeCompare(b.date) || a.scheduleKey.localeCompare(b.scheduleKey));
  const totals = new Map<string, number>();
  for (const g of sorted) for (const teamId of [g.homeTeamId, g.awayTeamId]) totals.set(teamId, (totals.get(teamId) ?? 0) + 1);

  const counts = new Map<string, number>();
  const byTeamGame = new Map<string, HalfNo>();
  const secondHalfTeamIds = new Set<string>();
  const bySide = new Map<string, HalfNo>();
  for (const g of sorted) {
    for (const teamId of [g.homeTeamId, g.awayTeamId]) {
      const n = (counts.get(teamId) ?? 0) + 1;
      counts.set(teamId, n);
      const first = n <= firstHalfGames(season, totals.get(teamId)!);
      byTeamGame.set(`${teamId}|${g.scheduleKey}`, first ? 1 : 2);
      bySide.set(`${g.scheduleKey}|${teamId === g.homeTeamId}`, first ? 1 : 2);
      if (!first) secondHalfTeamIds.add(teamId);
    }
  }
  return { size: fixedFirstHalfGames(season), byTeamGame, bySide, secondHalfTeamIds };
}

export function halfOfTeamGame(halves: SeasonHalves, teamId: string, scheduleKey: string): HalfNo | undefined {
  return halves.byTeamGame.get(`${teamId}|${scheduleKey}`);
}

/** 選択欄・条件の行の呼び名。「レギュラー＋ポストシーズン」の条件と一緒のときは、レギュラーシーズンだけであることを添える */
export function halfLabel(half: HalfNo, size: number | null, withPlayoffs = false): string {
  const range = size === null ? (half === 1 ? "前半分" : "後半分") : half === 1 ? `〜${size}戦目` : `${size + 1}戦目〜`;
  return `${half === 1 ? "前半戦" : "後半戦"}（${range}${withPlayoffs ? "・レギュラーシーズンのみ" : ""}）`;
}

/**
 * 後半戦を選んでいて、そのチームがまだ後半戦に届いていないときの説明（空の表の代わりに出す）。
 * それ以外は null（いつもの「該当する試合がありません」を使う）
 */
export function halfNotReachedText(
  range: { kind: string; half?: HalfNo },
  halves: SeasonHalves | undefined,
  teamId: string | undefined,
): string | null {
  if (range.kind !== "half" || range.half !== 2 || !halves || halves.size === null || !teamId || halves.secondHalfTeamIds.has(teamId)) return null;
  return `このチームは${halves.size + 1}戦目に届いていないため、後半戦の試合はまだありません`;
}
