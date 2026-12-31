# PR #773 review (Opus, round 1)

Blocker 0 / Major 1 / Minor 3 / Nit 2

対象: base `origin/main` @ `ca935cfc` … head `feat/block-arrow` @ `e6e5e77d`(ADR 0150 U1: `blockArrow({tone, width, id})`。仕様は `docs/adr/0150-block-arrow.md`(決定。オーナーは 1〜6 をすべて推奨どおりに決定)と `0150-opus-review-round1〜2.md`)

## 結論

D1〜D5 の筋は仕様どおりに入っている。確かめたこと:

- 帯の定義(D1): `lib/bands/block-arrow.ts` の `blockArrowDefinition` が `layout(data, env)` で `{h, laid}` を返す。`full-definitions.ts`・`dsl-pure.ts`・`Band` / `LaidOutBand` の union・`dsl-exports.json`・`public-exports.json`・`docs`・`package.json` の入口 `./bands/block-arrow`・`check-package-bundles.ts` にそろって足してある。`.type` の比較は `lib/bands/` の中だけで、`test/band-type-literals.test.ts` は通る(ラチェットは増えていない)。
- 断る所(D1): `UNWRAPPED` と `row()` の 3 つ目の多重定義の `Exclude`・`AreaContent` の `Exclude`・`NOT_IN_AREA` に足してある。`row`(箱だけ・group の混ざる row)・`grid`・`areas` で、型の誤りと実行時の throw の両方をテストが見ている。
- 形と大きさ(D2): `h` 32・先 16・切り欠き 16、`y = snapGrid(env.y)`、返す `h` は 32。既定の幅は中身 900・600・288 で 224・148・96。`canvas: 'slide'`(`geometryScale` ≒ 1.75)では `h` 56・先 28・切り欠き 28、帯の間の `gap` 28 と釣り合う。`textScale: 1.5` の文書の図では `gap` も 16 のままで、矢羽根も 32 のまま(D2 は `canvas`・`slide` だけを言うので合っている)。
- 間: 上の段の枠の下端から 15〜16px、次の段まで 16px(本文 1〜3 行の箱の後、最上位と group の中)。
- 色(D2): 塗りは `resolveBoxStyle(...).stroke`。`c1` の箱の枠・`group({tone: 'c1', header: 'band'})` の帯と同じ `#817201`、既定は `muted`。`spotlight` の外では `PALETTE.border`(`#e0d6c5`)、暗い配色では `#9e8c10`、暗い配色の `dim` では `#4a443a` に置き換わる。
- 3 経路(D3): SVG の `<polygon>`、HTML の `clip-path:polygon(...)` の重ね、PPTX のフリーフォーム(`custGeom`、`<p:pic>` は無い)で、点と塗りの色が一致した(通常・`spotlight`・暗い配色の 3 通りを手で比べた)。`BAND_HANDLERS` の `'image'` は `drawBandFallback` の図形への変換を先に試すので、絵にはならない。
- 検査(D4): `block-arrow-alone` は `stacks` で入力の木を `children` の hook で降り、最上位・group・row の中の group・areas のマスの group・group の中の group の端を見つけた(手で試した)。`day` の図(テーマなし、`medium: 'slide'`)では `verifyWith` がしぼって出ない。
- 既存の golden: CI の `golden (examples/out)` で SVG は 245 件すべて最新(新しい `block-arrow.svg` を含む)。PPTX は「0 changed, 1 new of 245」で、既存の図は変わっていない。
- `node --test test/block-arrow.test.ts`(9 件)と、`band-type-literals`・`selective-bands`・`rule-locations`・`rule-ids`(計 218 件)は通る。`tsc -p .` も通る。
- フォントへの依存: 形・幅のテストは `widthOf: () => 0` の作り物の env で、間のテストは幅に 8px の許しを持ち、SVG・HTML・PPTX のテストは描いた結果どうしを比べる。CI のフォントが違っても落ちない。

ただし、CI が赤い(M1)。手で当てた変異 12 個のうち 3 個がテストを通り抜けた(m2・n1)。PR 本文の「変異 18 個を当て、すべて落ちる」とは合わない。

## 指摘

### M1 (Major): CI の `golden (examples/out)` が落ちている(PPTX の golden に新しい例が無い)

