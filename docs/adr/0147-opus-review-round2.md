# ADR 0147 レビュー(Opus、2 回目)

## 対象

`docs/adr/0147-box-quotes.md`(ブランチ `docs/adr-quotes-block-arrows`、2818eeb1。1 回目の指摘を直した版)。

読んだコード:

- 色: `lib/tokens.ts`(`PALETTE`・`mapOf`)、`lib/box-style.ts`(`resolveBoxStyle`)、`lib/emit-box-frame.ts`(`renderBoxRect` の `dim`、`renderStamp`)、`lib/bands/box.ts`(`selfDimming`・`measure`・`verify.check`)
- 空き: `lib/layout-metrics.ts`(`unusedSpace`・`judgeBox`・`textBottom`・`STAMP_STRIP`・`UNUSED_MIN_PX`)、`test/layout-metrics.test.ts`
- 検査: `lib/types/inventory.ts`、`lib/inventory-boxes.ts`(`framedBoxText`)、`lib/framed-text.ts`、`lib/core.ts`(`leaves` と `verify.check`)、`lib/row-output.ts`・`lib/bands/grid.ts`(`targets`)、`lib/verify-box-like.ts`
- 言葉: `lib/term-rules.ts`(`TEXT_KEYS`・`locatedTexts`)、`lib/deck-rules.ts`(`specTexts` と D9・D30 の呼び出し)
- 描画: `lib/html-box-band.ts`・`lib/html-row.ts`・`lib/html-grid.ts`(`accepts`)、`lib/pptx/box-band.ts`
- ADR 0077(D2 の受けない欄、D3 のしっぽ、D7 の位置づけ)、README の `stamp` の項

試し(リポジトリの外の一時ディレクトリ。コミットしない):

1. `layoutMetrics` に、本文 1 行の箱を高さ 100・200・400 で、`stampW` のあり・なしで渡し、`layout-unused-space` を見た。
2. `resolveBoxStyle` で `solid`・`solid-danger`・`c5`・`c6` の塗りと枠、`wcagRatio` で `PALETTE.text`・`PALETTE.muted` と `PALETTE.bg` の比を測った。
3. ADR の 2 つの表の数を、D2 の式(左右 10・上下 6・行の送り `round(note × 1.4)`・しっぽ 6・横の間 8・行の間 12・本文との間 4・4 の倍数に切り上げ)で数え直した。

| 測ったもの | 結果 |
| --- | --- |
| `layout-unused-space`(`stamp` なし) | 高さ 100: 63px(63%)、200: 163px(82%)、400: 363px(91%)の空き |
| `layout-unused-space`(`stamp` あり) | **どの高さでも出ない**(本文と札の間が 363px あっても) |
| `solid` / `solid-danger` の枠 | 塗りと同じ `#1d5fa8` / `#b91c1c`(ADR のとおり) |
| `c5` / `c6` | 塗り `#7f5ea7` / `#244e95`、枠 `#573583` / `#01336e` |
| `PALETTE.text` / `PALETTE.muted` 対 `PALETTE.bg` | 16.27 / 5.64 |
| 1 行に並ぶ数・帯の高さの表 | すべて式どおり(ebook の 2 列 25 字 × 2 の 204px は、1 つが 3 行に折れる場合) |

## 1 回目の指摘の確かめ

| 指摘 | 判定 | 根拠 |
| --- | --- | --- |
| M1(字の色) | 直った | D2・D3 で `PALETTE.text`(`dim` は `muted`)に固定。試し 2 のとおり `solid` の枠は塗りと同じ色で、白い吹き出しが浮く。比は 16.27・5.64。暗い配色は `mapOf` の置き換えで、組の比は `test/dark-theme.test.ts` が見ている |
| M2(空き) | **半分だけ** | 帯が本文のすぐ下の場合は直った。帯を下に寄せる場合(推奨の決定 4 (a))の書き方が、コードと食い違う(下の M1) |
| M3(ADR 0077 との関係) | 直った | 背景・D1・決定 2 (c)・決定 5 に書かれた。ただし 0077 D7 の読み方と、0077 の `balloon()` との組み合わせに残りがある(m3・m4) |
| m1(重なりの検査) | 直った | D4 のとおり。inventory の `what` の型の変更も書かれた。U1 の項目は m2 |
| m2(`specTexts`) | 直った | D9 の呼び出しだけで `.quotes[` を外す。ただし U1 では試せない(m1) |
| m3(表の数) | 直った | 試し 3 |
| m4(PPTX) | 直った | 早く返す条件(`box-band.ts` の `if (!b.tag && !b.stamp && …) return main`)、`geomShapeXml` + `outlineGeomXml`、字の大きさ、`wrap="none"` |
| m5(4 の倍数・2 行目のしっぽ) | 直った | 行の間 12 − しっぽ 6 = 6px |
| m6(`measure`・規則) | 直った | 2 通りの原子。README の書き先は n2 |
| n1・n2 | 直った | |

