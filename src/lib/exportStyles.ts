/**
 * 保存画像用に写し取ったページ（iframe）へ、画面のスタイルシートを確実に届ける（設計書552章）。
 *
 * html2canvas は写し取るとき、<link rel="stylesheet"> を新しく読み直す。デプロイで CSS のファイル名（ハッシュ）が変わったあとに
 * 古い画面を開いたまま保存すると、読み直しが 404 になり、写し取った側だけ CSS が無い（見出しが二重に出る・傾向線が切れる・フォントが違う）
 * 画像になる。画面側（元のページ）は同じ CSS をメモリに持っているので、写し取った側に無いものはそのルールを埋め込んで補う。
 */

/** 読み込めて中身（ルール）のある <link> のスタイルシートの href の一覧 */
function loadedLinkHrefs(doc: Document): Set<string> {
  const hrefs = new Set<string>();
  for (const sheet of Array.from(doc.styleSheets)) {
    if (!sheet.href) continue;
    try {
      if (sheet.cssRules.length > 0) hrefs.add(sheet.href);
    } catch {
      // 読めない（別のオリジン）ものは、読み込めているものとして数える（補えないので触らない）
      hrefs.add(sheet.href);
    }
  }
  return hrefs;
}

/**
 * 写し取った側（clone）に無い <link> のスタイルシートを、元のページ（source）のルールの写しとして clone の <head> に足す。
 * 戻り値: 補った数と、補えなかった数（元のページ側でも読めない）
 */
export function restoreMissingStyleSheets(source: Document, clone: Document): { restored: number; unreadable: number } {
  const have = loadedLinkHrefs(clone);
  let restored = 0;
  let unreadable = 0;
  for (const sheet of Array.from(source.styleSheets)) {
    if (!sheet.href || have.has(sheet.href)) continue;
    let text: string;
    try {
      text = Array.from(sheet.cssRules)
        .map((rule) => rule.cssText)
        .join("\n");
    } catch {
      unreadable += 1;
      continue;
    }
    if (!text) continue;
    const style = clone.createElement("style");
    style.setAttribute("data-export-restored", sheet.href);
    style.textContent = text;
    clone.head.appendChild(style);
    restored += 1;
  }
  return { restored, unreadable };
}

/** 補ったあとでも、写し取った側にスタイルが1つも無い（保存画像が CSS 無しになる）か */
export function cloneHasNoStyles(clone: Document): boolean {
  return Array.from(clone.styleSheets).every((sheet) => {
    try {
      return sheet.cssRules.length === 0;
    } catch {
      return false;
    }
  });
}
