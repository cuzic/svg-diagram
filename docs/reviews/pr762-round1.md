# レビュー: fix/chevron-connect-gap(e6e7456c)round 1

対象: `lib/layout-connect-gaps.ts`(`idsIn` に `BandDef.ids` を足す、`refOf` で端の `#n` を外す)、`examples/mainline-branches.ts`(`gap: 48` を外す)、`skills/svg-diagram/references/slides.md`、`test/connect-label-gap.test.ts`。

試し方: `git archive` で e6e7456c と origin/main(15fcc34b)を作業用の場所に展開し、main の checkout の `node_modules` をつないで、同じマシン・同じフォントで比べた。

## 結果

| 重さ | 数 |
| --- | --- |
| Blocker | 0 |
| Major | 0 |
| Minor | 2 |
| nit | 2 |

## 指摘

### m1(Minor)areas の前処理(`areasLabelGaps`)は `#n` を外さない。`s#2` の線は row/stack では広がるが areas では広がらない

`idsIn` は areas に渡るので、chevron の段の id は areas でも効くようになった。でも `lib/layout-areas-gaps.ts` の `areasLabelGaps` は端を `parseRef` でそのまま読むので、`s#2` は `s` に当たらない。同じ図でも置き場所(row か areas か)で結果が変わる。

再現(横の線。row では直り、areas では直らない):

```ts
const L = '照らし合わせる結果を渡す';
// areas: 直らない
diagram({theme: 'blue', width: 900}).add(
  areas(['a b'], {a: group([steps([{title: '受付'}, {title: '審査'}], {id: 's'})]), b: box({title: 'x'})}, {gap: 16}),
  connect('s#2:right', 'b:left', {label: L}));
// row: 直る
diagram({theme: 'blue', width: 900}).add(
  row([group([steps([{title: '受付'}, {title: '審査'}], {id: 's'})]), box({title: 'x', id: 'b'})], {gap: 16}),
  connect('s#2:right', 'b:left', {label: L}));
```

| 図 | main | e6e7456c |
| --- | --- | --- |
| areas + `s#2:right` | 経路 36px、`overlaps its own end "審査"`(180px or more) | 同じ(直らない) |
| areas + `s:right`(参考) | 経路 196px、clean | 同じ |
| row + `s#2:right` | 経路 36px、同じ問題 | 経路 196px、clean |
| row + chevron `c2:right` | 経路 36px、同じ問題 | 経路 196px、clean |
| areas(上下)+ chevron `c2:bottom` | `overlaps its own end "c2"`(52px or more) | clean(def.ids で直る) |

直し方: `refOf` を `AreaGapContext` で渡す(`idsIn` と同じ扱い)か、`parseRef` に `#` を外す版を `connect-geometry.ts` に置いて両方から使う。areas の 1 例をテストに足す。slides.md の「steps の `s#2` への線でも」は、今のままでは areas の中では当てはまらない。

### m2(Minor)`BandDef.ids` を全部入れたので、帯の内側にある部品(グラフの点・quadrant の項目・tree の節…)の端でも「帯の端にある」とみなして広げる。main で clean に描けていた図が動く

`ids` の hook を持つ帯は chevron・cycle・emblem 以外にも、`chartIds` を使う 20 種近く、quadrant・tree・classes・cause・discussion・gantt・venn・screens などがある。`verticalGaps` は端を帯の辺にあるとみなして `stackGap` だけと比べるので、帯の中ほどにある点から下の帯への線では、経路が十分長くても間を広げる。コードのコメントにある「A gap the checks already pass ... stays as it is: a figure that draws clean does not move」に反する。

再現:

```ts
diagram({theme: 'blue', width: 940}).add(
  quadrant.preset('bcg', {sizeTitle: '売上高', sizeUnit: '億円', items: [{id: 'pkg', label: 'パッケージ', at: [0.5, 0.25], size: 300}]}),
  box({title: '下の箱', id: 'b'}),
  connect('pkg:bottom', 'b:top', {label: '既存の顧客'}));
```

main: 経路 145px、問題 0(clean)。e6e7456c: 経路 189px、問題 0。間が 44px 広がる。

`examples/*.ts` 242 本では、こういう図が無いので golden は変わらない(下の「問題がなかったこと」)。広がるのは安全側で、検査も通る。ただ意図した範囲(chevron・steps のように段が帯の上下の辺に接する帯)より広い。直し方の案: 広げる対象を、段が帯の辺に接する帯に絞る(BandDef に印を足すか、`flowItemIds` の帯だけにする)。または、このままにするならコメントの「動かない」を直し、ADR 0069 D1 に「部品の端も帯の端とみなす(安全側)」と書く。どちらにするかは owner が決める。

### n1(nit)テストは下向きの線だけを見ている

足したテストは `c2:bottom → b1:top` と `s#2:bottom → b1:top` だけ。上向き(`s#2:top → b1:bottom`、mainline-branches の上の枝の形)と、m1 の areas の例が無い。上向きは手元で試して直っていた(main: 経路 15px で問題 2 件。e6e7456c: 59px で clean)。1 行ずつ足すとよい。変異は当てて確かめた: `refOf` で `#` を外さないようにすると `steps s#2` で落ち、def.ids を外すと `chevron` で落ちる。どちらも main では落ちる。

### n2(nit)ADR 0069 の状態の行に追補が無い

D1 の対象が広がった(帯の部品の id、`row#n` / `row#a-b` の端)。0069 の状態の行には 2026-12-20 の `branch()` の追補があるので、同じ形で 1 文足すとよい(AGENTS.md「公開の振る舞いを変えたら … 該当 ADR の状態の行を直す」)。

## 問題がなかったこと

- **golden**: 例 242 本を main と e6e7456c で描いて SVG をバイト単位で比べた。違うのは `mainline-branches.svg` だけ(900x370 → 900x357。`gap: 48` を外して自動の間になった分)。`lint-svg --strict` の結果(`image-labels` の低コントラスト、`inventory-component-spec` の覆い)は両方で同じで、この変更とは関係ない。golden は後続のコミット ea1d7df8 で直してある。
- **`#` を外すことの誤一致**: `#` の入る id は、row の段の番号の anchor(`id#n`、`id#a-b`。`lib/layout-row.ts`・`lib/dsl/row-options.ts`・`lib/loop-back-source.ts`)と、bubble の内部の `#i`(anchor に出る前に消す)だけ。利用者の書く id に `#` は入らない(`lib/strict.ts` の `IdOf` も同じ規則)。外した後の `r` は、その段を持つ row の id なので、その row を含む帯に当たるのは正しい。`r#1-3:bottom` も試して直った(main: 問題 2 件、e6e7456c: clean)。
- **row の `gapNeeded`**: 子の `idsIn` に当てる端も `refOf` を通すので、`s#2:right` が入れ子の steps を含む子に当たる(上の表)。`s#1:right` のように間の段を越える端でも広げるが、広げるだけなので害は無い。
- **fans**: `refOf` に替えたが、`isBox(a, q.from)` が `box` の id としか比べないので、`#` を外しても振る舞いは変わらない。
- **id の重複**: id は図の中で一意(重複は検査で止まる)なので、def.ids を足しても別の帯の id と取り違えることはない。
- **関連のテスト**: `connect-label-gap`・`areas`・`branch-fan-gap`・`chevron-*`・`steps-*` の 127 件が通る。全テストは回していない。
- **slides.md の文**: stack の隣り合う帯(本線と枝の書き方の形)については正しい。m1 の areas の場合だけ当てはまらない。
