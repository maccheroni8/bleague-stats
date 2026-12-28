// 画面専用（図解の選手の散布図）。選手の条件の絞り方・出場率の数え方は USG% × PPP の図と同じ。
// 値は全選手スタッツと同じ列定義（SEASON_TRADITIONAL_COLUMNS・SEASON_ADVANCED_COLUMNS）で出す。
import type { Division, PlayerSummary, TeamSeasonRawTotals } from '../../shared/types';
import { venueFilter, type FigureVenue } from './figureVenue';
import { filterByGameType } from '../../shared/gameType';
import { teamTotalsForTransferredPlayer } from '../../shared/transferredTeamTotals';
import { teamTotalsForPlayedGames } from '../../shared/playedTeamTotals';
import { filterGameLogs } from './situational';
import {
  buildSeasonBoxscoreCtx, countDoubleTripleDoubles, sumPlayerGameLogs, SEASON_ADVANCED_COLUMNS, SEASON_TRADITIONAL_COLUMNS,
  type PlayerSeasonRawTotals, type SeasonDisplayMode,
} from './playerSeasonBoxscore';
import { matchesGamesPlayedRatioRange } from './gamesPlayedRatio';
import { changedRegistrations, scopedPlayerMatches, scopeLogsByClassification } from './registrationScopeCore';
import { figureClassGroup } from './figureAge';
import type { ScorerData, ScorerQuery } from './figureTopScorers';
import { buildPeriodFilteredRawTotals, type GamePeriodTotals } from './playerSeasonBoxscore';
import { CLUTCH_RATIO_DEFAULT, OVERTIME_MIN_GAMES, clutchCandidates, seasonPeriodTotalsOf, type SeasonPeriodSource } from './seasonPeriod';
import type { PeriodRangeValue } from './periodRange';
import { extraRuleUsesSelectedGames, type ExtraRuleBasis } from './playerRankingEligibility';
import { playerTenureScope, type PlayerSituationBase } from './playerSituationScope';

export interface PlayerFigurePoint {
  id: string; playerId: string; name: string; teamId: string; teamName: string; division?: Division;
  teamIds: string[];
  /** 表示中の範囲（期間・試合区分）で最後に出場した試合のチーム。1チームなら teamIds[0] */
  lastTeamId: string;
  games: number; teamGames: number; ratio: number;
  raw: PlayerSeasonRawTotals; team: TeamSeasonRawTotals;
  /** 選手マスタの行（プロフィール・キャリア・シューティング・ポジションの詳細フィルターに使う） */
  summary: PlayerSummary;
  /** DD2・TD3・PTS10 の回数と出場試合数（ランキングと同じ。出場した試合の試合ログから数える） */
  doubles: { dd: number; td: number; p10: number; games: number };
  /** 延長・クラッチタイムの点（出場率の代わりに、その区間に出た試合が基準以上で載せる。出場率の基準・スライダーは使わない） */
  subset?: boolean;
  /** 区間を選んだとき、ランキングの順位の母集団に入れてよいか（延長＝3試合以上、クラッチタイム＝3試合以上かつクラッチタイム出場率50%以上。ほかの区間は出場率85%で判断する） */
  rankOk?: boolean;
  /** ランキングの順位の追加の基準（FTM 1.0以上など）を判定する合計。ランキングと同じで、期間・場面・ポストシーズンだけを選んだときは選んだ試合、それ以外はレギュラーシーズン全体。Q別・前後半を選んでも1試合全体の合計（DESIGN.md 580章） */
  extraBasis: ExtraRuleBasis;
  /** 数えた試合（scheduleKey）。withKeys を渡したときだけ（年齢分布が索引の行を同じ試合に絞る。DESIGN.md 534章） */
  scheduleKeys?: string[];
}
/**
 * 出場率の掲載基準（minRatio〜maxRatio は %）を満たすか。remaining を渡すと「85%以上達成可能」も条件にする（matchesGamesPlayedRatioRange）。残りは現在のチームの分
 */
