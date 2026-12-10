# ADR 0095: 資料の作法を、デッキ・図・文章・表の検査とスキルの手順に取り込む

- 状態: 提案・第 2 版(2026-12-10)。オーナーの決定 O1〜O8 を反映した。Opus のレビュー第 1 巡(`0095-opus-review-round1.md`)の M1〜M6・m1〜m8・n1〜n6 を反映した(対応は末尾の表)。実装は未着手
- 日付: 2026-12-10
- 基点: `origin/main`(d55fb852)
- 関連:
  - ADR 0055(デッキ)、ADR 0058(段組み)、ADR 0066(表紙)、ADR 0085(デッキの図の文字の大きさ)、ADR 0022(下書きの帯)
  - ADR 0088(`compare()` のセル)、ADR 0090(ガントの計画と実績)
  - `lib/rules.ts`(`RULE_DOCS`・`RULE_LOCATION`)、`lib/term-rules.ts`、`lib/deck-spec-core.ts`、`lib/deck-layout.ts`、`lib/pptx-deck-edge-core.ts`、`lib/present/render-deck.ts`、`pptx-deck-diagram.ts`
- 出どころ(着想の記録。文言は写さない。下の「出どころとライセンス」):
  - [J] carnot-tech/jinba-consulting-pptx-skill(8f58f73a、2026-12-10 に参照)。PolyForm Noncommercial 1.0.0
  - [M] anotb/management-consulting-plugin(v2.4.1、2026-12-10 に参照)。MIT
- 範囲外(別の ADR にする): 表のセルの結合(旧 D16)、数字と出典の一覧の照合(旧 D19)、新しい部品(SIPOC、バリューストリームマップ、TOWS、RAPID、仮説つきのイシューツリー)、スキルの評価用データ(プロンプトと期待する性質の組)

## 背景

コンサルティングの資料作りには、図とスライドの作法が蓄積されている。結論をタイトルに書く、チャートに意味合いを添える、実績と予測を描き分ける、例示のデータを本物に見せない、などである。svg-diagram は図と、ADR 0055 以降はデッキを作るので、重なる作法がある。書き手の多くは LLM で、LLM は「事実だけのチャート」「決まり文句」「埋めていない仮の文字」を出しやすい。描いた時点で知らせれば、直す機会が作れる。

svg-diagram には次の検査がすでにある。
- 文章: `term-variant`・`term-avoid`・`text-mid-word-break`
- 数字: `table-sum-mismatch`・`stat-no-source`(DSL の `stat` だけ)
- 配置: `layout-unused-space`・`layout-*`
- チャート: `chart-axis-mismatch`・`a11y-color-only-emphasis`
- 部品の意味: RACI の「A がちょうど 1 つ・R が 1 つ以上」(`lib/spec-parts/raci.ts:24-25`)、ウォーターフォールの合計の照合
- デッキ: 図の文字の大きさの警告(`smallTextWarning`、`lib/deck-layout.ts:338`、ADR 0085)

ハーベイボールの凡例は検査ではなく、描画で必ず付く(`lib/charts-harvey.ts:50`)。

足りないのは次の層である。
1. ページをまたぐ検査(タイトルの通し読み、見せ方の連続、デッキ全体の表記のそろい)
2. 図が中身を正しく表しているか(実績と予測、例示のデータ、仮の文字、コストの増減の色)
3. 文章の癖(決まり文句、句点のそろい、1 つの箱に 2 文)
4. 表・マトリクスの作法(角のセル、該当なしのセル)

### 今のデッキの仕組み(M1・M7)

デッキを描く道は 3 本あり、警告の形がそれぞれ違う。

| 道 | 入口 | 警告の形 |
|---|---|---|
| JSON のデッキ → PPTX(Node の CLI) | `pptx-deck-diagram.ts` | `console.error` に `⚠ path: message` |
| JSON のデッキ → PPTX(Worker) | `lib/pptx-deck-edge-core.ts` | `DeckEdgeResult.warnings: SpecIssue[]`(`{path, message}`、規則 id なし) |
| 発表・サイト(`site`・`serve`・`publish`) | `lib/present/render-deck.ts` | `warnings: string[]` |

