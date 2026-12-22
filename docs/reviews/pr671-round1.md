# PR #671 レビュー(Opus, round 1)

対象: feat/state-outer-route @ 874a1a4f(ADR 0123 `route: 'outer'` / `states-outer-hint`)。レビューは差分と ADR だけを渡した、新しい Opus のエージェントによる。

## 結論

converged: no(Blocker 0 / Major 2 / minor 2 / nit 2)

- `route` を書かない図は前と同じに描かれる。確かめ方は 3 つ。
  - `states-layout-pins` の 50 枚は、`origin/main` の木にテストと fixture を写して流しても、このブランチで流しても一致した。
  - `check --drift --rebuild --svg-dir examples/out examples/*.ts` は、228 個のソースすべてが「最新」だった(`icons.ts` だけ違うが、main でも同じ)。
  - コードも読んだ。`outer` が無ければ `faces` / `route` / `keep` は undefined で、`outerGaps(…, undefined)` は前と同じ `[l1 − 1, l2]`。レーンの位置は `stepAfter` / `roomAfter` / `extraGap` が無いと前の式と同じ値。`addLabel` の `outside()` は `lane` が無ければ false。
- `causeTree` などほかの部品も `layered-route.ts` を共有するが、`route` / `keep` / `faces` を渡さないので通る道は変わらない。`discussionMap` は `flavor: 'flowchart'` なのでヒントも出ない。

## Major

### M1: 同じ層の間で横の辺から曲がる端の順を、自分の状態の中心からレーンまでの距離で決めている
- 場所: `lib/layered-route.ts`(`faceTurns` の `farOf` と並べ替え)
- D3.2 は「外のレーンへ行く端ほど、出入りする状態の近くで曲がる」(段の順)。実装の `far` は `|lane − 自分の箱の中心|` なので、同じ層に縦に並ぶ 2 つの箱から出る端では、箱の位置の差がレーンの段の差より効き、ADR と逆の順になる。
- 再現: 状態 s・p・q・x・y・z。p と q が同じ層に縦に並ぶ(p が上)。p にラベル付きの自己ループ。p→z(外のレーン)と q→y(内のレーン)に `route: 'outer'`、`dir: 'right'`、`width: 1300`。p→z × q→y の交差が 2。ADR の順なら 0。
- 直し方: `far` をレーンの段の順(低い側は `-lane`、高い側は `lane`)にする。回帰テストを足す。

### M2: ひし形から出る外側の矢印が、中の矢印の `vertexDrops` と同じ頂点から出る(D3.5 違反)
- 場所: `lib/layered-route.ts`(丸い箱の 1 本を無条件に頂点に付ける)、`lib/states.ts`(外側の矢印を `vertexDrops` から外すだけ)
- D3.5 は「中の矢印がすでにその頂点から出ているときは、頂点を中の矢印に残し、外側の矢印は横の辺の形にする」。
- 再現: s→d(ひし形)、d→y「はい」、d→n「いいえ」、y→e、n→e に d→e「直行」`route: 'outer'`(`dir: 'right'`)。d→y と d→e が上の頂点 (379,83) を共有する。`crossingsOf` は 0 なので検査に出ない。
- 直し方: その面の頂点を中の矢印が使うかを `faceEnds` に渡し、使うなら面に付けない(横の辺の形)。テストを足す。

## minor

### m1: ADR のテスト計画のうち効く項目が欠けている
横の辺の形の 2 本の尾が同じ層の間で曲がる図(M1 を拾えた)、ひし形と `vertexDrops`(M2)、両端とも出せない 2 層の矢印が折れ 4、`returns: 'outer'` だけなら `'low'` / `'near'` が選ばれる図に `route` を足すと戻りが高い側に固定、U2 の「`dir` を省略した図で試しが向きを替えない」「候補の無い図で試さない」の assert、変異 2 件(PR 本文に書くだけでもよい)。

### m2: 横の辺から出る外側の端が、同じ箱からレーンの側へ向かう中の矢印と 2 回交わる
ADR D2 は「横の辺から出る端の縦の線は…ほかの矢印とは交わりうる」と認めているので違反ではない。直すなら別の PR、直さないなら README に一言。

## nit

- n1: 自己ループの曲がる縦の線の余地で層の間を広げるのが、横の辺の端が無い帯にも効く(`lib/states.ts` の `loopTurn`)。試した図では `widest` の方が大きく差は出なかった。
- n2: 承認の札(`approval`)の道は、`flowchart()` が `route` を止めるので今は届かない。害は無い。

## 確かめたが問題の無かったこと

同じ 2 状態の間の重複遷移(ラベルは遷移の番号で対応)、INIT、隣の層への前向きの `outer`、`density: 'compact'`、`dir: 'down'` の自己ループと左右のレーン、円の状態の自己ループと `outer`、`route: 'inline'` だけの帯、1 つの面に多数の端(36px の辺に 4 本など。6px 以上内側)、`sideOf` と `layeredAttempt` 末尾の早期 return、`outerEdge` の一本化、spec・DSL の入口の検査、`FlowEdge` の `Omit`、`arrowDiagram` の `hint: false`。

確かめていないこと: PPTX の golden(CI 任せ)、`fold` と `outer` の組み合わせ(試した図で折り返しが起きなかった)。

## 指摘 → 修正

| 指摘 | 直し方 |
|---|---|
| M1 | `faceTurns` の並べ替えの鍵を、レーンの段の順(低い側は `-lane`、高い側は `lane`)にした。再現の図を回帰テストにした(直す前の lib で落ちることを確かめた) |
| M2 | `Faces.taken` を足した。答えが 2〜3 本(`vertexDrops` が角から出しうる)のひし形では、外側の矢印を外の辺に付けず横の辺の形にする。中の矢印が実際に角へ動くかは配置の後でないと分からないので、`vertexDrops` が動かしうる条件で判定する(動かさなかった図でも横の辺になる。安全側)。両向き(出る・入る)のテストを足した(直す前の lib で落ちる) |
| m1 | M1・M2 のテストを足した。変異 2 件は PR 本文に書いた。残り(2 層で両端とも出せない図の折れ 4、`low` / `near` が選ばれる図での固定、`dir` 省略の試しの向き、候補の無い図)は足していない |
| m2 | README の `route` の節に、横の辺の端が隣の層の間でほかの矢印と交わりうることを書いた |
| n1・n2 | 直さない(差が出る図が無い・届かない道) |
