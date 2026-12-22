# PR #664 レビュー round 2: Claude のスライドへの書き出し(ADR 0122 S2a)

- 対象: `feat/slides-export` の 3b409e2b(round 1 への修正)。round 1 は `docs/reviews/pr664-round1.md`
- 実行したもの: `node --test test/slides-export.test.ts`(8/8 合格)、`tsc --noEmit`(エラーなし)。CLI はスクラッチ(`/tmp/claude-1002/s/094112423389/scratchpad/r2/`)で、無関係なフォルダ・`--out .`・ソースと同じフォルダ・`--urls` の重複と再実行・壊れた設定・大きい `SOURCE_DATE_EPOCH` を試した。

## 結論

**収束していない(no)**。Blocker 1、Major 0、Minor 4、nit 3。

round 1 の B1 と M2 は直っている。M1 も直っているが、その直し方(前の書き出しを消す処理)が、`--out` にある利用者のファイルを黙って消す。この PR の新しい Blocker はこれ 1 つ。

---

## round 1 の指摘の状態

| 指摘 | 状態 |
|---|---|
| B1 ラスタを含む帯が SVG のまま | **解決**。`assets/00.png` になる。`examples/image.ts` の PNG(1008×688)を開いて、`data:` の写真・印・輪郭にした字がすべて描かれていることを目で確かめた(resvg は `data:` の画像を描く) |
| M1 古いスライドが残る | **解決**。ただし消し方が新しい Blocker(B1)になった |
| M2 読めない要素が黙って落ちる | **解決**(スライドごとの D7 の問題になった)。全 examples のテストは見送り(下の m1) |
| m1 入れ子の svg の数え方 | **解決**(`drawingBytes` が一番外の `<svg>` だけを数える)。入れ子の `<svg>` の `aria-label` などは見送り(害は未確認) |
| m2 8px | **解決** |
| m3 100 行 × 64 列 | **解決**(テストあり) |
| m4 `--urls` | **一部解決**。書く前に全部の番号を確かめるようになった。やり直せないことと、重複は残る(下の m2) |
| m5 時刻 | **解決**(テストあり)。範囲外の値の文言だけ nit |
| m6 字体の設定 | **解決**(違うプロジェクトは断る。字体の道は絶対パスに直されてから比べるので、相対パスが同じでも取り違えない)。壊れた設定のスタックトレースは残る(nit) |
| m7 glue の数 | 見送り(オーナーが受け入れ)。ただし ADR の文がまだ数を書くと言っている(下の m3) |
| m8 テストの穴 | 一部。D7 の問題で何も書かないことのテストは、表の上限で `exportSlides` の `problems` までは見ている。CLI で何も書かないことは未確認 |
| n1〜n4 | 未対応(nit のまま。今回は数えない) |

---

## Blocker

### B1. 前の書き出しを消す処理が、`--out` にある利用者の `assets/` の画像を黙って消す(図の元の画像も消える)

`slides-diagram.ts` は、書く前に `--out/project/slides` と `--out/assets` の `*.html|*.svg|*.png` をすべて消し、`--out/uploads.json` も消す。そのフォルダが前の書き出しかどうかは確かめない。消したことも表示しない。

`assets/` は画像を置くフォルダの名前としてよく使われる。このリポジトリの `examples/image.ts` も `./assets/kitchen.png` を読む。そのため、ソースの隣に書き出す(`--out .`)と、図の元の写真が消える。次の実行では、図そのものが作れなくなる。

再現(スクラッチに `examples/image.ts` と `examples/assets/kitchen.png` を写して行った):

```
cd $S/proj            # image.ts と assets/kitchen.png がある
svg-diagram slides image.ts --out . --created-at 2026-12-21T00:00:00Z
ls assets             # → 00.png だけ。kitchen.png は消えた
svg-diagram slides image.ts --out . --created-at 2026-12-21T00:00:00Z
# → ✗ image.ts: image(): cannot read …/proj/assets/kitchen.png (ENOENT)
```

無関係なフォルダでも同じことが起きる:

```
mkdir -p site/assets site/project/slides
# site/assets/logo.png, icon.svg, embed.html, readme.txt / site/project/slides/notes.html / site/uploads.json を置く
svg-diagram slides examples/chart-combo.ts --out site --created-at 2026-12-21T00:00:00Z
find site -type f     # → readme.txt と書き出したものだけ。logo.png・icon.svg・embed.html・notes.html・uploads.json は消えた
```

直し方の案(最小のもの):

