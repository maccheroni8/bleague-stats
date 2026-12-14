// サイト上部の虫めがね（選手・チームの検索。DESIGN.md 529章）。一覧（data/search-index.json.gz）は、初めて開いたときに読む。
// 結果は区分（チーム → 選手）ごとに出す。区分を足すときは ResultSection を1つ足す。
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { flushSync } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { teamShortName } from "../../shared/teamNames";
import { fetchSearchIndex } from "../lib/data";
import { searchLeagueOf, type SearchIndexFile, type SearchLeague, type SearchPlayer } from "../lib/searchIndex";
import { searchPlayers, searchTeams, type TeamHit } from "../lib/siteSearch";
import { useTeamLabel } from "../lib/teamLabel";
import { PlayerPhoto } from "./PlayerPhoto";
import { TeamLogo } from "./TeamLogo";

/** 選手の結果を最初に出す数と、「もっと見る」で足す数 */
const PLAYER_PAGE = 10;
const PLAYER_MORE = 30;

const linkTo = (path: string, season: string, league: SearchLeague): string =>
  `${path}?season=${season}${searchLeagueOf(league) === "one" ? "&league=one" : ""}`;

const playerSearchPath = (p: SearchPlayer): string => linkTo(`/players/${p.id}`, p.page, p.league);
const teamSearchPath = (h: TeamHit): string => linkTo(`/teams/${h.team.id}`, h.season, h.league);

export function SiteSearch() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const location = useLocation();

  // ほかのページへ移ったら閉じる（ブラウザの戻るなど）
  useEffect(() => setOpen(false), [location.pathname, location.search]);

  const show = () => {
    // 同じ操作の中で入力欄にフォーカスする（iPhone はあとからのフォーカスでキーボードが出ない）
    flushSync(() => setOpen(true));
    inputRef.current?.focus();
    inputRef.current?.select();
  };
  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  return (
    <>
      <button ref={buttonRef} type="button" className="site-search-button" onClick={show} aria-label="選手・チームを検索" title="選手・チームを検索">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="6.5" />
          <line x1="15.5" y1="15.5" x2="21" y2="21" />
        </svg>
      </button>
      {open && <SearchPanel text={text} onText={setText} onClose={close} onPicked={() => setOpen(false)} inputRef={inputRef} />}
    </>
  );
}

function SearchPanel({
  text,
  onText,
  onClose,
  onPicked,
  inputRef,
}: {
  text: string;
  onText: (v: string) => void;
  onClose: () => void;
  onPicked: () => void;
  inputRef: RefObject<HTMLInputElement>;
}) {
  const navigate = useNavigate();
  const teamLabel = useTeamLabel();
  const [index, setIndex] = useState<SearchIndexFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [limit, setLimit] = useState(PLAYER_PAGE);

  useEffect(() => {
    let alive = true;
    setError(null);
    fetchSearchIndex().then(
      (data) => alive && setIndex(data),
      (e: unknown) => alive && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      alive = false;
    };
  }, [attempt]);

  const teams = useMemo(() => (index ? searchTeams(index, text) : []), [index, text]);
  const players = useMemo(() => (index ? searchPlayers(index, text) : []), [index, text]);

  const go = (path: string) => {
    onPicked();
    navigate(path);
  };
  const first = teams[0] ? teamSearchPath(teams[0]) : players[0] ? playerSearchPath(players[0]) : null;

  return (
    <div
      className="site-search-backdrop"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={(e) => e.key === "Escape" && !e.nativeEvent.isComposing && onClose()}
    >
      <div className="site-search-panel" role="dialog" aria-modal="true" aria-label="選手・チームを検索">
        <form
          className="site-search-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (first) go(first);
          }}
        >
          <input
            ref={inputRef}
            type="search"
            className="site-search-input"
            placeholder="選手・チームの名前"
            aria-label="選手・チームの名前"
            autoComplete="off"
            enterKeyHint="search"
            value={text}
            onChange={(e) => {
              onText(e.target.value);
              setLimit(PLAYER_PAGE);
            }}
          />
          <button type="button" className="site-search-close" onClick={onClose}>
            閉じる
          </button>
        </form>
        <div className="site-search-results">
          {error ? (
            <p className="site-search-note">
              検索の一覧を読み込めませんでした（{error}）
              <button type="button" className="site-search-more" onClick={() => setAttempt((n) => n + 1)}>
                もう一度読み込む
              </button>
            </p>
          ) : !index ? (
            <p className="site-search-note">読み込み中...</p>
          ) : !text.trim() ? (
            <p className="site-search-note">全シーズン（2016-17〜）の選手とチームを、名前の一部で探せます。</p>
          ) : teams.length === 0 && players.length === 0 ? (
            <p className="site-search-note">見つかりませんでした。</p>
          ) : (
            <>
              {teams.length > 0 && (
                <ResultSection title="チーム" count={teams.length}>
                  {teams.map((h) => (
                    <ResultRow key={h.team.id} path={teamSearchPath(h)} onPick={go}>
                      <span className="site-search-image">
                        <TeamLogo teamId={h.team.id} season={h.season} size={32} placeholder />
                      </span>
                      <span className="site-search-text">
                        <span className="site-search-name">{teamLabel(h.team.id, h.team.name)}</span>
                        {h.team.former.length > 0 && (
                          <span className="site-search-sub">
                            旧：
                            {h.team.former
                              // スマホ幅で旧名称の略称が今の略称と同じになるときは、正式名称で出す
                              .map((f) => (teamLabel(h.team.id, f.name) === teamLabel(h.team.id, h.team.name) ? f.name : teamLabel(h.team.id, f.name)))
                              .join("・")}
                          </span>
                        )}
                        {h.matchedFormer && <span className="site-search-sub">{h.season}シーズンのページを開きます</span>}
                      </span>
                    </ResultRow>
                  ))}
                </ResultSection>
              )}
              {players.length > 0 && (
                <ResultSection title="選手" count={players.length}>
                  {players.slice(0, limit).map((p) => (
                    <ResultRow key={p.id} path={playerSearchPath(p)} onPick={go}>
                      <span className="site-search-image">
                        <PlayerPhoto playerId={p.id} season={p.to} teamId={p.teamId} size={40} placeholder />
                      </span>
                      <span className="site-search-text">
                        <span className="site-search-name">{p.name}</span>
                        <span className="site-search-sub">
                          {p.from === p.to ? p.to : `${p.from}〜${p.to}`}　{teamShortName(p.teamId, p.team)}
                          {p.others ? " ほか" : ""}
                        </span>
                      </span>
                    </ResultRow>
                  ))}
                </ResultSection>
              )}
              {players.length > limit && (
                <button type="button" className="site-search-more" onClick={() => setLimit((n) => n + PLAYER_MORE)}>
                  選手をもっと見る（残り{players.length - limit}人）
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function ResultSection({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <section className="site-search-section">
      <h2 className="site-search-heading">
        {title}（{count}）
      </h2>
      <ul className="site-search-list">{children}</ul>
    </section>
  );
}

function ResultRow({ path, onPick, children }: { path: string; onPick: (path: string) => void; children: ReactNode }) {
  return (
    <li>
      {/* 新しいタブでも開けるよう、行はリンクにする（HashRouter なので href は #/ から） */}
      <a
        className="site-search-row"
        href={`#${path}`}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          onPick(path);
        }}
      >
        {children}
      </a>
    </li>
  );
}
