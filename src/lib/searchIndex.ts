// サイト上部の検索（選手・チーム）に使う一覧の形（DESIGN.md 529章）。
// 一覧（data/search-index.json.gz）は、公開用のビルドのとき（vite.config.ts）に、各シーズンの1試合行の索引から
// 名前・季・チームを抜き出して作る（scripts/lib/searchIndexBuild.ts。成績の計算はしない。保存キーの対象外）。
import type { Category } from "../../shared/types.ts";

export const SEARCH_INDEX_FILE = "search-index.json";

/** 一覧でのリーグ（0＝B.PREMIER／B1、1＝B.ONE／B2） */
export type SearchLeague = 0 | 1;

export const searchLeagueOf = (league: SearchLeague): Category => (league === 1 ? "one" : "premier");

export interface SearchPlayer {
  id: string;
  /** 表示する名前（選手マスタの今の登録名） */
  name: string;
  /** 別の表記（過去のシーズンの登録名など）。無ければ省く */
  aka?: string[];
  /** 在籍した（そのシーズンの成績の表に載っている。出場0分を含む）最初と最後のシーズン */
  from: string;
  to: string;
  /** 在籍した最後のシーズンのチーム（画像と結果の行に出す） */
  teamId: string;
  team: string;
  /** 在籍したシーズンの数 */
  seasons: number;
  /** ほかのチームにも在籍した */
  others?: true;
  /** リンク先のシーズン・リーグ: 最後に出場した試合のもの（出場が一度も無い選手は、在籍した最後のシーズン） */
  page: string;
  league: SearchLeague;
}

export interface SearchTeamName {
  name: string;
  /** その名前で試合をした最後のシーズン・リーグ。データの無い時代の名前（2014-15 以前）は省く */
  season?: string;
  league?: SearchLeague;
}

export interface SearchTeam {
  id: string;
  /** いちばん新しい名称と、その最後のシーズン・リーグ */
  name: string;
  season: string;
  league: SearchLeague;
  /** 旧名称（新しい順） */
  former: SearchTeamName[];
}

export interface SearchIndexFile {
  version: 1;
  players: SearchPlayer[];
  teams: SearchTeam[];
}
