# PR #546 レビュー(round 3)

対象: `feat/palette-u2a` @ 8e3eaca3(main の取り込み be999b23 + A1 の実装)。仕様は ADR 0091 追補 A1 と、PR のタスク仕様 2 件(2 件目で JSON spec の `palette` は U2b)。

## 結論

A1-1・A1-2・main の取り込みに、仕様からの逸脱や誤りは見つからなかった。指摘は、テストの穴が 1 件(Minor)と、小さな改善 3 件(nit)。PR 本文のバンドルの数字は、ブラウザ用のバンドルで全行が手元の計測と一致した。Node 用の 6 行だけが 22〜44 バイト違うが、環境による差で、超過の判定は変わらない。

## 確かめたこと

作業は scratch の worktree で行った(head、be999b23、main 790ba818、基点 176e9a36、U2a 367e97f9)。

### A1-1

- **値としての読み込み**(読んだ): `lib/brand-palette.ts` を値で読むのは `lib/dsl/diagram.ts` と `lib/palette.ts` だけ。`core.ts` と `tokens.ts`、`types/core.ts` は型だけ。`spec-selective.ts` は読まない。`legacy-core.ts` の `fullServices` に `paletteMaker` は無い。`legacy-core.ts` は main から `detachData` を `dsl/diagram.ts` から値で読むが、`./markdown`・`./remark` の metafile に `brand-palette.js` は無い(下)。
- **入口ごとの metafile**(実行。`check-package-bundles.ts` の写しで、サイズの判定だけを記録に置き換え、esbuild の `bytesInOutput` も出した。464 件を計測): `brand-palette.js` が入るのは `./browser`、`./spec`、`./spec/edge`、`./pptx/edge`、`./pptx/deck/edge`、`Palette`、Node の `.`、`./render` の `renderSpec` だけ。Core、Box、`./html/bands`、Selective HTML の各例、Selective PPTX の各例、`./markdown`、`./remark` には入らない。ADR の表のとおり。
- **誤りの順序と文**(実行): `prepareBands` は、`palette` が `undefined` でも `false` でもなければ、最初に `paletteMaker` の有無を見る。文は ADR のとおり(`renderBands:`、`renderBandsHtml:`、`renderBandsPptx:`)。`palette: false` では作る関数を呼ばない。`theme` との併用の検査を `paletteMaker` の検査より前に置く変異は、3 入口のテストで落ちる。
- **`./palette` の入口**: `package.json` の `exports`、`test/package.test.ts`、検査の分類(`Palette` の例が `svg-diagram/palette` を読むので「ブラウザ描画」に入る)がそろっている。`Palette` の上限は実測 + 300(82,542 / 104,561。実測 82,242 / 104,261 は手元と一致)。`./markdown`・`./remark` の `exclude` を Node の例でも検査するようにした変更も正しく効く。
- **Core が作る関数を値で読む変異**(実行): `core.ts` で `paletteMaker` を値で読み、`opts.paletteMaker ?? paletteMaker` と使う形にすると、Core のバンドルに `brand-palette.js`(3,540 バイト)が入り、43,702 バイトになる。Core の `exclude` で落ちる。
- **browser の経路**(実行): main で `renderInBrowser` が `renderBrowserDiagramWithCore` に移ったが、`detachData` は `palette` を残す。`#06c755`・白・`dark` のヒートマップを `renderInBrowser` で描くと、`verdict.ok` が true で、「58%」は `dark.text` で描かれた。

### A1-2

