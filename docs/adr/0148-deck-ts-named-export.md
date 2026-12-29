# ADR 0148: デッキで .ts の名前付き export を図に選ぶ（`file.ts#name`）

- 状態: 提案（オーナーが決める。作ることはオーナー承認済み 2026-12-29。形と範囲は下の「オーナーに決めてもらうこと」）
- 日付: 2026-12-29
- 基点: `origin/main`（3d6a9b7b）
- 関連: `lib/deck-file.ts`（`readDeckFile`・`sources`）、`lib/load-source.ts`（`importDefine`・`loadDiagram`）、
  `lib/deck-render-figure.ts`（`renderDeckFigure`・`loadOnce`）、`lib/present/render-deck.ts`、`lib/deck-plan-node.ts`、
  `lib/present/render-thread.ts`（`serve` の監視）、`site-diagram.ts`・`site-cache-io.ts`・`lib/site-cache.ts`（ADR 0140 のスライドの cache）、
  `lib/site.ts`（`failedSlides`）、`lib/schema-files.ts`（`FIGURE_PATH`）、`lib/markdown-target.ts`（`#svg` / `#html`）、
  ADR 0095 D33（`deck-table-heavy`）、ADR 0106 D1（.ts の図は 1 回だけ読む）、ADR 0146、PR #740（要点の図と表の全体）

## 背景

デッキの JSON の `figure`（スライド・`columns`・`cells`）に `.ts` のパスを書くと、`readDeckFile` がそのパスを `sources`
（`figureKey` → 絶対パス）に入れ、描くときに `loadDiagram` → `importDefine` がそのモジュールの **既定の export**
（`export default function define()`）だけを呼ぶ。既定の export が関数でなければ `no default export function` で止まる。

そのため、同じデータから描く図が 2 つ以上あると、図ごとに `.ts` を分けるしかない。PR #740 は、その回り道を
`skills/svg-diagram/references/slides.md` の「要点の図と表の全体」に書いた:

- 要点の図の `.ts`（`examples/highlight-table-top.ts`）がデータを `export const` し、既定の export で要点の図を描く。
- 表の全体の `.ts`（`examples/highlight-table-all.ts`）がそのデータを `import` し、既定の export で表を描く。
- デッキの JSON（`examples/highlight-table-deck.json`）が 2 つの `.ts` を別々のスライドの `figure` に書き、`{ref:}` でつなぐ。

ファイルが図の数だけ増え、データを持つ側と読む側の向きも決めないといけない。オーナーは、デッキの JSON が
モジュールの名前付き export を名指しできるようにすること（`"figure": "figs/plan.ts#overview"`）を承認した。1 つの `.ts` に
いくつもの図を置ける。

### 今の作りで、パスがどこまで届いているか（調べた結果）

| 場所 | 今していること | `#name` で要ること |
| --- | --- | --- |
| `readDeckFile`（`lib/deck-file.ts`） | `f.endsWith('.ts')` で .ts と決め、`fs.existsSync` を見て `sources` に絶対パスを入れ、`figure` を消す | `#name` を切り分けてから `.ts` を判定し、ファイルの有無を見る |
| `renderDeckFigure` / `loadOnce` | `sources` の値（パス）で `loadDiagram` を 1 回だけ呼び、`loaded`（パス → 図）に入れる | 図の鍵を「パスと名前」にする。同じファイルの 2 つの export を 1 回の import で読む |
| `formatBuildError(source, e)` | `✗ <パス>: <理由>` | 名前も出す（`✗ <パス>#<名前>: …`） |
| `failedSlides`（`site --keep-going`） | 誤りの頭が `<sources の値>:` で始まるかでスライドを決める。同じ .ts を 2 枚で使うと、最初の 1 枚に寄せてしまう | 値が `パス#名前` なら、名前の違う 2 枚を分けられる（既定の export どうしは今と同じ） |
| スライドの cache（ADR 0140、`site-cache-io.ts`） | 鍵は `slidePart`（.ts の `figure` は消えた後の JSON）と `sources` の `{key, path, sha256, deps}` | **名前が鍵に入らない。** `#a` を `#b` に書き換えても鍵が変わらず、古いスライドが出る。名前を鍵に入れる |
| `serve` の監視（`render-thread.ts`）・`site` の reads（`site-diagram.ts`） | `sources` の値をファイルとして監視・記録する | ファイルのパスだけを渡す（`#name` を付けたまま渡すと、無いファイルを見る） |
| `deck.schema.json`（`FIGURE_PATH`） | `pattern: '\\.(ts\|json)$'` | `plan.ts#overview` がエディタで誤りになる。pattern を広げる |
| `pptx-deck`・`slides`（デッキの JSON）・`serve`・`site` | どれも `readDeckFile` → `renderDeckFigure` を通る | 上を直せば、そのまま届く |
| `deck-table-heavy`（`lib/deck-rules.ts`） | JSON の図だけを読む（.ts の図は数えない） | 変わらない（.ts の図は、名前があってもなくても数えない） |
| MCP の `render_deck` | ファイルを読まない（図は JSON の spec だけ） | 変わらない |
| 誤りの行の位置（`lib/source-location-io.ts`） | `build` / `check` が 1 つの .ts の stack から行を出す。デッキは使っていない | 変わらない（名前付き export の中で投げた誤りの stack も、同じファイルの行を指す） |

