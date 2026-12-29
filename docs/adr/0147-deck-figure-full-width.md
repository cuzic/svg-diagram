# ADR 0147: デッキの表をページの幅いっぱいにする(`fit: 'full'`)

- 状態: 実装済み（U1: 1 枚の図のスライド、PR #763。U2: 段とマス）。決定（2026-12-29、オーナーが「オーナーの決めること」の勧めをすべて採った: Q1 `fit: 'full'`、Q2 見出しと強調の枠の端にそろえる、Q3 width を書いた図にも効かせる、Q4 U1 の後に U2、Q5 MCP は別に起票）
- 日付: 2026-12-29
- 基点: `origin/main`(3d6a9b7b)
- レビュー: Opus 1 回目(`docs/reviews/pr759-round1.md`。Blocker 0・Major 2・Minor 7)、2 回目(`docs/reviews/pr759-round2.md`。Blocker 0・Major 1・Minor 2)、3 回目(`docs/reviews/pr759-round3.md`。Blocker 0・Major 0・Minor 4。収束)。下の「レビューで直したこと」
- 関連: ADR 0055(PowerPoint のデッキ)、ADR 0058・0059・0061(段組み、段の図の幅、段の幅の自動決め)、ADR 0060(`fit: 'fill'`)、
  ADR 0085(ラベルを大きくする)、ADR 0094(エッジの作業量)、ADR 0096(`areas`)、ADR 0106(`deck-fill-width` と幅の探し方)、
  ADR 0122(Claude Slides への書き出し)、
  `lib/deck-layout.ts`(`MARGIN_X`・`CONTENT`・`planDeckLayout`・`fillSearch`・`wideWidths`・`widenDiagram`・`maxScale`)、
  `lib/deck-render-figure.ts`、`lib/deck-plan-node.ts`、`lib/present/render-deck.ts`、`lib/pptx-deck-edge-core.ts`、`lib/edge-deck-work.ts`、
  `lib/deck-spec-core.ts`(`fit` の schema・`fitOf`・`autoColumns`)、`lib/pptx/deck.ts`、spec の `pad`、`PAD_FLOOR`(`lib/tokens.ts`)

## 背景

デッキを PowerPoint に書き出して使っている利用者から、表のスライド 2 枚を PowerPoint で手で広げた、という報告があった。

| | x(EMU) | 幅(EMU) | px(1px = 9525 EMU) |
| --- | --- | --- | --- |
| 書き出したまま | 770,106 | 10,651,787 | x 80.85、幅 1118.3 |
| 手で広げた後 | 368,504 | 11,125,200 | x 38.7、幅 1168.0 |
| スライド | 0 | 12,192,000 | 幅 1280 |

依頼は「デッキの表をページの幅いっぱいにする簡単な書き方(たとえば `width: "full"`)」。オーナーは作ることを認め、ADR から始める。

### 今の決め方(調べた結果)

- スライドは 1280×720px。左右の余白は `MARGIN_X = 56`、中身の幅は `CONTENT.w = 1168`(`lib/deck-layout.ts`)。
  見出し・リード・強調の枠(`callouts`)・出典・ページ番号・パンくずは、どれも x 56 から幅 1168 に置く。
  余白の値はこの 1 つだけで、段の間(`COLUMN_GAP = 24`)のほかに段階はない。
- 図の空き(`room`)は、見出し・リード・強調の枠・出典を置いた残り。幅は 1168、高さはスライドの文字で決まる。
- 倍率 k = min(空きの幅 ÷ 図の幅, 空きの高さ ÷ 図の高さ, 上限)。上限は `fill` で 1.5、`width` で 1.25。
  図は空きの中で上下左右の中央に置く(`planDeckLayoutInner`)。HTML のデッキ・`serve`・`site`・PowerPoint・MCP のどれもこの置き方を使う。
- `fit: 'fill'`(既定)は、幅を書いていない図を組む幅(940 と、それより狭い 827〜338、空きが広ければ 1056 と空きの幅)を探し、
  k が **1% 以上大きくなる**幅だけを採る(`fillSearch`)。幅を書いた図は探さない。
- 図の左右には図自身の余白(spec の `pad.x`、既定 20px)がある。これも k 倍される。

### 表が空きの幅に届かない 3 つの理由

