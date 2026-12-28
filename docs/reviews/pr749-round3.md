# PR #749 レビュー round 3（97cb5ccd: round 2 の m3 の直し）

対象: `fix/counter-wrap`（97cb5ccd）。比べたもの: base `1cf88670`（`/home/cuzic/.cache/wt-main-base`）と round 2 の `de17c5d0`。
読んだもの: `lib/layout-util.ts`（`evenSplit`・`rowChildGeometry`・`gridChildGeometry`）、`lib/layout-row.ts:137`、`lib/layout-group-row.ts:16-36`、
`lib/layout-metrics.ts`（`framesOf`・`runsOf`・`siblingSize`）、`lib/layout-areas.ts:44`（row を積むもう 1 か所）、`lib/rules.ts:190`、ADR 0014 の追記、変わったテスト。

試したこと（スクラッチの一時スクリプトで `checkDiagram(diagram({theme: 'blue', layoutCheck: 'strict'}).add(...))` の
layout-sibling-size を 3 つの版で比べた。worktree には何も残していない）:

| 入力 | base | de17c5d0 | 97cb5ccd |
| --- | --- | --- | --- |
| m3: `row([group([a], {width: 204}), group([b], {width: 200})], {justify: 'start', gap: 12})` | 1 | **0** | 1 |
| 同じで 200 / 204 | 1 | 1 | 1 |
| `row([a, b, c, d], {cols: 4})`（216 / 212 / 212 / 212） | 1 | 0 | 0 |
| `row([group × 4], {cols: 4})` | 1 | 0 | 0 |
| `row([a, b, c, d])`（stretch・4 枠） | 1 | 0 | 0 |
| `row([a, b, c])`（stretch・288 / 292 / 288） | 1 | 0 | 0 |
| `row([group × 4])`（stretch） | 1 | 0 | 0 |
| `group([row([a, b, c, d])])`（入れ子・208 / 204 / 204 / 204） | 1 | 0 | 0 |
| `row([group([row([a, x])]), group × 3], {cols: 4})`（入れ子の group 列） | 1 | 0 | 0 |
| `row([group([row(stretch × 4)], {width: 204}), group([z], {width: 200})], {justify: 'start'})` | 1 | 1 | 1 |
| `row([a{span: 2}, b{span: 2}], {cols: 4})`（n2） | 1 | 1 | 1 |
| `grid([a, b, c, d], {cols: 4})` | 1 | 0 | 1 |
| `grid([a, b, c], {cols: 3})` | 1 | 0 | 1 |
| `quadrant`（2×2 の cells） | 0 | 0 | 0 |
| `row([a … d] すべて width: 100)`（stretch） | 1 | 1 | 1 |

`node --test` で `layout-metrics`（新しい affinity `cols: 4` のテストを含む）・`layout-budget`・`rule-locations`・`spec-selective`・`wrap-*`・`tree`: 276 通過・0 失敗。`tsc --noEmit` 通過。

## 確認したこと

- **m3 の入力は再び出る。** group の 204 / 200 は `justify: 'start'` の行なので `evenSplit` が false になり、`run.every(f => f.even)` で飛ばされない。向きで出たり消えたりしなくなった。
- **affinity `cols: 4` は指摘なし。** `test/layout-metrics.test.ts` の spec からの affinity で layout-* は 0 件。手で書いた `row(..., {cols: 4})` の box・group も 0 件。
- **grid・quadrant・入れ子の group は `even` を誤って持たない。** `framesOf` の grid のマス（`lib/layout-metrics.ts:98`）と quadrant のマス（`:99`）は `even` を渡さないので常に false。
  `even` を立てるのは `lib/layout-row.ts:137` と `lib/layout-group-row.ts:27,36` だけで、どちらもその帯の `band` で `evenSplit` を計算する。
  入れ子の group の中の行は、その行の `band` で別に計算される（外の行の `even` を受け継がない）。`lib/layout-areas.ts:44` の row は `even` を持たない。
  1 つの run に `even` の枠とそうでない枠が混ざっても `every` なので飛ばさない（安全側）。
- **cols のない、stretch 以外の行は `even` にならない。** `evenSplit`（`lib/layout-util.ts:169-171`）は `cols` がなければ `band.justify === 'stretch'` のときだけ true。
  DSL の既定（`lib/dsl/box-row.ts:22`・`lib/dsl/mixed-row.ts:25`）は `'stretch'` を明示して入れるので、`undefined` が stretch として扱われる食い違いもない。
  `rowChildGeometry` も同じ `=== 'stretch'` で枝を分けるので、判定とレイアウトは一致する。
- `evenSplit` の cols の枝は `span` 1・`col` なし・子の数 = `cols` に限る。`rowChildGeometry` は `col + span - 1 > cols` で投げるので子が `cols` を超えることはなく、
  条件が緩すぎて別の配置を拾うことはない。

## Blocker / Major / Minor

なし。

## Nit

### n4. grid() の等分（216 / 212 / 212 / 212）が round 2 の版と違って再び出る

- 場所: `lib/layout-metrics.ts:98`（grid の子は `even` なし）、`lib/layout-util.ts:241`（`gridChildGeometry` は `gridColumns` で等分する）。
- 再現: `grid([box({title: 'a'}), box({title: 'b'}), box({title: 'c'}), box({title: 'd'})], {cols: 4})` → base 1 件、de17c5d0 0 件、97cb5ccd 1 件。
- base と同じなので退行ではなく、ADR 0014 の追記も「レイアウトが等分した行」と行に限っている。ただ grid のマスも作者には揃えようがないので、
  #746 の理由はそのまま当てはまる。含めるなら `:98` で `addBox(c, \`grid${i}\`, true)`。今のままでよければオーナー判断として残す。

### n5. rules.ts の説明が判定の範囲と合っていない

- 場所: `lib/rules.ts:190`「cols の等分で余りを配った幅は数えない」。
- 今は flex の揃った stretch の行（`row([a, b, c, d])` の 216 / 212 / 212 / 212）も数えない。ADR の追記に合わせて「レイアウトが等分した行（cols の 1 列ずつ、または flex の揃った stretch）」にすると
  `check --explain` と挙動がそろう（round 2 の m3 の直しの最後に書いた点の残り）。

### n6. stretch の行で全員に同じ `width` を付けると、レイアウトは等分なのに指摘が残る

- 場所: `lib/layout-util.ts:171`（`c.width === undefined`）。`rowChildGeometry` の stretch の枝は `width` を見ない。
- 再現: `row([a, b, c, d].map(t => box({title: t, width: 100})))` → 216 / 212 / 212 / 212 で 1 件（base も 1 件）。
- 作者は `width` を消せば済む（実際には効いていない指定）ので、指摘が出ること自体は害が小さい。ただし文言は「cols / flex で揃える」なので、
  直し方が伝わらない。`evenSplit` から `width` の条件を外すか、そのままにするか。

round 2 の n2（cols の行で span 2 が 2 つ）・n3（`longestUnitWidth` と数字の組）は変わらずオーナー判断。

## 判定

m3 は直った。等分の判定は row と group-row の 2 か所だけで立ち、grid・quadrant・入れ子・stretch 以外の行に漏れていない。
Major・Minor は残っていないので、この PR は収束した。n4〜n6 は文言や範囲の整理で、マージを止めるものではない。
