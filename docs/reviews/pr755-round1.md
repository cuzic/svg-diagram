# PR #755 レビュー round 1（箱の幅を中身に合わせる `box({fit: 'content'})`。ADR 0144 U3）

対象: `feat/box-fit-content`（82baa87d。a988c1ec・fca78fef・82baa87d）、base `main`（3d6a9b7b）。
仕様: `docs/adr/0144-ebook-preset-and-box-fit.md`（D3・D4、U3）と `docs/adr/0144-opus-review-round1〜3.md`、`AGENTS.md`。
読んだもの: 差分のすべて（`lib/layout-box-like.ts`・`lib/layout-util.ts`・`lib/layout-row.ts`・`lib/layout-group-row.ts`・`lib/layout-connect-gaps.ts`・`lib/layout-core.ts`・
`lib/dsl/box.ts`・`lib/types/text-bands.ts`・例・README・skill・テスト）と、周りの `lib/layout-text.ts`（`boxRuns`・`layoutBoxContent`・`lineWidth`）・`lib/wrap.ts`（`wrapStyledAtoms`）・
`lib/layout-grid.ts`・`lib/layout-areas.ts`・`lib/layout-swimlane.ts`・`lib/layout-metrics.ts`（`siblingSize`）・`lib/pptx/shapes.ts`・`lib/pptx/xml.ts`（`slackInsets`）・
`lib/html-document.ts`、`rowChildGeometry` / `placeBoxLike` の呼び出し元すべて、`BoxOpts` を受ける型すべて。

試したこと（スクラッチの一時スクリプト。worktree には何も残していない）:

- `node_modules/.bin/tsc -p .`: 通る。`node --test test/box-fit-content.test.ts`: 14/14。
- 全テスト（`node --test "test/*.test.ts"`）: 5714 件のうち失敗 7。どれも既知の環境依存（Chromium の atoms 2 件、emoji のフォント 2 件、日本語の字形、examples の lint --strict、tspan の lint）。
- CI の `golden (examples/out)`: SVG の golden は一致（`box-fit-content.svg は最新`）。PowerPoint の golden は `0 changed, 1 new of 242` で落ちている。
  既存の図の SVG・PPTX はどちらも変わっていない。PR 本文の「残り」どおり、マージ前に `pptx-golden.yml` の作り直しが要る。
- 実際のフォントで 300 個の題名・本文・注（ラテン文字の詰め（kerning）が効く語、括弧、和欧の混在、空白の有無）を `fit` で描いた: 折り返したものは 0。
  `**太字**` の span、`bodyMono`、`textScale: 1.25`、`canvas`（1280・`minText` 20）でも 1 行のまま。
- 変異（手で当てて戻した。`test/box-fit-content.test.ts` で見た）。落ちたもの 13、生き残ったもの 5:
  - 落ちる: 札の `+ 24`、印の `+ 16`、番号の字下げ、`padX`、格子への切り上げ、`layoutBoxLike` の中央寄せ・上限、`layout-core.ts` の `setBox` を元の `x, w` に戻す、
    `fitStretch` の上限・中央寄せ、`justify` の行の `c.fitWidth`、`layoutRow` の `withFitWidths`、`box()` の throw。
  - 生き残る: 上のアイコンの幅（`const icon = false ? …`）、`layout-group-row.ts:17` の `withFitWidths`、`evenSplit` の `fit` の条件、
    `layout-connect-gaps.ts:35`（事前の計算の `withFitWidths`）、`:109`（扇の `plain` の `fit` の条件）。前の 2 つは m2、後の 3 つは n1・n2。
- 確かめた図（スクラッチ）: 左のアイコン・手順の番号と改行のある文字（M1）、上のアイコン（`iconSize: 64`）、`tagAt` 0・0.1・0.2 の札（Q3）、
  `justify: 'center'` の長い本文（Q1）、幅が 4px 違う `fit` の箱の行（Q2）、swimlane の段・`node()`・`steps()` に `fit` を書いたもの（m1）、
  group を含む行（grouprow）の `fit` の箱、幅 950・942 の図で右端がほかの行と揃うこと。

確認できたこと（問題なし）:

