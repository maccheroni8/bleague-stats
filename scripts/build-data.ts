// 導出データ（B。scripts/lib/dataLayout.ts）を、元データ（A）から作る。デプロイ（.github/workflows/deploy.yml）と、手元で画面を確認するときの両方で使う（DESIGN.md 206章）。
//
// 使い方:
//   npm run build:data                                 全シーズンのシーズンごとの集計 → 全シーズンをまたぐ集計
//   npm run build:data -- --season 2026-27             そのシーズン（と、導出データがまだ無いシーズン）→ 全シーズンをまたぐ集計
//   npm run build:data -- --season 2026-27 --season-only   そのシーズンのシーズンごとの集計だけ（全体は作らない。デプロイの過去シーズンの作成用）
//   npm run build:data -- --cross-only                 全シーズンをまたぐ集計だけ
//   npm run build:data -- --if-missing                 導出データが無いシーズン・全体だけ作る（npm run dev の起動前に自動で呼ぶ）
//   npm run build:data -- --clean                      導出データをすべて消してから作る
//   npm run build:data -- plan                         デプロイ用: 現在のシーズンと、過去シーズンごとの保存キーを出力する
//   npm run build:data -- key 2024-25                  そのシーズンの保存キー（元データ・シーズンをまたいで読む元データ・集計のコードの内容から作る）
//   npm run build:data -- export 2024-25 <出力先>       そのシーズンの導出データを <出力先>/data/ 以下に写す（デプロイの保存・受け渡し用）
//   npm run build:data -- restore <保存先>             保存先（manifest.json と data/）から、保存キーが今と同じ過去シーズンの導出データを data/ に戻し、作り直すシーズンを出力する
//   npm run build:data -- save <保存先>                過去シーズンすべての導出データと保存キー（manifest.json）を保存先に書く
//   npm run build:data -- clean                        導出データをすべて消す（デプロイは、リポジトリに残っている導出データに左右されないよう、作る前に必ず呼ぶ）
//   npm run build:data -- check-layout                 data/ の全ファイルが A か B に仕分け済みかを確かめる
//   npm run build:data -- check-staged                 ステージ済み（git add 済み）の data/ のファイルに、導出データ・仕分け外が混ざっていないかを確かめる（夜間実行のコミット前）
//
// シーズンごとの集計: aggregate（B.PREMIER と、あれば B.ONE）→ 1試合行の索引 → 選手の1試合の記録（シーズン。索引から作る）→ 比較用のリーグ平均
// 全シーズンをまたぐ集計: 収録シーズンの一覧 → チーム歴代 → キャリア → ルーキーの対象シーズン → 個人歴代 → 選手の1試合の記録（歴代）

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { appendFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { currentSeason } from "./lib/season.ts";
import { isMainModule } from "./lib/isMain.ts";
import {
  BUILD_CODE_ENTRIES,
  BUILD_CODE_EXTRA_FILES,
  GLOBAL_DERIVED_ENTRIES,
  ONE_GLOBAL_DERIVED_ENTRIES,
  SEASON_BUILD_GLOBAL_INPUTS,
  SEASON_DIR_PATTERN,
  SEASON_RAW_ENTRIES,
  classifyDataPath,
  derivedGitignorePatterns,
  missingSeasonDerived,
  seasonDerivedPaths,
} from "./lib/dataLayout.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = path.join(ROOT, "data");

/** 生データ（games/ か、B.ONE の one/games/）が1件でもある収録シーズン（古い順。DESIGN.md 295章） */
function seasonsWithGames(): string[] {
  return readdirSync(DATA, { withFileTypes: true })
    .filter((e) => e.isDirectory() && SEASON_DIR_PATTERN.test(e.name))
    .map((e) => e.name)
    .filter((s) => hasGameFiles(path.join(DATA, s, "games")) || hasOne(s))
    .sort();
}

function hasGameFiles(dir: string): boolean {
  return existsSync(dir) && readdirSync(dir).some((f) => f.endsWith(".json.gz"));
}

function hasOne(season: string): boolean {
  return hasGameFiles(path.join(DATA, season, "one", "games"));
}

/** そのシーズンの導出データが作成済みか。シーズンごとの導出データ（SEASON_DERIVED_ENTRIES）がすべてあること（scripts/lib/dataLayout.ts の missingSeasonDerived） */
function seasonBuilt(season: string): boolean {
  return missingSeasonDerived(DATA, season, existsSync).length === 0;
}

// ---- 保存キー ----

function listFiles(abs: string): string[] {
  if (!existsSync(abs)) return [];
  const st = statSync(abs);
  if (st.isFile()) return [abs];
  const out: string[] = [];
  for (const name of readdirSync(abs).sort()) {
    if (name === ".DS_Store") continue;
    out.push(...listFiles(path.join(abs, name)));
  }
  return out;
}

/** 入口のファイルから、相対パスの import（export … from・動的 import を含む）でたどれるファイルすべて（node_modules の外部パッケージはたどらない） */
export function importClosure(entries: readonly string[]): string[] {
  const seen = new Set<string>();
  const stack = entries.map((e) => path.join(ROOT, e));
  const importPattern = /(?:import|export)\s[^"'`]*?from\s*["']([^"']+)["']|import\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;
  while (stack.length > 0) {
    const file = stack.pop()!;
    if (seen.has(file) || !existsSync(file)) continue;
    seen.add(file);
    const text = readFileSync(file, "utf-8");
    for (const m of text.matchAll(importPattern)) {
      // 型だけの import（import type … / export type …）は実行時に消えるので、たどらない
      if (/^(?:import|export)\s+type\s/.test(m[0])) continue;
      const spec = m[1] ?? m[2] ?? m[3];
      if (!spec || !spec.startsWith(".")) continue;
      const base = path.resolve(path.dirname(file), spec);
      for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")]) {
        if (existsSync(candidate) && statSync(candidate).isFile()) {
          stack.push(candidate);
          break;
        }
      }
    }
  }
  return [...seen].sort();
}