### `#` がほかと重ならないか

- デッキの `figure` の文字列は、今は `.ts` か `.json` で終わるパスだけ。`#` を読む所は無い。`{ref:}` は本文の中の書き方で、`figure` とは別。
- **Markdown の取り込み**（`svg-diagram md`・markdown-it・remark）は、`flow.diagram.ts#svg` / `#html` を「その図の出力の形」として読む
  （`lib/markdown-target.ts` の `TARGET`）。名前は `.diagram.ts` で終わるものだけ。デッキでは `#` の後ろを export の名前として読むので、
  同じ `x.diagram.ts#svg` がデッキでは「`svg` という export」、Markdown では「SVG で出す」になる。この ADR は Markdown を変えない（見送りに書く）。
- ファイル名の `#`: `#` はどの OS でもファイル名に使える。`.ts#` の後ろだけを名前として切り分けるので、`a#b.ts`（`.ts` で終わる）は今と同じパスのまま。
  `plan.ts#x` という名前のファイル（`.ts` で終わらない）は今も読めない（`a path must name a diagram source (.ts) or a spec file (.json)`）。
- Windows のパス（`figs\plan.ts#overview`、`C:\…`）: `#` は区切りではない。名前に `/` と `\` を許さないので、区切りの後ろが名前と読まれることは無い。
- シェル: 単独の CLI に広げるとき（D6）も、`plan.ts#overview` は語の途中の `#` なので bash・zsh・PowerShell で注釈にならない。

## 選択肢

### 案 A: パスの後ろに `#name`（`"figure": "figs/plan.ts#overview"`）

- 短い。ES のモジュールと URL の断片（fragment）に似ていて、読めば分かる。オーナーが出した形。
- `figure` が文字列のまま。`columns` / `cells` の `figure` も同じに書ける。schema は pattern を広げるだけ。
- 欠点: 文字列を切り分ける規則が要る。Markdown の `#svg` / `#html` と見た目が同じで意味が違う（上の節）。

### 案 B: オブジェクトで書く（`"figure": {"source": "figs/plan.ts", "export": "overview"}`）

- 切り分けが要らない。動画（`{video, poster, title}`、ADR 0124）と同じ「パスを持つオブジェクト」の形。
- 欠点: 長い。オブジェクトの `figure` は今は JSON の spec そのもの（と動画）なので、`source` を持つ spec と区別する規則が要る。
  1 つのデッキで `"plan.ts"` と `{"source": "plan.ts", "export": "x"}` の 2 つの形が混ざる。

### 案 C: 作らず、ガイドの回り道（PR #740）のまま

- 変更が無い。欠点: 図ごとにファイルが要る。オーナーの承認と合わない。

## 推奨

案 A。下の D1〜D6。

## 決定（提案）

### D1: 書き方と切り分け

- `figure`（スライド・`columns[j]`・`cells[k]`）の文字列が `.ts#` を含むとき、最後の `.ts#` で切り、前をパス、後ろを export の名前として読む。
  含まない文字列は今と同じ（`.ts` / `.json` で終わるパス、それ以外は誤り）。
- 名前は JavaScript の識別子（`^[\p{ID_Start}$_][\p{ID_Continue}$\u200C\u200D]*$`、`u` フラグ。日本語の名前も書ける）。
  合わないとき（`plan.ts#`、`plan.ts#a-b`、`plan.ts#1st`）は、読む前に `readDeckFile` が誤りにする:
  `slides[2].figure: "plan.ts#a-b" の # の後ろは export の名前（関数の名前）を書く`。
- `#default` は書いてもよく、`#` が無いのと同じ（既定の export）。
- `.json#x` は今と同じ誤り（パスとして読めない）。`.json` の図に名前を付ける形は無い。

### D2: どの export を図にするか

