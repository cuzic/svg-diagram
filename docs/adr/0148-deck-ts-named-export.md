# ADR 0148: デッキで .ts の名前付き export を図に選ぶ（`file.ts#name`）

- 状態: 決定（2026-12-29、オーナーが推奨をすべて採った: 書き方は `"figure": "plan.ts#overview"`、デッキだけ、受けるのは関数の export だけ）。U1 実装済み（#764）。U2 実装済み（#764。schema・`references/slides.md`・README・`examples/highlight-table.ts` と `examples/highlight-table-named-deck.json`）
- 日付: 2026-12-29
- 基点: `origin/main`（3d6a9b7b）
- レビュー: Opus 1 回目(`docs/reviews/pr758-round1.md`。Blocker 1・Major 3)、2 回目(`docs/reviews/pr758-round2.md`。Blocker 0・Major 2)、3 回目(`docs/reviews/pr758-round3.md`。Blocker 0・Major 0・Minor 1。直して収束)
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
| `renderDeckFigure` / `loadOnce` | `sources` の値（パス）で `loadDiagram` を 1 回だけ呼び、`loaded`（パス → 図）に入れる。`loadOnce` は `renderDeckFigure`・`fillWidthWarning`・`drawColumnFigure` の呼び出しごとに作られ、1 回の描画で共有されるのは `render-deck.ts` / `deck-plan-node.ts` が作る `loaded` だけ | 図の鍵を「パスと名前」にする。同じファイルの 2 つの export を、1 回の描画の中で 1 回の import で読む（置き場が要る） |
| `formatBuildError(source, e)` | `✗ <パス>: <理由>` | 名前も出す（`✗ <パス>#<名前>: …`） |
| `failedSlides`（`lib/site.ts`、`site --keep-going`） | 誤りの頭が `<sources の値>:` で始まるかでスライドを決める。同じ .ts を 2 枚で使うと、最初の 1 枚に寄せてしまう | 誤りの頭（`<パス>#<名前>`）で比べれば、名前の違う 2 枚を分けられる（既定の export どうしは今と同じ） |
| `placeholderReason`（`lib/site.ts`） | `.ts` の図の誤りを `/^(.*?\.[cm]?[jt]sx?):/` で見分け、「`<ファイル>` を実行できませんでした」だけを公開のサイトの代わりのスライドに出す（誤りの文には作者のデータやトークンが入りうる） | **`.ts#name:` は合わず、誤りの全文が公開のサイトに出る。** 正規表現に `#名前` を足す |
| スライドの cache（ADR 0140、`site-cache-io.ts`） | 鍵は `slidePart`（.ts の `figure` は消えた後の JSON）と `sources` の `{key, path, sha256, deps}`（`hashOf`・`depsSha256`・`moduleFiles` はファイルを読む） | `path` 以下はファイルのものでなければ読めない。そのため名前は `slidePart` にも `path` にも入らず、別に鍵へ入れないと `#a` → `#b` の書き換えで古いスライドが出る |
| `serve` の監視（`render-thread.ts`）・`site` の reads（`site-diagram.ts`） | `sources` の値をファイルとして監視・記録する | ファイルのパスのまま（D3 で `sources` を変えないので、変わらない） |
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
- シェル（単独の CLI に広げるときの話。D6 の範囲外）: 語の途中の `#` は bash・PowerShell で注釈にならない。zsh は `EXTENDED_GLOB` のとき glob の演算子になるので、引用が要る。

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

## 決定

### D1: 書き方と切り分け

- `figure`（スライド・`columns[j]`・`cells[k]`）の文字列は、次の順で読む:
  1. `.ts` か `.json` で終わるなら、今と同じパス（`a#b.ts`・`a.ts#b.ts` も今と同じく 1 つのパス）。
  2. そうでなく `.ts#` を含むなら、最後の `.ts#` で切り、前をパス、後ろを export の名前とする。
  3. どちらでもなければ今と同じ誤り（`.json#x` もここ。`.json` の図に名前を付ける形は無い）。
- 名前は JavaScript の識別子の形（`^[\p{ID_Start}$_][\p{ID_Continue}$\u200C\u200D]*$`、`u` フラグ。日本語の名前も書ける）。予約語（`class` など。
  `export {x as class}` で書ける）は断らない（モジュールから名前で引くだけなので）。形に合わないとき（`plan.ts#`、`plan.ts#a-b`、`plan.ts#a#b`、`plan.ts#1st`）は、
  読む前に（ファイルの有無より先に。ファイルを見ずに直せるため）`readDeckFile` が誤りにする: `slides[2].figure: "plan.ts#a-b" の # の後ろは export の名前（関数の名前）を書く`。
