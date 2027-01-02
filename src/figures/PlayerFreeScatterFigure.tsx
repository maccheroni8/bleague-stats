import { isSeasonRatio } from "../lib/playerSituationScope";
import { useHalfRange } from "../lib/useHalfRange";
import { useMemo, useRef, useState } from 'react';
import { teamShortName } from '../../shared/teamNames';
import { TeamChipList } from '../components/TeamChip';
import { type SeasonGameTypeFilter } from '../../shared/gameType';
import { seasonGameTypeLabels } from '../lib/postseasonLabels';
import { canonicalStatKey } from '../lib/statKeyAliases';
import { enumParam, numberParam, situationalParam, useUrlState, type UrlCodec } from "../lib/urlState";
import { venueAxis, venueCodec, venueConditionLabel } from '../lib/figureVenue';
import { defaultInvert, invertCodec, invertedName } from '../lib/figureInvert';
import { invertAxis } from './axisInvert';
import { applyAxisRange, axisRangeCodec, inAxisDomain, MAX_AXIS_TICKS, NO_AXIS_RANGE } from '../lib/figureAxisRange';
import { effectiveOverlap, NO_OVERLAP, orderByOverlap, OVERLAP_HIGHLIGHT, overlapCodec } from '../lib/figureOverlap';
import { buildTrend, trendAxis, trendCodec, trendText } from '../lib/figureTrend';
import { useMediaQuery } from '../lib/useMediaQuery';
import { axisRangeAxis } from './axisRangeAxis';
import { overlapOrderAxis } from './overlapOrderAxis';
import { classificationAxis, gameTypeAxis, inSecondRow, situationalAxes, type FilterAxis } from '../lib/filterAxes';
import type { SituationalFilter } from '../lib/situational';
import { figureClassGroup } from '../lib/figureAge';
import { CLASSIFICATION_PARAM, GAME_TYPE_PARAM } from '../lib/urlFilterParams';
import { figureClassTitle, splitClassificationBlocked, SPLIT_CLASSIFICATION_UNAVAILABLE_REASON } from '../lib/classificationFilter';
import { situationalFilterLabels } from '../lib/conditionLabels';
import { useTeamLabel } from '../lib/teamLabel';
import { usePlayerLabel } from '../lib/playerLabel';
import { formatPct100 } from '../lib/format';
import { playerCountLines } from '../lib/figurePlayerCounts';
import { buildPlayerFigurePoints, passesRatio, type PlayerFigurePoint } from '../lib/figurePlayerPoints';
import { freeAxisDomain, freeTickText, inferFreeAxis } from '../lib/figureTeamFree';
import {
  DEFAULT_PLAYER_FREE_X, DEFAULT_PLAYER_FREE_Y, isPlayerFreeSeasonTotal, PLAYER_FREE_ON_COURT_REASON, playerFreeColumn, playerFreeItemBlock, playerFreeItems, resolvePlayerFreeItem,
} from '../lib/figurePlayerFree';
import { ONE_RANKING_SHOOTING_REASON } from '../lib/leagueAvailability';
import { statJa } from '../lib/statNames';
import { FilterBar } from '../components/FilterBar';
import { ExportTarget } from '../components/ExportTarget';
import { ConditionTitle } from '../components/ConditionTitle';
import { SortableTable, type Column } from '../components/SortableTable';
import { FigureExportButton } from './FigureExport';
import { ratioEligibilityAxis, ratioMaxParam } from './eligibilityAxis';
import { useFigureAchievable } from './useFigureAchievable';
import { eligibilityLabels } from '../lib/conditionLabels';

import { figurePeriodHead, FIGURE_PERIOD_PARAM, FIGURE_PLAYER_ALL_GAME_ONLY_REASON, FIGURE_PLAYER_PERIOD_FOUL_REASON, figurePeriodAxis, figurePeriodLabels, figurePlayerEligibilityLabels, useFigurePlayerPeriod, withSubsetRatioReason } from '../lib/figurePeriod';
import { ScorerPhoto } from './TopScorersFigure';
import { AxisScatter } from './AxisScatter';
import { usePlayerFigureData } from './usePlayerFigureData';
import { usePlayerFigureFilter } from './usePlayerFigureFilter';
import { useHighlightClubs } from './highlightClubs';
import { highlightAxis } from './highlightAxis';
import { usePlayerHighlight } from './usePlayerHighlight';
import type { FigureProps } from './catalog';
import './RatingsScatterFigure.css';
import './TopScorersFigure.css';
import { figureScopeExtras, figureScopeLabels, isFigureRangeOption, useFigureBiweek } from "./figureBiweek";
import { useFigurePlayerSituation } from "./figurePlayerSituation";
import { figureRatioLabels } from "./eligibilityAxis";

