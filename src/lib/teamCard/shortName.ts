// チーム画像（10種類）の名字の表記（DESIGN.md 563-5章）。名字はサイトと同じ（playerSurname.ts。「ジュニア」は「Jr.」）。
// 画像だけの決まりは、入らないときに「Jr.」を外した姓だけにすること
import { buildSurnameMap, surnameOf } from "../playerSurname";

export interface CardName {
  /** 名字の表記 */
  short: string;
  /** short が入らないときの、さらに短い表記（「Jr.」の付く名字だけ） */
  shortest?: string;
}

/** 1チームの選手の、画像で使う名字の表記 */
export function teamCardNames(players: readonly { id: string; name: string }[]): Map<string, CardName> {
  const surnames = buildSurnameMap([[...players]]);
  return new Map(
    players.map((p): [string, CardName] => {
      const short = surnames.get(p.id) ?? p.name;
      // 同じチームで重なる名字はフルネームのまま（末尾は「Jr.」にならない）
      if (!short.endsWith("Jr.")) return [p.id, { short }];
      const base = short.slice(0, -"Jr.".length);
      // 「Jr.」を外すと、ほかの選手の名字と同じになるときは外さない
      const taken = players.some((other) => other.id !== p.id && surnameOf(other.name) === base);
      return [p.id, { short, shortest: taken ? short : base }];
    }),
  );
}
