# PR #759 review (Opus, round 2)

対象: base `origin/main` @ `3d6a9b7b` … head `docs/adr-0147-deck-table-full-width` @ `9cccde26`(ADR 0147、提案)

## 結論

1 回目の Major 2 件は直った。`searchesWidth` で置き換える場所の一覧(D1)は、`fit === 'fill'` で分けている所をすべて挙げている(`lib/deck-layout.ts:22`、`lib/deck-spec-core.ts:410`、`lib/deck-plan-node.ts:53`、`lib/present/render-deck.ts:109`、`lib/pptx-deck-edge-core.ts:115`・`:134`、`lib/edge-deck-work.ts:22`。ほかに無いことを grep で確かめた)。D3 の W' = floor(空きの幅 ÷ k) + 8 は整数になり、940 を境に spec の `width` と `widenDiagram` に分かれる(`lib/deck-render-figure.ts:43`・`:69` と同じ境)。手で確かめたこと:

- 理由 3 の数: 728 × 1.5 = 1092、表は 1092 − 2 × 20 × 1.5 = 1032px、x = 56 + (1168 − 1092) ÷ 2 + 30 = 124px。W' = floor(1168 ÷ 1.5) + 8 = 786、中身は 778 × 1.5 = 1167px(丸めのずれ 1px、k px 未満)。
- 図の左右の余白を 0 にしても、新しい指摘は出ない: 部品の見本 71 種(`partCatalog()`)を `pad: {x: 0}` と既定で描き比べ、`fillFlags` も problems も増えなかった。
- 線の太さの分の下限は `PAD_FLOOR = 4`(`lib/tokens.ts:370`、`lib/core.ts:150`・`:346`)。
- 例はすべて作り話で、公開リポジトリとして問題なし。

ただ、新しく入れた「inset」(D2)を、どの図に、どの計算に当てるかが決まっていない(M1)。今の書き方では、`fit` だけで決めると `.ts` の `canvas` の図と U1 の段の図が、ADR 自身の確かめ方と食い違う。また、確かめ方の比べる相手が inset で k が変わる理由 1 の表に合わない(m1)。D8 の規則の置き場所は、デッキの規則と `lib/rules.ts` を取り違えている(m2)。converged: no(Major 1)。

## 前の round

| 指摘 | 状態 | 見たこと |
| --- | --- | --- |
| M1 | 直った | D1 の一覧が `fit === 'fill'` で分ける所をすべて含む。U1 の段・マスは `'fill'` と同じ。数は「6 か所」でなく 7 か所(n2) |
| M2 | 直った | 背景に理由 3、D3 の 2. で floor と 940 の境。数も合う |
| m1 | 直った | `pad.x` はいつも 0。ただし D1 の「`canvas`・`slide`・`fill` の `.ts` は今のまま」と D2 の「`.ts` でもいつも 0」が食い違う(M1 に含めた) |
| m2 | 一部 | 線を x 56〜1224 にそろえる勧めは入った。その仕組み(inset)の持ち方が新しい穴(M1) |
| m3 | 一部 | 重さ・出し先・スライドに書いたときだけ、は決まった。規則の置き場所と `accept` の扱いが今の作りと合わない(m2) |
| m4 | 直った | `work.simplified` では 2. をしない。slot を足して測り直す |
| m5 | 直った | 段の W' > 940 と `'same'` の 2 巡目を D7 に書いた |
| m6 | 一部 | 比べる相手を `pad: {x: 0}` の `'fill'` にしたが、inset で k が変わる表に合わない(m1) |
| m7 | 直った | 背景・D4・Q3 に書いた |
| n1〜n3 | 直った | 「広い幅で組み直す」、`canvas` は `.ts`、0.5px の余裕 |

## 指摘

