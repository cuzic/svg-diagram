# ADR 0089: 明示の列の `swimlane()` に `kind`（イベント・ゲートウェイ）を混ぜて書けるようにする

- 状態: 承認（Accepted。2026-11-30 オーナーが Q1〜Q4 をすべて推奨案で回答: Q1 予算を目安まで上げる（超える入口があれば再度聞く）、Q2 `data-node` はこの ADR では付けない、Q3 R2 は作らない、Q4 ゲートウェイのタイトルは上の頂点の右）
- 日付: 2026-11-30
- 基点: `origin/main`（a4fc749e）
- 関連: ADR 0086（`bpmn()` を `swimlane()` に統合。本 ADR はその「範囲外: 明示列と `kind` の混ぜ書き（将来の ADR）」の続き）、ADR 0048（boundaries）、ADR 0051（`focus`）、ADR 0054（部品・PowerPoint の `swimlaneSpan`）、ADR 0034（`data-node`）、ADR 0071（JSON Schema）、ADR 0080（tree shaking・予算）
- 試し: ブランチ `spike/0089-swimlane-kind-explicit`（マージしない）。報告と実測値は `spikes/0089-swimlane-kind-explicit/`（`report.md`、`measurements.txt`、`probe.ts`、`probe.svg`）。判定: 成立（予算の 1 点だけオーナーの判断が要る。設計レビューで、L 字の分岐のチップが線から浮く不具合（round 1 B1）が probe に見つかり、D4-6 で直す。詳細は「作業の順」の U0）
- 範囲外: `cols: 'auto'` の図で一部の手順の列を固定すること（D10）、`dir: 'v'` の明示列、プラグイン（`svg-diagram-mcp-plugin`）の変更とデプロイ、リリース、予算の引き上げ（Q1 でオーナーに聞く）
- 例のデータはすべてこの ADR のための作り話（ADR 0086 と同程度の汎用の文言）

## 背景

**オーナーの決定（2026-11-30）: 明示の列と `kind` を同じ図に混ぜて書けるようにする。**

ADR 0086 で `swimlane()` の手順に `kind`（`'start' | 'end' | 'xor' | 'and' | 'or'`）が入ったが、使えるのは `cols: 'auto'` の図だけ。明示の列（時間の列、`col`/`row`/`span`、`phases`、`boundaries`、`labelW`、`colGap`、`connect` 帯の矢印の `chip`/`labelAt`/`bend`、`fit`、PowerPoint の `swimlaneSpan`、one-story 規則など）の図に `kind` を書くと throw する（`lib/dsl/swimlane.ts:76`、「`cols: 'auto'` を付けるか、`kind` を消す」）。

その結果、「段階（`phases`）で区切った業務フローに、開始・終了と分岐の記号を入れたい」図は、どちらかをあきらめるしかない。

## 二つの読み方

| 読み方 | 内容 | 判断 |
|---|---|---|
| R1: 明示列に `kind` | 明示の列の図で、手順が `kind` を持てる。その手順はセルの中に BPMN のイベント（円）・ゲートウェイ（ひし形と ×/+/○）として描かれ、ほかの明示列の機能はすべてそのまま動く | **本 ADR で作る** |
| R2: 自動列に列の固定 | `cols: 'auto'` の図で、一部の手順だけ `col` を書いて列を固定する | **範囲外**（D10） |

## 現状（基点で確認）

- DSL: `swimlaneOf`（`lib/dsl/swimlane.ts`）が手順を `SwimlaneStepBand`（`type: 'box'` の帯 + `lane`/`row`/`col`/`span`）にし、`flows` を `connect` 帯に変える。辺の向き（right→left、bottom↔top）を列とレーンから選び、同じ辺に複数の端が来ると `@t` で辺に沿って散らす（`:167` の `ends`）。
- 配置: `layoutSwimlane`（`lib/layout-swimlane.ts`）が各手順を `ctx.placeBoxLike` で箱として置き（`:90`）、レーンの行の高さを手順の高さの最大で決め、箱を行の中央に置く。置いた手順は `LaidOutBox` として `laidOut` に積まれ、枠（`LaidOutSwimlane`）の `span` がその数を持つ。
- 描画: 手順は box 定義（`outputDefinitions.box`）、枠は `renderSwimlane`。
- 自動図（`cols: 'auto'`）: 置いた後は `LaidOutBpmn`（`type: 'bpmn'`）で、イベント 36px・ゲートウェイ 44px（`lib/layout-swimlane-auto.ts:18`）、描画は `renderSwimlaneAuto` の `drawNode`（`lib/emit-swimlane-auto.ts:35`）。置後の hook（`emit`・`verify`・`rects`・`nameNodes`・`locations`・`selfDimming`）は `autoDefinition` にあり、swimlane 定義の `outputDefinitions.bpmn` と `FULL_DEFINITIONS.bpmn` の両方から引かれる（ADR 0086 D6）。**swimlane の帯の実装はすでにこれを束ねている。**
- 入れ子の帯の辿り方: `nestedBandsOf`（`lib/band-children.ts:20`）と `definedNestedBandsOf`（`lib/band-def.ts:243`）は明示図の `steps` を箱の帯として辿る。凡例（`legend-notation.ts`）、`located.ts`、spotlight の凡例、`attachDefinitions`（`legacy-core.ts`）、source の記録（`dsl/diagram.ts`）、`box-size-ignored` などはこれを経由する。
- PowerPoint: `swimlane` と `bpmn` の laid-out はどちらも `'image'`（`lib/pptx/bands.ts:25,28`）で、`svgShapesXml` により SVG から native の図形に起こされる。`swimlaneSpan`（`lib/pptx/swimlane-span.ts`）が枠と後続の `span` 個の帯を 1 グループにする。

