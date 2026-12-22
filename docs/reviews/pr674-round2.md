# PR #674 レビュー 第 2 回（wrap の既定を bunsetsu-soft に）

結果: Blocker 0 / Major 0 / Minor 1 / nit 1。**収束した。**

確認: `biome lint .` エラー 0（警告 28、info 16）。`tsc --noEmit -p .` 通過。`node --test test/wrap*.test.ts test/layout*.test.ts test/tree*.test.ts test/toc*.test.ts test/bpmn*.test.ts test/swimlane*.test.ts` 409 件すべて通過。

## 第 1 回の指摘

- **M1 直った。** 第 1 回の probe を流し直した。既定の SVG は、table・pyramid・chevron で `'bunsetsu-soft'` と一致し、`'phrase'` とは違う。`lib/core.ts:280` は `def.nodeBoxes` の帯にだけ `nodeWrap` を渡す。
- **M2 直った。** discussionMap は、幅 640〜1600 のどれでも、既定と `'phrase'` の SVG が一致する（`discussion.ts:56` が `ctx.nodeWrap ?? ctx.wrap`）。
- **m1 直った。** `test/wrap-soft.test.ts` が、既定の box と table が bunsetsu-soft になること、causeTree が phrase のままなこと、既定のときに `wrap-fell-back` を出さないことを固定する。
- **m2 直った。** SKILL.md と auto-layout.md を README に合わせた。
- **m3 そのまま**（下の Minor）。

## 漏れの確認（nodeBoxes が要る帯）

- 箱を `measureNode` / `diamondLines` で測るモジュールは tree・toc（causeTree）・ladder・states・fta・bowtie・cloud・layout-swimlane-auto(-vertical)・discussion。どれも `nodeWrap` を受け取るか、`nodeBoxes` の外部の帯を通る。
- sequence（参加者の見出しと注記）・forest（行の見出し）は文章の扱いで、bunsetsu-soft で正しい。pert・causalLoop・dependency（semnet）は節点のラベルを `wrap` で折らない。pert の probe では、既定・phrase・soft の SVG が一致した（causalLoop の probe は、どの折り方でも同じ「密すぎる」エラーで止まった）。足すべき帯はない。
- 入れ子: tree・flowchart・causeTree を group / row / areas の中に置いても、既定の SVG は `'phrase'` と一致する（probe: `rev674r2/nest.ts`）。

## Minor

**m1（第 1 回の m3 のまま）. 既定の図すべてが bunsetsu-soft の try/catch を通る**
- `lib/layout-core.ts:72` の `catch {}` は、どの例外も飲んで phrase で描き直す。author の誤りがある図は、2 回レイアウトしてから失敗する。結果は正しい。ADR 0094（作業の上限）を実装するときの前提として残す。この PR で直さなくてよい。

## nit

- `nodeBoxes` を読むのは `core.ts:280` の外部の帯の道だけ。`internal: true` の discussion・swimlane と、描かない `bpmn` の autoDefinition では効かない（それぞれ自分で `ctx.nodeWrap` を使う）。印としては害はないが、`band-def.ts` の説明に「外部の帯だけで読む。内部の帯は `ctx.nodeWrap` を自分で使う」と 1 行足すと誤解しにくい。
