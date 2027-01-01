// チームのペイント内・ペイント外（ミッドレンジ）の2P内訳（6項目: PAINT2M／PAINT2A／PAINT2%・MID2M／MID2A／MID2%）。
// 項目名は個人（statNames.ts）と同じ。表示側だけの計算で、保存済みの値・他のスタッツの分母は変えない。
// 古い試合は2P内訳の記録が欠けていることがあるため、「記録が揃う試合」だけで数え、その試合数（内訳対象）を添える。
import type { TeamGameLog } from "../../shared/types";
import type { Column } from "../components/SortableTable";
import { formatDecimal, formatPct } from "./format";
import { formatSigned } from "./signedFormat";
import type { AllTeamsRow, TeamPerspective, TeamTotals } from "./teamStatsColumns";

export const PAINT2_COVERAGE = "記録のある試合数";
/** 「記録のある試合数」の列（key）。値と順位の計算の仕組みは残し、画面・保存画像の表からは隠す（DESIGN.md 464章）。md の書き出しには残す */
export const PAINT2_COVERAGE_KEY = "paint2games";
export const withoutCoverageColumn = <T extends { key: string }>(columns: readonly T[]): T[] => columns.filter((c) => c.key !== PAINT2_COVERAGE_KEY);
export const PAINT2_KEYS = ["paint2m", "paint2a", "paint2pct", "mid2m", "mid2a", "mid2pct"] as const;
export type Paint2Key = (typeof PAINT2_KEYS)[number];
const PAINT2_LABELS = ["PAINT2M", "PAINT2A", "PAINT2%", "MID2M", "MID2A", "MID2%"];
/** MID PTS（ミッドレンジの2Pで決めた得点＝MID2M×2）。MID2M と同じ内訳の対象の試合で数える（DESIGN.md 467章） */
export const MID_PTS_KEY = "midpts";

/** 1試合・片側の2P内訳（pm/pa=ペイント内の成功/試投、mm/ma=ミッドレンジ、tm/ta=2P全体）。 */
export interface PaintInput {
  pm: number;
  pa: number;
  mm: number;
  ma: number;
  tm: number;
  ta: number;
  /** その試合のその側の得点・3P成功数・FT成功数（得点の割合の分母・分子を、内訳の記録がそろった試合だけでそろえるため。DESIGN.md 468章） */
  pts: number;
  tpm: number;
  ftm: number;
}

export interface PaintPair {
  own: PaintInput;
  opp: PaintInput;
  /** その試合の勝敗（内訳対象の試合の勝敗を数えるため。無ければ勝敗は数えない） */
  win?: boolean;
}

export interface PaintSide {
  games: number;
  /** 内訳対象の試合のうち勝った試合 */
  wins: number;
  pm: number;
  pa: number;
  mm: number;
  ma: number;
  /** 内訳対象の試合の得点・3P成功数・FT成功数の合計 */
  pts: number;
  tpm: number;
  ftm: number;
}

export interface PaintSummary {
  /** 集計した全試合数 */
  total: number;
  own: PaintSide;
  opp: PaintSide;
  /** 自チームと相手の両方の記録が揃う試合だけの合計（差の視点で使う） */
  bothOwn: PaintSide;
  bothOpp: PaintSide;
  /** 平均する前の合計に含まれるチーム数（リーグ全体の合計を1チームあたりに直すとき） */
  teams: number;
}

const emptySide = (): PaintSide => ({ games: 0, wins: 0, pm: 0, pa: 0, mm: 0, ma: 0, pts: 0, tpm: 0, ftm: 0 });

/** 記録が揃っている（整数・非負・成功≦試投・内訳の合計＝2P全体）かどうか。 */
export function validPaint(p: PaintInput): boolean {
  return (
    [p.pm, p.pa, p.mm, p.ma, p.tm, p.ta].every((v) => Number.isSafeInteger(v) && v >= 0) &&
    p.pm <= p.pa &&
    p.mm <= p.ma &&
    p.pm + p.mm === p.tm &&
    p.pa + p.ma === p.ta
  );
}

