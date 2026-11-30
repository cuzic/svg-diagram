# ADR 0089 U0 スパイクの報告（マージしない）

基点: `origin/main`（a4fc749e）。ブランチ: `spike/0089-swimlane-kind-explicit`。

## 作った物（最小）

- `lib/dsl/swimlane.ts`: 明示列の `kind` の throw を、記号の手順の項目制限（id/lane/kind/title/col/row/tone/reveal/until）に置き換え。記号の手順は box の加工（`richBoxFields` など）を通さず `type: 'box'` + `kind` のまま `steps` に入れる。辺の選び方: 記号の端は `@t` で散らさない、ゲートウェイの別レーンへの分岐は上下の頂点から `bend: 1`（L 字）、合流は近いレーンが左辺・遠いレーンが頂点、イベントのタイトルは下から入る矢印があれば上（`markLabel: 'above'`）。
- `lib/types/sequence-table-swimlane.ts`: `SwimlaneStepBand` に `kind?` と `markLabel?`。
- `lib/layout-swimlane.ts`: 記号の手順は `placeBoxLike` を通さず、高さ = 形 + 上下対称のタイトル分で行の高さに入れ、行の中央に形を置き、**レーンなし・node 1 つの `LaidOutBpmn`** を `laidOut` に積む。アンカーは形の外接正方形を `ctx.register`。
- `lib/bands/swimlane.ts`: `measure` で記号の `title` を body・400 で測る。
- 描画・検査・PPTX・位置は **1 行も足していない**（`outputDefinitions.bpmn` = 自動図の `autoDefinition` がそのまま描く）。

## 結果

- `probe.ts`（3 レーン、`phases` 2 つ、開始・xor（「あり」「なし」の 2 分岐）・合流・終了、破線 1 本）が描けた: `probe.svg` / `probe.png`。`check` は凡例の warn（`legend-missing`、明示図の破線で基点でも出る種類）のみ。`focus: 'g'` でも描けた（`probe-focus.png`。solid のひし形に白い ×、ほかは muted）。
- 途中で見つかった点（ADR に反映済み）:
  1. 終了イベントのタイトル（円の下）を、下のレーンから入る矢印の縦の線が切った（lint「"受け取り" is crossed by a path」）→ D3: 下から入る矢印があればタイトルを上へ。
  2. 2 本の矢印が終了イベントの左辺に入り、縦の線が重なった → D4-3: 合流の 2 本目は頂点へ。
  3. 合流で「近い方」を頂点に回すと交差した（`edge-crossings`）→ 遠い方を頂点へ回すと交差 0。
- PPTX: `name="event: 注文 [s]"`、`name="gateway: 在庫 [g]"` が `swimlane` のグループ（`swimlaneSpan`）の中に native の図形として出た（画像ではない）。
- golden: `pnpm golden` で既存 205 例が最新。差分は `examples/icons.ts` のみで基点でも同じ（環境のフォント）。
- `pnpm test`: 基点 8 件失敗（環境）→ スパイク 10 件。増えた 2 件は (a) 旧い throw を期待する `D1: explicit columns refuse kind and dir`（設計どおり）、(b) `./browser` の予算超過。
- バンドル: `measurements.txt`。`./browser` +3304（予算の余裕 21 バイト → 超過）、`check-package-bundles` の esbuild (Node) `.` が +3306 で予算 1215000 を超過（そこで止まるため後続の Node 入口は未測定）。帯の予算（Swimlane・BPMN・Selective PPTX Swimlane）は収まる。

## 判定

**成立。** 自動図の置後定義を「記号 1 つ = `LaidOutBpmn` 1 つ」で再利用する案は、描画・PPTX・focus・部品名まで追加コードなしで動いた。残る判断は予算の引き上げ（ADR Q1）だけ。

## やっていないこと（U1 で）

throw の網羅・`@t` の throw・開始に入る/終了から出る矢印の throw、`describe` の空タイトル、spec 部品、型レベルの制限、テスト、定数の共有の整理。
