// チーム詳細 > ラインナップ「スタメンの全パターン」の計算。チームの出場区間（data/{season}/team-stints/{teamId}.json。DESIGN.md 204章）を、
// ラインナップ検索（src/lib/lineupSearch.ts）と同じ材料・同じ数え方（得点・攻撃回数は区間の数え上げ、レーティングは ratingsFromPossessions）で数える。
//
// 決め方（ユーザー決定）:
// - 区間の「スタメン」: 区間の始まりにコートにいた5人（区間の始めの、時間のある最初の出場区間の5人。始まりと同じ秒の交代は始まる前の交代として扱う）
//   試合全体＝試合開始、1Q〜4Q＝そのQの開始、前半＝1Q開始、後半＝3Q開始、延長＝それぞれの延長の開始（延長ごとに1回と数える）
// - 「誰かが代わるまで」: スタメンの出場区間から、5人の誰かが替わった出場区間の手前まで（ピリオドの切れ目で5人が同じなら続ける）。
//   区間の終わりまで交代がなかったときは区間の終わりで区切る（noSub）
// - 状況: 区切った瞬間の試合の点差（試合開始からの累計。区間の中の点差ではない）でリード・同点・ビハインド
// 画面だけの部品（集計のコードからは読まれない。保存キーの対象外）。
import type { TeamStintsFile } from "../../shared/types";
import { ratingsFromPossessions } from "./lineupRatings";

const FIXED_COLUMNS = 9; // 試合番号・ピリオド・開始秒・終了秒・選手×5

export interface StartingLineupOptions {
  /** 対象にする試合（ScheduleKey）か。試合区分の絞り込みはここで渡す */
  includeGame: (scheduleKey: string) => boolean;
  /** 区間（seasonPeriodOption の value と periods）。periods が null は試合全体 */
  periodValue: string;
  periods: readonly number[] | null;
}

/** 1回の「スタメンの区間」 */
export interface StartingOccurrence {
  scheduleKey: string;
  /** 区間の始まりのピリオド（延長のときに第何延長かを出すのに使う） */
  period: number;
  seconds: number;
  ownPoints: number;
  oppPoints: number;
  ownPoss: number;
  oppPoss: number;
  /** 区切った瞬間の試合の点差（自チーム − 相手） */
  margin: number;
  /** 区間の終わりまで誰も代わらなかった */
  noSub: boolean;
}

export interface StartingLineupRow {
  /** 選手ID（並びはファイルの選手番号の小さい順。表示側で並べ直してよい） */
  playerIds: string[];
  lineupKey: string;
  occurrences: StartingOccurrence[];
  games: number;
  lead: number;
  tie: number;
  behind: number;
  noSub: number;
  seconds: number;
  ownPoints: number;
  oppPoints: number;
  ownPoss: number;
  oppPoss: number;
  off: number | null;
  def: number | null;
  net: number | null;
}

/** 区間の組（試合ごとに、この順で探す）。延長は延長ごとに別の区間 */
function sectionsOf(periodValue: string, periods: readonly number[] | null, gamePeriods: readonly number[]): number[][] {
  if (periods === null) return [[...gamePeriods]];
  if (periodValue === "ot") return gamePeriods.filter((p) => p >= 5 && periods.includes(p)).map((p) => [p]);
  return [periods.filter((p) => gamePeriods.includes(p))];
}

