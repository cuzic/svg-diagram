# コンサル系のチャート
（svg-diagram の入口は `../SKILL.md`）


データを渡すと、軸・目盛り・配置・ラベルの避け方は自動。数字は必ず書く（入らない部分は `<desc>` に残る）。書き方の全部は README の「コンサル系のチャート」。

| 図 | 部品 | 書くもの |
|---|---|---|
| ウォーターフォール | `waterfall(steps, {unit})` | `{label, value}`（先頭が開始、あとは ± の差）、`{label, kind: 'subtotal'｜'total'}`（累計）。符号つきの値・コネクタは自動。`dir: 'h'` は横向き |
| レーダー | `radar(axes, series, {max, values})` | 3〜12 軸、1〜4 系列 `{label, values}`。線の種類と印の形で見分ける |
| ヒートマップ / コホート表 | `heatmap(rows, cols, values, {unit, corner})` | 数字の表。`null` は空欄。濃淡は段階で、凡例つき |
| 折れ線・戦略キャンバス・バーンダウン | `lines(series, {x, y, target, annotate})` / `strategyCanvas(factors, series)` / `burndown({total, days, actual})` / `burnup({scope, days, done})` | 系列名は線の右端。`ideal: true` が計画線。`stack: true` で積み上げ、`stack: 'percent'` で100%積み上げ |
| 積み上げ・100%・マリメッコ | `stackedBars(columns, {percent})` / `mekko(columns)` | `{label, parts: [{label, value}]}`。マリメッコは幅が合計、高さが構成比 |
| ツリーマップ | `treemap(tree)` | 葉 `{label, value}`、グループ `{label, children}` |
| サンキー | `sankey(nodes, links)` | ノード（文字列か `{id, label}`）と `{from, to, value}`。層・並び・太さは自動。`values: false` でノードとリボンの数字を出さない（形だけ見せる）（リボンの数字も止まる。値は図に題名があるとき `<desc>` に入る。題名がないと警告） |
| フォレストプロット | `forest(rows, {scale, ref, valueHeader, axisLabel, favours})` | `{label, estimate, low, high, weight?, id?}`・`{heading}`・`{…, summary: true}`（統合のひし形）。既定は対数目盛・基準 1。差は `scale: 'linear', ref: 0`。区間が `domain` を出ると矢じりで切る。spec は `type: 'forest'`（`rows`）。点推定や基準の線が要るなら `rangeBars` でなくこれ |
| トルネード | `tornado(items, {base})` | `{label, low, high}`（その入力が低い・高いときの結果）。幅の大きい順 |
| 回帰・残差 | `regplot({x, y, group}, {order, stats, lowess})` / `residplot({x, y})` | 生の値。直線（`order: 2` で曲線）と 95% 信頼帯、R² は自動。`lowess: true` は局所回帰の曲線 |
| パネル分割 | `...facet({名前: 値}, (名前, 値, _i, axes) => 図(値, {...axes}), {cols, share})` | 軸は既定で全パネル共通（`axes` を図の opts に展開）。`share: 'none'` で個別 |
| 2次元密度・クラスタ付きヒートマップ | `kde2d({x, y})` / `clustermap(行名, 列名, 表, {scale})` | クラスタリングと並べ替え・樹形図は自動 |
| 2次元ヒストグラム・ジョイント・散布図行列 | `hist2d({x, y})` / `jointplot({x, y, group})` / `pairplot({変数: [..]}, {groups})` | 列ごとの**生の値**。度数・周辺分布は自動。グループは印の形と輪郭の線の種類で見分ける |
| ヒストグラム・KDE・ECDF・ラグ | `histplot` / `kdeplot` / `ecdfplot` / `rugplot(values｜groups, {label, stat, binWidth})` / `displot(values, {kind: [..]})` | **生の値**（配列か `{男性: [..], 女性: [..]}`）。階級・密度・累積は自動。グループは色と線の種類で見分ける |
| 箱ひげ・バイオリン・ストリップ・スウォーム・ポイント・誤差つき棒 | `boxplot` / `violinplot` / `stripplot` / `swarmplot` / `pointplot` / `barplot(groups, {label, dir})` / `catplot(groups, {kind: [..]})` | **生の値**を渡す（`{東京: [..], 大阪: [..]}`）。四分位・密度・95% 信頼区間は自動。`hues: [{name, values}]` で第二のカテゴリ、`kind: ['box', 'strip']` で重ねる |
| バブル | `bubble(points, {x, y, sizeTitle, sizeUnit})` | `{label, x, y, size}`。円の**面積**が `size`。`x.line` / `y.line` は境目の破線。軸は円がはみ出さないよう自動で広がる |
| バタフライ | `butterfly(rows, {leftLabel, rightLabel, unit})` | `{label, left, right}`。中央の名前をはさんで左右に同じ目盛りの棒 |
| 複合グラフ（縦棒・折れ線・面） | `combo(categories, series, {y, y2, stack, stackAreas})` | `{label, type: 'bar'｜'line'｜'area', axis: 'left'｜'right', values}`。棒と面は既定で左軸、左軸に棒がある場合の折れ線は既定で右軸。`null` は欠測 |
| 比較表（○△× と理由） | `compare(rows, cols, cells, {corner, highlight, transpose})` | セルは `[マーク, 理由]`（マークは ◎ ○ △ × か best / ok / mid / ng）、`null` は未評価。マークはセル左の中央に置き、理由との間を破線で区切る。印のいらないセルは `['-', 理由]`（理由だけを幅いっぱいに書く）。推奨の列は `highlight: [列名]`（枠と塗り、`highlightLabel` の札つき。札は `推奨` が既定で 6 字まで）。`transpose: true` で縦軸と横軸を入れ替え、選択肢を縦に、比較軸を横に並べて描く（`cells` の書き方は変わらない。比較軸は 6 つまで、選択肢は 20 まで。`highlight` とは併用できない。`corner` は選択肢の見出しになる）。印だけ（理由は本文やノート）なら `matrix` を使う |
| ハーベイボール | `harvey(rows, cols, values, {highlight})` | 値は 0〜4（四分円の数）、`null` は未評価。`[3, '理由']` で理由を併記できる。扇の形で示す |