## 決定

### D1: API（書く側）

```ts
swimlane(
  [{id: 'cust', label: '顧客'}, {id: 'shop', label: '店舗'}, {id: 'ware', label: '倉庫'}],
  [
    {id: 's', lane: 'cust', kind: 'start', title: '注文'},
    {id: 'chk', lane: 'shop', title: '在庫を確認'},
    {id: 'g', lane: 'shop', kind: 'xor', title: '在庫'},
    {id: 'ship', lane: 'ware', title: '発送する', body: '送り状を発行'},
    {id: 'sorry', lane: 'shop', title: '欠品を連絡', col: 4},
    {id: 'e', lane: 'cust', kind: 'end', title: '受け取り', col: 5},
  ],
  {
    phases: [{label: '受付', from: 1, to: 3}, {label: '対応', from: 4, to: 5}],
    flows: [
      {from: 's', to: 'chk'}, {from: 'chk', to: 'g'},
      {from: 'g', to: 'ship', label: 'あり'}, {from: 'g', to: 'sorry', label: 'なし'},
      {from: 'ship', to: 'e'}, {from: 'sorry', to: 'e', line: 'dashed'},
    ],
  },
  connectDefinition,
)
```

- 明示の列の図（`cols` を書かない図）の手順に `kind` を書けるようにする。`'task'`（既定）は今の箱の手順のまま。`'start' | 'end' | 'xor' | 'and' | 'or'` の手順（以下「記号の手順」）はセルの中に円・ひし形で描く。
- `kind` を持たない図の出力は 1 バイトも変えない（D9）。
- 記号の手順に使える項目は **`id`（必須）、`lane`、`kind`、`title`、`col`、`row`、`tone`、`reveal`、`until`** だけ。それ以外（`body`、`span`、`icon`/`iconTone`/`iconAt`/`iconSize`、`tag`、`note`、`stamp`、`size`、`padX`/`padY`、`dashed`、`lines`、`titleTone`/`bodyTone`…`BoxOpts` の残り全部）を書いたら throw する（「step "g" is a xor event/gateway; it takes id, lane, kind, title, col, row, tone, reveal, until only (not body)」）。理由:
  - `body`: 自動図では DSL が受け取るがイベント・ゲートウェイでは描かれない（`measureSwimlaneAutoNodes` は `label` だけ読む）。黙って捨てるより throw のほうが直しやすい。
  - `span`: 円・ひし形は列をまたいで伸びない。列の間を空けたいなら次の手順の `col` で書く。
  - `id`: 矢印の端・アンカー・部品名（`event:`/`gateway:`）に要る。
- `title` は plain string（装飾付きテキストは throw。自動図と同じ）。`tone` は `TREE_TONES`（自動図と同じ。`focus` が入れる `solid`/`accent`/`muted` を含む）。
- 流れの検査は自動図と同じものを DSL で行う: 開始イベントに入る矢印、終了イベントから出る矢印は throw（`checkSwimlaneAutoInput` と同じ文言）。ゲートウェイの出入りの本数は検査しない（自動図も検査しない）。
- `flows` の項目は今の明示図のまま（`chip`/`labelAt`/`bend`/`bendOffset`/`arrow`/`tone`/`line`、`'id:side@t'`）。`'id:side'` で辺を明示すれば D4 の自動選択より優先する。ただし記号の手順の端に `@t` を書くと円・ひし形の外に出るので、記号の手順の端の `@t` は throw する（`@0.5` は許す）。
- 型（書く側）: `SwimlaneStep.kind` はそのまま（今も型では書ける）。JSDoc の「any other kind needs `cols: 'auto'`」を直す。記号の手順の項目制限は**実行時の throw だけ**にし、型では表さない（`StepCheck` の推論を重くしない。round 1 m3）。

### D2: 帯のデータの形

