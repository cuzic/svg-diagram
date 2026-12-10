# PR #571 レビュー round 1(ADR 0092 U1 / D2: `board` の `loop-under` / `loop-side`)

- 対象: `feat/board-loop-routes` 694fea67(merge-base d55fb852)。仕様は ADR 0092 の D2・D5 と Issue #569。
- 作業場所: `scratchpad/review-571`(PR の head)、`scratchpad/review-571-base`(merge-base)、`scratchpad/r571-exp`(サイズを減らす試行)。試験の台本は `scratchpad/r571-adv/`、サイズの計測は `scratchpad/r571-size.mjs`・`r571-vite.mjs`・`r571-diff.mjs`。
- 実行した試験: `node --test test/spec-board-loops.test.ts`(15 件成功)。`test/spec-board.test.ts`・`pptx-groups`・`pure-exports`・`side-effects`(40 件成功)。X2 の変更を当てた状態の `spec-board-loops`・`spec-board`・`connect*`(120 件成功)。golden は CI の結果(差分 0)を信じ、手元では回していない。

## 結論

D2 は仕様どおりに実装されている。側の既定と誤り、`areas` から決める置き場所、勧める `route` や側を「条件に合うときだけ」出すこと、段(`32 + 28 × 段`、短い範囲から、同じ長さなら書いた順)、半端な重なり、端の 0.25 / 0.75、`arrow` から決める「1 本に見える」誤り、6px 未満・8px 以上の平行区間、ラベルを通る線、`board` の言葉で書いた直し方。どれも、コードを読み、手で作った図で確かめた。Blocker と Major は無い。

残る指摘は 2 つの Minor。1 つ目は、誤りの文が日本語で、同じ `check()` の既存の文(英語)とそろっていないこと。これはバンドルの増加の最大の要因でもある。2 つ目は、D5 の「5 つの関係」のうち、ラベル付きの入れ子の試験が無いこと。上限の超過と PPTX の接続は、オーナーが決める事項として事実だけ書く。

## 正しさ

### Blocker

なし。

### Major

なし。

### Minor

**m1. ループの誤りの文だけが日本語で、同じ関数の既存の文(英語)とそろっていない。これがサイズの増加の最大の要因でもある**

- 根拠: `lib/spec-parts/board-definition.ts` の `checkLinks` の既存の文は英語(`is the same link as links[0]: keep one`、`is needed: … Write fromSide and toSide`、via の文)。新しい `planLoop` と `checkLoopPair` の文(`${route} と via は併用できません…` など 11 か所)と、`lib/verify-board-links.ts` の 14 か所は日本語。同じ link に 2 つの誤りがあると、1 つの応答に英語と日本語が混ざる(手元の例: 同じループを 2 回書くと英語、側が合わないと日本語)。spec には `lang: 'en'` もある(`lib/spec-kit.ts` の `en` / `LEGEND_EN`)。ADR 0082 の round 2 は「spec の issue の文は英語」と書いている。
- サイズ: esbuild の既定(`charset: ascii`)は、日本語の 1 文字を `\uXXXX` の 6 バイトにする。minify 後の文字列のうち、日本語の部分は `verify-board-links` で 1,648 バイト、`board-definition` の追加分で約 2.0〜2.3KB。英語に書き換えると、`Spec catalog: board`、`./spec`、`./pptx/edge` がそれぞれ **2,393 バイト**減った(下の表の X1)。
- 直し方: 既存の英語の形(`is …: <直し方>`)で書き換える。直し方の中身(`areas` の端に空の列、`gap`、`rowGap`、反対側、並べ替え、ラベルを短くする)と、`dip` や `row([box…])` を勧めないことは、そのまま残す。試した書き換えは `scratchpad/r571-exp` の `git diff` にある(例: `does not go with loop-under: drop via`、`line crosses "B": widen rowGap`、`runs beside links[1] and reads as one line: …`)。試験の正規表現(`/平行/`、`/矢じり/` など)も合わせて変える。日本語のまま残すなら、残す理由を ADR に書く。

**m2. D5 の「上の表の 5 つの関係」のうち、1 行目の「入れ子(ラベルあり)」の試験が無い。半端な重なりと矢じりの食い違いも、`loop-under` の試験しか無い**