- `svg-diagram deck`(`deck-diagram.ts`、ADR 0018)は `.ts` / `.svg` を並べる HTML で、タイトル・`lead`・`callouts` を持たない。この ADR の対象外とする。
- 規則 id の一覧の場所(`RULE_LOCATION`、`lib/rules.ts:299`)は `band | band-grouped | diagram` だけで、デッキの範囲が無い。
- `accept` と `terms` は、CLI の道で `.svg-diagram.json` から渡るだけである(`lib/spec-selective.ts:115`・`:161`)。図の JSON spec にもデッキのスキーマにも `accept` の欄は無い。だから MCP では警告を止められない。

### 出どころとライセンス

- [J] は PolyForm Noncommercial 1.0.0 で、営利の組織・個人事業主の業務での利用には商用の契約が要る(30 日の評価だけは無償)。README は「タグ `last-mit` の版まで MIT」と書くが、公開のリポジトリのタグは `catalog-2026-11` だけである(2026-12-10 に確認)。svg-diagram は MIT である。
- 方針(O1): [J] の**文言・語の一覧・レビューの雛形・閾値・コードは写さない**。[J] は着想の出どころとして節番号を記録するだけにする。
- [M] は MIT なので、著作権表示とライセンスを添えれば、文言も使える。英語の例は [M] から取る。
- 語の一覧(D8)とレビューの雛形(D18)は、次の**クリーンルームの手順**で作る。
  1. 作る人(エージェント)には [J] のファイルを渡さない。この ADR の [J] の節番号も渡さない。
  2. 語ごとに、[J] 以外の出どころを記録する。たとえば [M] の writing-style、文化庁「公用文作成の考え方」(2022)、svg-diagram の例・テストの図で実際に直した語。
  3. PR のレビューで、[J] の一覧と語が重なる割合を測り、PR の説明に書く。重なる語は、ほかの出どころがあるものだけを残す。
- この ADR の作成で [J] のファイルを読んだことが、[J] の言う評価にあたるかは、オーナーが判断する事柄である(この ADR では決めない)。

## オーナーの決定(2026-12-10)

- O1. [J] は写さずに作る(上のクリーンルームの手順)。
- O2. So what は「`lead`・`callouts`・段組みの `text` の列のどれかがある、またはタイトルが文になっている」で満たす。デッキの見た目は変えない。[J] の「スライドの下部に結論の帯を置かない」は取り込まない(D7)。
- O3. 図の JSON spec とデッキの最上位に `accept` を足し、MCP でも警告を止められるようにする(C5・C6)。
- O4. 旧 D5(上限のある指標のフルスケール)は取り込まない。「軸で差をゆがめない」は D18 のレビューの観点に入れる。
- O5. 旧 D4(目次・ページ参照・サマリーの対応)・D12(思考の枠組みの名前)・D17(表の最終行の帰結の行)は見送る。D17 は D18 の観点に入れる。
- O6. 該当なしのセルは、明示の口(`na`)で描く。文字からは推測しない(D15)。
- O7. 決まり文句の一覧は狭く始める(日本語と英語で合わせて 30 語ほど)(D8)。
- O8. [M] の項目のうち、検査と小さな口はこの ADR に入れる(D22〜D29)。新しい部品とスキルの評価用データは、それぞれ別の ADR にする。

## 決定

### 共通の約束

