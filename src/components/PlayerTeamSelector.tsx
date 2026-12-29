import { sortByTeamOrder } from "../lib/teamOrder";
import { COMBINED_LABEL, type PlayerTeamOption, type PlayerTeamSelection } from "../lib/playerTeamSelect";

/**
 * 個人詳細の「表示するチーム」。シーズンの途中で移籍した選手だけに、ページの上部に1か所出す。
 * ボタンは選んでいるシーズンに所属したチーム（全タブに効く）、選択欄は全期間を出す項目のための、ほかのシーズンに所属したチーム
 */
export function PlayerTeamSelector({
  season,
  options,
  otherOptions,
  value,
  onChange,
}: {
  season: string;
  options: readonly PlayerTeamOption[];
  otherOptions: readonly PlayerTeamOption[];
  value: PlayerTeamSelection;
  onChange: (next: PlayerTeamSelection) => void;
}) {
  const pickedId = value.kind === "team" ? value.teamId : null;
  const inSeason = options.some((o) => o.teamId === pickedId);
  // ほかのシーズンのチームを選んだまま、その一覧がまだ読めていないときも、選んだチームを出す
  const others =
    value.kind === "team" && !inSeason && !otherOptions.some((o) => o.teamId === value.teamId)
      ? [...otherOptions, { teamId: value.teamId, label: value.label }]
      : otherOptions;
  const pick = (o: PlayerTeamOption) => onChange({ kind: "team", teamId: o.teamId, label: o.label, season });
  const button = (key: string, label: string, active: boolean, onClick: () => void) => (
    <button key={key} type="button" className={`player-team-button${active ? " active" : ""}`} aria-pressed={active} onClick={onClick}>
      {label}
    </button>
  );
  return (
    <div className="player-team-select" role="group" aria-label="表示するチーム">
      <span className="player-team-select-label">表示するチーム</span>
      <div className="player-team-buttons">
        {button("all", "すべて", value.kind === "all", () => onChange({ kind: "all" }))}
        {sortByTeamOrder(options, (o) => o.teamId, season).map((o) => button(o.teamId, o.label, pickedId === o.teamId, () => pick(o)))}
        {button("combined", COMBINED_LABEL, value.kind === "combined", () => onChange({ kind: "combined", season }))}
      </div>
      {others.length > 0 && (
        <label className={`player-team-other${value.kind === "team" && !inSeason ? " active" : ""}`}>
          <span>ほかのシーズンの所属</span>
          <select
            value={inSeason ? "" : (pickedId ?? "")}
            onChange={(e) => {
              const o = others.find((x) => x.teamId === e.target.value);
              onChange(o ? { kind: "team", teamId: o.teamId, label: o.label, season } : { kind: "all" });
            }}
          >
            <option value="">選択なし</option>
            {sortByTeamOrder(others, (o) => o.teamId, null).map((o) => (
              <option key={o.teamId} value={o.teamId}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
