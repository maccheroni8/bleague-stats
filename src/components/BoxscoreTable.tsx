import { useState } from "react";
import { isUnknownPlayerId } from "../lib/unknownPlayer";
import { addFoulCategoryCounts } from "../../shared/foulCodes";
import { filterFoulColumns } from "../lib/foulColumns";
import { foulColumnsSplit } from "../lib/ruleChange";
import { BOX_CATEGORY_TABS, type BoxCategoryKey } from "../lib/categoryLabels";
import { SeasonLink as Link } from "./SeasonLink";
import { PeriodRangeToggle } from "./PeriodRangeToggle";
import { buildPeriodRangeOptions, type PeriodRangeOption, type PeriodRangeValue } from "../lib/periodRange";
import { formatDecimal, formatPct, formatPct100, formatSigned } from "../lib/format";
import { efgPct, ftRate, orbPct, playerPpp, safeDiv, tovPartPct, tovPct, tsPct, usagePct } from "../../shared/formulas";
import { SELF_COUNT_DEFS, SELF_PCT_DEFS, selfCountsOf, selfPct, selfSplitOf, type SelfShotKind, type ShotMadeSource } from "../lib/selfScoring";
import { assistPointsByAssister } from "../../shared/assistedScoring";
import { pointsCreated } from "../../shared/playerGameRecords";
import { onCourtPeriodCount, type LineupStint, type PlayerOnCourtRatings } from "../../shared/onCourt";
import { OR_PCT_UNAVAILABLE_NOTE, computeTeamOrPct, orShare, personalOrPct } from "../lib/gameOrPct";
import { ON_COURT_SHARE_UNAVAILABLE_NOTE, computeTeamOnCourtShare, gamePlayerAstPct } from "../lib/gameOnCourtShare";
import type { PeriodOnCourtShare } from "../lib/playerSeasonBoxscore";
import type { BoxscoreRow, PlayByPlayEvent, PlayerSummary, SummaryRow, YahooTurnoverEvent } from "../../shared/types";
import { classificationGroup, splitClassificationSeason } from "../lib/classificationFilter";
import {
  astToTovRatio,
  buildPlayTypeCounts,
  buildAssistPairs,
  buildPlayerBoxscores,
  buildTeamCoachesCounts,
  buildTeamTotalCounts,
  computeIndividualRatings,
  computeTeamRatings,
  countTeamGeneratedTechnicalFouls,
  countTeamGeneratedTechnicalFoulCategories,
  countTeamTurnoversDead,
  formatAstToRatio,
  formatMinutesFromSeconds,
  sharePct,
  sumCountsList,
  type BoxscoreCounts,
  type PlayTypeCounts,
  type PlayerBoxscore,
  type TeamRatings,
} from "../lib/boxscoreAggregate";
import { statDescription } from "../lib/statDescriptions";
import { usePlayerLabel } from "../lib/playerLabel";
import { playTimeOrderIndex } from "../lib/boxscoreOrder";
import { SortTh } from "./SortTh";
import { cellSortValue, sortRowsBy, useTableSort } from "../lib/useTableSort";
import { arrangeScoringColumns, arrangeScoringInPlace, groupStartClass } from "../lib/scoringGroups";
import { ScoringGroupRow } from "./ScoringGroupRow";

export type BoxscoreTabKey = BoxCategoryKey;

// 表示名は lib/categoryLabels.ts の一元定義（SEASON_BOX_TABSと同じ配列）
export const BOXSCORE_TABS: { key: BoxscoreTabKey; label: string }[] = BOX_CATEGORY_TABS;

export interface ColumnCtx {
  /** %-share・USG%の分母に使うチーム合計（選択中の期間範囲） */
  own: BoxscoreCounts;
  ownPlayType: PlayTypeCounts;
  /** チーム合計行のみ定義される（POSS/PACE/ORtg/DRtg/NetRtg用） */
  ratings?: TeamRatings;
  /** チーム合計行のみ定義される、相手チームのDR（OR%の分母用。選択中の期間範囲） */
  oppDreb?: number;
  isPlayerRow: boolean;
  isTeamTotalRow: boolean;
  /** ショットチャートの座標（X/Y）が収録されているか（2022-23シーズン以降）。ペイント内外の列は 2026-09-26 から公式の区分で数えるため、この値を見ない */
  shotChartSupported: boolean;
  /** Yahoo!スポーツplay-by-play由来の列（LIVETOV/DEADTOV等）が算出可能か。DESIGN.md参照 */
  yahooPbpSupported: boolean;
  /** 試合の流れ（プレーバイプレーの記録）が無い試合。アシストの数が0になるので、Self 系の列は「-」にする */
  noFlow?: boolean;
}

export interface BoxscoreColumn {
  key: string;
  label: string;
  format: (c: BoxscoreCounts, ctx: ColumnCtx) => string;
  /**
   * トップ値ハイライト用の生数値。undefinedを返す（またはフィールド自体を省略する）列は
   * ハイライト対象外にする（FG/2P/3P/FT等の複合表示列、チーム単位でしか値を持たない列など）
   */
  value?: (c: BoxscoreCounts, ctx: ColumnCtx) => number | undefined;
  /** falseならTOV/BSR/Fのように値が小さいほど良い列。比較ページの仕組みと同じ規約（未指定はtrue扱い） */
  higherIsBetter?: boolean;
}

const plusMinusCol: BoxscoreColumn = {
  key: "plusminus",
  label: "+/-",
  format: (c) => (c.hasPlusMinus ? formatSigned(c.plusMinus, 0) : "-"),
  value: (c) => (c.hasPlusMinus ? c.plusMinus : undefined),
};

const TRADITIONAL_COLUMNS: BoxscoreColumn[] = [
  { key: "min", label: "MIN", format: (c) => formatMinutesFromSeconds(c.minSec), value: (c) => c.minSec },
  { key: "pts", label: "PTS", format: (c) => String(c.pts), value: (c) => c.pts },
  { key: "fgm", label: "FGM", format: (c) => String(c.pt2m + c.pt3m), value: (c) => c.pt2m + c.pt3m },
  { key: "fga", label: "FGA", format: (c) => String(c.pt2a + c.pt3a), value: (c) => c.pt2a + c.pt3a },
  {
    key: "fgpct",
    label: "FG%",
    format: (c) => formatPct(safeDiv(c.pt2m + c.pt3m, c.pt2a + c.pt3a)),
    value: (c) => safeDiv(c.pt2m + c.pt3m, c.pt2a + c.pt3a),
  },
  { key: "2pm", label: "2PM", format: (c) => String(c.pt2m), value: (c) => c.pt2m },
  { key: "2pa", label: "2PA", format: (c) => String(c.pt2a), value: (c) => c.pt2a },
  {
    key: "2ppct",
    label: "2P%",
    format: (c) => formatPct(safeDiv(c.pt2m, c.pt2a)),
    value: (c) => safeDiv(c.pt2m, c.pt2a),
  },
  { key: "3pm", label: "3PM", format: (c) => String(c.pt3m), value: (c) => c.pt3m },
  { key: "3pa", label: "3PA", format: (c) => String(c.pt3a), value: (c) => c.pt3a },
  {
    key: "3ppct",
    label: "3P%",
    format: (c) => formatPct(safeDiv(c.pt3m, c.pt3a)),
    value: (c) => safeDiv(c.pt3m, c.pt3a),
  },
  { key: "ftm", label: "FTM", format: (c) => String(c.ftm), value: (c) => c.ftm },
  { key: "fta", label: "FTA", format: (c) => String(c.fta), value: (c) => c.fta },
  {
    key: "ftpct",
    label: "FT%",
    format: (c) => formatPct(safeDiv(c.ftm, c.fta)),
    value: (c) => safeDiv(c.ftm, c.fta),
  },
  { key: "or", label: "OR", format: (c) => String(c.oreb), value: (c) => c.oreb },
  { key: "dr", label: "DR", format: (c) => String(c.dreb), value: (c) => c.dreb },
  { key: "tr", label: "TR", format: (c) => String(c.treb), value: (c) => c.treb },
  { key: "ast", label: "AST", format: (c) => String(c.ast), value: (c) => c.ast },
  { key: "tov", label: "TOV", format: (c) => String(c.tov), value: (c) => c.tov, higherIsBetter: false },
  {
    key: "asttov",
    label: "AST/TOV",
    format: (c) => formatAstToRatio(c.ast, c.tov),
    value: (c) => astToTovRatio(c.ast, c.tov),
  },
  { key: "stl", label: "STL", format: (c) => String(c.stl), value: (c) => c.stl },
  { key: "blk", label: "BLK", format: (c) => String(c.blk), value: (c) => c.blk },
  { key: "stocks", label: "STOCKS", format: (c) => String(c.stl + c.blk), value: (c) => c.stl + c.blk },
  { key: "bsr", label: "BSR", format: (c) => String(c.bson), value: (c) => c.bson, higherIsBetter: false },
  { key: "f", label: "F", format: (c) => String(c.foul), value: (c) => c.foul, higherIsBetter: false },
  // 値なし（NaN。クラッチタイムの被ファウル・EFF。設計書375章）は「-」
  { key: "fd", label: "FD", format: (c) => (Number.isNaN(c.foulon) ? "-" : String(c.foulon)), value: (c) => c.foulon },
  { key: "eff", label: "EFF", format: (c) => (Number.isNaN(c.eff) ? "-" : String(c.eff)), value: (c) => c.eff },
  plusMinusCol,
];

