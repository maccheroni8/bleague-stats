// 個人の通算記録の「平均」の元になる、選手ごとの通算の合計（形は src/lib/careerTotalsFile.ts）を、選手ごとの試合ログから作る。
// 呼ぶのは vite.config.ts（公開用のビルドと確認用サーバー）と検証だけで、導出データの作成（scripts/build-data.ts）からは読まれない＝保存キーの対象外。
// 数える試合・選手の情報・登録区分（試合の日の区分）・現役は、通算記録の合計と同じ部品（careerLogs.ts）
import path from "node:path";
import { SPLIT_CAREER_CLASSIFICATION, type PlayerSeasonLogs } from "../../shared/careerTopSplit.ts";
import { buildPlayerCareerTotals } from "../../shared/playerRecords.ts";
import type { Classification } from "../../shared/registration.ts";
import type { Category, PlayerGameLog, PlayerMasterEntry } from "../../shared/types.ts";
import { CAREER_CLASSES, CAREER_TOTAL_COLUMNS, CAREER_TOTALS_VERSION, careerMinRange, type CareerClass, type CareerSums, type CareerTotalsFile } from "../../src/lib/careerTotalsFile.ts";
import { loadActivePlayerIds, loadCareerData, loadClassifiers } from "./careerLogs.ts";
import { currentSeason } from "./season.ts";
import { DATA_DIR, readJson } from "./storage.ts";

function classOf(c: Classification | undefined): CareerClass {
  if (c === undefined) return "unknown";
  if (c === "日本人") return "jp";
  const split = Object.entries(SPLIT_CAREER_CLASSIFICATION).find(([, label]) => label === c);
  if (!split) throw new Error(`通算の平均: 知らない登録区分「${c}」`);
  return split[0] as CareerClass;
}

/** つまみの一番下の値にも届かない選手は載せない（登録区分・現役・会場で絞ると試合は減るだけなので、絞らない試合数で決める） */
function canQualify(logs: readonly PlayerGameLog[]): boolean {
  return logs.length >= careerMinRange("both", "total").min || logs.filter((g) => g.gameType === "playoff").length >= careerMinRange("playoff", "total").min;
}

function sumsOf(logs: PlayerGameLog[]): CareerSums {
  const t = buildPlayerCareerTotals(logs);
  const sums = Object.fromEntries(CAREER_TOTAL_COLUMNS.map((c) => [c, c === "minSec" ? Math.round(t.minMinutes * 60) : t[c]])) as CareerSums;
  for (const c of CAREER_TOTAL_COLUMNS) if (!Number.isInteger(sums[c])) throw new Error(`通算の平均: 合計が整数でない（${c} = ${sums[c]}）`);
  return sums;
}

export async function buildCareerTotals(league: Category): Promise<CareerTotalsFile> {
  const { byPlayer, info } = await loadCareerData(league);
  const master = (await readJson<PlayerMasterEntry[]>(path.join(DATA_DIR, "players-master.json"))) ?? [];
  const seasons = [...new Set([...byPlayer.values()].flatMap((list: PlayerSeasonLogs[]) => list.map((x) => x.season)))].sort();
  const classifiers = await loadClassifiers(seasons, master, league);
  const active = await loadActivePlayerIds(currentSeason());
  const file: CareerTotalsFile = {
    version: CAREER_TOTALS_VERSION,
    league: league === "one" ? "one" : "premier",
    players: [],
    rows: { player: [], cls: [], playoff: [], home: [] },
    sums: Object.fromEntries(CAREER_TOTAL_COLUMNS.map((c) => [c, [] as number[]])) as CareerTotalsFile["sums"],
  };
  for (const id of [...byPlayer.keys()].sort((a, b) => Number(a) - Number(b))) {
    const list = byPlayer.get(id)!;
    const playerInfo = info.get(id);
    if (!playerInfo || !canQualify(list.flatMap((x) => x.logs))) continue;
    const groups = new Map<string, PlayerGameLog[]>();
    for (const { season, logs } of list) {
      for (const g of logs) {
        const cls = CAREER_CLASSES.indexOf(classOf(classifiers.get(season)?.(id, g.date)));
        const key = `${cls},${g.gameType === "playoff" ? 1 : 0},${g.isHome ? 1 : 0}`;
        const group = groups.get(key);
        if (group) group.push(g);
        else groups.set(key, [g]);
      }
    }
    const index = file.players.push({ id, info: playerInfo, active: active.has(id) }) - 1;
    for (const [key, logs] of [...groups].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const [cls, playoff, home] = key.split(",").map(Number) as [number, number, number];
      file.rows.player.push(index);
      file.rows.cls.push(cls);
      file.rows.playoff.push(playoff);
      file.rows.home.push(home);
      const sums = sumsOf(logs);
      for (const c of CAREER_TOTAL_COLUMNS) file.sums[c].push(sums[c]);
    }
  }
  return file;
}
