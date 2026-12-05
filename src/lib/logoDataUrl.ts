import { useEffect, useState } from "react";
import { teamLogoUrl } from "./data";
import { useTeamColorSeason } from "./teamSeasonColors";

/**
 * グラフ（SVG）の中の <image> は、画像として保存するとき外部のファイルを読めず、ロゴが抜ける。
 * そこでロゴを data: のURLにして埋め込む（SVG の中に画像そのものが入るので保存画像にも出る）。
 * 読み込めるまでは元のURLのまま（画面の表示は変わらない）。読み込んだ結果はロゴのURL（チーム・季のロゴ）ごとに使い回す。
 * シーズンを渡すと、その季のロゴ（DESIGN.md 499章）
 */
const cache = new Map<string, string>();
const pending = new Map<string, Promise<string | null>>();

function loadLogoDataUrl(teamId: string, season?: string | null): Promise<string | null> {
  const src = teamLogoUrl(teamId, season);
  const done = cache.get(src);
  if (done) return Promise.resolve(done);
  let p = pending.get(src);
  if (!p) {
    p = fetch(src)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then(
        (blob) =>
          new Promise<string | null>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(blob);
          }),
      )
      .catch(() => null)
      .then((url) => {
        if (url) cache.set(src, url);
        pending.delete(src);
        return url;
      });
    pending.set(src, p);
  }
  return p;
}

/** チームのロゴのURL（読み込めたら data: のURL、まだなら元のURL）を返す関数。読み込めたら画面を描き直す。
 * ロゴの季は画面のシーズン（TeamColorSeasonContext） */
export function useTeamLogoSources(teamIds: readonly string[]): (teamId: string) => string {
  const [, setVersion] = useState(0);
  const season = useTeamColorSeason();
  const key = `${season ?? ""}|${teamIds.join(",")}`;
  useEffect(() => {
    let alive = true;
    const missing = teamIds.filter((id) => !cache.has(teamLogoUrl(id, season)));
    if (missing.length === 0) return;
    void Promise.all(missing.map((id) => loadLogoDataUrl(id, season))).then(() => {
      if (alive) setVersion((v) => v + 1);
    });
    return () => {
      alive = false;
    };
    // teamIds の中身（key）が変わったときだけ読み込む
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return (teamId) => {
    const src = teamLogoUrl(teamId, season);
    return cache.get(src) ?? src;
  };
}

/** 動画用: チームのロゴを画像として読み込む（読み込めなかったチームは含めない） */
export async function loadLogoImages(teamIds: readonly string[], season?: string | null): Promise<Map<string, HTMLImageElement>> {
  const urls = await Promise.all(teamIds.map((id) => loadLogoDataUrl(id, season)));
  const out = new Map<string, HTMLImageElement>();
  await Promise.all(
    teamIds.map(async (id, i) => {
      const url = urls[i];
      if (!url) return;
      const img = new Image();
      img.src = url;
      try {
        await img.decode();
        out.set(id, img);
      } catch {
        /* 読み込めなかったロゴは点で描く */
      }
    }),
  );
  return out;
}
