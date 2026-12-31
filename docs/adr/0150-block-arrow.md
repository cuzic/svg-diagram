# ADR 0150: 縦に積んだ段の間に、段の色の太い矢羽根を置く(`blockArrow()`)

- 状態: 一部実装済み (U1)。決定(2026-12-31。オーナーが「オーナーに決めてほしいこと」の 1〜6 をすべて推奨どおりに決定)
- レビュー: Opus 1 回目(`0150-opus-review-round1.md`。Blocker 0・Major 1・Minor 5・nit 2)、2 回目(`0150-opus-review-round2.md`。収束。Minor 2・nit 3)。下の「レビューで直したこと」
- 日付: 2026-12-29
- 基点: `origin/main`(15fcc34b。ADR 0144 U3 の PR #755 のマージの後)
- 関連: `lib/band-def.ts`(`BandDef`・`PublicEnv`。ADR 0080 の帯の定義)、`lib/bands/spacer.ts`(いちばん小さい帯の定義)、`lib/full-definitions.ts`、`lib/dsl-pure.ts`、
  `lib/box-style.ts`(`resolveBoxStyle`)、`lib/tokens.ts`(`STRONG_STROKE`・`STRONG_HEAD`・`COLOUR_TONES`)、`lib/emit-connect.ts`(`renderConnect`)、`lib/emit-row.ts`、
  `lib/flow-chevron.ts`(`layoutChevron` の縦の形)、`lib/dsl/raw.ts`(`RawContext.color`)、`lib/layout-connect-gaps.ts`(`verticalGaps`)、
  `lib/legacy-core.ts`(`nonTextContrast`)、`lib/verify-core.ts`(`verifyWith`)、`lib/dsl/container-children.ts`(`UNWRAPPED`)、`lib/dsl/areas.ts`(`NOT_IN_AREA`)、
  `lib/emit-spotlight.ts`(`dimBandSvg`)、`test/band-type-literals.test.ts`、`lib/pptx/bands.ts`・`lib/pptx/band-fallback.ts`(`drawBandFallback`)・`lib/pptx/svg-shapes.ts`、`lib/emit-html.ts`、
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

段の色で矢羽根を塗るとき、白地に対するコントラスト比(図以外の部品の目安 3:1)。レビューの試しで、`EMPHASIS_TONES` の 15 個を文書のテーマ `blue`・`teal`・`amber`(明・暗)と `day: 1`・`2` で測った結果も同じ傾向だった:

| トーン | 塗り(fill) | 枠(stroke) |
| --- | --- | --- |
| `plain`(既定) | — | 16.27(暗い配色で 14.00。本文の色 `#22201b`) |
| `c1` | 1.30 | 4.84 |
| `c2` | 1.74 | 5.54 |
| `c3` | 2.35 | 7.54 |
| `c4` | 3.29 | 6.48 |
| `c5` | 5.17 | 9.37 |
| `c6` | 8.08 | 12.35 |
| `accent`(文書のテーマ `blue`) | 1.23 | 6.45 |
| `muted`(文書のテーマ / `day: 1`) | 1.06 / 1.06 | 5.64 / 1.44 |

`c1`〜`c3` と `accent`・`muted` の塗りは白地で 3:1 に届かない。枠の色は、文書のテーマではどのトーンも 3:1 を超え(最小は `c1` の 4.84)、
3:1 を割るのは `day: 1`・`2` の `muted`(スライドの淡い枠 `slideStroke`、1.44)だけ。

## 決定

### D1: `blockArrow({tone, width, id})` という帯

- 縦に積む並び(図の最上位、`group` の子)の 1 つの帯として、段と段の間に書く: `[box({title: '段 1', tone: 'c1'}), blockArrow({tone: 'c1'}), box({title: '段 2', tone: 'c2'})]`。
  `connect` のような参照(`from` / `to`)は持たない。上下の段は、並びの前後の帯である。
- `tone?: EmphasisTone`。段と同じトーンを書けば、段の色になる。既定はオーナーの決定 5(`plain` か `muted`)。
- `width?: number`(4 の倍数、48 以上)。既定はオーナーの決定(下の 3)。並びの中身の幅を越えると throw。
- `reveal` / `until` を受ける(帯の定義の `reveal` の hook。段と同じ時に出せることを U1 で確かめる)。
- `row`・`grid`・`areas` の子にはなれない。今の `row()` と `areas()` は、箱でも group でもない帯を枠の無い group に包んで受ける
  (`lib/dsl/container-children.ts` の `wrappable` / `wrap`)。そこで、`UNWRAPPED` の配列に `'blockArrow'` を足す(`spacer` と同じく包まれず、`row()`・`grid()` の今の文
  「row() takes box() children only」で断られる)。`row()` の 3 つ目の多重定義の `Exclude` にも足す(型で先に落ちる)。`areas()` は `NOT_IN_AREA`(`lib/dsl/areas.ts`)の表に理由とともに足す
  (横に並べた矢羽根は段をつながず、`areas` の 32px だけの行は試していない)。どれも `.type` の比較を増やさない(表に足すだけ)。
- 帯は ADR 0080 の公開の形で定義する(`lib/bands/block-arrow.ts` の `blockArrowDefinition`。`layout(data, env)` が `{h, laid}` を返す)。`.type === 'blockArrow'` の分岐は `lib/bands/` の外に書かない
  (`test/band-type-literals.test.ts` のラチェット)。足す所: `lib/full-definitions.ts`、`lib/dsl-pure.ts`、`lib/dsl.ts` の公開、`Band` の union(`lib/types/index.ts`)、
  `test/fixtures/dsl-exports.json`、帯の `docs`(部品の一覧と MCP の `list_diagram_parts`)、選んで読む入口 `svg-diagram/bands/block-arrow`(`package.json`)。

### D2: 形と大きさ

- 形(既定。下の 2 で決める): 上の辺に切り欠きのある、下向きの矢羽根。高さ `h` 32px、先の深さ 16px、切り欠きの深さ 16px。点は
  `(x, y) (x + w/2, y + 16) (x + w, y) (x + w, y + 16) (x + w/2, y + 32) (x, y + 16)`。`chevron({direction: 'vertical'})` の先の深さ 16px と同じ。
- 並びの中央に置く。`x`・`w` は 4 の倍数。受け取る `env.y` は、前の箱の `h` が 4 の倍数とは限らないので、4 の倍数とは限らない。
  そこで `laid` は `{y: snapGrid(env.y), h: 32}`(描く矩形と検査の矩形は 4 の倍数)とし、返す `h` は 32 にする(次の帯の位置は今どおり `ctx.y + 32 + gap`)。
  帯の上下には、ほかの帯と同じ `gap` が付く(既定なら段と段の間はおよそ 16 + 32 + 16 = 64px。`snapGrid` は最も近い 4 の倍数への丸めで、箱も自分の `y` を丸めるので、
  描いた座標では上の段の枠の下端から矢羽根の上端まで 16 ± 4px)。
- `canvas`・`slide` の図では、高さ 32・先 16・切り欠き 16 と、既定の幅の範囲(96〜240)に `env.geometryScale` を掛け、掛けた後に 4 の倍数に丸める
  (高さ・先・切り欠きは `snap4`、幅の範囲は切り下げ)。段の間の `gap` と釣り合いを保つため。
- 塗り: トーンの**枠の色**(`resolveBoxStyle(...).stroke`)。ADR 0143 の見出しの帯と同じ色になり、上の試しのとおり `c1`〜`c6` で 4.8:1 以上。線は描かない。
  暗い配色は、ほかの部品と同じく描いた後の色の置き換えに任せる。
- 薄くした帯(`spotlight` の `dim`): 帯を `selfDimming: true` にし、`emit` が `laid.dim` のとき塗りを `PALETTE.border`(`#e0d6c5`。箱を薄くしたときの淡さと同じ)にする。
  `dimBandSvg`(`lib/emit-spotlight.ts`)に任せると、塗りが `PALETTE.muted`(5.64:1)になり、点いた `c1`(4.84)より濃く、既定の `muted` の矢羽根とは同じ色になって、
  点いているか薄いかが見分けられない。分岐は帯の定義の中の 1 つで、ラチェットに触れない。
  spotlight は、`dim` の hook の無い帯を「focus の矩形の中に無ければ薄くする」ので、段 1 と段 2 を focus にしても、その間の矢羽根は薄くなる。点けたいときは、矢羽根に `id` を付けて spotlight に入れる(README に書く)。
- 文字は持たない。読み上げでは装飾として扱い(`aria-hidden`)、段の順は段の文字で伝える。

### D3: 描画の 3 経路

- SVG: `emit` が `<polygon>` を 1 つ描く。
- HTML: HTML の部品は足さない。`lib/emit-html.ts` のとおり、HTML の部品が無い帯は SVG の重ねで描かれる。
- PPTX: 帯ごとの書き出しを足さない。`lib/pptx/bands.ts` は書き出しの無い帯を `drawBandFallback(..., svgShapesXml)` に回し、`svg-shapes.ts` が `<polygon>` を
  編集できるフリーフォーム(`polygonXml`)に変える。U1 のテストで、絵(PNG)ではなく図形になることを確かめる。

### D4: 検査

- 色のコントラストの規則は足さない。`nonTextContrast`(`lib/legacy-core.ts`)に足すと、`.type === 'blockArrow'` の比較が 1 つ増え、ラチェット(`legacy-core.ts` の上限 19)を越える。
  帯の定義の `verify.contrast` は問題(build を止める)として扱われる(`lib/verify-core.ts`)。そのうえ、試しのとおり文書のテーマでは組み込みのどのトーンの枠の色も 4.84:1 以上で、
  3:1 を割るのは `day: 1`・`2` の `muted` だけだが、`day` の図は `medium` の既定が `'slide'` で、`verifyWith` が所見を決まった規則にしぼるので、足しても出ない。
  代わりに README に「組み込みのトーンは文書の図で 4.8:1 以上。`day` の図では `muted` は 1.44:1 と淡いので、`muted` 以外を使う。`tones` で枠の色を変えたときは 3:1 以上に」と書く。
- `block-arrow-alone`(警告。新しい規則): 入力の木(`LaidOutDiagram` の `bands`)を、帯の定義の `children` の hook で降りながら、図の最上位の並びと、
  どこにある `group` の子の並び(`row`・`grid`・`areas` の中の group も)も見る(配置済みの `laidOut` は group の枠の後に中の帯が続く平らな列で、並びの前後を持たないので読まない)。
  各矢羽根の前と後ろで、高さ 0 の帯(`connect`・高さ 0 の `spacer` / `raw`)を飛ばした最初の帯を見て、それが無いか、別の `blockArrow` なら出す。
  したがって `[box, blockArrow, blockArrow, box]` では 2 つとも出る(矢羽根が続くのは書き間違い)。`group` の最初・最後の子の矢羽根は、その並びの端として数える(group の外の段とはつながない)。
  `legend` や `reveal` で後から出る帯も、高さのある帯として数える。前後の帯の種類を見る比較は `lib/bands/block-arrow.ts` の中に置く(ラチェットに触れない)。帯の定義の `verify.diagramFindings` で見て、帯の定義の `rules` に説明(`doc`・`scope: 'band'`)を足す。
  `day` の図(slide)では `verifyWith` が所見をしぼるので出ない(README に書く)。
- 重なり: 帯は自分の高さを取るので、ほかの帯とは重ならない(配置の作りで保証する)。U1 で、矢羽根の矩形と前後の段の矩形が交わらないことを直接確かめる。
- `gray-tone-collision` の sample には入れない(矢羽根の色は段の色の繰り返しで、意味を足さない)。
- 図が縦に長くなるので、文書の図では `aspect-tall` に当たりやすくなる。README に書く(規則は変えない)。

### D5: 文書・例

- README の「部品の一覧」と、縦に積む図の節に、`blockArrow` と、近い代わり(`chevron({direction: 'vertical'})`・`weight: 'strong'`)の使い分けを書く。
  `skills/svg-diagram/SKILL.md` の部品の表にも足す。
- `examples/block-arrow.ts`(`c1`〜`c3` の 3 段を、`group({header: 'band'})` と組み合わせた例)を足し、golden を作る。既存の図は変わらない。
- JSON spec は、オーナーの決定(下の 6)に従う。

## 実装の順

- U1: D1〜D5(JSON を除く)。テストで見ること:
  - 形の点と大きさ(`h` 32、先 16、切り欠き 16、4 の倍数、中央)。既定の幅が、中身の幅 900・600・288 でオーナーの決めた値になる。`width` を書いた値が勝つ。
  - 描いた座標で、上の段の枠の下端から矢羽根の上端まで 16 ± 4px、矢羽根の下端から次の段の上端まで 16 ± 4px(高さが 4 の倍数でない箱の後でも)。`group` の子の並びでも同じ。
  - `canvas` の図で、高さと既定の幅の範囲に `geometryScale` が掛かる。
  - 塗りが `c1` の箱の枠の色、`group({tone: 'c1', header: 'band'})` の帯の色と同じ。既定のトーンがオーナーの決めた色。`spotlight` の `dim` で塗りが `PALETTE.border` で、点いた `c1` より淡い。
  - `canvas` の図で、点がすべて 4 の倍数。
  - `width` が 4 の倍数でない・48 未満・中身の幅を越えるときに throw。`row`・`grid` の子にすると型の誤りと今の文の throw(文の全体ではなく頭の「`row(): child N is a blockArrow()`」で確かめる。row に group が混ざるかで後ろが 2 通りあるため)、`areas` のマスにすると `NOT_IN_AREA` の文の throw。
  - 最初・最後に書いたときに `block-arrow-alone`。`[box, blockArrow, blockArrow, box]` で 2 つとも出る。`[box, connect, blockArrow, box]` では出ない(`connect` を飛ばす)。
    `group` の最後の子のときと、row の中の group の最後の子のときに出る。
  - SVG・HTML(SVG の重ね)・PPTX(フリーフォーム。絵ではない)で同じ点。`reveal` の段で出る時が段と同じに書ける。
  - 既存の golden が変わらない。
- U2: JSON spec(オーナーが決定 6 で (a) を選んだとき)。

## 見送ったこと

- 矢羽根の色のコントラストの規則: D4 のとおり、置ける場所が問題の扱いになり、出る場合もほぼ無い。`tones` で枠の色を淡くする図が増えたら、帯の定義の `diagramFindings` で、
  明暗の両方(`paintOf(tones, 'light' / 'dark')`)を見る形で足す(`group({stroke})` の枠の検査と同じ形)。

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
   推奨: (a)。(b) は `c1`〜`c3` の塗りが白地で 1.30〜2.35:1 しかなく、矢羽根の形は縁の線だけが伝える。(a) は ADR 0143 の見出しの帯と同じ色で、文書のテーマではどの `c` でも 4.8:1 以上。
5. **既定のトーン** — 案: (a) `plain`(枠の色は本文の色 `#22201b`、16.27:1。ほぼ黒の 224 × 32 の塗り)、(b) `muted`(文書のテーマで 5.64:1。`group()` の既定と、ADR 0143 の既定の見出しの帯と同じ色)。
   推奨: (b)。`tone` を書き忘れた図で矢羽根が段より目立つのを避け、既定の group の帯とそろう。ただし `day` の図では `muted` の枠は 1.44:1 と淡い(D4 の README の案内で、`day` の図では `tone` を書くよう勧める)。
   (a) は `box()` の既定と同じで覚えやすいが、決定 3 で (c) を退けた理由(段より重く見える)と同じ問題が色で起きる。
6. **JSON spec に入れる時期** — 案: (a) U2 で `board` の `group` の子の並び(areas の無い group)に `kind: 'arrow'` を足す、(b) DSL だけにして、要望が来たら足す。
   推奨: (b)。`board` で縦に積むのは areas の無い group の中だけで、`kind` を足すと `FIELDS`・`REQUIRED`・links の検査に手が入る。ADR 0144 の `fit: 'content'` と同じく後にする。

## U1 の実装で決めたこと(オーナーの決定、2026-12-31)

- オーナーの決定 7(先の位置): 先と切り欠きの `x` は幅の中央(`x + w/2`)のまま。幅が 8 の倍数でないとき(既定の 148 など)は格子から 2px ずれることを許す。U1 の「点がすべて 4 の倍数」は、左右の端と `y` について読む。
- オーナーの決定 8(狭い列の既定の幅): `width` を書いていないときは、既定の幅を並びの中身の幅で頭打ちにし、throw しない。throw するのは、書いた `width` が中身の幅を越えるときだけ。
- オーナーの決定 9(`block-arrow-alone` が数える帯): 書いた帯だけを数える。`diagram()` が足す下書きの札(`status`)・題名の行(`showTitle`)・出典の行(`sourceLine`)は段に数えない。
- オーナーの決定 10(狭すぎる列): `width` を書いていないとき、頭打ちにした既定の幅が 48 を割るなら throw する。文は `width` ではなく列の狭さを言い、矢羽根を group の外に出すか列を広げる、と言う。48〜95px の列は今までどおり止まらない(決定 8 の例外)。

## レビューで直したこと

| 指摘 | 直したこと |
| --- | --- |
| M1 | D4: 色のコントラストの規則を足さないことにした(`legacy-core.ts` に置くとラチェットを越え、`verify.contrast` は問題になり、出る唯一の場合の `day` の図では `verifyWith` がしぼって出ない)。README で、`day` の図では `muted` 以外を勧める。U1 から該当のテストを外した。見送りに、要るときの足し方を書いた |
| m1 | 試しの表に `plain` の行を足した。D1 の既定を決定 5(新しい問い: `plain` か `muted`。推奨 `muted`)にした |
| m2 | D1: `UNWRAPPED` に足して `row()`・`grid()` の今の文で断る。`Exclude` にも足す。`areas()` は `NOT_IN_AREA`。U1 に `grid` |
| m3 | D2: `y` を `snapGrid(env.y)` で丸める。U1 は描いた座標で 16 ± 4px(2 回目 n1 で書き方を 1 つにした) |
| m4 | D4: `block-arrow-alone` の前後は高さ 0 の帯を飛ばして数え、`group` の端は並びの端。`rules` に説明を足す。`day` の図では出ない。U1 に `connect` を挟む場合と `group` の最後の子 |
| m5 | D2: `canvas`・`slide` では大きさに `geometryScale` を掛ける。U1 に `canvas` の図 |
| n1 | D2: `dim` を `dimBandSvg` に任せた(2 回目 m1 で `selfDimming` に直した) |
| n2 | D1: 足す所(`Band` の union、`lib/dsl.ts`、`dsl-exports.json`、`docs`)を一覧にした |
| 2 回目 m1 | D2: 帯を `selfDimming` にし、薄くしたときの塗りを `PALETTE.border` にした(`dimBandSvg` の `muted` は点いた `c1` より濃い)。focus の段の間の矢羽根も薄くなることと、点け方を書いた。U1 を直した |
| 2 回目 m2 | D4: `block-arrow-alone` は入力の木を `children` の hook で降りて読み、row 等の中の group の並びも見る。前後の最初の帯が無いか別の矢羽根なら出す(続けて 2 つなら両方)。U1 に 2 つの場合 |
| 2 回目 n1 | D2: `laid` は `{y: snapGrid(env.y), h: 32}`、返す `h` は 32 に一本化した |
| 2 回目 n2 | D2: `geometryScale` を掛けた後に 4 の倍数に丸める。U1 に `canvas` の点が 4 の倍数 |
| 2 回目 n3 | U1: row で断られる文は頭だけで確かめる |
