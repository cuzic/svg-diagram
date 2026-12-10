# PR #571 レビュー round 2(f0b143ae、694fea67 からの差分)

- 対象: a85383e7(round 1 の記録)、3c08c2ba(PPTX の接続、英語の診断文、共通の検査の整理、試験)、f0b143ae(上限の更新)。merge-base は変わらず d55fb852。
- 作業場所: `scratchpad/review-571`(f0b143ae に切り替えた)、`scratchpad/review-571-base`(d55fb852)、変異用の `scratchpad/r571-mut`。台本は `scratchpad/r571-adv/`(`pptx2.ts` を追加)。

## 結論

依頼の 4 点は、どれも正しく入っている。

- PPTX: `board` の `loop-*` だけが接続を外した。妥当な OOXML のままで、普通の矢印と `via` の出力は変わらない。
- 英語の診断文: D2 の直し方を `board` の言葉で保っている。
- 新しい試験: 意味があり、変異で落ちる。
- 上限: 表の 15 件の新しい上限は、すべて「実測 + 300」と一致する。超過しなかった入口(Vite の bracket、esbuild の branch、Row loop-back)は上げていない。
- golden: 差分 0(CI と手元の両方)。

指摘は nit が 1 つだけ。

## 確かめたこと

### PPTX

- `lib/pptx/slide-core.ts` の `connectXml` は、`c.boardLink?.loop` のとき両端を `glueOf` に渡さない。`via` の端の扱いは `c.fromVia || loop` の形で残り、変わっていない。
- `r571-adv/pptx2.ts` で 3 つの図を `renderPptxEdge` で書き出し、`xmlProblems` で調べた。どれも `issues: []`、絵は 0 枚、`xmlProblems` も空。
  - `loop-under` c→a(ラベル付き)と普通の a→d: ループは `<p:cNvCxnSpPr/>` で、`stCxn` / `endCxn` が無い。`CT_NonVisualConnectorProperties` の子はどれも省略できるので、妥当。a→d は `<a:stCxn id="3" idx="2"/><a:endCxn id="9" idx="0"/>` のままで、round 1 の出力と同じ。
  - ループの無い board(straight と elbow): 両端とも接続したまま(`idx` 3→1、2→1)。
  - `via: 'from'` の x→e と、`loop-side` e→f: `via` の矢印は、前と同じく `endCxn` だけ。ループは接続しない。
- CI の `ooxml-xsd` ジョブも、f0b143ae で通っている。
- PPTX の golden(`node test/helpers/pptx/golden.ts examples/*.ts`): 208 件のうち、変わったのは `icons` の 1 件だけ。merge-base の d55fb852 でも同じ 1 件が変わるので、この PR とは関係ない(手元のフォントの違い)。`examples/` には `board` のループが無い。
- README と ADR(オーナーの決定 5、「確かめていないこと」から PPTX の項を外した)が、接続しない理由と、箱を動かしても追従しない制約を書いている。

### 英語の診断文と D2 の直し方

| 場面 | 文(抜粋) | D2 との対応 |
|---|---|---|
| `via` との併用 | `.via`: `does not go with loop-side: omit via` | 断り、場所は `via` |
| 側が合わない | `.fromSide` / `.toSide`: `does not fit loop-side: set both ends to the same left or right side` | 両端を同じ側にする |
| 置き場所が合わない | `… needs direct siblings in …: use loop-side with both ends on right` / `use loop-under and omit fromSide and toSide` / `set both ends to left`(すでに `loop-side` のとき。round 1 の n2) / `omit fromSide, toSide and route` | 条件に合うものだけを勧め、どれも合わなければ普通の矢印 |
| 半端な重なり、1 本に見える | `…: set both ends to the opposite side (left), remove a link, or rearrange the nodes` | 反対側(条件に合うとき)、減らす、並べ替える |
| 隣の列、次の行、間の高い箱 | `widen gap` / `widen rowGap` / `set both ends to the opposite side (left) or rearrange the nodes` | D2 の 3 つの場合 |
| 図の外 | `add an empty column (.) at the loop side of areas` | `areas` の端に空の列 |
| 平行区間 | `…change gap or rowGap to move the bends, set links[1].route to straight, or remove a link` | 曲がり角をずらす、straight、減らす |
| ラベル | `links[0] crosses the loop label: shorten or omit the label, or put it in the box's body` | 短くする、消す、`body` に書く |

`dip` と `row([box…])` は、どこにも出てこない。DSL の `connect()` の文(`checkLoopSide` と `loopUnderHints`)は変わっていない。round 1 で指摘した、既存の英語の文との不揃いと、`bottomにして` の空白は消えた。

### 共通の検査の整理

