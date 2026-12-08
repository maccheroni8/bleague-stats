// data/rookie-eligibility.json（ルーキーの対象シーズン。導出データ）を作る（DESIGN.md 214章）。
// 判定は shared/rookieEligibility.ts（B.LEAGUEの新人賞の対象要件に準じた近似）。入力は scripts/lib/rookieInputs.ts が data/ から集める
// （選手のキャリア・選手の試合ログ・選手マスタ・最優秀新人賞の受賞・クラブ所属履歴）。デプロイのときの全シーズンをまたぐ集計（build-data.ts）で毎回作る。
// 履歴が取れていない選手は「判定不能」として対象から外し、理由を undeterminable に残す（履歴が取れた次の集計で判定に戻る）。
//
// 使い方: node --experimental-strip-types scripts/aggregate-rookie-eligibility.ts

import path from "node:path";
import { DATA_DIR, writeJsonIfChanged } from "./lib/storage.ts";
import { loadRookieInputs } from "./lib/rookieInputs.ts";
import { judgeRookieForPlayer } from "../shared/rookieEligibility.ts";
import type { RookieEligibilityFile } from "../shared/types.ts";
import { ROOKIE_LEDGER, YOUTH_LEDGER } from "../shared/rookieLedger.ts";

/** B.ONE になった最初の季。これより前（旧B2）は判定、これ以降は台帳の選手だけ */
const FIRST_ONE_SEASON = "2026-27";

async function main(): Promise<void> {
  const { players } = await loadRookieInputs();
  const bySeason = new Map<string, string[]>();
  const undeterminable: Record<string, string> = {};
  for (const [playerId, input] of [...players].sort(([a], [b]) => a.localeCompare(b))) {
    const j = judgeRookieForPlayer(playerId, input);
    if (j.status === "undeterminable") undeterminable[playerId] = j.reason;
    if (j.status !== "judged") continue;
    for (const season of j.seasons) (bySeason.get(season) ?? bySeason.set(season, []).get(season)!).push(playerId);
  }
  // B.ONE の旧B2 の季（2025-26 以前）は、B.PREMIER の旧B1 と同じ判定を旧B2 の在籍季で行う（data/one/player-careers.json。DESIGN.md 506-14章）。
  // B.ONE になってからの季（2026-27 以降）は今までどおり台帳の選手だけ
  const oneBySeason = new Map<string, string[]>();
  const oneUndeterminable: Record<string, string> = {};
  const { players: onePlayers } = await loadRookieInputs("one");
  for (const [playerId, input] of [...onePlayers].sort(([a], [b]) => a.localeCompare(b))) {
    const j = judgeRookieForPlayer(playerId, input);
    if (j.status === "undeterminable") oneUndeterminable[playerId] = j.reason;
    if (j.status !== "judged") continue;
    for (const season of j.seasons) if (season < FIRST_ONE_SEASON) (oneBySeason.get(season) ?? oneBySeason.set(season, []).get(season)!).push(playerId);
  }
  // 台帳（shared/rookieLedger.ts）: B.PREMIER は判定に足す。B.ONE は台帳の選手を足す（2026-27 以降は台帳の選手だけ）
  for (const e of ROOKIE_LEDGER) {
    const target = e.league === "premier" ? bySeason : oneBySeason;
    const ids = target.get(e.season) ?? target.set(e.season, []).get(e.season)!;
    if (!ids.includes(e.playerId)) ids.push(e.playerId);
  }
  // ユース育成特別枠（台帳）。ルーキーとは重ならないので、ルーキーから外す
  const youthBySeason = new Map<string, string[]>();
  const oneYouthBySeason = new Map<string, string[]>();
  for (const e of YOUTH_LEDGER) {
    const target = e.league === "premier" ? youthBySeason : oneYouthBySeason;
    const ids = target.get(e.season) ?? target.set(e.season, []).get(e.season)!;
    if (!ids.includes(e.playerId)) ids.push(e.playerId);
    const rookies = (e.league === "premier" ? bySeason : oneBySeason).get(e.season);
    if (rookies) {
      const i = rookies.indexOf(e.playerId);
      if (i >= 0) rookies.splice(i, 1);
    }
  }
  for (const ids of [...bySeason.values(), ...oneBySeason.values(), ...youthBySeason.values(), ...oneYouthBySeason.values()]) ids.sort();
  const sortedObj = (m: Map<string, string[]>) => Object.fromEntries([...m].sort(([a], [b]) => a.localeCompare(b)));
  const file: RookieEligibilityFile & { one: Record<string, string[]>; oneUndeterminable: Record<string, string>; youth: Record<string, string[]>; oneYouth: Record<string, string[]> } = {
    generatedAt: new Date().toISOString(),
    seasons: sortedObj(bySeason),
    undeterminable,
    one: sortedObj(oneBySeason),
    oneUndeterminable,
    youth: sortedObj(youthBySeason),
    oneYouth: sortedObj(oneYouthBySeason),
  };
  await writeJsonIfChanged(path.join(DATA_DIR, "rookie-eligibility.json"), file as unknown as Record<string, unknown>);
  const counts = Object.entries(file.seasons).map(([s, ids]) => `${s}:${ids.length}`).join(" ");
  const oneCounts = Object.entries(file.one).map(([s, ids]) => `${s}:${ids.length}`).join(" ");
  console.log(`ルーキーの対象 ${counts}／B.ONE ${oneCounts}／ユース育成特別枠 ${Object.entries(file.youth).map(([s, ids]) => `${s}:${ids.length}`).join(" ")}／判定不能 ${Object.keys(undeterminable).length}名（B.ONE ${Object.keys(oneUndeterminable).length}名）`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
