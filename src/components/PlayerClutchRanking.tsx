import { useLeague } from "../lib/league";
import { teamChipColor } from "../lib/teamChipColors";
import { teamColorOf } from "../lib/teamSeasonColors";
import { useEffect, useMemo, useRef } from "react";
import type { TeamColors } from "../../shared/types";
import { isRookieFilter, rookieKindOf, splitSeasonsOnly, withRookie, SPLIT_CLASSIFICATION_FIRST_SEASON, SPLIT_CLASSIFICATION_UNAVAILABLE_REASON, splitClassificationBlocked } from "../lib/classificationFilter";
import { ClassificationNotes } from "./ClassificationNotes";
import { ACTIVE_LABEL, ACTIVE_PARAM, activeAxis, activeNote, useActivePlayerIds } from "../lib/activePlayers";
import { useCurrentPlayerNames } from "../lib/currentPlayerNames";
import { buildExportFilename, classTitleLabel, classificationConditionLabels, classificationLabels, composeLabels, gameTypeLabels } from "../lib/conditionLabels";
import { teamShortName } from "../../shared/teamNames";
import { classificationAxis, rookieAxis, gameTypeAxis, simpleSelectAxis, statItemAxis, type FilterAxis } from "../lib/filterAxes";
import { DEFAULT_GAME_RECORD_CONDITIONS, cleanGameConditionsForSeason, gameRecordConditionLabels, gameRecordConditionsParam } from "../lib/gameRecordConditions";
import { gameRecordAdvancedAxes, gameRecordPrimaryAxes } from "../lib/gameRecordAxes";
import { useGameRecordRange } from "../lib/useGameRecordRange";
import { GAME_RECORD_TIE_EXPAND_MAX } from "../lib/gameRecordQuery";
import {
  CLUTCH_MEASURES,
  CLUTCH_MEASURE_LABELS,
  CLUTCH_WINDOWS,
  CLUTCH_WINDOW_LABELS,
  queryClutch,
  type ClutchRow,
} from "../lib/clutchQuery";
import { useGameIndexViews, useGameRecordOptions, useRookieFile } from "../lib/useGameRecordData";
import { rookieNote, ROOKIE_UNSUPPORTED_REASON, rookieSupportedSeason } from "../lib/rookieFilter";
import { useNarrow } from "../lib/teamLabel";
import { useUrlState } from "../lib/urlState";
import { CLUTCH_MEASURE_PARAM, CLUTCH_WINDOW_PARAM, GAME_TYPE_PARAM, PLAYER_GROUP_PARAM, RECORDS_SCOPE_PARAM, type RecordsScope } from "../lib/urlFilterParams";
import { ConditionTitle } from "./ConditionTitle";
import { ExportImageButton } from "./ExportImageButton";
import { ExportTarget } from "./ExportTarget";
import { baseDateOf } from "../lib/dataBaseDate";
import { FilterBar } from "./FilterBar";
import { PlayerNamePool } from "./PlayerNamePool";
import { PlayerPhoto } from "./PlayerPhoto";
import { RankedList } from "./RankedList";
import { ResponsivePlayerName } from "./ResponsivePlayerName";
import { ResponsiveTeamName } from "./ResponsiveTeamName";
import { LastTeamName } from "./LastTeamName";
import { useLastTeamCheck } from "../lib/lastTeam";

/**
 * ランキング > 個人 > 勝負所（DESIGN.md 221章）。勝ち越し弾・同点弾・決勝弾を、選手ごとの回数で並べる。単位は通算（全シーズン）とシーズン（選んでいるシーズン）。
 * 第4Qと各延長の、残り5分・2分・1分以内の得点（窓は2分が初期値。FTを含み、FGとFTの内訳を添える。点差の上限は付けない）。
 * 決勝弾は、勝ったチームの最後の勝ち越し（その後、一度もリードを失わない）で、窓の中にあるもの。
 * 試合の条件（勝敗・会場・対戦相手・延長・最終点差・試合中の点差・地区）で絞ると、その条件に当てはまる試合の分だけを足し上げる。1試合行の索引（219章）を読んで集計する
 */
