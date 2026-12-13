import type { ReactNode } from "react";
import { SeasonLink as RouterLink } from "./SeasonLink";
import type { League } from "../lib/league";
import { teamShortName } from "../../shared/teamNames";
import {
  PERIOD_KEYS,
  PERIOD_LABELS,
  PERIOD_RECORD_KINDS,
  periodAverage,
  periodAverageStatKey,
  rankPeriodGames,
  type PeriodAverageStat,
  type PeriodKey,
  type PeriodRecordKind,
  type RankedPeriodGame,
} from "../../shared/teamPeriodRecords";
import type { LeagueRankingGameType, LeagueTeamRankingsFile, PeriodAveragesFile, TeamGameLog } from "../../shared/types";
import { fetchPeriodAverages } from "../lib/data";
import { filterByGameType } from "../../shared/gameType";
import { usePageState } from "../lib/pageStateCache";
import { statDescription } from "../lib/statDescriptions";
import { useJsonData } from "../lib/useJsonData";
import { useMediaQuery } from "../lib/useMediaQuery";
import { StatHeaderLabel } from "./StatHeaderLabel";
import { WHOLE_GAME_KEY, WHOLE_GAME_LABEL, rankWholeGames } from "../lib/wholeGameRecords";
import { SortTh } from "./SortTh";
import { sortRowsBy, useTableSort } from "../lib/useTableSort";

/**
 * クォーター別・前後半別・延長の記録と1試合平均（チーム詳細「クラブレコード」「通算成績」。DESIGN.md 143章・256章）。1Q〜後半は延長戦を含めない。延長はすべての延長の合計
 */

type RecordGame = TeamGameLog & { season: string };

type RowKey = PeriodKey | typeof WHOLE_GAME_KEY;

/** 上位10位（同じ記録はすべて）のうち、最初に出す件数。これを超える分は「ほか◯試合」にまとめ、「すべて表示」で開く */
const TOP_RANK = 10;
const COLLAPSED_ROWS = 20;

const PBP_NOTE = "公式のクォーター別スコアが欠けている試合のため、プレーバイプレーの得点から出した値";

function formatRecordValue(kind: PeriodRecordKind, value: number): string {
  if (kind === "bestDiff" || kind === "worstDiff") return value > 0 ? `+${value}` : String(value);
  return String(value);
}

/** 日付の表記。スマホ幅は年を2桁にする（表の幅に収めるため） */
function formatDate(date: string, narrow: boolean): string {
  const d = date.replace(/-/g, "/");
  return narrow ? d.slice(2) : d;
}

function opponentLabel(g: TeamGameLog): string {
  return `${g.isHome ? "vs" : "@"} ${teamShortName(g.opponentTeamId, g.opponentTeamName)}`;
}

// --- クラブレコード: クォーター別レコード ---

