// チーム画像（10種類）: 画像に載せる数字をまとめる。画面・通信に依存しない純粋な関数だけ。
// 値と順位は、ランキング（チーム・シーズン成績）・チーム詳細と同じ列の定義（buildTeamCategoryColumns）と順位の部品（teamRanksOf。407・408章）から出す。
// ここで新しい計算はしない（割合・平均・順位はすべて列の format と teamRanksOf の結果）。
import type { StandingsSnapshot, TeamGameLog } from "../../../shared/types";
import { isRegularSeasonComplete } from "../../../shared/regularSeasonComplete";
import { teamShortName } from "../../../shared/teamNames";
import type { Column } from "../../components/SortableTable";
import { teamRanksOf } from "../compareRank";
import { formatWinPct } from "../format";
import { leagueRowOf } from "../leagueRow";
import { rankDirectionOf, type RankDirection } from "../rankDirection";
import { foulColumnsSplit } from "../ruleChange";
import { buildTeamCategoryColumns } from "../teamSeasonRanking";
import { type AllTeamsRow, type TeamPerspective } from "../teamStatsColumns";

export type Side = "own" | "opp";

/** 1つの項目の値と順位 */
export interface CardStat {
  key: string;
  side: Side;
  /** サイトの項目名（相手側は「opp 」を付ける） */
  label: string;
  /** 表示の文字（サイトと同じ書式） */
  text: string;
  value: number;
  rank: number | null;
  total: number;
  /** 上位3位（top）・下位3位（bottom）。色なしの順位・順位なしは null */
  tier: "top" | "bottom" | null;
  direction: RankDirection;
}

/** 攻守マップの1チーム分 */
export interface ScatterPoint {
  teamId: string;
  ortg: number;
  drtg: number;
}

export interface TeamCardModel {
  teamId: string;
  teamName: string;
  shortName: string;
  color: string;
  /** 白い背景の上で印・線・文字に使う色（メインの色が明るいチームはサブの色） */
  accent: string;
  season: string;
  leagueLabel: string;
  games: number;
  /** いつの数字か（「2026年12月20日時点」「レギュラーシーズン終了時点」「シーズン途中で終了」） */
  asOf: string;
  /** ファイル名の末尾に付ける時点（「2026-12-20時点」など） */
  fileStamp: string;
  /** 勝敗にだけ入る試合の説明（「不戦勝1」など。無ければ空） */
  resultOnlyLabel: string;
  /** 勝敗の表の注記（「不戦試合は各行に含まない」。そういう試合が無ければ空） */
  resultOnlyNote: string;
  /** 上位・下位に入れる範囲（上から・下から何位まで） */
  traitRange: number;
  teamCount: number;
  wins: number;
  losses: number;
  winPct: string;
  stat: (side: Side, key: string) => CardStat | undefined;
  /** 構成比の項目。良し悪しは無いので、割合の多い順の順位を色なしで付ける（チーム詳細のシーズン別成績と同じ順位） */
  share: (side: Side, key: string) => CardStat | undefined;
  /** リーグ平均の値（比較ページ・全チームスタッツの「リーグ平均」と同じ leagueRowOf。割合は合計÷合計） */
  league: (side: Side, key: string) => { value: number; text: string } | undefined;
  strengths: CardStat[];
  weaknesses: CardStat[];
  scatter: ScatterPoint[];
}

export interface TeamCardInput {
  teamId: string;
  season: string;
  leagueLabel: string;
  color: string | undefined;
  accent?: string;
  /** レギュラーシーズンの全チームの行（useTeamSeasonRanking の boxRows） */
  rows: readonly AllTeamsRow[];
  /** このチームのレギュラーシーズンの試合ログ */
  logs: readonly TeamGameLog[];
  /** 結果だけの試合（不戦勝など）の行。勝敗にだけ数える（resultOnlyLogsForTeam） */
  resultOnlyLogs: readonly TeamGameLog[];
  /** データの基準日（「2026/12/20」形式。seasonBaseDate） */
  baseDate: string | undefined;
  /** レギュラーシーズンの全日程が終わったか（teamCardSeasonDone） */
  seasonDone: boolean;
  standingsHistory: StandingsSnapshot[] | null;
}

