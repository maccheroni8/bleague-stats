import { Fragment, useLayoutEffect, useRef } from "react";
import { useTeamText } from "../lib/teamLabel";
import { fitNameText, playerNameUnits, teamNameUnits } from "../lib/nameLayout";

/** 「パークスジュニア」「パークスJr.」のような長い名字は「ジュニア」「Jr.」の前でも折り返せる（fitWords のとき） */
const beforeJunior = (word: string): string[] => word.replace(/([ァ-ヶー]{2})(ジュニア|Jr\.)/g, "$1\n$2").split("\n");

/**
 * 単位の中を切らず、入るだけ左から詰める名前。保存画像は複製後の幅で再計測する。
 * lineFirst を付けると、画面は1行のまま（今までどおり）、保存画像だけ入りきらない名前を字を小さくして1行に収め、小さくしすぎるときは2行にする
 * fitWords を付けると、半角の空白と「ジュニア」の前でも折り返し、1語が欄より長いときは字を小さくする（下限は WORD_FIT_MINIMUM_PX。欄の狭い図解のベストラインナップ用）
 */
export function NameText({ name, kind = "player", lineFirst = false, exportLineFirst = false, fitWords = false }: { name: string; kind?: "player" | "team"; lineFirst?: boolean; exportLineFirst?: boolean; fitWords?: boolean }) {
  const teamText = useTeamText();
  const shown = kind === "team" ? teamText(name) : name;
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el?.closest(".export-target")) return;
    const fit = () => fitNameText(el);
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    let alive = true;
    void document.fonts.ready.then(() => { if (alive) fit(); });
    return () => { alive = false; observer.disconnect(); };
  }, [shown, kind]);
  const baseUnits = kind === "player" ? playerNameUnits(shown) : teamNameUnits(shown);
  // fitWords は空白の位置も単位の切れ目にする。空白で切れた所は空白を、それ以外は <wbr> を単位の間に置く
  const units = fitWords ? baseUnits.flatMap((u) => u.split(" ").flatMap((word, i, words) => beforeJunior(word).map((text, j, parts) => ({ text, space: j === parts.length - 1 && i < words.length - 1 })))) : baseUnits.map((text) => ({ text, space: false }));
  return <span ref={ref} className={`name-text name-text-${kind}${lineFirst ? " name-text-line" : ""}${exportLineFirst ? " name-text-exportline" : ""}${fitWords ? " name-text-words" : ""}`}>
    {units.map((unit, i) => <Fragment key={i}><span className="name-piece">{unit.text}</span>{i < units.length - 1 && (unit.space ? " " : <wbr />)}</Fragment>)}
  </span>;
}
