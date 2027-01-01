import { withPppColumn } from "./pppColumn";
import { seasonBoxColumnsFor } from "./playerColumnsView";
import { useEffect, useMemo, useRef, useState } from "react";
import { CATEGORY_LABELS } from "./categoryLabels";
import { fetchPlayerCareers, fetchPlayers, fetchRegisteredPlayers, fetchTeams } from "./data";
import { leagueCacheKey, type League } from "./league";
import { loadPlayerLogs, loadPlayerLogsBundle, usesPlayerLogsBundle, type PlayerLogsReader } from "./playerLogsBundle";
import type { PlayerCareerCounts } from "../../shared/types";
import { useJsonData } from "./useJsonData";
import { useRemainingGames } from "./achievableGames";
import { PLAYER_STAT_DEFS } from "./statDefs";
import { PLAYER_PERIOD_FOUL_REASON, playerPeriodFoulUnavailable } from "./foulColumns";
import { foulColumnsSplit } from "./ruleChange";
import type { Column } from "../components/SortableTable";
import { buildBackToBackStatus, filterGameLogs, isDefaultFilter, type SituationalFilter } from "./situational";
import { rankSituationState, type RankSituation } from "./rankingSituation";
import { playerSituationGroupDefs } from "./playerSituationGroups";
import { SEASON_ADVANCED_COLUMNS_WITH_FTR } from "./ftrColumn";
import {
  SEASON_BOX_TABS,
  SEASON_SCORING_COLUMNS,
  SEASON_TRADITIONAL_COLUMNS,
  EMPTY_TEAM_TOTALS,
  buildSeasonBoxscoreCtx,
  countDigits,
  countDoubleTripleDoubles,
  filterByGameType,
  sumPlayerGameLogs,
  sumTeamGameLogsFor,
  type GamePeriodTotals,
  type PlayerSeasonRawTotals,
  type SeasonBoxTabKey,
  type SeasonBoxscoreColumn,
  type SeasonBoxscoreCtx,
  type SeasonDisplayMode,
  type SeasonGameTypeFilter,
  type TeamSeasonRawTotals,
} from "./playerSeasonBoxscore";
import { teamTotalsForPlayedGames } from "../../shared/playedTeamTotals";
import { shotTypeEntityColumns, SHOT_TYPE_DISPLAY_ORDER } from "./shotTypeBreakdown";
import { useAllTeamGameLogs, useLeagueSituationalContext } from "./teamRankingData";
import { CLUTCH_RATIO_DEFAULT, OVERTIME_MIN_GAMES, clutchCandidates, overtimeCandidates, seasonPeriodOption, seasonPeriodTotalsOf, sumPlayerPeriodTotals, useSeasonPeriodSources } from "./seasonPeriod";
import { isRookieFilter, matchesPositionFilter, type PlayerGroupFilter } from "./classificationFilter";
import { matchesGamesPlayedRatioRange } from "./gamesPlayedRatio";
import { playerTenureScope } from "./playerSituationScope";
import { needsClassificationRecompute, scopedPlayerMatches, scopeLogsByClassification, useClassScopedPlayers } from "./registrationScope";
import { extraRuleKey, extraRuleUsesSelectedGames, filterEligiblePlayers, filterShotPctMinAttempts, meetsExtraRule, type ExtraRuleBasis } from "./playerRankingEligibility";
import { rankDirectionProps } from "./rankDirection";
import { formatDecimal } from "./format";
import { hasRelatedStats, relatedStatsFor } from "./rankingRelatedStats";
import { ageForSeason } from "./age";
import { heightText, weightText } from "./profileMark";
import type { PlayerGameLog, PlayerSummary, TeamGameLog } from "../../shared/types";
import {
  activeStatConditionKeys,
  buildStatConditionItems,
  filterByStatConditions,
  hasActiveStatConditions,
  type StatConditionItemDef,
  type StatConditionsState,
} from "./statConditions";
import { CAREER_CONDITION_KEY_PREFIX, CAREER_ITEM_DEFS, playerCareerConditionDefs, playerProfileConditionDefs } from "./playerConditionItems";
import type { PeriodRangeValue } from "./periodRange";
import { meetsRoleShare, splitByRole, starterKnownKey, type RoleFilter } from "./appearanceRole";
import type { RankableStat } from "../components/RankedList";

export const PLAYER_RANK_TOP_N = 20;

export { extraRuleKey };

/** 選手ランキングのカテゴリ項目1つを表す最小限の型。valueがctx（未計算ならnull）を
 * 受け取れるようにし、SeasonBoxscoreColumn（PlayerGameLog取得が要る）とPLAYER_STAT_DEFS・
 * shotTypeEntityColumns（PlayerSummaryのみで完結、ctx不要）の両方をこの形に揃えて扱う */
export interface PlayerRankItem {
  key: string;
  label: string;
  higherIsBetter?: boolean;
  neutral?: boolean;
  value: (p: PlayerSummary, ctx: SeasonBoxscoreCtx | null) => number;
  format: (p: PlayerSummary, ctx: SeasonBoxscoreCtx | null) => string;
}

/**
 * シチュエーション別フィルタ・レギュラー/プレーオフ選択が既定値のときだけ使う0コスト経路。
 * PlayerSummary.totals（シーズン合計、既に取得済み）からSeasonBoxscoreColumnが必要とする
 * PlayerSeasonRawTotalsを組み立てる。PlayByPlays由来の項目（PTSOFFTO・DUNK・被アシスト内訳・
 * ペイント/ミッドレンジ分割・在コート区間・テクニカルファウル等）はPlayerSummaryに存在しない
 * ため0で埋める（Misc/スコアリングカテゴリはこの経路を使わず常にPlayerGameLogを取得する。
 * PlayerRankingSection参照）
 */
export function rawTotalsFromPlayerSummary(p: PlayerSummary): PlayerSeasonRawTotals {
  const t = p.totals;
  return {
    gamesPlayed: t.gamesPlayed,
    gamesStarted: t.gamesStarted,
    min: t.min,
    pts: t.pts,
    fgm: t.fgm,
    fga: t.fga,
    tpm: t.tpm,
    tpa: t.tpa,
    ftm: t.ftm,
    fta: t.fta,
    oreb: t.oreb,
    dreb: t.dreb,
    reb: t.reb,
    ast: t.ast,
    tov: t.tov,
    stl: t.stl,
    blk: t.blk,
    pf: t.pf,
    foulsDrawn: t.foulsDrawn,
    blockedAgainst: t.blockedAgainst,
    technicalFouls: 0,
    pt2in: 0,
    ptfb: 0,
    pt2nd: 0,
    plusMinus: t.plusMinus,
    ptsOffTov: 0,
    dunks: 0,
    basketCounts: 0,
    unsportsmanlikeFouls: 0,
    disqualifyingFouls: 0,
    technicalFoulsCat1: 0,
    technicalFoulsCat2: 0,
    flagrantFouls: 0,
    disruptiveFouls: 0,
    offensiveFoulsCommitted: 0,
    chargesDrawn: 0,
    assisted2m: 0,
    assisted3m: 0,
    assistedFtm: 0,
    paint2m: 0,
    paint2a: 0,
    mid2m: 0,
    mid2a: 0,
    onCourtOwnPoss: 0,
    onCourtOppPoss: 0,
    onCourtSeconds: 0,
    // 出場中の割合（Scoring・AST%）は試合ログからだけ出す（この経路の項目は「-」）
    ocGames: 0,
    ocPts: 0,
    ocFgm: 0,
    ocFga: 0,
    ocTpm: 0,
    ocTpa: 0,
    ocFtm: 0,
    ocFta: 0,
    ocTeamPts: 0,
    ocTeamFgm: 0,
    ocTeamFga: 0,
    ocTeamTpm: 0,
    ocTeamTpa: 0,
    ocTeamFtm: 0,
    ocTeamFta: 0,
    ocFgAssists: 0,
  };
}

/**
 * SeasonBoxscoreColumn（トラディショナル/アドバンスド/Misc/スコアリング共通の列定義、
 * 個人詳細ページ「シーズン別成績」・チーム詳細ページ「選手スタッツ」タブと同じ
 * src/lib/playerSeasonBoxscore.tsを再利用）をPlayerRankItemに変換する。
 * EFFだけは、条件なしのときは PlayerSummary.advanced.eff（バックエンドで計算済みの値）を直接使う（0コスト経路だと
 * technicalFouls が常に0になるため。rawTotalsFromPlayerSummary 参照）。試合の条件（対象期間・会場・試合種別・Q別など）を
 * 選んで試合ログから足し直しているときは、ほかの項目と同じく列の定義で計算する（effFromGames。設計書559章）
 */
/** 個人ランキングの平均/合計（DESIGN.md 179章）。30分換算は選べない */
export type PlayerRankMode = "perGame" | "total";

/** 条件なしのときの EFF。平均は players.json の1試合平均、合計はそれ×出場試合数 */
function effValue(p: PlayerSummary, mode: PlayerRankMode): number {
  return mode === "total" ? p.advanced.eff * p.gamesPlayed : p.advanced.eff;
}