- **選ぶ関数**(`lib/shade-ink.ts` を読み、独立に実装し直して総当たり): 丸める前と丸めた後の両方で 70 以上を候補にし、比は丸めた色で比べ、同じなら `bg`、候補が無ければ差の小さいほうが大きいトークン。ADR のとおり。
- **696,320 組の総当たりをやり直した**(実行、`r3-sweep.mts`)。混色・丸め・BT.601・WCAG はライブラリを使わず自前で計算した。不透明度は部品が出しうる値を数えた。`shadeOps(1..6)` と、`r1(0.1+0.8t)`・`r1(0.12+0.78t)` を t で 1,001 点ずつ、`treemap` の 0.1〜0.3、`SHADES` を合わせて 17 種で、PR の数と同じになった。結果は、候補が無い組 0、選んだ文字が片方の測り方で 70 未満 0、両方が候補のときに比の大きいほうを選ばない組 0、比が同じで `bg` を選ばない組 0。
- **描画全体での確認**(実行、`r3-e2e.mts`): `main` 216 色 × D5 の `base` 5 種 × 明暗の 2,160 図を描いた。各図にヒートマップ(`levels` 3〜6)、積み上げ(系列 1〜6)、`pyramid`(6 段)を入れた。head では `verdict.problems` のコントラスト 0 件、`geometryChecks` の contrast 0 件。対照として be999b23(A1 の前)では 106 図と 108 図が断られるので、この計測は差を検出できる。
- **PPTX の表**(読んだ・変異): `heatGrid` は `tableSrc` の `[op, ink]` を使い、計算し直さない。計算し直す変異は「58%」のテストで落ちる。
- **配色の無い図は 1 バイトも変わらない**(実行): be999b23 と head で、examples 209 例の SVG と PPTX(スライドの XML と画像の SVG)のハッシュ、`renderBands` / `renderBandsPptx` で描いたヒートマップ + `pyramid`(明・暗)の SVG とスライドの XML が、すべて一致した。
- **変異**(実行。2 つのパレットのテストファイルに対して): 丸める前だけ、丸めた後だけ、PPTX で計算し直す、比が同じとき `text`、選択の描画で `shadeColors` を渡さない、`pyramid` を A1 前の関数に戻す、の 6 つはどれも落ちる。落ちなかったものは下の m1 と n1。

### main の取り込み

- `lib/layout-core.ts` の衝突の解き方は正しい。main の `layoutBands(services, d, …, routing, lines)` で、`toneEnv(d.tones, d.palette)` だけが変わっている。高さの上限(`maxHeight` → `fitLineScale`)と経路のメモ(`routing`)は、同じ `data` で配置し直すので、配色も同じものを使う。`toneEnv` は配色ごとに `WeakMap` に覚えるので、何度配置し直しても同じ環境が返る。配色で幾何は変わらないので、経路のメモと作業の予算に影響は無い(読んだ)。
- `core.ts` の main 側の変更(`maxHeight` を `layout` に渡す)と palette の変更は別の行で、両方残っている。`legacy-core.ts` の main 側の変更(`renderBrowserDiagramWithCore`)も上のとおり配色を保つ。
- テスト(実行): `tsc -p .` と `biome lint .` は通った(この worktree では pnpm の依存の確認が止まるので、直接実行した)。関連する 35 ファイル(686 件)は全件通過、4 件スキップ。full suite の結果は末尾の「実行環境の注記」に書いた。

## 指摘

### m1(Minor): グラフの文字色を明暗のどちらの配色で選ぶかが、テストで固定されていない

- 根拠(実行): `lib/selective-chart.ts:26` の `isDarkAppearance(appearance) ? 'dark' : 'light'` を `'light'` に変えても、`'dark'` に変えても、`brand-palette.test.ts` と `brand-palette-render.test.ts` の 66 件はすべて通る。`lib/core.ts:278` で `PublicEnv` に `appearance` を渡さない変異も通る。`'light'` に変えた形では、ほかのテスト(package とバンドルを除く 4,650 件)にも配色に関わる失敗は出なかった。
- 同じ `'light'` の変異で上の 2,160 図を描くと、99 図が `chart` の検査と `geometryChecks` の両方で断られる。最小の例は、`#000066`・`base: '#ffffff'`・`dark` の `heatmap(['r'], ['c'], [[3]], {levels: 6, min: 0, max: 5})`(不透明度 0.55)。正しくは `text` を選ぶが、変異では `bg` になり、DSL でも `renderBands` でも、`chart` の検査と `geometryChecks` で 1 件ずつ断られる(`delta=68`)。
- `'dark'` に変える変異(明るい図で暗い側の配色を使う)では、試した例で検査に断られるものは無かった。それでも選ぶトークンは変わる。たとえば `#99ffcc`・白・`light`・`levels: 3` の 0.5 で、`text` が `bg` になる。
- テストにある 3 つの暗い例(`#06c755`・`#33bb00`・`#00dd66`)は、どちらの側の配色で選んでも同じトークンになるので、この配線を確かめていない。
- 直し方: 上の 2 例をテストに足す。`#000066`・白・`dark`・`levels: 6` の 0.55 のセルは、`on.ink` が `'text'` で、`verdict.problems` と `geometryChecks(svg).contrast` が空であること。`#99ffcc`・白・`light`・`levels: 3` の 0.5 のセルは `on.ink` が `'text'` であること。1 例は `renderBands`(`paletteMaker` を渡す選択描画)でも描けば、`core.ts` の `appearance` の受け渡しも固定できる。

