// 前半戦・後半戦（src/lib/seasonHalves.ts・設計書561章）の確認。全シーズン・B.PREMIER／B.ONE の全チーム。
// ① 区切り（2019-20〜2021-22 はチームの試合数の半分・奇数は前半戦が多い／ほかは30戦目まで）と呼び名 ② 前半戦＋後半戦＝レギュラーシーズン全体
// （2019-20〜2021-22 以外に中止で大きく減った季が無いことも見る）
// ③ md（詳しい版）の前半戦・後半戦と同じ試合 ④ 画面の絞り込み（filterGameLogs）がチーム・選手の試合ログで同じ試合
// ⑤ 移籍した選手は、試合ごとの所属チームの何試合目かで分かれる
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import type { GameSummary, PlayerGameLog, TeamGameLog, TeamSummary } from '../shared/types.ts';
import type { ScheduleFileExtended } from '../shared/resultOnlyGames.ts';
import { buildSeasonHalves, firstHalfGames, fixedFirstHalfGames, halfLabel, halfOfTeamGame } from '../src/lib/seasonHalves.ts';
import { buildTermsWithOpponent } from '../src/lib/aiExportScope.ts';
import { buildGameTeamsByScheduleKey, applySituationalRange, filterGameLogs, resolveOwnTeam } from '../src/lib/situational.ts';
import { buildOpponentRecords } from '../src/lib/opponentStrength.ts';
import { isRegularSeasonComplete } from '../shared/regularSeasonComplete.ts';

const read = <T>(path: string): T => JSON.parse(gunzipSync(readFileSync(`data/${path}.json.gz`)).toString()) as T;

let checks = 0;
const failures: string[] = [];
const check = (name: string, ok: boolean, detail = '') => { checks++; if (!ok) failures.push(`${name} ${detail}`); };

