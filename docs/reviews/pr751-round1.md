# PR #751 レビュー round 1（roleTags の付いた causeTree には toc-legend-suggested を出さない）

対象: `fix/legend-suggested-roletags`（a740946d）、base `origin/main`。
読んだもの: `lib/bands/cause.ts`（`tocDiagramFindings`）、`lib/toc-rules.ts:137-155`、`lib/dsl/cause.ts:19,42-70,90-103`（`ROLE_TAGS`・`transitionUnits`・band の `roleTags` は解決済みの map）、
`lib/cause-roles.ts`（役割ごとの見た目）、`lib/legend-notation.ts:100-103`（`legend: 'auto'` が tag 済みの役割だけ見本から省く）、`lib/core.ts:252-254`・`lib/spec-selective.ts:153`、
`lib/spec-parts/cause-tree.ts`、`docs/adr/0029-reading-aids-from-book-review.md:30-32`、`test/spec-selective.test.ts:391-403`、追加されたテスト。

試したこと（スクラッチの一時スクリプト。worktree には何も残していない）:

- DSL の `checkDiagram` で `toc-legend-suggested` の件数: 混在（tag 付き crt + tag 無し crt）→ 1、両方 tag 付き → 0、`roleTags: {root: '真因'}` → 0、`roleTags: {}` → 0、
  tag 無し crt + `mirrors` で tag 付き frt → 1、tag 付き crt + tag 付き frt（mirrors）→ 0、`transitionUnits` の tt に `roleTags: true` → 0、tt で tag 無し → 1。
- spec（`renderSpec` の selected と `renderInBrowser(specToDiagram(...))` の legacy）: tag 付き crt 1 本 → 0 / 0、`roleTags: {root: '真因'}` の crt + tag 無しの crt → 1 / 1。一致。
- `renderInBrowser` で SVG を見た: tt に `roleTags: true` → 【…】は 1 つも書かれない。prt（goal・obstacle・io）に `roleTags: true` → 【ゴール】だけ。
  tag 付き crt に `legend: 'auto'` → 凡例に「好ましくない現象(UDE)」の見本が残る。
- `node --test test/toc*.test.ts test/spec-selective.test.ts test/rule-locations.test.ts`: 319 通過・0 失敗。

確認できたこと（問題なし）:

- 混在の図: tag 無しの tree が 1 本でもあれば 1 回だけ出る（`some` のまま）。
- legacy との一致: legacy も selected も `causeDefinition.verify.diagramFindings`（`lib/core.ts:252`）の同じ関数を通るので、分岐はできない。
  `test/spec-selective.test.ts:391` の parity テストも通る。
- roleTags がオブジェクト: band には `{...ROLE_TAGS, ...opts.roleTags}` の解決済み map が入る（`lib/dsl/cause.ts:97`）ので truthy。`{}` も既定の語を書くので抑止で正しい。
- mirrors: `mirrorOf` は band 自身の `roleTags` に触れない。mirrors する側・される側それぞれの band の `roleTags` で判定される。

## Blocker

なし。

## Major

### M1. 「roleTags がある」を「役割が文字で書かれている」とみなすが、roleTags が書くのは root / goal / injection / start の 4 つだけ

- 場所: `lib/bands/cause.ts:30`（`!b.roleTags` で band ごと抑止）。
- 起きること: roleTags が文字にするのは `ROLE_TAGS`（`lib/dsl/cause.ts:19`）の 4 役割だけ。ude（danger）・de / io（new）・action（changed）・need（solid）・
  precondition（灰の破線）・obstacle（六角形）・tipping（danger の二重枠）・trim（破線）は、roleTags を付けても色と枠でしか区別されない
  （`lib/cause-roles.ts`）。なのに band に roleTags があれば凡例の案内を丸ごと止める。ADR 0029（`docs/adr/0029-reading-aids-from-book-review.md:30`）は
  「`toc-legend-suggested` は、省いた（tag で説明される）キーを凡例に無いと数えない」と**キー単位**の除外を決めており、band 単位の除外はそれと食い違う。
  `legend: 'auto'` 側（`lib/legend-notation.ts:103`）はキー単位なので、tag 付きの crt でも UDE の見本を出す。つまり同じ図について「凡例は要る（auto は UDE を描く）」と
  「凡例を勧めない」が並ぶ。
- 再現:
  - 何も書かれないのに止まる: `const {nodes, links} = transitionUnits([{id: 'a', current: '今', need: '要る', action: 'やる', result: '済む'}]);`
    `checkDiagram(diagram({theme: 'blue'}).add(causeTree(nodes, links, {tree: 'tt', roleTags: true})))` → `toc-legend-suggested` 0 件。SVG に【…】は 0 個
    （tt には tag の対象の役割が無い）。`roleTags` を外すと 1 件。
  - prt: `causeTree([{id: 'g', label: '目標', role: 'goal'}, {id: 'o', label: '壁', role: 'obstacle'}, {id: 'i', label: '中間', role: 'io'}], [{from: 'i', to: 'g'}, {from: 'o', to: 'i', kind: 'blocks'}], {tree: 'prt', roleTags: true})`
    → 書かれるのは【ゴール】だけ、障害・中間目標は形と色だけなのに 0 件。メッセージ（`lib/toc-rules.ts:138`）が例に挙げる「障害」そのものが文字にならない。
  - 追加されたテストの crt（root + ude）も、ude は色だけ。
- 直し: `legend-notation.ts:103` と同じ判定で、tag で書かれない役割のノードが残るかを見る。
  `causes.some(b => b.tree !== undefined && b.nodes.some(n => n.role && n.role !== 'effect' && n.role !== 'step' && !b.roleTags?.[n.role as keyof typeof b.roleTags]))`。
  ただしこれだと ude を持つ普通の crt では roleTags を付けても出続ける（PR の狙いと逆になる）。それで良いならメッセージの
  「または causeTree({roleTags: true}) で役割を文字にする」を「root / goal / injection / start は roleTags で文字にできる」程度に弱める。
  band 単位の抑止を残す（＝ 4 役割以外は凡例なしで良いと決める）なら、ADR 0029 の D1 を書き換え、少なくとも tag の対象の役割が 1 つも無い band
  （tt・nbr・ude だけの crt など）は抑止しない条件にする。どちらにするかはオーナー判断。

## Minor

なし。

## Nit

### n1. spec 経路のテストに roleTags の場合が無い

- 場所: `test/spec-selective.test.ts:391-403`（parts は roleTags 無しの 2 本だけ）、`test/toc-rules.test.ts:202`（DSL だけ）。
- 起きること: 今は同じ関数を通るので一致する（上で確認）が、spec 側で roleTags が band に渡らない回帰（`build` の `withoutType` 周り）を捕まえない。
- 再現: なし（今は通る）。
- 直し: 391 行の parts に `{...causeTreePart.example, roleTags: true}` 版を 1 回足し、selected と legacy がどちらも 0 件になることを見る。
