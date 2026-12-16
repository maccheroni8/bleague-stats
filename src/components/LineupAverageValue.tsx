import { formatLineupAverageValue, lineupAverageMark, type LineupAverage, type LineupProfileKind } from "../lib/lineupProfile";

/** ラインナップの平均年齢・平均身長の1マス。一部の選手だけで平均したときは小さく「（4人分）」を添える */
export function LineupAverageValue({ kind, average }: { kind: LineupProfileKind; average: LineupAverage }) {
  const mark = lineupAverageMark(average);
  return (
    <span className="lineup-average">
      {formatLineupAverageValue(kind, average.value)}
      {mark && <small className="lineup-average-mark">{mark}</small>}
    </span>
  );
}
