# PR #742 レビュー round 1（ADR 0146 U1: steps / chevron の本線を graph の辺に数える）

対象: `fix/mainline-graph-connected`（8c400b86）、base `origin/main`。
読んだもの: `lib/verify-connection-graph.ts`、`lib/layout-row.ts`（`registerRowSlots`）、`lib/layout-connect.ts`（`resolveRef`）、
`lib/scope-name.ts`・`lib/scope-table.ts`、`lib/loop-back-source.ts`、`lib/steps.ts`、`lib/dsl/row.ts`・`row-options.ts`、
`lib/flow-chevron.ts`・`lib/bands/chevron.ts`・`lib/bands/connect.ts`、`test/rules.test.ts`、`test/band-type-literals.test.ts`。

試したこと（worktree 内の一時ファイルで `./bin/svg-diagram check --strict`、終わってから消した）:

| 場面 | main | この PR |
| --- | --- | --- |
| 追加テスト（chevron の段 id / `m#n` / 触れない 2 本目の線 + 孤立箱） | 落ちる | 通る |
| scope 付き chevron（`scope: 'p'`、素の `s2` と `p.s4` で上下の枝） | disconnected | 通る |
| `row([box a, b, c], {arrows: 'between'})`、箱の id で上下の枝 | orphan(b) + disconnected | 通る |
| 折り返す chevron（`rows: 2`）、縦の chevron | — | 通る |
| `steps({id: 'm'})` に `m#3` と `m`（行全体）で枝 | disconnected | **disconnected のまま** |
| `row(..., {cols: 6, arrows: 'between', id: 'm'})` の `m#2` と `m#6` で枝 | disconnected | **disconnected のまま** |
| `chevron(..., {id: 'c'})` に段 id `s2` と `c`（全体）で枝 | disconnected | **disconnected のまま** |

本当のつなぎ忘れを隠す偽陰性は見つからなかった（`arrows: false` の steps は線に数えない、誰も触れない線はかたまりを作らない、
の 2 つの守りが効いている）。scope は、row は scope を持たず `id#n` も素の名前で登録される（`registerRowSlots`）ので
`qualify(scopeOf(row), …)` は何もしない。chevron は段 id が `qualify(scope, id)` で登録され、`resolveRef` も同じ名前を返すので一致する。

## Blocker

### B1. `test/band-type-literals.test.ts` が落ちる（帯の種類のラチェットを越える）

- 場所: `lib/verify-connection-graph.ts:36-37`（`b.type === 'chevron'`・`b.type === 'row'`・`c.type === 'box'` の 3 つ）
- 起きること: `node --test test/band-type-literals.test.ts` が `verify-connection-graph.ts: 7 > 4` で失敗する。CI のテストも落ちる。
  AGENTS.md「帯の種類で分岐する `.type === '<リテラル>'` を `lib/bands/` の外に増やさない。帯ごとの処理は帯の定義の hook に置く」に反する。
- 直し方: 帯の定義に hook を足し、`graphFindings` には `itemIdsOf` と同じく関数で渡す。例:
  - `lib/band-def.ts` の `BandDef` に `mainLine?(data: D): readonly string[]`（「描いた矢印や形でつながっている名前の並び」）。
  - `lib/bands/row.ts`: `arrows === 'between'` のとき `[id, id#1.., 子の箱の id]`。`lib/bands/chevron.ts`: `[id, 段 id..]`（scope で qualify）。
  - `lib/bands/connect.ts` の `selectedGraphFindings` で `data => defOf(data)?.mainLine?.(data) ?? []` を第 4 引数に渡す。
  こうすれば `verify-connection-graph.ts` の型リテラルは main と同じ 4 のまま。

## Major

### M1. 行・chevron 全体の id と、列の範囲 `m#2-3` が線に入らず、誤検知が残る

- 場所: `lib/verify-connection-graph.ts:36-38`
- 起きること:
  - `steps([...], {id: 'm'})` で上の枝を `connect('m#3:top', 'u1:bottom')`、下の枝を `connect('m:bottom', 'b1:top')` と書くと、
    `m` が線の名前に無いので「2 つのかたまり（m#3・u1・m#1… ／ m・b1・b2）」のまま。
  - `chevron([... {id: 's2'} ...], {id: 'c'})` で `s2` と `c`（全体）に枝を付けても同じ（`c` は登録された anchor）。
  - `m#2-3` のような列の範囲（`row.col(2, 3)`、`registerRowSlots` が登録する）に付けた枝も、線の名前に無いので離れたかたまりになる。
