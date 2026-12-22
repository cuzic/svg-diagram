# PR #665 レビュー round 5: デッキの JSON を Claude の Slides に書き出す(ADR 0122 S2b)

- 対象: `feat/slides-deck` の ee80896a(注記のラベルの `$` を置き換えの指示として読まない)。基点は main
- 照合したもの: round 4(`docs/reviews/pr665-round4.md`)の指摘と対応、この commit の差分(`lib/slides/write.ts:145`・`test/slides-export.test.ts`)、`lib/slides/` と `slides-diagram.ts` のすべての `replace` / `replaceAll`
- 実行したもの:
  - `node_modules/.bin/biome lint .`: **error 0**(warning 28、info 16)
  - `node_modules/.bin/tsc --noEmit -p .`: 通る
  - `node --test test/slides-export.test.ts`: 14 件、合格 14、失敗 0
  - スクラッチ `rev665r5/`: `write.ts` を 1 つ前(80814ef7)に戻して同じテストを回すと、`a $ in a label is not a replacement pattern` の 1 件だけ落ちる(13 合格、1 失敗)ことを確かめ、元に戻した(作業ツリーは差分なし)

## 結論

**収束した(yes)**。Blocker 0、Major 0、Minor 0、nit 4(すべて前の round からの持ち越し)。

---

## round 4 の指摘の確認

| round 4 | 状態 | 確かめたこと |
|---|---|---|
| M1 ラベルの `$&`・`$'`・`` $` ``・`$$` | 直った | `write.ts:145` の置き換え先が関数 `() => \`<svg …>\`` になった。関数の戻り値は展開されない。検索側は文字列(`<!--svg:${band}-->`)なので、`$` も正規表現の記号もそのまま字として一致する。テストは `a$'b $& US$$1` の吹き出しで、`aria-label` がラベルどおり(`&` は `&amp;`)なことと、出力に `<!--svg:` が残らないことを見ている。直す前の `write.ts` では落ちる |
| m1 `<h2>` のテストが `band === 'root'` の絞りを見ない | 対応しないと決めた | 図の中に `title` という名前の部品は自然には現れない、守りとして残す、という説明は筋が通る。指摘から外す |
| n1〜n4 | 未対応 | 下の nit |

## ほかの `replace` で、ユーザーの文字を置き換え先の文字列に入れているもの

**ない**。`lib/slides/*.ts` と `slides-diagram.ts` の `replace` がある行は 13 行(1 行に何回も `replace` を続けるものを含む)。

- 置き換え先が固定の文字列(`'&amp;'`、`'‐'`、`'&#9;'`、`' $1'`、`''`、`'Z'` など): `read.ts:35`、`export.ts:37-38,44`、`write.ts:9,45,162`(2 つ目)、`write.ts:168`、`slides-diagram.ts:79`。`write.ts:162` の `' $1'` は意図した後方参照で、中身は `[MLQCZ]` の 1 字
- 置き換え先が関数: `write.ts:145`(今回)、`write.ts:157,162`(1 つ目)、`export.ts:178`、`xml.ts:9`
- `replaceAll` は使っていない

## この commit で新しく見つけたもの

なし。変わったのは置き換え先を関数で包んだことだけで、`<svg>` の文字列の中身・`esc` の掛け方・`band` から `aria-label` を作る処理は前と同じ。`html` に入る利用者の文字は `esc` で `<` が `&lt;` になるので、ラベルの中に `<!--svg:` の印が偽物として現れて先に一致することもない。

---

## nit(持ち越し)

- n1. `read.ts:39` の `planMarked` の説明が、注記の帯を `` `annot <its words>` `` と書いたまま。今は `` `annot#n <its words>` ``(round 4 n1)。
- n2. ノートの改行は、`<aside>` の中でそのまま書かれる(`write.ts:148`。round 1 n3 から)。
- n3. `slides x.json` に単体の図の JSON spec を渡したときのエラーの文(round 1 n4 から)。
- n4. README の Slides の節で「箱を動かしても線はついてこない」が 2 回ある(511 行と 516 行。round 2 n3 から)。
