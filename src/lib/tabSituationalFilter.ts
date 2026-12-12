import { useMemo } from "react";
import { usePageState } from "./pageStateCache";
import { situationalAxes, type FilterAxis, type SituationalAxesContext } from "./filterAxes";
import { situationalFilterLabels } from "./conditionLabels";
import { filterGameLogs, isDefaultFilter, type OpponentRecords, type OwnTeamResolver, type SituationalFilter, type SeasonHalfBoundary } from "./situational";
import type { DivisionHistoryFile } from "../../shared/types";
import type { League } from "./league";

/**
 * タブごとの詳細フィルタ（対象期間・会場・勝敗・対戦地区・月・年明け前後・曜日・点差・対戦相手の勝率）。DESIGN.md 517章。
 * 選手スタッツタブ・比較タブと同じ軸（situationalAxes）と判定（filterGameLogs）を、タブの部品に渡しやすい形にまとめる。
 * 試合を絞るだけで、集計は今の部品のまま（絞った試合ログを渡す）
 */
export interface TabSituationalFilter {
  filter: SituationalFilter;
  /** 何か選んでいるか */
  active: boolean;
  /** FilterBar に足す軸 */
  axes: FilterAxis[];
  /** タイトル・保存画像のサブタイトルに足す書き方（選んでいないときは空） */
  labels: string[];
  /** 詳細フィルタを初期に戻す（「すべてクリア」から呼ぶ） */
  clear: () => void;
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
    boundary?: SeasonHalfBoundary | null;
    opponentDivisions: SituationalAxesContext["opponentDivisions"];
  },
): TabSituationalFilter {
  const [filter, setFilter] = usePageState<SituationalFilter>(stateKey, INITIAL);
  const { season, league, opponentRecords, divisionHistory, opponentDivisions } = ctx;
  const boundary = ctx.boundary ?? null;
  // 部品の useMemo が毎回作り直されないよう、条件が変わったときだけ作り直す
  return useMemo(() => {
    const active = !isDefaultFilter(filter);
    const axes = situationalAxes(filter, setFilter, {
      boundary,
      opponentWinRateSupported: !!opponentRecords,
      opponentLatestWinRateSupported: !!opponentRecords?.latestWinRates,
      ownTeamDivisionSupported: !!divisionHistory,
      opponentDivisions,
    });
    const labels = active ? situationalFilterLabels(filter, { boundary }) : [];
    const apply = <T extends FilterableLog>(logs: readonly T[], ownTeamOf: OwnTeamResolver): T[] =>
      active
        ? filterGameLogs(sortLogsByDate(logs), { ...filter, includePlayoffs: true }, opponentRecords, divisionHistory, season, ownTeamOf, league)
        : [...logs];
    return { filter, active, axes, labels, clear: () => setFilter(INITIAL), apply };
    // opponentDivisions は呼び出しごとに作る配列なので、中身で比べる
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, setFilter, boundary, opponentRecords, divisionHistory, season, league, (opponentDivisions ?? []).join(",")]);
}
