// Time to Shot（攻撃が始まってから最初のFGの試投までの秒数）の、全チームスタッツ・チーム詳細の集計（DESIGN.md Time to Shot の章）。
// 導出データ（data/{season}/team-tts.json。形式は shared/ttsIndex.ts）から、絞り込み済みの試合ログの合計を出す。
// - 平均＝秒数の合計 ÷ 本数、割合＝その分類の本数 ÷ 計測できた FG の総数。区間（前後半など）は秒数の合計と本数を足してから割る
// - 視点: own＝自チーム、opp＝同じ試合の相手のシュート、diff＝自チーム−opp（割合はポイントの差）
// - TTS_FIRST_SEASON（372章で 2016-17）より前は導出データが無い（null）。画面は「-」にして理由を注記する（今は該当するシーズンが無い）
// 集計のコードから読まれない場所（保存キーの対象外）に置く。
import { leagueCacheKey, type League } from "./league";
import { useEffect, useState } from "react";
import { TTS_ATOMS, TTS_FIRST_SEASON, TTS_FT_EXCLUDED, TTS_FT_KINDS, TTS_INDEX_CATEGORIES, TTS_INDEX_VERSION, TTS_POSS_KINDS, ttsExcludedKey, ttsFtExcludedKey, ttsFtKey, ttsKey, ttsPossExcludedKey, ttsPossKey, ttsPossOrCountKey, type TtsFtExcluded, type TtsPossIndexKind, type TtsFtIndexKind, type TtsIndexCategory, type TtsIndexFile } from "../../shared/ttsIndex";
import type { TeamGameLog } from "../../shared/types";
import { fetchTeamTtsIndex } from "./data";
import { loadTeamGameIndex } from "./gameIndexLoad";
import { PERIOD_ATOM_INDEXES, type GameRecordPeriod } from "./periodIndex";

/** カテゴリタブの名前（CATEGORY_LABELS は保存キーの対象のファイルなので、ここに置く） */
export const TTS_CATEGORY_LABEL = "Time to Shot";

export type TtsPeriodValue = GameRecordPeriod;
/** Time to Shot の導出データ（team-tts）はピリオドごとに持つので、クラッチタイムは出せない（設計書375章。2段階目の候補） */
export const TTS_CLUTCH_UNSUPPORTED_REASON = "Time to Shot は、クラッチタイムでは出せません（Q別・前後半・延長は選べます）。";
export type TtsPerspective = "own" | "opp" | "diff";

/**
 * 画面に出す項目（キー）。all＝全シュート、first＝初回全体（その他を含む）。ほかは分類の本数。
 * ft〜ftAnd1 はフリースローをもらうまでの時間（480章。ft＝シュートファウル＋ボーナスの候補、ftAnd1 は ftShoot の一部）。
 * poss〜possScore は攻撃時間（481章。poss＝1回の攻撃の平均・possOr／possNoOr＝OR があった／なかった攻撃・orPerPoss＝1回の攻撃あたりの OR の数・possScore＝得点した攻撃）
 */
export const TTS_ITEMS = ["all", "first", "score", "deadTo", "dreb", "steal", "quarter", "oreb", "ft", "ftShoot", "ftBonus", "ftAnd1", "poss", "possOr", "possNoOr", "orPerPoss", "possScore"] as const;
export type TtsItem = (typeof TTS_ITEMS)[number];

export interface TtsSource {
  season: string;
  file: TtsIndexFile;
  /** scheduleKey → 試合の番号（チームの行の位置は 番号×2＋〔ホーム 0／アウェイ 1〕） */
  gameNo: Map<string, number>;
}

/** そのシーズンに導出データがあるか（TTS_FIRST_SEASON 以降） */
export function ttsSeasonSupported(season: string): boolean {
  return season >= TTS_FIRST_SEASON;
}

const cache = new Map<string, Promise<TtsSource | null>>();

