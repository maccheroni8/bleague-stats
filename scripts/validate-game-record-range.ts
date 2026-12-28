// ランキングの1試合記録・勝負所・達成記録・On/Off と、全チームスタッツの「対象期間」（前半戦・後半戦・バイウィークの区間・期間指定）の確認（検証専用。手で実行する）。
// 導出データを作ったあと（`npm run build:data` のあと）に、全シーズン・B.PREMIER／B.ONE で、画面の集計を別の元から数え直した結果と比べる:
//  1. 1試合記録（個人・チーム）: 公式の試合データ（data/{season}/games/ のボックススコア）から、日付と「そのチームの何試合目か」で選んで並べ直した結果と一致
//  2. 達成記録: 同じ公式の試合データから数えた達成試合数・出場試合数と一致。達成率の掲載基準は、期間の中の「最後のチーム」の試合数の85%以上を数え直した選手と一致
//  3. 勝負所: 選手の試合ログの決勝弾などを、公式の試合データの日付で選んで足した結果と一致
//  4. On/Off・2人の組・3人の組: 出場区間を、公式の試合データの日付で選んだ試合だけで数え直した結果（ラインナップ検索と同じ関数）と一致
//  8. アシストペア: 公式の試合の経過から作り直したペアを、日付で選んで足した結果と一致
//  9. 達成率の掲載基準の分母が、シーズン成績の区間の出場率（575章。playerTenureScope）の分母と一致
//  5. 全チームスタッツ: 期間で絞ったチームの試合ログの得点・失点・試合数が、公式の試合データのスコアと一致
//  6. 区間をすべて足すとシーズン全体になる（またがない区間で、同じ試合が2つの区間に入らない）、期間を「シーズン全体」にすると条件なしと同じ
//  7. 感度: 終わりの日を1日ずらすと、結果が変わる区間がある
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { DATA_DIR, readJson } from "./lib/storage.ts";
import { applyBoxscoreNameFills } from "../shared/boxscoreNameFills.ts";
import { withChronologicalPlayByPlays } from "../shared/pbpOrder.ts";
import { computeAssistedScoring } from "../shared/assistedScoring.ts";
import type { AssistPairsFile } from "../shared/assistPairs.ts";
import { compactStints, type CompactStints } from "../shared/onCourtTotals.ts";
import type { PlayerGameIndexFile, TeamGameIndexFile } from "../shared/gameIndex.ts";
import type { ScheduleFileExtended } from "../shared/resultOnlyGames.ts";
import type { GameSummary, PlayerGameLog, TeamGameLog, TeamStintsFile } from "../shared/types.ts";
import { biweekPeriodRange, leagueBiweekPeriods } from "../src/lib/biweekSituation.ts";
import { CLUTCH_MEASURES, CLUTCH_WINDOWS, queryAssistPairs, queryClutch } from "../src/lib/clutchQuery.ts";
import { viewPlayerGameIndex, viewTeamGameIndex } from "../src/lib/gameIndex.ts";
import { DEFAULT_GAME_RECORD_CONDITIONS, type GameRecordConditions } from "../src/lib/gameRecordConditions.ts";
import { playerQueryStats, queryPlayerGameRecords, queryTeamGameRecords, teamQueryStat } from "../src/lib/gameRecordQuery.ts";
import { LINEUP_MIN_POSSESSIONS, LINEUP_SHARE_DEFAULT, lineupSeasonSupported, queryLineupRanking } from "../src/lib/lineupRanking.ts";
import { searchLineup } from "../src/lib/lineupSearch.ts";
import { buildSeasonHalves } from "../src/lib/seasonHalves.ts";
import { filterGameLogs, type SituationalRange } from "../src/lib/situational.ts";
import { DEFAULT_STAT_CONDITIONS } from "../src/lib/statConditions.ts";
import { playerTenureScope } from "../src/lib/playerSituationScope.ts";
import { playedAndTeamGames, queryThresholdCount } from "../src/lib/thresholdQuery.ts";

let failures = 0;
class Group {
  total = 0;
  bad = 0;
  samples: string[] = [];
  constructor(readonly label: string) {}
  add(ok: boolean, detail: () => string): void {
    this.total += 1;
    if (ok) return;
    this.bad += 1;
    if (this.samples.length < 4) this.samples.push(detail());
  }
  report(): void {
    const ok = this.bad === 0 && this.total > 0;
    if (!ok) failures += 1;
    console.log(`${ok ? "ok" : "NG"} ${this.label}（${this.total}件）${ok ? "" : `\n   ${this.bad}件の食い違い\n   ${this.samples.join("\n   ")}`}`);
  }
}

