# PR #763 review (Opus, round 2)

対象: base `origin/main` … head `feat/deck-fit-full` @ `fb8da33c`(ADR 0147 U1: `fit: 'full'`。D1〜D6、D8。U2 の段とマス(D7)と MCP `render_deck`(Q5)は範囲外)。1 回目の後の差は `fb8da33c`(「レビュー 1 回目の指摘を直す」)だけ。

## 結論

コードは 1 回目の指摘をすべて直している。変異を当てて確かめた(下の表)。新しく読み直しても、ADR の U1 との食い違い、`'fill'` / `'width'` のデッキの振る舞いの変化、Node とエッジの差は見つからなかった。

ただ、**PR の本文が別の PR(#764、ADR 0148 の名前付き export)の本文に置き換わっている**(M1)。依頼にあった「1 回目の指摘への対応の表」は本文のどこにも無い。コードの問題ではないが、公開の PR の記録として誤りなので、マージの前に直す必要がある。converged: no(Major 1)。

手で確かめたこと:

- `node --test test/deck-full-width.test.ts`: 10 件すべて通る。`npx tsc --noEmit -p .` は通る。
- 関係するテスト(`test/deck*`・`pptx-deck*`・`present*`・`rule*`・`schema-files*`・`slides-export*`): 496 件のうち 495 件が通り、落ちたものは無い(残りの 1 件は skip)。
- HEAD を `git archive` で別の場所に写し(作業ツリーは変えていない)、下の変異を 1 つずつ当てて `test/deck-full-width.test.ts` を流した。

| 変異 | 結果 |
|---|---|
| エッジの `widenedPlan` で `textSize` を渡さない | 落ちる(`edge: the labels as large`) |
| Node の `widened` で `textSize` を渡さない | 落ちる(`CLI: the labels as large`) |
| `deck-plan-node.ts` の `warn` を `true` にする(受け継いだ `fit` でも警告) | 落ちる(`CLI: inherited`) |
| `present/render-deck.ts` の `warn` を `true` にする | 落ちる(`serve: inherited`) |
| `present/render-deck.ts` でデッキの `accept` を読まない | 落ちる(`serve: accepted`) |
| エッジで `warn` を見ない | 落ちる |
| `insetPage` を何もしないようにする | 落ちる(dark の表) |
| `stretchToRoom` で組み直さない | 落ちる(venn の `widened`) |
| エッジ・Node の `fillWidthNote` に `inset` を渡さない | 通る(n1) |

## 前の round(1 回目)の指摘

| ID | 状態 | 確かめたこと |
|---|---|---|
| m1 | 直った | `test/deck-full-width.test.ts:152-162`。幅 480 の 6 行(出る)と幅 940 の 3 行(幅で決まって出ない)の組になり、`said(fill)` が `slides[0]` の 1 件だけであることを確かめてから、メッセージ(「約 X 倍」を含む)ごと `said(full)` と比べている。境のすぐ近く(gain ≈ 1.1)の表ではないので、`fillWidthNote` に `inset` を渡し忘れても落ちない(n1)が、その差は gain で 1% 未満で、ADR の「`pad: {x: 0}` の `'fill'` と同じ」の範囲に入る。 |
| m2 | 直った | `test/deck-full-width.test.ts:191-211`。venn を `'fill'`(`pad: {x: 0}`)と `'full'` で描き、スライドの文字の大きさ(`sz`)の並びが同じことをエッジと CLI で確かめる。`textSize` を落とす変異はエッジ・Node(CLI)のどちらも落ちる。`stretchToRoom` を止める変異は `'widened'` で落ちるので、venn が実際に組み直されていることも押さえている。serve は CLI と同じ `renderDeckFigure` を通るので、別のテストは無くてよい。 |
| m3 | 直った | serve で受け継いだ `fit`・デッキの `accept` が黙ること(`:180-187`)、CLI でスライドに書いた treemap が標準エラーに `deck-full-width` を出し、受け継いだときは出さないこと(`:207-210`)。Node の 2 か所の `warn` とデッキの `accept` の変異はどれも落ちる。 |
| m4 | 直った(ADR) | ADR D3 に「実装で分かったこと(PR #763 レビュー m4)」の段落が入った(k < 1 の高い表は上下が空く、U1 ではこのまま、k を上げるのは D9 の「必要になったら」)。1 回目で頼んだ PR の Open questions への記載は、本文が置き換わったので見えない(M1)。 |
| m5 | 直った(SKILL.md) | `skills/svg-diagram/SKILL.md:65` に `fit: "full"` と「spec の `width` に `"full"` とは書けない」が入った。spec の `width` の誤りの文に `fit: "full"` を添えることは範囲外で、Open questions に残すはずだったが、本文に無い(M1)。 |
| n1 | 直った | `padless` は `lib/deck-spec-core.ts:73-76` の 1 つになり、Node(`deck-render-figure.ts`)とエッジ(`pptx-deck-edge-core.ts`)が読む。 |
| n2 | 直った | `FigurePlace.inset`(スライドの px、FigureIn の inset × k)、`FigureIn.inset`・`DeckFigure.inset`・`DrawnFigure.inset`(図の px)のコメントに単位が入った。 |
| n3 | 直った | `:86-88` で、比べる相手の k が理由 1(1168 / 940)・理由 2(高さで決まり、1168 / 940 より小さい)・理由 3(上限 1.5)であることを前提として確かめる。 |
| n4 | 直った | 理由 1〜3 のデッキに `pageNumbers: true` を足し、`chrome` の比べに `page number` が入る(`:89` で有ることも確かめる)。 |
| n5 | 直った | `lib/present/slide-svg.ts:70-73` に `shortcut:` のコメント(`bgRect` の書き方に頼る、dark の表のテストが捕まえる)。`insetPage` を止める変異は dark の表のテストで落ちる。 |

## 指摘

### M1 (Major): PR の本文が #764(ADR 0148)の本文に置き換わり、1 回目への対応の表も無い
- 場所: PR #763 の本文(`gh pr view 763`)。GitHub の編集履歴(`userContentEdits`)では、2026-12-29T19:10:43Z の元の本文(ADR 0147 U1 の説明・延ばしたこと・テスト・当てた変異・Open questions)が、19:21:48Z に #764 の本文(「ADR 0148(決定済み)を実装する。…`plan.ts#overview`…」)とまったく同じ文に上書きされている。#764 の本文は #764 自身にも正しく載っている。
- なぜ問題か: 公開の PR の記録が、別の機能(名前付き export、`deck-file.ts`・`load-source.ts`・`site-cache.ts` など、この PR が触らないファイル)の説明と「確かめたこと」「6 つの変異」を言っている。マージの記録(squash の本文)にもなりうる。1 回目への対応の表、1 回目で頼んだ Open questions(m4 の k < 1 の表、m5 の spec の `width` の誤りの文)、「当てた変異」への `textSize` の変異の追加も、どこにも無い。オーナーやレビューする人が本文から対応を確かめられない。
- 直し方: 編集履歴の 19:10:43Z の本文を戻し(`gh api graphql` の `pullRequest(number: 763) { userContentEdits { nodes { editedAt diff } } }` で取れる)、そこへ次を足して `gh pr edit 763 --body-file …` で書き直す。
  - 「レビュー 1 回目への対応」の表(m1〜m5、n1〜n5 と、それぞれの直し方。コミット `fb8da33c` の本文が下書きになる)。
  - 「当てた変異」に、`widened` / `widenedPlan` で `textSize` を落とす、Node の `warn` を `true` にする、デッキの `accept` を読まない、を足す(どれも落ちることを確かめた)。
  - Open questions に、m4(k < 1 の高い表は広げると上下が空く。U1 ではこのまま)と m5(spec の `width: "full"` の誤りの文は `fit: "full"` を示さない。直すなら別の PR)。
  - 同じ取り違えがほかの PR にも起きていないか(#764 の本文が #764 のものか)を一度見る。今は #764 は正しい。

### n1 (Nit): `deck-fill-width` の比べに `inset` を渡すことは、どのテストでも押さえられていない
- `lib/pptx-deck-edge-core.ts:122-125`、`lib/deck-render-figure.ts:171-176`、`test/deck-full-width.test.ts:152-162`。
- エッジ・Node の `fillWidthNote(…, inset)` から `inset` を外す変異は、どちらも通る。Node(serve・CLI)の `'full'` のスライドの `deck-fill-width` そのものも試していない(エッジだけ)。`inset` の有無が動かすのは gain の 1% 未満で、`inset` を外すとむしろ ADR の比べる相手(`pad: {x: 0}` の `'fill'`)と同じ計算になるので、どちらでも ADR の確かめ方は満たす。直すなら、serve か CLI で `slides(…)` の 2 枚を描いて `deck-fill-width` の文がエッジと同じであることを 1 つ足す程度でよい。

### n2 (Nit): k < 1 の高い表で上下が空くことが、利用者の読む文書に無い
- `README.md:94`、`skills/svg-diagram/references/slides.md:62`。
- 1 回目の m4 は ADR の D3 に書かれた。ただ「幅いっぱい」を頼む人が読むのは README と `references/slides.md` で、行の多い長い文の表(`'fill'` で k < 1)を `fit: "full"` にすると、文字は小さいまま表が低くなり、空きの上下が大きく空く(警告も出ない)ことは書かれていない。README の項に「行が多くて `'fill'` でも文字が縮む表は、広げると低くなって上下が空く(文字の大きさは変わらない)。行を減らすか分ける」と 1 文あると、驚かない。

## 公開のリポジトリとしての文

テスト・README・`references/slides.md`・`SKILL.md`・ADR の追記の例の文(「仮の表」「係 A」「4 月の作業は予定どおり進んでいる」「調達・製造・販売」「品質」「納期」「会社」「仮の理由」など)は作り話の一般的な語で、利用者や客先を特定する語は無い。

## 数

- Blocker: 0
- Major: 1(M1 PR の本文が #764 の本文に置き換わり、1 回目への対応の表・Open questions・追加の変異が無い)
- Minor: 0
- Nit: 2(n1 `fillWidthNote` の `inset` と Node の `deck-fill-width` が試されていない、n2 k < 1 の表で上下が空くことが README と slides.md に無い)

## 判定

要修正(本文だけ)。コードとテストは 1 回目の指摘をすべて直しており、ADR U1 どおりで `'fill'` / `'width'` の振る舞いも変わらない。PR の本文を元に戻し、1 回目への対応の表と Open questions を足せばマージできる。コードを変える必要は無い。

converged: no(Major 1。本文を直せば、コードの面では収束している)
