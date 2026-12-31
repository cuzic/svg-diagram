# PR #777 review (Opus, round 1)

Blocker 0 / Major 1 / Minor 3 / Nit 4

対象: base `origin/main` @ `b1f96725` … head `feat/em-mark` @ `e4851181`(ADR 0151 U1: `em.mark()`。仕様は `docs/adr/0151-em-mark.md`(決定。オーナーは 1〜4 をすべて推奨どおりに決定)と `0151-opus-review-round1〜2.md`)

## 結論

D1〜D5 の筋は仕様どおりに入っている。確かめたこと:

- `richOf`(D1): `mark` を隣どうしをまとめる条件と `spans` を返す条件に足してある。`em.mark(em.b())` と `em.b(em.mark())` は同じ span、色との入れ子(両方向)と `em.mark(em.mark())` は throw。太字の run(`bold: true` の ctx)でも `em.mark` は受ける。`styledAtoms`・`lineSpans` も `mark` で切る。
- 配置(D3): 地のある run だけ `lineSpans` に `x`・`w`、`lineWs` を持たせ、地の無い run は型も値も今のまま(テストあり)。`fit` の run は `nowrap` で span を持たないので、縮めた大きさで測り直す必要は無い。
- SVG(D3): 地のある行は `x0`(`middle` は `lx - lw/2`、`end` は `lx - lw`)から片ごとに `<tspan x>` を書き、`<text>` に `text-anchor` を書かない。地は `rrPath` の `<path>` で、run(箱)の文字すべてより前に描く。上端は基線 − 文字の大きさ、高さは文字の大きさ + 4、左右 2px。薄くした箱では描かない。
- HTML(D3): `background` と `box-shadow`。暗い見た目で `#4a4114` に直る。`appearance: 'auto'` は HTML では元から断る(地の扱いの問題ではない)。
- PPTX(D3): `<a:highlight>` だけで下線なし。行末に戻した空白は地の無い別の run。置き換え所(`terminal`)の下線は今のまま(`runXml` の下線を消す変異で `terminal` のテストが落ちる)。暗い見た目は `slide-core.ts` が `srgbClr` をまとめて塗り直すので、`highlight` も `#4a4114` になる。
- 色(D2): `MARK` は `DARK_OF`・`ALLOWED_COLORS`・ブランドの palette の暗い表に入り、ブランドの palette の図では描いた地だけが `data-tone-colors` に入る。`auto` の `@media` の表にも入る。既存の色との衝突は無い(`#fde68a`・`#4a4114` は他のトークンに無い)。
- 断る所(D1): `c1`〜`c6`・`solid`・`solid-danger` の箱、`banner`、`swimlane`、`stat`、`rewrite` で変えたトーン、`group({header: 'band'})`、`frameStyles` の `header: 'band'`(`data.header` を移した直後)。地の見える所(`accent` の箱、帯の無い group の題、caption)では受ける。
- 検査(D4): `a11y-text-contrast` は箱・banner・caption の地の span を `paint` を通して地に対して見る(caption も `appearance: {dark: {text: '#9a9a9a'}}` で 3.6:1 が出ることを手で確かめた)。`a11y-color-only-emphasis` は `run.weight === 700` の span を数えず、地と色が同じ図にあれば 1 件で「色や地だけ」。
- 色だけの規則の変更の影響: base と head で `examples/*.ts` の `check-diagram --format json` を比べ、指摘は 64 件ずつで差は 0。変わる既存テストは `test/group-header-band.test.ts` の 1 件だけで、ADR U1 の指示どおり 0 件に変え、太字でない `box` の本文での 1 件を足してある。
- 描いた後の検査(D4): `colourGroups` を外し、`placeRuns` の片ごとの中心で地を決め、色と地の組ごとに 1 件にまとめる。`lint-browser.ts` も文字の節ごとの範囲の中心で同じ作り。base と head の `geometryChecks` を `examples/out` の 261 枚と、リポジトリの他の SVG 33 枚で比べ、`contrast` の結果は全く同じだった(既存の lint の結果に退行なし)。
- 例と golden: `examples/emphasis.ts` の 1 語を `em.mark(em.b(..))` にし、`emphasis.svg` は箱の 1 行と地の `<path>` だけが変わる。CI の `golden (examples/out)` で SVG はすべて最新(`emphasis.svg は最新`)。
- フォントへの依存: 配置のテストは固定の `widthOf`(1 字 = 文字の大きさ)、SVG のテストは描いた値どうしの関係(誤差 1px 以内)、PPTX の 1 つ目は手で作った run で、マシンのフォントに頼らない。2 行に割れるテストは 30 字を 4 列の箱に入れるので、どのフォントでも割れる。
- `tsc -p .` は通る。`biome lint` は変えたファイルで通る。`node --test` の `em-mark`・`group-header-band`・`brand-palette-render`・`svg-lint`・`rich`・`dark-theme`・`colour-tones`・`schema-files`・`core-purity`・`pure-exports`・`band-type-literals`・`source-locations-builders`・`terminal*`・`pptx*`・`html*` は、既知の環境依存(`image-labels` の tspan の lint)を除いて通る。

