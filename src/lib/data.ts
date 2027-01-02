// data/{season}/*.json を取得する薄いラッパー。public/data がリポジトリ直下のdata/への
// シンボリックリンクになっているため、ビルド後は dist/data 配下にそのまま含まれる。
// GitHub Pagesのサブパス配信（vite.config.tsのbase）に対応するため、BASE_URLを起点にする。
//
// 全JSONは`.json.gz`としてgzip圧縮保存されている（DESIGN.md 8-3章）。fetchJson内で
// `.gz`を付けて取得し、DecompressionStream APIでその場展開する（個人利用のフロントエンドのみが
// 読む前提のため、対応ブラウザを限定する前提でポリフィルは用意しない）。
//
// 注意: 開発サーバー（Vite dev server）は`.gz`ファイルを`Content-Encoding: gzip`付きで返し、
// ブラウザのfetch自体が透過的に展開してしまう（この場合`res.body`は既に展開済みの生JSON）。
// 一方GitHub Pages等の素の静的ホスティングはそのような透過展開をしないため、`res.body`は
// gzip圧縮されたバイト列のまま届く。`Content-Encoding`レスポンスヘッダの有無で判定し、
// 両方の環境に対応する

import { assistCountsPath, type AssistCountsFile } from "./assistCountsFile";
import { withPostseasonAwards } from "./postseasonAwards";
import { leagueSeasonList } from "./league";
import type { PlayerTtsFile } from "../../shared/playerTts";
import type { SeasonRegistrationFile } from "../../shared/registration";
import type { CurrentRosterFile } from "../../shared/types";
import type { FinalRostersFile } from "../../shared/finalRosters";
import type { PlayerGameIndexFile, TeamGameIndexFile } from "../../shared/gameIndex";
import type { MarginTimelineFile } from "../../shared/marginTimeline";
import type { AssistPairsFile } from "../../shared/assistPairs";
import type { PlayerPeriodIndexFile, TeamPeriodIndexFile } from "../../shared/periodIndex";
import type { TtsIndexFile } from "../../shared/ttsIndex";
import type { FoulsIndexFile } from "../../shared/foulsIndex";
import type { FoulPointsFile } from "../../shared/foulPoints";
import { bestLineupFileName, type BestLineupSize, type BestLineupsFile } from "../../shared/bestLineups";
import type {
  LeaguePlayerGameRecordsFile,
  LeagueRecordEntry,
  PlayerGameRecordEntry,
  PlayerGameRecordsFile,
  PeriodAveragesFile,
  Category,
  ClubHonorsFile,
  DivisionHistoryFile,
  GameSummary,
  HeadToHeadTeamRow,
  LeaguePlayerCareerTopFile,
  LeaguePlayerRankingsFile,
  LeagueTeamRankingsFile,
  PlayerAwardsFile,
  PlayerCareersFile,
  RookieEligibilityFile,
  LeagueAverageFile,
  PlayerGameLog,
  PlayerHistoryEntry,
  PlayerMasterEntry,
  PlayerPageSeasonsFile,
  PlayerSummary,
  PlayoffRaceFile,
  SeasonEntry,
  SeasonRules,
  StandingsSnapshot,
  StoredGame,
  PlayerForeignFile,
  TeamColors,
  TeamGameLog,
  TeamHistoryEntry,
  TeamLineupsFile,
  TeamStintsFile,
  TeamSummary,
  YahooGamePbp,
} from "../../shared/types";
import { withChronologicalPlayByPlays } from "../../shared/pbpOrder";
import type { ScheduleFileExtended } from "../../shared/resultOnlyGames";
import { setOpponentRun } from "./gameFlowTotals";
import { legibleAccentColor, MONO_FALLBACK_COLOR } from "./color";
import { fillUnnamedPlayers } from "./unknownPlayer";
import { applyAliasesToGame, canonicalPlayerId, sourcePlayerIds } from "./playerIdAlias";
import { TEAM_COLOR_OVERRIDES, TEAM_SUB_COLORS } from "./teamColorOverrides";
import { seasonLogoPath } from "./teamSeasonLogos";
import type { LeagueCompareFile } from "./leagueAverage";
import { playerRecordPartPath, teamRecordPartPath, type PlayerRecordPartGroup, type TeamRecordPartTable } from "./leagueRecordParts";
import { replacementGameOf } from "./replacementGames";
import { SEARCH_INDEX_FILE, type SearchIndexFile } from "./searchIndex";
import { tovBallsPath, type TovBallsFile } from "./tovBallsFile";
import { careerTotalsPath, type CareerTotalsFile } from "./careerTotalsFile";
import { playerLogsPath, type PlayerLogsFile } from "./playerLogsFile";

const dataBase = `${import.meta.env.BASE_URL}data`;