`checkConnectionGeometry` は、board のループを 1 度の `filter` で外してから `checkConnects` と `checkLoopSide` に渡す。swimlane の帰り道のラベルの検査は、`allConnects` を引数で受けるので、外したループの線も今までどおり見る。round 1 の X2 より厳密に、元の挙動を保っている。`loopUnderHints` は、絞った一覧で `edgePairs` を計算する。外れるのは「どちらかが board のループ」の組だけで、元の `continue` と同じ結果になる。

### 新しい試験

- `spec-board-loops.test.ts` は 19 件すべて通る。関連の試験(`spec-board`、`pptx*`、`connect*`、`pure-exports`、`side-effects`)も、246 件のうち 242 件が成功、4 件はもとから skip。
- round 1 の m2 の試験: ラベル付きの入れ子(`loop-under` は通り、`loop-side` は `links[1].label` の誤り)と、`loop-side` の半端な重なりと食い違い(`links[1].route` で、文の末尾が反対側 `left` の案内)。
- PPTX の試験(`loop-under` と `loop-side`): `previewSvg` で、変換を戻した端の位置が 0.25 / 0.75 になることを確かめる。さらに、ループに `stCxn` / `endCxn` が無いことと、普通の矢印が期待どおりの `idx` で接続することも確かめる。
- 手元の変異(`r571-mut`。変異の前は 19 件成功、失敗 0):
  - `from` 側だけを接続に戻す: 2 件落ちる。`to` 側だけでも 2 件落ちる。
  - `oppositeFix` を空にする: 1 件落ちる。
  - n2 の文言を元に戻す: 1 件落ちる。
- 文の確かめ方は、round 1 の n5 のような緩い正規表現をやめ、末尾まで(`$`)見るようになった。

### 上限の表

- 差分の 15 か所は、PR の表の 15 件と一致する(board の esbuild / Vite、steps の esbuild / Vite、swimlane の Vite、`./spec`、`./spec/edge`、`./pptx/edge`、`./pptx/deck/edge`、Composer Versus、Selected steps spec、Connect、callout の esbuild / Vite、branch の Vite)。どれも、新しい上限は表の実測に 300 を足した値。コメントには、どの行にも `ADR 0092 U1 (measured …, owner approved 2026-12-10)` がある。
- 上げていないもの: bracket の `{esbuild: 122368, Vite: 156672}` と branch の esbuild 122368 は、元の値のまま。swimlane の esbuild(226816)と `./spec` 系の esbuild の上限も、元の値のまま。PR の表で「削減だけで収まった」とされた入口と一致する。
- callout / branch / bracket の上限を、3 つで共有する 1 つの値から、それぞれの値に分けた。分けた後も bracket は元の値のままで、緩めていない。
- 実測: f0b143ae で `tsc` から `dist/` を作り直し、`node scripts/check-package-bundles.ts` を手元で全件回した(`r571-adv/bundles-head.log`)。終了コードは 0。抜き取った 29 件の実測は、PR の表と 1 バイトも違わない(例: Vite の `./spec` は 1,667,822、Vite の `./pptx/deck/edge` は 1,879,937、esbuild の board の catalog は 182,137、esbuild の callout は 122,408、Vite の branch は 156,778)。上げなかった入口は、元の上限の内に収まっている。

  | 入口 | 実測 | 元の上限 |
  |---|---:|---:|
  | Vite の bracket | 156,662 | 156,672 |
  | esbuild の branch | 122,336 | 122,368 |
  | Vite の Row loop-back | 165,871 | 165,888 |
  | esbuild の swimlane | 226,496 | 226,816 |
  | esbuild の `./spec` | 1,312,816 | 1,326,000 |
  | esbuild の Connect | 121,656 | 121,856 |

  上げた 15 件は、どれも余裕が 300 バイトしかない。次に共通の connect の検査を足すと、ここを超えやすい(指摘ではない)。
- 手元の round 1 の計測(同じ方法、esbuild)とも食い違わない。上限の超過は X1〜X6 で減ったが、消えなかった。

### golden

- CI の `golden (examples/out)` は f0b143ae で通っている(test 1/3〜3/3 と `ooxml-xsd` も通過)。
- 手元の `check-diagram.ts --drift --rebuild`: 208 件のうち 207 件が最新。`icons` の 1 件は、merge-base でも同じく一致しないので、手元の環境のせい。この PR の差分は `examples/` に触れていない。

## 指摘

### Blocker / Major / Minor

なし。

### nit

**n1. 英語にする必要の無い試験で、`lang: 'en'` を足している**

`loop placement only recommends routes and sides that fit the areas` は `validateSpec({...input, lang: 'en'})` を呼ぶ。しかし、ループの診断文は `lang` によらず英語で、`lang` は結果を変えない。読む人に「英語の文は `lang: 'en'` のときだけ」と誤解させるので、`{...input, lang: 'en'}` を `input` に戻す。

converged: yes (Blocker 0 / Major 0 / Minor 0 / nit 1)
