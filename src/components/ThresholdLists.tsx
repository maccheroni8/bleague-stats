import type { TeamColors } from "../../shared/types";
import { teamChipColor } from "../lib/teamChipColors";
import { teamColorOf } from "../lib/teamSeasonColors";
import { formatAgeOnDate } from "../../shared/gameAge";
import { formatPct } from "../lib/format";
import { GAME_RECORD_TIE_EXPAND_MAX } from "../lib/gameRecordQuery";
import { useNarrow } from "../lib/teamLabel";
import type { StreakGame, ThresholdAgeRow, ThresholdAgeWhich, ThresholdCountRow, ThresholdCountSort, ThresholdStreakRow } from "../lib/thresholdQuery";
import { PlayerNamePool } from "./PlayerNamePool";
import { PlayerPhoto } from "./PlayerPhoto";
import { RankedList } from "./RankedList";
import { teamShortName } from "../../shared/teamNames";
import { ResponsivePlayerName } from "./ResponsivePlayerName";
import { ResponsiveTeamName } from "./ResponsiveTeamName";
import { LastTeamName } from "./LastTeamName";
import { useLastTeamCheck } from "../lib/lastTeam";

/** 達成記録の一覧（DESIGN.md 223章）。達成試合数・連続記録・達成時の年齢の3つで共通の見た目（写真・名前・値・名前の下の行） */
const RANK_TOP_N = 20;

type Colors = Record<string, TeamColors> | undefined;

/** 見出しを押した並べ替えの受け渡し（向きはURLに持つ。普通の個人ランキングと同じ RankedList の並べ替えを使う） */
export type ThresholdSortProps = {
  reversed: boolean;
  onReversedChange: (reversed: boolean) => void;
  onDirChange: (dir: "asc" | "desc") => void;
};
const sortPropsOf = (s: ThresholdSortProps) => ({ sortReversed: s.reversed, onSortReversedChange: s.onReversedChange, onSortDirChange: s.onDirChange });

function CountLine({ r, sort, allTime, last, withoutTeam = false }: { r: ThresholdCountRow; sort: ThresholdCountSort; allTime: boolean; last: boolean; withoutTeam?: boolean }) {
  const span = r.firstSeason === r.lastSeason ? r.lastSeason : `${r.firstSeason}〜${r.lastSeason}`;
  return (
    <>
      <span className="record-date-nowrap">
        {sort === "count" ? `出場${r.games}試合・達成率${formatPct(r.rate)}` : `${r.count}試合／出場${r.games}試合`}
      </span>
      {withoutTeam ? (
        last && <span className="record-date-nowrap">　最終所属</span>
      ) : (
        <>
          {"　"}
          <LastTeamName teamId={r.teamId} name={r.teamName} last={last} />
        </>
      )}
      {allTime && <span className="record-date-nowrap">　{span}</span>}
    </>
  );
}

export function ThresholdCountList({
  rows,
  sort,
  allTime,
  teamColors,
  sortProps,
}: {
  rows: ThresholdCountRow[];
  sort: ThresholdCountSort;
  allTime: boolean;
  teamColors: Colors;
  sortProps: ThresholdSortProps;
}) {
  const isLast = useLastTeamCheck(allTime);
  return (
    <PlayerNamePool names={rows.map((e) => e.playerName)}>
      <RankedList
        rows={rows}
        def={{
          key: `threshold:count:${sort}`,
          label: sort === "count" ? "達成試合数" : "達成率",
          value: (e) => e.value,
          format: (e) => (sort === "count" ? String(e.count) : formatPct(e.rate)),
          higherIsBetter: true,
        }}
        tieKey={(e) => String(e.value)}
        rowKey={(e) => e.playerId}
        name={(e) => <ResponsivePlayerName name={e.playerName} exportLineFirst />}
        subLabel={(e) => <CountLine r={e} sort={sort} allTime={allTime} last={isLast(e.lastSeason, [e.playerId])} />}
        linkTo={(e) => `/players/${e.playerId}?season=${e.lastSeason}`}
        teamColor={(e) => teamColorOf(teamColors, e.teamId, allTime ? undefined : e.lastSeason)?.primary}
        chipColor={(e) => teamChipColor(e.teamId, teamColors, allTime ? undefined : e.lastSeason)}
        colorSeason={(e) => allTime ? undefined : e.lastSeason}
        avatar={(e) => <PlayerPhoto playerId={e.playerId} size={56} className="player-cell-photo" placeholder season={allTime ? null : e.lastSeason} teamId={e.teamId} />}
        exportKeepSub
        teamCol={{
          abbr: (e) => teamShortName(e.teamId, e.teamName),
          // 名前の下は出場試合数・達成率（と最終所属・通算のシーズン）。チームはチームの列に出す
          subWide: (e) => <CountLine r={e} sort={sort} allTime={allTime} last={isLast(e.lastSeason, [e.playerId])} withoutTeam />,
        }}
        nameLineFirst
        limit={RANK_TOP_N}
        tieExpandMax={GAME_RECORD_TIE_EXPAND_MAX}
        {...sortPropsOf(sortProps)}
        compact
      />
    </PlayerNamePool>
  );
}

/** 連続の開始・終了の試合1つ: 「開始 2017-04-29（2016-17） 新潟 @ 三遠　PTS 12」 */
function StreakGameLine({ label, g, ongoing, withoutTeam = false }: { label: string; g: StreakGame; ongoing?: boolean; withoutTeam?: boolean }) {
  const narrow = useNarrow();
  const date = narrow ? g.date.replace(/-/g, "/").slice(2) : g.date;
  return (
    <span className="threshold-line">
      <span className="record-date-nowrap">
        {label} {date}（{g.season}）
      </span>
      {narrow ? " " : "　"}
      {!withoutTeam && <ResponsiveTeamName teamId={g.teamId} name={g.teamName} always nowrap chip />}{withoutTeam ? "" : " "}{g.isHome ? "vs" : "@"}{" "}
      <ResponsiveTeamName teamId={g.opponentTeamId} name={g.opponentTeamName} always nowrap chip />
      {g.detail && <span className="record-date-nowrap">　{g.detail}</span>}
      {ongoing && <span className="threshold-ongoing">継続中</span>}
    </span>
  );
}