/** サイト上部の検索の一覧（公開用のビルドで作る。DESIGN.md 529章）。一度読めたら使い回す（失敗したら次に開いたときに読み直す） */
let searchIndexCache: Promise<SearchIndexFile> | null = null;
export function fetchSearchIndex(): Promise<SearchIndexFile> {
  searchIndexCache ??= fetchJson<SearchIndexFile>(`${dataBase}/${SEARCH_INDEX_FILE}`).catch((e: unknown) => {
    searchIndexCache = null;
    throw e;
  });
  return searchIndexCache;
}

/** ライブ／デッドのターンオーバーの数（公開用のビルドで作る。B.PREMIER の 2023-24 以降だけ）。読むのは src/lib/tovBalls.ts だけ */
export function fetchTovBalls(season: string): Promise<TovBallsFile> {
  return fetchJson<TovBallsFile>(`${dataBase}/${tovBallsPath(season)}`);
}

/** アシストペアの「アシスト数」（公開用のビルドで作る）。読むのは src/lib/useAssistCounts.ts だけ */
export function fetchAssistCounts(season: string, league: League): Promise<AssistCountsFile> {
  return fetchJson<AssistCountsFile>(`${dataBase}/${assistCountsPath(season, league)}`);
}

/** 全選手の試合ログを1つにまとめたファイル（公開用のビルドで作る。DESIGN.md 582章）。読むのは src/lib/playerLogsBundle.ts だけ */
export function fetchPlayerLogsFile(season: string, league: League): Promise<PlayerLogsFile> {
  return fetchJson<PlayerLogsFile>(`${dataBase}/${playerLogsPath(season, league)}`);
}

/** 全シーズンをまたぐ導出データ・リーグごとの王者と個人賞の置き場所（B.PREMIER は data/ 直下、B.ONE は data/one/。DESIGN.md 506-14章） */
export function crossBase(league: League): string {
  return league === "one" ? `${dataBase}/one` : dataBase;
}

/** リーグ（B.PREMIER／B.ONE）。保存の置き場所は shared/types.ts の Category と同じ（B.ONE は data/{season}/one/） */
export type League = Category;

/**
 * 同じURLを同時に読みに行くときの、読み込み中の取得（URL → 展開後の本文）。終わったら（成功でも失敗でも）すぐ外すので、
 * 結果は覚えない（あとから読む呼び出しはまた新しいかを確かめる。失敗も残らない）。URLにシーズン・リーグが含まれるので区別はURLで足りる。
 * 渡すのは本文（文字列）で、JSONへの変換は呼び出しごとに行う（呼び出し側が受け取った配列・オブジェクトを書き換えても、ほかの呼び出しに影響しない）
 */
const inflightTexts = new Map<string, Promise<string>>();

function fetchGzText(gzUrl: string): Promise<string> {
  const running = inflightTexts.get(gzUrl);
  if (running) return running;
  const task = (async () => {
    // ブラウザのキャッシュを使う前に、毎回サーバーへ新しいかを確かめる（変わっていなければ304で中身は送られない）。
    // GitHub Pages は max-age=600 を返すため、確かめないとデプロイ直後の再読み込みで新しい画面が最大10分前のデータを
    // 読むことがあった（CDNはURLの「?」以降を区別しないので、URLに印を付ける形は採らなかった。DESIGN.md 167章）
    const res = await fetch(gzUrl, { cache: "no-cache" });
    if (!res.ok || !res.body) {
      throw new Error(`${gzUrl} の取得に失敗しました (status: ${res.status})`);
    }
    // サーバーが既にContent-Encoding: gzipで透過展開済みならそのまま読む。
    // そうでなければ（GitHub Pages等）圧縮バイト列のままなのでDecompressionStreamで展開する
    const alreadyDecoded = res.headers.get("content-encoding") === "gzip";
    return alreadyDecoded
      ? await res.text()
      : await new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).text();
  })();
  inflightTexts.set(gzUrl, task);
  const forget = () => {
    if (inflightTexts.get(gzUrl) === task) inflightTexts.delete(gzUrl);
  };
  task.then(forget, forget);
  return task;
}

async function fetchJson<T>(url: string): Promise<T> {
  return JSON.parse(await fetchGzText(`${url}.gz`)) as T;
}

/** B.PREMIERは`data/{season}/...`のまま、B.ONEは`data/{season}/one/...`に保存されている
 * （DESIGN.md 14-5章の案A）。カテゴリ別に読むfetcherはこのプレフィックスを差し替えるだけでよい */
export function categoryBase(season: string, league: League): string {
  return league === "one" ? `${dataBase}/${season}/one` : `${dataBase}/${season}`;
}

/** 試合の生データの URL。入替戦（src/lib/replacementGames.ts）は両リーグ共通の置き場所 data/{season}/replacement/games/ から読む（DESIGN.md 506-10章） */
export function gameFileUrl(season: string, scheduleKey: string, league: League): string {
  // 入替戦の置き場所はリーグに分けていない（季の直下）。季の直下は B.PREMIER の置き場所と同じなので categoryBase(season, "premier") で書く
  if (replacementGameOf(season, scheduleKey)) return `${categoryBase(season, "premier")}/replacement/games/${scheduleKey}.json`;
  return `${categoryBase(season, league)}/games/${scheduleKey}.json`;
}