const CATEGORIES = ["traditional", "advanced", "misc", "scoring"] as const;

/**
 * 強み・弱みの候補。families が1つでも重なる項目は、中身が重なるので1つだけ選ぶ（例: TOV と TOV%、TR と DR）。
 * 3P の本数は 3PA だけにする（3PM は 3PA と 3P% の掛け算。試投数はチームの特徴として載せる）。
 * strengthOnly: サイトで良し悪しなしの項目（登録区分別の得点）。多いときだけ特徴として強みに出し、少ないことを弱みにはしない。
 * フリースローの獲得は、わかりやすい FTA（試投数）にそろえる（FTR・FD は入れない）。
 * manyFirst: サイトで良し悪しなしの項目のうち、多い・少ないの両方を特徴として出すもの（SELF3PM・BENCH PTS）。ランキングの並びと同じ多い順の順位をここで付ける（同じ値は同じ順位）。
 * 得点・失点・ORtg・DRtg・NetRtg は、別に大きく出すので候補に入れない
 */
const TRAIT_CANDIDATES: { side: Side; key: string; families: string[]; strengthOnly?: boolean; manyFirst?: boolean }[] = [
  { side: "own", key: "efg", families: ["shoot"] },
  { side: "own", key: "fgpct", families: ["shoot"] },
  { side: "own", key: "ts", families: ["shoot"] },
  { side: "own", key: "2ppct", families: ["2p"] },
  { side: "own", key: "3ppct", families: ["3p"] },
  { side: "own", key: "3pa", families: ["3vol"] },
  { side: "own", key: "ftpct", families: ["ftpct"] },
  { side: "own", key: "fta", families: ["ft"] },
  { side: "own", key: "orbpct", families: ["oreb"] },
  { side: "own", key: "or", families: ["oreb"] },
  { side: "opp", key: "orbpct", families: ["dreb"] },
  { side: "own", key: "dr", families: ["dreb"] },
  { side: "own", key: "tr", families: ["oreb", "dreb"] },
  { side: "own", key: "astpct", families: ["ast"] },
  { side: "own", key: "ast", families: ["ast"] },
  { side: "own", key: "tovpct", families: ["tov"] },
  { side: "own", key: "tov", families: ["tov"] },
  { side: "opp", key: "tovpct", families: ["forcetov"] },
  { side: "own", key: "stl", families: ["stl"] },
  { side: "own", key: "blk", families: ["blk"] },
  { side: "own", key: "f", families: ["foul"] },
  { side: "own", key: "pitp", families: ["paint"] },
  { side: "own", key: "fbps", families: ["fb"] },
  { side: "own", key: "2ndpts", families: ["2nd"] },
  { side: "own", key: "ptsofftov", families: ["offtov"] },
  { side: "opp", key: "efg", families: ["oppshoot"] },
  { side: "opp", key: "fgpct", families: ["oppshoot"] },
  { side: "opp", key: "3ppct", families: ["opp3p"] },
  { side: "opp", key: "fta", families: ["oppft"] },
  { side: "opp", key: "pitp", families: ["opppaint"] },
  { side: "opp", key: "fbps", families: ["oppfb"] },
  { side: "opp", key: "2ndpts", families: ["opp2nd"] },
  { side: "opp", key: "ptsofftov", families: ["oppofftov"] },
  { side: "own", key: "2pa", families: ["2vol"] },
  { side: "opp", key: "2pa", families: ["opp2vol"] },
  { side: "opp", key: "3pa", families: ["opp3vol"] },
  { side: "own", key: "self3m", families: ["self3"], manyFirst: true },
  { side: "own", key: "benchPts", families: ["bench"], manyFirst: true },
  { side: "own", key: "internationalPts3", families: ["class"], strengthOnly: true },
  { side: "own", key: "japanesePts3", families: ["class"], strengthOnly: true },
];

