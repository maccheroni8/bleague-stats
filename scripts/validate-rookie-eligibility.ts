// ルーキーの判定（shared/rookieEligibility.ts。規程 第5条〔新人選手〕に準じる。DESIGN.md 215章）の検証スクリプト（検証専用。CIには入れず、必要なときに手で実行する）。
// 導出データ（`npm run build:data` で作る）と、取得済みの所属履歴（data/player-club-history.json）を読む。
//
// 出力:
//  1. シーズンごとの人数（ルーキー全体・うち2年目以降＝延長で対象になった選手）
//  2. 判定不能で対象から外した選手（理由・氏名・選手ID）
//  3. 履歴で外れた選手（B2・B3で先に登録されていた選手）の人数と一覧
//  4. 延長で2年目以降も対象になった選手の例（シーズンごとの出場試合数・チームの試合数つき）
//  5. 最優秀新人賞の受賞者（2017-18〜）が、受賞したシーズンにルーキーに入っているか（入っていない場合は理由。規程の定義では入らないことがある。結果は参考で、終了コードには影響しない）
//  6. 例外の一覧（海外のプロ経験でルーキーから外した選手）・確認済みの一覧と、一覧の選手IDが選手マスタに残っているか
//  7. 見直しの候補: 初めての登録のシーズン（開始年の4月1日時点）で23歳以上のルーキー。例外・確認済みの選手は出さない（海外のプロ経験の確認漏れを見つけるため。毎シーズンの初めに見る。215-8章）
//
// 使い方: npm run validate:rookie-eligibility

import path from "node:path";
import { DATA_DIR, readJson } from "./lib/storage.ts";
import { loadRookieInputs } from "./lib/rookieInputs.ts";
import { judgeRookieForPlayer, FIRST_LEAGUE_SEASON } from "../shared/rookieEligibility.ts";
import {
  isConfirmedRookie,
  ROOKIE_CANDIDATE_MIN_AGE,
  ROOKIE_CONFIRMED_AS_ROOKIE,
  ROOKIE_OVERSEAS_EXCEPTIONS,
} from "../shared/rookieOverseasExceptions.ts";
import type { PlayerAwardsFile } from "../shared/types.ts";
import { ROOKIE_LEDGER, ROOKIE_LEDGER_FIRST_SEASON, YOUTH_LEDGER } from "../shared/rookieLedger.ts";
import { gunzipSync } from "node:zlib";
import { readFileSync } from "node:fs";

const REASON_LABEL: Record<string, string> = {
  "no-classification": "登録区分が読めない",
  "no-birth-date": "生年月日が読めない（延長の判定に必要）",
  "no-history": "所属履歴が未取得",
  "history-lacks-first-season": "所属履歴にB1の最初の登録シーズンが載っていない",
};

