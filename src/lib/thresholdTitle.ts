// ランキング > 個人 > 達成記録の見出し・保存ファイル名の条件の文（「20得点以上かつ10アシスト以上」。DESIGN.md 569章）。
// 条件を選ぶ欄・表の中・ほかのページの書き方（statConditions.ts の mergedStatConditionLabels）は変えないので、達成記録だけの文をここで作る
import { formatMinutesColon } from "./minutesFormat";
import { statJa } from "./statNames";
import { activeStatConditions, type StatConditionItem, type StatConditionsState } from "./statConditions";

/** 見出しを折り返してよい位置の目印（幅のない空白。ConditionTitle がここで分ける） */
export const TITLE_BREAK = "\u200B";
/** 「FG%」と値の間は、折り返さない空白にする */
const NBSP = "\u00A0";

/** 値の書き方。low・high は書式を済ませた値、op は「以上」「以下」（範囲のときは high があり op は空） */
type Phrase = (value: string, op: string) => string;

/** 「20得点以上」（値→呼び名） */
const counted = (noun: string): Phrase => (v, op) => `${v}${noun}${op}`;
/** 「3P成功5本以上」（呼び名→値→助数詞） */
const named = (noun: string, unit = ""): Phrase => (v, op) => `${noun}${v}${unit}${op}`;
/** 「FG% 50%以上」（略称のまま） */
const abbr = (label: string, unit = ""): Phrase => (v, op) => `${label}${NBSP}${v}${unit}${op}`;

const PHRASES: Record<string, Phrase> = {
  min: named(statJa("MIN")),
  pts: counted(statJa("PTS")),
  fgm: named("FG成功", "本"),
  fga: named("FG試投", "本"),
  fgPct: abbr("FG%", "%"),
  "2pm": named("2P成功", "本"),
  "2pa": named("2P試投", "本"),
  "2pPct": abbr("2P%", "%"),
  tpm: named("3P成功", "本"),
  tpa: named("3P試投", "本"),
  tpPct: abbr("3P%", "%"),
  ftm: named("FT成功", "本"),
  fta: named("FT試投", "本"),
  ftPct: abbr("FT%", "%"),
  efgPct: abbr("eFG%", "%"),
  tsPct: abbr("TS%", "%"),
  oreb: named(statJa("OR"), "本"),
  dreb: named(statJa("DR"), "本"),
  reb: counted(statJa("TR")),
  ast: counted(statJa("AST")),
  astTov: abbr("AST/TOV"),
  stl: counted(statJa("STL")),
  blk: counted(statJa("BLK")),
  stocks: abbr("STOCKS"),
  blockedAgainst: named(statJa("BSR"), "本"),
  foulsDrawn: named(statJa("FD"), "回"),
  eff: abbr("EFF"),
  plusMinus: named(statJa("+/-")),
  pc: named(statJa("PC")),
  pt2in: (v, op) => `ペイント内${v}得点${op}`,
  ptfb: (v, op) => `速攻で${v}得点${op}`,
  pt2nd: (v, op) => `セカンドチャンスで${v}得点${op}`,
  ptsOffTov: (v, op) => `ターンオーバーから${v}得点${op}`,
  dunks: named(statJa("DUNK"), "本"),
  basketCounts: named(statJa("AND1"), "回"),
  astedPct: named(statJa("%PTSAST"), "%"),
  tov: counted(statJa("TOV")),
  pf: counted(statJa("F")),
  ddCats: (v, op) => `2桁の部門${v}つ${op}`,
};

/** 範囲（下限と上限の両方）でも、条件が1つでも、同じ書き方の関数に値の部分だけを変えて渡す */
function phrase<R>(item: StatConditionItem<R>, lower: number | null, upper: number | null): string {
  if (item.key === "ddCats" && upper === null && lower === 2) return "ダブルダブル";
  if (item.key === "ddCats" && upper === null && lower === 3) return "トリプルダブル";
  const text = (v: number) => (item.kind === "minutes" ? formatMinutesColon(v) : String(Number(v.toFixed(3))));
  const write = PHRASES[item.key] ?? abbr(item.label, item.suffix);
  if (lower !== null && upper !== null) return write(`${text(lower)}〜${text(upper)}`, "");
  return lower !== null ? write(text(lower), "以上") : write(text(upper!), "以下");
}

/**
 * しきい値の条件の文。「すべて」は「かつ」でつなぎ、同じ項目の下限と上限は1つにまとめる（「10〜19得点」）。
 * 「どれか」は「または」でつなぎ、まとめない（まとめると意味が変わる）。折り返してよい位置（つなぎの前）に TITLE_BREAK を入れる
 */
export function thresholdTitleText<R>(state: StatConditionsState, items: readonly StatConditionItem<R>[]): string {
  const groups: { key: string; item: StatConditionItem<R>; lower: number | null; upper: number | null }[] = [];
  for (const { condition, item, threshold } of activeStatConditions(state, items)) {
    let g = state.match === "all" ? groups.find((x) => x.key === item.key) : undefined;
    if (!g) {
      g = { key: item.key, item, lower: null, upper: null };
      groups.push(g);
    }
    if (condition.op === "gte") g.lower = g.lower === null ? threshold : Math.max(g.lower, threshold);
    else g.upper = g.upper === null ? threshold : Math.min(g.upper, threshold);
  }
  const joiner = state.match === "any" ? "または" : "かつ";
  return groups.map((g) => phrase(g.item, g.lower, g.upper)).join(`${TITLE_BREAK}${joiner}`);
}

/**
 * 保存ファイル名に入れる形。折り返しの目印を外し、空白をふつうの空白に戻す。
 * 時間の「:」は「∶」にする（ファイル名を作る処理は、半角・全角の「:」より前を見出しとして捨てるため、「30:00以下」が「00以下」になる）
 */
export function thresholdFilenameText(text: string): string {
  return text.replaceAll(TITLE_BREAK, "").replaceAll(NBSP, " ").replaceAll(":", "∶");
}
