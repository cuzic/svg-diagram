# PR #771 review (Opus, round 3)

Blocker 0 / Major 0 / Minor 1 / Nit 1

対象: base `origin/main` … head `feat/deck-full-rescale` @ `7b060472`(round 2 の後の直し: `7b060472`)

## 結論

マージしてよい。残っているのは、探索の前提「狭めると低くならない」が当たらない図で最も大きな k を取り逃すこと(m1)と、skill の文書の小さい抜け(n1)だけ。

### round 2 の指摘の直り

| round 2 | 直り | 確かめたこと |
|---|---|---|
| m1 広げられなかった図にも `deck-fill-width` を出さない | 直った(文書で) | `lib/deck-render-figure.ts:185-188`・`lib/pptx-deck-edge-core.ts:121-124` のコメントが「広げられなかった図にも出さない」「デッキの `fit` から受け継いだときはどちらも出ない」を `shortcut:` で書く。README 95 行と ADR 追補(`deck-fill-width` の項)も同じことを書き、コードと合う(`if (inset) return undefined` と `if (work?.simplified \|\| inset) return`) |
| n1 README の `deck-fill-width` の段落 | 直った | README 96 行の末尾に「`fit: "full"` の図にも出さない(ADR 0147 追補 2026-12-29)」 |
| n2 `'same'` の 2 巡目で落ちる枝のテスト | 直った | `test/deck-full-width.test.ts` の `stretchColumns, amendment 2026-12-29` に、1 巡目で配置できず 2 巡目で広がる(`miss: null`)場合と、2 巡目でも配置できない(`as found`、`miss: place`)場合が足された。手で追って期待どおり(389 は floor(572 / 1.5) + 8、508 は floor(572 / 1.144) + 8) |

### 全体を改めて見たこと

- `stretch`(`lib/deck-layout.ts:853-876`): 3. を通った後だけ探す。`cap ≤ k`(既定、`'same'` の 2 巡目)では `lo = target − 1` でループに入らない。探る幅はいつも `lo < width < hi` で、終わる。採る図はいつも入る。`'full'` でないデッキでは呼ばれない(inset 0、`widened`・`widenedPlan` の入口)。
- `stretchColumns`: 1 巡目は `same: false` の `columnScales` で段ごとに選び直し、`'same'` では `scaled`(inset を除いた幅で、`columnScales` と同じ物差し)の最小にそろえる。最小の段は描き直さない。組む幅を選べない段(inset 0)も `least` に入る。`Math.min()` が空なら `Infinity` で何もしない。
- 4 つの出力: Node の 1 枚の図(`widened`、`opts.fill.cap`)、段(`widenColumnFigures`。`deck-plan-node.ts:91,103`・`render-deck.ts:126,157` はどれも `maxScale(fit)`)、エッジ(`widenedPlan` の `cap`、`widenColumns` の `maxScale(fit)`)がどれも上限を渡す。エッジで予算に届いたときは `LayoutBudgetReached` で今どおり簡単な描き方に落ちる。
- spec の `width` は 320 以上なので、狭い段では上限の幅が 320 未満になり、その幅は配置できない(`ok: false`)として広い側を探す。正しく扱われる。
- 追補の例の数字をエッジで描き直した: 1 枚の図 0.4853 → 0.6425、段 0.4137 → 0.5144、1 行の表の段 1.4896 → 1.5(ADR の 0.4855・0.4139 は `pad: {x: 0}` の有無の差で、問題ない)。
- ADR 追補の 2.(dark の地の矩形)は `lib/present/slide-svg.ts` の `insetPage` のとおり(最初の、viewBox と同じ幅の `<rect x="0" y="0" …>` を inset ずつ縮める)。
- `node --test test/deck-full-width.test.ts`: 20 件すべて通る(62 秒)。

## 指摘

### m1 (Minor): 「狭めると低くならない」は表のための前提で、venn・treemap などを含む図では成り立たず、最も大きな k より小さい倍率で止まる

