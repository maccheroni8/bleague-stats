// チーム詳細の「チーム画像（10種類）」の窓: 10枚の見本を並べ、選んだ画像をまとめて、または1枚ずつ保存する。
// 数字は開いているシーズンのレギュラーシーズン全体（画面の絞り込みは使わない）。この部品は、メニューで選んだときに初めて読み込む（TeamCardButton）
import { useEffect, useRef, useState, type ReactElement } from "react";
import { canShareExportImage, downloadExportImage, isIOSDevice, shareExportImage } from "../../lib/exportImage";
import { renderGameImage } from "../../lib/gameImages/render";
import type { League } from "../../lib/league";
import { TEAM_CARD_PAGES, teamCardFilename } from "../../lib/teamCard/model";
import { ExportImagePreview } from "../ExportImagePreview";
import { useTeamCard, type TeamCardData } from "./useTeamCard";
import { WideLeaders } from "./wideLeaders";
import { WIDE_OUT_H, WIDE_OUT_W, WideMap } from "./widePages";
import { WideComposition, WideOnCourt, WideRecords, WideStats } from "./widePages2";

const INDEXES = TEAM_CARD_PAGES.map((_, i) => i);
const NO_GAMES = "まだ試合がないため作れません";

/** 1枚分。作れない画像は理由の文字 */
type Page = ReactElement | string;

/** TEAM_CARD_PAGES と同じ並び */
function buildPages({ model, wide, logos }: TeamCardData): Page[] {
  const props = { model, logos };
  return [
    <WideMap {...props} />,
    <WideComposition {...props} />,
    <WideStats {...props} category="traditional" />,
    <WideStats {...props} category="advanced" />,
    <WideStats {...props} category="misc" />,
    <WideStats {...props} category="scoring" />,
    wide.leaders.groups.some((g) => g.players.length > 0) ? <WideLeaders {...props} data={wide.leaders} /> : "掲載基準を満たす選手がいないため作れません",
    wide.onCourt ? <WideOnCourt {...props} data={wide.onCourt} /> : "オンザコートの記録がないため作れません",
    wide.conditions.some((c) => c.length > 0) ? <WideRecords {...props} title="条件別の勝敗" columns={wide.conditions} /> : "当てはまる試合がないため作れません",
    wide.flow.some((c) => c.length > 0) ? <WideRecords {...props} title="試合の流れ別の勝敗" columns={wide.flow} /> : "当てはまる試合がないため作れません",
  ];
}

