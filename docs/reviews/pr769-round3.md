# PR #769 レビュー round 3

対象: `fix/round-anchor-ends`(a42d65bf)。round 2 の指摘(m1 m2)への対応を確かめた。

## 結果

- 重大 0、中 0、軽微 0
- round 2 の m1・m2 は解消
- `tsc -p .` は通る
- `test/connect-level-vertical.test.ts` と `test/emblem.test.ts` は 40 件すべて通る
- 変更した 2 ファイルの `biome lint` は問題なし

## 指摘

なし。

## 問題がなかったこと

- **m1(pill のテスト)**: pill に `sub: '一\n二\n三'` を足して、隣の箱より高くした。
  `lib/emblem-shapes.ts` の pill の `...ROUND` を外すと、`round node` のテストが `emblem pill` で落ちる(`fail 1`)。
  これで、印を付けたどの場所も、外せばテストが落ちる。
- **m2(コメント)**: 「about 2px off a circle of these sizes (r ≈ 39)」になった。
  12px 動いたときのずれ(dx²/2r)を計算すると、cycle の節(r ≈ 38.8)で 1.9px、emblem の円(r = 48)で 1.5px になり、コメントと合う。
- 描画のコードは変わっていない。変わったのはコメントとテストだけなので、golden は round 2 のままでよい。
