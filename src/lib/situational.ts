// シチュエーション別スタッツ（直近N試合・勝敗別・期間指定）のフィルタとその場集計。
// team-games/{teamId}.json・player-games/{playerId}.jsonの試合ログをフロントエンドで
// 絞り込み、都度集計し直す（新しいバックエンド集計ファイルは作らない方針。DESIGN.md参照）。
//
// 集計の注意点（DESIGN.md 6章と同じ方針）:
// - PTS/REB/AST等の基本カウント統計は単純合算・平均
// - eFG%/TS%等の式ベースの指標は、絞り込んだ試合の基本カウントを合算してから式を適用する
//   （各試合の%をそのまま平均すると分母の違う試合が均等に扱われてしまい誤り）
// - POSS/ORtg/DRtg/Paceは、各試合ログに保存済みの公式POSS値をそのまま合算する
//   （比率項を含む式をシーズン合計値に再適用すると非線形性で誤差が出るため。POSS配線時と同じ方針）

import { halfOfTeamGame, type HalfNo } from "./seasonHalves";
import { efgPct, offensiveRating, pace, safeDiv, tsPct } from "../../shared/formulas";
import { LEAGUE_BREAK_EVENTS, LEAGUE_BREAK_LABELS, breakKindInGap, type LeagueBreakEvent } from "./leagueBreakEvents";
import { LEAGUE_BREAK_LEDGER, type LeagueBreakLedgerEntry } from "./leagueBreakLedger";
import type { Category, Division, DivisionHistoryFile, GameSummary, PlayerGameLog, TeamGameLog } from "../../shared/types";
import { teamDivisionForSeason } from "../../scripts/lib/divisions";
import { isWeekdayGame, isWeekendGame } from "./japaneseHolidays";
import {
  buildRecordsBeforeGame,
  matchesOpponentSeasonWinRate,
  matchesOpponentWinRateTier,
  MIN_GAMES_FOR_OPPONENT_WIN_RATE,
  type OpponentRecords,
  type OpponentSeasonTier,
  type RecordBeforeGame,
} from "./opponentStrength";

// 試合時点の勝率の計算は opponentStrength.ts に移した（設計書450章）。前からの読み込み先のまま使えるよう、ここからも出す
export { buildRecordsBeforeGame, matchesOpponentWinRateTier, MIN_GAMES_FOR_OPPONENT_WIN_RATE, type OpponentRecords, type RecordBeforeGame };

/**
 * 「試合の範囲」を決める軸。互いに排他（同時に2つは選べない）。前半戦/後半戦は
 * dateRangeの特殊値（境界日と一致するstart/end）として表現する（SituationalFilterPickerの
 * active判定・describeSituationalFilter参照）
 */
export type SituationalRange =
  | { kind: "all" }
  | { kind: "recent"; n: number }
  | { kind: "dateRange"; start: string; end: string }
  // 前半戦・後半戦（561章）。何試合目かはチームごとに違うので日付では持てない。判定には opponentRecords.halves と自チームが要る
  // byGame は、自チームIDを引けない画面（図解・条件別順位表）が絞る直前に添える対応表（SeasonHalves.bySide）。URL には書かない
  | { kind: "half"; half: HalfNo; byGame?: ReadonlyMap<string, HalfNo> };

/**
 * 2026-08-29、SituationalFilterPickerの複数選択（AND条件）対応に伴い追加。rangeとは独立に
 * ON/OFFでき、選択した軸すべてがANDで絞り込まれる（ショットチャート専用フィルタ
 * ShotChartGameFiltersと全く同じ考え方・同じ判定ロジックを共有する。DESIGN.md参照）
 */
export interface SituationalAndFilters {
  result?: "win" | "loss";
  homeAway?: "home" | "away";
  /**
   * 対戦相手の地区（scripts/lib/divisions.tsの東西マスタを使用。DESIGN.md参照）。
   * "same" = 自チームと同じ地区の相手、"other" = 自チームと異なる地区の相手（3地区制シーズンでは
   * 所属地区以外の2地区をまとめる）。same/otherは自チームの地区が必要なため、呼び出し側が
   * OwnTeamResolverを渡さないと該当試合0件になる
   */
  division?: Division | "same" | "other";
  /**
   * 自チームの地区（複数選択はいずれかに当てはまればよい（OR）。その試合の自チームの、そのシーズンの地区。data/division-history.json。DESIGN.md 213章）。上の対戦相手の地区（division）とは別の条件。
   * シーズンの途中で所属が変わった選手は、試合ごとに自チームで判定する。自チームの地区が分からない試合（履歴に無いシーズン・クラブ、
   * OwnTeamResolver が無い）はどの地区にも該当しない。ランキング（シーズン成績）だけが画面に出す
   */
  ownDivisions?: Division[];
  /** 1〜12（開催月）の複数選択。選んだ月のいずれかに該当すればよい（OR）。空配列・未指定は絞り込みなし */
  months?: number[];
  /** 年明け（1月）を境にした前後半。B.LEAGUEのシーズンは10月開幕〜翌年5,6月終幕のため、
   * 7〜12月を「年明け前」、1〜6月を「年明け後」とする */
  newYear?: "before" | "after";
  /** 土日祝を除く曜日に開催された試合 */
  weekday?: boolean;
  /** 土曜・日曜・祝日に開催された試合（weekdayの逆。振替休日・国民の休日を含む）。
   * weekdayとは排他（UI側で片方を選ぶともう片方を外す） */
  weekend?: boolean;
  /**
   * 対戦相手の「その試合時点までの」レギュラーシーズン勝率による絞り込み。3段階は独立した
   * 閾値ボタン（5割以上と6割以上は重複しうる）。相手の消化試合数がMIN_GAMES_FOR_OPPONENT_WIN_RATE
   * 未満の対戦はどの区分にも該当しない扱いにする（シーズン序盤の1〜数試合だけの勝率は
   * 0%/100%に振れやすく、対戦相手として意味のある強さの指標にならないため。DESIGN.md参照）
   */
  opponentWinRate?: "under50" | "atLeast50" | "atLeast60";
  /**
   * 対戦相手の「最新勝率」（teams.json の勝敗。チーム詳細の概要の「対戦相手の強さ」と同じ）による絞り込み（設計書450章）。
   * opponentWinRate（試合時点の勝率）とは同じ選択欄の中の別の選択肢で、どちらか一方だけを選ぶ。判定には opponentRecords.latestWinRates が要る
   */
  opponentLatestWinRate?: OpponentSeasonTier;
  /**
   * 試合中の点差（試合ログの maxLead・maxDeficit。延長戦を含む。DESIGN.md 150章）。1つだけ選ぶ。同じ試合がリードとビハインドの
   * 両方の条件を満たすことはある。値が無い試合（プレーバイプレーが無い試合）はどの条件にも該当しない
   */
  margin?: MarginCondition;
}