export function fetchTeams(season: string, league: League = "premier"): Promise<TeamSummary[]> {
  return fetchJson<TeamSummary[]>(`${categoryBase(season, league)}/teams.json`);
}

export function fetchPlayers(season: string, league: League = "premier"): Promise<PlayerSummary[]> {
  return fetchJson<PlayerSummary[]>(`${categoryBase(season, league)}/players.json`).then((list) =>
    // 同じ人に公式の選手IDが2つある選手は、新しいIDの行として出す（playerIdAlias.ts）
    list.some((p) => canonicalPlayerId(p.playerId) !== p.playerId) ? list.map((p) => (canonicalPlayerId(p.playerId) === p.playerId ? p : { ...p, playerId: canonicalPlayerId(p.playerId) })) : list,
  );
}

/**
 * そのシーズンに登録していたが players.json に居ない（試合に一度も名前が無い）選手（スタッツは0。scripts/aggregate.ts。DESIGN.md 173章）。
 * ランキングの Profile の対象に加える。このファイルが無いシーズン（作る前のデータ）は空で返す
 */
export async function fetchRegisteredPlayers(season: string, league: League = "premier"): Promise<PlayerSummary[]> {
  try {
    return await fetchJson<PlayerSummary[]>(`${categoryBase(season, league)}/registered-players.json`);
  } catch {
    return [];
  }
}

/**
 * 今の選手名簿（bleague.jp の「在籍中」の一覧。両リーグ。夜間実行が保存する元データ）。読めないときは null（図解の年齢分布は全員を出す。DESIGN.md 547章）
 */
export async function fetchCurrentRoster(): Promise<CurrentRosterFile | null> {
  try {
    return await fetchJson<CurrentRosterFile>(`${dataBase}/current-roster.json`);
  } catch {
    return null;
  }
}

/**
 * シーズンの最終戦が終わった夜に固定した名簿（リーグごと。夜間実行が保存する元データ）。無い・読めないときは null（今の名簿を使う。DESIGN.md 547-2章）
 */
export async function fetchFinalRosters(): Promise<FinalRostersFile | null> {
  try {
    return await fetchJson<FinalRostersFile>(`${dataBase}/final-rosters.json`);
  } catch {
    return null;
  }
}

/** 選手ごとの、個人ページがある一番新しいシーズン（DESIGN.md 174章）。このファイルが無い（作る前のデータ）ときは空で返す */
export async function fetchPlayerPageSeasons(): Promise<PlayerPageSeasonsFile> {
  try {
    return await fetchJson<PlayerPageSeasonsFile>(`${dataBase}/player-page-seasons.json`);
  } catch {
    return { latestSeason: {} };
  }
}

/**
 * そのシーズン・リーグの登録区分の記録（data/{season}/registrations.json。B.ONE は one/ 側。元データ。旧B1 は台帳から作った区分表。DESIGN.md 295・298・388章）。
 * 無いシーズン（2025-26 以前）・読めないときは null
 */
export async function fetchSeasonRegistrations(season: string, league: League = "premier"): Promise<SeasonRegistrationFile | null> {
  try {
    return await fetchJson<SeasonRegistrationFile>(`${categoryBase(season, league)}/registrations.json`);
  } catch {
    return null;
  }
}

/** 公式の選手IDが2つある選手の試合ログを、日付の順に1つにする（1つだけならそのまま） */
export function mergePlayerLogs(lists: PlayerGameLog[][]): PlayerGameLog[] {
  if (lists.length === 1) return lists[0]!;
  return lists.flat().sort((a, b) => a.date.localeCompare(b.date) || Number(a.scheduleKey) - Number(b.scheduleKey));
}

export function fetchPlayerGameLogs(season: string, playerId: string, league: League = "premier"): Promise<PlayerGameLog[]> {
  const ids = sourcePlayerIds(playerId);
  if (ids.length === 1) return fetchJson<PlayerGameLog[]>(`${categoryBase(season, league)}/player-games/${playerId}.json`);
  // 公式の選手IDが2つある選手: どのIDのファイルにも試合ログがあるシーズンは足す。無い（404）IDは空として扱い、すべて無いときは今までどおりエラー
  return Promise.allSettled(ids.map((id) => fetchJson<PlayerGameLog[]>(`${categoryBase(season, league)}/player-games/${id}.json`))).then((results) => {
    const ok = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    if (ok.length === 0) throw (results[0] as PromiseRejectedResult).reason;
    return mergePlayerLogs(ok);
  });
}