const ADVANCED_COLUMNS: BoxscoreColumn[] = [
  { key: "min", label: "MIN", format: (c) => formatMinutesFromSeconds(c.minSec), value: (c) => c.minSec },
  { key: "pts", label: "PTS", format: (c) => String(c.pts), value: (c) => c.pts },
  {
    key: "usg",
    label: "USG%",
    format: (c, ctx) => (ctx.isPlayerRow ? formatPct100(usagePctOf(c, ctx)) : "-"),
    value: (c, ctx) => (ctx.isPlayerRow ? usagePctOf(c, ctx) : undefined),
  },
  {
    key: "tovpct",
    label: "TOV%",
    format: (c) => formatPct100(tovPct(c.tov, c.pt2a + c.pt3a, c.fta)),
    value: (c) => tovPct(c.tov, c.pt2a + c.pt3a, c.fta),
    higherIsBetter: false,
  },
  {
    key: "efg",
    label: "eFG%",
    format: (c) => formatPct(efgPct(c.pt2m + c.pt3m, c.pt3m, c.pt2a + c.pt3a)),
    value: (c) => efgPct(c.pt2m + c.pt3m, c.pt3m, c.pt2a + c.pt3a),
  },
  {
    key: "ts",
    label: "TS%",
    format: (c) => formatPct(tsPct(c.pts, c.pt2a + c.pt3a, c.fta)),
    value: (c) => tsPct(c.pts, c.pt2a + c.pt3a, c.fta),
  },
  {
    key: "pps",
    label: "PPS",
    format: (c) => formatDecimal(safeDiv(c.pts, c.pt2a + c.pt3a), 2),
    value: (c) => safeDiv(c.pts, c.pt2a + c.pt3a),
  },
  {
    key: "poss",
    label: "POSS",
    format: (_c, ctx) => (ctx.ratings ? formatDecimal(ctx.ratings.poss, 2) : "-"),
  },
  {
    key: "pace",
    label: "PACE",
    format: (c, ctx) =>
      ctx.isTeamTotalRow
        ? ctx.ratings
          ? formatDecimal(ctx.ratings.pace, 2)
          : "-"
        : ctx.isPlayerRow && c.onCourtPace !== undefined
          ? formatDecimal(c.onCourtPace, 2)
          : "-",
    value: (c, ctx) => (ctx.isTeamTotalRow ? ctx.ratings?.pace : ctx.isPlayerRow ? c.onCourtPace : undefined),
  },
  {
    key: "ortg",
    label: "ORtg",
    format: (c, ctx) =>
      ctx.isTeamTotalRow
        ? ctx.ratings
          ? formatDecimal(ctx.ratings.offRtg, 2)
          : "-"
        : ctx.isPlayerRow && c.offRtg !== undefined
          ? formatDecimal(c.offRtg, 2)
          : "-",
    value: (c, ctx) => (ctx.isTeamTotalRow ? ctx.ratings?.offRtg : ctx.isPlayerRow ? c.offRtg : undefined),
  },
  {
    key: "drtg",
    label: "DRtg",
    format: (c, ctx) =>
      ctx.isTeamTotalRow
        ? ctx.ratings
          ? formatDecimal(ctx.ratings.defRtg, 2)
          : "-"
        : ctx.isPlayerRow && c.defRtg !== undefined
          ? formatDecimal(c.defRtg, 2)
          : "-",
    value: (c, ctx) => (ctx.isTeamTotalRow ? ctx.ratings?.defRtg : ctx.isPlayerRow ? c.defRtg : undefined),
    higherIsBetter: false,
  },
  {
    key: "netrtg",
    label: "NetRtg",
    format: (c, ctx) =>
      ctx.isTeamTotalRow
        ? ctx.ratings
          ? formatSigned(ctx.ratings.netRtg, 2)
          : "-"
        : ctx.isPlayerRow && c.netRtg !== undefined
          ? formatSigned(c.netRtg, 2)
          : "-",
    value: (c, ctx) => (ctx.isTeamTotalRow ? ctx.ratings?.netRtg : ctx.isPlayerRow ? c.netRtg : undefined),
  },
];

function usagePctOf(c: BoxscoreCounts, ctx: ColumnCtx): number {
  return usagePct(
    { fga: c.pt2a + c.pt3a, fta: c.fta, tov: c.tov, min: c.minSec / 60 },
    { fga: ctx.own.pt2a + ctx.own.pt3a, fta: ctx.own.fta, tov: ctx.own.tov, min: ctx.own.minSec / 60 },
  );
}

/**
 * 選手の行の出場中の材料（在コート基準の再集計。DESIGN.md 304章。src/lib/gameOnCourtShare.ts）。%PTS〜%FTA の分母（本人が出場中の自チームの数）と、
 * AST% の FGにつながったアシスト。保存キーの対象の BoxscoreCounts は変えず、行の値に足して渡す。無い行（出せない試合・古いデータ・この値を作らない画面）は「-」
 */
export type OnCourtShareCounts = BoxscoreCounts & { ocShare?: PeriodOnCourtShare | null };

function ocShareOf(c: BoxscoreCounts, ctx: ColumnCtx): PeriodOnCourtShare | null {
  return ctx.isPlayerRow ? ((c as OnCourtShareCounts).ocShare ?? null) : null;
}

/** 出場中の割合（選手の行だけ）。分母は出場中の自チームの数（試合全体のチーム合計ではない） */
function onCourtShareColumn(key: string, label: string, player: (c: BoxscoreCounts) => number, team: (s: PeriodOnCourtShare) => number): BoxscoreColumn {
  const v = (c: BoxscoreCounts, ctx: ColumnCtx): number | undefined => {
    const s = ocShareOf(c, ctx);
    return s ? sharePct(player(c), team(s)) : undefined;
  };
  return {
    key,
    label,
    format: (c, ctx) => {
      const x = v(c, ctx);
      return x === undefined ? "-" : formatPct100(x);
    },
    value: v,
  };
}

