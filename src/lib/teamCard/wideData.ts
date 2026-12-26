// チーム紹介の保存画像（横長）のうち、オンザコート・シチュエーション別勝敗の数字。
// 計算はすべてチーム詳細と同じ部品（seasonOnCourtSummaryFromDetail・lineupsByCondition・buildSituationalRecordGroups）で、ここでは並べる行を選ぶだけ。
import type { PlayerSummary, TeamGameLog, TeamStintsFile } from "../../../shared/types";
import { BIWEEK_GROUP_KEY } from "../biweekSituation";
import { formatRecord, formatWinPct } from "../format";
import { per100 } from "../lineupRatings";
import { lineupsByCondition } from "../lineupsByCondition";
import { teamCardNames } from "./shortName";
import { FOREIGN_MEASURE_LABELS, matchesForeignCount } from "../situationalRecords";
import type { SituationalRecordGroupDef } from "../situationalRecordGroups";
import type { ForeignShare } from "../shareCharts";
import { lineupForeignCount, type SeasonOnCourtRow, type TotalRatings } from "../teamLineupOnCourt";

export interface WideLineup {
  names: string[];
  /** names が1行に入らないときの表記（「ジュニア」などが付く選手がいる組だけ） */
  shortestNames?: string[];
  oc: number | null;
  games: number;
  seconds: number;
  ortg: number | null;
  drtg: number | null;
  netRtg: number | null;
}

export interface OnCourtData {
  rows: SeasonOnCourtRow[];
  total: TotalRatings;
  games: number;
  lineups: WideLineup[];
  /** 人数別の割合の帯（全チームスタッツの On-Court Foreign と同じ値） */
  share: ForeignShare;
  leagueShare: ForeignShare;
  /** 凡例に出す人数の上限（その季のルールの上限） */
  maxCount: number;
}

/** 画像に出すラインナップの数（出場時間の長い順） */
export const WIDE_LINEUP_COUNT = 3;

export function buildWideLineups(stints: TeamStintsFile, logs: readonly TeamGameLog[], players: readonly PlayerSummary[], teamId: string): WideLineup[] {
  const keys = new Set(logs.map((g) => g.scheduleKey));
  const { lineups } = lineupsByCondition(stints, { includeGame: (k) => keys.has(k), periods: null });
  const byId = new Map(players.map((p) => [p.playerId, p]));
  const shown = lineups.slice(0, WIDE_LINEUP_COUNT);
  // 名字の表記の対象は、今の所属の選手と、出す組の選手（移籍した選手は今の所属が別のチーム）
  const shownIds = new Set(shown.flatMap((l) => l.playerIds));
  const cardNames = teamCardNames(players.filter((p) => p.teamId === teamId || shownIds.has(p.playerId)).map((p) => ({ id: p.playerId, name: p.name })));
  // 組の中の並びは、チームでの出場時間の長い選手から
  const seconds = new Map<string, number>();
  for (const l of lineups) for (const id of l.playerIds) seconds.set(id, (seconds.get(id) ?? 0) + l.secondsPlayed);
  return shown.map((l) => {
    const ortg = per100(l.ownPoints, l.ownPoss ?? 0);
    const drtg = per100(l.oppPoints, l.oppPoss ?? 0);
    const ids = [...l.playerIds].sort((a, b) => (seconds.get(b) ?? 0) - (seconds.get(a) ?? 0));
    return {
      names: ids.map((id) => cardNames.get(id)?.short ?? byId.get(id)?.name ?? id),
      shortestNames: ids.some((id) => cardNames.get(id)?.shortest) ? ids.map((id) => cardNames.get(id)?.shortest ?? cardNames.get(id)?.short ?? byId.get(id)?.name ?? id) : undefined,
      oc: lineupForeignCount(l, (id) => byId.get(id)?.classification),
      games: l.gamesPlayed,
      seconds: l.secondsPlayed,
      ortg,
      drtg,
      netRtg: ortg !== null && drtg !== null ? ortg - drtg : null,
    };
  });
}

export interface RecordRow {
  label: string;
  record: string;
  winPct: number;
  winPctText: string;
}
export interface RecordGroup {
  label: string;
  rows: RecordRow[];
}

/** 画像の1列に並べるグループ。keys を書いたグループは、その行だけを出す */
type Pick = { group: string; label?: string; keys?: string[]; strip?: string };

/** 外国籍の出場人数を3人以上・3人未満の2つにまとめたグループ（人数の数え方・判定は条件別順位表と同じ matchesForeignCount） */
export const FOREIGN_SPLIT_GROUP: SituationalRecordGroupDef = {
  key: "foreignPlayedSplit",
  label: FOREIGN_MEASURE_LABELS.foreignPlayed,
  rows: [
    { key: "ge3", label: "3人以上", predicate: (g) => matchesForeignCount(g, "ge", 3, "foreignPlayed") },
    { key: "lt3", label: "3人未満", predicate: (g) => matchesForeignCount(g, "le", 2, "foreignPlayed") },
  ],
};

/** 試合の条件別（会場・地区・時期・相手の強さ・外国籍の人数） */
export const CONDITION_COLUMNS: Pick[][] = [
  [{ group: "venue" }, { group: "division" }, { group: FOREIGN_SPLIT_GROUP.key }],
  [{ group: "month" }],
  [{ group: BIWEEK_GROUP_KEY, label: "バイウィーク区切り" }, { group: "opponentStrength", label: "対戦相手の強さ（最新勝率）", keys: ["under50", "atLeast50", "atLeast60"], strip: "（最新勝率）" }],
];
/** 画像だけの短い呼び名（サイトの行の名前 → 画像） */
const ROW_LABELS: Record<string, string> = { レギュレーション決着: "4Q決着" };
/** 試合の流れ別（終了時点のリード・得点と失点・点差） */
export const FLOW_COLUMNS: Pick[][] = [
  [{ group: "q1status", label: "1Q終了時点" }, { group: "halfStatus" }, { group: "q3status" }],
  [{ group: "score", keys: ["score80plus", "score80under", "allow80under", "allow80plus", "both80plus", "both80under"] }, { group: "margin", keys: ["margin20", "margin10", "poss2", "poss1"] }],
  [{ group: "inGameMargin" }, { group: "overtime" }],
];

/** 当てはまる試合が無い行・グループは出さない（チーム詳細の表と同じ） */
export function buildRecordColumns(defs: readonly SituationalRecordGroupDef[], logs: readonly TeamGameLog[], columns: Pick[][]): RecordGroup[][] {
  return columns.map((picks) =>
    picks.flatMap((p) => {
      const def = defs.find((d) => d.key === p.group);
      if (!def) return [];
      const rows = def.rows.flatMap((row) => {
        if (p.keys && !p.keys.includes(row.key)) return [];
        const matched = logs.filter((g) => row.predicate(g, undefined));
        if (matched.length === 0) return [];
        const wins = matched.filter((g) => g.win).length;
        const winPct = wins / matched.length;
        return [{ label: ROW_LABELS[row.label] ?? (p.strip ? row.label.replace(p.strip, "") : row.label), record: formatRecord(wins, matched.length - wins), winPct, winPctText: formatWinPct(winPct) }];
      });
      return rows.length ? [{ label: p.label ?? def.label, rows }] : [];
    }),
  );
}
