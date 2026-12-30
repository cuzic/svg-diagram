# PR #771 review (Opus, round 2)

Blocker 0 / Major 0 / Minor 1 / Nit 2

対象: base `origin/main` … head `feat/deck-full-rescale` @ `b12ae566`(round 1 の後の直し: `7808c6dd`、`b12ae566`)

## 結論

マージしてよい。残っているのは、`deck-fill-width` を止める範囲と文書の書き方の食い違い(m1)と、小さい点 2 つだけ。

### round 1 の指摘の直り

| round 1 | 直り | 確かめたこと |
|---|---|---|
| M1 `'full'` で誤った `deck-fill-width` | 直った | `fillWidthWarning`(`lib/deck-render-figure.ts:186`。1 枚の図と、`render-deck.ts:155`・`deck-plan-node.ts:89` の段の図の両方がここを通る)とエッジの `fillWidth`(`lib/pptx-deck-edge-core.ts:122`。1 枚の図 162 行、段 229 行)の両方で、inset のある図には出さない。`'full'` でないデッキでは inset が 0 なので、今までどおり出る。テストは「`'full'` では出ない」と「幅を書いた表と書かない表が同じ倍率になる」に替わった |
| m1 `'same'` の 2 巡目の基準 | 直った(提案と違う形) | 2 巡目は `{...o.d, flags: f.flags}` から探すので、新しい指摘かどうかは元の図と比べる。落ちたときは選び直した図 `o.d` を残す(ADR に書いてある)。`again.miss ?? (again.d.value === o.d.value ? o.miss : null)` は、1 巡目で落ちて 2 巡目でも広げる幅が無いときだけ 1 巡目の miss を残し、2 巡目で広がれば miss を消す。正しい。ただし落ちる枝のテストは無い(n2) |
| m2 配置できない幅・新しい指摘のテスト | 直った | `stretchToRoom` の単体テストに `ok: false` と新しい指摘の 2 つが足され、1402 でなく 1500 を選ぶことを確かめる |
| n1 ADR の「上限の幅で止める」 | 直った | 「上限 1.5 の幅より狭い幅は探さない(そこで入れば、それが答え)」 |
| n2 古い doc コメント | 直った | `columnScales`・`widenColumnFigures`・`widenColumns` の 3 か所 |
| n3 作業量 | ADR に書いた | 追補の「作業量」の行 |

### 全体を改めて見たこと

- `stretch` の探索: 終わる(描く幅はいつも `lo < width < hi`)、採る図はいつも入る、下限 `ceil(box.w × best.h ÷ box.h) − 1` は「狭めると低くならない」図で正しい。cap ≤ k(既定)ではループに入らず 1 回だけ描く。'full' でないデッキでは `stretch` は呼ばれない(inset が 0)。
- `'same'`: `scaled` は `o.d.w`(inset を除いた幅)で求め、`columnScales` の `contentWidth` と同じ物差し。最小の段は描き直さず、ほかの段だけ `least` で幅いっぱいに組み直す。
- 4 つの出力: HTML のデッキ・serve・`pptx-deck`・`slides` は `renderDeckFigure` の `widened` と `widenColumnFigures`、エッジは `widenedPlan` と `widenColumns` を通り、どれも `cap` を渡す。エッジが簡単な描き方に落ちたとき(`work.simplified`)は広げず、`deck-fill-width` も出さない(前と同じ)。
- 部品の見本(`partCatalog` の全部)を 1 枚の図と 2 段の左の段に置き、`'fill'`(`pad: {x: 0}`)と `'full'` を比べた: 表以外の図も倍率が 1〜2% 上がる(例: 段の venn・cycle・concentric が 1.490 → 1.500。ADR 0085 D2 で大きく描いた文字の実効の大きさが 1% 未満越えるだけで、問題にならない)。下がる図は無い。
- `node --test test/deck-full-width.test.ts`: 20 件すべて通る(67 秒)。

## 指摘

### m1 (Minor): 広げられなかった図にも `deck-fill-width` を出さない。コメントと README の理由はその図には当てはまらず、デッキの `fit: 'full'` を受け継いだ図ではどちらの警告も出ない

