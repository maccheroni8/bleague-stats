// 懲罰の発表の取り込み（DESIGN.md 588章）。公式サイトの一覧を前回の続きまでさかのぼり、新しい発表を台帳に足す計算。
// ここではファイルに書かない（結果を返すだけ）。1つでも取れなければ例外にし、呼び出し側は何も書かない＝台帳は前のまま。
// そうすると「台帳の最後の発表日までは、すべて確かめた」と言えるので、次の回はそこから確かめれば、見ていない期間ができない。

import { linkSameIncident, type Ledger, type LedgerRow, type ManualRows } from "./penaltyLedger.ts";
import { autoReadRelease, nameKey, type GamesOnDate } from "./penaltyAutoRead.ts";
import { isOtherPenaltyTitle, isPenaltyTitle, parseNewsListPage, parseReleaseHtml, type NewsItem, type ReleaseText } from "./penaltyReleaseFetch.ts";

export const NEWS_LIST_URL = "https://www.bleague.jp/news/";
export const newsDetailUrl = (id: string) => `https://www.bleague.jp/news_detail/id=${id}`;
/** 前回の最後の発表日から、さらに何日さかのぼるか（日付をさかのぼって載る発表・途中で並びがずれたときの備え） */
export const OVERLAP_DAYS = 14;
/** 一覧をさかのぼるページ数の上限（1ページ約20件・10〜15日分。オフの数か月分でも届く） */
export const MAX_PAGES = 40;

export type FetchText = (url: string) => Promise<string>;

const addDays = (date: string, n: number) => new Date(Date.parse(date) + n * 86_400_000).toISOString().slice(0, 10);
const knownIds = (ledger: Ledger) => new Set([...ledger.rows.map((r) => r.newsId), ...(ledger.others ?? []).map((o) => o.newsId)]);

/** 台帳にある最後の発表日（ここまでは確かめ終わっている） */
export function lastAnnounced(ledger: Ledger): string {
  const dates = [...ledger.rows.map((r) => r.announced), ...(ledger.others ?? []).map((o) => o.announced)].sort();
  const last = dates.at(-1);
  if (!last) throw new Error("台帳が空なので、どこから確かめるか決まらない（--since を付ける）");
  return last;
}

/** 一覧を新しい順に、since より前の日付のページまでさかのぼる */
export async function scanNews(fetchText: FetchText, since: string): Promise<{ items: NewsItem[]; pages: number }> {
  const items = new Map<string, NewsItem>();
  for (let p = 1; p <= MAX_PAGES; p++) {
    const page = parseNewsListPage(await fetchText(p === 1 ? NEWS_LIST_URL : `${NEWS_LIST_URL}?pageID=${p}`), p);
    for (const item of page) items.set(item.id, item);
    // 先頭に固定の古い記事があっても止まらないよう、ページの最後の記事の日付で決める
    if (page.at(-1)!.date < since) return { items: [...items.values()].filter((i) => i.date >= since), pages: p };
  }
  throw new Error(`一覧を${MAX_PAGES}ページさかのぼっても ${since} に届かない（一覧の形が変わった可能性）`);
}

export interface PenaltyUpdateInput {
  ledger: Ledger;
  manual: ManualRows;
  fetchText: FetchText;
  /** 取得済みの本文（無ければ null） */
  readSaved: (id: string) => Promise<ReleaseText | null>;
  gamesOn: GamesOnDate;
  /** 自動の更新のときは今のシーズン（過去シーズンの行は足さない・直さない）。手で実行するときは null */
  currentSeason: string | null;
  /** 確かめ始める日（省略は、台帳の最後の発表日の14日前） */
  since?: string;
  /** 一覧を見ずに、取得済みの「要確認」と manual.json だけを見直す */
  offline?: boolean;
}

export interface PenaltyUpdateResult {
  ledger: Ledger;
  changed: boolean;
  /** 新しく保存する本文 */
  releases: ReleaseText[];
  /** 今回、集計に使う行として足した・決まった行 */
  added: LedgerRow[];
  pages: number;
}

/** 題名に「懲罰」の無い発表（制裁など）で、決定の内容に停止・禁止があるか。決定の見出しが無ければ本文全体で見る */
export function otherReleaseHasStop(body: string): boolean {
  const m = /【(?:制裁|処分|決定)内容】\n?([\s\S]*?)(?=\n【|$)/.exec(body);
  return /停止|禁止|資格/.test(m ? m[1]! : body);
}