export function paintPair(g: TeamGameLog): PaintPair {
  return {
    win: g.win,
    own: { pm: g.paint2m, pa: g.paint2a, mm: g.mid2m, ma: g.mid2a, tm: g.fgm - g.tpm, ta: g.fga - g.tpa, pts: g.teamScore, tpm: g.tpm, ftm: g.ftm },
    opp: {
      pm: g.opponentPaint2m,
      pa: g.opponentPaint2a,
      mm: g.opponentMid2m,
      ma: g.opponentMid2a,
      tm: g.opponentFgm - g.opponentTpm,
      ta: g.opponentFga - g.opponentTpa,
      pts: g.opponentScore,
      tpm: g.opponentTpm,
      ftm: g.opponentFtm,
    },
  };
}

export function summarizePaint(pairs: readonly PaintPair[]): PaintSummary {
  const summary: PaintSummary = {
    total: pairs.length,
    own: emptySide(),
    opp: emptySide(),
    bothOwn: emptySide(),
    bothOpp: emptySide(),
    teams: 1,
  };
  const add = (to: PaintSide, p: PaintInput, win?: boolean) => {
    to.games++;
    if (win) to.wins++;
    to.pm += p.pm;
    to.pa += p.pa;
    to.mm += p.mm;
    to.ma += p.ma;
    to.pts += p.pts;
    to.tpm += p.tpm;
    to.ftm += p.ftm;
  };
  for (const pair of pairs) {
    const ownValid = validPaint(pair.own);
    const oppValid = validPaint(pair.opp);
    if (ownValid) add(summary.own, pair.own, pair.win);
    if (oppValid) add(summary.opp, pair.opp, pair.win);
    if (ownValid && oppValid) {
      add(summary.bothOwn, pair.own, pair.win);
      add(summary.bothOpp, pair.opp, pair.win);
    }
  }
  return summary;
}

export const summarizePaintLogs = (logs: readonly TeamGameLog[]): PaintSummary => summarizePaint(logs.map(paintPair));

// 内訳の対象数は、合計の数値オブジェクトには入れず別に持つ（オブジェクトの列挙・既存の合計・保存形式に影響させない）。
const summaries = new WeakMap<object, PaintSummary>();

export function withPaint<T extends object>(value: T, summary: PaintSummary): T {
  summaries.set(value, summary);
  return value;
}

export const paintOf = (value: object): PaintSummary | undefined => summaries.get(value);

/** 複数チームの内訳を足し合わせる（チーム一覧の「全チーム平均」用）。 */
export function mergePaint(items: readonly object[]): PaintSummary {
  const merged = summarizePaint([]);
  merged.teams = 0;
  for (const item of items) {
    const p = paintOf(item);
    if (!p) continue;
    merged.total += p.total;
    merged.teams += p.teams;
    for (const side of ["own", "opp", "bothOwn", "bothOpp"] as const) {
      for (const k of ["games", "wins", "pm", "pa", "mm", "ma", "pts", "tpm", "ftm"] as const) merged[side][k] += p[side][k];
    }
  }
  return merged;
}

/** 視点ごとの集計対象。自チーム・相手はそれぞれ、差は両方の記録が揃う試合だけ。 */
function sidesFor(s: PaintSummary, perspective: TeamPerspective): [PaintSide, PaintSide?] {
  if (perspective === "own") return [s.own];
  if (perspective === "opp") return [s.opp];
  return [s.bothOwn, s.bothOpp];
}

/** 内訳対象の試合の試合数と勝ち数（視点ごとに、値の計算に使う試合） */
export function paintRecord(s: PaintSummary | undefined, perspective: TeamPerspective): { games: number; wins: number } | undefined {
  if (!s) return undefined;
  const side = sidesFor(s, perspective)[0];
  return { games: side.games, wins: side.wins };
}

