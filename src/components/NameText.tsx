import { Fragment, useLayoutEffect, useRef } from "react";
import { useTeamText } from "../lib/teamLabel";
import { fitNameText, playerNameLines, playerNameWords, teamNameUnits } from "../lib/nameLayout";

/**
 * 1行に入らないときだけ、名前ごとに決めた位置（選手は playerNameLines、クラブは teamNameUnits）で折り返す名前。保存画像は複製後の幅で再計測する。
 * lineFirst を付けると、画面は1行のまま（今までどおり）、保存画像だけ入りきらない名前を字を小さくして1行に収め、小さくしすぎるときは2行にする
 * fitWords を付けると、空白だけの名前（「姓 名」）も空白で折り返し、字を小さくする下限を下げる（WORD_FIT_MINIMUM_PX。欄の狭い図解のベストラインナップ用）
 */
export function NameText({ name, kind = "player", lineFirst = false, exportLineFirst = false, fitWords = false }: { name: string; kind?: "player" | "team"; lineFirst?: boolean; exportLineFirst?: boolean; fitWords?: boolean }) {
  const teamText = useTeamText();
  const shown = kind === "team" ? teamText(name) : name;
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    // クラブ名は保存する範囲の中だけ（外は今までどおり）。選手名はどこでも同じ位置で折り返す
    if (!el || (kind === "team" && !el.closest(".export-target"))) return;
    const fit = () => fitNameText(el);
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    let alive = true;
    void document.fonts.ready.then(() => { if (alive) fit(); });
    return () => { alive = false; observer.disconnect(); };
  }, [shown, kind]);
  const lines = kind === "player" ? playerNameLines(shown, fitWords) : teamNameUnits(shown);
  // 行の間は、もとの名前で空白だった所は空白、それ以外は <wbr>（つなぐともとの名前になる）
  const spaced = kind === "player" && lines.length > 1 && shown[lines[0]!.length] === " ";
  return <span ref={ref} className={`name-text name-text-${kind}${lineFirst ? " name-text-line" : ""}${exportLineFirst ? " name-text-exportline" : ""}${fitWords ? " name-text-words" : ""}`}>
    {lines.map((line, i) => <Fragment key={i}><span className="name-piece">{kind === "player" ? lineWords(line) : line}</span>{i < lines.length - 1 && <>{spaced ? " " : null}<wbr /></>}</Fragment>)}
  </span>;
}

/** 語の後ろ。空白は空白のまま、「・」の後ろは <wbr>（ふだんは無効。選手の表の名前の欄だけ、欄の幅を「・」までの単位で決めるために使う） */
const afterWord = (word: string) => (word.endsWith(" ") ? " " : /[・･]$/.test(word) ? <wbr /> : null);

/**
 * 区切りのある行は語ごとに分けておく（ふだんは1行のまま。字を下限まで小さくしても入らないときだけ .name-text-break がここで折り返す）。
 * 「ジュニア」などは前の語と一緒にし、一緒では入らないときだけ、その前で折り返す
 */
function lineWords(line: string) {
  const words = playerNameWords(line);
  if (words.length < 2 && words[0]!.length < 2) return line;
  return words.map((parts, i) => <Fragment key={i}>
    <span className="name-word">{parts.length < 2 ? parts[0]!.trimEnd() : parts.map((part, j) => <Fragment key={j}><span className="name-word">{part.trimEnd()}</span>{j < parts.length - 1 && afterWord(part)}</Fragment>)}</span>
    {i < words.length - 1 && afterWord(parts[parts.length - 1]!)}
  </Fragment>);
}
