# PR #758 レビュー round 2（デッキで .ts の名前付き export を図に選ぶ `file.ts#name`。ADR 0148 の草案）

対象: `docs/adr-0148-deck-ts-named-export`（b5835db1）、base `origin/main`（3d6a9b7b）。
仕様: `docs/adr/0148-deck-ts-named-export.md`（状態: 提案）、`AGENTS.md`、1 回目の指摘 `docs/reviews/pr758-round1.md`。
読んだもの: `lib/deck-file.ts`・`lib/deck-load-selective.ts`・`lib/load-source.ts`・`lib/deck-render-figure.ts`・`lib/present/render-deck.ts`・
`lib/deck-plan-node.ts`・`lib/present/render-thread.ts`・`site-diagram.ts`・`site-cache-io.ts`・`lib/site-cache.ts`・`lib/site.ts`・`lib/error-format.ts`・
`lib/schema-files.ts`・`lib/measure.ts`（`configureMeasure`）・`lib/types/core.ts`（`Diagram`）・`test/helpers/shell.ts`・`test/core-purity.test.ts`・`test/site.test.ts`。

## 1 回目の指摘の確かめ

| 指摘 | 結果 |
| --- | --- |
| B1 | 直った。D3 の正規表現 `^(.*?\.[cm]?[jt]sx?(?:#[^:\s]+)?):` は `✗ /w/plan.ts#overview: …`・`#概要`・既定の export の `✗ /w/plan.ts: see #3: …` のどれも正しく切る。`shortReason` も `plan.ts#overview` を残す |
| M1 | 形は直った（`sources` はパスのまま、`exports` を足す。`finishDeckFile` は `{...loaded}` で写すので `exports` は落ちない）。ただし `sourceLabel` の置き場が新しい問題を持ち込んだ（M1 下） |
| M2 | 置き場は決まった。`render-deck.ts:82`・`deck-plan-node.ts:41` の `read` は `seedVideos` が引数をそのまま返すので、WeakMap の鍵として 1 回の描画で 1 つ。`renderDeckFigure`→`fillWidthWarning`（`:92`）、`drawColumnFigure`→`renderDeckFigure`（`:164`）も `loaded` を渡しており、1 回の import になる。ただし import の前半（`fresh`）が抜けた（M2 下）、`growColumnFigure` の記述は誤り（m1） |
| M3 | 直った。`loadDiagram` / `importDefine` を変えなければ `build`・`check` などの 10 か所の呼び出しの文は変わらない |
| m1 | 直った。D1 の規則と schema の pattern は、`a.ts#b.ts`・`x.ts#y.ts#z`（パス `x.ts#y.ts`、名前 `z`）・`plan.ts#a#b`・`x.json#a`・`a.ts#b.json` のどれでも同じ側に倒れる（`#a-b`・`#a b` は schema が通し D1 が断る。D5 に書いたとおり意図どおり） |
| m2〜m5 | 直った |
| n1〜n5 | 直った（n4 は D1 の 3 つ目、n5 は D2） |

`loaded` の鍵 `<パス>#<名前>` と既定の export の鍵 `<パス>` は衝突しない（名前付きはパスが `.ts` で終わり、名前は識別子なので `.ts` を含まない。動画の `src` は `.mp4` / `.webm`）。
例（`figs/plan.ts#overview`・`SITES`・`diff`・`token=SECRET`・`/w/plan.ts`）は作り話の一般的なもので、公開して問題ない。

## Blocker

なし

## Major

### M1: `sourceLabel` を `deck-file.ts` に置き `failedSlides`（`lib/site.ts`）から使うと、純粋な core が shell を import する

- 根拠: ADR 116-117 行「`deck-file.ts` に `sourceLabel(loaded, key)` を置き …… `failedSlides` は …… この頭で前方一致を見る（`site-diagram.ts` から `loaded` を渡す）」。
  `lib/site.ts` は `test/helpers/shell.ts` の SHELL に無い（core）。`deck-file.ts` は `shell.ts:12` で shell（`through` なし）。`test/core-purity.test.ts`
  は core が shell を値として import するのを断るので、`failedSlides` が `sourceLabel` を呼ぶ形はそのままでは CI で落ちる（AGENTS.md「`lib/` は純粋な core」）。
  加えて、誤りの頭を作るのは `renderDeckFigure`（`deck-render-figure.ts:58` の `formatBuildError(source ?? at(''), …)`）で、そこには `LoadedDeck` も
  `figureKey` も届かない（パスと名前だけが渡る）。`sourceLabel(loaded, key)` の形では `renderDeckFigure` が使えず、頭を作る所が 2 つになり、
  1 文字でもずれると `failedSlides` の前方一致が黙って外れる（誤りが「どのスライドでもない」になり、`--keep-going` がデッキごと落とす）。
