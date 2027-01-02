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
import { ResponsiveTeamName } from "../components/ResponsiveTeamName";
import { fetchTeams, fetchTeamGameLogs, fetchDivisionHistory, fetchStandingsHistory } from "../lib/data";
import { useJsonData } from "../lib/useJsonData";
import { GAME_TYPE_PARAM } from "../lib/urlFilterParams";
import { divisionListParam, enumParam, situationalParam, useUrlState, type UrlCodec } from "../lib/urlState";
import { divisionMultiAxis, gameTypeAxis, situationalAxes, type FilterAxis } from "../lib/filterAxes";
import { type SituationalFilter } from "../lib/situational";
import { situationalFilterLabels } from "../lib/conditionLabels";
import { DIVISION_LABELS, divisionOrder } from "../lib/divisionGroups";
import { buildRatingScatter, ratingDomain, ratingColumn, RATING_KEYS, RATING_LABELS, DIVISION_RATING_COLORS, type RatingPoint, type RatingKey, ratingLabelLayout } from "../lib/figureRatings";
import { useNarrow, useTeamLabel, teamNameSortValue } from "../lib/teamLabel";
import { statJa } from "../lib/statNames";
import { statDescription } from "../lib/statDescriptions";
import type { FigureProps } from "./catalog";
import { useHighlightClubs } from "./highlightClubs";
import { highlightAxis } from './highlightAxis';
import { figurePeriodHead, FIGURE_PERIOD_PARAM, figurePeriodAxis, figurePeriodLabels, figurePeriodIsSubset, FIGURE_TEAM_SUBSET_NOTE, useFigureTeamPeriod } from "../lib/figurePeriod";
import "./RatingsScatterFigure.css";
import { TREND_COLOR, buildTrend, type Trend, trendAxis, trendCodec, trendText } from "../lib/figureTrend";
import { TrendLine } from "./TrendLine";
import { figureScopeExtras, figureScopeLabels, isFigureRangeOption, useFigureBiweek } from "./figureBiweek";
import { useFigureTeamSituation } from "./figureSituation";

const DEFAULT_RANGE: SituationalFilter = {range:{kind:"all"}};
// 期間だけを共通のURL形式で読む。他の図・表の勝敗等の条件を持ち込まない。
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
const divisionLabel=(division: Division | "unknown")=>division === "unknown" ? "地区不明" : DIVISION_LABELS[division];

