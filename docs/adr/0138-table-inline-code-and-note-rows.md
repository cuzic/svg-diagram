# ADR 0138: 表のセルのインラインのコードと、全部の列にまたがる注の行

- 状態: 実装済み (PR #703)。決定 (オーナー承認 2026-12-23, 1〜5 すべて推奨どおり)
- 日付: 2026-12-23
- 基点: `origin/main`(c1230974。4 巡目で、#701(表記ゆれの検査)と ADR 0137 の決定を含む main を取り込んだ)
- 関連: Issue #694(インラインのコード)・#695(注の行)・#104(セルの部分強調)・#693(表記ゆれ。PR #701)、ADR 0003(部分強調 `em.*`)、ADR 0114(セルの札)、ADR 0128(空のセル)、ADR 0137(ターミナル。等幅のフォント。決定済み)、#639(長い語)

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
- `em.code` を表のセル以外に書くと(型を外した呼び出しで)、`richOf` が「表のセルだけ」と言って止める。広げるのは別の ADR。`em.code()` をそのままセルに書く(配列に包まない)のも誤り(`{text: [em.code('…')]}` と書くよう言う)。
- 平らにする場所は `table()` の 1 か所(ADR 0003 の `richBoxFields` と同じ): セルと注の行は、band では平文の `text`(`note`)と `spans`(`Span` に `code?: true` を足す)だけを持つ。配列は band に残さない。spec の `build` は `{"code"}` を `em.code()` にして `table()` に渡す。
- コードの文字は 1 行で、空でなく、先頭と末尾に空白が無く、改行・タブ・2 つ以上続く空白を持たない(SVG は空白をつぶすので、測った幅と描いた幅がずれる)。違反は誤り。
- セル全体が `mono` のときの `em.code` は誤り(見た目が変わらない)。`mark` のあるセルでは、印と空白が先頭の地の文の断片になり、その後ろにコードを含む文が続く。
- 型: 入力の型(`TableCellIn`・`TableRowIn`。`text` が `CellText`)と band の型(`TableCell`・`TableRow`。`text` は文字列、`spans` は内部)を分ける。`table()` は入力の型を受ける。

### D3: インラインのコードの描き方

- 測る・折る: コードの断片 1 つを 1 つの atom にし(空白を含んでも)、行をまたいで切らない。幅は等幅のフォントで、セルの太さ(太字のセル・列・行の見出しなら 700)で測る。断片がセルの幅より長いときだけ、その断片を `splitAtoms` の atom(どれもコード)に分けて、空白で折り、それでも長い語は今の長い語の扱い(#639、`breakOverlongUnits`)で文字の間で切る。測る atom は `tableTexts` で、コードは `mono` で登録する(登録の無い atom は `widthOf` が止める)。
- 配置: layout が、コードを含む行ごとに断片(`lineSpans`: 文字、コードか、行の頭からの x、幅)と行の幅(`lineWs`)を持つ。地は、字の幅の左右に 2px はみ出して描き、行の幅には数えない。セルの左右の余白は 12px なので、地は罫線に届かない。アイコンを中央・右寄せの文の前に置く位置も、この行の幅から求める。
- SVG では、断片をどれも `<tspan x="…">` で行の頭からの位置に置き、`text-anchor` は使わない(中央・右寄せは layout の行の幅から行の頭を求める)。見る PC のフォントは測ったフォントと幅が違うので、続けて流すと、前の文の幅の違いの分だけ字が地からずれる。断片ごとに置けば、ずれは断片の中だけになる。
- 地を描くのは、塗りがページの地(`bg`)のままの本文のセル(行の `tone` が無く、見出し行でも `rowHeader` の列でもない)だけ(layout がセルに `codeGround` を付ける)。行の `tone` の塗り(`muted`・`removed` と注の行は塗りが `code` そのもので地が見えない。c5・c6 は白い文字で、明るい地の上で読めなくなる)や `soft` の見出しの上では地を描かず、等幅の文字だけで区別する。
- 色: コードの文字はセルの文字の色のまま(セルの `tone`、行の色)。地のあるセルでは、その色と `code` の組みを `legacy-core` のコントラストの検査に足す(`appearance.dark` で `text`・`code` を変えられるので、固定の組みとみなさない)。太さはセルに従う。
- SVG: 行の `<text>` の中のコードを `<tspan x="…" class="mono">` にし、地を `<path>`(`rrPath`、角の丸み 3、上は基線から文字の大きさ分、下は基線の 4px 下)で置く。セルの地はどれも、そのセルの `<text>` より先に出す(後に出すと、上の行の文字に重なる図形として検査に当たる)。`<rect>` にすると地の座標が 4px の格子に乗らず `coordinate-grid` に当たる。コードがあれば `svgDefs.mono` を立て、`.mono` の規則を出す。
- 表が暗くなるとき(spotlight の外)は地を描かない(地の色が `muted` に変わり、同じ `muted` の文字が読めなくなる)。SVG・HTML とも。
- HTML(`build --html`): `<code class="sd-m">` で包み、地のあるセルでは `background` と `box-shadow`(2px。字の位置を動かさない)。読み上げは文のまま。
- PPTX: コードの断片を別の run にし、色はセルの色。フォントと地は下の「オーナーに決めてほしいこと」2(地は SVG と同じく、地を描くセルだけ)。`<a:highlight>` は `a:rPr` の中で塗り(`solidFill`)の後、`latin` の前。行の末尾の空白(`breakSpaces`)は、行の最後に地の文の run として足す(コードの run に付けると、空白まで地が塗られる)。
- 部品の一覧(`inventory` の framed-text)は、行を断片ごとの run(コードは `mono`)に分けて測る。
- `svg-lint` のコントラストは `<text>` ごとに 1 つの背景で見るが、地を描くのは白い本文のセルだけで、文字の色は `bg` と `code` のどちらの上でも同じ組みなので、検査は今のまま通る(`code` は `bg` とほぼ同じ明るさ)。
- 等幅の合字を切る規則(ADR 0137 D2)が入れば、`class="mono"` を通じてコードの断片にも効く。この ADR で別に何もしない。
- 表記ゆれ(`term-variant`・`term-avoid`、デッキの `deck-term-variant`)は、コードの断片を読まない。#693(PR #701)が「`mono` の列・セルはコードで、地の文ではない」と決め、インラインのコードは #694 で同じ扱いにすると書いたので、その続き(オーナーに改めて決めてもらうことではない)。
  - 図の側(`locatedTexts` の `withCode: false`): `spans` のあるセルと注の行は、コードでない断片だけを読む。注の行は地の文として読む(#701 の分岐はセルの行だけを読み、注の行を落としていた)。
  - デッキの側(`specTexts`): `{"code"}` の欄を読まない。spec の表の `mono` の列・セル(D1)も、図の側と同じく読まない(#701 の「残る限界」の spec の表のコマンドは、`mono` か `{"code"}` で書けば出なくなる)。
  - ほかの文の検査(置き換え所・決まり文句・2 文以上 など)は今のまま。
- Google スライドへの書き出し(`lib/slides/`)は表の run のフォントと地を持たないので、コードは地の文と同じ見た目になる(色はセルの色なので読める。既知の限り)。
- 隣り合うコードの断片(`[em.code('a'), em.code('b')]`)は 1 つの地になる。白い地の上の `code`(#f6f8fa)の地は淡く、区別は主に等幅の文字による(受け入れる)。

### D4: 注の行 `{note}`

- 行の第 3 の形 `{note: CellText, tone?: BoxTone}` を足す(`cells` と `note` はどちらか 1 つ)。DSL も spec も同じ(spec の `note` は D2 のセルの `text` と同じく、文字列か、文字列と `{"code"}` の配列)。
- 描き方: 全部の列にまたがる 1 つのセル。文は左寄せ、太字にしない。列の既定(`mono`・`bold`・`align`)は受けない。
- 色: `tone` を書かないときと `tone: 'muted'` のときは、塗り `code`、文字 `muted`(同じ見た目。layout の行には `tone: 'muted'` を置くが、灰色の色の検査などが数える「使った色」(`layoutTones`)には入れない)。ほかの `tone` は `{cells, tone}` の行と同じ(塗りはその色、文字は、行が文字の色を持つ色(c1〜c6 など)ならそれ、ほかは `text`)。
- 列の区切りの縦の線は、注の行で切る(注の行の上と下に分けて描く)。`rowHeader: true` の表でも使え、注の行には「行の見出しの列」の扱い(`soft` の地、太字、見出しの後ろの太い線、HTML の `<th scope="row">`、PPTX の見出しの塗り、`rowheader-tone-collides`、コントラストの検査の見出しの扱い)をどれも当てない。
- layout の行に `note: true` を付け(注の行だけ)、描く側(SVG・HTML・PPTX・`legacy-core` のコントラスト・`inventory`)はこれで分ける。
- HTML: `<td colspan="N">`(見出しではないので `<th>` にしない)。PPTX: 1 つのセル(`gridSpan="N"`)と `hMerge` のセル。`spanOf` がセルの幅から列の数を求める。
- 注の行の無い表の SVG・HTML・PPTX は 1 バイトも変えない(線を分けるのは、注の行があるときだけ)。
- 検査:
  - 表の形の検査(セルの数・`rowHeader` の列の札)は、注の行を飛ばす。
  - 注の行だけの表は誤り(「表には少なくとも 1 行のセルの行が要る」)。空の注(空白だけ、配列の文字列がどれも空)も誤り。
  - 注の行が、セルの行の数より多い表に警告 `table-note-rows`(「表より箇条書きが向いている」。`tableRules` に足す)。
  - spec の長さ: 注の行も `rows` の 30 行に数える。配列の `text`・`note` は 12 個まで、文字列の断片は 120 字、`{"code"}` は 80 字まで。
  - 行を読むところ(`tableTexts`・`layoutTable`・`table()` の行の見出しの札の検査とアイコン、`table-number-rules` の `cellsOf`、spec の `check`)は、注の行を、セルの無い行として扱う。数の検査は注の行を飛ばす。部品の一覧(`inventory`)は 1 つのセルとして数える。
- 意味付きの表(`raci`・`fmea` …)は注の行を作らない(入力が今のまま)。

## 段階

1. U1: D1(spec の `mono`)と D4(注の行。文字列だけ)。
2. U2: D2・D3(インラインのコード)。注の行の `note` も `CellText` にする。

実装は 1 つの PR。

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
- SVG: コードの `<tspan class="mono">` と地の `<path>`(白い本文のセルだけ。c5・`muted` の行と注の行には無い)、測った幅と `textBoxOf` の差が 0.5px 以内。注の行で列の線が切れる。
- HTML: `<code>`、`<td colspan>`。PPTX: 等幅の run、`gridSpan` と `hMerge`。`pnpm validate:pptx`。
- 表記ゆれ: セルのコードの断片と注の行のコードは数えず、その周りの文と注の行の文は数える。デッキの `specTexts` は `{"code"}` と `mono` の列・セルを読まない。
- 注の行のある `rowHeader` の表(soft の地・`<th>`・太い線・`rowheader-tone-collides` が当たらない)、D2 の誤り(空・前後の空白・改行・`mono` との組み合わせ・セルの `em.b()`)、`table-note-rows`、暗くなった表で地が無いこと、中央寄せの断片の位置。
- `pnpm schema`、README と skill の説明。
- 既存の golden(SVG・PPTX)が変わらない。例を 1 つ足す(`examples/table-code-note.ts`。手順の表にコードと注の行)。その SVG の golden と、`pptx-golden.yml` の update で PPTX の golden を足す。

## オーナーに決めてほしいこと (2026-12-23 決定: すべて推奨どおり)

1. **インラインのコードの書き方**(推奨: a)
   - a. 断片の配列(DSL は `em.code('…')`、spec は `{"code": "…"}`)。既存の文字列は変わらない
   - b. 文字列の中のバッククォート。書きやすいが、既存の文字列の意味が変わる
2. **PPTX のコードの断片のフォントと地**(推奨: a)
   - a. フォントは設定の `font` にかかわらず `BIZ UDGothic`(ADR 0137 の決めること 11 と同じ face。0137 は 2026-12-23 に推奨どおり決定)、地は(白い本文のセルだけ)run の `highlight` で `code` の色。既定の地の文の BIZ UDPGothic とは字の幅しか違わないので、地で区別を足す(ただし白の上の `code` は淡く、足すものは小さい)。`highlight` は古い PowerPoint では無視されるだけ(ファイルは壊れない)。セル全体の `mono` は今のまま(`fontsOf`)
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
| B1 c5・c6 の行でコードが読めない | D3: コードの文字は常に `text`、地は `code`(2 巡目 N1 で、地を白い本文のセルだけにし、色はセルの色に置き換えた) |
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
| m2 太字・色との組み合わせ | D3: 太さはセルに従い、色は `text`(2 巡目 N1 でセルの色に置き換えた) |
| m3 PPTX の face | 決めること 2 に地(`highlight`)と案 c を足した |
| m4 文の検査・Google スライド | D3 に範囲外と既知の限りとして書いた |
| m5 lint のコントラスト | D3 の検査に書いた(2 巡目 N1 で置き換え) |
| n1 事実の誤り | 「今の動き」と D4 を直した |
| n2 PR の分け方・例 | 1 つの PR でコミットを分ける。例の空の文字列を消した |

## レビューで直したこと(2 巡目)

[docs/adr/0138-opus-review-round2.md](0138-opus-review-round2.md)。Blocker 1・Major 3・minor 7・nit 3。

| 指摘 | 直したこと |
| --- | --- |
| N1 c5・c6 の行で lint のコントラストが落ちる | D3: 地は白い本文のセルだけ。文字の色はセルの色のまま |
| N2 `note` の型が逆 | D4: `note: CellText` |
| N3 `code` の塗りの行で地が見えない | D3: 色の付いた行には地を描かない |
| N4 PPTX・Google スライドで c5・c6 のコードが読めない | D3: 色はセルの色、地(`highlight`)は白い本文のセルだけ |
| m1 `tone: 'muted'` と既定の見た目が違う | D4: 同じにした |
| m2 部品の一覧の幅 | D3: 断片ごとの run |
| m3 地と文字の順、地の高さ | D3: 地を先に、位置を書いた |
| m4 色を設定で変えられる | D3: `legacy-core` の検査に足す |
| m5 `highlight` の位置、`breakSpaces` | D3 に書いた |
| m6 規則・長さ・行の数 | D4 に書いた |
| m7 印と band の型 | D2 に書いた |
| n1〜n3 | 試験の計画を `<path>` に、隣り合う断片と淡い地を D3 に書いた |

## レビューで直したこと(3 巡目。上限の巡目)

[docs/adr/0138-opus-review-round3.md](0138-opus-review-round3.md)。Major 1・minor 3・nit 3。

| 指摘 | 直したこと |
| --- | --- |
| R3-M1 見る PC のフォントで地と字がずれる | D3: 断片ごとに `<tspan x>` で置く |
| R3-m1 アイコンの位置 | D3: 行の幅から求める |
| R3-m2 暗くなった表の地 | D3: 地を描かない |
| R3-m3 試験の計画 | 足した |
| R3-n1〜n3 | D2 に型と印を、D4 に `layoutTones` を書き、1 巡目の表に置き換えを書いた |

## レビューで直したこと(4 巡目)

[docs/adr/0138-opus-review-round4.md](0138-opus-review-round4.md)。Blocker 0・Major 1・minor 2・nit 2。

| 指摘 | 直したこと |
| --- | --- |
| R4-M1 #701 と合わせると、注の行が表記ゆれの検査から落ち、コードの断片を地の文として数える | D3: コードの断片と spec の `mono` を読まない、注の行は読む(実装は PR #703) |
| R4-m1 PPTX の行末の空白の書き方が実装と違う | D3: 地の文の run として足す |
| R4-m2 基点と ADR 0137 の状態が古い | 基点・関連・決めること 2 を直した |
| R4-n1 素の `em.code()` のセルと空の注が誤りなのが書かれていない | D2・D4 に書いた |
| R4-n2 試験の計画に表記ゆれが無い | 足した |
