# bleague-stats

B.LEAGUE（B.PREMIER優先）の個人用スタッツサイト。設計と各機能の経緯は`docs/DESIGN.md`に
章番号付きで記録している（全体で約1万行あるため、作業に関係する章を章番号やキーワードで
検索して読む。下の各項目の「設計書N章」はこのファイルの章番号）

## 設計書の主な章（`docs/DESIGN.md`）

- 2章: データソース（bleague.jp JSON API）とスクレイピングの制約
- 5章: データモデル（保存するJSONの構造）
- 8章: 自動更新フロー（GitHub Actions）。8-5 30分チェックと深夜実行／8-6 外部cron起動／
  8-7 深夜の問い合わせ対象の絞り込み／8-8 取り込み開始はティップオフ+2時間（時刻未定は13:00開始とみなす）／
  8-9 問い合わせの待ち時間の上限・再試行と、取得の失敗で取り込みを止めない形、30分おきの日程の取得は当日・前日だけ
  （14日分の見直しは深夜だけ）で、当日のページに載った試合の試合日のずれはその場で直す
- 16章: 新競技規則（2026-27先行適用）とファウル種別コード。16-7 公式の記録が新表記（ActionCD1=91〜94。旧24→91/92、旧25→93/94）へ移行した対応（`shared/foulCodes.ts`） 16-8 ファウルの列の分け方（2026-27以降だけの表はTF1・TF2・FLAG・DISR、2025-26以前を含む表はUFOUL・TFの合計。`src/lib/ruleChange.ts`の`foulColumnsSplit`）。**TF は604章で変更**
- 216章: 移籍した選手の PER の分母は、条件の有無によらず「所属期間ごとの、所属した各チームの合計」（`shared/transferredTeamTotals.ts`。集計と画面で同じ関数）。**USG%・PPP・DRtg は333章で「本人が出場した試合の所属チームの合計」に変えた**
- 35章・38章・129章: スポーツナビ（Yahoo PBP）の取得・UI反映・2026-27対応
- 51章・101章: シーズン別ロースター・選手マスタ（ポジション・身長体重の扱い）
- 52章・84章: 外国籍選手の同時出場人数（オンザコート）
- 94章: 登録区分（3区分への統一、帰化選手の扱い）
- 87章・88章・89章・127章・128章・229章: 順位表（同率タイブレーク・ワイルドカード・マジックナンバー・
  ポストシーズン名称。229章: 直接対決は行われた試合だけで使う・ワイルドカード順位はプールだけで判定し直す〔`wildcardRank`、読む側は `wildcardRank ?? rank`〕・
  全体順位は公式でない参考の並び・条件別順位表の「条件なし」は順位表の全体順位と同じ並び。タイブレークは `shared/standingsRank.ts`、検証は `npm run validate:standings-tiebreak`）
- 95章・99章: 選択中の条件のタイトル・画像ファイル名への反映
- 105章: フィルタUI（NBA Stats型）。105-15・105-17 画像出力
- 143章: クォーター別・前後半別の記録と1試合平均。143-3 順位の付け方（同じ値は同じ順位・次は飛ばす）、
  143-4 歴代記録の順位のバッチ（`aggregate-league-rankings.ts`・`aggregate-league-player-rankings.ts`。206章以降はデプロイのときに作る）
- 212章: 延長戦のPBPの並び（時系列に並べ直す共通関数。読み込みの出口で適用）。213〜215章: ランキングの拡張（地区の絞り込み・方針）と、ルーキーの判定（選手ページの所属履歴の取得・規程 第5条〔新人選手〕に準じた判定・検証）。**海外のプロ経験がある選手は `shared/rookieOverseasExceptions.ts` の例外の一覧でルーキーから外す**（215-8章。NCAAは海外リーグに数えない。確認済みの一覧・毎シーズンの候補は `validate:rookie-eligibility`。キー不変）。217章: ルーキーの絞り込み（登録区分の4つ目の選択肢。ランキングのシーズン成績・全選手スタッツ。`cls=rookie`、`src/lib/rookieFilter.ts`）。218章: ランキング（シーズン成績）の前シーズン比較（`cmp=1`。前季の値・順位・差。集計は `usePlayerSeasonRanking`・`useTeamSeasonRanking` を前季にも使う。スタッツの条件・ルーキーは今季だけ。`src/lib/seasonCompare.ts`）
- 219章: 試合ログの土台（延長の本数 `overtimes`・選手の最終点差 `finalMargin`。古いデータには無いので `src/lib/gameFacts.ts` を通して読む）と、1試合行の索引（`data/{season}/player-game-index.json.gz`・`team-game-index.json.gz`。
  形式は `shared/gameIndex.ts`、読む部品は `src/lib/gameIndex.ts`・`gameIndexLoad.ts`。ルーキーは索引に無く `rookie-eligibility.json` と突き合わせる。検証は `npm run validate:game-index`）。
  段階4でポジションを出すときは、補った値に既存どおり「＊」（`profileMark.ts`）
- 220章: ランキングの1試合記録の条件（段階4。**画面だけの変更でキー不変**）。条件なし（かつ上位20位のファイルで出せる表示）は今のファイルのまま、条件・ルーキー・ポジション・スタッツの条件・個人のワースト・前後半5分の特別試合を除く指定のときだけ索引を読む。
  集計は `src/lib/gameRecordQuery.ts`（純粋な部分）、条件・URLは `gameRecordConditions.ts`（`res`・`ven`・`opp`・`ot`・`fm`・`mg`・`dv`・`div`・`sp`）。昇順（少ない方から並べる）は特別な試合4試合を既定で除く。
  個人のワーストは成功率6項目＋EFF・+/-（少ない順）とTOV（多い順）だけ。同率の展開は全体で最大100行。検証は `npm run validate:game-record-query`
- 221章: 得点の流れ（`shared/gameFlow.ts`。最大のラン・勝ち越し弾・同点弾・決勝弾。**PBPの得点イベントは、同じ秒の並びの逆転があるので、必ずこの関数の中の補正〔累計得点の昇順〕を通す**。`pbpOrder.ts` は変えない）、
  アシストペアの試合ごとの行（`data/{season}/assist-pairs.json.gz`、`shared/assistPairs.ts`。並びはIDの昇順に固定）、索引の新しい列（選手: アシストされた得点・勝負所18列／チーム: 最大のラン5列）、
  上位20位のファイル（個人の2つ）を作る元は索引（行を戻す部分は `shared/gameIndexRead.ts`。保存キーの対象）、2016-17のPTSOFFTOはタグの表記違い（「ポイントフロムターンオーバ」）を数えて算出できる、
  ランキングの新しい種類「勝負所」「アシストペア」（`src/lib/clutchQuery.ts`）と被アシスト率（%PTS ASTED。1試合は20点以上・通算は1,000点以上）。検証は `npm run validate:game-flow`・`validate:clutch-query`
- 222章: 段階5の確認後の修正。前季比較の差は MIN を時間（+3:15）、％を「+1.7%」で出す。「決勝点」は **「決勝弾」**（勝ち越し弾・同点弾とそろえた）。個人ランキングの **「現役」**（今季のB.PREMIERの名簿の選手。298章で B.PREMIER か B.ONE の名簿の選手に広げた。`act=1`、`src/lib/activePlayers.ts`。通算記録・歴代の1試合記録・勝負所の通算・アシストペアの1試合と通算だけ。
  通算記録は `league-player-career-top.json` の `byActive`）。アシストペアの初期表示はシーズン。検証は `npm run validate:active-filter`。選手名の表記: 単一のシーズンの表はそのシーズンの表記（途中で変わった選手は591章）、複数のシーズンをまたぐ表は選手マスタの今の登録名、空白は半角1つにそろえる（`shared/playerName.ts`、`src/lib/currentPlayerNames.ts`。`validate:player-names`）
- 223章: ランキング > 個人 > **「達成記録」**（`k=thr`。**索引だけ・画面だけの変更でキー不変**。`src/lib/thresholdQuery.ts`・`thresholdParams.ts`、`PlayerThresholdRanking.tsx`）。「項目がしきい値以上（以下）の試合」を共通の条件にして、達成試合数（`tu=count`。通算・シーズン、達成率の並びの掲載基準は通算＝出場100試合以上〈ポストシーズンは20試合以上〉・シーズン＝所属チームの試合数の85%）・
  連続記録（`tu=streak`。条件に当てはまる試合だけを順に見て続いた試合数。レギュラーとポストシーズンは別。B.PREMIERの名簿外のシーズンをはさむと途切れる〔`player-careers.json` の seasons〕。1選手1行・継続中・`cur=1`）・達成時の年齢（`tu=age`。最年少＝初めて達成、最年長＝最後に達成）。
  しきい値は1試合記録のスタッツの条件（`sc`・`sm`）の流用に「2桁の部門数」（ダブルダブル2・トリプルダブル3）を足したもの。前後半5分の特別試合は既定で数えない（`sp=1`）。シュート単位の連続（FT・3Pの連続成功）は、段階3（在コート基準）の作り直しと同じpushにまとめる（保存キー対象の変更が要るのは段階3だけ。224-7章）。検証は `npm run validate:threshold-query`。**表の見出しを押して降順・昇順を切り替えられる**（`RankedList` の `sortReversed`・URL `tr=1`＝項目の既定の向きから反転。集計は上位20位で切らず全員を返す。選択欄は「並べる項目」）。**画面だけの変更でキー不変**
- 224章: ランキング > 個人 > **「On/Off・組み合わせ」**（`k=lu`。**画面だけの変更でキー不変**。`src/lib/lineupRanking.ts`・`lineupParams.ts`・`useLineupData.ts`、`PlayerLineupRanking.tsx`）。選手のOn/Off差（出場中と、その選手が出場した試合の不在時の NetRtg・ORtg・DRtg）・同じチームの2人・3人のNetRtg（`lt=onoff|duo|trio`、指標 `lm`、範囲 `lr`〔シーズン／通算〕）。
  チーム詳細のラインナップ検索と同じ数え方で、チームの出場区間（`team-stints`。372章から全シーズン）を**画面で計算**する。**計算の核は `shared/onCourtTotals.ts`**（選手が出ている間の自チーム・相手の数え上げの合計。段階3で集計から import できる形。いまは集計から読まれないのでキー対象外）。
  1選手×1チームで1行（移籍した選手はチームごと）、組み合わせは「組の全員が当てはまる」登録区分・ポジション・現役・ルーキー。下限＝max(100ポゼッション, チームの全ポゼッション×割合〔On/Off 15%・組み合わせ5%、スライダー〕)。個人詳細のオンコート/オフコートとは別の数え方（値が違うことがある。段階3の課題）。検証は `npm run validate:lineup-ranking`
- 225章: ランキング > 個人 > 1試合記録の **Q別・前後半**（URL `q`。`shared/periodIndex.ts` の導出データ `player-period-index.json.gz`・`team-period-index.json.gz`。**作成は保存キーの対象**〔`scripts/aggregate-period-index.ts`・`scripts/lib/periodIndexBuild.ts`・`shared/periodIndex.ts`。形式は変えない〕、読む側・画面は `src/lib/periodIndex.ts`・`gameRecordPeriod.ts` で対象外）。
  値はシーズン成績のQ別と同じ関数（`buildPlayerBoxscores` 等）で作る。1Q〜4Q・延長の5区間だけ持ち、前半・後半は足す（チームのポゼッションだけは別に持つ）。ワースト・被アシスト率は区間では選べない。+/- は公式のQ別の値がある2022-23以降だけ。前後半5分の特別な試合は区間の行を持たない。
  **シーズン成績のQ別を導出データに切り替える**画面の差し替え（データはそろえてある）は別の段階。検証は `npm run validate:period-index`
- 226章: カテゴリタブ **Periods**（`CATEGORY_LABELS.periods`）: 全チームスタッツ（`tab=periods`）・チーム詳細のシーズン別成績／シチュエーション別成績・日程結果のラインスコア。**画面だけの変更でキー不変**。値は `TeamGameLog` の `periodPoints`（1Q〜4Q）で、延長は「試合の得点−4Qまでの合計」（`src/lib/teamPeriodScoring.ts`。`team-period-index` は検証の突き合わせ先）。
  1Q〜4Q・前半・後半・OT（平均は延長のあった試合だけで割る。OT G）、視点＝自チーム（得点）／opp（失点）／+/-。日程結果は「自チーム-相手」、延長は2延長以上の試合が表示中にあれば OT1・OT2…、無ければ「OT」。前後半5分の特別な試合は区間の列から除く。検証は `npm run validate:team-period-scoring`
- 227章: 軽い修正のまとめ。時間は「分:秒」（MINの入力は「20」「20:15」「20.5」）、日程ページ（開いたとき今日の位置・中止の試合は灰色の「中止」バッジ）、
  中止になった試合は公式の日程の「試合中止」のカード（リンクなし）を検出して `schedule.json` の `cancelledGames` に移す（`scripts/lib/scheduleCancelled.ts`。`npm run validate:schedule-cancelled`）。型は保存キー対象外の `shared/scheduleCancelled.ts`
- 228章: **結果だけの試合**（ボックススコアが公式に無い試合・不戦勝／不戦敗。`schedule.json` の `resultOnlyGames`、型は `shared/resultOnlyGames.ts`）。**勝敗・得失点・順位（teams.json の wins/losses・順位表・星取り表・勝敗表・日程・条件別順位表）にだけ数え、スタッツ・試合ログ・ランキング・記録には入れない**
  （`gamesPlayed` は変えない。勝敗の試合数＝勝＋敗とスタッツの試合数が1試合違うチーム・シーズンは、ヘッダーに「（スタッツは59試合）」、勝敗の横に「※」、`ResultOnlyNote` の注記）。
  不戦勝は日程のカード（リンクなし・「不戦勝／不戦敗」）から、ボックススコアなしは「試合日から7日たっても生データが無く、試合ページに得点がある」試合から、夜間・フル収集・`--check-stale` で自動で載る。生データが取り込まれたら外れる。
  勝敗・得失点を計算する画面を足すときは、試合ログだけでなく結果だけの試合（`src/lib/resultOnlyGames.ts`）も足すか判断する。公式の順位表との突き合わせ（勝敗・得失点に加えて地区順位・ワイルドカード順位。229章）は `node --experimental-strip-types scripts/verify-official-standings.ts`（手で実行）。検証は `npm run validate:result-only-games`
- 230章: 試合詳細ページの選手の並び（出場交代・ボックススコア・シューティングで共通。スタメン上固定・出場時間の長い順・同じなら元の並び・出場なしは末尾。`src/lib/boxscoreOrder.ts`。**画面だけの変更でキー不変**）
- 231章: **STOCKS（STL＋BLK）**。読むとき足して出す（保存する列は増やさない）。Traditional の BLK の右。個人のシーズン表（`SEASON_TRADITIONAL_COLUMNS`）・試合のボックススコア・全選手スタッツ・チーム・ランキング（シーズン成績・1試合記録・通算）・記録タブ・キャリアハイ・比較・達成記録・用語集。`PLAYER_GAME_RECORD_STATS` に足したので**全シーズンの作り直しが1回**。ゲームリーダー・ホームのリーダー・ヘッダーのタイルには入れない
- 232章: 試合詳細のキースタッツ。新カード「テンポと効率」（ORtg は対向バー1行、POSS・PACE は試合全体の値として数値だけで1行。DRtg・NetRtg は推定式では ORtg の言い換えなので出さない。値はボックススコアの Advanced の合計行と同じ推定式で、実際のポゼッションは使わない。延長は POSS が延長分を含み PACE は40分換算）。**キースタッツの TOV% は標準式（TOV÷(FGA+0.44FTA+TOV)）に統一**（以前は TO÷POSS）。Four Factors のラベルは OREB%・FT Rate。**画面だけの変更でキー不変**
- 233章: **チームの表の Scoring**（チーム詳細の比較・日程結果・シチュエーション別成績、比較ページのチーム）。%3PM・%3PA・%2PM・%2PA は「FGAに占める割合」（全チームスタッツ・ランキングと同じ式）、%PTS・%FGM・%FGA・%FTM・%FTA は列ごと外す（チームでは常に100%）。差し替えは `src/lib/teamBoxscoreColumns.ts` の `teamBoxscoreColumnsFor`（`BoxscoreTable.tsx` の列定義は変えない。試合詳細のボックススコアは今のまま）。**画面だけの変更でキー不変**
- 234章: **比較の表**（比較ページ・チーム詳細・個人詳細の比較タブで共通の `ComparisonTable`）。比べているすべての対象で値が「-」の項目は行ごと出さない（片方にだけ値があれば残す。`defsWithAnyValue`）。G の横に勝敗（「6（3-3）」。G と同じ試合の勝敗で、結果だけの試合 `resultOnlyGames` は入らない。`ComparisonStatDef.suffix`で、強調の判定には使わない）。値の列は中央寄せ。検証は `npm run validate:compare-table`。**画面だけの変更でキー不変**
- 235章: **比較に足した項目**（チーム: Advanced の FTR・OR%〔強調あり〕、Misc の BENCH／STARTER PTS・日本人／外国籍・帰化・アジア PTS、Scoring の PITP%・FBP%・2ND PTS%・PTSOFFTO%・%BENCH／%STARTER／%日本人／%外国籍等 PTS・%PAINT2M〜%MID2A・%3P・%PoutP・%FT・%OPA〔%PinP・%IPA は PITP%・%PAINT2A と同じ値なので236章で外した〕。個人: FTR・DD2・TD3）。チームは試合ログの合計（`sumTeamGameLogs`）を**全チームスタッツと同じ列の式**に渡して出す（`compareShared.ts` の `teamLogTotalsDefs`。選手マスタは読まない。リーグ平均は `teamTotalsFromBoxTotals`、ベンチ得点・登録区分別は「-」）。結果だけの試合を公式の勝敗に含むチーム・シーズンは G の勝敗の横に「※」（`resultOnlyCompareNote`）。**画面だけの変更でキー不変**
- 236章: **同じ値の項目は1つの名前にまとめる**。%PinP→PITP%、%IPA→%PAINT2A（チーム詳細のシーズン別成績・比較から外した。値は全シーズンで一致を確認、URL・保存状態に旧名は残っていない）。名前の決め方は「作業の心得」の項目名の方針。名前だけが違う同じ値の項目の洗い出し（得点／PTS・REB／TR・ORB%／OR%／OREB% など）は一覧を報告済みで、統一は決定待ち。**画面だけの変更でキー不変**
- 237章: **項目名の統一（段階1）**。項目ごとに「略称」と「日本語名」を1組決め、`src/lib/statNames.ts` の `STAT_NAMES` 1か所から使う（略称＝表の列の見出し・比較の行・キースタッツ・タイル。日本語名＝ランキングのタイトルと項目の選択・記録タブのカード・用語集の見出し〔略称を括弧で併記〕・ツールチップ・保存画像のタイトル）。
  旧い別表記（REB・TO・PF・OREB%・Usage%・NETRtg・oppPTS …）は `STAT_ALIASES`。**保存キーの対象のファイルは書き換えず、検証 `npm run validate:stat-names` で列の定義との一致を保証する**。**画面だけの変更でキー不変**
- 238章: **チーム比較のテンポ（POSS・PACE）は強調しない**。POSS の列に比較用の値が無く、全対象が0＝同値として先頭の列が強調されていた不具合を機に、テンポは多いほうが良いものではないので POSS・PACE とも強調しないことにした
  （`compareShared.ts` の `COMPARE_NO_HIGHLIGHT` に `poss`・`pace`。個人の比較の PACE も強調しなくなる）。+/- の視点では POSS・PACE とも「-」にして行ごと出さない（`TEAM_COMPARE_NO_DIFF`）。
  `validate:compare-table` に、強調する項目の値が表の値と同じ大小であること・POSS/PACE の扱いの確認を足した。**画面だけの変更でキー不変**
- 239章: **保存画像の共通の型**（段階2。ランキング13か所・比較2か所。**画面だけの変更でキー不変**）。背景は常に白（複製側の `data-theme` をライトに固定）・上端にブレックスの紺の帯・見出し中央揃え・余白32px・幅は種類ごとに固定・3倍。
  フッターは左「データの基準日：YYYY/MM/DD時点」（`src/lib/dataBaseDate.ts`。表の試合区分で終わった試合の最新日。歴代は最新シーズン）・右アカウント名。ランキングの保存のとき「写真／ロゴ あり・なし」「上位20名・10名」を選べる（`ExportImageButton`・`RankedList` の `exportTeam`・`exportKeepSub`）。
  大見出しは「{シーズン}シーズン {項目}ランキング」・比較は「A vs B」（`ConditionTitle` は半角スペースでだけ折り返す）。比較の項目名は保存画像で略称の下に日本語名。スマホのPC表記・PC幅での保存は段階3。アシストペア・組み合わせの名前は「・」と空白でだけ折り返す（行数で切らない。`breakAtDot`）。保存画像の注記は長い画面だけ要点に縮める（`.export-hide`＝画面だけ・`.export-only`＝保存画像だけ）。検証は `npm run validate:export-image`
- 240章: **ランキング・比較の画面を保存画像の型にそろえる**（段階2の続き。**画面だけの変更でキー不変**）。画像として保存する範囲は `ExportTarget`（`src/components/ExportTarget.tsx`）で包む（PC幅は `.export-wide`＝保存画像と同じ文字の大きさ・列の幅。表の下に基準日。`BaseDateSpec`＝`exportFormat.ts`）。
  CSS は `.export-wide`（画面と保存画像で共通の型）と `.export-rendering`（画像だけ: 帯・余白・白い背景・アカウント名・幅の固定・注記の要点・写真なし／上位10名）に分け、画面では帯・アカウント名を出さない。
  チームカラーの線は `--team-color` で渡し、ダークは白を混ぜて明るくする。比較のロゴ・写真・所属チーム名は比較ページの画面にも出す。項目名の下の日本語名は比較ページ・チーム詳細・個人詳細の比較タブ（`jaNames`）。保存画像を比べるときは、html2canvas が文字の基準線を画面の文書の高さの端数で丸める点に注意（240-3章）
- 241章: **スマホ幅から保存してもPC表記・PC幅の画像**（保存画像の段階3。**画面だけの変更でキー不変**）。保存の間だけ `useMediaQuery` が広い画面（1280px）の答えを返し（`withForcedViewportWidth`・`useMediaQuery.ts`。画面の描き直しと html2canvas の複製と元に戻すまでを1つの同期処理で行い、広い表記は画面に描かれない）、
  html2canvas の `windowWidth` も 1280px にする（`lib/exportImage.ts`）。iPhone・iPad だけ、canvas の面積の上限（16,777,216）に収まるよう倍率を自動で下げ（`fitExportScale`）、共有シート（`navigator.share`）で「写真に保存」できる。パソコン・Android はダウンロードのまま。
  **`useMediaQuery` の外（`window.innerWidth` など）で画面幅を見る処理を保存の枠の中の部品に足さない**（保存の画像だけ表記が崩れる）。html2canvas を上げるときは、スマホ幅から保存した画像が崩れないかを確かめる（241-2章）
- 242章: **iPhone・iPad の保存は2回押す**（1回目で画像を作り、2回目の「写真に保存」で共有シート。共有の結果は待たない〔iOS では返らないことがあり「出力中...」のまま止まった〕）。
  画像を作る段階（基準日・複製・描画・PNG化）は時間の上限30秒で、超えた・失敗したときは止まった段階つきのエラーを出し、残った html2canvas の iframe を外す（`runWithinDeadline`・`prepareExportImage`）。**画面だけの変更でキー不変**
