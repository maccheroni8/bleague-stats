import { useEffect, useMemo, useRef } from "react";
import { teamChipColor } from "../lib/teamChipColors";
import { teamColorOf } from "../lib/teamSeasonColors";
import { SeasonLink as Link } from "./SeasonLink";
import { useLeague } from "../lib/league";
import type { TeamColors } from "../../shared/types";
import { ACTIVE_LABEL, ACTIVE_PARAM, activeAxis, activeNote, useActivePlayerIds } from "../lib/activePlayers";
import { useCurrentPlayerNames } from "../lib/currentPlayerNames";
import { buildExportFilename, composeLabels, displayModeLabels, gameTypeLabels } from "../lib/conditionLabels";
import { displayModeAxis, gameTypeAxis, simpleSelectAxis, type FilterAxis } from "../lib/filterAxes";
import { DEFAULT_GAME_RECORD_CONDITIONS, cleanGameConditionsForSeason, gameRecordConditionLabels, gameRecordConditionsParam } from "../lib/gameRecordConditions";
import { gameRecordAdvancedAxes, gameRecordPrimaryAxes } from "../lib/gameRecordAxes";
import { useGameRecordRange } from "../lib/useGameRecordRange";
import { GAME_RECORD_TIE_EXPAND_MAX } from "../lib/gameRecordQuery";
import {
  PAIR_CAREER_MIN_GAMES,
  PAIR_MEASURE_LABELS,
  PAIR_MIN_RATIO,
  PAIR_UNIT_LABELS,
  formatPairAverage,
  queryAssistPairs,
  type PairMeasure,
  type PairRow,
  type PairUnit,
} from "../lib/clutchQuery";
import { useAssistCounts } from "../lib/useAssistCounts";
import { useAssistPairData, useGameRecordOptions } from "../lib/useGameRecordData";
import { useNarrow } from "../lib/teamLabel";
import { enumParam, numberParam, useUrlState } from "../lib/urlState";
import { GAME_TYPE_PARAM, PAIR_UNIT_PARAM } from "../lib/urlFilterParams";
import { ConditionTitle } from "./ConditionTitle";
import { ExportImageButton } from "./ExportImageButton";
import { ExportTarget } from "./ExportTarget";
import { baseDateOf } from "../lib/dataBaseDate";
import { EligibilitySlider } from "./EligibilitySlider";
import { FilterBar } from "./FilterBar";
import { PlayerNamePool } from "./PlayerNamePool";
import { PlayerPhoto } from "./PlayerPhoto";
import { RankedList } from "./RankedList";
import { teamShortName } from "../../shared/teamNames";
import { ResponsivePlayerName } from "./ResponsivePlayerName";
import { ResponsiveTeamName } from "./ResponsiveTeamName";

/**
 * ランキング > 個人 > アシストペア（DESIGN.md 221章）。アシストした選手から、そのアシストを受けて得点した選手への得点（2P×2＋3P×3＋FT）を、
 * 組ごとに並べる。単位は1試合（全シーズンの中の1試合）・シーズン（選んでいるシーズンの合計）・通算（全シーズンの合計）。
 * 試合の条件（勝敗・会場・対戦相手・延長・最終点差・試合中の点差・地区。得点した選手のチームから見る）で絞ると、当てはまる試合の分だけを足し上げる。
 * 項目は、得点（最初）とアシスト数（1回のアシスト＝1回。公開用のビルドが作る小さなファイルを、選んだときだけ読む）。
 * 平均は、合計 ÷ 2人が同じチームでともに出場した試合の数（選んだ条件の中）。平均のときだけ、ともに出場した試合の数の掲載基準をかける。
 * 同じ値の中の並びは、アシストした選手ID → 得点した選手ID → 日付（1試合）の順
 */
const RANK_TOP_N = 20;