- C1. 新しい規則は `info` か `warn` で、描けない(`problem`)ものは無い。どれも C6 の `accept` で止められる。
- C2. 規則の範囲は、コードにある区別で書く。「デッキ」は 3 つの道の JSON のデッキ、「canvas の図」は spec に `canvas` がある図、「図」はそれ以外も含む全部である。`Medium`(`slide` / `doc`)は古い `day:` の図かどうかの区別なので、範囲には使わない(M5)。
- C3. 図の規則は `RULE_DOCS` に足す。デッキの規則は C5 の別の一覧に足す。どちらもスキルの文書(`skills/svg-diagram/`)に載せる。
- C4. 新しい図の規則は、文字と部品の種類だけで決まり、配置の幅に依らない。デッキの `fill` は、幅を変えて増えた規則 id で探索を止めるので(`lib/deck-layout.ts:412`・`:424`)、幅で出たり消えたりする規則を足すと、図の大きさの選び方が変わるためである(n2)。
- C5. **デッキの規則の器**(M1)。
  - デッキの検査は 1 つの純粋な関数 `deckFindings(deck, figureKinds)` にする(`lib/deck-rules.ts`)。返す形は `{rule, severity, path, message}`。
  - 3 つの道はこの関数を 1 回だけ呼ぶ。Node の CLI は `⚠ [rule] path: message` で出す。Worker は `DeckEdgeResult` に `findings` を足す(`warnings` はそのまま残す)。present は `warnings` に `[rule] ` を前置きして足す。
  - 規則 id と説明は `DECK_RULE_DOCS` に置く。`RULE_LOCATION` には混ぜない。
  - 図の種類は `figurePartTypes`(`lib/deck-layout.ts:312`)で取る。`figure` が `.ts` のパスのときは `[]` が返るので、種類で決まる規則(D2・D7)は、そのスライドでは判定しない。
- C6. **`accept` の口**(O3)。
  - 図の JSON spec の最上位に `accept: {規則id: 理由}` を足す。値は今の `.svg-diagram.json` の `accept` と同じ形で、CLI では設定ファイルの `accept` と合わせる(同じ id は spec が勝つ)。
  - デッキの最上位に `accept` を足す。デッキの規則と、デッキの中の全部の図の規則に効く。スライドごとの `accept` は、必要が出るまで足さない。
  - スキーマの大きさは、MCP のツールの定義の予算(下の「MCP への影響」)で確かめる。
- C7. 語の一覧と、案件の設定(`terms`・D20)は、CLI の道でだけ足し引きできる。MCP には設定ファイルが無いので、組み込みの一覧と C6 の `accept` だけが効く(m4)。

### 1. デッキ全体の検査

- D1. **タイトルの通し読み**: デッキを描いた結果に `outline` を足す。表紙を除く全スライドのタイトルを順に並べた文字列の配列である。MCP の `render_deck` は、これを結果の本文に出す。警告は出さない。書き手が、タイトルだけで話が通るかを読み直すためのもの。[J §2.6]、[M executive-presentations「Read the titles alone」]
- D2. **同じ見せ方の連続**(`deck-same-form`、info):
  - 見せ方は、図の部品の種類の並びで比べる(例: `[bars]`、段組みなら列ごとの `[bars, text]`)。`bars` と `stackedBars` は別の種類とする。
  - 表紙・図の無いスライド・種類の分からないスライド(C5)は、連続を切る。
  - 閾値は「同じ見せ方が 3 枚続き、かつデッキの本文の半分以上を占める」とする。MCP のデッキは最大 5 枚で、5 枚中 3 枚の連続は意図した比較であることが多いためである。比較のための繰り返しは正当なので([M slide-design「Repeated layouts are useful for direct comparisons」])、info に留める。[J §4.96]
- D3. **タイトルに中身の個数**(`deck-title-count`、info):
  - 当てる形は「数字 + つ / 個 + 抽象名詞」と「数字 + 段階 / ステップ」に限る。抽象名詞は 理由・課題・ポイント・施策・要因・観点・視点・柱・原則・論点。
  - 「5 拠点のうち 2 拠点」「3 倍」「第 2 段階」「5 段階評価」は当てない。
  - 加えて、スライドの図がただ 1 つの `steps`・`chevron`・`pyramid` で、タイトルの数とその項目数が違うときは `deck-title-count-mismatch`(warn)にする。
  - [J §2.4・§2.9]
