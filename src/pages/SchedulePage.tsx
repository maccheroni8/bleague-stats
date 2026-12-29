import { sortByTeamOrder } from "../lib/teamOrder";
import { teamNameSortValue } from "../lib/teamLabel";
import { PageTitleRow } from "../components/HeaderActions";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { postseasonLabel } from "../lib/postseasonLabels";
import { SeasonLink as Link } from "../components/SeasonLink";
import { TeamLogo } from "../components/TeamLogo";
import { usePageState, useSkipFirstEffectRun } from "../lib/pageStateCache";
import { ResponsiveTeamName } from "../components/ResponsiveTeamName";
import { FilterBar } from "../components/FilterBar";
import { usePlayoffZonePresets } from "../lib/playoffZone";
import { simpleSelectAxis, teamMultiAxis, type FilterAxis } from "../lib/filterAxes";
import { ConditionTitle } from "../components/ConditionTitle";
import { ExportImageButton } from "../components/ExportImageButton";
import { ExportTarget } from "../components/ExportTarget";
import { buildExportFilename, clubSelectionLabels, composeLabels, multiSelectLabels } from "../lib/conditionLabels";
import {
  SCHEDULE_PERIOD_MODE_LABELS,
  SCHEDULE_SAVE_MAX_DAYS,
  addDays,
  clampToDates,
  daysInclusive,
  schedulePeriod,
  schedulePeriodLabel,
  weeksCovering,
  type SchedulePeriodMode,
} from "../lib/schedulePeriod";
import { divisionPresets } from "../lib/divisionGroups";
import { fetchDivisionHistory, fetchGameAsStored, fetchGameSummaries, fetchSchedule, fetchTeamColors, fetchTeamHistory, fetchTeams } from "../lib/data";
import { replacementBadgeLabel, replacementGameOf, replacementGamesFor, type ReplacementKind } from "../lib/replacementGames";
import { teamColorsForSeason } from "../lib/teamSeasonColors";
import { teamDivisionForSeason } from "../../scripts/lib/divisions";
import { useJsonData } from "../lib/useJsonData";
import { useLeague } from "../lib/league";
import { formatDateHeading } from "../lib/format";
import { teamShortName } from "../../shared/teamNames";
import type { GameSummary, GameType, StoredGame, TeamColors, UpcomingGameEntry } from "../../shared/types";
import type { CancelledGameEntry } from "../../shared/scheduleCancelled";
import type { ResultOnlyGameEntry, ResultOnlyReason } from "../../shared/resultOnlyGames";
import { resultOnlyReasonLabel } from "../lib/resultOnlyGames";
import { useSearchParams } from "react-router-dom";
import { currentSeason } from "../lib/season";
import type { CalendarClub, CalendarGame } from "../../shared/annualSchedule";
import { cupGameUrl, cupRoundText, easlGameUrl, fetchCalendar } from "../lib/easlCalendar";
import { CupClubName, CupLogo, EaslClubName, EaslLogo } from "../components/EaslLogo";
import { SortTh } from "../components/SortTh";
import { sortRowsBy, useTableSort, type SortValue, type TableSort } from "../lib/useTableSort";

type ScheduleStatus = "final" | "live" | "upcoming" | "cancelled";
type ScheduleView = "list" | "calendar";
type ScheduleStatusFilter = "all" | "upcoming" | "finished";
/** 大会の絞り込み: B.LEAGUE の試合だけ／EASL（東アジアスーパーリーグ）の試合だけ／天皇杯の試合だけ */
type ScheduleCompetitionFilter = "all" | "league" | "easl" | "cup";

interface ScheduleRow {
  scheduleKey: string;
  date: string;
  homeTeamId?: string;
  homeTeamName: string;
  awayTeamId?: string;
  awayTeamName: string;
  status: ScheduleStatus;
  homeScore?: number;
  awayScore?: number;
  venue?: string;
  gameType?: GameType;
  /** 結果だけの試合（ボックススコアが公式に無い試合・不戦勝）。得点は出すが試合詳細へはリンクしない（試合の記録が無い） */
  resultOnly?: ResultOnlyReason;
  /** ティップオフ時刻（日本時間、例 "19:05"）。開催予定の試合は公式の日程に時刻が載っている試合だけ持つ
   *  （取り込みの判定で使う仮の時刻＝未定を13:00とみなすもの、は入れない）。試合中・終了した試合は生データの時刻。
   *  画面に出すのは開催予定の試合だけ */
  tipoffTime?: string;
  /** 1日の中の並び順に使う時刻。試合の状態（予定・試合中・終了）で決め方を変えない:
   *  試合ごとの時刻（games-summary の tipoffTime、開催予定は日程の時刻）→無ければ schedule.json の tipoffTimes（取り込み後も残す日程の時刻） */
  sortTime?: string;
  /** EASL の試合（日程タブに並べるだけ。B.LEAGUE の成績・順位・ランキング・図解には入らない。試合詳細は作らず公式のページを新しいタブで開く） */
  easl?: { url: string; homeClub: CalendarClub; awayClub: CalendarClub };
  /** 天皇杯の試合（EASL と同じ扱い。日程タブに並べるだけで、成績・順位・ランキング・図解には入らない。公式サイトの試合ページを新しいタブで開く）。projected＝勝ち上がった場合の予定 */
  cup?: { url: string; homeClub: CalendarClub; awayClub: CalendarClub; round: string; projected: boolean };
  /** 入替戦（成績・順位・ランキングには入らない。日程と試合詳細だけ。src/lib/replacementGames.ts） */
  replacement?: ReplacementKind;
}

function rowCompetition(r: ScheduleRow): "league" | "easl" | "cup" {
  return r.easl ? "easl" : r.cup ? "cup" : "league";
}

/** 生データの時刻（GameDateTime）を日本時間の「HH:MM」に */
function tipoffJst(value: string | undefined): string | undefined {
  if (!value || !/^\d+$/.test(value)) return undefined;
  return new Date(Number(value) * 1000 + 9 * 3600 * 1000).toISOString().slice(11, 16);
}

/** 入替戦の生データを日程の行にする（DESIGN.md 506-10章） */
function replacementRows(season: string, games: StoredGame[]): ScheduleRow[] {
  return games.flatMap((g) => {
    const entry = replacementGameOf(season, g.scheduleKey);
    if (!entry) return [];
    const tipoffTime = tipoffJst(g.raw.Game.GameDateTime);
    return [{
      scheduleKey: g.scheduleKey,
      date: g.date,
      homeTeamId: g.homeTeam.id,
      homeTeamName: g.homeTeam.name,
      awayTeamId: g.awayTeam.id,
      awayTeamName: g.awayTeam.name,
      status: "final" as const,
      homeScore: g.homeScore,
      awayScore: g.awayScore,
      venue: g.raw.Game.StadiumNameJ || undefined,
      tipoffTime,
      sortTime: tipoffTime,
      replacement: entry.kind,
    }];
  });
}

/** EASL の試合を日程の行にする。日本のクラブが今のリーグ（teamIds）に入っている試合だけ */
function easlRows(games: CalendarGame[], teamIds: Set<string>): ScheduleRow[] {
  return games
    .filter((g) => g.competition === "easl" && [g.home.id, g.away.id].some((id) => id && teamIds.has(id)))
    .map((g) => ({
      scheduleKey: g.id,
      date: g.date,
      homeTeamId: g.home.id,
      homeTeamName: g.home.name,
      awayTeamId: g.away.id,
      awayTeamName: g.away.name,
      status: g.status,
      homeScore: g.homeScore,
      awayScore: g.awayScore,
      venue: g.venue,
      tipoffTime: g.tipoff,
      sortTime: g.tipoff,
      easl: { url: easlGameUrl(g), homeClub: g.home, awayClub: g.away },
    }));
}

