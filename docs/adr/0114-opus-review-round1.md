# ADR 0114 Opus レビュー 1 巡目の記録

ADR とコードの場所だけを渡し、Opus に読んでもらった。指摘と、ADR をどう直したか。

| # | 重さ | 指摘 | 直し方 |
|---|---|---|---|
| 1 | Major | セルの `tone` は文字のトーン。札のトーンを入れると、描画・HTML・PPTX・検査が文字のトーンと取り違える | 別の型 `TableBadgeCell` と、配置したセルの別の欄 `badge` に持つ。`tone` は空のまま(D1) |
| 2 | Major | HTML の出力(`html-table.ts`)は `c.lines` しか書かず、札の言葉が消える | HTML でも同じ位置に角丸の `div` で描く(D1、U1) |
| 3 | Major | 札の文字と札の塗りの読みやすさを確かめていない | `a11y-text-contrast` で「表のセルの札「…」」を確かめる(D1) |
| 4 | Major | 「列に入らないと誤り」は描く幅で変わる(canvas・横並び) | 誤りにしない。左右を詰め、それでも入らなければセルの幅で折り返す(D1) |
| 5 | Major | 縦の位置と行の伸びが食い違う(下だけ伸びて札が片寄る)。`need`・高さを決めた行・`rowCurve` が札を数えない | 札の行の上下に同じだけ足し、行のすべてのセルを下げる。`need`・固定の高さ・`rowCurve` も数える(D1) |
| 6 | Minor | 文字の色の「箱の題の色」があいまい | `runColorOf(tones, undefined, tone, day)` と書いた |
| 7 | Minor | 小さな札の枠 `chipStroke`・高さ・線の太さ・破線 | `chipStroke` があれば使う。高さ 28px(4px の格子)、線 2px、破線 `6,4` |
| 8 | Minor | spotlight で薄くすると読めない | 行のトーンと同じく、そのままにすると書いた |
| 9 | Minor | spec の `CELL` は `journeyMap` と共有。spec に `align` が無い | `table` だけの `TABLE_CELL`。spec の札は左(`align` は足さない) |
| 10 | Minor | `rowHeader` の列との関係 | 行の見出しの列には置けない(誤り) |
| 11 | Minor | PPTX の書き方(group の話は誤解を招く)、`overXml`、表を動かしたとき | 理由を「表のセルに図形を置けない・group にできない」に直し、`overXml` を使わない理由と、行・列を変えても札が動かない制約を書いた |
