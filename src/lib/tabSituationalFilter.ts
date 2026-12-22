import { useEffect, useMemo } from "react";
import { usePageState } from "./pageStateCache";
import { HALF_VALUES, situationalAxes, type FilterAxis, type SituationalAxesContext } from "./filterAxes";
import { situationalFilterLabels } from "./conditionLabels";
import { halfNotReachedText } from "./seasonHalves";
import { useDropUnavailableHalf } from "./useDropUnavailableHalf";
import type { SeasonGameTypeFilter } from "../../shared/gameType";
import { filterGameLogs, isDefaultFilter, type OpponentRecords, type OwnTeamResolver, type SituationalFilter } from "./situational";
import type { DivisionHistoryFile } from "../../shared/types";
import type { League } from "./league";

/**
 * タブごとの詳細フィルタ（対象期間・会場・勝敗・対戦地区・月・年明け前後・曜日・点差・対戦相手の勝率）。DESIGN.md 517章。
 * 選手スタッツタブ・比較タブと同じ軸（situationalAxes）と判定（filterGameLogs）を、タブの部品に渡しやすい形にまとめる。
 * 試合を絞るだけで、集計は今の部品のまま（絞った試合ログを渡す）
 */
export interface TabSituationalFilter {
  season: string;
  filter: SituationalFilter;
  /** 何か選んでいるか */
  active: boolean;
  /** FilterBar に足す軸 */
  axes: FilterAxis[];
  /** タイトル・保存画像のサブタイトルに足す書き方（選んでいないときは空） */
  labels: string[];
  /** 詳細フィルタを初期に戻す（「すべてクリア」から呼ぶ） */
  clear: () => void;
  /** 前半戦・後半戦の選択だけを「シーズン全体」に戻す（ポストシーズンだけを選んだとき） */
  dropHalf: () => void;
  /** 後半戦を選んでいて、そのチームがまだ届いていないときの説明（halfNotReachedText） */
  notReachedText: (teamId: string | undefined) => string | null;
  /**
   * 試合ログを絞る（日付の昇順に並べてから。直近N試合はその並びの最後のN試合。出場0分の試合は外れる）。
   * 選んでいないときは、渡したログをそのまま返す
   */
  apply: <T extends FilterableLog>(logs: readonly T[], ownTeamOf: OwnTeamResolver) => T[];
}

type FilterableLog = {
  date: string;
  win: boolean;
  gameType: "regular" | "playoff";
  min: number;
  isHome: boolean;
  opponentTeamId: string;
  scheduleKey: string;
};

const INITIAL: SituationalFilter = { range: { kind: "all" } };

export function sortLogsByDate<T extends { date: string; scheduleKey: string }>(logs: readonly T[]): T[] {
  return [...logs].sort((a, b) => a.date.localeCompare(b.date) || a.scheduleKey.localeCompare(b.scheduleKey));
}

export function useTabSituationalFilter(
  stateKey: string,
  ctx: {
    season: string;
    league: League;
    opponentRecords: OpponentRecords | undefined;
    divisionHistory: DivisionHistoryFile | null | undefined;
    opponentDivisions: SituationalAxesContext["opponentDivisions"];
  },
): TabSituationalFilter {
  const [filter, setFilter] = usePageState<SituationalFilter>(stateKey, INITIAL);
  const { season, league, opponentRecords, divisionHistory, opponentDivisions } = ctx;
  const halves = opponentRecords?.halves;
  useDropUnavailableHalf(filter, setFilter, halves, false);
  // 部品の useMemo が毎回作り直されないよう、条件が変わったときだけ作り直す
  return useMemo(() => {
    const active = !isDefaultFilter(filter);
    const axes = situationalAxes(filter, setFilter, {
      halves,
      opponentWinRateSupported: !!opponentRecords,
      opponentLatestWinRateSupported: !!opponentRecords?.latestWinRates,
      ownTeamDivisionSupported: !!divisionHistory,
      opponentDivisions,
    });
    const labels = active ? situationalFilterLabels(filter, { season }) : [];
    const apply = <T extends FilterableLog>(logs: readonly T[], ownTeamOf: OwnTeamResolver): T[] =>
      active
        ? filterGameLogs(sortLogsByDate(logs), { ...filter, includePlayoffs: true }, opponentRecords, divisionHistory, season, ownTeamOf, league)
        : [...logs];
    return { season, filter, active, axes, labels, clear: () => setFilter(INITIAL), dropHalf: () => setFilter((f) => ({ ...f, range: { kind: "all" } })), notReachedText: (teamId) => halfNotReachedText(filter.range, halves, teamId), apply };
    // opponentDivisions は呼び出しごとに作る配列なので、中身で比べる
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, setFilter, halves, opponentRecords, divisionHistory, season, league, (opponentDivisions ?? []).join(",")]);
}

/**
 * タブの試合種別に合わせる（561章）。前半戦・後半戦はレギュラーシーズンだけなので、
 * 「ポストシーズン」だけのときは選択肢を出さず、選んでいれば戻す。「合算」のときは呼び名にレギュラーシーズンだけと添える
 */
export function useHalfForGameType(situational: TabSituationalFilter, gameType: SeasonGameTypeFilter): TabSituationalFilter {
  const half = situational.filter.range.kind === "half";
  const drop = half && gameType === "playoff";
  useEffect(() => {
    if (drop) situational.dropHalf();
    // situational は呼び出しごとに変わりうるので、戻すかどうかだけで動かす
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drop]);
  return useMemo(() => {
    if (gameType === "regular") return situational;
    const axes =
      gameType === "playoff"
        ? situational.axes.map((a) => (a.kind === "select" && a.id === "s.range" ? { ...a, options: a.options.filter((o) => !HALF_VALUES.includes(o.value)) } : a))
        : situational.axes;
    const labels = half && situational.active ? situationalFilterLabels(situational.filter, { season: situational.season, gameType }) : situational.labels;
    return { ...situational, axes, labels };
  }, [situational, gameType, half]);
}
