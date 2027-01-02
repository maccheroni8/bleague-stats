// ランキング > 個人 > 通算記録の「平均」（通算の1試合平均・通算の成功率）の検証（検証専用）。
// 選手ごとの試合ログ（data/{season}/player-games/）・登録区分の記録・今季の名簿から、画面とは別の作り（分数のまま比べ、丸めは整数だけ）で数え直し、
// 公開用のビルドが作るファイル（scripts/lib/careerTotalsBuild.ts）から画面が出す表と、次が一致することを確かめる。
//  1. 全項目 × 試合区分3 × 会場3 × 登録区分6（区分なしを含む）× 現役2 × 下限で、対象の人数・載る選手の全員・順位・値の文字・試合数・成功数／試投数（両リーグ）
//     ふだん（validate:all）は時間を抑えるため、下限は「つまみの最初の値ならほかの条件の全部」「つまみの全部の値なら、登録区分・現役・会場を絞らないとき」。
//     絞り込みと最初の値以外の下限を組み合わせた分だけを省く。集計や絞り込みの決まりを変えたときは -- --full で全部の組み合わせを流す
//  2. 合計の順位のファイル（league-player-rankings.json）の試合数・得点など全項目の合計 ÷ 試合数と、平均の元の合計が同じ
//  3. 丸め: ちょうど半分の値が切り上がる（73÷40＝1.83 など）
// 使い方: npm run validate:career-average（全部の組み合わせ: -- --full。片方のリーグだけ: -- --league=premier。--full は2つのリーグを同時に流すと半分の時間で済む）
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { buildCareerTotals } from "./lib/careerTotalsBuild.ts";
import { currentSeason } from "./lib/season.ts";
import { DATA_DIR } from "./lib/storage.ts";
import { CAREER_AVG_ITEMS, CAREER_PCT_ITEMS, careerAverageDirection, careerAverageRows, listedCareerRows, formatCareerAverage, formatCareerPct } from "../src/lib/careerAverage";
import { careerMinRange, type CareerClass } from "../src/lib/careerTotalsFile";
import { rankPositions } from "../src/lib/seasonCompare";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;
const read = (p: string): Json => (existsSync(`${p}.gz`) ? JSON.parse(gunzipSync(readFileSync(`${p}.gz`)).toString("utf8")) : null);
let failures = 0;
let checked = 0;
function check(what: string, a: unknown, b: unknown): void {
  checked += 1;
  if (a === b) return;
  failures += 1;
  if (failures <= 30) console.error(`NG ${what}\n   画面 ${String(a)}\n   数え直し ${String(b)}`);
}

// ---- 項目の数え方（試合ログの行から。画面の定義は使わない） ----
type Log = Record<string, number> & { gameType: string; isHome: boolean; date: string };
const PER_GAME: Record<string, (g: Log) => number> = {
  minMinutes: (g) => Math.round(g.min! * 60),
  pts: (g) => g.pts!, fgm: (g) => g.fgm!, fga: (g) => g.fga!, twoPm: (g) => g.fgm! - g.tpm!, twoPa: (g) => g.fga! - g.tpa!, tpm: (g) => g.tpm!, tpa: (g) => g.tpa!,
  ftm: (g) => g.ftm!, fta: (g) => g.fta!, oreb: (g) => g.oreb!, dreb: (g) => g.dreb!, reb: (g) => g.reb!, ast: (g) => g.ast!, tov: (g) => g.tov!, stl: (g) => g.stl!,
  blk: (g) => g.blk!, stocks: (g) => g.stl! + g.blk!, pf: (g) => g.pf!, foulsDrawn: (g) => g.foulsDrawn!, blockedAgainst: (g) => g.blockedAgainst!, plusMinus: (g) => g.plusMinus!,
  fbps: (g) => g.ptfb!, pitp: (g) => g.pt2in!, secondChancePts: (g) => g.pt2nd!, ptsOffTov: (g) => g.ptsOffTov!, dunks: (g) => g.dunks!,
};
const KEYS = Object.keys(PER_GAME);
/** 率の項目: 成功数・試投数・1試合平均の成功数の下限（2倍した整数） */
const RATES: Record<string, [string, string, number]> = { fgPct: ["fgm", "fga", 3], twoPct: ["twoPm", "twoPa", 3], tpPct: ["tpm", "tpa", 3], ftPct: ["ftm", "fta", 2] };
const FEWER_IS_BETTER = new Set(["tov", "pf", "blockedAgainst"]);
/** つまみの値の全部と、最初の値（画面の定義とは別に書く） */
const SEASON_STEPS = Array.from({ length: 30 }, (_, i) => (i + 1) * 10);
const PLAYOFF_STEPS = [5, 10, 15, 20, 25, 30];
const INITIAL: Record<string, number> = { season: 120, seasonVenue: 60, playoff: 10, playoffVenue: 5 };
const CLASS_FILTERS: [string, string[] | null, CareerClass[] | null][] = [
  ["全選手", null, null],
  ["日本人", ["日本人"], ["jp"]],
  ["外国籍・帰化・アジア", ["外国籍", "帰化選手", "アジア特別枠"], ["foreign", "naturalized", "asia"]],
  ["外国籍", ["外国籍"], ["foreign"]],
  ["帰化", ["帰化選手"], ["naturalized"]],
  ["アジア特別枠", ["アジア特別枠"], ["asia"]],
];