export function ThresholdStreakList({ rows, ongoingOnly, teamColors, sortProps }: { rows: ThresholdStreakRow[]; ongoingOnly: boolean; teamColors: Colors; sortProps: ThresholdSortProps }) {
  return (
    <PlayerNamePool names={rows.map((e) => e.playerName)}>
      <RankedList
        rows={rows}
        def={{ key: `threshold:streak:${ongoingOnly ? "ongoing" : "best"}`, label: "連続", value: (e) => e.value, format: (e) => String(e.value), higherIsBetter: true }}
        tieKey={(e) => String(e.value)}
        rowKey={(e) => e.playerId}
        name={(e) => <ResponsivePlayerName name={e.playerName} exportLineFirst />}
        subLabel={(e) => (
          <>
            <StreakGameLine label="開始" g={e.start} />
            <StreakGameLine label="終了" g={e.end} ongoing={e.ongoing} />
          </>
        )}
        linkTo={(e) => `/players/${e.playerId}?season=${e.end.season}`}
        teamColor={(e) => teamColorOf(teamColors, e.teamId, e.end.season)?.primary}
        chipColor={(e) => teamChipColor(e.teamId, teamColors, e.end.season)}
        colorSeason={(e) => e.end.season}
        avatar={(e) => <PlayerPhoto playerId={e.playerId} size={56} className="player-cell-photo" placeholder season={e.end.season} teamId={e.teamId} />}
        exportKeepSub
        teamCol={{
          abbr: (e) => teamShortName(e.teamId, e.end.teamName),
          // 名前の下は連続の開始・終了の試合（日付・対戦相手）。自チームはチームの列に出す
          subWide: (e) => (
            <>
              <StreakGameLine label="開始" g={e.start} withoutTeam />
              <StreakGameLine label="終了" g={e.end} ongoing={e.ongoing} withoutTeam />
            </>
          ),
        }}
        nameLineFirst
        limit={RANK_TOP_N}
        tieExpandMax={GAME_RECORD_TIE_EXPAND_MAX}
        unit="人"
        {...sortPropsOf(sortProps)}
        compact
      />
    </PlayerNamePool>
  );
}

/** 達成時の年齢の一覧: 値は「18歳269日」。名前の下に、達成した試合（日付・シーズン・対戦・しきい値の項目の値） */
export function ThresholdAgeList({ rows, which, teamColors, sortProps }: { rows: ThresholdAgeRow[]; which: ThresholdAgeWhich; teamColors: Colors; sortProps: ThresholdSortProps }) {
  const narrow = useNarrow();
  return (
    <PlayerNamePool names={rows.map((e) => e.playerName)}>
      <RankedList
        rows={rows}
        def={{
          key: `threshold:age:${which}`,
          label: "達成時の年齢",
          value: (e) => e.value,
          format: (e) => formatAgeOnDate(e.age),
          // 最年少は若い（小さい）方が上位、最年長は大きい方が上位
          higherIsBetter: which === "old",
        }}
        tieKey={(e) => String(e.value)}
        rowKey={(e) => e.playerId}
        name={(e) => <ResponsivePlayerName name={e.playerName} exportLineFirst />}
        subLabel={(e) => (
          <>
            <span className="record-date-nowrap">
              {narrow ? e.date.replace(/-/g, "/").slice(2) : e.date}（{e.season}）
            </span>
            {narrow ? " " : "　"}
            <ResponsiveTeamName teamId={e.teamId} name={e.teamName} always nowrap chip /> {e.isHome ? "vs" : "@"}{" "}
            <ResponsiveTeamName teamId={e.opponentTeamId} name={e.opponentTeamName} always nowrap chip />
            {e.detail && <span className="record-date-nowrap">　{e.detail}</span>}
          </>
        )}
        linkTo={(e) => `/players/${e.playerId}?season=${e.season}`}
        subLinkTo={(e) => `/games/${e.scheduleKey}?season=${e.season}`}
        teamColor={(e) => teamColorOf(teamColors, e.teamId, e.season)?.primary}
        chipColor={(e) => teamChipColor(e.teamId, teamColors, e.season)}
        colorSeason={(e) => e.season}
        avatar={(e) => <PlayerPhoto playerId={e.playerId} size={56} className="player-cell-photo" placeholder season={e.season} teamId={e.teamId} />}
        exportKeepSub
        teamCol={{
          abbr: (e) => teamShortName(e.teamId, e.teamName),
          // 名前の下は達成した試合（日付・対戦相手・項目の値）。自チームはチームの列に出す
          subWide: (e) => (
            <>
              <span className="record-date-nowrap">
                {e.date}（{e.season}）
              </span>
              {"　"}
              {e.isHome ? "vs" : "@"} <ResponsiveTeamName teamId={e.opponentTeamId} name={e.opponentTeamName} always nowrap chip />
              {e.detail && <span className="record-date-nowrap">　{e.detail}</span>}
            </>
          ),
        }}
        nameLineFirst
        limit={RANK_TOP_N}
        tieExpandMax={GAME_RECORD_TIE_EXPAND_MAX}
        unit="人"
        {...sortPropsOf(sortProps)}
        compact
      />
    </PlayerNamePool>
  );
}