export default function TeamCardDialog({ season, league, teamId, teamName, onClose, onRetry }: { season: string; league: League; teamId: string; teamName: string; onClose: () => void; /** 読み込みに失敗したとき、窓を開き直す */ onRetry: () => void }) {
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  const pageRefs = useRef<(HTMLDivElement | null)[]>([]);
  const card = useTeamCard(season, league, teamId);
  const [selected, setSelected] = useState<boolean[]>(() => INDEXES.map(() => true));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState(false);
  /** iPhone・iPad で、できた画像（「写真に保存」を押すのを待っている） */
  const [pending, setPending] = useState<File[] | null>(null);
  const [previewNotice, setPreviewNotice] = useState<string | null>(null);
  const alive = useRef(true);
  const ios = isIOSDevice();

  useEffect(() => {
    if (dialog && !dialog.open) dialog.showModal();
  }, [dialog]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const pages: Page[] | null = card.status === "ready" ? buildPages(card.data) : card.status === "empty" ? INDEXES.map(() => NO_GAMES) : null;
  const usable = pages ? INDEXES.filter((i) => typeof pages[i] !== "string") : [];
  const chosen = usable.filter((i) => selected[i]);
  const all = usable.length > 0 && chosen.length === usable.length;

  const save = async (indexes: number[]) => {
    if (busy || indexes.length === 0 || card.status !== "ready") return;
    setBusy(true);
    setError(false);
    const files: File[] = [];
    try {
      // メモリを使いすぎないよう、1枚ずつ順に作る。iPhone・iPad は全部できてから「写真に保存」を出し、ほかは1枚できるたびに保存する
      for (const [n, i] of indexes.entries()) {
        setNotice(`画像を作っています（${n + 1} / ${indexes.length}）`);
        const svg = pageRefs.current[i]?.querySelector("svg");
        if (!svg) throw new Error("画像の元が見つかりませんでした");
        const { blob, ext } = await renderGameImage(svg, WIDE_OUT_W, WIDE_OUT_H);
        if (!alive.current) return;
        const file = new File([blob], teamCardFilename(card.data.model, i, ext), { type: blob.type });
        files.push(file);
        if (ios) continue;
        downloadExportImage(file);
        // 続けて保存すると、ブラウザが2枚目以降を止めることがあるので少し間を空ける
        if (n < indexes.length - 1) await new Promise((r) => setTimeout(r, 350));
      }
      if (ios && canShareExportImage(files)) {
        setNotice("");
        setPreviewNotice(null);
        setPending(files);
        return;
      }
      if (ios) files.forEach((f) => downloadExportImage(f));
      setNotice(`${indexes.length}枚を保存しました`);
    } catch (e) {
      setError(true);
      setNotice(`保存できませんでした：${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  // 「写真に保存」: 押した処理の中で、await を挟まずに共有の画面を開く（押した直後でないと開けない）
  const share = () => {
    if (!pending) return;
    const files = pending;
    void shareExportImage(files).then((result) => {
      if (!alive.current) return;
      if (result === "blocked") setPreviewNotice("共有の画面を開けませんでした。もう一度「写真に保存」を押してください。");
      if (result === "failed") files.forEach((f) => downloadExportImage(f));
      if (result === "shared" || result === "failed") setPending(null);
    });
  };

  return (
    <dialog
      ref={setDialog}
      className="game-images-dialog"
      aria-labelledby="team-card-title"
      onClose={onClose}
      onCancel={(e) => {
        // できた画像を出している間の Esc は、画像の表示だけを閉じる
        if (pending) e.preventDefault();
      }}
    >
      <div className="game-images-heading">
        <h2 id="team-card-title">チーム画像（10種類）</h2>
        <button type="button" onClick={onClose}>
          閉じる
        </button>
      </div>
      <p className="team-card-scope">
        {teamName}・{season}シーズン{card.status === "ready" && card.data.model.asOf && `・${card.data.model.asOf}`}
        <br />
        <strong>レギュラーシーズン全体の数字です。画面の絞り込みは反映されません。</strong>
      </p>
      <p className="game-images-lead">横長（2400×1350）の画像です。{ios ? "画像を作ったあと、「写真に保存」を押すと写真に入ります。" : "保存したい画像にチェックを付けてまとめて、または1枚ずつ保存できます。"}</p>
      <div className="game-images-actions">
        <button type="button" className="game-images-primary" disabled={busy || chosen.length === 0} onClick={() => void save(chosen)}>
          {ios ? `${chosen.length}枚の画像を作る` : all ? `${chosen.length}枚まとめて保存` : `選んだ${chosen.length}枚を保存`}
        </button>
        <button type="button" disabled={busy || usable.length === 0} onClick={() => setSelected(INDEXES.map(() => !all))}>
          {all ? "すべて外す" : "すべて選ぶ"}
        </button>
        <span className={`game-images-notice${error ? " game-images-notice-error" : ""}`} role={error ? "alert" : "status"}>
          {notice}
        </span>
      </div>
      {card.status === "loading" && <p className="loading">見本を用意しています...</p>}
      {card.status === "error" && (
        <p className="empty-message" role="alert">
          データを読み込めませんでした{" "}
          <button type="button" onClick={onRetry}>
            再読み込み
          </button>
        </p>
      )}
      {pages && (
        <div className="game-images-grid team-card-grid">
          {pages.map((page, i) => {
            const title = TEAM_CARD_PAGES[i]!.title;
            const reason = typeof page === "string" ? page : null;
            return (
              <figure key={TEAM_CARD_PAGES[i]!.id} className="game-images-item">
                <div
                  className={reason ? "game-images-thumb team-card-unavailable" : "game-images-thumb"}
                  ref={(el) => {
                    pageRefs.current[i] = el;
                  }}
                >
                  {reason ? <p>{reason}</p> : page}
                </div>
                <figcaption>
                  <label>
                    <input
                      type="checkbox"
                      checked={!reason && (selected[i] ?? false)}
                      disabled={busy || reason !== null}
                      onChange={(e) => setSelected((prev) => prev.map((v, k) => (k === i ? e.target.checked : v)))}
                    />
                    <span>{title}</span>
                  </label>
                  <button type="button" disabled={busy || reason !== null} aria-label={`${title}を${ios ? "画像にする" : "保存"}`} onClick={() => void save([i])}>
                    {ios ? "この1枚を作る" : "この1枚を保存"}
                  </button>
                </figcaption>
              </figure>
            );
          })}
        </div>
      )}
      {/* 窓（dialog）の外に出すと後ろに隠れるので、窓の中に出す */}
      {pending && dialog && <ExportImagePreview files={pending} notice={previewNotice} onShare={share} onClose={() => setPending(null)} container={dialog} />}
    </dialog>
  );
}
