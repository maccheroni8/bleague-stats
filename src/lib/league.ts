// 見ているリーグ（B.PREMIER／B.ONE）。URL の `league=one`（書かなければ B.PREMIER）で持ち、ヘッダーの切り替えで変える。
// ページを移っても保つ（SeasonLink・SeasonNavLink が season と一緒に引き継ぐ）。DESIGN.md 297章。
//
// - 読み込み（data.ts の fetch〜・gameIndexLoad.ts の load〜 など）は、引数の league で置き場所を変える（B.ONE は data/{season}/one/）。
// - 読み込みの使い回し（キャッシュ）と、画面の状態を覚える鍵（usePageState）にもリーグを入れる（切り替えた直後に、もう一方のリーグの値を見せない）。
// - リーグを通し忘れていないかは `npm run validate:league-wiring` が調べる。
import { useSearchParams } from "react-router-dom";
import type { SeasonEntry } from "../../shared/types";
import type { League } from "./data";

export type { League };

export const LEAGUE_PARAM = "league";

export const LEAGUES: League[] = ["premier", "one"];

/**
 * 2026-27 から（B.PREMIER・B.ONE）のリーグ名。2025-26 以前の季は B1・B2 と呼ぶ（leagueName。DESIGN.md 507章）。
 * データの置き場所・集計のリーグの区分（premier／one）は変えず、画面の呼び名と選び方だけを季で分ける
 */
export const LEAGUE_LABELS: Record<League, string> = {
  premier: "B.PREMIER",
  one: "B.ONE",
};

/** 2025-26 以前（B.PREMIER・B.ONE の前）の季のリーグ名 */
export const LEAGUE_FORMER_LABELS: Record<League, string> = {
  premier: "B1",
  one: "B2",
};

/** B.PREMIER・B.ONE になった最初の季。これより前の季は B1・B2 */
export const NEW_LEAGUE_FIRST_SEASON = "2026-27";

/** B.PREMIER・B.ONE より前（B1・B2）の季か */
export function isFormerSeason(season: string): boolean {
  return season < NEW_LEAGUE_FIRST_SEASON;
}

/** その季のリーグ名（premier は B1／B.PREMIER、one は B2／B.ONE）。画面・保存画像の見出し・ファイル名の呼び名はここを通す */
export function leagueName(league: League, season: string | null | undefined): string {
  return season && isFormerSeason(season) ? LEAGUE_FORMER_LABELS[league] : LEAGUE_LABELS[league];
}

/**
 * 季をまたぐ記録（歴代・通算・クラブレコード・歴代王者・歴代アワード・最強ラインナップ）のリーグ名。B1 と B.PREMIER、B2 と B.ONE を
 * つないで数えるので、どちらの季を見ていても同じ名前（「B1・B.PREMIER」）
 */
export const LEAGUE_SPAN_LABELS: Record<League, string> = {
  premier: "B1・B.PREMIER",
  one: "B2・B.ONE",
};

/** 複数の季のリーグ名（季がすべて同じ時代ならその名前、両方なら「B1・B.PREMIER」）。季が無ければ今のリーグ名 */
export function leagueNameForSeasons(league: League, seasons: readonly string[]): string {
  const names = [...new Set([...seasons].sort().map((s) => leagueName(league, s)))];
  return names.length === 0 ? LEAGUE_LABELS[league] : names.length === 1 ? names[0]! : LEAGUE_SPAN_LABELS[league];
}

/**
 * 保存画像の見出しの1行目のリーグ名（exportHeadingLines に渡す）。範囲が「2018-19シーズン」「2024-25・2026-27シーズン」なら
 * その季の名前、範囲が無ければ画面の季（urlSeason）の名前
 */
export function headingLeagueLabel(league: League, urlSeason: string | null | undefined): (range?: string) => string {
  return (range) => {
    const m = range ? /^(\d{4}-\d{2}(?:・\d{4}-\d{2})*)シーズン/.exec(range) : null;
    return m ? leagueNameForSeasons(league, m[1]!.split("・")) : leagueName(league, urlSeason);
  };
}

/** 通算・歴代の見出しのリーグ名（「B1・B.PREMIER」）。1つのシーズンだけの記録は今のリーグ名（季が分かる所は leagueName を使う） */
export function leagueScopeLabel(league: League, multiSeason: boolean): string {
  return multiSeason ? LEAGUE_SPAN_LABELS[league] : LEAGUE_LABELS[league];
}

/**
 * ヘッダーのリーグの選択肢（4つ）。B.PREMIER・B.ONE は 2026-27 から、B1・B2 は 2016-17〜2025-26 の季を選べる。
 * URL は今までどおり league（premier／one）と season だけで持ち、選択肢はその2つから決まる（leagueViewOf）。
 * 前の形の URL（league を書かない＝B.PREMIER の 2018-19 など）は、そのまま B1 の同じ季として開く
 */
export type LeagueView = "premier" | "one" | "b1" | "b2";
export const LEAGUE_VIEWS: LeagueView[] = ["premier", "one", "b1", "b2"];
export const LEAGUE_VIEW_LABELS: Record<LeagueView, string> = { premier: "B.PREMIER", one: "B.ONE", b1: "B1", b2: "B2" };