const MISC_COLUMNS: BoxscoreColumn[] = [
  { key: "min", label: "MIN", format: (c) => formatMinutesFromSeconds(c.minSec), value: (c) => c.minSec },
  { key: "pts", label: "PTS", format: (c) => String(c.pts), value: (c) => c.pts },
  {
    key: "pitp",
    label: "PITP",
    // 選手行のc.pt2inはPBPタグ集計による得点（shared/playTypePoints.ts）で既に正しいが、
    // チーム合計行（buildTeamTotalCounts()経由）はこの上書きを経由せずBoxscoreRowの生フィールド
    // （シュート成功本数、スケールが異なる）のままのため、PTSOFFTOと同じくSummaries由来の
    // 公式得点値（ctx.ownPlayType）を使う（DESIGN.md参照）
    format: (c, ctx) => (ctx.isTeamTotalRow ? String(ctx.ownPlayType.pt2in) : String(c.pt2in)),
    value: (c, ctx) => (ctx.isTeamTotalRow ? ctx.ownPlayType.pt2in : c.pt2in),
  },
  // ミッドレンジの2Pで決めた得点＝MID2M×2（MID2M と同じ区分・同じ「-」の扱い。DESIGN.md 467章）
  {
    key: "midpts",
    label: "MID PTS",
    format: (c, ctx) => ((ctx.isPlayerRow || ctx.isTeamTotalRow) ? String(c.nonPaint2m * 2) : "-"),
    value: (c, ctx) => ((ctx.isPlayerRow || ctx.isTeamTotalRow) ? c.nonPaint2m * 2 : undefined),
  },
  {
    key: "fbps",
    label: "FBPS",
    format: (c, ctx) => (ctx.isTeamTotalRow ? String(ctx.ownPlayType.fb) : String(c.ptfb)),
    value: (c, ctx) => (ctx.isTeamTotalRow ? ctx.ownPlayType.fb : c.ptfb),
  },
  {
    key: "2ndpts",
    label: "2ND PTS",
    format: (c, ctx) => (ctx.isTeamTotalRow ? String(ctx.ownPlayType.pt2nd) : String(c.pt2nd)),
    value: (c, ctx) => (ctx.isTeamTotalRow ? ctx.ownPlayType.pt2nd : c.pt2nd),
  },
  {
    key: "ptsofftov",
    label: "PTSOFFTO",
    format: (c, ctx) => (ctx.isTeamTotalRow ? String(ctx.ownPlayType.pft) : String(c.ptsOffTov)),
    // valueもformatと同じ分岐にする（teamTotal.ptsOffTovは常に0のため、分岐が無いと
    // チーム合計行の+/-列・ハイライト判定がPITP等と同様に誤った値になる）
    value: (c, ctx) => (ctx.isTeamTotalRow ? ctx.ownPlayType.pft : c.ptsOffTov),
  },
  { key: "dunk", label: "DUNK", format: (c) => String(c.dunks), value: (c) => c.dunks },
  { key: "and1", label: "AND1", format: (c) => String(c.basketCounts), value: (c) => c.basketCounts },
  // 低頻度なファウル2種は通常のFカラムとは別にMiscタブでのみ表示する（DUNK/AND1と異なり
  // ほぼ全選手が0になるため、ハイライト対象からは外す＝valueを持たせない）
  // 2026-27以降だけの表は、TF（合計）と新しい区分の4列を出す（filterFoulColumns。2025-26以前を含む表は従来のUFOUL・TF）
  { key: "tf1", label: "TF1", format: (c) => String(c.technicalFoulsCat1 ?? 0), higherIsBetter: false },
  { key: "tf2", label: "TF2", format: (c) => String(c.technicalFoulsCat2 ?? 0), higherIsBetter: false },
  { key: "flag", label: "FLAG", format: (c) => String(c.flagrantFouls ?? 0), higherIsBetter: false },
  { key: "disr", label: "DISR", format: (c) => String(c.disruptiveFouls ?? 0), higherIsBetter: false },
  { key: "ufoul", label: "UFOUL", format: (c) => String(c.unsportsmanlikeFouls) },
  { key: "dqfoul", label: "DQFOUL", format: (c) => String(c.disqualifyingFouls) },
  {
    key: "tf",
    label: "TF",
    format: (c) => String(c.technicalFouls),
    higherIsBetter: false,
  },
  // オフェンスファウルを犯した回数・チャージを取った回数（守備側視点。ActionCD1=23の直後に
  // ペアになるActionCD1=15〔ファウルドローン〕から相手選手を特定する。boxscoreAggregate.ts参照）
  { key: "offfoul", label: "OFF FOUL", format: (c) => String(c.offensiveFoulsCommitted), value: (c) => c.offensiveFoulsCommitted, higherIsBetter: false },
  { key: "charge", label: "CHARGE", format: (c) => String(c.chargesDrawn), value: (c) => c.chargesDrawn },
  // AST%（NBA式）。チームの行は AST / FGM。選手の行は FGにつながったアシスト ÷（出場中の自チーム FGM − 本人の FGM）（DESIGN.md 139・304章）
  {
    key: "astpct",
    label: "AST%",
    format: (c, ctx) => {
      if (ctx.isTeamTotalRow) return formatPct100(sharePct(c.ast, c.pt2m + c.pt3m));
      const v = gamePlayerAstPct(ocShareOf(c, ctx), c.pt2m + c.pt3m);
      return v === null ? "-" : formatPct100(v);
    },
    value: (c, ctx) => (ctx.isTeamTotalRow ? sharePct(c.ast, c.pt2m + c.pt3m) : (gamePlayerAstPct(ocShareOf(c, ctx), c.pt2m + c.pt3m) ?? undefined)),
  },
  // ターンオーバーのライブ/デッドボール内訳（Yahoo!スポーツplay-by-play由来、2023-24シーズン
  // 以降のみ。DESIGN.md参照）。未対応シーズン・未取得試合は「-」表示にする
  {
    key: "livetov",
    label: "LIVETOV",
    format: (c, ctx) => (ctx.yahooPbpSupported ? String(c.liveTov) : "-"),
    value: (c, ctx) => (ctx.yahooPbpSupported ? c.liveTov : undefined),
    higherIsBetter: false,
  },
  {
    key: "deadtov",
    label: "DEADTOV",
    format: (c, ctx) => (ctx.yahooPbpSupported ? String(c.deadTov) : "-"),
    value: (c, ctx) => (ctx.yahooPbpSupported ? c.deadTov : undefined),
    higherIsBetter: false,
  },
  {
    key: "livetovpct",
    label: "LIVE TOV%",
    format: (c, ctx) => (ctx.yahooPbpSupported ? formatPct100(tovPartPct(c.liveTov, c.tov, c.pt2a + c.pt3a, c.fta)) : "-"),
    value: (c, ctx) => (ctx.yahooPbpSupported ? tovPartPct(c.liveTov, c.tov, c.pt2a + c.pt3a, c.fta) : undefined),
    higherIsBetter: false,
  },
  {
    key: "deadtovpct",
    label: "DEAD TOV%",
    format: (c, ctx) => (ctx.yahooPbpSupported ? formatPct100(tovPartPct(c.deadTov, c.tov, c.pt2a + c.pt3a, c.fta)) : "-"),
    value: (c, ctx) => (ctx.yahooPbpSupported ? tovPartPct(c.deadTov, c.tov, c.pt2a + c.pt3a, c.fta) : undefined),
    higherIsBetter: false,
  },
];

function boxShotSource(c: BoxscoreCounts): ShotMadeSource {
  return { made2: c.pt2m, made3: c.pt3m, madeFt: c.ftm, ast2: c.assisted2m, ast3: c.assisted3m, astFt: c.assistedFtm };
}

function boxSelfPctColumn(key: string, label: string, kind: SelfShotKind, side: "ast" | "self"): BoxscoreColumn {
  const calc = (c: BoxscoreCounts) => {
    const sp = selfSplitOf(boxShotSource(c), kind);
    return sp.total > 0 ? selfPct(side === "ast" ? sp.ast : sp.self, sp.total) : undefined;
  };
  return {
    key,
    label,
    format: (c, ctx) => {
      const v = ctx.noFlow ? undefined : calc(c);
      return v === undefined ? "-" : formatPct100(v);
    },
    value: (c, ctx) => (ctx.noFlow ? undefined : calc(c)),
  };
}

/** 得点の割合（0〜100）。得点が0・流れの記録が無い試合のペイント内・ミッドレンジ・個人でもチーム合計でもない行は undefined */
function pointsShareValue(
  c: BoxscoreCounts,
  ctx: ColumnCtx,
  part: (c: BoxscoreCounts, ctx: ColumnCtx) => number,
  needsFlow: boolean,
): number | undefined {
  if (!(ctx.isPlayerRow || ctx.isTeamTotalRow) || c.pts <= 0) return undefined;
  if (needsFlow && ctx.noFlow) return undefined;
  return (100 * part(c, ctx)) / c.pts;
}

