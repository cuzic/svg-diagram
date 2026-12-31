# PR #772 review (Opus, round 2)

Blocker 0 / Major 0 / Minor 0 / Nit 5

対象: base `origin/main` @ `2760eb4d` … head `feat/box-quotes` @ `466c26ec`(直しは `c037bdcb`。`466c26ec` は仮の `pptx-golden.json` で、作り直す前提なので値は見ていない)。仕様は `docs/adr/0149-box-quotes.md`、1 回目は `docs/reviews/pr772-round1.md`

## 結論

1 回目の M1・m2・m3・n1・n2 は直っている。m1(row・grid の子の `textSizes`)は `stamp` と同じく、この PR の対象外とする(依頼どおり。数に入れない)。

確かめたこと:

- M1(格子): `quotes` のある箱の高さは `ceil4(padY + 本文 + 帯) + quoteFoot(padY, 札の帯)` で 4 の倍数になり、`quoteGeometry` は `frameGeometry` の下端から `quoteFoot`(`max(padY, 4)` + 札の帯を 4 の倍数に切り上げ)だけ上に帯を置き、左は `ceil4(padX)` から。描いた枠は `snap4(y) + snap4(h)` なので、帯の基点はつねに格子に乗る。
  実際の `checkDiagram` で 2,112 個の箱を試した(`padX` 2・6・13・既定、`padY` 0・3・7・既定、`align` 3 種、札あり・なし、本文 1 行・3 行、縦に積む・3 列と 7 列の `row`・`grid`、図の幅 941px で箱の幅が格子に乗らない場合を含む)。吹き出しの本体の `x`・`y`・`w`・`h` はすべて 4 の倍数、線(0.75px)は枠の線の内側(1.25px)を越えず、しっぽの先と本文の下端の間は最小 7.6px、札の上端との間は最小 4px(`padY` が 4 未満のとき)。`padY: 0` でも枠に食い込まない。`examples/out/box-quotes.svg` も、3 列の箱・全幅の箱とも吹き出しの下端と枠の下端の間が 16px にそろった。
  `row` で引き伸ばされた箱の高さは 4 の倍数でない(例 159px)が、枠は `snap4` するので帯は格子に乗る。札だけは今までどおり `stampGeometry` が丸める前の箱から置くので、札と帯の間が 2px ほど変わることがあるが、重なりはしない(上の最小 4px)。
- 声の無い箱のバイト列: 声の無い道は `h = (isBoxLike ? 本文 + 2 × padY : 本文) + 札の帯` で前と同じ式、`fitContentWidth` の声の項は 0。CI の `golden (examples/out)`(`c037bdcb`)で SVG は 244 件すべて最新、PPTX は「1 changed(box-quotes)、0 new」で、ほかの図は変わっていない。
- 1 字ずつの折り返しの枝を消したこと: `wrapText` の句の折り返しは、行より広い語を `breakOverlongUnits` で区切りの記号のあと、それでも広ければ 1 字ずつに割る。割った断片の幅は core が字ごとの和で返す(ADR 0120 D1。測っていない断片は throw)。URL・パス・英大文字の長い語(`padX: 300` の箱)で、行がすべて吹き出しの中に入り、`quoteOver` も問題も出ないことを確かめた。禁則で行末に記号がぶら下がって `over` に誤って落ちる例も作ってみたが、折り返しが前の字を送るので起きなかった。
  `measure` の `[...q].join(' ')`(1 字ずつの原子)は、core が原子の字をすべて測るようになっているので効いていない(外してもテストは通る。`stamp` と同じ書き方なので指摘にはしない)。
