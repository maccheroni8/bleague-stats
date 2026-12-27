// 保存画像に入る写真・ロゴのうち、画面でまだ読み込めていないもの（遅延読み込みで後回しになっている行など）を、
// 写し取った側で読み込んでから描く。html2canvas は元の寸法（naturalWidth）が 0 の画像を描かないので、待たないと空白になる。
// 読み込みは保存を押したときだけで、画面の <img> は変えない
import { exportDebug } from "./exportDebugLog";

/** 写真・ロゴの読み込みを待つ時間の上限（1回の描画で全部あわせて）。保存全体の上限（30秒）より短くして、超えても保存は続ける */
export const IMAGE_WAIT_MS = 8_000;

/** 読み込みを待つ間、写し取った側の <img> に入れておく透明の1ピクセル（src が無いと寸法が無くなり、まわりの並びが変わる） */
const BLANK_IMAGE = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

interface LoadedImage {
  dataUrl: string;
  width: number;
  height: number;
}

/** 写し取った側の、まだ読み込めていない <img> */
export interface PendingImage {
  copy: HTMLImageElement;
  url: string;
  /** url が読めないときに使う URL（シーズンの写真が無いときの今の写真） */
  fallbackUrl: string | null;
}

export function holdPendingImage(copy: HTMLImageElement, source: HTMLImageElement): PendingImage {
  const url = source.currentSrc || source.src;
  copy.setAttribute("src", BLANK_IMAGE);
  return { copy, url, fallbackUrl: source.getAttribute("data-fallback-src") };
}

/** 画像を data: のURLにして読み込む。読めない・時間切れは null */
async function loadImage(url: string, signal: AbortSignal): Promise<LoadedImage | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    return img.naturalWidth > 0 ? { dataUrl, width: img.naturalWidth, height: img.naturalHeight } : null;
  } catch {
    return null;
  }
}

/** 画像に写らないもの（写真なし・上位10名などで隠した行や列）は読み込まない */
function isShown(el: Element): boolean {
  return el.getClientRects().length > 0;
}

function defineImage(copy: HTMLImageElement, loaded: LoadedImage): void {
  copy.setAttribute("src", loaded.dataUrl);
  Object.defineProperty(copy, "currentSrc", { configurable: true, value: loaded.dataUrl });
  Object.defineProperty(copy, "naturalWidth", { configurable: true, value: loaded.width });
  Object.defineProperty(copy, "naturalHeight", { configurable: true, value: loaded.height });
}

/** 読めなかった <img> を、同じ大きさの枠に替える。選手の写真は「NO PHOTO」（画面の PlayerPhoto と同じ表示）、ロゴは空の枠 */
function replaceWithPlaceholder(copy: HTMLImageElement): HTMLElement {
  const doc = copy.ownerDocument;
  const rect = copy.getBoundingClientRect();
  const style = doc.defaultView!.getComputedStyle(copy);
  // 画面に「NO PHOTO」の枠を出す場所（ランキングなど）は、画面の枠と同じ指定（PlayerPhoto の size）にする
  const placeholderSize = Number(copy.getAttribute("data-player-photo")) || 0;
  const width = placeholderSize || rect.width || Number(copy.getAttribute("width")) || 24;
  const height = placeholderSize || rect.height || Number(copy.getAttribute("height")) || width;
  const photo = copy.hasAttribute("data-player-photo");
  const span = doc.createElement("span");
  span.className = photo ? `${copy.className} player-photo player-photo-placeholder`.trim() : copy.className;
  // img だけに当たる指定（位置・余白など）で置かれていても、ずれないようにする
  for (const prop of ["position", "left", "top", "right", "bottom", "transform", "margin", "vertical-align", "border-radius", "flex-shrink"]) {
    span.style.setProperty(prop, style.getPropertyValue(prop));
  }
  if (style.position === "static" || style.position === "relative") span.style.display = "inline-flex";
  span.style.width = `${width}px`;
  span.style.height = `${height}px`;
  if (photo) {
    const text = doc.createElement("span");
    text.className = "player-photo-placeholder-text";
    text.style.fontSize = `${Math.max(8, Math.round(width * 0.2))}px`;
    text.append("NO", doc.createElement("br"), "PHOTO");
    span.append(text);
  }
  copy.replaceWith(span);
  return span;
}

/**
 * 写し取った側の写真・ロゴ（<img> と、グラフの SVG の中の <image>）を、読み込み終わるまで待つ。
 * 読めないもの・上限の時間を超えたものは「NO PHOTO」などの枠にして、保存は止めない。足した枠を返す
 */
export async function settleExportImages(clonedEl: HTMLElement, pending: readonly PendingImage[], waitMs = IMAGE_WAIT_MS): Promise<HTMLElement[]> {
  const images = pending.filter((p) => isShown(p.copy));
  // SVG の中の画像は、data: のURLでないと html2canvas が描けない
  const svgImages = Array.from(clonedEl.querySelectorAll("svg image")).filter((el) => {
    const href = el.getAttribute("href") ?? el.getAttribute("xlink:href") ?? "";
    return href !== "" && !href.startsWith("data:");
  });
  if (images.length === 0 && svgImages.length === 0) return [];
  const started = performance.now();
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve(null);
    }, waitMs);
  });
  const loads = new Map<string, Promise<LoadedImage | null>>();
  const load = (url: string) => {
    let p = loads.get(url);
    if (!p) {
      p = Promise.race([loadImage(url, controller.signal), expired]);
      loads.set(url, p);
    }
    return p;
  };
  const placeholders: HTMLElement[] = [];
  try {
    await Promise.all([
      ...images.map(async ({ copy, url, fallbackUrl }) => {
        const loaded = (await load(url)) ?? (fallbackUrl ? await load(fallbackUrl) : null);
        if (loaded) defineImage(copy, loaded);
        else placeholders.push(replaceWithPlaceholder(copy));
      }),
      ...svgImages.map(async (el) => {
        const href = el.getAttribute("href") ?? el.getAttribute("xlink:href") ?? "";
        const loaded = await load(new URL(href, document.baseURI).href);
        if (loaded) {
          el.removeAttribute("xlink:href");
          el.setAttribute("href", loaded.dataUrl);
        }
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
  exportDebug(
    `写真・ロゴを読み込んだ: ${images.length + svgImages.length}件（読めなかったもの ${placeholders.length}）・${Math.round(performance.now() - started)}ms`,
  );
  return placeholders;
}

/** 画面の部品が、写真の置き場所を調べている途中（data-image-pending の空き枠）の間は待つ。上限を超えたらそのまま進む */
export async function waitForPendingImageSlots(el: HTMLElement, waitMs = IMAGE_WAIT_MS): Promise<void> {
  const until = performance.now() + waitMs;
  while (el.querySelector("[data-image-pending]") && performance.now() < until) await new Promise((r) => setTimeout(r, 50));
}
