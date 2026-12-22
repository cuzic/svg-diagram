# PR #664 レビュー round 1: Claude のスライドへの書き出し(ADR 0122 S2a)

- 対象: `feat/slides-export`(`git diff origin/main...HEAD`、65b0e264)
- 範囲: `lib/slides/{xml,read,write,export}.ts`、`slides-diagram.ts`、`bin/svg-diagram`、README、テスト
- 照合したもの: ADR 0122 の D1〜D7・S2。Slides の型の参照文書(`describe_type` で読んだ SKILL・`format.md`・`images.md`)
- 実行したもの: `node --test test/slides-export.test.ts`(6/6 合格)、`test/side-effects.test.ts`(合格)、`tsc --noEmit`(エラーなし)。全 227 examples を `exportSlides` に通す走査(スクラッチの補助スクリプト)。CLI は image・chart-combo・chat-draft・comic-cast・inventory-wireframe・chart-multi と、属性への注入を試す自作の図で動かした。

## 結論

**収束していない(no)**。Blocker 1、Major 2、Minor 8、nit 4。

全 examples で、問題(D7)が出る図は 0、失敗も 0 だった。スライドに `<text>`・`data:`・`http(s)` の URL・`<style>`・`<script>`・`on*=`・`<foreignObject>`・XML の 5 つ以外の名前付き実体参照は出ない。`<svg>` の外に `transform` もない。一番外側の `<svg>` はすべて `aria-label` を持ち、`width` と `height` は `viewBox` と同じ。属性値と文字のエスケープにも抜けは見つからなかった(下の「確かめて問題がなかったこと」)。

---

## Blocker

### B1. ラスタ画像を含む帯は SVG のままアップロードに回されるが、型の保存先は SVG の中の埋め込み画像を取り除く(D5)

`export.ts` の `picture` は、`<image>` を含む帯も 500KB を超える帯も、どちらも `assets/NN.svg` に書く。書くのは輪郭化した SVG そのままで、中の `<image href="data:image/png;base64,…">` も残る。

型の `images.md` には次のようにある: "The store removes scripts, `<style>` blocks, animation, `<foreignObject>` and **embedded images** from an uploaded SVG. So style it with attributes, or export it as a PNG if it needs those."

ADR D5 も「画像のファイル(`assets/` の PNG / SVG)」と書いている。ところが、ラスタを持つ帯(examples に 6 個あり、D5 のアップロードはすべてこれ)では、アップロードした絵から写真が消える。この道はまさにその帯のためにあるので、目的の場合に限って壊れている。

再現:

```
bin/svg-diagram slides examples/image.ts --out $S/o-image --created-at 2026-12-21T00:00:00Z
grep -o '<image[^>]\{0,60\}' $S/o-image/assets/00.svg
# → <image x="232" y="56" width="480" height="320" href="data:image/png;base64,iVBORw0KGgo…
```

直し方の案: `<image>` を含む帯は PNG にラスタ化して `assets/NN.png` にする(PPTX の書き出しはすでに帯の PNG を作っているので、それを使える)。SVG にしてよいのは、500KB を超えるだけの帯に限る。テストも、`uploads[0].file` が `.png` であること、または SVG なら `<image` を含まないことを確かめる形にする。

---

## Major

### M1. `--out` の既存フォルダの古いスライドが残り、型はそれをデッキに出す(D6)

書き出しは、ファイルを上書きするだけで、前回の `project/slides/*.html`・`assets/`・`uploads.json` を消さない。型の決まりでは "A slide shows while its file exists; `order` places it (a file `order` leaves out shows last)" なので、フォルダごと `publish_files` で送ると、古いスライドがデッキの最後に出る。`--urls` も `slides/` の全 html を見るので、古いスライドの `<img>` を書き換えてしまう。古い `uploads.json` も残る。

再現:

```
bin/svg-diagram slides examples/image.ts examples/chart-combo.ts --out $S/o-stale --created-at …
bin/svg-diagram slides examples/chart-combo.ts --out $S/o-stale --created-at …
find $S/o-stale -type f
# → project/slides/figure.html, s01.html, s02.html, assets/00.svg, uploads.json(order は ["figure"] だけ)
```

直し方の案(どれか 1 つ): 書く前に `project/slides`・`assets`・`uploads.json` を消す。空でない `--out` を断る(終了コード 2)。`--out` 以外に、書いたファイルの一覧を出す。

### M2. 読めない要素は帯ごと絵にならず、黙って落ちる。それを見張るテストもない(D1・D7)

