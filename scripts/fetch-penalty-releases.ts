// 懲罰のリリース（bleague.jp のニュース「規約・規程違反による懲罰について」など）を取り、
// 根拠の本文を docs/foul-points/releases/{id}.txt に残し、出場停止の台帳 docs/foul-points/suspensions.json に行を足す。
// 反則ポイントの「出場停止」「コーチの退場（旧規程）」の元（DESIGN.md 416章・588章）。深夜の自動更新（update-stats.yml）が1日1回 --auto で実行する。
// このあと build-foul-penalties.ts を流すと、集計に使う表に反映される。
//
// 使い方:
//   node --experimental-strip-types scripts/fetch-penalty-releases.ts            # 前回の続き（台帳の最後の発表日の14日前）から今までの発表を確かめる
//   node --experimental-strip-types scripts/fetch-penalty-releases.ts --auto     # 自動の更新用。今のシーズンの行だけを足す・直す
//   node --experimental-strip-types scripts/fetch-penalty-releases.ts --since 2026-10-20  # この日までさかのぼる
//   node --experimental-strip-types scripts/fetch-penalty-releases.ts --reparse  # 問い合わせない。manual.json に書いた行と「要確認」の行だけを見直す
//
// はっきり読めない発表は集計に使わず「要確認」で残す（決まりは lib/penaltyAutoRead.ts）。読んで確かめたら manual.json に行を書く（対象外なら "rows": []）。
// 途中で失敗したら何も書かない（終了コード1。次の回が同じところから確かめ直す）。
// 問い合わせは scripts/lib/throttle.ts を通し、3.5秒の間隔をあける。取得済みの本文は取り直さない。

import { existsSync } from "node:fs";
import { appendFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createThrottledFetch, formatRequestCounts } from "./lib/throttle.ts";
import { RELEASES_DIR, readReleaseFile, releaseFileText } from "./lib/penaltyReleaseFetch.ts";
import { readLedger, readManualRows, writeLedger } from "./lib/penaltyLedger.ts";
import { gamesFromRaw } from "./lib/penaltyAutoRead.ts";
import { pendingReviews, planPenaltyUpdate } from "./lib/penaltyUpdate.ts";
import { currentSeason } from "./lib/season.ts";

const throttledFetch = createThrottledFetch(3500, "Mozilla/5.0 (bleague-stats personal scraper)");

async function fetchText(url: string): Promise<string> {
  const res = await throttledFetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

async function main() {
  const args = process.argv.slice(2);
  const sinceArg = args.indexOf("--since");
  const since = sinceArg >= 0 ? args[sinceArg + 1] : undefined;
  if (sinceArg >= 0 && !/^\d{4}-\d{2}-\d{2}$/.test(since ?? "")) throw new Error("--since は 2026-10-20 の形で指定してください");
  const releaseFile = (id: string) => path.join(RELEASES_DIR, `${id}.txt`);

  const result = await planPenaltyUpdate({
    ledger: await readLedger(),
    manual: await readManualRows(),
    fetchText,
    readSaved: async (id) => (existsSync(releaseFile(id)) ? readReleaseFile(releaseFile(id)) : null),
    gamesOn: gamesFromRaw(),
    currentSeason: args.includes("--auto") ? currentSeason() : null,
    since,
    offline: args.includes("--reparse"),
  });

  // ここまで全部そろってから書く
  if (result.changed) {
    await mkdir(RELEASES_DIR, { recursive: true });
    for (const r of result.releases) if (!existsSync(releaseFile(r.id))) await writeFile(releaseFile(r.id), releaseFileText(r));
    await writeLedger(result.ledger);
  }
  const pending = pendingReviews(result.ledger);
  const lines = [
    ...result.added.map((r) => `懲罰：${r.announced} ${r.club} ${r.person} 出場停止${r.suspensionGames}試合（${r.status}・${r.newsId}）`),
    ...pending.map((p) => `要確認：${p.announced} ${p.label}（${p.newsId}）${p.reason}${p.counting}`),
  ];
  console.log(`一覧 ${result.pages}ページ・新しい発表の本文 ${result.releases.length}件・台帳は${result.changed ? "更新" : "変化なし"}・${formatRequestCounts()}`);
  for (const l of lines) console.log(l);
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `changed=${result.changed}\n`);
  if (process.env.GITHUB_STEP_SUMMARY && lines.length > 0) await appendFile(process.env.GITHUB_STEP_SUMMARY, `### 懲罰の発表\n\n${lines.map((l) => `- ${l.replace(/[<>|@]/g, " ").replace(/#/g, "＃")}`).join("\n")}\n`);
}

await main();
