# PR #665 レビュー round 1: デッキの JSON を Claude の Slides に書き出す(ADR 0122 S2b)

- 対象: `feat/slides-deck`(`git diff feat/slides-export...HEAD`、8a99ab4f。基点は PR #664 の `feat/slides-export`)。merge 0abee836 の解消のうち、同じファイルに触れる所(`lib/slides/export.ts` の `writeSlide`)も見た
- 範囲: `lib/deck-plan-node.ts`(新規)、`pptx-deck-diagram.ts`、`slides-diagram.ts`、`lib/slides/{export,read,write}.ts`、`lib/pptx/slide-core.ts`、`lib/deck-layout.ts`、README、`test/slides-export.test.ts`、`test/fixtures/side-effects.json`
- 照合したもの: ADR 0122 の D1〜D7(とくに D2 の注記、D4 のデッキの倍率と飾り、D6 の h2・aside・id)、AGENTS.md の完了の定義
- 実行したもの:
  - `node --test test/slides-export.test.ts test/pptx-deck.test.ts`: 20 合格、1 skip(pml.xsd の検証、従来どおり)、失敗 0
  - `pnpm typecheck`・`pnpm lint`: 通る
  - `test/core-purity.test.ts`・`test/pure-exports.test.ts`・`test/side-effects.test.ts`(下の M1)
  - 全テスト(`node --test "test/*.test.ts"`): 5202 件中 9 件が失敗。この PR に関わるのは core-purity と pure-exports(M1)。ほかの 7 件(絵文字の字体、Chromium との文字幅、examples の lint、システムの字体)は、この手元の字体の環境によるものとみて、この PR の差分とは突き合わせていない
  - CLI: `examples/areas-deck.json`・`examples/forest-deck.json`、自作のデッキ 3 つ(下)
  - PPTX が変わらないこと: 基点(`feat/slides-export`)の worktree と HEAD で `pptx-deck` を同じデッキに回し、`.pptx` のバイト列と標準エラーを比べた
  - 単体の図の書き出しが変わらないこと: 全 227 examples を `slides` に一度に通し、基点と HEAD の各スライドの HTML を比べた

自作のデッキ(スクラッチ。リポジトリには置かない):

- d1: `pageNumbers`、3 段の `sections`、表紙、`layout: "here"` の地図、図の頁(ノートに `</aside><script>`)、注記の線(ラベルに `x --> y <z> & --!>` と `a-->b`)を持つ自作の図、`layout: "question"`、図のない頁(lead・callouts・source)。見出しや節の名前にも `<` `&` を入れた
- d2: 無い図のファイルと、長すぎる出典(エラーの経路)
- d3: `breadcrumb: {progress: true}`、頁番号なし、デッキの題なし、最初の頁は題のない図だけ、`breadcrumb: false` の頁、24px では 1664px に入らないパンくず

## 結論

**収束していない(no)**。Blocker 0、Major 1、Minor 5、nit 4。

組版の中身は良い。PPTX のデッキは、3 つのデッキ(areas・forest・d1)で `.pptx` が基点とバイト単位で同じで、警告・エラーの文と順も同じだった(d2 の「無い図」も同じ 1 行で止まる)。単体の図の書き出しは、227 枚のうち 3 枚だけが変わり、変わったのは `<svg>` の `aria-label` だけ(m2 と、注記が 1 本ずつの絵になった改善)。止めるのは、純粋さのテストが新しく落ちる M1 だけ。

---

## Major

### M1. `pnpm test` が落ちる: `deck-plan-node` が SHELL に無いのにシェルのモジュールを読み、`export.ts` にモジュールの上の `Set` が増えた

`test/core-purity.test.ts` の「the rendering core reaches no I/O and holds no module-level state」が、この PR で次の 6 件を新しく出す:

```
deck-plan-node: imports the shell file config
deck-plan-node: imports the shell file measure
deck-plan-node: imports the shell file deck-file
deck-plan-node: imports the shell file deck-load-selective
deck-plan-node: imports the shell file deck-render-figure
slides/export: top-level mutable Set
```

再現:

```
node --test test/core-purity.test.ts
```

`lib/deck-plan-node.ts` は、ファイル先頭のコメントでも「Node only: reads the deck's figure files」と言っている。シェルのモジュールなので、`test/core-purity.test.ts` の `SHELL` に理由つきで載せる(テストの「every SHELL entry … still has a reason to be a shell」も通る形で)。`export.ts` の `CHROME` は `ReadonlySet` にするか、関数の中に移す(`read.ts` の `CONNECTOR_BANDS` も同じ指摘を受ける。下の注)。

AGENTS.md の完了の定義(`pnpm test` が通る)に反し、CI のテストが赤になる。

注: 基点の `feat/slides-export` でも、このテストは `slides/read: top-level mutable Set` で落ち、`test/pure-exports.test.ts` は `slides/read:planMarked` など 9 つの関数で落ちる(PR #664 から持ち越し)。それは #664 で直すものだが、#665 はその上に 6 件を足している。#664 の修正を取り込んだあと、両方のテストが通ることを確かめる。

---

## Minor

### m1. 注記の `aria-label` が元の文字を壊す。ラベルのない注記が種類の名前にならない(D2)

`planMarked` の `markConnect` は、注記のラベルを `<!--band:annot …-->` に入れる前に、`-` を `‐`(U+2010)に、`<` `>` `&` を空白に変える。`write.ts` はその帯の名前を、そのまま `aria-label` にする。d1 の s04 では次のようになった:

```
<svg aria-label="注記: x ‐‐  y  z    ‐‐!" …>     ← ラベルは「x --> y <z> & --!>」
<svg aria-label="注記: a‐‐ b" …>               ← ラベルは「a-->b」
```

XML のコメントに書けないのは `--` と末尾の `-` だけで、`<` `>` `&` はそのままでよい(`lib/slides/xml.ts` がコメントの終わりを `-->` で探すなら、`>` も問題にならない)。また、`-` の置き換えは読み上げで「A-B」を別の字にする。コメントの中は `encodeURIComponent` などで符号化し、読むときに戻せば、文字を失わない。`'-->'` の入ったラベルが帯の印を壊さないことを確かめるテストも無い(m5)。

もう 1 点、ラベルのない注記の `aria-label` は「注記」になる。ADR D2 は「`aria-label` は注釈の文字(なければ「括弧」「吹き出し」の種類)」と決めている。`c.annot.kind`(`bracket` / `callout`)を帯の名前に入れれば、ADR どおりにできる。

### m2. 線のラベル(承認のチップ)が帯 `root` に入り、絵の `aria-label` が `root` になる

`read.ts` は「最後の帯のあとは `connects`」という読み方をやめ、`markConnect` が包んだ線だけを `connects` にした。線のラベル(`labelXml`)は包まれないので、帯は `root` になる。単体の図の比較で、`examples/approval-swimlane.ts`(s05)の承認のチップの印が、次のように変わった:

```
- <svg aria-label="connects" … viewBox="998 520 38 37">
+ <svg aria-label="root" … viewBox="998 520 38 37">
```

`root` は内部の言葉で、読み上げに意味がない(前の `connects` も良くはないが、少なくとも線の一部とわかった)。ラベルも `markConnect` の中で包むか(`labelXml` も `connects` の帯に入れる)、`root` の帯の絵には部品の名前(`pictureLabel` と同じ考え)を使う。

### m3. 飾りと見出しを、部品の名前だけで見分けている

`exportDeckSlides` は `part.name` が `breadcrumb` / `progress track` / `progress` / `page number` なら取り除き、`title` なら `<h2>` にする。頁番号の文字と「フッターがあるか」は、スライドの XML 全体への正規表現 `/name="page number"/` で取る。

デッキの組版の部品と、図の中の部品は、同じ名前の空間にある。いまの `lib/pptx/` が付ける名前(`nameOf` / `namedAs` / `bandName` の種類をすべて数えた: `text`・`box`・`label`・`item-…`・帯の種類など)には、ちょうどこれらになるものは無く、自作のデッキでも誤認は起きなかった。ただ、たとえば将来 `nameOf('title', …)` を文字なしで呼ぶ帯や、`title` という種類の帯ができると、図の中の部品が黙って `<h2>` になったり消えたりする。

デッキの部品は帯の印の外(`part.band === 'root'`)にあるので、`take` と `heading` に `part.band === 'root' &&` を足せば、図の部品は対象から外れる(m2 で線のラベルを `connects` に入れれば、`root` はデッキの部品だけになる)。頁番号も、`DeckSlideOut` に `got.deck.slides[i].page` を渡せば、XML を正規表現で探さずに済む。

### m4. ADR 0122 の状態の行が直っていない

この PR は公開の振る舞い(`svg-diagram slides <deck.json>`)を足すが、ADR 0122 の状態の行は「承認」のまま、段階の S2 にも、デッキの書き出しが入ったことが書かれていない。AGENTS.md の「公開の振る舞いを変えたら README と、該当 ADR の状態の行を直す」に当たる(README は直っている)。

### m5. デッキの書き出しのテストが、飾りの一部しか見ていない

追加されたテストは 1 つで、頁番号・パンくず・`<h2>`・`<aside>` を見る。次は見ていない:

- 進み具合のバー(位置と `width:%`。d3 では 1/3 で `33.3%`、最後で `100%` だった)
- パンくずを 24px・1664px で省略し直すこと(d3 では `… › コマ 1 … › 問 1 …` になった。13px の PPTX の省略のままだと出ない)
- 頁番号のないデッキの倍率(1664×824 の ×1.25)と、あるデッキの倍率(1664×792 の ×1.20)が、デッキの全スライドで同じこと
- 注記のラベルに `-->` があっても帯の印が壊れないこと(m1)
- `lost`(線として描かれない接続)の数

AGENTS.md は、新しいコードに変異を当てて落ちることを確かめるよう求めている。たとえば `CHROME` から `'progress'` を抜く、`crumbText` に `INNER_W, 24` を渡さない、`markConnect` の `-` の置き換えを消す、の 3 つは、いまのテストでは落ちない(`'progress'` は d3 のようなデッキがテストに無いため)。

---

## nit

- n1. 頁番号は、`<a:t>` の中身(XML でエスケープ済み)をそのまま HTML に入れている(`${page}`)。いまは数字だけなので害はないが、パンくずやノートと同じく `esc` を通すか、m3 のとおり `s.page` を渡して `esc` するほうが揃う。
- n2. 同じラベルの注記(ラベルのない括弧 2 本など)が続くと、帯の名前が同じになるので、`write.ts` の「続いている同じ帯は 1 つの `<svg>`」で 1 枚の絵にまとまる。ADR D2 は注記を「1 本ずつ 1 つの `<svg>`」としている。帯の名前に接続の番号を入れれば分かれる。
- n3. ノートの改行は `<aside>` の中でそのまま書かれ、HTML では 1 行に詰まる(d1 の s03)。PPTX のノートは行ごとに段落にする(`lib/pptx/deck.ts` のノートの頁)。型の `<aside>` が改行をどう扱うかを確かめ、要るなら `<br>` か段落にする。
- n4. `slides x.json` は、1 つの `.json` を必ずデッキとして読む。単体の図の JSON spec を渡すと、デッキの読み込みのエラーになる。使い方の文(`<deck.json>`)からはわかるが、エラーの文で「デッキとして読んだ」ことがわかるとよい。

---

## 確かめて問題がなかったこと

- **PPTX のデッキの振る舞い**: `deck-plan-node.ts` への切り出しは、元の処理を 1 行ずつ写したもの(`console.error` が `opts.warn` に、`fail` が `{ok: false}` の返り値になっただけ)。areas・forest・d1 で `.pptx` のバイト列が基点と同じ。警告の文と順も同じ。エラーの経路(d2 の無い図)も同じ 1 行で終了コード 1。`fontsOf(font)`・`configureMeasure`・図の読み込みの順も同じ。違いは `fontFilesOf(cfg.fonts)` を計画のあとで呼ぶことだけで、字体が無いときのエラーが警告のあとに出る(結果は同じ)。
- **trail の対応**: `planned` は `deck.slides.map(...)` で作られ、`deck` は地図・問い・項目を展開したあとのもの(`loadDeckSelective` が返すもの)。`got.planned[i]` と `got.deck.slides[i]` は構成上 1 対 1。d1 の here(s02)・question(s05)の頁でも、パンくずはその頁の節を指した。
- **表紙**: 頁番号・パンくず・進み具合は出ない(組版が表紙に trail と頁を付けない)。題は `<h2>`。フッターのあるデッキでは表紙にも `padding:128px 128px 160px` が付くが、倍率と置き場所はデッキ全体で同じなので、ずれない。
- **図のない頁**: 題・リード・callouts・出典だけの頁(d1 の s06)、題だけの頁(d3 の s03、`breadcrumb: false`)も書ける。
- **デッキの題**: `--title`、なければデッキの `title`、なければ最初の頁の名前(d3 では図の題「返金の手続き」)、なければ `Deck`。
- **パンくずの省略**: d3 で、24px・1664px に入るまで外側の節を「…」にした(残りの幅は 1662.9px)。
- **進み具合**: `at / of` は PPTX と同じ式で、一番外の節の中の位置。`breadcrumb: false` の頁も数に入るのも PPTX と同じ。
- **倍率と余白**: 頁番号のあるデッキは ×1.20(内容の下端が y 920)、ないデッキは ×1.25(1664×824 にちょうど入る)。どの自作デッキでも、128px の余白にかかる警告と、スライドの外に出る問題は 0。D7 の余白の検査は、フッターのあるスライドで y 920 までにしている。
- **HTML のエスケープ**: パンくず(`第1部&lt;i&gt;`)、見出し(`図の頁 &lt;h1&gt;&amp;`)、ノート(`&lt;/aside&gt;&lt;script&gt;…`)、問いの頁のノート、`deck.json` の題(JSON)は、どれも正しくエスケープされた。
- **注記の印が壊れないこと**: ラベルの `-->` は `‐‐` と空白になり、帯の印は壊れない(壊さずに済ませる方法は m1)。
- **merge 0abee836 の解消**: `writeSlide` は、#664 の round 1 の修正(ラスタを PNG に、読めない部品を問題に、表の行と列の上限、8px の注意、`drawingBytes`)をすべて持っている。
- **単体の図**: 全 227 examples の問題・警告の文は基点と同じ。線の箱を折れ点から取るようにした `write.ts` の変更でも、余白の警告は増えも減りもしなかった。
- `test/side-effects.test.ts` は合格(数の更新は正しい)。
