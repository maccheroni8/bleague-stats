import { rerankByMade, tieKeyWithMade } from "../lib/recordTieBreak";
import { useEffect, useMemo, useRef } from "react";
import { teamChipColor } from "../lib/teamChipColors";
import { teamColorOf } from "../lib/teamSeasonColors";
import type { PlayerGameRecordDef } from "../../shared/playerGameRecords";
import type { TeamColors } from "../../shared/types";
import { ACTIVE_LABEL, ACTIVE_PARAM, activeAxis, activeNote, useActivePlayerIds } from "../lib/activePlayers";
import { useCurrentPlayerNames } from "../lib/currentPlayerNames";
import { buildExportFilename, classTitleLabel, classificationConditionLabels, classificationLabels, composeLabels, gameTypeLabels, multiSelectLabels, periodTitleHead } from "../lib/conditionLabels";
import { teamShortName } from "../../shared/teamNames";
import { fetchLeaguePlayerGameRecordTable, fetchPlayerGameRecords } from "../lib/data";
import type { PlayerRecordPartGroup } from "../lib/leagueRecordParts";
import { useLeague } from "../lib/league";
import { ROLE_PARAM, roleAxis, roleLabels } from "../lib/appearanceRole";
import { classificationAxis, rookieAxis, gameTypeAxis, multiSelectAxis, periodAxis, simpleSelectAxis, statItemAxis, type FilterAxis } from "../lib/filterAxes";
import { isRookieFilter, rookieKindOf, positionFilterOptions, selectedPositionLabels, splitSeasonsOnly, withRookie, SPLIT_CLASSIFICATION_FIRST_SEASON, SPLIT_CLASSIFICATION_UNAVAILABLE_REASON, splitClassificationBlocked, topFileClassKey } from "../lib/classificationFilter";
import { hasRegistrationChanges, splitRecordedSeasons, useRegistrationChanges } from "../lib/registrationScope";
import { ClassificationNotes } from "./ClassificationNotes";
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
  GAME_RECORD_PERIOD_OPTIONS,
  GAME_RECORD_PERIOD_PARAM,
  PERIOD_ASTED_UNSUPPORTED_REASON,
  CLUTCH_UNSUPPORTED_STAT_KEYS,
  CLUTCH_UNSUPPORTED_STAT_REASON,
  PERIOD_PLUS_MINUS_UNSUPPORTED_REASON,
  PERIOD_WORST_UNSUPPORTED_REASON,
  gameRecordPeriodLabel,
  gameRecordPeriodOf,
  periodPlusMinusUnsupported,
} from "../lib/gameRecordPeriod";
import {
  GAME_RECORD_TIE_EXPAND_MAX,
  PLAYER_RECORD_MODE_LABELS,
  PLAYER_STAT_CONDITION_ITEMS,
  playerQueryStats,
  queryPlayerGameRecords,
  type PlayerRecordMode,
  type PlayerRecordRow,
} from "../lib/gameRecordQuery";
import { useGameIndexViews, useGameRecordOptions, usePlayerPeriodViews, useRookieFile } from "../lib/useGameRecordData";
import { PlayerGameRecordLine, playerGameRecordRankingUrl } from "./PlayerGameRecordLine";
import { formatPlayerGameRecordValue, playerGameRecordFraction, playerGameRecordMinMadeNote, playerPctMinBase } from "../lib/playerGameRecordFormat";
import { ROOKIE_UNSUPPORTED_REASON, rookieSupportedSeason } from "../lib/rookieFilter";
import { CRITERION_KEY, mergedStatConditionParts, mergedStatConditionsTitle, statConditionMatcher } from "../lib/statConditions";
import { useNarrow } from "../lib/teamLabel";
import { deleteUrlParams, enumParam, listParam, stringParam, useUrlState } from "../lib/urlState";
import { GAME_TYPE_PARAM, PLAYER_GROUP_PARAM, POSITION_PARAM, RECORDS_SCOPE_PARAM, type RecordsScope } from "../lib/urlFilterParams";
import type { SeasonGameTypeFilter } from "../lib/playerSeasonBoxscore";
import { useJsonData } from "../lib/useJsonData";
import { ConditionTitle } from "./ConditionTitle";
import { ExportImageButton } from "./ExportImageButton";
import { ExportTarget } from "./ExportTarget";
import { baseDateOf } from "../lib/dataBaseDate";
import { FilterBar } from "./FilterBar";
import { criterionArgs, criterionConditionsParam, criterionItem, legacyMinMade, scaledMinMade, seedConditions, withoutCriterion } from "../lib/minCriterion";
import { GameRecordNotes } from "./GameRecordNotes";
import { PlayerNamePool } from "./PlayerNamePool";
import { PlayerPhoto } from "./PlayerPhoto";
import { statJa } from "../lib/statNames";
import { RankedList } from "./RankedList";
import { RecordValue } from "./RecordValue";
import { ResponsivePlayerName } from "./ResponsivePlayerName";
import { ResponsiveTeamName } from "./ResponsiveTeamName";
import { statConditionsBarExtra } from "./StatConditionsEditor";

