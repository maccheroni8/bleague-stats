// 図解（チーム）「歴代ベストラインナップ」（figure=best-lineup。DESIGN.md 370章）。B.PREMIER（旧B1）・B.ONE（旧B2）それぞれの 2016-17〜今季の、1シーズン×1クラブ×同じ組み合わせ（2〜5人）を
// NetRtg・ORtg・DRtg・出場時間の順に並べる。材料は人数ごとの導出データ（data/best-lineups-{人数}.json。選んだ人数の分だけ読む）。計算は src/lib/bestLineups.ts。
import { sortByTeamOrder } from "../lib/teamOrder";
import { useMemo, useRef, type CSSProperties } from 'react';
import { fetchBestLineups } from '../lib/data';
import { useJsonData } from '../lib/useJsonData';
import { enumParam, useUrlState, type UrlCodec } from '../lib/urlState';
import { gameTypeAxis, type FilterAxis } from '../lib/filterAxes';
import { GAME_TYPE_PARAM } from '../lib/urlFilterParams';
import { type SeasonGameTypeFilter } from '../../shared/gameType';
import { seasonGameTypeLabels } from '../lib/postseasonLabels';
import { BEST_LINEUP_FIRST_SEASON, BEST_LINEUP_MIN_POSS_DEFAULT, BEST_LINEUP_SIZES, type BestLineupSize } from '../../shared/bestLineups';
import {
  BEST_LINEUP_COMBINES, BEST_LINEUP_COMBINE_LABELS, BEST_LINEUP_GAMES_SLIDER, BEST_LINEUP_SLIDER, BEST_LINEUP_LOW_FIRST, BEST_LINEUP_SORTS, BEST_LINEUP_SORT_LABELS, bestLineupProfileSort, bestLineupGroups, bestLineupGroupsInSeason, bestLineupMinLabel, clampBestLineupGames, clampBestLineupMin, highlightedBest, ocChoices, queryBestLineups, topBestLineups, type BestLineupCombine, type BestLineupSort, type RankedBestLineup,
} from '../lib/bestLineups';
import { formatDecimal } from '../lib/format';
import { formatMinutesFromSeconds } from '../lib/boxscoreAggregate';
import { teamShortName } from '../../shared/teamNames';
import { usePlayerLabel } from '../lib/playerLabel';
import { teamChipColor, useTeamColorsForChip } from '../lib/teamChipColors';
import { EligibilitySlider } from '../components/EligibilitySlider';
import { FilterBar } from '../components/FilterBar';
import { ExportTarget } from '../components/ExportTarget';
import { ConditionTitle } from '../components/ConditionTitle';
import { PlayerPhoto } from '../components/PlayerPhoto';
import { TeamChip } from '../components/TeamChip';
import { TeamLogo } from '../components/TeamLogo';
import { NameText } from '../components/NameText';
import { FigureExportButton } from './FigureExport';
import type { FigureProps } from './catalog';
import { useHighlightClubs } from './highlightClubs';
import { highlightAxis } from './highlightAxis';
import './BestLineupFigure.css';
import { LINEUP_PROFILE_LABELS, LINEUP_PROFILE_NOTE, lineupProfile, type LineupProfile } from '../lib/lineupProfile';
import { useLineupProfiles } from '../lib/useLineupProfiles';
import { LineupAverageValue } from '../components/LineupAverageValue';
import { sortOrderLabel } from '../components/SortMark';

