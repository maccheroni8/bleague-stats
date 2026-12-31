import { useLeague } from "../lib/league";
import { NameText } from "./NameText";
import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { SeasonLink as Link } from "./SeasonLink";
import { ExternalLinkIcon } from "./ExternalLinkIcon";
import { StatHeaderLabel } from "./StatHeaderLabel";
import { leagueStatDescription, type StatScope } from "../lib/statDescriptions";
import { teamChipStyle } from "../lib/teamChipColors";
import { rankPositions } from "../lib/seasonCompare";
import { EXPORT_TOP_10, tieCutoff } from "../lib/exportFormat";
import { TeamColorSeasonContext } from "../lib/teamSeasonColors";

/**
 * RankedListが実際に使う最小限の形（key/label/value/format）。statDefs.tsのStatDef<T>は
 * これを内包する上位互換の型のため、PLAYER_STAT_DEFS等をそのまま渡せる（構造的部分型）。
 * チーム版ランキング（COLUMNS_BY_TAB由来のColumn<AllTeamsRow>から都度組み立てる）は
 * formulaText等のグロッサリー用メタ情報を持たないため、この最小型にしてある
 */
export interface RankableStat<T> {
  key: string;
  label: string;
  value: (row: T) => number;
  format: (row: T) => string;
  /** falseならDRtg・opp PTS等のように値が小さいほど良い項目（未指定はtrue扱い）。
   * teamStatsColumns.tsのColumn.higherIsBetterをそのまま引き継ぐ */
  higherIsBetter?: boolean;
  /** true なら良し悪しがない項目（多い順に並べるが、前季との差などに良い・悪いの色を付けない） */
  neutral?: boolean;
}

/**
 * 前シーズン比較の列（DESIGN.md 218章）。今季の値の右に「前季の値」「差」を出す。
 * rows には両方のシーズンにある行だけを渡す。値で並べているときの # は、今季のランキング全体（rankPool）での順位にする
 */
export interface RankCompare<T> {
  prevLabel: string;
  diffLabel: string;
  /** 前季の値 */
  prevCell: (row: T) => ReactNode;
  diff: (row: T) => number;
  diffText: (row: T) => string;
  tone: (row: T) => "good" | "bad" | "flat" | "none";
  rankPool: T[];
  /** 前季の値がもう一方のリーグの値か（「※」を付ける。差で並べるときは順位を付けず、末尾にまとめる。DESIGN.md 584章） */
  other?: (row: T) => boolean;
  /** 「※」の付いた行が表に出ているときの、表の下の注記（渡すのは表に出ているその行だけ） */
  otherNote?: (rows: T[]) => string;
}

