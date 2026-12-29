// ランキングの前シーズン比較（src/lib/seasonCompare.ts。DESIGN.md 218章）の純粋な部分の検証スクリプト（検証専用。CIには入れず、必要なときに手で実行する）。
//
// 確かめること: 前季の求め方／表示値どうしの差（桁・%・符号・桁区切り・「-」）／色の向き／順位の付け方（1・2・2・4）／
// 両シーズンにいる行だけが出ること／使えない条件の理由。
//
// 使い方: npm run validate:season-compare（src/ のコードを使うため esbuild でまとめて実行する）。1つでも食い違いがあれば終了コード1

import { rankDirectionProps } from "../src/lib/rankDirection";
import { COMBINED_INTL_GROUP } from "../src/lib/classificationFilter";
import { ONE_DATA_SEASONS } from "../src/lib/league";
import { isWrongPersonPrev, otherLeagueNote, otherLeagueOf, otherLeaguePrevBlocked } from "../src/lib/otherLeaguePrev";
import { buildCompare, compareUnsupportedReason, displayedDiff, diffTone, oneCompareReason, previousSeason, rankPositions } from "../src/lib/seasonCompare";

let failures = 0;
function eq(label: string, actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    failures += 1;
    console.error(`NG ${label}\n   実際: ${a}\n   期待: ${e}`);
  } else {
    console.log(`ok ${label}`);
  }
}

// 前季
eq("前季 2016-17 は無い", previousSeason("2016-17"), null);
eq("前季 2017-18", previousSeason("2017-18"), "2016-17");
eq("前季 2026-27", previousSeason("2026-27"), "2025-26");
eq("前季 最初のシーズンより前は無い", previousSeason("2015-16"), null);

// 表示値どうしの差
const d = (cur: string, prev: string) => {
  const r = displayedDiff(cur, prev);
  return r ? r.text : null;
};
eq("差 15.2-10.0", d("15.2", "10.0"), "+5.2");
eq("差 浮動小数点（0.3-0.1）", d("0.3", "0.1"), "+0.2");
eq("差 8.8-2.7", d("8.8", "2.7"), "+6.1");
eq("差 %は「%」で出す", d("45.3%", "44.1%"), "+1.2%");
eq("差 %の減少", d("33.0%", "40.5%"), "-7.5%");
eq("差 桁区切り", d("1,053", "1,591"), "-538");
eq("差 桁区切り（増加）", d("1,591", "1,053"), "+538");
eq("差 負の値", d("-3.2", "1.0"), "-4.2");
eq("差 符号付きの値（+/-）", d("+3.2", "+1.1"), "+2.1");
eq("差 同じ値は符号なし", d("20.0", "20.0"), "0.0");
eq("差 DD2（達成率と回数を添えた表示）", d("45.0%（27/60）", "40.0%（24/60）"), "+5.0%");
eq("差 回数", d("27回", "24回"), "+3");
eq("差 先頭の0が無い値", d(".550", ".500"), "+0.050");
eq("差 MIN（時間の形）", d("31:45", "28:30"), "+3:15");
eq("差 MIN の減少", d("28:30", "29:15"), "-0:45");
eq("差 MIN 同じ", d("28:30", "28:30"), "0:00");
eq("差 MIN 桁区切り（合計）", d("1,523:40", "1,490:10"), "+33:30");
eq("差 MIN 秒の繰り上がり", d("30:05", "29:50"), "+0:15");
eq("差 %（1.7）", d("46.5%", "44.8%"), "+1.7%");
eq("差 値が無い（-）", d("-", "1.0"), null);
eq("差 値が無い（前季が-）", d("1.0", "-"), null);
eq("差 表示の桁が違うとき（桁数の多い方に合わせる）", d("12.30", "10.1"), "+2.20");
// 表示値どうしの差は、画面の2つの値の引き算と必ず合う
for (const [c, p] of [["20.7", "17.1"], ["20.3", "16.1"], ["19.5", "17.0"], ["0.1", "0.3"], ["12.5", "12.4"]] as const) {
  eq(`差が表示値の引き算と一致 ${c}-${p}`, Number(d(c, p)), Number((Number(c) - Number(p)).toFixed(1)));
}