- ファイルの有無は切った後のパスで見て、誤りの文にも名前は付けない: `slides[2].figure: figs/plan.ts does not exist`（今の文のまま）。
- `#default` は `readDeckFile` が消す（D3 の `exports` に入れない）。`#` を書かないのと同じ図・同じ誤りの文・同じ cache の鍵になる。

### D2: どの export を図にするか

- 名前付き export は、既定の export と同じく **引数なしで呼ぶ関数で、`diagram()` を返すもの**。`export const overview = diagram(...)`
  （図そのもの）は受けない（ADR 0106 D1 の「1 回だけ読み、幅ごとに写しを作る」と、監視での読み直しが、関数を前提にしているため）。
- 見つからない・形が違うときは、描く時に、そのスライドの誤りとして言う（どれも 1 行で「何が悪いか」と「どう直すか」）:
  - 名前が無い: `✗ <パス>#overvew: "overvew" という export が無い。関数の export: detail, overview（綴りを直すか、export function overvew() を足す）`。
    並べるのは関数である export の名前（`default` を除く。辞書順で最大 8 つ）。無ければ「関数の export が無い」。名前が `svg` / `html` のときは
    「（Markdown の `#svg` / `#html` はデッキでは使えない）」を後ろに足す。
  - 関数でない: `✗ <パス>#SITES: "SITES" は関数ではない（配列）。図は export function SITES() { return diagram(...) } の形で書く`
  - 呼んだ結果が図でない（`add` 関数と `bands` の配列を持たない）: `✗ <パス>#diff: "diff" が diagram() を返さなかった（string）。引数なしで図を返す関数を名指しする`
- 「図でない」の確かめは、**デッキの経路だけ**に置き（`loadOnce` の中）、デッキの既定の export にも当てる（文の頭は `<パス>`、名前は付けない）。
  `loadDiagram` / `importDefine` は変えないので、`build`・`check`・`show`・`pptx`・`notes`・`slides <source.ts>` の誤りの文は今のまま（D6）。
  既定の export が図を返す今のデッキは何も変わらない。
- 既定の export が無いファイルも、名前付き export を名指しすれば描ける（`#` の無い `plan.ts` と `plan.ts#default` を書いたときだけ、今の `no default export function` が出る）。
- デッキの既定の export が図を返さないとき: `✗ <パス>: 既定の export が diagram() を返さなかった（string）。引数なしで図を返す関数を export default にする`。
- 添え書き: 値が図そのもの（`add` と `bands` を持つ）なら「関数でない」の文に「（図そのもの。export function X() { return … } で包む）」、呼んだ結果が
  Promise なら「図を返さなかった」の文に「（Promise。async にしない）」、`undefined` なら「（return を書き忘れていないか）」を足す。

### D3: 名前の持ち方と、1 回の import

- **`sources` は今のまま**（`figureKey` → 絶対パス）。`LoadedDeck` に `exports?: Map<string, string>`（`figureKey` → 名前。既定の export は入れない）を足す。
  ファイルとして `sources` を使う所（`serve` の監視・`site` の reads・cache の `hashOf` / `depsSha256` / `moduleFiles`）は何も変えない。
  `sources` の値に `#name` を混ぜる形は採らない（ファイルとして使う所ごとに切り分けを通す要があり、型は `string` のままなので漏れても tsc が教えない）。
- 名前を使う所は 3 つだけ:
  - 描く: `render-deck.ts`・`deck-plan-node.ts` が `renderDeckFigure` / `drawColumnFigure` / `fillWidthWarning` に、パスと一緒に名前を渡す。
    `growColumnFigure` と `renderDeckFigure` の中の `grown` は `.ts` の図をそのまま返す（`if (source) return drawn`）ので変えない。
  - 誤りの頭: `sourceLabel(path: string, name?: string): string`（`<パス>` か `<パス>#<名前>`）を純粋な core（`lib/deck-spec-core.ts`）に 1 つ置き、
    頭を作る所（`renderDeckFigure` の `formatBuildError`）と比べる所の両方がこれを使う。`failedSlides(errors, heads)` の 2 つ目の引数は
    「`figureKey` → 頭」の `ReadonlyMap<string, string>` にし、`site-diagram.ts` が `sources` と `exports` から `sourceLabel` で作って渡す
    （読めなかったときは今と同じ空の Map）。`lib/site.ts` は core のまま、shell の `deck-file.ts` を import しない。
  - cache の鍵（D4）。