ただし、`stat()` から `assertSolidText` 全体を呼んだため、仕様に無い throw が増えた(M1)。手で当てた変異 23 個のうち 4 個がテストを通り抜けた(m3)。PR 本文の「変異 24 個を当て、すべて落ちる」とは合わない。

## CI

- `golden (examples/out)`: **fail**。SVG はすべて最新で、落ちたのは PPTX の golden(`changed: emphasis`、`examples/out/pptx-golden.json（PowerPoint の golden）が、CI のフォントでの再生成と一致しない`)。PR 本文の「残り」に書いてあるとおりで、`pptx-golden.yml` の作り直しを回している。
- `test (1/3)〜(3/3)`・`smoke`(6 件)・`ooxml-xsd`・`pack` は pass。

## 指摘

### M1 (Major): `stat({tone: 'solid' | 'solid-danger'})` のラベルの `em.danger()` などが、今まで通っていたのに throw する(仕様に無い変更)

- `lib/dsl/stat.ts:38`(`assertSolidText(band, 'stat()')`)、`lib/rich.ts:122-131`(`isSolidTone` 以降の色の検査)
- 何が誤りか: D1 は「`stat` は `assertSolidText` を呼ばないので、`lib/dsl/stat.ts` からも呼ぶ」と、**地を断るため**に呼ぶことを決めた。ところが `assertSolidText` は地の検査の後に、`solid` の箱の色(`*Tone`・`lines[i].tone`・span の `tone`)もすべて断る。その結果、`stat` に今まで無かった throw が増えた。ADR にも README にも書かれておらず、テストも無い。
- 失敗の筋書き: `stat('42', ['件数 ', em.danger('急増')], {tone: 'solid-danger'})` は、base では描け(`a11y-text-contrast` の warn が 1 件。`accept` で許容していれば通る)、head では `stat(): tone 'solid-danger' draws white text, so em.danger() in lines[1] 'danger' would not show — leave the colour out (em.b() is fine)` で build が止まる(手で確かめた)。`solid` も同じ。既存の図が、版を上げただけで描けなくなる。
- 直し方: 2 つのどちらか。仕様の判断が要るので、実装で決めず PR 本文の Open questions に書く。
  - (a) 推奨: `stat` からは地の検査だけを呼ぶ。`assertSolidText` の先頭の `ownsFillText` の塊を `assertNoMarkOnFill(band, what)` に切り出し、`assertSolidText` はそれを呼ぶ形にして、`stat.ts` は `assertNoMarkOnFill` だけを呼ぶ。`stat({tone: 'solid'})` に `em.danger` のラベルが今までどおり描けることをテストに足す。
  - (b) 色も断ることにするなら、それは公開の振る舞いの変更なので、ADR 0151 に 1 行足し(オーナーの決定)、README の `stat` の節に書き、テストを足す(base では 1.0:1 で読めない色なので、断ること自体は筋が通る)。

### m1 (Minor): `#fde68a` を組み込み色にしたので、利用者の色 `#fde68a` が暗い見た目で `#4a4114` に変わり、`dark` を付けると throw する

- `lib/tokens.ts:64`(`DARK_OF` の `[MARK.light]: MARK.dark`)、`lib/tokens.ts:247`、`lib/dsl/group.ts:24`(`LIGHT_COLORS.has(...)` で throw)
- 何が誤りか: D2 は対を `DARK_OF` に入れると決めたが、そのために `LIGHT_COLORS` にも入り、利用者が自分で書いた `#fde68a`(よく使われる黄の 1 つ)の扱いが変わることは、ADR にも README にも無い。
- 失敗の筋書き(手で確かめた):
  - `diagram({appearance: 'dark', tones: {accent: {fill: '#fde68a', dark: {fill: '#333300'}}}})` は、base では描け、head では `diagram({tones}).accent.fill #fde68a is a built-in colour (its dark colour is fixed)` で throw する。
  - `tones: {accent: {fill: '#fde68a'}}`(`dark` なし)の暗い見た目は、base では `#fde68a` のまま、head では黙って `#4a4114` になる。
  `c1`〜`c6` の色を足したときも同じ性質だったが、今回の色は利用者が手で選びやすい値である。