/** 強み・弱みに出す数の上限 */
export const TRAIT_COUNT = 5;
/** 上位は上からこの順位まで、下位は下からこの順位まで。チーム数の約3割（26チームなら8位以内・19位以下、14チームなら4位以内・11位以下） */
export const traitRankRange = (teamCount: number): number => Math.max(1, Math.round(teamCount * 0.3));

/** 途中で打ち切りになった季（残りの試合をしないまま終わった） */
const CUT_SHORT_SEASON = "2019-20";
/** 1クラブのレギュラーシーズンの試合数 */
const REGULAR_GAMES = 60;

/**
 * レギュラーシーズンの全日程が終わったか。サイトの判定（isRegularSeasonComplete）に加えて、全クラブが60試合を終えていれば終わりとする
 * （サイトの判定は、チャンピオンシップの日程が載ってから最初の試合が終わるまで「まだ」になるため）
 */
export function teamCardSeasonDone(input: Parameters<typeof isRegularSeasonComplete>[0] & { teams: readonly { wins: number; losses: number }[] }): boolean {
  return isRegularSeasonComplete(input) || (input.teams.length > 0 && input.teams.every((t) => t.wins + t.losses >= REGULAR_GAMES));
}

/** いつの数字か（画像の右上・ファイル名の末尾） */
export function teamCardStamp(season: string, done: boolean, baseDate: string | undefined): { asOf: string; fileStamp: string } {
  if (season === CUT_SHORT_SEASON) return { asOf: "シーズン途中で終了", fileStamp: "シーズン途中で終了" };
  if (done) return { asOf: "レギュラーシーズン終了時点", fileStamp: "レギュラーシーズン終了時点" };
  const [y, m, d] = (baseDate ?? "").split("/");
  return d ? { asOf: `${y}年${Number(m)}月${Number(d)}日時点`, fileStamp: `${y}-${m!.padStart(2, "0")}-${d.padStart(2, "0")}時点` } : { asOf: "", fileStamp: "" };
}

function buildColumns(season: string, side: Side): Column<AllTeamsRow>[] {
  const perspective: TeamPerspective = side;
  const context = { seasonStartYear: Number(season.split("-")[0]), classPointsSupported: true };
  const foulSplit = foulColumnsSplit([season]);
  return CATEGORIES.flatMap((c) => buildTeamCategoryColumns(c, "perGame", perspective, true, true, foulSplit, context));
}

function formatOf(column: Column<AllTeamsRow>, row: AllTeamsRow): string {
  return column.format ? column.format(row) : String(column.sortValue(row));
}

function labelOf(side: Side, column: Column<AllTeamsRow>): string {
  if (side === "own") return column.label;
  return column.label.startsWith("opp ") ? column.label : `opp ${column.label}`;
}

function record(logs: readonly TeamGameLog[]): { wins: number; losses: number } {
  const wins = logs.filter((g) => g.win).length;
  return { wins, losses: logs.length - wins };
}