| 案 | 内容 | 判断 |
|---|---|---|
| A: `SwimlaneStepBand` に `kind` | 記号の手順も `steps` の中の `type: 'box'` の帯のまま、`kind` を持つ | **採る** |
| B: 新しい入れ子の帯の型 | `type: 'swimlaneMark'` などの帯を作る | 取らない。帯の型の表・`BandDef`・ラチェット（`test/band-type-literals.test.ts`）・spec・schema に波及し、`nestedBandsOf` の読み手がみな新しい型を知る必要がある |
| C: `steps` を帯と非帯の共用体に | 記号の手順は `type` を持たない物にする | 取らない。`nestedBandsOf` が `steps` をそのまま返している所（`band-children.ts:20`、`band-def.ts:243`）に絞り込みが要り、凡例の tone の読み・source の記録・`located` から記号の手順が抜ける |

- 案 A の影響（`nestedBandsOf` / `definedNestedBandsOf` を経由する所は無変更で次のとおり振る舞う）:
  - 凡例（`legend-notation.ts`）: 記号の手順の `tone` を箱の tone として数える。自動図の node の tone の数え方と同じ結果（自動図にも記号の凡例はない）。
  - `located.ts`・source の記録（`dsl/diagram.ts`）: 手順として位置を持つ（`check` の指摘が手順の行を指す）。
  - `attachDefinitions`: box の定義が付く（データの帯に付くだけで、置後は D5 の `bpmn` の定義で描く。害はない）。
  - `box-size-ignored` など box の項目を読む検査: D1 で box の項目を throw するので、記号の手順で発火する物はない。
  - `data-node`: D7。
- `SwimlaneStepBand` に `kind?: SwimlaneStepKind` と、内部の `markLabel?`（D3 の値。DSL が流れから決める）を足す。`SwimlaneTimedBand` は変えない。
- swimlane 定義の `measure` は、記号の手順で `boxDefinition.measure` を呼ばず、`title` を `roles.body`・400 で測る（自動図の `swimlaneAutoTexts` と同じ）。
- `describe`（`describeSwimlaneFigure`）: 記号の手順も「手順: …」に入れる。`title` のない記号の手順は飛ばす（空の「、、」を出さない）。
- `revealElements`: 今のまま（記号の手順も `reveal`/`until` を持てる。置後の帯にそれを写す）。

### D3: セルの中の形（大きさ・置き場所・タイトル）

- 大きさは自動図と同じ: イベント 36px、ゲートウェイ 44px（定数は `layout-swimlane-auto.ts` から共有する。値を写さない）。列の幅・`fit: 'shrink'` で変えない。`canvas` の図では、文字と同じ倍率（`geometryScaleOf(canvas)`）で大きくする。ただし列の幅 − 8px を超えない（#531、PR #656）。
- 形の中心はセルの中央の x、行（`row`）の中央の y。箱の手順も行の中央に置かれるので、同じ行の箱と記号の間の矢印はまっすぐになる。
- タイトル（自動図と同じ `roles.body`・400・行の高さ `round(1.4 × body)`）:
  - 決める順: **DSL が先に D4 で辺を全部決め、そのあとでタイトルの側を決める**（round 1 M5）。DSL は、記号の各辺（上・下・左・右）が使われているか、各辺に最後の縦の脚が近づく矢印（別のレーン・行から左右の辺に入る矢印）があるかを知っている。結果を内部の `markLabel?: 'below' | 'above' | 'left' | 'right'` で配置に渡す（D2）。
  - イベント: 候補は **下 → 上 → 横**。下: 下辺が空いていて、下のレーン（または同じレーンの下の行）から左右の辺に入る矢印が無いとき。上: 同じ条件を上について。横: 終了イベントは右、開始イベントは左（その側には D4 で端を置かない）。下・上は中央揃えで列の幅で折り返す。横は円の横 6px から、セルの端までの幅で折り返す。U0 で、下から入る矢印の縦の脚が下のタイトルを切ることを確認済み。
  - ゲートウェイ: 既定は**ひし形の上、上の頂点の 8px 右から左揃え**（矢じりの幅 10px の半分 + 3。round 1 m6）。上の頂点に矢印の端があってもそれは x = 中心を縦に走るので当たらない。右上が使えない（上のレーンから右の頂点に入る矢印がある）ときは左上（上の頂点の 8px 左から右揃え）、それも使えないときは右下 → 左下。折り返し幅は `max(列の幅 / 2 − 8, 56)`。セルの片側に収まらないときは、セルの中に収まるまで反対側へずらす（ずらしたタイトルが上の頂点の脚に当たれば lint が報告する。round 1 m5）。自動図は空いた所を配置の後に探すが、明示図では配置の時点で connect の経路が確定していないため、DSL が知っている辺の使われ方だけで決める。
  - D2 の `markLabel` は `'above'` だけでなく上の 4 値（ゲートウェイは `'above-right' | 'above-left' | 'below-right' | 'below-left'`）を持つ。
  - 外から `connect()` / `diagram.connect()` で記号に付けた矢印は DSL から見えない。それがタイトルを切る場合は lint（「"…" is crossed by a path」）が報告するだけにする。
