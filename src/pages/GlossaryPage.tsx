import { useLeague } from "../lib/league";
import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { GlossaryGuides } from "../components/GlossaryGuides";
import {
  PLAYER_STAT_DEFS,
  STAT_CATEGORY_LABELS,
  STAT_CATEGORY_ORDER,
  TEAM_STAT_DEFS,
  type StatCategory,
  type StatMeta,
  type StatSource,
} from "../lib/statDefs";
import { statGlossaryTitle } from "../lib/statNames";
import { RANK_DIRECTION_GLOSSARY } from "../lib/rankDirection";
import { SortTh } from "../components/SortTh";
import { sortRowsBy, useTableSort } from "../lib/useTableSort";

const SOURCE_LABELS: Record<StatSource, string> = {
  official: "Bリーグ公式",
  nba: "NBA/Basketball-Reference流",
  custom: "独自集計",
};

interface GlossaryRow extends StatMeta {
  appliesTo: string[];
}

function mergeStatDefs(): GlossaryRow[] {
  const rows = new Map<string, GlossaryRow>();

  const addAll = (defs: StatMeta[], appliesToLabel: string) => {
    for (const def of defs) {
      const existing = rows.get(def.key);
      if (existing) {
        if (!existing.appliesTo.includes(appliesToLabel)) existing.appliesTo.push(appliesToLabel);
        continue;
      }
      rows.set(def.key, { ...def, appliesTo: [appliesToLabel] });
    }
  };

  addAll(TEAM_STAT_DEFS, "チーム");
  addAll(PLAYER_STAT_DEFS, "個人");

  return [...rows.values()];
}

function groupByCategory(rows: GlossaryRow[]): Map<StatCategory, GlossaryRow[]> {
  const grouped = new Map<StatCategory, GlossaryRow[]>();
  for (const row of rows) {
    const list = grouped.get(row.category) ?? [];
    list.push(row);
    grouped.set(row.category, list);
  }
  return grouped;
}

