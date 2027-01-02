import { Fragment } from "react";
import { hasClutchTimeLabel, insertPeriodHead, joinLabels, LABEL_SEPARATOR, visibleConditionLabels, type PeriodTitleHead } from "../lib/conditionLabels";
import { exportHeadingLines } from "../lib/exportHeading";
import { headingLeagueLabel, leagueScopeLabel, useLeague } from "../lib/league";
import { useSearchParams } from "react-router-dom";
import { titlePhrases } from "../lib/titlePhrases";

/**
 * 条件ラベル1つ。ラベルの途中では折り返さないが、複数選択の並び（「ポジション: PG、PG/SG、…」）は長くなりうるので、
 * 「、」の後ろでだけ折り返せるようにする（スマホ幅で横にはみ出さないように。DESIGN.md 178章）
 */
function ConditionLabel({ label }: { label: string }) {
  const parts = label.split(/(?<=、)/);
  if (parts.length === 1) return <span className="condition-label">{label}</span>;
  return (
    <span className="condition-label condition-label-multi">
      {parts.map((part, i) => (
        <span key={i} className="condition-label">
          {part}
        </span>
      ))}
    </span>
  );
}

/** 「2026-27 直近5試合」のように季と対象期間を1つに書いたラベルから、見出しに出した対象期間を外して季だけにする（図解） */
function withoutScopeExtra(label: string, extras: readonly string[]): string {
  const season = /^\d{4}-\d{2}(?= )/.exec(label)?.[0];
  return season && extras.includes(label.slice(season.length + 1)) ? season : label;
}

/**
 * 大見出しは、半角スペースの位置と文節の切れ目（titlePhrases）でだけ折り返す（「2026-27シーズン 得点ランキング」「A vs B」。単語や名前の途中で
 * 「組み/合わせ」「名古/屋〜」のように切れないように。DESIGN.md 239章）。幅のない空白（U+200B）で区切った見出しは、区切りごとのかたまり（.title-unit）にして、区切りの位置で折り返す（達成記録の条件。569章）
 */
function renderTitle(title: string, classLabel?: string, breakAfterName = false) {
  const parts = title.split(" ");
  const phrasesOf = (text: string) =>
    (breakAfterName ? text.split(/(?<=　)/) : [text]).flatMap(titlePhrases).map((phrase, j) => (
      <span key={j} className="title-nowrap">
        {phrase}
      </span>
    ));
  const body = parts.map((part, i) => {
    const units = part.split("\u200B");
    return (
      <Fragment key={i}>
        {i > 0 && " "}
        {units.length === 1
          ? phrasesOf(part)
          : units.map((unit, k) => (
              <span key={k} className="title-unit">
                {phrasesOf(unit)}
              </span>
            ))}
      </Fragment>
    );
  });
  if (!classLabel) return body;
  // 登録区分名はタイトルの頭。1行に収まらないときは、1行目に区分名・2行目に項目名（項目名は1つのかたまりとして次の行へ送る。DESIGN.md 475章）
  return (
    <>
      <span className="title-nowrap title-class">{classLabel}</span>
      {" "}
      <span className="title-rest">{body}</span>
    </>
  );
}

/**
 * 表・画像出力の直上に置く「タイトル＋選択中の条件」表示。画像出力（export-target）の内側に
 * 置けば、保存された画像だけを見ても何の条件の表か分かる。条件ラベルの組み立ては
 * src/lib/conditionLabels.ts（軸ごとのラベル関数）で行い、この部品は表示だけを担う。
 *
 * section: ページ内の見出し（従来の`<h2>`）の置き換えとして使うとき、`<h2>`と同じ上余白を付ける。
 * 画像出力の内側や、タブの先頭直下に置くときは指定しない
 *
 * 保存画像の中では、見出しを2行（1行目「B.PREMIER 2026-27シーズン」・2行目「得点ランキング」）にする（exportHeading.ts。DESIGN.md 297章）。
 * 見出しの先頭に範囲（シーズン・歴代・通算）が無いもの（比較・図解）は exportScope で範囲を渡す
 */