HTML は、`row` と `grid` が子の `boxHtml.accepts` をそのまま使う(`html-row.ts`・`html-grid.ts`)ので、`accepts` に 1 つ足せば、row の中の声の箱も SVG の重ねに回る。D3 のとおりでよい。

## 結論

字の色(1 回目の M1)は、コードと試しのとおり直った。表の数も合う。新しい Blocker は無い。Major は 1 つ: 帯を枠の下端に寄せるとき(推奨)の `layout-unused-space` の数え方が、「`stamp` と同じ」と書きながら、`stamp` の実際の扱いと逆のことを言っている。実装する人は、どちらに作ればよいか決められない。

## 指摘

### M1(Major): 下に寄せた帯の空きの数え方が、`stamp` の扱いと逆に書かれている

- 節: D4(空きの検査の 2 つ目の点)、決定 4、U1(`layout-unused-space` の 2 つ目の場合)
- 問題: D4 は「帯を枠の下端に寄せる(決定 4 の (a))なら、空きは本文の下端と帯の上端の間として数える(下に寄せた `stamp` の帯を中身とみなすのと同じ)」と書く。決定 4 の (a) も「`layout-unused-space` は、その間を空きとして数える」と書く。ところが今の `stamp` の扱い(`lib/layout-metrics.ts` の `judge`)は、`free = 枠の下端 − max(本文の下端, 枠の下端 − STAMP_STRIP)` で、本文と札の間を**空きに数えない**。札のある箱は、空きが最大 30px(`STAMP_STRIP`)になり、48px(`UNUSED_MIN_PX`)に届かないので、どれだけ引き伸ばされても出ない(試し 1: 本文と札の間が 363px でも出ない。`test/layout-metrics.test.ts` の「a stamp strip under the content is not free room」がこれを固定している)。つまり、D4 の 1 文の前半(間を空きに数える)と後半の括弧(`stamp` と同じ)は両立しない。
  - 前半どおりに作ると: 本文の長さが違う段を row に並べると、短い方の箱に `layout-unused-space` が出る(`strict` では警告)。並べた段の声の行をそろえる、という決定 4 (a) の利点そのものが、所見を生む。
  - 後半どおりに作ると: 声のある箱は、`stamp` と同じく、引き伸ばされても出ない。
  - U1 は「空きの数え方が D4 のとおり」としか書かないので、テストも決まらない。
