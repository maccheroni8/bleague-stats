import { SaveTeamChip } from "./SaveTeamChip";
import { useCallback, useMemo, useState } from "react";
import { FilterBar } from "./FilterBar";
import { ConditionTitle } from "./ConditionTitle";
import { GlossaryNote } from "./GlossaryNote";
import { ResponsiveTeamName } from "./ResponsiveTeamName";
import { SavableBlock } from "./SavableBlock";
import { SortableTable, type Column } from "./SortableTable";
import { sortOrderLabel } from "./SortMark";
import { TeamLogo } from "./TeamLogo";
import { buildExportFilename, composeLabels, gameTypeLabels } from "../lib/conditionLabels";
import { fetchSchedule, fetchTeams } from "../lib/data";
import { gameTypeAxis, simpleSelectAxis, type FilterAxis } from "../lib/filterAxes";
import { formatPct, formatWinPct } from "../lib/format";
import { winPctBackground } from "./SituationGroupsTable";
import { GLOSSARY_ANCHORS } from "../lib/glossaryAnchors";
import type { League } from "../lib/league";
import { filterByGameType } from "../lib/playerSeasonBoxscore";
import { buildBackToBackStatus } from "../lib/situational";
import { leagueBiweekPeriods } from "../lib/biweekSituation";
import { buildOpponentSeasonWinRates } from "../lib/opponentStrength";
import { buildSituationalRecordGroups, type SituationalRecordGroupDef } from "../lib/situationalRecordGroups";
import { useAllTeamGameLogs, useLeagueSituationalContext } from "../lib/teamRankingData";
import { teamNameSortValue } from "../lib/teamLabel";
import { stringParam, useUrlState } from "../lib/urlState";
import { GAME_TYPE_PARAM } from "../lib/urlFilterParams";
import { useJsonData } from "../lib/useJsonData";
import { useMediaQuery } from "../lib/useMediaQuery";
import { safeDiv } from "../../shared/formulas";
import type { TeamGameLog } from "../../shared/types";

/** 条件は「グループ:行」の形で URL に持つ（sr）。「シチュエーション別成績」タブの条件（sit）とは別 */
export const DEFAULT_SITUATION_RECORD = "venue:home";
const SITUATION_RECORD_PARAM = stringParam("sr", DEFAULT_SITUATION_RECORD, (v) => /^[\w]+:[\w]+$/.test(v));

interface RecordRow {
  teamId: string;
  teamName: string;
  games: number;
  /** 試合割合の分母＝そのチームの対象の試合数（試合区分で絞った全試合） */
  total: number;
  wins: number;
  losses: number;
  winPct: number;
  /** 試合割合＝その条件の試合数 ÷ そのチームの対象の試合数（試合区分で絞った全試合） */
  share: number;
}

const rowValue = (g: { key: string }, r: { key: string }) => g.key + ":" + r.key;

/** 行の名前だけでは何の条件か分からないグループは、名前の前にグループ名を付ける */
function isQualified(g: { key: string; qualifyRows?: boolean }): boolean {
  return !!g.qualifyRows || /PlayedCount$|PlayerCount$/.test(g.key);
}

/** 条件の名前（見出し・ファイル名用）。「勝った試合」のように「試合」で終わる名前はそのまま、それ以外は「ホームの試合」の形 */
function recordSituationName(group: { key: string; label: string; qualifyRows?: boolean }, row: { label: string; title?: string }): string {
  if (row.title) return row.title;
  const base = isQualified(group) ? group.label + " " + row.label : row.label;
  return base.endsWith("試合") ? base : base + "の試合";
}

const dash = (r: RecordRow, v: string) => (r.games === 0 ? "-" : v);

/** スマホ幅では、表が画面に収まるよう見出しを短くし、順位の列を出さない（保存画像は広い画面の表記で描く） */
const NARROW_LABELS: Record<string, string> = { games: "該当/全", share: "割合" };