- `quote-too-wide` の文と二重の報告: 文は「1 文字(14px)が、箱の内側(20px)に左右 10px の余白を取った吹き出しに入らない」になり、`(0px)` は出ない。`over` の吹き出しは `framedQuotes` から外れ、`padX: 440` の箱で問題は `quote-too-wide` の 1 つだけ。外すのは `over` の付いた吹き出しだけで、ほかの吹き出しは `framed-text` に残る。
- 末尾の `\n` と行の両端の空白: `quoteLines` が落とす。折り返す長い声でも同じ(`wrapText` に渡す前に `quoteLines` を通す。通さなくても `wrapText` が行頭の空白と末尾の空の行を落とすので、結果は同じ)。
- テスト: `node --test test/box-quotes.test.ts` は 17 件すべて通る。関係するテスト(`layout-metrics`・`inventory`・`framed-text`・`box-fit-content`・`band-type-literals`・`public-exports`・`pure-*`・`core-purity`・`schema-files` など 106 件)も通る。`tsc -p .` も通る。変更したファイルの `biome lint` は、この PR と関係の無い info が 1 件だけ。
- 変異: 1 回目に通り抜けたもののうち、流しの 8px、字の縦の中央、SVG の線の色、PPTX の字の色・白・`dim`、`badge` のしっぽは、今回すべて落ちた(1 字ずつの折り返しは枝ごと消え、`measure` の 1 字ずつの原子と `judgeBox` の `Math.max` は同値)。直しの部分に当てた変異 20 個のうち 16 個が落ち、残る 4 個のうち 2 個は同値(下の表)、2 個は n1。
- フォントへの依存: 幾何のテストは作り物の `widthOf`(1 字 = `size` px)、実際のフォントを使うテストは「行が 2 行以上」「問題が無い」「描いた値どうしが一致」を見るので、CI のフォントが違っても落ちない。`padX: 440` の `quote-too-wide` は吹き出しの中が 0px なので、どのフォントでも出る。

## 指摘

### n1 (Nit): 2 つの変異がテストを通り抜ける(`padX` が 4 の倍数でないときの流しの幅、札と `padY` があるときの箱の高さ)

- `lib/layout-box-like.ts:60`(`fitQuotes` に渡す内側 `w - padX - quoteLeft(padX)`)、`lib/layout-box-like.ts:62`(`+ quoteFoot(padY, stampStrip)`)、`test/box-quotes.test.ts:41-56,195-206`
- 何が誤りか: 次の 2 つはテストが全部通った。
  - 内側を `w - 2 * padX` にする: `padX: 22` の全幅の箱(900px)で、流しの幅が 856px になり、帯(854px)より広い。右寄せの吹き出しが右の `padX` に 4px 入る。
  - 箱の高さの足を `+ padY + stampStrip` にする: 札があるか `padY` が 4 の倍数でない箱で、箱の高さが格子から外れ、`snap4` の丸め方によって帯が最大 3px 上に寄る。高さが 4 の倍数かのテスト(`one.h % 4`)は、既定の `padY` で札の無い箱だけを見ている。
- なぜ問題か: どちらも今の実装は正しく、実害は数 px だが、M1 で足した「格子」の約束を後の変更が崩しても気づけない。
- 直し方: (a) `lay({title: 't', quotes: ELEVEN, padX: 22, align: 'right'})` で、各行の右端が `quoteGeometry(b).strip` の右端を越えないこと。(b) 札ありと `padY: 10` の箱でも `b.h % 4 === 0`。どちらも既存のテストに 1 行ずつ足せる。

### n2 (Nit): `padX` が箱の幅の半分を越えると、文が「箱の内側(-20px)」になる

- `lib/layout-util.ts:157-158`(`quoteTooWideMessage`)、`lib/layout-box-like.ts:60`
- 全幅 900px の箱で `padX: 460` にすると「箱の内側(-20px)」、`padX: 500` で「(-100px)」になる(確かめた)。1 回目の n1(「(0px)」「(-16px)」)を内側の幅で言い直したが、負の幅は残る。めったに起きない書き方で、直し方(箱を広げる・`padX` を小さくする)は合っている。
- 直し方: `Math.max(0, …)` で 0px に止めるか、内側が 0 以下なら「`padX`(460px)が箱の幅の半分を越えている」と言う。

### n3 (Nit): 先頭の `\n` は空の 1 行目を作る

- `lib/layout-util.ts:109`(`quoteLines`: `text.trimEnd().split('\n')`)
- 末尾の `\n` は落とすようになったが、`quotes: ['\n声の例']` は 1 行目が空の 2 行の吹き出しになる。DSL は空白だけの声を throw するので、空の行は書き間違いのほうが多い。`wrapBalanced` も先頭は落とさないので、そろえるならこのままでもよい。
- 直し方: `text.trim()` にする(行の間の空の行はそのまま残る)か、README の「`\n` で改行する」に「末尾の改行は無視する」とだけ書く。

