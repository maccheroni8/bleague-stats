// 懲罰のリリースを、自動の更新で足してよいか（はっきり読めて、その日の試合に結び付くか）を決める（DESIGN.md 588章）。
// 読み取りの元は penaltyLedger.ts の draftLedgerRow（手で実行していたときと同じ下書き）。ここではさらに、決まった書き方だけを通す。
// 1つでも決まりから外れたら足さず「要確認」にし、理由を reviewNote に書く。推測で埋めない。

import { gunzipSync } from "node:zlib";
import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import type { Category, StoredGame } from "../../shared/types.ts";
import { isExhibitionGame } from "./exhibitionGames.ts";
import { classifyGameType } from "./gameType.ts";
import { gamesDir, readJson } from "./storage.ts";
import { draftLedgerRow, releaseSections, seasonOfDate, type LedgerRow } from "./penaltyLedger.ts";
import type { ReleaseText } from "./penaltyReleaseFetch.ts";

/** 発表の日の何日前までの行為を自動で読むか（過去の発表は1件を除き18日以内） */
const MAX_DAYS_SINCE_INCIDENT = 45;

/** 突き合わせに使う、その日の試合 */
export interface PenaltyGame {
  scheduleKey: string;
  category: Category;
  regular: boolean;
  teams: { id: string; name: string; players: string[] }[];
}
/** シーズンと日付から、その日の終わった試合（両リーグ）を返す */
export type GamesOnDate = (season: string, date: string) => Promise<PenaltyGame[]>;

