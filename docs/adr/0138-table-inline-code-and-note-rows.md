# ADR 0138: 表のセルのインラインのコードと、全部の列にまたがる注の行

- 状態: 提案(Opus レビュー 1 巡目を反映)
- 日付: 2026-12-23
- 基点: `origin/main`(c1230974)
- 関連: Issue #694(インラインのコード)・#695(注の行)・#104(セルの部分強調)、ADR 0003(部分強調 `em.*`)、ADR 0114(セルの札)、ADR 0128(空のセル)、ADR 0137(ターミナル。等幅のフォント)、#639(長い語)

## 背景

コマンドの手順を表で書く利用者から 2 つの要望が来た(例はすべて架空の `acme`)。

1. セルの文の一部(`acme --version` のようなコマンドやファイル名)を等幅にしたい。JSON spec の表は、セル全体を等幅にすること(`mono`)もできない(#694)。
2. 表の途中に、全部の列にまたがる 1 行の注(「ここから先は PowerShell を開き直してから打つ」)を入れたい(#695)。

### 今の動き(コードを読んで確かめた)

- DSL の `table()` は、列(`TableColumn.mono`)とセル(`{text, mono}`)を等幅にできる。spec の表(`lib/spec-parts/table.ts`)のセルは文字・数・札(`{badge, tone}`)だけで、`mono` も `{text}` の形も無い。
- 部分強調の仕組み(ADR 0003)は箱などで実装済み: `em.b()` / `em.danger()` … を配列に混ぜ、DSL の関数が `richOf()`(`lib/rich.ts`)で平文 + `spans` にし、`styledAtoms()`(`lib/layout-text.ts`)が atom に太さ・色を付け、`wrapStyledAtoms()`(`lib/wrap.ts`)が `glue` の付いた atom を切らずに折る。**表のセルはこの経路を通らない**(`lib/layout-table.ts` の `wrap()` は平文だけ)。#104(セルの `em`)は未実装。
- 文字列の記法(`` `…` ``)は、どこにも無い。例(`examples/*.ts`)の表の文字にバッククォートは無かったが、記法を採ると、利用者の既存の文字列(Markdown から写した文など)の見た目が黙って変わりうる。
- 等幅のフォントは同梱していない。SVG は `FONT_STACKS.mono`(JetBrains Mono → … → Liberation Mono → Courier New)で、CI の Docker では Liberation Mono で測る。日本語は sans に借りる。PPTX の等幅は `fontsOf(font).mono`(既定は `BIZ UDGothic`、設定に `font` があればそれ)。HTML は `.sd-m`。
- 地の色 `PALETTE.code`(`#f6f8fa`、ダークでは `#24221e`)がある。
- 行は「セルの配列」か `{cells, tone?, h?}`。列をまたぐセルは無い。PPTX の表(`lib/pptx/table.ts`)は、セルの `x`・`w` から何列分かを求めて `gridSpan` と `hMerge` を書く仕組み(`spanOf`)を、すでに持つ(今の本文のセルはどれも 1 列)。

## 決定(提案)

### D1: spec の表の `mono`(列とセル)

- `columns[i].mono: boolean` と、セルの新しい形 `{"text": …, "mono"?: true}` を足す(DSL の `TableColumn.mono`・`TableCellSpec` と同じ意味)。セルの `{text}` の形は `text` だけでもよい。ほかの DSL の欄(`bold`・`tone`・`align`・`mark`・`icon`)は今回は足さない。
- 描き方は DSL の `mono` のまま。

### D2: インラインのコードは「断片の配列」で書く(文字列の記法は採らない)

- DSL: `em.code('acme --version')` を足し、表のセルの `text`(と `cell()` の第 1 引数)を `CellText = string | readonly (string | CodePart)[]` に広げる:
  `cell([em.code('acme --version'), ' を打つ'])`、`{text: ['設定は ', em.code('~/.acme/config.toml'), ' に書く']}`。
  `em.code()` は `Styled` と別のブランドの型 `CodePart` を返すので、箱の `body` などの `RichText` には型で入らず、表のセルの `CellText` には `em.b()` が型で入らない。
- spec: セルの `text` に、文字列と `{"code": "…"}` の配列を書ける: `{"text": [{"code": "acme --version"}, " を打つ"]}`。
- 既存の文字列は 1 文字も解析しないので、今の図は変わらない。エスケープも要らない。
- 今回、表のセルで受けるのは `em.code` だけ。`em.b()`・色の `em.*` を表のセルに書くと型の誤り(型を外した呼び出しでは実行時の誤り。spec では schema の誤り)。#104 は、同じ `spans` の上に後で足す(色付きの断片のコントラストの検査が要るため、この ADR の範囲外)。
- `em.code` を表のセル以外に書くと(型を外した呼び出しで)、`richOf` が「表のセルだけ」と言って止める。広げるのは別の ADR。
- 平らにする場所は `table()` の 1 か所(ADR 0003 の `richBoxFields` と同じ): セルと注の行は、band では平文の `text`(`note`)と `spans`(`Span` に `code?: true` を足す)だけを持つ。配列は band に残さない。spec の `build` は `{"code"}` を `em.code()` にして `table()` に渡す。
- コードの文字は 1 行で、空でなく、先頭と末尾に空白が無く、改行・タブ・2 つ以上続く空白を持たない(SVG は空白をつぶすので、測った幅と描いた幅がずれる)。違反は誤り。
- セル全体が `mono` のときの `em.code` は誤り(見た目が変わらない)。`mark` のあるセルでは、印の後ろにコードを含む文が続く。

### D3: インラインのコードの描き方

- 測る・折る: コードの断片 1 つを 1 つの atom にし(空白を含んでも)、行をまたいで切らない。幅は等幅のフォントで、セルの太さ(太字のセル・列・行の見出しなら 700)で測る。断片がセルの幅より長いときだけ、その断片を `splitAtoms` の atom(どれもコード)に分けて、空白で折り、それでも長い語は今の長い語の扱い(#639、`breakOverlongUnits`)で文字の間で切る。測る atom は `tableTexts` で、コードは `mono` で登録する(登録の無い atom は `widthOf` が止める)。
- 配置: layout が、コードを含む行ごとに断片(`lineSpans`: 文字、コードか、行の頭からの x、幅)と行の幅を持つ。地は、字の幅の左右に 2px はみ出して描き、行の幅には数えない(`dx` を使わないので、中央・右寄せでも `<text>` の 1 つの塊のまま、`textBoxOf` の幅と一致する)。
- 色: コードの文字は、セルや行の色にかかわらず `text`、地は `code`(GitHub と同じ)。c5・c6 など行が白い文字を持つ行でも、コードは明るい地の上の暗い文字で読める。太さはセルに従う。
- SVG: 行の `<text>` の中のコードを `<tspan class="mono" fill="…">` にし、その下に地を `<path>`(`rrPath`、角の丸み 3、高さは文字の大きさ + 4px)で置く(`<rect>` にすると、地の座標が 4px の格子に乗らず `coordinate-grid` に当たる)。コードがあれば `svgDefs.mono` を立て、`.mono` の規則を出す。
- HTML(`build --html`): `<code class="sd-m">` で包み、地は `background` と `box-shadow`(2px。字の位置を動かさない)。読み上げは文のまま。
- PPTX: コードの断片を別の run にする。フォントと地は下の「オーナーに決めてほしいこと」2。文字の色は `text`。
- 検査: コードの文字と地の組み(`text` × `code`)は固定なので、組み自体のコントラストはテストで 1 回確かめる。`svg-lint` のコントラストは `<text>` ごとに 1 つの背景で見るので、地の上の断片を分けては見ない(固定の組みなので害は無い)。
- 等幅の合字を切る規則(ADR 0137 D2)が入れば、`class="mono"` を通じてコードの断片にも効く。この ADR で別に何もしない。
- 文の検査(表記ゆれ `term-variant`、置き換え所・決まり文句の検査)は、今回は変えない(セル全体の `mono` も今は数えている)。コードの断片を除くのは表記ゆれの Issue で一緒に決める。
- Google スライドへの書き出し(`lib/slides/`)は run のフォントを持たないので、コードは地の文と同じ見た目になる(既知の限り)。

### D4: 注の行 `{note}`

- 行の第 3 の形 `{note: RichText, tone?: BoxTone}` を足す(`cells` と `note` はどちらか 1 つ)。DSL も spec も同じ(spec の `note` は D2 のセルの `text` と同じく、文字列か、文字列と `{"code"}` の配列)。
- 描き方: 全部の列にまたがる 1 つのセル。文は左寄せ、太字にしない。列の既定(`mono`・`bold`・`align`)は受けない。
- 色: `tone` を書かないとき、塗りは `muted` の行の塗り(`code`)、文字は `muted`。`tone` を書いたときは、`{cells, tone}` の行と同じ(塗りはその色、文字は、行が文字の色を持つ色(c1〜c6 など)ならそれ、ほかは `text`)。
- 列の区切りの縦の線は、注の行で切る(注の行の上と下に分けて描く)。`rowHeader: true` の表でも使え、注の行には「行の見出しの列」の扱い(`soft` の地、太字、見出しの後ろの太い線、HTML の `<th scope="row">`、PPTX の見出しの塗り、`rowheader-tone-collides`、コントラストの検査の見出しの扱い)をどれも当てない。
- layout の行に `note: true` を付け(注の行だけ)、描く側(SVG・HTML・PPTX・`legacy-core` のコントラスト・`inventory`)はこれで分ける。
- HTML: `<td colspan="N">`(見出しではないので `<th>` にしない)。PPTX: 1 つのセル(`gridSpan="N"`)と `hMerge` のセル。`spanOf` がセルの幅から列の数を求める。
- 注の行の無い表の SVG・HTML・PPTX は 1 バイトも変えない(線を分けるのは、注の行があるときだけ)。
- 検査:
  - 表の形の検査(セルの数・`rowHeader` の列の札)は、注の行を飛ばす。
  - 注の行だけの表は誤り(「表には少なくとも 1 行のセルの行が要る」)。
  - 注の行が、セルの行の数より多い表に警告 `table-note-rows`(「表より箇条書きが向いている」)。
  - 行を読むところ(`tableTexts`・`layoutTable`・`table()` の行の見出しの札の検査とアイコン、`table-number-rules` の `cellsOf`、spec の `check`)は、注の行を、セルの無い行として扱う。数の検査は注の行を飛ばす。部品の一覧(`inventory`)は 1 つのセルとして数える。
- 意味付きの表(`raci`・`fmea` …)は注の行を作らない(入力が今のまま)。

## 段階

1. U1: D1(spec の `mono`)と D4(注の行。文字列だけ)。
2. U2: D2・D3(インラインのコード)。注の行の `note` も `RichText` にする。

実装は 1 つの PR(コミットは U1・U2 で分ける)。

## 検討した案

| 案 | 判断 |
| --- | --- |
| 文字列の記法 `` `acme --version` `` | 書きやすいが、既存の文字列(Markdown から写した文)が黙って変わる。バッククォート自体を書くのにエスケープが要る。ADR 0003 が記法を退けた理由と同じ。オプトイン(`{code: 'backticks'}` の設定)も、設定 1 つで同じ文字列の意味が変わるので採らない |
| `{"run": "code"}` のような汎用の run の型 | `em.*` の `{"code"}` だけで足りる。#104 で `{"b"}` などを足すときも同じ形で並ぶ |
| 一般の colspan(セルに `span`) | 検査(セルの数の一致)と線の切り方が複雑になる。要るのは「全部の列」だけ |
| 注を表の外(`caption`)に出す(今の回避策) | 手順の途中に置けない |
| 注の行を空のセルで埋めた行にする | 列の線が通り、文が 1 列の幅で折れる |

## テストの計画

- spec: `columns[i].mono`・`{text, mono}`・`{text: [..., {code}]}`・`{note}` が通る。注の行で `has 1 cells` が出ない。`{note}` と `cells` の両方は誤り。注の行だけの表は誤り。
- 型(`test/types/`): セルに `em.b()` は型の誤り、`em.code()` は通る。箱の `body` の `em.code()` は実行時の誤り。
- 折り返し: 幅ぎりぎりのセルで、`acme --version` が空白で折れない。セルより長いコードは #639 の扱いで切れる。
- SVG: コードの `<tspan class="mono">` と地の `<rect>`、測った幅と `textBoxOf` の差が 0.5px 以内。注の行で列の線が切れる。
- HTML: `<code>`、`<td colspan>`。PPTX: 等幅の run、`gridSpan` と `hMerge`。`pnpm validate:pptx`。
- 既存の golden(SVG・PPTX)が変わらない。例を 1 つ足す(`examples/table-code-note.ts`。手順の表にコードと注の行)。

## オーナーに決めてほしいこと

1. **インラインのコードの書き方**(推奨: a)
   - a. 断片の配列(DSL は `em.code('…')`、spec は `{"code": "…"}`)。既存の文字列は変わらない
   - b. 文字列の中のバッククォート。書きやすいが、既存の文字列の意味が変わる
2. **PPTX のコードの断片のフォントと地**(推奨: a)
   - a. フォントは設定の `font` にかかわらず `BIZ UDGothic`(ADR 0137 の決めること 11 と同じ face)、地は run の `highlight` で `code` の色。既定の地の文の BIZ UDPGothic とは字の幅しか違わないので、地で区別を足す。`highlight` は古い PowerPoint では無視されるだけ(ファイルは壊れない)。セル全体の `mono` は今のまま(`fontsOf`)
   - b. フォントだけ(`fontsOf(font).mono`)。設定に `font` があると、コードと文の区別が消える
   - c. 英字は Consolas、和文は BIZ UDGothic。区別ははっきりするが、Mac に Consolas が無く、ターミナル(ADR 0137)と face が違う
3. **注の行の既定の色**(推奨: a)
   - a. 塗り `code`、文字 `muted`。`tone` を書けば `{cells, tone}` の行と同じ色(D4)
   - b. 行の色なし(白地に `muted` の文字)
4. **注の行が多すぎるときの警告**(推奨: a)
   - a. セルの行より多いとき `table-note-rows` の警告
   - b. 警告しない
5. **表のセルの `em.b()`・色(#104)を、この ADR で一緒に入れるか**(推奨: b)
   - a. 一緒に入れる(コントラストの検査を表のセルにも広げる)
   - b. 入れない。`spans` の土台だけ作り、#104 で足す

## レビューで直したこと(1 巡目)

[docs/adr/0138-opus-review-round1.md](0138-opus-review-round1.md)。Blocker 3・Major 8・minor 5・nit 2。

| 指摘 | 直したこと |
| --- | --- |
| B1 c5・c6 の行でコードが読めない | D3: コードの文字は常に `text`、地は `code` |
| B2 注の行で落ちる所 | D4: 行を読む所を並べ、layout の行に `note: true` |
| B3 SVG で `.mono` が出ない | D3: コードがあれば `svgDefs.mono` |
| M1 `rowHeader` の扱いが注の行に当たる | D4: 当てない所を並べた |
| M2 `widthOf` が止まる | D3: `tableTexts` でコードを `mono` で登録 |
| M3 空白を含む長いコードが折れない | D3: 長いときだけ atom に分けて空白で折る |
| M4 コードの中の空白 | D2: 先頭・末尾の空白、改行、続く空白を誤りに |
| M5 `<rect>` が格子の検査に当たる | D3: `<path>` |
| M6 地の余白の仕組み | D3: 地は字の外に 2px はみ出し、幅に数えない。`dx` を使わない |
| M7 平らにする場所 | D2: `table()` の 1 か所、spec は `em.code` に変える |
| M8 注の行の文字の色 | D4・決めること 3 |
| m1 型 | D2: `CodePart` と `CellText`、`cell()` を広げる |
| m2 太字・色との組み合わせ | D3: 太さはセルに従い、色は `text` |
| m3 PPTX の face | 決めること 2 に地(`highlight`)と案 c を足した |
| m4 文の検査・Google スライド | D3 に範囲外と既知の限りとして書いた |
| m5 lint のコントラスト | D3 の検査に書いた |
| n1 事実の誤り | 「今の動き」と D4 を直した |
| n2 PR の分け方・例 | 1 つの PR でコミットを分ける。例の空の文字列を消した |
