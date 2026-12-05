// シーズンで変わるチームロゴ（DESIGN.md 499章）。台帳は data/logos/seasons/ledger.json、画像は data/logos/seasons/{teamId}_{through}.png。
// data/logos/{teamId}.png は今の季のロゴ（データ更新が毎回取り直す）。台帳にあるクラブは、through までのシーズン（そのシーズンを含む）だけ台帳の画像を出す。
// 色の台帳（teamColorOverrides.ts の TEAM_SEASON_COLOR_OVERRIDES）と同じく、行・画面のシーズン（TeamColorSeasonContext）を見て差し替える。
// チーム詳細の見出しのように「今のチーム」を表す場所は、シーズンを渡さない（今のロゴ）
import ledgerFile from "../../data/logos/seasons/ledger.json";

export interface SeasonLogoEntry {
  /** このシーズンまで（含む）この画像を出す */
  through: string;
  /** data/logos/seasons/ の中のファイル名 */
  file: string;
  note: string;
  /** 画像の取り先 */
  source: string;
}

export const TEAM_SEASON_LOGOS: Record<string, SeasonLogoEntry[]> = (ledgerFile as { teams: Record<string, SeasonLogoEntry[]> }).teams;

/** そのシーズンのロゴの画像（data/logos/ からの相対パス）。今のロゴのときは undefined */
export function seasonLogoPath(teamId: string, season: string | undefined | null): string | undefined {
  if (!season) return undefined;
  const list = TEAM_SEASON_LOGOS[teamId];
  if (!list) return undefined;
  const hit = list.find((o) => season <= o.through);
  return hit ? `seasons/${hit.file}` : undefined;
}
