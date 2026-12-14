// サイト上部（DESIGN.md 530章）がページごとにずれないことの検証。npm run validate:header
// 1. 上部の見た目の指定に、ページ側の目印（data-design・:has・ページのクラス）が付いていない
// 2. 上部の部品のクラスを使うのは上部の部品だけ
// 3. App.tsx は上部を AppHeader だけで描き、虫めがねは明暗の切り替えの左隣
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const root = join(import.meta.dirname, "..");
const read = (file: string) => readFileSync(join(root, file), "utf8");

let failures = 0;
const check = (ok: boolean, message: string) => {
  if (ok) return;
  failures++;
  console.error(`NG ${message}`);
};

const HEADER_CLASS = /\.(app-header|app-header-actions|app-title|app-nav|header-control|header-select|header-button|league-select|season-select|theme-toggle|site-search-button)(?![\w-])/;

// セレクタ（{ の前）を取り出して、上部のクラスを含むものを調べる
const css = read("src/index.css").replace(/\/\*[\s\S]*?\*\//g, "");
const selectors = [...css.matchAll(/([^{}]+)\{/g)]
  .flatMap((m) => (m[1] ?? "").split(/,(?![^(]*\))/))
  .map((s) => s.trim())
  .filter((s) => HEADER_CLASS.test(s));
check(selectors.length >= 10, `上部の指定が読み取れない（${selectors.length}件）`);
const ALLOWED_PREFIX = /^(:root\[data-theme="dark"\] )?\./;
for (const s of selectors) {
  const before = s.slice(0, s.search(HEADER_CLASS)).replace(/^:root\[data-theme="dark"\] /, "").trim();
  check(ALLOWED_PREFIX.test(s) && (before === "" || before === ".app-header") && !/data-design|:has\(/.test(s), `上部の見た目を条件つきで変えている: ${s}`);
}

const OWNERS = new Set(["src/components/AppHeader.tsx", "src/components/SiteSearch.tsx", "src/components/ThemeToggle.tsx"]);
const CLASS_ATTR = /className=[^\n]*\b(app-header|app-title|app-nav|header-control|header-select|header-button|season-select|theme-toggle|site-search-button)(?![\w-])/;
for (const entry of readdirSync(join(root, "src"), { recursive: true, encoding: "utf8" })) {
  if (!entry.endsWith(".tsx")) continue;
  const file = relative(root, join(root, "src", entry));
  if (OWNERS.has(file)) continue;
  check(!CLASS_ATTR.test(read(file)), `上部の部品のクラスを上部の外で使っている: ${file}`);
}

const app = read("src/App.tsx");
check(app.includes("<AppHeader") && !app.includes("<header"), "App.tsx は上部を AppHeader で描く");
const header = read("src/components/AppHeader.tsx");
check(/<SiteSearch \/>\s*<ThemeToggle \/>/.test(header), "虫めがねは明暗の切り替えの左隣");

if (failures) {
  console.error(`validate:header 失敗 ${failures}件`);
  process.exit(1);
}
console.log(`validate:header OK（上部の指定 ${selectors.length}件）`);
