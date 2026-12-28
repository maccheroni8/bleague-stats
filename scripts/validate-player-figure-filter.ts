// 図解（選手）の「表示するクラブ」と詳細フィルターの検証。実データで、クラブ・スタッツの条件で絞った人数と選手が独立に出した結果と一致すること、
// 以前の地区の選択（dv）をクラブに読み替えても同じ選手が出ること、トップスコアラーが絞った選手の中から選ばれることを確かめる。元データは読むだけ。
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import type { PlayerCareerCounts, PlayerGameLog, PlayerSummary, TeamGameLog, DivisionHistoryFile } from "../shared/types";
import { buildTopScorers, type ScorerData } from "../src/lib/figureTopScorers";
import { buildPlayerFigurePoints } from "../src/lib/figurePlayerPoints";
import { clubsOfDivisions, filterPlayerFigurePoints } from "../src/lib/figurePlayerFilter";
import { buildPlayerRankIndex } from "../src/lib/figurePlayerRank";
import { statConditionsParam } from "../src/lib/urlState";
import { rankDirectionProps } from "../src/lib/rankDirection";
import { passesRatio } from "../src/lib/figurePlayerPoints";
import { DEFAULT_STAT_CONDITIONS, mergedStatConditionLabels, type StatConditionsState } from "../src/lib/statConditions";

