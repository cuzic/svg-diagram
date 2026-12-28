# ADR 0095: 資料の作法を、デッキ・図・文章・表の検査とスキルの手順に取り込む

- 状態: 決定・第 4 版(2026-12-10)。オーナーの決定 O1〜O10 を反映した。Opus のレビューは第 3 巡で収束した(`0095-opus-review-round1.md`・`round2.md`・`round3.md`。第 3 巡の Minor と nit も反映した。対応は末尾の表)。一部実装済み(D24 の DSL・JSON spec の図の検査、PR #578 の第 3 巡の判定を反映)
- 日付: 2026-12-10
- 基点: `origin/main`(d55fb852)
- 関連:
  - ADR 0055(デッキ)、ADR 0058(段組み)、ADR 0066(表紙)、ADR 0085(デッキの図の文字の大きさ)、ADR 0022(下書きの帯)
  - ADR 0088(`compare()` のセル)、ADR 0090(ガントの計画と実績)、ADR 0094(描画 1 回の作業量)
  - `lib/rules.ts`(`RULE_DOCS`・`RULE_LOCATION`)、`lib/finding-rules.ts`(`applyFindingAcceptance`)、`lib/config.ts`、`lib/term-rules.ts`、`lib/deck-spec-core.ts`、`lib/deck-layout.ts`、`lib/pptx-deck-edge-core.ts`、`lib/present/render-deck.ts`、`pptx-deck-diagram.ts`
- 出どころ(着想の記録。下の「出どころとライセンス」):
  - [J] carnot-tech/jinba-consulting-pptx-skill(8f58f73a、2026-12-10 に参照)。PolyForm Noncommercial 1.0.0。文言は写さない
  - [M] anotb/management-consulting-plugin(v2.4.1、2026-12-10 に参照)。MIT
- 範囲外(別の ADR にする): 表のセルの結合、数字と出典の一覧の照合、新しい部品(SIPOC、バリューストリームマップ、TOWS、RAPID、仮説つきのイシューツリー)、スキルの評価用データ(プロンプトと期待する性質の組)

## 背景

コンサルティングの資料作りには、図とスライドの作法が蓄積されている。結論をタイトルに書く、チャートに意味合いを添える、実績と予測を描き分ける、例示のデータを本物に見せない、などである。svg-diagram は図と、ADR 0055 以降はデッキを作るので、重なる作法がある。書き手の多くは LLM で、LLM は「事実だけのチャート」「決まり文句」「埋めていない仮の文字」を出しやすい。描いた時点で知らせれば、直す機会が作れる。

svg-diagram には次の検査がすでにある。
- 文章: `term-variant`・`term-avoid`・`text-mid-word-break`
- 数字: `table-sum-mismatch`・`stat-no-source`(DSL の `stat` だけ)
- 配置: `layout-unused-space`・`layout-*`
- チャート: `chart-axis-mismatch`・`a11y-color-only-emphasis`
- 部品の意味: RACI の「A がちょうど 1 つ・R が 1 つ以上」(`lib/spec-parts/raci.ts:24-25`)、ウォーターフォールの合計の照合
- 下書き: `draft-status`(DSL の `diagram({status: 'draft', statusLabel})`、ADR 0022)
- デッキ: 図の文字の大きさの警告(`smallTextWarning`、`lib/deck-layout.ts:338`、ADR 0085)

ハーベイボールの凡例は検査ではなく、描画で必ず付く(`lib/charts-harvey.ts:50`)。

足りないのは次の層である。
1. ページをまたぐ検査(タイトルの通し読み、見せ方の偏り、デッキ全体の表記のそろい)
2. 図が中身を正しく表しているか(実績と予測、例示のデータ、仮の文字、コストの増減の色)
3. 文章の癖(決まり文句、句点のそろい、1 つの箱に 2 文)
4. 表・マトリクスの作法(角のセル、該当なしのセル)

### 今のデッキの仕組み

デッキを描く道は 3 本あり、警告の形がそれぞれ違う。

| 道 | 入口 | 警告の形 | 図の検査 |
|---|---|---|---|
| JSON のデッキ → PPTX(Node の CLI) | `pptx-deck-diagram.ts` | `console.error` に `⚠ path: message` | デッキの中で描く |
| JSON のデッキ → PPTX(Worker) | `lib/pptx-deck-edge-core.ts` | `DeckEdgeResult.warnings: SpecIssue[]`(`{path, message}`、規則 id なし) | 呼び出し側(MCP)が図ごとに `renderSpecEdge` を先に呼ぶ(`:39`) |
| 発表・サイト(`site`・`serve`・`publish`) | `lib/present/render-deck.ts` | `warnings: string[]` | デッキの中で描く |

- `svg-diagram deck`(`deck-diagram.ts`、ADR 0018)は `.ts` / `.svg` を並べる HTML で、タイトル・`lead`・`callouts` を持たない。この ADR の対象外とする。
- `RULE_LOCATION`(`lib/rules.ts:299`)は `band | band-grouped | diagram` だけで、デッキの範囲が無い。

### 今の `accept` の仕組み

- `accept` は指摘を消さない。`severity` を `info` に下げ、「(許容: 理由)」を添える(`applyFindingAcceptance`、`lib/finding-rules.ts:32-35`)。
- `.svg-diagram.json` の `accept` は、`RULE_DOCS` に無い id を例外にする(`lib/config.ts:63-71`)。図の `accept` と合わせるときは図の側が勝つ(`:94`)。
- `accept` と `terms` は、CLI の道で設定ファイルから渡るだけである(`lib/spec-selective.ts:115`・`:161`)。図の JSON spec にもデッキのスキーマにも `accept` の欄は無い。

### 出どころとライセンス

- [J] は PolyForm Noncommercial 1.0.0 で、営利の組織・個人事業主の業務での利用には商用の契約が要る(30 日の評価だけは無償)。README は「タグ `last-mit` の版まで MIT」と書くが、公開のリポジトリのタグは `catalog-2026-11` だけである(2026-12-10 に確認)。svg-diagram は MIT である。
- 方針(O1・O10): [J] の**文言・語の一覧・レビューの雛形・閾値・コードは写さない**。[J] は着想の出どころとして節番号を記録するだけにする。決定の根拠と閾値は、[M] の文言か、svg-diagram 自身の測定で書く。
- [M] は MIT なので、著作権表示とライセンスを添えれば、文言も使える。著作権表示とライセンスの全文は `THIRD_PARTY_NOTICES.md` に置き、`package.json` の `files` に入れる。MCP の vendor にも同じファイルを持っていく(ソースの頭のコメントは bundle で消えうるため)。
- 語の一覧(D8)とレビューの雛形(D18)は、次の**クリーンルームの手順**で作る。
  1. 作る人(エージェント)には [J] のファイルを渡さない。この ADR も渡さず、観点の題目(例:「決まり文句」「タイトルと図の主張」)と [M] の該当する文だけを渡す。
  2. 語ごとに、[J] 以外の出どころを記録する。たとえば [M] の writing-style、文化庁「公用文作成の考え方」(2022)、公開の英語のスタイルガイド、svg-diagram の例・テストの図で実際に直した語。
  3. PR のレビューで、[J] の一覧と語が重なる割合を測り、PR の説明に書く。重なる語は、ほかの出どころがあるものだけを残す。
- この ADR の作成で [J] のファイルを読んだことが、[J] の言う評価にあたるかは、オーナーが判断する事柄である(この ADR では決めない)。

## オーナーの決定(2026-12-10)

- O1. [J] は写さずに作る(上のクリーンルームの手順)。
- O2. So what は「`lead`・`callouts`・段組みの `text` の列のどれかがある、またはタイトルが結論の文になっている」で満たす。デッキの見た目は変えない。[J] の「スライドの下部に結論の帯を置かない」は取り込まない(D7)。
- O3. 図の JSON spec とデッキの最上位に `accept` を足す(C6)。意味は O9 による。
- O4. 旧 D5(上限のある指標のフルスケール)は取り込まない。「軸で差をゆがめない」は D18 のレビューの観点に入れる。
- O5. 旧 D4(目次・ページ参照・サマリーの対応)・旧 D12(思考の枠組みの名前)・旧 D17(表の最終行の帰結の行)は、検査としては見送る。
- O6. 該当なしのセルは、明示の口(`na`)で描く。文字からは推測しない(D15)。
- O7. 決まり文句の一覧は狭く始める(日本語と英語で合わせて 30 語ほど)(D8)。
- O8. [M] の項目のうち、検査と小さな口はこの ADR に入れる(D22〜D32)。新しい部品とスキルの評価用データは、それぞれ別の ADR にする。
- O9. `accept` の意味は今のまま保つ(指摘を消さず、info に下げて理由を記録する)。そのうえで、MCP の結果の本文では、warn と、受け入れていない info と、受け入れた指摘を分けて示す(C1)。
- O10. [J] の文言をなぞった箇所(旧 D2 の閾値、D13 の形、D18 の 2 項目)は、[M] の文言か自分の測定を根拠に書き直す。[J] にしか根拠の無い「表の最終行の帰結の行」は、D18 の観点から外す。

## 決定

### 共通の約束

- C1. **重さと受け入れ**(O9)。
  - 新しい規則は `info` か `warn` で、描けない(`problem`)ものは無い。
  - `accept` した指摘は、今のとおり info に下げて理由を添える。消さない。
  - MCP(`render_diagram`・`check_diagram`・`render_deck`)の結果の本文は、指摘を「直すもの(warn)」「参考(受け入れていない info)」「受け入れ済み」の 3 つに分けて書く。受け入れ済みは件数と規則 id だけにする。LLM が受け入れ済みの指摘を直す対象と読まないためである。CLI の `check` の出力も同じ分け方にする。
  - 分けるために、`Finding` に `accepted?: string`(受け入れの理由)を足し、`applyFindingAcceptance` が設定する。今の `check-diagram.ts:452` のように文言の「(許容:」を文字列で探す判定は、この欄に置き換える。
  - `check --baseline` で info になった指摘(記録済みの警告)も「受け入れ済み」に入れる。
- C2. 規則の範囲は、コードにある区別で書く。「デッキ」は 3 つの道の JSON のデッキ、「canvas の図」は spec に `canvas` がある図、「図」はそれ以外も含む全部である。`Medium`(`slide` / `doc`)は古い `day:` の図かどうかの区別なので、範囲には使わない。
- C3. 図の規則は `RULE_DOCS` に足す。デッキの規則は C5 の `DECK_RULE_DOCS` に足す。どちらもスキルの文書(`skills/svg-diagram/`)に載せる。
- C4. 新しい図の規則は、文字と部品の種類だけで決まり、配置の幅に依らない。デッキの `fill` は、幅を変えて増えた規則 id で探索を止めるので(`lib/deck-layout.ts:412`・`:424`)、幅で出たり消えたりする規則を足すと、図の大きさの選び方が変わるためである。
- C5. **デッキの規則の器**。
  - デッキの検査は 1 つの純粋な関数 `deckFindings(deck, figures)` にする(`lib/deck-rules.ts`)。返す形は `{rule, severity, path, message}`。
  - `figures` はスライドごとの図の要約の配列で、段組みは列ごとに持つ: `{kinds: string[]; texts: string[]; items?: number}`。`kinds` は spec の部品の名前(`bars`・`stackedBars`・`steps` など。D2・D7 が使う語彙)、`texts` は読まれる文字、`items` は図がただ 1 つの `steps`・`chevron`・`pyramid` のときの項目数。
  - 要約は、描いた後の図(`LaidOutDiagram`)から 1 つの関数 `figureDigest(laidOut)` で取る。描いた図から取るので、`figure` が `.ts` のパスでも、文字が分かる。
  - 描いた図の帯の種類(`chart` など)は、spec の部品の名前と語彙が違う。そこで、spec から作った帯に元の部品の名前(`part?: string`)を残す。DSL の図の帯には、帯の種類から部品の名前への対応表を使い、対応の無い帯は `kinds` に入れない(その図は D2・D7 で判定しない)。
  - 3 つの道は、図を描いた後に `deckFindings` を 1 回だけ呼ぶ。Node の CLI は `⚠ [rule] path: message` で出す。Worker は `DeckEdgeResult` に `findings` と `outline`(D1)を足す(`warnings` はそのまま残す)。present は `warnings` に `[rule] ` を前置きして足す。
  - Worker の道では、MCP が呼ぶ `renderSpecEdge` の結果は描いた図を返さない。描いた図を持つのはデッキの core の中の `planFigureEdge`(`lib/pptx-edge.ts:37-41`)なので、要約を `FigurePlan` に足し、`deckAcceptFor` と `deckFindings` も core の中(`renderDeckPptxEdgeWith`)で通す。
  - 規則 id と説明は `DECK_RULE_DOCS` に置く。`RULE_LOCATION` には混ぜない。
- C6. **`accept` の口**(O3・O9)。
  - 図の JSON spec の最上位に `accept: {規則id: 理由}` を足す。CLI では設定ファイルの `accept` と合わせる(同じ id は spec が勝つ。今の `lib/config.ts:94` と同じ)。
  - デッキの最上位に `accept` を足す。デッキの規則と、デッキの中の全部の図の規則に効く。関数 `deckAcceptFor(deck)` が、各図の spec の `accept` にデッキの `accept` を合わせる(図の側が勝つ)。図に合わせるのは `RULE_DOCS` の id だけで、`DECK_RULE_DOCS` の id は `deckFindings` だけが読む。3 つの道は、図を検査する前にこれを通す。
  - `figure` が `.ts` のパスの図は spec を持たないので、デッキの `accept` は、その図を描くときの設定(`cfg.accept`)に合わせて渡す。
  - 設定ファイルの検証(`checkAccept`、`lib/config.ts:63-71`)は、`RULE_DOCS` と `DECK_RULE_DOCS` の id を両方許す。CLI の `pptx-deck` で、デッキの規則を案件全体で受け入れられるようにするためである。
  - スキーマの形: 設定ファイルの JSON スキーマ(`lib/schema-files.ts:138`)は規則 id ごとに説明を持つが、その形を図の spec には入れない。spec では `additionalProperties: {type: 'string'}` とし、id は実行時に検証する。知らない id は spec の誤りにせず、info(`accept-unknown-rule`)で知らせる。新しい core で受け入れた id を書いて保存した図を、規則の名前が変わった後や古い core でも描けるようにするためである。
  - スライドごとの `accept` は、必要が出るまで足さない。
- C7. 語の一覧と、案件の設定(`terms`・D20)は、CLI の道でだけ足し引きできる。MCP には設定ファイルが無いので、組み込みの一覧と C6 の `accept` だけが効く。

### 1. デッキ全体の検査

- D1. **タイトルの通し読み**: デッキを描いた結果に `outline` を足す。表紙を除く全スライドのタイトルを順に並べた文字列の配列である。MCP の `render_deck` は、これを結果の本文に出す。警告は出さない。書き手が、タイトルだけで話が通るかを読み直すためのもの。[M executive-presentations「Read the titles alone to test the argument」]、[J §2.6]
- D2. **見せ方の偏り**(`deck-same-form`、info):
  - 見せ方は、図の部品の種類の並びで比べる(例: `[bars]`、段組みなら列ごとの `[bars, text]`)。`bars` と `stackedBars` は別の種類とする。
  - 表紙・図の無いスライドは数えない。
  - 出す条件: 本文(表紙と図の無いスライドを除く)が 6 枚以上あり、同じ見せ方のスライドが本文の 6 割以上を占めるとき。連続かどうかは問わない。
  - 根拠: 比較のための繰り返しは正当で([M slide-design「Repeated layouts are useful for direct comparisons or a required template」])、短いデッキでは同じ見せ方の連続はたいてい比較である。一方、長いデッキで同じ見せ方が大半を占めると、別の論点が同じに見える([M slide-design「repetition without that purpose makes distinct ideas look interchangeable」])。6 枚・6 割の値は、実装の PR で確かめ、変えるときはこの ADR を直す。今のリポジトリの例のデッキは 1 枚のもの(`examples/forest-deck.json`)だけなので、確かめるために 8〜12 枚の例のデッキを `examples/` に足す(D32 の値もこれで測る)。
  - MCP の `render_deck` は 20 枚まで(MCP のリポジトリの PR #48。2026-12-20 のオーナーの決定で 5 枚から上げた)なので、MCP でも出る。
- D3. **タイトルに中身の個数**(`deck-title-count`、info):
  - 当てるのは、中身の個数を前置きする形(「数字 + つ / 個 + 抽象的な名詞」など)だけで、数がそのまま中身であるタイトル(拠点の数・倍率・序数・評価の段階の数)は当てない。
  - 当てる形と抽象的な名詞の一覧は、D8 と同じクリーンルームの手順で作る([J] の検査のコードと形が重なりやすいため)。満たす・満たさない例はテストの表にする。当てない例: 「5 拠点のうち 2 拠点」「3 倍」「第 2 段階」「5 段階評価で 4 以上」。
  - 加えて、そのスライドの図の要約に `items` があり(C5)、タイトルの数と違うときは `deck-title-count-mismatch`(warn)にする。
  - 根拠: 個数を先に決めると、中身を数に合わせて作りやすい([M executive-presentations「Do not force context slides into a short update or three findings into a case that turns on one」])。着想は [J §2.4・§2.9]。
- D11. **タイトルの「です・ます」**(`deck-title-polite`、info): スライドのタイトルが「です」「ます」で終わると知らせる。表紙は除く。[J §2.2]
- D21. **タイトルの先頭のラベル**(`deck-title-label`、info): タイトルが短い語(10 字以内)と「：」「:」で始まると知らせる。数字に挟まれた「:」(「10:30」「3:1」)は区切りとしない(`calloutOf`、`lib/deck-spec-core.ts` と同じ扱い)。`callouts` の `label` は対象外。[J §2.12]
- D30. **デッキ全体の表記のそろい**(`deck-term-variant`、warn): `termVariants`(`lib/term-rules.ts:36`)を、全スライドのタイトル・`lead`・`callouts` と、図の要約の `texts` を合わせたものに掛ける。図の中だけの揺れは今の `term-variant` が出すので、ここでは「スライドをまたぐ揺れ」だけを出す。[M client-deliverables「Keep units, periods, definitions, and scenario names consistent throughout」]
- D31. **強調の行がタイトルの言い換え**(`deck-callout-repeats-title`、info): `callouts` の `text` が、空白と句読点を除いてタイトルと同じか、タイトルを含むときに知らせる。[M slide-design「avoid repeating the title in a separate callout」]
- D32. **投影用と配布用**(`deck.use`): デッキの最上位に `use: 'projected' | 'read'` を足す(既定は今と同じ判定)。`projected` では、図の文字の大きさの警告(ADR 0085)の下限を上げる。値は実装の前に、今の例のデッキで測って決める。[M executive-presentations の文字の大きさの目安]

### 2. 図が中身を正しく表しているか

- 旧 D5: 取り下げ(O4)。
- D6. **凡例の位置**: この ADR では、チャートの種類ごとに凡例が「プロットの上」にあるかを調べ、一覧を作るだけにする。直すのは別の PR とする。
- D7. **So what のないチャートのスライド**(`deck-chart-no-message`、warn。O2):
  - チャートの部品は種類の一覧で決める: `bars`・`stackedBars`・`lines`・`combo`・`scatter`・`bubble`・`waterfall`・`tornado`・`histogram`・`boxplot`・`pareto`・`controlChart`・`mekko`・`treemap`・`sankey`・`radar`・`heatmap`・`forest`・`burndown`・`burnup`・`rangeBars`・`butterfly`・`strategyCanvas`・`funnel`。表に近い `harvey`・`compare`・`checkSheet`・`matrix` は含めない。
  - 次のどれかがあれば満たす: `lead`、`callouts`、段組みの `text` の列、または**結論の文になっているタイトル**。
  - 結論の文の判定は、末尾の括弧書き(「(%)」「(2025 年度)」)を除いてから、次のどれかで行う。
    - (a) 終わりが述語: 動詞の終止形(「〜する」「〜した」「〜している」「〜できる」「〜ない」)、形容詞の終止形、または「〜だ」「〜である」「〜です」「〜ます」。形容詞の「〜い」は、「違い」「扱い」「狙い」のような「い」で終わる名詞を除く一覧で判定する。
    - (b) 体言止めの結論: 主題の「は」か「が」の後に、数か比較の語(倍・割・%・上回・下回・超・未満)か、変化を表す漢語(上昇・低下・増加・減少・拡大・縮小・横ばい)が来て、そこで終わる(「〜に」「〜へ」を含む)。
    - 終わりが「推移」「比較」「内訳」「構成」「一覧」「分布」のような図の種類を表す名詞なら、(b) の「が」は連体修飾として満たさない。
    - 「の」「から」「へ」などの格助詞は数えない。
    - 英語のタイトルは判定しない(満たすものとして扱う)。英語の文の判定は、英語のデッキの例が揃ってから決める。
  - 例(実装のテストの表にする):
    - 満たさない: 「2020〜2025 年の地域別売上の推移」「主要 5 製品の月次出荷数の比較」「顧客区分別の解約率(2025 年度)」「当社が占めるシェアの推移(%)」「部門ごとの違い」
    - 満たす: 「売上は 3 年で 2 倍に」「解約の 6 割が初月に起きる」「関東だけが目標を下回った」「人件費が上昇」「解約率は業界平均より高い(2025 年度)」
  - [M client-deliverables「Use takeaway titles … The headline must be supported by the exhibit」]、[J §2.10]
- D22. **実績と予測の描き分け**:
  - `lines` と `combo` の系列に `forecastFrom: カテゴリの名前` を足す。そのカテゴリから先が予測である。名前で指すのは、番号より書き間違いに強いため。名前が無ければ spec の誤り。
  - 線は、境のカテゴリの点を実績と予測の両方が持ち、予測の区間を点線で描く。`combo` の棒は、予測の棒を薄い塗りと点線の枠で描く。系列名の横に「見込み」の印を出す。
  - PPTX でも同じに描く(線は `prstDash`、`lib/pptx/line-shapes.ts:22`)。
  - 既存の `ideal`(`lines` だけ。系列全体が計画・理想の線)とは別の意味である。`combo` には `ideal` は無く、この ADR でも足さない。
  - 検査: 系列名や軸名に「予測」「見込み」「計画」「forecast」があるのに、`forecastFrom` も `ideal` も無いときに info(`chart-forecast-unmarked`)。
  - [M executive-presentations「distinguish actuals and forecasts」、thought-leadership「distinguish actuals from forecasts」、pitch-deck「separate estimates from achieved client results」]
- D23. **例示のデータの印**:
  - 図の JSON spec の最上位に、DSL と同じ `status` と `statusLabel` を足す(ADR 0022 の帯)。
  - `status` の値に `'illustrative'` を足す。帯は `'draft'` と同じで、`statusLabel` の既定が「例示」になる。
  - 例示の印は、出した後も残すものである。そこで `'illustrative'` には `draft-status`(「公開前に外す」、`lib/bands/status.ts:13`)を出さず、`check --forbid-draft` でも warn にしない。`statusLabel: '例示'` を `'draft'` に付けて表すと、この「外す」の知らせと逆向きになるので、スキルの文書では `'illustrative'` を使うと書く。
  - スキルの文書に「作り話のデータの図は `status: 'illustrative'` にする」と書く。
  - [M slide-design「Label generated or illustrative visuals where they could be mistaken for … observed results」、writing-style「mark an example as fictional」]
- D24. **埋めていない仮の文字**(`text-placeholder`、warn):
  - 図とデッキの文字のうち、次の仮の文字を知らせる: `TBD`・`TODO`・`XXX`・`xx%`・`○○`・`◯◯`・`???`・`lorem ipsum`。
  - 「要確認」は含めない。svg-diagram では、確認が要るという状態を示す正規の語として、タグ・前提の印・スタンプに使われている(`examples/mindmap-tags.ts:12`・`examples/cloud-inferred-marks.ts:16`・`examples/small-constraints.ts:15` など。実装の仕様を書くときに確かめた)。
  - `TBD`・`TODO`・`XXX`・`xx%`・`???` は、後ろが文字列の終わり・改行・句読点・括弧(開きも閉じも)・「:」・「?」「!」・矢印のときだけ当てる(「XXL」「TODO リスト」は当てない)。改行は行の終わりとして扱う(この部品では `\n` が段落を分けるので、行末に残った仮の文字は読み手にも行末に見える。PR #578 のレビュー第 1 巡 M2・m1)。
  - `○○`・`◯◯`・`lorem ipsum` は、正当な語に当たる心配がほぼ無いので、後ろの条件を付けずにどこに出ても当てる(「○○様」「○○円」「Lorem ipsum dolor sit amet」も当てる。同 m2)。
  - ただし次は当てない(PR #578 のレビュー第 2 巡 m1、第 3 巡で狭めた): `○○`・`◯◯` を含む、記号 `●○◯◎△×▲` の一続きの並びが、塗りの丸 `●` か二重丸 `◎` を含むとき(「●●●○○」「◎○○△」の評価の点。「株式会社○○○○」「▲○○億円」「○○×3台」は当てる)。`TODO` が列・レーン・グループの見出しの全体のとき(看板の列の見出し。表のセルや数値の欄の `TODO` は当てる)。後ろの `.` の次が小文字の英字 2〜4 文字で語が終わるとき(「TODO.md」「XXX.com」。「XXX.XX円」「TBD.2026年」は当てる)。
  - 後ろの区切りには、ほかに `…`・`・`・`/`・`／` を含む。
  - 括弧は開き・閉じとも、和文と欧文の全部を含む(`()（）[]［］{}｛｝「」『』【】〔〕〈〉《》<>`)。「(仮)」は、正式な名前に付くことがある(「(仮称)」「プロジェクト名(仮)」)ので含めない。
  - 仮の文字の一覧は [J] の検査と語が重なりうるので、語ごとに [J] 以外の出どころ(一般の組版・編集の慣習、svg-diagram の例で実際に残っていた語)を記録する(クリーンルームの手順 2)。
  - [M client-deliverables「Do not invent a number, source, owner, date … to fill a design」の裏返し: 作らずに仮の文字を置いたなら、出す前に気づけるように]
- D25. **コストのウォーターフォールの色**: `waterfall` に `polarity: 'revenue' | 'cost'`(既定 `'revenue'`)を足す。`'cost'` では、増加を赤・減少をアクセントで描く。始点・小計・総計の色は変えない。今は棒ごとの `tone` でしか変えられない(`lib/spec-parts/waterfall.ts:15`)。[M pptx-generation「reverse their business meaning for measures such as costs where an increase is unfavorable」]
- D26. **日付のある工程の箱**(`steps-has-dates`、info): `steps`・`chevron` の項目に日付・月・週・四半期の表記(`2026/4`・`4月`・`Q2`・`W12`)があると、ガント(`gantt`)か時系列(`timeline`)を勧める。`steps` のスキーマ自身が「with no dates」とする部品である(`lib/spec-parts/steps.ts:7`)。[M pptx-generation「Equal-width phase boxes are not a time-scaled schedule」]

### 3. 文章

- D8. **決まり文句**(`text-stock-phrase`、info。O7):
  - 一覧は `lib/stock-phrases.ts` に置く。日本語と英語で合わせて 30 語ほどから始め、語ごとに出どころと言い換えを持つ。作り方は「出どころとライセンス」のクリーンルームの手順による。
  - 英語の語は、[M writing-style] の 2 例("unlock value"、"in today's rapidly evolving landscape")に加えて、公開の英語のスタイルガイドと、svg-diagram の例で直した語から取る。
  - 照合は語の境界で取る。後ろに漢字が続く語は外す。
  - 部品が自動で書く見出し(canvas の型の見出し、凡例の既定の語)は対象外。
  - メッセージに「利用者が指定した文言なら変えない」を添える。
  - 言語: `DiagramData` に `lang?: 'ja' | 'en'` を足し、spec の `lang` を渡す(今は `lib/spec.ts:99` で取り除かれている)。`lang` の無い図(DSL の図を含む)は、文字列ごとに文字の種類で決める(かな・漢字を含めば日本語の語、ラテン文字だけなら英語の語を当てる)。
- D13. **文中のダッシュ**(`text-dash-joint`、info): 日本語の文の中で、「—」「―」「――」が 2 つの文をつなぐ位置(前が述語で終わり、後ろが次の文として読める)にあるときに知らせ、句点か読点か括弧への書き換えを勧める。範囲・数字の間(「3―5 月」)と、行頭の記号は当てない。英語の文の em dash は、引用や固有の書式で正当に使われるので、最初は当てない。D8 とは別の照合にする(語ではなく記号の使い方のため)。[M writing-style「Use periods, commas, or parentheses instead of em dashes in original prose」](英語の文についての文で、日本語の文に当てるのはこの ADR の判断)。着想は [J §7.9]。
- D9. **1 つの箱に 2 文**(`text-two-sentences`、info):
  - 範囲はデッキの図と canvas の図(C2)。デッキの図は `deckFindings` が図の要約の `texts` から出す(図の検査は自分がデッキの中にあるかを知らないため)。canvas の図は、図の検査が spec の `canvas` を見て出す。
  - デッキの `lead`(スキーマが 1〜2 文を許す)・`notes`・`source`、吹き出し(`comic`)は対象外。
  - 文の数え方: 「。」「！」「？」で区切り、最後の区切りの後に 2 字以上の文字が残れば、それも 1 文と数える。「」と () の中の区切りは数えない。改行は区切りにしない。
  - [J §7.24]
- D10. **句点のそろい**(`text-period-mixed`、info):
  - 兄弟は「1 つの部品の、同じ欄の文字列の集まり」とする。例: `steps` の全項目の `body`、表の 1 列のセル、`compare` の全セルの `note`。1 つの箱の `title` と `body` は兄弟ではない。
  - 兄弟のうち 1 文のもの(D9 の数え方)の末尾に「。」があるものと無いものが混じると知らせる。2 文以上の文字列は数えない。
  - [J §7.25]

### 4. 表・マトリクス

- D14. **角のセル**(`table-corner-empty`、warn):
  - `corner` を任意で持つ部品で `corner` が無いとき: `matrix`・`compare`・`harvey`・`heatmap`・`raci`・`journeyMap`・`checkSheet`。既定の見出しを持つ `qfd` は外す。
  - DSL の `table` で `rowHeader: true` かつ `columns[0].label` が空のとき。JSON の `table` は `label` が必須なので起きない。
  - [J §4.102]
- D15. **該当なしのセル**(O6):
  - DSL の `TableCellSpec` に `na: true` を足す。JSON の `table` では、セルに文字列・数のほか `{na: true}` のオブジェクトを許す。今の `CELL`(`lib/spec-kit.ts:184`)は `journeyMap` も使う(`lib/spec-parts/journey-map.ts:11`)ので、`CELL` は広げず、`table` だけが使う `TABLE_CELL` を別に作る。
  - 「—」をグレーの文字で描き、読み上げでは「該当なし」と読む。文字からは推測しない(`compare` の `-` は「評価しない」の印で、表の `-` は負号や「変化なし」でもありうる)。
  - 検査: 行の途中の空のセル(左右に中身がある)に info(`table-cell-empty`)で `na` を勧める。JSON のセルは空にできない(`minLength: 1`)ので、この検査は DSL の表だけで起きる。
  - [J §6]

### 5. 進め方(スキル)

- D18. **文脈を持たないレビュー**: スキルの手順に「作り方を伝えずに、別のエージェントに完成した図・デッキだけを渡して読ませる」工程を足す。雛形は `skills/svg-diagram/references/review.md` に、クリーンルームの手順で書く。観点の題目と、その出どころの [M] の文は次のとおり(作り手に渡すのはこの表だけ)。

  | 観点の題目 | [M] の文 |
  |---|---|
  | 見出しの主張と図の裏づけ | client-deliverables「The headline must be supported by the exhibit and its qualifications」 |
  | 相関と因果、予測と実績 | client-deliverables「Do not turn an association into a causal claim or a forecast into an achieved result」 |
  | 数字のそろい | client-deliverables「Reconcile figures across prose, tables, charts, and appendices」 |
  | 軸と幾何(O4) | executive-presentations「Avoid unlabeled truncated axes」、pptx-generation「The rectangle's geometry must encode the calculation」 |
  | 見せ方の繰り返し | slide-design「repetition without that purpose makes distinct ideas look interchangeable」 |
  | 図が意図した関係を表しているか | client-deliverables「Test that a chart actually represents the intended relationship, not merely that it renders」 |

- D20. **禁止語**(`term-forbidden`、warn。C7):
  - `.svg-diagram.json` の `Config` に `forbiddenTerms: string[]` を足す(置き換え先の無い `term-avoid`)。
  - リポジトリに入れたくない語(顧客名・案件の符号)のために、`.svg-diagram.local.json` も読む。`loadConfig` は、ローカルのファイルの `forbiddenTerms` と `terms` を設定ファイルのものに**足し合わせる**(上書きしない)。
- D27. **デッキの一覧画像**: present の道に、全スライドの縮小図を 1 枚に並べた PNG を出す口を足すかを調べる。図を並べる既存の `contact`(`contact-sheet.ts`・`lib/contact.ts`)を出発点にする。Worker には PNG の書き出し(`rasterize`)があるので作れる見込みがある。MCP の `render_deck` がこれを返せるかは、MCP のリポジトリで確かめる。CPU 時間(図の枚数 × 書き出し)を測る。[M slide-design「Inspect a contact sheet or slide sequence」]
- D28. **RAG(赤・黄・緑)の状態表示**: svg-diagram の部品で RAG に使われているもの(表の `tone`、`matrix` の色)を調べ、色だけで状態を示している場合の検査(既存の `a11y-color-only-emphasis` で足りるか)を確かめる。この ADR では調べるだけにする。[M executive-presentations「Give RAG status a text label or symbol in addition to color, and define its meaning」、project-governance「Show RAG status with definitions and trend」]
- D29. **数字の大きな表示**: DSL の `stat` に、期間(`period`)と比較の対象(`vs`)の欄を足し、出典の行と同じ小さな行で描く。検査は足さない。JSON の部品に `stat` は無いので、MCP には効かない。[M pptx-generation「Pair the value with its denominator, timeframe, target or comparator, source」]

### 取り込まないもの

- 旧 D4・旧 D12・旧 D17(O5)、旧 D5(O4)
- [J §4.8] スライドの下部に結論の帯を置かない(O2)

## 実装の順番

1. D18・D24・D8(`lang` の受け渡しを含む)・C1 の結果の分け方
2. C5・C6・D1(結果の形を 1 回で変える)→ D2・D3・D7・D9・D11・D21・D30・D31
3. D22・D23・D25・D10・D14・D15・D20・D26
4. D13・D29・D32
5. 調べるもの: D6・D27・D28

## MCP への影響

- MCP は vendor した core を使い、Cloudflare Workers で動く。`THIRD_PARTY_NOTICES.md` も vendor に持っていく。
- `render_deck` は 20 枚まで(2026-12-20 に 5 枚から上げた)なので、D2 は MCP でも出る。
- `outline`(D1)と、デッキの規則の結果(C5)を、`render_deck` の結果のどこに出すかを決める。MCP がデッキの PPTX をビューアーで作るか Worker で作るかで、`DeckEdgeResult` が MCP に返るかが変わるので、MCP のリポジトリで確かめてから決める。
- Worker の道では、図の検査は MCP が図ごとに `renderSpecEdge` で走らせる。MCP は、その前に `deckAcceptFor`(C6、core が export する)を通す。図の要約と `deckFindings` は core の中(`renderDeckPptxEdgeWith`)で通るので(C5)、MCP は `DeckEdgeResult.findings` を受け取るだけでよい。
- スキーマの大きさ: C6 の `accept`(`additionalProperties: string` の形)、D22 の `forecastFrom`、D23 の `status`・`statusLabel`、D25 の `polarity`、D15 の `{na: true}`、D32 の `use` で、ツールのスキーマが大きくなる。`render_deck` の定義は図のスキーマを 2 回持つので、`$defs` で共有できるかを確かめ、増える分を測ってから入れる。
- 保存した図の互換: MCP の `save_diagram` で保存した spec に新しい欄が入ると、古い core は `additionalProperties: false` で拒む。MCP の core を先に更新し、そのあとで新しい欄をスキーマに出す順にする。
- 新しい規則 id が `check_diagram`・`render_diagram` の結果に出る。結果の本文の分け方(C1)とあわせて、MCP のツールの説明とテストの期待を更新する。
- Workers の CPU 時間: デッキの検査は描いた結果から 1 回だけ走らせる(C5)。D8 の照合は語の数が小さいので、図ごとの時間はわずかである。実装の PR で、ADR 0094 の重い図の時間が変わらないことを測る。

## 結果

- LLM がよく出す「事実だけのチャート」「決まり文句」「仮の文字の残り」「予測と実績の混同」を、描いた時点で知らせられる。
- デッキで初めて、スライドをまたぐ検査ができる。MCP でも `accept` で理由を記録でき、結果の本文では受け入れ済みとして分けて示される。
- **見た目が変わるもの**: D22・D23・D25・D15・D29 は、新しい口を使ったときだけ見た目が変わる。既存の図とデッキの見た目は変わらない。D6 は調べるだけで、直すときは別の PR でスナップショットの変わる範囲を数える。
- 新しい規則はすべて `info` / `warn` なので、既存の図・デッキが描けなくなることは無い。既存のテストの図に新しい警告が出るときは、テストの期待を更新する。

## レビューへの対応

### 第 3 巡(収束。Minor と nit を反映)

| 指摘 | 対応 |
|---|---|
| m1 Worker の道で図の要約が作れない | C5 で、要約を `FigurePlan` に足し、`deckAcceptFor`・`deckFindings` を core の中で通すことにした。「MCP への影響」も直した |
| m2 帯の種類と部品の名前の語彙 | C5 で、帯に元の部品の名前(`part`)を残し、DSL の帯は対応表で引くことにした |
| m3 受け入れ済みの印 | C1 に `Finding.accepted` と、ベースライン済みの扱いを書いた |
| m4 `.ts` の図と知らない id | C6 に `cfg.accept` での受け渡し、`RULE_DOCS` の id だけを図に合わせること、知らない id を info にすることを書いた |
| m5 D7 の判定の端 | D7 に、末尾の括弧の除去、「い」で終わる名詞の除外、連体修飾の「が」、漢語の変化の語、英語のタイトルの扱いと、その例を足した |
| m6 例示と `draft-status` の向き | D23 で `status: 'illustrative'` を足し、`draft-status` と `--forbid-draft` の対象から外した(第 2 巡 m4 の「別名として足す」案) |
| m7 D3 の根拠と形の重なり | D3 の根拠に [M] の文を足し、当てる形と語の一覧をクリーンルームの手順で作ることにした |
| m8 D2・D32 を確かめる材料 | D2 に、8〜12 枚の例のデッキを足すと書いた |
| n1 `CELL` は `journeyMap` も使う | D15 で `TABLE_CELL` を別に作ることにした |
| n2 D24 の境界の矛盾と出どころ | D24 の当て方を「全体か、後ろが区切り」にし、出どころの記録を書いた |
| n3 D22 の出どころ | pptx-generation を外した |
| n4 D13 の根拠 | [M] の文が英語についてであることと、着想の [J §7.9] を書いた |
| n5 D27 の出発点 | 既存の `contact` を書いた |

### 第 2 巡

| 指摘 | 対応 |
|---|---|
| M1 `accept` は止めない・デッキの id・図への受け渡し | O9・C1(今の意味を保ち、結果の本文で分ける)。C6 に `checkAccept` の範囲、`deckAcceptFor`、スキーマの形を書いた。背景に「今の `accept` の仕組み」 |
| M2 D7 の文の判定が緩い | D7 の判定を「述語で終わる」と「体言止めの結論」にし、格助詞を外した。満たす・満たさない例を書いた |
| M3 D2 の閾値が逆に効く | D2 を「本文 6 枚以上で、同じ見せ方が 6 割以上」にした。根拠を [M] の文で書いた |
| M4 [J] の文言の残り | O10。D18 を [M] の文の表に替え、帰結の行の観点を外した。D13 を [M] の根拠と自分の形で書き直した。D2 の閾値を替えた。クリーンルームの手順 1 で、この ADR を作り手に渡さないとした |
| m1 `lang` が図に届かない | D8 に `DiagramData.lang` と、文字の種類での判定を書いた |
| m2 `deckFindings` の引数 | C5 に `figures` の要約と `figureDigest` を書いた |
| m3 `forecastFrom` の意味 | D22 にカテゴリの名前・境の点・棒の描き方・PPTX を書いた |
| m4 D23 と `statusLabel` の重なり | D23 を `status`・`statusLabel` の JSON への持ち込みにし、新しい規則は作らないことにした(値 `illustrative` は第 3 巡 m6 で足した) |
| m5 デッキの図だけの判定 | D9 をデッキの検査の側で出すことにした |
| m6 `na` の置き場所 | D15 に JSON のセルのオブジェクトと、DSL だけの検査を書いた |
| m7 英語の語の出どころ・著作権表示 | D8 に [M] 以外の出どころ、「出どころとライセンス」に `THIRD_PARTY_NOTICES.md` を書いた |
| m8 順番の依存 | 実装の順番を直した |
| m9 MCP の抜け | 「MCP への影響」に、スキーマの形、保存した図の互換、一覧画像の CPU 時間、`accept` の受け渡し、著作権表示を足した |
| n1 D7 の部品 | `strategyCanvas`・`funnel` を足した |
| n2 「5 段階評価」 | D3 の当てない例に書いた |
| n3 [M] の出どころの名前 | D23・D28 の出どころを直した |
| n4 時刻・比 | D21 に書いた |
| n5 `polarity` | D25 を `polarity: 'revenue' \| 'cost'` にし、始点・小計・総計の色が変わらないと書いた |

### 第 1 巡

| 指摘 | 対応 |
|---|---|
| M1 デッキの規則の器が無い | C5・C6。背景に「今のデッキの仕組み」 |
| M2 D5 の前提が違う | 旧 D5 を取り下げ(O4)。D18 の観点に入れた |
| M3 [J] の文言をなぞっている | 「出どころとライセンス」のクリーンルームの手順。第 2 巡 M4 で仕上げた |
| M4 D7 の誤検知 | D7 の満たし方に段組みの `text` の列と結論の文のタイトルを足した。チャートの部品を列挙した |
| M5 媒体の読み違い | C2 で範囲の言葉を決め直した。D9 の範囲と対象外を書いた |
| M6 描画を変える項目 | D15 を明示の口にした(O6)。D6 を調べるだけにした。「結果」に見た目の変わるものを書いた |
| m1〜m8・n1〜n6 | 第 2 版で対応(第 2 巡のレビューの表で確認済み) |

## 実装の結果: C5・C6・D1 と、タイトルの検査 D11・D21・D31(2026-12-20)

- `lib/deck-rules.ts`: `DECK_RULE_DOCS`、`deckFindings(deck, accept)`、`deckOutline`、`deckAcceptFor`、`figureAccept`。検査は描く形に直したデッキ(`prepareDeck` の後。「here」・問いのスライドのタイトルが入っている)に掛ける。`prepareDeck` はスライドの数と順を変えないので、場所は書いたデッキの `slides[i]` のまま。
- 3 つの道: `pptx-deck` は `⚠ [規則] 場所: 文`、present(`serve`・`site`)は `warnings` に `[規則] ` を付けて足す、Worker は `DeckEdgeResult` に `findings` と `outline` を足した(描けなかったときは空)。
- C5 の `figures`(図の要約)と `figureDigest` は、使う規則(D2・D3・D7・D9・D30)と一緒に次の PR で入れる。この PR の規則は、スライドの文字だけで決まる。
- C6: 図の JSON spec とデッキの最上位の `accept` は `{規則id: 理由}`(理由は 200 字まで。デッキは 30 個まで、図はデッキから渡る分と合わせて 60 個まで)。Worker は `prepareDeck` の後で図に渡すので、目次の地図や議題の表のように、デッキが作る図にも効く。スキーマの検証器(`lib/spec-validation.ts`)に、キーの自由な object(`additionalProperties` にスキーマ、`propertyNames`、`maxProperties`)を足した。CLI の道は、`.ts` の図にも渡るように、デッキの `accept` を設定(`cfg.accept`)に合わせて渡す(デッキが設定に勝ち、図が両方に勝つ)。
- `accept-unknown-rule` は全部入りの描画(`legacy-core`。MCP の `svg-diagram/spec/edge` もこれ)でだけ出す。規則の id の一覧は、説明を bundle に入れないために `lib/rule-ids.ts`(`RULE_IDS`)に分け、`RULE_DOCS` と同じであることをテストで確かめる。`RULE_DOCS` をそのまま読み込むと `./browser` が約 52 KB 増えた。部品を選んで描く道(`pptx-deck` などの JSON の図)では出さない。
- 指摘の場所は、書き手が書いた欄を指す: 問いのスライドは `slides[i].question`、議題の項目は `slides[i].item`、「here」のスライドは `slides[i].section`。議題の番号(「K1 」)は外してから検査する。
- 既知の限り: `deck-fill-width` はデッキが出す警告で、Worker では規則の id を持たないので、`accept` で下げられない(この ADR より前からの形)。
- D11 は「です」「ます」で終わるもの(後ろの句点・感嘆符は除く)だけに当てる。「でした」「ません」は当てない。D21 の「数字に挟まれたコロン」は、ラベルの最後と次の字がどちらも数字のとき。

## 実装の結果: D2・D3・D7(2026-12-20)

- 図の要約は、ADR の `figureDigest(laidOut)` ではなく、JSON の図の spec から取る(`specDigest`: 部品の名前の並びと、図がただ 1 つの `steps`・`chevron`・`pyramid` の項目数)。`.ts` の図(パス)のあるスライドは、D2・D3 の食い違い・D7 で判定しない。MCP は JSON だけなので、MCP では漏れない。`.ts` の図のデッキでも要るなら、帯に部品の名前を残す形に広げる。D9・D30 の `texts` はまだ取らない(次の PR)。
- D2: 見せ方は、図の部品の名前を `+` でつなぎ、段・セルは列ごとに ` | ` でつなぐ(文の列は `text`)。6 枚・6 割は ADR のまま。目次の地図(デッキが作る図)も数える。
- D7: 満たすものに、問いのスライドの `answer`(リードの場所に描く)を足した。(b) の主題の「は」「が」は、語(漢字・カタカナ・数字・英字・閉じ括弧)の後のものだけ。名詞を修飾する「が」(「売上が大きい上位3社」)は見分けない。(b) の変化の語は ADR の閉じた一覧のままで、改善・悪化・回復・未達・最高・最低・首位 は入れていない(レビュー #642 n8)。(a) の「い」で終わる名詞の一覧は 30 語ほど(違い・扱い・狙い・問い・使い など)。
- D3: 形と名詞の一覧は、ADR も [J] も渡さない別のエージェントに、観点の題目と [M] の 1 文だけを渡して作った(クリーンルームの手順)。語ごとの出どころ: (M) Minto『The Pyramid Principle』の「中身の無い主張(「問題が 3 つある」)を避ける」、(A) Alley『The Craft of Scientific Presentations』の主張の見出し、(P) 米連邦 Plain Language Guidelines の「Use informative headings」、(G) スライドやブログの見出しの型の一般の観察。日本語は ポイント(G,A)・理由(M)・課題(M)・要因(M)・施策・視点・観点・教訓・要素・秘訣・コツ・原則・柱・法則・メリット・鍵・カギ・学び(G)・提言(M)・論点(M)、英語は takeaways(A,G)・reasons(M)・lessons・pillars・principles・tips(G)・insights(G,A)・factors(M)・ways・secrets・keys(G)・things(G,P)・points(A)・challenges(M)・considerations(P)・learnings(G)。作り手が「確かでない」とした 条件・特徴・ステップ は外した。1 と「第」の後の数、末尾か区切りの前に名詞が無い形(「3 つの課題を解消し…」)は当てない。[J] の一覧との重なりは、作り手が [J] を開かない手順なので、この PR では測っていない(レビューで測る)。

## 実装の結果: D9・D30(2026-12-20)

- 図の文字は、JSON の図の spec から取る(`specTexts`)。id・参照・列挙の値の欄(`type`・`id`・`from`・`to`・`tone`・`kind` など)を除く、すべての文字列を読む(部品ごとの欄の一覧を持たない。列挙の値は「。」を持たず、綴りも揺れないので、D9・D30 には出てこない)。漫画は除く。`.ts` の図の文字は読まない(D2 と同じ shortcut)。
- D9(`text-two-sentences`)はデッキの規則として `deckFindings` が出す(id は `DECK_RULE_DOCS`)。canvas の図の側(図の検査が spec の `canvas` を見て出す)はまだ作っていない。区切りは「。」「！」「？」だけで、英語の文の `.` は数えない。
- D30(`deck-term-variant`)は、`termVariants` をデッキ全体の文字(タイトル・`lead`・`answer`・`callouts`・列と区画の文・図の文字)に掛け、表記が 1 枚のスライドの中にしか出ない揺れは出さない(図の中なら `term-variant` が出す)。語は単語として比べる(「ユーザー」は「ユーザ」を含まない)。英字は `termVariants` が大小の型ごとに最初の綴りだけを残すので、メッセージに出る表記と枚数は一部になることがある。全部大文字の見出し(`THE PLAN`)も揺れとして出る(レビュー #643 m5・m6、残した)。

## 追加の決定 D33: 表の多いデッキ(2026-12-28、オーナーの決定)

- 背景: デッキを JSON で書くと、表(`table`・`compare`・`harvey`・`matrix`・`fmea`・`raci`・`qfd`)をそのまま並べたデッキになりやすい。表は細部を見せるが、言いたいことは見せにくい。
- 決定: 規則 `deck-table-heavy`(警告)。**表だけのスライド**(表紙でなく、図があり、図がすべて上の表の部品だけ。文・一覧の段は数えない)が **3 枚続く**か、**図のスライドの 4 割以上**が表だけのとき知らせる。
  - 値はデッキの `tableHeavy: {run, share}` で変える(`run` は 2〜50、`share` は 0.05〜1)。割合は、図のスライドが 6 枚以上のときだけ見る(D2 の `deck-same-form` と同じ下限。1〜2 枚のデッキの表 1 枚で警告しない)。
  - 付録: `sections` の節に `"appendix": true` を付けると、その節と中の節のスライドは数えない。スライドの節は ADR 0097 D2 のとおり後ろのスライドに引き継ぐので、付録の最初の 1 枚(扉の表紙でもよい)に `section` を書けば足りる。付録のスライドは続きを切る(本編の表 2 枚・付録・本編の表 1 枚は「3 枚続く」にならない)。
  - 警告の文に「付録の節に `"appendix": true` を付ければ、その節のスライドは数えなくなる」と書く。
  - 表と図が混ざるスライド、`.ts` の図(D2 と同じ shortcut)、ターミナルだけのスライド、デッキが作る図(「いまここ」の地図・項目の一覧の表、ADR 0098・0110。書き手が `figure`・`columns`・`cells` を書いていないスライド)は表だけに数えない。続きはそこで切れる。
  - 続きと割合の両方に当たれば、2 件出す(続きは場所を、割合はデッキ全体を指す。直す場所が違う)。
  - 表の形の部品のうち、`whyWhyTable`・`checkSheet`・`isIsNot` のように、表の形でも中身が分析の図であるものは数えない(それ自体が要点を見せる図なので)。
- 実装: `lib/deck-rules.ts` の `deckFindings`。`accept` の `deck-table-heavy` で、理由を書いて情報に下げられる。

