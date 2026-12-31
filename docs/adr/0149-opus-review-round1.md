# ADR 0149 レビュー(Opus、1 回目)

## 対象

`docs/adr/0149-box-quotes.md`(ブランチ `docs/adr-quotes-block-arrows`、4698cc26)。

読んだコード:

- 箱: `lib/dsl/box.ts`(`BOX_KEYS`)、`lib/rich.ts`(`richBoxFields`・`assertSolidText`)、`lib/types/text-bands.ts`、`lib/layout-box-like.ts`(`layoutBoxLike`・`fitContentWidth`)、`lib/layout-util.ts`(`fitStamp`・`stampLineH`・`STAMP_GAP`)、`lib/layout-row.ts`(行の高さそろえ)、`lib/emit-box.ts`・`lib/emit-box-frame.ts`(`stampGeometry`・`renderStamp`)、`lib/tokens.ts`(`isSolidTone`・`ownsFillText`)
- 検査: `lib/bands/box.ts`(`boxDefinition`)、`lib/inventory-boxes.ts`・`lib/inventory-core.ts`・`lib/types/inventory.ts`、`lib/core.ts`(inventory を読む所)、`lib/verify-core.ts`、`lib/layout-metrics.ts`(`layout-unused-space`)、`lib/term-rules.ts`、`lib/deck-rules.ts`(`specTexts` と D9・D30)
- 描画: `lib/html-box-band.ts`、`lib/pptx/box-band.ts`・`box-decoration.ts`・`shapes.ts`(`boxXml`)・`prims.ts`(`geomShapeXml`・`outlineGeomXml`)・`svg-path.ts`
- 吹き出し: `lib/shapes/balloon.ts`、`lib/comic/balloon-path.ts`、ADR 0077(D1・D2・D7)、ADR 0078 の状態の行
- JSON: `lib/spec-parts/board-definition.ts`

試し(リポジトリの外の一時ディレクトリ。コミットしない):

1. `renderDiagram` で、全幅・2 列・3 列の箱と `preset: 'ebook'` の箱の幅、`preset: 'ebook'` の `roles.note` を測った。
2. `font-metrics.ts` の `textBox` で、6・11・16・25 字の幅を 14px と 18px で測った。
3. `balloonOutline('round', 本体, [x + 16, y − 6], {radius: 8, halfWidth: 4})` を、幅 36〜248・高さ 32〜72 の本体で呼び、しっぽの辺・付け根と、`svgPathSteps` で読めることを確かめた。
4. 「本文 + 声の帯」の箱を、配置済みの箱の `h` に 42px・88px を足して作り、`frameLayoutFindings`(`layoutCheck: 'strict'`)にかけた。

| 測ったもの | 結果 |
| --- | --- |
| 箱の幅(全幅 / 2 列 / 3 列 / ebook) | 900 / **440・440** / 288・292・288 / 600 |
| `preset: 'ebook'` の `roles.note` | **18**(`textScale: 1.25`) |
| 14px の幅(6・11・16・25 字) | 84・154・224・350(ADR と同じ) |
| 18px の幅 | 108・198・288・450 |
| しっぽ | どの本体でも上の辺。付け根は x + 12〜x + 20。経路は 13 の手順で読める |
| `layout-unused-space`(題名 + 本文 1 行の箱) | 足さない: なし。+42px: 「下に 61px(49%)の空き」。+88px: 「105px(62%)」 |

## 結論

`stamp` に倣って本文の下に帯を取る作りは、今の配置(行の高さそろえは `c.h = rowHeight` で枠だけ伸ばす)に素直に乗る。しっぽの幾何も、`balloonOutline` のままで意図どおりになる(試し 3)。ADR の表の数も、2 列と ebook の列のほかは合っている。Blocker は無い。Major は 3 つ:

- 声の文字の色を「本文の色」と書いたため、`solid` と `c1`〜`c6` の箱では白い字が白い吹き出しに乗る。
- 声のある箱は、ふつうの 1 段でも `layout-unused-space` が出る(試し 4)。D4 にも U1 にも無い。
- 承認済みの ADR 0077 D2 の `balloon({place: 'flow'})`(行・格子に置く吹き出しの箱)との関係が書かれておらず、オーナーの選択肢に入っていない。

## 指摘

### M1(Major): 声の文字の色「本文の色」は、`solid` と `c1`〜`c6` の箱で白になる

