# ADR 0143: group の見出しを塗りの帯にする(`header: 'band'`)

- 状態: 提案
- 日付: 2026-12-27
- 基点: `origin/main`
- 関連: `lib/layout-group.ts`(`layoutGroupAt`)、`lib/layout-group-row.ts`、`lib/layout-areas.ts`、`lib/layout-util.ts`(`groupTitleBand`)、
  `lib/emit-group.ts`(`renderGroup`)、`lib/emit-box-frame.ts`(`renderBoxRect`)、`lib/html-group.ts`、`lib/pptx/group-band.ts`、
  `lib/legacy-core.ts`(`textContrast`・gray の `samples`)、`lib/frame-styles.ts`、`lib/spec-parts/board-definition.ts`、
  表の題名帯(`table` の `titleBar`)、ADR 0109(色分けのトーン `c1`〜`c6`)
- レビュー: Opus 1 回目(`0143-opus-review-round1.md`。Blocker 0・Major 5)。下の「レビューで直したこと」

## 背景

ある書籍の図を、以前の生成画像(段ごとに色の付いた見出しの帯がある)から svg-diagram に置き換えた。比べると、正確さは上がったが、
ひと目の分かりやすさは下がった。差の 1 つが見出しの帯である。

今の `group({title})` の題名は、group が描くのではなく、`layoutGroupAt` が枠の中に置く別の `caption`(`groupTitleBand`)として描かれる。
色は `TextTone`(`text` / `accent` / `muted` / `danger`)で、白は表せない。題名のアイコンは `renderGroup` が描く。HTML の group は
枠だけを描き(stamp か題名のアイコンがあると SVG に戻る)、PPTX の group も枠だけを描く。題名の文字は、どの経路でも caption が描く。

表には題名帯(`titleBar`: テーマの accent の塗りに白い文字)がすでにあり、`textContrast` がその組を検査している。
段ごとの色相は、意味を持たない色分けのトーン `c1`〜`c6`(ADR 0109)で描ける(group は `c1`〜`c4`)。帯は、その色と組み合わせて使えることが要る。

## 決定

### D1: `group({title, header: 'band'})` と、レイアウトが一度決める帯

- `header?: 'text' | 'band'`(既定 `'text'` = 今のまま)。`'band'` は、題名が空のときと `frame: false` のとき throw する。
- 帯は、レイアウトが一度だけ決め、group と題名の caption の両方に持たせる。描画と検査は、すべてこの値を読む。
  - group: `band: {y, h, fill}`(`fill` は塗る色そのもの。明暗ごとの組は下の「文字の色」と同じ扱い)。
  - 題名の caption: `ink`(解決した色。`TextTone` ではない)。caption の描画(SVG・HTML・PPTX)は、`ink` があればそれで文字を描く。
- 形: `frame.y`(4 の倍数に寄せた枠の上端)から `frame.y + h` まで、枠の幅いっぱい。上の角は枠と同じ丸み(`rx` 8)、下の角は直角。
  `h` は、題名の行の高さ + 上下の余白 8px を、4 の倍数に切り上げたもの。題名の上端は `frame.y + 8`。題名が折り返すと帯も高くなる。
- 帯の塗り: トーンの**枠の色**(`resolveBoxStyle(...).stroke`)。`stroke` を書いた group は、その色。
  `group` の既定のトーン `muted` は、明るいテーマでは灰色、スライドのテーマ(`day: 1 | 2`)では淡いベージュの帯になる。
- 帯は、上の辺の枠線を実線で描き直す(枠が破線の group でも、帯のある上の辺は実線。破線の手がかりは残りの 3 辺に残る)。
- 文字の色: 描く側の明暗で塗った色(`paintOf(tones, appearance)`)に対して、白(`PALETTE.bg`)と本文の色のうちコントラスト比の高い方を選ぶ。
  `appearance: 'auto'` は 1 枚の SVG で両方を描くので、両側の比のうち低い方が高くなる方を選ぶ。どちらでも 4.5:1 に届かなければ、D3 が知らせる。
- `titleTone` を group に書いたときは、それに従う(`frameStyles` から来た `titleTone` も、書いたものとして扱う)。書かないときに
  `tone: 'accent'` の group の題名を accent にする今の既定は、帯には使わない(accent の帯に accent の文字になるため)。
- 題名のアイコン(`group({icon})`)は、`ink` の色で、今と同じ位置に描く。
- 薄くした group(`spotlight` の `dim`)は、帯を `PALETTE.bg` の塗り・`muted` の文字にする(枠と同じ扱い)。
- 横に並べた group(`row` / `grouprow` / `areas` の同じ行、JSON の `board`)で、帯のあるものは、その行でいちばん高い帯にそろえる
  (一度並べて帯の高さの最大を取り、その高さでもう一度並べる。今の高さをそろえる処理と同じ流れ)。
- `frameStyles` / `.svg-diagram.json` の `"frameStyles"` にも `header` を書ける(group に書いた値が勝つ)。

### D2: 描画の 3 経路

