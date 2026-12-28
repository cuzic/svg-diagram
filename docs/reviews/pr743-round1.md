# PR #743 レビュー round 1（ADR 0146 U2: `levelSides` を上下の線に広げる）

対象: `fix/level-vertical-lines`（313e5da4）、base `origin/main`。
読んだもの: `lib/layout-connect.ts`（`levelSides`・`viaEnds`・`resolveConnect` の前後）、`lib/connect-geometry.ts`（`elbowPoints`・
`routePoints`・`straightLabelPoint`・`placeElbowLabel`）、`lib/connect-retouch.ts`（`relabelled`・`shiftLabel`）、`lib/flow-chevron.ts`、
`lib/pptx/slide-core.ts`・`lib/pptx/geom.ts`（`siteIndex`）、`test/connect-via-group.test.ts`、`test/connect-level-vertical.test.ts`、
`docs/adr/0146-mainline-branches.md`、`skills/svg-diagram/references/freeform.md`。

試したこと（worktree 内の一時 `.ts` を build、終わってから消した）と、golden 4 枚の前後を `contact` で見比べた結果:

| 場面 | main | この PR |
| --- | --- | --- |
| `image` / `image-backdrop` / `service-blueprint` | 斜め線・小さな段の elbow | 垂直。よくなった |
| `column-grid`（`connectDefaults: {chip: true, route: 'elbow'}`、行の間 28px） | RTP・参照 のチップは横の脚、矢じりが見える | **チップが 27px の線をまるごと覆い、矢じりが消える**（M2） |
| 広い箱 → 狭い箱、`route: 'elbow'`・素のラベル | ラベルは横の脚の上 | **ラベルが垂直の線の真上**（M1） |
| 縦の `chevron` の段 → 中心からずれた下の箱 | 斜め線（段の先端から） | **線が段の斜辺から約 7px 離れて宙に浮く**（M3） |
| 全幅の箱 → 下の row の 3 つの箱へ `connect` を 3 本 | 1 点から斜めに広がる | 3 本の平行な垂直線（m1） |
| `branch()` を下へ | — | 元の端は動かない。良い |
| `via`（`L:bottom@0.3` など）・`plumb`（`versus`。端は必ず `@`） | — | 変わらない。`assertFacing` は y で判定するので x を動かしても壊れない |
| `top → bottom` で上へ向かう線 | — | `across` の `!ahead` で正しく拾う。`bottom → bottom` などは対象外 |

`from[k] === to[k]` の早期 return は、横の線では元の `from.y === to.y` と同じ意味で、縦の線にもそのまま正しい。
`test/connect-level-vertical.test.ts`・`test/connect-via-group.test.ts` は通る。`node --test test/` 全体は 5601 通過・12 失敗。
失敗はフォント計測（Chromium との一致・絵文字・日本語のグリフ）と `image-labels.svg` の低コントラスト（この PR が触れない golden）で、
この環境由来か既存のもの。この PR の変更に結びつく失敗は無い。

## Blocker

なし。

## Major

### M1. `route: 'elbow'` の素のラベルが、垂直になった線の真上に乗る（G3 が elbow では直らず、むしろ増える）

- 場所: `lib/layout-connect.ts:56-63`（x をそろえる）→ `lib/connect-geometry.ts:59-70`（`elbowPoints`）→ `lib/connect-geometry.ts:144-147`（`placeElbowLabel` の 3 点の枝）。`lib/connect-retouch.ts:73-78`（`relabelled`）も同じ道を通る。
- 起きること: x がそろうと `elbowPoints` は `[from, (x, midY), (x, midY), to]` の重複だけを落とし、**一直線上の 3 点**を返す。
  ラベル処理はこれを L 字（3 点）とみなし、`Math.abs(dx - b.x) <= 6`（0 になる）で `diagonal` を返す。`labelX` は線の x そのもの、
  つまり素のラベルが**縦線の真上に、中央寄せで**乗る。`straightLabelPoint` の「横に出す」は `route: 'straight'` でしか通らない。
  `shiftLabel`（U5）も elbow では横の脚しか探さないので、縦だけの elbow では何もしない。検査も何も言わない。
