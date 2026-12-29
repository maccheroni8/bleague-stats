// 生データ（bleague.jp側）で選手IDが誤って記録されている試合の手動訂正リスト。
//
// 公式の個人成績（roster_detail）と試合単位の生データ（ボックススコア・PlayByPlays）で
// 紐付く選手IDが食い違うケースがあり、その場合は個人成績側を正として、該当試合の
// 生データのIDを付け替える。scrape-boxscore.tsが生データを保存する直前に適用するため、
// 保存済みファイル（フロントエンドの試合詳細ページが直接読む）も、再取得時も訂正後の値になる。
// 対象はボックススコア（HomeBoxscores/AwayBoxscores）のPlayerIDと、PlayByPlaysの
// PlayerID1/PlayerID2。選手名（PlayerNameJ等）は元データのまま（誤っているのはIDだけの想定）。

import { MERGED_PLAYER_IDS } from "../../shared/mergedPlayerIds.ts";
import type { GeniusContext } from "../../shared/types.ts";
import { seasonFromYear } from "./storage.ts";

interface PlayerIdCorrection {
  scheduleKey: string;
  wrongPlayerId: string;
  correctPlayerId: string;
  note: string;
}

export const PLAYER_ID_CORRECTIONS: PlayerIdCorrection[] = [
  {
    // 2026-09-23確認: 名古屋D #00 ロバート・ドジャー選手（9354）の出場記録が、この1試合だけ
    // 重野凱紀選手（51000106、2021-22は東京Z〈B2〉のみ在籍）のIDで記録されていた。
    // 公式の個人成績はドジャー選手の2021-22名古屋Dが9試合・147:30で、この試合（14:42）を
    // 含めた合計と一致する。重野選手の個人成績に名古屋Dでの出場は無い（DESIGN.md 94-11章）
    scheduleKey: "7589",
    wrongPlayerId: "51000106",
    correctPlayerId: "9354",
    note: "2021-12-05 名古屋D、ロバート・ドジャー",
  },
  // 2026-12-08確認: 旧B2 2016-17 プレーオフ 1305（島根 対 広島）で、第1Q の行（PeriodCategory 1）だけ、
  // 3選手が後の季の別の選手のIDで記録されていた（選手名は正しい。試合全体・ほかのクォーターの行は正しいID）。
  // 第1Q の得点（デービス 4・エンダイ 1）が区分別・個人のクォーター別から抜けていた（DESIGN.md 506-9章）
  { scheduleKey: "1305", wrongPlayerId: "15822", correctPlayerId: "8844", note: "2017-05-14 島根、ジョシュ・デービス（15822 は齋藤 瑠偉）" },
  { scheduleKey: "1305", wrongPlayerId: "15846", correctPlayerId: "9498", note: "2017-05-14 広島、アジーズ・エンダイ（15846 は松尾 啓輔）" },
  { scheduleKey: "1305", wrongPlayerId: "15851", correctPlayerId: "8534", note: "2017-05-14 広島、朝山 正悟（15851 は奥野 功知）" },
  // 2026-12-29確認: 旧B2 2021-22 の西宮の開幕8試合で、#24 シャキール・ハインズ選手（5100000050）の記録が、
  // 渡邉 飛勇選手（5100000049。この季は琉球で出場0試合）のIDで記録されていた（選手名は正しい）。
  // 公式の試合ページは8試合とも 5100000050、公式の個人成績も 2021-22 B2 が55試合・845点で、この8試合を含む（DESIGN.md 586章）
  { scheduleKey: "8086", wrongPlayerId: "5100000049", correctPlayerId: "5100000050", note: "2021-10-02 西宮、シャキール・ハインズ（5100000049 は渡邉 飛勇）" },
  { scheduleKey: "8087", wrongPlayerId: "5100000049", correctPlayerId: "5100000050", note: "2021-10-03 西宮、シャキール・ハインズ（5100000049 は渡邉 飛勇）" },
  { scheduleKey: "8094", wrongPlayerId: "5100000049", correctPlayerId: "5100000050", note: "2021-10-09 西宮、シャキール・ハインズ（5100000049 は渡邉 飛勇）" },
  { scheduleKey: "8095", wrongPlayerId: "5100000049", correctPlayerId: "5100000050", note: "2021-10-10 西宮、シャキール・ハインズ（5100000049 は渡邉 飛勇）" },
  { scheduleKey: "8118", wrongPlayerId: "5100000049", correctPlayerId: "5100000050", note: "2021-10-15 西宮、シャキール・ハインズ（5100000049 は渡邉 飛勇）" },
  { scheduleKey: "8119", wrongPlayerId: "5100000049", correctPlayerId: "5100000050", note: "2021-10-16 西宮、シャキール・ハインズ（5100000049 は渡邉 飛勇）" },
  { scheduleKey: "8128", wrongPlayerId: "5100000049", correctPlayerId: "5100000050", note: "2021-10-23 西宮、シャキール・ハインズ（5100000049 は渡邉 飛勇）" },
  { scheduleKey: "8129", wrongPlayerId: "5100000049", correctPlayerId: "5100000050", note: "2021-10-24 西宮、シャキール・ハインズ（5100000049 は渡邉 飛勇）" },
];