export type MarginCondition = "lead10" | "lead20" | "trail10" | "trail20" | "close";

export const MARGIN_CONDITION_LABELS: Record<MarginCondition, string> = {
  lead10: "10点以上リードした",
  lead20: "20点以上リードした",
  trail10: "10点以上ビハインドした",
  trail20: "20点以上ビハインドした",
  close: "一度も10点差が開かなかった",
};

/** 試合中の点差の条件に該当するか（close は両チームとも最大リードが9点以下） */
export function matchesMargin(g: { maxLead?: number; maxDeficit?: number }, condition: MarginCondition): boolean {
  if (g.maxLead === undefined || g.maxDeficit === undefined) return false;
  switch (condition) {
    case "lead10":
      return g.maxLead >= 10;
    case "lead20":
      return g.maxLead >= 20;
    case "trail10":
      return g.maxDeficit >= 10;
    case "trail20":
      return g.maxDeficit >= 20;
    case "close":
      return g.maxLead <= 9 && g.maxDeficit <= 9;
  }
}

/**
 * range（直近N試合・期間指定等、互いに排他）と、それとは独立にAND合成できる
 * SituationalAndFilters（勝敗・会場・地区・月別・年明け前後・平日開催・対勝率別）を組み合わせた
 * シチュエーション別フィルタ。includePlayoffsはさらに独立した軸として、プレーオフを合算するかどうかを
 * 持つ。デフォルト（未指定/false）はレギュラーシーズンのみ。teams.json/players.jsonの season 集計と
 * 同じ既定に揃える（2026-08-16、選手個人スタッツが60試合超になる集計バグの修正で導入）
 */
export type SituationalFilter = SituationalAndFilters & {
  range: SituationalRange;
  includePlayoffs?: boolean;
};

export const RECENT_N_OPTIONS = [5, 10, 20] as const;

export interface SeasonHalfBoundary {
  firstHalfEnd: string;
  secondHalfStart: string;
}

/**
 * シーズンの試合日程（games-summary.json、レギュラーシーズンのみ対象）を日付昇順・試合数ベースで
 * ちょうど半分に分割し、既存の「期間指定」フィルタ（dateRange）にそのまま渡せる境界日
 * （前半戦の最終日・後半戦の初日）を返す。プレーオフはこの前半/後半とは独立した軸
 * （includePlayoffsトグル）のため中央値の算出対象から除く。
 * 1日に複数カードが組まれることがあるため、中央値そのものの日付ではなく、その日付が属する
 * 前後の「試合が行われた日」を境界にする（同じ日の試合が前半/後半に分かれてしまわないようにする）。
 */
export function computeSeasonHalfBoundary(games: GameSummary[]): SeasonHalfBoundary | null {
  const regularDates = games
    .filter((g) => g.gameType === "regular")
    .map((g) => g.date)
    .sort();
  if (regularDates.length === 0) return null;

  const splitDate = regularDates[Math.floor(regularDates.length / 2)]!;
  const uniqueDates = [...new Set(regularDates)].sort();
  const splitIdx = uniqueDates.indexOf(splitDate);
  const firstHalfEnd = splitIdx > 0 ? uniqueDates[splitIdx - 1]! : splitDate;

  return { firstHalfEnd, secondHalfStart: splitDate };
}

export function isDefaultFilter(filter: SituationalFilter): boolean {
  return (
    filter.range.kind === "all" &&
    !filter.includePlayoffs &&
    !filter.result &&
    !filter.homeAway &&
    !filter.division &&
    !filter.ownDivisions?.length &&
    !filter.months?.length &&
    !filter.newYear &&
    !filter.weekday &&
    !filter.weekend &&
    !filter.opponentWinRate &&
    !filter.opponentLatestWinRate &&
    !filter.margin
  );
}

export interface GameTeamInfo {
  teamId: string;
  teamName: string;
}

/**
 * PlayerGameLog/TeamGameLogには自チームのteamId/teamNameが無いため（scheduleKey・opponentTeamId・
 * isHomeのみ）、同じシーズンのgames-summary.json（homeTeamId/awayTeamId）とisHomeを突き合わせて
 * 動的に導出する。scheduleKeyをキーにhome/away両チーム情報を持ち、呼び出し側でisHomeに応じて
 * resolveOwnTeam()で選ぶ（シーズン内移籍で選手ごとに所属チームが変わりうる箇所で使う。DESIGN.md参照）
 */
