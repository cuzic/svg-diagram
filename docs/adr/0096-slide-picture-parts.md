# ADR 0096: 絵として組み立てるスライドの部品 — 領域の割り付け・アイコン・確認の関所ほか 9 点

- 状態: 決定(2026-12-11。Q1〜Q4 はオーナーの決定。Opus のレビューは第 3 巡で収束(`0096-opus-review-round1.md`・`round2.md`・`round3.md`。第 3 巡の M12・m13〜m16・n5 は反映した)。実装するのは U1〜U3。U4〜U6 は後で改めて決める)
- 日付: 2026-12-11
- 基点: `origin/main`(5b2b5064)
- 関連:
  - ADR 0058・0059・0061(デッキの `columns`)、ADR 0057(spec の `canvas`)
  - ADR 0069 D3・D4(`areas()` と board の `areas`)
  - `lib/icon-install.ts`・`lib/icon-sets.ts`(プロジェクトごとのアイコン)、ADR 0045(絵文字)
  - ADR 0093(画像の注記。番号の板と横の列の説明)
  - ADR 0024・ADR 0023 D8(`stat`)
  - ADR 0094(MCP の Worker の CPU 時間の上限)
- 範囲外: 実在の会社のロゴ、手書き風の描き方(ADR の sketch の案)、写真の加工

## 背景

1 枚のスライドを「主役の絵 1 つ + 注釈 + 下の帯」で組み立てたい、という使い方がある。たとえば、数枚の研修のスライドを、1 枚ごとに 1 つの絵で説明する形である。JSON の spec とデッキ(MCP の `render_diagram`・`render_deck`)で書きたいが、今の部品では次の 9 点が書けない。

1. 1 枚のスライドに、大きさの違う図を自由に置く(左 7 割に主役、右 3 割に小さい図、下に全幅の帯)
2. 汎用のアイコン(人・AI・PC とブラウザの枠・メール・予定表・フォルダ・ファイル・時計・メモ・ピン・鍵／関所・ダイヤル)
3. 図の中の要素を引き出し線で指す、番号つきの説明(①〜⑥)
4. 流れの矢印の上に置く「人の確認」の関所(承認の札)と、AI の作業と人の確認の 2 色の塗り分け
5. 1 日の時間軸の上下にカードを置き、確認の所を軸に刺したピンで描く図
6. ポジショニングマップの項目の状態バッジと 1 行の注記、余白の「わかること」の欄
7. ダイヤル(ゲージ)
8. 大きな数字 2 つの対比と、1 行の出典
9. 「散らかった状態」と「整った状態」の対比(ファイルの一覧。散らかった側は傾け、色を落とす)

## 今あるもの

調べた結果、9 点とも、全部を満たすものはない。大きな傾向は次のとおり。

- **TS の DSL にはあるが、spec(と MCP)には無い**: `areas()`(1)、アイコン(2)、`callout()`(3)、`stat()`(8)。`lib/spec.ts` は `icon` をわざと外している(アイコンはプロジェクトの `svg-diagram.icons.json` から読むので、spec だけでは描く絵が決まらない)。
- **一部ある**:
  - デッキの `columns`: 2〜3 段で、幅は整数の 1〜3。段をまたぐ全幅の帯と入れ子は無い(ADR 0058 で入れ子を却下)。
  - `timeline` の数値の形: `unit: '時'` で 1 日の軸は描けるが、上下の振り分けとピンは無い。
  - `quadrant` の `items[].at`: 座標で置けるが、項目ごとのバッジと注記は無い。
  - `versus`: 左右の対比はあるが、アイコン・傾き・薄くする表現は無い。
  - `image()` の `marks`・`notes`(ADR 0093): 番号の板と横の列の説明はあるが、対象は画像の矩形で、図のノードではない。
- **無い**: ダイヤル(7)、矢印の上の関所の印(4)。

MCP のサーバーは別のリポジトリ(Cloudflare Worker)にあり、core の版を上げると、`schema/spec.schema.json` と `schema/deck.schema.json` がそのまま `render_diagram` と `render_deck` の入力になる(ADR 0057、ADR 0058 D7)。したがって、この ADR の部品は「spec とデッキの schema に入れる」ところまでが core の作業で、MCP で使えるようにするのは、MCP のリポジトリで core を上げる作業になる。ただし ADR 0058 D7 の `columns` と同じく、MCP 側では、スライドごとの見本の絵と重さの見積もり(図の数を数える)を `areas` に合わせて直す作業も要る。

## 決定

### D1: デッキのスライドに領域の割り付け `areas` を足す

