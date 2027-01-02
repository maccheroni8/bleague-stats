import { useMemo, useRef } from "react";
import { teamChipColor } from "../lib/teamChipColors";
import { PLAYER_CAREER_ASTED_MIN_POINTS, PLAYER_CAREER_TOTAL_DEFS } from "../../shared/playerRecords";
import { CAREER_TOTAL_DEFS } from "../../shared/teamRecords";
import { CAREER_CONDITION_KEY_PREFIX, CAREER_ITEM_DEFS } from "../lib/playerConditionItems";
import type { LeagueRankingGameType, LeagueTeamRankEntry, TeamColors } from "../../shared/types";
import { ACTIVE_LABEL, ACTIVE_PARAM, activeAxis, activeNote } from "../lib/activePlayers";
import { buildExportFilename, classTitleLabel, classificationConditionLabels, classificationLabels, composeLabels, gameTypeLabels, leagueVenueLabels, type LeagueVenue } from "../lib/conditionLabels";
import { classTokens, isSplitClassificationGroup, topFileClassKey, type SplitClassificationGroup } from "../lib/classificationFilter";
import type { LeaguePlayerCareerTopFileWithSplit, SplitCareerKey } from "../../shared/careerTopSplit";
import { ClassificationNotes } from "./ClassificationNotes";
import { formatLeaguePlayerRecordValue, formatLeagueTeamCareerValue } from "../lib/careerRecords";
import { fetchDivisionHistory, fetchLeaguePlayerCareerTop, fetchLeagueTeamRankings } from "../lib/data";
import { classificationAxis, gameTypeAxis, leagueVenueAxis, simpleSelectAxis, statItemAxis } from "../lib/filterAxes";
import { leagueTeamCurrentCategoryLabel, leagueTeamDisplayName, leagueTeamLinkPath } from "../lib/leagueTeamNames";
import { SEASON_DISPLAY_MODE_LABELS, type SeasonGameTypeFilter } from "../lib/playerSeasonBoxscore";
import { deleteUrlParams, enumParam, numberParam, stringParam, useUrlState, type UrlCodec } from "../lib/urlState";
import { CLASSIFICATION_PARAM, GAME_TYPE_PARAM, VENUE_PARAM } from "../lib/urlFilterParams";
import { useJsonData } from "../lib/useJsonData";
import { CAREER_AVG_ITEMS, CAREER_PCT_ITEMS } from "../lib/careerAverage";
import { careerMinRange, type CareerMinRange } from "../lib/careerTotalsFile";
import { CareerAverageRanking } from "./CareerAverageRanking";
import { EligibilitySlider } from "./EligibilitySlider";
import { ConditionTitle } from "./ConditionTitle";
import { ExportImageButton } from "./ExportImageButton";
import { ExportTarget } from "./ExportTarget";
import { teamShortName } from "../../shared/teamNames";
import { FilterBar } from "./FilterBar";
import { PlayerNamePool } from "./PlayerNamePool";
import { PlayerPhoto } from "./PlayerPhoto";
import { statJa } from "../lib/statNames";
import { RankedList } from "./RankedList";
import { ResponsivePlayerName } from "./ResponsivePlayerName";
import { ResponsiveTeamName } from "./ResponsiveTeamName";
import { LastTeamName } from "./LastTeamName";
import { useLastTeamCheck } from "../lib/lastTeam";
import { TeamLogo } from "./TeamLogo";
import { useLeague, type League } from "../lib/league";

/**
 * ランキング > 個人／チーム > 通算記録（DESIGN.md 192章）: 過去に在籍した全選手・全クラブの通算成績（全シーズン合算）の順位。
 * 会場（トータル／ホーム／アウェイ）・試合区分（レギュラーシーズン／ポストシーズン／合算）・項目を選ぶ。
 * 個人は夜間の集計が書き出した上位20位（data/league-player-career-top.json。同じ値はすべて含む）、チームは全クラブ（data/league-team-rankings.json）
 */