const toHalf = (s: string) => s.replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
/** 名前の比較用（空白・中黒・点と、全角・半角の違いを消す） */
export const nameKey = (s: string) => toHalf(s).replace(/[\s　・･.,'’=＝-]/g, "").toLowerCase();

/** 懲罰の内容の本文と、最初の「※」から後ろの注記 */
function splitNotes(result: string): { main: string; notes: string } {
  const i = result.indexOf("※");
  return i < 0 ? { main: result, notes: "" } : { main: result.slice(0, i), notes: result.slice(i) };
}

/** 懲罰の内容が決まった書き方だけでできているか。できていれば出場停止の試合数、外れた言葉があれば null */
export function strictSuspensionGames(result: string): number | null {
  // 最初の「※」から後ろは注記（注記の続きの行に「※」が付かないことがある）。注記は autoReadRelease で別に見る
  let rest = toHalf(splitNotes(result).main).replace(/\s+/g, "");
  if (!rest) return null;
  if (/^(本行為についての)?懲罰は科さない。?$/.test(rest)) return 0;
  const tokens: [RegExp, "stop" | "none"][] = [
    [/^([1-9]\d?)試合(?:の)?出場停止/, "stop"],
    [/^罰金[\d,]+(?:万)?円/, "none"],
    [/^(?:けん責|譴責)(?:\([^()]*\))?/, "none"],
    [/^戒告(?:\([^()]*\))?/, "none"],
  ];
  let games: number | null = null;
  while (rest) {
    let hit = false;
    for (const [re, kind] of tokens) {
      const m = re.exec(rest);
      if (!m) continue;
      if (kind === "stop") {
        if (games !== null) return null; // 試合数が2つある
        games = Number(m[1]);
      }
      rest = rest.slice(m[0].length).replace(/^(?:と|および|及び|、|・|。)/, "");
      hit = true;
      break;
    }
    if (!hit) return null;
  }
  return games ?? 0;
}

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/** 本文の中の、異なる月日の数 */
function distinctDates(text: string): number {
  return new Set([...toHalf(text).matchAll(/(\d{1,2})月\s*(\d{1,2})日/g)].map((m) => `${Number(m[1])}-${Number(m[2])}`)).size;
}

export interface AutoReadContext {
  gamesOn: GamesOnDate;
  /** 今のシーズン。これ以外のシーズンの行為は自動で足さない（過去シーズンの保存キーを勝手に変えないため）。null は確かめない（過去の発表との照合用） */
  currentSeason: string | null;
  /** 台帳にある行（同じ試合の発表との重なりを見る） */
  ledgerRows: readonly LedgerRow[];
}

const usable = (r: LedgerRow) => r.status === "自動読み取り" || r.status === "手で確認" || r.status === "後の発表に含む";
const isStaff = (role: LedgerRow["role"]) => role !== null && role !== "選手";
/** 名前の一部だけが同じ（書き方の揺れの疑い） */
function similarName(a: string, b: string): boolean {
  const x = nameKey(a);
  const y = nameKey(b);
  if (x === y) return false;
  if (x.includes(y) || y.includes(x)) return true;
  const parts = (s: string) => s.split(/[・･\s　]/).map(nameKey).filter((p) => p.length >= 2);
  return parts(a).some((p) => parts(b).includes(p));
}

/**
 * 1本のリリースを、自動で足す行（status「自動読み取り」）か「要確認」の行にする。
 * 返す行はいつも1つ以上（読めないときも、台帳に残して知らせるため）
 */
export async function autoReadRelease(r: ReleaseText, ctx: AutoReadContext): Promise<LedgerRow[]> {
  const drafts = draftLedgerRow(r);
  const row = drafts[0]!;
  if (drafts.length !== 1 || row.status !== "自動読み取り") {
    for (const d of drafts) d.status = "要確認";
    return drafts;
  }
  const reasons: string[] = [];
  const s = releaseSections(r.body);

  // 懲罰の内容
  const games = strictSuspensionGames(s.result);
  if (games === null) reasons.push("懲罰の内容が決まった書き方ではない");
  else if (games !== row.suspensionGames) reasons.push("出場停止の試合数の読み方が2通りある");
  const { notes } = splitNotes(s.result);
  if (/免除|撤回|猶予|訂正|取り?消(?!化)|懲罰を科すものではない/.test(notes.replace(/記録は取消すものではない/g, ""))) reasons.push("注記に免除・取り消し・猶予などの言葉がある");
  if ([...toHalf(notes).matchAll(/(\d+)\s*試合の出場停止/g)].some((m) => Number(m[1]) !== row.suspensionGames)) reasons.push("注記に別の試合数の出場停止がある");

  // 行為の日
  const date = row.incidentDate;
  if (!date) reasons.push("行為の日が読めない");
  else {
    if (distinctDates(s.act) !== 1) reasons.push("行為の日が1つに決まらない");
    const days = daysBetween(date, r.date);
    if (!(days >= 0 && days <= MAX_DAYS_SINCE_INCIDENT)) reasons.push(`行為の日（${date}）が発表の日と離れている`);
    if (row.season !== seasonOfDate(date)) reasons.push("本文のシーズンと行為の日が合わない");
  }
  if (ctx.currentSeason && row.season !== ctx.currentSeason) reasons.push("今のシーズンの行為ではない");
  if (row.competition === "other") reasons.push("リーグ戦の試合での行為と読めない");
  if (!row.person) reasons.push("人の名前が読めない");
  // 2022年ごろまでの題名は「規約・規程違反による懲罰について」だけで、人の名前が無い
  else if (!/^規約・規程違反による懲罰について$/.test(r.title.trim()) && !nameKey(r.title).includes(nameKey(row.person))) reasons.push("題名と本文の人の名前が違う");

  // その日の試合
  if (date && row.season && row.club) {
    const club = nameKey(row.club);
    const hits = (await ctx.gamesOn(row.season, date)).filter((g) => g.teams.some((t) => nameKey(t.name) === club));
    if (hits.length !== 1) reasons.push(`${date} の ${row.club} の試合が見つからない（まだ取り込んでいない・クラブ名の書き方が違うなど）`);
    else {
      const game = hits[0]!;
      const wantCategory = row.league === "B1" || row.league === "B.PREMIER" ? "premier" : row.league === "B2" || row.league === "B.ONE" ? "one" : null;
      if (row.league ? wantCategory !== game.category : row.competition === "regular") reasons.push("本文のリーグと試合のリーグが違う");
      if ((row.competition === "regular") !== game.regular) reasons.push("本文の大会と試合の種類（レギュラーシーズン・ポストシーズン）が違う");
      const act = nameKey(s.act);
      if (!game.teams.every((t) => act.includes(nameKey(t.name)))) reasons.push("本文の対戦カードと、その日の試合が合わない");
      if (row.role === "選手") {
        const team = game.teams.find((t) => nameKey(t.name) === club)!;
        if (!team.players.some((p) => nameKey(p) === nameKey(row.person))) reasons.push("その試合のエントリーに同じ名前の選手がいない");
      }
    }
  }

  // 2回目の発表の書き方（先に決まった出場停止を消化済みで、新しい出場停止は無い）なのに、1回目の発表が台帳に無い
  if ((row.suspensionGames ?? 0) > 0 && /新たな出場停止は科さない/.test(notes)) {
    const first = ctx.ledgerRows.some((o) => o.newsId !== r.id && usable(o) && o.announced <= r.date && o.incidentDate === date && nameKey(o.person) === nameKey(row.person));
    if (!first) reasons.push("2回目の発表の書き方だが、1回目の発表が台帳に無い");
  }

  // 同じ試合の、すでにある発表
  for (const o of ctx.ledgerRows) {
    if (o.newsId === r.id || !usable(o) || o.incidentDate !== date || !o.club || !row.club || nameKey(o.club) !== nameKey(row.club)) continue;
    const same = nameKey(o.person) === nameKey(row.person);
    if (same && (o.status === "手で確認" || o.reviewNote?.startsWith("手で確認"))) reasons.push(`手で確認した行（${o.newsId}）と同じ人・同じ日の行為`);
    if (!same && (similarName(o.person, row.person) || (isStaff(o.role) && o.role === row.role))) reasons.push(`同じ試合の別の発表（${o.newsId} ${o.person}）と同じ人の可能性がある`);
  }

  if (reasons.length > 0) {
    row.status = "要確認";
    row.reviewNote = `自動では足さない: ${reasons.join("・")}`;
  }
  return [row];
}

const readStored = async (file: string) => JSON.parse(gunzipSync(await readFile(file)).toString("utf8")) as StoredGame;

function toPenaltyGame(g: StoredGame, category: Category): PenaltyGame {
  const names = (rows: { PlayerNameJ?: string | null }[]) => [...new Set(rows.map((b) => b.PlayerNameJ ?? "").filter(Boolean))];
  return {
    scheduleKey: String(g.scheduleKey),
    category,
    regular: classifyGameType(g.raw.Game.ConventionNameJ) === "regular",
    teams: [
      { id: String(g.homeTeam.id), name: g.homeTeam.name, players: names(g.raw.HomeBoxscores) },
      { id: String(g.awayTeam.id), name: g.awayTeam.name, players: names(g.raw.AwayBoxscores) },
    ],
  };
}

const CATEGORIES: Category[] = ["premier", "one"];
const usableGame = (g: StoredGame) => g.gameEndedFlg && !isExhibitionGame(g.raw.Game.ConventionNameJ);

/** 保存済みの試合の記録から、その日の試合を引く（自動の更新用。導出データに頼らない）。シーズンの試合は最初に使うときに1回だけ読む */
export function gamesFromRaw(): GamesOnDate {
  const seasons = new Map<string, Promise<Map<string, PenaltyGame[]>>>();
  const load = async (season: string) => {
    const out = new Map<string, PenaltyGame[]>();
    for (const category of CATEGORIES) {
      const dir = gamesDir(season, category);
      if (!existsSync(dir)) continue;
      for (const f of (await readdir(dir)).filter((x) => x.endsWith(".json.gz"))) {
        const g = await readStored(path.join(dir, f));
        if (usableGame(g)) out.set(g.date, [...(out.get(g.date) ?? []), toPenaltyGame(g, category)]);
      }
    }
    return out;
  };
  return async (season, date) => {
    if (!seasons.has(season)) seasons.set(season, load(season));
    return (await seasons.get(season)!).get(date) ?? [];
  };
}

/** 上と同じ答えを、導出データ games-summary で日付を見て、要る試合だけを開いて返す（検証用。先に build:data が要る） */
export function gamesFromSummary(): GamesOnDate {
  const lists = new Map<string, Promise<{ scheduleKey: string; date: string }[] | null>>();
  return async (season, date) => {
    const out: PenaltyGame[] = [];
    for (const category of CATEGORIES) {
      const dir = gamesDir(season, category);
      if (!lists.has(dir)) lists.set(dir, readJson<{ scheduleKey: string; date: string }[]>(path.join(path.dirname(dir), "games-summary.json")));
      for (const x of (await lists.get(dir)!) ?? []) {
        if (x.date !== date) continue;
        const file = path.join(dir, `${x.scheduleKey}.json.gz`);
        if (!existsSync(file)) continue;
        const g = await readStored(file);
        if (usableGame(g)) out.push(toPenaltyGame(g, category));
      }
    }
    return out;
  };
}