### M1 (Major): inset(と `pad.x: 0`)を当てる図と、それを使う計算が決まっていない
- D1(`.ts` の `canvas`・`slide`・`fill` の図は今のまま)、D2(`pad.x` は spec でも `.ts` でもいつも 0、`planDeckLayout` に inset を渡す)、D3 の 1.(k は inset を除いた幅で求める)、確かめ方(`.ts` の `canvas` の図は `'fill'` と同じ位置と大きさ、`deck.fit: 'full'` の 2 段のスライドは `'fill'` と同じ)。
- 根拠:
  - `planDeckLayout` が受け取るのは図の `{w, h}` と `fit` だけ(`lib/deck-layout.ts:141`・`:195`)。図の大きさは 3 か所で作られ(`lib/deck-plan-node.ts:58` の `DeckFigure`、`lib/present/render-deck.ts:113`、エッジの `deckFigure`)、2 か所で `planDeckLayout` に渡る(`lib/pptx/deck.ts:120`、`lib/present/render-deck.ts:158`)。`fit === 'full'` で inset を決めると、余白を 0 にしない `canvas` の図も 4k px 左へずれて 8k px 大きくなり、確かめ方の「`canvas` の図は `'fill'` と同じ」が落ちる。U1 の段の図(`renderDeckFigure` を `column` つきで通る)も、`fit` で `pad.x: 0` にすると `'fill'` と違う図になり、「2 段のスライドは `'fill'` と同じ」が落ちる。
  - k を求める式は、配置のほかに、探索(`fillSearch`・`wideSearch` の `scale` と `heightBound`、`lib/deck-layout.ts:735-736`・`:781-782`)、ラベルを大きくする判定(`growFigure` の `scaleOf`、`lib/deck-grow.ts:34`)、`deck-fill-width` の比べ(`fillWidthNote`)、段の幅の選び方(`chooseColumns`)にもある。D3 の 1. の「k は inset を除いた幅で」を探索だけに当てるのか、どれにも当てるのかが書かれていない。探索が inset なしの k を使うと、理由 1 の幅 940 の表で k = 1168 ÷ 940 になり、2. が W' = 948 で要らない描き直しをする(結果は同じだが描く回数が 1 回増え、エッジの作業量にも入る)。
  - U1 の触るファイルに `lib/pptx/deck.ts`(`DeckFigure` と `planDeckSlide`)が無い。
- 直し方: D2 に「inset は図ごとの値で、`DeckFigure`(と `present` の図、エッジの `deckFigure`)に `inset` を持たせて `planDeckLayout` の `figure` で渡す。`pad.x` を 0 にした図(1 枚の図のスライドで、幅を探せる spec と `.ts` の図)だけ `PAD_FLOOR`、ほか(`canvas`・`slide`・`fill` の `.ts`、U1 の段・マスの図)は 0」と書く。D3 の 1. に「探索の描く関数が返す幅を `laidOut.width − 2 × inset` にする(`fillSearch` 自体は変えない)。2. の k と 3. の確かめも同じ幅で」と書く。U1 に `lib/pptx/deck.ts` を足す。D2 の「`.ts` でもいつも 0」を「幅を探せる `.ts` の図は、書いた `pad.x` に関わらず 0」と直す。

### m1 (Minor): 理由 1 の表で、比べる相手と高さ・y が同じにならない
- 確かめ方の `test/pptx-deck.test.ts`(「高さと y が比べる相手と同じ」、比べる相手は `pad: {x: 0}` の `'fill'`)、D2(k = 空きの幅 ÷ (図の幅 − 2 × inset))。
- 根拠: 理由 1 の表(幅 940 を書いた 5 列 6 行)は幅で決まる。比べる相手の k は 1168 ÷ 940 = 1.2426、`'full'` の k は 1168 ÷ 932 = 1.2532 で 0.85% 違う。高さ 289 の表は 359.1px と 362.2px になり、上下の中央に置くので y も 1.5px ずれる。理由 2(高さで決まる)と理由 3(上限で決まる)は k が同じなので合う。
- 直し方: 理由 1 の表は「高さ = 比べる相手の高さ × (1168 ÷ 932) ÷ (1168 ÷ 940)」と書くか、比べる相手を外して「表の線が x 56・幅 1168、上下は空きの中央」で確かめる。