- D11. **タイトルの「です・ます」**(`deck-title-polite`、info): スライドのタイトルが「です」「ます」で終わると知らせる。表紙は除く。[J §2.2]
- D21. **タイトルの先頭のラベル**(`deck-title-label`、info): タイトルが「課題：」「結論:」のように、短い語(10 字以内)と「：」「:」で始まると知らせる。`callouts` の `label` は対象外。[J §2.12](m8)
- D30. **デッキ全体の表記のそろい**(`deck-term-variant`、warn): `termVariants`(`lib/term-rules.ts`)を、全スライドのタイトル・`lead`・`callouts`・図の文字を合わせたものに掛ける。図の中だけの揺れは、今の `term-variant` が出すので、ここでは「スライドをまたぐ揺れ」だけを出す。[M client-deliverables「Keep units, periods, definitions, and scenario names consistent」]
- D31. **強調の行がタイトルの言い換え**(`deck-callout-repeats-title`、info): `callouts` の `text` が、空白と句読点を除いてタイトルと同じか、タイトルを含むときに知らせる。[M slide-design「avoid repeating the title in a separate callout」]
- D32. **投影用と配布用**(`deck.use`): デッキの最上位に `use: 'projected' | 'read'` を足す(既定は今と同じ判定)。`projected` では、図の文字の大きさの警告(ADR 0085)の下限を上げる。値は実装の前に、今の例のデッキで測って決める。[M executive-presentations の文字の大きさの目安]

### 2. 図が中身を正しく表しているか

- 旧 D5: 取り下げ(O4)。
- D6. **凡例の位置**: この ADR では、チャートの種類ごとに凡例が「プロットの上」にあるかを調べ、一覧を作るだけにする。直すのは別の PR とする(M6)。
- D7. **So what のないチャートのスライド**(`deck-chart-no-message`、warn。O2):
  - チャートの部品は種類の一覧で決める: `bars`・`stackedBars`・`lines`・`combo`・`scatter`・`bubble`・`waterfall`・`tornado`・`histogram`・`boxplot`・`pareto`・`controlChart`・`mekko`・`treemap`・`sankey`・`radar`・`heatmap`・`forest`・`burndown`・`burnup`・`rangeBars`・`butterfly`。表に近い `harvey`・`compare`・`checkSheet`・`matrix` は含めない。
  - 次のどれかがあれば満たす: `lead`、`callouts`、段組みの `text` の列、または**文になっているタイトル**。
  - 文の判定: 終わりが述語(動詞・形容詞の終止形、「〜した」「〜である」「〜だ」「〜ない」)、または 12 字以上で読点か格助詞を含む。
  - [J §2.10]、[M client-deliverables「The headline must be supported by the exhibit」]
- D22. **実績と予測の描き分け**:
  - `lines`・`combo` の系列に `forecastFrom`(その位置から先が予測)を足し、予測の区間を点線で描く。凡例と系列名の横に「見込み」の印を出す。
  - 既存の `ideal`(計画・理想の線)とは別の意味である。`ideal` は系列全体が計画、`forecastFrom` は実績の続きが予測。
  - 検査: 系列名や軸名に「予測」「見込み」「計画」「forecast」があるのに、`forecastFrom` も `ideal` も無いときに info(`chart-forecast-unmarked`)。
  - [M pptx-generation・executive-presentations・thought-leadership・pitch-deck で繰り返し要求されている]
- D23. **例示のデータの印**:
  - 図の JSON spec の最上位に `status`(`'draft' | 'illustrative'`)を足す。DSL の `diagram({status})`(ADR 0022)と同じ帯で、`illustrative` は「例示」のバッジを付ける。
  - 例示の図は、デッキでも PPTX でも帯ごと残る。消し忘れを防ぐため、`illustrative` の図は info(`illustrative-status`)で「例示のまま」と知らせる。
  - [M client-deliverables「Label generated or illustrative visuals」、writing-style「mark an example as fictional」]