const seasons = readdirSync('data').filter(d => /^\d{4}-\d{2}$/.test(d)).sort();
const BY_ACTUAL = new Set(['2019-20', '2020-21', '2021-22']);
const shortSchedules: string[] = [];
let transferred = 0, teamSeasons = 0;
for (const season of seasons) {
  for (const league of ['premier', 'one'] as const) {
    const base = league === 'one' ? `${season}/one` : season;
    if (!existsSync(`data/${base}/games-summary.json.gz`) || !existsSync(`data/${base}/teams.json.gz`)) continue;
    const label = `${season} ${league}`;
    const summaries = read<GameSummary[]>(`${base}/games-summary`);
    const schedule = read<ScheduleFileExtended>(`${base}/schedule`);
    const teams = read<TeamSummary[]>(`${base}/teams`);
    const halves = buildSeasonHalves(season, league, summaries, schedule.resultOnlyGames);
    const records = buildOpponentRecords(summaries, teams, halves);
    const complete = isRegularSeasonComplete({ schedule, summaries });
    const cancelled = new Set((schedule.cancelledGames ?? []).map(g => g.scheduleKey));
    const byActual = BY_ACTUAL.has(season);
    check(`${label} 前半戦の区切り`, fixedFirstHalfGames(season) === (byActual ? null : 30) && halves.size === fixedFirstHalfGames(season));
    check(`${label} 呼び名`, halfLabel(1, halves.size) === (byActual ? '前半戦（前半分）' : '前半戦（〜30戦目）') && halfLabel(2, halves.size) === (byActual ? '後半戦（後半分）' : '後半戦（31戦目〜）'));
    // 中止が多い季の目安: 中止が10試合以上
    check(`${label} 中止の多い季は 2019-20〜2021-22 だけ`, ((schedule.cancelledGames ?? []).length >= 10) === byActual, `中止${(schedule.cancelledGames ?? []).length}`);
    const scheduled: string[] = [];
    for (const t of teams) {
      teamSeasons++;
      const logs = read<TeamGameLog[]>(`${base}/team-games/${t.teamId}`).filter(g => g.gameType === 'regular');
      const keys = [...halves.byTeamGame.keys()].filter(k => k.startsWith(`${t.teamId}|`));
      const h1 = keys.filter(k => halves.byTeamGame.get(k) === 1).length;
      const h2 = keys.length - h1;
      // ① 予定の試合数（日程の中止・予定はクラブ名だけなので、名前が合う分だけ数える）
      const names = new Set([t.teamName]);
      const extra = [...(schedule.cancelledGames ?? []), ...(schedule.upcomingGames ?? []).filter(g => !cancelled.has(g.scheduleKey))]
        .filter(g => names.has(g.homeTeamName) || names.has(g.awayTeamName)).length;
      if (keys.length + extra !== 60) scheduled.push(`${t.teamName} ${keys.length + extra}（行った${keys.length}＋中止・予定${extra}）`);
      // ② 合計
      const want = byActual ? Math.ceil(keys.length / 2) : Math.min(keys.length, 30);
      check(`${label} ${t.teamName} 前半戦の試合数`, h1 === want && h1 === Math.min(keys.length, firstHalfGames(season, keys.length)), `${h1}/${keys.length}`);
      if (season === '2019-20' && league === 'premier' && /川崎/.test(t.teamName)) check('2019-20 川崎は20試合ずつ', h1 === 20 && h2 === 20, `${h1},${h2}`);
      if (season === '2019-20' && league === 'premier' && /琉球/.test(t.teamName)) check('2019-20 琉球は21試合と20試合', h1 === 21 && h2 === 20, `${h1},${h2}`);
      check(`${label} ${t.teamName} 後半戦に届いたかの印`, halves.secondHalfTeamIds.has(t.teamId) === h2 > 0);
      // ③ md
      const r = buildTermsWithOpponent('halves', 'all', { season, league, teamId: t.teamId, teamNames: [t.teamName], regularLogs: logs, summaries, schedule, complete });
      if ('unavailable' in r) { check(`${label} ${t.teamName} md`, false, r.unavailable); continue; }
      check(`${label} ${t.teamName} md の試合数の合計＝一覧`, r.terms[0]!.games.length === h1 && r.terms[1]!.games.length === h2, `md ${r.terms.map(x => x.games.length)} / ${h1},${h2}`);
      for (const n of [1, 2] as const) {
        const md = r.terms[n - 1]!.statLogs.map(g => g.scheduleKey).sort().join();
        // ④ チームの試合ログへの絞り込み
        const site = filterGameLogs(logs, { range: { kind: 'half', half: n }, includePlayoffs: true }, records, undefined, season, () => t.teamId, league).map(g => g.scheduleKey).sort().join();
        check(`${label} ${t.teamName} ${n === 1 ? '前半戦' : '後半戦'}：画面の絞り込み＝md`, md === site);
        // ④' 図解・条件別順位表の経路（チームが分からなくても、試合と会場の側で引く）
        const bySide = applySituationalRange(logs, { kind: 'half', half: n, byGame: halves.bySide }).map(g => g.scheduleKey).sort().join();
        check(`${label} ${t.teamName} ${n === 1 ? '前半戦' : '後半戦'}：会場の側で引いた絞り込み＝md`, md === bySide);
      }
    }
    if (scheduled.length) shortSchedules.push(`${label}: ${scheduled.join('、')}`);

    // ⑤ 選手（試合ごとの自チーム）
    const gameTeams = buildGameTeamsByScheduleKey(summaries);
    const dir = `data/${base}/player-games`;
    if (!existsSync(dir)) continue;
    for (const file of readdirSync(dir)) {
      const logs = read<PlayerGameLog[]>(`${base}/player-games/${file.replace('.json.gz', '')}`).filter(g => g.gameType === 'regular');
      const own = (g: PlayerGameLog) => resolveOwnTeam(g, gameTeams)?.teamId;
      const split = ([1, 2] as const).map(n => filterGameLogs(logs, { range: { kind: 'half', half: n }, includePlayoffs: true }, records, undefined, season, g => own(g as PlayerGameLog), league));
      const all = filterGameLogs(logs, { range: { kind: 'all' }, includePlayoffs: true }, records, undefined, season, g => own(g as PlayerGameLog), league);
      check(`${label} 選手 ${file} 前半戦＋後半戦＝レギュラーシーズン`, split[0]!.length + split[1]!.length === all.length, `${split[0]!.length}+${split[1]!.length}≠${all.length}`);
      check(`${label} 選手 ${file} 所属チームの番号どおり`, split[0]!.every(g => halfOfTeamGame(halves, own(g)!, g.scheduleKey) === 1) && split[1]!.every(g => halfOfTeamGame(halves, own(g)!, g.scheduleKey) === 2));
      if (new Set(logs.map(own)).size > 1) transferred++;
    }
  }
}
console.log(`チーム ${teamSeasons}シーズン・移籍した選手 ${transferred}人を確認`);
console.log(shortSchedules.length ? `予定の試合数が60にならなかったチーム:\n  ${shortSchedules.join('\n  ')}` : '予定の試合数は全チーム60');
if (failures.length) {
  console.error(`失敗 ${failures.length}件:\n  ${failures.slice(0, 30).join('\n  ')}`);
  process.exit(1);
}
console.log(`全 ${checks} 件 ok`);
