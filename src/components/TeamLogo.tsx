import { useState } from "react";
import { useTeamLogoUrl } from "../lib/useTeamLogoUrl";

// data/logos/{teamId}.png（今のロゴ）は、過去に在籍した30クラブすべてにある。過去の季のロゴは data/logos/seasons/（台帳 ledger.json）（降格したクラブ分も取得済み。チームIDは名称が変わっても同じ）。
// 取得できなかった場合（ファイルの欠け・通信の失敗）は、既定では要素ごと非表示にする。
// placeholder を付けると、同じ大きさの空の枠を出す（歴代の記録の一覧のように、行の高さをそろえたい場所用）
export function TeamLogo({
  teamId,
  size = 24,
  className,
  placeholder = false,
  season,
}: {
  teamId: string;
  size?: number;
  className?: string;
  placeholder?: boolean;
  /** 出すロゴのシーズン。省くと画面・行のシーズン（TeamColorSeasonContext）、null で今のロゴ（DESIGN.md 499章） */
  season?: string | null;
}) {
  const logoUrl = useTeamLogoUrl();
  const [failed, setFailed] = useState(false);
  const cls = `team-logo${className ? ` ${className}` : ""}`;
  if (failed && placeholder) {
    return <span className={`${cls} team-logo-placeholder`} style={{ width: size, height: size }} aria-hidden="true" />;
  }
  return (
    <img
      src={logoUrl(teamId, season)}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      className={cls}
      onError={(e) => {
        if (placeholder) setFailed(true);
        else e.currentTarget.style.display = "none";
      }}
    />
  );
}
