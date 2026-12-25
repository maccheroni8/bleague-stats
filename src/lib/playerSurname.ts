// スマホ幅の表で使う名字のみの表記。PlayerNameJは日本人選手が「名字 名前」（半角スペース区切り）、
// 外国籍選手等が「名・姓」（中黒区切り）の形式のため、後者は末尾、前者は先頭の要素を名字とみなす。
// 同じチーム内で名字が重複する選手（兄弟等）はフルネームのまま表示する
import { unknownPlayerShortName } from "./unknownPlayer";

// 「ジュニア」の付く名前は、短い表記では姓の後ろに「・」なしで「Jr.」を付ける（ゲインズJr.・パークスJr.。DESIGN.md 563-5章）。
// フルネームの表示は登録名の「ジュニア」のまま
/** 姓の位置が並び方からは分からない登録名（姓が先・区切りなし）の姓 */
const JUNIOR_FAMILY_NAME: Record<string, string> = {
  "ハーパー・ジャン・ローレンス・ジュニア": "ハーパー",
  "クレイグウィリアムスジュニア": "ウィリアムス",
};

/** 「ジュニア」が付け足しの名前の短い表記（付け足しでなければ null） */
function juniorShortName(name: string): string | null {
  const family = JUNIOR_FAMILY_NAME[name];
  if (family) return `${family}Jr.`;
  const byDot = name.split("・");
  if (byDot.length > 1) {
    const last = byDot[byDot.length - 1]!;
    // 「ケリー・ブラックシアー・ジュニア」は1つ前が姓。「レイ・パークスジュニア」「ダラル・ウィリス ジュニア」は末尾の中にある
    const base = last === "ジュニア" ? byDot[byDot.length - 2] : /^(.*[^ 　])[ 　]*ジュニア$/.exec(last)?.[1];
    return base ? `${base}Jr.` : null;
  }
  // 「姓 名」の形。「児玉 ジュニア」は名前がジュニアなので変えない（「姓 名 ジュニア」の3つ以上だけ付け足しとみなす）
  const parts = name.split(/[ 　]+/);
  if (parts.length >= 3 && parts[parts.length - 1] === "ジュニア") return `${parts[0]}Jr.`;
  const attached = /^(.+)ジュニア$/.exec(parts[0]!)?.[1];
  return attached ? `${attached}Jr.` : null;
}

export function surnameOf(fullName: string): string {
  const trimmed = fullName.trim();
  // 氏名が公式データに無い選手の仮の名前（「#22（氏名不明）」）は、スマホ幅では「#22」
  const unknown = unknownPlayerShortName(trimmed);
  if (unknown) return unknown;
  const junior = juniorShortName(trimmed);
  if (junior) return junior;
  // 中黒を含む名前は末尾の要素（「セルジオ・エル ダーウィッチ」→「エル ダーウィッチ」のように
  // 姓の中にスペースを含む場合もあるため、スペースより先に判定する）
  const byDot = trimmed.split("・");
  if (byDot.length > 1) return byDot[byDot.length - 1] || trimmed;
  return trimmed.split(/[ 　]+/)[0] || trimmed;
}

/** チームごとの選手リスト（id・フルネーム）から、名字のみの表示名を作る（重複はフルネーム） */
export function buildSurnameMap(teams: { id: string; name: string }[][]): Map<string, string> {
  const result = new Map<string, string>();
  for (const players of teams) {
    const counts = new Map<string, number>();
    for (const p of players) counts.set(surnameOf(p.name), (counts.get(surnameOf(p.name)) ?? 0) + 1);
    for (const p of players) {
      const surname = surnameOf(p.name);
      result.set(p.id, (counts.get(surname) ?? 0) > 1 ? p.name : surname);
    }
  }
  return result;
}