`slides[]` に、`columns` と並ぶ別の書き方として `areas` を足す。CSS の grid-template-areas と同じ書き方にする(ADR 0069 の `areas()` に揃える)。

```json
{"title": "…", "areas": ["main side", "strip strip"], "cols": [7, 3], "rows": [3, "auto"],
 "cells": [{"area": "main", "figure": {…}}, {"area": "side", "figure": {…}, "caption": "…"}, {"area": "strip", "text": "…"}]}
```

- **名前と上限**: テンプレートの読み方と名前の決まりは `parseAreaTemplate`(`lib/areas.ts`)をそのまま使う。誤りの文は、board と同じく先頭の `areas(template):` を外し、`slides[i].areas` の場所を付ける。すべて `.` の行の案内(`rowGap` を勧める)は、デッキでは「その行を消す」に書き換える(名前は英字で始まり、英数字・`_`・`-`。`.` は空き。1 つの名前は長方形に並ぶこと。1 つの軸で 12 本まで)。セルは 1 枚で 8 つまで、そのうち図のセルは 4 つまで(1 枚の配置の試行の回数を抑える。ADR 0094)。
- **セルの中身**: `columns` の段と同じく `figure` か `text`、図には `caption` を付けられる。図の `.ts` / `.json` の参照(`lib/deck-file.ts`)も段と同じに使える。
- **テンプレートとセルの対応**: `cells` はリストで、各項目は `area`(テンプレートの名前)を持つ。テンプレートの名前ごとに、`cells` にちょうど 1 つの項目が要る。テンプレートに無い `area`、同じ `area` の 2 つ目は誤り。(名前をキーにしたオブジェクトにしないのは、spec の schema の仕組み(`lib/spec-kit.ts` の `JsonSchema`)が名前の決まっていないキーを表せないため。)`cols`・`rows` の長さは、テンプレートの列と行の数に等しいこと(board の検査と同じ。`lib/spec-parts/board-definition.ts`)。
- **比**: `cols` は正の数(0.1〜100)だけ(`"auto"` は無い。`columns` の `auto` の探索は 2〜3 段の表を使うもので、12 本には広げない)。省くと等分。`rows` は正の数か `"auto"`。
  - `"auto"` の行の高さは、その行の中だけにある文字のセルのうち、いちばん高いものの高さ。その行の中だけにある図のセルがあれば誤り。その行の中だけにある文字のセルが無い行に `"auto"` は誤り。上の行から続いてきた(行をまたぐ)セルは、`"auto"` の高さを決めない。
  - `rows` を省くと、その行の中だけにある文字のセルだけからなる行は `"auto"`、ほかの行は残りを等分する。
- **すき間**: セルの間は 24px(`columns` の `COLUMN_GAP` と同じ)。
- **文字の大きさの揃え方**: `columnScale`(`each` | `same`)をそのまま使う。
- **セルの図の大きさ**: セルは、その幅と高さを持つ段と同じに扱う(ADR 0059 の段の幅での配置と `fillSearch`、ADR 0085 の小さい文字の警告。`lib/deck-spec-core.ts` の `columnSpec`)。幅が 940 を超えるセルは、スライドの `figure` 1 つのときと同じく広い幅(`wideWidths`)も試す(`chooseColumns` の 940 の制限は、セルには当てない)。図はセルの上に寄せ、左右は中央に置く(`figure` 1 つのときの上下の中央寄せはしない)。
- **ほかの欄**: `areas` は `figure` とも `columns` とも同時に書けない。表紙(`cover`)には置けない(`NOT_ON_COVER` に足す)。`callouts`・`source`・`notes`(話す人のメモ)は今までどおり使え、領域の下に並ぶ。「題名・図・段のどれかが要る」の誤りの文に `areas` を足す。
- **順序**: セルの順は `cells` に書いた順。PPTX の図形の番号の振り直し、SVG の id の接頭辞、読み上げの順、図の参照の番号は、この順に従う。誤りの場所は `slides[i].cells[k].figure…` と書く。
- **PPTX**: 段と同じく、セルの図はネイティブの図形(編集できる図形)にし、id は振り直す。文字のセルはテキストの枠。
- 文字のセルは、段の文字と同じ描き方(色の帯は付けない)。
- **`fit`**: `fit: 'width'` は段と同じく、セルごとに当てる(1.25 倍まで)。
- `cols`・`rows`・`cells` は `areas` なしでは誤り。表紙では `areas` と一緒に誤り(`NOT_ON_COVER`)。`"auto"` の行とすき間で高さを使い切り、ほかの行の高さが 0 以下になるときは、足りない高さを添えた誤りにする。