- 幅の測り方（D3、round 1 B2）: `fitContentWidth`（`lib/layout-box-like.ts:15`）は `layoutBoxContent(band, Infinity, …)` の全部の行に、
  札（文字幅 + `2 × TAG_PAD_X` + 両端 12px）・印（`stampChipW` + 両側 8px。`fitStamp(…, w - 16)` と同じ）・上のアイコン（`iconSize` + 余白）を合わせ、
  `padX` を足して 4px に切り上げる。`textScale`・`canvas` の役割は `ctx.roles` を通って測りと描きで同じ。上のアイコンは `canvas` でも `geometryScale` で大きくならない（描く側も同じ）。
- 事前の計算と本番の配置（round 1 B1、round 2 C6）: どちらも `withFitWidths` → `rowChildGeometry` を通り、同じ `fitStretch` を使う。
  事前の計算が見る `distance` は隣り合う子だけ（`layout-connect-gaps.ts:40`）で、stretch の行ではどちらでも `gap` になる（n1）。
- stretch の行（`lib/layout-util.ts:198`・`:244`）: `fit` の子は幅（上限は等分の幅）、残りは `flex` で分ける。全部が `fit` なら中央に寄る。
  幅の計算は `gridColumns` より前（round 3 E4）。端は 4px の格子に乗り、右端は等分の行と同じ所で終わる（幅 950・942 の図でも）。`box({width})` の stretch の行は今どおり。
- `justify: 'center' | 'start'`（`:231`）は `fitWidth` を固定の幅に使う。`cols`・`grid`・`areas`・row の外・group の中は、`layoutBoxLike`（`:36-37`）が場所の幅を上限にして中央に置く。
- 矢印: `placeBoxLike` の `setBox` が描いた箱の `x`・`w` を使う（`lib/layout-core.ts:135`）。row の子も `placedChildren` で登録し、`arrows: 'between'` も描いた箱の端から出る。
- SVG・HTML・PPTX の幅: 3 つとも laid-out の `w` を読む。HTML の文字は `white-space: pre`、PPTX は既定の余白なら `slackInsets` で文字の領域が折り返しの幅より 10px 広い。
- `width`・`flex`・`'content'` 以外の値で throw。JSON spec の `board` には無い（D3 どおり）。README・skill・ADR の状態の行。
- テストのフォント依存: px の値を並べず、関係（1 行・1 段狭いと折り返す・中央・残りを分ける）で見る。ぴったりの比較（`a.x === LEFT`、間隔が等しい、右端が 920、全部 `fit` の行の間隔 16）は
  どれも `fitStretch` の格子の算術で決まり、`fit` の幅の値に依らない。CI のフォントで落ちそうなものは見つからなかった。

## Open questions の判断

### Q1. `justify: 'center' | 'start'` の行で、長い `fit` の箱が図の幅を越えうる

- 起きること: 本文が長い `fit` の箱と `width: 300` の箱の `center` の行で、`fit` の箱は幅 740・`x = -58` になる。verify が「exceeds the canvas」の誤りを出すので黙っては描かれない。
  ただし文は `fit` を指さず、書いた人は px を書いていないので、どこを直すか分からない。
- 推し: 上限を付ける。上限は「その行の中身の幅 −（n − 1）× gap − `fit` でない子の固定の幅の合計」を `fit` の子の数で割り、4px に切り捨てた幅。
  越える箱はその幅で折り返す。D3 のほかの置き場所（stretch の等分、マス、row の外）はどれも「置かれる場所の幅が上限」なので、`center`・`start` だけ上限が無い理由が無い。
  `layoutBoxLike` はすでに `min(fit, w0)` をとるので、`rowChildGeometry` の固定の幅の分岐（`lib/layout-util.ts:231`）で上限を当てるだけでよい。
  ADR D3 の「`width` を書いたのと同じ」に「ただし、行に残る幅が上限」を足す。
- 代わりの案: stretch と同じ等分の上限（1 つの決まりで済むが、ほかの子が細い固定の幅のとき、空いているのに折り返す）。

### Q2. 幅が 1〜4px だけ違う `fit` の箱どうしに `layout-sibling-size` の info が出る

- 起きること: `row([box({title: 'Web', fit}), box({title: 'Web.', fit})])` で幅 76 / 80 → info「cols か flex で幅の比を揃える」。`fit` は `flex` と一緒に書けないので、
  指摘の直し方が使えない。`diagram({layoutCheck: 'strict'})` では warn になり、直しようのない警告で検査が止まる。
- 推し: `fit` の箱を含む並びを `layout-sibling-size` の対象から外す（`lib/layout-metrics.ts` の `siblingSize` で、`(f.band as BoxBand).fit === 'content'` の枠がある並びを飛ばす。
  1 行）。幅は中身が決めたもので、揃っていないのは設計どおり。揃えたい人は `fit` を外して `cols` / `flex` を使う。`layoutCheck: 'strict'` で出ないことのテストを 1 つ足す。