1. **図自身の余白**: 幅 940・余白 20 の表を k = 1.2426 で描くと、図の外枠は 940 × k = 1168 で空きの幅いっぱいだが、表の線は左右に 20 × k = 24.85px 内側に入る。
   x = 56 + 24.85 = 80.85px(770,106 EMU)、幅 = 1168 − 2 × 24.85 = 1118.3px(10,651,787 EMU)。報告の「書き出したまま」と同じ。
   この数字は、spec に `width: 940` を書いた 5 列 6 行の表(見出し・出典あり)で再現する(レビューで確かめた)。報告の 2 枚は、幅を書いた図だった見込みが高い(Q3)。
   手で広げた後の幅 11,125,200 EMU は、ちょうど中身の幅 1168px だった(x は左に寄せすぎていて、右の余白が 73px 残っている)。
2. **高さで決まる表は横に伸びない**: 行の多い表は空きの高さで k が決まる。表の高さは組む幅で変わらない
   (試し: 5 列 6 行と 12 行の表を幅 940・997・1056・1168 で組むと、高さは 289・503 のまま)。
   幅を広げても k が大きくならないので、`fill` は 940 のままにし、左右が空く。試した 12 行の表は表の幅 1034.2px だった。
3. **上限で決まる短い表**: 行の少ない表は、`fill` が狭い幅(たとえば 728)で k = 1.5(上限)に届いて止まる。
   試し(見出しと出典だけ、5 列 3 行・6 行と 2 列 2 行の表)では、表は x 124px・幅 1032px で、左右に 68px ずつ空いた。
   どの理由になるかは、表の中身の文字と、スライドの見出し・リード・強調の枠の量で変わる。

spec に `pad: {x: 0}` を書くと 1 つ目はほぼ直る(試しで、幅を書いた 6 行の表が 1116.1px から 1157.6px に。下限 4px × k が残る)。
2 つ目と 3 つ目は直らない(高さで決まる表は 1053.8px → 1096.7px など、空きの幅に届かない)。

## 案

### 案 A: スライドの `fit` に `'full'` を足す(勧める)

`fit` は今も「図が空きをどう使うか」をスライドとデッキの両方で決める。そこに 3 つ目の値を足す。

- 良い所: 置き場所がすでにある(`slide.fit` が `deck.fit` に勝つ、表紙には書けない、`present` の覚える鍵に入っている)。
  schema は enum に 1 つ足すだけ。図の種類(JSON spec・`.ts`)に関わらず効き、段とマスにも同じ意味で広げられる。
  図は文書でも使うので、図の側にスライドの事情を持ち込まない。
- 悪い所: 依頼の書き方(`width: "full"`)と名前が違う。デッキ全体に書くと、表でない図も広い幅で組み直される
  (縦横比は変わらないが、箱の並びや間隔が変わる。高くなる図は D3 の確かめで今のまま)。

### 案 B: 図の spec に `width: "full"` を足す

- 良い所: 依頼の書き方そのもの。図を別のスライドへ動かしても付いてくる。
- 悪い所: spec の `width` は文書の図の幅(320〜940 の整数)で、`"full"` は文書・`render_diagram`・`build` では意味がない(どこかで断るか、無視するかを決める要がある)。
  `diagram({width})` も数だけなので、`.ts` の図には別の書き方が要る。spec を読む所(`specToDiagram`・`spec-selective`・schema・MCP の説明)すべてに、数でない値が入る。

### 案 C: 新しい欄 `slide.figureWidth: "full"`

- 良い所: 何をするかが名前で分かる。
- 悪い所: `fit` と同じことを別の欄で決めるので、組み合わせ(`fit: 'width'` と一緒など)の決まりが要る。段には `width`(幅の比)がすでにあり、名前が紛らわしい。

### 案 D: コードを書かず、`pad: {x: 0}` を案内する

- 良い所: 今日から使える。報告の 2 枚(理由 1)は、表の幅が 1168 − 8k ≈ 1158px(約 11,030,000 EMU。手で広げた幅の 99%)になる。
- 悪い所: 理由 2・3 は直らない。図ごとに書く要がある。

### 案 E: `fill` の既定を変える(k が同じなら広い幅を採る)

- 良い所: 書かなくても直る。
- 悪い所: 今の表のスライドがすべて変わる(golden も変わる)。理由 1 と 3 は直らない。オーナーが求めたのは「簡単な書き方」で、既定の変更ではない。

## 決定(勧める案: A。案 D は、実装まで利用者への案内として使う)

### D1: `fit: 'full'`

