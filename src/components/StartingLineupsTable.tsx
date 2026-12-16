// チーム詳細 > ラインナップ「スタメンの全パターン」の表。計算は src/lib/startingLineups.ts。
// 試合数のマスにマウスを載せる（スマホでは押す）と、使った試合の日付と対戦カードの一覧を出す。
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { SortableTable, type Column } from "./SortableTable";
import { highlightStrength } from "./GameLineupTable";
import { LineupAverageValue } from "./LineupAverageValue";
import type { LineupProfile } from "../lib/lineupProfile";
import { formatDecimal, formatSigned } from "../lib/format";
import { formatMinutesColon } from "../lib/minutesFormat";
import type { StartingLineupRow } from "../lib/startingLineups";

export interface StartingGameInfo {
  date: string;
  opponentTeamId: string;
  opponentShortName: string;
  isHome: boolean;
}

interface Props {
  rows: StartingLineupRow[];
  mode: "perGame" | "total";
  /** 延長のとき（延長ごとに1回と数える）、一覧に第何延長かを添える */
  overtime: boolean;
  gameInfo: Map<string, StartingGameInfo>;
  playerName: (playerId: string) => string;
  foreignCount: (playerIds: string[]) => number | null;
  maxForeign: number | undefined;
  /** 5人の平均年齢・平均身長 */
  profileOf: (playerIds: string[]) => LineupProfile;
  accentColor: string | undefined;
  /** 保存画像（一覧のポップアップを出さない） */
  exporting?: boolean;
  /** 保存画像の版に、画面の並びを引き継ぐ */
  initialSort?: { key: string; dir: "asc" | "desc" } | null;
  onSortChange?: (sort: { key: string; dir: "asc" | "desc" }) => void;
}

function shortDate(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  return m ? `${Number(m[2])}/${Number(m[3])}` : date;
}

