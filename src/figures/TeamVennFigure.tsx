import { useHalfRange } from "../lib/useHalfRange";
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTeamLogoUrl } from "../lib/useTeamLogoUrl";
import { fetchTeams, fetchTeamGameLogs, fetchDivisionHistory } from '../lib/data';
import { useJsonData } from '../lib/useJsonData';
import { enumParam, situationalParam, useUrlState, type UrlCodec } from "../lib/urlState";
import { venueAxis, venueCodec, venueConditionLabel } from '../lib/figureVenue';
import { gameTypeAxis, situationalAxes, type FilterAxis } from '../lib/filterAxes';
import { GAME_TYPE_PARAM } from '../lib/urlFilterParams';
import type { SituationalFilter } from '../lib/situational';
import { type SeasonGameTypeFilter } from '../../shared/gameType';
import { seasonGameTypeLabels } from '../lib/postseasonLabels';
import { situationalFilterLabels } from '../lib/conditionLabels';
import { teamShortName } from '../../shared/teamNames';
import { useTeamLabel, teamNameSortValue } from '../lib/teamLabel';
import type { AllTeamsRow } from '../lib/teamStatsColumns';
import {
  allVennItems, isVennWinItem, selectionCodec, thresholdCodec, VENN_WINPCT_COND_ID, VENN_WINPCT_ITEMS, vennWinSpec,
  DEFAULT_VENN_SELECTION, DEFAULT_VENN_TOP, VENN_CATEGORIES, vennSelectionKey, buildVennRows, computeTeamVenn, defaultVennThreshold, formatVennThreshold,
  itemHasPerspective, resolveVennSelection, vennColumn, vennItemLabel, vennItems, vennLeagueRow, type VennBasis, type VennPerspective, type VennSelection, type VennTop,
} from '../lib/figureVennItems';
import { VENN_CENTERS, VENN_DESIGN_HEIGHT, VENN_DESIGN_WIDTH, VENN_RADIUS, layoutVenn, vennEmphasisScales, vennLabelBoxes, type VennMask } from '../lib/figureVenn';
import { FilterBar } from '../components/FilterBar';
import { ExportTarget } from '../components/ExportTarget';
import { ConditionTitle } from '../components/ConditionTitle';
import { ResponsiveTeamName } from '../components/ResponsiveTeamName';
import { TeamLogo } from '../components/TeamLogo';
import { SortableTable, type Column } from '../components/SortableTable';
import { useNarrow } from '../lib/teamLabel';
import { FigureExportButton } from './FigureExport';
import type { FigureProps } from './catalog';
import { useHighlightClubs } from './highlightClubs';
import { highlightAxis } from './highlightAxis';
import { figurePeriodHead, FIGURE_PERIOD_PARAM, figurePeriodActive, figurePeriodAxis, figurePeriodIsSubset, figurePeriodLabels, FIGURE_TEAM_SUBSET_NOTE, useFigureTeamPeriod } from '../lib/figurePeriod';
import './RatingsScatterFigure.css';
import './TeamVennFigure.css';
import { NumberTextInput, type NumberTextInputHandle } from '../components/NumberTextInput';
import {
  condAvailable, condRecords, condWinLabel, DEFAULT_COND, parseCondSpec, parseRateInput, rateText, recordText, sameCond, condSpecToText, type CondRecord, type CondSpec,
} from '../lib/figureCondWinPct';
import { isTovBallKey, needsTovBalls, tovBallsShortReason, TOV_BALLS_FAILED, useTovBalls } from '../lib/tovBalls';
import { useCondEnv } from '../lib/useCondEnv';
import { CondPicker } from './CondPicker';
import { figureScopeExtras, figureScopeLabels, isFigureRangeOption, useFigureBiweek } from "./figureBiweek";
import { useFigureTeamSituation } from "./figureSituation";