- 243章: **保存の調べるための記録**。URL に `debug=export` があるときだけ、画面の下に保存の処理の記録（段階・経過時間・端末の判定・寸法と倍率・経路・エラー・終わった理由）を出す（`exportDebugLog.ts`・`ExportDebugPanel.tsx`。ページが読み込み直されても localStorage に残る）。ボタンの文字は段階ごと（「表を複製中…」など）。**画面だけの変更でキー不変**
- 244章: **エラーの文・「写真に保存」の案内は目立たせて画面の中ほどへ寄せる**（ボタンの下の小さな1行が記録の枠の下に隠れていた）。原因を絞る試し方（debug=export と一緒のときだけ。247章で `exp=keepimg` だけを残した）と、写し取った側（html2canvas の iframe）の待ちの様子の記録。**画面だけの変更でキー不変**
- 245章: **保存のときは <img> を写し取らず、写し取ったあと（onclone）で同じ位置に戻す**（iPhone では写し取った iframe の中の <img> が load を引き止め、html2canvas が先へ進まなかった）。戻す <img> には画面の naturalWidth・naturalHeight を持たせ、絵は html2canvas が読み込み直す（描き方は前と同じ）。保存の枠の中の部品の構造を変えるときは、`planImageSlots` の位置のたどり方（html2canvas の写し取りの決まり）に合うかを、保存画像の比較で確かめる。**画面だけの変更でキー不変**
- 246章: **iPhone・iPad の保存は、できた画像を画面いっぱいに出す**（`ExportImagePreview.tsx`。「写真に保存」〔押した処理の中で共有シート〕・「閉じる」・長押しで「"写真"に追加」の案内。長い画像は表示の中でスクロール。閉じても画面は保存前のまま）。パソコン・Android はダウンロードのまま。**画面だけの変更でキー不変**
- 247章: 画像の表示の「写真に保存」「閉じる」と長押しの案内は**画面の下に固定**（画像の範囲と重ならない・下端は最低34px空ける）。試し方は `keepimg` だけ残した。**画面だけの変更でキー不変**
- 248章: ランキング（シーズン成績）の個人・チームで、表示が「平均」のとき**割った試合数**（「6試合」）を**名前の下の行**に添える（個人は「チーム・ポジション・6試合・Rookie」、チームは「7試合」だけ。写真なしの保存画像は名前の横。`RankedList` の `gamesOf`、チームの列の `Column.scalesWithGames`。割合・DD2/TD3・合計・強制ターンオーバーは添えない）。**画面だけの変更でキー不変**
- 249章: ランキング（個人・シーズン成績）の掲載基準に「◯%以上達成可能」のチェック（`ach=1`）。達成可能＝（今の出場試合数＋チームの残り試合数）÷（チームの今までの試合数＋残り試合数）が出場率以上。残り試合数は `playoff-race.json` の `remaining`（終わったシーズンは今の掲載基準と同じ結果）。タイトルの下の行は指定したときだけ「出場率85%以上達成可能」。**画面だけの変更でキー不変**
- 250章: 比較の表は、試投数（FGA・2PA・3PA・FTA・PAINT2A・MID2A）と内訳・構成比（%3PA・PITP%・BENCH PTS・%3P 等）も**多いほうを塗る**（opp は反転）。塗らないのは POSS・PACE・チームの MIN・G（`compareShared.ts` の `COMPARE_NO_HIGHLIGHT`）。**画面だけの変更でキー不変**
- 251章: 順位表の列「**対戦相手の強さ**」（これまでに対戦した相手の今季の勝率を対戦試合数で重み付けした平均と、リーグ内の順位）。結果だけの試合も含む。「直近成績」の「対戦相手の加重平均勝率」（試合時点の勝率の単純平均）とは別の計算。`src/lib/opponentStrength.ts`・`npm run validate:opponent-strength`。**画面だけの変更でキー不変**
- 252章: クラブの複数選択の表示（日程・星取り表・条件別順位表の「対象クラブ」、全選手スタッツの「クラブ」。ボタン・チップ・タイトルの下の行）は、地区のクラブが全部選ばれていれば「東地区」、ほとんどなら「東地区（群馬を除く）」、個別は「東地区、広島」。`summarizeClubSelection`（`divisionGroups.ts`）・`clubSelectionLabels`・`npm run validate:club-selection`。クラブの複数選択を足すときはこの関数を通す。**画面だけの変更でキー不変**
- 253章: **公式データで選手IDか氏名が空の選手の行**（5858の三河 #22・505621の神戸 #1。生データは直さない。集計は選手IDが空の行を数えない〔5858は256章で補って集計にも入れた。505621は行に選手IDがあり、空なのは氏名だけで、個人スタッツに入っている。579章〕）は、試合を読み込む `fetchGame` で仮の名前「#22（氏名不明）」・仮のID（`unknown-…`。`src/lib/unknownPlayer.ts`）を付けて画面に出す（リンク・写真なし）。誰か分かった行は `shared/boxscoreNameFills.ts` の一覧（5858の三河 #22＝セドリック・シモンズ）でその選手として出す（256章の段階1から集計も読む＝保存キーの対象。書き足すと全過去シーズンの作り直しが起きる）。試合詳細などのページは `PageErrorBoundary` で包み、想定外のエラーでもアプリ全体は白くならない。**画面だけの変更でキー不変**
- 277章: **出場していない選手の行に成績が付いている試合**（2016-17 の試合ID 101。DNP の選手9人にPF1。**公式記録の誤りとして記録・生データは直さない・見張りの一覧には入れない**）。players.json の PF が試合ログより1多い原因（集計は出場時間0の行の成績も足す。「出場時間0の行は数えない」への直しは、次に作り直しが起きる作業のときにまとめる候補。273-6章）。`npm run validate:dnp-rows` が、全試合の生データでこの種の行を探す（許可済みの例外は `scripts/validate-dnp-rows.ts` の `ALLOWED`＝この1試合だけ。新しく見つかったら失敗。例外を増やすときは277章に記録）。**画面・保存キーは変えていない**
- 256章: **Q別・前後半の集計の土台**（延長の追加・全チームの表の区間別・On-Court Foreign と Scoring % の絞り込み）。決定（延長はまとめる・分母は延長に出た／あった試合・掲載基準3試合・OC 0〜OC 4）と段階。段階0（個人のシーズン成績Q別を索引〔`src/lib/seasonPeriod.ts`〕に切り替え＋延長、Scoring % の絞り込み）は**キー不変**。キーが変わる変更は段階1の1回のpushにまとめる。検証は `npm run validate:season-period`。段階3の画面（On-Court Foreign の絞り込み・opp・区間と表、Scoring % の区間、チーム詳細のオンザコート別の合計の試合区分・区間・1試合平均。`src/lib/teamForeignCourt.ts`）は256-9章・**キー不変**・`npm run validate:team-foreign-court`
- 257章: **シーズン別の写真・ロゴ**（Codex 作を統合。宇都宮のチーム詳細のヘッダーのロゴと選手表だけ）。対応表 `public/media/catalog/{season}.json`・画像 `public/media/assets/`（`data/` の外なので**登録してもキー不変**）。未登録・失敗は今の写真・ロゴに戻す。対応表を置いていないシーズンは取りに行かない（`vite.config.ts` の `__MEDIA_CATALOG_SEASONS__`・`hasMediaCatalog`）。写真はまだ未登録、登録の道具も未作成。**チーム詳細（`TeamDetailPage.tsx`）は Claude Code の担当**（Codex の保存ガードは採用しない）。**画面だけの変更でキー不変**
- 259章: チーム詳細ラインナップタブの**5人組の表を条件（試合区分・区間・合計／平均）に連動**させる（2020-21以降は出場区間〔team-stints〕から足し直す。2019-20以前は5人組の表だけ合算・試合全体で固定）。「よく使われる」の時間の基準は区間の長さに比例（`lineupMinAvgSeconds`）、試合数は条件に合うチームの試合数の15%。`src/lib/lineupsByCondition.ts`・`npm run validate:lineups-by-condition`。**画面だけの変更でキー不変**
- 260章: クラブレコードの**最多連勝・最多連敗のトップ10**（シーズン内・2連以上・長さごとに1行で「他◯回」・続いている連続は「継続中」。連敗はレギュラーシーズンだけで、進行中のシーズンも対象）。`src/lib/streakRecords.ts`・`StreakRecordCard.tsx`・`npm run validate:streak-records`。シーズン記録のワースト（最少勝利数・最多敗戦数・最低勝率）は、終わったシーズンだけ（`src/lib/regularSeasonComplete.ts`）。**画面だけの変更でキー不変**
- 261章: **順位表の「最多連勝」「最多連敗」の列**と、全チームスタッツのカテゴリタブ**「Streaks」**（601章で順位表の「連勝・連敗」タブへ移した。各チーム・各シーズンの最長の連勝・連敗、期間、ホーム・アウェー別）。クラブレコード・順位表・勝敗表・Streaks は同じ部品（`streakRecords.ts` の `seasonStreakSummary` など）。**結果だけの試合（不戦勝など）も連勝・連敗に数え**、含む連続には注釈。カテゴリタブの名前は保存キーの対象の `categoryLabels.ts` を触らず `streaksTab.ts` に置く。262章: チーム詳細 > チームスタッツのカテゴリタブにも「Streaks」（そのクラブの全シーズンの表と、選んだシーズンの2連以上の連勝・連敗の一覧）。**画面だけの変更でキー不変**
- 263章: チームの %3PM・%2PM の分母を FGM に（3PM÷FGM・2PM÷FGM。%3PA・%2PA は FGA のまま。選手の %3PM〔個人÷チーム全体〕は別の指標）。**画面だけの変更でキー不変**
- 264章: ランキング（個人・シーズン成績）の割合の項目の右隣に**関連スタッツ**（3P% なら 3PM・3PA。PC幅は列、スマホ幅は名前の下の行の末尾。平均／合計に連動）。`src/lib/rankingRelatedStats.ts`・`RankedList` の `related`・`npm run validate:ranking-related`。割合の項目を足すときは対応表（`RELATED_BY_KEY`）も足すか判断する。**画面だけの変更でキー不変**
- 265章: ランキング > チーム > 1試合記録に **Q別・前後半**（URL `q`。項目は共通の一覧・「得失点差」を足す・古い `stat=q1:mostPts` は読み替え・来場者数／逆転／最大のランは区間では選べない・スタッツの条件は区間の値）。チームのピリオド別の索引を結び付ける（`src/lib/teamPeriodGames.ts`）。成功率の最低試投数は区間の長さに合わせて下げる（基準の数は決定待ち）。検証は `npm run validate:team-period-record`。**画面だけの変更でキー不変**
- 266章: 成功率の基準を成功数にそろえる（チームの1試合記録＝FG 11・2P 8・3P 4・FT 15、個人のシーズン＝FG%・2P% は1試合平均の FGM 1.5・2PM 1.0。3P%・FT% は公式の基準のまま。区間は長さに合わせて下げる）。チームの区間のワーストは選べない。**画面だけの変更でキー不変**。267章: 個人の1試合記録（ランキング・選手一覧の記録・キャリアハイ・上位20位のファイル）も成功数基準（FG 5・2P 5・3P 3・FT 8。区間は長さに合わせて下げる。`PLAYER_PCT_MIN_MADE`・`periodMinimum.ts`）。**`shared/playerGameRecords.ts` を変えたのでキーが変わる（全シーズンの作り直し1回）**
- 290章: **Time to Shot**（攻撃の始まりから最初のFGの試投までの秒数）。計算は `shared/timeToShot.ts`（FGの試投だけ・補正しない。372章で 2016-17 から）、導出データは `data/{season}/team-tts.json.gz`（`shared/ttsIndex.ts`・`scripts/aggregate-tts-index.ts`。前後半5分の特別な試合は作らない）、画面は全チームスタッツとチーム詳細の「Time to Shot」タブ（`src/lib/teamTts.ts`・`src/components/TtsTable.tsx`）。表の見出しは英語の略称（TTS・1st Shot・After Score…）、日本語名はホバー・表の下の一覧・用語集。検証は `validate:tts-index`・`validate:tts-table`・`validate:time-to-shot`。290-4章: 旧形式のチームリバウンドの番号（18＝OREB・19＝DREB）を `buildPossessionStartEvents` で読み替えた
- 480章: **Time to Shot の見直し**（保存キーが変わる）。フリースローをもらうまでの時間（To FT。攻撃の始まり〔TTSと同じ起点〕から、FTにつながったファウルの記録時刻まで。ショットクロックが戻っても数え直さない。シュートファウル／ボーナスの候補〔印なし・FT2本・チーム5個目以降〕／うちアンドワン〔TTSにも入る〕。重なり・当てはまらないものは件数だけ。`shared/timeToShot.ts` の `fts`、`team-tts` の `区間.ft.*` の列）、表の秒／%の切り替え・本数の列・内訳の開閉（`src/lib/ttsView.ts`。URL `ttsu`・`ttso`）、選手の Time to Shot（`player-tts.json.gz`・`shared/playerTts.ts`、画面は `src/lib/playerTts.ts`。シュートを打った選手に結び付ける。全選手スタッツの並べ替えと順位は FGA の1試合平均 1.0以上だけ。シーズン全体の値だけ）、チーム詳細のシチュエーション別成績の +/- は得失点差で小数第2位。検証は `validate:tts-index`・`validate:time-to-shot`
- 481章: **攻撃時間**（保存キーが変わる）。1回の攻撃＝Time to Shot と同じ起点から相手にボールが移るまで（ORで続いた区間はつなげる・ファウル／タイムアウトで区切らない。終わり＝得点・相手のDR・TO・ピリオドの終わり、分からないものは件数だけ）。`shared/timeToShot.ts` の `possessions`、`team-tts` の `区間.pos.*` の列。表は Poss Time と ▸ の内訳（With OR／No OR・OR/Poss・Scoring Poss。`ttso=poss`）。色は長い（多い）＝緑。個人には出さない
- 293章: **B.ONE 2026-27 の導入の push A**（収集・自動更新・ロゴと色。**キー不変**）。`update-stats.yml` は B.ONE の判定（`check_one`）・日程・ボックススコアを**B.PREMIER の取得のあと**に `continue-on-error`・`timeout-minutes` 付きで行い、失敗は「Fail if B.ONE …」で別に通知する（`proceed` の `run`・`premier`・`one`）。約束は `npm run validate:update-workflow`。今季 B.ONE の元データは `data/2026-27/one/`。新しいリーグ・シーズンをまとめて取るときは「日程のフル収集 → ボックススコア → `--recent 14 --verify-upcoming 14`」の順（逆だと7日を過ぎた試合が結果だけの試合と判定される。293-4章）。ロゴ・色は B.ONE の25クラブ分（色は B.PREMIER に在籍したことの無い21クラブだけ）。略称・名簿・集計の B.ONE 対応は push B（キーが変わる）。検証は `npm run validate:one-league-data`
- 295章: **B.ONE 2026-27 の導入の push B**（**キーが変わる**）。作成の入口はシーズンごとに B.PREMIER のあと B.ONE を同じ手順で作る（`--category one`。**今のシーズンの B.ONE の失敗は B.PREMIER を止めず、デプロイが公開のあとに通知**）。規程は `postseasonFormat(season, category)`（B.ONE は各地区上位2＋WC6）・`season-rules` の `league`（`seasonRuleFor`。B.ONE は上限3人）。名簿は51クラブを巡回し、今の名簿の行に `league`（**片方のリーグの取得の失敗で、もう片方の名簿を消さない**。`validate:roster-leagues`）。**登録区分の分割**（388章で全シーズンに広げた）: シーズン・リーグごとの記録 `data/{season}/registrations.json`（記録済みは書き換えない・途中の変更は日付付き。2026-27 以降は `scripts/record-registrations.ts`、旧B1 の 2016-17〜2025-26 は388章の台帳から作る区分表）、区分を決めるのは `shared/registration.ts` の `makeClassifier` の1か所、索引の行の `rows.cls`。見做し日本人は日本人（`deemedJapanese`）。検証は `validate:registrations`・`validate:one-league-data`
- 296章: **図解タブ**（`#/figures`。チーム／選手 → 図ごとのタブ。**画面だけの変更でキー不変**）。図を足すときは `src/figures/` に部品を1つ作り、`src/figures/catalog.ts` の `FIGURES` に1行足す（`id` は公開後に変えない）。年齢分布（`figure=age`。索引だけを読む。2026-27 以降は行ごとの区分 `rows.cls` を優先）と ORtg × DRtg（`figure=ratings`。全チームスタッツと同じ集計と式）。出場試合率の部品・判定は全選手スタッツと共用（`GamesPlayedRatioSlider`・`gamesPlayedRatio.ts`）。段階2でリーグを切り替えるときの要件は296-4章。検証は `npm run validate:figures`
- 297章: **B.ONE の段階2（画面）**。ヘッダーの「B.PREMIER／B.ONE」（URL `league=one`。書かなければ B.PREMIER。`src/lib/league.ts`）、B.ONE で見られるページの一覧（`src/lib/leagueAvailability.ts`。まだのページは `LeagueGate` が理由を出す）。**読み込み（`data.ts` の fetch〜・`load〜`）には `league` を渡し、使い回しの鍵は `leagueCacheKey`、地区の並びは `divisionOrder(league)`、規則は `seasonRuleFor(…, league)`、リンクは `SeasonLink`**（通し忘れは `npm run validate:league-wiring`。B.ONE で見られるページからたどれるファイルにあれば失敗）。保存画像の見出しは2行（1行目「B.PREMIER 2026-27シーズン」）・ファイル名の先頭にリーグ名（`exportHeading.ts`。範囲で始まらない見出しは `exportScope`）。`league` という名前を別の意味で使わない。残りの push（push 2: 順位表・図解・チーム・選手／push 3: 登録区分5択＋現役）の内容は297-4・297-5章。**画面だけの変更でキー不変**（キー対象のファイルは読むだけ）
- 298章: **B.ONE の段階2の push 3（登録区分5択＋現役）**。選択肢・試合ごとの区分・途中の変更の足し直し（`registrationScope.ts`・`indexClassScope.ts`）・チームの区分別の6つの箱（`teamClassSplit.ts`）・試合詳細の4区分・通算記録の分けた区分（`shared/careerTopSplit.ts`。2026-27 以降の試合だけ）・現役（両リーグの今季名簿）。**画面だけの変更でキー不変**
- 342章: **個人詳細の試合ログでシーズンを切り替えると読み込まれない問題の修正**（切り替え直後に前のシーズンの試合の一覧でボックススコアを取りに行って全部失敗し、取り直されなかった）。`useJsonData(…, deps, { discardStale: true })`（条件が変わった直後は前の結果を返さない）を、選手・シーズン・リーグごとの読み込みに付ける。非同期の読み込みは「取得済みの印」でなく、条件が変わったら結果を捨てる。検証は `npm run validate:gamelog-season-switch`。**画面だけの変更でキー不変**
- 271章: 順位表の **「年間スケジュール」タブ**（`tab=annual`。`src/components/AnnualSchedule.tsx`・`src/lib/annualSchedule.ts`・`shared/annualSchedule.ts`）。大会日程は `data/annual-calendar.json`（元データ・保存キー対象外）。EASL は深夜ジョブが自動更新（`scripts/scrape-annual-schedule.ts`、失敗時は前回を保持して最後に失敗通知）、**天皇杯・オールスターは手で更新**（手順は271-7章）。`scripts/lib/dataLayout.ts` に登録したため導入時のデプロイで全シーズンの作り直しが1回。検証は `npm run validate:annual-schedule`。382章: 日程タブにも EASL の試合（「大会」の絞り込み・試合ページは EASL 公式を新しいタブで開く）・海外クラブのロゴ（`data/logos/easl/`・台帳 `sources.json`）。EASL の試合は日程タブと年間スケジュールだけで読み、成績・順位・ランキング・図解には入れない。**画面だけの変更でキー不変**
- 274章: チーム詳細 > チームスタッツ > **シーズン別成績に Q別・前後半**（Traditional・Advanced・Misc・Scoring・On-Court Foreign・Scoring %。区間を選んだときだけ全在籍シーズンの索引を読む。`src/lib/teamSeasonPeriod.ts`）。**BSR＝相手のBLK・EFF は索引から出せる**ので、シチュエーション別成績の「-」も埋めた（`teamPeriodEffTotal`）。検証は `npm run validate:team-season-period`。**画面だけの変更でキー不変**
- 275章: **手入力のボックススコア**（`meta.source` が `manual:` の試合。2017-18 の1810だけ。公式に無い試合を basketballnavi の試合合計で補う。ピリオド別の行・PBP・Summaries が無いので、`periodIndexBuild.ts` は区間の値を持たず、`validate-period-index`・`validate-game-index` は `scripts/lib/manualBoxscores.ts` の一覧で除く。試合詳細に注記。保存キーが変わる）。**ピリオド別の行が無い試合はチームの区間の値がすべて -1**（Q別の画面から外れる。Periods タブは試合ログのクォーター別得点なので入る）。Forced TOV の分類は `shared/forcedTurnover.ts`。チームの索引に OFF FOUL・CHARGE（`TEAM_PERIOD_FOUL_COLUMNS`。古い索引は「-」）。PBP由来の平均・在コート系・ラインナップの時間が1810の分だけ薄まる件は「在コート基準の再集計」と一緒に扱う
- 279章: **保存画像と画面の長い名前**。選手名の折り返す位置は596章で名前ごとに1か所に変えた。入らないときは縮小（PC・保存12px／スマホ10pxまで）。チーム名は地名とクラブ名の間（語順は維持）。`NameText.tsx`・`src/lib/nameLayout.ts`、文字列を渡すランキングも共通の型を通し、保存の複製側で再計測。**画面だけ・キー不変**
- 281章: 比較ページ（個人比較）の**選手の選択肢はチームごと（東→西、各地区は順位表の順）・出場時間順**に並べる（`src/lib/playerPickerOrder.ts` の1か所。移籍した選手は出場したチームそれぞれの下。試合区分に連動。選手を選ぶ一覧を足すときはこれを通す）。検証は `npm run validate:player-picker-order`。**画面だけの変更でキー不変**
- 289章: **出場時間0（DNP）の行は成績をシーズン合計に数えない**（+/- が0でない行だけ plusMinus と teamNetSum に足す・gamesPlayed には足さない・2016-17 の試合101は全部数えない。1試合平均が13人で0.1〜0.5ずれるのは許容）と、**在コート復元は同じ秒・同じチームの交代を記録順に1件ずつ処理**（変わる試合116）。`validate:oncourt` は全シーズン（MIN・スティント時間・純得失点。+/- は2023-24以降だけ）。**保存キーが変わる（allKey `4468046b87705fdee68f12202945e534`）**。候補（未対応）: 2022-23 の公式 +/- との食い違い226試合、2016-17〜2019-20 のチームリバウンドの番号が逆（18＝OREB・19＝DREB。372章で読み替えて対応済み）
- 299章: 試合詳細のシューティングの内訳集計・アドバンスドのチーム行の OR%（個人は「-」）・全選手スタッツ Traditional の DD2/TD3・全チームスタッツ Forced TOV の視点（自チーム＝奪った／opp＝記録した／+/-）。**画面だけの変更でキー不変**。二桁得点の試合数（PTS10）と Shooting の opp・+/- は保存キーが変わるので、在コート基準の再集計と同じ作り直しにまとめる（299-5章）
- 300章: 試合詳細ボックススコア（アドバンスド）の**個人 OR%**（2020-21以降・B.ONE。分母＝本人が出場中の自チーム OR＋出場中の相手 DR を在コートの復元の区間から足す。出せない試合・チームは「-」と理由。判定はチームごと。`src/lib/gameOrPct.ts`）と、内訳集計の **%OR**（チームORに占める割合。個人の OR% とは別項目。1810は「-」）。旧形式の個人 OR% は在コート基準の再集計にまとめる。検証は `npm run validate:game-orpct`（`-- --all` で全試合の走査）。**画面だけの変更でキー不変**
- 302章: （325章で「地区間の対戦数」に置き換え）図解タブ（チーム）「年間1試合の対戦」（`figure=one-game`。B.PREMIER 2026-27 の他地区と年間1試合の26組。対戦表＋チーム別一覧。条件を満たさないときは「日程を確認中」。B.ONE・過去シーズンは対象外。`src/lib/oneGameMatchups.ts`・`npm run validate:one-game-matchups`）。**画面だけの変更でキー不変**
- 305章: **帰化とアジア特別枠を「帰化・アジア特別枠」にまとめて表示**（試合詳細の円グラフ〔内訳集計の行は全シーズン2行のまま〕・チーム詳細の登録区分別の行と円グラフ・比較のPTS。名前は `statNames.ts` の `NATURALIZED_ASIA_LABEL`、足してから計算。絞り込みの5択・個人詳細の登録区分は分けたまま）と、全チームスタッツ Forced TOV の平均（分母は出場試合数）。**画面だけの変更でキー不変**
- 306章: **小数第2位の表示（サイト全体）**。小数がつく数字（平均・率・レーティング・PPS など）は2桁（「2.00」「50.00%」）。合計・試合数・時間（分:秒）・勝率（.750）は変えない。書式は `format.ts` の既定（2桁）・`countDigits`・`formatAstToRatio` で、**新しく小数を出すときは桁を書かずに既定を使う**（掲載基準のスライダーなど設定値は1桁のまま）。表示の値で順位を決める場所は2桁で順位が分かれる。表の見出しは大文字にしない（ORtg・eFG% を statNames.ts の表記のまま）。全選手スタッツ Advanced（条件なし）の個人 DRtg（`players.json` の `advanced.individualDrtg`）・NetRtg（丸める前の ORtg − DRtg）、値の無い行は並べ替えで常に最後（`SortableTable` の NaN）。検証は `validate:individual-drtg`。**保存キーが変わる**
- 307章: 個人詳細「誰へのアシストが多いか」の割合は**アシストした側**（本人のアシスト合計に占める割合。1回のアシスト＝1回、FT が2本入っても1回、相手不明は分母に残して最後の行、PBP の無い試合は分子・分母とも外す）。処理は `src/lib/assistDistribution.ts`（画面だけ。`shared/assistedScoring.ts` のたどり方と同じに保つ）。成功の数の列は「アシスト経由成功数」。検証は `npm run validate:assist-distribution`。**画面だけの変更でキー不変**
- 309章: チーム詳細 > ラインナップ > オンザコート別の**合計の行に ORtg・DRtg・NetRtg**（得点・失点と攻撃回数を足してから割る。割合は空欄のまま）。5人組の出場区間の攻撃回数なので、全チームスタッツの値（推定式）とは少しずれる。**画面だけの変更でキー不変**
- 310章: チーム詳細の**「Q別」タブ**（`チームスタッツ` の隣。行＝1Q〜4Q・前半・後半・延長。上の表＝得点・失点・得失点・ORtg・DRtg・NetRtg、下の表＝チームスタッツと同じ Traditional・Advanced・Misc・Scoring。試合種別・平均／合計。値はチームスタッツタブの区間と同じ集計〔`teamSeasonPeriod.ts`〕・レーティングは足してから割る・延長は延長のあった試合で割る）。`src/components/TeamQuarterTab.tsx`・`src/lib/teamQuarterSplit.ts`・`npm run validate:team-quarter`。**画面だけの変更でキー不変**
- 312章: ランキング（チーム・シーズン成績）の名前の下は、すべての項目で**「◯試合（◯勝◯敗）」**（値の計算に使った試合と同じ試合。Shooting・Forced TOV はスポーツナビの記録がある試合、2P内訳は「内訳対象 x/y試合（…）」、区間はその区間の値がある試合。結果だけの試合は入れない。`RankedList` の `recordTextOf`・`src/lib/teamRankingRecord.ts`。`npm run validate:team-ranking-record`）。**画面だけの変更でキー不変**
- 313章: ランキング（チーム・シーズン成績）の自チーム視点に**「失点」（opp PTS）**を足した（Traditional の PTS の右。値は opp 視点の PTS と同じ・少ないほうが上位。opp・+/- 視点には出さない。`buildOppPtsColumn`）。**画面だけの変更でキー不変**
- 314章: 地区・クラブの選び方を日程の「対象クラブ」にそろえた（ランキングの地区・図解の地区は複数選択 `divisionMultiAxis`、1試合記録の対戦相手に「◯地区を選択」、図解の年間1試合はクラブの複数選択）。`dv`・`div` はカンマ区切りで、古い1つの形も読める。対戦地区の選択肢・「対◯地区」の行は `opponentDivisionChoices`（シーズン・リーグの地区の数に合わせる）。比較・対戦成績の相手は1つ選びのまま。検証は `npm run validate:division-select`。**画面だけの変更でキー不変**
- 315章: チーム詳細の md「詳しい版」の段階1（`AiDetailedPanel.tsx`・`src/lib/aiExportScope.ts`・`aiDetailedExport.ts`・`aiDetailedExportLoad.ts`。ターム＝1シーズン・直近5試合、対戦相手＝全チーム／勝率6割以上〔直近5試合は絞ってから5試合〕、時間帯は `TimeSlice`。短い版は変えない）。選手の ORtg・DRtg・NetRtg・USG% は選手スタッツタブと同じ（全選手スタッツはチーム全試合で割るので違う）。検証は `npm run validate:ai-export-detailed`。**画面だけの変更でキー不変**
- 316章: md「詳しい版」の読み違え対策。「自チーム外国籍人数」＝その試合で最も長い時間コートにいた外国籍・帰化・アジアの同時人数（改名し、試合ごとの人数別の時間の表を添えた）、1POS差・試合中の点差・対戦相手の強さの項目名に意味を足し、「数字の書き方」に用語の一覧。POSS は公式の攻撃回数がある試合はそれ、ない試合は推定式（2022-23以降はほぼ全試合が公式）。**画面だけの変更でキー不変**
- 317章: md「詳しい版」の段階2。3ターム・前半戦後半戦（`aiExportScope.ts`）、オンザコート別・Time to Shot・Streaks（境目で切れた連続は別の列に書く）、チーム情報のリーグ順位とリーグ平均（`aiDetailedLeague.ts`・ランキングと同じ列の定義と向き・全チームの試合記録を読む）、選手情報のプロフィール（`registrationLabel.ts` を個人詳細から切り出し）。画面だけの変更でキー不変（allKey 51f5d32f…）。検証は `validate:ai-export-detailed`。
- 318章: md「詳しい版」の段階3。Shooting・Forced TOV（記録がある試合だけで数え、記録がある試合の数を書く。`aiDetailedYahoo.ts`。1シーズン・全チームの Forced TOV だけ teams.json の値）、選手の Shooting、B.ONE 対応（リーグを通す・短い版は不可・3ターム不可・記録が無い表は理由つきで省く）、記録の読み込みの進み具合と中止。画面だけの変更でキー不変（allKey 51f5d32f…）。重い条件はスマホで約26秒。
- 319章: md「詳しい版」の段階4。時間帯「前半・後半も含める」（前半＝1Q・2Q、後半＝3Q・4Q。チーム＝Traditional〜Scoring・Shooting・Forced TOV・オンザコート別・Time to Shot、選手＝Traditional〜Scoring・Shooting。順位・リーグ平均は試合全体の列だけ。前半・後半の Shooting・Forced TOV は自チームの記録だけ読む。`aiDetailedYahoo.ts`）、B.ONE は前半・後半不可、10万字超は時間帯で2ファイル（`SPLIT_LIMIT_CHARACTERS`）。画面だけの変更でキー不変（allKey 51f5d32f…）。
- 321章: 図解（個人）**USG% × PPP**（`figure=usg-ppp`。初期値は平均得点15点以上・出場率85%以上、軸の基本は USG% 10〜40・PPP 0.75〜1.50、移籍した選手は合算で1人1点、平均線は表示中の選手の単純平均。`src/figures/UsgPppFigure.tsx`・`src/lib/figureUsgPpp.ts`・`npm run validate:usg-ppp`）。一覧の列は「選手／チーム」（トップスコアラーもそろえた）。**画面だけの変更でキー不変**
- 322章: 図解（チーム）**勝率と登録区分別の得失点**（`figure=winpct-class`。縦軸＝勝率、横軸＝区分（外国籍・帰化・アジア／日本人／外国籍のみ〔2026-27以降〕）×（得点・失点・得失点差）の1試合平均。傾向線・r・平均線は**表示しているチームで計算**。`src/figures/WinPctScatterFigure.tsx`・`src/lib/figureWinPct.ts`・`npm run validate:winpct-scatter`）。**画面だけの変更でキー不変**
- 323章: 図解（チーム）**Four Factors とレーティングの色分け表**（`figure=four-factors`。NetRtg・ORtg・DRtg・オフェンス／ディフェンス（相手）の eFG%・TOV%・OR%・FTR。値は全チームスタッツの Advanced 列そのまま。色は表示しているチームの中のパーセンタイルで5段階〔少ないほうが良い列は逆向き。地区で絞ったら絞った中で決め直す〕。`src/lib/figureFourFactors.ts`。検証は `npm run validate:four-factors`。**画面だけの変更でキー不変**）
- 325章: 図解の見た目の統一（主タブ・保存ボタンは右端に固定・一覧は `SortableTable`・掲載基準は `eligibilityAxis.tsx`・説明文は用語集 `GlossaryFigures.tsx` へ）と、**「地区間の対戦数」**（`figure=division-matchups`。全シーズン・両リーグ。ふつうの対戦数＝いちばん多い対戦数〔同数は小さいほう〕、少ないマスは青・多いマスは橙。`src/lib/divisionMatchups.ts`・`npm run validate:one-game-matchups`）。年齢分布は ●日本人 ◆外国籍 ▲帰化・アジア特別枠。**画面だけの変更でキー不変**
- 326章: 保守とランキング・順位表のまとめ（継続／移籍・合計の試合数・PPP・相手の見出し・「36勝まで」列〔`playoffWinLine.ts`〕・プレーオフ圏内ボタン〔`playoffZone.ts`〕・3点差以内／6点差以内・全選手スタッツのシーズン切替の不具合）。**画面だけの変更でキー不変**
- 327章: 順位表「36勝まで」の列を「対戦相手の強さ」の右へ移動。**画面だけの変更でキー不変**
- 328章: 個人詳細の**「Q別」タブ**（行＝1Q〜4Q・前半・後半・延長、Traditional〜Scoring、試合種別・平均／合計、シーズンはページのもの。移籍した選手は区間ごとにチーム別の行＋複数チームの合計行。`src/components/PlayerQuarterTab.tsx`・`src/lib/playerQuarterSplit.ts`）と、シーズン別成績 Traditional の G の右の**「勝敗」「勝率」**（本人が出場した試合のチームの勝敗。区間を選ぶと G と同じ試合）。検証は `npm run validate:player-quarter`。**画面だけの変更でキー不変**
- 329章: 図解に3つ（のちに強調するクラブ・値で絞るベン図・チームの視点 opp／+/-・得点×アシストの下限を追加。強調は `hcl`・`highlightClubs.ts`）: **ベン図（旧名「上位チームのベン図」）**（`figure=team-venn`。3つの円の項目はランキングと同じ列・上位5/8/10・境目が同じ表示値なら全部入れる・`src/lib/figureVenn.ts`・`figureVennItems.ts`・`npm run validate:figure-venn`）、**シュート% × 試投数**（チーム `team-shooting`・選手 `player-shooting`。試投数の下限は1試合平均で判定・`figureShooting.ts`・`figureAxis.ts`）、**得点 × アシスト**（選手 `pts-ast`）。検証は `npm run validate:figure-shooting`。**画面だけの変更でキー不変**
- 333章: **作り直しのまとめ**（保存キーが変わる。allKey `761a8dada285e1a2838c1fd2c46cb239`）。**ポイントクリエイト（PC）**＝PTS＋本人のアシストから生まれた得点（`assistPointsByAssister`。アシストした側。FT は成功本数すべて。試合ログの `assistPoints`・索引の列 `assistPoints`・1試合記録 `pc`。プレーバイプレーの無い試合〔1810〕は数えず0にしない。表に対象試合数の列は出さず、ランキングの名前の下の試合数だけ PC の対象試合数）。
  **試合ごとの Forced TOV**（`TeamGameLog.forcedTurnovers`・`turnoversCommitted`。試合全体だけ。対戦相手別・md のチーム情報は試合ログの値を足し、全チームの記録を読まない）。
  **USG%・PPP・DRtg の分母**は、本人が出場した試合だけの、その試合の所属チームの合計（`shared/playedTeamTotals.ts`・players.json の `playedTeamTotals`。移籍の特別扱いなし。PER は216章のまま）。検証は `validate:points-created`・`validate:forced-turnover-logs`・`validate:individual-drtg`・`validate:usg-ppp`
