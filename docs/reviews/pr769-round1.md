# PR #769 レビュー round 1(丸い図形の端を levelSides で動かさない)

対象: `fix/round-anchor-ends`(931646ad)、base `origin/main`(25a2d1c9)。
main と PR の同じ図を描いて、connect の端の位置と、円からのずれ(中心からの距離 − 半径)を比べた。

## 結果

- 重大 0、中 2、軽微 2
- 型検査(`tsc -p .`)、`test/connect*.test.ts`・`test/cycle*.test.ts`・`test/flow*.test.ts`(154 件)、`check-diagram.ts --strict examples/*.ts` はすべて通る
- 追加したテストは main で落ちる(`cycle p: … actual 46.5, expected 68`)

## 指摘

### M1(中)emblem の円(`shape: 'circle'`)に印がない。同じずれが残る

`lib/flow-emblem.ts:93` は `emblemOutline(...).anchor` をそのまま渡す。`case 'circle'` の anchor は bbox(`lib/emblem-shapes.ts:60`)で、`pointed` がない。

再現(PR でも main でも同じ):

```ts
row([emblem([{label: '丸', id: 'e'}], {shape: 'circle'}), group([box({title: '短', id: 'b'})], {frame: false})], {gap: 48}),
connect('e:right', 'b:left')
// from = (280, 46.5)、円の中心 y = 68 → 円から 4.6px 離れて浮く
```

直し方: `emblemOutline` の `circle` の anchor に `pointed` の 4 辺を足す(`EmblemOutline.anchor` の型を `Rect & Pick<Anchor, 'pointed'>` にする)。
diamond(4 辺が尖る)、hexagon(左右)、pill(左右が丸い)、triangle・parallelogram・trapezoid(斜めの辺)、pentagon-down(下)も同じ種類の問題を持つ。
円だけをこの PR で直し、それ以外は別の issue に分けてもよい。

### M2(中)上下の levelling で、ほぼ見えないずれだったものが 4〜8px 斜めの線になる

円の上下は 1 点で円に触れるので、`ROUND` に top/bottom を入れた。しかし、上下の levelling は `NEAR_VERTICAL`(12px)以内しか動かさない。
円の上の点を横に dx 動かしたときのずれは約 dx²/2r で、r ≈ 54 の cycle の節では 1px 未満になる。
上下の levelling では、`keepFrom`(上下では常に true)のため上の箱の端も動かない。そのため、線は斜めのまま残る。

再現(cycle の 4 節の下に、`cols` の行に置いた箱。`connect('b:bottom', 'nX:top')`):

| 置き方 | main | PR |
| --- | --- | --- |
| cols 8・col 3 → `n3:top` | 縦。円から 0.59px 浮く | 8px 斜め |
| cols 8・col 6 → `n1:top` | 縦。円から 0.15px 浮く | 4px 斜め |

(cols 6/8/12 のすべての col、cycle・venn・concentric のすべての節を総当たりして、差が出たのは上の 2 件だけ。どちらも cycle。)

案: 次のどちらか。
(a) `ROUND` を `['left', 'right']` にする。上下は main の挙動に戻る。
(b) 円の辺では、ずれ dx²/2r が 1px 未満になる範囲だけ滑らせる。
(a) は 1 行で済む。横の levelling では dy が最大 21px(ずれ 3〜6px)になり、M2 とは大きさが違う。
変異で確かめたところ、top/bottom を外してもテストは通る(下の m2)。

### m1(軽微)テストの cycle `d`・`c` の 2 件は、main でも通る

`[2, 'd']`・`[3, 'c']` は main でも端が中央にある(箱の中央が円の高さの外にあり、levelling がもともと起きない)。
メッセージの `was moved up to 17px` も、main の実測と合わない。main で落ちるのは `p` と venn だけ。
2 件を消すか、main で動いていた置き方に替える。

### m2(軽微)次の 3 か所は、変異を当てても落ちない

PR のコミットに 1 つずつ変異を当てて、新しいテストを回した結果。

| 変異 | 新しいテスト |
| --- | --- |
| `flow-cycle.ts:86` の `...ROUND` を外す | 落ちる |
| `flow-venn.ts` の `...ROUND` を外す | 落ちる(venn の assertion は有効) |
| `flow-cycle.ts:154`(links のある cycle、`layoutLinked`)を外す | 通る |
| `flow-concentric.ts` の 2 か所を外す | 通る |
| `ROUND` を `['left', 'right']` にする | 通る |

concentric は、main で一番大きくずれる場所でもある。外の輪 `r0:right` → 短い箱で、円から 62.3px 浮く(PR では 0)。concentric にも 1 件 assertion を足したい。

## 問題がなかったこと

- **印を付けた anchor は、どれも描いた円の bbox そのもの**。cycle の 2 か所は `circle` の `cx±nr`、venn は `px±r`、concentric の 2 か所は `cx±rr` と `cx±edge(i)` で、primitive と同じ値。
  すべての probe で、PR の端の円からのずれは 0.00。
- **concentric の外の輪**: `r0:right` の端は輪の右の中点 `(cx+rr, cy)` にあり、描いた外の円の上にある。内の輪(`r2:right`)も円の上にある。端が外の輪の中を通るのは main と同じ(この PR とは関係ない)。
- **venn の重なり**: `vb:right`(外側)の端は円の上にある。3 円の `vb:left` も円の上にある(main では 23.9px 浮いていた)。重なりの内側に向く辺は main と同じ。
- **main で直ったずれの量**: cycle 5.6px、venn 2 円 27.0px・2.6px、venn 3 円 23.9px、concentric 62.3px・5.0px が、すべて 0 になる。
- **見落としの確認**:
  - cycle の中心の円(`flow-cycle.ts:160`)には anchor がない
  - concentric の印の点(r=6、12px の anchor)は、`LEVEL_CLEAR`=12 のため `within` が必ず偽になり、端は動かない
  - 印の凡例の円は anchor ではない
  - 残る見落としは emblem の circle だけ(M1)
- **`pointed` が消えないこと**: `placeFlowShape` を通った後の laidOut の anchor に `pointed` が残っている(probe の出力で確かめた)。
- **examples**: `examples/*.ts` で cycle・venn・concentric・emblem に connect する図はない。golden が変わらないのは当然で、回帰の網にもなっていない。`check-diagram.ts --strict examples/*.ts` はすべて ✓。
