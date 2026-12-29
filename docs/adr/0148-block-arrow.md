# ADR 0148: 縦に積んだ段の間に、段の色の太い矢羽根を置く(`blockArrow()`)

- 状態: 提案
- 日付: 2026-12-29
- 基点: `origin/main`(15fcc34b。ADR 0144 U3 の PR #755 のマージの後)
- 関連: `lib/band-def.ts`(`BandDef`・`PublicEnv`。ADR 0080 の帯の定義)、`lib/bands/spacer.ts`(いちばん小さい帯の定義)、`lib/full-definitions.ts`、`lib/dsl-pure.ts`、
  `lib/box-style.ts`(`resolveBoxStyle`)、`lib/tokens.ts`(`STRONG_STROKE`・`STRONG_HEAD`・`COLOUR_TONES`)、`lib/emit-connect.ts`(`renderConnect`)、`lib/emit-row.ts`、
  `lib/flow-chevron.ts`(`layoutChevron` の縦の形)、`lib/dsl/raw.ts`(`RawContext.color`)、`lib/layout-connect-gaps.ts`(`verticalGaps`)、
  `lib/legacy-core.ts`(`nonTextContrast`)、`lib/pptx/bands.ts`・`lib/pptx/band-fallback.ts`(`drawBandFallback`)・`lib/pptx/svg-shapes.ts`、`lib/emit-html.ts`、
  ADR 0082(chevron の折り返し)、ADR 0109(色分けのトーン `c1`〜`c6`)、ADR 0143(group の見出しの帯)
- 例の文はこの ADR のための中立な作り話(「段 1」「段 2」)

## 背景

文書の図を作る利用者から、縦に積んだ段(箱や group)の間に、段の色に合わせられる太い矢羽根の矢印を、段の区切りとして置きたい、という依頼があった。
`connect` の `weight: 'strong'` より目立つものが欲しい。書きたい形の例は `column([...], {arrows: 'block'})` や `connect(a.bottom, b.top, {shape: 'block'})`。
あわせて、今ある書き方で近いことができるなら知りたい、とのこと。

### 今あるもの(コードで確かめた)

| 部品 | 場所 | 依頼との関係 |
| --- | --- | --- |
| `connect({weight: 'strong'})` | `lib/tokens.ts` の `STRONG_STROKE = 5`・`STRONG_HEAD = 16`、`renderConnect`、PPTX は `lib/pptx/connectors.ts` の `widthPx` が 5 | 太さ 5px の線と頭。色は `tone`(`TextTone`: `text`・`accent`・`muted`・`danger`)だけで、`c1`〜`c6` の色は取れない |
| `connect({line: 'double'})` | `renderConnect`(6px の線に 2px の芯) | 「=」に見える線。色は同じく 4 つ |
| `row({arrows: 'between'})` / `steps()` の矢印 | `lib/emit-row.ts`(2.5px の線)、PPTX は `lib/pptx/row-arrow.ts` | 横に並んだ箱の間だけ。縦の段の間には引けない |
| `chevron({direction: 'vertical'})` | `lib/flow-chevron.ts` の `layoutChevron`(幅は `min(360, 中身の幅)`、下向きの先 16px、項目ごとの `tone` は `c1`〜`c6` も可) | **段そのものを下向きの矢羽根にする**近い代わり。ただし項目は `label` と `sub` だけで、段の中に箱・group・吹き出しを置けない |
| `raw({h, draw})` | `lib/dsl/raw.ts`、`RawContext.color` | 任意の多角形を描ける逃げ道。色は `accent`・`accent-soft`・`PlainColorKey` だけで、`c1`〜`c6` は取れない。描いた後の `lint-svg` が色を見る |
| `spacer(h)` | `lib/bands/spacer.ts` | 段の間を空けるだけ |
| `group({header: 'band'})`(ADR 0143) | `lib/layout-group.ts` ほか | 段の見出しをトーンの**枠の色**で塗る。矢羽根をこの色にすると、見出しの帯と同じ色になる |

`column()` という部品は無い。縦に積むのは、図の最上位の帯の並びか、`group(children)` の子の並び(どちらも上から下へ、間は `diagram({gap})`、既定 16px)。

### 試し(spike。リポジトリの外で、`resolveBoxStyle` と `wcagRatio` で測った)

段の色で矢羽根を塗るとき、白地に対するコントラスト比(図以外の部品の目安 3:1):

| トーン | 塗り(fill) | 枠(stroke) |
| --- | --- | --- |
| `c1` | 1.30 | 4.84 |
| `c2` | 1.74 | 5.54 |
| `c3` | 2.35 | 7.54 |
| `c4` | 3.29 | 6.48 |
| `c5` | 5.17 | 9.37 |
| `c6` | 8.08 | 12.35 |
| `accent`(文書のテーマ `blue`) | 1.23 | 6.45 |
| `muted`(文書のテーマ / `day: 1`) | 1.06 / 1.06 | 5.64 / 1.44 |

`c1`〜`c3` と `accent`・`muted` の塗りは白地で 3:1 に届かない。枠の色は、`day: 1` の `muted`(スライドの淡い枠 `slideStroke`)のほかは 4.8:1 以上ある。

## 決定

### D1: `blockArrow({tone, width, id})` という帯

- 縦に積む並び(図の最上位、`group` の子)の 1 つの帯として、段と段の間に書く: `[box({title: '段 1', tone: 'c1'}), blockArrow({tone: 'c1'}), box({title: '段 2', tone: 'c2'})]`。
  `connect` のような参照(`from` / `to`)は持たない。上下の段は、並びの前後の帯である。
- `tone?: EmphasisTone`(既定 `'plain'`)。段と同じトーンを書けば、段の色になる。
- `width?: number`(4 の倍数、48 以上)。既定はオーナーの決定(下の 3)。並びの中身の幅を越えると throw。
- `reveal` / `until` を受ける(帯の定義の `reveal` の hook。段と同じ時に出せることを U1 で確かめる)。
- `row`・`grid`・`areas` の子にはなれない。今の `row()` と `areas()` は、箱でも group でもない帯を枠の無い group に包んで受ける
  (`lib/dsl/container-children.ts` の `wrappable` / `wrap`)ので、`row()` は 3 つ目の多重定義の `Exclude` に `spacer` と同じく足して `normalizeRowChildren`(`lib/dsl/mixed-row.ts`)で throw し、
  `areas()` は `NOT_IN_AREA`(`lib/dsl/areas.ts`)に理由とともに足す(横に並べた矢羽根は段をつながず、`areas` の 32px だけの行は試していない)。
- 帯は ADR 0080 の公開の形で定義する(`lib/bands/block-arrow.ts` の `blockArrowDefinition`。`layout(data, env)` が `{h, laid}` を返す)。
  `lib/full-definitions.ts` と `lib/dsl-pure.ts` に足し、選んで読む入口 `svg-diagram/bands/block-arrow` を `package.json` に足す。`.type === 'blockArrow'` の分岐は `lib/bands/` の外に書かない。

### D2: 形と大きさ

- 形(既定。下の 2 で決める): 上の辺に切り欠きのある、下向きの矢羽根。高さ `h` 32px、先の深さ 16px、切り欠きの深さ 16px。点は
  `(x, y) (x + w/2, y + 16) (x + w, y) (x + w, y + 16) (x + w/2, y + 32) (x, y + 16)`。`chevron({direction: 'vertical'})` の先の深さ 16px と同じ。
- 並びの中央に置く。`x`・`y`・`w` は 4 の倍数。帯の上下には、ほかの帯と同じ `gap` が付く(既定なら段と段の間は 16 + 32 + 16 = 64px)。
- 塗り: トーンの**枠の色**(`resolveBoxStyle(...).stroke`)。ADR 0143 の見出しの帯と同じ色になり、上の試しのとおり `c1`〜`c6` で 4.8:1 以上。線は描かない。
  暗い配色は、ほかの部品と同じく描いた後の色の置き換えに任せる。薄くした帯(`spotlight` の `dim`)は `PALETTE.muted`(row の矢印と同じ)。
- 文字は持たない。読み上げでは装飾として扱い(`aria-hidden`)、段の順は段の文字で伝える。

### D3: 描画の 3 経路

- SVG: `emit` が `<polygon>` を 1 つ描く。
- HTML: HTML の部品は足さない。`lib/emit-html.ts` のとおり、HTML の部品が無い帯は SVG の重ねで描かれる。
- PPTX: 帯ごとの書き出しを足さない。`lib/pptx/bands.ts` は書き出しの無い帯を `drawBandFallback(..., svgShapesXml)` に回し、`svg-shapes.ts` が `<polygon>` を
  編集できるフリーフォーム(`polygonXml`)に変える。U1 のテストで、絵(PNG)ではなく図形になることを確かめる。

### D4: 検査

- `a11y-nontext-contrast`: `nonTextContrast` に、矢羽根の塗りの色を白地に対して見る項目を足す(3:1 未満で警告。`day: 1` の `muted` が当たる)。
  直し方は「`tone` を変える(`c1`〜`c6`・`accent` は足りる)」。
- `block-arrow-alone`(警告。新しい規則): 並びの中で、矢羽根の前か後ろに高さのある帯が無い(最初・最後に書いた、矢羽根が続く)。`diagramFindings` で見る。
- 重なり: 帯は自分の高さを取るので、ほかの帯とは重ならない。帯の矩形を `inventory` に `frame` の無い図形として出し、今の重なりの検査に任せる。
- `gray-tone-collision` の sample には入れない(矢羽根の色は段の色の繰り返しで、意味を足さない)。
- 図が縦に長くなるので、文書の図では `aspect-tall` に当たりやすくなる。README に書く(規則は変えない)。

### D5: 文書・例

- README の「部品の一覧」と、縦に積む図の節に、`blockArrow` と、近い代わり(`chevron({direction: 'vertical'})`・`weight: 'strong'`)の使い分けを書く。
  `skills/svg-diagram/SKILL.md` の部品の表にも足す。
- `examples/block-arrow.ts`(`c1`〜`c3` の 3 段を、`group({header: 'band'})` と組み合わせた例)を足し、golden を作る。既存の図は変わらない。
- JSON spec は、オーナーの決定(下の 5)に従う。

## 実装の順

- U1: D1〜D5(JSON を除く)。テストで見ること:
  - 形の点と大きさ(`h` 32、先 16、切り欠き 16、4 の倍数、中央)。既定の幅が、中身の幅 900・600・288 でオーナーの決めた値になる。`width` を書いた値が勝つ。
  - 段と段の間が 16 + 32 + 16 px。`group` の子の並びでも同じ。
  - 塗りが `c1` の箱の枠の色、`group({tone: 'c1', header: 'band'})` の帯の色と同じ。`dim` で muted。
  - `width` が 4 の倍数でない・48 未満・中身の幅を越えるときに throw。`row` の子にすると型の誤りと throw(`areas()` と同じ文の形)。
  - `day: 1` の `muted` で `a11y-nontext-contrast`、`c1` では出ない。最初・最後・続けて書いたときに `block-arrow-alone`。
  - SVG・HTML(SVG の重ね)・PPTX(フリーフォーム。絵ではない)で同じ点。`reveal` の段で出る時が段と同じに書ける。
  - 既存の golden が変わらない。
- U2: JSON spec(オーナーが (a) を選んだとき)。

## 見送ったこと

- 矢羽根の上の文字(「次へ」など): 依頼に無い。足すなら、ADR 0143 の帯と同じく文字の色をコントラストで選ぶ形で。
- 前の段のトーンを自動で引き継ぐ `tone: 'auto'`: 並びの前の帯のトーンを読むのは、帯の定義が前後を知らない今の作りに合わない。書く手間は 1 語。
- 横向き(`row` の箱の間)の矢羽根: 依頼は縦の段の間。横は `row({arrows: 'between'})` と `chevron` がある。
- 上下の `gap` を矢羽根の所だけ詰めること: 要るなら `diagram({gap})` か、後で `blockArrow({gap})`。

## オーナーに決めてほしいこと

1. **書き方** — 案: (a) 並びの中に書く帯 `blockArrow()`(D1)、(b) `connect(a.bottom, b.top, {shape: 'block'})`、(c) 入れ物の指定 `group(children, {arrows: 'block'})`。
   推奨: (a)。(b) は端の参照・経路・`row` の中の箱どうしにも使えるが、`connect` の `tone` は `TextTone` なので色を足す型が要り、間を広げる `verticalGaps` は
   今はラベルのある直線だけを見るので広げ方を足し、`verify-connect-crossings` の線の太さ・PPTX のコネクタ(`connectorXml`)も帯の形に合わせて直すことになる。
   (a) は `spacer` と同じ大きさの帯で、HTML と PPTX は今の仕組みのまま描ける。(c) は (a) を中で並べるだけの書き方なので、要るなら (a) の後に足せる。
2. **形** — 案: (a) 上に切り欠きのある矢羽根(D2)、(b) 軸と頭のある太い矢印(PowerPoint の `downArrow` の形)、(c) 両方を `shape` で選ぶ。
   推奨: (a)。依頼は「シェブロンのような」矢印で、`chevron` の縦の形と見た目がそろう。(b) は後で `shape` を足せば選べる。
3. **既定の幅** — 案: (a) 固定 160px、(b) 並びの中身の幅の 1/4 を 4 の倍数に切り下げ、96〜240px に収める(中身 900 で 224、600 で 148、288 で 96)、(c) 中身の幅いっぱい(区切りの線のように)。
   推奨: (b)。`preset: 'ebook'` の幅(中身 600)でも文書の幅(900)でも同じ割合に見え、狭い列でも 96px は残る。(c) は 900 × 32 の塗りが段より重く見える。
4. **色** — 案: (a) トーンの枠の色で塗る(D2)、(b) トーンの塗りの色で塗り、枠の色の線で縁取る(段の箱と同じ見た目)。
   推奨: (a)。(b) は `c1`〜`c3` の塗りが白地で 1.30〜2.35:1 しかなく、矢羽根の形は縁の線だけが伝える。(a) は ADR 0143 の見出しの帯と同じ色で、どの `c` でも 4.8:1 以上。
5. **JSON spec に入れる時期** — 案: (a) U2 で `board` の `group` の子の並び(areas の無い group)に `kind: 'arrow'` を足す、(b) DSL だけにして、要望が来たら足す。
   推奨: (b)。`board` で縦に積むのは areas の無い group の中だけで、`kind` を足すと `FIELDS`・`REQUIRED`・links の検査に手が入る。ADR 0144 の `fit: 'content'` と同じく後にする。