function effText(p: PlayerSummary, mode: PlayerRankMode): string {
  return formatDecimal(effValue(p, mode), countDigits(mode));
}

export function boxColumnItem(col: SeasonBoxscoreColumn, mode: PlayerRankMode, effFromGames = false): PlayerRankItem {
  if (col.key === "eff" && !effFromGames) {
    return {
      key: col.key,
      label: col.label,
      ...rankDirectionProps(col.key),
      value: (p) => effValue(p, mode),
      format: (p) => effText(p, mode),
    };
  }
  // POSS: 列の定義は常に「-」なので、ランキングでは本人が出ている間のポゼッション数（PACE と同じ材料: 在コートの自チームと相手の攻撃回数の平均）を出す。
  // 出場中の記録がそろわないと「-」（保存キーの対象の列定義は変えない）
  if (col.key === "poss") {
    const poss = (ctx: SeasonBoxscoreCtx | null): number | null =>
      ctx && ctx.raw.onCourtSeconds > 0 ? (ctx.scaled.onCourtOwnPoss + ctx.scaled.onCourtOppPoss) / 2 : null;
    return {
      key: col.key,
      label: col.label,
      ...rankDirectionProps(col.key),
      value: (_p, ctx) => poss(ctx) ?? 0,
      format: (_p, ctx) => {
        const v = poss(ctx);
        return v === null ? "-" : formatDecimal(v, countDigits(mode));
      },
    };
  }
  return {
    key: col.key,
    label: col.label,
    ...rankDirectionProps(col.key),
    value: (_p, ctx) => (ctx ? col.value(ctx, mode) : 0),
    format: (_p, ctx) => (ctx ? col.format(ctx, mode) : "-"),
  };
}

/**
 * 平均/合計で値が変わらない項目（割合・率・試合数）。これらとProfile・Careerでは、平均/合計の切り替えを無効にする（DESIGN.md 179章）。
 * 名前に pct を含む項目（FG%・TOV%・%PTS・PAINT2%・シューティングの 2P% 等）もここに入れる
 */
/** 出場中の値で計算する項目（Scoring の %PTS〜%FTA・Misc の AST%。在コート基準の再集計。DESIGN.md 304章）。出場中の記録がそろう試合が無い選手は並べない */
export const ON_COURT_SHARE_STAT_KEYS: ReadonlySet<string> = new Set(["pctpts", "pctfgm", "pctfga", "pct3pm", "pct3pa", "pct2pm", "pct2pa", "pctftm", "pctfta", "astpct"]);
export { onCourtShareSeasonUnsupported } from "./onCourtShareSeason";
export const ON_COURT_SHARE_LEGACY_REASON = (label: string) =>
  `「${label}」は選手の出場中の記録から計算するため、このシーズンは出していません（出場中の記録の数え上げが無いため）。`;

export const DDTD_PERIOD_REASON = (label: string) => `「${label}」は試合全体の記録でしか判定できないため、Q別・前後半を選んでいるときは対象外です。`;

const MODE_INVARIANT_KEYS: ReadonlySet<string> = new Set(["g", "gs", "asttov", "usg", "efg", "ts", "pps", "poss", "pace", "ortg", "drtg", "netrtg", "per", "ppp"]);

export function displayModeApplies(category: string, statKey: string): boolean {
  if (category === "profile" || category === "career") return false;
  // 割合の項目でも、関連スタッツ（3P% の 3PM・3PA など）を並べる項目は、平均／合計の切り替えで関連スタッツだけが変わる（割合は変わらない）
  if (hasRelatedStats(category, statKey)) return true;
  return !MODE_INVARIANT_KEYS.has(statKey) && !statKey.startsWith("pct") && !statKey.endsWith("pct");
}

/** DD2・TD3（達成した試合数と出場試合数。ダブルダブル・トリプルダブルは試合全体で判定する。DESIGN.md 60-4・179章） */
export interface DoubleCounts {
  dd: number;
  td: number;
  /** 二桁得点試合（PTS10）。値の無い古いデータは undefined（「-」） */
  p10?: number;
  games: number;
}

/** DD2・TD3 の項目。合計は回数、平均は達成率（達成した試合÷出場試合）に、達成した試合数と出場試合数を添える */
export function doubleItems(countsOf: (p: PlayerSummary) => DoubleCounts | undefined, mode: PlayerRankMode): PlayerRankItem[] {
  const defs = [
    { key: "dd2", label: "DD2", count: (c: DoubleCounts) => c.dd },
    { key: "td3", label: "TD3", count: (c: DoubleCounts) => c.td },
    { key: "pts10", label: "PTS10", count: (c: DoubleCounts) => c.p10 },
  ];
  return defs.map((d) => ({
    key: d.key,
    label: d.label,
    value: (p) => {
      const c = countsOf(p);
      const n = c ? d.count(c) : undefined;
      if (!c || n === undefined) return 0;
      return mode === "total" ? n : c.games > 0 ? n / c.games : 0;
    },
    format: (p) => {
      const c = countsOf(p);
      const n = c ? d.count(c) : undefined;
      if (!c || n === undefined) return "-";
      if (mode === "total") return `${n}回`;
      const rate = c.games > 0 ? (100 * n) / c.games : 0;
      return `${rate.toFixed(2)}%（${n}/${c.games}）`;
    },
  }));
}

/** スタッツの条件で判定する DD2・TD3 の表示（平均は「45.0%」、合計は「27」） */
function doubleConditionText(c: DoubleCounts | undefined, count: number | undefined, mode: PlayerRankMode): string {
  if (!c || count === undefined) return "-";
  if (mode === "total") return String(count);
  return `${(c.games > 0 ? (100 * count) / c.games : 0).toFixed(2)}%`;
}

/** タブごとの列。ファウルの列は、2026-27以降のシーズン（foulSplit）ではTF・TF1・TF2・FLAG・DISR、それ以前ではUFOUL・TF（DESIGN.md 16-8章） */
export function seasonBoxColumnsByTab(foulSplit: boolean): Record<SeasonBoxTabKey, SeasonBoxscoreColumn[]> {
  return {
    traditional: SEASON_TRADITIONAL_COLUMNS,
    advanced: SEASON_ADVANCED_COLUMNS_WITH_FTR,
    misc: seasonBoxColumnsFor("misc", foulSplit),
    scoring: SEASON_SCORING_COLUMNS,
  };
}

export { withPppColumn };

/** PER はシーズン全体の値しか無いので、試合の条件を選んでいる間は選べない（設計書559章） */
export const PER_CONDITION_OFF_REASON = "条件を選んでいる間は選べません";
export const PER_CONDITION_OFF_MESSAGE = "PERはシーズン全体の値しかないため、条件を選んでいる間は表示しません。";

/** アドバンスドカテゴリのみ、SeasonBoxscoreColumnには無いPER（statDefs.ts、シーズン合計値の
 * みでフィルタ非対応）を追加する。ランキングページが従来から提供していた項目を引き続き
 * 使えるようにするための補完 */
export const EXTRA_ADVANCED_PLAYER_ITEMS: PlayerRankItem[] = PLAYER_STAT_DEFS.filter((d) => d.key === "per").map(
  (d) => ({
    key: d.key,
    label: d.label,
    ...rankDirectionProps(d.key),
    value: (p: PlayerSummary) => d.value(p),
    format: (p: PlayerSummary) => d.format(p),
  }),
);

/**
 * 「プロフィール」カテゴリの項目（身長・体重・年齢）。値はPlayerSummaryのみで完結し（ctx不要）、
 * シチュエーション別フィルタ・レギュラー/プレーオフ・Q別/前後半の対象外。値が無い選手（マスタ未登録・
 * 生年月日欠損）は0扱いで下位に並べず、ランキングから除外する（rowsのuseMemo参照）。
 * 身長・体重はplayers.jsonの値
 * （終了したシーズンは当時の値。補った値には＊。DESIGN.md 148章）。年齢はageForSeason()
 * （そのシーズンの6月30日か今日（日本時間）の早い方の時点。DESIGN.md 172章）
 */
export function buildProfileItems(season: string): PlayerRankItem[] {
  return [
    {
      key: "height",
      label: "身長",
      value: (p) => p.heightCm ?? 0,
      format: (p) => heightText(p) ?? "-",
    },
    {
      key: "weight",
      label: "体重",
      value: (p) => p.weightKg ?? 0,
      format: (p) => weightText(p) ?? "-",
    },
    {
      key: "age",
      label: "年齢",
      value: (p) => (p.birthDate ? ageForSeason(p.birthDate, season) : 0),
      format: (p) => (p.birthDate ? `${ageForSeason(p.birthDate, season)}歳` : "-"),
    },
  ];
}

/**
 * 「キャリア」カテゴリの項目（DESIGN.md 145章）。値は data/player-careers.json の、選んだシーズンの終了時点までの累計
 * （Bリーグ 2016-17 以降。B.PREMIER・B1 は B1／B.PREMIER の記録、B.ONE・B2 は B2／B.ONE の記録）。0 の選手はランキングに並べない（rows の useMemo 参照）。
 * 項目の一覧（CAREER_ITEM_DEFS）はスタッツの条件と共通（src/lib/playerConditionItems.ts）
 */
