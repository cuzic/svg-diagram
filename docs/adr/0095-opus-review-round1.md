対象: ブランチ `docs/adr-0095-slide-writing-rules`(基点 `origin/main` d55fb852、未コミットの `docs/adr/0095-slide-writing-rules.md`)。ADR 0095(コンサル資料の作法を、デッキ・チャート・文章・表の検査とスキルの手順に取り込む)。参考元は jinba-consulting-pptx-skill 8f58f73a の一部のファイル(scratchpad の `jinba/`)

# ADR 0095 レビュー(第 1 巡、Opus)

## 結論(先に)

方向はよい。LLM の書き手は「事実だけのチャート」と決まり文句を出しやすい。そこを描いた時点で知らせるのは、svg-diagram の検査の延長として筋が通っている。D18(文脈を持たないレビュー)と D1(タイトルの通し読み)は、手間が小さく効きが大きい。

ただし、コードと突き合わせると、前提の誤りが 4 つある。どれも、実装を始める前に直す必要がある。

- (M1) **デッキの規則を入れる仕組みが無い。** デッキの警告は規則 id を持たない `SpecIssue {path, message}` で、デッキには `accept` も無い。`RULE_LOCATION` の範囲は `band | band-grouped | diagram` だけである。だから、C1「どれも `accept` で止められる」と C3「`rules.ts` に足す」は、D2・D3・D7・D11 には今のコードでは成り立たない。デッキを描く道も 3 本あり、`DeckEdgeResult.warnings` はそのうち 1 本(Worker の PPTX)だけで使われている。
- (M2) **D5 の判定の前提が、チャートの作りと合わない。**
  - `percent: true` は 100% 積み上げのことで、軸は常に 0〜100 になる(切れることが無い)。
  - JSON の `bars` は軸の範囲を指定できず、0 を必ず含む。`lines` は `yMin` / `yMax`、`combo` は `y.min` / `y.max` で、`domain` は DSL の一部のチャートにしか無い。
  - 結果として D5 が実際に出すのは、ほぼ「100 で終わらない」の場合だけになる。たとえば 2〜5% の率を 0〜100 で描けと勧めてしまう。しかも MCP では止める手段(`accept`)が無い。
- (M3) **ライセンスの方針(文言を写さない)を、ADR 自身が守り切れていない。**
  - D8 の例(「まさに」「画期的」「担保」「〜の実現」「〜することが可能」)と分類名(中身の無い強調・名詞にしたビジネス語)は、jinba の `ai-smell-lexicon.md` §1・§2 の語と分類の言い換えである。
  - D12・D13 は、同じファイルの §2 の 2 項目そのものである。
  - D18 の観点(「タイトルと図の結論の食い違い」「裏づけの無い評価語」)は、`content-review-prompt.md` の確認項目 2・3 の見出しとほぼ同じ文言である。
  - 30 語の一覧をこの ADR から作り始めると、jinba の一覧の部分写しになる。クリーンルームの手順を ADR に書く必要がある。
- (M4) **D7 は、jinba 自身の作法に従ったスライドに誤検知する。**
  - jinba は「So what はタイトルか右カラムに置く」(§2.1・§4.8)とし、「タイトル直下の説明行を置かない」(§3)とする。
  - ところが D7 は `lead` か `callouts` が無いと警告する。結論をタイトルに書き、`lead` を置かないスライドがすべて当たる。リポジトリの唯一のデッキ例 `examples/forest-deck.json` のタイトルも「5 拠点のうち 2 拠点で、区間が 1 を上回った」という結論の文である(このデッキは `lead` を持つので当たらないが、`lead` を消すと当たる)。

ほかに Major が 2 つある。
- M5: C2・D9 の「`slide` / `doc` 媒体」の読み違い。
- M6: 「描画を変える」項目(D6・D15)が、「検査を足すだけ」の結果の節と食い違うこと。

Minor・nit は、定義のあいまいさと参照の細部である。

## 確かめたこと(コードと測定)

### ADR が述べる事実の照合

