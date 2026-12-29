# PR #763 review (Opus, round 1)

対象: base `origin/main` @ `23663c02` … head `feat/deck-fit-full` @ `224153f7`(ADR 0147 U1: `fit: 'full'`。D1〜D6、D8。U2 と MCP `render_deck` は範囲外)

## 結論

ADR の U1 の D 項目は、どれも実装に対応がある。手で確かめたこと:

- D1: `fit === 'fill'` の判定は lib に残っていない(`grep`)。7 か所が `searchesWidth` に置き換わり、`fitOf`・`DeckSlide.fit`・`DeckSpec.fit` は `FigureFit`。schema は enum に `'full'` が入り、表紙の `fit: 'full'` は `slides[0].fit` の誤り。
- D2: `padless` は spec を入口で 1 回だけ変え(Node は `renderDeckFigure` の先頭、エッジは `plan` の先頭)、`fillWidthWarning` が呼び直す `renderDeckFigure` にも `full` が渡る。中身の幅は `contentWidth` 1 つ(`measured`・`sized`・`drawn`)で作られ、`fillSearch` の組む幅との比べ 2 か所(`from.w`・`first.w`)と `wideSearch` に `2 × inset` が足し戻されている。`PAD_FLOOR` は `textScale` で大きくならない(`lib/core.ts:346`)ので、inset = 4 は正しい。`planDeckLayout` は k を `w − 2 × inset` で求め、図の外枠ごと中央に置くので、外枠は x 56 − 4k、線は x 56 から始まる。
- D2 の dark の板: PowerPoint は板と表の枠が x 56.25px・幅 1167.5px(試した 12 行の dark の表)。図の板以外に全面の矩形は無い。serve は `insetPage` で図の地も 4px 内側。
- D3: `stretchToRoom` の W' は `floor(box.w / k + 1e-9)` に inset を足した整数。比べるのは中身の幅どうしで、ADR の「W' > W」と同じ。k は渡したまま変えない。`fillFlags` は problems も含むので、組み直した図に problem が出れば `flags` で落ちる。エッジは `work.simplified` で広げない。
- D4: 幅を書いた図は、書いた幅で描いた後に `widened` / `widenedPlan` を通る。940 を越える W' は `wide` / `widenDiagram` で渡り、spec の `width: 940` より優先される(`spec-selective.ts:187`)。
- D8: `slides[i].fit === 'full'` は Node の 2 か所とエッジで、受け継いだ後の `fit` とは別に読む。Node は `cfg.accept`(デッキと案件の `accept` を `figureAccept` に通した値)、エッジは `figureAccept(written.accept)`。`deck-full-width` は `RULE_DOCS` と `RULE_LOCATION`('diagram')、`rule-ids.ts`、`rule-locations.test.ts`、`config.schema.json` に入っている。
- `'fill'` / `'width'` の振る舞い: `inset = 0` のとき `fillSearch` の比べ・`planDeckLayout` の k と x・`placedFigure`・板は main と同じ式になり、`widened` / `widenedPlan` はすぐ返る。present の覚える鍵(`render-deck.ts:84`)はスライドそのもの(書いた `fit` を含む)と `fitOf` と `cfg`(`accept` を含む)なので、`'full'` と `'fill'`、警告の有無が混ざらない。
- `npx tsc --noEmit -p .` は通る。`node --test test/deck-full-width.test.ts` は 9 件すべて通る(head の型の直しの後も)。
- 例とテストの文(「仮の表」「係 A」「4 月の作業は予定どおり進んでいる」など)は作り話で、利用者や客先を特定する語は無い。

大きな誤りは見つからなかった。指摘はテストが ADR の確かめ方を押さえきれていない所(m1〜m3)と、ADR が想定していない形(k < 1 の高い表、m4)、それに `width: "full"` と書く人を `fit: "full"` へ導く場所の不足(m5)。converged: no(Minor 5)。

## 前の round

なし。

## 指摘

### m1 (Minor): `deck-fill-width` の「出る/出ない境」のテストが、境を試していない
- `test/deck-full-width.test.ts:137-145`。
- 根拠: 確かめ方は「`'full'` のスライドで `deck-fill-width` が出る/出ない境が、`pad: {x: 0}` を書いた `'fill'` と同じ」。テストの 2 枚(幅 480 の 3 行・6 行の表)は、`'fill'` でも `'full'` でも**両方とも**警告が出る(手で出した: `slides[0]` 約 1.5 倍、`slides[1]` 約 2.1 倍)。`said(full)` と `said(fill)` は `['slides[0].figure', 'slides[1].figure']` どうしの比べで、`fillWidthNote` に inset を渡し忘れて gain が少しずれても、どちらも閾値 1.1 を大きく越えるので落ちない。コメント「one of them is told」も実際と合わない。
- 直し方: 1 枚は出て 1 枚は出ない組(たとえば 6 行で gain が 1.1 前後になる幅と、幅で決まって出ない表)にし、`said(fill)` が 1 件だけであることを確かめてから `said(full)` と比べる。できれば gain の数(メッセージの「約 X 倍」)も比べる。

