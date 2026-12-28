# ADR 0146: 本線と枝分かれ（表の多いデッキを図に替える形）

- 状態: 提案（オーナーの決定待ち。実装しない）
- 日付: 2026-12-28
- 基点: `origin/main`（635341e4）
- 関連: ADR 0095 D33（`deck-table-heavy`）、ADR 0145（PowerPoint の画像の帯のラベル）、PR #740（要点の図と表の全体）、
  `steps()` / `chevron()` の `loopBack`、`row({cols})` と `box({col})`、`connect()`、`mindmap({layout: 'timeline'})`、
  `tree` の帯ノードと `from`（`examples/tree-band-funnel.ts`）、ルール `graph-disconnected`

## 背景

表の多いデッキの直し方の 4 つ目（A: 警告 → C1: PowerPoint の画像の帯の文字 → B: 要点の図と表の全体 → **C の残り**）。
「本線と枝分かれ」のような新しい形で、表のスライドを図に替えたい、という依頼。新しい形を作るかは、ADR を先に書いて
オーナーが決める。

表が図にならずに残る理由の 1 つは、「本線の手順」と「そこから外れる例外の手順（差し戻し・中止・追加の作業）」を
1 枚に描く形が見つからず、手順を行、例外を列にした表にしてしまうことにある。

### 既存の部品でどこまで描けるか（試した結果）

| 表の形 | 既存の部品 | 足りるか |
|---|---|---|
| 段階 × その段階の作業（各段からリストがぶら下がる） | `mindmap({layout: 'timeline'})`、`tree` の帯ノード（`band: chevron(...)`）と `from` | 足りる（`examples/mindmap-timeline.ts`、`examples/tree-band-funnel.ts`） |
| 本線の途中から前へ戻る | `steps` / `chevron` の `loopBack` | 足りる（`examples/steps-loop-back.ts`） |
| 判断で分かれる流れ | `flowchart`、`swimlane` の `cols: 'auto'` | 足りる。ただし本線が 1 本に見えにくい |
| **本線の途中から枝が出て、別の段の手順を経て後ろの段へ戻る（または戻らずに終わる）** | `steps` / `chevron` ＋ `row({cols: 本線の段の数})` の `box({col})` ＋ `connect()` | 描ける。ただし下の G1〜G4 |

試した書き方（本線 6 段、2 段目から下へ 3 段の枝が出て 5 段目に戻る、3 段目から上へ戻らない枝）:

```ts
diagram({theme: 'blue', width: 900}).add(
  row([box({title: '中止の連絡', id: 'u1', col: 3, dashed: true})], {cols: 6}),
  spacer(30),
  chevron([{label: '受付', id: 'c1'}, {label: '審査', id: 'c2'}, {label: '承認', id: 'c3'},
           {label: '契約', id: 'c4'}, {label: '準備', id: 'c5'}, {label: '開始', id: 'c6'}]),
  spacer(40),
  row([box({title: '差し戻し', id: 'b1', col: 2, dashed: true}), box({title: '修正', id: 'b2', col: 3, dashed: true}),
       box({title: '再提出', id: 'b3', col: 4, dashed: true})], {cols: 6}),
  connect('c3:top', 'u1:bottom', {label: '却下'}),
  connect('c2:bottom', 'b1:top', {label: '不備'}),
  connect('b1:right', 'b2:left'), connect('b2:right', 'b3:left'),
  connect('b3:top', 'c5:bottom', {route: 'elbow'}),
);
```

`steps` の本線（5 段、2 段目から 2 段の枝が出て 4 段目へ戻る）でも同じ形で描け、検査は警告だけで通った。

### 足りないところ

- **G1: 列の番号を手で合わせる。** 枝の箱の `col` と `row` の `cols` を、本線の段の数と位置に手で合わせる。本線に段を
  1 つ足すと、すべての `col` と `cols` を直す。書き間違えても検査は気づかない（枝が別の段の下に出るだけ）。
