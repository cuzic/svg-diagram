# PR #758 レビュー round 3（デッキで .ts の名前付き export を図に選ぶ `file.ts#name`。ADR 0148 の草案）

対象: `docs/adr-0148-deck-ts-named-export`（281af17e）、base `origin/main`（3d6a9b7b）。
仕様: `docs/adr/0148-deck-ts-named-export.md`（状態: 提案）、`AGENTS.md`、これまでの指摘 `docs/reviews/pr758-round1.md`・`pr758-round2.md`。
読んだもの: `lib/deck-spec-core.ts`・`lib/deck-file.ts`・`lib/deck-render-figure.ts`・`lib/load-source.ts`・`lib/resolve-hook.ts`（`FRESH_PARAM`）・
`lib/present/render-deck.ts`・`lib/deck-plan-node.ts`・`lib/present/render-thread.ts`・`lib/site.ts`・`site-diagram.ts`・`lib/error-format.ts`・
`lib/schema-files.ts`・`test/helpers/shell.ts`・`test/core-purity.test.ts`・`test/site.test.ts`。

## 2 回目の指摘の確かめ

| 指摘 | 結果 |
| --- | --- |
| M1 | 直った。`lib/deck-spec-core.ts` は SHELL に無い core で、import するのは core だけ（4-15 行）。`figurePath`（172 行）の隣に `sourceLabel` を置くのは自然。shell の `deck-render-figure.ts` はすでに `deck-spec-core.ts` を import している（5 行）。D3 の形では `lib/site.ts` は `sourceLabel` を使わず（Map を受けるだけ）、`deck-spec-core.ts` も `deck-file.ts` も import しないので、core-purity（`test/core-purity.test.ts` の 2 つ目の test）に掛からない。仮に `lib/site.ts` から import しても、`deck-spec-core.ts` の側から `schema-files.ts`（`site.ts` を import する）へ戻る import は無く、循環にもならない。`site-diagram.ts` は lib の外なので何を import してもよい |
| M1（`failedSlides`） | 直った。`site-diagram.ts:203` は `got.ok ? got.loaded.sources : new Map()` を渡しているので、`heads` の Map に替えても形は同じ。既定の export だけなら頭はパスのままなので、`test/site.test.ts:76-80` の呼び方と期待はそのまま通る。`/w/plan.ts#b: …` は `/w/plan.ts:` で始まらず、`/w/plan.ts: …` は `/w/plan.ts#b:` で始まらないので、前方一致で 2 つが混ざることはない。動画は `sources` に `v.src` で入っており、`sourceLabel(v.src)` は `v.src` のままなので今と同じ |
| M2 | 直った。`importDefine`（`load-source.ts:19-25`）の `import(... + ?FRESH_PARAM=…)` を `importModule` として切り出す形で、`fresh` の印は受け継がれる。トークンは呼ぶたびに新しい（`++freshCount` と `Date.now()`）ので、WeakMap が 1 回の描画で 1 回に抑え、次の描画（`renderDeck` を呼ぶたびに新しい `read`、`render-deck.ts:82`）で読み直す。確かめ方の「読み直し」と変異で捕まえられる |
| m1 | 直った（D3 119 行） |
| m2 | 直った（D3 129-130 行。`configureMeasure` → import の順は `load-source.ts:30-31` と同じ） |
| m3 | 直った（D3 131-133 行）。ただし同じ行が新しい誤りを持ち込んだ（下の m1） |
| m4 | 直った（確かめ方 178-179 行） |
| n1〜n5 | 直った（107・108・109-110・188・90 行） |

`read`（`seedVideos` が引数をそのまま返す。`deck-render-figure.ts:106-109`）は、`render-deck.ts:82` と `deck-plan-node.ts:41` でそれぞれ 1 回の描画に 1 つ作られ、
`renderDeckFigure`（`:109` / `:53`）・`drawColumnFigure`（`render-deck.ts` の `choose`）・`fillWidthWarning`（`:140` / `:81`）に渡り、
`renderDeckFigure` から `fillWidthWarning`（`deck-render-figure.ts:92`）と `drawColumnFigure` から `renderDeckFigure`（`:164`）にも同じものが渡る。
WeakMap の鍵として成り立つ。`deck-render-figure.ts` は SHELL（`shell.ts:16`）なので、モジュールの最上位に WeakMap を置いても core-purity の「状態」の規則に掛からない。
`loaded` を渡さない呼び方（`opts.loaded ?? new Map()`）は、その呼び出しだけの新しい Map が鍵になるので、共有しないだけで壊れない。
serve の `cache`（`render-deck.ts:84`）は `.ts` の図を持つスライドを鍵にしない（`hasSource`）ので、名前の書き換えで古いスライドが出ることはない（D4 は site の store だけでよい）。