- `lib/deck-layout.ts:863-864`、`docs/adr/0147-deck-figure-full-width.md:131`(と追補 244 行「最も大きな k に収まり」)
- 何が誤りか: 探索は `lo = max(lo, ceil(box.w × best.h ÷ box.h) − 1)` で、今の最良の図の高さで入る幅より狭い幅を「入らない」と決めて捨てる。これは「狭めると図が低くならない」ときだけ正しい。`'full'` は表に限らずすべての図に効くが、幅 320〜940 で描いて高さを測ると、venn・cycle・treemap・pert・geoMap・calendar・concentric は**広げると高くなる**(例: venn の見本 320 → 940 で 244 → 480)。表とこれらを 1 つの図に並べると、高さは幅に対して上下する。
  - 再現(scratch、`renderSpec` に `pad: {x: 0}` で描く関数を `stretchToRoom` に渡した): 6 行の表(長い文)+ venn の見本、空き 360 × 560(段やマスの大きさ)、幅を書いた図(`width: 396`、k 0.4947)。`stretchToRoom` は 610(中身 602、k 0.598)を返すが、584(中身 576、k 0.625、高さ 541 ≤ 560)も入り、584〜740 の「幅に合わせた高さ」は幅とともに単調に下がる(入る/入らないの境は 1 つ)。下限の行を除いた素直な二分は 584 を返す。取り逃しは、同じ形の図で空きを変えて試すと最大 4.5% 程度。
- なぜ問題か: オーナーの決定(追補 244 行)は「幅と高さの両方に入る最も大きな k に収まる」。表だけの図では成り立つが、ADR 131 行はこの前提を図一般のこととして書いており、実装も表以外で黙って小さい k に止まる。線は空きの端にそろい、入らない図を選ぶことはないので、害は文字が数 % 小さいことだけ。
- 直し方(どちらか):
  1. (実装、2〜3 行)下限を `lo` に入れず、最初に試す幅の当てにだけ使う。当ての幅 g が入ったら g − 1 も描き、入らなければ g で止める(前提を「幅に合わせた高さ(高さ × 空きの幅 ÷ 幅)は広げると増えない」に弱められる。部品の見本を幅 320〜940 で測った範囲では、どれもこれを満たした)。入れば `hi = g − 1` として、`lo` は元のまま二分を続ける。当ての幅 g が入らなければ、弱い前提でも g より狭い幅は入らないので `lo = g` でよい。描く回数は表で 1 回増えるだけ。テストに「狭めると低くなる図」(例: `h = 0.5 × w + 100` のような `draw`)で総当たりと一致することを足す。
  2. (文書だけ)ADR 131 行を「表のように狭めると低くならない図では … 。venn・treemap など広げると高くなる部品を含む図では、最も大きな k より数 % 小さい倍率で止まることがある」とし、`lib/deck-layout.ts:863` のコメントに `shortcut: assumes a layout does not get lower as it narrows (tables); a figure with venn, treemap and the like may stop a few % short of the largest k, bound only the first guess if that matters` を付ける。

### n1 (Nit): skill の文書に「`fit: "full"` の図には `deck-fill-width` を出さない」が無い

- `skills/svg-diagram/SKILL.md:65`、`skills/svg-diagram/references/slides.md:64`
- 何が誤りか: SKILL.md 65 行は「幅を書くと、その幅に固定される(マスを埋めていなければ警告 `deck-fill-width` が …)」と書き、その後に `fit: "full"` を勧める。slides.md 64 行の `fit: "full"` の段落は、幅を書いた表にも効くことは書くが、`deck-fill-width` が出なくなることを書かない。README(95・96 行)と ADR 追補は書いている。
- なぜ問題か: skill を読んで作るエージェントは、`fit: "full"` で幅を書いた表に `deck-fill-width` が出ると思い、出ないことを不具合と読むか、幅を外す直しを探す。
- 直し方: slides.md 64 行の「幅を書いた表(`"width": 940` など)にも効く」の後に「(`deck-fill-width` は出ない。広げた後に倍率を選び直すので、幅を外しても文字は大きくならない)」を足す。SKILL.md は変えなくてよい(slides.md を指している)。

## 確かめていないこと

- m1 の取り逃しを、デッキの描く関数(ADR 0085 のラベルを大きくした図、`.ts` の図)で再現すること。scratch は `renderSpec` で同じ幅を描く関数を使った。
- serve・HTML のデッキで dark の地の矩形を描いて目で見ること(コードとテストの `a dark table` を読んだだけ)。