- 334章: **個人の PPP ＝ PTS ÷ (FGA + 0.44×FTA + TOV)**（`playerPpp`・画面は `src/lib/pppColumn.ts`。分母0は値なし）。個人 ORtg はそのまま `advanced.individualOrtg` に残す（`advanced.ppp` はもう ORtg ÷ 100 ではない）。選手のベン図に詳細フィルター（`sc`・`sm`）。**保存キーが変わる**（allKey `4dcec1e91599df073f981c44d8b45580`）。検証は `validate:player-ppp`
- 335章: **個人詳細・Q別・対戦相手別・比較・md（詳しい版）の Advanced に PPP を足した**（ORtg の右。全選手スタッツと同じ並び。`seasonBoxColumnsWithFtrPpp`・`seasonBoxColumnsWithPpp`＝`src/lib/pppColumn.ts`。合計から `playerPpp`・分母0は「-」）。**画面だけでキー不変**。個人の表に Advanced の列を足すときはこの2つを通す
- 336章: チーム詳細の選手スタッツ表（Q別・条件の絞り込み込み）の Advanced にも PPP を足した（335章と同じ。画面だけでキー不変）
- 337章: **数値・時間を手で入れる欄は共通の部品 `NumberTextInput`**（`src/components/NumberTextInput.tsx`。入力中は打った文字のまま・確定〔離れる・Enter・欄ごと閉じる〕で読んで親〔URL〕へ渡す・日本語キーボードの変換中は書き換えない。読み方は `src/lib/numberTextInput.ts`）。**1文字ごとに `useUrlState` へ渡して書き戻す欄を作らない**（URL が遅れて届く間に欄が古い値へ戻り、スマホの日本語キーボードで文字が重なる）。検証は `npm run validate:number-input`、スマホ画面で打つ確認は `node scripts/check-mobile-input.mjs <URL> both`（手で実行）。**画面だけの変更でキー不変**
- 339章: **小さな直し4つ（画面だけ・キー不変）**。Advanced の **PPP は FTR と PPS の間**（`withPppColumn`。全選手スタッツにも列を足した）、**Forced TOV は試合ごとの値の合計**で期間・相手・会場などの条件に連動（`teamTurnoverScoped.ts`。区間・登録区分は不可。`validate:team-turnover-scoped`）、試合詳細のボックススコアと個人詳細の試合ログに **PC・PPP**（`BoxscoreTable.tsx` の `withPcColumn`・`withPppBoxColumn`。`validate:game-pc-ppp`）、スタッツの条件に負の値になりうる項目だけ **「−」ボタン**（`StatConditionItem.signed`）
- 340章: **B.ONE のランキング 段階1**（2026-27 の個人・チームのシーズン成績と1試合記録〔シーズン〕。**画面だけ・キー不変**）。読み込み・条件・キャッシュ・保存状態をリーグ別にし（区画に `key={league-season}`）、Shooting・Forced TOV・Career・ルーキー・前季比較・通算・歴代・ほかの種類は理由つきで選べない（`leagueAvailability.ts` の `ONE_RANKING_*`）。「達成可能」は日程が60試合そろうまで B.ONE では出さない（`achievableSupport.ts`）。検証は `validate:one-ranking`（元の試合から数え直し・条件なしと条件付きの一致）と `validate:league-wiring` の9章。B.ONE の日程不足9クラブは公式がまだ出していない分（手元は公式と738件で一致）
- 341章: **B.ONE のランキング 段階2-A**（個人の勝負所・アシストペア・達成記録・On/Off。シーズンだけ。**画面だけ・キー不変**）。範囲は B.ONE では固定（通算・歴代は理由つきで選べない）、達成記録の連続は今季の中だけ（`ONE_SEASON_ONLY_ROSTERS`）。検証は `validate:one-ranking` の6章（元の試合から数え直し）と `validate:league-wiring` の9章
- 343章: **B.ONE 段階2-B**（比較ページ・チーム詳細／選手詳細の「比較」タブ・全チームスタッツの Q別・前後半。**画面だけ・キー不変**）。比較は同じリーグの中どうしだけ（シーズンの選択肢と URL のスロットをリーグの範囲に絞る。`useSeasonKeyedData` の鍵にリーグ）。検証は `validate:one-ranking` の7章と `validate:league-wiring` の10章
- 344章: **登録区分とQ別・前後半・延長の併用**（全チームスタッツとチーム詳細のシーズン別成績の ▸。選手のピリオド別の行を区分ごとに足す `ClassSplitSource.atom`。`sumClassTotals` の `period`。出せない列は試合全体のときと同じ）と、チーム詳細のチーム名の折り返し（`ResponsiveTeamName` の `nowrap`）。検証は `npm run validate:team-class-period`。**画面だけの変更でキー不変**
- 345章: 図解（選手）5つの図に**「表示するクラブ」と詳細フィルター**（`usePlayerFigureFilter`・`src/lib/figurePlayerFilter.ts`。地区の絞り込み `dv` は表示するクラブに読み替え。トップスコアラーは絞った選手の中から各チーム3人）。検証は `npm run validate:player-figure-filter`。**画面だけの変更でキー不変**
- 346章: **連戦（GAME1・GAME2…）は「同じ相手と中1日以内」**（相手が違う試合や中2日以上空いた試合は続けない。3試合以上続けば GAME3…、GAME3以降は当てはまる試合があるときだけ行・ボタンを出す。`buildBackToBackStatus`・`backToBackGameLabels`）。検証は `npm run validate:back-to-back`。**画面だけの変更でキー不変**
- 347章: 条件別勝敗に**試合割合**の列（その条件の試合数÷表の対象の試合数。チーム詳細は勝率の右、条件別順位表は連勝/連敗と残り試合数の間。書き方はサイト全体の小数第2位「21.43%」）。**画面だけの変更でキー不変**
- 348章: 図解（チーム）の**自由な散布図**（`figure=team-shooting`〔IDは変えない〕。縦軸・横軸それぞれで項目〔全チームスタッツの列。Shooting・Forced TOV を含む〕と視点〔自チーム／opp／+/-〕。URL `fx`・`fy`・`fxv`・`fyv`、以前の `shx`・`shy`・`v` も読む。目盛りと単位は項目から自動。`src/lib/figureTeamFree.ts`）と、**図の設定の保存**（チーム・選手のすべての図。localStorage `bleague-stats:figure-presets`・URL の条件と同じ中身・保存できない環境ではボタンを押せなくする。`src/lib/figurePresets.ts`・`FigurePresets.tsx`）。検証は `npm run validate:figure-team-free`。**画面だけの変更でキー不変**
- 349章: 図解（選手）の詳細フィルターに、プロフィール（年齢・身長・体重）・キャリア・シューティング・ポジションを足した（ランキングと同じ定義。`playerVennConditionDefs`・`usePlayerFigureFilter`。B.ONE はシューティング・キャリア不可）。**画面だけの変更でキー不変**
- 350章: 図解（選手）の**散布図**（`figure=player-scatter`。x・y を自由に選ぶ。項目はランキング（個人）の項目。URL `px`・`py`。`src/lib/figurePlayerFree.ts`）。チームの「自由な散布図」は「散布図」に改名（ID `team-shooting` は不変）。以前の選手の3つの図（得点×アシスト・USG%×PPP・シュート%×試投数）は図の一覧から消え、古い URL・保存した設定の読み替え（`figurePlayerLegacy.ts`）で開く。3つの設定は351章で「保存した設定」に1回だけ入れる形にした。詳細フィルターに DD2・TD3・PTS10。検証は `npm run validate:figure-player-free`。**画面だけの変更でキー不変**
- 351章: 選手の散布図の「用意された設定」の欄を消し、3つ（得点×アシスト・USG%×PPP・シュート%×試投数）を図の設定の保存（348章）の「保存した設定」に、**ブラウザごとに1回だけ**入れる（`seedInitialPresets`〔`figurePresets.ts`〕を `src/main.tsx` で呼ぶ。記録は localStorage `bleague-stats:figure-presets-seeded`。同じ中身がすでにあれば入れない・削除しても戻さない・保存できない環境では何もしない）。古い URL の読み替えは残す。検証は `validate:figure-player-free`。**画面だけの変更でキー不変**
- 352章・353章: **On-Court Foreign のまとめ**。全チームスタッツと個人詳細（新タブ「On-Court Foreign」）に「対象の試合」（すべて／**on4 が可能だった試合だけ**＝ベンチ入り〔出場しなかった選手を含む〕に外国籍3名以上＋帰化・アジア特別枠1名以上。B.PREMIER 2026-27 だけ）、個人の人数別の本人の成績（`PlayerForeignTab.tsx`・`playerForeignCourt.ts`）、画像保存（ダークの画面でもグラフの文字が白く抜けないよう、写し取る間だけ `data-theme` をライトにする）。**on4 の判定は353章で導出データにした**（`shared/on4Possible.ts` → `TeamGameLog.on4Possible`〔2026-27 の B.PREMIER だけ〕。画面は `src/lib/on4Core.ts` で試合ログを読むだけ。保存キーが変わった）。検証は `npm run validate:on4-games`
- 355章: **読み込みを速くする その2 の段階1（ランキング）**。個人のシーズン成績は条件なしならチームの試合ログ26件を読まない（`teamLogsNeeded`）。1試合記録（歴代）は、公開用のビルド（`vite.config.ts` の `league-record-parts`）が `dist/data/parts/` に書く表ごとの小さなファイルだけを読み、無い・読めないときは元のファイルから取り出す（`fetchLeaguePlayerGameRecordTable`・`fetchLeagueTeamRecordTable`、置き場所は `src/lib/leagueRecordParts.ts`。`data/` には書かないのでキー・仕分けに関係しない）。**画面だけの変更でキー不変**
- 356章: **ページごとにプログラムを分けた**（`src/App.tsx` の `lazyPage`〔`src/lib/lazyPage.ts`〕。読み込み中は「読み込み中...」、失敗は1回読み直してから `PageErrorBoundary`）。比較の表は `src/components/ComparisonTable.tsx`（ページからページを読まない）。**ページや部品に CSS を足すときは `src/main.tsx` で `index.css` より前にも読む**（分けると CSS の並びが変わり、同じ強さの指定の勝ち負けが逆になる。図ごとの CSS は不要）。決まりの確認は `npm run validate:page-split`。**画面だけの変更でキー不変**
- 361章: 図解**「シュート成功率の一覧」**（選手 `figure=shoot-table-player`・チーム `shoot-table-team`。得点の多い選手〔得点が◯以上／上位◯人〕・全チームの PTS・失点・ORtg・DRtg・NetRtg・eFG%・TS%・3P%・MID2%・PAINT2% を、成功率だけ上位ほど緑・下位ほど赤で塗る。**色の基準は表示している人の中ではなく、掲載基準を満たした全員の中でのパーセンタイル**〔絞っても色が変わらない〕。リムはサイトの区分に無いので入れていない。`src/lib/figureShootTable.ts`・`figureShootTableData.ts`・`npm run validate:shoot-table`）。**画面だけの変更でキー不変**
- 362章: **Self2M・Self3M・SelfFTM（アシストが付かなかった成功数）と割合**（AST2M などと同じ場所に同じ並びで。全チームスタッツの Scoring % は帯グラフ〔`AssistSelfChart.tsx`〕。1810 は除く。選手の列は `src/lib/playerSelfColumns.ts` が `src/main.tsx` から差し込むので、選手の Scoring の列を使う検証は読み込む）、**最大リード・最大ラン**（Misc の AVG/MAX LEAD・RUN、日程結果・日程の添え書き。保存済みの試合ログ・索引から読む）、条件別順位表の**対同地区・対他地区**、**ロゴなし保存画像のチーム名の塗り**。**画面だけの変更でキー不変**。検証は `validate:self-scoring`・`validate:game-flow-totals`・`validate:conditional-division`
- 363章: 361章の直し。**図の名前は「シュート成功率」**（URL の識別名は変えない）・FT% 列・チームの**視点（`tsv`＝自チーム／相手／差。列の数は同じで見出しと値が変わる。色は自チーム・差＝高いほど緑、相手＝低いほど緑）**・選手の名前は1行「名前（略称）」（略称は表示中の範囲で最後に出場した試合のチーム）。**画面だけの変更でキー不変**
- 364章: **保存画像で選手が並ぶ画面のチームの略称もチームの色で塗る**（`TeamChip`・`teamChipColors.ts`。アルティーリ千葉は `TEAM_FILL_COLORS`）、チーム詳細の Scoring % に「アシストの有無」（`AssistSelfTrend`）、日程の一覧の最大リード・ランの添え書きを外し、試合詳細のキースタッツに「試合の流れ」（MAX LEAD・MAX RUN）。**画面だけの変更でキー不変**
- 365章: シュート成功率のサブタイトルに**効いている条件と並び順**（「得点上位20人」「登録区分: 日本人」「TS%↓」など。絞っていない条件は載せない。`playerShootConditions`・`teamShootConditions`）・**相手の視点のタイトルは「相手のシュート成功率」**（ランキングと同じ。差はタイトルに付けず条件に「+/-」）・**相手の視点の最初の並び順は DRtg の低い順**。**画面だけの変更でキー不変**
- 366章: 出場率の掲載基準の**「◯%以上達成可能」を、出場率で絞れる場所すべてに**（図解（選手）の5つの図・全選手スタッツ・チーム内リーダー。ランキングと同じ式〔`isAchievable`〕・URL `ach=1`・チェック〔`AchievableCheckbox`〕・書き方「出場率85%以上達成可能」・初期はチェックなし。図解は全期間のレギュラーシーズンだけ残りを足す〔`remainingForScope`〕。`src/lib/achievableGames.ts`・`npm run validate:achievable`）。**画面だけの変更でキー不変**
- 367章: **保存画像のチーム略称の塗りの色の手動上書きを `TEAM_CHIP_OVERRIDES`（`src/lib/teamChipColors.ts`。背景 `bg`・文字 `ink` を別々に指定可）にし、A東京・富山・名古屋D・広島・佐賀を直した**。変えるのは保存画像の塗りだけ（チームカラー本体は `teamColorOverrides.ts` のまま）。画面だけ・キー不変。
- 368章: シュート成功率の成功率の列の並びを **eFG%・TS%・3P%・MID2%・PAINT2%・FT%** に（`figureShootTable.ts` の1か所。画面・保存画像・色・並べ替え・サブタイトルの並び順に同じ並びが効く）。**画面だけの変更でキー不変**
- 369章: **名古屋Dのメインの色を #CD1B2F に**（`teamColorOverrides.ts` の上書きに足す。サブカラーは橙 #f0a000）。保存画像の塗り（367章）と同じ値。画面だけ・キー不変。
- 370章: 図解（チーム）**「歴代最強ラインナップ」**（`figure=best-lineup`。B.PREMIER 2016-17〜今季（372章で広げた）の1シーズン×1クラブ×同じ組み合わせ〔2〜5人〕を NetRtg・ORtg・DRtg・出場時間で並べる。導出データ `data/best-lineups-{人数}.json.gz`〔`scripts/aggregate-best-lineups.ts`・`shared/bestLineups.ts`。集計スクリプトはキー対象外〕、画面の計算は `src/lib/bestLineups.ts`。下限は人数ごと〔5人 100/200/400 など〕・出場時間順でも同じく効く。OC は試合の日の登録区分で数え、区分が変わった組は OC ごとの行）。検証は `npm run validate:best-lineups`。**導出データの登録で保存キーが変わった**
- 371章: 「歴代最強ラインナップ」を**「最強ラインナップ」**に改名し、**範囲（歴代／各シーズン。URL `blse`）**・**下限のスライダー**（`BEST_LINEUP_SLIDER`。下端は導出データの候補の下限）・保存画像の選手名の余白を直した。導出データは変えない。**画面だけの変更でキー不変**
- 372章: **2016-17〜2019-20 を今と同じ基準で集計**（**保存キーが変わる**）。旧形式はチームリバウンドの番号が逆（18＝OR・19＝DR）なだけで、`shared/onCourt.ts` の `buildRelevantEvents` で読み替えて（`modernStatCode`）`countStats` を全シーズンで有効にした。2016-17 の TO の付かないオフェンスファウルは旧形式だけその場で攻撃の終わり（TO には足さない）。**旧形式の前後半5分の特別な試合（1330・1333・2690・2693）は数え上げない**（`reboundsByPeriod` のまま）。team-stints・Q別の在コートの列・試合ログの出場中の材料・player-foreign・Time to Shot・最強ラインナップを 2016-17 から作り、画面の「2020-21以降」「推定」の制限を外した（判定は `src/lib/onCourtShareSeason.ts` の `ON_COURT_COUNT_FIRST_SEASON` など。古い導出データでは今までどおり「-」に戻る）。最強ラインナップの候補の下限は 5人 50・4人 200・3人 400・2人 600。旧形式の Time to Shot の時刻のずれ（0.5〜1秒）は用語集に書く。2020-21 以降の導出データは作成時刻以外不変
- 374章: **選手の写真をシーズンごとに切り替える**（台帳 `public/media/player-photos/{season}.json`・写真 `{season}/{チームID}-{選手ID}.webp`・取得の記録 `sources.json`。`data/` の外なので**写真を足してもキー不変**）。写真は**必ず `PlayerPhoto` を通し、行・画面のシーズンを `season`（と `teamId`）で渡す**（通算・今季だけの画面は渡さない＝今の写真。`<img>` に写真のURLを直接書かない）。その年の写真が無ければ今の写真、それも無ければ NO PHOTO。取得は `npm run fetch:season-photos`（手で実行。公式 2021-22〜・Wayback 〜2020-21。**シーズンが終わったらそのシーズンを指定して1回実行**してコミット）。検証は `npm run validate:season-photos`
- 377章: **2016-17・2017-18 の写真は、当時のクラブ公式サイトの選手一覧ページ（Wayback）から名前で本人を決めて足した**（`scripts/fetch-club-roster-photos.ts`・出典 `club`。2016-17 は4→185人、2017-18 は86→234人。台帳にあるものは上書きしない・決められない選手は入れない）。手順・取れなかった理由・人数の表は377章
- 375章: **クラッチ**（Q別・前後半の選択肢に「クラッチ」。第4Q・延長の残り5:00以下で5点差以内、プレーの直前の点差でプレーごと。**保存キーが変わる**）。判定は `shared/clutchTime.ts`、1試合分の材料は `shared/clutchGame.ts`（索引と画面〔日程結果など〕で共通）。Q別の索引の6つ目の区間 `clutch`（**試合全体は `PERIOD_GAME_ATOMS` の合計。`PERIOD_ATOMS` を全部足さない**）。値はクラッチのプレーだけの仮のピリオド（`CLUTCH_PERIOD`＝99）の行・PBP を Q別と同じ関数に通して出す。延長と同じく区間の値がある試合だけ数える（`isSubsetPeriod`）。被ファウルは「値なし」（NaN。`format.ts` は「-」）、2020-21以降の EFF も「-」。ショットチャート・ラインナップはクラッチを選べない（`SEASON_PERIOD_OPTIONS_NO_CLUTCH`）、Time to Shot・Shooting は理由を出す。試合ログの `clutchGame`・条件別順位表「クラッチタイムになった試合」。検証は `npm run validate:clutch`
- 376章: **全選手スタッツに Q別・前後半・延長・クラッチ**（URL `q`。選択肢はランキングと同じ。値はピリオド別の索引から〔ランキング（個人）と同じ経路。`src/lib/playersListPeriod.ts`〕。G・平均の分母は出場した試合〔延長・クラッチは区間の値がある試合〕、延長・クラッチの掲載基準は3試合。DD2・TD3・PTS10・on/off は「-」、Shooting・Scoring % のタブは区間を選べない。区間を選んだときだけ索引と残った選手の試合ログを読む）と、「クラッチタイムになった試合」への書き換え（保存キー対象のコメントは直さない）。検証は `npm run validate:players-period`。**画面だけの変更でキー不変**
- 379章: **順位推移・勝ち星推移・貯金推移のアニメーション**は、進み具合を1つの値（`src/lib/trendPlayback.ts`）にして、再生用の層（`StandingsTrendPlaybackLayer.tsx`）が毎フレームその値からラインの切り抜きとロゴの位置を一緒に出す（曲線の式は `trendPlaybackGeometry.ts`。止まっているときの線と同じ式）。**ロゴを CSS の移動（transition）で追いかけさせない・再生中にページを描き直さない**。**画面だけの変更でキー不変**
- 380章: 図解の**「ファウル」**（チーム `figure=fouls-team`・選手 `fouls-player`。テクニカル〔チームはコーチ／ベンチ／選手〕・アンスポーツマンライク系〔2026-27 からフレグラント／ディスラプティブ〕・DQ の3つの表、トップ3を赤系で塗る〔並べ替えに関係なく〕、「1試合で2回」、見出しを押して並べ替え）。読むのは導出データ `data/{season}/fouls.json.gz` だけ（`shared/foulsIndex.ts`・`scripts/aggregate-fouls-index.ts`。ActionCD1 の 20・21・24/91/92・25/93/94・26 を数え、種類の書かれていない 31 は数えない）。画面の集計は `src/lib/figureFouls.ts`。検証は `npm run validate:fouls-index`（試合ログ・公式の PF との照合）。**保存キーが変わった**（allKey `636a3d1cd186ec5cc6c18059399de219`）
- 384章: 選手詳細の **md（AI向けの書き出し。詳しい版だけ）**（`AiPlayerExportButton.tsx`・`src/lib/aiPlayer*.ts`。ターム・対戦相手の決め方はチーム詳細の md と同じ関数、ランキングの順位はランキング（個人・シーズン成績・条件なし）と同じ決め方でシーズン全体。ボタンを押したときだけ読む。検証は `npm run validate:ai-player`）。**画面だけの変更でキー不変**
- 388章: **旧B1（2016-17〜2025-26）の登録区分を日付で切り替える台帳**（根拠 `docs/registration-history/`〔キー対象外〕と、集計に使う区分表 `data/{season}/registrations.json.gz`〔`scripts/build-registration-history.ts` が根拠から作る〕を分ける。`SPLIT_CLASSIFICATION_FIRST_SEASON` は 2016-17。上限の超過が増えていないかは `validate:registration-history`。**保存キーが変わった**）
- 390章: 図解（チーム）の散布図・ベン図に**「条件付きの勝率」**（その条件に当てはまる試合だけの勝率。条件は条件別順位表と同じ部品〔`src/lib/conditionalCondition.ts`・`figureCondWinPct.ts`〕で、同じ条件なら同じ勝敗。相手の勝率は●以上／●未満を数字で選ぶ。散布図は軸・条件の試合数の下限〔`fmin`〕・除いたチーム数、ベン図は円の以上／未満・条件を変えて複数の円に。保存した設定の初期の2つ〔`seedCondWinPctPresets`〕）。検証は `npm run validate:figure-cond-winpct`。**画面だけの変更でキー不変**
- 391章: **ランキングの順位の基準は `src/lib/rankDirection.ts` の1か所**（多いほど良い／少ないほど良い／良し悪しなし。opp 視点は反転。ランキング・選手 md が使う。比較・チーム詳細も新しい項目の向きはここを使う）。シュートタイプ・エリア別の成功率の最低試投数＝その期間のチームの試合数の半分（切り上げ。`filterShotPctMinAttempts`）、1試合記録の成功率は同じ率なら成功数の多い順（`recordTieBreak.ts`）。個人ランキングの POSS はランキング側だけで計算（列定義は保存キーの対象で「-」のまま）。検証は `npm run validate:rank-direction`。**画面だけの変更でキー不変**
- 392章: **外国籍の人数の条件は3つ**（外国籍の出場人数・外国籍・帰化・アジアの出場人数・最長のオンザコート人数。名前・判定・行は `src/lib/situationalRecords.ts` の `FOREIGN_MEASURE_LABELS`・`matchesForeignCount`・`foreignSituationalGroups`、条件は `conditionalCondition.ts`。出場人数は試合ログの `foreignPlayedCount`・`intlPlayedCount`〔`shared/playedForeignCount.ts`〕）。**保存キーが変わった**。検証は `npm run validate:conditional-situational`
- 393章: **順位表ページの画像保存**（順位表〔地区順位まとめて／ワイルドカード／全体を選んで保存〕・星取り表・勝敗表・年間スケジュール〔期間を選ぶ欄を足した。62日分まで〕・条件別順位表・順位／勝ち星／勝率／貯金推移〔再生中は保存不可。グラフ内のロゴは `logoDataUrl.ts` で埋め込み〕）。共通の枠は `SavableBlock`、1枚に表が複数あるときの1行目は `ExportScopeLine`＋`ConditionTitle` の `exportScopeHidden`、並び順は `SortableTable` の `onSortChange`。**PC で使う前提**（横に長い表はそのまま横長）。推移の動画保存は調べただけ（391-2章）。**画面だけの変更でキー不変**
- 394章: **地区ごとの保存**（順位表・勝敗表・推移4種は「保存する範囲」で地区を選ぶ。星取り表は地区ボタンで対象クラブを絞る。画面だけの変更・キー不変）。
- 395章: **推移グラフの動画（MP4）保存**（4つの推移タブ。canvas に画面と同じ式で描いて MediaRecorder で録画。1本＝1グラフ・速さ3択・最初と最後を止める。`src/lib/trendVideo.ts`・`TrendVideoSaver.tsx`。画面だけ・キー不変）。
- 396章: **保存の窓（モーダル）**（`SaveModal.tsx`。保存ボタンは「画像として保存」「動画として保存」だけ。保存する内容の選択・見出しの見本・進み具合は窓の中。サイトの保存ボタンは `ExportImageButton` の `options`・`disabledReason` で窓の中身を渡す）と、動画の 1920×1080・10Mbps。画面だけ・キー不変。
- 397章: **試合詳細の「画像を保存（6枚）」**（縦長4:5・2160×2700の6枚。純SVGで描いて PNG にする〔`src/lib/gameImages/`・`src/components/gameImages/`・`GameImagesButton.tsx`〕。差が大きい上位5項目は `gapScore`。書き出しの道具は `scripts/export-game-images.mjs`〔手で実行〕。**画面だけの変更でキー不変**）
- 398章: **試合詳細の md**（上の行の「md」ボタン。試合の基本・キースタッツ・ゲームリーダー・試合の流れ・シュート・オンザコートと起用・ボックススコア全項目。`src/lib/gameMd.ts`・`GameMdButton.tsx`・`GameMdDialog.tsx`。ボックススコアの選手の行・合計は表の部品から切り出した `buildBoxscoreTeamData`、数字は保存画像の `buildGameImageModel` と同じ。見本づくりは `npm run sample:game-md -- 2026-27 506381 premier`、検証は `npm run validate:game-md`）と、上の行（左「チーム一覧に戻る」・右端に「md」「画像を保存（6枚）」）。**画面だけの変更でキー不変**
- 399章: **日程の画像保存**（リスト・カレンダー。保存の窓で期間〔1日・1週間・1か月・開始日と終了日〕を選ぶ。保存する範囲は画面外の専用の枠〔`SchedulePage.tsx` の `.schedule-save-target`〕で、選んだ期間の試合だけを持つ。勝った側を太く。上限はリスト31日・カレンダー62日。`src/lib/schedulePeriod.ts`・`npm run validate:schedule-period`。手元の書き出しは `scripts/export-schedule-image.mjs`）。**画面だけの変更でキー不変**
- 403章: **ランキング（チーム・シーズン成績）の登録区分別**（Traditional〜Scoring。全チームスタッツと同じ選択肢・集計〔`useClassSplitSource`・`sumClassTotals`〕・URL `cls`。区間・前季比較とも併用。PACE・ORtg 等と「失点」・+/- の視点は選べない。`src/lib/teamSeasonRanking.ts` の `isClassUnavailableStat`）。**画面だけの変更でキー不変**
- 404章: **比較ページの順位**（値の下に「3位」。チームはランキング（チーム・シーズン成績）と同じ `useTeamSeasonRanking` を全チームに掛けて出す。選手は選手 md と同じ `buildRankLines` で20位以内だけ・出場率が足りない選手は「◯位相当」・追加の基準に届かないときは出さない。`src/lib/compareRank.ts`・`playerCompareRank.ts`。「順位を表示」URL `rk=0`。**画面だけの変更でキー不変**）
- 405章: 比較ページの「順位を表示」はチーム／個人タブの行の右端。保存の窓で Traditional〜Scoring と「4枚まとめて」を選べる（選んだタブへ窓の後ろで切り替えて保存し、元に戻す。`ExportChoice.activate`・`ExportAllChoice`。iPhone は複数枚を続けて出す）。見出しの下の条件の行・ファイル名に「Advancedタブ」。**画面だけの変更でキー不変**
- 406章: **ランキング（チーム・シーズン成績）に、比較ページにあってランキングに無かった項目を足した**（Traditional＝BSR・EFF、Misc＝OFF FOUL・CHARGE・LIVETOV・LIVE TOV%・登録区分別の得点4つ〔Scoring から移した〕、Scoring＝%外国籍 PTS・%帰化・アジア特別枠 PTS・%3P・%PoutP・%FT・%OPA。列の式は `teamStatsColumns.ts`、並びは `teamSeasonRanking.ts` の `buildTeamCategoryColumns`、向きは `rankDirection.ts`）。DEADTOV 系は562章で足した（試合ログの分類は分類不能をデッド側に含むので、別の小さなファイルから出す）。EFF は比較の表示値と少し違う（式と公式の合計）。検証は `npm run validate:team-rank-columns`。**画面だけの変更でキー不変**
- 407章: **チーム詳細のチームスタッツに、リーグ内の順位と上位3位・下位3位の色**（シーズン別成績の Traditional〜Scoring〔登録区分の行・Q別も〕と Q別タブ。`TeamRankScope`〔`src/components/TeamRankScope.tsx`〕が `useTeamSeasonRanking` を行の条件で掛け、`teamRanksOf`〔`compareRank.ts`〕で順位と色を出す。「順位を表示」・良し悪しなしは順位も色も無し・色は `--rank-top-bg`・`--rank-bottom-bg`）。Shooting・Forced TOV などは未対応。検証は `npm run validate:team-detail-rank`。**画面だけの変更でキー不変**
- 413章: **登録区分のまとめ方をそろえた**（チームの区分の選択肢は「日本人」「外国籍・帰化・アジア」→細かい区分〔`classificationAxis` の `teamCombined`〕、チーム詳細の展開は日本人／外国籍・帰化・アジアの2行〔`seasonSplitClasses`〕、比較のスロットに Q別・前後半・延長・クラッチ〔URL `tq0`・`pq0`〕とチームの登録区分〔`tc0`〕。チームの値・順位はランキングと同じ `useTeamSeasonRanking`、選手は個人詳細のQ別タブと同じ集計）。**画面だけの変更でキー不変**
- 414章: ランキングの「（N人が同じ値）」表記を消した（順位の数字は不変）。スマホ幅の順位欄を広げた。**画面だけの変更でキー不変**
- 415章: ランキングの件数の区切り（上位10位・20位など）で同じ順位が続くときは、その順位の全員を載せる（N＋5件を超えるときだけ N件で切って「◯位タイ ほか◯チーム」）。画面の表示件数と保存画像の上位10名で同じ関数（`src/lib/exportFormat.ts` の `tieCutoff`）。**画面だけの変更でキー不変**
- 416章: 図解「ファウル」のチームタブの**「反則ポイント」**（クラブ単位・レギュラーシーズンだけ・そのシーズンの「反則金に関する規程」の点数。点数の表と版ごとの根拠は `shared/foulPointRules.ts` の1か所、画面の計算は `src/lib/figureFoulPoints.ts`、数は導出データ `foul-points.json.gz`〔`shared/foulPoints.ts`・`scripts/aggregate-foul-points.ts`〕）。出場停止・旧規程のコーチの退場は**懲罰のリリースの台帳** `docs/foul-points/`（キー対象外）から作る元データ `data/{season}/foul-penalties.json.gz`。2016-17・2019-20 は規程の版が見つからず推定。説明は用語集と保存画像の注記だけ。検証は `npm run validate:foul-points`。**保存キーが変わった**
- 417章: 図解「ファウル」の表の見出し・保存画像のタイトルから「（チーム）」「（選手）」を消した（ファイル名・保存の窓の選択肢はそのまま）。**画面だけの変更でキー不変**
- 418章: 反則ポイントの保存画像（幅820px）で、2026-27 の7列のうち右の「出場停止」「9人以下」が切れていたので、保存画像のときだけ数の列を72pxに詰めた（`FoulsFigure.css`）。**画面だけの変更でキー不変**
- 419章: 表の名前の欄の長いチーム名は、`ResponsiveTeamName` の `lineFirst`（画面は1行・保存画像だけ欄に入りきらないとき字を小さくして1行、12px未満になるなら2行。`nameLayout.ts` の `fitNameText`）。`nowrap` は保存画像で欄からはみ出して数字にかぶるので、表の名前の欄には使わない。反則ポイントの保存画像は表が画像の内側に収まる。**画面だけの変更でキー不変**
- 410章: 試合詳細の画面の小さな直し3つ（Lead Tracker に大きなランの帯と「+12」〔`bigRunMarks`・保存画像の2枚目と同じ判定〕、キースタッツのシュートに成功数/試投数、ゲームリーダーの詳細比較に「プレータイム（MIN）」）。**画面だけの変更でキー不変**
- 412章: **中止の試合の空の枠**（取り込みが作った得点なし・全員DNPの生データ）は、日程に「試合中止」のカードがあれば中止にして `cancelledGames` に移し、`readAllGames` で外す。中止にするのはカードがある試合だけ。「本物の生データ」の判定は `shared/gameRealData.ts` の1か所。試合詳細は「中止」とだけ出す。検証は `npm run validate:cancelled-games`。**保存キーが変わった**
- 420章: チーム詳細のシーズン別成績の表で、見出しだけ「試合割合」が余計に入っていて中身が1列ずつずれていたのを直した（347章の直しが当たっていた。試合割合は条件別勝敗の2つの表だけ）。表の見出しと中身の列数は `node scripts/check-table-columns.mjs <URL> both`（手で実行）で確かめる。表の列を足す・外すときは見出しと中身の両方を直す。**画面だけの変更でキー不変**
- 424章: 図解「最強ラインナップ」の**下限**（ポゼッション10刻み・下端10〔導出データの下限を全人数10に下げた。`BEST_LINEUP_FILE_MIN_POSS`〕、試合数の下限 `blg`、組み合わせ方 `blc`＝どちらも／どちらか。`passesBestLineupMins`）。**キー不変**。検証は `validate:best-lineups`
- 426章: **「画像」「動画」「md」のボタンは「保存」1つ**（`src/components/SaveMenu.tsx`。保存の部品はボタンを持たず `useSaveMenuEntry` で選択肢を登録し、`SaveMenu`〔`PageTitleRow` の右端・試合／チーム／個人詳細の上の行〕が並べる。選択肢が1つならメニューを出さず窓を開く）。保存のボタンを足すときは `useSaveMenuEntry` を通す。**画面だけの変更でキー不変**
- 427章: 個人詳細の**「出場有無」タブ**（本人が出場した試合／しなかった試合のチームスタッツと差。在籍期間＝1チームだけならそのシーズンの全試合、移籍は次のチームでの最初の出場日で区切る（428章）。`PlayerPlayedSplit.tsx`・`src/lib/playedSplit.ts`・`npm run validate:played-split`）。**画面・保存画像だけの変更でキー不変**
- 427章: 個人詳細の**「出場有無」タブ**（本人が出場した試合／しなかった試合のチームスタッツと差。所属期間＝本人の試合ログ〔出場時間0の行を含む〕にそのチームの試合として最初に載った日〜最後の日。移籍した選手はチームごと。`PlayerPlayedSplit.tsx`・`src/lib/playedSplit.ts`・`npm run validate:played-split`）。**画面・保存画像だけの変更でキー不変**
- 429章: On-Court Foreign の「対戦相手の強さ」（`ocopp=ge60`＝相手の最新勝率6割以上の試合だけ。チーム詳細の「対戦相手の強さ」と同じ出し方）と、ポップアップの「捕捉できた合計出場時間（◯試合）」（`ForeignShare.games`）。期間は共通の対象期間（`rng`・`mon`）がすでに効く。**画面・保存画像だけの変更でキー不変**
- 430章: 選手 md に **「5-2. 出場有無」**（個人詳細の出場有無タブと同じ部品の値。チームごと・自チーム／opp・出場した／しなかった／差。前季比較は同じチームを並べる。定義の章に数え方）。`src/lib/aiPlayerPlayed.ts`。**画面だけの変更でキー不変**
- 431章: **不戦勝／不戦敗の台帳**（`docs/forfeit-ledger/ledger.json`＝公式のお知らせを根拠にした手書きの行。**公式の日程のカードが「不戦勝／不戦敗」＋得点に変わったらそちらが優先**。`scripts/lib/forfeitLedger.ts`・`npm run apply:forfeit-ledger`・検証 `validate:forfeit-ledger`）。2026-11-15 の 506592（信州 20-0 茨城）が最初の台帳の行。扱いは228章の結果だけの試合（forfeit）。取り込みは「生データがある試合」を本物の生データだけで見て、空の枠があっても不戦勝にできる。**取り込み・台帳・画面だけの変更で、過去シーズンの保存キーは不変**
- 443章: チームのページの**「シチュエーション別」タブ**（`view=situation`。条件を1つ選ぶとその試合だけで全チームの成績を並べる。条件の一覧・判定は `src/lib/teamSituationGroups.ts` の1か所でチーム詳細と共通、値は全チームスタッツと同じ列の式を試合ログの合計に掛ける〔`src/components/TeamSituationTab.tsx`〕。URL `sit`。**画面だけの変更でキー不変**）
- 444章・445章・446章: **相手の最新勝率（対戦相手の強さ）は `src/lib/opponentStrength.ts` の1か所**（最新勝率・1試合ごとの区分・ここまで〔順位表「対戦相手の強さ」〕・残り〔順位表「残り相手勝率」＝開催予定の相手の最新勝率の平均。日程が決まっていない試合・結果だけの試合は入らない〕）。相手の最新勝率を使う処理を足すときはここを通す（「その試合時点の勝率」は `situational.ts` の `buildRecordsBeforeGame` で別）。条件別順位表とチーム詳細の勝敗の違いは不戦勝など結果だけの試合だけ（228章どおり）。「外国籍人数別順位表」は「外国籍人数別成績」。検証は `npm run validate:opponent-strength`。**画面だけの変更でキー不変**
- 447章: **ゲーム差の表記は小数第1位**（0.5・1.0。首位は「-」）。整形は `standingsTeams.ts` の `formatGamesBehind` の1か所（年間スケジュールタブだけ別に `formatDecimal(gb, 1)`）。
- 450章: **相手の強さは「最新勝率」と「試合時点の勝率」の2つをどこでも選べる**（名前「対5割以上（最新勝率）」「対5割以上（試合時点の勝率）」・同じ区切りを隣り合わせ）。計算は `opponentStrength.ts`（試合時点の `buildRecordsBeforeGame` もここ。`OpponentRecords` に最新勝率 `latestWinRates` を添えて渡す・`buildOpponentRecords`・`useOpponentRecords`）。URL は試合時点 `opw`（前のまま）・最新 `opl`。新しい行のキーは `latest_…`／`atGame_…`（「-」は全チームスタッツの `sit` が受け付けない）。md の書き出しの「対戦相手」も 452章で両方選べる（`atLeast60`＝試合時点・`atLeast60Latest`＝最新。判定は `aiExportScope.ts` の `judgeOpponent`）。
- 453章・454章: **外国籍・帰化・アジアの出場人数が相手より多い／同数／少ない**の条件（`situationalRecords.ts` の `foreignCompareOf`・`matchesForeignCompare`。条件別順位表・チーム詳細・個人詳細・全チームスタッツのシチュエーション別・図解の条件付きの勝率で共通。**画面だけの変更でキー不変**）と、条件別順位表の**対象期間**（`rng`。期間を先に適用してから条件。保存画像のサブタイトルに入る）。検証は `validate:conditional-situational`
- 455章: **チーム詳細のシーズン別成績の順位を増やした**（良し悪しなしの項目〔MIN・POSS・PACE・構成比など〕にも色なしで多い順の順位〔`teamRanksOf` の `rankAllNeutral`。シーズン別成績の行だけ〕、Shooting・Forced TOV にもランキングと同じ集計で順位〔`TeamSpecialRankScope.tsx`。Forced TOV の「自チームが記録」は色なし〕。順位を付けない項目の一覧は455章）。**画面だけの変更でキー不変**
- 456章: **チーム詳細の3つの表に「保存」**（シチュエーション別成績・Q別・Q別・延長リード状況。`SavableBlock`。タイトルに表の名前と視点・サブタイトルに条件・ファイル名にも表の名前。全チームスタッツ〔448〜451章〕と同じ書き方）。**画面だけの変更でキー不変**
- 457章: **デプロイ直後の「表示できませんでした」の防止**（プログラムの読み込みに失敗したときだけ1回だけ自動で読み込み直す。sessionStorage の印〔`bleague-stats:stale-reload-at`・10分〕で続けて読み込み直さない。`src/lib/staleReload.ts`・`lazyPage.ts`・`main.tsx`。検証は `npm run validate:stale-reload`）。**画面だけの変更でキー不変**
- 458章〜460章: 図解の散布図の**軸の反転**（`fyi`・`fxi`・`pyi`・`pxi`。少ないほど良い項目は `rankDirection.ts` の向きで自動チェック）、散布図・ベン図の**会場（全試合／ホーム／アウェイ。URL `ven`、`src/lib/figureVenue.ts`）**、散布図（チーム）の**ピタゴラス勝率（得点^13.91 ÷ (得点^13.91＋失点^13.91)）・ここまで／残りの相手の強さ**（順位表と同じ関数 `standingsOpponentStrength.ts`。シーズン全体の値）。検証は `npm run validate:figure-strength`。**画面だけの変更でキー不変**
- 461章: **良し悪しのない項目の色は青・オレンジ**（多い上位3が青・少ない下位3がオレンジ。緑・赤は良し悪し。`teamRanksOf` の `countTiers`・結果の `kind`・`index.css` の `--count-hi/lo-N`。チーム詳細のシーズン別成績・Q別と全チームスタッツ。比較ページは色なしのまま）。**画面だけの変更でキー不変**
- 462章: **Misc の G（試合数と同じ値）は画面の表から外し、「内訳対象」は「記録のある試合数」に改名**。ペイント内外に順位が付かなかった原因は記録の欠けではなく、`teamSeasonRanking.ts` で合計をコピーするとき添えた値（内訳・試合の流れ）が消えていたこと。**画面だけの変更でキー不変**
- 463章: **チーム詳細の保存はタブごとに1つの窓でチェックで選ぶ**（概要＝円グラフ・勝敗・延長リード状況／チームスタッツ＝シチュエーション別成績の6タブ／Q別＝Q別得失点＋スタッツ4カテゴリ。切り替えて描き終わるのを待つのは `src/lib/saveWait.ts`・目印 `data-save-key`）。Q別は「Q別得失点」→切り替え→「スタッツ」の並び。**画面だけの変更でキー不変**
- 464章: **「記録のある試合数」の列は画面・保存画像から隠す**（`withoutCoverageColumn`。値・順位の仕組み・md は残す）。**良し悪しのない項目の色は緑・赤に戻した**（緑・赤は、良し悪しのある項目では良し悪し、良し悪しのない項目では多い・少ない）。**画面だけの変更でキー不変**
- 465〜467章: **アシスト・セルフの成功数の表記を AST2PM・AST3PM・ASTFTM・SELF2PM・SELF3PM・SELFFTM に変更**（割合は 2PM %SELF などに大文字化。列のキー・URL・保存した設定・保存キー対象のファイルの文字列は古い表記のまま。古い表記は `STAT_ALIASES` で読み替え。個人の見出しは `playerSelfColumns.ts` が直す）、
  **新4項目 ASTFGM・SELFFGM・ASTPTS・SELFPTS**（ASTPTS＋SELFPTS＝PTS・ASTFGM＋SELFFGM＝FGM。1810 は「-」で合計・平均から外す）、**MID PTS・MID PTS%**（MID2M×2・÷PTS。Misc の PITP の右・Scoring の PITP% の右）。個人の Misc の列は `src/lib/playerColumnsView.ts` の `seasonBoxColumnsFor` を使う。**画面だけの変更でキー不変**