export function ConditionTitle({
  title,
  conditions,
  section = false,
  statConditions,
  statConditionsScreenOnly,
  exportScope,
  exportNameHidden = false,
  exportScopeHidden = false,
  exportOmitLabels,
  exportTitle,
  exportConditions,
  classLabel,
  exportScopeExtra,
  periodHead,
  periodHeadAfter,
  breakAfterName = false,
}: {
  /**
   * Q別・前後半を選んでいるとき（periodTitleHead）。見出し（画面・保存画像とも）の頭に「4Q」を付け、条件の行（画面・保存画像とも）からは同じ区分を外す
   * （設計書549章。ランキングの548章と同じ決まり。ファイル名は呼び出し側が作るので変わらない）
   */
  periodHead?: PeriodTitleHead;
  /** periodHead を入れる位置を、この文字列（「日本人 」「チーム名　」のように区切りの空白まで。範囲のあとに続くもの）の後ろにする */
  periodHeadAfter?: string;
  /** 見出しの全角スペース（「チーム名　題」）の後ろでも折り返せるようにする。題が長く、クラブ名と合わせるとスマホ幅からはみ出すとき（設計書555章） */
  breakAfterName?: boolean;
  title: string;
  /**
   * 保存画像だけ、見出しの1行目（リーグと季）のすぐ下に同じ色・大きさで出す対象期間（直近N試合・前半戦と後半戦・期間指定・バイウィークの区間）と、図解の場面。
   * 渡したラベルは保存画像の条件の行から外す（画面の条件の行は変えない）。複数渡すと「／」でつないで1行にする（図解の対象期間と場面。531・532章）。
   * 図解の「2026-27 直近5試合」のように季と1つに書いてあるラベルは、季だけを残す
   */
  exportScopeExtra?: string | readonly string[];
  /** 登録区分名（「日本人」）。選んでいるときだけ渡す。タイトルの頭に付ける（画面・保存画像とも。条件の行には入れない。DESIGN.md 475章） */
  classLabel?: string;
  /** 保存画像の見出しにだけ使うタイトル（画面の見出しは title のまま。登録区分を頭に付ける個人のランキングなど。DESIGN.md 472章） */
  exportTitle?: string;
  /** 保存画像の条件の行にだけ使うラベル（画面の条件の行は conditions のまま） */
  exportConditions?: string[];
  /** 保存画像の見出しの1行目に出す範囲（「2026-27シーズン」）。見出しの先頭に範囲が書いてあるときは要らない */
  exportScope?: string;
  conditions: string[];
  /** 保存画像の見出しから2行目（図の名前）を外す（比較。1行目の範囲と表の間を詰める）。画面の見出しは変えない */
  exportNameHidden?: boolean;
  /** 保存画像の見出しから1行目（リーグと範囲）を外す。1枚の画像に見出しが複数ある表で、1行目を画像の先頭の ExportScopeLine に1回だけ出すとき */
  exportScopeHidden?: boolean;
  /** 保存画像の条件の行から外すラベル（比較の「平均」「合計」）。画面の条件の行は変えない */
  exportOmitLabels?: readonly string[];
  section?: boolean;
  /**
   * スタッツの条件（DESIGN.md 162章）。ほかの条件と同じ行につなぐと「または」がどこまで掛かるか読めないため、
   * 条件の行の下に別の行で出す。joiner は「／」（すべて満たす）か「 または 」（どれかを満たす）
   */
  statConditions?: { labels: string[]; joiner: string };
  /** スタッツの条件の行を画面だけに出す（保存画像では exportConditions の1行に入れてあるとき。全選手スタッツ） */
  statConditionsScreenOnly?: boolean;
}) {
  // Q別・前後半は見出しの頭に移したぶん、条件の行から外す（画面・保存画像とも）
  // 条件の行に同じ区分が入っているときだけ（区間が効かない画面で頭に付けない）
  if (periodHead && ![...conditions, ...(exportConditions ?? [])].includes(periodHead.conditionLabel)) periodHead = undefined;
  const dropPeriod = (labels: string[]) => (periodHead ? labels.filter((l) => l !== periodHead!.conditionLabel) : labels);
  title = insertPeriodHead(title, periodHead, periodHeadAfter);
  if (exportTitle !== undefined) exportTitle = insertPeriodHead(exportTitle, periodHead, periodHeadAfter);
  // 初期値のままの項目・カテゴリ名・登録区分は書かない（DESIGN.md 170章）
  const shown = dropPeriod(visibleConditionLabels(conditions));
  const league = useLeague();
  const [params] = useSearchParams();
  const heading = exportHeadingLines(exportTitle ?? title, headingLeagueLabel(league, params.get("season")), exportScope, leagueScopeLabel(league, true));
  const renderConditions = (labels: string[], className: string) => (
    // 幅が足りず折り返すときは、条件ラベルの区切り（／）でだけ折り返す（「試合全/体」のような単語の途中で切らない）
    <p className={className}>
      {labels.map((label, i) => (
        <Fragment key={`${i}:${label}`}>
          {i > 0 && LABEL_SEPARATOR}
          <ConditionLabel label={label} />
        </Fragment>
      ))}
    </p>
  );
  // 保存画像だけ条件のラベルを減らすときは、画面用（export-hide）と保存画像用（export-only）の2つを出す
  const exportShownBase = exportConditions ? dropPeriod(visibleConditionLabels(exportConditions)) : exportOmitLabels ? shown.filter((label) => !exportOmitLabels.includes(label)) : shown;
  const scopeExtras = exportScopeExtra === undefined ? [] : typeof exportScopeExtra === "string" ? [exportScopeExtra] : exportScopeExtra;
  const exportShown = scopeExtras.length > 0 ? exportShownBase.filter((label) => !scopeExtras.includes(label)).map((label) => withoutScopeExtra(label, scopeExtras)) : exportShownBase;
  const splitConditions = exportConditions !== undefined || scopeExtras.length > 0 ? exportShown.join("\0") !== shown.join("\0") : exportOmitLabels !== undefined && exportShown.length !== shown.length;
  return (
    <div className={`condition-title${section ? " condition-title-section" : ""}`}>
      {/* クラッチタイムの条件のときの目印。保存画像のフッターに定義を足す（lib/exportImage.ts。設計書387章） */}
      {hasClutchTimeLabel(shown) && <span data-clutch-time hidden />}
      <h2 className="export-hide">{renderTitle(title, classLabel, breakAfterName)}</h2>
      <div className="export-only export-heading">
        {!exportScopeHidden && <p className="export-heading-scope">{heading.scope}</p>}
        {!exportScopeHidden && scopeExtras.length > 0 && <p className="export-heading-scope export-heading-scope-extra">{scopeExtras.join("／")}</p>}
        {!exportNameHidden && <h2>{renderTitle(heading.name, classLabel, breakAfterName)}</h2>}
      </div>
      {(shown.length > 0 || (splitConditions && exportShown.length > 0)) &&
        (splitConditions ? (
          <>
            {shown.length > 0 && renderConditions(shown, "condition-title-conditions export-hide")}
            {exportShown.length > 0 && renderConditions(exportShown, "condition-title-conditions export-only")}
          </>
        ) : (
          renderConditions(shown, "condition-title-conditions")
        ))}
      {statConditions && statConditions.labels.length > 0 && (
        <p className={`condition-title-conditions condition-title-stat${statConditionsScreenOnly ? " export-hide" : ""}`}>
          {statConditions.labels.map((label, i) => (
            <Fragment key={`${i}:${label}`}>
              {i > 0 && statConditions.joiner}
              <ConditionLabel label={label} />
            </Fragment>
          ))}
        </p>
      )}
    </div>
  );
}

