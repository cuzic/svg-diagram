# ADR 0091 追補 A1 レビュー(Opus、round 3)

対象: `docs/adr/0091-brand-palette.md` の「追補 A1」。ブランチ `docs/adr-0091-a1` @ 7c960ebf
照合したコード: `origin/feat/palette-u2a` @ d307158e(PR #546)

## 結論

中身としては、round 2 の Major 3 件(N1〜N3)はどれも直った。2 つの測り方を両方満たす規則は、総当たりで「候補が無い組」も「選んだ文字が検査で断られる組」も 0 件だった。

ところが、**コミットされたファイルが壊れている**。「## 追補 A1」が 2 回あり、2 つは互いに食い違う。1 つ目は A1-2 の途中で切れ、その後に D3 の後半・D4・D5・代替案の写しが続く。2 つ目は、round 2 で直したはずの「丸めた色だけで選ぶ」規則をそのまま残している。どちらが決定なのかを、実装者は判断できない(B1)。

ほかは Minor 2 件と nit 6 件。B1 を直せば、収束できる内容になっている。

## round 2 の指摘

| 指摘 | 状態 | 確かめたこと |
|---|---|---|
| N1(丸めた色だけで選ぶ) | **1 つ目の写しでは直った。2 つ目の写しに古い規則が残る**(B1) | 総当たり(下)で、候補なし 0 件、違反 0 件 |
| N2(`./pptx`) | 直った | 表の帯を直接受け取る行に `./pptx`(`lib/pptx/selective.ts`)が入った。A1-3 も「`./pptx` は `exclude` の側」 |
| N3(`./markdown` と U2b の設定) | 直った | 表の注と A1-3 の 1 項目目で、「U2b から入る。増え方は表で見せる」 |
| m-a(spec の経路) | 一部 | `theme` は「図に書いたときだけ渡し、設定の `palette` では `undefined`」と決めた(D1 に合う)。ただし `assemble()` の流れの書き方が実物と違う(m1)。設定から来た `palette` の扱いも残る(m2) |
| m-b(表に無い入口) | 直った | `./spec/edge`、`./pptx/edge`、`./pptx/deck/edge`、`./spec/selective/node` が入った。受け取らない入口の 1 行は無い(n6) |
| m-c(受け入れ条件) | 直った | 合格が 2 つ(候補なし 0 件、両方の測り方で 70 以上)になり、不透明度の集合もコードから組み立てられる。細部は n3 |
| n-a、n-b | 直った | `input: unknown`。`#33bb00` の例に `levels: 5` と白の `base` が付いた |

## 確かめたこと

- **ファイルの形**(実行)
  - `grep -n '^## ' docs/adr/0091-brand-palette.md` の結果: `153 代替案`、`160 追補 A1`、`277 代替案`、`284 追補 A1`、`354 オーナーの決定`。`git show 7c960ebf:… | grep -c '^## 追補 A1'` は 2。作業ツリーとコミットに差は無い。
  - 1 つ目の写し(160〜276 行)は、A1-2 の「`pyramid` の選び方も、同じ関数に揃える」(205 行)の直後で切れている。207 行目からは、D3 の「運び方」「呼び出し側の直し」「配置のときに選ぶ色」…、D4、D5 と、本文の「## 代替案」の写し(277〜283 行)が続く。A1-2 の「運び方」(PPTX)・「知らせ方」・`auto` の項と、A1-3 と、追補の代替案が無い。
  - 2 つ目の写し(284〜353 行)は、表・誤りの順序・A1-3 が新しい。一方で、A1-2 の規則(327〜328 行)は round 2 のまま。「`#rrggbb` に丸めたもの … に対し、70 以上の … WCAG の比が大きいほう」「D3 の `pyramid` の選び方も、同じく丸めた色で測る」と書いてある。
- **2 つの測り方を両方満たす規則の総当たり**(実行。`/tmp/claude-1002/-home-cuzic-src-svg-diagram/d1d74183-5c52-4227-876d-2bc3ff8dba47/scratchpad/pyr.ts`)
  - 範囲: `main` 4096 色 × `base` 5 種(`test/brand-palette.test.ts:6`)× 明暗 × 不透明度。不透明度は、`shadeOps` の 1〜6 段すべての値、0.1〜0.9、`pyramid` の `SHADES` で、合わせて 696,320 通り。
  - 結果: 候補が無い組は 0 件、選んだ文字が 2 つの測り方のどちらかで 70 未満になる組も 0 件。不足分の代わりに使う規則(小さいほうの差が大きいトークン)は、使われる組が無かった。
  - 今の `pyramid` の規則(丸めない色だけ)と比べると、選ぶトークンが変わるのは 14 組(`pyramid` の不透明度だけなら 1 組)。どれも、今の選択が丸めた測り方で 70 未満の組だった。両方を満たしていた組では変わらない。A1-2 の「変わるのは両方を満たさなかった組だけ」は正しい。
- **`assemble()` の流れ**(読んだ): `lib/spec-selective.ts:72-102`。

## 指摘

### B1(Blocker): 追補 A1 が 2 つあり、規則が食い違う。1 つ目は途中で切れ、本文の D3〜代替案の写しが混ざっている

- 根拠: 上の「ファイルの形」。
  - 2 つの写しの A1-2 の規則は、互いに反対のことを言う。
    - 1 つ目(203〜205 行): 「丸める前の色と丸めた色の両方で 70 以上を候補にする」「`pyramid` も同じ関数に揃える」
    - 2 つ目(327〜328 行): 「丸めた色で測る」「`pyramid` も丸めた色で測る」
  - 2 つ目の規則で作れば、round 2 の N1(52 件、`pyramid` は 15 件の後退)がそのまま入る。
  - 1 つ目には、PPTX の「記録した値を使う」と A1-3 が無い。2 つ目の A1-3 の受け入れ条件(両方の測り方)は、2 つ目自身の規則と合わない。
  - さらに、本文の D3 の後半・D4・D5・代替案が、「追補 A1」の見出しの下にもう 1 回出てくる。この ADR を読む人と、レビューの対象を決める人の両方が迷う。
- 直し方: 追補を 1 つにする。
  - 207〜283 行(1 つ目の写しの後ろの、D3 の「運び方」から「## 代替案」の写しまで)を消す。そのうえで、206 行の後に、2 つ目の写しの A1-2 の「運び方」「知らせ方」「`auto`」と、A1-3、追補の代替案(329〜353 行に当たるもの)をつなぐ。
  - その後、284〜328 行(2 つ目の写しの見出しから、古い規則まで)を消す。
  - 直したら、`grep -c '^## 追補 A1'` が 1、`grep -c '^## 代替案'` が 1 であることを確かめる。

### m1(Minor): `assemble()` は「1 つの一覧に集める」のではなく、段階ごとに途中で返す。`paletteMaker` の 1 件をどこに出すか、`validateSpec` が `paletteMaker` を見られるかが決まっていない

- 根拠:
  - `assemble()`(`lib/spec-selective.ts:72-93`)は、schema の誤り(`:78`)、`width` と `canvas`(`:80`)、文字数(`:83`)、絵文字(`:85`)、部品の検査(`:93`)のそれぞれで、`issues` があれば**その場で返す**。このため、A1-1 の「ほかの問題と並べて出す」は、同じ段の問題としか並ばない。
  - これは round 2 の m-a で筆者(このレビュー)が「まとめて集める」と書いたことの誤りでもある。
  - また `validateSpec(input, options: PartOptions)`(`:109`)は `PartOptions` を取る。一方で A1-1 は、`paletteMaker` の置き場所を `PrepareOptions` / `SelectedFigureOptions` と書く。`PartOptions` に `paletteMaker` が無いと、MCP の `check_diagram` やデッキの検査(`validateSpec` を呼ぶ)は、作る関数を渡していても「`paletteMaker` を渡せ」を返してしまう。
- 直し方: A1-1 に次の 2 文を書く。
  - 「`paletteMaker` が無いこと、および `palette` と `theme` の併用は、schema の検査の直後(`:78` と同じ段。schema の誤りと並べる)で issue にする」
  - 「`paletteMaker` は `PartOptions` に置く(`PrepareOptions` と `SelectedFigureOptions` はこれを含む)」

### m2(Minor): spec の選択描画で設定から来た `palette` は、`assemble()` を通らない

- 根拠:
  - spec の選択描画の設定は、`options.project`(`SpecProject`)として `prepareSpecLayout`(`:157-170`)に届く。これは `assemble()` と `validateSpec` の後になる。
  - A1-1 の「設定ファイルの `palette`(U2b)で `paletteMaker` が無いときも、同じ 1 件を出す」は、`/palette` を指す spec の issue としては出せない。spec には `palette` が無く、検査の時点では設定が見えないためである。
- 直し方: 「設定から来た `palette` で作る関数が無いときは、`prepareSpecLayout` が誤り(`SpecError` ではなく、設定の `palette` と書いた文)を投げる」と書く。U2b で `SpecProject` に `palette` を足すことも書いておく。

### n1(nit): `renderBandsHtml` を出すのは `./html/selective` だけ

- 根拠: `./html/bands`(`lib/html-native.ts`)が出すのは、`boxHtml` などの adapter だけ。`check-package-bundles.ts:336-343` の `./html/bands` の例も、`renderBandsHtml` は `svg-diagram/html/selective` から読み込んでいる。
- 直し方: 表のその行を「`renderBandsHtml`(`./html/selective`。`./html/bands` の adapter と合わせて使う)」にする。

### n2(nit): `lintSvg` という関数は無い

- 根拠: A1-3 の「`charts-verify` と `lintSvg` の両方を通す」。実在するのは `lintGeometry`(`lib/svg-lint.ts:29`)と `geometryChecks`(`lib/geometry-checks.ts:8`)。
- 直し方: `geometryChecks` にする。

### n3(nit): 「`shadeOps` の各段(`levels` 2〜9)」は実物と違う

- 根拠:
  - `heatmap` の `levels` は 3〜6(`charts-heatmap.ts:46`)。
  - 積み上げは `shadeOps(series.length)` で、系列は 1〜6(`charts-stacked.ts:46,92`)。
  - `catplot` も `shadeOps(H)` を呼ぶが、文字は置かない(`charts-cat.ts:143`)。
  - `shadeOps` の表は 1〜6 段で、7 以上は 6 段と同じになる。
  - 値の集合は結果として同じになる(0.5 は 3 段にもある)が、範囲の書き方が実物と合わない。
- 直し方: 「`shadeOps(1)`〜`shadeOps(6)` の値すべて(`heatmap` の `levels` と積み上げの系列数が使う)」と書き、「積み上げの `opOf` の値」は同じものなので消す。

### n4(nit): 「今の `pyramid` は … 両方の検査で 0 件」は少し違う

- 根拠:
  - `pyramid` の文字を調べるのは `svg-lint`(丸めない)だけで、丸めた色の検査は無い。
  - 総当たりでは、今の `pyramid` の選択が丸めた測り方で 70 未満になる組が 1 件あった(断られはしない)。
- 直し方: 「今の `pyramid` は、`pyramid` を調べる検査(`svg-lint`、丸めない)では 0 件」と書く。

### n5(nit): WCAG の比を、どちらの色で測るかと、同じ値のときの扱い

- 根拠: 規則は、2 つの候補から「WCAG の比が大きいほう」を選ぶ。その比を丸めた色と丸めない色のどちらで測るかが書かれていない(U2a の `pyramid` は丸めた `blended`。`layout-pyramid.ts:19`)。同じ値のときの扱い(U2a は `>=` で `bg`)も書かれていない。
- 直し方: 「比は丸めた色で測り、同じなら `bg`」と 1 文足す。

### n6(nit): `palette` を受け取らない入口と、U2b での `exclude` の外し方

- 根拠:
  - `./html`、`./html/overlay`、`./png`、`./zip`、`./markdown-it`、`./vitepress` は、表に無い。どれも `palette` を受け取らない(metafile で作る関数は入らない)。
  - A1-3 は、`./markdown` と `./remark` の `exclude` に `'brand-palette.js'` を足すと書く。しかし U2b で作る関数が入ると、その `exclude` で検査が落ちる。
- 直し方: 表に「受け取らない」の 1 行を足す。A1-3 に「U2b で `./markdown` と `./remark` の `exclude` から外す」と書く。

## 判定

converged: no (Blocker 1 / Major 0 / Minor 2 / nit 6)
