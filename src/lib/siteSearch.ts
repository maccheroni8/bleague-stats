// サイト上部の検索の照合と並び順（DESIGN.md 529章）。画面と検証（validate:site-search）で同じ関数を使う。
// 名前の一部で探せる。「・」や空白のあるなし・ひらがなとカタカナ・全角と半角・大文字と小文字は区別しない。
import { teamShortName } from "../../shared/teamNames.ts";
import type { SearchIndexFile, SearchLeague, SearchPlayer, SearchTeam } from "./searchIndex.ts";
import { TEAM_NAME_READINGS } from "./teamNameReadings.ts";

/** 照合に使う形にそろえる */
export function normalizeSearchText(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/[\s・.\-‐'’=＝]/g, "");
}

// 合い方の強さ（小さいほど上）: 全体が同じ／区切りの1語が同じ／全体の先頭／語の先頭／途中
function matchRank(name: string, query: string): number | null {
  const whole = normalizeSearchText(name);
  if (!whole.includes(query)) return null;
  if (whole === query) return 0;
  const words = name.split(/[\s・]+/).map(normalizeSearchText);
  if (words.includes(query)) return 1;
  if (whole.startsWith(query)) return 2;
  return words.some((w) => w.startsWith(query)) ? 3 : 4;
}

function bestRank(names: readonly string[], query: string): number | null {
  let best: number | null = null;
  for (const n of names) {
    const r = matchRank(n, query);
    if (r !== null && (best === null || r < best)) best = r;
  }
  return best;
}

export function searchPlayers(index: SearchIndexFile, text: string): SearchPlayer[] {
  const query = normalizeSearchText(text);
  if (!query) return [];
  const hits: { player: SearchPlayer; rank: number }[] = [];
  for (const player of index.players) {
    const rank = bestRank([player.name, ...(player.aka ?? [])], query);
    if (rank !== null) hits.push({ player, rank });
  }
  // 同じ強さなら、最後に出場したシーズンが新しい順・出場したシーズンが多い順・名前の順
  hits.sort(
    (a, b) =>
      a.rank - b.rank || b.player.to.localeCompare(a.player.to) || b.player.seasons - a.player.seasons || a.player.name.localeCompare(b.player.name, "ja"),
  );
  return hits.map((h) => h.player);
}

/** 略称の読み（漢字の地名）。正式名称の中の地名を読みに置き換えて「ちばじぇっつ」でも探せるようにする */
const PLACE_READINGS: [string, string][] = [
  ...Object.entries(TEAM_NAME_READINGS).filter(([k]) => /^[一-鿿]+$/.test(k)),
  ["千葉", "ちば"],
];

/** チームの1つの名称を探すための文字列（正式名称・略称・略称の読み・地名を読みにした正式名称） */
export function teamSearchKeys(teamId: string, name: string): string[] {
  const short = teamShortName(teamId, name);
  const reading = TEAM_NAME_READINGS[short];
  const kana = PLACE_READINGS.filter(([kanji]) => name.includes(kanji)).map(([kanji, read]) => name.replace(kanji, read));
  return [name, short, ...(reading ? [reading] : []), ...kana];
}

export interface TeamHit {
  team: SearchTeam;
  /** リンク先のシーズン・リーグ。旧名称でだけ当たったときは、その名前だった最後のシーズン */
  season: string;
  league: SearchLeague;
  /** 旧名称でだけ当たったときの、その名称 */
  matchedFormer?: string;
}

export function searchTeams(index: SearchIndexFile, text: string): TeamHit[] {
  const query = normalizeSearchText(text);
  if (!query) return [];
  const hits: { hit: TeamHit; rank: number }[] = [];
  for (const team of index.teams) {
    const current = bestRank(teamSearchKeys(team.id, team.name), query);
    if (current !== null) {
      hits.push({ hit: { team, season: team.season, league: team.league }, rank: current });
      continue;
    }
    // 旧名称は新しい順に並んでいるので、最初に当たったもの（その名前の最後の季）
    for (const f of team.former) {
      const rank = bestRank(teamSearchKeys(team.id, f.name), query);
      if (rank === null) continue;
      hits.push({ hit: { team, season: f.season ?? team.season, league: f.league ?? team.league, matchedFormer: f.name }, rank });
      break;
    }
  }
  hits.sort((a, b) => a.rank - b.rank || b.hit.team.season.localeCompare(a.hit.team.season) || a.hit.team.id.localeCompare(b.hit.team.id));
  return hits.map((h) => h.hit);
}