// 色の向き
eq("色 多い方が良い項目で増えた", diffTone(1.2, true), "good");
eq("色 多い方が良い項目で減った", diffTone(-1.2, undefined), "bad");
eq("色 少ない方が良い項目（TOV）で減った", diffTone(-0.4, false), "good");
eq("色 少ない方が良い項目（TOV）で増えた", diffTone(0.1, false), "bad");
eq("色 差が0", diffTone(0, false), "flat");
// 良し悪しのない項目（MIN・POSS・割合など）も、増えたら緑・減ったら赤（PTS と同じ）
for (const k of ["min", "g", "gs", "poss", "pace", "usg", "pitppct", "pct3p", "ast2m"]) {
  const higher = rankDirectionProps(k).higherIsBetter;
  eq(`色 良し悪しなし ${k} で増えた`, diffTone(1, higher), "good");
  eq(`色 良し悪しなし ${k} で減った`, diffTone(-1, higher), "bad");
}

// 順位
eq("順位 1・2・2・4", rankPositions(["10.0", "9.0", "9.0", "8.0"]), [1, 2, 2, 4]);
eq("順位 全部同じ", rankPositions(["1", "1", "1"]), [1, 1, 1]);
// 両シーズンにいる行だけが出る。差は表示値どうし
type Row = { id: string; v: number };
const def = { value: (r: Row) => r.v, format: (r: Row) => r.v.toFixed(1), higherIsBetter: true };
const prevAll: Row[] = [{ id: "a", v: 20 }, { id: "b", v: 18 }, { id: "c", v: 15 }, { id: "d", v: 15 }, { id: "e", v: 10 }];
const full = buildCompare<Row, Row>({ currentRows: [{ id: "a", v: 22 }, { id: "c", v: 17 }, { id: "e", v: 12 }, { id: "z", v: 30 }], currentKey: (r) => r.id, currentDef: def, prevRows: prevAll, prevKey: (r) => r.id, prevDef: def });
eq("比較 前季にいない行も残る（並びは今季のまま）", full.rows.map((r) => r.id), ["a", "c", "e", "z"]);
eq("比較 前季にいない行は「-」・差なし・色なし", [full.entries.get("z")!.prevText, full.entries.get("z")!.diffText, Number.isNaN(full.entries.get("z")!.diff), full.entries.get("z")!.tone], ["-", "-", true, "none"]);
eq("比較 差", ["a", "c", "e"].map((k) => full.entries.get(k)!.diffText), ["+2.0", "+2.0", "+2.0"]);
eq("比較 前季の値", ["a", "c", "e"].map((k) => full.entries.get(k)!.prevText), ["20.0", "15.0", "10.0"]);
const accepted = buildCompare<Row, Row>({ currentRows: [{ id: "a", v: 22 }, { id: "c", v: 17 }], currentKey: (r) => r.id, currentDef: def, prevRows: prevAll, prevKey: (r) => r.id, prevDef: def, accept: (r) => r.id !== "c" });
eq("比較 外した組も行は残り、前後は「-」", accepted.rows.map((r) => r.id), ["a", "c"]);
eq("比較 外した組は「-」", accepted.entries.get("c")!.diffText, "-");
// 前季にもう一方のリーグ（B1 と B2 の間）にいた行（DESIGN.md 584章）
const moved = (colored: boolean) =>
  buildCompare<Row, Row>({ currentRows: [{ id: "a", v: 22 }, { id: "z", v: 30 }, { id: "y", v: 1 }], currentKey: (r) => r.id, currentDef: def, prevRows: prevAll, prevKey: (r) => r.id, prevDef: def, other: { rows: [{ id: "z", v: 25 }], def, colored } });
