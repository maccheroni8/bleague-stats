// 図解（選手）の「シチュエーション」と、場面・バイウィークの区間を選んだときの出場率の数え方（DESIGN.md 533章）。
// 場面の一覧・判定は個人詳細・全選手スタッツのシチュエーション別と同じ playerSituationGroupDefs（518・521章）、
// 数え方は全選手スタッツの場面と同じ playerTenureScope（522・533章: 今のチームの全試合のうち、場面に当てはまる試合の出場率）。
// 画面だけの部品（保存キーの対象外）。
import { useMemo } from "react";
import type { Category } from "../../shared/types";
import { simpleSelectAxis, type FilterAxis } from "../lib/filterAxes";
import { buildBackToBackStatus, type BiweekPeriod, type SituationalRange } from "../lib/situational";
import { findSituationRow, playerSituationGroupDefs, situationText, situationValue } from "../lib/playerSituationGroups";
import { useLeagueSituationalContext } from "../lib/teamRankingData";
import { stringParam, useUrlState } from "../lib/urlState";
import type { FigureVenue } from "../lib/figureVenue";
import type { PlayerFigureTenure } from "../lib/figurePlayerPoints";
import { ratioScopeOf, type RatioScope } from "../lib/playerSituationScope";
import type { SeasonGameTypeFilter } from "../../shared/gameType";

const NO_SITUATION = "";
const SITUATION_PARAM = stringParam("sit", NO_SITUATION, (v) => /^[\w]+:[\w]+$/.test(v));

/** 出場率の数え方の範囲（掲載基準の書き方と「達成可能」の扱いが変わる） */
export type FigureRatioScope = RatioScope;

export interface FigurePlayerSituation {
  axis: FilterAxis;
  /** 選んでいる場面の名前。選んでいなければ undefined */
  label: string | undefined;
  /** 場面の判定に要る材料（日程・相手の成績）を読み込み中 */
  waiting: boolean;
  /** 図の集計に渡す数え方（場面もバイウィークの区間も選んでいなければ null） */
  tenure: PlayerFigureTenure | null;
  ratioScope: FigureRatioScope;
  clear: () => void;
}

export function useFigurePlayerSituation(opts: {
  season: string;
  category: Category;
  biweekPeriods: readonly BiweekPeriod[];
  /** バイウィークの区間を選んでいるか（figureBiweek の scopeExtra がある） */
  biweekSelected: boolean;
  disabledReason?: string;
  /** 対象期間（前半戦・後半戦は、出場率を今のチームのその区間の全試合で数える。561章） */
  range?: SituationalRange;
  /** 試合区分・会場（ポストシーズンだけ・ホーム／アウェイだけは、選んだ試合の中で出場率を数える） */
  gameType: SeasonGameTypeFilter;
  venue?: FigureVenue;
  /** 直近N試合をチームごとに選ぶ図（トップスコアラー）。欠場も直近N試合に入るので、出場率はその試合の中で数える（シーズン全体にしない） */
  recentByTeam?: boolean;
}): FigurePlayerSituation {
  const { season, category, biweekPeriods, biweekSelected, disabledReason, range, gameType, venue, recentByTeam } = opts;
  const half = range?.kind === "half" ? range.half : null;
  const halfPending = range?.kind === "half" && !range.byGame;
  const [situation, setSituation] = useUrlState(SITUATION_PARAM, NO_SITUATION);
  const { summaries, divisionHistory, opponentRecords } = useLeagueSituationalContext(season, true, category);
  const backToBack = useMemo(() => (summaries ? buildBackToBackStatus(summaries) : undefined), [summaries]);
  const base = useMemo(
    () => ({ season, league: category, divisionHistory, opponentRecords, backToBack, biweekPeriods }),
    [season, category, divisionHistory, opponentRecords, backToBack, biweekPeriods],
  );
  // 選択肢: 月はリーグの試合がある月（全選手スタッツと同じ。直近N試合・連戦の所属チームは選手ごとに決め直す）
  const groups = useMemo(
    () =>
      playerSituationGroupDefs({
        ...base,
        monthsWithData: new Set((summaries ?? []).filter((g) => g.gameEndedFlg).map((g) => Number(g.date.slice(5, 7)))),
        recentKeys: new Map(),
        ownTeamOf: () => undefined,
      }).filter((g) => g.rows.length > 0),
    [base, summaries],
  );
  const found = disabledReason ? null : findSituationRow(groups, situation);
  const label = found ? situationText(found.group, found.row) : undefined;
  const waiting = halfPending || (!disabledReason && situation !== NO_SITUATION && !found && (!summaries || !opponentRecords || !divisionHistory));
  const tenure = useMemo<PlayerFigureTenure | null>(
    () => (found ? { situation: { base, value: situation } } : biweekSelected || half ? {} : null),
    // found は situation と groups から決まる
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [found?.group.key, found?.row.key, base, situation, biweekSelected, half],
  );
  const axis: FilterAxis = simpleSelectAxis({
    id: "figureSituation",
    label: "シチュエーション",
    options: [
      { value: NO_SITUATION, label: "すべての試合" },
      ...groups.flatMap((g) => g.rows.map((r) => ({ value: situationValue(g.key, r.key), label: situationText(g, r), group: g.label }))),
    ],
    value: found ? situation : NO_SITUATION,
    defaultValue: NO_SITUATION,
    onChange: setSituation,
    disabledReason,
  });
  const ratioScope: RatioScope = range?.kind === "recent" && recentByTeam
    ? found ? "situation" : "season"
    : ratioScopeOf({ range: range ?? { kind: "all" }, gameType, venue: !!venue && venue !== "all", biweek: biweekSelected, situation: !!found });
  return { axis, label, waiting, tenure, ratioScope, clear: () => setSituation(NO_SITUATION) };
}
