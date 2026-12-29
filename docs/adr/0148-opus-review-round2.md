# ADR 0148 レビュー(Opus、2 回目)

## 対象

`docs/adr/0148-block-arrow.md`(ブランチ `docs/adr-quotes-block-arrows`、2818eeb1。1 回目の指摘を直した版)。

読んだコード:

- 帯の定義: `lib/band-def.ts`(`BandHooks` の `selfDimming`・`spotlight`・`verify.diagramFindings`、`DiagramFindings` の引数)、`lib/core.ts`(公開の形の帯の配置 `ctx.y += h + gap`、`hasMutedBox`)、`lib/bands/spacer.ts`、`lib/types/index.ts`(`LaidOutDiagram`)
- 並べ方: `lib/dsl/container-children.ts`(`UNWRAPPED`・`wrappable`)、`lib/dsl/mixed-row.ts`、`lib/dsl/row.ts`(多重定義)、`lib/dsl/box-children.ts`、`lib/dsl/areas.ts`(`NOT_IN_AREA`)、`test/band-type-literals.test.ts`
- 色と検査: `lib/box-style.ts`(`resolveBoxStyle`)、`lib/tokens.ts`(`PALETTE`・`mapOf`)、`lib/verify-core.ts`(`verifyWith`)、`lib/emit-spotlight.ts`(`dimBandSvg`・spotlight の `dim` の決め方)、`lib/emit-box-frame.ts`(箱の `dim`)、`lib/emit-row.ts`(row の矢印の `dim`)
- `lib/layout-util.ts`(`snapGrid` = `roundGrid`)

試し(リポジトリの外の一時ディレクトリ。コミットしない):

1. `resolveBoxStyle(...).stroke` を `muted`・`c1`〜`c3`・`plain` について文書のテーマ `blue` と `day: 1` で、`EMPHASIS_TONES` の全部を暗い配色(`mapOf(…, 'dark')`)の `blue`・`teal`・`amber` で、`PALETTE.bg`(暗い配色ではその置き換え)と比べた。`dimBandSvg` が使う `PALETTE.muted` の比も測った。
2. `row([box, spacer])`・`row([group, spacer])`・`grid([box, spacer])`・`grid([group, spacer])` が何の文で断られるかを見た(`blockArrow` を `UNWRAPPED` に足したときと同じ道)。
3. D2 の丸めを、前の箱の `h` が 80.6 の場合で数えた。

| 測ったもの | 結果 |
| --- | --- |
| 文書のテーマ(明)の枠 | `muted` 5.64(`#6f6659`)、`c1` 4.84、`c2` 5.54、`c3` 7.54、`plain` 16.27 |
| `day: 1` の枠 | `muted` **1.44**(`#e0d6c5`)、ほかは文書のテーマと同じ |
| 暗い配色の枠(3 テーマ) | 最小は `danger`・`solid-danger` の 5.00、`c1` 5.15。3:1 を割るものは無い |
| `dimBandSvg` の塗り | `PALETTE.muted` `#6f6659`、5.64 |
| `row([box, spacer])` | `row(): child 1 is a spacer(), but row() takes box() children only. Stack groups vertically …` |
| `row([group, spacer])` | `row(): child 1 is a spacer(), but row() takes box() and group() children only` |
| `grid([box, spacer])` / `grid([group, spacer])` | `grid(): … takes box() children only …`(`grid` は `wrappable` を使わず、box 以外をすべて断る) |
| 丸め(試し 3) | `ctx.y` 116.6 → 矢羽根の上端 116、上の箱の下端 100(16px)。`h` を 32 にしても「動いた分 + 32」にしても、次の箱の上端は 164(16px) |

## 1 回目の指摘の確かめ

