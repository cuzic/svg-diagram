# ADR 0087: `cloud` の箱と前提の見た目（`tone`・札・破線の枠）

- 状態: **実装済み**（U1 #513、U2 #514、U3 #515、U4 本 PR。Opus レビュー round 1 の M1・M2・m1〜m11 を反映済み。Q1・Q2・Q3・Q4 は決める人が答えた（下）。リリースは決める人の承認待ち）
- 日付: 2026-11-29
- 基点: `origin/main`（d82b038f。ADR 0086 U2 まで）
- 関連: ADR 0081（木の `tags` と `edge`。札の型・寸法・色の表・`pillSvg` の使い方をここから借りる）、ADR 0080（帯の定義、tree shaking、D2b の `.type ===` ラチェット）、ADR 0045（`svg-diagram/browser`）、ADR 0069（`partCatalog`）、ADR 0071（JSON Schema）、ADR 0027 / 0054（PPTX）
- 範囲外: 矢印（`ab` … `dd`）ごとの線の見た目。`conflictLabel` の見た目。前提の `injection` だけに別の見た目を付けること（Q1）。`cloud` の説明文（`<desc>`。今も出していない）。`a11y-text-contrast` が札を検査すること（ADR 0081 D4 と同じく範囲外）
- 例のデータはすべてこの ADR のための作り話（「製品を成功させる」「品質を確保する」「推測」など。`examples/toc-cloud.ts` と同程度の汎用の文言）

## 背景

会議の記録から対立解消図（`cloud`）を LLM で起こす利用者から、次の依頼があった。

- 箱 A・B・C・D・D' と、前提（`assumptions`）の 1 つずつに、「会議で言われたこと」と「LLM が推測して補ったこと」を見分ける印を付けたい。
- 理想は、推測した要素を **muted の色 + 破線の枠** にすること。今は文の頭に「〔推測〕」と書いて見分けているが、これを消したい。
- ADR 0081 で木の項目に付けた札（`tags`）を、ここでも同じ形で使いたい。

今のコード（基点で確認）:

| 要素 | 今できること | 足りないこと |
|---|---|---|
| 箱（`CloudBox`、`lib/types/diagrams.ts:333`） | `{text, id?, tone?}`。`tone` は `BoxTone` の 7 つ（`lib/dsl/cloud.ts:18-21`）。`muted` は灰色の塗り・灰色の枠・灰色の文字 | 破線の枠。札 |
| 前提（`CloudAssumption`、`:336-341`） | `{on, text, injection?}` | 見た目が何もない（番号・本文・注入の行・矢印の上の番号の色は固定。`lib/cloud.ts:81-118`、`lib/emit-cloud.ts:8-24`） |
| JSON spec（`lib/spec-parts/cloud.ts:10-14`） | 箱は**文字列だけ**（`text(...)`）。`tone` も書けない | 箱の `tone`、破線、札。前提の `tone`、札 |
| PPTX（`lib/pptx/bands.ts:28`） | `cloud: 'image'`（SVG を絵として貼る） | なし（SVG に出れば PPTX にも出る） |

条件（ADR 0081 と同じ）:

- `svg-diagram/browser` で使えること（Node 専用の依存を入れない）。
- 利用者は出力 SVG を要素・属性の許可リストで検査している。**新しく出す属性と値を一覧にする**（D6）。
- 書かなければ、今の出力と**同じバイト列**になること（D8）。

### `tone: 'removed'` で足りないか

`removed` は塗り `code`・枠 `muted`・文字 `muted`・**破線**（`lib/tokens.ts:118`）で、見た目は「muted + 破線」にほぼ等しい。しかし名前の意味が「削除された」（差分の図の語）で、推測とは違う。muted の箱に枠の線種だけを足す方が、意味と見た目を別々に選べる（`box({dashed})` と同じ考え）。却下した案に書く。

## 決定

### D1: 箱に `dashed` と `tags` を足す

```ts
// lib/types/core.ts（ADR 0081 の TreeItem['tags'] の要素に名前を付けるだけ。TreeItem の型は変わらない）
export type ItemTag = string | {text: string; tone?: TagTone};

// lib/types/diagrams.ts
export type CloudBox = string | {
  text: string; id?: string; tone?: BoxTone;
  /** ADR 0087: 枠を破線にする（true）/ 実線にする（false）。書かなければ tone の既定（danger・removed は破線、他は実線）。box({dashed}) と同じ。 */
  dashed?: boolean;
  /** ADR 0087: 札（最大 2 つ。1 つ 4 文字まで。cloud の箱は幅が決まっているので ADR 0081 より小さい）。 */
  tags?: readonly ItemTag[];
};
```

