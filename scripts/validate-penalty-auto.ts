// 懲罰の発表の自動の取り込み（DESIGN.md 588章）の検証。外のサイトには問い合わせない。先に npm run build:data で作っておく（日付から試合を引くため）。
// 1. 保存済みの発表の本文を自動の決まりで読み直し、台帳と同じか（違うもの・自動では読まないものは、下の一覧にあるものだけ）
// 2. 作りものの一覧・本文で、読めない発表・2回目の発表・手で確認した行・接続の失敗・形の変化・見ていない期間などの動き
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import path from "node:path";
import { RELEASES_DIR, readReleaseFile, type ReleaseText } from "./lib/penaltyReleaseFetch.ts";
import { readLedger, type Ledger, type LedgerRow, type ManualRows } from "./lib/penaltyLedger.ts";
import { autoReadRelease, gamesFromSummary, strictSuspensionGames, type GamesOnDate } from "./lib/penaltyAutoRead.ts";
import { pendingReviews, planPenaltyUpdate, type PenaltyUpdateInput } from "./lib/penaltyUpdate.ts";

let checks = 0;

// 1. 過去の発表との照合。台帳は手で確かめて作ったもの。自動の決まりのほうが厳しいので「要確認」になるものがある
const EXPECTED_REVIEW: Record<string, string> = {
  "16494": "「最低1試合」の書き方",
  "16498": "「最低1試合」の書き方",
  "47949": "選手名の「べ」がひらがなで、試合の記録と違う",
  "127959": "2つの行為の合計3試合で、注記に内訳（1試合・2試合）がある",
  "306535": "2回目の発表の書き方だが、1回目の発表が無い",
  "543083": "2回目の発表の書き方だが、1回目の発表が無い（クラブ独自の出場停止を当てた）",
};
const EXPECTED_DIFF: Record<string, string> = {};
{
  const ledger = await readLedger();
  const gamesOn = gamesFromSummary();
  const FIELDS = ["season", "league", "competition", "incidentDate", "club", "person", "role", "suspensionGames", "ejected", "ejectionKind"] as const;
  let same = 0;
  let byHand = 0;
  const seen = new Set<string>();
  for (const f of readdirSync(RELEASES_DIR).filter((x) => x.endsWith(".txt"))) {
    const r = await readReleaseFile(path.join(RELEASES_DIR, f));
    const rows = ledger.rows.filter((x) => x.newsId === r.id);
    if (rows.length === 0 || rows.some((x) => x.status === "要確認" || x.reviewNote?.startsWith("手で確認"))) {
      byHand++;
      continue;
    }
    const [got] = await autoReadRelease(r, { gamesOn, currentSeason: null, ledgerRows: ledger.rows.filter((x) => x.announced <= r.date) });
    if (got!.status === "要確認") {
      assert.ok(EXPECTED_REVIEW[r.id], `${r.id}: 台帳にある発表が、自動の決まりでは要確認になりました（${got!.reviewNote}）`);
      seen.add(r.id);
      continue;
    }
    const diff = FIELDS.filter((k) => got![k] !== rows[0]![k]);
    if (rows.length !== 1 || diff.length > 0) {
      assert.ok(EXPECTED_DIFF[r.id], `${r.id}: 自動の読み取りが台帳と違います（${diff.join("・")}）`);
      seen.add(r.id);
    } else same++;
  }
  for (const id of [...Object.keys(EXPECTED_REVIEW), ...Object.keys(EXPECTED_DIFF)]) assert.ok(seen.has(id), `${id}: 例外の一覧にあるのに、ふつうに読めました（一覧から外す）`);
  console.log(`過去の発表: 台帳と同じ ${same}・例外 ${seen.size}・手で確認した行や対象外（照合しない） ${byHand}`);
  checks += same + seen.size;
}

// 2. 作りもの
const games: GamesOnDate = async (season, date) =>
  season === "2026-27" && date === "2026-12-05"
    ? [{ scheduleKey: "1", category: "premier", regular: true, teams: [{ id: "1", name: "東チーム", players: ["ジョン・スミス", "山田 太郎"] }, { id: "2", name: "西チーム", players: ["鈴木 一郎"] }] }]
    : [];
