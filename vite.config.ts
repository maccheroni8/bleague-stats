import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import type { Plugin } from "vite";
import { buildSearchIndex } from "./scripts/lib/searchIndexBuild.ts";
import { buildTovBalls, tovBallSeasons } from "./scripts/lib/tovBallsBuild.ts";
import { buildPlayerLogs, playerLogsTargets } from "./scripts/lib/playerLogsBuild.ts";
import { buildAssistCounts } from "./scripts/lib/assistCountsBuild.ts";
import { buildCareerTotals } from "./scripts/lib/careerTotalsBuild.ts";
import { careerTotalsPath } from "./src/lib/careerTotalsFile.ts";
import { assistCountsPath } from "./src/lib/assistCountsFile.ts";
import { playerLogsPath } from "./src/lib/playerLogsFile.ts";
import { tovBallsPath } from "./src/lib/tovBallsFile.ts";
import { playerRecordPartPath, teamRecordPartPath, TEAM_RECORD_PART_TABLES, type PlayerRecordPartGroup } from "./src/lib/leagueRecordParts";

const projectRoot = fileURLToPath(new URL(".", import.meta.url)).replace(/\/$/, "");

/** ビルドしたコミット（公開サイトがどのコミットの内容かを確かめるため。画面には出さず、HTMLのmetaタグに埋め込む。DESIGN.md 198章） */
function buildCommit(): string {
  try {
    return execSync("git rev-parse HEAD", { cwd: projectRoot, stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return process.env.GITHUB_SHA ?? "unknown";
  }
}

/** 対応表を置いたシーズン（`public/media/catalog/{season}.json`）。置いていないシーズンは画面が取りに行かない（設計書257章）。 */
function mediaCatalogSeasons(): string[] {
  const dir = `${projectRoot}/public/media/catalog`;
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => /^\d{4}-\d{2}\.json$/.test(f)).map((f) => f.slice(0, -5)).sort();
}

/** シーズン別の選手写真の台帳を置いたシーズン（`public/media/player-photos/{season}.json`）。置いていないシーズンは画面が取りに行かない。 */
function seasonPhotoSeasons(): string[] {
  const dir = `${projectRoot}/public/media/player-photos`;
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => /^\d{4}-\d{2}\.json$/.test(f)).map((f) => f.slice(0, -5)).sort();
}

type RecordTables = Record<string, Record<string, unknown[]>>;

/**
 * 歴代の1試合記録の大きなファイルを、表ごとの小さなファイルに分けて dist/data/parts/ に書く（公開用のビルドだけ。DESIGN.md 355章）。
 * 元は同じビルドに入る data/ のファイルなので、中身は元のファイルと必ず一致する。元のファイルが無ければ何もしない（画面は元のファイルを読む）
 */
function leagueRecordParts(): Plugin {
  let outDir = "dist";
  return {
    name: "league-record-parts",
    apply: "build",
    configResolved(config) {
      outDir = config.build.outDir.startsWith("/") ? config.build.outDir : join(projectRoot, config.build.outDir);
    },
    closeBundle() {
      const readGz = (name: string): Record<string, unknown> | null => {
        const file = join(projectRoot, "data", `${name}.json.gz`);
        if (!existsSync(file)) {
          console.warn(`[league-record-parts] ${name}.json.gz が無いので分けない`);
          return null;
        }
        return JSON.parse(gunzipSync(readFileSync(file)).toString("utf8")) as Record<string, unknown>;
      };
      let count = 0;
      const write = (path: string, entries: unknown[]) => {
        const file = join(outDir, "data", `${path}.gz`);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, gzipSync(JSON.stringify(entries)));
        count += 1;
      };
      const writeTables = (tables: RecordTables | undefined, path: (gameType: string, key: string) => string) => {
        for (const [gameType, byKey] of Object.entries(tables ?? {})) {
          for (const [key, entries] of Object.entries(byKey ?? {})) write(path(gameType, key), entries ?? []);
        }
      };
      // B.PREMIER は data/ 直下、B.ONE（旧B2＋B.ONE）は data/one/ の歴代のファイルを、同じ形で分ける（DESIGN.md 506-14章）
      for (const prefix of ["", "one/"]) {
        const player = readGz(`${prefix}league-player-game-records`);
        if (player) {
          writeTables(player.byGameType as RecordTables | undefined, (g, k) => `${prefix}${playerRecordPartPath("all", g, k)}`);
          const byClass = (player.byClassification ?? {}) as Record<string, RecordTables>;
          for (const group of ["jp", "intl"] as PlayerRecordPartGroup[]) {
            if (byClass[group]) writeTables(byClass[group], (g, k) => `${prefix}${playerRecordPartPath(group, g, k)}`);
          }
        }
        const team = readGz(`${prefix}league-team-rankings`);
        if (team) {
          for (const table of TEAM_RECORD_PART_TABLES) writeTables(team[table] as RecordTables | undefined, (g, k) => `${prefix}${teamRecordPartPath(table, g, k)}`);
        }
      }
      console.log(`[league-record-parts] ${count} 個の表のファイルを書いた`);
    },
  };
}