export interface RankedListProps<T> {
  rows: T[];
  /** 順位を付けない行（参考値として末尾にまとめ、順位欄に「参考」と出す） */
  unranked?: (row: T) => boolean;
  /** 順位を付けない行の順位欄の文字（既定は「参考」。試合が0のチームは「-」） */
  unrankedLabel?: (row: T) => string;
  def: RankableStat<T>;
  rowKey: (row: T) => string;
  name: (row: T) => ReactNode;
  subLabel?: (row: T) => ReactNode;
  /** 指定時、名前の下の行（subLabel）を別のリンクにする（1試合記録の「試合」へのリンク。名前・写真は linkTo のまま） */
  subLinkTo?: (row: T) => string | undefined;
  /** undefined の行はリンクにしない（どのシーズンにも個人ページの無い、名簿から足した選手。DESIGN.md 173・174章） */
  linkTo: (row: T) => string | undefined;
  /** 指定時、名前の直後にBリーグ公式サイトへの外部リンクアイコンを表示する（選手モードのみ） */
  externalLinkTo?: (row: T) => string | undefined;
  teamColor?: (row: T) => string | undefined;
  /** 写真・ロゴなしで保存するときの、塗りの色（teamChipColor。無ければ teamColor。アクセント色が mono のチームも塗れる） */
  chipColor?: (row: T) => string | undefined;
  /**
   * 行のチームカラーのシーズン（シーズンが混ざる表。行の中の札〔TeamChip〕がこのシーズンの色になる。teamSeasonColors.ts）。
   * 渡すと、行ごとに上書きする（undefined の行は今の色）。渡さなければ画面のシーズン
   */
  colorSeason?: (row: T) => string | undefined;
  /** 指定時、名前の左にロゴ・写真等を表示する */
  avatar?: (row: T) => ReactNode;
  /** 指定時、ソート後の上位この件数だけを表示する（未指定は全件） */
  limit?: number;
  /** trueのとき、表を内容幅に詰める（名前と値の間が広がりすぎないように。親の.export-target-compactと併用） */
  compact?: boolean;
  /** 項目名の説明（lib/statDescriptions.ts）をチームの表として引くか選手の表として引くか。既定は選手 */
  statScope?: StatScope;
  /**
   * 保存画像の「写真なし」の版で、選手名の横に小さく添えるチームの略称（画面には出さない。DESIGN.md 239章）。
   * 指定した表は、写真なしの版で名前の下の行（subLabel）も出さず、縦の長さを抑える
   */
  exportTeam?: (row: T) => string | undefined;
  /** 保存画像の「チームカラー＋略称」で、名前の代わりに四角に入れるチームの略称（チームの表。画面には出さない） */
  saveAbbr?: (row: T) => string;
  /** 写真なしの版でも名前の下の行（subLabel）を残す（1試合記録の「試合」の行のように、行の中身そのものを示すとき） */
  exportKeepSub?: boolean;
  /** 同じ順位のまとめの数え方（既定は statScope から: チーム→「チーム」、選手→「人」）。「試合」「シーズン」は記録の一覧（1試合・1シーズン）用で、「20位タイ ほか◯試合」のように書く */
  unit?: "人" | "チーム" | "試合" | "シーズン" | "組";
  /** 同じ順位かどうかを決める文字列（既定は def.format の表示値）。事前に順位を付けた記録の一覧は、元の値で決める */
  tieKey?: (row: T) => string;
  /** 指定時、値の欄に def.format の代わりにこれを出す（成功率に成功数／試投数を添える等。順位の判定には使わない） */
  renderValue?: (row: T) => ReactNode;
  /** false＝上位だけを書き出した一覧。見出しを押すと、順位はそのままで、出ている行の上下だけを入れ替える（少ないほうの記録を集め直すわけではない。526章） */
  sortable?: boolean;
  /** 前シーズン比較の列（個人・チームのランキング（シーズン成績）だけ） */
  compare?: RankCompare<T>;
  /**
   * 指定時、「平均」で割った試合数（「6試合」）を名前の近くに出す（undefined を返した行には出さない）。名前の下の行（subLabel）が無い表（チーム）は、
   * 名前の下の行に「6試合」だけを出し、写真なしの保存画像では名前の横に添える。subLabel のある表（個人）は、呼び出し側が subLabel に入れる
   * （「仙台・SG/SF・6試合」）。写真なしの版の名前の横（exportTeam）も同じ
   */
  gamesOf?: (row: T) => number | undefined;
  /** 指定時、名前の下の行（subLabel が無い表）と、写真なしの保存画像の名前の横に、渡した文（「5試合（4勝1敗）」）を出す。gamesOf より優先 */
  recordTextOf?: (row: T) => string | undefined;
  /**
   * 同じ順位の行を広げて出すときの、表示する行数の上限（全体で）。同じ順位が数千件になる記録（0の同率など）でも表を重くしないため。
   * 超えるときは、ボタンに「上限◯件まで表示」と出す。画像出力の「20位タイ ほか◯件」は実際の件数のまま
   */
  tieExpandMax?: number;
  /**
   * 割合の項目の関連スタッツ（3P% なら 3PM・3PA。設計書264章）。PC幅（.export-wide。保存画像も同じ）は名前の右に列を足し、
   * スマホ幅は名前の下の行の末尾に「3PM 1.8／3PA 5.0」と続ける。of が undefined を返した行は出さない
   */
  related?: { labels: string[]; of: (row: T) => string[] | undefined };
  /**
   * 個人のランキング用（DESIGN.md 470章）。指定すると、PC幅（.export-wide。保存画像も同じ）は名前の右に「チーム」の列（略称・チームの色で塗る）と
   * セル全体をチームの色で塗る。名前の下には subWide（ポジション・試合数・継続／移籍）を小さく出す。スマホ幅は今までどおり subLabel（チーム・ポジション・試合数）
   */
  teamCol?: { abbr: (row: T) => string | undefined; subWide?: (row: T) => ReactNode };
  /** 指定時、名前（とチームの列）の右に「シーズン」の列を出す（歴代のシーズン成績。1行＝1シーズン。DESIGN.md 494章） */
  seasonCol?: (row: T) => ReactNode;
  /** 行に付けるクラス（歴代の今季の行を薄い色で塗る `rank-row-current` など。DESIGN.md 495章） */
  rowClass?: (row: T) => string | undefined;
  /** 保存画像だけ、表の名前を1行にする（長い名前は字を小さくする。画面は変えない。DESIGN.md 419・472章） */
  nameLineFirst?: boolean;
  /** 前シーズン比較で「差」で並べているとき、その向き（"desc"＝大きい順・"asc"＝小さい順）を親に知らせる（差で並べていなければ null）。保存画像のサブタイトルに書くため */
  onDiffSort?: (dir: "asc" | "desc" | null) => void;
  /**
   * 並び順を親（URL）が持つとき: 「項目の既定の向きから反転しているか」と、その変更の通知。指定すると、見出しを押した向きの切り替えは親に渡し、
   * 項目（def.key）や向きが変わったときは親へ false（既定の向き）を知らせる。指定しなければ、今までどおり部品の中だけで持つ（達成記録だけが使う）
   */
  sortReversed?: boolean;
  onSortReversedChange?: (reversed: boolean) => void;
  /** 今の並びの向きを親に知らせる（保存画像のサブタイトルに書く）。onSortReversedChange と一緒に使う */
  onSortDirChange?: (dir: "asc" | "desc") => void;
}

