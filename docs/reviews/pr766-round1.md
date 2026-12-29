# レビュー: test/pptx-vertical-glue(PR #766、5633a0bc)round 1

対象: `lib/layout-connect.ts`(`levelSides` に `fromFixed` / `toFixed`)、`lib/types/core.ts`(`Anchor.pointed`)、`lib/flow-chevron.ts`、`lib/flow-layout-core.ts`(`AnchorFn` の型)、`test/connect-level-vertical.test.ts`(末尾の 3 テスト)。

試し方: worktree の上で、作業用の場所(リポジトリの外)に置いたスクリプトから `renderDiagram` を呼び、線の端と chevron の多角形・anchor を比べた。テストの強さは、`lib/` に手で変異を当てて `test/connect-level-vertical.test.ts` を回して確かめ、終わったら元に戻した(`git status` はレビューのファイルだけ)。`pnpm typecheck`・`pnpm lint`・`test/schema-files.test.ts`・`test/connect-level*.test.ts`・`test/chevron*.test.ts` は通る。

## 結果

| 重さ | 数 |
| --- | --- |
| Blocker | 0 |
| Major | 0 |
| Minor | 4 |
| nit | 1 |

## 指摘

### m1(Minor)切り欠き(左)では「中央でしか接しない」が逆。中央が図形から一番遠い

切り欠きの多角形は `(xx, yy+h) → (xx+tip, yy+h/2) → (xx, yy)` で、左の辺(anchor の `x`)に接するのは上下の角だけ。中央の高さでは、切り欠きの奥は `x + tip` にある。つまり中央に止めた矢印は、切り欠きの奥から `tip`(最大 22px)手前で止まる。辺に沿って動かすと、奥に近づく。

再現(`row([group([box({title: '短', id: 'b'}), box({title: 'x'})], {frame: false}), chevron([{label: '受付', id: 'c1'}, {label: '審査', id: 'c2'}])], {gap: 48})` と `connect('b:right', …)`):

| 終わり | 矢印の先 | その高さでの切り欠きの辺 | 足りない |
| --- | --- | --- | --- |
| `c2:left`(この PR では中央のまま) | x=710, y=50 | x=732 | 22.0px |
| `c2:left@0.3` | x=710, y=38 | x=723.2 | 13.2px |

中央に止めるふるまい自体は、矢印が切り欠きの奥を指して左右対称になるので、悪くない(変異 M5 で `left` を外すと、端は 3.5px ずれた所に動く)。ただ、コードのコメント(「moved along it, the arrow would stop short of the edge」)、`Anchor.pointed` の説明(「meets only at their middle」)、PR 本文の「切り欠きの端」の理由は、切り欠きについては事実と違う。

直し方: 理由を「切り欠きでは、線を奥の頂点に向けたままにする」のように書き直す。中央で 22px 浮くこと(以前からある)は、「見つけたが直していないもの」に書く。

### m2(Minor)縦の chevron の左右の辺も、下の 16px は斜め。`within` はそこへ端を動かす(以前から)

縦の段の多角形の右の辺は `(x+w, y) → (x+w, y+h-16)` までが平らで、その下は V の斜めの辺。`within` の余白は `LEVEL_CLEAR = 12` なので、`y+h-16` から `y+h-12` の間へ端が動く。動くと、矢印は図形から浮く。

再現:

```ts
row([chevron([{label: '受付', id: 'c1'}, {label: '審査', id: 'c2'}], {direction: 'vertical'}),
     group([box({title: '上上'}), box({title: 'a', id: 'b'})], {frame: false})], {gap: 48}),
connect('c2:right', 'b:left')
```

c2 は `{x: 52, y: 84, w: 360, h: 60}`、平らなのは y=128 まで。線の始まりは `(412, 132)` に動く(moveFrom)。y=132 での図形の右の辺は x=367 なので、線の始まりは図形から横に 45px(辺からの垂直の距離で 4px)浮いている。`check --strict` は通る(何も言わない)。

`pointed` には `bottom` しか付かないので、この PR では変わらない。同じ図形、同じ種類の浮きなので、ここで扱うか、issue に残す。直し方の候補: 辺ごとの「平らな範囲」を anchor に持たせる(`pointed` はその特別な場合になる)。または縦の段の `left` / `right` では、`within` の下の余白を `tip` にする。

### m3(Minor)valueChain の主活動の段は、chevron と同じ形なのに `pointed` が付かない(この PR の範囲外)

`lib/flow-value-chain.ts:70-71` は chevron と同じ多角形(右に先、`i > 0` で左に切り欠き)を描くが、anchor は `{x, y, w, h}` だけ。

再現:

```ts
row([valueChain({primary: [{label: '購買', id: 'p1'}, {label: '製造', sub: '一次\n二次\n三次', id: 'p2'}]}),
     group([box({title: '短', id: 'b'}), box({title: 'x'})], {frame: false})], {gap: 48}),
connect('p2:right', 'b:left')
```

p2 の `h` は 99.6、`tip` は 18。線の始まりは中央から 35.75px 上に動き、先の斜めの辺から 12.9px 手前で止まる。1 行で直る(`anchor(s.id, {…, pointed: i ? ['left', 'right'] : ['right']}, primary)`)。直さないなら、PR 本文の「見つけたが直していないもの」に書く。

参考(試していない): 丸い図形(cycle の節、venn、BPMN のイベント)も、横の辺の中央でしか bbox の辺に接しない。levelSides が端を動かすと、`r - √(r² - dy²)` だけ浮くはず。