## Blocker

なし

## Major

なし

## Minor

### m1: `sourceFills` という関数は無い。本当の読み手 `sourceSearchable` と `fillWidthWarning` の中の `loadOnce` はパスしか受けない

- 根拠: ADR 132-133 行「`renderDeckFigure`・`drawColumnFigure`・`fillWidthWarning`・`sourceFills` に渡っている」。`sourceFills` はリポジトリのどこにも無い
  （`grep -rn sourceFills` が 0 件）。`.ts` の図を読む所は、`renderDeckFigure` の `load`（`deck-render-figure.ts:40`）のほかに、
  `sourceSearchable(load, source)`（`:152-154`。呼ぶのは `:72` と `drawColumnFigure` の `:162`）と、`fillWidthWarning` の
  `loadOnce(loaded, cfg, opts.fresh)(source)`（`:133`）がある。どれも `(src) => Promise<Diagram>` でパスだけを渡す。
  D3 は「関数に名前を渡す」とだけ書くので、名前を渡し忘れた読み手は既定の export を読む。既定の export が無いファイルでは投げて `catch` され、
  `sourceSearchable` は false（'fill' のスライドで幅を探さず、自分の幅のまま描く）、`fillWidthWarning` は undefined（`deck-fill-width` の警告が出ない）になる。
  どちらも誤りにならず黙って違う図になり、確かめ方のどのテストも 'fill' のスライドの名前付きの図を描かないので捕まえない。
- 直し方: D3 の `sourceFills` を消し、「`loadOnce` は `(path, name?)` を受ける読み手を返し、`sourceSearchable`（`:72`・`:162`）と `fillWidthWarning`（`:133`）
  の呼び出しも名前を渡す」と書く。確かめ方の「選び方」に「`fit: 'fill'` のスライドに、幅を書かない名前付き export（既定の export の無いファイル）を置くと、
  幅を探して描かれる（`sourceSearchable` が true）」を 1 つ足す。

## nit

### n1: `loadOnce` が見る順（図の Map が先、import が後）を書く

- 根拠: ADR 133 行「`loadOnce` はこの WeakMap から `importModule` の Promise を取って export を選ぶ」。動画は `seedVideos` が図の Map に先に入れており
  （`deck-render-figure.ts:107`、鍵は `.mp4` / `.webm` のパス）、今の `loadOnce` は図の Map を先に見る（`:113-114`）ので import しない。
  文だけ読むと、WeakMap の import が先に来るようにも読める。
- 直し方: 「`loadOnce` はまず図の Map（`sourceLabel` の鍵）を見て、無いときだけ WeakMap の `importModule` を使う（動画は図の Map に先に入っている）」と書く。

### n2: 「図を返さなかった」の型が `undefined` のとき

- 根拠: D2 103・108 行の文は型を `（string）` のように添える。いちばんありそうな間違いは `return` を書き忘れた関数（`undefined`）。
- 直し方: 型が `undefined` のときは「（undefined。return を書き忘れていないか）」を添える。好みなので、実装のときでよい。

## 総評

収束した。2 回目の Major 2 件（`sourceLabel` の置き場と `fresh` の受け継ぎ）は、コードと突き合わせて正しく直っている。`sourceLabel` は core の
`deck-spec-core.ts` に置け、shell の `deck-render-figure.ts` も lib の外の `site-diagram.ts` も使える。`lib/site.ts` は Map を受けるだけで import を足さないので、
core-purity にも循環にも掛からない。`failedSlides(errors, heads)` は `site-diagram.ts:203` の呼び出しと `test/site.test.ts` の今の呼び方のまま成り立つ。
`importModule` と WeakMap（鍵は `read`）は `render-deck.ts`・`deck-plan-node.ts`・`seedVideos` の流れと合う。
決定どうしの矛盾は見つからなかった（D1 の `#default` と D4 の鍵、D2 の確かめの置き場と D3 の読み込みの順、D3 の `sources` を変えないことと
監視・reads・cache は一致している）。残る m1 は D3 の 1 行の誤り（無い関数の名前）と、名前を渡す読み手 2 か所の書き漏れで、直せば実装に渡せる。
