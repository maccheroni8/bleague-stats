// トップレベル比較ページ（#/compare）のスロット1つ分のデータ取得・集計フック。
// 詳細ページの「比較」タブ（個人: PlayerDetailPage、チーム: TeamDetailPage）と同じ集計ロジック
// （filterGameLogs → buildTeamMultiGameBoxTotals / buildTeamSplitRows）を、スロット単位に
// 切り出したもの（DESIGN.md 100章）。
//
// 通信量対策（依頼4）: スロットが実際に選択された（チーム/選手が決まった）時点で初めて、その
// スロット自身の分だけを取得する。3スロットを同時に取得することはなく、スロットが空のあいだ・
// モードが違うあいだは何も取得しない。チーム版のみ、Misc/スコアリングタブの全項目に生データ
// （試合単位のボックススコア・Yahoo PBP）が要るが（DESIGN.md 64章）、シチュエーション別フィルタで
// 絞り込んだ後の試合だけを取得する（詳細ページが「そのシーズンの全試合」を取るのと違い、
// 「ホーム」「プレーオフ」等で絞れば取得量も減る）。試合単位の取得はモジュールスコープの
// Promiseキャッシュで重複排除するため、同じ試合を別スロットが必要としても二重取得にならない。

import { useOpponentRecords } from "./useOpponentRecords";
import { splitClassificationSeason } from "./classificationFilter";
import { sumSplitClassPoints, type SplitClassPoints } from "./compareShared";
import { leagueCacheKey, type League } from "./league";
import { loadLeaguePaintComplete } from "./teamPaint2Load";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  DivisionHistoryFile,
  GameSummary,
  PlayerGameLog,
  SeasonEntry,
  StoredGame,
  TeamGameLog,
  YahooGamePbp,
} from "../../shared/types";
import { fetchGame, fetchGameSummaries, fetchLeagueCompare, fetchPlayerGameLogs, fetchTeamGameLogs, fetchYahooGamePbp } from "./data";
import { LEAGUE_TEAM_ID } from "./leagueAverage";
import {
  buildTeamMultiGameBoxTotals,
  buildTeamSplitRows,
  countDoubleTripleDoubles,
  filterByGameType,
  sumTeamTotalsForLogs,
  type SeasonGameTypeFilter,
  type TeamGameBoxTotals,
} from "./playerSeasonBoxscore";
import {
  buildGameTeamsByScheduleKey,
  computeSeasonHalfBoundary,
  filterGameLogs,
  resolveOwnTeam,
  type GameTeamInfo,
  type SeasonHalfBoundary,
  type SituationalFilter,
} from "./situational";
import { useJsonData } from "./useJsonData";
import type { PeriodRangeValue } from "./periodRange";
import { buildTeamSplitRowsFromPeriodSource, loadSeasonPeriodSource } from "./seasonPeriod";
import { playerRecordOfLogs } from "./playerQuarterSplit";
import type { SeasonBoxscoreCtx } from "./playerSeasonBoxscore";
import { recordOfLogs, teamTotalsFromBoxTotals, type CompareRecord } from "./compareShared";
import { sumTeamGameLogs, type TeamTotals } from "./teamStatsColumns";

export type SlotStatus =
  /** スロットが未選択（何も取得していない） */
  | "idle"
  /** スロット自身の基本データ（試合ログ・日程）を取得中 */
  | "loading"
  | "error"
  /** 絞り込み条件に合う試合が0件 */
  | "empty"
  /** 絞り込み後の試合の生データを取得中（チーム版のみ） */
  | "fetching"
  | "ready";

interface SlotDataCommon {
  status: SlotStatus;
  error: string | null;
  /** 前半戦/後半戦ボタン用（そのスロットのシーズンの日程から算出） */
  boundary: SeasonHalfBoundary | null;
  /** 「対勝率別」ボタンの表示可否 */
  opponentWinRateSupported: boolean;
  /** 「対戦相手の勝率」の最新勝率の選択肢の表示可否（設計書450章） */
  opponentLatestWinRateSupported: boolean;
  /** 「対戦地区」の同地区・他地区の表示可否（自チームの地区を試合ごとに引けるか） */
  ownTeamDivisionSupported: boolean;
  /** 絞り込み後の試合数 */
  gamesCount: number;
  /** 取得待ちの試合数（チーム版のfetching中のみ0より大きい） */
  pendingGames: number;
}

