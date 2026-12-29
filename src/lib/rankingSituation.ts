// ランキング（シーズン成績・個人／チーム）の「シチュエーション」。画面だけの部品（保存キーの対象外）。
// 場面の一覧・呼び名・判定は、全選手スタッツ（playerSituationGroups.ts）・全チームスタッツのシチュエーション別（teamSituationGroups.ts）と同じ部品を使う。
// 個人＝試合区分・詳細フィルタで絞ったその選手の試合で場面を決める（playerTenureScope）。
// チーム＝試合区分で絞ったチームの試合で場面を決め、対象期間などで絞った試合との両方に当てはまる試合を残す。
import type { DivisionHistoryFile, TeamGameLog } from "../../shared/types";
import type { League } from "./league";
import type { BackToBackGame, BiweekPeriod } from "./situational";
import type { OpponentRecords } from "./opponentStrength";
import { buildTeamSituationGroupDefs } from "./teamSituationGroups";
import { findSituationRow, situationText } from "./playerSituationGroups";
import { BIWEEK_GROUP_KEY } from "./biweekSituation";
import { DIVISION_LABELS } from "./divisionGroups";
import { COMPARE_LABEL, previousSeason } from "./seasonCompare";
import type { FilterAxis } from "./filterAxes";
import { stringParam } from "./urlState";

/** URL の sit（「グループ:行」。全選手スタッツ・全チームスタッツと同じ書き方）。書かなければ「指定なし」 */
export const RANK_SITUATION_PARAM = stringParam("sit", "", (v) => /^\w+:\w+$/.test(v));

/** 集計に渡す場面。渡さない呼び出し元（比較・チーム詳細の順位など）では何も変わらない */
export interface RankSituation {
  /** "" は「指定なし」 */
  value: string;
  biweekPeriods: readonly BiweekPeriod[];
}

type AnyGroup = { key: string; label: string; rows: { key: string; label: string }[] };

export interface RankSituationState {
  /** 選択欄に出す場面（行の無いグループは除く） */
  groups: AnyGroup[];
  active: boolean;
  /** 選んでいる場面の名前。指定なし・一覧に無いときは null */
  label: string | null;
  /** 選んだ場面が、このシーズンの一覧に無い（材料を読み終えたあとだけ true） */
  missing: boolean;
}

export function rankSituationState(groups: readonly AnyGroup[], value: string, active: boolean, ready: boolean): RankSituationState {
  const shown = groups.filter((g) => g.rows.length > 0);
  // 型はチームと個人で判定の引数だけが違う。ここではキーと名前しか使わない
  const found = value ? findSituationRow(shown as unknown as Parameters<typeof findSituationRow>[0], value) : null;
  return { groups: shown, active, label: found ? situationText(found.group, found.row) : null, missing: value !== "" && ready && !found };
}

/** チームの、場面に当てはまる試合のキー。typed は試合区分で絞ったそのチームの試合（直近N試合・月はこの中で決まる） */
export function teamSituationKeys(
  typed: TeamGameLog[],
  teamId: string,
  value: string,
  ctx: {
    season: string;
    league: League;
    divisionHistory: DivisionHistoryFile | null | undefined;
    opponentRecords: OpponentRecords | undefined;
    backToBack: Map<string, Map<string, BackToBackGame>> | undefined;
    biweekPeriods: readonly BiweekPeriod[];
  },
): Set<string> {
  const [groupKey, rowKey] = value.split(":");
  const row = buildTeamSituationGroupDefs({ scopedLogs: typed, teamId, ...ctx })
    .find((g) => g.key === groupKey)
    ?.rows.find((r) => r.key === rowKey);
  return new Set(row ? typed.filter((g) => row.predicate(g)).map((g) => g.scheduleKey) : []);
}

export function rankSituationAxis(state: RankSituationState, value: string, onChange: (v: string) => void, disabledReason: string | undefined): FilterAxis {
  return {
    kind: "select",
    id: "situation",
    label: "シチュエーション",
    tier: "primary",
    value: state.label ? value : "",
    defaultValue: "",
    onChange,
    chipValue: state.label ?? undefined,
    disabledReason,
    options: [
      { value: "", label: "指定なし" },
      ...state.groups.flatMap((g) => g.rows.map((r) => ({ value: `${g.key}:${r.key}`, label: r.label, group: g.label }))),
    ],
  };
}

/** 前のシーズンに同じ場面が無く、前シーズン比較を選べない理由（選べるときは null） */
export function situationCompareReason(value: string, season: string, prevDivisions: readonly string[] | null): string | null {
  const [group, row] = value.split(":");
  if (group === BIWEEK_GROUP_KEY) return `バイウィークの区間は日付がシーズンごとに違い、前のシーズンには当てはめられないため、${COMPARE_LABEL}は選べません。`;
  if (group === "division" && row && prevDivisions && !prevDivisions.includes(row)) {
    return `${DIVISION_LABELS[row as keyof typeof DIVISION_LABELS] ?? "この地区"}は${previousSeason(season) ?? "前のシーズン"}にない地区のため、${COMPARE_LABEL}は選べません。`;
  }
  return null;
}