export function buildGameTeamsByScheduleKey(
  games: GameSummary[],
): Map<string, { home: GameTeamInfo; away: GameTeamInfo }> {
  const map = new Map<string, { home: GameTeamInfo; away: GameTeamInfo }>();
  for (const g of games) {
    map.set(g.scheduleKey, {
      home: { teamId: g.homeTeamId, teamName: g.homeTeamName },
      away: { teamId: g.awayTeamId, teamName: g.awayTeamName },
    });
  }
  return map;
}

/** buildGameTeamsByScheduleKey()の結果とisHomeから、その1試合における自チームを解決する */
export function resolveOwnTeam(
  log: { scheduleKey: string; isHome: boolean },
  gameTeams: Map<string, { home: GameTeamInfo; away: GameTeamInfo }>,
): GameTeamInfo | null {
  const entry = gameTeams.get(log.scheduleKey);
  if (!entry) return null;
  return log.isHome ? entry.home : entry.away;
}

/** 選手の試合ログ用のOwnTeamResolver。games-summary由来のマップから試合ごとの自チームを引く */
export function ownTeamResolverFromGames(
  gameTeams: Map<string, { home: GameTeamInfo; away: GameTeamInfo }> | undefined,
): OwnTeamResolver | undefined {
  if (!gameTeams) return undefined;
  return (g) => resolveOwnTeam(g, gameTeams)?.teamId;
}

/**
 * 対戦相手の「その試合時点までの」勝率の単純平均（＝加重平均勝率。48-5章で「直近成績」タブに
 * 導入した算出方式をそのまま切り出した共通ヘルパー。PlayersListPage/TeamsListPageの
 * 「直近成績」タブ・個人/チーム詳細ページの「シチュエーション別成績」いずれからも同じ
 * buildRecordsBeforeGame()の結果を再利用する）。消化試合数が0の対戦（シーズン序盤の初戦等）は
 * 除外する。算出対象の試合が1件も無ければundefined（表示側は「-」にする）
 */
export function computeOpponentWinPctAvg<T extends { scheduleKey: string; opponentTeamId: string }>(
  games: T[],
  opponentRecords: Map<string, Map<string, RecordBeforeGame>> | undefined,
): number | undefined {
  const oppWinPcts = games.flatMap((g) => {
    const rec = opponentRecords?.get(g.scheduleKey)?.get(g.opponentTeamId);
    if (!rec || rec.wins + rec.losses === 0) return [];
    return [safeDiv(rec.wins, rec.wins + rec.losses)];
  });
  return oppWinPcts.length > 0 ? safeDiv(oppWinPcts.reduce((s, v) => s + v, 0), oppWinPcts.length) : undefined;
}

/** 連戦の何試合目か。"GAME1"（1試合目）、"GAME2"（2試合目）、3試合以上続くときは "GAME3"、"GAME4"…（347章） */
export type BackToBackGame = `GAME${number}`;

function daysBetweenDates(d1: string, d2: string): number {
  return (new Date(d2).getTime() - new Date(d1).getTime()) / (1000 * 60 * 60 * 24);
}

/**
 * 連戦の判定（347章）。連戦＝「同じ相手と、中1日以内（連日＝1日差、中1日空き＝2日差）に続けて行った試合」。
 * シーズンの試合日程（games-summary.json、`gameEndedFlg`の試合のみ。レギュラー／プレーオフとも）から、
 * チームごとに日付順（同日は scheduleKey 順）に並べ、直前の自チームの試合が「同じ相手」かつ「2日差以内」なら
 * 同じ連戦の続きとする。相手が違う試合を間にはさんだり、中2日以上空いたりしたら、そこで連戦は区切る
 * （プレーオフの一続きの途中に中2日以上空くと、その前後は別の連戦として1から数え直す）。
 * 連戦の1試合目が GAME1、2試合目が GAME2、3試合以上続けば GAME3、GAME4…。1試合だけで終わる試合は連戦に数えない。
 * Map<scheduleKey, Map<teamId, BackToBackGame>>（1試合につき対戦した2チーム分。同じ相手との連戦なので両チームで同じ番号になる）
 */
export function buildBackToBackStatus(games: GameSummary[]): Map<string, Map<string, BackToBackGame>> {
  const byTeam = new Map<string, GameSummary[]>();
  for (const g of games) {
    if (!g.gameEndedFlg) continue;
    for (const teamId of [g.homeTeamId, g.awayTeamId]) {
      let list = byTeam.get(teamId);
      if (!list) {
        list = [];
        byTeam.set(teamId, list);
      }
      list.push(g);
    }
  }

  const result = new Map<string, Map<string, BackToBackGame>>();
  const setStatus = (scheduleKey: string, teamId: string, n: number) => {
    let m = result.get(scheduleKey);
    if (!m) {
      m = new Map();
      result.set(scheduleKey, m);
    }
    m.set(teamId, `GAME${n}`);
  };

  for (const [teamId, list] of byTeam) {
    list.sort((a, b) => a.date.localeCompare(b.date) || a.scheduleKey.localeCompare(b.scheduleKey));
    const opponentOf = (g: GameSummary) => (g.homeTeamId === teamId ? g.awayTeamId : g.homeTeamId);
    const continues = (prev: GameSummary | undefined, game: GameSummary) =>
      prev !== undefined && opponentOf(prev) === opponentOf(game) && daysBetweenDates(prev.date, game.date) <= 2;
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      const game = list[i]!;
      n = continues(list[i - 1], game) ? n + 1 : 1;
      const next = list[i + 1];
      if (n > 1 || (next !== undefined && continues(game, next))) setStatus(game.scheduleKey, teamId, n);
    }
  }
  return result;
}

