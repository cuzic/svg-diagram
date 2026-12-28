# PR #739 review (Opus, round 1)

対象: base `origin/main` @ `f52e38e3` … head `feat/pptx-image-labels` @ `da672fb2`(ADR 0145)

## 結論

絵と上のものを分ける形(`splitAtPicture` で `<image>` の所で切り、上を `svgShapesXml` でグループにする。読めなければ今までどおり帯ごと 1 枚)は ADR 0145 D1・D2 どおり。手で確かめたこと:

- `node --test test/pptx.test.ts test/slides-export.test.ts`、`test/*image*`・`*pptx*`・`*slides*`・`deck*` の 478 件は通る。
- `node test/helpers/pptx/golden.ts examples/*.ts` は `icons`・`terminal`(手元のフォントの差)以外一致。`image-spotlight` は変わらない。
- 4 つの例(`image`・`image-annotate`・`image-backdrop`・`image-labels`)のスライドの XML は整形式で、`cNvPr` の id に重なりは無い。絵が先、`labels` のグループが後(上)。帯の `id` の見えない四角は絵とグループの間に入り、矢印はそれに貼り付く。
- dark(`appearance: 'dark'`)では、絵(`recolor`)と図形(`slide-core.ts:95` の `srgbClr` の置き換え)が同じ表(`mapOf`)で塗り直されるので、差は無い。
- 小窓(`zooms`。`<g>`・`<use>`)、クリック(`<g>`)、spotlight の覆い(`fill-rule`)、ぼかしの redact(`<clipPath>`・`<filter>`)、`crop` で切り取れなかった絵(`<image>` の前の `<clipPath>`)は、どれも帯ごと 1 枚に戻る。重ねるものが無い絵も、`svgShapesXml` が `''` を返すので今と同じ。
- `splitAtPicture` の正規表現は、出力される SVG に対しては騙されない(`title`・`desc`・`aria-label`・ラベルの文の `<` と `>` は `escapeXml` で `&lt;` `&gt;` になる。閉じタグつきの `<image></image>` や属性の中の `>` は、一致しないので帯ごと 1 枚に戻る。安全な側)。

ただ、WebP など作り直せない絵の `redact`(`'fill'`・`'pixelate'`)の覆いが、絵から外れて消せる図形になる(M1)。もう 1 つ、`note` の引き出し線が印の角に貼り付いたまま辺の中点の接続点に登録されるので、LibreOffice では開いた時点で、PowerPoint では板か印を動かした時点で、線が辺の中点に飛んで先の点だけが残る(M2)。converged: no(Major 2)。

## 前の round

なし。

## 指摘

### M1 (Major): 作り直せない絵の `redact` の覆いが、絵と別の消せる図形になる
- `lib/pptx/image-labels.ts:22-31`(`imagePptx` が `redact` を見ない)。覆いを描くのは `lib/emit-image.ts:30-33`(`baked` でない `'fill'`・`'pixelate'` は `<image>` の後ろの `<rect>`)。
- 根拠: ADR 0129 は PNG・JPEG・GIF の覆いを読み込み時に画素ごと作り直す(`baked`)が、WebP は作り直せず「覆うだけ」(`image-redact-embedded` の警告)。この PR の前は、その覆いは帯の 1 枚の絵(SVG と PNG)に描き込まれていた。今は `<rect>` が `over` に入り、`labels` のグループの中の四角になる。手で確かめた結果(1×1 の WebP の data URI に `redact: [{rect: [0.1,0.1,0.3,0.3], style}]` と `labels` 1 つ、`planSlide`):
  - `style: 'fill'` → 絵は 1 枚、絵の SVG に `<rect>` が無い、`labels` のグループあり(図形 2 つ)。
  - `style: 'pixelate'` → 同じ。
  - `style: 'blur'` → 帯ごと 1 枚(覆いは絵の中)。
- スライドを受け取った人が、グループの中の四角をクリックして Delete するだけで、隠したはずの所が見える。PNG の代わりの絵(`pngSvg`)にも覆いが無い。README の `redact` の節は「SVG・PNG・site・pptx のどれでも同じ」と言っており、ADR 0145 D2 にも書いていない。
- 直し方: `imagePptx` の最初で `const b = band as LaidOutImage; if (b.redact.length && !b.baked) return undefined;`(作り直せない覆いがある帯は帯ごと 1 枚)。`baked` の `'fill'` の色の四角は画素が既に無いので図形でよい。テストは、`baked` でない `'fill'` の `redact` と `labels` を持つ帯で `plan.pictures[0].svg` が `<rect` を持ち、`name="labels"` が無いこと。ADR 0145 D2 の箇条に「作り直せない `redact` がある」を足す。