export function buildTeamCardModel(input: TeamCardInput): TeamCardModel | null {
  const { teamId, season, rows } = input;
  const row = rows.find((r) => r.team.teamId === teamId);
  if (!row || row.gamesPlayed === 0) return null;
  const columns: Record<Side, Column<AllTeamsRow>[]> = { own: buildColumns(season, "own"), opp: buildColumns(season, "opp") };
  const cache = new Map<string, CardStat | undefined>();
  const stat = (side: Side, key: string): CardStat | undefined => {
    const id = `${side}:${key}`;
    if (cache.has(id)) return cache.get(id);
    const column = columns[side].find((c) => c.key === key);
    let out: CardStat | undefined;
    if (column) {
      const r = teamRanksOf(rows, column, side)?.get(teamId);
      out = {
        key,
        side,
        label: labelOf(side, column),
        text: formatOf(column, row),
        value: Number(column.sortValue(row)),
        rank: r?.rank ?? null,
        total: r?.total ?? rows.length,
        tier: r?.tier ?? null,
        direction: rankDirectionOf(key, side),
      };
    }
    cache.set(id, out);
    return out;
  };

  const share = (side: Side, key: string): CardStat | undefined => {
    const s = stat(side, key);
    const column = columns[side].find((c) => c.key === key);
    if (!s || !column) return s;
    return { ...s, rank: teamRanksOf(rows, column, side, true)?.get(teamId)?.rank ?? null, tier: null };
  };

  const leagueRow = leagueRowOf(rows);
  const league = (side: Side, key: string) => {
    const column = columns[side].find((c) => c.key === key);
    return column && leagueRow ? { value: Number(column.sortValue(leagueRow)), text: formatOf(column, leagueRow) } : undefined;
  };

  // 上位・下位: 上位・下位の約3割（traitRankRange）に入る項目から、1位（弱みは最下位）を先に、残りはリーグ平均からの離れ具合（標準偏差いくつ分か）が大きい順に、5つまで選び、順位の順に並べて出す。
  // 離れ具合は選ぶためだけに使い、画像には出さない
  const played = rows.filter((r) => r.gamesPlayed > 0);
  const traitRange = traitRankRange(played.length);
  const candidates = TRAIT_CANDIDATES.flatMap((c) => {
    const s = stat(c.side, c.key);
    const column = columns[c.side].find((col) => col.key === c.key);
    if (!s || !column) return [];
    const values = played.map((r) => Number(column.sortValue(r))).filter(Number.isFinite);
    const rank = c.manyFirst ? 1 + values.filter((v) => v > s.value).length : s.rank;
    if (rank === null || !Number.isFinite(s.value) || (s.direction === "neutral" && !c.strengthOnly && !c.manyFirst)) return [];
    const mean = values.reduce((p, v) => p + v, 0) / values.length;
    const sd = Math.sqrt(values.reduce((p, v) => p + (v - mean) ** 2, 0) / values.length);
    return sd > 0 ? [{ ...c, s: { ...s, rank }, rank, distance: Math.abs(s.value - mean) / sd }] : [];
  });
  const pick = (good: boolean): CardStat[] => {
    const used = new Set<string>();
    const out: typeof candidates = [];
    const inRange = candidates.filter((c) => (good ? c.rank <= traitRange : !c.strengthOnly && c.rank > played.length - traitRange));
    const edge = (c: (typeof candidates)[number]) => Number(c.rank === (good ? 1 : played.length));
    for (const c of inRange.sort((p, q) => edge(q) - edge(p) || q.distance - p.distance)) {
      if (out.length >= TRAIT_COUNT) break;
      if (c.families.some((f) => used.has(f))) continue;
      c.families.forEach((f) => used.add(f));
      out.push(c);
    }
    out.sort((p, q) => (good ? p.rank - q.rank : q.rank - p.rank) || q.distance - p.distance);
    // 良し悪しなしの項目はサイトでは色なしの順位だが、ここに出すときはほかの項目と同じく上位3位を緑・下位3位を赤にする
    const edge3 = (c: (typeof candidates)[number]) => (good ? c.rank <= 3 : c.rank > played.length - 3);
    return out.map((c) => ((c.strengthOnly || c.manyFirst) && edge3(c) ? { ...c.s, tier: good ? ("top" as const) : ("bottom" as const) } : c.s));
  };
  const strengths = pick(true);
  const weaknesses = pick(false);

  const logs = [...input.logs].sort((a, b) => a.date.localeCompare(b.date) || a.scheduleKey.localeCompare(b.scheduleKey));
  const latest = input.standingsHistory?.length ? input.standingsHistory[input.standingsHistory.length - 1] : undefined;
  const entry = latest?.teams.find((t) => t.teamId === teamId);
  // 勝敗を数える行（結果だけの試合を足したもの）。平均・順位は logs と rows のまま
  const recordLogs = [...logs, ...input.resultOnlyLogs].sort((a, b) => a.date.localeCompare(b.date) || a.scheduleKey.localeCompare(b.scheduleKey));
  // 勝敗はチーム詳細の見出しと同じく順位表の値（結果だけの試合を含む）。順位表に無ければ試合ログの勝敗
  const wins = entry?.wins ?? record(recordLogs).wins;
  const losses = entry?.losses ?? record(recordLogs).losses;
  const extra = record(input.resultOnlyLogs);
  const forfeit = input.resultOnlyLogs.every((g) => (g as { resultOnlyReason?: string }).resultOnlyReason === "forfeit");
  const resultOnlyLabel = forfeit
    ? [extra.wins ? `不戦勝${extra.wins}` : "", extra.losses ? `不戦敗${extra.losses}` : ""].filter(Boolean).join("・")
    : `記録のない試合${input.resultOnlyLogs.length}`;

  const ortg = columns.own.find((c) => c.key === "ortg");
  const drtg = columns.own.find((c) => c.key === "drtg");
  const scatter = ortg && drtg ? rows.filter((r) => r.gamesPlayed > 0).map((r) => ({ teamId: r.team.teamId, ortg: Number(ortg.sortValue(r)), drtg: Number(drtg.sortValue(r)) })) : [];

  return {
    teamId,
    teamName: row.team.teamName,
    shortName: teamShortName(teamId, row.team.teamName),
    color: input.color && /^#[0-9a-fA-F]{6}$/.test(input.color) ? input.color : "#003050",
    accent: input.accent && /^#[0-9a-fA-F]{6}$/.test(input.accent) ? input.accent : "#003050",
    season,
    leagueLabel: input.leagueLabel,
    games: row.gamesPlayed,
    ...teamCardStamp(season, input.seasonDone, input.baseDate),
    resultOnlyLabel,
    resultOnlyNote: resultOnlyLabel ? `${forfeit ? "不戦試合" : "記録のない試合"}は各行に含まない` : "",
    traitRange,
    teamCount: rows.filter((r) => r.gamesPlayed > 0).length,
    wins,
    losses,
    winPct: formatWinPct(wins / Math.max(1, wins + losses)),
    stat,
    share,
    league,
    strengths,
    weaknesses,
    scatter,
  };
}

