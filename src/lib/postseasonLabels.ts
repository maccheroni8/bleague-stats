// 画面用のポストシーズンの呼び名（DESIGN.md 506-13章）。shared/gameType.ts の postseasonLabel・seasonGameTypeLabels に、
// B.ONE の画面の旧B2 の季（2025-26 以前）を「プレーオフ」（旧B2 のポストシーズンは B2 PLAYOFFS）にする分を足したもの。
// shared/gameType.ts は集計（保存キーの対象）も読むので、そちらは変えずに、画面（src）はここから読む。
// 呼び名を出す箇所が多く（130か所ほど）、どれも同じリーグの画面の中なので、見ているリーグは src/App.tsx が描画のたびに入れる。
import { postseasonLabel as basePostseasonLabel, type SeasonGameTypeFilter } from "../../shared/gameType";
import { isFormerOneSeason, type League } from "./league";

let viewLeague: League = "premier";

/** 見ているリーグを入れる（src/App.tsx だけが呼ぶ） */
export function setPostseasonViewLeague(league: League): void {
  viewLeague = league;
}

/** ポストシーズンの表示名。B.ONE の旧B2 の季は「プレーオフ」、それ以外は shared/gameType.ts のとおり */
export function postseasonLabel(season: string | null, opts: { long?: boolean } = {}): string {
  if (season !== null && viewLeague === "one" && isFormerOneSeason(season)) return "プレーオフ";
  return basePostseasonLabel(season, opts);
}

/** レギュラーシーズン/ポストシーズン/合算の3択の表示名（ポストシーズンの名前は postseasonLabel） */
export function seasonGameTypeLabels(season: string | null): Record<SeasonGameTypeFilter, string> {
  return { regular: "レギュラーシーズン", playoff: postseasonLabel(season), both: "合算" };
}
