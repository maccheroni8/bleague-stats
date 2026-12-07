// 旧B2（B.ONE の 2025-26 以前）の登録区分の台帳の下書きを作り、人の目で確かめる試合を出す（DESIGN.md 506章）。
// 旧B1 の台帳（388章）と同じ形の根拠 docs/registration-history/one/{season}.json を、その季の試合に出た選手ごとに
// 「選手マスタの今の区分を通年の1区間」で仮置きする（すでにある選手の行は書き換えない＝人が直した行を残す）。
// そのうえで、試合ごとのコート上の人数の上限を超えた区間と、外国籍の出場が4人以上の試合を一覧にする（区分が決められない選手も出す）。
// 上限は季ごとの決まり（registrationHistory.ts の ONE_ON_COURT_RULE。total3＝外国籍・帰化・アジア特別枠で合わせて3人、
// b1＝外国籍2人・帰化とアジア特別枠で1人）。q1212＝クォーターごとに外国籍 1・2・1・2人）。環境変数 ONE_LIMIT=total3|b1|q1212 で、決まりを確かめるために一時的に変えられる。
//   node --experimental-strip-types scripts/draft-one-registration-history.ts --season 2024-25 [--write]
import path from "node:path";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { DATA_DIR, readAllGames, readJson } from "./lib/storage.ts";
import { isExhibitionGame } from "./lib/exhibitionGames.ts";
import { makeClassifier, type Classification, type SeasonRegistrationFile } from "../shared/registration.ts";
import { onCourtPeriodCount, periodRangeSeconds, reconstructOnCourt, substitutionModelForSeason } from "../shared/onCourt.ts";
import type { PlayerMasterEntry } from "../shared/types.ts";
import type { EvidenceFile, EvidencePlayer } from "./lib/registrationHistory.ts";
import { ONE_ON_COURT_SKIP_GAMES, ONE_REGISTRATION_HISTORY_DIR, oneOverLimit, type OneOnCourtRule } from "./lib/registrationHistory.ts";

const args = process.argv.slice(2);
const season = args[args.indexOf("--season") + 1];
const write = args.includes("--write");
if (!season || !/^\d{4}-\d{2}$/.test(season)) throw new Error("--season 2024-25 のように指定してください");

const master = (await readJson<PlayerMasterEntry[]>(path.join(DATA_DIR, "players-master.json"))) ?? [];
const masterById = new Map(master.map((p) => [p.playerId, p]));
const games = (await readAllGames(season, "one"))
  .filter((g) => !isExhibitionGame(g.raw.Game.ConventionNameJ ?? ""))
  .sort((a, b) => a.date.localeCompare(b.date) || Number(a.scheduleKey) - Number(b.scheduleKey));

// 1. 出場した選手と所属の観測
const observed = new Map<string, { name: string; teams: Map<string, { teamName: string; first: string; last: string }> }>();
for (const g of games) {
  for (const [rows, team] of [
    [g.raw.HomeBoxscores, g.homeTeam],
    [g.raw.AwayBoxscores, g.awayTeam],
  ] as const) {
    for (const r of rows) {
      if (r.PeriodCategory !== 18 || !r.PlayerID) continue;
      const id = String(r.PlayerID);
      const o = observed.get(id) ?? { name: String(r.PlayerNameJ ?? ""), teams: new Map() };
      const t = o.teams.get(team.id) ?? { teamName: team.name, first: g.date, last: g.date };
      if (g.date < t.first) t.first = g.date;
      if (g.date > t.last) t.last = g.date;
      o.teams.set(team.id, t);
      observed.set(id, o);
    }
  }
}

const file = path.join(ONE_REGISTRATION_HISTORY_DIR, `${season}.json`);
const existing: EvidenceFile | null = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as EvidenceFile) : null;
const y = Number(season.slice(0, 4));
const players: Record<string, EvidencePlayer> = { ...(existing?.players ?? {}) };
const noMaster: string[] = [];
let added = 0;
for (const [id, o] of [...observed].sort((a, b) => a[0].localeCompare(b[0]))) {
  const m = masterById.get(id);
  if (!m?.classification) {
    noMaster.push(`${id} ${o.name}`);
    continue;
  }
  if (players[id]) continue;
  added += 1;
  const teams = [...o.teams].map(([teamId, t]) => ({ teamId, teamName: t.teamName, firstObserved: t.first, lastObserved: t.last }));
  players[id] = {
    name: m.name ?? o.name,
    teams,
    intervals: [
      {
        from: `${y}-07-01`,
        toExclusive: `${y + 1}-07-01`,
        classification: m.classification as Classification,
        confidence: "推定",
        evidenceType: "今の情報からの仮置き",
        teamIds: teams.map((t) => t.teamId),
        boundary: "未確認（年度境界）",
        sources: [{ kind: "今の情報からの仮置き", url: null, summary: "data/players-master.json.gz の現在区分。時系列の確定根拠ではない。" }],
      },
    ],
    userReviewed: false,
  };
}
const evidence: EvidenceFile = {
  season,
  league: "one",
  note:
    existing?.note ??
    "旧B2 の登録区分の根拠（集計には使わない）。集計に使う区分表は data/{season}/one/registrations.json.gz で、scripts/build-registration-history.ts がこのファイルから作る。期間は JST の日付で from を含み toExclusive を含まない。7/1・翌7/1 はシーズンの便宜の境界（契約・登録の日ではない）",
  reviewedAt: existing?.reviewedAt ?? "",
  players: Object.fromEntries(Object.entries(players).sort((a, b) => a[0].localeCompare(b[0]))),
};

