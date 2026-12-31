import { useLeague, type League } from "../lib/league";
import { teamChipColor } from "../lib/teamChipColors";
import { teamColorOf } from "../lib/teamSeasonColors";
import { useMemo, useRef } from "react";
import type { GameSummary, TeamColors } from "../../shared/types";
import { ATTENDANCE_LIMITED_SEASONS, attendanceRows, attendanceVenueOptions, sameCountPreviousRows, type AttendanceDay, type AttendanceFilter, type AttendanceGame, type AttendanceRow } from "../lib/attendanceRanking";
import { baseDateOf } from "../lib/dataBaseDate";
import { buildExportFilename, composeLabels, gameTypeLabels } from "../lib/conditionLabels";
import { fetchGameSummaries, fetchLeagueSeasons } from "../lib/data";
import { gameTypeAxis, simpleSelectAxis, statItemAxis, type FilterAxis } from "../lib/filterAxes";
import { isWeekdayGame } from "../lib/japaneseHolidays";
import { leagueTeamDisplayName } from "../lib/leagueTeamNames";
import { enumParam, stringParam, useUrlState } from "../lib/urlState";
import { GAME_TYPE_PARAM } from "../lib/urlFilterParams";
import { teamShortName } from "../../shared/teamNames";
import { otherLeagueNote, otherLeagueOf } from "../lib/otherLeaguePrev";
import { COMPARE_LABEL, COMPARE_PARAM, compareUnsupportedReason, oneCompareReason, previousSeason } from "../lib/seasonCompare";
import { useCompareCleanup } from "../lib/seasonFilterCleanup";
import { useJsonData } from "../lib/useJsonData";
import { ConditionTitle } from "./ConditionTitle";
import { ExportImageButton } from "./ExportImageButton";
import { ExportTarget } from "./ExportTarget";
import { FilterBar } from "./FilterBar";
import { RankedList, type RankableStat } from "./RankedList";
import { CompareNotes, compareAxis, compareView } from "./SeasonCompareParts";
import { ResponsiveTeamName } from "./ResponsiveTeamName";
import { TeamLogo } from "./TeamLogo";

/**
 * ランキング > チーム > 観客動員（DESIGN.md 270章）: クラブごとのホーム試合の来場者数。項目は1試合平均（既定）と合計。
 * 絞り込みは、範囲（シーズン／歴代）・試合区分（既定はレギュラーシーズン）・曜日（平日開催〔祝日を除く〕／土日祝開催）・会場。
 * 試合の一覧（games-summary）から画面で求める。0人（無観客）と来場者数の記録が無い試合は、平均・合計に入れない
 */

const ITEMS = [
  { key: "average", label: "1試合平均" },
  { key: "total", label: "合計" },
] as const;
const STAT_PARAM = stringParam("stat", "average", (v) => ITEMS.some((i) => i.key === v));
/** 範囲: この画面の既定はシーズン（ほかの種類の scope と同じ URL のキー） */
export const ATTENDANCE_SCOPE_PARAM = enumParam<"season" | "allTime">("scope", ["season", "allTime"], "season", { allTime: "all" });
const DAY_PARAM = enumParam<AttendanceDay>("day", ["all", "wkday", "wkend"], "all");
const VENUE_PARAM = stringParam("venue", "");
const DAY_LABELS: Record<AttendanceDay, string> = { all: "すべて", wkday: "平日開催（祝日を除く）", wkend: "土日祝開催" };

function formatPeople(n: number): string {
  return `${Math.round(n).toLocaleString()}人`;
}

/** 前シーズン比較の「差」。来場者数は桁が多いので、区切りを付ける（「+1,234」。単位は注記に書く） */
function formatPeopleDiff(n: number): string {
  return Number.isNaN(n) ? "-" : `${n > 0 ? "+" : n < 0 ? "-" : ""}${Math.round(Math.abs(n)).toLocaleString()}`;
}

/** 範囲のシーズンの試合の一覧（シーズン内の各試合に season を付ける）。読めないシーズンは飛ばす */
async function loadGames(allTime: boolean, season: string, league: League): Promise<AttendanceGame[]> {
  const seasons = allTime ? (await fetchLeagueSeasons(league)).map((s) => s.season) : [season];
  const lists = await Promise.all(
    seasons.map(async (s) => {
      try {
        return (await fetchGameSummaries(s, league)).map((g: GameSummary) => ({ ...g, season: s }));
      } catch {
        return [];
      }
    }),
  );
  return lists.flat();
}