- **`dashed`** は `box()` / `group()` の `dashed?: boolean`（`lib/types/text-bands.ts:55-56`）と同じ名前・同じ意味にする。描くのは既存の `renderBoxRect`（`lib/emit-box-frame.ts:14-20`）の `dashed`（`resolveBoxStyle` の `dashedOverride`）で、出る属性は `stroke-dasharray="6,4"`。新しい描き方は足さない。
  - `dim`（`diagram({spotlight})` で暗くした帯）の箱は今、点線（`2,5`）の枠になる。`dashed: true` の箱は `dim` でも破線のまま（`renderBoxRect` の今の優先順。`style.dashed` が先）。`dashed: false` の箱は `dim` で点線になる（今と同じ）。
- **`tags`**: ADR 0081 D4 の形・寸法・色をそのまま使う（上限だけ小さくする。下の「札の数と長さ」）。
  - 置き場所: 箱の中の最上段に札を横に並べた 1 行（中央寄せ）。その下に「A：本文」が続く。
  - 寸法: `tagMetrics(roles)`（`lib/tree.ts:42-45`）。測るのは `measureNode` の `opts.tags`（`:68-87`）、本文の位置は `nodeRuns` の `tagRowH`（`:90-96`）、札の置き場所は `placeTags`（`:99-104`。今は非公開なので export する）。どれも木と同じ関数を呼ぶ。
  - 箱の高さ: B・C・D・D' は今どおり 4 つの中の最大の高さにそろう（`lib/cloud.ts:52`）。**B〜D' のどれかに札があれば、4 つとも札の行の高さ（`tagRowH`）を上に空け**、本文の位置を行の中でそろえる（札のない箱は `nodeRuns` に同じ `tagRowH` を渡すだけで、札は描かない。round 1 m2）。A は今どおり自分の高さで、A の札は A だけを高くする。
  - 箱の幅: 今どおり 5 つの箱の最大の幅にそろう（`:52`）。札の行が広い箱があれば 5 つとも広がる（`measureNode` は札の行の幅 + 2 × `PAD_X` より狭くしない）。
  - **札の数と長さは cloud では ADR 0081 より小さくする（round 1 M1）**: 箱 1 つに**札 2 つまで、1 つ 4 文字（コードポイント）まで**。既定の幅（golden の `toc-cloud` で `colW` = 218、札の行に使える幅は約 190px）で、4 文字の札 2 つ（72 + 6 + 72 = 150px）は必ず収まる。「推測」「要確認」「仮説」のような印に足りる。前提の札も同じ上限（D2）。
  - それでも広がって収まらない場合（大きなキャンバスで札の文字が大きいときなど）のエラーは、**札が原因のときだけ**投げる（round 1 M2）: 札を除いた箱の幅で計算した今の `gap` が `CLOUD_GAP_MIN`（110）以上で、札を含めると 110 未満になるときだけ。今でも `wrap: 'bunsetsu'` では本文の幅が `colW` の 1.5 倍まで広がり（`lib/tree.ts:74-77`）、`gap` が 110 未満の図が描けているが、それは今どおり描く（D8）。エラーで名前を出す箱は、札の行がいちばん広い箱。
  - 色: ADR 0081 D4 の表（`treeTagColors`、`lib/emit-tree.ts:18-23`）。箱の `tone` を「項目の tone」として使う。`dim` → 項目の `tone` が `muted` → 箱の塗りと札の塗りが同じ色（反転）→ ふつう、の順。cloud の箱は `solid` / `solid-danger` を取らないので、反転は `diagram({tones})` で塗りを札と同じ色にした場合だけ起きる。
  - 描く順: 箱の `rect`（5 つ）→ 札の `rect` と `text` → 文字（今の `out.texts`）→ 矢印の上の番号。札の `rect` に `data-node` は付けない（cloud の箱にも今 `data-node` はない）。
  - `labelBoxes`（`:91`）と `anchors`（`:89`）は箱全体のまま。札は `texts` に入れない（ADR 0081 D4 と同じく、`LaidOutCloud.nodes[i].tags` に持つ）。

推測した箱の書き方（依頼者の理想）:

```ts
cloud({
  a: '製品を成功させる',
  b: '品質を確保する',
  c: {text: '市場機会を逃さない', tone: 'muted', dashed: true, tags: [{text: '推測', tone: 'muted'}]},
  d: '検証に時間をかける',
  d2: '早くリリースする',
}, {assumptions: [
  {on: 'bd', text: '品質確保には長い検証期間が必須だ', injection: '自動テストで検証を短くする'},
  {on: 'cd', text: '早いリリースとは全機能の一括公開だ', tone: 'muted', tags: [{text: '推測', tone: 'muted'}]},
]})
```

