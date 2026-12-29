# PR #770 review (Opus, round 1)

対象: base `origin/main` @ `fa4c8491` … head `feat/deck-fit-full-u2` @ `b5cb7970`(ADR 0147 U2: 段とマスの `fit: 'full'`。D7 と、段・マスに効く D2・D3・D8。issue #767 の 2)

## 結論

ADR の D7 は 3 つの経路すべてに入っていて、倍率の求め方も置き方と合っている。手で確かめたこと:

- 倍率: `columnScales` 1 つを `planColumns`・`planCells`・`stretchColumns` が使う。広げるときの空き(`figureRooms` の `box`)は、`planColumns`・`planCells` が置くときの `{w: 段の幅, h: contentH}` と同じ(`figureRooms` は図を `{w: 1, h: 1}` にして同じ `planDeckLayout` を通すので、見出しの高さ・`auto` の行の高さは図に左右されない)。図の幅は Node が `Math.max(96, laidOut.width)`、エッジが `plan.width` で、広げるとき(`measured`・`drawn`)と置くとき(`asDeckFigure`・`deckFigure`)で同じ値を使い、どちらも `contentWidth(w, inset)` で inset を除く。
- `'same'`: 広げる倍率は全段の最小 k。広げた段は W' − 8 = floor(空きの幅 ÷ k) なので、置き直したときの各段の k は k 以上(幅で決まる)で、高さの確かめ(h' × k ≤ 空きの高さ + 0.5)からも k を下回らない(0.5px の分を除く)。広げなかった段(inset 0・高すぎる・W' ≤ W)は元の k_j ≥ k のまま。だから置き直した最小は k とほぼ同じで、各段の線は段の端に届く。試した 3 段(図・文・幅 700 を書いた図、`'same'`)でも、エッジ・CLI・serve が同じ位置になった。
- 経路: Node の固定の比(`renderFigure` → `widenColumnFigures` → `finish`)・自動の比(`growColumnFigure` → `widenColumnFigures`)、serve の両方、エッジの両方(`plan` → `widenColumns`、`grow` → `widenColumns`)で、ラベルを大きくした `textSize`・`name`(#764)・inset が描き直しに渡る。940 を越える W' は Node が `wide`、エッジが `drawAt` の `at > 940` で `widenDiagram` に渡る。自分で試した `.ts` の段(幅を書かない表・`width: 600` の表・`canvas` の図と `'same'`)と `areas` のマスで、CLI と serve の線の端が段・マスの端(56・437.3・461.3・1224 など)に 0.4px 以内でそろった。`canvas` の段は広げず、`'same'` の倍率(0.447)には数えられていた。
- 失敗した段: Node は errors で止まり、serve は `drawn.includes(null)` で広げずに止まり、エッジは issues で止まる。どれも描いた結果を出さないので、`'same'` の最小から外れても害は無い。
- エッジの作業量: `work.simplified` の後は `widenColumns` がすぐ返る(試すと段の線は x 60px のまま、`'fill'` より広く `'full'` より狭い。inset 4 の分だけ)。広げる途中で `LayoutBudgetReached` が投げられても、スライドごとのやり直しで受ける。
- `'full'` を書かないデッキ: `fullOf` が undefined のとき、`widenColumnFigures` は呼ばれず(`wide = []`)、`growColumnFigure` の inset は 0、`bareOf` は spec をそのまま返し、`columnScales`・`columnFigure` は main の式と同じ(`inset` が無ければ `contentWidth(w, 0) = w`、`FigurePlace` に `inset` が付かない)。Node の固定の比の警告は、`opts.warn` を呼ぶのが `finish` だけなので、段の順・1 つの段の中の順(fallback・fill-width・full-width・verdict・icon)とも main と同じ。
- `deck-full-width`: Node は `deck.slides[i]?.fit === 'full'`、エッジは `s.fit === 'full'`、`accept` は Node が `cfg.accept`、エッジが `figureAccept(written.accept)`。マスの treemap(`areas: ['a', 'b']`)で、エッジ・serve・`pptx-deck` の CLI の 3 つが同じ `slides[0].cells[0].figure: [deck-full-width] …` を出した。
- dark の段: PowerPoint の板は線の内側(テスト)。serve は板でなく図の地(`insetPage`)が x 4・幅 vw − 8 になっていた(2 段とも)。`slides` の書き出し(ADR 0122)で、`'full'` の段とマス(light と dark)に余白の警告は出なかった。
- issue #767 の 2: `withWidthFullHint` は `spec.ts` と `spec-selective.ts` の両方で、トップの `width` が `"full"` のときだけ文を足す。デッキの図の誤りも `slides[0].figure.width` に出る。
- `node --test test/deck-full-width.test.ts` は 15 件すべて通る。

大きな誤りは見つからなかった。指摘はテストの穴(m1・m2)と文の直し(n1・n2)。converged: no(Minor 2)。

## 前の round

なし。

## 指摘

### m1 (Minor): `'full'` で段の比を自動で選ぶこと(`autoColumns` の `searchesWidth`)を押さえるテストが無くなった
- `test/deck-full-width.test.ts:106-147`(U1 の「the deck's fit: 'full' leaves columns as fill draws them」を消した所)、`lib/deck-spec-core.ts:418`、`docs/adr/0147-deck-figure-full-width.md:201,211`。
- 根拠: U1 では、デッキの `fit: 'full'` の 2 段が `'fill'` と同じ XML になることを確かめるテストが、`autoColumns` の判定を押さえていた。そのテストを U2 のテストに置き換えたが、新しいテストは段の線の端と段の間 24px しか見ない。どんな比でも広げれば端に届くので、比を選ばずに 1:1 にしても通る。作業用の写し(リポジトリの外)で `autoColumns` を `fitOf(deck, slide) === 'fill'` に戻すと、`test/deck-full-width.test.ts` の 15 件はすべて通った。ほかに `'full'` の段を使うテストは無い(`grep`)。ADR の確かめ方は「`searchesWidth` を `fit === 'fill'` に戻すと、2 段のスライドのテストが落ちる」と言っているが、この呼び出し元についてはもう成り立たない。`'full'` で比を選ばなくなると、表の段は 1:1 のまま広がり、文字が小さくなる。試したデッキでは、自動で選ぶと 1:2(段の幅 381・763)になった。
- 直し方: `columnSlides` の 1 枚目(比を書かない 2 段)で、1:1 でない比が選ばれることを確かめる。たとえば、1 段目の線の右端(`a.x + a.w`)が 1:1 の境(56 + 572)から段の倍率 k px より離れていることと、同じ段を `'fill'` で描いたときの段の境(見出しの文字や段の見出しの x からわかる)と同じであることを確かめる。ADR の確かめ方の 2 行(201・211)は、置き換えたテストに合わせて書き直す(n2)。

### m2 (Minor): U2 で Node だけ・エッジだけが通る道のテストが無い(`.ts` の段、作業量を減らした後の段、CLI のマスの警告)
- `lib/deck-render-figure.ts:243-256`(`widenColumnFigures` の `c.source` → `sourceWidth` の道)、`lib/deck-render-figure.ts:223-233`(`growColumnFigure` の `.ts` の inset)、`lib/pptx-deck-edge-core.ts:177`(`widenColumns` の `work?.simplified`)、`lib/deck-plan-node.ts:91,103`(CLI の段・マスの `deck-full-width`)。
- 根拠: `columnSlides` は spec の図だけなので、`.ts` の段・マスを広げる道(`sourceWidth`、`insetOf` で `.ts` の `canvas` を 0 にすること、`'same'` で `canvas` の段を数えること)はどのテストも通らない。作業量を減らした後に広げないテスト(`:328`)は 1 枚の図のスライドだけで、`widenColumns` の `|| work?.simplified` を消しても落ちるテストが無い。`deck-full-width` のマスのテストはエッジと serve だけで、CLI(`deck-plan-node.ts` の `widenColumnFigures` を呼ぶ 2 か所)は試していない。dark の段のテストも、題は「pptx and serve; a column's too」だが、段については PowerPoint しか見ていない。どれも今は正しく動く(上の「手で確かめたこと」)が、片方の経路だけを壊す変更を止められない。D6 の「経路の一致」は段とマスでも確かめ方に入っている。
- 直し方: (1) `.ts` の表(幅を書かないものと `width` を書いたもの)を段に置いた `'full'` のスライドを、CLI と serve で描いて線の端を見る。`canvas` の段と `'same'` の組も 1 枚足す。(2) `once the edge simplifies …` のテストに、比を書いた 2 段のスライドを足し、`'fill'` に `pad: {x: 0}` を書いたものと同じ枠になることを確かめる。(3) treemap のマスのテストで、CLI の標準エラーにも同じ文が出ることを確かめる。(4) dark の段の serve の図の地(`<rect x="4" … width="vw − 8"`)を確かめる。

### n1 (nit): schema の `fit` の説明で、段・マスの図の線も「見出しの左端から強調の枠の右端まで」と読める
- `lib/deck-spec-core.ts:142,160`(`schema/deck.schema.json` も)。
- 根拠: 新しい文は「lays each figure … out again as wide as its room (the slide's, or its column's or cell's …) …, so a table's lines run from the heading's left edge to the callouts' right edge」。段・マスの図の線は、その段・マスの端まで(段の間は 24px 空く)で、見出しの左端から強調の枠の右端までではない。この説明は MCP やエディタでデッキを書く人が読む。
- 直し方: 「so a table's lines run from its room's left edge to its right (on a slide with one figure, the heading's left edge to the callouts' right edge)」のように、1 枚の図のときの話だと分かるようにする。`node scripts/schema.ts` で schema を作り直す。

### n2 (nit): ADR 0147 の D7・確かめ方が、実装とテストに合っていない所がある
- `docs/adr/0147-deck-figure-full-width.md:155,201,211`。
- 根拠: D7 は「`drawColumnFigure`・`growColumnFigure` にも、940 を越える幅を `widenDiagram` で渡す道を足す」と言うが、実装では 940 を越える幅は `widenColumnFigures`(Node)と `widenColumns` の `drawAt`(エッジ)が渡す。`drawColumnFigure`・`growColumnFigure` は `full` を受け取るだけ。確かめ方の「`deck.fit: 'full'` の 2 段のスライド(U1)で、段の幅と図の倍率が `'fill'` と同じ」は、このテストを消したのでもう無い(m1)。PR は状態の行だけを直している。
- 直し方: D7 の 1 文を「段・マスの図は全段を描いた後に `widenColumnFigures`・`widenColumns`(どちらも `stretchColumns`)で広げ、940 を越える幅は `widenDiagram` で渡す」に直す。確かめ方の U1 の 2 段の行は、m1 で足すテスト(`'full'` でも比を選ぶ)に置き換える。

Blocker 0・Major 0・Minor 2・nit 2
