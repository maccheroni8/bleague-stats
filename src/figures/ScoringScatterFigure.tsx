import { useHalfRange } from "../lib/useHalfRange";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useTeamLogoUrl } from "../lib/useTeamLogoUrl";
import type { Division } from "../../shared/types";
import { teamShortName } from "../../shared/teamNames";
import { type SeasonGameTypeFilter } from "../../shared/gameType";
import { seasonGameTypeLabels } from "../lib/postseasonLabels";
import { FilterBar } from "../components/FilterBar";
import { SortableTable, type Column } from "../components/SortableTable";
import { ExportTarget } from "../components/ExportTarget";
import { ConditionTitle } from "../components/ConditionTitle";
import { FigureExportButton } from "./FigureExport";
import { TeamListLogo } from "../components/TeamListLogo";
import { ResponsiveTeamName } from "../components/ResponsiveTeamName";
import { fetchTeams, fetchTeamGameLogs, fetchDivisionHistory } from "../lib/data";
import { useJsonData } from "../lib/useJsonData";
import { GAME_TYPE_PARAM, PERSPECTIVE_PARAM } from "../lib/urlFilterParams";
import { divisionListParam, enumParam, situationalParam, useUrlState, type UrlCodec } from "../lib/urlState";
import { divisionMultiAxis, gameTypeAxis, perspectiveAxis, situationalAxes, type FilterAxis } from "../lib/filterAxes";
import { type SituationalFilter } from "../lib/situational";
import { situationalFilterLabels } from "../lib/conditionLabels";
import { DIVISION_LABELS, divisionOrder } from "../lib/divisionGroups";
import { DIVISION_RATING_COLORS } from "../lib/figureRatings";
import { buildScoringScatter, isMajorTick, scoringAxisKey, scoringDomain, scoringLabelStep, scoringPerGame, scoringShare, scoringYModes, SCORING_Y_LABELS, type ScoringPoint, type ScoringYMode } from "../lib/figureScoring";
import type { TeamPerspective } from "../lib/teamStatsColumns";
import { useTeamLabel, teamNameSortValue } from "../lib/teamLabel";
import { statJa } from "../lib/statNames";
import type { FigureProps } from "./catalog";
import { useHighlightClubs } from "./highlightClubs";
import { highlightAxis } from './highlightAxis';
import { figurePeriodHead, FIGURE_PERIOD_PARAM, figurePeriodAxis, figurePeriodLabels, figurePeriodIsSubset, FIGURE_TEAM_SUBSET_NOTE, useFigureTeamPeriod } from "../lib/figurePeriod";
import "./RatingsScatterFigure.css";
import "./ScoringScatterFigure.css";
import { TREND_COLOR, buildTrend, trendAxis, trendCodec, trendText } from "../lib/figureTrend";
import { TrendLine } from "./TrendLine";
import { figureScopeExtras, figureScopeLabels, isFigureRangeOption, useFigureBiweek } from "./figureBiweek";
import { useFigureTeamSituation } from "./figureSituation";

const DEFAULT_RANGE: SituationalFilter = {range:{kind:"all"}};
const rangeCodec: UrlCodec<SituationalFilter> = {
  keys:["rng"], read:p=>{
    const range=situationalParam.read(p)?.range;
    return range && (range.kind !== "recent" || range.n === 5 || range.n === 10) ? {range} : undefined;
  }, write:(p,value)=>situationalParam.write(p,{range:value.range}),
};
const gameCodec={...enumParam<SeasonGameTypeFilter>("gt",["regular","playoff","both"],"regular"),read:GAME_TYPE_PARAM.read};
type DivisionChoice = Division | "unknown";
const divisionCodec=divisionListParam<"unknown">("dv",["unknown"]);
const NO_DIVISIONS:DivisionChoice[]=[];
const yCodec=enumParam<ScoringYMode>("yc",["foreign","intl"],"foreign");
const divisionLabel=(division: Division | "unknown")=>division === "unknown" ? "地区不明" : DIVISION_LABELS[division];

