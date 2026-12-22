# PR #665 レビュー round 2: デッキの JSON を Claude の Slides に書き出す(ADR 0122 S2b)

- 対象: `feat/slides-deck` の 5db21a40(`feat/slides-export` の 5f82914f を取り込み、round 1 の指摘を直した merge)
- 照合したもの: round 1(`docs/reviews/pr665-round1.md`)の指摘、merge の解消(`lib/slides/export.ts`・`slides-diagram.ts`)、ADR 0122 の D2・D4・D6・D7
- 実行したもの:
  - `node --test test/slides-export.test.ts test/core-purity.test.ts test/pure-exports.test.ts test/side-effects.test.ts test/pptx-deck.test.ts`: 34 件、合格 33、skip 1(pml.xsd、従来どおり)、失敗 0
  - `tsc -p .`: 通る
  - `biome lint .`(`pnpm lint` と同じ。`pnpm` は手元で install を求めて止まったので、`node_modules/.bin/biome` を直に呼んだ): **62 errors**(下の M1)
  - CI(run 50916331598、head 5db21a40): `test (1/3)` が `pnpm lint` で失敗し、その後のテストは skip
  - 全テスト(`node --test "test/*.test.ts"`): 5205 件、失敗 7。round 1 の 9 件から core-purity・pure-exports が消え、残りは round 1 と同じ 7 件(絵文字の字体、Chromium との文字幅、examples の lint、システムの字体。手元の字体の環境によるもの)
  - PPTX が変わらないこと: 基点(5f82914f)の worktree と HEAD で、`pptx-deck`(areas・forest)と `pptx`(全 227 examples、`--out-dir`)を `SOURCE_DATE_EPOCH` を揃えて回し、`.pptx` をバイト単位で比べた
  - 単体の図の書き出し: 全 227 examples を基点と HEAD で `slides` に通し、出力を比べた
  - CLI(スクラッチ `rev665r2/cli/`): round 1 の d1・d2・d3、画像のある図を持つデッキ d4、ラベルのない括弧 2 本・`end-`・`issue #12` の注記を持つ図、`--out` の決まり(下)

## 結論

**収束していない(no)**。Blocker 0、Major 1、Minor 2、nit 4。

round 1 の M1 と m2〜m4、n1 は直った。merge の解消も正しい(デッキの経路も、図の経路と同じ `--out` の検査・前の書き出しの削除・ラスタの倍率を通る)。PPTX はデッキも単体の図もバイト単位で基点と同じ(`markLabel` を渡さないときの出力は変わらない)。止めるのは、CI の `pnpm lint` が落ちる M1 だけ。

訂正: round 1 で「`pnpm lint` は通る」と書いたが、誤りだった。基点の `feat/slides-export` の時点で `lib/slides/` に `noNonNullAssertion` の error が 53 件あり、round 1 の HEAD(c346d50d)では 58 件だった。

---

## Major

### M1. `pnpm lint` が落ち、CI のテストが走らない(この PR で 9 件増えた)

`biome.json` は `style/noNonNullAssertion` を error にしている(`lib/` は `must()` を使う決まり、7ba5d028)。`biome lint .` の error は、基点 53 件 → HEAD 62 件。この PR が足したもの:

- `slides-diagram.ts:70`(`rest[0]!` ×2)、`:111`(`got.deck.slides[i]!.page!`、`got.deck.slides[i]!.trail!`。それぞれ 2 件として数えられる)
- `lib/slides/export.ts:62`(`extras.take!(p)`)
- `lib/slides/write.ts` の 2 件(merge で増えた行)

CI(run 50916331598)の `test (1/3)` は `Run pnpm lint` で失敗し、シャード 1 のテストと examples の検査は skip された。AGENTS.md の完了の定義(CI の typecheck・lint・テスト)に反する。