- 行の高さ: 記号の手順の「高さ」は `形 + 2 × (4 + 行数 × 行の高さ)`（タイトルの分を上下対称に取る）として、今の「行の高さ = その行の手順の高さの最大」に入れる。形を行の中央線に保つため（自動図の「a lone shape sits on the lane's centre line」と同じ考え方）。`row` を重ねたときも行ごとに同じ計算。
- タイトルがない記号の手順は形だけの高さ。タイトルが横（イベント）のときも形だけの高さ（行の高さはタイトルの行数 × 行の高さと形の大きい方）。

### D4: 矢印の端（connect の辺の選び方）

アンカーの矩形は**形の外接正方形**にする。connect の辺の中点（`@0.5`）は、円なら円周上、ひし形なら頂点になる。そのため DSL の辺の選び方を記号の手順の端についてだけ次のように変える（箱の手順どうしの矢印と、矢印の箱の側の端は今のまま）:

0. **1 つの辺に 1 本**（round 1 M2）: 記号の 1 つの辺（ひし形なら頂点）には、出入り合わせて 1 本の端しか置かない。割り当ての順は (i) 利用者が `'id:side'` で書いた端、(ii) 同じレーン・同じ行への分岐と、同じレーンからの入り（左右の辺）、(iii) 2 の分岐、(iv) 3 の合流、(v) 残り。空いた辺が無い端は、今の自動の辺の選び方（`bend: 'auto'`）のまま記号の辺の中点に着く（重なりは今の検査 `edge-crossings` の「重なり」が報告する）。戻りの矢印（`loop-under`）が同じ記号の下辺に 2 本目として着く場合は throw する（「記号 "g" の下辺には戻りの矢印が 1 本しか着けない。'id:side' で別の辺を書く」）。
1. **記号の側の端は散らさない**: 記号の端は `@t` で散らさない（`:167` の `ends` に入れない）。端は常に辺の中点 = 円周・頂点に着く。**同じ矢印の箱の側の端は、今の `ends` の散らしに入れる**（`ends` に入れる条件を今の `auto` と切り離し、「端ごと」に判定する。round 1 M3）。
2. **ゲートウェイの分岐**: ゲートウェイから後の列の別のレーンへ行く矢印（辺の指定なし）は、相手のレーンの側の頂点（下のレーンなら下、上なら上）から出て、相手の左辺に 1 回曲がって入る（`bend: 1`。`elbowPoints` で中間の脚が相手の y まで伸び、3 点の L 字になる）。同じレーンへの分岐は右の頂点から出る。自動図の「ゲートウェイの頂点出し」と同じ見た目。**前提**: L 字の 2 本の脚（縦: ゲートウェイの列で、ゲートウェイの行から相手の行まで。横: 相手の行で、ゲートウェイの列から相手の列の手前まで）の上に、別の手順（箱・記号）が無いこと。DSL が `placed` の `lane`/`row`/`col`/`span` から判定する。あれば頂点出しを使わず、今の自動の辺（右の頂点から、`bend: 'auto'` が箱を避ける）にする（round 1 M1）。
3. **合流**: 記号の左辺に 2 本以上が入るとき、いちばん近いレーンからの 1 本（同じレーンがあればそれ）が左辺を使い、ほかは自分のレーンの側の頂点・円周（下 / 上）に L 字（`bend: 1`、出元は右辺）で入る。遠い方を頂点に回すのは、近い方の縦の脚の外側を通り交差しないため（U0 で、逆にすると交差することを確認）。前提は 2 と同じ（L 字の脚の上に別の手順が無いこと。あれば左辺のまま）。0 の「1 つの辺に 1 本」に従い、上下それぞれ 1 本まで。
4. 利用者が `'id:side'` を書いた矢印は、辺の選び方に関わらずその辺を使う（今と同じ。0 の (i)）。記号の手順の端の `@t` は D1 のとおり `@0.5` 以外 throw。
5. 戻りの矢印（`loop-under`）は今の規則のまま。記号の下辺に着く/出る場合も中点（`@0.5`）。0 のとおり 1 本まで。
6. **3 点の elbow のラベル**（round 1 B1）: 今の connect は、ラベルを線の上に置く `placeElbowLabel` を 4 点の elbow のときだけ使い（`lib/layout-connect.ts:200`）、3 点の L 字では from と to の対角線上の `labelAt` の位置に置く（`:205-206`）ため、チップが線から浮く（U0 の probe の「あり」がそうなっていた）。connect を直す: **3 点の elbow（`bend: 0` / `1` で中間点が重なる場合）では、長い方の脚に `placeElbowLabel` と同じ規則で置く**。理由: (b) の「DSL が 4 点の elbow を使う」では、縦の脚から出て相手の左辺に横から入る形が作れない（縦始まりの elbow は最後の脚も縦になり、相手の左辺に沿って走る。`elbowPoints`、`lib/connect-geometry.ts:47-57`）。この変更は公開の `connect({bend: 0 | 1, label})` の振る舞いを変えるが、既存の例・golden に該当は無い（round 1 で `examples/*.ts` を確認。数値の `bend` は 0.15 / 0.85 だけ）。README の connect の節に 1 行書く。

