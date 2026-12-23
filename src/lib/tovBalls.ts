// LIVETOV・DEADTOV（ライブボール／デッドボールのターンオーバー）を、ランキング・全チームスタッツ・図解・比較のリーグ平均で出すための部品。
// 数は公開用のビルドが作る小さなファイル（tovBallsFile.ts）から読む。この項目を出す画面だけが読む（enabled）。
// ファイルが読めない・そのシーズンの記録が無いときは、0 ではなく「-」になる（合計に「記録のある試合数」が入らないため）。集計のコードから読まれない＝保存キーの対象外
import { useEffect, useState } from "react";
import type { TeamGameLog } from "../../shared/types";
import { fetchTovBalls } from "./data";
import { leagueCacheKey, type League } from "./league";
import type { PeriodRangeValue } from "./periodRange";
import type { GameRecordPeriod } from "./periodIndex";
import { PERIOD_ATOM_INDEXES } from "./periodIndex";
import type { TeamTotals } from "./teamStatsColumns";
import { TOV_BALLS_VERSION, type TovBallsFile } from "./tovBallsFile";

/** スポーツナビの記録がある最初のシーズン（B.PREMIER だけ） */
export const TOV_BALLS_FIRST_SEASON = "2023-24";
const LIVE_KEYS: ReadonlySet<string> = new Set(["livetov", "livetovpct"]);
const DEAD_KEYS: ReadonlySet<string> = new Set(["deadtov", "deadtovpct"]);
export const isTovBallKey = (key: string): boolean => LIVE_KEYS.has(key) || DEAD_KEYS.has(key);
/** この項目・区間で、ファイルを読む必要があるか（試合全体の LIVE は試合ログにある） */
export const needsTovBalls = (key: string, period: PeriodRangeValue): boolean => DEAD_KEYS.has(key) || (LIVE_KEYS.has(key) && period !== "all");

export const TOV_BALLS_SEASON_REASON = "LIVE／DEAD の記録は2023-24シーズン以降だけです";
export const TOV_BALLS_LEAGUE_REASON = "LIVE／DEAD の記録は、B.PREMIER（2025-26以前はB1）の2023-24シーズン以降だけです";
export const TOV_BALLS_CLASS_REASON = "LIVE／DEAD のターンオーバーはチーム全体の記録のため、登録区分では分けられません";
export const TOV_BALLS_FAILED = "LIVE／DEAD のターンオーバーの記録を読み込めませんでした。ページを読み直してください。";

/** そのシーズン・リーグで値を出せない理由（出せるなら undefined） */
export function tovBallsBlock(season: string, league: League): string | undefined {
  return league !== "premier" ? TOV_BALLS_LEAGUE_REASON : season < TOV_BALLS_FIRST_SEASON ? TOV_BALLS_SEASON_REASON : undefined;
}

/** 選択肢の後ろに添える短い理由（そのシーズン・リーグで選べないとき） */
export function tovBallsShortReason(season: string, league: League): string | undefined {
  return league !== "premier" ? "（B2・B.ONE は記録なし）" : season < TOV_BALLS_FIRST_SEASON ? "（2023-24以降のみ）" : undefined;
}

const cache = new Map<string, Promise<TovBallsFile | null>>();
/** 1シーズン分を読む。読めない・版が違うときは null（失敗は持たず、次に呼ばれたときに読み直す） */
export function loadTovBalls(season: string, league: League = "premier"): Promise<TovBallsFile | null> {
  if (tovBallsBlock(season, league)) return Promise.resolve(null);
  const key = leagueCacheKey(season, league);
  let p = cache.get(key);
  if (!p) {
    p = fetchTovBalls(season).then(
      (f) => (f?.version === TOV_BALLS_VERSION && f.games ? f : null),
      () => null,
    );
    void p.then((v) => v ?? cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

export interface TovBallsState {
  source: TovBallsFile | null;
  /** 読み込み中（この間は表を出さない。「-」が一瞬出るのを防ぐ） */
  loading: boolean;
  /** 記録があるはずのシーズンなのに読めなかった */
  failed: boolean;
}

export function useTovBalls(season: string, enabled: boolean, league: League = "premier"): TovBallsState {
  const active = enabled && !tovBallsBlock(season, league);
  const [state, setState] = useState<{ season: string; source: TovBallsFile | null } | null>(null);
  useEffect(() => {
    if (!active) return;
    let alive = true;
    void loadTovBalls(season, league).then((source) => alive && setState({ season, source }));
    return () => {
      alive = false;
    };
  }, [season, league, active]);
  const ready = active && state?.season === season;
  return { source: ready ? state.source : null, loading: active && !ready, failed: ready && !state.source };
}

const GAME_ATOMS = [0, 1, 2, 3, 4];

/**
 * 合計（totals。呼び出し側が今作ったもの）に、数えた試合のライブ／デッドの数を入れて返す。source が無ければそのまま（「-」になる）。
 * 試合全体の LIVE は試合ログの値のまま変えない
 */
export function withTovBalls(totals: TeamTotals, source: TovBallsFile | null | undefined, games: readonly TeamGameLog[], period: PeriodRangeValue): TeamTotals {
  if (!source) return totals;
  const atoms = period === "all" ? GAME_ATOMS : PERIOD_ATOM_INDEXES[period as GameRecordPeriod];
  const n = { live: 0, dead: 0, oppLive: 0, oppDead: 0, games: 0 };
  for (const g of games) {
    const rows = source.games[g.scheduleKey];
    if (!rows) continue;
    const [own, opp] = g.isHome ? rows : [rows[1], rows[0]];
    n.games += 1;
    for (const a of atoms) {
      n.live += own[a * 3]!;
      n.dead += own[a * 3 + 1]!;
      n.oppLive += opp[a * 3]!;
      n.oppDead += opp[a * 3 + 1]!;
    }
  }
  totals.deadTov = n.dead;
  totals.oppDeadTov = n.oppDead;
  totals.deadTovRecordGames = n.games;
  if (period !== "all") {
    totals.liveTov = n.live;
    totals.oppLiveTov = n.oppLive;
    totals.tovRecordGames = n.games;
  }
  return totals;
}