- 468章: **割合の名前は公式の書き方（前に % ＝割合「%＋分母＋中身」、後ろに % ＝成功率・率）**（%PTSPITP・%PTSMID〔旧 %PoutP と MID PTS%〕・%PTS3P・%PTSFT・%PTS2P・%PTSFBP・%PTS2ND・%PTSOFFTO・%PTSAST・%PTSSELF・%FGM3P・%FGA3P・%FGAPAINT2・%FGAMID2・%FGAOPA など。列のキー・URL・保存した設定は古いまま、旧名は `STAT_ALIASES`、旧キー pctpoutp は `statKeyAliases.ts`）。
  **得点の割合の分母は内訳の記録がそろった試合の得点**（`pointsShareValue`。ペイント内＋ミッドレンジ＋3P＋FT＝100%）。個人の %PTS・%FGM などは分母が出場中の自チームのまま（用語集に公式との違いを明記）。**画面だけの変更でキー不変**
- 469章: **アシストの有無のグラフ**。最初の選択は「得点全体」（チーム詳細・全チームスタッツ）。選手にも追加（全選手スタッツ・個人詳細の Scoring %。値は表の %PTSAST・%PTSSELF と同じ。1810 の選手は出さない）。選手の Scoring % だけに保存（`ShareGraphSave.tsx`。1グラフ1枚）。**画面だけの変更でキー不変**
- 470章: ランキング（個人・シーズン成績）の保存画像の形。登録区分はタイトルの頭（「日本人 スティールランキング」）、PC幅・保存画像は「チーム」（チームの色の札）・「G」・補足（「FGM/FGA」）の独立した列、写真ありは1行（ポジションは名前の下）、写真なしは字を大きく幅を詰めた。`RankedList` の `teamCol`・`nameLineFirst`。**画面だけの変更でキー不変**
- 472章: **ランキング（個人）の新しい見た目（470・471章）は保存画像だけ。画面は470章の前のまま**。保存画像だけの CSS は `.export-rendering` の中（`.export-wide` は画面にも付くので使わない）、画面と保存画像で中身が違うものは両方を出して CSS で切り替える（`rank-sub-narrow`／`rank-sub-wide`・`rank-rel-screen`／`rank-rel-export`）、タイトル・条件の行は `ConditionTitle` の `exportTitle`・`exportConditions`、名前を1行にするのは `exportLineFirst`。**画面だけの変更でキー不変**
- 489章: 図解の散布図（選手・チーム）の**目盛りを手で決める**（最小・最大・刻み。`pxr`・`pyr`・`fxr`・`fyr`。範囲外は図から隠して「範囲外◯人」・刻みが細かすぎれば間引く。`src/lib/figureAxisRange.ts`）と**重なり順**（第1〜第3優先・項目と向き・「強調」。`por`・`for`。`figureOverlap.ts`）。検証は `validate:figure-axis-range`。**画面だけの変更でキー不変**
- 490章: **図解のチーム・選手の図に Q別を選べる**（URL `q`・区間＝1Q〜4Q・前後半・延長・クラッチタイム。ORtg・DRtg／日本人・外国籍の得点／ベン図／散布図／シュート成功率〔チーム〕、散布図／ベン図／シュート成功率〔選手〕。値は全チームスタッツ・全選手スタッツ・ランキングと同じ部品〔`src/lib/figurePeriod.ts`〕、掲載基準もランキングと同じ。区間で出せない項目〔Shooting・PER・DD2/TD3/PTS10・Forced TOV・勝率〕は選べない。最強ラインナップは入れていない〔490章に理由と見積もり〕。**画面だけの変更でキー不変**。検証は `npm run validate:figure-period`）
- 491章: チーム詳細のラインナップタブに**スタメン平均**（選手スタッツタブから移した）と**スタメンの全パターン**（区間の始まりの5人ごと・最初に誰かが代わるまでの成績と、代わった瞬間の試合の点差でリード／同点／ビハインド・交代なし。延長は延長ごとに1回。試合数に使った試合の一覧。`src/lib/startingLineups.ts`・`StartingLineupsTable.tsx`）、上の条件の表示の最初を「平均」に、保存の窓に1枚。**画面だけの変更でキー不変**
- 492章: **全選手スタッツの保存の窓**（全チームスタッツと同じチェックで選ぶ窓・1項目1枚・Scoring % はグラフごと・「載せる行」で上位10/20/30人。保存の枠は `.players-save-target`〔画面の見た目は変えない〕、見出しはランキングの個人と同じ形〔区分は頭・サブタイトル1行〕、Scoring % のグラフは保存の間だけ枠を1116pxにして375pxからでも同じ画像〔全チームスタッツの Scoring % も同じ。492-3章〕。確認は `scripts/export-players-list-image.mjs`）と、**全選手・全チームスタッツの詳細フィルタの書き方をランキングと同じに**（「3PM 1.0以上」「3PM 1.49以下」「3PM 1.0〜1.49」。`mergedStatConditionParts` の `integerCounts`・`mergeByKey`）。**画面だけの変更でキー不変**
- 482章: **ラインナップ検索の人数ごとの行**（N人選ぶと「N人出場」〜「0人出場（全員ベンチ）」の N+1 行・人数の行を押すと組み合わせの行・対象は選んだ誰かが出場した試合・差は全員出場−全員ベンチ。`searchLineupSplit`）と **Traditional／Advanced のタブ**（出場区間で数えられる項目だけ。STL・BLK・F・FD は数え上げが無く、足すと保存キーが変わる。`src/lib/lineupSearchStats.ts`）、**対戦相手別タブの勝敗に不戦勝など結果だけの試合**（勝敗にだけ足して「※」・G・スタッツには入れない。`withResultOnlyRecords`）。検証は `npm run validate:lineup-split`。**画面だけの変更でキー不変**
- 483章: **チーム詳細のラインナップタブの画像保存**（オンザコート別・よく使われるラインナップ・ラインナップ検索の検索結果をチェックで選ぶ。保存の間だけ画面外の枠 `.lineup-save-target` に描く・ラインナップ検索は組み合わせをすべて開く・選手を選んでいないと選べない〔`ExportChoice.disabledReason`〕）。書き出しの確認は `scripts/export-team-lineups-image.mjs`。**画面だけの変更でキー不変**
- 485章: **比較のリーグ平均は、枠の条件で絞った全チームの集計から全チームスタッツと同じ部品（`src/lib/leagueRow.ts` の `leagueRowOf`）で出す**（比較ページ・チーム詳細の比較タブ。`league-compare.json` は比較では読まない）。**画面だけの変更でキー不変**
- 486章: **ルーキーの台帳**（`shared/rookieLedger.ts`。**保存キー対象外**）。2026-27 以降のルーキーを手で足せる。B.PREMIER は判定（規程に準じた近似）に**足す**、B.ONE は**台帳の選手だけ**がルーキー（ランキング・全選手スタッツ・個人詳細の印で B.PREMIER と同じように選べる）。
  **台帳への足し方**: `ROOKIE_LEDGER` に1行（`season`・`league`〔`premier`／`one`〕・`playerId`〔選手マスタのID。名簿の `current-roster` と `players-master` で名前から探す〕・`name`・`note`）→ `npm run build:data`（`rookie-eligibility.json` の `seasons`／`one` に入る）→ `npm run validate:rookie-eligibility`（名簿のリーグと一致・書き出しに入っているかを見る）。2025-26 以前は足せない（検証が失敗する）。足した行が `npm run build:data -- code-files` に出ないこと（出るとキーが変わる）。
  487章: **ユース育成特別枠**（18歳以下。ルーキーとは別の区分・重ならない）は同じファイルの `YOUTH_LEDGER` に足す（足し方はルーキーと同じ。ルーキーの台帳・判定にいても、ユース育成特別枠にいればルーキーから外れる）。画面は個人詳細の印だけ（「ユース育成特別枠のみ」の絞り込みは502章で消した。古い `cls=youth` は外して読む）。**同じ人に公式の選手IDが2つある選手**は `src/lib/playerIdAlias.ts` の `PLAYER_ID_ALIASES` に足すと、画面で1人にまとまる（島﨑 輝 34423＝51000595）。
