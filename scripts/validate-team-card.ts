// チーム画像（10種類。DESIGN.md 563章）の、時点の書き方・シーズン終了の判定・ファイル名・上位／下位の範囲・差し色・読み込み方を確かめる
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { SOFT } from "../src/components/gameImages/parts";
import { layoutLongName } from "../src/lib/teamCard/leaderName";
import { teamCardAccent } from "../src/lib/teamCard/accent";
import { contrastRatio } from "../src/lib/color";
import { TEAM_CARD_PAGES, teamCardFilename, teamCardSeasonDone, teamCardStamp, traitRankRange, type TeamCardModel } from "../src/lib/teamCard/model";
import { teamColorOf } from "../src/lib/teamSeasonColors";
import { teamCardNames } from "../src/lib/teamCard/shortName";
import { buildWideLineups } from "../src/lib/teamCard/wideData";
import { surnameOf } from "../src/lib/playerSurname";

let bad = 0;
const eq = (label: string, actual: unknown, expected: unknown) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  console.log(`${ok ? "ok" : "NG"} ${label}`);
  if (!ok) {
    bad += 1;
    console.log(`   実際: ${JSON.stringify(actual)}\n   期待: ${JSON.stringify(expected)}`);
  }
};
type DoneInput = Parameters<typeof teamCardSeasonDone>[0];
const done = (o: { upcoming: string[]; games: [string, string][]; teams: [number, number][] }) =>
  teamCardSeasonDone({
    schedule: { upcomingGames: o.upcoming.map((k) => ({ scheduleKey: k, date: "2027-05-08", homeTeamName: "a", awayTeamName: "b" })) },
    summaries: o.games.map(([scheduleKey, gameType]) => ({ scheduleKey, gameType, gameEndedFlg: true })),
    teams: o.teams.map(([wins, losses]) => ({ wins, losses })),
  } as unknown as DoneInput);

eq("途中: 残りの試合がある → まだ", done({ upcoming: ["9"], games: [["1", "regular"]], teams: [[40, 19], [19, 40]] }), false);
eq("全日程が終わり、次の日程が無い → 終了", done({ upcoming: [], games: [["1", "regular"]], teams: [[40, 20], [20, 40]] }), true);
eq("全クラブが60試合を終え、チャンピオンシップの日程だけ載っている → 終了", done({ upcoming: ["cs1"], games: [["1", "regular"]], teams: [[40, 20], [20, 40]] }), true);
eq("チャンピオンシップの最中 → 終了", done({ upcoming: ["cs2"], games: [["1", "regular"], ["cs1", "playoff"]], teams: [[40, 20], [20, 40]] }), true);
eq("開幕前（試合なし） → まだ", done({ upcoming: ["1"], games: [], teams: [[0, 0], [0, 0]] }), false);

eq("時点: 途中・終了・打ち切り", [teamCardStamp("2026-27", false, "2026/12/06"), teamCardStamp("2026-27", true, "2027/05/02"), teamCardStamp("2019-20", true, "2020/03/15")], [
  { asOf: "2026年12月6日時点", fileStamp: "2026-12-06時点" },
  { asOf: "レギュラーシーズン終了時点", fileStamp: "レギュラーシーズン終了時点" },
  { asOf: "シーズン途中で終了", fileStamp: "シーズン途中で終了" },
]);
const name = (teamName: string, i: number) => teamCardFilename({ season: "2026-27", teamName, ...teamCardStamp("2026-27", false, "2026/12/20") } as TeamCardModel, i, "png");
eq("ファイル名", [name("宇都宮ブレックス", 0), name("A/B C", 9)], ["2026-27_宇都宮ブレックス_01_攻守マップ_2026-12-20時点.png", "2026-27_ABC_10_試合の流れ別の勝敗_2026-12-20時点.png"]);
eq("画像は10種類", TEAM_CARD_PAGES.length, 10);
eq("上位・下位の範囲（26・24・18・14チーム）と、どのチーム数でも半分を超えない", [[26, 24, 18, 14].map(traitRankRange), [14, 16, 18, 20, 22, 24, 25, 26].every((n) => traitRankRange(n) <= n / 2)], [[8, 7, 5, 4], true]);

// --- チーム内リーダーの長い名前: 縮める → 2行 → どちらも無理なら null（1文字＝大きさの幅で数える） ---
const slot = { weight: 700, size: 20, width: 200, minOneLine: 16, maxTwoLine: 16, minTwoLine: 15 };
const wide = (t: string, size: number) => [...t].length * size;
eq("長い名前: 下限までで入れば1行", layoutLongName("あ".repeat(12), slot, wide)?.lines.length, 1);
eq("長い名前: 1行で無理なら「・」で2行", layoutLongName("あいうえ・おかきくけこ・さしす", slot, wide)?.lines, ["あいうえ・", "おかきくけこ・さしす"]);
eq("長い名前: 「・」で分けられれば、姓の中の空白では切らない", layoutLongName("あいうえおかき・エル ダーウィッチ", slot, wide)?.lines, ["あいうえおかき・", "エル ダーウィッチ"]);
eq("長い名前: 分けられなければ null（名字だけの表示に戻る）", layoutLongName("あ".repeat(20), slot, wide), null);