/** 試合の生データ。PBPは時系列に並べ直して返す（メモリ上だけ。2020-21以降の延長戦は公式の配列が時系列にならない。shared/pbpOrder.ts・DESIGN.md 212章） */
export function fetchGame(season: string, scheduleKey: string, league: League = "premier"): Promise<StoredGame> {
  return fetchJson<StoredGame>(gameFileUrl(season, scheduleKey, league)).then(fillUnnamedPlayers).then(applyAliasesToGame).then(withChronologicalPlayByPlays);
}

/** 選手の On-Court Foreign の人数別の材料（data/{season}/player-foreign.json。全シーズン〈372章〉。無いシーズン・読めないときは null。DESIGN.md 304章） */
export async function fetchPlayerForeign(season: string, league: League = "premier"): Promise<PlayerForeignFile | null> {
  try {
    return await fetchJson<PlayerForeignFile>(`${categoryBase(season, league)}/player-foreign.json`);
  } catch {
    return null;
  }
}

/** 試合の生データをそのまま読む（PBPの並べ替え・名前の補いをしない軽い版。ベンチ入りの選手の一覧など、ボックススコアだけが要るとき用） */
export function fetchGameAsStored(season: string, scheduleKey: string, league: League = "premier"): Promise<StoredGame> {
  return fetchJson<StoredGame>(gameFileUrl(season, scheduleKey, league)).then(applyAliasesToGame);
}

/**
 * Yahoo!スポーツplay-by-play（追加データ源、DESIGN.md 33章・35章）。対応シーズンでも
 * 個別の試合が未取得（Yahoo側500エラー等でスキップ）のことがあるため、404はエラーにせず
 * nullを返す（呼び出し側はnullを「この試合はデータ無し」として扱う）
 */
export async function fetchYahooGamePbp(season: string, scheduleKey: string, league: League = "premier"): Promise<YahooGamePbp | null> {
  try {
    return await fetchJson<YahooGamePbp>(`${categoryBase(season, league)}/yahoo/${scheduleKey}.json`);
  } catch {
    return null;
  }
}

export async function fetchTeamGameLogs(season: string, teamId: string, league: League = "premier"): Promise<TeamGameLog[]> {
  const logs = await fetchJson<TeamGameLog[]>(`${categoryBase(season, league)}/team-games/${teamId}.json`);
  await attachOpponentRuns(season, league, teamId, logs);
  return logs;
}

// 相手の最大ラン（試合ログには無い。同じ試合の相手の行が持つ値）を、チームの1試合行の索引から試合ログに添える（保存はしない。DESIGN.md 362章）。
// 索引は同じシーズンで1回だけ読み、失敗しても試合ログの読み込みは止めない（相手の最大ランは「-」になる）
const opponentRunCache = new Map<string, Promise<Map<string, number> | null>>();

function loadOpponentRuns(season: string, league: League): Promise<Map<string, number> | null> {
  const cacheKey = `${league}|${season}`;
  let p = opponentRunCache.get(cacheKey);
  if (!p) {
    p = fetchTeamGameIndex(season, league).then((file) => {
      const stats = file?.rows?.stats as { maxRun?: number[] } | undefined;
      if (!file || !stats?.maxRun) return null;
      const out = new Map<string, number>();
      for (let g = 0; g < file.games.key.length; g++) {
        const home = file.teams[file.games.home[g]!]?.[0];
        const away = file.teams[file.games.away[g]!]?.[0];
        const key = file.games.key[g]!;
        const homeRun = stats.maxRun[g * 2] ?? -1;
        const awayRun = stats.maxRun[g * 2 + 1] ?? -1;
        // 自チームの行の相手の最大ラン＝相手の行の最大ラン
        if (home && awayRun >= 0) out.set(`${key}|${home}`, awayRun);
        if (away && homeRun >= 0) out.set(`${key}|${away}`, homeRun);
      }
      return out;
    });
    p.then((v) => v ?? opponentRunCache.delete(cacheKey), () => opponentRunCache.delete(cacheKey));
    opponentRunCache.set(cacheKey, p);
  }
  return p;
}

async function attachOpponentRuns(season: string, league: League, teamId: string, logs: TeamGameLog[]): Promise<void> {
  try {
    const runs = await loadOpponentRuns(season, league);
    if (!runs) return;
    for (const g of logs) {
      const v = runs.get(`${g.scheduleKey}|${teamId}`);
      if (v !== undefined) setOpponentRun(g, v);
    }
  } catch {
    // 相手の最大ランが添えられなくても、試合ログはそのまま使う
  }
}

export function fetchStandingsHistory(season: string, league: League = "premier"): Promise<StandingsSnapshot[]> {
  return fetchJson<StandingsSnapshot[]>(`${categoryBase(season, league)}/standings-history.json`);
}

/**
 * マジックナンバー・進出/敗退・年間優勝（data/{season}/playoff-race.json）。導入前に集計された
 * シーズン等でファイルが無い場合はnull（マークを出さないだけで、順位表自体は表示できるようにする）
 */