**`columns` を広げる案を取らない理由**: 段の入れ子と全幅の帯を `columns` に足すと、ADR 0058 で却下した入れ子と同じ問題になる(どこまで入れ子にするか、幅の計算が二重になる)。2 次元の割り付けは、名前で書く形のほうが読みやすく、検査もしやすい。`columns` はそのまま残す(Q4)。

### D2: 同梱のアイコンを持ち、spec の部品の項目に `icon` を足す

- **同梱のアイコン**: 汎用の 14 個を、このリポジトリで描き起こして同梱する(Q1)。名前は `person`・`robot`・`monitor`・`browser`・`mail`・`calendar`・`folder`・`file`・`clock`・`note`・`pin`・`key`・`gate`・`dial`。
  - 形式は今の `IconGlyph`(24×24 の `body`)。`body` は線を引く `<path d>` だけで作り(`<circle>`・`<rect>`・`<line>` は使わない。PPTX の自由図形に写せるように)、`fill="none"`・`stroke="currentColor"`・線の太さ 2 を書く。`iconSvg` は `body` の `currentColor` を tone の色に置き換えるので(`lib/icon-svg.ts`)、`iconSvg` は変えない(既存のアイコンのバイト列が変わらない)。
  - 帰属は `license: 'bundled'`(リポジトリと同じライセンス)。
  - 置き場所は独立したモジュール(例 `lib/icons-bundled.ts`)。`icon` を受け取る部品だけが読み込み、ほかの部品のバンドルは大きくならない。予算を上げるときは、今までどおりオーナーの承認を取る。
  - `icons add` で同梱の名前を入れると、同梱のものを隠すと警告する。`icon.has` に `bundled` の種類を足す。「svg-diagram はアイコンを同梱しない」というコメント(`lib/icons.ts`・`lib/icon-store.ts`)を直す。
  - 絵文字の名前(`icon.emoji('key')` など)とは別のものであることを README に書く。
- **spec の純粋さと仕組み**:
  - DSL の関数(`box`・`states` / `flowchart`・`swimlane`・`sequence`・`steps`)は、渡された `iconGlyph` があればそれを使い、無いときだけ `resolveIcon(name)` を呼ぶ(今は常に `resolveIcon` で上書きしている。`lib/dsl/box.ts` など)。そのために `iconGlyph` を `BoxOpts`・`StepItem` などの受け付ける項目に足す(`box()` は知らない項目を断るので、`BOX_KEYS` にも足す)。README には書かず、内部用(spec が使う)とコメントに書く。
  - spec の部品は、同梱の表(`lib/icons-bundled.ts`)から引いた glyph を `iconGlyph` として渡す。`svg-diagram.icons.json` は読まず、MCP の Worker(ファイルを読めない)でも `icon.use()` は要らない。
  - TS の DSL で、プロジェクトに無い名前を同梱の表から引く(プロジェクトのアイコンが同じ名前で勝つ)のは、`resolveIcon` の「見つからないとき」の受け皿として、Node の入口(`lib/dsl.ts`)が同梱の表を登録する形にする。`lib/icon-registry.ts` は同梱の表を import しない(`lib/bands/box.ts` から多くの部品のバンドルに入るため)。ブラウザの入口(`lib/web.ts`)は登録しない(ブラウザのバンドルの予算のため)。ブラウザの TS の DSL で同梱のアイコンを使うときは、spec を使うか `icon.use()` で入れる。README にそう書く。テストで、`person` を入れたプロジェクトの中と外で、同じ spec が同じバイト列になることを見る。spec の schema の `icon` は 14 個の名前の enum。
- **付ける所(今の DSL の `icon` の置き方をそのまま spec に出す)**: `steps` の項目(`lib/steps.ts`)、flowchart のノード(`STATE_ICON`。判断の◇・開始と終了の印には付けない)、swimlane の手順(`cols: 'auto'` は `TASK_ICON`、列を書いた形は箱のアイコン。イベントとゲートウェイには付けない)、sequence の参加者(`SEQ_ICON`)、board の箱(`FIELDS.box` に `icon` を足す。`renderBoxIcon`)。色は置かれた所の tone に従い、`iconTone` は spec に出さない。`versus`・`quadrant`・D5 のカードのアイコンは、それぞれの段(U5・U6)で足す。
- **PPTX**: アイコンはパスから自由図形(`custGeom`。`lib/pptx/svg-path.ts`。塗りなし、線の太さは 2×大きさ/24)にして描く。
  - `lib/pptx/box-band.ts`(箱のアイコンを描かない)と `lib/pptx/states-band.ts`(アイコンがあると図全体を絵にする)を直す。
  - swimlane と sequence は SVG から図形に写す経路(`lib/pptx/svg-shapes.ts` の `svgShapesXml`)を通る。これは知らない属性(`transform` など)があると全体を絵にするので、`data-icon` の付いた `<g>` の平行移動と拡大を読めるようにする(`iconSvg` の出力は変えない)。
  - アイコンのセットから入れたプロジェクトのアイコン(`d` の形。`iconSvg` は `<path d transform fill data-icon>` を出す)も読み、塗りの自由図形にする(`fill-rule="evenodd"` なら偶奇の塗り)。
  - 写せないプロジェクトのアイコン(`<path d>` 以外を含む `body`、グラデーションなど)は、今までどおり図全体を絵にし、警告を出す。