const COLUMNS: Column<RecordRow>[] = [
  {
    key: "team",
    label: "チーム",
    align: "left",
    sortValue: (r) => teamNameSortValue(r.teamId, r.teamName),
    render: (r) => (
      <span className="team-name-cell">
        <TeamLogo teamId={r.teamId} size={20} />
        <ResponsiveTeamName teamId={r.teamId} name={r.teamName} />
        <SaveTeamChip teamId={r.teamId} name={r.teamName} />
      </span>
    ),
  },
  { key: "games", label: "該当/全試合", sortValue: (r) => r.games, format: (r) => r.games + " / " + r.total },
  { key: "w", label: "勝", sortValue: (r) => (r.games === 0 ? Number.NaN : r.wins), format: (r) => dash(r, String(r.wins)) },
  { key: "l", label: "負", sortValue: (r) => (r.games === 0 ? Number.NaN : r.losses), format: (r) => dash(r, String(r.losses)) },
  {
    key: "winPct",
    label: "勝率",
    sortValue: (r) => (r.games === 0 ? Number.NaN : r.winPct),
    format: (r) => dash(r, formatWinPct(r.winPct)),
    cellStyle: (r) => (r.games === 0 ? undefined : { background: winPctBackground(r.winPct) }),
  },
  { key: "share", label: "試合割合", sortValue: (r) => r.share, format: (r) => (Number.isNaN(r.share) ? "-" : formatPct(r.share)) },
];

/**
 * 全チームスタッツの「シチュエーション別勝敗」タブ。選んだ1つの条件に当てはまる試合の、全チームの試合数・勝敗・勝率・試合割合を並べる。
 * 条件の一覧・判定はチーム詳細の概要「シチュエーション別勝敗」と同じ（src/lib/situationalRecordGroups.ts）。
 * 試合ログだけで数える（試合の生データは読まない。延長は試合ログの延長の本数）。結果だけの試合（不戦勝など）は数えない
 */
