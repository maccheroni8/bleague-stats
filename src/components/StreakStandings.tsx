import { useMemo, useState } from "react";
import type { ResultOnlyGameEntry } from "../../shared/resultOnlyGames";
import { formatTeamStreak } from "../../shared/teamRecords";
import type { TeamGameLog } from "../../shared/types";
import { buildExportFilename, composeLabels, gameTypeLabels } from "../lib/conditionLabels";
import { fetchTeams } from "../lib/data";
import { formatRecord } from "../lib/format";
import { GLOSSARY_ANCHORS } from "../lib/glossaryAnchors";
import type { League } from "../lib/league";
import { buildStreakTeamRow, signedStreak, STREAKS_STANDINGS_LABEL, type StreakTeamRow } from "../lib/streaksTab";
import { filterByGameType } from "../lib/playerSeasonBoxscore";
import { teamNameSortValue } from "../lib/teamLabel";
import { useJsonData } from "../lib/useJsonData";
import { ConditionTitle } from "./ConditionTitle";
import { GlossaryNote } from "./GlossaryNote";
import { ResponsiveTeamName } from "./ResponsiveTeamName";
import { ResultOnlyNote } from "./ResultOnlyNote";
import { SavableBlock } from "./SavableBlock";
import { SaveTeamChip } from "./SaveTeamChip";
import { sortOrderLabel } from "./SortMark";
import { SortableTable, type Column } from "./SortableTable";
import { OtherRuns, StreakPeriod } from "./StreakRecordCard";
import { TeamLogo } from "./TeamLogo";

const venueCell = (v: { maxWin: number; maxLoss: number } | null, key: "maxWin" | "maxLoss") => (v ? String(v[key]) : "-");

function periodColumn(key: "maxWin" | "maxLoss", label: string): Column<StreakTeamRow> {
  const kind = key === "maxWin" ? "win" : "loss";
  return {
    key: `${key}Period`,
    label,
    align: "left",
    // 終わった日付の新しい順（継続中が一番上）
    sortValue: (r) => (r.all[key]?.runs[0] ? (r.all[key]!.runs[0]!.ongoing ? "9999-99-99" : r.all[key]!.runs[0]!.last.date) : ""),
    render: (r) => {
      const max = r.all[key];
      if (!max || max.length === 0) return "-";
      return (
        <span className="streak-table-period">
          <StreakPeriod run={max.runs[0]!} kind={kind} />
          <OtherRuns runs={max.runs.slice(1)} kind={kind} />
        </span>
      );
    },
  };
}

const COLUMNS: Column<StreakTeamRow>[] = [
  {
    key: "team",
    label: "チーム",
    align: "left",
    sortValue: (r) => teamNameSortValue(r.team.teamId, r.team.teamName),
    render: (r) => (
      <span className="team-name-cell">
        <TeamLogo teamId={r.team.teamId} size={20} />
        <ResponsiveTeamName teamId={r.team.teamId} name={r.team.teamName} />
        <SaveTeamChip teamId={r.team.teamId} name={r.team.teamName} />
      </span>
    ),
  },
  { key: "g", label: "G", sortValue: (r) => r.games, format: (r) => String(r.games) },
  { key: "record", label: "勝敗", sortValue: (r) => r.wins - r.losses, format: (r) => formatRecord(r.wins, r.losses) },
  { key: "current", label: "連勝/連敗", sortValue: (r) => signedStreak(r.all.current), format: (r) => formatTeamStreak(r.all.current) },
  { key: "maxWin", label: "最多連勝", sortValue: (r) => r.all.maxWin?.length ?? 0, format: (r) => String(r.all.maxWin?.length ?? 0) },
  periodColumn("maxWin", "連勝の期間"),
  { key: "maxLoss", label: "最多連敗", sortValue: (r) => r.all.maxLoss?.length ?? 0, format: (r) => String(r.all.maxLoss?.length ?? 0) },
  periodColumn("maxLoss", "連敗の期間"),
  { key: "homeMaxWin", label: "ホーム最多連勝", sortValue: (r) => r.home?.maxWin ?? -1, format: (r) => venueCell(r.home, "maxWin") },
  { key: "homeMaxLoss", label: "ホーム最多連敗", sortValue: (r) => r.home?.maxLoss ?? -1, format: (r) => venueCell(r.home, "maxLoss") },
  { key: "awayMaxWin", label: "アウェー最多連勝", sortValue: (r) => r.away?.maxWin ?? -1, format: (r) => venueCell(r.away, "maxWin") },
  { key: "awayMaxLoss", label: "アウェー最多連敗", sortValue: (r) => r.away?.maxLoss ?? -1, format: (r) => venueCell(r.away, "maxLoss") },
];

