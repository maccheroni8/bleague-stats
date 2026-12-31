import { teamShortName } from "../../shared/teamNames";
import { teamChipColor, teamChipStyle, useTeamColorsForChip } from "../lib/teamChipColors";
import { useTeamColorSeason } from "../lib/teamSeasonColors";

/**
 * チームが1行ずつ並ぶ表の保存画像で、ロゴと正式名称の代わりに出す、チームカラーの四角（略称か正式名称）。画面には出さない。
 * 保存の窓で「チームカラー＋略称」「チームカラー＋正式名称」を選んだときだけ、保存画像に出る（lib/exportTeamChip.ts・index.css）。
 * 色は画面・行のシーズンのもの。リーグ平均の行は色が無いので、文字だけになる
 */
export function SaveTeamChip({ teamId, name }: { teamId: string; name: string }) {
  const colors = useTeamColorsForChip();
  const season = useTeamColorSeason();
  return (
    <span className="save-team-chip" style={teamChipStyle(teamChipColor(teamId, colors, season))}>
      <span className="save-team-chip-abbr">{teamShortName(teamId, name)}</span>
      <span className="save-team-chip-full">{name}</span>
    </span>
  );
}
