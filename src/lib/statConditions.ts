/**
 * スタッツの条件（詳細フィルタ）。「項目・以上/以下・値」の行を並べ、「すべて満たす／どれかを満たす」で組み合わせて、
 * 個人一覧・チーム一覧・ランキングの行を絞り込む（DESIGN.md 162章）。
 *
 * 判定は「表に出している値」で行う。各ページは、表の列と同じ表示（display）を返す項目（StatConditionItem）を渡し、
 * ここで表示の文字列を数値に読み直して比べる。平均/合計・Q別/前後半・シチュエーション別の絞り込みを選んでいれば、
 * 表と同じくその値で判定される。% は「35」と入れれば35%、MIN は「20」（=20:00）・「20:15」（分:秒）・「20.5」（小数の分）のどれでも入れられる。
 * 表示（単位・タイトル・チップ）は常に「分:秒」（20:15。サイト全体の時間の書式。CLAUDE.md）。URLには入力した文字列のまま持つ
 */
import { formatMinutesColon } from "./minutesFormat";


/** gte＝以上・lte＝以下・rank＝その項目のランキングで◯位以上（同率を含む。順位を出せる項目だけ。図解の選手の詳細フィルタ） */
export type StatConditionOp = "gte" | "lte" | "rank";
export type StatConditionMatch = "all" | "any";

export interface StatCondition {
  id: number;
  key: string;
  op: StatConditionOp;
  /** 入力欄の文字列そのまま（空・数値でない行は判定に使わない） */
  value: string;
}

export interface StatConditionsState {
  match: StatConditionMatch;
  conditions: StatCondition[];
}

export const DEFAULT_STAT_CONDITIONS: StatConditionsState = { match: "all", conditions: [] };

export const STAT_CONDITION_OP_LABELS: Record<StatConditionOp, string> = { gte: "以上", lte: "以下", rank: "位以上" };
export const STAT_CONDITION_MATCH_LABELS: Record<StatConditionMatch, string> = { all: "すべて満たす", any: "どれかを満たす" };

/** 値の読み方。pct は「35.0%」、winPct は勝率の「.750」（どちらも%の数で比べる）、minutes は「20:15」 */
export type StatValueKind = "count" | "rate" | "pct" | "winPct" | "minutes" | "fixed";

/** 条件に選べる項目1つ（ページが表の列から作る） */
export interface StatConditionItem<R> {
  key: string;
  label: string;
  /** 選択肢の区切り（Traditional・opp Traditional・Shooting 等） */
  group: string;
  kind: StatValueKind;
  /** 条件の行に出す単位（「分:秒・1試合平均」「%」「シーズン通算」等） */
  unit: string;
  /** タイトルの書き出しで値の後ろに付ける単位（「%」「cm」等。MINは値そのものが「20:15」の形なので付けない） */
  suffix: string;
  /** 表と同じ表示の文字列（値が無ければ「-」） */
  display: (row: R) => string;
  /**
   * 負の値になりうる項目（+/-・NetRtg など）か。スマホの数字キーボードに「−」が無いので、条件の欄に「−」ボタンを出す項目の目印
   * （表の値のどれかが「-3」「+3」の形。DESIGN.md 339章）。省略は false
   */
  signed?: boolean;
  /** タイトル（保存画像のサブタイトル）に書く短い名前（「3PM」「2PM」等の略語）。省略は label を略語に直したもの */
  shortLabel?: string;
  /** その行のランキングでの順位（同率は同じ順位）。順位を出せる項目だけが持つ（図解の選手の詳細フィルタ）。出せない行は null */
  rankOf?: (row: R) => number | null;
  /** タイトルに書く値の文言（「0.5」→「チームの試合数の半分」等）。省略は数値そのまま */
  thresholdText?: (v: number) => string;
  /** 今は使えない理由。あるとき、この項目の条件は判定にもタイトルにも使わない（設計書559章） */
  disabledReason?: string;
}

/** 項目を作るための定義。display は今の平均/合計のもの、displayOther は平均/合計を逆にしたもの（あれば、カウント系かの判定に使う） */
export interface StatConditionItemDef<R> {
  key: string;
  label: string;
  group: string;
  display: (row: R) => string;
  displayOther?: (row: R) => string;
  /** シーズン通算の値で判定する項目（シューティング・プロフィール・キャリア・シーズン値のEFF/PER/PPP）。単位に「シーズン通算」と出す */
  seasonTotal?: boolean;
  /** 単位を固定する項目（身長の cm 等） */
  fixedSuffix?: string;
  disabledReason?: string;
}