/** 画像の並び（記事に載せる順）。name はファイル名に入れる短い名前 */
export const TEAM_CARD_PAGES = [
  { id: "map", title: "攻守マップ", name: "攻守マップ" },
  { id: "composition", title: "得点と失点の構成", name: "得点と失点の構成" },
  { id: "traditional", title: "スタッツ Traditional", name: "Traditional" },
  { id: "advanced", title: "スタッツ Advanced", name: "Advanced" },
  { id: "misc", title: "スタッツ Misc", name: "Misc" },
  { id: "scoring", title: "スタッツ Scoring", name: "Scoring" },
  { id: "leaders", title: "チーム内リーダー", name: "チーム内リーダー" },
  { id: "oncourt", title: "オンザコートとラインナップ", name: "オンザコートとラインナップ" },
  { id: "conditions", title: "条件別の勝敗", name: "条件別の勝敗" },
  { id: "flow", title: "試合の流れ別の勝敗", name: "試合の流れ別の勝敗" },
] as const;

export type TeamCardPageId = (typeof TEAM_CARD_PAGES)[number]["id"];

/** 「2026-27_宇都宮ブレックス_01_攻守マップ_2026-12-20時点.png」。番号は保存後に順番どおり並ぶように付ける */
export function teamCardFilename(model: TeamCardModel, index: number, ext: string): string {
  const safe = (s: string) => s.replace(/[\\/:*?"<>|\s]/g, "");
  return [model.season, safe(model.teamName), String(index + 1).padStart(2, "0"), TEAM_CARD_PAGES[index]!.name, model.fileStamp].filter(Boolean).join("_") + "." + ext;
}
