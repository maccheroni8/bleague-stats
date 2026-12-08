// data/one/club-honors.json（B.ONE 側〔旧B2＋B.ONE〕の年間優勝・地区優勝。元データ）を作る（DESIGN.md 506-14章）。手で実行する。
//
// 1. 年間優勝（B2 プレーオフ・B.ONE プレーオフの優勝）: 保存済みの試合（data/{season}/one/games-summary.json）のポストシーズンから、
//    シリーズ（同じ2クラブの対戦）に1度も負けていないクラブを優勝とする（旧B2 は3位決定戦がある季があるので「最後の試合の勝者」にしない）。
//    2019-20 はプレーオフ中止なので無し。結果は CHAMPIONS_CHECK（公式で確かめた優勝クラブ。根拠は設計書506-14章）と突き合わせ、違えば止める。
// 2. 地区優勝: bleague.jp/standings/?year={年}&tab=2（B2 のタブ）の地区ごとの表の1位。問い合わせは createThrottledFetch（直列・3秒間隔）。
//    --offline を付けると問い合わせず、前回の data/one/club-honors.json の地区優勝を残す。
//
// 使い方: node --experimental-strip-types scripts/scrape-one-honors.ts [--offline]
import path from "node:path";
import { load } from "cheerio";
import { createThrottledFetch } from "./lib/throttle.ts";
import { DATA_DIR, readJson, writeJson } from "./lib/storage.ts";
import { currentSeason } from "./lib/season.ts";
import { crossSeasons } from "./lib/crossLeague.ts";
import type { ClubHonorsFile, GameSummary } from "../shared/types.ts";

const OUT = path.join(DATA_DIR, "one", "club-honors.json");
const throttledFetch = createThrottledFetch(3000, "Mozilla/5.0 (bleague-stats personal scraper)");

/**
 * 公式で確かめた年間優勝クラブ（teamId。根拠は 2025-26 AWARD SHOW の B2 歴代優勝一覧
 * https://www.bleague.jp/award-show/2025-26/individual-award/ と各季のニュース。設計書506-14章）。空の配列はプレーオフ中止。
 * 2024-25 は決勝 GAME3（503927）が中止・不成立になり、理事会が A千葉・富山の両クラブを年間優勝とした（news_detail/id=514488）。
 * 試合からは決められない（決勝が1勝1敗）ので、2クラブのときは「試合から決まらない」ことを確かめてから両方を入れる
 */
export const ONE_CHAMPIONS_CHECK: Record<string, string[]> = {
  "2016-17": ["718"], // 西宮ストークス
  "2017-18": ["753"], // ライジングゼファー福岡
  "2018-19": ["716"], // 信州ブレイブウォリアーズ
  "2019-20": [], // プレーオフ中止
  "2020-21": ["713"], // 群馬クレインサンダーズ
  "2021-22": ["717"], // ファイティングイーグルス名古屋
  "2022-23": ["1638"], // 佐賀バルーナーズ
  "2023-24": ["698"], // 滋賀レイクス
  "2024-25": ["2486", "696"], // アルティーリ千葉・富山グラウジーズ（両クラブ優勝）
  "2025-26": ["718"], // 神戸ストークス
};

type Honor = ClubHonorsFile[string][number];

/** ポストシーズンのシリーズに1度も負けなかったクラブ（優勝）。判定できなければ null */
export function playoffChampion(games: readonly GameSummary[]): string | null {
  const playoff = games.filter((g) => g.gameType === "playoff" && g.gameEndedFlg);
  if (playoff.length === 0) return null;
  const series = new Map<string, Map<string, number>>();
  for (const g of playoff) {
    const key = [g.homeTeamId, g.awayTeamId].sort().join(":");
    const wins = series.get(key) ?? new Map<string, number>([[g.homeTeamId, 0], [g.awayTeamId, 0]]);
    const winner = g.homeScore > g.awayScore ? g.homeTeamId : g.awayTeamId;
    wins.set(winner, (wins.get(winner) ?? 0) + 1);
    series.set(key, wins);
  }
  const teams = new Set(playoff.flatMap((g) => [g.homeTeamId, g.awayTeamId]));
  const lost = new Set<string>();
  for (const wins of series.values()) {
    const [[a, wa], [b, wb]] = [...wins] as [[string, number], [string, number]];
    if (wa > wb) lost.add(b);
    else if (wb > wa) lost.add(a);
  }
  const unbeaten = [...teams].filter((t) => !lost.has(t));
  return unbeaten.length === 1 ? unbeaten[0]! : null;
}

