// 前シーズン比較（DESIGN.md 218章）の表示の部品。ランキングのシーズン成績（チーム・個人）と観客動員で共通に使う（ページから切り出した）。
import { formerSeasonSuffix, leagueName, type League } from "../lib/league";
import { isPastSeason } from "../lib/season";
import { COMPARE_LABEL, buildCompare } from "../lib/seasonCompare";
import { simpleSelectAxis, type FilterAxis } from "../lib/filterAxes";
import type { RankCompare, RankableStat } from "./RankedList";

/**
 * 前シーズン比較の行と列（DESIGN.md 218章）。今季の表（currentRows）と前季の全体（prevRows）から、両方にある行だけを並べる。
 * 差は今季・前季の表示値どうし
 */
export function compareView<T, P>(args: {
  currentRows: readonly T[];
  currentKey: (row: T) => string;
  currentDef: RankableStat<T>;
  prevRows: readonly P[];
  prevKey: (row: P) => string;
  prevDef: RankableStat<P>;
  /** 比べない組を外す */
  accept?: (row: T, prev: P) => boolean;
  /** 前季にもう一方のリーグだけにいた行（DESIGN.md 584章）。note は、「※」の付いた行のうち表に出ているものから注記の文を作る */
  other?: { rows: readonly P[]; def: RankableStat<P>; colored: boolean; note: (rows: T[]) => string } | null;
}): { rows: T[]; compare: RankCompare<T> } {
  const { rows, entries } = buildCompare({
    currentRows: args.currentRows,
    currentKey: args.currentKey,
    currentDef: args.currentDef,
    prevRows: args.prevRows,
    prevKey: args.prevKey,
    prevDef: args.prevDef,
    accept: args.accept,
    other: args.other,
  });
  const entryOf = (row: T) => entries.get(args.currentKey(row))!;
  return {
    rows,
    compare: {
      prevLabel: "前季",
      diffLabel: "差",
      prevCell: (row) => entryOf(row).prevText,
      diff: (row) => entryOf(row).diff,
      diffText: (row) => entryOf(row).diffText,
      tone: (row) => entryOf(row).tone,
      other: (row) => entryOf(row).other,
      otherNote: args.other?.note,
      rankPool: [...args.currentRows],
    },
  };
}

/** 前シーズン比較の表の下の注記（画像にも入る） */
export function CompareNotes({
  season,
  prevSeason,
  mode,
  narrowed,
  kind,
  league,
  basis,
  withOther,
}: {
  season: string;
  prevSeason: string;
  league: League;
  mode: "perGame" | "total";
  /** 今季だけに当てはめている条件（ルーキー・スタッツの条件）があるか */
  narrowed: boolean;
  kind: "player" | "team";
  /** 比べられる行が1つも無いとき */
  empty: boolean;
  /** 前季をシーズン全体ではない範囲で求めるときの説明（観客動員の「同じホーム試合数の時点」）。試合数をそろえるので、進行中の注記は出さない */
  basis?: string;
  /** もう一方のリーグの前季の値も出しているか */
  withOther?: boolean;
}) {
  return (
    <>
      <p className="rule-change-footnote">
        ※ 前季は{prevSeason}シーズン{formerSeasonSuffix(prevSeason, league)}です。{basis ?? <>載る{kind === "player" ? "選手" : "チーム"}と並び順は、前シーズン比較を選ばないときと同じです。前季に記録がなく比べられない{kind === "player" ? "選手" : "チーム"}{league === "one" ? `（前季に${withOther ? `${leagueName("premier", prevSeason)}・${leagueName("one", prevSeason)}` : leagueName("one", prevSeason)}にいなかった${kind === "player" ? "選手" : "チーム"}を含む）` : ""}は、前季と差を「-」にしています。差は、表示している値どうしの差です（％の項目は％どうしの差、MINは時間の差）。</>}
      </p>
      {narrowed && (
        <p className="rule-change-footnote">
          ※ {kind === "player" ? "ルーキーとスタッツの条件" : "スタッツの条件"}は今季だけに当てはめています（前季は、{kind === "player" ? "これらを" : "これを"}使わずに比べます）。
        </p>
      )}
      {!basis && mode === "total" && !isPastSeason(season) && (
        <p className="rule-change-footnote">※ {season}は進行中のため、合計の差には、試合数の違いが含まれます。</p>
      )}
    </>
  );
}

/** 前シーズン比較の軸（ランキングのシーズン成績の個人・チーム）。使えないときは、理由つきで無効にする */
export function compareAxis(value: "off" | "on", onChange: (v: "off" | "on") => void, disabledReason: string | null): FilterAxis {
  return simpleSelectAxis({
    id: "compare",
    label: COMPARE_LABEL,
    options: [
      { value: "off", label: "しない" },
      { value: "on", label: "する" },
    ],
    value,
    defaultValue: "off",
    onChange: (v) => onChange(v as "off" | "on"),
    disabledReason: disabledReason ?? undefined,
  });
}