- 488章: **個人詳細の保存の窓（9つの内容をチェックで選ぶ。ヘッダー・シーズン別成績・シチュエーション別成績・アシストの関係性・オン/オフ・Q別・出場有無・オンザコート割合・キャリアハイのランキング）**。保存の枠は `.player-save-target`（画面の見た目は変えない）、切り替えと待ちは `showForSave`・`saveWait.ts`。確認は `scripts/export-player-save.mjs`（手で実行）。**画面だけの変更でキー不変**
- 493章: **ランキングの条件の欄は図解と同じ並び方**（欄の名前1行・同じ高さと幅・入りきらないときは行ごとに折り返す。`.rankings-page .filter-bar:not(.wide) .filter-bar-primary`）と、達成記録のしきい値の書き方をほかのタブと同じ「3PM 3〜5」に（「すべて」のときだけまとめる）。**画面だけの変更でキー不変**
- 494章: **ランキングのシーズン成績に「シーズン／歴代」**（`span=all`。各季のランキングの部品を季ごとに回して合わせる＝値はその季と同じ。`AllTimeSeasonRanking.tsx`）。重い項目・条件は「歴代では選べません（読み込みが重いため）」。スタッツの条件が「どれか」のときは範囲にまとめず1つずつ書く。**画面だけの変更でキー不変**
- 495章: 歴代シーズン最高の**今季の行は「（途中）」と書かず薄い青で塗る**（`rank-row-current`・`--current-season-row-bg`。ライト・ダーク・保存画像で1色ずつ）。保存画像は左下に「薄い色の行は今季（シーズン途中）」（`ExportTarget` の `footerNote`）。**画面だけの変更でキー不変**
- 496章: 歴代の保存画像の見た目（シーズン22px・列の間隔を `--season-pad`・`--season-w` でそろえる・個人の写真なしは幅700px・チーム名と値22px・ロゴなしの札の上下を広げる）。`.export-rendering` かつ `.export-target-seasoncol` の中だけで、ふつうのランキング画像はバイト単位で不変。**画面だけの変更でキー不変**
- 497章: 歴代の保存画像のシーズンの文字（個人は値より少し小さく〔26px・19px〕、チームはチーム名・値・シーズンを24px）と、ふつうのチームの保存画像（ロゴありはチーム名・値28px・試合数・勝敗15px、ロゴなしは24px・13px、前シーズン比較の前季・差は値−4px、長いクラブ名が1行に収まる幅）。`.export-rendering` の中だけ。**画面だけの変更でキー不変**
- 498章: **シーズンで変わるチームカラー**（台帳 `teamColorOverrides.ts` の `TEAM_SEASON_COLOR_OVERRIDES`・差し替えは `src/lib/teamSeasonColors.ts`。1つのシーズンの画面は `teamColorsForSeason`、シーズンが混ざる表は行ごとに `teamColorOf`／`teamChipColor(…, season)`／`RankedList` の `colorSeason`。保存画像の札は表示中のシーズン〔`TeamColorSeasonContext`〕か行のシーズン。**色を読む新しい場所は必ずシーズンを通す**。**画面だけの変更でキー不変**）
- 499章: **シーズンで変わるチームロゴ**（台帳 `data/logos/seasons/ledger.json`・画像 `data/logos/seasons/{teamId}_{through}.png`・選ぶ処理 `src/lib/teamSeasonLogos.ts`。`TeamLogo`/`TeamListLogo` は画面・行のシーズン〔`TeamColorSeasonContext`〕、URL を直接使う場所は `useTeamLogoUrl()`。チーム詳細の見出しも選んでいる季のロゴ（512章で変更）。データ更新は今のロゴだけ上書きし、変わったら前のロゴを台帳に自動で残す。**画面とデータ更新の変更でキー不変**）
- 503章: 日程の保存画像の天皇杯・EASL の試合の線は `.export-rendering` の中だけ border に（html2canvas は inset の box-shadow を枠や塗りつぶしに描く。**保存画像に出す部品で inset の影で線を引かない**）。勝ち上がった場合は細い破線。**画面だけの変更でキー不変**
- 502章: 「ユース育成特別枠のみ」の絞り込みを消した（古いリンクの `cls=youth` は外して読む）・日程を開いたときはカレンダーで今日のマスへ・カレンダーの札（EASL・天皇杯）は枠の上の真ん中。**画面だけの変更でキー不変**
- 500章: ホームのシーズンスタッツリーダーの写真もその季の写真（`PlayerPhoto` に `season`・`teamId` を渡していなかった）。`PublicMediaImage` の選手の写真も対応表に無いときは374章の台帳の季の写真。**選手の写真を出す新しい場所は必ず季を渡す**（通算・季をまたぐ一覧だけ今の写真）。**画面だけの変更でキー不変**
- 504章: **B.ONE の前季比較に旧B2 2025-26 を使う**（ランキングのシーズン成績 `cmp=1`・比較ページの「2025-26シーズン（旧B2）」。前季に旧B2 にいなかった選手・チームは「-」〔B1 にいた選手・チームは584章で参考値を出すように変えた〕、旧B2 の前季で分けた区分は理由つきで選べない〔`oneCompareReason`〕、旧B2 のポストシーズンの名前は「プレーオフ」〔`postseasonNameSeason`〕。B.ONE の導出データがあるシーズンは `league.ts` の `ONE_DATA_SEASONS` の1か所。旧B2 の過去シーズンを取り込んだらここに足す）。**画面だけの変更でキー不変**
- 506章: **旧B2 の過去シーズンの取り込み（2020-21〜2024-25）**。日程 → ボックススコアのあと、`resultOnlyGames` を生データのある試合で整理し直す（日程を先に取ると全試合が「ボックススコアなし」になる）。マスタの補完は `backfill-one-profiles.ts`、コート上の上限は季ごとの `ONE_ON_COURT_RULE`（2024-25・2025-26 は合わせて3人）、台帳の下書きは `draft-one-registration-history.ts`（根拠 `docs/registration-history/one/`）。取り込んだ季は `ONE_DATA_SEASONS`・`ONE_REGISTRATION_HISTORY_SEASONS` に足す。**保存キーが変わる**。506-9・506-10章: 2016-17〜2019-20 も取り込み済み。入替戦は `data/{season}/replacement/games/`（集計しない）で、どのリーグの日程に出すかは `src/lib/replacementGames.ts`（日程と試合詳細だけ。成績には入らない）。旧B2 の季の後ろの「（旧B2）」は `league.ts` の `formerSeasonSuffix`。506-11章: B.ONE の試合詳細・日程だけは旧B2 の季も開ける（`isLeagueViewSeason`。ヘッダーの選択肢にも出す）。506-12章: 2016-17 の B1残留プレーオフ6試合も同じ置き場所・一覧（種類「B1残留プレーオフ」・札「残留プレーオフ」・旧B1 の日程だけ）。506-13章: B.ONE はすべてのページで旧B2 の季を選べる（`ONE_DATA_SEASONS`）。旧B2 の季のポストシーズンの呼び名「プレーオフ」は画面用の `src/lib/postseasonLabels.ts`（`shared/gameType.ts` は保存キーの対象なので変えない）。506-14章: B.ONE の季をまたぐ集計（記録・歴代王者・歴代アワード・通算記録・観客動員・Career・クラブレコード・最強ラインナップ・旧B2 のルーキー）は旧B2＋B.ONE だけで数え、`data/one/` に置く（同じスクリプトに `--category one`。`scripts/lib/crossLeague.ts`。失敗しても B.PREMIER は止めない）。元データは `data/one/club-honors.json`（`scripts/scrape-one-honors.ts`。年間優勝は試合から出して公式の `ONE_CHAMPIONS_CHECK` と突き合わせる。2024-25 は A千葉・富山の両クラブ優勝）と `data/one/player-awards.json`（`scripts/build-one-player-awards.ts`。B2 の部門別表彰〔2020-21〜〕と B2 レギュラーシーズンMVP）。旧B2 のプレーオフ出場形式は `shared/postseasonFormat.ts` の `ONE_FORMATS`（`validate:playoff-race` が実際の出場クラブと照合）。**保存キーが変わった**
- 507章: **過去の季（2016-17〜2025-26）の呼び名は B1・B2**（ヘッダーのリーグは B.PREMIER・B.ONE・B1・B2 の4つ〔`LeagueView`〕。URL は今までどおり `league`〔premier／one〕と `season` で、選択肢はその2つから決まる〔`leagueViewOf`〕＝前の形の URL の B.PREMIER 2018-19 は B1。呼び名は `src/lib/league.ts` の `leagueName`〔1つの季〕・`LEAGUE_SPAN_LABELS`〔季をまたぐ記録の「B1・B.PREMIER」「B2・B.ONE」〕・`useLeagueName`・`headingLeagueLabel`〔保存画像の見出し〕・`formerSeasonSuffix`〔比較の季の「（B1）」「（B2）」〕を通す。**リーグ名を画面に書くときは `LEAGUE_LABELS[league]` を直接使わない**。画面だけの変更でキー不変）
- 511章: **B2・B.ONE の季ごとの写真・ロゴ・色も B1 と同じ台帳**（写真 `public/media/player-photos/{season}.json`・ロゴ `data/logos/seasons/ledger.json` は季＋チームIDで引くのでリーグで分けない。B2 の写真の組は試合の生データから〔`fetch:season-photos -- --league one`〕。Wayback は node の fetch を断るので curl で取る。B1 の季の絵が変わらないことを確かめてから区切りを足す。**画面・データの変更でキー不変**）
- 512章: **ロゴを出す場所は必ず季を通す**（チーム詳細の見出し `TeamDetailPublicLogo`・`PublicMediaImage` のロゴ・最強ラインナップの歴代・歴代王者の表が今のロゴだった。`season={null}` はクラブ単位の通算の表だけ）。**画面だけの変更でキー不変**
- 514章: **B.ONE 2026-27 の年間スケジュールを出した**（`ONE_STANDINGS_TAB_REASONS` から `annual` を外した。天皇杯・オールスターの帯は B.PREMIER と同じ、EASL・FINALS の最終戦予定日・EASL の更新日は B.ONE では使わない〔`AnnualSchedule.tsx`〕。マジックナンバーが B.ONE で止まっている理由は514章）。**画面だけの変更でキー不変**
- 515章: 年間スケジュールの帯の文字（天皇杯・オールスター）が後ろのマスの塗りに隠れていたのを、文字の `z-index` を 1 にして直した（左の固定列は 2 で、その下に入る）。**画面だけの変更でキー不変**
- 516章: チーム詳細の**ラインナップ（オンザコート別・よく使われるラインナップ・スタメンの全パターン）と日程結果に詳細フィルタ**（選手スタッツタブと同じ `situationalAxes`・判定は `filterGameLogs`。試合を絞ってから索引・出場区間を足し直す。日程結果は選んでいるとき試合ログのある終わった試合だけ）。サイト全体の詳細フィルタの有無の一覧は516-2章。**画面だけの変更でキー不変**
- 517章: チーム詳細の**対戦相手別・Q別**と個人詳細の**試合ログ・Q別・On-Court Foreign・出場有無・対戦相手別**に詳細フィルタ（共通の部品 `src/lib/tabSituationalFilter.ts`。絞った試合ログを今の集計に渡すだけ。チームのQ別の順位はランキングと同じ条件、直近N試合＋試合区分のときは順位なし。出場有無はチームの試合で判定）。**画面だけの変更でキー不変**
- 518章: チーム詳細の**選手スタッツに「シチュエーション」**（個人詳細のシチュエーション別成績と同じ場面・同じ数え方。場面の一覧は `src/lib/playerSituationGroups.ts` の1か所で個人詳細と共通。試合区分 → 詳細フィルタ → 場面の順に絞る。選手スタッツタブの保存〔タブをチェックで選ぶ〕も足した）。**画面だけの変更でキー不変**
- 519章: **シチュエーション別に「バイウィーク」**（チーム詳細の勝敗・シチュエーション別成績・選手スタッツ、全チームスタッツのシチュエーション別、個人詳細。区切り・呼び名は条件別順位表と同じ部品 `src/lib/biweekSituation.ts` の `leagueBiweekPeriods`〔条件別順位表もこれを通す〕。材料は試合の概要＋結果だけの試合）。**画面だけの変更でキー不変**
- 520章: **バイウィークの区間の終わりを次のバイウィークまでに**（`leagueBiweekPeriods` の2つ目の引数を日程にし、取り込み済みの予定の試合の日付も合わせて区切る。条件別順位表・図解・シチュエーション別がそろって変わる。過去の季は不変）。**画面だけの変更でキー不変**
- 521章: **全選手スタッツに「シチュエーション」**（URL `sit`。場面の一覧・判定は個人詳細と同じ `playerSituationGroupDefs`。試合区分 → 詳細フィルタ → 場面の順に絞り、今の条件付きの経路で数える。読むのは詳細フィルタと同じ試合ログ＋日程）。**画面だけの変更でキー不変**
- 522章: 全選手スタッツの保存ボタンを見出しの行の右端に（`PageTitleRow`）・**場面を選んだときの掲載基準は「場面のチームの試合のうちの出場率」**（所属していた間のチームの試合。`gp` はそのまま効く・達成可能は使わない）。**画面だけの変更でキー不変**
- 523章: バイウィークの区切りのうち、空白に天皇杯・オールスター・EASL が入るものは呼び名を「天皇杯」「オールスター」「EASL」に（`src/lib/leagueBreakEvents.ts`＋**手で書く休みの台帳 `src/lib/leagueBreakLedger.ts` を優先**。新しい季は台帳に1行足す）＋**区切りをまたぐ区間**を後ろに足す（`spansBreak`。条件別順位表に重なりの注記）。**画面だけの変更でキー不変**
- 524章: **ランキング（シーズン成績・チーム／個人）の対象期間に「バイウィーク」の区間**（条件別順位表と同じ区切り・呼び名・またぐ区間。`src/lib/useLeagueBiweekPeriods.ts`。値は期間指定 `rng` として持ち、区間とちょうど同じ日付なら区間名で書く〔`biweekPeriodIndexOfRange`〕。1試合記録などの「試合の条件」には期間の軸が無く足していない）。**画面だけの変更でキー不変**
- 525章: **ランキングの保存画像で、選んだバイウィークの区間名を見出しの1行目（リーグと季）のすぐ下の行に**（同じ色・大きさ。保存画像のサブタイトルからは外す・画面の条件の行は変えない。`ConditionTitle` の `exportScopeExtra`）。ほかの場面はまだサブタイトル（**対象期間は609章で1行目の下へ移した**）。**画面だけの変更でキー不変**
- 526章: **表の並べ替えをサイト全体でそろえた**（項目名を押すと昇順・降順。印は `SortMark`、見出しは `SortTh`＋`src/lib/useTableSort.ts`。保存画像が別の部品を描くとき〔チーム詳細のラインナップ〕は並びを親かページの状態に持つ）。順位表・星取り表・勝敗表・年間スケジュール・対戦表・比較の表（行が項目）・合計や内訳の表には付けない。上位N件だけの記録の一覧は、順位はそのままで出ている行の上下だけを入れ替える。**表を足すときは並べ替えを付ける**。**画面だけの変更でキー不変**
- 527・528章: **チーム名の列の並べ替えは略称の読みのあいうえお順**（PC・スマホ同じ。旧名称の季は当時の略称。読みは `src/lib/teamNameReadings.ts`。`src/lib/teamLabel.ts` の `teamNameSortValue`／`teamReadingSortValue`。チーム名の列を足すときはこれを通す。略称を足したら読みも足す）。**画面だけの変更でキー不変**
- 539章: **Scoring の表の並びとまとまり**（ショットゾーン〔PAINT2・MID2・PC〕→チーム内シェア→得点内訳→アシスト・セルフ→ショット分布。見出しの上の段と縦の線。チームの PAINT2・MID2 は Misc から Scoring へ。並びと印は `src/lib/scoringGroups.ts`・段は `ScoringGroupRow.tsx`。**Scoring の列を足すときは `scoringGroups.ts` の一覧にも足し、列を作り直すときは印 `group` を落とさない**。**画面だけの変更でキー不変**）
- 540章: 2026-27 登録区分の訂正（長崎のチェ ジュンヨンを外国籍からアジア特別枠へ。386章と同じ3か所）。**保存キーが変わる**
- 545章: **個人詳細の保存の窓で表の種類を選べる**（シーズン別成績・Q別・試合ログ・対戦相手別。`ExportChoice.variants`）、試合ログ・対戦相手別・通算成績を保存できる。**Traditional・Advanced は1枚、ほかは表が1,600px（CSS）を超えるとき列で複数枚に分ける**（`src/lib/exportColumnSplit.ts`。見出し「（2/3）」・ファイル名 `_2of3`）。検証は `npm run validate:export-column-split`。**画面だけの変更でキー不変**
- 547章: 図解「年齢分布」の**「退団した選手」**（初期値「除く（在籍中のみ）」・URL `ros=all`。今の名簿 `current-roster` で外す。対象期間が最新の試合を含まない・名簿が無い・シーズンが違うときは外さず理由。`src/lib/figureRoster.ts`）。547-2章: **シーズンの最終戦が終わった夜の名簿を `data/final-rosters.json.gz` に固定**（夜間の `scripts/freeze-final-roster.ts`。固定済みは上書きしない・新しい試合が載ったときだけ写し直す。画面は固定があればそれを使う。元データで集計は読まない。検証は `validate:final-roster`）
- 548章: **ランキング（チーム・個人のシーズン成績）の見出しで、Q別・前後半を見出しの頭に出す**（「4Q ネットレーティングランキング」。条件の行からは外す。試合全体・クラッチタイムは今までどおり。ファイル名は変えない。`makeRankingTitle` の `periodHead`・`periodTitleHead`）。**画面だけの変更でキー不変**
- 549章: **Q別・前後半を見出しの頭に出す、を保存画像のほかの場所へ広げる（1回目: 図解8つ・全チームスタッツ・全選手スタッツ・1試合記録ランキング）**。`ConditionTitle` の `periodHead`（`periodTitleHead` の結果）で、見出しの頭（範囲のあと。登録区分があるときは `periodHeadAfter` でそのあと）に付け、条件の行（画面・保存画像）から外す。条件の行に同じ区分が無いときは付けない。ファイル名は変えない。**画面だけの変更でキー不変**。2回目（チーム詳細〔シーズン別成績・シチュエーション別・選手スタッツ・日程・ラインナップ3種・Time to Shot〕・選手詳細〔シーズン別・シチュエーション別・アシスト〕・1試合のページ〔ボックススコア・ラインナップ別・ショットチャート〕・チームのシチュエーション別・ラインナップのランキング・ラインナップ検索）も同じ決まりで適用済み。`periodHeadAfter` は区切りの空白まで含む文字列（「日本人 」「チーム名　」）。**比較ページは対象外**（保存画像では見出しの名前の行を隠していて、頭に付けても出ないため条件の行に残す）。見出しだけで条件の行のないショットチャート（チーム詳細・選手詳細）も対象外。ベン図の保存ファイル名にも区間を入れた（末尾に「_4Q」。試合全体は今のまま）
- 550章: チーム詳細の概要に**「区間ごとの得点 上回り／下回り」**（550-2章で「Q別・延長リード状況」から別の表に分けた。1Q〜4Q・前半・後半・延長で、その区間だけの得点が上回った／同点／下回った試合の勝敗。`src/lib/periodLeadRecords.ts`。試合ログの区間の得点から。延長は同点の行なし・分母は延長のあった試合。検証は `npm run validate:period-lead`）。**画面だけの変更でキー不変** 550-3章: 3つの表（概要の2つ＋シチュエーション別勝敗タブ）の列幅・文字・色づけは `SituationGroupsTable.tsx` と `index.css` の `.situation-grid` の1か所（表の幅は760px固定）。区間の勝ち負けの判定は `periodResult.ts` の1か所。
- 551章: チームのページの**「シチュエーション別勝敗」タブ**（`view=situationRecord`。条件を1つ選ぶと全チームの試合数・勝敗・勝率・試合割合。旧「シチュエーション別」は「シチュエーション別成績」に改名・URL不変）。条件の一覧は `src/lib/situationalRecordGroups.ts` の `buildSituationalRecordGroups`（チーム詳細と共通）、区間ごとの勝ち負けの判定は `src/lib/periodResult.ts`。検証は `npm run validate:situation-record`。551-2章: 試合数の列は「該当試合 / 全試合」（5 / 13）。**画面だけの変更でキー不変**
- 552章: **保存画像で、写し取ったページに CSS が届かないときの保険**（古い画面でデプロイ後に保存すると、見出しが二重・傾向線が途中から等に崩れた。`src/lib/exportStyles.ts` が画面側の CSS のルールを埋め込んで補い、補えなければ失敗にして「ページを読み直してください」と出す）。**画面だけの変更でキー不変**
- 553章: チーム詳細の**「プレイタイムライン」タブ**（ラインナップと日程・結果の間。平均点差の折れ線＋選手ごとの1分ごとの濃淡。`src/lib/playTimeline.ts`・`PlayTimelineView.tsx`・`TeamPlayTimelineTab.tsx`）。新しい導出データ `margin-timeline.json.gz`（得点の時刻と点数。`shared/marginTimeline.ts`・`scripts/aggregate-margin-timeline.ts`）。リーグ平均の線は出さない（対称な条件で必ず0のため）。過去のシーズンの退団はリーグ内の移籍だけ判定・欠場は加入前の試合も数える。検証は `npm run validate:play-timeline`。**保存キーが変わった**（allKey は設計書の553章）
- 554章: チーム詳細のタブの名前を**「プレイタイム」**に（中の題・用語集は「プレイタイムライン」のまま）。プレイタイムラインのマスを**30秒刻み**に（スマホ幅で延長を出したときだけ1分刻み）。**複数選択の欄（`FilterBar.tsx` の `MultiSelectContent`）の列の幅は、いちばん長い選択肢から決める**（112px固定だと選手名が重なる）。`validate:one-league-data` は開催前のオールスター等（両チームともクラブでない試合）も除く。**キー不変**
- 555章: 「プレイタイム」タブの中の題・保存画像の題・ファイル名・用語集を**「時間帯別プレイタイムと平均点差」**に（タブ名はそのまま）。長い題がスマホ幅ではみ出すときは `ConditionTitle` の `breakAfterName`（クラブ名の後ろで折り返す）。スマホ幅から保存した画像の時間軸のずれも直した。**キー不変**
- 556章: **画面に出す表記は「プレータイム」**（「プレイタイム」は使わない）。チーム詳細のタブ名は「プレータイム」、中の題・保存画像・ファイル名・用語集は「時間帯別プレータイムと平均点差」、PACE の計算式も同じ。554・555章の表記を置き換え。コメント・コードの中の名前・URL の値・「出場時間」はそのまま。**キー不変**
- 557章: チーム詳細の**ラインナップタブの保存ファイル名に条件**（初期状態から変えたものだけ。検索は選んだ選手の名字を常に入れる）・ファイル名の上限を**ラインナップとプレータイムだけ230バイト**（`WIDE_FILENAME_MAX_BYTES`。ほかは150）・プレータイムの保存画像の長い選手名は切れるときだけ字を小さく。**画面だけの変更でキー不変**
- 558章: **比較（比較ページ・チーム詳細／個人詳細の比較タブ）の対象期間に「バイウィーク」の区間**（枠ごとにその季の区間。ランキングと同じ `useLeagueBiweekPeriods`・値は期間指定 `rng`）。区間だけの枠は個人の順位もランキングと同じ集計で出す（`playerCompareRank.ts` の `useCompareSectionRanking`。EFF・PER は出さない。EFF は559章で出すようにした）。**画面だけの変更でキー不変**
- 559章: **ランキング（個人・シーズン成績）の EFF は、条件を選んでいるときは選んだ試合・区間の値**（試合数・詳細フィルタの EFF の判定も同じ。条件なしは players.json の値のまま）。**PER はシーズン全体の値しか無いので、条件を選んでいる間は選べない**（詳細フィルタの PER も使わない）。区分が途中で変わった選手の足し直しのときは、PER の表の下に「PERはシーズン全体の値です」。比較ページの区間の順位に EFF を足した。**画面だけの変更でキー不変**
- 560章: **チーム詳細のラインナップタブの試合種別の初期値をレギュラーシーズン**に（出た試合があるのにレギュラーが無いときだけ合算）・**「対象の試合」で on4 が可能だった試合だけ**（判定・呼び名は `src/lib/on4Core.ts` で全チームスタッツと共通。オンザコート別と5人組の2つの表に効き、ラインナップ検索には効かない）。保存ファイル名は種別の付かないものが「レギュラーシーズン」（以前は合算）。**画面だけの変更でキー不変**
- 561章: 「対象期間」の**前半戦・後半戦**（`src/lib/seasonHalves.ts`の1か所。30戦目まで／31戦目から。**2019-20〜2021-22（B1・B2）は各チームの試合数の半分**。呼び名「前半戦（〜30戦目）」「後半戦（31戦目〜）」／その3季は「（前半分）」「（後半分）」。移籍した選手は試合ごとの所属チームで分ける。md も同じ。ランキング・条件別順位表・図解は561-4章〔図解と条件別は `useHalfRange`〕。`situationalFilterLabels` には `season` を必ず渡す。検証は `npm run validate:season-halves`。**画面だけの変更でキー不変**）
- 562章: **チームの LIVETOV・LIVE TOV%・DEADTOV・DEAD TOV%** をランキング（シーズン成績・歴代）・全チームスタッツ・図解（散布図・ベン図）・比較のリーグ平均に（B.PREMIER〔旧B1〕の2023-24以降）。DEAD と区間の LIVE は**公開用ビルドが毎回作る `dist/data/parts/tov-balls/{season}.json.gz`**（`vite.config.ts` の `tovBalls`・`scripts/lib/tovBallsBuild.ts`。`data/` には書かない）。この項目を使う画面だけが読む（`src/lib/tovBalls.ts`）。**分類不能はどちらにも入れない**。登録区分・記録の無い季は「-」と理由。Forced TOV の「ライブボール（参考）」は「ライブボール（LIVETOV）」に改名。検証は `npm run validate:tov-balls`。**画面だけの変更でキー不変**
- 567章: **選手詳細の「表示するチーム」（すべて／各チーム／合算）**。シーズン中に2チーム以上で出場した選手だけに出し、全タブ・保存画像・md に効く（`src/lib/playerTeamSelect.ts`。選んだチームの試合ログだけを今の集計に渡す）。同じ項目のセルのまとめ（`mergedRows.ts`）、ショットチャートは合算でも印ごとにその試合の所属チームの色、試合ログはチームごとの先頭に見出しの帯。**画面だけの変更でキー不変**
- 570章: **保存画像の写真・ロゴは、未読み込みのものを保存のときに読み込んでから描く**（`src/lib/exportImageLoad.ts`。8秒の上限・読めない写真は「NO PHOTO」。写真は `PlayerPhoto` を通す・保存の枠の中で CSS の背景画像に写真を使わない）。**画面だけの変更でキー不変**
- 574章: 1チームだけの選手の**シチュエーション別成績の保存画像**で、長い項目名が「勝敗」の列に重なる不具合を直した（列を名前の長さに合わせる `save-wide-label` を常に付ける）。**画面だけの変更でキー不変**
- 575章: **場面・バイウィークの区間・前半戦と後半戦の出場率の分母は「今のチームの全試合」**（533章の決定を12/28に変えた。その対象の試合の中で最後に所属したチームが終えた全試合で割る。出場は両チームの合計・上限100%。途中加入の選手は加入前の試合も分母。計算は `src/lib/playerSituationScope.ts` の `playerTenureScope` の1か所。シーズン全体・クラッチタイムの出場率は別の数え方のまま。日付の期間指定・会場・ポストシーズンは582章で同じ数え方にした。場面で移籍した選手の割合が極端になる例は575-4章）。**画面だけの変更でキー不変**。**成功数の基準の判定は580章で変えた**
- 576章: **ランキング（個人・シーズン成績）の「対象◯名」は、すべての条件で絞ったあとの、順位の表に並ぶ人数**（`RankingsPage.tsx` の `targetCount`。試合ログを読み終えるまでは人数を出さない）。**Career・Profile は登録選手全員の人数のまま**（173・175章の決定）。順位と数字は変わらない。**画面だけの変更でキー不変**
- 577章: **順位表「条件別」の一番右の「対戦相手の強さ」**は、勝敗の列と同じ試合の相手の勝率の平均（過去の季は最終の勝率。計算は `src/lib/opponentStrength.ts` の `computeOpponentStrengthByTeam` で通常の順位表と共通。「◯位」は全クラブの中で強い順）。**色はほかの列と逆向きで、低い下位3つが緑・高い上位3つが赤**
- 578章: **「対象期間」（前半戦・後半戦・期間指定・バイウィークの区間）を、ランキングの1試合記録・勝負所・アシストペア・達成記録・On/Offと組み合わせにも**（共通部品 `src/lib/useGameRecordRange.ts`。絞り込みは `gameRecordQuery.ts` の `matchesGame` の1か所）。全チームスタッツとチームのシチュエーション別成績の対象期間にはバイウィークの区間を足した。**直近N試合は出さない・歴代と通算では欄を出さない・達成率の「85%以上に出場」は選んだ期間の中だけで数える**（分母は575章と同じ）。検証は `npm run validate:game-record-range`（後ろにシーズンを書くと分けて流せる）。**画面だけの変更でキー不変**
- 579章: **B.ONE の年間スケジュールに 2026-27 の FINALS（2027-05-21〜24。`data/annual-calendar.json` の `oneFinalsEnd`。各ラウンドの帯と EASL は足さない）**と、**505621 の神戸 #1 の氏名（ラウル・アルキンズ）を画面専用の一覧 `src/lib/screenNameFills.ts` で補う**（過去シーズンを作り直すときに、集計でも使う一覧へ移す）。14得点は個人成績に入っている。**画面だけの変更でキー不変**
- 580章: **ランキング（個人・シーズン成績）と比較ページの「FTM 1.0以上」などの成功数の基準は、対象期間・場面・スタメン／ベンチを選んだとき、選んだ試合だけの1試合平均で判定**（575-3章の決定を12/28に変えた。FT%・3P%・FG%・2P%。判定は `playerRankingEligibility.ts` の `meetsExtraRule` の1か所）。**1Q や前半などを選んだときは、その Q ではなく1試合全体の成功数で判定**（基準の数字が1試合あたりの本数のため）。延長・クラッチタイムは成功数の基準を使わない。**画面だけの変更でキー不変**
- 581章: **図解（選手）の「ランキング◯位以上」「強調（ランキング上位）」も、個人ランキングと同じ成功数の基準で順位を付ける**（項目名の書き方の違いで一度も効いていなかった）。**ポストシーズンだけを選んだときは、ポストシーズンの1試合平均で判定**（ランキング・図解。選んだ試合で判定するかは `playerRankingEligibility.ts` の `extraRuleUsesSelectedGames` の1か所）。合算はレギュラーシーズンの値のまま。**図解とランキングは出場率の数え方が違うので、順位が付く人数が少し違うことがある**（581-5章）。検証は `npm run validate:player-figure-filter`。**画面だけの変更でキー不変** **出場率の数え方の違いは582章でそろえた**
- 582章: **ランキング（個人・シーズン成績）と図解（選手）の出場率の数え方をそろえた**。ポストシーズンだけ・ホーム／アウェイ・日付の期間指定は**選んだ試合の中**（出場÷最後に所属したチームの、条件に当てはまる全試合）、直近N試合は常にシーズン全体。どの試合で数えるかは `src/lib/playerSituationScope.ts` の `ratioScopeOf` の1か所。**合算のとき、図解はポストシーズンも数え、ランキングはレギュラーシーズンだけ（ユーザーの決定で今のまま。残したものの一覧は582-3章）**。散布図の縦軸の名前・人数・写真の重なりは `PlotCounts.tsx` の `PlotHead`。**ランキングは多くの選手の試合ログを、公開用ビルドが毎回作る1つのファイル `data/parts/player-logs/{season}.json.gz` から読む**（`vite.config.ts` の `playerLogs`・`src/lib/playerLogsBundle.ts`。読めなければ選手ごと。`data/` には書かない）。検証は `npm run validate:player-logs`。**画面とビルドだけの変更でキー不変**
- 583章: **ランキングの5つの直し**。①個人のクラッチタイムの最初の基準は「出場率85%」＋「クラッチタイム出場率50%」の両方（479章の決定を変えた）②アシストペアに項目（得点／アシスト数）と平均（÷ともに出場した試合。平均だけ85%以上）。アシスト数は公開用ビルドが作る `data/parts/assist-counts/{season}.json.gz` から読む ③**観客動員の前シーズン比較だけは「同じホーム試合数の時点」と比べる**（`sameCountPreviousRows`。レギュラーとポストは別々に数をそろえる。ほかのチームランキングは前季の全試合のまま）④シーズン成績に「シチュエーション」（`src/lib/rankingSituation.ts`。URL `sit`・`sitmin`。歴代・Shooting・Profile・Career・PER は対象外）⑤トップスコアラーの丸は、開いた順番によらず36px。**`.ratings-point` の大きさを図ごとに変えるときは `.ratings-point.◯◯` と強く書く**。残したものとほかのランキングの調査は583-6章。**画面とビルドだけの変更でキー不変**
- 584章: **前シーズン比較で、前季に別のリーグ（B1とB2の間）にいたチーム・選手の値を出す**（ランキングの観客動員・シーズン成績のチームと個人。218章・504章・583-3章の「-」をユーザーが12/29に変えた）。前季に「※」・表の下に注記。**シーズン成績は参考値で差は灰色、観客動員だけ緑・赤のまま**。前季に両方のリーグでプレーした選手は選んでいるリーグの値だけ（IDで判定）。「差」で並べたときは※の行を「参考」として後ろにまとめる。**B2 に記録が無い項目・リーグで数え方が違う条件（Shooting・Forced TOV・LIVE／DEAD・分けた登録区分・地区・外国籍の人数）は「-」で、判定は `src/lib/otherLeaguePrev.ts` の1か所**。もう一方のリーグのデータは該当がいるときだけ読む。**画面だけの変更でキー不変**
- 585章: **チームを選ぶ欄は公式サイトと同じ都道府県番号順**（`src/lib/teamOrder.ts` の1か所。`sortByTeamOrder(一覧, ID, シーズン)`、複数の季をまとめた欄は null）。**チームを選ぶ欄を足すときは必ず通す**。順位表・表・図など数字や順位の並びには使わない。クラブが増えたら一覧に本拠地の位置で足す（`npm run validate:team-order`）。**画面だけの変更でキー不変**
- 586章: **公式の選手IDの訂正**。①2021-22 B2 の西宮の8試合で、ハインズの記録に付いていた渡邉 飛勇のIDを直した（`scripts/lib/playerIdCorrections.ts`。584章の除外 `WRONG_PERSON` は外した）②**同じ人に選手IDが2つあった3人（德川 慎之介 8666・クリス・オトゥーレ 26909・青木 龍史 26876）を今のIDにまとめた**（一覧は `shared/mergedPlayerIds.ts` の1か所。シーズン・チーム・名前がすべて合う行だけ、取り込みで直す。名簿の取得・古いURLの移動も同じ一覧を見る）。元データを直さず画面で足す `PLAYER_ID_ALIASES`（島﨑 輝）とは別。根拠・戻し方は586-2章。検証は `npm run validate:merged-player-ids`。**選手の一覧が変わるので全シーズンの保存キーが変わる**
- 587章: **条件別順位表の「残り試合数」は、相手の最新勝率の条件（対5割未満・5割以上・6割以上）でも出す**（これからの試合の相手の今の勝率で数える参考値。表の下と保存画像に「※」の注記。試合時点の勝率は「-」のまま）。`computeRemainingCount`・`upcomingGamesInRange`。検証は `validate:conditional-situational`。**画面だけの変更でキー不変**
- 588章: **反則ポイントの出場停止を毎日の自動更新で取り込む**（416章の「手で更新」を変えた。前回の続きから確かめ、はっきり読めてその日の試合に結び付く発表だけを足す。失敗しても試合データの更新は止めない。自動で足す条件は588-3章、要確認の片付け方は588-4章、**自動化の戻し方は588-7章**）。要確認は Issue（題名・発表日・リンク・理由だけ）。台帳の誤り2件（2025-26 鹿児島の飴谷・2020-21 熊本のオルトン）も直した。検証は `npm run validate:penalty-auto`。**台帳の直しで保存キーが変わった**（自動の取り込みでは過去シーズンのキーは変わらない）
- 589章: チーム詳細の**日程結果・シチュエーション別成績の Advanced に FTR・OR%**（TOV% の右。列は `teamGameTableColumnsFor`・相手のDRは `withOpponentDreb`。比較の表は別の定義を持つので `teamBoxscoreColumnsFor` には足さない）。**画面だけの変更でキー不変**
- 590章: 保存画像の中では `.sticky-header-scroll-bar`・`-clone` を `visibility: hidden`（棒が見出し行の上に描かれて上半分が欠けていた。`display: none` は画像の幅が変わるので使わない）。**画面だけの変更でキー不変**
- 591章: **シーズンの選手名は、2026-27 以降は「そのシーズンで最後の試合の名前」**（途中で登録名の表記が変わった選手。同じ日は試合IDの大きいほう。決めるのは `shared/playerName.ts` の `nextSeasonName` の1か所。シーズンのショットチャートの印は `withSeasonShotNames`）。**2025-26 以前は公開済みの名前のまま**（表記が2つある31件の一覧は591-3章）。試合詳細はその試合の表記のまま。検証は `npm run validate:season-player-names`。**保存キーが変わる**
- 592章: **ブラウザの上限を超える保存画像は倍率を自動で下げる**（`canvasLimitsFor`。面積 268,435,456・1辺は Chrome 系 65,535／ほか 32,767・iPhone は今までどおり。収まる画像は不変）。**まとめて保存は1枚が失敗しても残りを保存し、作れなかったタブ名を知らせる**（`ExportImageButton`）。**画面だけの変更でキー不変**
- 594章: **開く窓（`FilterBar` の `PopoverShell`）は左右どちらも画面の中に開く**（そろえ方の判定は同じで、はみ出すときだけ `translateX` でずらす）。**図解の「強調するクラブ」はサブタイトルに出さない**（ユーザーの決定。保存ファイル名には付ける＝`fileLabels`）。**画面だけの変更でキー不変**
- 595章: **ラインナップの表の下の説明（`LINEUP_PROFILE_NOTE`）は年齢の基準日だけ**（ユーザーの決定。平均の取り方・身長の値・「（4人分）」は用語集の `LineupProfileGlossary`）。**「強調」の窓の説明は、クラブだけの窓は「選んだクラブを強調します…」**。**画面だけの変更でキー不変**
- 596章: **選手名を2行に折り返す位置は名前ごとに1か所**（画面と保存画像で同じ。一覧は `src/lib/nameLayout.ts` の `PLAYER_NAME_BREAKS`〔名前の中の「/」が位置〕。一覧に無い名前は最初の「・」の後ろ、「・」が無ければ最初の空白、「ジュニア」「Jr.」などは名字と離さない。**違う位置で折りたい新しい選手だけ一覧に1行足す**）。入らないときはまず字を小さくし、下限でも入らないときだけさらに折る。**画面だけの変更でキー不変**
- 597章: **図解の散布図4つ（選手・チームの散布図、ORtg・DRtg、日本人・外国籍の得点）に「傾向線」の欄**（`tl=on`・初期は「なし」。`src/lib/figureTrend.ts`・`src/figures/TrendLine.tsx`・`npm run validate:figure-trend`）。**平均線と同じ選手・チームで計算**（ORtg・DRtg と日本人・外国籍の得点は、地区で絞ってもリーグ全体）。**保存画像では SVG に画面の px が書き込まれるので、枠に合わせて伸びる SVG は `100% !important` に戻す**（`TrendLine.css`。勝率の図のずれも直した）。**画面だけの変更でキー不変**
- 598章: **保存画像のチームの欄を「ロゴ＋正式名称／チームカラー＋略称／チームカラー＋正式名称」から選べる**（順位表・条件別・外国籍人数別・シチュエーション別2つ・全チームスタッツ。チームのランキングは「ロゴ あり／なし」に「チームカラー＋略称」を足した。「ロゴ なし」は変えない＝ユーザーの決定）。画面とロゴ版の画像は不変。部品は `SaveTeamChip.tsx`・`src/lib/exportTeamChip.ts`・`RankedList` の `saveAbbr`。**チームが1行ずつ並ぶ表を足すときは、チームの列に `SaveTeamChip`・保存の部品に `teamLabels` を付ける**。**画面だけの変更でキー不変**
- 599章: **全チームスタッツの保存画像の直し2つ**（Time to Shot の「項目の名前（日本語）」の一覧は画像に出さない／Forced TOV のリーグ平均の「データあり試合数」は「-」）。**保存する範囲に `<details>` を置くときは `export-hide` を付ける**（閉じていても画像には中身が重なって描かれる）。**画面だけの変更でキー不変**
- 600章: **選手を選ぶ欄（比較ページの「選手」・図解の「強調」の「選手」）は、チームを押すと選手が開く形**（共通の部品 `src/components/PlayerTeamPicker.tsx`。並びは281章の `playerPickerOrder.ts`。**選手を選ぶ一覧を足すときはこの部品を使う**）。ラインナップ検索とショットチャートの選手選びは変えない（ユーザーの決定）。開く窓（`PopoverShell`）は、中を操作中に Esc で閉じると元のボタンに戻る。**画面だけの変更でキー不変**
- 601章: **順位表のタブの整理**。推移の4タブは「推移」1つにし、中の「順位／勝ち星／勝率／貯金」で選ぶ（**URL の `tab` は前の4つの値のまま**）。全チームスタッツの Streaks は順位表の**「連勝・連敗」タブ**（`tab=streaks`・`StreakStandings.tsx`）へ移し、`#/teams?tab=streaks` は転送（`streaksTab.ts` の `movedStreaksUrl`）。チーム詳細の Streaks はそのまま。**画面だけの変更でキー不変**
- 602章: **割合の横棒グラフ（`ShareBarChart.tsx`）の数字は、実際の文字の幅で決める**（「割合 (内訳)」→割合だけ→出さない。広い画面と保存画像は黒い縁取りまで、スマホ幅は文字そのものが入るか）。帯の最小の幅の条件も残す。**画面だけの変更でキー不変**
- 603章: **割合の横棒グラフの行の見出し（スマホ幅の選手名）は、欄に入らないときだけ形を変える**（`fitRowName`。`nameLayout.ts` の折り返しの位置があれば2行、**名字だけでは折る位置が決まっていない長い名前は、欄に入る大きさまで文字を小さくする**）。**画面だけの変更でキー不変**
- 604章: **2026-27以降だけの表にも TF（TF1＋TF2）を出す**（並びは TF・TF1・TF2・FLAG・DISR・DQFOUL。16-8章の決まりを TF だけ変えた。**ファウルの列を選ぶときは `ruleChange.ts` ではなく `src/lib/foulColumns.ts` を使う**）。新旧の季が並ぶ表では今季の TF に順位を付けない。**選手のQ別・前後半・延長・クラッチタイムの TF1・TF2・FLAG・DISR は値なし（「-」）で、項目・条件にも選べない**（選手の区間の合計は `seasonPeriod.ts` の `sumPlayerPeriodTotals` を通す）。検証は `npm run validate:tf-total`。**画面だけの変更でキー不変**
- 605章: **端数の表示をそろえる**（Shooting の率は元の本数から四捨五入した値と同じにする。**チームの成績の列の差は、四捨五入して0なら符号なしの「0.00」**）。**チームの成績の列の差を書くときは `format.ts` ではなく `src/lib/signedFormat.ts` の `formatSigned` を使う**（`format.ts` は保存キーの対象）。個人の表・順位表・ラインナップなどはそろえていない。40試合の1試合平均が0.01低く出る件は未対応（直すとキーが変わる）。**画面だけの変更でキー不変**
- 606章: **図解（チーム）の年齢分布・シュート成功率・Four Factors・ファウルの保存画像でも、598章の「チーム」3択を選べる**。ロゴ版の画像は不変。**欄に入らない正式名称だけ字を小さくし、12px より小さくなるなら2行にする**（`exportTeamChip.ts` の `fitChipsInFixedCells`）。図を切り替えると選択は初期に戻る。**図解にチームが1行ずつ並ぶ図を足すときは、チームの欄に `SaveTeamChip`・`save-team-cell`、見出しに `save-team-head`、保存の部品に `teamLabels` を付ける**。**画面だけの変更でキー不変**
- 607章: **全チームスタッツの Shooting・Forced TOV・On-Court Foreign（数値の表）にも上位3＝緑・下位3＝赤**（`teamTierColors.ts` の `withValueTierColors`。opp は Shooting・Forced TOV とも少ない＝緑、On-Court Foreign は良し悪しなしで多い＝緑）。**この3つの表だけ、同じ値が5チーム以上並んだらそのチームは塗らない**（ユーザーの決定）。保存の窓は「On-Court Foreign（棒グラフ）」「（数値の表）」、Forced TOV の「データあり試合数」は「G」に。**画面だけの変更でキー不変**
- 608章: **チーム詳細の Forced TOV「自チームが記録」は少ない順・少ない＝緑**（455・464章の多い順・多い＝緑を変えた。奪った側は多い＝緑のまま）。両方の行で、同じ値が5チーム以上なら色なし（順位は出す）。順位は合計の件数。この表の「データあり試合数」は「G」にして区分のすぐ右へ（対戦相手別・md は変えない）。**画面だけの変更でキー不変**
- 609章: **保存画像の見出しのシーズンの行の下に、対象期間（直近◯試合・前半戦と後半戦・期間指定・バイウィークの区間）を出す**（保存画像の条件の行からは外す。`conditionLabels.ts` の `rangeScopeLabel` を `ConditionTitle` の `exportScopeExtra` に渡す）。**期間が効かない項目（個人ランキングの Shooting・Profile・Career など）では渡さない**。図解で対象期間と場面が同じ言葉なら1回だけ。比較ページは全員が同じ期間のときだけ（チーム名の下にも残る）。全選手スタッツ・チーム詳細・個人詳細・条件別順位表は対象外。**画面だけの変更でキー不変**
- 610章: **個人の通算記録の「合計／平均」**（URL `agg=avg`、下限 `cmin`）。平均用のファイル `data/parts/career-totals.json.gz` は**公開用のビルドと確認用サーバーが作り、`data/` には書かない**（`careerTotalsBuild.ts`）。スライダーの範囲と最初の値は `careerTotalsFile.ts` の `careerMinRange` だけで決め、会場・試合種別を変えると最初の値に戻す。TOV・ファウル・被ブロックは少ない人が1位、多い人が1位の項目では0.00の選手を並べない。丸めは整数だけで行う。検証は `npm run validate:career-average`（ふだんは代表の組み合わせ。**集計や絞り込みを変えたら `-- --full`**）。**画面とビルドだけの変更でキー不変**
- 206章: 集計結果（導出データ）はコミットせず、デプロイのときに元データから作る（データの仕分け、`npm run build:data`、キャッシュ）
- 155章: ペイント内外（Mid-range）は公式の区分（インサイドペイント／アウトサイドペイント）で数える
- 529章: **サイト上部の検索（選手・チーム）**。一覧 `data/search-index.json.gz` は公開用のビルドと確認用サーバーで `vite.config.ts` が作る（`scripts/lib/searchIndexBuild.ts`。抜き出すだけ・`data/` にコミットしない）。検証は `npm run validate:site-search`。**キー不変**
- 530章: **サイト上部は全ページ同じ形**（`src/components/AppHeader.tsx` と `index.css` の「サイト上部」だけで決める。`data-design` などのページの条件で上部を変えない。上部に足すボタン・選択は `header-control`）。虫めがねは明暗の切り替えの左隣。検証は `npm run validate:header`。**キー不変**
- 531章: **図解の対象期間に「バイウィーク」の区間**（対象期間の選択欄がある図すべて。ランキングと同じ区切り・呼び名・値〔期間指定の日付〕。部品は `src/figures/figureBiweek.ts`。保存画像は季の行の下に区間名〔525章の形〕）。年齢分布・最強ラインナップ・地区間の対戦数は対象期間が無く足していない。**画面だけの変更でキー不変**
- 532章: **図解（チーム7つ）に「シチュエーション」**（URL `sit`。場面・判定はチーム詳細・全チームスタッツと同じ `buildTeamSituationGroupDefs`、数え方は全チームスタッツのシチュエーション別タブと同じ〔場面の試合×対象期間・試合区分〕。`src/figures/figureSituation.ts`。保存画像は季の行の下に「区間名／場面名」）。選手の図・ファウル・年齢分布・最強ラインナップは足していない（一覧は532-1章）。**画面だけの変更でキー不変**
- 533章: **図解（選手4つ）に「シチュエーション」**と、場面・バイウィークの区間を選んだときの**出場率は所属していた間のチームの試合のうち場面・区間の試合**で判定（全選手スタッツ・図・ランキング個人で共通の `src/lib/playerSituationScope.ts`。今の所属はシーズンの終わりまで所属とみなす）、**バイウィークの区間の並びは時期の順**（またぐ区間は最後にまたいだ区間のすぐ後ろ。キーは番号 `no` のまま。`validate:biweek-order`）。**画面だけの変更でキー不変**。**出場率の分母は575章で変えた**
- 534章: **図解（チーム）の年齢分布に「対象期間」（バイウィークの区間を含む）と「シチュエーション」**（選んだときだけ選手・チームの試合ログを読み、図解（選手）と同じ `buildPlayerFigurePoints`〔`withKeys`〕で数える試合と出場率を決め、索引の行をその試合に絞って平均出場時間を数え直す〔`figureAge.ts` の `gameKeys`〕。初期値のときは今までどおり）。**画面だけの変更でキー不変**
- 535章: **バイウィークの区間の呼び名は、同じ休みを前後とも「休みが始まった月」で呼ぶ**（`situational.ts` の `buildBiweekPeriods`・`breakStartMonth` の1か所。オールスター・EASL・天皇杯は今までどおり。区間は名前で持たない〔番号・日付〕ので前の URL・保存した設定もそのまま開く。`validate:biweek-order` が重なり・前後の食い違いを見る）。**画面だけの変更でキー不変**
- 541章: **順位表のタブ名は「条件別」**（旧「条件別順位表」）。条件別・外国籍人数別は上位3位を緑・反対側の3位を赤（`tierClasses`。両方に当たるマスは緑。全クラブが同じ値の列は塗らない）。**画面だけの変更でキー不変**
- 568章: **試合詳細の保存画像1枚目のゲームリーダーは登録名のフルネーム**（2位・3位の区切りは「 / 」。入らないときはその名前・その行だけ字を小さくする。2行に分ける案は見送り。`Page1Keys.tsx`）。**画面だけの変更でキー不変**
- 569章: **達成記録の見出し・保存画像・保存ファイル名を日本語の呼び名に**（「20得点以上かつ10アシスト以上」「どれか」は「または」。`src/lib/thresholdTitle.ts`。FG% などの率と EFF は略称のまま。条件の欄・表の中・ほかのページは変えない）。折り返しは条件の切れ目だけ（`ConditionTitle.tsx` の `.title-unit`）。ファイル名の本体の上限は210バイト・時間は「∶」。**画面だけの変更でキー不変**
- 571章: **達成記録の表示の直し2つ**（名前の下の内訳の「%%」→「%」。写真ありの「達成時の年齢」の保存画像は `export-target-age` で値の列を172px・表を902pxに広げ、右端が欠けないようにする）。**画面だけの変更でキー不変**
- 572章: **推移の再生の時計の目盛りは、表示中のグラフの横軸に合わせる**（順位推移は `xa=games` が残っていても日付。試合数の長さを使って途中で打ち切られていた）。時計が1回に進めるのは1日分まで（別のブラウザのタブから戻っても飛ばない）。**画面だけの変更でキー不変**
- 573章: **達成記録の「選手の条件」**（身長・体重・年齢とキャリア12項目。URL `plc`。項目はシーズン成績ランキングと同じ `playerConditionItems.ts`。`src/lib/thresholdPlayerConditions.ts`・`useThresholdPlayers.ts`）。**集計が終わった行（1選手1行）を選手ごとに絞って順位を付け直す**（試合は抜かない＝連続記録が切れない・達成率が変わらない。しきい値が「どれか」でも必ず満たす）。シーズンの表はそのシーズンの値、通算・歴代は今の登録の値と今日の年齢。「達成時の年齢」では年齢の条件を使わない。登録の無い選手は外して人数を注記。検証は `npm run validate:threshold-player-conditions`。**画面だけの変更でキー不変**

