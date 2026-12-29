# 結論から書くスライド（ビジネスの資料の型）
（svg-diagram の入口は `../SKILL.md`）

提案書・報告書・経営会議の資料のように、読み手に判断してもらうためのデッキを、deck.json（MCP なら `render_deck`）で作る手順と、よく使うスライドの型。コンサルティング会社の資料で広く使われる作法（結論を先に書く、1 枚に 1 つの主張、ピラミッド構造）に沿う。特定の会社のテンプレート・配色・ロゴは写さない。

## 手順

1. **問いと答えを 1 文ずつ書く。** 読み手の問い（「解約率をどう下げるか」）と、デッキ全体の答え（「早く気づく・使い続けたくなる・やめにくくする、の 3 つを同時に打つ」）。
2. **筋を決める。** 状況 → 問題 → 解決（SCR）か、答え → 根拠 3 つ（ピラミッド）。答えを支える根拠は 3 つ前後にし、互いに重ならず、合わせて漏れがないようにする。
3. **タイトルだけのデッキを先に作る。** 各スライドの `title` を結論の文で書き、タイトルだけを順に読んで話が通るか確かめる。通らないうちは図を描かない。
4. **スライドごとに型を選び、図を描く**（下の表）。図は `render_diagram`（CLI なら `check`）で指摘をなくしてから、デッキに入れる。
5. **デッキに組んで読み直す。** タイトルと図の結論が食い違っていないか、数字に出典（`source`）があるか、強い言葉に裏づけがあるか。

## 1 枚の書き方

- `title`: 結論の文（「5 拠点のうち 2 拠点で、不良率が目標を上回った」）。「不良率の推移」のような題名だけにしない。
- `lead`: タイトルの補足を 1〜2 文。タイトルで言い切れていれば書かない。
- 図: タイトルの主張を裏づけるものだけ。強調は 1 か所（`tone: accent` / `danger`、チャートなら色を付けるのは 1 本）。
- `callouts`: 意味合い・次の行動。図に書いてある事実の繰り返しにしない。 ラベル(`label`)と本文の間には、ラベルがコロンで終わっていなければ「：」(英数字だけのラベルは `: `)が入る。
- `source`: 数字や引用の出どころ。
- 1 枚に主張は 1 つ。言いたいことが 2 つあれば 2 枚に分ける。

## スライドの型と部品

| 型 | 使う場面 | 書き方 |
|---|---|---|
| 表紙 | 最初の 1 枚 | `layout: "cover"`（`event`・`date`・`presenter`） |
| エグゼクティブサマリー | 冒頭で答えと根拠を一度に見せる | `columns` に `list`（または `text`）を 2〜3 列（列ごとに `caption` で根拠の見出し）。または `areas` / `cells` で上に答えの帯、下に根拠 |
| 学ぶこと・手順・箇条書き | 見出しと説明、言いたい 1 行を描き分ける | 段・セルの `list`（下の「段の一覧」）。1 段なら `"areas": ["main"]` と 1 つのセル |
| 目次・いまどこ | 章の切れ目 | デッキの `sections` と `breadcrumb`、項目の一覧は `items`（README のデッキの節） |
| 論点の分解（イシューツリー） | 問いを漏れなく分ける | `tree`（`dir: "right"`）か `mindmap`（`layout: "right"`） |
| 原因の分解 | 結果の数字を要因に分ける | 数字なら `waterfall`、因果なら `causeTree` / `whyWhyTree` |
| 打ち手の柱 | 目標・柱 3 本・土台 | `board`（カタログの例「土台の上の 3 本の柱」） |
| 前 → 打ち手 → 後 | 施策で何が変わるか | `board`（例「問題と結果の間の打ち手」）。2 者を並べて比べるだけなら `versus` |
| 選択肢の比較 | 案を基準で評価して推す | 理由つきの印なら `compare`、充足度なら `harvey`、重み付きの点数なら `matrix` |
| 2 軸で位置づける | 市場・案件・リスクの整理 | `quadrant`（`preset`: `bcg` / `ge` / `impactEffort` / `risk` など）、量も見せるなら `bubble` |
| 市場の構造 | 市場の大きさとシェアを一度に | `mekko`、内訳だけなら `treemap` |
| 推移と目標 | 実績・計画・目標線 | `lines`（`ideal`・`target`）、棒と線は `combo` |
| 感度 | どの前提が結果を大きく動かすか | `tornado` |
| 工程・ロードマップ | いつ何をするか | 日付があれば `gantt`、段階だけなら `chevron` / `steps` |
| 体制・役割 | 誰が決め、誰が動くか | `tree`（組織）、役割分担は `raci` |
| 業務の流れ | 部署をまたぐ手順 | `swimlane` |
| 本線と例外 | 手順を行・例外を列にした表の替わり | 下の「表を図に替える」 |
| 図 2 つと文 | 大きな図と補足を 1 枚に | `areas` / `cells`。2〜3 つを横に並べるだけなら `columns` |
| 操作の録画 | スライドの中で動画を再生する | `figure` に `{"video": "media/x.mp4", "poster": "media/x.jpg", "title": "…"}`（下の「動画」） |