- `examples/out/pptx-golden.json`(この PR で変えていない)
- 何が誤りか: `pnpm golden:pptx` が新しい例を manifest に見つけられない。ログ(`golden (examples/out)` の job):

  ```text
  $ node test/helpers/pptx/golden.ts examples/*.ts
  new (not in the manifest): block-arrow
  ✗ 0 changed, 1 new of 245
  [ELIFECYCLE] Command failed with exit code 1.
  ##[error]Process completed with exit code 1.
  ##[error]examples/out/pptx-golden.json（PowerPoint の golden）が、CI のフォントでの再生成と一致しない。CI で作り直す: gh workflow run pptx-golden.yml --ref <このブランチ> -f update=true …
  ```

- 失敗の筋書き: このままではマージできない。PR 本文の「残り」に書いてあるとおりで、実装の誤りではない。
- 直し方: `gh workflow run pptx-golden.yml --ref feat/block-arrow -f update=true` を回し、artifact の `pptx-golden.json` をコミットする。差分が `block-arrow` の 1 件の追加だけであることを確かめる。
- なお、このレビューの時点で `test (1/3)〜(3/3)` と `smoke` は pending、`ooxml-xsd` と `pack` は pass。

### m1 (Minor): `diagram({status})` の札の帯を段と数えるので、最初の矢羽根に `block-arrow-alone` が出ない

- `lib/bands/block-arrow.ts:17-18`(`flat`)、`lib/legacy-core.ts:336`(`withStatus(withTitleLine(d))`)
- 何が誤りか: 実装は `diagram()` が足す題名の行・出典の行を段に数えない(D4 の「並びの端は書いた順」)。ところが、同じく `diagram()` が並びの先頭に足す `status` の帯は数える。`placed.bands` は `['status', 'box', ...]` になっている。
- 失敗の筋書き: `diagram({theme: 'blue', status: 'draft'}).add(blockArrow(), box({title: '段 1'}))` で、`block-arrow-alone` は 0 件だった(`status` を外すと 1 件)。下書きの札を付けた図だけで、書き間違いを見逃す。
- 直し方: `flat` に `b.type === 'status'` を足す(`lib/bands/` の中なのでラチェットに触れない)。テストに `status` 付きの図で 1 件出ることを足す。コメントの「Nor is the title or source line」にも札を足す。

### m2 (Minor): 高さ 0 の帯を飛ばすことを、テストが確かめていない(`connect` の場合は区別できない形になっている)

- `lib/bands/block-arrow.ts:17`、`test/block-arrow.test.ts:114`
- 何が誤りか: 次の変異はテストを通った。
  - `flat` から `b.type === 'connect' ||` を外す(`connect` を段と数える)。
  - `flat` から `(b.type === 'spacer' || b.type === 'raw') && b.h === 0` を外す。
  
  `[box, connect, blockArrow, box]` は、`connect` を段と数えても数えなくても、矢羽根の前に段がある(前が `connect` でも `box` でも `blockArrow` ではない)ので、0 件のままになる。この形では飛ばしているかを区別できない。高さ 0 の `spacer` / `raw` は、テストに 1 つも無い。
- 失敗の筋書き: 後で `flat` を整理して `connect` の枝を落としても、テストは通る。そのとき `[box, box, connect, blockArrow]`(矢羽根の後ろに段が無い)で警告が出なくなる(手で試すと、今の実装では正しく 1 件出る)。
- 直し方: `connect` の場合を、飛ばさないと結果が変わる形にする: `[t('段 1', 'a'), t('段 2', 'b'), connect('a', 'b'), blockArrow()]` が 1 件、`[blockArrow(), spacer(0), t('段 1')]` が 1 件、`[t('段 1'), raw({h: 0, draw: () => ''}), blockArrow(), t('段 2')]` が 0 件(今の実装でどれも期待どおりになることを確かめた)。

### m3 (Minor): 96px より狭い列では、`width` を書いていないのに throw し、文は「width を中身の幅以下にする」と言う(Open question 2)

- `lib/bands/block-arrow.ts:52-53`
- 何が誤りか: 既定の幅は `max(96, 中身/4)` で、列の中身の幅を見ない。D1 の「並びの中身の幅を越えると throw」は、書いた `width` について決めたもので、既定の幅が列に入らない場合は ADR に書いていない。
- 失敗の筋書き: `row([group([box, blockArrow(), box]), box, box, …])` で 9 列にすると、group の中身は 52px で、`blockArrow(): width 96 が並びの中身の幅 52 を越える。width を中身の幅以下にする` で build が止まる。利用者は `width` を書いていないので、文が言う直し方が分かりにくい。しかも `width` の下限は 48 なので、中身が 48px 未満なら直しようがない。
- 直し方: 下の「Open questions」の 2 の推奨のとおり、`width` を書いていないときは既定の幅を `floor4(env.w)` で頭打ちにする(throw しない)。書いた `width` が越えるときだけ今の文で throw する。中身が 48px 未満なら「列が狭すぎる。矢羽根を group の外に出すか、列を広げる」と言う。テストに `lay(80)` が 80 になることを足す。