### m2 (Minor): ADR 0085 のラベルを大きくした図を、その大きさで組み直すことを押さえるテストが無い
- `lib/deck-render-figure.ts:88-96`(`widened` の `textSize`)、`lib/pptx-deck-edge-core.ts:111-119`(`widenedPlan` の `textSize`)、`test/deck-full-width.test.ts`(venn・cycle・concentric の図が無い)。
- 根拠: D3 の 1.・「ADR 0085 のラベルを大きくする 2 回目の描画は、1. の後に今どおり行い、2. と 3. は大きくしたラベルの図で行う」。実装はそうなっていて、試すと venn・cycle・concentric の例は `'fill'` と `'full'` で文字の大きさ(`sz`)も倍率も同じだった。ただ venn は高さで決まる(k = 1.2042、W' = floor(1168 ÷ 1.2042) + 8 = 977 > 940)ので組み直しが起きる。`widened` / `widenedPlan` で `textSize` を落とすと、組み直した図は 14px のラベルで描かれ、高さが増えず新しい指摘も出なければそのまま採られる(ラベルが黙って小さくなる)。この変異を落とすテストが新しいファイルにも既存のテストにも無い。
- 直し方: `fit: 'full'` の venn(または concentric)のスライドで、`'fill'` のスライドとラベルの文字の大きさが同じであることを確かめるテストを足す(エッジと serve)。PR 本文の「当てた変異」に `textSize` を落とす変異を足す。

### m3 (Minor): Node の警告の出し分け(デッキの `accept`・受け継いだ `fit`)はエッジでしか試していない
- `lib/deck-plan-node.ts:54`、`lib/present/render-deck.ts:110`、`test/deck-full-width.test.ts:147-167`。
- 根拠: D8 の「デッキの `fit` から受け継いだときは出さない」「デッキの `accept` で許容できる」は、Node の 2 か所(`deck.slides[i]?.fit === 'full'`)とエッジ(`s.fit === 'full'`)で別に書かれている。テストは、受け継いだ `fit` とデッキの `accept` をエッジだけで、Node(serve)は案件の `accept`(`cfg.accept`)だけで確かめている。`pptx-deck` の CLI(`deck-plan-node.ts`)では、警告が出る場合そのものを試していない(CLI のテストは「出ない」ことだけ)。片方を `fitOf(...) === 'full'` と書き違えても落ちない。
- 直し方: treemap のテストに、serve で `{fit: 'full', slides: [...]}`(受け継ぎ)が出さないこと、デッキの JSON の `accept` で黙ることを足す。`pptx-deck` の CLI でも、スライドに書いた treemap で標準エラーに `deck-full-width` が出ることを 1 つ確かめる。

### m4 (Minor): 高さで決まって k < 1 の表は、W' が 2000〜3000px になり、空きの高さが半分ほど空く
- `lib/deck-layout.ts:184-193`(`stretchToRoom`)、ADR D3(「表は、幅を広げても高さが変わらないか低くなるので、ほぼ必ず 3. を通る」)。
- 根拠: エッジで試した(作り話の長い文の表)。20 行の表(幅を書かない)は `'fill'` で k = 0.368・図の高さ 563px(空きいっぱい)。`'full'` では W' = floor(1168 ÷ 0.368) + 8 ≈ 3182 で組み直され、折り返しが減って図の高さは 275px になり、空きの上下に約 290px が残る。文字は 3.9pt のまま(9pt 未満の警告もそのまま)。幅 480 を書いた 6 行の表も同じで、k = 0.52・高さ 191px(空き 563px)。k を変えないのは ADR どおり(文字は小さくならない)で、`'fill'` より悪くはないが、「幅いっぱい」を頼んだ人には、細い帯に小さい文字の表が浮いて見える。高くなる側は `deck-full-width` で知らせるのに、低くなりすぎる側は黙っている。ADR はこの形(k < 1 で W' が 1168 を大きく越える)に触れていない。
- 直し方: どちらかを決めて ADR に書く。(a) 組み直した図が低くなり、空きの高さに 1 割以上余るときは、W と W' の間を `wideSearch` の二分探索で探して k を上げる(D9 の「必要になったら」の場合に当たる)。(b) 今のまま(k は変えない)とし、ADR の D3 とこの PR の Open questions に「k < 1 の高い表は広げると低くなり、上下が空く。文字は `'fill'` と同じ」と書く。U1 では (b) で足りる。