- 名前付き export は、既定の export と同じく **引数なしで呼ぶ関数で、`diagram()` を返すもの**。`export const overview = diagram(...)`
  （図そのもの）は受けない（ADR 0106 D1 の「1 回だけ読み、幅ごとに写しを作る」と、監視での読み直しが、関数を前提にしているため）。
- 見つからない・形が違うときは、描く時に、そのスライドの誤りとして言う（どれも 1 行で「何が悪いか」と「どう直すか」）:
  - 名前が無い: `✗ <パス>#overvew: "overvew" という export が無い。図にできる export: overview, detail（綴りを直すか、export function overvew() を足す）`
    （「図にできる export」は、関数である export の名前を最大 8 つ。無ければ「関数の export が無い」）。
  - 関数でない: `✗ <パス>#SITES: "SITES" は関数ではない（配列）。図は export function SITES() { return diagram(...) } の形で書く`
  - 呼んだ結果が図でない（`add` 関数と `bands` の配列を持たない）: `✗ <パス>#diff: "diff" が diagram() を返さなかった（string）。引数なしで図を返す関数を名指しする`
- 「図でない」の確かめは、既定の export にも当てる（今は `applyConfig` の中で分かりにくい誤りになる）。既定の export が図を返す
  今のファイルは何も変わらない。
- 既定の export が無いファイルも、名前付き export を名指しすれば描ける（`#` の無い `plan.ts` を書いたときだけ、今の `no default export function` が出る）。

### D3: 読み方（1 回の描画で、1 つのファイルは 1 回だけ import）

- `sources` の値を、名前付きのときは `<絶対パス>#<名前>` にする（既定の export は今と同じ絶対パスだけ。今の cache の鍵が変わらない）。
  `deck-file.ts` に `sourceFile(v)`（ファイルのパス）と `sourceExport(v)`（名前、既定は `'default'`）を置き、**ファイルとして使う所はすべて `sourceFile` を通す**:
  `render-thread.ts` の監視、`site-diagram.ts` の reads、`site-cache-io.ts` の `depsOf` / `hashOf` / `moduleFiles` / reads。
- `load-source.ts` に、モジュールを読んでから export を選ぶ関数を足す（`importDefine(abs, opts)` は `importDiagram(abs, 'default', opts)` と同じ形にする）。
  `loadOnce` は、`loaded`（`<パス>#<名前>` → 図）とは別に、1 回の描画の中でファイル → モジュールの `import` の Promise を持ち、
  同じファイルの 2 つの export を 1 つのモジュールから取る。`fresh`（監視）でも、1 回の描画で同じファイルを 2 回読み直さない
  （モジュールの中の値が 2 つの図で食い違わない。Node は読んだモジュールを解放しないので、数も増やさない）。
- 誤り（`formatBuildError`）の頭は `sources` の値（`<パス>#<名前>`）。`failedSlides` は今の前方一致のまま、名前の違う 2 枚を分けられる。

### D4: スライドの cache（ADR 0140）

- `slideKey` の `sources` の各要素に `export`（名前。既定は書かない）を足す。`path`・`sha256`・`deps` はファイル（`sourceFile`）のもの。
  `#a` を `#b` に書き換えると鍵が変わる。既定の export だけのデッキの鍵は今と同じ（`export` を書かないため）。
- `SITE_CACHE_VERSION` は上げない（既定の export の鍵は同じ形のまま。名前付きは新しい鍵なので、古い項目に当たらない）。

### D5: schema と文書

- `lib/schema-files.ts` の `FIGURE_PATH` の pattern を `\.(ts|json)$` から `\.ts(#[^#/\\]+)?$|\.json$` にし、`patternErrorMessage` と
  `description` に `#name` を書く（名前の細かい形は D1 の読み込みが見る）。`pnpm schema` で作り直す。
- `skills/svg-diagram/references/slides.md` の「要点の図と表の全体」を、1 つの `.ts` に 2 つの名前付き export を置く形に書き換える
  （「既定の export だけを描くので、図ごとに 1 つの `.ts` にする」の行を消す）。2 つの `.ts` に分ける形も描けることは 1 行で残す。
- README のデッキの節に `"figure": "figs/plan.ts#overview"` を 1 行足す。
- `examples/highlight-table-deck.json` は、新しい例を別に足し、今の例は変えない（PR #740 の例と golden を動かさない）。
  新しい例の `.ts` は既定の export も持つ（CI の `check --strict examples/*.ts` は既定の export だけを見るので、既定が無いと落ちる。D6）。

### D6: 範囲（デッキだけ）

- 変えるのは、デッキの JSON の `figure` だけ。単独の CLI（`build`・`check`・`show`・`pptx`・`notes`・`slides <source.ts>`・`deck <a.ts>`）
  と Markdown の取り込みは変えない（見送り。理由は下）。