async function main(): Promise<void> {
  const { players, names, historyCount } = await loadRookieInputs();
  const awards = (await readJson<PlayerAwardsFile>(path.join(DATA_DIR, "player-awards.json"))) ?? {};
  const nameOf = (id: string) => `${names.get(id) ?? "(名前不明)"}（${id}）`;
  const seasons = [...new Set([...players.values()].flatMap((p) => p.registeredSeasons))].sort().filter((s) => s !== FIRST_LEAGUE_SEASON);

  const all = new Map<string, Set<string>>(); // シーズン → ルーキー
  const extended = new Map<string, Set<string>>(); // シーズン → うち2年目以降
  for (const s of seasons) {
    all.set(s, new Set());
    extended.set(s, new Set());
  }
  const undeterminable: { id: string; reason: string }[] = [];
  const candidates: { season: string; id: string; age: number; club: string }[] = [];
  const earlier: { first: string; id: string; line: string }[] = [];
  const extendedExamples: string[] = [];
  for (const [id, input] of players) {
    const j = judgeRookieForPlayer(id, input);
    if (j.status === "judged") {
      const firstSeason = j.seasons[0]!;
      const birth = input.birthDate;
      if (birth && !isConfirmedRookie(id) && input.history?.[0]?.season === firstSeason) {
        const [by, bm, bd] = birth.split("-").map(Number) as [number, number, number];
        const startYear = Number(firstSeason.slice(0, 4));
        const age = startYear - by - ((bm > 4 || (bm === 4 && bd > 1)) ? 1 : 0);
        if (age >= ROOKIE_CANDIDATE_MIN_AGE) {
          candidates.push({ season: firstSeason, id, age, club: input.history.filter((h) => h.season === firstSeason).map((h) => h.club).join("・") });
        }
      }
      for (const s of j.seasons) all.get(s)?.add(id);
      for (const s of j.extendedSeasons) extended.get(s)?.add(id);
      if (j.extendedSeasons.length > 0) {
        const detail = j.seasons
          .map((s) => {
            const g = input.games[s];
            return `${s}（${g ? `${g.gamesPlayed}試合出場／チーム${g.teamGames}試合` : "試合の記録なし"}）`;
          })
          .join(" → ");
        extendedExamples.push(`  ${nameOf(id)}: ${detail}`);
      }
    }
    if (j.status === "undeterminable") undeterminable.push({ id, reason: j.reason });
    if (j.status === "registered-earlier") {
      const first = input.registeredSeasons[0]!;
      earlier.push({
        first,
        id,
        line: `  ${first} ${nameOf(id)}: 履歴の最初は ${j.firstHistorySeason}（${input.history!.filter((h) => h.season === j.firstHistorySeason).map((h) => h.club).join("・")}）`,
      });
    }
  }

  console.log(`所属履歴を取得できている選手: ${historyCount}名`);
  console.table(
    seasons.map((s) => ({
      シーズン: s,
      ルーキー: all.get(s)!.size,
      "うち2年目以降（延長）": extended.get(s)!.size,
      "うち初めての登録の年": all.get(s)!.size - extended.get(s)!.size,
      "B2・B3で先に登録されていて外れた（初登録の年で数える）": earlier.filter((e) => e.first === s).length,
    })),
  );

  console.log(`\n判定不能で対象から外した選手: ${undeterminable.length}名`);
  for (const u of undeterminable) console.log(`  ${nameOf(u.id)}: ${REASON_LABEL[u.reason] ?? u.reason}`);

  console.log(`\nB2・B3で先に登録されていたため、B1ではルーキーとしない選手: ${earlier.length}名`);
  for (const e of earlier) console.log(e.line);

  console.log(`\n延長で2年目以降も対象になった選手: ${extendedExamples.length}名`);
  for (const line of extendedExamples) console.log(line);

  console.log("\n最優秀新人賞の受賞者（2017-18〜）");
  for (const s of seasons) {
    for (const [id, input] of players) {
      if (!(awards[id] ?? []).some((a) => a.name === "最優秀新人賞" && a.season === s)) continue;
      const hit = all.get(s)!.has(id);
      console.log(`  ${s} ${nameOf(id)}: ${hit ? "ルーキーに入っている" : `入っていない（${JSON.stringify(judgeRookieForPlayer(id, input))}）`}`);
    }
  }

  console.log(`\n例外の一覧（海外のプロ経験でルーキーから外した選手。shared/rookieOverseasExceptions.ts）: ${ROOKIE_OVERSEAS_EXCEPTIONS.length}名`);
  for (const e of ROOKIE_OVERSEAS_EXCEPTIONS) {
    console.log(`  ${e.name}（${e.playerId}）: ${e.league}${players.has(e.playerId) ? "" : "【選手マスタ・入力に見つからない】"}`);
  }
  console.log(`\n確認済み（初登録時に年齢が高いが、ルーキーのままで正しい選手）: ${ROOKIE_CONFIRMED_AS_ROOKIE.length}名`);
  for (const e of ROOKIE_CONFIRMED_AS_ROOKIE) console.log(`  ${e.name}（${e.playerId}）${players.has(e.playerId) ? "" : "【選手マスタ・入力に見つからない】"}`);

  console.log(`\n見直しの候補（初めての登録で${ROOKIE_CANDIDATE_MIN_AGE}歳以上。例外・確認済みを除く）: ${candidates.length}名`);
  for (const c of candidates.sort((a, b) => a.season.localeCompare(b.season) || a.id.localeCompare(b.id))) {
    console.log(`  ${c.season} ${nameOf(c.id)}: ${c.age}歳・${c.club}`);
  }
  // 台帳（shared/rookieLedger.ts）: 2026-27 以降だけ・そのシーズンのリーグの名簿にいる・同じ行が重ならない・書き出したファイルに入っている
  const roster = JSON.parse(gunzipSync(readFileSync(path.join(DATA_DIR, "current-roster.json.gz"))).toString()) as { players: { playerId: string; league: string }[] };
  const leagueOf = new Map(roster.players.map((p) => [p.playerId, p.league]));
  const written = JSON.parse(readFileSync(path.join(DATA_DIR, "rookie-eligibility.json.gz")).length ? gunzipSync(readFileSync(path.join(DATA_DIR, "rookie-eligibility.json.gz"))).toString() : "{}") as { seasons: Record<string, string[]>; one?: Record<string, string[]>; youth?: Record<string, string[]>; oneYouth?: Record<string, string[]> };
  console.log(`\nルーキーの台帳（shared/rookieLedger.ts）: ${ROOKIE_LEDGER.length}名`);
  const seen = new Set<string>();
  let ledgerErrors = 0;
  for (const e of ROOKIE_LEDGER) {
    const problems: string[] = [];
    if (e.season < ROOKIE_LEDGER_FIRST_SEASON) problems.push("2025-26 以前は足せない");
    if (seen.has(`${e.league}:${e.season}:${e.playerId}`)) problems.push("同じ行が重なっている");
    seen.add(`${e.league}:${e.season}:${e.playerId}`);
    if (e.season === ROOKIE_LEDGER_FIRST_SEASON && leagueOf.get(e.playerId) !== e.league) problems.push(`今の名簿のリーグが違う（${leagueOf.get(e.playerId) ?? "名簿に無い"}）`);
    const ids = (e.league === "premier" ? written.seasons : written.one ?? {})[e.season] ?? [];
    if (!ids.includes(e.playerId)) problems.push("書き出したファイルに入っていない");
    if (problems.length > 0) {
      ledgerErrors += 1;
      console.log(`  ✗ ${e.season} ${e.league} ${e.name}（${e.playerId}）: ${problems.join("・")}`);
    }
  }
  console.log(`\nユース育成特別枠の台帳: ${YOUTH_LEDGER.length}名`);
  for (const e of YOUTH_LEDGER) {
    const problems: string[] = [];
    if (e.season < ROOKIE_LEDGER_FIRST_SEASON) problems.push("2025-26 以前は足せない");
    if (e.season === ROOKIE_LEDGER_FIRST_SEASON && leagueOf.get(e.playerId) !== e.league) problems.push(`今の名簿のリーグが違う（${leagueOf.get(e.playerId) ?? "名簿に無い"}）`);
    const youthIds = (e.league === "premier" ? written.youth : written.oneYouth)?.[e.season] ?? [];
    const rookieIds = (e.league === "premier" ? written.seasons : written.one ?? {})[e.season] ?? [];
    if (!youthIds.includes(e.playerId)) problems.push("書き出したファイルに入っていない");
    if (rookieIds.includes(e.playerId)) problems.push("ルーキーと重なっている");
    if (ROOKIE_LEDGER.some((r) => r.league === e.league && r.season === e.season && r.playerId === e.playerId)) problems.push("ルーキーの台帳にもいる");
    if (problems.length > 0) {
      ledgerErrors += 1;
      console.log(`  ✗ ${e.season} ${e.league} ${e.name}（${e.playerId}）: ${problems.join("・")}`);
    }
  }
  console.log(ledgerErrors === 0 ? "  台帳は問題なし" : `  台帳に問題が${ledgerErrors}件`);
  if (ledgerErrors > 0) process.exitCode = 1;

  console.log("  海外のプロ経験が分かった選手は shared/rookieOverseasExceptions.ts の例外へ、そうでないと確認できた選手は「確認済み」へ足す（NCAAは海外リーグに数えない）");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