### D3: 図のノードを指す番号つきの説明 `annotations`

(デッキの `notes` は話す人のメモなので、名前は `annotations` にする。)spec の図に、図全体の `annotations` を足す。

```json
{"annotations": {"side": "right", "items": [{"target": "node-id", "text": "…"}]}}
```

- `target` は図の中の id。今 id を外に出す(`anchors` を持つ)部品は flowchart と swimlane などに限られるので、指せる部品は U4 で改めて決める。番号 ①〜⑨ は書いた順に振り、対象の角に番号の板を、`side` の列に説明を置く。
- 置き方は ADR 0093 の横の列(`notes: 'right' | 'left'`)の作りを使う(列の中で、対象の高さに近い所から順に積む)。
- 対象が無い id は誤り。10 個以上は誤り(番号の板が読めなくなる)。

### D4: 矢印の上の承認の札 `approval` と、担い手の色分け `owners`

(レビューを受けて、名前を `check` から `approval` に、`roles` / `role` から `owners` / `by` に変えた。`role` は原因ツリーの欄と凡例の鍵 `role:*` が使っている。`check` は CLI の `check` と紛れる。)

(実装のときに、名前を `actors` から `owners` に変えた(オーナーの決定 2026-12-11)。sequence の部品では `actors` が既に参加者の一覧のキーで、同じ部品に 2 つの意味が重なるため。ノードの `by` はそのまま。)

- **担い手 `owners`**: 部品ごと(flowchart・swimlane・sequence・steps)に `owners: [{id, label, tone}]`(2〜4 個)を書き、ノード(sequence は参加者、steps は項目)に `by: <id>` を書く。
  - `tone` は `BOX_TONE` から `plain` を除いたもの。2 つの担い手に同じ tone、または同じに見える tone(`accent` と `new` は塗りも枠も同じ)は誤り。`label` は必須(図の言葉で書くので、英語の既定の文字は要らない)。
  - `by` のあるノードは担い手の tone で塗る。ノードに `tone` も書いてあれば `tone` が勝つ(原因ツリーの役割と同じ。`lib/cause-roles.ts`)。
  - 凡例は鍵 `owner:<id>` で、`label` の文字で載せる。帯は `by` を持ち、凡例の集計(`usedNotation`)はそれを読む。担い手の色で塗ったノードは `tone:<t>` に数えない(実装のレビューで変えた: 担い手の無い箱が同じ tone を使うと、その意味の行が消えるため。見本が同じに見えるときは `legend-swatch-identical` が警告する)。`legend: false` なら載せない。
  - 1 つの図の中で、同じ id の担い手を別々の部品に書くときは、`label` と `tone` が同じであること(違えば誤り)。
  - 例: `owners: [{"id": "ai", "label": "AI の作業", "tone": "accent"}, {"id": "human", "label": "人の確認", "tone": "changed"}]`。
