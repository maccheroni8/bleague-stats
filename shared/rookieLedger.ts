// 2026-27 以降のルーキーの台帳（手で足せる）。判定（shared/rookieEligibility.ts）に**足す**だけで、判定そのものは変えない。
//
// ・B.PREMIER: 判定で外れた選手だけをここに足す（判定との差を埋める）。
// ・B.ONE: ルーキーの区分がまだ無いので、ここに書いた選手だけがルーキー（2026-27 はプロ契約の適用が今季からなので、
//   ドラフト候補の一覧の選手は、過去に特別指定選手などで出場した記録があってもルーキー。一覧に無い特別指定選手などは足さない）。
// ・足し方: 下の LEDGER に1行足す（season・league・playerId〔選手マスタのID〕・name・note）。次の `npm run build:data` で反映される。
//   確認は `npm run validate:rookie-eligibility`（台帳の選手が、そのシーズン・リーグの名簿にいるか）。
// ・**この台帳は保存キーの対象外**: shared/types.ts・scripts/aggregate.ts から import されない。ここを書き換えても過去シーズンの作り直しは起きない。
//   2025-26 以前のシーズンは足さない（検証で失敗する）。

export interface RookieLedgerEntry {
  season: string;
  league: "premier" | "one";
  playerId: string;
  /** 選手マスタの登録名（見やすさのため。判定には使わない） */
  name: string;
  note: string;
}

/** 台帳に足せる最初のシーズン */
export const ROOKIE_LEDGER_FIRST_SEASON = "2026-27";

export const ROOKIE_LEDGER: readonly RookieLedgerEntry[] = [
  { season: "2026-27", league: "premier", playerId: "51000563", name: "松野 遥弥", note: "B.LEAGUE DRAFT 2026 の指名選手（広島）。2025-26 に鹿児島（B2）の所属履歴があり、判定では「先にB2で登録」として外れていたため足した" },
  { season: "2026-27", league: "premier", playerId: "51000342", name: "阿部 真冴橙", note: "ドラフトのユース優先交渉権で U22 登録枠（仙台）。判定では2023-24からの所属で延長が切れていたため足した" },
  { season: "2026-27", league: "one", playerId: "51000606", name: "石川 響太郎", note: "B.LEAGUE DRAFT 2026 の候補選手" },
  { season: "2026-27", league: "one", playerId: "51000570", name: "植田 碧羽", note: "B.LEAGUE DRAFT 2026 の候補選手" },
  { season: "2026-27", league: "one", playerId: "54143", name: "内山 晴輝", note: "B.LEAGUE DRAFT 2026 の候補選手" },
  { season: "2026-27", league: "one", playerId: "51000614", name: "小川 大新", note: "B.LEAGUE DRAFT 2026 の候補選手" },
  { season: "2026-27", league: "one", playerId: "51000663", name: "オドゲレル トルガ", note: "B.LEAGUE DRAFT 2026 の候補選手" },
  { season: "2026-27", league: "one", playerId: "51000596", name: "金友 蓮", note: "B.LEAGUE DRAFT 2026 の候補選手" },
  { season: "2026-27", league: "one", playerId: "51000609", name: "君座 武志", note: "B.LEAGUE DRAFT 2026 の候補選手" },
  { season: "2026-27", league: "one", playerId: "54142", name: "河野 圭佑", note: "B.LEAGUE DRAFT 2026 の候補選手" },
  { season: "2026-27", league: "one", playerId: "51000575", name: "今野 海輝", note: "B.LEAGUE DRAFT 2026 の候補選手" },
  { season: "2026-27", league: "one", playerId: "51000594", name: "佐伯 崚介", note: "B.LEAGUE DRAFT 2026 の候補選手" },
  { season: "2026-27", league: "one", playerId: "51000589", name: "佐古 竜誠", note: "B.LEAGUE DRAFT 2026 の候補選手" },
  { season: "2026-27", league: "one", playerId: "34423", name: "島﨑 輝", note: "B.LEAGUE DRAFT 2026 の候補選手" },
  { season: "2026-27", league: "one", playerId: "54145", name: "清水 愛葉", note: "B.LEAGUE DRAFT 2026 の候補選手" },
  { season: "2026-27", league: "one", playerId: "37809", name: "ジャンバルボ 海斗", note: "B.LEAGUE DRAFT 2026 の候補選手" },
  { season: "2026-27", league: "one", playerId: "52471", name: "髙木 涼", note: "B.LEAGUE DRAFT 2026 の候補選手" },
  { season: "2026-27", league: "one", playerId: "51000439", name: "塚本 智裕", note: "B.LEAGUE DRAFT 2026 の候補選手" },
  { season: "2026-27", league: "one", playerId: "51000593", name: "月岡 熙", note: "B.LEAGUE DRAFT 2026 の候補選手" },
  { season: "2026-27", league: "one", playerId: "51000592", name: "針間 大知", note: "B.LEAGUE DRAFT 2026 の候補選手" },
  { season: "2026-27", league: "one", playerId: "34704", name: "久岡 賢太郎", note: "B.LEAGUE DRAFT 2026 の候補選手" },
  { season: "2026-27", league: "one", playerId: "54098", name: "福田 健人", note: "B.LEAGUE DRAFT 2026 の候補選手" },
  { season: "2026-27", league: "one", playerId: "51000588", name: "堀 陽稀", note: "B.LEAGUE DRAFT 2026 の候補選手" },
  { season: "2026-27", league: "one", playerId: "34615", name: "宮本 龍世", note: "B.LEAGUE DRAFT 2026 の候補選手" },
  { season: "2026-27", league: "one", playerId: "51000444", name: "山本 愛哉", note: "B.LEAGUE DRAFT 2026 の候補選手" },
];

/**
 * ユース育成特別枠（18歳以下の選手）の台帳。ルーキーとは別の区分で、ルーキーとは重ならない
 * （判定・台帳でルーキーに入った選手でも、ここにいればルーキーから外れる。集計 scripts/aggregate-rookie-eligibility.ts）。
 * 足し方はルーキーの台帳と同じ（season・league・playerId・name・note）。2026-27 以降だけ。
 */
export const YOUTH_LEDGER: readonly RookieLedgerEntry[] = [
  { season: "2026-27", league: "premier", playerId: "47407", name: "矢作 拓真", note: "ユース育成特別枠（三河）" },
  { season: "2026-27", league: "premier", playerId: "51000564", name: "深水 虎太郎", note: "ユース育成特別枠（千葉J）" },
  { season: "2026-27", league: "premier", playerId: "51000605", name: "佐藤 瑠一シャンドレイ", note: "ユース育成特別枠（滋賀）" },
  { season: "2026-27", league: "premier", playerId: "51000692", name: "山本 大扇", note: "ユース育成特別枠（大阪）" },
  { season: "2026-27", league: "premier", playerId: "55000974", name: "小松 亮太", note: "ユース育成特別枠（秋田）" },
  { season: "2026-27", league: "premier", playerId: "55000981", name: "プラット 聖也", note: "ユース育成特別枠（長崎）" },
];

export function rookieLedgerIds(league: "premier" | "one", season: string): string[] {
  return ROOKIE_LEDGER.filter((e) => e.league === league && e.season === season).map((e) => e.playerId);
}