/** 連戦の行・ボタンに出す番号の一覧。GAME1・GAME2は常に出し、GAME3以降は実際に当てはまる試合があるときだけ足す */
export function backToBackGameLabels(
  status: Map<string, Map<string, BackToBackGame>> | undefined,
  scheduleKeys?: ReadonlySet<string>,
): BackToBackGame[] {
  let max = 2;
  if (status) {
    for (const [key, byTeam] of status) {
      if (scheduleKeys && !scheduleKeys.has(key)) continue;
      for (const v of byTeam.values()) max = Math.max(max, Number(v.slice(4)));
    }
  }
  return Array.from({ length: max }, (_, i) => `GAME${i + 1}` as BackToBackGame);
}

/** 「バイウィーク」判定の間隔基準（日）。個別チームの試合間隔ではなく、リーグ全体で試合が
 * 1つも行われない期間（オールスターウィーク・FIBAウィンドウ等）を検出する基準。
 * B.LEAGUEの通常の試合間隔より明確に長い、10日以上の空白期間を「バイウィーク」とみなす
 * （条件別順位表タブ、2026-09。連戦GAME1/GAME2判定buildBackToBackStatusとは異なり、
 * 対象は特定のチームの試合間隔ではなくリーグ全体の試合実施日） */
export const BIWEEK_GAP_DAYS = 10;

export interface BiweekGap {
  /** ギャップ直前の最終試合実施日 */
  before: string;
  /** ギャップ明けの最初の試合実施日 */
  after: string;
}

/**
 * リーグ全体（games-summary.json、gameEndedFlgの試合のみ、レギュラー/プレーオフとも対象）で
 * 試合が実施された日をすべて集め、連続する試合実施日の間隔がBIWEEK_GAP_DAYS以上空いている
 * 箇所（＝バイウィーク）を、シーズンを通した日付順に全て検出する。1シーズンに複数回
 * （オールスターウィーク・年末年始・FIBAウィンドウ等）検出されることが多い
 * （順位表ページのワイルドカードグラフの表示開始基準としても使用。DESIGN.md参照）
 */
export function findBiweekGaps(games: GameSummary[], scheduledDates: readonly string[] = []): BiweekGap[] {
  const played = games.filter((g) => g.gameEndedFlg);
  // scheduledDates: これからの試合（取り込み済みの予定の試合）の日付。渡すと、今季の最後の区間も次のバイウィークで区切れる（設計書520章）。
  // 終わった季は予定の試合が無いので、区切りは変わらない
  const dates = [...new Set([...played.map((g) => g.date), ...scheduledDates])].sort();

  const gaps: BiweekGap[] = [];
  for (let i = 0; i < dates.length - 1; i++) {
    const d1 = dates[i]!;
    const d2 = dates[i + 1]!;
    if (daysBetweenDates(d1, d2) < BIWEEK_GAP_DAYS) continue;
    gaps.push({ before: d1, after: d2 });
  }
  return gaps;
}

export interface BiweekPeriod {
  /** 表示用ラベル（例:「開幕〜11月バイウィーク前」「11月バイウィーク以降〜2月バイウィーク前」。同じ休みは前後とも休みが始まった月で呼ぶ） */
  label: string;
  /** この区間に含まれる最初の日付（含む）。nullはシーズン開幕から（下限なし） */
  start: string | null;
  /** この区間に含まれる最後の日付（含む）。nullはシーズン終了まで（上限なし） */
  end: string | null;
  /** 天皇杯・オールスター・EASL の区切りをまたぐ区間（前後の本来のバイウィークで区切った区間）。ほかの区間と重なる（設計書523章） */
  spansBreak?: boolean;
  /**
   * 区間の番号（重ならない区間を時系列に 0, 1, …、続けてまたぐ区間を時系列に）。シチュエーション別の行のキー（p0…）・条件別順位表のキー（biweek-0…）に使う。
   * 並び（配列の順）は時期の順で、またぐ区間はまたいでいる最後の区間のすぐ後ろ（設計書533章）。番号は並びを変える前のままなので、前に保存した URL も同じ区間を指す
   */
  no?: number;
}

/** 区間のキーに使う番号（no の無い古い形はその並びの位置） */
export function biweekPeriodNo(period: BiweekPeriod, index: number): number {
  return period.no ?? index;
}

/**
 * 休みが始まった月（1〜12）。休みの始まり＝休みの前の最後の試合日の翌日（設計書535章）。
 * 同じ休みは、前の区間（「〜◯月バイウィーク前」）でも後ろの区間（「◯月バイウィーク以降〜」）でもこの月で呼ぶ
 */
export function breakStartMonth(gap: BiweekGap): number {
  const [y, m, d] = gap.before.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + 1)).getUTCMonth() + 1;
}

/**
 * リーグ全体のバイウィーク（findBiweekGaps、10日以上の試合空白期間）で区切った、シーズンを
 * 通した連続区間の一覧を返す。検出されたギャップの数がNなら、ギャップとギャップの間・
 * シーズン開幕直後・シーズン最終盤を合わせてN+1区間になる（例: ギャップ2件＝「開幕〜
 * 1つ目のバイウィーク前」「1つ目のバイウィーク明け〜2つ目のバイウィーク前」「2つ目の
 * バイウィーク明け〜」の3区間）。単純な「バイウィーク前/明け」の2分割
 * （旧buildBiweekStatus）とは異なり、シーズン全体をこの区間のいずれか1つに必ず分類する
 * 網羅的なパーティションになる。ギャップが1件も検出できないシーズンは空配列を返す
 * （区分自体を作らない。条件別順位表タブ参照）
 */
