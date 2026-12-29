# ADR 0147: 箱の本文の下に、人の声を小さな吹き出しで並べる(`box({quotes})`)

- 状態: 提案
- 日付: 2026-12-29
- 基点: `origin/main`(15fcc34b。ADR 0144 U3 の PR #755 のマージの後)
- 関連: `lib/dsl/box.ts`(`box`・`BOX_KEYS`)、`lib/types/text-bands.ts`(`BoxStyleOpts`・`BoxOpts`・`BoxBand`)、`lib/layout-box-like.ts`(`layoutBoxLike`・`fitContentWidth`)、
  `lib/layout-util.ts`(`fitStamp`・`stampLineH`・`STAMP_GAP`)、`lib/emit-box.ts`(`renderBox`)、`lib/emit-box-frame.ts`(`stampGeometry`・`renderStamp`)、
  `lib/inventory-boxes.ts`(`boxItems`)、`lib/bands/box.ts`(`boxDefinition`)、`lib/html-box-band.ts`(`accepts`)、`lib/pptx/box-band.ts`(`boxPptx`)、
  `lib/pptx/svg-path.ts`(`svgPathSteps`)、`lib/shapes/balloon.ts`(`balloonOutline`・`officeAdj`)、`lib/term-rules.ts`(`TEXT_KEYS`)、`lib/deck-rules.ts`(`specTexts`)、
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
| `comic()` / `speechBubble()` | `lib/comic/` | マンガのコマの中のふきだし。箱の中には置けない |
| `chat()` | `lib/chat/emit.ts` の `bubblePath` | チャット画面の帯。台詞の吹き出しは帯の中だけ |
| 箱の `stamp` | `layoutBoxLike`(`fitStamp` で幅と折り返しを決め、本文の下に `fit.h + STAMP_GAP` の帯を取る)、`stampGeometry`(枠の下端から位置を出す)、`renderStamp`、`inventory-boxes.ts` の `badge`、`lib/pptx/box-decoration.ts` の `stampBadge` | 「箱の本文の下に帯を取り、小さな札を置く」仕組みがすでにある。声の吹き出しはこれに倣う |

つまり、声を「箱の中の別の行」として書くことは今でもできる。足りないのは、本文と声を形で分ける吹き出しである。

### 試し(spike。リポジトリの外で、`lib/font-metrics.ts` の `textBox` と `fitStamp` を使って測った)

14px(`roles.note`)の幅: 6 字 84px、11 字 154px、16 字 224px、25 字 350px。吹き出しの幅を文字 + 左右 10px とすると、1 行に並ぶ数は次のとおり
(箱の内側の幅 = 箱の幅 − 40)。

| 箱の幅(内側) | 6 字 | 11 字 | 16 字 | 25 字 |
| --- | --- | --- | --- | --- |
| 全幅 900(860) | 7 | 4 | 3 | 2 |
| 2 列 436(396) | 3 | 2 | 1 | 1 |
| 3 列 288(248) | 2 | 1 | 1 | 折り返す |
| `preset: 'ebook'` の全幅 600(560) | 5 | 3 | 2 | 1 |

吹き出しの高さを 行数 × `round(note × 1.4)` + 上下 6px、しっぽ 6px、行の間 8px、本文との間 4px とすると、声の帯が足す高さ(4 の倍数に切り上げる前)は:

| 箱の幅 | 6・7 字 × 2 | 11 字 × 3 | 25 字 × 2 |
| --- | --- | --- | --- |
| 全幅 900 | 42px(1 行) | 42px(1 行) | 42px(1 行) |
| 2 列 436 | 42px(1 行) | 88px(2 行) | 88px(2 行) |
| 3 列 288 | 42px(1 行) | 134px(3 行) | 128px(2 行) |

`textScale: 1.25`(18px)では、3 列 288 の 11 字 × 3 が 149px、25 字 × 2 が 198px になる。同じ 11 字 × 3 を `box({lines})` の 3 行で書くと約 60px で済む。
狭い箱では、吹き出しは 1 行に 1 つになり、箱がかなり高くなる。README に「狭い箱では声を短く、または `lines` で」と書く。

## 決定

### D1: `box({quotes})`

- `quotes?: readonly string[]`。1 つ以上。空の配列・空白だけの文字列は throw(「声の文を書く。要らないなら `quotes` を外す」)。
  文字はそのままの文字列で、`em.*` の強調は受けない(見送り)。`\n` は改行。数の上限は DSL では設けない(帯が高くなるだけで、壊れない)。
- 文字の欄なので、`title`・`note` と同じく `BoxOpts` と `BoxBand` に足し(`BoxStyleOpts` ではない)、`BOX_KEYS` にも足す(`satisfies` が型と一覧の食い違いを落とす)。`BoxBand` は文字列の配列をそのまま持つ。
- 置けるのは `box()` だけ。`frame: false` の箱(`node()`)には throw(枠が無く、吹き出しがどの箱の声か分からない)。`stat()`・`banner()`・`steps()` の項目・swimlane の箱には足さない。

### D2: レイアウト(声の帯)

- `layoutBoxLike` が、本文(`wrappedRuns`)の下、`stamp` の帯の上に、声の帯を取る。箱の高さ `h` は、今の式に「声の帯の高さ」を足したもの。
- 吹き出し 1 つ: 文字は `roles.note`(14px。`textScale` で大きくなる)、本文の色。左右の余白 10px、上下 6px。行の送りは `round(note × 1.4)`(`stampLineH` と同じ)。
  幅は「折り返さない文字の幅 + 20」で、箱の内側の幅(`w − 2 × padX`)を越えるときは内側の幅で折り返す。折り返しは `fitStamp` と同じ(句で切り、1 語が入らなければ 1 字ずつ)。
- 並べ方: 書いた順に、内側の幅の中を左から右へ流し、入らなければ次の行へ(間 8px)。行の高さは、その行のいちばん高い吹き出し + しっぽ 6px。
  箱の `align` が `center` / `right` なら、各行をその寄せにする。帯の高さは 4 の倍数に切り上げる。
- しっぽ: 各吹き出しの上の辺から、左端から 16px の所で、上へ 6px 出る小さなしっぽ(本文の方を向く)。輪郭は `balloonOutline('round', body, tip, {radius, halfWidth: 4})` の 1 本の閉じた path(角の丸み 8)。
- 位置の決め方は `stamp` に倣う: レイアウトは各吹き出しの「帯の中での位置と大きさ」(`quoteBoxes`)と帯の高さを持ち、絶対位置は描く側と検査が
  1 つの関数(`quoteGeometry(band)`。`stampGeometry` の隣)で求める。row で箱が引き伸ばされたときの帯の位置は、オーナーの決定(下の 4)に従う。
- `fit: 'content'`(ADR 0144 D3)の幅は、最も広い吹き出し(折り返さない幅 + 20)+ 左右の `padX` も比べる(`fitContentWidth` に 1 項足す)。

### D3: 描画の 3 経路

- SVG: `renderBox` が、文字の後に、吹き出しごとに輪郭の `path`(塗り `PALETTE.bg`、線は箱のトーンの枠の色 `resolveBoxStyle(...).stroke`、1.5px)と文字を描く。
  暗い配色は、ほかの部品と同じく描いた後の色の置き換えで決まる。薄くした箱(`dim`)は線と文字を `muted` にする。
- HTML: `lib/html-box-band.ts` の `accepts` に「`quotes` が無い」を足す(`stamp`・`icon`・`tag`・`step` のある箱と同じく、SVG の重ねで描く)。HTML の部品は足さない。
- PPTX: `boxPptx` の飾り(`extra`)に、吹き出しごとに、同じ `d` を `svgPathSteps` で変えたフリーフォームと、その中の文字を足す。輪郭は SVG と同じ点になる。
  プリセットの `wedgeRoundRectCallout` にするかは、オーナーの決定(下の 5)。
- U1 のテストで、3 経路の吹き出しの数・位置・文字が同じことを確かめる。

### D4: 検査

- 重なりとはみ出し: `boxItems` が、吹き出しごとに `{kind: 'badge', what: 'quote', rect}`、文字の `text` の項目、吹き出しの枠を `frame` にした `framed-text`(ADR 0120 D5)を出す。
  今の重なりの検査と、枠の中の文字の検査がそのまま見る。
- 入らない 1 語: 1 字も入らない吹き出しは、`stamp-too-wide` と同じ作りの `quote-too-wide`(問題)。`boxDefinition.verify.check` に足す。
- 文字のコントラスト: 吹き出しの文字は `PALETTE.bg` の上の本文の色なので、`boxLikeContrastProblems` で箱の塗りに対して見る対象には入れない(背景は吹き出しの塗り)。
  吹き出しの線の色は箱の枠と同じなので、`a11y-nontext-contrast` も今のまま。
- 文字の大きさ: `boxDefinition.textSizes`(`ownRunSizes`)と `measure` に吹き出しの文字を足す(`doc-small-text`・`slide-min-text` が見る)。
- 言葉の揺れ: `lib/term-rules.ts` の `TEXT_KEYS` に `quotes` を足す(`term-variant` が声の文も見る)。
- 2 文の検査: 人の声は 2 文になりうるので、デッキの `text-two-sentences` は声を見ない(マンガの吹き出しを外しているのと同じ。`specTexts` で `quotes` を外す)。

### D5: JSON spec・文書・例

- JSON spec の `board` の箱(`FIELDS.box`)に `quotes` を足す(文字列の配列。schema は 1〜6 個、1 つ 60 字まで)。schema を作り直す。
- README の box の節に、書き方、狭い箱での高さ(上の表)、`lines` で書く代わりを書く。`skills/svg-diagram/SKILL.md` の box の行にも足す。
- `examples/box-quotes.ts` を足し、golden を作る。既存の図は変わらない(`quotes` を書かない箱は今のまま)。

## 実装の順

- U1: D1〜D4(DSL・レイアウト・SVG・HTML・PPTX・検査)。テストで見ること:
  - 声 1 つ・3 つの箱で、帯の高さが D2 の式どおり(4 の倍数)。本文 → 声の帯 → `stamp` の順で、重ならない。
  - 流し: 全幅の箱で 11 字 × 3 が 1 行、3 列の row の箱で 3 行。`align: 'center'` で各行が中央に寄る。
  - 内側より広い声が折り返し、吹き出しが内側の幅になる。1 字も入らない幅で `quote-too-wide`。
  - しっぽの先が吹き出しの上 6px、左端から 16px。輪郭が閉じた 1 本の path。
  - row で引き伸ばされた箱(隣の箱の本文が長い)で、声の帯がオーナーの決めた位置にある。
  - `fit: 'content'` の箱の幅が、最も広い吹き出しを含む。
  - `quotes: []`・空白だけの声・`node()` で throw。
  - SVG・HTML・PPTX で吹き出しの数・位置・文字が同じ。HTML の箱が SVG の重ねに回る。暗い配色・`dim`。
  - `term-variant` が声の文の揺れを拾う。`text-two-sentences` は声を見ない。`textScale: 1.25` で吹き出しの文字が 18px。
  - 既存の golden が変わらない。
- U2: D5(JSON の `board`・schema・README・例・golden)。

## 見送ったこと

- 声の話し手(名前・顔)を付けること: 依頼は声だけ。要るなら `quotes` の項目を `{text, who}` に広げる。
- 声の文の強調(`em.*`)と、声ごとの `reveal`: 依頼に無い。
- 吹き出しの形を選ぶ(雲・楕円): `balloonOutline` は持っているが、依頼は小さな吹き出し 1 種。
- 箱の外に浮かべる吹き出し: それは ADR 0078 の `balloon({place: 'overlay'})` の仕事。
- `group` の声: 依頼は箱だけ。

## オーナーに決めてほしいこと

1. **名前** — 案: (a) `quotes`、(b) `voices`、(c) `says`。推奨: (a) `quotes`。依頼の書き方のままで、「引用した声」の意味が英語で通じる。
2. **置き場所** — 案: (a) 箱の枠の中、本文の下(D2)、(b) 箱の枠の外、枠の下端にぶら下げる。推奨: (a)。(b) は箱の外に場所を取るので、
   row・grid・areas の間隔と、縦の矢印のラベルの間隔(`lib/layout-connect-gaps.ts`)をすべて直す必要がある。(a) は箱の高さが増えるだけで、今の配置の仕組みに乗る。
3. **並べ方** — 案: (a) 左から流して折り返す(D2)、(b) 1 行に 1 つ、縦に積む。推奨: (a)。全幅の箱で 11 字 × 3 は (a) で 1 行(42px)、(b) で 3 行(134px)。
   3 列の箱ではどちらも 1 行に 1 つになり、同じ高さになる。
4. **row で箱が引き伸ばされたときの帯の位置** — 案: (a) 枠の下端に寄せる(`stamp` と同じ。並んだ箱の声の行が横にそろう)、(b) 本文のすぐ下(読む順のまま。下に余白が残る)。
   推奨: (a)。`stampGeometry` と同じく描く側が枠の下端から位置を出す作りで、並べた段どうしで声の高さがそろう。
5. **PPTX の吹き出しの形** — 案: (a) SVG と同じ点のフリーフォーム(D3)、(b) プリセットの `wedgeRoundRectCallout`(黄色いハンドルでしっぽを動かせる)。
   推奨: (a)。(b) は付け根が Office の固定(辺の 1/4 の幅。ADR 0077 D7)で、幅 174px の吹き出しなら付け根が約 44px と太くなり、SVG の小さなしっぽと形が変わる。
   (b) にするなら、SVG も `base: 'office'` で描いて形を合わせる。
6. **しっぽ** — 案: (a) 上へ 6px の小さなしっぽ(D2)、(b) しっぽ無し(角丸の札だけ。区別は形と「」に頼る)。推奨: (a)。吹き出しと分かる手がかりがしっぽで、`stamp` や `tag` の札と見分けられる。
7. **JSON spec に入れる時期** — 案: (a) U2 で `board` の箱に入れる(D5)、(b) DSL だけにして後で。推奨: (a)。中身(文字)の欄で、配置の細かい指定ではなく、MCP で図を書く人にも要る。
