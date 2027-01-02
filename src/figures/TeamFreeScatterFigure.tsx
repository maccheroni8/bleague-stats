import { useHalfRange } from "../lib/useHalfRange";
import { useMemo, useRef, useState } from 'react';
import { useTeamLogoUrl } from "../lib/useTeamLogoUrl";
import { fetchTeams, fetchTeamGameLogs, fetchDivisionHistory } from '../lib/data';
import { useJsonData } from '../lib/useJsonData';
import { enumParam, situationalParam, useUrlState, type UrlCodec } from "../lib/urlState";
import { figurePeriodHead, FIGURE_PERIOD_PARAM, figurePeriodActive, figurePeriodAxis, figurePeriodIsSubset, figurePeriodLabels, FIGURE_TEAM_SUBSET_NOTE, useFigureTeamPeriod } from '../lib/figurePeriod';
import { gameTypeAxis, inSecondRow, situationalAxes, type FilterAxis } from '../lib/filterAxes';
import { GAME_TYPE_PARAM } from '../lib/urlFilterParams';
import type { SituationalFilter } from '../lib/situational';
import { type SeasonGameTypeFilter } from '../../shared/gameType';
import { seasonGameTypeLabels } from '../lib/postseasonLabels';
import { situationalFilterLabels } from '../lib/conditionLabels';
import { DIVISION_RATING_COLORS } from '../lib/figureRatings';
import {
  buildFreeRows, DEFAULT_FREE_X, DEFAULT_FREE_Y, freeAxisDomain, freeCategoryBlock, freeColumn, freeItemName, freeItems, freeTickText,
  inferFreeAxis, isFixedItem, isOpponentStrengthItem, isWinPctItem, resolveFreeItem, WINPCT_COND_ITEM_ID, WINPCT_ITEM_ID, type FreeColumn, type FreeItem, type FreeRow,
} from '../lib/figureTeamFree';
import { venueAxis, venueCodec, venueConditionLabel } from '../lib/figureVenue';
import { defaultInvert, invertCodec, invertedName } from '../lib/figureInvert';
import { invertAxis } from './axisInvert';
import { applyAxisRange, axisRangeCodec, inAxisDomain, MAX_AXIS_TICKS, NO_AXIS_RANGE } from '../lib/figureAxisRange';
import { effectiveOverlap, NO_OVERLAP, orderByOverlap, OVERLAP_HIGHLIGHT, overlapCodec } from '../lib/figureOverlap';
import { buildTrend, trendAxis, trendCodec, trendText } from '../lib/figureTrend';
import { useMediaQuery } from '../lib/useMediaQuery';
import { axisRangeAxis } from './axisRangeAxis';
import { overlapOrderAxis } from './overlapOrderAxis';
import { isTovBallKey, needsTovBalls, tovBallsBlock, TOV_BALLS_FAILED, useTovBalls } from '../lib/tovBalls';
import { useOpponentStrengths } from './useOpponentStrengths';
import {
  condAvailable, condCodec, condRecords, condWinLabel, DEFAULT_COND, MIN_GAMES_MAX, minGamesCodec, parseCondSpec, rateText, recordText, sameCond, condSpecToText, type CondEnv, type CondRecord, type CondSpec,
} from '../lib/figureCondWinPct';
import { useCondEnv } from '../lib/useCondEnv';
import { EligibilitySlider } from '../components/EligibilitySlider';
import { CondPicker } from './CondPicker';
import { ONE_RANKING_FORCED_TOV_REASON, ONE_RANKING_SHOOTING_REASON } from '../lib/leagueAvailability';
import { TEAM_PERSPECTIVE_LABELS } from '../lib/teamStatsColumns';
import { useTeamLabel, teamNameSortValue } from '../lib/teamLabel';
import { teamShortName } from '../../shared/teamNames';
import { canonicalStatKey } from '../lib/statKeyAliases';
import { FilterBar } from '../components/FilterBar';
import { ExportTarget } from '../components/ExportTarget';
import { ConditionTitle } from '../components/ConditionTitle';
import { ResponsiveTeamName } from '../components/ResponsiveTeamName';
import { TeamLogo } from '../components/TeamLogo';
import { SortableTable, type Column } from '../components/SortableTable';
import { FigureExportButton } from './FigureExport';
import { AxisScatter } from './AxisScatter';
import type { FigureProps } from './catalog';
import { useHighlightClubs } from './highlightClubs';
import { highlightAxis } from './highlightAxis';
import './RatingsScatterFigure.css';
import { figureScopeExtras, figureScopeLabels, isFigureRangeOption, useFigureBiweek } from "./figureBiweek";
import { useFigureTeamSituation } from "./figureSituation";