### m2 (Minor): `deck-full-width` の置き場所が、デッキの規則と `lib/rules.ts` を取り違えている
- D8(「デッキの規則として `lib/rules.ts` に登録する」「描く所でデッキの `accept` を見る道を、Node とエッジの両方に足す」)、確かめ方(「`accept` で消える」)。
- 根拠: デッキの規則は `lib/deck-rules.ts:11` の `DECK_RULE_DOCS`(と `lib/rule-ids.ts` の `DECK_RULE_IDS`、`test/rule-ids.test.ts:11`)にあり、`deckFindings` で出て、`accept` では消えずに info に下がる(`lib/deck-rules.ts:362`)。`lib/rules.ts` にある `deck-fill-width` は図の規則(`lib/rules.ts:149`・`:323`、scope `'diagram'`)で、描く所で出て、`accept` で消える(`lib/deck-render-figure.ts:128`)。D8 の中身(描いた後に出す、場所つきの警告、`accept` で消える)は後者の形。デッキの規則にすると、`figureAccept` がその id を図の `cfg.accept` から外す(`lib/deck-rules.ts:366-367`、`lib/deck-plan-node.ts:37`)ので、描く所で見えなくなる。
  図の規則にすれば、Node は今のまま `cfg.accept` に `deck.accept` と project の `accept` が入っている(`lib/deck-plan-node.ts:37`、`lib/present/render-deck.ts:79`)ので、`deck-fill-width` と同じ 1 行で済み、新しい道は要らない。要るのはエッジ(`lib/pptx-deck-edge-core.ts:98` は `accept` を読まない。`written.accept` は同じ関数の外側 `:59`・`:243` にある)だけ。
- 直し方: D8 を「`deck-fill-width` と同じく `lib/rules.ts` の図の規則(scope `'diagram'`)にする。Node は `cfg.accept` を見る。エッジは `written.accept`(`figureAccept` を通した値)を図を描く所へ渡す」と直す。

### n1 (Nit): 2. の「届いていなければ」を幅の比べで書くと、浮動小数で同じ幅を描き直すことがある
- D3 の 2.、確かめ方(「すでに中身の幅が空きの幅の図は描き直さない(描く回数 0)」)。
- 根拠: 幅で決まる図では k = R ÷ (W − 8) で、(W − 8) × k < R が浮動小数で真になることがある。R = 200〜1168、W = 320〜1400 の組で試すと 51,348 組(約 5%)で真になり、そのとき W' = W(同じ幅の描き直し)。1 枚の図のスライド(R = 1168)では起きなかったが、U2 の段・マスの空きの幅では起きる。
- 直し方: 2. の条件を「W' > W のときだけ組み直す」と書く。

### n2 (Nit): D1 と U1 の「6 か所」は 7 か所で、`figureReserve` は置き換えでない
- D1 の一覧は `maxScale`・`autoColumns`・`deck-plan-node`・`render-deck`・`pptx-deck-edge-core` 2 か所・`figureReserve` の 7 か所。`figureReserve`(`lib/edge-deck-work.ts:22`)は D6 のとおり `'full'` の slot を足すので、`searchesWidth` に置き換えるだけではない。「6 か所」を「6 か所と、`figureReserve` の slot(D6)」と直す。

### n3 (Nit): 2. の k が、ラベルを大きくした図の k か、1. の k かが書かれていない
- D3 の 2. と「ADR 0085 の 2 回目の描画は 1. の後に…2. と 3. は大きくしたラベルの図で」。`growFigure` は k が下がらないときだけ大きくした図を採る(`lib/deck-grow.ts:39`)ので、大きくした図の k' ≥ k。1. の k で W' を求めると、配置で k'' = 空きの幅 ÷ (W' − 8) ≈ k に戻り、大きくした分の一部が消える。対象は `concentric`・`venn`・`cycle` だけ(`lib/deck-grow.ts:9`)で表は関わらない。「2. の k は、大きくした図(があればその図)の k」と書く。

## 数

- Blocker: 0
- Major: 1(M1 inset と `pad.x: 0` を当てる図と、それを使う計算が決まっていない)
- Minor: 2(m1 理由 1 の表で比べる相手と高さ・y が合わない、m2 `deck-full-width` の置き場所がデッキの規則と `lib/rules.ts` を取り違えている)
- Nit: 3(n1〜n3)

## 判定

要修正。M1 を D2・D3・U1 に反映し(inset を図ごとの値にして `DeckFigure` で渡す、どの図に当てるか、探索の幅を inset を除いた幅にする)、m1・m2 を直せば、オーナーに出してよい。converged: no。