`read.ts` は、読めないコネクタ・プリセット・要素・`p:pic`(`picture not found`)に出会うと、`stats` を数えて `continue` する。回転や反転は `shape rotated/flipped (not handled)` を数えるだけで、図形は回転なしで書かれる。

D1 は「読めない要素が 1 つでもあれば、その帯を画像(D5)にする(黙って落とさない)」と決めている。D7 は「読めずに画像にした帯」を警告に出すとしている。しかし `stats` は CLI に出されず、警告にもならない。

今の全 examples では、これらの数は 0 だった(走査で確かめた)。ただ、ADR の S1 の合格基準 1 と D1 の「テストで、全 examples の要素がすべて読まれることを確かめる」に当たるテストが、この PR にはない。PPTX の書き出しが変わると、スライドから部品が音もなく消える。

直し方の案: 最小でも、`unread` 系・`not handled`・`not found` の `stats` を、スライドごとの警告(または問題)にする。加えて、全 examples でそれが 0 であることを確かめるテストを足す。帯ごと絵に回す本来の形は、S2b に送ってもよい(ADR にそう書く)。

---

## Minor

### m1. 入れ子の `<svg>` があると、240KB の測り方が多めに数え、入れ子の `<svg>` は型の svg の決まりを満たさない

`export.ts:304` は `/<svg\b[\s\S]*?<\/svg>/g` で描画の分を測る。この最短一致は、中の `</svg>` で止まる。chat-draft・chat-sheet・comic-cast・comic-faces の絵は、アバターの顔を入れ子の `<svg data-avatar-face … width="40" height="40" viewBox="-36 -36 72 72">` で持つ。そのため「絵の外」が実際より大きく出る。comic-cast では、入れ子を数えた正しい値が 2954B のところ、14449B になる。

上限まではまだ遠いが、安全側にずれるだけでもなく、誤った問題で書き出しが止まりうる。入れ子の深さを数えて測るのがよい。

また、入れ子の `<svg>` には `aria-label` がなく、`width` と `height` も `viewBox` と違う。型の検査が一番外の `<svg>` だけを見るのかは、文書からは判断できない。絵にする帯の中の入れ子の `<svg>` は、`<g transform>` に展開しておくのが安全。

### m2. 字の大きさの下限 8px(型の caps)

倍率を掛けると、comic-cast で 4.5px、discussion-map-large で 5.8px、wordart で 7px の字になる。型は `font-size` 8〜1000 の範囲に切り詰めるので、行の高さや幅との釣り合いが崩れる。24px の警告は出ているが、8px 未満は「Slides で見た目が変わる」ことを警告文に足すとよい(問題にするかはオーナーの判断)。

### m3. 表の上限は、セル数のほかに 100 行 × 64 列がある

`format.md` の Tables には "≤100 rows × 64 columns" があり、"an over-limit table" は読み取り専用になる。D7 はセル数 4000 しか見ていない。examples に当たる表はないが、検査に足すのは 1 行で済む。

### m4. `--urls` の部分的な成功と、やり直せないこと

- `0=/_blob/a 5=/_blob/b` のように知らない番号が混じると、0 は書き換えてから、終了コード 1 になる。「失敗なら何も書かない」という CLI の他の道と揃っていない。番号を先にすべて確かめてから書くのがよい。
- 一度埋めると `data-upload` が消えるので、間違えた住所を同じコマンドで直せない(`no picture waits for 0`)。`data-upload` を残すか、uploads.json を見て `src` を差し替えられるようにする。
- 同じ番号を 2 回渡すと、後のほうが黙って勝つ。

### m5. `SOURCE_DATE_EPOCH` と `--created-at` の読み方(D6)

- `SOURCE_DATE_EPOCH=abc` は、`new Date(NaN).toISOString()` の RangeError で、スタックトレースを出して落ちる(usage にならない)。
- `SOURCE_DATE_EPOCH=' '` は `Number(' ') === 0` なので、1970-01-01 になる。
- `--created-at 2026-12-20T09:00:00`(タイムゾーンなし)は地方時として読まれる。`TZ=Asia/Tokyo` だと `00:00:00Z`、`TZ=UTC` だと `09:00:00Z` になり、同じ入力でも環境によってバイト列が変わる。テストと golden で固定するための引数なので、`Z` かオフセットを必須にするのがよい。

`/^\d+$/` で確かめ、だめなら usage(2)にする。

### m6. 複数の入力のフォルダが違うと、字体の設定は最後の入力のものになる