直し方: この PR の 9 件は、`must()` か、値を先に変数に取って絞る(例: `const s = got.deck.slides[i]; ...(s?.page ? {page: s.page} : {})`、`take` は `const take = extras.take; parts.filter(p => !take(p))`)。基点から持ち越した 53 件は #664 で直すもの(#664 の CI も同じ `test (1/3)` で赤)だが、#665 が緑になるには両方が要る。直したら `pnpm lint` を手元で通すこと。

---

## Minor

### m1. 新しいテストが、直した振る舞いの一部を見ていない(round 1 m5 の続き)

足された 3 つのテストは良い(倍率 ×1.25・フッターなし・進み具合 50%・パンくずの省略、注記の名前)。ただ、次は今のテストで落ちない:

- ラベルのない注記の名前「括弧」「吹き出し」(手で試すと出た。テストの図 `bracket-callout.ts` はどちらもラベルを持つ)
- `-` の置き換え(`-(?=-|$)`)。ラベルに `-->` や末尾の `-` があっても帯の印が壊れないこと。手で試すと `x --> y` は「注記: x ‐-&gt; y」、`end-` は「注記: end‐」になり、壊れなかった
- テストの名前の「a connect label sits in the connects band」を確かめる assert が無い(本文は注記の 2 つの名前だけを見る)
- デッキの書き出しが、前の書き出し(図でもデッキでも)を消してから書くこと。手で試すと、`figure.html` → デッキ 6 枚 → デッキ 4 枚の順で、前のスライドは残らなかった
- `part.band === 'root'` の絞り(図の中の `title` という名前の部品は `<h2>` にならない)

いずれも小さな単体テスト(`planMarked` と `readSlide` を直に呼ぶ、`exportDeckSlides` を合成した `DeckSlideOut` で呼ぶ)で足りる。

### m2. ラベルのない同じ種類の注記が、1 枚の絵にまとまる(round 1 n2 を格上げ)

round 1 で帯の名前が「括弧」「吹き出し」になったので、ラベルのない括弧が続くと、帯の名前がちょうど同じになり、`write.ts` の「続く同じ帯は 1 つの `<svg>`」でまとまる。手で試すと、離れた 2 本の括弧が `aria-label="括弧"`、幅 1610px の 1 枚の絵になった。ADR D2 の「1 本ずつ 1 つの `<svg>`」に反し、読み上げでは括弧が 1 つに聞こえる。ラベルがあるときも同じ文字の 2 本なら同じことが起きる。`markConnect` で帯の名前に接続の番号を足し(`annot#<i> 括弧` など)、`write.ts` の `aria-label` を作るところで外せば分かれる。round 1 の修正で起きやすくなったので Minor にした。

---

## nit

- n1. ノートの改行は、`<aside>` の中でそのまま書かれる(round 1 n3、未対応)。d4 の `一行目\n二行目` も同じ。
- n2. `slides x.json` に単体の図の JSON spec を渡したときのエラーの文(round 1 n4、未対応)。
- n3. README の Slides の節に「線は x-connector になるが、箱を動かしても線はついてこない」が 2 回ある(511 行と 515 行)。#664 の merge から持ち越したもので、この PR の差分ではないが、この節を触ったときに 1 つにするとよい。
- n4. デッキの絵のラスタの倍率は `place.k`(×1.2)で決まるが、デッキの図は組版で縮められている(d4 では 68%)ので、実際に描かれる倍率より大きい。PNG が細かくなるだけで害はない(d4 の 00.png は 1248×848 を 506×344 で表示)。図の経路と同じ式なので、そのままでよい。

---

## round 1 の指摘の確認

