// チーム画像（10種類）で、白や薄い灰色の上の数字・帯に使うチームの色
import type { TeamColors } from "../../../shared/types";
import { SOFT, mix, teamInk } from "../../components/gameImages/parts";
import { contrastRatio, relativeLuminance } from "../color";

const HEX = /^#[0-9a-fA-F]{6}$/;
/** 大きな文字の読みやすさの目安（背景との明るさの比）。これに届かない色だけ、READABLE まで濃くする */
const MIN_CONTRAST = 3;
const READABLE = 3.2;

/** 薄い灰色の枠の上でも読めるよう、足りない色だけを少し濃くする */
function readable(color: string): string {
  const ratio = (c: string) => contrastRatio(c, SOFT) ?? Infinity;
  if (ratio(color) >= MIN_CONTRAST) return color;
  for (let t = 0.01; t < 0.5; t += 0.01) if (ratio(mix(color, -t)) >= READABLE) return mix(color, -t);
  return color;
}

/** 白い背景の上で使う差し色。メインの色が明るい（黄など）チームは、暗いサブの色があればそれ、無ければメインの色を暗くする */
export function teamCardAccent(c: TeamColors | undefined): string | undefined {
  const primary = c?.primary;
  if (!primary || !HEX.test(primary)) return undefined;
  if ((relativeLuminance(primary) ?? 0) <= 150) return readable(primary);
  const sub = c?.sub;
  return readable(sub && HEX.test(sub) && (relativeLuminance(sub) ?? 255) <= 150 ? sub : teamInk(primary));
}