### D5: 置いた後の形と描画（自動図の部品をそのまま使う）

| 案 | 内容 | 判断 |
|---|---|---|
| a: 記号 1 つを `LaidOutBpmn` 1 つとして置く | `layoutSwimlane` が記号の手順ごとに、レーンなし・node 1 つ・辺なしの `LaidOutBpmn`（`type: 'bpmn'`、矩形はセル × 行）を `laidOut` に積む。描画・検査・位置・PowerPoint は `autoDefinition`（`outputDefinitions.bpmn` と `FULL_DEFINITIONS.bpmn`）がそのまま受け持つ | **採る** |
| b: 新しい laid-out 型 | `type: 'swimlaneMark'` を作る | 取らない。`LaidOutType` の網羅（PPTX の `BAND_HANDLERS`、`verify-edge-bends.ts`、`verify-shrink.ts` ほか）と `FULL_DEFINITIONS` に波及する |
| c: 枠（`LaidOutSwimlane`）に描き込む | `renderSwimlane` が円・ひし形も描く | 取らない。枠は手順の下に描かれる層で、手順ごとの `locations`・spotlight の dim・PowerPoint の手順ごとの図形・部品名を失う |
| d: box の描画に形を足す | `LaidOutBox` に `kind` を足して box の emit が円・ひし形を描く | 取らない。box は全バンドルに入るので、全部の予算が増える。box の emit の golden への影響範囲も広い |

- 案 a の理由: 形の描画（`drawNode` の円・ひし形・×/+/○・solid の白い印）、`dim`（`selfDimming`）、部品名（`nodePart` → `event:`/`gateway:`）、検査（`swimlaneAutoProblems`: タイトルが枠からはみ出す・重なる）、`rects`（`anchorRects`）、`locations`、PowerPoint（`bpmn: 'image'` → `svgShapesXml` で native の図形）が、**1 行も足さずに**自動図と同じになる。swimlane の帯はすでに `autoDefinition` と `renderSwimlaneAuto` を束ねているので、バンドルの増分は DSL と配置の数百バイトに収まる（U0 実測: D8）。
- 置く順: 記号の手順は箱の手順と同じく、手順の順に `laidOut` に積む。枠の `span` は記号の手順も数える（PowerPoint の `swimlaneSpan` が、枠・箱・記号を 1 つのグループにまとめる。U0 で確認）。
- アンカー: 記号の手順の id は形の外接正方形で `ctx.register` する（`placeBoxLike` を通らないため。重複 id の文言は「a swimlane step takes an id that another anchor already has」）。scope は今の手順と同じ（`scopeOf(band)`）。
- 戻りの矢印の配置（`placeUnderFlows`）には形の矩形を渡す（セルではなく形に着く）。
- `fit: 'shrink'` の `narrow` は箱の手順だけを数える（記号のタイトルは対象外。自動図と同じ）。
- 描画の共有: 形の描画は `renderSwimlaneAuto` をそのまま使い、写さない。定数（36/44、行の高さ、`isGate`、`nodePart`）は `layout-swimlane-auto.ts` から import し、新しいファイルには切り出さない（swimlane の帯はすでに `layout-swimlane-auto.ts` を束ねているので予算に効かない。round 1 m3）。36/44 は今ファイル内の `const` なので `export` を足す。

### D6: 検査

- 置後の記号の帯には自動図の `bpmn` 規則（`swimlaneAutoProblems`）がそのまま効く: タイトルが帯（= セル × 行）からはみ出す、形と重なる。規則の名前は `bpmn` のまま（`accept` の設定を増やさない）。**文言は分ける**（round 1 m2）: 置いた記号の帯に内部の印 `cell: true` を付け、`swimlaneAutoProblems` はそれを見て頭を「swimlane:」に、直し方を「列を広げる（`colGap`・`labelW` を狭める、列を減らす、`fit: 'shrink'`）か、タイトルを短くする」にする。印の無い自動図の文言は 1 文字も変えない。
- contrast の検査（`boxLikeContrastProblems`）は記号の帯には効かない（自動図の node と同じ。round 1 m7）。両方に足すかは別の課題。
- 矢印が記号のタイトルを切る件は、今の SVG の lint（「"…" is crossed by a path」）が報告する（U0 で D3 の規則を入れる前に実際に出た）。新しい規則は足さない。
- 明示図の `swimlaneFindings`（レーン数・引き継ぎ・並べ替え）は今のまま。記号の手順も手順として数える。
- 開始・終了の向きの検査は DSL の throw（D1）。spec の `check()` も同じことを鏡写しにする（D8）。
- `verify-bpmn` 相当のゲートウェイの本数の検査は作らない（自動図にもない。必要になったら両方の図に同時に足す）。
- `edgeBendFindings` は記号の帯に辺がないので何もしない（今と同じ）。