| ADR の記述 | 結果 | 根拠 |
|---|---|---|
| `term-variant`・`term-avoid`・`text-mid-word-break`・`table-sum-mismatch`・`stat-no-source`・`layout-unused-space`・`chart-axis-mismatch`・`a11y-color-only-emphasis` がある | 正しい | `lib/rules.ts:35-151`(`RULE_DOCS`) |
| 「ハーベイボールの凡例」が既存の検査 | **検査ではない** | 凡例は描画で必ず付く(`lib/charts-harvey.ts:50`)。規則 id は無い |
| デッキの文字の警告は `lib/deck-layout.ts:335` | 3 行ずれ | `smallTextWarning` の定義は `:338`(`:335` は JSDoc) |
| 警告は `DeckEdgeResult.warnings`(`SpecIssue[]`、`lib/pptx-deck-edge-core.ts:31`)で返る | 行は正しい。**ただし Worker の PPTX の道だけ** | 下の「デッキの 3 つの道」。`SpecIssue` は `{path, message}` だけ(`lib/spec-kit.ts:51`) |
| `callouts` は「スライドの下の方の、強調した行」(`lib/deck-spec-core.ts:80`) | 正しい | `:80` の description "Up to three emphasised lines near the bottom of the slide" |
| canvas の `insight` 領域は `tone: 'accent'`・`tag: '結論'` | 正しい。**ただし `threeC` の型だけ** | `lib/compose/canvas.ts:95`。`optional: true` で、図の下端の 3 列ぶち抜きの帯。canvas(compose)は JSON の spec に無く、MCP・デッキからは使えない |
| canvas の見出しに「強み（S）」「考えていること（Thinks）」 | 正しい | `lib/compose/canvas.ts:71`・`:117` |
| 表のセルに span が無い | 正しい | `TableCellSpec`(`lib/types/sequence-table-swimlane.ts:80-91`)に無い |
| `charts-cat` の凡例は既に上 | 正しい | `lib/charts-cat.ts:111` |
| C3: 規則の一覧は `lib/rules.ts` | 図の規則なら正しい。デッキの規則は入らない(M1) | `RULE_LOCATION ... satisfies Record<RuleId, 'band' \| 'band-grouped' \| 'diagram'>`(`lib/rules.ts:299`) |
| D5: `percent: true` と `domain` の口 | **合わない**(M2) | 下の「チャートの軸」 |
| D14: `rowHeader: true` の表で、左上の見出しが空 | **JSON・MCP では起きない** | `columns[].label` は必須・`minLength: 1`(`lib/spec-parts/table.ts:10`、`lib/spec-kit.ts:75`)。空にできるのは DSL(`TableColumn.label?`、`lib/types/sequence-table-swimlane.ts:73`)だけ |
| jinba の `last-mit` タグは公開のリポジトリに無い | 正しい | `gh api repos/carnot-tech/jinba-consulting-pptx-skill/tags` はタグを 1 つだけ返す(`catalog-2026-11`)。ただし jinba の README:173 は「タグ `last-mit` の版まで」MIT と書いている。食い違いがあることを ADR に一言書くとよい |
| jinba の節番号(§2.2・§2.4・§2.6・§2.10・§4.8・§4.96・§4.102・§5.10・§5.18・§6・§7.24・§7.25) | どれも `references_rules-digest.md` にある | 同ファイル:17-86・:99-140 |

### デッキの 3 つの道(M1)

| 道 | 入口 | 警告の型 | 図の型が分かるか |
|---|---|---|---|
| JSON のデッキ → PPTX(Node の CLI) | `pptx-deck-diagram.ts` | `console.error` に `⚠ path: message`(`:65`・`:88`・`:110`) | `figure` は JSON か `.ts`・`.json` のパス。パスのときは `figurePartTypes` が `[]` を返す(`lib/deck-layout.ts:312`) |
| JSON のデッキ → PPTX(Worker) | `lib/pptx-deck-edge-core.ts` | `DeckEdgeResult.warnings: SpecIssue[]` | JSON だけ |
| 発表・サイト(`site`・`serve`・`publish`) | `lib/present/render-deck.ts` | `warnings: string[]`(`:34`)、キャッシュは `{at, text}`(`:41`) | `figurePartTypes(spec)`(`:122`) |

