# PR #768 レビュー round 1(行の段の名前への糊付け)

対象: `fix/pptx-column-glue`(94458436, e1472fd4)、比較は origin/main の一時 worktree。

## 結果

| 区分 | 件数 |
| --- | --- |
| Blocker | 0 |
| Major | 1 |
| Minor | 1 |
| nit | 2 |

## 指摘

### M1(Major): id の無い `steps()` の段の間の矢印は、まだ糊付けされない

PR 本文は「steps の段の間の矢印」が糊付けされない問題を直したとするが、直るのは `steps(..., {id})` のときだけ。
`rowGlue` は `n.c.id ?? slotOf(n.c)` の名前で `ctx.glue` を引き、`slotOf` は `band.id` が無いと `undefined` を返す。
steps の箱には id が無いので、行に id が無ければ名前が引けず、矢印は今までどおり糊付けされない。
例の多く(`examples/approval-steps.ts` など)は steps に id を付けておらず、golden でも approval-steps は変わっていない。

再現:

```ts
steps([{title: 'A'}, {title: 'B'}, {title: 'C'}])          // 矢印 2 本: free, free
steps([{title: 'A'}, {title: 'B'}, {title: 'C'}], {id: 's'}) // 矢印 2 本: glued, glued
```

CLI: `node bin/svg-diagram.js pptx examples/approval-steps.ts --out-dir DIR` → slide1.xml の `<p:cxnSp>` 4 本、`stCxn` 0。

直し方の案: 行の自身の矢印は名前を経由せず、`rowPptx` の中で子 → 図形 id の対応(`boxPptxIn` が採った id)を持って引く。
段の名前の登録(`s#2` への connect)は今のまま `band.id` があるときだけでよい。
変異 M3(下記)で `band.id &&` を外しても PR のテストが通るのも、この場合をテストが見ていないため。id の無い steps の矢印が糊付けされるテストを足す。

### m1(Minor): 段より細い箱(`fit: 'content'`)に、段の左右から出る線を、箱の左右の辺に糊付けしてしまう

`cols` の行で `fit: 'content'` の箱は段の真ん中に段より細く置かれる。`r#1-3:right` の線は SVG では段の右端から出るが、
PR はこの線を箱の右の接続点(idx 3)に糊付けする。線の端と接続点が離れているので、LibreOffice では開いたとき、
PowerPoint では箱を動かしたときに、線の端が箱の辺まで飛ぶ(slide-core.ts の `via` の注記と同じ種類の問題)。

再現(`check --strict` は通る):

```ts
row([box({title: 'A', col: 1, span: 3, fit: 'content'}), box({title: 'Z', id: 'z', col: 5})], {cols: 6, id: 'r'}),
connect('r#1-3:right', 'z:left'),
```

PPTX: 箱 A は `off x=1981200 ext cx=495300`(右端 2476500 EMU)、線は `off x=4229100` から始まり `<a:stCxn id="3" idx="3"/>`。
差は 1752600 EMU(184px)。side を書かない `connect('r#1-3', 'z')` では、線の始点(段の中心 232,46.5)に近い **左** の接続点(idx 1)に糊付けされ、右へ向かう線が箱の左辺に付く。

直し方の案: 箱が段の矩形と同じ(幅も x も一致)ときだけ段の名前で登録する。または `rowGlue` と同じく、線の端が箱の輪郭から 2px 以内のときだけ糊付けする。
上下(`:top` `:bottom`)は箱の中心と段の中心が 4px の格子で 2px 以内に揃うので実害はない。

### n1(nit): reveal で一部の子が隠れる場合のテストが無い

`slotOf` は `band.children.indexOf(c)` で、隠れた子も数えるので正しい(stage 1 で reveal:2 の A を隠しても `r#2` → B、`r#3` → C を確認した)。
ただし `shown.indexOf(c)` に変えても PR のテストは通る(変異 M1)。stage を指定したテストを 1 つ足すとよい。

### n2(nit): `boxPptx` の別名

`boxPptx = (b, ctx) => boxPptxIn(b, ctx)` は、帯のアダプタとして 3 番目の引数(index)を slot と取り違えないための口で、理由は PR 本文にあるがコードに無い。1 行のコメントがあると、後で `boxPptx = boxPptxIn` にまとめられる事故を防げる。

## 当てた変異(`test/pptx-row-slot-glue.test.ts`)

| 変異 | 結果 |
| --- | --- |
| M1: `band.children.indexOf(c)` → `shown.indexOf(c)` | **通る**(n1) |
| M2: span を無視して `s.col` だけ | 落ちる |
| M3: `band.id &&` を外す | **通る**(M1 の場合を見ていない) |
| M4: rowGlue で `?? slotOf(n.c)` を外す | 落ちる |
| M5: colSlots の代わりに n 番目(`i + 1`) | 落ちる |
| M6: `register(ctx, slot, ...)` を外す | 3 件とも落ちる |

## 問題がなかったこと

- 名前の付け方: `cols` の行(`col`・`span` 指定、自動の並び、`cols: 12` の等分、`cols: [..]` の配列)は DSL が `span` を子に書き込み、`colSlots` が `rowChildGeometry` と同じ規則で列を決めるので、layout-row.ts の `registerRowSlots` の名前と一致する。`col` を 3 から始め後続を自動にした行でも `r#4` → B、`r#5-6` → C を確認。空いた列は登録されず糊付けされない。
- `cols` の無い行: DSL が子の `span` / `col` を拒むので、`colSlots` は n 番目になり、layout の `placed[i]` の名前と一致する。approval のある steps(隙間が広がる)も `s#2` → 2 番目の箱。
- id の無い行: 段の名前は登録しない(layout も登録しない)。
- group の中の行(`cols` あり・なし)も糊付けされる。areas は行を直接持てない(group 経由)。
- grid の行は layout が段の名前を登録しないので対象外。行は scope を持たず、行の id も子の box id も裸の名前で layout と PPTX が一致する。
- 段の名前と本物の id の衝突は layout が `duplicate anchor id "r#1"` で止めるので、PPTX で上書きは起きない。
- 絵になる行(ADR 0096 D2)は `boxPptxIn` を呼ぶ前に返るので、名前を登録しない(id と同じ扱い)。
- 箱の高さ: 行の箱は全部行の高さに伸ばされる(`c.h = rowHeight`、steps の番号を上に出す場合も)。tag の箱も上下の端は段と一致。
- 子が自分の id を持つ場合、id と段の名前は同じ図形を指す。
- デッキ: `renumberShapes` は `stCxn` / `endCxn` の id を正規表現でまとめてずらすので、増えた糊付けも追従する。
- golden: 5 件(steps、column-grid、bracket-callout、approval-steps-loop、steps-loop-back)を main とこの PR で書き出し、`<p:cNvCxnSpPr>` の中の糊付けを取り除くと slide1.xml が一致した。糊付けの数は 0→8、9→10、0→6、0→10、2→14。
- `pnpm typecheck`・`pnpm lint`・`node --test test/pptx*.test.ts` は通る。
