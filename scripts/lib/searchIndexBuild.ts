// 検索の一覧（data/search-index.json.gz。形は src/lib/searchIndex.ts）を作る（DESIGN.md 529章）。
// 各シーズン・リーグの1試合行の索引（player-game-index.json.gz）・選手マスタ・名称の履歴から、名前・季・チームを抜き出すだけで、
// 成績の計算はしない。呼ぶのは vite.config.ts（公開用のビルドと確認用サーバー）と検証だけで、保存キーの対象外。
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import type { PlayerGameIndexFile } from "../../shared/gameIndex.ts";
import { normalizePlayerName } from "../../shared/playerName.ts";
import type { PlayerHistoryEntry, PlayerMasterEntry, TeamHistoryEntry } from "../../shared/types.ts";
import { canonicalPlayerId } from "../../src/lib/playerIdAlias.ts";
import type { SearchIndexFile, SearchLeague, SearchPlayer, SearchTeam, SearchTeamName } from "../../src/lib/searchIndex.ts";

function readGz<T>(file: string): T | null {
  return existsSync(file) ? (JSON.parse(gunzipSync(readFileSync(file)).toString("utf8")) as T) : null;
}

interface PlayerAcc {
  names: Set<string>;
  seasons: Set<string>;
  teamIds: Set<string>;
  /** 在籍した最後のシーズンの行 */
  row: { season: string; league: SearchLeague; teamId: string; team: string; name: string };
  /** 最後に出場した試合 */
  played: { date: string; season: string; league: SearchLeague; teamId: string; team: string } | null;
}

export function buildSearchIndex(dataDir: string): { file: SearchIndexFile; missing: string[] } {
  const players = new Map<string, PlayerAcc>();
  // チームID → 名称 → その名称で試合をした最後のシーズン
  const teams = new Map<string, Map<string, { season: string; league: SearchLeague }>>();
  const missing: string[] = [];
  const seasons = readdirSync(dataDir)
    .filter((d) => /^\d{4}-\d{2}$/.test(d))
    .sort();
  for (const season of seasons) {
    for (const [league, dir] of [
      [0, ""],
      [1, "one"],
    ] as const) {
      const base = join(dataDir, season, dir);
      const rows = readGz<{ playerId: string; name: string; teamId: string; teamName: string }[]>(join(base, "players.json.gz"));
      const index = readGz<PlayerGameIndexFile>(join(base, "player-game-index.json.gz"));
      if (!rows || !index) {
        missing.push(`${season}${dir ? "/one" : ""}`);
        continue;
      }
      // 在籍した季とチーム（成績の表の行。出場0分を含む）
      for (const r of rows) {
        const id = canonicalPlayerId(r.playerId);
        const row = { season, league, teamId: r.teamId, team: r.teamName, name: r.name };
        let p = players.get(id);
        if (!p) players.set(id, (p = { names: new Set(), seasons: new Set(), teamIds: new Set(), row, played: null }));
        p.names.add(r.name);
        p.seasons.add(season);
        p.teamIds.add(r.teamId);
        p.row = row;
      }
      // 出場した試合（途中で移ったチームと、最後に出場した日）
      const { rows: gameRows, games } = index;
      for (let i = 0; i < gameRows.player.length; i++) {
        const p = players.get(canonicalPlayerId(index.players[gameRows.player[i]!]![0]));
        if (!p) continue;
        const g = gameRows.game[i]!;
        // flags の 2 はホーム（shared/gameIndex.ts の ROW_FLAG_HOME）
        const [teamId, team] = index.teams[(gameRows.flags[i]! & 2 ? games.home : games.away)[g]!]!;
        const date = games.date[g]!;
        p.teamIds.add(teamId);
        if (!p.played || date >= p.played.date) p.played = { date, season, league, teamId, team };
      }
      for (const [teamId, name] of index.teams) {
        let names = teams.get(teamId);
        if (!names) teams.set(teamId, (names = new Map()));
        names.set(name, { season, league });
      }
    }
  }

  const master = new Map((readGz<PlayerMasterEntry[]>(join(dataDir, "players-master.json.gz")) ?? []).map((m) => [m.playerId, m.name]));
  const playerHistory = new Map((readGz<PlayerHistoryEntry[]>(join(dataDir, "player-history.json.gz")) ?? []).map((h) => [h.playerId, h.names.map((n) => n.name)]));
  const teamHistory = readGz<TeamHistoryEntry[]>(join(dataDir, "team-history.json.gz")) ?? [];

  const playerList: SearchPlayer[] = [...players]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, p]) => {
      const name = normalizePlayerName(master.get(id) ?? p.row.name);
      const aka = [...new Set([...p.names, ...(playerHistory.get(id) ?? [])].map(normalizePlayerName))].filter((n) => n !== name);
      const sorted = [...p.seasons].sort();
      // 最後のシーズンに出場があれば、そのシーズンの最後に出場したチーム（途中で移った選手）。無ければ成績の表のチーム
      const shown = p.played && p.played.season === p.row.season ? p.played : p.row;
      const page = p.played ?? p.row;
      return {
        id,
        name,
        ...(aka.length > 0 ? { aka } : {}),
        from: sorted[0]!,
        to: sorted.at(-1)!,
        teamId: shown.teamId,
        team: shown.team,
        seasons: sorted.length,
        ...(p.teamIds.size > 1 ? { others: true as const } : {}),
        page: page.season,
        league: page.league,
      };
    });

  const teamList: SearchTeam[] = [...teams]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, names]) => {
      const sorted = [...names].sort(([, a], [, b]) => b.season.localeCompare(a.season));
      const [name, last] = sorted[0]!;
      const former: SearchTeamName[] = sorted.slice(1).map(([n, at]) => ({ name: n, ...at }));
      for (const h of teamHistory.find((t) => t.teamId === id)?.names ?? []) {
        if (h.name !== name && !names.has(h.name)) former.push({ name: h.name });
      }
      return { id, name, season: last.season, league: last.league, former };
    });

  return { file: { version: 1, players: playerList, teams: teamList }, missing };
}