- このほか、`svg-diagram deck`(`deck-diagram.ts`、ADR 0018)は `.ts` / `.svg` を並べる HTML で、タイトル・`lead`・`callouts` を持たない。D1〜D3・D7・D11 は掛けられない。
- デッキのスキーマに `accept` は無い(`lib/deck-spec-core.ts` の `slideShape`・`deckSchemaFor`)。
- 図の JSON の spec にも `accept` の欄は無い。`accept` と `terms` は、CLI の JSON の道で `.svg-diagram.json` から `options.project` として渡るだけである(`lib/spec-selective.ts:115`・`:161`)。

### チャートの軸(M2)

- **`stackedBars` の `percent: true`**: 「every column is 100%」の 100% 積み上げで(`lib/charts-stacked.ts:2`・`:16`)、`domain` と一緒には書けない(`:56`「percent and mekko have no value axis」)。`treemap` の `percent` は面積の比を文字で添えるだけで、軸は無い(`lib/charts-treemap.ts:22`)。
- **`domain`**: DSL の `stackedBars`(stacked のときだけ)・`waterfall`・`tornado`・`forest` にある(`checkDomain` の呼び出し元)。
  - JSON の `lines` は `yMin` / `yMax`(`lib/spec-parts/lines.ts:21-22`)。
  - JSON の `combo` は `y.min` / `y.max`。
  - JSON の `bars` には軸の範囲の口が無い。
- **既定の下端**:
  - `bars`・カテゴリのチャートは、棒があると 0 を必ず含む(`lib/charts-cat.ts:109`)。
  - `lines` は `min(0, ...値)` から始まる(`lib/charts-lines.ts:88`)。
  - つまり、既定で「0 から始まらない」軸は描かれない。0 から始まらないのは、書き手が `yMin` などを書いたときだけである。D5 はそれを「明示は意図」として除くので、下端の条件はほぼ空になる。
- **上端**: `niceScale(0, hi)` の上端は、データの最大値の上の切りのよい数である(`lib/charts-base.ts:79-86`)。最大値 42 なら 50 になる。したがって D5 が実際に出すのは「% の軸が 100 で終わらない」場合だけで、% の値が小さいチャートほど当たる。

### jinba の文言との対応(M3)

| ADR | jinba |
|---|---|
| D8「中身の無い強調(「まさに」「画期的」)」 | `ai-smell-lexicon.md` §1「空虚な強調: まさに／…／画期的」 |
| D8「名詞にしたビジネス語(「〜の実現」「担保」)」 | 同 §1「名詞句化ビジネス語: …担保／…実現」 |
| D8「〜することが可能」 | 同 §2「「〜することが可能です」(→できます)」 |
| D12「思考の枠組みの名前」 | 同 §2「思考の枠組みの名前の露出」 |
| D13「「 — 」で文をつなぐ書き方」 | 同 §2「ダッシュ連結: …「 — 」で繋ぐ文体」 |
| D18「タイトルと図の結論の食い違い、裏づけの無い評価語、隣のスライドとの重複」 | `content-review-prompt.md`:3・確認項目 2「タイトルと図の結論の食い違い」・3「裏づけのない評価語」・「既出ページの焼き直し」 |
| D3「「3 つの理由」「5 段階」」 | `rules-digest.md` §2.4「「3つの理由」「5段」」 |
| D2「3 枚以上続く」 | 同 §4.96「同じ見せ方のページを3枚以上続けない」(閾値もそのまま) |

### deck の fill の探索と新しい規則

- デッキの `fill` は、幅を変えて描き直したときに、新しい規則 id が増えたら探索を止める(`lib/deck-layout.ts:412`・`:424`、`flags: ruleIds(...)`)。
- 新しい図の規則が配置の幅で出たり消えたりすると、デッキの図の大きさの選び方が変わる(n2)。
- D8〜D10・D14 は文字だけで決まるので、幅には依らないはずである。