// 2. 区分表（根拠の初めの区分と切り替えの日付）で、上限の超過と外国籍の出場人数を数える
const regFile: SeasonRegistrationFile = {
  season,
  league: "one",
  players: Object.fromEntries(
    Object.entries(evidence.players).map(([id, p]) => {
      const [first, ...rest] = p.intervals;
      const changes = rest.filter((iv, i) => iv.classification !== (i === 0 ? first! : rest[i - 1]!).classification).map((iv) => ({ from: iv.from, classification: iv.classification }));
      return [id, changes.length ? { classification: first!.classification, changes } : { classification: first!.classification }];
    }),
  ),
} as SeasonRegistrationFile;
const classifyAt = makeClassifier(season, regFile, masterById);

const overRows: string[] = [];
const overGames = new Set<string>();
const fourForeign: string[] = [];
let checked = 0;
for (const g of games) {
  if (!g.gameEndedFlg) continue;
  for (const [rows, team] of [
    [g.raw.HomeBoxscores, g.homeTeam],
    [g.raw.AwayBoxscores, g.awayTeam],
  ] as const) {
    const played = rows.filter((r) => r.PeriodCategory === 18 && r.PlayerID && r.PlayTime && r.PlayTime !== "DNP" && r.PlayTime !== "00:00");
    const foreign = played.filter((r) => classifyAt(String(r.PlayerID), g.date) === "外国籍");
    if (foreign.length >= 4) fourForeign.push(`${g.date} ${g.scheduleKey} ${team.name} 外国籍${foreign.length}人（${foreign.map((r) => `${r.PlayerID} ${r.PlayerNameJ}`).join("・")}）`);
  }
  if (g.raw.PlayByPlays.length === 0 || ONE_ON_COURT_SKIP_GAMES.has(g.scheduleKey)) continue;
  checked += 1;
  const pbp = g.raw.PlayByPlays;
  const periods = onCourtPeriodCount(season, g.quarterScores.home.length, pbp);
  const rec = reconstructOnCourt(pbp, g.raw.HomeBoxscores, g.raw.AwayBoxscores, g.homeTeam.id, g.awayTeam.id, periods, substitutionModelForSeason(season));
  for (const st of rec.lineupStints) {
    if (st.endSec <= st.startSec || st.playerIds.length !== 5) continue;
    const classes = st.playerIds.map((id) => classifyAt(id, g.date));
    if (classes.some((c) => !c)) continue;
    const foreign = classes.filter((c) => c === "外国籍").length;
    const natAsia = classes.filter((c) => c === "帰化選手" || c === "アジア特別枠").length;
    for (let q = 1; q <= periods; q++) {
      const [qs, qe] = periodRangeSeconds(q);
      const s = Math.max(qs, st.startSec);
      const e = Math.min(qe, st.endSec);
      if (e <= s) continue;
      if (!oneOverLimit(season, foreign, natAsia, q, (process.env.ONE_LIMIT as OneOnCourtRule | undefined) || undefined)) continue;
      overGames.add(g.scheduleKey);
      overRows.push(`${g.date} ${g.scheduleKey} Q${q} ${st.teamId} ${e - s}秒 外国籍${foreign}・帰化/アジア${natAsia}（${st.playerIds.map((id) => `${id}:${classifyAt(id, g.date)}`).join(" ")}）`);
    }
  }
}

console.log(`${season} 旧B2: 試合 ${games.length}（PBPで検査 ${checked}）・出場した選手 ${observed.size}人（台帳に足す ${added}人・選手マスタに無い ${noMaster.length}人）`);
if (noMaster.length) console.log(`  選手マスタに無い: ${noMaster.join("、")}`);
console.log(`  上限を超えた区間 ${overRows.length}（${overGames.size}試合）`);
for (const r of overRows) console.log(`    ${r}`);
console.log(`  外国籍の出場が4人以上のチーム試合 ${fourForeign.length}`);
for (const r of fourForeign) console.log(`    ${r}`);
if (write) {
  mkdirSync(ONE_REGISTRATION_HISTORY_DIR, { recursive: true });
  writeFileSync(file, JSON.stringify(evidence, null, 2) + "\n");
  console.log(`  書きました: ${path.relative(process.cwd(), file)}`);
}