/** 保存キーに含める集計のコードのファイル */
function codeFiles(): string[] {
  return [...importClosure(BUILD_CODE_ENTRIES), ...BUILD_CODE_EXTRA_FILES.map((f) => path.join(ROOT, f)).filter((f) => existsSync(f))];
}

/**
 * シーズンをまたいで読む元データ（SEASON_BUILD_GLOBAL_INPUTS）の中身のハッシュ。.json.gz は、展開して JSON として読み直した内容で取る。
 * 同じ内容でも gzip の圧縮結果（バイト）だけが違うことがある（players-master で実際に起きた。DESIGN.md 206-4章）ため、バイトでは取らない。
 * JSON として読めないファイルはバイトで取る
 */
function globalInputDigest(file: string): Buffer {
  const bytes = readFileSync(file);
  if (!file.endsWith(".json.gz")) return createHash("sha256").update(bytes).digest();
  try {
    return createHash("sha256").update(JSON.stringify(JSON.parse(gunzipSync(bytes).toString("utf-8")))).digest();
  } catch {
    return createHash("sha256").update(bytes).digest();
  }
}

/**
 * そのシーズンの保存キー（導出データの保存の名前に使う）。シーズンの元データ（バイト）・シーズンをまたいで読む元データ（内容）・集計のコードから作る。
 * dataDir は検証用（scripts/validate-season-key.ts が、一時の data/ で試すときに渡す）
 */
export function seasonKey(season: string, dataDir: string = DATA): string {
  const files: string[] = [];
  for (const base of [path.join(dataDir, season), path.join(dataDir, season, "one")]) {
    for (const e of SEASON_RAW_ENTRIES) files.push(...listFiles(path.join(base, e)));
  }
  const globalFiles: string[] = [];
  for (const e of SEASON_BUILD_GLOBAL_INPUTS) globalFiles.push(...listFiles(path.join(dataDir, e)));
  files.push(...codeFiles());
  const hash = createHash("sha256");
  for (const f of [...files, ...globalFiles]) {
    hash.update(`${path.relative(ROOT, f)}\0`);
    hash.update(globalFiles.includes(f) ? globalInputDigest(f) : createHash("sha256").update(readFileSync(f)).digest());
  }
  return hash.digest("hex").slice(0, 32);
}

// ---- 作成 ----

interface StepTiming {
  label: string;
  seconds: number;
}
const timings: StepTiming[] = [];

