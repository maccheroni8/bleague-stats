// 全選手スタッツの保存の窓から画像を書き出す（手で実行する確認用）
// 使い方:
//   node scripts/export-players-list-image.mjs <サイトのURL（末尾 /）> <出力フォルダ> <URLのクエリ（? の後ろ）> [width（既定1280）] [保存するタブ（窓の表記をカンマ区切り。既定は開いているタブ）] [載せる行（「上位10人」など）]
//   例: node scripts/export-players-list-image.mjs http://localhost:5191/bleague-stats/ ../out "season=2025-26" 375 "Traditional,Scoring %：得点構成" 上位20人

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

const [base, outDir, query = "", widthArg = "1280", tabsArg = "", rowsArg = ""] = process.argv.slice(2);
if (!base || !outDir) {
  console.error("使い方: node scripts/export-players-list-image.mjs <サイトのURL> <出力フォルダ> <クエリ> [width] [タブ] [載せる行]");
  process.exit(2);
}
const { chromium } = loadPlaywright();
const executablePath = chromiumPath();
const browser = await chromium.launch(executablePath ? { executablePath } : {});
const width = Number(widthArg);
const page = await browser.newPage({ viewport: { width, height: 900 }, acceptDownloads: true });
page.on("pageerror", (e) => console.error("pageerror:", e.message));
await page.goto(`${base}#/players${query ? `?${query}` : ""}`, { waitUntil: "networkidle" });
await page.locator(".players-save-target table, .players-save-target .empty-message").first().waitFor({ timeout: 90000 });
await page.getByRole("button", { name: "保存", exact: true }).click();
const imageItem = page.getByRole("menuitem", { name: "画像", exact: true });
if (await imageItem.count()) await imageItem.click();
const dialog = page.getByRole("dialog");
console.log("窓の中:", (await dialog.innerText()).replace(/\n+/g, " / "));
if (tabsArg) {
  const items = dialog.locator(".export-multi-item:not(.export-multi-all) input");
  const n = await items.count();
  for (let i = 0; i < n; i += 1) if (await items.nth(i).isChecked()) await items.nth(i).uncheck();
  for (const label of tabsArg.split(",")) {
    const box = dialog.locator(".export-multi-item").filter({ hasText: label }).first().locator("input");
    if (await box.isEnabled()) await box.check();
    else console.log("選べない:", label);
  }
}
if (rowsArg) await dialog.getByRole("group", { name: "載せる行" }).getByRole("button", { name: rowsArg }).click();
mkdirSync(resolve(outDir), { recursive: true });
const downloads = [];
page.on("download", (d) => downloads.push(d));
const expected = await dialog.locator(".export-multi-item:not(.export-multi-all) input:checked").count();
await dialog.getByRole("button", { name: "保存する" }).click();
const started = Date.now();
while (downloads.length < Math.max(1, expected) && Date.now() - started < 300000) await page.waitForTimeout(500);
for (const d of downloads) {
  const file = resolve(outDir, d.suggestedFilename());
  await d.saveAs(file);
  console.log("保存:", d.suggestedFilename(), pngSize(file).join("×"));
}
const errorText = await page.locator(".export-notice, .error-message").allInnerTexts();
if (errorText.length) console.log("画面の案内:", errorText.join(" | "));
await browser.close();