- 直し方: 線の名前に帯自身の `b.id` を入れる。行は `${b.id}#` で始まる、矢印が実際に触れた名前（`[...parent.keys()].filter(k => k.startsWith(`${b.id}#`))`）を足すと、
  範囲も後述 M2 の `cols` も一度に扱える（`#` は scope にもふつうの id にも使えないので取り違えない）。テストに `m`（全体）と `m#2-3` の枝を 1 つずつ足す。

### M2. `cols` のある `row({arrows: 'between'})` で `id#n` を子の順番として読んでいる

- 場所: `lib/verify-connection-graph.ts:37`（`b.children.map((c, i) => `${b.id}#${i + 1}`)`）
- 起きること: `registerRowSlots`（`lib/layout-row.ts:19-26`）は `cols` のある行では `id#n` を **n 列目** として登録する（子の順番ではない）。
  `row([box(col 2), box(col 4), box(col 6)], {cols: 6, arrows: 'between', id: 'm'})` に `m#2` と `m#6` で枝を付けると、
  線の名前は `m#1..m#3` なので `m#6` が入らず、disconnected のまま。逆に、子の無い列 `m#1` を線に入れてしまう。
  `arrows: 'between'` と `cols` は併用できる（`validateRowOptions` は止めない、`layoutRow` は子の順に矢印を引く）。
- 直し方: M1 の「`${b.id}#` で始まる触れた名前を全部入れる」で同時に直る（矢印は行の端から端まで子をつなぐので、行のどの列も線の上）。
  テストに `cols` 付きの行を 1 つ足す。

## Minor

### m1. 追加テストが新しいコードの半分を守っていない

- 場所: `test/rules.test.ts:84-95`
- 起きること: 次の変異を当てても追加テストは通る（読んで確かめた。chevron の分岐を消す・`parent.has` の守りを消す、は落ちる）:
  - `c.type === 'box' ? c.id : undefined` を `undefined` に（id 付きの箱の行。main では orphan(b) + disconnected になる場面）。
  - `qualify(scopeOf(b), id)` を `id` に（scope 付き chevron。main では disconnected）。
  - `` b.id && `${b.id}__${i + 1}` `` を消す。
- 直し方: 上の表の「scope 付き chevron」「id 付きの箱の `row({arrows: 'between'})`」をテストに足す。M1・M2 を直すならその場面も。

### m2. README の説明が古い

- 場所: `README.md:1924`（`graph-orphan-node` / `graph-disconnected` の節）
- 起きること: lint の振る舞い（何を辺とみなすか）が変わったのに README は「行・列を端にした矢印は、その中の箱を含む」だけ。
  AGENTS.md「公開の振る舞いを変えたら README と、該当 ADR の状態の行を直す」。ADR の状態の行は直してある。
- 直し方: 「`steps()`・`row({arrows: 'between'})`・`chevron()` の段は、どれかに矢印が付いていれば 1 本の線としてつながっているとみなす」を一文足す。

## Nit

### n1. `${b.id}__${i + 1}` はほとんど意味がない

- 場所: `lib/verify-connection-graph.ts:36`
- `chevronLoopBack` は loopBack の両端の段にだけ `step.id = `${id}__${index}`` を書き込む（それ以外の段は anchor が無く、
  `connect('c__1', …)` は「unknown anchor id」で止まる）。書き込まれた段は `s.id` に同じ名前を持つので重複、
  書き込まれない段は誰も参照できない名前。しかも loopBack の矢印は `!c.loopBack` で辺から外している。
  消すか、残すなら「レイアウト前の帯を見るときのため」と理由を 1 行書く（テストも無い、m1）。

### n2. disconnected のメッセージに、誰も書いていない列の名前が出る

- 場所: `lib/verify-connection-graph.ts:40`（線の全段を `add`）と `:52` のメッセージ
- 例: 「m#3・u1・m#1…」。`m#1` は矢印のどこにも書かれていない。また全段を節に足すので、本線を含むかたまりが「最大」になりやすく、
  どちらを「離れた方」と指すかが変わる（多くの場合は望ましい向き）。M1 の直しで「触れた名前だけ足す」にすれば行の側は自然に消える。

### n3. 誰にも触れられない線の、id 付きの箱の文言

- 場所: `lib/verify-connection-graph.ts:39`（既存の振る舞い。この PR で悪くはなっていない）
- `row([box a, box b], {arrows: 'between'})` に外から矢印が無いと、a・b が「どの矢印にもつながっていない箱」と出るが、行の矢印ではつながっている。
  ADR の「触れない線はかたまりを作らない」の結果としては筋が通るので、直すなら別の段で。

## 判定

**Request changes** — B1（CI のラチェットが落ちる）を直すこと。M1・M2 は同じ箇所の小さな直しで済むので、B1 と一緒に直してほしい。