/**
 * ランキング > 個人 > 1試合記録（DESIGN.md 190章・220章）。範囲「歴代」は全シーズン（data/league-player-game-records.json）、
 * 「シーズン」はページで選んでいるシーズン（data/{season}/player-game-records.json）の、選手の1試合の記録の上位20位。
 * 条件なしの初期表示は、夜間の集計が書き出した上位20位のファイルを使い、全選手の試合ログは読まない。
 * 試合の条件・ルーキー・ポジション・スタッツの条件・ワースト（少ない順）を付けたときだけ、1試合行の索引（219章）を読んで集計する。
 * 試合区分はレギュラーシーズン／ポストシーズン／合算
 */

const STAT_PARAM = stringParam("stat", "pts", (v) => /^\w+$/.test(v));
export const PLAYER_RECORD_MODE_PARAM = enumParam<PlayerRecordMode>("rmode", ["record", "worst"], "record");
const RANK_TOP_N = 20;
const EMPTY_POSITIONS: string[] = [];
/** ポジションの選択肢（そのシーズンに実際にいるかは見ず、すべて出す。索引を読まずに選べるように） */
export const POSITION_OPTIONS = positionFilterOptions(["PG", "PG/SG", "SG", "SG/SF", "SF", "SF/PF", "PF", "C/PF", "C"].map((position) => ({ position })));