| 指摘 | 判定 | 根拠 |
| --- | --- | --- |
| M1(コントラストの規則) | 直った | 規則を足さない。`legacy-core.ts` の上限 19、`verify.contrast` が問題になること、slide の図で `verifyWith` が所見をしぼることは、コードのとおり。README の「4.8:1 以上」は、試し 1 で明(最小 `c1` 4.84)・暗(最小 5.00)とも成り立つ。矢羽根は装飾(`aria-hidden`、D2)なので、README の案内だけで足りる |
| m1(既定のトーン) | 直った | 決定 5 に `plain` / `muted` を出し、`day` の `muted` の淡さも書いた |
| m2(row で断る) | 直った | 試し 2。`UNWRAPPED` に足せば、row の中に group があってもなくても今の文で断られる。`grid` は `UNWRAPPED` によらず断る。どれも `.type` の比較を増やさない |
| m3(丸め) | 直った(書き方に残り) | n1 |
| m4(`block-arrow-alone`) | 直った(作り方に残り) | m2 |
| m5(`geometryScale`) | 直った(書き方に残り) | n2 |
| n1(`dim`) | **直したことで別の問題** | m1 |
| n2(入口の一覧) | 直った | |

ラチェット: 新しい `.type` の比較は、`lib/bands/block-arrow.ts` の中だけに置ける(`block-arrow-alone` が前後の帯の種類を見る所も、帯の定義の中)。`UNWRAPPED`・`NOT_IN_AREA` は表への追加で、比較の数は変わらない。`selfDimming` と `spotlight` の hook は公開の形の帯にもある(`BandHooks`)。

## 結論

1 回目の Major(コントラストの規則)は、規則を足さない形で筋よく直った。README だけの案内で足りることも、暗い配色を含めて数で確かめた。新しい Blocker と Major は無い。Minor は 2 つ: 1 回目の n1 の直しで、薄くした矢羽根が点いた矢羽根より濃くなること、`block-arrow-alone` の「並び」をどこから読むかが書かれていないこと。

## 指摘

### m1(Minor): `dimBandSvg` に任せると、薄くした矢羽根が点いた矢羽根より濃くなる

- 節: D2(塗り・`dim`)、決定 5、U1(`spotlight` の項目)
- 問題: `dimBandSvg`(`lib/emit-spotlight.ts`)は、`PALETTE.bg` 以外の塗りを `PALETTE.muted`(`#6f6659`、5.64:1)に置き換える。矢羽根は線の無い塗りだけの形なので、薄くした矢羽根は 5.64:1 の塗りになる。これは、点いた `c1`(4.84)より濃く、`c2`(5.54)とほぼ同じで、既定の `muted`(文書のテーマで同じ `#6f6659`)とは**まったく同じ**色になる。`day` の図では、点いた `muted`(1.44)より、薄くした方がずっと濃い。箱は `selfDimming` で、薄くすると塗りを `PALETTE.bg`、枠を点線の `muted` にして軽く見せている(`lib/emit-box-frame.ts`)。row の矢印は線なので `muted` で軽くなるが、塗りの面では逆に働く。
  加えて、spotlight は `hooks.dim` の無い帯を「focus の矩形の中に無ければ薄くする」(`band.dim = !('h' in band && focus.contains(band))`)。段 1 と段 2 を focus にしても、その間の矢羽根は薄くなる。今の `spotlight-muted` の警告(`hasMutedBox`)は `box` の `muted` しか見ない。
- なぜ大事か: spotlight で、目立たせたい段の矢羽根(`c1`)より、外した段の矢羽根が濃く出る。既定のトーンでは、点いているか薄いかが見分けられない。
- 直し方: 帯を `selfDimming: true` にし、`emit` が `laid.dim` のとき塗りを `PALETTE.border`(`#e0d6c5`。箱の薄い枠と同じ淡さ)にする。分岐は帯の定義の中の 1 つで、ラチェットに触れない。D2 に「focus の段の間の矢羽根も薄くなる。点けたいときは矢羽根に `id` を付けて spotlight に入れる」と書く。U1 の項目を「`dim` で `PALETTE.border`、点いた `c1` より淡い」に変える。

