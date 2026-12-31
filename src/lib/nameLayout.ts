/**
 * 選手名を2行に折り返す位置の一覧（名前の中の「/」の位置。「/」を除くと登録名と同じになること）。
 * 位置を変えたい選手・決まり（playerNameLines）に合わない選手は、ここを直す・足す
 */
export const PLAYER_NAME_BREAKS: readonly string[] = [
  "ディー・ジェイ・/ホグ",
  "ディー・ジェイ・/ステフェンズ",
  "ジェームズ・マイケル・/マカドゥ",
  "ショーン・ジェフリー・/チウ",
  "デリック・マイケル・/エクスザビエロ",
  "ジャン・ローレンス・/ハーパージュニア",
  "モーガン・ヒカル・/エイケン",
  "クリス・エブ・/ンドウ",
  "ドノバン・ルイス・/カーク",
  "マーク エディ・/ノエリア",
  "アンソニー・/ゲインズ・ジュニア",
  "アンソニー・/ローレンス Ⅱ",
  "クエンティン・/ミロラ・ブラウン",
  "クレイグ・/ウィリアムス・ジュニア",
  "ケニー・/ローソン・ジュニア",
  "ケリー・/ブラックシアー・ジュニア",
  "サッシャ・/キリヤ・ジョーンズ",
  "ジェイク・/ヴァン・タバーゲン",
  "ジョゼップ・/クラロス・カナルス",
  "スティーブン・/バン・トリース",
  "セルジオ・/エル ダーウィッチ",
  "ダラル・/ウィリス ジュニア",
  "チョンディー・/ブラウン ジュニア",
  "デコリー・/スポーディング・ジョーンズ",
  "ニコラス・/カナー メドリー",
  "ハシーム・/サビート・マンカ",
  "ハビエル・/ゴメス デ リアニョ",
  "ホアン・/ゴメス・デ・リアノ",
  "マーカリ・/サンダース・フリソン",
  "ガディアガ /モハマド アルバシール",
  "ファイ /パプ 月瑠",
  "ブラ /ブサナ グロリダ",
  "ホール /百音 アレックス",
  "山ノ内 /勇登 ウィリアムズ",
  "白谷 /柱誠 ジャック",
  "米山 /ジャバ 偉生",
  "紺野 /ニズベット 翔",
  "駒水 /大雅 ジャック",
  "マム シェッハ /イブラヒマ・ディオップ",
  // 決まりだけでは合わない位置になる名前（過去の表記・区切りの記号が違うもの・区切りの無いもの）
  "ドノバン ルイス /カーク",
  "ロバート・リー・/ナッシュ",
  "KEIFER J /SYKES",
  "DAVID JOSEPH /SIMON",
  "ロン･ジェイ･/アバリエントス",
  "クレイグ/ウィリアムスジュニア",
];

const PLAYER_BREAK_BY_NAME = new Map(PLAYER_NAME_BREAKS.map((entry) => [entry.replace("/", ""), entry.split("/").map((line) => line.trim())]));

/** 名字と離さない付け足し（「ジュニア」「Jr.」「Ⅱ」「三世」など） */
const NAME_SUFFIX = /^(ジュニア|Jr\.?|[ⅡⅢⅣ]|I{2,3}|IV|[二三四]世)$/;

/**
 * 選手名の行（1行に収まらないときに折り返す位置。1つの名前に1か所だけ）。
 * 一覧に無い名前は、「・」があれば最初の「・」の後ろ、無ければ最初の空白（姓と名の間）。「ジュニア」などの前では折り返さない。
 * 空白だけの名前は、欄の狭い所（words）だけ折り返す（ほかは1行のまま字を小さくする）
 */
export function playerNameLines(name: string, words = false): string[] {
  const listed = PLAYER_BREAK_BY_NAME.get(name);
  if (listed) return [...listed];
  const dot = name.indexOf("・");
  const at = dot >= 0 ? dot + 1 : words ? name.indexOf(" ") : -1;
  if (at <= 0) return [name];
  const rest = name.slice(at).trim();
  return !rest || NAME_SUFFIX.test(rest) ? [name] : [name.slice(0, at).trim(), rest];
}

/**
 * 行の中の語。字を下限まで小さくしても行が入らないときだけ、さらに折り返す位置に使う。
 * 「ジュニア」などは前の語と同じ組にする（[["キリヤ・"], ["ジョーンズ"]]・[["ゲインズ・", "ジュニア"]]）
 */
export function playerNameWords(line: string): string[][] {
  const words: string[][] = [];
  for (const word of line.match(/[^・･ ]*[・･ ]+|[^・･ ]+/g) ?? [line]) {
    if (words.length > 0 && NAME_SUFFIX.test(word.replace(/[・･ ]+$/, ""))) words[words.length - 1]!.push(word);
    else words.push(word.replace(/([ァ-ヶー]{2})(ジュニア|Jr\.)/, "$1\n$2").split("\n"));
  }
  return words;
}

/**
 * 決まり（地名とクラブ名の間で折り返す）に合わない名前だけ、折り返す位置を直接書く（クラブ名 → 行の単位。つなぐと元の名前になること）。
 * 折り返し位置を変えたいクラブは、ここに足す
 */
export const TEAM_NAME_BREAK_EXCEPTIONS: Readonly<Record<string, readonly string[]>> = {
  東京ユナイテッドバスケットボールクラブ: ["東京ユナイテッド", "バスケットボールクラブ"],
  東京八王子ビートレインズ: ["東京八王子", "ビートレインズ"],
  アースフレンズ東京Z: ["アースフレンズ", "東京Z"],
  さいたまブロンコス: ["さいたま", "ブロンコス"],
  トライフープ岡山: ["トライフープ", "岡山"],
  立川ダイス: ["立川", "ダイス"],
  岐阜スゥープス: ["岐阜", "スゥープス"],
};