### MCP の公開しているスキーマ(この会話で読める `render_deck` / `render_diagram` の定義)

- `render_deck` の `slides` は最大 5 枚(コアの `MAX_SLIDES` は 300)。
- `render_diagram` と `render_deck` の図に `accept`・`terms` の欄は無い。
- `table` の `columns[].label` と セルは `minLength: 1`。
- `lines` は `yMin` / `yMax`。`bars` に軸の口は無い。

## 指摘

### Major

**M1. デッキの規則(D2・D3・D7・D11、と D1 の `outline`)を入れる仕組みが無い。C1 と C3 は、デッキの規則には成り立たない**
- 根拠:
  - デッキの警告は `SpecIssue {path, message}`(`lib/spec-kit.ts:51`)で、規則 id が無い。`present/render-deck` は `string[]`(`lib/present/render-deck.ts:34`)、Node の CLI は `console.error` である(`pptx-deck-diagram.ts:110`)。
  - デッキのスキーマにも図の JSON の spec にも、`accept` が無い(「確かめたこと」)。
  - `RULE_LOCATION` は `'band' | 'band-grouped' | 'diagram'` しか取らない(`lib/rules.ts:299`)。デッキの規則の id を `RULE_DOCS` に足すと、`RuleId` に入り、`.svg-diagram.json` の `accept` のスキーマ(`schema-files.ts`)にも現れる。しかし、その `accept` はデッキの検査に届かない。
  - ADR の「実装の順番 2」は、「デッキの警告は `DeckEdgeResult.warnings` に足す」としか書いていない。その型は Worker の PPTX の道だけのものである。
- 直し: 「共通の約束」に C5 を足し、デッキの規則の器を先に決める。
  - (a) デッキの検査を 1 つの純粋な関数(例: `deckFindings(deck, figureKinds)`、`lib/deck-spec-core.ts` の隣)にする。3 つの道(Node の CLI・Worker・present)はそれを呼ぶ。
  - (b) 返すのは `{rule, severity, path, message}` にする。`DeckEdgeResult` に `findings`(と D1 の `outline`)を足すか、`warnings` の `message` に `[rule-id]` を前置きするかを決める。
  - (c) 止め方を決める。デッキの最上位に `accept`(`Partial<Record<DeckRuleId, string>>`)を足すか、`.svg-diagram.json` の `accept` をデッキの CLI で読むか。MCP では前者しか効かない。
  - (d) `RULE_LOCATION` に `'deck'` を足すか、デッキの規則を別の一覧(`DECK_RULE_DOCS`)にする。
  - C1 の「どれも `accept` で止められる」は、(c) が入るまで「図の規則は止められる」に直す。
  - `svg-diagram deck`(HTML)は対象外と明記する。

**M2. D5 は、チャートの作りと合わない前提で書かれている。このままでは、正しいチャートにだけ当たる**
- 根拠(「チャートの軸」):
  - `percent: true` は 100% 積み上げで、もともとフルスケールである。
  - 既定の軸は 0 を含むので、「0 から始まらない」は書き手が範囲を明示したときだけ起き、それは D5 自身が除外する。
  - 残る「100 で終わらない」は、% の値が小さいチャートで必ず起きる。たとえば CV 率 2〜5% の折れ線を 0〜100 で描けと勧めることになり、jinba §5.10 の趣旨(差を誇張しない)とも違う。
  - さらに、「% = 上限 100」は成り立たない。成長率・前年比・達成率は 100 を超え、負にもなる。上限があるのは構成比・比率・5 段階の評価などである。
  - JSON の `bars` は範囲を書く口が無い。MCP には `accept` も無い。誤検知を書き手が消せない。
  - 「`domain` を明示すれば知らせない」の `domain` は、JSON の `lines`(`yMin` / `yMax`)・`combo`(`y.min` / `y.max`)には無い名前である。