/** リーグと季から、ヘッダーの選択肢を決める */
export function leagueViewOf(league: League, season: string): LeagueView {
  if (isFormerSeason(season)) return league === "one" ? "b2" : "b1";
  return league;
}

/** ヘッダーの選択肢のデータのリーグ（B1 は premier、B2 は one） */
export function leagueOfView(view: LeagueView): League {
  return view === "b1" ? "premier" : view === "b2" ? "one" : view;
}

/** その選択肢で選べる季か（B1・B2 は 2025-26 以前、B.PREMIER・B.ONE は 2026-27 以降） */
export function isViewSeason(view: LeagueView, season: string): boolean {
  return (view === "b1" || view === "b2") === isFormerSeason(season);
}

/** 画面のリーグ名（URL の league と season から。季が書かれていないときは今のリーグ名） */
export function useLeagueName(): string {
  const [params] = useSearchParams();
  return leagueName(leagueFromParams(params), params.get("season"));
}

/**
 * B.ONE になってからのシーズン（古い順）。これより前は旧B2（isFormerOneSeason）。B.ONE の新しいシーズンはここに足す
 * （画面で選べるシーズンは ONE_DATA_SEASONS。旧B2 の季も選べる。DESIGN.md 506-13章）
 */
export const ONE_SEASONS: readonly string[] = ["2026-27"];

/**
 * B.ONE の導出データがあるシーズン（旧B2 を含む）。B.ONE の画面で選べるシーズン（ヘッダーの選択肢・前季比較・md の前季）。
 * 旧B2 の過去シーズンを取り込んだら、ここに足す
 */
export const ONE_DATA_SEASONS: readonly string[] = ["2016-17", "2017-18", "2018-19", "2019-20", "2020-21", "2021-22", "2022-23", "2023-24", "2024-25", "2025-26", ...ONE_SEASONS];

/** B.ONE の画面で、そのシーズンが旧B2 か（2026-27 より前） */
export function isFormerOneSeason(season: string): boolean {
  return season < "2026-27";
}

/** URL のクエリからリーグを読む（`league=one` だけが B.ONE。ほかの値・無しは B.PREMIER） */
export function leagueFromParams(params: URLSearchParams): League {
  const v = params.get(LEAGUE_PARAM);
  // b1・b2 も読む（league=b2 は B.ONE のデータの旧B2 の季）
  return v === "one" || v === "b2" ? "one" : "premier";
}

/** クエリにリーグを書く（B.PREMIER は書かない＝今までの URL のまま） */
export function writeLeagueParam(params: URLSearchParams, league: League): void {
  if (league === "one") params.set(LEAGUE_PARAM, "one");
  else params.delete(LEAGUE_PARAM);
}

export function useLeague(): League {
  const [params] = useSearchParams();
  return leagueFromParams(params);
}

/**
 * ヘッダーのシーズンの選択肢（古い順）。B.PREMIER は seasons.json のとおり（旧B1 の季を含む）、B.ONE は ONE_DATA_SEASONS（旧B2 の季を含む。
 * B.PREMIER で旧B1 の季を選べるのと同じ形。DESIGN.md 506-13章）
 */
export function leagueSeasonEntries(league: League, seasons: readonly SeasonEntry[] | null | undefined): { season: string; hasCompletedGames: boolean }[] {
  if (league === "premier") return [...(seasons ?? [])];
  return ONE_DATA_SEASONS.map((season) => ({ season, hasCompletedGames: true }));
}

/** そのリーグで選べるシーズンか（B.ONE は旧B2 の季を含む。B.PREMIER は seasons.json が読めていないときは判定しない＝true） */
export function isLeagueSeason(league: League, season: string, seasons: readonly SeasonEntry[] | null | undefined): boolean {
  if (league === "one") return ONE_DATA_SEASONS.includes(season);
  return !seasons || seasons.some((s) => s.season === season);
}

/**
 * そのリーグのシーズンの一覧（seasons.json の形）。B.ONE は ONE_DATA_SEASONS に絞り、スポーツナビの記録（yahooPbp）は無しにする
 * （seasons.json は B.PREMIER の一覧。データの範囲 coverage はシーズンで決まるのでそのまま使う）
 */
export function leagueSeasonList(league: League, seasons: readonly SeasonEntry[]): SeasonEntry[] {
  if (league === "premier") return [...seasons];
  return seasons.filter((s) => ONE_DATA_SEASONS.includes(s.season)).map((s) => ({ ...s, yahooPbp: false }));
}

/**
 * 比較（比較ページ・詳細の比較タブ）で選べるシーズン。そのリーグのシーズンに加えて、B.ONE は旧B2 の導出データがあるシーズン
 * （ONE_DATA_SEASONS）も選べる（前季と比べるため。ヘッダーのシーズンの選択肢には出さない）
 */
export function isLeagueCompareSeason(league: League, season: string, seasons: readonly SeasonEntry[] | null | undefined): boolean {
  if (league === "one") return ONE_DATA_SEASONS.includes(season);
  return isLeagueSeason(league, season, seasons);
}

