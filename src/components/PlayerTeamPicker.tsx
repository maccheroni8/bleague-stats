import { useId, useLayoutEffect, useMemo, useRef, useState, useContext, type KeyboardEvent } from "react";
import { PopoverCloseContext } from "../lib/popoverClose";
import type { PickerEntry, PickerGroup } from "../lib/playerPickerOrder";
import { normalizeSearchText } from "../lib/siteSearch";
import { useTeamLabel } from "../lib/teamLabel";

interface CommonProps {
  /** チームごとの選手（usePlayerPickerGroups の結果。並びもそのまま使う） */
  groups: PickerGroup[];
  /** 並びに使うデータの読み込み中（途中の並びを見せない） */
  loading: boolean;
}
type Props = CommonProps &
  (
    | {
        /** 1人だけ選ぶ欄: 選んでいる行の値（PickerEntry.key。未選択は ""）。選んだら窓を閉じる。onPick("") は未選択に戻す */
        selectedKey: string;
        onPick: (key: string) => void;
        selectedIds?: undefined;
        onChangeIds?: undefined;
      }
    | {
        /** 複数を選べる欄: 選んでいる選手ID。移籍した選手はどのチームの下で選んでも同じ1人 */
        selectedIds: readonly string[];
        onChangeIds: (ids: string[]) => void;
        selectedKey?: undefined;
        onPick?: undefined;
      }
  );

/**
 * 選手を選ぶ窓の中身（比較ページの「選手」・図解の「強調」）。チーム名だけを並べ、押すとその下に選手が開く（開くのは1チームだけ）。
 * 検索欄に文字を入れると、チームを開かなくても、当てはまる選手をチーム名と一緒に出す。開く窓（PopoverShell）の中で使う
 */
export function PlayerTeamPicker(props: Props) {
  if (props.loading) return <p className="player-picker-empty">読み込み中...</p>;
  if (props.groups.length === 0) return <p className="player-picker-empty">選べる選手がいません</p>;
  return <PickerBody {...props} />;
}