### m4(Minor)新しい分岐のうち 3 つは、テストで固定されていない

手で当てた変異と結果:

| 変異 | 結果 |
| --- | --- |
| M1 `moveFrom` から `!fromFixed` を外す | テスト 5 が落ちる |
| M2 2 つ目の分岐から `!toFixed` を外す | テスト 4 が落ちる |
| M3 `if (keepFrom \|\| fromFixed) return` を `if (keepFrom) return` にする | **通る** |
| M4 `if (toFixed) return;` を消す | **通る** |
| M5 chevron の `pointed` から切り欠きの `left` を外す | **通る** |
| M6 縦の chevron の `pointed` を `[]` にする | テスト 4 が落ちる |

M3・M4・M5 は、実際の図で起こる。次の図で、変異を当てると端が先や切り欠きの中央から動く(当てなければ動かない):

```ts
const chev = chevron([{label: '受付', id: 'c1'}, {label: '審査', sub: '一次\n二次\n三次\n四次', id: 'c2'}]); // 高さ 114.5
const g = group([box({title: '短', id: 'b'}), box({title: 'x'})], {frame: false});
// M3: c2 の先が 30.75px 上に動く
row([chev, g], {gap: 48}), connect('c2:right', 'b:left')
// M4: c2 の切り欠きの端が 30.75px 上に動く
row([g, chev], {gap: 48}), connect('b:right', 'c2:left')
// M5: 低い chevron(sub なし)で c2 の切り欠きの端が 3.5px 動く
row([g, chevron([{label: '受付', id: 'c1'}, {label: '審査', id: 'c2'}])], {gap: 48}), connect('b:right', 'c2:left')
```

この 3 つを、「固定した端は中央のまま」というテストとして足す。

### n1(nit)`pointed` は `Map<string, Rect>` の中を型なしで運ばれる

`anchors` の Map は `Rect` 型なので、`pointed` は `(r as Anchor)` の cast でしか読めない。`{x, y, w, h}` に詰め直す所(`lib/layout-placed.ts` の `rectOf`、`lib/layout-image.ts`、`lib/layout-areas.ts:55`、`lib/layout-group-row.ts:41`)を通ると、何も言われずに落ちる。今は flow 図形の anchor がそこを通らないことを確かめた(下)。でも将来、flow 図形の登録が `placedBand` に寄ると、テスト 4・5 だけが気づく。Map の型を `Rect & Pick<Anchor, 'pointed'>` にするか、`rectOf` の横に一言書いておくとよい。

## 問題がなかったこと

- **分岐の組み合わせ**(sideways / up-down × fan × fromFixed / toFixed):
  - up-down は `keepFrom` が常に真なので、動くのは `to` だけ。`to` が V の先なら何も動かない(斜めのまま)。`from` が V の先なら、箱の側の `to` が動く。
  - sideways で `from` が先のとき: `to` が動ければ動かし、動けなければ return。中央の重なりへは行かない。
  - sideways で `to` が先・切り欠きのとき: `from` が `to` の中央へ動ければ動かす(大きさの条件がある方とない方の両方)。動けなければ、重なりの中央の前で return。
  - fan で `to` が固定のとき: 2 つ目の分岐を飛ばして、`keepFrom` で return する。
  - 両端とも固定(chevron の先 → 別の chevron の切り欠き)のときは、何も動かない。
  - どの経路でも、固定した端の座標に書き込まない。`@` の端・elbow・離れた斜めの線は、今までどおり手前で return する。
- **`pointed` が届くこと**: 定義型の帯の anchor は、`lib/core.ts:292` で `ctx.register(anchor.id, anchor, …)` にそのまま渡る(作り直さない)。V の先の再現(`b:top → c2:bottom`)で確かめた。row、group(枠あり)、`scope`(`p.c2`)、`canvas: 'slide'`(拡大した配置でも V の先にとどまる)、`spotlight`、areas(横の先)の、どれでも固定した端は中央のまま。`layout-ctx` のスナップショットは Map を浅く写すので、`pointed` は残る。`via` の端は枠の辺(新しい rect)になるが、そのとき線は chevron に触れないので、落ちて正しい。
- **verify / check**: anchor を読む検査は `{x, y, w, h}` しか見ない。`pointed` を足しても結果は変わらない。斜めのまま残した線も `check --strict` を通る(V の先・横の先の 2 つの図で確かめた)。
- **最初の段の左(pentagon)**: 左の辺は `(x, y+h) → (x, y)` のまっすぐな線で、高さ全部で図形に接する。印を付けないのが正しい。`first: 'chevron'` と、行を折り返したあとの段(`i > 0`)には切り欠きがあり、印が付く。
- **横の chevron の上・下の辺**: 平らなのは `x` から `x + w - tip` まで。up-down で動くのは `to` だけで、動く量は `NEAR_VERTICAL`(12px)まで。`tip ≤ w/4` なので、中央から 12px 動いて斜めの部分に入るのは `w < 48` のときだけで、実際には起こらない。
- **変わらないもの**: golden(SVG・PPTX)が変わらないという PR 本文は、差分の範囲(chevron の固定した辺にある端だけが変わる)と合っている。typecheck・lint・schema のテストは通る。

確かめていないこと: deck(スライドごとに `renderDiagram` を通るので、同じ経路のはず)。PPTX の糊付けのテストが main でも通るか(このテストは新しいふるまいではなく、今のふるまいを固定するもの)。丸い図形の浮き(m3 の参考)。