async function fetchDivisionChampions(season: string): Promise<{ division: string; teamId: string }[]> {
  const url = `https://www.bleague.jp/standings/?year=${season.slice(0, 4)}&tab=2`;
  const res = await throttledFetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const $ = load(await res.text());
  const out: { division: string; teamId: string }[] = [];
  $("h3.box-container").each((_, h3) => {
    const heading = $(h3).text().trim();
    if (!heading.endsWith("地区")) return;
    const href = $(h3).nextAll(".table-scroll-container").first().find("table tbody tr").first().find("a.team").attr("href") ?? "";
    const teamId = href.match(/TeamID=(\d+)/)?.[1];
    if (teamId) out.push({ division: heading, teamId });
  });
  return out;
}

async function main(): Promise<void> {
  const offline = process.argv.includes("--offline");
  const previous = (await readJson<ClubHonorsFile>(OUT)) ?? {};
  const result: ClubHonorsFile = {};
  const push = (teamId: string, h: Honor) => (result[teamId] ??= []).push(h);
  // 終わった季だけ（進行中の季の優勝・地区優勝は、終わってから足す）
  const seasons = crossSeasons("one").filter((s) => s < currentSeason());
  let mismatch = false;
  for (const season of seasons) {
    const games = (await readJson<GameSummary[]>(path.join(DATA_DIR, season, "one", "games-summary.json"))) ?? [];
    const champion = playoffChampion(games);
    const expected = ONE_CHAMPIONS_CHECK[season];
    // 1クラブ: 試合から出した優勝と一致すること。2クラブ（同時優勝）: 試合からは決まらないこと。中止: 試合から優勝が出ないこと
    const ok = expected === undefined ? true : expected.length === 1 ? expected[0] === champion : champion === null;
    if (!ok) {
      console.error(`✗ ${season}: 試合から出した優勝 ${champion ?? "なし"} が、公式で確かめた ${expected!.join("・") || "なし"} と合いません`);
      mismatch = true;
    }
    const champions = expected ?? (champion ? [champion] : []);
    console.log(`${season} 優勝: ${champions.join("・") || "なし"}${expected === undefined ? "（公式との突き合わせ前）" : ""}`);
    for (const teamId of champions) {
      push(teamId, {
        competition: season < "2026-27" ? "B2プレーオフ優勝" : "B.ONEプレーオフ優勝",
        season,
        category: "overall",
        ...(champions.length > 1 ? { note: "両クラブ優勝" } : {}),
      });
    }

    if (offline) {
      for (const [teamId, list] of Object.entries(previous)) for (const h of list) if (h.season === season && h.category === "division") push(teamId, h);
      continue;
    }
    const divisions = await fetchDivisionChampions(season);
    console.log(`${season} 地区優勝: ${divisions.map((d) => `${d.division}=${d.teamId}`).join(" ") || "（表が無い）"}`);
    for (const d of divisions) push(d.teamId, { competition: `${d.division}優勝`, season, category: "division" });
  }
  if (mismatch) throw new Error("優勝クラブが公式と合わないので保存しません");
  for (const list of Object.values(result)) list.sort((a, b) => a.season.localeCompare(b.season) || a.category.localeCompare(b.category));
  await writeJson(OUT, Object.fromEntries(Object.entries(result).sort(([a], [b]) => a.localeCompare(b))));
  console.log(`保存しました: ${OUT}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
