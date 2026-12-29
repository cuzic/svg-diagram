# PR #755 レビュー round 2（箱の幅を中身に合わせる `box({fit: 'content'})`。ADR 0144 U3）

対象: `feat/box-fit-content`（feb649ea。round 1 からの差分は 8dc4655d・feb649ea）、base `main`。
仕様: `docs/adr/0144-ebook-preset-and-box-fit.md`（D3・U3。owner の決定 Q1〜Q3 を足したもの）、`docs/reviews/pr755-round1.md`、`AGENTS.md`。
読んだもの: `origin/main` からの差分のすべてを読み直した（`lib/layout-box-like.ts`・`lib/layout-util.ts`・`lib/layout-metrics.ts`・`lib/layout-connect-gaps.ts`・
`lib/layout-row.ts`・`lib/layout-group-row.ts`・`lib/layout-core.ts`・`lib/dsl/box.ts`・型・README・skill・ADR・テスト）。周りでは `siblingSize` の `framesOf`・`runsOf`、
`gapForLabels`・`walk`（事前の計算）、`rowGeometry`（承認の札の分岐）、`tagBox` の置き方と `canvasRoles`・`rolesAt`（`textScale` の札の大きさ）を読んだ。

試したこと（スクラッチの一時スクリプト。worktree には何も残していない）:

- `node_modules/.bin/tsc -p .`: 通る。`node --test test/box-fit-content.test.ts`: 21/21。
- 全テスト（`node --test "test/*.test.ts"`）: 5721 件のうち失敗 7。round 1 と同じ数で、どれも既知の環境依存（Chromium の atoms・emoji のフォント・日本語の字形・examples の lint --strict・tspan の lint）。
- CI: `golden (examples/out)` は通る（round 1 で落ちていた PowerPoint の golden は feb649ea で足された）。`test` は見た時点で実行待ち。
- 変異（手で当てて戻した。`test/box-fit-content.test.ts` で見た）。落ちたもの 13、生き残ったもの 6:
  - 落ちる: M1（字下げを 1 行目だけに戻す）、Q3 の 3 つ（`tagAt` を見ない・`min(at, 1 − at)` を `at` にする・`+ 12` を消す）、Q1 の上限を外す、Q1 の間隔を引かない、
    Q2 の行を消す、上のアイコンの項（round 1 m2）、grouprow の `withFitWidths`（round 1 m2）、`evenSplit` の `fit` の条件（round 1 n2）、`layout-core.ts` の `setBox`。
    swimlane の段の `Omit` を外すと tsc が `@ts-expect-error` で落ちる（round 1 m1）。
  - 生き残る: Q1 の「`fit` の箱の数で割る」を消す、Q1 の固定の幅の合計で `itemWidth ?? 160` を 0 にする、Q1 の `fitCap > 0` の分岐を消す（m1）。
    事前の計算の `withFitWidths` 3 か所（`gapNeeded`・grouprow の 2 つ）と扇の `plain` の `fit` の条件は round 1 の n1・n2 と同じ（結果を変えない。下の「確認できたこと」）。
- 確かめた図（スクラッチ）: Q1 の端（行に残る幅が 24・4・負、`fit` の箱が 2 つ、短い `fit` と長い `fit`、`row({width: 300})` の `itemWidth`、`width` を書かない箱）、Q3 を `textScale: 1.5` と `canvas`（1280・`minText` 20）で
  `tagAt` 0.02・0.1・0.2・0.8、Q2 を `cols: 5`・`grid` 4 列（`gap: 17`）・stretch の行・`center` の行で `fit` のある／なしの比較、
  事前の計算を外した変異との出力の比較（grouprow の group の中の `cols` の行と stretch の行にラベルの矢印、`center` の行のラベルの矢印）。

確認できたこと（問題なし）:

- M1: `fitContentWidth`（`lib/layout-box-like.ts:18`）が run の全部の行に字下げを足す。折り返し（`lib/layout-text.ts:119` の `maxWidth: wrapWidth - indent`）と同じ。
  `hang`（句読点のぶら下げ）は折り返しの幅を広げるだけなので、測りに入れなくても狭くはならない。テストは 2 つ（四角の字の測りと、実際の図で `\n` の数 + 1 行）で、変異で落ちる。
