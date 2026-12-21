# PR #664 レビュー round 3: Claude のスライドへの書き出し(ADR 0122 S2a)

- 対象: `feat/slides-export` の 4d828d22(round 2 への修正)。round 2 は `docs/reviews/pr664-round2.md`
- 実行したもの: `node --test test/slides-export.test.ts test/side-effects.test.ts`(13/13 合格)、`tsc --noEmit`(エラーなし)。CLI はスクラッチ(`/tmp/claude-1002/s/094112423389/scratchpad/rev664r3/`)で、ソースと同じフォルダへの `--out .`、ファイルを `--out` に渡す、壊れた・`null` の `uploads.json`、`uploads.json` の道の外し(`../`)、手で作ったデッキのフォルダ、`--urls` の重複と再書き出しを試した。

## 結論

**収束していない(no)**。Blocker 0、Major 1、Minor 3、nit 2。

round 2 の B1 は、報告した形(ソースの隣の `assets/kitchen.png`、無関係なフォルダ)では直っている。ただ、「前の書き出し」の目印に選んだ `project/deck.json` は、Slides の型のデッキならどれにもあるファイルで、この道具が書いたことの印にならない。そのため、手で作ったデッキのフォルダを `--out` に渡すと、そのスライドが黙って消える(M1)。目印に `deck.json` を勧めたのは round 2 の私の案で、その案の穴でもある。

---

## round 2 の指摘の状態

| 指摘 | 状態 |
|---|---|
| B1 `--out` の利用者のファイルを消す | **解決**(報告した 2 つの再現は、どちらも終了 2 で何も消えない。テストあり)。ただし目印の弱さが M1 として残る |
| m1 ADR D1 と実装のずれ | **ADR の文は解決**。`UNREAD` の道を通るテストは、まだない(下の m3) |
| m2 `--urls` の重複・やり直し | **重複は解決**(終了 2)。埋めた番号を差し替えられないことは残る(数えない。文言で知らせている) |
| m3 ADR の glue の数 | **解決**。lost の警告(`export.ts:61`)とも合う |
| m4 PNG の解像度 | **解決**(`max(2, ceil(k))`) |
| n1・n2 | 未対応(nit のまま) |
| n3 消してから書く | 一部。EISDIR は起きなくなった(並んでいる `assets/NN.(svg|png)` だけを消す)。書く途中の失敗で前の書き出しを失うことは残る(n2 に含める) |

---

## Blocker

なし。

---

## Major

### M1. 手で作った Slides のデッキのフォルダを `--out` に渡すと、そのスライドを黙って消し、`deck.json` と `deck.css` を書き換える

`earlier` は `--out/project/deck.json` があるかだけで決まる。`deck.json` は Slides の型のデッキがみな持つファイルなので、Claude で作ったデッキを手元に下ろしたフォルダや、人から受け取ったデッキも「前の書き出し」と見なされる。そこでは `project/slides/` の `figure.html` と `s\d+.html` がすべて消える。型のスライドの名前は `s01` などがふつうなので、手で書いたスライドがそのまま当たる。消したことは表示されず、終了 0 になる。

「このデッキに図を足したい」と思った人が `--out mydeck` とするのは自然な使い方で、README の「前の書き出しのフォルダにする」という説明を読んでも、手元のデッキがそれに当たらないとは分からない。

再現:

```
mkdir -p hand/project/slides
echo '{"title":"My deck","slides":["s01","s02"]}' > hand/project/deck.json
echo mine > hand/project/slides/s01.html; echo mine > hand/project/slides/s02.html; echo mine > hand/project/deck.css
svg-diagram slides examples/chart-combo.ts --out hand --created-at 2026-12-21T00:00:00Z
# → exit 0。find hand -type f は deck.css・deck.json・slides/figure.html だけ。s01・s02 は消え、deck.json と deck.css は書き換わった
```

直し方の案(最小のもの): この道具が書いたことの目印を、型のファイルとは別に持つ。たとえば `uploads.json` を絵がなくても毎回書き(`[]`)、`earlier` を「`project/deck.json` と `uploads.json` がある」にする。目印のない `deck.json` のフォルダは、ほかのフォルダと同じく終了 2 で断る。テストに「手で作ったデッキ(`deck.json` と `s01.html`)は断られ、何も消えない」を足す。

