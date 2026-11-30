import type { FilterAxis } from '../lib/filterAxes';
import { NO_OVERLAP, OVERLAP_HIGHLIGHT, OVERLAP_SLOTS, type OverlapDir, type OverlapSlots } from '../lib/figureOverlap';
import './AxisScatter.css';

export interface OverlapOption { value: string; label: string; group: string; disabled?: boolean; reason?: string }
const NAMES = ['第1優先', '第2優先', '第3優先'];

/** 「重なり順」: 押すと開く窓の中で、第1〜第3優先それぞれに項目と向き（多いほうを上／少ないほうを上）を選ぶ。選べる項目は軸の項目と「強調」 */
export function overlapOrderAxis({ id = 'overlapOrder', slots, onChange, options }: { id?: string; slots: OverlapSlots; onChange: (slots: OverlapSlots) => void; options: readonly OverlapOption[] }): FilterAxis {
  const count = slots.filter(Boolean).length;
  const groups = [...new Set(options.map(o => o.group))];
  const set = (i: number, rule: OverlapSlots[number]) => onChange(slots.map((r, k) => (k === i ? rule : r)));
  return {
    kind: 'popover', id, label: '重なり順', tier: 'primary', value: count ? slots.map(r => (r ? `${r.item}:${r.dir}` : '')).join(',') : '', defaultValue: '',
    onChange: () => onChange(NO_OVERLAP),
    summary: count ? `${count}件` : 'なし', chipValue: slots.filter(Boolean).map(r => (r!.item === OVERLAP_HIGHLIGHT ? '強調' : options.find(o => o.value === r!.item)?.label ?? r!.item)).join('→'),
    content: <div className="overlap-panel">
      {Array.from({ length: OVERLAP_SLOTS }, (_, i) => {
        const rule = slots[i];
        return <div className="overlap-row" key={i}>
          <span className="overlap-name">{NAMES[i]}</span>
          <select aria-label={`${NAMES[i]}の項目`} value={rule?.item ?? ''} onChange={e => { const v = e.target.value; set(i, v ? { item: v, dir: rule?.dir ?? 'desc' } : null); }}>
            <option value="">選ばない</option>
            <option value={OVERLAP_HIGHLIGHT}>強調</option>
            {groups.map(g => <optgroup key={g} label={g}>{options.filter(o => o.group === g).map(o => <option key={o.value} value={o.value} disabled={o.disabled} title={o.reason}>{o.label}</option>)}</optgroup>)}
          </select>
          <select aria-label={`${NAMES[i]}の向き`} value={rule?.dir ?? 'desc'} disabled={!rule || rule.item === OVERLAP_HIGHLIGHT} onChange={e => rule && set(i, { ...rule, dir: e.target.value as OverlapDir })}>
            <option value="desc">多いほうを上</option>
            <option value="asc">少ないほうを上</option>
          </select>
        </div>;
      })}
      <p className="overlap-note">第1で同じ値のときに第2、それでも同じなら第3で決めます。「強調」は強調している選手・チームを上に出します（サブタイトルには出しません）。</p>
      <button type="button" className="axis-range-reset" disabled={!count} onClick={() => onChange(NO_OVERLAP)}>選びなおす（すべて外す）</button>
    </div>,
  };
}