const DEFAULT: SituationalFilter = { range: { kind: 'all' } };
const rangeCodec: UrlCodec<SituationalFilter> = {
  keys: ['rng'],
  read: p => { const range = situationalParam.read(p)?.range; return range && (range.kind !== 'recent' || range.n === 5 || range.n === 10) ? { range } : undefined; },
  write: (p, v) => situationalParam.write(p, { range: v.range }),
};
const gameCodec = { ...enumParam<SeasonGameTypeFilter>('gt', ['regular', 'playoff', 'both'], 'regular'), read: GAME_TYPE_PARAM.read };
// 順位で絞る「上位◯」は1位からチーム数までの整数（以前の 5・8・10 のリンク・保存した設定もそのまま開ける）
const topCodec: UrlCodec<number> = {
  keys: ['vtn'],
  read: p => { const raw = p.get('vtn'); const n = raw === null || !/^\d+$/.test(raw) ? NaN : Number(raw); return Number.isInteger(n) && n >= 1 && n <= 99 ? n : undefined; },
  write: (p, v) => { if (v !== DEFAULT_VENN_TOP) p.set('vtn', String(v)); },
};
const basisCodec = enumParam<VennBasis>('vbs', ['rank', 'value'], 'rank');
const NO_THRESHOLDS: (number | null)[] = [null, null, null];
const SLOT_NAMES = ['左上の円', '右上の円', '下の円'];
const SLOT_COLORS = ['venn-a', 'venn-b', 'venn-c'];