export function passesRatio(p: Pick<PlayerFigurePoint, 'ratio' | 'games' | 'teamGames' | 'teamId'> & { subset?: boolean }, minRatio: number, maxRatio: number, remaining?: ReadonlyMap<string, number>): boolean {
  // 延長・クラッチタイムは、出場率ではなく区間に出た試合の数で載せる（全選手スタッツ・ランキングと同じ）
  if (p.subset) return true;
  return matchesGamesPlayedRatioRange(p.games, p.teamGames, minRatio, maxRatio, remaining ? remaining.get(p.teamId) ?? 0 : undefined);
}
export type PlayerFigureQuery = Omit<ScorerQuery, 'minRatio'> & { /** 区間（省略は試合全体）と、区間を選んだときの索引。区間を選んでいて索引が無いときは空にする */ period?: PeriodRangeValue; periodSource?: SeasonPeriodSource | null; /** 全試合／ホーム／アウェイ（省略は全試合）。出場率の分母のチームの試合数も同じ会場で数える */ venue?: FigureVenue; /** 出場率の分母を所属していた間のチームの試合で数える（場面・バイウィークの区間を選んだとき。DESIGN.md 533章）。situation は場面（全選手スタッツと同じ） */ tenure?: PlayerFigureTenure | null; /** 点に数えた試合の scheduleKey を添える */ withKeys?: boolean };
/** 場面・バイウィークの区間を選んだときの出場率の数え方（DESIGN.md 522・533章） */
export interface PlayerFigureTenure { situation?: { base: PlayerSituationBase; value: string } | null }

