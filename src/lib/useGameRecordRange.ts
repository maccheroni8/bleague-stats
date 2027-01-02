// ランキングの1試合記録・勝負所・アシストペア・達成記録・On/Off の「対象期間」。ランキングのシーズン成績と同じ選択欄（situationalAxes の対象期間）・同じ URL（rng）・
// 同じ呼び名を使う（前半戦・後半戦、期間指定、バイウィークの区間）。直近N試合は、選手・チームごとに試合が違い、1試合ずつの判定ではできないので出さない。
// シーズン単位の表だけで使う（歴代・通算では選択欄を出さず、URL に書いてあっても使わない）。画面だけの部品（保存キーの対象外）。
import { useMemo } from "react";
import type { SeasonGameTypeFilter } from "../../shared/gameType";
import { rangeScopeLabel, situationalFilterLabels } from "./conditionLabels";
import { situationalAxes, type FilterAxis } from "./filterAxes";
import type { GameRecordConditions } from "./gameRecordConditions";
import type { League } from "./league";
import { useSeasonFilterCleanup } from "./seasonFilterCleanup";
import type { SituationalFilter } from "./situational";
import { useHalfRange } from "./useHalfRange";
import { useLeagueBiweekPeriods } from "./useLeagueBiweekPeriods";
import { situationalParam, useUrlState, type UrlCodec } from "./urlState";

const ALL: SituationalFilter = { range: { kind: "all" } };

const rangeCodec: UrlCodec<SituationalFilter> = {
  keys: ["rng"],
  read: (p) => {
    const range = situationalParam.read(p)?.range;
    return range && range.kind !== "recent" ? { range } : undefined;
  },
  write: (p, v) => situationalParam.write(p, { range: v.range }),
};

export interface GameRecordRange {
  /** 集計に渡す条件（試合の条件に対象期間を足したもの。「シーズン全体」なら渡した条件そのまま） */
  conditions: GameRecordConditions;
  /** 前半戦・後半戦の対応表が読めるまで false（false の間は「読み込み中」を出す） */
  ready: boolean;
  /** 対象期間を選んでいるか */
  active: boolean;
  /** 選択欄（対象期間と、期間指定の開始日・終了日）。歴代・通算では空 */
  primaryAxes: FilterAxis[];
  dateAxes: FilterAxis[];
  /** 見出しの条件の行・保存ファイル名に書く呼び名（「シーズン全体」のときは空） */
  labels: string[];
  /** 保存画像の見出しの1行目の下に出す、選んでいる対象期間の呼び名（「シーズン全体」のときは undefined） */
  scopeExtra: string | undefined;
  clear: () => void;
}

export function useGameRecordRange(opts: {
  season: string;
  league: League;
  /** シーズン単位の表か（歴代・通算は false） */
  enabled: boolean;
  gameType: SeasonGameTypeFilter;
  conditions: GameRecordConditions;
}): GameRecordRange {
  const { season, league, enabled, gameType, conditions } = opts;
  const [urlFilter, setFilter] = useUrlState(rangeCodec, ALL);
  const biweekPeriods = useLeagueBiweekPeriods(season, league, enabled);
  const { filter: halfFilter, halves, playoffOnly } = useHalfRange(season, league, urlFilter, setFilter, gameType, enabled);
  // そのシーズンの期間の外の日付は外す（ほかの画面の期間指定と同じ）
  useSeasonFilterCleanup({ season, filter: urlFilter, setFilter, league, enabled });

  const range = enabled ? halfFilter.range : ALL.range;
  // 期間指定を選んだ直後で、日付がまだ無いときは絞らない
  const narrows = range.kind === "half" || (range.kind === "dateRange" && (range.start !== "" || range.end !== ""));
  const queryConditions = useMemo(() => (narrows ? { ...conditions, range } : conditions), [narrows, conditions, range]);

  const axes = enabled ? situationalAxes(urlFilter, (next) => setFilter({ range: next.range }), { biweekPeriods, halves, playoffOnly }) : [];
  return {
    conditions: queryConditions,
    ready: range.kind !== "half" || !!range.byGame,
    active: narrows,
    primaryAxes: axes.flatMap((a) => (a.id === "s.range" && a.kind === "select" ? [{ ...a, options: a.options.filter((o) => !/^recent/.test(o.value)) }] : [])),
    dateAxes: axes.filter((a) => a.id === "s.dateStart" || a.id === "s.dateEnd"),
    labels: range.kind === "all" ? [] : situationalFilterLabels({ range }, { season, gameType, biweekPeriods }),
    scopeExtra: rangeScopeLabel(range, { season, gameType, biweekPeriods }),
    clear: () => setFilter(ALL),
  };
}