/** 現旧の地名を先頭／末尾に持つクラブ名だけ、地名とクラブ名に分ける。例外（TEAM_NAME_BREAK_EXCEPTIONS）はその位置で分ける。 */
export function teamNameUnits(name: string): string[] {
  const exception = TEAM_NAME_BREAK_EXCEPTIONS[name];
  if (exception) return [...exception];
  const places = "北海道|青森|岩手|秋田|山形|仙台|福島|茨城|栃木|宇都宮|群馬|越谷|千葉|東京|渋谷|横浜|川崎|富山|石川|金沢|福井|信州|新潟|静岡|三遠|三河|名古屋|滋賀|京都|大阪|神戸|西宮|兵庫|奈良|和歌山|島根|広島|山口|香川|愛媛|徳島|福岡|佐賀|長崎|熊本|大分|宮崎|鹿児島|琉球";
  const prefix = name.match(new RegExp(`^(${places})`))?.[0];
  if (prefix && prefix.length < name.length) return [prefix, name.slice(prefix.length)];
  const suffix = name.match(new RegExp(`(${places})$`))?.[0];
  return suffix && suffix.length < name.length ? [name.slice(0, -suffix.length), suffix] : [name];
}

/** 実際の列幅で最長の単位を測る。保存時は複製側の固定幅で呼び直す。 */
export function fitNameText(el: HTMLElement): void {
  el.style.removeProperty("font-size");
  el.classList.remove("name-text-wrap", "name-text-break");
  // 1行のまま見せる名前（表の名前の欄。lineFirst）: 画面はそのまま。保存画像だけ、入りきらないときに字を小さくし、
  // 読める大きさ（12px）に収まらないときは単位（地名とクラブ名の間）で2行に折り返す
  // exportLineFirst（name-text-exportline）は保存画像（.export-rendering の中）だけ1行にする。画面は今までどおり折り返す（DESIGN.md 472章）
  if (el.classList.contains("name-text-line") || (el.classList.contains("name-text-exportline") && el.closest(".export-rendering"))) {
    if (!el.closest(".export-rendering")) return;
    const view = el.ownerDocument.defaultView!;
    const base = parseFloat(view.getComputedStyle(el).fontSize);
    const available = el.clientWidth;
    const needed = el.scrollWidth;
    if (available <= 0 || needed <= available) return;
    const size = Math.floor((base * (available - 0.5) / needed) * 100) / 100;
    if (size >= LINE_FIT_MINIMUM_PX) {
      el.style.fontSize = `${size}px`;
      return;
    }
    el.classList.add("name-text-wrap");
  }
  const width = el.getBoundingClientRect().width;
  if (width <= 0) return;
  const view = el.ownerDocument.defaultView!;
  const base = parseFloat(view.getComputedStyle(el).fontSize);
  const minimum = el.classList.contains("name-text-words") ? WORD_FIT_MINIMUM_PX : view.matchMedia("(max-width: 560px)").matches ? 10 : 12;
  const widest = (parts: Iterable<Element>) => Math.max(0, ...Array.from(parts, (part) => part.getBoundingClientRect().width));
  /** いちばん長い部分が欄に入る字の大きさ（入るなら今のまま） */
  const sizeFor = (longest: number) => (longest > width ? Math.floor((base * (width - 0.5) / longest) * 100) / 100 : base);
  const floor = Math.min(base, minimum);
  const lineSize = sizeFor(Math.max(0, ...Array.from(el.children, unwrappedWidth)));
  if (lineSize === base) return;
  let size = Math.max(floor, lineSize);
  // 選手名: 下限まで小さくしても行が入らないときだけ、行の中の区切り（それでも入らない語は語の中）でさらに折り返す（隣の名前に重ねない）。
  // 決めた位置では必ず折り返す。分けたあとは、いちばん長い語が入る大きさまで字を戻す
  if (lineSize < floor && el.classList.contains("name-text-player")) {
    const pieces = Array.from(el.children).filter((child) => child.classList.contains("name-piece"));
    const words = pieces.flatMap((piece) => (piece.children.length > 0 ? Array.from(piece.children) : [piece]));
    const parts = words.flatMap((word) => (word.classList.contains("name-word") && word.children.length > 0 ? Array.from(word.children) : [word]));
    const wordSize = sizeFor(widest(words));
    size = wordSize >= floor ? wordSize : Math.max(floor, sizeFor(widest(parts)));
    el.classList.add("name-text-break");
  }
  el.style.fontSize = `${size}px`;
}

/** 1行分（.name-piece）を折り返さずに並べたときの幅。選手の表の名前の欄（index.css）では「・」の後ろで折れていることがあるので、段ごとの幅を足す */
function unwrappedWidth(piece: Element): number {
  const words = piece.querySelectorAll(".name-word");
  if (words.length === 0) return piece.getBoundingClientRect().width;
  const rows: { top: number; left: number; right: number }[] = [];
  for (const word of words) {
    if (word.querySelector(".name-word")) continue;
    const { top, left, right } = word.getBoundingClientRect();
    const row = rows.find((r) => Math.abs(r.top - top) < 2);
    if (row) row.right = Math.max(row.right, right);
    else rows.push({ top, left, right });
  }
  return rows.reduce((sum, row) => sum + row.right - row.left, 0);
}

/** 1行のまま縮める名前（lineFirst）の下限。これより小さくなるときは2行に折り返す */
const LINE_FIT_MINIMUM_PX = 12;
/** 欄の狭い図の名前（fitWords）の下限。長い1語はここまで小さくして欄に収める */
const WORD_FIT_MINIMUM_PX = 7.5;

export function fitNamesIn(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>(".name-text").forEach(fitNameText);
}