| round 1 | 状態 | 確かめたこと |
|---|---|---|
| M1 core-purity | 直った | `deck-plan-node` が `test/helpers/shell.ts` の `SHELL` に理由つきで載り、`CHROME`・`CONNECTOR_BANDS` は `ReadonlySet`。core-purity・pure-exports・side-effects は合格 |
| m1 注記の `aria-label` | 直った | `<` `>` `&` は残り、`-` は「次も `-`」か「末尾」のときだけ `‐` になる。ラベルがなければ「括弧」「吹き出し」。全 227 examples の差は、`bracket-callout`・もう 1 つの図で `connects` が「注記: …」になったことだけ |
| m2 線のラベルが `root` | 直った | `markLabel` で `connects` の帯に入る。`approval-swimlane` の承認のチップは `aria-label="connects"`(基点と同じ) |
| m3 名前だけで飾りを見分ける | 直った | `take`・`heading` は `part.band === 'root'` のときだけ。頁番号は `got.deck.slides[i].page`(`withPageNumbers` が表紙以外に付ける)から取り、フッターの有無も `page` で決める。d1・d3 の頁番号・パンくず・進み具合・`<h2>` の数は round 1 と同じ |
| m4 ADR の状態の行 | 直った | 「S2 は #664 と #665 で実装」 |
| m5 テスト | 一部 | 上の m1 |
| n1 頁番号のエスケープ | 直った | `esc(page)` |
| n2 同じ名前の注記 | 未対応 | 上の m2 |
| n3・n4 | 未対応 | 上の n1・n2 |

## 確かめて問題がなかったこと

- **`markLabel` を渡さないときの PPTX**: `planSlideWith` は `markLabel && x ? markLabel(x) : x` なので、渡さなければ前と同じ文字列。基点と HEAD で、`pptx-deck` の areas・forest、`pptx --out-dir` の全 227 図が、バイト単位で同じ。標準エラーも同じ。
- **merge の解消(`lib/slides/export.ts`)**: `writeSlide` は図の経路とデッキの経路で共通で、`rasterize(out.svg, place.k)` も両方に効く。`finish` は `uploads.json` を空でも書くので、デッキの書き出しも次の書き出しの目印になる。`DeckSlideOut.page` の追加と `CHROME` の型の変更は、#664 側の変更とぶつかっていない。
- **merge の解消(`slides-diagram.ts`)**: `--out` の検査(ファイルなら断る、空でなく前の書き出しでもなければ断る、`uploads.json` が読めなければ消す前に断る)は、図かデッキかを決める前に行われ、両方の経路が同じ `write` を通る。前のスライドの削除の正規表現 `^(figure|s\d+)\.html$` はデッキの `sNN` を含む。デッキの計画が失敗したとき(d2 の無い図)は `write` を呼ばないので、何も消さない(終了コード 1、前の書き出しの 4 枚は残った)。CLI で試した順: 画像のある図(`figure.html`・`assets/00.png`・`01.png`)→ デッキ d1(6 枚、`assets` は空、`uploads.json` は `[]`)→ デッキ d3(4 枚、`s05`・`s06` は消えた)→ d2(失敗、4 枚は残った)。中身のある別のフォルダ(`keep.txt`)は終了コード 2 で断られ、何も消えなかった。壊れた `uploads.json` も消す前に断られた。
- **デッキのラスタ**: 画像のある図を持つデッキ(d4)で、2 枚の絵が `assets/00.png`・`01.png`(PNG)になり、`uploads.json` と `<img data-upload>` が対応した。倍率は図の経路と同じ `Math.max(2, Math.ceil(k))`。
- **単体の図の書き出し**: 基点と HEAD で 227 枚を比べ、変わったのは `deck.css`(`section h2` の余白、デッキの `<h2>` のため)と、注記のある 2 枚の `aria-label` だけ。注記のある図では、前は 1 枚の `connects` の絵だった括弧と吹き出しが、それぞれの名前の 2 枚に分かれた(D2 どおり)。問題・警告の文は同じ。
- **d1・d3 の出力**: round 1 と比べ、変わったのは `createdOnFiles.at`(実行の時刻)、`uploads.json` の追加、d1 s04 の注記の `aria-label` だけ。
- 注記のラベルの `#12` は、`write.ts` の `#\d+$`(帯の続き番号)の除去で消えない(「注記: issue #12」)。