function run(label: string, command: string, args: string[]): void {
  const started = Date.now();
  console.log(`\n▶ ${label}`);
  const r = spawnSync(command, args, { cwd: ROOT, stdio: "inherit" });
  const seconds = (Date.now() - started) / 1000;
  timings.push({ label, seconds });
  if (r.status !== 0) {
    console.error(`✗ 失敗: ${label}（終了コード ${r.status ?? "なし"}）`);
    process.exit(1);
  }
}

function node(label: string, script: string, ...args: string[]): void {
  run(label, process.execPath, ["--experimental-strip-types", path.join("scripts", script), ...args]);
}

type Step = [label: string, command: string, args: string[]];

/** そのシーズン・リーグの集計の手順。B.ONE は同じ手順に --category one を付ける（data/{season}/one/。DESIGN.md 295章） */
function seasonSteps(season: string, category: "premier" | "one"): Step[] {
  const cat = category === "one" ? ["--category", "one"] : [];
  const name = category === "one" ? `${season} B.ONE` : season;
  const nodeStep = (label: string, script: string, ...args: string[]): Step => [label, process.execPath, ["--experimental-strip-types", path.join("scripts", script), ...args]];
  return [
    nodeStep(`${name} 集計`, "aggregate.ts", "--season", season, ...cat),
    nodeStep(`${name} 1試合行の索引`, "aggregate-game-index.ts", "--season", season, ...cat),
    [`${name} ピリオド別の索引`, "npm", ["run", "--silent", "aggregate:period-index", "--", "--season", season, ...cat]], // 1試合行の索引に結び付けるので、その後（225章）
    nodeStep(`${name} Time to Shot の導出データ`, "aggregate-tts-index.ts", "--season", season, ...cat), // 1試合行の索引に結び付ける
    nodeStep(`${name} ファウルの導出データ`, "aggregate-fouls-index.ts", "--season", season, ...cat), // 1試合行の索引の試合の並び・チーム辞書を使う
    nodeStep(`${name} 反則ポイントの導出データ`, "aggregate-foul-points.ts", "--season", season, ...cat), // 同上（416章）
    nodeStep(`${name} 得点差の推移`, "aggregate-margin-timeline.ts", "--season", season, ...cat), // 試合の生データだけから作る（553章）
    nodeStep(`${name} 選手の1試合の記録`, "aggregate-player-game-records.ts", "--season", season, ...cat), // 上位20位は索引から作る（221章）
    [`${name} 比較用のリーグ平均`, "npm", ["run", "--silent", "aggregate:league-compare", "--", "--season", season, ...cat]],
  ];
}

/** B.ONE の作成が失敗した今のシーズン（B.PREMIER の作成・公開は続ける。末尾で通知する） */
const oneFailures: string[] = [];

/**
 * 今のシーズンの B.ONE の手順は、失敗しても B.PREMIER を止めない（そのシーズンの B.ONE の導出データを消して続け、最後に通知する）。
 * 過去のシーズンは保存して使い回すので、B.ONE も失敗したら止める（欠けた導出データを保存しない）
 */
function buildOne(season: string): void {
  const soft = season >= currentSeason();
  for (const [label, command, args] of seasonSteps(season, "one")) {
    if (!soft) {
      run(label, command, args);
      continue;
    }
    const started = Date.now();
    console.log(`\n▶ ${label}`);
    const r = spawnSync(command, args, { cwd: ROOT, stdio: "inherit" });
    timings.push({ label, seconds: (Date.now() - started) / 1000 });
    if (r.status !== 0) {
      console.error(`✗ 失敗: ${label}（終了コード ${r.status ?? "なし"}）。このシーズンの B.ONE の導出データを消して、B.PREMIER の作成を続けます`);
      for (const p of seasonDerivedPaths(DATA, season)) if (p.startsWith(path.join(DATA, season, "one") + path.sep)) rmSync(p, { recursive: true, force: true });
      oneFailures.push(season);
      return;
    }
  }
}

function buildSeason(season: string): void {
  if (hasGameFiles(path.join(DATA, season, "games"))) for (const [label, command, args] of seasonSteps(season, "premier")) run(label, command, args);
  if (hasOne(season)) buildOne(season);
}

/**
 * B.ONE（旧B2＋B.ONE）の全シーズンをまたぐ集計の1手順（data/one/。DESIGN.md 506-14章）。失敗しても B.PREMIER を止めず、
 * B.ONE の全体の導出データを消して続け、最後に通知する（今のシーズンの B.ONE の失敗と同じ扱い）
 */