type PairMode = "total" | "perGame";
/** 表示（合計／平均）。ほかのランキングと同じ URL のキー mode だが、この表の最初は合計 */
const PAIR_MODE_PARAM = enumParam<PairMode>("mode", ["total", "perGame"], "total", { total: "tot", perGame: "avg" });
const PAIR_MEASURE_PARAM = enumParam<PairMeasure>("pm", ["points", "assists"], "points");
const PAIR_RATIO_PARAM = numberParam("pr", PAIR_MIN_RATIO, { min: 0, max: 100 });
const GAME_AVERAGE_REASON = "1試合の表は、1試合ごとの数を並べるため、平均はありません。";

function PairLine({ r, unit, withoutTeam = false }: { r: PairRow; unit: "game" | "season" | "career"; withoutTeam?: boolean }) {
  const narrow = useNarrow();
  // 平均のときは、割った試合数（ともに出場した試合）と、割る前の合計・内訳
  const total = r.ast ?? r.n2 * 2 + r.n3 * 3 + r.nf;
  const breakdown = r.ast !== undefined ? `FG×${r.ast - r.astFt!}・FT×${r.astFt}` : `2P×${r.n2}・3P×${r.n3}・FT×${r.nf}`;
  const parts = r.together !== undefined ? `合計${total}（${breakdown}）` : breakdown;
  if (unit === "game") {
    const date = narrow ? r.date!.replace(/-/g, "/").slice(2) : r.date!;
    return (
      <>
        <span className="record-date-nowrap">
          {date}（{r.season}）
        </span>
        {narrow ? " " : "　"}
        {!withoutTeam && <ResponsiveTeamName teamId={r.teamId} name={r.teamName} always nowrap chip />}{withoutTeam ? "" : " "}{r.isHome ? "vs" : "@"} <ResponsiveTeamName teamId={r.opponentTeamId!} name={r.opponentTeamName!} always nowrap chip />
        <span className="record-date-nowrap">　{parts}</span>
      </>
    );
  }
  const span = r.firstSeason === r.lastSeason ? r.lastSeason : `${r.firstSeason}〜${r.lastSeason}`;
  return (
    <>
      <span className="record-date-nowrap">{r.together !== undefined ? `ともに出場${r.together}試合` : `${r.games}試合`}</span>
      {"　"}
      <span className="record-date-nowrap">{parts}</span>
      {!withoutTeam && (
        <>
          {"　"}
          <ResponsiveTeamName teamId={r.teamId} name={r.teamName} always nowrap chip />
        </>
      )}
      {unit === "career" && <span className="record-date-nowrap">　{span}</span>}
    </>
  );
}

/** 1人分: 写真と、写真の下の名前（個人ページへのリンク）。幅は固定（CSS）。幅が狭いときの名前は名字（ResponsivePlayerName） */
export function PairPerson({ playerId, name, season, among, photoSeason, teamId }: {
  playerId: string;
  name: string;
  season: string;
  among: readonly string[];
  /** 写真のシーズン（1試合・シーズンの行はそのシーズン。通算の行は null＝今の写真） */
  photoSeason?: string | null;
  teamId?: string | null;
}) {
  return (
    <Link to={`/players/${playerId}?season=${season}`} className="cell-link pair-person">
      <PlayerPhoto playerId={playerId} size={44} className="player-cell-photo" placeholder season={photoSeason} teamId={teamId} />
      <span className="pair-person-name">
        <ResponsivePlayerName name={name} among={among} breakAtDot />
      </span>
    </Link>
  );
}

