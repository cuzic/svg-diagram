# ADR 0149 レビュー(Opus、3 回目)

## 対象

`docs/adr/0149-box-quotes.md`(ブランチ `docs/adr-quotes-block-arrows`、7d4bd286。2 回目の指摘を直した版)。
あわせて、同じコミットの `docs/adr/0150-block-arrow.md` の変更(2 回目で収束済み)に新しい Major が無いかだけを見た。

読んだコード:

- 空き: `lib/layout-metrics.ts`(`unusedSpace` の中の `judge`・`judgeBox`、`textBottom`、`STAMP_STRIP`・`UNUSED_MIN_PX`・`UNUSED_MIN_RATIO`)、`test/layout-metrics.test.ts`(「a stamp strip under the content is not free room」)
- 札の位置: `lib/emit-box-frame.ts`(`stampGeometry`)、`lib/layout-box-like.ts`(箱の高さの式)、`lib/layout-util.ts`(`STAMP_H`・`STAMP_GAP`・`stampLineH`)
- 枠の中の文字: `lib/inventory-boxes.ts`(`framedBoxText`・`BOX_STROKE_HALF`)、`lib/framed-text.ts`、`lib/types/inventory.ts`
- 字の大きさ: `lib/band-text-sizes.ts`(`ownRunSizes`・`childRuns`)、`lib/bands/*.ts` の `textSizes`、`lib/row-output.ts`、`lib/core.ts`(`textSizesOf` → `slide-min-text`・`doc-small-text`・`analyzeFit`)
- 言葉: `lib/term-rules.ts`(`TEXT_KEYS`・`locatedTexts`)、`lib/deck-rules.ts`(`specTexts`・D9 の呼び出し)
- PPTX: `lib/pptx/prims.ts`(`geomShapeXml`・`outlineGeomXml`・`boxTextXml`)、`lib/pptx/fill.ts`(`outlineHolder`)
- 0150 の分: `lib/band-def.ts`(`selfDimming`・`diagramFindings`・`children`・`definedNestedBandsOf`)、`lib/emit-spotlight.ts`(`applySpotlightWith`・`dimBandSvg`)、`lib/spotlight-core.ts`、`lib/tokens.ts`(`PALETTE.border`)、`lib/types/index.ts`(`LaidOutDiagram`)

## 2 回目の指摘の確かめ

| 指摘 | 判定 | 根拠 |
| --- | --- | --- |
| M1(下に寄せた帯の空き) | 直った | D4・決定 4・U1 が「中身の下端は帯の置き場所によらず声の帯の下端。下に寄せたときの本文と帯の間は `stamp` と同じく数えない」でそろった。コードの `judge` は `free = 枠の下端 − max(contentBottom, stamped ? 枠の下端 − STAMP_STRIP : 0)` で、`judgeBox` が渡す `contentBottom`(今は `textBottom(b)`)を `max(textBottom(b), 声の帯の下端)` にすれば、(a) では帯の下端が枠の下端 − `padY`(− 札の帯)に来るので空きは最大でも `padY` 程度になり、48px に届かない。`stamp` の扱い(本文と札の間を数えない)と同じ結果になり、矛盾は消えた。ただし U1 の 2 つ目の場合の書き方に残りがある(下の m1) |
| m1(デッキの検査は U1 で試せない) | 直った | D4 と U2 に移った。`specTexts` は NOT_TEXT の否定の一覧で歩くので、`board` の箱が `quotes` を持てば足さずに拾い、`at` は `parts[i]….quotes[j]` の形になる。D9 の呼び出しで `.quotes[` を外す方法はそのまま作れる(今のリポジトリに `quotes` という欄を持つ spec の部品は無いので、誤って外すものも無い) |
| m2(inventory と字の大きさ) | 直った(字の大きさに残り) | `framed-text` の `frame` は本体から 0.75px 内側・4 辺 `ruled` と決まり、`framedBoxText` の `BOX_STROKE_HALF` と同じ考え。`text-crosses-rule` は `lib/framed-text.ts` にあり、U1 の変異は作れる。左右 10px の余白は `text-near-rule`(2px 未満)にもかからない。`textSizes` は箱が図の最上位のときだけ効く(下の m2) |
| m3(0077 D7 の読み方) | 直った | 背景の表と決定 5 が「0077 は PPTX を絵とし、ネイティブは後の ADR。D7 は材料だけ」になり、決定 5 は `quotes` だけの決定になった |
| m4(`balloon({quotes})`) | 直った(置き場所に残り) | D1 に注がある。ただし注は 0149 の中だけにある(下の m3) |
| n1(`stroke-linejoin`) | 直った | D3 |
| n2(README の一覧) | 直った | D4 |