export function buildStartingLineups(file: TeamStintsFile, options: StartingLineupOptions): StartingLineupRow[] {
  const nKeys = file.countKeys.length;
  const ptsIdx = file.countKeys.indexOf("pts");
  const possIdx = file.countKeys.indexOf("poss");
  if (ptsIdx < 0 || possIdx < 0) return [];

  // 試合ごとの行（ピリオド・開始秒の順。同じ時刻はファイルの順のまま）
  const rowsByGame = new Map<number, number[][]>();
  file.rows.forEach((row) => {
    const g = row[0]!;
    let list = rowsByGame.get(g);
    if (!list) rowsByGame.set(g, (list = []));
    list.push(row);
  });

  const byKey = new Map<string, StartingLineupRow>();
  for (const [game, unsorted] of rowsByGame) {
    const scheduleKey = file.games[game]!;
    if (!options.includeGame(scheduleKey)) continue;
    const rows = unsorted.map((row, i) => ({ row, i })).sort((a, b) => a.row[1]! - b.row[1]! || a.row[2]! - b.row[2]! || a.i - b.i).map((x) => x.row);
    // 各行のあとの試合の累計得点
    const ownCum: number[] = [];
    const oppCum: number[] = [];
    let own = 0;
    let opp = 0;
    for (const row of rows) {
      own += row[FIXED_COLUMNS + ptsIdx]!;
      opp += row[FIXED_COLUMNS + nKeys + ptsIdx]!;
      ownCum.push(own);
      oppCum.push(opp);
    }
    const gamePeriods = [...new Set(rows.map((r) => r[1]!))].sort((a, b) => a - b);

    for (const section of sectionsOf(options.periodValue, options.periods, gamePeriods)) {
      if (section.length === 0) continue;
      const inSection = (r: number[]) => section.includes(r[1]!);
      const first = rows.findIndex((r) => inSection(r) && r[3]! > r[2]!);
      if (first < 0) continue;
      const setKey = (r: number[]) =>
        r
          .slice(4, FIXED_COLUMNS)
          .slice()
          .sort((a, b) => a - b)
          .join(",");
      const starterKey = setKey(rows[first]!);
      let last = first;
      let noSub = true;
      for (let i = first + 1; i < rows.length; i += 1) {
        const r = rows[i]!;
        if (!inSection(r)) {
          // 区間より後のピリオドに入ったら区間の終わり
          if (r[1]! > section[section.length - 1]!) break;
          continue;
        }
        if (setKey(r) !== starterKey) {
          noSub = false;
          break;
        }
        last = i;
      }
      const occ: StartingOccurrence = {
        scheduleKey,
        period: rows[first]![1]!,
        seconds: 0,
        ownPoints: 0,
        oppPoints: 0,
        ownPoss: 0,
        oppPoss: 0,
        margin: ownCum[last]! - oppCum[last]!,
        noSub,
      };
      for (let i = first; i <= last; i += 1) {
        const r = rows[i]!;
        if (!inSection(r)) continue;
        occ.seconds += r[3]! - r[2]!;
        occ.ownPoints += r[FIXED_COLUMNS + ptsIdx]!;
        occ.oppPoints += r[FIXED_COLUMNS + nKeys + ptsIdx]!;
        occ.ownPoss += r[FIXED_COLUMNS + possIdx]!;
        occ.oppPoss += r[FIXED_COLUMNS + nKeys + possIdx]!;
      }
      let entry = byKey.get(starterKey);
      if (!entry) {
        const playerIds = starterKey.split(",").map((n) => file.players[Number(n)]!);
        entry = {
          playerIds,
          lineupKey: [...playerIds].sort().join(","),
          occurrences: [],
          games: 0,
          lead: 0,
          tie: 0,
          behind: 0,
          noSub: 0,
          seconds: 0,
          ownPoints: 0,
          oppPoints: 0,
          ownPoss: 0,
          oppPoss: 0,
          off: null,
          def: null,
          net: null,
        };
        byKey.set(starterKey, entry);
      }
      entry.occurrences.push(occ);
    }
  }

  const out: StartingLineupRow[] = [];
  for (const entry of byKey.values()) {
    for (const o of entry.occurrences) {
      entry.games += 1;
      if (o.margin > 0) entry.lead += 1;
      else if (o.margin < 0) entry.behind += 1;
      else entry.tie += 1;
      if (o.noSub) entry.noSub += 1;
      entry.seconds += o.seconds;
      entry.ownPoints += o.ownPoints;
      entry.oppPoints += o.oppPoints;
      entry.ownPoss += o.ownPoss;
      entry.oppPoss += o.oppPoss;
    }
    const ratings = ratingsFromPossessions(entry.ownPoints, entry.oppPoints, entry.ownPoss, entry.oppPoss);
    entry.off = ratings.off;
    entry.def = ratings.def;
    entry.net = ratings.net;
    out.push(entry);
  }
  return out.sort((a, b) => b.games - a.games || b.seconds - a.seconds || a.lineupKey.localeCompare(b.lineupKey));
}
