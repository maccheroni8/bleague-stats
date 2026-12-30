// 懲罰の発表の「要確認」を GitHub の Issue で知らせる（DESIGN.md 588章）。深夜の自動更新が、台帳のコミットのあとに実行する。
// Issue は公開されるので、書くのは公式発表の題名・発表日・リンク・読めなかった理由だけ。担当者を付けて、GitHub の通知が届くようにする。
// 要確認がある間は Issue を1件だけ開いておき（中身が変わったら書き直し、増えたらその発表だけをコメントする）、無くなったら閉じる。
// 人が閉じた Issue に載っている発表は、要確認のままでも立て直さない（同じ件で何件も作らない）。
// gh（GitHub の公式コマンド）と、環境変数 GH_TOKEN・GITHUB_REPOSITORY を使う。--dry-run は本文を出すだけ。

import { execFileSync } from "node:child_process";
import path from "node:path";
import { readLedger } from "./lib/penaltyLedger.ts";
import { RELEASES_DIR, readReleaseFile } from "./lib/penaltyReleaseFetch.ts";
import { pendingReviews } from "./lib/penaltyUpdate.ts";

const LABEL = "foul-points-review";
const ASSIGNEE = "maccheroni8";
const gh = (...args: string[]) => execFileSync("gh", args, { encoding: "utf8" }).trim();
/** 発表の文をそのまま載せると「#35」が Issue へのリンクになるなどするので、記号を全角にする */
const plain = (s: string) => s.replace(/#/g, "＃").replace(/@/g, "＠").replace(/[<>`|*_[\]\r\n]/g, " ");

interface Item { url: string; text: string }
const items: Item[] = [];
for (const p of pendingReviews(await readLedger())) {
  const { title } = await readReleaseFile(path.join(RELEASES_DIR, `${p.newsId}.txt`));
  items.push({ url: p.url, text: `- 題名: ${plain(title)}\n  - 発表日: ${p.announced}\n  - リンク: ${p.url}\n  - 読めなかった理由: ${plain(p.reason)}` });
}
const bodyOf = (list: Item[]) => list.map((i) => i.text).join("\n");
/** 本文にその発表が載っているか（id の前方一致で別の発表と取り違えない） */
const has = (body: string, url: string) => body.split(/\s+/).includes(url);

if (process.argv.includes("--dry-run")) {
  console.log(items.length > 0 ? bodyOf(items) : "要確認はありません");
} else {
  const repo = ["--repo", process.env.GITHUB_REPOSITORY ?? ""];
  const issues = JSON.parse(gh("issue", "list", ...repo, "--label", LABEL, "--state", "all", "--limit", "200", "--json", "number,body,state")) as { number: number; body: string; state: string }[];
  const open = issues.find((i) => i.state === "OPEN");
  const closed = issues.filter((i) => i.state !== "OPEN");
  const targets = items.filter((i) => (open && has(open.body, i.url)) || !closed.some((c) => has(c.body, i.url)));
  const body = bodyOf(targets);
  if (targets.length === 0) {
    if (open) gh("issue", "close", String(open.number), ...repo);
    console.log(open ? `要確認が無くなったので Issue ${open.number} を閉じました` : `知らせる要確認はありません（要確認 ${items.length} 件）`);
  } else if (!open) {
    gh("label", "create", LABEL, ...repo, "--description", "反則ポイント: 読み切れなかった懲罰の発表", "--color", "D93F0B", "--force");
    console.log(gh("issue", "create", ...repo, "--label", LABEL, "--assignee", ASSIGNEE, "--title", "懲罰の発表の確認が必要です（反則ポイント）", "--body", body));
  } else if (open.body.replace(/\r/g, "").trim() !== body.trim()) {
    const added = targets.filter((i) => !has(open.body, i.url));
    gh("issue", "edit", String(open.number), ...repo, "--body", body);
    if (added.length > 0) gh("issue", "comment", String(open.number), ...repo, "--body", bodyOf(added));
    console.log(`Issue ${open.number} を更新しました（新しい要確認 ${added.length} 件）`);
  } else console.log(`要確認 ${targets.length} 件（Issue ${open.number} は作成済み）`);
}