const SCORING_COLUMNS: BoxscoreColumn[] = [
  { key: "min", label: "MIN", format: (c) => formatMinutesFromSeconds(c.minSec), value: (c) => c.minSec },
  { key: "pts", label: "PTS", format: (c) => String(c.pts), value: (c) => c.pts },
  onCourtShareColumn("pctpts", "%PTS", (c) => c.pts, (t) => t.pts),
  onCourtShareColumn("pctfgm", "%FGM", (c) => c.pt2m + c.pt3m, (t) => t.fgm),
  onCourtShareColumn("pctfga", "%FGA", (c) => c.pt2a + c.pt3a, (t) => t.fga),
  onCourtShareColumn("pct3pm", "%3PM", (c) => c.pt3m, (t) => t.tpm),
  onCourtShareColumn("pct3pa", "%3PA", (c) => c.pt3a, (t) => t.tpa),
  onCourtShareColumn("pct2pm", "%2PM", (c) => c.pt2m, (t) => t.fgm - t.tpm),
  onCourtShareColumn("pct2pa", "%2PA", (c) => c.pt2a, (t) => t.fga - t.tpa),
  onCourtShareColumn("pctftm", "%FTM", (c) => c.ftm, (t) => t.ftm),
  onCourtShareColumn("pctfta", "%FTA", (c) => c.fta, (t) => t.fta),
  // 得点の割合（ペイント内・ミッドレンジ・3P・FT・2P。チームの Scoring の先頭と同じ並び。DESIGN.md 468章）。試合の流れの記録が無い試合（1810）のペイント内・ミッドレンジは「-」
  ...(
    [
      ["pitppct", "%PTSPITP", (c: BoxscoreCounts, ctx: ColumnCtx) => (ctx.isTeamTotalRow ? ctx.ownPlayType.pt2in : c.pt2in), true],
      ["midptspct", "%PTSMID", (c: BoxscoreCounts) => c.nonPaint2m * 2, true],
      ["pct3p", "%PTS3P", (c: BoxscoreCounts) => c.pt3m * 3, false],
      ["pctft", "%PTSFT", (c: BoxscoreCounts) => c.ftm, false],
      ["pct2p", "%PTS2P", (c: BoxscoreCounts) => c.pt2m * 2, false],
    ] as const
  ).map(
    ([key, label, part, needsFlow]): BoxscoreColumn => ({
      key,
      label,
      format: (c, ctx) => {
        const v = pointsShareValue(c, ctx, part, needsFlow);
        return v === undefined ? "-" : formatPct100(v);
      },
      value: (c, ctx) => pointsShareValue(c, ctx, part, needsFlow),
    }),
  ),

  // アシストからの得点（得点者視点。shared/assistedScoring.ts参照）。FTAST含め
  // PlayByPlays配列内の構造的な隣接パターンから求めた「被アシスト」内訳
  { key: "ast2m", label: "AST2PM", format: (c) => String(c.assisted2m), value: (c) => c.assisted2m },
  { key: "ast3m", label: "AST3PM", format: (c) => String(c.assisted3m), value: (c) => c.assisted3m },
  { key: "astftm", label: "ASTFTM", format: (c) => String(c.assistedFtm), value: (c) => c.assistedFtm },
  ...SELF_COUNT_DEFS.map(
    (d): BoxscoreColumn => ({
      key: d.key,
      label: d.label,
      format: (c, ctx) => (ctx.noFlow ? "-" : String(d.pick(selfCountsOf(boxShotSource(c))))),
      value: (c, ctx) => (ctx.noFlow ? undefined : d.pick(selfCountsOf(boxShotSource(c)))),
    }),
  ),
  ...SELF_PCT_DEFS.flatMap((d): BoxscoreColumn[] => [
    boxSelfPctColumn(d.astKey, d.astLabel, d.kind, "ast"),
    boxSelfPctColumn(d.selfKey, d.selfLabel, d.kind, "self"),
  ]),
  {
    key: "pctptsasted",
    label: "%PTSAST",
    format: (c) =>
      formatPct100(sharePct(c.assisted2m * 2 + c.assisted3m * 3 + c.assistedFtm, c.pts)),
    value: (c) => sharePct(c.assisted2m * 2 + c.assisted3m * 3 + c.assistedFtm, c.pts),
  },
  boxSelfPctColumn("pctptsself", "%PTSSELF", "pts", "self"),
  // ペイント内外の2P内訳（PAINT2M〜MID2%）は、プレーバイプレーの公式の区分で数える（全シーズン。DESIGN.md 155章）
  {
    key: "paint2m",
    label: "PAINT2M",
    format: (c, ctx) => ((ctx.isPlayerRow || ctx.isTeamTotalRow) ? String(c.paint2m) : "-"),
    value: (c, ctx) => ((ctx.isPlayerRow || ctx.isTeamTotalRow) ? c.paint2m : undefined),
  },
  {
    key: "paint2a",
    label: "PAINT2A",
    format: (c, ctx) => ((ctx.isPlayerRow || ctx.isTeamTotalRow) ? String(c.paint2a) : "-"),
    value: (c, ctx) => ((ctx.isPlayerRow || ctx.isTeamTotalRow) ? c.paint2a : undefined),
  },
  {
    key: "paint2pct",
    label: "PAINT2%",
    format: (c, ctx) =>
      (ctx.isPlayerRow || ctx.isTeamTotalRow) ? formatPct(safeDiv(c.paint2m, c.paint2a)) : "-",
    value: (c, ctx) => ((ctx.isPlayerRow || ctx.isTeamTotalRow) ? safeDiv(c.paint2m, c.paint2a) : undefined),
  },
  {
    key: "mid2m",
    label: "MID2M",
    format: (c, ctx) => ((ctx.isPlayerRow || ctx.isTeamTotalRow) ? String(c.nonPaint2m) : "-"),
    value: (c, ctx) => ((ctx.isPlayerRow || ctx.isTeamTotalRow) ? c.nonPaint2m : undefined),
  },
  {
    key: "mid2a",
    label: "MID2A",
    format: (c, ctx) => ((ctx.isPlayerRow || ctx.isTeamTotalRow) ? String(c.nonPaint2a) : "-"),
    value: (c, ctx) => ((ctx.isPlayerRow || ctx.isTeamTotalRow) ? c.nonPaint2a : undefined),
  },
  {
    key: "mid2pct",
    label: "MID2%",
    format: (c, ctx) =>
      (ctx.isPlayerRow || ctx.isTeamTotalRow) ? formatPct(safeDiv(c.nonPaint2m, c.nonPaint2a)) : "-",
    value: (c, ctx) =>
      (ctx.isPlayerRow || ctx.isTeamTotalRow) ? safeDiv(c.nonPaint2m, c.nonPaint2a) : undefined,
  },
];

// Scoring の並びとまとまり（DESIGN.md 539章）
arrangeScoringInPlace(SCORING_COLUMNS, "player");

const ALL_COLUMNS_BY_TAB: Record<BoxscoreTabKey, BoxscoreColumn[]> = {
  traditional: TRADITIONAL_COLUMNS,
  advanced: ADVANCED_COLUMNS,
  misc: MISC_COLUMNS,
  scoring: SCORING_COLUMNS,
};

/** ファウルの列が従来のUFOUL・TF（新旧の合計）の列定義。2025-26以前を含む表はこちら */
export const COLUMNS_BY_TAB: Record<BoxscoreTabKey, BoxscoreColumn[]> = {
  traditional: TRADITIONAL_COLUMNS,
  advanced: ADVANCED_COLUMNS,
  misc: filterFoulColumns(MISC_COLUMNS, false),
  scoring: SCORING_COLUMNS,
};

/** タブの列。foulSplit=true（表がすべて2026-27以降のシーズン）のとき、Miscのファウルの列はUFOUL・TFではなくTF・TF1・TF2・FLAG・DISRにする */
export function boxscoreColumnsFor(tab: BoxscoreTabKey, foulSplit: boolean): BoxscoreColumn[] {
  return foulSplit ? filterFoulColumns(ALL_COLUMNS_BY_TAB[tab], true) : COLUMNS_BY_TAB[tab];
}

/** 試合詳細だけが選手の行に付ける個人 OR%（0〜100。出せない行は null）。保存キーの対象の BoxscoreCounts は変えず、この画面の中だけで足す */
type GameBoxscoreCounts = OnCourtShareCounts & { orPct?: number | null; assistPoints?: number | null };

/**
 * 試合詳細のアドバンスドだけに足す OR%。チームの行＝OR ÷（OR＋相手のDR）、選手の行＝本人の OR ÷（本人が出場中の自チーム OR＋出場中の相手 DR。
 * `lib/gameOrPct.ts`）。出せない選手・試合は「-」。列定義の一覧（COLUMNS_BY_TAB）には入れない（個人詳細・チーム詳細など、この値を持たない画面で
 * 常に「-」の列になるため）
 */
const OR_PCT_COLUMN: BoxscoreColumn = {
  key: "orpct",
  label: "OR%",
  format: (c, ctx) => {
    if (ctx.isTeamTotalRow) return ctx.oppDreb !== undefined ? formatPct100(orbPct(c.oreb, ctx.oppDreb)) : "-";
    const v = ctx.isPlayerRow ? (c as GameBoxscoreCounts).orPct : null;
    return v == null ? "-" : formatPct100(v);
  },
  value: (c, ctx) => (ctx.isTeamTotalRow ? undefined : ctx.isPlayerRow ? ((c as GameBoxscoreCounts).orPct ?? undefined) : undefined),
};

/**
 * 試合詳細だけに足す PC（ポイントクリエイト）＝本人の得点＋本人のアシストから生まれた得点（共通の関数 pointsCreated。DESIGN.md 333章）。
 * 選手の行だけ。プレーバイプレーが無い試合（assistPoints が null）、チーム・内訳集計の行は「-」。選んだ期間（Q別・前後半）の値
 */
const PC_BOX_COLUMN: BoxscoreColumn = {
  key: "pc",
  label: "PC",
  format: (c, ctx) => {
    const v = ctx.isPlayerRow ? pointsCreated({ pts: c.pts, assistPoints: (c as GameBoxscoreCounts).assistPoints ?? undefined }) : undefined;
    return v === undefined ? "-" : String(v);
  },
  value: (c, ctx) => (ctx.isPlayerRow ? pointsCreated({ pts: c.pts, assistPoints: (c as GameBoxscoreCounts).assistPoints ?? undefined }) : undefined),
};