const ALL = 1_000_000;
const GAME_TYPES = ["regular", "playoff", "both"] as const;

interface RawBox { Category: number; PeriodCategory: number; PlayerID: string; TeamID: string; PlayTime: string; Point: number; RB_TOT: number; AS: number }
interface RawGame { scheduleKey: string; date: string; homeTeam: { id: string }; awayTeam: { id: string }; homeScore: number; awayScore: number; raw?: { HomeBoxscores?: RawBox[]; AwayBoxscores?: RawBox[] } }
interface Row { key: string; date: string; type: string; id: string; team: string; home: boolean; sec: number; pts: number; reb: number; ast: number }

const g = {
  player: new Group("1試合記録（個人）: 公式の試合データから並べ直した順位・値と一致"),
  team: new Group("1試合記録（チーム）: 公式の試合データのスコアから並べ直した順位・値と一致"),
  count: new Group("達成記録（達成試合数・出場試合数）: 公式の試合データから数えた値と一致"),
  rate: new Group("達成記録（達成率の掲載基準）: 期間の中の最後のチームの試合数の85%以上を数え直した選手と一致"),
  clutch: new Group("勝負所: 試合ログを日付で選んで足した順位・値と一致"),
  lineup: new Group("On/Off・2人の組: 日付で選んだ試合だけの出場区間から数え直した行・値と一致"),
  trio: new Group("3人の組: 日付で選んだ試合だけの出場区間から数え直した行・値と一致"),
  pair: new Group("アシストペア: 公式の試合の経過から作り直して足した順位・値と一致"),
  pairNone: new Group("アシストペア: 期間を選ばないとき（条件なし）も、作り直して足した順位・値と一致"),
  tenure: new Group("達成率の掲載基準の出場試合数・分母: シーズン成績の区間の出場率（575章）と一致（選手ごと）"),
  teams: new Group("全チームスタッツ: 期間で絞った試合数・得点・失点が公式の試合データと一致"),
  sum: new Group("またがない区間・前半戦と後半戦を足すとシーズン全体（重なりなし）"),
  none: new Group("「シーズン全体」は、期間の条件が無いときと同じ"),
};
let sensitive = 0;
let manualRows = 0;
let trioRows = 0;
let periodsSeen = 0;
let crossing = 0;

const seconds = (t: string) => {
  const [m, s] = (t || "0:0").split(":").map(Number);
  return (m || 0) * 60 + (s || 0);
};
const ranked = (list: { id: string; v: number }[]) => {
  const sorted = [...list].sort((a, b) => b.v - a.v || (a.id < b.id ? -1 : 1));
  let rank = 0;
  return sorted.map((e, i) => {
    if (i === 0 || e.v !== sorted[i - 1]!.v) rank = i + 1;
    return `${rank}:${e.id}:${e.v}`;
  }).sort();
};
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

