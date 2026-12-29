# PR #769 レビュー round 2

対象: `fix/round-anchor-ends`(35168504)。round 1 の指摘(M1 M2 m1 m2)への対応を確かめた。
PR の HEAD を置いた別の worktree で probe を回し、印を 1 か所ずつ外す変異を当てた。

## 結果

- 重大 0、中 0、軽微 2
- round 1 の M1・M2・m1 は解消。m2 は 1 件残る(下の m1)
- `tsc -p .` は通る。関連テスト(connect・cycle・flow・emblem・purity・web-entry・band-type-literals)207 件も通る
- 全テストは 5744 件中 7 件が落ちる。7 件はどれもこの PR と関係ない
  - 中身: フォントと emoji の計測、Chromium との一致、examples の lint、raster
  - 同じ 7 件が、この環境の main でも同じように落ちる(手元のフォントが CI と違う)
- `check-diagram.ts --strict examples/*.ts` は全部 ✓
- 変更した 3 ファイルの `biome lint` は問題なし

## 指摘

### m1(軽微)テストの `emblem pill` は、印を外しても通る

`lib/emblem-shapes.ts` の pill の `...ROUND` を外しても、`round node` のテストは通る(`fail 0`)。
既定の pill は高さ 48px で、隣の短い箱とほぼ同じ高さになる。そのため、箱の側の端が動き、pill の端はもともと中央に残る。
印そのものは要る。sub を付けて pill を高くすると、印がない場合は端が浮く。

```ts
emblem([{label: '形', sub: '説明の文がここに入る長い補足の文', id: 'e'}], {shape: 'pill'})  // anchor 160×96
connect('e:right', 'b:left')
// 印なし: from.y = 46.5(中央 68)。半径 48 の丸い端から約 5.1px 浮く
// 印あり: from.y = 68
```

テストの pill の 1 件に `sub` を足せば、変異で落ちるようになる。
同じ変異で、circle・diamond・hexagon・linked cycle・concentric は落ちることを確かめた。`ROUND` に 4 辺を入れると、上下のテストも落ちる。

### m2(軽微)`ROUND` のコメントの「a fraction of a px」は小さい円で言い過ぎ

上下の levelling で端を横に dx 動かしたとき、円からのずれは約 dx²/2r になる。dx の上限は `NEAR_VERTICAL` = 12px。
次の円では、ずれが 1px を超える。

| 円 | 半径 | ずれ |
| --- | --- | --- |
| cycle の節(round 1 の probe) | ≈38.8 | ≈1.9px |
| emblem の円(既定 d=96) | 48 | ≈1.5px |

1〜2px 程度なので、判断(縦の線を優先する)は妥当。コメントを "at most a px or two" のように直す程度でよい。

## 依頼された点の確認

- **emblem-shapes → flow-layout-core の import**: 循環にはならない。
  - `flow-layout-core.ts` は emblem-shapes を import しない。flow-types は import するが、`import type` だけ。
  - emblem-shapes を import するのは flow-emblem・flow-types(型だけ)・test/emblem.test.ts だけ。
  - `core-purity`・`pure-*`・`web-entry` のテストは通る。flow-layout-core は純粋な core で、ブラウザの入口から届いても `node:*` を使わない。
- **diamond の top/bottom を固定すること**: 正しい。ひし形の頂点から辺を dx 滑らせると、辺は 45° なので outline から dx(最大 12px)ずれる。円の dx²/2r とは桁が違う。
  ただし、上下では `keepFrom` が常に true なので、上の箱の側も動かない。線は最大 12px 斜めのまま残る。浮いた端より斜めの線のほうがよい。
  cols 6/8/12 の全 col を総当たりしても、diamond・hexagon・circle の emblem で dx が 1〜12px になる置き方は出なかった。emblem は中央に置かれるので、実際には起きにくい。
- **hexagon**: 左右は頂点(`top + m` = 中央)なので固定が正しい。上は平らで、幅は 2q = 0.5d(既定 d=96 で 48px)。12px 以内の横の移動なら平らな辺の上に残るので、上下を固定しないのが正しい。
  `minSize` を 48 未満にすると q < 12 になり、斜めの辺に少しかかる(最大 1.76×(12−q)px)。既定では起きないので、指摘にはしない。
- **pill**: 左右は丸い端(固定が正しい)、上下は平ら(固定しない)。正しい。
- **残した形**(triangle・trapezoid・parallelogram・pentagon-down・cylinder・document): round 1 で、別 PR でよいとしたとおり。
  cylinder の上は楕円の縁だが、ry は約 10 なので、12px 横に動いても 0.3px ほどしかずれない。

## 問題がなかったこと

- `ROUND` は左右だけになった。round 1 の M2 の置き方(cols 8・col 3)で、上下の線は縦に戻る。テストもある。
- linked cycle(`flow-cycle.ts:154`)と concentric は、それぞれの印を外すとテストが落ちる(round 1 の m2 は、pill 以外は解消)。
- `EmblemOutline.anchor` の型を広げても、`flow-emblem.ts:93` の `anchor(item.id, o.anchor)` は型が合う。pointed は laidOut の anchor まで届く(probe の出力で確かめた)。
- テストの `as never` は `row()` の子の型合わせのためだけで、assertion には関係しない。
