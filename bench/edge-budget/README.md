# ADR 0094 の作業量を測る

`found39.jsonl` は MCP の探索で得た 9 件。ADR の背景にある 5 図は、このファイルの 0、2、3、4、7 行目（0 始まり）を使う。`mcp40.jsonl` は MCP PR #40 の比較に使った入力。`stress.jsonl` は D6 用で、30 節・45 リンクの原因ツリーを 4 帯置いた canvas と、合計 30 節の原因ツリーを 3 列に置いた 5 枚のデッキを収める。3 列の枚が最初と最後に来る並びを測る。2560×1440 の canvas に鎖 3 帯（各 30 節・29 リンク）と AND を含む 1 帯（18 節・29 リンク）を置いた第 1 巡のレビュー入力は、暫定上限で遅く超える例として 3 行目（0 始まり）に置く。

`stress.jsonl` の `project` はベンチ用のレイアウト設定。`bunsetsu-soft`、`keepWords`、原因ツリーの `maxNodeW: 'auto'` を、spec の検証後に適用する。canvas では最初の原因ツリーにだけ `maxNodeW: 'auto'` を適用し、残る帯も描ける入力にした。デッキの `fill` は core の幅・列の探索を測るために使う。

```sh
# SVG_DIAGRAM_JA_FONTS に MCP と同じ NotoSansJP-Regular.otf、NotoSansJP-Bold.otf のディレクトリを指定する。
node bench/edge-budget/measure.ts found39 3
node bench/edge-budget/measure.ts mcp40 3
node bench/edge-budget/measure.ts stress 3
EDGE_BUDGET_EDGE_ONLY=1 node bench/edge-budget/measure.ts stress 3 3
node bench/edge-budget/parity.ts
node bench/edge-budget/parity.ts --examples
```

`measure.ts` の引数は入力の集まり、各条件の回数、そのあとに測る行番号（任意）。`normal` は計数した通常描画、`simple` は最初から簡易描画、`edge` は暫定上限での描画、`early` は上限 0、`late` はその入力の全作業量 W − 1。Node のプロセス CPU 時間をミリ秒で記録し、中央値と最大を出す。SVG は検査とアウトライン化、PPTX はアウトライン化、必要な PNG 変換、zip までを測る。

`EDGE_BUDGET_SAMPLE` で `edge` の上限を変えられる。`EDGE_BUDGET_EDGE_ONLY=1` はその条件だけを測る。回数に `0` を渡すと配置の比較だけ出す。MCP が使用するパッケージの `dist/lib` を `EDGE_BUDGET_MCP_LIB` に渡すと、その core での配置も同じ表に出す。

Node の暫定上限は 60,000 単位。探索入力の 1 枚デッキは 100,000 単位で最大 4.43 秒、60,000 単位で最大 3.38 秒だった。上限の確定には workerd で要求全体の CPU 時間を測る。

`parity.ts` は種 4711 の CRT ピンと重複しない追加 200 件について、計数器の有無で SVG・所見・PPTX のスライド計画を比較する。`--examples` は同じ比較を `examples/` で行う。