/** n÷d を小数第 digits 位で四捨五入（絶対値で・ちょうど半分は切り上げ）した文字列。BigInt の割り算の余りだけで決める */
function exact(n: number, d: number, digits: number): string {
  const scaled = BigInt(Math.abs(n)) * 10n ** BigInt(digits);
  let q = scaled / BigInt(d);
  if ((scaled % BigInt(d)) * 2n >= BigInt(d)) q += 1n;
  const s = q.toString().padStart(digits + 1, "0");
  const body = digits === 0 ? s : `${s.slice(0, -digits)}.${s.slice(-digits)}`;
  return n < 0 && q !== 0n ? `-${body}` : body;
}
function expectedText(key: string, n: number, d: number): string {
  if (RATES[key]) return `${exact(n * 100, d, 2)}%`;
  if (key === "minMinutes") {
    const sec = Number(exact(n, d, 0));
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
  }
  const t = exact(n, d, 2);
  return key === "plusMinus" && n > 0 && t !== "0.00" ? `+${t}` : t;
}

for (const [n, d, want] of [[73, 40, "1.83"], [201, 200, "1.01"], [1, 200, "0.01"], [-1, 200, "-0.01"], [-1, 300, "0.00"], [0, 50, "0.00"], [9548, 434, "22.00"]] as const) check(`丸め ${n}÷${d}`, formatCareerAverage(n, d), want);
check("丸め 3÷32", formatCareerPct(3, 32), "9.38%");
check("平均の項目", CAREER_AVG_ITEMS.map((d) => d.key).sort().join(), [...KEYS].sort().join());
check("成功率の項目", CAREER_PCT_ITEMS.map((d) => d.key).join(), Object.keys(RATES).join());
for (const k of [...KEYS, ...Object.keys(RATES)]) check(`順位の向き ${k}`, careerAverageDirection(k).higherIsBetter, !FEWER_IS_BETTER.has(k));

const now = currentSeason();
const active = new Set<string>(["", "one"].flatMap((d) => ["players.json", "registered-players.json"].flatMap((f) => ((read(path.join(DATA_DIR, now, d, f)) ?? []) as Json[]).map((p) => String(p.playerId)))));
const masterClass = new Map<string, string>(((read(path.join(DATA_DIR, "players-master.json")) ?? []) as Json[]).map((p) => [String(p.playerId), p.classification]));
let overflow = 0;

