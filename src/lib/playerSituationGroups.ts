// 個人のシチュエーション別成績の場面（グループと行）の一覧。個人詳細の「シチュエーション別成績」と、
// チーム詳細の選手スタッツタブの「シチュエーション」で同じ一覧・同じ判定を使う（設計書518章）。
// 選手ごとに変わるもの（直近N試合の試合・連戦の所属チーム・月の行の有無）は引数で渡す。

import type { Category, DivisionHistoryFile, PlayerGameLog } from "../../shared/types";
import { DIVISION_LABELS, opponentDivisionChoices } from "./divisionGroups";
import { isWeekdayGame } from "./japaneseHolidays";
import { matchesOpponentStrength, opponentStrengthChoices } from "./opponentStrength";
import {
  MARGIN_CONDITION_LABELS,
  backToBackGameLabels,
  matchesDivision,
  matchesMargin,
  matchesMonth,
  matchesNewYearHalf,
  type BackToBackGame,
  type MarginCondition,
  type OpponentRecords,
} from "./situational";
import { foreignSituationalGroups } from "./situationalRecords";
import { BIWEEK_GROUP_KEY, biweekSituationGroup } from "./biweekSituation";
import type { BiweekPeriod } from "./situational";

export interface PlayerSituationRowDef {
  key: string;
  label: string;
  predicate: (g: PlayerGameLog) => boolean;
}
export interface PlayerSituationGroupDef {
  key: string;
  label: string;
  rows: PlayerSituationRowDef[];
}

export interface PlayerSituationContext {
  season: string;
  league: Category;
  divisionHistory: DivisionHistoryFile | null | undefined;
  opponentRecords: OpponentRecords | undefined;
  backToBack: Map<string, Map<string, BackToBackGame>> | undefined;
  /** 月の行を出す月（その選手が出場した月。チームの一覧ではチームの試合がある月） */
  monthsWithData: ReadonlySet<number>;
  /** 直近N試合（5・10）の試合。個人詳細は、試合区分で絞った出場した試合の最後のN試合 */
  recentKeys: ReadonlyMap<number, ReadonlySet<string>>;
  /** 連戦の判定に使う、その試合の所属チーム */
  ownTeamOf: (scheduleKey: string) => string | undefined;
  /** バイウィークで区切った区間（leagueBiweekPeriods。条件別順位表と同じ）。未取得・区間なしは行が出ない */
  biweekPeriods?: readonly BiweekPeriod[];
}

/** 直近N試合（5・10）の試合。試合区分で絞った試合ログ（日付の昇順）から、出場した試合の最後のN試合 */
export function recentPlayedKeys(scopedLogs: readonly PlayerGameLog[]): Map<number, Set<string>> {
  const played = scopedLogs.filter((g) => g.min > 0);
  return new Map([5, 10].map((n) => [n, new Set(played.slice(-n).map((g) => g.scheduleKey))] as const));
}

/** 出場した試合の月 */
export function playedMonths(scopedLogs: readonly PlayerGameLog[]): Set<number> {
  return new Set(scopedLogs.filter((g) => g.min > 0).map((g) => Number(g.date.slice(5, 7))));
}