### m5 (Minor): `width: "full"` と書く人が最初に見る場所が `fit: "full"` を指していない
- `skills/svg-diagram/SKILL.md:65`(デッキの図の行)、spec の `width` の誤り(`slides[0].figure.width: must be an integer (got "full")`)。
- 根拠: ADR Q1 の勧めは「依頼の `width: "full"` は README と skill で `fit: "full"` と案内する」。README とリファレンス(`references/slides.md:62`)には入った。ただ、図を書くモデルがまず読む `SKILL.md` の「deck.json に置く図」の行は `fit: "fill"` と「幅を書かない」だけで、`'full'` に触れない。依頼どおり `"width": "full"` と書くと、誤りは「整数でない」だけで、`fit: "full"` を示さない(MCP からも同じ文が返る)。
- 直し方: `SKILL.md:65` の行に「表をスライドの幅いっぱいにするには、スライドに `fit: "full"`(spec の `width` には書けない)」を 1 文足す。spec の `width` に文字列 `"full"` が来たときの誤りに「スライドに `fit: "full"` と書く」を添えるかは、範囲外なら PR の Open questions に残す。

### n1 (Nit): `padless`・`isSpecObject` が 2 つのファイルに同じ形で書かれている
- `lib/deck-render-figure.ts:24-28`、`lib/pptx-deck-edge-core.ts:47-55`。
- ADR D2 は「中身の幅は 1 つの関数で作る」とし、`contentWidth` はそうなっている。余白を 0 にする方は Node とエッジで写しになっていて、片方だけ直すと経路の一致が崩れる。純粋な関数なので `lib/deck-layout.ts`(または `deck-spec-core.ts`)に 1 つ置き、両方から読む。

### n2 (Nit): `inset` という名前が、図の px とスライドの px の両方に使われている
- `lib/deck-layout.ts:67`(`FigurePlace.inset` はスライド上の px、inset × k)、`:69`(`FigureIn.inset` は図の px)、`lib/pptx/deck.ts:18`(`DeckFigure.inset`、図の px)、`lib/present/render-deck.ts:64`(`DrawnFigure.inset`、説明が「ADR 0147 D2.」だけ)。
- `planDeckLayout` の中で k 倍して同じ名前で返すので、`placedFigure` や板の式を読むときに単位を取り違えやすい。`FigurePlace` の方を `insetPx` のような名前にするか、それぞれの doc コメントに単位(図の px / スライドの px)を書く。

### n3 (Nit): 3 つの理由のテストが、入力が本当に理由 1・2・3 であることを確かめていない
- `test/deck-full-width.test.ts:36-45`、`:68-84`。
- 手で出すと、比べる相手(`pad: {x: 0}` の `'fill'`)の k は 1.2426(幅で決まる)・1.0835(高さで決まる)・1.5(上限)で、意図どおり。ただ、見出しの文字の測り方やリードの長さが変わって理由 3 の表が高さで決まるようになっても、テストは通り続け、「上限で決まる表(W' が 940 未満)」を試さなくなる。`fill.slides[2]?.scale === 1.5` と、理由 2 が高さで決まること(`frame.h` が空きの高さに等しい、または k < 1168 ÷ 中身の幅)を前提として assert する。

### n4 (Nit): ページ番号の位置を比べていない
- `test/deck-full-width.test.ts:50`(`chrome` の正規表現に `page number` はあるが、`reasons` のデッキは `pageNumbers` を書かない)。
- 確かめ方の「見出し・リード・強調の枠・出典・ページ番号の位置と大きさが `'fill'` と同じ」のうち、ページ番号は試されていない。三つの理由のデッキに `pageNumbers: true` を足す。

### n5 (Nit): `insetPage` は図の地の矩形を文字列の完全一致で探し、見つからなければ黙って何もしない
- `lib/present/slide-svg.ts:71-76`。
- `<rect x="0" y="0" width="{viewBox の幅}" height="{viewBox の高さ}" fill=` の書き方が emit 側で変わる(属性の順、`rx`、数の書き方)と、dark の図の地がまた 4k px 余白へはみ出すが、テストは表 1 種類だけ。`shortcut:` コメント(どの emit の形に頼っているか)を添えるか、dark のテストに表でない部品(たとえば `flowchart`)を 1 つ足す。

## 数

- Blocker: 0
- Major: 0
- Minor: 5(m1 `deck-fill-width` の境のテストが境を試していない、m2 大きくしたラベルで組み直すことのテストが無い、m3 Node の警告の出し分けを試していない、m4 k < 1 の高い表は広げると上下が大きく空く(ADR に無い形)、m5 `SKILL.md` と `width: "full"` の誤りが `fit: "full"` を指していない)
- Nit: 5(n1〜n5)

## 判定

要修正(軽微)。実装は ADR の U1 どおりで、`'fill'` / `'width'` の振る舞いも変わらない。m1〜m3 のテストを足し、m4 は ADR と Open questions に書き(U1 では k を変えないままでよい)、m5 は `SKILL.md` に 1 文足せばマージできる。
