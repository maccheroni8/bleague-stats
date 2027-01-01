import { useEffect, useMemo, useRef, type Dispatch, type SetStateAction } from "react";
import type { SeasonGameTypeFilter } from "../../shared/gameType";
import { fetchDivisionHistory, fetchGameSummaries, fetchSchedule, fetchTeams, type League } from "./data";
import { useJsonData } from "./useJsonData";
import type { SituationalFilter } from "./situational";
import { foulKeyVisible } from "./foulColumns";
import { foulColumnsSplit } from "./ruleChange";
import type { StatConditionsState } from "./statConditions";
import { rookieSupportedSeason } from "./rookieFilter";
import { isRookieFilter, type PlayerGroupFilter } from "./classificationFilter";
import { prevPostseasonHeld, previousSeason } from "./seasonCompare";

/**
 * シーズンを変えたとき（とURLを直接開いたとき）に、そのシーズンでは意味が変わるフィルタを外す（DESIGN.md 164章）。
 * フィルタはURLに持ち、シーズンを変えても残す（163章）が、次のものはシーズンによって指す対象が変わるため例外にする。
 * - クラブ: そのシーズンに在籍していないクラブ
 * - 対戦地区: そのシーズンの地区構成に無い地区（同地区・他地区は外さない）
 * - 自チームの地区: そのシーズンの地区構成に無い地区。履歴にそのシーズンの地区が無いとき（地区の選択肢が出ないシーズン）は外す（213章）
 * - 月: そのシーズンに試合が1つも無い月
 * - 期間指定: 始まり・終わりのどちらかの日付が、そのシーズンの期間（最初の試合〜最後の試合。今後の日程を含む）の外
 * - 試合種別のポストシーズン・合算: ポストシーズンが開催されなかったシーズン
 * - ルーキー: 選べないシーズン（2016-17。`useRookieFilterCleanup`。217章）
 * 外したことは知らせず、表のタイトルの下の行と「適用中」の表示で分かる形にする（165章）。登録区分・出場試合率・ポジション・スタッツの条件などはそのまま残す
 */

export interface SeasonScope {
  season: string;
  start: string;
  end: string;
  months: Set<number>;
  /** 地区構成（分からなければ null＝地区は外さない） */
  divisions: Set<string> | null;
  /** 在籍クラブ（分からなければ null＝クラブは外さない） */
  teamIds: Set<string> | null;
  postseasonHeld: boolean;
}

/** シーズンの期間・月・地区構成・在籍クラブを読む（読み込み中は null） */
export function useSeasonScope(season: string, league: League = "premier", enabled = true): SeasonScope | null {
  // 読み込み中は前のシーズンのデータが残るため、どのシーズンのデータかを添えて読み、今のシーズンと一致するときだけ使う
  const { data } = useJsonData(
    () =>
      !enabled ? Promise.resolve(null) : Promise.all([
        fetchGameSummaries(season, league).catch(() => []),
        fetchSchedule(season, league).catch(() => null),
        fetchDivisionHistory().catch(() => null),
        fetchTeams(season, league).catch(() => []),
      ]).then(([summaries, schedule, history, teams]) => ({ season, summaries, schedule, history, teams })),
    [season, league, enabled],
  );
  return useMemo(() => {
    if (!data || data.season !== season) return null;
    const { summaries, schedule, history, teams } = data;
    const dates = [...summaries.map((g) => g.date), ...(schedule?.upcomingGames ?? []).map((g) => g.date)].filter(Boolean).sort();
    if (dates.length === 0) return null;
    const seasonDivisions = history?.[league]?.[season];
    return {
      season,
      start: dates[0]!,
      end: dates[dates.length - 1]!,
      months: new Set(dates.map((d) => Number(d.slice(5, 7)))),
      divisions: seasonDivisions ? new Set<string>(Object.values(seasonDivisions)) : null,
      teamIds: teams.length > 0 ? new Set(teams.map((t) => t.teamId)) : null,
      // 旧B2 の季は出場形式の表に載せていないが、プレーオフは 2019-20 を除いて毎季あった（seasonCompare.ts と同じ判定）
      postseasonHeld: prevPostseasonHeld(season, league),
    };
  }, [season, data, league]);
}

export interface SeasonScopedFilters {
  filter: SituationalFilter;
  clubs?: string[];
  gameType?: SeasonGameTypeFilter;
}

/** そのシーズンで意味が変わるフィルタを外した結果。外すものが無ければ null */
export function cleanupForSeason(input: SeasonScopedFilters, scope: SeasonScope): SeasonScopedFilters | null {
  let changed = false;
  let filter = input.filter;
  let clubs = input.clubs;
  let gameType = input.gameType;

  if (clubs && scope.teamIds) {
    const kept = clubs.filter((id) => scope.teamIds!.has(id));
    if (kept.length < clubs.length) {
      clubs = kept;
      changed = true;
    }
  }
  if (filter.division && filter.division !== "same" && filter.division !== "other" && scope.divisions && !scope.divisions.has(filter.division)) {
    filter = { ...filter, division: undefined };
    changed = true;
  }
  if (filter.ownDivisions?.length) {
    const kept = filter.ownDivisions.filter((d) => scope.divisions?.has(d));
    if (kept.length < filter.ownDivisions.length) {
      filter = { ...filter, ownDivisions: kept.length > 0 ? kept : undefined };
      changed = true;
    }
  }
  if (filter.months?.length) {
    const kept = filter.months.filter((m) => scope.months.has(m));
    if (kept.length < filter.months.length) {
      filter = { ...filter, months: kept.length > 0 ? kept : undefined };
      changed = true;
    }
  }
  if (filter.range.kind === "dateRange") {
    const { start, end } = filter.range;
    const outside = (d: string) => d !== "" && (d < scope.start || d > scope.end);
    if (outside(start) || outside(end)) {
      filter = { ...filter, range: { kind: "all" } };
      changed = true;
    }
  }
  if (gameType && gameType !== "regular" && !scope.postseasonHeld) {
    gameType = "regular";
    changed = true;
  }
  return changed ? { filter, clubs, gameType } : null;
}

