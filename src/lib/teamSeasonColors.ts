// シーズンで変わるチームカラー（台帳は teamColorOverrides.ts の TEAM_SEASON_COLOR_OVERRIDES）。
// fetchTeamColors の結果（クラブごとに1つ＝今の色）に、行・画面のシーズンの色を重ねる。
// 1つのシーズンだけを出す画面は teamColorsForSeason で表ごと差し替え、
// 複数のシーズンの行が並ぶ表（歴代・通算・シーズン別成績など）は行ごとに teamColorOf にシーズンを渡す。
import { createContext, useContext } from "react";
import { TEAM_SEASON_COLOR_OVERRIDES } from "./teamColorOverrides";
import type { TeamColors } from "../../shared/types";

/** そのシーズンのメインの色の差し替え（無ければ undefined） */
export function seasonPrimaryOverride(teamId: string, season: string | undefined | null): string | undefined {
  if (!season) return undefined;
  const list = TEAM_SEASON_COLOR_OVERRIDES[teamId];
  if (!list) return undefined;
  return list.find((o) => season <= o.through)?.primary;
}

/** 1チームの、そのシーズンの色（シーズンを渡さなければ今の色） */
export function teamColorOf(
  colors: Record<string, TeamColors> | null | undefined,
  teamId: string,
  season?: string | null,
): TeamColors | undefined {
  const base = colors?.[teamId];
  const primary = seasonPrimaryOverride(teamId, season);
  if (!primary) return base;
  return { ...base, primary };
}

const cache = new WeakMap<Record<string, TeamColors>, Map<string, Record<string, TeamColors>>>();

/** 色の表全体を、そのシーズンの色にしたもの（同じ表・同じシーズンなら同じオブジェクトを返す） */
export function teamColorsForSeason<T extends Record<string, TeamColors> | null | undefined>(colors: T, season: string | undefined | null): T {
  if (!colors || !season) return colors;
  let bySeason = cache.get(colors);
  if (!bySeason) cache.set(colors, (bySeason = new Map()));
  const hit = bySeason.get(season);
  if (hit) return hit as T;
  let out: Record<string, TeamColors> = colors;
  for (const teamId of Object.keys(TEAM_SEASON_COLOR_OVERRIDES)) {
    const primary = seasonPrimaryOverride(teamId, season);
    if (!primary || !colors[teamId]) continue;
    if (out === colors) out = { ...colors };
    out[teamId] = { ...colors[teamId], primary };
  }
  bySeason.set(season, out);
  return out as T;
}

/** 保存画像の札（TeamChip）が使うシーズン。画面・表のシーズンを包んで渡す。行ごとに違うときは TeamChip の season で渡す */
export const TeamColorSeasonContext = createContext<string | undefined>(undefined);

export function useTeamColorSeason(): string | undefined {
  return useContext(TeamColorSeasonContext);
}