const SIZE_VALUES = BEST_LINEUP_SIZES.map(String) as `${BestLineupSize}`[];
const sizeCodec = enumParam<`${BestLineupSize}`>('bls', SIZE_VALUES, '5');
const sortCodec = enumParam<BestLineupSort>('blm', BEST_LINEUP_SORTS, 'net');
const gameCodec = { ...enumParam<SeasonGameTypeFilter>('gt', ['regular', 'playoff', 'both'], 'regular'), read: GAME_TYPE_PARAM.read };
const topCodec = enumParam<'10' | '20'>('bln', ['10', '20'], '10');
/** 下限（攻守それぞれのポゼッション）。人数ごとに選べる値が違うので、読めない値は人数の最初の値にする */
const minCodec: UrlCodec<number | null> = {
  keys: ['blp'],
  read: p => { const v = Number(p.get('blp')); return p.get('blp') && Number.isFinite(v) ? v : undefined; },
  write: (p, v) => { if (v !== null) p.set('blp', String(v)); },
};
/** 試合数の下限（その組が一緒に出た試合数。無ければ指定なし＝0）。古い URL・保存した設定には無い */
const gamesCodec: UrlCodec<number | null> = {
  keys: ['blg'],
  read: p => { const v = Number(p.get('blg')); return p.get('blg') && Number.isFinite(v) ? v : undefined; },
  write: (p, v) => { if (v !== null) p.set('blg', String(v)); },
};
/** 2つの下限の組み合わせ方。無ければ「どちらも満たす」 */
const combineCodec = enumParam<BestLineupCombine>('blc', BEST_LINEUP_COMBINES, 'both');
/** 範囲。無ければ歴代（2016-17〜）、あればそのシーズンだけ（例 2025-26） */
const rangeCodec: UrlCodec<string | null> = {
  keys: ['blse'],
  read: p => { const v = p.get('blse'); return v && /^\d{4}-\d{2}$/.test(v) ? v : undefined; },
  write: (p, v) => { if (v !== null) p.set('blse', v); },
};
/** チーム。無ければ全チーム、あればそのチームの組だけ（チームIDの文字列） */
const teamCodec: UrlCodec<string | null> = {
  keys: ['blt'],
  read: p => { const v = p.get('blt'); return v && /^\d+$/.test(v) ? v : undefined; },
  write: (p, v) => { if (v !== null) p.set('blt', v); },
};
/** OC（組の中の外国籍・帰化・アジア特別枠の人数）。無ければすべて */
const ocCodec: UrlCodec<number | null> = {
  keys: ['bloc'],
  read: p => { const v = Number(p.get('bloc')); return p.get('bloc') !== null && p.get('bloc') !== '' && Number.isInteger(v) && v >= 0 ? v : undefined; },
  write: (p, v) => { if (v !== null) p.set('bloc', String(v)); },
};

/** 並び順の書き方（▼＝値の大きい順、▲＝小さい順。ほかの図・ランキングと同じ印。381・383章） */
const sortLabel = (s: BestLineupSort) => sortOrderLabel(BEST_LINEUP_SORT_LABELS[s], !BEST_LINEUP_LOW_FIRST.includes(s));
const sortOptionWord = (s: BestLineupSort) => s === 'min' ? '長い順' : BEST_LINEUP_LOW_FIRST.includes(s) ? '低い順' : '高い順';
const signed = (v: number | null) => v === null ? '-' : `${v > 0 ? '+' : ''}${formatDecimal(v)}`;