const movedGray = moved(false);
eq("別リーグの前季 値・差・印・灰色", ["prevText", "diffText", "other", "tone"].map((k) => movedGray.entries.get("z")![k as "prevText"]), ["25.0", "+5.0", true, "flat"] as unknown);
eq("別リーグの前季 観客動員は色を付ける", moved(true).entries.get("z")!.tone, "good");
eq("別リーグの前季 今のリーグにいた行は変わらない", movedGray.entries.get("a"), full.entries.get("a"));
eq("別リーグの前季 どちらにもいない行は「-」", [movedGray.entries.get("y")!.prevText, movedGray.entries.get("y")!.other], ["-", false]);
eq("別リーグの前季 並びは今季のまま", movedGray.rows.map((r) => r.id), ["a", "z", "y"]);
eq("別リーグ", [otherLeagueOf("premier"), otherLeagueOf("one")], ["one", "premier"]);
eq("注記 チームは名前を並べる", otherLeagueNote(["神戸", "信州"], "premier", "2025-26", true), "※ 神戸・信州の前季はB2のデータです（参考値）。");
eq("注記 観客動員は参考値と書かない", otherLeagueNote(["越谷"], "one", "2025-26", false), "※ 越谷の前季はB1のデータです。");
eq("注記 選手は名前を並べない", otherLeagueNote(null, "premier", "2025-26", true), "※ 前季はB2のデータです（参考値）。");
eq("別の選手のIDが付いた記録は外す（2021-22 のB2）", [isWrongPersonPrev("5100000049", "premier", "2021-22"), isWrongPersonPrev("5100000049", "premier", "2025-26"), isWrongPersonPrev("5100000050", "premier", "2021-22")], [true, false, false]);
const blockBase = { league: "premier" as const, prevSeason: "2025-26", category: "traditional", statKey: "pts", classFilter: "all", filter: { range: { kind: "all" as const } }, situation: "" };
const blocked = (over: Partial<Parameters<typeof otherLeaguePrevBlocked>[0]>) => otherLeaguePrevBlocked({ ...blockBase, ...over });
eq("出せる: 得点・日本人・まとめの区分・ホーム・勝ちの場面", [blocked({}), blocked({ classFilter: "日本人" }), blocked({ classFilter: COMBINED_INTL_GROUP }), blocked({ filter: { range: { kind: "all" }, homeAway: "home" } as never }), blocked({ situation: "result:win" })], [false, false, false, false, false]);
eq("出せない: シュートの種類・Forced TOV・LIVE／DEAD", [blocked({ category: "shooting" }), blocked({ category: "forcedTurnovers" }), ...["livetov", "livetovpct", "deadtov", "deadtovpct"].map((statKey) => blocked({ statKey }))], [true, true, true, true, true, true]);
eq("出せない: 前季がB2の分けた区分と項目", [blocked({ classFilter: "外国籍" }), blocked({ classFilter: "帰化,アジア特別枠" }), blocked({ statKey: "foreignPts3" }), blocked({ statKey: "pctnaturalizedAsia3" })], [true, true, true, true]);
eq("出せる: 前季がB1の分けた項目", blocked({ league: "one", statKey: "foreignPts3" }), false);
eq("出せない: 地区・外国籍などの人数の場面", ["division:east", "foreignPlayedCount:own3", "intlPlayedCount:own4", "opponentForeignPlayerCount:opp2", "intlPlayedCompare:more"].map((situation) => blocked({ situation })), [true, true, true, true, true]);
const unreadable = buildCompare<Row, Row>({ currentRows: [{ id: "a", v: 22 }], currentKey: (r) => r.id, currentDef: { format: () => "-" }, prevRows: prevAll, prevKey: (r) => r.id, prevDef: def });
eq("比較 値が読めない行も残り、差は「-」", [unreadable.rows.length, unreadable.entries.get("a")!.diffText], [1, "-"]);

