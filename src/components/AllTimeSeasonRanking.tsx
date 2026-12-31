import { TOV_BALLS_FAILED } from "../lib/tovBalls";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { RankedList, type RankableStat } from "./RankedList";
import { ExportImageButton } from "./ExportImageButton";
import { ExportTarget } from "./ExportTarget";
import { ConditionTitle } from "./ConditionTitle";
import { PlayerPhoto } from "./PlayerPhoto";
import { TeamLogo } from "./TeamLogo";
import { TeamChip } from "./TeamChip";
import { fetchSeasons } from "../lib/data";
import { useJsonData } from "../lib/useJsonData";
import { leagueSeasonEntries, type League } from "../lib/league";
import { isPastSeason } from "../lib/season";
import { usePlayerSeasonRanking, type PlayerRankingParams } from "../lib/playerSeasonRanking";
import { useTeamSeasonRanking, type TeamRankingParams } from "../lib/teamSeasonRanking";
import { isRookieFilter, rookieKindOf } from "../lib/classificationFilter";
import { rookieSupportedSeason, useSeasonRookies } from "../lib/rookieFilter";
import { useCurrentPlayerNames } from "../lib/currentPlayerNames";
import { usePlayerLabel } from "../lib/playerLabel";
import { useTeamLabel } from "../lib/teamLabel";
import { teamShortName } from "../../shared/teamNames";
import { teamChipColor } from "../lib/teamChipColors";
import { teamColorOf } from "../lib/teamSeasonColors";
import type { TeamColors } from "../../shared/types";

/**
 * ランキング > シーズン成績 > 「歴代」（DESIGN.md 494章）。過去のシーズンも合わせた「1シーズンの成績」のランキング（1行＝1シーズンの1選手・1チーム）。
 * 値は各季のシーズン成績のランキングと同じ部品（usePlayerSeasonRanking・useTeamSeasonRanking）を季ごとに回して出し、別の計算は作らない
 * （その季のランキングで見た値と同じになる）。載る基準もその季のランキングと同じ。季ごとの部品は画面に何も描かない集め役（Collector）で、
 * 集まった行を値の順に並べ直すだけ。読み込みが重くなる条件（試合ログを読む Misc・Scoring・試合種別・試合の条件など）は、呼び出し側で選べなくする
 */

/** 歴代では選べない条件・項目の理由 */
export const ALLTIME_HEAVY_REASON = "歴代では選べません（読み込みが重いため）";

export const ALLTIME_TOP_N = 20;

/** 歴代の対象のシーズン（古い順）。B.PREMIER は試合のあるシーズン（旧B1 の 2016-17 から）、B.ONE は記録のあるシーズン */
export function useAllTimeSeasons(league: League): string[] | null {
  const { data: seasons } = useJsonData(() => fetchSeasons(), []);
  return useMemo(() => (seasons ? leagueSeasonEntries(league, seasons).filter((s) => s.hasCompletedGames).map((s) => s.season) : null), [seasons, league]);
}

/** 今季（シーズン途中）の行は「（途中）」と書かず、行を薄い色で塗る（画面・保存画像。DESIGN.md 495章） */
const currentRowClass = (r: { season: string }): string | undefined => (isPastSeason(r.season) ? undefined : "rank-row-current");

/** 保存画像の左下（データの基準日の行）に書く注記。今季の行が画像に入るときだけ lib/exportImage.ts が足す */
export const ALLTIME_CURRENT_ROW_NOTE = "薄い色の行は今季（シーズン途中）";

/** 表のシーズンの列（年度は折り返さない） */
function AllTimeSeasonCell({ season }: { season: string }) {
  return <span className="rank-season-year">{season}</span>;
}

/** 1つの季の集めた結果 */
interface SeasonResult<R> {
  rows: R[];
  label: string;
  higherIsBetter?: boolean;
  neutral?: boolean;
  relatedLabels?: string[];
}
type ResultMap<R> = ReadonlyMap<string, SeasonResult<R> | { error: string } | null>;

/** 季ごとの結果を集める。全部の季がそろうまで null（読み込み中） */
function useCollected<R>(seasons: readonly string[] | null) {
  const [map, setMap] = useState<ResultMap<R>>(new Map());
  const onResult = useCallback((season: string, result: SeasonResult<R> | { error: string } | null) => {
    setMap((prev) => {
      if (prev.get(season) === result) return prev;
      const next = new Map(prev);
      next.set(season, result);
      return next;
    });
  }, []);
  const done = !!seasons && seasons.every((s) => { const r = map.get(s); return !!r; });
  const loadedCount = seasons ? seasons.filter((s) => !!map.get(s)).length : 0;
  const error = seasons?.map((s) => map.get(s)).find((r): r is { error: string } => !!r && "error" in r)?.error ?? null;
  const results = done ? seasons!.map((s) => map.get(s) as SeasonResult<R>) : null;
  return { onResult, done, loadedCount, error, results };
}