- `placeholderReason`（`lib/site.ts`）の正規表現を `^(.*?\.[cm]?[jt]sx?(?:#[^:\s]+)?):` にし、`plan.ts#overview を実行できませんでした(…)` と出す
  （名前は作者がデッキに書いたものなので見せてよい。誤りの全文は出さない）。
- 読み込みの順（`load-source.ts`）: `importDefine` を、`importModule(abs, {fresh})`（`fresh` のとき `?${FRESH_PARAM}=…` を付けて import する。
  `resolve-hook.ts` がそれを helper へ渡す）と、既定の export を選ぶ部分に分ける。`importDefine` と `loadDiagram` の振る舞いは今と同じ。
  デッキの経路は `configureMeasure` → `importModule` → export を選ぶ → 呼ぶ → 図かを確かめる（D2）→ `applyConfig`・`sourceDir` の順にする
  （`configureMeasure` が import の前なのは今と同じ）。
- 1 回の import の置き場: `deck-render-figure.ts` に `WeakMap<read, Map<ファイル, Promise<モジュール>>>` を置く。`read` は `render-deck.ts` と
  `deck-plan-node.ts` が 1 回の描画に 1 つ作る図の Map（`seedVideos` が返すもの。`renderDeckFigure` などの引数では `loaded`）で、`renderDeckFigure`・
  `drawColumnFigure`・`fillWidthWarning` に渡っている。`loadOnce` は `(path, name?)` を受ける形にし、図の Map（動画が先に入っている）を見て、無いときだけ
  この WeakMap から `importModule` の Promise を取って export を選ぶ。パスだけで図を読む所（`sourceSearchable` の 2 か所の呼び出しと、`fillWidthWarning` の中の
  `loadOnce(...)(source)`）にも名前を渡す（渡し忘れると既定の export を読み、既定の無いファイルでは例外が握りつぶされて、`'fill'` の幅を探さない図になる）。
  図の Map の鍵は `<パス>` か `<パス>#<名前>`（`sourceLabel`）。`fresh`（監視）でも、1 回の描画で同じファイルを 2 回読み直さない
  （モジュールの中の値が 2 つの図で食い違わない。Node は読んだモジュールを解放しないので、数も増やさない）。次の描画は新しい `read` なので、新しく読み直す。

### D4: スライドの cache（ADR 0140）

- `slideKey` の `sources` の各要素に `export`（名前。`exports` に無いときは書かない）を足す。`path`・`sha256`・`deps` は今と同じファイルのもの。
  `#a` を `#b` に書き換えると鍵が変わる。既定の export だけのデッキ（`#default` を書いたものも）の鍵は今と同じ（`export` を書かないため）。
- `SITE_CACHE_VERSION` は上げない（既定の export の鍵は同じ形のまま。名前付きは新しい鍵なので、古い項目に当たらない）。

### D5: schema と文書

- `lib/schema-files.ts` の `FIGURE_PATH` の pattern を `\.(ts|json)$` から `\.ts(#[^#/\\]+)?$|\.json$` にし、`patternErrorMessage` と
  `description` に `#name` を書く（名前の細かい形は D1 の読み込みが見る）。`pnpm schema` で作り直す。
- `skills/svg-diagram/references/slides.md` の「要点の図と表の全体」を、1 つの `.ts` に 2 つの名前付き export を置く形に書き換える
  （「既定の export だけを描くので、図ごとに 1 つの `.ts` にする」の行を消す）。2 つの `.ts` に分ける形も描けることは 1 行で残す。
  「export の間で共有するデータを書き換えない（`sort()` などは写しに。描く順で図が変わる）」を 1 行足す。
- README のデッキの節に `"figure": "figs/plan.ts#overview"` を 1 行足す。
- `examples/highlight-table-deck.json` は変えず（PR #740 の例と golden を動かさない）、新しい例のデッキと `.ts` を別に足す。
  新しい例の `.ts` は既定の export も持つ（CI の `check --strict examples/*.ts` は既定の export だけを見るので、既定が無いと落ちる。D6）。

### D6: 範囲（デッキだけ）

- 変えるのは、デッキの JSON の `figure` だけ。単独の CLI（`build`・`check`・`show`・`pptx`・`notes`・`slides <source.ts>`・`deck <a.ts>`）
  と Markdown の取り込みは、書き方も誤りの文も変えない（見送り）。
- `check plan.ts` は今と同じく既定の export だけを検査する。名前付き export の図の誤りと警告は、デッキを描く CLI
  （`pptx-deck`・`slides <deck.json>`・`serve`・`site`）がスライドごとに出す（今の .ts の図と同じ）。

