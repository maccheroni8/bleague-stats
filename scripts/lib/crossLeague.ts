// 全シーズンをまたぐ集計（歴代記録・キャリア・ルーキー・最強ラインナップ）を、リーグごとに作るための置き場所（DESIGN.md 506-14章）。
// `--category one` を付けると、シーズンのフォルダは data/{season}/one、出力と B.ONE 専用の元データ（王者・個人賞）は data/one/ になる。
// B.PREMIER（付けない）は今までどおり data/{season}・data/ のまま。B.ONE 側は旧B2 と B.ONE の季だけ、B.PREMIER 側は旧B1 と B.PREMIER の季だけを数える
import path from "node:path";
import { existsSync, readdirSync } from "node:fs";
import { DATA_DIR } from "./storage.ts";
import type { Category } from "../../shared/types.ts";

const SEASON_DIR_PATTERN = /^\d{4}-\d{2}$/;

export function crossCategory(argv: readonly string[] = process.argv): Category {
  const i = argv.indexOf("--category");
  return i !== -1 && argv[i + 1] === "one" ? "one" : "premier";
}

/** そのリーグのシーズンごとの導出データ・生データのフォルダ */
export function seasonDirOf(season: string, category: Category): string {
  return category === "one" ? path.join(DATA_DIR, season, "one") : path.join(DATA_DIR, season);
}

/** そのリーグの全体の導出データ・B.ONE 専用の元データの置き場所（B.PREMIER は data/ 直下） */
export function crossDirOf(category: Category): string {
  return category === "one" ? path.join(DATA_DIR, "one") : DATA_DIR;
}

/** そのリーグの試合の生データがあるシーズン（古い順） */
export function crossSeasons(category: Category): string[] {
  return readdirSync(DATA_DIR, { withFileTypes: true })
    .filter((e) => e.isDirectory() && SEASON_DIR_PATTERN.test(e.name))
    .map((e) => e.name)
    .filter((s) => category === "premier" || existsSync(path.join(DATA_DIR, s, "one", "games")))
    .sort();
}
