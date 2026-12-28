# ADR 0146: 本線と枝分かれ（表の多いデッキを図に替える形）

- 状態: 決定（オーナー決定 2026-12-28: 案 A。G3 の直し（`levelSides` を上下の線に広げる）も入れる）。U1 実装済み（#742）。U2 実装済み（上下は直線で両端の x の違いが 12px 以内のときだけ。elbow・離れた斜めの線・扇は形を保つ）。U3 実装済み（`examples/mainline-branches.ts` と `references/slides.md` の「表を図に替える」。`accept` なしで `check --strict` が通る）。案 A の段階はすべて終わった
- 日付: 2026-12-28
- 基点: `origin/main`（635341e4）
- レビュー: Opus 1 回目(`docs/reviews/pr741-round1.md`。Blocker 1・Major 2)、2 回目(`docs/reviews/pr741-round2.md`。Blocker 0・Major 0、収束)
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

`steps` の本線（5 段、2 段目から 2 段の枝が出て 4 段目へ戻る）でも同じ形で描け、検査は警告だけで通った（枝が 1 本のとき。
上と下に枝を付けると G2 の警告が出る）。

この書き方は `.ts` でしか書けない。JSON spec（MCP の `render_diagram`・JSON のデッキ）には `row` / `box` / `connect` / `spacer` の
部品が無い（`schema/spec.schema.json`）。CLI の JSON のデッキでは、`"figure": "x.ts"` で `.ts` の図を置ける（PR #740）が、MCP のデッキには置けない。

### 足りないところ

- **G1: 列の番号を手で合わせる。** 枝の箱の `col` と `row` の `cols` を、本線の段の数と位置に手で合わせる。本線に段を
  1 つ足すと、すべての `col` と `cols` を直す。書き間違えても検査は気づかない（枝が別の段の下に出るだけ）。
- **G2: 本線が「つながっていない」と言われる。** `graph-disconnected` は `connect()` の線だけを辺に数える
  （`lib/verify-connection-graph.ts`）。`chevron` の段どうしも、`steps` の段の間の矢印も `connect` ではないので、上と下に
  別々の枝を付けると「かたまりが 2 つ」の警告が出る（`check --strict` では落ちる）。本線は 1 本につながっているので誤った警告。
  今は `diagram({accept: {'graph-disconnected': '理由'}})` で許容するしかない。
- **G3: ほぼ垂直の線で、ラベルが線に乗る。** `chevron` の段は矢じりの分だけ重なって並ぶので、`row({cols})` の列の中心と
  列によっては 2px ほどずれる。ラベルを線の横に出すのは両端の x が丸めて同じときだけ（`lib/connect-geometry.ts`）なので、
  2px 違うと斜めの線の扱いになり、ラベル（「却下」）が線に乗る。端をそろえる `levelSides`（`lib/layout-connect.ts`）は
  横向きの線しか直さない。幅や位置の違う箱を上下につなぐ線なら、本線と枝に限らず起きる。
- **G4: 枝の段の数が、戻る先までの段の数に縛られる。** 枝の箱は本線の列の幅に並ぶので、2 段目から 3 段目に戻る枝に
  3 つの箱を並べることはできない（列を `span` で分けるか、本線を伸ばすしかない）。
- **G5: `.ts` でしか書けない**（上の段落）。MCP や JSON spec で図を書く人には届かない。

あわせて見つかった既存の不具合（この ADR の外）: `tree` の帯ノードに `from` で付ける子を素の節（`band` の無い節）にすると、
内部エラーで落ちる（`lib/layout-tree.ts`）。ガイドで勧める形なので、別の issue にする。

## 選択肢

### 案 A: 新しい部品は作らず、例とガイドを足す（G2・G3 は直す）

- `examples/mainline-branches.ts`（上の書き方）と、`skills/svg-diagram/references/slides.md` に新しい節「表を図に替える」を足し、
  表の形 → 部品の対応（上の表）を書く。
- G2: `steps` の段の間と `chevron` の隣り合う段を、`graph-disconnected` / `graph-orphan-node` では「つながっている」とみなす
  （`loopBack` の線をグラフの辺から外したのと同じ場所の、逆向きの直し）。
- G3: `levelSides` を上下の線にも広げ、両端の箱の幅が重なっていれば重なりの中で x をそろえて垂直にする（どの部品にも効く）。
  `steps` の段の間に札（`approvals`）があると列がずれるので、例はそれを使わない。
- G1・G4・G5 は残る（書き手が列を合わせる。`.ts` で書く）。
- 費用: 小さい。G2・G3 は検査と線の経路の直しで、ほかの図の SVG が変わることがある（golden の見直し）。

### 案 B: `steps` / `chevron` に `branches` を足す（`loopBack` と同じ置き方）

```ts
steps(items, {branches: [
  {from: 2, to: 4, side: 'below', label: '不備', items: [{title: '差し戻し'}, {title: '再提出'}]},
  {from: 3, side: 'above', label: '却下', items: [{title: '中止の連絡'}]},   // to なし = 戻らない
]})
```

- 部品が列の位置・線の経路・枝の箱の破線を決める（G1・G3 が消える）。`from` / `to` は段の番号（`chevron` は項目の `id` も。
  `steps` の項目には今 `id` が無い）。`loopBack` と同じく、半端に重なる 2 本の枝は止める。
- G4: 枝の箱は本線の列ではなく、`from` から `to` の幅に均等に並べる（入らなければ止まって、`to` を延ばすよう書く）。
- G5: `loopBack` と同じく JSON spec の `steps` / `chevron` 部品の項目に足せるので、MCP・JSON のデッキでも描ける。
- G2 は案 A と同じ直しが要る。
- 費用: 中くらい。配置・`connect` の経路・JSON spec の部品・PowerPoint の図形（今の箱と線の書き出しで足りる見込み。未確認）・
  検査の対象・README と例。

### 案 C: 本線と並ぶ線路の新しい部品（`mainline()`、路線図や git のグラフの形）

- 本線と並行する枝の線路を何本も持ち、枝が分かれて合流する。枝の上に別の枝も出せる。
- 費用: 大きい。表の多いデッキの直し方として要るのは、多くは 1 段の枝（例外・差し戻し）なので、今は見合わない。

## 推奨

依頼元のデッキは CLI のデッキに `.ts` の図を `"figure": "x.ts"` で置いている（PR #740）ので、**案 A を先に**（例とガイド、G2・G3 の直し）。
MCP や JSON spec でも描けることが要る（G5）か、枝の多い図をいくつも書いて G1 が手間になったら、案 B に進む。案 C は今はしない。

## オーナーに決めてもらうこと

1. 案 A / B / C のどれで進めるか（または今は何もしない）。
2. MCP・JSON spec でも描けることが要るか（要るなら案 B）。
3. 案 A なら、G3 の直し（`levelSides` を上下の線に広げる。ほかの図の golden が変わりうる）まで入れるか、例とガイドと G2 だけにするか。

## 決定（オーナー 2026-12-28）

- **案 A** で進める。新しい部品は作らない。
- 段階: U1 = `steps` / `chevron` の段の間を `graph-disconnected` / `graph-orphan-node` でつながっているとみなす（G2）。
  U2 = `levelSides` を上下の線に広げる（G3。golden の見直しを含む）。U3 = `examples/mainline-branches.ts` と
  `skills/svg-diagram/references/slides.md` の「表を図に替える」節（U1・U2 の後で、`accept` なしに `--strict` で通る例にする）。
- 案 B（`branches`）は、MCP・JSON spec で描くことが要るか、列合わせが手間になったら改めて決める。