/** 天皇杯の試合を日程の行にする。B.PREMIER／B.ONE のクラブが今のリーグ（teamIds）に入っている試合だけ（勝ち上がった場合の予定を含む） */
function cupRows(games: CalendarGame[], teamIds: Set<string>): ScheduleRow[] {
  return games
    .filter((g) => g.competition === "cup" && [g.home.id, g.away.id].some((id) => id && teamIds.has(id)))
    .map((g) => ({
      scheduleKey: g.id,
      date: g.date,
      homeTeamId: g.home.id,
      homeTeamName: g.home.name,
      awayTeamId: g.away.id,
      awayTeamName: g.away.name,
      status: g.status,
      homeScore: g.homeScore,
      awayScore: g.awayScore,
      venue: g.venue,
      tipoffTime: g.tipoff,
      sortTime: g.tipoff,
      cup: { url: cupGameUrl(g), homeClub: g.home, awayClub: g.away, round: g.round ?? "", projected: !!g.projected },
    }));
}

/**
 * games-summary.json（生データが揃っている試合）とschedule.jsonのupcomingGames（開催予定）を
 * 1つの日程一覧にまとめる。両方に載ることは無い前提（開催予定は生データが揃った時点で
 * scrape-schedule.tsのresolveUpcomingGamesが自然に除外する）だが、念のためscheduleKeyで重複除去する。
 * upcomingGamesはteamIdを持たないため、teamIdByNameで補う（チームカラー適用に使う）
 */
function toRows(
  summaries: GameSummary[],
  upcoming: UpcomingGameEntry[],
  teamIdByName: Map<string, string>,
  scheduleTipoffTimes: Record<string, string>,
  cancelled: CancelledGameEntry[] = [],
  resultOnly: ResultOnlyGameEntry[] = [],
  easl: ScheduleRow[] = [],
): ScheduleRow[] {
  const summaryKeys = new Set(summaries.map((g) => g.scheduleKey));
  const finishedRows: ScheduleRow[] = summaries.map((g) => ({
    scheduleKey: g.scheduleKey,
    date: g.date,
    homeTeamId: g.homeTeamId,
    homeTeamName: g.homeTeamName,
    awayTeamId: g.awayTeamId,
    awayTeamName: g.awayTeamName,
    status: g.gameEndedFlg ? "final" : "live",
    homeScore: g.homeScore,
    awayScore: g.awayScore,
    venue: g.venue,
    gameType: g.gameType,
    tipoffTime: g.tipoffTime,
    sortTime: g.tipoffTime ?? scheduleTipoffTimes[g.scheduleKey],
  }));
  const upcomingRows: ScheduleRow[] = upcoming
    .filter((g) => !summaryKeys.has(g.scheduleKey))
    .map((g) => ({
      scheduleKey: g.scheduleKey,
      date: g.date,
      homeTeamId: teamIdByName.get(g.homeTeamName),
      homeTeamName: g.homeTeamName,
      awayTeamId: teamIdByName.get(g.awayTeamName),
      awayTeamName: g.awayTeamName,
      status: "upcoming",
      venue: g.venue,
      tipoffTime: g.tipoffTime,
      sortTime: g.tipoffTime ?? scheduleTipoffTimes[g.scheduleKey],
    }));
  // 中止になった試合（公式の日程で「試合中止」のカード。DESIGN.md 227章）。元の日付の行に「中止」で残す（リンクなし）
  const resultOnlyKeys = new Set(resultOnly.map((g) => g.scheduleKey));
  const cancelledRows: ScheduleRow[] = cancelled
    .filter((g) => !summaryKeys.has(g.scheduleKey) && !resultOnlyKeys.has(g.scheduleKey))
    .map((g) => ({
      scheduleKey: g.scheduleKey,
      date: g.date,
      homeTeamId: teamIdByName.get(g.homeTeamName),
      homeTeamName: g.homeTeamName,
      awayTeamId: teamIdByName.get(g.awayTeamName),
      awayTeamName: g.awayTeamName,
      status: "cancelled",
      venue: g.venue,
      tipoffTime: g.tipoffTime,
      sortTime: g.tipoffTime ?? scheduleTipoffTimes[g.scheduleKey],
    }));
  // 結果だけの試合（DESIGN.md 228章）。終了した試合として得点を出す（リンクなし。試合の記録＝ボックススコアが無い）
  const resultOnlyRows: ScheduleRow[] = resultOnly
    .filter((g) => !summaryKeys.has(g.scheduleKey))
    .map((g) => ({
      scheduleKey: g.scheduleKey,
      date: g.date,
      homeTeamId: g.homeTeamId,
      homeTeamName: g.homeTeamName,
      awayTeamId: g.awayTeamId,
      awayTeamName: g.awayTeamName,
      status: "final",
      homeScore: g.homeScore,
      awayScore: g.awayScore,
      venue: g.venue,
      gameType: g.gameType,
      resultOnly: g.reason,
      tipoffTime: g.tipoffTime,
      sortTime: g.tipoffTime ?? scheduleTipoffTimes[g.scheduleKey],
    }));
  // 1日の中はティップオフ時刻の早い順（試合中・終了した試合も同じ）。同じ時刻は従来どおりScheduleKey順、時刻の無い試合はその日の最後
  return [...finishedRows, ...resultOnlyRows, ...upcomingRows, ...cancelledRows, ...easl].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.sortTime ?? "99:99").localeCompare(b.sortTime ?? "99:99") ||
      a.scheduleKey.localeCompare(b.scheduleKey),
  );
}

function groupByDate(rows: ScheduleRow[]): [string, ScheduleRow[]][] {
  const map = new Map<string, ScheduleRow[]>();
  for (const row of rows) {
    const list = map.get(row.date) ?? [];
    list.push(row);
    map.set(row.date, list);
  }
  return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}

function monthKeyOf(date: string): string {
  return date.slice(0, 7);
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split("-");
  return `${y}年${Number(m)}月`;
}

function addMonthsToKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split("-").map(Number) as [number, number];
  const total = y * 12 + (m - 1) + delta;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return `${ny}-${String(nm).padStart(2, "0")}`;
}

/** 開催予定日データが無いシーズンでも壊れないよう、フォールバックはJST基準の今日の月にする */
/** 日本時間の今日（YYYY-MM-DD） */
function todayJst(): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(new Date());
}

/** 「今日」ボタンの行き先: 今日に試合があれば今日、無ければ次の試合日。今日より後に試合が無ければ最後の試合日 */
function todayJumpTarget(rows: ScheduleRow[]): string | null {
  const today = todayJst();
  // 中止の試合だけの日は、試合がある日として数えない
  const dates = [...new Set(rows.filter((r) => r.status !== "cancelled").map((r) => r.date))].sort();
  return dates.find((d) => d >= today) ?? dates[dates.length - 1] ?? null;
}

/** カレンダーの初期の月。過去のシーズンは「実際に試合があった最後の月」（中止の試合だけがある月は選ばない。2019-20なら2020年3月） */
function defaultCalendarMonth(allRows: ScheduleRow[]): string {
  const today = todayJst();
  if (allRows.length === 0) return monthKeyOf(today);
  const played = allRows.filter((r) => r.status !== "cancelled");
  const rows = played.length > 0 ? played : allRows;
  const dates = rows.map((r) => r.date).sort();
  const min = dates[0]!;
  const max = dates[dates.length - 1]!;
  if (today < min) return monthKeyOf(min);
  if (today > max) return monthKeyOf(max);
  return monthKeyOf(today);
}