- 根拠: `nested loops take lanes…` の入れ子(a→d、b→c)にはラベルが無い。表の 1 行目は「ラベルあり」で、`loop-side` では外側の線が内側のラベルを通る(M4)ことが要点になっている。ラベル付きの入れ子は、別のループの chip の試験(`a line through a chip belonging to a different loop…`)が一部を見るだけ。`partial overlap and mismatched arrowheads…` も `['a b c d']` の `loop-under` だけを使っている。
- 手元で確かめたこと: `['a .','b .','c .','d .']` で、ラベル付きの `loop-side` a→d と b→c を書くと、`parts[0].links[1].label` に「links[0] の線が…ラベルを通ります」が出る(`left` でも同じ)。`['a b c d']` の、ラベル付きの `loop-under` の入れ子は通る。`loop-side` の半端な重なり(a→c、b→d)と食い違い(a→c、c→b)も、`links[1].route` の誤りになり、直し方に `left` が入る。実装は正しく、足りないのは試験だけ。
- 直し方: この 4 つを試験に足す。ラベル付きの入れ子は、`loop-under` が通ることと、`loop-side` の誤りの場所が `links[1].label` になることを確かめる。半端な重なりと食い違いは、`loop-side` でも誤りになり、直し方に反対の側が入ることを確かめる。

### nit

**n1. `sharedLoopLeg` の矢じりの条件は、どの入力でも結果を変えない**
`headAt(a.link.arrow, s) === headAt(b.link.arrow, t)` を `true` に変えても、15 件すべてが通った(手元の変異)。矢じりが食い違う 2 本は、spec の検査(`checkLoopPair`)が先に断るので、描画の検査には届かない。この条件は消すか、spec の検査が前提であることをコメントに書く(消すと 41 バイト減る。X3)。

**n2. `route を loop-side にして両端を left にしてください` は、すでに `loop-side` を書いた人にも出る**
`['a .','b b']` の `loop-side` a→b(既定は右)で確かめた。`alternate` が反対の側のときは、`両端を left にしてください` だけにする。

**n3. `loop-under の両端は bottomにしてください` の、`bottom` と `に` の間に空白が無い**
`' bottom'` の後に空白が無いため。m1 で英語にするなら、そのときに消える。

**n4. `import` がファイル先頭の説明コメントより上にある**
`lib/spec-parts/board-definition.ts` の 1 行目(`import {checkBoardLinks}…`)と、`lib/types/containers.ts` の 1 行目(`import type {BoardLink}`)。説明コメントの下の、ほかの import と並べる。

**n5. 試験の正規表現 `/反対側|left/` が緩い**
`loop room errors use board fields…` の最後の行。`left` はほぼどの文にも入るので、「反対の側か並べ替えを勧める」ことを確かめられない。`/反対側 \(left\).*並べ替/` のように、両方を見る。

**(参考、指摘にしない)検査の関数を、band のデータに入れている**
`boardLink.verify` は band のデータに入った関数なので、JSON にすると消える。そのとき `boardLink.loop` は残るため、DSL の検査(`checkConnects` と `checkLoopSide` が飛ばす)も board の検査も、どちらも走らない。今の lib には、レイアウトした図を JSON にしてから検査する経路は無い(`postMessage` は `present/render-thread.ts` の描き終えた deck だけ)。将来その経路を作るときに気を付ける。

## D5 の U1 の受け入れ試験と、それが確かめていること

| D5 の項目 | 試験 | 判定 |
|---|---|---|
| 縦 1 列の `loop-under`(誤り) | `loop placement only recommends…` の `['a','b']` | 確かめている。場所は `links[0].route`、文は `loop-side` を勧める |
| `['a b .']` の `loop-side`(誤り) | 同上 | 確かめている。`loop-under` を勧める |
| 表の 5 つの関係 | `nested loops take lanes…`、`partial overlap…` | 一部だけ。入れ子・同じ箱に着く・横に続く 2 本は、段の深さ(60/32、32/32)と、誤りが無いことを見ている。半端な重なりと「1 本に見える」は `links[1].route` を見ている。ラベル付きの入れ子と、`loop-side` の誤りは無い(m2) |
| 別の行の 2 本(a→c、f→i) | `loops in different rows or columns…` | 確かめている。`loop-side` の版もあり、どれも深さ 32 |
| `loop-under` c→a と普通の a→d | `a loop and an ordinary link attach…` | 確かめている。誤りが無く、ループの端が 0.75、普通の矢印が 0.5 |
| 自分の線が通る長いラベル | `a loop label crossed by its own line…` | 確かめている。`links[0].label` の誤りと、chip なら通ること |
| round 4 の M9 の 3 つの図 | `the three M9 layouts…` | 3 つとも `links[0].route` の「平行」の誤りを見ている(M9 の元の図とは照合していない) |
| PPTX の端の位置 | 試験は無く、PR 本文と ADR に記録 | Issue の指示どおり、書いて止めている |

