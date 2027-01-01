// 「+/-」など、差の数字の書き方（画面専用。保存キーの対象の format.ts は変えない）。
import { formatDecimal } from "./format";

/** 差を符号つきで書く。四捨五入して0になる値には符号を付けない（「+0.00」「-0.00」ではなく「0.00」） */
export function formatSigned(value: number, digits = 2): string {
  const text = formatDecimal(value, digits);
  if (text === "-") return text;
  const zero = !/[1-9]/.test(text);
  return zero ? text.replace("-", "") : value > 0 ? `+${text}` : text;
}