- なぜ大事か: 推奨の選択肢で、実装する人が仕様の矛盾に当たって止まる(AGENTS.md の「仕様に無い判断は実装で決めない」)。どちらを選ぶかで、利用者に見える所見が変わる。
- 直し方: どちらかに決めて、D4・決定 4・U1 の 3 か所をそろえる。推奨は**後半(`stamp` と同じ)**: 「中身の下端は、帯の置き場所によらず声の帯の下端(`quoteGeometry` の帯の下端)。下に寄せたときの本文と帯の間は、`stamp` と同じく空きに数えない」。理由: (1) `stamp` と同じ規則で、`judgeBox` の変更が `contentBottom` を 1 つ広げるだけになる。(2) 決定 4 (a) は、並べた段の声の高さをそろえるための作者の選択で、`group({valign: 'top'})` の空きを数えないのと同じ扱いになる(#746)。U1 は「本文 1 行に声 1 行の箱で出ない」「row で 200px に引き伸ばされた声の箱(下寄せ)で出ない」「同じ箱から `quotes` を外すと出る」の 3 つにする。
  - 前半を選ぶなら、決定 4 の (a) の欠点に「並べた段の本文の長さが違うと、短い段に所見が出る」と書き、括弧の「`stamp` と同じ」を消す。

### m1(Minor): デッキの検査(D9・D30)は U1 では試せない

- 節: D4(言葉の揺れ・2 文の検査)、U1、U2
- 問題: `specTexts`(`lib/deck-rules.ts`)が読むのは、デッキのスライドの JSON の図(`parts`)だけである。JSON の `board` の箱に `quotes` が入るのは U2(D5)なので、U1 の時点では、デッキの図に声を書く方法が無い。U1 の「`deck-term-variant` が声の文の揺れを拾う。`text-two-sentences` は声を見ない」は、U1 の範囲では作れない。
- 直し方: D9 の呼び出しで `.quotes[` を外す変更と、その 2 つのテストを U2 に移す。U1 に残すのは図の `term-variant`(`TEXT_KEYS` に足す。`locatedTexts` は配列の中も同じ欄名で読むので、`quotes` を足すだけで拾う)。

### m2(Minor): U1 に inventory と字の大きさの項目が無い

- 節: D4(inventory・字の大きさ)、U1
- 問題: D4 は、吹き出しごとの `badge`(`what: 'quote'`)と `framed-text`、`textSizes` に声の字を足す、と決めた。U1 の一覧には、どれを確かめるかが無い(`textScale` の項目は吹き出しの字の大きさで、`textSizes` が返すかではない)。さらに、`framed-text` の `frame` を何にするかが書かれていない。今の箱の `framedBoxText` は、描いた矩形から線の太さの半分(`BOX_STROKE_HALF`)を引いた内側を渡す。吹き出しで、しっぽを含む外接矩形(PPTX の `rect`)を渡すと、上の 6px だけ枠が広く見え、字が上の線を越えても見逃す。
- 直し方: D4 に「`framed-text` の `frame` は吹き出しの本体(しっぽを含まない)から線の太さの半分(0.75px)を引いた矩形。4 辺とも `ruled`」と書く。U1 に「`boxItems` が吹き出しごとに `badge`(`what: 'quote'`)と `framed-text` を出す」「字を 1 つ吹き出しの外にずらす変異で `text-crosses-rule` が出る」「`textSizes` が声の字の大きさを返す」を足す。

### m3(Minor): 決定 5 の「0077 の D7 をフリーフォームに寄せる」は、0077 の読み方と推奨の理由が合わない

- 節: 背景の表(`balloon({place: 'flow'})` の行)、決定 2 の (a) の注、決定 5
- 問題: (1) ADR 0077 の D7 は「将来の PPTX の書き出し(範囲外。材料だけ)」で、決めてはいない。0077 が決めたのは D2 の「吹き出しの箱は絵(`rectPicture`)」で、ネイティブの `wedge*` は「D7 のあとの ADR」とされている。「0077 は … 後でプリセット(D7)と決めている」は言い過ぎ。(2) 決定 5 は、そろえるなら「0077 の D7 をフリーフォームに寄せる」を推す。その理由は「箱の中の小さな声は、編集の手がかりより形の一致が大事」だが、これは 0147 の小さな吹き出しの理由で、0077 の大きな `balloon()`(しっぽを目標の箱に向け、PowerPoint で動かしたい)には当てはまらない。提案の ADR が、承認済みの ADR の将来の向きを先に決めることにもなる。
- 直し方: 背景と決定 5 を「0077 は PPTX を絵とし、ネイティブの図形は後の ADR に送った」と直す。決定 5 の推奨は (a) のままで、後半を「0077 の PPTX は変えない。後で 0077 の PPTX の ADR を書くとき、この ADR のフリーフォームの道を案の 1 つとして比べる」にする。

### m4(Minor): 0077 の `balloon()` に `quotes` を書いたときの扱いが無い

- 節: D1
- 問題: 0077 D2 の `balloon()` は、`box()` の欄を検査したうえで箱に `balloon` の欄を付け、受けない欄(`tag`・`stamp`・`icon`・`step`・`frame` …)を明示で断る。`quotes` は `BOX_KEYS` に入るので、0077 の U2 が今の一覧のまま作られると、`balloon({quotes})`(吹き出しの中の吹き出し)を受けてしまう。楕円・雲の本体では、声の帯が文字の矩形(`cloudTextRect`)の外に出る。`stamp` を断ったのと同じ理由である。
- 直し方: D1 に「0077 の `balloon()` は `quotes` を受けない(0077 D2 の受けない欄に足す。理由は `stamp` と同じ)」と書く。0077 は未実装なので、0077 の状態の行に 1 行の注を足すだけでよい。

### n1(nit): しっぽの線の結び

ADR 0077 D3 は、しっぽの鋭い先がミター結合ではみ出さないよう `stroke-linejoin: round` を決めている。D2 のしっぽ(付け根 8px・高さ 6px、線 1.5px)でも、先は上の吹き出しまで 6px しか空かない。D3 の SVG に `stroke-linejoin="round"` を書く。

### n2(nit): README の「問題の一覧」

D4 は `quote-too-wide` を「README の問題の一覧に足す」と書くが、README にその一覧は無い。`stamp-too-wide` は `stamp` の項(README の box の節)の中で説明されている。`quotes` の項の中に、同じ書き方で書く、と直す。

## オーナーの決定の推奨について

- 1・2・3・6・7: 今の推奨でよい。
- 4: (a) でよい。ただし M1 で空きの数え方を決め、(a) の説明をそれに合わせる(推奨どおり `stamp` と同じにするなら、「(a) では本文と帯の間を空きに数えない」)。
- 5: (a) はよい。**後半を変える**: 「0077 の D7 をフリーフォームに寄せる」は推さず、0077 の PPTX は変えない(m3)。

## 判定

収束していない(Blocker 0 / Major 1 / Minor 4 / nit 2)