/** 個人の PPP（共通の関数 playerPpp。DESIGN.md 334章）。選手・チーム・内訳集計の行とも、その行の合計から。分母が0なら「-」 */
const PPP_BOX_COLUMN: BoxscoreColumn = {
  key: "ppp",
  label: "PPP",
  format: (c) => {
    const v = playerPpp(c.pts, c.pt2a + c.pt3a, c.fta, c.tov);
    return v === undefined ? "-" : formatDecimal(v, 2);
  },
  value: (c) => playerPpp(c.pts, c.pt2a + c.pt3a, c.fta, c.tov),
};

/** Scoring に PC を足す。ショットゾーンのまとまりの右端（全選手スタッツの Scoring と同じ並び）。試合詳細・個人詳細の試合ログで共通 */
export function withPcColumn(cols: BoxscoreColumn[]): BoxscoreColumn[] {
  const a = cols.findIndex((c) => c.key === "pctptsself");
  const added = a < 0 ? [...cols, PC_BOX_COLUMN] : [...cols.slice(0, a + 1), PC_BOX_COLUMN, ...cols.slice(a + 1)];
  return arrangeScoringColumns(added, "player");
}

/** Advanced に PPP を足す。FTR と PPS の間（339章。全選手スタッツの Advanced と同じ並び）。試合詳細・個人詳細の試合ログで共通 */
export function withPppBoxColumn(cols: BoxscoreColumn[]): BoxscoreColumn[] {
  const w = cols.findIndex((c) => c.key === "pps");
  return w < 0 ? [...cols, PPP_BOX_COLUMN] : [...cols.slice(0, w), PPP_BOX_COLUMN, ...cols.slice(w)];
}

/** 個人詳細の試合ログの列（試合詳細と同じ PC・PPP を足す。OR% は選手の試合ログには出さない） */
export function gameLogBoxColumnsFor(tab: BoxscoreTabKey, foulSplit: boolean): BoxscoreColumn[] {
  const cols = boxscoreColumnsFor(tab, foulSplit);
  return tab === "scoring" ? withPcColumn(cols) : tab === "advanced" ? withPppBoxColumn(cols) : cols;
}

/**
 * 内訳集計（スタメン・ベンチ・登録区分）の %OR＝グループの OR ÷ チームの OR（チームに付いた OR も分母に含む）。個人の OR% とは別の項目。
 * 手入力のボックススコア（チームリバウンドが記録にない試合）は、分母が正しくないので「-」
 */
export function orShareColumn(noTeamRebounds: boolean): BoxscoreColumn {
  return {
    key: "orshare",
    label: "%OR",
    format: (c, ctx) => {
      if (noTeamRebounds) return "-";
      const v = orShare(c.oreb, ctx.own.oreb);
      return v === null ? "-" : formatPct100(v);
    },
  };
}

/**
 * 内訳集計（スタメン・ベンチ・登録区分）の %USG＝グループの（FGA＋0.44×FTA＋TOV）÷ チーム全体の同じ値、%AST＝グループの AST ÷ チームの AST。
 * 個人の USG%・AST% とは別の項目（チーム全体に占める割合。%OR と同じ考え方。DESIGN.md 304章）。チーム合計の行は100%
 */
/** 内訳集計の列（個人の OR%・USG%・AST% を、グループの %OR・%USG・%AST に差し替える） */
export function boxSummaryColumns(columns: BoxscoreColumn[], manualBoxscore: boolean): BoxscoreColumn[] {
  return columns.map((col) =>
    col.key === "orpct" ? orShareColumn(manualBoxscore) : col.key === "usg" ? usageShareColumn() : col.key === "astpct" ? astShareColumn() : col,
  );
}

function usageShareColumn(): BoxscoreColumn {
  const use = (c: BoxscoreCounts) => c.pt2a + c.pt3a + 0.44 * c.fta + c.tov;
  return {
    key: "usgshare",
    label: "%USG",
    format: (c, ctx) => {
      const d = use(ctx.own);
      return d > 0 ? formatPct100(sharePct(use(c), d)) : "-";
    },
  };
}
function astShareColumn(): BoxscoreColumn {
  return {
    key: "astshare",
    label: "%AST",
    format: (c, ctx) => (ctx.own.ast > 0 ? formatPct100(sharePct(c.ast, ctx.own.ast)) : "-"),
  };
}

export const FTR_BOX_COLUMN: BoxscoreColumn = {
  key: "ftr",
  label: "FTR",
  format: (c) => (c.pt2a + c.pt3a > 0 ? formatPct(ftRate(c.fta, c.pt2a + c.pt3a)) : "-"),
  value: (c) => (c.pt2a + c.pt3a > 0 ? ftRate(c.fta, c.pt2a + c.pt3a) : undefined),
};

/** 試合詳細のボックススコアの列。アドバンスドは TOV% の右に OR%、TS% の右に FTR を足す */
export function gameDetailColumnsFor(tab: BoxscoreTabKey, foulSplit: boolean): BoxscoreColumn[] {
  const cols = boxscoreColumnsFor(tab, foulSplit);
  if (tab === "scoring") return withPcColumn(cols);
  if (tab !== "advanced") return cols;
  const withOr = (() => {
    const i = cols.findIndex((c) => c.key === "tovpct");
    return i < 0 ? cols : [...cols.slice(0, i + 1), OR_PCT_COLUMN, ...cols.slice(i + 1)];
  })();
  // TS% の右に FTR。選手・チーム・内訳集計の行とも、その行の合計の FTA ÷ 合計の FGA（FGA が 0 なら「-」）
  const t = withOr.findIndex((c) => c.key === "ts");
  const withFtr = t < 0 ? withOr : [...withOr.slice(0, t + 1), FTR_BOX_COLUMN, ...withOr.slice(t + 1)];
  return withPppBoxColumn(withFtr);
}

interface BoxscoreTableProps {
  homeTeamName: string;
  awayTeamName: string;
  homeRows: BoxscoreRow[];
  awayRows: BoxscoreRow[];
  summaries: SummaryRow[];
  playByPlays: PlayByPlayEvent[];
  /** Yahoo!スポーツplay-by-play由来のターンオーバーイベント（両チーム分。未対応/未取得なら空配列） */
  yahooTurnovers: YahooTurnoverEvent[];
  yahooPbpSupported: boolean;
  periods: number;
  classificationById: Map<string, PlayerSummary["classification"]>;
  /** ペイント内外2P内訳（スコアリングタブ）の元になるX/Y/AreaCDが収録されているか。2022-23シーズン以降のみ */
  shotChartSupported: boolean;
  /** 個人単位の在コート中OFFRTG/DEFRTG/NETRTG/PACE（shared/onCourt.ts）。shotChartSupportedがfalseなら空 */
  onCourtRatings: Record<string, PlayerOnCourtRatings>;
  homeColor?: string;
  awayColor?: string;
  /** 試合のシーズン。2026-27以降なら、Miscのファウルの列をTF・TF1・TF2・FLAG・DISRにする。未指定なら従来のUFOUL・TF */
  season?: string;
  /**
   * カテゴリタブを外部（呼び出し側）から制御する場合に指定する（試合詳細ページが
   * 「シューティング」を5つ目のカテゴリとして同じタブバーに統合するために使う。DESIGN.md参照）。
   * 未指定なら従来通りコンポーネント内部のstateでタブを管理する
   */
  activeTab?: BoxscoreTabKey;
  onTabChange?: (tab: BoxscoreTabKey) => void;
  /** trueならコンポーネント内蔵のカテゴリタブバーを描画しない（呼び出し側が統合タブバーを持つ場合） */
  hideTabBar?: boolean;
  /**
   * Q別/前後半の選択を外部（呼び出し側）から制御する場合に指定する（試合詳細ページが見出しの
   * 「選択中の条件」に反映するため。DESIGN.md 99章）。未指定なら従来通りコンポーネント内部のstate
   */
  periodRange?: PeriodRangeValue;
  onPeriodRangeChange?: (value: PeriodRangeValue) => void;
  /** 在コートの復元の区間（個人 OR% の分母。プレーバイプレーが無い試合は空） */
  lineupStints?: LineupStint[];
  /** 公式の値の無いシーズン（2016-17〜2021-22）の、復元の Q別 +/-（チーム → 選手 → ピリオド → +/-。出せないチームは無し。lib/playerSeasonBoxscore.ts） */
  reconstructedPlusMinus?: Map<string, Map<string, Map<number, number>>>;
  /** 手入力のボックススコア（チームリバウンドが記録にない試合）。内訳集計の %OR は「-」にする */
  manualBoxscore?: boolean;
}