境界も確かめた。`rowGap` 24 では線の間隔が 6px ちょうどで、誤りにならない。20 では 5px で、誤りになる(`r571-adv/gap.ts`)。`the parallel check allows the six-pixel boundary…` は、名前どおり 6px の境界を見ている。長さの 7px と 8px は、`nearly parallel lines need…` が見ている。

## 手で作った図(`r571-adv/adv.ts`・`m4.ts`・`cap.ts`)

| 図 | 結果 | 判定 |
|---|---|---|
| 縦に積む group(真ん中の子だけ長い)の中の `loop-side` x→z | 通る | 問題なし |
| group の `areas` の中の `loop-under` x→z | 通る(線が枠の外に出るのは D2 が受け入れる) | 問題なし |
| group そのものを端にした `loop-under` g→b | 通る | 問題なし |
| `loop-side` の半端な重なりと、矢じりの食い違い | `links[1].route` の誤り。直し方に `left` が入る | 正しい(m2 で試験に足す) |
| `loop-under` a→c と c→a | 「1 本に見える」の誤り | 正しい(端の点と縦の線が同じになる) |
| `loop-under` a→c と、同じ a→c で `arrow: 'none'` | 「1 本に見える」の誤り | 正しい |
| `loop-under` a→c と a→d、矢じりは両方とも終わり | 通る | ADR どおり(共有する端の矢じりがどちらも無い) |
| `fromSide: 'right'` の `loop-under` | `links[0].fromSide` の誤り | 正しい |
| `['a .','b b']` の `loop-side`(右は合わず、左は合う) | `links[0].route` の誤りで、`left` を勧める | 正しい(文言は n2) |
| `['. a','. b','c c']` の `loop-side`(既定は右で、余地が無い) | 図からはみ出す誤り。直し方は「空の列を足す」 | ADR どおり |
| 1 つの spec に 2 つの board、それぞれにループ | 通る。`meta.part` で分かれる | 問題なし |
| 同じループを 2 回書く | `is the same link as links[0]` の誤り | 正しい |
| 見出し(caption)の行に食い込む `loop-under` | 誤りにならず、`render-check` の警告だけ | D2 の「受け入れること」どおり |
| `loop-under` と、その下で交わる普通の矢印 | 誤りにならず、`edge-crossings` の警告だけ | D2 どおり |

手元の変異(`spec-board-loops.test.ts` で落ちるか):

- `sharedLoopLeg` を常に `false` にする、自分の chip を許さない、図の外の検査を消す、2 本の向きを無視する: どれも落ちる。
- `sharedLoopLeg` の矢じりの条件を外す: 落ちない(n1)。
- `loopSpan` の `b < c` を `b <= c` にする: 落ちない。ただし `areas` では、下端の行が同じで列が重なる 2 つの箱は同じ升を占めるので、作れない。結果の変わらない変異で、試験の穴ではない。

## PPTX の接続(事実だけ)

`r571-adv/pptx.ts` で、440px の `['a b c','d . .']`(`gap` 40、`rowGap` 60)に、c→a の `loop-under` と普通の a→d を書いた。`renderPptxEdge` の結果(issues は空、native 4)。

