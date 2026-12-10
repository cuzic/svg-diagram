# PR #546 レビュー(round 4)

対象: `feat/palette-u2a` @ d031c336。8e3eaca3 からの差分は 4 コミット。

- 021eb877: round 3 のレビューを `docs/reviews/pr546-round3.md` に置いた
- 34daf98c: m1・n1・n2 のテスト
- 17c1866f: main 88a92b00 の取り込み
- d031c336: 超過した上限を実測 + 300 にした

## 結論

round 3 の m1・n1・n2・n3 はすべて直っている。上限を上げたのは、この PR で超えた所だけで、値はすべて実測 + 300。新しい Blocker や Major は無い。

## round 3 の指摘

確認には、d031c336 の上で変異を 1 つずつ入れ、`brand-palette.test.ts` と `brand-palette-render.test.ts`(70 件)を流した。

| 変異 | 落ちたテスト |
|---|---|
| m1: `selective-chart.ts` で常に `'light'` | `dark heatmap #000066 … 0.55`(DSL)、`selective dark heatmap #000066 …`(`renderBands`) |
| m1: 常に `'dark'` | `light heatmap #99ffcc … 0.5` |
| m1: `core.ts:278` で `PublicEnv` に `appearance` を渡さない | 上の `#000066` の 2 件 |
| n1: 両方が候補のとき、比を切り捨てた色で測る | `shade ink compares WCAG ratios on the rounded fill …` |
| n1: 候補が無く差が同じとき `text` | `shade ink falls back to bg when both inks fall short …` |
| round 3 で落ちた変異(丸める前だけ、丸めた後だけ、PPTX で計算し直す、比が同じとき `text`) | 今も落ちる |

- **m1**: 解消。`#000066` の例は `base: '#ffffff'` で描かれ、`on.ink` が `text` であることと、2 つの検査が空であることを確かめている。round 3 の `#33bb00` の選択描画の例は、`#000066` に置き換えられた。丸める前だけで測る変異は、今もほかの 3 件で落ちる。
- **n1**: 解消。
- **n2**: 解消。`#d6eeea` は `generatePalette({main: '#0f766e'}).light.soft` で、組み込みの青の `soft`(`#dce9f7`)とは違う。配色が効かなければ落ちる。
- **n3**: 解消。PR 本文の表は main 88a92b00 を基点にした。

## 上限の変更

計測には、`check-package-bundles.ts` の写しを使った。サイズの判定だけを記録に置き換え、3 つの版をそれぞれ 464 件または 462 件計測した。

- 17c1866f(上限を上げる前)
- d031c336(上げた後)
- main 88a92b00

**結果**

- main は 462 件すべてが上限内で、`./browser` の `pnpm bundle-size` も上限内(1,139,866)。
- 17c1866f では 227 件が上限を超える。d031c336 で上限が変わったのも、計測した範囲でちょうどこの 227 件。超えていない所の上限は変わっていない。上げた後の超過は 0 件。
- 17c1866f と d031c336 で、バンドルの大きさは全件同じ(上限の数字しか変えていない)。
- 新しい上限は、ブラウザ用の 221 件ですべて「17c1866f の実測 + 300」と一致した。`pnpm bundle-size` の `./browser` も 1,145,660 + 300 = 1,145,960。
- Node の 6 件(`./render`、`./markdown`、`./remark` の esbuild と Vite)は、手元の実測 + 322 または + 344 になった。round 3 と同じく、Node のバンドルは環境で 22 または 44 バイト変わる。PR 本文の実測は手元より 22 または 44 バイト大きく、その + 300 になっている。CI(run 48502601836、d031c336)は 5 つのジョブすべてが通った。
- PR 本文の表の 227 行(`pnpm bundle-size` の行を除く)を、手元の計測と突き合わせた。ブラウザ用の行は、main の列・実測・元の上限・新しい上限がすべて一致した。違うのは Node の 6 行だけで、差は上の 22 または 44 バイト。U2a の列は round 3 で確かめた。

**226 → 228 の差**

- **+1**: round 3 の 226 件は、パッケージ検査の数で、`pnpm bundle-size` の `./browser` は数えていなかった(round 3 でも別に計測した)。PR の 228 は「パッケージ検査 227 件 + `pnpm bundle-size`」。
- **+1**: 新しく超えたのは `esbuild: ./pptx/deck/edge` の 1 件。上限は 1,488,000 で据え置き。round 3 の head では 1,481,615 で、上限内だった。今回取り込んだ main では 1,482,864(+1,249、#571 の board の経路)で、まだ上限内。合わせると 1,488,742 で 742 超える。main だけでは超えず、この PR の分を足すと超えるので、この PR の超過として上げるのは正しい。
- round 3 で超えていた 226 件は、今回もすべて超えていた。

## 新しい問題

無い。確かめたことは次のとおり。

- **main の取り込み**(読んだ・実行): `lib/` で main に対するこの PR の差分は、round 3(790ba818 → 8e3eaca3)と行単位で同じ。`lib/` の衝突は無く、衝突は `check-package-bundles.ts` の 3 つの入口(`./spec`、`./spec/edge`、`./pptx/edge`)の上限だけ。そこでは、main の ADR 0092 U1 の上限(のちに今回の値へ上げた)と、この PR の `alsoInclude: ['brand-palette.js']` の両方が残っている。
- **配色の無い図**(実行): main 88a92b00 と d031c336 で、examples の SVG と PPTX のハッシュ、選択描画のヒートマップ + `pyramid`(明・暗)の SVG とスライドの XML が、213 件すべて一致した。
- **総当たり**(実行): 696,320 組を d031c336 でやり直し、候補なし 0、選択の誤り 0。
- **テスト**(実行): `tsc -p .` が通り、パレットの 2 ファイルと `package.test.ts` は 80 件すべて通った。

converged: yes (Blocker 0 / Major 0 / Minor 0 / nit 0)
