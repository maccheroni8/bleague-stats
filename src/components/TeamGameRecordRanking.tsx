import { teamShortName } from "../../shared/teamNames";
import { rerankByMade, tieKeyWithMade } from "../lib/recordTieBreak";
import { useEffect, useMemo, useRef } from "react";
import { teamChipColor } from "../lib/teamChipColors";
import { teamColorOf } from "../lib/teamSeasonColors";
import type { TeamColors } from "../../shared/types";
import { buildExportFilename, composeLabels, gameTypeLabels, periodTitleHead } from "../lib/conditionLabels";
import { fetchLeagueTeamRecordTable, fetchTeamHistory, fetchTeams } from "../lib/data";
import { useLeague } from "../lib/league";
import { gameTypeAxis, periodAxis, simpleSelectAxis, statItemAxis, type FilterAxis } from "../lib/filterAxes";
import { filterByGameType } from "../../shared/gameType";
import { useAllTeamGameLogs } from "../lib/teamRankingData";
import {
  TEAM_RECORD_MODE_LABELS,
  TEAM_RECORD_TOP_N,
  teamRecordRowsFromEntries,
  teamRecordTableName,
  formatTeamRecordDetail,
  formatTeamRecordValue,
  leagueTeamDisplayName,
  seasonTeamRecordRows,
  teamRecordLowerFirst,
  teamRankingItems,
  teamPctMinMade,
  parsePeriodItemKey,
  LEGACY_PERIOD_ITEMS,
  TEAM_NO_PERIOD_KEYS,
  TEAM_NO_PERIOD_REASON,
  type TeamGameRecordRow,
  type TeamRecordGame,
  type TeamRecordMode,
} from "../lib/teamGameRecords";
import { TEAM_PCT_MIN_MADE_NOTE } from "../lib/topRecords";
import { TEAM_PCT_MIN_MADE } from "../../shared/teamRecords";
import {
  DEFAULT_GAME_RECORD_CONDITIONS,
  cleanGameConditionsForSeason,
  effectiveIncludeSpecial,
  gameRecordConditionLabels,
  gameRecordConditionsParam,
  hasGameConditions,
} from "../lib/gameRecordConditions";
import { gameRecordAdvancedAxes, gameRecordPrimaryAxes } from "../lib/gameRecordAxes";
import { useGameRecordRange } from "../lib/useGameRecordRange";
import {
  GAME_RECORD_TIE_EXPAND_MAX,
  GAME_RECORD_TOP_N,
  TEAM_STAT_CONDITION_ITEMS,
  TEAM_STAT_CONDITION_ITEMS_PERIOD,
  queryTeamGameRecords,
  teamQueryStat,
} from "../lib/gameRecordQuery";
import { useGameIndexViews, useGameRecordOptions } from "../lib/useGameRecordData";
import { useTeamPeriodFiles } from "../lib/useTeamPeriodFiles";
import { GAME_RECORD_PERIOD_OPTIONS, GAME_RECORD_PERIOD_PARAM, PERIOD_WORST_UNSUPPORTED_REASON, gameRecordPeriodLabel, gameRecordPeriodOf } from "../lib/gameRecordPeriod";
import { CRITERION_KEY, mergedStatConditionParts, mergedStatConditionsTitle, statConditionMatcher } from "../lib/statConditions";
import { RECORD_MODE_PARAM } from "../lib/teamRecordRankingUrl";
import { deleteUrlParams, enumParam, stringParam, useUrlState } from "../lib/urlState";
import { GAME_TYPE_PARAM, RECORDS_SCOPE_PARAM, type RecordsScope } from "../lib/urlFilterParams";
import type { SeasonGameTypeFilter } from "../lib/playerSeasonBoxscore";
import { useJsonData } from "../lib/useJsonData";
import { useNarrow } from "../lib/teamLabel";
import { ConditionTitle } from "./ConditionTitle";
import { ExportImageButton } from "./ExportImageButton";
import { ExportTarget } from "./ExportTarget";
import { baseDateOf } from "../lib/dataBaseDate";
import { FilterBar } from "./FilterBar";
import { MIN_MADE_RULE_LABEL, criterionArgs, criterionConditionsParam, criterionItem, legacyMinMade, seedConditions, withoutCriterion } from "../lib/minCriterion";
import { GameRecordNotes } from "./GameRecordNotes";
import { RankedList } from "./RankedList";
import { RecordValue } from "./RecordValue";
import { ResponsiveTeamName } from "./ResponsiveTeamName";
import { statConditionsBarExtra } from "./StatConditionsEditor";
import { TeamLogo } from "./TeamLogo";