/** 季ごとの集め役の結果を、値が変わったときだけ親に渡す */
function useReport<R>(season: string, result: SeasonResult<R> | { error: string } | null, onResult: (season: string, r: SeasonResult<R> | { error: string } | null) => void) {
  const last = useRef<typeof result | undefined>(undefined);
  useEffect(() => {
    if (last.current === result) return;
    last.current = result;
    onResult(season, result);
  }, [season, result, onResult]);
}

// ---------------------------------------------------------------- 個人

export interface AllTimePlayerRow {
  key: string;
  season: string;
  playerId: string;
  /** その季の表記（並べるときは今の登録名にそろえる） */
  seasonName: string;
  teamId: string;
  teamName: string;
  position: string | undefined;
  value: number;
  text: string;
  games: number | undefined;
  related: string[] | undefined;
}

type PlayerCollectParams = Omit<PlayerRankingParams, "rookieIds">;

function PlayerSeasonCollector({ season, league, params, onResult }: { season: string; league: League; params: PlayerCollectParams; onResult: (season: string, r: SeasonResult<AllTimePlayerRow> | { error: string } | null) => void }) {
  const rookieActive = isRookieFilter(params.group);
  const rookies = useSeasonRookies(season, rookieActive, league, rookieKindOf(params.group) ?? "rookie");
  const r = usePlayerSeasonRanking(season, { ...params, rookieIds: rookies.ids }, { league });
  const ready = !r.playersLoading && !r.waiting && !(rookieActive && (rookies.loading || !rookies.ids));
  const error = r.playersError ?? (rookieActive ? rookies.error : null) ?? null;
  const relatedKey = r.related ? r.related.labels.join("|") : "";
  const result = useMemo<SeasonResult<AllTimePlayerRow> | { error: string } | null>(() => {
    if (error) return { error };
    if (!ready) return null;
    // ルーキーを選べないシーズン（2016-17）は、ルーキーを選んだときは誰も載らない
    if (rookieActive && !rookieSupportedSeason(season)) return { rows: [], label: r.rankDef.label };
    const rows = r.shownRows.map((p) => {
      const club = r.clubOf(p);
      return {
        key: `${season}:${p.playerId}`,
        season,
        playerId: p.playerId,
        seasonName: p.name,
        teamId: club.teamId,
        teamName: club.teamName,
        position: p.position,
        value: r.rankDef.value(p),
        text: r.rankDef.format(p),
        games: r.gamesDividedBy(p),
        related: r.related?.of(p),
      };
    });
    return { rows, label: r.rankDef.label, higherIsBetter: r.rankDef.higherIsBetter, neutral: r.rankDef.neutral, relatedLabels: r.related?.labels };
    // rankDef・gamesDividedBy・clubOf・related は描くたびに作り直される関数なので、中身を決める値（行・項目・平均／合計）で作り直す
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error, ready, r.shownRows, r.selectedItem, r.rankMode, relatedKey, season, rookieActive]);
  useReport(season, result, onResult);
  return null;
}