export async function planPenaltyUpdate(input: PenaltyUpdateInput): Promise<PenaltyUpdateResult> {
  const { manual, currentSeason } = input;
  const before = JSON.stringify({ rows: input.ledger.rows, others: input.ledger.others ?? [] });
  const ledger = structuredClone(input.ledger);
  ledger.others ??= [];
  const known = knownIds(ledger);
  const releases: ReleaseText[] = [];
  const added: LedgerRow[] = [];
  let pages = 0;

  const manualRows = (r: ReleaseText): LedgerRow[] | null => {
    const m = manual[r.id];
    if (!m || (currentSeason && m.rows.some((x) => x.season !== currentSeason))) return null;
    return m.rows.map((x) => ({ newsId: r.id, url: r.url, announced: r.date, ...x, status: x.suspensionGames === null ? "要確認" : "手で確認", reviewNote: `手で確認: ${m.reviewNote}` }) as LedgerRow);
  };
  /** 1本を台帳に入れる（前の行があれば入れ替える） */
  const put = async (r: ReleaseText) => {
    const byHand = manualRows(r);
    ledger.rows = ledger.rows.filter((x) => x.newsId !== r.id);
    // manual.json の行が空 ＝ 読んで、出場停止の対象外と決めた発表
    if (byHand && byHand.length === 0) {
      ledger.others = [...ledger.others!.filter((o) => o.newsId !== r.id), { newsId: r.id, url: r.url, announced: r.date, title: r.title, reason: `手で確認: ${manual[r.id]!.reviewNote}` }];
      return;
    }
    const rows = byHand ?? (isPenaltyTitle(r.title) ? await autoReadRelease(r, { gamesOn: input.gamesOn, currentSeason, ledgerRows: ledger.rows }) : [otherRow(r)]);
    ledger.rows.push(...rows);
    added.push(...rows.filter((x) => x.status !== "要確認"));
  };

  // manual.json に書かれた（書き直された）発表。手で確認した行は、いつもこちらが優先
  const content = (rows: LedgerRow[]) => JSON.stringify(rows.map(({ status: _s, changedBy: _c, ...x }) => Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))).sort());
  for (const id of Object.keys(manual)) {
    const saved = await input.readSaved(id);
    const want = saved && manualRows(saved);
    if (!saved || !want) continue;
    const settled = want.length === 0 ? ledger.others.some((o) => o.newsId === id && o.reason.startsWith("手で確認")) : content(ledger.rows.filter((r) => r.newsId === id)) === content(want);
    if (!settled) await put(saved);
  }

  // 前に「要確認」だった発表: 足りなかった試合の記録がそろったかなどを見直す
  const pending = [...new Set(ledger.rows.filter((r) => r.status === "要確認").map((r) => r.newsId))];
  for (const id of pending.sort((a, b) => Number(a) - Number(b))) {
    const saved = await input.readSaved(id);
    if (!saved) throw new Error(`要確認の発表 ${id} の本文が無い`);
    await put(saved);
  }

  if (!input.offline) {
    const last = lastAnnounced(ledger);
    const since = input.since ?? addDays(last, -OVERLAP_DAYS);
    const scan = await scanNews(input.fetchText, since);
    pages = scan.pages;
    // 前回までの発表が1つも見えないなら、一覧の中身（分類・並び）が変わっている
    const expected = [...ledger.rows, ...ledger.others].filter((r) => r.announced >= since);
    if (expected.length > 0 && !expected.some((r) => scan.items.some((i) => i.id === r.newsId))) throw new Error("台帳にある最近の発表が一覧に1つも見つからない（一覧の形が変わった可能性）");

    const news = scan.items
      .filter((i) => !known.has(i.id) && (isPenaltyTitle(i.title) || isOtherPenaltyTitle(i.title)))
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : Number(a.id) - Number(b.id)));
    // 先に全部の本文を取る（途中で失敗したら、ここまでの分も台帳に入れない）
    for (const item of news) {
      const saved = await input.readSaved(item.id);
      const release = saved ?? parseReleaseHtml(await input.fetchText(newsDetailUrl(item.id)), item.id, newsDetailUrl(item.id));
      if (!release.body) throw new Error(`発表 ${item.id} の本文が空`);
      if (!isPenaltyTitle(release.title) && !manual[item.id] && !otherReleaseHasStop(release.body)) {
        ledger.others.push({ newsId: release.id, url: release.url, announced: release.date, title: release.title, reason: "決定の内容に停止・禁止の記載が無い" });
        continue;
      }
      releases.push(release);
    }
    for (const r of releases) await put(r);
  }

  linkSameIncident(ledger.rows);
  ledger.rows.sort((a, b) => Number(a.newsId) - Number(b.newsId) || a.person.localeCompare(b.person, "ja"));
  ledger.others.sort((a, b) => Number(a.newsId) - Number(b.newsId));
  return { ledger, changed: JSON.stringify({ rows: ledger.rows, others: ledger.others }) !== before, releases, added, pages };
}

/** 題名に「懲罰」の無い発表で、停止・禁止の記載があるもの。自動では数えず、いつも要確認 */
function otherRow(r: ReleaseText): LedgerRow {
  return {
    newsId: r.id, url: r.url, announced: r.date, season: null, league: null, competition: null, incidentDate: null, club: null, person: r.title, role: null,
    suspensionGames: null, category: "懲罰以外の題名の発表", ejected: false, ejectionKind: null, notes: [], status: "要確認",
    reviewNote: "自動では足さない: 題名が懲罰ではない発表に、停止・禁止の記載がある",
  };
}

/** 要確認の一覧（1発表1つ）。同じ人・同じ日の前の発表が数えられているかも添える */
export function pendingReviews(ledger: Ledger): { newsId: string; url: string; announced: string; label: string; reason: string; counting: string }[] {
  const out = new Map<string, { newsId: string; url: string; announced: string; label: string; reason: string; counting: string }>();
  for (const r of ledger.rows) {
    if (r.status !== "要確認" || out.has(r.newsId)) continue;
    const counted = ledger.rows.find((o) => (o.status === "自動読み取り" || o.status === "手で確認") && r.incidentDate && o.incidentDate === r.incidentDate && nameKey(o.person) === nameKey(r.person));
    out.set(r.newsId, {
      newsId: r.newsId, url: r.url, announced: r.announced,
      label: [r.club, r.person].filter(Boolean).join(" "),
      reason: (r.reviewNote ?? "").replace(/^自動では足さない: /, ""),
      counting: counted ? `（今は、前の発表 ${counted.newsId} の${counted.suspensionGames}試合を数えています）` : "",
    });
  }
  return [...out.values()];
}