export async function fetchPlayoffRace(season: string, league: League = "premier"): Promise<PlayoffRaceFile | null> {
  try {
    return await fetchJson<PlayoffRaceFile>(`${categoryBase(season, league)}/playoff-race.json`);
  } catch {
    return null;
  }
}

/** クォーター別・前後半別の1試合平均とリーグ内順位（data/{season}/period-averages.json、DESIGN.md 143章）。ファイルが無ければ null */
export async function fetchPeriodAverages(season: string, league: League = "premier"): Promise<PeriodAveragesFile | null> {
  try {
    return await fetchJson<PeriodAveragesFile>(`${categoryBase(season, league)}/period-averages.json`);
  } catch {
    return null;
  }
}

/** 選手の1試合の記録の上位（data/{season}/player-game-records.json、DESIGN.md 159章）。ファイルが無ければ null */
export async function fetchPlayerGameRecords(season: string, league: League = "premier"): Promise<PlayerGameRecordsFile | null> {
  try {
    return await fetchJson<PlayerGameRecordsFile>(`${categoryBase(season, league)}/player-game-records.json`);
  } catch {
    return null;
  }
}

/** 全シーズンの選手の1試合の記録の上位（data/league-player-game-records.json、DESIGN.md 188章）。ファイルが無ければ null */
export async function fetchLeaguePlayerGameRecords(league: League = "premier"): Promise<LeaguePlayerGameRecordsFile | null> {
  try {
    return await fetchJson<LeaguePlayerGameRecordsFile>(`${crossBase(league)}/league-player-game-records.json`);
  } catch {
    return null;
  }
}

/**
 * 全シーズンの選手の1試合の記録の上位のうち、1つの表（区分・試合区分・項目）だけ（DESIGN.md 355章）。
 * 公開用のビルドが分けた小さなファイルを先に読み、無い・読めないときは元のファイル（fetchLeaguePlayerGameRecords）から取り出す。
 * 元のファイルも無ければ null（その区分の表が無いときも null）
 */
export async function fetchLeaguePlayerGameRecordTable(
  group: PlayerRecordPartGroup,
  gameType: string,
  key: string,
  league: League = "premier",
): Promise<PlayerGameRecordEntry[] | null> {
  try {
    return await fetchJson<PlayerGameRecordEntry[]>(`${crossBase(league)}/${playerRecordPartPath(group, gameType, key)}`);
  } catch {
    const file = await fetchLeaguePlayerGameRecords(league);
    const tables = group === "all" ? file?.byGameType : file?.byClassification?.[group];
    if (!tables) return null;
    return tables[gameType as keyof typeof tables]?.[key] ?? [];
  }
}

/** 選手の1試合行の索引（data/{season}/player-game-index.json、DESIGN.md 219章）。ファイルが無ければ null。読み方は src/lib/gameIndex.ts */
export async function fetchPlayerGameIndex(season: string, league: League = "premier"): Promise<PlayerGameIndexFile | null> {
  try {
    return await fetchJson<PlayerGameIndexFile>(`${categoryBase(season, league)}/player-game-index.json`);
  } catch {
    return null;
  }
}

/** 選手のピリオド別の索引（data/{season}/player-period-index.json、DESIGN.md 225章）。ファイルが無ければ null */
export async function fetchPlayerPeriodIndex(season: string, league: League = "premier"): Promise<PlayerPeriodIndexFile | null> {
  try {
    return await fetchJson<PlayerPeriodIndexFile>(`${categoryBase(season, league)}/player-period-index.json`);
  } catch {
    return null;
  }
}

/** チームのピリオド別の索引（data/{season}/team-period-index.json、DESIGN.md 225・256章）。ファイルが無ければ null */
export async function fetchTeamPeriodIndex(season: string, league: League = "premier"): Promise<TeamPeriodIndexFile | null> {
  try {
    return await fetchJson<TeamPeriodIndexFile>(`${categoryBase(season, league)}/team-period-index.json`);
  } catch {
    return null;
  }
}

/** ファウルの導出データ（data/{season}/fouls.json。B.ONE は one/ 側。図解「ファウル」だけが読む）。ファイルが無ければ null */
export async function fetchFoulsIndex(season: string, league: League = "premier"): Promise<FoulsIndexFile | null> {
  try {
    return await fetchJson<FoulsIndexFile>(`${categoryBase(season, league)}/fouls.json`);
  } catch {
    return null;
  }
}

/** 反則ポイントの導出データ（data/{season}/foul-points.json。DESIGN.md 416章）。ファイルが無ければ null（デプロイ直後の古いデータなど） */
export async function fetchFoulPoints(season: string, league: League = "premier"): Promise<FoulPointsFile | null> {
  try {
    return await fetchJson<FoulPointsFile>(`${categoryBase(season, league)}/foul-points.json`);
  } catch {
    return null;
  }
}

