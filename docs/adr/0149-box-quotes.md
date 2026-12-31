# ADR 0149: 箱の本文の下に、人の声を小さな吹き出しで並べる(`box({quotes})`)

- 状態: 一部実装済み (U1)(決定は 2026-12-31。オーナーが「オーナーに決めてほしいこと」の 1〜7 をすべて推奨どおりに決定。決定 4 は (a) なので、U1 の「row で引き伸ばされた声の箱で `layout-unused-space` が出ない」はそのまま成り立つ)
- レビュー: Opus 1 回目(`0149-opus-review-round1.md`。Blocker 0・Major 3・Minor 6・nit 2)、2 回目(`0149-opus-review-round2.md`。Blocker 0・Major 1・Minor 4・nit 2)。下の「レビューで直したこと」
- 日付: 2026-12-29
- 基点: `origin/main`(15fcc34b。ADR 0144 U3 の PR #755 のマージの後)
- 関連: `lib/dsl/box.ts`(`box`・`BOX_KEYS`)、`lib/types/text-bands.ts`(`BoxStyleOpts`・`BoxOpts`・`BoxBand`)、`lib/layout-box-like.ts`(`layoutBoxLike`・`fitContentWidth`)、
  `lib/layout-util.ts`(`fitStamp`・`stampLineH`・`STAMP_GAP`)、`lib/emit-box.ts`(`renderBox`)、`lib/emit-box-frame.ts`(`stampGeometry`・`renderStamp`)、
  `lib/inventory-boxes.ts`(`boxItems`)、`lib/bands/box.ts`(`boxDefinition`)、`lib/html-box-band.ts`(`accepts`)、`lib/pptx/box-band.ts`(`boxPptx`)、
  `lib/pptx/svg-path.ts`(`svgPathSteps`)、`lib/shapes/balloon.ts`(`balloonOutline`・`officeAdj`)、`lib/term-rules.ts`(`TEXT_KEYS`)、`lib/deck-rules.ts`(`specTexts`)、
  `lib/layout-metrics.ts`(`unusedSpace`・`judgeBox`・`textBottom`)、`lib/pptx/prims.ts`(`geomShapeXml`・`outlineGeomXml`)、`lib/types/inventory.ts`、
  `lib/spec-parts/board-definition.ts`(`FIELDS.box`)、ADR 0077・0078(`balloon()`)、ADR 0120(枠の中の文字)、ADR 0144(`textScale`・`fit: 'content'`)
- 例の文はこの ADR のための中立な作り話(「段 1」「声の例 1」)

## 背景

文書の図を作る利用者から、段ごとの箱の本文の下に、その段にいる人の声(短い一言)を小さな吹き出しで添えたい、という依頼があった。
書きたい形は `box({title: '段 1', body: '…', quotes: ['声の例 1', '声の例 2']})`。あわせて、今ある書き方で近いことができるなら知りたい、とのこと。

### 今あるもの(コードで確かめた)

| 部品 | 場所 | 依頼との関係 |
| --- | --- | --- |
| `box({lines})` / `box({note})` | `lib/types/text-bands.ts` の `BoxLineIn`(行ごとに `role`・`tone`・`bold`)、`lib/layout-text.ts` の `textRuns` | **今すぐ使える代わり**。`lines: [{text: '「声の例 1」', tone: 'muted'}]` で、声を「」付きの行として本文の下に書ける。吹き出しの形は無く、本文との区別は「」と色だけ |
| `callout(target, {text, side})` | `lib/dsl/callout.ts`、`lib/layout-connect.ts` の `resolveAnnotation` | 箱の**外**に、引き出し線と 1 行の札を置く注釈。札は 1 行(`CalloutOpts.text` の注)。同じ箱に声を 2 つ以上付けると、置き場所を `side` で分けるしかない |
| `balloon()`(ADR 0077・0078。状態は承認) | 実装済みは 0077 の U1 だけ: `lib/shapes/balloon.ts` の `balloonOutline`(角丸・四角・楕円・雲の輪郭としっぽ)、`officeAdj`、`cloudTextRect`。使っているのは `lib/comic/balloon-path.ts` | 部品の `balloon()` そのもの(0077 の U2 以降、0078 の U0b 以降)は**まだ無い**。輪郭の関数はこの ADR が使う |
| `balloon({place: 'flow'})`(ADR 0077 D2。承認、未実装) | 0077 D2: `BoxBand` に内部の欄 `balloon` を足した箱。`balloon()` だけが設定し、`BOX_KEYS` には**入れない**。`row`・grid・areas・`board` の子になり、`to: 'id.side'` でしっぽを目標の箱に向ける。PPTX は絵(`rectPicture`。0077 D2)。ネイティブの図形(`wedge*`)は後の ADR に送られ、0077 D7 は材料だけ | 作れば、`group([box({title: '段 1'}), row([balloon({place: 'flow', title: '声の例 1', to: '…'}), …])])` で依頼に近い形が書ける。比べた結果はオーナーの決定 2 |
| `comic()` / `speechBubble()` | `lib/comic/` | マンガのコマの中のふきだし。箱の中には置けない |
| `chat()` | `lib/chat/emit.ts` の `bubblePath` | チャット画面の帯。台詞の吹き出しは帯の中だけ |
| 箱の `stamp` | `layoutBoxLike`(`fitStamp` で幅と折り返しを決め、本文の下に `fit.h + STAMP_GAP` の帯を取る)、`stampGeometry`(枠の下端から位置を出す)、`renderStamp`、`inventory-boxes.ts` の `badge`、`lib/pptx/box-decoration.ts` の `stampBadge` | 「箱の本文の下に帯を取り、小さな札を置く」仕組みがすでにある。声の吹き出しはこれに倣う |

つまり、声を「箱の中の別の行」として書くことは今でもできる。足りないのは、本文と声を形で分ける吹き出しである。

### 試し(spike。リポジトリの外で、`lib/font-metrics.ts` の `textBox` と `fitStamp` の折り返しを使って測った)

字の幅: 14px で 6 字 84px、11 字 154px、16 字 224px、25 字 350px。18px で 108・198・288・450px。
吹き出しの幅を「文字 + 左右 10px を 4 の倍数に切り上げ」とすると、1 行に並ぶ数は次のとおり(箱の内側の幅 = 箱の幅 − 40。
箱の幅は `renderDiagram` で測った値。`preset: 'ebook'` は `textScale: 1.25` なので声の字は 18px)。

| 箱の幅(内側) | 字 | 6 字 | 11 字 | 16 字 | 25 字 |
| --- | --- | --- | --- | --- | --- |
| 全幅 900(860) | 14px | 7 | 4 | 3 | 2 |
| 2 列 440(400) | 14px | 3 | 2 | 1 | 1 |
| 3 列 288(248) | 14px | 2 | 1 | 1 | 折り返す |
| `preset: 'ebook'` の全幅 600(560) | 18px | 4 | 2 | 1 | 1 |
| `preset: 'ebook'` の 2 列 288(248) | 18px | 1 | 1 | 折り返す | 折り返す |

吹き出しの高さを 行数 × `round(note × 1.4)` + 上下 6px、しっぽ 6px、横の間 8px、行の間 12px、本文との間 4px とすると、
声の帯が足す高さ(4 の倍数に切り上げた後)は:

| 箱の幅 | 字 | 6・7 字 × 2 | 11 字 × 3 | 25 字 × 2 |
| --- | --- | --- | --- | --- |
| 全幅 900 | 14px | 44px(1 行) | 44px(1 行) | 44px(1 行) |
| 2 列 440 | 14px | 44px(1 行) | 88px(2 行) | 88px(2 行) |
| 3 列 288 | 14px | 44px(1 行) | 132px(3 行) | 128px(2 行) |
| `preset: 'ebook'` の全幅 600 | 18px | 52px(1 行) | 104px(2 行) | 104px(2 行) |
| `preset: 'ebook'` の 2 列 288 | 18px | 104px(2 行) | 156px(3 行) | 200px(2 行) |

注: この表は U1 の実装のときに D2 に合わせて直した。直す前の値は、行の間 12px をしっぽの先と上の吹き出しの間として数えていた(D2 は 6px)。
直した値は、各行の上に 12px(しっぽ 6px と上との間 6px)+ その行のいちばん高い吹き出し(4 の倍数に切り上げ。14px で 32px、18px で 40px)。

同じ 11 字 × 3 を `box({lines})` の 3 行で書くと、14px で約 60px で済む。
狭い箱では、吹き出しは 1 行に 1 つになり、箱がかなり高くなる。README に、この表と「狭い箱では声を短く、または `lines` で」を書く。

## 決定

### D1: `box({quotes})`

- `quotes?: readonly string[]`。1 つ以上。空の配列・空白だけの文字列は throw(「声の文を書く。要らないなら `quotes` を外す」)。
  文字はそのままの文字列で、`em.*` の強調は受けない(見送り)。`\n` は改行。数の上限は DSL では設けない(帯が高くなるだけで、壊れない)。
- 文字の欄なので、`title`・`note` と同じく `BoxOpts` と `BoxBand` に足し(`BoxStyleOpts` ではない)、`BOX_KEYS` にも足す(`satisfies` が型と一覧の食い違いを落とす)。`BoxBand` は文字列の配列をそのまま持つ。
- 置けるのは `box()` だけ。`frame: false` の箱(`node()`)には throw(枠が無く、吹き出しがどの箱の声か分からない)。`stat()`・`banner()`・`steps()` の項目・swimlane の箱には足さない。
- ADR 0077 D2 の `balloon` の欄とは別の欄である(あちらは `BOX_KEYS` に入れない内部の欄で、箱そのものを吹き出しにする。こちらは箱の中の飾り)。輪郭の生成は同じ `balloonOutline` を使う。
- **ADR 0077 への注**: `quotes` は `BOX_KEYS` に入るので、0077 の U2 で `balloon()` を作るとき、`balloon()` が受けない欄(0077 D2 の `tag`・`stamp`・`icon`・`step`・`frame` …)に `quotes` を足す。
  理由は `stamp` と同じ(楕円・雲の本体では、声の帯が文字の矩形 `cloudTextRect` の外に出る。吹き出しの中の吹き出しにもなる)。エラーの文は 0077 D2 の受けない欄と同じ形。
  0077 は未実装なので、0077 の文は変えず、この注を 0077 の U2 のタスク仕様に写す。

### D2: レイアウト(声の帯)

- `layoutBoxLike` が、本文(`wrappedRuns`)の下、`stamp` の帯の上に、声の帯を取る。箱の高さ `h` は、今の式に「声の帯の高さ」を足したもの。
- 吹き出し 1 つ: 文字は `roles.note`(14px。`textScale` で大きくなる)。字の色はトーンによらず `PALETTE.text`(D3)。左右の余白 10px、上下 6px。行の送りは `round(note × 1.4)`(`stampLineH` と同じ)。
  幅は「折り返さない文字の幅 + 20」を 4 の倍数に切り上げた値で、箱の内側の幅(`w − 2 × padX`)を越えるときは内側の幅で折り返す。
  折り返しは `fitStamp` と同じ順(`wrapText` で句で切り、1 語が入らなければ `wrapAtoms` で 1 字ずつ)。`fitStamp` そのものは札の寸法(余白 6px・高さ 24px)なので使わない。
- 並べ方: 書いた順に、内側の幅の中を左から右へ流し、入らなければ次の行へ。横の間 8px、行の間 12px。行の中は上そろえ。
  行の高さは、その行のいちばん高い吹き出し + しっぽ 6px。箱の `align` が `center` / `right` なら、各行をその寄せにする。
- 4 の倍数: レイアウトが各吹き出しの帯の中での位置と大きさ(`quoteBoxes`)を 4 の倍数で決め(幅は切り上げ、流しはその幅で数える)、帯の高さも 4 の倍数に切り上げる。
  絶対位置は、描く側と検査が 1 つの関数(`quoteGeometry(band)`。`stampGeometry` の隣)で、帯の基点に `quoteBoxes` を足すだけで求める(描く側では丸めない)。
  帯の基点(本文のすぐ下か、枠の下端に寄せるか)は、オーナーの決定 4 に従う。
- しっぽ: 各吹き出しの上の辺から、左端から 16px の所で、上へ 6px 出る小さなしっぽ。輪郭は `balloonOutline('round', body, [x + 16, y − 6], {radius: 8, halfWidth: 4})` の 1 本の閉じた path
  (レビューの試しで、幅 36〜248・高さ 32〜72 の本体でしっぽは上の辺、付け根は x + 12〜x + 20)。1 行目のしっぽは本文の方を、2 行目より下のしっぽは上の行の吹き出しの方を向く。
  行の間を 12px にして、先と上の吹き出しの間を 6px 空ける(返事に見えないよう、しっぽが上の吹き出しに触れない)。
- `fit: 'content'`(ADR 0144 D3)の幅は、最も広い吹き出し(折り返さない幅 + 20 を 4 の倍数に)+ 左右の `padX` も比べる(`fitContentWidth` に 1 項足す)。

### D3: 描画の 3 経路

- 色: 吹き出しの塗りは `PALETTE.bg`、字は `PALETTE.text`、線は箱のトーンの枠の色(`resolveBoxStyle(...).stroke`、1.5px)。
  箱の本文の字の色はトーンで変わる(`solid`・`solid-danger` は白、`c1`〜`c6` は塗りから選ぶ。`isSolidTone`・`ownsFillText`)が、声の字は箱の本文の色を**使わない**。
  `solid` の箱では、線の色が箱の塗りと同じ色(`#1d5fa8`)になり、白い吹き出しが塗りの上に浮く。暗い配色は、ほかの部品と同じく描いた後の色の置き換えで決まる。
  薄くした箱(`dim`)は線と字を `PALETTE.muted` にする。
- SVG: `renderBox` が、文字の後に、吹き出しごとに輪郭の `path`(`stroke-linejoin="round"`。しっぽの鋭い先がはみ出さないよう、ADR 0077 D3 と同じ)と文字を描く。
- HTML: `lib/html-box-band.ts` の `accepts` に「`quotes` が無い」を足す(`stamp`・`icon`・`tag`・`step` のある箱と同じく、SVG の重ねで描く)。HTML の部品は足さない。
- PPTX: `boxPptx`(`lib/pptx/box-band.ts`)で、
  - 早く返す条件(`tag`・`stamp`・`step`・`icon` が無ければ `main` だけを返す)に `quotes` を足す(足さないと声が落ちる)。
  - 飾り(`extra`)に、吹き出しごとに `geomShapeXml(id, name, rect, outlineGeomXml(svgPathSteps(d).steps, rect), paint, boxTextXml(...))` を足す(`lib/pptx/fill.ts` の `outlineHolder` と同じ使い方)。
    `rect` はしっぽの 6px を含む外接矩形。
  - 字の大きさは `roles.note`(SVG と同じ。`stampBadge` の `badgeSize` の 12px には倣わない)。行はレイアウトの行のままで、PowerPoint に折り返させない(`wrap="none"`)。
  - 直線の点は SVG と同じで、角の弧は `svgPathSteps` が 3 次ベジェ曲線に直す(同じ形になる)。プリセットの `wedgeRoundRectCallout` にするかは、オーナーの決定 5。
- U1 のテストで、3 経路の吹き出しの数・位置・文字・字の大きさが同じことを確かめる。

### D4: 検査

- 重なり: 吹き出しどうし、吹き出しと本文・`stamp` が重ならないことは、レイアウトの作りで保証する(今の検査に inventory の `badge` と `text` を読むものは無く、
  箱の重なりは `verify.rects = ownRect` で箱 1 つの矩形を見るだけ)。U1 で、`quoteGeometry` の矩形どうし、本文の行、`stampGeometry` との交わりを直接比べる。
- inventory: `boxItems` が、吹き出しごとに `{kind: 'badge', what: 'quote', rect}`(`lib/types/inventory.ts` の `what` の型に `'quote'` を足す)と、
  `framed-text`(ADR 0120 D5)を出す。`framed-text` の `frame` は、吹き出しの本体(しっぽを含まない)から線の太さの半分(0.75px)を引いた矩形で、4 辺とも `ruled`
  (箱の `framedBoxText` が `BOX_STROKE_HALF` を引くのと同じ。しっぽを含む外接矩形を渡すと、字が上の線を越えても見逃す)。`framed-text` の検査が、描いた字が吹き出しの中に収まるかを見る。
- 空きの検査 `layout-unused-space`: 今の `judgeBox`(`lib/layout-metrics.ts`)は、枠の下端から本文の最後の行(`textBottom`)までを空きと数え、`stamp` の帯だけを差し引く。
  このままでは、題名と本文 1 行の箱に声を 1 行足しただけで「下に 61px(49%)の空き」が出る(レビューの試し)。直す:
  - 声のある箱の中身の下端は、帯の置き場所によらず、声の帯の下端(`quoteGeometry` の帯の下端)とする。`judgeBox` が渡す `contentBottom` を 1 つ広げるだけの変更になる。
  - 帯を枠の下端に寄せた(決定 4 の (a))ときの本文と帯の間は、`stamp` と同じく空きに数えない。`stamp` の箱は、本文と札の間がどれだけ空いても出ない
    (`judge` の `free = 枠の下端 − max(本文の下端, 枠の下端 − STAMP_STRIP)`。`test/layout-metrics.test.ts` の「a stamp strip under the content is not free room」が固定している)。
    下に寄せるのは、並べた段の声の高さをそろえるための作者の選択で、`group({valign: 'top'})` の空きを数えないのと同じ扱い(#746)。
- 入らない 1 語: 吹き出しに 1 字も入らないときは、`stamp-too-wide` と同じ作りの `quote-too-wide`(問題)。`boxDefinition.verify.check` に足す。
  `stamp-too-wide` と同じく `lib/rules.ts` の警告の表には載らない問題なので、README の box の節の `quotes` の項の中で、`stamp` の項が `stamp-too-wide` を説明しているのと同じ書き方で説明する。
  起きるのは内側の幅が 1 字 + 20px(14px で 34px)より狭いときだけで、`canvas()` の最小の領域の箱でも内側は 56px ある。U1 は `padX` を大きくした狭い箱で作る。
- 字の測り方: `boxDefinition.measure` に、`stamp` と同じく、声の文字列全体と 1 字ずつの原子の両方を足す(1 字ずつ折るときの幅のため)。
- 字の大きさ: `boxDefinition.textSizes`(`ownRunSizes`)に声の字を足す(`doc-small-text`・`slide-min-text` が見る)。
- 字のコントラスト: 声の字は、トーンによらず `PALETTE.bg` の上の `PALETTE.text`(D3)なので、検査は要らない。`boxLikeContrastProblems` には入れない。
  吹き出しの線の色は箱の枠と同じなので、`a11y-nontext-contrast` も今のまま。
- 言葉の揺れ: `lib/term-rules.ts` の `TEXT_KEYS` に `quotes` を足す(図の `term-variant`。`locatedTexts` は配列の中も同じ欄名で読むので、足すだけで拾う)。
  デッキの `deck-term-variant`(D30)も声を見る(`specTexts` からは外さない)。デッキの図に声を書けるのは JSON の `board` に入る U2 からなので、デッキの 2 つの検査の変更とテストは U2。
- 2 文の検査: 人の声は 2 文になりうるので、デッキの `text-two-sentences`(D9)は声を見ない。`specTexts` では外さず、D9 の呼び出し(`lib/deck-rules.ts` の `figureTexts` を回す所)で、
  `at` が `.quotes[` を含むものだけを外す(マンガの吹き出しを外しているのと同じ考え)。

### D5: JSON spec・文書・例

- JSON spec の `board` の箱(`FIELDS.box`)に `quotes` を足す(文字列の配列。schema は 1〜6 個、1 つ 60 字まで)。schema を作り直す。
- README の box の節に、書き方、上の 2 つの表(ebook の行を含む)、`lines` で書く代わりを書く。`skills/svg-diagram/SKILL.md` の box の行にも足す。
- `examples/box-quotes.ts` を足し、golden を作る。既存の図は変わらない(`quotes` を書かない箱は今のまま)。

## 実装の順

- U1: D1〜D4(DSL・レイアウト・SVG・HTML・PPTX・検査)。テストで見ること:
  - 声 1 つ・3 つの箱で、帯の高さが D2 の式どおり(4 の倍数)。`quoteGeometry` の矩形どうし、本文の行、`stampGeometry` が交わらない(本文 → 声の帯 → `stamp` の順)。
  - 流し: 全幅の箱で 11 字 × 3 が 1 行、3 列の row の箱で 3 行。行の中が上そろえ。`align: 'center'` で各行が中央に寄る。吹き出しの位置と幅が 4 の倍数。
  - 内側より広い声が折り返し、吹き出しが内側の幅になる。`padX` を大きくした狭い箱で `quote-too-wide`。
  - しっぽの先が吹き出しの上 6px、左端から 16px。輪郭が閉じた 1 本の path。2 行目のしっぽの先と上の吹き出しの間が 6px。
  - 字の色: `plain`・`solid`・`c5`・`c6` の箱で、声の字が `PALETTE.text`(明暗の両方)。`dim` で `muted`。
  - `layout-unused-space`: 題名と本文 1 行に声 1 行の箱で出ない。row で 200px に引き伸ばされた声の箱(帯はオーナーの決めた位置)で出ない。同じ箱から `quotes` を外すと出る。
  - inventory: `boxItems` が吹き出しごとに `badge`(`what: 'quote'`)と `framed-text` を出す。`framed-text` の `frame` が本体から 0.75px 内側。字を 1 つ吹き出しの外にずらす変異で `text-crosses-rule` が出る。
  - `textSizes` が声の字の大きさ(`roles.note`)を返す。
  - `fit: 'content'` の箱の幅が、最も広い吹き出しを含む。
  - `quotes: []`・空白だけの声・`node()` で throw。
  - SVG・HTML・PPTX で吹き出しの数・位置・文字・字の大きさが同じ。HTML の箱が SVG の重ねに回る。PPTX で、ほかの飾りの無い箱でも声が出る。
  - 図の `term-variant` が声の文の揺れを拾う。`textScale: 1.25` で吹き出しの字が 18px。
  - 既存の golden が変わらない。
- U2: D5(JSON の `board`・schema・README・例・golden)と、デッキの検査(D4 の D9・D30)。テストで見ること: JSON の `board` の箱の `quotes` が描ける、schema の上限、
  デッキの図の声の揺れを `deck-term-variant` が拾う、`text-two-sentences` は `.quotes[` を見ない(同じ箱の `body` の 2 文は今どおり出る)。

## 見送ったこと

- 声の話し手(名前・顔)を付けること: 依頼は声だけ。要るなら `quotes` の項目を `{text, who}` に広げる。
- 声の文の強調(`em.*`)と、声ごとの `reveal`: 依頼に無い。
- 吹き出しの形を選ぶ(雲・楕円): `balloonOutline` は持っているが、依頼は小さな吹き出し 1 種。
- 箱の外に浮かべる吹き出し: それは ADR 0078 の `balloon({place: 'overlay'})` の仕事。
- `group` の声: 依頼は箱だけ。

## オーナーに決めてほしいこと

1. **名前** — 案: (a) `quotes`、(b) `voices`、(c) `says`。推奨: (a) `quotes`。依頼の書き方のままで、「引用した声」の意味が英語で通じる。
2. **作り方と置き場所** — 案: (a) 箱の枠の中、本文の下に声の帯を取る(D2)、(b) 箱の枠の外、枠の下端にぶら下げる、
   (c) `quotes` は作らず、ADR 0077 の U2(`balloon({place: 'flow'})`)を先に作り、`group([box(...), row([balloon(...), …])])` と並べる。
   推奨: (a)。
   - (b) は箱の外に場所を取るので、row・grid・areas の間隔と、縦の矢印のラベルの間隔(`lib/layout-connect-gaps.ts`)をすべて直す必要がある。
   - (c) の利点: 承認済みの設計で、吹き出しの作りが 1 つで済む。`to` で、しっぽが本文の箱のどこを指すかを書ける。
     (c) の欠点: `row` は折り返さないので、3 つ以上の声は列が狭くなる(3 列 288 の箱の内側に 11 字 × 3 は入らない)。1 つの箱に収まらず、段ごとに `group` が要る。
     0077 の U2 は、`balloon` の欄を知るべき場所(`renderBoxRect`、PPTX の絵 `rectPicture`、`board` ほか)を全部直す仕事で、この ADR の U1 より大きい。
   - (a) を選ぶときは、吹き出しの作りを 0077 にそろえる所と分ける所を、次のとおりにする: 輪郭は同じ `balloonOutline`(0077 D6)、線の太さは箱の枠より細い 1.5px(箱の中の飾りなので)、
     PPTX は決定 5 で決める。
3. **並べ方** — 案: (a) 左から流して折り返す(D2)、(b) 1 行に 1 つ、縦に積む。推奨: (a)。全幅の箱で 11 字 × 3 は (a) で 1 行(44px)、(b) で 3 行(144px)。
   3 列の箱ではどちらも 1 行に 1 つになり、同じ高さになる。
4. **row で箱が引き伸ばされたときの帯の位置** — 案: (a) 枠の下端に寄せる(`stamp` と同じ。並んだ箱の声の行が横にそろう)、(b) 本文のすぐ下(読む順のまま。下に余白が残る)。
   推奨: (a)。`stampGeometry` と同じく、描く側が枠の下端から位置を出す作りで、並べた段どうしで声の高さがそろう。
   ただし (a) では、本文と声の帯の間が空き、1 行目のしっぽはその空いた所を指す。`layout-unused-space` は、`stamp` と同じく、その間を空きに数えない(D4)。
5. **PPTX の吹き出しの形** — 案: (a) SVG と同じ形のフリーフォーム(D3)、(b) プリセットの `wedgeRoundRectCallout`(黄色いハンドルでしっぽを動かせる)。
   推奨: (a)。(b) は付け根が Office の固定(辺の 1/4 の幅。ADR 0077 D7)で、幅 176px の吹き出しなら付け根が約 44px と太くなり、SVG の小さなしっぽと形が変わる。
   (b) にするなら、SVG も `base: 'office'` で描いて形を合わせる。
   (a) は `quotes` の吹き出しだけの決定で、ADR 0077 の PPTX は変えない(0077 は `balloon()` の PPTX を絵とし、ネイティブの図形は後の ADR に送った。D7 は材料だけ)。
   後で 0077 の PPTX の ADR を書くとき、この ADR のフリーフォームの道を案の 1 つとして比べる。
6. **しっぽ** — 案: (a) 上へ 6px の小さなしっぽ(D2)、(b) しっぽ無し(角丸の札だけ。区別は形と「」に頼る)。推奨: (a)。吹き出しと分かる手がかりがしっぽで、`stamp` や `tag` の札と見分けられる。
7. **JSON spec に入れる時期** — 案: (a) U2 で `board` の箱に入れる(D5)、(b) DSL だけにして後で。推奨: (a)。中身(文字)の欄で、配置の細かい指定ではなく、MCP で図を書く人にも要る。

## レビューで直したこと

| 指摘 | 直したこと |
| --- | --- |
| M1 | D2・D3: 声の字の色をトーンによらず `PALETTE.text`(`dim` は `muted`)に固定した。`solid` の線の色を書いた。D4: 検査が要らない理由を「`PALETTE.text` と `PALETTE.bg` の組」に変えた。U1 に `solid`・`c5`・`c6` の字の色 |
| M2 | D4: `judgeBox` が声の帯を中身として数える。U1 に場合を足した(2 回目 M1 で数え方を直した) |
| M3 | 背景に ADR 0077 D2 の `balloon({place: 'flow'})` の行を足した。D1 で欄の違いを書いた。決定 2 に (c) を足し、比べる材料と、(a) のときに 0077 とそろえる所を書いた。決定 5 に 0077 D7 との食い違いと寄せ方を書いた |
| m1 | D4: 重ならないことはレイアウトで保証し、U1 で矩形を直接比べる。inventory の `what` に `'quote'` を足し、`framed-text` の検査が見る |
| m2 | D4: `specTexts` では外さず、D9 の呼び出しで `.quotes[` だけを外す。`deck-term-variant` は声も見る |
| m3 | 試しの表: 2 列を 440(内側 400)、ebook を 18px で数え直し、ebook の 2 列の行を足した。高さを行の間 12px・4 の倍数の後の値に直した。決定 3・5 の数も直した |
| m4 | D3: PPTX の早く返す条件、`geomShapeXml` + `outlineGeomXml`、しっぽを含む外接矩形、字は `roles.note`、`wrap="none"` を書いた。U1 に字の大きさ |
| m5 | D2: `quoteBoxes` を 4 の倍数で決め、描く側では丸めない。行の中は上そろえ。行の間を 12px にして、2 行目のしっぽの先を上の吹き出しから 6px 離した |
| m6 | D4: `measure` に全体と 1 字ずつの原子を足す。`quote-too-wide` は `stamp-too-wide` と同じく `lib/rules.ts` に載らない問題なので、README に足す(コードで確かめた)。U1 は `padX` の大きい狭い箱で |
| n1 | D3: 「同じ点」を「直線の点は同じ、角は 3 次ベジェ」に直した |
| n2 | D2: `fitStamp` そのものではなく、同じ折り返しの順(`wrapText` → `wrapAtoms`)を使う |
| 2 回目 M1 | D4・決定 4・U1: 中身の下端は帯の置き場所によらず声の帯の下端。下に寄せたときの本文と帯の間は、`stamp` と同じく空きに数えない(`test/layout-metrics.test.ts` の「a stamp strip under the content is not free room」)。U1 は 3 つの場合 |
| 2 回目 m1 | D4・U1・U2: デッキの検査(D9・D30)の変更とテストを U2 に移した。U1 は図の `term-variant` だけ |
| 2 回目 m2 | D4: `framed-text` の `frame` を、しっぽを含まない本体から 0.75px 内側、4 辺 `ruled` と決めた。U1 に inventory(`badge`・`framed-text`・変異で `text-crosses-rule`)と `textSizes` |
| 2 回目 m3 | 背景・決定 5: 0077 は PPTX を絵とし、ネイティブは後の ADR(D7 は材料だけ)と読み直した。決定 5 は (a) のままで `quotes` だけの決定とし、0077 の PPTX は変えない |
| 2 回目 m4 | D1: 0077 の `balloon()` が受けない欄に `quotes` を足す注を書いた(0077 の文は変えず、0077 U2 のタスク仕様に写す) |
| 2 回目 n1 | D3: しっぽの線を `stroke-linejoin="round"` |
| 2 回目 n2 | D4: `quote-too-wide` は README の `quotes` の項の中で説明する |
