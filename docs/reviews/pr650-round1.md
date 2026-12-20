# PR #650 レビュー(1 回目): 枠のない group に PowerPoint で枠を描かない

対象: `fix/pptx-frameless-group` (9d88373e)。`lib/pptx/group-band.ts` で `band.frame === false` のとき `groupFrameXml`(塗りと線のある角丸)の代わりに `anchorXml`(塗りも線もない四角、同じ id を `register()`)を出す。テストは `test/areas.test.ts` に 1 件。

## まとめ

| 区分 | 件数 |
|---|---|
| Blocker | 0 |
| Major | 0 |
| Minor | 3(うち 2 件はこの PR より前からある問題) |
| nit | 3 |

判断: マージしてよい。Minor 1(PowerPoint の見本のハッシュ)は、マージの前後どちらかで手当てする。

## 確かめたこと(問題なし)

- **経路**: group の帯はすべて `lib/pptx/bands.ts` の表(`group: groupPptx`)を通る。ほかに group の枠を描くところはない。
  - `groupSpan`(`lib/pptx/group-span.ts`): `p:grpSp` の大きさは帯の矩形 `band` から取る。枠の図形は読まない。名前は `partName(partStep('group', ...))` で、図形 'frame' には頼っていない。
  - `rowPptx` / `gridPptx`: 中身は box だけ(`boxIconDrawable`)で、group の枠は描かない。
  - legend / deck / table-overlay / band-fallback: group の枠には触れない。`deck.ts` の noFill の rect は別物。
- **後段で枠を読むもの**: `ctx.glue` には `register()` が `{id, rect}` を入れるだけで、図形の種類も塗りも持たない。ほかにも、出力 XML の 'frame' 図形や noFill の rect を特別に扱う処理は lib にない(`test/helpers/pptx/preview.ts` は noFill を「描かない」として読むだけ)。
- **線をつなぐ先**: `register()` の呼び出しは変更前と同じで、id と矩形も同じ。`siteIndex`(`lib/pptx/geom.ts:131`)は矩形から 0..3(上・左・下・右)を選ぶ。プリセットの `rect` と `roundRect` は、どちらも同じ順で 4 つの接続点を持つ。だから stCxn/endCxn の idx は変わらない。8 つの例で変更前後を比べ(下の再現手順)、つないだ先が変わっていないことを確かめた。`via-memo` で線がつながる先は枠のある `frame [head]` (idx 3) だけで、前後で同じ。
- **SVG と同じ条件か**: `lib/emit-group.ts:12` と `lib/html-group.ts:8` も `band.frame === false` で枠を描かない。同じ条件なので、どの経路から来た frameless group も SVG と揃う。`layout-core.ts:157`、`layout-metrics.ts`、`bands/group.ts` の `connectFrame` と `locations.drawsFrame`、`inventory-boxes.ts` も、すでに「frame === false なら枠はない」として扱っている。
- **線や色を指定した frameless group**: DSL が拒む。`lib/dsl/group.ts:49-50` は frame:false と一緒に title / tone / dashed / icon / stroke / frameStyle を渡すとエラーにする。`lib/dsl/rewrite.ts:56` も tone / dashed を拒む。描くべき見た目が捨てられることはない。
- **古いテスト**: frameless group の角丸を確かめていたテストはない。`group-icon-stroke.test.ts` の `groupFrameXml` は枠のある group を直接呼んでいる。
- **新しいテスト**: 変更前の `group-band.ts` に戻した複製では落ち、PR では通る。回帰を捉えている。
- テスト: `node --test test/areas.test.ts test/group*.test.ts test/facet*.test.ts test/pptx*.test.ts test/connect-via-group.test.ts test/inventory.test.ts` → 202 件(pass 198、skip 4、fail 0)。

## Minor

### M1. PowerPoint の見本のハッシュ(`examples/out/pptx-golden.json`)を更新していない

この PR で、次の 8 つの例のスライドの XML が変わる: areas-trace, chart-cat, chart-dist, chart-kde2d, chart-multi, chart-reg, small-constraints, via-memo。どれも、見えていた枠が見えない四角になったためで、意図どおりの変化。ただ、マニフェストが古いままなので、手で動かす `pptx-golden.yml` は「changed」を出す。

再現:

```sh
# PR の作業ツリー
node test/helpers/pptx/golden.ts examples/*.ts   # ✗ 19 changed
# lib/pptx/group-band.ts だけを HEAD~1 に戻した複製
node test/helpers/pptx/golden.ts examples/*.ts   # ✗ 11 changed(手元のフォントなどの差。この PR とは関係ない)
```

差の 8 件が、この PR で変わる例。CI のフォントで `pptx-golden.yml` を `update=true` で動かし、マニフェストを差し替える(この PR でも、後の PR でもよい)。

### M2. (前からある問題・この PR の範囲外)`facet({frame: false})` は必ず例外になる

`lib/dsl/facet.ts:44` は `groupBand(..., {title: key, frame: false})` を呼ぶ。しかし `buildGroup` は frame:false と title を一緒に渡すと例外を投げる。つまり facet から frameless group は作られず、この PR の説明にある「facet({frame:false}) も frameless group を作る」は当たらない。chart-* の例の frameless group は、areas/row の包み(`container-children.ts` の `wrap`)から来ている。

```ts
facet({A: [1, 2], B: [3, 4]}, k => box({title: k}), {frame: false});
// → Error: group({frame: false}) draws no frame, so it takes no title, tone, dashed, icon or stroke
```

別の issue にする(FacetOpts のコメントは「false: only the name above」なので、名前をキャプションとして出す実装が要る)。

### M3. (前からある問題・この PR の範囲外)group の stamp が PowerPoint に出ない

SVG は、枠がない group でも `renderStamp` で stamp を描く(`emit-group.ts:12`)。PowerPoint では `groupPptx` が stamp を描かないので、枠の有無にかかわらず stamp が消える。

```ts
group([box({title: 'A'})], {id: 'g', stamp: '済'})                 // svg: true / pptx: false
group([box({title: 'A'})], {id: 'g', stamp: '済', frame: false})   // svg: true / pptx: false
```

この PR で悪くはなっていない。box と banner が使う `stampBadge` を group にも使う修正を、別の PR で出す。

## nit

- **n1**: id のない frameless group にも見えない四角を出している。`register()` は id がないと何もしないので、線はつながらず、選択ウィンドウに中身のない「frame」が増えるだけ(chart-reg では 6 個)。`band.id` がないときは `''` を返せば済む(`ctx.next()` を呼ぶ位置はそのままでよい)。
- **n2**: 見えない四角の名前が `frame [a]` のまま。ほかの見えない四角は `anchor-<id>`(flow / table-overlay / band-fallback)なので、PowerPoint の選択ウィンドウで「枠」と読めて紛らわしい。名前で線をつないでいるところはないので、変えても安全(新しいテストの正規表現も合わせて変える)。
- **n3**: 新しいテストは「図形がある」ことしか見ていない。コメントの「connectors still glue to it」を守るなら、`connect('a', 'b')` を足して、`stCxn`/`endCxn` の id がこの四角の id と同じであることも確かめるとよい。