### D2: 前提に `tone` と `tags` を足す

```ts
export interface CloudAssumption {
  on: CloudArrow;
  text: string;
  injection?: string;
  /** ADR 0087: 'muted' にすると、番号・本文・注入の行・矢印の上の番号を灰色で描く。既定 'plain'（今と同じ）。 */
  tone?: 'plain' | 'muted';
  /** ADR 0087: 札（最大 2 つ。1 つ 4 文字まで）。番号の右、本文の左の列に置く。 */
  tags?: readonly ItemTag[];
}
```

- **`tone` は `'plain' | 'muted'` の 2 つだけ**。前提の文字は白地の上の一覧で、`accent` は注入の行の色（`lib/cloud.ts:112`）、`danger` は対立の矢印の色と重なるので、v1 では入れない（後で足せる）。前提には枠がないので `dashed` は付けない（推測の印は灰色と札で表す）。
- **`muted` の及ぶ所**（項目全体を灰色にする。注入だけを別にするかは Q1）:

  | 描くもの | 今 | `tone: 'muted'` |
  |---|---|---|
  | 一覧の番号（`1.`） | `PALETTE.text` | `PALETTE.muted` |
  | 本文の行 | `PALETTE.text` | `PALETTE.muted` |
  | 注入の行（`→ …`） | accent | `PALETTE.muted`（矢印の記号を含む行全体） |
  | 矢印の上の番号の札（`chips`） | 枠の色（`dd` は danger） | その番号だけ `PALETTE.muted`（下の規則） |

  灰色は ADR 0081 D1 と同じく `PALETTE.muted` 固定（`diagram({tones})` の上書きに従わない）。`dim` の帯は今どおりすべて `PALETTE.muted`。`emit-cloud` の文字の色の関数（`lib/emit-cloud.ts:15`）は今 `danger` 以外の `tone` をすべて accent にするので、`'muted'` → `PALETTE.muted` の分岐を先に足す（round 1 m7）。
- **矢印の上の番号**: 1 つの矢印に複数の前提があると「1,3」のように 1 つの札にまとめて描く（`numbering`、`lib/cloud.ts:19-23`）。札の文字と幅は変えない。色だけを次のように決める。
  - その札の番号が**すべて** `muted` の前提: `<text>` の `fill` を `PALETTE.muted` にする（`tspan` は出さない）。
  - **一部だけ** `muted`: `<text>` の `fill` は今の色のまま、`muted` の番号だけを `<tspan fill="#…">3</tspan>` で囲む。区切りの「,」は今の色。
  - 区切りの「,」は札の今の色。`dim` の帯では `mutedNumbers` を見ず、今どおり札全体を `PALETTE.muted` で描き `tspan` を出さない（round 1 m9）。
  - `conflictLabel` の札は前提ではないので変えない。
- **札の置き場所**: 番号と本文の間に「札の列」を設ける。
  - 今の一覧: 番号は `x0`、本文と注入の行は `x0 + numW`（`numW` = 最も広い番号 + `NUM_GAP`、`lib/cloud.ts:107`）。
  - 札のある前提が 1 つでもあれば、`tagColW = max(各前提の札の行の幅) + NUM_GAP` とし、本文と注入の行を全項目で `x0 + numW + tagColW` から書く（一覧の左端がそろう）。折り返しの幅 `inner` は `tagColW` だけ狭くなる。札のない前提の札の列は空ける。札のある前提が 1 つもなければ `tagColW = 0` で、今と同じ。
  - 札は各前提の最初の行に、`x0 + numW` から左寄せで横に並べる。上限は D1 と同じ（2 つまで、1 つ 4 文字まで）。寸法は D1 と同じ `tagMetrics(roles)`。札の文字のベースラインを、その行の本文のベースライン（`ty + S`）にそろえる（札の上端 = ベースライン − `m.base`）。
  - 一覧の札の `rect` は 4px 単位にそろえない（`snap4` を使わず `Math.round`。本文のベースラインと最大 2px ずれるのを避ける。round 1 m8）。箱の札は木と同じくそろえる。
  - 高さ（round 1 m8）: 行の送り（`lh`）は変えない。札の上のはみ出し `up = m.base − S`、下のはみ出し `down = (m.h − m.base) − (lh − S)` とする（既定の 14px では up = 3、down = 1）。札のある前提は、前の前提との間を `max(6, up + 2)` に、自分の高さを `max(本文の高さ, 最初の行の下端 + down)` にする。既定では間隔は 6 のまま、1 行の前提だけ 1px 高くなる（札のある前提だけに起きる。札が無ければ今と同じ）。
  - 色: D1 と同じ `treeTagColors` に、項目の tone として前提の `tone`（`'plain'` / `'muted'`）を渡す。白地なので反転は起きない。`muted` の前提の札は灰色の塗り・白い文字になる。
