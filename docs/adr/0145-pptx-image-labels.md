# ADR 0145: PowerPoint で画像の帯のラベルを編集できる図形にする

- 状態: 実装中(オーナー決定 2026-12-28: 絵と文字が別の図形になってよい)
- 日付: 2026-12-28
- 基点: `origin/main`
- 関連: `lib/pptx/bands.ts`(`BAND_HANDLERS` の `image`)、`lib/pptx/image-labels.ts`(新)、`lib/pptx/band-fallback.ts`(`drawBandFallback`)、
  `lib/pptx/svg-shapes.ts`(`svgShapesXml`)、`lib/emit-image.ts`、ADR 0054(PowerPoint の図形の名前とグループ)

## 背景

`image()` の帯は、PowerPoint では帯ごと 1 枚の画像(SVG と PNG)になる。`labels`・`marks`・`note` の文字も絵の一部になるので、
スライドを受け取った人が誤字を直したり、言い回しを変えたりできない。

帯の SVG は `<image>` を 1 つ描き、その後ろに板(`rect`)・文字(`text`)・印の枠・線を並べる。後ろの部分は、ほかの帯で
使っている `svgShapesXml` が読める要素だけでできていることが多い。

オーナーの決定(2026-12-28): 絵と文字が別の図形になるのは許容する(絵を動かしても文字はついてこない。グループで持ち運ぶ)。

## 決定

### D1: 絵だけを画像に、その上を図形に

`image` の帯の SVG を、ただ 1 つの `<image>` の所で 2 つに分ける。

- 絵: `<image>` までの SVG(`defs` の切り抜きを含む)を、今と同じ範囲(`rect`)の画像にする。
- 上に重なるもの: `<image>` を除いた SVG を `svgShapesXml` で図形にし、`labels` という名前のグループにして、絵の後ろ(上)に置く。

文字の入った板は、文字を持つ角丸の四角になる(ほかの帯と同じ読み方)。帯に `id` があれば、今と同じ見えない四角を置き、
矢印はそれに貼り付ける。

### D2: 分けられないときは今と同じ

次のときは、今と同じく帯ごと 1 枚の画像にする(図形が欠けたり、重なりの順が変わったりしない)。

- `<image>` が 0 個か 2 個以上(小窓 `zooms` は同じ画像を 2 回描く)。
- `<image>` より前に、何かが描かれている(図形にすると絵の上に来てしまう)。
- `<image>` を除いた SVG を `svgShapesXml` が読めない(spotlight の薄い覆い、グラデーションなど)。
- 重ねるものが何も無い(ラベルの無い絵は、今と同じ出力のまま)。

`svgShapesXml` は、読めるかどうかを図形の番号を使わずに一度試してから使う。帯ごと画像になる帯で、ほかの図形の番号は変わらない。

### D3: 範囲

単独の `svg-diagram pptx` と `pptx-deck` が通る `planSlide`(`BAND_HANDLERS`)だけを変える。`renderBandsPptx`(選んだ帯だけを
図形にする入口)は、`image` のアダプターを渡されないかぎり今と同じ画像のまま。

## 確かめ方

- `test/pptx.test.ts`: ラベルが `<a:t>` になり絵の SVG に入らないこと、絵が先でラベルが後であること、`splitAtPicture` が
  2 つ目の `<image>`・`<image>` より前の図形を断ること。
- PPTX の golden: `image`・`image-labels`・`image-annotate`・`image-backdrop` だけが変わり、`image-spotlight` は変わらない。
