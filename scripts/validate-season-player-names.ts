// シーズンの選手名の決め方（DESIGN.md 591章）の検証スクリプト（検証専用。外のサイトには問い合わせない）。
//
//  1. 決める関数（shared/playerName.ts の nextSeasonName）: 途中で表記が変わる作りものの選手で、2026-27 以降は読む順番によらず最後の試合の名前、
//     同じ日なら試合IDの大きいほう。2025-26 以前は最初に読んだ試合の名前のまま
//  2. 2026-27 以降の実データ: players.json（両リーグ）の名前が、試合の生データから別に求めた「最後に出た試合の名前」と全員一致する。1試合行の索引・ファウルの導出データの名前も同じ
//  3. 2025-26 以前の実データ: 1つのシーズンの中で表記が2つ以上ある選手の名前が、2026-12-30 に公開していた名前（下の表）のまま。
//     表記が1つの選手はその表記のまま。表に無い、表記が2つ以上の選手が増えたら失敗（記録が変わったので、公開している名前を確かめて表に足す）
//
// 使い方: npm run validate:season-player-names（先に npm run build:data）。1つでも食い違いがあれば終了コード1
import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { DATA_DIR, seasonDirName } from "./lib/storage.ts";
import { isExhibitionGame } from "./lib/exhibitionGames.ts";
import { LATEST_SEASON_NAME_FIRST_SEASON, nextSeasonName, normalizePlayerName, type SeasonNameSource } from "../shared/playerName.ts";
import type { Category, PlayerSummary, StoredGame } from "../shared/types.ts";
import type { PlayerGameIndexFile } from "../shared/gameIndex.ts";
import type { FoulsIndexFile } from "../shared/foulsIndex.ts";