export function GlossaryPage() {
  const one = useLeague() === "one";
  const { hash } = useLocation();
  // どの節の見出しを押しても、全部の節の表を同じ並びにする（節の中だけで並べ替える）
  const table = useTableSort();
  // 各ページの表の下のリンク（/glossary#節のid）から来たときは、その節まで送る
  useEffect(() => {
    if (!hash) return;
    document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView();
  }, [hash]);
  const grouped = groupByCategory(mergeStatDefs());
  const categories = [
    ...STAT_CATEGORY_ORDER,
    ...[...grouped.keys()].filter((c) => !STAT_CATEGORY_ORDER.includes(c)),
  ];

  return (
    <div>
      <h1>スタッツ用語集</h1>
      <p className="page-subtitle">
        各項目の計算式とデータソース。Bリーグ公式の「スタッツ用語解説」に定義がある項目はその式を採用し、
        公式に定義がない項目のみNBA/Basketball-Reference流で補っています
      </p>

      {categories.map((category) => {
        const rows = grouped.get(category);
        if (!rows || rows.length === 0) return null;
        return (
          <section key={category} className="glossary-section">
            <h2>{STAT_CATEGORY_LABELS[category] ?? category}</h2>
            <div className="table-scroll">
              <table className="sortable-table glossary-table">
                <thead>
                  <tr>
                    <SortTh table={table} sortKey="name" className="align-left">項目</SortTh>
                    <th className="align-left">計算式</th>
                    <SortTh table={table} sortKey="target" className="align-left">対象</SortTh>
                    <SortTh table={table} sortKey="source" className="align-left">ソース</SortTh>
                  </tr>
                </thead>
                <tbody>
                  {sortRowsBy(rows, table.sort, {
                    name: (row) => statGlossaryTitle(row.label, row.appliesTo.length === 1 && row.appliesTo[0] === "チーム" ? "team" : "player"),
                    target: (row) => row.appliesTo.join(" / "),
                    source: (row) => SOURCE_LABELS[row.source],
                  }).map((row) => (
                    <tr key={row.key}>
                      <td className="align-left">
                        {/* 日本語名（略称）。Bリーグ公式の略称が表の略称と違う項目（AST の公式略称 AS 等）だけ、公式の略称を添える */}
                        {statGlossaryTitle(row.label, row.appliesTo.length === 1 && row.appliesTo[0] === "チーム" ? "team" : "player")}
                        {row.officialAbbr && row.officialAbbr !== row.label && <span className="glossary-abbr">{row.officialAbbr}</span>}
                      </td>
                      <td className="align-left glossary-formula">{row.formulaText}</td>
                      <td className="align-left">{row.appliesTo.join(" / ")}</td>
                      <td className="align-left">
                        <span className={`source-badge source-${row.source}`}>{SOURCE_LABELS[row.source]}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}

      <section className="glossary-section">
        <h2>ボックススコア・チーム個別指標の補足</h2>
        <h3>ターンオーバー強制/被強制（種類別）</h3>
        <p>
          Yahoo!スポーツplay-by-play由来の指標（2023-24シーズン以降）。「相手から奪った」＝自チームのディフェンス成果（相手に強制したターンオーバー）、
          「自チームが記録」＝自チームのオフェンス課題（相手に強制されたターンオーバー）。いずれも種類別カウント（レギュラーシーズンのみ）。
          チーム詳細ページ「チームスタッツ」タブに掲載。
        </p>
      </section>

      <section className="glossary-section">
        <h2>名前の中の「%」の位置</h2>
        <h3>前に「%」が付く項目（割合）</h3>
        <p>
          「%」が名前の前にある項目は、ある数の中で別の数が占める割合です。書き方は B.LEAGUE 公式の用語集にそろえて、「%＋分母＋中身」です。
          総得点に占める割合は %PTS＋中身（%PTSPITP＝ペイント内、%PTSMID＝ミッドレンジ、%PTS3P＝3P、%PTSFT＝フリースロー、%PTS2P＝2P、%PTSFBP＝速攻、%PTS2ND＝セカンドチャンス、%PTSOFFTO＝ターンオーバー後、%PTSBENCH・%PTSSTARTER＝ベンチ・スタメン、%PTS日本人 など）、
          FGAに占める割合は %FGA＋中身（%FGA3P＝3P試投、%FGA2P＝2P試投、%FGAPAINT2・%FGAMID2＝ペイント内・ミッドレンジの試投）、FGMに占める割合は %FGM＋中身（%FGM3P・%FGM2P）です。
          %PTSPITP・%PTSMID・%PTS3P・%PTSFT は、内訳の記録がそろった試合だけで数えるので、足すと必ず100%になります。%PTSMID は旧 %PoutP と同じ値です。
        </p>
        <h3>後ろに「%」が付く項目（成功率・率）</h3>
        <p>
          「%」が名前の後ろにある項目は、成功率（FG%・2P%・3P%・FT%・eFG%・TS%・PAINT2%・MID2%）か、率（TOV%・USG%・OR%・AST%・LIVE TOV%・DEAD TOV%、Time to Shot の 1st Shot% などの割合）です。
          得点や試投の割合（前に「%」が付く項目）とは別の種類です。
        </p>
        <h3>選手の %PTS・%FGM・%FGA・%3PM・%3PA・%2PM・%2PA・%FTM・%FTA</h3>
        <p>
          公式の用語集の同じ名前の項目は、チーム全体の値が分母です。このサイトの選手の値は、本人が出場していた間の自チームの値で割っています（ベンチにいた時間のチームの値は分母に含めません）。
          また %FGM は、公式は「2P成功数×2＋3P成功数×3」の比ですが、このサイトは FG成功数の比です。値が公式と違うことがあります。
        </p>
      </section>

      <section className="glossary-section">
        <h2>試合詳細ボックススコアのリバウンドの割合</h2>
        <h3>OR%（オフェンスリバウンド率）</h3>
        <p>
          チームの行は、100 × 自チームOR ÷（自チームOR＋相手DR）です。選手の行は、100 × 本人のOR ÷（本人が出場中の自チームOR＋出場中の相手DR）で、
          チームに付いたリバウンドも分母に含めます（Q別・前後半を選ぶと、その期間の値になります）。
          プレーバイプレーの記録が無い試合と、リバウンドの記録が出場選手の復元と合わない試合の選手の行は「-」です。
        </p>
        <h3>%OR（チームORに占める割合）</h3>
        <p>
          内訳集計（スタメン・ベンチ・登録区分）だけの項目で、100 × グループのOR ÷ チームのORです。選手に付いたORの割合なので、チームに付いたORは
          どの内訳にも含まれず、合計が100%にならないことがあります（チーム合計の行は100%）。個人のOR%（オフェンスリバウンド率）とは分母が違う別の項目です。
          手入力の試合（チームリバウンドの記録が無い試合）は「-」です。
        </p>
        <h3>%USG・%AST（内訳集計）</h3>
        <p>
          内訳集計（スタメン・ベンチ・登録区分）だけの項目で、チーム全体に占める割合です。%USG は 100 × グループの（FGA＋0.44×FTA＋TOV）÷ チーム全体の同じ値、
          %AST は 100 × グループのAST ÷ チームのASTです。チーム合計の行は100%です。個人の USG%・AST% とは別の項目です。
        </p>
      </section>

      <section className="glossary-section">
        <h2>ランキングの順位の向き・最低試投数</h2>
        <p>
          ランキングは「1位＝良いほう」にそろえます。次の3種類に分けています。同じ値は同じ順位（次の順位はとばす）です。
          1試合記録の成功率は、同じ成功率なら成功数が多いほうを上にします（成功数も同じなら同順位）。
        </p>
        {RANK_DIRECTION_GLOSSARY.map((g) => (
          <div key={g.direction}>
            <h3>{g.title}</h3>
            <p>{g.items}</p>
          </div>
        ))}
        <h3>成功率の最低試投数</h3>
        <p>
          FG%・2P%・3P%・FT% は、ランキングの掲載基準（出場率と、1試合平均の成功数）のとおりです。シュートタイプ・エリア別の成功率（Shooting）は、
          その期間のチームの試合数の半分以上（端数は切り上げ。60試合なら30本、5試合なら3本）の試投がある選手だけに順位を付けます。チームには最低ラインを付けません。
        </p>
        <h3>比較ページの順位</h3>
        <p>
          比較ページの数字の下に、ランキング（シーズン成績）と同じ決め方の順位を添えます（「順位を表示」で切り替え）。チームは全チームの中の順位です。
          選手は、ランキングの掲載基準（出場率と、成功率の項目の追加の基準）を満たす選手の中で20位以内のときだけ出します。
          「◯位相当」は、出場率が掲載基準に届かない選手が、もし基準を満たしていたら何位にあたるかを表します（20位以内のときだけ。成功率の項目で追加の基準に届かないときは出しません）。
          良し悪しのない項目（試合数・出場時間・テンポなど）には順位を付けません。選手の順位は、条件を絞っていないレギュラーシーズンの枠だけに付きます。
        </p>
        <h3>歴代シーズン最高（シーズン成績の「歴代」）</h3>
        <p>
          ランキングのシーズン成績で「歴代」を選ぶと、記録のある全シーズンの成績を1つの表に並べます（1行＝1シーズンの1選手・1チーム）。
          値と掲載基準（出場率・成功率の追加の基準）は、そのシーズンのランキングと同じで、今季（シーズン途中）の行は薄い色で塗ります（保存画像では左下に「薄い色の行は今季（シーズン途中）」と書きます）。
          <strong>合計は、シーズンごとの試合数の違いをそろえていません。</strong>2019-20シーズンは途中で打ち切り、2020-21・2021-22シーズンは中止の試合があり、
          ほかのシーズンより試合数が少ないため、合計の値はそのぶん小さくなります。今季もシーズン途中の合計です。試合数の違いをならして比べるときは平均を使ってください。
          歴代では、読み込みが重くなる項目・条件（個人の Misc・Scoring、チームの登録区分、試合種別・試合の条件・一部のスタッツの条件など）は選べません。
        </p>
        <h3>チーム詳細の順位と色</h3>
        <p>
          チーム詳細のチームスタッツ（シーズン別成績の Traditional・Advanced・Misc・Scoring・Shooting・Forced TOV と、Q別タブの表）では、数字の下に、そのシーズンのリーグの全チームの中の順位を添えます（「順位を表示」で切り替え）。
          順位は、表で選んでいる条件（シーズン・平均／合計・自チーム／opp・Q別・登録区分）での順位で、ランキング・比較ページと同じ決め方です。
          色は緑・赤の2色です。<strong>良し悪しのある項目の緑・赤は「良し悪し」</strong>を表し、良い数値の上位3位が緑、悪い数値の下位3位が赤です。少ないほど良い項目（TOV・ファウルなど）は、少ないほうが上位です。
          <strong>良し悪しのない項目の緑・赤は、「多い・少ない」を表します</strong>（MIN・POSS・PACE・構成比・アシストの分け方・ベンチ／スターターの得点・登録区分別の得点とその割合・%PTS3P・%PTS2P・%PTSFT・%FGAOPA など）。多い上位3位が緑、少ない下位3位が赤で、良い・悪いの意味はありません。
          どちらも1位・最下位がいちばん濃く、同じ値は同じ順位です。この色分けは、チーム詳細のシーズン別成績・Q別と、全チームスタッツの各タブで同じです。
          シーズン別成績では、ランキングにある良し悪しのない項目にも順位（多い順）を付けます。Q別タブは、ベンチ／スターターの得点・登録区分別の得点とその割合・%PTS3P・%PTS2P・%PTSFT・%FGAOPA だけに付け、G・MIN・POSS・PACE などには付けません。
          Forced TOV の「相手から奪った」は多いほうが上位、「自チームが記録」は少ないほうが上位です。この表の順位は合計の件数で決まるため、試合数がチームで違うシーズン途中は、全チームスタッツの平均の表示と順位が違うことがあります。同じ件数のチームが5チーム以上並んだときは、順位だけを出して色を付けません。
        </p>
        <h3>全チームスタッツの Shooting・Forced TOV・On-Court Foreign の色</h3>
        <p>
          この3つの表も、列ごとに上位3位を緑、下位3位を赤で塗ります。Shooting は成功数・試投数・成功率とも多い（高い）ほうが緑で、opp は少ない（低い）ほうが緑です。
          Forced TOV は、自チーム（奪った数）は多いほうが緑、opp（自チームが記録した数）は少ないほうが緑です。どちらの表も、+/- は差が大きいほうが緑です。
          On-Court Foreign の時間・割合・平均人数は良し悪しのない項目なので、多いほうが緑、少ないほうが赤です。
          0 が並ぶ列などでほとんどのチームに色が付かないように、この3つの表（とチーム詳細の Forced TOV）だけは、同じ値のチームが5チーム以上並んだとき、そのチームには色を付けません。
        </p>
      </section>

      <section className="glossary-section">
        <h2>画像の保存</h2>
        <h3>チームの欄の選び方</h3>
        <p>
          順位表・全チームスタッツなど、チームが1行ずつ並ぶ表と、図解（チーム）の年齢分布・シュート成功率・Four Factors・ファウルを画像で保存するときは、チームの欄を「ロゴ＋正式名称」「チームカラー＋略称」「チームカラー＋正式名称」から選べます。
          チームのランキングは「ロゴ あり／なし」（なしはチームカラー＋正式名称）と「チームカラー＋略称」から選びます。過去のシーズンは、当時のチームカラーと略称です。
        </p>
      </section>

      <section className="glossary-section">
        <h2>対象期間</h2>
        <h3>前半戦・後半戦</h3>
        <p>
          レギュラーシーズンを、各チームの30戦目まで（前半戦）と31戦目から（後半戦）に分けます。何戦目かは、そのチームが実際に試合を行った順に数えます（不戦勝・不戦敗の試合も数えます）。
          中止が多かった2019-20〜2021-22は、各チームが行った試合数の半分で分け、奇数のときは前半戦を1試合多くします。
          移籍した選手は、試合ごとの所属チームの何戦目かで分けます。ポストシーズンはどちらにも含みません。
        </p>
      </section>

      <section className="glossary-section">
        <h2>試合種別の表記</h2>
        <h3>{one ? "プレーオフ・ポストシーズン" : "CS・プレーオフ・ポストシーズン"}</h3>
        <p>
          {one
            ? "レギュラーシーズン後の優勝決定戦は、B2（2025-26シーズンまで）もB.ONEも「プレーオフ」と表記します。"
            : "レギュラーシーズン後の優勝決定戦の名称はシーズンによって異なります。2025-26シーズンまでは「CS（チャンピオンシップ）」、2026-27シーズンからは「プレーオフ」（公式名称「B.LEAGUE PREMIER PLAYOFFS」）と表記します。"}
          通算成績・歴代記録・シーズン別成績など複数シーズンをまたぐ表示では、両方を含む中立の表記として「ポストシーズン」を使います。
        </p>
      </section>
      <GlossaryGuides />
    </div>
  );
}