### Q3. `tagAt` で札を端に寄せた箱の幅の測り方

- 起きること: 今の測り方は `tagAt` を見ず、札の幅 + 24px。札は `x + w × tagAt − tw / 2` に置かれる（`lib/layout-box-like.ts:72`）ので、幅の狭い `fit` の箱では
  `tagAt: 0.2` の札が左の枠の外へ出る。行の中では左隣の箱に重なり（間隔 16 の行で 18px 重なる）、verify は札と隣の箱の重なりを見ないので何も出ない。
- 推し: `0 < tagAt < 1` のときは、札の中心から近い方の端まで `tw / 2 + 12` が入る幅、すなわち `(tw / 2 + 12) / min(tagAt, 1 − tagAt)` を札の幅の下限にする（場所の幅が上限なのは同じ）。
  `tagAt: 0.5` では今の `tw + 24` と同じ。`tagAt: 0` と `1` は角に半分はみ出して置く書き方なので、今の `tw + 24` のまま。式 1 行とテスト 1 つ。
  README の `fit` の節に「`tagAt` の札は枠の中に収まる幅にする（0 と 1 は今どおり角）」と書く。

## Blocker

なし。

## Major

### M1. 改行のある文字の 2 行目以降に、手順の番号と左のアイコンの字下げを足していない（`fit` の箱が折り返す）

- 場所: `lib/layout-box-like.ts:18`（`(i === 0 ? r.indent ?? 0 : 0) + lineWidth(…)`）。字下げの元は `lib/layout-text.ts:38-39`（題名は番号と左のアイコン、本文・`lines`・注は左のアイコン）、
  折り返しは `lib/layout-text.ts:119`（`maxWidth: wrapWidth - indent` を run の全部の行に当てる）。
- 起きること: 折り返しは字下げを run の全部の行から引くのに、`fitContentWidth` は 1 行目にしか足さない。`\n` で行を分けた題名・本文・注のうち、2 行目以降が最も広いと、
  幅が字下げ（左のアイコンなら `ICON_INDENT`）だけ足りず、その行が折り返す。D3 の「折り返さずに描いたときの最も広い行」に反し、PR の目的（中身の幅の箱）がそのまま崩れる。
  左のアイコンの箱で、本文を `\n` で 2 行に書くのは普通の書き方。
- 再現:
  - `box({title: 'A', icon: 'user', body: '短い\nとても長い二行目の本文がここに入る', fit: 'content'})` → 幅 280、本文 3 行（2 行のはず）。
  - `box({title: '短\nとても長い二行目の題名', step: 1, fit: 'content'})` → 幅 208、題名 3 行（2 行のはず）。
  - 同じ本文を 1 行で書くと 1 行のまま（字下げが 1 行目なので）。
- テスト: `test/box-fit-content.test.ts:30` は番号の字下げを 1 行の題名でしか見ない。`:55` も 1 行だけ。
- 直し: `r.lines.map((_, i) => (r.indent ?? 0) + lineWidth(widthOf, r, i))`（全部の行に字下げを足す）。テストに、左のアイコンの箱の本文と番号の箱の題名を、
  2 行目を長くした `\n` 入りで書き、どの run も `\n` の数 + 1 行であることを足す（関係だけを見るので、フォントに依らない）。

## Minor

### m1. swimlane の段が `fit: 'content'` を型で受け、黙って半分だけ効く

- 場所: `lib/types/sequence-table-swimlane.ts:183`（`interface SwimlaneStep extends BoxOpts`）、`lib/types/text-bands.ts:102`（`fit` を `BoxStyleOpts` に足した）、
  `lib/layout-swimlane.ts:108`（段を `placeBoxLike` で置く）。
- 起きること: `swimlane(lanes, [{id: 's1', lane: 'a', col: 1, title: '受付', fit: 'content'}, …])` は tsc を通り、段は幅 56 で列の中央に描かれる（problems 0）。
  ADR D3 は `box()` だけを決め、「見送ったこと」は `node()`・`steps()`・`flowchart()` を「自分の幅の決め方を持つ」として外している。swimlane の段も同じ種類なのに、
  型が受けるので AI が書く。`width` / `flex` との組の throw も、テストも、README の説明も無い。`node()`・`steps()` は型が断る（確かめた）。