export default function TeamVennFigure({ season, category }: FigureProps) {
  const [gameType, setGameType] = useUrlState(gameCodec, 'regular');
  const [urlFilter, setFilter] = useUrlState(rangeCodec, DEFAULT);
  const half = useHalfRange(season, category, urlFilter, setFilter, gameType);
  const filter = half.filter;
  const bw = useFigureBiweek(season, category, filter);
  const [venue, setVenue] = useUrlState(venueCodec, 'all');
  const [period, setPeriod] = useUrlState(FIGURE_PERIOD_PARAM, 'all');
  const pp = useFigureTeamPeriod(season, category, period);
  const periodOn = figurePeriodActive(period);
  const [topParam, setTop] = useUrlState(topCodec, DEFAULT_VENN_TOP);
  const [selParam, setSel] = useUrlState(selectionCodec, DEFAULT_VENN_SELECTION as unknown as VennSelection[]);
  const [basis, setBasis] = useUrlState(basisCodec, 'rank');
  const [thrParam, setThr] = useUrlState(thresholdCodec, NO_THRESHOLDS);
  const [hover, setHover] = useState<string | null>(null);
  const target = useRef<HTMLDivElement>(null), teamLabel = useTeamLabel();
  const request = useJsonData(async () => {
    const teams = await fetchTeams(season, category);
    const divisions = await fetchDivisionHistory().catch(() => null);
    const entries = await Promise.all(teams.map(async team => {
      try { return [team.teamId, await fetchTeamGameLogs(season, team.teamId, category)] as const; } catch { return [team.teamId, null] as const; }
    }));
    return { teams, divisions, missing: entries.filter(([, l]) => l === null).length, logs: new Map(entries.map(([id, l]) => [id, l ?? []])) };
  }, [season, category]);
  const ts = useFigureTeamSituation({ season, category, gameType, range: filter.range, logs: request.data?.logs, biweekPeriods: bw.periods });
  // LIVETOV・DEADTOV は、記録の無いシーズン・リーグでは選べない。円で使うときだけ、ライブ／デッドの記録を読む
  const ballKey = (id: string) => id.startsWith('misc.') && isTovBallKey(id.slice(5));
  const ballReason = tovBallsShortReason(season, category);
  const itemBlocked = (id: string) => ballKey(id) && !!ballReason;
  const balls = useTovBalls(season, selParam.some(s => ballKey(s.item) && needsTovBalls(s.item.slice(5), period)), category);
  const rows = useMemo(() => request.data && !ts.waiting && !request.data.missing && !pp.waiting && !balls.loading ? buildVennRows(request.data.teams, ts.apply(request.data.logs), { category, range: filter.range, gameType, venue, period, periodSource: pp.source, tovBalls: balls.source }) : [], [balls.source, balls.loading, ts.apply, ts.waiting, request.data, category, filter, gameType, venue, period, pp.source, pp.waiting]);
  // 順位で絞る範囲の上限＝そのシーズンのチーム数（B.PREMIER と B.ONE で違う）
  const teamCount = Math.max(rows.length, request.data?.teams.length ?? 0, 1);
  const top: VennTop = Math.max(1, Math.min(topParam, teamCount));
  const items = allVennItems(season);
  const boxItems = vennItems(season);
  const hl = useHighlightClubs({ season, category, teams: request.data?.teams ?? [], divisionOf: id => request.data?.divisions?.[category]?.[season]?.[id] });
  const perspectiveOk = useMemo(() => new Map(items.map(i => [i.id, isVennWinItem(i.id) ? false : itemHasPerspective(i, rows, season)])), [items, rows, season]);
  const selection = resolveVennSelection(selParam, season, id => perspectiveOk.get(id) ?? false, itemBlocked);
  const itemOf = (id: string) => items.find(i => i.id === id)!;
  // 勝率の円は、条件別順位表と同じ材料（結果だけの試合を含む）で数える
  const usesWin = selection.some(s => isVennWinItem(s.item));
  const { env, loading: envLoading } = useCondEnv({ season, league: category, teams: request.data?.teams, logs: request.data?.logs, enabled: usesWin && !!request.data && !request.data.missing });
  const condOf = (s: VennSelection): CondSpec => (env && s.cond && condAvailable(env, s.cond) ? s.cond : DEFAULT_COND);
  const scope = useMemo(() => ({ range: filter.range, gameType, venue }), [filter, gameType, venue]);
  const winRecords = useMemo<(Map<string, CondRecord> | null)[]>(() => selection.map(s => env && isVennWinItem(s.item)
    ? condRecords(env, rows.map(r => r.team.teamId), scope, s.item === VENN_WINPCT_COND_ID ? condOf(s) : null) : null),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [env, rows, scope, selection.map(s => `${s.item}|${s.cond ? condSpecToText(s.cond) : ''}`).join(',')]);
  const labels = selection.map(s => s.item === VENN_WINPCT_COND_ID ? (env ? condWinLabel(env, condOf(s)) : '勝率') : vennItemLabel(itemOf(s.item), s.perspective));
  const league = useMemo(() => vennLeagueRow(rows), [rows]);
  // 値で絞るときの基準（指定が無ければ、その項目のリーグ平均）と、その表示の形
  const isWin = selection.map(s => isVennWinItem(s.item));
  const columns3 = selection.map(s => isVennWinItem(s.item) ? undefined : vennColumn(itemOf(s.item), s.perspective, season)!);
  const thresholds = selection.map((s, i) => thrParam[i] ?? (isWin[i] ? 0.5 : defaultVennThreshold(itemOf(s.item), s.perspective, season, league)));
  const higher = columns3.map(c => c?.higherIsBetter ?? true);
  const sample = columns3.map(c => c && league ? (c.format ? c.format(league) : String(c.sortValue(league))) : '0');
  const thresholdText = thresholds.map((t, i) => t === null ? '—' : isWin[i] ? rateText(t) : formatVennThreshold(t, sample[i]!));
  const dirText = (i: number) => isWin[i] ? (selection[i]!.mode === 'lt' ? '未満' : '以上') : higher[i] ? '以上' : '以下';
  const circleNames = labels.map((l, i) => basis === 'rank' ? `${l} 上位${top}` : `${l} ${thresholdText[i]}${dirText(i)}`);
  const circleLines = labels.map((l, i) => basis === 'rank' ? [l, `上位${top}`] : [l, `${thresholdText[i]}${dirText(i)}`]);
  const overrides = selection.map((s, i) => isWin[i] ? vennWinSpec(winRecords[i] ?? null, s.mode ?? 'ge') : undefined);
  const model = useMemo(() => rows.length && (!usesWin || env) ? computeTeamVenn(rows, selection, season, { basis, top, thresholds }, overrides) : null,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [rows, selection, season, basis, top, thresholds.join('|'), winRecords, env]);
  const byId = new Map(rows.map(r => [r.team.teamId, r]));
  const textOf = (row: AllTeamsRow, i: number) => {
    if (isWin[i]) {
      const rec = winRecords[i]?.get(row.team.teamId);
      return !rec || rec.rate === null ? '-' : `${rateText(rec.rate)}（${recordText(rec.wins, rec.losses)}）`;
    }
    const c = columns3[i]!; return c.format ? c.format(row) : String(c.sortValue(row));
  };
  const total = rows.length;
  const setSlot = (slot: number, next: Partial<VennSelection>) => {
    if (next.item !== undefined) next = { ...next, perspective: perspectiveOk.get(next.item) ? selection[slot]!.perspective : 'own' };
    setSel(selection.map((s, i) => i === slot ? { ...s, ...next } : s));
    if (next.item !== undefined || next.perspective !== undefined) setThr(thrParam.map((t, i) => i === slot ? null : t));
  };
  const rangeAxes = situationalAxes(filter, v => setFilter({ range: v.range }), { biweekPeriods: bw.periods, halves: half.halves, playoffOnly: half.playoffOnly }).filter(a => a.id === 's.range' || (filter.range.kind === 'dateRange' && (a.id === 's.dateStart' || a.id === 's.dateEnd')))
    .map(a => a.kind === 'select' ? { ...a, options: a.options.filter(isFigureRangeOption) } : { ...a, tier: 'primary' as const });
  // 「絞り方」と「上位◯」は、強調の右の空いている場所に並べる（上位◯は順位で絞るときだけ）
  const basisAxis: FilterAxis = { kind: 'select', id: 'venn.basis', label: '絞り方', tier: 'primary', value: basis, defaultValue: 'rank', chip: false, onChange: v => setBasis(v === 'value' ? 'value' : 'rank'),
    options: [{ value: 'rank', label: '順位で絞る' }, { value: 'value', label: '値で絞る' }] };
  const topAxis: FilterAxis = { kind: 'range', id: 'venn.top', label: '上位', tier: 'primary', value: String(top), defaultValue: String(DEFAULT_VENN_TOP), chip: false, onChange: v => setTop(Number(v)),
    min: 1, max: teamCount, step: 1, display: `${top}位` };
  const axes: FilterAxis[] = [...rangeAxes, ts.axis, gameTypeAxis(gameType, setGameType, season), figurePeriodAxis(period, setPeriod), venueAxis(venue, setVenue), highlightAxis(hl.axis), basisAxis, ...(basis === 'rank' ? [topAxis] : [])];
  const [periodLabel] = situationalFilterLabels(filter, { season, gameType, biweekPeriods: bw.periods });
  const conditions = [...figureScopeLabels(season, periodLabel, bw), ...(ts.label ? [ts.label] : []), seasonGameTypeLabels(season)[gameType], ...figurePeriodLabels(period), ...venueConditionLabel(venue), ...hl.labels];
  const baseDate = { kind: 'season' as const, season, gameType };
  const counts = model ? model.members.map(m => m.length) : [0, 0, 0];
  const tipRow = hover ? byId.get(hover) : undefined;
  const columns: Column<AllTeamsRow>[] = [
    { key: 'team', label: 'チーム', align: 'left', sortValue: r => teamNameSortValue(r.team.teamId, r.team.teamName), render: r => <button className="ratings-team-button" onClick={() => setHover(r.team.teamId)}><TeamLogo teamId={r.team.teamId} size={20} /><ResponsiveTeamName teamId={r.team.teamId} name={r.team.teamName} /></button> },
    ...selection.map((s, i): Column<AllTeamsRow> => ({ key: `c${i}`, label: labels[i]!,
      sortValue: r => { const v = isWin[i] ? (winRecords[i]?.get(r.team.teamId)?.rate ?? Number.NaN) : Number(columns3[i]!.sortValue(r)); return Number.isFinite(v) ? v : Number.NaN; },
      render: r => { const rank = model?.rankOf[i]!.get(r.team.teamId); return rank === undefined ? textOf(r, i) : `${textOf(r, i)}（${rank}位）`; } })),
  ];
  const chartProps = { emphasized: hl.ids, model, selection, labels, circleNames, circleLines, counts, hover, setHover, teamLabel, byId, textOf, total, tipRow };
  // 負の値になりうる項目（+/-・NetRtg など）は、スマホの数字キーボードに無い「−」をボタンで足せるようにする
  const thrInputs = useRef<(NumberTextInputHandle | null)[]>([]);
  const signed = selection.map((s, i) => !isWin[i] && (s.perspective === 'diff' || (thresholds[i] ?? 0) < 0 || /^[+-]/.test(sample[i]!.trim()) || rows.some(r => Number(columns3[i]!.sortValue(r)) < 0)));
  return <section aria-label="ベン図" className="venn-team-figure">
    <FilterBar axes={axes} stateKey="figures:team-venn" onClearAll={() => { ts.clear(); setFilter(DEFAULT); setGameType('regular'); setPeriod('all'); setVenue('all'); setTop(DEFAULT_VENN_TOP); setSel([...DEFAULT_VENN_SELECTION]); setBasis('rank'); setThr(NO_THRESHOLDS); hl.setIds([]); setHover(null); }} />
    <div className="venn-pickers-team">
      {selection.map((s, i) => {
        const others = selection.filter((_, j) => j !== i);
        const taken = (item: string, perspective: VennPerspective) => others.some(o => vennSelectionKey(o) === vennSelectionKey({ item, perspective }));
        return <div key={i} className={`filter-bar-grid filter-bar-primary venn-picker-team ${SLOT_COLORS[i]}`}>
          <VennField label={<><span className="venn-dot" aria-hidden="true" />{SLOT_NAMES[i]}の項目</>}>{id =>
            <select id={id} value={s.item} onChange={e => setSlot(i, { item: e.target.value, cond: e.target.value === VENN_WINPCT_COND_ID ? (s.cond ?? DEFAULT_COND) : undefined, mode: undefined })}>
              <optgroup label="勝率">{VENN_WINPCT_ITEMS.map(it => <option key={it.id} value={it.id} disabled={periodOn || (it.id !== VENN_WINPCT_COND_ID && others.some(o => o.item === it.id))}>{it.label}</option>)}</optgroup>
              {VENN_CATEGORIES.map(cat => <optgroup key={cat.key} label={cat.label}>
                {boxItems.filter(it => it.category === cat.key).map(it => <option key={it.id} value={it.id} disabled={itemBlocked(it.id) || taken(it.id, perspectiveOk.get(it.id) ? s.perspective : 'own')}>{it.label}{itemBlocked(it.id) ? ballReason : ''}</option>)}
              </optgroup>)}
            </select>}
          </VennField>
          {perspectiveOk.get(s.item) && <VennField label="視点">{id =>
            <select id={id} value={s.perspective} onChange={e => setSlot(i, { perspective: e.target.value as VennPerspective })}>
              <option value="own" disabled={taken(s.item, 'own')}>自チーム</option><option value="opp" disabled={taken(s.item, 'opp')}>opp</option><option value="diff" disabled={taken(s.item, 'diff')}>+/-</option>
            </select>}
          </VennField>}
          {s.item === VENN_WINPCT_COND_ID && env && <CondPicker fields env={env} spec={condOf(s)} label={SLOT_NAMES[i]!} onChange={cond => setSlot(i, { cond })} />}
          {basis === 'value' && <VennField label={`${isWin[i] ? '基準の勝率' : '基準の値'}（${dirText(i)}）`}>{id =>
            <NumberTextInput id={id} ref={h => { thrInputs.current[i] = h; }} kind="number" className="venn-threshold venn-threshold-team" value={thrParam[i] != null ? String(thrParam[i]) : thresholds[i] === null ? '' : String(Number(thresholds[i]!.toFixed(4)))} aria-label={`${labels[i]}の基準の値`}
              onCommit={text => setThr(thrParam.map((t, j) => j === i ? (text === '' ? null : isWin[i] ? parseRateInput(text) : Number(text)) : t))} />}
          </VennField>}
          {basis === 'value' && isWin[i] && <VennField label="以上／未満">{id =>
            <select id={id} value={s.mode ?? 'ge'} onChange={e => setSlot(i, { mode: e.target.value === 'lt' ? 'lt' : 'ge' })}><option value="ge">以上</option><option value="lt">未満</option></select>}
          </VennField>}
          {basis === 'value' && signed[i] && <div className="filter-field venn-sign-field"><button type="button" className="venn-sign" aria-label={`${labels[i]}の基準の値の符号（−）を付け外し`} onMouseDown={e => e.preventDefault()} onClick={() => thrInputs.current[i]?.toggleSign()}>−</button></div>}
        </div>;
      })}
    </div>
    {request.loading || pp.loading || balls.loading || (usesWin && envLoading && !request.error) ? <p role="status">読み込み中…</p> : pp.failed ? <p role="alert">Q別の記録を読み込めませんでした。ページを読み直してください。</p> : balls.failed ? <p role="alert">{TOV_BALLS_FAILED}</p> : periodOn && usesWin ? <p className="empty-message">勝率の円は試合全体の勝敗で数えるため、区間（Q別・前後半・延長・クラッチタイム）では選べません。別の項目を選ぶか、区間を「試合全体」に戻してください。</p> : request.error || request.data?.missing ? <p role="alert">チームの試合データを読み込めませんでした。ページを読み直してください。</p> : !model ? <p className="empty-message">この条件で表示できるチームがありません。</p> : <>
      <FigureExportButton targetRef={target} filename={`ベン図_${circleNames.join('_')}_${[...conditions.slice(0, 2), ...figurePeriodLabels(period)].join('_')}`} baseDate={baseDate} />
      <ExportTarget ref={target} className="ratings-export venn-export" baseDate={baseDate}>
        <ConditionTitle periodHead={figurePeriodHead(period)} title={circleNames.join('・')} exportScopeExtra={figureScopeExtras(bw, ts.label)} exportScope={`${season}シーズン`} conditions={conditions} />
        <div onPointerDown={e => { if (!(e.target as Element).closest('.venn-team')) setHover(null); }}>
          <VennChart {...chartProps} />
          <VennChart {...chartProps} exportOnly />
        </div>
      </ExportTarget>
      {figurePeriodIsSubset(period) && <p className="figure-notes export-hide">{FIGURE_TEAM_SUBSET_NOTE}</p>}
      <div className="table-scroll" tabIndex={0} role="region" aria-label="チーム一覧"><SortableTable columns={columns} rows={rows} rowKey={r => r.team.teamId} defaultSortKey="c0" statScope="team"
        rowHighlightColor={r => hover === r.team.teamId || hl.has([r.team.teamId]) ? 'var(--accent)' : undefined} rowHighlightStrength={() => 'half'} /></div>
    </>}
  </section>;
}

