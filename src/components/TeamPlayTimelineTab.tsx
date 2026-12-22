// チーム詳細「プレイタイム」タブ: 平均点差の推移と、選手ごとの30秒ごとのプレータイムの濃淡
import { useMemo, useRef, useState } from "react";
import { fetchCurrentRoster, fetchFinalRosters, fetchMarginTimeline, fetchPlayerGameLogs, fetchTeamStints } from "../lib/data";
import { buildExportFilename, composeLabels, gameTypeLabels, WIDE_FILENAME_MAX_BYTES } from "../lib/conditionLabels";
import { figureRosterSource, figureRosterState, isDepartedFromTeam } from "../lib/figureRoster";
import { gameTypeAxis, multiSelectAxis, type FilterAxis } from "../lib/filterAxes";
import { GLOSSARY_ANCHORS } from "../lib/glossaryAnchors";
import type { League } from "../lib/league";
import { usePageState } from "../lib/pageStateCache";
import { inTenure, tenuresByTeam, type TenureRange } from "../lib/playedSplit";
import { situationText, situationValue } from "../lib/playerSituationGroups";
import { usePlayerLabel } from "../lib/playerLabel";
import { buildMarginPoints, buildPlayTimeline, playedByGame, type MarginGame } from "../lib/playTimeline";
import { waitForSaveRender } from "../lib/saveWait";
import { buildGameTeamsByScheduleKey, resolveOwnTeam, type BackToBackGame, type BiweekPeriod, type OpponentRecords } from "../lib/situational";
import { useTeamLabel } from "../lib/teamLabel";
import { buildTeamSituationGroupDefs, type TeamSituationGroupDef } from "../lib/teamSituationGroups";
import { useHalfForGameType, type TabSituationalFilter } from "../lib/tabSituationalFilter";
import { useJsonData } from "../lib/useJsonData";
import { useMediaQuery } from "../lib/useMediaQuery";
import { filterByGameType, type SeasonGameTypeFilter } from "../../shared/gameType";
import type { DivisionHistoryFile, GameSummary, TeamGameLog } from "../../shared/types";
import { ConditionTitle } from "./ConditionTitle";
import { ExportImageButton } from "./ExportImageButton";
import { ExportTarget } from "./ExportTarget";
import { FilterBar } from "./FilterBar";
import { GlossaryNote } from "./GlossaryNote";
import { PlayTimelineView } from "./PlayTimelineView";

function findRow(groups: readonly TeamSituationGroupDef[], value: string) {
  for (const group of groups) for (const row of group.rows) if (situationValue(group.key, row.key) === value) return { group, row };
  return undefined;
}

/** 題（画面・保存画像・ファイル名・用語集へのリンク）。タブの名前は「プレイタイム」 */
const TITLE = "時間帯別プレータイムと平均点差";