PPTX は、`boxTextXml` が行を絶対の `y` で置き、上の余白を `top(first) − r.y` で出して `anchor="t"` にするので、`rect` をしっぽを含む外接矩形にしても字の位置はずれない。D3 の `geomShapeXml(…, outlineGeomXml(svgPathSteps(d).steps, rect), …)` は `outlineHolder` と同じ使い方で、署名も合う。

## 結論

2 回目の Major(空きの数え方)は、コードの `judge` と照らして直った。新しい Blocker と Major は無い。
残りは Minor 3 つ: U1 の空きのテストが、オーナーが決定 4 で (b) を選ぶと逆になる書き方であること、`row`・`grid` の中の箱の声の字の大きさが `slide-min-text` に届かないこと、0077 への注が 0149 の中にしか無いこと。どれも実装を止めない。

## 指摘

### m1(Minor): U1 の空きの 2 つ目の場合は、決定 4 が (a) のときだけ成り立つ

- 節: U1(`layout-unused-space` の項)、決定 4
- 問題: U1 は「row で 200px に引き伸ばされた声の箱(帯はオーナーの決めた位置)で出ない」と書く。D4 の数え方(中身の下端は帯の下端)では、(a) なら帯が枠の下端に寄るので出ないが、(b)(帯は本文のすぐ下)なら、帯の下に引き伸ばしの空きがそのまま残る。題名と本文 1 行・声 1 行で中身が約 110px なら、200px の箱の空きは約 90px(45%)で、48px と 40% の両方を越えて**出る**。(b) を選ぶと、このテストは仕様どおりの実装で落ちる。
  さらに、3 つ目の「同じ箱から `quotes` を外すと出る」の「同じ箱」は、1 つ目(引き伸ばされない箱。外すと箱が縮んで出ない)ではなく、2 つ目の引き伸ばされた箱のことだが、文からは読み分けにくい。
- 直し方: 2 つ目を「row で 200px に引き伸ばされた声の箱で、(a) なら出ない((b) なら帯の下の空きとして出る)」とし、3 つ目を「その引き伸ばされた箱から `quotes` を外すと出る」とする。

### m2(Minor): `row`・`grid` の中の箱の声の字は、`textSizes` に届かない

- 節: D4(字の大きさ)、U1(`textSizes` の項)
- 問題: D4 は `boxDefinition.textSizes`(`ownRunSizes`)に声の字を足す、と書く。ところが `row`(`lib/row-output.ts`)・`grid`・`areas`・`group-row` の `textSizes` は、子の箱の定義の `textSizes` を呼ばず、`childRuns`(子の `wrappedRuns` の大きさ)を直接読む(`lib/band-text-sizes.ts`)。依頼の使い方の中心(2 列・3 列の row に並べた段)では、声の字の大きさが `slide-min-text`(既定 24px)・`doc-small-text`・`analyzeFit` に渡らない。デッキの図で `note` の 14px を倍率で上げても 24px に届かない場合を見逃す。`stamp` も今同じ見逃しがある(この ADR が作ったものではない)が、声は札より字が多く、読ませる文なので影響が大きい。
  なお `ownRunSizes` は `caption`・`banner`・`swimlane` も使うので、`ownRunSizes` そのものに足すのではなく、`boxDefinition.textSizes` を `ownRunSizes` + 声の字の関数に替える形になる。
- 直し方: D4 に「`childRuns` も子の箱の声の字を返す(子が `quotes` を持てば `roles.note` を足す)」と書く。U1 の項を「`textSizes` が声の字の大きさを返す。図の最上位の箱と、row の子の箱の両方で」にする。

### m3(Minor): 0077 への注が、0077 を実装する人の読む所に無い

