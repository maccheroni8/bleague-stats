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

/** 画面・保存画像の見出し・ファイル名に出すリーグ名 */
export const LEAGUE_LABELS: Record<League, string> = {
  premier: "B.PREMIER",
  one: "B.ONE",
};

/**
 * 通算・歴代（複数のシーズンにまたがる記録）の見出しに添える、前身リーグの呼び名。B.PREMIER は旧B1、B.ONE は旧B2（DESIGN.md 360章）。
 * 1つのシーズンだけの記録には添えない。リーグ名の書き方はここと `leagueScopeLabel` の1か所で決める
 */
export const LEAGUE_FORMER_LABELS: Record<League, string> = {
  premier: "旧B1",
  one: "旧B2",
};

/** 通算・歴代の見出しのリーグ名（「B.PREMIER（旧B1）」）。シーズン単独の記録は LEAGUE_LABELS のまま */
export function leagueScopeLabel(league: League, multiSeason: boolean): string {
  return multiSeason ? `${LEAGUE_LABELS[league]}（${LEAGUE_FORMER_LABELS[league]}）` : LEAGUE_LABELS[league];
}

/**
 * B.ONE を選んだときに選べるシーズン（新しい順でなく古い順）。B.ONE の導出データは 2025-26（旧B2）からあるが、
 * 画面に出すのは 2026-27 から（旧B2 2025-26 は選手詳細の通算成績・キャリアハイの「B2」だけ）。シーズンを足すときはここに足す
 */
export const ONE_SEASONS: readonly string[] = ["2026-27"];

/**
 * B.ONE の導出データがあるシーズン（画面のシーズンの選択肢には出さない旧B2 を含む）。前季比較・md の前季に使う。
 * 旧B2 の過去シーズンを取り込んだら、ここに足す
 */
export const ONE_DATA_SEASONS: readonly string[] = ["2016-17", "2017-18", "2018-19", "2019-20", "2020-21", "2021-22", "2022-23", "2023-24", "2024-25", "2025-26", ...ONE_SEASONS];

/** B.ONE の画面で、そのシーズンが旧B2 か（2026-27 より前） */
export function isFormerOneSeason(season: string): boolean {
  return season < "2026-27";
}

/** URL のクエリからリーグを読む（`league=one` だけが B.ONE。ほかの値・無しは B.PREMIER） */
export function leagueFromParams(params: URLSearchParams): League {
  return params.get(LEAGUE_PARAM) === "one" ? "one" : "premier";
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

/** ヘッダーのシーズンの選択肢（古い順）。B.PREMIER は seasons.json のとおり、B.ONE は ONE_SEASONS */
export function leagueSeasonEntries(league: League, seasons: readonly SeasonEntry[] | null | undefined): { season: string; hasCompletedGames: boolean }[] {
  if (league === "premier") return [...(seasons ?? [])];
  return ONE_SEASONS.map((season) => ({ season, hasCompletedGames: true }));
}

/** そのリーグで選べるシーズンか（B.PREMIER は seasons.json が読めていないときは判定しない＝true） */
export function isLeagueSeason(league: League, season: string, seasons: readonly SeasonEntry[] | null | undefined): boolean {
  if (league === "one") return ONE_SEASONS.includes(season);
  return !seasons || seasons.some((s) => s.season === season);
}

/**
 * B.ONE の旧B2 のシーズン（ONE_DATA_SEASONS のうち ONE_SEASONS でないもの）でも開けるページ。試合詳細と日程だけ
 * （キャリアハイ・クラブの記録などのリンクから旧B2 の試合へたどれるようにするため。ヘッダーの選択肢には出さず、
 * URL に書いてあるときだけ。B.PREMIER の旧B1 のシーズンの試合詳細・日程と同じ形で開く）
 */
export function isFormerOneViewPath(pathname: string): boolean {
  return pathname.startsWith("/games/") || pathname === "/schedule";
}

/** そのページで使えるシーズンか（isLeagueSeason に、B.ONE の旧B2 のシーズンの試合詳細・日程を足したもの） */
export function isLeagueViewSeason(league: League, season: string, seasons: readonly SeasonEntry[] | null | undefined, pathname: string): boolean {
  if (isLeagueSeason(league, season, seasons)) return true;
  return league === "one" && isFormerOneViewPath(pathname) && ONE_DATA_SEASONS.includes(season);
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

/** シーズンの後ろに添える前身リーグの名前（B.ONE の旧B2 のシーズンは「（旧B2）」、それ以外は空） */
export function formerSeasonSuffix(season: string, league: League): string {
  return league === "one" && isFormerOneSeason(season) ? `（${LEAGUE_FORMER_LABELS.one}）` : "";
}

/** 比較のシーズンの選択肢の名前（B.ONE の旧B2 のシーズンは「2025-26シーズン（旧B2）」） */
export function compareSeasonLabel(season: string, league: League): string {
  return `${season}シーズン${formerSeasonSuffix(season, league)}`;
}

/** そのリーグの初期のシーズン（試合のある一番新しいシーズン） */
export function latestLeagueSeason(league: League, seasons: readonly SeasonEntry[] | null | undefined): string | null {
  const list = leagueSeasonEntries(league, seasons);
  return [...list].reverse().find((s) => s.hasCompletedGames)?.season ?? null;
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
 * ヘッダーでリーグを切り替えたときの行き先（パスとクエリ）。条件（地区・クラブ・対戦相手・タブなど）はそのリーグに無いことがあるので、
 * season とリーグだけを残す。シーズンがそのリーグに無ければ、そのリーグの初期のシーズンにする。
 * チーム詳細・試合詳細は、そのクラブ・試合がもう一方のリーグに無いので一覧・日程へ移る。選手詳細はそのまま（選手は両リーグで共通）
 */
export function leagueSwitchUrl(pathname: string, season: string, seasons: readonly SeasonEntry[] | null | undefined, next: League): string {
  const params = new URLSearchParams();
  const nextSeason = isLeagueSeason(next, season, seasons) ? season : (latestLeagueSeason(next, seasons) ?? season);
  params.set("season", nextSeason);
  writeLeagueParam(params, next);
  const path =
    pathname.startsWith("/teams/") && pathname !== "/teams/stats" ? "/teams" : pathname.startsWith("/games/") ? "/schedule" : pathname;
  return `${path}?${params.toString()}`;
}