- c→a: `<a:stCxn id="7" idx="2"/><a:endCxn id="3" idx="2"/>`。両端とも、箱(c は id 7、a は id 3)の接続点 2(下辺)に付く。形は `bentConnector3` で、`rot="5400000"`、`adj1 = 2400000`。保存された座標(`a:off`・`a:ext` を 90° 回したもの)では、線の両端が x = 98px(a の 0.75)と x = 342px(c の 0.25)にある。下へ 32px 出る形で、SVG と同じ。
- a→d: `<a:stCxn id="3" idx="2"/><a:endCxn id="9" idx="0"/>`、`straightConnector1`。x = 72px(685800 EMU、a の下辺の中央)にある。
- 接続点の番号は `lib/pptx/slide-core.ts` の `glueOf` から `siteIndex`(`lib/pptx/geom.ts`)に渡り、ラベル `a:bottom@0.75` の辺の名前だけで決まる(`SIDE_IDX`。上 0、左 1、下 2、右 3)。箱は `prstGeom` で、接続点は 4 辺の中央の 4 つだけ。0.25 / 0.75 の接続点は無い。
- 保存したファイルの中では、ずらした位置が残っている。両端が指す接続点は辺の中央(a では x = 72px)。このため、接続点を元に線を引き直すアプリケーションでは、c→a の a 側の端が a→d の始点(x = 72px)に重なる。Codex の報告(LibreOffice で約 32px 重なる)は、この XML と食い違わない。
- PowerPoint: 一般に PowerPoint は、開いたときは保存された座標で描き、つながった箱を動かしたり大きさを変えたりしたときに、接続点へ引き直す。この挙動に従うなら、開いた直後はずれた位置で見え、a か c を動かすと両端が下辺の中央へ移って、同じように重なる。この環境には PowerPoint も LibreOffice も無く、**実機では確かめていない**。リポジトリの中にも同じ見方がある。`slide-core.ts` の `connectXml` のコメントは、via の端を接続しない理由に「箱が動くとすぐに引き直される(LibreOffice では開いたときに)」と書いている。
- 選べる形(どれも決めない): (a) 今のまま。接続を残し、PowerPoint では箱を動かすまで正しく、LibreOffice では開いたときに重なる。(b) via の端と同じく `board` の `loop-*` の端は接続しない。見た目は保たれ、箱を動かしても追従しない。`connectXml` で `c.boardLink?.loop` を見るだけで済む。(c) 箱を `custGeom` にして、`cxnLst` に 0.25 / 0.75 の接続点を足す。OOXML では書けるが、すべての箱の XML が変わるので、範囲が大きい。

## サイズの分析

### 計測の方法

- base は merge-base の d55fb852、head は 694fea67。両方とも `tsc -p tsconfig.build.json` で `dist/` を作り、`scripts/check-package-bundles.ts` と同じ形の入口を esbuild で束ねた(`minify`、`metafile`、`platform: 'browser'`)。モジュールごとの `bytesInOutput` の差を見た(`r571-size.mjs`、`r571-diff.mjs`)。Vite は、同じ入口を vitepress の Vite の lib モードで束ねて、合計を測った(`r571-vite.mjs`)。
- 入口の元の spec は CI と少し違う(`./spec` は表 1 つ)。合計の値は CI と数十バイトずれるが、差の内訳は同じになる。

### 増えた分の内訳(esbuild、`Spec catalog: board` で +9,513 バイト)

| モジュール | 増えた量 | 中身 |
|---|---:|---|
| `spec-parts/board-definition.js` | +4,871 | 日本語の誤りの文が約 2.0〜2.3KB(`\uXXXX` で 1 文字 6 バイト)。schema とカタログの説明文が +307(`route` の値と説明、`fromSide` の説明、`board` の説明。ADR の spike の +97 は `route` の値と短い説明だけ)。残りの約 1.9KB が論理で、`planLoop`(側、置き場所、勧めるもの、`between` で約 1KB)、`checkLoopPair`、`groupLoops`(段)、`build` の端の計算と `boardLink` |
| `verify-board-links.js`(新規) | +3,944 | 日本語の文が 1,648。論理は約 2.3KB(`checkLoopRoom` 約 420、`overlapFix` 約 500、ラベルの検査 約 270、`parallel` 約 200、`throughRect` 約 140、`sharedLoopLeg` 約 130、`checkBoardLinks` の残り) |
| `board-link.js`(新規) | +397 | `loopSpan`、`headAt`、`otherSide` |
| `verify-base.js` | +95 | 今まで束ねられなかった `outsideBox` / `outsideX` が入るようになった |
| `verify-connect-geometry.js` | +130 | `checkConnects` と `checkLoopSide` で board のループを飛ばす判定と、`boardLink.verify` を探して呼ぶ所 |
| `verify-connect-crossings.js` | +76 | `loopUnderHints` で board のループを飛ばす判定が 2 か所 |

`./spec` と `./pptx/edge` の増え方(+9,418 / +9,408)も、同じモジュールで説明できる(`./pptx/edge` には、関係の無いモジュールで ±12 バイトの揺れがある)。

### 関係の無いバンドル(steps、callout、branch、connect、swimlane など)が増える理由

