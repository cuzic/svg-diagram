対象: PR #554 `docs/adr-0070-edge-height` @ bbf4868f(base `main` fcf5396b)。ADR 0070 D7 の追記(2026-12-03)と U7

# ADR 0070 レビュー(第 3 巡、Opus。U7: 高さの上限を超える図のフォールバック)

## 結論(先に)

方向は正しい。問題の記述は測定で確かめた。「今は断られている図だけが変わる」は、edge の 1 枚の図については成り立つ。Major は 2 件ある。

- (M1) 硬い高さの上限を持つ呼び出しは edge だけではない。Node の `renderSpec` にも上限がある。これを決めずに外しているので、同じ spec が Node と edge で違う図になる。
- (M2) U7 のテストでは、U7 自身が挙げる変異を殺せない。ADR 0073 D1 (g) の不変条件も固定されていない。

どちらも ADR の文言の修正で済む。

## 確かめたこと(コードと測定)

- **bisect**: 測った。found39.jsonl の #7 の spec を Node の `renderSpec` で描き、`contentHeight` を記録した。
  - `b355fba9^1`(PR #399 の前): 4,632px
  - `b355fba9`(PR #399): 6,992px
  - main(fcf5396b)の `fitLineScale`: `{drop:0, exchange:true}` 6,992 → drop 1..4(`exchange:false`)で 6,402・5,812・5,222・4,632。最初の配置の `taller` は false
  - ADR の数字と一致する。PR #399 の時点ではフォールバックがまだ無く、PR #402 の「収まらなければ最初の図」がこの状態を残した。
- **「core は edge の上限を知らない」**: 正しい。`fitLineScale` が見るのは `data.canvas.height` だけ(`lib/layout-cause-fit.ts:12`・`:20`)。`MAX_EDGE_HEIGHT` を使うのは edge の入口だけ(`lib/spec-edge-core.ts:15`・`:63`、`lib/pptx-edge.ts:36-37`、`lib/pptx-selective-edge.ts:24-26`)。
- **高さの単位**: 実装を待たずに答えられる。SVG の高さは `placed.canvasHeight`(`lib/core.ts:437`)で、これは `max(contentHeight, canvas.height)`(`lib/layout-core.ts:163-165`。`fit: 'content'` のときは `contentHeight`)。U7 が働くのは `contentHeight > canvas.height` のときだけなので、そのとき SVG の高さは `contentHeight` に等しい。題・凡例・出典行・余白は `contentHeight` に含まれる(帯として積まれ、`d.pad` も足される)。後の `retouch`・`Math.max(1, …)`(`lib/core.ts:321-331`)は高さを変えない。
- **「変わるのは今断られている図だけ」**: 1 枚の図の edge については成り立つ。U7 の条件「残す図 > maxHeight」は、edge の `r.height > maxHeight`(厳密な `>`)と同じ値の比較だから。
- **デッキ**: canvas を持てない。`validateDeck` が canvas を断る(`lib/deck-spec-core.ts:168-169`、`lib/deck-spec.ts:11`)。`fitLineScale` は canvas が無ければすぐ返す(`lib/layout-cause-fit.ts:12`)。したがって、デッキの幅の探索・`growFigure`・`chooseColumns`(`lib/pptx-deck-edge-core.ts:57-120`)で、断られていた候補が通るようになって選択が変わる、ということは起きない。`planFigureEdge` に `maxHeight` を通しても害は無い。
- **追加の配置は要らない**: main のループは、どの配置も収まらなければ最後に `drop = first.seen`・`exchange: false` を必ず作る(`lib/layout-cause-fit.ts:17-22`)。U7 は、その結果を捨てずに持っておけば済む。Issue #553 は前提ではない。

## 指摘

### Major

**M1. Node の `renderSpec` の上限が範囲から外れていて、edge と Node で図が分かれる**

- 根拠:
  - Node にも硬い上限がある: `MAX_FIGURE_HEIGHT = 8000`(`lib/spec-node-result.ts:12`)、`r.height > maxHeight` で断る(`:26`)。呼び出し側も `maxHeight` を渡せる(`lib/spec-render.ts:26-27`・`:53`、`lib/spec-selective-node.ts:13`・`:26`)。
  - 追記は「`maxHeight` を渡さない呼び出し(CLI・Node の `render`・`check`)では出力を変えない」とだけ書き、`renderSpec`(`svg-diagram spec` の道)に触れていない。
- 起きること:
  1. #7 の図は、Node では倍率つきの 6,992px で描かれ、edge では倍率なしの 4,632px で描かれる。同じ spec でも、出力が実行環境で決まる。
  2. 倍率つきが 8,000px を超え、倍率なしが 8,000px 以下の図は、Node では今のまま断られる。edge では、6,000px 以下なら描かれる。上限の緩い側が断り、厳しい側が描く。
  3. MCP の `check` が `maxHeight` を渡さない入口を使うなら、検査した図と描いた図が違う(この repo からは確かめられない)。
- 直し方: 決定の範囲を「硬い上限で断るすべての入口」にする。`finishNodeSpec` を呼ぶ 2 つの `renderSpec` も、解決した上限(`opts.maxHeight ?? MAX_FIGURE_HEIGHT`)を渡す。Node を外すなら、外す理由と、上の 1〜3 を受け入れることを書く。MCP の check と render が同じ `maxHeight` を使うことも、決定か確認事項に書く。

**M2. U7 のテストでは、U7 が挙げる変異を殺せず、要の不変条件も固定されない**

- 根拠:
  - テストは「上の 3840×2160 の図が edge で 3840×4632」の 1 本が主になっている。
  - 変異「`exchange: true` の図を採る」は、全部の倍率を外した配置で高い並びの交換が結果を変える図でなければ死なない。#7 の図は最初の配置で `taller: false` で、交換ありと交換なしの配置が同じになりうる。
  - 変異「`maxHeight` を渡さない入口がある」は、4 つの入口それぞれのテストが無ければ死なない。テストは「edge で」の 1 つしか書いていない。
  - 実行時間: この図は Node で約 27 秒かかる(found39.jsonl の `node_ms` 26955)。ADR 0073 の帯の測定でも、4 帯で 36 秒の例がある(Issue #553)。入口ごとに回すと CI が重い。
  - 4,632 という px を直書きするのは、CI のフォントで動く(ADR 0073 のテスト 9 は、同じ理由で H を測ってから決めている)。
- 固定されていないもの:
  1. `taller` のときに比べる「残す図」が `fallback`(`drop:0, exchange:false`)であって `out` でないこと。`out` で比べると、高い並びが倍率を外させる。これは ADR 0073 D1 (g) の「交換が `lineScaleDropped` の原因にならない」に反する。
  2. 境界: 残す図 = maxHeight なら変えない。全部外した図 = maxHeight なら採る。
  3. 全部外した図も maxHeight を超えるとき、今と同じ図を返すこと。
  4. 再配置が例外を投げた道(M5 も見よ)。
  5. 採った図の所見: `cause-line-scale-dropped` が `seen` 個、`slide-canvas-overflow` が 1 つ。
- 直し方:
  - (a) `fitLineScale` の単体テストを足す。stub の `layout` を使う(ADR 0073 テスト 9 (e) と同じ形)。高さを返す表で 1〜4 を固定し、採った呼び出しが `{drop: seen, exchange: false}` であることを確かめる。`exchange: true` の変異と、比べる相手(`out` か `fallback` か)の変異はこれで殺せる。
  - (b) 入口ごとのテストでは、小さい canvas の図に、呼び出し側の `maxHeight` を倍率つきと倍率なしの高さの間の値(測ってから決める)で渡す。4 つの入口はどれも `maxHeight` を受け取る。これで速く回り、渡し漏れの変異も殺せる。
  - (c) #7 の図は 1 本だけにする。期待は px の直書きでなく関係で書く: `height ≤ 6000`、`drop = seen` の配置と同じ高さ、全部の帯が `lineScaleDropped`。

### Minor

**m1. 採らなかった案の費用の説明が、main の現状と合っていない**

- 根拠: 追記には「上限の内に収まる最少の外し方を探す案は、配置が最大で帯の数だけ増え」「配置は 1 回で済む(Issue #553 の近道が同じ配置を先に作る)」とある。しかし main では、何も収まらないとき drop 1..seen を**すでに全部配置している**(`lib/layout-cause-fit.ts:17-22`)。#7 なら 5,812(drop 2)が 6,000 以内で、帯 2 つの倍率を追加の費用なしで残せる。費用が生じるのは、#553 の近道が中間の配置を省いた後だけ。全部外した図も、近道が無くてもループの最後の配置として必ずある。U7 の依存「Issue #553」は要らない。
- 直し方:
  - 案の比べを正しく書く: 「main では最少の外し方は無料だが、#553 の近道(全部外しても canvas に収まらなければ中間を作らない)と両立させるため、全部外した図を採る」。
  - U7 の依存から #553 を外すか、「#553 の後に入れるなら、近道が作った配置を使う」と条件に書く。
  - 依存を外すなら、#553 がこの道で返す図(現状は最初の図)を U7 と整合させることを、#553 側に書く。

**m2. 「PR #399 の前の core と同じ図になり」は言いすぎ**

- 根拠: 一致を確かめたのは高さ(4,632px)だけ。PR #399 の後、CRT の配置は ADR 0073 U1〜U3、ADR 0075 U1、ADR 0080、ADR 0088 の retouch などで変わった。ADR 0073 は「交換なしの再配置も…main とバイト単位では同じでない」と自分で書いている(ADR 0073 の 297 行)。
- 直し方: 「この図では PR #399 の前と同じ高さになる」に改める。理由は「倍率を受ける帯がどれも倍率を持たない、いちばん低い配置」で足りる。

**m3. 比べる高さを「実装で確かめて書く」と先送りしているが、今決められる。selective の pptx の記述も不正確**

- 根拠: 上の「高さの単位」のとおり、発動するときは SVG の高さ = `canvasHeight` = `contentHeight` になる(`lib/layout-core.ts:163-165`、`lib/core.ts:437`)。また、追記は「今 `r.height` と比べているのと同じ値」と書くが、`planSelectedFigureEdge` が比べているのは `prepared.placed.canvasHeight`(`lib/pptx-selective-edge.ts:25`)。値は同じだが、名前が違う。
- 直し方:
  - 「`contentHeight > canvas.height` のとき SVG の高さは `contentHeight` に等しいので、`fitLineScale` は `contentHeight` を `maxHeight` と比べる(`>` で、edge と同じ)」と書く。
  - 入口は「解決した上限(`opts.maxHeight ?? MAX_EDGE_HEIGHT`)」を渡すと書く。

**m4. `maxHeight` を core へ届ける道を決めていない**

- 根拠: `fitLineScale(data, layout)` が受け取るのは `DiagramData` だけ(`lib/layout-cause-fit.ts:10`、呼び出しは `lib/layout-core.ts:65`)。edge には、core へ入る道が 2 つある。
  - 古い道: `renderInBrowser(d, {measure})`(`lib/web.ts:53`。`opts` に上限が無い)
  - selective の道: `prepareVerifiedSpecRender` / `prepareSpecLayout` → `prepareBands`(`lib/spec-selective.ts:152-170`)
- 直し方: 上限を、`prepareBands` の option と `renderInBrowser` の option から、`DiagramData` の内部の field(または `createLayoutWith` の引数)へ渡す、と決める。JSON spec・DSL・schema の field にはしない(利用者が設定できるものにしない)と明記する。

**m5. 例外の道と、単調でないときの扱いが書かれていない**

- 根拠:
  - 再配置が例外を投げると、main は `fallback ?? out` を即座に返す(`lib/layout-cause-fit.ts:19`)。このとき全部外した図は無い。
  - 追記は「全部外した図がいちばん低い(測った範囲では単調)」に頼っている。単調でなければ、中間の配置が上限に収まるのに、全部外した図は超えて断られる、ということが起こりうる。
- 直し方: どちらも「今のまま(最初の図を残し、edge が断る)」と明記する。テスト(M2 の 4)に入れる。

**m6. ADR 0073 D1 (g) との関係を書いていない**

- 根拠: ADR 0073 は、「何をしても収まらないときに返す図は、交換なしの最初の図」と決めている(67 行・297 行)。U7 はこれに例外を足す。ADR 0073 の 7 行目のとおり、ほかの ADR の決定を変えるときは、その ADR に注記を足すのがこの repo の慣習。
- 直し方:
  - ADR 0073 D1 (g) に「ADR 0070 U7 で、呼び出し側の `maxHeight` を超えるときは例外」の注記を足す。
  - U7 の決定に、「`taller` のとき比べる『残す図』は交換なしの図(`fallback`)。だから交換が倍率を外させることは無い、という D1 (g) の主張は保たれる」と書く。

**m7. もっと単純な案「何も収まらなければ、いつも全部外した図を返す」を検討していない**

- 根拠: 上限を core に通す仕組みが要らなくなり、Node と edge も揃う(M1 が消える)。代わりに、CLI と Node でも canvas からはみ出す図の出力が変わる。PR #402 の「はみ出しは倍率のせいではないので倍率を残す」という決定にも反する。
- 直し方: 採らなかった案に 1 行足し、退ける理由(今描けている図の出力を変える、PR #402 の決定)を書く。

### nit

- n1. 最初の段落の「図全体のフォールバックが…断らせることがある」は、原因の書き方がずれている。原因は PR #399(倍率)で、#402 のフォールバックはそれを直しきらなかった。bisect の文とも合わせる。
- n2. 「MCP の今のサーバー」が PR #399 の前の core で動いている、という主張は、この repo からは確かめられない(`worker/` は present の Worker で、描画の入口を import していない)。出典(版・日付)を添える。
- n3. 依頼の対象にもある `lib/layout.ts` は、main には無い(今は `lib/layout-core.ts:65`)。ADR 0070 の PR #402 の追記(235 行)と ADR 0073 の 297 行に、古いパスが残っている(この PR で入ったものではない)。
- n4. デッキが U7 の影響を受けない理由(canvas を断る、`lib/deck-spec-core.ts:168-169`)を 1 行書いておくと、「デッキの選択が変わるのでは」という問いを先に閉じられる。

## 件数

- Blocker 0
- Major 2(M1 Node の上限・edge との不一致、M2 テストと変異)
- Minor 7(m1〜m7)
- nit 4(n1〜n4)

converged: no (Blocker 0 / Major 2 / Minor 7 / nit 4)