- D24. **埋めていない仮の文字**(`text-placeholder`、warn):
  - 図とデッキの文字のうち、仮の文字だけから成る語を知らせる: `TBD`・`TODO`・`XXX`・`xx%`・`○○`・`◯◯`・`要確認`・`(仮)`・`???`・`lorem ipsum`。
  - 語の途中(「XXL」「TODO リスト」のような正当な語)は当てない。境界で取る。
  - [M client-deliverables「Do not invent a number, source, … to fill a design」の裏返し:作らずに仮の文字を置いたら、出す前に気づけるように]
- D25. **コストのウォーターフォールの色**: `waterfall` に `increase: 'good' | 'bad'`(既定 `'good'`)を足す。`'bad'` では、増加を赤・減少をアクセントで描く。今は棒ごとの `tone` でしか変えられない(`lib/spec-parts/waterfall.ts:15`)。[M pptx-generation「reverse their business meaning for measures such as costs」]
- D26. **日付のある工程の箱**(`steps-has-dates`、info): `steps`・`chevron` の項目に日付・月・週・四半期の表記(`2026/4`・`4月`・`Q2`・`W12`)があると、ガント(`gantt`)か時系列(`timeline`)を勧める。`steps` のスキーマ自身が「with no dates」とする部品である(`lib/spec-parts/steps.ts:7`)。[M pptx-generation「Equal-width phase boxes are not a time-scaled schedule」]

### 3. 文章

- D8. **決まり文句**(`text-stock-phrase`、info。O7):
  - 一覧は `lib/stock-phrases.ts` に置く。日本語と英語で合わせて 30 語ほどから始め、語ごとに出どころと言い換えを持つ。作り方は「出どころとライセンス」のクリーンルームの手順による。
  - 英語の初期の語は [M writing-style] から取る(例: "unlock value"、"in today's rapidly evolving landscape")。著作権表示を `lib/stock-phrases.ts` の頭に書く。
  - 照合は語の境界で取る。後ろに漢字が続く語(例:「〜可能性」)は外す。
  - 部品が自動で書く見出し(canvas の型の見出し、凡例の既定の語)は対象外。
  - メッセージに「利用者が指定した文言なら変えない」を添える。LLM は info も直す対象として読むためである(m3)。
  - 図の言語(`lang`)が英語なら英語の語だけ、日本語なら日本語の語だけを当てる。
- D13. **文中の「—」**: 語ではなく記号の使い方なので、D8 とは別の照合にする(`text-dash-joint`、info)。日本語の文の中で、前後に空白のある「—」「――」で文をつなぐ形だけを当てる。英語の文の em dash は、[M writing-style] も避けるとするが、引用や固有の書式で正当に使われるので、最初は当てない。[J §7.9 の一項]、[M writing-style「Use periods, commas, or parentheses instead of em dashes」]
- D9. **1 つの箱に 2 文**(`text-two-sentences`、info):
  - 範囲はデッキの図と canvas の図(C2)。デッキの `lead`(スキーマが 1〜2 文を許す)・`notes`・`source`、吹き出し(`comic`)は対象外。
  - 文の数え方: 「。」「！」「？」で区切り、最後の区切りの後に 2 字以上の文字が残れば、それも 1 文と数える。「」と () の中の区切りは数えない。改行は区切りにしない。
  - 対象の欄は部品ごとに列挙する(`text-mid-word-break` の対象の書き方に合わせる)。
  - [J §7.24]
- D10. **句点のそろい**(`text-period-mixed`、info):
  - 兄弟は「1 つの部品の、同じ欄の文字列の集まり」とする。例: `steps` の全項目の `body`、表の 1 列のセル、`compare` の全セルの `note`。1 つの箱の `title` と `body` は兄弟ではない。
  - 兄弟のうち 1 文のもの(D9 の数え方)の末尾に「。」があるものと無いものが混じると知らせる。2 文以上の文字列は数えない。
  - [J §7.25]

