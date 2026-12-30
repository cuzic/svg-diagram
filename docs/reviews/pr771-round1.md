# PR #771 review (Opus, round 1)

Blocker 0 / Major 1 / Minor 2 / Nit 3

対象: base `origin/main` @ `b3b9b379` … head `feat/deck-full-rescale` @ `a136c060`(ADR 0147 追補 2026-12-29: `fit: 'full'` で広げた後に倍率を選び直す。issue #767 の 1 と 3)

## 結論

探索そのもの(`lib/deck-layout.ts` の `stretch`)は正しい。確かめたこと:

- 終わること: ループの中で描く幅は、当て推量の `lo + 1` も二分の `floor((lo + hi) / 2)` も、いつも `lo < width < hi`。描くたびに `lo` か `hi` が動くので必ず止まる。`cap <= k`(既定の `cap = k`、`'same'` の 2 巡目の `cap = least`)では `lo = target - 1` から始まるのでループに入らず、前と同じ 1 回だけ描く。
- 採る図はいつも入る: `best` が変わるのは、配置できて、高さ × min(空きの幅 ÷ w, cap) ≤ 空きの高さで、新しい指摘が無いときだけ。高さが単調でない図や、指摘が途中の幅だけで出る図でも、入る幅を返す(最も狭い幅でないことがあるだけ)。
- 下限: `ceil(box.w × best.h ÷ box.h) − 1` は「狭めると低くならない」なら正しい。cap が効く幅(`floor(box.w / cap)` 近く)でも、`best.h × cap ≤ box.h` なら下限は `floor(box.w / cap) − 1` を越えない(ちょうど等しい境だけ 1px 広い幅になるが、倍率の差は 0.1% 未満)。
- 置き方: `planDeckLayout` は組み直した図から min(空きの幅 ÷ w, 空きの高さ ÷ h, 1.5) を求め直すので、線は左右の端にそろう(cap の幅では右が 1.5px 未満短い)。エッジで試すと、1 枚の図が x 56.0・幅 1168.0、段が x 56.0・幅 572.0、1 行の表の段が倍率 1.5・x 56.2・幅 571.5。ADR の例の数(0.6425・519.4px、0.5144・557.0px、1.5)とも一致した。
- `'same'`: 段ごとの最大の倍率の最小が、全段に共通にできる最大の倍率になる(小さい倍率では広く組めて低くなるので、どの段も入る)。`planColumns`・`planCells` が置き直すときの最小も、この最小と同じになる。2 段・3 マスで `'each'`/`'same'` を試し、どちらも線が段・マスの端にそろった。
- 経路: 1 枚の図は `renderDeckFigure` の `widened`(serve・site・`pptx-deck`・`slides`)とエッジの `widenedPlan` が `cap` を渡し、段・マスは 3 つの経路とも `stretchColumns` を通る。`'full'` でないデッキでは `stretch`・`stretchColumns` は呼ばれない。`deck-full-width` に落ちる条件(2. と 3.)は変わっていない。
- 小さい文字の警告(ADR 0085 D1)は置いた後の倍率で出る(エッジで 41% → 68% になった)。
- `node --test test/deck-full-width.test.ts` は 20 件すべて通る(64 秒)。

ただし、倍率を選び直したことで、`'full'` のスライドの `deck-fill-width` の警告が誤った文になった(M1)。

## 指摘

### M1 (Major): `'full'` のスライドの `deck-fill-width` が「width を書かないと文字が約 N 倍」と言うが、書かなくても同じ大きさになる

- `lib/deck-render-figure.ts:117`(`fillWidthWarning` を、広げる前の `first.result` で呼ぶ)、`lib/pptx-deck-edge-core.ts:161,228`(`fillWidth`)、`lib/present/render-deck.ts:155`、`lib/deck-plan-node.ts:89`、`test/deck-full-width.test.ts:410-420`
- 何が誤りか: `deck-fill-width` は、幅を書いた図の広げる前の倍率と、幅を外して `fillSearch` した広げる前の倍率を比べる。追補の前は `'full'` でも倍率を変えなかったので、この比は置いたときの比でもあった。追補の後は、どちらの図も広げた後に「空きの高さに入る最も狭い幅」を探し直す。その幅は始めの幅によらず同じになる(幅を外した図の W' でも入るので、答えは両方の探索の範囲にある)。エッジで確かめると:

  | スライド(`fit: 'full'`) | width を書いた表 | 書かない表 | 警告 |
  |---|---|---|---|
  | 6 行、`width: 480` | 倍率 1.1029 | 1.1031 | 「文字が約 2.1 倍」 |
  | 14 行、`width: 940` | 0.6814 | 0.6814 | 「文字が約 1.2 倍」 |

  (`'fill'` では 0.365 と 1.103、0.414 と 0.515 で、警告は正しい。)
- なぜ問題か: 書き手は警告に従って `width` を外すが、何も変わらない。既存のテスト「deck-fill-width on a full slide」は `said(full)` と `said(fill)` が同じことを確かめていて、この誤った警告を固めている。
- 直し方: `'full'` で広げる図(inset > 0)では、`deck-fill-width` を比べるのを、広げて選び直した後の倍率にする。最も小さい直し方は、inset > 0 の図では `fillWidthWarning`・`fillWidth` を呼ばないこと(倍率を選び直すと幅を書いても書かなくても同じ最適に着くので、言うことが無い。広げられなかった図は `deck-full-width` が出る)。ADR D4/D5 の該当の行と README の `deck-fill-width` の段落に「`'full'` で広げた図には出さない」を足し、テスト 410-420 を「`'full'` では出ない」に替える。広げられなかった図(`deck-full-width`)にだけ出し続けたいなら、`widened` / `widenedPlan` が miss を返したときだけ `fillWidth` を呼ぶ。

### m1 (Minor): `'same'` の 2 巡目が、元の図ではなく選び直した図 `o.d` を基準にしている

- `lib/deck-layout.ts:893-896`(`stretch(room, least, o.d, …, least)`)
- 何が誤りか: 2 巡目の「新しい指摘」は `o.d.flags` と比べられる。`o.d` は段ごとに選び直した図で、その指摘は元の図 `f` の指摘の部分集合でしかない。元の図にあった指摘(例: ADR 0137 D7 の折り返したコマンドの flag)が `o.d` に無く、`least` の幅で再び出ると、それを「新しい指摘」として広げず、`deck-full-width`「新しい指摘(…)が出る」と言う。1 枚の図や `'each'` では出ない警告になる。また、落ちたときに残るのは `o.d`(倍率 k_j > least のために狭く組んだ図)で、`least` で置かれると段の端に届かず、元の図 `f` よりも狭いことがある。
- なぜ問題か: 起きるのはまれだが、同じ図で `'each'` と `'same'` の判断が食い違い、誤った理由の警告が出る。
- 直し方: 2 巡目の基準を元の図にする: `stretch(room, least, f, width => draw(j, width), f.inset, least)`(`f` は `from[j]`)。`least ≤ k_j` なので target は `f.w` より広い。miss のときは `f` と miss を返す(追補の前の `'same'` と同じ振る舞い)。テストに、2 巡目で落ちる列(`draw` がその幅だけ `ok: false` を返す)を足す。

### m2 (Minor): 探索の途中で配置できない・新しい指摘が出る幅のテストが無い

- `test/deck-full-width.test.ts:109-136`(`stretchToRoom` と `stretchColumns` の単体テスト)
- 何が誤りか: 単体テストの `draw` は常に `ok: true`・`flags: []` を返すので、ループの `x.ok` と `x.flags.every(…)` の枝(`lo = width` に進む側)を通らない。実際には、段・マスの狭い幅(cap 1.5 では 3 列のマスで中身の幅 246px 前後)で spec の `width` の下限 320 を割り、`renderDeckFigure` / `drawAt` が失敗を返す。また狭めると単語の途中の改行などの指摘が出うる。
- なぜ問題か: これらの枝の向きを取り違える(失敗を「入る」とみなす)変更をしてもテストは通る。
- 直し方: 単体テストに 2 つ足す: (1) ある幅より狭いと `{ok: false}` を返す `draw` で、答えがその幅以上の最も狭い入る幅になること。(2) ある幅より狭いと `flags: ['x']` を返す `draw` で、同じく新しい指摘の無い幅になること。どちらも総当たりの答えと比べる今の形で書ける。

### n1 (Nit): ADR の「上限 1.5 の幅で入れば、そこで止める」が実装と合わない

- `docs/adr/0147-deck-figure-full-width.md:130`
- 実装は上限の幅を先に描かない。当て推量の幅を描いた後に二分して、上限の幅まで詰めていく(単体テストの cap 0.6 の例も 1 回では止まらない)。上限の幅は「探す範囲の下の端」で、そこが答えになりうるだけ。
- 直し方: 「上限 1.5 の幅より狭い幅は探さない(そこで入れば、それが答え)」に直す。

### n2 (Nit): 倍率を選び直した後の doc コメントが古い

- `lib/deck-layout.ts:335-337`(`columnScales`: 「ADR 0147 D7 widens … at these scales, so they are placed at them again」)、`lib/deck-render-figure.ts:238-240`(`widenColumnFigures`: 「each at the scale it is placed at (with `same` … the least of them)」)、`lib/pptx-deck-edge-core.ts:172-174`(`widenColumns` も同じ文)
- 今は `stretchColumns` が `columnScales` を `same: false` で呼び、段ごとに倍率を選び直してから `'same'` の最小にそろえる。
- 直し方: 3 つのコメントを「each at its own scale picked again up to `cap` (with `same`, then at the least any came to)」(`stretchColumns` の新しいコメントと同じ内容)に直す。

### n3 (Nit): `'same'` では、最小でない段の探索が捨てられる。エッジの作業量の見積もりは選び直しの分を数えない

- `lib/deck-layout.ts:882-887`、`lib/edge-deck-work.ts`(`figureReserve`)
- `'same'` では、すべての段で選び直しの探索(約 log2(W' − 下限) + 2 回)を描き、最小の段以外はその結果を捨てて `least` でもう 1 回描く。エッジで試すと、5 列の表 4 枚のデッキで作業量が 82,000 → 106,000(表 1 枚あたり約 6,000。予算 9,352,800 に比べて小さい)、2 段・3 マスの `'same'` で 57,000 → 60,000。表では問題にならないが、`figureReserve` はこの探索を見込まないので、重い図(フローチャートなど)が広げた後に低くなるデッキでは、予算に早く届いて簡単な描き方に落ちうる。
- 直し方(今は要らない): `'same'` では、段を倍率の小さい順に探し、それまでの最小を次の段の `cap` にすると、捨てる探索がほぼ無くなる。重い図の `'full'` デッキを `bench/edge-budget` で一度測っておく。

## 確かめていないこと

- ADR の例の「前」の値(倍率 0.4855・高さ 392.4px、0.4139・334.6px)は追補の前の `'full'` の値と読めるが、main で描き直しては確かめていない(`'fill'` の値は 0.4853・0.4137)。
- HTML のデッキ・`site` の dark の地の矩形(issue #767 の 3)は `insetPage` のコードを読んだだけで、描いて確かめていない(PR #770 の round 1 で serve は確かめ済み)。
