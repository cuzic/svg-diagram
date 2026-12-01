# ADR 0089 Opus レビュー round 1

- 対象: `docs/adr/0089-swimlane-kind-on-explicit-columns.md`（基点 `origin/main` a4fc749e、初版 e001252b）。試しは `spike/0089-swimlane-kind-explicit`（f49853a2）。
- 判定: 変更を求める（Blocker 1・Major 5・Minor 9）。反映した後は round 2 を回さず、U1 で判断する（設計レビューは 1 回まで）。
- 確かめたこと:
  - `git diff a4fc749e -- lib` を読み、下の各指摘の `ファイル:行` を基点とスパイクのコードで確かめた。
  - `probe.svg` の座標と `probe.png` を見比べた。
  - 既存の例に、ラベル付きで 3 点になる elbow（`bend: 0` / `1`）は無い（`examples/*.ts` を grep した。数値の `bend` は 0.15 / 0.85 だけ）。

D5 案 a（記号 1 つを `LaidOutBpmn` 1 つにする）は、描画・PPTX・`focus`・部品名については成り立つ。穴は二つある。一つは D4 の経路の決め方で、connect の既存の仕組み（ラベルの置き方、`bend: 'auto'` の障害物よけ、`@t` の散らし）を迂回している。もう一つは、`id` を持たない placed 帯が、id で引く経路（spotlight）から抜けていること。

## 指摘

| ID | 重さ | 指摘 | 根拠 | 提案 |
|---|---|---|---|---|
| B1 | Blocker | D4-2/D4-3 の L 字（`bend: 1`）は点が 3 つになる。connect はラベルを 4 点の elbow のときだけ線の上に置く。そうでなければ from と to の対角線上の `labelAt`（0.4）の位置に置くため、チップが線から浮く。スパイクの probe 自体がそうなっている: 経路は `M534,250 L534,334 L625,334`、チップ「あり」は `x=548..592, y=272..296` で、縦線にも横線にも乗っていない。レーンの境界 y=288 もまたぐ。検査では出ないので golden に黙って入る | `lib/layout-connect.ts:200`、`:205-206`、`lib/connect-geometry.ts:51-52,57`、spike `lib/dsl/swimlane.ts:158,184`、`spikes/.../probe.svg:60-62` | (a) connect に「3 点の elbow では長い方の脚に `placeElbowLabel` と同じ規則で置く」を足す、または (b) DSL が 4 点の elbow を使う。どちらかを決める。D12 (b) に「チップの矩形が自分の経路の線分と交わる」テスト |
| M1 | Major | `bend: 1` 固定で `resolveConnect` の `bend: 'auto'`（箱を避ける曲げ位置を 5 案から選ぶ）が効かない。D4-2 の縦の脚・横の脚、D4-3 の横の脚が間の箱を突き抜けうる。逃げ道は `'id:side'` だけ | `lib/layout-connect.ts:178-190`、spike `lib/dsl/swimlane.ts:154-158,180-185` | 経路上に別の手順がある列・レーンでは頂点出し/頂点入りを使わず今の自動の辺の選び方に戻す。DSL は `placed` の `lane`/`col`/`row` から判定できる |
| M2 | Major | 1 つの頂点・辺に複数の端が来る場合が未定: (1) 同じ向きの分岐 2 本以上、(2) D4-2 の分岐と D4-3 の合流が同じ頂点を取る、(3) 戻りの矢印 2 本が同じ記号の下辺 `@0.5` に着く | spike `lib/dsl/swimlane.ts:154-158,176-185,206-207` | 「記号の 1 つの頂点・辺は出入り合わせて 1 本まで」。2 本目以降の扱いと順序（分岐を先に）を決める。戻りの矢印の 2 本目も決める |
| M3 | Major | D4-2/D4-3 の矢印は `auto = false` になり、**箱の側の端も** `ends` の散らしから外れる。相手の箱の左辺の別の矢印と最後の脚が重なる | spike `lib/dsl/swimlane.ts:158,184,206` | 散らさないのは記号の側の端だけ。箱の側は今の `ends` に入れる（条件を `auto` と切り離す） |
| M4 | Major | `diagram({spotlight: '<記号の id>'})` が「spotlight の ID が見つかりません」で throw する。placed の `LaidOutBpmn` は `id` を持たず、`autoDefinition` に `spotlight.targets` が無い。D7 に spotlight の行が無い | `lib/emit-spotlight.ts:39-47,52-62`、`lib/bands/swimlane.ts:41-61`、spike `lib/layout-swimlane.ts:162` | (a) 置いた帯に `id`、または (b) `autoDefinition` に `spotlight.targets`。決めてテストを足す |
| M5 | Major | D3 のイベントのタイトル位置と D4-3 の頂点入りが衝突する（上下の両方の頂点が使われると、タイトルはどちらでも切られる）。D3 は上から入る矢印を見ていない。著者がタイトル位置を指定する手段もない | spike `lib/dsl/swimlane.ts:218-223,180-185`、ADR D1 | 上下の両方に端があるイベントは左右の空いた側にタイトル、または D4-3 はタイトルの反対側の頂点だけを使う。外から付けた connect は lint 任せと書く |
| m1 | Minor | 置いた帯の矩形（セル × 行）と anchor（形）が違い、locations が記号ごとに 2 つの part を出す。形の part は `node` を持つが SVG に `data-node` が無い | `lib/locations-map.ts:84-99`、`lib/emit-node-ids.ts:39-44` | D7 に locations の振る舞いを書く。Q2 に添える |
| m2 | Minor | 記号の検査の文言が `bpmn:` で始まり、直し方が明示図に合わない。D6 は U1 に送っている | `lib/verify-swimlane-auto.ts:12` | ADR で決める。置いた帯に印を付けて文言だけ分ける |
| m3 | Minor | 型の制限（D1）、`lib/swimlane-marks.ts` への切り出し（D5）、文言（D6）が U1 送り | ADR D1・D5・D6 | 1 案に決める。型は実行時の throw だけ。定数だけ import |
| m4 | Minor | 新しい例が probe と同じなら破線で `legend-missing` が出て `check --strict` が落ちる。PPTX golden に例が増えることも無い | report.md、AGENTS.md | D9 で決める。U1 に `pptx-golden.yml` の起動 |
| m5 | Minor | ゲートウェイのタイトルの折り返し幅 `colW/2 − 6` は最小列幅 60px で 24px | spike `lib/layout-swimlane.ts:101`、`lib/rules.ts:50` | 狭い列の振る舞いを決め、テストを足す |
| m6 | Minor | 上の頂点に入る矢印の矢じり（幅 10px）が `cx + 5` から始まるタイトルに触れる | spike `lib/layout-swimlane.ts`、`probe.svg:7` | `cx + 8` 以上、または左上へ |
| m7 | Minor | 置いた記号の帯は `contrast` の検査を通らない | `lib/bands/box.ts:60`、`lib/bands/swimlane.ts:55-60` | 「自動図と同じく contrast の検査なし」と明記 |
| m8 | Minor | spec の `steps` は `['lane', 'title']` が必須で、DSL（タイトルなしの記号を許す）と食い違う。`description` も古い | `lib/spec-parts/swimlane.ts:12,32` | D8 で決める |
| m9 | Minor | D11 の計測は Node の `.` で止まり、後続の入口は未測定。Q1 の値はそれを含まない | `measurements.txt`、`scripts/check-package-bundles.ts:1058` | Q1 を「U1 で全部測ってから確定」に。U1 の受け入れ条件に「`check-package-bundles` が最後まで通る」 |

