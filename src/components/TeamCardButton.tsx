// チーム詳細の保存メニューの「チーム画像（10種類）」。画像の部品・データは、選んだときに初めて読み込む
import { useState, type ComponentType } from "react";
import type { League } from "../lib/league";
import { useSaveMenuEntry } from "./SaveMenu";

interface Props {
  season: string;
  league: League;
  teamId: string;
  teamName: string;
}

export function TeamCardButton(props: Props) {
  const [Dialog, setDialog] = useState<ComponentType<Props & { onClose: () => void; onRetry: () => void }> | null>(null);
  const [open, setOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const press = async () => {
    setFailed(false);
    if (Dialog) {
      setOpen(true);
      return;
    }
    setLoading(true);
    try {
      const { default: loaded } = await import("./teamCard/TeamCardDialog");
      setDialog(() => loaded);
      setOpen(true);
    } catch (e) {
      console.error(e);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };
  const saveEntry = useSaveMenuEntry({
    label: "チーム画像（10種類）",
    order: 1,
    title: "レギュラーシーズン全体の数字をまとめた画像",
    disabled: loading,
    busyLabel: loading ? "読み込み中…" : null,
    onSelect: () => void press(),
  });
  return (
    <>
      {saveEntry}
      {open && Dialog && <Dialog key={`${props.league}/${props.season}/${props.teamId}/${attempt}`} {...props} onClose={() => setOpen(false)} onRetry={() => setAttempt((n) => n + 1)} />}
      {failed && (
        <div className="ai-export-load-error" role="alert">
          <p>チーム画像の画面を読み込めませんでした。改善しないときは、ページを読み込み直してください。</p>
          <div className="ai-export-load-error-actions">
            <button type="button" onClick={() => window.location.reload()}>
              ページを読み込み直す
            </button>
            <button type="button" onClick={() => setFailed(false)}>
              閉じる
            </button>
          </div>
        </div>
      )}
    </>
  );
}
