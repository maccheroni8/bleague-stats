import { sortByTeamOrder } from "../lib/teamOrder";
import { useHalfRange } from "../lib/useHalfRange";
import { teamNameSortValue } from "../lib/teamLabel";
import { useEffect, useMemo, useRef, useState } from "react";
import { GLOSSARY_ANCHORS } from "../lib/glossaryAnchors";
import { GlossaryNote } from "./GlossaryNote";
import { postseasonLabel } from "../lib/postseasonLabels";
import { postseasonFormat } from "../../shared/postseasonFormat";
import { playoffZonePreset } from "../lib/playoffZone";
import { SaveTeamChip } from "./SaveTeamChip";
import { SortableTable, type Column } from "./SortableTable";
import { TeamLogo } from "./TeamLogo";
import { FilterBar } from "./FilterBar";
import { HALF_VALUES, simpleSelectAxis, situationalAxes, teamMultiAxis, type FilterAxis, type FilterAxisOption } from "../lib/filterAxes";
import { situationalParam, useUrlState, type UrlCodec } from "../lib/urlState";
import { ConditionTitle } from "./ConditionTitle";
import { sortOrderLabel } from "./SortMark";
import { SavableBlock } from "./SavableBlock";
import { bottomTierClass, isUniform, tierClasses, topThreeRanks, topTierClass, type BetterDirection } from "../lib/topThreeTiers";
import { SaveColumnChoice, SaveColumnHide, useSaveHiddenColumns } from "./SaveColumnChoice";
import { buildExportFilename, clubSelectionLabels, composeLabels, gameTypeLabels, multiSelectLabels, situationalFilterLabels } from "../lib/conditionLabels";
import { formatPct, formatSigned, formatWinPct } from "../lib/format";
import { safeDiv } from "../../shared/formulas";
import { currentStreak, formatTeamStreak } from "../../shared/teamRecords";
import { teamShortName } from "../../shared/teamNames";
import { teamDivisionForSeason } from "../../scripts/lib/divisions";
import { DIVISION_LABELS, divisionOrder, divisionPresets } from "../lib/divisionGroups";
import type { League } from "../lib/league";
import { isWeekdayGame } from "../lib/japaneseHolidays";
import { useLeagueSituationalContext } from "../lib/teamRankingData";
import {
  applySituationalRange,
  buildBackToBackStatus,
  type SituationalFilter,
  backToBackGameLabels,
  buildRecordsBeforeGame,
  matchesBiweekPeriod,
  matchesDivision,
  matchesMonth,
  matchesNewYearHalf,
  matchesOpponentWinRateTier,
  MIN_GAMES_FOR_OPPONENT_WIN_RATE,
  type BackToBackGame,
  type BiweekPeriod,
  type RecordBeforeGame,
  MARGIN_CONDITION_LABELS,
  matchesMargin,
  type MarginCondition,
} from "../lib/situational";
import { leagueBiweekPeriods } from "../lib/biweekSituation";
import type {
  Division,
  DivisionHistoryFile,
  StandingsTeamSnapshot,
  TeamColors,
  TeamGameLog,
  UpcomingGameEntry,
} from "../../shared/types";
import { ResponsiveTeamName } from "./ResponsiveTeamName";
import { NumberTextInput } from "./NumberTextInput";
import {
  hasOvertimeLog,
  isCenturyGame,
  LEAD_LABELS,
  leadStatusFromLog,
  marginAtLeast,
  matchesBothScores,
  matchesForeignCount,
  matchesTeamScore,
  type CountMode,
  type Lead,
} from "../lib/situationalRecords";
import { buildOpponentSeasonWinRates, computeOpponentStrengthByTeam, matchesOpponentSeasonWinRate, type OpponentStrength } from "../lib/opponentStrength";
import { resultOnlySummaries } from "../lib/resultOnlyGames";
import type { ResultOnlyGameEntry } from "../../shared/resultOnlyGames";

import {
  applyConditionalCondition,
  buildConditionGroups,
  conditionNumberKind,
  conditionalStandingsTitle,
  NUMBER_CONDITION_DEFAULTS,
  type ConditionalCondition,
  type ConditionGroup,
} from "../lib/conditionalCondition";
export { applyConditionalCondition, type ConditionalCondition } from "../lib/conditionalCondition";

/** 対象期間（設計書458章）。ほかのページの「対象期間」と同じ URL（rng）・同じ選択肢（シーズン全体・直近5・10試合・前半戦・後半戦・期間指定） */
const DEFAULT_RANGE: SituationalFilter = { range: { kind: "all" } };
const rangeCodec: UrlCodec<SituationalFilter> = {
  keys: ["rng"],
  read: (p) => {
    const range = situationalParam.read(p)?.range;
    return range && (range.kind !== "recent" || range.n === 5 || range.n === 10) ? { range } : undefined;
  },
  write: (p, value) => situationalParam.write(p, { range: value.range }),
};