- 節: D2(「文字は … 本文の色」)、D3(SVG)、D4(文字のコントラスト)
- 問題: 箱の本文の色は、トーンで変わる。`solid`・`solid-danger` は白い字を描く(`lib/tokens.ts:179` `isSolidTone`。`lib/rich.ts:109` `assertSolidText` の「tone … draws white text」)。`c1`〜`c6` も字の色を塗りから選ぶ(`ownsFillText`、`lib/tokens.ts:182`)。D3 では吹き出しの塗りが `PALETTE.bg` なので、「本文の色」を箱の本文の色と読むと、白地に白い字になる。D4 は吹き出しの字を `boxLikeContrastProblems` から外すと書くので、検査でも見つからない。JSON の `board` の箱も `solid` を受ける(`FIELDS.box`、`TONES.box = EMPHASIS_TONES`)。
- なぜ大事か: 声が読めない図が、検査を通って出る。
- 直し方: D2 と D3 で、声の字の色はトーンによらず `PALETTE.text`(`dim` のときは `PALETTE.muted`)、と固定する。吹き出しの線は、`solid` では `resolveBoxStyle(...).stroke` が塗りと同じ色(`#1d5fa8`)になることも書く。D4 の「検査から外す」は「`PALETTE.text` と `PALETTE.bg` の組なので検査は要らない」と理由を変える。U1 に `solid`・`c5`・`c6` の箱の声の色(明暗の両方)を足す。

### M2(Major): 声のある箱に `layout-unused-space` が出る

- 節: D2(帯の高さ)、D4(検査)、U1
- 問題: `layout-unused-space`(`lib/layout-metrics.ts:172-181`)は、枠の下端から「本文の最後の行」(`textBottom`。`wrappedRuns` だけを見る)までを空きとして数え、`stamp` の帯(`STAMP_STRIP = 30`)だけを差し引く。声の帯はこのどちらにも入らないので、試し 4 では、題名と本文 1 行の箱に声の行を 1 つ足しただけで「下に 61px(49%)の空き」が出た(48px 以上かつ高さの 40% 以上で出る)。ふだんは info で、`layoutCheck: 'strict'` では warn になる。オーナーの決定 4 で (a) を選ぶと、引き伸ばされた箱の空きは本文と声の帯の間にできる。このとき「中身の下端」をどこと数えるかも決まっていない。
- なぜ大事か: 声を使ったどの図にも、間違った所見が付く。`strict` の図では警告になる。
- 直し方: D4 に「`layout-metrics.ts` の `judgeBox` が、声の帯の下端(`quoteGeometry` の帯の下端)を中身の下端に数える」を足す。決定 4 の (a) なら、空きは本文の下端と声の帯の上端の間として数える(`stamp` と同じく、下に寄せた帯は中身とみなす)ことも書く。U1 に「声 1 行の箱で `layout-unused-space` が出ない」「row で引き伸ばされた声の箱で、空きの数え方が決めたとおり」を足す。

### M3(Major): ADR 0077 D2 の `balloon({place: 'flow'})` との関係と、その選択肢が無い

- 節: 背景の「今あるもの」、見送ったこと、オーナーに決めてほしいこと
- 問題: ADR 0077(状態は承認)の D2 は、`balloon()` を **`BoxBand` に `balloon` の欄を足した箱**として、行・列・grid・areas・`board` に置けるようにする(`place: 'flow'`。ADR 0078 が既定を `overlay` に変えた)。`to: 'step2.top'` で、しっぽを目標の箱に向けられる。つまり、依頼の形は、`group([box({title: '段 1', body}), row([balloon({place: 'flow', title: '声の例 1', to: 'tier1.bottom'}), …])])` でも書ける見込みがある。ADR はこれを「箱の外に浮かべる吹き出しは 0078 の仕事」としか書いていない。さらに 0077 は、`balloon` の欄を `BOX_KEYS` に**入れない**と決め(D2)、PPTX ははじめ絵にし、後で `wedge*` のプリセットにする(D7)と決めている。この ADR は `BOX_KEYS` に入れ、PPTX は SVG と同じ点のフリーフォームにする(決定 5)。同じ「吹き出し」が 2 つの作りになる。
- なぜ大事か: オーナーは、まだ作っていない承認済みの部品で足りるかを比べられない。後で `balloon()` を作るときに、輪郭・PPTX・検査が二重になる。
- 直し方: 「今あるもの」に 0077 D2 の行を足し、オーナーの決定に「(c) `quotes` は作らず、0077 の U2(`balloon({place: 'flow'})`)を先に作って `row` で並べる」を足す。比べる材料は 3 つ: (1) `row` は折り返さないので、3 つ以上の声は列が狭くなる。(2) `to` で、しっぽが本文の箱を指せる。(3) 1 つの箱の中に収まらず、`group` が要る。そのうえで (a) を推すなら、`quotes` の吹き出しと 0077 の輪郭(`balloonOutline`)・線の太さ・PPTX の作りを、どちらに合わせるかを書く(決定 5 の (a) と 0077 D7 の食い違いを、どちらかに寄せる)。