// シーズンを書くと、そのシーズンだけ（分けて同時に流せる）: npm run validate:game-record-range -- 2025-26 2026-27
const only = process.argv.slice(2);
const seasons = readdirSync(DATA_DIR).filter((s) => /^\d{4}-\d{2}$/.test(s) && (only.length === 0 || only.includes(s))).sort();
for (const season of seasons) {
  for (const league of ["premier", "one"] as const) {
    const dir = path.join(DATA_DIR, league === "one" ? path.join(season, "one") : season);
    if (!existsSync(path.join(dir, "player-game-index.json.gz"))) continue;
    const label0 = `${season} ${league}`;
    const summaries = (await readJson<GameSummary[]>(path.join(dir, "games-summary.json")))!;
    const schedule = (await readJson<ScheduleFileExtended>(path.join(dir, "schedule.json"))) ?? null;
    const typeOf = new Map(summaries.filter((s) => s.gameEndedFlg && (s.gameType === "regular" || s.gameType === "playoff")).map((s) => [s.scheduleKey, s.gameType]));
    const pView = viewPlayerGameIndex((await readJson<PlayerGameIndexFile>(path.join(dir, "player-game-index.json")))!);
    const tView = viewTeamGameIndex((await readJson<TeamGameIndexFile>(path.join(dir, "team-game-index.json")))!);

    // ---- 公式の試合データ ----
    const raws: RawGame[] = [];
    const rows: Row[] = [];
    const noBox = new Set<string>();
    /** 前後半5分ずつの特別な試合（達成記録・出場区間は数えない）。1チームの出場時間の合計が、ふつうの試合（200分）の半分に満たない試合 */
    const SHORT_KEYS = new Set<string>();
    for (const f of readdirSync(path.join(dir, "games")).filter((x) => x.endsWith(".json.gz"))) {
      const raw = (await readJson<RawGame>(path.join(dir, "games", f.replace(/\.gz$/, ""))))!;
      const type = typeOf.get(raw.scheduleKey);
      if (!type) continue;
      raws.push(raw);
      const box = [...(raw.raw?.HomeBoxscores ?? []), ...(raw.raw?.AwayBoxscores ?? [])].filter((b) => Number(b.Category) === 1 && Number(b.PeriodCategory) === 18);
      if (box.length === 0) noBox.add(raw.scheduleKey);
      else if (box.filter((b) => String(b.TeamID) === raw.homeTeam.id).reduce((a, b) => a + seconds(b.PlayTime), 0) < 100 * 60) SHORT_KEYS.add(raw.scheduleKey);
      for (const b of box) {
        const sec = seconds(b.PlayTime);
        if (sec <= 0) continue;
        rows.push({ key: raw.scheduleKey, date: raw.date, type, id: String(b.PlayerID), team: String(b.TeamID), home: String(b.TeamID) === raw.homeTeam.id, sec, pts: Number(b.Point), reb: Number(b.RB_TOT), ast: Number(b.AS) });
      }
    }
    const rawByKey = new Map(raws.map((r) => [r.scheduleKey, r]));
    const logs = new Map<string, PlayerGameLog[]>();
    for (const f of readdirSync(path.join(dir, "player-games")).filter((x) => x.endsWith(".json.gz"))) {
      const id = f.replace(/\.json\.gz$/, "");
      const list = ((await readJson<PlayerGameLog[]>(path.join(dir, "player-games", `${id}.json`))) ?? []).filter((x) => typeOf.has(x.scheduleKey));
      logs.set(id, list);
      // 公式のボックススコアに選手番号が無い行は、同じ試合・同じ側で同じ値の試合ログの選手にする
      for (const r of rows) if (r.id === "null" && list.some((l) => l.scheduleKey === r.key && l.isHome === r.home && l.pts === r.pts && l.reb === r.reb && l.ast === r.ast && Math.round(l.min * 60) === r.sec)) r.id = id;
      // 公式のボックススコアが無い試合（手入力）は、試合ログの値を使う
      for (const l of list) {
        const raw = rawByKey.get(l.scheduleKey);
        if ((raw && !noBox.has(l.scheduleKey)) || l.min <= 0) continue;
        manualRows += 1;
        const s = summaries.find((x) => x.scheduleKey === l.scheduleKey)!;
        rows.push({ key: l.scheduleKey, date: s.date, type: s.gameType, id, team: l.isHome ? s.homeTeamId : s.awayTeamId, home: l.isHome, sec: l.min * 60, pts: l.pts, reb: l.reb, ast: l.ast });
      }
    }
    const teamLogs = new Map<string, TeamGameLog[]>();
    for (const t of tView.file.teams) teamLogs.set(t[0], (await readJson<TeamGameLog[]>(path.join(dir, "team-games", `${t[0]}.json`))) ?? []);

    // アシストペア（公式の選手番号が抜けた行を補ったあとに作る）
    const pairFile = (await readJson<AssistPairsFile>(path.join(dir, "assist-pairs.json")))!;
    const rawPairs: { id: string; key: string; date: string; type: string; team: string; n: number[] }[] = [];
    for (const raw of raws) {
      const side = new Map(rows.filter((x) => x.key === raw.scheduleKey).map((x) => [x.id, x.team]));
      for (const p of computeAssistedScoring(withChronologicalPlayByPlays(applyBoxscoreNameFills({ ...raw, season } as never)).raw.PlayByPlays ?? []).pairs.values()) {
        const team = side.get(p.scorerId);
        if (team) rawPairs.push({ id: `${p.assisterId}>${p.scorerId}`, key: raw.scheduleKey, date: raw.date, type: typeOf.get(raw.scheduleKey)!, team, n: [p.assisted2m, p.assisted3m, p.assistedFtm] });
      }
    }
    const summaryByKey = new Map(summaries.map((x) => [x.scheduleKey, x]));
    const ownTeamOf = (x: { scheduleKey: string; isHome: boolean }) => (x.isHome ? summaryByKey.get(x.scheduleKey)?.homeTeamId : summaryByKey.get(x.scheduleKey)?.awayTeamId);

    // ---- 何試合目か（前半戦・後半戦）: 自分で数える ----
    const played = new Map<string, { key: string; date: string }[]>();
    const addGame = (team: string, key: string, date: string) => {
      const list = played.get(team) ?? played.set(team, []).get(team)!;
      if (!list.some((x) => x.key === key)) list.push({ key, date });
    };
    for (const s of summaries) if (s.gameEndedFlg && s.gameType === "regular") for (const t of [s.homeTeamId, s.awayTeamId]) addGame(t, s.scheduleKey, rawByKey.get(s.scheduleKey)?.date ?? s.date);
    for (const s of schedule?.resultOnlyGames ?? []) if (s.gameType === "regular") for (const t of [s.homeTeamId, s.awayTeamId]) addGame(t, s.scheduleKey, s.date);
    const halfOf = new Map<string, 1 | 2>();
    for (const [team, list] of played) {
      list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.key < b.key ? -1 : 1));
      const first = ["2019-20", "2020-21", "2021-22"].includes(season) ? Math.ceil(list.length / 2) : 30;
      list.forEach((x, i) => halfOf.set(`${team}|${x.key}`, i < first ? 1 : 2));
    }

    // ---- 対象期間の一覧 ----
    const periods = leagueBiweekPeriods(summaries, schedule);
    const halves = buildSeasonHalves(season, league, summaries, schedule?.resultOnlyGames);
    periodsSeen += periods.length;
    crossing += periods.filter((p) => p.spansBreak).length;
    const dates = [...rawByKey.values()].map((r) => r.date).sort();
    const inDates = (start: string, end: string) => (_t: string, _k: string, d: string) => (start === "" || d >= start) && (end === "" || d <= end);
    const cases: { name: string; range: SituationalRange; ok: (team: string, key: string, date: string) => boolean }[] = [
      ...periods.map((p) => ({ name: p.label, range: biweekPeriodRange(p) as SituationalRange, ok: inDates(p.start ?? "", p.end ?? "") })),
      ...([1, 2] as const).map((h) => ({ name: h === 1 ? "前半戦" : "後半戦", range: { kind: "half", half: h, byGame: halves.bySide } as SituationalRange, ok: (t: string, k: string) => halfOf.get(`${t}|${k}`) === h })),
      { name: "期間指定", range: { kind: "dateRange", start: dates[Math.floor(dates.length / 5)]!, end: dates[Math.floor(dates.length / 2)]! }, ok: inDates(dates[Math.floor(dates.length / 5)]!, dates[Math.floor(dates.length / 2)]!) },
    ];
    const cond = (range?: SituationalRange): GameRecordConditions => (range ? { ...DEFAULT_GAME_RECORD_CONDITIONS, range } : DEFAULT_GAME_RECORD_CONDITIONS);
    const base = { group: "all" as const, rookies: null };
    const pStats = playerQueryStats("record").filter((s) => ["pts", "reb", "ast"].includes(s.key));
    const playerTop = (range: SituationalRange | undefined, gameType: (typeof GAME_TYPES)[number], key: string) =>
      queryPlayerGameRecords({ ...base, views: [pView], gameType, conditions: cond(range), positions: [], statConditions: DEFAULT_STAT_CONDITIONS, stat: pStats.find((s) => s.key === key)!, includeSpecial: true, topN: ALL }).rows.map((r) => `${r.rank}:${r.scheduleKey}-${r.playerId}:${r.value}`).sort();

    // 出場区間
    const stints = new Map<string, TeamStintsFile>();
    const compact = new Map<string, CompactStints>();
    if (lineupSeasonSupported(season)) {
      for (const t of pView.file.teams) {
        const f = await readJson<TeamStintsFile>(path.join(dir, "team-stints", `${t[0]}.json`));
        if (!f) continue;
        stints.set(t[0], f);
        compact.set(t[0], compactStints(f));
      }
    }

    for (const c of cases) {
      for (const gameType of GAME_TYPES) {
        const at = `${label0} ${c.name} ${gameType}`;
        const inScope = (type: string) => gameType === "both" || type === gameType;
        const scoped = rows.filter((r) => inScope(r.type) && c.ok(r.team, r.key, r.date));
        // 1. 個人
        for (const key of ["pts", "reb", "ast"] as const) {
          const want = ranked(scoped.map((r) => ({ id: `${r.key}-${r.id}`, v: r[key] })));
          const got = playerTop(c.range, gameType, key);
          g.player.add(same(want, got), () => `${at} ${key}: 画面 ${got.length}行 / 公式 ${want.length}行 ${got.find((x) => !want.includes(x))} / ${want.find((x) => !got.includes(x))}`);
        }
        // 1. チーム
        const sides = raws.flatMap((r) => ([true, false] as const).map((home) => ({ key: r.scheduleKey, date: r.date, type: typeOf.get(r.scheduleKey)!, team: home ? r.homeTeam.id : r.awayTeam.id, pts: home ? r.homeScore : r.awayScore, opp: home ? r.awayScore : r.homeScore })));
        const scopedSides = sides.filter((r) => inScope(r.type) && c.ok(r.team, r.key, r.date));
        {
          const want = ranked(scopedSides.map((r) => ({ id: `${r.key}-${r.team}`, v: r.pts })));
          const got = queryTeamGameRecords({ views: [tView], gameType, conditions: cond(c.range), statConditions: DEFAULT_STAT_CONDITIONS, stat: teamQueryStat("record", "pts")!, includeSpecial: true, topN: ALL }).rows.map((r) => `${r.rank}:${r.scheduleKey}-${r.teamId}:${r.value}`).sort();
          g.team.add(same(want, got), () => `${at}: 画面 ${got.length}行 / 公式 ${want.length}行 ${got.find((x) => !want.includes(x))} / ${want.find((x) => !got.includes(x))}`);
        }
        // 5. 全チームスタッツ（画面と同じ絞り込み）
        for (const [team, list] of teamLogs) {
          const got = filterGameLogs(list.filter((x) => inScope(x.gameType)), { range: c.range, includePlayoffs: true }, undefined, undefined, season, () => team, league);
          const want = scopedSides.filter((r) => r.team === team);
          const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
          g.teams.add(got.length === want.length && sum(got.map((x) => x.teamScore)) === sum(want.map((x) => x.pts)) && sum(got.map((x) => x.opponentScore)) === sum(want.map((x) => x.opp)), () => `${at} ${team}: 画面 ${got.length}試合 / 公式 ${want.length}試合`);
        }
        // 2. 達成記録（PTS 20以上・10以上）
        const noShort = scoped.filter((r) => !SHORT_KEYS.has(r.key));
        for (const value of [20, 10]) {
          const acc = new Map<string, { n: number; gp: number; last: Row }>();
          for (const r of noShort) {
            const a = acc.get(r.id) ?? { n: 0, gp: 0, last: r };
            a.gp += 1;
            if (r.pts >= value) a.n += 1;
            if (r.date > a.last.date || (r.date === a.last.date && r.key > a.last.key)) a.last = r;
            acc.set(r.id, a);
          }
          const input = { ...base, views: [pView], gameType, conditions: cond(c.range), positions: [], threshold: { match: "all" as const, conditions: [{ id: 1, key: "pts", op: "gte" as const, value: String(value) }] }, includeSpecial: false, career: false };
          const wantCount = [...acc].filter(([, a]) => a.n > 0).map(([id, a]) => `${id}:${a.n}/${a.gp}:${a.last.team}`).sort();
          const gotCount = queryThresholdCount({ ...input, sort: "count" })!.rows.map((r) => `${r.playerId}:${r.count}/${r.games}:${r.teamId}`).sort();
          g.count.add(same(wantCount, gotCount), () => `${at} PTS${value}: ${gotCount.find((x) => !wantCount.includes(x))} / ${wantCount.find((x) => !gotCount.includes(x))}`);
          const teamGames = new Map<string, number>();
          for (const r of scopedSides) if (!SHORT_KEYS.has(r.key)) teamGames.set(r.team, (teamGames.get(r.team) ?? 0) + 1);
          const wantRate = [...acc].filter(([, a]) => a.n > 0 && a.gp / (teamGames.get(a.last.team) ?? Infinity) >= 0.85).map(([id, a]) => `${id}:${a.n / a.gp}`).sort();
          const gotRate = queryThresholdCount({ ...input, sort: "rate" })!.rows.map((r) => `${r.playerId}:${r.value}`).sort();
          g.rate.add(same(wantRate, gotRate), () => `${at} PTS${value}: 画面 ${gotRate.length}人 / 数え直し ${wantRate.length}人 ${gotRate.find((x) => !wantRate.includes(x))} / ${wantRate.find((x) => !gotRate.includes(x))}`);
        }
        // 3. 勝負所
        for (const [wi, window] of CLUTCH_WINDOWS.entries()) {
          for (const [mi, measure] of CLUTCH_MEASURES.entries()) {
            const sum = new Map<string, number>();
            for (const [id, list] of logs) {
              for (const l of list) {
                const raw = rawByKey.get(l.scheduleKey);
                if (!raw || !inScope(typeOf.get(l.scheduleKey)!) || !c.ok(l.isHome ? raw.homeTeam.id : raw.awayTeam.id, l.scheduleKey, raw.date)) continue;
                const n = (l.clutch?.[wi * 6 + mi * 2] ?? 0) + (l.clutch?.[wi * 6 + mi * 2 + 1] ?? 0);
                if (n > 0) sum.set(id, (sum.get(id) ?? 0) + n);
              }
            }
            const want = ranked([...sum].map(([id, v]) => ({ id, v })));
            const got = queryClutch({ ...base, views: [pView], gameType, conditions: cond(c.range), measure, window, topN: ALL }).rows.map((r) => `${r.rank}:${r.playerId}:${r.value}`).sort();
            g.clutch.add(same(want, got), () => `${at} ${window}分 ${measure}: ${got.find((x) => !want.includes(x))} / ${want.find((x) => !got.includes(x))}`);
          }
        }
        // 4. On/Off・2人の組（レギュラーと合算。2人の組は直近の3シーズンだけ）
        if (compact.size > 0 && gameType !== "playoff") {
          for (const unit of season >= "2024-25" ? (["onoff", "duo"] as const) : (["onoff"] as const)) {
            const got = queryLineupRanking({ ...base, data: [{ view: pView, stints: compact }], unit, gameType, conditions: cond(c.range), positions: [], periods: null, sharePct: LINEUP_SHARE_DEFAULT[unit] }).rows
              .map((r) => `${r.key}|${r.on.games}|${r.on.seconds}|${r.on.ownPoints}|${r.on.oppPoints}|${r.on.ownPoss}|${r.on.oppPoss}${unit === "onoff" ? `|${r.off!.ownPoints}|${r.off!.oppPoints}|${r.off!.ownPoss}` : ""}`)
              .sort();
            const want: string[] = [];
            for (const [team, file] of stints) {
              const keys = new Set(file.games.filter((k) => {
                const raw = rawByKey.get(k);
                return raw && !SHORT_KEYS.has(k) && inScope(typeOf.get(k)!) && c.ok(team, k, raw.date);
              }));
              const opts = { includeGame: (k: string) => keys.has(k), periods: null };
              const pi = file.countKeys.indexOf("poss");
              let teamPoss = 0;
              const inGames = new Set<number>();
              for (const r of file.rows) if (keys.has(file.games[r[0]!]!)) {
                teamPoss += r[9 + pi]!;
                for (const x of r.slice(4, 9)) inGames.add(x);
              }
              const min = Math.max(LINEUP_MIN_POSSESSIONS, (teamPoss * LINEUP_SHARE_DEFAULT[unit]) / 100);
              const ids = file.players.filter((_, i) => inGames.has(i));
              const groups = unit === "onoff" ? ids.map((p) => [p]) : ids.flatMap((a, i) => ids.slice(i + 1).map((b) => [a, b].sort()));
              for (const ps of groups) {
                const on = searchLineup(file, ps, "on", opts);
                if (on.ownPoss < min) continue;
                const off = unit === "onoff" ? searchLineup(file, ps, "off", opts) : null;
                if (off && off.ownPoss < min) continue;
                want.push(`${ps.join(",")}|${team}|${on.games}|${on.seconds}|${on.ownPoints}|${on.oppPoints}|${on.ownPoss}|${on.oppPoss}${off ? `|${off.ownPoints}|${off.oppPoints}|${off.ownPoss}` : ""}`);
              }
            }
            // 行のキーは「チーム:選手,選手」。並び順のちがいをならして比べる
            const norm = got.map((x) => {
              const [key, ...rest] = x.split("|");
              const [team, players] = key!.split(":");
              return `${players!.split(",").sort().join(",")}|${team}|${rest.join("|")}`;
            }).sort();
            want.sort();
            g.lineup.add(same(want, norm), () => `${at} ${unit}: 画面 ${norm.length}行 / 数え直し ${want.length}行 ${norm.find((x) => !want.includes(x))} / ${want.find((x) => !norm.includes(x))}`);
          }
        }
      }
      // 4. 3人の組（レギュラーシーズン）: 出場区間の行を1つずつ読み、同時に出ていた5人から作れる3人の組すべてに足す（画面の集計・ラインナップ検索の関数は使わない）
      if (compact.size > 0) {
        const got = queryLineupRanking({ ...base, data: [{ view: pView, stints: compact }], unit: "trio", gameType: "regular", conditions: cond(c.range), positions: [], periods: null, sharePct: LINEUP_SHARE_DEFAULT.trio }).rows
          .map((r) => `${r.teamId}|${r.players.map((p) => p.id).sort().join(",")}|${r.on.games}|${r.on.seconds}|${r.on.ownPoints}|${r.on.oppPoints}|${r.on.ownPoss}|${r.on.oppPoss}`)
          .sort();
        const want: string[] = [];
        for (const [team, file] of stints) {
          const okGame = file.games.map((k) => {
            const raw = rawByKey.get(k);
            return !!raw && !SHORT_KEYS.has(k) && typeOf.get(k) === "regular" && c.ok(team, k, raw.date);
          });
          const n = file.countKeys.length;
          const pt = 9 + file.countKeys.indexOf("pts");
          const po = 9 + file.countKeys.indexOf("poss");
          let teamPoss = 0;
          const acc = new Map<string, { games: Set<number>; v: number[] }>();
          for (const r of file.rows) {
            if (!okGame[r[0]!]) continue;
            const v = [r[3]! - r[2]!, r[pt]!, r[pt + n]!, r[po]!, r[po + n]!];
            teamPoss += v[3]!;
            const five = r.slice(4, 9).map((x) => file.players[x]!).sort();
            for (let a = 0; a < 3; a++) for (let b = a + 1; b < 4; b++) for (let d = b + 1; d < 5; d++) {
              const id = `${five[a]},${five[b]},${five[d]}`;
              const e = acc.get(id) ?? acc.set(id, { games: new Set(), v: [0, 0, 0, 0, 0] }).get(id)!;
              v.forEach((x, i) => (e.v[i]! += x));
              if (v.some((x) => x !== 0)) e.games.add(r[0]!);
            }
          }
          const min = Math.max(LINEUP_MIN_POSSESSIONS, (teamPoss * LINEUP_SHARE_DEFAULT.trio) / 100);
          for (const [id, e] of acc) if (e.v[3]! >= min) want.push(`${team}|${id}|${e.games.size}|${e.v.join("|")}`);
        }
        want.sort();
        trioRows += want.length;
        g.trio.add(same(want, got), () => `${label0} ${c.name}: 画面 ${got.length}行 / 数え直し ${want.length}行 ${got.find((x) => !want.includes(x))} / ${want.find((x) => !got.includes(x))}`);
      }
      // 9. 達成率の掲載基準の分母（575章の数え方と選手ごとに比べる）
      for (const gameType of GAME_TYPES) {
        const mine = playedAndTeamGames([pView], gameType, true, c.range);
        const scopeOf = <T extends PlayerGameLog | TeamGameLog>(list: T[], own?: (x: { scheduleKey: string; isHome: boolean }) => string | undefined) =>
          filterGameLogs(list.filter((x) => gameType === "both" || x.gameType === gameType) as never[], { range: c.range, includePlayoffs: true }, undefined, undefined, season, own as never, league) as unknown as T[];
        for (const [id, all] of logs) {
          const t = playerTenureScope({ allLogs: all, scopedLogs: scopeOf(all, ownTeamOf), ownTeamOf, teamLogs, scopeTeam: (list, team) => scopeOf(list, () => team) });
          const gp = t.logs.filter((x) => x.min > 0).length;
          if (gp === 0) continue;
          const a = `${mine.played.get(id) ?? 0}/${mine.teamGames.get(id) ?? 0}`;
          g.tenure.add(a === `${gp}/${t.teamGames}`, () => `${label0} ${c.name} ${gameType} ${id}: 達成率 ${a} / 575章 ${gp}/${t.teamGames}`);
        }
      }
      // 7. 感度
      if (c.range.kind === "dateRange" && c.range.end) {
        const before = [...new Set(dates)].filter((d) => d < (c.range as { end: string }).end).pop();
        if (before && !same(playerTop(c.range, "regular", "pts"), playerTop({ ...c.range, end: before }, "regular", "pts"))) sensitive += 1;
      }
    }

    // 8. アシストペア（期間なしも）
    for (const c of [...cases, null]) {
      for (const gameType of GAME_TYPES) {
        const acc = new Map<string, number[]>();
        for (const x of rawPairs) {
          if ((gameType !== "both" && x.type !== gameType) || (c && !c.ok(x.team, x.key, x.date))) continue;
          const e = acc.get(x.id) ?? acc.set(x.id, [0, 0, 0, 0]).get(x.id)!;
          x.n.forEach((v, i) => (e[i]! += v));
          e[3]! += 1;
        }
        const extra = new Map([...acc].map(([id, e]) => [id, e.join(",")]));
        const want = ranked([...acc].map(([id, e]) => ({ id, v: e[0]! * 2 + e[1]! * 3 + e[2]! }))).map((x) => `${x}:${extra.get(x.split(":")[1]!)}`);
        const got = queryAssistPairs({ data: [{ pairs: pairFile, index: pView }], gameType, conditions: cond(c?.range), unit: "season", topN: ALL }).rows.map((r) => `${r.rank}:${r.assisterId}>${r.scorerId}:${r.value}:${r.n2},${r.n3},${r.nf},${r.games}`).sort();
        (c ? g.pair : g.pairNone).add(same(want, got) || (acc.size === 0 && got.length === 0), () => `${label0} ${c?.name ?? "条件なし"} ${gameType}: 画面 ${got.length}組 / 数え直し ${want.length}組 ${got.find((x) => !want.includes(x))} / ${want.find((x) => !got.includes(x))}`);
      }
    }

    // 6. 足すとシーズン全体
    const whole = playerTop(undefined, "regular", "pts").map((x) => x.split(":").slice(1).join(":")).sort();
    const strip = (range: SituationalRange) => playerTop(range, "regular", "pts").map((x) => x.split(":").slice(1).join(":"));
    const partsH = cases.filter((c) => c.range.kind === "half").flatMap((c) => strip(c.range)).sort();
    g.sum.add(same(whole, partsH), () => `${label0} 前半戦＋後半戦 ${partsH.length} / 全体 ${whole.length}`);
    const plain = periods.filter((p) => !p.spansBreak);
    if (plain.length > 0) {
      const partsB = plain.flatMap((p) => strip(biweekPeriodRange(p))).sort();
      g.sum.add(same(whole, partsB), () => `${label0} 区間の合計 ${partsB.length} / 全体 ${whole.length}`);
    }
    for (const gameType of GAME_TYPES) g.none.add(same(playerTop(undefined, gameType, "pts"), playerTop({ kind: "all" }, gameType, "pts")), () => `${label0} ${gameType}`);
    console.log(`   ${label0}: 区間 ${periods.length}（${periods.map((p) => p.label).slice(0, 3).join("、")}…）・公式の選手の行 ${rows.length}`);
  }
}
for (const x of Object.values(g)) x.report();
console.log(`${sensitive > 0 ? "ok" : "NG"} 感度: 終わりの日を1日ずらすと結果が変わる期間 ${sensitive}件`);
if (sensitive === 0) failures += 1;
console.log(`区間の延べ数 ${periodsSeen}（またぐ区間 ${crossing}）・手入力の試合の行 ${manualRows}・3人の組の延べ行数 ${trioRows}`);
if (failures > 0) {
  console.error(`NG ${failures}項目`);
  process.exit(1);
}
console.log("すべて一致");
