// 画面専用。既存の試合ログと個人詳細の列定義から計算する。
import { onCourtShareSeasonUnsupported } from './onCourtShareSeason';
import { matchesGamesPlayedRatioRange } from './gamesPlayedRatio';
import type { Category, Division, DivisionHistoryFile, PlayerGameLog, PlayerSummary, TeamGameLog } from '../../shared/types';
import type { SeasonRegistrationFile } from '../../shared/registration';
import { filterByGameType, type SeasonGameTypeFilter } from '../../shared/gameType';
import { filterGameLogs, type SituationalRange } from './situational';
import { sumPlayerGameLogs, sumTeamGameLogsFor, buildSeasonBoxscoreCtx, onCourtSharePct } from './playerSeasonBoxscore';
import { pppOfRaw } from './pppColumn';
import { onOffTotalsFromLogs } from './playerOnOffColumns';
import type { PlayerFigureTenure } from './figurePlayerPoints';
import { isSeasonRatio, playerTenureScope, ratioScopeOf } from './playerSituationScope';
import { changedRegistrations, scopedPlayerMatches, scopeLogsByClassification } from './registrationScopeCore';
import { figureClassGroup, type FigureClass } from './figureAge';
import { statJa } from './statNames';
export const SCORER_AXES = ['win', 'min', 'share', 'efg', 'on', 'ppp', 'pps'] as const;
export type ScorerAxis = typeof SCORER_AXES[number];
export const SCORER_LABELS: Record<ScorerAxis,string> = {win:statJa('出場試合の勝率'),min:'出場時間',share:'%PTS',efg:'eFG%',on:'On ORtg',ppp:'PPP',pps:'PPS'};
export const scorerAxisTitle = (axis:ScorerAxis) => axis === 'win' || axis === 'min' ? SCORER_LABELS[axis] : statJa(SCORER_LABELS[axis]);
export interface ScorerPoint {
  id:string; playerId:string; name:string; teamId:string; teamName:string; division?:Division;
  games:number; teamGames:number; wins:number; pts:number; totalPts:number; minutes:number;
  values:Record<ScorerAxis,number|null>;
}
export interface ScorerData {
  players:PlayerSummary[]; teams:{teamId:string;teamName:string}[];
  playerLogs:Map<string,PlayerGameLog[]>; teamLogs:Map<string,TeamGameLog[]>;
  divisions:DivisionHistoryFile|null; registrations:SeasonRegistrationFile|null;
}
export interface ScorerQuery {season:string;category:Category;range:SituationalRange;gameType:SeasonGameTypeFilter;classification:FigureClass;minRatio:number;/** 出場率の上限（%。省略は100＝上限なし） */maxRatio?:number;/** 出場率を「達成可能」で判定するときの、チームごとの残り試合数 */remainingByTeam?:ReadonlyMap<string,number>;/** 詳細フィルターなどで絞った選手（無ければ全員） */allowed?:ReadonlySet<string>;/** 場面・バイウィークの区間・前半戦と後半戦を選んだとき（DESIGN.md 533章） */tenure?:PlayerFigureTenure|null}
export function buildTopScorers(data:ScorerData,q:ScorerQuery):ScorerPoint[] {
  const changed=changedRegistrations(data.registrations),group=figureClassGroup(q.classification);
  const points:ScorerPoint[]=[];
  const ownTeams=new Map<string,string>();
  for(const [teamId,list] of data.teamLogs)for(const g of list)ownTeams.set(`${g.scheduleKey}|${g.isHome}`,teamId);
  const ownTeamOf=(g:{scheduleKey:string;isHome:boolean})=>ownTeams.get(`${g.scheduleKey}|${g.isHome}`);
  const scopeLogs=<T extends Parameters<typeof filterGameLogs>[0][number]>(list:T[])=>filterByGameType(filterGameLogs(list,{range:q.range,includePlayoffs:true},undefined,undefined,undefined,undefined,q.category),q.gameType);
  // 出場率は選手ごとに1つ（両チームの出場の合計 ÷ 今のチームの全試合。範囲はほかの図・ランキングと共通の ratioScopeOf）。
  // 合算（ほかに条件なし）はレギュラーシーズンとポストシーズンの試合。直近N試合（チームごとに選ぶので欠場も分母に入る）だけは、このチームでの出場 ÷ このチームの対象の全試合
  const recent=q.range.kind==='recent';
  const ratioScope=ratioScopeOf({range:q.range,gameType:q.gameType,biweek:!!q.tenure,situation:!!q.tenure?.situation});
  const scopedRatio=!recent&&!isSeasonRatio(ratioScope),useTenure=!!q.tenure||scopedRatio;
  const seasonRatio=!useTenure&&!recent;
  // 選んだ試合の中で数えるとき: 選手ごとに、今のチームの全試合（出場率の分母）と、場面に当てはまる本人の試合（移籍した選手は両チーム）を決める
  const tenureByPlayer=new Map<string,ReturnType<typeof playerTenureScope>>();
  if(useTenure)for(const p of data.players){
    if(q.allowed&&!q.allowed.has(p.playerId))continue;
    if(!scopedPlayerMatches(p,group,changed))continue;
    const all=scopeLogsByClassification(data.playerLogs.get(p.playerId)??[],p.playerId,group,changed);
    tenureByPlayer.set(p.playerId,playerTenureScope({allLogs:all,scopedLogs:scopeLogs(all),ownTeamOf,teamLogs:data.teamLogs,scopeTeam:list=>scopeLogs(list),situation:q.tenure?.situation}));
  }
  for(const team of data.teams){
    const allTeamLogs=data.teamLogs.get(team.teamId)??[];
    const scoped=filterByGameType(filterGameLogs(allTeamLogs,{range:q.range,includePlayoffs:true},undefined,undefined,undefined,undefined,q.category),q.gameType);
    if(!scoped.length)continue;
    const byKey=new Map(scoped.map(g=>[g.scheduleKey,g]));
    const candidates:ScorerPoint[]=[];
    for(const p of data.players){
      if(q.allowed&&!q.allowed.has(p.playerId))continue;
      if(!scopedPlayerMatches(p,group,changed))continue;
      const tenure=useTenure?tenureByPlayer.get(p.playerId):undefined;
      if(useTenure&&!tenure)continue;
      const logs=(tenure?tenure.logs:scopeLogsByClassification(data.playerLogs.get(p.playerId)??[],p.playerId,group,changed))
        .filter(g=>g.min>0&&byKey.get(g.scheduleKey)?.isHome===g.isHome);
      const teamGames=tenure?tenure.teamGames:seasonRatio?filterByGameType(data.teamLogs.get(p.teamId)??[],q.gameType).length:scoped.length;
      const ratioGames=tenure?tenure.logs.filter(g=>g.min>0).length
        :seasonRatio?filterByGameType(scopeLogsByClassification(data.playerLogs.get(p.playerId)??[],p.playerId,group,changed),q.gameType).filter(g=>g.min>0).length:logs.length;
      if(!logs.length||!matchesGamesPlayedRatioRange(ratioGames,teamGames,q.minRatio,q.maxRatio??100,q.remainingByTeam?q.remainingByTeam.get(p.teamId)??0:undefined))continue;
      const raw=sumPlayerGameLogs(logs);
      // 条件ありは個人詳細のシチュエーションと同じく本人の出場試合のチーム合計。
      const full=q.range.kind==='all'&&q.gameType==='regular'&&!(group!=='all'&&changed.has(p.playerId));
      // USG%・PPP・DRtg の分母は、本人が出場した試合のチーム合計（DESIGN.md 333章）
      const teamTotals=sumTeamGameLogsFor(scoped,new Set(logs.map(g=>g.scheduleKey)));
      const ctx=buildSeasonBoxscoreCtx(raw,teamTotals,'perGame',Number(q.season.slice(0,4)));
      const on=!onCourtShareSeasonUnsupported(q.season)?onOffTotalsFromLogs(logs,g=>byKey.get(g.scheduleKey)):null;
      const wins=logs.filter(g=>g.win).length;
      const singleTeam=(data.playerLogs.get(p.playerId)??[]).filter(g=>g.min>0&&g.gameType==='regular').length===logs.length;
      candidates.push({id:`${p.playerId}@${team.teamId}`,playerId:p.playerId,name:p.name,...team,
        division:data.divisions?.[q.category]?.[q.season]?.[team.teamId],games:logs.length,teamGames,wins,
        pts:raw.pts/raw.gamesPlayed,totalPts:raw.pts,minutes:raw.min,
        values:{win:100*wins/logs.length,min:raw.gamesPlayed>0?raw.min/raw.gamesPlayed:null,share:!onCourtShareSeasonUnsupported(q.season)?onCourtSharePct(raw,raw.ocPts,raw.ocTeamPts):null,
          efg:raw.fga>0?100*(raw.fgm+0.5*raw.tpm)/raw.fga:null,
          on:on&&on.on.ownPoss>0?100*on.on.ownPts/on.on.ownPoss:null,
          ppp:pppOfRaw(raw)??null,
          pps:raw.fga>0?raw.pts/raw.fga:null}});
    }
    candidates.sort((a,b)=>b.pts-a.pts||b.totalPts-a.totalPts||b.minutes-a.minutes||a.playerId.localeCompare(b.playerId,undefined,{numeric:true}));
    points.push(...candidates.slice(0,3));
  }
  return points;
}
export function scorerDomain(values:(number|null)[],axis:ScorerAxis|'pts'){
  const base:Record<ScorerAxis|'pts',[number,number,number]>={pts:[0,30,5],win:[0,100,5],min:[0,40,5],share:[0,50,5],efg:[30,80,5],on:[70,140,5],ppp:[0.5,1.5,0.05],pps:[0.5,2,0.05]};
  const [lo,hi,step]=base[axis],valid=values.filter((v):v is number=>v!==null&&Number.isFinite(v));
  const min=Math.min(lo,...valid.map(v=>Math.floor(v/step)*step)),max=Math.max(hi,...valid.map(v=>Math.ceil(v/step)*step));
  return {min,max,step,ticks:Array.from({length:Math.round((max-min)/step)+1},(_,i)=>Number((min+i*step).toFixed(6)))};
}