- SVG: `renderGroup` が、枠の `rect` の後に帯の `path`(上だけ角丸、上の辺は実線の枠線つき)を描く。題名の文字は、caption が `ink` で描く。
- HTML: group の adapter が、帯の `div`(背景が `fill`)を描く。stamp や題名のアイコンがあって SVG に戻るときも、帯は SVG 側で描かれ、
  caption の HTML は `ink` の色で描く。
- PPTX: group が、上の角だけ丸い図形(`round2SameRect`)で帯を描き、caption の文字の箱は `ink` の色で描く。
- U1 のテストで、3 つの出力の帯の色と文字の色が同じであることを確かめる。

### D3: 検査

- `textContrast` は、帯の題名の文字(`ink`)を、帯の塗り(`fill`)に対して見る(表の題名帯と同じ。`'グループの見出し帯'`)。
- `gray-tone-collision`: トーンの違う 2 つ以上の帯が 1 枚の図にあるとき、帯の塗り(描く側の明暗で塗った色)を、塗りの sample として足す
  (帯は枠の色なので、`c1`〜`c4` の帯は白黒にすると近い。L* 47.9 / 44.2 / 35.8 / 39.9 で、10 以上離れるのは `c1` と `c3` だけ)。
  帯の sample は枠を描かない部品として扱う(ADR 0141 の枠の手がかりは効かない)。今の直し方の案内がそのまま効く。
  README には、白黒でも分かれる組(`c1` と `c3` など)か、題名に段の名前を書くことを勧める。
- `a11y-nontext-contrast` は変えない(帯は枠の色なので、枠と同じ扱い)。

### D4: JSON spec・文書・例

- JSON spec では、`board` の `group`(`FIELDS.group`)に `header` を足し、`check()` で「題名が要る」を見る。schema を作り直す。
- README の group の節と `skills/svg-diagram/references/` の該当箇所に、`c1`・`c3` などと組み合わせた例を書く。
- `examples/group-header-band.ts` を足し、golden を作る。既存の図は変わらない(`header` の既定は今のまま)。

## 実装の順

- U1: D1〜D4。テストで見ること:
  - 帯の形(`frame.y` から、幅いっぱい、`h` が 4 の倍数、題名の上端が `frame.y + 8`)。題名が 2 行で帯が伸びる。破線の group の上の辺が実線。
  - 文字の色の選び方: `c1`〜`c4`・`accent`・`muted`・`stroke: '#00a4a6'`(明るい・ダーク・`auto`)・`stroke: {light, dark}`。
    `accent` の group の既定の題名色が帯に使われない。`frameStyles` の `titleTone` が書いたものとして扱われる。
  - `title` が空・`frame: false` で throw。
  - 読めない `titleTone` で `a11y-text-contrast`。`c1` と `c2` の帯で `gray-tone-collision`、`c1` と `c3` では出ない。
  - 横に並べた 2 つの帯の group(片方の題名だけ折り返す)の帯の高さがそろう。`areas` と JSON の `board` でも。
  - SVG・HTML・PPTX で帯の色と文字の色が同じ。`dim` の帯。`frameStyles` の `header`。
  - 既存の golden が変わらない。

## 見送ったこと

- 帯を枠の外(枠の上に載せる見出し)に描く形: 要るなら別の値(`'tab'` など)で足す。
- 帯の色をトーンと別に書く指定(`headerFill`): `stroke` の上書きと `tones` の上書きで足りる。
- box の見出しの帯: 依頼は group だけ。
- 色の付いた group の中の文字(`header: 'text'` の題名や、子の caption)のコントラストを、白地でなく group の塗りに対して見ること:
  今は白地として見ていて、読みにくさを見逃しうる。直すと `amber`・`day: 1` の `accent` の group の既定の題名(3.72:1)に新しく警告が出るので、
  既定の色の見直しと一緒に別の ADR で扱う。

## レビューで直したこと

| 指摘 | 直したこと |
| --- | --- |
| A1 | 背景を、題名が別の caption であることに直した。D1 で、レイアウトが帯(`band`)と文字の色(`ink`)を一度決めて group と caption に持たせ、全経路がそれを読むことにした。D2 を書き直した |
| A2 | D1: 文字の色を、描く側の明暗で塗った色に対して選び、`auto` は低い側の比で選ぶ |
| A3 | D3: 帯の塗りを gray の sample に足す。README で分かれる組を勧める |
| A4 | `header: 'text'` の題名を塗りに対して見る変更は、見送りに移した(既定の色の見直しと一緒に別の ADR) |
| A5 | D1: 横に並べた帯の高さをそろえる |
| B1 | D1: 帯は `frame.y` から、題名の上端は `frame.y + 8`、`h` を 4 の倍数に切り上げる |
| B2 | D1・D2: 帯は上の辺の枠線を実線で描き直す |
| B3 | D1: `accent` の既定の題名色は帯に使わない。`frameStyles` の `titleTone` は書いたものとして扱う |
| B4 | D4: JSON は `board` の `FIELDS.group` に足す |
| B5 | 見送りに書いた |
| n1 | D1: スライドのテーマでは muted の帯が淡いベージュになると書いた |