- どれも `id`（図全体）と、要素の `id` が `connect()` / `spotlight` の端点になり、`labelRole` で文字を大きくできる。`lines` 系は `plane` を返す。
- 入らない値のラベル（狭い列・小さなセル）はエラーに直し方が書いてある。幅・高さを上げるか、小さいものを「その他」にまとめる。
- 描いたら `svg-diagram preview` で目で見る。

**棒の色と凡例（`c1`〜`c6`・`groups`）**（ADR 0113）: 棒の `tone` は `accent` / `danger` / `muted` に加えて、意味を持たない色分け `c1`〜`c6` も書ける（トーンの塗りと枠で描く）。何本かの棒を 1 つのまとまりとして色を変え、その意味を凡例に出すときは、`bars(data, {groups: [{id: 'cloud', label: 'クラウド型', tone: 'c3'}]})` と項目の `group: 'cloud'` を書き、`legend: 'auto'` にする（グループは 1〜6 個、色は `c1`〜`c6` で 1 つずつ。`group` と `tone` は併用不可）。キャプションで色の意味を説明するより、凡例に出す。spec も同じ（`data[].group` と `groups`）。例は `examples/bars-groups.ts`。

**繰り返しの測定（`runs`）**（ADR 0104）: 同じものを何回か測った値は、データに `runs: [0.48, 0.61, 0.55]`（2〜20 個、0 以上）を書く。棒は中央値に立ち（`value` を書けばその値）、棒の真ん中に最小〜最大の線（両端に短い横棒）、回ごとの点が乗る（同じ値の点は横に並べて、どちらも見える）。値の文言は線の先（縦棒は上、横棒は右）。`max` を省くと runs の最大まで入る軸になる。`range` / `stack` / `cumulative` / `replaces` / `reveal` とは併用できない（runs の線と点は図ごと出す）。spec も同じ（`data` の項目に `runs`、`value` は省ける）。例は `examples/bars-runs.ts`。
