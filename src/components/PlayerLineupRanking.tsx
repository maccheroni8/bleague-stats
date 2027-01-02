import { useLeague } from "../lib/league";
import { FIRST_LEAGUE_SEASON } from "../../shared/rookieEligibility";
import { teamChipColor } from "../lib/teamChipColors";
import { teamColorOf } from "../lib/teamSeasonColors";
import { useEffect, useMemo, useRef, useState } from "react";
import type { TeamColors } from "../../shared/types";
import { isRookieFilter, rookieKindOf, withRookie, splitSeasonsOnly, SPLIT_CLASSIFICATION_FIRST_SEASON, SPLIT_CLASSIFICATION_UNAVAILABLE_REASON, splitClassificationBlocked } from "../lib/classificationFilter";
import { ClassificationNotes } from "./ClassificationNotes";
import { ACTIVE_LABEL, ACTIVE_PARAM, activeAxis, activeNote, useActivePlayerIds } from "../lib/activePlayers";
import { selectedPositionLabels } from "../lib/classificationFilter";
import { buildExportFilename, classTitleLabel, classificationConditionLabels, classificationLabels, composeLabels, gameTypeLabels, multiSelectLabels, periodLabels, periodTitleHead } from "../lib/conditionLabels";
import { useCurrentPlayerNames } from "../lib/currentPlayerNames";
import { classificationAxis, rookieAxis, gameTypeAxis, multiSelectAxis, simpleSelectAxis, type FilterAxis } from "../lib/filterAxes";
import { formatDecimal, formatInteger, formatSigned } from "../lib/format";
import { formatMinutesColon } from "../lib/minutesFormat";
import { DEFAULT_GAME_RECORD_CONDITIONS, cleanGameConditionsForSeason, gameRecordConditionLabels, gameRecordConditionsParam } from "../lib/gameRecordConditions";
import { gameRecordAdvancedAxes, gameRecordPrimaryAxes } from "../lib/gameRecordAxes";
import { useGameRecordRange } from "../lib/useGameRecordRange";
import { GAME_RECORD_TIE_EXPAND_MAX } from "../lib/gameRecordQuery";
import {
  LINEUP_METRIC_LABELS,
  LINEUP_MIN_POSSESSIONS,
  LINEUP_SHARE_DEFAULT,
  LINEUP_SHARE_RANGE,
  LINEUP_UNIT_LABELS,
  LINEUP_UNSUPPORTED_REASON,
  lineupSeasonSupported,
  lineupValue,
  netRatingError,
  onOffDiffError,
  applyLineupThreshold,
  buildLineupRows,
  sideRatings,
  type LineupBuildQuery,
  type LineupRow,
  type LineupSide,
  type LineupUnit,
} from "../lib/lineupRanking";
import { statJa } from "../lib/statNames";
import { LINEUP_METRIC_PARAM, LINEUP_PERIOD_PARAM, LINEUP_RANGE_PARAM, LINEUP_RANK_METRICS, LINEUP_UNIT_PARAM, lineupShareParam } from "../lib/lineupParams";
import { LINEUP_PROFILE_LABELS, LINEUP_PROFILE_NOTE, formatLineupAverage, lineupProfile } from "../lib/lineupProfile";
import { useLineupProfiles } from "../lib/useLineupProfiles";
import { SEASON_PERIOD_OPTIONS_NO_CLUTCH } from "../lib/seasonPeriod";
import { rookieNote } from "../lib/rookieFilter";
import { useNarrow } from "../lib/teamLabel";
import { lineupCareerSeasons, useLineupData } from "../lib/useLineupData";
import { useGameRecordOptions, useRookieFile } from "../lib/useGameRecordData";
import { useJsonData } from "../lib/useJsonData";
import { useUrlState } from "../lib/urlState";
import { GAME_TYPE_PARAM, PLAYER_GROUP_PARAM, POSITION_PARAM } from "../lib/urlFilterParams";
import { GLOSSARY_ANCHORS } from "../lib/glossaryAnchors";
import { PairPerson } from "./AssistPairRanking";
import { ConditionTitle } from "./ConditionTitle";
import { EligibilitySlider } from "./EligibilitySlider";
import { ExportImageButton } from "./ExportImageButton";
import { ExportTarget } from "./ExportTarget";
import { teamShortName } from "../../shared/teamNames";
import { baseDateOf } from "../lib/dataBaseDate";
import { FilterBar } from "./FilterBar";
import { GlossaryNote } from "./GlossaryNote";
import { PlayerNamePool } from "./PlayerNamePool";
import { PlayerPhoto } from "./PlayerPhoto";
import { POSITION_OPTIONS } from "./PlayerGameRecordRanking";
import { RankedList } from "./RankedList";
import { ResponsivePlayerName } from "./ResponsivePlayerName";
import { ResponsiveTeamName } from "./ResponsiveTeamName";

