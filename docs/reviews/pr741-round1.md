# PR #741 レビュー round 1（ADR 0146 本線と枝分かれ）

**Blocker 1 / Major 2 / Minor 4 / Nit 2**

対象: `docs/adr/0146-mainline-branches.md`（066699a8）。ADR の試した書き方を、ADR の通りに書いた一時ファイル（chevron 6 段版と steps 5 段版）で
`./bin/svg-diagram build` / `check` / `check --strict` にかけ、出た SVG の座標を読んだ。一時ファイルは消した。

## Blocker

### B1: 案 A は JSON spec（MCP・デッキの JSON の図）では書けない。「JSON spec は今ある部品のままで効く」は誤り

- ADR:71「費用: 小さい。PowerPoint・JSON spec・検査は、今ある部品のままで効く。」
- JSON spec の部品は高水準の部品だけで、`row` / `box` / `connect` / `spacer` が無い。`schema/spec.schema.json` の `type` の const は
  `affinity … chevron … steps … swimlane … table … waterfall` の 51 種で、`row`・`box`・`connect`・`spacer` は無い（最上位のプロパティも
  `parts` などだけで `connects` は無い）。案 A の書き方（`row({cols})` の `box({col})` ＋ `connect()` ＋ `spacer`）は `.ts` でしか書けない。
- `deck-table-heavy` は「JSON の図だけを読む」規則（README:87、`lib/deck-rules.ts:346`）で、`skills/svg-diagram/references/slides.md:11` は
  MCP の `render_diagram` を先に案内している。表の多いデッキを書いている利用者の一部（MCP・JSON のデッキ）には、案 A の「例とガイド」が届かない。
- 一方、案 B の `branches` は `loopBack` と同じく JSON spec の `steps` / `chevron` の部品に足せる（`lib/spec-parts/steps.ts:20` に `loopBack` がある）。
  つまり「JSON spec でも描けるか」は案 A と案 B を分ける大きな違いで、ADR の費用の比べ方と推奨（ADR:96）がその違いを落としている。
- 直し方: 案 A の費用の行を「`.ts` だけ。JSON spec・MCP では描けない」に直し、「オーナーに決めてもらうこと」に
  「この形を MCP・JSON のデッキでも描けるようにするか（するなら案 B か、JSON spec に汎用の row/box/connect を足すか）」を足す。

## Major

### M1: `steps` の本線でも `graph-disconnected` は出る。「`steps` の矢印は数えられるので出ない」は誤りで、G2 の直しの範囲が足りない

- ADR:54「`steps` の矢印は数えられるので出ない。」、推奨 ADR:96「本線は `steps` を勧めて G3 を避ける」
- ADR の chevron 版と同じ形（上に戻らない枝、下に戻る枝）を `steps` で書くと、同じ警告が出る:

  ```
  ⚠ [graph-disconnected] 矢印でつないだ図が 2 つのかたまりに分かれている（m#3・u1 ／ m#2・b1・b2…）
  ```

  （`steps([...5 段], {id: 'm'})`、`connect('m#3:top', 'u1:bottom', {label: '却下'})`、`connect('m#2:bottom', 'b1:top')`、`connect('b1:right', 'b2:left')`、
  `connect('b2:top', 'm#4:bottom', {route: 'elbow'})`。`check --strict` は終了コード 1）
- 原因: `lib/verify-connection-graph.ts:18` は `d.connects`（`connect()` の線）だけを辺に数える。`steps` の段の間の矢印は row の
  `arrows: 'between'` の飾りで、`connect` ではないので数えられない。ADR:46 の steps の試し（枝が 1 本だけ）は、かたまりが 1 つなので出なかっただけ。
- 影響: 推奨の「本線は `steps`」は G3 を避けても G2 は避けられない。案 A・B の G2 の直し（ADR:66-67、85）は「`chevron` の隣り合う段」だけでなく、
  `steps`（と `arrows` を持つ `row`）の隣り合う箱も「つながっている」とみなす必要がある。直す場所（`verify-connection-graph.ts:18` の
  loopBack を外した所）は妥当。ただし steps の段は `m#2` のような行の列のアンカーなので、隣り合う段の id（`row の id#n` と chevron の項目の id）を
  union する形になる。ADR:85「G2 は案 A と同じ直しが要る（`chevron` の場合）」も「`steps` でも要る」に直す。

### M2: G3 の原因は「2px のずれ」だけではなく、ほぼ垂直の線のラベルの置き方。提案の `alignTo` より狭く重い

- ADR:55-56、68-69。描いた SVG では、`chevron` の段の中心と `row({cols: 6})` の列の中心が 2px ずれる（c3 のラベル x=378、`u1` は
  x=316〜444 で中心 380）。`connect('c3:top', 'u1:bottom')` は `M378,120 L380,73` になり、ラベル「却下」は x=379 で線の真上に乗る。
  一方、真っすぐ垂直な `c2:bottom → b1:top`（`M234,180 L234,236`）のラベル「不備」は x=256 で線の横に出る。
- 原因は 2 つ:
  1. `lib/connect-geometry.ts:100` `const beside = !chip && Math.round(from.x) === Math.round(to.x);` — 両端の x が丸めて完全に同じときだけ
     「垂直（ラベルは横）」。2px でも違うと 'slanted' 扱いで、ラベルは線の上の点に乗る（`lib/connect-rules.ts:49` の LabelAxis の定義どおり）。
  2. 端をそろえる `levelSides`（`lib/layout-connect.ts:44-58`）は `right → left` の水平の線だけを直し、`top → bottom` の垂直の線は直さない
     （内部には `plumb` があるが `versus()` 専用。`lib/types/containers.ts:319-320`、`lib/layout-connect.ts:170`）。
