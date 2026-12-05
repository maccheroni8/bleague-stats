// 季ごとのチームロゴの台帳（data/logos/seasons/ledger.json。DESIGN.md 499章）を、データ更新が書き足す処理。
// data/logos/{teamId}.png（今のロゴ）を新しいロゴで上書きする前に、前のロゴを data/logos/seasons/{teamId}_{through}.png に残し、
// 台帳に「through のシーズンまでは前のロゴ」を足す。過去の季の画像は消さない・書き換えない
import { existsSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

export interface SeasonLogoEntry {
  through: string;
  file: string;
  note: string;
  source: string;
}
export interface SeasonLogoLedger {
  description: string;
  teams: Record<string, SeasonLogoEntry[]>;
}

/** "2026-27" の1つ前 "2025-26" */
function seasonBefore(season: string): string {
  const y = Number(season.slice(0, 4)) - 1;
  return `${y}-${String(y + 1).slice(-2)}`;
}

export function readSeasonLogoLedger(logosDir: string): SeasonLogoLedger {
  return JSON.parse(readFileSync(path.join(logosDir, "seasons", "ledger.json"), "utf8")) as SeasonLogoLedger;
}

/**
 * 今のロゴ（oldBuf）を newBuf に替える前に呼ぶ。中身が違えば、前のロゴを newSeason の1つ前のシーズンまでのロゴとして残す。
 * newSeason は新しいロゴを取ったフォルダのシーズン（logo/{年}/m/ の年のシーズン）。
 * 台帳にそのシーズン以降までの区切りがすでにあれば、何もしない（同じ変更を二度足さない）。足したときは true
 */
export async function keepReplacedLogo(
  logosDir: string,
  teamId: string,
  oldBuf: Buffer | null,
  newBuf: Buffer,
  newSeason: string,
  today: string,
): Promise<boolean> {
  if (!oldBuf || oldBuf.equals(newBuf)) return false;
  const through = seasonBefore(newSeason);
  const ledger = readSeasonLogoLedger(logosDir);
  const list = ledger.teams[teamId] ?? [];
  if (list.some((e) => e.through >= through)) return false;
  const file = `${teamId}_${through}.png`;
  const filePath = path.join(logosDir, "seasons", file);
  await mkdir(path.dirname(filePath), { recursive: true });
  if (!existsSync(filePath)) await writeFile(filePath, oldBuf);
  list.push({
    through,
    file,
    note: `自動（${today} のデータ更新でロゴの変更を見つけ、${newSeason} より前のロゴとして残した）`,
    source: `それまでの data/logos/${teamId}.png`,
  });
  list.sort((a, b) => a.through.localeCompare(b.through));
  ledger.teams[teamId] = list;
  ledger.teams = Object.fromEntries(Object.entries(ledger.teams).sort(([a], [b]) => Number(a) - Number(b)));
  await writeFile(path.join(logosDir, "seasons", "ledger.json"), JSON.stringify(ledger, null, 2) + "\n");
  return true;
}
