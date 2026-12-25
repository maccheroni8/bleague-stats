// チーム紹介の保存画像（横長）のチーム内リーダー。12項目を4列×3段に並べ、1位は大きな数字（選手の写真は載せない）、2・3位は1行ずつ（長い名前は縮めるか2行にする。leaderName.ts）
import { statJa } from "../../lib/statNames";
import { layoutLongName, type NameSlot } from "../../lib/teamCard/leaderName";
import type { LeaderPlayer, LeadersData } from "../../lib/teamCard/leaders";
import { LINE, MUTED, SOFT, T, textWidth } from "./parts";
import { fitName } from "../gameImages/parts";
import { WIDE_W, WideFrame, type PageProps } from "./widePages";

const P = 44;
const TOP = 142;
const BOTTOM = 840;
const GAP = 14;
const COLS = 4;
/** 長い名前の下限。1位は2・3位のふだんの大きさ（21px）より小さくしない。2・3位は画像の中の注記（17px）を目安にし、2行にしても入らない名前だけ16px */
const FIRST_SLOT = { weight: 800, size: 31, minOneLine: 21, maxTwoLine: 23, minTwoLine: 21 };
const REST_SLOT = { weight: 700, size: 21, minOneLine: 17, maxTwoLine: 17, minTwoLine: 16 };
/** 2・3位の名前と数字の間（ふだん14px。長い名前だけ詰める） */
const NAME_GAP = 14;
const TIGHT_GAP = 8;

/** 今までの大きさでは名字だけになる名前の置き方。そのままで入る名前と、どうしても入らない名前は null（今までの描き方） */
function longNameLayout(p: LeaderPlayer, baseSize: number, currentWidth: number, slot: NameSlot) {
  if (fitName(p.name, p.surname, baseSize, slot.weight, currentWidth) === p.name) return null;
  return layoutLongName(p.name, slot, textWidth);
}

export function WideLeaders({ model, logos, data }: PageProps & { data: LeadersData }) {
  const cw = (WIDE_W - P * 2 - GAP * (COLS - 1)) / COLS;
  const rows = Math.ceil(data.groups.length / COLS);
  const ch = (BOTTOM - TOP - GAP * (rows - 1)) / rows;
  return (
    <WideFrame model={model} logos={logos} title="チーム内リーダー" note={data.note}>
      {data.groups.map((g, i) => {
        const x = P + (i % COLS) * (cw + GAP);
        const y = TOP + Math.floor(i / COLS) * (ch + GAP);
        const [first, ...rest] = g.players;
        const firstLong = first ? longNameLayout(first, 26, cw - 58, { ...FIRST_SLOT, width: cw - 58 }) : null;
        return (
          <g key={g.key}>
            <rect x={x} y={y} width={cw} height={ch} rx={12} fill={SOFT} />
            <rect x={x} y={y + 11} width={6} height={26} rx={3} fill={model.accent} />
            <T x={x + 16} y={y + 33} size={25} weight={800}>
              {g.label}
            </T>
            {/* PER のように日本語名が略称と同じ項目は、くり返さない */}
            {statJa(g.label, "player") !== g.label && (
              <T x={x + 16 + textWidth(g.label, 25, 800) + 10} y={y + 32} size={17} fill={MUTED} maxWidth={cw - 40 - textWidth(g.label, 25, 800)}>
                {statJa(g.label, "player")}
              </T>
            )}
            {!first && (
              <T x={x + 16} y={y + 96} size={22} fill={MUTED}>
                対象の選手なし
              </T>
            )}
            {first && rest.length < 2 && (
              <T x={x + 16} y={y + 142 + rest.length * 38 + 26} size={17} fill={MUTED}>
                ほかに対象の選手なし
              </T>
            )}
            {/* 1位は大きめの「1 名前」。入りきらない名前は縮めるか2行にしてフルネームを残す。数字はその下で、2・3位の数字と右端をそろえる */}
            {first && (
              <g>
                <T x={x + 16} y={y + 77} size={27} weight={900} fill={model.accent}>
                  1
                </T>
                {firstLong ? (
                  firstLong.lines.map((line, li) => (
                    <T key={line} x={x + 42} y={firstLong.lines.length === 1 ? y + 77 : y + 60 + li * 24} size={firstLong.size} weight={800}>
                      {line}
                    </T>
                  ))
                ) : (
                  <T x={x + 42} y={y + 77} size={31} weight={800} maxWidth={cw - 58}>
                    {fitName(first.name, fitName(first.surname, first.shortest ?? first.surname, 26, 800, cw - 58), 26, 800, cw - 58)}
                  </T>
                )}
                <T x={x + cw - 16} y={y + 125} size={40} weight={900} fill={model.accent} anchor="end" maxWidth={cw - 32}>
                  {first.text}
                </T>
              </g>
            )}
            {rest.map((p, ri) => {
              const top = y + 142 + ri * 38;
              const valueW = textWidth(p.text, 24, 800);
              const nameW = cw - 16 - 26 - 16 - valueW - NAME_GAP;
              const long = longNameLayout(p, 21, nameW, { ...REST_SLOT, width: nameW + NAME_GAP - TIGHT_GAP });
              return (
                <g key={p.playerId}>
                  <line x1={x + 16} y1={top} x2={x + cw - 16} y2={top} stroke={LINE} strokeWidth={1.5} />
                  <T x={x + 16} y={top + 27} size={20} weight={800} fill={MUTED}>
                    {ri + 2}
                  </T>
                  {long ? (
                    long.lines.map((line, li) => (
                      <T key={line} x={x + 42} y={long.lines.length === 1 ? top + 27 : top + 17 + li * 18} size={long.size} weight={700}>
                        {line}
                      </T>
                    ))
                  ) : (
                    <T x={x + 42} y={top + 27} size={21} weight={700} maxWidth={nameW}>
                      {fitName(p.name, fitName(p.surname, p.shortest ?? p.surname, 21, 700, nameW), 21, 700, nameW)}
                    </T>
                  )}
                  <T x={x + cw - 16} y={top + 28} size={24} weight={800} anchor="end">
                    {p.text}
                  </T>
                </g>
              );
            })}
          </g>
        );
      })}
    </WideFrame>
  );
}