- **承認の札 `approval`**: `{label, icon, by, tone}`。`label` は必須で 1 行・16 文字まで。`icon` の既定は `gate`(D2)。色は `tone`、なければ `by` の担い手の tone、なければ `changed`。
  - 札は、その部品で矢印のラベルが受ける検査をそのまま受ける(ノードと重ならない、ラベルどうし重ならない)。札の大きさは、アイコンの高さを含めて間隔の計算に入れる。
  - 1 本の矢印に `label` と `approval` の両方は誤り(札が文字を持つ)。`label` が必須の部品(sequence)では、`approval` があれば `label` を省ける。
  - `by` に `owners` に無い id を書くと誤り(`owners` が無いときも誤り)。
  - **flowchart**: `edges[i].approval`。札は今のラベルの札と同じく、矢印の中ほどか近くの空いた所に置き、`labelBoxes` に入れる(`lib/states.ts`)。横向きの層の間隔は札の幅で、`dir: 'down'` の層の間隔(今は 72 で固定)は札の高さが入るように広げる。
  - **swimlane**: `flows[i].approval`。`cols: 'auto'` ではラベルと同じに置き、`labelBoxes` に入れる。列を書いた形では今の流れのラベルと同じに置き、札が入らないときは `colGap` を広げるよう案内する誤りにする。
  - **sequence**: メッセージ(spec の `steps[i]` のメッセージの形)の `approval`。メッセージの形の必須は「`from`・`to` と、`label` か `approval` のどちらか」に変える。番号(`n. `)は札の文字の前に付ける。札は今のラベルの場所(矢印の上)に置き、その行の高さは札の高さで計算する(`lib/layout-sequence.ts` の `labelH` を札の高さにする)。自分への呼び出しには付けられない。
  - **steps**: 矢印が項目の間にしか無いので、`approvals: [{after, label, icon, by, tone}]`(`after` は前の項目の番号)。札は項目の間の矢印の上に置く。steps の行は間隔が 1 つなので、すべての間隔を、いちばん広い札の幅まで広げる(矢印のラベルの `gapForLabels` と同じ形)。**→ 後の「D4 の見直し」で、札のある間隔だけを広げるよう置き換えた。**広げると項目が最小の幅(`MIN_CHILD_W`)を下回るときは、要る幅を添えた spec の誤りにする(黙って元の間隔に戻さない)。`loopBack` には付けられない。`focus`・`highlight` は `by` より勝つ。
  - **PPTX**: 札はネイティブの角丸の四角と文字(とアイコンの自由図形)にし、コネクタの上に重ねる。
  - 暗い表示では、tone の色の決まり(`toneStyle`)に従う。

### D5: 1 日の時間軸の上下のカード(`timeline` の数値の形の拡張)

- `cards: [{at, side: 'above' | 'below', title, parts: [string, string], icon}]`。軸の上と下に、時刻の位置からカードを出す。カードは 2 段(上の段と下の段)に分けて描く。
- `pins: [{at, label, side}]`。軸に刺したピンの形の印。
- 同じ側のカードが重なるときは、段をずらす(今の `events` の段の決め方を使う)。

### D6: `quadrant` の項目に `badge` と `note`、図に `takeaways`

- `items[].badge`(短い文字の札。tone つき)と `items[].note`(1 行の小さい文字)。印の近くに、ほかの項目と重ならないように置く。
- `takeaways: [string]`(5 つまで)。図の右に、番号つきの欄として置く。

### D7: ダイヤルの部品 `gauge`

- `gauge({stages: [{label, tone}], value, label})`。3〜5 段の半円の目盛り、`value`(0 から段の数までの連続した数)の位置に針、各段の名前を目盛りの外に置く。
- spec の部品として足す。

### D8: 大きな数字の部品を spec に出す(`stats`)

- spec の部品 `stats: {items: [{value, label, tone}], source, separator}`。2〜4 個の大きな数字を横に並べ、`separator: 'vs'` なら間に「対」を置く。`source` は下に 1 行の出典。TS の `stat()` と同じ描き方を使う。

### D9: `versus` の項目にアイコンと、散らかった側の描き方

- `versus` の項目に `icon`(D2)と `group`(右側をフォルダごとにまとめる)を足す。
- 各側に `style: 'messy' | 'tidy'`。`messy` は、項目を少しずつ(±3°まで)傾け、位置をずらし、色を落とす。傾きは決まった並びで、毎回同じ絵になる。
- 検査は軸に沿った矩形で見るので、傾けた項目は、傾けた矩形を囲む矩形で見る(重なりを少し多めに見る)。

## オーナーに決めてほしいこと

- **Q1(アイコン)**: 同梱するアイコンを、このリポジトリで描き起こすか(D2 の案)。外部のセット(MIT や Apache のもの)を写す案もあるが、帰属表示と版の管理が要る。
  - **オーナーの決定(2026-12-11)**: 自前で描き起こす。
- **Q2(範囲)**: 全部を進めるか、依頼の順の 1・2・4 を先にするか。
  - **オーナーの決定(2026-12-11)**: 1・2・4(U1〜U3)を先にする。U4〜U6 は後で改めて決める。
- **Q3(MCP)**: core を main に入れたあと、MCP のリポジトリで core を上げて公開してよいか。
  - **オーナーの決定(2026-12-11)**: 公開の前に、毎回オーナーに確認する。