/** 円ごとの欄。上の段の絞り込みの欄（filter-field）と同じ作り・同じ見た目 */
function VennField({ label, children }: { label: React.ReactNode; children: (id: string) => React.ReactNode }) {
  const id = useId();
  return <div className="filter-field"><label htmlFor={id}>{label}</label>{children(id)}</div>;
}

type ChartModel = NonNullable<ReturnType<typeof computeTeamVenn>>;
interface ChartProps {
  model: ChartModel | null; selection: VennSelection[]; labels: string[]; circleNames: string[]; circleLines: string[][]; counts: number[]; emphasized: string[]; hover: string | null; setHover: (id: string | null) => void;
  teamLabel: (id: string, name: string) => string; byId: Map<string, AllTeamsRow>; textOf: (row: AllTeamsRow, i: number) => string; total: number; tipRow?: AllTeamsRow; exportOnly?: boolean;
}

function VennChart({ model, labels, circleNames, circleLines, counts, emphasized, hover, setHover, teamLabel, byId, textOf, total, exportOnly = false }: ChartProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(exportOnly ? VENN_DESIGN_WIDTH : 640);
  useEffect(() => {
    if (exportOnly || !ref.current) return;
    const observer = new ResizeObserver(entries => { const w = entries[0]?.contentRect.width; if (w) setWidth(w); });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [exportOnly]);
  const narrow = useNarrow();
  const size = exportOnly ? VENN_DESIGN_WIDTH : Math.min(width, 760);
  const u = size / VENN_DESIGN_WIDTH;
  const labelFont = exportOnly ? 11 : narrow ? 9 : 11;
  const abbr = (r: AllTeamsRow) => teamShortName(r.team.teamId, r.team.teamName);
  const groups = useMemo(() => {
    const map = new Map<VennMask, { key: string; label: string }[]>();
    if (!model) return map;
    for (const [mask, list] of model.regions) {
      if (mask === 0) continue;
      const sorted = [...list].sort((a, b) => {
        const score = (r: AllTeamsRow) => [0, 1, 2].reduce((s, i) => s + (model.rankOf[i]!.get(r.team.teamId) ?? 99), 0);
        return score(a) - score(b) || a.team.teamId.localeCompare(b.team.teamId, undefined, { numeric: true });
      });
      map.set(mask, sorted.map(r => ({ key: r.team.teamId, label: abbr(r) })));
    }
    return map;
  }, [model]);
  const nameBoxes = useMemo(() => vennLabelBoxes(size, circleLines, labelFont + 1), [size, circleLines.join('|'), labelFont]);
  const layout = useMemo(() => layoutVenn(groups, { size, labelFont, obstacles: nameBoxes }), [groups, size, labelFont, nameBoxes]);
  const scales = useMemo(() => vennEmphasisScales(layout.placements, layout.box, new Set(emphasized), nameBoxes), [layout, emphasized, nameBoxes]);
  if (!model) return null;
  const none = model.regions.get(0) ?? [];
  const tipRow = hover ? byId.get(hover) : undefined;
  // 順位は円ごとの並びに入っているチームだけ（勝率の円で試合が0のチームには無い）
  const rankText = (i: number, id: string, withTotal = false) => { const rank = model.rankOf[i]!.get(id); return rank === undefined ? '' : withTotal ? `（${rank}位／${total}チーム）` : `（${rank}位）`; };
  const place = layout.placements.get(hover ?? '');
  const logo = layout.logo;
  const renderTeam = (r: AllTeamsRow, style: React.CSSProperties, inVenn: boolean) => {
    const id = r.team.teamId;
    const showLabel = !inVenn || layout.labels;
    const logoSize = inVenn ? logo : Math.max(logo, 28);
    const emph = emphasized.includes(id);
    const scale = emph ? (inVenn ? scales.get(id) ?? 1 : 1.3) : 1;
    return <button key={id} className={`venn-team${emph ? ' is-emphasized' : ''}${hover === id ? ' is-expanded' : ''}`} style={{ ...style, width: inVenn ? layout.box.width : undefined, ...(emph ? { '--emph': scale } as React.CSSProperties : {}) }}
      aria-label={`${teamLabel(id, r.team.teamName)}：${[0, 1, 2].map(i => `${labels[i]} ${textOf(r, i)}${rankText(i, id)}`).join('、')}`}
      onPointerEnter={e => { if (e.pointerType === 'mouse') setHover(id); }} onPointerLeave={e => { if (e.pointerType === 'mouse') setHover(null); }} onFocus={() => setHover(id)} onBlur={() => setHover(null)} onClick={() => setHover(id)}>
      <VennLogo teamId={id} name={r.team.teamName} size={logoSize} />
      {showLabel && <span className="venn-team-label" style={{ fontSize: labelFont }}>{abbr(r)}</span>}
    </button>;
  };
  const height = size * VENN_DESIGN_HEIGHT / VENN_DESIGN_WIDTH;
  return <div className={`venn-chart ${exportOnly ? 'venn-export-chart' : 'venn-screen-chart'}`} ref={ref}>
    <div className="venn-names">
      {[0, 1, 2].map(i => <span key={i} className={`venn-name ${SLOT_COLORS[i]}`}><span className="venn-dot" aria-hidden="true" />{circleNames[i]}<span className="venn-count">（{counts[i]}チーム）</span></span>)}
    </div>
    <div className="venn-stage" style={{ height }}>
      {VENN_CENTERS.map((c, i) => <span key={i} className={`venn-circle ${SLOT_COLORS[i]}`} style={{ left: (c.x - VENN_RADIUS) * u, top: (c.y - VENN_RADIUS) * u, width: VENN_RADIUS * 2 * u, height: VENN_RADIUS * 2 * u }} />)}
      {nameBoxes.map((b, i) => <span key={`name${i}`} className={`venn-circle-name ${SLOT_COLORS[i]}`} style={{ left: b.x - b.width / 2, top: b.y - b.height / 2, width: b.width, height: b.height, fontSize: labelFont + 1 }}>{circleLines[i]!.map((l, j) => <span key={j}>{l}</span>)}</span>)}
      {[...groups.values()].flat().map(item => {
        const p = layout.placements.get(item.key)!, r = byId.get(item.key)!;
        return renderTeam(r, { left: p.x - layout.box.width / 2, top: p.y - layout.box.height / 2 }, true);
      })}
      {tipRow && place && <div role="tooltip" className="ratings-tooltip venn-tooltip" style={{ left: Math.max(0, Math.min(place.x - 120, size - 240)), top: Math.min(place.y + layout.box.height / 2 + 4, Math.max(0, height - 120)) }}>
        <strong>{teamLabel(tipRow.team.teamId, tipRow.team.teamName)}</strong>
        {[0, 1, 2].map(i => <span key={i}>{labels[i]} {textOf(tipRow, i)}{rankText(i, tipRow.team.teamId, true)}</span>)}
      </div>}
    </div>
    <div className="venn-none">
      <p className="venn-none-title">どれにも入らない（{none.length}チーム）</p>
      <div className="venn-none-list">{none.map(r => renderTeam(r, { position: 'relative' }, false))}</div>
      {hover && !place && tipRow && <div role="tooltip" className="venn-none-tip"><strong>{teamLabel(tipRow.team.teamId, tipRow.team.teamName)}</strong>{[0, 1, 2].map(i => <span key={i}>{labels[i]} {textOf(tipRow, i)}{rankText(i, tipRow.team.teamId, true)}</span>)}</div>}
    </div>
  </div>;
}

function VennLogo({ teamId, name, size }: { teamId: string; name: string; size: number }) {
  const logoUrl = useTeamLogoUrl();
  const [failed, setFailed] = useState(false);
  return failed ? <span className="ratings-fallback venn-fallback" style={{ width: size, height: size }}>{teamShortName(teamId, name)}</span>
    : <img src={logoUrl(teamId)} alt="" width={size} height={size} loading="eager" onError={() => setFailed(true)} />;
}