export function AssistPairRanking({ season, teamColors }: { season: string; teamColors: Record<string, TeamColors> | undefined }) {
  const exportRef = useRef<HTMLDivElement>(null);
  const narrow = useNarrow();
  const league = useLeague();
  const [urlUnit] = useUrlState(PAIR_UNIT_PARAM, "season");
  // B.ONE の通算・歴代は旧B2＋B.ONE の季（DESIGN.md 506-14章）
  const unit: PairUnit = urlUnit;
  const [gameType, setGameType] = useUrlState(GAME_TYPE_PARAM, "regular");
  const [conditions, setConditions] = useUrlState(gameRecordConditionsParam, DEFAULT_GAME_RECORD_CONDITIONS);
  const [activeParam, setActive] = useUrlState(ACTIVE_PARAM, "all");
  const singleSeason = unit === "season";
  // 対象期間（前半戦・後半戦・期間指定・バイウィークの区間）。シーズン単位の表だけ。集計には試合の条件と一緒に渡す
  const range = useGameRecordRange({ season, league, enabled: singleSeason, gameType, conditions });
  // 現役の絞り込みは1試合（歴代）と通算だけ（過去の選手が混ざる範囲）
  const activeOn = !singleSeason && activeParam === "active";
  const seasonForTitle = singleSeason ? season : null;
  const [measure, setMeasure] = useUrlState(PAIR_MEASURE_PARAM, "points");
  const [urlMode, setMode] = useUrlState(PAIR_MODE_PARAM, "total");
  const average = urlMode === "perGame" && unit !== "game";
  // 平均の掲載基準: シーズンはチームの試合に対する割合、通算は試合数
  const [minRatio, setMinRatio] = useUrlState(PAIR_RATIO_PARAM, PAIR_MIN_RATIO);
  const careerDefault = PAIR_CAREER_MIN_GAMES[gameType];
  const [careerMin, setCareerMin] = useUrlState(numberParam("pg", careerDefault, { min: 0, max: 300 }), careerDefault);
  const perGame = useMemo(
    () => (average ? (singleSeason ? { minRatio, minGames: 0 } : { minRatio: 0, minGames: careerMin }) : null),
    [average, singleSeason, minRatio, careerMin],
  );

  const options = useGameRecordOptions(singleSeason ? "season" : "allTime", season, league);
  const pairs = useAssistPairData(singleSeason, season, league);
  const counted = useAssistCounts(pairs.data, league, measure === "assists");
  const active = useActivePlayerIds(activeOn);
  // 1試合（歴代）・通算は、選手名を今の登録名にそろえる。シーズンは、そのシーズンの表記
  const current = useCurrentPlayerNames(!singleSeason);
  const result = useMemo(
    () => (counted.data && range.ready && (!activeOn || active.ids) && (singleSeason || current.names) ? queryAssistPairs({ data: counted.data, measure, perGame, gameType, conditions: range.conditions, unit, activeIds: activeOn ? active.ids : null, currentNames: singleSeason ? null : current.names }) : null),
    [counted.data, measure, perGame, gameType, range.conditions, range.ready, unit, activeOn, active.ids, singleSeason, current.names],
  );

  // シーズンを変えたとき（とページを開いたとき）に、そのシーズンに無い対戦相手・地区を外す
  useEffect(() => {
    if (!singleSeason || !options.ready) return;
    const next = cleanGameConditionsForSeason(conditions, options.teams.map((t) => t.value), options.divisions);
    if (next) setConditions(next);
  }, [singleSeason, season, conditions, options, setConditions]);

  const teamName = (id: string) => {
    const t = options.teams.find((o) => o.value === id);
    return t ? (narrow ? t.label : t.name) : id;
  };
  const eligibilityLabel = singleSeason ? `ともに出場した試合がチームの試合の${minRatio}%以上` : `ともに出場${careerMin}試合以上`;
  const conditionLabels = composeLabels(
    unit !== "game" ? displayModeLabels(average ? "perGame" : "total") : [],
    activeOn && ACTIVE_LABEL,
    gameTypeLabels(gameType, seasonForTitle),
    range.labels,
    gameRecordConditionLabels(conditions, teamName, true),
    average ? eligibilityLabel : [],
  );
  const scopeText = unit === "season" ? `${season}シーズン` : unit === "career" ? "通算" : "歴代 1試合";
  const title = `${scopeText} アシストペアの${PAIR_MEASURE_LABELS[measure]}`;
  const filename = buildExportFilename(["アシストペア", measure === "assists" ? PAIR_MEASURE_LABELS.assists : "", PAIR_UNIT_LABELS[unit], unit === "season" ? season : "", ...conditionLabels]);
  const entries = result?.rows;
  const among = useMemo(() => (entries ?? []).flatMap((x) => [x.assisterName, x.scorerName]), [entries]);
  const valueText = (e: PairRow) => (average ? formatPairAverage(e.value) : String(e.value));
  const seasonOf = (e: PairRow) => e.season ?? e.lastSeason ?? season;

  const axesInput = { conditions, onChange: setConditions, teams: options.teams, divisions: options.divisions, teamDivisions: options.teamDivisions, includeSpecial: true, includeSpecialDefault: true, league };
  const eligibilityAxis: FilterAxis = {
    kind: "popover",
    id: "pairEligibility",
    label: "掲載基準",
    tier: "primary",
    value: singleSeason ? `r${minRatio}` : `g${careerMin}`,
    defaultValue: singleSeason ? `r${PAIR_MIN_RATIO}` : `g${careerDefault}`,
    onChange: () => {
      setMinRatio(PAIR_MIN_RATIO);
      setCareerMin(careerDefault);
    },
    summary: singleSeason ? `ともに出場${minRatio}%以上` : eligibilityLabel,
    chipValue: eligibilityLabel,
    content: singleSeason ? (
      <EligibilitySlider label="ともに出場した試合（チームの試合に対する割合）" value={minRatio} min={0} max={100} step={5} format={(v) => `${v}%`} onChange={setMinRatio} />
    ) : (
      <EligibilitySlider label="ともに出場した試合" value={careerMin} min={0} max={300} step={10} format={(v) => `${v}試合`} onChange={setCareerMin} />
    ),
  };
  const axes: FilterAxis[] = [
    ...(singleSeason ? [] : [activeAxis(activeParam, setActive)]),
    simpleSelectAxis({
      id: "pairMeasure",
      label: "項目",
      options: (Object.keys(PAIR_MEASURE_LABELS) as PairMeasure[]).map((m) => ({ value: m, label: PAIR_MEASURE_LABELS[m] })),
      value: measure,
      defaultValue: "points",
      onChange: (v) => setMeasure(v as PairMeasure),
    }),
    gameTypeAxis(gameType, setGameType, seasonForTitle),
    // ほかのランキングと同じ「表示」の欄。この表の最初は合計
    { ...displayModeAxis(average ? "perGame" : "total", (v) => setMode(v === "perGame" ? "perGame" : "total"), { disabledReason: unit === "game" ? GAME_AVERAGE_REASON : undefined }), defaultValue: "total" } as FilterAxis,
    ...range.primaryAxes,
    ...gameRecordPrimaryAxes(axesInput),
    ...(average ? [eligibilityAxis] : []),
    ...gameRecordAdvancedAxes(axesInput).filter((a) => a.id !== "g.special"),
    ...range.dateAxes,
  ];
  const clearAll = () => {
    setActive("all");
    setMeasure("points");
    setMode("total");
    eligibilityAxis.onChange("");
    setGameType("regular");
    setConditions(DEFAULT_GAME_RECORD_CONDITIONS);
    range.clear();
  };

  return (
    <>
      <FilterBar axes={axes} stateKey="rankings:player:assistPair" onClearAll={clearAll} />
      {pairs.error || counted.error || active.error || current.error ? (
        <div className="error-message">
          <p>アシストペアの記録を読み込めませんでした（{pairs.error ?? counted.error ?? active.error ?? current.error}）。</p>
          <button
            type="button"
            className="load-more-button"
            onClick={() => {
              pairs.retry();
              active.retry();
              current.retry();
            }}
          >
            再読み込み
          </button>
        </div>
      ) : pairs.loading || counted.loading || active.loading || current.loading || !result ? (
        <p className="loading">読み込み中...</p>
      ) : !entries || entries.length === 0 ? (
        <p className="empty-message">この条件の記録がありません</p>
      ) : (
        <>
          <ExportImageButton
            targetRef={exportRef}
            filename={filename}
            baseDate={baseDateOf(unit !== "season", season, gameType)}
            ranking={{ media: "写真", unit: "組", top: RANK_TOP_N }}
          />
          <ExportTarget ref={exportRef} className="export-target-compact export-target-rankings-player export-target-teamcol export-target-pairs" baseDate={baseDateOf(unit !== "season", season, gameType)}>
            <ConditionTitle title={title} exportScopeExtra={range.scopeExtra} conditions={conditionLabels} />
            <PlayerNamePool names={among}>
              <RankedList
                rows={entries}
                def={{ key: `assistPair:${unit}`, label: PAIR_MEASURE_LABELS[measure], value: (e) => e.value, format: valueText, higherIsBetter: true }}
                tieKey={valueText}
                rowKey={(e) => `${e.assisterId}>${e.scorerId}${e.scheduleKey ? `-${e.scheduleKey}` : ""}`}
                name={(e) => (
                  <span className="pair-people">
                    <PairPerson playerId={e.assisterId} name={e.assisterName} season={seasonOf(e)} among={among} photoSeason={unit === "career" ? null : seasonOf(e)} teamId={e.teamId} />
                    <span className="pair-arrow" aria-label="アシスト">
                      ⇒
                    </span>
                    <PairPerson playerId={e.scorerId} name={e.scorerName} season={seasonOf(e)} among={among} photoSeason={unit === "career" ? null : seasonOf(e)} teamId={e.teamId} />
                  </span>
                )}
                subLabel={(e) => <PairLine r={e} unit={unit} />}
                subLinkTo={unit === "game" ? (e) => `/games/${e.scheduleKey}?season=${e.season}` : undefined}
                linkTo={() => undefined}
                teamColor={(e) => teamColorOf(teamColors, e.teamId, unit === "career" ? undefined : seasonOf(e))?.primary}
                chipColor={(e) => teamChipColor(e.teamId, teamColors, unit === "career" ? undefined : seasonOf(e))}
                colorSeason={(e) => unit === "career" ? undefined : seasonOf(e)}
                exportKeepSub
                teamCol={{
                  // 得点した選手のチーム。名前の下は試合（日付・対戦相手）か試合数と内訳
                  abbr: (e) => teamShortName(e.teamId, e.teamName),
                  subWide: (e) => <PairLine r={e} unit={unit} withoutTeam />,
                }}
                limit={RANK_TOP_N}
                tieExpandMax={GAME_RECORD_TIE_EXPAND_MAX}
                unit={unit === "game" ? "試合" : "組"}
                sortable={false}
                compact
              />
              {/* 保存画像では要点だけ（画面の注記はそのまま） */}
              <p className="rule-change-footnote export-only">
                ※ アシストした選手 → そのアシストを受けて得点した選手の組。{measure === "assists" ? "アシスト数は、フリースローが2本入っても1回です。" : "得点＝アシストを受けた2P×2・3P×3・FT×1の合計です。"}
                {average && "平均＝合計÷2人が同じチームでともに出場した試合数です。"}
              </p>
              <p className="rule-change-footnote export-hide">
                ※ アシストした選手 → そのアシストを受けて得点した選手の組です。
                {measure === "assists"
                  ? "アシスト数は、1回のアシストを1回と数えます（フリースローにつながったアシストは、2本入っても1回）。"
                  : "得点は、2Pの成功×2・3Pの成功×3・フリースローの成功×1の合計です（フリースローは、シュートファウルでのアシストを含みます）。"}
                {average && "平均は、合計を、2人が同じチームでともに出場した試合の数（選んだ条件の試合だけ）で割った値です。"}
                試合の条件は、得点した選手のチームから見ます。
              </p>
              {activeOn && <p className="rule-change-footnote">※ {activeNote()}アシストした選手と得点した選手の両方が現役の組だけを表示しています。</p>}
            </PlayerNamePool>
          </ExportTarget>
        </>
      )}
    </>
  );
}