- 直し方: 設計は D2 のままでよい(色を変えると ADR の比の表を測り直すことになる)。README の `em.mark()` の節に「`#fde68a` は組み込みの色になり、暗い見た目では `#4a4114` に置き換わる。自分の色として `dark` を付けるときは別の値にする」と 1 行書き、ADR 0151 の D2 に同じことを足す。テストに `tones` の `#fde68a` + `dark` が throw することを足す(仕様として固定する)。

### m2 (Minor): PPTX では薄くした箱にも地(`<a:highlight>`)が描かれる

- `lib/pptx/text.ts:53`、`lib/pptx/shapes.ts:29`(`paragraphsOf` は `dim` を受け取らない)
- 何が誤りか: D2 は「薄くした箱(`spotlight` の `dim`)では地を描かない」、README(1538 行)も「薄くした箱では地を描かない」と経路を限らずに言う。SVG・HTML は守るが、PPTX は守らない。
- 失敗の筋書き: `diagram({spotlight: 'b'}).add(box({body: ['a ', em.mark('印')]}), box({id: 'b', title: 'b'}))` の PPTX では、薄くしたはずの箱の「印」に `FDE68A` の `highlight` が付く(手で確かめた)。なお、PPTX は今も薄くした箱の文字の色(`em.danger` の `B91C1C` など)を落とさないので、PPTX が `spotlight` を薄く描かないこと自体は既存の性質である。
- 直し方: どちらか。(a) `paragraphsOf` に `dim` を渡し(`boxXml` は `b.dim` を持つ)、`dim` のときは `mark` を無視する。テストを 1 つ足す。(b) PPTX は `spotlight` を薄く描かない既存の性質に合わせるなら、README の文を「SVG・HTML では、薄くした箱では地を描かない」に直し、ADR の D2 に PPTX の扱いを 1 行足す。推奨は (a)(1 行の直しで、薄くした箱で地だけが目立つことを避けられる)。

### m3 (Minor): 4 つの変異がテストを通り抜ける(地の上の文字の色、HTML の薄くした箱、caption の地のコントラスト)。`test/dark-theme.test.ts` の組も無い

- `lib/emit-common.ts:51`、`lib/html-text-runs.ts:11,13`、`lib/legacy-core.ts:153`、`test/em-mark.test.ts`
- 何が誤りか: `em-mark`・`group-header-band`・`rich` のテストで、次の変異が通った。
  - SVG の `spanTspans` から `sp.mark ? PALETTE.text :` を外す(地の上の文字が run の色、`note` なら `muted` のままになる)。
  - HTML の `spans` から `s.mark ? PALETTE.text :` を外す(同じ)。
  - HTML の地の条件から `&& !dim` を外す(薄くした箱でも HTML に地が出る)。
  - caption の `if (sp.mark && !b.dim) check(...)` を外す(caption の地のコントラストを見なくなる)。
  
  D2 の「`note` のように `muted` の run の中でも、地の語句は本文の色になる」は、PPTX のテスト(`em-mark.test.ts:160`)だけが見ていて、SVG と HTML は見ていない。また D2 の「`test/dark-theme.test.ts` に組を足す」が入っていない(暗い色が `DARK_COLORS` にあることは `em-mark.test.ts:169` が見ている)。
- 失敗の筋書き: 後で `spanTspans` の色の決め方を整理して `mark` の枝を落としても、テストは通る。そのとき `note` の中の地の語句は `muted` で、地 `#fde68a` に対して 4.5:1 を割る(ADR の表で 4.53、`c1` の塗りの近くで 4.33)。
- 直し方: テストを足す。(1) `box({title: 't', note: ['n ', em.mark('印')]})` の SVG で、「印」の `tspan` が `fill="#22201b"` を持ち、HTML の span に `color:#22201b` がある。(2) `spotlight` で薄くした箱の HTML に `#fde68a` が無い。(3) `appearance: {dark: {text: '#9a9a9a'}}` の `caption(['a ', em.mark('強調した語')])` に `a11y-text-contrast` が 1 件出る。(4) `test/dark-theme.test.ts` の明暗の組の表に `MARK` の対を足す。

### n1 (Nit): 断る所のテストが文の頭を確かめていない

- `test/em-mark.test.ts:52`
- U1 は「文の頭で確かめる」と言うが、`lost = /em\.mark\(\) in .* would be lost in the fill/` は `box(): ` / `stat(): ` / `swimlane …` の頭を見ない(`group` の 2 件だけ `^Error: group\(\) title:` で見ている)。どの部品の名で断ったかを取り違えても通る。
- 直し方: 各 `assert.throws` の正規表現を `^Error: box\(\): em\.mark\(\) in body` のように頭から書く。

