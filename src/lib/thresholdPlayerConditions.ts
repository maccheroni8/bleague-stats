// ランキング > 個人 > 達成記録の「選手の条件」（年齢・身長など。DESIGN.md 573章）。1試合ごとの条件（しきい値）とは別に、選手そのものを絞り込む。
//
// 項目・呼び名・値はシーズン成績ランキングのスタッツの条件と同じ部品（playerConditionItems.ts のプロフィールとキャリア）。
// 絞り込みは、達成試合数・連続記録・年齢を今までどおり集計し終わった行（1選手1行）に対して行い、順位を付け直す。
// 試合を抜くのではないので、連続記録が選手の条件で途中で切れたり、達成率の分母が変わったりしない。
// しきい値が「どれか」でも、選手の条件は必ずすべて満たす（URLに合わせ方を持たない）。通信・画面の部品を含まない純粋な部分（検証スクリプトからも使う）。
import type { PlayerCareerCounts, PlayerSummary } from "../../shared/types";
import { mapConditionDefs, playerCareerConditionDefs, playerProfileConditionDefs, CAREER_CONDITION_KEY_PREFIX } from "./playerConditionItems";
import {
  DEFAULT_STAT_CONDITIONS,
  activeStatConditions,
  buildStatConditionItems,
  mergedStatConditionLabels,
  parseDisplayedValue,
  statConditionMatcher,
  type StatConditionItem,
  type StatConditionsState,
} from "./statConditions";
import { statConditionsParam, type UrlCodec } from "./urlState";

/** 選手1人の、条件に使う値の元。シーズンの表は players.json の行、全シーズンの表は選手マスタの行（今の登録の値） */
export interface ThresholdPlayer {
  profile: Pick<PlayerSummary, "heightCm" | "weightKg" | "birthDate" | "profileFallback">;
  career?: PlayerCareerCounts;
}

export const DEFAULT_PLAYER_CONDITIONS: StatConditionsState = DEFAULT_STAT_CONDITIONS;

/** URL は `plc=height.ge.200,age.le.25`（しきい値の sc と同じ書き方。いつも「すべて満たす」なので合わせ方は持たない） */
export const PLAYER_CONDITIONS_KEY = "plc";
export const thresholdPlayerParam: UrlCodec<StatConditionsState> = {
  keys: [PLAYER_CONDITIONS_KEY],
  read: (p) => {
    const raw = p.get(PLAYER_CONDITIONS_KEY);
    return raw ? statConditionsParam.read(new URLSearchParams({ sc: raw })) : undefined;
  },
  write: (p, v) => {
    const own = new URLSearchParams();
    statConditionsParam.write(own, { match: "all", conditions: v.conditions });
    const sc = own.get("sc");
    if (sc) p.set(PLAYER_CONDITIONS_KEY, sc);
  },
};

export const AGE_CONDITION_OFF_REASON = "達成時の年齢と重なるため選べません";

/**
 * 選べる項目。season は年齢を数えるシーズン（シーズンの表はそのシーズン、全シーズンの表は今のシーズン＝今日の年齢）。
 * ageOff: 「達成時の年齢」の表では、年齢の条件は意味が重なるので使わない（理由を出し、ほかの表に戻れば効く）
 */
export function thresholdPlayerItems(season: string, allTime: boolean, ageOff: boolean): StatConditionItem<ThresholdPlayer>[] {
  const defs = [
    ...mapConditionDefs(playerProfileConditionDefs(season), (r: ThresholdPlayer) => r.profile as PlayerSummary),
    ...playerCareerConditionDefs((p) => (p as unknown as ThresholdPlayer).career).map((d) => ({
      ...d,
      display: (r: ThresholdPlayer) => d.display(r as unknown as PlayerSummary),
      displayOther: undefined,
    })),
  ].map((d) => ({
    ...d,
    // 単位は「cm」だけにする（選手の条件はどれも選手ごとに1つの値で、「シーズン通算」と断る必要が無い）
    seasonTotal: false,
    disabledReason: ageOff && d.key === "age" ? AGE_CONDITION_OFF_REASON : undefined,
  }));
  return buildStatConditionItems(defs, [], null).map((i) => (allTime && i.key === "age" ? { ...i, unit: "歳・今の年齢", shortLabel: "今の年齢" } : i));
}

/** キャリアの条件を使っているか（player-careers.json を読むか） */
export function usesCareer(state: StatConditionsState, items: readonly StatConditionItem<ThresholdPlayer>[]): boolean {
  return activeStatConditions(state, items).some((c) => c.item.key.startsWith(CAREER_CONDITION_KEY_PREFIX));
}

/** サブタイトルの書き方（「身長200cm以上」「年齢25〜30歳」）。身長・体重・年齢は呼び名と値の間を空けない。キャリアはランキングと同じ「在籍シーズン 2シーズン以上」 */
export function playerConditionLabels(state: StatConditionsState, items: readonly StatConditionItem<ThresholdPlayer>[]): string[] {
  return mergedStatConditionLabels({ ...state, match: "all" }, items, { mergeByKey: true }).map((l) => l.replace(/^([^\x20-\x7e]+) (?=[\d.〜-]+(cm|kg|歳))/, "$1"));
}

export type PlayerVerdict = "pass" | "fail" | "unknown";

/**
 * 選手が条件に合うか。値の登録が無い項目があり、ほかの条件は満たしているときは unknown（0として数えない）。missing は登録の無い項目
 */
export function playerConditionJudge(
  state: StatConditionsState,
  items: readonly StatConditionItem<ThresholdPlayer>[],
): ((p: ThresholdPlayer | undefined) => { verdict: PlayerVerdict; missing: string[] }) | null {
  const active = activeStatConditions(state, items).map(({ condition, item }) => ({ item, ok: statConditionMatcher({ match: "all", conditions: [condition] }, items)! }));
  if (active.length === 0) return null;
  return (p) => {
    const missing = new Set<string>();
    for (const { item, ok } of active) {
      if (!p || parseDisplayedValue(item.display(p), item.kind) === null) missing.add(item.key === "age" ? "生年月日" : item.key.startsWith(CAREER_CONDITION_KEY_PREFIX) ? "経歴" : item.label);
      else if (!ok(p)) return { verdict: "fail", missing: [] };
    }
    return missing.size > 0 ? { verdict: "unknown", missing: [...missing] } : { verdict: "pass", missing: [] };
  };
}

export interface PlayerFiltered<T> {
  rows: T[];
  /** 値の登録が無いため外した選手の数（ほかの条件は満たし、条件が無ければ表に載る選手だけ） */
  unknown: number;
  /** 登録の無い項目（「身長」「生年月日」） */
  missing: string[];
}

/** 並べ終わった行（1選手1行）を選手の条件で絞り、順位を付け直す（同じ値は同じ順位、次はその分飛ばす） */
export function filterRowsByPlayer<T extends { rank: number; value: number; playerId: string }>(
  rows: readonly T[],
  judge: NonNullable<ReturnType<typeof playerConditionJudge>>,
  playerOf: (id: string) => ThresholdPlayer | undefined,
): PlayerFiltered<T> {
  const missing = new Set<string>();
  let unknown = 0;
  const out: T[] = [];
  for (const row of rows) {
    const j = judge(playerOf(row.playerId));
    if (j.verdict === "unknown") {
      unknown += 1;
      for (const m of j.missing) missing.add(m);
    }
    if (j.verdict !== "pass") continue;
    const prev = out[out.length - 1];
    out.push({ ...row, rank: prev && prev.value === row.value ? prev.rank : out.length + 1 });
  }
  return { rows: out, unknown, missing: [...missing] };
}