export default function BestLineupFigure({ season, category }: FigureProps) {
  const [sizeParam, setSize] = useUrlState(sizeCodec, '5');
  const [sort, setSort] = useUrlState(sortCodec, 'net');
  const [gameType, setGameType] = useUrlState(gameCodec, 'regular');
  const [topParam, setTop] = useUrlState(topCodec, '10');
  const [minParam, setMin] = useUrlState(minCodec, null);
  const [gamesParam, setGames] = useUrlState(gamesCodec, null);
  const [combine, setCombine] = useUrlState(combineCodec, 'both');
  const [rangeParam, setRange] = useUrlState(rangeCodec, null);
  const [ocParam, setOc] = useUrlState(ocCodec, null);
  const [teamParam, setTeam] = useUrlState(teamCodec, null);
  const size = Number(sizeParam) as BestLineupSize;
  const slider = BEST_LINEUP_SLIDER[size];
  const minPoss = minParam !== null ? clampBestLineupMin(size, minParam) : BEST_LINEUP_MIN_POSS_DEFAULT[size];
  const minGames = gamesParam !== null ? clampBestLineupGames(gamesParam) : 0;
  const minLabel = bestLineupMinLabel(minPoss, minGames, combine);
  const top = Number(topParam);
  const target = useRef<HTMLDivElement>(null);
  // B.ONE は旧B2＋B.ONE の季（data/one/best-lineups-{人数}.json。DESIGN.md 506-14章）
  const request = useJsonData(() => fetchBestLineups(size, category), [size, category], { discardStale: true });
  const allGroups = useMemo(() => request.data ? bestLineupGroups(request.data) : [], [request.data]);
  const seasons = request.data?.seasons ?? [];
  // 読み込む前は、URL の範囲をそのまま使う。読み込んだあと、ファイルに無いシーズンは歴代に戻す
  const rangeSeason = rangeParam !== null && (!request.data || seasons.includes(rangeParam)) ? rangeParam : null;
  const groupsInRange = useMemo(() => bestLineupGroupsInSeason(allGroups, rangeSeason), [allGroups, rangeSeason]);
  // チームの選択肢は、対象期間に組があったすべてのクラブ（名前は最後のシーズンの名称。強調するクラブと同じ並び）
  const clubs = useMemo(() => {
    const byId = new Map<string, { teamId: string; teamName: string; season: string }>();
    for (const g of groupsInRange) { const c = byId.get(g.teamId); if (!c || g.season > c.season) byId.set(g.teamId, { teamId: g.teamId, teamName: g.teamName, season: g.season }); }
    return sortByTeamOrder([...byId.values()], c => c.teamId, rangeSeason);
  }, [groupsInRange]);
  // 読み込む前は URL のチームをそのまま使う。読み込んだあと、対象期間に組の無いチームは全チームに戻す
  const teamId = teamParam !== null && (!request.data || clubs.some(c => c.teamId === teamParam)) ? teamParam : null;
  const groups = useMemo(() => teamId === null ? groupsInRange : groupsInRange.filter(g => g.teamId === teamId), [groupsInRange, teamId]);
  const ocValues = useMemo(() => ocChoices(groups, size), [groups, size]);
  const oc = ocParam !== null && ocValues.includes(ocParam) ? ocParam : null;
  // 平均年齢・平均身長は各シーズンの選手データから出す。並び順にするときは範囲のすべてのシーズン、それ以外は出ている組のシーズンだけを読む
  const profileSort = bestLineupProfileSort(sort);
  const sortSeasons = useMemo(() => profileSort ? [...new Set(groups.map(g => g.season))].sort() : [], [groups, profileSort]);
  const sortProfiles = useLineupProfiles(sortSeasons, category);
  const ranked = useMemo(() => queryBestLineups(groups, { gameType, oc, minPoss, minGames, combine, sort,
    profileValue: (g, kind) => lineupProfile(g.players.map(p => p.id), sortProfiles.data?.get(g.season))[kind].value,
  }), [groups, gameType, oc, minPoss, minGames, combine, sort, sortProfiles.data]);
  const shown = useMemo(() => topBestLineups(ranked, top), [ranked, top]);
  const hl = useHighlightClubs({ season, category, teams: clubs, divisionOf: () => undefined, allTime: true, orderSeason: rangeSeason });
  // チームを選んでいるときは、強調するクラブは使わない（1チームだけの並びなので）
  const hlIds = teamId === null ? hl.ids : [];
  const outside = useMemo(() => highlightedBest(ranked, shown, hlIds), [ranked, shown, hlIds.join(',')]);
  const colors = useTeamColorsForChip();
  const shownSeasons = useMemo(() => [...new Set([...shown, ...outside.flatMap(o => o.best ? [o.best] : [])].map(r => r.row.group.season))].sort(), [shown, outside]);
  const shownProfiles = useLineupProfiles(shownSeasons, category);
  const colorOf = (teamId: string, season: string) => teamChipColor(teamId, colors, season)?.split('|')[0] ?? 'var(--accent)';
  const names = useMemo(() => [...shown, ...outside.flatMap(o => o.best ? [o.best] : [])].flatMap(r => r.row.group.players.map(p => p.name)), [shown, outside]);
  const playerLabel = usePlayerLabel(names);

  const range = rangeSeason !== null ? `${rangeSeason}シーズン` : seasons.length ? `${seasons[0]}〜${seasons[seasons.length - 1]}` : `${BEST_LINEUP_FIRST_SEASON}〜`;
  const isCurrent = rangeSeason !== null && seasons.length > 0 && rangeSeason === seasons[seasons.length - 1];
  const rangeOptions = [{ value: 'all', label: `歴代（${BEST_LINEUP_FIRST_SEASON}〜）` }, ...(seasons.length ? [...seasons].reverse() : rangeParam ? [rangeParam] : []).map(v => ({ value: v, label: v }))];
  const gameLabels = seasonGameTypeLabels(null);
  const axes: FilterAxis[] = [
    { kind: 'select', id: 'blRange', label: '範囲', tier: 'primary', value: rangeSeason ?? 'all', defaultValue: 'all', options: rangeOptions, onChange: v => { setRange(v === 'all' ? null : v); setOc(null); } },
    { kind: 'select', id: 'blTeam', label: 'チーム', tier: 'primary', value: teamId ?? 'all', defaultValue: 'all', options: [{ value: 'all', label: '全チーム' }, ...(clubs.length ? clubs.map(c => ({ value: c.teamId, label: teamShortName(c.teamId, c.teamName) })) : teamParam ? [{ value: teamParam, label: teamParam }] : [])], onChange: v => { setTeam(v === 'all' ? null : v); setOc(null); } },
    { kind: 'select', id: 'blSize', label: '人数', tier: 'primary', value: sizeParam, defaultValue: '5', options: SIZE_VALUES.map(v => ({ value: v, label: `${v}人` })), onChange: v => { setSize(v as `${BestLineupSize}`); setMin(null); setOc(null); } },
    { kind: 'select', id: 'blSort', label: '並び順', tier: 'primary', value: sort, defaultValue: 'net', options: BEST_LINEUP_SORTS.map(s => ({ value: s, label: `${BEST_LINEUP_SORT_LABELS[s]}（${sortOptionWord(s)}）` })), onChange: v => setSort(v as BestLineupSort) },
    gameTypeAxis(gameType, setGameType, null),
    { kind: 'popover', id: 'blMin', label: '下限', tier: 'primary', value: `${minPoss}|${minGames}|${combine}`, defaultValue: `${BEST_LINEUP_MIN_POSS_DEFAULT[size]}|0|both`, onChange: () => { setMin(null); setGames(null); setCombine('both'); }, summary: minLabel, chipValue: minLabel,
      content: <div className="best-lineup-mins">
        <EligibilitySlider label="ポゼッション（攻守とも）" value={minPoss} min={slider.min} max={slider.max} step={slider.step} format={v => String(v)} onChange={v => setMin(v === BEST_LINEUP_MIN_POSS_DEFAULT[size] ? null : v)} />
        <EligibilitySlider label="試合数（一緒に出た試合）" value={minGames} min={BEST_LINEUP_GAMES_SLIDER.min} max={BEST_LINEUP_GAMES_SLIDER.max} step={BEST_LINEUP_GAMES_SLIDER.step} format={v => v === 0 ? '指定なし（0）' : String(v)} onChange={v => setGames(v === 0 ? null : v)} />
        <div className="best-lineup-combine" role="radiogroup" aria-label="2つの下限の組み合わせ方">
          {BEST_LINEUP_COMBINES.map(c => <label key={c}><input type="radio" name="best-lineup-combine" checked={combine === c} disabled={minGames === 0} onChange={() => setCombine(c)} />{BEST_LINEUP_COMBINE_LABELS[c]}</label>)}
        </div>
      </div> },
    { kind: 'select', id: 'blOc', label: 'オンザコート', tier: 'primary', value: oc === null ? 'all' : String(oc), defaultValue: 'all', options: [{ value: 'all', label: 'すべて' }, ...ocValues.map(v => ({ value: String(v), label: `OC${v}` }))], onChange: v => setOc(v === 'all' ? null : Number(v)) },
    { kind: 'select', id: 'blTop', label: '表示', tier: 'primary', value: topParam, defaultValue: '10', options: [{ value: '10', label: '上位10組' }, { value: '20', label: '上位20組' }], onChange: v => setTop(v as '10' | '20') },
    ...(teamId === null ? [highlightAxis(hl.axis)] : []),
  ];
  const teamLabel = teamId === null ? null : teamShortName(teamId, clubs.find(c => c.teamId === teamId)?.teamName ?? teamId);
  const conditions = [range, ...(teamLabel ? [teamLabel] : []), `${size}人`, gameLabels[gameType], minLabel, ...(oc === null ? [] : [`OC${oc}`]), sortLabel(sort)];
  // 強調するクラブはファイル名だけに付ける
  const fileConditions = [...conditions, ...(teamId === null ? hl.fileLabels : [])];
  const title = 'ベストラインナップ';
  const baseDate = rangeSeason === null ? { kind: 'allTime' as const, gameType } : isCurrent ? { kind: 'season' as const, season: rangeSeason, gameType } : undefined;
  const reset = () => { setRange(null); setTeam(null); setSize('5'); setSort('net'); setGameType('regular'); setTop('10'); setMin(null); setGames(null); setCombine('both'); setOc(null); hl.setIds([]); };

  const card = (r: RankedBestLineup) => <LineupCard key={r.row.group.key} item={r} size={size} sort={sort} highlighted={hlIds.includes(r.row.group.teamId)} color={colorOf(r.row.group.teamId, r.row.group.season)} playerLabel={playerLabel} profile={lineupProfile(r.row.group.players.map(p => p.id), shownProfiles.data?.get(r.row.group.season))} />;
  return <section aria-label="ベストラインナップ">
    <FilterBar axes={axes} stateKey="figures:best-lineup" onClearAll={reset} />
    {request.loading || (!!profileSort && sortProfiles.loading) ? <p role="status">読み込み中…</p> : request.error || (profileSort && sortProfiles.error) || !request.data ? <p role="alert">データを読み込めませんでした。ページを読み直してください。</p> : <>
      <p className="figure-count">対象 {ranked.length}組</p>
      <FigureExportButton targetRef={target} filename={`ベストラインナップ_${fileConditions.join('_')}`} baseDate={baseDate} />
      <ExportTarget ref={target} className="best-lineup-export" baseDate={baseDate}>
        <ConditionTitle title={title} exportScope={rangeSeason === null ? '歴代' : `${rangeSeason}シーズン`} conditions={conditions} />
        {shown.length === 0 ? <p className="empty-message">この条件に当てはまる組はありません。</p> : <ol className={`best-lineup-list best-lineup-size-${size}`}>{shown.map(card)}</ol>}
        {outside.length > 0 && <div className="best-lineup-outside">
          {outside.map(o => <div key={o.teamId} className="best-lineup-outside-item">
            <p className="best-lineup-outside-title"><TeamChip teamId={o.teamId} season={o.best?.row.group.season ?? rangeSeason ?? undefined}>{teamShortName(o.teamId, clubs.find(c => c.teamId === o.teamId)?.teamName ?? o.teamId)}</TeamChip>の最上位：{o.best ? `全体${o.best.rank}位` : 'この条件の組はありません'}</p>
            {o.best && <ol className={`best-lineup-list best-lineup-size-${size}`}>{card(o.best)}</ol>}
          </div>)}
        </div>}
        {shown.length > 0 && <p className="rule-change-footnote">※ {LINEUP_PROFILE_NOTE}</p>}
      </ExportTarget>
    </>}
  </section>;
}