const read = <T,>(p: string): T => { const f = existsSync(p) ? p : `${p}.gz`; return JSON.parse((f.endsWith(".gz") ? gunzipSync(readFileSync(f)) : readFileSync(f)).toString()) as T; };
const divisionHistory = read<DivisionHistoryFile>("data/division-history.json");
type Careers = { seasons: Record<string, Record<string, PlayerCareerCounts>> };
// 年齢の基準日: そのシーズンの6月30日（シーズンが終わる年）と今日（日本時間）の早い方。元の生年月日から別に数える
const jst = new Date(Date.now() + 9 * 3600 * 1000), today = [jst.getUTCFullYear(), jst.getUTCMonth() + 1, jst.getUTCDate()] as const;
const ageOf = (birth: string, season: string) => {
  const end = [Number(season.slice(0, 4)) + 1, 6, 30] as const;
  const base = end[0] !== today[0] ? (end[0] < today[0] ? end : today) : end[1] !== today[1] ? (end[1] < today[1] ? end : today) : end[2] <= today[2] ? end : today;
  const [y, m, d] = birth.split("-").map(Number) as [number, number, number];
  return base[0] - y - (base[1] < m || (base[1] === m && base[2] < d) ? 1 : 0);
};
let scenarios = 0, people = 0;
for (const [season, category] of [["2026-27", "premier"], ["2026-27", "one"], ["2025-26", "premier"], ["2018-19", "one"]] as const) {
  const dir = `data/${season}${category === "one" ? "/one" : ""}`;
  const careers = read<Careers>(`data/${category === "one" ? "one/" : ""}player-careers.json`);
  if (!existsSync(`${dir}/players.json.gz`) && !existsSync(`${dir}/players.json`)) continue;
  const players = read<PlayerSummary[]>(`${dir}/players.json`), teams = read<ScorerData["teams"]>(`${dir}/teams.json`);
  const data: ScorerData = { players, teams, playerLogs: new Map(players.map(p => [p.playerId, read<PlayerGameLog[]>(`${dir}/player-games/${p.playerId}.json`)])), teamLogs: new Map(teams.map(t => [t.teamId, read<TeamGameLog[]>(`${dir}/team-games/${t.teamId}.json`)])), divisions: divisionHistory, registrations: existsSync(`${dir}/registrations.json`) ? read(`${dir}/registrations.json`) : null };
  const divisionOf = (id: string) => divisionHistory?.[category]?.[season]?.[id];
  const points = buildPlayerFigurePoints(data, { season, category, range: { kind: "all" }, gameType: "regular", classification: "all" });
  assert.ok(points.length > 0, `${season} ${category} に選手がいる`);
  const ratioPassed = points.filter(p => p.ratio >= 50);
  // 条件なしは全員（絞っていない扱い）
  const none = filterPlayerFigurePoints(ratioPassed, [], DEFAULT_STAT_CONDITIONS, season);
  assert.equal(none.eligible.length, ratioPassed.length); assert.equal(none.active, false);
  // 詳細フィルタの書き方（下限だけ「3PM 1.0以上」・上限だけ「3PM 1.49以下」・両方「3PM 1.0〜1.49」。整数の下限も「1.0」・上限は丸めない）
  {
    const pm = none.items.find(i => i.key === "3pm");
    assert.ok(pm, `${season} ${category} 3PM の項目がある`);
    const st = (...c: [string, "gte" | "lte", string][]): StatConditionsState => ({ match: "all", conditions: c.map(([key, op, value], n) => ({ id: n + 1, key, op, value })) });
    const lbl = (s: StatConditionsState) => mergedStatConditionLabels(s, none.items, { showDefaultCriterion: true, decimalRate: true });
    const name = pm.shortLabel ?? pm.label;
    assert.deepEqual(lbl(st([pm.key, "gte", "1"])), [`${name} 1.0以上`]);
    assert.deepEqual(lbl(st([pm.key, "lte", "1.49"])), [`${name} 1.49以下`]);
    assert.deepEqual(lbl(st([pm.key, "gte", "1"], [pm.key, "lte", "1.49"])), [`${name} 1.0〜1.49`]);
  }
  // ランキング◯位以上（同率を含む）: 順位は掲載基準（出場率85%）を満たした選手の中の順位。向きは rankDirection.ts、同じ表示値は同順位
  {
    const idx = buildPlayerRankIndex(points, season, category);
    const pop = points.filter(p => passesRatio(p, 85, 100));
    for (const key of ["pts", "ast", "tov", "stl", "blk", "3pm"]) {
      if (!idx.has(key)) continue;
      const item = idx.items.find(i => i.key === key)!;
      const hib = rankDirectionProps(key).higherIsBetter;
      const vals = pop.map(p => ({ p, text: item.display(p), v: Number(item.display(p)) })).filter(x => Number.isFinite(x.v));
      vals.sort((a, b) => (hib ? b.v - a.v : a.v - b.v));
      // 独立に数え直した順位（同じ表示値は同順位。次の順位はその分飛ばす）
      vals.forEach((x, i) => assert.equal(idx.rankOf(key, x.p.id), i > 0 && x.text === vals[i - 1]!.text ? idx.rankOf(key, vals[i - 1]!.p.id) : i + 1, `${season} ${category} ${key} の順位`));
      for (const n of [1, 3, 10, 30]) {
        const top = idx.topIds(key, n);
        const expect = vals.filter((_, i) => { const first = vals.findIndex(y => y.text === vals[i]!.text); return first + 1 <= n; }).length;
        assert.equal(top.size, expect, `${season} ${category} ${key} ${n}位以上の人数（同率を含む）`);
        const st: StatConditionsState = { match: "all", conditions: [{ id: 1, key, op: "rank", value: String(n) }] };
        const r = filterPlayerFigurePoints(pop, [], st, season, { rankIndex: idx });
        assert.deepEqual(new Set(r.eligible.map(p => p.id)), top, `${season} ${category} ${key} ${n}位以上の絞り込み`);
        assert.deepEqual(mergedStatConditionLabels(st, r.items, { showDefaultCriterion: true, decimalRate: true }), [`${r.items.find(i => i.key === key)!.shortLabel ?? item.label} ${n}位以上`]);
      }
    }
    // 割合の4項目は、ランキングと同じ追加の基準（FGM 1.5・2PM 1.5・3PM 1.5・FTM 1.0以上。1試合平均）を満たす選手だけに順位が付く（DESIGN.md 580章）。
    // 期間・会場・ポストシーズンだけを選んだときは選んだ試合の値、合算はレギュラーシーズンの値で判定する。試合ログから数え直して比べる
    const MADE: Record<string, [(g: PlayerGameLog) => number, (g: PlayerGameLog) => number, number]> = { fgpct: [g => g.fgm, g => g.fga, 1.5], "2ppct": [g => g.fgm - g.tpm, g => g.fga - g.tpa, 1.5], "3ppct": [g => g.tpm, g => g.tpa, 1.5], ftpct: [g => g.ftm, g => g.fta, 1] };
    for (const [name, query, inScope, basisIsRegular] of [
      ["レギュラー", { gameType: "regular" }, (g: PlayerGameLog) => g.gameType === "regular", false],
      ["ホーム", { gameType: "regular", venue: "home" }, (g: PlayerGameLog) => g.gameType === "regular" && g.isHome, false],
      ["ポストシーズン", { gameType: "playoff" }, (g: PlayerGameLog) => g.gameType === "playoff", false],
      ["合算", { gameType: "both" }, () => true, true],
    ] as const) {
      const pts = buildPlayerFigurePoints(data, { season, category, range: { kind: "all" }, classification: "all", ...query });
      const index = buildPlayerRankIndex(pts, season, category);
      for (const [key, [made, tried, min]] of Object.entries(MADE)) {
        assert.ok(index.has(key), `${season} ${category} ${key} の項目がある`);
        const want = pts.filter(p => passesRatio(p, 85, 100)).filter(p => {
          const played = data.playerLogs.get(p.playerId)!.filter(g => g.min > 0);
          const basis = played.filter(g => basisIsRegular ? g.gameType === "regular" : inScope(g));
          return basis.length > 0 && basis.reduce((a, g) => a + made(g), 0) / basis.length >= min && played.filter(inScope).some(g => tried(g) > 0);
        }).map(p => p.id);
        assert.deepEqual(new Set(pts.filter(p => index.rankOf(key, p.id) !== null).map(p => p.id)), new Set(want), `${season} ${category} ${name} ${key} の順位が付く選手`);
      }
    }
    // 出場率の数え方（ランキングと同じ）。直近N試合はほかに何を重ねてもシーズン全体（両チームのレギュラーシーズンの出場 ÷ 今のチームの全試合）、
    // ポストシーズン・会場・日付は選んだ試合の中（両チームの出場 ÷ その中で最後に所属したチームの、条件に当てはまる全試合）。試合ログから数え直して比べる
    const y = Number(season.slice(0, 4)), span = { kind: "dateRange" as const, start: `${y}-11-01`, end: `${y}-11-30` };
    type AnyLog = { gameType: string; isHome: boolean; date: string };
    const isRegular = (g: AnyLog) => g.gameType === "regular", inSpan = (g: AnyLog) => g.date >= span.start && g.date <= span.end;
    const teamOf = new Map(teams.flatMap(t => data.teamLogs.get(t.teamId)!.map(g => [`${g.scheduleKey}|${g.isHome}`, t.teamId] as const)));
    for (const [name, query, picked] of [
      ["シーズン全体", {}, null],
      ["合算", { gameType: "both" }, () => true],
      ["直近5試合", { range: { kind: "recent", n: 5 } }, null],
      ["直近10試合＋ホーム", { range: { kind: "recent", n: 10 }, venue: "home" }, null],
      ["直近5試合＋ポストシーズン", { range: { kind: "recent", n: 5 }, gameType: "playoff" }, null],
      ["直近5試合＋合算", { range: { kind: "recent", n: 5 }, gameType: "both" }, null],
      ["ポストシーズン", { gameType: "playoff" }, (g: AnyLog) => !isRegular(g)],
      ["ホーム", { venue: "home" }, (g: AnyLog) => isRegular(g) && g.isHome],
      ["アウェイ", { venue: "away" }, (g: AnyLog) => isRegular(g) && !g.isHome],
      ["日付", { range: span }, (g: AnyLog) => isRegular(g) && inSpan(g)],
      ["ポストシーズン＋ホーム", { gameType: "playoff", venue: "home" }, (g: AnyLog) => !isRegular(g) && g.isHome],
      ["合算＋ホーム", { gameType: "both", venue: "home" }, (g: AnyLog) => g.isHome],
      ["日付＋アウェイ", { range: span, venue: "away" }, (g: AnyLog) => isRegular(g) && inSpan(g) && !g.isHome],
    ] as const) {
      for (const p of buildPlayerFigurePoints(data, { season, category, range: { kind: "all" }, gameType: "regular", classification: "all", ...query })) {
        const played = data.playerLogs.get(p.playerId)!.filter(g => g.min > 0).filter(picked ?? isRegular).sort((a, b) => a.date < b.date ? -1 : 1);
        const team = picked ? teamOf.get(`${played.at(-1)!.scheduleKey}|${played.at(-1)!.isHome}`)! : p.teamId;
        assert.deepEqual([p.ratioGames, p.teamGames], [played.length, data.teamLogs.get(team)!.filter(picked ?? isRegular).length], `${season} ${category} ${name} ${p.name} の出場率（出場／チームの試合）`);
      }
      scenarios++;
    }
    // URL の往復（key.rk.N）と、順位を出せない項目・0や小数の人数は使わない
    const q = new URLSearchParams(); statConditionsParam.write(q, { match: "all", conditions: [{ id: 1, key: "pts", op: "rank", value: "10" }, { id: 2, key: "3pm", op: "gte", value: "1" }] });
    assert.equal(q.get("sc"), "pts.rk.10,3pm.ge.1"); assert.deepEqual(statConditionsParam.read(q)!.conditions.map(c => c.op), ["rank", "gte"]);
    for (const bad of ["0", "1.5", "x", ""]) assert.equal(filterPlayerFigurePoints(pop, [], { match: "all", conditions: [{ id: 1, key: "pts", op: "rank", value: bad }] }, season, { rankIndex: idx }).eligible.length, pop.length, `順位 "${bad}" は使わない`);
    assert.equal(filterPlayerFigurePoints(pop, [], { match: "all", conditions: [{ id: 1, key: "pts", op: "rank", value: "5" }] }, season).eligible.length, pop.length, "順位を引く部品が無いときは使わない");
  }
  // クラブ: 1クラブずつ・複数クラブ。移籍した選手は所属したクラブのどれかで残る
  const ids = teams.map(t => t.teamId);
  for (const clubs of [...ids.map(i => [i]), ids.slice(0, 3), ids.slice(-2)]) {
    const r = filterPlayerFigurePoints(ratioPassed, clubs, DEFAULT_STAT_CONDITIONS, season);
    assert.deepEqual(r.eligible.map(p => p.id), ratioPassed.filter(p => p.teamIds.some(id => clubs.includes(id))).map(p => p.id), `${season} ${category} クラブ ${clubs.join("・")}`);
    assert.equal(r.active, true);
    people += r.eligible.length; scenarios++;
  }
  // クラブ × スタッツの条件（出場時間・出場試合数）
  const cond = { match: "all" as const, conditions: [{ id: 1, key: "min", op: "gte" as const, value: "15" }, { id: 2, key: "g", op: "gte" as const, value: "5" }] };
  const clubs = ids.slice(0, 4);
  const both = filterPlayerFigurePoints(ratioPassed, clubs, cond, season);
  assert.deepEqual(both.eligible.map(p => p.id), ratioPassed.filter(p => p.teamIds.some(id => clubs.includes(id)) && Math.round(p.raw.min / p.raw.gamesPlayed * 60) >= 900 && p.raw.gamesPlayed >= 5).map(p => p.id), `${season} ${category} クラブ×条件`);
  scenarios++; people += both.eligible.length;
  // 以前の地区の選択: その地区のクラブを選んだ状態に読み替えて、同じ選手が出る（移籍した選手は所属のどれかが当てはまれば出る）
  const divisions = [...new Set(teams.map(t => divisionOf(t.teamId)).filter((d): d is NonNullable<typeof d> => !!d))];
  for (const d of divisions) {
    const oldSet = new Set(ratioPassed.filter(p => p.division === d).map(p => p.id));
    const asClubs = clubsOfDivisions(teams, divisionOf, [d]);
    assert.ok(asClubs.length > 0, `${d} のクラブ`);
    const r = filterPlayerFigurePoints(ratioPassed, asClubs, DEFAULT_STAT_CONDITIONS, season);
    const got = new Set(r.eligible.map(p => p.id));
    for (const id of oldSet) assert.ok(got.has(id), `${season} ${category} 以前の地区 ${d} の選手 ${id} が残る`);
    const extra = r.eligible.filter(p => !oldSet.has(p.id));
    for (const p of extra) assert.ok(p.teamIds.length > 1 || p.division !== d, `${season} ${category} 地区 ${d} の増えた選手は移籍した選手だけ`);
    console.log(`  ${season} ${category} ${d}: 以前 ${oldSet.size}人 → クラブ ${got.size}人（移籍で増えた ${extra.length}人）`);
    scenarios++;
  }
  // プロフィール（年齢・身長・体重）・ポジション・シューティング・キャリア: 選手マスタの元の値から出し直した結果と一致すること
  const ids2 = (r: { eligible: { id: string }[] }) => r.eligible.map(p => p.id);
  const careerOf = (p: PlayerSummary) => careers.seasons[season]?.[p.playerId];
  const ex = { league: category, careerOf };
  const run = (key: string, op: "gte" | "lte", value: string, positions: string[] = []) =>
    filterPlayerFigurePoints(ratioPassed, [], { match: "all", conditions: [{ id: 1, key, op, value }] }, season, { ...ex, positions });
  for (const [thr, op] of [[25, "gte"], [25, "lte"], [30, "gte"], [22, "lte"]] as const) {
    const r = run("age", op, String(thr));
    assert.deepEqual(ids2(r), ratioPassed.filter(p => p.summary.birthDate && (op === "gte" ? ageOf(p.summary.birthDate, season) >= thr : ageOf(p.summary.birthDate, season) <= thr)).map(p => p.id), `${season} ${category} 年齢 ${op} ${thr}`);
    assert.equal(r.active, true); people += r.eligible.length; scenarios++;
  }
  for (const [key, field, thr, op] of [["height", "heightCm", 190, "gte"], ["height", "heightCm", 180, "lte"], ["weight", "weightKg", 90, "gte"], ["weight", "weightKg", 75, "lte"]] as const) {
    const r = run(key, op, String(thr));
    assert.deepEqual(ids2(r), ratioPassed.filter(p => { const v = p.summary[field]; return !!v && (op === "gte" ? v >= thr : v <= thr); }).map(p => p.id), `${season} ${category} ${key} ${op} ${thr}`);
    people += r.eligible.length; scenarios++;
  }
  // 年齢 × 身長 × クラブ（すべて満たす）／どれかを満たす
  const two = [{ id: 1, key: "age", op: "lte" as const, value: "27" }, { id: 2, key: "height", op: "gte" as const, value: "185" }];
  const hasAge = (p: typeof ratioPassed[number]) => !!p.summary.birthDate && ageOf(p.summary.birthDate, season) <= 27, tall = (p: typeof ratioPassed[number]) => !!p.summary.heightCm && p.summary.heightCm >= 185;
  assert.deepEqual(ids2(filterPlayerFigurePoints(ratioPassed, ids.slice(0, 6), { match: "all", conditions: two }, season, ex)), ratioPassed.filter(p => p.teamIds.some(id => ids.slice(0, 6).includes(id)) && hasAge(p) && tall(p)).map(p => p.id), `${season} ${category} 年齢×身長×クラブ`);
  assert.deepEqual(ids2(filterPlayerFigurePoints(ratioPassed, [], { match: "any", conditions: two }, season, ex)), ratioPassed.filter(p => hasAge(p) || tall(p)).map(p => p.id), `${season} ${category} 年齢または身長`);
  scenarios += 2;
  // ポジション: 登録どおり（PF/C は C/PF にまとめる）。複数選択はどれか
  const norm = (pos?: string) => (pos === "PF/C" ? "C/PF" : pos);
  for (const sel of [["PG"], ["C/PF"], ["PG", "SG"], ["SF", "SF/PF", "C"]]) {
    const r = run("min", "gte", "0", sel);
    assert.deepEqual(ids2(r), ratioPassed.filter(p => sel.includes(norm(p.summary.position) ?? "")).map(p => p.id), `${season} ${category} ポジション ${sel.join("・")}`);
    assert.equal(r.active, true); people += r.eligible.length; scenarios++;
  }
  assert.ok(ratioPassed.filter(p => p.summary.position).length > 0, `${season} ${category} ポジションがある`);
  const posAge = ids2(run("age", "lte", "26", ["PG", "SG"]));
  assert.deepEqual(posAge, ratioPassed.filter(p => ["PG", "SG"].includes(norm(p.summary.position) ?? "") && !!p.summary.birthDate && ageOf(p.summary.birthDate, season) <= 26).map(p => p.id), `${season} ${category} ポジション×年齢`);
  scenarios++;
  // キャリア（B.ONE・B2 は data/one の B2・B.ONE をつないだ経歴）
  for (const [key, thr] of [["titles", 1], ["seasons", 5], ["games", 100]] as const) {
    const rc = run(`career_${key}`, "gte", String(thr));
    assert.deepEqual(ids2(rc), ratioPassed.filter(p => (careerOf(p.summary)?.[key] ?? -1) >= thr).map(p => p.id), `${season} ${category} キャリア ${key}`);
    assert.ok(season === "2026-27" || (season === "2018-19" && key !== "games") || rc.eligible.length > 0, "キャリアで絞れる");
    people += rc.eligible.length; scenarios++;
  }
  if (category === "premier") {
    // シューティング（シーズン通算の1試合平均）
    const shotKeys = new Set(ratioPassed.flatMap(p => Object.keys(p.summary.shotTypes ?? {})));
    assert.ok(shotKeys.size > 0, `${season} ${category} シュートの種類がある`);
    const shot = [...shotKeys][0]!;
    const per = (p: typeof ratioPassed[number]) => { const c = p.summary.shotTypes?.[shot]?.twoPoint; return c && c.attempted > 0 && p.summary.gamesPlayed > 0 ? Number((c.attempted / p.summary.gamesPlayed).toFixed(2)) : null; };
    const r = run(`${shot}_2pa`, "gte", "1");
    assert.deepEqual(ids2(r), ratioPassed.filter(p => { const v = per(p); return v !== null && v >= 1; }).map(p => p.id), `${season} ${category} シューティング ${shot} 2PA`);
    people += r.eligible.length; scenarios++;
  } else {
    // B.ONE・B2: シュートの種類の記録が無いので、シューティングは選べない（年齢・身長・体重・キャリアは選べる）
    const keys = filterPlayerFigurePoints(ratioPassed, [], DEFAULT_STAT_CONDITIONS, season, ex).items.map(i => i.key);
    assert.ok(keys.includes("age") && keys.includes("height") && keys.includes("weight"));
    assert.ok(keys.includes("career_seasons"), `${season} ${category} キャリアは選べる`);
    assert.ok(!keys.some(k => k.endsWith("_2pa")), `${season} ${category} シューティングは選べない`);
    scenarios++;
  }
  // トップスコアラー: 絞った選手の中から各チーム上位3人
  const allowed = new Set(filterPlayerFigurePoints(ratioPassed, ids.slice(0, 5), cond, season).eligible.map(p => p.id));
  const top = buildTopScorers(data, { season, category, range: { kind: "all" }, gameType: "regular", classification: "all", minRatio: 50, allowed });
  for (const t of top) assert.ok(allowed.has(t.playerId), `${t.name} は絞った選手`);
  const perTeam = new Map<string, number>(); for (const t of top) perTeam.set(t.teamId, (perTeam.get(t.teamId) ?? 0) + 1);
  for (const n of perTeam.values()) assert.ok(n <= 3, "各チーム3人まで");
  const all = buildTopScorers(data, { season, category, range: { kind: "all" }, gameType: "regular", classification: "all", minRatio: 50 });
  assert.ok(top.length <= all.length, "絞ると増えない");
  scenarios++; people += top.length;
}
console.log(`選手の図解: 表示するクラブ・詳細フィルター・地区の読み替え・トップスコアラーの絞り込み ${scenarios} 通り・延べ ${people} 人が独立計算と一致 OK`);