- 直し方: `sourceLabel(path: string, name?: string): string` を 1 つ、core のファイル（`lib/site.ts` か、`deck-spec-core.ts` などの純粋なもの）に置き、
  `renderDeckFigure` と `site-diagram.ts` の両方がそれを呼ぶ。`failedSlides` の引数は `loaded` でなく「`figureKey` → 頭」の `ReadonlyMap<string, string>`
  にし、`site-diagram.ts:203` で作って渡す（`got.ok` でないときは今と同じ空の Map。`test/site.test.ts:77-80` の呼び方もそのまま使える）。
  D3 と U1 にこの置き場を書く。

### M2: 1 回の import の置き場で、`fresh` の import（`importDefine` の前半）がどこから来るかが書かれていない

- 根拠: D3（121-125 行）は「`loadOnce` は WeakMap からモジュールを取って export を選ぶ」「`load-source.ts` は読み込みの**後半**（`applyConfig`・
  `configureMeasure`・`sourceDir`）を切り出す」とだけ書く。今モジュールを import するのは `importDefine`（`load-source.ts:19-25`）で、そこが
  `fresh` のとき `?${FRESH_PARAM}=…` を付け、`resolve-hook.ts` がそれを helper へ渡して監視の読み直しを成り立たせている。`importDefine` は
  既定の export を取り出して `no default export function` を投げるところまで一体なので、名前付きの経路はそのままでは使えない。
  実装者がデッキ側で `import(pathToFileURL(abs).href)` を書き直すと、`fresh` の印が抜け、`serve` で名前付きの図を直しても描き直されない
  （既定の export の図は直る）。確かめ方（166 行）は「1 回の描画で最上位が 1 回」だけで、2 回目の描画で読み直すことを見ていないので、この漏れを捕まえない。
- 直し方: D3 に「`importDefine` を `importModule(abs, {fresh})`（`fresh` の印を付けて import する）と、既定の export を選ぶ部分に分け、
  `importDefine` と WeakMap の両方が `importModule` を使う」と書く。確かめ方に「`renderDeck`（`fresh`）で描き、名前付き export の `.ts` と、
  それが import する helper を書き換えて、もう 1 度描くと図が変わる」を足し、変異に「WeakMap の import から `fresh` を外す」を足す。

## Minor

### m1: `growColumnFigure` は `.ts` の図を読まないので、`loaded` も名前も要らない

- 根拠: `deck-render-figure.ts:175` `if (source) return drawn;`（`.ts` の図は大きな文字で描き直さない。`renderDeckFigure` の中の `grown` も `:63` で同じ）。
  ADR 115 行は `growColumnFigure` に名前を渡すと書き、122-123 行は「`growColumnFigure` には …… 今は渡っていないので、渡す」、確かめ方 165 行は
  1 回の import を「`growColumnFigure` を通る」図で確かめると書く。どれも当たらない（渡しても使われず、テストも何も確かめない）。
  「レビューで直したこと」の M2 の行も同じ。
- 直し方: D3 から `growColumnFigure` を外し、「`growColumnFigure` と `grown` は `.ts` の図をそのまま返すので変えない」と 1 行書く。確かめ方 165 行を
  「`drawColumnFigure`・`fillWidthWarning` を通る」に直す。

### m2: `configureMeasure` は今、import の**前**に呼ばれている

- 根拠: `load-source.ts:30-31` は `configureMeasure(config)` → `importDefine` → `define()` → `applyConfig` の順。D3 125 行は `configureMeasure` を
  「後半」に数える。その順で切り出すと、`define()` とモジュールの最上位が、プロジェクトの `measure` / `fonts` を設定する前に動く（今と順が変わる。
  `loadDiagram` の振る舞いは同じ、という同じ行の主張とも合わない）。
- 直し方: 「`configureMeasure` → import（M2 の `importModule`）→ export を選ぶ → 呼ぶ → 図かを確かめる → `applyConfig`・`sourceDir`」の順を D3 に書く。