### M2 (Major): 引き出し線が印の角で接続点(辺の中点)に貼り付き、開いた・動かした時点で線が飛ぶ
- `lib/pptx/image-labels.ts:29`(`over` を `svgShapesXml` にそのまま渡す)。貼り付ける判定は `lib/pptx/svg-shapes.ts:234-241`(`glueAt`。端が箱の辺に触れていれば、最も近い接続点 `siteIndex` に登録する)。
- 根拠: `note` の引き出し線は板の角から印の角へ引かれる(`lib/emit-image.ts:51-55`。`image-annotate` の 1 本目は `M436,356 L420,348`: 板 `x=436,y=356` の左上の角 → 印 `256,212,164×136` の右下の角)。生成された XML(`examples/image-annotate.ts`):
  - `<p:cNvPr id="5" name="line"/>…<a:stCxn id="11" idx="1"/><a:endCxn id="3" idx="3"/>`(白い縁取り)と `id="6"`(色の線)が、板の左の中点 `(436,372)` と印の右の中点 `(420,280)` に登録される。
  - 先の点(`<circle cx="420" cy="348" r="4">`)は貼り付かない別の図形。
- `lib/pptx/slide-core.ts:36-37` のコメントのとおり、貼り付いた線は箱が動くと(LibreOffice では開いた時点で)接続点まで引き直される。そのため、LibreOffice では開くだけで線が印の右の中点へ斜めに伸び、点は角に残る。PowerPoint でも、この PR の目的である「板の文を直す」ために板の大きさを変えると、同じことが起こる。2 本目(`M504,180 L532,180`)はたまたま中点に近いので目立たない。
- 直し方(どちらか):
  - (a) `glueAt` で、端が選んだ接続点から `TOUCH` 以内のときだけ貼り付ける(角で終わる線は貼り付けない)。ほかの帯にも効くので PPTX の golden を回す。
  - (b) 画像の帯だけ、`over` の図形から `<a:stCxn …/>`・`<a:endCxn …/>` を取り除く(`imagePptx` の中で 1 行)。
  - テストは、`image-annotate` の 1 本目の線が `stCxn`・`endCxn` を持たないこと(b)、または角で終わる線が貼り付かないこと(a)。

### m1 (Minor): 印が図形になったのに、印の `id` への矢印が貼り付かず、図形の名前も `shape` のまま
- `lib/pptx/image-labels.ts:29-31`。`register`(`lib/pptx/adapter.ts:45`)は帯の `id` だけを登録する。
- 根拠: `examples/image-backdrop.ts` の `arrow [pot → step]` は `<a:endCxn id="6" idx="2"/>` だけで始点が貼り付かない(`pot` は印)。この PR の前は印が絵の一部だったので問題にならなかったが、今は印が単独で動かせる四角(`name="shape"`)なので、印を動かすと矢印が置き去りになる。選択ウィンドウでも、どの四角がどの印か分からない(ADR 0054 D7 の名前の付け方は帯にしか効いていない)。
- 直し方: 印の `<rect>` に `data-node="<mark id>"` を出し(`svgShapesXml` は `data-node` を `KNOWN` に持つ)、変換後に `ctx.glue` へその図形の id を登録する。少なくとも ADR 0145 に「印の id への矢印は貼り付かない(既知の制限)」と書く。

### m2 (Minor): グループの名前が `labels` 固定で、帯の数え方と DSL の id を持たない
- `lib/pptx/image-labels.ts:31`(`namedAs('labels', '', undefined)`)。
- 根拠: 画像の帯が 2 つあるスライド(`examples/image-annotate.ts`)は、`labels` という名前のグループが 1 つ、もう 1 つは帯ごと 1 枚と、名前から帯が分からない。帯が 2 つとも分けられると `labels` が 2 つ並ぶ。ほかの帯のグループは `bandName`(`lib/pptx/band-fallback.ts:11-15`)で `chart`・`chart 2` と DSL の id を持つ(ADR 0054 D7)。Slides への書き出し(ADR 0122)の部品名も同じ名前を使う。
- 直し方: `namedAs(\`${band.type}-${index} labels\`, '', id)` のように、絵の名前(`image-1`)と帯の id に揃える。