export function buildCareerItems(careerOf: (p: PlayerSummary) => PlayerCareerCounts | undefined): PlayerRankItem[] {
  return CAREER_ITEM_DEFS.map((d) => ({
    key: d.key,
    label: d.label,
    value: (p) => careerOf(p)?.[d.key] ?? 0,
    format: (p) => `${careerOf(p)?.[d.key] ?? 0}${d.unit}`,
  }));
}

/** 「キャリア」カテゴリの注記。数えている記録はリーグで違う（DESIGN.md 509章） */
export const careerNote = (league: League): string =>
  `回数はBリーグ（2016-17シーズン）以降、${league === "one" ? "B2・B.ONE" : "B1・B.PREMIER"}の記録から数えた、このシーズン終了時点までの累計です（進行中のシーズンは現時点まで）。対象はこのシーズンに登録していた選手です（出場の有無は問いません）`;

/**
 * スタッツの条件に使うと、選手の試合ログの読み込みが要る項目（Misc・Scoringのカテゴリにだけある項目）。
 * G・GS・MIN等、複数のカテゴリにある項目はトラディショナル側の扱い（読み込み不要）
 */
export const PLAYER_CONDITION_KEYS_NEEDING_LOGS: ReadonlySet<string> = (() => {
  const seen = new Set<string>();
  const needs = new Set<string>();
  // ファウルの列は、どちらの列の出し方（UFOUL・TF／TF1・TF2・FLAG・DISR）でも読み込みが要る
  for (const foulSplit of [false, true]) {
    for (const tab of SEASON_BOX_TABS) {
      for (const col of seasonBoxColumnsByTab(foulSplit)[tab.key]) {
        if (seen.has(col.key)) continue;
        seen.add(col.key);
        if (tab.key === "misc" || tab.key === "scoring") needs.add(col.key);
      }
    }
  }
  return needs;
})();

/**
 * 選手ランキングのスタッツの条件に選べる項目（DESIGN.md 162章）。今のタブに限らず全カテゴリから選べる。
 * ボックススコアの項目はランキングと同じ1試合平均の値（Q別・シチュエーション別を選んでいればその値）。
 * EFF・PER・PPP・シューティング・プロフィール・キャリアは、ランキングの表示と同じシーズン通算の値
 */
export function buildPlayerConditionDefs(
  season: string,
  mode: PlayerRankMode,
  ctxOf: (p: PlayerSummary, mode: PlayerRankMode) => SeasonBoxscoreCtx | null,
  shootingPerGame: Column<PlayerSummary>[],
  shootingTotal: Column<PlayerSummary>[],
  careerOf: (p: PlayerSummary) => PlayerCareerCounts | undefined,
  doublesOf: (p: PlayerSummary) => DoubleCounts | undefined,
  ddtdOff: boolean,
  league: League = "premier",
  // 試合の条件を選んでいるとき: EFF は試合ログから、PER は値が無いので条件に使えない（設計書559章）
  effFromGames = false,
  perOff = false,
): StatConditionItemDef<PlayerSummary>[] {
  // 判定は今の平均/合計の値（display）。displayOther は逆のほう（カウント系かの判定に使う。DESIGN.md 179章）
  const other: PlayerRankMode = mode === "total" ? "perGame" : "total";
  const defs: StatConditionItemDef<PlayerSummary>[] = [];
  const columnsByTab = seasonBoxColumnsByTab(foulColumnsSplit([season]));
  for (const tab of SEASON_BOX_TABS) {
    for (const col of tab.key === "advanced" ? withPppColumn(columnsByTab[tab.key]) : columnsByTab[tab.key]) {
      if (col.key === "eff" && !effFromGames) {
        defs.push({ key: "eff", label: col.label, group: tab.label, display: (p) => effText(p, mode), displayOther: (p) => effText(p, other), seasonTotal: true });
        continue;
      }
      defs.push({
        key: col.key,
        label: col.label,
        group: tab.label,
        display: (p) => {
          const ctx = ctxOf(p, mode);
          return ctx ? col.format(ctx, mode) : "-";
        },
        displayOther: (p) => {
          const ctx = ctxOf(p, other);
          return ctx ? col.format(ctx, other) : "-";
        },
        // 区間（ddtdOff と同じとき）は、選手の TF1・TF2・FLAG・DISR の値が無い
        disabledReason: playerPeriodFoulUnavailable(col.key, ddtdOff) ? PLAYER_PERIOD_FOUL_REASON : undefined,
      });
    }
    if (tab.key === "traditional") {
      // Q別/前後半を選んでいるときは値なし（「-」）で、条件に当てはまる選手がいなくなる（DESIGN.md 180章）
      const dd = (p: PlayerSummary, m: PlayerRankMode) => (ddtdOff ? "-" : doubleConditionText(doublesOf(p), doublesOf(p)?.dd, m));
      const td = (p: PlayerSummary, m: PlayerRankMode) => (ddtdOff ? "-" : doubleConditionText(doublesOf(p), doublesOf(p)?.td, m));
      const p10 = (p: PlayerSummary, m: PlayerRankMode) => (ddtdOff ? "-" : doubleConditionText(doublesOf(p), doublesOf(p)?.p10, m));
      defs.push(
        { key: "dd2", label: "DD2", group: tab.label, display: (p) => dd(p, mode), displayOther: (p) => dd(p, other) },
        { key: "td3", label: "TD3", group: tab.label, display: (p) => td(p, mode), displayOther: (p) => td(p, other) },
        { key: "pts10", label: "PTS10", group: tab.label, display: (p) => p10(p, mode), displayOther: (p) => p10(p, other) },
      );
    }
    if (tab.key === "advanced") {
      for (const item of EXTRA_ADVANCED_PLAYER_ITEMS) {
        defs.push({ key: item.key, label: item.label, group: tab.label, display: (p) => item.format(p, null), seasonTotal: true, disabledReason: perOff ? PER_CONDITION_OFF_REASON : undefined });
      }
    }
  }
  const cellText = (c: Column<PlayerSummary>, p: PlayerSummary) => (c.format ? c.format(p) : String(c.sortValue(p)));
  const shootingShown = mode === "total" ? shootingTotal : shootingPerGame;
  const shootingOther = mode === "total" ? shootingPerGame : shootingTotal;
  // B.ONE にはシュートの種類の記録が無いので、条件に選べない（キャリアは B2＋B.ONE の経歴で選べる。506-14章）
  (league === "one" ? [] : shootingShown).forEach((c, i) => {
    const o = shootingOther[i];
    defs.push({
      key: c.key,
      label: c.label,
      group: CATEGORY_LABELS.shooting,
      display: (p) => cellText(c, p),
      displayOther: o ? (p) => cellText(o, p) : undefined,
      seasonTotal: true,
    });
  });
  // 出場0試合の選手（Profile の対象に入る。DESIGN.md 173章）は、スタッツの項目を値なし（「-」）とし、条件に当てはまらない扱いにする
  const noGames = (p: PlayerSummary) => p.gamesPlayed === 0;
  const statDefs = defs.map((d) => ({
    ...d,
    display: (p: PlayerSummary) => (noGames(p) ? "-" : d.display(p)),
    displayOther: d.displayOther ? (p: PlayerSummary) => (noGames(p) ? "-" : d.displayOther!(p)) : undefined,
  }));
  return [...statDefs, ...playerProfileConditionDefs(season), ...playerCareerConditionDefs(careerOf)];
}

// 公式の選手ページで身長・体重が載っていない選手は 0 で入っているので、0 も値なしとして並べない（DESIGN.md 173章）
export function profileItemHasValue(p: PlayerSummary, statKey: string): boolean {
  if (statKey === "weight") return !!p.weightKg;
  if (statKey === "age") return !!p.birthDate;
  return !!p.heightCm;
}

/** 選手ランキングのカテゴリ。チーム版・チーム詳細ページ「選手スタッツ」タブと同じ
 * トラディショナル/アドバンスド/Misc/スコアリング（SeasonBoxTabKey）に、シューティングを
 * 追加したもの */
export type PlayerRankCategory = SeasonBoxTabKey | "shooting" | "profile" | "career";