interface UpcomingOwnGame {
  date: string;
  isHome: boolean;
  opponentTeamName: string;
}

/**
 * 残り試合数の対象になる、これからの試合。期間指定のときは期間の中の未消化の試合。
 * 直近N試合・前半戦・後半戦は対象が決まらないので null（残り試合数は「-」）
 */
export function upcomingGamesInRange(upcomingGames: UpcomingGameEntry[], range: SituationalFilter["range"]): UpcomingGameEntry[] | null {
  if (range.kind === "all") return upcomingGames;
  if (range.kind === "dateRange") {
    return upcomingGames.filter((g) => (!range.start || g.date >= range.start) && (!range.end || g.date <= range.end));
  }
  return null;
}

/**
 * 選択中の条件について「残り対戦試合数」が算出できる場合のみ数値を返す（できない条件はnull）。
 * schedule.jsonのupcomingGames（チーム名のみ）をteamIdByNameで名寄せして判定する
 * （StandingsPageの星取り表タブと同じ手法）。日付・会場・地区・月別・年明け前後のように
 * 未来の試合でも決まっている情報に基づく条件と、相手の最新勝率の条件（今の勝率で数える参考値。設計書587章）に対応する。
 * 相手の試合時点の勝率・連戦・直近N試合・シーズンの時期・点差決着のように、結果や他の試合の進行に依存する条件は
 * 「表示できない」として扱う
 */
export function computeRemainingCount(
  teamName: string,
  condition: ConditionalCondition,
  upcomingGames: UpcomingGameEntry[],
  teamIdByName: Map<string, string>,
  divisionHistory: DivisionHistoryFile | null | undefined,
  season: string,
  league: League,
  opponentLatestWinRates: ReadonlyMap<string, number>,
): number | null {
  const myGames: UpcomingOwnGame[] = upcomingGames
    .filter((g) => g.homeTeamName === teamName || g.awayTeamName === teamName)
    .map((g) => ({
      date: g.date,
      isHome: g.homeTeamName === teamName,
      opponentTeamName: g.homeTeamName === teamName ? g.awayTeamName : g.homeTeamName,
    }));

  switch (condition.kind) {
    case "all":
      return myGames.length;
    case "homeAway":
      return myGames.filter((g) => (condition.value === "home" ? g.isHome : !g.isHome)).length;
    case "division":
      return myGames.filter((g) => {
        const oppId = teamIdByName.get(g.opponentTeamName);
        if (!oppId) return false;
        const oppDivision = teamDivisionForSeason(divisionHistory, oppId, season, league);
        if (condition.value !== "same" && condition.value !== "other") return oppDivision === condition.value;
        const ownId = teamIdByName.get(teamName);
        const ownDivision = ownId ? teamDivisionForSeason(divisionHistory, ownId, season, league) : undefined;
        if (!ownDivision || !oppDivision) return false;
        return condition.value === "same" ? ownDivision === oppDivision : ownDivision !== oppDivision;
      }).length;
    case "weekday":
      return myGames.filter((g) => isWeekdayGame(g.date) === condition.value).length;
    case "month":
      return myGames.filter((g) => Number(g.date.slice(5, 7)) === condition.value).length;
    case "newYear":
      return myGames.filter((g) => {
        const month = Number(g.date.slice(5, 7));
        return condition.half === "before" ? month >= 7 : month <= 6;
      }).length;
    case "biweekPeriod":
      return myGames.filter((g) => matchesBiweekPeriod(g, condition.period)).length;
    case "opponentLatestWinRate":
      // 勝敗の列と同じ判定（相手の今の最新勝率）。勝率を出せない相手（まだ試合をしていない・名寄せできない）の試合は数えない
      return myGames.filter((g) =>
        matchesOpponentSeasonWinRate(teamIdByName.get(g.opponentTeamName) ?? "", condition.tier, opponentLatestWinRates),
      ).length;
    default:
      return null;
  }
}

interface ConditionalRow {
  team: StandingsTeamSnapshot;
  /** 順位。選んだ条件に当てはまる試合が1つも無いクラブは付けない（null。表示は「-」で、末尾にまとめる） */
  rank: number | null;
  gamesPlayed: number;
  wins: number;
  losses: number;
  winPct: number;
  pts: number;
  oppPts: number;
  pointDiff: number;
  streakLabel: string;
  /** 今の連勝（正）・連敗（負）の数。連勝/連敗の上位3位の色に使う */
  streakValue: number;
  /** 試合割合＝その条件の試合数 ÷ そのクラブのレギュラーシーズンの対象試合数（347章）。対象試合が0のときは0 */
  gameShare: number;
  remaining: number | null;
  /** 対戦相手の強さ（選んだ条件の試合で対戦した相手の最新勝率の平均とリーグ内の順位）。当てはまる試合が無いクラブは null */
  opponentStrength: OpponentStrength | null;
}