interface Fake { id: string; date: string; title: string; body?: string }
const release = (o: { id: string; date: string; who?: string; club?: string; act?: string; result: string }): Fake => {
  const who = o.who ?? "#1 ジョン・スミス選手";
  const club = o.club ?? "東チーム";
  return {
    id: o.id, date: o.date, title: `${club} ${who} 規約・規程違反による懲罰について`,
    body: ["● 懲罰対象", `${who}（${club}）`, "● 対象行為", o.act ?? "2026年12月5日(土)開催 2026-27シーズン B.PREMIERリーグ戦 東チームvs西チーム戦において、3Q残り37秒頃の危険行為を暴行行為と認定", "● 適用条項", "懲罰規程 第5条", "● 懲罰内容", o.result, "＜関連リンク＞"].join("\n"),
  };
};
const filler = (n: number, date: string): Fake[] => Array.from({ length: n }, (_, i) => ({ id: `9${date.replace(/-/g, "")}${i}`, date, title: `イベントのお知らせ${i}` }));
const listHtml = (items: Fake[]) => `<ul class="news">${items.map((i) => `<li class="news-item"><a class="news-item-link" href="https://www.bleague.jp/news_detail/id=${i.id}"><div><span class="news-item-date">${i.date.replace(/-/g, ".")}</span></span><div class="news-item-title"><span>${i.title}<span></div></div></a></li>`).join("\n")}</ul>`;
const detailHtml = (i: Fake) => `<span class="newsDetail-heading-date">${i.date.replace(/-/g, ".")}</span><h2 class="newsDetail-heading-1">${i.title}</h2><article class="body"><p>${(i.body ?? "").replace(/\n/g, "<br>")}</p></article>SHARE ON`;
/** 1ページ10件の作りもののサイト。requests に問い合わせた URL が残る */
function site(news: Fake[], over: (url: string) => string | null | Error = () => null) {
  const requests: string[] = [];
  const sorted = [...news].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const fetchText = async (url: string) => {
    requests.push(url);
    const o = over(url);
    if (o instanceof Error) throw o;
    if (o !== null) return o;
    const id = /id=(\d+)/.exec(url)?.[1];
    if (id) return detailHtml(news.find((n) => n.id === id)!);
    const p = Number(/pageID=(\d+)/.exec(url)?.[1] ?? 1);
    return listHtml(sorted.slice((p - 1) * 10, p * 10));
  };
  return { fetchText, requests };
}
const first = release({ id: "100", date: "2026-12-01", who: "#9 前の人選手", result: "罰金10万円" });
const BASE: Ledger = { note: "", others: [], rows: [{ newsId: "100", url: "", announced: "2026-12-01", season: "2026-27", league: "B.PREMIER", competition: "regular", incidentDate: "2026-11-28", club: "東チーム", person: "前の人", role: "選手", suspensionGames: 0, category: "", ejected: false, ejectionKind: null, notes: [], status: "自動読み取り" }] };
const old = [first, ...filler(9, "2026-12-01"), ...filler(12, "2026-11-20"), ...filler(12, "2026-11-10")];
const saved = new Map<string, ReleaseText>();
const run = async (news: Fake[], o: Partial<PenaltyUpdateInput> & { over?: Parameters<typeof site>[1] } = {}) => {
  const { over, ...rest } = o;
  const s = site([...news, ...old], over);
  const result = await planPenaltyUpdate({ ledger: BASE, manual: {}, fetchText: s.fetchText, readSaved: async (id) => saved.get(id) ?? null, gamesOn: games, currentSeason: "2026-27", ...rest });
  for (const r of result.releases) saved.set(r.id, r);
  return { ...result, requests: s.requests };
};
const row = (l: Ledger, id: string): LedgerRow => l.rows.find((r) => r.newsId === id)!;
const counted = (l: Ledger) => l.rows.filter((r) => r.status === "自動読み取り" || r.status === "手で確認").reduce((n, r) => n + (r.suspensionGames ?? 0), 0);
const ok = (cond: unknown, message: string) => { assert.ok(cond, message); checks++; };

// 懲罰の内容の書き方
for (const [text, want] of [
  ["2試合の出場停止と罰金20万円\n※出場停止対象試合：11月21日(土)", 2], ["1試合の出場停止", 1], ["１試合出場停止と罰金５万円", 1], ["罰金10万円", 0], ["けん責（始末書をとり、将来を戒める）", 0], ["本行為についての懲罰は科さない\n※記録は取消すものではない", 0],
  ["最低1試合の出場停止", null], ["2試合の出場停止（うち1試合は執行猶予）", null], ["1試合の出場停止と2試合の出場停止", null], ["1か月の出場停止", null], ["公式試合への出場資格の停止", null], ["免除", null], ["", null],
] as const) ok(strictSuspensionGames(text) === want, `懲罰の内容「${text}」→ ${want}`);