function PickerBody({ groups, selectedKey, onPick, selectedIds, onChangeIds }: Props) {
  const teamLabel = useTeamLabel();
  const close = useContext(PopoverCloseContext);
  const baseId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const multiple = selectedIds !== undefined;
  const idSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const isSelected = (e: PickerEntry) => (multiple ? idSet.has(e.playerId) : e.key === selectedKey);
  // 選んでいる選手のチーム（複数のチームにいるときは、並びでいちばん上）を開いて始める
  const [openTeam, setOpenTeam] = useState<string | null>(() => groups.find((g) => g.entries.some(isSelected))?.teamId ?? null);
  const [query, setQuery] = useState("");
  const normalized = normalizeSearchText(query);
  const hits = normalized ? groups.flatMap((g) => g.entries.filter((e) => normalizeSearchText(e.name).includes(normalized)).map((e) => ({ e, g }))) : null;

  // 開いたとき: 選んでいる選手が見える位置から始める。1人を選ぶ欄は、矢印キーですぐ動けるよう一覧の行にフォーカスを置く
  // （検索欄には置かない。スマホでキーボードが勝手に出るため）
  useLayoutEffect(() => {
    const list = listRef.current;
    const current = rootRef.current?.querySelector<HTMLElement>("[data-picker-current]");
    if (list && current && list.contains(current)) list.scrollTop = current.offsetTop - (list.clientHeight - current.offsetHeight) / 2;
    if (!multiple) current?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // チームを開いたら、そのチームを一覧のいちばん上に出す（上で開いていたチームが閉じて位置がずれても見失わないように）
  const pressedTeam = useRef<string | null>(null);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || !openTeam || pressedTeam.current !== openTeam) return;
    pressedTeam.current = null;
    const section = [...list.querySelectorAll<HTMLElement>("[data-picker-team]")].find((s) => s.dataset.pickerTeam === openTeam);
    if (section) list.scrollTop = section.offsetTop;
  }, [openTeam]);

  // 検索の文字を変えたら、結果は先頭から見せる。消したら、開いていたチームに戻る
  const changeQuery = (text: string) => {
    setQuery(text);
    pendingScroll.current = true;
  };
  const pendingScroll = useRef(false);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || !pendingScroll.current) return;
    pendingScroll.current = false;
    const open = list.querySelector<HTMLElement>('[aria-expanded="true"]')?.closest<HTMLElement>("[data-picker-team]");
    list.scrollTop = open?.offsetTop ?? 0;
  }, [query]);

  const toggleTeam = (teamId: string) => {
    pressedTeam.current = teamId;
    setOpenTeam((prev) => (prev === teamId ? null : teamId));
  };
  const pick = (e: PickerEntry) => {
    if (multiple) {
      onChangeIds(idSet.has(e.playerId) ? selectedIds.filter((id) => id !== e.playerId) : [...selectedIds, e.playerId]);
      return;
    }
    onPick(e.key);
    close();
  };

  // 上下の矢印で行を移り、左右でチームを閉じる・開く。決定は Enter・スペース（ボタンの標準の動き）、閉じるのは Esc（窓の側）
  const onKeyDown = (ev: KeyboardEvent<HTMLDivElement>) => {
    if (ev.nativeEvent.isComposing || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    const target = ev.target as HTMLElement;
    const inSearch = target instanceof HTMLInputElement;
    const items = [...ev.currentTarget.querySelectorAll<HTMLElement>("[data-picker-item]")];
    const at = items.findIndex((x) => x === target);
    const go = (el: HTMLElement | null | undefined) => {
      if (!el) return;
      ev.preventDefault();
      el.focus();
    };
    if (ev.key === "ArrowDown") go(items[at + 1]);
    else if (ev.key === "ArrowUp" && !inSearch) go(at > 0 ? items[at - 1] : ev.currentTarget.querySelector<HTMLElement>("input"));
    else if (ev.key === "Home" && !inSearch) go(items[0]);
    else if (ev.key === "End" && !inSearch) go(items[items.length - 1]);
    else if ((ev.key === "ArrowRight" || ev.key === "ArrowLeft") && !inSearch) {
      const header = target.closest("[data-picker-team]")?.querySelector<HTMLElement>("[aria-expanded]");
      if (!header) return;
      const expanded = header.getAttribute("aria-expanded") === "true";
      if (target !== header) {
        if (ev.key === "ArrowLeft") go(header);
      } else if (expanded === (ev.key === "ArrowLeft")) {
        ev.preventDefault();
        header.click();
      }
    }
  };

  const playerRow = (e: PickerEntry, team?: string) => {
    const on = isSelected(e);
    return (
      <button
        key={e.key}
        type="button"
        className={`player-picker-player${on ? " selected" : ""}`}
        data-picker-item=""
        data-picker-key={e.key}
        data-picker-current={on ? "" : undefined}
        {...(multiple ? { role: "checkbox", "aria-checked": on } : { "aria-pressed": on })}
        onClick={() => pick(e)}
      >
        <span className={`player-picker-mark${multiple ? " box" : ""}`} aria-hidden="true">
          {on ? "✓" : ""}
        </span>
        <span className="player-picker-name">{e.name}</span>
        {team !== undefined && <span className="player-picker-team-of">{team}</span>}
      </button>
    );
  };

  return (
    <div className="player-picker" ref={rootRef} onKeyDown={onKeyDown}>
      <input
        type="search"
        className="filter-multi-search player-picker-search"
        placeholder="選手名で検索"
        aria-label="選手名で検索"
        autoComplete="off"
        value={query}
        onChange={(e) => changeQuery(e.target.value)}
      />
      {multiple && (
        <div className="filter-multi-actions">
          <button type="button" onClick={() => onChangeIds([])} disabled={selectedIds.length === 0}>
            すべて解除
          </button>
        </div>
      )}
      <div className="player-picker-list" ref={listRef}>
        {hits ? (
          <>
            {hits.map(({ e, g }) => playerRow(e, teamLabel(g.teamId, g.teamName)))}
            {hits.length === 0 && <p className="player-picker-empty">当てはまる選手がいません</p>}
          </>
        ) : (
          <>
            {!multiple && (
              <button
                type="button"
                className={`player-picker-player player-picker-none${selectedKey === "" ? " selected" : ""}`}
                data-picker-item=""
                data-picker-current={selectedKey === "" ? "" : undefined}
                aria-pressed={selectedKey === ""}
                onClick={() => {
                  onPick("");
                  close();
                }}
              >
                <span className="player-picker-mark" aria-hidden="true">
                  {selectedKey === "" ? "✓" : ""}
                </span>
                <span className="player-picker-name">未選択</span>
              </button>
            )}
            {groups.map((g) => {
              const open = g.teamId === openTeam;
              const count = multiple ? g.entries.filter(isSelected).length : 0;
              const panelId = `${baseId}-${g.teamId}`;
              return (
                <div key={g.teamId} data-picker-team={g.teamId}>
                  <button
                    type="button"
                    className="player-picker-team"
                    data-picker-item=""
                    aria-expanded={open}
                    aria-controls={open ? panelId : undefined}
                    onClick={() => toggleTeam(g.teamId)}
                  >
                    <span className="player-picker-arrow" aria-hidden="true">
                      {open ? "▾" : "▸"}
                    </span>
                    <span className="player-picker-name">{teamLabel(g.teamId, g.teamName)}</span>
                    {count > 0 && <span className="player-picker-count">{count}人</span>}
                  </button>
                  {open && (
                    <div id={panelId} role="group" aria-label={teamLabel(g.teamId, g.teamName)}>
                      {g.entries.map((e) => playerRow(e))}
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
}
