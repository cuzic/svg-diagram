---
name: svg-diagram
description: 宣言的な DSL で文書向けの SVG 図（構成図・フロー・スイムレーン・シーケンス図・表・画面のワイヤーフレーム・画面遷移図・組織図・マインドマップ・状態遷移図・ガント・UML クラス図・BPMN 風の業務フロー）を作り、検査して仕上げる。図やワイヤーフレームを作る・直すとき、仕様書や設計書に図を入れるときに使う。
argument-hint: "[作りたい図 / 直したい図のソース]"
keywords:
  - svg
  - diagram
  - wireframe
  - 図
  - ワイヤーフレーム
  - 画面遷移図
  - スイムレーン
  - シーケンス図
  - 組織図
  - マインドマップ
  - 状態遷移図
  - ガントチャート
  - クラス図
  - BPMN
triggers:
  - 図を作って
  - ワイヤーフレーム
  - 画面遷移図
  - svg-diagram
  - 図を直して
  - 組織図を作って
  - 状態遷移図を作って
  - ガントチャートを作って
  - クラス図を作って
---

# svg-diagram で図を作る

図は SVG を直接書かず、`*.ts`（DSL）で宣言して生成する。レイアウト・重なり・コントラストの検査は DSL 側が行う。
SVG は生成物としてコミットし、Markdown からはそれを参照する。**SVG を手で編集しない**（ソースを直して再生成する）。

この入口には、**よく使うことだけ**を書く。特定の図の種類（TOC・チャート・ワイヤーフレーム・canvas ほか）と、手順の細かい指定は、下の「領域別の案内」のファイルを、その図を作るときに開く。

## 手順（要点。細かい指定と落とし穴は `references/workflow.md`）

1. **ソースを書く**: `import {diagram, ...} from 'svg-diagram'` / `export default () => diagram({theme: 'blue', title: '図の題名'}).add(...)`。文書向けは `theme: 'blue' | 'teal' | 'amber'`、`title` は必須、幅は 940px 以下。`.ts` なので、ビルドの前に `npx tsc -p .` を通す（型が `connect()` の参照先などを保証する）。
2. **ビルド**: `svg-diagram build src.ts --out out.svg`（重なり検査と lint まで走る。失敗しても前回の SVG は消えないので、`✗` の行を見落とさない）。PNG も要るなら `--png <dir>`。
3. **ルール検査**: `svg-diagram check --strict src.ts`（コントラスト・凡例・線の交差・幅・密度・題名。意図した指摘は `.svg-diagram.json` の `accept` に理由つきで書く）。
4. **目で見る**: `svg-diagram preview out.svg out.png 2` で PNG にして、画像として読む（配置は検査を通っても、読みやすさは見ないと分からない）。SVG がソースより古いと赤い帯が出る。出たら作り直す。
5. **ズレ検査**: `svg-diagram check --drift --svg-dir <SVG の置き場> src.ts`（SVG が最新のソースから生成されたものか）。再生成まで比べるなら `--rebuild`（図が多いときも、並列＋成功のキャッシュで速い。毎回確かめたいなら `--no-cache`、並列の数は `--jobs N`）。手書き SVG を DSL に直したときは `svg-diagram diff --text 旧.svg 新.svg [--strict]`（旧の文字・数値が新に残っているか。折り返しや全角半角は吸収。欠けた語が出たら、図に戻すか意図して外したと確かめる）。
6. **文書との整合**: `svg-diagram check --docs <docs> --svg-dir <SVG の置き場>`（参照先・代替テキスト・孤立した図・キャプションの連番）。表を図に置き換えたときは `check --covers`。
7. **まとめて目視・人に渡す**: `svg-diagram contact a.svg b.svg --out sheet.png`、`svg-diagram deck a.ts b.svg --out deck.html`。