/**
 * ランキング > 個人 > On/Off・組み合わせ（DESIGN.md 224章）。
 * On/Off: 選手がコートにいた間と、いなかった間（その選手が出場した試合の分）のNetRtg（ORtg・DRtg）と、その差。
 * 2人・3人: 同じチームの2人（3人）が同時にコートにいた間のNetRtg（ORtg・DRtg）。
 * チーム詳細のラインナップ検索と同じ数え方（各チームの出場区間〈team-stints。204章〉から計算する）。全シーズン（372章で 2016-17〜2019-20 も）。
 * 1選手×1チームで1行（移籍した選手はチームごとに別の行）。ポゼッションが少ない行は、チームのポゼッション数に対する割合（絶対の下限あり）で除く
 */
const RANK_TOP_N = 20;

const EMPTY_POSITIONS: string[] = [];

const minutesText = (s: LineupSide) => formatMinutesColon(s.seconds / 60);
const signed = (v: number | null) => (v === null ? "-" : formatSigned(v));
const plain = (v: number | null) => (v === null ? "-" : formatDecimal(v));

/** 1つの状態（On または Off）の説明: 「On 668:12・1,180ポゼッション NetRtg +6.9（ORtg 115.9／DRtg 109.0）」 */
function SideLine({ label, s, narrow }: { label: string; s: LineupSide; narrow: boolean }) {
  const r = sideRatings(s);
  return (
    <>
      {narrow ? (
        // 通算は桁が多く（「On 5,850:01・10,022ポゼッション」）、これだけで名前の列の幅を超えるので、「・」の後ろでも折り返せるようにする
        <>
          <span className="record-date-nowrap">
            {label} {minutesText(s)}・
          </span>
          <span className="record-date-nowrap">{formatInteger(s.ownPoss)}ポゼッション</span>
        </>
      ) : (
        <span className="record-date-nowrap">
          {label} {minutesText(s)}・{formatInteger(s.ownPoss)}ポゼッション
        </span>
      )}
      {"　"}
      {narrow ? (
        // スマホ幅: 名前の列の幅（約165px）に収まらないので、「NetRtg +12.7」と「（ORtg …／DRtg …）」の間で折り返せるようにする
        // （1つの nowrap のままだと右端の値の列にかかる）
        <>
          <span className="record-date-nowrap">NetRtg {signed(r.net)}</span>
          <span className="record-date-nowrap">
            （ORtg {plain(r.off)}／DRtg {plain(r.def)}）
          </span>
        </>
      ) : (
        <span className="record-date-nowrap">
          NetRtg {signed(r.net)}（ORtg {plain(r.off)}／DRtg {plain(r.def)}）
        </span>
      )}
    </>
  );
}

function RowLine({ row, unit, allTime, narrow, withoutTeam = false }: { row: LineupRow; unit: LineupUnit; allTime: boolean; narrow: boolean; withoutTeam?: boolean }) {
  const span = row.firstSeason === row.lastSeason ? row.lastSeason : `${row.firstSeason}〜${row.lastSeason}`;
  return (
    <>
      {!withoutTeam && <ResponsiveTeamName teamId={row.teamId} name={row.teamName} always nowrap chip />}
      {narrow ? (
        // スマホ幅: 空白を nowrap の外に出し、「チーム名」「シーズン」「試合数」の間で折り返せるようにする（通算でチーム名が長いと値の列にかかる）
        <>
          {allTime && (
            <>
              {"　"}
              <span className="record-date-nowrap">{span}</span>
            </>
          )}
          {"　"}
          <span className="record-date-nowrap">{row.on.games}試合</span>
        </>
      ) : (
        <>
          {allTime && <span className="record-date-nowrap">{withoutTeam ? "" : "　"}{span}</span>}
          <span className="record-date-nowrap">{withoutTeam && !allTime ? "" : "　"}{row.on.games}試合</span>
        </>
      )}
      <br />
      <SideLine label={unit === "onoff" ? "On" : "同時出場"} s={row.on} narrow={narrow} />
      {row.off && (
        <>
          <br />
          <SideLine label="Off" s={row.off} narrow={narrow} />
        </>
      )}
    </>
  );
}