- 直し: 次のどちらかにする。
  - (a) D5 を「**明示した範囲が上限のある指標を切っている**」検査に作り直す。
    - 上限のある指標の判定は、% の記号ではなく、書き手の宣言(例: `lines` に `bounded: [0, 100]`、`radar` の `max`、`strategyCanvas` の `levels`)か、値の全部が 0〜100 で単位が `%` かつ `yMin > 0` のときに限る。
    - 「100 で終わらない」は判定から外す。
    - 口の名前は部品ごとに書く(`yMin`・`y.min`・`domain`)。
  - (b) D5 を取り込まない(Q2 に足す)。jinba §5.10 は、D18 のレビューの観点に入れる。
  - どちらでも、MCP で止められない警告を出さないことを C1 に書く。

**M3. ライセンスの方針は正しい。ただし ADR 自身の例と D18 の観点が jinba の文言・分類・閾値をなぞっていて、方針と食い違う。語の一覧の作り方の手順も無い**
- 根拠:
  - 「jinba の文言との対応」の表。ADR:34 は「規則の文言・語の一覧・閾値は svg-diagram が自分で決め、自分の言葉で書く」とする。しかし D2 の閾値「3 枚」は §4.96 のままである。D8 の例と分類は lexicon §1・§2 の写しに近い。D18 の観点は review prompt の見出しとほぼ同文である。
  - 個々の語や「3 枚」という数は、それだけでは表現として保護されにくい。とはいえ、「30 語」を作る段で jinba の一覧(§1 だけで 60 語を超える)を見ながら選ぶと、選択と配列が jinba の一覧の部分写しになる。LLM に作らせる場合も、LLM がこのファイルを読んでいれば同じことになる。
  - jinba の README:171 は「営利の企業・団体と個人事業主が業務で使う場合(社内向けの資料作りを含む)」を商用とし、30 日の評価だけを無償とする。jinba のファイルを読んで作業すること自体が評価にあたるかは、オーナーが判断する事柄である。ADR には書かれていない。
- 直し:
  - ADR:34 に**クリーンルームの手順**を足す。
    - (1) `lib/stock-phrases.ts` と `references/review.md` を書く人(エージェント)は、jinba のファイルを読まない。
    - (2) 語ごとに、jinba 以外の出どころを記録する。例: 文化庁「公用文作成の考え方」(2022)、一般の文章読本、svg-diagram 自身のテスト・例の図で実際に直した語。
    - (3) PR のレビューでは、jinba の一覧と語の重なりの割合を測って記録する。
  - D8 の例の語を、jinba の一覧に無いものか、出どころを示せる一般的なものに差し替える。分類名も自分の言葉にする。
  - D18 の観点の列は、ADR では「雛形は別に書く」とだけ書いて、項目は挙げない。挙げるなら、jinba に無い観点(例: 図の凡例と本文の語の一致、出典の行と数字の対応)から書く。
  - D2 の閾値を、自分で決めた根拠とともに書く(例: 5 枚の MCP のデッキで 3 枚は 6 割にあたる。M7 も参照)。
  - jinba のファイルの評価の扱い(商用か、30 日の評価か)をオーナーの確認事項として Q に足す。

**M4. D7 は、So what をタイトルや段組みの文に書いたスライドに誤検知する。jinba 自身の作法に従ったスライドが当たる**
- 根拠:
  - jinba §2.1「結論はタイトルに書く」、§4.8「意味合いはタイトルか右カラムに置く」、§3「タイトル直下の説明行・導入文を置かない」(`rules-digest.md`:17・:34・:69)。
  - D7 の条件は「`lead` も `callouts` も無い」だけなので、結論の文のタイトルだけのスライドが当たる。段組みの `text` の列(§4.4 の「左に図・右にコメント」に当たる。ADR 0058)に So what を書いたスライドも当たる。
  - 「チャートの部品」の範囲も書かれていない。`harvey`・`compare`・`heatmap`・`checkSheet` を含むのか。
  - Q1 で canvas の `insight` を挙げているが、`insight` は `threeC` の型だけにあり(`lib/compose/canvas.ts:95`)、チャートを含まない。しかも canvas はデッキ(JSON)からは使えない。D7 の判定とは関係が無い。