- 再現: `row([box({id: 'w', col: 1, span: 4})], {cols: 6})`、`row([box({id: 'n', col: 3})], {cols: 6})`、
  `connect('w:bottom', 'n:top', {route: 'elbow', label: '却下'})` → `M396,73 L396,97 L396,120` と `<text x="396" ...>却下`。
  main では 76px の横の脚の上にラベルがあり、読めていた。`connectDefaults: {route: 'elbow'}` の図ではすべてこうなる。
  README（441 行）が新しく書いた「素のラベルは線の横に出る」とも食い違う。
- 直し: 縦一直線の elbow（点の x が丸めて全部同じ）は、ラベルを `straightLabelPoint(from, to, …)` で置く（`resolveConnect` の
  ラベルの分岐と `relabelled` の 2 か所）。あるいは `elbowPoints` で一直線上の中間点も落として 2 点にし、2 点の elbow を
  直線のラベルの式に回す。テストに `route: 'elbow'` の素のラベルの場合（`labelX > from.x`）を足す。

### M2. `column-grid` で、チップが矢印をまるごと隠す線が 1 本から 3 本に増えた（`accept` が隠している）

- 場所: `examples/column-grid.ts:27`・`:32`（`RTP`・`参照`）、golden `examples/out/column-grid.svg`。原因は `lib/layout-connect.ts:56-63`。
- 起きること: 行の間が 28px で、線は 149→176 の 27px。main ではチップが 80px の横の脚に乗り矢じりが見えていたが、垂直になると
  24px のチップが 27px の線の上にかぶり、矢じりも向きも見えない（`contact` で確認。`UDP` と同じ見た目が 3 本並ぶ）。
  `connect-label-covers-arrow` は `accept` 済みなので CI も検査も黙っている。`accept` の理由は「詰める挙動を見張る例」で、
  見張りたいのは UDP の 1 本だったはず。利用者の図でも、`chip: true` の elbow を狭い行の間に引いていると同じことが起きる
  （直す前は elbow の横の脚が逃げ場になっていた）。
- 直し（どれか）: (a) 上下の線では、`band.chip` があり `|to.y - from.y|` がチップの高さ + 矢じり（目安 40px）に満たないときは
  そろえない（elbow のまま横の脚にチップを置く）。(b) そろえた結果 `hidesArrow` になるなら元の端に戻す。
  (c) この PR の範囲を「直線と、ラベルのない elbow」に絞る。最小は (a) の 1 行。どれでもなければ、少なくとも
  `accept` の理由を書き直し、PR 本文で 2 本の見え方の悪化を明記してオーナーの判断を仰ぐ。

### M3. 矩形でない部品（chevron の段）の端を辺に沿って動かすと、線が図形から離れて宙に浮く

- 場所: `lib/layout-connect.ts:56-63`、アンカーは `lib/flow-chevron.ts:95`（段の外接矩形 `{x: xx, y: yy, w: cellW, h: cellH}`）。
- 起きること: 縦の `chevron` の段の下辺は先端（真ん中）だけが外接矩形の下端にあり、左右へ最大 16px 上がる斜辺。
  `moveFrom`（相手の箱が狭く、その中心が段の幅の中）で端が真ん中から動くと、線は外接矩形の下端から始まり、斜辺との間に隙間が
  できる。再現: `chevron([...3 段], {direction: 'vertical'})`（幅 360）の下に `row([box({id: 'r', col: 4})], {cols: 6})`、
  `connect('c3:bottom', 'r:top', {label: '差し戻し'})` → 線は `M524,208`、その x の斜辺は y≈201.4、**約 7px 浮く**（段の端寄りなら
  最大で約 15px）。横の `chevron` の上辺・下辺も右端の `tip`（最大 22px）は斜辺なので、`LEVEL_CLEAR`（12px）では先端の斜辺に
  届いてしまう。ADR の動機の「chevron の段と列の箱」そのものの組み合わせで起きる。
  （横の線の `levelSides` でも、横の chevron の右辺（先端）について同じ問題が前からある。）