## 実装の順

- U1: D1〜D4。触るファイル: `lib/deck-file.ts`・`lib/deck-spec-core.ts`（`sourceLabel`）・`lib/load-source.ts`・`lib/deck-render-figure.ts`・`lib/present/render-deck.ts`・`lib/deck-plan-node.ts`・
  `lib/site.ts`（`failedSlides`・`placeholderReason`）・`site-diagram.ts`・`site-cache-io.ts`・`lib/site-cache.ts`。
- U2: D5（schema・`references/slides.md`・README・新しい例と golden）。U1 の後。

## 確かめ方

- 切り分け（`test/deck-source.test.ts`）: `plan.ts#overview` がパスと名前に分かれる。`a#b.ts`・`a.ts#b.ts` はパスのまま読める。`plan.ts#`・`plan.ts#a-b`・
  `plan.ts#a#b`・`x.json#a` が `readDeckFile` で誤りになり、`slides[i].figure`（`columns[j]`・`cells[k]` も）の場所が付く。無いファイルの文に名前が付かない。
  日本語の名前（`#概要`）が読める。`#default` が `exports` に入らず、既定の export と同じ図・同じ cache の鍵になる。
- 選び方: 1 つの `.ts` の 2 つの名前付き export を 2 枚のスライドと 1 つの `cells[k]` に置くと、それぞれの図が描かれる（`renderDeck` と、`pptx-deck` の
  `planDeckFile` の両方）。既定の export の無いファイルを名指しで描ける。名前が無い（`svg` のときの添え書きも）・関数でない・図を返さないの 3 つが D2 の文で、
  そのスライドの誤りになる。デッキの既定の export が文字列を返すファイルも D2 の文になり、`build` / `check` の同じファイルの文は今のまま。
- 1 回の import: 同じファイルの 2 つの export を、スライドの図と `columns` の図（`drawColumnFigure`・`fillWidthWarning` を通る）に置いても、
  モジュールの最上位が 1 回だけ動く（最上位で数を数える `.ts` で確かめる）。`renderDeck`（`fresh` あり・なし）と `planDeckFile` の両方で。
- `'fill'`: 既定の export の無いファイルの名前付き export を `'fill'` のスライドに置くと、幅を探して描かれる（`sourceSearchable` に名前が届く）。
- 読み直し: `renderDeck`（`fresh`）で描き、名前付き export の `.ts` と、それが import する helper を書き換えて、もう 1 度描くと図が変わる。
- 誤りの場所: 同じファイルの既定の export と `#b`（`#b` だけが投げる）を別のスライドに置いたデッキを `renderDeck` で描き、その `errors` をそのまま
  `failedSlides` に渡すと `#b` のスライドだけを返す（手で書いた文でなく、描いた側の頭で確かめる）。
  `placeholderReason('✗ /w/plan.ts#a: token=SECRET')` が `plan.ts#a を実行できませんでした(…)` になり、`SECRET` を出さない。
- cache（`test/site-cache.test.ts`）: `#a` を `#b` に書き換えると cache に当たらない。既定の export だけのデッキの鍵が今と変わらない（今の鍵の値を固定して比べる）。
  名前付きのスライドで、`.ts` 自身と、それが import する helper を書き換えると描き直す。
- 監視: `serve` の監視するファイルの一覧（`render-thread.ts` が返す `files`）に `#` の付いたパスが入らない。
- 例: 新しい例のデッキが誤りも警告も無く描ける（`test/deck-refs.test.ts` の例のデッキの検査と同じ形。`check --strict examples/*.ts` は名前付き export を見ないので、
  これが名前付きの図の検査になる）。
- schema: `plan.ts#overview` が `deck.schema.json` に合い、`plan.ts#`・`plan.ts#a#b` は合わない（`test/schema-files.test.ts`）。
- 既存: 今の golden（SVG・PPTX）が変わらない。
- 変異: `placeholderReason` の `#` の部分を消す・cache の鍵から `export` を抜く・ファイルごとの import の WeakMap をやめる（`renderDeck` の `fresh` ありの数え方で落ちる）・
  WeakMap の import から `fresh` を外す（読み直しで落ちる）・`failedSlides` を `sources` の値で比べる、の 5 つで、それぞれ上のテストが落ちること。

## オーナーに決めてもらうこと（2026-12-29 決定: すべて推奨どおり）