/** defの向き（higherIsBetter）から導く、そのdefにとって「正しい」既定のソート方向 */
function defaultSortDir<T>(def: RankableStat<T>): "asc" | "desc" {
  return def.higherIsBetter === false ? "asc" : "desc";
}

export function RankedList<T>({
  rows,
  unranked,
  unrankedLabel,
  def,
  rowKey,
  name,
  subLabel,
  linkTo,
  externalLinkTo,
  teamColor,
  chipColor,
  colorSeason,
  avatar,
  limit,
  compact,
  statScope = "player",
  exportTeam,
  saveAbbr,
  exportKeepSub,
  unit: unitProp,
  tieKey,
  sortable = true,
  subLinkTo,
  renderValue,
  compare,
  gamesOf,
  recordTextOf,
  tieExpandMax,
  related,
  teamCol,
  seasonCol,
  rowClass,
  nameLineFirst,
  onDiffSort,
  sortReversed,
  onSortReversedChange,
  onSortDirChange,
}: RankedListProps<T>) {
  const league = useLeague();
  const unit = unitProp ?? (statScope === "team" ? "チーム" : "人");
  // 呼び出し側が文字列を渡す表（シーズン成績など）も、名前の共通の改行を通す。
  const renderName = (row: T): ReactNode => {
    const text = name(row);
    return typeof text === "string" ? <NameText name={text} kind={statScope === "team" ? "team" : "player"} exportLineFirst={nameLineFirst} /> : text;
  };
  // 列見出しクリックでの昇順/降順切り替え（SortableTable.tsxと同じクリックパターン）。
  // ソート方向は「値の大小」ではなく「良い/悪い」の向き（def.higherIsBetter）を基準にした
  // asc/descで管理し、既定値は常にBatch 2で確立した「良い方が#1に来る」向きにする。
  // 項目（def.key）や向き（def.higherIsBetter、自チーム/opp/+/-トグルで変わりうる）が変わったら
  // 手動での反転状態をリセットし、常に新しい項目の「正しい既定順」から始める
  const externalSort = onSortReversedChange !== undefined;
  const flip = (d: "asc" | "desc"): "asc" | "desc" => (d === "asc" ? "desc" : "asc");
  const [sortDirState, setSortDirState] = useState<"asc" | "desc">(() => defaultSortDir(def));
  const sortDir = externalSort ? (sortReversed ? flip(defaultSortDir(def)) : defaultSortDir(def)) : sortDirState;
  const setSortDir = (next: "asc" | "desc" | ((prev: "asc" | "desc") => "asc" | "desc")) => {
    const value = typeof next === "function" ? next(sortDir) : next;
    if (externalSort) onSortReversedChange(value !== defaultSortDir(def));
    else setSortDirState(value);
  };
  // 並べ替えの基準: 今季の値、または前季との差（比較をオンにしたときだけ）。差は大きい順が初期値
  const [sortBy, setSortBy] = useState<"value" | "diff">("value");
  const [tiesExpanded, setTiesExpanded] = useState(false);
  // sortable={false}（上位N件だけを持つ記録の一覧）で見出しを押したとき: 順位はそのままで、出ている行の上下だけを入れ替える（526章）
  const [flipped, setFlipped] = useState(false);
  const prevIdentityRef = useRef(`${def.key}:${def.higherIsBetter}`);
  useEffect(() => {
    const identity = `${def.key}:${def.higherIsBetter}`;
    if (prevIdentityRef.current !== identity) {
      prevIdentityRef.current = identity;
      if (externalSort) onSortReversedChange(false);
      else setSortDirState(defaultSortDir(def));
      setSortBy("value");
      setTiesExpanded(false);
      setFlipped(false);
    }
  }, [def]);
  const bySortDiff = !!compare && sortBy === "diff";
  useEffect(() => {
    onSortDirChange?.(sortDir);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortDir]);

  useEffect(() => {
    onDiffSort?.(bySortDiff ? sortDir : null);
    return () => onDiffSort?.(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bySortDiff, sortDir]);

  const factor = sortDir === "asc" ? 1 : -1;
  const isOther = (row: T): boolean => compare?.other?.(row) ?? false;
  const diffGroup = (row: T): 0 | 1 | 2 => (compare && Number.isNaN(compare.diff(row)) ? 2 : isOther(row) ? 1 : 0);
  const sortedValues = bySortDiff
    ? [...rows].sort((a, b) => {
        // 並べ方によらず、もう一方のリーグの前季と比べた行（参考）は後ろ、前季に記録がない行（差が NaN）は最後
        const ga = diffGroup(a);
        const gb = diffGroup(b);
        if (ga !== gb) return ga - gb;
        if (ga === 2) return 0;
        return (compare.diff(a) - compare.diff(b)) * factor;
      })
    : [...rows].sort((a, b) => (def.value(a) - def.value(b)) * factor);
  const sorted = unranked ? [...sortedValues.filter((r) => !unranked(r)), ...sortedValues.filter(unranked)] : sortedValues;
  // 順位（DESIGN.md 146章）: 同じ値は同じ順位にし、次の順位はその分飛ばす（1位・2位・2位・4位）。
  // 同じかどうかは画面に表示している値（def.format。小数は丸めた後）で判定する。limit の境目で同じ順位が続く分は、
  // 「同じ順位のほか◯人を表示」で広げる。差で並べているときは、差の表示値で判定する
  // 順位を付けない行は、ほかの行と同じ順位にまとめない（行ごとに別の文字列にする）
  const ranks = sorted.map((row) => (unranked?.(row) || (bySortDiff && diffGroup(row) !== 0) ? `\0${rowKey(row)}` : bySortDiff ? compare.diffText(row) : (tieKey ?? def.format)(row)));
  const rankAt = (i: number): number => {
    let j = i;
    while (j > 0 && ranks[j - 1] === ranks[i]) j -= 1;
    return j + 1;
  };
  // 比較中に値で並べているときは、今季のランキング全体での順位（前季の順位と同じ基準）
  const poolRankByKey = (() => {
    if (!compare || bySortDiff) return null;
    const pool = compare.rankPool.filter((r) => !unranked?.(r)).sort((a, b) => (def.value(a) - def.value(b)) * factor);
    const poolRanks = rankPositions(pool.map((row) => (tieKey ?? def.format)(row)));
    return new Map(pool.map((row, i) => [rowKey(row), poolRanks[i]!]));
  })();
  const rankOf = (i: number): number => poolRankByKey?.get(rowKey(sorted[i]!)) ?? rankAt(i);
  // 件数の区切りの決め方（同じ順位が区切りをまたぐときは全員載せる・多すぎるときは limit 件で切る。DESIGN.md 415章）。画面・保存画像で共通
  const cut = limit !== undefined && limit > 0 ? tieCutoff(ranks, limit) : null;
  const baseCount = limit === undefined ? sorted.length : cut ? cut.shown : Math.min(limit, sorted.length);
  const hiddenTies = cut?.hidden ?? 0;
  const tieEnd = baseCount + hiddenTies;
  const expandedEnd = limit !== undefined && tieExpandMax !== undefined ? Math.min(tieEnd, Math.max(baseCount, tieExpandMax)) : tieEnd;
  const expandCapped = limit !== undefined && expandedEnd < Math.min(tieEnd, sorted.length);
  // 保存画像の「上位10名」の版（DESIGN.md 239章・415章）: 同じ決め方で10名の区切りを決め、その外の行を画像の中でだけ隠す
  const cut10 = tieCutoff(ranks, EXPORT_TOP_10);
  const hiddenTies10 = cut10.hidden;
  const shownCount = limit === undefined ? sorted.length : tiesExpanded ? expandedEnd : baseCount;
  const limited = sorted.slice(0, shownCount);
  const shownDir = flipped ? flip(sortDir) : sortDir;
  // 順位を付けない行（参考）は、入れ替えても下に残す
  const indexes = [...limited.keys()];
  const rowOrder = flipped
    ? [...indexes.filter((i) => !unranked?.(limited[i]!)).reverse(), ...indexes.filter((i) => unranked?.(limited[i]!))]
    : indexes;
  const toggleSortDir = () => {
    if (!sortable) {
      setFlipped((f) => !f);
      return;
    }
    if (bySortDiff) {
      // 差で並べているときに今季の値の見出しを押したら、今季の値の並び（良い方が先）に戻す
      setSortBy("value");
      setSortDir(defaultSortDir(def));
      return;
    }
    setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
  };
  const toggleDiffSort = () => {
    if (!sortable || !compare) return;
    if (bySortDiff) setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    else {
      setSortBy("diff");
      setSortDir("desc");
    }
  };
  // もう一方のリーグの前季の注記は、表に出ている行だけを書く。上位10名だけの保存画像では、その中の行だけの文に替える
  const otherRows = limited.filter(isOther);
  const otherNote = compare?.otherNote && otherRows.length > 0 ? compare.otherNote(otherRows) : null;
  const otherRows10 = limited.slice(0, cut10.shown).filter(isOther);
  const otherNote10 = compare?.otherNote && otherRows10.length > 0 ? compare.otherNote(otherRows10) : null;
  const table = (
    <div className="table-scroll">
      <table
        className={`sortable-table rankings-table${compact ? " rankings-table-compact" : ""}${compare ? " rankings-table-compare" : ""}${exportKeepSub ? " rank-keep-sub" : ""}${teamCol ? " rankings-table-teamcol" : ""}${bySortDiff ? " rank-sort-diff" : ""}`}
      >
        <thead>
          <tr>
            <th className="align-right">#</th>
            <th className="align-left">名前</th>
            {teamCol && <th className="rank-team-col rank-team-head">チーム</th>}
            {seasonCol && <th className="align-left rank-season-col rank-season-head">シーズン</th>}
            {related && <th className="align-right rank-related-col rank-related-head">
                <span className="rank-rel-screen">{related.labels.join("／")}</span>
                <span className="rank-rel-export">{related.labels.join(" / ")}</span>
              </th>}
            <th
              className={`align-right${compare ? " rank-cur-head" : ""}${teamCol ? " rank-val-head" : ""}`}
              title={leagueStatDescription(def.label, statScope, league)}
              onClick={toggleSortDir}
              aria-sort={!bySortDiff ? (shownDir === "asc" ? "ascending" : "descending") : undefined}
            >
              <StatHeaderLabel label={def.label} />
              {!bySortDiff && <span className="sort-mark">{shownDir === "asc" ? " ▲" : " ▼"}</span>}
            </th>
            {compare && (
              <>
                <th className="align-right rank-prev-head">{compare.prevLabel}</th>
                <th
                  className="align-right rank-diff-head"
                  onClick={sortable ? toggleDiffSort : undefined}
                  aria-sort={sortable && bySortDiff ? (sortDir === "asc" ? "ascending" : "descending") : undefined}
                >
                  {compare.diffLabel}
                  {sortable && bySortDiff && <span className="sort-mark">{sortDir === "asc" ? " ▲" : " ▼"}</span>}
                </th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {rowOrder.map((i) => {
            const row = limited[i]!;
            const accent = teamColor?.(row);
            // 写真・ロゴなしで保存するときの、チーム名の塗り（チームの色と、その明るさに合う文字の色。CSS の .export-plain 側で使う。DESIGN.md 362章）
            const fillStyle = teamChipStyle(chipColor ? chipColor(row) : accent);
            const teamAbbr = exportTeam?.(row);
            const saveChip = saveAbbr ? <span className="rank-save-abbr">{saveAbbr(row)}</span> : null;
            // 名前の横に添えるチーム略称（保存画像の写真なしの版でだけ表示）
            // 名前の下の行が無い表（チーム）は、試合数だけを名前の下の行と、写真なしの版の名前の横に出す
            const games = gamesOf?.(row);
            const recordText = recordTextOf?.(row);
            const gamesOnly = subLabel ? null : recordText ?? (games !== undefined ? `${games}試合` : null);
            const abbrText = teamAbbr ?? gamesOnly;
            const abbr = abbrText ? (
              <span className="export-team-abbr" style={fillStyle}>
                {abbrText}
              </span>
            ) : null;
            const relatedValues = related?.of(row);
            const wideSub = teamCol?.subWide?.(row);
            const teamAbbrCell = teamCol?.abbr(row);
            // スマホ幅で、名前の下の行の末尾に続ける（「3PM 1.8／3PA 5.0」。PC幅・保存画像では列に出すので隠す）
            const relatedInline =
              related && relatedValues ? (
                <span className="rank-related-inline">
                  {"・"}
                  {related.labels.map((l, k) => (
                    <Fragment key={l}>
                      {k > 0 && "／"}
                      <span className="rank-related-item">{`${l} ${relatedValues[k] ?? "-"}`}</span>
                    </Fragment>
                  ))}
                </span>
              ) : null;
            const tr = (
              <tr key={rowKey(row)} className={[i >= cut10.shown ? "rank-row-beyond10" : "", rowClass?.(row) ?? ""].filter(Boolean).join(" ") || undefined}>
                <td
                  className={`align-right rank-cell${accent ? " row-accent-cell" : ""}`}
                  style={accent ? ({ "--team-color": accent } as CSSProperties) : undefined}
                >
                  {unranked?.(row) ? (unrankedLabel?.(row) ?? "参考") : bySortDiff && isOther(row) ? "参考" : rankOf(i)}
                </td>
                <td className={`align-left${externalLinkTo?.(row) ? " has-external-link" : ""}`}>
                  {(() => {
                    const to = linkTo(row);
                    const subTo = subLinkTo?.(row);
                    const wrap = (children: ReactNode) =>
                      to ? (
                        <Link to={to} className="cell-link">
                          {children}
                        </Link>
                      ) : (
                        children
                      );
                    if (subLinkTo) {
                      // 名前・写真と、名前の下の行（試合）を別のリンクにする
                      return (
                        <span className="rank-name-with-logo">
                          {wrap(avatar?.(row))}
                          <span className="rank-name-cell">
                            <span className="rank-name" style={fillStyle}>
                              {wrap(renderName(row))}
                              {saveChip}
                              {abbr}
                            </span>
                            {subLabel &&
                              (() => {
                                // 個人の表（teamCol）は、スマホ幅は今までの行・PC幅と保存画像は subWide（チームを列に出した行）を出す
                                const content = teamCol ? (
                                  <>
                                    <span className="rank-sub-narrow">{subLabel(row)}</span>
                                    {wideSub && <span className="rank-sub-wide">{wideSub}</span>}
                                  </>
                                ) : (
                                  subLabel(row)
                                );
                                const cls = `rank-sublabel${teamCol && !wideSub ? " rank-sub-wide-empty" : ""}`;
                                return subTo ? (
                                  <Link to={subTo} className={`cell-link ${cls}`}>
                                    {content}
                                  </Link>
                                ) : (
                                  <span className={cls}>{content}</span>
                                );
                              })()}
                          </span>
                        </span>
                      );
                    }
                    const cell = (
                      <span className="rank-name-with-logo">
                        {avatar?.(row)}
                        <span className="rank-name-cell">
                          <span className="rank-name" style={fillStyle}>
                            {renderName(row)}
                            {saveChip}
                            {abbr}
                          </span>
                          {subLabel && teamCol ? (
                            <span className={`rank-sublabel${wideSub ? "" : " rank-sub-wide-empty"}`}>
                              <span className="rank-sub-narrow">
                                {subLabel(row)}
                                {relatedInline}
                              </span>
                              {wideSub && <span className="rank-sub-wide">{wideSub}</span>}
                            </span>
                          ) : subLabel ? (
                            <span className="rank-sublabel">
                              {subLabel(row)}
                              {relatedInline}
                            </span>
                          ) : gamesOnly && <span className="rank-sublabel">{gamesOnly}</span>}
                        </span>
                      </span>
                    );
                    return wrap(cell);
                  })()}
                  {externalLinkTo?.(row) && (
                    <ExternalLinkIcon href={externalLinkTo(row)!} title="Bリーグ公式サイトで見る（新しいタブで開く）" />
                  )}
                </td>
                {teamCol && (
                  <td className="rank-team-col rank-team-cell">
                    <span className="rank-team-chip" style={fillStyle}>
                      {teamAbbrCell ?? "-"}
                    </span>
                  </td>
                )}
                {seasonCol && <td className="align-left rank-season-col rank-season-cell">{seasonCol(row)}</td>}
                {related && (
                  <td className="align-right rank-related-col rank-related">
                    <span className="rank-rel-screen">{relatedValues ? relatedValues.join("／") : "-"}</span>
                    <span className="rank-rel-export">{relatedValues ? relatedValues.join(" / ") : "-"}</span>
                  </td>
                )}
                <td className="align-right rank-value">{renderValue ? renderValue(row) : def.format(row)}</td>
                {compare && (
                  <>
                    <td className={`align-right rank-prev${isOther(row) && /.{8}|.{5}%/.test(String(compare.prevCell(row))) ? " rank-prev-long" : ""}`}>
                      {isOther(row) && <span className="rank-prev-mark">※</span>}
                      {compare.prevCell(row)}
                    </td>
                    <td className={`align-right rank-diff rank-diff-${compare.tone(row)}`}>{compare.diffText(row)}</td>
                  </>
                )}
              </tr>
            );
            return colorSeason ? (
              <TeamColorSeasonContext.Provider key={rowKey(row)} value={colorSeason(row)}>
                {tr}
              </TeamColorSeasonContext.Provider>
            ) : (
              tr
            );
          })}
        </tbody>
      </table>
      {/* 保存する画像にはボタンを写さず、代わりに「20位タイ ほか1人」を出す（.export-rendering の中だけ表示。DESIGN.md 170章） */}
      {hiddenTies > 0 && !tiesExpanded && limit !== undefined && (
        <p className="export-only export-ties-all ranking-ties-note">
          {rankOf(limit - 1)}位タイ ほか{hiddenTies}
          {unit}
        </p>
      )}
      {hiddenTies10 > 0 && (
        <p className="export-ties-top10 ranking-ties-note">
          {rankOf(EXPORT_TOP_10 - 1)}位タイ ほか{hiddenTies10}
          {unit}
        </p>
      )}
      {hiddenTies > 0 && (
        <button className="load-more-button" type="button" onClick={() => setTiesExpanded((v) => !v)}>
          {tiesExpanded
            ? `上位${limit}${(unit === "試合" || unit === "シーズン") ? "件" : unit}だけを表示`
            : (unit === "試合" || unit === "シーズン")
              ? expandCapped
                ? `${rankOf(limit! - 1)}位タイ ほか${hiddenTies}件（上限${expandedEnd}件まで表示）`
                : `${rankOf(limit! - 1)}位タイ ほか${hiddenTies}${unit}を表示`
              : `同じ順位のほか${hiddenTies}${unit}を表示`}
        </button>
      )}
    </div>
  );
  if (otherNote === null) return table;
  return (
    <>
      {table}
      <p className={`rule-change-footnote${otherNote10 !== otherNote ? " rank-other-note-all" : ""}`}>{otherNote}</p>
      {otherNote10 !== null && otherNote10 !== otherNote && <p className="rule-change-footnote rank-other-note-top10">{otherNote10}</p>}
    </>
  );
}
