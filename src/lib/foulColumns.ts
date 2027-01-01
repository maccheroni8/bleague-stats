// ファウルの列の出し方（画面専用。DESIGN.md 16-8章・604章）。
// 元の決まりは ruleChange.ts（保存キーの対象なので書き換えない）。ここでは画面の表だけ、次の1点を上書きする:
// - 2026-27以降のシーズンだけの表（split=true）にも、TF（TF1＋TF2。区分の書かれていない記録も含む合計）を出し、TF1 の左に置く。
//   並びは TF・TF1・TF2・FLAG・DISR・DQFOUL。UFOUL は出さないまま
// 2025-26以前を含む表（split=false）は、列も並びも ruleChange.ts のまま。
// 画面・書き出し・条件の後片付けでファウルの列を選ぶときは、ruleChange.ts ではなくここの関数を使う。
// このファイルを保存キーの対象のファイルから import しないこと。
import { foulColumnsSplit, foulKeyVisible as baseFoulKeyVisible } from "./ruleChange";

/** 新旧どちらの表にも出す合計の列 */
const TF_KEY = "tf";
/** split=true の表で、TF を左に置く相手の列 */
const TF_BEFORE_KEY = "tf1";

/** split=true（2026-27以降だけの表）のとき、この列を出すか。ファウル以外の列は常に出す */
export function foulKeyVisible(key: string, split: boolean): boolean {
  return key === TF_KEY || baseFoulKeyVisible(key, split);
}

/** 列の一覧から、表の種類（split）に合わないファウルの列を除く。split=true のときは TF を TF1 の左に置く */
export function filterFoulColumns<T extends { key: string }>(columns: readonly T[], split: boolean): T[] {
  const shown = columns.filter((c) => foulKeyVisible(c.key, split));
  const tf = split ? shown.find((c) => c.key === TF_KEY) : undefined;
  return tf ? withTfColumn(shown, tf) : shown;
}

/** TF の列を TF1 の左に置く（すでにある TF は動かす。TF1 が無い一覧はそのまま） */
export function withTfColumn<T extends { key: string }>(columns: readonly T[], tf: T): T[] {
  const rest = columns.filter((c) => c.key !== TF_KEY);
  const at = rest.findIndex((c) => c.key === TF_BEFORE_KEY);
  return at < 0 ? [...columns] : [...rest.slice(0, at), tf, ...rest.slice(at)];
}

/**
 * 2025-26以前を含む表（tableSplit=false）の、2026-27以降の行・枠の TF か。この組み合わせは以前から順位などを付けていないので、表を変えないために付けないままにする
 * （2026-27 のランキングに TF が加わったため、何もしないと順位や区間の値が新しく出る）
 */
export function isMixedTableTf(key: string, season: string, tableSplit: boolean): boolean {
  return key === TF_KEY && !tableSplit && foulColumnsSplit([season]);
}

/**
 * 選手の区間（Q別・前後半・延長・クラッチタイム）の値が無い項目。選手のピリオド別の索引には TF（合計）しか入っておらず、区分ごとの数は入っていない
 * （チームの索引と試合の生データには入っているので、チームの表と試合詳細は出せる）。0 ではなく値なし（「-」）にし、ランキングの項目・条件には選べない形にする
 */
const PLAYER_PERIOD_UNAVAILABLE_FOUL_KEYS: ReadonlySet<string> = new Set(["tf1", "tf2", "flag", "disr"]);

/** 選手の値で、区間を選んでいるため出せない項目か */
export function playerPeriodFoulUnavailable(key: string, periodActive: boolean): boolean {
  return periodActive && PLAYER_PERIOD_UNAVAILABLE_FOUL_KEYS.has(key);
}

/** スタッツの条件・項目の選択で選べない理由 */
export const PLAYER_PERIOD_FOUL_REASON = "Q別・前後半などを選んでいる間は選べません";
/** 表の下・書き出しの注記 */
export const PLAYER_PERIOD_FOUL_NOTE =
  "Q別・前後半・延長・クラッチタイムを選んだときの選手のTF1・TF2・FLAG・DISRは「-」です（選手の区間ごとの記録には、テクニカルファウルの合計〔TF〕だけがあり、区分ごとの数が無いため）。";