export interface TeamSlotData extends SlotDataCommon {
  paintLeagueComplete?: boolean;
  boxTotals: TeamGameBoxTotals | null;
  /** 絞り込み後の試合（gamesCount の試合）でのチームの勝敗。リーグ平均は無し */
  record: CompareRecord | null;
  /** 試合ログの合計（全チームスタッツと同じ列の式で出す項目の元。リーグ平均は平均の値から作る）。games は1試合平均なら1 */
  logTotals: { totals: TeamTotals; games: number; classPoints?: SplitClassPoints | null } | null;
}

export interface PlayerSlotData extends SlotDataCommon {
  ctx: SeasonBoxscoreCtx | null;
  /** 出場した試合（gamesCount の試合）での所属チームの勝敗 */
  record: CompareRecord | null;
  /** 出場した試合でのダブルダブル・トリプルダブルの回数 */
  ddtd: { dd: number; td: number; p10: number } | null;
  /** 集計対象の試合で最後に所属していたチーム（ヘッダーのチームカラー用） */
  latestTeamId: string | null;
  /** 集計対象の試合で所属した全チーム（1チームなら1件。移籍で複数のとき「複数チーム」の合算） */
  teamIds: string[];
}

// --- 試合単位の生データ取得（モジュールスコープのキャッシュでスロット間の重複を排除） ---

const gameCache = new Map<string, Promise<StoredGame | null>>();
function loadGame(season: string, scheduleKey: string, league: League = "premier"): Promise<StoredGame | null> {
  const key = `${leagueCacheKey(season, league)}/${scheduleKey}`;
  let p = gameCache.get(key);
  if (!p) {
    p = fetchGame(season, scheduleKey, league).catch(() => null);
    gameCache.set(key, p);
    // 一時的な失敗は次回の再取得を妨げないようキャッシュから外す（成功・恒久的な欠落は保持）
    void p.then((r) => {
      if (!r) gameCache.delete(key);
    });
  }
  return p;
}

const yahooCache = new Map<string, Promise<YahooGamePbp | null>>();
function loadYahoo(season: string, scheduleKey: string, league: League = "premier"): Promise<YahooGamePbp | null> {
  const key = `${leagueCacheKey(season, league)}/${scheduleKey}`;
  let p = yahooCache.get(key);
  if (!p) {
    p = fetchYahooGamePbp(season, scheduleKey, league);
    yahooCache.set(key, p);
  }
  return p;
}