function oneCrossStep(label: string, script: string): boolean {
  const started = Date.now();
  console.log(`\n▶ ${label}（B.ONE）`);
  const r = spawnSync(process.execPath, ["--experimental-strip-types", path.join("scripts", script), "--category", "one"], { cwd: ROOT, stdio: "inherit" });
  timings.push({ label: `${label}（B.ONE）`, seconds: (Date.now() - started) / 1000 });
  if (r.status === 0) return true;
  console.error(`✗ 失敗: ${label}（B.ONE。終了コード ${r.status ?? "なし"}）。B.ONE の全体の導出データを消して、B.PREMIER の作成を続けます`);
  for (const e of ONE_GLOBAL_DERIVED_ENTRIES) rmSync(path.join(DATA, "one", e), { force: true });
  oneFailures.push("全シーズン");
  return false;
}

function buildCross(): void {
  node("収録シーズンの一覧・選手ごとの最新シーズン", "aggregate.ts", "--index-only");
  node("チーム歴代記録", "aggregate-league-rankings.ts");
  node("選手のキャリア", "aggregate-player-careers.ts");
  // B.ONE（旧B2＋B.ONE）の歴代・キャリア。ルーキーの判定が B.ONE の在籍シーズンを読むので、ルーキーより前に作る
  const oneOk = oneCrossStep("チーム歴代記録", "aggregate-league-rankings.ts") && oneCrossStep("選手のキャリア", "aggregate-player-careers.ts");
  node("ルーキーの対象シーズン", "aggregate-rookie-eligibility.ts"); // 選手のキャリア・選手の試合ログ・所属履歴から作る（214・215章）
  node("個人歴代記録", "aggregate-league-player-rankings.ts");
  node("選手の1試合の記録（歴代）", "aggregate-league-player-game-records.ts");
  node("歴代最強ラインナップ", "aggregate-best-lineups.ts"); // 2〜5人の組（370章）
  if (oneOk) {
    void (
      oneCrossStep("個人歴代記録", "aggregate-league-player-rankings.ts") &&
      oneCrossStep("選手の1試合の記録（歴代）", "aggregate-league-player-game-records.ts") &&
      oneCrossStep("歴代最強ラインナップ", "aggregate-best-lineups.ts")
    );
  }
}

function cleanDerived(): void {
  for (const e of GLOBAL_DERIVED_ENTRIES) rmSync(path.join(DATA, e), { force: true });
  for (const e of ONE_GLOBAL_DERIVED_ENTRIES) rmSync(path.join(DATA, "one", e), { force: true });
  for (const entry of readdirSync(DATA, { withFileTypes: true })) {
    if (!entry.isDirectory() || !SEASON_DIR_PATTERN.test(entry.name)) continue;
    for (const p of seasonDerivedPaths(DATA, entry.name)) rmSync(p, { recursive: true, force: true });
  }
}

// ---- 仕分けの確認 ----

function walk(abs: string, rel: string, out: string[]): void {
  for (const e of readdirSync(abs, { withFileTypes: true })) {
    const childRel = rel ? `${rel}/${e.name}` : e.name;
    // 仕分けは先頭の階層で決まる（中身は見ない）ものは、ディレクトリ単位で確認する
    if (e.isDirectory()) {
      if (classifyDataPath(childRel) !== "unknown") continue;
      walk(path.join(abs, e.name), childRel, out);
    } else if (classifyDataPath(childRel) === "unknown") {
      out.push(childRel);
    }
  }
}