### n1(nit): 選ぶ関数の細部 2 つが、テストで固定されていない

- 根拠(実行): (a) 両方が候補のときの比を、丸める前の色(切り捨て)で測る変異と、(b) 候補が無いときに差が同じなら `text` を選ぶ変異は、どちらも 66 件すべてで通る。実装が正しいことは、独立に作り直した総当たりで確かめた(比の選び方の誤り 0)。(b) は D5 の 5 種の `base` では起きない(候補なし 0 件)。
- 直し方: `shade ink uses …` のテストに 2 行足す。(a) は、丸める前と後で比の大小が入れ替わる組。(b) は、候補が無く差が同じ組(たとえば `bg` と `text` が混色から同じ距離にある組)で `'bg'` を確かめる。

### n2(nit): バンドルの `Palette` の例が、配色が効いたかを見ていない

- 根拠(読んだ): `scripts/check-package-bundles.ts:865` の `Palette` は `draw: true` だけで、`Spotlight`(`band.dim`)や `Slide fill`(`fontScale`)のような、その機能が働いたかの確認が無い。`paletteMaker` がバンドルで別の実体になっても、`brand-palette.js` が含まれていれば通る。
- 直し方: `if (name === 'Palette') assert.match(result.svg, /fill="#…"/)` のように、`{main: '#0f766e'}` から作られる `soft` か `accent` の色が SVG に出ることを 1 行足す。

### n3(nit): PR 本文の表の「基点」が今の main ではない

- 根拠(実行): main(790ba818)も同じ方法で 462 件計測した。main の上限超過は 0 件で、226 件の超過はすべてこの PR の分。ただし基点の `176e9a36` と main では大きさが違い、main のほうが少し小さい。Core は 38,445 と 38,363、`./markdown`(esbuild、Node)は 970,563 と 970,143(手元の値)、`pnpm bundle-size` の `./browser` は 1,140,184 と 1,139,736。
- そのため、main に対する配色の分は本文の「基点 → A1 後」の差より大きい。Core は +1,586(本文から読むと +1,504)、`./markdown` は +2,120(同 +1,700)、`./browser` は +5,794(同 +5,346)。esbuild の全項目で、main → head の増え方の中央値は +1,603、最大は +5,907。上限と超過の列は正しいので、どの入口が超えるかの判断は変わらない。引き上げ幅を決めるときに、増えた分を少なく見積もるおそれがある。
- Node の 6 行(`./render`、`./markdown`、`./remark` の esbuild と Vite)は、どの版でも手元より 22 または 44 バイト大きい。基点・A1 後の両方で同じだけずれているので、一時ディレクトリの長さなど、環境による差と見られる。
- 直し方: 表に「main 790ba818」の列を足すか、「基点は U2a の分岐元。main の取り込みで Core は −82 バイトなど」と 1 行添える。Node の行には「環境により数十バイト変わる」と注記する。

## 注記(数えない)

- **D5 以外の `base`**(実行、`r3-sweep.mts wide`): `base` を 4096 色から 37 おきに 111 色とり、そのうち `generatePalette` が受け付ける 34 色で同じ総当たりをした。候補が無い組は 4,735,044 組中 46,970 組あった(例: `base: '#00ddee'`、`main: '#000000'`、`light`、0.35・0.4)。この組は今までどおり `chart` の誤りで断られる。ただし、16 段の格子(4096 色)のうち輝度(BT.601)が 180 以上で `generatePalette` が受け付ける `base` 739 色では、`main` 4096 色のすべてで、候補が無い組は 0 件だった。起きるのは `#00ddee`(輝度 157)のような色の濃い `base` だけ。ADR の受け入れは D5 の 5 種なので、仕様の範囲内。U2b で設定ファイルから任意の `base` を受け付けるときに、この範囲を書いておくとよい。
- **spec の選択描画の `exclude`**: タスク仕様の 2 件目で U2b に移したとおり、Spec catalog などの例には `brand-palette.js` が入っていない。計測では、どの spec の例にも `brand-palette.js` は含まれていない。

## バンドル

### PR 本文の数字の確かめ