### m2(Minor): `block-arrow-alone` が「並び」をどこから読むかが無い

- 節: D4(`block-arrow-alone`)、U1
- 問題: `verify.diagramFindings` は `LaidOutDiagram` を受ける。その `laidOut` は、group の枠の後に中の帯が続く平らな列で(`unusedSpace` が `laidOut.slice(i + 1)` と矩形の包含で中身を探しているとおり)、どの帯がどの並びの前後かは持っていない。並びを正しく読めるのは、入力の木(`LaidOutDiagram` が持つ `bands`)と、帯の定義の `children` の hook である。D4 は「並び(図の最上位、`group` の子)」と書くが、(1) どちらを読むか、(2) `row`・`grid`・`areas` の中の group の子の並びにも降りるか、(3) 「ほかの高さのある帯」に別の矢羽根を含めるか(含めると、D4 が出すと書いた「矢羽根が続く」場合に出ない)、が書かれていない。
- 直し方: D4 に「入力の木(`bands`)を、帯の定義の `children` で降りながら、図の最上位と、どこにある group の子の並びも見る。前後に数えるのは、高さ 0 の帯(`connect`・高さ 0 の `spacer` / `raw`)を飛ばした最初の帯で、それが無いか、別の `blockArrow` なら出す」と書く。U1 に「`[box, blockArrow, blockArrow, box]` で 2 つとも出る」「row の中の group の最後の子で出る」を足す。

### n1(nit): D2 の「丸めで動いた分 + 32」と「次の帯の位置が今の `ctx.y + 32 + gap` と同じ」は両立しない

`snapGrid` は最も近い 4 の倍数(`roundGrid`)なので、動いた分は −2〜+2 になる。`h` を「動いた分 + 32」にすると、次の帯は `snapGrid(env.y) + 32 + gap` に来て、`ctx.y + 32 + gap` とは最大 2px ずれる。試し 3 のとおり、どちらでも描いた隙間は 16px になるので、U1 の「16 ± 4」は通る。書き方を 1 つにする: 推奨は「`laid` は `{y: snapGrid(env.y), h: 32}`、返す `h` は 32(次の帯の位置は今と同じ)」。`laid.h` と返す `h` を分けて書くと、重なりの検査の矩形も 4 の倍数になる。

### n2(nit): `geometryScale` を掛けた後の丸め

`32 × geometryScale` や `96 × geometryScale` は 4 の倍数にならない。D2 に「掛けた後に 4 の倍数に丸める(高さ・先・切り欠きは `snap4`、幅の範囲は切り下げ)」と一言足す。U1 の `canvas` の項目で、点が 4 の倍数であることも見る。

### n3(nit): row で断られる文は 2 通り

row に group が混ざると、文は「takes box() and group() children only」になり、混ざらなければ「takes box() children only. Stack groups vertically …」になる(試し 2)。U1 は、文の全体ではなく「`row(): child N is a blockArrow()`」の頭で確かめる。後ろの「Stack groups vertically」は矢羽根には的外れだが、`spacer` と同じなので、この ADR では直さなくてよい。

## オーナーの決定の推奨について

- 1(書き方 (a))・2(形 (a))・3(幅 (b))・4(色 (a))・6(JSON は後 (b)): 今の推奨でよい。3 の数(224・148・96)は 1 回目に確かめたとおり。
- 5(既定のトーン (b) `muted`): 推奨は変えない。ただし m1 の直しが前提になる(直さないと、文書の図で既定の矢羽根と薄くした矢羽根が同じ色)。`day` の図で 1.44:1 と淡いことは、決定 5 と D4 にすでに書かれていて、オーナーが比べられる。

推奨を変えるものは無い。

## 判定

収束(Blocker 0 / Major 0 / Minor 2 / nit 3)