## 作業の心得

- **確認用サーバーは作業場所ごとの設定で起動する**: 親フォルダの `.claude/launch.json` に、その作業場所の `vite.js` と root を指す設定（名前・ポートは作業場所ごとに別）を足してから `preview_start` する。足さないと、メインの `bleague-stats` を起動してしまう
- **メインの作業場所（`bleague-stats`）では、ブランチの切り替えを含めて作業しない。** 作業は、最新の `origin/main` から作った別の作業場所
  （`git worktree add`）で行う。調べるだけなら `git show origin/main:パス` を使う
  例外は、ローカルの `main` を `origin/main` に追いつかせる操作だけ。メインの作業場所で `git fetch origin` のあと `git merge --ff-only origin/main`（早送りできないときは自動で止まる。止まったら何もせず報告する）
- **新しい作業場所の `node_modules` は、ほかの作業場所へのリンクにしない**（`cp -Rc` でコピーする）。esbuildで作る処理
  （ピリオド別の索引・比較用のリーグ平均・一部の検証）が、リンク先の作業場所の `data/` を読み書きしてしまう（設計書283-8章）
- bleague.jpのJSON API（`v2_genius_contexts`、設計書2-1章）はブラウザ経由だとMixed Content
  制限で確認できない。データ構造を確かめるときはNode.js等のサーバーサイド環境から叩く