const DEFAULT: SituationalFilter = { range: { kind: 'all' } };
const DEFAULT_RATIO = 85;
const rangeCodec: UrlCodec<SituationalFilter> = {
  keys: ['rng'],
  read: p => { const range = situationalParam.read(p)?.range; return range && (range.kind !== 'recent' || range.n === 5 || range.n === 10) ? { range } : undefined; },
  write: (p, v) => situationalParam.write(p, { range: v.range }),
};
const gameCodec = { ...enumParam<SeasonGameTypeFilter>('gt', ['regular', 'playoff', 'both'], 'regular'), read: GAME_TYPE_PARAM.read };
const itemCodec = (key: string, fallback: string): UrlCodec<string> => ({
  keys: [key],
  read: p => { const v = p.get(key); return v === null ? undefined : canonicalStatKey(v); },
  write: (p, v) => { if (v !== fallback) p.set(key, v); },
});
const yCodec = itemCodec('py', DEFAULT_PLAYER_FREE_Y);
const xCodec = itemCodec('px', DEFAULT_PLAYER_FREE_X);
const invXCodec = invertCodec('pxi'), invYCodec = invertCodec('pyi');
const rangeXCodec = axisRangeCodec('pxr'), rangeYCodec = axisRangeCodec('pyr'), overlapOrderCodec = overlapCodec('por');
/** 写真の大きさ。s＝小（これまでの大きさ）、m＝中（これまでの強調の大きさ。初期） */
const sizeCodec = enumParam<'s' | 'm'>('psz', ['s', 'm'], 'm');
const modeCodec = enumParam<'perGame' | 'total'>('pam', ['perGame', 'total'], 'perGame', { total: 'tot' });
const ratioCodec = numberParam('pag', DEFAULT_RATIO, { min: 0, max: 100 });
const ratioMaxCodec = ratioMaxParam('pagx');

/** 平均線の値の文字（率は%、時間は分:秒、そのほかは小数第2位） */
const avgText = (v: number, kind: ReturnType<typeof inferFreeAxis>) => kind.unit === 'time' ? freeTickText(v, kind, { min: 0, max: 0, step: 1, ticks: [] }) : `${v.toFixed(2)}${kind.unit === 'percent' ? '%' : ''}`;