### 4. 表・マトリクス

- D14. **角のセル**(`table-corner-empty`、warn):
  - `corner` を任意で持つ部品で `corner` が無いとき: `matrix`・`compare`・`harvey`・`heatmap`・`raci`・`journeyMap`・`checkSheet`。既定の見出しを持つ `qfd` は外す。
  - DSL の `table` で `rowHeader: true` かつ `columns[0].label` が空のとき。JSON の `table` は `label` が必須なので起きない(m6)。
  - [J §4.102]
- D15. **該当なしのセル**(O6):
  - `table` のセルに `na: true` を足す。「—」をグレーの文字で描き、読み上げでは「該当なし」と読む。文字からは推測しない(`compare` の `-` は「評価しない」の印で、表の `-` は負号や「変化なし」でもありうる)。
  - 検査: 行の途中の空のセル(左右に中身がある)に info(`table-cell-empty`)で `na` を勧める。
  - [J §6]

### 5. 進め方(スキル)

- D18. **文脈を持たないレビュー**: スキルの手順に「作り方を伝えずに、別のエージェントに完成した図・デッキだけを渡して読ませる」工程を足す。雛形は `skills/svg-diagram/references/review.md` に、クリーンルームの手順で書く。観点は [M] から次を含める(MIT)。
  - 見出しの主張が、図とその但し書きで支えられているか
  - 相関を因果と書いていないか。予測を実績と書いていないか
  - 同じ数字・単位・期間が、本文・表・図でそろっているか
  - 軸・幾何が差をゆがめていないか(O4)
  - 表の最終行に、他の行と粒度の違う帰結の行が無いか(O5)
  - デッキの全スライドを並べて見たとき、同じ見せ方の繰り返しで別の論点が同じに見えないか
- D20. **禁止語**(`term-forbidden`、warn。C7):
  - `.svg-diagram.json` の `Config` に `forbiddenTerms: string[]` を足す(置き換え先の無い `term-avoid`)。
  - リポジトリに入れたくない語(顧客名・案件の符号)のために、`.svg-diagram.local.json` も読む。`loadConfig` は、ローカルのファイルの `forbiddenTerms` と `terms` を設定ファイルのものに**足し合わせる**(上書きしない)。
- D27. **デッキの一覧画像**: present の道に、全スライドの縮小図を 1 枚に並べた PNG を出す口を足すかを調べる。MCP の `render_deck` がこれを返せるかは、MCP のリポジトリで確かめる。[M slide-design「Inspect a contact sheet」]
- D28. **RAG(赤・黄・緑)の状態表示**: svg-diagram の部品で RAG に使われているもの(表の `tone`、`matrix` の色)を調べ、色だけで状態を示している場合の検査(既存の `a11y-color-only-emphasis` で足りるか)を確かめる。この ADR では調べるだけにする。[M executive-presentations・project-governance「Give RAG status a text label」]
- D29. **数字の大きな表示**: DSL の `stat` に、期間(`period`)と比較の対象(`vs`)の欄を足し、出典の行と同じ小さな行で描く。検査は足さない。[M pptx-generation「Pair the value with its denominator, timeframe, target or comparator」]

### 取り込まないもの

- 旧 D4・D12・D17(O5)、旧 D5(O4)
- [J §4.8] スライドの下部に結論の帯を置かない(O2)

## 実装の順番

1. D1・D18・D24・D8(手間が小さく効きが大きい)
2. C5・C6(デッキの規則の器と `accept`)→ D2・D3・D7・D11・D21・D30・D31
3. D22・D23・D25・D10・D14・D15・D20・D26
4. D13・D9・D29・D32
5. 調べるもの: D6・D27・D28

## MCP への影響(m7)