/**
 * サイト上部の検索の一覧（data/search-index.json.gz）を作る（DESIGN.md 529章）。元は各シーズンの1試合行の索引などで、
 * 名前・季・チームを抜き出すだけ。公開用のビルドは dist/data/ に書き、確認用サーバーは求められたときに作って返す
 */
function searchIndex(): Plugin {
  let outDir = "dist";
  const make = () => {
    const started = Date.now();
    const { file, missing } = buildSearchIndex(join(projectRoot, "data"));
    const bytes = gzipSync(JSON.stringify(file));
    if (missing.length > 0) console.warn(`[search-index] 1試合行の索引が無いので入っていない: ${missing.join("・")}`);
    console.log(`[search-index] 選手${file.players.length}人・${file.teams.length}チーム・${Math.round(bytes.length / 1024)}KB（${((Date.now() - started) / 1000).toFixed(2)}秒）`);
    return bytes;
  };
  return {
    name: "search-index",
    configResolved(config) {
      outDir = config.build.outDir.startsWith("/") ? config.build.outDir : join(projectRoot, config.build.outDir);
    },
    configureServer(server) {
      let cached: Buffer | null = null;
      server.middlewares.use((req, res, next) => {
        if (!req.url?.split("?")[0]!.endsWith("/data/search-index.json.gz")) return next();
        try {
          res.setHeader("Content-Type", "application/gzip");
          res.end((cached ??= make()));
        } catch (e) {
          next(e);
        }
      });
    },
    closeBundle() {
      mkdirSync(join(outDir, "data"), { recursive: true });
      writeFileSync(join(outDir, "data", "search-index.json.gz"), make());
    },
  };
}

/**
 * ライブ／デッドボールのターンオーバーの数（data/parts/tov-balls/{season}.json.gz）を作る（DESIGN.md 562章）。元は試合の生データとスポーツナビの記録（どちらもコミットしている元データ）で、
 * 公開用のビルドは毎回すべてのシーズンを dist/data/ に書き、確認用サーバーは求められたときに作って返す。data/ には書かない（保存キー・仕分けに関係しない）
 */
function tovBalls(): Plugin {
  let outDir = "dist";
  const make = async (season: string) => {
    const started = Date.now();
    const file = await buildTovBalls(season);
    const bytes = gzipSync(JSON.stringify(file));
    console.log(`[tov-balls] ${season} ${Object.keys(file.games).length}試合・${Math.round(bytes.length / 1024)}KB（${((Date.now() - started) / 1000).toFixed(2)}秒）`);
    return bytes;
  };
  return {
    name: "tov-balls",
    configResolved(config) {
      outDir = config.build.outDir.startsWith("/") ? config.build.outDir : join(projectRoot, config.build.outDir);
    },
    configureServer(server) {
      const cached = new Map<string, Promise<Buffer>>();
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split("?")[0] ?? "";
        const season = tovBallSeasons().find((s) => path.endsWith(`/data/${tovBallsPath(s)}.gz`));
        if (!season) return next();
        const made = cached.get(season) ?? make(season);
        cached.set(season, made);
        made.then((bytes) => {
          res.setHeader("Content-Type", "application/gzip");
          res.end(bytes);
        }, next);
      });
    },
    async closeBundle() {
      for (const season of tovBallSeasons()) {
        const file = join(outDir, "data", `${tovBallsPath(season)}.gz`);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, await make(season));
      }
    },
  };
}

/**
 * 全選手の試合ログを1つにまとめたファイル（data/parts/player-logs/{season}.json.gz。B.ONE は data/one/parts/…）を作る（DESIGN.md 582章）。
 * 元は同じビルドに入る data/{season}/player-games/。公開用のビルドは毎回すべてのシーズンを dist/data/ に書き、確認用サーバーは求められるたびに作って返す（覚えておかない＝データを作り直しても古いまま返さない）。
 * data/ には書かない（保存キー・仕分けに関係しない）
 */
function playerLogs(): Plugin {
  let outDir = "dist";
  const dataDir = join(projectRoot, "data");
  return {
    name: "player-logs",
    configResolved(config) {
      outDir = config.build.outDir.startsWith("/") ? config.build.outDir : join(projectRoot, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split("?")[0] ?? "";
        if (!path.includes("/parts/player-logs/")) return next();
        try {
          const target = playerLogsTargets(dataDir).find((t) => path.endsWith(`/data/${playerLogsPath(t.season, t.league)}.gz`));
          if (!target) return next();
          res.setHeader("Content-Type", "application/gzip");
          res.end(gzipSync(JSON.stringify(buildPlayerLogs(dataDir, target.season, target.league))));
        } catch (e) {
          next(e);
        }
      });
    },
    closeBundle() {
      const started = Date.now();
      let total = 0;
      const targets = playerLogsTargets(dataDir);
      for (const { season, league } of targets) {
        const bytes = gzipSync(JSON.stringify(buildPlayerLogs(dataDir, season, league)));
        const file = join(outDir, "data", `${playerLogsPath(season, league)}.gz`);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, bytes);
        total += bytes.length;
      }
      console.log(`[player-logs] ${targets.length} 個（シーズン×リーグ）・${Math.round(total / 1024)}KB（${((Date.now() - started) / 1000).toFixed(2)}秒）`);
    },
  };
}

