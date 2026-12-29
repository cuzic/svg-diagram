# レビュー: PR #762(fix/chevron-connect-gap)round 2

対象: d16004bb(round 1 の m1 m2 n1 n2 の直し)。比べた相手は origin/main(15fcc34b)と round 1 の e6e7456c。`git archive` で展開した場所と worktree で、同じマシン・同じフォントで描いて比べた。

## 結果

| 重さ | 数 |
| --- | --- |
| Blocker | 0 |
| Major | 0 |
| Minor | 0 |
| nit | 2 |

## round 1 の指摘の確かめ

| 指摘 | 確かめたこと | 結果 |
| --- | --- | --- |
| m1(areas の `s#2`) | areas `['a b']` の group の中の steps から `s#2:right → b:left`(「照らし合わせる結果を渡す」) | 経路 36px、問題 2 件 → 196px、clean。直った |
| m2(グラフの点で広がる) | quadrant の `pkg:bottom → b:top` | 経路 145px(main と同じ)。直った |
| n1(テスト) | 足したテストに上向き・areas・quadrant がある。変異: `refOf` を `parseRef` に戻すと `areas s#2` で落ち、`mainLine` を外すと `chevron` で落ちる | 直った |
| n2(ADR) | 0069 の状態の行に 2026-12-29 の追補がある | 直った(文言は nit2) |

## 指摘

### nit1 areas の中の group の steps では、main で clean だった図が少し動く

```ts
diagram({theme: 'blue', width: 900}).add(
  areas(['a', 'b'], {a: group([steps([{title: '受付'}, {title: '審査'}], {id: 's'})]), b: box({title: 'x'})}),
  connect('s#2:bottom', 'b:top', {label: '既存の顧客'}));
```

main: 経路 215px、clean。d16004bb: 224px、clean。areas の `down` は `rowGap` だけと比べるので、group の内側にある段も area の辺にあるものとして広げる。group の中の box でも同じことが前からあり(安全側)、m1 の直しで steps もその扱いにそろっただけ。直さなくてよい。ADR の追補の「段は帯の辺に接するので」は、group や areas に入れた場合には成り立たない、と知っておけば足りる。

### nit2 ADR の追補の文言は、実際の振る舞いより狭い

追補は「steps・`row({arrows})` の段を番号で指す `s#2`」と書いている。でも `refOf` は id のあるどの row の `r#n` / `r#a-b` でも `#` を外す。`registerRowSlots`(`lib/layout-row.ts`)が、矢印の無い row や `cols` の row にも、行の高さいっぱいの anchor を作るからだ。これは正しい振る舞いで、直る範囲もそのぶん広い。

```ts
diagram({theme: 'blue', width: 900}).add(
  row([box({title: 'A'}), box({title: 'B\n二行目\n三行目'}), box({title: 'C'})], {id: 'r'}),
  row([box({title: '下', id: 'b1', col: 2})], {cols: 3}),
  connect('r#1:bottom', 'b1:top', {label: '既存の顧客'}));
```

main: `overlaps its own end "A"`(52px or more)で問題 2 件。d16004bb: clean。追補を「id のある row の段を番号で指す `r#2`(steps・`row({arrows})` を含む)」くらいに直すと正確になる。直さなくても害は無い。

## 問題がなかったこと

- **`r#2` は行の id に当たる(矢印の無い row も)**: `r#n` の anchor は行の上端から行の高さいっぱい(`registerRowSlots`)なので、行の id として扱うのは正確。`r#1-3` と上の nit2 の例で確かめた。
- **mainLine に絞って失われるもの**: `mainLine` を持つのは chevron と `row`(`arrows: 'between'`。steps を含む)だけ。round 1 の def.ids で広がっていた cycle・emblem・funnel・value-chain・concentric・venn・gantt・tree・グラフなどは広がらなくなる。でも main でも広がらなかったので、main からの後退は無い。funnel の上下の端の段のように帯の辺に接するものもあるが、中ほどの段は接しないので、入れるなら帯ごとに判断が要る。この PR の範囲外でよい。row の mainLine の names は子の id で、`childrenOf` でもう入っているので重複しても害は無い。
- **chevron を折り返す(`perRow`)場合**: 2 行目の段 `c5:bottom → b1:top` は、main の問題 2 件(16px)から 56px の clean になった。1 行目の段 `c2:bottom` は経路が 2 行目の段を通るので、main でも `path overlaps "c5"` で止まる図。この PR では 40px 広がるが、止まることは変わらない(安全側)。
- **golden**: d16004bb で例 242 本を描いた。main と違うのは `mainline-branches.svg` だけで、round 1 の e6e7456c の出力とはすべてバイト単位で同じ。コミット済みの golden(ea1d7df8)はそのまま使える。
- **テスト・型・lint**: `connect-label-gap`・`areas`・`branch-fan-gap`・`chevron-*`・`steps-*`・`band-type-literals` の 107 件が通る。`tsc -p .` と、変更した 3 ファイルへの `biome lint` が通る。この worktree では `pnpm typecheck` / `pnpm lint` が pnpm の依存の確かめで止まるので、`tsc` と `biome` を直に呼んだ。全テストは回していない。
- **slides.md の文**(「chevron の段の `id` や steps の `s#2` への線でも」)は、stack でも areas でも成り立つ。