- 検査が見逃したのは、`connect-label-covers-arrow` が「斜めの線のラベルは線の上」を正としているため（`hidesArrow`、`lib/connect-rules.ts:41`）で、
  検査の漏れというより置き方の規則どおり。
- したがって G3 は `chevron` と `row` の組み合わせだけの問題ではなく、幅の違う箱を上下につなぐ線（ほぼ垂直）すべてに起きる。
  `levelSides` を `top → bottom` にも広げる（x の範囲が十分に重なれば両端を同じ x にする）のが、`row({cols, alignTo})` という新しい
  オプションより小さく、どの部品にも効く直しの候補。ADR の選択肢とオーナーへの問い 2（ADR:102）を「`alignTo` を作るか / ガイドだけか」から
  「垂直の線の端をそろえる（既存の `levelSides` の延長）か / ガイドだけか」に組み直すことを勧める。

## Minor

### m1: 案 A の例は CI の `--strict` で落ちる。既存の逃げ道 `accept` に触れていない

- ADR:46「検査は警告だけで通った」。CI は `node check-diagram.ts --strict examples/*.ts`（AGENTS.md の完了の定義）で、警告で落ちる。
  ADR の chevron 版の `check --strict` は終了コード 1（graph-disconnected）。`examples/mainline-branches.ts` を足すなら、G2 の直しを先にするか、
  `diagram({accept: {'graph-disconnected': '理由'}})` を書く必要がある。G2 を直さない場合の今日の回避策として `accept` を書いておくと、
  オーナーが「今は何もしない」を選ぶときの判断材料になる。

### m2: 案 B の「`from` / `to` は段の番号か `id`」は `steps` では番号だけ

- ADR:82。`StepItem`（`lib/steps.ts:17-28`）に `id` は無い（`steps` で指せるのは `row の id#n`）。JSON spec の `loopBack` も番号だけ
  （`lib/spec-parts/steps.ts:20`）。「`chevron` は番号か `id`、`steps` は番号（段を足すと直す）」と書くか、`StepItem` に `id` を足すことを案 B の費用に入れる。
  番号だけなら、案 B でも「本線に段を足すと `from` / `to` を直す」（G1 に似た手間）が残る。

### m3: 「`steps` は `row` と同じ列で並ぶのでずれない」には条件がある

- ADR:69。`steps` 5 段と `row({cols: 5})` は、試した図ではぴったり合った（段 x=20,196,372,548,724・幅 156、`row` の col 2・3 も同じ）。
  ただし `approvals`（`after` の札）のある `steps` は「札のある間だけ広がる」（`lib/steps.ts:53`）ので、列と合わなくなる。ガイドに書くなら
  「`cols` を段の数と同じにする」「札のある `steps` ではずれる」を添える。

### m4: 表の 1 行目の `tree` の帯ノード＋`from` は、子も帯ノードでないと内部エラーで落ちる

- ADR:23 の主張（`examples/mindmap-timeline.ts`・`examples/tree-band-funnel.ts` で足りる）は README:453・454 と合っており、子を `band` 付きの節
  （`{from: 's1', w: 200, band: box(...)}`）にした 3 段の図は `check --strict` を通った。
- ただし子を素の節（`{label: '加工', from: 's2'}`）にすると、`Cannot read properties of undefined (reading 'reveal')` で落ちる
  （`lib/layout-tree.ts:106` が `child.band` を前提にしている）。この ADR の範囲外の既存の不具合だが、「各段からリストがぶら下がる」形を
  ガイドで勧めるなら、書き手が最初に踏む。案 A のガイドに入れる前に、1 行の誤り（「`from` の子は `band` を持つ節にする」）にするか、別の Issue にする。

## Nit

### n1: 2px のずれは列によって違う

- 試した図では、`b1`（col 2）だけ幅 132・x=168 で中心 234 になり、`c2` の中心 234 と合った（ほかの箱は幅 128）。col 3・4 は 2px ずれた。
  「2px ほど」は正しいが、「列によっては合う」ので、書き手が 1 本の線で確かめて安心しないよう、例に注意を添えるとよい。

### n2: `slides.md` の「表を図に替える」節は今は無い

- ADR:64。`skills/svg-diagram/references/slides.md` にあるのは「要点の図と表の全体（表の多いデッキ）」（:54）。新しく節を作るのか、
  その節に足すのかを書く。

## 確かめたが問題なし

- G2（chevron）: ADR の書き方そのままで `graph-disconnected`（かたまり 2 つ: c3・u1 ／ c2・b1・b2…）が出る。ADR の通り。
- `loopBack` の線をグラフから外す印: `lib/types/containers.ts:297-298`、`lib/loop-back-connectors.ts:19`、`lib/verify-connection-graph.ts:18`。
  G2 の直す場所として「同じ場所」は妥当（M1 の範囲の拡大は要る）。
- 表の `loopBack`（README:1393、`examples/steps-loop-back.ts`）、`mindmap({layout: 'timeline'})`（README:454、659）は README の通り。
- G1・G4 の主張は描いた図と合う（G4 は `cols` を段の数の倍にして `span` で分ければ書ける、という ADR の括弧書きも正しい）。
- ADR 番号 0146 は origin/main と重ならない。