### 段の一覧（`list`。ADR 0127）

- 段（`columns[j]`）とセル（`cells[k]`）に、`figure`・`text` の代わりに `list` を書く（3 つのうち 1 つ）。項目は文字列（`・` の 1 行）か `{"head": "見出し", "text": "下の小さい説明"}`。
- `{"text": "いちばん言いたい 1 行", "emphasis": true}` は色の帯（文字の幅の帯。1 枚に 1 つ）。`"sub": ["子", "子"]` は 1 段の入れ子。`"numbered": true`（段・セルの欄）で行に 1、2 … を振る（強調は数えない）。
- 短く書く: 項目は 6 つまで、見出し 16 字・説明 50 字・入れ子の行 30 字・強調 40 字まで（超えると `deck-list-many`（警告）・`deck-list-long`・`deck-list-emphasis-long`、強調が 2 つ以上で `deck-list-emphasis-many`（警告））。`text` の段が 7 行以上か 1 行 60 字超なら `deck-text-wall`（`list` に移す案内）。
- ほかの種類（1 項目に 1 種類）: 大きな数字 `{"stat": "120", "unit": "社", "text": "研修を担当"}`（続けると横に 4 つまで並ぶ。数字の欄には数字を書く）、時 `{"when": "2011", "head": "独立", "text": "…"}`（年表・タイムテーブル。時の列の幅がそろう）、流れ `{"flow": ["集める", "グラフにする", "決める"]}`（目安は 5 段まで）、札 `{"head": "資格", "chips": ["…", "…"]}`（目安は 10 個まで）。自己紹介は数字と時と札、1 日の流れは時と流れが合う（`examples/lists-deck.json` の 1 枚目と 3 枚目）。
- 例: `{"title": "この 90 分で、在庫の数字を自分で読めるようになる", "areas": ["main"], "cells": [{"area": "main", "numbered": true, "list": [{"head": "在庫の 3 つの数字", "text": "手元の量・回転・欠品の率"}, {"head": "グラフの読み方", "text": "季節の波と分けて見る"}, {"text": "持ち帰るのは「明日の会議で使う 1 枚」", "emphasis": true}]}]}`（`examples/lists-deck.json`）。

### 要点の図と表の全体（表の多いデッキ）