function LineupCard({ item, size, sort, highlighted, color, playerLabel, profile }: {
  item: RankedBestLineup; size: BestLineupSize; sort: BestLineupSort; highlighted: boolean; color: string; playerLabel: (name: string) => string; profile: LineupProfile;
}) {
  const { row, rank } = item;
  const g = row.group;
  const metric = (key: 'net' | 'off' | 'def', label: string, text: string) =>
    <span className={`best-lineup-metric${sort === key ? ' is-active' : ''}`}><span className="best-lineup-metric-label">{label}</span><span className="best-lineup-metric-value">{text}</span></span>;
  return <li className={`best-lineup-card${highlighted ? ' is-highlighted' : ''}`} style={highlighted ? { '--hl-color': color } as CSSProperties : undefined}>
    <span className="best-lineup-rank">{rank}</span>
    <span className="best-lineup-club">
      <span className="best-lineup-club-name"><TeamLogo teamId={g.teamId} season={g.season} size={20} /><TeamChip teamId={g.teamId} season={g.season}>{teamShortName(g.teamId, g.teamName)}</TeamChip><span className="best-lineup-season">{g.season}</span></span>
      <span className={`best-lineup-sub${sort === 'min' ? ' is-active' : ''}`}>{formatMinutesFromSeconds(row.seconds)}・{row.games}試合・POSS {row.ownPoss}／{row.oppPoss}</span>
      <span className="best-lineup-profile">
        {(['age', 'height'] as const).map(k => <span key={k} className={`best-lineup-profile-item${bestLineupProfileSort(sort) === k ? ' is-active' : ''}`}>
          {LINEUP_PROFILE_LABELS[k]} <LineupAverageValue kind={k} average={profile[k]} />
        </span>)}
      </span>
    </span>
    <span className="best-lineup-players" style={{ '--bl-size': size } as CSSProperties}>
      {g.players.map(p => <span key={p.id} className="best-lineup-player">
        <PlayerPhoto playerId={p.id} size={44} className="best-lineup-photo" placeholder season={g.season} teamId={g.teamId} />
        <span className="best-lineup-player-name"><NameText name={playerLabel(p.name)} fitWords /></span>
      </span>)}
    </span>
    <span className="best-lineup-metrics">
      {metric('net', 'NetRtg', signed(row.net))}
      {metric('off', 'ORtg', row.off === null ? '-' : formatDecimal(row.off))}
      {metric('def', 'DRtg', row.def === null ? '-' : formatDecimal(row.def))}
    </span>
  </li>;
}