export function TeamAttendanceRanking({ season, teamColors }: { season: string; teamColors: Record<string, TeamColors> | undefined }) {
  const exportRef = useRef<HTMLDivElement>(null);
  const league = useLeague();
  const [scope, setScope] = useUrlState(ATTENDANCE_SCOPE_PARAM, "season");
  const [gameType, setGameType] = useUrlState(GAME_TYPE_PARAM, "regular");
  const [day, setDay] = useUrlState(DAY_PARAM, "all");
  const [venueParam, setVenue] = useUrlState(VENUE_PARAM, "");
  const [statParam, setStatKey] = useUrlState(STAT_PARAM, "average");
  const allTime = scope === "allTime";
  const item = ITEMS.find((i) => i.key === statParam) ?? ITEMS[0]!;

  const { data: games, loading } = useJsonData(() => loadGames(allTime, season, league), [allTime, season, league]);

  const baseFilter: AttendanceFilter = { gameType, day, venue: "", isWeekday: isWeekdayGame };
  const venueOptions = useMemo(() => (games ? attendanceVenueOptions(games, baseFilter) : []), [games, gameType, day]); // eslint-disable-line react-hooks/exhaustive-deps
  // 選んだ会場が、今の範囲・条件に無いときは、絞り込みなしとして扱う
  const venue = venueOptions.some((v) => v.venue === venueParam) ? venueParam : "";
  const rows = useMemo<AttendanceRow[]>(
    () =>
      games
        ? attendanceRows(games, { ...baseFilter, venue }, (teamId, name) => (allTime ? leagueTeamDisplayName(teamId) : name))
        : [],
    [games, gameType, day, venue, allTime], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // 前シーズン比較（ほかのチームランキングと同じ操作・同じ見せ方。DESIGN.md 218章。比べ方だけは「同じホーム試合数の時点」）。前季には、同じ試合区分・曜日・会場を当てはめる。前季の試合の一覧は、選んだときだけ読む
  const [compareParam, setCompareParam] = useUrlState(COMPARE_PARAM, "off");
  const prevSeason = previousSeason(season);
  const compareReason = allTime
    ? "歴代は全シーズンを合わせた値のため、前シーズン比較は選べません。"
    : oneCompareReason(league, prevSeason, false) ??
      compareUnsupportedReason({ season, categoryKind: "boxscore", statKey: item.key, subject: "team", fromGameLogs: false, filter: { range: { kind: "all" } }, gameType, period: "all", prevDivisions: null, league });
  const compareActive = compareParam === "on" && !compareReason && prevSeason !== null;
  useCompareCleanup(season, compareParam, () => setCompareParam("off"));
  const prev = useJsonData(
    () => (compareActive ? fetchGameSummaries(prevSeason, league).then((list) => list.map((g): AttendanceGame => ({ ...g, season: prevSeason }))) : Promise.resolve(null)),
    [compareActive, prevSeason, league],
    { discardStale: true },
  );
  // 前季にもう一方のリーグ（B1 と B2 の間）にいたクラブ（DESIGN.md 584章）。いるときだけ、そのリーグの前季の試合の一覧も読む
  const movedTeamIds = useMemo(() => {
    if (!compareActive || !games || !prev.data) return new Set<string>();
    const stayed = new Set(prev.data.flatMap((g) => [g.homeTeamId, g.awayTeamId]));
    return new Set(games.map((g) => g.homeTeamId).filter((id) => !stayed.has(id)));
  }, [compareActive, games, prev.data]);
  const otherActive = movedTeamIds.size > 0 && prevSeason !== null;
  const other = useJsonData(
    () => (otherActive ? fetchGameSummaries(prevSeason, otherLeagueOf(league)).then((list) => list.map((g): AttendanceGame => ({ ...g, season: prevSeason }))) : Promise.resolve(null)),
    [otherActive, prevSeason, league],
    { discardStale: true },
  );
  const def: RankableStat<AttendanceRow> = {
    key: item.key,
    label: item.label,
    value: (r) => (item.key === "total" ? r.total : r.average),
    // 比較のときは値の列が3つになるので「人」を付けない（スマホ幅で隣の列と重なるため。単位は注記に書く）
    format: (r) => {
      const text = formatPeople(item.key === "total" ? r.total : r.average);
      return compareActive ? text.replace("人", "") : text;
    },
    higherIsBetter: true,
  };
  // 前季は、今季と同じホーム試合数の時点の値（シーズン途中に、日程の偏りで差の向きが変わらないように）
  const prevRows = useMemo(
    () => (compareActive && games && prev.data ? sameCountPreviousRows(games, prev.data, { ...baseFilter, venue }) : null),
    [compareActive, games, prev.data, gameType, day, venue], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const otherRows = useMemo(
    () => (otherActive && games && other.data ? sameCountPreviousRows(games, other.data.filter((g) => movedTeamIds.has(g.homeTeamId)), { ...baseFilter, venue }) : []),
    [otherActive, games, other.data, movedTeamIds, gameType, day, venue], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const prevGames = useMemo(() => new Map([...(prevRows ?? []), ...otherRows].map((r) => [r.teamId, r.games])), [prevRows, otherRows]);
  /** 前季の試合数のほうが少なく、ある分だけで比べたクラブの前季の試合数 */
  const fewerPrevGames = (r: AttendanceRow) => {
    const n = prevGames.get(r.teamId);
    return n !== undefined && n < r.games ? n : null;
  };
  const comparison =
    compareActive && prevRows
      ? compareView({
          currentRows: rows,
          currentKey: (r) => r.teamId,
          currentDef: def,
          prevRows,
          prevKey: (r) => r.teamId,
          prevDef: def,
          // 観客動員は、同じホーム試合数の時点どうしの比較なので、差の色はほかのクラブと同じ
          other: otherActive ? { rows: otherRows, def, colored: true, note: (shown) => otherLeagueNote(shown.map((r) => teamShortName(r.teamId, r.teamName)), league, prevSeason, false) } : null,
        })
      : null;

  const seasonForTitle = allTime ? null : season;
  const conditions = composeLabels(
    compareActive && `${COMPARE_LABEL}（同じホーム試合数の時点）`,
    gameTypeLabels(gameType, seasonForTitle),
    day !== "all" && DAY_LABELS[day],
    venue && venue,
  );
  const title = `${allTime ? "歴代" : `${season}シーズン`} ホーム観客動員 ${item.label}ランキング`;
  const filename = buildExportFilename(["チーム観客動員", allTime ? "歴代" : season, item.label, ...conditions]);

  const axes: FilterAxis[] = [
    simpleSelectAxis({
      id: "attendanceScope",
      label: "範囲",
      options: [
        { value: "season", label: `${season}シーズン` },
        { value: "allTime", label: "歴代" },
      ],
      value: scope,
      defaultValue: "season",
      onChange: (v) => setScope(v as "season" | "allTime"),
    }),
    gameTypeAxis(gameType, setGameType, seasonForTitle),
    simpleSelectAxis({
      id: "attendanceDay",
      label: "曜日",
      options: (Object.keys(DAY_LABELS) as AttendanceDay[]).map((d) => ({ value: d, label: DAY_LABELS[d] })),
      value: day,
      defaultValue: "all",
      onChange: (v) => setDay(v as AttendanceDay),
    }),
    simpleSelectAxis({
      id: "attendanceVenue",
      label: "会場",
      options: [{ value: "", label: "すべて" }, ...venueOptions.map((v) => ({ value: v.venue, label: `${v.venue}（${v.games}試合）` }))],
      value: venue,
      defaultValue: "",
      onChange: setVenue,
    }),
    compareAxis(compareParam, setCompareParam, compareReason),
  ];

  const limitedSeasonIncluded = allTime || ATTENDANCE_LIMITED_SEASONS.includes(season) || (compareActive && ATTENDANCE_LIMITED_SEASONS.includes(prevSeason));
  const rowKey = (r: AttendanceRow) => r.teamId;

  return (
    <>
      <FilterBar
        axes={axes}
        stateKey="rankings:team:attendance"
        onClearAll={() => {
          setScope("season");
          setGameType("regular");
          setDay("all");
          setVenue("");
          setCompareParam("off");
        }}
      />
      <FilterBar simple wide stateKey="rankings:team:attendance:stat" axes={[statItemAxis([...ITEMS], item.key, setStatKey)]} />
      {compareActive && (prev.error || (otherActive && other.error)) ? (
        <p className="error-message">前のシーズンのデータを読み込めませんでした。{prev.error ?? other.error}</p>
      ) : loading || (compareActive && !prev.data) || (otherActive && !other.data) ? (
        <p className="loading">読み込み中...</p>
      ) : !games ? (
        <p className="empty-message">データがありません</p>
      ) : rows.length === 0 ? (
        <p className="empty-message">この条件の試合がありません</p>
      ) : (
        <>
          <ExportImageButton
            targetRef={exportRef}
            filename={filename}
            baseDate={baseDateOf(allTime, season, gameType)}
            ranking={{ media: "ロゴ", unit: "チーム", top: null }}
          />
          <ExportTarget ref={exportRef} className={`export-target-compact export-target-rankings-team${item.key === "total" ? " export-target-attendance-total" : ""}${comparison ? " export-target-compare export-target-attendance-compare" : ""}`} baseDate={baseDateOf(allTime, season, gameType)}>
            <ConditionTitle title={title} conditions={conditions} />
            <RankedList
              rows={comparison ? comparison.rows : rows}
              def={def}
              compare={comparison ? { ...comparison.compare, diffText: (r) => formatPeopleDiff(comparison.compare.diff(r)) } : undefined}
              tieKey={(r) => String(Math.round(item.key === "total" ? r.total : r.average))}
              rowKey={rowKey}
              name={(r) => <ResponsiveTeamName teamId={r.teamId} name={r.teamName} />}
              subLabel={(r) => `ホーム${r.games}試合・${item.key === "total" ? `平均 ${formatPeople(r.average)}` : `合計 ${formatPeople(r.total)}`}${fewerPrevGames(r) !== null ? `・前季は${fewerPrevGames(r)}試合` : ""}`}
              linkTo={(r) => `/teams/${r.teamId}${allTime ? "" : `?season=${season}`}`}
              teamColor={(r) => teamColorOf(teamColors, r.teamId, allTime ? undefined : season)?.primary}
              chipColor={(r) => teamChipColor(r.teamId, teamColors, allTime ? undefined : season)}
              colorSeason={(r) => allTime ? undefined : season}
              saveAbbr={(r) => teamShortName(r.teamId, r.teamName)}
              avatar={(r) => <TeamLogo teamId={r.teamId} size={48} placeholder />}
              sortable={false}
              statScope="team"
              exportKeepSub
              compact
            />
            <p className="rule-change-footnote">※ ホーム開催の試合の来場者数です。0人（無観客）と、来場者数の記録が無い試合は、平均・合計に入れていません。{comparison && "表の数字の単位は「人」です。"}</p>
            {comparison && <CompareNotes season={season} prevSeason={prevSeason!} mode={item.key === "total" ? "total" : "perGame"} narrowed={false} kind="team" empty={comparison.rows.length === 0} league={league} basis={`前季の値は、今季と同じホーム試合数の時点（同じ条件の試合を、開幕から同じ数だけ）。${gameType === "both" ? "レギュラーシーズンとポストシーズンは、別々に数をそろえています。" : ""}${rows.some((r) => fewerPrevGames(r) !== null) ? "前季の試合数のほうが少ないチームは、ある分だけで比べ、名前の下に前季の試合数を書いています。" : ""}`} />}
            {limitedSeasonIncluded && (
              <p className="rule-change-footnote">
                ※ {ATTENDANCE_LIMITED_SEASONS[0]}〜{ATTENDANCE_LIMITED_SEASONS[ATTENDANCE_LIMITED_SEASONS.length - 1]}は入場制限があったシーズンのため、来場者数が少なくなっています。中止の試合もあり、合計は試合数がそろっていません。
              </p>
            )}
            {gameType !== "regular" && (
              <p className="rule-change-footnote">※ ポストシーズンは、会場が自クラブのホームとは限りません（ファイナルなど。試合の一覧のホーム側のクラブとして数えます）。</p>
            )}
          </ExportTarget>
        </>
      )}
    </>
  );
}