### D7: focus・凡例・`data-node`・PowerPoint・説明

| 機能 | 記号の手順 |
|---|---|
| `focus` | 今の明示図の `focusSwimlane` のまま（手順の tone を `solid`/`accent`/`muted` に、矢印を accent/muted に）。記号の手順は `tone` を node の tone として描く（solid のゲートウェイは塗りと白い印。U0 で確認） |
| 凡例 | D2 のとおり tone を数える。記号（円・ひし形）の凡例項目は作らない（自動図と同じ） |
| `data-node`（`--node-ids`） | 付けない。`nameBpmnNodes` は task だけに付ける（自動図と同じ）。両方の図のイベント・ゲートウェイに付けるかは Q2 |
| spotlight（`diagram({spotlight})`） | 記号の id で引けるようにする（round 1 M4）。`autoDefinition` に `spotlight.targets`（node の id → anchor の矩形）を足す（案 b）。自動図の node も spotlight で引けるようになる（今は throw していた入力が通るだけで、既存の出力は変わらない）。案 a（置いた帯に `id`）は取らない: `anchorRects` の `holds`、`scopedRect`、重複 id の検査に波及する |
| locations | 記号ごとに 2 つの項目が出る: 置いた帯（セル × 行、`kind: 'bpmn'`）と形（`node` = 記号の id）。形の項目だけが源の行を持つ。帯の矩形はタイトルのはみ出しの検査（D6）に要るのでセルのままにする（round 1 m1。Q2 に添える） |
| PowerPoint | `bpmn: 'image'` → `svgShapesXml` で native の図形（円・ひし形・印・タイトル）。`swimlaneSpan` のグループに入る（U0 で `name="event: 注文 [s]"`、`name="gateway: 在庫 [g]"` を確認）。PPTX の handler は変えない |
| 説明（aria・PPTX の説明） | D2 の `describe` のとおり |
| reveal / until | 置後の記号の帯に写す（段階表示で手順ごとに出る） |

### D8: JSON spec / MCP の部品 `swimlane`

- 手順の `title` の必須（`lib/spec-parts/swimlane.ts:32` の `required: ['lane', 'title']`）を `['lane']` にし、`check()` で「task（`kind` なし）は `title` 必須」を鏡写しにする。記号の `title` は任意（DSL と同じ。round 1 m8）。部品の `description`（`:12`）の「a step takes `kind` … with `title` / `body`」を、明示列でも `kind` が書けることと記号の項目に合わせて直す。
- `lib/spec-parts/swimlane.ts` の `check()` で、明示列の `kind`（task 以外）を throw から許可に変え、D1 の項目制限（`id` 必須、`body`/`span`/`icon`/`tag`/`note`/`size`… は不可、`title` は文字列、`tone` は `TREE_TONES`）と、開始に入る・終了から出る矢印の検査を鏡写しにする。`flows` の明示列の項目はそのまま。
- `kind` の説明文を「A kind other than task needs cols: 'auto'」から「明示の列でも書ける（円・ひし形をセルに置く。使える項目は id/lane/kind/title/col/row/tone/reveal/until）」に直す。部品の `description` にも 1 文足す。`example` は今の 2 つのまま（明示列 + `kind` の例を足すかは U2 で文字数を見て決める）。
- `pnpm schema` で `schema/spec.schema.json` を作り直す。変更は制限を緩める方向だけで、今通る spec はすべて通る。
- ChatGPT / Copilot プラグイン（`svg-diagram-mcp-plugin`）は core を vendored で持つので、プラグイン側は今の版のまま動き続ける（新しい書き方は vendored 更新まで使えないだけ）。プラグインの変更・デプロイはこの ADR の範囲外。
- `test/spec.test.ts:401` の「explicit columns refuse kind」の期待を、許可 + 制限の期待に直す。

### D9: golden

- 既存の swimlane・自動 swimlane・bpmn（別名）の例の出力は 1 バイトも変えない。記号の手順がない図では、変えたコードはどれも通らない（DSL の分岐は `kind` が記号のときだけ、配置の分岐は `markLabel`/`kind` を持つ手順だけ）。
- U0 で `pnpm golden`（`--drift --rebuild`）を回し、205 例が「最新」、差分は `examples/icons.ts` の 1 件だけで、これは基点（main）でも同じく出る環境由来の差分（フォント）であることを確かめた。U1 では正の `golden-docker.sh` で差分 0 を示す（AGENTS.md）。
- 新しい例 `examples/swimlane-kind-explicit.ts`（U0 の `probe.ts` と同じ汎用の図: `phases`・開始・xor の 2 分岐（ラベル付き）・合流・終了）を U1 で golden に足す。**破線は使わない**（明示図の破線は凡例が無いと `legend-missing` の warn になり、`check --strict examples/*.ts` が落ちる。round 1 m4）。PPTX の golden（`examples/out/pptx-golden.json`）にも例が増えるので、U1 で `gh workflow run pptx-golden.yml --ref <branch> -f update=true` を回してコミットする。
- D4-6 の connect の変更（3 点の elbow のラベル）は、既存の例に該当が無いので既存の golden は変わらない。U1 で `golden-docker.sh` の差分 0 で確かめる。