export default function PlayerFreeScatterFigure({ season, category }: FigureProps) {
  const [gameType, setGameType] = useUrlState(gameCodec, 'regular');
  const [urlFilter, setFilter] = useUrlState(rangeCodec, DEFAULT);
  const half = useHalfRange(season, category, urlFilter, setFilter, gameType);
  const filter = half.filter;
  const bw = useFigureBiweek(season, category, filter, gameType);
  const [classification, setClassification] = useUrlState(CLASSIFICATION_PARAM, 'all');
  const [yId, setYId] = useUrlState(yCodec, DEFAULT_PLAYER_FREE_Y);
  const [xId, setXId] = useUrlState(xCodec, DEFAULT_PLAYER_FREE_X);
  const [mode, setMode] = useUrlState(modeCodec, 'perGame');
  const [venue, setVenue] = useUrlState(venueCodec, 'all');
  const [period, setPeriod] = useUrlState(FIGURE_PERIOD_PARAM, 'all');
  const pp = useFigurePlayerPeriod(season, category, period);
  const [invX, setInvX] = useUrlState(invXCodec, false);
  const [invY, setInvY] = useUrlState(invYCodec, false);
  const [rangeX, setRangeX] = useUrlState(rangeXCodec, NO_AXIS_RANGE);
  const [rangeY, setRangeY] = useUrlState(rangeYCodec, NO_AXIS_RANGE);
  const [overlap, setOverlap] = useUrlState(overlapOrderCodec, NO_OVERLAP);
  const [trendOn, setTrendOn] = useUrlState(trendCodec, 'off');
  const narrow = useMediaQuery('(max-width: 560px)');
  const [minRatio, setMinRatio] = useUrlState(ratioCodec, DEFAULT_RATIO);
  const [maxRatio, setMaxRatio] = useUrlState(ratioMaxCodec, 100);
  const [photoSize, setPhotoSize] = useUrlState(sizeCodec, 'm');
  const [hover, setHover] = useState<string | null>(null);
  const target = useRef<HTMLDivElement>(null), teamLabel = useTeamLabel();
  const request = usePlayerFigureData(season, category);
  const players = request.data?.players ?? null;
  const reasons = { shooting: ONE_RANKING_SHOOTING_REASON, onCourt: (label: string) => PLAYER_FREE_ON_COURT_REASON(statJa(label)), none: 'このシーズンのデータには対応していません', allGameOnly: FIGURE_PLAYER_ALL_GAME_ONLY_REASON, periodFoul: FIGURE_PLAYER_PERIOD_FOUL_REASON };
  const blocked = (id: string) => { const item = playerFreeItems(season).find(i => i.id === id); return item ? playerFreeItemBlock(item, players, category, reasons, season, period !== 'all') : undefined; };
  // URL の項目が選べない（古い・B.ONE で出せない）ときは、初期の項目で描く
  const xItem = resolvePlayerFreeItem(blocked(xId) ? undefined : xId, season, DEFAULT_PLAYER_FREE_X), yItem = resolvePlayerFreeItem(blocked(yId) ? undefined : yId, season, DEFAULT_PLAYER_FREE_Y);
  const seasonTotals = isPlayerFreeSeasonTotal(xItem) || isPlayerFreeSeasonTotal(yItem);
  // シーズン通算の項目（Shooting・PER）では、期間と同じく場面も効かない
  const ps = useFigurePlayerSituation({ season, category, biweekPeriods: bw.periods, range: seasonTotals ? { kind: 'all' } : filter.range, biweekSelected: !seasonTotals && !!bw.scopeExtra, gameType: seasonTotals ? 'regular' : gameType, venue: seasonTotals ? 'all' : venue, disabledReason: seasonTotals ? 'Shooting・PER はシーズン通算の値のため、シチュエーションは選べません。' : undefined });
  const m = mode as 'perGame' | 'total';
  const base = useMemo(() => request.data && !pp.waiting && !ps.waiting ? buildPlayerFigurePoints(request.data, { season, category, range: seasonTotals ? { kind: 'all' } : filter.range, gameType: seasonTotals ? 'regular' : gameType, classification, venue: seasonTotals ? 'all' : venue, period, periodSource: pp.source, tenure: ps.tenure }) : [],
    [request.data, season, category, filter, gameType, classification, seasonTotals, venue, period, pp.source, pp.waiting, ps.tenure, ps.waiting]);
  const teams = request.data?.teams ?? [];
  const divisionOf = (id: string) => request.data?.divisions?.[category]?.[season]?.[id];
  const ach = useFigureAchievable(season, category, { range: seasonTotals ? { kind: 'all' } : filter.range, gameType: seasonTotals ? 'regular' : gameType });
  // 場面・バイウィークの区間を選んでいるときは「達成可能」を使わない（DESIGN.md 533章）
  const achOn = ach.achievable && isSeasonRatio(ps.ratioScope), achRemaining = isSeasonRatio(ps.ratioScope) ? ach.remaining : undefined;
  const ratioPassed = useMemo(() => base.filter(p => passesRatio(p, minRatio, maxRatio, achRemaining)), [base, minRatio, maxRatio, achRemaining]);
  const pf = usePlayerFigureFilter({ season, category, teams, divisionOf, ratioPassed, rankBase: base, clubKey: 'pcl', legacyDivisionKey: 'dv', axisId: 'pfreeClubs' });
  const eligible = pf.eligible;
  const xCol = playerFreeColumn(xItem, m, season)!, yCol = playerFreeColumn(yItem, m, season)!;
  const points = useMemo(() => eligible.flatMap(p => { const x = xCol.value(p), y = yCol.value(p); return x === null || y === null ? [] : [{ id: p.id, x, y, p }]; }), [eligible, xCol, yCol]);
  const xKind = inferFreeAxis(xCol, points.map(s => s.p)), yKind = inferFreeAxis(yCol, points.map(s => s.p));
  const items = points.map(s => ({ ...s, x: s.x * xKind.scale, y: s.y * yKind.scale }));
  const mean = (values: number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  const avgX = mean(items.map(i => i.x)), avgY = mean(items.map(i => i.y));
  // 傾向線は平均線と同じ選手で計算する（範囲外の選手も含む。強調・目盛りでは変わらない）
  const trend = trendOn === 'on' ? buildTrend(items) : undefined;
  const maxTicks = narrow ? MAX_AXIS_TICKS.narrow : MAX_AXIS_TICKS.wide;
  const xApplied = applyAxisRange(freeAxisDomain([...items.map(i => i.x), avgX], xKind, false), rangeX, xKind, maxTicks), yApplied = applyAxisRange(freeAxisDomain([...items.map(i => i.y), avgY], yKind, false), rangeY, yKind, maxTicks);
  const xDomain = xApplied.domain, yDomain = yApplied.domain;
  // 手で決めた範囲の外の選手は図に出さない（一覧には残す）。重なり順は、あとに描くほど上に出る
  const inView = items.filter(i => inAxisDomain(i.x, xDomain) && inAxisDomain(i.y, yDomain));
  const hiddenCount = items.length - inView.length;
  const overlapColumn = (id: string) => { const item = playerFreeItems(season).find(i => i.id === id); return item && !blocked(item.id) ? playerFreeColumn(item, m, season) : undefined; };
  const overlapRules = effectiveOverlap(overlap, id => !!overlapColumn(id));
  const countLines = [...playerCountLines(inView.map(i => i.p.playerId), players ?? [], request.data?.registrations, classification), ...(hiddenCount ? [`範囲外${hiddenCount}人`] : [])];
  const playerLabel = usePlayerLabel(eligible.map(p => p.name));
  const tip = inView.find(i => i.id === hover);
  const hl = useHighlightClubs({ season, category, teams, divisionOf });
  const ph = usePlayerHighlight({ clubHas: hl.has, rankIndex: pf.rankIndex, points: pf.eligible, season, category, gameType: seasonTotals ? 'regular' : gameType });
  const plotted = orderByOverlap(inView, overlapRules, (r, i) => r.item === OVERLAP_HIGHLIGHT ? (ph.has(i.p.teamIds, i.p.playerId) ? 1 : 0) : overlapColumn(r.item)?.value(i.p) ?? null);
  const abbrOf = (id: string, p?: PlayerFigurePoint) => teamShortName(id, teams.find(t => t.teamId === id)?.teamName ?? p?.teamName ?? '');
  const abbr = (p: PlayerFigurePoint) => p.teamIds.map(id => teamShortName(id, teams.find(t => t.teamId === id)?.teamName ?? p.teamName)).join('・');
  const names = (p: PlayerFigurePoint) => p.teamIds.map(id => teamLabel(id, teams.find(t => t.teamId === id)?.teamName ?? p.teamName)).join('・');
  const yBase = yItem.label, xBase = xItem.label;
  // 反転している軸の名前には「（反転）」を付ける（軸の見出し・タイトル・保存画像）。一覧の見出しは項目の名前のまま
  const yName = invertedName(yBase, invY), xName = invertedName(xBase, invX);
  const rangeReason = seasonTotals ? 'Shooting・PER はシーズン通算の値のため、期間・試合種別・会場の絞り込みは効きません。' : undefined;
  const rangeAxes = situationalAxes(filter, v => setFilter({ range: v.range }), { biweekPeriods: bw.periods, halves: half.halves, playoffOnly: half.playoffOnly }).filter(a => a.id === 's.range' || (filter.range.kind === 'dateRange' && (a.id === 's.dateStart' || a.id === 's.dateEnd')))
    .map(a => a.kind === 'select' ? { ...a, options: a.options.filter(isFigureRangeOption), disabledReason: rangeReason } : { ...a, tier: 'primary' as const, disabledReason: rangeReason });
  // 項目を選んだら、小さいほど良い項目なら反転のチェックを自動で入れる（そうでなければ外す。あとから手で変えられる）
  const pickItem = (id: string, setId: (v: string) => void, setInv: (v: boolean) => void, setRange: (v: typeof NO_AXIS_RANGE) => void) => { const item = playerFreeItems(season).find(i => i.id === id); setId(id); setInv(!!item && defaultInvert(item.key)); setRange(NO_AXIS_RANGE); };
  const itemAxis = (id: string, label: string, value: string, defaultValue: string, onChange: (v: string) => void): FilterAxis => ({
    kind: 'select', id, label, tier: 'primary', value, defaultValue,
    options: playerFreeItems(season).map(i => { const reason = playerFreeItemBlock(i, players, category, reasons, season, period !== 'all'); return { value: i.id, label: i.label, group: i.categoryLabel, disabled: !!reason, disabledReason: reason }; }),
    onChange,
  });
  const axes: FilterAxis[] = inSecondRow([...rangeAxes, gameTypeAxis(gameType, setGameType, season, { disabledReason: rangeReason }), ps.axis, figurePeriodAxis(period, setPeriod, rangeReason),
    itemAxis('pfreeY', '縦軸', yItem.id, DEFAULT_PLAYER_FREE_Y, v => pickItem(v, setYId, setInvY, setRangeY)),
    invertAxis({ id: 'pfreeYInvert', label: '縦軸の反転', checked: invY, onChange: setInvY }),
    axisRangeAxis({ id: 'pfreeYRange', label: '縦軸の目盛り', value: rangeY, onChange: setRangeY, kind: yKind, applied: yApplied, hiddenCount }),
    itemAxis('pfreeX', '横軸', xItem.id, DEFAULT_PLAYER_FREE_X, v => pickItem(v, setXId, setInvX, setRangeX)),
    invertAxis({ id: 'pfreeXInvert', label: '横軸の反転', checked: invX, onChange: setInvX }),
    axisRangeAxis({ id: 'pfreeXRange', label: '横軸の目盛り', value: rangeX, onChange: setRangeX, kind: xKind, applied: xApplied, hiddenCount }),
    venueAxis(venue, setVenue, rangeReason),
    { kind: 'select', id: 'pfreeMode', label: '平均／合計', tier: 'primary', value: mode, defaultValue: 'perGame', options: [{ value: 'perGame', label: '1試合平均' }, { value: 'total', label: '合計' }], onChange: v => { setMode(v as 'perGame' | 'total'); setRangeX(NO_AXIS_RANGE); setRangeY(NO_AXIS_RANGE); } },
    classificationAxis(classification, setClassification, { season }),
    pf.clubAxis, pf.positionAxis, trendAxis(trendOn, setTrendOn), highlightAxis(hl.axis, ph, { value: photoSize, onChange: setPhotoSize }),
    overlapOrderAxis({ slots: overlap, onChange: setOverlap, options: playerFreeItems(season).map(i => { const reason = blocked(i.id); return { value: i.id, label: i.label, group: i.categoryLabel, disabled: !!reason, reason }; }) }),
    withSubsetRatioReason(ratioEligibilityAxis({ id: 'pfreeRatio', value: minRatio, max: maxRatio, defaultValue: DEFAULT_RATIO, onChange: (a, b) => { setMinRatio(a); setMaxRatio(b); }, achievable: ach.axis, ratioScope: ps.ratioScope }), period)], ['pfreeY', 'pfreeYInvert', 'pfreeYRange'], ['pfreeX', 'pfreeXInvert', 'pfreeXRange']);
  const [periodLabel] = situationalFilterLabels(seasonTotals ? { range: { kind: 'all' } } : filter, { season, gameType, biweekPeriods: bw.periods });
  const bwScope = seasonTotals ? { ...bw, scopeExtra: undefined, rangeLabel: undefined } : bw;
  const conditions = [...figureScopeLabels(season, periodLabel, bwScope), seasonGameTypeLabels(season)[seasonTotals ? 'regular' : gameType], ...(seasonTotals ? [] : [...figurePeriodLabels(period), ...venueConditionLabel(venue)]), ...(ps.label ? [ps.label] : []), mode === 'total' ? '合計' : '1試合平均',
    ...pf.labels, ...figurePlayerEligibilityLabels(period, figureRatioLabels(ps.ratioScope, eligibilityLabels({ gamesRatio: minRatio / 100, gamesRatioMax: maxRatio / 100, achievable: achOn })))].filter(Boolean);
  const classTitle = figureClassTitle(classification);
  const baseDate = { kind: 'season' as const, season, gameType: seasonTotals ? 'regular' as const : gameType };
  const pick = (p: PlayerFigurePoint) => setHover(p.id);
  type Row = typeof items[number];
  const columns: Column<Row>[] = [
    { key: 'player', label: '選手名（チーム）', align: 'left', sortValue: s => s.p.name, render: s => <button className="ratings-team-button" onClick={() => pick(s.p)}>{playerLabel(s.p.name)}（<TeamChipList ids={s.p.teamIds} labelOf={abbrOf} />）{s.p.teamIds.length > 1 ? '合算' : ''}</button> },
    { key: 'g', label: 'G', sortValue: s => s.p.games },
    { key: 'ratio', label: '出場率', sortValue: s => s.p.ratio, render: s => formatPct100(s.p.ratio) },
    { key: 'y', label: yBase, sortValue: s => s.y, render: s => yCol.text(s.p) },
    { key: 'x', label: xBase, sortValue: s => s.x, render: s => xCol.text(s.p) },
  ];
  return <section aria-label={`${yBase} × ${xBase}`}>
    <FilterBar axes={axes} stateKey="figures:player-free-scatter" advancedExtra={pf.advancedExtra} onClearAll={() => { setFilter(DEFAULT); setGameType('regular'); setPeriod('all'); setClassification('all'); setVenue('all'); setInvX(false); setInvY(false); setRangeX(NO_AXIS_RANGE); setRangeY(NO_AXIS_RANGE); setOverlap(NO_OVERLAP); setTrendOn('off'); setYId(DEFAULT_PLAYER_FREE_Y); setXId(DEFAULT_PLAYER_FREE_X); setMode('perGame'); pf.reset(); setPhotoSize('m'); setMinRatio(DEFAULT_RATIO); setMaxRatio(100); ach.reset(); ps.clear(); hl.setIds([]); ph.reset(); setHover(null); }} />
    {splitClassificationBlocked(figureClassGroup(classification), season) ? <p>{SPLIT_CLASSIFICATION_UNAVAILABLE_REASON}</p> : request.loading || pp.loading || ps.waiting ? <p role="status">選手の試合データを読み込み中…</p> : pp.failed ? <p role="alert">Q別の記録を読み込めませんでした。ページを読み直してください。</p> : request.error ? <p role="alert">データを読み込めませんでした。ページを読み直してください。</p> : !items.length ? <p>この条件に該当する選手はいません。</p> : <>
      <p className="figure-count">{inView.length}人を表示{hiddenCount ? `（範囲外${hiddenCount}人）` : ''}</p>
      <FigureExportButton targetRef={target} filename={`選手_${yBase}_${xBase}_${[classTitle, ...conditions].filter(Boolean).join('_')}`} baseDate={baseDate} />
      <ExportTarget ref={target} className={`ratings-export scorers-export scorers-size-${photoSize} axis-scatter-export`} baseDate={baseDate}>
        <ConditionTitle periodHead={figurePeriodHead(period)} title={`${yBase} × ${xBase}`} classLabel={classTitle} exportScopeExtra={figureScopeExtras(bwScope, ps.label)} exportScope={`${season}シーズン`} conditions={conditions} />
        <AxisScatter points={plotted} overlapOrdered={overlapRules.length > 0} xDomain={xDomain} yDomain={yDomain} xLabel={xName} yLabel={yName}
          xTick={v => freeTickText(v, xKind, xDomain)} yTick={v => freeTickText(v, yKind, yDomain)}
          xReversed={invX} yReversed={invY} avgX={avgX} avgY={avgY} avgXText={avgX === null ? '' : avgText(avgX, xKind)} avgYText={avgY === null ? '' : avgText(avgY, yKind)}
          trend={trend} trendLabel={trend && trendText(trend, '人')} countLines={countLines} isEmphasized={i => ph.has(i.p.teamIds, i.p.playerId)} onDismiss={() => setHover(null)}
          renderMarker={(i, left, top) => <ScorerPhoto key={i.id} point={{ playerId: i.p.playerId, name: i.p.name, division: i.p.division }} season={season} teamId={i.p.lastTeamId}
            label={`${playerLabel(i.p.name)}：${yBase} ${yCol.text(i.p)}、${xBase} ${xCol.text(i.p)}`}
            selected={ph.has(i.p.teamIds, i.p.playerId)} expanded={i.id === hover} left={left} top={top} onSelect={() => pick(i.p)} onDismiss={() => setHover(null)} />}
          tooltip={tip ? { point: tip, node: <><strong>{playerLabel(tip.p.name)}（{names(tip.p)}）</strong><span>{yBase} {yCol.text(tip.p)} / {xBase} {xCol.text(tip.p)}</span><span>出場率 {formatPct100(tip.p.ratio)}</span><span>{tip.p.games}試合{tip.p.teamIds.length > 1 ? '・複数チームの合算' : ''}</span></> } : null} />
      </ExportTarget>
      <div className="table-scroll scorers-table" tabIndex={0} role="region" aria-label="選手一覧"><SortableTable columns={columns} rows={items} rowKey={s => s.p.id} defaultSortKey="y"
        rowHighlightColor={s => ph.has(s.p.teamIds, s.p.playerId) ? 'var(--accent)' : undefined} rowHighlightStrength={() => 'half'} /></div>
    </>}
  </section>;
}