const RANK_TOP_N = 20;

function ClutchLine({ r, allTime, last, withoutTeam = false }: { r: ClutchRow; allTime: boolean; last: boolean; withoutTeam?: boolean }) {
  const span = r.firstSeason === r.lastSeason ? r.lastSeason : `${r.firstSeason}〜${r.lastSeason}`;
  return (
    <>
      <span className="record-date-nowrap">
        FG {r.fg}・FT {r.ft}
      </span>
      {withoutTeam ? (
        last && <span className="record-date-nowrap">　最終所属</span>
      ) : (
        <>
          {"　"}
          <LastTeamName teamId={r.teamId} name={r.teamName} last={last} />
        </>
      )}
      {allTime && <span className="record-date-nowrap">　{span}</span>}
    </>
  );
}

export function PlayerClutchRanking({ season, teamColors }: { season: string; teamColors: Record<string, TeamColors> | undefined }) {
  const exportRef = useRef<HTMLDivElement>(null);
  const narrow = useNarrow();
  const league = useLeague();
  const [urlScope] = useUrlState(RECORDS_SCOPE_PARAM, "allTime");
  // B.ONE の通算・歴代は旧B2＋B.ONE の季（DESIGN.md 506-14章）
  const scope: RecordsScope = urlScope;
  const [gameType, setGameType] = useUrlState(GAME_TYPE_PARAM, "regular");
  const [group, setGroup] = useUrlState(PLAYER_GROUP_PARAM, "all");
  const [measure, setMeasure] = useUrlState(CLUTCH_MEASURE_PARAM, "goAhead");
  const [window, setWindow] = useUrlState(CLUTCH_WINDOW_PARAM, "2");
  const [conditions, setConditions] = useUrlState(gameRecordConditionsParam, DEFAULT_GAME_RECORD_CONDITIONS);
  const [activeParam, setActive] = useUrlState(ACTIVE_PARAM, "all");
  const allTime = scope === "allTime";
  // 対象期間（前半戦・後半戦・期間指定・バイウィークの区間）。シーズン単位の表だけ。集計には試合の条件と一緒に渡す
  const range = useGameRecordRange({ season, league, enabled: !allTime, gameType, conditions });
  const isLast = useLastTeamCheck(allTime);
  // 現役の絞り込みは通算だけ（過去の選手が混ざる範囲）
  const activeOn = allTime && activeParam === "active";
  const seasonForTitle = allTime ? null : season;

  const options = useGameRecordOptions(scope, season, league);
  // 分けた区分を選べないシーズン（388章から無い）で選んでいるときは、表の代わりに理由を出す。通算で分けた区分は記録のあるシーズン（全シーズン）の索引を読む
  const classBlocked = splitClassificationBlocked(group, allTime ? null : season);
  const index = useGameIndexViews("player", scope, season, !classBlocked, { fromSeason: splitSeasonsOnly(group) ? SPLIT_CLASSIFICATION_FIRST_SEASON : null, league });
  const rookies = useRookieFile(isRookieFilter(group), league, rookieKindOf(group) ?? "rookie");
  const active = useActivePlayerIds(activeOn);
  // 通算は、選手名を今の登録名にそろえる
  const current = useCurrentPlayerNames(allTime);
  const result = useMemo(
    () =>
      index.views && range.ready && (!isRookieFilter(group) || rookies.file) && (!activeOn || active.ids) && (!allTime || current.names)
        ? queryClutch({ views: index.views, gameType, conditions: range.conditions, group, rookies: rookies.file, activeIds: activeOn ? active.ids : null, currentNames: allTime ? current.names : null, measure, window })
        : null,
    [index.views, gameType, range.conditions, range.ready, group, rookies.file, activeOn, active.ids, allTime, current.names, measure, window],
  );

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
  // 条件の行: 画面は「登録区分: 日本人」を書き、保存画像はタイトルの頭に区分名を付けるので書かない（DESIGN.md 472章）
  const conditionLabelsFor = (classLabels: string[]) =>
    composeLabels(
    activeOn && ACTIVE_LABEL,
    group !== "all" && classLabels,
    gameTypeLabels(gameType, seasonForTitle),
    range.labels,
    gameRecordConditionLabels(conditions, teamName, true),
    );
  const conditionLabels = conditionLabelsFor(group !== "all" ? classificationLabels(group) : []);
  const exportConditionLabels = conditionLabelsFor(group !== "all" ? classificationConditionLabels(group) : []);
  const measureLabel = CLUTCH_MEASURE_LABELS[measure];
  const windowLabel = CLUTCH_WINDOW_LABELS[window];
  const classTitle = classTitleLabel(group);
  const exportTitle = `${allTime ? "通算" : `${season}シーズン`} ${classTitle ? `${classTitle} ` : ""}${measureLabel}（第4Q・延長の${windowLabel}）`;
  const title = `${allTime ? "通算" : `${season}シーズン`} ${measureLabel}（第4Q・延長の${windowLabel}）`;
  const filename = buildExportFilename(["勝負所", allTime ? "通算" : season, measureLabel, windowLabel, ...(classTitle ? [classTitle] : []), ...exportConditionLabels]);
  const entries = result?.rows;
  const failure = index.error ?? rookies.error ?? active.error ?? current.error;

  const axesInput = { conditions, onChange: setConditions, teams: options.teams, divisions: options.divisions, teamDivisions: options.teamDivisions, includeSpecial: true, includeSpecialDefault: true, league };
  const axes: FilterAxis[] = [
    classificationAxis(group, setGroup, {
      season: allTime ? null : season,
    }),
    rookieAxis(group, setGroup, { disabledReason: !allTime && !rookieSupportedSeason(season) ? ROOKIE_UNSUPPORTED_REASON : undefined }),
    ...(allTime ? [activeAxis(activeParam, setActive)] : []),
    gameTypeAxis(gameType, setGameType, seasonForTitle),
    simpleSelectAxis({
      id: "clutchWindow",
      label: "残り時間",
      options: CLUTCH_WINDOWS.map((w) => ({ value: w, label: CLUTCH_WINDOW_LABELS[w] })),
      value: window,
      defaultValue: "2",
      onChange: (v) => setWindow(v as typeof window),
    }),
    ...range.primaryAxes,
    ...gameRecordPrimaryAxes(axesInput),
    // 前後半5分の特別な試合には第4Q・延長が無いので、その扱いの軸は出さない
    ...gameRecordAdvancedAxes(axesInput).filter((a) => a.id !== "g.special"),
    ...range.dateAxes,
  ];
  const clearAll = () => {
    setGroup("all");
    setActive("all");
    setGameType("regular");
    setWindow("2");
    setConditions(DEFAULT_GAME_RECORD_CONDITIONS);
    range.clear();
  };

  return (
    <>
      <FilterBar axes={axes} stateKey="rankings:player:clutch" onClearAll={clearAll} />
      <FilterBar
        simple
        wide
        stateKey="rankings:player:clutch:measure"
        axes={[statItemAxis(CLUTCH_MEASURES.map((m) => ({ key: m, label: CLUTCH_MEASURE_LABELS[m] })), measure, (k) => setMeasure(k as typeof measure))]}
      />
      {failure ? (
        <div className="error-message">
          <p>勝負所の記録を読み込めませんでした（{failure}）。</p>
          <button type="button" className="load-more-button" onClick={() => {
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
      ) : index.loading || rookies.loading || active.loading || current.loading || !result ? (
        <p className="loading">読み込み中...</p>
      ) : !entries || entries.length === 0 ? (
        <p className="empty-message">この条件の記録がありません</p>
      ) : (
        <>
          <ExportImageButton
            targetRef={exportRef}
            filename={filename}
            baseDate={baseDateOf(allTime, season, gameType)}
            ranking={{ media: "写真", unit: "名", top: RANK_TOP_N }}
          />
          <ExportTarget ref={exportRef} className="export-target-compact export-target-rankings-player export-target-teamcol" baseDate={baseDateOf(allTime, season, gameType)}>
            <ConditionTitle title={title} exportScopeExtra={range.scopeExtra} conditions={conditionLabels} exportTitle={exportTitle} exportConditions={exportConditionLabels} />
            <PlayerNamePool names={entries.map((e) => e.playerName)}>
              <RankedList
                rows={entries}
                def={{ key: `clutch:${measure}:${window}`, label: measureLabel, value: (e) => e.value, format: (e) => String(e.value), higherIsBetter: true }}
                tieKey={(e) => String(e.value)}
                rowKey={(e) => e.playerId}
                name={(e) => <ResponsivePlayerName name={e.playerName} exportLineFirst />}
                subLabel={(e) => <ClutchLine r={e} allTime={allTime} last={isLast(e.lastSeason, [e.playerId])} />}
                linkTo={(e) => `/players/${e.playerId}?season=${e.lastSeason}`}
                teamColor={(e) => teamColorOf(teamColors, e.teamId, allTime ? undefined : e.lastSeason)?.primary}
                chipColor={(e) => teamChipColor(e.teamId, teamColors, allTime ? undefined : e.lastSeason)}
                colorSeason={(e) => allTime ? undefined : e.lastSeason}
                avatar={(e) => <PlayerPhoto playerId={e.playerId} size={56} className="player-cell-photo" placeholder season={allTime ? null : e.lastSeason} teamId={e.teamId} />}
                exportKeepSub
                teamCol={{
                  abbr: (e) => teamShortName(e.teamId, e.teamName),
                  // 名前の下は「FG・FT」（と最終所属・通算のシーズン）。チームはチームの列に出す
                  subWide: (e) => <ClutchLine r={e} allTime={allTime} last={isLast(e.lastSeason, [e.playerId])} withoutTeam />,
                }}
                nameLineFirst
                limit={RANK_TOP_N}
                tieExpandMax={GAME_RECORD_TIE_EXPAND_MAX}
                sortable={false}
                compact
              />
              {/* 保存画像では要点だけ（画面の注記はそのまま。時間の窓は見出しに入っている） */}
              <p className="rule-change-footnote export-only">
                {measure === "winner"
                  ? "※ 決勝弾＝勝ったチームの最後の勝ち越し弾（以後リードを失わない）。点差の上限はありません。"
                  : measure === "goAhead"
                    ? "※ 勝ち越し弾＝得点でリードを奪ったもの（直前は同点か負け）。点差の上限はありません。"
                    : "※ 同点弾＝得点で同点にしたもの（直前は負け）。点差の上限はありません。"}
              </p>
              <p className="rule-change-footnote export-hide">
                ※ 第4Qと各延長で、残り時間が{windowLabel.replace("残り", "")}以内の得点です（残り{windowLabel.replace("残り", "").replace("分", "")}:00ちょうども含みます）。フリースローで勝ち越した（追いついた）場合も1回と数えます。点差の上限はありません。
                {measure === "winner" ? "決勝弾は、勝ったチームの最後の勝ち越し（その後、一度もリードを失わない）が、この時間の中にあるものです。" : ""}
                {measure === "goAhead" ? "勝ち越しは、得点の前に同点か負けていて、得点でリードしたものです。" : ""}
                {measure === "tie" ? "同点は、得点の前に負けていて、得点で同点にしたものです。" : ""}
              </p>
              {activeOn && <p className="rule-change-footnote">※ {activeNote()}</p>}
              <ClassificationNotes filter={group} scope={allTime ? "allTime" : "season"} />
              {rookieKindOf(group) === "rookie" && <p className="rule-change-footnote">※ {rookieNote(league)}{allTime ? "2016-17は、ルーキーを判定できないため、含めていません。" : ""}</p>}
            </PlayerNamePool>
          </ExportTarget>
        </>
      )}
    </>
  );
}