### m1(Minor): D4 の「今の重なりの検査がそのまま見る」は当たらない

- 節: D4(重なりとはみ出し)
- 問題: 箱の重なりの検査は `boxDefinition.verify.rects = ownRect`(箱 1 つの矩形)を使う。inventory の `badge` と `text` の項目を読む検査は無い。inventory を読むのは `framed-text`(`lib/core.ts:415-418`)と、接続線の付け直し(`:374`)だけ。`badge` の `what` は `'tag' | 'stamp'` の型(`lib/types/inventory.ts:15`)なので、`'quote'` を足す型の変更も要る。
- なぜ大事か: 吹き出しどうし、吹き出しと本文・`stamp` が重ならないことを、検査が守ると読める。実際に守るのはレイアウトの作りだけになる。
- 直し方: D4 を「重ならないことはレイアウトの作りで保証し、U1 で確かめる。inventory には `badge`(型に `'quote'` を足す)と `framed-text` を出し、`framed-text` の検査(ADR 0120)が描いた字の幅を見る」と書き直す。U1 の「重ならない」の項目は、`quoteGeometry` の矩形どうしと、本文の行・`stampGeometry` との交わりを直接比べる。

### m2(Minor): `specTexts` で `quotes` を外すと、デッキの `deck-term-variant`(D30)も声を見なくなる

- 節: D4(2 文の検査)
- 問題: `specTexts`(`lib/deck-rules.ts:126`)の結果は、D9 の `text-two-sentences`(`:281`)と、D30 のスライドをまたぐ表記の揺れ(`slideTexts` → `deck-term-variant`、`:304`・`:332`)の両方に使われる。D4 は「`term-variant` が声の文も見る」と書くが、`specTexts` で外すと、デッキの中で声とほかのスライドの表記の揺れは見なくなる。
- なぜ大事か: 書いた意図(揺れは見る、2 文は見ない)と、実際に見る範囲が合わない。
- 直し方: D9 の呼び出しの所(`:281`)で、`at` が `.quotes[` を含むものだけを外す、と書く。または、D30 から外れることを認めて D4 に書く。

### m3(Minor): 試しの表の 2 列と ebook の列が、コードの値と違う

- 節: 背景の「試し」
- 問題: (1) 2 列の箱の幅は 436 ではなく 440 で、内側は 400(試し 1)。並ぶ数と高さは変わらない(6 字 3・11 字 2・16 字 1・25 字 1)。(2) `preset: 'ebook'` は `textScale: 1.25`(`lib/spec-schema.ts:23`)で、声の字は 18px になる(試し 1)。表の ebook の列は 14px で数えている。18px では吹き出しの幅が 128・218・308・470 になり、1 行に並ぶ数は 4・2・1・1(表では 5・3・2・1)。
- なぜ大事か: 「ebook でも全幅なら 11 字 × 3 が 1 行」と読める。実際は 2 行になる。README に載せる表でもある。
- 直し方: 2 列を 440(400)に直し、ebook の列を 18px で数え直す。README に載せる高さの表にも ebook(18px)の行を足す。

### m4(Minor): PPTX の吹き出しの作りが足りない

