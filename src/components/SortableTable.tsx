import { useLeague } from "../lib/league";
import { Fragment, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { SeasonLink as Link } from "./SeasonLink";
import { ExternalLinkIcon } from "./ExternalLinkIcon";
import { StatHeaderLabel } from "./StatHeaderLabel";
import { SortMark } from "./SortMark";
import { ScoringGroupRow } from "./ScoringGroupRow";
import { groupStartClass, type ScoringGroup } from "../lib/scoringGroups";
import { leagueStatDescription, type StatScope } from "../lib/statDescriptions";

export interface Column<T> {
  key: string;
  label: string;
  /** 見出しの説明（省略は項目名の辞書）。同じ名前の列で、この表だけ数え方の対象が違うときに使う */
  description?: string;
  /** ソート専用の値。表示は format（デフォルト値をそのまま文字列化）または render で決める */
  sortValue: (row: T) => number | string;
  format?: (row: T) => string;
  render?: (row: T) => ReactNode;
  align?: "left" | "right";
  /** falseならDRtg等のように値が小さいほど良い列（未指定はtrue扱い）。BoxscoreColumn・
   * StatDef等、コードベース内の他のColumn的な型と同じ規約。SortableTable自体は
   * クリックでの昇順/降順切り替えのみでこの値を消費しないが、単一方向にランキングする
   * 呼び出し側（RankingsPage.tsx等）が向きの判定に利用する */
  higherIsBetter?: boolean;
  /** 「平均」で表示しているとき、試合数で割った値になる列（カウント系。ランキングが割った試合数を添えるのに使う。割合・率の列は付けない） */
  scalesWithGames?: boolean;
  /** この行のこの列のマスに付ける追加のクラス（上位3位の色 `rank-tier-top` など） */
  cellClass?: (row: T) => string | undefined;
  /** この行のこの列のマスに付ける追加のスタイル（勝率の色づけなど） */
  cellStyle?: (row: T) => CSSProperties | undefined;
  /** Scoring の表のまとまり（印があると、見出しの上にまとまりの名前の段と境目の縦の線が出る。lib/scoringGroups.ts） */
  group?: ScoringGroup;
}

interface SortableTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  defaultSortKey: string;
  defaultSortDir?: "asc" | "desc";
  linkTo?: (row: T) => string;
  /** 指定時、先頭セルの名前リンクの直後にBリーグ公式サイトへの外部リンクアイコンを表示する
   * （選手名リンクの行でのみ指定する。チーム名等のテーブルでは渡さない） */
  externalLinkTo?: (row: T) => string | undefined;
  /** 指定時、各行の先頭セルに左端の縦線としてチームカラー等のアクセントを付ける */
  rowAccentColor?: (row: T) => string | undefined;
  /** 指定時、その行の全セルの背景をこの色の薄い色（color-mix）にして強調する */
  rowHighlightColor?: (row: T) => string | undefined;
  /** rowHighlightColor の塗りの濃さ。"half" はその半分の濃さ（試合詳細のラインナップ別成績のオンザコート3等） */
  rowHighlightStrength?: (row: T) => "full" | "half";
  /**
   * 指定時、rowsを全件ソートした後、先頭からこの件数だけを描画する（「もっと見る」等の
   * 段階的な表示件数拡大と組み合わせるためのページネーション用。ソート自体は常にrows全体を
   * 対象に行うため、limitを使っても列ヘッダークリックでの並び替えは常に全件に対して正しく
   * 機能する。未指定時は従来通りrows全件を描画する）
   */
  limit?: number;
  /** 列見出しの説明（lib/statDescriptions.ts）をチームの表として引くか選手の表として引くか。既定は選手 */
  statScope?: StatScope;
  /**
   * 並べ替えの対象にせず、表の末尾に固定で出す行（リーグ平均。DESIGN.md 149章）。リンクは付けない。
   * 列の format・render をそのまま使う
   */
  pinnedRows?: T[];
  /** 指定時、先頭に「#」の列を足し、今の並びで上から 1, 2, 3… の通し番号を出す（並べ替え・絞り込みのたびに振り直す。左端に固定。リーグ平均の行は空欄） */
  rowNumbers?: boolean;
  /** 表（table）に足すクラス（列幅をCSSで決める表など） */
  tableClassName?: string;
  /**
   * 並べ終えた行（rows）の index 番目の行の上に帯（全列にまたがる行）をはさむ。出さない行では null を返す（個人詳細の試合ログの、チームごとの見出し）。
   * sort は今の並び
   */
  rowBand?: (rows: readonly T[], index: number, sort: { key: string; dir: "asc" | "desc" }) => ReactNode;
  /** 並び（列の見出しとその向き）が変わったとき、最初の表示のときにも呼ぶ。保存画像のサブタイトルに並び順を出す呼び出し側が使う */
  onSortChange?: (sort: { key: string; label: string; dir: "asc" | "desc" }) => void;
}