- `slide.fit` と `deck.fit` に `'full'` を足す(`'fill' | 'width' | 'full'`)。今と同じく、スライドに書いた値が勝ち、表紙には書けない(`NOT_ON_COVER`)。
- `'full'` は `'fill'` の探し方をすべて含む。今 `'fill'` かどうかで分けている所は、1 つの判定 `searchesWidth(fit) = fit !== 'width'`(`lib/deck-layout.ts`)に置き換える:
  `maxScale`、`autoColumns`(`lib/deck-spec-core.ts`)、`fit === 'fill' && room` の `lib/deck-plan-node.ts`・`lib/present/render-deck.ts`・
  `lib/pptx-deck-edge-core.ts`(2 か所)、`figureReserve`(`lib/edge-deck-work.ts`。D6)の 7 か所。倍率の上限は `fill` と同じ 1.5。
- U1 では、段・マスの図は `'full'` でも `'fill'` と同じに描く(段の幅の自動決めも幅の探索もする)。広げるのは U2(D7)。
- 効くのは、幅を探せる図(JSON spec と `.ts` の図)。`.ts` の `canvas`・`slide`・`fill` の図は今のまま(スライドの大きさで描く図で、組む幅を持たない。デッキの spec の図は `canvas` を書けない)。

### D2: 「いっぱい」の数

- 図の中身(図自身の左右の余白の内側)の幅を、空きの幅にそろえる。1 枚の図のスライドでは、表の線が x 56px(533,400 EMU)から幅 1168px(11,125,200 EMU)になり、
  見出しの文字の左端と強調の枠の左右の端にそろう。手で広げた後の幅と同じ。段とマスでは、その段・マスの空きの幅(D7)。
- 1 枚の図のスライドの、幅を探せる図(spec と、`canvas`・`slide`・`fill` でない `.ts`)は、左右の余白を 0 にする(`pad.x: 0` と同じ。線の太さの分の下限 `PAD_FLOOR` 4px は残る)。
  書いた `pad.x` に関わらず 0(`.ts` の図は書いたかどうかを区別できないため。README に書く)。上下の余白(`pad.y`)は変えない。
- 残る 4px × k は、スライドの余白の側にはみ出させる: 図の外枠は x = 56 − 4k、幅 = 1168 + 8k(k = 1.25 で x 51px)。そこには線も文字も無い(図の余白)。
- inset は図ごとの値にする。`DeckFigure`(`lib/pptx/deck.ts`)、`present` の図、エッジの `deckFigure` に `inset` を持たせ、`planDeckLayout` の `figure` で渡す。
  余白を 0 にした図だけ `inset = PAD_FLOOR`、ほか(`.ts` の `canvas`・`slide`・`fill` の図、U1 の段・マスの図)は 0 で、今と同じ置き方になる。
  `planDeckLayout` は幅の倍率を「空きの幅 ÷ (図の幅 − 2 × inset)」で求め、x を inset × k だけ左にずらす。
- `pad.x` を 0 にするのは、図の spec(と `.ts` の図の写し)を `renderDeckFigure`・エッジの `plan` の入口で 1 回だけ変える。
  そうすれば、探索・ラベルを大きくする描画・`deck-fill-width` の比べる描画(`fillWidthWarning` が呼び直す `renderDeckFigure` にも `full` を渡す)・2. の描き直しが、どれも同じ図を描く。
- k を求める式は、配置のほかに探索(`fillSearch`・`wideSearch`)、ラベルを大きくする判定(`growFigure`)、`deck-fill-width` の比べ(`fillWidthNote`)にもある。
  k に渡す中身の幅は 1 つの関数(`contentSize(laidOut, inset)` のような形)だけで作り、`fillSearch` に渡す描く関数、`growFigure` に渡す `sized`(Node)・`drawn`(エッジ)、
  `fillWidthWarning` と `fillWidth` の `written` のすべてで使う。`fillSearch` の中で返った幅を組む幅と比べる 2 か所(`from.w` と `first.w`)は、中身の幅に 2 × inset を足して組む幅に戻して比べる。
- 背景のある図(dark)の板は、図の外枠でなく中身の矩形(x + inset × k、幅 − 2 × inset × k)に敷く(`lib/pptx/deck.ts` と `lib/present/slide-svg.ts`)。余白へはみ出すのは、何も描かない部分だけになる。
- Claude Slides への書き出し(ADR 0122)は中身の矩形を写す。図の外枠は余白へ 4k px はみ出すが、そこは空の余白なので、余白の検査(警告)には線も文字も当たらない。U1 で確かめる。
- 余白に深く入る置き方(手で広げた後の x 38.7px のような)や、スライドの端までの置き方は作らない(Q2)。

