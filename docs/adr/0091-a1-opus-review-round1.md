# ADR 0091 追補 A1 レビュー(Opus、round 1)

対象: `docs/adr/0091-brand-palette.md` の「追補 A1(2026-12-10)」(A1-1〜A1-3)。ブランチ `docs/adr-0091-a1` @ 7cc4dac8(PR #566)
照合したコード: `origin/feat/palette-u2a` @ d307158e(PR #546)、`origin/main`

## 結論

A1-1 の方向(帯を直接渡す入口では、作る関数を呼び出し側が渡す)は、モジュールの境界の主張としては正しい。`lib/brand-palette.ts` を値として読み込むのは `lib/core.ts` と `lib/dsl/diagram.ts` の 2 か所だけで、`core.ts` から外せば Core・`./html/selective`・PPTX の選択描画・`./markdown`・`./remark` から消えることを、metafile で確かめた(下の「確かめたこと」)。

ただし、実装者(Codex)が推測しなければならない所が 3 つあり、どれも結果を大きく変える。

1. 「`legacy-core.ts` が `spotlighter` と `fitter` を渡すのと同じ」という例えのとおりに作ると、`./markdown` に作る関数が戻り、A1-1 が見込む約 3.7KB の削減が消える(M1)。
2. spec の選択描画の入口(`./spec/selective`、`./pptx/selective/edge`、`./pptx/deck/selective/edge`、`spec/parts/*` の 67 件の予算)を、作る関数を中に持つ側にするのか、受け取る側にするのかが決まっていない(M2)。
3. A1-2 の「`pyramid` と同じ規則」をそのまま使うと、グラフの検査とは測り方(丸め)が違うため、選んだ文字色がグラフの検査で断られる組み合わせが残る(M3)。

## 確かめたこと

- **作る関数の読み込み元**(実行): `git grep -n brand-palette origin/feat/palette-u2a -- lib`。値として読み込むのは `lib/core.ts:32` と `lib/dsl/diagram.ts:4` だけ。`lib/tokens.ts:11` と `lib/types/core.ts:3` は `import type` のみ。
- **A1-1 を試しに当てた形**(実行、コミットしていない): U2a を scratch に展開し、`lib/core.ts` の `import {resolvePalette}` を型だけの import にした。呼び出しは `opts.palette ? (opts.paletteMaker ?? throw …)(opts.palette, opts.appearance, opts.theme) : undefined` に置き換え、誤りの文も入れた。各入口のファイルを esbuild 0.21.5(minify、ESM、`packages: 'external'`、metafile)で 1 つにまとめ、`brand-palette.ts` の `bytesInOutput` を見た。数字はファイル全体をまとめた大きさで、`check-package-bundles.ts` の合成の例とは違う。

  | 入口のファイル | 基点 (176e9a36) | U2a | A1-1 の試し | `brand-palette.ts`(U2a → 試し) |
  |---|---:|---:|---:|---|
  | `lib/core.ts`(`./core`) | 38079 | 43157 | 39586 | 3571 → なし |
  | `lib/html-selective.ts` | 39461 | 44584 | 41015 | 3571 → なし |
  | `lib/pptx/selective.ts` | – | 99634 | 96065 | 3568 → なし |
  | `lib/pptx-deck-selective-edge.ts` | 177574 | 182671 | 179117 | 3565 → なし |
  | `lib/spec-selective.ts` | 65400 | 70477 | 66903 | 3571 → なし |
  | `lib/markdown.ts` | 970063 | 975461 | 972099 | 3570 → なし |
  | `lib/remark.ts` | – | 975729 | 972367 | 3570 → なし |
  | `lib/render-source.ts`(`./render`) | – | 1458447 | 1458657 | 3571 → **残る** |
  | `lib/web.ts`(`./browser`) | 1140184 | 1145685 | 1145895 | 3566 → 残る |
  | `lib/spec.ts`(`./spec`) | – | 1248117 | 1248117 | 3566 → 残る |

  Core の増え方は +1507(試し)。A1 の背景にある「約 1.5KB」と合う。
- **グラフの文字色**(実行): `generatePalette` と `tokens.ts` の `luminance`・`wcagRatio`・`blendLuminance`(U2a の実物)、`charts-verify.ts:14-17` の `mix` の写しで、`main` 216 色と 4096 色 × `base` 3 種(`#ffffff`、`#faf6ee`、`#d1d5db`)× 明暗 × `op` を総当たりした。結果は M3 と m6。
- **呼び出しの経路**(読んだ): `lib/legacy-core.ts:99-101,305-310`、`lib/spec-selective.ts:157-170`、`lib/pptx-deck-selective-edge.ts`、`lib/selective-chart.ts:24`、`lib/band-def.ts:35-46`(`PublicEnv`)、`lib/charts-base.ts:62`(`ChartGeom`)、`lib/pptx/chart-table.ts:84-104`、`lib/chart-table-source.ts`、`scripts/check-package-bundles.ts:849-866,1122-1148`。

## 指摘

### M1(Major): 「`legacy-core.ts` が `spotlighter` と `fitter` を渡すのと同じ」に従うと、`./markdown` に作る関数が戻る

- 根拠:
  - A1-1 の 4 つ目の項目は、「`diagram()`、spec、デッキ、CLI、`./browser` は中で `paletteMaker` を渡す(`legacy-core.ts` が `spotlighter` と `fitter` を渡すのと同じ)」と書く。
  - 実際には `legacy-core.ts` は、`fullServices`(`lib/legacy-core.ts:99-101`)に `spotlighter` と `slideFitter` を値として持ち、`prepareBands` に渡している(同 `:307-308`)。`./markdown` と `./remark` は `dsl/render.ts` 経由でこの `legacy-core.ts` を読み込む。
  - ここに `paletteMaker` を足すと、`./markdown` と `./remark` に作る関数が戻る。A1-1 の 5 つ目の項目(「`./markdown` などは作る関数を持たない」)と食い違う。
  - しかも legacy の経路では作る関数が要らない。`diagram()` は `lib/dsl/diagram.ts:30` で `resolvePalette` を直接呼び、解決した配色を `DiagramData.palette` に載せる。`prepareBands` は `opts.diagramData?.palette ?? …`(`lib/core.ts:134`)でそれを先に使う。試しの形では、`legacy-core.ts` に手を入れなくても `./markdown` と `./remark` から作る関数が消えた(表)。
  - 同じ項目の「`diagram()` は中で `paletteMaker` を渡す」も、コードの形と違う。`diagram()` は core に作る関数を渡さず、自分で呼ぶ。
- 直し方: 4 つ目の項目を次のように書き換える。
  - 「`diagram()` は `lib/dsl/diagram.ts` で作る関数を直接呼び、解決した配色を `DiagramData.palette` で core に渡す。`legacy-core.ts` には `paletteMaker` を足さない」
  - 「`prepareBands` が `paletteMaker` を要るのは、`opts.palette` を解決するとき(`diagramData` に配色が無いとき)だけ」
  - 受け入れ条件(A1-3)の metafile の検査に、`./markdown` と `./remark` を加える。

### M2(Major): spec の選択描画の入口で、作る関数を中に持つか受け取るかが決まっていない

- 根拠:
  - A1-1 は「spec の入口、デッキ … これらのバンドルには作る関数が入る」と書くが、「spec の入口」がどれを指すかを分けていない。
  - spec の選択描画は、どれも `lib/spec-selective.ts` の `prepareSpecLayout` を通って `prepareBands` を呼ぶ(`:157-170`)。該当するのは `./spec/selective`、`./spec/selective/edge`、`./pptx/selective/edge`、`./pptx/deck/selective/edge` で、`check-package-bundles.ts` の `specBudgets` にある 67 部品の予算もこれに当たる。
  - これらを「中に持つ」側にすると、どれも約 3.6KB 増える(`lib/spec-selective.ts`: 試しの 66903 に対し、作る関数入りは 70477)。`specBudgets` の余りは、`bars` で 30 バイト(`86592` に対し実測 `86562`)ほどしかない。
  - spec の `palette` は U2b の作業だが、A1-1 はもうこの入口を「中に持つ」と言い切っている。一方で A1-3 は「U2b 以降は今の D5 のまま」と書く。U2b の実装者は、67 件の予算を超えるか、ADR から外れるかのどちらかになる。
  - JSON の spec は関数を持てないので、「受け取る」側にするなら、渡し口は `PrepareOptions` / `SelectedFigureOptions` になる。spec に `palette` があるのに作る関数が無いときの誤りの形も、決まっていない(`SpecError` で `/palette` を指すのか、`renderBands:` の文か)。
- 直し方: A1-1 で入口を 2 つに分ける。
  - (a) `./spec`、`./pptx`(全部入り)、デッキの CLI、MCP: 中に持つ。
  - (b) `./spec/selective` 系、`./pptx/selective/edge`、`./pptx/deck/selective/edge`: `paletteMaker` を選択肢で受け取る。無いときは、spec の検査の誤りとして `/palette` を指す。
  - (b) を採らないなら、A1-3 の表に spec の選択描画の予算への影響を書き、U2b で上限を伺うことを明記する。

### M3(Major): `pyramid` の規則をそのまま使うと、グラフの検査とは測り方が違い、選んだ文字色が断られる

- 根拠:
  - `pyramid` の規則(`lib/layout-pyramid.ts:9-21`)は、丸めない `blendLuminance` で輝度の差を測る(コメントに「Geometry checks use the unrounded BT.601 difference」とある)。
  - グラフの検査(`lib/charts-verify.ts:14-17,34-36`)は、`mix()` で `#rrggbb` に丸めてから `luminance` を取る。
  - A1-2 の規則を `pyramid` のとおりに当てて、丸めた検査で確かめると、4096 色 × `base` 3 種 × 明暗 × `op` 15 値(368,640 通り)のうち 11 通りで、選んだ色が 70 未満になる。

    ```
    #ffffff dark  0.7  #33bb00  選んだ bg の差 69.78 (text なら 133.2)
    #faf6ee dark  0.7  #00cc33  69.90 (133.1)
    #faf6ee dark  0.6  #11cc99  69.84 (133.1)
    #d1d5db dark  0.55 #00ddcc  69.87 (133.1)
    #d1d5db light 0.7  #116622 ほか 6 色  69.88〜69.99 (約 109)
    ```

  - 原因は 2 つ重なっている。どちらのトークンも丸めない尺度では 70 以上なので、WCAG の比で選ぶ。その結果、70 にぎりぎりの側を選んでいる。
  - `op` 0.7 は `shadeOps(2)` と `shadeOps(5)` に、0.55 は `shadeOps(6)` に、0.6 は `shadeOps(4)` にある(`charts-base.ts:252-255`)。`heatmap` の `levels` が 2〜6 なら、どれも普通に出る値で、`#06c755` と同じく、図ごと断られる。
  - A1-2 の受け入れ条件(`main` 216 色 × カタログの例)には、上の色が入らない(`bb`・`dd`・`11` は 216 色の格子に無い)。このため、条件を満たしても直っていない組み合わせが残る。
- 直し方:
  - A1-2 で「輝度の差は、グラフの検査と同じく、`mix()` で丸めた塗りの色に対して測る」と書く。
  - 加えて、次のどちらかにする。
    - 両方が 70 以上のときも、差が 70 に近すぎる(たとえば 72 未満の)側は選ばない。
    - 単純に、輝度の差が大きいほうを選ぶ。
  - 受け入れ条件は、色を選ぶ関数の単体テストにする。`main` 4096 色 × D5 U1 の `base` × 明暗 × グラフが使う `op` すべて(`shadeOps` の各段と、`r1()` で丸めた 0.1〜0.9)について、`charts-verify` の測り方で 70 以上になることを確かめる。カタログの例のテストは、その上に置く。

### m1(Minor): グラフの配置に配色と明暗を届ける道筋が書かれていない(PPTX を含む)

- 根拠:
  - グラフの配置関数は `ChartGeom`(`lib/charts-base.ts:62`: `x y w height size geom widthOf wrap`)しか受け取らず、配色も明暗も知らない。
  - 選択描画の配置が受け取る `PublicEnv`(`lib/band-def.ts:35-46`)は、`tones`(配色を載せた `ToneEnv`)を持つが、`appearance` を持たない。全部入りの `layoutChart`(`lib/charts.ts:103`)はどちらも持たない。
  - PPTX の `heatGrid`(`lib/pptx/chart-table.ts:101`)は、`op` から `inkOnShade(op)` を計算し直す。`HeatmapSource`(`lib/chart-table-source.ts:18-21`)には選んだ文字色が無い。
  - PPTX には文字のコントラストの検査が無い。そのため、SVG 側だけを直すと、PPTX の表だけ読めない文字が黙って出る。
- 直し方: A1-2 に、道筋を 1 段落で書く。
  - 例: 「`ChartGeom` に `ink?(op): ColorKey` を足し、`placeChart`/`layoutChart` が `tones.palette` と `appearance` から作る。`PublicEnv` に `appearance` を足す」
  - PPTX は「`HeatmapSource` に選んだ文字色の配列を足す(ADR 0080 D6 の tuple のまま)。PPTX では計算し直さない」とする。
  - 受け入れ条件に、「`#06c755` の `dark` の `heatmap` で、SVG と PPTX の文字のトークンが一致する」を加える。

### m2(Minor): 警告の id の段落が自己矛盾していて、グラフで何を警告するかが決まらない

- 根拠:
  - A1-2 の 3 つ目の項目は、「警告の id は新しく作らず」と言った直後に、「規則の名前を `palette-shade-label` に広げるかどうかは実装で決め … (`pyramid` の id は残す)」と書く。後半は新しい id を作ることにほかならない。
  - 新しい id を作るなら、D4 の表、`accept` の案内、スライドの図でも残す規則の一覧(`lib/verify-core.ts`)にも足す必要がある。
  - そもそもグラフでは、輝度の差が 70 未満なら、`chart` の problem(誤り)になる(`lib/selective-chart.ts:35-36`)。`palette-pyramid-label` が扱う「70 以上のトークンが無い」は、試した範囲(上の 368,640 通り)では一度も起きなかった。「WCAG の比が 3:1 未満」の警告をグラフにも出すかどうかも、書かれていない。
- 直し方: ADR で決める。
  - 案: 「グラフは新しい警告を作らない。差が 70 未満は今までどおり `chart` の誤り。`palette-pyramid-label` は `pyramid` だけ」
  - 3:1 の警告をグラフにも出すなら、その id と D4 の表の行を書く。

### m3(Minor): `paletteMaker` の形と、誤りになる条件・順序が決まっていない

- 根拠:
  - A1-1 は、`paletteMaker` が「`theme`・`appearance` との併用」の検査を持つと書く。そうすると、`paletteMaker` は入力だけでなく、`appearance` と `theme` も受け取る必要がある(U2a の `resolvePalette(input, appearance, theme)`、`lib/brand-palette.ts:131`)。
  - ところが、関数なのか、`spotlighter` のようなオブジェクトなのか、どの引数を取り何を返すのかが書かれていない。
  - 「`palette` が色の指定で `paletteMaker` が無ければ誤り」の「色の指定」が、何を指すのかもあいまい。`null`、文字列、`true` のときに、「`paletteMaker` を渡せ」と言うのか、形の誤りを言うのかが分からない。
  - 作る関数が無く、しかも `theme` とも併用しているとき、どちらの誤りを先に出すかも決まっていない。
- 直し方: 次のように書く。
  - 「`paletteMaker` は `(input, appearance, theme) => ResolvedPalette | undefined`(U2a の `resolvePalette` そのもの)」
  - 「`palette !== undefined && palette !== false` なら、値の形にかかわらず、まず `paletteMaker` を要る。検査は作る関数の中で行う」
  - `svg-diagram/palette` が出すもの(`paletteMaker` と、型の `BrandPaletteInput`。`generatePalette` を出すかどうか)も列挙する。

### m4(Minor): 新しい入口 `./palette` の、パッケージとバンドル検査の作業が書かれていない

- 根拠:
  - `package.json` の `exports` に `./palette` を足すと、`check-package-bundles.ts:1143-1148` は分類の無い export を `ExportClassificationError` で断る。
  - 既存の `Spotlight` と `Slide fill` の例(`:849-863`)は、`include`/`exclude` でモジュール名を確かめ、それぞれの予算を持つ。`./palette` にも同じ例と予算の数字が要る。A1-3 は「上限は上げない」と書くが、新しい例の上限はどう決めるのか(実測 + 規定の余り)が書かれていない。
  - A1-3 の受け入れ条件(metafile で `brand-palette.ts` が入らないことを見るテスト)は、既存の `exclude` に `'brand-palette.js'` を足せば済む。新しいテストを別に作る必要は無い。
- 直し方: A1-3 に次の 3 点を書く。
  - `exports` と分類に `./palette` を足す。
  - `Palette` の例(`renderBands` + `box` + `paletteMaker`。`include: 'brand-palette.js'`)と、その予算の決め方。
  - Core、Box、`./html/bands`、`./html/selective`、PPTX 選択描画の例の `exclude` に `'brand-palette.js'` を足すこと。

### m5(Minor): 受け入れ条件の対象が狭く、`./render` の扱いを取り違えやすい

- 根拠:
  - A1-3 の metafile の検査は、Core、Box、`./html/bands` の 3 つだけ。A1-1 で減ると主張する `./markdown`(約 3.7KB)と、PPTX の選択描画(`renderBandsPptx`)が入っていない。
  - A1-1 の「`./markdown` などの、`diagram()` を含まない経路」という書き方では、どの入口が含まれるかが分からない。試しの形では `./remark` からは消え、`./render`(`lib/render-source.ts`)には残る(表)。`./render` には `diagram()` が入っているので、残るのが正しい。
- 直し方: 入口ごとに、作る関数が「無い」のか「有る」のかを表で書き、そのまま検査にする。
  - 無い: Core、Box、`./html/bands`、`./html/selective`、`./pptx/selective/edge`、`./markdown`、`./remark`。spec の選択描画は M2 の決め方による。
  - 有る: `./browser`、`./render`、`./spec`、`./pptx`。

### m6(Minor): 「明るい側は 0 色」は白い `base` のときだけ成り立つ

- 根拠: `inkOnShade` で `heatmap` の段(`shadeOps` の各値)が 70 未満になる `main` の数を、`base` ごとに数えた(実行)。

  | `base` | 216 色(明 / 暗) | 4096 色(明 / 暗) |
  |---|---|---|
  | `#ffffff` | 0 / 19 | 0 / 356 |
  | `#faf6ee` | 0 / 20 | 0 / 370 |
  | `#d1d5db` | **3** / 22 | **19** / 381 |

  `#d1d5db` では、`#000000` などの `op` 0.55 が明るい側でも断られる。A1-2 の背景の数字は、白の 216 色の結果にすぎない。
- 直し方:
  - 背景の文に「`base` が白のとき」と添える。
  - 受け入れ条件の色の範囲を、D5 U1 と同じ `base` を含むものにする(M3 の単体テストに含める)。

### n1(nit): `treemap` の、トーンで塗ったタイルの扱いを明記する

- 根拠: `lib/charts-treemap.ts:187` は、`n.tone` があるタイルの文字を常に `'bg'` にし、`inkOnShade` を通らない。A1-2 の「塗りの色(`accent` を `op` で `bg` に重ねた色)」には当たらない。
- 直し方: 「トーンで塗ったタイルは対象外で、今のまま `bg`」と 1 文足す。

### n2(nit): 数字が、round 1 と round 2 の測定で混ざっている

- 根拠:
  - 「`lib/brand-palette.ts`、minify 後 約 3.7KB」は round 1 の 3,718 バイトで、round 2 で文を短くした後は 3,571 バイト(上の表)。
  - 「+1,499 / +1,553」は round 1 の head に対する試し A の数字で、「43,138」は round 2 の数字。
- 直し方: どの数字が、どの head の測定かを添える(または round 2 の head に揃える)。

### n3(nit): D1 の本文から追補へのつながりが無い

- 根拠: D1 の最後の項目は、「`renderBands()` など、帯を直接渡す入口も … 同じ形で `palette` を受け取る」と書いたまま。追補を読まないと、`paletteMaker` が要ることが分からない。
- 直し方: D1 のその項目の末尾に「(作る関数は呼び出し側が渡す。追補 A1-1)」と足す。

### n4(nit): 型で `paletteMaker` を強制する余地がある

- 根拠: `spotlight` と `spotlighter` は、実行時の誤りだけで知らせている。`palette` は書き手がオブジェクトの直書きで渡すことが多いので、型を `{palette: BrandPaletteInput; paletteMaker: PaletteMaker} | {palette?: false; paletteMaker?: never}` のようにすると、型検査の段階で気づける。
- 直し方: 採るかどうかを A1-1 に 1 文で書く(採らなくてもよい)。

## 判定

converged: no (Blocker 0 / Major 3 / Minor 6 / nit 4)