### n4 (Nit): 1 回目の n3(決まり文句の検査が声を読む)が、直しにも PR の Open questions にも無い

- `lib/term-rules.ts:8`(`TEXT_KEYS`)、`lib/stock-phrase-rules.ts:82`
- 1 回目は「どちらにするかは小さな判断なので、PR の Open questions に書いてオーナーに聞く」とした。PR 本文には無く、ADR D4 にも書かれていない。
- 直し方: PR 本文に 1 行書いてオーナーに聞く(実装は今のままでよい)。

### n5 (Nit): PR 本文と README が直しに追いついていない

- PR 本文: 「`test/box-quotes.test.ts`(14 件)」(今は 17 件)、「1 語が入らないときの `quote-too-wide`」(今は 1 字)、「変異 26 個」(1 回目で 10 個が通り抜けた)。
- README の「箱は声の帯の分だけ高くなる」: 今は帯に加えて、格子への切り上げ(0〜3px)と、`padY` が 4 未満のときの床(帯と枠の下端の間は最小 4px)が入る。高さの表は帯の高さとしては正しい。
- 直し方: PR 本文の数を直し、README に「(4px の格子に切り上げ)」と足す。

## 残りの作業(指摘ではない)

- `examples/out/pptx-golden.json`: `466c26ec` は仮。最後の直しのあとで `gh workflow run pptx-golden.yml --ref feat/box-quotes -f update=true` を回し、artifact をコミットする(1 回目の n4)。SVG の golden は CI のフォントで作り直し済み。
- m1(row・grid の子の箱の声の字が `textSizes` に入らない)は、`stamp` と同じく別に扱う。

## 当てた変異

| 変異 | 結果 |
| --- | --- |
| `quoteFoot` の 4px の床を外す | 落ちた |
| `quoteFoot` の `ceil4` を外す | 落ちた |
| `quoteLeft` を `padX` のままにする | 落ちた |
| 箱の高さを格子に切り上げない | 落ちた |
| `quoteGeometry` の下端を描いた枠ではなく箱から出す | 落ちた |
| `quoteGeometry` の左を描いた枠ではなく箱の `x` から出す | 通り抜けた(箱の `x` は `row`・`grid` でもつねに格子に乗るので同値) |
| `quoteGeometry` で札の帯を数えない | 落ちた |
| 流しの内側を `w - 2 * padX` にする | 通り抜けた(n1) |
| `fit: 'content'` の吹き出しの余白を `padX` 1 つにする | 落ちた |
| `framedQuotes` で `over` の吹き出しを外さない | 落ちた |
| 末尾の `trimEnd` を外す | 落ちた |
| 行の両端の `trim` を外す | 落ちた |
| 折り返す声を `quoteLines` を通さずに `wrapText` に渡す | 通り抜けた(`wrapText` が同じことをするので同値) |
| 吹き出しに `over` の印を付けない | 落ちた |
| `over` の `inner` を `maxWidth` にする | 落ちた |
| 文の内側の幅を 20px 減らす | 落ちた |
| 箱の高さの足を `padY + 札の帯` にする | 通り抜けた(n1) |
| 行の上の 12px を 6px にする | 落ちた |
| 字の縦の中央寄せを外す | 落ちた |
| 流しの判断から横の間 8px を外す | 落ちた |
| PPTX の線の `dim`・字の色を白・字の `dim` を外す | 3 個とも落ちた |
| SVG の線の色を `PALETTE.text` にする | 落ちた |
| `badge` の矩形からしっぽを外す | 落ちた |
| `measure` から 1 字ずつの原子だけ外す | 通り抜けた(core が原子の字をすべて測るので同値) |
| `measure` から声を全部外す | 落ちた |

## 判定

収束(Blocker 0 / Major 0 / Minor 0 / Nit 5)。M1 の直しは格子と枠の両方で成り立ち、声の無い箱は変わらない。Nit はマージを止めない。n1 のテスト 2 行と n5 の数の直しは、PPTX golden を作り直す前のコミットに入れるとよい。