### D3: 幅の決め方(探してから、広げる)

1. **探す**: 左右の余白を 0 にした図で、今の `fill` と同じ探し方(`fillSearch`)をする。図が自分の幅を書いていれば、その幅で描く(D4)。
   これで組む幅 W と倍率 k が決まる。k は D2 の inset を除いた幅で求める。ADR 0085 のラベルを大きくした図を採ったときは、その図の k。
2. **広げる**: W' = floor(空きの幅 ÷ k) + 2 × 4 を求め、W' > W のときだけ組み直す(中身の幅を比べると、浮動小数で同じ幅を描き直すことがあるため)。
   W は 1. の図の描いた幅(`laidOut.width`。`.ts` の `diagram({width: 'fit'})` では書いた幅より狭い)。広い幅で描き直すと `'fit'` は外れ、W' で組まれる。
   W' が 940 以下なら spec の `width`(整数)で、940 を越えるなら `widenDiagram`(ADR 0060 D7 と同じ内部の指定)で渡す。
   k はそのままにする。このため文字の大きさは 1. と同じで、小さくならない。丸めのずれは 1 回の floor(k px 未満)まで。
3. **確かめる**: 組み直した図が、空きの高さに入り(組み直した高さ × k ≤ 空きの高さ + 0.5px。高さが変わらない表で小数の誤差で落ちないように)、
   1. の図になかった検査の指摘(`fillFlags`)を出さず、配置できれば、それを採る。どれかが成り立たなければ 1. の図を採る(D8)。
