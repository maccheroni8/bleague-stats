// ランキングの1試合記録（条件付き）が読むデータ（DESIGN.md 220章）。索引は条件を付けたときだけ読む（enabled）。
// 同じシーズンの索引はページを開いている間メモリに持つ（gameIndexLoad.ts）ので、条件を外して付け直しても読み直さない。
import { sortByTeamOrder } from "./teamOrder";
import { useCallback, useEffect, useMemo, useState } from "react";
import { teamShortName } from "../../shared/teamNames";
import type { Division, DivisionHistoryFile, RookieEligibilityFile } from "../../shared/types";
import { fetchDivisionHistory, fetchLeagueSeasons, fetchPlayerCareers, fetchRookieEligibility, fetchTeams } from "./data";
import { DIVISION_ORDER, divisionOrder, seasonDivisions } from "./divisionGroups";
import type { PlayerGameIndexView, TeamGameIndexView } from "./gameIndex";
import { loadAssistPairs, loadPlayerGameIndex, loadTeamGameIndex } from "./gameIndexLoad";
import { leagueCacheKey, type League } from "./league";
import type { PlayerPeriodView } from "./periodIndex";
import { loadPlayerPeriodIndex } from "./periodIndexLoad";
import type { PairSeasonData } from "./clutchQuery";
import { leagueTeamDisplayName } from "./leagueTeamNames";
import type { RecordsScope } from "./urlFilterParams";
import { useJsonData } from "./useJsonData";

type IndexSubject = "player" | "team";
type ViewOf<S extends IndexSubject> = S extends "player" ? PlayerGameIndexView : TeamGameIndexView;

interface IndexState<V> {
  key: string;
  views: V[] | null;
  error: string | null;
}

export interface GameIndexViews<V> {
  /** 読み込み済みの索引（範囲「シーズン」はそのシーズン1つ、「歴代」は試合のあるシーズンすべて） */
  views: V[] | null;
  loading: boolean;
  error: string | null;
  retry: () => void;
}

/**
 * 1試合行の索引を読む。enabled が false の間は読まない（条件なしの初期表示は上位20位のファイルを使う）。
 * 歴代は全シーズンを並列で読む。1つでも読めないシーズンがあるときは、読めた分だけの記録を出さずにエラーにする（値が欠けるため）
 */
export function useGameIndexViews<S extends IndexSubject>(
  subject: S,
  scope: RecordsScope,
  season: string,
  enabled: boolean,
  opts: { fromSeason?: string | null; league?: League } = {},
): GameIndexViews<ViewOf<S>> {
  const league: League = opts.league ?? "premier";
  // fromSeason: 歴代で、このシーズン以降だけを読む（分けた登録区分は 2026-27 以降の試合だけを数える。DESIGN.md 298章）
  const fromSeason = scope === "season" ? null : (opts.fromSeason ?? null);
  // 鍵にリーグを入れる（同じシーズンで B.PREMIER と B.ONE を切り替えたとき、別のリーグの索引を使わない）
  const key = `${league}:${subject}:${scope === "season" ? season : "all"}:${fromSeason ?? ""}`;
  const [state, setState] = useState<IndexState<ViewOf<S>>>({ key: "", views: null, error: null });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (async () => {
      const seasons =
        scope === "season"
          ? [season]
          : (await fetchLeagueSeasons(league)).filter((s) => s.hasCompletedGames && (!fromSeason || s.season >= fromSeason)).map((s) => s.season).sort();
      const loaded = await Promise.all(seasons.map((s) => (subject === "player" ? loadPlayerGameIndex(s, league) : loadTeamGameIndex(s, league))));
      const missing = seasons.filter((_, i) => loaded[i] === null);
      if (missing.length > 0) throw new Error(`${missing.join("・")}の試合のデータを読み込めませんでした`);
      if (!cancelled) setState({ key, views: loaded as ViewOf<S>[], error: null });
    })().catch((err: unknown) => {
      if (!cancelled) setState({ key, views: null, error: err instanceof Error ? err.message : String(err) });
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, subject, scope, season, key, attempt, fromSeason, league]);

  const current = state.key === key;
  return {
    views: enabled && current ? state.views : null,
    loading: enabled && (!current || (!state.views && !state.error)),
    error: enabled && current ? state.error : null,
    retry,
  };
}