interface CalendarCell {
  date: string;
  day: number;
  inMonth: boolean;
}

/** 月曜始まりのカレンダー格子（週数は月によって可変）をUTC基準の日付計算で組み立てる */
function buildMonthGrid(monthKey: string): CalendarCell[][] {
  const [y, m] = monthKey.split("-").map(Number) as [number, number];
  const firstOfMonth = new Date(Date.UTC(y, m - 1, 1));
  const firstWeekday = firstOfMonth.getUTCDay();
  const mondayOffset = (firstWeekday + 6) % 7;
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const totalDays = mondayOffset + daysInMonth;
  const weekCount = Math.ceil(totalDays / 7);

  const weeks: CalendarCell[][] = [];
  let cursor = new Date(Date.UTC(y, m - 1, 1 - mondayOffset));
  for (let w = 0; w < weekCount; w++) {
    const week: CalendarCell[] = [];
    for (let d = 0; d < 7; d++) {
      week.push({
        date: cursor.toISOString().slice(0, 10),
        day: cursor.getUTCDate(),
        inMonth: cursor.getUTCFullYear() === y && cursor.getUTCMonth() === m - 1,
      });
      cursor = new Date(cursor.getTime() + 86_400_000);
    }
    weeks.push(week);
  }
  return weeks;
}

const WEEKDAY_LABELS = ["月", "火", "水", "木", "金", "土", "日"];

/**
 * 開いたときに今日の位置へ移ったシーズン・表示の組（`シーズン:表示`）。ページを開くたびに1回だけ移り、
 * 試合詳細などからブラウザバックで戻ったとき（直前の表示・月を復元する）は、もう一度移らない。
 * タブを開いている間だけ有効（リロードで消える）
 */
const autoPositionedViews = new Set<string>();