export function buildBiweekPeriods(
  games: GameSummary[],
  scheduledDates: readonly string[] = [],
  breakEvents: readonly LeagueBreakEvent[] = LEAGUE_BREAK_EVENTS,
  breakLedger: readonly LeagueBreakLedgerEntry[] = LEAGUE_BREAK_LEDGER,
): BiweekPeriod[] {
  const gaps = findBiweekGaps(games, scheduledDates);
  if (gaps.length === 0) return [];

  // 空白に天皇杯・オールスター・EASL（台帳を含む）が入っている区切りは、本来のバイウィーク（代表活動の期間）でないので呼び名で分ける（設計書523章）
  const kinds = gaps.map((g) => breakKindInGap(g.before, g.after, breakEvents, breakLedger));
  // 呼び名は休みごとに1つ（本来のバイウィークは休みが始まった月。前の区間でも後ろの区間でも同じ名前。設計書535章）
  const breakName = (k: number) => (kinds[k] ? LEAGUE_BREAK_LABELS[kinds[k]!] : `${breakStartMonth(gaps[k]!)}月バイウィーク`);
  const labelOf = (from: number | null, to: number | null) =>
    from === null ? `開幕〜${breakName(to!)}前` : to === null ? `${breakName(from)}以降〜` : `${breakName(from)}以降〜${breakName(to)}前`;

  const periods: BiweekPeriod[] = [];
  for (let i = 0; i <= gaps.length; i++) {
    const start = i === 0 ? null : gaps[i - 1]!.after;
    const end = i === gaps.length ? null : gaps[i]!.before;
    periods.push({ label: labelOf(i === 0 ? null : i - 1, i === gaps.length ? null : i), start, end, no: i });
  }
  /** またぐ区間を、またいでいる最後の区間（終わりが同じ区間）のすぐ後ろに置くための位置。重ならない区間の番号 */
  const lastCovered = new Map<BiweekPeriod, number>();

  // 天皇杯・オールスター・EASL の区切りをまたぐ区間（前後の本来のバイウィーク〔または開幕・シーズン終わり〕で区切る）。重ならない区間の後ろに時系列で足す。
  // 本来のバイウィークが1つも無い季や、またぐ区間がレギュラーシーズンの全試合を含む季（旧B2 の、レギュラーシーズンとプレーオフの間の空白だけが残る季など）は、
  // またぐ区間がシーズン全体と同じになるので足さない
  const regularDates = [...games.filter((g) => g.gameType !== "playoff").map((g) => g.date), ...scheduledDates];
  const realIdx = kinds.flatMap((k, idx) => (k ? [] : [idx]));
  if (realIdx.length > 0 && realIdx.length < gaps.length) {
    const bounds: (number | null)[] = [null, ...realIdx, null];
    for (let b = 0; b < bounds.length - 1; b++) {
      const from = bounds[b]!;
      const to = bounds[b + 1]!;
      const lo = from === null ? 0 : from + 1;
      const hi = to === null ? gaps.length : to;
      if (!kinds.slice(lo, hi).some((k) => k)) continue;
      const span: BiweekPeriod = {
        label: labelOf(from, to),
        start: from === null ? null : gaps[from]!.after,
        end: to === null ? null : gaps[to]!.before,
        spansBreak: true,
      };
      if (regularDates.every((date) => matchesBiweekPeriod({ date }, span))) continue;
      span.no = periods.length;
      lastCovered.set(span, hi);
      periods.push(span);
    }
  }
  // 並びは時期の順。またぐ区間は、それがまたいでいる区間のうち最後の区間（重ならない区間の hi 番目）のすぐ後ろ（設計書533章）
  const plain = periods.filter((p) => !p.spansBreak);
  const ordered: BiweekPeriod[] = [];
  plain.forEach((p, i) => {
    ordered.push(p);
    for (const span of periods) if (span.spansBreak && lastCovered.get(span) === i) ordered.push(span);
  });
  return ordered;
}

/** その試合の日付が、指定したバイウィーク区間（buildBiweekPeriods）に含まれるか */
export function matchesBiweekPeriod<T extends { date: string }>(g: T, period: BiweekPeriod): boolean {
  if (period.start !== null && g.date < period.start) return false;
  if (period.end !== null && g.date > period.end) return false;
  return true;
}

/**
 * 検出された全バイウィークギャップのうち、直前の試合実施日（before）が2月であるものを返す
 * （順位表ページのワイルドカードグラフの表示開始基準用）。B.PREMIER全10シーズン
 * （2016-17〜2025-26）を検証した結果、いずれのシーズンも例外なくちょうど1件見つかることを
 * 確認済み（DESIGN.md参照）。万一見つからない場合はnullを返し、呼び出し側で
 * グレースフルデグラデーションする
 */
export function findFebruaryBiweekGap(games: GameSummary[]): BiweekGap | null {
  const gaps = findBiweekGaps(games);
  return gaps.find((g) => Number(g.before.slice(5, 7)) === 2) ?? null;
}

/**
 * 自チームのteamIdを試合ログから解決する関数。チームの試合ログなら常にそのチーム、選手の試合ログなら
 * scheduleKeyとisHomeからresolveOwnTeam()で引く（シーズン内移籍で試合ごとに所属チームが変わりうる）
 */
export type OwnTeamResolver = (g: { scheduleKey: string; isHome: boolean }) => string | undefined;

