import { createContext, useContext, useMemo } from "react";
import { FIRST_LEAGUE_SEASON, OPENING_REGISTRATION_MAX_GAME } from "../../shared/rookieEligibility";
import { fetchRookieEligibility, type League } from "./data";
import type { RookieKind } from "./classificationFilter";
import { useJsonData } from "./useJsonData";

/**
 * ルーキー（ランキングのシーズン成績（個人）・全選手スタッツ。DESIGN.md 217章）。
 * 判定は導出データ（rookie-eligibility.json。215章。選手契約および登録に関する規程 第5条〔新人選手〕に準じた推定）を使い、画面ではシーズンごとの選手IDの集合を引くだけ。
 * 判定不能の選手は、導出データに入らないので、ルーキーとしては出ない。
 * 絞り込みは登録区分の4つ目の選択肢「ルーキー」（URLは cls=rookie）。
 */

/**
 * ルーキーを選べるシーズンか。B.LEAGUE発足の2016-17は、それ以前の経歴が載らず「初めての登録」を判定できないので選べない（ルーキーの表示も出ない）。
 * それ以外のシーズンで導出データに無いとき（開幕直後など）は、該当の選手がいないものとして扱う
 */
export function rookieSupportedSeason(season: string): boolean {
  return season > FIRST_LEAGUE_SEASON;
}

export const ROOKIE_UNSUPPORTED_REASON =
  "ルーキーは、2016-17では選べません。B.LEAGUE発足の最初のシーズンで、それ以前の登録の経歴が分からず、「初めての登録」かどうかを判定できないためです。";

/** 表の下に出す近似の注記（ルーキーで絞り込んだとき） */
export const ROOKIE_NOTE =
  "ルーキーは、Bリーグの「選手契約および登録に関する規程」の新人選手の定義に準じた推定です。" +
  "海外リーグ（NBAサマーリーグを含む）の在籍経験は、データから判定できないため、確認できた選手だけを除いています（大学のリーグは海外リーグに数えません）。" +
  `「1シーズンのすべてにわたる登録」は、最初のベンチ入りが所属クラブの${OPENING_REGISTRATION_MAX_GAME}試合目以内かどうかで推定しています。` +
  "2025年1月より前は、インジュアリーリストの登録を判定できません。" +
  "現行の規程を全シーズンに当てはめています。" +
  "B2・B3で先に登録された選手は、延長を確かめられないため、ルーキーに含めていません。" +
  "判定できない選手（所属履歴や生年月日が不明など）も含みません。" +
  "最優秀新人賞の受賞者が含まれない場合があります（新人賞の対象要件は、規程の新人選手の定義とは別の基準です）。";

/** B.ONE のルーキーの注記（B.PREMIER と判定が違う） */
export const ROOKIE_NOTE_ONE =
  "旧B2（2025-26 まで）のルーキーは、B.PREMIER（旧B1）と同じ決まり（Bリーグの「選手契約および登録に関する規程」の新人選手の定義に準じた推定）で、旧B2 の登録の経歴から判定しています。" +
  "B1・B3で先に登録された選手と、判定できない選手は含みません。" +
  "2026-27 の B.ONE のルーキーは、2026-27 のB.LEAGUE ドラフト関係の選手（ドラフト候補・指名）を、Bリーグ（特別指定選手などを含む）の過去の出場記録にかかわらずルーキーとしています（プロ契約の適用が今季からのため）。" +
  "それ以外の選手は、まだルーキーに含めていません。";

export function rookieNote(league: League): string {
  return league === "one" ? ROOKIE_NOTE_ONE : ROOKIE_NOTE;
}

/** ユース育成特別枠を選んだときの条件の書き方（保存画像のタイトルの下の行・ファイル名。ルーキーを選んだときと同じ形） */
export const YOUTH_LABEL = "ユース育成特別枠";

export interface SeasonRookies {
  /** そのシーズンのルーキーの選手ID。読み込み前・読み込めなかったときは null。選べないシーズンは空 */
  ids: ReadonlySet<string> | null;
  loading: boolean;
  error: string | null;
}

const NO_ROOKIES: ReadonlySet<string> = new Set();

/**
 * そのシーズンのルーキーの選手ID。enabled のときだけ導出データ（約6KB）を読む。
 * ランキングの個人は、ルーキーの選手の名前の下の行に「Rookie」を出すので、登録区分の選択によらず読む
 */
export function useSeasonRookies(season: string, enabled: boolean, league: League = "premier", kind: RookieKind = "rookie"): SeasonRookies {
  const supported = rookieSupportedSeason(season);
  const fetching = enabled && supported;
  const { data, error } = useJsonData(() => (fetching ? fetchRookieEligibility(league, kind) : Promise.resolve(null)), [fetching, league, kind]);
  const ids = useMemo<ReadonlySet<string> | null>(() => {
    if (!supported) return NO_ROOKIES;
    return data ? new Set(data.seasons[season] ?? []) : null;
  }, [supported, data, season]);
  return { ids, loading: fetching && !data && !error, error: fetching ? error : null };
}

// ---- サイト全体の「Rookie」表示（DESIGN.md 217-3章） ----

const rookieFilePromises = new Map<string, ReturnType<typeof fetchRookieEligibility>>();

/** リーグごとの全シーズン分の導出データ。画面をまたいで1回だけ読む（失敗したときは次の呼び出しでやり直す） */
function loadRookieFile(league: League, kind: RookieKind): ReturnType<typeof fetchRookieEligibility> {
  const key = `${league}:${kind}`;
  let promise = rookieFilePromises.get(key);
  if (!promise) {
    promise = fetchRookieEligibility(league, kind).catch((err: unknown) => {
      rookieFilePromises.delete(key);
      throw err;
    });
    rookieFilePromises.set(key, promise);
  }
  return promise;
}

/** (選手ID, シーズン) がルーキーか。読み込み中・読み込めなかったときは常に false（バッジを出さないだけで、画面は止めない） */
export type IsRookie = (playerId: string, season: string) => boolean;

const NEVER_ROOKIE: IsRookie = () => false;

/**
 * 行のシーズンで判定するための関数（`RookieProvider` が、アプリ全体で1回だけ読んだ導出データから作る）。
 * 2016-17（選べないシーズン）と、導出データに無いシーズンは常に false。通算・複数シーズンを合わせた行には、使わない（バッジを付けない）
 */
export function useIsRookie(): IsRookie {
  return useContext(RookieContext);
}

export const RookieContext = createContext<IsRookie>(NEVER_ROOKIE);
/** ユース育成特別枠の印用（RookieContext と同じ形） */
export const YouthContext = createContext<IsRookie>(NEVER_ROOKIE);

/** (選手ID, シーズン) がユース育成特別枠か（個人詳細の印） */
export function useIsYouth(): IsRookie {
  return useContext(YouthContext);
}

/** 読み込んだ導出データから、判定の関数を作る（RookieProvider用） */
export function useRookieLookup(league: League = "premier", kind: RookieKind = "rookie"): IsRookie {
  const { data } = useJsonData(() => loadRookieFile(league, kind).catch(() => null), [league, kind]);
  return useMemo<IsRookie>(() => {
    if (!data) return NEVER_ROOKIE;
    const sets = new Map(Object.entries(data.seasons).map(([season, ids]) => [season, new Set(ids)]));
    return (playerId, season) => rookieSupportedSeason(season) && (sets.get(season)?.has(playerId) ?? false);
  }, [data]);
}
