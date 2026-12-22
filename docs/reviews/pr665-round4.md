# PR #665 レビュー round 4: デッキの JSON を Claude の Slides に書き出す(ADR 0122 S2b)

- 対象: `feat/slides-deck` の 80814ef7(注記の番号を名前の前に置く、`issue #12` のテスト、デッキの上書きと `<h2>` の CLI テスト)。基点は main
- 照合したもの: round 3(`docs/reviews/pr665-round3.md`)の指摘、この commit の差分(`lib/slides/read.ts`・`write.ts`・`test/slides-export.test.ts`)、帯の名前を読むほかのコード(`CONNECTOR_BANDS_OF`、`toBucket`、`export.ts` の `part.band === 'root'`)
- 実行したもの:
  - `node_modules/.bin/biome lint .`: **error 0**(warning 28、info 16)
  - `node_modules/.bin/tsc --noEmit -p .`: 通る
  - `node --test test/slides-export.test.ts test/core-purity.test.ts test/pure-exports.test.ts test/side-effects.test.ts test/pptx-deck.test.ts`: 36 件、合格 35、skip 1(pml.xsd、従来どおり)、失敗 0
  - スクラッチ `rev665r4/hash.ts`: ラベルが `#` や `$` を含む吹き出し 8 本を `planMarked` → `readSlide` → `writeSection` に通した
  - スクラッチ `rev665r4/title.ts`: `id: 'title'` の箱が、部品としてどんな名前になるか

## 結論

**収束していない(no)**。Blocker 0、Major 1、Minor 1、nit 4。

round 3 の M1(`#数字` で終わるラベルが削られる)は直った。止めるのは、注記のラベルに `$` の特殊な並びがあると HTML が壊れる M1 だけ(round 3 までにも入っていたが、今回のスクラッチで初めて見つけた)。直し方は 1 行。

---

## Major

### M1. 注記のラベルに `$&`・`$'`・`` $` ``・`$$` があると、スライドの HTML が壊れる

`write.ts:145` は `html.replace(\`<!--svg:${band}-->\`, \`<svg aria-label="${esc(…)}" …>\`)` と、置き換え先を**文字列**で渡している。`String.prototype.replace` は、置き換え先の文字列の中の `$&`(一致した部分)、`` $` ``(その前すべて)、`$'`(その後すべて)、`$$`(`$`)を展開する。`esc` は `$` を変えないので、注記のラベルがそのまま置き換えの指示として読まれる。

スクラッチで試した結果:

| ラベル | `aria-label` / 出力 |
|---|---|
| `a$'b` | `注記: a` の後ろに、その場所から後ろの HTML 全体がもう 1 度差し込まれる(`<svg aria-label=` が入れ子になる) |
| `p$&q` | `<!--svg:annot#6 注記: p$&q#7-->amp;q" …` のように、印のコメントが残り、`<svg>` が壊れる |
| `US$$1` | `注記: US$1`(`$` が 1 つ消える) |

8 本の吹き出しで `<!--svg:` の印が 3 つ出力に残った。出力は壊れても、エラーにも警告にもならない。`$` は金額のラベル(`US$`、`$'s` のような英語)で普通に書かれる。

直し方: 置き換え先を関数にする(`html.replace(marker, () => \`<svg …>\`)`)。関数の戻り値は展開されない。テストは、round 3 で足した `issue #12` の吹き出しの横に `a$'b` の吹き出しを 1 本足し、`aria-label="注記: a$'b"`(`esc` は `'` を変えない)と、出力に `<!--svg:` が残らないことを見るとよい。

---

## Minor

### m1. `<h2>` の CLI テストは、`part.band === 'root'` の絞りを外しても落ちない

round 3 の m1 で頼んだ「図の中の `title` という名前の部品が `<h2>` にならない」を見るテストとして、`box({id: 'title', title: '箱'})` を使っている。ところが、この箱の部品名は `box: 箱 [title]`(帯は `box`)で、`title` ではない(スクラッチ `title.ts`)。`export.ts:169` の `heading: part => part.band === 'root' && part.name === 'title'` から `part.band === 'root'` を外しても、名前が一致しないので `<h2>` は 1 つのままで、テストは通る。