const full = process.argv.includes("--full");
const only = process.argv.find((a) => a.startsWith("--league="))?.slice(9);
for (const league of (["premier", "one"] as const).filter((l) => !only || l === only)) {
  const sub = league === "one" ? "one" : "";
  // 選手 → [登録区分, 試合区分, 会場] ごとの合計
  const cells = new Map<string, Map<string, { games: number; sums: number[] }>>();
  for (const season of readdirSync(DATA_DIR).filter((d) => /^\d{4}-\d{2}$/.test(d))) {
    const dir = path.join(DATA_DIR, season, sub, "player-games");
    if (!existsSync(dir)) continue;
    const reg = read(path.join(DATA_DIR, season, sub, "registrations.json"))?.players ?? {};
    for (const f of readdirSync(dir)) {
      if (!f.endsWith(".json.gz")) continue;
      const id = f.slice(0, -8);
      const entry = reg[id];
      for (const g of read(path.join(dir, `${id}.json`)) as Log[]) {
        if (!(g.min! > 0) || (g.gameType !== "regular" && g.gameType !== "playoff")) continue;
        let cls: string | undefined = entry ? entry.classification : masterClass.get(id);
        for (const c of entry?.changes ?? []) if (c.from <= g.date) cls = c.classification;
        const key = `${cls}|${g.gameType}|${g.isHome ? "home" : "away"}`;
        const mine = cells.get(id) ?? new Map();
        cells.set(id, mine);
        const cell = mine.get(key) ?? { games: 0, sums: KEYS.map(() => 0) };
        mine.set(key, cell);
        cell.games += 1;
        KEYS.forEach((k, i) => (cell.sums[i] += PER_GAME[k]!(g)));
      }
    }
  }
  const file = await buildCareerTotals(league);
  const rankings = read(path.join(DATA_DIR, sub, "league-player-rankings.json"));
  for (const gameType of ["regular", "playoff", "both"] as const) {
    for (const venue of ["total", "home", "away"] as const) {
      const steps = gameType === "playoff" ? PLAYOFF_STEPS : SEASON_STEPS;
      const range = careerMinRange(gameType, venue);
      check(`つまみの最初の値 ${gameType} ${venue}`, range.initial, INITIAL[`${gameType === "playoff" ? "playoff" : "season"}${venue === "total" ? "" : "Venue"}`]);
      check(`つまみの値 ${gameType} ${venue}`, Array.from({ length: (range.max - range.min) / range.step + 1 }, (_, i) => range.min + i * range.step).join(), steps.join());
      for (const [className, labels, classes] of CLASS_FILTERS) {
        const totals = new Map<string, { games: number; v: Record<string, number> }>();
        for (const [id, mine] of cells) {
          const sums = KEYS.map(() => 0);
          let games = 0;
          for (const [key, cell] of mine) {
            const [cls, gt, ven] = key.split("|");
            if ((gameType !== "both" && gt !== gameType) || (venue !== "total" && ven !== venue) || (labels && !labels.includes(cls!))) continue;
            games += cell.games;
            cell.sums.forEach((x, i) => (sums[i] += x));
          }
          if (games > 0) totals.set(id, { games, v: Object.fromEntries(KEYS.map((k, i) => [k, sums[i]!])) });
        }
        if (!labels) {
          const table = (venue === "total" ? rankings.career : venue === "home" ? rankings.careerHome : rankings.careerAway)[gameType];
          for (const k of ["games", ...KEYS]) for (const [id, t] of totals) check(`${league} 合計の順位のファイル ${gameType} ${venue} ${k} ${id}`, k === "minMinutes" ? Math.round(table[k]![id]!.value * 60) : table[k]![id]!.value, k === "games" ? t.games : t.v[k]);
        }
        for (const activeOnly of [false, true]) {
          for (const minimum of full || (!labels && !activeOnly && venue === "total") ? steps : [range.initial]) {
            const base = [...totals].filter(([id, t]) => t.games >= minimum && (!activeOnly || active.has(id)));
            for (const key of [...KEYS, ...Object.keys(RATES)]) {
              const rate = RATES[key];
              const list = base
                .filter(([, t]) => !rate || (t.v[rate[1]]! > 0 && 2 * t.v[rate[0]]! >= rate[2] * t.games))
                .map(([id, t]) => ({ id, games: t.games, n: t.v[rate ? rate[0] : key]!, d: rate ? t.v[rate[1]]! : t.games }));
              const target = list.length;
              // 多い人が1位の項目（率・出場中の得失点差を除く）では、0.00 と表示される選手を並べない
              if (!rate && key !== "plusMinus" && !FEWER_IS_BETTER.has(key)) for (let i = list.length - 1; i >= 0; i--) if (key !== "minMinutes" && list[i]!.n * 200 < list[i]!.d) list.splice(i, 1);
              const sign = FEWER_IS_BETTER.has(key) ? 1 : -1;
              list.sort((a, b) => sign * (a.n * b.d - b.n * a.d) || Number(a.id) - Number(b.id));
              // 順位＝自分より良い表示値の人数＋1
              const texts = list.map((r) => expectedText(key, r.n, r.d));
              const want = list.map((r, i) => `${texts.indexOf(texts[i]!) + 1} ${r.id} ${texts[i]} ${r.games}${rate ? ` ${r.n}/${r.d}` : ""}`).join("\n");
              const all = careerAverageRows(file, { key, gameType, venue, classes, activeOnly, minGames: minimum });
              check(`対象の人数 ${league} ${key} ${gameType} ${venue} ${className} ${activeOnly ? "現役" : ""} ${minimum}試合`, all.length, target);
              const rows = listedCareerRows(all, key).sort((a, b) => sign * (a.value - b.value));
              const ranks = rankPositions(rows.map((r) => r.text));
              const got = rows.map((r, i) => `${ranks[i]} ${r.playerId} ${r.text} ${r.games}${rate ? ` ${r.made}/${r.tried}` : ""}`).join("\n");
              check(`${league} ${key} ${gameType} ${venue} ${className} ${activeOnly ? "現役" : ""} ${minimum}試合`, got, want);
              // 20位と同じ値が25人を超えて続く（ボタンにまとめる人数）組み合わせの数
              if (texts.length > 20) {
                const end = texts.lastIndexOf(texts[19]!) + 1;
                if (end > 25) {
                  overflow += 1;
                  if (process.argv.includes("--verbose")) console.log(`   20位の同じ値が${end}人まで: ${league} ${key} ${gameType} ${venue} ${className} ${activeOnly ? "現役" : ""} ${minimum}試合 ほか${end - 20}人 ${texts[19]}`);
                }
              }
            }
          }
        }
      }
    }
  }
  console.log(`   ${league}: 出場した選手${cells.size}人・ファイルの選手${file.players.length}人`);
  for (const k of ["pts", ...Object.keys(RATES)]) console.log(`   ${league} ${k} レギュラーシーズン・通算120試合以上の対象: ${careerAverageRows(file, { key: k, gameType: "regular", venue: "total", classes: null, activeOnly: false, minGames: 120 }).length}人`);
}
console.log(`   20位と同じ値が25人を超える組み合わせ: ${overflow}件`);
console.log(failures === 0 ? `ok 通算記録の平均: ${checked}件すべて一致（${full ? "全部の組み合わせ" : "代表の組み合わせ"}）` : `NG ${failures}件（${checked}件中）`);
process.exit(failures === 0 ? 0 : 1);
