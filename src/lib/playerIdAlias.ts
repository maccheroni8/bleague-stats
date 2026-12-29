// 同じ人なのに公式の選手IDが2つある選手を、画面で1人にまとめる（DESIGN.md 486章）。
// 元データ・集計は書き換えない（保存キーの対象のファイルに触れない）。読み込みの出口（data.ts）で、古いIDを新しいIDに読み替える。
//
// ・players.json の行・試合ログ（player-games/{ID}.json）・試合の生データの選手IDを、新しいIDとして出す
// ・古いIDの選手ページを開いたら、新しいIDのページへ移す（App.tsx）
// ・足し方: 下の PLAYER_ID_ALIASES に1行足す（oldId・newId・name・note）
// ・元データの側で1つにまとめた選手（德川 慎之介・クリス・オトゥーレ・青木 龍史）は shared/mergedPlayerIds.ts。
//   古いIDのファイルはもう無いので、ここでは古いIDのURLの読み替えだけに使う（sourcePlayerIds には入れない）

import { mergedPlayerId } from "../../shared/mergedPlayerIds.ts";

export interface PlayerIdAlias {
  oldId: string;
  newId: string;
  name: string;
  note: string;
}

export const PLAYER_ID_ALIASES: readonly PlayerIdAlias[] = [
  {
    oldId: "51000595",
    newId: "34423",
    name: "島﨑 輝",
    note: "同じ人（生年月日が同じ・2025-26 は静岡〔旧B2。表記は「島崎」〕、2026-27 はさいたま）。2026-11-29 にユーザーが決定",
  },
];

const OLD_TO_NEW = new Map(PLAYER_ID_ALIASES.map((a) => [a.oldId, a.newId]));

/** 古いIDなら新しいIDに読み替える（それ以外はそのまま） */
export function canonicalPlayerId(id: string): string {
  return OLD_TO_NEW.get(id) ?? mergedPlayerId(id);
}

/** その選手のデータが入っているIDすべて（新しいID・それに読み替える古いID） */
export function sourcePlayerIds(id: string): string[] {
  const canonical = canonicalPlayerId(id);
  return [canonical, ...PLAYER_ID_ALIASES.filter((a) => a.newId === canonical).map((a) => a.oldId)];
}

/** 試合の生データの選手ID（PlayerID・PlayerID1…）を、新しいIDに読み替える（見つかったときだけ書き換える） */
export function applyAliasesToGame<T extends { raw?: unknown }>(game: T): T {
  const raw = game.raw as Record<string, unknown> | undefined;
  if (!raw) return game;
  const fix = (rows: unknown) => {
    if (!Array.isArray(rows)) return;
    for (const row of rows as Record<string, unknown>[]) {
      if (!row || typeof row !== "object") continue;
      for (const key of Object.keys(row)) {
        if (!/^PlayerID\d*$/.test(key)) continue;
        const v = row[key];
        const next = OLD_TO_NEW.get(String(v));
        if (next !== undefined) row[key] = typeof v === "number" ? Number(next) : next;
      }
    }
  };
  fix(raw.HomeBoxscores);
  fix(raw.AwayBoxscores);
  fix(raw.PlayByPlays);
  return game;
}
