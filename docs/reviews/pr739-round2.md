# PR #739 review (Opus, round 2)

対象: base `origin/main` @ `f52e38e3` … head `feat/pptx-image-labels` @ `ee9a6080`(ADR 0145。round 1 の修正は `da672fb2..ee9a6080` の 2 コミット)

## 結論

round 1 の Major 2 件(M1 作り直せない `redact` の覆い、M2 引き出し線の貼り付き)は直っており、新しい Blocker・Major は無い。手で確かめたこと:

- `node --test test/pptx.test.ts` は通る(41 件。schema と LibreOffice の判定の 3 件は手元に道具が無く skip)。`test/` の `image`・`pptx`・`slides`・`deck` を含む 490 件も通る。`npx tsc --noEmit` も通る。
- `node test/helpers/pptx/golden.ts examples/*.ts` は `icons`・`terminal`(手元のフォントの差)以外一致。
- 4 つの例のスライドの XML で、`stCxn`/`endCxn` はラベルのグループの中に 1 つも無く、外の矢印(`image` の `arrow [pot → note]` の `endCxn 15`、`image-backdrop` の `endCxn 6`)は残る。グループの名前は `image-1 labels [kitchen]`・`image-1 labels`・`image-0 labels` で、絵の名前(`image-1`・`image-0`)と揃う。`cNvPr` の id に重なりは無い。
- 取り除いた後の `<p:cNvCxnSpPr></p:cNvCxnSpPr>` は空の要素で、スキーマ上 `<p:cNvCxnSpPr/>` と同じ。正規表現 `<a:(?:stCxn|endCxn) [^>]*\/>` は、`svgShapesXml` の出力(`connector-geometry-xml.ts:10` の形)にしか掛からず、文の中の `<` は `&lt;` なので誤って消すものは無い。Slides の読み取り(`lib/slides/read.ts`)は `stCxn` を読まないので影響しない。
- 変異で試した(作業用のコピーで): 正規表現を外す・`redact` の判定を外す・`() => 0` を `ctx.next` に変える、のどれも ADR 0145 のテストが落ちる。`zooms` の帯は `<image>` が 1 つで(小窓は `<use href>`)、`splitAtPicture` は通り、`svgShapesXml` の試しで断られるので、番号の変異をちゃんと捕まえる。
- `examples/assets/kitchen.png` を `resolveImages` に通して `redact` を試した: `'fill'`・`'blur'`・`'pixelate'` はどれも `baked` になり、分けられる(`'fill'` は色の四角とラベルの 2 つ、ほかはラベルだけ。絵の SVG に `<filter>` は無い)。WebP は 3 つとも帯ごと 1 枚。`clicks`・`zooms` は帯ごと 1 枚、切り取れた `crop` は分けられる。

converged: yes(Blocker 0・Major 0)。残りは文書の正確さ(m1)と小さいもの。

## 前の round の指摘

| ID | 状態 | 確かめたこと |
|---|---|---|
| M1 | 直った | `lib/pptx/image-labels.ts:25` の `band.redact.length && !band.baked` で帯ごと 1 枚。WebP の 3 つの style で、グループが無く、覆いが絵の SVG にある。テスト `test/pptx.test.ts:644-647`。ADR D2 に箇条あり。 |
| M2 | 直った | `lib/pptx/image-labels.ts:32` でグループの中の `stCxn`/`endCxn` を取り除く(round 1 の直し方 (b))。`image-annotate` の線 4 本(id 5・6・8・9)は貼り付かない。テスト `test/pptx.test.ts:636-641`。ADR D1・README に書いた。 |
| m1 | 既知の制限として書いた | ADR D4 の 1 つ目の箇条。`image.ts` の `arrow [pot → note]` は今も始点が貼り付かず、印の図形の名前は `shape`。 |
| m2 | 直った | `namedAs(\`${band.type}-${index} labels\`, '', band.id)`。絵の名前 `image-${index}`(`band-fallback.ts:35`)と同じ番号。 |
| m3 | 直った(一部不正確) | README・ADR D2 に `clicks`・`crop`・WebP の `redact` を足した。ただし「ぼかしの `redact`」の扱いが実際と違う(下の m1)。 |
| m4 | ほぼ直った | 見えない四角への貼り付き、`redact`、番号が変わらないこと、M2 の再現はテストになった。`clicks` と `crop`(`<clipPath>`)の帯を `planSlide` で確かめるテストは無い(下の n2)。 |
| m5 | 書いた | ADR D4 の 2 つ目の箇条。`test/deck-figure-text-size.test.ts` の例は足していない(round 1 でも「あわせて」の扱いなので可)。 |
| n1 | 直った | `image-labels.ts:29` のコメント。 |
| n2 | 既知の制限として書いた | `image-labels.ts:26` の `shortcut:` コメント。 |