---

## Minor

### m1. 前の書き出しの `uploads.json` が壊れていると、スライドを消したあとで落ちる(スタックトレース、終了 1)

`slides-diagram.ts:97` でスライドを消してから、`:98` で `JSON.parse` する。`uploads.json` が JSON でない(`{bad`)、`null`、`{}`、`[null]` のときは、そこで例外になる。try に catch がないので、スタックトレースを出して終了 1。フォルダには、`deck.json`(消えたスライドを並べている)・`assets/00.png`・壊れた `uploads.json` だけが残る。

```
cp -r ex ex4; echo '{bad' > ex4/uploads.json
svg-diagram slides examples/chart-combo.ts --out ex4 ...
# → SyntaxError … at slides-diagram.ts:98:50、exit=1。ex4/project/slides/figure.html は消えた
```

消えるのはこの道具が書いたスライドで、書き出しが成功すれば置き換わるものなので、Major にはしない。ただ、このコミットの約束(「断るときは何も消さない、終了 2」)から外れる。`uploads.json` の読み取りと形の確認(配列で、要素がオブジェクト)を `--out` の確かめ(`:56`〜`:57`)へ移し、だめなら usage(2)にすればよい。そうすれば、消す前にすべての問題が分かる。

### m2. `--out` にファイルを渡すと、スタックトレースで終了 1 になる

`fs.readdirSync(out)` が ENOTDIR を投げる(`:57`、try の外)。何も消えないので害はないが、ほかの誤りが usage(2)なのと揃わない。`fs.statSync(out).isDirectory()` を見て usage にすれば 1 行で済む。

### m3. `UNREAD` の道(読めない要素を問題にする)を通るテストがない(round 2 の m1 の残り)

ADR D1 は「問題にして何も書かない」に改められたが、その道を通るテストはまだない。`readSlide` に回転した図形を 1 つ渡し、`problems` に入ることを見るだけで足りる。

---

## nit

- n1. round 2 の n1(大きい `SOURCE_DATE_EPOCH` で `--created-at` の文言)と n2(最初のソースの設定が壊れているとスタックトレース)は、そのまま。
- n2. 前の書き出しを消してから新しいファイルを書くので、書く途中で失敗すると(ディスクの不足など)前の書き出しも失われる。round 2 の n3 の前半。一時フォルダに書いてから入れ替えるのが筋だが、今の規模では見送ってよい。

---

## 確かめて問題がなかったこと

- **round 2 B1 の再現**: ソースと `assets/kitchen.png` のあるフォルダに `--out .` → 終了 2、`kitchen.png` は残る。
- **`uploads.json` からの道の外し**: `../victim.png`・`assets/../../victim.png`・`/etc/x.png` を並べても、`^assets\/\d+\.(svg|png)$` に当たらないので消えない(`victim.png` が残ることを確かめた)。`\d+` と固定の拡張子なので、`..` や区切りは入らない。
- **消す順**: 問題(ソースの失敗・字体の不足・D7 の問題)はすべて、消す処理(`:95` 以降)より前に分かる。例外は m1 の `uploads.json` だけ。
- **前の書き出しの中の利用者のファイル**: `assets/` のうち `uploads.json` に並んでいないもの、`project/slides/` のうち `figure|sNN.html` でないものは残る。
- **`--urls` の重複**: `0=/_blob/a 0=/_blob/b` は終了 2、何も書かない。
- **PNG の倍率**: `k` が 2 以下なら 2、`k = 2.3` なら 3。`k ≥ 1` なら、PNG の画素はスライド上の箱の 2 倍未満に収まる(`k < 1` の大きい図では 2/k 倍になるが、元の 2 倍の画素で、round 2 と同じ)。
- **再書き出し**: `--urls` で埋めた書き出しへ、絵のない図を書き出すと、`assets/00.png` と `uploads.json` が消え、スライドは `figure.html` だけになる。