/** 移籍選手は1選手1点（所属チームは teamIds）。期間は全選手スタッツと同じく、選手の試合ログに適用する。 */
export function buildPlayerFigurePoints(data: ScorerData, q: PlayerFigureQuery): PlayerFigurePoint[] {
  const changed = changedRegistrations(data.registrations), group = figureClassGroup(q.classification);
  const ownTeams = new Map<string, string>();
  for (const [id, logs] of data.teamLogs) for (const g of logs) ownTeams.set(`${g.scheduleKey}|${g.isHome}`, id);
  const ownTeamOf = (g: { scheduleKey: string; isHome: boolean }) => ownTeams.get(`${g.scheduleKey}|${g.isHome}`);
  const scope = <T extends Parameters<typeof filterGameLogs>[0][number]>(logs: T[]) =>
    filterByGameType(filterGameLogs(logs, { range: q.range, includePlayoffs: true, ...venueFilter(q.venue ?? 'all') }, undefined, undefined, undefined, undefined, q.category), q.gameType);
  const scopedTeams = new Map([...data.teamLogs].map(([id, logs]) => [id, scope(logs)]));
  const points: PlayerFigurePoint[] = [];
  const period = q.period ?? 'all';
  const periodOn = period !== 'all';
  if (periodOn && !q.periodSource) return points;
  const subset = period === 'ot' || period === 'clutch';
  const extraScoped = extraRuleUsesSelectedGames({ filterActive: q.range.kind !== 'all' || (q.venue ?? 'all') !== 'all' || !!q.tenure?.situation, gameType: q.gameType });
  const clutchIds = period === 'clutch' && q.periodSource ? clutchCandidates(q.periodSource, OVERTIME_MIN_GAMES, CLUTCH_RATIO_DEFAULT) : null;
  for (const p of data.players) {
    if (!scopedPlayerMatches(p, group, changed)) continue;
    const allLogs = data.playerLogs.get(p.playerId) ?? [];
    const classLogs = scopeLogsByClassification(allLogs, p.playerId, group, changed);
    // 場面・バイウィークの区間: 全選手スタッツの場面と同じく、今のチームの全試合のうち、条件と場面に当てはまる試合で出場率を数える（上限100%）
    const tenure = q.tenure ? playerTenureScope({ allLogs: classLogs, scopedLogs: scope(classLogs), ownTeamOf, teamLogs: data.teamLogs, scopeTeam: list => scope(list), situation: q.tenure.situation }) : null;
    const logs = tenure ? tenure.logs : scope(classLogs);
    let raw = sumPlayerGameLogs(logs);
    if (!raw.gamesPlayed) continue;
    const extraTotals = extraScoped ? raw : sumPlayerGameLogs(filterByGameType(classLogs, 'regular'));
    const played = logs.filter(g => g.min > 0);
    let doubles = { ...countDoubleTripleDoubles(played), games: played.length };
    // 区間を選んだときは、全選手スタッツ・ランキングと同じく、試合の条件で絞った試合の区間の値を索引から足す（DD2・TD3・PTS10 は試合全体でしか判定できない）
    let periodTeam: TeamSeasonRawTotals | null = null;
    if (periodOn) {
      const contributions = logs.map(g => seasonPeriodTotalsOf(q.periodSource!, p.playerId, g.scheduleKey, g.isHome, period)).filter((c): c is GamePeriodTotals => c !== null);
      if (!contributions.length) continue;
      const built = buildPeriodFilteredRawTotals(contributions);
      raw = built.raw; periodTeam = built.team;
      doubles = { dd: 0, td: 0, p10: 0, games: 0 };
      if (subset && raw.gamesPlayed < OVERTIME_MIN_GAMES) continue;
    }
    // 出場率の分母（所属期間）にだけ使う。USG%・PPP・DRtg の分母は本人が出場した試合の所属チームの合計（DESIGN.md 333章）
    const transferred = teamTotalsForTransferredPlayer(classLogs, logs, ownTeamOf, scopedTeams);
    const team = periodTeam ?? teamTotalsForPlayedGames(logs, ownTeamOf, data.teamLogs);
    const teamIds = [...new Set(logs.filter(g => g.min > 0).map(ownTeamOf).filter((id): id is string => !!id))];
    const lastPlayed = logs.filter(g => g.min > 0).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0).map(ownTeamOf).filter((id): id is string => !!id).pop();
    // 移籍選手の出場率も、分母の計算と同じ所属期間で数える。
    let teamGames = scopedTeams.get(p.teamId)?.length ?? 0;
    if (tenure) teamGames = tenure.teamGames;
    else if (transferred) {
      teamGames = 0;
      for (const id of teamIds) {
        const dates = classLogs.filter(g => ownTeamOf(g) === id).map(g => g.date).sort();
        teamGames += (scopedTeams.get(id) ?? []).filter(g => g.date >= dates[0]! && g.date <= dates[dates.length - 1]!).length;
      }
    }
    points.push({ id: p.playerId, playerId: p.playerId, name: p.name, teamId: p.teamId, teamName: p.teamName,
      division: data.divisions?.[q.category]?.[q.season]?.[p.teamId], teamIds, lastTeamId: lastPlayed ?? teamIds[teamIds.length - 1] ?? p.teamId,
      games: raw.gamesPlayed, teamGames, ratio: !teamGames ? 0 : tenure ? Math.min(100, 100 * raw.gamesPlayed / teamGames) : 100 * raw.gamesPlayed / teamGames, raw, team, summary: p, doubles, extraBasis: { gamesPlayed: extraTotals.gamesPlayed, totals: extraTotals },
      ...(subset ? { subset: true, rankOk: clutchIds ? clutchIds.has(p.playerId) : true } : {}),
      ...(q.withKeys ? { scheduleKeys: logs.map(g => g.scheduleKey) } : {}) });
  }
  return points;
}

const COLUMNS = new Map([...SEASON_TRADITIONAL_COLUMNS, ...SEASON_ADVANCED_COLUMNS].map(c => [c.key, c]));
/** 全選手スタッツと同じ列（key は pts・ast・fga・2pa・3pa・fta・fgpct・2ppct・3ppct・ftpct・efg・ts）の値。出せない値は null。 */
export function playerColumnValue(point: PlayerFigurePoint, key: string, mode: SeasonDisplayMode, season: string): number | null {
  const column = COLUMNS.get(key);
  if (!column) throw new Error(`列がありません: ${key}`);
  const ctx = buildSeasonBoxscoreCtx(point.raw, point.team, mode, Number(season.slice(0, 4)));
  const v = column.value(ctx, mode);
  return Number.isFinite(v) ? v : null;
}
export function playerColumnText(point: PlayerFigurePoint, key: string, mode: SeasonDisplayMode, season: string): string {
  const column = COLUMNS.get(key)!;
  return column.format(buildSeasonBoxscoreCtx(point.raw, point.team, mode, Number(season.slice(0, 4))), mode);
}
