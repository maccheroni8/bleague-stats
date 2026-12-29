// 同じ人に公式の選手IDが2つ付いていて、元データの側で今のIDに1つにまとめた選手（DESIGN.md 586-2章）。
//
// ・取り込み（scripts/lib/playerIdCorrections.ts）: 下の「選手・シーズン・チーム・名前」がすべて合う行だけ、古いIDを今のIDに直してから保存する
// ・名簿の取得（scripts/scrape-roster.ts）: 公式の一覧に古いIDで載っても、今のIDの選手として扱う（選手マスタに古いIDの行を足さない）
// ・画面（src/lib/playerIdAlias.ts）: 古いIDの選手ページのURLを開いたら、今のIDのページへ移す
//
// 元データに古いIDは残っていないので、画面で2つのIDのファイルを足し合わせる PLAYER_ID_ALIASES（島﨑 輝）とは別の一覧にしてある。
// 保存キーの対象のコード（集計）からは読まない。

export interface MergedPlayerId {
  oldId: string;
  /** 今のID（公式の選手ページに全部の経歴が載っているほう） */
  newId: string;
  /** 公式の試合の記録の選手名（空白は比べるときに外す） */
  name: string;
  /** 古いIDで記録されているシーズン・チーム（これ以外の試合では直さない） */
  season: string;
  teamId: string;
  note: string;
}

export const MERGED_PLAYER_IDS: readonly MergedPlayerId[] = [
  { oldId: "33044", newId: "8666", name: "德川 慎之介", season: "2021-22", teamId: "1638", note: "佐賀（B2）の 2021-10-23〜2022-05-07 の46試合" },
  { oldId: "51000107", newId: "26909", name: "クリス・オトゥーレ", season: "2021-22", teamId: "719", note: "奈良（B2）の 2021-12-03〜2022-03-27 の28試合" },
  { oldId: "5100000064", newId: "26876", name: "青木 龍史", season: "2021-22", teamId: "700", note: "大阪（B1）の 2021-10-02〜2022-03-26 の37試合" },
];

const OLD_TO_NEW = new Map(MERGED_PLAYER_IDS.map((m) => [m.oldId, m.newId]));

/** まとめた選手の古いIDなら今のIDを返す（それ以外はそのまま） */
export function mergedPlayerId(id: string): string {
  return OLD_TO_NEW.get(id) ?? id;
}