/** 「記録が揃う試合数／全試合数」 */
export function paintCoverage(s: PaintSummary | undefined, perspective: TeamPerspective): string {
  return s ? `${sidesFor(s, perspective)[0].games}/${s.total}` : "-";
}

function sideValue(v: PaintSide, key: string): number | undefined {
  switch (key) {
    case "paint2m":
      return v.pm;
    case "paint2a":
      return v.pa;
    case "mid2m":
      return v.mm;
    case MID_PTS_KEY:
      return v.mm * 2;
    case "mid2a":
      return v.ma;
    case "paint2pct":
      return v.pa ? v.pm / v.pa : undefined;
    case "mid2pct":
      return v.ma ? v.mm / v.ma : undefined;
    default:
      return undefined;
  }
}

/** 成功率は合計の成功÷合計の試投。個数は1試合平均（mode が total のときは1チームあたりの合計）。 */
export function paintValue(s: PaintSummary | undefined, key: string, mode: string, perspective: TeamPerspective): number | undefined {
  if (!s) return undefined;
  const [a, b] = sidesFor(s, perspective);
  if (!a.games) return undefined;
  const x = sideValue(a, key);
  const y = b ? sideValue(b, key) : 0;
  if (x === undefined || y === undefined) return undefined;
  const v = x - y;
  if (key.endsWith("pct")) return v;
  return mode === "total" ? v / Math.max(1, s.teams) : v / a.games;
}

export function paintFormat(s: PaintSummary | undefined, key: string, mode: string, perspective: TeamPerspective): string {
  const v = paintValue(s, key, mode, perspective);
  if (v === undefined) return "-";
  const digits = mode === "total" ? 0 : 2;
  if (key.endsWith("pct")) return perspective === "diff" ? `${formatSigned(v * 100, 2)}%` : formatPct(v);
  return perspective === "diff" ? formatSigned(v, digits) : formatDecimal(v, digits);
}

/** ランキングで順位を付けてよいか（全試合の記録が揃い、成功率は試投が1本以上）。 */
export function paintRankable(s: PaintSummary | undefined, key: string, perspective: TeamPerspective): boolean {
  return !!s && s.total > 0 && sidesFor(s, perspective)[0].games === s.total && paintValue(s, key, "total", perspective) !== undefined;
}

export function paintColumns(mode: string, perspective: TeamPerspective): Column<AllTeamsRow>[] {
  return [
    {
      key: "paint2games",
      label: PAINT2_COVERAGE,
      sortValue: (r) => paintOf(r.totals)?.own.games ?? 0,
      format: (r) => paintCoverage(paintOf(r.totals), perspective),
    },
    ...PAINT2_KEYS.map((key, i) => ({
      key,
      label: PAINT2_LABELS[i]!,
      sortValue: (r: AllTeamsRow) => paintValue(paintOf(r.totals), key, mode, perspective) ?? 0,
      format: (r: AllTeamsRow) => paintFormat(paintOf(r.totals), key, mode, perspective),
      higherIsBetter: perspective !== "opp",
    })),
  ];
}

export const isPaint2Key = (key: string): key is Paint2Key => (PAINT2_KEYS as readonly string[]).includes(key) || key === MID_PTS_KEY;

/** MID PTS の列（Misc の PITP の右）。値・順位の付け方・「-」の扱いは MID2M と同じ */
export function midPtsColumn(mode: string, perspective: TeamPerspective): Column<AllTeamsRow> {
  return {
    key: MID_PTS_KEY,
    label: "MID PTS",
    sortValue: (r) => paintValue(paintOf(r.totals), MID_PTS_KEY, mode, perspective) ?? 0,
    format: (r) => paintFormat(paintOf(r.totals), MID_PTS_KEY, mode, perspective),
    higherIsBetter: perspective !== "opp",
  };
}

/**
 * リーグ平均の内訳が2P全体と一致するか。リーグ平均は既存ファイルが1試合平均なので、
 * 浮動小数点の丸めだけ許容して突き合わせる。
 */