export const DISPLAY_MODE_UNIT: Record<string, string> = { perGame: "1試合平均", total: "合計", per30: "30分換算" };

const MINUTES_RE = /^(\d+):(\d{2})$/;
const WIN_PCT_RE = /^\d?\.\d{3}$/;

function normalizeDigits(text: string): string {
  return text
    .replace(/[０-９．－＋：]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[−–—]/g, "-")
    .replace(/,/g, "")
    .trim();
}

/** 表示の文字列を、条件と比べる数値に読み直す。値が無い（「-」等）ときは null */
export function parseDisplayedValue(text: string, kind: StatValueKind): number | null {
  const t = normalizeDigits(text);
  if (kind === "minutes") {
    const m = MINUTES_RE.exec(t);
    if (m) return Number(m[1]) + Number(m[2]) / 60;
  }
  if (kind === "winPct" && WIN_PCT_RE.test(t)) return Number(t) * 100;
  const m = /[-+]?\d+(?:\.\d+)?/.exec(t);
  if (!m) return null;
  return Number(m[0]);
}

/** 入力欄の「20:15」（分:秒。秒は1〜2桁で0〜59。「5:5」は5:05、「20:」は20:00）。分で返す */
const MINUTES_INPUT_RE = /^(\d+):([0-5]?\d)?$/;

/**
 * 入力欄の文字列を数値にする（全角数字・「％」「分」付きも受け付ける）。数値でなければ null。
 * 「20:15」（分:秒）は20.25（分）。コロンの形がどの項目で使えるかは parseConditionInputFor が見る
 */
export function parseConditionInput(text: string): number | null {
  const t = normalizeDigits(text).replace(/[%％分]$/, "");
  const clock = MINUTES_INPUT_RE.exec(t);
  if (clock) return Number(clock[1]) + Number(clock[2] ?? 0) / 60;
  if (t === "" || !/^[-+]?\d*(?:\.\d+)?$/.test(t) || t === "-" || t === "+") return null;
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
}

/** 項目の種類を踏まえて読む。「20:15」の形は MIN（minutes）の項目だけで使える（ほかの項目では数値として読まない） */
export function parseConditionInputFor(text: string, kind: StatValueKind | undefined): number | null {
  if (kind !== "minutes" && normalizeDigits(text).includes(":")) return null;
  return parseConditionInput(text);
}

/** 表示の文字列が符号つきの数値（「-3」「+3」「−3.5」）か。値が無いときの「-」だけは含めない */
export function isSignedDisplay(text: string): boolean {
  return /^[-+−－＋]\s?[\d０-９.．]/.test(text.trim());
}

/** 負の値になりうる項目か（見本の行の表示に、符号つきの値が1つでもあるか） */
function detectSigned<R>(def: StatConditionItemDef<R>, rows: readonly R[]): boolean {
  for (const r of rows) if (isSignedDisplay(def.display(r))) return true;
  return false;
}

function detectKind<R>(def: StatConditionItemDef<R>, rows: readonly R[]): StatValueKind {
  if (def.fixedSuffix !== undefined) return "fixed";
  const sample = rows.slice(0, 40);
  const shown = sample.map((r) => normalizeDigits(def.display(r))).filter((t) => t !== "" && t !== "-");
  if (shown.some((t) => t.endsWith("%"))) return "pct";
  if (shown.some((t) => MINUTES_RE.test(t))) return "minutes";
  if (shown.length > 0 && shown.every((t) => WIN_PCT_RE.test(t))) return "winPct";
  if (def.displayOther && sample.some((r) => def.display(r) !== def.displayOther!(r))) return "count";
  return "rate";
}

/**
 * 定義から項目を作る。単位は表示の文字列から決める（「%」で終われば%、「20:15」なら分、平均/合計で値が変わればカウント系）。
 * rows は判定に使う行（単位を決めるための見本にもする）。行が無いときは単位を空にする
 */