- 置いた後の形: `LaidOutCloud` に `listTags?: {tone: 'plain' | 'muted'; tags: LaidOutTreeTag[]}[]`（札のある前提ごとに 1 つ。`tagRowSvg` を前提ごとに呼ぶ。round 1 m6）を足す。`texts` の `tone` に `'muted'` を足す（`'accent' | 'danger' | 'muted'`）。`chips` の要素に `mutedNumbers?: number[]`（灰色で描く番号。1 つもなければ持たない）を足す。

### D3: 共有するもの（ADR 0081 から動かすもの）と tree shaking（ADR 0080）

cloud の帯の bundle（`scripts/check-package-bundles.ts:982-983`。予算 esbuild 67,500 / Vite 89,500）に木の描画と木の DSL を持ち込まないよう、ADR 0081 の部品のうち純粋なものを小さな共有のファイルへ移す。木の出力は変えない（移すだけ）。

| 今の場所 | 移す先 | 中身 |
|---|---|---|
| `lib/emit-tree.ts:18-23` `treeTagColors` と `:44-50` の札の行を描くループ | `lib/emit-tags.ts`（新規） | `treeTagColors`（名前は変えない）と `tagRowSvg(tags, itemTone, dim, day, tones, {snap})`（`pillSvg` を呼ぶ。`snap: false` で一覧の札をそろえない）。`emit-tree` はこれを呼び、`treeTagColors` を再 export する（`lib/pptx/tree.ts:17,106` と `test/tree-tags.test.ts:7` の import はそのまま。round 1 m4） |
| `lib/dsl/tree.ts:36-47` `checkTags` | `lib/dsl/tags.ts`（新規） | `checkTags(tags, {who, max, maxLen, hint})`。「誰の」、上限（木 3・8、cloud 2・4）、直し方の文（木は今の「…to sub」、cloud は「短くするか本文に書く」）を引数にする。木の文言は今と同じ文字列になるように渡す（round 1 m3） |
| `lib/tree.ts:38-40` `treeTags`（`TreeItem` を受け取る） | 同じファイルに `normalizeTags(tags)`（札の配列を受け取る）を足し、`treeTags` はそれを呼ぶ | 文字列の札を `{text, tone: 'accent'}` にする（round 1 m5） |
| `lib/tree.ts:99` `placeTags`（非公開） | 同じファイルで export | — |
| `lib/spec-parts/mindmap.ts:8-10` の札のスキーマと `:27-31` の 8 文字の検査 | `lib/spec-kit.ts` に `tagsSchema({maxItems, maxLength})` と `checkTagLengths(tags, path, issues, {maxLen, hint})` | mindmap はこれを呼ぶ。出る JSON Schema と文言は今と同じ |

- `lib/tree.ts` は cloud が今も `measureNode` / `nodeRuns` のために読んでいる（`lib/cloud.ts:3`）ので、増える依存はない。
- `Cloud` の行の `exclude` に `'emit-tree.js'` と `'dsl/tree.js'` を足し、持ち込まないことを見張る。予算は U1 / U2 で測って PR に書く（増える量は札の行と `checkTags` の分の見込み。超えるなら予算を上げる理由を PR に書く）。
- 新しい `.type === 'cloud'` は `lib/bands/` の外に書かない（ADR 0080 D2b）。札の文字を測る対象に入れるのは `cloudTexts`（`lib/cloud.ts:25-34`）の中で行う（帯の定義の `measure` hook から呼ばれる。`lib/bands/cloud.ts:20-22`）。

### D4: 説明文・凡例・検査・PPTX・ブラウザ

