/**
 * チームを選ぶ欄の並び（DESIGN.md 585章）。bleague.jp のチームの選択欄と同じ、都道府県番号順（北海道→沖縄）。
 * 同じ都道府県の中も公式の順。順位表・ランキング・図など、数字や順位で並ぶ所には使わない。
 *
 * チームを選ぶ欄を足すときは必ずここを通す。クラブが増えたら下の一覧の本拠地の位置に足す
 * （足し忘れたクラブは一覧の最後に出て、`npm run validate:team-order` が失敗する）。
 */

/** 本拠地の都道府県番号の順。1行が1都道府県 */
export const TEAM_ORDER: readonly string[] = [
  "702", // 01 北海道
  "708", // 02 青森
  "709", // 03 岩手
  "692", // 04 宮城（仙台）
  "693", // 05 秋田
  "710", // 06 山形
  "711", // 07 福島
  "712", // 08 茨城
  "703", // 09 栃木（宇都宮）
  "713", // 10 群馬
  "745", "744", // 11 埼玉（越谷・埼玉）
  "2486", "704", // 12 千葉（A千葉・千葉J）
  "706", "726", "2725", "715", "2727", "749", // 13 東京（A東京・SR東京・東京U・東京Z・立川・八王子）
  "727", "694", "714", // 14 神奈川（川崎・横浜BC・横浜EX）
  "695", // 15 新潟
  "696", // 16 富山
  "750", // 17 石川（金沢）
  "2891", // 18 福井
  "716", // 20 長野（信州）
  "1363", // 21 岐阜
  "1637", // 22 静岡
  "697", "728", "717", "729", // 23 愛知（三遠・三河・FE名古屋・名古屋D）
  "698", // 25 滋賀
  "699", // 26 京都
  "700", // 27 大阪
  "718", // 28 兵庫（神戸・旧 西宮）
  "719", // 29 奈良
  "720", // 32 島根
  "1639", // 33 岡山
  "721", // 34 広島
  "2890", // 36 徳島
  "722", // 37 香川
  "723", // 38 愛媛
  "753", // 40 福岡
  "1638", // 41 佐賀
  "2488", // 42 長崎
  "724", // 43 熊本
  "725", // 46 鹿児島
  "701", // 47 沖縄（琉球）
];

/** 本拠地の都道府県が変わったクラブ。`through` までのシーズンは `before` の直前に並べる */
export const PAST_HOMES: readonly { teamId: string; through: string; before: string }[] = [
  // 横浜エクセレンスは 2019-20 まで東京エクセレンス（公式の当時の選択欄は東京の先頭側）
  { teamId: "714", through: "2019-20", before: "2725" },
];

const RANK = new Map(TEAM_ORDER.map((id, i) => [id, i]));

/** 並びの位置。`season` が null は複数のシーズンをまとめた欄（いちばん新しい本拠地）。一覧に無いクラブは最後 */
export function teamOrderRank(teamId: string, season: string | null): number {
  const past = season === null ? undefined : PAST_HOMES.find((p) => p.teamId === teamId && season <= p.through);
  if (past) return RANK.get(past.before)! - 0.5;
  return RANK.get(teamId) ?? TEAM_ORDER.length;
}

export function compareTeamOrder(season: string | null): (a: string, b: string) => number {
  return (a, b) => teamOrderRank(a, season) - teamOrderRank(b, season) || a.localeCompare(b, "en", { numeric: true });
}

/** 渡した一覧を書き換えずに、並べ直した写しを返す */
export function sortByTeamOrder<T>(list: readonly T[], idOf: (item: T) => string, season: string | null): T[] {
  const compare = compareTeamOrder(season);
  return [...list].sort((a, b) => compare(idOf(a), idOf(b)));
}