### m3: D3 で `loaded` が 2 つの意味で使われている

- 根拠: 116-117 行の `sourceLabel(loaded, key)`・「`site-diagram.ts` から `loaded` を渡す」は `LoadedDeck`、121-123 行の `WeakMap<loaded, …>`・
  「`loaded` は …… 1 回の描画に 1 つ作り」は `deck-render-figure.ts` の `Map<string, Promise<Diagram>>`（呼ぶ側では `read`）。`LoadedDeck` を
  WeakMap の鍵にすると、`deck-render-figure.ts` の関数には届かない。
- 直し方: WeakMap の側を「`read`（`seedVideos` が返す、図の Map）」と書き分ける。M1 の直しで `sourceLabel` が `LoadedDeck` を取らなくなれば、
  D3 の `loaded` は 1 つの意味になる。

### m4: `failedSlides` の確かめが、手で書いた誤りの文だけになっている

- 根拠: 確かめ方 167 行は `failedSlides` に誤りの文を渡す形。M1 のとおり頭を作るのは `renderDeckFigure` なので、手で書いた文では
  「描いた側の頭」と「比べる側の頭」のずれを捕まえない。
- 直し方: 同じファイルの既定の export と `#b`（`#b` だけが投げる）を別のスライドに置いたデッキを `renderDeck` で描き、その `errors` をそのまま
  `failedSlides` に渡して `#b` のスライドだけが返ることを確かめる。

## nit

### n1: D2 の「`#` の無い `plan.ts` を書いたときだけ」

- 根拠: 107 行。D1（92 行）で `#default` も `#` が無いのと同じになるので、`plan.ts#default` でも `no default export function` が出る。
- 直し方: 「`#` の無い `plan.ts`（と `plan.ts#default`）を書いたときだけ」にする。

### n2: デッキの既定の export が図を返さないときの文が書かれていない

- 根拠: D2 104 行は「文の頭は `<パス>`、名前は付けない」とだけ言い、103 行の文は `"diff" が diagram() を返さなかった` と名前を含む。
- 直し方: 既定の export のときの文を 1 つ書く（例: `✗ <パス>: 既定の export が diagram() を返さなかった（string）。…`）。

### n3: 図そのものの export と async 関数への文

- 根拠: オーナーへの問い 3 は「誤りの文が直し方を言う」とするが、`export const overview = diagram(...)` は D2 の「関数でない（object）」になり、
  図だと分かっていることを言わない。`export async function` は「diagram() を返さなかった（object）」になる。
- 直し方: 値が `add` と `bands` を持つときは「（図そのもの。関数で包む）」、呼んだ結果が Promise のときは「（Promise。async にしない）」を添える。

### n4: 変異「WeakMap をやめる」を落とすのは `fresh` の描画だけ

- 根拠: `fresh` が無いとき、Node は同じ URL のモジュールを 1 度しか読まないので、WeakMap が無くても最上位は 1 回しか動かない。
  確かめ方 166 行の `planDeckFile`（`fresh` なし）の数え方は、この変異を落とさない。
- 直し方: 変異の行に「`renderDeck` の `fresh` ありの数え方で落ちる」と書く。

### n5: D1 の 2 つの誤りの順

- 根拠: 名前の形が悪く、ファイルも無いとき（`nope.ts#a-b`）、どちらを言うかが書かれていない。
- 直し方: 「名前の形を先に見る（ファイルを見ずに直せるため）」など、どちらかに決めて書く。

## 総評

1 回目の Blocker と Major は、形としてはどれも直っている。`sources` をパスのままにしたことで、監視・reads・hash・deps・`moduleFiles` は本当に
何も変えずに済み、WeakMap の置き場も `read` の流れ（`seedVideos` → `renderDeckFigure` / `drawColumnFigure` / `fillWidthWarning`）と合っている。
残るのは、直しが持ち込んだ 2 点。`sourceLabel` を shell の `deck-file.ts` に置いて core の `lib/site.ts` から使う形は FCIS の検査に掛かり、
頭を作る所も 2 つに割れる（M1）。WeakMap の import は、`importDefine` が持つ `fresh` の印をどう受け継ぐかが書かれておらず、監視での読み直しを
黙って失いうる（M2）。どちらも D3 の数行で決められるので、直せば実装に渡せる。