/**
 * 対戦相手の地区が一致するか（data/division-history.json、シーズン対応版マスタを使用。
 * DESIGN.md参照。2026-08-29、2026-27シーズン基準の単一スナップショットだった旧実装から
 * シーズン対応版に置き換えた）。historyが未取得（undefined）の場合は判定不能として常にfalse。
 * "same"/"other"は自チームの地区との比較で、自チームか相手のどちらかの地区が不明なら
 * どちらにも該当しない（判定不能を「他地区」に含めない）
 */
export function matchesDivision<T extends { opponentTeamId: string; scheduleKey?: string; isHome?: boolean }>(
  g: T,
  division: "same" | "other" | Division,
  history: DivisionHistoryFile | null | undefined,
  season: string,
  category: Category = "premier",
  ownTeamOf?: OwnTeamResolver,
): boolean {
  const opponent = teamDivisionForSeason(history, g.opponentTeamId, season, category);
  if (division !== "same" && division !== "other") return opponent === division;
  const ownTeamId = ownTeamOf?.({ scheduleKey: g.scheduleKey ?? "", isHome: g.isHome ?? false });
  if (!ownTeamId) return false;
  const own = teamDivisionForSeason(history, ownTeamId, season, category);
  if (!own || !opponent) return false;
  return division === "same" ? own === opponent : own !== opponent;
}

/**
 * 自チームの地区が一致するか（その試合の自チーム。ownTeamOf で引く）。履歴・自チームが分からなければ false
 */
export function matchesOwnDivision<T extends { scheduleKey?: string; isHome?: boolean }>(
  g: T,
  division: Division,
  history: DivisionHistoryFile | null | undefined,
  season: string,
  category: Category = "premier",
  ownTeamOf?: OwnTeamResolver,
): boolean {
  const ownTeamId = ownTeamOf?.({ scheduleKey: g.scheduleKey ?? "", isHome: g.isHome ?? false });
  if (!ownTeamId) return false;
  return teamDivisionForSeason(history, ownTeamId, season, category) === division;
}

/** 開催月（1〜12）が一致するか */
export function matchesMonth<T extends { date: string }>(g: T, month: number): boolean {
  return Number(g.date.slice(5, 7)) === month;
}

/** 年明け前（7〜12月）/年明け後（1〜6月）のどちらか */
export function matchesNewYearHalf<T extends { date: string }>(g: T, half: "before" | "after"): boolean {
  const month = Number(g.date.slice(5, 7));
  return half === "before" ? month >= 7 : month <= 6;
}

/**
 * SituationalAndFilters（勝敗・会場・地区・月別・年明け前後・平日開催・対勝率別）を全てAND合成で
 * 判定する共通マッチャー。SituationalFilterPicker（filterGameLogs経由）・ShotChartFilterPicker
 * （matchesShotChartGameFilters経由）の両方から呼ばれる、複数選択フィルタの唯一の判定ロジック
 * （2026-08-29、SituationalFilterPicker側もこの判定を共有する形に統合した。DESIGN.md参照）
 */
export function matchesSituationalAndFilters<
  T extends {
    date: string;
    win: boolean;
    isHome: boolean;
    opponentTeamId: string;
    scheduleKey: string;
    maxLead?: number;
    maxDeficit?: number;
  },
>(
  g: T,
  filters: SituationalAndFilters,
  opponentRecords?: OpponentRecords,
  divisionHistory?: DivisionHistoryFile | null,
  season?: string,
  ownTeamOf?: OwnTeamResolver,
  league: Category = "premier",
): boolean {
  if (filters.result === "win" && !g.win) return false;
  if (filters.result === "loss" && g.win) return false;
  if (filters.homeAway === "home" && !g.isHome) return false;
  if (filters.homeAway === "away" && g.isHome) return false;
  if (filters.division && (!season || !matchesDivision(g, filters.division, divisionHistory, season, league, ownTeamOf))) return false;
  if (filters.ownDivisions?.length && (!season || !filters.ownDivisions.some((d) => matchesOwnDivision(g, d, divisionHistory, season, league, ownTeamOf)))) return false;
  if (filters.months?.length && !filters.months.some((m) => matchesMonth(g, m))) return false;
  if (filters.newYear && !matchesNewYearHalf(g, filters.newYear)) return false;
  if (filters.weekday && !isWeekdayGame(g.date)) return false;
  if (filters.weekend && !isWeekendGame(g.date)) return false;
  if (filters.opponentWinRate && !matchesOpponentWinRateTier(g, filters.opponentWinRate, opponentRecords)) return false;
  if (filters.opponentLatestWinRate && !matchesOpponentSeasonWinRate(g.opponentTeamId, filters.opponentLatestWinRate, opponentRecords?.latestWinRates ?? new Map())) return false;
  if (filters.margin && !matchesMargin(g, filters.margin)) return false;
  return true;
}

/**
 * ショットチャート用の複数選択フィルタ（AND合成）。軸のON/OFF判定自体は
 * matchesSituationalAndFilters()にそのまま委譲し（SituationalFilterPickerと共通）、
 * ショットチャート固有の「シーズン内移籍時のチーム別絞り込み（ownTeamId）」だけをここで追加する
 */
export interface ShotChartGameFilters extends SituationalAndFilters {
  /** シーズン内移籍対応: 試合ログから動的に導出した所属チーム（resolveOwnTeam参照）で絞り込む。
   * 未選択（undefined）なら全チーム合算（従来通り） */
  ownTeamId?: string;
}

export function matchesShotChartGameFilters<
  T extends {
    date: string;
    win: boolean;
    isHome: boolean;
    opponentTeamId: string;
    scheduleKey: string;
  },