/** Time to Shot の導出データ（data/{season}/team-tts.json）。2016-17 より前・ファイルが無ければ null */
export async function fetchTeamTtsIndex(season: string, league: League = "premier"): Promise<TtsIndexFile | null> {
  try {
    return await fetchJson<TtsIndexFile>(`${categoryBase(season, league)}/team-tts.json`);
  } catch {
    return null;
  }
}

/** 選手の Time to Shot（data/{season}/player-tts.json、DESIGN.md 480章）。ファイルが無ければ null */
export async function fetchPlayerTtsIndex(season: string, league: League = "premier"): Promise<PlayerTtsFile | null> {
  try {
    return await fetchJson<PlayerTtsFile>(`${categoryBase(season, league)}/player-tts.json`);
  } catch {
    return null;
  }
}

/** アシストペアの試合ごとの行（data/{season}/assist-pairs.json、DESIGN.md 221章）。ファイルが無ければ null */
export async function fetchAssistPairs(season: string, league: League = "premier"): Promise<AssistPairsFile | null> {
  try {
    return await fetchJson<AssistPairsFile>(`${categoryBase(season, league)}/assist-pairs.json`);
  } catch {
    return null;
  }
}

/** チームの1試合行の索引（data/{season}/team-game-index.json、DESIGN.md 219章）。ファイルが無ければ null */
export async function fetchTeamGameIndex(season: string, league: League = "premier"): Promise<TeamGameIndexFile | null> {
  try {
    return await fetchJson<TeamGameIndexFile>(`${categoryBase(season, league)}/team-game-index.json`);
  } catch {
    return null;
  }
}

export function fetchHeadToHead(season: string, league: League = "premier"): Promise<HeadToHeadTeamRow[]> {
  return fetchJson<HeadToHeadTeamRow[]>(`${categoryBase(season, league)}/head-to-head.json`);
}

export function fetchTeamLineups(season: string, teamId: string, league: League = "premier"): Promise<TeamLineupsFile> {
  return fetchJson<TeamLineupsFile>(`${categoryBase(season, league)}/lineups/${teamId}.json`);
}

export function fetchTeamStints(season: string, teamId: string, league: League = "premier"): Promise<TeamStintsFile> {
  return fetchJson<TeamStintsFile>(`${categoryBase(season, league)}/team-stints/${teamId}.json`);
}

/** 試合の得点差の推移（プレイタイムラインの平均点差）。無ければ null */
export async function fetchMarginTimeline(season: string, league: League = "premier"): Promise<MarginTimelineFile | null> {
  try {
    return await fetchJson<MarginTimelineFile>(`${categoryBase(season, league)}/margin-timeline.json`);
  } catch {
    return null;
  }
}

export function fetchSeasons(): Promise<SeasonEntry[]> {
  return fetchJson<SeasonEntry[]>(`${dataBase}/seasons.json`);
}

/** そのリーグのシーズン（B.ONE は旧B2＋B.ONE の導出データがあるシーズン。歴代・通算の集計で使う。DESIGN.md 506-14章） */
export async function fetchLeagueSeasons(league: League): Promise<SeasonEntry[]> {
  return leagueSeasonList(league, await fetchSeasons());
}

// 自動抽出した色の中には、ロゴが濃色主体のデザイン等の理由でUIアクセントとしては
// 視認性が低すぎるものが混ざりうる（DESIGN.md参照）。ここで一括して視認性チェックを通し、
// 不合格の色はMONO_FALLBACK_COLOR（テーマに追従するモノクロ）に差し替える。
// 個々の呼び出し元でチェックする必要が無いよう、取得の時点で一度だけ済ませる。
// primaryが視認性不足の場合はsecondaryを代わりに採用する（例: ロゴの支配色が濃紺一色でも、
// 縁取り等に使われている2番目の色なら視認性を満たすことがある）。両方とも不合格な場合は
// MONO_FALLBACK_COLORにする（汎用アクセントカラー var(--accent) は使わない。そのチーム固有の
// 色であるかのように誤解を招くため）。空文字列は返さない ── 以前は
// `legibleAccentColor(...) ?? ""`という実装で、両方不合格のチーム（アルティーリ千葉等）だけ
// 空文字列がTeamColorsに紛れ込み、呼び出し側の`color ?? デフォルト色`という`??`パターンだけが
// それをすり抜けさせてしまうバグがあった。空文字は`??`に対して有効な値として扱われるため
// 自動抽出が公式サイトの実際のブランドカラーと大きくズレるチームは、TEAM_COLOR_OVERRIDES
// （teamColorOverrides.ts）の値を自動抽出結果より優先する。上書き後の値も（skipLegibilityCheck を付けたものを除き）他のチームと同様に
// 視認性チェックを通す（上書きだからといって無条件に採用しない）
export async function fetchTeamColors(): Promise<Record<string, TeamColors>> {
  const raw = await fetchJson<Record<string, TeamColors>>(`${dataBase}/team-colors.json`);
  const sanitized: Record<string, TeamColors> = {};
  for (const [teamId, colors] of Object.entries(raw)) {
    const override = TEAM_COLOR_OVERRIDES[teamId];
    // 確認済みの公式色で、視認性チェックを通さないと決めたもの（teamColorOverrides.ts の skipLegibilityCheck）はそのまま使う
    const legiblePrimary =
      override?.skipLegibilityCheck && override.primary ? override.primary : legibleAccentColor(override?.primary ?? colors.primary);
    const legibleSecondary = legibleAccentColor(override?.secondary ?? colors.secondary);
    const sub = TEAM_SUB_COLORS[teamId];
    sanitized[teamId] = {
      primary: legiblePrimary ?? legibleSecondary ?? MONO_FALLBACK_COLOR,
      secondary: legibleSecondary ?? MONO_FALLBACK_COLOR,
      sub: sub ? (sub.color === "mono" ? MONO_FALLBACK_COLOR : sub.color) : undefined,
    };
  }
  return sanitized;
}