/** 1シーズン分を読む。無い・版や行数が合わないときは null。失敗は持たず、次の呼び出しでやり直す */
export function loadTtsSource(season: string, league: League = "premier"): Promise<TtsSource | null> {
  if (!ttsSeasonSupported(season)) return Promise.resolve(null);
  const key = leagueCacheKey(season, league);
  let p = cache.get(key);
  if (!p) {
    p = (async () => {
      const [team, file] = await Promise.all([loadTeamGameIndex(season, league), fetchTeamTtsIndex(season, league)]);
      if (!team || !file || file.version !== TTS_INDEX_VERSION || file.indexRows !== team.size) return null;
      const gameNo = new Map<string, number>(team.file.games.key.map((k, i) => [k, i]));
      return { season, file, gameNo };
    })();
    p.then((v) => v ?? cache.delete(key), () => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

/** 有効なときだけ読む。source は読めたもの（読めなかったら null）、loading は読み込み中、retry() で読み直す */
export function useTtsSource(season: string, enabled: boolean, league: League = "premier"): { source: TtsSource | null; loading: boolean; retry: () => void } {
  const [state, setState] = useState<{ season: string; nonce: number; source: TtsSource | null } | null>(null);
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    loadTtsSource(season, league).then(
      (source) => alive && setState({ season, nonce, source }),
      () => alive && setState({ season, nonce, source: null }),
    );
    return () => {
      alive = false;
    };
  }, [season, enabled, nonce, league]);
  const ready = state && state.season === season && state.nonce === nonce;
  return { source: ready ? state.source : null, loading: enabled && !ready, retry: () => setNonce((n) => n + 1) };
}

/** 分類ごとの本数と秒数の合計 */
export interface TtsTotals {
  /** 数えた試合（PBP のある試合） */
  games: number;
  byCategory: Record<TtsIndexCategory, { n: number; s: number }>;
  /** 計測できずに除外した FG の本数 */
  excluded: number;
  /** フリースローをもらうまでの時間（480章）。ftGames＝FTの列がある試合（古いファイルでは0。画面は「-」） */
  ftGames: number;
  ft: Record<TtsFtIndexKind, { n: number; s: number }>;
  ftExcluded: Record<TtsFtExcluded, number>;
  /** 攻撃時間（481章）。possGames＝攻撃時間の列がある試合（古いファイルでは0） */
  possGames: number;
  poss: Record<TtsPossIndexKind, { n: number; s: number }>;
  possOrCount: number;
  possExcluded: number;
}

export function emptyTtsTotals(): TtsTotals {
  return {
    games: 0,
    byCategory: Object.fromEntries(TTS_INDEX_CATEGORIES.map((c) => [c, { n: 0, s: 0 }])) as TtsTotals["byCategory"],
    excluded: 0,
    ftGames: 0,
    ft: Object.fromEntries(TTS_FT_KINDS.map((k) => [k, { n: 0, s: 0 }])) as TtsTotals["ft"],
    ftExcluded: Object.fromEntries(TTS_FT_EXCLUDED.map((k) => [k, 0])) as TtsTotals["ftExcluded"],
    possGames: 0,
    poss: Object.fromEntries(TTS_POSS_KINDS.map((k) => [k, { n: 0, s: 0 }])) as TtsTotals["poss"],
    possOrCount: 0,
    possExcluded: 0,
  };
}

/** into に from を足す（リーグ平均の行など） */
export function addTtsTotals(into: TtsTotals, from: TtsTotals): void {
  into.games += from.games;
  into.excluded += from.excluded;
  into.ftGames += from.ftGames;
  for (const c of TTS_INDEX_CATEGORIES) {
    into.byCategory[c].n += from.byCategory[c].n;
    into.byCategory[c].s += from.byCategory[c].s;
  }
  for (const k of TTS_FT_KINDS) {
    into.ft[k].n += from.ft[k].n;
    into.ft[k].s += from.ft[k].s;
  }
  for (const k of TTS_FT_EXCLUDED) into.ftExcluded[k] += from.ftExcluded[k];
  into.possGames += from.possGames;
  for (const k of TTS_POSS_KINDS) {
    into.poss[k].n += from.poss[k].n;
    into.poss[k].s += from.poss[k].s;
  }
  into.possOrCount += from.possOrCount;
  into.possExcluded += from.possExcluded;
}

function addRow(t: TtsTotals, file: TtsIndexFile, row: number, atoms: readonly number[]): boolean {
  let any = false;
  let ftAny = false;
  let possAny = false;
  for (const a of atoms) {
    const atom = TTS_ATOMS[a]!;
    const x = file.rows.counts[ttsExcludedKey(atom)]?.[row] ?? -1;
    if (x < 0) continue; // この区間の値が無い（PBP が無い試合・延長の無い試合の延長）
    any = true;
    t.excluded += x;
    for (const c of TTS_INDEX_CATEGORIES) {
      t.byCategory[c].n += file.rows.counts[ttsKey(atom, c, "n")]?.[row] ?? 0;
      t.byCategory[c].s += file.rows.counts[ttsKey(atom, c, "s")]?.[row] ?? 0;
    }
    // 攻撃時間の列（481章。古いファイルには無い）
    const px = file.rows.counts[ttsPossExcludedKey(atom)]?.[row] ?? -1;
    if (px >= 0) {
      possAny = true;
      t.possExcluded += px;
      t.possOrCount += file.rows.counts[ttsPossOrCountKey(atom)]?.[row] ?? 0;
      for (const k of TTS_POSS_KINDS) {
        t.poss[k].n += file.rows.counts[ttsPossKey(atom, k, "n")]?.[row] ?? 0;
        t.poss[k].s += file.rows.counts[ttsPossKey(atom, k, "s")]?.[row] ?? 0;
      }
    }
    // フリースローの列（古いファイルには無い）
    const fx = file.rows.counts[ttsFtExcludedKey(atom, "u")]?.[row] ?? -1;
    if (fx < 0) continue;
    ftAny = true;
    for (const k of TTS_FT_KINDS) {
      t.ft[k].n += file.rows.counts[ttsFtKey(atom, k, "n")]?.[row] ?? 0;
      t.ft[k].s += file.rows.counts[ttsFtKey(atom, k, "s")]?.[row] ?? 0;
    }
    for (const k of TTS_FT_EXCLUDED) t.ftExcluded[k] += file.rows.counts[ttsFtExcludedKey(atom, k)]?.[row] ?? 0;
  }
  if (ftAny) t.ftGames += 1;
  if (possAny) t.possGames += 1;
  return any;
}

/**
 * 絞り込み済みの試合ログのうち、その区間の値がある試合の合計。side="opp" は同じ試合の相手のシュート（行 xor 1）。
 * period が "all" のときは全区間（Q1〜Q4＋延長）を足す
 */
export function sumTtsTotals(source: TtsSource, logs: readonly TeamGameLog[], period: TtsPeriodValue | "all", side: "own" | "opp"): TtsTotals {
  const atoms = period === "all" ? [0, 1, 2, 3, 4] : PERIOD_ATOM_INDEXES[period];
  const t = emptyTtsTotals();
  for (const g of logs) {
    const n = source.gameNo.get(g.scheduleKey);
    if (n === undefined) continue;
    const ownRow = n * 2 + (g.isHome ? 0 : 1);
    const row = side === "own" ? ownRow : ownRow ^ 1;
    if (addRow(t, source.file, row, atoms)) t.games += 1;
  }
  return t;
}

/** 項目の本数と秒数の合計（all は全分類、first は OREB 後以外の全分類〔その他を含む〕） */
export function ttsItemTotal(t: TtsTotals, item: TtsItem): { n: number; s: number } {
  if (item === "ft") return { n: t.ft.shoot.n + t.ft.bonus.n, s: t.ft.shoot.s + t.ft.bonus.s };
  if (item === "ftShoot") return t.ft.shoot;
  if (item === "ftBonus") return t.ft.bonus;
  if (item === "ftAnd1") return t.ft.and1;
  if (item === "poss") return t.poss.all;
  if (item === "possOr") return t.poss.or;
  if (item === "possNoOr") return { n: t.poss.all.n - t.poss.or.n, s: t.poss.all.s - t.poss.or.s };
  if (item === "possScore") return t.poss.pts;
  // 1回の攻撃あたりの OR の数: 「秒」の代わりに OR の数を s に入れて、平均＝OR の数÷攻撃の回数にする
  if (item === "orPerPoss") return { n: t.poss.all.n, s: t.possOrCount };
  const sum = (cats: readonly TtsIndexCategory[]) => cats.reduce((p, c) => ({ n: p.n + t.byCategory[c].n, s: p.s + t.byCategory[c].s }), { n: 0, s: 0 });
  if (item === "all") return sum(TTS_INDEX_CATEGORIES);
  if (item === "first") return sum(TTS_INDEX_CATEGORIES.filter((c) => c !== "oreb"));
  return t.byCategory[item];
}

/** フリースローの項目か */
export function isTtsFtItem(item: TtsItem): boolean {
  return item === "ft" || item === "ftShoot" || item === "ftBonus" || item === "ftAnd1";
}

/** 攻撃時間の項目か（481章） */
export function isTtsPossItem(item: TtsItem): boolean {
  return item === "poss" || item === "possOr" || item === "possNoOr" || item === "orPerPoss" || item === "possScore";
}

/**
 * 項目の平均の秒数（本数が 0 なら null）と割合（0〜100）。FG の項目の割合の分母は計測できた FG の総数、
 * フリースローの内訳の割合の分母は計測できたフリースローの件数（シュートファウル＋ボーナスの候補）。
 * フリースローの列が無い古いファイルでは、フリースローの項目は値なし（n も null 扱いの -1 にはせず 0 で、avg・pct が null）
 */
export function ttsItemValues(t: TtsTotals, item: TtsItem): { avg: number | null; pct: number | null; n: number | null } {
  const x = ttsItemTotal(t, item);
  if (isTtsPossItem(item)) {
    // 割合の分母は秒数を出せた攻撃の回数（OR があった攻撃の割合・得点した攻撃の割合）。poss・orPerPoss は割合なし
    if (t.possGames === 0) return { avg: null, pct: null, n: null };
    const all = t.poss.all.n;
    const hasPct = item === "possOr" || item === "possNoOr" || item === "possScore";
    return { avg: x.n > 0 ? x.s / x.n : null, pct: hasPct && all > 0 ? (100 * x.n) / all : null, n: item === "orPerPoss" ? t.possOrCount : x.n };
  }
  if (isTtsFtItem(item)) {
    if (t.ftGames === 0) return { avg: null, pct: null, n: null };
    const all = ttsItemTotal(t, "ft");
    return { avg: x.n > 0 ? x.s / x.n : null, pct: item !== "ft" && all.n > 0 ? (100 * x.n) / all.n : null, n: x.n };
  }
  const all = ttsItemTotal(t, "all");
  return { avg: x.n > 0 ? x.s / x.n : null, pct: all.n > 0 ? (100 * x.n) / all.n : null, n: x.n };
}

/** 視点を反映した値。diff は 自チーム−opp（どちらかが null なら null。割合はポイントの差） */
export function ttsPerspectiveValues(
  own: TtsTotals,
  opp: TtsTotals,
  perspective: TtsPerspective,
  item: TtsItem,
): { avg: number | null; pct: number | null; n: number | null } {
  if (perspective === "own") return ttsItemValues(own, item);
  if (perspective === "opp") return ttsItemValues(opp, item);
  const a = ttsItemValues(own, item);
  const b = ttsItemValues(opp, item);
  return {
    avg: a.avg !== null && b.avg !== null ? a.avg - b.avg : null,
    pct: a.pct !== null && b.pct !== null ? a.pct - b.pct : null,
    n: a.n !== null && b.n !== null ? a.n - b.n : null,
  };
}

/**
 * 表の項目の並び（TTS → 1st Shot → 初回の内訳 → After OR → To FT → フリースローの内訳 → Poss Time → 攻撃時間の内訳）。abbr は statNames.ts の略称（割合の列は abbr＋「%」）。
 * hasPct＝割合の列があるか（TTS・To FT は無い）、hasCount＝計測した本数（件数）の列を出すか、group＝折りたためる内訳（start＝起点ごと・ft＝種類ごと）
 */
export const TTS_TABLE_ITEMS: readonly {
  item: TtsItem;
  abbr: string;
  hasPct: boolean;
  hasCount?: boolean;
  group?: TtsTableGroup;
  toggles?: TtsTableGroup;
  /** 値が秒でなく数（1回の攻撃あたりの OR の数）。見出しは「数」 */
  plain?: boolean;
  /** 長い／多い＝緑（良し悪しの無い項目。攻撃時間。視点によらず同じ向き。481章） */
  higherGreen?: boolean;
}[] = [
  { item: "all", abbr: "TTS", hasPct: false, hasCount: true },
  { item: "first", abbr: "1st Shot", hasPct: true, toggles: "start" },
  { item: "score", abbr: "After Score", hasPct: true, group: "start" },
  { item: "deadTo", abbr: "After Dead TO", hasPct: true, group: "start" },
  { item: "dreb", abbr: "After DR", hasPct: true, group: "start" },
  { item: "steal", abbr: "After STL", hasPct: true, group: "start" },
  { item: "quarter", abbr: "Q Start", hasPct: true, group: "start" },
  { item: "oreb", abbr: "After OR", hasPct: true },
  { item: "ft", abbr: "To FT", hasPct: false, hasCount: true, toggles: "ft" },
  { item: "ftShoot", abbr: "Shooting Foul", hasPct: true, group: "ft" },
  { item: "ftBonus", abbr: "Bonus", hasPct: true, group: "ft" },
  { item: "ftAnd1", abbr: "And-1", hasPct: true, group: "ft" },
  { item: "poss", abbr: "Poss Time", hasPct: false, hasCount: true, toggles: "poss", higherGreen: true },
  { item: "possOr", abbr: "With OR", hasPct: true, group: "poss", higherGreen: true },
  { item: "possNoOr", abbr: "No OR", hasPct: true, group: "poss", higherGreen: true },
  { item: "orPerPoss", abbr: "OR/Poss", hasPct: false, group: "poss", plain: true, higherGreen: true },
  { item: "possScore", abbr: "Scoring Poss", hasPct: true, group: "poss", higherGreen: true },
];

/** 折りたためる内訳（start＝起点ごと・ft＝フリースローの種類・poss＝攻撃時間の内訳） */
export type TtsTableGroup = "start" | "ft" | "poss";

/** 表の1行の値。null は「-」（対象外のシーズンなど）。キーは項目。n が null は「-」（古いファイルのフリースロー） */
export type TtsRowValues = Record<TtsItem, { avg: number | null; pct: number | null; n: number | null }>;

export function ttsRowValues(own: TtsTotals, opp: TtsTotals, perspective: TtsPerspective): TtsRowValues {
  return Object.fromEntries(TTS_ITEMS.map((i) => [i, ttsPerspectiveValues(own, opp, perspective, i)])) as TtsRowValues;
}

/** 表示: 小数2桁。+/- は符号を付ける（丸めて0になる値は符号なしの 0.00）。値が無ければ「-」 */
function formatTtsNumber(v: number | null, perspective: TtsPerspective): string {
  if (v === null) return "-";
  const r = Number(v.toFixed(2));
  const text = Math.abs(r).toFixed(2);
  if (r === 0) return text;
  return r < 0 ? `-${text}` : perspective === "diff" ? `+${text}` : text;
}
export const formatTtsSeconds = formatTtsNumber;
/** 本数・件数（整数。+/- は符号付き） */
export function formatTtsCount(v: number | null, perspective: TtsPerspective): string {
  if (v === null) return "-";
  return perspective === "diff" && v > 0 ? `+${v}` : String(v);
}
export const formatTtsPct = formatTtsNumber;

/** 導出データの無いシーズンの注記（表は「-」にする） */
export const TTS_UNSUPPORTED_NOTE = `Time to Shot は ${TTS_FIRST_SEASON} シーズン以降だけです（それより前のシーズンは「-」にしています）。`;