### D10: R2（自動列で一部の列を固定）は範囲外

- 自動図の列は `layoutLayered` の層で決まり、列幅も層ごとに違う（ADR 0086 D2）。一部の手順だけ列を固定するには、層の割り当てに制約を入れる（固定した手順の前後の層を押し広げる、矛盾した固定を throw する）必要があり、配置エンジンの変更になる。
- 本 ADR の R1 で「列を自分で決めたい図」は明示列で `kind` まで書けるようになるので、R2 の需要の大部分は R1 で満たせる。
- 自動図の `col` は今のまま throw（「needs explicit columns; drop col or drop cols: 'auto'」）。文言に「列を自分で決めるなら `cols: 'auto'` を消すと `kind` もそのまま使える（ADR 0089）」を足す（U1）。
- R2 は需要が出たら別の ADR にする（Q3）。

### D11: tree shaking とバンドルの予算

- 記号の描画・検査・置後定義は swimlane の帯がすでに束ねているので、増えるのは DSL（項目検査・辺の選び方）と配置（記号の置き場所・タイトル）の分だけ。
- U0 の実測（`spikes/0089-swimlane-kind-explicit/measurements.txt`）:
  - `./browser`（`scripts/bundle-size.ts`）: 1122731 → 1126035（**+3304**）。予算 1122752 の余裕は基点で 21 バイトしかなく、超える。
  - `scripts/check-package-bundles.ts`（esbuild / Vite）: Swimlane +3402 / +4601（158738 / 208956、予算 167000 / 218000 に収まる）、Selective PPTX Swimlane +3402 / +4609（239882 / 303058、予算 256000 / 322000 に収まる）、BPMN +1474 / +1988（収まる）、spec の swimlane 部品 +3394 / +4609、`./browser`・`./spec`・`./pptx/edge` などの入口は約 +3.3 KB / +4.5 KB（それぞれの予算に収まる）。**esbuild (Node) の `.` が 1213524 → 1216830（+3306）で予算 1215000 を超える**（スクリプトはそこで止まるため、その後の Node の入口は未測定。round 1 m9）。
- U1 では spike のコードを詰めて（定数の共有・文言の短縮）増分を減らすが、`./browser` の余裕が 21 バイト、Node の `.` の余裕が 1476 バイトなので**引き上げは避けられない**。引き上げ幅は Q1。U1 の受け入れ条件: `scripts/bundle-size.ts` と `scripts/check-package-bundles.ts` が**最後まで**通る（Q1 の OK の範囲で）。

### D12: テスト方針

- 新規 `test/swimlane-kind-explicit.test.ts`:
  - (a) D1 の throw の網羅（記号の手順の不可の項目ごと、`id` なし、`title` の装飾、`tone` の範囲外、開始に入る・終了から出る矢印、記号の端の `@t`）。
  - (b) D4 の辺: 1 つの辺に 1 本（2 本目の扱い・戻りの矢印の 2 本目の throw）、間に箱がある分岐・合流は頂点を使わない、箱の側の端は散らす、L 字のチップの矩形が自分の経路の線分と交わる（connect の 3 点 elbow のラベル。`connect()` 単体のテストも）、記号の端が `@t` で散らない、ゲートウェイの別レーンの分岐が上下の頂点から出る（`bend: 1`）、合流の 2 本目が頂点に入る、`'id:side'` の明示が勝つ。
  - (c) D3/D5 の配置: 形の中心が行の中央、イベントのタイトルが下/上/横、ゲートウェイのタイトルが右上/左上/下、最小の列幅（60px）でのゲートウェイのタイトル、アンカーが形の外接正方形、枠の `span` が記号を数える。
  - (d) D7: spotlight で記号を引ける（と、記号につながる矢印の dim）、`focus` の tone、D6 の `swimlane:` の文言（自動図の文言が変わらないことも）、PPTX のグループ（`swimlaneSpan`）、`--node-ids` で記号に `data-node` がないこと、説明に記号のタイトルが入ること。
  - (e) 記号の手順がない図の出力が基点と同じ（小さな固定図のバイト一致）。
- `test/swimlane-auto.test.ts:211` の「D1: explicit columns refuse kind and dir」は、`kind` の期待を新しい振る舞いに直す（`dir` の部分はそのまま）。
- 各 PR で `pnpm test`（基点でも落ちる環境由来の 8 件を除く）、型検査、lint、`check-package-bundles`、`bundle-size` を通す。

## 決める人への質問

