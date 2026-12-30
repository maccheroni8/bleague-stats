// data/ 配下のファイル入出力とシーズン/パス解決ユーティリティ。
//
// 全JSONは`.json.gz`としてgzip圧縮保存する（DESIGN.md 8-3章）。呼び出し側は従来通り
// 拡張子`.json`のパスを渡せばよく、圧縮・伸長はこのモジュール内で透過的に行う
// （実体ファイル名の`.gz`付与・削除もここに閉じる）。

import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { gzipSync, gunzipSync } from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Category, StoredGame } from "../../shared/types.ts";
import { withChronologicalPlayByPlays } from "../../shared/pbpOrder.ts";
import { applyBoxscoreNameFills } from "../../shared/boxscoreNameFills.ts";
import { hasRealGameData } from "../../shared/gameRealData.ts";

const SCRIPTS_DIR = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.resolve(SCRIPTS_DIR, "..", "..", "data");

/** Game.Year（シーズン開始年）から "2025-26" 形式のシーズン文字列を作る */
export function seasonFromYear(year: number): string {
  return `${year}-${String(year + 1).slice(-2)}`;
}

/**
 * シーズンのデータ保存先ディレクトリ名を解決する（DESIGN.md 14-5章の案A）。
 * "premier"（B.PREMIER）は既存の`data/{season}/`のまま無変更（後方互換）。
 * それ以外のカテゴリは`data/{season}/{category}/`にサブディレクトリを切る
 */
export function seasonDirName(season: string, category: Category = "premier"): string {
  return category === "premier" ? season : path.join(season, category);
}

export function gamesDir(season: string, category: Category = "premier"): string {
  return path.join(DATA_DIR, seasonDirName(season, category), "games");
}

/** 論理パス（`.json`）を返す。実体ファイルは`.json.gz`だが、呼び出し側はこちらだけ意識すればよい */
export function gameFilePath(season: string, scheduleKey: string | number, category: Category = "premier"): string {
  return path.join(gamesDir(season, category), `${scheduleKey}.json`);
}

function gzPathOf(filePath: string): string {
  return `${filePath}.gz`;
}

async function writeJsonGz(filePath: string, data: unknown, pretty = true): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  // pretty=false は列ごとに数値を並べた大きなファイル用（字下げを付けると、1つの数値ごとに1行になり大きくなる）
  const json = `${pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data)}\n`;
  await writeFile(gzPathOf(filePath), gzipSync(Buffer.from(json, "utf-8")));
}

async function readJsonGz<T>(filePath: string): Promise<T | null> {
  const gzPath = gzPathOf(filePath);
  if (!existsSync(gzPath)) return null;
  const compressed = await readFile(gzPath);
  const json = gunzipSync(compressed).toString("utf-8");
  return JSON.parse(json) as T;
}

/** 試合ファイル1つを、保存されたまま読む（PBPは並べ替えない。取り込みの変更検知・見張りの一覧が、APIの返り値と保存済みの生データを比べるため。shared/pbpOrder.ts） */
export async function readGameFile(filePath: string): Promise<StoredGame | null> {
  return readJsonGz<StoredGame>(filePath);
}

export async function writeGameFile(filePath: string, data: StoredGame): Promise<void> {
  await writeJsonGz(filePath, data);
}

/**
 * 生データ（games/）が既に存在するScheduleKeyの集合を返す（ファイル一覧のみ、中身は読まない軽量版）。
 * scrape-schedule.tsが「まだ生データが無い試合＝開催予定」を判定するために使う
 */
export async function listStoredScheduleKeys(season: string, category: Category = "premier"): Promise<Set<string>> {
  const dir = gamesDir(season, category);
  if (!existsSync(dir)) return new Set();
  const files = await readdir(dir);
  return new Set(files.filter((f) => f.endsWith(".json.gz")).map((f) => f.replace(/\.json\.gz$/, "")));
}

/**
 * 生データがあるScheduleKeyのうち、「本物の生データ」（shared/gameRealData.ts）だけの集合と、空の枠だけの集合を返す（中身を読む）。
 * 中止の判定（空の枠は、日程に「試合中止」のカードがあれば中止にする。本物の生データがある試合は中止にしない）に使う
 */
