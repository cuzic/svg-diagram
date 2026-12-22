# PR #665 レビュー round 3: デッキの JSON を Claude の Slides に書き出す(ADR 0122 S2b)

- 対象: `feat/slides-deck` の 36c20431(origin/main = 83649e31 の取り込み、lint の修正、注記の帯の続き番号、テストの追加)。基点は main(#664 は merge 済み)
- 照合したもの: round 2(`docs/reviews/pr665-round2.md`)の指摘、この commit の差分(`lib/slides/read.ts`・`write.ts`・`export.ts`・`slides-diagram.ts`・テスト)、merge の解消(`git diff 83649e31 HEAD`)
- 実行したもの:
  - `node_modules/.bin/biome lint .`: **error 0**(warning 28、info 16)
  - `node_modules/.bin/tsc --noEmit -p .`: 通る
  - `node --test test/slides-export.test.ts test/core-purity.test.ts test/pure-exports.test.ts test/side-effects.test.ts test/pptx-deck.test.ts`: 35 件、合格 34、skip 1(pml.xsd、従来どおり)、失敗 0
  - スクラッチ `rev665r3/hash.ts`: ラベルが `#数字` で終わる注記を `planMarked` → `readSlide` → `writeSection` に通した(下の M1)

## 結論

**収束していない(no)**。Blocker 0、Major 1、Minor 1、nit 3。

round 2 の M1(lint)と m2(同じ名前の注記が 1 枚の絵にまとまる)は直った。m1(テスト)は大半が直った。merge の解消も正しい(`lib/slides/xml.ts` は main と同じ、`unescapeXml` の改名との衝突なし)。止めるのは、この commit の続き番号の外し方が注記のラベルの末尾を削る M1 だけ。

---

## Major

### M1. ラベルが `#数字` で終わる注記の名前が削られる(この commit で入った退行)

`read.ts:45` は注記の帯の名前を `annot ${annotLabel(...)}#${annots++}` にし、`write.ts:145` は `aria-label` を作るときに `/(#\d+)+$/` で末尾の `#数字` を**すべて**外す。`+` があるため、ラベル自身の末尾の `#12` も一緒に消える。

手で試した結果(`planMarked` → `readSlide` → `writeSection`):

| ラベル | 帯の名前 | `aria-label` |
|---|---|---|
| `issue #12`(括弧) | `annot 注記: issue #12#0` | `注記: issue `(末尾に空白も残る) |
| `v#2`(吹き出し) | `annot 注記: v#2#1` | `注記: v` |
| `x#3#4`(吹き出し) | `annot 注記: x#3#4#2` | `注記: x` |

round 2 では「注記: issue #12」と正しく出ることを確かめていた(round 2 の最後の行)。`issue #12`・`手順 #3` のようなラベルは普通に書かれ、絵の名前(読み上げで聞こえる唯一の文字)が黙って欠ける。ADR D2 の「注記の線は、その文字を名前にした 1 つの絵」に反する。

直し方(どちらか):
- 外す数を決め打ちにする。帯の名前の末尾は必ず「注記の番号 `#n`」+「`toBucket` の続き番号 `#m`」の 2 つなので、注記の帯は `/#\d+#\d+$/`、その他の帯は `/#\d+$/` で外す。
- round 2 で書いたとおり、番号を名前の前に置く(`annot#0 注記: …`)。`aria-label` は `^annot#\d+ ` と末尾の `#\d+` を 1 つずつ外す。番号がラベルとぶつからない。

`issue #12` のラベルの注記で `aria-label="注記: issue #12"` を見るテストを、今回足したテストに 1 行足すとよい。

---

## Minor

### m1. テストがまだ見ていない振る舞い(round 2 m1 の残り)

今回足したテストで、ラベルのない注記の名前「括弧」(2 本が 2 枚)、`-` の置き換え(`a--b-` → `注記: a‐-b‐`、XML のコメントに `--` が残らない)、線のラベルが `connects` の帯に入ることは落ちるようになった。残りは次の 2 つで、いずれも今のテストでは落ちない:

- デッキの書き出しが、前の書き出し(図でもデッキでも)を消してから書くこと
- `part.band === 'root'` の絞り(図の中の `title` という名前の部品が `<h2>` にならない、飾りとして取られない)

あわせて、上の M1 の `#数字` のケース。

---

## nit

- n1. ノートの改行は、`<aside>` の中でそのまま書かれる(`write.ts:148`。round 1 n3・round 2 n1、未対応)。
- n2. `slides x.json` に単体の図の JSON spec を渡したときのエラーの文(round 1 n4・round 2 n2、未対応)。
- n3. README の Slides の節で「箱を動かしても線はついてこない」が 2 回ある(511 行と 516 行。round 2 n3、未対応)。

(round 2 n4 のラスタの倍率は「そのままでよい」としたので外した。)

---

## round 2 の指摘の確認

| round 2 | 状態 | 確かめたこと |
|---|---|---|
| M1 lint | 直った | `biome lint .` の error 0。`lib/slides/`・`slides-diagram.ts` の `x!` は `must(x)` か、変数に取って絞る形(`const take = extras.take`、`const {page, trail} = got.deck.slides[i] ?? {}`)。`noNonNullAssertion` の新しい違反なし |
| m1 テスト | 一部 | 上の m1。新しいテストは合格 |
| m2 同じ名前の注記が 1 枚 | 直った | 帯の名前に `#n` が付き、`toBucket` の `open.startsWith(bandName + '#')` で別の絵になる(`括弧#1` と `括弧#10#…` も `#` で区切られるので取り違えない)。テストで 2 本の括弧が 2 枚の `aria-label="括弧"`。ただし外し方に M1 |
| n1〜n3 | 未対応 | 上の nit |
| n4 | そのまま | 指摘どおり |

## 確かめて問題がなかったこと

- **merge の解消**: `git diff 83649e31 HEAD` で main との差は、この PR の範囲(`deck-plan-node.ts`、`slides/export.ts`・`read.ts`・`write.ts`、`slides-diagram.ts`、`pptx-deck-diagram.ts`、`deck-layout.ts`、`slide-core.ts`、テスト、ADR・README・レビュー)だけ。`lib/slides/xml.ts` は main と同じで、`unescapeXml` の呼び出しも main どおり。`export.ts` の `unesc`(SVG の `<text>` 用)は別のもので、残っていて問題ない。
- **`must()` への置き換え**: 置き換えた箇所は、どれも前の `!` と同じ前提(前で長さや存在を確かめている)で、振る舞いは変わらない。`must` は値が無ければ投げるが、`!` で無い値を使えばどのみち後で落ちる箇所だけ。
- **`slides-diagram.ts` の頁番号・パンくず**: `got.deck.slides[i] ?? {}` からの分割代入で、前と同じく値があるときだけ `page`・`trail` が付く。
- **注記の番号と PPTX**: `annots` の番号は `planMarked`(Slides の経路)の中だけで、`markConnect` を渡さない PPTX の出力は変わらない。
- `test/fixtures/side-effects.json` の `slides-diagram.ts` の数(196 → 202)は更新されていて、side-effects テストは合格(増えた内訳までは見ていない)。