Web ページに貼る図は、DSL の `diagram({width: 440, ...})` か JSON spec の最上位の `"width": 440` で、幅を 440〜480px にする。文字の大きさを保ったまま、スマホや本文に合わせて配置できる。数個の箱と矢印を自分で並べる図は JSON spec の `board` が向く。書き方と完成例は [README の「Web ページに貼る小さな図」](../../README.md#web-ページに貼る小さな図) を参照。

## 部品（よく使うもの。全部は README の「部品」表）

| 部品 | 使い方 |
|---|---|
| `diagram({theme, title, sourceLine})` | 図の入れ物。`.add(...)` に部品を並べる。`sourceLine` は出典行 |
| `caption(text, {bold, tone: 'text'})` | 図の見出し・一言。ほぼ全部の図の 1 行目 |
| `box({title, body, icon, tone, id})` | 箱。`tone`: plain / accent / new / changed / removed / muted / danger（`solid`、`solid-danger` は強調）。`c1`〜`c6` は意味の無い色分け（凡例に自動では載らない。色に意味を持たせるなら凡例の項目を書くか、箱の言葉で分かるようにする）。`quotes: ['声の例 1', …]` で本文の下に人の声を小さな吹き出しで並べる（狭い箱では 1 行に 1 つで高くなる。そのときは声を短くするか `lines`）。文の一部に蛍光ペンの地を敷くなら `body: ['…', em.mark(em.b('語句')), '…']`（太字の `title` では `em.mark('語句')` だけ） |
| `row([a, b], {cols})` | 横並び。`cols: [6, 6]`（12 列）。子は `box` / `group` / `caption` / `banner` ほか。子の `span` / `col` は `cols` のある行だけ（無いと throw） |
| `areas(template, cells, {cols, gap})` | 名前の領域で置く（CSS の grid-template-areas）。行をまたいで列をそろえるときは `span` / `col` を数えずにこれ。名前が id になる（`references/freeform.md`） |
| `group(children, {title, tone})` | ラベル付きの枠。入れ子可 |
| `connect(a.right, b.left, {label, route})` | 矢印。`a` は `const a = box({id: 'a'})` のハンドル（id を打ち直さない） |
| `branch(a.right, [{to: 'b:left', label}, …])` | 1 つから複数へ扇形に出る矢印（既定は `route: 'elbow'`）。`connect` を並べて書かない |
| `connect(a.right, 'c1:left', {via: {to: 'group'}})` | group の中の箱への矢印を、group の枠で止める（`references/freeform.md`「枠で止める: via」） |
| deck.json のスライドの `areas` / `cells` | 1 枚のスライドに図を 2〜4 つと短い文を自由な大きさで並べるとき（大きな図 1 つと小さな図・下の帯の文など）。`areas` は図の `board` と同じ書き方、`cols` / `rows` で大きさ、`cells` に `{area, figure | text, caption}`。2〜3 つを横に並べるだけなら `columns`。README「名前つきの領域でスライドを割り付ける」 |
| deck.json に置く図（.ts も JSON も） | 図に幅を書かない（`diagram()` に `width` を書かない、spec に `"width"` を書かない）。`fit: "fill"`（既定）が、マスにいちばん大きく描ける幅を探して組む（表や文の多い箱のように、幅で高さが変わる図も）。幅を書くと、その幅に固定される（マスを埋めていなければ警告 `deck-fill-width` が、外したときの幅と文字の大きさを示す）。表をスライドの幅いっぱい（見出しと強調の枠の端まで）にするには、そのスライドに `fit: "full"` を書く（spec の `width` に `"full"` とは書けない。`references/slides.md`）。README「デッキの図には幅を書かない」 |
| spec の `board`（deck.json・MCP の JSON） | JSON で自由な図を描くなら `board`。型のある部品を本来と違う形に曲げる（`versus` で前・打ち手・後を描くなど）くらいなら `board`。形の名前が付く部品（比較表、手順、2x2）があればそちら。`areas` と `nodes`（`kind`: box / group / caption）と `links`（辺は位置から決まる。`via` も書ける。下端の行がそろう箱を飛び越えるなら `loop-under`、端の列がそろう箱の側面を回るなら `loop-side`）。README「JSON で自由な図を描く」 |
| `steps([{title, body, icon}], {numbered: true, highlight: 2})` | 日付のない順序だけの出来事。番号バッジと矢印つき。5〜6 項目で箱が狭いと、アイコンは自動で題の上に移る（`iconPosition`） |
| `{owners: [{id, label, tone}]}` とノードの `by` | 担い手の色分け（「AI の作業」と「人の確認」など）。steps・flowchart・swimlane・sequence と JSON spec で使え、`legend: 'auto'` が担い手の名前で凡例に載せる |
| `steps(items, {approvals: [{after: 2, label: '確認', by: 'human'}]})` | 矢印の上の承認の札（関所のアイコンと 16 字までの 1 行）。「ここで人が確かめる」所に。札のある間隔だけが広がり、入らないと要る幅を添えた誤り。JSON spec も同じ形（README「矢印の上の承認の札」） |
| `flowchart` の `edges[i].approval` / `swimlane` の `flows[i].approval` / `sequence` の通信の `approval` | 同じ承認の札を矢印 1 本に（`{label, icon, by, tone}`、`label` とは両方書けない）。swimlane の列を書いた形では `colGap` を広げる（README「流れ図・レーン図・シーケンス図の札」） |
| `table(columns, rows, {title})` / `cell(text, {mark})` | 見出し付き表（列の幅は `flex` 1〜12 の比）。`mark: 'ok' / 'mid' / 'ng' / 'best'` で ○△×◎。状態の札は `{badge: '承認済', tone: 'new'}`（箱のトーン、12 字まで、セルに札だけ）。コマンドやファイル名は `{text: [em.code('acme --version'), ' を打つ']}` で等幅に（表のセルだけ。空白は 1 つずつ）。全部の列にまたがる注は行を `{note: 'ここから先は管理者で打つ'}` に。箱を並べて表に見せる（カード・矢羽根の見出し・セル間の矢印）なら `areas`（`references/freeform.md` の「箱の表」） |
| `banner({text, tone})` | 帯（章の見出しや結論の 1 行） |
| `versus(left, right, {shared})` | 左右の対比。各側は `{title, children, tone, id}` |
| `discussionMap(nodes, edges, {form})` | 会議の論点・案・賛否・決定のマップ。ノード `{id, kind, label, evidence}`（kind: issue / position / argument / decision / condition / question / action）、エッジ `{from, to, kind}`（responds_to / supports / objects_to / resolves / adopts / assigns / sub_issue_of / evidence）。採用した案は `adopts`、決める前の推す案は案のノードに `recommended: true`。既定はグラフ（余った幅は箱に配る。スライドでは `width` を書かずにデッキの探索に任せる）で、描けない幅・20 項目超はツリー（README「会議の論点・賛否マップ」） |
| `bars(data, {unit, max, dir, stack})` | 棒グラフ。既定は横棒（`dir: 'v'` で縦棒、`stack: true` で積み上げ）。`data` は `{label, value}` の配列、`unit` は値の後ろに付く。色: 系列の区別は `series: 'a' \| 'b' \| 'c'`（accent / text / muted）、1 本を目立たせるなら `tone: 'accent' \| 'danger' \| 'muted'`（1 本の棒に `series` と `tone` を同時に付けない）、色の意味を凡例に出すなら option の `groups` と項目の `group`（ADR 0113、`examples/bars-groups.ts`、README の bars の節）。下の例。範囲・繰り返し・折れ線ほかは `references/charts.md` |
| `stat(value, label, {source, confidence})` | 大きな数字。数字の出典は `source` / `confidence`。タイルの色分けは `tone: 'c1'`〜`'c6'` |
| `spacer(h)` | 縦の余白 |
| `blockArrow({tone, width})` | 縦に積んだ段（箱・group）の間に置く、段の色の太い下向きの矢羽根。段と同じ `tone` を書く（既定 `muted`）。図の最上位か group の子の並びに、段と段の間に書く（row / grid / areas には置けない）。`day` の図では `muted` 以外を書く |
| `chevron(steps, {rows, perRow})` | 横の矢羽根が多いとき（16:9 のスライドに 7 つ以上など）の折り返し。`rows: 2`（段数）か `perRow: 4`（1 段の数）。`rows: 'auto'` は文字が折れない最少の段数。段の間に続きの矢印がつく。縦・`loopBack` とは併用不可。`rows` と `perRow` も同時に書けない |
| `image(src, {alt, marks, notes, badge, crop, units, zooms})` | 画面写真に番号つきの枠と、枠から線を引いた説明（`marks[].note`）を付ける。説明は写真の空いた所か横の列（`notes: 'right'`）に自動で置く。`units: 'px'` で元の画像のピクセルで書ける。`zooms` で拡大の小窓。図ごとに番号の始まりを変えるなら `numbers: {start: 5}`（`label: false` で番号なし）（README「画面写真に説明を付ける」）。吹き出しを `callout()` で枠に向けると、写真が障害物になって止まるので、`note` を使う |
| `diagram({spotlight: ['m1']})` | 図の option（import する関数ではない）。指した id（枠・箱・group）以外を薄くする。id 1 つ、id の配列、`{ids, edges, dim}` のどれでも書ける |
| `focus`（項目を持つ図の option） | 図の中の「今ここ」: `mindmap(root, {focus: 'id'})` / `stateDiagram(..., {focus: 'id'})` / `chevron(steps, {focus: 2})`。その項目を塗り、関係する項目を強調色、ほかを薄くする。`spotlight` は図全体が単位（README「図の中の「今ここ」」） |

棒グラフの最小例（`bars`）:

```ts
bars([                                     // 系列で比べる: series
  {label: '先月', value: 120, series: 'a'},
  {label: '今月', value: 95, series: 'b'},
], {unit: '箱', max: 150})
bars([                                     // 1 本を目立たせる: tone
  {label: '東店', value: 320, tone: 'muted'},
  {label: '西店', value: 180, tone: 'danger'},
  {label: '南店', value: 250, tone: 'muted'},
], {unit: '万円'})
```

`board` で矢印の両端が同じ側なら、group とその中の箱を結ぶ場合を除き、配置に合う `loop-*` を使うか、両端を別の側にする。`board` の回り込む矢印は、両端を同じ容れ物の直下に置き、`via` を省く。`loop-under` は両端が `bottom`。`loop-side` は両端を同じ `left` / `right` にし、省略時は右に回る。図の端に当たるときは `areas` の回り込む側に空の列(`.`)を足す。ラベルを線が通るときは、短くするか箱の `body` に書く。

接続線・凡例・トーンの使い分けなどは、README の該当節。`raw()` で SVG を手書きする前に、まず部品を探す。
新しい部品は「同じパターンが 3 回出たら」が原則。既存の図の出力が変わらないこと（回帰）を確認してから足す。

## くり返しは、まとめて書く

- 12 列の行: `row([a, b], {cols: [6, 6]})`（`col:` を手で数えない）。`row([a, b, c], {cols: 12})` のように子に `span` を書かなければ、12/n 列ずつの等分（3 個なら 4+4+4）。
- `row()` の子は `box()` / `group()` のほか `caption()` / `banner()` なども可（枠なし `group()` に自動で包まれる）。`versus()` の `children` は配列（縦積み）、`direction: 'row'` で横並び。共通部への接続線は垂直（矢頭なしは `connectArrow: 'none'`）。
- 折り返し: `wrap` を書かないと、文章の箱（box・表・グラフなど）は `'bunsetsu-soft'`（ひらがなを前の語に付けて文節で折る）、木の図・フロー図の箱は `'phrase'`。どちらもカタカナ・漢字の連続は割れない。1 文字ずつ折りたいときだけ `diagram({wrap: 'char'})`。別の行の N 列目への矢印は、`row({id: 'top'})` の `top.col(5).top`。
- 枠付きの `group` を `row` に並べて高さがそろうと、低いほうの中身は余りの中で縦中央に寄る。`group({valign: 'top'})` で上詰め、`'stretch'` で箱 1 つが余りを埋める（余りが 16px 未満なら動かない）。枠なしの `group({frame: false})` は既定が上詰めで、`valign` を書いたときだけ動く。
- 接続線: `diagram({connectDefaults: {chip: true, route: 'elbow'}})` と `d.connect(from, to, {label})`。
- 部品の組み合わせ: `styled(box, {tone: 'muted'})`（コンストラクタの既定。options が最後の帯は `styled(group, {tone: 'accent'}, {at: 1})`）、`diagram({transform: when(isType('box'), {tone: 'accent'})})`（条件で見た目だけ書き換え。`within('group')` で入れ子も指定）。
- ワイヤーフレームの外枠: `diagram({wireframeDefaults: {appbar: {title, nav}}})` と、画面ごとの `shell: {active: '在庫'}`。
- 状態の一覧: `stateRow('在庫カード', stock, {通常: {}, 読み込み中: 'loading', 空: {na: '理由'}})`。
- 表の記号セル: `cell('通る', {mark: 'ok' | 'mid' | 'ng' | 'best'})`。座標平面（軸・点・寸法線）は `plane()`。点ラベルは `labelAt` を省くと寸法線・補助線・他ラベルを避けて自動で置く。軸の `categories: [...]` でレーン名を目盛りにできる（`max` は個数 + 1）。木・マインドマップのノードに任意の band を使うには `{label, band: chevron([...]), w}`（`examples/tree-band-nodes.ts`）。親の band の中の段から線を出すには子に `from: 'id'`（漏斗。`examples/tree-band-funnel.ts`）、木の線を消すには `edges: false`。Wardley Map は `plane({stages: [...]})` と点の `evolves: {to}`（`examples/wardley-map.ts`）。サービスブループリントは `swimlane` のレーン（物的証拠・顧客の行動・表の業務・裏の業務・支援システム）に `boundaries: [{between: [上, 下], label}]` で相互作用線・可視線・内部相互作用線を引く（`examples/service-blueprint.ts`）。`swimlane` は `cols` を付けない（列を自分で決める）図でも、手順に `kind: 'start' | 'end' | 'xor' | 'and' | 'or'` を書いて円・ひし形を置ける（`examples/swimlane-kind-explicit.ts`）。`raw()` で SVG を手書きする前に、これらを探す。

## 領域別の案内（その図を作るときに開く。入口からは 1 段）

| 作りたい・直したい図 | 開くファイル |
|---|---|
| 型の部品を使わず、箱と線で描く図（`row` / `areas` / `group` / `connect` / `branch` / `via` の並べ方・揃え方・つなぎ方） | `references/freeform.md` |
| 組織図・マインドマップ・状態遷移図・ガント・道のり図(`routeStrip`)・簡易地図(`geoMap`)・予定カレンダー(`calendar`)・ターミナルの画面(`terminal`)・クラス図・BPMN・数値の時間軸・`tree` などの自動配置、幅に収まらない・折れが多い | `references/auto-layout.md` |
| TOC（因果ツリー・現状/未来現実/前提条件/移行ツリー・クラウド）、故障の木・なぜなぜ分析の木・ボウタイ図、戻り矢印の交差の見せ方（`hop`） | `references/toc.md` |
| QC 七つ道具・新 QC 七つ道具（パレート・ヒストグラム・散布図・管理図・親和図・連関図・PDPC・アロー・ダイヤグラム） | `references/qc.md` |
| 提案書・報告書のデッキ（結論のタイトル、タイトルだけのデッキを先に作る、スライドの型と部品の対応表） | `references/slides.md` |
| コンサル系のチャート（ウォーターフォール・レーダー・ヒートマップ・折れ線・積み上げ・ツリーマップ・サンキー・バブルほか） | `references/charts.md` |
| 象限図・分類マトリクス | `references/quadrant.md` |
| 人間関係の図（Arbinger の「箱」: 共謀・氷山・イメージの型・箱から出る流れ） | `references/relationship.md` |
| ポジティブ心理学の図（PERMA・フロー・拡張–形成・幸福の決定要因） | `references/positive-psychology.md` |
| 枠が決まったキャンバス（BMC・SWOT・リーン・VPC ほか） | `references/canvas.md` |
| 意味付き表・意味付きネットワーク（PERT・因果ループ・依存ネットワーク） | `references/semantic.md` |
| ワイヤーフレーム・画面遷移図・画面仕様（`wireframe` / `screens` / `stateMatrix`） | `references/wireframe.md` |
| 免疫マップ（Immunity to Change）の面談を図にする（マップ・検証の表・自己調整のループ・蒸発雲。専用部品は無い） | `references/immunity.md` |
| 絵記号（アイコン）を入れる（同梱の 14 個は入れずに使え、JSON spec ではこれだけ） | `references/icons.md` |
| 穴(空欄)のあるマンガ(`comic()`。台詞のテンプレートと、コマ・ふきだしの置き方)、チャット画面(`chat()`)、内蔵の人物(`preset: 'person1'`〜`'person6'`)とロボット(`preset: 'robot'`)、顔の項目(髪型・眼鏡・色の名前) | `references/comic.md` |
| クラウド・ネットワークの構成図（`node` / `group` / VPC） | `references/cloud.md` |
| ビルド・検査・目視・文書との整合・渡し方の細かい指定、`draft` / `appearance` / `canvas` の最小文字など | `references/workflow.md` |
| 完成した図・デッキを、作り方を知らない読み手に読ませるレビュー | `references/review.md` |

## 公開してよい内容か

図のソースは、案件の内容（社名・画面・数値）を含みやすい。ツール本体のリポジトリには**架空の例**だけを置き、案件の図は案件側のリポジトリに置く。