>(
  g: T,
  filters: ShotChartGameFilters,
  opponentRecords?: OpponentRecords,
  ownTeamByScheduleKey?: Map<string, GameTeamInfo>,
  divisionHistory?: DivisionHistoryFile | null,
  season?: string,
  league: Category = "premier",
): boolean {
  // 同地区/他地区の判定に使う自チームは、シーズン内移籍対応で導出済みの所属チーム（ownTeamByScheduleKey）から引く
  const ownTeamOf: OwnTeamResolver | undefined = ownTeamByScheduleKey
    ? (log) => ownTeamByScheduleKey.get(log.scheduleKey)?.teamId
    : undefined;
  if (!matchesSituationalAndFilters(g, filters, opponentRecords, divisionHistory, season, ownTeamOf, league)) return false;
  if (filters.ownTeamId && ownTeamByScheduleKey?.get(g.scheduleKey)?.teamId !== filters.ownTeamId) return false;
  return true;
}

/** filter.rangeによる「試合の範囲」の絞り込み（前半戦/後半戦を含む3種、互いに排他） */
export function applySituationalRange<T extends { date: string }>(games: T[], range: SituationalRange, halfOf?: (g: T) => HalfNo | undefined): T[] {
  switch (range.kind) {
    case "half": {
      const byGame = range.byGame;
      const of = halfOf ?? (byGame && ((g: T) => {
        const { scheduleKey, isHome } = g as unknown as { scheduleKey: string; isHome: boolean };
        return byGame.get(`${scheduleKey}|${isHome}`);
      }));
      return of ? games.filter((g) => of(g) === range.half) : [];
    }
    case "all":
      return games;
    case "recent":
      return games.slice(Math.max(0, games.length - range.n));
    case "dateRange":
      return games.filter((g) => (!range.start || g.date >= range.start) && (!range.end || g.date <= range.end));
  }
}

/**
 * 試合ログ（日付昇順ソート済み前提）をフィルタ条件で絞り込む。
 * DNP（出場0分）の試合は「出場した試合」の集計対象から除く（players.json/teams.jsonの
 * season集計と同じ基準。含めるとcomputePlayerSituationalStats等のgamesPlayedが
 * 実際の出場試合数より多くカウントされてしまう）。
 * filter.rangeで「試合の範囲」を絞り込んだ後、matchesSituationalAndFilters()でAND条件の
 * 各軸（勝敗・会場・地区・月別・年明け前後・平日開催・対勝率別）を絞り込む
 * （2026-08-29、複数選択対応。DESIGN.md参照）。
 * opponentRecordsは「対勝率別」フィルタでのみ使う（buildRecordsBeforeGame()の結果。
 * 未指定の場合、この軸を選んでいても該当試合0件として扱う）。
 * divisionHistory・seasonは「地区」フィルタでのみ使う（data/division-history.json、
 * シーズン対応版マスタ。fetchDivisionHistory()の結果とその試合ログのシーズンを渡す。
 * seasonが未指定の場合、この軸を選んでいても該当試合0件として扱う）
 */
export function filterGameLogs<
  T extends {
    date: string;
    win: boolean;
    gameType: "regular" | "playoff";
    min: number;
    isHome: boolean;
    opponentTeamId: string;
    scheduleKey: string;
  },
>(
  logs: T[],
  filter: SituationalFilter,
  opponentRecords?: OpponentRecords,
  divisionHistory?: DivisionHistoryFile | null,
  season?: string,
  ownTeamOf?: OwnTeamResolver,
  league: Category = "premier",
): T[] {
  const played = logs.filter((g) => g.min > 0);
  const scoped = filter.includePlayoffs ? played : played.filter((g) => g.gameType === "regular");
  const halves = opponentRecords?.halves;
  const ranged = applySituationalRange(scoped, filter.range, halves && ownTeamOf
    ? (g) => {
        const teamId = ownTeamOf(g);
        return teamId ? halfOfTeamGame(halves, teamId, g.scheduleKey) : undefined;
      }
    : undefined);
  return ranged.filter((g) => matchesSituationalAndFilters(g, filter, opponentRecords, divisionHistory, season, ownTeamOf, league));
}

export interface TeamSituationalStats {
  gamesPlayed: number;
  perGame: {
    pts: number;
    oppPts: number;
    net: number;
    reb: number;
    oppReb: number;
    ast: number;
    oppAst: number;
    stl: number;
    oppStl: number;
    blk: number;
    oppBlk: number;
    tov: number;
    oppTov: number;
  };
  shooting: {
    fgPct: number;
    oppFgPct: number;
    tpPct: number;
    oppTpPct: number;
    ftPct: number;
    oppFtPct: number;
    efgPct: number;
    oppEfgPct: number;
    tsPct: number;
    oppTsPct: number;
  };
  advanced: {
    pace: number;
    offRtg: number;
    defRtg: number;
    netRtg: number;
  };
}