- 表は、幅を広げても高さが変わらないか低くなる(折り返しが減る)ので、ほぼ必ず 3. を通る。理由 1・2・3 のどれでも、2. の W' は 1. の W より広い。
- 実装で分かったこと(PR #763 レビュー m4): 高さで決まって k < 1 の高い表(長い文の 20 行など)は、W' が 2000〜3000px になり、折り返しが減って低くなるので、空きの上下が大きく空く。k は変えないので文字は `'fill'` と同じ(小さくはならない)。U1 ではこのままとし、W と W' の間を探して k を上げるのは D9 の「必要になったら」に当たる。
- ADR 0085 のラベルを大きくする 2 回目の描画は、1. の後に今どおり行い、2. と 3. は大きくしたラベルの図で行う。
- エッジで作業量を減らした後(`work.simplified`)は、2. をしない(`deck-fill-width` の探し方と同じ)。

### D4: 自分の幅を書いた図

- spec の `width` や、`diagram({width})` を書いた `.ts` の図は、`fill` と同じく 1. の探し方をしない。書いた幅を W として k を決め、2. と 3. で広げる。
  `fit: 'full'` を書いたのはスライドの作り手で、幅いっぱいにしたいという意思がスライドの側にあるため。
  報告の数字は幅を書いた図で再現するので、ここで効かせないと、報告の 2 枚は直らない(Q3)。
- `deck-fill-width`(ADR 0106 D5)の警告は今どおり出す(幅を外すと、文字がもっと大きくなることを言う)。

### D5: 見出し・強調の枠・出典・ページ番号との関係

- 上下の空きは変えない。見出し・リード・強調の枠・出典の置き方、パンくず・進み具合の線・ページ番号(どれもスライドの余白の中か、空きの外)も変えない。
- 図は今どおり空きの上下の中央に置く。横は D2 のとおり、表の線が x 56〜1224 になる。

### D6: 描く経路

- 1 枚の図の置き方は `planDeckLayout` が決めるので、HTML のデッキ・`serve`・`site`・`pptx-deck` の図の位置は同じ式から出る。
- 広げる処理は、図を探す所 3 か所に入れる: Node の `renderDeckFigure`(`deck-plan-node.ts` と `present/render-deck.ts` が呼ぶ)、
  エッジの `pptx-deck-edge-core.ts`(MCP の `export_deck_pptx`。`render_deck` は図を文書の幅で 1 つずつ描くので、`fit` は効かない)。広げる処理そのものは `lib/deck-layout.ts` の純粋な関数 1 つにする
  (`fillSearch` と同じく、描く関数を受け取る)。
- エッジの作業量の見積もり(`figureReserve`、ADR 0094)は簡略化した描き方のもので、簡略化した後は広げない(D3)。そのため `'full'` は `'fill'` と同じ slot で、判定を `searchesWidth` に置き換えるだけ。2. の描き直しは、今のスライドの作業量として数える。

### D7: 段とマス(U2)

- `columns` と `areas` の図は、段・マスの空きの幅で D3 と同じことをする。段の幅の比の選び方(`chooseColumns`、ADR 0061)は変えず、選んだ後に図ごとに 2. と 3. を行う。
- 段の k は 1 より小さいことがあり、W' が 940 を越えうる。段・マスの図は全段を描いた後に `widenColumnFigures`(Node)・`widenColumns`(エッジ)で広げ(どちらも `lib/deck-layout.ts` の `stretchColumns`)、940 を越える幅は `widenDiagram` で渡す(実装で決めた形、PR #770)。
- `columnScale: 'same'` では、そろえた k が `planDeckLayout`(`planColumns`)で初めて決まる。全段を描いて k を求めた後に、その k で各段を広げる 2 巡目を描く。

### D8: 広げられなかったとき(`deck-full-width`)

- 警告 `deck-full-width` を出す:
  「幅いっぱいに広げると<高さが空きに入らない | 新しい指摘(規則 id)が出る | 配置できない>ので、広げずに描いた」。
  広げられたかは描いた後にしか分からないので、`deckFindings`(描く前のデッキを見る)ではなく、図を描く所(D6 の 3 か所)でスライドの警告として出す
  (`slides[i].figure` の場所つき。U2 の段は `slides[i].columns[j].figure`、マスは `slides[i].cells[k].figure`)。`deck-fill-width` と同じく、`lib/rules.ts` の図の規則(scope `'diagram'`)にする
  (デッキの規則 `DECK_RULE_DOCS` にすると、`figureAccept` が図の `accept` から外し、描く所で見えなくなる)。
- 出すのは、スライドに `fit: 'full'` を書いたときだけ。描く所は、受け継いだ後の `fitOf` の値とは別に、スライドに書いた値(`slide.fit === 'full'`)を受け取って決める。デッキの `fit` から受け継いだときは出さない(`treemap`・`cycle`・`venn` など、広く組むと高くなる図は多く、デッキ全体に書いた人に毎回言わない)。
- デッキの `accept`(`deck.accept`)で許容できる。Node は今の `cfg.accept`(デッキと案件の `accept` が入っている)を見るだけでよい。
  エッジは今、図を描く所で `accept` を読まない(`deck-fill-width` も黙らせられない)ので、`written.accept`(`figureAccept` を通した値)を図を描く所へ渡す道を足す。
- MCP では、`deck-full-width` は `export_deck_pptx` の viewer への結果にだけ出る(`deck-fill-width` と同じ)。デッキを書くモデルには届かない(Q5)。

### D9: しないこと

- 図の spec に `width: "full"` を足すこと(案 B)。
- スライドの余白に深く入る置き方、スライドの端までの置き方(D2)。
- `fill` の既定を変えること(案 E)。
- 広げたときに高さが入らない図で、W と W' の間を探すこと。必要になったら `wideSearch` の二分探索を使う(今は `deck-full-width` で知らせるだけ)。

## 実装の単位

- U1: 1 枚の図のスライド(D1〜D6、D8)。
  - `lib/deck-layout.ts`: `FigureFit` に `'full'`、`searchesWidth`、`maxScale`、広げる関数(`stretchToRoom(box, k, from, draw)` のような形)、`planDeckLayout` の inset。
  - D1 の 7 か所の置き換え。`lib/pptx/deck.ts`(`DeckFigure` の `inset`)、`lib/deck-render-figure.ts`(`fill` の引数に `full` を足す、`pad.x` を 0 にする)、`lib/deck-plan-node.ts`、`lib/present/render-deck.ts`、
    `lib/pptx-deck-edge-core.ts`、`lib/edge-deck-work.ts`、`lib/present/slide-svg.ts`(背景の板)。
  - `lib/deck-spec-core.ts`: `fit` の enum と説明(スライドとデッキ)。`lib/rules.ts` に図の規則 `deck-full-width`(D8。描く 3 か所で出す。エッジに `accept` を渡す道)と、`lib/rule-ids.ts`・`test/rule-locations.test.ts`。`pnpm schema` で `schema/deck.schema.json`。
  - README のデッキの節(`fit` の行)、`skills/svg-diagram/references/slides.md`(表のスライドの書き方)。
- U2: 段とマス(D7)。
- 既存のデッキと golden は変わらない(`'full'` を書かない図には効かない)。PowerPoint の golden も変わらない。

## 確かめ方

テストの表は、作り話の文で作る(下の 3 つの理由がそれぞれ起きる表)。

- 新しい `test/deck-full-width.test.ts`:
  - 広げる関数: 高さで決まる図が、k を変えずに空きの幅へ広がる。広げると高くなる図・新しい指摘が出る図・配置できない図は、元の図のままで理由を返す。
    W' ≤ W の図は描き直さない(描く回数 0。段の幅のような半端な空きの幅でも)。W' が 940 以下のとき整数で渡る。
- `test/pptx-deck.test.ts`(比べる相手は、`pad: {x: 0}` を書いた spec の `'fill'`。`'full'` は余白を 0 にするので、ただの `'fill'` とは k が違いうる):
  - 理由 1(幅 940 を書いた表)・理由 2(12 行の表)・理由 3(上限で決まる 3 行の表。W' が 940 未満)のスライドで、表の graphicFrame の x が 533,400 EMU、
    幅が 11,125,200 EMU(どちらも k px の丸めまで)、図が空きの上下の中央にある。理由 2・3 は k が変わらないので、高さと y も比べる相手と同じ。
    理由 1 は inset の分だけ k が上がる(1168 ÷ 940 = 1.2426 から 1168 ÷ 932 = 1.2532)ので、高さは比べる相手の 1.2532 ÷ 1.2426 倍。
  - 見出し・リード・強調の枠・出典・ページ番号の位置と大きさが、`'fill'` のときと同じ。
  - `.ts` の表(`diagram({width: 940})`)も同じ位置になる。`.ts` の `canvas` の図は `'fill'` と同じ位置と大きさ。
  - `deck.fit: 'full'` の 2 段のスライド(U1)で、段の幅と図の倍率が `'fill'` と同じ。(U2 で置き換えた: `'full'` でも段の比を選ぶ(`autoColumns`)ことと、下の U2 の行)
- 経路の一致: Node(`pptx-deck`)とエッジ(`export_deck_pptx`)、`serve` の SVG で、図の位置と倍率が同じ(既存の `test/deck-figure-text-parity.test.ts` の形)。
  エッジで作業量を減らした後は広げない。
- `test/deck-rules.test.ts`: 広く組むと高くなる図(`treemap`)のスライドに `fit: 'full'` を書くと `deck-full-width` が出る、`accept` で消える、
  デッキの `fit: 'full'` から受け継いだときは出ない。表紙に `fit: 'full'` で今と同じ場所つきの誤り。
- Claude Slides への書き出し(ADR 0122)で、`'full'` の表のスライド(light と dark の両方)に新しい余白の警告が出ない。dark の表の板が中身の矩形に敷かれる。
- `'full'` のスライドで `deck-fill-width` が出る/出ない境が、`pad: {x: 0}` を書いた `'fill'` と同じ。`.ts` の `diagram({width: 'fit'})` の表も広がる。
- `test/schema-files.test.ts`: `pnpm schema` の後で通る。
- U2: 2 段と `areas` の表の段・マスが、それぞれの空きの幅になる。段の k が 1 より小さい表(W' > 940)。`columnScale: 'same'` で k がそろったまま。
- 変異: 2. の k を元に戻さない(広げた図で k を求め直す)と 1 つ目のテストが落ちる。3. の高さの確かめを外すと `treemap` のテストが落ちる。
  `searchesWidth` を `fit === 'fill'` に戻すと、2 段のスライドのテストが落ちる(U2 では `autoColumns` のテスト)。

## オーナーの決めること（2026-12-29 決定: すべて勧めどおり）

- Q1: 書き方。勧め: 案 A の `fit: 'full'`(スライドとデッキ)。依頼の `width: "full"` は README と skill で「表を幅いっぱいにするには `fit: "full"`」と案内する。
- Q2: 「いっぱい」の幅。勧め: 表の線を中身の幅(x 56〜1224、見出しと強調の枠の端)にそろえ、線の太さの分の 4k px だけ図の余白をスライドの余白へはみ出させる(D2)。
  ほかの選択肢: (a) はみ出させない(表の線は 4k px 内側、k = 1.25 で x 61px・幅 1158px。`planDeckLayout` の inset が要らず少し簡単)。
  (b) 余白を狭くする段や、スライドの端までの置き方を足す(勧めない。ADR 0122 の矩形の外に出る)。
- Q3: 幅を書いた図にも効かせるか。勧め: 効かせる(D4)。効かせないと、報告の 2 枚(幅を書いた図で再現する)は直らず、案 D の `pad: {x: 0}` だけになる。
- Q4: 段とマス(U2)を最初から入れるか。勧め: U1 の後に続けて入れる(依頼は 1 枚の表のスライドなので、U1 を先に出す。U1 の間も段とマスは `'fill'` と同じに描く)。
- Q5: MCP の `render_deck` は `fit` を見ない(図を文書の幅で描く)。`deck-full-width` をデッキを書くモデルに知らせるかは、MCP 側の別の作業にするか。
  勧め: この ADR では扱わず、MCP の `render_deck` の見直しとして別に起票する(依頼は書き出した PowerPoint の表の幅)。

## レビューで直したこと

| 指摘 | 直したこと |
| --- | --- |
| M1 | D1: `searchesWidth` で `'fill'` の判定 6 か所を置き換える。U1 の段・マスは `'fill'` と同じ。確かめ方に 2 段のスライド |
| M2 | 背景に理由 3(上限で決まる短い表)。D3 の 2. で W' を整数に丸め、940 を境に渡し方を分ける。確かめ方に理由 3 の表 |
| m1 | D2: `pad.x` は spec でも `.ts` でもいつも 0(書いた値は使わない) |
| m2 | D2: 4k px を余白へはみ出させ、表の線を x 56〜1224 にそろえる(勧め)。Q2 にはみ出させない案を残す |
| m3 | D8: 描く所で出す警告、スライドに書いたときだけ、デッキの `accept` で許容(エッジも) |
| m4 | D3: `work.simplified` では広げない。D6: `'full'` の slot を足して係数を測り直す |
| m5 | D7: 段の W' > 940 の道と、`'same'` の 2 巡目 |
| m6 | 確かめ方: 比べる相手を `pad: {x: 0}` の `'fill'` に。`.ts`・2 段・`treemap`・エッジの簡略化を足した |
| m7 | 背景と D4・Q3: 報告の数字は幅を書いた図で再現する、効かせないと直らない |
| n1 | 案 A: 「引き伸ばす」でなく「広い幅で組み直す」 |
| n2 | D1・確かめ方: `canvas` の図は `.ts` で書く |
| n3 | D3 の 3.: 0.5px の余裕 |
| 2 回目 M1 | D2: inset は図ごと(`DeckFigure` ほか)。余白を 0 にした図だけ 4、ほかは 0。探索・`growFigure`・`fillWidthNote` は描く関数が返す幅で同じにそろえる。U1 に `lib/pptx/deck.ts` |
| 2 回目 m1 | 確かめ方: 理由 1 は k が 1.2426 → 1.2532 になる分を期待に入れる |
| 2 回目 m2 | D8: `lib/rules.ts` の図の規則。Node は `cfg.accept`、エッジは `written.accept` を渡す道を足す |
| 2 回目 n1 | D3 の 2.: W' > W のときだけ組み直す |
| 2 回目 n2 | D1: 6 か所の置き換えと、7 か所目の `figureReserve` の slot |
| 2 回目 n3 | D3 の 1.: ラベルを大きくした図の k |
| 3 回目 m1 | D2: `pad.x` は入口で 1 回だけ変える。中身の幅は 1 つの関数で作り、`sized`・`drawn`・`written` と `fillSearch` の組む幅との比べにも使う |
| 3 回目 m2 | D1・D6: `figureReserve` は判定の置き換えだけ(slot も測り直しも要らない) |
| 3 回目 m3 | D6・D8: MCP は `export_deck_pptx` だけ。`render_deck` は Q5 |
| 3 回目 m4 | D2: dark の板は中身の矩形に敷く。確かめ方に dark の表 |
| 3 回目 n1 | D3 の 2.: W は描いた幅(`width: 'fit'` の図) |
| 3 回目 n2 | D8: スライドに書いた値を別に受け取る |
| 3 回目 n3 | U1 に `lib/rule-ids.ts`・`test/rule-locations.test.ts` |