- **説明文**: cloud の帯は `describe` を持たない（`lib/bands/cloud.ts`）ので、`<desc>` は今も出ず、変わらない。
- **凡例**: `legend: 'auto'` は札も破線も凡例にしない（意味は利用者が決める。ADR 0081 D5 と同じ）。必要なら `legend` 帯を手で書く（README に例を載せる）。
- **検査（`verify`）**: `cloudProblems`（`lib/verify-cloud.ts`）は箱と番号の札の重なりを見ている。箱が高く・広くなっても同じ規則で検査される。札は箱の中にあるので新しい規則は足さない。
- **PPTX**: `cloud: 'image'` のまま。SVG に描いたものが絵として入るので、PPTX のコードは変えない。PPTX の golden（`pptx-golden.yml`）は、例を足さない限り変わらない。
- **ブラウザ**: 使う関数（`measureNode`、`pillSvg`、`renderBoxRect`）はどれも純粋。札の文字は `cloudTexts` で測る対象に入れるので、`renderInBrowser` の測り方（`svgMeasurer`）でも同じ寸法になる。

### D5: エラー

DSL（`cloud()`、`lib/dsl/cloud.ts`）で 1 回だけ確かめる。新しい文言は AGENTS.md に従って日本語で、「何が悪いか」と「どう直すか」を 1 行で言う（今ある英語の文言は変えない。round 1 m10）。箱の呼び方は図に描く文字（A・B・C・D・D'。`LETTER`、`lib/cloud.ts:12`）にそろえる。

| 入力 | エラー（例） |
|---|---|
| 箱の `dashed` が真偽値でない | `cloud(): 箱 D の dashed が ${v} です。true か false にしてください` |
| 箱・前提の `tags` が配列でない、3 つ以上、空白だけの札、5 コードポイント以上の札、`tone` が `TagTone` でない | 共有した `checkTags`（D3）。`cloud(): 箱 C の札「${text}」は ${n} 文字です（4 文字まで）。短くするか、本文に書いてください` / `cloud(): 前提 2 の札は 2 つまでです…` |
| 前提の `tone` が `'plain'` / `'muted'` でない | `cloud(): 前提 2 の tone が ${v} です。'plain' か 'muted' にしてください` |
| 札の行で箱が広がり、3 つの箱と間隔 110px が図に収まらない（D1 の条件のときだけ） | `cloud(): 箱 C の札で箱の幅が ${boxW}px になり、図の幅 ${w}px に収まりません。札を減らすか短くしてください`（`layoutCloudBand` で投げる。`fill: true` の倍率の探索（`lib/slide-fill.ts:20-25`）では他の描けない図と同じく失敗になる。上限を小さくしたので、既定の幅では起きない） |
| 札の列で一覧の本文の幅（`inner`）が 120px 未満になる | `cloud(): 前提の札で本文の幅が ${inner}px しか残りません。札を減らすか短くしてください` |

JSON spec のエラーは D7。

### D6: 出力 SVG に新しく現れるもの（許可リスト用）

`dashed` / `tags` / 前提の `tone` を**書いたときだけ**現れる。書かなければ何も変わらない。新しい要素の種類（`line`、`circle`、`g` など）は出さない。

**既にある要素に、cloud の出力で新しく付く属性・値**:

| 要素 | 属性と値 | どの指定で |
|---|---|---|
| `rect`（箱） | `stroke-dasharray="6,4"`（今も `tone: 'danger'` / `'removed'` の箱と `dim` の点線では出ている） | 箱の `dashed: true` |
| `rect`（箱） | `stroke-dasharray` が付かない（`tone: 'danger'` / `'removed'` の既定の破線を消す） | 箱の `dashed: false` |
| `rect`（札） | `x` `y` `width` `height` `rx`（高さの半分。既定 `12`。キャンバスで `roles.tag` が大きいと小数になりうる。例 `20.5`。round 1 m11） `fill`（`#rrggbb`）。縁（`stroke`）と `data-node` は付けない | 箱・前提の `tags` |
| `text`（札の文字） | `x` `y` `text-anchor="middle"` `font-size`（`roles.tag`。既定 14） `font-weight="700"` `fill`（`#rrggbb`）。文字は `emojiSpan` を通す（`tspan class="emoji"` が出うる） | 箱・前提の `tags` |
| `text`（一覧の番号・本文・注入の行） | `fill` が `PALETTE.muted` の色（`#rrggbb`） | 前提の `tone: 'muted'` |
| `text`（矢印の上の番号） | `fill` が `PALETTE.muted` の色 | その札の番号がすべて `muted` の前提 |
| `tspan`（矢印の上の番号の中） | `fill`（`#rrggbb`）だけ | その札の番号の一部が `muted` の前提 |

`stroke-dasharray` は cloud の箱の `rect` で既に出ている属性・値で、新しい値は出さない。`rect` の `rx` は箱では `8`、札では高さの半分（ADR 0081 D6 と同じ）。