`cfg` は入力ごとに読み直される。しかし `outlineFontCheck`・`outlineFontFromFiles(cfg.fonts)`・`measure` は、ループのあとの `cfg`、つまり最後の入力のものを使う。そのため、前の図の絵の文字が、別のプロジェクトの字体で輪郭にされる。`site-diagram.ts` はデッキごとに `fonts` を持っている。

直し方の案: `SlidesFigure` に `font` と `measure` を持たせる(`exportSlides` の `opts` から図ごとに移す)。

あわせて、417 行目の最初の `loadConfig(rest[0])` は内側の try の外にあり、設定の JSON が壊れていると、処理されない reject で落ちる。この呼び出しは要らない(ループの中で読み直す)。

### m7. 写らなかった接続(glue)の数が出ない(D2・D7)

D2 は「書き出しの結果に、写らなかった接続の数を書く」、D7 は検査の項目に「写らなかった接続の数」を挙げている。`markAnnotations` の警告は「線として読めなかった connects の数」で、glue の数ではない。`p:cxnSp` の `a:stCxn` と `a:endCxn` を数えて、スライドごとに 1 行の情報(警告)にすればよい。

### m8. テストの穴

- 問題(D7)があるときに、終了コード 1 で、`--out` に何も書かれないことを確かめるテストがない(ソースが失敗するときのテストはある)。
- 全 examples について、`<text>`・`data:`・`unread` が 0 で、`<svg>` の `width` と `height` が `viewBox` と同じことを確かめるテストがない。今回の走査と同じことを、1 本のテストにできる。

---

## nit

- n1. `fillCss` が空のとき、`box-sizing:border-box;;padding` のように `;;` が出る(線のラベルの `<p>`)。害はない。
- n2. ADR D2 の「頭の大きさを `head-size` に写す」は実装されていない。型の `format.md` の `<x-connector>` にも `head-size` はないので、直すべきは ADR のほうかもしれない。
- n3. `--title --draft` のように `--` で始まる値は「値がない」として断られる。
- n4. `--urls` は `_blob/<id>`(先頭の `/` なし)も受け付ける。型の `images.md` は "`/_blob/<id>`, with or without the leading `/`" なので、違反ではない。ただ、README と usage は `/_blob/` だけを書いている。

---

## 確かめて問題がなかったこと

- **D4**: 単体の図は、1664×824 に縦横比を保って入る最大の倍率で置かれ、余った方向は中央に置かれる(`ox`・`oy` の式)。24px の警告は、スライドごとに 1 つで、最小の大きさ・件数・倍率が出る。
- **D7**: 問題があれば終了コード 1 で、何も書かない。警告だけなら書き出す。CLI のフォント不足は `process.exit(1)` で、何も書かない。
- **D5**: 絵の文字は輪郭になる(`<text>` は 0)。`<img data-upload>` は `src` を持たず、大きさを持つ。`alt` は帯の名前と文字で、`aria-label` と同じ作り方。
- **エスケープ**: 箱の題・線のラベル・`--title` に `"><img src=x onerror=…>`・`</p><script>`・`&amp;` を入れて書き出した。`<p>` の中身、`aria-label`、`alt`(`unesc` してから `esc`)、`fillUploads` の `src` は、どれもエスケープされた。色は DSL がトーンしか受け付けず、PPTX が 16 進にするので、`style` に生で入っても注入にはならない。`colspan`・`rowspan`・`data-tabs`・`outline` は、自分の書き出しの数値だけ。`--urls` の住所は、文字の種類を正規表現で絞ったうえで `esc` もされる。
- **D6**: 決まった順のものは、配列・`Map` の挿入順・`readdirSync().sort()` だけで、時刻に依るものは `createdAt` しかない。`deck.json` は型の指定(`v:5`・`lists`・`format`・`createdOnFiles`・`order`・`sections`・`cover`・`faces`・`designSystems`)どおり。1 ファイルに `<section>` は 1 つで、その外には何もない。
- **240KB の測り方**: 型は "outside its drawings and embeds" と言っており、`<svg>` と `<x-embed>` を除くのが正しい。`<img>` は除かない(小さい)。今の作りは、入れ子の svg の場合(m1)を除けば正しい。全 examples での最大は chart-multi の約 129KB。
- 同じスライドの中で、別々の `<svg>` が同じ glyph の `id`(`sd-glyph-…`)を持つことがある(inventory-wireframe など 4 図)。型は各 svg を 1 枚の画像として扱い、参照はその svg の中で閉じるので、実害はない。
