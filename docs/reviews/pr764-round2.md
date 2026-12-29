# PR #764 review (Opus, round 2)

対象: base `origin/main` @ `23663c02` … head `feat/deck-ts-named-export` @ `54878376`(ADR 0148、決定)

## 結論

1 回目の 6 件(B1・m1・m2・n1〜n3)はすべて直っている。PR 全体を見直し、ADR 0148 の D1〜D6 との食い違いは無かった。手で確かめたこと:

- D1: `readDeckFile`(`lib/deck-file.ts:62-68`)。`.ts` / `.json` で終わるものはパスのまま、そうでないときだけ最後の `.ts#` で切る。名前の形はファイルの有無より先に見る。無いファイルの文に名前は付かない。`#default` は `exports` に入らない。誤りの文は ADR と同じ。
- D2: `deckExport`(`lib/load-source.ts:58-73`)の 3 つの文、添え書き(図そのもの・Promise・undefined・`#svg` / `#html`)、関数の export の一覧(`default` を除く・辞書順・最大 8)、既定の export の「図を返さなかった」は ADR の文と一字一句同じ。`Object.hasOwn` に変わった(n2)。
- D3: `loadOnce`(`lib/deck-render-figure.ts:114-135`)の順は `configureMeasure` → `importModule` → 選ぶ → 呼ぶ → 確かめる → `applyConfig` → `sourceDir`。`WeakMap<read, Map<ファイル, Promise<モジュール>>>` で 1 回の描画に 1 回の import(fresh でも)。名前は `renderDeck` / `planDeckFile` のすべての呼び出し(`renderDeckFigure`・`drawColumnFigure`・`fillWidthWarning`)と、中の `sourceSearchable`・`fillWidthWarning` の読み込み・`fillWidthWarning` の探索の描画(`base`)に届いている。デッキの経路で名前なしの `loadDiagram` は残っていない(`slides-diagram.ts:124` は `slides <source.ts>`、`pptx-diagram.ts`・`build`・`check`・`notes`・`show` は単独の CLI)。`sources` はパスのままで、`serve` の監視(`render-thread.ts:39`)・`site` の reads(`site-diagram.ts:194`)・cache の `hashOf` / `depsSha256` / `moduleFiles` は変わらない。
- D3 の公開のサイト: `placeholderReason` は `#名前` まで頭を切り、全文を出さない。`failedSlides` は `figureHeads`(`sourceLabel`)の頭を `:` まで含めて比べるので、`#b` と `#boom`、既定と名前付きを取り違えない。
- D4: `site-cache-io.ts:171` が `export` を名前付きのときだけ足す。既定の export の鍵は固定値(`22a730a3…`)で守られ、`#a` → `#b`・helper・ファイルの書き換えで描き直すことを `site` を回して見ている。
- D5・D6: schema の pattern と文、README・`references/slides.md` は ADR どおり。`loadDiagram` / `importDefine` の振る舞いは変わらない(`defaultExport` へ切り出しただけ)。`bad-default.ts` を `loadDiagram` で読んだときの文を、main と同じ `Cannot create property 'measure' on string 'not a diagram'` で固定した(n3)。
- 例: `examples/highlight-table.ts` の数字は合う(上位 3 拠点 412+368+295=1,075、全 10 拠点 1,981、54%、4 位以下は 210 件以下)。拠点名は「拠点 A」〜「拠点 J」、出典は「説明用の作り話のデータ」。文も数字も作り話の一般的なもの。`top()` は `[...SITES].sort()` で写しを並べ替え、既定の export(`export default top`)も持つ。
- `npx tsc --noEmit -p .` は通る。`biome lint`(変えたファイル)は警告なし。`test/deck-ts-named-export.test.ts`(11 件)・`schema-files`・`pure-exports`・`site`・`site-cache`・`side-effects`・`deck-fill-width-warning`・`core-purity`・`pure-entries`・`web-entry`・`deck-refs` は通る。
- 変異(作業用の写しで 1 つずつ当てた): `placeholderReason` の `#` を消す・`figureHeads` が名前を付けない・WeakMap をやめる・WeakMap の import から `fresh` を外す・`deck-plan-node.ts` / `render-deck.ts` の `drawColumnFigure` から名前を外す・`renderDeckFigure` の中の `fillWidthWarning` と探索の `base` から名前を外す・既定の export の「図でない」の確かめを外す、はどれもテストが落ちた。落ちなかったのは m1 の 2 か所だけ。
- CI(`gh pr checks 764`)は、この head では `ooxml-xsd`・`pack` が pass、test(3 分割)・smoke・golden は走っている途中(結果はまだ見ていない)。

