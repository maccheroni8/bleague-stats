// チーム紹介の保存画像（横長）の、攻守マップ以外のページ。枠・座標は widePages.tsx と同じ
import { formatMinutesFromSeconds } from "../../lib/boxscoreAggregate";
import { formatDecimal, formatSigned } from "../../lib/format";
import { FOREIGN_CATEGORIES, foreignAverageLabel, type ForeignShare } from "../../lib/shareCharts";
import { statJa } from "../../lib/statNames";
import type { CardStat, Side } from "../../lib/teamCard/model";
import type { OnCourtData, RecordGroup } from "../../lib/teamCard/wideData";
import { BAD, GOOD, INK, InlineText, LINE, MUTED, RankChip, SOFT, Section, T, inkOn, mix, textWidth } from "./parts";
import { WIDE_W, WideFrame, type PageProps } from "./widePages";

const P = 44;
const IN = WIDE_W - P * 2;
const OPP = "#4b5563";
/** 8番の組の選手の区切り（名前の中の「・」と見分ける。サイトの GameLineupTable と同じ） */
const LINEUP_SEPARATOR = " / ";
/** 濃い順の4色。隣どうしが見分けられるよう、白へ寄せる */
const shades = (base: string) => [base, mix(base, 0.35), mix(base, 0.62), mix(base, 0.82)];

interface Slice {
  name: string;
  share: CardStat | undefined;
  /** 1試合平均の本数・得点（サイトの円グラフの中の数字） */
  value: string;
  league: { value: number; text: string } | undefined;
}

/** 帯グラフ1本 */
function ShareBar({ x, y, w, h, colors, values, names }: { x: number; y: number; w: number; h: number; colors: string[]; values: number[]; names?: string[] }) {
  const sum = values.reduce((a, v) => a + (v || 0), 0) || 1;
  let cx = x;
  return (
    <g>
      {values.map((v, i) => {
        const pw = (w * (v || 0)) / sum;
        const name = names?.[i];
        const el = (
          <g key={i}>
            <rect x={cx} y={y} width={Math.max(0, pw - 3)} height={h} rx={3} fill={colors[i]} />
            {name && textWidth(name, 22, 800) + 20 <= pw && (
              <T x={cx + (pw - 3) / 2} y={y + h / 2 + 8} size={22} weight={800} anchor="middle" fill={inkOn(colors[i]!)}>
                {name}
              </T>
            )}
          </g>
        );
        cx += pw;
        return el;
      })}
    </g>
  );
}

/** リーグ平均の細い帯の色（チームの帯と同じ並び。灰色） */
const LEAGUE_SHADES = ["#8d939b", "#b0b5bb", "#cdd1d5", "#e3e6e9"];

/** 帯グラフ・リーグ平均の細い帯と、その下の内訳（色の印・名前・割合・1試合平均・順位・リーグ平均） */
function Composition({ x, y, w, base, slices, unit }: { x: number; y: number; w: number; base: string; slices: Slice[]; unit: string }) {
  const colors = shades(base);
  const cw = w / slices.length;
  return (
    <g>
      <ShareBar x={x} y={y} w={w} h={42} colors={colors} values={slices.map((s) => s.share?.value ?? 0)} names={slices.map((s) => s.name)} />
      <ShareBar x={x} y={y + 46} w={w} h={14} colors={LEAGUE_SHADES} values={slices.map((s) => s.league?.value ?? 0)} />
      {slices.map((s, i) => {
        const left = x + i * cw;
        return (
          <g key={s.name}>
            <rect x={left} y={y + 70} width={17} height={17} rx={4} fill={colors[i]} />
            <T x={left + 24} y={y + 86} size={20} weight={700} maxWidth={cw - 32}>
              {s.name}
            </T>
            <T x={left} y={y + 120} size={34} weight={900} maxWidth={cw - 12}>
              {s.share?.text ?? "-"}
            </T>
            <InlineText
              x={left}
              y={y + 146}
              parts={[
                { text: s.value, size: 19, weight: 700, gap: 2 },
                { text: unit, size: 15, fill: MUTED, gap: 6 },
                { text: s.share?.rank != null ? "割合" : "", size: 15, weight: 700, gap: 1 },
                { text: s.share?.rank != null ? s.share.rank + "位" : "", size: 20, weight: 800 },
              ]}
            />
            <T x={left} y={y + 170} size={18} weight={700} fill={MUTED} maxWidth={cw - 10}>
              {"リーグ平均 " + (s.league?.text ?? "-")}
            </T>
          </g>
        );
      })}
    </g>
  );
}