export function BoxscoreTable({
  homeTeamName,
  awayTeamName,
  homeRows,
  awayRows,
  summaries,
  playByPlays,
  yahooTurnovers,
  yahooPbpSupported,
  periods,
  classificationById,
  shotChartSupported,
  onCourtRatings,
  homeColor,
  awayColor,
  season,
  activeTab: controlledActiveTab,
  onTabChange,
  hideTabBar,
  periodRange: controlledPeriodRange,
  onPeriodRangeChange,
  lineupStints = [],
  reconstructedPlusMinus,
  manualBoxscore = false,
}: BoxscoreTableProps) {
  // 登録区分の記録のあるシーズン（388章から全シーズン）の試合は、登録区分の内訳で外国籍・帰化・アジア特別枠を分ける（classificationById はその試合の日の区分。DESIGN.md 298章）
  const classificationSplit = !!season && splitClassificationSeason(season);
  const [internalActiveTab, setInternalActiveTab] = useState<BoxscoreTabKey>("traditional");
  const [internalPeriodRange, setInternalPeriodRange] = useState<PeriodRangeValue>("all");
  const periodRange = controlledPeriodRange ?? internalPeriodRange;
  const setPeriodRange = onPeriodRangeChange ?? setInternalPeriodRange;

  const activeTab = controlledActiveTab ?? internalActiveTab;
  const setActiveTab = onTabChange ?? setInternalActiveTab;

  const periodOptions = buildPeriodRangeOptions(periods);
  const selectedOption = periodOptions.find((o) => o.value === periodRange);
  const columns = gameDetailColumnsFor(activeTab, foulColumnsSplit(season ? [season] : []));

  return (
    <>
      <div className="boxscore-controls">
        {!hideTabBar && (
          <div className="mode-toggle boxscore-category-tabs">
            {BOXSCORE_TABS.map((tab) => (
              <button key={tab.key} className={tab.key === activeTab ? "active" : ""} onClick={() => setActiveTab(tab.key)}>
                {tab.label}
              </button>
            ))}
          </div>
        )}
        <PeriodRangeToggle options={periodOptions} value={periodRange} onChange={setPeriodRange} />
      </div>
      <BoxscoreTeamPanel
        teamName={homeTeamName}
        ownRows={homeRows}
        oppRows={awayRows}
        side="home"
        summaries={summaries}
        playByPlays={playByPlays}
        yahooTurnovers={yahooTurnovers}
        yahooPbpSupported={yahooPbpSupported}
        periodOption={selectedOption}
        columns={columns}
        classificationById={classificationById}
        classificationSplit={classificationSplit}
        shotChartSupported={shotChartSupported}
        onCourtRatings={onCourtRatings}
        accentColor={homeColor}
        showStatBadges={activeTab === "traditional"}
        wideScrollable={activeTab !== "traditional"}
        lineupStints={lineupStints}
        totalPeriods={onCourtPeriodCount("", periods, playByPlays)}
        reconstructedPlusMinus={reconstructedPlusMinus}
        manualBoxscore={manualBoxscore}
      />
      <BoxscoreTeamPanel
        teamName={awayTeamName}
        ownRows={awayRows}
        oppRows={homeRows}
        side="away"
        summaries={summaries}
        playByPlays={playByPlays}
        yahooTurnovers={yahooTurnovers}
        yahooPbpSupported={yahooPbpSupported}
        periodOption={selectedOption}
        columns={columns}
        classificationById={classificationById}
        classificationSplit={classificationSplit}
        shotChartSupported={shotChartSupported}
        onCourtRatings={onCourtRatings}
        accentColor={awayColor}
        showStatBadges={activeTab === "traditional"}
        wideScrollable={activeTab !== "traditional"}
        lineupStints={lineupStints}
        totalPeriods={onCourtPeriodCount("", periods, playByPlays)}
        reconstructedPlusMinus={reconstructedPlusMinus}
        manualBoxscore={manualBoxscore}
      />
    </>
  );
}

/** トップ値ハイライト対象の各列について、DNPを除く選手の中でのベスト値を求める（比較ページのcompare-bestと同じ規約） */
function computeBestByColumn(
  players: PlayerBoxscore[],
  columns: BoxscoreColumn[],
  ctx: ColumnCtx,
): Map<string, number> {
  const candidates = players.filter((p) => !p.dnp);
  const best = new Map<string, number>();
  for (const col of columns) {
    if (!col.value) continue;
    const values = candidates
      .map((p) => col.value!(p.counts, ctx))
      .filter((v): v is number => v !== undefined);
    if (values.length < 2) continue;
    best.set(col.key, col.higherIsBetter === false ? Math.min(...values) : Math.max(...values));
  }
  return best;
}

/** この集計セクションでは+/-が意味を持たないため、常に「-」表示になるよう強制する */
function withoutPlusMinus(counts: BoxscoreCounts): BoxscoreCounts {
  return { ...counts, hasPlusMinus: false };
}

/**
 * 1チーム分のボックススコアの材料（選手の行・チーム合計・TEAM/COACHES・各種の集計）。画面の表と、試合詳細の md で同じ値を使うため、
 * 表の部品から切り出した（式は変えていない）
 */
