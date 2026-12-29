# PR #758 レビュー round 1（デッキで .ts の名前付き export を図に選ぶ `file.ts#name`。ADR 0148 の草案）

対象: `docs/adr-0148-deck-ts-named-export`（d01c4f55）、base `origin/main`（3d6a9b7b）。
仕様: `docs/adr/0148-deck-ts-named-export.md`（状態: 提案）、`AGENTS.md`。
読んだもの: `lib/deck-file.ts`・`lib/load-source.ts`・`lib/deck-render-figure.ts`・`lib/present/render-deck.ts`・`lib/deck-plan-node.ts`・
`lib/present/render-thread.ts`・`site-diagram.ts`・`site-cache-io.ts`・`lib/site-cache.ts`・`lib/site.ts`・`lib/schema-files.ts`・`lib/markdown-target.ts`・
`lib/error-format.ts`・`lib/source-deps.ts`・`lib/deck-fill-width.ts`・`lib/config.ts`（`applyConfig`）・`pptx-deck-diagram.ts`・`slides-diagram.ts`・
`skills/svg-diagram/references/slides.md`・`.github/workflows/test.yml`・`test/site.test.ts`。`sources` と `loadDiagram` / `importDefine` の使い手は
`grep -rn` で全部見た。

試したこと（スクラッチの一時スクリプト。worktree には何も残していない）:

- `lib/site.ts` の `placeholderReason` と `failedSlides` に、D3 の値の形（`<絶対パス>#<名前>`）の誤りを渡した:
  - `placeholderReason('✗ /w/deck/plan.ts: secret token abc123')` → `plan.ts を実行できませんでした(…)`（今の形。中身を隠す）
  - `placeholderReason('✗ /w/deck/plan.ts#overview: secret token abc123')` → `plan.ts#overview: secret token abc123`（**中身がそのまま出る**。B1）
  - `failedSlides(['✗ /w/deck/plan.ts#b: x'], {1: '/w/deck/plan.ts', 3: '/w/deck/plan.ts#b'})` → `{3 => …}`（ADR の主張どおり、名前の違う 2 枚を分けられる）

確認できたこと（問題なし）:

- 背景の表の「今していること」は、コードと合っている（`deck-file.ts:56` の `endsWith('.ts')`・`existsSync`、`deck-render-figure.ts:111-119` の `loadOnce`、
  `error-format.ts:16` の `✗ <source>: …`、`site.ts:172` の前方一致、`site-cache.ts:22` の鍵の形、`render-thread.ts:39`・`site-diagram.ts:194` の監視と reads、
  `schema-files.ts:112` の pattern、`markdown-target.ts:9` の `TARGET`）。
- `failedSlides` の前方一致は、`/a/plan.ts:` と `/a/plan.ts#b:`、`/a/plan.ts#x:` と `/a/plan.ts#xy:` を取り違えない（上の試し）。
- パスとしての漏れが無い所: `deck-fill-width.ts`（`source` は真偽だけ、`:47`）、`deck-plan-node.ts`（`sources.get` を `renderDeckFigure` / `drawColumnFigure` /
  `fillWidthWarning` に渡すだけ）、`pptx-deck-diagram.ts`・`slides-diagram.ts` のデッキの経路（`planDeckFile` を通る）、`lib/deck-load-selective.ts`（`sources` を見ない）。
  `slides-diagram.ts:72`・`pptx-diagram.ts:24` の `endsWith('.ts')` は単独の CLI の引数で、D6 の範囲外。
- 既定の export だけのデッキの cache の鍵（D4）: `slideKey` は `JSON.stringify` なので、`export` を書かなければ要素の形も値も今と同じ。`slidePart` は
  `.ts` の `figure` を消した後の JSON（`deck-file.ts:56` の `keep: false`）なので、切り分けの変更は届かない。`SITE_CACHE_VERSION` を上げない判断は正しい。
- schema の pattern `\.ts(#[^#/\\]+)?$|\.json$`: `plan.ts#`・`plan.ts#a#b`・`x.json#a` は合わない、`plan.ts#overview` は合う。
- D2 の「今は `applyConfig` の中で分かりにくい誤り」: `define()` が文字列を返すと `config.ts:109` の `d.measure ??=` が TypeError、undefined なら
  `:108` の `d.canvas` で TypeError。主張どおり。
- CI の `check --strict examples/*.ts`（`test.yml:88`）・`pnpm golden`・`golden:pptx`・`pptx-lines` などが `examples/*.ts` の既定の export を読むので、
  新しい例の `.ts` に既定の export が要る（D5）のは正しい。
