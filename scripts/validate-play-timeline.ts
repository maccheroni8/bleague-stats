// チーム詳細「プレイタイムライン」（src/lib/playTimeline.ts・shared/marginTimeline.ts）の検証。全シーズン・両リーグの全チームで、別のデータと突き合わせる。DESIGN.md 553章
//  1. 手で作った小さな例（欠場の試合が分母に入る・延長の分母は延長のあった試合だけ・並び順・延長の線は0から）で、答えが決めた値と一致する
//  2. margin-timeline: 得点を全部足すと、すべての試合で最終スコアの点差と一致する。出場区間のある試合には必ず得点の記録がある
//  3. 平均点差: 4Q終了の平均と、全試合の1Q〜4Q終了時点の点差が、試合ログのクォーター別の得点と一致する
//  4. プレータイムバー: 30秒ごとの割合の合計が5人を超えない・マスの合計が合計プレータイムと一致・合計プレータイムが選手の試合ログ（公式の出場時間）と近い・並び順が決まりどおり
// 使い方: npm run validate:play-timeline（src/ のコードを使うため esbuild でまとめて実行する）。1つでも食い違いがあれば終了コード1
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { marginsAt, type MarginTimelineFile } from "../shared/marginTimeline.ts";
import type { GameSummary, PlayerGameLog, TeamGameLog, TeamStintsFile } from "../shared/types.ts";
import { buildMarginPoints, buildPlayTimeline, CELL_SECONDS, compareTimelineRows, gamesOfCell, playedByGame, REGULATION_CELLS, shareOfCells, type MarginGame } from "../src/lib/playTimeline.ts";

const DATA_DIR = path.join(process.cwd(), "data");
let failures = 0;
function check(label: string, bad: readonly string[] | boolean): void {
  const list = typeof bad === "boolean" ? (bad ? [] : ["不一致"]) : bad;
  console.log(`${list.length === 0 ? "ok" : "NG"} ${label}${list.length === 0 ? "" : `\n   ${list.length}件 例: ${list.slice(0, 5).join(" ／ ")}`}`);
  if (list.length > 0) failures += 1;
}
const near = (a: number | null | undefined, b: number, eps = 1e-9) => a != null && Math.abs(a - b) < eps;
const readGz = <T>(file: string): T | null => (existsSync(file) ? (JSON.parse(gunzipSync(readFileSync(file)).toString("utf-8")) as T) : null);

// ---- 1. 手で作った例: g1（延長なし）・g2（1OT）。A は両方フル、F は g1 の最初の30秒だけ E の代わり ----
{
  const row = (g: number, period: number, start: number, end: number, players: number[]) => [g, period, start, end, ...players];
  const full = [0, 1, 2, 3, 4];
  const file = {
    teamId: "1",
    teamName: "",
    season: "2026-27",
    countKeys: [],
    games: ["g1", "g2", "g3"],
    players: ["A", "B", "C", "D", "E", "F"],
    rows: [
      row(0, 1, 0, 30, [0, 1, 2, 3, 5]),
      row(0, 1, 30, 600, full),
      ...[1, 2, 3].map((q) => row(0, q + 1, q * 600, (q + 1) * 600, full)),
      ...[0, 1, 2, 3].map((q) => row(1, q + 1, q * 600, (q + 1) * 600, full)),
      row(1, 5, 2400, 2700, full),
    ],
  } as TeamStintsFile;
  const t = buildPlayTimeline(file, ["g1", "g2", "g9"]);
  const of = (id: string) => t.rows.find((r) => r.playerId === id)!;
  check("例: 試合数2・記録の無い試合1・延長1試合", t.games === 2 && t.missingGames === 1 && t.overtimeGames.join() === "1" && t.scheduleKeys.join() === "g1,g2");
  check("例: 欠場した試合も分母（F は最初の30秒が2試合中1試合＝50%。次の30秒は0%）", near(of("F").shares[0], 0.5) && near(of("E").shares[0], 0.5) && near(of("F").shares[1], 0) && near(of("E").shares[1], 1));
  check("例: 1分刻みにまとめた割合（F の1分目は 30秒÷2試合÷60秒＝25%）", near(shareOfCells(of("F").shares, 0, 2), 0.25) && near(shareOfCells(of("E").shares, 0, 2), 0.75) && near(shareOfCells(of("A").shares, 80, 2), 1));
  check("例: 延長の分母は延長のあった試合だけ（A は100%）", near(of("A").shares[80], 1) && of("A").shares.length === 90);
  check("例: 平均は出場した試合で割る（A 42:30・F 0:30）", near(of("A").avgSeconds, 2550) && near(of("F").avgSeconds, 30) && of("F").games === 1);
  check("例: 並び順（平均の長い順）", t.rows.map((r) => r.playerId).join("") === "ABCDEF");
  const base = { playerId: "x", shares: [] as number[] };
  check("例: 平均が同じなら合計、合計も同じなら出場試合数", compareTimelineRows({ ...base, avgSeconds: 600, totalSeconds: 1200, games: 2 }, { ...base, avgSeconds: 600.4, totalSeconds: 600, games: 1 }) < 0 && compareTimelineRows({ ...base, avgSeconds: 600, totalSeconds: 1200, games: 2 }, { ...base, avgSeconds: 600.4, totalSeconds: 1200, games: 3 }) > 0);
  check("例: 欠場の判定（F は g2 に出ていない）", playedByGame(file).get("g1")!.has("F") && !playedByGame(file).get("g2")!.has("F"));
  // g1: ホームが10秒に3点、アウェイが40秒に2点。g2: 自チームはアウェイで、4Q同点・延長の60秒目に相手（ホーム）が2点
  const margin: MarginTimelineFile = { version: 1, season: "2026-27", games: { g1: [10, 3, 30, -2], g2: [20, 2, 0, -2, 2440, 2] } };
  const own: MarginGame[] = [{ scheduleKey: "g1", sign: 1, overtimes: 0 }, { scheduleKey: "g2", sign: -1, overtimes: 1 }];
  const pts = buildMarginPoints(margin, own, 1);
  const at = (sec: number) => pts.filter((p) => p.sec === sec && p.own !== null).at(-1)?.own;
  check("例: 平均点差（10秒 +1.5・40秒 +0.5・延長は0から・延長60秒 −2）", near(at(10), 1.5) && near(at(40), 0.5) && near(at(2400), 0) && near(at(2450), 0) && near(at(2460), -2));
}