function GamesCell({ row, gameInfo, overtime, exporting }: { row: StartingLineupRow; gameInfo: Map<string, StartingGameInfo>; overtime: boolean; exporting?: boolean }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e.target instanceof Element && (ref.current?.contains(e.target) || e.target.closest(".starting-games-popover"))) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    const closeOnScroll = (e: Event) => {
      if (e.target instanceof Element && e.target.closest(".starting-games-popover")) return;
      setOpen(false);
    };
    window.addEventListener("scroll", closeOnScroll, true);
    return () => {
      document.removeEventListener("pointerdown", close);
      window.removeEventListener("scroll", closeOnScroll, true);
    };
  }, [open]);
  const closeTimer = useRef<number | null>(null);
  const cancelClose = () => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };
  // マウスが一覧の上へ移る間は閉じない（長い一覧をスクロールできるように）
  const closeSoon = () => {
    cancelClose();
    closeTimer.current = window.setTimeout(() => setOpen(false), 150);
  };
  useEffect(() => cancelClose, []);
  const openedAt = useRef(0);
  if (exporting) return <>{row.games}</>;
  const show = () => {
    cancelClose();
    if (!open) openedAt.current = Date.now();
    const r = ref.current?.getBoundingClientRect();
    if (r) setPos({ left: Math.max(8, Math.min(r.right - 220, window.innerWidth - 228)), top: r.bottom + 4 });
    setOpen(true);
  };
  const items = [...row.occurrences].sort((a, b) => {
    const da = gameInfo.get(a.scheduleKey)?.date ?? "";
    const db = gameInfo.get(b.scheduleKey)?.date ?? "";
    return da.localeCompare(db) || a.period - b.period;
  });
  return (
    <>
      <button
        ref={ref}
        type="button"
        className="starting-games-trigger"
        onMouseEnter={show}
        onMouseLeave={closeSoon}
        // スマホで押したときは、直前のマウスの出入りで開いた一覧をすぐ閉じない
        onClick={() => (open && Date.now() - openedAt.current > 400 ? setOpen(false) : show())}
        aria-expanded={open}
      >
        {row.games}
      </button>
      {open && pos && (
        <div className="starting-games-popover" style={{ left: pos.left, top: pos.top } as CSSProperties} role="tooltip" onMouseEnter={cancelClose} onMouseLeave={closeSoon}>
          <ul>
            {items.map((o, i) => {
              const g = gameInfo.get(o.scheduleKey);
              return (
                <li key={`${o.scheduleKey}-${o.period}-${i}`}>
                  {g ? `${shortDate(g.date)} ${g.isHome ? "vs" : "@"} ${g.opponentShortName}` : o.scheduleKey}
                  {overtime && o.period >= 5 ? `（第${o.period - 4}延長）` : ""}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </>
  );
}

export function StartingLineupsTable({ rows, mode, overtime, gameInfo, playerName, foreignCount, maxForeign, profileOf, accentColor, exporting, initialSort, onSortChange }: Props) {
  const per = (v: number, r: StartingLineupRow) => (mode === "perGame" ? (r.games > 0 ? v / r.games : 0) : v);
  const columns: Column<StartingLineupRow>[] = [
    { key: "oc", label: "OC", align: "left", sortValue: (r) => foreignCount(r.playerIds) ?? -1, format: (r) => String(foreignCount(r.playerIds) ?? "−") },
    { key: "names", label: "5人の組み合わせ", align: "left", sortValue: (r) => r.playerIds.map(playerName).join(" / "), format: (r) => r.playerIds.map(playerName).join(" / ") },
    {
      key: "games",
      label: "試合数",
      align: "right",
      sortValue: (r) => r.games,
      render: (r) => <GamesCell row={r} gameInfo={gameInfo} overtime={overtime} exporting={exporting} />,
    },
    { key: "lead", label: "リード", align: "right", sortValue: (r) => r.lead },
    { key: "tie", label: "同点", align: "right", sortValue: (r) => r.tie },
    { key: "behind", label: "ビハインド", align: "right", sortValue: (r) => r.behind },
    { key: "noSub", label: "交代なし", align: "right", sortValue: (r) => r.noSub },
    { key: "min", label: "出場時間", align: "right", sortValue: (r) => per(r.seconds, r), format: (r) => formatMinutesColon(per(r.seconds, r) / 60) },
    {
      key: "pts",
      label: "得点",
      align: "right",
      sortValue: (r) => per(r.ownPoints, r),
      format: (r) => (mode === "perGame" ? formatDecimal(per(r.ownPoints, r)) : String(r.ownPoints)),
    },
    {
      key: "opp",
      label: "失点",
      align: "right",
      sortValue: (r) => per(r.oppPoints, r),
      format: (r) => (mode === "perGame" ? formatDecimal(per(r.oppPoints, r)) : String(r.oppPoints)),
    },
    {
      key: "net",
      label: "得失点",
      align: "right",
      sortValue: (r) => per(r.ownPoints - r.oppPoints, r),
      format: (r) => (mode === "perGame" ? formatSigned(per(r.ownPoints - r.oppPoints, r)) : formatSigned(r.ownPoints - r.oppPoints, 0)),
    },
    { key: "ortg", label: "ORtg", align: "right", sortValue: (r) => r.off ?? Number.NaN, format: (r) => (r.off !== null ? formatDecimal(r.off) : "-") },
    { key: "drtg", label: "DRtg", align: "right", sortValue: (r) => r.def ?? Number.NaN, format: (r) => (r.def !== null ? formatDecimal(r.def) : "-") },
    { key: "nrtg", label: "NetRtg", align: "right", sortValue: (r) => r.net ?? Number.NaN, format: (r) => (r.net !== null ? formatSigned(r.net) : "-") },
    { key: "age", label: "平均年齢", align: "right", sortValue: (r) => profileOf(r.playerIds).age.value ?? Number.NaN, render: (r) => <LineupAverageValue kind="age" average={profileOf(r.playerIds).age} /> },
    { key: "height", label: "平均身長", align: "right", sortValue: (r) => profileOf(r.playerIds).height.value ?? Number.NaN, render: (r) => <LineupAverageValue kind="height" average={profileOf(r.playerIds).height} /> },
  ];
  return (
    <div className="table-scroll">
      <SortableTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.lineupKey}
        defaultSortKey={initialSort?.key ?? "games"}
        defaultSortDir={initialSort?.dir}
        onSortChange={onSortChange}
        statScope="team"
        rowHighlightColor={(r) => (highlightStrength(foreignCount(r.playerIds), maxForeign) ? (accentColor ?? "var(--accent)") : undefined)}
        rowHighlightStrength={(r) => highlightStrength(foreignCount(r.playerIds), maxForeign) ?? "full"}
      />
    </div>
  );
}
