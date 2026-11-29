// 使い方:
//   node scripts/export-player-save.mjs <サイトのURL（末尾 /）> <出力フォルダ> <選手ID> <シーズン> [width（既定1280）] [keys（カンマ区切り。既定は全部）]
//   例: node scripts/export-player-save.mjs http://localhost:5197/bleague-stats/ ../out 1034 2026-27 375

import { createRequire } from "node:module";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";


function loadPlaywright() {
  const dirs = [process.env.PLAYWRIGHT_DIR, process.cwd()].filter(Boolean);
  const npx = join(homedir(), ".npm/_npx");
  if (existsSync(npx)) for (const d of readdirSync(npx)) dirs.push(join(npx, d));
  for (const d of dirs) {
    try {
      return createRequire(join(d, "node_modules/"))("playwright");
    } catch {
      /* 次の場所 */
    }
  }
  console.error("playwright が見つかりません（npx playwright --version で一度入れるか、PLAYWRIGHT_DIR を渡してください）");
  process.exit(2);
}

function chromiumPath() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const cache = join(homedir(), "Library/Caches/ms-playwright");
  if (!existsSync(cache)) return undefined;
  const shell = readdirSync(cache).filter((d) => d.startsWith("chromium_headless_shell-")).sort().pop();
  if (!shell) return undefined;
  const p = join(cache, shell, "chrome-headless-shell-mac-arm64/chrome-headless-shell");
  return existsSync(p) ? p : undefined;
}

function pngSize(file) {
  const b = readFileSync(file);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}



const [base, outDir, playerId, season, widthArg = "1280", keysArg = ""] = process.argv.slice(2);
if (!base || !outDir || !playerId || !season) {
  console.error("使い方: node scripts/export-player-save.mjs <サイトのURL> <出力フォルダ> <選手ID> <シーズン> [width] [keys]");
  process.exit(2);
}
const LABELS = {
  header: "ヘッダー",
  season: "シーズン別成績",
  situational: "シチュエーション別成績",
  assist: "アシストの関係性",
  onoff: "オンコート／オフコート比較",
  quarter: "Q別スタッツ",
  played: "出場有無のスタッツ",
  foreign: "オンザコート割合",
  highs: "キャリアハイ",
};
const keys = keysArg ? keysArg.split(",") : Object.keys(LABELS);
const { chromium } = loadPlaywright();
const executablePath = chromiumPath();
const browser = await chromium.launch(executablePath ? { executablePath } : {});
const width = Number(widthArg);
const page = await browser.newPage({ viewport: { width, height: 900 }, acceptDownloads: true });
page.on("pageerror", (e) => console.error("pageerror:", e.message));
await page.goto(`${base}#/players/${playerId}?season=${season}`, { waitUntil: "networkidle" });
await page.locator(".player-header-columns").waitFor({ timeout: 60000 });
// キャリアハイ: 項目を1つ開いておく（開かないと保存できない）
if (keys.includes("highs")) {
  await page.getByRole("button", { name: "キャリアハイ", exact: true }).first().click();
  const card = page.locator(".career-high-label-clickable").first();
  await card.waitFor({ timeout: 60000 });
  await card.click();
  await page.getByRole("button", { name: "スタッツ", exact: true }).first().click();
}
await page.getByRole("button", { name: "保存", exact: true }).click();
const imageItem = page.getByRole("menuitem", { name: "画像", exact: true });
if (await imageItem.count()) await imageItem.click();
const dialog = page.getByRole("dialog");
console.log("窓の中:", (await dialog.innerText()).replace(/\n+/g, " / "));
// いったん全部のチェックを外し、選ぶものだけ入れる
const items = dialog.locator(".export-multi-item:not(.export-multi-all) input");
const n = await items.count();
for (let i = 0; i < n; i += 1) if (await items.nth(i).isChecked()) await items.nth(i).uncheck();
for (const k of keys) {
  const box = dialog.locator(".export-multi-item").filter({ hasText: LABELS[k] }).first().locator("input");
  if (await box.isEnabled()) await box.check();
  else console.log("選べない:", LABELS[k]);
}
mkdirSync(resolve(outDir), { recursive: true });
const downloads = [];
page.on("download", (d) => downloads.push(d));
await dialog.getByRole("button", { name: "保存する" }).click();
const expected = await page.evaluate(() => [...document.querySelectorAll(".export-multi-item:not(.export-multi-all) input")].filter((i) => i.checked).length);
const started = Date.now();
while (downloads.length < expected && Date.now() - started < 300000) await page.waitForTimeout(500);
for (const d of downloads) {
  const file = resolve(outDir, d.suggestedFilename());
  await d.saveAs(file);
  console.log("保存:", d.suggestedFilename(), pngSize(file).join("×"));
}
const errorText = await page.locator(".export-notice, .error-message").allInnerTexts();
if (errorText.length) console.log("画面の案内:", errorText.join(" | "));
await browser.close();
