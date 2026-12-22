# ADR 0129 Opus レビュー 2 巡目

対象: 1 巡目の指摘を直した ADR と、積み上げた実装(`feat/image-redact-bake-impl`)。レビューは Opus(読むだけ。試しのテストを手元で回した)。

## 結果

1 巡目の指摘(B1・B2・M1〜M5・m1〜m5・Nit)は、ADR と実装の両方で直っていると確認された。SVG・resvg の PNG・pptx の画像・拡大の小窓・段階表示は、どれも作り直した `href` だけを使う。

## 新しい指摘

- **Blocker** `fill` の隣や上の `blur` / `pixelate` に、`fill` が隠した画素がにじむ。`blur` は元の画像全体をぼかして自分の矩形で切るので、σ の 3 倍ほど先の `fill` の中の画素が入る。`pixelate` の平均も `fill` の中の画素を含む。試しのテストで、`fill` の中だけが違う 2 つの画像の出力が、隣の `blur`、重なった `blur`、重なった `pixelate` で違った。
- **Minor** 焼き込めないときの `pixelate` は `fill` の覆いで描かれる。D3 の「今と同じ覆い」に `pixelate` は無いので書く。
- **Minor** 警告の文が、原因を形式に限っている(resvg が無い・描けない・すべて透明、もある)。
- **Nit** `bakeRedact` のコメントが古い(clip と書いてあるが mask)。
- **Nit** `crop` の端の `blur` に、切り落とした側の画素がぼけて薄く入る。
- **Nit** 端数の出る `crop` のテストが無い。

## 対応

| 指摘 | 対応 |
| --- | --- |
| Blocker | `blur` は `fill` の矩形を抜いた `mask` を通した画像をぼかし、`pixelate` は `fill` の画素を平均に入れない。`fill` を最後に描く。D1 に書き、隣・重なりの `blur` と重なりの `pixelate` で同じバイトになるテストを足した(除く処理を外すと落ちる) |
| Minor(pixelate) | D3 と README に書いた |
| Minor(警告) | 文を「PNG・JPEG・GIF だけ、resvg が読み込める所だけ」に変えた |
| Nit | コメントを直し、`crop` の端の `blur` を D4 に書き、`crop: [0.105, …]` のテストにした |

Blocker の直しは小さく、テストで確かめたので、3 巡目は回さない(急ぎのため。オーナーが望めば回す)。
