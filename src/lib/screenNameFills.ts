// 画面専用の「氏名を手で補う一覧」（DESIGN.md 253章）。試合を読み込んだ画面側（unknownPlayer.ts）だけが読み、集計は読まないので保存キーは変わらない。
// 過去シーズンを作り直すときに、集計でも使う一覧（shared/boxscoreNameFills.ts）へ移す。
// 505621 は行に選手IDがあるので集計の数字には今も入っている（移すときは、applyBoxscoreNameFills がIDのある行の氏名も補うようにする必要がある）。

import type { BoxscoreNameFill } from "../../shared/boxscoreNameFills";

export const SCREEN_NAME_FILLS: readonly BoxscoreNameFill[] = [
  {
    season: "2025-26",
    scheduleKey: "505621",
    teamId: "718",
    playerNo: "1",
    playerId: "51000515",
    // 当時の公式の表記（後の季の選手マスタは「ラウリー・アルキンズ」）
    name: "ラウル・アルキンズ",
    source: "神戸の契約発表 https://www.storks.jp/news/detail/id=18829 ・同じ季の公式記録 https://www.bleague.jp/game_detail/?ScheduleKey=505712",
  },
];

export function screenNameFill(season: string, scheduleKey: string, teamId: string | null | undefined, playerNo: string | null | undefined): BoxscoreNameFill | undefined {
  const no = (playerNo ?? "").trim();
  return SCREEN_NAME_FILLS.find((f) => f.season === season && f.scheduleKey === scheduleKey && f.teamId === (teamId ?? "") && f.playerNo === no);
}