- m1: `SwimlaneStep extends Omit<BoxOpts, 'fit'>`。テストは `@ts-expect-error` で、外すと tsc が落ちる。
- m2: 上のアイコン（`iconSize: 64` で 104）、grouprow（箱が左端・group の右端が 920）、group の中の中央。どれも変異で落ちる。
- n1: `gapNeeded` の頭で 1 回だけ `withFitWidths`。n2: `evenSplit` のテスト。n3: PPTX は `受付` の文字を持つ `<p:sp>` の `cx` を見る。
- Q1（`lib/layout-util.ts:231-236`）: 上限 = ⌊(行の幅 − (n − 1) × gap − 固定の幅の合計) ÷ `fit` の数⌋₄。固定の幅は `width ?? itemWidth ?? 160` で、本番の幅と同じ値を引く。
  `fit` が 2 つの行（332・332・200）、短い `fit` と長い `fit`（短い方は自分の幅、長い方が上限の 440 で折り返す。上限は等分なので、短い方の余りは長い方に回らないが、owner の決定どおり）、
  `row({justify: 'center', width: 300})`（`itemWidth`）の行（584・300）、`width` を書かない箱の行（160 を引いて 724・160）で、どれも図の中に収まる。事前の計算は `center`・`start` の行の間隔を広げない（`gapForLabels` が `band.gap` を返す）ので、上限が間隔で動いても食い違わない。
- Q2（`lib/layout-metrics.ts:129`）: `fit` の箱を含む並びを丸ごと飛ばす。stretch の行（`fitStretch` の残りの 268 / 264 / 268）は、`fit` の枠だけを外して判定すると
  作者が直せない丸めの差を出してしまうので、並びごと飛ばすのが正しい。`cols` の行は `fit` があっても無くても出ない（等分の免除）。`width` の違う並びは `design` で前から飛ぶ。n3 も見て。
- Q3: 下限の式は ADR どおりで、0.5 では `tw + 24` と同じ。`textScale` と `canvas` は `rolesAt` → `canvasRoles` で `roles.tag` が大きくなり、測り（`fitContentWidth`）と置き（`tagBox`）と
  描き（`emit-box.ts`・PPTX）が同じ `roles.tag` を読む。`textScale: 1.5`・`canvas` の `tagAt` 0.2・0.8 で、札は枠の中に収まる。
  `tagAt: 0.1`・`0.02` では下限が場所の幅を越え、幅は上限で止まり、札は枠の左へ出る（`textScale: 1.5` では図の左端も越えて x = −17.5、verify は何も出さない）。
  これは同じ幅の `fit` でない箱でも同じ（確かめた）で、この PR の前からある `tagAt` の動き。ADR の「場所の幅が上限なのは同じ」どおりなので、この PR の指摘にはしない。
- 事前の計算と本番の配置: どちらも `withFitWidths` → `rowChildGeometry` を同じ `roles`・`widthOf`（`layout-core.ts:111`）で通る。承認の札の行（`rowGeometry` の別の分岐）は
  `steps()` だけで、`fit` の箱は入らない。事前の計算の `withFitWidths` を 3 か所とも外した変異でも、上の 3 つの図の出力は 1 バイトも変わらなかった
  （stretch の隣どうしの距離は常に `gap`、grouprow の group の幅は縦の間隔と `cols` の共有の間隔にしか使われず、本番は `gapForLabels` を本当の幅で求め直す）。今の形で食い違わない。
- 差分の全体: round 1 からの変更は上のものと README・skill・ADR の文だけで、新しい置き場所や型の穴は無い。既存の図の SVG・PPTX の golden は変わらない。
- テストのフォント依存: 新しいテストの px の比較（`900 − 16 − 300`、`b.w − a.w === 4`、104、札の式）はどれも四角の字の測りか、`padX` の差・格子の算術で決まり、CI のフォントに依らない。

## Blocker

なし。

## Major

なし。

## Minor

### m1. Q1 の上限の「`fit` の箱の数で割る」と、固定の幅の既定値・`fitCap ≤ 0` の分岐にテストが無い

- 場所: `lib/layout-util.ts:233-235`、テストは `test/box-fit-content.test.ts` の `justify center / start: the fit box is capped …`（`fit` 1 つと `width: 300` の 1 つだけ）。
- 起きること: 次の 3 つの変異がどれも生き残る。
  - `/ Math.max(fits, 1)` を消す: `fit` が 2 つの行で、どちらも上限が行の残り全部になり、`center` の行が図の両側へはみ出す（verify の「exceeds the canvas」は出る）。
    owner の決定（Q1）の中心の部分。
  - 固定の幅の合計で `width` の無い子を `0` にする（`itemWidth ?? 160` を引かない）: `row({width})`（`itemWidth`）の行・`width` を書かない箱の行で、`fit` の箱が引くべき幅を引かずに広がり、行が図の右へはみ出す。
  - `fitCap > 0 ? … : c.fitWidth` を `Math.min(c.fitWidth, fitCap)` にする: 固定の子だけで行を越える図で、`fit` の箱の幅が 0 や負になる。