const bareName = (name: string | null | undefined): string => (name ?? "").replace(/\s/g, "");

/**
 * 同じ人に公式の選手IDが2つある選手（shared/mergedPlayerIds.ts）の、この試合での訂正。
 * シーズン・チーム・古いID・選手名がすべて合うときだけ返す。今のIDの行が同じ試合にもうあるときは、
 * 1人が二重に数えられてしまうので、保存せずに止める
 */
function mergedCorrections(scheduleKey: string, context: GeniusContext): PlayerIdCorrection[] {
  const { Game } = context;
  const season = seasonFromYear(Game.Year);
  const all = [...context.HomeBoxscores, ...context.AwayBoxscores];
  return MERGED_PLAYER_IDS.filter((m) => m.season === season).flatMap((m) => {
    const rows = [
      ...(String(Game.HomeTeamID) === m.teamId ? context.HomeBoxscores : []),
      ...(String(Game.AwayTeamID) === m.teamId ? context.AwayBoxscores : []),
    ].filter((b) => String(b.PlayerID) === m.oldId);
    if (rows.length === 0 || rows.some((b) => bareName(b.PlayerNameJ) !== bareName(m.name))) return [];
    if (all.some((b) => String(b.PlayerID) === m.newId)) {
      throw new Error(`試合${scheduleKey}: ${m.name}の行が、古いID（${m.oldId}）と今のID（${m.newId}）の両方にあります`);
    }
    return [{ scheduleKey, wrongPlayerId: m.oldId, correctPlayerId: m.newId, note: m.note }];
  });
}

/** 該当試合の生データの選手IDを訂正する（該当しなければそのまま返す） */
export function applyPlayerIdCorrections(scheduleKey: string, context: GeniusContext): GeniusContext {
  const corrections = [...PLAYER_ID_CORRECTIONS.filter((c) => c.scheduleKey === scheduleKey), ...mergedCorrections(scheduleKey, context)];
  if (corrections.length === 0) return context;

  const fix = <T extends string | number | null>(id: T): T => {
    const hit = corrections.find((c) => String(id) === c.wrongPlayerId);
    if (!hit) return id;
    // 元データの型（数値/文字列）を保つ
    return (typeof id === "number" ? Number(hit.correctPlayerId) : hit.correctPlayerId) as T;
  };

  return {
    ...context,
    HomeBoxscores: context.HomeBoxscores.map((b) => ({ ...b, PlayerID: fix(b.PlayerID) })),
    AwayBoxscores: context.AwayBoxscores.map((b) => ({ ...b, PlayerID: fix(b.PlayerID) })),
    PlayByPlays: context.PlayByPlays.map((p) => ({ ...p, PlayerID1: fix(p.PlayerID1), PlayerID2: fix(p.PlayerID2) })),
  };
}