### m3 (Minor): README と ADR D2 の「帯ごと 1 枚に戻るとき」が足りない
- `README.md:1564`、`docs/adr/0145-pptx-image-labels.md` D2。
- 根拠: README は「小窓(`zooms`)や spotlight のある帯」しか挙げないが、実際には `clicks`(`<g>`)、ぼかしの `redact`(作り直せないとき)、`crop` で切り取った画像が元より小さくならなかった絵(`<image>` の前の `<clipPath>`)も帯ごと 1 枚になる(上の「結論」で確かめた)。読んだ人は `clicks` を足しただけで文字が編集できなくなる理由が分からない。
- 直し方: README に「`clicks`・`crop`(切り取れなかったとき)・ぼかしの `redact`」を足す。ADR D2 の 2 つ目の箇条に `crop` の `<clipPath>` を例として書く。

### m4 (Minor): テストが ADR の確かめ方と D2 の約束の一部しか固定していない
- `test/pptx.test.ts:609-639`。
- 足りないもの:
  - 帯の `id` があるとき、見えない四角が登録され(`ctx.glue`)、帯への矢印が `stCxn`/`endCxn` でそれに貼り付くこと(テストは `id: 'pic'` を書くが何も確かめない)。
  - D2 の「帯ごと画像になる帯で、ほかの図形の番号は変わらない」: `zooms` か `clicks` のある画像の帯の後ろにある帯の `cNvPr` の id が、main と同じであること(`() => 0` の試しを `ctx.next` に変える変異で落ちるテスト)。
  - `zooms`・`clicks`・`crop`(`<clipPath>`)の帯が帯ごと 1 枚になること(`splitAtPicture` だけでなく `planSlide` で)。
  - M1・M2 の再現。
- 直し方: 上の 4 つを `planSlide` で足す。

### m5 (Minor): デッキの「小さい文字」の警告が、画像の上の文字も数えるようになる
- `lib/pptx/deck.ts:69-72`(`minTextPt`)と `lib/deck-layout.ts:667-681`(`smallTextWarning`)。`lib/present/render-deck.ts:120-122` も同じ。
- 根拠: 今まで画像の帯の文字は絵の中だったので `<a:rPr sz>` に出ず、デッキの警告の対象外だった。今は板の文字・番号のバッジ(14px)が数えられる。縮めて置かれる図では、画像の帯を足しただけの既存のデッキに `figure text is ~…px on the slide` の警告が新しく出うる。直すべき文字が増えたとも言えるので誤りではないが、ADR 0145 に書いていない振る舞いの変化。
- 直し方: ADR 0145 に「デッキの小さい文字の判定に、画像の上の文字も入る」と 1 行書く(あわせて、14px の板が `MIN_FIGURE_TEXT_PX` = 14 に掛かる縮尺でどうなるか、1 例を `test/deck-figure-text-size.test.ts` に足す)。

### n1 (Nit): 「重ねるものが無い」の判定が、空文字が偽であることに頼っている
- `lib/pptx/image-labels.ts:28`(`!o.shapes(split.over, …)`)。
- `svgShapesXml` が `''` を返す(何も無い)ときも `null`(読めない)ときも同じく戻るのは正しいが、コメントは「読めないとき」しか言わない。`=== null` に直されると、ラベルの無い絵に空のグループが出る。`// '' (nothing over the picture) falls back too` のように 1 行書く。

### n2 (Nit): 帯ごと 1 枚に戻る画像の帯は、SVG を 2 回作る
- `lib/pptx/image-labels.ts:25`(`o.picture`)のあと、戻ると `lib/pptx/bands.ts:39` の `drawBandFallback` が `bandPicture` をもう一度呼ぶ。分けられる帯でも `svgShapesXml` を 2 回回す。画像の data URI は大きいので、`emitSvg` の文字列も大きい。`imagePptx` で作った `{picture, rect}` を戻り値で渡せる形にするか、少なくとも既知のコストとしてコメントに書く。

## 数

- Blocker: 0
- Major: 2(M1 作り直せない `redact` の覆いが消せる図形になる、M2 引き出し線が角で接続点に貼り付き、開く・動かすと飛ぶ)
- Minor: 5(m1〜m5)
- Nit: 2(n1・n2)
