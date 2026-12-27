# ADR 0143: group の見出しを塗りの帯にする(`header: 'band'`)

- 状態: 提案
- 日付: 2026-12-27
- 基点: `origin/main`
- 関連: `lib/layout-group.ts`(`layoutGroupAt`)、`lib/layout-util.ts`(`groupTitleBand`)、`lib/emit-group.ts`(`renderGroup`)、
  `lib/emit-box-frame.ts`(`renderBoxRect`)、`lib/html-group.ts`、`lib/pptx/group-band.ts`、`lib/legacy-core.ts`(`textContrast`)、
  表の題名帯(`table` の `titleBar`)、ADR 0109(色分けのトーン `c1`〜`c6`)

## 背景

ある書籍の図を、以前の生成画像(段ごとに色の付いた見出しの帯がある)から svg-diagram に置き換えた。比べると、正確さは上がったが、
ひと目の分かりやすさは下がった。差の 1 つが見出しの帯である。

今の `group({title})` の題名は、枠の中の左上に、太字の文字で書く(`groupTitleBand` の caption)。色は `titleTone`、無ければ
`tone: 'accent'` のときだけ accent、ほかは本文の色。塗りの帯は描けない。表には題名帯(`titleBar`: テーマの accent の塗りに白い文字)
がすでにあり、`textContrast` がその組を検査している。

段ごとの色相は、意味を持たない色分けのトーン `c1`〜`c6`(ADR 0109)で描ける(group は `c1`〜`c4`)。見出しの帯は、その色と組み合わせて使えることが要る。

## 決定

### D1: `group({title, header: 'band'})`

- `header?: 'text' | 'band'`(既定 `'text'` = 今のまま)。`'band'` は題名がないとき(`title` が空)と `frame: false` のとき throw する。
- 帯の形: 枠の上端に接する、枠の幅いっぱいの長方形。上の角は枠と同じ丸み(`rx` 8)、下の角は直角。高さは題名の行の高さ +
  上下の余白(各 8px。4 の倍数に丸める)。題名が折り返すと、帯も行の分だけ高くなる。
- 帯の塗り: トーンの**枠の色**(`resolveBoxStyle(...).stroke`)。`group` の既定のトーン `muted` は、帯にすると灰色の帯になる。
  `stroke` を書いた group は、その色で塗る。
- 帯の上の文字: 太字。色は、白(`PALETTE.bg`)と本文の色のうち、帯の塗りとのコントラスト比が高い方を選ぶ(テーマ・明暗・トーンの上書きで
  帯の色が変わっても読めるように)。`titleTone` を書いたときはそれに従う(読めなければ D3 の検査が知らせる)。
- 題名のアイコン(`group({icon})`)は、帯の上の文字と同じ色で、今と同じ位置(題名の 1 行目の左)に描く。
- 枠の中の子は、帯の下から今と同じ余白(`pad`)で並べる。
- 薄くした group(`spotlight` の `dim`)は、帯も `PALETTE.bg` の塗り・`muted` の文字にする(枠と同じ扱い)。
- `frameStyles` / `.svg-diagram.json` の `"frameStyles"` にも `header` を書ける(group に書いた値が勝つ)。

### D2: 描画の 3 経路

- SVG: `renderGroup` が、枠の `rect` の後・題名の文字の前に、帯の `path` を描く(上だけ角丸)。
- HTML(`lib/html-group.ts`): 見出しの要素に、帯の背景色と文字の色を付ける。
- PPTX(`lib/pptx/group-band.ts`): 帯を、上の角だけ丸い図形(`round2SameRect`)で描き、題名の文字をその上に置く。

### D3: 検査

- `textContrast` は、帯の題名の文字を、白地ではなく帯の塗りに対して見る(表の題名帯と同じ。`'グループの見出し帯'`)。
  あわせて、`header: 'text'` の題名も、group の塗りが白でないとき(`c1`〜`c4`・`accent` など)はその塗りに対して見る
  (今は常に白地として見ていて、色の付いた group の題名の読みにくさを見逃す)。
- `gray-tone-collision`・`a11y-nontext-contrast` は変えない(帯はトーンの枠の色なので、枠と同じ扱い)。

### D4: JSON spec・MCP・文書

- JSON spec の `group` の部品にも `header` を足し、`pnpm schema` で schema を作り直す。
- README の group の節、`skills/svg-diagram/references/` の該当箇所に、`c1`〜`c4` と組み合わせた例を書く。
- `examples/group-header-band.ts` を足し、golden を作る。既存の図は変わらない(`header` の既定は今のまま)。

## 実装の順

- U1: D1〜D4。テストで見ること:
  - 帯の形と位置(枠の上端・幅いっぱい・題名の行の高さ + 余白)、題名が 2 行のとき帯が伸びること。
  - トーンごとの帯の色と文字の色の選び方(`c1`〜`c4`・`accent`・`muted`・`stroke` の上書き・ダーク)。
  - `title` が空・`frame: false` で throw。
  - 帯の文字のコントラストが足りない `titleTone` で `a11y-text-contrast` が出る。`c3` の group の `header: 'text'` の題名も塗りに対して見る。
  - HTML・PPTX に帯が出る。`dim` の帯。`frameStyles` の `header`。
  - 既存の golden が変わらない。

## 見送ったこと

- 帯を枠の外(枠の上に載せる見出し)に描く形: 枠と帯の間の余白の扱いが増える。要るなら別の値(`'tab'` など)で足す。
- 帯の色をトーンと別に書く指定(`headerFill`): `stroke` の上書きと `tones` の上書きで足りる。
- box の見出しの帯: 依頼は group だけ。box には `solid` があり、題名だけ色の帯にする要望はまだ無い。