- **G2: `chevron` の本線が「つながっていない」と言われる。** `chevron` の段どうしは矢印（`connect`）ではないので、上と下に
  別々の枝を付けると `graph-disconnected`（かたまりが 2 つ）の警告が出る。本線は 1 本につながっているので誤った警告。
  `steps` の矢印は数えられるので出ない。
- **G3: `row` の列と `chevron` の段の位置が少しずれる。** `chevron` の段は矢じりの分だけ重なって並ぶので、`row({cols})` の列の
  中心と 2px ほどずれ、上下の線がわずかに斜めになる。斜めの線ではラベル（「却下」）が線にかかり、検査はそれを見逃した。
- **G4: 枝の段の数が、戻る先までの段の数に縛られる。** 枝の箱は本線の列の幅に並ぶので、2 段目から 3 段目に戻る枝に
  3 つの箱を並べることはできない（列を `span` で分けるか、本線を伸ばすしかない）。

## 選択肢

### 案 A: 新しい部品は作らず、例とガイドを足す（G2・G3 は直す）

- `examples/mainline-branches.ts`（上の書き方）と、`skills/svg-diagram/references/slides.md` の「表を図に替える」節に、
  表の形 → 部品の対応（上の表）を書く。
- G2: `chevron` の隣り合う段を、`graph-disconnected` / `graph-orphan-node` では「つながっている」とみなす
  （`loopBack` の線をグラフの辺から外したのと同じ場所の、逆向きの直し）。
- G3: `row({cols})` の列の中心を `chevron` の段の中心に合わせる手段（たとえば `row({cols, alignTo: 'chevron の id'})`）を足すか、
  ガイドで `steps` を本線に勧める（`steps` は `row` と同じ列で並ぶのでずれない）。
- G1・G4 は残る（書き手が列を合わせる）。
- 費用: 小さい。PowerPoint・JSON spec・検査は、今ある部品のままで効く。

### 案 B: `steps` / `chevron` に `branches` を足す（`loopBack` と同じ置き方）

```ts
steps(items, {branches: [
  {from: 2, to: 4, side: 'below', label: '不備', items: [{title: '差し戻し'}, {title: '再提出'}]},
  {from: 3, side: 'above', label: '却下', items: [{title: '中止の連絡'}]},   // to なし = 戻らない
]})
```

- 部品が列の位置・線の経路・枝の箱の破線を決める（G1・G3 が消える）。本線の段を足しても `from` / `to` は段の番号か `id` なので
  ずれにくい。`loopBack` と同じく、半端に重なる 2 本の枝は止める。
- G4: 枝の箱は本線の列ではなく、`from` から `to` の幅に均等に並べる（入らなければ止まって、`to` を延ばすよう書く）。
- G2 は案 A と同じ直しが要る（`chevron` の場合）。
- 費用: 中くらい。配置・`connect` の経路・JSON spec の部品・PowerPoint の図形（今の箱と線の書き出しで足りる見込み）・
  検査の対象・README と例。

### 案 C: 本線と並ぶ線路の新しい部品（`mainline()`、路線図や git のグラフの形）

- 本線と並行する枝の線路を何本も持ち、枝が分かれて合流する。枝の上に別の枝も出せる。
- 費用: 大きい。表の多いデッキの直し方として要るのは、多くは 1 段の枝（例外・差し戻し）なので、今は見合わない。

## 推奨

**案 A を先に**（例とガイド、G2 の誤った警告の直し、本線は `steps` を勧めて G3 を避ける）。依頼元のデッキで枝の多い図を
いくつも書くことになり、G1（列を手で合わせる）が実際に手間になったら、案 B に進む。案 C は今はしない。

## オーナーに決めてもらうこと

1. 案 A / B / C のどれで進めるか（または今は何もしない）。
2. 案 A なら、G3 の直し（`row` の列を `chevron` に合わせる手段）を作るか、ガイドで `steps` を勧めるだけにするか。