- 節: D1(ADR 0077 への注)
- 問題: D1 は「0077 の文は変えず、この注を 0077 の U2 のタスク仕様に写す」と書く。AGENTS.md は、作業の前に「担当する ADR と、その `*-opus-review-round*.md`」を読む、と決めている。0077 U2 のタスク仕様を書く人も、実装する人も、0149 を読む決まりは無い。0149 の U1 が先に入れば、`quotes` は `BOX_KEYS` にあるので、0077 U2 が今の受けない欄の一覧のまま作られると `balloon({quotes})` を黙って受ける(2 回目 m4 の筋書きそのもの)。
- 直し方: 0149 を決定にするとき、0077 の「状態」か「関連」の行に 1 行(「ADR 0149 の `quotes` を `balloon()` の受けない欄に足す」)を足す、と D1 に書く。0077 の決定の中身は変えないので、承認済みの ADR の文を書き換えることにはならない。

### n1(nit): (a) のときの帯の下端の位置

D2 は帯の基点を決定 4 に任せ、決定 4 (a) は「`stampGeometry` と同じく枠の下端から位置を出す」とだけ書く。高さの式(本文 + 上下の `padY` + 声の帯 + 札の帯)からは、帯の下端は「枠の下端 − `padY` − 札の帯(`stamp` があれば `stampH + STAMP_GAP`)」と読めるが、`stampGeometry` は下の `padY` を挟まずに枠の下端から 6px で出すので、倣うと `padY` を落としかねない。(a) に決まったら、`quoteGeometry` の帯の下端を式で 1 行書く。

### n2(nit): U1 に無い小さな確かめ

D1 の「`\n` は改行」、D3 の PPTX の `wrap="none"`、D3 の `stroke-linejoin="round"` は、U1 の一覧に無い。どれも 1 つの assert で済むので、SVG・HTML・PPTX の項に足すとよい。`quotes` と `stamp` を両方持つ箱の `layout-unused-space`(`max` の両方の項が効く場合)も 1 つあると、`judgeBox` の変更の変異を拾いやすい。

## U1・U2 のテストの一覧について

D1〜D4 の決定のうち、テストの項目が無いのは n2 の 3 点と m2 の row の場合だけで、ほかはすべて U1・U2 のどれかの項目に対応する。どの項目も、今のコードの道具(`layoutMetrics`、`boxItems`、`framedTextFindings`、`textSizes`、PPTX の XML、`deckFindings`)で作れる。m1 だけは、オーナーの決定 4 を待ってから期待値を決める必要がある。

## ADR 0150 の 7d4bd286 の変更について

新しい Major は無い。コードと照らした結果:

- `selfDimming` と `PALETTE.border`: `spotlighter.renderBand`(`lib/spotlight-core.ts`)は `band.dim && !def.selfDimming` のときだけ `dimBandSvg` を通すので、`selfDimming: true` で `emit` が `laid.dim` を読めば、塗りは帯の側で決まる。`dim` の hook の無い帯は `applySpotlightWith` で「`h` を持ち、focus の矩形の中に無ければ薄く」なり、`id` を持つ帯は `ownId` で focus に入れられる(D2 の「点けたいときは矢羽根に `id`」と合う)。`PALETTE.border` は `#e0d6c5` で、暗い配色では `DARK_PALETTE.border` に置き換わる。分岐は帯の定義の中の 1 つで、ラチェットに触れない。
- `block-arrow-alone`: `DiagramFindings` は `(diagram: LaidOutDiagram, stage?) => Finding[]` で、`LaidOutDiagram` は `DiagramData` を継ぐので入力の木(`bands`)を持つ。`definedNestedBandsOf`(`children` の hook)で降りれば、row の中の group の並びも見える。`[box, blockArrow, blockArrow, box]` で両方に出す決め方も、前後の最初の帯を見る作りと矛盾しない。
- 4 の倍数: `laid` を `{y: snapGrid(env.y), h: 32}`、返す `h` を 32 にすると、丸めで描く矩形が返した範囲より最大 2px 下に出るが、下の `gap`(16px)の中に収まり、次の帯とは重ならない。U1 の「上下とも 16 ± 4px」はこの作りで成り立つ。`geometryScale` の後に `snap4`、幅の範囲は切り下げ、で `canvas` の点が 4 の倍数になる。

## オーナーの決定の推奨について

- 1・2・3・5・6・7: 今の推奨でよい。
- 4: (a) でよい。決めたら、m1 の U1 の期待値と、n1 の帯の下端の式を書く。

## 判定

収束(Blocker 0 / Major 0 / Minor 3 / nit 2)