- 表をそのまま本編に並べると、どこを見ればよいか分からない（`deck-table-heavy` の警告。ADR 0095 D33）。本編には言いたいことの要点の図（上位 3 つの `bars` など）を置き、表の全体は付録に回して `{ref:}` でつなぐ。タイトルで言う数字（「半分あまり」なら合計と割合）は、要点のスライドの `callouts` か表に書く（デッキの JSON に手で書いた数字は、データを変えたら書き直す）。
- データは 1 つの `.ts` に 1 度だけ書き、要点の図と表の全体をその `.ts` の 2 つの名前付き export（`export function top()`・`export function all()`）にする。デッキは `"figure": "highlight-table.ts#top"` と `"figure": "highlight-table.ts#all"` で名指しする（ADR 0148。`#` の後ろは関数の名前。引数なしで `diagram()` を返す関数だけを受ける。`columns` / `cells` の `figure` も同じ）。`#` を書かなければ既定の export を描く。図ごとに `.ts` を分け、データを `export const` して `import` する形も、今までどおり描ける。
- export の間で共有するデータは書き換えない（`sort()` などは `[...SITES].sort()` のように写しに。同じ描画の中でモジュールは 1 回だけ読まれるので、書き換えると描く順で図が変わる）。
- `check plan.ts`・`build` は既定の export だけを見る。名前付き export の図の誤りと警告は、デッキを描く `pptx-deck`・`slides <deck.json>`・`serve`・`site` がスライドごとに出す。`examples/` に置く `.ts` には既定の export も書く（CI の `check --strict examples/*.ts` が既定の export を読む）。
- 参照は**デッキの JSON**に書く: 要点のスライドの `callouts` に「10 拠点すべての数字は{ref:all}の表に載せた」、表のスライドの `lead` に「要点は{ref:summary}。」。`.ts` の図の中の `{ref:}` は置き換わらない（`ref-in-figure`）。
- 表のスライドは `"appendix": true` の節に入れる（`deck-table-heavy` で数えない）。ただし `deck-table-heavy` が読むのは JSON の図だけで、`.ts` の表のスライドは節にかかわらず数えない（警告が出ないので、本編に表が続いていないかは自分で読み直す）。付録でもタイトルは結論の文にする（「付録:」で始めると `deck-title-label`）。
- 例: `examples/highlight-table-named-deck.json`（1 つの `examples/highlight-table.ts` の `#top` と `#all`）。2 つの `.ts` に分けた形は `examples/highlight-table-deck.json`（`examples/highlight-table-top.ts` と `examples/highlight-table-all.ts`）。
- 表をスライドの幅いっぱいに広げるには、そのスライドに `"fit": "full"` を書く（ADR 0147。図の spec に `"width": "full"` とは書かない。spec の `width` は 320〜940 の数だけ）。表の左右の線が、見出しの左端と強調の枠（`callouts`）の左右の端にそろう（x 56〜1224px）。文字の大きさは `"fill"` と同じで、幅を書いた表（`"width": 940` など）にも効く。図の左右の余白（`pad.x`）は書いた値に関わらず 0 になる。広げると高さが空きに入らない図（`treemap` など）は広げずに描き、警告 `deck-full-width` を出す（デッキの `accept` で黙らせられる）。行が多くて縮んで描かれる表は、広げると低くなって上下が空く（文字は `"fill"` と同じ大きさ。行を減らすか表を分ける）。デッキ全体の `"fit": "full"` でも効くが、そのときは警告を出さない。段（`columns`）とマス（`areas`）の図も、それぞれの段・マスの幅いっぱいに広げる（`columnScale: "same"` なら倍率をそろえたまま）。例: `{"title": "4 月の作業は予定どおり進んでいる", "fit": "full", "figure": {"version": 1, "title": "作業の一覧", "parts": [{"type": "table", "columns": [{"label": "作業"}, {"label": "担当"}, {"label": "状態"}], "rows": [["資料を集める", "係 A", "済み"], ["案を書く", "係 B", "進行中"]]}]}}`。

### 表を図に替える（ADR 0146）

表の多いデッキでは、表の形を見て、同じことを言える部品に替える。手順を行・例外を列にした表は、多くは「本線と枝分かれ」の図になる。