export function buildStatConditionItems<R>(
  defs: StatConditionItemDef<R>[],
  rows: readonly R[],
  displayMode: string | null,
): StatConditionItem<R>[] {
  const seen = new Set<string>();
  const items: StatConditionItem<R>[] = [];
  const modeUnit = displayMode ? (DISPLAY_MODE_UNIT[displayMode] ?? "") : "";
  for (const def of defs) {
    if (seen.has(def.key)) continue;
    seen.add(def.key);
    const kind = detectKind(def, rows);
    const suffix =
      kind === "fixed" ? (def.fixedSuffix ?? "") : kind === "pct" || kind === "winPct" ? "%" : "";
    const base =
      kind === "fixed"
        ? (def.fixedSuffix ?? "")
        : kind === "pct" || kind === "winPct"
          ? "%"
          : kind === "minutes"
            ? `分:秒${modeUnit ? `・${modeUnit}` : ""}`
            : kind === "count"
              ? modeUnit
              : "";
    const unit = def.seasonTotal ? [base, "シーズン通算"].filter(Boolean).join("・") : base;
    items.push({ key: def.key, label: def.label, group: def.group, kind, unit, suffix, display: def.display, signed: detectSigned(def, rows), disabledReason: def.disabledReason });
  }
  return items;
}

interface ActiveCondition<R> {
  condition: StatCondition;
  item: StatConditionItem<R>;
  threshold: number;
}

/** 判定に使う条件（項目が見つかり、値が数値の行）だけを返す */
export function activeStatConditions<R>(state: StatConditionsState, items: readonly StatConditionItem<R>[]): ActiveCondition<R>[] {
  const byKey = new Map(items.map((i) => [i.key, i]));
  return state.conditions.flatMap((condition) => {
    const item = byKey.get(condition.key);
    if (item?.disabledReason) return [];
    if (condition.op === "rank") {
      // 順位は1以上の整数（順位を出せない項目の行は使わない）
      const n = parseConditionInput(condition.value);
      return item?.rankOf && n !== null && Number.isInteger(n) && n >= 1 ? [{ condition, item, threshold: n }] : [];
    }
    const threshold = parseConditionInputFor(condition.value, item?.kind);
    return item && threshold !== null ? [{ condition, item, threshold }] : [];
  });
}

/** 使える（項目が選べて値が入っている）条件があるか */
export function hasActiveStatConditions<R>(state: StatConditionsState, items: readonly StatConditionItem<R>[]): boolean {
  return activeStatConditions(state, items).length > 0;
}

/** 値が無い行（「-」）は、その条件を満たさない扱いにする */
function satisfies<R>(row: R, c: ActiveCondition<R>): boolean {
  if (c.condition.op === "rank") {
    const r = c.item.rankOf?.(row) ?? null;
    return r !== null && r <= c.threshold;
  }
  const v = parseDisplayedValue(c.item.display(row), c.item.kind);
  if (v === null) return false;
  // 表示の丸めた値で比べる。浮動小数の誤差で「35.0 ≥ 35」が外れないよう、わずかな幅を持たせる
  const eps = 1e-9;
  return c.condition.op === "gte" ? v >= c.threshold - eps : v <= c.threshold + eps;
}

/**
 * 条件を行ごとに判定する関数（使える条件が無ければ null）。大量の行を1件ずつ判定するとき（1試合記録の索引。DESIGN.md 220章）に、
 * 行の配列を作らずに使う。判定は filterByStatConditions と同じ
 */
export function statConditionMatcher<R>(state: StatConditionsState, items: readonly StatConditionItem<R>[]): ((row: R) => boolean) | null {
  const active = activeStatConditions(state, items);
  if (active.length === 0) return null;
  return state.match === "any" ? (row) => active.some((c) => satisfies(row, c)) : (row) => active.every((c) => satisfies(row, c));
}

export function filterByStatConditions<R>(rows: readonly R[], state: StatConditionsState, items: readonly StatConditionItem<R>[]): R[] {
  const active = activeStatConditions(state, items);
  if (active.length === 0) return [...rows];
  return rows.filter((row) =>
    state.match === "any" ? active.some((c) => satisfies(row, c)) : active.every((c) => satisfies(row, c)),
  );
}

/** 条件のキーから、判定に要る項目の区切り（group）を引く。試合ログの読み込みが要るかどうか等の判断に使う */
export function activeStatConditionKeys(state: StatConditionsState): string[] {
  return state.conditions.filter((c) => parseConditionInput(c.value) !== null).map((c) => c.key);
}