export function PlayerLineupRanking({ season, teamColors }: { season: string; teamColors: Record<string, TeamColors> | undefined }) {
  const exportRef = useRef<HTMLDivElement>(null);
  const narrow = useNarrow();
  const [unit] = useUrlState(LINEUP_UNIT_PARAM, "onoff");
  const [metricParam, setMetric] = useUrlState(LINEUP_METRIC_PARAM, "net");
  const [range] = useUrlState(LINEUP_RANGE_PARAM, "season");
  const [gameType, setGameType] = useUrlState(GAME_TYPE_PARAM, "regular");
  const [group, setGroup] = useUrlState(PLAYER_GROUP_PARAM, "all");
  const [positions, setPositions] = useUrlState(POSITION_PARAM, EMPTY_POSITIONS);
  const [conditions, setConditions] = useUrlState(gameRecordConditionsParam, DEFAULT_GAME_RECORD_CONDITIONS);
  const [activeParam, setActive] = useUrlState(ACTIVE_PARAM, "all");
  const [periodValue, setPeriodValue] = useUrlState(LINEUP_PERIOD_PARAM, "all");
  const shareCodec = useMemo(() => lineupShareParam(unit), [unit]);
  const [sharePct, setSharePct] = useUrlState(shareCodec, LINEUP_SHARE_DEFAULT[unit]);
  const league = useLeague();
  // B.ONE の通算は旧B2＋B.ONE の季（DESIGN.md 506-14章）
  const allTime = range === "career";
  // 対象期間（前半戦・後半戦・期間指定・バイウィークの区間）。シーズン単位の表だけ。集計には試合の条件と一緒に渡す
  const gameRange = useGameRecordRange({ season, league, enabled: !allTime, gameType, conditions });
  // 現役の絞り込みは通算だけ（過去の選手が混ざる範囲）
  const activeOn = allTime && activeParam === "active";
  const seasonForTitle = allTime ? null : season;
  const supported = allTime || lineupSeasonSupported(season);

  const { data: careerSeasons, error: careerError } = useJsonData<string[] | null>(() => (allTime ? lineupCareerSeasons(league) : Promise.resolve(null)), [allTime, league]);
  // 分けた区分を選べないシーズン（388章から無い）で選んでいるときは、表の代わりに理由を出す。通算で分けた区分は記録のあるシーズン（全シーズン）を読む
  const classBlocked = splitClassificationBlocked(group, allTime ? null : season);
  const splitGroup = splitSeasonsOnly(group);
  const seasons = useMemo(
    () => (allTime ? (careerSeasons ? careerSeasons.filter((s) => !splitGroup || s >= SPLIT_CLASSIFICATION_FIRST_SEASON) : null) : supported ? [season] : null),
    [allTime, careerSeasons, splitGroup, supported, season],
  );
  const lineup = useLineupData(seasons, supported && !classBlocked, league);
  // 2人・3人の組の平均年齢・平均身長（On/Off は1人なので出さない）。通算は、その組が最後に出たシーズンの値
  const withProfile = unit !== "onoff";
  const metric = !withProfile && (metricParam === "age" || metricParam === "height") ? "net" : metricParam;
  const profiles = useLineupProfiles(withProfile && seasons ? seasons : [], league);
  const options = useGameRecordOptions(allTime ? "allTime" : "season", season, league);
  const rookies = useRookieFile(isRookieFilter(group), league, rookieKindOf(group) ?? "rookie");
  const active = useActivePlayerIds(activeOn);
  // 通算は、選手名を今の登録名にそろえる
  const current = useCurrentPlayerNames(allTime);

  // 区間は1Q〜4Q・前半・後半・延長（すべての延長の合計。第1延長・第2延長は分けない。DESIGN.md 273章）
  // 出場区間（team-stints）はピリオドで絞るので、クラッチタイムは選べない（設計書375章）
  const periodOptions = SEASON_PERIOD_OPTIONS_NO_CLUTCH;
  const periodOption = periodOptions.find((o) => o.value === periodValue) ?? periodOptions[0]!;

  // 行を作る計算は重い（通算の3人組は数秒）。下限だけを変えるときは作り直さず、作った行に当てはめる。
  // 通算は、「集計中」を先に表示するため、描画のあとに計算する（シーズンは軽いので、その場で計算する）
  const ready = !!lineup.data && gameRange.ready && (!isRookieFilter(group) || !!rookies.file) && (!activeOn || !!active.ids) && (!allTime || !!current.names);
  const buildQuery = useMemo<LineupBuildQuery | null>(
    () =>
      ready && lineup.data
        ? {
            data: lineup.data,
            unit,
            gameType,
            conditions: gameRange.conditions,
            group,
            positions,
            rookies: rookies.file,
            activeIds: activeOn ? active.ids : null,
            periods: periodOption.periods,
            currentNames: allTime ? current.names : null,
          }
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ready, lineup.data, unit, gameType, gameRange.conditions, group, positions, rookies.file, activeOn, active.ids, periodOption, allTime, current.names],
  );
  const syncRows = useMemo(() => (buildQuery && !allTime ? buildLineupRows(buildQuery) : null), [buildQuery, allTime]);
  const [deferred, setDeferred] = useState<{ query: LineupBuildQuery; rows: LineupRow[] } | null>(null);
  useEffect(() => {
    if (!buildQuery || !allTime) return;
    const timer = setTimeout(() => setDeferred({ query: buildQuery, rows: buildLineupRows(buildQuery) }), 20);
    return () => clearTimeout(timer);
  }, [buildQuery, allTime]);
  const builtRows = allTime ? (deferred && deferred.query === buildQuery ? deferred.rows : null) : syncRows;
  const result = useMemo(() => (builtRows ? applyLineupThreshold(builtRows, unit, sharePct) : null), [builtRows, unit, sharePct]);

  // シーズンを変えたとき（とページを開いたとき）に、そのシーズンに無い対戦相手・地区を外す
  useEffect(() => {
    if (allTime || !options.ready) return;
    const next = cleanGameConditionsForSeason(conditions, options.teams.map((t) => t.value), options.divisions);
    if (next) setConditions(next);
  }, [allTime, season, conditions, options, setConditions]);

  const teamName = (id: string) => {
    const t = options.teams.find((o) => o.value === id);
    return t ? (narrow ? t.label : t.name) : id;
  };
  const profileOf = (r: LineupRow) => lineupProfile(r.players.map((p) => p.id), profiles.data?.get(r.lastSeason));
  const metricOf = (r: LineupRow) => (metric === "age" || metric === "height" ? profileOf(r)[metric].value : lineupValue(r, unit, metric));
  const rows = useMemo(() => (result ? result.rows.filter((r) => metricOf(r) !== null) : null), [result, unit, metric, profiles.data]);
  const positionLabels = positions.length > 0 ? multiSelectLabels("ポジション", selectedPositionLabels(POSITION_OPTIONS, positions), "全ポジション") : [];
  // 条件の行: 画面は「登録区分: 日本人」を書き、保存画像はタイトルの頭に区分名を付けるので書かない（DESIGN.md 472章）
  const conditionLabelsFor = (classLabels: string[]) =>
    composeLabels(
    activeOn && ACTIVE_LABEL,
    group !== "all" && classLabels,
    positionLabels,
    gameTypeLabels(gameType, seasonForTitle),
    periodOption.periods !== null && periodLabels(periodOption),
    gameRange.labels,
    gameRecordConditionLabels(conditions, teamName, false),
    );
  const conditionLabels = conditionLabelsFor(group !== "all" ? classificationLabels(group) : []);
  const exportConditionLabels = conditionLabelsFor(group !== "all" ? classificationConditionLabels(group) : []);
  const scopeText = allTime ? `通算（${seasons?.[0] ?? FIRST_LEAGUE_SEASON}以降）` : `${season}シーズン`;
  const metricLabel = metric === "age" || metric === "height" ? LINEUP_PROFILE_LABELS[metric] : LINEUP_METRIC_LABELS[metric];
  // タイトル・ファイル名には日本語名（表の見出しは略称のまま）
  const metricJa = statJa(metricLabel);
  const unitText = unit === "onoff" ? `On/Off ${metricJa}差（On−Off）` : `${LINEUP_UNIT_LABELS[unit]}の組み合わせ ${metricJa}`;
  const classTitle = classTitleLabel(group);
  const exportTitle = `${scopeText} ${classTitle ? `${classTitle} ` : ""}${unitText}`;
  const title = `${scopeText} ${unitText}`;
  const filename = buildExportFilename(["On/Off・組み合わせ", LINEUP_UNIT_LABELS[unit], metricJa, allTime ? "通算" : season, ...(classTitle ? [classTitle] : []), ...exportConditionLabels]);
  const failure = lineup.error ?? careerError ?? rookies.error ?? active.error ?? current.error ?? (withProfile ? profiles.error : null);

  const shareRange = LINEUP_SHARE_RANGE[unit];
  const shareDefault = LINEUP_SHARE_DEFAULT[unit];
  const shareSummary = `チームの${sharePct}%以上`;
  const axesInput = { conditions, onChange: setConditions, teams: options.teams, divisions: options.divisions, teamDivisions: options.teamDivisions, includeSpecial: true, includeSpecialDefault: true, league };
  const axes: FilterAxis[] = [
    classificationAxis(group, setGroup, { season: allTime ? null : season }),
    rookieAxis(group, setGroup, {}),
    ...(allTime ? [activeAxis(activeParam, setActive)] : []),
    gameTypeAxis(gameType, setGameType, seasonForTitle),
    simpleSelectAxis({
      id: "lineupPeriod",
      label: "ピリオド",
      options: periodOptions.map((o) => ({ value: o.value, label: o.value === "all" ? "試合全体" : o.label })),
      value: periodOption.value,
      defaultValue: "all",
      onChange: (v) => setPeriodValue(v as typeof periodValue),
    }),
    {
      kind: "popover",
      id: "lineupShare",
      label: "ポゼッションの下限",
      tier: "primary",
      value: String(sharePct),
      defaultValue: String(shareDefault),
      onChange: () => setSharePct(shareDefault),
      summary: shareSummary,
      chipValue: shareSummary,
      content: (
        <EligibilitySlider
          label={unit === "onoff" ? "On・Offそれぞれのポゼッション" : "同時に出ていたポゼッション"}
          value={sharePct}
          min={shareRange.min}
          max={shareRange.max}
          step={1}
          format={(v) => `チームの${v}%`}
          onChange={setSharePct}
        />
      ),
    },
    ...gameRange.primaryAxes,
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
    // 前後半5分の特別な試合は出場区間を持たない（数え上げない。372章）ので、その扱いの軸は出さない
    ...gameRecordAdvancedAxes(axesInput).filter((a) => a.id !== "g.special"),
    ...gameRange.dateAxes,
  ];
  const clearAll = () => {
    setGroup("all");
    setActive("all");
    setGameType("regular");
    setPositions(EMPTY_POSITIONS);
    setPeriodValue("all");
    setSharePct(shareDefault);
    setConditions(DEFAULT_GAME_RECORD_CONDITIONS);
    gameRange.clear();
  };

  const among = useMemo(() => (rows ?? []).flatMap((r) => r.players.map((p) => p.name)), [rows]);
  const valueOf = (r: LineupRow) => metricOf(r) ?? 0;
  const formatValue = (r: LineupRow) => {
    if (metric === "age" || metric === "height") {
      // 一部の選手だけで平均した組は「（2人分）」を添える
      return formatLineupAverage(metric, profileOf(r)[metric]);
    }
    const v = valueOf(r);
    return unit === "onoff" || metric === "net" ? formatSigned(v) : formatDecimal(v);
  };
  const { done, total } = lineup.progress;

  return (
    <>
      <FilterBar axes={axes} stateKey="rankings:player:lineup" onClearAll={clearAll} />
      <FilterBar
        simple
        wide
        stateKey="rankings:player:lineup:metric"
        axes={[
          {
            ...simpleSelectAxis({
              id: "lineupMetric",
              label: "指標",
              options: (withProfile ? LINEUP_RANK_METRICS : LINEUP_RANK_METRICS.filter((m) => m !== "age" && m !== "height")).map((m) => ({
                value: m,
                label: m === "age" || m === "height" ? LINEUP_PROFILE_LABELS[m] : statJa(LINEUP_METRIC_LABELS[m]),
              })),
              value: metric,
              defaultValue: "net",
              onChange: (v) => setMetric(v as typeof metric),
            }),
            chip: false,
          },
        ]}
      />
      {!supported ? (
        <p className="empty-message">{LINEUP_UNSUPPORTED_REASON}</p>
      ) : classBlocked ? (
        <p className="empty-message">{SPLIT_CLASSIFICATION_UNAVAILABLE_REASON}</p>
      ) : failure ? (
        <div className="error-message">
          <p>On/Offと組み合わせの記録を読み込めませんでした（{failure}）。</p>
          <button
            type="button"
            className="load-more-button"
            onClick={() => {
              lineup.retry();
              active.retry();
              current.retry();
            }}
          >
            再読み込み
          </button>
        </div>
      ) : lineup.loading || rookies.loading || active.loading || current.loading || (withProfile && profiles.loading) || !result || !rows ? (
        <div className="loading lineup-loading">
          <p>
            {lineup.loading ? "読み込み中..." : "集計中..."}
            {lineup.loading && total > 0 ? `（${formatInteger(done)}／${formatInteger(total)}ファイル）` : ""}
            {allTime && lineup.loading ? " 通算は全シーズンのチームの記録を読むため、初回は時間がかかります。" : ""}
          </p>
          <progress className="lineup-progress" value={total > 0 ? done : undefined} max={total > 0 ? total : undefined} aria-label="読み込みの進み具合" />
        </div>
      ) : rows.length === 0 ? (
        <p className="empty-message">
          この条件の記録がありません（ポゼッションの下限を下げると、増えることがあります）
          {periodOption.value === "ot" && `。延長はポゼッションが少なく、${LINEUP_MIN_POSSESSIONS}ポゼッション以上の基準を満たす選手・組がほとんど無いため、行が出ないことがあります`}
        </p>
      ) : (
        <>
          <ExportImageButton
            targetRef={exportRef}
            filename={filename}
            baseDate={baseDateOf(allTime, season, gameType)}
            ranking={{ media: "写真", unit: unit === "onoff" ? "名" : "組", top: RANK_TOP_N }}
          />
          <ExportTarget
            ref={exportRef}
            className={`export-target-compact export-target-rankings-player export-target-teamcol${unit === "onoff" ? "" : " export-target-pairs export-target-lineup-profile"}${unit === "trio" ? " export-target-trio" : ""}`}
            baseDate={baseDateOf(allTime, season, gameType)}
          >
            <ConditionTitle title={title} exportScopeExtra={gameRange.scopeExtra} periodHead={periodTitleHead(periodOption)} periodHeadAfter={classTitle ? `${classTitle} ` : undefined} conditions={conditionLabels} exportTitle={exportTitle} exportConditions={exportConditionLabels} />
            <PlayerNamePool names={among}>
              <RankedList
                rows={rows}
                def={{
                  key: `lineup:${unit}:${metric}`,
                  label: unit === "onoff" ? `${metricLabel}差` : metricLabel,
                  value: valueOf,
                  format: formatValue,
                  higherIsBetter: metric !== "def",
                }}
                related={
                  withProfile
                    ? {
                        labels: [LINEUP_PROFILE_LABELS.age, LINEUP_PROFILE_LABELS.height],
                        of: (r) => {
                          const p = profileOf(r);
                          return [formatLineupAverage("age", p.age), formatLineupAverage("height", p.height)];
                        },
                      }
                    : undefined
                }
                rowKey={(r) => r.key}
                name={(r) =>
                  unit === "onoff" ? (
                    <ResponsivePlayerName name={r.players[0]!.name} exportLineFirst />
                  ) : (
                    <span className={unit === "trio" ? "pair-people pair-people-trio" : "pair-people"}>
                      {r.players.map((p, i) => (
                        <span key={p.id} className="pair-people">
                          {i > 0 && (
                            <span className="pair-arrow" aria-hidden="true">
                              ×
                            </span>
                          )}
                          <PairPerson playerId={p.id} name={p.name} season={r.lastSeason} among={among} photoSeason={allTime ? null : r.lastSeason} teamId={r.teamId} />
                        </span>
                      ))}
                    </span>
                  )
                }
                subLabel={(r) => <RowLine row={r} unit={unit} allTime={allTime} narrow={narrow} />}
                linkTo={(r) => (unit === "onoff" ? `/players/${r.players[0]!.id}?season=${r.lastSeason}` : undefined)}
                avatar={unit === "onoff" ? (r) => <PlayerPhoto playerId={r.players[0]!.id} size={56} className="player-cell-photo" placeholder season={allTime ? null : r.lastSeason} teamId={r.teamId} /> : undefined}
                teamColor={(r) => teamColorOf(teamColors, r.teamId, allTime ? undefined : r.lastSeason)?.primary}
                chipColor={(r) => teamChipColor(r.teamId, teamColors, allTime ? undefined : r.lastSeason)}
                colorSeason={(r) => allTime ? undefined : r.lastSeason}
                exportKeepSub
                teamCol={{
                  abbr: (r) => teamShortName(r.teamId, r.teamName),
                  // PC幅・保存画像は名前だけ（On／Off の細かい数字は出さない。スマホ幅は今までどおり名前の下の行）
                  subWide: () => undefined,
                }}
                limit={RANK_TOP_N}
                tieExpandMax={GAME_RECORD_TIE_EXPAND_MAX}
                unit={unit === "onoff" ? "人" : "組"}
                compact
              />
              {/* 保存画像では要点だけ（画面の注記はそのまま） */}
              <p className="rule-change-footnote export-only">
                {unit === "onoff"
                  ? "※ On/Off差は、選手が出場中と不在中（その選手が出た試合のみ）のNetRtgの差です。"
                  : `※ 同じチームの${unit === "duo" ? "2人" : "3人"}が同時にコートにいた間のNetRtgです。`}
                ポゼッション100以上が対象で、ポゼッションが少ないほど値はぶれます。移籍した選手はチームごとに別の行です。
              </p>
              <p className="rule-change-footnote export-hide">
                {unit === "onoff"
                  ? "※ On/Off差は、その選手がコートにいた間のNetRtg（ORtg−DRtg）から、いなかった間のNetRtgを引いた値です。いなかった間は、その選手が出場した試合の分だけを数えます。"
                  : `※ 同じチームの${unit === "duo" ? "2人" : "3人"}が同時にコートにいた間の値です。実際に同時に出た組だけが対象で、登録区分・ポジション・現役・ルーキーの絞り込みは、組の全員が当てはまる組だけを表示します。`}
                ORtgは自チームの100ポゼッションあたりの得点、DRtgは相手の100ポゼッションあたりの得点（低いほど守備が良い）、NetRtgはその差です。チーム詳細のラインナップ検索と同じ数え方です。
              </p>
              {withProfile && <p className="rule-change-footnote">※ {LINEUP_PROFILE_NOTE}{allTime ? "通算は、その組が最後に出たシーズンの値です。" : ""}</p>}
              {periodOption.value === "ot" && (
                <p className="rule-change-footnote">
                  ※ 延長は、すべての延長の合計です。延長はポゼッションが少なく、{LINEUP_MIN_POSSESSIONS}ポゼッション以上の基準を満たす選手・組がほとんど無いため、行が少ない（出ない）ことがあります。
                </p>
              )}
              <p className="rule-change-footnote export-hide">
                ※ 移籍した選手は、チームごとに別の行です。
                {allTime ? "通算は、同じチームの記録をシーズンをまたいで足しています。" : ""}
                {`ポゼッションの下限は、チームの全ポゼッション（条件に当てはまる試合の分${allTime ? "。通算は、その選手・組が出場したシーズンの合計" : ""}）に対する割合で、${LINEUP_MIN_POSSESSIONS}ポゼッションを下回る行は常に除きます。`}
              </p>
              <p className="rule-change-footnote export-hide">
                ※ ポゼッションが少ないほど、値は偶然でぶれます。目安（得点の偶然のばらつきだけを見た概算）：
                {unit === "onoff"
                  ? `On・Offのポゼッションがそれぞれ500のときの差の誤差は±${formatDecimal(onOffDiffError(500, 500))}、1,000で±${formatDecimal(onOffDiffError(1000, 1000))}、1,500で±${formatDecimal(onOffDiffError(1500, 1500))}。`
                  : `200ポゼッションのときのNetRtgの誤差は±${formatDecimal(netRatingError(200))}、500で±${formatDecimal(netRatingError(500))}、1,000で±${formatDecimal(netRatingError(1000))}。`}
                進行中のシーズンや条件を絞ったときは、試合が少ないため特にぶれます。
              </p>
              {activeOn && <p className="rule-change-footnote">※ {activeNote()}</p>}
              <ClassificationNotes filter={group} scope={allTime ? "allTime" : "season"} />
              {rookieKindOf(group) === "rookie" && <p className="rule-change-footnote">※ {rookieNote(league)}</p>}
            </PlayerNamePool>
          </ExportTarget>
          <GlossaryNote anchor={GLOSSARY_ANCHORS.lineupRanking} label="On/Off・組み合わせ" />
        </>
      )}
    </>
  );
}