/** 個人ランキングの集計に渡す条件（URL の状態から決まる値）。前シーズン比較では、前季にも同じ形で渡す（DESIGN.md 218章） */
export interface PlayerRankingParams {
  category: PlayerRankCategory;
  statKey: string;
  gamesRatio: number;
  /** 出場率の上限（0〜1。省略は上限なし） */
  gamesRatioMax?: number;
  /** 掲載基準の出場率を「達成可能」（今の出場試合数＋チームの残り試合数で、出場率に届く）で判定する */
  achievable: boolean;
  /**
   * 掲載基準の出場率を、選んだ試合の中だけで数える（出場した試合 ÷ 今のチームの、選んだ条件に当てはまる全試合。シーズン全体の出場率では判定しない）。
   * バイウィークの区間・前半戦と後半戦・ポストシーズン・会場・日付の期間指定のとき（playerSituationScope.ts の ratioScopeOf）
   */
  scopedRatio?: boolean;
  extraThreshold: number;
  /** 追加の基準の上限（詳細フィルタの基準の行の「以下」。省略は上限なし） */
  extraMax?: number;
  /** シュートタイプ・エリア別の成功率（Shooting）の最低試投数・上限（チームの試合数に掛ける倍率。詳細フィルタの基準の行。省略は最初の基準＝半分・上限なし。0は基準なし） */
  shotMin?: number;
  shotMax?: number;
  /** 登録区分＋ルーキー。ルーキーを選べないシーズンでは、呼び出し側が "all" にして渡す */
  group: PlayerGroupFilter;
  /** そのシーズンのルーキーの選手ID（group が "rookie" のときだけ使う。読み込み前は null） */
  rookieIds: ReadonlySet<string> | null;
  positions: string[];
  filter: SituationalFilter;
  gameType: SeasonGameTypeFilter;
  displayMode: SeasonDisplayMode;
  period: PeriodRangeValue;
  statConditions: StatConditionsState;
  /** スタメン出場時／ベンチ出場時だけで集計する（設計書433章）。省略は全試合 */
  role?: RoleFilter;
  /** 片方だけのとき、その形で出た試合が出場した試合の何%以上の人を載せるか（%の整数） */
  rolePercent?: number;
  /** クラッチタイムのとき、チームのクラッチタイムになった試合の何%以上に出た選手を載せるか（%。省略は50。最低3試合は別に残る）。設計書479章 */
  clutchRatio?: number;
  /** シチュエーション（全選手スタッツと同じ場面・同じ判定）。渡さなければ使わない */
  situation?: RankSituation;
}

/**
 * 選手ランキング（シーズン成績）の集計。シーズンを引数に取り、選んだ項目の「行・値の定義・スタッツの条件の項目」までを返す。
 * 今のシーズンの表と、前シーズン比較の前季（DESIGN.md 218章）で同じ処理を使うため、ページから切り出した。
 * enabled が false の間は何も読み込まない（前季は、比較をオンにしたときだけ読む）
 */