- 直し: テストを 2 つ足す。`row([long, long, box({width: 200})], {justify})` で 2 つの `fit` の箱の幅が等しく ⌊(900 − 32 − 200) ÷ 2⌋₄ = 332 で、図の中に収まる、
  `row([long, box({title: '甲'})], {justify: 'center', width: 300})` で `fit` の箱が 900 − 16 − 300 = 584 で折り返し、図の中に収まる。どちらも格子の算術なのでフォントに依らない。
  `fitCap ≤ 0` は n1 の扱いを決めてから、その動きを 1 つ足す。

## Nit

### n1. Q1 の上限が 0 より大きく、箱の余白より小さいとき、箱が 4〜24px の幅になる

- 場所: `lib/layout-util.ts:235`（`fitCap > 0 ? Math.min(c.fitWidth, fitCap) : c.fitWidth`）。
- 起きること: `row([長い本文の fit, box({width: 880})], {justify: 'center'})` で `fit` の箱は幅 4（`width: 860` なら 24）。`layoutBoxLike` の `wrapWidth` は負になり、
  本文は 1 字ずつ 40 行に折れて枠の外へはみ出す。verify は `text-crosses-rule`（problem）と `text-narrow-wrap`（warn）を出すので黙っては描かれないが、
  `fitCap ≤ 0`（同じ「入らない」の状態）では元の幅のまま canvas を越える、と動きが分かれている。どちらも原因は固定の子の幅で、文はそれを指さない。
- 直し（任意）: 上限が `2 × padX` + 1 格子より小さいときも `fitCap ≤ 0` と同じ扱いにする（どちらでも verify が出す）。あるいは今の動きのまま、コードの注にその範囲を書く。

### n2. README の「図の外へ出ない」は、固定の子だけで行を越える図では成り立たない

- 場所: `README.md` の `fit` の節（`row({justify: 'center' | 'start'})` の行）、ADR 0144 D3 の同じ行。
- 起きること: `row([fit, box({width: 950})], {justify: 'center'})` では `fit` の箱は幅 672・x = −349 で図の外へ出る（`fitCap ≤ 0` の分岐。verify は canvas を越えると出す）。
  コードの注（`no room left at all: … the fit width stays`）には書いてあるが、README と ADR は無条件に読める。
- 直し（任意）: README の括弧を「（ほかの子の固定の幅だけで行を越えるときは除く）」にする。ADR D3 にも同じ 1 文。

### n3. Q2 の除外は並びごとなので、`grid`・`areas` の `fit` でない枠の 4px の差も一緒に隠れる

- 場所: `lib/layout-metrics.ts:129`。
- 起きること: `grid([a, b, 長い題名の fit, c], {cols: 4, gap: 17})` で、`fit` の箱がマスいっぱい（212）まで広がると、4 つの枠が 1 つの並びになり、
  `fit` の無い同じ図で出ていた「208 / 212 / 212 / 208px で 4px だけ揃っていない」の info が消える。消えた差は `fit` の箱と関係のない `grid` の丸めの差。
  stretch の行では、上に書いたとおり並びごと飛ばすのが正しい（残りの子の丸めは作者が直せない）。owner の決定（「`fit` の箱を含む並び」）の文のとおりで、info 1 つの見落としに留まる。
- 直し（任意）: 並びごと飛ばすのを `row` の単位（`row${i}`）に限り、`grid`・`areas` では `fit` の枠だけを並びから外して判定する。README の「幅が 1〜4px 違う `fit` の箱の並びに出ない」は、
  今の実装では「`fit` の箱を含む並びに出ない」が正確。

## 判定

converged: yes（Blocker 0 / Major 0 / Minor 1 / nit 3）。round 1 の M1・m1・m2・n1〜n3 は直っていて、どれも変異で落ちるテストがある（swimlane は tsc で落ちる）。
owner の決定 Q1（`center`・`start` の上限）・Q2（`layout-sibling-size` から外す）・Q3（`tagAt` の札の下限）は ADR どおりに入り、Q3 は `textScale`・`canvas` でも測りと描きが同じ。
事前の計算と本番の配置は食い違わない。m1（Q1 の割り算と固定の幅の既定値のテスト）は小さいので、マージ前に足すのを勧める。n1〜n3 は任意。