export function buildBoxscoreTeamData({
  ownRows,
  oppRows,
  side,
  summaries,
  playByPlays,
  yahooTurnovers,
  periodOption,
  columns,
  onCourtRatings,
  lineupStints,
  totalPeriods,
  reconstructedPlusMinus,
}: {
  ownRows: BoxscoreRow[];
  oppRows: BoxscoreRow[];
  side: "home" | "away";
  summaries: SummaryRow[];
  playByPlays: PlayByPlayEvent[];
  yahooTurnovers: YahooTurnoverEvent[];
  periodOption: PeriodRangeOption | undefined;
  columns: BoxscoreColumn[];
  onCourtRatings: Record<string, PlayerOnCourtRatings>;
  lineupStints: LineupStint[];
  totalPeriods: number;
  reconstructedPlusMinus?: Map<string, Map<string, Map<number, number>>>;
}) {
  let teamTotal = buildTeamTotalCounts(ownRows, periodOption);
  const oppTeamTotal = buildTeamTotalCounts(oppRows, periodOption);
  const coaches = buildTeamCoachesCounts(ownRows, periodOption, playByPlays);
  const playType = buildPlayTypeCounts(summaries, side, periodOption);
  const ratings = computeTeamRatings(teamTotal, oppTeamTotal);
  // 個人 OR%（アドバンスド）。分母は在コートの復元の区間の数え上げ。出せない試合・チームは理由を表の下に出す（lib/gameOrPct.ts）
  const showOrPct = columns.some((c) => c.key === "orpct");
  const teamOrPct = showOrPct
    ? computeTeamOrPct({
        lineupStints,
        teamId: ownRows[0]?.TeamID ?? "",
        opponentTeamId: oppRows[0]?.TeamID ?? "",
        boxOr: buildTeamTotalCounts(ownRows, undefined).oreb,
        boxOpponentDr: buildTeamTotalCounts(oppRows, undefined).dreb,
        periods: periodOption?.periods ?? null,
      })
    : null;

  // 選手の出場中の割合（%PTS〜%FTA）・AST%。分母は在コートの復元の区間（lib/gameOnCourtShare.ts）。出せない試合・チームは理由を表の下に出す
  const showOnCourtShare = columns.some((c) => c.key === "pctpts" || c.key === "astpct");
  const teamOnCourtShare = showOnCourtShare
    ? computeTeamOnCourtShare({
        lineupStints,
        playByPlays,
        teamId: ownRows[0]?.TeamID ?? "",
        opponentTeamId: oppRows[0]?.TeamID ?? "",
        ownRows,
        opponentRows: oppRows,
        ownScore: buildTeamTotalCounts(ownRows, undefined).pts,
        opponentScore: buildTeamTotalCounts(oppRows, undefined).pts,
        totalPeriods,
        periods: periodOption?.periods ?? null,
      })
    : null;

  // 個人PACEは試合全体（periods===null）選択時のみマージする。PlayByPlaysのポゼッション区切り
  // 検出（shared/onCourt.ts）に依存するため、Q別・前後半選択時に「試合全体固定」の値が出ると
  // 誤解を招く（他のペイント内外2P等と同じくundefinedのままにし「-」表示にする）。
  // 一方、個人ORtg/DRtg/NetRtg（Dean Oliver方式）は選択中の期間範囲のBoxscoreCountsのみで
  // 計算できるため、期間範囲を問わず常にマージする
  const showOnCourtPace = periodOption === undefined || periodOption.periods === null;
  // 選手の並びは、出場交代と同じ（スタメン上固定・出場時間の長い順・出場なしは末尾。src/lib/boxscoreOrder.ts）。
  // Q別・前後半を選んでも、試合全体の出場時間の順のまま変えない
  const orderIndex = playTimeOrderIndex(ownRows);
  // PC の材料: 選んだ期間の、本人のアシストから生まれた得点。プレーバイプレーが無い試合は null（「-」）
  const assistPointsOf = playByPlays.length > 0 ? assistPointsByAssister(buildAssistPairs(playByPlays, periodOption)) : null;
  const players = buildPlayerBoxscores(ownRows, periodOption, playByPlays, yahooTurnovers)
    .map((p) => {
      const { offRtg, defRtg, netRtg } = computeIndividualRatings(p.counts, teamTotal, oppTeamTotal, ratings.poss);
      const onCourtPace = showOnCourtPace ? onCourtRatings[p.playerId]?.pace : undefined;
      const orPct = teamOrPct?.available ? personalOrPct(p.counts.oreb, teamOrPct.byPlayer.get(p.playerId)) : null;
      const ocShare = teamOnCourtShare?.available ? (teamOnCourtShare.byPlayer.get(p.playerId) ?? null) : null;
      // 公式の +/- が無いシーズンは、復元の値（選んだ期間の合計。出せないチームは「-」のまま。DESIGN.md 304章）
      const reconPm = p.counts.hasPlusMinus ? undefined : reconstructedPlusMinus?.get(ownRows[0]?.TeamID ?? "")?.get(p.playerId);
      const pmOverride =
        reconPm && !p.dnp
          ? { plusMinus: [...reconPm].reduce((a, [period, v]) => a + (periodOption?.periods == null || periodOption.periods.includes(period) ? v : 0), 0), hasPlusMinus: true }
          : {};
      const counts: GameBoxscoreCounts = { ...p.counts, ...pmOverride, offRtg, defRtg, netRtg, onCourtPace, orPct, ocShare, assistPoints: assistPointsOf ? (assistPointsOf.get(p.playerId) ?? 0) : null };
      return { ...p, counts };
    })
    .sort((a, b) => (orderIndex.get(a.playerId) ?? 0) - (orderIndex.get(b.playerId) ?? 0));

  // F4（ダンク数・バスケットカウント・アンスポーツマンファウル・ディスクォリファイングファウル）は
  // BoxscoreRowに個人単位のフィールドが無く、buildTeamTotalCounts()（Category=3行ベース）では
  // 常に0のままなので、選手ごとの集計値を合算してチーム合計行に反映する
  const miscTeamTotals = sumCountsList(players.map((p) => p.counts));
  teamTotal = {
    ...teamTotal,
    dunks: miscTeamTotals.dunks,
    basketCounts: miscTeamTotals.basketCounts,
    unsportsmanlikeFouls: miscTeamTotals.unsportsmanlikeFouls,
    disqualifyingFouls: miscTeamTotals.disqualifyingFouls,
    offensiveFoulsCommitted: miscTeamTotals.offensiveFoulsCommitted,
    chargesDrawn: miscTeamTotals.chargesDrawn,
    assisted2m: miscTeamTotals.assisted2m,
    assisted3m: miscTeamTotals.assisted3m,
    assistedFtm: miscTeamTotals.assistedFtm,
    // LIVETOV/DEADTOVも同様。個人に紐付かないチームのターンオーバー（24秒等。すべてデッド）は
    // 選手の合算には含まれないため、チーム合計行のDEADTOVにだけ足す（DESIGN.md 210章）
    liveTov: miscTeamTotals.liveTov,
    deadTov: miscTeamTotals.deadTov + countTeamTurnoversDead(yahooTurnovers, ownRows[0]?.TeamID ?? null, periodOption),
    // ペイント内外2P分割（PAINT2M等）も同様、選手ごとの値を合算してチーム合計行に反映する
    paint2m: miscTeamTotals.paint2m,
    paint2a: miscTeamTotals.paint2a,
    nonPaint2m: miscTeamTotals.nonPaint2m,
    nonPaint2a: miscTeamTotals.nonPaint2a,
    // テクニカルファウル数は選手個人分（miscTeamTotals、ActionCD1=24の合算）＋HC/ベンチ分
    // （ActionCD1=20/21、選手に紐付かないためplayers側の合算には含まれない）の合計がチーム全体の
    // 正しい値になる（DESIGN.md 2-2章参照）
    technicalFouls:
      miscTeamTotals.technicalFouls + countTeamGeneratedTechnicalFouls(playByPlays, ownRows[0]?.TeamID ?? null, periodOption),
    // 新しい区分（TF1・TF2・FLAG・DISR）も同じ。TF1・TF2は、HC/ベンチの分（文言に区分があるもの）も足す
    ...addFoulCategoryCounts(
      miscTeamTotals,
      countTeamGeneratedTechnicalFoulCategories(playByPlays, ownRows[0]?.TeamID ?? null, periodOption),
    ),
  };

  const starters = players.filter((p) => p.startingFlg === 1);
  const bench = players.filter((p) => p.startingFlg !== 1);
  return { teamTotal, oppTeamTotal, coaches, playType, ratings, teamOrPct, teamOnCourtShare, players, starters, bench };
}

