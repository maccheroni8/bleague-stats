import { useLeague } from "../lib/league";
import { useEffect, useMemo, useRef, useState } from "react";
import type { TeamColors } from "../../shared/types";
import { isRookieFilter, rookieKindOf, splitSeasonsOnly, withRookie, SPLIT_CLASSIFICATION_FIRST_SEASON, SPLIT_CLASSIFICATION_UNAVAILABLE_REASON, splitClassificationBlocked } from "../lib/classificationFilter";
import { ClassificationNotes } from "./ClassificationNotes";
import { ACTIVE_LABEL, ACTIVE_PARAM, activeAxis, activeNote, useActivePlayerIds } from "../lib/activePlayers";
import { useCurrentPlayerNames } from "../lib/currentPlayerNames";
import { buildExportFilename, classTitleLabel, classificationConditionLabels, classificationLabels, composeLabels, gameTypeLabels, multiSelectLabels } from "../lib/conditionLabels";
import { selectedPositionLabels } from "../lib/classificationFilter";
import { classificationAxis, rookieAxis, gameTypeAxis, multiSelectAxis, simpleSelectAxis, type FilterAxis } from "../lib/filterAxes";
import { currentSeason } from "../lib/season";
import { seasonGameTypeLabels } from "../../shared/gameType";
import { DEFAULT_GAME_RECORD_CONDITIONS, cleanGameConditionsForSeason, gameRecordConditionLabels, gameRecordConditionsParam } from "../lib/gameRecordConditions";
import { gameRecordAdvancedAxes, gameRecordPrimaryAxes } from "../lib/gameRecordAxes";
import { rookieNote, ROOKIE_UNSUPPORTED_REASON, rookieSupportedSeason } from "../lib/rookieFilter";
import { activeStatConditions, mergedStatConditionLabels, statConditionJoiner } from "../lib/statConditions";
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
/** B.ONE の連続記録に渡す名簿の一覧。そのシーズンの中だけを数えるので、名簿外のシーズンをはさむ判定は起きない（索引の選手がそのシーズンの名簿） */
const ONE_SEASON_ONLY_ROSTERS: { rosters: Readonly<Record<string, Readonly<Record<string, unknown>>>>; loading: false; error: null; retry: () => void } = { rosters: {}, loading: false, error: null, retry: () => undefined };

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
  // B.ONE は全シーズンの表が無いので、どの表もそのシーズンの試合だけで出す（連続記録・達成年齢も、そのシーズンの中だけ）
  const allTime = league === "one" ? false : unit !== "count" || scope === "allTime";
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
  // 連続記録が名簿外のシーズンをはさんで途切れる判定は、B.PREMIER の登録季の一覧を使う。B.ONE はそのシーズンの中だけを数えるので、一覧は要らない
  const premierRosters = useSeasonRosters(ready && unit === "streak" && league === "premier");
  const rosters = league === "one" ? ONE_SEASON_ONLY_ROSTERS : premierRosters;
  // 全シーズンの表は、選手名を今の登録名にそろえる
  const current = useCurrentPlayerNames(allTime);

  const result = useMemo(() => {
    if (!ready || !index.views || (isRookieFilter(group) && !rookies.file) || ((activeOn || unit === "streak") && !active.ids) || (allTime && !current.names)) return null;
    const input = {
      views: index.views,
      gameType,
      conditions,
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
  }, [ready, unit, index.views, gameType, conditions, group, positions, rookies.file, activeOn, active.ids, rosters.rosters, ongoingOnly, which, allTime, current.names, threshold, includeSpecial, sort]);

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
  // 同じ項目に下限と上限を入れたときは、ランキングのほかのタブと同じく1つにまとめる（「3PM 3以上」「3PM 5以下」「3PM 3〜5」）。
  // 「どれか」のときは、まとめずに1つずつ書く（mergedStatConditionParts）
  const thresholdText = mergedStatConditionLabels(threshold, THRESHOLD_ITEMS, { mergeByKey: true }).join(statConditionJoiner(threshold.match));
  const positionLabels = positions.length > 0 ? multiSelectLabels("ポジション", selectedPositionLabels(POSITION_OPTIONS, positions), "全ポジション") : [];
  // 条件の行: 画面は「登録区分: 日本人」を書き、保存画像はタイトルの頭に区分名を付けるので書かない（DESIGN.md 472章）
  const conditionLabelsFor = (classLabels: string[]) =>
    composeLabels(
    activeOn && ACTIVE_LABEL,
    group !== "all" && classLabels,
    positionLabels,
    gameTypeLabels(gameType, seasonForTitle),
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
  const exportTitle = `${scopeText} ${classTitle ? `${classTitle} ` : ""}${unitText}（${thresholdText}）`;
  const title = `${scopeText} ${unitText}（${thresholdText}）`;
  const filename = buildExportFilename(["達成記録", unitText, scopeText, thresholdText, ...(classTitle ? [classTitle] : []), ...exportConditionLabels]);
  // 通算の達成率の掲載基準の文（選んだ試合種別に合わせる。例: 「ポストシーズンの通算の出場試合数が20試合以上の選手だけです」）
  const careerRateBasis = `${gameTypeLabels(gameType, null)[0]}の通算の出場試合数が${THRESHOLD_CAREER_MIN_GAMES[gameType]}試合以上の選手だけです`;
  const failure = index.error ?? rookies.error ?? active.error ?? current.error ?? rosters.error;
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
  ];
  const clearAll = () => {
    setGroup("all");
    setActive("all");
    setGameType("regular");
    setPositions(EMPTY_POSITIONS);
    setConditions(DEFAULT_GAME_RECORD_CONDITIONS);
  };

  const rows = result?.rows;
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
                label: "並び",
                options: [
                  { value: "count", label: "達成試合数の多い順" },
                  { value: "rate", label: "達成率の高い順" },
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
            }}
          >
            再読み込み
          </button>
        </div>
      ) : classBlocked ? (
        <p className="empty-message">{SPLIT_CLASSIFICATION_UNAVAILABLE_REASON}</p>
      ) : index.loading || rookies.loading || active.loading || current.loading || rosters.loading || !result ? (
        <p className="loading">読み込み中...</p>
      ) : !rows || rows.length === 0 ? (
        <p className="empty-message">
          {unit === "count" && sort === "rate" && allTime
            ? `この条件の記録がありません（達成率の順は、${careerRateBasis}）`
            : "この条件の試合がありません"}
        </p>
      ) : (
        <>
          <ExportImageButton
            targetRef={exportRef}
            filename={filename}
            baseDate={baseDateOf(allTime, season, gameType)}
            ranking={{ media: "写真", unit: "名", top: 20 }}
          />
          <ExportTarget ref={exportRef} className="export-target-compact export-target-rankings-player export-target-teamcol" baseDate={baseDateOf(allTime, season, gameType)}>
            <ConditionTitle title={title} conditions={conditionLabels} exportTitle={exportTitle} exportConditions={exportConditionLabels} />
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
                  ※ 条件に当てはまる試合だけを順に見て、途切れずに続いた試合数です。出場しなかった試合では途切れません。シーズンをまたいでも、移籍しても続きます（B.PREMIERの名簿に載っていないシーズンをはさむと途切れます）。レギュラーシーズンとポストシーズンは別に数えます。
                </p>
                <p className="rule-change-footnote export-hide">
                  ※ {ongoingOnly ? "今続いている連続（継続中）だけを、長い順に並べています。" : "1選手につき、最長の連続を1つ出しています（同じ長さが複数あるときは新しい方）。"}
                  継続中は、今季（{season0}シーズン）のB.PREMIERの名簿の選手で、最後に出場した試合まで記録が続いているものです。
                </p>
              </>
            ) : (
              <>
                <ThresholdCountList rows={result.rows} sort={sort} allTime={allTime} teamColors={teamColors} sortProps={sortProps} />
                <p className="rule-change-footnote export-only">
                  ※ 達成試合数＝しきい値を満たした試合の数、出場試合数＝条件に当てはまる試合のうち出場した試合の数、達成率＝達成試合数÷出場試合数です。
                  {sort === "rate" ? `達成率の順は、${allTime ? careerRateBasis : "所属チームの試合数の85%以上に出場した選手だけです"}。` : ""}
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
            {result.excludedSpecial > 0 && (
              <>
                <p className="rule-change-footnote export-only">※ 前後半5分ずつで行った特別な試合（2016-17・2017-18のCS。4試合）は数えていません。</p>
                <p className="rule-change-footnote export-hide">
                  ※ 前後半5分ずつで行った特別な試合（2016-17・2017-18のチャンピオンシップ。4試合）は、数えていません。詳細フィルタの「前後半5分の特別試合」で含められます。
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
