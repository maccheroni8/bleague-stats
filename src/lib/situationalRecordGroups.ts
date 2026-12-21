// 「シチュエーション別勝敗」の条件の一覧と判定（チーム詳細の概要タブ・全チームスタッツの「シチュエーション別勝敗」で共通）。
// 2つの画面が同じ関数を通るので、同じ条件は同じ試合を数える。画面だけの部品（保存キーの対象外）。
// チーム詳細の概要は「延長」「Q終了時点」を試合の生データ（折りたたみで取得）で数える。全チームの画面は全チーム分の生データを読むと重いので、
// options.overtime = "log" で試合ログの延長の本数（overtimes）で数え、生データを使わない
import { safeDiv } from "../../shared/formulas";
import type { DivisionHistoryFile, StoredGame, TeamGameLog } from "../../shared/types";
import { gameHasOvertime } from "./gamePeriods";
import { isWeekdayGame, isWeekendGame } from "./japaneseHolidays";
import type { League } from "./league";
import { biweekSituationGroup } from "./biweekSituation";
import {
  isOpponentStrengthUnclassified,
  matchesOpponentStrength,
  OPPONENT_BASIS_LABELS,
  opponentStrengthChoices,
  type OpponentRecords,
} from "./opponentStrength";
import { opponentDivisionRows } from "./teamSituationGroups";
import {
  backToBackGameLabels,
  MARGIN_CONDITION_LABELS,
  matchesMargin,
  matchesMonth,
  type BackToBackGame,
  type BiweekPeriod,
  type MarginCondition,
} from "./situational";
import {
  foreignSituationalGroups,
  hasOvertimeLog,
  isCenturyGame,
  leadStatusFromLog,
  matchesBothScores,
  matchesTeamScore,
  marginAtLeast,
} from "./situationalRecords";
import { matchesPeriodResult, PERIOD_RESULT_KEYS, PERIOD_RESULT_LABELS, PERIOD_RESULT_STATUS_LABELS, PERIOD_RESULT_TITLE_SUFFIX } from "./periodResult";

const SITUATIONAL_RECORD_STATUS_LABELS: Record<"lead" | "tie" | "behind", string> = {
  lead: "リード",
  tie: "同点",
  behind: "ビハインド",
};

export interface SituationalRecordRow {
  key: string;
  label: string;
  /** 見出し・ファイル名に使う条件の名前（「前半終了時点でリードの試合」）。無ければグループ名と行の名前から作る */
  title?: string;
  /** rawGameが必要な区分（Q別・延長リード状況）は、未取得の試合に対してはこの関数を呼ばない
   * （呼び出し側でrawGames.has(scheduleKey)の試合だけに絞り込んでから呼ぶ） */
  predicate: (g: TeamGameLog, rawGame: StoredGame | undefined) => boolean;
}

export interface SituationalRecordGroupDef {
  key: string;
  label: string;
  /** trueの区分は試合の生データ（quarterScores）が無いと判定できないため、rawGamesに
   * 存在する試合だけを母集団にする（DESIGN.md参照。日程結果/スタッツタブと同じstatsRawGamesを再利用） */
  needsRawGame?: boolean;
  /** trueのとき、選択肢・見出しで行の名前の前にグループ名を付ける（「1Qの得点：上回った」。行の名前だけでは何の条件か分からないグループ） */
  qualifyRows?: boolean;
  rows: SituationalRecordRow[];
}

/** 3点差以内・6点差以内の判定基準（固定点差）。ユーザー指定により2026-08-29、POSSベースの
 * marginWithinPossessions()から固定点差方式に変更した: 3点差以内・6点差以内 */
function marginWithinFixedPoints(g: TeamGameLog, points: number): boolean {
  return Math.abs(g.teamScore - g.opponentScore) <= points;
}

/** 指定Q終了時点でのリード/同点/ビハインド。試合ログの1Q〜4Qの得点（periodPoints）から判定する
 * （条件別順位表と同じ関数。lib/situationalRecords.ts。公式のクォーター別スコアが欠けた試合も、補った得点で判定できる。設計書387章） */
function statusAtCheckpoint(
  g: TeamGameLog,
  _rawGame: StoredGame | undefined,
  throughQuarter: number,
): "lead" | "tie" | "behind" | undefined {
  return leadStatusFromLog(g, throughQuarter);
}

export interface SituationalRecordOptions {
  /** 延長の判定の元。"raw"＝試合の生データ（チーム詳細。既定）／"log"＝試合ログの延長の本数（全チームの画面。生データは要らない） */
  overtime?: "raw" | "log";
  /** trueのとき、区間ごとの勝ち負け（1Q〜4Q・前半・後半・延長で上回った／同点／下回った）のグループを末尾に足す */
  periodResults?: boolean;
}