export async function classifyStoredGames(
  season: string,
  category: Category = "premier",
): Promise<{ real: Set<string>; emptyFrames: Map<string, string> }> {
  const real = new Set<string>();
  const emptyFrames = new Map<string, string>();
  const dir = gamesDir(season, category);
  if (!existsSync(dir)) return { real, emptyFrames };
  for (const f of (await readdir(dir)).filter((x) => x.endsWith(".json.gz"))) {
    const key = f.replace(/\.json\.gz$/, "");
    const game = JSON.parse(gunzipSync(await readFile(path.join(dir, f))).toString("utf-8")) as StoredGame;
    if (hasRealGameData(game)) real.add(key);
    else emptyFrames.set(key, game.date);
  }
  return { real, emptyFrames };
}

/** schedule.json の cancelledGames のScheduleKey（無ければ空）。集計・検証が中止の試合を外すために使う */
export async function readCancelledScheduleKeys(season: string, category: Category = "premier"): Promise<Set<string>> {
  const file = await readJsonGz<{ cancelledGames?: { scheduleKey: string }[] }>(path.join(DATA_DIR, seasonDirName(season, category), "schedule.json"));
  return new Set((file?.cancelledGames ?? []).map((g) => String(g.scheduleKey)));
}

/**
 * シーズンに保存済みの全試合ファイルを読み込む（aggregate.ts等で使用）。
 * PBPは時系列に並べ直してから返す（メモリ上だけ。保存済みのファイルは変えない。2020-21以降の延長戦は公式の配列が時系列にならない。
 * shared/pbpOrder.ts・DESIGN.md 212章）。選手ID・氏名が空の行のうち、手で補う一覧（shared/boxscoreNameFills.ts）に当たる行には、その選手を入れる（256章）。
 * 取り込みの変更検知と見張りの一覧は、並べ替えも補いもしない `readGameFile` を使う
 */
export async function readAllGames(season: string, category: Category = "premier"): Promise<StoredGame[]> {
  const dir = gamesDir(season, category);
  if (!existsSync(dir)) return [];
  // 読む順はファイル名の順（文字の順）に固定する。2025-26 以前のシーズンの選手名は、この順で最初に出た試合の名前（DESIGN.md 591章）
  const files = (await readdir(dir)).filter((f) => f.endsWith(".json.gz")).sort();
  const games: StoredGame[] = [];
  // 中止の試合（公式の日程に「試合中止」のカードがある試合）の空の枠は、集計・検証の対象にしない（DESIGN.md 411章）。
  // 本物の生データがある試合は、日程が中止でも外さない
  const cancelled = await readCancelledScheduleKeys(season, category);
  for (const file of files) {
    const compressed = await readFile(path.join(dir, file));
    const stored = JSON.parse(gunzipSync(compressed).toString("utf-8")) as StoredGame;
    if (cancelled.has(file.replace(/\.json\.gz$/, "")) && !hasRealGameData(stored)) continue;
    // 手で補う選手（shared/boxscoreNameFills.ts。DESIGN.md 256章）を当ててから、プレーバイプレーを時系列に並べる
    games.push(withChronologicalPlayByPlays(applyBoxscoreNameFills(stored)));
  }
  return games;
}

export async function writeJson(filePath: string, data: unknown): Promise<void> {
  await writeJsonGz(filePath, data);
}

/**
 * 前回のファイルと比べ、ignoreKeys（作った時刻等）以外の内容が同じなら書き換えない。書き換えたら true。
 * 夜間実行の歴代記録バッチで、データに変化が無い日に余計なコミット・デプロイを起こさないために使う（DESIGN.md 143-4）
 */
export async function writeJsonIfChanged(
  filePath: string,
  data: Record<string, unknown>,
  ignoreKeys: string[] = ["generatedAt"],
  pretty = true,
): Promise<boolean> {
  const strip = (o: Record<string, unknown>) => JSON.stringify(Object.fromEntries(Object.entries(o).filter(([k]) => !ignoreKeys.includes(k))));
  const existing = await readJsonGz<Record<string, unknown>>(filePath);
  if (existing && strip(existing) === strip(data)) return false;
  await writeJsonGz(filePath, data, pretty);
  return true;
}

/**
 * バイナリファイル（ロゴ・選手写真等）をそのまま保存する。PNG/WebPは既に圧縮済みの
 * フォーマットなのでJSONと違いgzip化はしない
 */
export async function writeBinaryFile(filePath: string, data: Buffer): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, data);
}

export function fileExists(filePath: string): boolean {
  return existsSync(filePath);
}

/** ファイルが無ければnullを返す汎用JSON読み込み（players-master.json等、単一ファイルもの向け） */
export async function readJson<T>(filePath: string): Promise<T | null> {
  return readJsonGz<T>(filePath);
}