// 新しい発表がない日
{
  const r = await run([]);
  ok(!r.changed && r.releases.length === 0, "新しい発表がない日は台帳が変わらない");
  ok(r.requests.length === r.pages && r.pages >= 2, "一覧だけを、前回の最後の発表日より前までさかのぼる");
}
// ふつうの発表
const one = release({ id: "201", date: "2026-12-07", result: "1試合の出場停止" });
const afterOne = await run([one]);
ok(afterOne.changed && row(afterOne.ledger, "201").status === "自動読み取り" && counted(afterOne.ledger) === 1, "はっきり読める発表は自動で足す");
{
  const again = await run([one], { ledger: afterOne.ledger });
  ok(!again.changed && again.requests.every((u) => u.includes("/news/")), "次の日は同じ発表を取り直さず、台帳も変わらない");
}
// 2回目の発表
const two = release({ id: "202", date: "2026-12-09", result: "3試合の出場停止と罰金30万円\n※既に12月6日（日）に消化済みの1試合分は上記3試合の内から減ずることとする" });
{
  const r = await run([one, two], { ledger: afterOne.ledger });
  ok(counted(r.ledger) === 3 && row(r.ledger, "201").status === "後の発表に含む" && row(r.ledger, "201").changedBy === "202", "2回目の発表は後だけを数える（1＋3ではなく3）");
  const both = await run([one, two]);
  ok(counted(both.ledger) === 3, "2つの発表を同じ日に取り込んでも3");
  const vague = await run([one, release({ id: "203", date: "2026-12-09", result: "3試合の出場停止（うち1試合は執行猶予）" })], { ledger: afterOne.ledger });
  ok(counted(vague.ledger) === 1 && row(vague.ledger, "203").status === "要確認", "2回目が読めないときは、1回目を数えたまま要確認");
  ok(pendingReviews(vague.ledger)[0]!.counting.includes("前の発表 201"), "要確認の知らせに、いま数えている前の発表が出る");
  const typo = await run([one, release({ id: "204", date: "2026-12-09", who: "#1 ジョン・スミスJr選手", result: "2試合の出場停止" })], { ledger: afterOne.ledger });
  ok(counted(typo.ledger) === 1 && row(typo.ledger, "204").status === "要確認", "名前の書き方が違う2回目は足さない（二重に数えない）");
  const alone = await run([release({ id: "205", date: "2026-12-09", result: "1試合の出場停止\n※本件による新たな出場停止は科さない" })]);
  ok(row(alone.ledger, "205").status === "要確認", "1回目が見当たらない2回目の発表は要確認");
}
// 読めない発表
for (const [name, f] of [
  ["試合の無い日", release({ id: "301", date: "2026-12-08", act: "2026年12月6日(日)開催 2026-27シーズン B.PREMIERリーグ戦 東チームvs西チーム戦において、暴行行為", result: "1試合の出場停止" })],
  ["対戦カードが違う", release({ id: "302", date: "2026-12-08", act: "2026年12月5日(土)開催 2026-27シーズン B.PREMIERリーグ戦 東チームvs南チーム戦において、暴行行為", result: "1試合の出場停止" })],
  ["リーグが違う", release({ id: "303", date: "2026-12-08", act: "2026年12月5日(土)開催 2026-27シーズン B.ONEリーグ戦 東チームvs西チーム戦において、暴行行為", result: "1試合の出場停止" })],
  ["日付が2つ", release({ id: "304", date: "2026-12-08", act: "2026年12月5日(土)・12月6日(日)開催 2026-27シーズン B.PREMIERリーグ戦 東チームvs西チーム戦において、暴行行為", result: "1試合の出場停止" })],
  ["いない選手", release({ id: "305", date: "2026-12-08", who: "#3 知らない人選手", result: "1試合の出場停止" })],
  ["2人", release({ id: "306", date: "2026-12-08", who: "#1 ジョン・スミス選手（東チーム）\n#2 山田 太郎選手", result: "1試合の出場停止" })],
  ["試合以外の行為", release({ id: "307", date: "2026-12-08", act: "2026年12月5日(土)に、自身のSNSに不適切な投稿をした行為", result: "1試合の出場停止" })],
  ["過去のシーズン", release({ id: "308", date: "2026-12-08", act: "2026年4月5日(日)開催 2025-26シーズン B1リーグ戦 東チームvs西チーム戦において、暴行行為", result: "1試合の出場停止" })],
  ["猶予の注記", release({ id: "309", date: "2026-12-08", result: "2試合の出場停止\n※うち1試合は執行を猶予する" })],
  ["題名が違う", { ...release({ id: "310", date: "2026-12-08", result: "1試合の出場停止" }), title: "懲罰の変更について" }],
] as [string, Fake][]) {
  const r = await run([f]);
  ok(row(r.ledger, f.id).status === "要確認" && counted(r.ledger) === 0 && pendingReviews(r.ledger).length === 1, `読めない発表（${name}）は足さずに要確認`);
}
// 懲罰以外の題名
{
  const sanction = (id: string, content: string): Fake => ({ id, date: "2026-12-08", title: "規約違反による制裁決定について", body: `【事案】\n違反\n【制裁内容】\n${content}\n【制裁理由】\n自動車を停止せず` });
  const r = await run([sanction("401", "東チーム：けん責および制裁金100万円"), sanction("402", "山田 太郎選手：3試合の出場停止")]);
  ok(r.ledger.others!.some((o) => o.newsId === "401") && row(r.ledger, "402").status === "要確認" && counted(r.ledger) === 0, "制裁の発表: 制裁金だけは控えに、停止があれば要確認");
  const hand: ManualRows = { "402": { reviewNote: "対象外", rows: [] } };
  const done = await run([], { ledger: r.ledger, manual: hand });
  ok(pendingReviews(done.ledger).length === 0 && done.ledger.others!.some((o) => o.newsId === "402"), "manual.json の空の行で、要確認が対象外に片付く");
  ok(!(await run([], { ledger: done.ledger, manual: hand })).changed, "片付いたあとは変わらない");
}
// 手で確認した行
{
  const hand: ManualRows = { "201": { reviewNote: "本文を読んだ", rows: [{ ...(({ newsId: _n, url: _u, announced: _a, status: _s, reviewNote: _r, ...x }) => x)(row(afterOne.ledger, "201")), suspensionGames: 5 }] } };
  const fixed = await run([one], { ledger: afterOne.ledger, manual: hand });
  ok(row(fixed.ledger, "201").status === "手で確認" && counted(fixed.ledger) === 5, "manual.json に書いた行が、次の回で反映される");
  const second = await run([one, two], { ledger: fixed.ledger, manual: hand });
  ok(row(second.ledger, "201").status === "手で確認" && row(second.ledger, "201").suspensionGames === 5 && row(second.ledger, "202").status === "要確認", "手で確認した行は、あとの自動の発表で変わらない（後の発表は要確認）");
  ok(!(await run([one, two], { ledger: second.ledger, manual: hand })).changed, "手で確認した行があっても、毎回は変わらない");
}
// 試合の記録があとからそろう
{
  const late = await run([one], { gamesOn: async () => [] });
  ok(row(late.ledger, "201").status === "要確認", "試合の記録がまだ無いときは要確認");
  ok(counted((await run([one], { ledger: late.ledger })).ledger) === 1, "記録がそろった次の回で自動で足す");
}
// 失敗。どれも例外になり、何も返さない（呼び出し側は何も書かない）
const fails = async (name: string, over: Parameters<typeof site>[1], news: Fake[] = [one, two]) => {
  const snapshot = JSON.stringify(BASE);
  await assert.rejects(run(news, { over, readSaved: async () => null }), `${name}: 失敗になるはず`);
  ok(JSON.stringify(BASE) === snapshot, `${name}: 台帳は前のまま`);
};
await fails("一覧につながらない", () => new Error("fetch failed"));
await fails("2ページ目でつながらない", (u) => (u.includes("pageID=2") ? new Error("503") : null));
await fails("2本目の本文が取れない（1本目だけを足さない）", (u) => (u.includes("id=202") ? new Error("fetch failed") : null));
await fails("本文のページの形が変わった", (u) => (u.includes("id=201") ? "<html><body>新しいデザイン</body></html>" : null));
await fails("一覧の形が変わった（記事が読めない）", (u) => (u.includes("id=") ? null : "<html><body>新しいデザイン</body></html>"));
await fails("一覧の日付が消えた", (u) => (u.includes("id=") ? null : listHtml([...filler(10, "2026-12-08")]).replace(/2026\.12\.08/g, "")));
await fails("一覧に前回の発表が1つも無い（別の分類の一覧になった）", (u) => (u.includes("id=") ? null : listHtml(filler(10, u.includes("pageID=2") ? "2026-10-01" : "2026-12-08"))));
// 見ていない期間ができない: 何日も止まったあと・記事が多い日が続いても、前回の続きまでさかのぼる
{
  const busy = Array.from({ length: 12 }, (_, i) => filler(10, `2026-12-${String(10 + i).padStart(2, "0")}`)).flat();
  const r = await run([one, ...busy]);
  ok(r.pages > 12 && counted(r.ledger) === 1, "新しい記事が120件あっても、その前の発表を取り込む");
  const pinned = await run([one, ...filler(10, "2026-12-20")], { over: (u) => (u === "https://www.bleague.jp/news/" ? listHtml([{ id: "1", date: "2020-01-01", title: "固定のお知らせ" }, ...filler(9, "2026-12-20")]) : null) });
  ok(pinned.pages > 1 && counted(pinned.ledger) === 1, "先頭に古い記事が固定されていても、そこで止まらない");
}
console.log(`validate:penalty-auto: ${checks} 件の確認が通りました`);
