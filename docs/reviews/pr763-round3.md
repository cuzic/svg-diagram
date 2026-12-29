# PR #763 review (Opus, round 3)

対象: base `origin/main` … head `feat/deck-fit-full` @ `24eb2e4c`(ADR 0147 U1: `fit: 'full'`。D1〜D6、D8。U2 の段とマス(D7)と MCP `render_deck`(Q5)は範囲外)。2 回目(`fb8da33c`)の後の差は `85da5825`(新しい純粋な関数を名指しするテスト)と `24eb2e4c`(README・`references/slides.md` の 1 文と 2 回目のレビューの記録)。コードは変わっていない。PR の本文は `gh pr view 763` で読んだ。

## 結論

2 回目の M1 は直った。PR の本文は ADR 0147 U1 の本文に戻り(編集履歴は 19:10:43Z → 19:21:48Z(#764 の本文に取り違え)→ 19:31:33Z(戻した))、1 回目と 2 回目 M1 への対応の表と Open questions(m4 の k < 1 の表、m5 の spec の `width` の誤りの文、serve の dark の図の地)が入った。#764 の本文は #764 自身のもので、取り違えはほかに無い。2 回目の n2 も直った。

もう一度全体を読み直しても、ADR の U1 との食い違い、`'fill'` / `'width'` のデッキの振る舞いの変化、Node とエッジの差、inset の計算の誤り、警告を出す条件や `accept` の誤りは見つからなかった。残るのはテストと本文の小さな抜けだけで、どれも Nit。converged: yes。

手で確かめたこと:

- `node --test test/deck-full-width.test.ts`: 11 件すべて通る(2 回目の 10 件に、`85da5825` の部品のテストが 1 件増えた)。`npx tsc --noEmit -p .` も通る。
- HEAD を `git archive` で scratchpad の別の場所に写し(作業ツリーは変えていない)、下の変異を 1 つずつ当てて `test/deck-full-width.test.ts` を流した。本文の「当てた変異」の 1〜3 は、本文に書いたとおりのテストが落ちる(1 は venn・CLI のテストも落ちる。3 は venn のテストも落ちる)。

| 変異 | 結果 |
|---|---|
| `stretchToRoom` の高さの確かめを外す(本文 1) | 落ちる(`stretchToRoom`・treemap・venn と CLI) |
| `searchesWidth` を `fit === 'fill'` にする(本文 2) | 落ちる(7 件: 部品・理由 1〜3・2 段・経路の一致・`deck-fill-width`・treemap・venn) |
| `planDeckLayout` の k で inset を無視する(本文 3) | 落ちる(理由 1〜3・経路の一致・dark の表・venn) |
| エッジの `widenedPlan` で `work?.simplified` を見ない | 落ちる(作業量を減らした後のテスト) |
| エッジの警告をスライドに書いたかどうかで分けない(`warnFull` を `true`) | 落ちる(treemap の `inherited`) |
| エッジでデッキの `accept` を読まない | 落ちる(treemap の `accepted`) |
| Node で `cfg.accept` を読まない | 落ちる(serve の `accepted`) |
| PowerPoint の dark の板を inset の内側に縮めない(`lib/pptx/deck.ts:133`) | 落ちる(dark の表) |
| serve の dark の板を inset の内側に縮めない(`lib/present/slide-svg.ts:66`) | **通る**(n1) |
| エッジの `fillWidthNote` に `inset` を渡さない | 通る(2 回目の n1。そのまま) |

## 前の round(2 回目)の指摘

| ID | 状態 | 確かめたこと |
|---|---|---|
| M1 | 直った | 本文は「ADR 0147(状態: 決定…)の U1 を実装する」で始まり、D1〜D8 の実装、延ばしたこと(U2・Q5)、テスト、当てた変異、レビューの表、Open questions がある。本文の主張をコードと突き合わせた: 「`'fill'` の判定 7 か所」は `maxScale`・`autoColumns`・`deck-plan-node`・`present/render-deck`・`pptx-deck-edge-core` の 2 か所・`figureReserve` でちょうど 7 か所で、`lib/` に `=== 'fill'` の判定は残っていない。「理由 1 は k が 1168/932」は `test/deck-full-width.test.ts:99`、部品のテストは `:56-62`、Claude Slides の書き出しは `:231-237`、作業量を減らした後は `:239-244` にある。「当てた変異」の 1〜3・`textSize`・Node の `warn` はどれも本文どおり落ちる(上の表と 2 回目の表)。Open questions の 3 つはコード(`insetPage`、`slide-svg.ts:69-80`)と ADR D3 の追記に合う。編集履歴の最後は 19:31:33Z で、#764 の本文は #764 のもの。 |
| n1 | 未対応(Nit のまま) | エッジ・Node の `fillWidthNote(…, inset)` から `inset` を外す変異はまだ通る。2 回目に書いたとおり、効くのは gain の 1% 未満で、外すとむしろ ADR の比べる相手(`pad: {x: 0}` の `'fill'`)の計算と同じになるので、直さなくてよい。 |
| n2 | 直った | `README.md:94` に「行が多くて `"fill"` でも縮んで描かれる表は、広げると折り返しが減って低くなり、上下が空く(文字の大きさは `"fill"` と同じ)」、`skills/svg-diagram/references/slides.md:62` に「行が多くて縮んで描かれる表は、広げると低くなって上下が空く(文字は `"fill"` と同じ大きさ。行を減らすか表を分ける)」が入った。ADR D3 の追記と合っている。 |

## 指摘

### n1 (Nit): serve の dark の板(スライドの側の `<rect>`)を inset の内側に縮めることは、どのテストも押さえていない
- 場所: `lib/present/slide-svg.ts:66`、`test/deck-full-width.test.ts:213-229`。
- 問題: dark の表のテストは、serve については図の SVG の中の地の矩形(`insetPage`)だけを見ている。`placedFigure` の板(`data-appearance="dark"` の図の後ろに敷く `<rect>`)を `place.x` / `place.w` のまま(余白まで)に戻す変異は通る。コードは正しく、PowerPoint の板(`lib/pptx/deck.ts:133`)は同じテストで押さえられているので、実害は無い。
- 直し方(任意): 同じテストで、serve のスライドの SVG の入れ子の `<svg` の直前の `<rect … fill="#…"/>` の x と幅が 56 と 1168(k px まで)であることを 1 行足す。

### n2 (Nit): 本文の「当てた変異」とレビューの表に、2 回目で頼んだものが 2 つ抜けている
- 場所: PR #763 の本文の「当てた変異」「レビューの指摘と直したこと」。
- 問題: 2 回目の M1 の直し方で挙げた「デッキの `accept` を読まない」変異が「当てた変異」に無い(実際には落ちる。上の表)。表には「2 回目 M1」の行はあるが、「2 回目 n2」(README と `references/slides.md` に k < 1 の表のことを書いた、`24eb2e4c`)と「2 回目 n1」(直さないこと)の行が無い。どれも本文の記録の抜けで、書いてあることに誤りは無い。
- 直し方(任意): 「当てた変異」に「エッジ・Node でデッキの `accept` を読まない → treemap の `accepted`(エッジ・serve)が落ちる」を、表に「2 回目 n1: 直さない(効くのは gain の 1% 未満)」「2 回目 n2: README と `references/slides.md` に 1 文」を足す。

## 公開のリポジトリとしての文

新しく入った文(README・`references/slides.md` の「行を減らすか表を分ける」、部品のテストの `a-b`・`c`)を含め、テスト・README・`references/slides.md`・`SKILL.md`・ADR の追記・PR の本文の例の文(「仮の表」「仮の説明の文」「係 A」「4 月の作業は予定どおり進んでいる」「調達・製造・販売」「品質」「納期」「会社」「仮の理由」など)は作り話の一般的な語で、利用者や客先を特定する語は無い。

## 数

- Blocker: 0
- Major: 0
- Minor: 0
- Nit: 2(n1 serve の dark の板の inset がテストされていない、n2 本文の変異とレビューの表に 2 回目の分が 2 つ抜けている)

## 判定

マージしてよい。2 回目の M1(本文の取り違え)と n2 は直り、本文はこの PR とテスト・変異・Open questions を正しく述べている。コードは 2 回目から変わっておらず、ADR U1 どおりで、`'fill'` / `'width'` の振る舞いは変わらず、Node とエッジは同じ位置に置く。残る Nit 2 つは任意。

converged: yes