export default function RatingsScatterFigure({season,category}:FigureProps) {
  const [gameType,setGameType]=useUrlState(gameCodec,"regular");
  const [urlFilter, setFilter] = useUrlState(rangeCodec,DEFAULT_RANGE);
  const half = useHalfRange(season, category, urlFilter, setFilter, gameType);
  const filter = half.filter;
  const bw = useFigureBiweek(season, category, filter, gameType);
  const [division,setDivision]=useUrlState(divisionCodec,NO_DIVISIONS);
  const [period,setPeriod]=useUrlState(FIGURE_PERIOD_PARAM,"all");
  const pp=useFigureTeamPeriod(season,category,period);
  const [trendOn,setTrendOn]=useUrlState(trendCodec,"off");
  const [tooltipId,setTooltipId]=useState<string|null>(null);
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const target=useRef<HTMLDivElement>(null);
  const plot=useRef<HTMLDivElement>(null);
  const teamLabel=useTeamLabel();
  const request=useJsonData(async()=>{
    const teams=await fetchTeams(season,category);
    const [standings,divisions,entries]=await Promise.all([fetchStandingsHistory(season,category).catch(()=>null),fetchDivisionHistory().catch(()=>null),Promise.all(teams.map(async team=>{
      try {return [team.teamId,await fetchTeamGameLogs(season,team.teamId,category)] as const;}
      catch {return [team.teamId,null] as const;}
    }))]);
    const missing=entries.filter(([,logs])=>logs===null).map(([id])=>id);
    return {teams,divisions,standings:standings?.at(-1)??null,missing,logs:new Map(entries.map(([id,logs])=>[id,logs??[]]))};
  },[season,category]);
  const ts = useFigureTeamSituation({ season, category, gameType, range: filter.range, logs: request.data?.logs, biweekPeriods: bw.periods });
  const model=useMemo(()=>request.data && !ts.waiting && !request.data.missing.length && !pp.waiting ? buildRatingScatter(request.data.teams,ts.apply(request.data.logs),request.data.divisions,{season,category,range:filter.range,gameType,period,periodSource:pp.source}) : null,[ts.apply, ts.waiting, request.data,season,category,filter,gameType,period,pp.source,pp.waiting]);
  const present=useMemo(()=>{
    const values=new Set(model?.points.map(point=>point.division??"unknown"));
    return [...divisionOrder(category).filter(d=>values.has(d)),...(values.has("unknown")?["unknown" as const]:[])];
  },[model]);
  const activeDivision=division.filter(d=>present.includes(d));
  const hl=useHighlightClubs({season,category,teams:request.data?.teams??[],divisionOf:id=>request.data?.divisions?.[category]?.[season]?.[id]});
  const visible=model?.points.filter(point=>activeDivision.length === 0 || activeDivision.includes(point.division??"unknown"))??[];
  // 傾向線はリーグ平均の線と同じく、リーグ全体のチームで計算する（地区で絞っても変えない）
  const trend=useMemo(()=>trendOn==="on"&&model?buildTrend(model.points.map(p=>({x:p.ortg,y:p.drtg}))):undefined,[model,trendOn]);
  const selected=visible.find(point=>point.teamId===selectedId)??null;
  const tooltip=visible.find(point=>point.teamId===tooltipId)??null;
  const rangeAxes=situationalAxes(filter, next => setFilter({ range: next.range }), { biweekPeriods: bw.periods, halves: half.halves, playoffOnly: half.playoffOnly }).filter(axis=>axis.id === "s.range" || (filter.range.kind === "dateRange" && (axis.id === "s.dateStart" || axis.id === "s.dateEnd"))).map(axis=>{
    if(axis.kind === "select") return {...axis,options:axis.options.filter(isFigureRangeOption)};
    return {...axis,tier:"primary" as const};
  });
  const axes:FilterAxis[]=[...rangeAxes, ts.axis,gameTypeAxis(gameType,setGameType,season),figurePeriodAxis(period,setPeriod),divisionMultiAxis<"unknown">({id:"ratingsDivision",divisions:present.filter((d):d is Division=>d!=="unknown"),extra:present.includes("unknown")?[{value:"unknown",label:"地区不明"}]:[],selected:activeDivision,onChange:setDivision}),trendAxis(trendOn,setTrendOn),highlightAxis(hl.axis)];
  const conditions=[season,seasonGameTypeLabels(season)[gameType],...(filter.range.kind === "all"?[]:situationalFilterLabels(filter, { season, gameType, biweekPeriods: bw.periods })),...(ts.label ? [ts.label] : []),...figurePeriodLabels(period),...(activeDivision.length === 0?[]:[activeDivision.map(divisionLabel).join("・")])];
  const standingById=new Map(request.data?.standings?.teams.map(team=>[team.teamId,team]));
  const standingText=(p:RatingPoint)=>{const st=standingById.get(p.teamId);return st?.division&&st.divisionRank?`${DIVISION_LABELS[st.division][0]}${st.divisionRank}`:"—";};
  // 小さいほど上位（地区順位）。他ページの表と同じく、最初に押したときは上位が先頭に来るよう符号を逆にする
  const standingOrder=(p:RatingPoint)=>{const st=standingById.get(p.teamId);return -((st?.division?divisionOrder(category).indexOf(st.division):99)*100+(st?.divisionRank??99));};
  const columns:Column<RatingPoint>[]=[
    {key:"team",label:"チーム",align:"left",sortValue:p=>teamNameSortValue(p.teamId,p.teamName),render:p=><button className="ratings-team-button" onClick={()=>choose(p.teamId,true)}><ResponsiveTeamName teamId={p.teamId} name={p.teamName}/></button>},
    {key:"division",label:"地区順位",sortValue:standingOrder,render:standingText},
    ...RATING_KEYS.map(key=>({key,label:RATING_LABELS[key],sortValue:(p:RatingPoint)=>p[key],render:(p:RatingPoint)=>`${ratingColumn(key).format!(p.row)}（${p.ranks[key]}位）`})),
  ];
  const baseDate={kind:"season" as const,season,gameType};
  const choose=(id:string,scroll=false)=>{setSelectedId(id);setTooltipId(scroll?null:id);if(scroll)plot.current?.scrollIntoView({block:"center",behavior:"smooth"});};
  return <section aria-label="ORtg・DRtgの散布図">
    <FilterBar axes={axes} stateKey="figures:ratings" onClearAll={()=>{ ts.clear();setFilter(DEFAULT_RANGE);setGameType("regular");setPeriod("all");setDivision(NO_DIVISIONS);setTrendOn("off");hl.setIds([]);}} />
    {request.loading||pp.loading?<p role="status">読み込み中…</p>:pp.failed?<p role="alert">Q別の記録を読み込めませんでした。ページを読み直してください。</p>:request.error || request.data?.missing.length?<p role="alert">チームの試合データを読み込めませんでした。ページを読み直してください。</p>:!model?.league || !visible.length?<p className="empty-message">この条件で表示できるチームがありません。</p>:<>
      <FigureExportButton targetRef={target} filename={`ORtg_DRtg_${[...conditions,...hl.fileLabels].join("_")}`} baseDate={baseDate}/>
      <ExportTarget ref={target} className="ratings-export" baseDate={baseDate}>
        {/* 見出しと条件の行はほかのページと同じ部品（半角スペースでだけ折り返す・区切りは「／」・初期値は書かない。DESIGN.md 239章・296章） */}
        <ConditionTitle periodHead={figurePeriodHead(period)} title={`${statJa("ORtg","team")} × ${statJa("DRtg","team")}`} exportScopeExtra={figureScopeExtras(bw, ts.label)} exportScope={`${season}シーズン`} conditions={conditions} />
        <p className="ratings-league">リーグ平均：ORtg {model.league.ortg.toFixed(2)} ／ DRtg {model.league.drtg.toFixed(2)}</p>
        <div className="ratings-legend">{present.map(d=><span key={d}><i style={{borderColor:DIVISION_RATING_COLORS[d]}}/>{divisionLabel(d)}</span>)}<span><i className="ratings-diagonal-key"/>NetRtg 0</span>{trend&&<span><i className="winpct-trend-key" style={{"--trend":TREND_COLOR} as CSSProperties}/>傾向線</span>}</div>
        <div ref={plot} onPointerDown={event=>{if(!(event.target as Element).closest(".ratings-point"))setTooltipId(null);}}>
          <RatingChart trend={trend} points={visible} all={model.points} league={model.league} selectedId={selected?.teamId??null} emphasized={hl.has} tooltip={tooltip} teamLabel={teamLabel} onSelect={id=>choose(id)} onDismiss={()=>setTooltipId(null)}/>
          <RatingChart exportOnly trend={trend} points={visible} all={model.points} league={model.league} selectedId={null} emphasized={hl.has} tooltip={null} teamLabel={teamLabel} onSelect={()=>{}} onDismiss={()=>{}}/>
        </div>
        <p className="figure-notes">破線の十字：選択した期間・試合区分{figurePeriodLabels(period).length?"・区間":""}のリーグ平均</p>
      </ExportTarget>
      {(model.omitted.length>0||!request.data?.divisions)&&<div className="figure-notes export-hide">{figurePeriodIsSubset(period)&&<p>{FIGURE_TEAM_SUBSET_NOTE}</p>}{model.omitted.length>0&&<p>対象試合がない、または値を確認できない{model.omitted.length}チームは表示していません。</p>}{!request.data?.divisions&&<p>地区の情報を読み込めないため、色分けは地区不明として表示しています。</p>}</div>}
      <div id="ratings-team-detail" className="ratings-team-detail" aria-live="polite">{selected?<>
        <h3><ResponsiveTeamName teamId={selected.teamId} name={selected.teamName}/></h3>
        <p>{selected.games}試合（{selected.firstDate}〜{selected.lastDate}）</p>
        <p>{RATING_KEYS.map(key=><span key={key}>{RATING_LABELS[key]} {ratingColumn(key).format!(selected.row)}（{selected.ranks[key]}位）　</span>)}</p>
      </>:<p>ロゴに触れるか押すと、チームの値とリーグ順位を表示します。</p>}</div>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="散布図のチーム一覧">
        <SortableTable columns={columns} rows={visible} rowKey={p=>p.teamId} defaultSortKey="netrtg" statScope="team"
          rowHighlightColor={p=>selected?.teamId===p.teamId||hl.has([p.teamId])?"var(--accent)":undefined} rowHighlightStrength={()=>"half"}/>
      </div>
    </>}
  </section>;
}
function RatingLogo({point,label,selected,emphasized,expanded,left,top,onSelect,onDismiss}:{point:RatingPoint;label:string;selected:boolean;emphasized:boolean;expanded:boolean;left:number;top:number;onSelect:()=>void;onDismiss:()=>void}) {
  const logoUrl = useTeamLogoUrl();
  const[failed,setFailed]=useState(false);
  const description=`${label}：${RATING_KEYS.map(key=>`${RATING_LABELS[key]} ${ratingColumn(key).format!(point.row)}（${point.ranks[key]}位）`).join("、")}`;
  return <button className={`ratings-point${selected?" is-selected":""}${emphasized?" is-emphasized":""}${expanded?" is-expanded":""}`} style={{left:`${left}%`,top:`${top}%`,borderColor:DIVISION_RATING_COLORS[point.division??"unknown"]}}
    aria-label={description} aria-pressed={selected} onPointerEnter={event=>{if(event.pointerType==="mouse")onSelect();}} onPointerLeave={event=>{if(event.pointerType==="mouse")onDismiss();}} onFocus={onSelect} onBlur={onDismiss} onClick={onSelect}>
    {failed?<span className="ratings-fallback">{teamShortName(point.teamId,point.teamName)}</span>:<img src={logoUrl(point.teamId)} alt="" width={26} height={26} loading="eager" onError={()=>setFailed(true)}/>}
  </button>;
}