/** 2025-26 以前の、同じシーズンの中で表記が2つ以上ある選手の、公開している名前（2026-12-30 の公開サイトの players.json から） */
const PUBLISHED_PAST_NAMES: readonly (readonly [season: string, category: Category, playerId: string, name: string])[] = [
  ["2016-17", "one", "10835", "ジェロエン・バンダーリスト"],
  ["2016-17", "one", "8522", "シェリフ・ソウ"],
  ["2016-17", "one", "8525", "ソロモン・ アラビ"],
  ["2016-17", "one", "8608", "トーマス・ケネディ"],
  ["2016-17", "one", "8763", "ドナルド・ローソン"],
  ["2016-17", "one", "9043", "ロドニー・カーニー"],
  ["2016-17", "one", "9067", "エグゼビア・フォード"],
  ["2016-17", "one", "9076", "アンディ・オガデ"],
  ["2016-17", "one", "9080", "ジョン フラワーズ"],
  ["2016-17", "one", "9087", "クレイグ・ウィリアムス・ジュニア"],
  ["2016-17", "one", "9088", "ダニエル・ディロン"],
  ["2016-17", "one", "9089", "コナー・ ラマート"],
  ["2016-17", "one", "9090", "キャメロン リドリー"],
  ["2016-17", "one", "9331", "セドリック・ボーズマン"],
  ["2016-17", "one", "9332", "ナイジェル・スパイクス"],
  ["2016-17", "one", "9333", "ドノバン カーク"],
  ["2016-17", "one", "9348", "古野 拓巳"],
  ["2016-17", "one", "9386", "奈良 篤斗"],
  ["2016-17", "one", "9394", "タイメル・マーフィー"],
  ["2016-17", "one", "9404", "チャド・ポスチュマス"],
  ["2016-17", "one", "9411", "アブドゥーラ・クウソー"],
  ["2016-17", "one", "9414", "ケネス シムス"],
  ["2016-17", "one", "9418", "ルーク・エヴァンス"],
  ["2016-17", "one", "9420", "ライアン・ステファン"],
  ["2016-17", "one", "9426", "ルーベン・ボイキン"],
  ["2016-17", "one", "9430", "セス・ターバー"],
  ["2016-17", "one", "9431", "ジョシュア・クロフォード"],
  ["2016-17", "one", "9432", "チュクゥディエベレ・マドゥアバム"],
  ["2016-17", "one", "9456", "ゲイリー・ハミルトン"],
  ["2016-17", "premier", "8448", "アキ・チェンバース"],
  ["2016-17", "premier", "8452", "アイラ・ブラウン"],
  ["2016-17", "premier", "8490", "ニック・ファジーカス"],
  ["2016-17", "premier", "8502", "サム・ウィラード"],
  ["2016-17", "premier", "8591", "アイザック・バッツ"],
  ["2016-17", "premier", "8593", "ギャビン・エドワーズ"],
  ["2016-17", "premier", "8649", "ライアン・ロシター"],
  ["2016-17", "premier", "8651", "アンソニー マクヘンリー"],
  ["2016-17", "premier", "8664", "ドリュー ヴァイニー"],
  ["2016-17", "premier", "8709", "ジュリアン・マブンガ"],
  ["2016-17", "premier", "8784", "ファイ サンバ"],
  ["2016-17", "premier", "8834", "トミー・ブレントン"],
  ["2016-17", "premier", "8835", "ジェフ・ギブス"],
  ["2016-17", "premier", "9026", "デイビッド・ウィーバー"],
  ["2016-17", "premier", "9028", "ディアンテ ギャレット"],
  ["2016-17", "premier", "9031", "ザック バランスキー"],
  ["2016-17", "premier", "9035", "アンドリュー ネイミック"],
  ["2016-17", "premier", "9038", "トロイ ギレンウォーター"],
  ["2016-17", "premier", "9062", "エグゼビア ギブソン"],
  ["2016-17", "premier", "9063", "ジョシュ ハレルソン"],
  ["2016-17", "premier", "9081", "カディーム ジャック"],
  ["2016-17", "premier", "9082", "アールティー・グイン"],
  ["2016-17", "premier", "9334", "ライアン・スパングラー"],
  ["2016-17", "premier", "9385", "モー・チャーロ"],
  ["2016-17", "premier", "9391", "アール・バロン"],
  ["2016-17", "premier", "9392", "ダニエル ミラー"],
  ["2016-17", "premier", "9393", "ブライアン フィッツパトリック"],
  ["2016-17", "premier", "9398", "ジェフリー・パーマー"],
  ["2016-17", "premier", "9400", "ファイ パプ月瑠"],
  ["2016-17", "premier", "9403", "ジェイソン・ウォッシュバーン"],
  ["2017-18", "one", "12656", "マゴーイ・ジャーレーン"],
  ["2017-18", "premier", "12640", "ハシーム・サビート"],
  ["2017-18", "premier", "9089", "コナー・ ラマート"],
  ["2018-19", "one", "18458", "カークランド・ディアンジェロ"],
  ["2018-19", "one", "8522", "シェリフ・ソウ"],
  ["2019-20", "one", "15853", "野崎 零也"],
  ["2020-21", "one", "10260", "イーヴェ・ニヨキゼラ"],
  ["2020-21", "one", "33100", "レイナルド・ガルシア・サモラ"],
  ["2020-21", "one", "9456", "ゲイリー・ハミルトン"],
  ["2020-21", "premier", "33096", "キム・ティリー"],
  ["2021-22", "premier", "5100000046", "スコット・イーサトン"],
  ["2022-23", "one", "51000256", "イ ジョンジェ"],
  ["2023-24", "premier", "18460", "デイヴィッド・サイモン"],
  ["2023-24", "premier", "51000302", "デオン・トンプソン"],
  ["2023-24", "premier", "51000379", "ヒョンジュン・イ"],
  ["2025-26", "one", "51000515", "ラウル・アルキンズ"],
];

interface Task {
  season: string;
  category: Category;
}
interface Result {
  bad: string[];
  players: number;
  variants: string[];
}