export function fetchTeamHistory(): Promise<TeamHistoryEntry[]> {
  return fetchJson<TeamHistoryEntry[]>(`${dataBase}/team-history.json`);
}

export function fetchPlayerHistory(): Promise<PlayerHistoryEntry[]> {
  return fetchJson<PlayerHistoryEntry[]>(`${dataBase}/player-history.json`);
}

export async function fetchPlayerAwards(league: League = "premier"): Promise<PlayerAwardsFile> {
  // チャンピオンシップMVP・ファイナル賞・プレーオフMVP は公式の個人ページの受賞歴に載らないので、手で持つ一覧を足す（postseasonAwards.ts）
  return withPostseasonAwards(await fetchJson<PlayerAwardsFile>(`${crossBase(league)}/player-awards.json`), league);
}

/** そのシーズンのリーグ平均（data/{season}/league-average.json。DESIGN.md 149章） */
export function fetchLeagueAverage(season: string, league: League = "premier"): Promise<LeagueAverageFile> {
  return fetchJson<LeagueAverageFile>(`${categoryBase(season, league)}/league-average.json`);
}

/** 比較で選べるリーグ平均（data/{season}/league-compare.json。DESIGN.md 149章） */
export function fetchLeagueCompare(season: string, league: League = "premier"): Promise<LeagueCompareFile> {
  return fetchJson<LeagueCompareFile>(`${categoryBase(season, league)}/league-compare.json`);
}

/** 選手のキャリアの回数（ランキングの個人「キャリア」カテゴリ。scripts/aggregate-player-careers.ts） */
export function fetchPlayerCareers(league: League = "premier"): Promise<PlayerCareersFile> {
  return fetchJson<PlayerCareersFile>(`${crossBase(league)}/player-careers.json`);
}

/** ルーキー（新人賞の対象要件に準じた推定）のシーズンごとの選手ID（導出データ。scripts/aggregate-rookie-eligibility.ts。DESIGN.md 215・217章） */
export function fetchRookieEligibility(rookieLeague: League = "premier", kind: "rookie" | "youth" = "rookie"): Promise<RookieEligibilityFile> {
  type Ext = RookieEligibilityFile & { one?: Record<string, string[]>; youth?: Record<string, string[]>; oneYouth?: Record<string, string[]> };
  // ルーキー: B.PREMIER は seasons、B.ONE は one（台帳の選手）。ユース育成特別枠: youth・oneYouth。古いファイルに無いときは誰もいない
  return fetchJson<Ext>(`${dataBase}/rookie-eligibility.json`).then((file) => ({
    ...file,
    seasons: (kind === "youth" ? (rookieLeague === "one" ? file.oneYouth : file.youth) : rookieLeague === "one" ? file.one : file.seasons) ?? {},
  }));
}

/** 選手プロフィール共通マスタ（シーズン非依存、DESIGN.md 5章・11章・51章参照）。B.ONE
 * （旧B2）の選手はB.PREMIER側のシーズン別players.jsonに登場しないため、「歴代アワード」タブが
 * 部門別表彰（B2区分）の選手名を解決するフォールバック用途で使う */
export function fetchPlayersMaster(): Promise<PlayerMasterEntry[]> {
  return fetchJson<PlayerMasterEntry[]>(`${dataBase}/players-master.json`);
}

export function fetchClubHonors(league: League = "premier"): Promise<ClubHonorsFile> {
  return fetchJson<ClubHonorsFile>(`${crossBase(league)}/club-honors.json`);
}

/** レギュレーション（外国籍/帰化選手/アジア特別枠選手のオンザコートルール等）の変遷、
 * シーズン非依存の単一ファイル（DESIGN.md 2-7章参照） */
export function fetchSeasonRules(): Promise<SeasonRules[]> {
  return fetchJson<SeasonRules[]>(`${dataBase}/season-rules.json`);
}