- 直し: `SwimlaneStep` を `Omit<BoxOpts, 'fit'>` から作る（あるいは swimlane の段の検査で throw）。swimlane で欲しいなら ADR に足してから。

### m2. U3 のテストが、上のアイコンの幅と、group を含む行の `fit` の箱を守っていない

- 場所: `lib/layout-box-like.ts:21`（上のアイコン）、`lib/layout-group-row.ts:17`（grouprow の `withFitWidths`）。テストは `test/box-fit-content.test.ts:55`（文字・札・印だけ）。
- 起きること:
  - 上のアイコンの項を消す変異が生き残る。その変異では `box({title: 'A', icon, iconAt: 'top', iconSize: 64, fit})` が幅 52 になり、64px のアイコンが枠の外へ出るが、verify は何も出さない。
    D3 は「アイコンなど、`placeBoxLike` が描くもの全部」を挙げている。
  - grouprow の `withFitWidths` を消す変異が生き残る。その変異では `row([box({fit}), group(…), group(…)])` の箱が左端（x 20）でなく等分のマスの中央（x 128）に置かれ、
    group が残りを分けない。D3 の「既定の row」は grouprow も同じ。
  - D3 の「group・列の中ならその幅が上限で中央」は、図の中身の直下の箱でしか見ていない。
- 直し: 3 つのテストを足す。上のアイコン（`iconSize` を大きくして、幅 ≥ `iconSize` + 余白、の関係で見る）、grouprow（箱が左端、group の右端が図の右端）、
  group の中の `fit` の箱（group の内側の中央）。どれも関係だけで見られる。

## Nit

### n1. 事前の計算の `distance` の `withFitWidths` は結果を変えず、`while` の中で毎回測り直す

- 場所: `lib/layout-connect-gaps.ts:35`・`:46`。
- 判断: 事前の計算が見るのは隣り合う子（`:40` の `Math.abs(i - j) !== 1` で飛ばす）だけで、`fitStretch` では隣どうしの距離は常に `ceilGrid(gap)`。`cols` の行は `fitWidth` を読まない。
  だから `withFitWidths` を外す変異は生き残る（PR 本文の「生き残る 1 つ」と同じ）。害は無いが、`distance` は `while` の中で呼ばれ、呼ぶたびに `fit` の子ごとに文字を Infinity 幅で組み直す。
  Edge の作業量の上限を考えると、無駄は避けたい。
- 直し（任意）: `const geomBand = withFitWidths(band, widthOf, roles)` を `gapNeeded` の頭で 1 回だけ求め、`distance` はそれを使う。2 つの処理が同じ関数を通る形（round 1 B1）はそのまま保てる。

### n2. `evenSplit` と扇の `plain` に足した `fit` の条件にテストが無い

- 場所: `lib/layout-util.ts:171`、`lib/layout-connect-gaps.ts:109`。
- 判断: どちらも変異が生き残る。`evenSplit` は laid-out の行の印で、`layout-sibling-size` が見るが、`fit` の行では幅が `gridColumns` と一致しないので結局飛ばされない。
  扇は `plain` でないと見積もりが保守的になるだけ。実害は見つからなかった。
- 直し（任意）: `evenSplit(row([fit, a, b]))` が false の 1 行のテスト。扇はそのままでよい。

### n3. PPTX の幅のテストが、どの図形でもよい形で探している

- 場所: `test/box-fit-content.test.ts:151-159`（`cx.some(v => |v − a.w × emu| ≤ emu)`）。
- 判断: 隣の箱や題名の文字の枠がたまたま同じ幅なら、`fit` の箱が違う幅でも通る。今の図では起きないが、弱い。
- 直し（任意）: `fit` の箱の題名（`受付`）を含む `<p:sp>` を取り出し、その `a:ext cx` を見る。

## 判定

converged: no（Blocker 0 / Major 1 / Minor 2 / nit 3）。幅の測り方、事前の計算と本番の配置の一致、stretch・`center`/`start`・マス・row の外の置き方、
矢印、SVG・HTML・PPTX の幅は D3 どおりで、既存の golden は SVG・PPTX とも変わらない。M1（改行のある文字の字下げ）を直し、テストを足せば収束する。
Open questions は Q1 は上限を付ける、Q2 は `fit` の並びを規則から外す、Q3 は `tagAt` を測りに入れる、を推す。マージ前に `pptx-golden.yml` の作り直しが要る（PR 本文の「残り」）。
