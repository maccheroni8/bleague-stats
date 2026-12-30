// 選手名の表記をそろえる共通部分（集計と画面で使う。DESIGN.md 222章）。
// 公式の選手名には、全角空白（「金丸　晃輔」）・連続した空白・前後の空白が混ざる（2016-17に多い）。表では常に半角の空白1つにそろえる。
// 複数のシーズンをまたぐ表（歴代・通算など）は、選手マスタの今の登録名にそろえる。

/** 空白（全角・連続・前後）を半角の空白1つにそろえる */
export function normalizePlayerName(name: string): string {
  return name.replace(/[\s　 ]+/g, " ").trim();
}

/** 選手ID → 今の登録名（選手マスタの名前。空白をそろえたもの）。マスタに無い選手は含まれない */
export function currentPlayerNames(master: readonly { playerId: string; name: string }[]): Map<string, string> {
  const names = new Map<string, string>();
  for (const p of master) {
    const name = normalizePlayerName(p.name);
    if (name) names.set(p.playerId, name);
  }
  return names;
}

/**
 * シーズンの選手名を「そのシーズンで最後に出た試合の名前」にする最初のシーズン（DESIGN.md 591章）。
 * 2025-26 以前は、試合のファイルを名前の順（文字の順）に読んで最初に出た試合の名前のまま（公開している名前を変えない）
 */
export const LATEST_SEASON_NAME_FIRST_SEASON = "2026-27";

/** 名前の元にした試合 */
export interface SeasonNameSource {
  name: string;
  date: string;
  scheduleKey: string;
}

/**
 * シーズンの選手名を1試合ぶん進める。集計が選手ごとに、読んだ試合の順に呼ぶ（出場しなかった試合も、名前が載っていれば数える）。
 * 2026-27 以降は、いちばん新しい試合（日付、同じ日なら試合IDの大きいほう）の名前。読む順番によらず同じ結果になる。
 * 2025-26 以前は、最初に渡された試合の名前のまま。名前が空の行は使わない（それしか無い選手は空のまま）
 */
export function nextSeasonName(season: string, current: SeasonNameSource | undefined, game: { date: string; scheduleKey: string }, rawName: string | null | undefined): SeasonNameSource {
  const next: SeasonNameSource = { name: normalizePlayerName(rawName ?? ""), date: game.date, scheduleKey: String(game.scheduleKey) };
  if (!current) return next;
  if (season < LATEST_SEASON_NAME_FIRST_SEASON || !next.name) return current;
  if (!current.name) return next;
  const order = next.date.localeCompare(current.date) || Number(next.scheduleKey) - Number(current.scheduleKey);
  return order > 0 ? next : current;
}