type Key = "japanese" | "foreign" | "intl";
const STAT_LABEL: Record<Key,string> = { japanese:"日本人 PTS", foreign:"外国籍 PTS", intl:"外国籍・帰化・アジア PTS" };
/** 項目名。視点が相手なら「相手の…」、差なら「…の差（自チーム − 相手）」 */
const statName=(key:Key,pv:TeamPerspective)=>pv==="opp"?statJa(`opp ${STAT_LABEL[key]}`,"team"):pv==="diff"?`${statJa(STAT_LABEL[key],"team")}の差`:statJa(STAT_LABEL[key],"team");
const signed=(value:number,pv:TeamPerspective,digits=2)=>pv==="diff"&&Math.round(value*10**digits)>0?`+${value.toFixed(digits)}`:value.toFixed(digits);
const perGameText=(value:number,pv:TeamPerspective)=>`${signed(value,pv)}点`;
const shareText=(value:number|null,pv:TeamPerspective)=>value===null?"—":pv==="diff"?`${signed(value,pv)}ポイント`:`${value.toFixed(2)}%`;

export default function ScoringScatterFigure({season,category}:FigureProps) {
  const [gameType,setGameType]=useUrlState(gameCodec,"regular");
  const [urlFilter, setFilter] = useUrlState(rangeCodec,DEFAULT_RANGE);
  const half = useHalfRange(season, category, urlFilter, setFilter, gameType);
  const filter = half.filter;
  const bw = useFigureBiweek(season, category, filter, gameType);
  const [division,setDivision]=useUrlState(divisionCodec,NO_DIVISIONS);
  const [period,setPeriod]=useUrlState(FIGURE_PERIOD_PARAM,"all");
  const pp=useFigureTeamPeriod(season,category,period);
  const [perspective,setPerspective]=useUrlState(PERSPECTIVE_PARAM,"own");
  const [yParam,setYParam]=useUrlState(yCodec,"foreign");
  const [trendOn,setTrendOn]=useUrlState(trendCodec,"off");
  const [tooltipId,setTooltipId]=useState<string|null>(null);
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const target=useRef<HTMLDivElement>(null);
  const plot=useRef<HTMLDivElement>(null);
  const teamLabel=useTeamLabel();
  const modes=scoringYModes(season);
  const yMode:ScoringYMode=modes.includes(yParam)?yParam:modes[0]!;
  const request=useJsonData(async()=>{
    const teams=await fetchTeams(season,category);
    const [divisions,entries]=await Promise.all([fetchDivisionHistory().catch(()=>null),Promise.all(teams.map(async team=>{
      try {return [team.teamId,await fetchTeamGameLogs(season,team.teamId,category)] as const;}
      catch {return [team.teamId,null] as const;}
    }))]);
    const missing=entries.filter(([,logs])=>logs===null).map(([id])=>id);
    return {teams,divisions,missing,logs:new Map(entries.map(([id,logs])=>[id,logs??[]]))};
  },[season,category]);
  const ts = useFigureTeamSituation({ season, category, gameType, range: filter.range, logs: request.data?.logs, biweekPeriods: bw.periods });
  const model=useMemo(()=>request.data && !ts.waiting && !request.data.missing.length && !pp.waiting ? buildScoringScatter(request.data.teams,ts.apply(request.data.logs),request.data.divisions,{season,category,range:filter.range,gameType,period,periodSource:pp.source}) : null,[ts.apply, ts.waiting, request.data,season,category,filter,gameType,period,pp.source,pp.waiting]);
  const present=useMemo(()=>{
    const values=new Set(model?.points.map(point=>point.division??"unknown"));
    return [...divisionOrder(category).filter(d=>values.has(d)),...(values.has("unknown")?["unknown" as const]:[])];
  },[model,category]);
  const activeDivision=division.filter(d=>present.includes(d));
  const hl=useHighlightClubs({season,category,teams:request.data?.teams??[],divisionOf:id=>request.data?.divisions?.[category]?.[season]?.[id]});
  const xKey=scoringAxisKey("x",yMode) as Key, yKey=scoringAxisKey("y",yMode) as Key;
  const xOf=(p:ScoringPoint)=>scoringPerGame(p,xKey,perspective), yOf=(p:ScoringPoint)=>scoringPerGame(p,yKey,perspective);
  const visible=model?.points.filter(point=>activeDivision.length === 0 || activeDivision.includes(point.division??"unknown"))??[];
  // 傾向線はリーグ平均の線と同じく、リーグ全体のチームで計算する（地区で絞っても変えない）
  const trend=useMemo(()=>trendOn==="on"&&model?buildTrend(model.points.map(p=>({x:scoringPerGame(p,xKey,perspective),y:scoringPerGame(p,yKey,perspective)}))):undefined,[model,xKey,yKey,perspective,trendOn]);
  const selected=visible.find(point=>point.teamId===selectedId)??null;
  const tooltip=visible.find(point=>point.teamId===tooltipId)??null;
  // 軸・リーグ平均はリーグ全体が基準（地区で絞っても変えない）
  // 基本の範囲に収まる条件ではどの視点・縦軸でも同じ範囲。外に出る点があるときだけ、今の表示に限って広げる
  const domain=useMemo(()=>scoringDomain((model?.points??[]).flatMap(p=>[scoringPerGame(p,xKey,perspective),scoringPerGame(p,yKey,perspective)]),perspective,period!=="all"),[model,xKey,yKey,perspective]);
  const [plotWidth,setPlotWidth]=useState(700);
  useEffect(()=>{
    const el=plot.current?.querySelector(".ratings-plot");
    if(!el)return;
    const observer=new ResizeObserver(entries=>{const width=entries[0]?.contentRect.width;if(width)setPlotWidth(width);});
    observer.observe(el);return ()=>observer.disconnect();
  },[model,visible.length]);
  const labelStep=scoringLabelStep(plotWidth,domain,perspective==="diff"?34:26);
  const rangeAxes=situationalAxes(filter, next => setFilter({ range: next.range }), { biweekPeriods: bw.periods, halves: half.halves, playoffOnly: half.playoffOnly }).filter(axis=>axis.id === "s.range" || (filter.range.kind === "dateRange" && (axis.id === "s.dateStart" || axis.id === "s.dateEnd"))).map(axis=>{
    if(axis.kind === "select") return {...axis,options:axis.options.filter(isFigureRangeOption)};
    return {...axis,tier:"primary" as const};
  });
  const axes:FilterAxis[]=[...rangeAxes, ts.axis,gameTypeAxis(gameType,setGameType,season),figurePeriodAxis(period,setPeriod),perspectiveAxis(perspective,setPerspective),{
    kind:"select",id:"scoringY",label:"縦軸",tier:"primary",value:yMode,defaultValue:modes[0]!,
    options:modes.map(m=>({value:m,label:SCORING_Y_LABELS[m]})),onChange:value=>setYParam(value as ScoringYMode),
    ...(modes.length<2?{disabledReason:"このシーズンは外国籍だけを分けて見られません。外国籍・帰化・アジアの合計で表示します。"}:{}),
  },divisionMultiAxis<"unknown">({id:"scoringDivision",divisions:present.filter((d):d is Division=>d!=="unknown"),extra:present.includes("unknown")?[{value:"unknown",label:"地区不明"}]:[],selected:activeDivision,onChange:setDivision}),trendAxis(trendOn,setTrendOn),highlightAxis(hl.axis)];
  const conditions=[season,seasonGameTypeLabels(season)[gameType],...(filter.range.kind === "all"?[]:situationalFilterLabels(filter, { season, gameType, biweekPeriods: bw.periods })),...(ts.label ? [ts.label] : []),...figurePeriodLabels(period),...(activeDivision.length === 0?[]:[activeDivision.map(divisionLabel).join("・")])];
  const xName=statName(xKey,perspective), yName=statName(yKey,perspective);
  const cellNum=(value:number)=>perGameText(value,perspective).replace(/点$/,"");
  const cellShare=(value:number|null)=>shareText(value,perspective).replace(/ポイント$/,"");
  const columns:Column<ScoringPoint>[]=[
    {key:"team",label:"チーム",align:"left",sortValue:p=>teamNameSortValue(p.teamId,p.teamName),render:p=><button className="ratings-team-button" onClick={()=>choose(p.teamId,true)}><TeamListLogo teamId={p.teamId} name={p.teamName}/><ResponsiveTeamName teamId={p.teamId} name={p.teamName}/></button>},
    {key:"games",label:"G",sortValue:p=>p.games},
    {key:"x",label:xName,sortValue:xOf,render:p=>cellNum(xOf(p))},
    {key:"y",label:yName,sortValue:yOf,render:p=>cellNum(yOf(p))},
    {key:"xs",label:`${xName}の割合`,sortValue:p=>scoringShare(p,xKey,perspective)??Number.NaN,render:p=>cellShare(scoringShare(p,xKey,perspective))},
    {key:"ys",label:`${yName}の割合`,sortValue:p=>scoringShare(p,yKey,perspective)??Number.NaN,render:p=>cellShare(scoringShare(p,yKey,perspective))},
  ];
  const baseDate={kind:"season" as const,season,gameType};
  const choose=(id:string,scroll=false)=>{setSelectedId(id);setTooltipId(scroll?null:id);if(scroll)plot.current?.scrollIntoView({block:"center",behavior:"smooth"});};
  const league=model?.league??null;
  const x=(value:number)=>(value-domain.min)/(domain.max-domain.min)*100, y=(value:number)=>(domain.max-value)/(domain.max-domain.min)*100;
  const detail=(p:ScoringPoint)=><>
    <span>{xName} {perGameText(xOf(p),perspective)}（割合 {shareText(scoringShare(p,xKey,perspective),perspective)}）</span>
    <span>{yName} {perGameText(yOf(p),perspective)}（割合 {shareText(scoringShare(p,yKey,perspective),perspective)}）</span>
  </>;
  return <section aria-label="日本人と外国籍の得点の散布図" className="scoring-one-row">
    <FilterBar axes={axes} stateKey="figures:scoring" onClearAll={()=>{ ts.clear();setFilter(DEFAULT_RANGE);setGameType("regular");setPeriod("all");setDivision(NO_DIVISIONS);setTrendOn("off");hl.setIds([]);setPerspective("own");setYParam("foreign");}} />
    {request.loading||pp.loading?<p role="status">読み込み中…</p>:pp.failed?<p role="alert">Q別の記録を読み込めませんでした。ページを読み直してください。</p>:request.error || request.data?.missing.length?<p role="alert">チームの試合データを読み込めませんでした。ページを読み直してください。</p>:!league || !visible.length?<p className="empty-message">この条件で表示できるチームがありません。</p>:<>
      <FigureExportButton targetRef={target} filename={`${xName}_${yName}_${[...conditions,...hl.fileLabels].join("_")}`} baseDate={baseDate}/>
      <ExportTarget ref={target} className="ratings-export scoring-export" baseDate={baseDate}>
        <ConditionTitle periodHead={figurePeriodHead(period)} title={`${xName} × ${yName}`} exportScopeExtra={figureScopeExtras(bw, ts.label)} exportScope={`${season}シーズン`} conditions={conditions} />
        <p className="ratings-league">1試合平均　リーグ平均：{xName} {perGameText(xOf(league),perspective)} ／ {yName} {perGameText(yOf(league),perspective)}</p>
        <div className="ratings-legend">{present.map(d=><span key={d}><i style={{borderColor:DIVISION_RATING_COLORS[d]}}/>{divisionLabel(d)}</span>)}<span><i className="scoring-average-key"/>リーグ平均</span>{perspective==="diff"&&<span><i className="scoring-zero-key"/>0</span>}{trend&&<span><i className="winpct-trend-key" style={{"--trend":TREND_COLOR} as CSSProperties}/>傾向線</span>}</div>
        <div ref={plot} onPointerDown={event=>{if(!(event.target as Element).closest(".ratings-point"))setTooltipId(null);}}>
          <div className={`ratings-chart${trend?" scoring-with-trend":""}`}>
            <div className="ratings-plot-wrap">
              <span className="ratings-y-label">↑ {yName}（1試合平均）</span>
              {trend&&<span className="winpct-r">{trendText(trend,"チーム")}</span>}
              <div className="ratings-plot">
                {domain.ticks.map(tick=><span key={`v${tick}`} className={`ratings-grid-v scoring-grid ${isMajorTick(tick,domain.major)?"is-major":"is-minor"}`} style={{left:`${x(tick)}%`}}/>)}
                {domain.ticks.map(tick=><span key={`h${tick}`} className={`ratings-grid-h scoring-grid ${isMajorTick(tick,domain.major)?"is-major":"is-minor"}`} style={{top:`${y(tick)}%`}}/>)}
                <span className="ratings-average-v" style={{left:`${x(xOf(league))}%`}}/><span className="ratings-average-h" style={{top:`${y(yOf(league))}%`}}/>
                {perspective==="diff"&&<><span className="scoring-zero-v" style={{left:`${x(0)}%`}}/><span className="scoring-zero-h" style={{top:`${y(0)}%`}}/></>}
                {trend&&<TrendLine trend={trend} xDomain={domain} yDomain={domain} left={x} top={y}/>}
                {visible.map(point=><ScoringLogo key={point.teamId} point={point} label={teamLabel(point.teamId,point.teamName)} selected={selected?.teamId===point.teamId} emphasized={hl.has([point.teamId])} expanded={tooltip?.teamId===point.teamId} left={x(xOf(point))} top={y(yOf(point))}
                  description={`${teamLabel(point.teamId,point.teamName)}：${xName} ${perGameText(xOf(point),perspective)}、${yName} ${perGameText(yOf(point),perspective)}、${point.games}試合`} onSelect={()=>choose(point.teamId)} onDismiss={()=>setTooltipId(null)}/>)}
                {tooltip&&<div role="tooltip" className="ratings-tooltip scoring-tooltip" style={{left:`clamp(0px, calc(${x(xOf(tooltip))}% - 130px), calc(100% - 260px))`,top:`clamp(0px, calc(${y(yOf(tooltip))}% + 30px), calc(100% - 150px))`}}>
                  <strong>{teamLabel(tooltip.teamId,tooltip.teamName)}</strong>
                  <span>{xName} {perGameText(xOf(tooltip),perspective)}</span><span>{yName} {perGameText(yOf(tooltip),perspective)}</span>
                  <span>{tooltip.games}試合（{tooltip.firstDate}〜{tooltip.lastDate}）</span>
                </div>}
              </div>
              {domain.ticks.filter(tick=>isMajorTick(tick,domain.major)&&tick%labelStep===0).map(tick=><span key={`x${tick}`} className="ratings-tick-x" style={{left:`${x(tick)}%`}}>{tick}</span>)}
              {domain.ticks.filter(tick=>isMajorTick(tick,domain.major)&&tick%labelStep===0).map(tick=><span key={`y${tick}`} className="ratings-tick-y" style={{top:`${y(tick)}%`}}>{tick}</span>)}
              <span className="ratings-x-label">{xName}（1試合平均） →</span>
            </div>
          </div>
        </div>
      </ExportTarget>
      <div className="ratings-team-detail scoring-detail" aria-live="polite">{selected?<>
        <h3><ResponsiveTeamName teamId={selected.teamId} name={selected.teamName}/></h3>
        <p>{selected.games}試合（{selected.firstDate}〜{selected.lastDate}）</p>
        <p>{detail(selected)}</p>
      </>:<p>ロゴに触れるか押すと、チームの1試合平均と得点の割合を表示します。</p>}</div>
      {(model!.omitted.length>0||!request.data?.divisions)&&<div className="figure-notes export-hide">{figurePeriodIsSubset(period)&&<p>{FIGURE_TEAM_SUBSET_NOTE}</p>}{model!.omitted.length>0&&<p>対象試合がない、または値を確認できない{model!.omitted.length}チームは表示していません。</p>}{!request.data?.divisions&&<p>地区の情報を読み込めないため、色分けは地区不明として表示しています。</p>}</div>}
      <div className="table-scroll" tabIndex={0} role="region" aria-label="散布図のチーム一覧">
        <SortableTable columns={columns} rows={visible} rowKey={p=>p.teamId} defaultSortKey="y" statScope="team"
          rowHighlightColor={p=>selected?.teamId===p.teamId||hl.has([p.teamId])?"var(--accent)":undefined} rowHighlightStrength={()=>"half"}/>
      </div>
    </>}
  </section>;
}
const splitSeason=(modes:ScoringYMode[])=>modes.length>1;
function ScoringLogo({point,label,description,selected,emphasized,expanded,left,top,onSelect,onDismiss}:{point:ScoringPoint;label:string;description:string;selected:boolean;emphasized:boolean;expanded:boolean;left:number;top:number;onSelect:()=>void;onDismiss:()=>void}) {
  const logoUrl = useTeamLogoUrl();
  const[failed,setFailed]=useState(false);
  return <button className={`ratings-point${selected?" is-selected":""}${emphasized?" is-emphasized":""}${expanded?" is-expanded":""}`} style={{left:`${left}%`,top:`${top}%`,borderColor:DIVISION_RATING_COLORS[point.division??"unknown"]}}
    aria-label={description} aria-pressed={selected} onPointerEnter={event=>{if(event.pointerType==="mouse")onSelect();}} onPointerLeave={event=>{if(event.pointerType==="mouse")onDismiss();}} onFocus={onSelect} onBlur={onDismiss} onClick={onSelect}>
    {failed?<span className="ratings-fallback">{teamShortName(point.teamId,point.teamName)}</span>:<img src={logoUrl(point.teamId)} alt="" width={26} height={26} loading="eager" onError={()=>setFailed(true)}/>}
    <span className="scoring-sr">{label}</span>
  </button>;
}
