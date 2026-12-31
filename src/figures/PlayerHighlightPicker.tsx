import { PlayerTeamPicker } from '../components/PlayerTeamPicker';
import { usePickerSources, usePlayerPickerGroups } from '../lib/usePlayerPickerGroups';
import type { PickerPlayer } from '../lib/playerPickerOrder';
import type { SeasonGameTypeFilter } from '../../shared/gameType';
import type { Category } from '../../shared/types';

/**
 * 図解の「強調」の窓の「選手」。比較ページと同じ並び（順位表の順・出場時間の長い順）で、図の対象の選手だけを出す。
 * 並びに使うデータは、この欄を開いたときだけ読む
 */
export function PlayerHighlightPicker({ season, category, gameType, players, selected, onChange }: {
  season: string; category: Category; gameType: SeasonGameTypeFilter;
  players: readonly PickerPlayer[];
  selected: readonly string[];
  onChange: (ids: string[]) => void;
}) {
  const sources = usePickerSources([season], category);
  const groups = usePlayerPickerGroups(season, gameType, players, sources, category);
  return <PlayerTeamPicker groups={groups} loading={sources.loading} selectedIds={selected} onChangeIds={onChange} />;
}