/** 得点と失点の構成（左＝自チーム、右＝相手） */
export function WideComposition({ model, logos }: PageProps) {
  const cw = (IN - 56) / 2;
  const build = (side: Side) => {
    const v = (key: string) => model.stat(side, key)?.text ?? "-";
    const pts = model.stat(side, "pts")?.value ?? NaN;
    // 得点の割合×平均得点（チーム詳細の円グラフと同じ出し方）
    const p = (key: string) => formatDecimal(((model.stat(side, key)?.value ?? NaN) / 100) * pts);
    const sh = (key: string) => model.share(side, key);
    const lg = (key: string) => model.league(side, key);
    return [
      {
        unit: "本",
        slices: [
          { name: "3P", share: sh("pct3pa"), league: lg("pct3pa"), value: v("3pa") },
          { name: "ペイント", share: sh("pctpaint2a"), league: lg("pctpaint2a"), value: v("paint2a") },
          { name: "ミッドレンジ", share: sh("pctmid2a"), league: lg("pctmid2a"), value: v("mid2a") },
        ],
      },
      {
        unit: "点",
        slices: [
          { name: "3P", share: sh("pct3p"), league: lg("pct3p"), value: p("pct3p") },
          { name: "ペイント", share: sh("pitppct"), league: lg("pitppct"), value: p("pitppct") },
          { name: "ミッドレンジ", share: sh("midptspct"), league: lg("midptspct"), value: p("midptspct") },
          { name: "FT", share: sh("pctft"), league: lg("pctft"), value: p("pctft") },
        ],
      },
      {
        unit: "点",
        slices: [
          { name: "日本人", share: sh("pctjapanese3"), league: lg("pctjapanese3"), value: v("japanesePts3") },
          { name: "外国籍", share: sh("pctforeign3"), league: lg("pctforeign3"), value: v("foreignPts3") },
          { name: "帰化・アジア", share: sh("pctnaturalizedAsia3"), league: lg("pctnaturalizedAsia3"), value: v("naturalizedAsiaPts3") },
        ],
      },
    ];
  };
  const titles = [
    ["シュート試投の内訳", "相手のシュート試投の内訳"],
    ["得点の内訳", "失点の内訳"],
    ["登録区分別の得点の内訳", "登録区分別の失点の内訳"],
  ] as const;
  const sides = [
    { side: "own" as const, x: P, base: model.accent, pts: model.stat("own", "pts"), name: "得点" },
    { side: "opp" as const, x: P + cw + 56, base: OPP, pts: model.stat("opp", "pts"), name: "失点" },
  ];
  return (
    <WideFrame
      model={model}
      logos={logos}
      title="得点と失点の構成"
      note={"細い灰色の帯＝リーグ平均　「割合◯位」は" + model.leagueLabel + " " + model.teamCount + "チーム中、割合の多い順（良し悪しではない）　日本人は見做し日本人を含む"}
    >
      <line x1={WIDE_W / 2} y1={146} x2={WIDE_W / 2} y2={836} stroke={LINE} strokeWidth={1.5} />
      {sides.map(({ side, x, base, pts, name }, si) => (
        <g key={side}>
          {build(side).map((d, i) => {
            const y = 146 + i * 234;
            return (
              <g key={i}>
                <Section x={x} y={y + 24} color={base} size={24}>
                  {titles[i]![si]!}
                </Section>
                {i === 1 && (
                  <T x={x + cw} y={y + 24} size={24} weight={800} anchor="end">
                    {name + " " + (pts?.text ?? "-") + "（" + (pts?.rank ?? "-") + "位）"}
                  </T>
                )}
                <Composition x={x} y={y + 36} w={cw} base={base} slices={d.slices} unit={d.unit} />
              </g>
            );
          })}
        </g>
      ))}
    </WideFrame>
  );
}