export interface PlayerPeriodViews {
  /** 読み込み済みのピリオド別の索引（シーズンをキーに。主索引と同じシーズンすべて） */
  views: Map<string, PlayerPeriodView> | null;
  loading: boolean;
  error: string | null;
  retry: () => void;
}

/**
 * 選手のピリオド別の索引（DESIGN.md 225章）を、読み込み済みの1試合行の索引に結び付けて読む。enabled が false の間は読まない（期間が「試合」のときは読まない）。
 * 1つでも読めない（または1試合行の索引と行数が合わない）シーズンがあるときは、読めた分だけの記録を出さずにエラーにする（値が欠けるため）
 */
export function usePlayerPeriodViews(main: PlayerGameIndexView[] | null, enabled: boolean, league: League = "premier"): PlayerPeriodViews {
  const [state, setState] = useState<{ main: PlayerGameIndexView[] | null; views: Map<string, PlayerPeriodView> | null; error: string | null }>({ main: null, views: null, error: null });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (!enabled || !main) return;
    let cancelled = false;
    (async () => {
      const loaded = await Promise.all(main.map((v) => loadPlayerPeriodIndex(v, league)));
      const missing = main.filter((_, i) => loaded[i] === null).map((v) => v.season);
      if (missing.length > 0) throw new Error(`${missing.join("・")}のQ別・前後半のデータを読み込めませんでした`);
      if (!cancelled) setState({ main, views: new Map(loaded.map((v) => [v!.season, v!])), error: null });
    })().catch((err: unknown) => {
      if (!cancelled) setState({ main, views: null, error: err instanceof Error ? err.message : String(err) });
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, main, attempt, league]);

  const current = state.main === main && main !== null;
  return {
    views: enabled && current ? state.views : null,
    loading: enabled && !!main && (!current || (!state.views && !state.error)),
    error: enabled && current ? state.error : null,
    retry,
  };
}

export interface AssistPairData {
  /** 読み込み済みのアシストペア（シーズン単位は選んだシーズン1つ、それ以外は試合のあるシーズンすべて） */
  data: PairSeasonData[] | null;
  loading: boolean;
  error: string | null;
  retry: () => void;
}

/** アシストペアの試合ごとの行と、同じシーズンの選手の索引を読む。1つでも読めないシーズンがあるときはエラーにする（値が欠けるため） */
export function useAssistPairData(singleSeason: boolean, season: string, league: League = "premier"): AssistPairData {
  const key = `${leagueCacheKey(season, league)}:${singleSeason ? season : "all"}`;
  const [state, setState] = useState<{ key: string; data: PairSeasonData[] | null; error: string | null }>({ key: "", data: null, error: null });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const seasons = singleSeason ? [season] : (await fetchLeagueSeasons(league)).filter((s) => s.hasCompletedGames).map((s) => s.season).sort();
      const loaded = await Promise.all(seasons.map(async (s) => ({ pairs: await loadAssistPairs(s, league), index: await loadPlayerGameIndex(s, league) })));
      const missing = seasons.filter((_, i) => !loaded[i]!.pairs || !loaded[i]!.index);
      if (missing.length > 0) throw new Error(`${missing.join("・")}の試合のデータを読み込めませんでした`);
      if (!cancelled) setState({ key, data: loaded.map((l) => ({ pairs: l.pairs!, index: l.index! })), error: null });
    })().catch((err: unknown) => {
      if (!cancelled) setState({ key, data: null, error: err instanceof Error ? err.message : String(err) });
    });
    return () => {
      cancelled = true;
    };
  }, [singleSeason, season, key, attempt, league]);
  const current = state.key === key;
  return { data: current ? state.data : null, loading: !current || (!state.data && !state.error), error: current ? state.error : null, retry };
}