export function buildSituationalRecordGroups(
  logs: TeamGameLog[],
  teamId: string,
  backToBack: Map<string, Map<string, BackToBackGame>> | undefined,
  opponentWinRates: ReadonlyMap<string, number>,
  divisionHistory: DivisionHistoryFile | null | undefined,
  season: string,
  league: League = "premier",
  /** 試合時点の勝率（チームスタッツの表と同じ。渡したときだけ「対戦相手の強さ」に試合時点の勝率の行を足す。設計書450章） */
  opponentAtGameRecords?: OpponentRecords,
  /** バイウィークで区切った区間（条件別順位表と同じ。設計書519章）。渡さなければ行が出ない */
  biweekPeriods?: readonly BiweekPeriod[],
  options: SituationalRecordOptions = {},
): SituationalRecordGroupDef[] {
  const logMode = options.overtime === "log";
  const monthsWithData = new Set(logs.map((g) => Number(g.date.slice(5, 7))));
  const groups: SituationalRecordGroupDef[] = [
    {
      key: "venue",
      label: "会場",
      rows: [
        { key: "home", label: "ホーム", predicate: (g) => g.isHome },
        { key: "away", label: "アウェイ", predicate: (g) => !g.isHome },
      ],
    },
    {
      key: "division",
      label: "地区",
      rows: [
        ...opponentDivisionRows(divisionHistory, season, league),
      ],
    },
    {
      key: "weekday",
      label: "曜日",
      rows: [
        { key: "weekday", label: "平日開催（祝日を除く）", predicate: (g) => isWeekdayGame(g.date) },
        { key: "weekend", label: "土日祝開催", predicate: (g) => isWeekendGame(g.date) },
      ],
    },
    {
      key: "month",
      label: "月別",
      rows: Array.from({ length: 12 }, (_, i) => ((i + 8) % 12) + 1)
        .filter((m) => monthsWithData.has(m))
        .map((m) => ({ key: `m${m}`, label: `${m}月`, predicate: (g: TeamGameLog) => matchesMonth(g, m) })),
    },
    {
      // 対戦相手の強さ（設計書450章）: 最新勝率と試合時点の勝率を、同じ区切りを隣り合わせに並べる。
      // 行のキーは最新勝率が前のまま（under50 など）、試合時点の勝率は「atGame_」を付ける。試合時点の勝率は opponentAtGameRecords が無ければ出さない
      key: "opponentStrength",
      label: "対戦相手の強さ",
      rows: [
        ...opponentStrengthChoices()
          .filter((c) => c.basis === "latest" || !!opponentAtGameRecords)
          .map(({ tier, basis, label }) => ({
            key: basis === "latest" ? tier : `atGame_${tier}`,
            label,
            predicate: (g: TeamGameLog) => matchesOpponentStrength(g, tier, basis, { latest: opponentWinRates, atGame: opponentAtGameRecords }),
          })),
        ...(["latest", "atGame"] as const)
          .filter((basis) => basis === "latest" || !!opponentAtGameRecords)
          .map((basis) => ({
            key: basis === "latest" ? "unclassified" : "atGame_unclassified",
            label: `対象外（${OPPONENT_BASIS_LABELS[basis]}）`,
            predicate: (g: TeamGameLog) => isOpponentStrengthUnclassified(g, basis, { latest: opponentWinRates, atGame: opponentAtGameRecords }),
          })),
      ],
    },
    {
      key: "backToBack",
      label: "連戦",
      rows: backToBack
        ? backToBackGameLabels(backToBack, new Set(logs.map((g) => g.scheduleKey))).map((status) => ({
            key: status,
            label: status,
            predicate: (g: TeamGameLog) => backToBack.get(g.scheduleKey)?.get(teamId) === status,
          }))
        : [],
    },
    // バイウィーク（条件別順位表と同じ区切り・呼び名。設計書519章）
    biweekSituationGroup<TeamGameLog>(biweekPeriods),
    // 外国籍の人数（外国籍の出場人数・外国籍・帰化・アジアの出場人数・最長のオンザコート人数。条件別順位表と同じ判定。設計書392章）
    ...foreignSituationalGroups<TeamGameLog>(["own"]),
    {
      key: "score",
      label: "得点/失点",
      rows: [
        { key: "score80plus", label: "80得点以上", predicate: (g: TeamGameLog) => matchesTeamScore(g, "own", "ge", 80) },
        { key: "score80under", label: "80得点未満", predicate: (g: TeamGameLog) => !matchesTeamScore(g, "own", "ge", 80) },
        { key: "allow80under", label: "80失点未満", predicate: (g: TeamGameLog) => !matchesTeamScore(g, "opp", "ge", 80) },
        { key: "allow80plus", label: "80失点以上", predicate: (g: TeamGameLog) => matchesTeamScore(g, "opp", "ge", 80) },
        {
          key: "both80plus",
          label: "お互い80点以上",
          predicate: (g: TeamGameLog) => matchesBothScores(g, "ge"),
        },
        {
          key: "both80under",
          label: "お互い80点未満",
          predicate: (g: TeamGameLog) => matchesBothScores(g, "lt"),
        },
        { key: "century", label: "100点ゲーム", predicate: (g: TeamGameLog) => isCenturyGame(g) },
      ],
    },
    {
      key: "margin",
      label: "点差決着",
      rows: [
        { key: "margin10", label: "10点差以上", predicate: (g: TeamGameLog) => marginAtLeast(g, 10) },
        { key: "margin20", label: "20点差以上", predicate: (g: TeamGameLog) => marginAtLeast(g, 20) },
        { key: "poss1", label: "3点差以内", predicate: (g: TeamGameLog) => marginWithinFixedPoints(g, 3) },
        { key: "poss2", label: "6点差以内", predicate: (g: TeamGameLog) => marginWithinFixedPoints(g, 6) },
      ],
    },
    // 試合中の最大リード・最大ビハインド（延長戦を含む。DESIGN.md 150章）。同じ試合が複数の行に入ることがある
    {
      key: "inGameMargin",
      label: "試合中の点差",
      rows: (Object.keys(MARGIN_CONDITION_LABELS) as MarginCondition[]).map((c) => ({
        key: c,
        label: MARGIN_CONDITION_LABELS[c],
        predicate: (g: TeamGameLog) => matchesMargin(g, c),
      })),
    },
    {
      key: "overtime",
      label: "延長",
      needsRawGame: !logMode,
      rows: [
        {
          key: "ot",
          label: "OT試合",
          predicate: (g, raw) => (logMode ? hasOvertimeLog(g) === true : !!raw && gameHasOvertime(raw)),
        },
        {
          key: "regulation",
          label: "レギュレーション決着",
          predicate: (g, raw) => (logMode ? hasOvertimeLog(g) === false : !!raw && !gameHasOvertime(raw)),
        },
      ],
    },
    {
      key: "q1status",
      qualifyRows: true,
      label: "Q1終了時点",
      needsRawGame: !logMode,
      rows: (["lead", "tie", "behind"] as const).map((status) => ({
        key: status,
        label: SITUATIONAL_RECORD_STATUS_LABELS[status],
        title: "Q1終了時点で" + SITUATIONAL_RECORD_STATUS_LABELS[status] + "の試合",
        predicate: (g, raw) => statusAtCheckpoint(g, raw, 1) === status,
      })),
    },
    {
      key: "halfStatus",
      qualifyRows: true,
      label: "前半終了時点",
      needsRawGame: !logMode,
      rows: (["lead", "tie", "behind"] as const).map((status) => ({
        key: status,
        label: SITUATIONAL_RECORD_STATUS_LABELS[status],
        title: "前半終了時点で" + SITUATIONAL_RECORD_STATUS_LABELS[status] + "の試合",
        predicate: (g, raw) => statusAtCheckpoint(g, raw, 2) === status,
      })),
    },
    {
      key: "q3status",
      qualifyRows: true,
      label: "3Q終了時点",
      needsRawGame: !logMode,
      rows: (["lead", "tie", "behind"] as const).map((status) => ({
        key: status,
        label: SITUATIONAL_RECORD_STATUS_LABELS[status],
        title: "3Q終了時点で" + SITUATIONAL_RECORD_STATUS_LABELS[status] + "の試合",
        predicate: (g, raw) => statusAtCheckpoint(g, raw, 3) === status,
      })),
    },
  ];
  if (!options.periodResults) return groups;
  // 区間ごとの勝ち負け（その区間だけの得点で比べる。累計で比べる「Q終了時点」とは別。延長は延長のあった試合だけ）
  return [
    ...groups,
    ...PERIOD_RESULT_KEYS.map((key) => ({
      key: `period_${key}`,
      label: `${PERIOD_RESULT_LABELS[key]}の得点`,
      qualifyRows: true,
      rows: (["lead", "tie", "behind"] as const).map((status) => ({
        key: status,
        label: PERIOD_RESULT_STATUS_LABELS[status],
        title: PERIOD_RESULT_LABELS[key] + PERIOD_RESULT_TITLE_SUFFIX[status],
        predicate: (g: TeamGameLog) => matchesPeriodResult(g, key, status),
      })),
    })),
  ];
}