- `check plan.ts` は今と同じく既定の export だけを検査する。名前付き export の図の誤りと警告は、デッキを描く CLI
  （`pptx-deck`・`slides <deck.json>`・`serve`・`site`）がスライドごとに出す（今の .ts の図と同じ）。

## 実装の順

- U1: D1・D2・D3・D4（`deck-file.ts`・`load-source.ts`・`deck-render-figure.ts`・`render-thread.ts`・`site-diagram.ts`・`site-cache-io.ts`・`site-cache.ts`）。
- U2: D5（schema・`references/slides.md`・README・新しい例と golden）。U1 の後。

## 確かめ方

- 切り分け（`test/deck-source.test.ts`）: `plan.ts#overview` がパスと名前に分かれる。`a#b.ts` はパスのまま。`plan.ts#`・`plan.ts#a-b`・
  `plan.ts#a#b`・`x.json#a` が `readDeckFile` で誤りになり、`slides[i].figure`（`columns[j]`・`cells[k]` も）の場所が付く。`#default` が既定の export と同じ図になる。
  日本語の名前（`#概要`）が読める。
- 選び方: 1 つの `.ts` の 2 つの名前付き export を 2 枚のスライド（とセル）に置くと、それぞれの図が描かれる。既定の export の無いファイルを
  名指しで描ける。名前が無い・関数でない・図を返さないの 3 つが D2 の文で、そのスライドの誤りになる。既定の export が文字列を返すファイルも D2 の文になる。
- 1 回の import: 同じファイルの 2 つの export を描いても、モジュールの最上位が 1 回だけ動く（最上位で数を数える `.ts` で確かめる）。`fresh` でも同じ。
- 誤りの場所: `site --keep-going` で、同じファイルの `#a` だけが落ちるデッキの `failedSlides` が、`#a` のスライドだけを返す。
- cache（`test/site-cache.test.ts`）: `#a` を `#b` に書き換えると cache に当たらない。既定の export だけのデッキの鍵が今と変わらない（今の鍵の値を固定して比べる）。
  ファイルを書き換えると、名前付きのスライドも描き直す。
- 監視: `serve` の監視するファイルの一覧に `#` の付いたパスが入らない（`render-thread.ts` が返す `files`）。
- PPTX: `pptx-deck` が名前付き export のスライドを描く（例のデッキ）。
- schema: `plan.ts#overview` が `deck.schema.json` に合い、`plan.ts#` は合わない（`test/schema-files.test.ts`）。
- 既存: 今の golden（SVG・PPTX）が変わらない。
- 変異: `sourceFile` を通さずに監視に渡す・cache の鍵から `export` を抜く・`loadOnce` のファイルごとの import をやめる、の 3 つで、それぞれ上のテストが落ちること。

## オーナーに決めてもらうこと

1. 書き方: 案 A（`plan.ts#overview`）か案 B（`{"source", "export"}`）か。**推奨: 案 A**（オーナーの出した形。短く、`columns` / `cells` でも同じ）。
2. 範囲: デッキだけ（D6）か、単独の CLI（`build plan.ts#overview` など）にも広げるか。**推奨: デッキだけ。**
   単独の CLI に広げると、出力の名前（`svg/<名前>.svg` を `plan-overview.svg` にするか）、`check --drift` の SVG → `.ts` の対応（名前から `.ts` を探す）、
   `examples/*.ts` の glob で名前付き export をどう数えるか、Markdown の `#svg` / `#html` との重なりを、それぞれ決める要がある。依頼はデッキの図なので、要るときに別の ADR にする。
3. `export const overview = diagram(...)`（図そのもの）も受けるか。**推奨: 受けない**（D2。関数だけ。読み直しと幅ごとの写しが関数を前提にしている。誤りの文が直し方を言う）。
4. 「図を返さない」の確かめ（D2）を、既定の export にも当てるか。**推奨: 当てる**（今の図は変わらず、分かりにくい誤りが 1 行の文になる）。

## 見送ったこと

- 単独の CLI と Markdown の `#name`（オーナーに決めてもらうこと 2）。Markdown では `#svg` / `#html` がすでに出力の形なので、広げるなら `#name` と形の両方を書ける形を別に決める。
- `check` が名前付き export の図も検査すること（どの関数が図かは呼ぶまで分からず、図でない関数を呼ぶことになる）。
- 名前付き export に引数を渡すこと（`plan.ts#region?east`）: 依頼に無い。データごとの図は、export を分けて書く。
- `deck-table-heavy` が .ts の図を数えること: 名前付きかどうかと関係が無い（今も数えない）。
