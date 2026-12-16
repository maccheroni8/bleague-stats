// Scoring の表の列の並びと「まとまり」（画面専用。DESIGN.md 539章）。
// 左から ショットゾーン → チーム内シェア → 得点内訳 → アシスト・セルフ → ショット分布。G・MIN・PTS などまとまりの無い列は元の位置（左）のまま。
// 列の元の定義のうち playerSeasonBoxscore.ts は保存キーの対象なので書き換えず、読み込んだあとに並べ替えて印（group）を付ける。
// このファイルを保存キーの対象のファイルから import しないこと。

export type ScoringGroup = "zone" | "share" | "points" | "assist" | "mix";
/** 選手の列か、チームの列か（%3PM などは同じキーで意味が違う。選手＝チーム内シェア、チーム＝ショット分布） */
export type ScoringEntity = "player" | "team";

export interface Grouped {
  group?: ScoringGroup;
}

const GROUP_ORDER: readonly ScoringGroup[] = ["zone", "share", "points", "assist", "mix"];
/** ショットゾーンのまとまりの中の並び */
const ZONE_KEYS: readonly string[] = ["paint2m", "paint2a", "paint2pct", "mid2m", "mid2a", "mid2pct", "pc"];
const SHARE_KEYS = ["pctpts", "pctfgm", "pctfga", "pct3pm", "pct3pa", "pct2pm", "pct2pa", "pctftm", "pctfta"];
const POINTS_KEYS = [
  "pitppct", "midptspct", "pct3p", "pctft", "pct2p", "fbppct", "2ndptspct", "ptsofftovpct",
  // ベンチ・スタメン・登録区分別の得点と割合（チームの表。画面ごとにキーが違う）
  "pctbenchpts", "pctstarterpts", "benchptspct", "starterptspct", "benchPtsShare", "starterPtsShare",
  "japanesePts3", "internationalPts3", "japanesePtsShare3", "internationalPtsShare3",
  "pctjapanese3", "pctinternational3", "pctforeign3", "pctnaturalizedAsia3",
];
const ASSIST_KEYS = [
  "pct2pmast", "pct2pmself", "pct3pmast", "pct3pmself",
  "ast2m", "ast3m", "astftm", "self2m", "self3m", "selfftm", "astfgm", "selffgm", "astpts", "selfpts",
  "pct2mast", "pct2mself", "pct3mast", "pct3mself", "pctftmast", "pctftmself", "pctfgmast", "pctfgmself",
  "pctptsasted", "pctptsself",
];
const PLAYER_MIX_KEYS = ["pct3pmown", "pct3paown", "pctpaint2mown", "pctpaint2aown", "pctmid2mown", "pctmid2aown"];
const TEAM_MIX_KEYS = ["pct3pm", "pct3pa", "pct2pm", "pct2pa", "pctopa", "pctpaint2m", "pctpaint2a", "pctmid2m", "pctmid2a"];

export function scoringGroupOf(key: string, entity: ScoringEntity): ScoringGroup | undefined {
  if (ZONE_KEYS.includes(key)) return "zone";
  if (entity === "team" ? TEAM_MIX_KEYS.includes(key) : PLAYER_MIX_KEYS.includes(key)) return "mix";
  if (entity === "player" && SHARE_KEYS.includes(key)) return "share";
  if (POINTS_KEYS.includes(key)) return "points";
  if (ASSIST_KEYS.includes(key)) return "assist";
  return undefined;
}

const rankOf = (c: Grouped) => (c.group ? GROUP_ORDER.indexOf(c.group) + 1 : 0);

/** まとまりの順に並べる（まとまりの中は今の並びのまま。ショットゾーンだけ ZONE_KEYS の順）。渡した配列をその場で並べ替え、印を付ける */
export function arrangeScoringInPlace<T extends { key: string }>(cols: T[], entity: ScoringEntity): T[] {
  const tagged = cols as (T & Grouped)[];
  for (const c of tagged) c.group = scoringGroupOf(c.key, entity);
  // Array.prototype.sort は安定なので、同じまとまりの中の並びは変わらない
  tagged.sort((a, b) => rankOf(a) - rankOf(b) || (a.group === "zone" ? ZONE_KEYS.indexOf(a.key) - ZONE_KEYS.indexOf(b.key) : 0));
  return cols;
}

/** arrangeScoringInPlace の、元の配列と列を変えない版 */
export function arrangeScoringColumns<T extends { key: string }>(cols: readonly T[], entity: ScoringEntity): (T & Grouped)[] {
  return arrangeScoringInPlace(
    cols.map((c) => ({ ...c })),
    entity,
  );
}

export const groupOfColumn = (c: unknown): ScoringGroup | undefined => (c as Grouped | undefined)?.group;

/** まとまりの境目（この列の左に縦の線を引く） */
export function isGroupStart(cols: readonly unknown[], i: number): boolean {
  const g = groupOfColumn(cols[i]);
  return groupOfColumn(cols[i - 1]) !== g && (g !== undefined || groupOfColumn(cols[i - 1]) !== undefined);
}
export const groupStartClass = (cols: readonly unknown[], i: number): string => (isGroupStart(cols, i) ? "col-group-start" : "");

export interface ScoringGroupRun {
  group?: ScoringGroup;
  label: string;
  start: number;
  span: number;
}

const LABELS: Record<ScoringGroup, string> = {
  zone: "ショットゾーン",
  share: "チーム内シェア",
  points: "得点内訳",
  assist: "アシスト・セルフ",
  mix: "ショット分布",
};

export function scoringGroupLabel(group: ScoringGroup, keys: readonly string[]): string {
  return group === "zone" && keys.includes("pc") ? "ショットゾーン・PC" : LABELS[group];
}

/** 見出しの上の段の、まとまりごとの並び（まとまりの無い列は1列ずつ） */
export function scoringGroupRuns(cols: readonly { key: string }[]): ScoringGroupRun[] {
  const runs: ScoringGroupRun[] = [];
  cols.forEach((c, i) => {
    const g = groupOfColumn(c);
    const last = runs[runs.length - 1];
    if (g !== undefined && last?.group === g) last.span++;
    else runs.push({ group: g, label: "", start: i, span: 1 });
  });
  for (const r of runs) if (r.group) r.label = scoringGroupLabel(r.group, cols.slice(r.start, r.start + r.span).map((c) => c.key));
  return runs;
}

export const hasScoringGroups = (cols: readonly unknown[]): boolean => cols.some((c) => groupOfColumn(c) !== undefined);
