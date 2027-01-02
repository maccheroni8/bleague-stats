import { useMemo, useRef } from "react";
import type { LeagueRankingGameType, TeamColors } from "../../shared/types";
import { teamShortName } from "../../shared/teamNames";
import { ACTIVE_LABEL, activeNote } from "../lib/activePlayers";
import { CAREER_PCT_ITEMS, careerAverageDirection, careerAverageRows, careerPctRuleLabel, listedCareerRows } from "../lib/careerAverage";
import { CAREER_TOTALS_VERSION, type CareerClass } from "../lib/careerTotalsFile";
import { classTokens, type PlayerGroupFilter } from "../lib/classificationFilter";
import { buildExportFilename, classTitleLabel, classificationConditionLabels, classificationLabels, composeLabels, gameTypeLabels, leagueVenueLabels, WIDE_FILENAME_MAX_BYTES, type LeagueVenue } from "../lib/conditionLabels";
import { fetchCareerTotals } from "../lib/data";
import { useLastTeamCheck } from "../lib/lastTeam";
import { useLeague } from "../lib/league";
import { statJa } from "../lib/statNames";
import { teamChipColor } from "../lib/teamChipColors";
import { useJsonData } from "../lib/useJsonData";
import { ClassificationNotes } from "./ClassificationNotes";
import { ConditionTitle } from "./ConditionTitle";
import { ExportImageButton } from "./ExportImageButton";
import { ExportTarget } from "./ExportTarget";
import { LastTeamName } from "./LastTeamName";
import { PlayerNamePool } from "./PlayerNamePool";
import { PlayerPhoto } from "./PlayerPhoto";
import { RankedList } from "./RankedList";
import { ResponsivePlayerName } from "./ResponsivePlayerName";

const TOP_N = 20;
/** 登録区分の選択（1つだけ）→ 数える試合の区分。まとめの「外国籍・帰化・アジア」は3つの合計 */
const CLASSES_OF: Record<string, readonly CareerClass[]> = {
  日本人: ["jp"],
  "外国籍・帰化・アジア": ["foreign", "naturalized", "asia"],
  外国籍: ["foreign"],
  帰化: ["naturalized"],
  アジア特別枠: ["asia"],
};

/**
 * ランキング > 個人 > 通算記録の「平均」の表: 通算の1試合平均（通算の合計÷出場試合数）と、通算の成功率（成功数÷試投数）。
 * 条件の選択欄は親（CareerRecordRanking.tsx）が合計と共通で出す。データは平均を選んだときだけ読む
 */