export function computeTeamSituationalStats(logs: TeamGameLog[]): TeamSituationalStats | null {
  if (logs.length === 0) return null;
  const gp = logs.length;

  const totals = logs.reduce(
    (acc, g) => ({
      teamScore: acc.teamScore + g.teamScore,
      opponentScore: acc.opponentScore + g.opponentScore,
      reb: acc.reb + g.reb,
      ast: acc.ast + g.ast,
      stl: acc.stl + g.stl,
      blk: acc.blk + g.blk,
      tov: acc.tov + g.tov,
      fgm: acc.fgm + g.fgm,
      fga: acc.fga + g.fga,
      tpm: acc.tpm + g.tpm,
      tpa: acc.tpa + g.tpa,
      ftm: acc.ftm + g.ftm,
      fta: acc.fta + g.fta,
      min: acc.min + g.min,
      poss: acc.poss + g.poss,
      oppReb: acc.oppReb + g.opponentOreb + g.opponentDreb,
      oppAst: acc.oppAst + g.opponentAst,
      oppStl: acc.oppStl + g.opponentStl,
      oppBlk: acc.oppBlk + g.opponentBlk,
      oppTov: acc.oppTov + g.opponentTov,
      oppFgm: acc.oppFgm + g.opponentFgm,
      oppFga: acc.oppFga + g.opponentFga,
      oppTpm: acc.oppTpm + g.opponentTpm,
      oppTpa: acc.oppTpa + g.opponentTpa,
      oppFtm: acc.oppFtm + g.opponentFtm,
      oppFta: acc.oppFta + g.opponentFta,
    }),
    {
      teamScore: 0,
      opponentScore: 0,
      reb: 0,
      ast: 0,
      stl: 0,
      blk: 0,
      tov: 0,
      fgm: 0,
      fga: 0,
      tpm: 0,
      tpa: 0,
      ftm: 0,
      fta: 0,
      min: 0,
      poss: 0,
      oppReb: 0,
      oppAst: 0,
      oppStl: 0,
      oppBlk: 0,
      oppTov: 0,
      oppFgm: 0,
      oppFga: 0,
      oppTpm: 0,
      oppTpa: 0,
      oppFtm: 0,
      oppFta: 0,
    },
  );

  const offRtg = offensiveRating(totals.teamScore, totals.poss);
  const defRtg = offensiveRating(totals.opponentScore, totals.poss);

  return {
    gamesPlayed: gp,
    perGame: {
      pts: totals.teamScore / gp,
      oppPts: totals.opponentScore / gp,
      net: (totals.teamScore - totals.opponentScore) / gp,
      reb: totals.reb / gp,
      oppReb: totals.oppReb / gp,
      ast: totals.ast / gp,
      oppAst: totals.oppAst / gp,
      stl: totals.stl / gp,
      oppStl: totals.oppStl / gp,
      blk: totals.blk / gp,
      oppBlk: totals.oppBlk / gp,
      tov: totals.tov / gp,
      oppTov: totals.oppTov / gp,
    },
    shooting: {
      fgPct: safeDiv(totals.fgm, totals.fga),
      oppFgPct: safeDiv(totals.oppFgm, totals.oppFga),
      tpPct: safeDiv(totals.tpm, totals.tpa),
      oppTpPct: safeDiv(totals.oppTpm, totals.oppTpa),
      ftPct: safeDiv(totals.ftm, totals.fta),
      oppFtPct: safeDiv(totals.oppFtm, totals.oppFta),
      efgPct: efgPct(totals.fgm, totals.tpm, totals.fga),
      oppEfgPct: efgPct(totals.oppFgm, totals.oppTpm, totals.oppFga),
      tsPct: tsPct(totals.teamScore, totals.fga, totals.fta),
      oppTsPct: tsPct(totals.opponentScore, totals.oppFga, totals.oppFta),
    },
    advanced: {
      pace: pace(totals.poss, totals.min),
      offRtg,
      defRtg,
      netRtg: offRtg - defRtg,
    },
  };
}

export interface PlayerSituationalStats {
  gamesPlayed: number;
  perGame: {
    min: number;
    pts: number;
    reb: number;
    ast: number;
    stl: number;
    blk: number;
    tov: number;
    plusMinus: number;
  };
  shooting: {
    fgPct: number;
    /** 2P%。(FGM-3PM)/(FGA-3PA)。2026-09、ランキングページの選手版から利用するため追加 */
    twoPct: number;
    tpPct: number;
    ftPct: number;
    efgPct: number;
    tsPct: number;
  };
}

export function computePlayerSituationalStats(logs: PlayerGameLog[]): PlayerSituationalStats | null {
  if (logs.length === 0) return null;
  const gp = logs.length;

  const totals = logs.reduce(
    (acc, g) => ({
      min: acc.min + g.min,
      pts: acc.pts + g.pts,
      reb: acc.reb + g.reb,
      ast: acc.ast + g.ast,
      stl: acc.stl + g.stl,
      blk: acc.blk + g.blk,
      tov: acc.tov + g.tov,
      fgm: acc.fgm + g.fgm,
      fga: acc.fga + g.fga,
      tpm: acc.tpm + g.tpm,
      tpa: acc.tpa + g.tpa,
      ftm: acc.ftm + g.ftm,
      fta: acc.fta + g.fta,
      plusMinus: acc.plusMinus + g.plusMinus,
    }),
    { min: 0, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, tov: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, plusMinus: 0 },
  );

  return {
    gamesPlayed: gp,
    perGame: {
      min: totals.min / gp,
      pts: totals.pts / gp,
      reb: totals.reb / gp,
      ast: totals.ast / gp,
      stl: totals.stl / gp,
      blk: totals.blk / gp,
      tov: totals.tov / gp,
      plusMinus: totals.plusMinus / gp,
    },
    shooting: {
      fgPct: safeDiv(totals.fgm, totals.fga),
      twoPct: safeDiv(totals.fgm - totals.tpm, totals.fga - totals.tpa),
      tpPct: safeDiv(totals.tpm, totals.tpa),
      ftPct: safeDiv(totals.ftm, totals.fta),
      efgPct: efgPct(totals.fgm, totals.tpm, totals.fga),
      tsPct: tsPct(totals.pts, totals.fga, totals.fta),
    },
  };
}
