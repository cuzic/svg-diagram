# ADR 0151 レビュー(Opus、1 回目)

## 対象

`docs/adr/0151-em-mark.md`(ブランチ `docs/adr-mark-hr-icons`、dbeced7d)。

読んだコード:

- 強調: `lib/rich.ts`(`em`・`richOf`・`cellTextOf`・`assertSolidText`・`richBoxFields`)、`lib/types/text-bands.ts`(`Span`・`Styled`・`WrappedRun`)、`lib/dsl/box.ts`・`banner.ts`・`caption.ts`・`group.ts`・`stat.ts`・`swimlane.ts`、`lib/dsl/rewrite.ts`(`transform`)、`lib/frame-styles.ts`
- 配置: `lib/layout-text.ts`(`styledAtoms`・`lineSpans`・`lineWidth`・`layoutBoxContent`)、`lib/wrap.ts`、`lib/layout-table.ts`(`CODE_PAD`)
- 描画: `lib/emit-common.ts`(`spanTspans`・`renderTextRuns`)、`lib/emit-table.ts`(`codeLines`)、`lib/html-text-runs.ts`、`lib/html-table.ts`、`lib/pptx/text.ts`(`runXml`・`paragraphsOf`)、`lib/pptx/table.ts`、`lib/pptx/slide-core.ts`(PPTX の色の直し)、`lib/emit-svg-core.ts`(`data-palette-*`・`data-tone-colors`)
- 検査: `lib/legacy-core.ts`(`textContrast`・`colourOnlyEmphasis`)、`lib/svg-lint.ts`、`lib/spec-result.ts`(`lintMessages`)、`lint-svg.ts`(`off-token-color`)、`lib/tokens.ts`(`PALETTE`・`DARK_OF`・`ALLOWED_COLORS`・`DARK_COLORS`・`paletteMapOf`・`THEMES`)
- テスト: `test/rich.test.ts`、`test/dark-theme.test.ts`、`test/colour-tones.test.ts`

試し(リポジトリの外の一時ディレクトリ。コミットしない):

1. `lib/tokens.ts` の `wcagRatio`・`darkOf` で、背景の 2 つの表と、テーマごとの `accent`、地と `soft` の比を測り直した。
2. 今の main で、`box({title: ['見出し ', em.danger('危険')]})`(文書の図)を `renderDiagram` にかけ、`a11y-color-only-emphasis` が出るか、`em.danger(em.b('危険'))` に直せるかを見た。
3. `geometryChecks`(`lib/svg-lint.ts`)に、地の `<path>` を行の中心に敷き、同じ行の別の所に `em.danger` の `tspan` を置いた `<text>` を、明暗の両方で渡した。

| 測ったもの | 結果 |
| --- | --- |
| 背景の明・暗の表(地 4 色 × 文字 4 色、対ページ、L*) | **すべて ADR と一致**(12.47・13.07・9.37・13.21 …、暗い 13.27〜6.90、対ページ 1.06〜2.03) |
| テーマごとの `accent`(`teal` 4.77・`amber` 3.76 など) | ADR と一致 |
| 地 `#fde68a` と `soft`(blue / teal / amber) | 1.01 / 1.04 / 1.01。暗い地 `#4a4114` と暗い `soft` は 1.19〜1.27、暗い `code` とは 1.56 |
| `#9a9a9a` の本文: 対ページ / 対暗い地 | 6.18 / 3.63(ADR と一致) |
| 試し 2: 太字の題の `em.danger('危険')` | **`a11y-color-only-emphasis` が出る**。直し方の `em.danger(em.b('危険'))` は「em.b() has no effect here」で throw |
| 試し 3: 暗い見た目、地が中心に掛かる行に `em.danger`(`#f05252`) | **`low contrast: "赤" (rgb(240, 82, 82) on rgb(74,65,20))`、輝度の差 67**。明るい見た目では出ない |

## 結論

背景のコードの読みと、コントラストの数は正確だった(試し 1)。地を敷く描き方を表のセルのコード(ADR 0138)に倣う作りも、SVG・HTML・PPTX のどれでも素直に乗る。地の無い図のバイト列が変わらないことも、`richOf` と `lineSpans` の条件に `mark` を足すだけなら保てる。Blocker は無い。Major は 3 つで、どれも D4(検査)の「変えない」「通る」の読みが、今のコードで当たらない所:

- 太字の run(箱の題・banner の見出し・group の題)では、D4 の `a11y-color-only-emphasis` が地の語句に必ず出て、勧める直し方(`em.b()` の併用)は throw する。
- 描いた後の検査(`lib/svg-lint.ts`)は、暗い見た目で、地が中心に掛かった行の `em.danger` を地の上の文字として判じ、**誤り**(`build` を止める)を出す。
- ブランドの palette の図では、地の色が `off-token-color` になり、`build`(既定で `--strict`)が止まる。

## 指摘

### M1(Major): 太字の run の地に `a11y-color-only-emphasis` が出て、直し方が throw する

- 節: D4(`a11y-color-only-emphasis`)、オーナーの決定 4、U1(検査)
- 問題: `colourOnlyEmphasis`(`lib/legacy-core.ts:166-178`)は、span の `bold` だけを見る(`!sp.bold`)。`richOf` は、run が太字でも span に `bold` を付けない(`push` の `bold` は部品の `em.b` だけから来る)。そして太字の run の中の `em.b()` は throw する(`lib/rich.ts` の「em.b() has no effect here, the text is already bold」)。試し 2 のとおり、今でも太字の題の `em.danger('…')` は警告が出て、直し方の `em.danger(em.b('…'))` は throw する(今ある不具合)。D4 は地を同じ規則で数えるので、`box` の `title`、`banner` の `headline`、`group` の題、`lines` の `{bold: true}` の行に `em.mark('…')` を書くと、**直しようのない警告**が出る。`em.mark` は見出しに使いたくなる部品なので、今より踏まれやすい。
- なぜ大事か: 文書の図の作者は、`accept` で黙らせるか、地をやめるしかない。U1 の「`em.mark(em.b('x'))` では出ない」も、太字の run では書けない。
- 直し方: D4 に「run が太字(`run.weight === 700`)の span は、`em.b()` を併用したものとして数える」と書く(同じ行で今の `em.danger` の不具合も直る)。U1 に「`box({title: ['a ', em.mark('b')]})` で `a11y-color-only-emphasis` が出ない」「`box({body: ['a ', em.mark('b')]})` では出る」を足す。決定 4 の (a) の説明にも、太字の run を除くことを書く。

### M2(Major): 暗い見た目で、地の掛かった行の `em.danger` を描いた後の検査が誤りにする

- 節: D4(描いた後の検査「変えない」)、背景の「描いた後の検査」の行、U1
- 問題: `lib/svg-lint.ts` は、`<text>` 全体の箱の中心で地を 1 つに決め(`:144`)、色の違う `tspan` をすべてその地で判じる。地の `<path>` が中心に掛かると、同じ行の**地の外の** span も地の上として見る。暗い見た目では `danger`(`#f05252`)と地 `#4a4114` の輝度の差が 67 で、70 を割る(試し 3)。この結果は `lintMessages` の `errors` に入り(`lib/spec-result.ts:201`)、`build` が走らせる `lint-svg.ts` を落とす。`em.danger` と `em.mark` は入れ子にはできないが、同じ行に並べるのは普通の書き方(`['…', em.mark('語句'), ' と ', em.danger(em.b('危険'))]`)。`bodyTone: 'danger'` の run の地の無い文字(`<text>` の `fill`)も同じ。`appearance: 'auto'` の暗い側(`lint-svg.ts` が別に見る)でも出る。ADR は lint を「地を見落とすことがある」としか書いておらず、誤検知の向きを見ていない。
- なぜ大事か: 正しく描けた図が、暗い見た目でだけ `build` で止まる。作者には理由が分からない(地の外の字が「地の上で読めない」と言われる)。
- 直し方: 地のある行は span ごとに `x` を持つ(D3)ので、lint が `tspan` ごとの箱(`placeRuns` が返す)の中心で地を決めるように、`lib/svg-lint.ts` を 1 か所直す、を D4 に書く(地の外の span はページ、地の上の span は地で判じる。行の一部の地を見落とすことも同時に直る)。lint を変えない道を残すなら、地のある行の地の外の span の色と地の組がどれも差 70 以上になることを、組み込みの明暗とブランドの palette で確かめる、と書く(今は暗い `danger` で割るので、この道は閉じている)。U1 に「`appearance: 'dark'` と `'auto'` で、地と `em.danger(em.b(..))` が同じ行にある図が `lint-svg` を通る」を足す。