/**
 * 順位表の「連勝・連敗」タブ（以前は全チームスタッツの「Streaks」。DESIGN.md 261章・601章）。レギュラーシーズンの連勝・連敗だけで、絞り込みは無い。
 * 結果だけの試合（不戦勝など）も数える（順位表・クラブレコードと同じ部品）
 */
export function StreakStandings({
  season,
  league,
  gameLogsByTeam,
  resultOnlyGames,
  seasonRunning,
}: {
  season: string;
  league: League;
  /** 結果だけの試合を足した試合ログ（順位表ページで読んだもの） */
  gameLogsByTeam: Map<string, TeamGameLog[]> | null;
  resultOnlyGames: ResultOnlyGameEntry[] | undefined;
  /** そのシーズンがまだ終わっていないか（続いている連続を「継続中」にする） */
  seasonRunning: boolean;
}) {
  // 行の元の並び（同じ値のときの並び）とチーム名は teams.json のもの
  const { data: teams, error } = useJsonData(() => fetchTeams(season, league), [season, league]);
  const [sortText, setSortText] = useState("");
  const rows = useMemo(
    () =>
      teams && gameLogsByTeam
        ? teams.map((team) => buildStreakTeamRow(team, season, filterByGameType(gameLogsByTeam.get(team.teamId) ?? [], "regular"), seasonRunning))
        : null,
    [teams, gameLogsByTeam, season, seasonRunning],
  );
  if (error) return <p className="error-message">{error}</p>;
  if (!rows) return <p className="loading">読み込み中...</p>;

  const conditions = composeLabels(gameTypeLabels("regular", season), "シーズン内の連続", sortText || null);
  return (
    <div>
      <p className="standings-tab-note">レギュラーシーズンだけの値です。</p>
      <SavableBlock
        teamLabels
        filename={buildExportFilename([`${season}シーズン`, STREAKS_STANDINGS_LABEL, ...conditions])}
        baseDate={{ kind: "season", season, gameType: "regular" }}
        className="export-target-standings export-target-streaks"
      >
        <ConditionTitle title={`${season}シーズン ${STREAKS_STANDINGS_LABEL}`} exportScope={`${season}シーズン`} conditions={conditions} />
        <div className="table-scroll">
          <SortableTable
            rowNumbers
            statScope="team"
            onSortChange={(s) => setSortText(sortOrderLabel(s.label, s.dir === "desc"))}
            columns={COLUMNS}
            rows={rows}
            rowKey={(r) => r.team.teamId}
            defaultSortKey="maxWin"
            linkTo={(r) => `/teams/${r.team.teamId}`}
          />
        </div>
        <p className="page-subtitle">
          レギュラーシーズンの連勝・連敗です（そのシーズンの中だけ。ホーム・アウェー別は、その会場の試合だけを並べた連続）。今も続いている連続は終わりを「継続中」と書きます。
        </p>
        <GlossaryNote anchor={GLOSSARY_ANCHORS.teamStreaks} label={STREAKS_STANDINGS_LABEL} scope="結果だけの試合（不戦勝など）も数えます。" />
        <ResultOnlyNote games={resultOnlyGames} />
      </SavableBlock>
    </div>
  );
}