/**
 * 既存の見出し（折りたたみ式の`<h3>`、サブ見出し等）はそのまま残し、その直下に選択中の条件だけを
 * 1行で添えるとき用（見出しを置き換えると折りたたみ操作等の既存動作を壊すため）
 */
export function ConditionLine({ conditions }: { conditions: string[] }) {
  const shown = visibleConditionLabels(conditions);
  if (shown.length === 0) return null;
  return (
    <p className="condition-title-conditions condition-line">
      {hasClutchTimeLabel(shown) && <span data-clutch-time hidden />}
      {joinLabels(shown)}
    </p>
  );
}

/**
 * 保存画像の先頭に1回だけ出す、見出しの1行目（「B.PREMIER 2026-27シーズン」）。画面には出ない。
 * 1枚の画像に見出し（ConditionTitle）が複数並ぶときは、各 ConditionTitle に exportScopeHidden を付けてこれを先頭に置く
 */
export function ExportScopeLine({ scope }: { scope: string }) {
  const league = useLeague();
  const [params] = useSearchParams();
  const heading = exportHeadingLines("", headingLeagueLabel(league, params.get("season")), scope, leagueScopeLabel(league, true));
  return (
    <div className="export-only export-heading export-heading-solo">
      <p className="export-heading-scope">{heading.scope}</p>
    </div>
  );
}