### D7: JSON spec（MCP）

- 箱 `a` … `d2` を「文字列、または `{text, tone?, dashed?, tags?}`」にする（`oneOf`）。文字列は今と同じ。`id` は spec には出さない（spec の cloud は今もアンカーを使わない）。
  - `text`: 今の文字列の箱と同じ `text(...)`（`maxLength` 120 と説明文を保つ。`lib/spec-kit.ts:75`）。
  - `tone`: 既にある `BOX_TONE`（`lib/spec-kit.ts:82`。DSL の 7 つ）。
  - `dashed`: `boolean`。
  - `tags`: D3 で spec-kit に移した `tagsSchema({maxItems: 2, maxLength: 8})`（`maxLength` は UTF-16 で 8。4 コードポイントの判定は `check()`）。
- 前提に `tone: oneOf('plain', 'muted')` と `tags` を足す。
- 部品の `check()`（今は空。`lib/spec-parts/cloud.ts:24`）で、札の 4 コードポイントの検査を spec の位置付きで返す（`parts[0].c.tags[0]`、`parts[0].assumptions[1].tags[0]`。文言は mindmap と同じ日本語）。D5 の「収まらない」エラーは描くときに起きるので、今の描く失敗と同じ経路で返る。
- 説明文（`description`）は、推測などの区別に使えることが LLM に分かるよう 1 文足す（例: 「Mark an inferred box with tone: muted, dashed: true and a tag」）。部品の `example` は変えない（目録の出力を増やさない）。
- `schema/spec.schema.json` の増える量を U3 で測って PR に書く（`pnpm schema`）。

### D8: 後方互換

- `dashed` / `tags` / 前提の `tone` を書かない cloud の出力は、SVG もバイト単位で今と同じ。
  - 札のある前提が無ければ `tagColW = 0`、`mutedNumbers` も `listTags` も持たない。箱に札が無ければ `measureNode` は今の呼び方のまま（`opts.tags` を渡さない）。
  - SVG: `examples/out/` の golden（正は `scripts/golden-docker.sh`）が変わらないこと。`examples/toc-cloud.ts`・`examples/immunity-cloud.ts` を含む。
  - D3 の移動で木の golden も変わらないこと。
  - `pptx-golden.yml -f update=false` で差がないこと。
- 箱の `tone`・`id` の今の書き方はそのまま使える。
- 新しい例 `examples/cloud-inferred-marks.ts`（D1 の例のような作り話）を golden に足す。

## 実装の単位

実装の担い手は決める人の確認待ち（Q3）。U1 を実装して、この設計を確かめる（仮承認の条件）。

| 単位 | 内容 | 主なファイル |
|---|---|---|
| U1 | D3 の移動（`emit-tags.ts`・`dsl/tags.ts`・`placeTags` の export。木の golden 不変を確かめる）と、D1 の箱の `dashed`・`tags`、D5 の箱のエラー、bundle の `exclude` と予算の測定、テスト（バイト不変・札の行の高さと幅・5 つの箱の幅と高さがそろう・`dim` と `dashed` の組合せ・収まらないエラー） | `lib/types/core.ts`、`lib/types/diagrams.ts`、`lib/dsl/cloud.ts`、`lib/dsl/tags.ts`、`lib/dsl/tree.ts`、`lib/tree.ts`、`lib/cloud.ts`、`lib/emit-cloud.ts`、`lib/emit-tags.ts`、`lib/emit-tree.ts`、`scripts/check-package-bundles.ts`、`test/cloud*.test.ts` |
| U2 | D2 の前提の `tone`・`tags`（札の列、灰色の番号・本文・注入の行、矢印の上の番号の `tspan`）、D5 の前提のエラー、テスト（バイト不変・`tagColW` で本文の左端がそろう・番号がすべて / 一部 muted・札が前後の前提に重ならない・`roles` を大きくしたキャンバス） | `lib/types/diagrams.ts`、`lib/dsl/cloud.ts`、`lib/cloud.ts`、`lib/emit-cloud.ts`、`test/cloud*.test.ts` |
| U3 | D7: spec の部品、`tagsSchema` / `checkTagLengths` を spec-kit へ移して mindmap も使う、`check()`、JSON Schema（`pnpm schema`）、スキーマの大きさの測定 | `lib/spec-parts/cloud.ts`、`lib/spec-parts/mindmap.ts`、`lib/spec-kit.ts`、`schema/spec.schema.json`、`test/spec*.test.ts` |
| U4 | 例と golden、README の cloud の節（推測の印の書き方と `legend` を手で書く例。D6 の一覧は本 ADR へリンク）、skill の参照（`skills/svg-diagram/references/toc.md`）。リリースは決める人の承認後 | `examples/cloud-inferred-marks.ts`、`examples/out/`、`README.md`、`skills/svg-diagram/references/toc.md` |

