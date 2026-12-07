// 旧B1（B.PREMIER の 2016-17〜2025-26）の登録区分の台帳（DESIGN.md 388章）。
// 根拠（docs/registration-history/{season}.json。URL・確かさ・所属の観測など）と、集計に使う最小の区分表（data/{season}/registrations.json.gz。
// 選手ID・シーズンの初めの区分・切り替えの日付だけ）を分ける。区分表は根拠から作るので、根拠を書き足しただけでは区分表（＝保存キー）は変わらない。
// 集計からは読まない（保存キーの対象外）。作るのは scripts/build-registration-history.ts、確かめるのは scripts/validate-registration-history.ts
import path from "node:path";
import { readFile } from "node:fs/promises";
import type { Classification, SeasonRegistrationEntry, SeasonRegistrationFile } from "../../shared/registration.ts";

/** 台帳のあるシーズン（旧B1。B.ONE・旧B2 は対象外。2026-27 以降は record-registrations.ts の記録） */
export const REGISTRATION_HISTORY_SEASONS = ["2016-17", "2017-18", "2018-19", "2019-20", "2020-21", "2021-22", "2022-23", "2023-24", "2024-25", "2025-26"] as const;

export const REGISTRATION_HISTORY_DIR = path.join(import.meta.dirname, "..", "..", "docs", "registration-history");

/** 旧B2（B.ONE の 2025-26 以前）の台帳の置き場所（DESIGN.md 506章）。区分表は data/{season}/one/registrations.json.gz */
export const ONE_REGISTRATION_HISTORY_DIR = path.join(REGISTRATION_HISTORY_DIR, "one");

/** 台帳のある旧B2 のシーズン（取り込んだ季から足す。506章） */
export const ONE_REGISTRATION_HISTORY_SEASONS = ["2016-17", "2017-18", "2018-19", "2019-20", "2020-21", "2021-22", "2022-23", "2023-24", "2024-25", "2025-26"] as const;

export type OneOnCourtRule = "total3" | "b1" | "q1212";

/**
 * 旧B2 のコート上の人数の上限（試合のデータから確かめた季だけ。506章）。
 * "total3": 外国籍＋帰化＋アジア特別枠で3人まで（2021-22〜2025-26 は選手マスタの区分で超過0。旧B1 と同じ規則だと 2024-25 は826区間・112試合、2023-24 は321区間・67試合、2022-23 は1006区間・139試合、2021-22 は223区間・49試合が超える）。2020-21 は旧B1 と同じ規則（どちらの規則でも超過0で区別がつかないので、狭いほうにした。初めは群馬の2試合で10区間が超えたが、小寺ハミルトンを帰化の許可日 2020-11-18 まで外国籍にして0になった。506-5章・506-6章）。"b1": 旧B1 と同じ 外国籍2人・帰化とアジア特別枠で1人。
 * "q1212": クォーターごとに外国籍が 1・2・1・2人まで（延長は2人）、外国籍＋帰化で2人・帰化1人まで（旧B2 2016-17・2017-18。2016-17 はチーム試合の 1,032 が 1-2-1-2、2017-18 はチーム試合 1,098 のうち 1,040 が各Qの外国籍の最大がちょうど 1-2-1-2。506-9章）
 */
export const ONE_ON_COURT_RULE: Record<string, OneOnCourtRule> = {
  "2016-17": "q1212",
  "2017-18": "q1212",
  "2018-19": "b1",
  "2019-20": "b1",
  "2020-21": "b1",
  "2021-22": "total3",
  "2022-23": "total3",
  "2023-24": "total3",
  "2024-25": "total3",
  "2025-26": "total3",
};

/** 旧B2 の上限の検算から外す試合（前後半5分の特別な試合。旧B1 の SKIP_GAMES と同じ扱い）。2712＝2017-18 プレーオフ決勝の1勝1敗のあとの試合（秋田 12-15 福岡）、1306＝2016-17 プレーオフ準決勝の同じ形の試合（島根 11-9 広島） */
export const ONE_ON_COURT_SKIP_GAMES: ReadonlySet<string> = new Set(["1306", "2712"]);