function checkLayout(): boolean {
  let ok = true;
  const unknown: string[] = [];
  walk(DATA, "", unknown);
  if (unknown.length > 0) {
    ok = false;
    console.error("A（元データ）にも B（導出データ）にも仕分けされていないファイルがあります。scripts/lib/dataLayout.ts に書き足してください:");
    for (const u of unknown.slice(0, 30)) console.error(`  data/${u}`);
    if (unknown.length > 30) console.error(`  …ほか${unknown.length - 30}件`);
  }
  const gitignorePath = path.join(ROOT, ".gitignore");
  const text = existsSync(gitignorePath) ? readFileSync(gitignorePath, "utf-8") : "";
  const begin = "# BEGIN 導出データ";
  const end = "# END 導出データ";
  if (text.includes(begin)) {
    const inner = text.slice(text.indexOf(begin), text.indexOf(end));
    const block = inner.slice(inner.indexOf("\n") + 1).split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
    const expected = derivedGitignorePatterns();
    if (JSON.stringify(block) !== JSON.stringify(expected)) {
      ok = false;
      console.error(".gitignore の「導出データ」の並びが、scripts/lib/dataLayout.ts と合っていません。`npm run build:data -- print-gitignore` の出力に置き換えてください");
    }
  } else {
    console.log("（.gitignore にまだ「導出データ」の並びがありません）");
  }
  if (ok) console.log("data/ の全ファイルが A か B に仕分け済みです");
  return ok;
}

