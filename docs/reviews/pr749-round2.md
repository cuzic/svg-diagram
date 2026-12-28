# PR #749 レビュー round 2（de17c5d0: round 1 の M1・m1・m2・n1 の直しと、#746 の等分の幅を layout-sibling-size に数えない）

対象: `fix/counter-wrap`（de17c5d0）。比べた base: `1cf88670`（PR の base。`/home/cuzic/.cache/wt-main-base`）。
読んだもの: `lib/wrap.ts`（`runGlueOf`・`longestUnitWidth`・`scriptRun`・`wrapStyledAtoms` の 2 段の戻し・`pushOut` の `runGlueOf(cur, 'bunsetsu')`・
孤立文字の直しの `runGlued`）、`lib/tree.ts:83`・`lib/deck-layout.ts:106`（`longestUnitWidth` の呼び手）、`lib/layout-metrics.ts`（`framesOf`・`runsOf`・`siblingSize`）、
`lib/layout-util.ts`（`gridColumns`・`rowChildGeometry`・`gridChildGeometry`）、`lib/layout-row.ts`（`rowGeometry`）、変わったテスト。

試したこと（スクラッチの一時スクリプトで base と PR の同じ入力を比べた。worktree には何も残していない）:

- `wrapText` を 1 文字 10px の `atomWidth` で 28 通り（round 1 の表の全部と、下の表の入力）。
- `checkDiagram(diagram({theme: 'blue', layoutCheck: 'strict'}).add(row(...)))` で layout-sibling-size の数を 6 通り。
- `node --test` で `layout-budget`・`rule-locations`・`spec-selective`・`layout-metrics`・`wrap-*`・`tree`・`fit-tree`・
  `title-balanced-wrap`・`text-narrow-wrap`・`steps-numbered-wrap`: 311 通過・0 失敗。

## round 1 の所見の確認

| 所見 | 入力（幅・mode） | base | de17c5d0 | 判定 |
| --- | --- | --- | --- | --- |
| M1 | `2026年度事業計画書`（80・phrase / bunsetsu） | `2026` / `年度事業計画書` | 同じ | 直った（round 1 の PR は `2026年度事業` / `計画書`） |
| M1 | `ISO9001認証取得支援`（100） | `ISO9001` / `認証取得支援` | 同じ | 直った |
| M1 | `１２３４年度事業計画書`（80） | `１２３４` / `年度事業計画書` | 同じ | 全角の数字でも 2 段の戻しが効く |
| m1 | `期間は１２回`（40） | `期間は１` / `２回` | `期間は` / `１２回` | 直った |
| m1 | `全体の１２％`（40） | `全体の１` / `２％` | `全体の` / `１２％` | 直った |
| m2 | `期間は5ヶ月`（50・phrase / bunsetsu） | `期間は5` / `ヶ月` | `期間は` / `5ヶ月` | 直った |
| n1 | 半角 `%` の枝 | — | 消えた（`lib/wrap.ts:51` のコメントで理由も残る） | 直った |

2 段の戻し（`lib/wrap.ts:116-123`）は正しい。数字のつなぎは 1 つの単位に高々 1 つ（数字の前の漢字・カタカナは数字につながらず、
`isWideDigit` は全角数字どうしだけ）なので、`'number'` を外して `i` から組み直すと「数字の塊」と「助数詞から先の連なり」に分かれ、
後ろの連なりは次の周回で普通の単位として扱われる。組み直した単位がまだ長いとき（`１２３４５６７８` @40）は今までどおり文字ごとになる。
`runGlued`（孤立文字の直し）と `pushOut` の `glued[...]` は真偽で見るので `'number'` もつながりとして扱われ、round 1 の挙動と変わらない。

副作用として見た入力（いずれも base より良いか同じ。所見にしない）:

| 入力（幅） | base | de17c5d0 |
| --- | --- | --- |
| `霞ヶ関駅前`（30） | `霞ヶ` / `関駅前` | `霞ヶ関` / `駅前` |
| `茅ヶ崎市役所`（40） | `茅ヶ` / `崎市役所` | `茅ヶ崎市` / `役所` |
| `3ヵ国語対応`（40） | `3ヵ` / `国語対応` | `3ヵ国語` / `対応` |
| `1万2千円`（30） | `1万2` / `千円` | `1万` / `2千円` |
| `合計2026年度`（60） | `合計2026` / `年度` | `合計` / `2026年度` |
| `第１２回大会`（40） | `第１２` / `回大会` | 同じ（数字の塊が長いので M1 の 1 段目で数字が助数詞から離れる。設計どおり） |

`longestUnitWidth` は全角数字の並びを 1 単位に数えるようになった（`１２３４５６７８` で 10 → 80）。半角の `12345678` は元から 1 atom で 80 なので、
全角と半角がそろっただけで、退行ではない。