- **Q4(`columns` との関係)**: `columns` をそのまま残し、`areas` を別の書き方として足す(D1 の案)でよいか。
  - **オーナーの決定(2026-12-11)**: `columns` は残し、`areas` を別の書き方として足す。

## 作業の順

- U1: D1(デッキの `areas`)
- U2: D2(同梱のアイコンと spec の `icon`)
- U3: D4(承認の札と担い手の色分け)
- (ここから後は、U1〜U3 のあとで改めて決める)
- U4: D3(番号つきの説明)
- U5: D8(`stats`)、D7(`gauge`)
- U6: D6(`quadrant`)、D5(時間軸のカード)、D9(`versus`)

各段は、DSL・spec の schema・例(`examples/`)・README と skills の説明・テストを揃えてから PR にする。

## テスト方針

- 各部品の例を golden(`examples/out`)に入れ、`lint --strict` が通ること。
- **変わらないこと**: `figure`・`columns` のデッキと、`icon`・`owners`・`approval` を使わない spec は、バイト列が変わらない(ADR 0058 D8 と同じ)。
- **D1**: セルの大きさと位置、`"auto"` の行、広いセル。誤り(名前・軸の本数・セルの数・図のセルの数、`areas` と `figure` / `columns` / 表紙の同時指定、セルに `figure` と `text` の両方、誤りの場所の書き方)。PPTX のセルごとのネイティブの図形と id。最悪の大きさの `areas` のスライドが ADR 0094 の CPU の予算に収まること。
- **D2**: 同梱の名前の一覧、未知の名前の誤り、spec の純粋さ(上のバイト列のテスト)、TS ではプロジェクトのアイコンが勝つこと、暗い表示と `auto` の表示、各部品の PPTX(アイコンがあってもネイティブの図形。swimlane と sequence を含む)、写せないプロジェクトのアイコンの警告。
- **D4**: 札がほかの要素と重ならないこと(各部品のラベルの検査)、`label` と `approval` の同時指定の誤り、sequence の `label` の省略、swimlane の入らないときの誤り、steps の札のある間隔だけが広がり札の無い間隔は変わらないこと(「D4 の見直し」で置き換え)と、入らないときの誤り、`by` の未知の id の誤り、担い手の凡例(`legend: false`、同じ tone の `tone:*` を載せない、部品をまたいだ食い違いの誤り)、`tone` が勝つこと、同じ tone の誤り、暗い表示、各部品の PPTX。
- 生成した schema(`schema/spec.schema.json`・`schema/deck.schema.json`)を作り直し、ずれがないこと。
- バンドルの予算(`scripts/check-package-bundles.ts`)を超えないこと(超えるならオーナーの承認)。

## U3 の続き: 承認の札 `approval` の実装(steps)

