# PR #759 review (Opus, round 3)

対象: base `origin/main` @ `3d6a9b7b` … head `docs/adr-0147-deck-table-full-width` @ `b8a24bd8`(ADR 0147、提案)

## 結論

2 回目の指摘はすべて ADR に反映された。inset を図ごとの値にして `DeckFigure`・`present` の図・エッジの `deckFigure` で渡す形(D2)は、`planDeckLayout` が図の `{w, h}` しか受け取らない今の作り(`lib/deck-layout.ts:141`・`:195`)に合う。`.ts` の `canvas`・`slide`・`fill` の図と U1 の段・マスの図を inset 0 にしたので、確かめ方の「`'fill'` と同じ位置」とも食い違わなくなった。D8 を `lib/rules.ts` の図の規則にしたのも、今の `deck-fill-width`(`lib/rules.ts:149`・`:323`)と同じ形で正しい。Node の `cfg.accept` にデッキと案件の `accept` が入っていることも確かめた(`lib/deck-plan-node.ts:37`、`lib/present/render-deck.ts:79`)。

手で確かめた数:

- 理由 1 の k: 1168 ÷ 940 = 1.24255、1168 ÷ 932 = 1.25322。比べる相手との比は 1.00858 で、確かめ方の書き方に合う。
- 理由 1 で 2. が走らないこと: W' = floor(1168 ÷ 1.25322) + 8 は 939 か 940(浮動小数による)。どちらも W' > 940 ではないので描き直さない。2 回目の n1 の直し(W' > W)が効いている。
- 例はすべて作り話で、公開リポジトリとして問題なし。

ただ、直しで足した仕組みに 4 つの穴が残る。inset を引く幅が「描く関数が返す幅」だけでは足りない(m1)。`figureReserve` に `'full'` の slot を足す D6 は、D3 の「`work.simplified` では広げない」と食い違い、要らない作業になる(m2)。MCP の `render_deck` は `pptx-deck-edge-core.ts` を通らない(m3)。背景のある図(dark)では、図の外枠をスライドの余白へはみ出させると、塗った板も余白に出る(m4)。どれも Minor で、ADR の文を少し直せば済む。converged: yes(Blocker 0・Major 0)。

## 前の round

| 指摘 | 状態 | 見たこと |
| --- | --- | --- |
| 2 回目 M1 | 直った | inset を図ごとに持たせ、余白を 0 にした図だけ `PAD_FLOOR`。U1 に `lib/pptx/deck.ts`。ただし、inset を引く幅の範囲が足りない(m1) |
| 2 回目 m1 | 直った | 理由 1 の高さを 1.2532 ÷ 1.2426 倍と書いた。数も合う |
| 2 回目 m2 | 直った | 図の規則(scope `'diagram'`)、Node は `cfg.accept`、エッジは `written.accept`。MCP で警告がどこへ届くかは別の穴(m3)。規則の登録先の一覧は n3 |
| 2 回目 n1 | 直った | W' > W のときだけ組み直す。W をどの幅とするかは n1 |
| 2 回目 n2 | 一部 | 「6 か所と `figureReserve` の slot」と書いた。ただ、slot を足すこと自体が要らない(m2) |
| 2 回目 n3 | 直った | 2. の k は、ラベルを大きくした図の k |

## 指摘

### m1 (Minor): inset を引く幅が「描く関数が返す幅」だけでは足りない。図の幅の数え方も 2 通りになる

- D2 の 4 つ目(「これらは変えず、描く関数が返す幅を `laidOut.width` − 2 × inset にして、どれも同じ幅で比べる」)。
- 根拠: k を求める 3 つの関数に渡る幅には、描く関数を通らないものがある。
  - `growFigure` の `first` と `redraw` は、Node では `sized`(`lib/deck-render-figure.ts:18`)が、エッジでは `drawn`(`lib/pptx-deck-edge-core.ts:47`、`:91`)が作る。どちらも描く関数ではない。
  - `fillWidthNote` の `written` は、Node では `fillWidthWarning` がその場で作り(`lib/deck-render-figure.ts:142`)、エッジでは `fillWidth` がその場で作る(`lib/pptx-deck-edge-core.ts:104`)。
  - Node の `fillWidthWarning` の比べる描画は、`renderDeckFigure` をもう一度呼ぶ(`lib/deck-render-figure.ts:143-144`)。このとき `fill` も `fit` も渡らない。`pad.x: 0` を `renderDeckFigure` の中で `full` のときだけ当てる作りにすると、比べる図は余白 20 のままになる。そうなると、余白 0 の `written` と、余白 20 の探索の図を比べることになる。
  - `fillSearch` と `wideSearch` は、返る幅を k のほかに、組む幅との比べにも使う(`lib/deck-layout.ts:752` の `width <= from.w`、`:800` の `width >= first.w`)。返る幅を 8 小さくすると、この比べの意味が「組む幅」から「中身の幅」に変わる。たとえば案件の `preset` で幅 1056 になった `.ts` の図は、最初の図の幅が 1048 と返る。すると `wideWidths` の 1056 を「より広い」とみなして、同じ幅をもう一度描く。
  - その結果、探索の側は中身の幅(inset を引いた幅)で数え、`DeckFigure` の側は外枠の幅と inset で数える。数え方が 2 通りになり、片方を取り違えると inset を 2 回引く。
- 直し方: D2 に次のように書く。「`pad.x` を 0 にするのは、図の spec(と `.ts` の図の写し)を `renderDeckFigure`・エッジの `plan` の入口で 1 回だけ変える。そうすれば、探索・ラベルを大きくする描画・`deck-fill-width` の比べる描画・2. の描き直しが、どれも同じ図を描く。k に渡す幅は、1 つの関数(たとえば `contentSize(laidOut, inset)`)だけで作る。使う所は `sized`、`drawn`、`fillSearch` に渡す関数、`fillWidthWarning` と `fillWidth` の `written`」。`fillSearch` の 2 つの幅の比べ(`:752`・`:800`)は、中身の幅に 2 × inset を足して組む幅に戻して比べる、と書く。または、ここだけ inset を受け取って比べる、と書く。U1 の確かめ方に「`'full'` のスライドで `deck-fill-width` が出る/出ない境が、`pad: {x: 0}` を書いた `'fill'` と同じ」を足す。

### m2 (Minor): `figureReserve` に `'full'` の slot を足す(D6)のは、D3 と食い違い、要らない

- D6 の 3 つ目(「`'full'` の slot を足し(幅を書いた図も slot 0 でなくなる)、`bench/edge-budget` で係数を測り直す」)、D1 の「7 か所目の `figureReserve` は置き換えでなく slot を足す」、D3 の最後(「`work.simplified` の後は 2. をしない」)。
- 根拠: `figureReserve` の係数は「簡略化した後のデッキの描画の中央値」(`lib/edge-deck-work.ts:4-7`)で、まだ描いていないスライドを簡略化して描くときの見積もりにだけ使う。見積もるのは簡略化していない間だけ(`lib/pptx-deck-edge-core.ts:190-193`)。D3 では、簡略化した後は 2. をしない。そのため、簡略化した `'full'` の図は `'fill'` と同じ探索だけをする(`pad.x: 0` は描く回数を変えない)。幅を書いた図は 1 回描くだけで、今の slot 0 と同じ。今のスライドが 2. の分だけ重くなるのは、`work.check()` が上限に届いたときに簡略化へ切り替えて受け止める(`:202-214`)ので、見積もりは要らない。
- 直し方: D1 の置き換えを 7 か所にする(`figureReserve` も `searchesWidth(fit) ? 2 : 0`)。D6 の slot を足す話と測り直しを消し、次のように書く。「見積もりは簡略化した描き方のものなので、`'full'` は `'fill'` と同じ slot。2. の分は、今のスライドの作業量として数える」。U1 の `lib/edge-deck-work.ts(slot と係数)` も「判定の置き換え」に直す。

### m3 (Minor): MCP の `render_deck` は `pptx-deck-edge-core.ts` を通らないので、`deck-full-width` はデッキを書くモデルに届かない

- D6 の 2 つ目(「エッジの `pptx-deck-edge-core.ts`(MCP の `render_deck`・`export_deck_pptx`)」)、D8、背景の「HTML のデッキ・`serve`・`site`・PowerPoint・MCP のどれもこの置き方を使う」。
- 根拠: このリポジトリの `lib/pptx-deck-edge-core.ts:53-56` には、`deckReview` が「図を自分で描く呼び手(MCP の render_deck)」のためにあると書いてある。MCP 側(svg-diagram-mcp-plugin の `src/deck.ts` の `drawDeck`)は、スライドの図を 1 つずつ `renderSpecEdge` で描く。図は文書の幅で描かれ、`fit` を見ず、`planDeckLayout` も使わない。`renderDeckPptxEdge` を呼ぶのは `export_deck_pptx` だけで、このツールは `visibility: ['app']`(viewer のボタン)なので、`warnings` は viewer の結果の文に出るだけで、モデルには届かない。つまり MCP では、`fit: 'full'` は書き出した .pptx にしか効かず、広げられなかったことはモデルに知らされない。今の `deck-fill-width` も同じ。
- 直し方: D6 の括弧を「MCP の `export_deck_pptx`(`render_deck` は図を文書の幅で 1 つずつ描くので、`fit` は効かない)」に直す。D8 に「MCP では、`deck-full-width` は `export_deck_pptx` の viewer への結果にだけ出る(`deck-fill-width` と同じ)」と書く。モデルに知らせたいなら、MCP の `render_deck` の見直しとして、オーナーの決めること(または MCP 側の別の作業)に回す。

### m4 (Minor): 背景のある図(dark)では、余白へはみ出した 4k px に塗った板が出る

- D2 の 3 つ目(「そこには線も文字も無い(図の余白)」)と 6 つ目(ADR 0122 の余白の検査に線も文字も当たらない)、確かめ方の「Claude Slides への書き出しで、新しい余白の警告が出ない」。
- 根拠: 背景を持つ図では、図の外枠いっぱいに板を敷く。
  - PowerPoint: `lib/pptx/deck.ts:131-133` が `rectShape(…, 'figure background', x0, y0, fw, fh, bg)` を置く。段の図は `:173` と、その後の板。
  - スライドの SVG: `lib/present/slide-svg.ts:61-64` が dark の図に `place.x`・`place.w` の `<rect>` を置く。
  - 背景を出すのは、色を塗り替えた図で、透明でないか dark のとき(`lib/pptx/slide-core.ts:96`)。
  
  inset で外枠が x = 56 − 4k から幅 1168 + 8k になると、この板も見出しの左端より 4k px(k = 1.25 で 5px)左に出る。ADR 0122 の書き出しは、塗った部品(`painted`)が余白にかかると警告する(`lib/slides/export.ts:89-91`、`lib/slides/write.ts:15`・`:94`)。そのため、dark の表のスライドでは確かめ方の「新しい余白の警告が出ない」が落ちる。
- 直し方: D2 に「背景の板は、図の外枠でなく中身の矩形(x0 + inset × k、幅 fw − 2 × inset × k)に敷く」と書く(PowerPoint とスライドの SVG の 2 か所。U2 なら段の板も)。または、はみ出しを受け入れて、ADR 0122 の確かめを「light の図では警告が出ない。dark の図では余白の警告が出る」に直す。どちらにしても、確かめ方に dark の表のスライドを 1 つ足す。

### n1 (Nit): 2. の「W' > W」の W は、組む幅でなく描いた図の幅にする

- D3 の 1.・2.、D4(「書いた幅を W として」)。
- 根拠: `.ts` の `diagram({width: 'fit'})` は、組む幅 940(`lib/dsl/diagram.ts:89-91`)のまま、描いた図の幅が中身に合わせて狭くなる(`lib/layout-fit-width.ts:8-16`)。W を 940 とすると、たとえば描いた幅 700 で上限 1.5 に届いた図は W' = 786 < 940 となり、広げない。広げようとしていないので、3. で落ちることもなく `deck-full-width` も出ない。`fit: 'full'` を書いても何も起きず、何も知らされない。
- 直し方: D3 の 2. の W を「1. の図の描いた幅(`laidOut.width`)」と書く。広い幅で描き直すと `fitWidth` は外れる(`lib/deck-render-figure.ts:42`)ので、W' で組まれる。

### n2 (Nit): 「スライドに書いたときだけ」を、描く所がどう知るかが書かれていない

- D8 の 2 つ目。
- 根拠: 描く 3 か所が受け取るのは、受け継ぎを済ませた `fitOf(deck, s)` だけ(`lib/deck-plan-node.ts:76`、`lib/present/render-deck.ts:156`、`lib/pptx-deck-edge-core.ts:144`)。デッキから受け継いだのか、スライドに書いたのかは、そこでは分からない。
- 直し方: D8 に「描く所は `slide.fit === 'full'`(書いた値)を別に受け取って、出すかどうかを決める」と 1 行足す。

### n3 (Nit): 図の規則の登録先が `lib/rules.ts` だけになっている

- U1 の 3 つ目(「`lib/rules.ts` に図の規則 `deck-full-width`」)。
- 根拠: `deck-fill-width` は `lib/rules.ts:149`・`:323` のほかに、`lib/rule-ids.ts:8` と `test/rule-locations.test.ts:237`・`:349` にもある(id の一覧と、どこで出るかの一覧)。
- 直し方: U1 の触るファイルに `lib/rule-ids.ts` と `test/rule-locations.test.ts` を足す。

## 数

- Blocker: 0
- Major: 0
- Minor: 4(m1 inset を引く幅が描く関数の外にもあり、数え方が 2 通りになる。m2 `figureReserve` の `'full'` の slot は D3 と食い違い、要らない。m3 MCP の `render_deck` は edge core を通らず、警告がモデルに届かない。m4 dark の図の背景の板が余白へはみ出す)
- Nit: 3(n1 W は描いた図の幅。n2 スライドに書いたかを描く所が知る道。n3 規則の登録先)

## 判定

承認してよい(Minor の直しを条件に)。m1〜m4 は ADR の文を数行直せば済み、設計の向きは変わらない。オーナーに出す前に、m2(D6 を簡単にする)と m3(MCP で効く範囲を正しく書く)は直してほしい。m1・m4 は、決定にするときに D2 に書き足せばよい。converged: yes。
