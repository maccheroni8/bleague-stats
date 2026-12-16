// ラインナップ（組み合わせ）の平均年齢・平均身長。サイトのすべてのラインナップの表がここを使う（画面専用。保存キーの対象外）。
// 年齢は図解の年齢分布と同じ基準（lib/age.ts の ageForSeason）。身長はそのシーズンの選手データ（players.json の heightCm。当時の値が無い選手は今の値）。
// 分かる選手だけで平均し、何人分で数えたかを添える
import { AGE_BASE_NOTE, ageForSeason } from "./age";

export interface PlayerProfileValue {
  age: number | null;
  height: number | null;
}
export type LineupProfileMap = ReadonlyMap<string, PlayerProfileValue>;

export interface LineupAverage {
  /** 分かる選手がいなければ null */
  value: number | null;
  /** 値が分かった人数 */
  known: number;
  /** 組み合わせの人数 */
  total: number;
}
export interface LineupProfile {
  age: LineupAverage;
  height: LineupAverage;
}
export type LineupProfileKind = keyof LineupProfile;

export const LINEUP_PROFILE_LABELS: Record<LineupProfileKind, string> = { age: "平均年齢", height: "平均身長" };
const UNITS: Record<LineupProfileKind, string> = { age: "歳", height: "cm" };

/** 表の下に添える注記 */
export const LINEUP_PROFILE_NOTE = `平均年齢・平均身長は、組み合わせの選手の平均です。${AGE_BASE_NOTE}。身長はそのシーズンの選手データの値（当時の値が無い選手は今の値）です。値の後ろに（4人分）のように人数が付くときは、値が分かる選手だけの平均です。`;

export function lineupProfileMap(players: readonly { playerId: string; birthDate?: string; heightCm?: number }[], season: string): LineupProfileMap {
  return new Map(
    players.map((p) => {
      const age = p.birthDate ? ageForSeason(p.birthDate, season) : NaN;
      return [p.playerId, { age: Number.isFinite(age) && age >= 0 ? age : null, height: p.heightCm && p.heightCm > 0 ? p.heightCm : null }] as const;
    }),
  );
}

function averageOf(values: (number | null)[]): LineupAverage {
  const known = values.filter((v): v is number => v !== null);
  return { value: known.length ? known.reduce((a, b) => a + b, 0) / known.length : null, known: known.length, total: values.length };
}

export function lineupProfile(playerIds: readonly string[], map: LineupProfileMap | undefined): LineupProfile {
  return {
    age: averageOf(playerIds.map((id) => map?.get(id)?.age ?? null)),
    height: averageOf(playerIds.map((id) => map?.get(id)?.height ?? null)),
  };
}

/** 「27.4歳」「196.2cm」。分かる選手がいなければ「—」 */
export function formatLineupAverageValue(kind: LineupProfileKind, value: number | null): string {
  return value === null ? "—" : `${value.toFixed(1)}${UNITS[kind]}`;
}

/** 一部の選手だけで平均したときの印（全員分かる・1人も分からないときは null） */
export function lineupAverageMark(average: LineupAverage): string | null {
  return average.value !== null && average.known < average.total ? `（${average.known}人分）` : null;
}

export function formatLineupAverage(kind: LineupProfileKind, average: LineupAverage): string {
  return formatLineupAverageValue(kind, average.value) + (lineupAverageMark(average) ?? "");
}