- `lib/deck-render-figure.ts:184-186`、`lib/pptx-deck-edge-core.ts:121-122`、`README.md:95`(「広げた図には `deck-fill-width` を出さない」)
- 何が誤りか: 止める条件は「inset がある」(`'full'` で左右の余白を 0 にする図すべて)で、「広げて倍率を選び直した」ではない。コメントの理由(「幅を書いても書かなくても同じ倍率に着く」)が成り立つのは、広げて入った図だけ。広げると高さが空きに入らない・新しい指摘が出る・配置できない図(`deck-full-width` に落ちる図)は、書いた幅の倍率のまま置かれる。このとき、幅を外せば大きく描けることを言う `deck-fill-width`(広げる前の倍率どうしの比べ方)は main と同じで正しいのに、出なくなった。
  - スライドに `fit: 'full'` を書いたときは、代わりに `deck-full-width` が出る(ただし「幅を外せ」とは言わない)。
  - デッキの `fit: 'full'` を受け継いだときは `deck-full-width` も出ないので、何も出ない。main では `deck-fill-width` が出ていた。
  - README の 95 行は「広げた図には出さない」と書き、広げなかった図にも出さないことを言っていない。ADR の追補(250〜252 行)は「inset のある図には出さない」と正しく書くが、受け継いだときにどちらも出ないことは書いていない。
- なぜ問題か: 実害は小さい。部品の見本すべてを幅 320・940 で、表と高さが幅で変わる部品(treemap・venn・cycle・concentric・geoMap・calendar)の組み合わせを幅 320〜940 で試したが、「`'fill'` で `deck-fill-width` が出て、`'full'` で広げられない」図は見つからなかった(広げられない図は、書いた幅がすでに最も大きく描ける幅だった)。それでも、コメントと README の理由が実装と合わず、後でこの枝を読む人を誤らせる。
- 直し方(どちらか):
  1. (最小)文書だけ直す。`lib/deck-render-figure.ts:185` と `lib/pptx-deck-edge-core.ts:121` のコメントを「a 'full' figure (inset) is not told: once widened its scale is picked again to the same with its width or without it; one that could not be widened is told by deck-full-width where the slide says 'full' (shortcut: a deck-level 'full' figure kept as it was gets neither; tell it from the miss if one turns up)」のようにし、README 95 行の「広げた図には」を「`fit: "full"` の図には(広げられなかった図にも)」に、ADR 252 行に「デッキの `fit` から受け継いだときは、どちらの警告も出ない」を足す。
  2. 実装で直す。`stretchToRoom` の miss があった図だけ `deck-fill-width` を比べる: `renderDeckFigure` では `widened` が `miss` も返すようにし、`fillWidthWarning` を `widened` の後に `!bare || wide.miss` のときだけ呼ぶ(`fillWidthWarning` の `if (inset) return undefined` は消す)。エッジは `widenedPlan` の miss で `fillWidth` を呼ぶか決める。段は `widenColumnFigures`・`widenColumns` が `miss` を返し、`said` をその後に求める。

### n1 (Nit): README の `deck-fill-width` の段落に `'full'` のことが無い

- `README.md:96`
- round 1 の M1 の直し方で挙げた「README の `deck-fill-width` の段落に『`'full'` の図には出さない』を足す」が入っていない(95 行の `fit: "full"` の段落にだけ書いた)。96 行だけ読んだ人は、`'full'` のスライドでも出ると読む。
- 直し方: 96 行の末尾に「`fit: "full"` の図には出さない(ADR 0147 追補 2026-12-29)」を足す。

### n2 (Nit): `'same'` の 2 巡目で落ちる枝のテストが無い

- `lib/deck-layout.ts:895-896`、`test/deck-full-width.test.ts` の `stretchColumns, amendment 2026-12-29` のテスト
- 足されたテストの 3 つ目は「2 巡目に出る指摘が元の図にあったので落ちない」場合だけで、2 巡目が落ちる(配置できない・新しい指摘)場合と、1 巡目で落ちた段が 2 巡目で広がる場合(`o.miss` が消える)を通らない。`again.miss ?? (again.d.value === o.d.value ? o.miss : null)` は読むと正しいが、取り違えてもテストが通る。
- 直し方: 同じテストに 2 つ足す。(1) 列 1 の `draw` が `least` の幅(508)だけ `{ok: false}` を返す: 列 1 は選び直した図(`'c1 at …'` の 1 巡目の値)のまま `miss: {why: 'place'}`。(2) 列 0 が 1 巡目で高さで落ちる(`from[0]` を、k で広げると高さが入らない図にする)が、より小さい `least` では入る: `miss: null` になる。

## 確かめていないこと

- serve・HTML のデッキで dark の地の矩形を描いて見ること(issue #767 の 3。ADR の文が `lib/present/slide-svg.ts` の `insetPage` のとおりかはコードを読んだだけ)。
- `.ts` の図(`diagram({width})`)が `'full'` で広げられないときの `deck-fill-width` の振る舞い(m1 と同じ理屈と読んだが、描いて試していない)。