### n1 (Nit): `block-arrow-alone` の文の「前」「後ろ」が入れ替わっても、テストが落ちない

- `lib/bands/block-arrow.ts:39`、`test/block-arrow.test.ts:107-119`
- `? '後ろ' : '前'` を `? '前' : '後ろ'` にする変異が通った。テストは件数だけを見ている。
- 直し方: 最初に書いた場合の文が `前に段が無い`、最後に書いた場合が `後ろに段が無い` を含むことを 1 行ずつ足す。

### n2 (Nit): 既定の幅 148(中身 600、`preset: 'ebook'`)でも矢羽根の先が 4px の格子から外れるのに、テストの名前は「every point on the 4px grid」(Open question 1)

- `test/block-arrow.test.ts:25-32,59`、`lib/bands/block-arrow.ts:52`
- 形のテストは中身 900(幅 224、8 の倍数)だけで点を格子と比べ、`canvas` のテストは先の `x` を比べから外している。Open question 1 は「幅が 8 の倍数でないとき」と書くが、書いた幅だけでなく、既定の幅も中身 600 で 148、中身 400 で 100 になり、先が 2px 外れる(手で試すと、areas のマスで `x` 242)。オーナーが 1 を決めるときに、既定の幅でも起きることを知っておくべきである。
- 直し方: 1 の決定に合わせる。推奨(下)のとおり先を中央に置くままなら、テストの名前と README に「先の `x` は中央(幅が 8 の倍数でないときは格子から 2px ずれる)」と書き、中身 600 の形のテストを足す。

## Open questions への意見(オーナーが決める)

1. **幅が 8 の倍数でないとき、先が格子から 2px ずれる** — 推奨: **先は中央のまま、ずれを許す**。左右が 2px ずれた矢羽根は目に見えるが、先の頂点の 2px のずれは線の無い塗りでは見えない。`chevron({direction: 'vertical'})` の先も `cellW / 2` で丸めておらず、前例がある。既定の値は決定 3 の 148 のまま変えない(8 の倍数に切り下げると 144 になり、ADR の数を書き換えることになる)。テストの名前と README に一言足す(n2)。
2. **96px より狭い列** — 推奨: **`width` を書いていないときは、既定の幅を列の中身の幅で頭打ちにして throw しない**。書いた `width` が越えるときだけ throw する(m3)。既定は利用者が選んだ値ではないので、既定で build を止めるのは筋が悪い。1 行の変更(`Math.min(…, floor4(env.w))`)で、ADR の D1 の「越えると throw」は書いた `width` についての文として読める。
3. **`block-arrow-alone` が題名の行・出典の行を段に数えない** — 推奨: **今のまま(数えない)**。題名と出典は段ではなく、図の先頭の矢羽根を題名の下に置くのは書き間違いである。D4 の「並びの端は書いた順」にも合う。ただし、同じく `diagram()` が足す `status` の札の帯も数えないようにそろえる(m1)。

## 確かめたが問題の無かったこと

- `[box, spacer(8), blockArrow, box]` は 0 件(高さのある `spacer` は段。D4 のとおり)。`legend` の帯は段と数える(D4 のとおり)。
- `blockArrow({id: 'a'})` と箱の `id: 'a'` は `duplicate anchor id` で throw する。`spotlight: ['a', 'x']` で矢羽根が点く。
- 例の `accept: {'gray-tone-collision': …}` は、矢羽根を外しても出る(見出しの帯 `c1`〜`c3` の明度)ので、矢羽根が sample に入っているわけではない(D4 のとおり)。
- 手で当てた変異のうち、`canvas` の倍率を外す・中央から 4px ずらす・row の中の group と最上位の group を降りない・`selfDimming` を外す・`dim` の色を `muted` にする・`y` を切り上げる・下限を倍率に掛けない・先を 4px 深くする、の 9 個はテストが落ちた。

## 収束の判断

収束していない。M1(CI)は PPTX の golden を作り直せば消える。m1〜m3 はそれぞれ数行の直しとテストで、仕様の判断は Open questions の 3 つだけである。直した後にもう 1 回(round 2)見れば収束する見込み。