- 直し:
  - D7 の満たし方を「`lead`・`callouts`・段組みの `text` の列のどれかがある、**または**タイトルが文になっている」にする。後者は、例えば「述語で終わる(動詞・形容詞の終止形、「〜した」「〜である」)」「12 字以上で読点か助詞を含む」で判定する。
  - チャートの部品を、部品の種類の一覧で列挙する。`lib/spec-parts` の部品と DSL の帯の両方について、`figurePartTypes` が `[]` を返す `.ts` の図は描いた帯の種類から判定する(「デッキの 3 つの道」)。
  - Q1 から canvas の `insight` を外す。代わりに jinba §3(タイトル直下の説明行を置かない)と、svg-diagram の `lead` の食い違いを Q1 に書く。
  - Q1 の案 B「`callouts` を右カラムに移す」の前に、案 C を足す。既にある段組み(図 + `text` の列)を So what の置き場所として勧めるもので、見た目の変更が要らない。

**M5. C2・D9 の「`slide` / `doc` 媒体」は、コードの `Medium` と意味が違う**
- 根拠:
  - `Medium = 'slide' | 'doc'` は「`day:` の古い図か、`theme:` の図か」の区別である(`lib/types/core.ts:19-20`、`lib/dsl/diagram.ts:60`)。
  - JSON の spec は `diagram({theme: 'blue', ...})` で描くので、すべて `doc` になる(`lib/spec.ts:109`)。MCP の図・デッキの図・`canvas` のスライド大の図も、すべて `doc` である。
  - D9 の「`slide` 媒体とデッキだけ。`doc` 媒体の図は対象外」は、古い `day:` の図とデッキに掛かり、スライド用の `canvas` の図には掛からない。意図と逆の範囲になる。
  - さらに、図の検査は自分がデッキの中にあるかを知らない(`doc-width` は描いた後に `lib/deck-render-figure.ts:20-24` で落としている)。
- 直し:
  - C2 の範囲の言葉を、「`canvas` を持つ図・デッキの図・`doc` の図」のように、コードにある区別で書き直す。
  - 「デッキだけ」の規則は、M1 のデッキの検査の中で、図の文字を読んで出すか、`renderSpecEdge` に `context: 'deck'` を渡すかを決める。
  - D9 は、デッキの `lead`(スキーマが「one or two sentences」と言う。`lib/deck-spec-core.ts:61`)・`notes`・`source`・`comic` の吹き出しを対象外と書く。

**M6. D6・D15 は描画を変えるが、「結果」と「C1」は検査を足すだけのように読める**
- 根拠:
  - D15 は「—」「-」「N/A」のセルを自動で薄いグレーにする。D6 は凡例の位置を種類ごとに直す。どちらも既存の図の SVG・PPTX を変え、ゴールデンのテストと、利用者が保存した図(MCP の `save_diagram` を含む)の見た目が変わる。
  - D15 の `-` は、`compare` では「評価しない」の印として、すでにダッシュで描いている(MCP の `compare` のスキーマ)。表の `-` も、数の負号や「変化なし」の意味で使われうる。
  - D6 は「各チャートの凡例が上にあるか確かめる」とだけあり、15 個の `charts-*.ts` のうちどれを直すのかが無い。jinba §5.18 の「値を直付け」とも別の決定である。
- 直し:
  - 「結果」に「D6・D15 は既存の図の見た目を変える」と書く。テストの更新の範囲(どのスナップショットが変わるか)を、実装の前に数えると書く。
  - D15 は、検査(info)と描画を分ける。描画は `cell({na: true})` のような明示の口にし、文字列からの推測はしない。
  - D6 は、直す対象の一覧を作ってから別の PR にする。この ADR では「調べる」だけにする。

### Minor

**m1. D3 の判定の条件が無い。数を言うのが中身そのもののタイトルに当たる**
- 例:
  - 「5 拠点のうち 2 拠点で、区間が 1 を上回った」(`examples/forest-deck.json` の唯一のスライド)
  - 「3 つの拠点を 1 つに統合する」
  - 「売上が 3 倍になった」
  - 「第 2 段階に進む」
  - 「5 段階評価で 4 以上」
