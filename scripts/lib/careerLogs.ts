// 個人の通算（全シーズンの合算）を数えるときの読み込み: 選手ごとの試合ログ・表示用の情報・現役の選手・シーズンごとの登録区分の決め方。
// 通算記録の合計（scripts/aggregate-league-player-rankings.ts）と平均（scripts/lib/careerTotalsBuild.ts）が、同じ試合・同じ選手の情報を使うための1か所。
// シーズンごとの集計からは読まれない（保存キーの対象外）
import path from "node:path";
import { existsSync, readdirSync } from "node:fs";
import { DATA_DIR, readJson } from "./storage.ts";
import { crossSeasons, seasonDirOf } from "./crossLeague.ts";
import { currentPlayerNames, normalizePlayerName } from "../../shared/playerName.ts";
import { makeClassifier, type ClassifyAt, type SeasonRegistrationFile } from "../../shared/registration.ts";
import type { PlayerSeasonLogs } from "../../shared/careerTopSplit.ts";
import type { Category, LeaguePlayerInfo, PlayerGameLog, PlayerMasterEntry, PlayerSummary } from "../../shared/types.ts";

/**
 * playerId単位で全シーズン分のPlayerGameLogを集める（出場なし＝min<=0の試合は除外。
 * src/lib/playerSeasonBoxscore.tsのsumPlayerGameLogs()と同じ方針）。あわせて、各選手の
 * 表示用情報（name/teamId/teamName）を、その選手が登場する最新シーズンのplayers.json
 * （PlayerSummary）から取得する。シーズンを昇順に走査しながら都度上書きするだけで、
 * 自然に「最新シーズンの値」が残る
 */
export async function loadCareerData(category: Category): Promise<{
  byPlayer: Map<string, PlayerSeasonLogs[]>;
  info: Map<string, LeaguePlayerInfo>;
}> {
  const byPlayer = new Map<string, PlayerSeasonLogs[]>();
  const info = new Map<string, LeaguePlayerInfo>();
  /** 選手ごとの、最後に出場した（出場時間がある）試合のシーズンとチーム。最終所属の元（DESIGN.md 358章） */
  const lastPlayed = new Map<string, { season: string; date: string; key: string; teamId: string; teamName: string }>();
  const seasonDirs = crossSeasons(category);

  for (const season of seasonDirs) {
    const summary = (await readJson<{ scheduleKey: string; homeTeamId: string; homeTeamName: string; awayTeamId: string; awayTeamName: string }[]>(path.join(seasonDirOf(season, category), "games-summary.json"))) ?? [];
    const summaryByKey = new Map(summary.map((g) => [g.scheduleKey, g]));
    const dir = path.join(seasonDirOf(season, category), "player-games");
    if (existsSync(dir)) {
      const files = readdirSync(dir).filter((f) => f.endsWith(".json.gz"));
      for (const file of files) {
        const playerId = file.replace(/\.json\.gz$/, "");
        const logs = await readJson<PlayerGameLog[]>(path.join(dir, `${playerId}.json`));
        if (!logs) continue;
        const real = logs.filter((g) => g.min > 0 && (g.gameType === "regular" || g.gameType === "playoff"));
        if (real.length === 0) continue;
        const arr = byPlayer.get(playerId) ?? [];
        arr.push({ season, logs: real });
        byPlayer.set(playerId, arr);
        for (const g of real) {
          const game = summaryByKey.get(g.scheduleKey);
          if (!game) continue;
          const prev = lastPlayed.get(playerId);
          if (prev && (prev.season > season || (prev.season === season && (prev.date > g.date || (prev.date === g.date && prev.key >= g.scheduleKey))))) continue;
          lastPlayed.set(playerId, {
            season,
            date: g.date,
            key: g.scheduleKey,
            teamId: g.isHome ? game.homeTeamId : game.awayTeamId,
            teamName: g.isHome ? game.homeTeamName : game.awayTeamName,
          });
        }
      }
    }

    const players = await readJson<PlayerSummary[]>(path.join(seasonDirOf(season, category), "players.json"));
    if (players) {
      for (const p of players) {
        info.set(p.playerId, { name: p.name, teamId: p.teamId, teamName: p.teamName, latestSeason: season });
      }
    }
  }

  // 最終所属は「最後に出場した試合のチーム」（players.json は出場なしの行も含み、チームもその行のもの）。最新のシーズンの名簿にいる選手は今のチームのまま
  const newestSeason = seasonDirs[seasonDirs.length - 1];
  for (const [id, p] of info) {
    const last = lastPlayed.get(id);
    if (!last || p.latestSeason === newestSeason) continue;
    info.set(id, { ...p, teamId: last.teamId, teamName: last.teamName, latestSeason: last.season });
  }

  // 複数のシーズンをまたぐ表なので、選手名は選手マスタの今の登録名にそろえる（マスタに無い選手は最新のシーズンの名前。空白はそろえる。DESIGN.md 222-5）
  const names = currentPlayerNames((await readJson<PlayerMasterEntry[]>(path.join(DATA_DIR, "players-master.json"))) ?? []);
  for (const [id, p] of info) info.set(id, { ...p, name: names.get(id) ?? normalizePlayerName(p.name) });

  return { byPlayer, info };
}

/**
 * 現役＝今季（season）の B.PREMIER か B.ONE の名簿に載っている選手のID（両リーグの players.json と registered-players.json。DESIGN.md 173・222・298章）。
 * 画面の現役の絞り込み（src/lib/activePlayers.ts）と同じ選手
 */
export async function loadActivePlayerIds(season: string): Promise<Set<string>> {
  const ids = new Set<string>();
  for (const dir of [path.join(DATA_DIR, season), path.join(DATA_DIR, season, "one")]) {
    for (const file of ["players.json", "registered-players.json"]) {
      for (const p of (await readJson<PlayerSummary[]>(path.join(dir, file))) ?? []) ids.add(p.playerId);
    }
  }
  return ids;
}

/** シーズンごとの区分の決め方（集計と同じ shared/registration.ts の makeClassifier。全シーズン登録区分の記録〔旧B1 は台帳から作った区分表。388章〕） */
export async function loadClassifiers(seasons: readonly string[], master: PlayerMasterEntry[], category: Category): Promise<Map<string, ClassifyAt>> {
  const masterById = new Map(master.map((p) => [p.playerId, p]));
  const out = new Map<string, ClassifyAt>();
  for (const season of seasons) {
    const registrations = await readJson<SeasonRegistrationFile>(path.join(seasonDirOf(season, category), "registrations.json"));
    out.set(season, makeClassifier(season, registrations, masterById));
  }
  return out;
}