export function usePlayerSeasonRanking(
  season: string,
  params: PlayerRankingParams,
  opts: { enabled?: boolean; skipConditionItems?: boolean; league?: League; skipEligibility?: boolean; /** この選手だけを集計する（前季にもう一方のリーグだけでプレーした選手。呼び出し側で使い回す集合を渡す） */ onlyPlayerIds?: ReadonlySet<string> } = {},
) {
  const enabled = opts.enabled ?? true;
  const league: League = opts.league ?? "premier";
  // B.ONE には、シュートの種類（Shooting）の記録が無い。画面で選べないが、URL から来ても使わない（Career は B2＋B.ONE の経歴。506-14章）
  const { category, statKey, gamesRatio, gamesRatioMax, achievable, extraThreshold, group, rookieIds, positions, filter, gameType, displayMode, period, statConditions } = params;
  const role: RoleFilter = params.role ?? "both";
  const rolePercent = params.rolePercent ?? 50;
  const rookieActive = isRookieFilter(group);
  // クラッチタイムは、チームのクラッチタイムになった試合のうち、この割合（%）以上に出た選手（最低3試合。設計書479章）
  const clutchRatio = params.clutchRatio ?? CLUTCH_RATIO_DEFAULT;

  // シーズンを切り替えた直後は、読み込み中の間、前のシーズンのデータが残る（useJsonData）。別のシーズンのデータで集計しないよう、どのシーズンのデータかを添えて読み、今のシーズンと一致するときだけ使う
  const { data: playersData, loading: playersFetching, error: playersError } = useJsonData(
    () => (enabled ? fetchPlayers(season, league).then((list) => ({ season, league, list })) : Promise.resolve(null)),
    [season, enabled, league],
  );
  const { data: teamsData } = useJsonData(
    () => (enabled ? fetchTeams(season, league).then((list) => ({ season, league, list })) : Promise.resolve(null)),
    [season, enabled, league],
  );
  const players = playersData?.season === season && playersData.league === league ? playersData.list : null;
  const teams = teamsData?.season === season && teamsData.league === league ? teamsData.list : null;
  const playersLoading = playersFetching || (enabled && !players && !playersError);
  // 登録区分を選んだときは、シーズンの途中で区分が変わった選手を、その区分で出場した試合だけの値にする（DESIGN.md 298章）
  const classScope = useClassScopedPlayers(season, league, players, group, enabled);
  const { onlyPlayerIds } = opts;
  const scopedPlayers = useMemo(
    () => (onlyPlayerIds && classScope.players ? classScope.players.filter((p) => onlyPlayerIds.has(p.playerId)) : classScope.players),
    [classScope.players, onlyPlayerIds],
  );
  const groupOk = (p: PlayerSummary) => ((!rookieActive || (rookieIds !== null && rookieIds.has(p.playerId))) && scopedPlayerMatches(p, group, classScope.changed));
  /** 試合ログ（途中で区分が変わった選手は、選んだ区分の試合だけ） */
  const classLogs = (map: Map<string, PlayerGameLog[]>, id: string) => scopeLogsByClassification(map.get(id) ?? [], id, group, classScope.changed);

  const situationValue = params.situation?.value ?? "";
  // 場面は、試合の条件が効くカテゴリだけ（Shooting・Profile・Career では使わない）
  const situationActive = situationValue !== "" && category !== "shooting" && category !== "profile" && category !== "career";
  const filterActive = !isDefaultFilter(filter) || situationActive;
  const gameTypeActive = gameType !== "regular";
  // 区間は SEASON_PERIOD_OPTIONS（1Q〜4Q・前半・後半・延長）。値はピリオド別の索引から組み立てる（DESIGN.md 256章）
  const periodOption = seasonPeriodOption(period);
  const periodActive = periodOption.periods !== null;
  // 延長は、出場率などの掲載基準の代わりに「延長に出た試合が3試合以上」（256章の決定4）
  // クラッチタイムは、クラッチタイム出場率（最低3試合）に加えて、普通の個人ランキングと同じ出場率も一緒にかける（どちらも画面で変えられる）
  const overtimeActive = period === "ot" || period === "clutch";
  // 選んだ試合の中の出場率（期間が効くカテゴリで、延長以外。設計書533章）
  const scopedRatioActive = !!params.scopedRatio && category !== "shooting" && category !== "profile" && category !== "career" && period !== "ot";
  const conditionKeys = activeStatConditionKeys(statConditions);
  const conditionNeedsLogs = conditionKeys.some((k) => PLAYER_CONDITION_KEYS_NEEDING_LOGS.has(k));
  const conditionNeedsCareers = conditionKeys.some((k) => k.startsWith(CAREER_CONDITION_KEY_PREFIX));

  const { summaries, divisionHistory, opponentRecords, playerOwnTeamOf } = useLeagueSituationalContext(season, enabled, league);
  // 場面の材料（連戦は試合の概要から）と、選択欄の一覧。月はリーグの終わった試合がある月（直近N試合・連戦の所属チームは選手ごとに決め直す）
  const situationParam = params.situation;
  const backToBack = useMemo(() => (situationParam && summaries ? buildBackToBackStatus(summaries) : undefined), [situationParam, summaries]);
  const situationReady = !!summaries && !!divisionHistory && !!opponentRecords?.latestWinRates && !!playerOwnTeamOf;
  const situation = useMemo(
    () =>
      rankSituationState(
        situationParam
          ? playerSituationGroupDefs({
              season,
              league,
              divisionHistory,
              opponentRecords,
              backToBack,
              monthsWithData: new Set((summaries ?? []).filter((g) => g.gameEndedFlg).map((g) => Number(g.date.slice(5, 7)))),
              recentKeys: new Map(),
              ownTeamOf: () => undefined,
              biweekPeriods: situationParam.biweekPeriods,
            })
          : [],
        situationValue,
        situationActive,
        situationReady,
      ),
    [situationParam, season, league, divisionHistory, opponentRecords, backToBack, summaries, situationValue, situationActive, situationReady],
  );

  const [gameLogsState, setGameLogsByPlayer] = useState<{ season: string; league: League; map: Map<string, PlayerGameLog[]> } | null>(null);
  const gameLogsByPlayer = gameLogsState?.season === season && gameLogsState.league === league ? gameLogsState.map : null;
  const [gameLogsLoading, setGameLogsLoading] = useState(false);
  const fetchedPlayerIdsRef = useRef<Set<string>>(new Set());
  // 読み込み中のまとまりの数と、いま対象のシーズン（古いシーズンの読み込みの結果を捨てるため）
  const inFlightLogsRef = useRef(0);
  // 全選手の試合ログを1つにまとめたファイル（読み始めたら使い回す）
  const logsBundleRef = useRef<Promise<PlayerLogsReader | null> | null>(null);
  const playerCount = players?.length ?? 0;
  const seasonLogsRef = useRef(leagueCacheKey(season, league));

  // 「キャリア」カテゴリを開いたときだけ取得する
  // B.ONE は旧B2＋B.ONE の経歴（data/one/player-careers.json。DESIGN.md 506-14章）
  const careersNeeded = enabled && (category === "career" || conditionNeedsCareers);
  const { data: careers, loading: careersLoading } = useJsonData(
    () => (careersNeeded ? fetchPlayerCareers(league) : Promise.resolve(null)),
    [careersNeeded, league],
  );
  const careerBySeason = careers?.seasons[season];
  // Profile・Career の対象に加える、試合に一度も名前が無い登録選手（DESIGN.md 173・175章）。どちらかを開いたときだけ取得する
  const registeredTarget = category === "profile" || category === "career";
  const { data: registeredPlayers, loading: registeredLoading } = useJsonData(
    () => (enabled && registeredTarget ? fetchRegisteredPlayers(season, league) : Promise.resolve(null)),
    [enabled, registeredTarget, season, league],
  );

  // 「達成可能」の判定に使う、チームごとの残り試合数（レギュラーシーズン。マジックナンバーの元データと同じ）。チェックを入れたときだけ読む。
  // ファイルが無いシーズンは、残りなし（今の掲載基準と同じ結果）として扱う
  const achievableNeeded = enabled && achievable;
  const { remainingByTeam, ready: raceReady } = useRemainingGames(season, league, achievableNeeded);

  // Q別・前後半の値の元（ピリオド別の索引。そのシーズンの1ファイルずつ。選んでいるときだけ読む）
  const periodFiltersApply = category !== "shooting" && category !== "profile" && category !== "career";
  const { sources: periodSources, loading: periodSourceLoading, failedSeasons: periodFailedSeasons, retry: retryPeriodSource } = useSeasonPeriodSources(
    [season],
    enabled && periodFiltersApply && periodActive,
    league,
  );
  const periodSource = periodSources.get(season) ?? null;
  const overtimeIds = useMemo(
    () =>
      overtimeActive && periodFiltersApply && periodSource
        ? period === "clutch"
          ? clutchCandidates(periodSource, OVERTIME_MIN_GAMES, clutchRatio)
          : overtimeCandidates(periodSource, OVERTIME_MIN_GAMES, "ot")
        : null,
    [overtimeActive, periodFiltersApply, periodSource, period, clutchRatio],
  );

  // 項目ごとの追加の基準（FTM 1.0以上など）を、選んだ試合だけの1試合平均で判定するか。対象期間・場面・スタメン／ベンチ・ポストシーズンだけを選んだとき
  // （選ばないときはシーズン全体の値のまま。延長・クラッチタイムは出た試合数の基準だけで、追加の基準は使わない）
  const extraScoped = periodFiltersApply && !overtimeActive && extraRuleUsesSelectedGames({ filterActive: filterActive || role !== "both", gameType });
  const seasonExtraMin = extraScoped ? 0 : extraThreshold;
  const seasonExtraMax = extraScoped ? undefined : params.extraMax;

  const eligible: PlayerSummary[] = useMemo(() => {
    const players = scopedPlayers;
    if (!players || !teams) return [];
    // ルーキーの一覧を読み込むまでは空にする（全員分の試合ログを取りに行かないため）
    if (rookieActive && !rookieIds) return [];
    const positionSet = new Set(positions);
    // Profile・Career: 掲載基準（出場率）を使わず、そのシーズンに登録していた選手全員（出場の有無を問わない。DESIGN.md 173・175章）
    if (registeredTarget) {
      return [...players, ...(registeredPlayers ?? [])].filter((p) => groupOk(p) && matchesPositionFilter(p, positionSet));
    }
    // 延長: 延長に出た試合が基準以上の選手（シーズン全体）を先に選び、条件で絞ったあとの試合数でもう一度確かめる（rows）
    if (overtimeActive && periodFiltersApply) {
      if (!overtimeIds) return [];
      // クラッチタイムは、普通の出場率もかける（選んだ試合の中で数えるときは、あとで scopedRatioOk で判定する）。FTM などの追加の基準は使わない
      const pool = period === "clutch" && !scopedRatioActive ? filterEligiblePlayers(players, teams, gamesRatio, "", 0, remainingByTeam, gamesRatioMax ?? 1) : players;
      return pool.filter((p) => overtimeIds.has(p.playerId) && groupOk(p) && matchesPositionFilter(p, positionSet));
    }
    // 選んだ試合の中の出場率: あとで選んだ試合で判定する（ここではシーズン全体の出場率で落とさない。項目ごとの追加の基準も、選んだ試合の値であとで判定する）
    const base = (scopedRatioActive
      ? filterEligiblePlayers(players, teams, 0, extraRuleKey(statKey), seasonExtraMin, undefined, 1, seasonExtraMax)
      : filterEligiblePlayers(players, teams, gamesRatio, extraRuleKey(statKey), seasonExtraMin, remainingByTeam, gamesRatioMax ?? 1, seasonExtraMax)
    ).filter(
      (p) => groupOk(p) && matchesPositionFilter(p, positionSet),
    );
    if (category !== "shooting") return base;
    const withShots = base.filter((p) => !!p.shotTypes);
    return opts.skipEligibility ? withShots : filterShotPctMinAttempts(withShots, teams, statKey, params.shotMin, params.shotMax);
    // groupOk は group・rookieIds・classScope.changed から決まる
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopedPlayers, teams, gamesRatio, gamesRatioMax, remainingByTeam, statKey, seasonExtraMin, seasonExtraMax, scopedRatioActive, opts.skipEligibility, params.shotMin, params.shotMax, group, positions, rookieActive, rookieIds, category, registeredTarget, registeredPlayers, overtimeActive, period, periodFiltersApply, overtimeIds, classScope.changed]);

  // シーズンが変わったら取得済みキャッシュをリセットする
  useEffect(() => {
    seasonLogsRef.current = leagueCacheKey(season, league);
    fetchedPlayerIdsRef.current = new Set();
    logsBundleRef.current = null;
    setGameLogsByPlayer(null);
  }, [season, league]);

  // シチュエーション別フィルタ・レギュラー/プレーオフ切替が既定値以外、Misc/スコアリング
  // カテゴリ選択時（PlayByPlays由来の項目のみでシーズン集計に存在しない）、またはQ別/前後半
  // トグル選択時（対象試合のscheduleKey一覧・isHomeを得るのにPlayerGameLogが要る）だけ、
  // 対象選手（掲載基準・国籍区分フィルタ通過後）分のPlayerGameLogを取得する
  // （PlayersListPage.tsxの「全選手スタッツ」タブと同じ遅延取得方針）。出場率スライダー等で
  // 対象選手が増えても、既に取得済みの選手は再取得せず差分だけ追加する
  // シューティング・プロフィール・キャリアのカテゴリでは試合種別・シチュエーション別・Q別/前後半が効かない。
  // そのカテゴリを開いているときにスタッツの条件でボックススコアの項目を使うと、絞り込みの無いシーズンの値で判定する
  const filtersApply = periodFiltersApply;
  const effFilter: SituationalFilter = filtersApply ? filter : { range: { kind: "all" } };
  const effGameType: SeasonGameTypeFilter = filtersApply ? gameType : "regular";
  const effPeriodActive = filtersApply && periodActive;
  // 途中で区分が変わった選手が対象にいるときは、その区分の試合だけを試合ログから足し直す（率・上級スタッツも。DESIGN.md 298章）
  const roleActive = filtersApply && role !== "both";
  // 試合の条件を選んでいるか。PER はシーズン全体の値しか無いので、この間は出さない
  const perOff = filtersApply && (filterActive || gameTypeActive || periodActive || roleActive);
  // EFF を試合ログから計算するか（区分が途中で変わった選手の足し直しも含む）。条件なしは集計済みの値のまま
  const effFromGames = perOff || (filtersApply && needsClassificationRecompute(eligible, group, classScope.changed));
  const needsGameLogRecompute =
    (filtersApply && (filterActive || gameTypeActive || periodActive || roleActive)) ||
    category === "misc" ||
    category === "scoring" ||
    // PACE・POSS は試合の記録から数える（集計済みの値には無く、条件なしだと「-」になっていた）
    (category === "advanced" && (statKey === "pace" || statKey === "poss")) ||
    conditionNeedsLogs ||
    (filtersApply && needsClassificationRecompute(eligible, group, classScope.changed));
  // USG%・%-shareスタッツ・個人ORtg/DRtgの分母（チーム総計）用に、チーム版ランキングと共通の
  // フックで26チーム分のTeamGameLogを取得する。条件なしの表は players.json の playedTeamTotals（集計済みの分母）で足りるので、
  // 試合ログから足し直すとき（条件・Misc・Scoring など）と、playedTeamTotals の無い古いデータのときだけ読む
  // （スマホで、チームの試合ログ26件を読み終えるまで表が出なかった。DESIGN.md 355章）
  const teamLogsNeeded = needsGameLogRecompute || eligible.some((p) => !p.playedTeamTotals);
  const { gameLogsByTeam } = useAllTeamGameLogs(season, enabled && teamLogsNeeded ? teams : null, league);
  useEffect(() => {
    if (!needsGameLogRecompute || eligible.length === 0) return;
    const missing = eligible.filter((p) => !fetchedPlayerIdsRef.current.has(p.playerId));
    if (missing.length === 0) return;
    const fetchSeason = season;
    const fetchLeague = league;
    const fetchKey = leagueCacheKey(season, league);
    inFlightLogsRef.current += 1;
    setGameLogsLoading(true);
    for (const p of missing) fetchedPlayerIdsRef.current.add(p.playerId);
    // 多くの選手を読むときは、全選手を1つにまとめたファイルを1回だけ読む（読めなければ選手ごと。設計書582章）。一度読んだら、同じシーズンの残りの選手にも使う
    if (!logsBundleRef.current && playerCount > 0 && usesPlayerLogsBundle(missing.length, playerCount)) logsBundleRef.current = loadPlayerLogsBundle(season, league);
    (logsBundleRef.current ?? Promise.resolve(null))
      .then((reader) => loadPlayerLogs(fetchSeason, fetchLeague, missing.map((p) => p.playerId), reader))
      .then((results) => {
        // 読み込み中に対象の選手が変わっても（シーズンを切り替えた直後は、選手一覧とチーム一覧が別々に読み込まれて対象が2回変わる）、
        // 読めた分は捨てない（取得済みとして記録しているので、捨てると二度と読まれず、その選手が順位から抜ける）。シーズンが変わったときだけ捨てる
        if (seasonLogsRef.current !== fetchKey) return;
        setGameLogsByPlayer((prev) => {
          const next = new Map(prev?.season === fetchSeason && prev.league === fetchLeague ? prev.map : []);
          for (const [id, logs] of results) next.set(id, logs);
          return { season: fetchSeason, league: fetchLeague, map: next };
        });
      })
      .finally(() => {
        inFlightLogsRef.current -= 1;
        if (inFlightLogsRef.current === 0) setGameLogsLoading(false);
      });
  }, [needsGameLogRecompute, eligible, season, league, playerCount]);

  // スタメン出場時／ベンチ出場時（設計書433章）。先発かどうかは本人の行の isStarter。ベンチの試合は、同じチームの先発が記録にある試合（チームの starterPoints が 0 より大きい）だけ判定できる
  const starterKnown = useMemo(() => {
    const set = new Set<string>();
    if (!roleActive || !gameLogsByTeam) return set;
    for (const [teamId, logs] of gameLogsByTeam) for (const g of logs) if (g.starterPoints > 0) set.add(starterKnownKey(teamId, g.scheduleKey));
    return set;
  }, [roleActive, gameLogsByTeam]);
  const roleScope = (logs: PlayerGameLog[], p: PlayerSummary) =>
    splitByRole(logs, roleActive ? role : "both", (g) => starterKnown.has(starterKnownKey(playerOwnTeamOf?.({ scheduleKey: g.scheduleKey, isHome: g.isHome }) ?? p.teamId, g.scheduleKey)));

  // USG%・%-shareスタッツ・個人ORtg/DRtgの分母（チーム総計）。gameLogsByTeamから選手側と
  // 同じシチュエーション別フィルタ・レギュラー/プレーオフ条件で組み立てる
  const teamScopes = useMemo<{ totals: Map<string, TeamSeasonRawTotals>; logs: Map<string, TeamGameLog[]> } | null>(() => {
    if (!gameLogsByTeam) return null;
    const totals = new Map<string, TeamSeasonRawTotals>();
    const scopedLogs = new Map<string, TeamGameLog[]>();
    for (const [teamId, logs] of gameLogsByTeam) {
      const situational = filterGameLogs(logs, { ...effFilter, includePlayoffs: true }, opponentRecords, divisionHistory, season, () => teamId, league);
      const scoped = filterByGameType(situational, effGameType);
      scopedLogs.set(teamId, scoped);
      totals.set(teamId, sumTeamGameLogsFor(scoped, new Set(scoped.map((g) => g.scheduleKey))));
    }
    return { totals, logs: scopedLogs };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameLogsByTeam, filtersApply, filter, gameType, opponentRecords, divisionHistory, season, league]);
  const teamTotalsByTeamId = teamScopes?.totals ?? null;

  /** 対象期間・試合区分などで絞った試合ログ（選手・チーム共通） */
  const scopeLogs = <T extends Parameters<typeof filterGameLogs>[0][number]>(list: T[], ownTeam: Parameters<typeof filterGameLogs>[5]) =>
    filterByGameType(filterGameLogs(list, { ...effFilter, includePlayoffs: true }, opponentRecords, divisionHistory, season, ownTeam, league), effGameType);
  // 場面を選んでいるとき: 選手ごとの、場面に当てはまる試合と、出場率の分母（今のチームのその場面の全試合）。全選手スタッツと同じ部品で数える
  const situationScopes = useMemo(() => {
    if (!situationActive || !situationParam || !situationReady || !gameLogsByPlayer || !gameLogsByTeam) return null;
    const map = new Map<string, { logs: PlayerGameLog[]; teamGames: number }>();
    for (const p of eligible) {
      const logs = classLogs(gameLogsByPlayer, p.playerId);
      map.set(
        p.playerId,
        playerTenureScope({
          allLogs: logs,
          scopedLogs: scopeLogs(logs, playerOwnTeamOf),
          ownTeamOf: (g) => playerOwnTeamOf?.(g),
          teamLogs: gameLogsByTeam,
          scopeTeam: (list, t) => scopeLogs(list, () => t),
          situation: { base: { season, league, divisionHistory, opponentRecords, backToBack, biweekPeriods: situationParam.biweekPeriods }, value: situationValue },
        }),
      );
    }
    return map;
    // effFilter・effGameType は filter・gameType・filtersApply から決まる
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [situationActive, situationParam, situationReady, situationValue, gameLogsByPlayer, gameLogsByTeam, eligible, filter, gameType, filtersApply, opponentRecords, divisionHistory, season, league, playerOwnTeamOf, backToBack, group, classScope.changed]);
  /** 選んだ条件（対象期間・試合区分・場面など）に当てはまる、この選手の試合ログ */
  const scopedLogsOf = (p: PlayerSummary): PlayerGameLog[] =>
    situationActive ? (situationScopes?.get(p.playerId)?.logs ?? []) : scopeLogs(classLogs(gameLogsByPlayer ?? new Map(), p.playerId), playerOwnTeamOf);

  // Q別・前後半は、ピリオド別の索引が読めてから集計する（読めないシーズンは表を出さない）
  const periodDataReady = !effPeriodActive || !!periodSource;

  const seasonStartYear = Number(season.split("-")[0]);
  const ctxByPlayer = useMemo<Map<string, SeasonBoxscoreCtx> | null>(() => {
    if (teamLogsNeeded && !teamTotalsByTeamId) return null;
    if (needsGameLogRecompute && !gameLogsByPlayer) return null;
    if (situationActive && !situationScopes) return null;
    if (effPeriodActive && !periodDataReady) return null;
    const map = new Map<string, SeasonBoxscoreCtx>();
    for (const p of eligible) {
      if (effPeriodActive) {
        // Q別・前後半: 試合単位でピリオド別の索引から組み立てる（team総計もこの選手が出場した試合の
        // 期間限定値。個人詳細ページのQ別・前後半と同じ設計。DESIGN.md 256章）
        const scoped = roleScope(scopedLogsOf(p), p).kept;
        const contributions: GamePeriodTotals[] = [];
        for (const log of scoped) {
          const c = seasonPeriodTotalsOf(periodSource!, p.playerId, log.scheduleKey, log.isHome, period);
          if (c) contributions.push(c);
        }
        const { raw, team } = sumPlayerPeriodTotals(contributions);
        map.set(p.playerId, buildSeasonBoxscoreCtx(raw, team, "perGame", seasonStartYear));
        continue;
      }
      let team = teamTotalsByTeamId?.get(p.teamId) ?? EMPTY_TEAM_TOTALS;
      if (needsGameLogRecompute) {
        const scoped = roleScope(scopedLogsOf(p), p).kept;
        // USG%・PPP・DRtg の分母: 本人が出場した試合の、その試合の所属チームの合計（条件の有無・移籍によらない。DESIGN.md 333章）
        if (gameLogsByTeam) team = teamTotalsForPlayedGames(scoped, playerOwnTeamOf ?? (() => p.teamId), gameLogsByTeam);
        map.set(p.playerId, buildSeasonBoxscoreCtx(sumPlayerGameLogs(scoped), team, "perGame", seasonStartYear));
      } else {
        // 試合ログを読まない経路（条件なし）。分母は集計済みの値（players.json の playedTeamTotals。本人が出場した試合の所属チームの合計）を使う
        map.set(p.playerId, buildSeasonBoxscoreCtx(rawTotalsFromPlayerSummary(p), p.playedTeamTotals ?? team, "perGame", seasonStartYear));
      }
    }
    return map;
  }, [
    teamLogsNeeded,
    teamTotalsByTeamId,
    gameLogsByTeam,
    needsGameLogRecompute,
    gameLogsByPlayer,
    eligible,
    filtersApply,
    filter,
    gameType,
    opponentRecords,
    divisionHistory,
    season,
    league,
    playerOwnTeamOf,
    seasonStartYear,
    effPeriodActive,
    periodDataReady,
    periodSource,
    period,
    group,
    classScope.changed,
    role,
    roleActive,
    starterKnown,
    situationActive,
    situationScopes,
  ]);

  // 試合の条件（地区・勝敗・会場など）で絞っているときは、行に出すクラブを「条件に当てはまる試合で所属していたクラブ。複数あれば、その中の最新のクラブ」にする
  // （シーズンの途中で移籍した選手の行に、条件に当てはまらない最新のクラブが出ないように。DESIGN.md 213章）。条件を付けていないときは、選手の最新の所属のまま
  const conditionedClubByPlayer = useMemo<Map<string, { teamId: string; teamName: string }> | null>(() => {
    if (!filtersApply || !filterActive || !gameLogsByPlayer || !teams || !playerOwnTeamOf) return null;
    const teamNameById = new Map(teams.map((t) => [t.teamId, t.teamName]));
    const map = new Map<string, { teamId: string; teamName: string }>();
    for (const p of eligible) {
      const scoped = roleScope(scopedLogsOf(p), p).kept;
      let latest: PlayerGameLog | null = null;
      for (const g of scoped) {
        if (!latest || g.date > latest.date || (g.date === latest.date && Number(g.scheduleKey) > Number(latest.scheduleKey))) latest = g;
      }
      const teamId = latest ? playerOwnTeamOf({ scheduleKey: latest.scheduleKey, isHome: latest.isHome }) : undefined;
      const teamName = teamId ? teamNameById.get(teamId) : undefined;
      if (teamId && teamName) map.set(p.playerId, { teamId, teamName });
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtersApply, filterActive, gameLogsByPlayer, teams, playerOwnTeamOf, eligible, filter, gameType, opponentRecords, divisionHistory, season, league, group, classScope.changed, role, roleActive, starterKnown, situationActive, situationScopes]);
  const clubOf = (p: PlayerSummary): { teamId: string; teamName: string } => conditionedClubByPlayer?.get(p.playerId) ?? { teamId: p.teamId, teamName: p.teamName };

  // DD2・TD3 の回数と出場試合数（DESIGN.md 179章）。試合ログを読んでいるとき（シチュエーション別・レギュラー/ポストシーズン等）は
  // 絞り込んだ試合（出場した試合）から数え、読んでいないときは players.json のシーズンの値（レギュラーシーズン）を使う。
  // Q別/前後半を選んでも、達成は試合全体で判定する（DESIGN.md 60-4）
  const doublesByPlayer = useMemo(() => {
    const map = new Map<string, DoubleCounts>();
    for (const p of eligible) {
      if (needsGameLogRecompute && gameLogsByPlayer) {
        const played = roleScope(scopedLogsOf(p), p).kept.filter((g) => g.min > 0);
        const { dd, td, p10 } = countDoubleTripleDoubles(played);
        map.set(p.playerId, { dd, td, p10, games: played.length });
      } else {
        map.set(p.playerId, { dd: p.totals.doubleDoubles, td: p.totals.tripleDoubles, p10: p.totals.points10Games, games: p.gamesPlayed });
      }
    }
    return map;
    // effFilter・effGameType は filter・gameType・filtersApply から決まる
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eligible, needsGameLogRecompute, gameLogsByPlayer, filtersApply, filter, gameType, opponentRecords, divisionHistory, season, league, playerOwnTeamOf, group, classScope.changed, role, roleActive, starterKnown, situationActive, situationScopes]);

  // 平均/合計（DESIGN.md 179章）。割合の項目・Profile・Career では切り替えを無効にし、平均として扱う。
  // ctxByPlayer は1試合平均の値なので、合計のときはシーズン合計の値の ctx を作り直す
  // DD2・TD3 は試合全体の記録でしか判定できないため、Q別/前後半を選んでいるときは対象外にする（DESIGN.md 180章）。
  // TF1・TF2・FLAG・DISR も、選手の区間ごとの区分が無いので同じ扱いにする（604章）
  const ddtdPeriodOff = effPeriodActive && (statKey === "dd2" || statKey === "td3" || statKey === "pts10" || playerPeriodFoulUnavailable(statKey, true));
  const modeApplies = displayModeApplies(category, statKey) && !ddtdPeriodOff;
  const rankMode: PlayerRankMode = modeApplies && displayMode === "total" ? "total" : "perGame";
  const totalCtxByPlayer = useMemo(() => {
    if (!ctxByPlayer) return null;
    const map = new Map<string, SeasonBoxscoreCtx>();
    for (const [id, c] of ctxByPlayer) map.set(id, buildSeasonBoxscoreCtx(c.raw, c.team, "total", c.seasonStartYear));
    return map;
  }, [ctxByPlayer]);
  const ctxFor = (p: PlayerSummary, mode: PlayerRankMode) => (mode === "total" ? totalCtxByPlayer : ctxByPlayer)?.get(p.playerId) ?? null;
  // 「平均」でも「合計」でも、その選手の試合数（平均なら値を割った試合数）をランキングが添える。割合の項目・Profile・Career、
  // DD2・TD3（値に「27/60」と試合数が入っている）は添えない。EFF・シューティングはシーズンの出場試合数
  // 場面を選んでいるときは、割合の項目でもその場面の試合数を添える（PC は今までどおりプレーバイプレーのある試合だけ）
  const gamesDividedBy = (p: PlayerSummary): number | undefined => {
    if (situationActive && !(modeApplies && statKey === "pc")) return ctxByPlayer?.get(p.playerId)?.raw.gamesPlayed;
    if (!modeApplies) return undefined;
    if (statKey === "dd2" || statKey === "td3" || statKey === "pts10") return undefined;
    if (category === "shooting" || (statKey === "eff" && !effFromGames)) return p.gamesPlayed;
    // ポイントクリエイトは、プレーバイプレーのある試合だけで割る（DESIGN.md 333章）
    if (statKey === "pc") return ctxByPlayer?.get(p.playerId)?.raw.pcGames;
    return ctxByPlayer?.get(p.playerId)?.raw.gamesPlayed;
  };

  // シチュエーション別フィルタで対象試合が0件になった選手は、"0"のまま下位に並べず除外する
  // （旧situationalByPlayerが null を返していたときと同じ扱い）。シューティングカテゴリは
  // 常にシーズン集計（掲載基準通過者全員）をそのまま表示する
  // 片方だけ選んだとき、その形で出た試合が出場した試合の何%以上かを満たす選手（設計書433章）
  const roleShareOk = useMemo<ReadonlySet<string> | null>(() => {
    if (!roleActive || !gameLogsByPlayer) return null;
    const ok = new Set<string>();
    for (const p of eligible) {
      if (meetsRoleShare(roleScope(scopedLogsOf(p), p), rolePercent)) ok.add(p.playerId);
    }
    return ok;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roleActive, gameLogsByPlayer, eligible, filter, gameType, opponentRecords, divisionHistory, season, league, playerOwnTeamOf, group, classScope.changed, role, rolePercent, starterKnown, situationActive, situationScopes]);

  // 選んだ試合の中の出場率: 今のチームの、選んだ条件に当てはまる全試合（試合区分も同じ）で数え、掲載基準を満たす選手（全選手スタッツの場面と同じ数え方。設計書522・533章）
  const scopedRatioOk = useMemo<ReadonlySet<string> | null>(() => {
    if (!scopedRatioActive || !gameLogsByPlayer || !gameLogsByTeam) return null;
    const ok = new Set<string>();
    for (const p of eligible) {
      const logs = classLogs(gameLogsByPlayer, p.playerId);
      const tenure = situationActive
        ? situationScopes?.get(p.playerId)
        : playerTenureScope({
            allLogs: logs,
            scopedLogs: scopeLogs(logs, playerOwnTeamOf),
            ownTeamOf: (g) => playerOwnTeamOf?.(g),
            teamLogs: gameLogsByTeam,
            scopeTeam: (list, t) => scopeLogs(list, () => t),
          });
      if (!tenure) continue;
      if (matchesGamesPlayedRatioRange(sumPlayerGameLogs(tenure.logs).gamesPlayed, tenure.teamGames, gamesRatio * 100, (gamesRatioMax ?? 1) * 100)) ok.add(p.playerId);
    }
    return ok;
    // effFilter・effGameType は filter・gameType・filtersApply から決まる
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopedRatioActive, gameLogsByPlayer, gameLogsByTeam, eligible, filter, gameType, filtersApply, opponentRecords, divisionHistory, season, league, playerOwnTeamOf, gamesRatio, gamesRatioMax, group, classScope.changed, situationActive, situationScopes]);

  // 期間・場面を選んだときの追加の基準: 表の値と同じ試合の合計で判定する。Q別・前後半を選んでいても、基準は1試合全体の成功数なので、その試合全体の合計を使う
  const extraOk = useMemo<ReadonlySet<string> | null>(() => {
    if (!extraScoped || !ctxByPlayer) return null;
    const ok = new Set<string>();
    for (const p of eligible) {
      let totals: ExtraRuleBasis["totals"] & { gamesPlayed: number };
      if (effPeriodActive) {
        totals = sumPlayerGameLogs(roleScope(scopedLogsOf(p), p).kept);
      } else {
        const ctx = ctxByPlayer.get(p.playerId);
        if (!ctx) continue;
        totals = ctx.raw;
      }
      if (meetsExtraRule({ gamesPlayed: totals.gamesPlayed, totals }, extraRuleKey(statKey), extraThreshold, params.extraMax)) ok.add(p.playerId);
    }
    return ok;
    // effFilter・effGameType は filter・gameType・filtersApply から決まる
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [extraScoped, ctxByPlayer, gameLogsByPlayer, eligible, effPeriodActive, statKey, extraThreshold, params.extraMax, filtersApply, filter, gameType, opponentRecords, divisionHistory, season, league, playerOwnTeamOf, group, classScope.changed, role, roleActive, starterKnown, situationActive, situationScopes]);

  const rows: PlayerSummary[] = useMemo(() => {
    if (category === "profile") return eligible.filter((p) => profileItemHasValue(p, statKey));
    if (category === "career") return eligible.filter((p) => (careerBySeason?.[p.playerId]?.[statKey as keyof PlayerCareerCounts] ?? 0) > 0);
    if (category === "shooting" || !ctxByPlayer) return eligible;
    // 延長は、条件で絞ったあとの延長に出た試合が基準以上の選手だけ（256章の決定4）
    const minGames = overtimeActive && effPeriodActive ? OVERTIME_MIN_GAMES : 1;
    const played = eligible.filter(
      (p) =>
        (ctxByPlayer.get(p.playerId)?.raw.gamesPlayed ?? 0) >= minGames &&
        (!roleActive || (roleShareOk?.has(p.playerId) ?? false)) &&
        (!scopedRatioActive || (scopedRatioOk?.has(p.playerId) ?? false)) &&
        (!extraScoped || (extraOk?.has(p.playerId) ?? false)),
    );
    // FTR は FGA が 0 の選手（「-」）を並べない
    if (statKey === "ftr") return played.filter((p) => (ctxByPlayer.get(p.playerId)?.raw.fga ?? 0) > 0);
    // 出場中の値で計算する項目は、出場中の記録がそろう試合がある選手だけ（DESIGN.md 304章）
    if (ON_COURT_SHARE_STAT_KEYS.has(statKey)) return played.filter((p) => (ctxByPlayer.get(p.playerId)?.raw.ocGames ?? 0) > 0);
    // DD2・TD3 は0回（0%）の選手を並べない（平均・合計とも。DESIGN.md 179章）
    if (statKey === "dd2" || statKey === "td3" || statKey === "pts10") {
      return played.filter((p) => {
        const c = doublesByPlayer.get(p.playerId);
        return !!c && ((statKey === "dd2" ? c.dd : statKey === "td3" ? c.td : c.p10) ?? 0) > 0;
      });
    }
    return played;
  }, [eligible, ctxByPlayer, category, statKey, careerBySeason, doublesByPlayer, overtimeActive, effPeriodActive, roleActive, roleShareOk, scopedRatioActive, scopedRatioOk, extraScoped, extraOk]);

  const shootingColumns = useMemo(
    () => shotTypeEntityColumns(SHOT_TYPE_DISPLAY_ORDER, (p: PlayerSummary) => p.shotTypes, "perGame", (p) => p.gamesPlayed),
    [],
  );
  const shootingColumnsTotal = useMemo(
    () => shotTypeEntityColumns(SHOT_TYPE_DISPLAY_ORDER, (p: PlayerSummary) => p.shotTypes, "total", (p) => p.gamesPlayed),
    [],
  );
  const currentItems: PlayerRankItem[] = useMemo(() => {
    if (category === "shooting") {
      return (rankMode === "total" ? shootingColumnsTotal : shootingColumns).map((c) => ({
        key: c.key,
        label: c.label,
        ...rankDirectionProps(c.key),
        value: (p: PlayerSummary) => Number(c.sortValue(p)),
        format: (p: PlayerSummary) => (c.format ? c.format(p) : String(c.sortValue(p))),
      }));
    }
    if (category === "profile") return buildProfileItems(season);
    if (category === "career") return buildCareerItems((p) => careerBySeason?.[p.playerId]);
    const boxCols = seasonBoxColumnsByTab(foulColumnsSplit([season]))[category];
    const items = (category === "advanced" ? withPppColumn(boxCols) : boxCols).map((col) => boxColumnItem(col, rankMode, effFromGames));
    if (category === "traditional") return [...items, ...doubleItems((p) => doublesByPlayer.get(p.playerId), rankMode)];
    return category === "advanced" ? [...items, ...EXTRA_ADVANCED_PLAYER_ITEMS] : items;
  }, [category, shootingColumns, shootingColumnsTotal, season, careerBySeason, rankMode, doublesByPlayer, effFromGames]);

  // スタッツの条件（DESIGN.md 162章）。今のタブに限らず全カテゴリの項目で、ランキングに出す行を絞り込む
  const conditionItems = useMemo(
    () =>
      opts.skipConditionItems
        ? []
        : buildStatConditionItems(
            buildPlayerConditionDefs(
              season,
              rankMode,
              (p, mode) => (mode === "total" ? totalCtxByPlayer : ctxByPlayer)?.get(p.playerId) ?? null,
              shootingColumns,
              shootingColumnsTotal,
              (p) => careers?.seasons[season]?.[p.playerId],
              (p) => doublesByPlayer.get(p.playerId),
              effPeriodActive,
              league,
              effFromGames,
              perOff,
            ),
            eligible,
            rankMode,
          ),
    [opts.skipConditionItems, season, league, rankMode, ctxByPlayer, totalCtxByPlayer, shootingColumns, shootingColumnsTotal, careers, eligible, doublesByPlayer, effPeriodActive, effFromGames, perOff],
  );
  const conditionActive = hasActiveStatConditions(statConditions, conditionItems);
  const shownRows = useMemo(
    () => (conditionActive ? filterByStatConditions(rows, statConditions, conditionItems) : rows),
    [conditionActive, rows, statConditions, conditionItems],
  );

  const selectedItem = currentItems.find((i) => i.key === statKey) ?? currentItems[0]!;
  const rankDef: RankableStat<PlayerSummary> = {
    key: selectedItem.key,
    label: selectedItem.label,
    higherIsBetter: selectedItem.higherIsBetter,
    neutral: selectedItem.neutral,
    value: (p) => selectedItem.value(p, ctxFor(p, rankMode)),
    format: (p) => selectedItem.format(p, ctxFor(p, rankMode)),
  };

  // 割合の項目の右隣に並べる関連スタッツ（3P% なら 3PM・3PA。平均／合計に従う。設計書264章）
  const related = relatedStatsFor({
    category,
    statKey: selectedItem.key,
    mode: rankMode,
    ctxOf: (p) => ctxFor(p, rankMode),
    shooting: rankMode === "total" ? shootingColumnsTotal : shootingColumns,
  });

  const waiting =
    !enabled ||
    // 前半戦・後半戦は、何試合目かの一覧が届くまで待つ
    (filter.range.kind === "half" && !opponentRecords?.halves) ||
    !raceReady ||
    (situationActive && !situationReady) ||
    (needsGameLogRecompute && (gameLogsLoading || !gameLogsByPlayer)) ||
    (teamLogsNeeded && !teamTotalsByTeamId) ||
    !ctxByPlayer ||
    (roleActive && !roleShareOk) ||
    (effPeriodActive && periodSourceLoading) ||
    (careersNeeded && (careersLoading || !careers)) ||
    (registeredTarget && (registeredLoading || !registeredPlayers)) ||
    classScope.loading;

  return {
    players,
    playersLoading,
    playersError,
    teams,
    eligible,
    rows,
    shownRows,
    /** 表示中の条件で数えた選手ごとの値（平均）。比較の区間の順位が、基準に届かない選手の値を出すのに使う */
    ctxByPlayer,
    selectedItem,
    currentItems,
    rankDef,
    related,
    rankMode,
    modeApplies,
    gamesDividedBy,
    ddtdPeriodOff,
    perOff,
    // 区分が途中で変わった選手の足し直しで、EFF はその区分の試合だけ・PER はシーズン全体の値になる状態（PER の表の下に注記を出す）
    perSeasonOnly: effFromGames && !perOff,
    effPeriodActive,
    periodActive,
    filterActive,
    roleActive,
    gameTypeActive,
    periodOption,
    /** シチュエーションの選択欄の一覧と、選んでいる場面 */
    situation,
    needsGameLogRecompute,
    conditionItems,
    conditionActive,
    conditionKeys,
    clubOf,
    registeredTarget,
    registeredPlayers,
    divisionHistory,
    opponentRecords,
    waiting,
    /** 読み終えて、集計する選手が1人もいないと分かった（試合ログを読む相手がいないので waiting は終わらない） */
    nobody: !!scopedPlayers && !!teams && !classScope.loading && (!effPeriodActive || !!periodSource) && eligible.length === 0,
    overtimeActive: overtimeActive && effPeriodActive,
    periodFailed: effPeriodActive && periodFailedSeasons.length > 0,
    retryPeriodSource,
  };
}