| 表の形 | 部品 | 例 |
|---|---|---|
| 段階 × その段階の作業 | `mindmap({layout: 'timeline'})`、`tree` の帯ノード（`band: chevron(...)`）と `from` | `examples/mindmap-timeline.ts`、`examples/tree-band-funnel.ts` |
| 本線の途中から前へ戻る | `steps` / `chevron` の `loopBack` | `examples/steps-loop-back.ts` |
| 判断で分かれる流れ | `flowchart`、`swimlane` の `cols: 'auto'` | |
| 本線の途中から枝が出て、別の手順を経て後ろの段へ戻る（または戻らない） | `chevron` / `steps` ＋ 上下に `row({cols: 本線の段の数})` の `box({col})` ＋ `connect()` | `examples/mainline-branches.ts` |

- 本線と枝の書き方: 枝の箱は本線の段の真上・真下の列に置き（`col`。間の段は `span` で埋める）、上下の線は `connect('c2:bottom', 'b1:top', {label: '既存の顧客'})` のように辺を書いた直線にする（`elbow` にしない。両端の x の違いが 12px 以内なら垂直にそろい、ラベルは線の横に出る）。枝の箱どうしは `b1:right` → `b2:left` と辺を書く（中心どうしだと線が箱の文字を横切る）。ラベル付きの上下の線の間は、ラベルが入るまで自動で広がる（ADR 0069 D1。chevron の段の `id` や steps の `s#2` への線でも）ので、`diagram({gap})` は書かない。
- 本線の段の間はつながっているとみなされる（`graph-disconnected` の `accept` は要らない）。
- 列の番号は手で合わせる: 本線に段を足したら、枝の `col` と `cols` も直す（書き間違えても検査は気づかず、枝が別の段の下に出るだけ）。枝に置ける箱の数は、分かれる段から戻る段までの列の数まで。`steps` の段の間に札（`approvals`）を置くと列がずれるので、枝を付けるときは使わない。
- `.ts` でしか書けない（JSON spec・MCP には `row` / `box` / `connect` が無い）。CLI のデッキには `"figure": "x.ts"`（名前付き export は `"x.ts#name"`）で置ける。MCP の `render_deck` には置けない。

### 動画（deck.json のファイルだけ。ADR 0124）

- `figure`（スライド・`columns[j]`・`cells[k]`）に `{"video": "media/demo.mp4", "poster": "media/demo.jpg", "title": "申請の操作の録画"}` と書く。パスはデッキのファイルからの相対で、デッキのフォルダの中に置く。動画は `.mp4` / `.webm`、ポスターは `.png` / `.jpg`。
- `serve` と `site` では、スライドの上に `<video controls>` が重なり、クリックで再生する（自動再生しない。発表者の画面と聴き手の画面の再生は連動しない）。PNG・印刷（PDF）・`pptx-deck` では、ポスターに「▶ 動画」の札を付けた絵になる（PowerPoint に動画は埋め込まない。ノートの先頭に「動画: ファイル名」）。
- ポスターは必ず付ける。無いと灰色の板とファイル名になる。最初のコマは、例えば `ffmpeg -i demo.mp4 -frames:v 1 demo.jpg` で作れる。`.mov` は `ffmpeg -i in.mov -c:v libx264 -pix_fmt yuv420p -movflags +faststart out.mp4` で mp4 にする。
- MCP の `render_deck` では使えない（動画のファイルを渡せない）。`serve --publish` も動画のあるデッキは送らない。1 ファイル 25 MiB を超えると、Cloudflare に置けない警告が出る。

## 避けること

- タイトルが題名だけで、何が言いたいかが図を読まないと分からない。
- 1 枚に図を詰め込み、文字が小さくなる（デッキが文字が小さいと警告したら、図を分けるか減らす）。
- 色を何か所にも付けて、どこを見ればよいか分からない。
- 例示のための仮の数字を、本物の数字のように見せる（仮なら `source` やタイトルにそう書く）。