// 個人の通算記録の項目: 通算成績（ボックススコアの合計）と、回数・在籍（リーグ優勝など。通算出場試合は通算成績の「試合数」と重なるので入れない。DESIGN.md 193章）。
// 回数・在籍の項目のキーは「career_titles」の形（スタッツの条件と同じ）
export const PLAYER_COUNT_ITEMS = CAREER_ITEM_DEFS.filter((d) => d.key !== "games");
const COUNT_GROUP = "回数・在籍";
const PLAYER_ITEMS = [
  ...PLAYER_CAREER_TOTAL_DEFS.map((d) => ({ key: d.key, label: d.label, group: "通算成績" })),
  ...PLAYER_COUNT_ITEMS.map((d) => ({ key: `${CAREER_CONDITION_KEY_PREFIX}${d.key}`, label: d.label, group: COUNT_GROUP })),
];
/** 平均の項目: 通算の1試合平均と、通算の成功率 */
const PLAYER_AVG_ITEMS = [
  ...CAREER_AVG_ITEMS.map((d) => ({ ...d, group: "1試合平均" })),
  ...CAREER_PCT_ITEMS.map((d) => ({ key: d.key, label: d.label, group: "成功率" })),
];
const PLAYER_STAT_PARAM = stringParam("stat", "pts", (v) => [...PLAYER_ITEMS, ...PLAYER_AVG_ITEMS].some((d) => d.key === v));
/** 合計／平均（URL agg=avg） */
const AGG_PARAM = enumParam<"total" | "avg">("agg", ["total", "avg"], "total");
/** 平均に載せる出場試合数の下限（URL cmin=60。最初の値は載せない。つまみに無い数は最初の値として扱う） */
const MIN_GAMES_KEY = "cmin";
function minGamesParam(r: CareerMinRange): UrlCodec<number> {
  const base = numberParam(MIN_GAMES_KEY, r.initial, r);
  return {
    ...base,
    read: (p) => {
      const v = base.read(p);
      return v !== undefined && (v - r.min) % r.step === 0 ? v : undefined;
    },
  };
}
const countNote = (league: League) =>
  `回数・在籍は、Bリーグ（2016-17シーズン）以降の${league === "one" ? "B2・B.ONE" : "B1・B.PREMIER"}の記録から数えた、各選手の最新の累計です（進行中のシーズンは現時点まで）。会場・試合区分は選べません。個人賞（MVP・ベストファイブ・最優秀新人賞・新人賞ベストファイブ・個人タイトル）は種類ごとの受賞数で、${league === "one" ? "B2の賞を数えます（B1・B.PREMIERの賞は数えません。B2の年間表彰はMVPだけです）" : "B2の賞は数えません"}。個人タイトルは、得点王・リバウンド王・アシスト王・スティール王・ブロック王・ベスト3P成功率賞・ベストFT成功率賞の受賞数の合計です。`;
const TEAM_STAT_PARAM = stringParam("stat", "wins", (v) => CAREER_TOTAL_DEFS.some((d) => d.key === v));
const PLAYER_RANK_TOP_N = 20;
/** 分けた区分 → 通算記録の上位のファイルの鍵 */
const SPLIT_CAREER_KEY: Record<SplitClassificationGroup, SplitCareerKey> = { 外国籍: "foreign", 帰化: "naturalized", アジア特別枠: "asia" };
const MULTI_CLASS_REASON = "通算記録は、区分を複数選んだ組み合わせでは見られません。日本人／外国籍／帰化／アジア特別枠／外国籍・帰化・アジアのどれか1つだけを選んでください。";
const SPLIT_COUNT_REASON = "回数・在籍の項目は、外国籍・帰化・アジア特別枠を分けた区分では見られません（試合ごとの区分で分けられないため）。";