// ---- 2〜4. 実データ ----
const finals: string[] = [];
const noScoring: string[] = [];
const q4: string[] = [];
const periodEnds: string[] = [];
const over5: string[] = [];
const cellSums: string[] = [];
const order: string[] = [];
const minutes: string[] = [];
let games = 0;
let teams = 0;
let players = 0;
let missing = 0;
let maxAvgDiff = 0;
const dirs = readdirSync(DATA_DIR).filter((s) => /^\d{4}-\d{2}$/.test(s)).sort().flatMap((s) => [s, path.join(s, "one")]).filter((d) => existsSync(path.join(DATA_DIR, d, "games")));
const noFile = dirs.filter((d) => !existsSync(path.join(DATA_DIR, d, "margin-timeline.json.gz")));
check(`得点差の推移のファイルが全シーズン・両リーグにある（${dirs.length}）`, noFile);
for (const d of dirs) {
  const dir = path.join(DATA_DIR, d);
  const margin = readGz<MarginTimelineFile>(path.join(dir, "margin-timeline.json.gz"));
  if (!margin) continue;
  const summaries = new Map((readGz<GameSummary[]>(path.join(dir, "games-summary.json.gz")) ?? []).map((g) => [g.scheduleKey, g]));
  for (const [key, encoded] of Object.entries(margin.games)) {
    const s = summaries.get(key);
    if (!s) continue; // 集計の対象でない試合（エキシビションなど）
    games += 1;
    const total = encoded.reduce((sum, v, i) => (i % 2 === 1 ? sum + v : sum), 0);
    if (total !== s.homeScore - s.awayScore) finals.push(`${d} ${key} ${total}≠${s.homeScore - s.awayScore}`);
  }
  // 選手×試合の公式の出場時間（同じシーズンに2クラブで出た選手がいるので、試合で引く）
  const officialMin = new Map<string, Map<string, { seconds: number; opponent: string }>>();
  for (const f of readdirSync(path.join(dir, "player-games"))) {
    const logs = readGz<PlayerGameLog[]>(path.join(dir, "player-games", f)) ?? [];
    officialMin.set(f.replace(".json.gz", ""), new Map(logs.map((g) => [g.scheduleKey, { seconds: g.min * 60, opponent: String(g.opponentTeamId) }])));
  }
  for (const f of readdirSync(path.join(dir, "team-stints"))) {
    const id = f.replace(".json.gz", "");
    const stints = readGz<TeamStintsFile>(path.join(dir, "team-stints", f))!;
    const logs = readGz<TeamGameLog[]>(path.join(dir, "team-games", f)) ?? [];
    teams += 1;
    const t = buildPlayTimeline(stints, logs.map((g) => g.scheduleKey));
    missing += t.missingGames;
    const counted = new Set(t.scheduleKeys);
    const own = logs.filter((g) => counted.has(g.scheduleKey));
    for (const g of own) if (!margin.games[g.scheduleKey]) noScoring.push(`${d} ${id} ${g.scheduleKey}`);
    const pts = buildMarginPoints(margin, own.map((g) => ({ scheduleKey: g.scheduleKey, sign: g.isHome ? 1 : -1, overtimes: g.overtimes ?? 0 })), 0);
    const complete = own.every((g) => g.periodPoints?.every((v) => v !== null) && g.opponentPeriodPoints?.every((v) => v !== null));
    if (complete && own.length > 0) {
      const official = own.reduce((s, g) => s + g.periodPoints!.reduce<number>((a, b) => a + b!, 0) - g.opponentPeriodPoints!.reduce<number>((a, b) => a + b!, 0), 0) / own.length;
      const got = pts.find((p) => p.sec === 2400)!.own;
      if (!near(got, official)) q4.push(`${d} ${id} ${got}≠${official}`);
    }
    for (const g of own) {
      const encoded = margin.games[g.scheduleKey];
      if (!encoded || !g.isHome) continue;
      for (let q = 1; q <= 4; q += 1) {
        const a = g.periodPoints?.slice(0, q);
        const b = g.opponentPeriodPoints?.slice(0, q);
        if (!a || !b || a.length < q || b.length < q || [...a, ...b].some((v) => v === null)) continue;
        const official = a.reduce<number>((s, v) => s + v!, 0) - b.reduce<number>((s, v) => s + v!, 0);
        const got = marginsAt(encoded, [q * 600])[0]!;
        if (got !== official) periodEnds.push(`${d} ${g.scheduleKey} ${q}Q ${got}≠${official}`);
      }
    }
    const cells = REGULATION_CELLS + t.overtimeGames.length * 10;
    for (let c = 0; c < cells; c += 1) if (t.rows.reduce((s, r) => s + r.shares[c]!, 0) > 5 + 1e-9) over5.push(`${d} ${id} ${c * CELL_SECONDS}秒`);
    for (const r of t.rows) {
      const sum = r.shares.reduce((s, v, c) => s + v * CELL_SECONDS * gamesOfCell(c, t.games, t.overtimeGames), 0);
      if (r.shares.length !== cells || !near(sum, r.totalSeconds, 1e-6)) cellSums.push(`${d} ${id} ${r.playerId} ${sum}≠${r.totalSeconds}`);
    }
    for (let i = 1; i < t.rows.length; i += 1) if (compareTimelineRows(t.rows[i - 1]!, t.rows[i]!) > 0) order.push(`${d} ${id}`);
    for (const r of t.rows) {
      const official = officialMin.get(r.playerId);
      if (!official) continue;
      players += 1;
      // 同じシーズンに2クラブで出た選手の、このクラブと対戦した試合（相手側で出場）は除く
      const total = own.filter((g) => official.get(g.scheduleKey)?.opponent !== id).reduce((s, g) => s + (official.get(g.scheduleKey)?.seconds ?? 0), 0);
      const diff = Math.abs(total - r.totalSeconds) / r.games;
      maxAvgDiff = Math.max(maxAvgDiff, diff);
      if (diff > 30) minutes.push(`${d} ${id} ${r.playerId} 公式${Math.round(total)}秒 出場区間${r.totalSeconds}秒 ${r.games}試合`);
    }
  }
}
check(`得点の合計が最終スコアの点差と一致（${games}試合）`, finals);
check("出場区間のある試合には、得点の記録もある", noScoring);
check("平均点差: 4Q終了が試合ログのクォーター別の得点と一致", q4);
check("点差: 全試合の1Q〜4Q終了が、試合ログのクォーター別の得点と一致", periodEnds);
check(`プレータイムバー: 30秒ごとの割合の合計が、延長も含めて5人を超えない（${teams}チーム・シーズン。出場区間の無い試合 のべ${missing}）`, over5);
check("プレータイムバー: 30秒のマスを足すと、延長も含めて合計プレータイムと一致", cellSums);
check("プレータイムバー: 並び順が決まりどおり", order);
check(`プレータイムバー: 平均プレータイムが公式の出場時間と30秒以内（${players}人・シーズン。最大 ${maxAvgDiff.toFixed(1)}秒）`, minutes);
console.log(failures === 0 ? "\nOK: すべて通りました" : `\nNG: ${failures}件`);
if (failures > 0) process.exit(1);
