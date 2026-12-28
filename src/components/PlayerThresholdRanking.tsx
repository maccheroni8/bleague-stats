import { useLeague } from "../lib/league";
import { useEffect, useMemo, useRef, useState } from "react";
import type { TeamColors } from "../../shared/types";
import { isRookieFilter, rookieKindOf, splitSeasonsOnly, withRookie, SPLIT_CLASSIFICATION_FIRST_SEASON, SPLIT_CLASSIFICATION_UNAVAILABLE_REASON, splitClassificationBlocked } from "../lib/classificationFilter";
import { ClassificationNotes } from "./ClassificationNotes";
import { ACTIVE_LABEL, ACTIVE_PARAM, activeAxis, activeNote, useActivePlayerIds } from "../lib/activePlayers";
import { useCurrentPlayerNames } from "../lib/currentPlayerNames";
import { buildExportFilename, classTitleLabel, classificationConditionLabels, classificationLabels, composeLabels, gameTypeLabels, multiSelectLabels, THRESHOLD_FILENAME_MAX_BYTES } from "../lib/conditionLabels";
import { selectedPositionLabels } from "../lib/classificationFilter";
import { classificationAxis, rookieAxis, gameTypeAxis, multiSelectAxis, simpleSelectAxis, type FilterAxis } from "../lib/filterAxes";
import { currentSeason } from "../lib/season";
import { seasonGameTypeLabels } from "../lib/postseasonLabels";
import { DEFAULT_GAME_RECORD_CONDITIONS, cleanGameConditionsForSeason, gameRecordConditionLabels, gameRecordConditionsParam } from "../lib/gameRecordConditions";
import { gameRecordAdvancedAxes, gameRecordPrimaryAxes } from "../lib/gameRecordAxes";
import { useGameRecordRange } from "../lib/useGameRecordRange";
import { rookieNote, ROOKIE_UNSUPPORTED_REASON, rookieSupportedSeason } from "../lib/rookieFilter";
import { activeStatConditions } from "../lib/statConditions";
import { TITLE_BREAK, thresholdFilenameText, thresholdTitleText } from "../lib/thresholdTitle";
import { useNarrow } from "../lib/teamLabel";
import {
  DEFAULT_THRESHOLD,
  THRESHOLD_ITEMS,
  THRESHOLD_CAREER_MIN_GAMES,
  THRESHOLD_QUICK_VALUES,
  queryThresholdAge,
  queryThresholdCount,
  queryThresholdStreaks,
  thresholdActive,
} from "../lib/thresholdQuery";
import { THRESHOLD_AGE_PARAM, THRESHOLD_ONGOING_PARAM, THRESHOLD_REVERSE_PARAM, THRESHOLD_SORT_PARAM, THRESHOLD_UNIT_PARAM, thresholdParam } from "../lib/thresholdParams";
import {
  DEFAULT_PLAYER_CONDITIONS,
  filterRowsByPlayer,
  playerConditionJudge,
  playerConditionLabels,
  thresholdPlayerItems,
  thresholdPlayerParam,
  usesCareer,
} from "../lib/thresholdPlayerConditions";
import { useThresholdPlayers } from "../lib/useThresholdPlayers";
import { AGE_BASE_NOTE } from "../lib/age";
import { useUrlState } from "../lib/urlState";
import { GAME_TYPE_PARAM, PLAYER_GROUP_PARAM, POSITION_PARAM, RECORDS_SCOPE_PARAM } from "../lib/urlFilterParams";
import { useGameIndexViews, useGameRecordOptions, useRookieFile, useSeasonRosters } from "../lib/useGameRecordData";
import { ConditionTitle } from "./ConditionTitle";
import { ExportImageButton } from "./ExportImageButton";
import { ExportTarget } from "./ExportTarget";
import { baseDateOf } from "../lib/dataBaseDate";
import { FilterBar } from "./FilterBar";
import { POSITION_OPTIONS } from "./PlayerGameRecordRanking";
import { StatConditionsEditor } from "./StatConditionsEditor";
import { ThresholdAgeList, ThresholdCountList, ThresholdStreakList } from "./ThresholdLists";