/** 通算記録のランキングの URL（個人・チームの記録タブのカードから移るとき） */
export function careerRecordRankingUrl(opts: {
  mode: "player" | "team";
  venue: LeagueVenue;
  gameType: SeasonGameTypeFilter;
  statKey: string;
}): string {
  const p = new URLSearchParams();
  if (opts.mode === "player") p.set("m", "player");
  p.set("k", "career");
  VENUE_PARAM.write(p, opts.venue);
  GAME_TYPE_PARAM.write(p, opts.gameType);
  p.set("stat", opts.statKey);
  return `/rankings?${p.toString()}`;
}

export function PlayerCareerRecordRanking({ teamColors }: { teamColors: Record<string, TeamColors> | undefined }) {
  const exportRef = useRef<HTMLDivElement>(null);
  const [venue, setVenue] = useUrlState(VENUE_PARAM, "total");
  const [gameType, setGameType] = useUrlState(GAME_TYPE_PARAM, "regular");
  const [classification, setClassification] = useUrlState(CLASSIFICATION_PARAM, "all");
  const [activeParam, setActive] = useUrlState(ACTIVE_PARAM, "all");
  const [statParam, setStatKey] = useUrlState(PLAYER_STAT_PARAM, "pts");
  const [agg, setAgg] = useUrlState(AGG_PARAM, "total");
  const minRange = careerMinRange(gameType as LeagueRankingGameType, venue);
  const [minGames, setMinGames] = useUrlState(minGamesParam(minRange), minRange.initial);
  // 会場・試合区分を変えたら、下限をその条件の最初の値に戻す
  const changeVenue: typeof setVenue = (v) => {
    deleteUrlParams([MIN_GAMES_KEY]);
    setVenue(v);
  };
  const changeGameType: typeof setGameType = (v) => {
    deleteUrlParams([MIN_GAMES_KEY]);
    setGameType(v);
  };
  const average = agg === "avg";
  const activeOn = activeParam === "active";
  const isLast = useLastTeamCheck(true);
  const league = useLeague();
  const { data: file, loading } = useJsonData(
    () => (average ? Promise.resolve(null) : (fetchLeaguePlayerCareerTop(league) as Promise<LeaguePlayerCareerTopFileWithSplit>)),
    [league, average],
    { discardStale: true },
  );
  const avgItem = PLAYER_AVG_ITEMS.find((d) => d.key === statParam) ?? PLAYER_AVG_ITEMS.find((d) => d.key === "pts")!;
  // 合計と平均を切り替えたとき、切り替え先に無い項目（勝利数・回数・3P% など）を選んでいたら、項目を得点に戻す
  const changeAgg = (next: string) => {
    setAgg(next === "avg" ? "avg" : "total");
    if (!(next === "avg" ? PLAYER_AVG_ITEMS : PLAYER_ITEMS).some((d) => d.key === statParam)) setStatKey("pts");
  };

  const item = PLAYER_ITEMS.find((d) => d.key === statParam) ?? PLAYER_ITEMS.find((d) => d.key === "pts")!;
  const countDef = average ? undefined : PLAYER_COUNT_ITEMS.find((d) => `${CAREER_CONDITION_KEY_PREFIX}${d.key}` === item.key);
  const def = { key: item.key, label: item.label };
  // 登録区分を選んだときは、その区分で出場した試合だけの通算での上位（区分ごとの表。DESIGN.md 197・298・388章）。分けた区分も全シーズンの試合
  const classKey = topFileClassKey(classification);
  const splitKey = isSplitClassificationGroup(classification) ? SPLIT_CAREER_KEY[classification] : null;
  const splitCountBlocked = !!splitKey && !!countDef;
  // 通算記録の表は区分ごとに1つずつ作ってあるので、区分を複数選んだ組み合わせは見られない
  const multiClassBlocked = classTokens(classification).length > 1;
  // 現役を選んだときは、今季の名簿の選手だけの中での上位（現役の表。登録区分と組み合わせられる）
  const source = multiClassBlocked
    ? undefined
    : splitKey
    ? activeOn
      ? file?.byActiveSplitClass?.[splitKey]
      : file?.bySplitClass?.[splitKey]
    : activeOn
      ? file?.byActive?.[classKey ?? "all"]
      : classKey === "jp" || classKey === "intl"
        ? file?.byClassification?.[classKey]
        : file;
  const table = source ? (venue === "total" ? source.career : venue === "home" ? source.careerHome : source.careerAway) : undefined;
  const entries = countDef
    ? (source?.careerCounts?.[countDef.key] ?? [])
    : (table?.[gameType as LeagueRankingGameType]?.[def.key] ?? []);
  const rows = entries.flatMap((e) => (file?.players[e.playerId] ? [{ ...e, info: file.players[e.playerId]! }] : []));

  // 条件の行: 画面は「登録区分: 日本人」を書き、保存画像はタイトルの頭に区分名を付けるので書かない（DESIGN.md 472章）
  const conditionsFor = (labels: string[]) => {
    const classLabels = composeLabels(activeOn && ACTIVE_LABEL, classification !== "all" && labels);
    return countDef ? [...classLabels, "各選手の最新の累計"] : composeLabels(classLabels, leagueVenueLabels(venue), gameTypeLabels(gameType, null));
  };
  const conditions = conditionsFor(classificationLabels(classification));
  const exportConditions = conditionsFor(classificationConditionLabels(classification));
  const classTitle = classTitleLabel(classification);
  const exportTitle = `歴代 ${classTitle ? `${classTitle} ` : ""}個人通算記録 ${statJa(def.label)}ランキング`;
  const title = `歴代 個人通算記録 ${statJa(def.label)}ランキング`;
  const countDisabled = "回数・在籍の項目は、会場・試合区分を選べません。";
  const filename = buildExportFilename(["個人通算記録", "歴代", statJa(def.label), ...(classTitle ? [classTitle] : []), ...exportConditions]);

  return (
    <>
      <FilterBar
        simple
        stateKey="rankings:player:career"
        axes={[
          simpleSelectAxis({
            id: "careerAgg",
            label: "表示",
            options: [
              { value: "total", label: SEASON_DISPLAY_MODE_LABELS.total },
              { value: "avg", label: SEASON_DISPLAY_MODE_LABELS.perGame },
            ],
            value: agg,
            defaultValue: "total",
            onChange: changeAgg,
          }),
          classificationAxis(classification, setClassification, { season: null }),
          activeAxis(activeParam, setActive),
          { ...leagueVenueAxis(venue, changeVenue), ...(countDef ? { disabledReason: countDisabled } : {}) },
          gameTypeAxis(gameType, changeGameType, null, countDef ? { disabledReason: countDisabled } : {}),
          ...(average
            ? [
                {
                  kind: "popover" as const,
                  id: "careerMinGames",
                  label: "掲載基準",
                  tier: "primary" as const,
                  value: String(minGames),
                  defaultValue: String(minRange.initial),
                  onChange: () => setMinGames(minRange.initial),
                  summary: `通算${minGames}試合以上`,
                  chipValue: `通算${minGames}試合以上`,
                  content: (
                    <div className="career-min-slider">
                      <EligibilitySlider
                        label={venue === "total" ? "通算の出場試合数" : `${venue === "home" ? "ホーム" : "アウェイ"}の通算の出場試合数`}
                        value={minGames}
                        min={minRange.min}
                        max={minRange.max}
                        step={minRange.step}
                        format={(v) => `${v}試合`}
                        onChange={setMinGames}
                      />
                    </div>
                  ),
                },
              ]
            : []),
        ]}
      />
      <FilterBar simple wide stateKey="rankings:player:career:stat" axes={[average ? statItemAxis(PLAYER_AVG_ITEMS, avgItem.key, setStatKey) : statItemAxis(PLAYER_ITEMS, def.key, setStatKey)]} />
      {loading ? (
        <p className="loading">読み込み中...</p>
      ) : multiClassBlocked ? (
        <p className="empty-message">{MULTI_CLASS_REASON}</p>
      ) : average ? (
        <CareerAverageRanking item={avgItem} venue={venue} gameType={gameType} classification={classification} activeOn={activeOn} minGames={minGames} teamColors={teamColors} />
      ) : splitCountBlocked ? (
        <p className="empty-message">{SPLIT_COUNT_REASON}</p>
      ) : !file || !source ? (
        <p className="empty-message">データがありません</p>
      ) : rows.length === 0 ? (
        <p className="empty-message">この条件では該当選手がいません</p>
      ) : (
        <>
          <ExportImageButton
            targetRef={exportRef}
            filename={filename}
            baseDate={{ kind: "allTime", gameType: countDef ? "both" : gameType }}
            ranking={{ media: "写真", unit: "名", top: PLAYER_RANK_TOP_N }}
          />
          <ExportTarget ref={exportRef} className="export-target-compact export-target-rankings-player export-target-teamcol" baseDate={{ kind: "allTime", gameType: countDef ? "both" : gameType }}>
            <ConditionTitle title={title} conditions={conditions} exportTitle={exportTitle} exportConditions={exportConditions} />
            <PlayerNamePool names={rows.map((r) => r.info.name)}>
              <RankedList
                rows={rows}
                def={{
                  key: def.key,
                  label: def.label,
                  value: (r) => r.value,
                  format: (r) => (countDef ? `${r.value}${countDef.unit}` : formatLeaguePlayerRecordValue(def.key, r.value)),
                  higherIsBetter: true,
                }}
                tieKey={(r) => String(r.value)}
                rowKey={(r) => r.playerId}
                name={(r) => <ResponsivePlayerName name={r.info.name} exportLineFirst />}
                subLabel={(r) => (
                  <>
                    <LastTeamName teamId={r.info.teamId} name={r.info.teamName} last={isLast(r.info.latestSeason, [r.playerId])} />・{r.info.latestSeason}シーズンまで在籍確認
                  </>
                )}
                linkTo={(r) => `/players/${r.playerId}?season=${r.info.latestSeason}`}
                teamColor={(r) => teamColors?.[r.info.teamId]?.primary}
                chipColor={(r) => teamChipColor(r.info.teamId, teamColors)}
                colorSeason={() => undefined /* 通算は今の色 */}
                avatar={(r) => <PlayerPhoto playerId={r.playerId} size={56} className="player-cell-photo" placeholder />}
                exportKeepSub
                teamCol={{
                  abbr: (r) => teamShortName(r.info.teamId, r.info.teamName),
                  // 最終所属（今季プレーしていない選手）と在籍確認のシーズンは、チームの列に入らないので名前の下に置く
                  subWide: (r) => `${isLast(r.info.latestSeason, [r.playerId]) ? "最終所属・" : ""}${r.info.latestSeason}シーズンまで在籍確認`,
                }}
                nameLineFirst
                limit={PLAYER_RANK_TOP_N}
                sortable={false}
                compact
              />
              {activeOn && <p className="rule-change-footnote">※ {activeNote()}</p>}
              <ClassificationNotes filter={classification} scope="allTime" />
              {countDef && <p className="rule-change-footnote">※ {countNote(league)}</p>}
              {!countDef && def.key === "astedPct" && (
                <p className="rule-change-footnote">※ 通算得点が{PLAYER_CAREER_ASTED_MIN_POINTS.toLocaleString()}点以上の選手が対象です。得点のうち、アシストされた得点（アシストされた2P×2＋3P×3＋FT）の割合です。</p>
              )}
            </PlayerNamePool>
          </ExportTarget>
        </>
      )}
    </>
  );
}

