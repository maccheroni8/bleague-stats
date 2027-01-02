import { useHalfRange } from "../lib/useHalfRange";
import { useMemo, useRef } from "react";
import type { Division } from "../../shared/types";
import { type SeasonGameTypeFilter } from "../../shared/gameType";
import { seasonGameTypeLabels } from "../lib/postseasonLabels";
import { divisionListParam, enumParam, situationalParam, useUrlState, type UrlCodec } from "../lib/urlState";
import { divisionMultiAxis, gameTypeAxis, situationalAxes, type FilterAxis } from "../lib/filterAxes";
import type { SituationalFilter } from "../lib/situational";
import { GAME_TYPE_PARAM } from "../lib/urlFilterParams";
import { situationalFilterLabels, visibleConditionLabels } from "../lib/conditionLabels";
import { DIVISION_LABELS, divisionOrder } from "../lib/divisionGroups";
import { buildFreeRows, type FreeRow } from "../lib/figureTeamFree";
import { shootReference, teamShootCells } from "../lib/figureShootTableData";
import { TEAM_SHOOT_SLOTS, TEAM_SHOOT_VIEWS, TEAM_SHOOT_VIEW_LABELS, percentileLevel, sharedRanks, shootSortLabel, shootTitle, sortByValue, teamShootConditions, teamShootDefaultSort, teamShootHigherIsBetter, type TeamShootView } from "../lib/figureShootTable";
import { fetchTeams, fetchTeamGameLogs, fetchDivisionHistory } from "../lib/data";
import { useJsonData } from "../lib/useJsonData";
import { FilterBar } from "../components/FilterBar";
import { ExportTarget } from "../components/ExportTarget";
import { ConditionTitle } from "../components/ConditionTitle";
import { TeamLogo } from "../components/TeamLogo";
import { ResponsiveTeamName } from "../components/ResponsiveTeamName";
import { FigureExportButton } from "./FigureExport";
import { SaveTeamChip } from "../components/SaveTeamChip";
import { useHighlightClubs } from "./highlightClubs";
import { highlightAxis } from './highlightAxis';
import { ShootLegend, ShootTableView, type ShootSort, type ShootViewColumn } from "./ShootTableView";
import type { FigureProps } from "./catalog";
import { figurePeriodHead, FIGURE_PERIOD_PARAM, figurePeriodAxis, figurePeriodIsSubset, figurePeriodLabels, FIGURE_TEAM_SUBSET_NOTE, useFigureTeamPeriod } from "../lib/figurePeriod";
import "./RatingsScatterFigure.css";
import { figureScopeExtras, figureScopeLabels, isFigureRangeOption, useFigureBiweek } from "./figureBiweek";
import { useFigureTeamSituation } from "./figureSituation";

const DEFAULT: SituationalFilter = { range: { kind: "all" } };
const rangeCodec: UrlCodec<SituationalFilter> = {
  keys: ["rng"],
  read: p => { const range = situationalParam.read(p)?.range; return range && (range.kind !== "recent" || range.n === 5 || range.n === 10) ? { range } : undefined; },
  write: (p, v) => situationalParam.write(p, { range: v.range }),
};
const gameCodec = { ...enumParam<SeasonGameTypeFilter>("gt", ["regular", "playoff", "both"], "regular"), read: GAME_TYPE_PARAM.read };
type DivisionChoice = Division | "unknown";
const divisionCodec = divisionListParam<"unknown">("dv", ["unknown"]);
const NO_DIVISIONS: DivisionChoice[] = [];
const divisionLabel = (d: DivisionChoice) => d === "unknown" ? "地区不明" : DIVISION_LABELS[d];
// 視点（tsv）。初期値（自チーム）は URL に載せない
const viewCodec = enumParam<TeamShootView>("tsv", ["own", "opp", "diff"], "own");
// 並べ替えの列は視点によらず同じ（pts・rating・成功率）。初期は rating 列を良い順（自チーム＝ORtg の高い順・差＝NetRtg の高い順・相手＝DRtg の低い順。視点で変わる）
// 並べ替え（tss=列:desc または 列:asc）。URL に無いときは視点ごとの初期の並び順（列だけの古い形は大きい順）
const sortCodec: UrlCodec<ShootSort | null> = {
  keys: ["tss"],
  read: p => {
    const [key, dir] = (p.get("tss") ?? "").split(":");
    const found = TEAM_SHOOT_SLOTS.find(c => c.key === key);
    return found ? { key: found.key, descending: dir !== "asc" } : undefined;
  },
  write: (p, v) => { p.delete("tss"); if (v) p.set("tss", `${v.key}:${v.descending ? "desc" : "asc"}`); },
};