- 「無料」「自動更新」が絶対条件。DBは使わず、JSON静的ファイル＋GitHub Pages＋GitHub Actions
  が基本方針
- スクレイピングは個人利用の範囲に留める。リクエスト間隔を最低2〜3秒空け、並列アクセスしない
  （設計書2章）。bleague.jp への問い合わせは必ず `scripts/lib/throttle.ts` の createThrottledFetch を通す
  （ホストごとにプロセス全体で直列・最低間隔を共有。1回30秒の上限、5xx・通信の失敗だけ10秒待って1回再試行、4xxは再試行しない。
  設計書8-9）。夜間・30分おきの実行では、日程・ボックススコアの取得に失敗しても手元のデータのままコミットを続け、
  最後にジョブを失敗にして通知する（ジョブが失敗で終わっても、データの変更をコミットした回はデプロイする。変更の無い回はデプロイしない）
- 機能はティアA（確実）／B（要追加調査）／C（難易度高・試験実装）で整理されている（設計書3章・
  12章）。ティアCの機能は、精度が基準に届かなければ縮小・非表示にする前提で扱う
- 試合終了後21日間は該当試合を再チェックし、スタッツ修正（公式記録の後日訂正）に対応する
  （設計書8章）
- **データの持ち方（設計書206章）**: `data/` のファイルは、コミットに残す**元データ（A）**と、デプロイのときに元データから作る**導出データ（B）**に
  分かれる。仕分けは `scripts/lib/dataLayout.ts` が正。
  - A（コミットする）: 試合の生データ（`games/`・B.ONEは `one/games/`）、スポーツナビの記録（`yahoo/`）、日程（`schedule.json`）、選手マスタ・
    1月15日の固定（`season-profiles`）・在籍中の選手名簿（`current-roster`）・当時の名簿とポジション・地区・クラブの実績・賞・規則・選手履歴・
    見張りの一覧と前回の版・選手写真・ロゴ
  - B（コミットしない。`.gitignore` 済み）: シーズンごとの `players`・`teams`・`player-games/`・`team-games/`・`lineups/`・`team-stints/`・`games-summary` など
    と、全シーズンをまたぐ `seasons`・`player-careers`・`league-team-rankings`・`league-player-rankings`・`league-player-game-records` など
  - **集計や式（`aggregate.ts`・`formulas.ts`・`shared/` など）を変えたときは、再集計も導出データのコミットも要らない。** 次のデプロイが、変わったコードで
    作り直す（過去のシーズンは、集計のコードが変わると保存キーが変わり、そのデプロイで全シーズンを作り直す。時間は余分にかかる）。
    手元で画面や数値を確かめるときは `npm run build:data`（全シーズン＋全体、約1分）、`npm run build:data -- --season 2026-27`（そのシーズンと全体）を使う。
    `npm run dev` は、導出データが無ければ起動前に自動で作る
  - 過去シーズンの保存キーは、そのシーズンの元データ（バイト）・シーズンをまたいで読む元データ（`.json.gz` は展開したJSONの**内容**。gzipのバイトだけが違っても変わらない）・集計のコードから作る。**`current-roster` は含めない**（読むのは進行中のシーズンだけ）。`players-master` などが変わると過去シーズンは作り直しになる（設計書206-4章。マスタをシーズンごとに絞る案は見送り）。確認は `npm run validate:season-key`
  - 新しい種類のファイルを `data/` に足すときは、`dataLayout.ts` に A か B かを書き、B なら `.gitignore` の「導出データ」の並びも直す
    （`npm run build:data -- print-gitignore` の出力に置き換える）。`npm run build:data -- check-layout` が、仕分け漏れと `.gitignore` のずれを検出する
    シーズンごとの導出データを足したときは、`npm run dev` の自動作成（`--if-missing`）が、`SEASON_DERIVED_ENTRIES` のすべての有無で作成済みかを見るので、`dataLayout.ts` に書くだけでよい
    （作られないシーズンがあるものだけ `SEASON_OPTIONAL_DERIVED_ENTRIES` に書く。設計書219-7章）。**保存キーの対象のコードを変えると全シーズンの作り直しが起きる**ので、画面だけの変更は `shared/gameIndex.ts` など
    キーの対象（`npm run build:data -- code-files`）に触れない場所に置き、コミットの前にそのファイルが `code-files` に入っていないことを確かめる（`shared/gameIndex.ts`・`shared/gameIndexRead.ts` はキーの対象。画面側の索引の部品は `src/lib/gameIndex.ts`・`clutchQuery.ts`・`gameRecordQuery.ts` など）
  - 導出データを読む手元用のスクリプト（`scrape-club-honors.ts`・`scrape-wayback-profiles.ts`・`backfill-legacy-player-photos.ts`）は、先に `npm run build:data` を実行する
  - 更新ジョブ（`update-stats.yml`）は元データだけをコミットする。1月15日の固定の直前にだけ、今のシーズンの導出データを作る（コミットされない）。
    デプロイの導出データの作成が失敗すると、公開サイトは前の版のまま残り、実行の失敗として通知される
