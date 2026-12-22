# PR #674 レビュー 第 1 回（wrap の既定を bunsetsu-soft に）

結果: Blocker 0 / Major 2 / Minor 3 / nit 1。収束していない（Major が残る）。

確認: `biome lint .` エラー 0（警告 28）。`tsc --noEmit -p .` 通過。`node --test test/wrap*.test.ts test/layout*.test.ts test/tree*.test.ts test/toc*.test.ts` 299 件すべて通過。

## Major

**M1. 表・グラフの文字は bunsetsu-soft にならない。PR の本文・README・JSDoc の説明と違う**
- `lib/core.ts:280` は、band-def の外部の帯（`internal: true` でない帯）すべてに `wrap: ctx.nodeWrap ?? ctx.wrap` を渡す。既定では `nodeWrap = 'phrase'` なので、外部の帯はすべて `'phrase'` のまま。
- 外部の帯は木の図だけではない。`table`・`chart` 全般（bars・combo・sankey・heatmap・treemap…）・`gantt`・`timeline`・`chevron`・`cycle`・`funnel`・`venn`・`quadrant`・`concentric`・`people`・`legend`・`status`・`wordart`・`math`・`plane`・`valueChain`・`sequence` も含む。
- 再現: `diagram({width: 400}).add(table([{label:'項目'},{label:'説明'}], [['a','受付後の確認と引き継ぎを同じ画面で見られ、当番が代わっても経緯を追いやすい']]))` は、既定の SVG が `wrap: 'phrase'` と一致し、`wrap: 'bunsetsu-soft'` とは一致しない。`chevron` も同じ。
- 既定で変わるのは内部の帯だけ: box・caption・banner・grid / group / grouprow / row（キャンバスを含む）・areas・pyramid・chat・comic・wireframe / screens / stateMatrix。examples の差が 8 図にとどまるのもこのため。
- 直し（どちらか）:
  - (a) 外部の帯の定義に「木の図か」を持たせ（例: `def.nodeWrap === true`）、木の図・フロー図（states・fta・bowtie・cloud・classes・bpmn・flow・why-why-tree など）にだけ `nodeWrap` を渡す。表・グラフは `ctx.wrap` を受け取る。
  - (b) 実装はこのままにして、本文・README・`types/core.ts` の JSDoc を「既定で変わるのは box・キャンバス・ワイヤーフレームなどの内部の帯だけ。表・グラフ・ガントなどは phrase のまま」に直す。
- どちらにしても、変わる帯と変わらない帯を README に書く。

**M2. discussionMap の列の幅を、文章の折り方（bunsetsu）で測っている。箱は phrase で折るので、2 つが食い違う**
- `lib/bands/discussion.ts:56`（`widenGraph` の `natural`）が `ctx.wrap` のまま。discussion は内部の帯なので、既定では `'bunsetsu'` で測る。一方、中で積む `flowchart`（states、外部）は core.ts 経由で `'phrase'` で折る。
- PR は discussion を「今まで通り phrase」の側に挙げているが、出力は変わる。
- 再現: `examples/discussion-map.ts` の nodes / edges を `width: 1600` で描く。既定と `wrap: 'phrase'` で SVG が違う。phrase では「新しい問い合わせ窓口をどの方法で試験導入す / るか」、既定では 1 行になり、矢印の位置も変わる（940〜1400px では一致）。
- 測る幅と折る幅の折り方が違うと、列が phrase に必要な幅より狭くなり、行が増えることもある。
- 直し: `ctx.nodeWrap ?? ctx.wrap` にする（1 行）。

## Minor

**m1. 新しい既定と木の図の例外を固定するテストが無い**
- PR はテストを足していない。今は examples の golden が間接に守るだけ。M1 のような食い違いも、テストでは見つからなかった。
- 足すもの: (1) `wrap` を書かない box が `'bunsetsu-soft'` と同じ SVG になる。(2) 既定の tree / causeTree / stateDiagram / swimlane が `'phrase'` と同じ SVG になる。(3) M1 で決めた側の table / chart。(4) 既定のまま phrase に戻った図が `wrap-fell-back` を出さない（`wrap: 'bunsetsu-soft'` を書いた図は出す。今の `test/wrap-soft.test.ts` は書いた側だけを見る）。

**m2. スキルの説明が古い**
- `skills/svg-diagram/SKILL.md:106`「既定 `wrap: 'phrase'`」、`skills/svg-diagram/references/auto-layout.md:32`「既定は `'phrase'`」。README に合わせる。

**m3. 既定の図すべてが bunsetsu-soft の try/catch を通る**
- `lib/layout-core.ts:72` の `catch {}` はどの例外も飲み、phrase で全体を描き直す。今までは `bunsetsu-soft` を書いた図だけだった。author の誤り（id の重複など）のある図は、既定でも 2 回レイアウトしてから失敗する。結果は正しいが、重い図では時間が倍になる。ADR 0094（作業の上限）を実装するときは、この catch が既定の道に入ったことを前提にする。

## nit
- `lib/types/core.ts` の `WrapEnv.nodeWrap` の説明「a tree-like figure's boxes (measureNode)」は、M1 の (b) を取るなら「外部の帯すべて」に直す。

## 問題なし
- 再折り返しをする検査・出力: verify / inventory / pptx / html / mid-word / narrow-wrap は、配置した行を読むだけで、図の `wrap` で折り直さない。`deck-layout.ts` の `'phrase'` / `'bunsetsu'` はスライドの文字の固定の折り方で、図の `wrap` とは関係しない。`spec-selective.ts` と `legacy-core.ts` は `wrap` をそのまま渡す（書かなければ undefined）。
- 木の図の側: tree・causeTree（toc.ts）・decisionLadder・swimlane（時間・auto）は直した。states・fta・bowtie・cloud・classes・bpmn・flow は外部の帯なので、core.ts で `'phrase'` を受け取る（`env.wrap` のままで正しい）。
- `wrap-fell-back` の抑止: 既定のときだけ出さない。`.svg-diagram.json` の `wrap` は `d.wrap` を埋めるので、書いた扱いになり、例外も消える（README の「書けばどちらもその折り方」と一致）。
