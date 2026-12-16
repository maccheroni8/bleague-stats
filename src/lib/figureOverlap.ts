// 画面専用（図解の散布図の「重なり順」）。写真・ロゴが重なったとき、どれを上に出すかを第1〜第3優先で決める。
// 第1優先で同じ値のときに第2、それでも同じなら第3で決める。項目は軸に選べる項目と「強調」（強調している選手・チームを上）。何も選ばないときは今までの重なり方。
// URL は `por`（選手）・`for`（チーム）で、3つの枠を「項目:向き」（d＝多いほうを上、a＝少ないほうを上、強調は `hl`）にして「,」でつなぐ（空の枠は空）。サブタイトル・保存画像には出さない。
import { canonicalStatKey } from './statKeyAliases';
import type { UrlCodec } from './urlState';

export const OVERLAP_HIGHLIGHT = 'hl';
export const OVERLAP_SLOTS = 3;
export type OverlapDir = 'desc' | 'asc';
export interface OverlapRule { item: string; dir: OverlapDir }
/** 3つの枠（空の枠は null） */
export type OverlapSlots = readonly (OverlapRule | null)[];
export const NO_OVERLAP: OverlapSlots = [null, null, null];

export const overlapCodec = (key: string): UrlCodec<OverlapSlots> => ({
  keys: [key],
  read: p => {
    const raw = p.get(key);
    if (!raw) return undefined;
    const slots = raw.split(',').slice(0, OVERLAP_SLOTS).map((s): OverlapRule | null => {
      if (!s) return null;
      if (s === OVERLAP_HIGHLIGHT) return { item: OVERLAP_HIGHLIGHT, dir: 'desc' };
      const i = s.lastIndexOf(':');
      const item = i < 0 ? s : s.slice(0, i), dir = i < 0 ? 'd' : s.slice(i + 1);
      return item && (dir === 'd' || dir === 'a') ? { item: canonicalStatKey(item), dir: dir === 'a' ? 'asc' : 'desc' } : null;
    });
    while (slots.length < OVERLAP_SLOTS) slots.push(null);
    return slots.some(Boolean) ? slots : undefined;
  },
  write: (p, v) => {
    if (!v.some(Boolean)) return;
    p.set(key, v.map(r => (!r ? '' : r.item === OVERLAP_HIGHLIGHT ? OVERLAP_HIGHLIGHT : `${r.item}:${r.dir === 'asc' ? 'a' : 'd'}`)).join(','));
  },
});

/** 使う規則（空の枠・選べない項目を除く。枠の順がそのまま優先順位） */
export const effectiveOverlap = (slots: OverlapSlots, usable: (item: string) => boolean): OverlapRule[] =>
  slots.filter((r): r is OverlapRule => !!r && (r.item === OVERLAP_HIGHLIGHT || usable(r.item)));

/**
 * 点を「下から上」の順に並べる（あとに描くほど上に出る）。rule の向きが desc（多いほうを上）なら値の小さい点が先、asc なら大きい点が先。
 * 値が無い点は最も下。すべて同じ値なら元の並びのまま。規則が無ければそのまま返す
 */
export function orderByOverlap<T>(points: readonly T[], rules: readonly OverlapRule[], valueOf: (rule: OverlapRule, p: T) => number | null): T[] {
  if (!rules.length) return [...points];
  const keyed = points.map((p, i) => ({ p, i, v: rules.map(r => valueOf(r, p)) }));
  keyed.sort((a, b) => {
    for (let k = 0; k < rules.length; k++) {
      const x = a.v[k] ?? null, y = b.v[k] ?? null, rule = rules[k];
      if (x === y) continue;
      if (x === null) return -1;
      if (y === null) return 1;
      return rule?.dir === 'asc' ? y - x : x - y;
    }
    return a.i - b.i;
  });
  return keyed.map(k => k.p);
}
