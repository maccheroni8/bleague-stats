// 季ごとのチームロゴ（DESIGN.md 499章）の検証。台帳 data/logos/seasons/ledger.json と画像がそろっているか、
// シーズンからロゴを選ぶ処理（src/lib/teamSeasonLogos.ts）と、データ更新が前のロゴを残す処理（scripts/lib/seasonLogoLedger.ts）が決めたとおり動くか。外のサイトに問い合わせない
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { TEAM_SEASON_LOGOS, seasonLogoPath, type SeasonLogoEntry } from "../src/lib/teamSeasonLogos";
import { keepReplacedLogo, readSeasonLogoLedger } from "./lib/seasonLogoLedger.ts";

const logosDir = path.resolve("data", "logos"); // npm run で動かす（作業場所の直下で）
let failed = 0;
function check(name: string, ok: boolean): void {
  console.log(`${ok ? "ok  " : "NG  "} ${name}`);
  if (!ok) failed++;
}

// 1. 台帳の画像がそろっている（400×400 の PNG）・古い順・同じ季が重ならない・今のロゴもある
for (const [teamId, list] of Object.entries(TEAM_SEASON_LOGOS) as [string, SeasonLogoEntry[]][]) {
  check(`${teamId} の今のロゴ data/logos/${teamId}.png がある`, existsSync(path.join(logosDir, `${teamId}.png`)));
  check(`${teamId} の区切りが古い順で重ならない`, list.every((e, i) => i === 0 || list[i - 1]!.through < e.through));
  for (const e of list) {
    const f = path.join(logosDir, "seasons", e.file);
    if (!existsSync(f)) { check(`${e.file} がある`, false); continue; }
    const m = await sharp(f).metadata();
    check(`${e.file} が 400×400 の PNG（${m.format} ${m.width}×${m.height}）`, m.format === "png" && m.width === 400 && m.height === 400);
    check(`${e.file} の名前が ${teamId}_${e.through}.png`, e.file === `${teamId}_${e.through}.png`);
    check(`${e.file} に取り先と説明がある`, e.note.length > 0 && e.source.length > 0);
  }
}

// 2. シーズンからロゴを選ぶ
const cases: [string, string | undefined, string | undefined][] = [
  ["727", "2017-18", "seasons/727_2017-18.png"], // 川崎 東芝の時代
  ["727", "2018-19", undefined], // 稲妻のロゴ（今のロゴ）
  ["699", "2016-17", "seasons/699_2016-17.png"], // 京都 刷新前
  ["699", "2017-18", undefined],
  ["721", "2016-17", "seasons/721_2016-17.png"], // 広島 D.FLIES
  ["721", "2017-18", "seasons/721_2021-22.png"], // 広島 DRAGONFLIES に戻した
  ["721", "2022-23", undefined],
  ["726", "2017-18", "seasons/726_2017-18.png"],
  ["726", "2018-19", "seasons/726_2025-26.png"],
  ["726", "2026-27", undefined],
  ["703", "2018-19", "seasons/703_2018-19.png"],
  ["703", "2019-20", undefined],
  // B2・B.ONE の季（DESIGN.md 511章）。B1 と B2 を行き来したクラブ（西宮・福岡）は、B1 の季の絵が変わらないこと
  ["718", "2016-17", "seasons/718_2022-23.png"], // 西宮 B2 2016-17 も後の季と同じ緑の円のロゴ（2026-12-09 ユーザー指定）
  ["718", "2017-18", "seasons/718_2022-23.png"], // 西宮 B1 2017-18 は前からの緑の円のロゴのまま
  ["753", "2017-18", "seasons/753_2017-18.png"], // 福岡 B2 2017-18 の刷新前のロゴ
  ["753", "2018-19", undefined], // 福岡 B1 2018-19 は今のロゴのまま
  ["722", "2021-22", "seasons/722_2021-22.png"], // 香川 刷新前
  ["722", "2022-23", "seasons/722_2024-25.png"], // 香川 文字が黒
  ["722", "2025-26", undefined],
  ["714", "2020-21", "seasons/714_2020-21.png"], // 東京エクセレンス
  ["714", "2021-22", undefined],
  ["706", "2016-17", undefined], // 台帳に無いクラブ
  ["727", undefined, undefined], // シーズンを渡さなければ今のロゴ
];
for (const [teamId, season, want] of cases) check(`${teamId} ${season ?? "（シーズン無し）"} → ${want ?? "今のロゴ"}`, seasonLogoPath(teamId, season) === want);

// 3. データ更新が前のロゴを残す（一時フォルダで）
const tmp = mkdtempSync(path.join(os.tmpdir(), "season-logos-"));
try {
  mkdirSync(path.join(tmp, "seasons"), { recursive: true });
  writeFileSync(path.join(tmp, "seasons", "ledger.json"), JSON.stringify({ description: "test", teams: { "1": [{ through: "2020-21", file: "1_2020-21.png", note: "n", source: "s" }] } }));
  const a = Buffer.from("old"), b = Buffer.from("new");
  check("同じ画像なら何もしない", !(await keepReplacedLogo(tmp, "1", a, a, "2027-28", "2027-08-01")));
  check("前のロゴが無ければ何もしない", !(await keepReplacedLogo(tmp, "1", null, b, "2027-28", "2027-08-01")));
  check("変わっていたら前のロゴを残す", await keepReplacedLogo(tmp, "1", a, b, "2027-28", "2027-08-01"));
  const led = readSeasonLogoLedger(tmp);
  check("台帳に 2026-27 までの区切りが古い順で足される", JSON.stringify(led.teams["1"]!.map((e: SeasonLogoEntry) => e.through)) === JSON.stringify(["2020-21", "2026-27"]));
  check("前のロゴの画像が残る", readFileSync(path.join(tmp, "seasons", "1_2026-27.png")).equals(a));
  check("同じ変更を二度足さない", !(await keepReplacedLogo(tmp, "1", b, Buffer.from("again"), "2027-28", "2027-09-01")));
  check("新しいクラブにも足せる", await keepReplacedLogo(tmp, "9", a, b, "2027-28", "2027-08-01") && readSeasonLogoLedger(tmp).teams["9"]!.length === 1);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (failed) process.exit(1);