/**
 * ランキング > チーム > 1試合記録（DESIGN.md 191章）。範囲「歴代」は全シーズン（data/league-team-rankings.json の上位20位）、
 * 「シーズン」はページで選んでいるシーズンの全クラブの試合ログから作る。記録の種類は、記録／ワースト／被記録。
 * 項目は1試合の記録（TEAM_RECORD_STATS）と、記録・ワーストのクォーター別・前後半別。試合区分はレギュラーシーズン／ポストシーズン／合算。
 * 試合の条件・スタッツの条件・前後半5分の特別な試合を除く指定（少ない方から並べるときの既定）を付けたときだけ、1試合行の索引（219章）を読んで集計する（220章）。
 * 条件が無いときは、これまでどおり、歴代は上位20位のファイル、シーズンは全クラブの試合ログから作る
 */

// 項目キーは「q1:mostPts」のようにコロンを含む
const STAT_PARAM = stringParam("stat", "pts", (v) => /^[\w%:]+$/.test(v));
const PBP_NOTE = "公式のクォーター別スコアが欠けている試合のため、プレーバイプレーの得点から出した値です。";

/** 名前の下の行: 日付（シーズン）・対戦相手（クォーター別・前後半別は区間のスコアも） */
function TeamGameRecordLine({ r }: { r: TeamGameRecordRow }) {
  const narrow = useNarrow();
  const date = narrow ? r.date.replace(/-/g, "/").slice(2) : r.date;
  return (
    <>
      <span className="record-date-nowrap">
        {date}（{r.season}）
      </span>
      {narrow ? " " : "　"}
      {r.isHome ? "vs" : "@"} <ResponsiveTeamName teamId={r.opponentTeamId} name={r.opponentTeamName} always nowrap />
      {r.ownPoints !== undefined && <span className="record-date-nowrap">　区間 {r.ownPoints}-{r.oppPoints}</span>}
      {r.detail && <span className="record-detail">　{formatTeamRecordDetail(r.detail, r.value)}</span>}
    </>
  );
}

