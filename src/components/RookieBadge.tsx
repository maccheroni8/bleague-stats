/**
 * ルーキーの印（DESIGN.md 217-3章）。名前の右に付ける小さなバッジで、デスクトップは「Rookie」、スマホ幅（560px以下）は「R」（ツールチップは常に「Rookie」）。
 * 個人詳細ページ（選手のページ）だけに付ける。ほかの画面では出さない。付けるかどうかは呼び出し側が `useIsRookie` の結果で決める（行のシーズンで判定する）
 */
export function YouthBadge() {
  return (
    <span className="rookie-badge" title="ユース育成特別枠">
      <span className="rookie-badge-full">ユース育成特別枠</span>
      <span className="rookie-badge-short" aria-hidden="true">
        Y
      </span>
    </span>
  );
}

export function RookieBadge() {
  return (
    <span className="rookie-badge" title="Rookie">
      <span className="rookie-badge-full">Rookie</span>
      <span className="rookie-badge-short" aria-hidden="true">
        R
      </span>
    </span>
  );
}