const DEFAULT: SituationalFilter = { range: { kind: 'all' } };
const rangeCodec: UrlCodec<SituationalFilter> = {
  keys: ['rng'],
  read: p => { const range = situationalParam.read(p)?.range; return range && (range.kind !== 'recent' || range.n === 5 || range.n === 10) ? { range } : undefined; },
  write: (p, v) => situationalParam.write(p, { range: v.range }),
};
const gameCodec = { ...enumParam<SeasonGameTypeFilter>('gt', ['regular', 'playoff', 'both'], 'regular'), read: GAME_TYPE_PARAM.read };
// 項目は `fx`（横軸）・`fy`（縦軸）。以前の「シュート% × 試投数」のURL（shx・shy・v）も同じ組み合わせで開く
const LEGACY_X: Record<string, string> = { fga: 'traditional.fga', '2pa': 'traditional.2pa', '3pa': 'traditional.3pa', fta: 'traditional.fta' };
const LEGACY_Y: Record<string, string> = { fg: 'traditional.fgpct', '2p': 'traditional.2ppct', '3p': 'traditional.3ppct', ft: 'traditional.ftpct', efg: 'advanced.efg', ts: 'advanced.ts' };
const itemCodec = (key: string, legacyKey: string, legacy: Record<string, string>, fallback: string): UrlCodec<string> => ({
  keys: [key, legacyKey],
  read: p => { const v = p.get(key); return v !== null ? canonicalStatKey(v) : legacy[p.get(legacyKey) ?? '']; },
  write: (p, v) => { if (v !== fallback) p.set(key, v); },
});
const invXCodec = invertCodec('fxi'), invYCodec = invertCodec('fyi');
const rangeXCodec = axisRangeCodec('fxr'), rangeYCodec = axisRangeCodec('fyr'), overlapOrderCodec = overlapCodec('for');
const xCodec = itemCodec('fx', 'shx', LEGACY_X, DEFAULT_FREE_X);
const yCodec = itemCodec('fy', 'shy', LEGACY_Y, DEFAULT_FREE_Y);
const isTovBallItem = (item: FreeItem) => item.category === 'misc' && isTovBallKey(item.key);
type Persp = 'own' | 'opp' | 'diff';
const PERSPS: readonly Persp[] = ['own', 'opp', 'diff'];
interface PerspPair { x: Persp; y: Persp }
const DEFAULT_PERSP: PerspPair = { x: 'own', y: 'own' };
const perspCodec: UrlCodec<PerspPair> = {
  keys: ['fxv', 'fyv', 'v'],
  read: p => {
    const pick = (k: string) => PERSPS.find(v => v === p.get(k));
    const legacy = pick('v') ?? 'own';
    return { x: pick('fxv') ?? legacy, y: pick('fyv') ?? legacy };
  },
  write: (p, v) => { if (v.x !== 'own') p.set('fxv', v.x); if (v.y !== 'own') p.set('fyv', v.y); },
};
const condXCodec = condCodec('fxc'), condYCodec = condCodec('fyc');
const WIN_AXIS = { unit: 'rate' as const, scale: 1, signed: false, digits: 3 };
/** 勝率の軸の列（条件なし・条件付き）。値は条件別順位表と同じ部品で数えた勝敗から */
function winColumn(item: FreeItem, label: string, records: ReadonlyMap<string, CondRecord> | null): FreeColumn {
  const rec = (r: FreeRow) => records?.get(r.teamId);
  const rate = (r: FreeRow) => rec(r)?.rate ?? null;
  return {
    key: item.key, label, axis: WIN_AXIS, value: rate,
    text: r => { const v = rate(r); return v === null ? '-' : rateText(v); },
    detail: r => { const v = rec(r); return !v || v.rate === null ? '-' : `${rateText(v.rate)}（${recordText(v.wins, v.losses)}）`; },
  };
}
const modeCodec = enumParam<'perGame' | 'total'>('shm', ['perGame', 'total'], 'perGame', { total: 'tot' });