export default function TeamShootTableFigure({ season, category }: FigureProps) {
  const [gameType, setGameType] = useUrlState(gameCodec, "regular");
  const [urlFilter, setFilter] = useUrlState(rangeCodec, DEFAULT);
  const half = useHalfRange(season, category, urlFilter, setFilter, gameType);
  const filter = half.filter;
  const bw = useFigureBiweek(season, category, filter, gameType);
  const [division, setDivision] = useUrlState(divisionCodec, NO_DIVISIONS);
  const [view, setView] = useUrlState(viewCodec, "own");
  const [period, setPeriod] = useUrlState(FIGURE_PERIOD_PARAM, "all");
  const pp = useFigureTeamPeriod(season, category, period);
  const [sortParam, setSort] = useUrlState(sortCodec, null);
  const sort: ShootSort = sortParam ?? teamShootDefaultSort(view);
  const target = useRef<HTMLDivElement>(null);
  const request = useJsonData(async () => {
    const teams = await fetchTeams(season, category);
    const [divisions, entries] = await Promise.all([fetchDivisionHistory().catch(() => null), Promise.all(teams.map(async team => {
      try { return [team.teamId, await fetchTeamGameLogs(season, team.teamId, category)] as const; } catch { return [team.teamId, null] as const; }
    }))]);
    return { teams, divisions, missing: entries.filter(([, l]) => l === null).length, logs: new Map(entries.map(([id, l]) => [id, l ?? []])) };
  }, [season, category]);
  const hl = useHighlightClubs({ season, category, teams: request.data?.teams ?? [], divisionOf: id => request.data?.divisions?.[category]?.[season]?.[id] });
  const ts = useFigureTeamSituation({ season, category, gameType, range: filter.range, logs: request.data?.logs, biweekPeriods: bw.periods });
  const model = useMemo(() => request.data && !ts.waiting && !request.data.missing && !pp.waiting ? buildFreeRows(request.data.teams, ts.apply(request.data.logs), request.data.divisions, { season, category, range: filter.range, gameType, seasonTotals: false, period, periodSource: pp.source }) : null,
    [ts.apply, ts.waiting, request.data, season, category, filter, gameType, period, pp.source, pp.waiting]);
  const allRows = model?.rows ?? [];
  const present = useMemo(() => {
    const values = new Set(allRows.map(r => r.division ?? "unknown"));
    return [...divisionOrder(category).filter(d => values.has(d)), ...(values.has("unknown") ? ["unknown" as const] : [])];
  }, [allRows, category]);
  const activeDivision = division.filter(d => present.includes(d));
  const cells = useMemo(() => teamShootCells(allRows, season, view), [allRows, season, view]);
  // 色の基準は全チーム（地区で絞っても変わらない）
  const reference = useMemo(() => shootReference(cells.values(), TEAM_SHOOT_SLOTS.map(d => d.key)), [cells]);
  const visible = allRows.filter(r => activeDivision.length === 0 || activeDivision.includes(r.division ?? "unknown"));
  const sorted = useMemo(() => sortByValue(visible, r => cells.get(r.teamId)![sort.key]!.value, sort.descending), [visible, cells, sort]);
  const ranks = useMemo(() => sharedRanks(sorted, r => cells.get(r.teamId)![sort.key]!.value, sort.descending), [sorted, cells, sort]);
  // 値が1チームもない列（記録が無いシーズン）は出さない
  const shown = TEAM_SHOOT_SLOTS.filter(def => sorted.some(r => cells.get(r.teamId)![def.key]!.value !== null));
  const sortKey = shown.some(c => c.key === sort.key) ? sort : { key: shown.find(c => c.key === "rating")?.key ?? shown[0]?.key ?? "rating", descending: teamShootDefaultSort(view).descending };
  const higher = teamShootHigherIsBetter(view);
  const columns: ShootViewColumn<FreeRow>[] = shown.map(def => ({
    key: def.key, label: def.label(view), scope: "team", stat: def.label(view),
    groupStart: ["pts", "efg"].includes(def.key),
    text: r => cells.get(r.teamId)![def.key]!.text,
    level: r => { const v = cells.get(r.teamId)![def.key]!.value; return def.color && v !== null ? percentileLevel(v, reference[def.key]!, higher) : null; },
  }));
  const rangeAxes = situationalAxes(filter, v => setFilter({ range: v.range }), { biweekPeriods: bw.periods, halves: half.halves, playoffOnly: half.playoffOnly }).filter(a => a.id === "s.range" || (filter.range.kind === "dateRange" && (a.id === "s.dateStart" || a.id === "s.dateEnd")))
    .map(a => a.kind === "select" ? { ...a, options: a.options.filter(isFigureRangeOption) } : { ...a, tier: "primary" as const });
  const viewAxis: FilterAxis = { kind: "select", id: "shootView", label: "視点", tier: "primary", value: view, defaultValue: "own", options: TEAM_SHOOT_VIEWS.map(v => ({ value: v, label: TEAM_SHOOT_VIEW_LABELS[v] })), onChange: v => setView(v as TeamShootView) };
  const axes: FilterAxis[] = [...rangeAxes, ts.axis, gameTypeAxis(gameType, setGameType, season), figurePeriodAxis(period, setPeriod), viewAxis,
    divisionMultiAxis<"unknown">({ id: "shootTeamDivision", divisions: present.filter((d): d is Division => d !== "unknown"), extra: present.includes("unknown") ? [{ value: "unknown", label: "地区不明" }] : [], selected: activeDivision, onChange: setDivision }),
    highlightAxis(hl.axis)];
  const [periodLabel] = situationalFilterLabels(filter, { season, gameType, biweekPeriods: bw.periods });
  const scopeLabels = [...figureScopeLabels(season, periodLabel, bw), ...(ts.label ? [ts.label] : [])];
  const withScopeLabels = (labels: string[]) => [labels[0]!, ...scopeLabels.slice(1), ...labels.slice(1)];
  const sortText = shootSortLabel(columns.find(c => c.key === sortKey.key)?.label ?? "", sortKey.descending);
  const conditionsWith = (highlights: string[]) => visibleConditionLabels(withScopeLabels(teamShootConditions({ scope: scopeLabels[0]!, gameType: seasonGameTypeLabels(season)[gameType], period: figurePeriodLabels(period), view, division: activeDivision.length === 0 ? [] : [activeDivision.map(divisionLabel).join("・")], highlights, sort: sortText })));
  const conditions = conditionsWith([]);
  // 強調するクラブはファイル名だけに付ける
  const fileConditions = conditionsWith(hl.fileLabels);
  const baseDate = { kind: "season" as const, season, gameType };
  const toggleSort = (key: string) => setSort({ key, descending: sortKey.key === key ? !sortKey.descending : true });
  return <section aria-label="シュート成功率（チーム）">
    <FilterBar axes={axes} stateKey="figures:team-shoot-table" onClearAll={() => { ts.clear(); setFilter(DEFAULT); setGameType("regular"); setPeriod("all"); setDivision(NO_DIVISIONS); setView("own"); setSort(null); hl.setIds([]); }} />
    {request.loading || pp.loading ? <p role="status">読み込み中…</p> : pp.failed ? <p role="alert">Q別の記録を読み込めませんでした。ページを読み直してください。</p> : request.error || request.data?.missing ? <p role="alert">チームの試合データを読み込めませんでした。ページを読み直してください。</p> : !model || !sorted.length ? <p className="empty-message">この条件で表示できるチームがありません。</p> : <>
      <FigureExportButton teamLabels targetRef={target} filename={`チーム_${shootTitle(view)}_${fileConditions.join("_")}`} baseDate={baseDate} />
      <ExportTarget ref={target} className="ratings-export shoot-export" baseDate={baseDate}>
        <ConditionTitle periodHead={figurePeriodHead(period)} title={shootTitle(view)} exportScopeExtra={figureScopeExtras(bw, ts.label)} exportScope={`${season}シーズン`} conditions={conditions} />
        <ShootTableView rows={sorted} rowKey={r => r.teamId} columns={columns} sort={sortKey} onSort={toggleSort} ranks={ranks} nameHeader="TEAM" ariaLabel="シュート成功率（チーム）" highlight={r => hl.has([r.teamId])}
          renderName={r => <span className="shoot-team-line save-team-cell"><TeamLogo teamId={r.teamId} size={24} /><ResponsiveTeamName teamId={r.teamId} name={r.teamName} lineFirst /><SaveTeamChip teamId={r.teamId} name={r.teamName} /></span>} />
        <ShootLegend reversed={!higher} />
      </ExportTarget>
      {figurePeriodIsSubset(period) && <p className="figure-notes export-hide">{FIGURE_TEAM_SUBSET_NOTE}</p>}
    </>}
  </section>;
}