/** 旧B2 のその季の上限を超えるか（quarter は 1〜4、5 以上は延長。規則が決まっていない季は旧B1 と同じ規則で数える） */
export function oneOverLimit(season: string, foreign: number, natAsia: number, quarter: number, rule: OneOnCourtRule = ONE_ON_COURT_RULE[season] ?? "b1"): boolean {
  if (rule === "total3") return foreign + natAsia > 3;
  if (rule === "q1212") return foreign > (quarter === 1 || quarter === 3 ? 1 : 2) || foreign + natAsia > 2 || natAsia > 1;
  return foreign > 2 || natAsia > 1;
}

export interface EvidenceSource {
  kind: string;
  url: string | null;
  summary: string;
}

export interface EvidenceInterval {
  /** この日（JST）から（含む） */
  from: string;
  /** この日の前日まで（含まない） */
  toExclusive: string;
  classification: Classification;
  confidence: "確実" | "推定" | "要確認";
  evidenceType: string;
  teamIds: string[];
  boundary?: string | null;
  sources: EvidenceSource[];
}

export interface EvidencePlayer {
  name: string;
  teams: { teamId: string; teamName: string; firstObserved: string; lastObserved: string }[];
  intervals: EvidenceInterval[];
  userReviewed: boolean;
  notes?: string[];
  correction?: string;
}

export interface EvidenceFile {
  season: string;
  league: "premier" | "one";
  note: string;
  reviewedAt: string;
  players: Record<string, EvidencePlayer>;
}

export async function readEvidence(season: string, league: "premier" | "one" = "premier"): Promise<EvidenceFile> {
  const dir = league === "one" ? ONE_REGISTRATION_HISTORY_DIR : REGISTRATION_HISTORY_DIR;
  return JSON.parse(await readFile(path.join(dir, `${season}.json`), "utf8")) as EvidenceFile;
}

/** 根拠の1選手から、区分表の1件（初めの区分と、区分が変わる日だけ。根拠・確かさ・期間の終わりは持たない） */
export function minimalEntry(p: EvidencePlayer): SeasonRegistrationEntry {
  const [first, ...rest] = p.intervals;
  if (!first) throw new Error(`${p.name}: 区間がありません`);
  const changes: { from: string; classification: Classification }[] = [];
  let prev = first.classification;
  for (const iv of rest) {
    if (iv.classification !== prev) changes.push({ from: iv.from, classification: iv.classification });
    prev = iv.classification;
  }
  return changes.length > 0 ? { classification: first.classification, changes } : { classification: first.classification };
}

/** 根拠のファイルから、集計に使う区分表（選手IDの昇順） */
export function minimalRegistrationFile(e: EvidenceFile): SeasonRegistrationFile {
  const players: Record<string, SeasonRegistrationEntry> = {};
  for (const id of Object.keys(e.players).sort((a, b) => a.localeCompare(b))) players[id] = minimalEntry(e.players[id]!);
  return { season: e.season, league: e.league, players };
}

/** 根拠の形の確かめ（区間がつながっている・期間がシーズンの中・アジア特別枠は 2020-21 から）。問題の一覧 */
export function evidenceProblems(e: EvidenceFile): string[] {
  const out: string[] = [];
  const y = Number(e.season.slice(0, 4));
  const start = `${y}-07-01`;
  const end = `${y + 1}-07-01`;
  for (const [id, p] of Object.entries(e.players)) {
    const ivs = p.intervals;
    if (ivs.length === 0) out.push(`${id}: 区間がない`);
    if (ivs[0] && ivs[0].from !== start) out.push(`${id}: 最初の区間が ${start} から始まらない`);
    if (ivs.at(-1) && ivs.at(-1)!.toExclusive !== end) out.push(`${id}: 最後の区間が ${end} で終わらない`);
    for (let i = 1; i < ivs.length; i++) if (ivs[i - 1]!.toExclusive !== ivs[i]!.from) out.push(`${id}: 区間 ${i} がつながっていない`);
    for (const iv of ivs) {
      if (iv.from >= iv.toExclusive) out.push(`${id}: 長さ0以下の区間 ${iv.from}`);
      if (iv.classification === "アジア特別枠" && e.season < "2020-21") out.push(`${id}: 制度ができる前のアジア特別枠`);
    }
  }
  return out;
}