## 実装との差(U1、PR #513)

U1 を実装して、設計と実際のコードが違った所。

1. **`checkTags` は木と共有しない**(D3 からの差)。木の検査を共有版に替えると `Spec catalog: mindmap` が +262 バイト増えて予算を超える。木の検査(英語)は `lib/dsl/tree.ts` に残し、`lib/dsl/tags.ts` の `checkTags(tags, max, maxLen, who)` は cloud 用(日本語)にした。共有しているのは `normalizeTags` と、描画の `lib/emit-tags.ts`。
2. **`tagRowSvg` に `{snap}` 引数はまだ無い**(D3)。U1 の呼び出しは 4px にそろえる側だけ。一覧の札(`snap: false`)は U2 で足す。
3. **箱の幅の検査は `gap < min(110, 札なしの gap)` で投げる**(D1・D5)。`colW` が「3 つの列で 220px を残す」ように決まるので、札なしの gap は 110px 未満にならず、実際には 110px を割るときだけ投げる。`wrap: 'bunsetsu'` の 1.5 倍の広がりも、cloud は `colW` で折り返し直すので起きない。
4. **日本語のエラー文は短い**(D5)。minify 後に日本語は 1 文字 6 バイトで、`Spec catalog: cloud`・`./browser` の予算に収めるため。実際の文言:
   - `cloud(): 箱 C の dashed は true か false だけ（yes）`
   - `cloud(): 箱 C の札は 2 つまで。減らしてください` / `…札「あいうえお」は 4 文字まで。短くしてください`
   - `cloud(): 箱 C の札は ['推測'] か [{text, tone?}] の形`(配列でない・文字が空・tone が不正のとき共通)
   - `cloud(): 箱 C の札で箱が 178px になり、幅 600px に入りません。札を減らしてください`
5. **`ItemTag`** を `lib/types/core.ts` に足した(公開の型が 1 つ増える)。
6. **`./browser` の上限を 1,108,992 バイトに上げた**(ADR 0080 Q22 の注。2026-11-29 owner)。U1 の増分は +1,913 バイト(日本語のエラー文を含む)。

## 実装との差(U2)

1. **`tagRowSvg` に最後の位置引数 `sn`(座標をそろえる関数)を足した**(U1 の差 2 の続き。`{snap}` ではなく、真偽値でもない: 真偽値の分岐は mindmap の bundle を 10 バイト増やした)。既定 `snap4`(木と箱の札は今のまま)。一覧の札は `Math.round` を渡し、`Math.round` で置き、`treeTagColors` の反転(箱の塗りと札の色が同じなら白抜き)もしない(白い紙の上なので。`diagram({tones})` で塗りと札の色が同じになっても札は色付きのまま。Opus round 1 の m4)。
2. **前提の `tone` の誤りの文言**: `cloud(): 前提 1 の tone は plain か muted`(日本語は 1 文字 6 バイトなので短くした。U1 差 4 と同じ)。札の誤りは `checkTags` の `cloud(): 前提 1 の札…`。
3. **一覧の本文の幅が足りないとき**の文言は `cloud(): 前提の札で本文の幅が足りません`(`inner` が 120px 未満のとき。同じ理由で短くした)。
4. **`LaidOutCloud.chips[].muted`**(D2 の `mutedNumbers`)。灰色にする番号の配列。全部が灰色なら文字全体を `PALETTE.muted`、一部なら `tspan`、`dim` のときは見ない。
5. **予算**: `Spec catalog: cloud`(esbuild)の予算を esbuild 72,100 → 74,500、Vite 93,300 → 96,400 に上げた(2026-11-30 owner。U2 の実測は 73,189 / 94,659。U3 の分を含む。U3 では上げない)。
6. **`tagRowOf(tags, widthOf, roles)`** を `lib/tree.ts` に足した。使うのは前提の札の列だけで、`addTagRow` は自分の計算を持ったまま(mindmap の bundle の予算のため)。

## 実装との差(U3)