export function PlayerGameRecordRanking({ season, teamColors }: { season: string; teamColors: Record<string, TeamColors> | undefined }) {
  const exportRef = useRef<HTMLDivElement>(null);
  const narrow = useNarrow();
  const league = useLeague();
  const [urlScope] = useUrlState(RECORDS_SCOPE_PARAM, "allTime");
  // B.ONE の歴代は旧B2＋B.ONE の季だけ（data/one/。DESIGN.md 506-14章）
  const scope: RecordsScope = urlScope;
  const [gameType, setGameType] = useUrlState(GAME_TYPE_PARAM, "regular");
  const [group, setGroup] = useUrlState(PLAYER_GROUP_PARAM, "all");
  const [mode, setMode] = useUrlState(PLAYER_RECORD_MODE_PARAM, "record");
  const [statParam, setStatKey] = useUrlState(STAT_PARAM, "pts");
  const [positions, setPositions] = useUrlState(POSITION_PARAM, EMPTY_POSITIONS);
  const [conditions, setConditions] = useUrlState(gameRecordConditionsParam, DEFAULT_GAME_RECORD_CONDITIONS);
  const [activeParam, setActive] = useUrlState(ACTIVE_PARAM, "all");
  const [periodParam, setPeriod] = useUrlState(GAME_RECORD_PERIOD_PARAM, "all");
  const [role, setRole] = useUrlState(ROLE_PARAM, "both");
  const allTime = scope === "allTime";
  // 対象期間（前半戦・後半戦・期間指定・バイウィークの区間）。シーズン単位の表だけ。集計には試合の条件と一緒に渡す
  const range = useGameRecordRange({ season, league, enabled: !allTime, gameType, conditions });
  // Q別・前後半（試合全体は null）。選ぶと、その区間の値で条件・並びを決める（ピリオド別の索引。DESIGN.md 225章）
  const period = gameRecordPeriodOf(periodParam);
  // 現役の絞り込みは歴代だけ（過去の選手が混ざる範囲）
  const activeOn = allTime && activeParam === "active";
  const seasonForTitle = allTime ? null : season;

  // 項目: 記録＝記録の全項目（PLAYER_GAME_RECORD_STATS）、ワースト＝成功率6つ・EFF・+/-（少ない順）とTOV（多い順）。
  // 区間を選んでいる間は、ワースト（少ない順）・被アシスト率は選べない。+/- は公式のQ別・前後半の値がある2022-23以降だけ
  const stats = useMemo(
    () =>
      playerQueryStats(mode).map((s) => {
        const disabledReason = !period
          ? undefined
          : s.key === "astedPct"
            ? PERIOD_ASTED_UNSUPPORTED_REASON
            : period === "clutch" && CLUTCH_UNSUPPORTED_STAT_KEYS.includes(s.key)
              ? CLUTCH_UNSUPPORTED_STAT_REASON
              : s.key === "plusMinus" && !allTime && periodPlusMinusUnsupported(season)
              ? PERIOD_PLUS_MINUS_UNSUPPORTED_REASON
              : undefined;
        return { ...s, disabled: !!disabledReason, disabledReason };
      }),
    [mode, period, allTime, season],
  );
  const selectableStats = stats.filter((s) => !s.disabled);
  const stat = selectableStats.find((s) => s.key === statParam) ?? selectableStats.find((s) => s.key === "pts") ?? selectableStats[0]!;
  const def: PlayerGameRecordDef = stat.def;
  const pctBase = playerPctMinBase(def.key);
  // 成功率の項目の掲載基準（最低成功数）は、詳細フィルタのスタッツの条件の1行目に最初から入っている（「FGM 以上 5」等。区間を選んだときは、区間の長さに合わせて下げた数）。
  // 数を変える・以下の行で上限をつける・行を消して基準なしにする、を詳細フィルタだけでできる（DESIGN.md 478章）
  const critSeed = pctBase ? scaledMinMade(pctBase.base, period) : null;
  const critCodec = useMemo(() => criterionConditionsParam(critSeed, legacyMinMade(period)), [critSeed, period]);
  const critInitial = useMemo(() => seedConditions(critSeed), [critSeed]);
  const [allConditions, setStatConditions] = useUrlState(critCodec, critInitial);
  const crit = criterionArgs(allConditions, critSeed);
  const statConditions = useMemo(() => withoutCriterion(allConditions), [allConditions]);
  const conditionItems = useMemo(() => (pctBase ? [criterionItem(pctBase.label, ""), ...PLAYER_STAT_CONDITION_ITEMS] : PLAYER_STAT_CONDITION_ITEMS), [pctBase]);
  // タイトルに書く条件: 同じ項目は1つにまとめる。基準が最初のままなら基準は書かない（下の注に書く）
  const critOpts = { criterionSeed: critSeed };
  const critParts = mergedStatConditionParts(allConditions, conditionItems, critOpts);
  const critTitle = mergedStatConditionsTitle(allConditions, conditionItems, critOpts);
  const critSummary = [...critParts.criterion, ...critParts.others].join(critTitle.joiner);
  // 最初の基準のままなら undefined（今までの経路。上位20位のファイルで出せる）
  const minMade = crit.changed ? crit.min : undefined;
  const madeMax = crit.max;
  const includeSpecialDefault = effectiveIncludeSpecial(DEFAULT_GAME_RECORD_CONDITIONS, stat.lowerFirst);
  const includeSpecial = effectiveIncludeSpecial(conditions, stat.lowerFirst);
  const hasStatConditions = statConditionMatcher(statConditions, PLAYER_STAT_CONDITION_ITEMS) !== null;

  // 登録区分の上位20位の表（日本人・外国籍・帰化・アジアのまとめ）。分けた区分（外国籍・帰化・アジア特別枠）はファイルに無いので索引から（null）
  const topKey = topFileClassKey(group);
  // シーズンの途中で区分が変わった選手がいるシーズンは、日本人・まとめも索引の試合ごとの区分で数える（上位20位のファイルは選手ごとの1つの区分で作られている）
  const registrationChanges = useRegistrationChanges(allTime ? splitRecordedSeasons() : [season], league, topKey === "jp" || topKey === "intl");
  // 分けた区分を選べないシーズン（388章から無い）で選んでいるときは、表の代わりに理由を出す（通算・歴代は全シーズンの試合を試合の日の区分で数える）
  const classBlocked = splitClassificationBlocked(group, allTime ? null : season);
  // 条件が無く、上位20位のファイルで出せる間は索引を読まない。ファイルに無い表（ワースト）・条件・ルーキー・ポジション・前後半5分の特別試合を除く指定は索引から
  const useIndex =
    !classBlocked &&
    (!!period ||
      stat.indexOnly ||
      minMade !== undefined ||
      hasGameConditions(range.conditions) ||
      positions.length > 0 ||
      isRookieFilter(group) ||
      hasStatConditions ||
      role !== "both" ||
      !includeSpecial ||
      activeOn ||
      topKey === null ||
      hasRegistrationChanges(registrationChanges));

  const options = useGameRecordOptions(scope, season, league);
  // 登録区分の上位20位の表（日本人・外国籍・帰化・アジアのまとめ）か、全選手の表か
  const partGroup: PlayerRecordPartGroup = topKey === "jp" || topKey === "intl" ? topKey : "all";
  // シーズン: そのシーズンの上位20位のファイル。歴代: 表示する表（区分・試合区分・項目）だけを読む
  // （歴代のファイルは全部の表で約520KBあり、スマホで表示まで約6秒かかっていた。DESIGN.md 355章）
  const { data: seasonFile, loading: seasonFileLoading } = useJsonData(
    () => (useIndex || allTime ? Promise.resolve(null) : fetchPlayerGameRecords(season, league)),
    [allTime, season, useIndex, league],
  );
  const { data: allTimeTable, loading: allTimeTableLoading } = useJsonData(
    () => (useIndex || !allTime ? Promise.resolve(null) : fetchLeaguePlayerGameRecordTable(partGroup, gameType, def.key, league).then((entries) => ({ entries }))),
    [allTime, useIndex, partGroup, gameType, def.key, league],
    { discardStale: true },
  );
  const fileLoading = allTime ? allTimeTableLoading : seasonFileLoading;
  const index = useGameIndexViews("player", scope, season, useIndex, { fromSeason: topKey === null && splitSeasonsOnly(group) ? SPLIT_CLASSIFICATION_FIRST_SEASON : null, league });
  const periodIndex = usePlayerPeriodViews(index.views, useIndex && !!period, league);
  const rookies = useRookieFile(useIndex && isRookieFilter(group), league, rookieKindOf(group) ?? "rookie");
  const active = useActivePlayerIds(activeOn);
  // 歴代で索引から作る表は、選手名を今の登録名にそろえる（上位20位のファイルは、作る側でそろえてある）
  const current = useCurrentPlayerNames(allTime && useIndex);

  const result = useMemo(
    () =>
      index.views && range.ready && (!period || periodIndex.views) && (!isRookieFilter(group) || rookies.file) && (!activeOn || active.ids) && (!allTime || current.names)
        ? queryPlayerGameRecords({
            views: index.views,
            gameType,
            conditions: range.conditions,
            group,
            positions,
            statConditions,
            rookies: rookies.file,
            activeIds: activeOn ? active.ids : null,
            role,
            currentNames: allTime ? current.names : null,
            stat,
            minMade,
            madeMax,
            includeSpecial,
            period: period && periodIndex.views ? { period, views: periodIndex.views } : undefined,
          })
        : null,
    [index.views, periodIndex.views, period, gameType, range.conditions, range.ready, group, positions, statConditions, rookies.file, activeOn, active.ids, allTime, current.names, stat, minMade, madeMax, includeSpecial, role],
  );

  // 区間を選んだとき（とページを開いたとき）に、選べない「ワースト」を外す
  useEffect(() => {
    if (period && mode === "worst") setMode("record");
  }, [period, mode, setMode]);

  // シーズンを変えたとき（とページを開いたとき）に、そのシーズンに無い対戦相手・地区・ルーキーを外す
  useEffect(() => {
    if (allTime) return;
    if (isRookieFilter(group) && !rookieSupportedSeason(season)) setGroup(withRookie(group, false));
    if (!options.ready) return;
    const next = cleanGameConditionsForSeason(conditions, options.teams.map((t) => t.value), options.divisions);
    if (next) setConditions(next);
  }, [allTime, season, league, group, conditions, options, setGroup, setConditions]);

  // 登録区分を選んだときは、その区分の選手だけの中での上位（区分ごとの表。DESIGN.md 197章）
  const seasonTables = partGroup === "all" ? seasonFile?.byGameType : seasonFile?.byClassification?.[partGroup];
  // 表が無い（ファイルが無い・その区分の表が無い）ときは null
  const fileEntries = allTime ? (allTimeTable?.entries ?? null) : seasonTables ? (seasonTables[gameType]?.[def.key] ?? []) : null;
  const entries: PlayerRecordRow[] | undefined = useIndex ? result?.rows : rerankByMade(fileEntries ?? [], RANK_TOP_N);
  const loading = registrationChanges.loading || (useIndex ? index.loading || periodIndex.loading || rookies.loading || active.loading || current.loading : fileLoading);
  const failure = useIndex ? (index.error ?? periodIndex.error ?? rookies.error ?? active.error ?? current.error) : null;
  const noData = !classBlocked && !useIndex && !loading && !fileEntries;

  const teamName = (id: string) => {
    const t = options.teams.find((o) => o.value === id);
    return t ? (narrow ? t.label : t.name) : id;
  };
  const positionLabels = positions.length > 0 ? multiSelectLabels("ポジション", selectedPositionLabels(POSITION_OPTIONS, positions), "全ポジション") : [];
  // 条件の行: 画面は「登録区分: 日本人」を書き、保存画像はタイトルの頭に区分名を付けるので書かない（DESIGN.md 472章）
  const conditionLabelsFor = (classLabels: string[]) =>
    composeLabels(
    gameRecordPeriodLabel(periodParam),
    activeOn && ACTIVE_LABEL,
    group !== "all" && classLabels,
    positionLabels,
    gameTypeLabels(gameType, seasonForTitle),
    roleLabels(role, null),
    range.labels,
    gameRecordConditionLabels(conditions, teamName, includeSpecialDefault),
    critParts.criterion,
    );
  const conditionLabels = conditionLabelsFor(group !== "all" ? classificationLabels(group) : []);
  const exportConditionLabels = conditionLabelsFor(group !== "all" ? classificationConditionLabels(group) : []);
  const modeLabel = mode === "worst" ? "ワースト" : "記録";
  const defJa = statJa(def.label);
  const classTitle = classTitleLabel(group);
  const classPart = classTitle ? `${classTitle} ` : "";
  const exportTitle = allTime ? `歴代 ${classPart}個人1試合${modeLabel} ${defJa}ランキング` : `${season}シーズン ${classPart}個人1試合${modeLabel} ${defJa}ランキング`;
  const title = allTime ? `歴代 個人1試合${modeLabel} ${defJa}ランキング` : `${season}シーズン 個人1試合${modeLabel} ${defJa}ランキング`;
  const filename = buildExportFilename([`個人1試合${modeLabel}`, allTime ? "歴代" : season, defJa, ...(classTitle ? [classTitle] : []), ...exportConditionLabels]);
  const minNote = playerGameRecordMinMadeNote(def.key, period ? { key: period, label: period === "ot" ? "延長" : period === "clutch" ? "クラッチタイム" : period === "h1" ? "前半" : period === "h2" ? "後半" : `${period.slice(1)}Q` } : undefined, minMade, madeMax);
  const seasonOf = (e: PlayerRecordRow) => e.season ?? season;
  const periodNotes = period && result ? { overtime: period === "ot", shortGames: result.periodShortGames ?? 0, noRecordGames: result.periodNoRecordGames ?? 0, noPlusMinus: result.excludedNoPlusMinus ?? 0 } : undefined;

  const clearAll = () => {
    setGroup("all");
    setActive("all");
    setGameType("regular");
    setPeriod("all");
    setRole("both");
    setPositions(EMPTY_POSITIONS);
    setConditions(DEFAULT_GAME_RECORD_CONDITIONS);
    range.clear();
    setStatConditions(critInitial);
  };
  const axesInput = { conditions, onChange: setConditions, teams: options.teams, divisions: options.divisions, teamDivisions: options.teamDivisions, includeSpecial, includeSpecialDefault, league };
  const axes: FilterAxis[] = [
    classificationAxis(group, setGroup, {
      season: allTime ? null : season,
    }),
    rookieAxis(group, setGroup, { disabledReason: !allTime && !rookieSupportedSeason(season) ? ROOKIE_UNSUPPORTED_REASON : undefined }),
    ...(allTime ? [activeAxis(activeParam, setActive)] : []),
    gameTypeAxis(gameType, setGameType, seasonForTitle),
    periodAxis(periodParam, setPeriod, GAME_RECORD_PERIOD_OPTIONS, {}),
    roleAxis({ role, onChange: setRole }),
    simpleSelectAxis({
      id: "recordMode",
      label: "記録の種類",
      options: (Object.keys(PLAYER_RECORD_MODE_LABELS) as PlayerRecordMode[]).map((m) => ({
        value: m,
        label: PLAYER_RECORD_MODE_LABELS[m],
        ...(m === "worst" && period ? { disabled: true, disabledReason: PERIOD_WORST_UNSUPPORTED_REASON } : {}),
      })),
      value: mode,
      defaultValue: "record",
      onChange: (v) => setMode(v as PlayerRecordMode),
    }),
    ...range.primaryAxes,
    ...gameRecordPrimaryAxes(axesInput),
    multiSelectAxis({
      id: "g.position",
      label: "ポジション",
      tier: "advanced",
      options: POSITION_OPTIONS,
      selected: positions,
      onChangeSelected: setPositions,
      allLabel: "全ポジション",
    }),
    ...gameRecordAdvancedAxes(axesInput),
    ...range.dateAxes,
  ];

  return (
    <>
      <FilterBar
        axes={axes}
        stateKey="rankings:player:game"
        onClearAll={clearAll}
        advancedExtra={statConditionsBarExtra(allConditions, setStatConditions, conditionItems, { defaultKey: pctBase ? CRITERION_KEY : "pts", initial: critInitial, summary: critSummary })}
      />
      <FilterBar
        simple
        wide
        stateKey="rankings:player:game:stat"
        axes={[
          statItemAxis(
            stats.map((s) => ({
              key: s.key,
              label: s.label,
              disabled: s.disabled,
              disabledReason: s.disabledReason,
            })),
            def.key,
            (key) => {
              setStatKey(key);
              // 項目を変えたら、別の項目の基準の行（と前の書き方の基準）を引き継がない
              deleteUrlParams(["sk", "mm"]);
            },
          ),
        ]}
      />
      {failure ? (
        <div className="error-message">
          <p>1試合の記録を読み込めませんでした（{failure}）。</p>
          <button
            type="button"
            className="load-more-button"
            onClick={() => {
              index.retry();
              active.retry();
              current.retry();
            }}
          >
            再読み込み
          </button>
        </div>
      ) : classBlocked ? (
        <p className="empty-message">{SPLIT_CLASSIFICATION_UNAVAILABLE_REASON}</p>
      ) : loading || (useIndex && !result) ? (
        <p className="loading">読み込み中...</p>
      ) : noData ? (
        <p className="empty-message">データがありません</p>
      ) : !entries || entries.length === 0 ? (
        <>
          <p className="empty-message">この条件の試合がありません</p>
          {result && <GameRecordNotes excludedSpecial={result.excludedSpecial} ascendingDefault={includeSpecialDefault === false} positionFallback={false} period={periodNotes} />}
        </>
      ) : (
        <>
          <ExportImageButton
            targetRef={exportRef}
            filename={filename}
            baseDate={baseDateOf(allTime, season, gameType)}
            ranking={{ media: "写真", unit: "件", top: RANK_TOP_N }}
          />
          <ExportTarget ref={exportRef} className="export-target-compact export-target-rankings-player export-target-teamcol" baseDate={baseDateOf(allTime, season, gameType)}>
            <ConditionTitle title={title} exportScopeExtra={range.scopeExtra} periodHead={periodTitleHead(GAME_RECORD_PERIOD_OPTIONS.find((o) => o.value === periodParam))} periodHeadAfter={classTitle ? `${classTitle} ` : undefined} conditions={conditionLabels} exportTitle={exportTitle} exportConditions={exportConditionLabels} statConditions={critTitle} />
            <PlayerNamePool names={entries.map((e) => e.playerName)}>
              <RankedList
                rows={entries}
                def={{
                  key: def.key,
                  label: def.label,
                  value: (e) => e.value,
                  format: (e) => formatPlayerGameRecordValue(def, e.value),
                  higherIsBetter: !stat.lowerFirst,
                }}
                renderValue={(e) => <RecordValue text={formatPlayerGameRecordValue(def, e.value)} fraction={playerGameRecordFraction(e)} />}
                tieKey={tieKeyWithMade}
                rowKey={(e) => `${e.scheduleKey}-${e.playerId}`}
                name={(e) => <ResponsivePlayerName name={e.playerName} exportLineFirst />}
                subLabel={(e) => <PlayerGameRecordLine e={e} season={seasonOf(e)} showPosition={positions.length > 0} />}
                linkTo={(e) => `/players/${e.playerId}?season=${seasonOf(e)}`}
                subLinkTo={(e) => `/games/${e.scheduleKey}?season=${seasonOf(e)}`}
                teamColor={(e) => teamColorOf(teamColors, e.teamId, seasonOf(e))?.primary}
                chipColor={(e) => teamChipColor(e.teamId, teamColors, seasonOf(e))}
                colorSeason={(e) => seasonOf(e)}
                avatar={(e) => <PlayerPhoto playerId={e.playerId} size={56} className="player-cell-photo" placeholder season={seasonOf(e)} teamId={e.teamId} />}
                exportKeepSub
                teamCol={{
                  abbr: (e) => teamShortName(e.teamId, e.teamName),
                  // 名前の下は「日付（シーズン） vs 対戦相手」（自チームはチームの列に出す）
                  subWide: (e) => <PlayerGameRecordLine e={e} season={seasonOf(e)} showPosition={positions.length > 0} withoutTeam />,
                }}
                nameLineFirst
                limit={RANK_TOP_N}
                tieExpandMax={GAME_RECORD_TIE_EXPAND_MAX}
                unit="試合"
                sortable={false}
                compact
              />
              {minNote && <p className="rule-change-footnote">※ {minNote}</p>}
              {activeOn && <p className="rule-change-footnote">※ {activeNote()}</p>}
              <ClassificationNotes filter={group} scope={allTime ? "allTime" : "season"} />
              {result && (
                <GameRecordNotes
                  excludedSpecial={result.excludedSpecial}
                  ascendingDefault={includeSpecialDefault === false}
                  rookie={rookieKindOf(group) === "rookie" ? { allTime } : undefined}
                  positionFallback={positions.length > 0 && entries.some((e) => e.positionFallback)}
                  period={periodNotes}
                />
              )}
            </PlayerNamePool>
          </ExportTarget>
        </>
      )}
    </>
  );
}