- 上の計測(464 件)で、PR 本文の表(重複を除いて 228 項目)の A1 後の列と上限の列は、ブラウザ用の 222 項目がすべて一致した。超過は 226 件で一致。超過の一覧に漏れは無い。
- 基点の列は、176e9a36 を同じ方法で計測し、ブラウザ用の行がすべて一致した。main 790ba818 も計測し、上限超過は 0 件だった(n3)。U2a の列は Core だけ確かめ、43,521 で一致した。`pnpm bundle-size` の `./browser` も 1,145,530 で一致した。
- 違ったのは Node の 6 行だけで、差は上の n3 のとおり環境による。

### 動作を変えずに減らせるか

試したこと: コミットせず、大きさだけを測った。動かさない形。

`tokens.ts` の配色だけの部分(`paletteMapOf`、配色ごとの `toneEnv` の分岐、`checkPalettePair` とその日本語の文)と、`shade-ink.ts` の `pickShadeInk` を、配色のある図でしか届かない形にすると仮定した。`toneEnv` と `mapOf` の配色の分岐、`inkOnShade` と `pyramid` の `pickShadeInk` の呼び出しを外して、上限の目安を測った(esbuild、metafile)。

| バンドル | main | head | 試した形 | 減る分 | 試した形と上限の差 |
|---|---:|---:|---:|---:|---:|
| Core | 38,363 | 39,949(+1,586) | 38,933(+570) | 1,016 | +469 |
| Box(`renderBands` + `box`) | 77,058 | 78,644(+1,586) | 77,628(+570) | 1,016 | — |
| spec の `table` | 77,996 | 79,576(+1,580) | 78,560(+564) | 1,016 | — |
| spec の `heatmap` | 73,660 | 75,902(+2,242) | 74,324(+664) | 1,578 | +84 |
| spec の `pyramid` | 56,051 | 58,433(+2,382) | 56,687(+636) | 1,746 | +495 |

(Box と spec の 3 例は、検査の例と読み込みが少し違う自前の例で測った。差の比較に使う。)

- 残る +570 の内訳は、`core.ts` +374(`paletteMaker` の確認と誤りの文。文は ADR で決まっている)、`emit-svg-core.ts` +71〜86(`data-palette-*` の属性。lint が読む)、`tokens.ts` +104(`PALETTE_TOKEN_KEYS`、`isDarkAppearance`)など。
- **結論: 動作を変えずに、選択描画のバンドルごとに約 1.0〜1.7KB 減らす余地はある。** ただし、これだけで今の上限に収まるのは無く、Core は約 470 バイト、`pyramid` は約 500 バイト超えたまま。`heatmap` はあと 84 バイト。
- この形にするには、配色の環境と文字色の選び方を、`paletteMaker`(または一緒に渡すもの)から配置・出力・検査まで受け渡す必要がある。`DiagramData.palette` はデータで来るので、DSL・`./markdown`・`./browser` の経路は今のまま中に持つことになる。呼び出す場所(`layout-core`、`emit-svg-core`、`verify-core`、`legacy-core`、HTML、PPTX)に手が入り、`PaletteMaker` の形も変わる。ADR で決めることで、この PR の範囲を超える。
- `./browser` の +5,794(main 比)は、`diagram()` が同期で配色を作るためのもので、ADR の見込みのとおり。ここは減らせない。
- 上限は変えていない。

## 実行環境の注記

- full suite(package とバンドルを除く 4,650 件)は、head のままで 9 件落ちた。内訳は、絵文字と日本語のフォント 3 件、Chromium との幅の一致 2 件、`./browser` の上限 1 件、例の lint 2 件、`layout-*` の件数 1 件で、どれもこの機械のフォントと Chromium によるもの(例の lint は round 2 で基点でも落ちると確かめた)。m1 の `'light'` の変異を入れた実行では 10 件で、増えたのは `dist` の無い worktree で動かした `svg-diagram/render` の 1 件だけ。配色に関わる失敗は無い。CI では、サイズ以外は通っている(PR 本文)。
- 使った scratch のファイル: `r3-sweep.mts`(総当たり)、`r3-e2e.mts`(2,160 図)、`r3-golden.mts`(ハッシュ)、`r3-patch.py`(計測用の写し)、`r3-*-measure.log`(計測の記録)。

converged: no (Blocker 0 / Major 0 / Minor 1 / nit 3)