- 節: D3(PPTX)
- 問題: (1) 文字の大きさが決まっていない。今の `stampBadge` は、文字を `badgeSize` = `min(12, …)` で描く(`lib/pptx/box-decoration.ts:11`)。これに倣うと、SVG の 14px(ebook では 18px)と変わる。(2) PowerPoint が字を折り返し直す(`boxXml` は、余裕が足りないときに `wrap="none"` にする)。(3) 道具はすでにある: `geomShapeXml(id, name, rect, outlineGeomXml(steps, rect), paint, boxTextXml(...))`(`lib/pptx/prims.ts:194`、`lib/pptx/fill.ts:61` が同じ使い方)。(4) `boxPptx` は、`tag`・`stamp`・`step`・`icon` が無ければ早く返す(`box-band.ts:33`)。ここに `quotes` を足さないと、声が落ちる。(5) 外接矩形は、しっぽの 6px を含める。
- なぜ大事か: 3 経路の一致を U1 で確かめると書いているのに、その前提が決まっていない。
- 直し方: D3 に、字は `roles.note`、行はレイアウトの行のまま(`wrap="none"`)、図形は `geomShapeXml` + `outlineGeomXml`、外接矩形はしっぽを含む、早く返す条件に `quotes` を足す、を書く。U1 に「PPTX の吹き出しの字の大きさが SVG と同じ」を足す。

### m5(Minor): 吹き出しの位置の 4 の倍数への丸めと、2 行目のしっぽ

- 節: D2(並べ方・しっぽ)
- 問題: (1) `stampGeometry` は `snap4` で位置と幅を丸める。吹き出しの流しは、丸める前の幅(英字を含むと端数が出る)で計算する。描く側だけで丸めると、間の 8px が 4〜12px にぶれる。最悪は、隣と重なる。(2) 1 行の中で高さの違う吹き出し(折り返したものと、しないもの)を、上と下のどちらでそろえるかが書かれていない。(3) 2 行目より下の吹き出しのしっぽは、本文ではなく 1 行目の吹き出しを指す。先との隙間は 8 − 6 = 2px しかない。
- なぜ大事か: (1) は U1 の位置の一致のテストが、丸めのぶれで揺れる。(3) は「前の声への返事」のようにも読める。
- 直し方: レイアウトが `quoteBoxes` を 4 の倍数で決め(幅は切り上げ、流しはその幅で数える)、`quoteGeometry` はそれを足すだけ、と書く。行の中は上そろえ。2 行目より下のしっぽは、残す理由を書くか、行の間を 12px にして隙間を 6px にする。

### m6(Minor): `measure` と規則の登録

- 節: D4(文字の大きさ、入らない 1 語)
- 問題: (1) `stamp` は、`measure` で文字列全体と 1 字ずつの原子の両方を測る(`lib/bands/box.ts:37`。1 字ずつ折るときの幅のため)。D4 の「`measure` に吹き出しの文字を足す」だけでは、1 字ずつの方が抜けうる。(2) `quote-too-wide` は新しい規則 id なので、規則の説明(`lib/rules.ts`)が要る。(3) 「1 字も入らない」は、内側の幅が 1 字 + 20px(14px で 34px)より狭いときだけ起きる。`canvas()` の最小の領域(`CANVAS_MIN_REGION_W = 96`)の箱でも、内側は 56px ある。
- 直し方: D4 に、`stamp` と同じ 2 通りの原子を測ること、規則の説明を足すことを書く。(3) は、作りが小さいので残してよい。ただし U1 の条件は「`padX` を大きくした狭い箱」で作る、と書く。

### n1(nit): 「輪郭は SVG と同じ点になる」

`svgPathSteps` は、角の弧(`A`)を 3 次ベジェ曲線に直す(`lib/pptx/svg-path.ts:8`)。直線の点は同じで、角は近似になる。「同じ形になる」と書く。

### n2(nit): `fitStamp` はそのままは使えない

`fitStamp` は、左右の余白 6px(`STAMP_PAD_X`)・高さ 24px の札の作り。吹き出し(余白 10px・高さ 行数 × 20 + 12)には、中の `wrapText` → `wrapAtoms` の順だけを使う。D2 の「折り返しは `fitStamp` と同じ」を「`fitStamp` と同じ折り返しの順(句、入らなければ 1 字ずつ)」と書く。

## オーナーの決定の推奨について

- 1・3・5・6・7: 今の推奨でよい。ただし 5 は、M3 のとおり ADR 0077 D7 との食い違いを書いたうえで決めてもらう。
- 2: (a) でよい。M3 の (c) を選択肢に足す。
- 4: (a) でよい(並んだ段の声の高さがそろう利点は本物)。ただし (a) では、しっぽが空いた所を指すことと、M2 の空きの数え方を、選択肢の説明に書く。

推奨を変えるものは無い。足すべき選択肢は 1 つ(M3 の (c))。

## 判定

収束していない(Blocker 0 / Major 3 / Minor 6 / nit 2)
