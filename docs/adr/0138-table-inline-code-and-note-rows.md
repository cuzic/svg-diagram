# ADR 0138: 表のセルのインラインのコードと、全部の列にまたがる注の行

- 状態: 提案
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
- 行は「セルの配列」か `{cells, tone?, h?}`。列をまたぐセルは無い。PPTX の表(`lib/pptx/table.ts`)は、セルの `x`・`w` から何列分かを求めて `gridSpan` を書く仕組み(`spanOf`)を、すでに持つ(題の行で使っている)。

## 決定(提案)

### D1: spec の表の `mono`(列とセル)

- `columns[i].mono: boolean` と、セルの新しい形 `{"text": …, "mono"?: true}` を足す(DSL の `TableColumn.mono`・`TableCellSpec` と同じ意味)。セルの `{text}` の形は `text` だけでもよい。ほかの DSL の欄(`bold`・`tone`・`align`・`mark`・`icon`)は今回は足さない。
- 描き方は DSL の `mono` のまま。

### D2: インラインのコードは「断片の配列」で書く(文字列の記法は採らない)

- DSL: `em.code('acme --version')` を足し、表のセルの `text` を `RichText`(ADR 0003 の型)に広げる:
  `cell(['', em.code('acme --version'), ' を打つ'])`、`{text: [em.code('acme login'), ' でログイン']}`。
- spec: セルの `text` に、文字列と `{"code": "…"}` の配列を書ける: `{"text": [{"code": "acme --version"}, " を打つ"]}`。
- 既存の文字列は 1 文字も解析しないので、今の図は変わらない。エスケープも要らない。
- 今回、表のセルで受けるのは `em.code` だけ。`em.b()`・色の `em.*` を表のセルに書くと、今までどおり型の誤り(spec では schema の誤り)。#104 は、同じ `spans` の上に後で足す(色付きの断片のコントラストの検査が要るため、この ADR の範囲外)。
- `em.code` を、表のセル以外(箱の `body` など)に書くと誤り(`richOf` が「表のセルだけ」と言う)。広げるのは別の ADR。
- `Span` に `code?: true` を足す。`code` は `bold`・色と組み合わせない(`em.code(em.b('x'))` は誤り)。セル全体が `mono` のときの `em.code` も誤り(見た目が変わらない)。

### D3: インラインのコードの描き方

- 測る・折る: コードの断片 1 つを、切らない 1 つの単位にする(`styledAtoms` で、断片の 2 つ目以降の atom に `glue`。空白も含めて glue)。幅は等幅のフォントで測り、左右に地の余白 3px ずつを足す。1 つの断片がセルの幅より長いときは、今の長い語の扱い(#639、`breakOverlongUnits`)で切る。
- SVG: 行の `<text>` の中を `<tspan>` に分け、コードは `<tspan class="mono">`。その下に、断片の幅 + 左右 3px、高さは文字の大きさ + 4px(行の間隔 1.4 em に収まり、上下の行の地と重ならない)の矩形 `PALETTE.code`(角の丸み 3)を置く。行の `tone` の塗りの上でも同じ色(`code` は `muted`・`removed` の行の塗りと同じなので、その行では地が見えず、等幅の文字だけで区別する。等幅の文字が区別の本体で、地は補い)。
- HTML(`build --html`): `<code class="sd-m">` で包み、背景を `PALETTE.code` にする。読み上げは文のまま。
- PPTX: コードの断片を別の run にし、フォントを等幅にする(下の「オーナーに決めてほしいこと」2)。地の色は付けない(PowerPoint の run の `highlight` は版で出ない所がある)。
- 等幅の合字を切る規則(ADR 0137 D2)が入れば、`class="mono"` を通じてコードの断片にも効く。この ADR で別に何もしない。
- 表記ゆれの検査(`term-variant`)は、今回は変えない(セル全体の `mono` も今は数えている)。コードの断片を除くのは表記ゆれの Issue で一緒に決める。

### D4: 注の行 `{note}`

- 行の第 3 の形 `{note: RichText, tone?: BoxTone}` を足す(`cells` と `note` はどちらか 1 つ)。DSL も spec も同じ(spec の `note` は D2 のセルの `text` と同じく、文字列か、文字列と `{"code"}` の配列)。
- 描き方: 全部の列にまたがる 1 つのセル。文は左寄せ、太字にしない。既定の `tone` は `muted`(塗りは `code`、文字は `muted`。`muted` の箱と同じ)。`tone` を書けばその行の色。
- 列の区切りの縦の線は、注の行で切る(注の行の上と下に分けて描く)。`rowHeader: true` の表でも使え、注の行は行の見出しの `soft` の地も、見出しの後ろの太い線も持たない。
- HTML: `<td colspan="N">`(見出しではないので `<th>` にしない)。PPTX: 1 つのセル(`gridSpan="N"`)と `hMerge` のセル。今の `spanOf` が幅から求める。
- 注の行の無い表の SVG・HTML・PPTX は 1 バイトも変えない(線を分けるのは、注の行があるときだけ)。
- 検査:
  - 表の形の検査(セルの数・`rowHeader` の列の札)は、注の行を飛ばす。
  - 注の行だけの表は誤り(「表には少なくとも 1 行のセルの行が要る」)。
  - 注の行が、セルの行の数より多い表に警告 `table-note-rows`(「表より箇条書きが向いている」)。
  - `rowCurve` の行に注の行を指すのは誤り。数の検査(`table-sum-mismatch` など)、読み上げの説明(`describeTable`)、部品の一覧(`inventory`)は、注の行を飛ばすか、1 つの文として扱う。
- 意味付きの表(`raci`・`fmea` …)は注の行を作らない(入力が今のまま)。

## 段階

1. U1: D1(spec の `mono`)と D4(注の行。文字列だけ)。
2. U2: D2・D3(インラインのコード)。注の行の `note` も `RichText` にする。

1 つの PR でよい(どちらも小さい)。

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
2. **PPTX のコードの断片のフォント**(推奨: a)
   - a. 設定の `font` にかかわらず `BIZ UDGothic`(ADR 0137 の決めること 11 と同じ。設定で `font: 'Meiryo'` などにすると、今の `fontsOf` では等幅も Meiryo になり、地の色の無い PPTX ではコードと文の区別が消えるため)。セル全体の `mono` は今のまま(`fontsOf`)
   - b. セル全体の `mono` と同じ(`fontsOf(font).mono`)
3. **注の行の既定の色**(推奨: a)
   - a. `muted`(塗り `code`、文字 `muted`)。`tone` で変えられる
   - b. 行の色なし(白地に `muted` の文字)
4. **注の行が多すぎるときの警告**(推奨: a)
   - a. セルの行より多いとき `table-note-rows` の警告
   - b. 警告しない
5. **表のセルの `em.b()`・色(#104)を、この ADR で一緒に入れるか**(推奨: b)
   - a. 一緒に入れる(コントラストの検査を表のセルにも広げる)
   - b. 入れない。`spans` の土台だけ作り、#104 で足す