- 直し: chevron の段（ほかの矩形でない形も）の端は動かさない。たとえばアンカーを登録するときに「辺が矩形でない」印を付けて
  `resolveConnect` に渡し、その端は `from[k] = …` の対象から外す（もう片方の端だけを動かす）。少なくとも chevron の段については
  テストを 1 本足す。

## Minor

### m1. 1 つの広い箱から下の箱へ `connect` を並べた「1→多」が、1 点からの扇ではなく平行な垂直線になる

- 場所: `lib/layout-connect.ts:57-58`（`moveFrom`）。README 441 行末の「辺を書いた `connect('p:bottom', 'a:top')` を並べた 1→3（斜めの直線）」。
- 起きること: 全幅（や広い `span`）の箱 → 下の row の 3 つの箱へ `connect` を 3 本書くと、どの子も狭く中心が親の幅の中なので、
  3 本とも始点が子の真上へ動き、`M244,73 L244,120`・`M396,…`・`M700,…` の 3 本の平行線になる。横の線と同じ規則なので
  一貫はしているが、縦に箱を積む図ではこちらの形のほうがずっと多い。README は「1→3（斜めの直線）」をまだ前提に書いている。
  golden に該当が無く、テストも無いので、変わったことに誰も気づかない。
- 直し: 規則として受け入れるなら、README（441 行）とガイド（m2）に「1 点から広げたいときは `branch()` か、始点に `@0.5` を書く」
  と書き、テストを 1 本足す。オーナーが扇を残したいなら、同じ端から下へ出る線が 2 本以上ある箱の端は動かさない。

### m2. 利用者向けのガイドに上下の線のことが書かれていない

- 場所: `skills/svg-diagram/references/freeform.md:94`（`a:right` → `b:left` の水平の規則だけ）。
- 直し: README と同じ 1 文（`a:bottom` → `b:top` も幅が重なれば垂直に引く。`@` を書いた端と `branch()` の元の端は動かさない）を
  足す。M1・m1 の直し方によって文を合わせる。

## Nit

### n1. PowerPoint では、そろえて動かした端は辺の真ん中の接続点に糊付けされる

- 場所: `lib/pptx/slide-core.ts:29`・`lib/pptx/geom.ts:131-136`（`siteIndex` は辺の名前から真ん中の点を選ぶ）。
- 起きること: 箱を動かすと（LibreOffice は開いたときに）線が辺の真ん中へ引き直され、垂直がくずれる。横の線で前からある挙動で、
  `test/connect-via-group.test.ts:121` が横の場合を固定している。上下の線では例が無い。
- 直し: 挙動を変える必要はないが、上下の線で糊付けされることを 1 行のテスト（`stCxn` があること）で固定しておくと、golden の
  再生成とは別に意図が残る。

### n2. テストの書き方

- `test/connect-level-vertical.test.ts:23`: `l.laidOut.flatMap(b => b.type === 'row' ? …)` は AGENTS.md のラチェット（帯の種類の
  リテラル）がテストに及ぶかを確かめる。及ばないなら問題なし。M1 の elbow・M2 のチップ・M3 の chevron の場合を足すと、この PR の
  守りたい範囲がテストに出る。

## 判定

**Request changes。** 規則の拡張自体は小さく正しく、直線（`route: 'straight'`）の G3 は直り、golden 4 枚のうち 3 枚は良くなった。
ただし elbow の素のラベルが線に乗る（M1、G3 の裏返し）、チップが矢印を隠す線が増える（M2）、chevron の段で線が浮く（M3）の 3 つは
この PR が新しく作る見た目の不具合で、どれも検査が黙っている。M1 はラベルの分岐 2 か所、M2 は 1 行の条件、M3 は端の固定で直せる。