/**
 * 見出しの頭に付ける対象クラブのまとまりの名前。選んだクラブが、地区（1つ以上。「・」でつなぐ）か
 * プレーオフ圏内とちょうど同じときだけ返す（両方に当たるときは地区名）。全クラブ・個別の選択・混ぜた選択は undefined
 */
function selectedClubGroupTitle(
  selected: ReadonlySet<string> | null,
  clubCount: number,
  divisions: readonly { label: string; teamIds: readonly string[] }[],
  playoffZone: { label: string; teamIds: readonly string[] } | null,
): string | undefined {
  if (!selected || selected.size === 0 || selected.size >= clubCount) return undefined;
  const whole = divisions.filter((d) => d.teamIds.every((id) => selected.has(id)));
  if (whole.reduce((n, d) => n + d.teamIds.length, 0) === selected.size) return whole.map((d) => d.label).join("・");
  if (playoffZone && playoffZone.teamIds.length === selected.size && playoffZone.teamIds.every((id) => selected.has(id))) return playoffZone.label;
  return undefined;
}

export function ConditionalStandingsTable({
  season,
  league,
  teams,
  gameLogsByTeam,
  gameLogsLoading,
  upcomingGames,
  teamColors,
  resultOnlyGames,
  seasonRunning,
}: {
  season: string;
  league: League;
  teams: StandingsTeamSnapshot[];
  /** 結果だけの試合の行（日付・ホーム/アウェイ・勝敗・得点・相手だけ）を含む、チームごとの試合ログ */
  gameLogsByTeam: Map<string, TeamGameLog[]> | null;
  gameLogsLoading: boolean;
  upcomingGames: UpcomingGameEntry[];
  teamColors?: Record<string, TeamColors>;
  /** 結果だけの試合（ボックススコアが無い試合・不戦勝）。対戦相手の勝率・連戦・バイウィークの判定にも含める */
  resultOnlyGames?: ResultOnlyGameEntry[];
  /** そのシーズンがまだ終わっていないか。終わったシーズンは、見出しの「圏内」に「（現時点）」を付けない */
  seasonRunning: boolean;
}) {
  const { summaries: statSummaries, divisionHistory, opponentRecords: statOpponentRecords } = useLeagueSituationalContext(season, true, league);
  const summaries = useMemo(
    () => (statSummaries ? [...statSummaries, ...resultOnlySummaries(resultOnlyGames, statSummaries)] : statSummaries),
    [statSummaries, resultOnlyGames],
  );
  const opponentRecords = useMemo(
    () => (resultOnlyGames && resultOnlyGames.length > 0 ? (summaries ? buildRecordsBeforeGame(summaries) : undefined) : statOpponentRecords),
    [summaries, statOpponentRecords, resultOnlyGames],
  );
  const backToBackStatus = useMemo(() => (summaries ? buildBackToBackStatus(summaries) : undefined), [summaries]);
  const regularScheduleKeys = useMemo(
    () => new Set((summaries ?? []).filter((g) => g.gameType === "regular").map((g) => g.scheduleKey)),
    [summaries],
  );
  // シーズンをバイウィークで区切った区間一覧（例: 「開幕〜11月バイウィーク前」「11月
  // バイウィーク以降〜2月バイウィーク前」「2月バイウィーク以降〜」）。区間数はシーズンごとに
  // 検出されたギャップの数に応じて動的に変わる（buildBiweekPeriods参照）
  // 区切りはシチュエーション別の「バイウィーク」と同じ部品（leagueBiweekPeriods。設計書519章）
  // これからの試合（upcomingGames）も合わせて区切る（今季の区間も次のバイウィークまで。設計書520章）
  const biweekPeriods = useMemo(
    () => leagueBiweekPeriods(statSummaries, { resultOnlyGames, upcomingGames }),
    [statSummaries, resultOnlyGames, upcomingGames],
  );

  const [condition, setCondition] = useState<ConditionalCondition>({ kind: "all" });
  /** 表の今の並び（保存画像のサブタイトルに出す） */
  const [sortText, setSortText] = useState("");
  /** 画像保存で載せない列（キー） */
  const [saveHiddenCols, setSaveHiddenCols] = useSaveHiddenColumns();
  const [selectedTeamIds, setSelectedTeamIds] = useState<Set<string> | null>(null);
  const [urlRangeFilter, setRangeFilter] = useUrlState(rangeCodec, DEFAULT_RANGE);
  // 前半戦・後半戦（561章）。条件別順位表はレギュラーシーズンだけなので、試合種別は regular
  const half = useHalfRange(season, league, urlRangeFilter, setRangeFilter, "regular");
  const rangeFilter = half.filter;
  const range = rangeFilter.range;

  // シーズンが変わったら条件・チーム絞り込み・対象期間をリセットする（前シーズンの選択を引き継がない）。
  // 対象期間は URL から開いたときの値を残すので、最初の表示ではリセットしない
  const previousSeason = useRef(season);
  useEffect(() => {
    setCondition({ kind: "all" });
    setSelectedTeamIds(null);
    if (previousSeason.current !== season) setRangeFilter(DEFAULT_RANGE);
    previousSeason.current = season;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [season]);

  // 対戦相手の地区の選択肢: そのシーズンの順位表にいる地区だけを、リーグの並びで
  const presentDivisions = divisionOrder(league).filter((d) => teams.some((t) => t.division === d));
  // シーズンごとの出場形式（各地区の上位○クラブ＋ワイルドカード○クラブ。shared/postseasonFormat.ts）で算出する。
  // 形式の無いシーズン（CS中止の2019-20）と地区データの無いシーズンは null（進出圏のボタン自体を出さない）
  const format = postseasonFormat(season, league);
  const playoffZone = useMemo(() => playoffZonePreset(season, league, teams), [season, league, teams]);

  const teamIdByName = useMemo(() => new Map(teams.map((t) => [t.teamName, t.teamId])), [teams]);
  const teamOptions = useMemo(
    () =>
      sortByTeamOrder(
        teams.map((t) => ({ teamId: t.teamId, teamName: t.teamName })),
        (t) => t.teamId,
        season,
      ),
    [teams, season],
  );

  // 「●人」「●点」の数（条件を切り替えても、打った数を覚えておく）
  const [numbers, setNumbers] = useState<{ count: number; score: number }>({ count: NUMBER_CONDITION_DEFAULTS.count, score: NUMBER_CONDITION_DEFAULTS.score });
  const opponentLatestWinRates = useMemo(() => buildOpponentSeasonWinRates(teams), [teams]);

  const conditionGroups: ConditionGroup[] = buildConditionGroups({ presentDivisions, backToBackStatus, regularScheduleKeys, biweekPeriods, numbers });

  // フィルタバー（DESIGN.md 105章 B6）。条件は排他の単一選択なので、グループ付きの1つのドロップダウンにする
  // （選ぶと「条件」のチップが1つだけ出る）。月別も同じドロップダウンの1グループにまとめた
  const conditionKeyOf = (c: ConditionalCondition) => JSON.stringify(c);
  // 「●人」「●点」の条件は、数を除いた形で選択肢と照らす
  const withoutNumber = (c: ConditionalCondition): ConditionalCondition =>
    conditionNumberKind(c) ? ({ ...c, n: 0 } as ConditionalCondition) : c;
  const conditionOptions: FilterAxisOption[] = [
    { value: "all", label: "条件なし（シーズン全体）" },
    ...conditionGroups.flatMap((g) => g.options.map((o) => ({ value: o.key, label: o.label, group: g.label }))),
    ...Array.from({ length: 12 }, (_, i) => ({ value: `month-${i + 1}`, label: `${i + 1}月`, group: "月別" })),
  ];
  const conditionByKey = new Map<string, ConditionalCondition>([
    ...conditionGroups.flatMap((g) => g.options.map((o) => [o.key, o.condition] as const)),
    ...Array.from({ length: 12 }, (_, i) => [`month-${i + 1}`, { kind: "month", value: i + 1 } as ConditionalCondition] as const),
  ]);
  const activeConditionKey =
    condition.kind === "all"
      ? "all"
      : condition.kind === "month"
        ? `month-${condition.value}`
        : (conditionGroups.flatMap((g) => g.options).find((o) => conditionKeyOf(withoutNumber(o.condition)) === conditionKeyOf(withoutNumber(condition)))?.key ?? "all");
  const divisionByTeamId = new Map(teams.map((t) => [t.teamId, t.division]));
  // 対象期間（ほかのページと同じ軸）。直近5・10試合・前半戦・後半戦・期間指定だけ
  const rangeAxes: FilterAxis[] = situationalAxes(rangeFilter, (next) => setRangeFilter({ range: next.range }), { halves: half.halves })
    .filter((axis) => axis.id === "s.range" || (range.kind === "dateRange" && (axis.id === "s.dateStart" || axis.id === "s.dateEnd")))
    .map((axis) =>
      axis.kind === "select"
        ? { ...axis, options: axis.options.filter((o) => ["all", "recent:5", "recent:10", "custom", ...HALF_VALUES].includes(o.value)) }
        : { ...axis, tier: "primary" as const },
    );
  const filterAxes: FilterAxis[] = [
    ...rangeAxes,
    simpleSelectAxis({
      id: "condition",
      label: "条件",
      options: conditionOptions,
      value: activeConditionKey,
      defaultValue: "all",
      onChange: (key) => setCondition(conditionByKey.get(key) ?? { kind: "all" }),
    }),
    teamMultiAxis({
      season,
      options: teamOptions,
      selected: selectedTeamIds,
      onChange: setSelectedTeamIds,
      divisionOf: (id) => divisionByTeamId.get(id),
      league,
      presets: playoffZone ? [playoffZone] : [],
    }),
  ];
  const numberKind = conditionNumberKind(condition);
  const clearFilters = () => {
    setCondition({ kind: "all" });
    setSelectedTeamIds(null);
    setRangeFilter(DEFAULT_RANGE);
  };

  const upcomingInRange = useMemo(() => upcomingGamesInRange(upcomingGames, range), [upcomingGames, range]);

  const rows: ConditionalRow[] = useMemo(() => {
    if (!gameLogsByTeam) return [];
    // 後半戦を選んでいるときは、後半戦に届いていないチームを表に出さない（561章）
    const secondHalfIds = range.kind === "half" && range.half === 2 ? half.halves?.secondHalfTeamIds : undefined;
    const shown = secondHalfIds ? teams.filter((t) => secondHalfIds.has(t.teamId)) : teams;
    // 条件に当てはまる試合の相手（勝敗の列と同じ試合）。順位表と同じく、順位は全クラブの中で付ける
    const opponentsByTeam = new Map<string, string[]>();
    const built = shown.map((team): Omit<ConditionalRow, "rank" | "opponentStrength"> => {
      const allLogs = (gameLogsByTeam.get(team.teamId) ?? []).filter((g) => g.gameType === "regular");
      // 対象期間で試合を絞ってから条件を当てる（直近5試合などの条件は、期間の中での直近）
      const sorted = applySituationalRange(
        [...allLogs].sort((a, b) => a.date.localeCompare(b.date) || a.scheduleKey.localeCompare(b.scheduleKey)),
        range,
      );
      const filtered = applyConditionalCondition(sorted, condition, {
        teamId: team.teamId,
        season,
        league,
        opponentRecords,
        divisionHistory,
        backToBackStatus,
        opponentLatestWinRates,
      });
      opponentsByTeam.set(team.teamId, filtered.map((g) => g.opponentTeamId));
      const wins = filtered.filter((g) => g.win).length;
      const losses = filtered.length - wins;
      const pts = filtered.reduce((s, g) => s + g.teamScore, 0);
      const oppPts = filtered.reduce((s, g) => s + g.opponentScore, 0);
      const remaining = upcomingInRange
        ? computeRemainingCount(team.teamName, condition, upcomingInRange, teamIdByName, divisionHistory, season, league, opponentLatestWinRates)
        : null;
      return {
        team,
        gamesPlayed: filtered.length,
        wins,
        losses,
        winPct: safeDiv(wins, wins + losses),
        pts,
        oppPts,
        pointDiff: pts - oppPts,
        streakLabel: formatTeamStreak(currentStreak(filtered)),
        streakValue: (() => {
          const s = currentStreak(filtered);
          return s ? (s.type === "win" ? s.count : -s.count) : 0;
        })(),
        gameShare: safeDiv(filtered.length, sorted.length),
        remaining,
      };
    });
    const strengths = computeOpponentStrengthByTeam(teams, opponentsByTeam);
    const visible = built
      .map((r) => ({ ...r, opponentStrength: strengths.get(r.team.teamId) ?? null }))
      .filter((r) => !selectedTeamIds || selectedTeamIds.has(r.team.teamId));
    // 並び: 「条件なし」は順位表の全体順位と同じ並び（同率のタイブレークを順位表と揃える）。条件を付けたときは
    // 勝率→得失点差（同値は全体順位の順）。当てはまる試合が無いクラブは順位を付けず、末尾に全体順位の順でまとめる
    const played = visible.filter((r) => r.gamesPlayed > 0);
    const unplayed = visible.filter((r) => r.gamesPlayed === 0).sort((a, b) => a.team.rank - b.team.rank);
    played.sort(
      condition.kind === "all" && range.kind === "all"
        ? (a, b) => a.team.rank - b.team.rank
        : (a, b) => b.winPct - a.winPct || b.pointDiff - a.pointDiff || a.team.rank - b.team.rank,
    );
    return [
      ...played.map((r, i) => ({ ...r, rank: i + 1 as number | null })),
      ...unplayed.map((r) => ({ ...r, rank: null as number | null })),
    ];
  }, [
    teams,
    gameLogsByTeam,
    condition,
    season,
    opponentRecords,
    divisionHistory,
    backToBackStatus,
    upcomingInRange,
    teamIdByName,
    selectedTeamIds,
    league,
    opponentLatestWinRates,
    range,
  ]);

  // 相手の最新勝率の条件の残り試合数は、今の勝率で数えた参考値。表に出ているクラブに残り試合が1つも無いとき（終わったシーズンなど）は注記を出さない
  const showRemainingNote =
    condition.kind === "opponentLatestWinRate" &&
    !!upcomingInRange &&
    rows.some((r) => upcomingInRange.some((g) => g.homeTeamName === r.team.teamName || g.awayTeamName === r.team.teamName));

  // 「相手の勝率」の条件: 相手の消化試合数が下限に満たない時点の試合は数えない。対象の試合の数を表の上に出す
  // （クラブごとの試合を延べで数える。選んだクラブだけが対象）
  const opponentWinRateCoverage = useMemo(() => {
    if (condition.kind !== "opponentWinRate" || !gameLogsByTeam || !opponentRecords) return null;
    let total = 0;
    let counted = 0;
    for (const team of teams) {
      if (selectedTeamIds && !selectedTeamIds.has(team.teamId)) continue;
      const inRange = applySituationalRange(
        (gameLogsByTeam.get(team.teamId) ?? []).filter((g) => g.gameType === "regular").sort((a, b) => a.date.localeCompare(b.date) || a.scheduleKey.localeCompare(b.scheduleKey)),
        range,
      );
      for (const g of inRange) {
        if (g.gameType !== "regular") continue;
        total += 1;
        const rec = opponentRecords.get(g.scheduleKey)?.get(g.opponentTeamId);
        if (rec && rec.wins + rec.losses >= MIN_GAMES_FOR_OPPONENT_WIN_RATE) counted += 1;
      }
    }
    return { total, counted };
  }, [condition, gameLogsByTeam, opponentRecords, teams, selectedTeamIds, range]);

  // 各項目の上位3位（良い数値）のマスは緑、反対側の3位は赤。表に出ているクラブの中で、当てはまる試合があるクラブだけを比べる。
  // 色の濃さは順位で変える（1位＝いちばん濃い）。順位には付けない。負・失点は少ないほうが良い。試合数・試合割合・残り試合数は多いほうを緑
  // （外国籍人数別の「試合数」と同じ向き）。連勝/連敗は、連勝中の長いほうが緑・連敗中の長いほうが赤
  const tierRows = rows.filter((r) => r.gamesPlayed > 0);
  const classOf = (byIndex: Map<number, string>) => {
    const byTeam = new Map([...byIndex].map(([i, cls]) => [tierRows[i]!.team.teamId, cls] as const));
    return (r: ConditionalRow) => (r.gamesPlayed > 0 ? byTeam.get(r.team.teamId) : undefined);
  };
  const colorClass = (valueOf: (r: ConditionalRow) => number | undefined, better: BetterDirection) => classOf(tierClasses(tierRows, valueOf, better));
  const streakClass = classOf(
    new Map(isUniform(tierRows, (r) => r.streakValue) ? [] : [
      ...[...topThreeRanks(tierRows, (r) => (r.streakValue < 0 ? -r.streakValue : undefined), "high")].map(([i, rank]) => [i, bottomTierClass(rank)] as const),
      ...[...topThreeRanks(tierRows, (r) => (r.streakValue > 0 ? r.streakValue : undefined), "high")].map(([i, rank]) => [i, topTierClass(rank)] as const),
    ]),
  );
  const columns: Column<ConditionalRow>[] = [
    {
      key: "rank",
      label: "順位",
      sortValue: (r) => r.rank ?? Number.MAX_SAFE_INTEGER,
      format: (r) => (r.rank === null ? "-" : String(r.rank)),
    },
    {
      key: "team",
      label: "チーム",
      align: "left",
      sortValue: (r) => teamNameSortValue(r.team.teamId, r.team.teamName),
      render: (r) => (
        <span className="team-name-cell">
          <TeamLogo teamId={r.team.teamId} size={20} />
          <ResponsiveTeamName teamId={r.team.teamId} name={r.team.teamName} />
          <SaveTeamChip teamId={r.team.teamId} name={r.team.teamName} />
        </span>
      ),
    },
    { key: "g", label: "試合数", sortValue: (r) => r.gamesPlayed, format: (r) => String(r.gamesPlayed), cellClass: colorClass((r) => r.gamesPlayed, "high") },
    { key: "wins", label: "勝", sortValue: (r) => r.wins, format: (r) => String(r.wins), cellClass: colorClass((r) => r.wins, "high") },
    { key: "losses", label: "負", sortValue: (r) => r.losses, format: (r) => String(r.losses), higherIsBetter: false, cellClass: colorClass((r) => r.losses, "low") },
    {
      key: "winPct",
      label: "勝率",
      sortValue: (r) => (r.gamesPlayed === 0 ? -1 : r.winPct),
      format: (r) => (r.gamesPlayed === 0 ? "-" : formatWinPct(r.winPct)),
      cellClass: colorClass((r) => r.winPct, "high"),
    },
    { key: "pts", label: "得点", sortValue: (r) => r.pts, format: (r) => String(r.pts), cellClass: colorClass((r) => r.pts, "high") },
    { key: "oppPts", label: "失点", sortValue: (r) => r.oppPts, format: (r) => String(r.oppPts), higherIsBetter: false, cellClass: colorClass((r) => r.oppPts, "low") },
    { key: "pointDiff", label: "得失点差", sortValue: (r) => r.pointDiff, format: (r) => formatSigned(r.pointDiff, 0), cellClass: colorClass((r) => r.pointDiff, "high") },
    {
      key: "streak",
      label: "連勝/連敗",
      sortValue: (r) => r.wins - r.losses,
      format: (r) => r.streakLabel,
      cellClass: streakClass,
    },
    {
      key: "gameShare",
      label: "試合割合",
      sortValue: (r) => (r.gamesPlayed === 0 ? -1 : r.gameShare),
      format: (r) => (r.gamesPlayed === 0 ? "-" : formatPct(r.gameShare)),
      cellClass: colorClass((r) => r.gameShare, "high"),
    },
    {
      key: "remaining",
      label: "残り試合数",
      sortValue: (r) => r.remaining ?? -1,
      format: (r) => (r.remaining === null ? "-" : String(r.remaining)),
      cellClass: colorClass((r) => r.remaining ?? undefined, "high"),
    },
    // 順位表の「対戦相手の強さ」と同じ名前・書き方（値の右にリーグ内の順位）。色は低いほう（相手が弱め）が緑、高いほう（相手が強め）が赤。順位は相手が強い順。
    // 同じ表示値（小数第3位まで）は同じ色にする
    {
      key: "opponentStrength",
      label: "対戦相手の強さ",
      description: `選んだ条件の試合で対戦した相手の、${seasonRunning ? "今季の勝率の平均" : `${season}シーズンの最終の勝率の平均`}（同じ相手との試合は、その試合数だけ数える）。右の数字はリーグ内の順位（高い順）`,
      cellClass: colorClass((r) => (r.opponentStrength ? Number(r.opponentStrength.value.toFixed(3)) : undefined), "low"),
      // 当てはまる試合が無いクラブは、どちらの向きに並べても末尾
      sortValue: (r) => r.opponentStrength?.value ?? Number.NaN,
      render: (r) =>
        r.opponentStrength ? (
          <>
            {formatWinPct(r.opponentStrength.value)}
            <span className="opponent-strength-rank">{r.opponentStrength.rank}位</span>
          </>
        ) : (
          "-"
        ),
    },
  ];

  const clubGroups = divisionPresets(
    teamOptions.map((t) => t.teamId),
    (id) => divisionByTeamId.get(id),
    league,
  );
  const clubConditions =
    selectedTeamIds === null
      ? multiSelectLabels("対象クラブ", [], "全クラブ")
      : selectedTeamIds.size === 0
        ? ["対象クラブ: なし"]
        : clubSelectionLabels(
            "対象クラブ",
            [...selectedTeamIds],
            teamOptions.map((t) => ({ value: t.teamId, label: teamShortName(t.teamId, t.teamName) })),
            clubGroups.map((g) => ({ label: g.label, values: g.teamIds })),
          );
  const savedConditions = composeLabels(
    `${season}シーズン`,
    gameTypeLabels("regular", null),
    ...(range.kind === "all" ? [] : situationalFilterLabels(rangeFilter, { season })),
    clubConditions,
  );
  // 対象クラブがまとまりとちょうど同じときは、名前を見出しの頭に出して条件の行からは外す（ファイル名は savedConditions のまま）
  // 終わったシーズンは最終順位なので、見出しの名前からだけ「（現時点）」を外す（ボタンの名前・ファイル名は変えない）
  const headingZone = playoffZone && !seasonRunning ? { ...playoffZone, label: playoffZone.label.replace("（現時点）", "") } : playoffZone;
  const clubTitleLabel = selectedClubGroupTitle(selectedTeamIds, teams.length, clubGroups, headingZone);
  const headingConditions = clubTitleLabel ? savedConditions.filter((label) => !clubConditions.includes(label)) : savedConditions;

  if (gameLogsLoading || (range.kind === "half" && !range.byGame)) return <p className="loading">読み込み中...</p>;
  if (teams.length === 0) return <p className="empty-message">データがありません</p>;

  return (
    <div>
      <FilterBar axes={filterAxes} stateKey="standings:conditional" onClearAll={clearFilters} />
      {numberKind && (
        <p className="standings-number-condition">
          {numberKind === "count" ? "人数" : "点数"}：
          <NumberTextInput
            kind="count"
            aria-label={numberKind === "count" ? "人数" : "点数"}
            value={String(numbers[numberKind])}
            onCommit={(t) => {
              const n = Math.floor(Number(t));
              if (!Number.isFinite(n) || n < 0) return;
              setNumbers((prev) => ({ ...prev, [numberKind]: n }));
              setCondition((c) => (conditionNumberKind(c) === numberKind ? ({ ...c, n } as ConditionalCondition) : c));
            }}
            size={4}
          />{" "}
          {numberKind === "count" ? "人" : "点"}
        </p>
      )}

      <SavableBlock
        teamLabels
        extraControls={
          <SaveColumnChoice
            choices={columns.filter((c) => c.key !== "team").map((c) => ({ key: c.key, label: c.label }))}
            hidden={saveHiddenCols}
            onChange={setSaveHiddenCols}
          />
        }
        filename={buildExportFilename([`${season}シーズン`, conditionalStandingsTitle([condition]), ...savedConditions])}
        baseDate={{ kind: "season", season, gameType: "regular" }}
        className="export-target-standings"
      >
        <SaveColumnHide hidden={saveHiddenCols} />
        {/* 見出しは条件（単一軸）のみ。シーズン・対象試合・チーム絞り込みは条件行で補う（Batch 5、DESIGN.md 99章） */}
        <ConditionTitle
          title={conditionalStandingsTitle([condition])}
          classLabel={clubTitleLabel}
          exportScope={`${season}シーズン`}
          conditions={[...headingConditions, ...(sortText ? [sortText] : [])]}
          // 保存画像は見出しの1行目に季が出るので、条件の行からは外す
          exportOmitLabels={[`${season}シーズン`]}
        />
        {opponentWinRateCoverage && (
          <p className="standings-tab-note">
            相手が{MIN_GAMES_FOR_OPPONENT_WIN_RATE}試合以上を消化した時点の試合だけを数えます（対象 {opponentWinRateCoverage.counted}／
            {opponentWinRateCoverage.total}試合。クラブごとの試合を延べで数えています）。
          </p>
        )}
        {rows.length === 0 ? (
          <p className="empty-message">選択したチームがありません</p>
        ) : (
          <div className="table-scroll">
            <SortableTable
              statScope="team"
              columns={columns}
              rows={rows}
              rowKey={(r) => r.team.teamId}
              defaultSortKey="rank"
              defaultSortDir="asc"
              linkTo={(r) => `/teams/${r.team.teamId}`}
              rowAccentColor={(r) => teamColors?.[r.team.teamId]?.primary}
              onSortChange={(s) => setSortText(sortOrderLabel(s.label, s.dir === "desc"))}
            />
          </div>
        )}
        {showRemainingNote && (
          // 保存画像で「残り試合数」の列を外したときは、注記も画像に載せない
          <p className={`standings-tab-note${saveHiddenCols.includes("remaining") ? " export-hide" : ""}`}>
            ※ 残り試合数は、対戦相手の今の勝率で数えた参考値です。
          </p>
        )}
        {/* 天皇杯・オールスター・EASL の区切りをまたぐ区間は前後の区間と重なる（設計書523章） */}
        {condition.kind === "biweekPeriod" && biweekPeriods.some((p) => p.spansBreak) && (
          <p className="standings-tab-note conditional-biweek-note">
            バイウィークの区間のうち、天皇杯・オールスター・EASL の区切りをまたぐ区間（{biweekPeriods.filter((p) => p.spansBreak).map((p) => `「${p.label}」`).join("")}）は、前後の区間と重なります。区間ごとの勝敗を足しても、シーズン全体の勝敗にはなりません。
          </p>
        )}
      </SavableBlock>
      <GlossaryNote anchor={GLOSSARY_ANCHORS.conditionalStandings} label="条件別" />
    </div>
  );
}
