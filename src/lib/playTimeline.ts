// チーム詳細「プレイタイムライン」の計算。
// - プレータイムバー: チームの出場区間（data/{season}/team-stints/{teamId}.json。ラインナップ検索と同じファイル）から、選手×30秒ごとの
//   「コートにいた秒数 ÷ （30秒 × 試合数）」。試合数は対象の試合すべて（選手が欠場した試合も分母に入る）
// - 延長の分母は、その延長があった試合だけ（1OT・2OT…ごと）
// - 平均点差: 得点の記録（shared/marginTimeline.ts）から、その時点の点差の平均。延長はその延長があった試合だけで、0点差から始まる
import type { TeamStintsFile } from "../../shared/types.ts";
import { marginsAt, type MarginTimelineFile } from "../../shared/marginTimeline.ts";

export const REGULATION_SECONDS = 2400;
export const OVERTIME_SECONDS = 300;
/** プレータイムバーの1マスの長さ（秒） */
export const CELL_SECONDS = 30;
export const CELLS_PER_MINUTE = 60 / CELL_SECONDS;
/** 4Qまでのマスの数（80）・延長1回のマスの数（10） */
export const REGULATION_CELLS = REGULATION_SECONDS / CELL_SECONDS;
const OVERTIME_CELLS = OVERTIME_SECONDS / CELL_SECONDS;
const FIXED_COLUMNS = 9; // 試合番号・ピリオド・開始秒・終了秒・選手×5

export interface PlayTimelineRow {
  playerId: string;
  /** 出場した試合数・合計・1試合平均（出場した試合で割る。延長も含む） */
  games: number;
  totalSeconds: number;
  avgSeconds: number;
  /** 30秒ごとの割合（0〜1）。0〜79 が4Qまで、80からは延長（1回10マスずつ） */
  shares: number[];
}

export interface PlayTimeline {
  games: number;
  /** 数えた試合（出場区間の記録がある試合） */
  scheduleKeys: string[];
  /** 出場区間の記録が無くて数えられなかった試合の数 */
  missingGames: number;
  /** 延長ごとの試合数（[1OT, 2OT, …]） */
  overtimeGames: number[];
  rows: PlayTimelineRow[];
}

/** そのマスの分母になる試合数（延長は、その延長があった試合だけ） */
export function gamesOfCell(cell: number, games: number, overtimeGames: readonly number[]): number {
  return cell < REGULATION_CELLS ? games : overtimeGames[Math.floor((cell - REGULATION_CELLS) / OVERTIME_CELLS)]!;
}

/** マスを続けて count 個まとめた割合（同じピリオドの中＝分母が同じ範囲で使う。1分刻みの表示は2個） */
export function shareOfCells(shares: readonly number[], from: number, count: number): number {
  let sum = 0;
  for (let c = from; c < from + count; c += 1) sum += shares[c]!;
  return sum / count;
}

/** 並び順（固定）: 平均プレータイム（表示と同じ秒に丸めた値）→ 合計プレータイム → 出場試合数 */
export function compareTimelineRows(a: PlayTimelineRow, b: PlayTimelineRow): number {
  return Math.round(b.avgSeconds) - Math.round(a.avgSeconds) || b.totalSeconds - a.totalSeconds || b.games - a.games || a.playerId.localeCompare(b.playerId);
}