const rtg = (v: number | null) => (v === null ? "-" : formatDecimal(v));
const net = (v: number | null) => (v === null ? "-" : formatSigned(v));
const netInk = (v: number | null) => (v === null || v === 0 ? INK : v > 0 ? GOOD : BAD);
const COL = { games: 860, time: 1010, ortg: 1200, drtg: 1366, net: WIDE_W - P - 12 };

function Ratings({ y, r }: { y: number; r: { ortg: number | null; drtg: number | null; netRtg: number | null } }) {
  return (
    <g>
      <T x={COL.ortg} y={y} size={28} weight={700} anchor="end">
        {rtg(r.ortg)}
      </T>
      <T x={COL.drtg} y={y} size={28} weight={700} anchor="end">
        {rtg(r.drtg)}
      </T>
      <T x={COL.net} y={y} size={30} weight={900} anchor="end" fill={netInk(r.netRtg)}>
        {net(r.netRtg)}
      </T>
    </g>
  );
}

function Heads({ y, labels }: { y: number; labels: [number, string][] }) {
  return (
    <g>
      {[...labels, [COL.ortg, "ORtg"] as const, [COL.drtg, "DRtg"] as const, [COL.net, "NetRtg"] as const].map(([x, text]) => (
        <T key={text} x={x} y={y} size={20} weight={700} fill={MUTED} anchor="end">
          {text}
        </T>
      ))}
    </g>
  );
}

const OC_COLORS = FOREIGN_CATEGORIES.map((c) => c.color);

/** 人数別の割合の帯（サイトの「オンザコート割合」と同じ色・同じ書き方） */
function OnCourtBar({ y, h, name, share, league }: { y: number; h: number; name: string; share: ForeignShare; league?: boolean }) {
  const x = 196;
  const w = 1180;
  const size = league ? 19 : 25;
  let cx = x;
  return (
    <g>
      <T x={x - 16} y={y + h / 2 + 9} size={league ? 21 : 26} weight={800} anchor="end" fill={league ? MUTED : INK} maxWidth={x - 16 - P}>
        {name}
      </T>
      {share.pct.map((p, n) => {
        const pw = (w * p) / 100;
        const fill = league ? mix(OC_COLORS[n]!, 0.55) : OC_COLORS[n]!;
        const long = formatDecimal(p) + "% (" + formatMinutesFromSeconds(share.secondsPerGame[n]!) + ")";
        const text = [long, formatDecimal(p) + "%"].find((t) => textWidth(t, size, 800) + 12 <= pw);
        const el = (
          <g key={n}>
            <rect x={cx} y={y} width={pw} height={h} fill={fill} />
            {text && (
              <T x={cx + pw / 2} y={y + h / 2 + size * 0.36} size={size} weight={800} anchor="middle" fill={inkOn(fill)}>
                {text}
              </T>
            )}
          </g>
        );
        cx += pw;
        return el;
      })}
      <T x={WIDE_W - P} y={y + h / 2 + 9} size={league ? 21 : 26} weight={800} anchor="end" fill={league ? MUTED : INK}>
        {foreignAverageLabel(share.average).wide}
      </T>
    </g>
  );
}