function RatingChart({points,all,league,selectedId,emphasized,tooltip,teamLabel,onSelect,onDismiss,trend,exportOnly=false}:{trend?:Trend;points:RatingPoint[];all:RatingPoint[];league:Record<RatingKey,number>;selectedId:string|null;emphasized:(teamIds:readonly string[])=>boolean;tooltip:RatingPoint|null;teamLabel:(id:string,name:string)=>string;onSelect:(id:string)=>void;onDismiss:()=>void;exportOnly?:boolean}) {
  const ref=useRef<HTMLDivElement>(null);
  const [size,setSize]=useState(exportOnly?870:770);
  useEffect(()=>{
    if(exportOnly||!ref.current)return;
    const observer=new ResizeObserver(entries=>{const width=entries[0]?.contentRect.width;if(width)setSize(width);});
    observer.observe(ref.current);return ()=>observer.disconnect();
  },[exportOnly]);
  const mobile=!exportOnly&&size<500;
  // スマホ幅（560px以下）の画面では、図の上の順位ラベルを出さない（順位は吹き出しと一覧で見る）。PC幅と保存画像は出す（DESIGN.md 296章）
  const narrow=useNarrow();
  const hideRankLabels=!exportOnly&&narrow;
  const layout=useMemo(()=>hideRankLabels?{labels:[],height:size}:ratingLabelLayout(points,all,size,mobile),[points,all,size,mobile,hideRankLabels]);
  const domain=ratingDomain(all),position=(value:number)=>(value-domain.min)/(domain.max-domain.min)*100;
  return <div className={`ratings-chart ${exportOnly?"ratings-export-chart":"ratings-screen-chart"}`}>
    <div className="ratings-plot-wrap" style={{marginBottom:55+layout.height-size}}>
      <span className="ratings-y-label" title={statDescription("DRtg","team")}>DRtg ↑ 小さいほど良い</span>
      {trend&&<span className="winpct-r">{trendText(trend,"チーム")}</span>}
      <div className="ratings-plot" ref={ref}>
        <span className="ratings-guide-clip"><span className="ratings-net-zero"/></span>
        {domain.ticks.map(tick=><span key={`v${tick}`} className="ratings-grid-v" style={{left:`${position(tick)}%`}}/>)}
        {domain.ticks.map(tick=><span key={`h${tick}`} className="ratings-grid-h" style={{top:`${position(tick)}%`}}/>)}
        <span className="ratings-average-v" style={{left:`${position(league.ortg)}%`}}/><span className="ratings-average-h" style={{top:`${position(league.drtg)}%`}}/>
        {trend&&<TrendLine trend={trend} xDomain={domain} yDomain={domain} left={position} top={position}/>}
        <span className="ratings-quadrant top left">守備型</span><span className="ratings-quadrant top right">攻守とも良い</span><span className="ratings-quadrant bottom left">攻守とも課題</span><span className="ratings-quadrant bottom right">攻撃型</span>
        {layout.labels.map(box=>{
          const endX=Math.max(box.x,Math.min(box.anchorX,box.x+box.width)),endY=Math.max(box.y,Math.min(box.anchorY,box.y+box.height));
          const dx=endX-box.anchorX,dy=endY-box.anchorY;
          return <span key={box.id}>
            {box.leader&&<span className="ratings-label-leader" style={{left:`${box.anchorX/size*100}%`,top:`${box.anchorY/size*100}%`,width:`${Math.hypot(dx,dy)/size*100}%`,transform:`rotate(${Math.atan2(dy,dx)}rad)`}}/>}
            <span className="ratings-rank-label" style={{left:`${box.x/size*100}%`,top:`${box.y/size*100}%`,width:box.width,height:box.height,fontSize:mobile?9:10}}>{box.texts.map(text=><span key={text}>{text}</span>)}</span>
          </span>;
        })}
        {points.map(point=><RatingLogo key={point.teamId} point={point} label={teamLabel(point.teamId,point.teamName)} selected={selectedId===point.teamId} emphasized={emphasized([point.teamId])} expanded={tooltip?.teamId===point.teamId} left={position(point.ortg)} top={position(point.drtg)} onSelect={()=>onSelect(point.teamId)} onDismiss={onDismiss}/>)}
        {tooltip&&<div role="tooltip" className="ratings-tooltip" style={{left:`clamp(0px, calc(${position(tooltip.ortg)}% - 100px), calc(100% - 200px))`,top:`clamp(0px, calc(${position(tooltip.drtg)}% + 30px), calc(100% - 120px))`}}><strong>{teamLabel(tooltip.teamId,tooltip.teamName)}</strong>{RATING_KEYS.map(key=><span key={key}>{RATING_LABELS[key]} {ratingColumn(key).format!(tooltip.row)}（{tooltip.ranks[key]}位）</span>)}</div>}
      </div>
      {domain.ticks.map(tick=><span key={`x${tick}`} className="ratings-tick-x" style={{left:`${position(tick)}%`}}>{tick}</span>)}
      {domain.ticks.map(tick=><span key={`y${tick}`} className="ratings-tick-y" style={{top:`${position(tick)}%`}}>{tick}</span>)}
      <span className="ratings-x-label" title={statDescription("ORtg","team")}>ORtg → 大きいほど良い</span>
    </div>
  </div>;
}