export function PlayerAllTimeRanking({
  league,
  params,
  teamColors,
  title,
  conditions,
  exportTitle,
  exportConditions,
  statConditions,
  filename,
  notes,
}: {
  league: League;
  params: PlayerCollectParams;
  teamColors: Record<string, TeamColors> | undefined;
  title: string;
  conditions: string[];
  exportTitle: string;
  exportConditions: string[];
  statConditions?: { labels: string[]; joiner: string };
  filename: string;
  notes?: ReactNode;
}) {
  const seasons = useAllTimeSeasons(league);
  const { onResult, done, loadedCount, error, results } = useCollected<AllTimePlayerRow>(seasons);
  const names = useCurrentPlayerNames(true);
  const exportRef = useRef<HTMLDivElement>(null);
  const merged = useMemo(() => (results ? results.flatMap((r) => r.rows) : []), [results]);
  const nameOf = (r: AllTimePlayerRow) => names.names?.get(r.playerId) ?? r.seasonName;
  const playerLabel = usePlayerLabel(merged.map(nameOf));
  const teamLabel = useTeamLabel();
  const head = results?.find((r) => r.rows.length > 0) ?? results?.[0];
  const relatedLabels = results?.find((r) => r.relatedLabels)?.relatedLabels;
  const def: RankableStat<AllTimePlayerRow> | null = head
    ? { key: params.statKey, label: head.label, higherIsBetter: head.higherIsBetter, neutral: head.neutral, value: (r) => r.value, format: (r) => r.text }
    : null;
  // 値の無い行（「-」）は並べない
  const ranked = useMemo(() => merged.filter((r) => Number.isFinite(r.value)), [merged]);

  return (
    <>
      {seasons?.map((s) => <PlayerSeasonCollector key={`${league}-${s}`} season={s} league={league} params={params} onResult={onResult} />)}
      <div className="filter-block">
        <p className="page-subtitle">
          {seasons ? `${seasons[0]}〜${seasons[seasons.length - 1]}の${seasons.length}シーズン` : ""}
          {done ? `・対象${ranked.length}件中、上位${ALLTIME_TOP_N}件を表示（1行＝1シーズンの1選手）` : ""}
        </p>
      </div>
      {error ? (
        <p className="error-message">{error}</p>
      ) : !done || !def || names.loading ? (
        <p className="loading">読み込み中...（{loadedCount}／{seasons?.length ?? "-"}シーズン）</p>
      ) : (
        <>
          <ExportImageButton targetRef={exportRef} filename={filename} baseDate={{ kind: "allTime", gameType: "regular" }} ranking={{ media: "写真", unit: "名", top: ALLTIME_TOP_N }} />
          <ExportTarget
            ref={exportRef}
            baseDate={{ kind: "allTime", gameType: "regular" }}
            footerNote={ALLTIME_CURRENT_ROW_NOTE}
            className={`export-target-compact export-target-rankings-player export-target-teamcol export-target-seasoncol${relatedLabels ? " export-target-related" : ""}${relatedLabels && relatedLabels.length >= 3 ? " export-target-related3" : ""}`}
          >
            <ConditionTitle title={title} conditions={conditions} exportTitle={exportTitle} exportConditions={exportConditions} statConditions={statConditions} />
            <RankedList
              rows={ranked}
              def={def}
              rowKey={(r) => r.key}
              unit="シーズン"
              gamesOf={(r) => r.games}
              related={relatedLabels ? { labels: relatedLabels, of: (r) => r.related } : undefined}
              name={(r) => playerLabel(nameOf(r))}
              subLabel={(r) => {
                const team = teamLabel(r.teamId, r.teamName);
                const rest = [r.position, r.games === undefined ? undefined : `${r.games}試合`].filter(Boolean).join("・");
                return (
                  <>
                    {team && <TeamChip teamId={r.teamId} season={r.season}>{team}</TeamChip>}
                    {team && rest ? "・" : ""}
                    {rest}
                  </>
                );
              }}
              linkTo={(r) => `/players/${r.playerId}?season=${r.season}`}
              teamColor={(r) => teamColorOf(teamColors, r.teamId, r.season)?.primary}
              chipColor={(r) => teamChipColor(r.teamId, teamColors, r.season)}
              colorSeason={(r) => r.season}
              avatar={(r) => <PlayerPhoto playerId={r.playerId} size={56} className="player-cell-photo" placeholder season={r.season} teamId={r.teamId} />}
              teamCol={{ abbr: (r) => teamShortName(r.teamId, r.teamName) }}
              seasonCol={(r) => <AllTimeSeasonCell season={r.season} />}
              rowClass={currentRowClass}
              nameLineFirst
              limit={ALLTIME_TOP_N}
              compact
            />
            {notes}
          </ExportTarget>
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------- チーム

export interface AllTimeTeamRow {
  key: string;
  season: string;
  teamId: string;
  teamName: string;
  value: number;
  text: string;
  recordText: string | undefined;
}

/** チームの季ごとの行の取り出し方（今のシーズン成績のランキングの表と同じ: Traditional〜Scoring・Shooting・Forced TOV で値の定義・順位を付けない行・試合数の書き方が違う） */
export type TeamRowsOf = (r: ReturnType<typeof useTeamSeasonRanking>, season: string) => { rows: Omit<AllTimeTeamRow, "key" | "season">[]; def: { label: string; higherIsBetter?: boolean; neutral?: boolean } } | null;

function TeamSeasonCollector({ season, league, params, foulIndex, rowsOf, onResult }: { season: string; league: League; params: TeamRankingParams; foulIndex: boolean; rowsOf: TeamRowsOf; onResult: (season: string, r: SeasonResult<AllTimeTeamRow> | { error: string } | null) => void }) {
  const r = useTeamSeasonRanking(season, params, { league, foulIndex });
  const ready =
    !r.teamsLoading && !!r.teams && !r.gameLogsLoading && !!r.gameLogsByTeam && !r.rawGamesLoading && r.periodDataReady && !r.classLoading;
  const error = r.teamsError ?? (r.classUnreadable ? "登録区分別の値を読み込めませんでした。" : r.tovBallsFailed ? TOV_BALLS_FAILED : null);
  const result = useMemo<SeasonResult<AllTimeTeamRow> | { error: string } | null>(() => {
    if (error) return { error };
    if (!ready) return null;
    const got = rowsOf(r, season);
    if (!got) return { rows: [], label: "" };
    return {
      rows: got.rows.map((row) => ({ ...row, key: `${season}:${row.teamId}`, season })),
      label: got.def.label,
      higherIsBetter: got.def.higherIsBetter,
      neutral: got.def.neutral,
    };
    // r の中の関数は描くたびに作り直されるので、行の元（boxRows など）と項目で作り直す
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error, ready, r.boxRows, r.teamsWithShotTypes, r.teamsWithForcedTurnovers, r.teamDef?.key, r.shootingDef?.key, r.forcedTurnoverDef.key, params, season]);
  useReport(season, result, onResult);
  return null;
}

export function TeamAllTimeRanking({
  league,
  params,
  foulIndex,
  rowsOf,
  teamColors,
  title,
  conditions,
  statConditions,
  filename,
  notes,
}: {
  league: League;
  params: TeamRankingParams;
  foulIndex: boolean;
  rowsOf: TeamRowsOf;
  teamColors: Record<string, TeamColors> | undefined;
  title: string;
  conditions: string[];
  statConditions?: { labels: string[]; joiner: string };
  filename: string;
  notes?: ReactNode;
}) {
  const seasons = useAllTimeSeasons(league);
  const { onResult, done, loadedCount, error, results } = useCollected<AllTimeTeamRow>(seasons);
  const exportRef = useRef<HTMLDivElement>(null);
  const teamLabel = useTeamLabel();
  const merged = useMemo(() => (results ? results.flatMap((r) => r.rows).filter((r) => Number.isFinite(r.value)) : []), [results]);
  const head = results?.find((r) => r.rows.length > 0);
  const def: RankableStat<AllTimeTeamRow> | null = head
    ? { key: params.statKey, label: head.label, higherIsBetter: head.higherIsBetter, neutral: head.neutral, value: (r) => r.value, format: (r) => r.text }
    : null;

  return (
    <>
      {seasons?.map((s) => <TeamSeasonCollector key={`${league}-${s}`} season={s} league={league} params={params} foulIndex={foulIndex} rowsOf={rowsOf} onResult={onResult} />)}
      <div className="filter-block">
        <p className="page-subtitle">
          {seasons ? `${seasons[0]}〜${seasons[seasons.length - 1]}の${seasons.length}シーズン` : ""}
          {done ? `・対象${merged.length}件中、上位${ALLTIME_TOP_N}件を表示（1行＝1シーズンの1チーム）` : ""}
        </p>
      </div>
      {error ? (
        <p className="error-message">{error}</p>
      ) : !done ? (
        <p className="loading">読み込み中...（{loadedCount}／{seasons?.length ?? "-"}シーズン）</p>
      ) : !def ? (
        <p className="empty-message">この項目の記録があるシーズンがありません</p>
      ) : (
        <>
          <ExportImageButton targetRef={exportRef} filename={filename} baseDate={{ kind: "allTime", gameType: "regular" }} ranking={{ media: "ロゴ", unit: "チーム", top: ALLTIME_TOP_N }} />
          <ExportTarget ref={exportRef} baseDate={{ kind: "allTime", gameType: "regular" }} footerNote={ALLTIME_CURRENT_ROW_NOTE} className="export-target-compact export-target-rankings-team export-target-seasoncol">
            <ConditionTitle title={title} conditions={conditions} statConditions={statConditions} />
            <RankedList
              statScope="team"
              rows={merged}
              def={def}
              rowKey={(r) => r.key}
              unit="シーズン"
              recordTextOf={(r) => r.recordText}
              name={(r) => teamLabel(r.teamId, r.teamName)}
              linkTo={(r) => `/teams/${r.teamId}?season=${r.season}`}
              teamColor={(r) => teamColorOf(teamColors, r.teamId, r.season)?.primary}
              chipColor={(r) => teamChipColor(r.teamId, teamColors, r.season)}
              colorSeason={(r) => r.season}
              saveAbbr={(r) => teamShortName(r.teamId, r.teamName)}
              avatar={(r) => <TeamLogo teamId={r.teamId} size={48} />}
              seasonCol={(r) => <AllTimeSeasonCell season={r.season} />}
              rowClass={currentRowClass}
              limit={ALLTIME_TOP_N}
              compact
            />
            {notes}
          </ExportTarget>
        </>
      )}
    </>
  );
}
