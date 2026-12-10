# ADR 0091 追補 A1 レビュー(Opus、round 2)

対象: `docs/adr/0091-brand-palette.md` の「追補 A1」。ブランチ `docs/adr-0091-a1` @ 3193e9eb
照合したコード: `origin/feat/palette-u2a` @ d307158e(PR #546)。A1-1 を当てた試しの形は round 1 と同じもの(scratch、コミットしていない)

## 結論

round 1 の 13 件のうち、10 件は直った。M3、m5、M2 の一部が残っている。書き直しで、新たに 3 件の Major が入った。

1. **M3 の直し方そのものが新しい誤りになった**。新しい規則は、選ぶときに丸めた色だけで測る。ところが、描いた SVG の検査(`lib/svg-lint.ts`。`lint-svg` と spec の描画後の検査)は丸めない色で測る。このため、選んだ文字がこの検査で断られる組み合わせが 52 件ある。`pyramid` も丸めた測り方に揃えるとしたため、今は 0 件の `pyramid` に 15 件の後退が出る(N1)。これは round 1 の M3 の直し方の案(「丸めた色で測る」)が足りなかったためでもある。
2. **入口の表の `./pptx` が実物と違う**。`./pptx` は `lib/pptx/selective.ts`(`renderBandsPptx`)で、帯を直接受け取る入口そのもの。ところが表と A1-3 は、これを「全部入り、中に持つ」としている。このため、受け入れの検査(`include` と `exclude`)が互いに食い違う(N2)。
3. **U2b の設定ファイルの `palette` と、表の「`./markdown` は持たない」がぶつかる**。設定は `lib/load-source.ts:30` の `applyConfig` で当たり、この経路は `./markdown` に入る。初版にあった「その経路で設定を解決するようになったら作る関数を入れる」という但し書きが、書き直しで消えた(N3)。

## round 1 の指摘

| 指摘 | 状態 | 確かめたこと |
|---|---|---|
| M1(`legacy-core` の例え) | 直った | 表の 2 行目が「`fullServices` に入れない」と明記した。ただし U2b との食い違いが残る(N3) |
| M2(spec の選択描画) | 直った(一部は m-a へ) | 「選択肢で受け取る」と決め、代替案にも理由を書いた。spec の経路での誤りの順序は m-a |
| M3(丸めの違い) | **直っていない** | `charts-verify` には合ったが、`svg-lint` と食い違う(N1) |
| m1(運び方、PPTX) | 直った | 「選んだトークンを幾何に記録し、`heatGrid` は記録した値を使う」は、`HeatmapSource`(tuple)に足す形で実装できる |
| m2(警告の id) | 直った | 「新しい id は作らず、`chart` の誤り」 |
| m3(`paletteMaker` の形) | 直った | 型の細部は n-a |
| m4(パッケージ) | 直った | `exports`、分類、`Palette` の例、`exclude` |
| m5(入口の一覧) | **一部** | `./pptx` の誤り(N2)と、表に無い入口(m-b) |
| m6(`base` で変わる) | 直った | |
| n1〜n4 | 直った | D1 の 53 行目が追補を指す。型で強制しないことを決めた |

## 確かめたこと(round 2 で新しく実行したもの)

- **描いた後の検査の測り方**(読んだ): `lib/svg-lint.ts:23` の `over()` は、透明度を合成した RGB を丸めずに使い、`:98` で輝度の差を取る。`:107` で 70 未満を `contrast` にする。`lib/spec-result.ts:144-149` の `lintMessages` は、これを `errors`(「`errors` fail `svg-diagram lint`」)にする。`pyramid` には、これ以外の文字のコントラストの検査が無い(`git grep pyramid lib/verify*.ts` は 0 件)。
- **新しい規則の総当たり**(実行。`/tmp/claude-1002/-home-cuzic-src-svg-diagram/d1d74183-5c52-4227-876d-2bc3ff8dba47/scratchpad/round2.ts`)
  - 色の範囲: `main` 4096 色 × `base` 5 種(`test/brand-palette.test.ts:6` と同じ `#ffffff #fafafa #faf6ee #ffff00 #d1d5db`)× 明暗 × 不透明度 20 値(グラフと `pyramid` が使う値)。合わせて 819,200 通り。
  - 調べたこと: A1-2 の規則(丸めた色で 70 以上のうち WCAG の比が大きいほう。無ければ差が大きいほう)で選び、丸めない色での差を測った。
- **入口ごとの作る関数**(実行、metafile): round 1 の表に加え、`lib/spec-edge.ts`、`lib/pptx-edge.ts`、`lib/pptx-deck-edge.ts`、`lib/spec-selective-node.ts`、`lib/spec-selective-edge.ts`、`lib/markdown-it.ts`、`lib/vitepress.ts`、`lib/png.ts`、`lib/html-overlay.ts`、`lib/emit-html.ts`。
- **`package.json` の `exports`**(読んだ): `./pptx` → `./dist/lib/pptx/selective.js`、`./spec/edge` → `spec-edge.js`、`./pptx/edge` → `pptx-edge.js`、`./pptx/deck/edge` → `pptx-deck-edge.js`、`./spec/selective/node` → `spec-selective-node.js`。

## 指摘

### N1(Major): 丸めた色だけで選ぶと、描いた SVG の検査(丸めない)で断られる。`pyramid` は後退する

- 根拠:
  - A1-2 の規則は、「`#rrggbb` に丸めた塗りの色」に対して 70 以上の側を選ぶ。さらに「D3 の `pyramid` の選び方も、同じく丸めた色で測るように揃える」と書く。
  - 一方で、描いた SVG の検査(`lib/svg-lint.ts:23,98,107`)は、`fill-opacity` を丸めずに合成した色で測る。spec の描画後の検査(`lib/spec-render-checks.ts`)でも、`svg-diagram lint` でも、この結果は `errors` になる(`lib/spec-result.ts:144-149`)。
  - 総当たりの結果(819,200 通り)では、丸めた色で 70 以上だが、丸めない色では 70 未満になる文字を選ぶ組が **52 件**あった。

    ```
    #ffffff dark op=0.6  #00dd66  丸め 70.02 / 丸めない 69.81(もう一方の text は 133.0)
    #ffffff dark op=0.5  #00eedd  70.39 / 69.95(132.6)
    #ffffff dark op=0.5  #33ff00  70.02 / 69.97(133.0)
    #ffffff dark op=0.55 #11dd99  70.18 / 69.99(132.8)
    ```

  - このうち `pyramid` の不透明度(`SHADES`: 1.0、0.8、0.65、0.5、0.35、0.15)の組が **15 件**ある。U2a の `pyramid` は丸めない値で選ぶので、`svg-lint` に対しては 0 件。揃えると後退する。
  - 一方で、**両方の測り方で 70 以上**になるトークンが無い組は 0 件だった。両方で満たすトークンは常にある。
- 直し方:
  - 規則を次のようにする。「`bg` / `text` のうち、丸めた色(`charts-verify`)と丸めない色(`svg-lint`)の**両方**で輝度の差が 70 以上のもの。両方が当てはまれば WCAG の比が大きいほう。どちらも当てはまらなければ、2 つの差の小さいほうが大きいもの」
  - `pyramid` も同じ関数にする。
  - 46 行目の例(`#33bb00`)は残し、上の `#00dd66`(白、暗い側、0.6)もテストに置く。

### N2(Major): 表と A1-3 の `./pptx` が実物と違い、受け入れの検査が互いに食い違う

- 根拠:
  - `package.json` の `"./pptx"` は `./dist/lib/pptx/selective.js`、つまり `renderBandsPptx` で、帯を直接受け取る入口そのもの。
  - ところが A1-1 の表の 3 行目は、`./pptx` を「全部入り。中に持つ」とし、A1-3 は「`./render`、`./browser`、`./spec`、`./pptx` には入る(`include` で確かめてよい)」と書く。
  - 同じ A1-3 は、「PPTX の選択描画の例の `exclude` に `'brand-palette.js'`」とも書く。`Selective PPTX` などの例は `./pptx` を読む。
  - このため、実装者が `./pptx` に `include` を書けば `exclude` と矛盾する。また、`renderBandsPptx` に作る関数を入れれば、表の 4 行目と矛盾する。
  - 全部入りの PPTX にあたるのは、CLI(`pptx-diagram.ts`)と `./pptx/edge`(`lib/pptx-edge.ts`。metafile で 3,565 バイト入る)。
- 直し方:
  - 表の 3 行目の `./pptx` を `./pptx/edge`、`./pptx/deck/edge`、`./spec/edge` と PPTX の CLI に置き換える(下の m-b)。
  - `./pptx` は 4 行目(選択肢で受け取る)に入れる。
  - A1-3 の `include` の並びも同じに直す。

### N3(Major): U2b の設定ファイルの `palette` を、`./markdown` の経路でどう解決するかが無くなった

- 根拠:
  - 表の 2 行目は、`./markdown` と `./remark` を「持たない。`diagram()` が解決済みの配色を渡すので要らない」と言い切る。A1-3 は「U2b の spec と設定の `palette` は A1-1 の表のとおり」と書く。
  - ところが `.svg-diagram.json` は `lib/load-source.ts:30` の `applyConfig(define(), config)` で、`diagram()` の後に当たる。この経路(`lib/markdown.ts` → `render-source-file.ts` → `load-source.ts`)は `./markdown` のバンドルに入る。
  - D1 とオーナーの決定 2 によれば、設定の `palette` は図の `theme` より優先し、`./markdown` で描く図にも当たる。その配色を作る関数は、この経路のどこかに要る。
  - 初版の A1-1 にあった「`.svg-diagram.json` の `palette` をその経路で解決するようになったら、そのとき作る関数を入れる」が、書き直しで消えた。表のとおりに U2b を作ると、設定の `palette` は `./markdown` で使えない。表に反して作る関数を入れると、A1-3 の `exclude`(「`./markdown` と `./remark` も足す」)で落ちる。
  - `deck-render-figure.ts:42`、`deck-render-spec.ts:29`、`spec-render.ts:41` の `applyConfig` も同じ形だが、これらは「中に持つ」側の入口なので問題にならない。
- 直し方: 次のどちらかを書く。
  - (a) 表の 2 行目を「U2a では持たない。U2b で設定の `palette` を `applyConfig` で解決するとき、`./markdown` には入る。`exclude` は U2b で外す」にする。
  - (b) `applyConfig` が作る関数を受け取る形にする。ただし Node の `./markdown` は利用者が関数を渡す口を持たないので、実際には (a) になる。

### m-a(Minor): spec の選択描画の「最初に `paletteMaker`」は、spec の検査の流れと合わない。設定から来た `palette` に `theme` を渡すと D1 に反する

- 根拠:
  - spec の検査は、`lib/spec-selective.ts:127-129` の `assemble()` が、JSON schema の検査を含む誤りを `issues` に**まとめて**集め、`SpecError` で一度に返す。`validateSpec`(`:109`)も同じで、MCP の `check_diagram` とデッキの検査(`pptx-deck-selective-edge.ts:16`)が使う。
  - このため、「値の形にかかわらず、**最初に** `paletteMaker` が要る。形などの検査はその後(作る関数の中)」は、spec では成り立たない。`palette` の形の誤りは、U2b で schema に入れれば、作る関数の有無にかかわらず schema の検査で出る。
  - 一方で `theme` との併用は、作る関数の中で調べることになっている。すると、作る関数が無い `validateSpec` は「`paletteMaker` を渡せ」だけを返し、`theme` との併用を報告しない。
  - `paletteMaker(input, appearance, theme)` は `theme` があると誤りにする。ところが D1 では、設定ファイルの `palette` は図の `theme` より優先し、誤りにしない。spec の選択描画で設定の `palette` を解決するとき、図の `theme` をそのまま渡すと、D1 に反して断られる。
- 直し方: spec の経路について、A1-1 に次の 2 文を書く。
  - 「spec では、作る関数が無いことを `/palette` の 1 件の issue として、ほかの検査の issue と並べて返す。`theme` との併用は、作る関数の外(`assemble`)でも調べる」
  - 「設定から来た `palette` には `theme` を渡さない(`undefined`)」

### m-b(Minor): 表に無い入口がある

- 根拠(metafile、A1-1 の試しの形):
  - `./spec/edge`(`spec-edge.ts`)、`./pptx/edge`(`pptx-edge.ts`)、`./pptx/deck/edge`(`pptx-deck-edge.ts`)は、作る関数を持つ(3,565〜3,566 バイト)。どれも `check-package-bundles.ts` に例がある(`:292`、`:303`、`:315`)。
  - `./spec/selective/node`(`spec-selective-node.ts`)は持たない(U2a の 100,323 → 試し 96,771)。
  - 表には、このどれも無い。
- 直し方:
  - 3 行目に `./spec/edge`、`./pptx/edge`、`./pptx/deck/edge` を足す。
  - 5 行目に `./spec/selective/node` を足す。
  - 持たない入口(`./html`、`./html/overlay`、`./png`、`./markdown-it`、`./vitepress`、`./zip`)は「`palette` を受け取らない」と 1 行で書いておくと、実装者が迷わない。

### m-c(Minor): A1-2 の受け入れ条件の 1 つ目が、同じことを言い直しているだけで、合否が決まらない

- 根拠:
  - 「選んだ文字が『丸めた色で輝度の差 70 以上』になる組で、検査の誤りが 0 件」は、選んだ時点で 70 以上の組だけに限って誤りが 0 と言っている。丸めた検査について見れば、条件が自分自身を確かめているだけになる。
  - 「どちらも 70 に届かない組は、件数を PR に書く」は、件数の合否を決めていない。今回の総当たりでは、この件数は 0(両方の測り方でも 0)なので、0 を確かめる条件にできる。
  - 「各部品が使う不透明度」も、値を挙げていない。実際の値は有限で、次のとおり。
    - `shadeOps` の各段(`charts-base.ts:252-255`)
    - `r1()` で丸めた 0.1〜0.9(`charts-multi.ts:212`、`charts-cluster.ts:70`)
    - `treemap` の 0.1・0.2・0.3(`charts-treemap.ts:153`)
    - `pyramid` の `SHADES`
- 直し方: 条件を次のように書き直す。
  - 「`main` 4096 × `base` 5(`test/brand-palette.test.ts:6`)× 明暗 × 上の不透明度のすべてで、選んだ文字が、丸めた色と丸めない色の両方で 70 以上(違反 0 件)」
  - 不透明度の集合は、コードから組み立てる。

### n-a(nit): `paletteMaker` の引数の型が、「値の形にかかわらず」と合わない

- 根拠: 型は `(input: BrandPaletteInput, …)` だが、A1-1 は、`palette` が `null` や文字列でもまず作る関数に渡し、作る関数が形を調べると書く。
- 直し方: 引数を `unknown`(または `BrandPaletteInput | unknown`)とし、「形は作る関数の中で調べる」に合わせる。

### n-b(nit): `#33bb00` のテストの条件を具体的にする

- 根拠: `heatmap` で不透明度 0.7 が出るのは `levels: 5` だけ(`shadeOps(5)`。`levels` は 3〜6)。`base` も書かれていない。
- 直し方: 「白の `base`、`appearance: 'dark'`、`levels: 5`」と書く。

## 判定

converged: no (Blocker 0 / Major 3 / Minor 3 / nit 2)