/**
 * アシストペアの「アシスト数」（data/parts/assist-counts/{season}.json.gz。B.ONE は data/one/parts/…）を作る。元は試合の生データで、
 * 公開用のビルドは毎回すべてのシーズンを dist/data/ に書き、確認用サーバーは求められたときに作って返す。data/ には書かない（保存キー・仕分けに関係しない）
 */
function assistCounts(): Plugin {
  let outDir = "dist";
  const dataDir = join(projectRoot, "data");
  const make = async (season: string, league: "premier" | "one") => gzipSync(JSON.stringify(await buildAssistCounts(season, league)));
  return {
    name: "assist-counts",
    configResolved(config) {
      outDir = config.build.outDir.startsWith("/") ? config.build.outDir : join(projectRoot, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split("?")[0] ?? "";
        if (!path.includes("/parts/assist-counts/")) return next();
        const target = playerLogsTargets(dataDir).find((t) => path.endsWith(`/data/${assistCountsPath(t.season, t.league)}.gz`));
        if (!target) return next();
        make(target.season, target.league).then((bytes) => {
          res.setHeader("Content-Type", "application/gzip");
          res.end(bytes);
        }, next);
      });
    },
    async closeBundle() {
      const started = Date.now();
      let total = 0;
      const targets = playerLogsTargets(dataDir);
      for (const { season, league } of targets) {
        const bytes = await make(season, league);
        const file = join(outDir, "data", `${assistCountsPath(season, league)}.gz`);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, bytes);
        total += bytes.length;
      }
      console.log(`[assist-counts] ${targets.length} 個（シーズン×リーグ）・${Math.round(total / 1024)}KB（${((Date.now() - started) / 1000).toFixed(2)}秒）`);
    },
  };
}

/**
 * 個人の通算記録の「平均」の元になる、選手ごとの通算の合計（data/parts/career-totals.json.gz。B.ONE は data/one/parts/…）を作る。元は同じビルドに入る選手ごとの試合ログで、
 * 公開用のビルドは毎回 dist/data/ に書き、確認用サーバーは求められるたびに作って返す。data/ には書かない（保存キー・仕分けに関係しない）
 */
function careerTotals(): Plugin {
  let outDir = "dist";
  const leagues = ["premier", "one"] as const;
  const make = async (league: "premier" | "one") => {
    const file = await buildCareerTotals(league);
    return { bytes: gzipSync(JSON.stringify(file)), players: file.players.length };
  };
  return {
    name: "career-totals",
    configResolved(config) {
      outDir = config.build.outDir.startsWith("/") ? config.build.outDir : join(projectRoot, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split("?")[0] ?? "";
        const league = leagues.find((l) => path.endsWith(`/data/${careerTotalsPath(l)}.gz`));
        if (!league) return next();
        make(league).then(({ bytes }) => {
          res.setHeader("Content-Type", "application/gzip");
          res.end(bytes);
        }, next);
      });
    },
    async closeBundle() {
      for (const league of leagues) {
        const started = Date.now();
        const { bytes, players } = await make(league);
        const file = join(outDir, "data", `${careerTotalsPath(league)}.gz`);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, bytes);
        console.log(`[career-totals] ${league} ${players}人・${Math.round(bytes.length / 1024)}KB（${((Date.now() - started) / 1000).toFixed(2)}秒）`);
      }
    },
  };
}

const BUILD_COMMIT = buildCommit();
const BUILD_TIME = new Date().toISOString();

export default defineConfig({
  base: "/bleague-stats/",
  define: {
    __MEDIA_CATALOG_SEASONS__: JSON.stringify(mediaCatalogSeasons()),
    __SEASON_PHOTO_SEASONS__: JSON.stringify(seasonPhotoSeasons()),
  },
  plugins: [
    react(),
    leagueRecordParts(),
    searchIndex(),
    tovBalls(),
    playerLogs(),
    assistCounts(),
    careerTotals(),
    {
      name: "build-info-meta",
      transformIndexHtml: () => [
        { tag: "meta", attrs: { name: "build-commit", content: BUILD_COMMIT }, injectTo: "head" },
        { tag: "meta", attrs: { name: "build-time", content: BUILD_TIME }, injectTo: "head" },
      ],
    },
  ],
  // devサーバーの起動プロセスがこのプロジェクトの親ディレクトリを作業ディレクトリにしているため、
  // Viteのデフォルトfs.allow判定に外れてしまう。プロジェクトルートを明示的に許可する。
  server: {
    fs: {
      strict: false,
      allow: [projectRoot],
    },
  },
});
