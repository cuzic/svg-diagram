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

上限は追記 A1 の測定で更新した。Node の暫定値を確定するには workerd で要求全体の CPU 時間を測る。

`parity.ts` は種 4711 の CRT ピンと重複しない追加 200 件について、計数器の有無で SVG・所見・PPTX のスライド計画を比較する。`--examples` は `examples/` で SVG・所見・PPTX ファイルなどの結果のハッシュを比較・出力する。同じフォントで main のソースにこのスクリプトを置き `--examples --baseline` で計数なしのハッシュを採り、実装後の `--examples` の出力と比較する。

## 追記 A1 の Node での較正

`a1-table.jsonl` は PR #562 の 47 件の入力と、その測定で b3351ee6 が描けたかどうかを収める。`found39b` はそのうち `found2 ` で始まる行と `found39b-extra.jsonl` の 1 件。デッキの最大は A1 のレビューにある 300 枚で測る。

```sh
EDGE_TOTAL_SAMPLE=Infinity node bench/edge-budget/calibrate.ts sample random > random.jsonl
EDGE_TOTAL_SAMPLE=26000000 node bench/edge-budget/calibrate.ts sample heavy > heavy.jsonl
EDGE_TOTAL_SAMPLE=26000000 node bench/edge-budget/calibrate.ts sample examples > examples.jsonl
EDGE_TOTAL_SAMPLE=26000000 node bench/edge-budget/calibrate.ts sample decks > decks.jsonl
node bench/edge-budget/summarize.ts 320 random.jsonl heavy.jsonl examples.jsonl decks.jsonl
node bench/edge-budget/calibrate.ts parity random
node bench/edge-budget/calibrate.ts parity examples
node bench/edge-budget/calibrate.ts parity heavy 3
node bench/edge-budget/calibrate.ts parity decks 3
```

`sample` は探索の上限を外し、確認点ごとにその時点のスレッド CPU 時間と加算直前の `total` を記録する。全部の上限も外す場合は `EDGE_TOTAL_SAMPLE=Infinity` を指定する。`EDGE_BUDGET_LINEAR=1` で配置・経路の 2 乗項を外した値を比較できる。`EDGE_BUDGET_CASE` に名前の正規表現を渡すと対象を絞れる。個々の要求を冷えた状態で測るには、1 件に絞って新しい Node プロセスで実行する。

`parity` は暫定の上限を両方掛け、どちらの上限にも当たらなかった要求(issues がある結果も含む)を同じテキストエンジンで計数なしの結果と比較し、差があれば終了コード 1 にする。乱数は 4 群 150 本ずつ。テキストの長短と通常幅・1920 canvas を組み合わせ、6〜30 節を 5 節ごとに 30 本ずつ生成する。デッキの終了時間は検査、アウトライン、PNG 変換、zip の終了まで取る。

## A1-7 のデッキの予備

```sh
EDGE_TOTAL_SAMPLE=Infinity node bench/edge-budget/calibrate.ts simple reserve > reserve.jsonl
node bench/edge-budget/calibrate.ts parity decks
node bench/edge-budget/calibrate.ts parity heavy
```

`simple reserve` は PR #562 の測定入力と部品カタログから重複なしで部品を取り出し、1 枚のデッキで測る。`width`・`fill` それぞれで、単独の図、2 列、3 列を試す。列では残りを本文にして計測する。`mandatory` は枚の仕上げ分を引いた簡易描画の単位。配置の試しで収まらなかった図も、その時点までに数えた量を使う。

部品ごとに `mandatory / (1000 + 80 × 節数 + 60 × 辺数 + 2 × 辺数²)` の中央値を丸めて係数にする。AND は入力元ごとに辺を数える。係数は `width` の単独と列、`fill` の単独と列の順で、列の値には 2 列と 3 列の測定を合わせる。その他の部品は表の測定値を使い、文字を大きくする描き直しができる図は 1 回分を追加する。

`parity decks` は原因ツリー、4 部品の PDPC、本文、これらを順に繰り返す混合のデッキと、下の A3 のデッキを測る。`reserveOnly` は探索の上限に届く前に予備で簡易描画になった要求。`simpleRetry` は作業量で断られたデッキを、同じ全部の上限で最初から簡易描画した結果。

## A3-2・A3-5 のデッキの比較

`parity.ts --examples` と `calibrate.ts parity decks` はどちらも `a3.jsonl` の 9 件を含む。前者は `--baseline` で図の計画にも計数器を渡さず、後者は上限に当たらなかった結果を警告や所見、PPTX も含めて比較する。計数器の報告 `work` はハッシュに入れない。

```sh
EDGE_BUDGET_CASE='^A3 ' node bench/edge-budget/calibrate.ts parity decks
node --test --test-name-pattern='0094 A3-[25]' test/edge-work-budget.test.ts
```

- `fillWidth search` は幅 500 の原因ツリー。警告のために 940 より広い側の二分法まで試す。`fillWidth reserve` は幅 940 の木で、同じ作業量の配置を 4 回行う。`future reserve` は前の枚で探索し、後の枚で幅を指定した木を描く。テストはそれぞれの入力から探索量と予備の境目を求め、上限を差し替えて確かめる。
- `areas`、`map`、`auto columns` は領域、地図、自動の列。`states hint` は外回りのヒントを出す状態遷移図。
- `phrase retry` は `wrap` を省いた原因ツリーと循環図。循環図の「申請書の内容を…」が文節では収まらず、図全体を `phrase` で描き直す。`wide flow` は原因ツリーと 1 行のフローで、940 では収まらず 1056 で描ける。

A1-7 の予備は `simple reserve` で、簡易描画に移った後の回数を使う。自動の列は 7 通りの割合で同じ幅の配置を使い回す。幅を書いた図は列でも単独の `width` の係数を使う。簡易描画では `fillWidth` と状態遷移図のヒントの配置を省くため、予備にも足さない。

## 追記 A2 の較正

`sample` では通常描画を計測し、`EDGE_TOTAL_SAMPLE` を候補値より高くして長いデッキや大きなキャンバスを含める。`simple` では簡易描画を最初から走らせ、描き終えた要求の最大の量を調べる。作業量で拒否した要求も、拒否までの時間を比較に残す。

```sh
EDGE_TOTAL_SAMPLE=350000000 node bench/edge-budget/calibrate.ts sample decks > decks.jsonl
EDGE_TOTAL_SAMPLE=350000000 node bench/edge-budget/calibrate.ts sample heavy > heavy.jsonl
node bench/edge-budget/summarize.ts 400 decks.jsonl heavy.jsonl
node bench/edge-budget/heavy-parts.ts > parts.jsonl
node bench/edge-budget/calibrate.ts profile parts.jsonl > parts-sampled.jsonl
```

`profile` は通常の探索と合計の上限を使い、`sample` と同じ確認点を記録する。`heavy-parts.ts` は部品カタログと種 19、97、211、719、2027 から入力を作る。互いに依存する項目数と spec の全体の文字数制約を適用する。固定 ID を持つ判断ラダーは 1 図に 1 部品までなので、4 部品の拒否と有効な単体・デッキを計測する。原因ツリーのデッキは 4 部品を合計 30 節にする。SVG デッキは公開入口と同じ処理で上限を共有する。A2-3 の PPTX では MCP と同じ透明 PNG を使い、既存の一覧では旧版と比較するため PNG 変換を含める。