増えるのは `verify-connect-geometry.js`(+130)と `verify-connect-crossings.js`(+76)の 206 バイトだけ(esbuild)。どちらも `connect()` を含むバンドルすべてに入る共通の検査で、`boardLink?.loop` を飛ばす判定と、board の検査を呼ぶ所がここにある。`board-link.ts` からの import は型だけなので、検査の本体(`verify-board-links.ts`)は、board の builder が `meta.verify` に入れたときにだけ束ねられる。この「注入」の作りは効いていて、board 以外には 4KB の検査が入っていない。Vite では、steps と callout がどちらも +528 になる。Vite の ES の lib モードは空白を詰めないので、同じ 206 バイトの変更が大きく出る。

### 減らす案と、試した結果

`scratchpad/r571-exp` で順に当て、そのつど `tsc` で作り直して測った。挙動を変えないことは、X2 は試験で確かめた(上記の 120 件)。X1・X3・X6 は文と説明だけの変更。

| モジュールまたは原因 | 増えた量(esbuild) | 減らす案 | 測った減り |
|---|---:|---|---|
| 日本語の誤りの文(`board-definition` と `verify-board-links`) | 約 3.7〜3.9KB | X1: 既存の `check()` に合わせた短い英語にする(m1)。直し方の中身は同じ | board / `./spec` / `./pptx/edge`: **−2,393**。Vite の board: **−878**(Vite は UTF-8 のまま出すので、減りが小さい) |
| 共通の検査の飛ばし判定(`verify-connect-geometry` / `-crossings`) | +206(connect を含むバンドルすべて) | X2: `loopUnderHints(connects.filter(c => !c.boardLink?.loop))` にし、`checkConnects` と `checkLoopSide` の前で 1 度だけ絞る(`board` があるときだけ `{...diagram, connects: own}`)。`edgePairs` を絞った一覧で計算しても、外れる組は「どちらかが board のループ」の組だけなので、結果は同じ | すべての connect のバンドル(steps / callout / branch / Connect / swimlane / board): **−32**。Vite の steps と callout: **−70** |
| `sharedLoopLeg` の、結果を変えない矢じりの条件 | 約 40 | X3: 条件を消す(n1)。spec の検査が前提であることをコメントに書く | **−41** |
| schema の `route` の説明 | +307 のうち約 150 | X6: `straight (default), elbow, loop-under (a bottom row) or loop-side (a left or right column).`。via と兄弟の条件は、`board` の説明と spec の誤りの文にもある | **−70** |
| 合計(X1 + X2 + X3 + X6) | | | `Spec catalog: board` は esbuild で 184,488 → **181,952(−2,536)**、Vite で 232,903 → **231,838(−1,065)**。`./spec` は 1,315,181 → 1,312,645(−2,536)。`./pptx/edge` は 1,450,282 → 1,447,746(−2,536)。steps / callout / branch / Connect は −32 |

試さなかった案(見積もり):

- `loopUnderHints` の飛ばし判定をすべて消す: 共通で −76。ただし、board の `loop-under` の交差に「戻り先か戻り元を変える(dip では消えない)」が付くようになり、文言が変わる。同じ高さの重なりは、同じ組では段が分けるので、board ではほぼ起きない。挙動が変わるので勧めない。
- 平行区間の判定を、`polyline-metrics.ts` の `runsOfRoute` / `parallelRuns` に寄せる: 共有できるのは `parallel` の約 200 バイトだけ。`parallelRuns` は長さ「4px を超える」と固定で、区間の番号ごとの除外(`sharedLoopLeg`)もできない。引数を足す変更が要り、減りは 100 バイト台の見込み。
- `checkLoopRoom` をやめ、`checkConnects` に board の言葉の直し方を渡すフックを足す: board 側で約 400 バイト減るが、共通のモジュールが増える。上の X2 と逆向きなので勧めない。
- 描き方はすでに `connect()` の `loop-under` / `loop-side` と `dip` を使っていて、ほかに共有できる描画の処理は無い。

上の案をすべて当てても、PR の表の Vite の `./spec`(+9,709 の超過)、`./spec/edge`、`./pptx/edge`、`./pptx/deck/edge`、board の catalog の超過は消えない。残る約 6.9KB(esbuild)は、D2 の検査そのもの(置き場所、段、端、平行区間、ラベル、`board` の言葉の直し方)。上限を上げるかどうかは、Issue の指示どおりオーナーが決める。

converged: yes (Blocker 0 / Major 0 / Minor 2 / nit 5)