export function TeamPlayTimelineTab({
  teamId,
  teamName,
  season,
  league,
  players,
  logs,
  summaries,
  color,
  situational: rawSituational,
  backToBack,
  opponentRecords,
  divisionHistory,
  biweekPeriods,
}: {
  teamId: string;
  teamName: string;
  season: string;
  league: League;
  players: { playerId: string; name: string; teamId: string }[] | null;
  logs: TeamGameLog[] | null;
  summaries: GameSummary[] | null;
  color: string;
  situational: TabSituationalFilter;
  backToBack: Map<string, Map<string, BackToBackGame>> | undefined;
  opponentRecords: OpponentRecords | undefined;
  divisionHistory: DivisionHistoryFile | null | undefined;
  biweekPeriods: readonly BiweekPeriod[] | undefined;
}) {
  const pk = (f: string) => `team:${teamId}:playTimeline:${f}`;
  const [gameType, setGameType] = usePageState<SeasonGameTypeFilter>(pk("gameType"), "regular");
  const situational = useHalfForGameType(rawSituational, gameType);
  const [situation, setSituation] = usePageState<string>(pk("situation"), "");
  const [absent, setAbsent] = usePageState<string[]>(pk("absent"), []);
  const [showOvertime, setShowOvertime] = usePageState<boolean>(pk("overtime"), false);

  const { data: stints, error: stintsError } = useJsonData(() => fetchTeamStints(season, teamId, league), [season, teamId, league]);
  const { data: margins, loading: marginsLoading } = useJsonData(() => fetchMarginTimeline(season, league), [season, league]);
  const { data: rosters } = useJsonData(() => Promise.all([fetchCurrentRoster(), fetchFinalRosters()]), []);

  const nameById = useMemo(() => new Map((players ?? []).map((p) => [p.playerId, p.name])), [players]);
  const fullName = (id: string) => nameById.get(id) ?? id;
  const teamPlayerIds = useMemo(() => (stints ? buildPlayTimeline(stints, stints.games).rows.map((r) => r.playerId) : []), [stints]);
  const label = usePlayerLabel(teamPlayerIds.map(fullName));
  const teamLabel = useTeamLabel();
  const narrow = useMediaQuery("(max-width: 560px)");

  // 試合区分 → 対象期間・会場など → シチュエーション の順に絞る（選手スタッツタブと同じ順）
  const context = { backToBack, opponentRecords, divisionHistory, season, league, biweekPeriods };
  const scope = (teamLogs: readonly TeamGameLog[]): TeamGameLog[] => {
    const filtered = situational.apply(filterByGameType([...teamLogs], gameType), () => teamId);
    if (situation === "") return filtered;
    const found = findRow(buildTeamSituationGroupDefs({ scopedLogs: filtered, teamId, ...context }), situation);
    return found ? filtered.filter((g) => found.row.predicate(g)) : [];
  };
  const situationGroups = useMemo(
    () => buildTeamSituationGroupDefs({ scopedLogs: filterByGameType(logs ?? [], gameType), teamId, ...context }).filter((g) => g.rows.length > 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [logs, gameType, teamId, backToBack, opponentRecords, divisionHistory, season, league, biweekPeriods],
  );
  const situationFound = findRow(situationGroups, situation);
  const situationLabel = situationFound ? situationText(situationFound.group as never, situationFound.row as never) : null;

  // 欠場: 個人詳細の「出場有無」と同じ在籍期間の中で、コートに立たなかった試合
  const absentKey = absent.join(",");
  const { data: tenures } = useJsonData(async () => {
    const own = buildGameTeamsByScheduleKey(summaries ?? []);
    const out = new Map<string, TenureRange[]>();
    await Promise.all(
      absent.map(async (id) => {
        const playerLogs = await fetchPlayerGameLogs(season, id, league);
        out.set(id, tenuresByTeam(playerLogs, (g) => resolveOwnTeam(g, own)).find((t) => t.teamId === teamId)?.ranges ?? []);
      }),
    );
    return { key: absentKey, out };
  }, [absentKey, season, league, teamId, summaries]);
  const tenuresReady = absent.length === 0 || tenures?.key === absentKey;

  const scoped = useMemo(() => {
    if (!logs || !stints || !tenuresReady) return null;
    const base = scope(logs);
    if (absent.length === 0) return base;
    const played = playedByGame(stints);
    return base.filter((g) => {
      const onCourt = played.get(g.scheduleKey);
      return !!onCourt && absent.every((id) => !onCourt.has(id) && inTenure(g.date, tenures!.out.get(id) ?? []));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logs, stints, tenuresReady, tenures, absentKey, gameType, situational, situation, situationGroups]);

  const timeline = useMemo(() => (scoped && stints ? buildPlayTimeline(stints, scoped.map((g) => g.scheduleKey)) : null), [scoped, stints]);

  const overtimeCount = timeline?.overtimeGames.length ?? 0;
  const points = useMemo(() => {
    if (!margins || !scoped || !timeline) return null;
    // 下のバーと同じ試合（出場区間の記録がある試合）で平均する
    const counted = new Set(timeline.scheduleKeys);
    const own = scoped
      .filter((g) => counted.has(g.scheduleKey))
      .map((g): MarginGame => ({ scheduleKey: g.scheduleKey, sign: g.isHome ? 1 : -1, overtimes: g.overtimes ?? 0 }));
    return buildMarginPoints(margins, own, showOvertime ? overtimeCount : 0);
  }, [margins, scoped, timeline, showOvertime, overtimeCount]);

  // 退団: 今の名簿（最終戦で固定した名簿）と同じシーズンは名簿で、過去のシーズンはシーズン最後の所属クラブで見る
  const departed = useMemo(() => {
    const [current, finals] = rosters ?? [null, null];
    const state = figureRosterState(figureRosterSource(current, finals, season, league).roster, season, league);
    const lastTeam = new Map((players ?? []).map((p) => [p.playerId, p.teamId]));
    return new Set(
      teamPlayerIds.filter((id) => (state.kind === "active" ? isDepartedFromTeam(state.members, id, teamId) : lastTeam.has(id) && lastTeam.get(id) !== teamId)),
    );
  }, [rosters, players, teamPlayerIds, season, league, teamId]);

  const axes: FilterAxis[] = [
    gameTypeAxis(gameType, setGameType, season),
    {
      kind: "select",
      id: "situation",
      label: "シチュエーション",
      tier: "primary",
      value: situationFound ? situation : "",
      defaultValue: "",
      onChange: setSituation,
      chipValue: situationLabel ?? undefined,
      options: [
        { value: "", label: "指定なし" },
        ...situationGroups.flatMap((g) => g.rows.map((r) => ({ value: situationValue(g.key, r.key), label: r.label, group: g.label }))),
      ],
    },
    multiSelectAxis({
      id: "absent",
      label: "欠場した選手",
      options: teamPlayerIds.map((id) => ({ value: id, label: fullName(id) })),
      selected: absent,
      onChangeSelected: setAbsent,
      allLabel: "指定なし",
      searchable: true,
    }),
    ...situational.axes,
  ];
  const clearAll = () => {
    setGameType("regular");
    setSituation("");
    setAbsent([]);
    situational.clear();
  };

  const absentLabel = absent.length > 0 ? `${absent.map(fullName).join("・")} 欠場` : null;
  const conditions = composeLabels(gameTypeLabels(gameType, season), situationLabel, situational.labels, absentLabel, timeline ? `${timeline.games}試合` : null);
  const title = `${season}シーズン ${teamName}　${TITLE}`;
  const baseDate = { kind: "season", season, gameType } as const;
  const [saving, setSaving] = useState(false);
  const saveRef = useRef<HTMLDivElement>(null);

  const ready = timeline && !marginsLoading;
  const hasOvertime = showOvertime && overtimeCount > 0;
  // スマホ幅で延長まで出すと30秒のマスが1px ほどになるので、画面だけ1分刻みに戻す（保存画像は PC の幅なので30秒刻みのまま）
  const byMinute = narrow && hasOvertime;
  const notes = (minuteStep: boolean) => (
    <p className="page-subtitle">
      {minuteStep && "この表示では1分刻み（延長を表示しないときは30秒刻み）。"}
      濃さは、対象の全試合（欠場した試合も含む）のうち、その{minuteStep ? "1分" : "30秒"}間にコートにいた時間の割合。平均は出場した試合の平均プレータイム、Gは出場試合数。
      {hasOvertime && `延長は、その延長があった試合だけの平均${minuteStep ? "" : "（かっこ内は試合数）"}。`}
      {timeline !== null && timeline.missingGames > 0 && `プレーごとの記録が無い${timeline.missingGames}試合は含まない。`}
    </p>
  );
  const view = (wide: boolean) => (
    <PlayTimelineView
      timeline={timeline!}
      fitNames={wide}
      points={points}
      showOvertime={showOvertime}
      byMinute={!wide && byMinute}
      departed={departed}
      nameOf={(id) => (wide ? fullName(id) : label(fullName(id)))}
      fullNameOf={fullName}
      color={color}
      teamLabel={wide ? teamName : teamLabel(teamId, teamName)}
      gutter={wide || !narrow ? { name: 150, min: 44, games: 28 } : { name: 74, min: 38, games: 22 }}
    />
  );

  return (
    <div className="team-tab-panel">
      <FilterBar stateKey={pk("filter")} axes={axes} onClearAll={clearAll} />
      {stintsError ? (
        <p className="empty-message">このシーズンの出場区間の記録を読み込めませんでした</p>
      ) : !ready ? (
        <p className="loading">読み込み中...</p>
      ) : timeline.games === 0 ? (
        <p className="empty-message">{situational.notReachedText(teamId) ?? "該当する試合がありません"}</p>
      ) : (
        <>
          <ExportImageButton
            choices={[
              {
                key: "timeline",
                label: TITLE,
                targetRef: saveRef,
                filename: buildExportFilename([`${season}シーズン`, teamName, TITLE, ...conditions], "png", WIDE_FILENAME_MAX_BYTES),
                baseDate,
                activate: async () => {
                  setSaving(true);
                  await waitForSaveRender(() => saveRef.current, "timeline");
                },
              },
            ]}
            restoreAfterSave={() => setSaving(false)}
          />
          <ConditionTitle title={title} breakAfterName exportScope={`${season}シーズン`} conditions={conditions} />
          <label className="ptl-overtime" title={overtimeCount === 0 ? "対象の試合に延長はありません" : undefined}>
            <input type="checkbox" checked={hasOvertime} disabled={overtimeCount === 0} onChange={(e) => setShowOvertime(e.target.checked)} /> 延長を表示
            {overtimeCount > 0 && `（最長${overtimeCount > 1 ? overtimeCount : ""}OT）`}
          </label>
          {view(false)}
          {notes(byMinute)}
          <GlossaryNote anchor={GLOSSARY_ANCHORS.playTimeline} label={TITLE} />
          {saving && (
            <ExportTarget ref={saveRef} className="export-wide ptl-save-target" baseDate={baseDate}>
              <div data-save-key="timeline">
                <ConditionTitle title={title} breakAfterName exportScope={`${season}シーズン`} conditions={conditions} />
                {view(true)}
                {notes(false)}
              </div>
            </ExportTarget>
          )}
        </>
      )}
    </div>
  );
}