/**
 * ポストシーズンの名前（CS／プレーオフ）を決めるときに渡すシーズン。旧B2 のポストシーズンは毎季「プレーオフ」（B2 PLAYOFFS）なので、
 * B.ONE の旧B2 のシーズンはプレーオフの名前になるシーズン（B.ONE の最初のシーズン）を返す。それ以外はそのまま
 */
export function postseasonNameSeason(season: string | null, league: League): string | null {
  return season !== null && league === "one" && isFormerOneSeason(season) ? ONE_SEASONS[0]! : season;
}

/**
 * 比較で季の後ろに添えるリーグ名（2025-26 以前の季は「（B1）」「（B2）」、2026-27 以降は空）。
 * ヘッダーのシーズンの選択肢には添えない（リーグの選択肢で分かれるため）
 */
export function formerSeasonSuffix(season: string, league: League): string {
  return isFormerSeason(season) ? `（${LEAGUE_FORMER_LABELS[league]}）` : "";
}

/** 比較のシーズンの選択肢の名前（2025-26 以前の季は「2025-26シーズン（B1）」「2025-26シーズン（B2）」） */
export function compareSeasonLabel(season: string, league: League): string {
  return `${season}シーズン${formerSeasonSuffix(season, league)}`;
}

/** そのリーグの初期のシーズン（試合のある一番新しいシーズン） */
export function latestLeagueSeason(league: League, seasons: readonly SeasonEntry[] | null | undefined): string | null {
  const list = leagueSeasonEntries(league, seasons);
  return [...list].reverse().find((s) => s.hasCompletedGames)?.season ?? null;
}

/** ヘッダーのシーズンの選択肢（その選択肢で選べる季だけ。古い順） */
export function viewSeasonEntries(view: LeagueView, seasons: readonly SeasonEntry[] | null | undefined): { season: string; hasCompletedGames: boolean }[] {
  return leagueSeasonEntries(leagueOfView(view), seasons).filter((s) => isViewSeason(view, s.season));
}

/** その選択肢の初期の季（試合のある一番新しい季。無ければ一番新しい季） */
export function latestViewSeason(view: LeagueView, seasons: readonly SeasonEntry[] | null | undefined): string | null {
  const list = viewSeasonEntries(view, seasons);
  return [...list].reverse().find((s) => s.hasCompletedGames)?.season ?? list[list.length - 1]?.season ?? null;
}

/**
 * 読み込みの使い回し（キャッシュ）の鍵。B.PREMIER は今までどおりシーズンだけ、B.ONE は「one/」を前に付ける
 * （同じシーズンの B.PREMIER と B.ONE を別の鍵にする）
 */
export function leagueCacheKey(season: string, league: League): string {
  return league === "one" ? `one/${season}` : season;
}

/** 画面の状態を覚える鍵（usePageState）。B.PREMIER は今までの鍵のまま、B.ONE は「one:」を前に付ける */
export function leaguePageStateKey(key: string, league: League): string {
  return league === "one" ? `one:${key}` : key;
}

/**
 * リンク先にリーグを付ける（SeasonLink・SeasonNavLink）。リンク先に league が書いてあればそれを使う（`league=premier` は
 * 書かない形に直す＝B.ONE の画面から B.PREMIER の画面へつなぐリンク）。書いていなければ今のリーグを引き継ぐ
 */
export function applyLeagueToParams(params: URLSearchParams, current: League): void {
  const explicit = params.get(LEAGUE_PARAM);
  if (explicit !== null) {
    writeLeagueParam(params, explicit === "one" ? "one" : "premier");
    return;
  }
  writeLeagueParam(params, current);
}

/**
 * ヘッダーでリーグ（4つの選択肢）を切り替えたときの行き先（パスとクエリ）。条件（地区・クラブ・対戦相手・タブなど）はそのリーグに無いことがあるので、
 * season とリーグだけを残す。シーズンがそのリーグに無ければ、そのリーグの初期のシーズンにする。
 * チーム詳細・試合詳細は、そのクラブ・試合がもう一方のリーグに無いので一覧・日程へ移る。選手詳細はそのまま（選手は両リーグで共通）
 */
export function leagueSwitchUrl(pathname: string, season: string, seasons: readonly SeasonEntry[] | null | undefined, nextView: LeagueView): string {
  const params = new URLSearchParams();
  const next = leagueOfView(nextView);
  // 同じ季があればそのまま（B1 2018-19 → B2 は 2018-19）、無ければその選択肢の一番新しい季（B1 2018-19 → B.PREMIER は 2026-27）
  const nextSeason =
    isViewSeason(nextView, season) && isLeagueSeason(next, season, seasons) ? season : (latestViewSeason(nextView, seasons) ?? season);
  params.set("season", nextSeason);
  writeLeagueParam(params, next);
  const path =
    pathname.startsWith("/teams/") && pathname !== "/teams/stats" ? "/teams" : pathname.startsWith("/games/") ? "/schedule" : pathname;
  return `${path}?${params.toString()}`;
}