## そのままでよい点（確かめた）

- byte-identical（D9）: 記号の無い図では、変えた分岐はどれも通らない。
- PPTX の `swimlaneSpan`: `frame.span = stepsPlaced.length` で記号も数え、合っている。`verify-edge-bends.ts:16` と `verify-shrink.ts:9` は記号の帯では何もしない。
- `focus`: `focusSwimlane` が足すのは `tone` だけで、記号の項目検査を通る。
- R2 を範囲外にすること（D10）: 妥当。

## 反映（ADR の改訂、round 2 は回さない）

| ID | 反映先 |
|---|---|
| B1 | D4-6: connect の 3 点の elbow のラベルを長い方の脚に置く（案 a）。公開の `connect` の振る舞いの変更として README・D9 に書く。既存の golden に該当なし |
| M1 | D4-2/D4-3 の前提条件（経路の列・レーンに別の手順が無いときだけ）。そうでなければ今の自動の辺 |
| M2 | D4-0: 記号の頂点・辺は出入り合わせて 1 本まで。割り当ての順序。戻りの矢印の 2 本目は throw |
| M3 | D4-1: 散らさないのは記号の側の端だけ |
| M4 | D7: `autoDefinition` に `spotlight.targets`（案 b） |
| M5 | D3: 辺を先に決め、タイトルは空いた側（下 → 上 → 横）。D4-3 はタイトルの側の頂点を取らない |
| m1 | D7 の locations の行 |
| m2 | D6: 置いた帯に `cell: true`、文言を `swimlane:` と明示図の直し方に |
| m3 | D1（実行時のみ）、D5（定数だけ import、切り出さない）、D6 |
| m4 | D9: 新しい例は破線なし。U1 で `pptx-golden.yml` を起動 |
| m5 | D3: 折り返し幅は `max(colW/2 − 8, 56)`、セルに収まるよう左へずらす |
| m6 | D3: `cx + 8` |
| m7 | D6 に明記 |
| m8 | D8: spec の記号の `title` は任意、task は必須のまま |
| m9 | Q1・D11・U1 の受け入れ条件 |