- jinba にも、§2.4(数を入れない)と §2.9(書いたなら中身と一致させる)の両方がある。
- 直し: 当てる形を列挙する(「N つの{理由|課題|ポイント|施策}」「N {段階|ステップ}で」など、数 + 助数詞 + 抽象名詞)。拠点・倍・第 N などは外す。§2.9 の照合(N と、ただ 1 つの部品の項目数が合うか)は、`steps`・`chevron`・`pyramid` に限れば機械で判定できるので、候補として書く。

**m2. D2 の「図の型」の定義が、誤検知を招く**
- 段組みを 1 つの型と数えると、§4.4 が勧める「図 + コメント列」のスライドが 3 枚続いただけで当たる。
- 表紙・図の無いスライドの扱いが無い。
- `bars` と `stackedBars` を別の型と数えるのかも書かれていない。
- MCP のデッキは最大 5 枚なので、3 枚の連続は起きやすい(M7)。
- 直し:
  - 段組みは列の図の型の並び(例: `[bars, text]`)で比べる。
  - 表紙と図の無いスライドは連続を切ると書く。
  - info に留めるなら、MCP では出さないか、5 枚以下では 4 枚以上にする。

**m3. D8 の誤検知の例と、利用者の文言の扱いが無い**
- 「最適化」(問題の名前)は ADR も挙げている。ほかにも次が当たる。
  - 「実現可能性」(評価軸の名前。「実現」に当たる)
  - 「担保」(金融の用語)
  - 「推進」(部署名「DX 推進室」)
  - canvas の型の見出しそのもの(「示唆(勝てるポイント)」など)
- LLM は info の警告も直す対象として読む。利用者が書いた文言を黙って言い換えるおそれがある。
- 直し:
  - 一致は語の境界で取る(後ろに漢字が続く「実現可能」は外す)。
  - 部品が自動で書く見出し(canvas の型・凡例の既定語)は対象外とする。
  - メッセージに「利用者が指定した文言なら変えない」と添える。
  - `lang: 'en'` の図は対象外と書く。

**m4. C4・D20 の設定は、MCP と Worker には届かない。`term-avoid` と重なる**
- `terms` と `accept` は `.svg-diagram.json` から CLI の道でだけ渡る(`lib/spec-selective.ts:161`)。MCP には設定ファイルが無く、Worker にはファイルが無い。
- D20 の `.svg-diagram.local.json` は新しい読み込みの経路である(`lib/config.ts` に無い)。
- D20 は「置き換え先の無い `term-avoid`」なので、`terms` の形を広げる案(例: `"forbidden": ["…"]`)と比べるべきである。
- 直し:
  - C4・D20 に「CLI だけ。MCP では効かない」と書く。
  - D20 は `Config` に `forbiddenTerms` を足す案と、ローカルのファイルの案を並べ、`loadConfig` の読み込み順(ローカルが上書きか、足し合わせか)を書く。

**m5. D10 の「兄弟」と D9 の「文」の定義が無い**
- D10 は「同じ帯の箱、同じ列のセル」とあるが、次の扱いが書かれていない。
  - `sub` / `body` / `note` のように 1 つの箱に複数の文字列があるとき
  - 表のセルの列方向と行方向
  - `compare` の `note`
- D9 は「「。」で終わる文が 2 つ以上」とあるが、次の扱いが書かれていない。
  - 「A。B」(2 文目が「。」で終わらない)
  - 「」の中の「。」
  - 改行で区切られた 2 行
- 直し: 対象の欄を部品ごとに列挙し(`text-mid-word-break` の対象の書き方に合わせる)、数え方を 1 つの関数の仕様として書く。