/** シーズン対応版の地区マスタ（Record<Category, Record<Season, Record<TeamID, Division>>>）。
 * scrape-division-history.tsがbleague.jp/standings/から全シーズン分機械的に取得したもの。
 * teamDivisionForSeason()と組み合わせて使う（DESIGN.md参照） */
export function fetchDivisionHistory(): Promise<DivisionHistoryFile> {
  return fetchJson<DivisionHistoryFile>(`${dataBase}/division-history.json`);
}

/** 通算成績・クラブレコードの歴代クラブ横断順位（Phase H7）。scripts/aggregate-league-rankings.tsが
 * 夜間実行で毎晩作り直す、シーズン非依存の単一ファイル（DESIGN.md 143-4） */
export function fetchLeagueTeamRankings(league: League = "premier"): Promise<LeagueTeamRankingsFile> {
  return fetchJson<LeagueTeamRankingsFile>(`${crossBase(league)}/league-team-rankings.json`);
}

/**
 * 歴代のクラブ横断順位のうち、1試合記録の1つの表（表・試合区分・項目）だけ（DESIGN.md 355章）。
 * 公開用のビルドが分けた小さなファイルを先に読み、無い・読めないときは元のファイル（fetchLeagueTeamRankings）から取り出す
 */
export async function fetchLeagueTeamRecordTable(table: TeamRecordPartTable, gameType: string, key: string, league: League = "premier"): Promise<LeagueRecordEntry[]> {
  try {
    return await fetchJson<LeagueRecordEntry[]>(`${crossBase(league)}/${teamRecordPartPath(table, gameType, key)}`);
  } catch {
    const file = await fetchLeagueTeamRankings(league);
    const tables = file[table] as Record<string, Record<string, LeagueRecordEntry[]>> | undefined;
    return tables?.[gameType]?.[key] ?? [];
  }
}

/** 通算成績の歴代選手横断順位（個人版「歴代記録」タブ）。
 * scripts/aggregate-league-player-rankings.tsが夜間実行で毎晩作り直す、
 * シーズン非依存の単一ファイル */
export function fetchLeaguePlayerRankings(league: League = "premier"): Promise<LeaguePlayerRankingsFile> {
  return fetchJson<LeaguePlayerRankingsFile>(`${crossBase(league)}/league-player-rankings.json`);
}

/** 図解「歴代ベストラインナップ」の人数ごとの組（data/best-lineups-{人数}.json。scripts/aggregate-best-lineups.ts。DESIGN.md 370章） */
export function fetchBestLineups(size: BestLineupSize, league: League = "premier"): Promise<BestLineupsFile> {
  return fetchJson<BestLineupsFile>(`${crossBase(league)}/${bestLineupFileName(size).replace(/\.gz$/, "")}`);
}

/** 個人の通算成績の上位20位（data/league-player-career-top.json、DESIGN.md 192章）。ファイルが無ければ null */
export async function fetchLeaguePlayerCareerTop(league: League = "premier"): Promise<LeaguePlayerCareerTopFile | null> {
  try {
    return await fetchJson<LeaguePlayerCareerTopFile>(`${crossBase(league)}/league-player-career-top.json`);
  } catch {
    return null;
  }
}

/** 個人の通算記録の「平均」の元になる、選手ごとの通算の合計（公開用のビルドが毎回作る data/parts/career-totals.json）。平均を選んだときだけ読む */
export function fetchCareerTotals(league: League = "premier"): Promise<CareerTotalsFile> {
  return fetchJson<CareerTotalsFile>(`${dataBase}/${careerTotalsPath(league === "one" ? "one" : "premier")}`);
}

export function fetchSchedule(season: string, league: League = "premier"): Promise<ScheduleFileExtended> {
  return fetchJson<ScheduleFileExtended>(`${categoryBase(season, league)}/schedule.json`);
}

export function fetchGameSummaries(season: string, league: League = "premier"): Promise<GameSummary[]> {
  return fetchJson<GameSummary[]>(`${categoryBase(season, league)}/games-summary.json`);
}

// チームロゴ・選手写真は自前保存の生画像（gzip非対応）なので、
// fetchJsonを介さずURLを直接組み立てるだけでよい。存在しない場合は呼び出し側の<img onError>で処理する。
// season を渡すと、その季のロゴ（台帳 data/logos/seasons/ledger.json。DESIGN.md 499章）。渡さなければ今のロゴ。
// 画面の中では useTeamLogoUrl（TeamLogo.tsx）で、画面・行のシーズンを読んで渡す
export function teamLogoUrl(teamId: string, season?: string | null): string {
  const seasonal = seasonLogoPath(teamId, season);
  return seasonal ? `${dataBase}/logos/${seasonal}` : `${dataBase}/logos/${teamId}.png`;
}

export function playerPhotoUrl(playerId: string): string {
  return `${dataBase}/player-photos/${playerId}.webp`;
}