export function TeamCareerRecordRanking({ teamColors }: { teamColors: Record<string, TeamColors> | undefined }) {
  const exportRef = useRef<HTMLDivElement>(null);
  const [venue, setVenue] = useUrlState(VENUE_PARAM, "total");
  const [gameType, setGameType] = useUrlState(GAME_TYPE_PARAM, "regular");
  const [statParam, setStatKey] = useUrlState(TEAM_STAT_PARAM, "wins");
  const league = useLeague();
  const { data: rankings, loading } = useJsonData(() => fetchLeagueTeamRankings(league), [league]);
  const { data: divisionHistory } = useJsonData(() => fetchDivisionHistory(), []);

  const def = CAREER_TOTAL_DEFS.find((d) => d.key === statParam) ?? CAREER_TOTAL_DEFS[0]!;
  const rows = useMemo(() => {
    if (!rankings) return [];
    const table = venue === "total" ? rankings.career : venue === "home" ? rankings.careerHome : rankings.careerAway;
    const entries: Record<string, LeagueTeamRankEntry> | undefined = table[gameType as LeagueRankingGameType]?.[def.key];
    return Object.entries(entries ?? {})
      .map(([teamId, entry]) => ({ teamId, entry }))
      .sort((a, b) => a.entry.rank - b.entry.rank || Number(a.teamId) - Number(b.teamId));
  }, [rankings, venue, gameType, def.key]);

  const conditions = composeLabels(leagueVenueLabels(venue), gameTypeLabels(gameType, null));
  const title = `歴代 チーム通算記録 ${statJa(def.label, "team")}ランキング`;
  const filename = buildExportFilename(["チーム通算記録", "歴代", statJa(def.label, "team"), ...conditions]);

  return (
    <>
      <FilterBar
        simple
        stateKey="rankings:team:career"
        axes={[leagueVenueAxis(venue, setVenue), gameTypeAxis(gameType, setGameType, null)]}
      />
      <FilterBar
        simple
        wide
        stateKey="rankings:team:career:stat"
        axes={[statItemAxis(CAREER_TOTAL_DEFS.map((d) => ({ key: d.key, label: d.label })), def.key, setStatKey)]}
      />
      {loading ? (
        <p className="loading">読み込み中...</p>
      ) : !rankings ? (
        <p className="empty-message">データがありません</p>
      ) : rows.length === 0 ? (
        <p className="empty-message">この条件では該当クラブがありません</p>
      ) : (
        <>
          <ExportImageButton
            targetRef={exportRef}
            filename={filename}
            baseDate={{ kind: "allTime", gameType: gameType }}
            ranking={{ media: "ロゴ", unit: "チーム", top: null }}
          />
          <ExportTarget ref={exportRef} className="export-target-compact export-target-rankings-team" baseDate={{ kind: "allTime", gameType: gameType }}>
            <ConditionTitle title={title} conditions={conditions} />
            <RankedList
              rows={rows}
              def={{
                key: def.key,
                label: def.label,
                value: (r) => r.entry.value,
                format: (r) => formatLeagueTeamCareerValue(r.entry.value),
                higherIsBetter: true,
              }}
              tieKey={(r) => String(r.entry.value)}
              rowKey={(r) => r.teamId}
              name={(r) => <ResponsiveTeamName teamId={r.teamId} name={leagueTeamDisplayName(r.teamId)} />}
              subLabel={(r) => leagueTeamCurrentCategoryLabel(r.teamId)}
              // 今そのリーグにいるクラブは今のシーズン、それ以外（昇格・降格済み等）は最後にそのリーグにいたシーズンのチーム詳細へ
              linkTo={(r) => leagueTeamLinkPath(divisionHistory, r.teamId, league)}
              teamColor={(r) => teamColors?.[r.teamId]?.primary}
              chipColor={(r) => teamChipColor(r.teamId, teamColors)}
              colorSeason={() => undefined /* 通算は今の色 */}
              saveAbbr={(r) => teamShortName(r.teamId, leagueTeamDisplayName(r.teamId))}
              avatar={(r) => <TeamLogo teamId={r.teamId} size={48} placeholder />}
              unit="チーム"
              sortable={false}
              statScope="team"
              compact
            />
          </ExportTarget>
        </>
      )}
    </>
  );
}