1. 書き方: 案 A（`plan.ts#overview`）か案 B（`{"source", "export"}`）か。**推奨: 案 A**（オーナーの出した形。短く、`columns` / `cells` でも同じ）。
2. 範囲: デッキだけ（D6）か、単独の CLI（`build plan.ts#overview` など）にも広げるか。**推奨: デッキだけ。**
   単独の CLI に広げると、出力の名前（`svg/<名前>.svg` を `plan-overview.svg` にするか）、`check --drift` の SVG → `.ts` の対応（名前から `.ts` を探す）、
   `examples/*.ts` の glob で名前付き export をどう数えるか、Markdown の `#svg` / `#html` との重なり、zsh の引用を、それぞれ決める要がある。
   依頼はデッキの図なので、要るときに別の ADR にする。
3. `export const overview = diagram(...)`（図そのもの）も受けるか。**推奨: 受けない**（D2。関数だけ。読み直しと幅ごとの写しが関数を前提にしている。誤りの文が直し方を言う）。

## 見送ったこと

- 単独の CLI と Markdown の `#name`（オーナーに決めてもらうこと 2）。「図を返さない」の確かめを単独の CLI の既定の export に当てることも、ここに入る（D2）。Markdown では `#svg` / `#html` がすでに出力の形なので、広げるなら `#name` と形の両方を書ける形を別に決める。
- `check` が名前付き export の図も検査すること（どの関数が図かは呼ぶまで分からず、図でない関数を呼ぶことになる）。
- 名前付き export に引数を渡すこと（`plan.ts#region?east`）: 依頼に無い。データごとの図は、export を分けて書く。
- `deck-table-heavy` が .ts の図を数えること: 名前付きかどうかと関係が無い（今も数えない）。

## レビューで直したこと

| 指摘 | 直したこと |
| --- | --- |
| 1 回目 B1 | 背景の表に `placeholderReason` を足し、D3 で正規表現に `#名前` を足す。確かめ方と変異に足した |
| 1 回目 M1 | D3: `sources` はパスのまま、名前は `LoadedDeck.exports` に持つ形に変えた |
| 1 回目 M2 | D3: ファイルごとの import の置き場を、1 回の描画の図の Map（`read`）を鍵にした WeakMap とした。U1 に `render-deck.ts`・`deck-plan-node.ts` を足した |
| 1 回目 M3 | D2: 「図でない」の確かめはデッキの経路だけに置く。単独の CLI は変えない。オーナーへの問い 4 は取り下げ、見送りに書いた |
| 1 回目 m1 | D1: `.ts` / `.json` で終わる文字列は今と同じパスとし、そうでないときだけ切る |
| 1 回目 m2 | M1 の形で、cache の `hashOf` / `depsSha256` は変わらない。確かめ方に helper の書き換えを足した |
| 1 回目 m3 | 背景の表の cache の行を書き直した |
| 1 回目 m4 | D1: `#default` は `readDeckFile` が消す |
| 1 回目 m5 | 確かめ方に `cells`・`planDeckFile`・既定と名前付きの混在・新しい例のデッキを足した |
| 1 回目 n1〜n5 | zsh の引用、一覧の中身と順、共有データの書き換えの注意、無いファイルの文、`#svg` / `#html` の添え書きを書いた |
| 2 回目 M1 | D3: `sourceLabel(path, name?)` を core（`deck-spec-core.ts`）に置き、頭を作る所と比べる所が同じものを使う。`failedSlides` は「`figureKey` → 頭」の Map を受ける |
| 2 回目 M2 | D3: `importModule(abs, {fresh})` を切り出し、WeakMap もそれを使う。確かめ方に読み直し、変異に `fresh` を外すものを足した |
| 2 回目 m1 | D3・確かめ方から `growColumnFigure` を外した（`.ts` の図をそのまま返す） |
| 2 回目 m2 | D3: 読み込みの順を書いた（`configureMeasure` は import の前のまま） |
| 2 回目 m3 | D3: WeakMap の鍵を図の Map（`read`）と書き分けた |
| 2 回目 m4 | 確かめ方: `renderDeck` の `errors` をそのまま `failedSlides` に渡す |
| 2 回目 n1〜n5 | D2: `#default` の文、既定の export の文、図そのもの・Promise の添え書き。変異の落ちる所。D1: 名前の形を先に見る |
| 3 回目 m1 | D3: `sourceFills` を実在の `sourceSearchable` に直し、`loadOnce(path, name?)` と、名前を渡す所を書いた。確かめ方に `'fill'` を足した |
| 3 回目 n1・n2 | D3: `loadOnce` が図の Map を先に見る順。D2: `undefined` の添え書き |