- 例（`figs/plan.ts#overview`・`SITES`・`diff`・`overview, detail`）は作り話の一般的なもので、公開して問題ない。

## Blocker

### B1: `site` の代わりのスライドに、`.ts` の図が投げた誤りの全文が出る（`placeholderReason` が `#name` を知らない）

- 根拠: `lib/site.ts:201-206`。`placeholderReason` は、`.ts` の図の誤りを `/^(.*?\.[cm]?[jt]sx?):/` で見分け、「`<ファイル名>` を実行できませんでした」だけを
  見せる（コメント: 「a .ts figure's own exception is its author's text (data, addresses, tokens may be in it)」。`test/site.test.ts:91` が `token=SECRET` を隠すことを固定）。
  D3 で誤りの頭が `✗ <パス>#<名前>: …` になると、`.ts` の直後が `#` なので合わず、`shortReason(error)` で**誤りの文がそのまま**公開のサイトの代わりのスライドに出る
  （上の試し: `plan.ts#overview: secret token abc123`）。誤りの文の中に後で `.ts:` が出ると、そこまでを「ファイル」として切る、別の壊れ方もする。
- ADR の背景の表・D3・確かめ方のどれにも `placeholderReason` が無い。
- 直し方: 背景の表に `placeholderReason`（`lib/site.ts`）の行を足し、D3 に「正規表現を `^(.*?\.[cm]?[jt]sx?(?:#[^:\s]+)?):` にする（名前は見せてよい）」を書く。
  確かめ方に `placeholderReason('✗ /w/plan.ts#a: token=SECRET')` が `plan.ts#a を実行できませんでした(…)` になるテストと、その正規表現の `#` の部分を消す変異を足す。

## Major

### M1: `sources` の値に `#name` を混ぜる（D3）と、「絶対パス」として使う所の漏れを、使う所ごとに塞ぐことになる

- 根拠: `lib/deck-file.ts:15` は `sources` を「→ the absolute path」と書き、型も `Map<string, string>`。ファイルとして使う所は、ADR が挙げた
  `render-thread.ts:39`・`site-diagram.ts:194`・`site-cache-io.ts:168,171,188,204` のほかに、`site-cache-io.ts:171` の `depsSha256(f)`（m2）と、
  誤りの文を読む `site.ts:204`（B1）がある。草案の段階で 2 つ漏れたことが、この形の弱さを示している。型は `string` のままなので、tsc も教えてくれない。
- 直し方（どちらか。ADR に選んだ理由を書く）:
  1. `sources` はパスのまま（今と同じ）にし、`LoadedDeck` に `exports?: Map<string, string>`（`figureKey` → 名前。既定の export は入れない）を足す。
     名前を要るのは `renderDeckFigure`（読む export と誤りの頭）・cache の鍵（`export`）だけになり、監視・reads・hash・deps・`moduleFiles` は何も変えずに済む。
     `failedSlides` / `placeholderReason` には誤りの頭（`<パス>#<名前>`）を作る関数を 1 つ渡す。
  2. D3 のままにするなら、`sources` の値を `string` でなく branded type（`SourceRef`）にし、`sourceFile` を通さないとファイルの API に渡せない形にする。
     加えて、`grep -n "sources" ` で出る全行を背景の表に載せる。

### M2: 「1 回の描画でファイルごとに 1 回の import」の置き場が無い（`loadOnce` は呼ぶたびに作り直される）

- 根拠: `loadOnce` は `renderDeckFigure`（`deck-render-figure.ts:38`）・`fillWidthWarning`（`:133`）・`drawColumnFigure`（`:162`）の**呼び出しごと**に作られる。
  1 回の描画で共有されているのは引数の `loaded`（`Map<string, Promise<Diagram>>`）だけで、それを作るのは `render-deck.ts:82` と `deck-plan-node.ts:41`。
  D3 の「`loaded` とは別に、ファイル → モジュールの Promise を持つ」を `loadOnce` の閉包に置くと、スライドをまたいで共有されず、同じファイルを
  何度も import する（`fresh` では毎回別のモジュールになり、D3 が避けたい「値が 2 つの図で食い違う」「Node がモジュールを解放しない」がそのまま起きる）。