export function CareerAverageRanking({
  item,
  venue,
  gameType,
  classification,
  activeOn,
  minGames,
  teamColors,
}: {
  item: { key: string; label: string };
  venue: LeagueVenue;
  gameType: LeagueRankingGameType;
  classification: PlayerGroupFilter;
  activeOn: boolean;
  minGames: number;
  teamColors: Record<string, TeamColors> | undefined;
}) {
  const exportRef = useRef<HTMLDivElement>(null);
  const league = useLeague();
  const isLast = useLastTeamCheck(true);
  const { data: file, loading, error } = useJsonData(() => fetchCareerTotals(league), [league], { discardStale: true });
  const classToken = classTokens(classification)[0];
  const classes = classToken === undefined ? null : (CLASSES_OF[classToken] ?? []);
  const targets = useMemo(
    () => (file?.version === CAREER_TOTALS_VERSION ? careerAverageRows(file, { key: item.key, gameType, venue, classes, activeOnly: activeOn, minGames }) : []),
    // classes は classToken だけで決まる
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [file, item.key, gameType, venue, classToken, activeOn, minGames],
  );
  const rows = listedCareerRows(targets, item.key);

  const pct = CAREER_PCT_ITEMS.find((d) => d.key === item.key);
  const criteria = composeLabels(`通算${minGames}試合以上`, careerPctRuleLabel(item.key));
  const conditionsFor = (labels: string[]) =>
    composeLabels(activeOn && ACTIVE_LABEL, classification !== "all" && labels, leagueVenueLabels(venue), gameTypeLabels(gameType, null), criteria);
  const conditions = conditionsFor(classificationLabels(classification));
  const exportConditions = conditionsFor(classificationConditionLabels(classification));
  const classTitle = classTitleLabel(classification);
  // 成功率は平均ではなく通算の率なので「個人通算 3P%ランキング」
  const kind = pct ? "個人通算" : "個人通算平均";
  const name = pct ? pct.label : statJa(item.label);
  const filename = buildExportFilename([kind, "歴代", name, ...(classTitle ? [classTitle] : []), ...exportConditions], "png", WIDE_FILENAME_MAX_BYTES - 30);

  if (loading) return <p className="loading">読み込み中...</p>;
  if (error || file?.version !== CAREER_TOTALS_VERSION) return <p className="error-message">平均のデータを読み込めませんでした。時間をおいて開き直してください。</p>;
  const subtitle = (
    <div className="filter-block">
      <p className="page-subtitle">
        対象{targets.length}名中、上位{TOP_N}名を表示（掲載基準: {criteria.join("・")}）
        {rows.length < targets.length && "　※ 平均が0.00の選手は並べていません"}
      </p>
    </div>
  );
  if (rows.length === 0)
    return (
      <>
        {subtitle}
        <p className="empty-message">{targets.length === 0 ? "この条件では該当選手がいません" : "この条件では、平均が0.00より大きい選手がいません"}</p>
      </>
    );
  return (
    <>
      {subtitle}
      <ExportImageButton targetRef={exportRef} filename={filename} baseDate={{ kind: "allTime", gameType }} ranking={{ media: "写真", unit: "名", top: TOP_N }} />
      <ExportTarget
        ref={exportRef}
        className={`export-target-compact export-target-rankings-player export-target-teamcol export-target-related${pct ? " export-target-related3" : ""}`}
        baseDate={{ kind: "allTime", gameType }}
      >
        <ConditionTitle
          title={`歴代 ${kind} ${name}ランキング`}
          conditions={conditions}
          exportTitle={`歴代 ${classTitle ? `${classTitle} ` : ""}${kind} ${name}ランキング`}
          exportConditions={exportConditions}
        />
        <PlayerNamePool names={rows.map((r) => r.info.name)}>
          <RankedList
            rows={rows}
            def={{ key: item.key, label: item.label, value: (r) => r.value, format: (r) => r.text, ...careerAverageDirection(item.key) }}
            rowKey={(r) => r.playerId}
            name={(r) => <ResponsivePlayerName name={r.info.name} exportLineFirst />}
            subLabel={(r) => (
              <>
                <LastTeamName teamId={r.info.teamId} name={r.info.teamName} last={isLast(r.info.latestSeason, [r.playerId])} />・{r.info.latestSeason}シーズンまで在籍確認
              </>
            )}
            related={{
              labels: ["G", ...(pct?.relatedLabels ?? [])],
              of: (r) => [r.games, ...(pct ? [r.made!, r.tried!] : [])].map((v) => v.toLocaleString()),
            }}
            linkTo={(r) => `/players/${r.playerId}?season=${r.info.latestSeason}`}
            teamColor={(r) => teamColors?.[r.info.teamId]?.primary}
            chipColor={(r) => teamChipColor(r.info.teamId, teamColors)}
            colorSeason={() => undefined /* 通算は今の色 */}
            avatar={(r) => <PlayerPhoto playerId={r.playerId} size={56} className="player-cell-photo" placeholder />}
            exportKeepSub
            teamCol={{
              abbr: (r) => teamShortName(r.info.teamId, r.info.teamName),
              subWide: (r) => `${isLast(r.info.latestSeason, [r.playerId]) ? "最終所属・" : ""}${r.info.latestSeason}シーズンまで在籍確認`,
            }}
            nameLineFirst
            limit={TOP_N}
            compact
          />
          {activeOn && <p className="rule-change-footnote">※ {activeNote()}</p>}
          <ClassificationNotes filter={classification} scope="allTime" />
        </PlayerNamePool>
      </ExportTarget>
    </>
  );
}
