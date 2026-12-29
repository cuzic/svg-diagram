# PR #770 review (Opus, round 3)

対象: base `origin/main` … head `feat/deck-fit-full-u2` @ `fc694036`(ADR 0147 U2: 段とマスの `fit: 'full'`。D7 と、段・マスに効く D2・D3・D8。issue #767 の 2)

## 結論

2 回目の指摘(m1・m2・n1・n2)は直っている。実装には誤りが見つからなかった。3 つの経路(Node の `pptx-deck`・`slides`、`serve`・HTML のデッキ、エッジ)は、テストに無い形でも同じ位置と倍率になった。
残る指摘は、テストの穴が 1 つ(m1)と、PR 本文の文が 1 つ(n1)。m1 は作業用の写し(リポジトリの外)で変異を当て、`test/deck-full-width.test.ts` の 17 件がすべて通ることを確かめた。

## 前の round の指摘

| ID | 状態 | 確かめたこと |
| --- | --- | --- |
| m1 | 直った | `.ts` の段を上限で決まる表(幅なしと `width: 300`)にし、serve で倍率 1.5 を確かめる(`test/deck-full-width.test.ts:247`)。`widenColumnFigures` の `.ts` の道は CLI と serve で同じ関数なので、serve の倍率で `sourceWidth` を落とす変異を拾える。 |
| m2 | 直った(穴は 1 つ残る。下の m1) | (a) 比を書かない `'same'` の 2 段を `columnSlides` に足した(5 枚目)。(b) 比を自動で選ぶ段の venn の `deck-full-width` を 3 経路で見る。(c) 比を書いた段の cycle で、`'full'` と `'fill'`(`pad.x: 0`)の `sz` が同じことを、エッジと CLI で見る。(d) 名前つき export を段に置くスライドを `deck-ts-named-export.test.ts` に足した。 |
| n1 | 直った | ADR D8 に段(`slides[i].columns[j].figure`)とマス(`slides[i].cells[k].figure`)の場所を書いた。 |
| n2 | 直った | PR 本文に、1 回目と 2 回目の指摘から修正への表を足し、テストと変異の節を今のテストに合わせた(1 か所の言い過ぎは下の n1)。 |

## 指摘

### m1 (Minor): 比を自動で選ぶ段では、大きくしたラベルを広げるときに渡すことを、どのテストも押さえていない
- `lib/deck-render-figure.ts:232`(`growColumnFigure` が返す `textSize: asked`。`lib/deck-plan-node.ts:87`・`lib/present/render-deck.ts:153` が使う)、`lib/pptx-deck-edge-core.ts:211`(比を自動で選ぶ道の `grow` が返す `textSize`)。
- 根拠: 作業用の写しで、次の 2 つを変異にした。`growColumnFigure` の戻り値を `{result: out.r, inset}` にする(Node)。`grow` の戻り値を `{f: g.plan, ...b}` にする(エッジ)。それでも `test/deck-full-width.test.ts` の 17 件はすべて通った。
  試すと、強調の枠 3 つの下で、比を書かない 2 段(cycle と文)を置いた `'full'` のスライドは、今は `'fill'`(`pad.x: 0`)と同じ `sz` [1200,1425,1521,2775] になる。変異では、CLI もエッジも [1200,1331,1425,2775] になった(ラベルが 15.21pt から 13.31pt に戻る)。
  2 回目の m2 (c) を直したテスト(`:192`)は、cycle の段に `width: 1` を書いているので、比を書いた道(`renderDeckFigure` が返す `textSize`)しか通らない。比を自動で選ぶ道で `textSize` を出すのは、この PR で足した `growColumnFigure` とエッジの `grow` の戻り値で、テストが無い。
  PR 本文の変異の表の「段を広げるときに大きくしたラベルの大きさを渡さない → 同上」も、比を書いた道だけに当たる。
  ここが壊れると、D3 の「k はそのまま。文字は小さくならない」が、比を自動で選ぶ段(段の既定)で破れる。エッジと CLI は同じように壊れるので、経路の比べでも拾えない。
- 直し方: `:192` のテストに、比を書かない cycle の段(`columns: [{figure: cycle}, {text: '仮の文。'}]`)を `'full'` と `'fill'`(`pad.x: 0`)の 2 枚で足す。CLI とエッジで、2 枚の `sz` が同じことを見る。

### n1 (nit): PR 本文は `.ts` の段の倍率 1.5 を「CLI と serve で」確かめると書くが、テストは serve だけ見る
- PR #770 の本文の「テスト」の節(「`.ts` の段(幅なし・`width: 300`)を CLI と serve で: 線の端と倍率 1.5」)。`test/deck-full-width.test.ts:239-240`(CLI は線の端だけ)、`:247`(倍率は serve だけ)。
- 根拠: CLI の側で見るのは、1 つ目の表の左端と 2 つ目の表の右端だけ。倍率 1.5 を見るのは serve の `ks` だけ。広げる関数は 2 つの経路で同じなので、今のところ穴にはならない。ただ、本文は実際より多くを確かめたように読める。
- 直し方: 本文を「線の端は CLI と serve、倍率 1.5 は serve」に直す。CLI でも見るなら、表の枠の高さ ÷ 表の行の高さの和などで倍率を見る。

## 確かめて問題が無かったこと

- 3 つの経路の一致を、テストに無い形でも試した(Node の CLI・エッジ・serve の順に、枠の x と幅、serve の入れ子の `<svg>` の線の端)。どれも 1px 以内で同じだった。
  - 3 段(比を選ぶ。表・文・幅 400 を書いた表): 線は 56〜504 と 776〜1224。serve も同じ。
  - 見出し(`caption`)つきの、比を書いた 1:2 の段: 56 から 1224 まで、段の間は約 24px。
  - 暗い表の 2 マス: 板(`figure background`)が、CLI でもエッジでも線の内側(x 56.2、幅 571.5)にある。
  - `pad: {x: 40}` と `pad: {x: 30, y: 30}` の段: 書いた `pad.x` に関わらず線は端まで届く。`pad.y` は残る。
  - `'same'` のマス(treemap と表 2 つ): treemap だけが `deck-full-width` で残り、表はそろえた k 0.547 で広がる。3 つの経路とも同じ警告と位置。
  - `fit: 'width'` の段: 変わらない(k 0.86。inset なし)。
- `'same'` で広げた後に倍率が 1 段だけ上がって段からはみ出すことは無い。広げた図の k' はどれも、その段の幅と高さに入る値(`stretchToRoom` の 3. の確かめ)以上で、`planColumns` はそれらの最小を採る。どの段も自分の k' 以下で置かれる。
- `'full'` を書かないデッキは変わらない。
  - エッジ: `bareOf` は `'full'` でなければ元の spec と inset 0。`widenColumns` はすぐ返る。比を自動で選ぶ道の `grownPlan`・`fillWidth` は main と同じ引数になる。
  - Node: `fullOf` が undefined なら `drawColumnFigure`・`growColumnFigure` は main と同じ描き方。`widenColumnFigures` は呼ばれない。
  - serve: `widenColumns` は `drawnOf` を通すだけ。
  - `planColumns`・`planCells`: `columnScales` は inset が無ければ main の `fits`・`common` と同じ値。`columnFigure` の置き場所も同じ式。
- `deck-full-width` の条件: Node・serve は `deck.slides[i]?.fit === 'full'`、エッジは `s.fit === 'full'`(`fitOf` の前の、スライドに書いた値)。`accept` は Node が `cfg.accept`、エッジが `figureAccept(written.accept)`。広げられた図、デッキから受け継いだ `'full'` では出ない。
- エッジで作業量を減らした後は、段も広げない(`widenColumns` の `work?.simplified`)。そのとき inset は残るが、U1 の 1 枚の図と同じ扱いで、Node の経路には簡略化が無い。
- Claude Slides への書き出し(`slides-diagram.ts`)を、上の段とマスのデッキで回した。余白の警告(「余白にかかる」)は出ない。
- issue #767 の 2: `withWidthFullHint` は spec の一番上の `width` が `"full"` のときだけ、`path === 'width'` の誤りに案内を足す。`spec.ts` と `spec-selective.ts` の両方が通す。デッキでは `slides[0].figure.width` の場所で出る(テストあり)。
- README・`skills/svg-diagram/references/slides.md`・schema の `fit` の説明・ADR の D7・D8・状態の行に、U1 の「段とマスは `'fill'` と同じ」は残っていない。

converged: no(Minor 1)。

Blocker 0・Major 0・Minor 1・nit 1
