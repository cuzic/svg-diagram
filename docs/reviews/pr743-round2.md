# PR #743 レビュー round 2（ADR 0146 U2: `levelSides` を上下の線に広げる）

対象: `fix/level-vertical-lines`（3c6fb9c9）、差分 `02f40f8b..HEAD`。
読んだもの: `lib/layout-connect.ts`（`NEAR_VERTICAL` と `levelSides` の新しい条件）、`lib/flow-chevron.ts`（段の外接矩形と `tip`）、
`test/connect-level-vertical.test.ts`、README 441 行、`skills/svg-diagram/references/freeform.md:94`、ADR 0146 の状態の行。

確かめたこと:

- golden は `git diff origin/main..HEAD -- examples/` が空。round 1 で変わった 4 図と `pptx-golden.json` は main と同じに戻った。
- `node --test test/connect-level-vertical.test.ts test/connect-via-group.test.ts`: 17 通過・0 失敗。
- round 1 の指摘への対応:
  - M1: elbow は上下ではそろえないので解消。
  - M2: `column-grid` は main と同じ。
  - M3: ずれの大きい移動が無くなった。残りは下の m1・n1。
  - m1: 離れた扇はそのまま。ずれの小さい扇は下の m2。
  - round 1 の m2（ガイド）: `freeform.md:94` に一文が入った。
  - n1・n2: 手を付けていない。指示どおり残りとして扱う。
- 一時 `.ts`（終わってから消した）で次を試した。
  - 8 段の横の chevron の段から 12 列の row の 1 列の箱へ引いた場合: ずれ 16px の線が段の平らな上辺の中で垂直になり、ラベルは線の横に出た。
  - 全幅の箱から 3 つの箱へ `connect` を 3 本引き、真ん中の箱を左右対称にした場合: 根元は 1 点のまま。

条件 `!sideways && (band.route !== 'straight' || |from.x - to.x| > NEAR_VERTICAL)` は、横の線（`sideways`）には効かないので、
横の線の挙動は main と同じ。`@`・`via`・`plumb` の扱いも round 1 から変わらない。

## Blocker

なし。

## Major

なし。

## Minor

### m1. 段の多い横の chevron では、24px の移動が段の平らな辺を越えて先端の斜辺にかかる

- 場所: `lib/layout-connect.ts:38`（`NEAR_VERTICAL = 24`）、`lib/flow-chevron.ts:77`（`tip = Math.min(TIP_MAX, cellW / 4)`）・`:95`（アンカーは先端まで含む外接矩形）。
- 起きること: 段の外接矩形の中心から、平らな上辺・下辺の右端までは `cellW / 2 - tip`。`cellW` が 96px 未満になると、この距離が 24px より短くなる。
  - 計算の例: 幅 900 の図に 10 段並べると `cellW` ≈ 82、`tip` ≈ 20.5 で、平らな辺は中心から右へ約 20.5px まで。
  - 移動の上限: `LEVEL_CLEAR` の範囲（中心 ±29px）と `NEAR_VERTICAL` の小さいほうで、24px まで動きうる。
  - 結果: 約 3.5px 斜辺にかかり、その x では図形の辺が外接矩形から約 5px 内側にあるので、線の端が約 5px 浮く。
  - コミットのコメント「well inside a chevron step's flat edge」が成り立つのは、900px の図ならおよそ 9 段までになる。
  - 確かめ方: 9 段・10 段は計算だけ。8 段（`cellW` 82、平らな辺は中心から +30px）は試して問題なかった。
- 直し（どれか）:
  - (a) 段の端を動かす量を `cellW / 2 - tip` 以下に抑える。ただし `levelSides` には形の情報が無い。
  - (b) `NEAR_VERTICAL` を 12px 程度に下げる。ADR の動機は 2px のずれで、試した 16px も 12px を超える。
  - (c) 残りとして、`NEAR_VERTICAL` の doc コメントに「段が `cellW` 96px 未満なら斜辺にかかりうる」と書く。

  動機の場面には (b) でも足りるので、(b) か (c) を勧める。

### m2. 左右対称でない row への `connect` の扇では、根元が 2 点に割れる

- 場所: `lib/layout-connect.ts:62-63`（`moveFrom`）。テストは `test/connect-level-vertical.test.ts:27-29` で、左右対称の場合だけを見ている。
- 起きること: 全幅の箱 `p` から `row([a(flex 1.12), b, c])` へ `connect('p:bottom', …)` を 3 本引く。
  - 真ん中の `b` の中心が `p` の中心から 16px ずれ、24px 以内なので、`b` への線だけ始点が `p` の下辺で 450 から 466 へ動く。
  - 根元が 450 と 466 の 2 点に分かれる（`M450,73 L168,120`・`M466,73 L466,120`・`M450,73 L748,120`）。
  - `flex`・`width`・`cols` の違う row や、行の箱の数が偶数で隣の箱がたまたま近い場合に起きる。
  - 同じことが、複数の線が 1 つの箱へ集まるときの矢じりの側にも起きうる。
- 直し（どれか）:
  - (a) 上下の線では `branch()` と同じく元の端を動かさない。具体的には `moveFrom` と `within(to[k], fromRect)` の 2 か所の条件を `band.fan || !sideways` に読み替える。
    ADR の場面（`c3:top` → `u:bottom`、2px）は到着側が動くだけなので、テスト 1 本目はそのまま通るはず。
  - (b) 残りとして受け入れ、README・ガイドの「`connect` を同じ元から何本も書かない（`branch()` を使う）」で足りるとする。

  (a) は 1 行の変更なので (a) を勧める。いずれにしても、左右非対称の扇のテストを 1 本足す。

## Nit

### n1. 縦の chevron の V 字の下辺では、24px 中心から外れると約 2px 浮く

- 場所: 縦の chevron の下辺は、外接矩形の下端から左右へ `tip` = 16px 上がる（`lib/flow-chevron.ts:90`）。
- 起きること: 幅 360 なら 24px 外れて約 2.1px、`width` を書いて 200 にすると約 3.8px 浮く。線の太さ（2px）程度なので、残りとして受け入れてよい。
  m1 で (b) を選べば半分になる。

### n2. round 1 の n1・n2 は未対応（指示どおり残り）

- PowerPoint の糊付けを固定するテストと、chevron 以外の形（菱形・円）の例は、まだ無い。
  菱形や円のノードでも外接矩形の中で 24px 動けば同種の隙間はありうるが、ずれが小さい直線に限られたので影響は小さい。

## 判定

**Approve（条件付き）。** round 1 の Major 3 件は解消した。golden も main と同じに戻り、テストは変異で落ちることが確かめられている。
新しく見つけたのは Minor 2 件だけ:

- m1: 段の多い chevron で端が斜辺にかかる。`NEAR_VERTICAL` を下げるか、コメントに書く。
- m2: 左右非対称な `connect` の扇で根元が割れる。上下では元の端を動かさない 1 行の変更を勧める。

どちらもマージを止めるほどではなく、直すか残りとして ADR・コメントに書けば収束でよい。