/** オンザコートの割合・人数ごとの起用時間とレーティング・よく使うラインナップ */
export function WideOnCourt({ model, logos, data }: PageProps & { data: OnCourtData | null }) {
  const rows = (data?.rows ?? []).filter((r) => r.count !== null && r.seconds > 0).sort((a, b) => a.count! - b.count!);
  const gap = 16;
  const cw = (IN - gap * (Math.max(1, rows.length) - 1)) / Math.max(1, rows.length);
  const cardY = 356;
  const lineTop = 604;
  const legend = OC_COLORS.slice(0, (data?.maxCount ?? OC_COLORS.length - 1) + 1);
  // オンザコートの記録がある試合が、見出しの試合数より少ないときだけ書く
  const short = data && data.games !== model.games ? `　オンザコートは記録のある${data.games}試合` : "";
  return (
    <WideFrame
      model={model}
      logos={logos}
      average={false}
      title="オンザコートとラインナップ"
      note={"オンザコート（OC）＝同時にコートに立つ外国籍・帰化・アジア特別枠の人数　薄い枠は出場時間が全体の5%未満" + short}
    >
      <Section x={P} y={172} color={model.accent}>
        オンザコートの割合（1試合平均の時間）
      </Section>
      {legend.map((c, n) => (
        <g key={n}>
          <rect x={WIDE_W - P - 446 + (n + OC_COLORS.length - legend.length) * 90} y={154} width={18} height={18} rx={4} fill={c} />
          <T x={WIDE_W - P - 422 + (n + OC_COLORS.length - legend.length) * 90} y={171} size={20} weight={700}>
            {"OC " + n}
          </T>
        </g>
      ))}
      {data && <OnCourtBar y={188} h={58} name={model.shortName} share={data.share} />}
      {data && <OnCourtBar y={254} h={34} name="リーグ平均" share={data.leagueShare} league />}
      <Section x={P} y={338} color={model.accent}>
        人数ごとの起用時間とレーティング
      </Section>
      {rows.map((r, i) => {
        const x = P + i * (cw + gap);
        const color = OC_COLORS[r.count!]!;
        const ink = inkOn(color);
        const pct = r.pct ?? 0;
        return (
          <g key={r.count} opacity={pct < 5 ? 0.45 : 1}>
            <rect x={x} y={cardY} width={cw} height={194} rx={10} fill={SOFT} />
            <rect x={x} y={cardY} width={cw} height={48} rx={10} fill={color} />
            <rect x={x} y={cardY + 30} width={cw} height={18} fill={color} />
            <T x={x + 14} y={cardY + 33} size={25} weight={900} fill={ink}>
              {"OC " + r.count}
            </T>
            <T x={x + cw - 14} y={cardY + 32} size={21} weight={800} anchor="end" fill={ink} maxWidth={cw - 124}>
              {formatMinutesFromSeconds(Math.round(r.seconds / Math.max(1, data!.games))) + " (" + formatDecimal(pct) + "%)"}
            </T>
            {([["ORtg", rtg(r.ortg), INK], ["DRtg", rtg(r.drtg), INK], ["NetRtg", net(r.netRtg), netInk(r.netRtg)]] as const).map(([label, text, fill], k) => (
              <g key={label}>
                <T x={x + 16} y={cardY + 86 + k * 46} size={22} weight={700} fill={MUTED}>
                  {label}
                </T>
                <T x={x + cw - 16} y={cardY + 87 + k * 46} size={k === 2 ? 34 : 29} weight={k === 2 ? 900 : 700} anchor="end" fill={fill} maxWidth={cw - 32 - textWidth(label, 22, 700) - 12}>
                  {text}
                </T>
              </g>
            ))}
          </g>
        );
      })}
      <Section x={P} y={lineTop} color={model.accent}>
        よく使うラインナップ（出場時間の長い順）
      </Section>
      <Heads y={lineTop} labels={[[COL.games, "試合数"], [COL.time, "合計時間"]]} />
      {(data?.lineups ?? []).map((l, i) => {
        const y = lineTop + 14 + i * 74;
        return (
          <g key={i}>
            <line x1={P} y1={y} x2={WIDE_W - P} y2={y} stroke={LINE} strokeWidth={1.5} />
            <rect x={P + 4} y={y + 20} width={70} height={34} rx={8} fill={l.oc === null ? SOFT : OC_COLORS[l.oc]} />
            <T x={P + 39} y={y + 44} size={20} weight={800} anchor="middle" fill={l.oc === null ? INK : inkOn(OC_COLORS[l.oc]!)}>
              {l.oc === null ? "-" : "OC " + l.oc}
            </T>
            <T x={P + 90} y={y + 47} size={28} weight={800} maxWidth={640}>
              {(l.shortestNames && textWidth(l.names.join(LINEUP_SEPARATOR), 28, 800) > 640 ? l.shortestNames : l.names).join(LINEUP_SEPARATOR)}
            </T>
            <T x={COL.games} y={y + 47} size={27} weight={700} anchor="end">
              {l.games}
            </T>
            <T x={COL.time} y={y + 47} size={27} weight={700} anchor="end">
              {formatMinutesFromSeconds(l.seconds)}
            </T>
            <Ratings y={y + 47} r={l} />
          </g>
        );
      })}
    </WideFrame>
  );
}