- U1 のファイルの一覧に `render-deck.ts`・`deck-plan-node.ts` が無い。
- 直し方: D3 に置き場を書く。例: `loaded` を `{diagrams: Map, modules: Map<string, Promise<Module>>}` にする（`render-deck.ts`・`deck-plan-node.ts`・
  `seedVideos` と 3 つの関数の引数を変える）か、`WeakMap<loaded, Map<file, Promise<Module>>>` を `deck-render-figure.ts` に置く。U1 に 2 ファイルを足す。
  確かめ方の「1 回の import」は、`renderDeck`（serve・site）と `planDeckFile`（pptx-deck・slides）の両方で、スライドの図と `columns` の図
  （`drawColumnFigure`・`fillWidthWarning` を通る）にまたがって数える。

### M3: D2 の「図を返さない」の確かめを既定の export に当てると、D6 の「単独の CLI は変えない」と食い違う

- 根拠: `loadDiagram` / `importDefine` は、デッキだけでなく `build-diagram.ts:227`・`check-diagram.ts:362,447,461,510`・`show-diagram.ts:114`・`pptx-diagram.ts:36`・
  `slides-diagram.ts:124`・`notes-diagram.ts:13`・`lib/render-source-file.ts:55` が使う。D2 の確かめを `loadDiagram`（か `importDefine` の置き換え）に入れれば、
  これらの誤りの文が変わる。D6 は「単独の CLI は変えない」と書き、オーナーに決めてもらうこと 4 も「今の図は変わらず」としか言っていない。
- 直し方: どちらかに決めて書く。(a) 確かめはデッキの経路（`loadOnce` の中）だけに置く。(b) 共通の `loadDiagram` に置き、単独の CLI の誤りの文も変わることを
  D6 とオーナーへの問い 4 に書き、`build` / `check` のテスト（既定の export が文字列を返す .ts）と README の更新を確かめ方・U1 に足す。
  (b) なら、既定の export のときの文の頭（`<パス>` か `<パス>#default` か）も決める。

## Minor

### m1: `a.ts#b.ts` のような、今は読めるパスが誤りになる

- 根拠: D1 は「`.ts#` を含むとき、最後の `.ts#` で切る」。`a.ts#b.ts`（`.ts` で終わり、今は `deck-file.ts:56` でそのまま読める）は `a.ts` と名前 `b.ts` に切られ、
  名前が識別子でないので誤りになる。背景の「ファイル名の `#`」は `a#b.ts` しか見ていない。
- 直し方: 規則を「`.ts` / `.json` で終わる文字列は今と同じパス。そうでなく `.ts#` を含むときだけ切る」にする（schema の pattern とも合う）。
  確かめ方に `a.ts#b.ts` がパスのまま読めることを足す。

### m2: D3 の「`sourceFile` を通す所」に `depsSha256` が無い

- 根拠: `site-cache-io.ts:171` の `deps: depsSha256(f)`。`#name` 付きのまま渡すと `lib/source-deps.ts:56-61` がファイルを読めず `''` を返し、
  鍵が import 先の中身に依らなくなる（`moduleFiles` を正しく通せば reads で気づくが、鍵と reads の二重の守りの片方が黙って消える）。
  同じ行の `world.hashOf(f)` も、通し忘れると `''` になる（入口のファイル自身は `moduleFiles` に入らないので、こちらは古いスライドが出る）。
- 直し方: D3 の一覧に `depsSha256` を足す（M1 の 1 を採れば不要）。確かめ方に「名前付きのスライドで、import 先の helper を書き換えると描き直す」と、
  変異「`hashOf` / `depsSha256` に `#name` 付きの値を渡す」を足す。

### m3: 背景の表の cache の行の理由が、D3 の設計と合っていない

- 根拠: 表は「名前が鍵に入らない。`#a` を `#b` に書き換えても鍵が変わらず」と書くが、D3 のまま `site-cache-io.ts:171` の `path: f` に値を入れると、
  `path` に `#a` が入るので鍵は変わる。本当の危うさは逆で、`path`・`sha256`・`deps` を `sourceFile` にした**ときに**名前が抜けること（だから D4 の `export` が要る）。
- 直し方: 表の行を「`path` をファイルのパスにすると名前が鍵から抜ける。`path` に `#name` を残すと `hashOf` / `depsSha256` が読めない。だから
  ファイルのパスと `export` を分けて鍵に入れる」と書き直す。

### m4: `#default` の扱いが D1・D2・D4 で決まりきっていない