/** タイトルに書き出す条件の文言（「MIN 20:15以上」「3P% 35%以上」等）。1条件＝1ラベル */
export function statConditionLabels<R>(state: StatConditionsState, items: readonly StatConditionItem<R>[]): string[] {
  return activeStatConditions(state, items).map(
    ({ condition, item, threshold }) =>
      condition.op === "rank"
        ? `${item.label} ${threshold}位以上`
        : `${item.label} ${item.kind === "minutes" ? formatMinutesColon(threshold) : `${formatThreshold(threshold)}${item.suffix}`}${STAT_CONDITION_OP_LABELS[condition.op]}`,
  );
}

function formatThreshold(v: number): string {
  return String(Number(v.toFixed(3)));
}

/** タイトルでの条件どうしのつなぎ（「すべて」は「／」、「どれか」は「または」） */
export function statConditionJoiner(match: StatConditionMatch): string {
  return match === "any" ? " または " : "／";
}

/** フィルタの「適用中」のチップ・タイトルで使う1行の文言 */
export function statConditionsSummary<R>(state: StatConditionsState, items: readonly StatConditionItem<R>[]): string {
  return statConditionLabels(state, items).join(statConditionJoiner(state.match));
}

let nextConditionId = 1;
export function newStatCondition(key: string): StatCondition {
  nextConditionId += 1;
  return { id: Date.now() * 1000 + nextConditionId, key, op: "gte", value: "" };
}

/** ConditionTitle の statConditions に渡す形 */
export function statConditionsTitle<R>(state: StatConditionsState, items: readonly StatConditionItem<R>[]): { labels: string[]; joiner: string } {
  return { labels: statConditionLabels(state, items), joiner: statConditionJoiner(state.match) };
}


// ---- ランキング用: 同じ項目の条件を1つにまとめたタイトルの書き方（DESIGN.md 478章）----

/** 長い項目名（チームの1試合記録の「3ポイント成功数」等）を、タイトルに書く略語にする。該当しなければそのまま */
const SHORT_STAT_LABELS: Record<string, string> = {
  フィールドゴール成功数: "FGM",
  フィールドゴール試投数: "FGA",
  フィールドゴール成功率: "FG%",
  "2ポイント成功数": "2PM",
  "2ポイント試投数": "2PA",
  "2ポイント成功率": "2P%",
  "3ポイント成功数": "3PM",
  "3ポイント試投数": "3PA",
  "3ポイント成功率": "3P%",
  フリースロー成功数: "FTM",
  フリースロー試投数: "FTA",
  フリースロー成功率: "FT%",
};
export function shortStatLabel(label: string): string {
  return SHORT_STAT_LABELS[label] ?? label;
}

/** 掲載基準の行（ランキングの詳細フィルタで最初から入っている条件。criterion.ts）の項目のキー */
export const CRITERION_KEY = "crit";

export interface MergedLabelOptions {
  /** 掲載基準の最初の値（基準のない項目は null・省略）。基準を外している（下限なし）ときに「掲載基準なし」と書くために使う */
  criterionSeed?: number | null;
  /** 掲載基準が最初のままでも書く（シーズン成績。1試合記録は最初のままなら書かない） */
  showDefaultCriterion?: boolean;
  /** 1試合平均などの小数の項目（rate）は、整数の値も「1.0」と書く（図解。上限の 1.49 は丸めない） */
  decimalRate?: boolean;
  /** decimalRate で、平均／合計で値が変わる項目（count）は「1.0」にしない（合計の表示。「PTS 100以上」のまま）。全選手・全チームスタッツ */
  integerCounts?: boolean;
  /** 同じ項目のまとめを、名前ではなく項目のキーで決める（掲載基準の行が無いページ。名前が同じ別の項目〔区切りの違う「FG%」など〕をまとめない） */
  mergeByKey?: boolean;
}

/**
 * ランキングのタイトルに書く条件。同じ項目（略語で同じ名前）の条件は1つにまとめる:
 * 下限だけ「3PM 1.0以上」・下限と上限「3PM 1.0〜1.49」・上限だけ「3PM 1.49以下」（条件の合わせ方が「どれか」のときはまとめず1つずつ）。掲載基準の下限を外していて、同じ項目の条件がほかに無いときは「掲載基準なし」。
 * criterion＝掲載基準の項目の分（出場率と並べて書く）、others＝ほかのスタッツの条件
 */