// 使えない条件
const base = {
  season: "2025-26",
  categoryKind: "boxscore" as const,
  statKey: "pts",
  subject: "player" as "player" | "team",
  fromGameLogs: false,
  filter: { range: { kind: "all" as const } },
  gameType: "regular" as const,
  period: "all" as const,
  prevDivisions: ["east", "west"] as ("east" | "west")[],
};
eq("理由 使える", compareUnsupportedReason(base), null);
eq("理由 2016-17", compareUnsupportedReason({ ...base, season: "2016-17" })?.includes("2016-17では選べません"), true);
eq("理由 Profile・Career", compareUnsupportedReason({ ...base, categoryKind: "registered" })?.includes("登録していた選手全員"), true);
eq("理由 Shooting・Forced TOV は前季が2023-24以降のときだけ", [compareUnsupportedReason({ ...base, season: "2024-25", categoryKind: "seasonTotal" }), compareUnsupportedReason({ ...base, season: "2023-24", categoryKind: "seasonTotal" }) !== null], [null, true]);
// 個人もチームも Q別・前後半はピリオド別の索引から出すので使える（DESIGN.md 256章。チームは段階2から）
eq("理由 Q別・前後半（チームも使える）", [compareUnsupportedReason({ ...base, subject: "team", period: "q1" }), compareUnsupportedReason({ ...base, subject: "team", period: "ot" })], [null, null]);
eq("理由 Q別・前後半（個人は使える）", [compareUnsupportedReason({ ...base, period: "q1" }), compareUnsupportedReason({ ...base, period: "ot" })], [null, null]);
eq("理由 Q別の選手の PACE", compareUnsupportedReason({ ...base, statKey: "pace", fromGameLogs: true, period: "h1" })?.includes("PACE"), true);
eq("理由 期間指定", compareUnsupportedReason({ ...base, filter: { range: { kind: "dateRange", start: "2025-11-01", end: "2025-12-01" } } })?.includes("期間指定"), true);
eq("理由 直近N試合は使える", compareUnsupportedReason({ ...base, filter: { range: { kind: "recent", n: 5 } } }), null);
eq("理由 前季に無い地区", compareUnsupportedReason({ ...base, filter: { range: { kind: "all" }, ownDivisions: ["central"] } })?.includes("中地区"), true);
eq("理由 前季にある地区", compareUnsupportedReason({ ...base, filter: { range: { kind: "all" }, ownDivisions: ["west"] } }), null);
eq("理由 前季にポストシーズンが無い", compareUnsupportedReason({ ...base, season: "2020-21", gameType: "playoff" })?.includes("開催されなかった"), true);
eq("理由 前季の表に無いファウルの列", compareUnsupportedReason({ ...base, season: "2026-27", statKey: "tf1" })?.includes("表にない"), true);
eq("理由 前季の表にあるファウルの列", compareUnsupportedReason({ ...base, season: "2026-27", statKey: "pts" }), null);
// 選手の POSS・PACE は値が無い（チームにはある）
eq("理由 選手のPOSS", compareUnsupportedReason({ ...base, statKey: "poss" })?.includes("POSS"), true);
eq("理由 選手のPOSSは試合ログから作り直しても無効", compareUnsupportedReason({ ...base, statKey: "poss", fromGameLogs: true })?.includes("POSS"), true);
eq("理由 チームのPOSS・PACEは使える", [compareUnsupportedReason({ ...base, subject: "team", statKey: "poss" }), compareUnsupportedReason({ ...base, subject: "team", statKey: "pace" })], [null, null]);
eq("理由 選手のPACE（条件なしは値が無い）", compareUnsupportedReason({ ...base, statKey: "pace" })?.includes("PACE"), true);
eq("理由 選手のPACE（条件ありは使える）", compareUnsupportedReason({ ...base, statKey: "pace", fromGameLogs: true }), null);
eq("理由 選手のPACE（前季が2022-23より前）", compareUnsupportedReason({ ...base, season: "2022-23", statKey: "pace", fromGameLogs: true })?.includes("2022-23シーズン以降"), true);
eq("理由 選手のPACE（前季が2022-23）", compareUnsupportedReason({ ...base, season: "2023-24", statKey: "pace", fromGameLogs: true }), null);

// B.ONE の前季（旧B2）。B.ONE 2026-27 の前季は旧B2 2025-26（取り込み済み）。旧B2 のプレーオフは 2019-20 を除き毎季あった
eq("B.ONE 2026-27 の前季（旧B2 2025-26）と比べられる", [oneCompareReason("one", "2025-26", false), compareUnsupportedReason({ ...base, season: "2026-27", league: "one" })], [null, null]);
eq("B.ONE の前季の旧B2 のプレーオフは開催あり", compareUnsupportedReason({ ...base, season: "2026-27", gameType: "playoff", league: "one" }), null);
eq("B.ONE の前季が旧B2 2019-20 のプレーオフは中止", compareUnsupportedReason({ ...base, season: "2020-21", gameType: "playoff", league: "one" })?.includes("開催されなかった"), true);
eq("B.ONE の前季の旧B2 は分けた区分で比べない", oneCompareReason("one", "2025-26", true)?.includes("B2"), true);
// 取り込んでいない旧B2 のシーズン＝取り込んだうちで最も古い季の前の季（506章。取り込むたびに古い季へずれる）
const oldestOne = [...ONE_DATA_SEASONS].sort()[0]!;
const notImportedOne = `${Number(oldestOne.slice(0, 4)) - 1}-${oldestOne.slice(2, 4)}`;
eq(`B.ONE の前季の旧B2 が未取り込み（${notImportedOne}）なら比べない`, oneCompareReason("one", notImportedOne, false)?.includes("まだサイトに入っていない"), true);
eq("B.ONE の前季が旧B2 2024-25（取り込み済み）なら比べられる（506章）", oneCompareReason("one", "2024-25", false), null);
eq("B.PREMIER には B.ONE の理由を出さない", oneCompareReason("premier", "2025-26", true), null);

if (failures > 0) {
  console.error(`\n${failures}件の食い違いがあります`);
  process.exit(1);
}
console.log("\nすべて一致");