// --- 実データ: 過去の季はすべて終了・差し色は全チーム・全シーズンで読める ---
const readGz = <T>(file: string): T => JSON.parse(gunzipSync(readFileSync(file)).toString("utf8")) as T;
const seasons = readdirSync("data").filter((d) => /^\d{4}-\d{2}$/.test(d)).sort();
const colors = readGz<Parameters<typeof teamColorOf>[0]>("data/team-colors.json.gz");
const notDone: string[] = [];
const faint: string[] = [];
let checked = 0;
for (const season of seasons) {
  for (const dir of [path.join("data", season), path.join("data", season, "one")]) {
    if (!existsSync(path.join(dir, "teams.json.gz"))) continue;
    const teams = readGz<{ teamId: string; wins: number; losses: number }[]>(path.join(dir, "teams.json.gz"));
    const input = { schedule: readGz(path.join(dir, "schedule.json.gz")), summaries: readGz(path.join(dir, "games-summary.json.gz")), teams } as unknown as DoneInput;
    if (season !== seasons[seasons.length - 1] && !teamCardSeasonDone(input)) notDone.push(dir);
    for (const t of teams) {
      checked += 1;
      const accent = teamCardAccent(teamColorOf(colors, t.teamId, season)) ?? "#003050";
      if ((contrastRatio(accent, SOFT) ?? 0) < 3) faint.push(`${season} ${t.teamId} ${accent}`);
    }
  }
}
eq("過去の季はすべて終了と判定する", notDone, []);
eq(`差し色と薄い灰色の枠の明るさの比が3以上（${checked}チーム・シーズン）`, faint, []);

// --- 画像の部品は、メニューで選んだときだけ読み込む ---
const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
const direct = walk("src")
  .filter((f) => /\.tsx?$/.test(f) && !/[\\/]teamCard[\\/]/.test(f))
  .filter((f) => /from\s+["'][^"']*\/teamCard\//.test(readFileSync(f, "utf8")));
eq("ふだんの画面のファイルが、画像の部品を直接読み込んでいない", direct, []);

// --- 「ジュニア」の付く名字（短い表記は「Jr.」） ---
const card = (names: string[]) => [...teamCardNames(names.map((n, i) => ({ id: String(i), name: n }))).values()];
const shorts = (names: string[]) => names.map((n) => surnameOf(n));
eq("「・ジュニア」は前の部分に Jr. を付ける", shorts(["ケリー・ブラックシアー・ジュニア", "アンソニー・ゲインズ・ジュニア"]), ["ブラックシアーJr.", "ゲインズJr."]);
eq("「・」なしで付く形もそろえる", shorts(["レイ・パークスジュニア", "ダラル・ウィリス ジュニア", "ディクソンジュニア タリキ", "クレイグウィリアムスジュニア"]), ["パークスJr.", "ウィリスJr.", "ディクソンJr.", "ウィリアムスJr."]);
eq("ハーパーはどの登録名でも同じ", shorts(["ハーパー・ジャン・ローレンス・ジュニア", "ジャン・ローレンス・ハーパージュニア", "ハーパー ジャン ジュニア"]), ["ハーパーJr.", "ハーパーJr.", "ハーパーJr."]);
eq("ジュニアが名前の一部の選手は変えない", shorts(["児玉 ジュニア", "ピータージュニア・オコエ", "アンソニー・ローレンス Ⅱ"]), ["児玉", "オコエ", "ローレンス Ⅱ"]);
eq("画像は入らないとき姓だけにする", card(["ケリー・ブラックシアー・ジュニア"]), [{ short: "ブラックシアーJr.", shortest: "ブラックシアー" }]);
eq("同じ名字の選手がいるときは Jr. を外さない", card(["ケリー・ブラックシアー・ジュニア", "ジョン・ブラックシアー"])[0]?.shortest, "ブラックシアーJr.");

// --- 8番: 移籍して今は別のチームの選手も、組に出ていれば名字にする。今の所属の同じ名字の選手とは見分ける ---
const stintsOf = (ids: string[]) => ({ teamId: "1", games: ["g"], players: ids, countKeys: ["pts", "poss"], rows: [[0, 1, 0, 600, 0, 1, 2, 3, 4, 10, 8, 8, 8]] });
const lineupNames = (list: [string, string][]) =>
  buildWideLineups(
    stintsOf(["a", "b", "c", "d", "e"]) as unknown as Parameters<typeof buildWideLineups>[0],
    [{ scheduleKey: "g" }] as unknown as Parameters<typeof buildWideLineups>[1],
    list.map(([name, team], i) => ({ playerId: "abcdefg"[i], name, teamId: team })) as unknown as Parameters<typeof buildWideLineups>[2],
    "1",
  )[0]?.names;
const five: [string, string][] = [["ラウリー・アルキンズ", "2"], ["田中 一郎", "1"], ["佐藤 二郎", "1"], ["鈴木 三郎", "1"], ["高橋 四郎", "1"]];
eq("移籍した選手も名字", lineupNames(five), ["アルキンズ", "田中", "佐藤", "鈴木", "高橋"]);
eq("今の所属に同じ名字がいれば両方とも見分ける", lineupNames([...five, ["ジョン・アルキンズ", "1"]])?.[0], "ラウリー・アルキンズ");

console.log(bad ? `\nNG: ${bad} 件` : "\nすべて一致しました");
process.exit(bad ? 1 : 0);