function readGz<T>(file: string): T | null {
  return existsSync(file) ? (JSON.parse(gunzipSync(readFileSync(file)).toString("utf-8")) as T) : null;
}

function checkSeason({ season, category }: Task): Result {
  const dir = path.join(DATA_DIR, seasonDirName(season, category));
  const label = `${season} ${category}`;
  const bad: string[] = [];
  const variants: string[] = [];
  // 生データから、選手ごとの（日付・試合ID・表記）。集計の関数は使わず、並べてから端を取る
  const seen = new Map<string, { date: string; key: number; name: string }[]>();
  for (const f of readdirSync(path.join(dir, "games")).filter((x) => x.endsWith(".json.gz"))) {
    const g = readGz<StoredGame>(path.join(dir, "games", f))!;
    if (!g.gameEndedFlg || isExhibitionGame(g.raw.Game.ConventionNameJ)) continue;
    for (const r of [...g.raw.HomeBoxscores, ...g.raw.AwayBoxscores]) {
      const name = normalizePlayerName(r.PlayerNameJ ?? "");
      if (r.Category !== 1 || r.PeriodCategory !== 18 || !r.PlayerID || !name) continue;
      if (!seen.has(r.PlayerID)) seen.set(r.PlayerID, []);
      seen.get(r.PlayerID)!.push({ date: g.date, key: Number(g.scheduleKey), name });
    }
  }
  const players = readGz<PlayerSummary[]>(path.join(dir, "players.json.gz"));
  if (!players) return { bad: [`${label}: players.json がありません（先に npm run build:data）`], players: 0, variants };
  const published = new Map(PUBLISHED_PAST_NAMES.filter(([s, c]) => s === season && c === category).map(([, , id, name]) => [id, name]));
  const names = new Map(players.map((p) => [p.playerId, p.name]));
  for (const p of players) {
    const rows = (seen.get(p.playerId) ?? []).sort((a, b) => a.date.localeCompare(b.date) || a.key - b.key);
    if (rows.length === 0) continue; // 手で補った選手（shared/boxscoreNameFills.ts）だけ
    const spellings = [...new Set(rows.map((r) => r.name))];
    let want = spellings[0]!;
    if (season >= LATEST_SEASON_NAME_FIRST_SEASON) want = rows.at(-1)!.name;
    else if (spellings.length > 1) {
      const fixed = published.get(p.playerId);
      if (!fixed) {
        bad.push(`${label} ${p.playerId}: 表記が2つ以上ある選手が表にありません（${spellings.join("／")}。今の名前 ${p.name}）`);
        continue;
      }
      want = fixed;
    }
    if (spellings.length > 1) variants.push(`${p.playerId} ${spellings.join("→")} ＝ ${p.name}`);
    if (p.name !== want) bad.push(`${label} ${p.playerId}: ${p.name} ≠ ${want}`);
  }
  for (const id of published.keys()) if (!names.has(id)) bad.push(`${label} ${id}: 表の選手が players.json にいません`);
  const index = readGz<PlayerGameIndexFile>(path.join(dir, "player-game-index.json.gz"));
  for (const [id, name] of index?.players ?? []) if (name !== names.get(id)) bad.push(`${label} ${id}: 索引の名前 ${name} ≠ ${names.get(id)}`);
  if (season >= LATEST_SEASON_NAME_FIRST_SEASON) {
    const fouls = readGz<FoulsIndexFile>(path.join(dir, "fouls.json.gz"));
    for (const [id, name] of fouls?.players ?? []) if (names.has(id) && name !== names.get(id)) bad.push(`${label} ${id}: ファウルの名前 ${name} ≠ ${names.get(id)}`);
  }
  return { bad, players: players.length, variants };
}

