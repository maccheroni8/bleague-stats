import { useCallback } from "react";
import { teamLogoUrl } from "./data";
import { useTeamColorSeason } from "./teamSeasonColors";

/**
 * 画面・行のシーズン（TeamColorSeasonContext。App.tsx が画面のシーズン、RankedList の colorSeason が行のシーズンを包む）のロゴの URL を返す関数。
 * 呼ぶときに season を渡すとそれを使う。null を渡すと今のロゴ（「今のチーム」を表す場所用）。DESIGN.md 499章
 */
export function useTeamLogoUrl(): (teamId: string, season?: string | null) => string {
  const ctxSeason = useTeamColorSeason();
  return useCallback((teamId: string, season?: string | null) => teamLogoUrl(teamId, season === undefined ? ctxSeason : season), [ctxSeason]);
}
