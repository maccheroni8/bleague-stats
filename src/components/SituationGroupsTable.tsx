import { Fragment } from "react";
import { SortTh } from "./SortTh";
import { formatPct, formatRecord, formatWinPct } from "../lib/format";
import { statDescription } from "../lib/statDescriptions";
import { recordSortValue, sortRowsBy, type TableSort } from "../lib/useTableSort";

/**
 * 勝率に応じた背景色（緑=高勝率〜赤=低勝率のグラデーション）。h2h-win/h2h-lossと同じ
 * 基調色（緑#2e7d32・赤系var(--accent)）をcolor-mix()で連続的に補間する。
 * 「シチュエーション別勝敗」の3つの表（チーム詳細の概要2つ＋全チームスタッツのタブ）で同じ色づけにする（設計書550-3章）
 */
export function winPctBackground(winPct: number): string {
  const greenPct = Math.round(Math.max(0, Math.min(1, winPct)) * 100);
  return `color-mix(in srgb, color-mix(in srgb, #2e7d32 ${greenPct}%, var(--accent) ${100 - greenPct}%) 22%, transparent)`;
}

export interface SituationGroupRow {
  key: string;
  label: string;
  games: number;
  wins: number;
  losses: number;
  winPct: number;
  /** 試合割合＝その区分の試合数 ÷ 表の対象の試合数 */
  gameShare: number;
}

export interface SituationGroup {
  key: string;
  label: string;
  /** 見出し行に添える説明（任意） */
  note?: string;
  rows: SituationGroupRow[];
}

/**
 * チーム詳細 概要の「シチュエーション別勝敗」「Q別・延長リード状況」「区間ごとの得点 上回り／下回り」で共通の表
 * （区分・試合数・勝敗・勝率・試合割合。グループ見出しの行つき）。列の幅・文字の大きさ・余白・勝率の色づけは
 * index.css の `.situation-grid`（全チームスタッツの「シチュエーション別勝敗」タブと同じ規則）で決まる（設計書550-3章）
 */
export function SituationGroupsTable({ groups, sort }: { groups: SituationGroup[]; sort: TableSort }) {
  return (
    <div className="table-scroll">
      <table className="stats-table situation-grid sg-overview">
        <thead>
          <tr>
            <SortTh table={sort} sortKey="label" className="align-left">区分</SortTh>
            <SortTh table={sort} sortKey="games" className="align-right" title={statDescription("試合数")}>試合数</SortTh>
            <SortTh table={sort} sortKey="record" className="align-right" title={statDescription("勝敗")}>勝敗</SortTh>
            <SortTh table={sort} sortKey="winPct" className="align-right" title={statDescription("勝率")}>勝率</SortTh>
            <SortTh table={sort} sortKey="share" className="align-right" title={statDescription("試合割合")}>試合割合</SortTh>
          </tr>
        </thead>
        <tbody>
          {groups.map((group) => (
            <Fragment key={group.key}>
              <tr className="situational-group-heading">
                <td colSpan={5}>
                  {group.label}
                  {group.note && <span className="situational-group-note">{group.note}</span>}
                </td>
              </tr>
              {sortRowsBy(group.rows, sort.sort, {
                label: (row) => group.rows.indexOf(row),
                games: (row) => row.games,
                record: (row) => recordSortValue(row.wins, row.losses),
                winPct: (row) => row.winPct,
                share: (row) => row.gameShare,
              }).map((row) => (
                <tr key={row.key}>
                  <td className="align-left">{row.label}</td>
                  <td className="align-right">{row.games}</td>
                  <td className="align-right">{formatRecord(row.wins, row.losses)}</td>
                  <td className="align-right" style={{ background: winPctBackground(row.winPct) }}>
                    {formatWinPct(row.winPct)}
                  </td>
                  <td className="align-right">{formatPct(row.gameShare)}</td>
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