## 指摘

### m1 (Minor): README と ADR D2 は「ぼかしの `redact` のある帯は帯ごと 1 枚」と言うが、PNG・JPEG・GIF のぼかしは分けられる
- `README.md:1564`(「小窓（`zooms`）・`clicks`・spotlight・ぼかしの `redact` のある帯…は、今までどおり帯ごと 1 枚の画像になる」)、`docs/adr/0145-pptx-image-labels.md:44`(`svgShapesXml` が読めない例に「ぼかしの `redact`」)。
- 根拠: `lib/emit-image.ts:32` は `baked` の帯では `'fill'` の色の四角しか描かない。ぼかしの `<filter>`・`<g>`・`<use>` が出るのは `baked` でないときだけで、それは今は `image-labels.ts:25` の判定で先に帯ごと 1 枚になる。`examples/assets/kitchen.png` に `redact: [{rect: [0.1,0.1,0.3,0.3], style: 'blur'}]` と `labels` 1 つを付けて `resolveImages` → `planSlide` すると、`baked: true`、`image-0 labels` のグループあり(図形 1 つ)、絵の SVG に `<filter>` 無し。
- 失敗の場面: README を読んだ人は「ぼかしを掛けた写真のラベルは PowerPoint で直せない」と思い、ぼかしを避けるか `'fill'` に変える。逆に、ADR D2 の箇条を頼りに保守する人は、ぼかしの帯が `svgShapesXml` の外し方に依存していると誤解する。安全側の誤りなので Minor。
- 直し方: README から「ぼかしの `redact`」を外す(作り直せない絵の `redact` の項で足りている)。ADR D2 の 4 つ目の箇条の例から「ぼかしの `redact`」を外すか、「(作り直せない絵のぼかしは、その前の箇条で帯ごと 1 枚になる)」と書く。

### n1 (Nit): 「小窓 `zooms` は同じ画像を 2 回描く」は実際と違う
- `docs/adr/0145-pptx-image-labels.md:39`、`test/pptx.test.ts:649` のコメント(`zooms draw the picture twice`)。
- 根拠: `lib/emit-image.ts:22,28,69` で、小窓は `<image id=…>` を 1 つだけ描き、`<use href="#…">` で参照する。`splitAtPicture` は通り(`<image` は 1 つ)、帯ごと 1 枚になるのは `svgShapesXml` が `<g>`・`<use>` を読めないから(上の変異の結果もこれを示す)。
- 直し方: ADR の例を D2 の 4 つ目の箇条(`svgShapesXml` が読めない)へ移し、テストのコメントを `zooms draw the picture again with <use>, which svgShapesXml cannot read` にする。`<image>` が 2 個以上になる例は今の出力には無いので、1 つ目の箇条は「(今の出力では起こらない。安全のため)」でよい。

### n2 (Nit): `clicks`・`crop` の帯と、WebP の覆いそのものをテストが固定していない
- `test/pptx.test.ts:644-653`。
- 根拠: (1) D2 が挙げる `clicks`(`<g>`)と切り取れなかった `crop`(`<image>` の前の `<clipPath>`)は `planSlide` でのテストが無い。`splitAtPicture` の単体テストは「`<image>` の前の `<rect>`」だけで、`<clipPath>` そのものは無い。(2) WebP の検査 `/<rect [^>]*width=[\s\S]*Window/` は、覆いでない `<rect>`(印の枠や板)が絵の SVG にあっても通る。グループが無いことの検査で M1 の変異は捕まるが、覆いが絵に残ることは直接には見ていない。
- 直し方: `zoomed` と同じ形で `clicks: [{at: [0.5, 0.5]}]` の帯を 1 つ足す。WebP の検査は `redact` の範囲の座標(`x="…"` `y="…"`)を持つ `<rect` を探すか、`fill=` の色で絞る。

## 数

- Blocker: 0
- Major: 0
- Minor: 1(m1 ぼかしの `redact` の帯が帯ごと 1 枚になるという README・ADR の記述が、作り直せる絵では誤り)
- Nit: 2(n1・n2)
- converged: yes