1. **`tagsSchema` / `checkTagLengths` は spec-kit へ移さない**(D3・D7 からの差)。共有版を spec-kit に置いて mindmap から呼ぶと、`Spec catalog: mindmap`(esbuild)が予算を 123 バイト超えた(100,013 > 99,890)。mindmap の部品は元のまま、cloud の札のスキーマと 4 文字の検査(名前は D3 の `checkTagLengths`)は `lib/spec-parts/cloud.ts` に持つ。U1 の差 1(`checkTags` を木と共有しない)と同じ理由。
2. **箱の `id` は spec に出さない**(D7 のとおり)。`{text, id}` は `additionalProperties: false` で `parts[0].b.id` のエラーになる。
3. **`check()` が返すのは札の 4 文字超えだけ**。空白だけの札・札の数・`tone`・`dashed` の型はスキーマが位置付きで返す(例: `parts[0].b.tags[0].text`、`parts[0].assumptions[0].tone`)ので `check()` では繰り返さない。D5 の「収まらない」エラーは描くときに投げる(今の描く失敗と同じ経路)。札の長さの検査は 2 段: スキーマの `maxLength: 8`(UTF-16 の単位。超えると `parts[0].b.tags[0]` でスキーマが答える)と、`check()` の 4 コードポイント(4 文字のかな・絵文字は 8 単位以内で通り、5 文字のかなは `check()` が答える)。
4. **スキーマの大きさ**: `schema/spec.schema.json` は 552,223 → 570,216 バイト(+17,993。整形済み)。箱 5 つ分の `oneOf` と前提の `tone`・`tags` による。
5. **予算**(U2 で上げた分に収まった。U3 では上げていない): `Spec catalog: cloud` esbuild 74,318(予算 74,500)、Vite 96,046(予算 96,400)。`./browser` esbuild 1,094,149(予算 1,112,064)。

## 決める人への質問

- **Q1（注入の行）** — 答え: 注入の行も灰色にする（2026-11-30 owner）。前提を `muted` にすると、注入の行（`→ …`）も灰色にする（D2）。「前提は推測、注入は会議で出た」のように別々に印を付けたい場合は、後で `injectionTone` を足す。
- **Q2（前提の破線）** — 答え: 前提に破線は付けない（owner）。前提には枠がないので `dashed` を付けず、灰色と札で印を付ける。依頼者の「muted + 破線」は箱にだけ当てはまる。（前提の左に破線の縦線を引く案は、新しい描き方が増えるので採らなかった）。
- **Q3（実装の担い手）** — 答え: Sonnet が実装する（owner）。ADR 0081 と同じく Sonnet のサブエージェントが実装し、Claude が仕様とレビューをする、（CLAUDE.md の既定は Codex）。
- **Q4（札の上限）** — 答え: 2 つまで・1 つ 4 文字まで（owner）。cloud の札は 2 つまで・1 つ 4 文字まで（D1。木は 3 つ・8 文字）。「推測」「要確認」程度の印には足りるが、もっと長い札が要るなら、札の行を 2 行に折り返す設計（却下した案）を検討し直す。

## 却下した案

- **`tone: 'removed'` を推測の印として案内する**: 見た目は近いが、名前の意味が「削除された」で、図を読む人にも LLM にも誤解を招く。`dashed` を足せば `muted` と組み合わせられる。
- **箱の枠に `line: 'solid' | 'dashed' | 'dotted'`（ADR 0081 の `edge.line` と同じ形）**: 点線の枠は `dim` の箱の印として既に使っている（`lib/emit-box-frame.ts:17`）。箱の枠は `box({dashed})` と同じ真偽値にそろえる方が、箱どうしで書き方が同じになる。
- **前提の札を本文の行頭に置き、本文をその後ろから続ける**: 最初の行だけ幅が狭くなる折り返しが要るが、`wrapText` は 1 つの幅しか取らない（`lib/types/core.ts:314`）。札の列にすれば折り返しを変えずに済み、本文の左端もそろう。
- **前提の札を本文の上の 1 行に置く**: 札のある前提ごとに約 28px 高くなる。推測の前提が多い図で一覧が長くなる。
- **前提の `tone` に `accent` / `danger` も入れる**: `accent` は注入の行、`danger` は対立の矢印の色と重なり、前提の印として読めない。必要になれば後で足せる。
- **矢印の上の番号の札を前提ごとに分ける**: 札の数・幅・位置が変わり、`verify` の重なりの検査と配置をやり直すことになる。色だけを変える（`tspan`）方が配置を変えずに済む。
- **箱の札を 2 行まで折り返して、ADR 0081 と同じ上限（3 つ・8 文字）を保つ**（round 1 M1 の案 a）: `measureNode` と `placeTags` を行ごとに直すことになり、木の配置にも手が入る。依頼は短い印（「推測」）で足りるので、上限を小さくする方を採った（Q4）。