### M3(Major): ブランドの palette の図で、地の色が `off-token-color` になる

- 節: D2(足す所)、D4(「地の `<path>` はトークンの色なので `off-token-color` を通る」)、U1(色)
- 問題: ブランドの palette の図は、`lint-svg.ts:165-168` で、許す色が `data-palette-light` / `-dark`(ブランドのトークン 8 つ)と `data-tone-colors` だけになり、`ALLOWED_COLORS` は見ない(`brand !== undefined || …`)。`c1`〜`c6` は、`lib/emit-svg-core.ts:98-99` が描いた色を `data-tone-colors` に足すので通る(`test/colour-tones.test.ts:187` が守る)。D2 は地の色を `PALETTE`・`DARK_OF`・`ALLOWED_COLORS`・`paletteMapOf` の暗い表に足すと書くが、この `data-tone-colors` の行が無い。そのままだと、ブランドの palette の図で `em.mark` を使うと `off-token-color` の advisory が出て、`build` の既定(`--strict`)では落ちる。
- なぜ大事か: D4 の「通る」が、ブランドの palette の図では当たらない。ブランドの palette は文書の図の主な使い方の 1 つ。
- 直し方: D2 の足す所に「`lib/emit-svg-core.ts` の `data-tone-colors` に、ブランドの palette の図で描いた地の色(明暗)を、`COLOUR_TONE_COLORS` と同じく足す」を加える。U1 の色の項目に、`test/colour-tones.test.ts:187` に倣い「ブランドの palette の図(明・暗)で地を描き、`lint-svg.ts` に `off-token-color` が出ない」を足す。

### m1(Minor): 断る所が `box`・`banner`・`swimlane` の外で漏れる

- 節: D1(断る所)、U1
- 問題: `assertSolidText` を呼ぶのは `box`・`banner`・`swimlane`・`rewrite.ts:63`(`transform` で箱のトーンを変えたとき)の 4 か所で、しかも今は `isSolidTone` だけを見る(`c1`〜`c6` は見ない)。D1 の「`assertSolidText` と同じ所で」を文字どおりに作ると、次が漏れる: (1) `stat({tone: 'c1'})` や `stat({tone: 'solid'})` のラベル(`lib/dsl/stat.ts` は `assertSolidText` を呼ばない)。(2) プロジェクトの `frameStyles` の `header: 'band'`(`lib/frame-styles.ts:91` が group の作られた後に入れる)。group() の時点の検査では見えず、帯の色の文字(`ink`)が黄色の地に乗る。`textContrast` は帯の題を `ink` と `bandFill` だけで見る(`lib/legacy-core.ts:143-146`)ので、検査でも見つからない。
- なぜ大事か: 地が塗りに紛れる、または白い字が黄色の地に乗る図が、検査を通って出る。
- 直し方: D1 に、断る検査を `assertSolidText` の中に(`ownsFillText` で)置き、`stat` からも呼ぶこと、`frame-styles.ts` の `header: 'band'` を入れる所(`:91-92`)でも題の span の `mark` を断ること、を書く。U1 に `stat({tone: 'c1'})`・`transform` で `c1` にした箱・`frameStyles` の `header: 'band'` の 3 つの throw を足す。

### m2(Minor): `richOf` が span を返す条件にも `mark` が要る

- 節: D1(平らにした後)
- 問題: D1 は「隣どうしをまとめる条件に `mark` を足す」と書くが、`richOf` は最後に `out.some(sp => sp.bold || sp.tone)` のときだけ `spans` を返す(`lib/rich.ts:102`)。ここに足さないと、`['a ', em.mark('b')]` は span を失い、地が出ない。`layoutBoxContent` も `run.spans && atomLines` のときだけ `lineSpans` を作る(`lib/layout-text.ts:128`)。`nowrap` の run(`stat` の値など)は `lineSpans` を持たないので、地を書いても黙って消える。
- 直し方: D1 に `richOf` の返す条件を書く。`nowrap` の run に地がある場合は throw にするか、`lineSpans` を作る、のどちらかを書く(`stat` の値は文字列なので、今は `lines` の `nowrap` だけが該当)。U1 の `richOf` の項目に「`['a ', em.mark('b')]` が `spans` を返す」を足す。