export function SortableTable<T>({
  columns,
  rows,
  rowKey,
  defaultSortKey,
  defaultSortDir = "desc",
  linkTo,
  externalLinkTo,
  rowAccentColor,
  rowHighlightColor,
  rowHighlightStrength,
  limit,
  statScope = "player",
  tableClassName,
  pinnedRows,
  rowNumbers,
  onSortChange,
  rowBand,
}: SortableTableProps<T>) {
  const league = useLeague();
  const [sortKey, setSortKey] = useState(defaultSortKey);
  const [sortDir, setSortDir] = useState<"asc" | "desc">(defaultSortDir);
  const sortLabel = columns.find((c) => c.key === sortKey)?.label ?? "";
  useEffect(() => {
    onSortChange?.({ key: sortKey, label: sortLabel, dir: sortDir });
    // 並びが変わったときだけ知らせる（onSortChange の作り直しでは呼ばない）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortKey, sortDir, sortLabel]);

  const sortedRows = useMemo(() => {
    const column = columns.find((c) => c.key === sortKey);
    if (!column) return rows;
    const factor = sortDir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const av = column.sortValue(a);
      const bv = column.sortValue(b);
      // 値が無い行（sortValue が NaN。「-」の表示）は、昇順・降順どちらでも最後に並べる
      const aMissing = typeof av === "number" && Number.isNaN(av);
      const bMissing = typeof bv === "number" && Number.isNaN(bv);
      if (aMissing || bMissing) return aMissing === bMissing ? 0 : aMissing ? 1 : -1;
      if (typeof av === "number" && typeof bv === "number") return (av - bv) * factor;
      return String(av).localeCompare(String(bv), "ja") * factor;
    });
  }, [rows, columns, sortKey, sortDir]);

  const visibleRows = limit !== undefined ? sortedRows.slice(0, limit) : sortedRows;

  const handleHeaderClick = (key: string) => {
    if (key === sortKey) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  return (
    <table className={`${rowNumbers ? "sortable-table has-row-number" : "sortable-table"}${tableClassName ? " " + tableClassName : ""}`}>
      <thead>
        <ScoringGroupRow columns={columns} leading={rowNumbers ? 1 : 0} />
        <tr>
          {rowNumbers && (
            <th className="align-right row-number-cell" title="今の並びでの上からの番号">
              #
            </th>
          )}
          {columns.map((col, i) => (
            <th
              key={col.key}
              data-col={col.key}
              className={`${col.align === "left" ? "align-left sortable-col" : "align-right sortable-col"} ${groupStartClass(columns, i)}`}
              title={col.description ?? leagueStatDescription(col.label, statScope, league)}
              onClick={() => handleHeaderClick(col.key)}
              aria-sort={sortKey === col.key ? (sortDir === "asc" ? "ascending" : "descending") : undefined}
            >
              <StatHeaderLabel label={col.label} />
              <SortMark active={sortKey === col.key} descending={sortDir === "desc"} />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {visibleRows.map((row, rowIndex) => {
          const accent = rowAccentColor?.(row);
          const highlight = rowHighlightColor?.(row);
          const band = rowBand?.(visibleRows, rowIndex, { key: sortKey, dir: sortDir });
          return (
            <Fragment key={rowKey(row)}>
            {band && (
              <tr className="table-band-row">
                <td colSpan={columns.length + (rowNumbers ? 1 : 0)}>
                  <span className="sticky-group-label">{band}</span>
                </td>
              </tr>
            )}
            <tr
              className={highlight ? (rowHighlightStrength?.(row) === "half" ? "row-highlight row-highlight-half" : "row-highlight") : undefined}
              style={highlight ? ({ "--row-highlight-color": highlight } as CSSProperties) : undefined}
            >
              {rowNumbers && <td className="align-right row-number-cell">{rowIndex + 1}</td>}
              {columns.map((col, i) => {
                const content: ReactNode = col.render
                  ? col.render(row)
                  : (col.format?.(row) ?? String(col.sortValue(row)));
                const isFirst = i === 0;
                const external = isFirst ? externalLinkTo?.(row) : undefined;
                return (
                  <td
                    key={col.key}
                    data-col={col.key}
                    className={`${col.align === "left" ? "align-left" : "align-right"}${isFirst && accent ? " row-accent-cell" : ""}${external ? " has-external-link" : ""}${col.cellClass?.(row) ? ` ${col.cellClass(row)}` : ""} ${groupStartClass(columns, i)}`}
                    style={isFirst && accent ? { borderLeftColor: accent, ...col.cellStyle?.(row) } : col.cellStyle?.(row)}
                  >
                    {linkTo ? (
                      <Link to={linkTo(row)} className="cell-link">
                        {content}
                      </Link>
                    ) : (
                      content
                    )}
                    {external && <ExternalLinkIcon href={external} title="Bリーグ公式サイトで見る（新しいタブで開く）" />}
                  </td>
                );
              })}
            </tr>
            </Fragment>
          );
        })}
        {pinnedRows?.map((row) => (
          <tr key={`pinned-${rowKey(row)}`} className="pinned-row">
            {rowNumbers && <td className="align-right row-number-cell" />}
            {columns.map((col, i) => (
              <td key={col.key} data-col={col.key} className={`${col.align === "left" ? "align-left" : "align-right"} ${groupStartClass(columns, i)}`}>
                {col.render ? col.render(row) : (col.format?.(row) ?? String(col.sortValue(row)))}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
