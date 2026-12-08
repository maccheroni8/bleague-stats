// 入替戦（B1・B2入替戦、B2・B3入替戦）の試合の一覧と、どのリーグの日程に出すか（DESIGN.md 506-10章）。
//
// 生データは data/{season}/replacement/games/{ScheduleKey}.json.gz（scripts/scrape-replacement.ts。元データ A・保存キーの対象外）。
// 集計（aggregate.ts など）は読まないので、入替戦はレギュラーシーズン・プレーオフの成績・順位・ランキング・記録・試合ログには入らない。
// 画面では「入替戦」の試合として、日程と試合詳細にだけ出す。
//
// どのリーグで数えるか（2026-12-08 ユーザーの確定・案A）:
//   B1・B2入替戦 … 両チームとも、その季に所属していたリーグで数える。B1 のチームは旧B1（B.PREMIER の過去シーズン）、
//                  B2 のチームは B.ONE（旧B2）。同じ試合が両方のリーグの日程に出る。
//   B2・B3入替戦 … B.ONE（旧B2）だけ（B3 の記録は持っていない）。
// 2018-19 の B1・B2入替戦の枠（4111）は行われなかった（公式のページが「未定 VS 未定」）ので載せない。2019-20 は入替戦なし。
// B1残留プレーオフ（2016-17 だけ。B1 の下位4チームの大会。DESIGN.md 506-12章）も、入替戦と同じ扱い（日程と試合詳細だけ・成績に入れない）で
// この一覧に載せる。日程の札は「残留プレーオフ」。旧B1（B.PREMIER）の日程だけに出す。1回戦の富山-仙台は2連勝で決まり、3試合目（1312）は行われていない。
// 1315 は1回戦の3試合目で、前後半5分の特別な試合。
// このファイルは画面と検証（scripts/validate-replacement-games.ts）だけが読む（保存キーの対象外）。試合を足したら validate:replacement-games を通す。
/** リーグ（src/lib/data.ts の League と同じ値。検証スクリプトからも読むので、data.ts を読まずにここで書く） */
type League = "premier" | "one";

export type ReplacementKind = "B1・B2入替戦" | "B2・B3入替戦" | "B1残留プレーオフ";

export interface ReplacementGame {
  season: string;
  scheduleKey: string;
  kind: ReplacementKind;
  /** この試合を日程に出すリーグ（案A。所属していたリーグ） */
  leagues: League[];
}

export const REPLACEMENT_GAMES: readonly ReplacementGame[] = [
  { season: "2016-17", scheduleKey: "1310", kind: "B1残留プレーオフ", leagues: ["premier"] },
  { season: "2016-17", scheduleKey: "1311", kind: "B1残留プレーオフ", leagues: ["premier"] },
  { season: "2016-17", scheduleKey: "1313", kind: "B1残留プレーオフ", leagues: ["premier"] },
  { season: "2016-17", scheduleKey: "1314", kind: "B1残留プレーオフ", leagues: ["premier"] },
  { season: "2016-17", scheduleKey: "1315", kind: "B1残留プレーオフ", leagues: ["premier"] },
  { season: "2016-17", scheduleKey: "1334", kind: "B1残留プレーオフ", leagues: ["premier"] },
  { season: "2016-17", scheduleKey: "1338", kind: "B1・B2入替戦", leagues: ["premier", "one"] },
  { season: "2017-18", scheduleKey: "2720", kind: "B1・B2入替戦", leagues: ["premier", "one"] },
  { season: "2017-18", scheduleKey: "2721", kind: "B2・B3入替戦", leagues: ["one"] },
  { season: "2018-19", scheduleKey: "4112", kind: "B2・B3入替戦", leagues: ["one"] },
];

/** 日程・試合詳細での試合の種類の名前（入替戦） */
export const REPLACEMENT_LABEL = "入替戦";

/** 日程の札の名前（入替戦は「入替戦」、B1残留プレーオフは「残留プレーオフ」） */
export function replacementBadgeLabel(kind: ReplacementKind): string {
  return kind === "B1残留プレーオフ" ? "残留プレーオフ" : REPLACEMENT_LABEL;
}

/** その季・そのリーグの日程に出す入替戦 */
export function replacementGamesFor(season: string, league: League): ReplacementGame[] {
  return REPLACEMENT_GAMES.filter((g) => g.season === season && g.leagues.includes(league));
}

/** 入替戦の試合なら一覧の行、そうでなければ undefined（ScheduleKey は季をまたいで重ならない） */
export function replacementGameOf(season: string, scheduleKey: string): ReplacementGame | undefined {
  return REPLACEMENT_GAMES.find((g) => g.season === season && g.scheduleKey === scheduleKey);
}
