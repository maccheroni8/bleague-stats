import { useState } from "react";
import { useTeamLogoUrl } from "../lib/useTeamLogoUrl";

/** 一覧のチーム名の左に出すロゴ。取得できないときは何も出さない */
export function TeamListLogo({ teamId, name, season }: { teamId: string; name: string; season?: string | null }) {
  const [failed, setFailed] = useState(false);
  const logoUrl = useTeamLogoUrl();
  return failed ? null : <img src={logoUrl(teamId, season)} alt="" title={name} width={24} height={24} className="team-logo team-list-logo" loading="eager" onError={() => setFailed(true)} />;
}