export function ClubPeriodRecords<G extends RecordGame>({
  games,
  stateKey,
  mode: controlledMode,
  teamLabel,
  linkFor,
  wholeGame = false,
}: {
  games: G[];
  stateKey: string;
  /** 記録/ワーストを外から決める（チーム全体「記録」のシーズン。このときは切り替えのボタンを出さない） */
  mode?: "record" | "worst";
  /** 複数チームの試合を並べるとき、試合の欄に記録したチームを出す */
  teamLabel?: (g: G) => ReactNode;
  /** 指定時、表のマスを押すと展開するのではなく、その区間・記録のランキングページへ移る（チーム全体「記録」のシーズン。DESIGN.md 191章） */
  linkFor?: (period: PeriodKey, kind: PeriodRecordKind) => string;
  /** 先頭に「試合全体」の行（最終スコア・延長を含む）を足す（チーム詳細のクラブレコード） */
  wholeGame?: boolean;
}) {
  const [ownMode, setMode] = usePageState<"record" | "worst">(`${stateKey}:mode`, "record");
  const mode = controlledMode ?? ownMode;
  const [selected, setSelected] = usePageState<{ period: RowKey; kind: PeriodRecordKind } | null>(`${stateKey}:selected`, null);
  const [showAll, setShowAll] = usePageState(`${stateKey}:showAll`, false);
  const gridSort = useTableSort();
  const topSort = useTableSort();
  const narrow = useMediaQuery("(max-width: 560px)");
  const kinds = PERIOD_RECORD_KINDS.filter((k) => k.mode === mode);
  const selectedKind = selected && kinds.some((k) => k.key === selected.kind) ? selected : null;

  const rowKeys: RowKey[] = wholeGame ? [WHOLE_GAME_KEY, ...PERIOD_KEYS] : PERIOD_KEYS;
  const rowLabel = (r: RowKey) => (r === WHOLE_GAME_KEY ? WHOLE_GAME_LABEL : PERIOD_LABELS[r]);
  const ranked = new Map<string, RankedPeriodGame<G>[]>();
  for (const period of rowKeys)
    for (const k of kinds) ranked.set(`${period}:${k.key}`, period === WHOLE_GAME_KEY ? rankWholeGames(games, k.key) : rankPeriodGames(games, period, k.key));

  // 「ほか◯試合」の行。無いマスも同じ高さにそろえるため、空の行を置く（複数チームの表〔teamLabel あり〕は今のまま）
  const tiesLine = (ties: number) =>
    ties > 1 ? (
      <span className="period-records-date">ほか{ties - 1}試合</span>
    ) : teamLabel ? null : (
      <span className="period-records-date" aria-hidden="true">
        &nbsp;
      </span>
    );

  const select = (period: RowKey, kind: PeriodRecordKind) => {
    setSelected((prev) => (prev && prev.period === period && prev.kind === kind ? null : { period, kind }));
    setShowAll(false);
  };

  const topRows = selectedKind ? (ranked.get(`${selectedKind.period}:${selectedKind.kind}`) ?? []).filter((r) => r.rank <= TOP_RANK) : [];
  const visibleRows = showAll ? topRows : topRows.slice(0, COLLAPSED_ROWS);
  const hiddenCount = topRows.length - visibleRows.length;
  const selectedLabel = selectedKind
    ? `${rowLabel(selectedKind.period)} ${PERIOD_RECORD_KINDS.find((k) => k.key === selectedKind.kind)!.label}`
    : null;

  return (
    <div className="period-records">
      {!controlledMode && (
      <div className="mode-toggle period-range-toggle">
        {(["record", "worst"] as const).map((m) => (
          <button
            key={m}
            type="button"
            className={mode === m ? "active" : ""}
            onClick={() => {
              setMode(m);
              setSelected(null);
              setShowAll(false);
            }}
          >
            {m === "record" ? "記録" : "ワースト"}
          </button>
        ))}
      </div>
      )}
      <div className="table-scroll period-records-grid-scroll">
        <table className={`sortable-table period-records-grid${teamLabel ? "" : " period-records-uniform"}`}>
          <thead>
            <tr>
              <SortTh table={gridSort} sortKey="period" className="align-left" title={statDescription("区間", "team")}>
                区間
              </SortTh>
              {kinds.map((k) => (
                <SortTh table={gridSort} sortKey={k.key} key={k.key} className="align-left" title={statDescription(k.label, "team")}>
                  <StatHeaderLabel label={k.label} />
                </SortTh>
              ))}
            </tr>
          </thead>
          <tbody>
            {sortRowsBy(rowKeys, gridSort.sort, {
              period: (p) => rowKeys.indexOf(p),
              ...Object.fromEntries(kinds.map((k) => [k.key, (p: RowKey) => ranked.get(`${p}:${k.key}`)?.[0]?.value])),
            }).map((period) => (
              <tr key={period}>
                <td className="align-left period-records-period">{rowLabel(period)}</td>
                {kinds.map((k) => {
                  const list = ranked.get(`${period}:${k.key}`) ?? [];
                  const best = list[0];
                  const ties = list.filter((r) => r.rank === 1).length;
                  const isSelected = selectedKind?.period === period && selectedKind.kind === k.key;
                  return (
                    <td key={k.key} className="align-left">
                      {best ? (
                        linkFor ? (
                          <RouterLink to={linkFor(period as PeriodKey, k.key)} className="period-records-cell">
                          <span className="period-records-value">
                            {formatRecordValue(k.key, best.value)}
                            {best.score.fromPbp && <span title={PBP_NOTE}>※</span>}
                          </span>
                          {teamLabel && <span className="period-records-team">{teamLabel(best.game)}</span>}
                          <span className="period-records-date">{formatDate(best.game.date, narrow)}</span>
                          {tiesLine(ties)}
                          </RouterLink>
                        ) : (
                        <button
                          type="button"
                          className={`period-records-cell${isSelected ? " is-selected" : ""}`}
                          onClick={() => select(period, k.key)}
                          aria-pressed={isSelected}
                        >
                          <span className="period-records-value">
                            {formatRecordValue(k.key, best.value)}
                            {best.score.fromPbp && <span title={PBP_NOTE}>※</span>}
                          </span>
                          {teamLabel && <span className="period-records-team">{teamLabel(best.game)}</span>}
                          <span className="period-records-date">{formatDate(best.game.date, narrow)}</span>
                          {tiesLine(ties)}
                        </button>
                        )
                      ) : (
                        "-"
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {selectedKind ? (
        <div className="period-records-top">
          <h4 className="share-trend-title">{selectedLabel}（上位{TOP_RANK}位）</h4>
          <div className="table-scroll">
            <table className="sortable-table period-records-top-table">
              <thead>
                <tr>
                  <SortTh table={topSort} sortKey="rank" className="align-right">#</SortTh>
                  <SortTh table={topSort} sortKey="value" className="align-right" title={statDescription(PERIOD_RECORD_KINDS.find((k) => k.key === selectedKind.kind)!.label, "team")}>
                    記録
                  </SortTh>
                  {selectedKind.period !== WHOLE_GAME_KEY && (
                    <SortTh table={topSort} sortKey="periodScore" className="align-right" title={statDescription("区間のスコア", "team")}>
                      区間のスコア
                    </SortTh>
                  )}
                  <SortTh table={topSort} sortKey="finalScore" className="align-right" title={statDescription("最終スコア", "team")}>
                    最終スコア
                  </SortTh>
                  <SortTh table={topSort} sortKey="date" className="align-left">試合</SortTh>
                </tr>
              </thead>
              <tbody>
                {sortRowsBy(topRows, topSort.sort, {
                  rank: (r) => r.rank,
                  value: (r) => r.value,
                  // スコアは得点差で並べる
                  periodScore: (r) => r.score.pts - r.score.oppPts,
                  finalScore: (r) => (r.game.teamScore ?? 0) - (r.game.opponentScore ?? 0),
                  date: (r) => r.game.date,
                })
                  .slice(0, visibleRows.length)
                  .map((r) => (
                  <tr key={`${r.game.scheduleKey}-${r.game.isHome ? "h" : "a"}`}>
                    <td className="align-right rank-cell">{r.rank}</td>
                    <td className="align-right rank-value">
                      {formatRecordValue(selectedKind.kind, r.value)}
                      {r.score.fromPbp && <span title={PBP_NOTE}>※</span>}
                    </td>
                    {selectedKind.period !== WHOLE_GAME_KEY && (
                      <td className="align-right">
                        {r.score.pts}-{r.score.oppPts}
                      </td>
                    )}
                    <td className="align-right">
                      {r.game.teamScore}-{r.game.opponentScore}
                    </td>
                    <td className="align-left">
                      <RouterLink to={`/games/${r.game.scheduleKey}?season=${r.game.season}`} className="cell-link">
                        {formatDate(r.game.date, narrow)}
                        {narrow ? <br /> : " "}
                        {teamLabel && <>{teamLabel(r.game)} </>}
                        {opponentLabel(r.game)}
                      </RouterLink>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {(hiddenCount > 0 || showAll) && topRows.length > COLLAPSED_ROWS && (
            <button className="load-more-button" type="button" onClick={() => setShowAll((v) => !v)}>
              {showAll ? `上位${COLLAPSED_ROWS}件のみ表示` : `ほか${hiddenCount}試合（すべて表示）`}
            </button>
          )}
        </div>
      ) : linkFor ? null : (
        <p className="page-subtitle">表のマスを押すと、その区間・記録の上位{TOP_RANK}位（同じ記録はすべて）を表示します</p>
      )}
    </div>
  );
}

// --- 通算成績: シーズンごとの区間別1試合平均 ---

const AVERAGE_COLUMNS: { stat: PeriodAverageStat; label: string; rankKey: "ptsRank" | "oppPtsRank" | "diffRank" }[] = [
  { stat: "pts", label: "区間得点", rankKey: "ptsRank" },
  { stat: "oppPts", label: "区間失点", rankKey: "oppPtsRank" },
  { stat: "diff", label: "区間得失点", rankKey: "diffRank" },
];

function formatAverage(stat: PeriodAverageStat, v: number): string {
  const s = v.toFixed(2);
  return stat === "diff" && v > 0 ? `+${s}` : s;
}

export function SeasonPeriodAverages({
  teamId,
  careerData,
  gameType,
  leagueRankings,
  stateKey,
  league = "premier",
}: {
  teamId: string;
  league?: League;
  /** シーズンの古い順 */
  careerData: { season: string; logs: TeamGameLog[] }[];
  gameType: LeagueRankingGameType;
  leagueRankings: LeagueTeamRankingsFile | null | undefined;
  stateKey: string;
}) {
  const [period, setPeriod] = usePageState<PeriodKey>(`${stateKey}:period`, "q1");
  const averageSort = useTableSort({ key: "season", dir: "desc" });
  const seasons = careerData.map((cd) => cd.season);
  const { data: files } = useJsonData(
    () => Promise.all(seasons.map((s) => fetchPeriodAverages(s, league))),
    [seasons.join(","), league],
  );
  const fileBySeason = new Map<string, PeriodAveragesFile>();
  (files ?? []).forEach((f, i) => {
    if (f) fileBySeason.set(seasons[i]!, f);
  });

  const rows = [...careerData]
    .reverse()
    .map((cd) => ({ season: cd.season, avg: periodAverage(filterByGameType(cd.logs, gameType), period), ranks: fileBySeason.get(cd.season)?.byGameType[gameType]?.[teamId]?.[period] }))
    .filter((r) => r.avg !== null);
  const career = periodAverage(filterByGameType(careerData.flatMap((cd) => cd.logs), gameType), period);

  return (
    <div className="period-averages">
      <div className="mode-toggle period-range-toggle">
        {PERIOD_KEYS.map((p) => (
          <button key={p} type="button" className={period === p ? "active" : ""} onClick={() => setPeriod(p)}>
            {PERIOD_LABELS[p]}
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className="empty-message">この条件の試合がありません</p>
      ) : (
        <div className="table-scroll">
          <table className="sortable-table period-averages-table">
            <thead>
              <tr>
                <SortTh table={averageSort} sortKey="season" className="align-left">シーズン</SortTh>
                <SortTh table={averageSort} sortKey="games" className="align-right" title={statDescription("試合数", "team")}>
                  G
                </SortTh>
                {AVERAGE_COLUMNS.map((c) => (
                  <SortTh table={averageSort} sortKey={c.stat} key={c.stat} className="align-right" title={statDescription(c.label, "team")}>
                    {c.label}
                  </SortTh>
                ))}
              </tr>
            </thead>
            <tbody>
              {sortRowsBy(rows, averageSort.sort, {
                season: (r) => r.season,
                games: (r) => r.avg!.games,
                ...Object.fromEntries(AVERAGE_COLUMNS.map((c) => [c.stat, (r: (typeof rows)[number]) => r.avg![c.stat]])),
              }).map((r) => (
                <tr key={r.season}>
                  <td className="align-left">{r.season}</td>
                  <td className="align-right">{r.avg!.games}</td>
                  {AVERAGE_COLUMNS.map((c) => (
                    <td key={c.stat} className="align-right">
                      <span className="period-averages-value">{formatAverage(c.stat, r.avg![c.stat])}</span>
                      {r.ranks && (
                        <span className="rank-sublabel period-averages-rank">
                          {r.ranks[c.rankKey]}位/{r.ranks.teams}
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
              {career && (
                <tr className="period-averages-total">
                  <td className="align-left">通算</td>
                  <td className="align-right">{career.games}</td>
                  {AVERAGE_COLUMNS.map((c) => {
                    const rank = leagueRankings?.periodCareerAverage?.[gameType]?.[periodAverageStatKey(period, c.stat)]?.[teamId];
                    return (
                      <td key={c.stat} className="align-right">
                        <span className="period-averages-value">{formatAverage(c.stat, career[c.stat])}</span>
                        {rank && (
                          <span className="rank-sublabel period-averages-rank">
                            {rank.rank}位/{rank.totalTeams}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