### n2 (Nit): 表のセルの `em.mark()` の文が「em.b() and the colours」としか言わない

- `lib/rich.ts:64`
- U2 までは表のセルで `em.mark()` を断るのは仕様どおりだが、文は `(em.b() and the colours are not supported in table cells yet: give the whole cell bold / tone)` で、地のことを言わない。地には「セル全体で」という逃げ道も無い。
- 直し方: `isStyled(part) && part.mark` のときは `em.mark() is not supported in table cells yet (ADR 0151 U2)` と言う。

### n3 (Nit): README の「入れ子は … だけ」が古い。HTML の地に角の丸みが無い

- `README.md:1530`、`lib/html-text-runs.ts:13`
- README は `em.mark(x)` を部品に足したが、同じ行の「入れ子は `em.danger(em.b('..'))` と `em.b(em.danger('..'))` … だけ」が残り、`em.mark(em.b('..'))` を許す下の節と食い違う。
- D3 は HTML の地を「`lib/html-table.ts` のコードと同じ形」と言うが、表のコードには `border-radius:3px` があり、地には無い(SVG の地は角の半径 3)。
- 直し方: README の「だけ」の後に「と、地との `em.mark(em.b('..'))` / `em.b(em.mark('..'))`」を足す。HTML の地の style に `;border-radius:3px` を足す(テストの正規表現も直す)。

### n4 (Nit): 地のある run では、地の無い行も片ごとの `x` で書かれる

- `lib/layout-text.ts:139`(`run.spans?.some(sp => sp.mark)` で run ごとに決める)
- D3 の SVG の項は「地のある行だけ」「地の無い行は今のバイト列のまま」と言い、配置の項は「地のある run の各行に」と言う(ADR 自体が少し食い違う)。実装は run ごとなので、2 行目以降に地の無い行も `text-anchor` を失い、片ごとの `x` を持つ。見た目は同じで golden にも出ない。
- 直し方: 実装は今のままでよい。ADR の D3 の SVG の項を「地のある run の行は」に直す。

## Open questions への意見(オーナーが決める)

1. **`stat({tone: 'solid'})` のラベルの色を断るか(M1)** — 推奨: **断らない(U1 では地だけ断る)**。色を断ること自体は筋が通る(今は 1.0:1 で読めない)が、ADR 0151 の範囲外の公開の振る舞いの変更で、`accept` で許容している既存の図を止める。断るなら別の小さな ADR か、ADR 0151 への 1 行の決定として、README とテストを伴って入れる。
2. **PPTX の薄くした箱の地(m2)** — 推奨: **描かない((a))**。PPTX が `spotlight` の色を落とさない既存の性質は別の話で、地は黄の面なので、薄くした箱で地だけが目立つ。

## 確かめたが問題の無かったこと

- 地の高さは `LINE_HEIGHT_EM` 1.4 で、14px の文字の次の行の地の上端は前の行の地の下端より 1.6px 下(重ならない)。題(15px)と本文の間も重ならない。
- `appearance: 'auto'` の図で、地の左右に `em.danger(em.b(..))` がある行は `lint-svg` を通り、`placeRuns` の中心を `<text>` の中心に戻す変異で落ちる(暗い側の検査が効いている)。
- ブランドの palette の明るい見た目で、地は `#fde68a` のまま `data-tone-colors` に入り、`off-token-color` は出ない。
- 帯の無い group の題・`banner` の `headline` と `sub`・caption に書いた地は描かれ、`a11y-color-only-emphasis` は太字の所では出ない。
- 当てて落ちた変異(19 個): 太字の run を数える、`spans` の条件から `mark` を外す、地のある行に `text-anchor` を残す、地を行ごとに文字の間に描く、行末の空白を地の run に付ける、箱の地のコントラストを外す、`data-tone-colors` から地を外す、ブランドの palette の暗い表から地を外す、`frameStyles` の断りを外す、`stat` の断りを外す、左右の余白を 1px にする、SVG の薄くした箱でも地を描く、`em.mark(em.accent())` を通す、`ALLOWED_COLORS` から外す、lint の中心を `<text>` の中心に戻す、`lineSpans` の `mark` の切れ目を外す、文の頭を「色」に固定する、断る条件を `solid` だけにする、置き換え所の下線を消す。

## 収束の判断

収束していない。M1 は仕様の判断(Open question 1)が要り、推奨どおりなら `assertSolidText` を分けて `stat` から地の検査だけを呼ぶ数行の直しとテスト 1 つで消える。m1〜m3 は README・ADR の文とテストの追加(m2 は 1 行の直し)で、CI の失敗は PPTX の golden の作り直しで消える。直した後にもう 1 回(round 2)見れば収束する見込み。