## Blocker

なし。

## Major

なし。

## Minor

### m3. 等分の判定が「左が 4px 広い 2 枠」を何でも等分とみなし、手で幅を付けた group の 4px のずれが向きによって消える

- 場所: `lib/layout-metrics.ts:129-130`（`gridColumns(right(last) - first.x, run.length, minGap)` と一致したら飛ばす）、
  `lib/layout-metrics.ts:93`（group の `design` は常に `''` なので、`:126` の「設計が違えば飛ばす」が group には効かない）。
- 起きること: `gridColumns` は余りの 1 段を（間隔が 16px 未満なら）左の列に配る。2 枠の run なら「左が 4px 広く、間隔が 16px 未満」の
  組は、それが cols / stretch の等分でなくても、必ず `gridColumns` と一致する。group は `row({justify: 'start'})` の子として `width` を
  手で持てる（`lib/types/containers.ts:51-53`）ので、作者が付けた 204 / 200 は飛ばされ、200 / 204 は出る。同じずれが向きで出たり消えたりする。
  3 枠以上でも `[w+4, w, w+4]`・`[w, w+4, w]` のような対称の並びは同じように飛ぶ。
- 再現:
  `row([group([box({title: 'a'})], {width: 204}), group([box({title: 'b'})], {width: 200})], {justify: 'start', gap: 12})`
  → base 1 件、de17c5d0 **0 件**。`width` を 200 / 204 にすると両方 1 件。
- 直し: 飛ばすのを「レイアウトが等分した run」に限る。例えば `framesOf` で row の子に `split: band.cols || band.justify === 'stretch'`（grid のマス・
  quadrant のマスも true）を持たせ、`siblingSize` は `run.every(f => f.split)` のときだけ `gridColumns` と比べる。group の `design` にも
  box と同じ `${flex}/${span}/${width}` を入れれば、`width` を手で付けた run は `:126` で今までどおり扱える。
  あわせて `lib/rules.ts:190` の説明「cols の等分で余りを配った幅は数えない」は、今は stretch の行・grid・quadrant・手で幅を付けた group まで含むので、範囲を合わせる。

## Nit

### n2. cols の行で span を持つ子の並び（cols: 4 に span 2 が 2 つ）は等分でも残る

- 場所: `lib/layout-metrics.ts:129`。run の枠数（2）で `gridColumns` を組み直すので、元の 4 列の格子（216 / 212 / 212 / 212）から
  できた 444 / 440 とは一致しない（2 列・間隔 16 では余りが間隔に回り 440 / 440 になる）。
- 再現: `row([box({title: 'a', span: 2}), box({title: 'b', span: 2})], {cols: 4})` → base・de17c5d0 ともに 1 件（444 / 440）。
  `row([box(...) × 4], {cols: 4})` は base 1 件 → de17c5d0 0 件（直したかった場面）。
- オーナーの決定（#746）は「`gridColumns(totalWidth, n, minGap)` とちょうど同じ幅と位置」なので、文字どおりには範囲外。作者が揃えられない
  ずれという点では同じなので、span の行も外すかはオーナー判断。外すなら `framesOf` で row の `cols` と子の `col`/`span` を持たせ、
  `gridColumns(cw, cols, gap, {centerGutter: cols === 12})` から子の幅を組んで比べる（`rowChildGeometry` と同じ計算）。

### n3. `longestUnitWidth` が数字と助数詞の組を 1 単位に数えないので、bunsetsu の箱を「一番長い単位」で決めても数字が割れることがある

- 場所: `lib/wrap.ts:62`（`glue[i] === true`）、`lib/tree.ts:83-84`。
- 起きること: `longestUnitWidth(['2','回','目'], 10/字, 'bunsetsu')` は 20。幅 20 で `wrapText('2回目', …)` は単位 30 が長すぎるので 1 段目で
  数字を外し `['2', '回目']`。tree の箱の内幅がもともと狭く、一番長い単位が数字の組のときだけ起きる（`inner` の初期値は `maxNodeW` からなので実際には稀）。
- round 1 で「決めておくとよい」とした点で、`=== true` は M1 の箱の広がりを防ぐ選択として妥当。数字の組が `1.5 * maxW` に収まるなら数えたいなら、
  `longestUnitWidth` で `'number'` のつながりを「数字の組が `cap` 以下なら数える」にする手もある。今のままでよければコメントに一言。

## 判定

round 1 の M1・m1・m2・n1 はすべて直っている。wrap 側に退行は見つからなかった。layout-metrics 側は m3（向きで消える 4px のずれ）を
直してからのマージをすすめる。n2・n3 はオーナー判断。