const EMPTY_POSITIONS: string[] = [];

/**
 * ランキング > 個人 > 達成記録（DESIGN.md 223章）。「項目がしきい値以上（以下）の試合」を共通の条件にして、達成試合数・連続記録・達成時の年齢を並べる。
 * しきい値は1試合記録のスタッツの条件と同じ部品（項目・以上/以下・値。複数なら「すべて／どれか」）。試合の条件・登録区分・ポジション・現役も1試合記録と同じ。
 * 1試合行の索引（219章）を読んで集計する（画面だけの処理）。前後半5分の特別な試合は、既定で数えない
 */

export function PlayerThresholdRanking({ season, teamColors }: { season: string; teamColors: Record<string, TeamColors> | undefined }) {
  const exportRef = useRef<HTMLDivElement>(null);
  const league = useLeague();
  const narrow = useNarrow();
  const [unit] = useUrlState(THRESHOLD_UNIT_PARAM, "count");
  const [scope] = useUrlState(RECORDS_SCOPE_PARAM, "allTime");
  const [gameTypeParam, setGameType] = useUrlState(GAME_TYPE_PARAM, "regular");
  const [group, setGroup] = useUrlState(PLAYER_GROUP_PARAM, "all");
  const [positions, setPositions] = useUrlState(POSITION_PARAM, EMPTY_POSITIONS);
  const [conditions, setConditions] = useUrlState(gameRecordConditionsParam, DEFAULT_GAME_RECORD_CONDITIONS);
  const [threshold, setThreshold] = useUrlState(thresholdParam, DEFAULT_THRESHOLD);
  const [playerConditions, setPlayerConditions] = useUrlState(thresholdPlayerParam, DEFAULT_PLAYER_CONDITIONS);
  const [activeParamValue, setActive] = useUrlState(ACTIVE_PARAM, "all");
  const [sort, setSort] = useUrlState(THRESHOLD_SORT_PARAM, "count");
  const [which, setWhich] = useUrlState(THRESHOLD_AGE_PARAM, "young");
  // 並び順（見出しを押して切り替える向き。項目の既定の向きから反転しているか）。書き出しのサブタイトルには今の向きを書く
  const [reverseParam, setReverseParam] = useUrlState(THRESHOLD_REVERSE_PARAM, "default");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  // 達成試合数・連続記録・年齢を切り替えたときは、並びを既定の向きに戻す（開いたときのリンクの向きは残す）
  const prevUnitRef = useRef(unit);
  useEffect(() => {
    if (prevUnitRef.current === unit) return;
    prevUnitRef.current = unit;
    setReverseParam("default");
  }, [unit, setReverseParam]);
  const sortProps = {
    reversed: reverseParam === "reverse",
    onReversedChange: (r: boolean) => setReverseParam(r ? "reverse" : "default"),
    onDirChange: setSortDir,
  };
  const [ongoingParam, setOngoing] = useUrlState(THRESHOLD_ONGOING_PARAM, "all");
  // 連続記録は、レギュラーシーズンとポストシーズンを別に数える（合算は無い）。URLに合算があればレギュラーシーズンにする
  const gameType = unit === "streak" && gameTypeParam === "both" ? "regular" : gameTypeParam;
  const ongoingOnly = unit === "streak" && ongoingParam === "ongoing";
  // 達成試合数だけ、通算（全シーズン）かシーズン（選んでいるシーズン）かを選べる。ほかは全シーズン
  // B.ONE の全シーズンの表は旧B2＋B.ONE の季（DESIGN.md 506-14章）
  const allTime = unit !== "count" || scope === "allTime";
  // 対象期間（前半戦・後半戦・期間指定・バイウィークの区間）。シーズン単位の表だけ。集計には試合の条件と一緒に渡す
  const range = useGameRecordRange({ season, league, enabled: !allTime, gameType, conditions });
  // 現役の絞り込みは全シーズンの表だけ（過去の選手が混ざる範囲）
  const activeOn = allTime && activeParamValue === "active";
  const seasonForTitle = allTime ? null : season;
  const includeSpecial = conditions.includeSpecial ?? false;
  const ready = thresholdActive(threshold);

  const options = useGameRecordOptions(allTime ? "allTime" : "season", season, league);
  // 分けた区分を選べないシーズン（388章から無い）で選んでいるときは、表の代わりに理由を出す。全シーズンの表で分けた区分は記録のあるシーズン（全シーズン）の索引を読む
  const classBlocked = splitClassificationBlocked(group, allTime ? null : season);
  const index = useGameIndexViews("player", allTime ? "allTime" : "season", season, ready && !classBlocked, {
    fromSeason: splitSeasonsOnly(group) ? SPLIT_CLASSIFICATION_FIRST_SEASON : null,
    league,
  });
  const rookies = useRookieFile(ready && isRookieFilter(group), league, rookieKindOf(group) ?? "rookie");
  // 今季の名簿は、現役の絞り込みと、連続記録の「継続中」の判定に使う
  const active = useActivePlayerIds(activeOn || (ready && unit === "streak"));
  // 連続記録が名簿外のシーズンをはさんで途切れる判定は、そのリーグの登録季の一覧（player-careers の seasons。B.ONE は旧B2＋B.ONE）を使う
  const rosters = useSeasonRosters(ready && unit === "streak", league);
  // 全シーズンの表は、選手名を今の登録名にそろえる
  const current = useCurrentPlayerNames(allTime);

  // 選手の条件（年齢・身長など）。シーズンの表はシーズン成績ランキングと同じ値、全シーズンの表は今の値で判定する
  const playerItems = useMemo(() => thresholdPlayerItems(allTime ? currentSeason() : season, allTime, unit === "age"), [allTime, season, unit]);
  const judge = useMemo(() => playerConditionJudge(playerConditions, playerItems), [playerConditions, playerItems]);
  const condPlayers = useThresholdPlayers(ready && !!judge, { allTime, season, league, careers: usesCareer(playerConditions, playerItems) });

  const baseResult = useMemo(() => {
    if (!ready || !index.views || !range.ready || (isRookieFilter(group) && !rookies.file) || ((activeOn || unit === "streak") && !active.ids) || (allTime && !current.names)) return null;
    const input = {
      views: index.views,
      gameType,
      conditions: range.conditions,
      group,
      positions,
      rookies: rookies.file,
      activeIds: activeOn ? active.ids : null,
      currentNames: allTime ? current.names : null,
      threshold,
      includeSpecial,
    };
    if (unit === "streak") {
      if (!rosters.rosters || (gameType !== "regular" && gameType !== "playoff")) return null;
      const r = queryThresholdStreaks({ ...input, gameType, rosters: rosters.rosters, currentIds: active.ids, ongoingOnly });
      return r && { kind: "streak" as const, ...r };
    }
    if (unit === "age") {
      const r = queryThresholdAge({ ...input, which });
      return r && { kind: "age" as const, ...r };
    }
    const r = queryThresholdCount({ ...input, sort, career: allTime });
    return r && { kind: "count" as const, ...r };
  }, [ready, unit, index.views, gameType, range.conditions, range.ready, group, positions, rookies.file, activeOn, active.ids, rosters.rosters, ongoingOnly, which, allTime, current.names, threshold, includeSpecial, sort]);

  // 選手の条件は、集計が終わった行（1選手1行）を選手ごとに絞って順位を付け直す（試合は抜かないので、連続記録・達成率は変わらない）
  const result = useMemo(() => {
    if (!baseResult || !judge) return baseResult && { ...baseResult, unknownPlayers: 0, missingItems: [] as string[] };
    if (!condPlayers.players) return null;
    const playerOf = (id: string) => condPlayers.players!.get(id);
    const apply = <T extends { rank: number; value: number; playerId: string }>(rows: readonly T[]) => {
      const f = filterRowsByPlayer(rows, judge, playerOf);
      return { rows: f.rows, players: f.rows.length, unknownPlayers: f.unknown, missingItems: f.missing };
    };
    if (baseResult.kind === "streak") return { ...baseResult, ...apply(baseResult.rows) };
    if (baseResult.kind === "count") return { ...baseResult, ...apply(baseResult.rows) };
    return { ...baseResult, ...apply(baseResult.rows), unknownBirth: baseResult.unknownBirthIds.filter((id) => judge(playerOf(id)).verdict === "pass").length };
  }, [baseResult, judge, condPlayers.players]);

  // シーズンを変えたとき（とページを開いたとき）に、そのシーズンに無い対戦相手・地区・ルーキーを外す
  useEffect(() => {
    if (allTime) return;
    if (isRookieFilter(group) && !rookieSupportedSeason(season)) setGroup(withRookie(group, false));
    if (!options.ready) return;
    const next = cleanGameConditionsForSeason(conditions, options.teams.map((t) => t.value), options.divisions);
    if (next) setConditions(next);
  }, [allTime, season, league, group, conditions, options, setGroup, setConditions]);

  const teamName = (id: string) => {
    const t = options.teams.find((o) => o.value === id);
    return t ? (narrow ? t.label : t.name) : id;
  };
  // 見出し・保存ファイル名の条件の文（「20得点以上かつ10アシスト以上」。条件の欄・表の中の書き方とは別。DESIGN.md 569章）
  const thresholdText = thresholdTitleText(threshold, THRESHOLD_ITEMS);
  const positionLabels = positions.length > 0 ? multiSelectLabels("ポジション", selectedPositionLabels(POSITION_OPTIONS, positions), "全ポジション") : [];
  // 条件の行: 画面は「登録区分: 日本人」を書き、保存画像はタイトルの頭に区分名を付けるので書かない（DESIGN.md 472章）
  const conditionLabelsFor = (classLabels: string[]) =>
    composeLabels(
    activeOn && ACTIVE_LABEL,
    group !== "all" && classLabels,
    playerConditionLabels(playerConditions, playerItems),
    positionLabels,
    gameTypeLabels(gameType, seasonForTitle),
    range.labels,
    gameRecordConditionLabels(conditions, teamName, false),
    );
  const conditionLabels = conditionLabelsFor(group !== "all" ? classificationLabels(group) : []);
  // 見出しを押して向きを変えたときだけ、保存画像のサブタイトルに並び順を書く（普通の個人ランキングの「差の小さい順」と同じ書き方）
  const sortOrderText = (() => {
    if (reverseParam !== "reverse") return [];
    const asc = sortDir === "asc";
    if (unit === "age") return asc ? "若い順" : "年齢の高い順";
    if (unit === "streak") return asc ? "連続の短い順" : "連続の長い順";
    if (sort === "rate") return asc ? "達成率の低い順" : "達成率の高い順";
    return asc ? "達成試合数の少ない順" : "達成試合数の多い順";
  })();
  const exportConditionLabels = composeLabels(conditionLabelsFor(group !== "all" ? classificationConditionLabels(group) : []), sortOrderText);
  const scopeText = allTime ? (unit === "count" ? "通算" : "歴代") : `${season}シーズン`;
  const unitText =
    unit === "streak"
      ? ongoingOnly
        ? "継続中の連続記録"
        : "連続記録"
      : unit === "age"
        ? `達成時の年齢 ${which === "young" ? "最年少" : "最年長"}`
        : sort === "rate"
          ? "達成率"
          : "達成試合数";
  const classTitle = classTitleLabel(group);
  const exportTitle = `${scopeText} ${classTitle ? `${classTitle} ` : ""}${unitText}${TITLE_BREAK}（${thresholdText}）`;
  const title = `${scopeText} ${unitText}${TITLE_BREAK}（${thresholdText}）`;
  // 日本語の呼び名は長くなるので、ファイル名の上限は150バイトより長い210バイト
  const filename = buildExportFilename(["達成記録", unitText, scopeText, thresholdFilenameText(thresholdText), ...(classTitle ? [classTitle] : []), ...exportConditionLabels], "png", THRESHOLD_FILENAME_MAX_BYTES);
  // 通算の達成率の掲載基準の文（選んだ試合種別に合わせる。例: 「ポストシーズンの通算の出場試合数が20試合以上の選手だけです」）
  const careerRateBasis = `${gameTypeLabels(gameType, null)[0]}の通算の出場試合数が${THRESHOLD_CAREER_MIN_GAMES[gameType]}試合以上の選手だけです`;
  const failure = index.error ?? rookies.error ?? active.error ?? current.error ?? rosters.error ?? condPlayers.error;
  const hasLte = activeStatConditions(threshold, THRESHOLD_ITEMS).some((c) => c.condition.op === "lte");

  const axesInput = { conditions, onChange: setConditions, teams: options.teams, divisions: options.divisions, teamDivisions: options.teamDivisions, includeSpecial, includeSpecialDefault: false, league };
  const axes: FilterAxis[] = [
    classificationAxis(group, setGroup, {
      season: allTime ? null : season,
    }),
    rookieAxis(group, setGroup, { disabledReason: !allTime && !rookieSupportedSeason(season) ? ROOKIE_UNSUPPORTED_REASON : undefined }),
    ...(allTime ? [activeAxis(activeParamValue, setActive)] : []),
    unit === "streak"
      ? simpleSelectAxis({
          id: "gameType",
          label: "試合種別",
          options: (["regular", "playoff"] as const).map((k) => ({ value: k, label: seasonGameTypeLabels(null)[k] })),
          value: gameType,
          defaultValue: "regular",
          onChange: (v) => setGameType(v as "regular" | "playoff"),
        })
      : gameTypeAxis(gameType, setGameType, seasonForTitle),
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
  const clearAll = () => {
    setGroup("all");
    setActive("all");
    setGameType("regular");
    setPositions(EMPTY_POSITIONS);
    setConditions(DEFAULT_GAME_RECORD_CONDITIONS);
    range.clear();
  };

  const rows = result?.rows;
  const unknownNote =
    result && result.unknownPlayers > 0 ? `${result.missingItems.join("・")}が登録されていない選手（${result.unknownPlayers}人）は、対象から外しています。` : "";
  // 選手の条件の値をいつの時点で見ているか（使っている項目の分だけ書く）
  const usedKeys = activeStatConditions(playerConditions, playerItems).map((c) => c.item.key);
  const basisNote = [
    allTime && usedKeys.some((k) => k !== "age") && "選手の条件は、いまの（引退・退団した選手は最後の）登録の値で絞っています。",
    usedKeys.includes("age") && (allTime ? "年齢の条件は、今日の年齢で絞っています。" : `${AGE_BASE_NOTE}です。`),
  ]
    .filter(Boolean)
    .join("");
  const season0 = currentSeason();
  return (
    <>
      <FilterBar axes={axes} stateKey="rankings:player:threshold" onClearAll={clearAll} />
      <div className="threshold-editor">
        <StatConditionsEditor
          state={threshold}
          onChange={setThreshold}
          items={THRESHOLD_ITEMS}
          defaultKey="pts"
          title="しきい値"
          minConditions={1}
          quickValues={THRESHOLD_QUICK_VALUES}
          hint={hasLte ? "「以下」の条件は、出場時間が短い試合も満たします。出場時間（MIN）の条件を足すと、出場時間の長い試合に絞れます。" : undefined}
        />
        <StatConditionsEditor
          state={playerConditions}
          onChange={setPlayerConditions}
          items={playerItems}
          defaultKey="height"
          title="選手の条件"
          rowLabel="選手の条件"
          hideMatch
          hint={
            playerConditions.conditions.length > 0
              ? "選んだ条件をすべて満たす選手だけを並べます。しきい値が「どれかを満たす」でも、選手の条件は必ず満たします。"
              : undefined
          }
        />
      </div>
      {unit === "streak" && (
        <FilterBar
          simple
          wide
          stateKey="rankings:player:threshold:ongoing"
          axes={[
            {
              ...simpleSelectAxis({
                id: "thresholdOngoing",
                label: "範囲",
                options: [
                  { value: "all", label: "各選手の最長" },
                  { value: "ongoing", label: "今続いている連続（継続中）" },
                ],
                value: ongoingParam,
                defaultValue: "all",
                onChange: (v) => setOngoing(v as typeof ongoingParam),
              }),
              chip: false,
            },
          ]}
        />
      )}
      {unit === "age" && (
        <FilterBar
          simple
          wide
          stateKey="rankings:player:threshold:age"
          axes={[
            {
              ...simpleSelectAxis({
                id: "thresholdAge",
                label: "向き",
                options: [
                  { value: "young", label: "最年少（初めて達成した試合）" },
                  { value: "old", label: "最年長（最後に達成した試合）" },
                ],
                value: which,
                defaultValue: "young",
                onChange: (v) => setWhich(v as typeof which),
              }),
              chip: false,
            },
          ]}
        />
      )}
      {unit === "count" && (
        <FilterBar
          simple
          wide
          stateKey="rankings:player:threshold:sort"
          axes={[
            {
              ...simpleSelectAxis({
                id: "thresholdSort",
                label: "並べる項目",
                options: [
                  { value: "count", label: "達成試合数" },
                  { value: "rate", label: "達成率" },
                ],
                value: sort,
                defaultValue: "count",
                onChange: (v) => setSort(v as typeof sort),
              }),
              chip: false,
            },
          ]}
        />
      )}
      {!ready ? (
        <p className="empty-message">しきい値の値を入力してください</p>
      ) : failure ? (
        <div className="error-message">
          <p>達成記録を読み込めませんでした（{failure}）。</p>
          <button
            type="button"
            className="load-more-button"
            onClick={() => {
              index.retry();
              active.retry();
              current.retry();
              rosters.retry();
              condPlayers.retry();
            }}
          >
            再読み込み
          </button>
        </div>
      ) : classBlocked ? (
        <p className="empty-message">{SPLIT_CLASSIFICATION_UNAVAILABLE_REASON}</p>
      ) : index.loading || rookies.loading || active.loading || current.loading || rosters.loading || condPlayers.loading || !result ? (
        <p className="loading">読み込み中...</p>
      ) : !rows || rows.length === 0 ? (
        <>
          <p className="empty-message">
            {judge && baseResult && baseResult.rows.length > 0
              ? "この条件に合う選手がいません"
              : unit === "count" && sort === "rate" && allTime
                ? `この条件の記録がありません（達成率の順は、${careerRateBasis}）`
                : "この条件の試合がありません"}
          </p>
          {unknownNote && <p className="rule-change-footnote">※ {unknownNote}</p>}
        </>
      ) : (
        <>
          <ExportImageButton
            targetRef={exportRef}
            filename={filename}
            baseDate={baseDateOf(allTime, season, gameType)}
            ranking={{ media: "写真", unit: "名", top: 20 }}
          />
          <ExportTarget ref={exportRef} className={`export-target-compact export-target-rankings-player export-target-teamcol${result.kind === "age" ? " export-target-age" : ""}`} baseDate={baseDateOf(allTime, season, gameType)}>
            <ConditionTitle title={title} exportScopeExtra={range.scopeExtra} conditions={conditionLabels} exportTitle={exportTitle} exportConditions={exportConditionLabels} />
            {result.kind === "age" ? (
              <>
                <ThresholdAgeList rows={result.rows} which={which} teamColors={teamColors} sortProps={sortProps} />
                <p className="rule-change-footnote export-only">
                  ※ その試合当日の年齢（〇歳〇日）。1選手につき、{which === "young" ? "初めて達成した試合（最年少）" : "最後に達成した試合（最年長）"}の年齢です。
                </p>
                <p className="rule-change-footnote export-hide">
                  ※ 達成時の年齢は、その試合の当日の年齢（〇歳〇日）です。1選手につき、{which === "young" ? "初めて達成した試合（最年少）" : "最後に達成した試合（最年長）"}の年齢を出しています。同じ年齢は同じ順位です。
                  {result.unknownBirth > 0 ? `生年月日が不明の選手（${result.unknownBirth}人）は含めていません。` : ""}
                </p>
              </>
            ) : result.kind === "streak" ? (
              <>
                <ThresholdStreakList rows={result.rows} ongoingOnly={ongoingOnly} teamColors={teamColors} sortProps={sortProps} />
                <p className="rule-change-footnote export-only">
                  ※ 条件に当てはまる試合だけを順に見て、途切れずに続いた試合数です。シーズンをまたいでも続き、レギュラーとポストシーズンは別に数えます。
                  {ongoingOnly ? "今続いている連続（継続中）だけを並べています。" : "1選手につき最長の連続を1つ出しています。"}
                </p>
                <p className="rule-change-footnote export-hide">
                  ※ 条件に当てはまる試合だけを順に見て、途切れずに続いた試合数です。出場しなかった試合では途切れません。シーズンをまたいでも、移籍しても続きます（{league === "one" ? "B2・B.ONE" : "B.PREMIER"}の名簿に載っていないシーズンをはさむと途切れます）。レギュラーシーズンとポストシーズンは別に数えます。
                </p>
                <p className="rule-change-footnote export-hide">
                  ※ {ongoingOnly ? "今続いている連続（継続中）だけを、長い順に並べています。" : "1選手につき、最長の連続を1つ出しています（同じ長さが複数あるときは新しい方）。"}
                  継続中は、今季（{season0}シーズン）の{league === "one" ? "B.ONE" : "B.PREMIER"}の名簿の選手で、最後に出場した試合まで記録が続いているものです。
                </p>
              </>
            ) : (
              <>
                <ThresholdCountList rows={result.rows} sort={sort} allTime={allTime} teamColors={teamColors} sortProps={sortProps} />
                <p className="rule-change-footnote export-only">
                  ※ 達成試合数＝しきい値を満たした試合の数、出場試合数＝条件に当てはまる試合のうち出場した試合の数、達成率＝達成試合数÷出場試合数です。
                  {sort === "rate" ? `達成率の順は、${allTime ? careerRateBasis : `${range.active ? "選んだ対象期間の" : ""}所属チームの試合数の85%以上に出場した選手だけです`}。` : ""}
                </p>
                <p className="rule-change-footnote export-hide">
                  ※ 達成試合数は、しきい値を満たした試合の数です。出場試合数は、試合の条件などに当てはまる試合のうち出場した試合の数、達成率は達成試合数÷出場試合数です。
                  {sort === "rate"
                    ? allTime
                      ? `達成率の順は、${careerRateBasis}。達成試合数の順には、この基準はありません。`
                      : "達成率の順は、ランキングの掲載基準（所属チームの試合数の85%以上に出場）を満たす選手だけです。"
                    : ""}
                </p>
              </>
            )}
            {unknownNote && <p className="rule-change-footnote">※ {unknownNote}</p>}
            {basisNote && <p className="rule-change-footnote">※ {basisNote}</p>}
            {result.excludedSpecial > 0 && (
              <>
                <p className="rule-change-footnote export-only">※ 前後半5分ずつで行った特別な試合（{league === "one" ? "2016-17・2017-18のプレーオフ。2試合" : "2016-17・2017-18のCS。4試合"}）は数えていません。</p>
                <p className="rule-change-footnote export-hide">
                  ※ 前後半5分ずつで行った特別な試合（{league === "one" ? "2016-17・2017-18のプレーオフ。2試合" : "2016-17・2017-18のチャンピオンシップ。4試合"}）は、数えていません。詳細フィルタの「前後半5分の特別試合」で含められます。
                </p>
              </>
            )}
            {activeOn && <p className="rule-change-footnote">※ {activeNote()}</p>}
            <ClassificationNotes filter={group} scope={allTime ? "allTime" : "season"} />
            {rookieKindOf(group) === "rookie" && <p className="rule-change-footnote">※ {rookieNote(league)}{allTime ? "2016-17は、ルーキーを判定できないため、含めていません。" : ""}</p>}
          </ExportTarget>
        </>
      )}
    </>
  );
}