**m6. D14 は JSON の表には起きない。本当の対象は `corner` を持つ部品である**
- `table` の `columns[].label` は必須・空にできない(`lib/spec-parts/table.ts:10`)。
- jinba §4.102 の「表・マトリクスの見出し帯」に当たるのは、`corner` が任意の部品である。`matrix`・`compare`・`harvey`・`heatmap`・`raci`・`journeyMap`・`checkSheet`(`lib/spec-parts/*.ts` の `corner`)。
- 直し: D14 を「`corner` を持つ部品で `corner` が無いとき」と、「DSL の `table` で `rowHeader` かつ `columns[0].label` が空のとき」に分ける。`qfd` は既定の見出しがあるので外す。

**m7. MCP への影響の節が無い**(問い 5)
- 分かる範囲で、書き漏らしは次のとおり。
  - `render_deck` は 5 枚までである。D2 の連続と D1 の `outline` の効きを、5 枚で考える必要がある。
  - MCP の結果のどこに `outline` と、デッキの規則の結果を出すかが決まっていない。`render_deck` は「the person saves the deck ... from the viewer」と言う。PPTX をビューアーで作るのか Worker で作るのかで、`DeckEdgeResult` が MCP に返るかどうかが変わる。MCP のリポジトリで確認が要る。
  - 図の JSON に `accept` が無いので、MCP では新しい警告を止められない(M1・M2)。
  - vendor した core を更新すると、MCP の `check_diagram`・`render_diagram` の結果に新しい規則 id が出る。MCP 側のツールの説明・テストの期待の更新が要る。
  - D16 の `span` は、JSON のスキーマを大きくする。MCP のツールの定義はすでに非常に大きい(`render_deck` の定義は図のスキーマを 2 回持つ)。スキーマの大きさの予算を確かめると書く。
  - Workers の CPU 時間: D8 の語の照合は小さいが、デッキの検査を 3 つの道で 2 回走らせない(描いた結果から 1 回)と書く。
- 直し: 「MCP への影響」の節を足し、上を列挙する。ADR 0055 の MCP の節と同じ形で書く。

**m8. 優先順位と、見落としている項目**
- D1 は検査ではなく出力で、MCP の結果の本文に 1 段落を足すだけである。手間はもっとも小さく効きは大きいので、順番 1 に上げてよい。
- D7 は M4 の定義の直しと Q1 の後、D5 は M2 の作り直しの後になる。現在の順番 3 の D5 は外すか、別の ADR にする。
- 取り込む価値があり、機械で判定できるのに抜けている項目:
  - jinba §2.12「タイトルに「見出しラベル：」を前置きしない」(タイトルの先頭の「〜：」。`callouts` の `label` は除く)
  - §2.9 の項目数の照合(m1)
- 取り込むべきでない、または慎重にすべき項目:
  - D15 の自動の描画(M6)
  - D9(`lead` は 2 文を許すスキーマなので、デッキでは当たる欄が少ない。効きに比べて誤検知が多い)

### nit

- n1. 参照の行: `lib/deck-layout.ts:335` → `:338`。`lib/deck-spec-core.ts:80` は正しい。
- n2. 新しい図の規則は、配置の幅に依らないことを C の約束に書く。デッキの `fill` は、幅を変えて増えた規則 id で探索を止める(`lib/deck-layout.ts:412`・`:424`)。幅で出たり消えたりする規則を足すと、デッキの図の大きさが変わる。
- n3. 背景の「ハーベイボールの凡例」は検査ではなく描画の既定である(`lib/charts-harvey.ts:50`)。「チャート」の行から外すか、「描画で凡例を付ける」と書く。
- n4. D13 は「D8 の一覧に入れる」とあるが、「 — 」は語ではなく記号の使い方である。D8 の照合(語の境界)と同じ関数で扱えるか書く。英語の図の em dash は対象外と書く。
- n5. `last-mit` について、jinba の README:173 はタグがあると書いている。ADR に「README はあると書くが、公開のリポジトリのタグは `catalog-2026-11` だけ(2026-12-10 に確認)」と書くと、後で読む人が迷わない。
- n6. 「状態」に Q の数(3)とあるが、M1(デッキの `accept` の置き場所)・M3(jinba のファイルの評価の扱い)・M4(案 C)で、オーナーの決定が要る事柄が増える。Q4〜Q6 として足す。
