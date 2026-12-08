// data/one/player-awards.json（B.ONE 側〔旧B2＋B.ONE〕の個人賞。元データ）を作る（DESIGN.md 506-14章）。手で実行する。
//
// 1. 部門別表彰（得点王・アシスト王・リバウンド王・スティール王・ブロック王・ベスト3P成功率賞・ベストFT成功率賞）:
//    公式の歴代表彰ページ https://www.bleague.jp/award/ の「リーダーズ表彰 B2」（award_id 201〜207）。
//    ページの「もっと見る」と同じ問い合わせ（?data_format=json&award_id=…&year=…）で古い季まで読む。category は "B2"（部門別表彰に出る）。
//    問い合わせは createThrottledFetch（直列・3秒間隔）。
// 2. 年間表彰: B2 レギュラーシーズン最優秀選手賞（MVP）。B2 部門の年間表彰は MVP だけ（ベストファイブ・新人賞などは B2 には無い）。
//    名前は B.PREMIER の「レギュラーシーズン最優秀選手賞」とそろえ、category なし（年間表彰に出る）。
//    受賞者は下の ONE_MVPS（根拠: 2025-26 AWARD SHOW の B2 歴代 MVP 一覧 https://www.bleague.jp/award-show/2025-26/individual-award/ ）。
//    B.PREMIER の個人賞（data/player-awards.json）にチャンピオンシップMVP が無いのにそろえ、プレーオフMVP は入れない。
//
// 使い方: node --experimental-strip-types scripts/build-one-player-awards.ts
import path from "node:path";
import { load } from "cheerio";
import { createThrottledFetch } from "./lib/throttle.ts";
import { DATA_DIR, writeJson } from "./lib/storage.ts";

const OUT = path.join(DATA_DIR, "one", "player-awards.json");
const throttledFetch = createThrottledFetch(3000, "Mozilla/5.0 (bleague-stats personal scraper)");

/** 公式の award_id → サイトの賞の名前（B.PREMIER の player-awards.json と同じ名前） */
const LEADER_AWARDS: Record<number, string> = {
  201: "得点王",
  202: "アシスト王",
  203: "リバウンド王",
  204: "スティール王",
  205: "ブロック王",
  206: "ベスト3P成功率賞",
  207: "ベストFT成功率賞",
};

/** B2 レギュラーシーズン MVP（季 → 選手ID）。2025-26 AWARD SHOW の歴代一覧と、各季の選手ページ・ボックススコアで選手IDを確かめた */
export const ONE_MVPS: Record<string, { playerId: string; name: string }> = {
  "2016-17": { playerId: "9348", name: "古野 拓巳" },
  "2017-18": { playerId: "8468", name: "田口 成浩" },
  "2018-19": { playerId: "8608", name: "トーマス・ケネディ" },
  "2019-20": { playerId: "18432", name: "グレゴリー・エチェニケ" },
  "2020-21": { playerId: "18441", name: "トレイ・ジョーンズ" },
  "2021-22": { playerId: "10831", name: "テレンス・ウッドベリー" },
  "2022-23": { playerId: "26886", name: "マット・ボンズ" },
  "2023-24": { playerId: "51000189", name: "ブランドン・アシュリー" },
  "2024-25": { playerId: "51000189", name: "ブランドン・アシュリー" },
  "2025-26": { playerId: "51000317", name: "ヨーリ・チャイルズ" },
};

interface Award {
  season: string;
  name: string;
  category?: "B2";
}

/** 表の行（<tr>…</tr> の並び）から、季と選手IDを読む。同じ季に2人（同率）のときは2行・季の欄が空の行がある */
function parseRows(htmlRows: string): { season: string; playerId: string }[] {
  const $ = load(`<table>${htmlRows}</table>`);
  const out: { season: string; playerId: string }[] = [];
  let season = "";
  $("tr").each((_, tr) => {
    const first = $(tr).find("td").first().text().trim();
    if (/^\d{4}-\d{2}$/.test(first)) season = first;
    $(tr)
      .find('a[href*="roster_detail"]')
      .each((__, a) => {
        const id = ($(a).attr("href") ?? "").match(/PlayerID=(\d+)/)?.[1];
        if (id && season) out.push({ season, playerId: id });
      });
  });
  return out;
}

async function main(): Promise<void> {
  const res = await throttledFetch("https://www.bleague.jp/award/");
  if (!res.ok) throw new Error(`award: ${res.status}`);
  const html = await res.text();
  const $ = load(html);
  const awards: Record<string, Award[]> = {};
  const add = (playerId: string, a: Award) => (awards[playerId] ??= []).push(a);

  for (const [idText, name] of Object.entries(LEADER_AWARDS)) {
    const id = Number(idText);
    const rows = parseRows($(`#awards${id}_table`).html() ?? "");
    // 「もっと見る」と同じ問い合わせで、古い季まで続ける
    let year = html.match(new RegExp(`awards\\[${id}\\]\\s*=\\s*'(\\d+)'`))?.[1];
    while (year) {
      const more = await throttledFetch(`https://www.bleague.jp/award/?data_format=json&award_id=${id}&year=${year}`);
      if (!more.ok) throw new Error(`award ${id} ${year}: ${more.status}`);
      const json = (await more.json()) as { topics?: string[]; year?: string | number | null };
      rows.push(...parseRows((json.topics ?? []).join("")));
      year = json.year ? String(json.year) : undefined;
    }
    const seasons = [...new Set(rows.map((r) => r.season))].sort();
    console.log(`${name}: ${rows.length}件（${seasons[0] ?? "-"}〜${seasons.at(-1) ?? "-"}、${seasons.length}季）`);
    for (const r of rows) add(r.playerId, { season: r.season, name, category: "B2" });
  }
  for (const [season, mvp] of Object.entries(ONE_MVPS)) add(mvp.playerId, { season, name: "レギュラーシーズン最優秀選手賞" });

  for (const list of Object.values(awards)) list.sort((a, b) => b.season.localeCompare(a.season) || a.name.localeCompare(b.name));
  await writeJson(OUT, Object.fromEntries(Object.entries(awards).sort(([a], [b]) => a.localeCompare(b))));
  console.log(`保存しました: ${OUT}（${Object.keys(awards).length}名）`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