export function mergedStatConditionParts<R>(state: StatConditionsState, items: readonly StatConditionItem<R>[], opts: MergedLabelOptions = {}): { criterion: string[]; others: string[] } {
  const seed = opts.criterionSeed ?? null;
  const critItem = items.find((i) => i.key === CRITERION_KEY);
  const critLabel = critItem ? (critItem.shortLabel ?? shortStatLabel(critItem.label)) : null;
  interface Group {
    id: string;
    label: string;
    item: StatConditionItem<R>;
    lower: number | null;
    upper: number | null;
    shown: boolean;
  }
  const groups: Group[] = [];
  const rankLabels: string[] = [];
  let criterionLower = false;
  for (const { condition, item, threshold } of activeStatConditions(state, items)) {
    const label = item.shortLabel ?? shortStatLabel(item.label);
    if (condition.op === "rank") {
      rankLabels.push(`${label} ${threshold}位以上`);
      continue;
    }
    // 「どれか」（match=any）のときは、同じ項目の下限と上限をまとめると意味が変わる（3以上 または 5以下 は範囲ではない）ので、条件ごとに1つずつ書く
    const id = state.match === "any" ? `any:${groups.length}` : opts.mergeByKey ? `key:${item.key}` : label;
    let g = groups.find((x) => x.id === id);
    if (!g) {
      g = { id, label, item, lower: null, upper: null, shown: false };
      groups.push(g);
    }
    const isCriterion = condition.key === CRITERION_KEY;
    if (condition.op === "gte") {
      g.lower = g.lower === null ? threshold : Math.max(g.lower, threshold);
      if (isCriterion) criterionLower = true;
    } else {
      g.upper = g.upper === null ? threshold : Math.min(g.upper, threshold);
    }
    // 最初の掲載基準のままの行は、書かない設定のとき「書く対象」に数えない
    const hiddenDefault = isCriterion && !opts.showDefaultCriterion && seed !== null && condition.op === "gte" && threshold === seed;
    if (!hiddenDefault) g.shown = true;
    // 掲載基準の行を含む項目は、値の文言も掲載基準の項目のものを使う
    if (isCriterion) g.item = item;
  }
  const text = (g: Group, v: number) =>
    g.item.thresholdText ? g.item.thresholdText(v) : g.item.kind === "minutes" ? formatMinutesColon(v) : opts.decimalRate && (g.item.kind === "rate" || (g.item.kind === "count" && !opts.integerCounts)) && Number.isInteger(v) ? v.toFixed(1) : formatThreshold(v);
  const unit = (g: Group) => (g.item.kind === "minutes" || g.item.thresholdText ? "" : g.item.suffix);
  const criterion: string[] = [];
  const others: string[] = [];
  for (const g of groups) {
    if (!g.shown) continue;
    let label: string | null = null;
    if (g.lower !== null && g.upper !== null) label = `${g.label} ${text(g, g.lower)}〜${text(g, g.upper)}${unit(g)}`;
    else if (g.lower !== null) label = `${g.label} ${text(g, g.lower)}${unit(g)}以上`;
    else if (g.upper !== null) label = `${g.label} ${text(g, g.upper)}${unit(g)}以下`;
    if (label) (g.label === critLabel ? criterion : others).push(label);
  }
  others.push(...rankLabels);
  // 掲載基準を外している: 同じ項目の条件がほかに無いとき（上限だけでも入れていれば、それが基準）
  if (seed !== null && !criterionLower && !criterion.length) criterion.push("掲載基準なし");
  return { criterion, others };
}

export function mergedStatConditionLabels<R>(state: StatConditionsState, items: readonly StatConditionItem<R>[], opts: MergedLabelOptions = {}): string[] {
  const { criterion, others } = mergedStatConditionParts(state, items, opts);
  return [...criterion, ...others];
}

/** 掲載基準の行の項目の区切り（詳細フィルタの項目の選択肢の見出し） */
export const CRITERION_GROUP = "掲載基準";

/** ConditionTitle の statConditions に渡す形（掲載基準の項目を除いた、同じ項目を1つにまとめた書き方）。掲載基準の分は mergedStatConditionParts の criterion を条件の行に足す */
export function mergedStatConditionsTitle<R>(state: StatConditionsState, items: readonly StatConditionItem<R>[], opts: MergedLabelOptions = {}): { labels: string[]; joiner: string } {
  return { labels: mergedStatConditionParts(state, items, opts).others, joiner: statConditionJoiner(state.match) };
}