| # | 質問 | 推奨 |
|---|---|---|
| Q1 | 予算を上げてよいか: `./browser`（`bundle-budget.json`、今 1122752、基点で余裕 21 バイト）と、`check-package-bundles.ts` の esbuild (Node) `.`（今 1215000、余裕 1476 バイト） | **上げる。目安は `./browser` 1127168（+4416）、Node `.` esbuild 1219000（+4000）**。U0 の増分（+3304 / +3306）に 1 KB 弱の余裕。ただし U0 は Node の `.` で止まって後続の入口を測っておらず、D4-6 の connect の変更も入っていない。**U1 で全部の入口を測ってから幅を確定し、目安を超える入口があれば止めて再度聞く**。帯ごとの予算（Swimlane・BPMN・Selective PPTX Swimlane）は U0 では今のままで収まる |
| Q2 | イベント・ゲートウェイに `data-node`（`--node-ids`、VS Code 拡張のクリック → 源）を付けるか | **この ADR では付けない**（自動図と同じ）。付けるなら自動図と明示図の両方に同時に付ける別の小さな PR にする（`nameBpmnNodes` の 1 行の変更だが、自動図の `--node-ids` の出力が変わる）。それまでは locations の形の項目は `node` を持つのに SVG に `data-node` が無い、という不一致が残る（D7） |
| Q3 | R2（`cols: 'auto'` の図で一部の手順の列を固定）を作るか | **作らない（範囲外）**。R1 で列を自分で決める図は書ける。需要が出たら別の ADR |
| Q4 | ゲートウェイのタイトルの位置 | **上の頂点の右（左揃え）**（D3）。BPMN の道具では左上も多いが、明示図では左の頂点に入る矢印の縦の線が左側を走るので右が安全 |

## 作業の順

1. 本 ADR の設計レビュー（Opus、1 回。round 1 済み、`0089-opus-review-round1.md`。Blocker 1・Major 5・Minor 9 をすべて反映）→ 仮承認。再レビューは回さない。
2. **U0 スパイク**（済み。`spike/0089-swimlane-kind-explicit`、マージしない。`spikes/0089-swimlane-kind-explicit/`）: 判定は**成立**。f49853a2。最小の実装（DSL・型・配置・`measure` の 4 ファイル、+99 行）で、3 レーン・`phases` 2 つ・開始・xor の 2 分岐（ラベル付き）・合流・終了・破線の図が描けた（`probe.png`）。描画・PPTX・`focus`・部品名は追加コードなしで自動図の置後定義が受け持った（D5 案 a の裏付け）。PPTX は `event:`/`gateway:` の native 図形が `swimlaneSpan` のグループに入った。途中で 3 点見つかり D3・D4 に反映した: 終了イベントの下のタイトルを下から入る矢印が切った（→ タイトルを上へ）、合流の 2 本が左辺で重なった（→ 2 本目は頂点へ）、近い方を頂点に回すと交差した（→ 遠い方を回す）。golden は `pnpm golden` で既存 205 例が最新（差分は基点でも出る `examples/icons.ts` のみ）。`pnpm test` は基点 8 件失敗（環境）→ 10 件で、増えた 2 件は旧い throw を期待するテスト（設計どおり直す）と `./browser` の予算超過（Q1）。バンドルは D11。
3. **U1 PR**（connect の 3 点 elbow のラベル）: D4-6 だけ。`lib/layout-connect.ts` の小さな変更と `connect()` 単体のテスト、README の connect の節に 1 行。既存の golden の差分 0。U2 と独立で先に merge できる（予算の増分も小さいので U2 の測定の基準に入れる）。
4. **U2 PR**（DSL・配置・例）: D1〜D7、D9〜D12。`SwimlaneStepBand.kind`/`markLabel`、DSL の項目検査と辺の選び方（D4-0〜5）、`layoutSwimlane` の記号の配置（`LaidOutBpmn` を積む、`cell: true`）、`autoDefinition` の `spotlight.targets`（D7）と `swimlane:` の文言（D6）、`measure`/`describe`、自動図の `col` の throw の文言（D10）、新しい例と golden（`golden-docker.sh` 差分 0、`pptx-golden.yml`）、テスト、予算（Q1 の OK の範囲で。全部の入口を測る）。
5. **U3 PR**（spec・文書）: D8、`schema/spec.schema.json`、README のスイムレーンの節、`skills/svg-diagram/` の swimlane の説明、`examples/out` の再生成。
6. 各 PR で Opus のレビューを回し、Blocker / Major がなくなったら merge する。PR ブランチは `origin/main` を merge して更新し、rebase + force-push はしない。実装は Sonnet の subagent が行う。

## 注意

- 公開リポジトリなので、ADR・PR・コミットにはユーザーの実際の図の文言を書かない。例は汎用の文言にする。
- リリース（npm publish / GitHub release）はしない。プラグインのデプロイもしない。予算の引き上げはオーナーの OK（Q1）が出てから。