- 消すのは、前の書き出しが書いたものだけにする。たとえば、`--out/project/deck.json` があるときに限り、`project/slides/*.html` と、前の `uploads.json` に並んでいる `file`(`assets/NN.(png|svg)` の形のもの)だけを消す。
- 前の書き出しではないのに空でないフォルダ(`project/` または `assets/` があって、`project/deck.json` がない)は、終了コード 2 で断る。
- テストに、「`--out` に `assets/logo.png` があっても消えない(または断られる)」を足す。

---

## Major

なし。

---

## Minor

### m1. ADR D1 の「テストで、全 examples の要素がすべて読まれることを確かめる」と、実装・テストがずれている

全 examples の走査は手で回す(227 図、問題 0)ことになった。ただ、ADR 0122 の 54 行目はテストで確かめると書き、S1 の合格基準もそれを前提にしている。また D1 は「読めない要素があれば帯を画像にする」としているが、実装は問題にして止める(README はそう書いた)。止めるほうが安全なので、実装は今のままでよい。ADR の D1 の文を、実装と手での走査に合わせて直すのがよい。

`UNREAD` の道(`shape rotated` などで止まること)を通るテストもない。`readSlide` に回転した図形の XML を 1 つ渡すだけのテストで足りる。

### m2. `--urls` で、間違えた住所を直せない。同じ番号を 2 回渡すと、後のほうが黙って勝つ

```
svg-diagram slides --urls $S/img 0=/_blob/a 0=/_blob/b   # → 終了 0。src は /_blob/b
svg-diagram slides --urls $S/img 0=/_blob/c              # → 終了 1「no picture waits for 0 (… a filled one is not filled again)」
```

文言で「埋めたものはもう埋めない」と知らせるようにはなった。ただ、直すには書き出しをやり直すしかない(それで B1 の消去も走る)。`fillUploads` が `data-upload` を残すようにすれば、何度でも差し替えられる。重複は usage(2)にするのが 1 行で済む。

### m3. ADR の D2 と D7 は、まだ「写らなかった接続の数を書く」と言っている

オーナーは glue が写らないことを受け入れた。しかし ADR 0122 の 82 行目と 124 行目は、書き出しの結果にその数を書くとしている。数を出さないのなら、ADR の文を直す。

### m4. PNG の解像度は倍率 2 で固定で、スライドの倍率 `k` が 2 を超える図では引き伸ばされる

`rasterize(svg, rasterFonts, 2)` は図の単位の 2 倍の画素で描く。一方、スライドでは `k` 倍で置く(`examples/image.ts` は ×1.67)。幅が 832 未満で高さが 412 未満の図は `k > 2` になり、PNG はスライドの上で引き伸ばされてぼける。`Math.max(2, k)`(高精細の画面を考えるなら `2 * k`)で描くのがよい。

---

## nit

- n1. `SOURCE_DATE_EPOCH=99999999999999` は、`Date` の範囲外で NaN になる。そのとき「`--created-at needs a time … (got undefined)`」と、渡していない `--created-at` の文言が出る。
- n2. 最初のソースのフォルダの設定(`.svg-diagram.json`)が壊れていると、`loadConfig` が try の外で投げ、スタックトレースを出して終了 1 になる(round 1 の m6 の後半)。ソースごとの読み込みと同じく、`formatBuildError` を通すとよい。
- n3. 消す処理は、書く前に行う。書いている途中で失敗すると(ディスクの不足など)、前の書き出しも失われる。また、`assets/` の中に `.png` という名前のフォルダがあると、`rmSync` が EISDIR で落ちる。B1 を直すときに、前の書き出しが書いたファイルだけを消すようにすれば、後者は起きない。

---

## 確かめて問題がなかったこと

- **スライドごとの stats の差分**: `seen = {...stats}` は `readSlide` の直前に取られる。そのため、前のスライドで出た数はそのスライドに数えられない。そのスライドで初めて出た鍵も、`seen[k]` が `undefined` なので数えられる。`UNREAD` に当たる鍵を足すのは `read.ts` だけで(`unread text/path element`・`unread connector/preset/element`・`shape rotated/flipped`・`picture not found`)、`write.ts` は当たる鍵を足さない。
- **`--urls` の終了コード**: 知らない番号は 1 で、どのファイルも書かない(テストあり)。形の誤り、ソースとの混在、`/_blob/` 以外の住所は 2。
- **`drawingBytes`**: 入れ子を深さで数える。属性や `<p>` の中の `<svg` は `esc` で `&lt;` になるので、数え違えない。
- **字体の比べ方**: `resolveFonts` が設定のフォルダから絶対パスにするので、`JSON.stringify` で比べても、別のプロジェクトの同じ相対パスを同じとは見ない。
- **`rasterize` が必須になったこと**: `exportSlides` を呼ぶのは CLI とテストだけで、`tsc --noEmit` も通る。