export function leaguePaintComplete(t: {
  paint2m: number;
  paint2a: number;
  mid2m: number;
  mid2a: number;
  fgm: number;
  fga: number;
  tpm: number;
  tpa: number;
}): boolean {
  const equal = (a: number, b: number) =>
    Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-8 * Math.max(1, Math.abs(a), Math.abs(b));
  return (
    [t.paint2m, t.paint2a, t.mid2m, t.mid2a].every((v) => Number.isFinite(v) && v >= 0) &&
    t.paint2m <= t.paint2a &&
    t.mid2m <= t.mid2a &&
    equal(t.paint2m + t.mid2m, t.fgm - t.tpm) &&
    equal(t.paint2a + t.mid2a, t.fga - t.tpa)
  );
}

export const PAINT2_NOTE = "内訳の平均・成功率は、ペイント内外の記録が揃う試合だけで計算します。";
export const PAINT2_COMPARE_NOTE =
  "内訳の平均・成功率は、ペイント内外の記録が揃う試合だけで計算します。リーグ平均の内訳6項目が「-」の場合は、記録不足、または対象試合数を確認できないためです。";

/**
 * リーグ平均の内訳が揃っているかの最終確認。比較用の合算では古いチーム・コーチ行が2P全体に入ることがあり、
 * 合計の不一致だけでは欠損と断定できない。不一致のときは各チームの試合ごとの記録で確かめる。
 */
export async function verifyLeaguePaint(t: TeamTotals, loadLogs: () => Promise<TeamGameLog[][]>): Promise<boolean> {
  if (leaguePaintComplete(t)) return true;
  const lists = await loadLogs();
  return (
    lists.some((logs) => logs.length > 0) &&
    lists.every((logs) => {
      const s = summarizePaintLogs(logs);
      return s.own.games === s.total && s.opp.games === s.total;
    })
  );
}

// --- 得点の割合（ペイント内・ミッドレンジ・3P・FT・2P。DESIGN.md 468章） ---
// 分母・分子とも、内訳の記録がそろった試合（その試合の2Pの内訳の合計が2P全体と一致する試合）だけで数える。
// 記録がそろった試合では、ペイント内＋ミッドレンジ＋3P＋FT＝得点なので、4つの合計は必ず100%になる。
// 内訳の対象が1試合も無い合計（区分別など）は、全試合の合計から出す式（fallback）に戻る。

export type PointsShareKind = "pitp" | "mid" | "p3" | "ft" | "p2";

/** 内訳の対象の試合の合計から、得点の割合（0〜100）の分子を出す */
function shareNumerator(v: PaintSide, kind: PointsShareKind): number {
  switch (kind) {
    case "pitp":
      return 2 * v.pm;
    case "mid":
      return 2 * v.mm;
    case "p3":
      return 3 * v.tpm;
    case "ft":
      return v.ftm;
    case "p2":
      return 2 * (v.pm + v.mm);
  }
}

/** 得点の割合（0〜100）。視点は自チーム・相手・差（差は両方の記録がそろう試合だけ）。内訳の対象が無ければ undefined */
export function pointsShareValue(s: PaintSummary | undefined, kind: PointsShareKind, perspective: TeamPerspective): number | undefined {
  if (!s) return undefined;
  const [a, b] = sidesFor(s, perspective);
  if (!a.games || a.pts <= 0) return undefined;
  const x = (100 * shareNumerator(a, kind)) / a.pts;
  if (!b) return x;
  if (b.pts <= 0) return undefined;
  return x - (100 * shareNumerator(b, kind)) / b.pts;
}

/** 内訳の対象の試合の得点（その他の得点の割合〔速攻・セカンドチャンス・ターンオーバー後〕の分母にそろえる）。無ければ undefined */
export function paintValidPoints(s: PaintSummary | undefined, perspective: TeamPerspective): { own: number; opp?: number } | undefined {
  if (!s) return undefined;
  const [a, b] = sidesFor(s, perspective);
  if (!a.games || a.pts <= 0) return undefined;
  return b ? { own: a.pts, opp: b.pts } : { own: a.pts };
}