export function SchedulePage({ season }: { season: string }) {
  const league = useLeague();
  const {
    data: summaries,
    loading: summariesLoading,
    error,
  } = useJsonData(() => fetchGameSummaries(season, league), [season, league]);
  // schedule.jsonの取得に失敗しても開催予定が出ないだけで日程ページ自体は表示できるようにする
  const { data: schedule, loading: scheduleLoading } = useJsonData(() => fetchSchedule(season, league), [season, league]);
  const { data: teams } = useJsonData(() => fetchTeams(season, league), [season, league]);
  const { data: currentTeamColors } = useJsonData(() => fetchTeamColors(), []);
  // そのシーズンのチームカラー（シーズンで変わる色を重ねる。teamSeasonColors.ts）
  const teamColors = teamColorsForSeason(currentTeamColors, season);
  const [jumpDate, setJumpDate] = useState("");
  const saveFrameRef = useRef<HTMLDivElement>(null);
  // 日ごとの表の並び（どの日の見出しを押しても、全部の日の表を同じ並びにする。並べ替えるのは同じ日の中だけ）
  const dayTableSort = useTableSort();
  const [, setSearchParams] = useSearchParams();
  // 「今日」ボタン（2026-09-26）: 過去のシーズンを表示中なら今のシーズンに切り替え、データが読み込まれてから移る。
  // 表示（リスト/カレンダー）はシーズンごとに記憶しているため、押したときの表示を持ち越す
  const [pendingToday, setPendingToday] = useState<{ season: string; view: ScheduleView } | null>(null);
  // 表示切り替え・クラブ絞り込み・カレンダーの月・ステータス絞り込みは、試合詳細などへ移動してブラウザバックで戻ったときに
  // 直前の状態を復元する（usePageState。個人詳細・チーム詳細・ランキングと同じ仕組み。キーはシーズンごと）
  const pk = (field: string) => `schedule:${season}:${field}`;
  // 開いたときはカレンダー（502章）。リストを選んだあとは、ブラウザバックで戻ったときもリストのまま（usePageState）
  const [view, setView] = usePageState<ScheduleView>(pk("view"), "calendar");
  // null = 全チーム選択（絞り込みなし）。個別に外したチームだけをSetで管理する
  const [selectedTeamIds, setSelectedTeamIds] = usePageState<Set<string> | null>(pk("selectedTeamIds"), null);
  const [calendarMonth, setCalendarMonth] = usePageState<string | null>(pk("calendarMonth"), null);
  // リスト表示のみに適用する試合ステータスの絞り込み（カレンダー表示は月単位のため対象外）
  const [statusFilter, setStatusFilter] = usePageState<ScheduleStatusFilter>(pk("statusFilter"), "all");
  // 大会の絞り込み（EASL の試合の有無）。リスト・カレンダーの両方に効く
  const [competitionFilter, setCompetitionFilter] = usePageState<ScheduleCompetitionFilter>(pk("competitionFilter"), "all");
  // 画像として保存する期間（設計書399章）。null＝表示に合わせた初期値（リスト＝今日を含む週、カレンダー＝表示中の月）
  const [saveMode, setSaveMode] = useState<SchedulePeriodMode | null>(null);
  const [saveDate, setSaveDate] = useState<string | null>(null);
  const [saveFrom, setSaveFrom] = useState("");
  const [saveTo, setSaveTo] = useState("");

  // シーズンが変わったらチームフィルタ・カレンダー月・ステータス絞り込みの選択状態をリセットする
  // （前シーズンのチーム構成・月範囲・絞り込み条件は引き継がない）。初回マウント時は、usePageStateで復元した値を
  // 上書きしないようスキップする（src/lib/pageStateCache.ts参照）
  const skipFirstSeasonReset = useSkipFirstEffectRun(season);
  useEffect(() => {
    if (skipFirstSeasonReset()) return;
    setSelectedTeamIds(null);
    setCalendarMonth(null);
    setStatusFilter("all");
    setCompetitionFilter("all");
    setSaveMode(null);
    setSaveDate(null);
    setSaveFrom("");
    setSaveTo("");
  }, [season]);

  // 開催前のシーズンは teams.json に試合をしたクラブしか無いため、前シーズンのクラブ一覧と改称の履歴（team-history.json）で
  // 名前→TeamIDを補う（開催予定の試合にもロゴ・チームカラー・略称を出すため）
  const prevSeason = `${Number(season.slice(0, 4)) - 1}-${season.slice(2, 4)}`;
  const { data: prevTeams } = useJsonData(
    () => (season > "2016-17" ? fetchTeams(prevSeason, league).catch(() => []) : Promise.resolve([])),
    [season, prevSeason, league],
  );
  const { data: teamHistory } = useJsonData(() => fetchTeamHistory().catch(() => []), []);
  // クラブの複数選択の「◯地区を選択」ボタン用（そのシーズンの地区構成）
  const { data: divisionHistory } = useJsonData(() => fetchDivisionHistory().catch(() => null), []);
  const playoffZonePresets = usePlayoffZonePresets(season, league);
  const teamIdByName = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of prevTeams ?? []) map.set(t.teamName, t.teamId);
    for (const h of teamHistory ?? []) for (const n of h.names) map.set(n.name, h.teamId);
    for (const t of teams ?? []) map.set(t.teamName, t.teamId);
    return map;
  }, [teams, prevTeams, teamHistory]);
  // EASL の試合（年間スケジュールと同じ大会日程。読み込めなくても B.LEAGUE の日程は出す）
  const { data: calendar } = useJsonData(() => fetchCalendar().catch(() => null), []);
  const easl = useMemo(() => {
    const ids = new Set([...(teams ?? []), ...(prevTeams ?? [])].map((t) => t.teamId));
    return easlRows(calendar?.seasons[season]?.games ?? [], ids);
  }, [calendar, season, teams, prevTeams]);
  const cup = useMemo(() => {
    const ids = new Set([...(teams ?? []), ...(prevTeams ?? [])].map((t) => t.teamId));
    return cupRows(calendar?.seasons[season]?.games ?? [], ids);
  }, [calendar, season, teams, prevTeams]);
  // 入替戦（その季・そのリーグに出すものがあるときだけ、1〜2試合の生データを読む）
  const { data: replacementGames } = useJsonData(
    () => Promise.all(replacementGamesFor(season, league).map((g) => fetchGameAsStored(season, g.scheduleKey, league))).catch(() => [] as StoredGame[]),
    [season, league],
  );
  const replacement = useMemo(() => replacementRows(season, replacementGames ?? []), [season, replacementGames]);
  const rows = useMemo(
    () =>
      summaries
        ? toRows(
            summaries,
            schedule?.upcomingGames ?? [],
            teamIdByName,
            schedule?.tipoffTimes ?? {},
            schedule?.cancelledGames ?? [],
            schedule?.resultOnlyGames ?? [],
            [...easl, ...cup, ...replacement],
          )
        : [],
    [summaries, schedule, teamIdByName, easl, cup, replacement],
  );

  const teamOptions = useMemo(
    () =>
      sortByTeamOrder(
        (teams ?? []).map((t) => ({ teamId: t.teamId, teamName: t.teamName })),
        (t) => t.teamId,
        season,
      ),
    [teams, season],
  );

  const filteredRows = useMemo(() => {
    const byCompetition = competitionFilter === "all" ? rows : rows.filter((r) => rowCompetition(r) === competitionFilter);
    if (selectedTeamIds === null) return byCompetition;
    return byCompetition.filter(
      (r) => (r.homeTeamId && selectedTeamIds.has(r.homeTeamId)) || (r.awayTeamId && selectedTeamIds.has(r.awayTeamId)),
    );
  }, [rows, selectedTeamIds, competitionFilter]);

  // ステータス絞り込みはリスト表示のみに適用する（カレンダー表示はfilteredRowsをそのまま使う）。
  // 進行中（live）の試合はまだ結果が確定していないため「今後の試合」側に含める
  const listRows = useMemo(() => {
    if (statusFilter === "all") return filteredRows;
    if (statusFilter === "upcoming") return filteredRows.filter((r) => r.status === "upcoming" || r.status === "live");
    return filteredRows.filter((r) => r.status === "final");
  }, [filteredRows, statusFilter]);

  const groups = useMemo(() => groupByDate(listRows), [listRows]);

  const months = useMemo(() => [...new Set(listRows.map((r) => monthKeyOf(r.date)))].sort(), [listRows]);
  const firstDateOfMonth = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of listRows) {
      const mk = monthKeyOf(row.date);
      if (!map.has(mk)) map.set(mk, row.date);
    }
    return map;
  }, [listRows]);

  const defaultMonth = useMemo(() => defaultCalendarMonth(rows), [rows]);
  const effectiveMonth = calendarMonth ?? defaultMonth;

  // 画像として保存する期間。窓の中で選ぶ。保存画像の枠（下の SaveFrame）が、この期間の試合だけを持つ
  const gameDateRange = useMemo(() => {
    const dates = rows.filter((r) => r.status !== "cancelled").map((r) => r.date).sort();
    return { first: dates[0], last: dates[dates.length - 1] };
  }, [rows]);
  const effectiveSaveMode: SchedulePeriodMode = saveMode ?? (view === "calendar" ? "month" : "week");
  const effectiveSaveDate = saveDate ?? (view === "calendar" ? `${effectiveMonth}-01` : clampToDates(todayJst(), gameDateRange.first, gameDateRange.last));
  const savePeriod = schedulePeriod(effectiveSaveMode, effectiveSaveDate, saveFrom || effectiveSaveDate, saveTo || addDays(effectiveSaveDate, 6));
  const saveMaxDays = SCHEDULE_SAVE_MAX_DAYS[view === "calendar" ? "calendar" : "list"];
  const saveDays = daysInclusive(savePeriod.from, savePeriod.to);
  const saveTooLong = saveDays > saveMaxDays;
  const saveRows = useMemo(() => {
    if (saveTooLong) return [];
    const source = view === "calendar" ? filteredRows : listRows;
    return source.filter((r) => r.date >= savePeriod.from && r.date <= savePeriod.to);
  }, [saveTooLong, view, filteredRows, listRows, savePeriod.from, savePeriod.to]);

  const jumpToToday = (targetView: ScheduleView) => {
    // カレンダーは、今日がシーズンの日程の範囲にあれば今日のマス（試合が無い日でも今日の月を開く。502章）
    const today = todayJst();
    const { first, last } = gameDateRange;
    const inSeason = first !== undefined && last !== undefined && today >= first && today <= last;
    const target = targetView === "calendar" && inSeason ? today : todayJumpTarget(targetView === "list" ? listRows : filteredRows);
    if (!target) return;
    if (targetView === "list") {
      setJumpDate(target);
      requestAnimationFrame(() => document.getElementById(target)?.scrollIntoView({ behavior: "auto", block: "start" }));
    } else {
      setCalendarMonth(monthKeyOf(target));
      requestAnimationFrame(() =>
        document.getElementById(`calendar-${target}`)?.scrollIntoView({ behavior: "auto", block: "center", inline: "center" }),
      );
    }
  };
  const handleToday = () => {
    const now = currentSeason();
    if (season === now) {
      jumpToToday(view);
      return;
    }
    setPendingToday({ season: now, view });
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("season", now);
      return next;
    });
  };
  const seasonDataReady = !summariesLoading && !scheduleLoading && schedule?.season === season;
  useEffect(() => {
    if (!pendingToday || pendingToday.season !== season || !seasonDataReady) return;
    setPendingToday(null);
    setView(pendingToday.view);
    jumpToToday(pendingToday.view);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingToday, season, seasonDataReady]);

  // 開いたとき（今のシーズン）は、今日の日付の位置を表示する。今日に試合が無ければ次に試合がある日（リスト・カレンダーとも。
  // 「今日」ボタンと同じ行き先）。過去のシーズンは今日の位置が無いので先頭のまま。表示の切り替えでも、その表示で最初の1回だけ移る
  useEffect(() => {
    if (!seasonDataReady || rows.length === 0 || season !== currentSeason()) return;
    const key = `${league}:${season}:${view}`;
    if (autoPositionedViews.has(key)) return;
    autoPositionedViews.add(key);
    jumpToToday(view);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seasonDataReady, season, view, rows.length, league]);

  // 読み込み中・エラーの早期リターンも v2 の範囲に入れる
  const v2 = (node: ReactNode) => (
    <div className="schedule-page" data-design="v2">
      {node}
    </div>
  );
  if (summariesLoading || scheduleLoading) return v2(<p className="loading">読み込み中...</p>);
  if (error) return v2(<p className="error-message">{error}</p>);
  if (rows.length === 0) return v2(<p className="empty-message">日程データがありません</p>);

  const handleDateJump = (value: string) => {
    setJumpDate(value);
    document.getElementById(value)?.scrollIntoView({ behavior: "auto", block: "start" });
  };

  const handleMonthJump = (monthKey: string) => {
    const date = firstDateOfMonth.get(monthKey);
    if (date) document.getElementById(date)?.scrollIntoView({ behavior: "auto", block: "start" });
  };

  // 表示中の日程に効いている条件（Batch 5、DESIGN.md 99章）。ステータス絞り込みはリスト表示のみ、
  // 表示月はカレンダー表示のみに効く。日程には確定済み・予定・進行中の全試合（レギュラー+プレーオフ）が入る
  const clubOptionList = teamOptions.map((t) => ({ value: t.teamId, label: teamShortName(t.teamId, t.teamName) }));
  const clubDivisionGroups = divisionPresets(
    teamOptions.map((t) => t.teamId),
    (id) => teamDivisionForSeason(divisionHistory, id, season, league),
    league,
  ).map((g) => ({ label: g.label, values: g.teamIds }));
  const scheduleClubLabels =
    selectedTeamIds === null
      ? multiSelectLabels("対象クラブ", [], "全クラブ")
      : selectedTeamIds.size === 0
        ? ["対象クラブ: なし"]
        : clubSelectionLabels("対象クラブ", [...selectedTeamIds], clubOptionList, clubDivisionGroups);
  const scheduleConditions = composeLabels(
    view === "list" ? "リスト表示" : "カレンダー表示",
    view === "list" ? { all: "全試合", upcoming: "今後の試合", finished: "終了した試合" }[statusFilter] : formatMonthLabel(effectiveMonth),
    `レギュラー+${postseasonLabel(season)}`,
    competitionFilter === "league" ? "B.LEAGUEのみ" : competitionFilter === "easl" ? "EASLのみ" : competitionFilter === "cup" ? "天皇杯のみ" : easl.length > 0 || cup.length > 0 ? `${[easl.length > 0 ? "EASL" : "", cup.length > 0 ? "天皇杯" : ""].filter(Boolean).join("・")}を含む` : null,
    scheduleClubLabels,
  );

  // フィルタバー（DESIGN.md 105章 B6）。リスト/カレンダーの切替は表示切替のまま。ステータスはリスト表示のみに効く
  const filterAxes: FilterAxis[] = [
    ...(view === "list"
      ? [
          simpleSelectAxis({
            id: "status",
            label: "ステータス",
            options: [
              { value: "all", label: "すべて" },
              { value: "upcoming", label: "今後の試合" },
              { value: "finished", label: "終了した試合" },
            ],
            value: statusFilter,
            onChange: (v) => setStatusFilter(v as ScheduleStatusFilter),
          }),
        ]
      : []),
    ...(easl.length > 0 || cup.length > 0
      ? [
          simpleSelectAxis({
            id: "competition",
            label: "大会",
            options: [
              { value: "all", label: `すべて（${[easl.length > 0 ? "EASL" : "", cup.length > 0 ? "天皇杯" : ""].filter(Boolean).join("・")}を含む）` },
              { value: "league", label: "B.LEAGUEのみ" },
              ...(easl.length > 0 ? [{ value: "easl", label: "EASLのみ" }] : []),
              ...(cup.length > 0 ? [{ value: "cup", label: "天皇杯のみ" }] : []),
            ],
            value: competitionFilter,
            onChange: (v) => setCompetitionFilter(v as ScheduleCompetitionFilter),
          }),
        ]
      : []),
    teamMultiAxis({
      season,
      options: teamOptions,
      selected: selectedTeamIds,
      onChange: setSelectedTeamIds,
      divisionOf: (id) => teamDivisionForSeason(divisionHistory, id, season, league),
      league,
      presets: playoffZonePresets,
    }),
  ];
  const clearFilters = () => {
    setStatusFilter("all");
    setCompetitionFilter("all");
    setSelectedTeamIds(null);
  };

  const saveConditions = composeLabels(
    schedulePeriodLabel(savePeriod),
    view === "list" && statusFilter !== "all" ? { upcoming: "今後の試合", finished: "終了した試合", all: "" }[statusFilter] : null,
    competitionFilter === "league" ? "B.LEAGUEのみ" : competitionFilter === "easl" ? "EASLのみ" : competitionFilter === "cup" ? "天皇杯のみ" : null,
    selectedTeamIds === null ? null : scheduleClubLabels,
  );
  const saveDisabledReason = saveTooLong
    ? `画像として保存できるのは${saveMaxDays}日分までです（いまは${saveDays}日分）。期間を短くしてください${view === "list" ? "。1か月ぶんを1枚にしたいときはカレンダー表示から保存できます" : ""}`
    : saveRows.length === 0
      ? "この期間に当てはまる試合がありません"
      : undefined;
  const saveOptions = (
    <>
      <span className="export-option-group" role="group" aria-label="保存する期間の選び方">
        <span className="export-option-label">期間</span>
        {(Object.keys(SCHEDULE_PERIOD_MODE_LABELS) as SchedulePeriodMode[]).map((m) => (
          <button
            type="button"
            key={m}
            className={effectiveSaveMode === m ? "active" : ""}
            onClick={() => {
              if (m === "custom") {
                setSaveFrom(savePeriod.from);
                setSaveTo(savePeriod.to);
              }
              setSaveMode(m);
            }}
          >
            {SCHEDULE_PERIOD_MODE_LABELS[m]}
          </button>
        ))}
      </span>
      {effectiveSaveMode === "custom" ? (
        <span className="schedule-save-dates">
          <label>
            開始日 <input type="date" value={saveFrom || effectiveSaveDate} onChange={(e) => e.target.value && setSaveFrom(e.target.value)} />
          </label>
          <label>
            終了日 <input type="date" value={saveTo || addDays(effectiveSaveDate, 6)} onChange={(e) => e.target.value && setSaveTo(e.target.value)} />
          </label>
        </span>
      ) : (
        <span className="schedule-save-dates">
          <label>
            {effectiveSaveMode === "day" ? "日付" : effectiveSaveMode === "week" ? "この日を含む週" : "この日を含む月"}{" "}
            <input type="date" value={effectiveSaveDate} onChange={(e) => e.target.value && setSaveDate(e.target.value)} />
          </label>
        </span>
      )}
      <span className="schedule-save-range">{schedulePeriodLabel(savePeriod).replace("期間: ", "")}（{saveDays}日間・{saveRows.length}試合）</span>
    </>
  );
  const saveGroups = groupByDate(saveRows);
  const saveWeeks = weeksCovering(savePeriod);
  const saveGamesByDate = new Map(saveGroups);

  return (
    <div className="schedule-page" data-design="v2">
      <PageTitleRow subtitle={`${season}シーズン`}>日程</PageTitleRow>

      <div className="schedule-toolbar">
        <button type="button" className="schedule-today-button" onClick={handleToday}>
          今日
        </button>
        <div className="mode-toggle">
          <button type="button" className={view === "list" ? "active" : ""} onClick={() => setView("list")}>
            リスト表示
          </button>
          <button type="button" className={view === "calendar" ? "active" : ""} onClick={() => setView("calendar")}>
            カレンダー表示
          </button>
        </div>
        <ExportImageButton
          targetRef={saveFrameRef}
          filename={buildExportFilename([`${season}シーズン`, "日程", view === "calendar" ? "カレンダー" : "リスト", schedulePeriodLabel(savePeriod).replaceAll("/", "-")])}
          baseDate={{ kind: "season", season, gameType: "both" }}
          options={saveOptions}
          disabledReason={saveDisabledReason}
        />
      </div>

      <FilterBar axes={filterAxes} stateKey="schedule" onClearAll={clearFilters} />

      <ConditionTitle title={`${season}シーズン 日程`} conditions={scheduleConditions} />

      {view === "list" ? (
        listRows.length === 0 ? (
          <p className="empty-message">
            {filteredRows.length === 0 ? "選択したクラブの試合がありません" : "該当する試合がありません"}
          </p>
        ) : (
          <>
          <div className="schedule-jump-controls">
            <label>
              日付でジャンプ: <input type="date" value={jumpDate} onChange={(e) => handleDateJump(e.target.value)} />
            </label>
            <label>
              月でジャンプ:{" "}
              <select defaultValue="" onChange={(e) => e.target.value && handleMonthJump(e.target.value)}>
                <option value="" disabled>
                  選択してください
                </option>
                {months.map((mk) => (
                  <option key={mk} value={mk}>
                    {formatMonthLabel(mk)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {groups.map(([date, gamesOnDate]) => (
            <section key={date} id={date} className="schedule-date-group">
              <h2>{formatDateHeading(date)}</h2>
              <div className="table-scroll">
                <table className="sortable-table schedule-table">
                  <colgroup>
                    <col className="schedule-col-home" />
                    <col className="schedule-col-result" />
                    <col className="schedule-col-away" />
                    <col className="schedule-col-venue" />
                  </colgroup>
                  <ScheduleTableHead table={dayTableSort} />
                  <tbody>
                    {sortRowsBy(gamesOnDate, dayTableSort.sort, SCHEDULE_SORT_VALUES).map((row) => (
                      <ScheduleRowView key={row.scheduleKey} row={row} teamColors={teamColors ?? undefined} />
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
          </>
        )
      ) : filteredRows.length === 0 ? (
        <p className="empty-message">選択したチームの試合がありません</p>
      ) : (
        <CalendarView
          rows={filteredRows}
          month={effectiveMonth}
          onPrevMonth={() => setCalendarMonth(addMonthsToKey(effectiveMonth, -1))}
          onNextMonth={() => setCalendarMonth(addMonthsToKey(effectiveMonth, 1))}
        />
      )}

      {/* 画像として保存する範囲。画面には出さず（見えない位置に置く）、保存のときだけ複製して描く。選んだ期間の試合だけを持つ */}
      <ExportTarget ref={saveFrameRef} className={`schedule-save-target ${view === "calendar" ? "schedule-save-calendar" : "schedule-save-list"}`} baseDate={{ kind: "season", season, gameType: "both" }}>
        <div aria-hidden="true">
          <ConditionTitle title={`${season}シーズン 日程`} conditions={saveConditions} />
          {saveRows.length > 0 &&
            (view === "list" ? (
              saveGroups.map(([date, gamesOnDate]) => (
                <section key={date} className="schedule-date-group">
                  <h2>{formatDateHeading(date)}</h2>
                  <div className="table-scroll">
                    <table className="sortable-table schedule-table">
                      <colgroup>
                        <col className="schedule-col-home" />
                        <col className="schedule-col-result" />
                        <col className="schedule-col-away" />
                        <col className="schedule-col-venue" />
                      </colgroup>
                      <ScheduleTableHead table={dayTableSort} />
                      <tbody>
                        {sortRowsBy(gamesOnDate, dayTableSort.sort, SCHEDULE_SORT_VALUES).map((row) => (
                          <ScheduleRowView key={row.scheduleKey} row={row} teamColors={teamColors ?? undefined} emphasize />
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              ))
            ) : (
              <div className="schedule-calendar">
                <div className="calendar-grid">
                  {["月", "火", "水", "木", "金", "土", "日"].map((w) => (
                    <div key={w} className="calendar-weekday">
                      {w}
                    </div>
                  ))}
                  {saveWeeks.flat().map((date) => {
                    const inPeriod = date >= savePeriod.from && date <= savePeriod.to;
                    const first = date === saveWeeks[0]![0] || date.endsWith("-01");
                    const [, mm, dd] = date.split("-");
                    return (
                      <div key={date} className={`calendar-cell${inPeriod ? "" : " calendar-cell-outside"}`}>
                        <div className="calendar-cell-date">{first ? `${Number(mm)}/${Number(dd)}` : Number(dd)}</div>
                        <div className="calendar-cell-games">
                          {inPeriod && (saveGamesByDate.get(date) ?? []).map((row) => <CalendarGameChip key={row.scheduleKey} row={row} detail />)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
        </div>
      </ExportTarget>
    </div>
  );
}

/** 勝った側の点数を太く、負けた側を薄くして出す（保存画像の枠だけ。同点・得点なしはそのまま） */
function ScoreText({ row, emphasize }: { row: ScheduleRow; emphasize?: boolean }) {
  const { homeScore: h, awayScore: a } = row;
  if (!emphasize || h == null || a == null || h === a) return <>{`${h}-${a}`}</>;
  return (
    <>
      <span className={h > a ? "score-win" : "score-lose"}>{h}</span>-<span className={a > h ? "score-win" : "score-lose"}>{a}</span>
    </>
  );
}

/** 終わった試合の勝った側・負けた側の印（保存画像の枠だけ） */
function sideClass(row: ScheduleRow, side: "home" | "away", emphasize?: boolean): string {
  const { homeScore: h, awayScore: a } = row;
  if (!emphasize || row.status !== "final" || h == null || a == null || h === a) return "";
  const won = side === "home" ? h > a : a > h;
  return won ? " side-win" : " side-lose";
}

function MaybeLink({ to, children }: { to?: string; children: ReactNode }) {
  // 開催予定（リンクなし）でも、ロゴとチーム名の間隔などの並べ方はリンクと同じにする（schedule-cell-inner）
  return to ? (
    <Link to={to} className="cell-link">
      {children}
    </Link>
  ) : (
    <span className="schedule-cell-inner">{children}</span>
  );
}

/** EASL の試合のカード。試合詳細は作らず、EASL 公式の試合ページを新しいタブで開く */
function EaslLink({ url, children }: { url: string; children: ReactNode }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="cell-link" title="EASL公式の試合ページを新しいタブで開く">
      {children}
    </a>
  );
}

/** EASL の試合のスコアの欄 */
function EaslResult({ row, emphasize }: { row: ScheduleRow; emphasize?: boolean }) {
  return (
    <>
      {row.status === "final" && <span><ScoreText row={row} emphasize={emphasize} /></span>}
      {row.status === "live" && <span className="live-badge">進行中</span>}
      {row.status === "cancelled" && <span className="cancelled-badge">中止</span>}
      {row.status === "upcoming" && (row.tipoffTime ? <span className="schedule-tipoff">{row.tipoffTime}</span> : <span className="upcoming-badge">予定</span>)}
      <span className="easl-badge-tag">EASL</span>
    </>
  );
}

function EaslRowView({ row, easl, emphasize }: { row: ScheduleRow; easl: NonNullable<ScheduleRow["easl"]>; emphasize?: boolean }) {
  return (
    <tr className={`schedule-row status-${row.status} schedule-row-easl`}>
      <td className={`align-left schedule-team-cell${sideClass(row, "home", emphasize)}`}>
        <EaslLink url={easl.url}>
          {easl.homeClub.id ? <TeamLogo teamId={easl.homeClub.id} size={24} /> : <EaslLogo club={easl.homeClub} size={24} />}
          <span className="schedule-team-chip"><EaslClubName club={easl.homeClub} /></span>
        </EaslLink>
      </td>
      <td className="align-center">
        <EaslLink url={easl.url}><EaslResult row={row} emphasize={emphasize} /></EaslLink>
      </td>
      <td className={`align-right schedule-team-cell${sideClass(row, "away", emphasize)}`}>
        <EaslLink url={easl.url}>
          <span className="schedule-team-chip schedule-team-chip-away"><EaslClubName club={easl.awayClub} /></span>
          {easl.awayClub.id ? <TeamLogo teamId={easl.awayClub.id} size={24} /> : <EaslLogo club={easl.awayClub} size={24} />}
        </EaslLink>
      </td>
      <td className="align-left schedule-venue-cell">{row.venue ?? "-"}</td>
    </tr>
  );
}

/** 天皇杯の試合のカード。試合詳細は作らず、公式サイトの試合ページ（なければその日の日程ページ）を新しいタブで開く */
function CupLink({ url, children }: { url: string; children: ReactNode }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="cell-link" title="天皇杯公式サイトの試合ページを新しいタブで開く">
      {children}
    </a>
  );
}

function CupRowView({ row, cup, emphasize }: { row: ScheduleRow; cup: NonNullable<ScheduleRow["cup"]>; emphasize?: boolean }) {
  return (
    <tr className={`schedule-row status-${row.status} schedule-row-cup${cup.projected ? " cup-projected" : ""}`}>
      <td className={`align-left schedule-team-cell${sideClass(row, "home", emphasize)}`}>
        <CupLink url={cup.url}>
          <CupLogo club={cup.homeClub} size={24} />
          <span className="schedule-team-chip"><CupClubName club={cup.homeClub} /></span>
        </CupLink>
      </td>
      <td className="align-center">
        <CupLink url={cup.url}>
          {row.status === "final" && <span><ScoreText row={row} emphasize={emphasize} /></span>}
          {row.status === "live" && <span className="live-badge">進行中</span>}
          {row.status === "cancelled" && <span className="cancelled-badge">中止</span>}
          {row.status === "upcoming" && (row.tipoffTime ? <span className="schedule-tipoff">{row.tipoffTime}</span> : <span className="upcoming-badge">予定</span>)}
          <span className="cup-badge-tag">天皇杯</span>
          {cup.round && <span className="cup-round-text">{cup.round}</span>}
          {cup.projected && <span className="cup-round-text">（勝ち上がった場合）</span>}
        </CupLink>
      </td>
      <td className={`align-right schedule-team-cell${sideClass(row, "away", emphasize)}`}>
        <CupLink url={cup.url}>
          <span className="schedule-team-chip schedule-team-chip-away"><CupClubName club={cup.awayClub} /></span>
          <CupLogo club={cup.awayClub} size={24} />
        </CupLink>
      </td>
      <td className="align-left schedule-venue-cell">{row.venue ?? "-"}</td>
    </tr>
  );
}

const SCHEDULE_SORT_VALUES: Record<string, (row: ScheduleRow) => SortValue> = {
  home: (r) => teamNameSortValue(r.homeTeamId, r.homeTeamName),
  // 結果はホームから見た得失点差（終わっていない試合は最後）
  result: (r) => (r.status === "final" && r.homeScore !== undefined && r.awayScore !== undefined ? r.homeScore - r.awayScore : null),
  away: (r) => teamNameSortValue(r.awayTeamId, r.awayTeamName),
  venue: (r) => r.venue ?? null,
};

function ScheduleTableHead({ table }: { table: TableSort }) {
  return (
    <thead>
      <tr>
        <SortTh table={table} sortKey="home" className="align-left">ホーム</SortTh>
        <SortTh table={table} sortKey="result" className="align-center">結果</SortTh>
        <SortTh table={table} sortKey="away" className="align-right">アウェイ</SortTh>
        <SortTh table={table} sortKey="venue" className="align-left">会場</SortTh>
      </tr>
    </thead>
  );
}

function ScheduleRowView({ row, teamColors, emphasize }: { row: ScheduleRow; teamColors?: Record<string, TeamColors>; emphasize?: boolean }) {
  if (row.easl) return <EaslRowView row={row} easl={row.easl} emphasize={emphasize} />;
  if (row.cup) return <CupRowView row={row} cup={row.cup} emphasize={emphasize} />;
  // 開催予定はまだ生データ（試合詳細ページのソース）が無いのでリンクしない
  // 開催予定・中止はリンクしない（試合詳細の生データが無い）
  const linkTo = row.status === "upcoming" || row.status === "cancelled" || row.resultOnly ? undefined : `/games/${row.scheduleKey}`;
  const homeColor = row.homeTeamId ? teamColors?.[row.homeTeamId]?.primary : undefined;
  const awayColor = row.awayTeamId ? teamColors?.[row.awayTeamId]?.primary : undefined;
  return (
    <tr className={`schedule-row status-${row.status}`}>
      <td className={`align-left schedule-team-cell${sideClass(row, "home", emphasize)}`}>
        <MaybeLink to={linkTo}>
          {row.homeTeamId && <TeamLogo teamId={row.homeTeamId} size={24} />}
          <span className="schedule-team-chip" style={homeColor ? { borderLeftColor: homeColor } : undefined}>
            <ResponsiveTeamName teamId={row.homeTeamId ?? ""} name={row.homeTeamName} />
          </span>
        </MaybeLink>
      </td>
      <td className="align-center">
        <MaybeLink to={linkTo}>
          {row.status === "final" && (
            <span title={row.resultOnly ? resultOnlyReasonLabel(row.resultOnly) : undefined}>
              <ScoreText row={row} emphasize={emphasize} />
            </span>
          )}
          {row.resultOnly === "forfeit" && (
            <span
              className="cancelled-badge"
              title={
                row.homeScore !== undefined && row.awayScore !== undefined
                  ? row.homeScore > row.awayScore
                    ? `${row.homeTeamName}の不戦勝（${row.homeScore}-${row.awayScore}）・${row.awayTeamName}の不戦敗（${row.awayScore}-${row.homeScore}）`
                    : `${row.awayTeamName}の不戦勝（${row.awayScore}-${row.homeScore}）・${row.homeTeamName}の不戦敗（${row.homeScore}-${row.awayScore}）`
                  : undefined
              }
            >
              不戦勝
            </span>
          )}
          {row.status === "live" && <span className="live-badge">進行中</span>}
          {row.status === "cancelled" && <span className="cancelled-badge">中止</span>}
          {row.status === "upcoming" &&
            (row.tipoffTime ? (
              <span className="schedule-tipoff">{row.tipoffTime}</span>
            ) : (
              <span className="upcoming-badge">予定</span>
            ))}
          {row.gameType === "playoff" && <span className="playoff-badge">PO</span>}
          {row.replacement && <span className="playoff-badge" title={`${row.replacement}（レギュラーシーズン・プレーオフの成績には入りません）`}>{replacementBadgeLabel(row.replacement)}</span>}
        </MaybeLink>
      </td>
      <td className={`align-right schedule-team-cell${sideClass(row, "away", emphasize)}`}>
        <MaybeLink to={linkTo}>
          <span className="schedule-team-chip schedule-team-chip-away" style={awayColor ? { borderRightColor: awayColor } : undefined}>
            <ResponsiveTeamName teamId={row.awayTeamId ?? ""} name={row.awayTeamName} />
          </span>
          {row.awayTeamId && <TeamLogo teamId={row.awayTeamId} size={24} />}
        </MaybeLink>
      </td>
      <td className="align-left schedule-venue-cell">{row.venue ?? "-"}</td>
    </tr>
  );
}

function CalendarView({
  rows,
  month,
  onPrevMonth,
  onNextMonth,
}: {
  rows: ScheduleRow[];
  month: string;
  onPrevMonth: () => void;
  onNextMonth: () => void;
}) {
  const gamesByDate = useMemo(() => {
    const map = new Map<string, ScheduleRow[]>();
    for (const row of rows) {
      if (monthKeyOf(row.date) !== month) continue;
      const list = map.get(row.date) ?? [];
      list.push(row);
      map.set(row.date, list);
    }
    return map;
  }, [rows, month]);

  const weeks = useMemo(() => buildMonthGrid(month), [month]);
  const today = todayJst();

  return (
    <div className="schedule-calendar">
      <div className="calendar-header">
        <button type="button" onClick={onPrevMonth} aria-label="前の月">
          ‹
        </button>
        <span className="calendar-month-label">{formatMonthLabel(month)}</span>
        <button type="button" onClick={onNextMonth} aria-label="次の月">
          ›
        </button>
      </div>
      <div className="table-scroll schedule-calendar-scroll">
        <div className="calendar-grid">
          {WEEKDAY_LABELS.map((w) => (
            <div key={w} className="calendar-weekday">
              {w}
            </div>
          ))}
          {weeks.flat().map((cell) => (
            <div
              key={cell.date}
              id={cell.inMonth ? `calendar-${cell.date}` : undefined}
              className={`calendar-cell${cell.inMonth ? "" : " calendar-cell-outside"}${cell.date === today ? " calendar-cell-today" : ""}`}
            >
              <div className="calendar-cell-date">{cell.day}</div>
              <div className="calendar-cell-games">
                {(gamesByDate.get(cell.date) ?? []).map((row) => (
                  <CalendarGameChip key={row.scheduleKey} row={row} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function CalendarGameChip({ row, detail }: { row: ScheduleRow; detail?: boolean }) {
  if (row.easl) return <EaslCalendarChip row={row} easl={row.easl} detail={detail} />;
  if (row.cup) return <CupCalendarChip row={row} cup={row.cup} detail={detail} />;
  const linkTo = row.status === "upcoming" || row.status === "cancelled" || row.resultOnly ? undefined : `/games/${row.scheduleKey}`;
  const scoreLabel = row.status === "final" ? ` ${row.homeScore}-${row.awayScore}` : "";
  const tipoffLabel = row.status === "upcoming" && row.tipoffTime ? ` ${row.tipoffTime}` : "";
  const title = `${row.homeTeamName}${scoreLabel} vs ${row.awayTeamName}${tipoffLabel}${row.status === "cancelled" ? "（中止）" : ""}${row.resultOnly ? `（${resultOnlyReasonLabel(row.resultOnly)}）` : ""}`;
  // 開催予定でティップオフ時刻が分かる試合は、スコアの位置に時刻を出す（未定は従来どおり「-」）
  const middle =
    row.status === "final" ? (
      <span className="calendar-game-chip-score">
        <ScoreText row={row} emphasize={detail} />
      </span>
    ) : row.status === "cancelled" ? (
      <span className="calendar-game-chip-cancelled">中止</span>
    ) : row.status === "upcoming" && row.tipoffTime ? (
      <span className="calendar-game-chip-time">{row.tipoffTime}</span>
    ) : (
      <span className="calendar-game-chip-vs">-</span>
    );
  const content = (
    <span className={`calendar-game-chip status-${row.status}${detail ? " chip-detail" : ""}`} title={title}>
      <span className={`calendar-game-chip-side${sideClass(row, "home", detail)}`}>
        {row.homeTeamId ? <TeamLogo teamId={row.homeTeamId} size={32} /> : <span className="calendar-game-chip-noimg" />}
      </span>
      {middle}
      <span className={`calendar-game-chip-side${sideClass(row, "away", detail)}`}>
        {row.awayTeamId ? <TeamLogo teamId={row.awayTeamId} size={32} /> : <span className="calendar-game-chip-noimg" />}
      </span>
      {detail && (
        <span className="calendar-game-chip-names">
          {teamShortName(row.homeTeamId ?? "", row.homeTeamName)}－{teamShortName(row.awayTeamId ?? "", row.awayTeamName)}
        </span>
      )}
    </span>
  );
  return linkTo ? (
    <Link to={linkTo} className="calendar-game-chip-link">
      {content}
    </Link>
  ) : (
    content
  );
}

function EaslCalendarChip({ row, easl, detail }: { row: ScheduleRow; easl: NonNullable<ScheduleRow["easl"]>; detail?: boolean }) {
  const score = row.status === "final" ? ` ${row.homeScore}-${row.awayScore}` : row.status === "upcoming" && row.tipoffTime ? ` ${row.tipoffTime}` : "";
  const title = `EASL ${easl.homeClub.name}${score} vs ${easl.awayClub.name}（EASL公式の試合ページを新しいタブで開く）`;
  const logo = (club: CalendarClub) => (club.id ? <TeamLogo teamId={club.id} size={32} /> : <EaslLogo club={club} size={32} />);
  return (
    <a href={easl.url} target="_blank" rel="noopener noreferrer" className="calendar-game-chip-link" title={title}>
      <span className={`calendar-game-chip calendar-game-chip-easl status-${row.status}`}>
        {logo(easl.homeClub)}
        {row.status === "final" ? (
          <span className="calendar-game-chip-score"><ScoreText row={row} emphasize={detail} /></span>
        ) : row.status === "cancelled" ? (
          <span className="calendar-game-chip-cancelled">中止</span>
        ) : row.tipoffTime ? (
          <span className="calendar-game-chip-time">{row.tipoffTime}</span>
        ) : (
          <span className="calendar-game-chip-vs">-</span>
        )}
        {logo(easl.awayClub)}
        <span className="easl-badge-tag">EASL</span>
      </span>
    </a>
  );
}

function CupCalendarChip({ row, cup, detail }: { row: ScheduleRow; cup: NonNullable<ScheduleRow["cup"]>; detail?: boolean }) {
  const score = row.status === "final" ? ` ${row.homeScore}-${row.awayScore}` : row.status === "upcoming" && row.tipoffTime ? ` ${row.tipoffTime}` : "";
  const title = `天皇杯 ${cup.round}${cup.projected ? "（勝ち上がった場合）" : ""} ${cup.homeClub.name}${score} vs ${cup.awayClub.name}（天皇杯公式サイトの試合ページを新しいタブで開く）`;
  return (
    <a href={cup.url} target="_blank" rel="noopener noreferrer" className="calendar-game-chip-link" title={title}>
      <span className={`calendar-game-chip calendar-game-chip-cup status-${row.status}${cup.projected ? " cup-projected" : ""}`}>
        <CupLogo club={cup.homeClub} size={32} />
        {row.status === "final" ? (
          <span className="calendar-game-chip-score"><ScoreText row={row} emphasize={detail} /></span>
        ) : row.status === "cancelled" ? (
          <span className="calendar-game-chip-cancelled">中止</span>
        ) : row.tipoffTime ? (
          <span className="calendar-game-chip-time">{row.tipoffTime}</span>
        ) : (
          <span className="calendar-game-chip-vs">-</span>
        )}
        <CupLogo club={cup.awayClub} size={32} />
        <span className="cup-badge-tag">天皇杯</span>
      </span>
    </a>
  );
}