/** 勝率の背景（サイトの「シチュエーション別勝敗」と同じ、赤〜緑を続けて混ぜた薄い色） */
function winBg(p: number): string {
  const bad = [198, 40, 40];
  const good = [46, 125, 50];
  return "#" + bad.map((c, i) => Math.round(255 + (c + (good[i]! - c) * p - 255) * 0.24).toString(16).padStart(2, "0")).join("");
}

/** 行の名前。1行だと字が小さくなりすぎる長い名前（バイウィークの区間）は「〜」の後ろで2行に分ける */
function RowLabel({ x, y, text, w }: { x: number; y: number; text: string; w: number }) {
  const cut = text.indexOf("〜") + 1;
  if (cut === 0 || textWidth(text, 21, 700) <= w)
    return (
      <T x={x} y={y} size={26} weight={700} maxWidth={w}>
        {text}
      </T>
    );
  return (
    <g>
      <T x={x} y={y - 14} size={21} weight={700} maxWidth={w}>
        {text.slice(0, cut)}
      </T>
      <T x={x} y={y + 12} size={21} weight={700} maxWidth={w}>
        {text.slice(cut)}
      </T>
    </g>
  );
}

/** シチュエーション別の勝敗（3列） */
export function WideRecords({ model, logos, title, columns }: PageProps & { title: string; columns: RecordGroup[][] }) {
  const gap = 36;
  const cw = (IN - gap * 2) / 3;
  const HEAD = 50;
  const rowH = Math.min(66, ...columns.map((c) => (692 - c.length * (HEAD + 8)) / Math.max(1, c.reduce((a, g) => a + g.rows.length, 0))));
  return (
    <WideFrame model={model} logos={logos} average={false} title={title} note={"全体 " + model.wins + "勝" + model.losses + "敗（勝率" + model.winPct + "）　当てはまる試合が無い行は省略" + (model.resultOnlyNote ? "　" + model.resultOnlyNote : "")}>
      {columns.map((groups, ci) => {
        const x = P + ci * (cw + gap);
        let y = 146;
        return (
          <g key={ci}>
            {groups.map((g) => {
              const top = y;
              y += HEAD + g.rows.length * rowH + 8;
              return (
                <g key={g.label}>
                  <rect x={x} y={top} width={cw} height={HEAD - 8} rx={8} fill={SOFT} />
                  <rect x={x} y={top} width={7} height={HEAD - 8} rx={3} fill={model.accent} />
                  <T x={x + 20} y={top + 29} size={23} weight={800} maxWidth={cw - 32}>
                    {g.label}
                  </T>
                  {g.rows.map((r, i) => {
                    const ry = top + HEAD - 4 + i * rowH;
                    const base = ry + rowH / 2 + 10;
                    return (
                      <g key={r.label}>
                        {i > 0 && <line x1={x} y1={ry} x2={x + cw} y2={ry} stroke={LINE} strokeWidth={1.5} />}
                        <RowLabel x={x + 12} y={base} text={r.label} w={cw - 152 - textWidth(r.record, 26, 700)} />
                        <T x={x + cw - 124} y={base} size={26} weight={700} anchor="end">
                          {r.record}
                        </T>
                        <rect x={x + cw - 110} y={ry + 5} width={110} height={rowH - 10} rx={8} fill={winBg(r.winPct)} />
                        <T x={x + cw - 55} y={base} size={26} weight={900} anchor="middle">
                          {r.winPctText}
                        </T>
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </g>
        );
      })}
    </WideFrame>
  );
}

export type WideStatCategory = "traditional" | "advanced" | "misc" | "scoring";

/** サイトのタブごとに載せる項目（左の列・右の列）。省いたもの: ほかの項目の裏返し・足し算で分かるもの、めったに起きないもの、「得点と失点の構成」の画像にある割合 */
const STAT_COLUMNS: Record<WideStatCategory, { title: string; columns: string[][] }> = {
  traditional: {
    title: "Traditional",
    columns: [
      ["pts", "plusminus", "fgm", "fga", "fgpct", "2pm", "2pa", "2ppct", "3pm", "3pa", "3ppct"],
      ["ftm", "fta", "ftpct", "or", "dr", "tr", "ast", "tov", "stl", "blk", "f", "fd"],
    ],
  },
  advanced: {
    title: "Advanced",
    columns: [
      ["ortg", "drtg", "netrtg", "pace", "pps"],
      ["efg", "ts", "tovpct", "orbpct", "ftr"],
    ],
  },
  misc: {
    title: "Misc",
    columns: [
      ["pitp", "midpts", "fbps", "2ndpts", "ptsofftov", "and1", "astpct"],
      ["starterPts", "benchPts", "japanesePts3", "internationalPts3", "avglead", "avgrun"],
    ],
  },
  scoring: {
    title: "Scoring",
    columns: [
      ["paint2m", "paint2a", "paint2pct", "mid2m", "mid2a", "mid2pct"],
      ["astpts", "selfpts", "ast2m", "self2m", "ast3m", "self3m"],
    ],
  },
};
/** 相手の値が自チームの値の裏返し・同じ値になる項目（相手の欄を空ける） */
const OWN_ONLY = new Set(["plusminus", "ortg", "drtg", "netrtg", "pace"]);

/** タブごとのスタッツ（自チームと相手の値・順位を横に並べる） */
export function WideStats({ model, logos, category }: PageProps & { category: WideStatCategory }) {
  const { title, columns } = STAT_COLUMNS[category];
  const gap = 44;
  const cw = (IN - gap) / 2;
  const rowH = Math.min(130, 664 / Math.max(...columns.map((c) => c.length)));
  // 行が高いときは字も大きくする
  const k = Math.min(1.15, Math.max(1, rowH / 58));
  // 良し悪しの無い項目は、多い順の順位を色なしで出す（チーム詳細と同じ順位）
  const read = (side: Side, key: string) => {
    const s = model.stat(side, key);
    return s?.direction === "neutral" ? model.share(side, key) : s;
  };
  const neutral = columns.flat().some((key) => read("own", key)?.direction === "neutral");
  return (
    <WideFrame
      model={model}
      logos={logos}
      title={"スタッツ " + title}
      note={"順位は" + model.teamCount + "チーム中（緑＝上位3・赤＝下位3。相手の順位は自チームにとって良いほど上位）" + (neutral ? "　白い枠の順位は多い順で、良し悪しではない" : "")}
    >
      {columns.map((keys, ci) => {
        const x = P + ci * (cw + gap);
        const ownX = x + cw - 340;
        const oppX = x + cw - 98;
        return (
          <g key={ci}>
            <T x={ownX} y={166} size={21} weight={800} anchor="end">
              自チーム
            </T>
            <T x={oppX} y={166} size={21} weight={800} anchor="end" fill={MUTED}>
              相手
            </T>
            {keys.map((key, i) => {
              const y = 178 + i * rowH;
              const mid = y + rowH / 2;
              const own = read("own", key);
              const opp = OWN_ONLY.has(key) ? undefined : read("opp", key);
              const chip = 21 * Math.min(k, 1.08);
              return (
                <g key={key}>
                  <line x1={x} y1={y} x2={x + cw} y2={y} stroke={LINE} strokeWidth={1.5} />
                  <T x={x + 6} y={mid - 2 * k} size={23 * k} weight={800} maxWidth={cw - 356 - 128 * k}>
                    {own?.label ?? key}
                  </T>
                  <T x={x + 6} y={mid + 19 * k} size={16 * k} fill={MUTED} maxWidth={cw - 356 - 128 * k}>
                    {own ? statJa(own.label, "team") ?? "" : ""}
                  </T>
                  <T x={ownX} y={mid + 10 * k} size={28 * k} weight={800} anchor="end">
                    {own?.text ?? "-"}
                  </T>
                  <RankChip stat={own} x={ownX + 12} y={mid - chip * 0.75} size={chip} />
                  {opp && (
                    <T x={oppX} y={mid + 10 * k} size={26 * k} weight={700} anchor="end" fill={OPP}>
                      {opp.text}
                    </T>
                  )}
                  <RankChip stat={opp} x={oppX + 12} y={mid - chip * 0.75} size={chip} />
                </g>
              );
            })}
          </g>
        );
      })}
    </WideFrame>
  );
}