export interface GameRecordOptions {
  /** 対戦相手の選択肢（シーズン: そのシーズンのクラブ。歴代: B.PREMIERに在籍したことのあるクラブ） */
  teams: { value: string; label: string; name: string }[];
  /** 地区の選択肢（シーズン: そのシーズンの地区。歴代: どこかのシーズンにある地区） */
  divisions: Division[];
  /** クラブごとの地区（対戦相手の「◯地区を選択」ボタン用。シーズン: そのシーズンの地区、歴代: 最後にいたシーズンの地区） */
  teamDivisions: Record<string, Division>;
  /** 選択肢が読み込めたか（読み込み前に、選択中の値を外さないために使う） */
  ready: boolean;
}

/** 勝敗以外の条件の選択肢。軽いファイル（チーム一覧・地区の履歴）だけを読む */
export function useGameRecordOptions(scope: RecordsScope, season: string, league: League = "premier"): GameRecordOptions {
  const { data: history } = useJsonData<DivisionHistoryFile | null>(() => fetchDivisionHistory().catch(() => null), []);
  const { data: teams } = useJsonData(() => (scope === "season" ? fetchTeams(season, league).catch(() => null) : Promise.resolve(null)), [scope, season, league]);
  return useMemo<GameRecordOptions>(() => {
    if (scope === "season") {
      const options = (teams ?? []).map((t) => ({ value: t.teamId, label: teamShortName(t.teamId, t.teamName), name: t.teamName }));
      return {
        teams: sortByTeamOrder(options, (o) => o.value, season),
        divisions: seasonDivisions(history, season, league),
        teamDivisions: { ...(history?.[league]?.[season] ?? {}) },
        ready: !!teams && history !== null,
      };
    }
    const ids = new Set<string>();
    const divisions = new Set<Division>();
    const latest: Record<string, Division> = {};
    // シーズンの古い順に並べて、後のシーズンの地区で上書きする（歴代は最後にいたシーズンの地区）
    for (const season of Object.keys(history?.[league] ?? {}).sort()) {
      for (const [teamId, division] of Object.entries(history![league]![season]!)) {
        ids.add(teamId);
        divisions.add(division);
        latest[teamId] = division;
      }
    }
    const options = [...ids].map((id) => ({ value: id, label: teamShortName(id, leagueTeamDisplayName(id)), name: leagueTeamDisplayName(id) }));
    return {
      teams: sortByTeamOrder(options, (o) => o.value, null),
      divisions: DIVISION_ORDER.filter((d) => divisions.has(d)),
      teamDivisions: latest,
      ready: history !== null,
    };
  }, [scope, season, history, teams, league]);
}

/** ルーキーの導出データ（ルーキーで絞り込むときだけ読む） */
export function useRookieFile(enabled: boolean, league: League = "premier", kind: "rookie" | "youth" = "rookie"): { file: RookieEligibilityFile | null; loading: boolean; error: string | null } {
  const { data, loading, error } = useJsonData(() => (enabled ? fetchRookieEligibility(league, kind) : Promise.resolve(null)), [enabled, league, kind]);
  return { file: enabled ? data : null, loading: enabled && loading, error: enabled ? error : null };
}

/**
 * シーズンごとの、B.PREMIERの名簿にいた選手（出場0試合の登録選手を含む）。達成記録の連続記録が、名簿外のシーズンをはさむ連続を途切れさせるのに使う
 * （player-careers.json の seasons。約38KB。DESIGN.md 223章）。enabled のときだけ読む
 */
export function useSeasonRosters(enabled: boolean, league: League = "premier"): {
  rosters: Readonly<Record<string, Readonly<Record<string, unknown>>>> | null;
  loading: boolean;
  error: string | null;
  retry: () => void;
} {
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const { data, loading, error } = useJsonData(async () => (enabled ? (await fetchPlayerCareers(league)).seasons : null), [enabled, attempt, league]);
  return { rosters: enabled ? data : null, loading: enabled && loading, error: enabled && error ? `シーズンごとの名簿を読み込めませんでした（${error}）` : null, retry };
}
