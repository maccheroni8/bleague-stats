// 試合の得点差の推移（チーム詳細「プレイタイムライン」の平均点差の線）。シーズン×リーグに1つ（data/{season}/margin-timeline.json.gz）。
// 得点イベントの時刻と点数だけを持ち、画面はどの時点の点差もここから正確に出す（得点の並びは shared/gameFlow.ts の scoringSequence。Lead Tracker と同じ）。
import { scoringSequence } from "./gameFlow.ts";
import type { PlayByPlayEvent } from "./types.ts";

export interface MarginTimelineFile {
  version: 1;
  season: string;
  /** 試合ID → [前の得点からの秒, 点数（ホームは＋・アウェイは−）, …] の並び */
  games: Record<string, number[]>;
}

/**
 * 1試合分の得点の並び。得点イベントが無ければ null。
 * ピリオドの開始前のフリースロー（残り10:00・延長は5:00ちょうど）は、前のピリオドの終わりと同じ経過秒になるので、1秒後に置いて、
 * ピリオド終了時点の点差が公式のクォーター別の得点と一致するようにする
 */
export function encodeMarginEvents(playByPlays: PlayByPlayEvent[]): number[] | null {
  const { events } = scoringSequence(playByPlays);
  if (events.length === 0) return null;
  const out: number[] = [];
  let prev = 0;
  for (const e of events) {
    const beforeTipOff = e.period > 1 && e.restSec === (e.period <= 4 ? 600 : 300);
    const sec = Math.max(prev, beforeTipOff ? e.elapsedSec + 1 : e.elapsedSec);
    out.push(sec - prev, e.home ? e.points : -e.points);
    prev = sec;
  }
  return out;
}

/** times（昇順の経過秒）の各時点のホームから見た点差（その秒までの得点を含む） */
export function marginsAt(encoded: readonly number[], times: readonly number[]): number[] {
  const out: number[] = [];
  let i = 0;
  let clock = encoded[0] ?? Infinity;
  let margin = 0;
  for (const t of times) {
    while (i < encoded.length && clock <= t) {
      margin += encoded[i + 1]!;
      i += 2;
      clock += encoded[i] ?? Infinity;
    }
    out.push(margin);
  }
  return out;
}
