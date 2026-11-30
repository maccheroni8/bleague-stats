import { useRef } from 'react';
import type { FilterAxis } from '../lib/filterAxes';
import type { FreeAxisKind } from '../lib/figureTeamFree';
import { axisInputText, axisRangeSummary, isAxisRangeSet, NO_AXIS_RANGE, parseAxisInput, type AppliedAxis, type AxisRangeInput } from '../lib/figureAxisRange';
import { NumberTextInput, type NumberTextInputHandle } from '../components/NumberTextInput';
import './AxisScatter.css';

function Field({ label, value, kind, signed, onCommit }: { label: string; value: number | null; kind: FreeAxisKind; signed: boolean; onCommit: (v: number | null) => void }) {
  const ref = useRef<NumberTextInputHandle>(null);
  return <label className="axis-range-field"><span>{label}</span>
    <NumberTextInput ref={ref} value={axisInputText(value, kind)} kind={kind.unit === 'time' ? 'minutes' : 'number'} placeholder="自動" aria-label={label}
      onCommit={text => onCommit(parseAxisInput(text, kind))} />
    {signed && <button type="button" className="axis-range-sign" aria-label={`${label}の符号を切り替える`} onClick={() => ref.current?.toggleSign()}>−</button>}
  </label>;
}

/** 「縦軸の目盛り」「横軸の目盛り」: 押すと開く窓の中で、最小・最大・刻みを手で入れる（空欄は自動） */
export function axisRangeAxis({ id, label, value, onChange, kind, applied, hiddenCount }: {
  id: string; label: string; value: AxisRangeInput; onChange: (v: AxisRangeInput) => void; kind: FreeAxisKind; applied: AppliedAxis; hiddenCount: number;
}): FilterAxis {
  const set = isAxisRangeSet(value);
  const signed = kind.signed || kind.unit === 'number';
  const unit = kind.unit === 'time' ? '（分。20 や 20:15）' : kind.unit === 'percent' ? '（%）' : '';
  return {
    kind: 'popover', id, label, tier: 'primary', value: set ? JSON.stringify(value) : '', defaultValue: '',
    onChange: () => onChange(NO_AXIS_RANGE),
    summary: axisRangeSummary(value, kind), chipValue: axisRangeSummary(value, kind),
    content: <div className="axis-range-panel">
      <p className="axis-range-note">空欄は自動です{unit}。</p>
      <Field label="最小" value={value.min} kind={kind} signed={signed} onCommit={v => onChange({ ...value, min: v })} />
      <Field label="最大" value={value.max} kind={kind} signed={signed} onCommit={v => onChange({ ...value, max: v })} />
      <Field label="刻み" value={value.step} kind={kind} signed={false} onCommit={v => onChange({ ...value, step: v })} />
      {applied.problem && <p className="axis-range-warn" role="alert">{applied.problem}</p>}
      {applied.thinnedTo !== null && <p className="axis-range-warn">刻みが細かすぎて数字が重なるため、{axisInputText(applied.thinnedTo / (kind.unit === 'time' ? 60 : 1), kind)} 刻みで出しています。</p>}
      {hiddenCount > 0 && <p className="axis-range-note">範囲の外の{hiddenCount}件は図に出していません（一覧には残ります）。</p>}
      <button type="button" className="axis-range-reset" disabled={!set} onClick={() => onChange(NO_AXIS_RANGE)}>自動に戻す</button>
    </div>,
  };
}
