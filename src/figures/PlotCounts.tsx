import type { CSSProperties } from 'react';
import './PlotCounts.css';

/**
 * 散布図のグラフの枠の外（上）の行。左に縦軸の名前、右端に表示人数と登録区分ごとの人数を出す（保存画像にも入る）。
 * 写真や点に重ならないよう、グラフの中には置かない（DESIGN.md 475章。以前は点の少ない所を探して中に置いていた）。
 * 1行に入りきらない幅（スマホなど）では、人数を縦軸の名前の上の段に分け、区切りの所で折り返す。段が増えた分だけグラフが下がる。
 * 左右の余白をグラフ（.ratings-plot-wrap。図ごとに違う）と必ず同じにするため、同じクラスを付ける
 *
 * photos は選手の写真の縦の位置（グラフの上端からの%）。上端に来た写真が文字に乗らないよう、はみ出す分だけグラフを下げる（はみ出さないときは何も変わらない）。
 * 写真の半径は大きさ・幅・強調で変わるので CSS（--photo-r・--photo-r-emph）で決める
 */
export function PlotHead({ yLabel, lines, trendLabel, photos = [] }: { yLabel: string; lines?: readonly string[]; /** 傾向線の r と人数（「あり」のときだけ） */ trendLabel?: string; photos?: readonly { top: number; emphasized: boolean }[] }) {
  const highest = (emphasized: boolean) => Math.min(100, ...photos.filter(p => p.emphasized === emphasized).map(p => p.top));
  const counts = lines && <div className="plot-counts" aria-label="表示している人数">{lines.map((l, i) => <span key={l}>{l}{i < lines.length - 1 ? '／' : ''}</span>)}</div>;
  return <div className={`ratings-plot-wrap plot-head${lines ? ' has-counts' : ''}`}>
    {lines && <span className="plot-head-room" aria-hidden style={{ '--top': `${highest(false)}%`, '--top-emph': `${highest(true)}%` } as CSSProperties} />}
    <span className="ratings-y-label">↑ {yLabel}</span>
    {trendLabel ? <div className="plot-side"><span className="plot-trend-r">{trendLabel}</span>{counts}</div> : counts}
  </div>;
}