/**
 * ページで使うフック。シーズンが変わったとき（とページを開いたとき）に1回だけ確かめ、そのシーズンに無いものを外す
 */
export function useSeasonFilterCleanup(opts: {
  season: string;
  filter: SituationalFilter;
  setFilter: Dispatch<SetStateAction<SituationalFilter>>;
  clubs?: string[];
  setClubs?: Dispatch<SetStateAction<string[]>>;
  gameType?: SeasonGameTypeFilter;
  setGameType?: Dispatch<SetStateAction<SeasonGameTypeFilter>>;
  league?: League;
  /** false の間は読まず、確かめない（歴代・通算など、期間を選べないとき） */
  enabled?: boolean;
}): void {
  const scope = useSeasonScope(opts.season, opts.league, opts.enabled);
  const checkedSeasonRef = useRef<string | null>(null);
  const latest = useRef(opts);
  latest.current = opts;

  useEffect(() => {
    if (!scope || scope.season !== opts.season || checkedSeasonRef.current === opts.season) return;
    checkedSeasonRef.current = opts.season;
    const o = latest.current;
    const result = cleanupForSeason({ filter: o.filter, clubs: o.clubs, gameType: o.gameType }, scope);
    if (!result) return;
    if (result.filter !== o.filter) o.setFilter(result.filter);
    if (o.setClubs && result.clubs && result.clubs !== o.clubs) o.setClubs(result.clubs);
    if (o.setGameType && result.gameType && result.gameType !== o.gameType) o.setGameType(result.gameType);
  }, [scope, opts.season]);

}

/**
 * ルーキーの絞り込み（登録区分 cls=rookie）は、選べないシーズン（2016-17）に切り替えたとき（とページを開いたとき）に外す（DESIGN.md 217章）。
 * 外して「全選手」に戻す。外したことは知らせない（165章）。確かめるのはシーズンが変わったときとページを開いたときの1回だけ（手で選び直した値はその場では外さない）
 */
export function useRookieFilterCleanup(season: string, value: PlayerGroupFilter, reset: () => void): void {
  const checkedSeasonRef = useRef<string | null>(null);
  const latest = useRef({ value, reset });
  latest.current = { value, reset };
  useEffect(() => {
    if (checkedSeasonRef.current === season) return;
    checkedSeasonRef.current = season;
    if (isRookieFilter(latest.current.value) && !rookieSupportedSeason(season)) latest.current.reset();
  }, [season]);
}

/**
 * ファウルの列はシーズンで変わる（2026-27以降は TF・TF1・TF2・FLAG・DISR、それ以前は UFOUL・TF。TF はどちらにもあるので外れない。DESIGN.md 16-8章・604章）。
 * シーズンを変えたとき（とページを開いたとき）に、そのシーズンに無い列のスタッツの条件を外す。
 * 外したことは知らせない（165章）。手で選び直した値はその場では外さない
 */
export function dropUnavailableFoulConditions(state: StatConditionsState, season: string): StatConditionsState | null {
  const split = foulColumnsSplit([season]);
  const kept = state.conditions.filter((c) => foulKeyVisible(c.key, split));
  return kept.length < state.conditions.length ? { ...state, conditions: kept } : null;
}

export function useFoulConditionCleanup(season: string, state: StatConditionsState, setState: (next: StatConditionsState) => void): void {
  const checkedSeasonRef = useRef<string | null>(null);
  const latest = useRef({ state, setState });
  latest.current = { state, setState };
  useEffect(() => {
    if (checkedSeasonRef.current === season) return;
    checkedSeasonRef.current = season;
    const next = dropUnavailableFoulConditions(latest.current.state, season);
    if (next) latest.current.setState(next);
  }, [season]);
}

/** ランキングの項目（stat）がファウルの列で、そのシーズンの表に無い（例: 2026-27で ufoul）ときは、既定の項目に戻す。確かめるのはシーズンが変わったときとページを開いたときの1回だけ */
export function useFoulStatKeyCleanup(season: string, statKey: string, resetStatKey: () => void): void {
  const checkedSeasonRef = useRef<string | null>(null);
  const latest = useRef({ statKey, resetStatKey });
  latest.current = { statKey, resetStatKey };
  useEffect(() => {
    if (checkedSeasonRef.current === season) return;
    checkedSeasonRef.current = season;
    if (!foulKeyVisible(latest.current.statKey, foulColumnsSplit([season]))) latest.current.resetStatKey();
  }, [season]);
}

/**
 * 前シーズン比較（cmp=1）は、前のシーズンが無いシーズン（2016-17）に切り替えたとき（とページを開いたとき）に外す（DESIGN.md 218章）。
 * 外したことは知らせない（165章）。確かめるのはシーズンが変わったときとページを開いたときの1回だけ（手で選び直した値はその場では外さない）。
 * ほかの理由（Q別・前後半、期間指定、カテゴリなど）で比較が使えないときは、URLの値は残し、使えるようになれば比較に戻る
 */
export function useCompareCleanup(season: string, value: "off" | "on", reset: () => void): void {
  const checkedSeasonRef = useRef<string | null>(null);
  const latest = useRef({ value, reset });
  latest.current = { value, reset };
  useEffect(() => {
    if (checkedSeasonRef.current === season) return;
    checkedSeasonRef.current = season;
    if (latest.current.value === "on" && previousSeason(season) === null) latest.current.reset();
  }, [season]);
}