- コミットの前に、ビルド（`npm run build`）に加えて `npm run typecheck`（スクリプト用と画面側の両方）を実行し、
  エラー0件を確認する（2026-09-26）。集計・データの持ち方に関わる変更では、`npm run build:data` が通ること（導出データはコミットされない）と
  `npm run build:data -- check-layout` が通ることも確かめる（206章）
- **コミットの前に、全validateを通す**（2026-10-20 から正式な決まり。設計書278章）: `npm run build:data` のあとに `npm run validate:all`（`package.json` の `validate:` で始まるもの全部を順に流す。
  約12分。1本でも失敗すれば終了コード1で、失敗した検証の出力の末尾が出る）。一部だけ流すときは `-- --only dnp-rows,stat-names`、外すときは `-- --skip 名前`（名前は `validate:` を除いた部分）。
  **外している検証は無い**。「手で実行」と書いてある検証（`rookie-eligibility`・`pbp-order` など）も、データだけで動き（外のサイトに問い合わせない）、全体の実行時間に影響が小さいので含める
  （どれも2026-10-20時点で通る）。**`validate:` の名前で新しい検証を足せば、自動で一覧に入る**。外す必要が出たら `validate-all.ts` の対象から外し、その理由をここに書く。
  検証だけ・設計書だけの変更で、検証が触る範囲のコードを変えていないときも、決まりどおり流す（時間がかかるので、流せなかったときは報告に「流していない」と書く）。毎日の更新（30分おき・深夜）では流さない
- ステージ済みの `data/` に導出データ・仕分け外のファイルが混ざっていないかを確かめる `check-staged` は、**pre-commit フック（`.githooks/pre-commit`）が
  コミットのたびに自動で実行する**（`npm install` の `prepare` が `git config core.hooksPath .githooks` を設定する。クローンし直したあとも `npm install` で有効になる。
  CI では設定も実行もしない）。**`--no-verify` でフックを飛ばさない。** フックが失敗したら、ステージを直す前に、失敗の原因（どのファイルが混ざったか）を報告してから対処する
- **pushの直前に自動更新（`chore: update 20xx-xx stats`）が入ったとき**（2026-10-25 の決まり）: 取り込んだ変更が `data/2026-27`（現在のシーズン）だけなら、**validate:all の全件は直前の結果を使い、変更に関係する検証だけ流し直す**
  （`validate:all` が30分近くかかる日は、30分おきの更新が毎回入り、取り込んだ直後の状態では終わらないため）。報告には「validate:all の全件は、取り込み一つ前の状態での結果」と書く。`data/` の変更が現在のシーズン以外に及ぶときは、手順どおり全件を通し直す
- **出場停止の台帳（反則ポイント。設計書416・588章）は深夜の自動更新が1日1回取り込む**（`fetch-penalty-releases.ts --auto` → `build-foul-penalties.ts --season 今季`。試合データの push のあと）。はっきり読めない発表は足さずに「要確認」になり、GitHub の Issue（ラベル `foul-points-review`）で知らせる。片付け方: `docs/foul-points/releases/{id}.txt` を読み、`docs/foul-points/manual.json` に行を書く（対象外なら `"rows": []`）。次の深夜に反映される。すぐ反映するときと**過去シーズンの行**は、手で `npm run fetch:penalty-releases -- --reparse`（問い合わせない）→ `npm run build:foul-penalties` → `npm run build:data`・`validate:foul-points`。手で新しい発表を確かめるときは `npm run fetch:penalty-releases`（さかのぼる日は `-- --since 2026-10-20`）。自動で足す条件は `scripts/lib/penaltyAutoRead.ts` の1か所で、変えたら `npm run validate:penalty-auto`（過去の発表との照合）を通す
- **pushする時間は、毎時00〜15分か30〜45分**（2026-10-25 の決まり）。本番の30分おきの更新は cron-job.org が毎時22分・52分に起動する（GitHub 側の 07分・37分は予備）ので、その前後を避ける。深夜の更新（3:10ごろ起動・15〜25分）の間も避ける。直前に `git fetch` して origin/main に追いつかせてから push する
- **作業場所の確認用サーバーを `preview_start` で起動する手順**（2026-11-07 に確かめた）: `preview_start` が読む `launch.json` は、**セッションを開いたフォルダ（`10_Claude関連`）の `.claude/launch.json`** で、
  作業場所（`../bleague-stats-xxx`）の中の `.claude/launch.json` は読まれない（足しても `No server named …` になる）。このフォルダの `launch.json` はコミットされず、全作業場所で共通。
  作業場所用の設定は**そちらに足す**。`cwd` の指定は使えないので、node で vite を直接指定し、相対パスは `10_Claude関連` から数える。ポートは他の作業場所と重ならない値（5173〜5199 から空きを選ぶ。`--strictPort` を付ける）:
  `{ "name": "xxx-dev", "runtimeExecutable": "/opt/homebrew/bin/node", "runtimeArgs": ["bleague-stats-xxx/node_modules/vite/bin/vite.js", "bleague-stats-xxx", "--port", "5193", "--strictPort"], "port": 5193 }`。
  足したあとは `preview_start {name: "xxx-dev"}`（再起動不要）。起動したら `lsof -nP -iTCP:5193 -sTCP:LISTEN` と `ps -Ao pid,command | grep vite.js` で、コマンドの引数が自分の作業場所になっているか確かめる。
  `launch.json` を編集するときは、ほかのセッションの設定（`small-a-dev` など）を消さない（JSON として読み込んで足す）。片付けで自分の設定だけ消す。
  予備（`preview_start` が使えないとき）: 作業場所で `npx vite --port 5193 --strictPort`（Bash のバックグラウンド）で起動し、`preview_start {url: "http://localhost:5193/bleague-stats/"}` で開く。終わったら `pkill -f "vite --port 5193"` で止める。
  どちらでも、新しい作業場所は先に `npm run build:data` を流す（無いと画面にデータが出ない）。
- **確認用サーバー（`vite` など）は、使い終わったら止める**（2026-10-25 の決まり。動いたままの `vite` が CPU を使い続け、`validate:all` が約11分から約30分に延びた疑いがある）。**`validate:all` の前に、動いたままの確認用サーバーが無いか確かめる**
  （`lsof -nP -iTCP -sTCP:LISTEN | grep node`、`ps -Ao pid,pcpu,etime,command | grep vite`）。自分が起動していないものは、止める前にユーザーに報告する
- `.github/workflows/` のファイルを変えたときは、**pushの前に** `actionlint .github/workflows/*.yml` を通し、エラー0件にする（未導入なら `brew install actionlint`。
  `npm run typecheck` と同じく、コミット前の確認に含める）。書き方が無効だと、そのワークフローの定期実行・外部（cron-job.org）からの起動がすべて止まる
  （2026-10-05に、ジョブ直下の `env` で `runner` コンテキストを使って、データ更新が約4時間止まった。actionlint はこれを検出する。設計書205章）。
  pushの後も、実行一覧（`gh run list --workflow <ファイル名>`）に、push起因の「workflow file issue」の失敗が出ていないかを確認する
- 公開サイトがどのコミットの内容かは、HTMLのmetaタグで確かめる（画面には出ていない。設計書198章）。
  `curl -s https://maccheroni8.github.io/bleague-stats/ | grep -o '<meta name="build-[^>]*>'` で、`build-commit`（ビルドしたコミット）と
  `build-time`（ビルド時刻）が出る。`git log -1 --format=%H` や `git log origin/main -1` のコミットと見比べ、公開サイトが古いコミットなら、
  デプロイ（`Deploy to GitHub Pages`）の実行を見る。データだけを確かめるときは、`/data/{シーズン}/games-summary.json.gz` などの
  `last-modified` と中身を見る（ブラウザのキャッシュは約12分）
- データに新しい項目を加えるときは、その項目が無い古いデータでも画面が動く形にする（デプロイ直後に、ブラウザのキャッシュなどで古いデータが
  読まれることがあるため。設計書167章。導出データはデプロイのたびに作り直すのでリポジトリには古い版が残らないが、この理由は変わらない）
- 画面の文言（説明文・ツールチップ・列の説明・エラー文）には、関数名・設計書の章番号・ファイル名など、サイトを見る人に
  関係の無い記述を書かない（経緯は設計書とコードのコメントに残す。設計書133章）
- スマホ幅（560px以下）では、ページのタイトル・見出し（h1〜h4）以外のチーム名はすべて略称、選手名はすべて名字だけにする
  （表・グラフのラベル・試合の一覧・記録の一覧・注記の文中・チームの選択肢を含む）。チーム名は `ResponsiveTeamName`
  か `src/lib/teamLabel.ts` の `useTeamLabel`・`useTeamText`（文中）、選手名は `ResponsivePlayerName` か `src/lib/playerLabel.ts` の
  `usePlayerLabel` を通す。同じ一覧の中で名字が重なる選手はフルネームのまま（一覧の名前を `among` か `PlayerNamePool` で渡す）。
  旧名称のシーズン（栃木ブレックス・サンロッカーズ渋谷）は当時の略称（栃木・SR渋谷）。過去のシーズンの記録の行は、今の名称ではなく
  そのシーズンの名称を出し（`teamNameInSeason`）、今の所属リーグは添えない。選手を選ぶ選択肢の選手名はフルネームのまま
  （設計書151章）
- 表の列見出し・比較の項目名にカーソルを合わせたときの説明文は、`src/lib/statDescriptions.ts` の辞書1か所で定義する
  （列定義や各ページに説明文を書かない。項目を足したら辞書にも足す。設計書136章）
- **項目名の方針**（設計書236・237章。名前は `src/lib/statNames.ts` の辞書1か所が正。項目を足したら辞書に略称と日本語名を足し、`npm run validate:stat-names` を通す）: ①同じ値になる項目は、画面ごとに別の名前で出さず**1つの名前にまとめる**（項目を足す前に、既にある項目と値が同じでないかを確かめる。
  全チームスタッツ・チーム詳細・全選手スタッツ・個人詳細・ランキング・記録・比較・スタッツの条件・用語集のすべてで同じ名前）。
  ②名前は**同じ並び（同じ分母・同じ種類）の項目にそろえる**（総得点に対する割合は %PTSPITP・%PTSFBP・%PTS2ND・%PTSOFFTO、FGAに対する割合は %FGAPAINT2M・%FGAPAINT2・%FGAMID2M・%FGAMID2）。
  ③まとめる前に、定義が同じか全シーズンで値を確かめる（`npm run validate:compare-table` の実データの確認）。④外す名前が URL・保存状態に残っているなら、残す名前に読み替えて開けるようにする。
  補数（%OPA＝100−%PAINT2A）や定数倍（PITP＝2×PAINT2M）の関係は、同じ値ではないので別項目として残す
- 時間（MIN・出場時間・平均出場時間など）の表示は、小数の分（28.5）や「28分」ではなく、**「分:秒」（28:30）に統一する**（表・ランキング・比較・前シーズン比較・
  タイトル・画像保存・ツールチップのすべて。差は「+3:15」）。平均は秒に丸めてから出し、並べ替え・判定は今までどおり値（分・秒）で行う。
  秒からは `formatMinutesFromSeconds`（`boxscoreAggregate.ts`）、分（小数）からは `formatMinutesColon`・`formatSignedMinutesColon`（`src/lib/minutesFormat.ts`）を使い、
  `formatDecimal` に「分」を付けて出さない。スタッツの条件（`statConditions.ts`）のMINの入力は「20」（=20:00）・「20:15」・「20.5」のどれも受け付け、単位・タイトル・チップは常に「分:秒」（「MIN 20:15以上」。URLには入力した文字列のまま）。`format.ts`・`boxscoreAggregate.ts` は保存キーの対象なので、時間の書式の関数を足すときはキーの対象外のファイルに置く
  （`minutesFormat.ts`。足したときに全過去シーズンの作り直しが起きない）。基準の説明文の「合計300分以上」のような整数の分の言い回しは対象外
- スタッツの計算式は、NBA/Basketball-Reference・Bリーグ公式が実際に使っている正式な計算式を
  優先する。簡易版（近似式）を使う場合は、実装前に必ずユーザーに一言断ってから進めること。
  黙って簡易版を採用しない
- 過去シーズンのバックフィル作業（欠落試合の追加取得等）では`npm run scrape:roster`を
  実行しないこと。`scrape-roster.ts`は指定した年の現在の全クラブロースターを
  `players-master.json`に無条件反映する実装のため、過去年を指定すると現役選手の
  所属チームが過去の値に後退してしまう（設計書70-5章の事故事例を参照）
- 個人一覧・チーム一覧・ランキングのタブ・フィルタはURLのクエリに持つ（`src/lib/urlState.ts` の `useUrlState`。変えても履歴は増やさない。
  設計書163章）。この3ページに新しいフィルタを足すときは、usePageState ではなく useUrlState とキーを足す。
  試合詳細（GameDetailPage.tsx）のタブ・Q別の選択とスクロール位置は505章で usePageState により戻る操作で復元する
- 【対応済み・2026-10-17】2016-17〜2019-20の延長戦で、在コートの復元のピリオド数が `quarterScores` の長さ（4）のままで延長が抜けていた件（`legacyPeriodScores()` の `Game.MaxPeriod`、
  負の区間長のスティント）は、`onCourtPeriodCount`（`shared/onCourt.ts`）を全シーズンで「quarterScores の数とPBPの最大のピリオドの大きい方」にして直した（設計書256-6章。
  旧シーズンの延長戦92試合すべてで、PBPの延長の数は集計行の延長と一致）。`quarterScores` 自体（試合ファイル）は今も延長を含まないので、ピリオド別の得点は `gamePeriodScores` を使う
- 実際のポゼッション（段階1は設計書204章で実装済み: `team-stints/` と `lineupStints[].countsByPeriod`。2020-21以降）。段階2（よく使われるラインナップ・ラインナップ検索の
  ORtg・DRtg・NetRtgを実際のポゼッションにし、「推定」を外す。2016-17〜2019-20は372章で実際のポゼッションにした）と、
  段階3（%系・USG%・選手のAST%・On-Court Foreign〈個人・opp〉）は、あとで進める（旧シーズンの延長戦の在コートは設計書256-6章で直した）。段階3は、224章で作った計算の核（`shared/onCourtTotals.ts`）を集計から使い、個人詳細のオン/オフを出場区間の値に揃えるかも決める。シュート単位の連続記録（FT・3Pの連続成功）も同じ作り直しにまとめる。ピリオド別の +/-（Q別・前後半。公式の値が無い2016-17〜2021-22。設計書225-9章）も、この作り直しで行う
- 【未対応タスク】在コート基準の再集計（設計書137章・139章）: 在コート区間ごとにチームのPTS・FGM・FGA・3PM・3PA・FTM・FTA・TOV・
  ポゼッションを数えて試合ログに保存し、選手の%系（%PTS・%FGM・%3PM等）・USG%・ラインナップの実ポゼッション・選手のAST%（NBA式、
  分子はFGMにつながったアシストのみ）・個人のOn-Court Foreign（本人を含む人数。除外ルールはチームと同じ処理の中で揃え、
  検算は「選手全員の秒数の合計＝チームの秒数×5」。設計書141章）をまとめて入れる。出場時間の比による近似式は使わない。
  同じタイミングで、チーム詳細 On-Court Foreign の opp 視点（相手チームのコート上の外国籍の人数。設計書183章）も入れる
  （試合ごとの「人数別の在コート秒数」〔自チーム・相手〕は `TeamGameLog.foreignCourtSeconds`・`opponentForeignCourtSeconds` とチームのピリオド別の索引に入れ済み。設計書256-6章）
- 【対応済み・2026-10-23】actions の Node.js 24 対応（cache v5・upload-artifact v6・download-artifact v7）と、npm 依存の脆弱性の小さな更新（`package-lock.json`。allKey は `a449be23b9ea38a1574cbb7f00966248` が新しい基準）は設計書287章で行った。react-router 7 への大きな版の上げは見送り（残る2件は該当しない根拠を287-3章に記録）。update-player-awards は11月1日の定期実行で確認する
- **PBP（`raw.PlayByPlays`）の並び（設計書212章）**: 2020-21以降の延長戦では、公式のPBPの配列が時系列にならない（延長が第1〜第4ピリオドのブロックに混ざる。
  `No` 順でも時系列にならない）。PBPを時系列で使う処理（得点の推移・リードの入れ替わり・最大ラン・決勝弾など）は、`shared/pbpOrder.ts` の
  `withChronologicalPlayByPlays`（または `chronologicalPlayByPlays`）の出力を使う。試合を読み込む2か所（集計用の `readAllGames`、画面の `fetchGame`）では適用済み。
  **取り込み（`scrape-boxscore.ts` の変更検知）と見張りの一覧（`gameWatch.ts`）の経路には、並べ替えを入れない**（保存済みの生データとAPIの返り値を比べるため。
  それらは `readGameFile` を使う）。配列順のまま「最後の得点イベント」などを見ない。確認は `npm run validate:pbp-order`（手で実行。CIには入れない）
- 公式の記録の誤り（交代の記録の欠け・並びの食い違いなど）を見つけたら、`npm run watchlist -- add <試合ID> --season ... --reason "..." [--check ...]` で
  見張りの一覧（`data/game-watchlist.json`）に入れる。夜間実行が60日間取り直し、公式のスタッツ修正で変わったら、ジョブの通知とデータのコミットの本文
  （「見張り：…」の行）に出る（設計書202章）。一覧の状態が「修正あり」「修正なし」「解消」になった試合は、結果を報告してから放っておいてよい
- 歴代記録の順位（`league-team-rankings.json`・`league-player-rankings.json`）は導出データ（B）で、デプロイのたびに作り直す（設計書143-4・206章）。
  バッチや `aggregate.ts` のロジックを変えても、手動で作り直してコミットする必要は無い
- 順位は「同じ値は同じ順位、次は飛ばす（1位・2位・2位・4位）」に揃えている（設計書143-3）。新しく順位を出すときもこの形にする
- 5カテゴリタブ間で同じ項目は重複させない。EFF・+/-はトラディショナル、eFG%・TS%はアドバンスドに
  置く。列定義は7系統（`BoxscoreTable.tsx`のCOLUMNS_BY_TAB、`playerSeasonBoxscore.ts`の
  SEASON_BOX_COLUMNS、`PlayersListPage.tsx`のローカル定義、`TeamDetailPage.tsx`の
  TEAM_SEASON_*_COLUMNS、`teamStatsColumns.ts`のbuild*Columns）に分かれているため、タブ構成を
  変えるときは全系統に反映する
- 【将来の検討課題】5カテゴリタブ（トラディショナル/アドバンスド/Misc/スコアリング/
  シューティング）の列定義が7系統に分散している（シューティングのみ`shotTypeEntityColumns`
  として共通化済み）。今回の重複解消は7箇所全てに反映したが、今後同じタブ構成に変更を
  加えるたびに同じ手間が発生する。将来的には7系統を段階的に共通化することを検討したい
- 【将来の検討課題】選手写真は1人につき1枚のみ保存する設計（`data/player-photos/{playerId}.webp`）のため、
  過去の試合のゲームリーダー等で、当時の所属チームではなく現在の所属チームのユニフォーム写真が
  表示される（例: 移籍済み選手の過去試合で新所属先のユニフォームが出る）。シーズンごとに写真を
  保存する運用にすれば解決するが、保存容量が増えるため、実害の大きさを見て判断する（2026-09-23）。→ **374章で対応済み**（シーズン別の写真の台帳）
- `scripts/lib/teamLogoCodes.ts` の TEAM_LOGO_CODES は、B.PREMIER 30クラブ（現行26＋過去在籍4）と、2026-27 の B.ONE の21クラブ（2026-10-25、`bleague.jp/club/?tab=2` から。設計書293-3章）。新しいクラブのロゴの初回取得は `scripts/add-missing-team-logos.ts`、色は `extract-team-colors.ts --add-missing-one`（既存の色は変えない）
- 【保留】条件別順位表の「二桁リード/ビハインドした試合」条件は保留中。条件選択のたびに
  全チーム分の生データ（数十MB）を取得するコストが重いため、バックエンドで事前集計し
  試合単位のフラグとして永続化する方式を含めて、実現方法を別途検討する
- **登録区分は「日本人／外国籍／帰化／アジア特別枠」のチェック（複数選べる。何も選ばなければ全選手。まとめの「外国籍・帰化・アジア」は 2025-26 以前と通算で1つの選択肢）。ルーキーは区分と別の「ルーキーのみ」スイッチ**（設計書324章。値は区分名をカンマでつないだ文字列〔URL は `cls=nat,asia`・`cls=jp,rookie`〕。`classificationFilter.ts` の `classTokens`・`joinClassTokens`・`isRookieFilter`・`classPartOf`、選択欄は `classificationAxis`＋`rookieAxis`、URL は `classificationParam.ts`。**区分を使う処理は文字列を `===` で比べず、これらの関数を通す**）。以下は 298章の決まり。区分の値・判定・選択欄・注記は `src/lib/classificationFilter.ts`
  （`classificationMatches`・索引の行は `indexRowClassMatches`・選択欄は `filterAxes.ts` の `classificationAxis` に表のシーズンを渡す）。外国籍・帰化・アジア特別枠は
  **全シーズンで分けられる**（388章。登録区分の記録 `registrations.json`・索引の `rows.cls`。分けられないシーズンで選んだら表の代わりに理由〔`splitClassificationBlocked`。今は当てはまるシーズンが無い〕）、まとめの「外国籍・帰化・アジア」（cls=intl）は
  通算でアジア特別枠とルーキーの間に出す。**区分を選んだら、その区分で出場した試合だけを数える**（シーズン途中で区分が変わった選手は `src/lib/registrationScope.ts` で試合ログから足し直す。
  通算・歴代も全シーズンの試合を試合の日の区分で数える）。日本人は見做し日本人を含む（注記 `ClassificationNotes`）。OC0〜OC4 は3区分の合計人数のまま。検証は `validate:registration-scope`（人工の変更で確かめる）。
  4値の classification（選手マスタ）と `playerClassificationOverrides.ts`（帰化選手/アジア特別枠の手動上書き。日本人と誤判定されるのを防ぐ）は今までどおり（記録に無い選手の区分）。
  **旧B1（2016-17〜2025-26）の区分は台帳**（388章）: 根拠は `docs/registration-history/{season}.json`（URL・確かさ・所属の観測。**保存キーの対象外**）、集計に使う最小の区分表 `data/{season}/registrations.json.gz`（区分と切り替えの日付だけ）は `scripts/build-registration-history.ts` が根拠から作る（根拠を書き足しただけなら区分表もキーも変わらない）。区分・日付を直すときは根拠を直してからこれを流す。決まり（帰化選手は同じチームにほかの帰化・アジア特別枠がいる間は外国籍・IL の選手は数えない・切り替えはクラブ発表の「出場できる日」か発表の翌日・2019-20 以前にアジア特別枠なし）と、上限の超過が増えていないかは `validate:registration-history`
- **現役＝今季の B.PREMIER か B.ONE のどちらかの名簿に載っている選手**（どのリーグの画面でも同じ。`src/lib/activePlayers.ts` と通算記録の現役の表〔`aggregate-league-player-rankings.ts`〕を同時に変える。設計書298-4章）
- 【未対応・原因不明】2024-25シーズンの「全チームスタッツ」ページを開くと、
  `data/2024-25/team-games/2486.json.gz`・`696.json.gz`の取得が404になる（2026-09-24確認）。
  両チームとも2024-25の`teams.json`には含まれておらず、どの処理が問い合わせているかは未調査。
  表示への実害は無い
- 各シーズンの身長・体重・ポジションは `data/season-profiles.json` の当時の値を使う（2025-26 までは Wayback から1回だけ取得、
  2026-27 以降は夜間実行が1月15日時点の値で固定。固定済みは上書きしない）。Wayback の取得（`scrape-wayback-profiles.ts`）は再実行しない
  （DESIGN.md 148章）
- シーズン終了後は、`scrape-season-rosters.ts --from YYYY --to YYYY`を再実行して`season-positions.json`を
  アーカイブする必要がある（デフォルトの`--to`のままだと、終了したシーズンでも現在値が表示され続ける）。
  再実行後は、コミットするのは `season-positions.json` だけでよい（そのシーズンの導出データは、元データの内容が変わるので次のデプロイが作り直す。
  手元で確かめるなら `npm run build:data -- --season YYYY-YY`。DESIGN.md 101章・206章）