- 根拠: D1 は「`#default` は `#` が無いのと同じ」。D2 は「`#` の無い `plan.ts` を書いたときだけ、今の `no default export function` が出る」なので、
  既定の export の無いファイルに `#default` と書くと D2 の「名前が無い」の文になり、その直し方 `export function default()` は書けない JS になる。
  D3・D4 も、`#default` を値で `<パス>` にそろえるのか `<パス>#default` のままか書いていない（後者なら、同じ図に鍵が 2 つでき、`loaded` で別に読む）。
- 直し方: D1 に「`readDeckFile` が `#default` を消して、`sources` の値（か M1 の `exports`）に入れない」と書く。確かめ方の「`#default` が既定の export と
  同じ図になる」に、cache の鍵も同じになることを足す。

### m5: 確かめ方の抜け

- 根拠と直し方（B1・M2・m1・m2・m4 で挙げたもののほか）:
  - `cells[k]` に名前付き export を置いたデッキを、`pptx-deck` でも描く（`deck-plan-node.ts` の経路は `columns` と `cells` を `withAreaColumns` で通す）。
  - 既定の export と名前付き export を同じファイルから別のスライドに置き、`failedSlides` が名前付きの側の誤りを既定の側に寄せない（上の試しの形）。
  - `readDeckFile` の `does not exist` の文（`deck-file.ts:56`）に、`plan.ts#x` でなく `plan.ts` が出る（n4）。
  - 新しい例のデッキを、`test/deck-refs.test.ts:173` と同じく誤りも警告も無く描けること（CI の `check --strict examples/*.ts` は名前付き export を見ないので、
    これが名前付きの図の唯一の検査になる）。

## nit

### n1: シェルの節の zsh の主張

- 根拠: 背景「シェル」は「`plan.ts#overview` は語の途中の `#` なので bash・zsh・PowerShell で注釈にならない」。zsh で `EXTENDED_GLOB` が有効だと、
  語の中の `#` は glob の演算子になり、`no matches found` で止まる。D6 の範囲外なので今は害が無い。
- 直し方: 「zsh で `EXTENDED_GLOB` のときは引用が要る」を 1 行足すか、D6 の見送りの理由の側に移す。

### n2: 「図にできる export」の一覧に何を入れるか

- 根拠: D2 は「関数である export の名前を最大 8 つ」。`default` と class（`typeof` が `'function'`）も入る。
- 直し方: `default` は除く（`#` を書かないことで選べる）と書く。順は export の順（名前空間のキーは辞書順なので、そう書くか辞書順と明記する）。

### n3: 名前付き export が同じモジュールの値を書き換えると、図が描く順に依る

- 根拠: D3 の 1 回の import で、2 つの export が同じ配列を共有する。片方が `sort()` などで書き換えると、もう片方の図は描いた順で変わる
  （`render-deck.ts:154` などは `Promise.all` で並べて描く）。2 つのファイルに分けた今の回り道でも、非 `fresh` なら同じことは起きる。
- 直し方: `references/slides.md` の書き換え（D5）に「export の間で共有するデータを書き換えない」を 1 行足す。

### n4: 誤りの文の中のパスの形

- 根拠: D1 は切り分けてからファイルの有無を見るが、`deck-file.ts:56` の `${f} does not exist` の `f` を切った後のパスにするかを書いていない。
- 直し方: 「`slides[2].figure: figs/plan.ts does not exist`（名前は付けない）」と文を書く。

### n5: Markdown から写した `x.diagram.ts#svg` へのひとこと

- 根拠: 背景の重なりの節のとおり、デッキでは `svg` / `html` が export の名前になる。D2 の「名前が無い」の文は、Markdown の書き方を写した人に原因を言わない。
- 直し方: 名前が `svg` / `html` で export が無いときだけ、文の後ろに「（Markdown の `#svg` / `#html` はデッキでは使えない）」を足す。

## 総評

案 A を選ぶ理由と範囲（D6）の切り方は筋が通っており、背景の表もコードとよく合っている。ただ、D3 の「`sources` の値に `#name` を混ぜ、使う所ごとに
`sourceFile` を通す」は、草案の時点で `placeholderReason`（公開のサイトに誤りの全文が出る。B1）と `depsSha256`（m2）の 2 か所を漏らしており、
`sources` はパスのままにして名前を別の Map に持つ形（M1）を検討してほしい。`loadOnce` のファイルごとの import の置き場（M2）と、D2 の確かめを
単独の CLI に当てるかどうか（M3）は、実装に渡す前に ADR で決めておく要がある。