export function TeamLogoPoint({ teamId, teamName, division, label, emphasized = false, expanded, left, top, onSelect, onDismiss }: {
  teamId: string; teamName: string; division?: string; label: string; emphasized?: boolean; expanded: boolean; left: number; top: number; onSelect: () => void; onDismiss: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const logoUrl = useTeamLogoUrl();
  return <button className={`ratings-point team-logo-point${emphasized ? ' is-emphasized' : ''}${expanded ? ' is-expanded' : ''}`} style={{ left: `${left}%`, top: `${top}%`, borderColor: DIVISION_RATING_COLORS[(division ?? 'unknown') as keyof typeof DIVISION_RATING_COLORS] }}
    aria-label={label} onPointerEnter={e => { if (e.pointerType === 'mouse') onSelect(); }} onPointerLeave={e => { if (e.pointerType === 'mouse') onDismiss(); }} onFocus={onSelect} onBlur={onDismiss} onClick={onSelect}>
    {failed ? <span className="ratings-fallback">{teamShortName(teamId, teamName)}</span> : <img src={logoUrl(teamId)} alt="" loading="eager" onError={() => setFailed(true)} />}
  </button>;
}

export default function TeamFreeScatterFigure({ season, category }: FigureProps) {
  const [gameType, setGameType] = useUrlState(gameCodec, 'regular');
  const [urlFilter, setFilter] = useUrlState(rangeCodec, DEFAULT);
  const half = useHalfRange(season, category, urlFilter, setFilter, gameType);
  const filter = half.filter;
  const bw = useFigureBiweek(season, category, filter, gameType);
  const [yId, setYId] = useUrlState(yCodec, DEFAULT_FREE_Y);
  const [xId, setXId] = useUrlState(xCodec, DEFAULT_FREE_X);
  const [persp, setPersp] = useUrlState(perspCodec, DEFAULT_PERSP);
  const [mode, setMode] = useUrlState(modeCodec, 'perGame');
  const [condX, setCondX] = useUrlState(condXCodec, DEFAULT_COND);
  const [condY, setCondY] = useUrlState(condYCodec, DEFAULT_COND);
  const [minGames, setMinGames] = useUrlState(minGamesCodec, 0);
  const [venue, setVenue] = useUrlState(venueCodec, 'all');
  const [periodParam, setPeriod] = useUrlState(FIGURE_PERIOD_PARAM, 'all');
  const [invX, setInvX] = useUrlState(invXCodec, false);
  const [invY, setInvY] = useUrlState(invYCodec, false);
  const [rangeX, setRangeX] = useUrlState(rangeXCodec, NO_AXIS_RANGE);
  const [rangeY, setRangeY] = useUrlState(rangeYCodec, NO_AXIS_RANGE);
  const [overlap, setOverlap] = useUrlState(overlapOrderCodec, NO_OVERLAP);
  const [trendOn, setTrendOn] = useUrlState(trendCodec, 'off');
  const narrow = useMediaQuery('(max-width: 560px)');
  const [hover, setHover] = useState<string | null>(null);
  const target = useRef<HTMLDivElement>(null), teamLabel = useTeamLabel();
  const request = useJsonData(async () => {
    const teams = await fetchTeams(season, category);
    const [divisions, entries] = await Promise.all([fetchDivisionHistory().catch(() => null), Promise.all(teams.map(async team => {
      try { return [team.teamId, await fetchTeamGameLogs(season, team.teamId, category)] as const; } catch { return [team.teamId, null] as const; }
    }))]);
    return { teams, divisions, missing: entries.filter(([, l]) => l === null).length, logs: new Map(entries.map(([id, l]) => [id, l ?? []])) };
  }, [season, category]);
  const reasons = { shooting: ONE_RANKING_SHOOTING_REASON, forcedTurnovers: ONE_RANKING_FORCED_TOV_REASON, none: 'このシーズンのデータには対応していません' };
  // 区間（Q別・前後半・延長・クラッチタイム）を選んでいるとき、試合全体の記録でしか出せない項目（Forced TOV・勝率）は選べない
  const periodBlock = (item: FreeItem) => figurePeriodActive(periodParam) && (item.category === 'forcedTurnovers' || isWinPctItem(item))
    ? (item.category === 'forcedTurnovers' ? 'Forced TOV は試合全体の記録のため、区間（Q別・前後半・延長・クラッチタイム）は選べません。' : '勝率は試合全体の勝敗で数えるため、区間（Q別・前後半・延長・クラッチタイム）は選べません。') : undefined;
  const itemBlock = (item: FreeItem) => freeCategoryBlock(item.category, request.data?.teams ?? null, category, reasons) ?? (isTovBallItem(item) ? tovBallsBlock(season, category) : undefined) ?? periodBlock(item);
  const blocked = (id: string) => { const item = freeItems(season).find(i => i.id === id); return item ? itemBlock(item) : undefined; };
  // URL の項目が選べない（古い・B.ONE で出せない）ときは、初期の項目で描く
  const xItem = resolveFreeItem(blocked(xId) ? undefined : xId, season, DEFAULT_FREE_X), yItem = resolveFreeItem(blocked(yId) ? undefined : yId, season, DEFAULT_FREE_Y);
  const seasonTotals = xItem.category === 'shooting' || yItem.category === 'shooting';
  // Shooting はシーズン全体の値のため区間は効かない
  const period = seasonTotals ? 'all' as const : periodParam;
  const pp = useFigureTeamPeriod(season, category, period);
  // LIVETOV・DEADTOV を軸か重なり順で使うときだけ、ライブ／デッドの記録を読む
  const usesBalls = [xItem, yItem, ...overlap.flatMap(r => freeItems(season).filter(i => i.id === r?.item))].some(i => isTovBallItem(i) && needsTovBalls(i.key, period));
  const balls = useTovBalls(season, usesBalls, category);
  // 相手の強さは、順位表と同じ材料を読んで同じ関数で出す（シーズン全体の値。期間・会場の絞り込みは効かない）
  const usesStrength = isOpponentStrengthItem(xItem) || isOpponentStrengthItem(yItem);
  const strengths = useOpponentStrengths(season, category, usesStrength);
  // 勝率の軸（条件なし・条件付き）は、条件別順位表と同じ材料（結果だけの試合を含む）で数える
  const overlapWin = overlap.some(r => r && r.item !== OVERLAP_HIGHLIGHT && (r.item === WINPCT_ITEM_ID || r.item === WINPCT_COND_ITEM_ID));
  const usesWin = isWinPctItem(xItem) || isWinPctItem(yItem) || overlapWin;
  const { env, loading: envLoading } = useCondEnv({ season, league: category, teams: request.data?.teams, logs: request.data?.logs, enabled: usesWin && !!request.data && !request.data.missing });
  const specOf = (spec: CondSpec) => (env && condAvailable(env, spec) ? spec : DEFAULT_COND);
  const cx = specOf(condX), cy = specOf(condY);
  const scope = useMemo(() => ({ range: seasonTotals ? { kind: 'all' as const } : filter.range, gameType: seasonTotals ? 'regular' as const : gameType, venue: seasonTotals ? 'all' as const : venue }), [seasonTotals, filter, gameType, venue]);
  const teamIds = useMemo(() => (request.data?.teams ?? []).map(t => t.teamId), [request.data]);
  const recordsFor = (item: FreeItem, spec: CondSpec) => (!env || !isWinPctItem(item) ? null : condRecords(env, teamIds, scope, item.id === WINPCT_COND_ITEM_ID ? spec : null));
  const recX = useMemo(() => recordsFor(xItem, cx), [env, teamIds, scope, xItem.id, condSpecToText(cx)]);
  const recY = useMemo(() => recordsFor(yItem, cy), [env, teamIds, scope, yItem.id, condSpecToText(cy)]);
  const winName = (item: FreeItem, spec: CondSpec, e: CondEnv | null) => (item.id === WINPCT_COND_ITEM_ID && e ? condWinLabel(e, spec) : item.label);
  const ts = useFigureTeamSituation({ season, category, gameType, range: filter.range, logs: request.data?.logs, biweekPeriods: bw.periods, disabledReason: seasonTotals ? 'Shooting はレギュラーシーズン全体の値のため、シチュエーションの絞り込みは効きません。' : undefined });
  const model = useMemo(() => request.data && !ts.waiting && !request.data.missing && !pp.waiting && !balls.loading ? buildFreeRows(request.data.teams, (seasonTotals ? request.data.logs : ts.apply(request.data.logs)), request.data.divisions, { season, category, range: filter.range, gameType, seasonTotals, venue, period, periodSource: pp.source, tovBalls: balls.source, strength: strengths.data ? { sofar: strengths.data.sofar, remaining: strengths.data.remaining } : undefined }) : null,
    [ts.apply, ts.waiting, request.data, season, category, filter, gameType, seasonTotals, venue, strengths.data, period, pp.source, pp.waiting, balls.source, balls.loading]);
  const hl = useHighlightClubs({ season, category, teams: request.data?.teams ?? [], divisionOf: id => request.data?.divisions?.[category]?.[season]?.[id] });
  const fm = mode as 'perGame' | 'total';
  const xWin = isWinPctItem(xItem), yWin = isWinPctItem(yItem);
  const xFixed = isFixedItem(xItem), yFixed = isFixedItem(yItem);
  const xCol = xWin ? winColumn(xItem, winName(xItem, cx, env), recX) : freeColumn(xItem, persp.x, fm, season)!, yCol = yWin ? winColumn(yItem, winName(yItem, cy, env), recY) : freeColumn(yItem, persp.y, fm, season)!;
  const px: Persp = xFixed ? 'own' : persp.x, py: Persp = yFixed ? 'own' : persp.y;
  const rows = model?.rows ?? [];
  const xKind = inferFreeAxis(xCol, rows), yKind = inferFreeAxis(yCol, rows);
  // 条件付きの勝率の軸は、その条件の試合数が下限に届かないチームの点を出さない（試合が0のチームは勝率が無いので出ない）
  const underMin = (rec: ReadonlyMap<string, CondRecord> | null, item: FreeItem, r: FreeRow) => item.id === WINPCT_COND_ITEM_ID && (rec?.get(r.teamId)?.games ?? 0) < minGames;
  const points = rows.flatMap(r => {
    const x = xCol.value(r), y = yCol.value(r);
    return x === null || y === null || underMin(recX, xItem, r) || underMin(recY, yItem, r) ? [] : [{ id: r.teamId, x: x * xKind.scale, y: y * yKind.scale, team: r }];
  });
  const usesCond = xItem.id === WINPCT_COND_ITEM_ID || yItem.id === WINPCT_COND_ITEM_ID;
  const excluded = rows.length - points.length;
  // 勝率の軸のリーグ平均の線は、表示しているチームの単純平均
  const meanOf = (vals: number[]) => (vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null);
  const leagueValue = (col: typeof xCol, kind: typeof xKind, win: boolean, axis: 'x' | 'y') => {
    if (win) return meanOf(points.map(p => p[axis]));
    const v = model?.league ? col.value(model.league) : null;
    return v === null ? null : v * kind.scale;
  };
  const avgX = leagueValue(xCol, xKind, xWin, 'x'), avgY = leagueValue(yCol, yKind, yWin, 'y');
  // 傾向線は平均線と同じチームで計算する（範囲外のチームも含む。強調・目盛りでは変わらない）
  const trend = trendOn === 'on' ? buildTrend(points) : undefined;
  const maxTicks = narrow ? MAX_AXIS_TICKS.narrow : MAX_AXIS_TICKS.wide;
  const xApplied = applyAxisRange(freeAxisDomain([...points.map(p => p.x), avgX], xKind, px === 'diff'), rangeX, xKind, maxTicks), yApplied = applyAxisRange(freeAxisDomain([...points.map(p => p.y), avgY], yKind, py === 'diff'), rangeY, yKind, maxTicks);
  const xDomain = xApplied.domain, yDomain = yApplied.domain;
  // 手で決めた範囲の外のチームは図に出さない（一覧には残す）。重なり順は、あとに描くほど上に出る（重なり順の項目は自チームの値）
  const inView = points.filter(p => inAxisDomain(p.x, xDomain) && inAxisDomain(p.y, yDomain));
  const hiddenCount = points.length - inView.length;
  const overlapItem = (id: string) => freeItems(season).find(i => i.id === id && !itemBlock(i));
  const overlapRules = effectiveOverlap(overlap, id => !!overlapItem(id));
  const overlapRecords = useMemo(() => {
    const out = new Map<string, ReadonlyMap<string, CondRecord> | null>();
    if (!env) return out;
    for (const r of overlap) if (r && (r.item === WINPCT_ITEM_ID || r.item === WINPCT_COND_ITEM_ID)) out.set(r.item, condRecords(env, teamIds, scope, r.item === WINPCT_COND_ITEM_ID ? (xItem.id === WINPCT_COND_ITEM_ID ? cx : yItem.id === WINPCT_COND_ITEM_ID ? cy : DEFAULT_COND) : null));
    return out;
  }, [env, teamIds, scope, overlap, xItem.id, yItem.id, condSpecToText(cx), condSpecToText(cy)]);
  const plotted = orderByOverlap(inView, overlapRules, (r, p) => {
    if (r.item === OVERLAP_HIGHLIGHT) return hl.has([p.team.teamId]) ? 1 : 0;
    const item = overlapItem(r.item);
    if (!item) return null;
    if (isWinPctItem(item)) return overlapRecords.get(item.id)?.get(p.team.teamId)?.rate ?? null;
    return freeColumn(item, 'own', fm, season)?.value(p.team) ?? null;
  });
  const tip = inView.find(p => p.id === hover);
  const yBase = yWin ? winName(yItem, cy, env) : freeItemName(yItem, py), xBase = xWin ? winName(xItem, cx, env) : freeItemName(xItem, px);
  // 反転している軸の名前には「（反転）」を付ける（軸の見出し・タイトル・保存画像）。一覧の見出しは項目の名前のまま
  const yName = invertedName(yBase, invY), xName = invertedName(xBase, invX);
  const detailOf = (col: typeof xCol, r: FreeRow) => (col.detail ? col.detail(r) : col.text(r));
  const unitText = (kind: typeof xKind, p: Persp) => kind.unit === 'percent' ? (p === 'diff' ? '（差・ポイント）' : '') : '';
  const rangeReason = seasonTotals ? 'Shooting はレギュラーシーズン全体の値のため、期間・試合種別・会場の絞り込みは効きません。' : undefined;
  const rangeAxes = situationalAxes(filter, v => setFilter({ range: v.range }), { biweekPeriods: bw.periods, halves: half.halves, playoffOnly: half.playoffOnly }).filter(a => a.id === 's.range' || (filter.range.kind === 'dateRange' && (a.id === 's.dateStart' || a.id === 's.dateEnd')))
    .map(a => a.kind === 'select' ? { ...a, options: a.options.filter(isFigureRangeOption), disabledReason: rangeReason } : { ...a, tier: 'primary' as const, disabledReason: rangeReason });
  // 項目を選んだら、小さいほど良い項目なら反転のチェックを自動で入れる（そうでなければ外す。あとから手で変えられる）
  const pickItem = (id: string, persp: Persp, setId: (v: string) => void, setInv: (v: boolean) => void, setRange: (v: typeof NO_AXIS_RANGE) => void) => { const item = freeItems(season).find(i => i.id === id); setId(id); setRange(NO_AXIS_RANGE); setInv(!!item && !isFixedItem(item) && defaultInvert(item.key, persp === 'opp' ? 'opp' : 'own')); };
  const itemAxis = (id: string, label: string, value: string, defaultValue: string, onChange: (v: string) => void): FilterAxis => ({
    kind: 'select', id, label, tier: 'primary', value, defaultValue,
    options: freeItems(season).map(i => { const reason = itemBlock(i); return { value: i.id, label: i.label, group: i.categoryLabel, disabled: !!reason, disabledReason: reason }; }),
    onChange,
  });
  const perspAxis = (id: string, label: string, value: Persp, onChange: (v: Persp) => void): FilterAxis => ({
    kind: 'select', id, label, tier: 'primary', value, defaultValue: 'own', options: PERSPS.map(v => ({ value: v, label: TEAM_PERSPECTIVE_LABELS[v] })), onChange: v => onChange(v as Persp),
  });
  const minGamesAxis: FilterAxis = {
    kind: 'popover', id: 'freeMinGames', label: '条件の試合数', tier: 'primary', value: String(minGames), defaultValue: '0', onChange: () => setMinGames(0),
    summary: minGames > 0 ? `${minGames}試合以上` : '指定なし', chipValue: `${minGames}試合以上`,
    content: <EligibilitySlider label="条件の試合数" value={minGames} min={0} max={MIN_GAMES_MAX} step={1} format={v => `${v}試合`} onChange={setMinGames} />,
  };
  const axes: FilterAxis[] = inSecondRow([...rangeAxes, ts.axis, gameTypeAxis(gameType, setGameType, season, { disabledReason: rangeReason }), figurePeriodAxis(periodParam, setPeriod, rangeReason),
    itemAxis('freeY', '縦軸', yItem.id, DEFAULT_FREE_Y, v => pickItem(v, persp.y, setYId, setInvY, setRangeY)), ...(yFixed ? [] : [perspAxis('freeYPersp', '縦軸の視点', persp.y, v => { setPersp(p => ({ ...p, y: v })); setRangeY(NO_AXIS_RANGE); setInvY(defaultInvert(yItem.key, v === 'opp' ? 'opp' : 'own')); })]),
    invertAxis({ id: 'freeYInvert', label: '縦軸の反転', checked: invY, onChange: setInvY }),
    axisRangeAxis({ id: 'freeYRange', label: '縦軸の目盛り', value: rangeY, onChange: setRangeY, kind: yKind, applied: yApplied, hiddenCount }),
    itemAxis('freeX', '横軸', xItem.id, DEFAULT_FREE_X, v => pickItem(v, persp.x, setXId, setInvX, setRangeX)), ...(xFixed ? [] : [perspAxis('freeXPersp', '横軸の視点', persp.x, v => { setPersp(p => ({ ...p, x: v })); setRangeX(NO_AXIS_RANGE); setInvX(defaultInvert(xItem.key, v === 'opp' ? 'opp' : 'own')); })]),
    invertAxis({ id: 'freeXInvert', label: '横軸の反転', checked: invX, onChange: setInvX }),
    axisRangeAxis({ id: 'freeXRange', label: '横軸の目盛り', value: rangeX, onChange: setRangeX, kind: xKind, applied: xApplied, hiddenCount }),
    venueAxis(venue, setVenue, rangeReason),
    ...(usesCond ? [minGamesAxis] : []),
    { kind: 'select', id: 'freeMode', label: '平均／合計', tier: 'primary', value: mode, defaultValue: 'perGame', options: [{ value: 'perGame', label: '1試合平均' }, { value: 'total', label: '合計' }], onChange: v => { setMode(v as 'perGame' | 'total'); setRangeX(NO_AXIS_RANGE); setRangeY(NO_AXIS_RANGE); } },
    trendAxis(trendOn, setTrendOn), highlightAxis(hl.axis),
    overlapOrderAxis({ id: 'freeOverlap', slots: overlap, onChange: setOverlap, options: freeItems(season).map(i => { const reason = itemBlock(i); return { value: i.id, label: i.label, group: i.categoryLabel, disabled: !!reason, reason }; }) })],
    ['freeY', 'freeYPersp', 'freeYInvert', 'freeYRange'], ['freeX', 'freeXPersp', 'freeXInvert', 'freeXRange', 'freeMinGames']);
  const [periodLabel] = situationalFilterLabels(seasonTotals ? { range: { kind: 'all' } } : filter, { season, gameType, biweekPeriods: bw.periods });
  const bwScope = seasonTotals ? { ...bw, scopeExtra: undefined, rangeLabel: undefined } : bw;
  const conditions = [...figureScopeLabels(season, periodLabel, bwScope), ...(!seasonTotals && ts.label ? [ts.label] : []), seasonGameTypeLabels(season)[seasonTotals ? 'regular' : gameType], ...(xFixed && yFixed ? [] : [mode === 'total' ? '合計' : '1試合平均']), ...figurePeriodLabels(period), ...(seasonTotals ? [] : venueConditionLabel(venue)), ...(usesStrength ? ['相手の強さはシーズン全体の値'] : []), ...(usesCond && minGames > 0 ? [`条件の試合数 ${minGames}試合以上`] : [])];
  const baseDate = { kind: 'season' as const, season, gameType: seasonTotals ? 'regular' as const : gameType };
  const columns: Column<FreeRow>[] = [
    { key: 'team', label: 'チーム', align: 'left', sortValue: p => teamNameSortValue(p.teamId, p.teamName), render: p => <button className="ratings-team-button" onClick={() => setHover(p.teamId)}><TeamLogo teamId={p.teamId} size={20} /><ResponsiveTeamName teamId={p.teamId} name={p.teamName} /></button> },
    { key: 'g', label: 'G', sortValue: p => p.games },
    { key: 'y', label: yBase, sortValue: p => yCol.value(p) ?? Number.NaN, render: p => detailOf(yCol, p) },
    { key: 'x', label: xBase, sortValue: p => xCol.value(p) ?? Number.NaN, render: p => detailOf(xCol, p) },
  ];
  const pointRows = points.map(p => p.team);
  return <section aria-label={`${yBase} × ${xBase}`}>
    <FilterBar axes={axes} stateKey="figures:team-free-scatter" onClearAll={() => { ts.clear(); setFilter(DEFAULT); setGameType('regular'); setPeriod('all'); setYId(DEFAULT_FREE_Y); setXId(DEFAULT_FREE_X); setPersp(DEFAULT_PERSP); setVenue('all'); setInvX(false); setInvY(false); setRangeX(NO_AXIS_RANGE); setRangeY(NO_AXIS_RANGE); setOverlap(NO_OVERLAP); setTrendOn('off'); setMode('perGame'); setCondX(DEFAULT_COND); setCondY(DEFAULT_COND); setMinGames(0); hl.setIds([]); setHover(null); }} />
    {env && usesCond && <div className="cond-pickers">
      {yItem.id === WINPCT_COND_ITEM_ID && <CondPicker env={env} spec={cy} label="縦軸" onChange={setCondY} />}
      {xItem.id === WINPCT_COND_ITEM_ID && <CondPicker env={env} spec={cx} label="横軸" onChange={setCondX} />}
    </div>}
    {request.loading || pp.loading || balls.loading || (usesStrength && strengths.loading) || (usesWin && envLoading && !request.error) ? <p role="status">読み込み中…</p> : pp.failed ? <p role="alert">Q別の記録を読み込めませんでした。ページを読み直してください。</p> : balls.failed ? <p role="alert">{TOV_BALLS_FAILED}</p> : request.error || request.data?.missing ? <p role="alert">チームの試合データを読み込めませんでした。ページを読み直してください。</p> : !points.length || !model?.league ? <p className="empty-message">この条件で表示できるチームがありません。</p> : <>
      <FigureExportButton targetRef={target} filename={`${yBase}_${xBase}_${[...conditions, ...hl.fileLabels].join('_')}`} baseDate={baseDate} />
      <ExportTarget ref={target} className="ratings-export axis-scatter-export" baseDate={baseDate}>
        <ConditionTitle periodHead={figurePeriodHead(period)} title={`${yBase} × ${xBase}`} exportScopeExtra={figureScopeExtras(bwScope, seasonTotals ? undefined : ts.label)} exportScope={`${season}シーズン`} conditions={conditions} />
        <AxisScatter points={plotted} overlapOrdered={overlapRules.length > 0} xDomain={xDomain} yDomain={yDomain} xLabel={`${xName}${unitText(xKind, px)}`} yLabel={`${yName}${unitText(yKind, py)}`} zeroLines={px === 'diff' || py === 'diff'} xReversed={invX} yReversed={invY}
          trend={trend} trendLabel={trend && trendText(trend, 'チーム')}
          countLines={usesCond || hiddenCount > 0 ? [`表示 ${inView.length}チーム`, ...(usesCond && excluded > 0 ? [minGames > 0 ? `条件の試合数が${minGames}試合未満のチームは除く（${excluded}チーム）` : `条件の試合が無いチームは除く（${excluded}チーム）`] : []), ...(hiddenCount > 0 ? [`範囲外${hiddenCount}チーム`] : [])] : undefined}
          xTick={v => freeTickText(v, xKind, xDomain)} yTick={v => freeTickText(v, yKind, yDomain)}
          avgX={avgX} avgY={avgY} avgXText={xWin ? (avgX === null ? '-' : rateText(avgX)) : xCol.text(model.league)} avgYText={yWin ? (avgY === null ? '-' : rateText(avgY)) : yCol.text(model.league)} onDismiss={() => setHover(null)}
          renderMarker={(p, left, top) => <TeamLogoPoint key={p.id} teamId={p.team.teamId} teamName={p.team.teamName} division={p.team.division} emphasized={hl.has([p.team.teamId])} label={`${teamLabel(p.team.teamId, p.team.teamName)}：${yBase} ${detailOf(yCol, p.team)}、${xBase} ${detailOf(xCol, p.team)}`}
            expanded={hover === p.id} left={left} top={top} onSelect={() => setHover(p.id)} onDismiss={() => setHover(null)} />}
          tooltip={tip ? { point: tip, node: <><strong>{teamLabel(tip.team.teamId, tip.team.teamName)}</strong><span>{yBase} {detailOf(yCol, tip.team)} / {xBase} {detailOf(xCol, tip.team)}</span>{!usesWin && <span>{tip.team.games}試合</span>}</> } : null} />
      </ExportTarget>
      {figurePeriodIsSubset(period) && <p className="figure-notes export-hide">{FIGURE_TEAM_SUBSET_NOTE}</p>}
      <div className="table-scroll" tabIndex={0} role="region" aria-label="チーム一覧"><SortableTable columns={columns} rows={pointRows} rowKey={p => p.teamId} defaultSortKey="y" statScope="team"
        rowHighlightColor={p => hover === p.teamId || hl.has([p.teamId]) ? 'var(--accent)' : undefined} rowHighlightStrength={() => 'half'} /></div>
    </>}
  </section>;
}
