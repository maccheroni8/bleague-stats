import { LEAGUE_VIEWS, LEAGUE_VIEW_LABELS, type LeagueView } from "../lib/league";
import { SeasonLink, SeasonNavLink } from "./SeasonLink";
import { SiteSearch } from "./SiteSearch";
import { ThemeToggle } from "./ThemeToggle";

const NAV_ITEMS = [
  ["/", "ホーム"],
  ["/teams", "チーム"],
  ["/players", "個人"],
  ["/schedule", "日程"],
  ["/rankings", "ランキング"],
  ["/compare", "比較"],
  ["/standings", "順位表"],
  ["/figures", "図解"],
  ["/glossary", "用語集"],
] as const;

/**
 * サイト上部（全ページ共通。DESIGN.md 530章）。
 * 見た目は index.css の「サイト上部」の1か所だけで決める。ページの data-design などで上部の見た目を変えない（validate:header）。
 * 上部にボタン・選択を足すときは header-control と header-select／header-button を付ける。
 */
export function AppHeader({
  leagueView,
  onLeagueChange,
  season,
  seasonEntries,
  onSeasonChange,
}: {
  leagueView: LeagueView;
  onLeagueChange: (next: LeagueView) => void;
  season: string;
  seasonEntries: readonly { season: string }[];
  onSeasonChange: (next: string) => void;
}) {
  return (
    <header className="app-header">
      <SeasonLink to="/" className="app-title">
        B.LEAGUE Stats
      </SeasonLink>
      <select
        className="header-control header-select league-select"
        aria-label="リーグ"
        value={leagueView}
        onChange={(e) => onLeagueChange(e.target.value as LeagueView)}
      >
        {LEAGUE_VIEWS.map((l) => (
          <option key={l} value={l}>
            {LEAGUE_VIEW_LABELS[l]}
          </option>
        ))}
      </select>
      <select
        className="header-control header-select season-select"
        aria-label="シーズン"
        value={season}
        onChange={(e) => onSeasonChange(e.target.value)}
      >
        {[...seasonEntries].reverse().map((s) => (
          <option key={s.season} value={s.season}>
            {s.season}シーズン
          </option>
        ))}
      </select>
      {/* 右端の2つ（虫めがねは明暗の切り替えの左隣） */}
      <div className="app-header-actions">
        <SiteSearch />
        <ThemeToggle />
      </div>
      <nav className="app-nav">
        {NAV_ITEMS.map(([to, label]) => (
          <SeasonNavLink key={to} to={to} end={to === "/"} className={({ isActive }) => (isActive ? "active" : "")}>
            {label}
          </SeasonNavLink>
        ))}
      </nav>
    </header>
  );
}