converged: yes(Blocker 0・Major 0・Minor 1・Nit 0)。m1 はテストを足すだけで、コードは直さなくてよい。

## 前の round

| 指摘 | 状態 | 確かめたこと |
| --- | --- | --- |
| B1 `sourceLabel` を名指しするテストが無い | 直った | `test/deck-ts-named-export.test.ts:154-157` が `sourceLabel` を import して 2 つの形を断言する。`node --test test/pure-exports.test.ts` が通る |
| m1 段の図の `sourceSearchable` と `fillWidthWarning` の中の読み込み | 直った | `:141-152` が既定の export の無いファイルで `drawColumnFigure(..., 640, ..., 'free')` の `ok` と、`renderDeckFigure({name: 'fixed', fill})` の `fillWidth` を見る。2 か所の名前を消す変異は、どちらもこのテストで落ちた |
| m2 `planDeckFile` の確かめが弱い | 直った | `:96-102` がスライドごとの図の文(`renderDeck` と同じ並び)と `warnings` が空であることを断言する。空の確かめだった import の数の断言は消した(1 回の import は `renderDeck` の fresh ありで見ている。WeakMap をやめる変異で落ちる) |
| n1 JSDoc の位置 | 直った | `sourceLabel` は `figurePath` の JSDoc の前(`lib/deck-spec-core.ts:171-174`)、`figureHeads` は `failedSlides` の JSDoc の前(`lib/site.ts:164-174`) |
| n2 `hasOwnProperty.call` | 直った | `Object.hasOwn(mod, name)`(`lib/load-source.ts:64`)。`biome lint` で警告なし |
| n3 D6 の断言が弱い | 直った | `:129` が `loadDiagram` の文を main と同じ `Cannot create property 'measure' on string 'not a diagram'` で固定する |

(54878376 は `test/fixtures/side-effects.json` の `site-diagram.ts` の数も 542 → 543 にしている。`figureHeads` の import を 1 つ足した分で、`side-effects.test.ts` は通る。)

## 指摘

### m1 (Minor): 自動の段(shares を選ぶ段)の `fillWidthWarning` に名前が届くことを、どのテストも見ていない
- `lib/present/render-deck.ts:140`、`lib/deck-plan-node.ts:81`(どちらも `fillWidthWarning(..., {…, loaded: read, name: named(figureKey(i, j))})`)、`test/deck-ts-named-export.test.ts:79-103`・`:141-152`。
- 根拠: 作業用の写しで、この 2 か所の `name: named(figureKey(i, j))` を消しても `test/deck-ts-named-export.test.ts` の 11 件はすべて通った。今のテストが見ている `fillWidthWarning` は `renderDeckFigure` の中のもの(`lib/deck-render-figure.ts:94`。スライドの図と、幅を書いた段の図)だけで、`autoColumns` の段(`fit: 'fill'` で段の `width` を書かない)の後で呼ぶこの 2 か所は通らない。`fillWidthWarning` は読み込みの誤りを `catch { return undefined }` で握りつぶすので、名前を渡し忘れると、既定の export の無いファイルでは `deck-fill-width` の警告が黙って消え、既定の export のあるファイルでは**別の図(既定の export)の幅で**警告を出す(誤った警告)。ADR D3 が「渡し忘れると黙って悪くなる」と書いた種類の所で、1 回目の m1 と同じ種類の穴が呼び出し側に残っている。手で確かめた形: 既定の export の無い `t.ts` に `export function fixed()`(`width: 1200` の 5 列の表。`test/deck-fill-width-warning.test.ts:30-35` と同じ行)と `export function free()`(幅なし)を置き、`{slides: [{title: '1', columns: [{figure: 't.ts#fixed'}, {figure: 't.ts#free'}]}]}` を `renderDeck` で描くと、`warnings` に `slides[0].columns[0].figure: [deck-fill-width] width を 940 にする(または書かない)と、…` が出る。`render-deck.ts:140` の名前を消すと `warnings` は空になり、`errors` も空のまま。
- 直し方: `test/deck-ts-named-export.test.ts` の `:141` のテストに、上のデッキを足す。`renderDeck` の `warnings` と、`planDeckFile` の `warn` で集めたものの両方に、`/^slides\[0\]\.columns\[0\]\.figure: \[deck-fill-width\]/` に合う行が 1 つあることを断言する(`renderDeck` は `render-deck.ts:140`、`planDeckFile` は `deck-plan-node.ts:81` を通る)。コードは直さなくてよい。