`owners` と `by` は先に入った(#599)。承認の札は部品ごとに置き方が大きく違うので、D4 の 4 つの部品を分けて入れる。この段は **steps の `approvals`** と、4 つの部品が使う札の共通の部分だけ。flowchart の `edges[i].approval`、swimlane の `flows[i].approval`、sequence のメッセージの `approval` は、この共通の部分を使って後の段で足す(D4 の決定は変えない)。

### 実装のメモ

- **共通の部分**: `lib/approval.ts`(検査・札の大きさ・色の決め方)、`lib/emit-approval.ts`(SVG)、`lib/pptx/approval.ts`(PPTX)、`lib/spec-approval.ts`(spec の schema の `label`・`icon`・`by`・`tone`)。後の 3 つの部品はこれを使う。
  - 札は、角丸の四角(tone の塗り・枠・破線。箱と同じ `resolveBoxStyle`)、左にアイコン、右に太字の 1 行。文字の大きさは注記(`roles.note`)、アイコンは注記の 1.15 倍(16px 以上)。大きさは 4px の格子に合わせる。
  - 札の色は `tone` → `by` の担い手の tone → `changed`。`tone` は箱の tone(solid を除く。`plain` と `c1`〜`c6` も使える)。
  - 既定のアイコン `gate` は、`lib/icon-gate.ts` に分けて持つ(`lib/icons-bundled.ts` もここから読む)。札のある図が、ほかの 13 個の同梱のアイコンを運ばないため(ブラウザのバンドルで約 1.6 KB)。TS では `icon` に入れたアイコンの名前も書け、プロジェクトのものが勝つ(D2 と同じ)。spec では同梱のアイコンだけ(`iconField`)。
  - `label` の 1 行は、spec では文字の検査(制御文字の誤り)が、TS では `approvalChip` が見る。
- **steps**: `approvals: [{after, label, icon, by, tone}]`。行(`RowBand`)に札を持たせ、`layoutRow` が置く。
  - 間隔(「D4 の見直し」で置き換えた): `approvalGap` が、いちばん広い札の幅に、札の前の線 12px と後ろの線と矢じり 24px(矢じりは 17.5px)を足した幅を、行のすべての間隔にする。D4 の `gapForLabels` と同じ形だが、矢印のラベルの前段(`prepareConnectorGaps`)は通らず、`layoutRow` の中で計算する(行の幅が決まってから分かることだけで決まるため)。
  - 入らないとき: 項目が 80px(D4 の `MIN_CHILD_W`)を下回るなら、要る行の幅を添えた誤りにする。spec では `parts[i]` の誤りになる。
  - 札は、その矢印の線の見える所(前の 12px と後ろの 24px を除いた所)の真ん中、行の高さの真ん中に置く。矢印の上に重ねて描く(SVG も PPTX も矢印の後)。
  - 札だけが色を取る担い手(箱はその担い手を使わない)も、`owners` に入れて凡例に載せる。札の `tone` が自分の色なら載せない(箱の `tone` が勝つときと同じ)。
  - 誤り: `after` が 1〜(項目の数 − 1) の外、同じ矢印に 2 つ、`arrows: false`、`by` が担い手に無い(担い手が無いときも)、`label` が空・17 字以上・改行入り、`tone` が箱の tone でない。
  - `reveal` の段では、札は前後の両方の項目が出てから出る(矢印と同じ)。暗くした行(`dim`)では、札も muted で描く。
  - 内容の一覧(`inventory`)には、札を矢印のラベル(`text`)として入れる。
- **PPTX**: 札は、文字を持つ角丸の四角とアイコンの自由図形をグループにし、行の矢印の後ろに置く(矢印の上に重なる)。アイコンが図形にできない(プロジェクトのアイコンに円などがある)ときは、箱のアイコンと同じく、その行を絵にする。
- **例**: `examples/approval-steps.ts`(見積書の下書きから送付までの 5 つの手順。「機械が照合」の後に人の確認の札)。940px の文書の図に 5 項目では、2〜3 字の札が目安になる(4 字の「人が確認」は 912px 要り、900px の行に入らない)。
- **予算**: 札の描き方・置き方・検査が、行(`row`)と steps を使うバンドルに入る(`./browser` で約 4.2 KB、`Steps` で約 3.9 KB)。超えた予算だけを測定値 +300 に上げた(`scripts/check-package-bundles.ts`・`bundle-budget.json`。「ADR 0096、要オーナー承認」)。

### レビューで直したこと(steps の承認の札)

実装の差分を Opus に見てもらい、確かめられた指摘を直した。札を使わない図のバイト列が変わらないことも、レビューで確かめた(`steps` / `row` を使う 31 の例)。

- **`fill: true` のスライドで、1 倍なら入る札が誤りになった**: 文字の倍率を探す `findFillScale` は、数式の「幅に入らない」誤りだけを「この倍率は大きすぎる」と受け取り、ほかの誤りは投げ直していた。札が入らない誤りを、新しい `TooWideError`(`lib/too-wide.ts`)にし、倍率の探索がそれも「大きすぎる」と受け取るようにした。
- **担い手 `owners` の形の誤りより先に札を見て、`TypeError` になった**: `owners` を確かめてから札を見る順にした。
- **スポットライトで暗くした 2 つの手順の間の札が、自分の色のままだった**: 前後の手順の両方が暗いときは、札も暗く(muted で)描く(SVG と PPTX)。片方が明るい札はそのまま。
- **検査が札を見ていなかった**: 札の文字の大きさを `textSizes` に、札の矩形を検査の矩形(`verify.rects`)に入れた。札に文字の大きさ(`size`)を持たせ、内容の一覧(`inventory`)の文字の大きさも、高さから逆算せずにそれを使う。

## D4 の見直し: steps の札は、札のある間隔だけを広げる

### 何が困ったか

steps の札は、D4 のとおり**行のすべての間隔**を、いちばん広い札の幅まで広げていた。担い手と `loopBack` のある 5 つの手順に、2 字の札を 1 つ(`after: 4`)だけ置いた図で、札の無い 3 つの間隔まで広がり、5 つの箱がどれも細くなった。題名は 1 行 3〜4 字に折れ、`text-narrow-wrap` の注意が出た。940px の文書の図でも、デッキの幅の探索でも同じで、札を置く前より読みにくい図になった。

### なぜ間隔が 1 つだったか

- D4 の steps の決め方は、3 回目のレビューの M12(`docs/adr/0096-opus-review-round3.md`)の案 (a)「すべての間隔を、いちばん広い札まで広げる(`gapForLabels` と同じ形)」を採ったもの。案 (a) を選んだのは、間隔ごとの幅には「共有の行の置き方(`rowChildGeometry`)に間隔ごとの計算が要る」からで、できないからではなかった。札がそろって見えること(同じ長さの矢印)も理由だった。
- 行の置き方(`rowChildGeometry`)は、間隔を 1 つの値として受け取る。`cols` の行は、同じ `cols` の行どうしで列の縁をそろえるため、間隔が 1 つでなければならず、`registerRowSlots` の列の錨(`id#2` など)もこの間隔から計算する。
- 矢印のラベルの `gapForLabels` は、この形に合わせて「行の間隔を 1 つの値として広げる」。
- 一方、M12 の「行の矢印も 1 つの間隔から引く」は誤りだった。矢印も札の位置も、置いた箱の位置から計算する(`layoutRow`)。`cols` の無い行の錨(`id#n`・`id#a-b`)も置いた箱から作り、`loopBack` の戻る線は `id#n:bottom` だけを使う。SVG・PPTX・スポットライト・`reveal` も、箱の位置と番号だけを見る。置いた後の行は間隔の値を持たない(`LaidOutRow` に `gap` は無い)。

steps の行は `cols` を持たず、`justify: 'stretch'` で同じ flex の箱を並べるだけ(`id` も持たないので `gapForLabels` は宣言の `gap` を返す)なので、間隔が 1 つである必要は無い。

### 決めたこと

- 札のある間隔だけを、その札の幅と矢印の腕(前 12px・後ろ 24px)まで広げる(4px の格子に切り上げ。格子の配り方で 4px 広くなることがある)。札の無い間隔は今の幅(`gapForLabels` が返す幅。steps では宣言の `gap`)のまま。今の間隔で札が入るなら、どの間隔も広げない。
- 札ごとに自分の幅を使う。幅の違う 2 つの札では、間隔と矢印の長さが違ってよい(札をそろえて見せるより、箱の幅を守る方を取る)。
- 置き方: 広げる分の合計を行の幅から引いて、今までと同じ `rowChildGeometry` で箱を並べ、札のある間隔より右の箱を、それまでに広げた分だけ右へずらす。箱の幅は今までどおり格子で切った幅(差は 1 目まで。ずらした後は、その差の左右の対称は行の真ん中からずれる)で、広げる分は 4 の倍数なので、どの箱も 4px の格子にのる。
- 入らないとき: 箱が 80px を下回るなら、今までどおり要る幅を添えた誤り(`TooWideError`。スライドの倍率の探索は、これを「大きすぎる」と受け取る)。要る幅は、札の無い間隔を広げない分だけ小さくなる。誤りの文は、広げる間隔ごとの幅を書く。
- `cols` を持つ行には札は付かない(札を持てるのは steps の行だけで、steps は `cols` を持たない)。念のため `cols` の行は今までどおり 1 つの間隔で置く。`id` を持つ箱の `row` に札が付くようになったら、`gapForLabels` の「箱が細くなりすぎるなら広げない」検査と、この検査を合わせる必要がある(今は起きない)。
- 札を矢印の上か下に置き、間隔を広げない案は採らない。札は 16 字で 260〜300px にもなり、16px の間隔の上に置くと両隣の箱に重なる(行の高さを足し、引き出し線を引くことになる)。行の下は `loopBack` の戻る線の通り道で、今回困った図はまさに `loopBack` を持つ。間隔ごとの幅は問題なく作れるので、札は矢印の上のまま(D4 の見た目を変えない)。
- 札の無い図の出力は変わらない(札が無ければ、この計算は通らない)。札のある golden(`examples/approval-steps.ts`)は、札の無い間隔が元の幅に戻って変わる。例 `examples/approval-steps-loop.ts`(戻る線のある 5 つの手順に、札 1 つ)を足した。
- 置き換える記述: D4 の steps の「すべての間隔を、いちばん広い札の幅まで広げる」、テスト方針の「steps のすべての間隔が広がること」(→「札のある間隔だけが広がり、札の無い間隔は変わらず、錨と `loopBack` が箱について動き、入らないと要る幅の誤り」)、U3 の続き(steps)の実装のメモの「間隔」。コードの説明(`lib/steps.ts`・`lib/types/containers.ts`・`lib/spec-parts/steps.ts`・schema・README・SKILL.md)も直した。