export function playerSituationGroupDefs(ctx: PlayerSituationContext): PlayerSituationGroupDef[] {
  const { season, league, divisionHistory, opponentRecords, backToBack, monthsWithData, recentKeys, ownTeamOf, biweekPeriods } = ctx;
  return [
    {
      key: "result",
      label: "勝敗",
      rows: [
        { key: "win", label: "勝った試合", predicate: (g) => g.win },
        { key: "loss", label: "負けた試合", predicate: (g) => !g.win },
      ],
    },
    // 試合中の最大リード・最大ビハインド（延長戦を含む。DESIGN.md 150章）。同じ試合が複数の行に入ることがある
    {
      key: "inGameMargin",
      label: "試合中の点差",
      rows: (Object.keys(MARGIN_CONDITION_LABELS) as MarginCondition[]).map((c) => ({
        key: c,
        label: MARGIN_CONDITION_LABELS[c],
        predicate: (g) => matchesMargin(g, c),
      })),
    },
    {
      key: "recent",
      label: "直近試合",
      rows: [5, 10].map((n) => ({
        key: `recent${n}`,
        label: `直近${n}試合`,
        predicate: (g: PlayerGameLog) => recentKeys.get(n)?.has(g.scheduleKey) ?? false,
      })),
    },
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
      // そのシーズン・リーグにある地区だけ（東西・東中西・B.ONE の北→東→中→西→南。DESIGN.md 314章）
      rows: opponentDivisionChoices(divisionHistory, season, league).map((d) => ({
        key: d,
        label: `対${DIVISION_LABELS[d]}`,
        predicate: (g) => matchesDivision(g, d, divisionHistory, season, league),
      })),
    },
    {
      key: "weekday",
      label: "曜日",
      rows: [
        { key: "weekday", label: "平日開催", predicate: (g) => isWeekdayGame(g.date) },
        { key: "holiday", label: "休日開催", predicate: (g) => !isWeekdayGame(g.date) },
      ],
    },
    {
      key: "timing",
      label: "時期",
      rows: [
        { key: "before", label: "年明け前", predicate: (g) => matchesNewYearHalf(g, "before") },
        { key: "after", label: "年明け後", predicate: (g) => matchesNewYearHalf(g, "after") },
      ],
    },
    {
      key: "month",
      label: "月別",
      rows: Array.from({ length: 12 }, (_, i) => ((i + 8) % 12) + 1)
        .filter((m) => monthsWithData.has(m))
        .map((m) => ({ key: `m${m}`, label: `${m}月`, predicate: (g) => matchesMonth(g, m) })),
    },
    {
      // 対戦相手の強さ（設計書450章）: 試合時点の勝率と最新勝率を、同じ区切りを隣り合わせに並べる（チームのシチュエーション別と同じ）。
      // 行のキーは試合時点の勝率が前のまま（under50 など）、最新勝率は「latest_」を付ける
      key: "opponentStrength",
      label: "対戦相手の強さ",
      rows: opponentRecords
        ? opponentStrengthChoices()
            .filter((c) => c.basis === "atGame" || !!opponentRecords.latestWinRates)
            .map(({ tier, basis, label }) => ({
              key: basis === "atGame" ? tier : `latest_${tier}`,
              label,
              predicate: (g: PlayerGameLog) => matchesOpponentStrength(g, tier, basis, { atGame: opponentRecords }),
            }))
        : [],
    },
    {
      key: "backToBack",
      label: "連戦",
      // 連戦GAME1/GAME2はチーム単位の判定（buildBackToBackStatus）のため、シーズン内移籍選手は
      // その試合ごとの所属チームで引く
      rows: backToBack
        ? backToBackGameLabels(backToBack).map((status) => ({
            key: status,
            label: status,
            predicate: (g: PlayerGameLog) => backToBack.get(g.scheduleKey)?.get(ownTeamOf(g.scheduleKey) ?? "") === status,
          }))
        : [],
    },
    // バイウィーク（条件別順位表と同じ区切り・呼び名。チームの試合の日付で決まるので、移籍した選手も同じ区間。設計書519章）
    biweekSituationGroup<PlayerGameLog>(biweekPeriods),
    // 外国籍の人数（3つの数え方×自チーム・相手。チーム詳細・条件別順位表と同じ判定。設計書392章）
    ...foreignSituationalGroups<PlayerGameLog>(["own", "opp"]),
  ];
}

/** 「グループのキー:行のキー」（チーム詳細の選択欄の値） */
export function situationValue(groupKey: string, rowKey: string): string {
  return `${groupKey}:${rowKey}`;
}

export function findSituationRow(
  groups: readonly PlayerSituationGroupDef[],
  value: string,
): { group: PlayerSituationGroupDef; row: PlayerSituationRowDef } | null {
  const i = value.indexOf(":");
  if (i < 0) return null;
  const group = groups.find((g) => g.key === value.slice(0, i));
  const row = group?.rows.find((r) => r.key === value.slice(i + 1));
  return group && row ? { group, row } : null;
}

// 行の名前だけで場面が分かるグループ（ほかは「連戦 GAME1」「外国籍の出場人数 2人」のようにグループ名を前に付ける）
const SELF_EXPLAINING_GROUPS = new Set(["result", "inGameMargin", "recent", "venue", "division", "weekday", "timing", "month", "opponentStrength", BIWEEK_GROUP_KEY]);

/** チップ・タイトル・保存画像のサブタイトル・ファイル名に出す場面の名前 */
export function situationText(group: { key: string; label: string }, row: { label: string }): string {
  return SELF_EXPLAINING_GROUPS.has(group.key) ? row.label : `${group.label} ${row.label}`;
}