// ---- 入口 ----

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const sub = args[0] && !args[0].startsWith("--") ? args[0] : undefined;

  if (sub === "clean") {
    cleanDerived();
    console.log("導出データをすべて消しました");
    return;
  }
  if (sub === "check-staged") {
    const r = spawnSync("git", ["diff", "--cached", "--name-only", "-z", "--", "data"], { cwd: ROOT, encoding: "utf-8" });
    if (r.status !== 0) throw new Error("git diff --cached に失敗しました");
    const bad = r.stdout.split("\0").filter(Boolean).map((f) => f.replace(/^data\//, "")).filter((rel) => {
      const kind = classifyDataPath(rel);
      return kind === "derived" || kind === "unknown";
    });
    if (bad.length > 0) {
      console.error("コミットに入れてはいけないファイル（導出データ、または仕分け外）がステージされています:");
      for (const b of bad.slice(0, 30)) console.error(`  data/${b}`);
      process.exitCode = 1;
    } else {
      console.log("ステージ済みのファイルは元データだけです");
    }
    return;
  }
  if (sub === "check-layout") {
    if (!checkLayout()) process.exitCode = 1;
    return;
  }
  if (sub === "print-gitignore") {
    console.log([`${"# BEGIN 導出データ"}（scripts/lib/dataLayout.ts から作る。手で直さない。デプロイのときに npm run build:data で作る）`, ...derivedGitignorePatterns(), "# END 導出データ"].join("\n"));
    return;
  }
  if (sub === "code-files") {
    // 保存キーに含める集計のコードのファイル（確認用）
    for (const f of codeFiles()) console.log(path.relative(ROOT, f));
    return;
  }
  if (sub === "key") {
    const season = args[1];
    if (!season) throw new Error("使い方: build-data.ts key 2024-25");
    console.log(seasonKey(season));
    return;
  }
  if (sub === "plan") {
    const current = currentSeason();
    const past = seasonsWithGames().filter((s) => s < current);
    const matrix = { include: past.map((season) => ({ season, key: seasonKey(season) })) };
    // 過去シーズンすべての保存キーをまとめたキー（保存の名前に使う。どれか1つでも変われば変わる）
    const allKey = createHash("sha256").update(matrix.include.map((m) => `${m.season}:${m.key}`).join("\n")).digest("hex").slice(0, 32);
    console.log(JSON.stringify({ current, allKey, ...matrix }, null, 2));
    const out = process.env.GITHUB_OUTPUT;
    if (out) {
      await appendFile(out, `current=${current}\nall_key=${allKey}\nmatrix=${JSON.stringify(matrix)}\n`);
    }
    return;
  }
  if (sub === "restore") {
    const dir = path.resolve(args[1] ?? "");
    if (!args[1]) throw new Error("使い方: build-data.ts restore <保存先>");
    const manifestPath = path.join(dir, "manifest.json");
    const manifest: Record<string, string> = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf-8")) : {};
    const current = currentSeason();
    const past = seasonsWithGames().filter((s) => s < current);
    const missing: string[] = [];
    for (const season of past) {
      if (manifest[season] !== seasonKey(season)) {
        missing.push(season);
        continue;
      }
      for (const p of seasonDerivedPaths(DATA, season)) {
        const src = path.join(dir, "data", path.relative(DATA, p));
        if (!existsSync(src)) continue;
        mkdirSync(path.dirname(p), { recursive: true });
        cpSync(src, p, { recursive: true });
      }
    }
    console.log(`保存から戻したシーズン: ${past.length - missing.length}／${past.length}。作り直すシーズン: ${missing.join(" ") || "なし"}`);
    const out = process.env.GITHUB_OUTPUT;
    if (out) await appendFile(out, `missing=${missing.join(" ")}\n`);
    return;
  }
  if (sub === "save") {
    const dir = path.resolve(args[1] ?? "");
    if (!args[1]) throw new Error("使い方: build-data.ts save <保存先>");
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    const current = currentSeason();
    const manifest: Record<string, string> = {};
    for (const season of seasonsWithGames().filter((s) => s < current)) {
      manifest[season] = seasonKey(season);
      for (const p of seasonDerivedPaths(DATA, season)) {
        if (!existsSync(p)) continue;
        const dest = path.join(dir, "data", path.relative(DATA, p));
        mkdirSync(path.dirname(dest), { recursive: true });
        cpSync(p, dest, { recursive: true });
      }
    }
    writeFileSync(path.join(dir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
    console.log(`${Object.keys(manifest).length}シーズンを ${args[1]} に保存しました`);
    return;
  }
  if (sub === "export") {
    const season = args[1];
    const outDir = args[2];
    if (!season || !outDir) throw new Error("使い方: build-data.ts export 2024-25 <出力先>");
    let n = 0;
    for (const p of seasonDerivedPaths(DATA, season)) {
      if (!existsSync(p)) continue;
      const dest = path.join(path.resolve(outDir), "data", path.relative(DATA, p));
      mkdirSync(path.dirname(dest), { recursive: true });
      cpSync(p, dest, { recursive: true });
      n += 1;
    }
    console.log(`${season}: ${n}件を ${outDir}/data/ に写しました`);
    return;
  }
  if (sub) throw new Error(`知らないサブコマンド: ${sub}`);

  if (args.includes("--clean")) cleanDerived();

  const started = Date.now();
  const seasonIdx = args.indexOf("--season");
  const only = seasonIdx >= 0 ? args[seasonIdx + 1] : undefined;
  const ifMissing = args.includes("--if-missing");
  const all = seasonsWithGames();
  let targets: string[];
  if (only) {
    if (!all.includes(only)) throw new Error(`生データがあるシーズンではありません: ${only}`);
    // 指定したシーズンのほかに、導出データがまだ無いシーズンも作る（全体の集計が全シーズンを読むため）
    targets = args.includes("--season-only") ? [only] : all.filter((s) => s === only || !seasonBuilt(s));
  } else if (ifMissing) {
    targets = all.filter((s) => !seasonBuilt(s));
    for (const s of targets) console.log(`${s}: 導出データが足りません（${missingSeasonDerived(DATA, s, existsSync).join("・")}）`);
  } else {
    targets = all;
  }
  const crossOnly = args.includes("--cross-only");
  const seasonOnly = args.includes("--season-only");
  if (!crossOnly) for (const s of targets) buildSeason(s);
  const crossMissing =
    GLOBAL_DERIVED_ENTRIES.some((e) => !existsSync(path.join(DATA, e))) || ONE_GLOBAL_DERIVED_ENTRIES.some((e) => !existsSync(path.join(DATA, "one", e)));
  const needCross = !seasonOnly && (!ifMissing || targets.length > 0 || crossMissing);
  if (needCross) buildCross();
  else if (ifMissing) console.log("導出データは作成済みです");

  const total = (Date.now() - started) / 1000;
  console.log(`\n== 所要時間 ==`);
  for (const t of timings) console.log(`${t.seconds.toFixed(1).padStart(6)}秒  ${t.label}`);
  console.log(`${total.toFixed(1).padStart(6)}秒  合計`);
  if (oneFailures.length > 0) {
    // デプロイは ONE_BUILD_FAILURE_FILE に書かれたシーズンを見て、公開のあとで失敗として通知する（.github/workflows/deploy.yml）
    console.error(`::error title=B.ONE build failed::B.ONE の導出データの作成が失敗しました（${oneFailures.join("・")}）。B.PREMIER は作成済みです`);
    const failureFile = process.env.ONE_BUILD_FAILURE_FILE;
    if (failureFile) await appendFile(failureFile, `${oneFailures.join("\n")}\n`);
  }
}

if (isMainModule(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