- MCP は vendor した core を使い、Cloudflare Workers で動く。
- `render_deck` は 5 枚まで。D2 の閾値はこれを前提にした。
- `outline`(D1)と、デッキの規則の結果(C5)を、`render_deck` の結果のどこに出すかを決める。MCP がデッキの PPTX をビューアーで作るか Worker で作るかで、`DeckEdgeResult` が MCP に返るかが変わるので、MCP のリポジトリで確かめてから決める。
- C6 の `accept`、D22 の `forecastFrom`、D23 の `status`、D25 の `increase`、D15 の `na`、D32 の `use` で、ツールのスキーマが大きくなる。`render_deck` の定義は図のスキーマを 2 回持つので、増える分を測ってから入れる。
- 新しい規則 id が `check_diagram`・`render_diagram` の結果に出る。MCP のツールの説明とテストの期待を更新する。
- Workers の CPU 時間: デッキの検査は描いた結果から 1 回だけ走らせる(C5)。D8 の照合は語の数が小さいので、図ごとの時間はわずかである。実装の PR で、ADR 0094 の重い図の時間が変わらないことを測る。

## 結果

- LLM がよく出す「事実だけのチャート」「決まり文句」「仮の文字の残り」「予測と実績の混同」を、描いた時点で知らせられる。
- デッキで初めて、スライドをまたぐ検査ができる。MCP でも `accept` で止められる。
- **見た目が変わるもの**: D22・D23・D25・D15・D29 は、新しい口を使ったときだけ見た目が変わる。既存の図とデッキの見た目は変わらない。D6 は調べるだけで、直すときは別の PR でスナップショットの変わる範囲を数える。
- 新しい規則はすべて `info` / `warn` なので、既存の図・デッキが描けなくなることは無い。既存のテストの図に新しい警告が出るときは、テストの期待を更新する。

## レビュー第 1 巡への対応

| 指摘 | 対応 |
|---|---|
| M1 デッキの規則の器が無い | C5・C6。背景に「今のデッキの仕組み」 |
| M2 D5 の前提が違う | 旧 D5 を取り下げ(O4)。D18 の観点に入れた |
| M3 [J] の文言をなぞっている | 「出どころとライセンス」のクリーンルームの手順。D8 の例を [M] の英語に替え、日本語の例は書かない。D18 の観点を [M] から取った。D2 の閾値を自分の根拠で決め直した |
| M4 D7 の誤検知 | D7 の満たし方に段組みの `text` の列と「文になっているタイトル」を足した。チャートの部品を列挙した。Q1 から canvas の `insight` を外した(O2) |
| M5 媒体の読み違い | C2 で範囲の言葉を決め直した。D9 の範囲と対象外を書いた |
| M6 描画を変える項目 | D15 を明示の口にした(O6)。D6 を調べるだけにした。「結果」に見た目の変わるものを書いた |
| m1 D3 の条件 | D3 に当てる形と当てない形を書き、項目数の照合を足した |
| m2 D2 の見せ方の定義 | D2 に種類の並び・連続を切るもの・閾値を書いた |
| m3 D8 の誤検知 | D8 に語の境界・自動の見出しの除外・利用者の文言・言語を書いた |
| m4 設定が MCP に届かない | C7。D20 の読み込みの順 |
| m5 兄弟と文の定義 | D9・D10 に書いた |
| m6 D14 の対象 | D14 を `corner` の部品と DSL の表に分けた |
| m7 MCP への影響 | 「MCP への影響」の節を足した |
| m8 優先順位と抜け | D1 を順番 1 にした。D21(タイトルの先頭のラベル)と D3 の照合を足した。D9 を順番 4 に下げた |
| n1 行の参照 | `lib/deck-layout.ts:338` に直した |
| n2 幅に依らない | C4 |
| n3 ハーベイボールの凡例 | 背景で「描画で付く」と書き直した |
| n4 D13 は記号 | D13 を D8 から分けた |
| n5 `last-mit` | 「出どころとライセンス」に書いた |
| n6 決定事項 | O1〜O8 に書いた |