### m3(Minor): PPTX で、行末に戻した空白に地が付く

- 節: D3(PPTX)
- 問題: `paragraphsOf`(`lib/pptx/text.ts:47-50`)は、左寄せの行末に `breakSpaces` で戻した空白を、その行の最後の span の run に付ける。最後の span が地なら、空白にも `<a:highlight>` が付き、地が 1 字ぶん右に伸びる。表のセルは同じ所で「行末の空白は地にしない」としている(`lib/pptx/table.ts:52`)。
- 直し方: D3 の PPTX に「行末に戻す空白は、地の無い別の run にする(`lib/pptx/table.ts` と同じ)」を書く。U1 の PPTX に、地で終わる左寄せの行の空白が地の外にあることを足す。

### m4(Minor): 地を行ごとに文字の直前に描くと、前の行の文字の後に図形が来る

- 節: D3(SVG「その行の `<text>` の前に描く」)
- 問題: 行ごとに `<path>` → `<text>` と並べると、2 行目の地は 1 行目の文字より後に描かれる。描いた後の検査の「文字の後に描いた図形が文字を覆う」(`lib/svg-lint.ts:212-227`、3px × 3px かつ 30px² 以上)は、今の寸法(地の上端は基線 − 文字の大きさ、行の間 1.4 倍)なら掛からないが、字の下がり(descent)の大きいフォントや、`canvas` の `minText` 10px(`MIN_TEXT_ABSOLUTE`)では余裕が 0 になる(10px で地の高さ 14、行の間 14)。表のセルのコードは、セルの地をすべて先に描いてから文字を描く(`lib/emit-table.ts:30-40`)。
- 直し方: D3 を「その run(または箱)の地をすべて、文字より先に描く(`codeLines` と同じ)」に直す。D2 の「14px 以上なら重ならない」は「10px(`MIN_TEXT_ABSOLUTE`)で接し、それより上では重ならない」に直す。

### m5(Minor): `PALETTE` に足すと型と `THEMES` に触れる

- 節: D2(足す所「`PALETTE`(か `MARK` という定数)」)
- 問題: `PALETTE` は `Palette` の型を持ち、`THEMES` は `PALETTE` の中の `accent` を持つ値をテーマとして拾う(`lib/tokens.ts:323`)。`PALETTE_TOKEN_KEYS` はブランドの palette が差し替えるキーの表。地をここに入れると、型・ブランドの palette の差し替え(D2 は「差し替えで変わらない」と言う)・`ALLOWED_COLORS` の作り方の 3 つに触れる。
- 直し方: D2 で `MARK = {light: '#fde68a', dark: '#4a4114'}` のような別の定数に決め、`DARK_OF`・`ALLOWED_COLORS`・`paletteMapOf` の暗い表(`COLOUR_TONE_DARK` と同じ所)・`data-tone-colors`(M3)に足す、と書く。

### n1(nit): 背景の `c1` の表の「灰色の L*」

`c1` の L* 89.6 は `COLOUR_TONE_COLORS` の注と同じで、正しい。地と `accent` の箱の塗りの比 1.01 は blue と amber で、teal は 1.04。「1.01〜1.04」と書く。

### n2(nit): HTML の地の高さは SVG と少し違う

HTML の地は `line-height`(ascent + descent)に `box-shadow` の 2px が上下にも付くので、SVG の「文字の大きさ + 4」とは一致しない(表のセルのコードも同じ)。D3 の HTML に「高さは SVG と近似」と書けば足りる。

## オーナーの決定の推奨について

- 1(地の色): (a) でよい。試し 1 で数を確かめた。M3 と m5 のとおり、足す所を直す。
- 2(地の上の文字の色): (a) でよい。(b) の数(4.33・3.59〜3.76・2.93)も正しい。
- 3(形): (a) でよい。
- 4(色だけの強調として数えるか): (a) でよい。ただし M1 のとおり、太字の run を除くことを (a) の説明に足す。除かないなら (b) のほうがよい(直せない警告になるため)。

推奨を変えるものは無い。決定 4 の (a) に条件を 1 つ足す。

## 判定

収束していない(Blocker 0 / Major 3 / Minor 5 / nit 2)