async function main(): Promise<void> {
  let failures = 0;
  const check = (label: string, ok: boolean, detail = "") => {
    console.log(`${ok ? "ok" : "NG"} ${label}${ok ? "" : `\n   ${detail}`}`);
    if (!ok) failures += 1;
  };

  // ---- 1. 途中で表記が変わる作りものの選手 ----
  const games = [
    { date: "2026-10-03", scheduleKey: "9", name: "タロウ・テスト" },
    { date: "2026-10-04", scheduleKey: "100", name: "タロウ・テスト" },
    { date: "2026-12-20", scheduleKey: "99", name: "テスト　タロウ" }, // 全角空白
    { date: "2026-12-20", scheduleKey: "101", name: "テスト タロー" }, // 同じ日。試合IDは文字の順だと「99」のほうが後ろ
    { date: "2026-12-25", scheduleKey: "102", name: "" }, // 名前が空の行
  ];
  const nameOf = (season: string, order: typeof games) =>
    order.reduce<SeasonNameSource | undefined>((cur, g) => nextSeasonName(season, cur, g, g.name), undefined)?.name;
  const orders = <T,>(xs: T[]): T[][] => (xs.length <= 1 ? [xs] : xs.flatMap((x, i) => orders([...xs.slice(0, i), ...xs.slice(i + 1)]).map((r) => [x, ...r])));
  const all = orders(games);
  for (const season of ["2026-27", "2027-28", "2030-31"]) {
    const got = [...new Set(all.map((o) => nameOf(season, o)))];
    check(`${season}: 読む順番${all.length}通りのどれでも、最後の試合の名前（同じ日は試合IDの大きいほう・名前が空の行は使わない）`, JSON.stringify(got) === JSON.stringify(["テスト タロー"]), JSON.stringify(got));
  }
  check("2026-27: 最後の2試合が無ければ、その前の試合の名前（空白は半角1つ）", nameOf("2026-27", games.slice(0, 3)) === "テスト タロウ", String(nameOf("2026-27", games.slice(0, 3))));
  for (const season of ["2016-17", "2025-26"]) {
    const wrong = all.filter((o) => nameOf(season, o) !== normalizePlayerName(o[0]!.name));
    check(`${season}: 最初に読んだ試合の名前のまま`, wrong.length === 0, JSON.stringify(wrong[0]));
  }

  // ---- 2・3. 実データ（シーズン・リーグごとに分けて読む） ----
  const tasks: Task[] = readdirSync(DATA_DIR)
    .filter((s) => /^\d{4}-\d{2}$/.test(s))
    .sort()
    .flatMap((season) =>
      (["premier", "one"] as const).filter((c) => existsSync(path.join(DATA_DIR, seasonDirName(season, c), "games"))).map((category) => ({ season, category })),
    );
  const results = new Array<Result>(tasks.length);
  let next = 0;
  const runOne = async (): Promise<void> => {
    while (next < tasks.length) {
      const i = next++;
      results[i] = await new Promise<Result>((resolve, reject) => {
        const w = new Worker(fileURLToPath(import.meta.url), { workerData: tasks[i] });
        w.once("message", resolve);
        w.once("error", reject);
      });
    }
  };
  await Promise.all([runOne(), runOne(), runOne()]);
  tasks.forEach((t, i) => {
    const r = results[i]!;
    const latest = t.season >= LATEST_SEASON_NAME_FIRST_SEASON;
    check(`${t.season} ${t.category}: ${r.players}人の名前が${latest ? "最後に出た試合の名前" : "公開していた名前のまま"}（表記が2つ以上 ${r.variants.length}人）`, r.bad.length === 0, r.bad.slice(0, 8).join("\n   "));
    if (latest) for (const v of r.variants) console.log(`   ${v}`);
  });
  console.log(failures === 0 ? "\nすべて ok" : `\n${failures} 件の食い違い`);
  process.exit(failures === 0 ? 0 : 1);
}

if (isMainThread) await main();
else parentPort!.postMessage(checkSeason(workerData as Task));
