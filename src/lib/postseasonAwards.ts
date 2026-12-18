// ポストシーズンの個人賞（チャンピオンシップMVP・ファイナル賞・プレーオフMVP）の一覧（DESIGN.md 544章）。
//
// 個人ページの「受賞歴」（data/player-awards.json。毎月、全選手の個人ページから取り直して上書きする）にはこの3つが載らないので、
// 公式の発表（bleague.jp のお知らせ・表彰ページ）で確かめた受賞者を、選手IDを付けてここに手で持つ。
// 読むとき（fetchPlayerAwards）に data/player-awards.json（B.PREMIER）・data/one/player-awards.json（B.ONE）へ足す。
// データのファイルにしないのは、player-awards.json が過去シーズンの保存キーの入力に入っていて、足すと全シーズンの作り直しになるため。
//
// 年: 2019-20 は新型コロナで中止のため無し。
// ・チャンピオンシップMVP＝公式の「チャンピオンシップ最優秀選手賞(MVP)」。B1 → B.PREMIER のファイナルまでの全体の最優秀選手
// ・ファイナル賞＝公式の「日本生命ファイナル賞」「ファイナル賞」。ファイナルで最も印象的なプレーをした選手（2020-21 から）
// ・プレーオフMVP＝旧B2・B.ONE の「B2 PLAYOFFS 最優秀選手賞(MVP)」（2016-17 の公式表彰式の一覧では「チャンピオンシップ最優秀選手賞」と書かれている）
import type { PlayerAwardEntry, PlayerAwardsFile } from "../../shared/types.ts";

export const CS_MVP_NAME = "チャンピオンシップMVP";
export const FINAL_AWARD_NAME = "ファイナル賞";
export const PLAYOFF_MVP_NAME = "プレーオフMVP";

export interface PostseasonAward {
  season: string;
  /** 選手マスタの選手ID（その季・そのチームのボックススコアの選手IDと一致を確認済み） */
  playerId: string;
  /** 受賞時の表記（確認用。画面は選手マスタの名前を使う） */
  name: string;
  /** 受賞時の所属クラブ（確認用） */
  club: string;
}

/** B1・B.PREMIER のチャンピオンシップMVP */
export const CS_MVPS: PostseasonAward[] = [
  { season: "2016-17", playerId: "8500", name: "古川 孝敏", club: "栃木" },
  { season: "2017-18", playerId: "9037", name: "田中 大貴", club: "A東京" },
  { season: "2018-19", playerId: "12577", name: "馬場 雄大", club: "A東京" },
  { season: "2020-21", playerId: "26921", name: "セバスチャン・サイズ", club: "千葉J" },
  { season: "2021-22", playerId: "8589", name: "比江島 慎", club: "宇都宮" },
  { season: "2022-23", playerId: "22399", name: "アレン・ダーラム", club: "琉球" },
  { season: "2023-24", playerId: "8504", name: "山崎 稜", club: "広島" },
  { season: "2024-25", playerId: "33085", name: "D.J・ニュービル", club: "宇都宮" },
  { season: "2025-26", playerId: "51000379", name: "イ ヒョンジュン", club: "長崎" },
];

/** B1・B.PREMIER のファイナル賞（2020-21 から） */
export const FINAL_AWARDS: PostseasonAward[] = [
  { season: "2020-21", playerId: "9055", name: "富樫 勇樹", club: "千葉J" },
  { season: "2021-22", playerId: "8529", name: "鵤 誠司", club: "宇都宮" },
  { season: "2022-23", playerId: "22497", name: "コー・フリッピン", club: "琉球" },
  { season: "2023-24", playerId: "5100000023", name: "中村 拓人", club: "広島" },
  { season: "2024-25", playerId: "33085", name: "D.J・ニュービル", club: "宇都宮" },
  { season: "2025-26", playerId: "12577", name: "馬場 雄大", club: "長崎" },
];

/** 旧B2・B.ONE のプレーオフMVP（2024-25 は決勝GAME3が中止で、理事会が千葉・富山の同時優勝とし、MVPを黒川 虎徹に決定） */
export const PLAYOFF_MVPS: PostseasonAward[] = [
  { season: "2016-17", playerId: "8538", name: "道原 紀晃", club: "西宮" },
  { season: "2017-18", playerId: "9316", name: "ジョシュ・ペッパーズ", club: "福岡" },
  { season: "2018-19", playerId: "8722", name: "石川 海斗", club: "信州" },
  { season: "2020-21", playerId: "18441", name: "トレイ・ジョーンズ", club: "群馬" },
  { season: "2021-22", playerId: "10834", name: "アンドリュー・ランダル", club: "FE名古屋" },
  { season: "2022-23", playerId: "8510", name: "西川 貴之", club: "佐賀" },
  { season: "2023-24", playerId: "9383", name: "ジャスティン・バーレル", club: "滋賀" },
  { season: "2024-25", playerId: "51000359", name: "黒川 虎徹", club: "A千葉" },
  { season: "2025-26", playerId: "51000317", name: "ヨーリ・チャイルズ", club: "神戸" },
];

function addAll(file: PlayerAwardsFile, awardName: string, list: PostseasonAward[]): void {
  for (const a of list) {
    const entries = file[a.playerId] ?? [];
    // 公式の個人ページが将来この賞を載せるようになっても二重にならない
    if (!entries.some((e) => e.season === a.season && e.name === awardName)) {
      const entry: PlayerAwardEntry = { season: a.season, name: awardName };
      entries.push(entry);
    }
    file[a.playerId] = entries;
  }
}

/** 個人賞のファイル（リーグごと）に、ポストシーズンの個人賞を足した新しいオブジェクトを返す（元は変えない） */
export function withPostseasonAwards(file: PlayerAwardsFile, league: "premier" | "one"): PlayerAwardsFile {
  const out: PlayerAwardsFile = {};
  for (const [id, list] of Object.entries(file)) out[id] = [...list];
  if (league === "one") {
    addAll(out, PLAYOFF_MVP_NAME, PLAYOFF_MVPS);
  } else {
    addAll(out, CS_MVP_NAME, CS_MVPS);
    addAll(out, FINAL_AWARD_NAME, FINAL_AWARDS);
  }
  return out;
}