export function TeamSituationRecordTab({ season, league }: { season: string; league: League }) {
  const { data: teams, loading: teamsLoading, error: teamsError } = useJsonData(() => fetchTeams(season, league), [season, league]);
  const { gameLogsByTeam } = useAllTeamGameLogs(season, teams, league);
  const { data: scheduleForNote } = useJsonData(() => fetchSchedule(season, league).catch(() => null), [season, league]);
  const { summaries, divisionHistory, opponentRecords } = useLeagueSituationalContext(season, true, league);

  const [situation, setSituation] = useUrlState(SITUATION_RECORD_PARAM, DEFAULT_SITUATION_RECORD);
  const [gameType, setGameType] = useUrlState(GAME_TYPE_PARAM, "regular");
  const [sortText, setSortText] = useState("");
  const narrow = useMediaQuery("(max-width: 560px)");
  const columns = useMemo(() => (narrow ? COLUMNS.map((c) => ({ ...c, label: NARROW_LABELS[c.key] ?? c.label })) : COLUMNS), [narrow]);
  const onSortChange = useCallback((s: { label: string; dir: "asc" | "desc" }) => setSortText(sortOrderLabel(s.label, s.dir === "desc")), []);

  const backToBack = useMemo(() => (summaries ? buildBackToBackStatus(summaries) : undefined), [summaries]);
  const biweekPeriods = useMemo(() => leagueBiweekPeriods(summaries, scheduleForNote), [summaries, scheduleForNote]);
  const opponentWinRates = useMemo(() => buildOpponentSeasonWinRates(teams), [teams]);

  const typedLogsByTeam = useMemo(() => {
    const map = new Map<string, TeamGameLog[]>();
    for (const team of teams ?? []) map.set(team.teamId, filterByGameType(gameLogsByTeam?.get(team.teamId) ?? [], gameType));
    return map;
  }, [teams, gameLogsByTeam, gameType]);

  const groupsOf = useCallback(
    (logs: TeamGameLog[], teamId: string): SituationalRecordGroupDef[] =>
      buildSituationalRecordGroups(logs, teamId, backToBack, opponentWinRates, divisionHistory, season, league, opponentRecords, biweekPeriods, {
        overtime: "log",
        periodResults: true,
      }),
    [backToBack, opponentWinRates, divisionHistory, season, league, opponentRecords, biweekPeriods],
  );

  // プルダウンの一覧: 月別は全チームのどこかにある月、連戦は日程にある番号まで
  const optionGroups = useMemo(() => groupsOf([...typedLogsByTeam.values()].flat(), ""), [groupsOf, typedLogsByTeam]);
  const options = useMemo(
    () => optionGroups.flatMap((g) => g.rows.map((r) => ({ value: rowValue(g, r), label: isQualified(g) ? g.label + "：" + r.label : r.label, group: g.label }))),
    [optionGroups],
  );
  // 一覧に無い条件（別のシーズンのURLなど）は先頭の条件に戻して扱う
  const selected = options.find((o) => o.value === situation) ?? options[0];
  const selectedGroup = optionGroups.find((g) => selected && selected.value.startsWith(g.key + ":"));
  const selectedRow = selectedGroup?.rows.find((r) => selected && selected.value === rowValue(selectedGroup, r));
  const sitName = selectedGroup && selectedRow ? recordSituationName(selectedGroup, selectedRow) : "";

  const rows: RecordRow[] = useMemo(() => {
    if (!teams || !gameLogsByTeam || !selectedGroup || !selectedRow) return [];
    return teams.map((team) => {
      const scoped = typedLogsByTeam.get(team.teamId) ?? [];
      const row = groupsOf(scoped, team.teamId)
        .find((g) => g.key === selectedGroup.key)
        ?.rows.find((r) => r.key === selectedRow.key);
      const matched = scoped.filter((g) => row?.predicate(g, undefined));
      const wins = matched.filter((g) => g.win).length;
      return {
        teamId: team.teamId,
        teamName: team.teamName,
        games: matched.length,
        total: scoped.length,
        wins,
        losses: matched.length - wins,
        winPct: safeDiv(wins, matched.length),
        share: scoped.length === 0 ? Number.NaN : safeDiv(matched.length, scoped.length),
      };
    });
  }, [teams, gameLogsByTeam, typedLogsByTeam, selectedGroup, selectedRow, groupsOf]);

  if (teamsLoading) return <p className="loading">読み込み中...</p>;
  if (teamsError) return <p className="error-message">{teamsError}</p>;
  if (!teams || teams.length === 0) return <p className="empty-message">データがありません</p>;

  const filterAxes: FilterAxis[] = [
    simpleSelectAxis({
      id: "situation",
      label: "シチュエーション",
      options,
      value: selected?.value ?? DEFAULT_SITUATION_RECORD,
      defaultValue: DEFAULT_SITUATION_RECORD,
      onChange: setSituation,
    }),
    gameTypeAxis(gameType, setGameType, season),
  ];
  const clearAll = () => {
    setSituation(DEFAULT_SITUATION_RECORD);
    setGameType("regular");
  };
  const conditions = composeLabels(gameTypeLabels(gameType, season), sortText);
  const title = season + "シーズン " + sitName + "　シチュエーション別勝敗";
  const empty = rows.length > 0 && rows.every((r) => r.games === 0);

  return (
    <div>
      <p className="page-subtitle">全{teams.length}チーム</p>
      <FilterBar axes={filterAxes} stateKey="teams:situationRecord" onClearAll={clearAll} />
      <SavableBlock
        teamLabels
        filename={buildExportFilename([season + "シーズン", sitName, "シチュエーション別勝敗", ...conditions])}
        baseDate={{ kind: "season", season, gameType }}
        className="export-target-standings export-target-narrow"
      >
        <ConditionTitle title={title} exportScope={season + "シーズン"} conditions={conditions} />
        {!gameLogsByTeam ? (
          <p className="loading">読み込み中...</p>
        ) : empty ? (
          <p className="empty-message">該当する試合がありません</p>
        ) : (
          <div className="table-scroll">
            <SortableTable
              rowNumbers={!narrow}
              statScope="team"
              tableClassName="situation-grid sg-tab"
              columns={columns}
              rows={rows}
              onSortChange={onSortChange}
              rowKey={(r) => r.teamId}
              defaultSortKey="winPct"
              linkTo={(r) => "/teams/" + r.teamId}
            />
          </div>
        )}
      </SavableBlock>
      <GlossaryNote
        anchor={GLOSSARY_ANCHORS.teamSituationRecord}
        label="シチュエーション別勝敗"
        scope="選んだ条件に当てはまる試合の、各チームの「該当試合 / 全試合」（全試合は試合割合の分母）・勝敗・勝率・試合割合です。結果だけの試合（不戦勝など）は数えません。"
      />
    </div>
  );
}