export function TeamGameRecordRanking({ season, teamColors }: { season: string; teamColors: Record<string, TeamColors> | undefined }) {
  const exportRef = useRef<HTMLDivElement>(null);
  const narrow = useNarrow();
  const league = useLeague();
  const [urlScope] = useUrlState(RECORDS_SCOPE_PARAM, "allTime");
  // B.ONE の歴代は旧B2＋B.ONE の季だけ（data/one/。DESIGN.md 506-14章）
  const scope: RecordsScope = urlScope;
  const [gameType, setGameType] = useUrlState(GAME_TYPE_PARAM, "regular");
  const [mode, setMode] = useUrlState(RECORD_MODE_PARAM, "record");
  const [statParam, setStatKey] = useUrlState(STAT_PARAM, "pts");
  const [conditions, setConditions] = useUrlState(gameRecordConditionsParam, DEFAULT_GAME_RECORD_CONDITIONS);
  const [periodParam, setPeriod] = useUrlState(GAME_RECORD_PERIOD_PARAM, "all");
  const allTime = scope === "allTime";
  // 対象期間（前半戦・後半戦・期間指定・バイウィークの区間）。シーズン単位の表だけ。集計には試合の条件と一緒に渡す
  const range = useGameRecordRange({ season, league, enabled: !allTime, gameType, conditions });
  // Q別・前後半（試合全体は null）。選ぶと、その区間の値でスタッツの条件・並びを決める（チームのピリオド別の索引。設計書265章）
  const period = gameRecordPeriodOf(periodParam);

  // 古い URL の項目「1Q 最多得点」（q1:mostPts）を、区間（q）と項目に読み替える
  useEffect(() => {
    const legacy = parsePeriodItemKey(statParam);
    if (!legacy) return;
    const to = LEGACY_PERIOD_ITEMS[legacy.kind];
    // ワースト（少ない順）は区間では選べない（個人と同じ。0の同率が大量に並ぶため）ので、旧い「最少得点」などは、区間なし（試合全体）のワーストとして開く
    setMode(to.mode);
    setStatKey(to.stat);
    setPeriod(to.mode === "worst" ? "all" : legacy.period);
  }, [statParam, setMode, setStatKey, setPeriod]);

  // 区間を選んだとき（とページを開いたとき）に、選べない「ワースト」を外す
  useEffect(() => {
    if (period && mode === "worst") setMode("record");
  }, [period, mode, setMode]);

  // 項目。区間を選んでいる間は、試合全体の値で区間では意味が無い項目（来場者数・逆転・最大のラン）を選べなくする
  const items = useMemo(
    () =>
      teamRankingItems(mode).map((i) => ({
        ...i,
        ...(period && TEAM_NO_PERIOD_KEYS.includes(i.key) ? { disabled: true, disabledReason: TEAM_NO_PERIOD_REASON[i.key] } : {}),
      })),
    [mode, period],
  );
  const selectableItems = items.filter((i) => !("disabled" in i && i.disabled));
  const item = selectableItems.find((i) => i.key === statParam) ?? selectableItems.find((i) => i.key === "pts") ?? selectableItems[0]!;
  const stat = useMemo(() => teamQueryStat(mode, item.key)!, [mode, item.key]);
  const pctBase = stat.pctKey ? ((TEAM_PCT_MIN_MADE as Record<string, number>)[stat.pctKey] ?? null) : null;
  const pctRuleLabel = stat.pctKey ? MIN_MADE_RULE_LABEL[stat.pctKey] : undefined;
  // 成功率の項目の掲載基準（最低成功数）は、詳細フィルタのスタッツの条件の1行目に最初から入っている（「3PM 以上 4」等。区間を選んだときは、区間の長さに合わせて下げた数）。
  // 数を変える・以下の行で上限をつける・行を消して基準なしにする、を詳細フィルタだけでできる（DESIGN.md 478章）
  const critSeed = stat.pctKey ? teamPctMinMade(stat.pctKey, period) : null;
  const critCodec = useMemo(() => criterionConditionsParam(critSeed, legacyMinMade(period)), [critSeed, period]);
  const critInitial = useMemo(() => seedConditions(critSeed), [critSeed]);
  const [allConditions, setStatConditions] = useUrlState(critCodec, critInitial);
  const crit = criterionArgs(allConditions, critSeed);
  const statConditions = useMemo(() => withoutCriterion(allConditions), [allConditions]);
  // 最初の基準のままなら undefined（今までの経路）
  const minMade = crit.changed ? crit.min : undefined;
  const madeMax = crit.max;
  const includeSpecialDefault = effectiveIncludeSpecial(DEFAULT_GAME_RECORD_CONDITIONS, stat.lowerFirst);
  const includeSpecial = effectiveIncludeSpecial(conditions, stat.lowerFirst);
  const baseItems = period ? TEAM_STAT_CONDITION_ITEMS_PERIOD : TEAM_STAT_CONDITION_ITEMS;
  // 被記録では、基準は相手が記録した成功数
  const critLabel = pctRuleLabel ? (mode === "against" ? `opp ${pctRuleLabel}` : pctRuleLabel) : undefined;
  const conditionItems = useMemo(() => (critLabel ? [criterionItem(critLabel, ""), ...baseItems] : baseItems), [critLabel, baseItems]);
  // タイトルに書く条件: 同じ項目は1つにまとめる。基準が最初のままなら基準は書かない（下の注に書く）
  const critOpts = { criterionSeed: critSeed };
  const critParts = mergedStatConditionParts(allConditions, conditionItems, critOpts);
  const critTitle = mergedStatConditionsTitle(allConditions, conditionItems, critOpts);
  const critSummary = [...critParts.criterion, ...critParts.others].join(critTitle.joiner);
  const hasStatConditions = statConditionMatcher(statConditions, conditionItems) !== null;
  // 条件が無く、前後半5分の特別な試合も除かない間は、これまでどおり（歴代は上位20位のファイル、シーズンは全クラブの試合ログ）。条件・区間・得失点差のときだけ索引を読む
  const useIndex = !!period || stat.indexOnly || minMade !== undefined || hasGameConditions(range.conditions) || hasStatConditions || !includeSpecial;
  const options = useGameRecordOptions(scope, season, league);

  // 歴代: 集計ファイルと名称の履歴。シーズン: そのシーズンの全クラブの試合ログ（使わない範囲・索引を使うときは読み込まない）
  const useFiles = !useIndex;
  // 歴代は、表示する表（種類・試合区分・項目）だけを読む（歴代のファイルは全部の表で約440KBあり、スマホで表示まで時間がかかっていた。DESIGN.md 355章）
  const recordTable = teamRecordTableName(mode, item.key);
  const { data: allTimeEntries, loading: rankingsLoading } = useJsonData(
    () => (allTime && useFiles ? fetchLeagueTeamRecordTable(recordTable, gameType, item.key, league) : Promise.resolve(null)),
    [allTime, useFiles, recordTable, gameType, item.key, league],
    { discardStale: true },
  );
  const { data: history } = useJsonData(() => (allTime && useFiles ? fetchTeamHistory() : Promise.resolve(null)), [allTime, useFiles]);
  const { data: teams, loading: teamsLoading } = useJsonData(
    () => (allTime || !useFiles ? Promise.resolve(null) : fetchTeams(season, league)),
    [allTime, season, useFiles, league],
  );
  const { gameLogsByTeam, loading: logsLoading } = useAllTeamGameLogs(season, allTime || !useFiles ? null : (teams ?? null), league);
  const index = useGameIndexViews("team", scope, season, useIndex, { league });
  const periodIndex = useTeamPeriodFiles(index.views, useIndex && !!period, league);

  const games = useMemo<TeamRecordGame[]>(() => {
    if (allTime || !useFiles || !teams || !gameLogsByTeam) return [];
    const all = teams.flatMap((t) =>
      (gameLogsByTeam.get(t.teamId) ?? []).map((g) => ({ ...g, season, teamId: t.teamId, teamName: t.teamName })),
    );
    return filterByGameType(all, gameType);
  }, [allTime, useFiles, teams, gameLogsByTeam, season, gameType]);

  const result = useMemo(
    () =>
      index.views && range.ready && (!period || periodIndex.files)
        ? queryTeamGameRecords({
            views: index.views,
            gameType,
            conditions: range.conditions,
            statConditions,
            stat,
            minMade,
            madeMax,
            includeSpecial,
            period: period && periodIndex.files ? { period, files: periodIndex.files } : undefined,
          })
        : null,
    [index.views, periodIndex.files, period, gameType, range.conditions, range.ready, statConditions, stat, minMade, madeMax, includeSpecial],
  );

  const rows = useMemo<TeamGameRecordRow[]>(
    () =>
      rerankByMade(
        useIndex
          ? (result?.rows ?? [])
          : allTime
            ? teamRecordRowsFromEntries(allTimeEntries ?? [], history, leagueTeamDisplayName)
            : seasonTeamRecordRows(games, mode, item.key),
        GAME_RECORD_TOP_N,
      ),
    [useIndex, result, allTime, allTimeEntries, history, mode, item.key, games],
  );
  const loading = useIndex ? index.loading || periodIndex.loading || !result : allTime ? rankingsLoading : teamsLoading || logsLoading;

  // シーズンを変えたとき（とページを開いたとき）に、そのシーズンに無い対戦相手・地区を外す
  useEffect(() => {
    if (allTime || !options.ready) return;
    const next = cleanGameConditionsForSeason(conditions, options.teams.map((t) => t.value), options.divisions);
    if (next) setConditions(next);
  }, [allTime, options, conditions, setConditions]);

  const seasonForTitle = allTime ? null : season;
  const teamName = (id: string) => {
    const t = options.teams.find((o) => o.value === id);
    return t ? (narrow ? t.label : t.name) : id;
  };
  const conditionLabels = composeLabels(
    gameRecordPeriodLabel(periodParam),
    gameTypeLabels(gameType, seasonForTitle),
    range.labels,
    gameRecordConditionLabels(conditions, teamName, includeSpecialDefault),
    critParts.criterion,
  );
  const periodNotes = period && result ? { overtime: period === "ot", shortGames: result.periodShortGames ?? 0, noRecordGames: result.periodNoRecordGames ?? 0, noPlusMinus: 0 } : undefined;
  const modeLabel = TEAM_RECORD_MODE_LABELS[mode];
  const title = allTime ? `歴代 チーム1試合${modeLabel} ${item.label}ランキング` : `${season}シーズン チーム1試合${modeLabel} ${item.label}ランキング`;
  const filename = buildExportFilename([`チーム1試合${modeLabel}`, allTime ? "歴代" : season, item.label, ...conditionLabels]);
  const isPct = ["fgPct", "twoPct", "tpPct", "ftPct"].includes(item.key);
  const hasPbp = rows.some((r) => r.fromPbp);

  const modeAxis = simpleSelectAxis({
    id: "recordMode",
    label: "記録の種類",
    options: (Object.keys(TEAM_RECORD_MODE_LABELS) as TeamRecordMode[]).map((m) => ({
      value: m,
      label: TEAM_RECORD_MODE_LABELS[m],
      ...(m === "worst" && period ? { disabled: true, disabledReason: PERIOD_WORST_UNSUPPORTED_REASON } : {}),
    })),
    value: mode,
    defaultValue: "record",
    onChange: (v) => setMode(v as TeamRecordMode),
  });
  const clearAll = () => {
    setGameType("regular");
    setPeriod("all");
    setConditions(DEFAULT_GAME_RECORD_CONDITIONS);
    range.clear();
    setStatConditions(critInitial);
  };
  const axesInput = { conditions, onChange: setConditions, teams: options.teams, divisions: options.divisions, teamDivisions: options.teamDivisions, includeSpecial, includeSpecialDefault, league };
  const axes: FilterAxis[] = [
    gameTypeAxis(gameType, setGameType, seasonForTitle),
    periodAxis(periodParam, setPeriod, GAME_RECORD_PERIOD_OPTIONS, {}),
    modeAxis,
    ...range.primaryAxes,
    ...gameRecordPrimaryAxes(axesInput),
    ...gameRecordAdvancedAxes(axesInput),
    ...range.dateAxes,
  ];

  return (
    <>
      <FilterBar
        axes={axes}
        stateKey="rankings:team:game"
        onClearAll={clearAll}
        advancedExtra={statConditionsBarExtra(allConditions, setStatConditions, conditionItems, { defaultKey: critSeed !== null ? CRITERION_KEY : "pts", initial: critInitial, summary: critSummary })}
      />
      <FilterBar
        simple
        wide
        stateKey="rankings:team:game:stat"
        axes={[
          statItemAxis(items, item.key, (key) => {
            setStatKey(key);
            deleteUrlParams(["sk", "mm"]);
          }),
        ]}
      />
      {useIndex && (index.error ?? periodIndex.error) ? (
        <div className="error-message">
          <p>1試合の記録を読み込めませんでした（{index.error ?? periodIndex.error}）。</p>
          <button type="button" className="load-more-button" onClick={() => (index.retry(), periodIndex.retry())}>
            再読み込み
          </button>
        </div>
      ) : loading ? (
        <p className="loading">読み込み中...</p>
      ) : rows.length === 0 ? (
        <>
          <p className="empty-message">この条件の試合がありません</p>
          {result && (
            <GameRecordNotes excludedSpecial={result.excludedSpecial} ascendingDefault={!includeSpecialDefault} positionFallback={false} period={periodNotes} />
          )}
        </>
      ) : (
        <>
          <ExportImageButton
            targetRef={exportRef}
            filename={filename}
            baseDate={baseDateOf(allTime, season, gameType)}
            ranking={{ media: "ロゴ", unit: "件", top: TEAM_RECORD_TOP_N }}
          />
          <ExportTarget ref={exportRef} className="export-target-compact export-target-rankings-team" baseDate={baseDateOf(allTime, season, gameType)}>
            <ConditionTitle title={title} exportScopeExtra={range.scopeExtra} periodHead={periodTitleHead(GAME_RECORD_PERIOD_OPTIONS.find((o) => o.value === periodParam))} conditions={conditionLabels} statConditions={critTitle} />
            <RankedList
              rows={rows}
              def={{
                key: item.key,
                label: item.label,
                value: (r) => r.value,
                format: (r) => formatTeamRecordValue(item.key, r.value),
                higherIsBetter: !teamRecordLowerFirst(mode, item.key),
              }}
              renderValue={(r) => (
                <>
                  <RecordValue
                    text={formatTeamRecordValue(item.key, r.value)}
                    fraction={r.made !== undefined && r.attempted !== undefined ? [r.made, r.attempted] : undefined}
                  />
                  {r.fromPbp && <span title={PBP_NOTE}>※</span>}
                </>
              )}
              tieKey={tieKeyWithMade}
              rowKey={(r) => `${r.scheduleKey}-${r.teamId}`}
              name={(r) => <ResponsiveTeamName teamId={r.teamId} name={r.teamName} />}
              subLabel={(r) => <TeamGameRecordLine r={r} />}
              linkTo={(r) => `/teams/${r.teamId}?season=${r.season}`}
              subLinkTo={(r) => `/games/${r.scheduleKey}?season=${r.season}`}
              teamColor={(r) => teamColorOf(teamColors, r.teamId, r.season)?.primary}
              chipColor={(r) => teamChipColor(r.teamId, teamColors, r.season)}
              colorSeason={(r) => r.season}
              saveAbbr={(r) => teamShortName(r.teamId, r.teamName)}
              avatar={(r) => <TeamLogo teamId={r.teamId} size={48} placeholder />}
              exportKeepSub
              limit={TEAM_RECORD_TOP_N}
              tieExpandMax={GAME_RECORD_TIE_EXPAND_MAX}
              unit="試合"
              sortable={false}
              statScope="team"
              compact
            />
            {isPct && minMade === 0 && madeMax === undefined && (
              <p className="rule-change-footnote">※ 成功数の基準を外しているため、試投のあった{period ? "記録" : "試合"}すべてが対象です。同じ率の中は試投数の多い{period ? "記録" : "試合"}から並べます。</p>
            )}
            {isPct && minMade !== undefined && (minMade > 0 || madeMax !== undefined) && (
              <p className="rule-change-footnote">
                ※ 成功率は、{critLabel}が{minMade > 0 ? (madeMax !== undefined ? `${minMade}〜${madeMax}` : `${minMade}以上`) : `${madeMax}以下`}の{period ? "記録" : "試合"}だけが対象です。同じ率の中は試投数の多い{period ? "記録" : "試合"}から並べます。
              </p>
            )}
            {isPct && !period && minMade === undefined && <p className="rule-change-footnote">※ {TEAM_PCT_MIN_MADE_NOTE}同じ率の中は試投数の多い試合から並べます。</p>}
            {isPct && period && minMade === undefined && (
              <p className="rule-change-footnote">
                ※ 成功率は、最低成功数（試合全体の基準を区間の長さに合わせて下げた数。{teamPctMinMade(item.key, period)}以上）を満たす記録だけが対象です。同じ率の中は試投数の多い記録から並べます。
              </p>
            )}
            {hasPbp && <p className="rule-change-footnote">※ {PBP_NOTE}</p>}
            {mode === "against" && (
              <p className="rule-change-footnote">※ 被記録は、対戦相手がそのチーム相手に記録した値です。チーム名は、その値を記録された側のクラブです。</p>
            )}
            {useIndex && hasStatConditions && (
              <p className="rule-change-footnote">※ スタッツの条件は、記録したチーム自身の{period ? "その区間" : "その試合"}の値で判定します{mode === "against" ? "（被記録でも、対戦相手の値ではありません）" : ""}。</p>
            )}
            {result && (
              <GameRecordNotes
                excludedSpecial={result.excludedSpecial}
                ascendingDefault={!includeSpecialDefault}
                positionFallback={false}
                period={periodNotes}
              />
            )}
          </ExportTarget>
        </>
      )}
    </>
  );
}