function BoxscoreTeamPanel({
  teamName,
  ownRows,
  oppRows,
  side,
  summaries,
  playByPlays,
  yahooTurnovers,
  yahooPbpSupported,
  periodOption,
  columns,
  classificationById,
  classificationSplit,
  shotChartSupported,
  onCourtRatings,
  accentColor,
  showStatBadges,
  wideScrollable,
  lineupStints,
  totalPeriods,
  reconstructedPlusMinus,
  manualBoxscore,
}: {
  teamName: string;
  ownRows: BoxscoreRow[];
  oppRows: BoxscoreRow[];
  side: "home" | "away";
  summaries: SummaryRow[];
  playByPlays: PlayByPlayEvent[];
  yahooTurnovers: YahooTurnoverEvent[];
  yahooPbpSupported: boolean;
  periodOption: PeriodRangeOption | undefined;
  columns: BoxscoreColumn[];
  classificationById: Map<string, PlayerSummary["classification"]>;
  /** 外国籍・帰化・アジア特別枠を分けて出すか（記録のあるシーズンの試合。classificationById はその試合の日の区分） */
  classificationSplit: boolean;
  shotChartSupported: boolean;
  onCourtRatings: Record<string, PlayerOnCourtRatings>;
  accentColor?: string;
  /** ダブルダブル/トリプルダブルバッジをトラディショナルタブでのみ表示する */
  showStatBadges: boolean;
  /**
   * trueの場合、列幅を圧縮せず自然な幅のままPC表示でも横スクロールさせる
   * （トラディショナル以外のカテゴリタブ向け。DESIGN.md参照）
   */
  wideScrollable: boolean;
  lineupStints: LineupStint[];
  /** 在コートの復元のピリオド数（延長を含む） */
  totalPeriods: number;
  reconstructedPlusMinus?: Map<string, Map<string, Map<number, number>>>;
  manualBoxscore: boolean;
}) {
  const tableClassName = wideScrollable ? "boxscore-table boxscore-table-wide" : "boxscore-table";
  // 選手の行の並び（スタメン・ベンチの中だけで並べ替える。チーム合計などの行は下に残す）
  const table = useTableSort();
  const { teamTotal, oppTeamTotal, coaches, playType, ratings, teamOrPct, teamOnCourtShare, players, starters, bench } = buildBoxscoreTeamData({
    ownRows,
    oppRows,
    side,
    summaries,
    playByPlays,
    yahooTurnovers,
    periodOption,
    columns,
    onCourtRatings,
    lineupStints,
    totalPeriods,
    reconstructedPlusMinus,
  });
  // 登録区分の内訳は全シーズン「日本人」「外国籍・帰化・アジア」の2行（その試合の日の区分で分け、DESIGN.md 298章・305章・388章）
  const classGroups: { label: string; players: typeof players }[] = [
    { label: "日本人選手合計", players: players.filter((p) => classificationGroup(classificationById.get(p.playerId)) === "日本人") },
    { label: "外国籍・帰化・アジア合計", players: players.filter((p) => classificationGroup(classificationById.get(p.playerId)) === "外国籍・帰化・アジア") },
  ];
  const unclassifiedPlayedCount = players.filter((p) => !p.dnp && classificationById.get(p.playerId) === undefined).length;
  const classificationNote =
    (classificationSplit ? "※試合の日の登録区分（日本人は見做し日本人を含む）" : "※現在の登録情報に基づく参考値") +
    (unclassifiedPlayedCount > 0 ? `／${unclassifiedPlayedCount}名分のデータ欠落あり` : "");

  const playerCtx: ColumnCtx = {
    own: teamTotal,
    ownPlayType: playType,
    isPlayerRow: true,
    isTeamTotalRow: false,
    shotChartSupported,
    yahooPbpSupported,
    noFlow: manualBoxscore,
  };
  const nonPlayerCtx: ColumnCtx = {
    own: teamTotal,
    ownPlayType: playType,
    isPlayerRow: false,
    isTeamTotalRow: false,
    shotChartSupported,
    yahooPbpSupported,
    noFlow: manualBoxscore,
  };
  const teamTotalCtx: ColumnCtx = {
    own: teamTotal,
    ownPlayType: playType,
    ratings,
    oppDreb: oppTeamTotal.dreb,
    isPlayerRow: false,
    isTeamTotalRow: true,
    shotChartSupported,
    yahooPbpSupported,
    noFlow: manualBoxscore,
  };
  // 内訳集計セクションの「チーム合計」行は+/-を除きteamTotalCtxと同じ扱い（POSS/PACE等は引き続き表示する）
  const summaryTotalCtx: ColumnCtx = teamTotalCtx;

  // ハイライトはスタメン・ベンチを跨いだチーム全体で見た「トップ値」（Bリーグ公式ボックススコアの
  // チームリーダー表示と同じ考え方）。DNPは0値で不当に最良値を取ってしまうため候補から除外する
  const bestByColumn = computeBestByColumn(players, columns, playerCtx);
  // 内訳集計の表では、個人の OR% の列を、グループの %OR（チームORに占める割合）に差し替える
  // 同じく、USG% は %USG、AST% は %AST（チーム全体に占める割合）に差し替える
  const summaryColumns = boxSummaryColumns(columns, manualBoxscore);
  // スマホ幅では名字だけ（同じチームで名字が重なる選手はフルネーム）
  const playerLabel = usePlayerLabel(players.map((p) => p.nameJ));

  const sortValues = Object.fromEntries([
    ["__name", (p: PlayerBoxscore) => p.nameJ],
    ...columns.map((col) => [col.key, (p: PlayerBoxscore) => (p.dnp ? null : cellSortValue(col.format(p.counts, playerCtx)))] as const),
  ]);

  return (
    <>
      <div className="boxscore-section" style={accentColor ? { borderLeftColor: accentColor } : undefined}>
        <h3>{teamName}</h3>
        <div className="table-scroll">
          <table className={tableClassName}>
            <thead>
              <ScoringGroupRow columns={columns} leading={1} />
              <tr>
                <SortTh table={table} sortKey="__name" className="align-left">選手</SortTh>
                {columns.map((col, i) => (
                  <SortTh table={table} sortKey={col.key} key={col.key} title={statDescription(col.label)} className={groupStartClass(columns, i) || undefined}>{col.label}</SortTh>
                ))}
              </tr>
            </thead>
            <tbody>
              <BoxscoreGroup
                title="スタメン"
                players={sortRowsBy(starters, table.sort, sortValues)}
                columns={columns}
                ctx={playerCtx}
                bestByColumn={bestByColumn}
                showStatBadges={showStatBadges}
                playerLabel={playerLabel}
              />
              <BoxscoreGroup
                title="ベンチ"
                players={sortRowsBy(bench, table.sort, sortValues)}
                columns={columns}
                ctx={playerCtx}
                bestByColumn={bestByColumn}
                showStatBadges={showStatBadges}
                playerLabel={playerLabel}
              />
              <BoxscoreDataRow
                label="TEAM / COACHES"
                counts={coaches}
                columns={columns}
                ctx={nonPlayerCtx}
                className="team-coaches-row"
              />
              <BoxscoreDataRow
                label="チーム合計"
                counts={teamTotal}
                columns={columns}
                ctx={teamTotalCtx}
                className="boxscore-summary-row"
              />
            </tbody>
          </table>
        </div>
        {teamOrPct && !teamOrPct.available && <p className="page-subtitle">※{OR_PCT_UNAVAILABLE_NOTE[teamOrPct.reason]}</p>}
        {teamOnCourtShare && !teamOnCourtShare.available && <p className="page-subtitle">※{ON_COURT_SHARE_UNAVAILABLE_NOTE[teamOnCourtShare.reason]}</p>}
      </div>

      <div
        className={accentColor ? "boxscore-summary-section accented" : "boxscore-summary-section"}
        style={accentColor ? { borderLeftColor: accentColor } : undefined}
      >
        <h4>内訳集計</h4>
        <div className="table-scroll">
          <table className={tableClassName}>
            <thead>
              <ScoringGroupRow columns={summaryColumns} leading={1} />
              <tr>
                <th className="align-left"> </th>
                {summaryColumns.map((col, i) => (
                  <th key={col.key} title={statDescription(col.label)} className={groupStartClass(summaryColumns, i) || undefined}>{col.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <BoxscoreDataRow
                label="スタメン合計"
                counts={withoutPlusMinus(sumCountsList(starters.map((p) => p.counts)))}
                columns={summaryColumns}
                ctx={nonPlayerCtx}
                className="boxscore-summary-row"
              />
              <BoxscoreDataRow
                label="ベンチ合計"
                counts={withoutPlusMinus(sumCountsList(bench.map((p) => p.counts)))}
                columns={summaryColumns}
                ctx={nonPlayerCtx}
                className="boxscore-summary-row"
              />
              <BoxscoreDataRow
                label="チーム合計"
                counts={withoutPlusMinus(teamTotal)}
                columns={summaryColumns}
                ctx={summaryTotalCtx}
                className="boxscore-summary-row boxscore-summary-grand-total"
              />
              <tr className="boxscore-summary-spacer" aria-hidden="true">
                <td colSpan={columns.length + 1} />
              </tr>
              {classGroups.map((g) => (
                <BoxscoreDataRow
                  key={g.label}
                  label={g.label}
                  counts={withoutPlusMinus(sumCountsList(g.players.map((p) => p.counts)))}
                  columns={summaryColumns}
                  ctx={nonPlayerCtx}
                  className="boxscore-summary-row"
                  note={classificationNote}
                />
              ))}
              <BoxscoreDataRow
                label="チーム合計"
                counts={withoutPlusMinus(teamTotal)}
                columns={summaryColumns}
                ctx={summaryTotalCtx}
                className="boxscore-summary-row boxscore-summary-grand-total"
              />
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function BoxscoreGroup({
  title,
  players,
  columns,
  ctx,
  bestByColumn,
  showStatBadges,
  playerLabel,
}: {
  title: string;
  players: PlayerBoxscore[];
  columns: BoxscoreColumn[];
  ctx: ColumnCtx;
  bestByColumn: Map<string, number>;
  showStatBadges: boolean;
  playerLabel: (name: string) => string;
}) {
  if (players.length === 0) return null;
  // 並びは呼び出し側で決めてある（出場時間の長い順。出場なしは末尾）。DNPは念のため各グループの下部にまとめる
  const ordered = [...players].sort((a, b) => Number(a.dnp) - Number(b.dnp));
  return (
    <>
      <tr className="boxscore-group-row">
        <td colSpan={columns.length + 1}>{title}</td>
      </tr>
      {ordered.map((p) => (
        <tr key={p.playerId} className={p.dnp ? "dnp-row" : undefined}>
          <td className="align-left">
            {p.playerId && !isUnknownPlayerId(p.playerId) ? (
              <Link to={`/players/${p.playerId}`} className="cell-link" title={p.nameJ}>
                {playerLabel(p.nameJ)}
              </Link>
            ) : (
              playerLabel(p.nameJ)
            )}
            {showStatBadges && p.statBadge && (
              <span className={`stat-badge stat-badge-${p.statBadge.toLowerCase()}`}>{p.statBadge}</span>
            )}
          </td>
          {p.dnp ? (
            <td colSpan={columns.length}>DNP</td>
          ) : (
            columns.map((col, i) => {
              const val = col.value?.(p.counts, ctx);
              const isBest = val !== undefined && bestByColumn.get(col.key) === val;
              return (
                <td key={col.key} className={`${isBest ? "boxscore-best " : ""}${groupStartClass(columns, i)}` || undefined}>
                  {col.format(p.counts, ctx)}
                </td>
              );
            })
          )}
        </tr>
      ))}
    </>
  );
}

function BoxscoreDataRow({
  label,
  counts,
  columns,
  ctx,
  className,
  note,
}: {
  label: string;
  counts: BoxscoreCounts;
  columns: BoxscoreColumn[];
  ctx: ColumnCtx;
  className?: string;
  note?: string;
}) {
  return (
    <tr className={className}>
      <td className="align-left" title={note}>
        {label}
      </td>
      {columns.map((col, i) => (
        <td key={col.key} className={groupStartClass(columns, i) || undefined}>{col.format(counts, ctx)}</td>
      ))}
    </tr>
  );
}
