// 図解（チーム）の「シチュエーション」（DESIGN.md 532章）。
// 場面の一覧・判定はチーム詳細・全チームスタッツのシチュエーション別と同じ buildTeamSituationGroupDefs（443・519章）。
// 全チームスタッツのシチュエーション別タブと同じく、試合区分で絞った各チームの試合ログで場面の試合を決め（直近N試合・月はこの中で決まる）、
// 図の対象期間・試合区分で絞った試合との両方に当てはまる試合だけを残した試合ログを図の集計に渡す。画面だけの部品（保存キーの対象外）。
import { useMemo } from "react";
import type { Category, TeamGameLog } from "../../shared/types";
import { filterByGameType, type SeasonGameTypeFilter } from "../../shared/gameType";
import { simpleSelectAxis, type FilterAxis } from "../lib/filterAxes";
import { buildBackToBackStatus, filterGameLogs, type BiweekPeriod, type SituationalRange } from "../lib/situational";
import { buildTeamSituationGroupDefs, type TeamSituationGroupDef } from "../lib/teamSituationGroups";
import { situationText } from "../lib/playerSituationGroups";
import { useLeagueSituationalContext } from "../lib/teamRankingData";
import { stringParam, useUrlState } from "../lib/urlState";

/** URL の sit（「グループ:行」）。書かなければ場面で絞らない */
const NO_SITUATION = "";
const SITUATION_PARAM = stringParam("sit", NO_SITUATION, (v) => /^[\w]+:[\w]+$/.test(v));

export interface FigureTeamSituation {
  axis: FilterAxis;
  /** 選んでいる場面の名前（条件の行・保存画像の見出しの下の行）。選んでいなければ undefined */
  label: string | undefined;
  /** 場面の判定に要る材料（日程・相手の成績）を読み込み中 */
  waiting: boolean;
  /** 場面に当てはまる試合だけにした試合ログ。場面を選んでいなければ受け取ったものをそのまま返す */
  apply: (logs: ReadonlyMap<string, TeamGameLog[]>) => ReadonlyMap<string, TeamGameLog[]>;
  clear: () => void;
}

export function useFigureTeamSituation(opts: {
  season: string;
  category: Category;
  gameType: SeasonGameTypeFilter;
  range: SituationalRange;
  logs: ReadonlyMap<string, TeamGameLog[]> | undefined;
  biweekPeriods: readonly BiweekPeriod[];
  /** 図の性質上意味のない場面のグループ（勝率の図の「勝敗」など） */
  excludeGroups?: readonly string[];
  disabledReason?: string;
}): FigureTeamSituation {
  const { season, category, gameType, range, logs, biweekPeriods, excludeGroups, disabledReason } = opts;
  const [situation, setSituation] = useUrlState(SITUATION_PARAM, NO_SITUATION);
  const { summaries, divisionHistory, opponentRecords } = useLeagueSituationalContext(season, true, category);
  const backToBack = useMemo(() => (summaries ? buildBackToBackStatus(summaries) : undefined), [summaries]);
  const typedLogs = useMemo(() => {
    const map = new Map<string, TeamGameLog[]>();
    for (const [teamId, list] of logs ?? []) map.set(teamId, filterByGameType(list, gameType));
    return map;
  }, [logs, gameType]);
  const context = { backToBack, opponentRecords, divisionHistory, season, league: category, biweekPeriods };
  const keep = (g: TeamSituationGroupDef) => !excludeGroups?.includes(g.key) && g.rows.length > 0;
  // 選択肢: 月はどこかのチームに試合がある月、連戦は日程にある番号まで（全チームスタッツのシチュエーション別と同じ）
  const groups = useMemo(
    () => buildTeamSituationGroupDefs({ scopedLogs: [...typedLogs.values()].flat(), teamId: "", ...context }).filter(keep),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [typedLogs, backToBack, opponentRecords, divisionHistory, season, category, biweekPeriods, excludeGroups],
  );
  const options = groups.flatMap((g) => g.rows.map((r) => ({ value: `${g.key}:${r.key}`, label: situationText(g, r), group: g.label })));
  const selected = options.find((o) => o.value === situation);
  const [groupKey, rowKey] = selected ? selected.value.split(":") : [];
  const group = groups.find((g) => g.key === groupKey);
  const row = group?.rows.find((r) => r.key === rowKey);
  const label = group && row ? situationText(group, row) : undefined;
  // 日程・相手の成績が届く前は、URL の場面が一覧に無いことがある（そのときは絞らずに待つ）
  // 前半戦・後半戦は、対応表（useHalfRange）が添えられるまで待つ
  const waiting = (range.kind === "half" && !range.byGame) || (situation !== NO_SITUATION && !selected && (!summaries || !opponentRecords || !divisionHistory));

  const apply = useMemo(() => {
    return (source: ReadonlyMap<string, TeamGameLog[]>): ReadonlyMap<string, TeamGameLog[]> => {
      if (!groupKey || !rowKey) return source;
      const out = new Map<string, TeamGameLog[]>();
      for (const [teamId, list] of source) {
        const typed = filterByGameType(list, gameType);
        const defs = buildTeamSituationGroupDefs({ scopedLogs: typed, teamId, ...context });
        const teamRow = defs.find((g) => g.key === groupKey)?.rows.find((r) => r.key === rowKey);
        const keys = new Set(typed.filter((g) => teamRow?.predicate(g)).map((g) => g.scheduleKey));
        // 図の集計は、この試合ログにもう一度 対象期間・試合区分 を掛ける（同じ条件なので結果は変わらない）
        const ranged = filterByGameType(filterGameLogs(list, { range, includePlayoffs: true }, undefined, undefined, undefined, undefined, category), gameType);
        out.set(teamId, ranged.filter((g) => keys.has(g.scheduleKey)));
      }
      return out;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupKey, rowKey, gameType, range, category, backToBack, opponentRecords, divisionHistory, season, biweekPeriods]);

  const axis: FilterAxis = {
    ...simpleSelectAxis({
      id: "figureSituation",
      label: "シチュエーション",
      options: [{ value: NO_SITUATION, label: "すべての試合" }, ...options],
      value: selected?.value ?? NO_SITUATION,
      defaultValue: NO_SITUATION,
      onChange: setSituation,
      disabledReason,
    }),
  };
  return { axis, label, waiting, apply, clear: () => setSituation(NO_SITUATION) };
}