/** 指定した試合の生データ・Yahoo PBPを取得する。nullは「取得失敗/データ無し」として確定済みの意味 */
function useRawGames(season: string, scheduleKeys: string[], needYahoo: boolean, league: League) {
  const [games, setGames] = useState<Map<string, StoredGame | null>>(() => new Map());
  const [yahoo, setYahoo] = useState<Map<string, YahooGamePbp | null>>(() => new Map());
  const signature = scheduleKeys.join(",");
  // 取得済みの試合は、リーグ・シーズンごとに持つ（同じシーズンで B.PREMIER と B.ONE を切り替えても、別のリーグの試合を使わない）
  const scopeKey = leagueCacheKey(season, league);
  const scopeRef = useRef(scopeKey);
  if (scopeRef.current !== scopeKey) {
    scopeRef.current = scopeKey;
    if (games.size > 0) setGames(new Map());
    if (yahoo.size > 0) setYahoo(new Map());
  }

  useEffect(() => {
    const missingGames = scheduleKeys.filter((k) => !games.has(k));
    if (missingGames.length > 0) {
      void Promise.all(missingGames.map(async (k) => [k, await loadGame(season, k, league)] as const)).then((results) => {
        if (scopeRef.current !== scopeKey) return;
        setGames((prev) => {
          const next = new Map(prev);
          for (const [k, g] of results) next.set(k, g);
          return next;
        });
      });
    }
    const missingYahoo = needYahoo ? scheduleKeys.filter((k) => !yahoo.has(k)) : [];
    if (missingYahoo.length > 0) {
      void Promise.all(missingYahoo.map(async (k) => [k, await loadYahoo(season, k, league)] as const)).then((results) => {
        if (scopeRef.current !== scopeKey) return;
        setYahoo((prev) => {
          const next = new Map(prev);
          for (const [k, y] of results) next.set(k, y);
          return next;
        });
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [season, signature, needYahoo, league]);

  const pending = scheduleKeys.filter((k) => !games.has(k) || (needYahoo && !yahoo.has(k))).length;
  return { games, yahoo, pending };
}

interface CommonArgs {
  season: string;
  filter: SituationalFilter;
  gameType: SeasonGameTypeFilter;
  /** スロットが選択済み（かつそのシーズンに存在する）かどうか。falseの間は何も取得しない */
  active: boolean;
  divisionHistory: DivisionHistoryFile | null;
  /** 見ているリーグ（B.PREMIER／B.ONE）。読み込み・条件・キャッシュの鍵に使う */
  league: League;
  /** Q別・前後半・延長・クラッチタイム（"all"＝試合全体）。選手はピリオド別の索引から出す。チームの値はランキングと同じ集計（ComparePage）で出すので、ここでは使わない */
  period?: PeriodRangeValue;
}

// --- チーム版 ---

export function useTeamCompareSlot({
  teamId,
  season,
  filter,
  gameType,
  active,
  divisionHistory,
  seasons,
  league,
  skipBox = false,
}: CommonArgs & { teamId: string; seasons: SeasonEntry[] | null; /** 値をランキングと同じ集計で出すスロット: 試合の生データは読まない */ skipBox?: boolean }): TeamSlotData {
  // 「リーグ平均」（teamId が LEAGUE_TEAM_ID）: そのシーズン全体の値（data/{season}/league-compare.json）。シチュエーションの絞り込みは使わない
  const isLeague = teamId === LEAGUE_TEAM_ID;
  const leagueFile = useJsonData(
    () => (active && isLeague ? fetchLeagueCompare(season, league).then((file) => ({ key: leagueCacheKey(season, league), file })) : Promise.resolve(null)),
    [active, isLeague, season, league],
  );
  const leaguePaint = useJsonData(
    async () => {
      const file = leagueFile.data?.key === leagueCacheKey(season, league) ? leagueFile.data.file : null;
      const totals = file?.totals[gameType];
      if (!active || !isLeague || !totals) return null;
      const complete = await loadLeaguePaintComplete(season, gameType, teamTotalsFromBoxTotals(totals), league);
      return { key: `${leagueCacheKey(season, league)}|${gameType}`, complete };
    },
    [active, isLeague, season, gameType, leagueFile.data, league],
  );
  const { data, loading, error } = useJsonData(
    () =>
      active && !isLeague
        ? Promise.all([fetchTeamGameLogs(season, teamId, league), fetchGameSummaries(season, league)]).then(([logs, summaries]) => ({
            key: `${leagueCacheKey(season, league)}|${teamId}`,
            logs,
            summaries,
          }))
        : Promise.resolve(null),
    [active, season, teamId, league],
  );
  const base = data && data.key === `${leagueCacheKey(season, league)}|${teamId}` && !loading ? data : null;

  const boundary = useMemo(() => (base ? computeSeasonHalfBoundary(base.summaries) : null), [base]);
  const opponentRecords = useOpponentRecords(base?.summaries, season, league);

  const filtered = useMemo<TeamGameLog[]>(() => {
    if (!base) return [];
    return filterGameLogs(
      filterByGameType(base.logs, gameType),
      { ...filter, includePlayoffs: true },
      opponentRecords,
      divisionHistory,
      season,
      () => teamId,
      league,
    );
  }, [base, gameType, filter, opponentRecords, divisionHistory, season, teamId, league]);

  const seasonEntry = seasons?.find((s) => s.season === season);
  // B.ONE にはスポーツナビの記録（シュートの種類・強制ターンオーバーの分類）が無い。seasons.json は B.PREMIER の一覧なので使わない
  const shotChartSupported = league === "premier" && seasonEntry?.coverage === "full";
  const yahooPbpSupported = league === "premier" && (seasonEntry?.yahooPbp ?? false);
  const scheduleKeys = useMemo(() => filtered.map((g) => g.scheduleKey), [filtered]);
  const { games, yahoo, pending } = useRawGames(season, skipBox ? [] : scheduleKeys, yahooPbpSupported, league);

  const boxTotals = useMemo(() => {
    if (skipBox || !base || filtered.length === 0 || pending > 0) return null;
    const entries = filtered
      .map((g) => {
        const game = games.get(g.scheduleKey);
        return game ? { game, isHome: g.isHome } : null;
      })
      .filter((e): e is { game: StoredGame; isHome: boolean } => e !== null);
    const yahooTurnovers = new Map(entries.map(({ game }) => [game.scheduleKey, yahoo.get(game.scheduleKey)?.turnovers ?? []]));
    return buildTeamMultiGameBoxTotals(entries, yahooTurnovers, shotChartSupported, yahooPbpSupported);
  }, [skipBox, base, filtered, pending, games, yahoo, shotChartSupported, yahooPbpSupported]);

  // 外国籍・帰化・アジア特別枠の得点は、区分を分けて記録しているシーズン（388章から全シーズン）だけ（DESIGN.md 298章）
  const logTotals = useMemo(
    () =>
      base && filtered.length > 0
        ? { totals: sumTeamGameLogs(filtered), games: filtered.length, classPoints: splitClassificationSeason(season) ? sumSplitClassPoints(filtered) : null }
        : null,
    [base, filtered, season],
  );

  if (isLeague) {
    const file = leagueFile.data && leagueFile.data.key === season && !leagueFile.loading ? leagueFile.data.file : null;
    const totals = file ? file.totals[gameType] : null;
    return {
      status: !active ? "idle" : leagueFile.error ? "error" : !file ? "loading" : totals ? "ready" : "empty",
      error: active ? leagueFile.error : null,
      boundary: null,
      opponentWinRateSupported: false,
      opponentLatestWinRateSupported: false,
      ownTeamDivisionSupported: false,
      gamesCount: file ? file.games[gameType] : 0,
      pendingGames: 0,
      boxTotals: totals,
      paintLeagueComplete: leaguePaint.data?.key === `${season}|${gameType}` ? leaguePaint.data.complete : undefined,
      record: null,
      logTotals: totals ? { totals: teamTotalsFromBoxTotals(totals), games: 1 } : null,
    };
  }

  let status: SlotStatus;
  if (!active) status = "idle";
  else if (error) status = "error";
  else if (!base) status = "loading";
  else if (filtered.length === 0) status = "empty";
  else if (pending > 0) status = "fetching";
  else status = boxTotals || skipBox ? "ready" : "empty";

  return {
    status,
    error: active ? error : null,
    boundary,
    opponentWinRateSupported: !!opponentRecords,
    opponentLatestWinRateSupported: !!opponentRecords?.latestWinRates,
    ownTeamDivisionSupported: !!divisionHistory,
    gamesCount: filtered.length,
    pendingGames: pending,
    boxTotals,
    // gamesCount と同じ試合（filtered）の勝敗。結果だけの試合は試合ログに無いので入らず、勝＋敗＝試合数になる
    record: base && filtered.length > 0 ? recordOfLogs(filtered) : null,
    logTotals,
  };
}

// --- 個人版 ---

interface PlayerBase {
  key: string;
  logs: PlayerGameLog[];
  summaries: GameSummary[];
  ownTeamByScheduleKey: Map<string, GameTeamInfo>;
  teamLogsByTeamId: Map<string, TeamGameLog[]>;
}

/**
 * 選手のシーズン試合ログ・日程・所属チームの試合ログを取得する。所属チームはシーズン内移籍で
 * 複数に分かれうるため、players.jsonの単一teamIdではなく試合ログから動的に導出する
 * （resolveOwnTeam。個人詳細ページの「比較」タブと同じ）
 */
async function loadPlayerBase(season: string, playerId: string, league: League): Promise<PlayerBase> {
  const [logs, summaries] = await Promise.all([fetchPlayerGameLogs(season, playerId, league), fetchGameSummaries(season, league)]);
  const gameTeams = buildGameTeamsByScheduleKey(summaries);
  const ownTeamByScheduleKey = new Map<string, GameTeamInfo>();
  for (const log of logs) {
    if (log.min <= 0) continue;
    const own = resolveOwnTeam(log, gameTeams);
    if (own) ownTeamByScheduleKey.set(log.scheduleKey, own);
  }
  const teamIds = [...new Set([...ownTeamByScheduleKey.values()].map((t) => t.teamId))];
  const teamLogsByTeamId = new Map<string, TeamGameLog[]>();
  await Promise.all(
    teamIds.map(async (id) => {
      try {
        teamLogsByTeamId.set(id, await fetchTeamGameLogs(season, id, league));
      } catch {
        // 取得失敗時はこのチームの分だけ空（USG%・%-shareの分母がEMPTY_TEAM_TOTALSにフォールバックする）
      }
    }),
  );
  return { key: `${leagueCacheKey(season, league)}|${playerId}`, logs, summaries, ownTeamByScheduleKey, teamLogsByTeamId };
}

export function usePlayerCompareSlot({
  playerId,
  season,
  filter,
  gameType,
  active,
  divisionHistory,
  league,
  period = "all",
}: CommonArgs & { playerId: string }): PlayerSlotData {
  const { data, loading, error } = useJsonData(
    () => (active ? loadPlayerBase(season, playerId, league) : Promise.resolve(null)),
    [active, season, playerId, league],
  );
  // Q別・前後半・延長・クラッチタイムを選んだときは、ピリオド別の索引（個人詳細のQ別タブ・シーズン別成績と同じ集計）から出す
  const periodOn = period !== "all";
  const periodSrc = useJsonData(
    () => (active && periodOn ? loadSeasonPeriodSource(season, league).then((source) => ({ key: leagueCacheKey(season, league), source })) : Promise.resolve(null)),
    [active, periodOn, season, league],
  );
  const periodSource = periodOn && periodSrc.data?.key === leagueCacheKey(season, league) && !periodSrc.loading ? periodSrc.data.source : null;
  const periodPending = periodOn && active && !periodSrc.error && (periodSrc.loading || !periodSrc.data);
  const base = data && data.key === `${leagueCacheKey(season, league)}|${playerId}` && !loading ? data : null;

  const boundary = useMemo(() => (base ? computeSeasonHalfBoundary(base.summaries) : null), [base]);
  const opponentRecords = useOpponentRecords(base?.summaries, season, league);

  const filtered = useMemo<PlayerGameLog[]>(() => {
    if (!base) return [];
    return filterGameLogs(
      filterByGameType(base.logs, gameType),
      { ...filter, includePlayoffs: true },
      opponentRecords,
      divisionHistory,
      season,
      (g) => base.ownTeamByScheduleKey.get(g.scheduleKey)?.teamId,
      league,
    );
  }, [base, gameType, filter, opponentRecords, divisionHistory, season, league]);

  const result = useMemo(() => {
    if (!base || filtered.length === 0) return null;
    // USG%・%-shareの分母となるチーム総計は、絞り込み後の試合（かつそのチームの試合）だけに限定する。
    // 詳細ページの「比較」タブはシーズン全体のチーム総計をそのまま使うため、シチュエーション別フィルタで
    // 絞ったときに分子（絞り込み後の個人値）と分母（シーズン全体のチーム値）が食い違う（DESIGN.md 100章）
    const played = filtered.filter((g) => g.min > 0);
    const teamTotals = sumTeamTotalsForLogs(filtered, base.ownTeamByScheduleKey, base.teamLogsByTeamId);
    const seasonStartYear = Number(season.split("-")[0]);
    // 移籍した選手の合計の行の USG%・PPP・DRtg の分母も、本人が出場した試合の所属チームの合計（チーム別の行の合計。DESIGN.md 333章）
    if (periodOn && !periodSource) return null;
    const rows = periodOn
      ? buildTeamSplitRowsFromPeriodSource("slot", filtered, base.ownTeamByScheduleKey, teamTotals, "perGame", seasonStartYear, playerId, period, periodSource)
      : buildTeamSplitRows("slot", filtered, base.ownTeamByScheduleKey, teamTotals, "perGame", seasonStartYear);
    const combined = rows[rows.length - 1];
    if (!combined) return null;
    const latest = [...played].sort((a, b) => b.date.localeCompare(a.date))[0];
    const latestTeamId = latest ? (base.ownTeamByScheduleKey.get(latest.scheduleKey)?.teamId ?? null) : null;
    const teamIds = rows.filter((r) => !r.isCombined && r.teamId).map((r) => r.teamId!);
    // G（combined.ctx の試合数）と同じ試合＝出場した試合（combined.logs）での所属チームの勝敗
    // 区間を選んだときの勝敗は G（その区間の値がある試合）と同じ試合。DD2・TD3・PTS10 は区間では出さない
    return {
      ctx: combined.ctx,
      latestTeamId,
      teamIds,
      record: periodOn ? playerRecordOfLogs(combined.logs, playerId, period, periodSource) : recordOfLogs(combined.logs),
      ddtd: periodOn ? null : countDoubleTripleDoubles(combined.logs),
      games: periodOn ? combined.ctx.raw.gamesPlayed : played.length,
    };
  }, [base, filtered, season, filter, gameType, opponentRecords, divisionHistory, periodOn, period, periodSource, playerId]);

  let status: SlotStatus;
  if (!active) status = "idle";
  else if (error) status = "error";
  else if (!base || periodPending) status = "loading";
  else if (periodOn && !periodSource) status = "error";
  else if (!result) status = "empty";
  else status = "ready";

  return {
    status,
    error: active ? (error ?? (periodOn && !periodPending && !periodSource ? "この区間の記録を読み込めませんでした" : null)) : null,
    boundary,
    opponentWinRateSupported: !!opponentRecords,
    opponentLatestWinRateSupported: !!opponentRecords?.latestWinRates,
    ownTeamDivisionSupported: !!divisionHistory && !!base,
    gamesCount: result?.games ?? filtered.filter((g) => g.min > 0).length,
    pendingGames: 0,
    ctx: result?.ctx ?? null,
    record: result?.record ?? null,
    ddtd: result?.ddtd ?? null,
    latestTeamId: result?.latestTeamId ?? null,
    teamIds: result?.teamIds ?? [],
  };
}