テスト自体は正しい振る舞い(`<h2>` は 1 つ、見出しはスライドの題)を見ているので害はない。絞りを守りたいなら、`readSlide` の結果の `parts` に `band: 'box', name: 'title'` の部品を手で足して `writeSection` に `heading` を渡す、単体のテストのほうが確実。絞りが守るものが実際には起きない(図の部品の名前は必ず `帯: …` の形)なら、それをコメントに書いて、このテストの説明から「only the slide's title」の主張を外すだけでもよい。

デッキの上書き(3 枚 → 1 枚で `s01.html` だけ残る)のテストは、round 3 m1 の 1 つ目を落とせる形になっている。

---

## nit

- n1. `read.ts:38-39` の `planMarked` の説明が、まだ注記の帯を `` `annot <its words>` `` と書いている。今は `` `annot#n <its words>` ``(29 行の `annot …` はそのままでも読める)。
- n2. ノートの改行は、`<aside>` の中でそのまま書かれる(`write.ts:148`。round 1 n3 から未対応)。
- n3. `slides x.json` に単体の図の JSON spec を渡したときのエラーの文(round 1 n4 から未対応)。
- n4. README の Slides の節で「箱を動かしても線はついてこない」が 2 回ある(511 行と 516 行。round 2 n3 から未対応)。

---

## round 3 の指摘の確認

| round 3 | 状態 | 確かめたこと |
|---|---|---|
| M1 `#数字` で終わるラベル | 直った | 帯の名前は `annot#n 注記: …`。`aria-label` は末尾の `#\d+`(`toBucket` の続き番号)を 1 つと、先頭の `annot#\d+ ` を外す。スクラッチで `issue #12`・`v#2`・`x#3#4`・`#5`・`annot#9 y` のどれも、ラベルのまま `aria-label` になった。テストにも `注記: issue #12` が入った |
| m1 テスト | 一部 | デッキの上書きは落ちるようになった。`root` の絞りは上の m1 |
| n1〜n3 | 未対応 | 上の n2〜n4 |

## 確かめて問題がなかったこと

- **`toBucket` の続き番号との組み合わせ**: 印の名前は `${bandName}#${opened}`、同じ帯の続きかどうかは `open.startsWith(bandName + '#')` で見る。注記の帯の名前は `annot#<番号> ` で始まり、番号の後ろに必ず空白があるので、`annot#1 …` と `annot#10 …` は取り違えない。注記の番号は `planMarked` の 1 回(1 枚の図)の中で重ならないので、同じ番号で中身の違う帯どうしが前方一致することもない。ラベルの末尾が `#` や `#12` でも、`writeSection` が外すのは自分の足した最後の `#n` 1 つだけで、ラベルは残る。
- **`annot ` で始まるかを見るほかのコード**: ない。`CONNECTOR_BANDS_OF` は `CONNECTOR_BANDS` に名前があるかだけを見るので、`annot#n …` は前と同じく線が `<svg>` に入る。`export.ts` は `part.band === 'root'` だけ。`slides-diagram.ts` は帯の名前を見ない。旧形式 `annot ` の文字列が残っているのは `read.ts` のコメントだけ(n1)。
- **PPTX への影響**: 注記の番号は `planMarked`(Slides の経路)の中だけで、PPTX の出力は変わらない(`pptx-deck.test.ts` 合格)。

## 対応 (80814ef7 の次の commit)

- M1: 置き換え先を関数にした。`a$'b $& US$$1` の吹き出しのテストを足した(直す前は落ちることを確かめた)。
- m1: デッキの中では図の題が出ないので、図の中に `title` という名前の部品は自然には現れない。`band === 'root'` の絞りは守りとして残し、落ちるテストは作らない。