export function buildPlayTimeline(file: TeamStintsFile, scheduleKeys: readonly string[]): PlayTimeline {
  const wanted = new Set(scheduleKeys);
  const included = file.games.map((k) => wanted.has(k));
  const lastPeriod = new Map<number, number>();
  const perPlayer = new Map<number, { cells: number[]; total: number; games: Set<number> }>();
  for (const row of file.rows) {
    const game = row[0]!;
    if (!included[game]) continue;
    lastPeriod.set(game, Math.max(lastPeriod.get(game) ?? 0, row[1]!));
    const start = row[2]!;
    const end = row[3]!;
    if (end <= start) continue;
    for (let i = 4; i < FIXED_COLUMNS; i += 1) {
      const no = row[i]!;
      let p = perPlayer.get(no);
      if (!p) perPlayer.set(no, (p = { cells: [], total: 0, games: new Set() }));
      p.total += end - start;
      p.games.add(game);
      for (let c = Math.floor(start / CELL_SECONDS); c * CELL_SECONDS < end; c += 1) {
        p.cells[c] = (p.cells[c] ?? 0) + Math.min(end, (c + 1) * CELL_SECONDS) - Math.max(start, c * CELL_SECONDS);
      }
    }
  }
  const games = lastPeriod.size;
  const maxOvertime = Math.max(0, ...[...lastPeriod.values()].map((p) => p - 4));
  const overtimeGames = Array.from({ length: maxOvertime }, (_, k) => [...lastPeriod.values()].filter((p) => p >= 5 + k).length);
  const cells = REGULATION_CELLS + maxOvertime * OVERTIME_CELLS;
  const rows = [...perPlayer].map(([no, p]): PlayTimelineRow => ({
    playerId: file.players[no]!,
    games: p.games.size,
    totalSeconds: p.total,
    avgSeconds: p.total / p.games.size,
    shares: Array.from({ length: cells }, (_, c) => (p.cells[c] ?? 0) / (CELL_SECONDS * gamesOfCell(c, games, overtimeGames))),
  }));
  return { games, scheduleKeys: [...lastPeriod.keys()].map((i) => file.games[i]!), missingGames: wanted.size - games, overtimeGames, rows: rows.sort(compareTimelineRows) };
}

/** 選手が欠場した（コートに立たなかった）試合を引くための、試合ごとの出場した選手 */
export function playedByGame(file: TeamStintsFile): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const row of file.rows) {
    if (row[3]! <= row[2]!) continue;
    const key = file.games[row[0]!]!;
    let set = out.get(key);
    if (!set) out.set(key, (set = new Set()));
    for (let i = 4; i < FIXED_COLUMNS; i += 1) set.add(file.players[row[i]!]!);
  }
  return out;
}

export interface MarginPoint {
  sec: number;
  own: number | null;
}

/** 平均点差を出す試合（ホームから見た点差を、そのチームの側に直す符号つき） */
export interface MarginGame {
  scheduleKey: string;
  sign: 1 | -1;
  overtimes: number;
}

/** 区間（4Qまで・延長ごと）の中の時刻。step 秒ごと */
function segmentTimes(from: number, to: number, step: number): number[] {
  const out: number[] = [];
  for (let t = from; t < to; t += step) out.push(t);
  out.push(to);
  return out;
}

function averageMargins(file: MarginTimelineFile, games: readonly MarginGame[], times: readonly number[]): (number | null)[] {
  const sums = times.map(() => 0);
  let n = 0;
  for (const g of games) {
    const encoded = file.games[g.scheduleKey];
    if (!encoded) continue;
    n += 1;
    marginsAt(encoded, times).forEach((v, i) => (sums[i]! += g.sign * v));
  }
  return sums.map((s) => (n === 0 ? null : s / n));
}

export function buildMarginPoints(file: MarginTimelineFile, own: readonly MarginGame[], overtimes: number, step = 10): MarginPoint[] {
  const segments = [
    { from: 0, to: REGULATION_SECONDS, minOvertimes: 0 },
    ...Array.from({ length: overtimes }, (_, k) => ({ from: REGULATION_SECONDS + k * OVERTIME_SECONDS, to: REGULATION_SECONDS + (k + 1) * OVERTIME_SECONDS, minOvertimes: k + 1 })),
  ];
  const points: MarginPoint[] = [];
  segments.forEach((seg, s) => {
    const times = segmentTimes(seg.from, seg.to, step);
    const averages = averageMargins(file, own.filter((g) => g.overtimes >= seg.minOvertimes), times);
    // 延長は対象の試合が変わるので、前の区間とは線をつながない
    if (s > 0) points.push({ sec: seg.from, own: null });
    times.forEach((sec, i) => points.push({ sec, own: s > 0 && i === 0 ? 0 : averages[i]! }));
  });
  return points;
}
