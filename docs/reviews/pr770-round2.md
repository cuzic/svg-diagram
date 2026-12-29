# PR #770 review (Opus, round 2)

対象: base `origin/main` … head `feat/deck-fit-full-u2` @ `88e50c06`(ADR 0147 U2: 段とマスの `fit: 'full'`。D7 と、段・マスに効く D2・D3・D8。issue #767 の 2)

## 結論

1 回目の指摘(m1・m2・n1・n2)は直っている。実装には誤りが見つからなかった。3 つの経路(Node の `pptx-deck`・`slides`、`serve`・HTML のデッキ、エッジ)は、試したどの段・マスでも同じ位置と倍率になった。
残る指摘はテストの穴が 2 つ(m1・m2)と、文の直しが 2 つ(n1・n2)。m1・m2 は、どれも作業用の写し(リポジトリの外)で変異を当て、`test/deck-full-width.test.ts` の 16 件がすべて通ることを確かめた。

## 前の round の指摘

| ID | 状態 | 確かめたこと |
| --- | --- | --- |
| m1 | 直った | `the pieces` のテストが `autoColumns` を `'fill'`・`'width'`・`'full'` で呼ぶ。`autoColumns` を `fitOf(...) === 'fill'` に戻すと落ちる。 |
| m2 | 直った(穴は残る。下の m1・m2) | (1) `.ts` の段のテスト(CLI と serve)を足した。`growColumnFigure` で `.ts` の inset を 0 にする変異では落ちる。(2) 作業量を減らした後の段: `widenColumns` から `|| work?.simplified` を消すと落ちる。(3) CLI のマスの `deck-full-width` を足した。(4) serve の暗い段の地を足した。 |
| n1 | 直った | schema の `fit` の説明(スライドとデッキ)で、線の端を「its room's left edge to its right」と書き、1 枚の図の場合を括弧で分けた。`schema/deck.schema.json` も作り直した。 |
| n2 | 直った | D7 は `widenColumnFigures`・`widenColumns`・`stretchColumns` の形を書き、確かめ方の 2 行も直した。 |

## 指摘

### m1 (Minor): `.ts` の段のテストは線の端しか見ないので、`.ts` を広げるときに倍率が落ちても通る
- `test/deck-full-width.test.ts:192-223`、`lib/deck-render-figure.ts:246`(`widenColumnFigures` の `.ts` の道、`sourceWidth: width`)。
- 根拠: 変異で `{...base, sourceWidth: width}` を `base` にした。これは `.ts` の図を、広げる幅でなく自分の幅で描き直す変異になる。それでも 16 件すべて通った。
  試すと、幅を書かない表(`col-free.ts`)は 940 で組み直され、段の幅で決まって倍率が 1.5 から 0.614 に落ちた。文字は 21px が約 8.6px になり、`sz` は 1575 から 644。それでも線は段の端に届くので、テストは通る。
  幅 600 を書いた表(`col-own.ts`)は、572px の段では幅で決まる(k 0.966)。`stretchToRoom` の W' ≤ W に当たり、広げる描き直しは一度も走らない。そのため、題の「with … a width of their own」の道(`diagram({width})` を書いた `.ts` を広げること)も押さえていない。
  `.ts` の図にはエッジの経路が無いので、spec の段のように「CLI とエッジの比べ」で拾われることもない。D3 の「k はそのまま。文字は小さくならない」は、`.ts` の段では確かめられていない。
- 直し方: 1 枚目のスライドで、幅を書かない `.ts` の表の倍率が広げる前と同じであることを確かめる(serve の `ks` が 1.5、または CLI の枠の高さ ÷ viewBox の高さ)。幅を書いた `.ts` の表は、上限か高さで決まる幅にする(たとえば `width: 300`。試すと k 1.5 で広がり、線は 56〜627.7 になった)。そのうえで、線の端と倍率の両方を見る。

### m2 (Minor): 比を自動で選ぶ段の `'same'` と `deck-full-width`、描き直しに渡す `textSize`・`name` は、どのテストも押さえていない
- `lib/deck-plan-node.ts:91,92`、`lib/present/render-deck.ts:157,160-161`(比を自動で選ぶ道)、`lib/deck-render-figure.ts:245`、`lib/pptx-deck-edge-core.ts:179`。
- 根拠: 次の変異は、どれも 16 件すべて通った。どれも、今のコードは正しく動く(下の試し)。
  - (a) `deck-plan-node.ts:91` の `s.columnScale === 'same'` を `false` にする。比を書かない `'same'` の 2 段(表 4 行と 9 行)で、CLI の 2 段目の右端は 1163px になった。エッジは 1224px。`columnSlides` の `'same'` のスライドは `width: 1` を書いていて、自動で比を選ぶ道を通らない。
  - (b) 比を自動で選ぶ道の `deck-full-width` を出さない変異。`deck-plan-node.ts:92` の `w?.fullWidth` を消すもの、`render-deck.ts:161` の `late` を消すもの。マスのテスト(`areas`)は、比を書いた道しか通らない。今は、強調の枠 3 つの下の自動の 2 段に venn を置くと、3 つの経路のどれも `slides[2].columns[0].figure: [deck-full-width] …` を出す。
  - (c) 段の図を広げるときに、大きくしたラベル(ADR 0085)を渡さない変異。`deck-render-figure.ts:245` の `textSize` と、`pptx-deck-edge-core.ts:179` の `c.textSize` を消す。強調の枠 3 つの下の段に cycle を置くと、今は `'fill'`(`pad.x: 0`)と同じ 15.21pt だが、変異では CLI もエッジも 13.31pt に戻った。テストでラベルを大きくするのは、1 枚の図の venn だけ。
  - (d) `deck-render-figure.ts:245` の `name`(#764)を消す変異。`test/deck-ts-named-export.test.ts` の 12 件も通った。既定の export が `canvas` の図で、`t.ts#own`(`width: 300` の表)を段に置いて試した。今は線が 56〜627.7 に広がる。変異では、既定の export を描き直して高さで外れる。表は x 123px のまま残り、根拠の無い `deck-full-width` が出た。
- 直し方: `columnSlides` に、比を書かない `columnScale: 'same'` の 2 段を足す。そうすれば、既存の「CLI and serve place them as the edge does」で (a) を拾える。自動の 2 段に treemap か venn を置くスライドで、3 つの経路の `deck-full-width` を確かめる(b)。段の cycle で、`'full'` と `'fill'`(`pad.x: 0`)の `sz` が同じことを、CLI とエッジで確かめる(c)。`deck-ts-named-export.test.ts` の `'full'` のテストに、名前つき export を段に置くスライドを足す(d)。

### n1 (nit): ADR の D8 が、警告の場所を `slides[i].figure` としか書いていない
- `docs/adr/0147-deck-figure-full-width.md:163`。
- 根拠: U2 では、段は `slides[i].columns[j].figure`、マスは `slides[i].cells[k].figure` の場所つきで出る(テストもマスの場所を見ている)。D7 と状態の行は U2 に合わせたが、D8 の場所の書き方は U1 のまま。
- 直し方: 「(`slides[i].figure`。段は `slides[i].columns[j].figure`、マスは `slides[i].cells[k].figure`)」にする。

### n2 (nit): PR 本文に、指摘から修正への表が無い。テストと変異の節も 1 回目の修正の前のまま
- PR #770 の本文。`AGENTS.md:75`(「PR 本文: … 当てた変異、指摘 → 修正の表(修正のとき)」)。
- 根拠: 1 回目の修正のコミット(`88e50c06`)の後も、本文に m1・m2・n1・n2 の表が無い。「テスト」の節は、マスの `deck-full-width` を「(エッジと serve)」のままにしている(CLI も足した)。足した `.ts` の段・作業量を減らした後の段・serve の暗い段・`autoColumns` のテストも書いていない。「当てた変異」にも、1 回目で確かめた変異が無い。
- 直し方: 本文に「レビュー 1 回目の指摘 → 修正」の表を足す。テストと変異の節を今のテストに合わせる。

## 確かめて問題が無かったこと

- 3 つの経路の一致を、テストに無い形でも試した(`'full'` のデッキ。Node の CLI・serve・エッジの順)。
  - 比を自動で選ぶ `'same'` の 2 段: `[[56,381.3],[461.3,762.7]]`、k 1.156 で 3 つとも同じ。
  - 自動の 2 段の venn・表: 3 つとも同じ。
  - 強調の枠の下の cycle: 3 つとも広がり、ラベルは 15.21pt のまま。
  - `.ts` の段(自動と比を書いたもの): CLI と serve が同じ。
  - 名前つき export の段: 広がる。
- `'full'` を書かないデッキは変わらない。
  - エッジ: `plan` は `room ? bareOf : 元の spec` で、`'full'` でなければ inset は 0。`widenColumns` はすぐ返る。自動の道の `grownPlan`・`fillWidth` は inset 0 で、main と同じ引数になる。
  - Node: `drawColumnFigure`・`growColumnFigure` は `full` が無ければ main と同じ。`.ts` の図は `drawn` をそのまま返す。
  - serve: `widenColumns` は `wide = []` で `drawnOf` を通すだけ。
  - `planColumns`・`planCells`: `columnScales` は、inset が無ければ main の `fits`・`common` と同じ値。
  - Node の比を書いた道は、警告を出す所を `finish` に移したが、`opts.warn` の順(段の順、1 つの段の中の fallback・fill-width・full-width・verdict・icon)は main と同じ。
- `deck-full-width` の条件: Node は `deck.slides[i]?.fit === 'full'`、エッジは `s.fit === 'full'` で決める。`accept` は Node が `cfg.accept`、エッジが `figureAccept(written.accept)` を見る。比を自動で選ぶ道でも、3 つの経路が同じ文を出した。
- 比を書いた道で 1 つの段が失敗したとき: Node は残りの段を広げるが、最後に errors で止まる(無駄な描画だけ)。serve は `drawn.includes(null)` で広げない。エッジは issues で止まる。
- `growColumnFigure` の `textSize`(`asked`)は、`growFigure` が描き直す 1 回の大きさなので、採った図の大きさと一致する。
- 段の `.ts` の inset: `growColumnFigure` が `insetOf` で読む。変異で `.ts` の inset を 0 にすると、`.ts` の段のテストが落ちる。
- エッジの `'same'` の変異(`widenColumns` で `false`)と、Node の比を書いた道の `'same'` の変異は、どちらもテストが落ちる。
- issue #767 の 2: CLI でも、`slides[0].figure.width`・`slides[1].columns[0].figure.width` の誤りに `fit: "full"` の案内が付く。
- CI はすべて通っている(test 1〜3、golden、smoke、pack、ooxml-xsd)。

converged: no(Minor 2)。

Blocker 0・Major 0・Minor 2・nit 2
