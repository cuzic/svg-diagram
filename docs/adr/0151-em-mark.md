# ADR 0151: 文の中の語句に、蛍光ペンのような地を敷く(`em.mark()`)

- 状態: 一部実装済み (U1)(2026-12-31。U2 は要るときに)。決定(2026-12-31。オーナーが「オーナーに決めてほしいこと」の 1〜4 をすべて推奨どおりに決定)
- レビュー: Opus 1 回目(`0151-opus-review-round1.md`。Blocker 0・Major 3・Minor 5・nit 2)、2 回目(`0151-opus-review-round2.md`。収束。Minor 3・nit 3)。下の「レビューで直したこと」
- 日付: 2026-12-31
- 基点: `origin/main`(eaac76f9。ADR 0150 U1 の PR #773 のマージの後)
- 関連: `lib/rich.ts`(`em`・`richOf`・`assertSolidText`)、`lib/types/text-bands.ts`(`Span`・`Styled`・`WrappedRun`)、
  `lib/layout-text.ts`(`styledAtoms`・`lineSpans`・`lineWidth`・`layoutBoxContent`)、`lib/emit-common.ts`(`spanTspans`・`renderTextRuns`)、
  `lib/html-text-runs.ts`(`textRuns`)、`lib/pptx/text.ts`(`runXml` の `mark` 引数)、`lib/legacy-core.ts`(`textContrast`・`colourOnlyEmphasis`)、
  `lib/tokens.ts`(`PALETTE`・`COLOUR_TONE_COLORS`・`DARK_OF`・`COLOUR_TONE_DARK`・`ALLOWED_COLORS`・`DARK_COLORS`・`paletteMapOf`・`wcagRatio`)、
  `lib/svg-lint.ts`・`lib/lint-browser.ts`(描いた後のコントラストの検査)、`lib/svg-geom.ts`(`placeRuns`)、`lint-svg.ts`(`off-token-color`)、`lib/emit-svg-core.ts`(`data-tone-colors`)、`lib/frame-styles.ts`、`lib/dsl/stat.ts`、`lib/dsl/rewrite.ts`(`transform`)、`lib/emit-table.ts`(`codeLines`)・`lib/layout-table.ts`(`wrapCode`・`CODE_PAD`)・`lib/html-table.ts`・`lib/pptx/table.ts`(`codeRun`)、
  `lib/emit-terminal.ts`(置き換え所の地と下線)、`test/dark-theme.test.ts`、ADR 0109(色分けのトーン `c1`〜`c6`)、ADR 0137 D5(置き換え所の地)、ADR 0138(表のセルのインラインのコード)、ADR 0143(見出しの帯)
- 例の文はこの ADR のための中立な作り話(「強調したい語句」)

## 背景

文書の図を作る利用者から、文の中の語句を蛍光ペンで引いたように目立たせたい、という依頼があった。書きたい形は `em.mark('強調したい語句')`。
あわせて、コントラストの検査が効くこと、今ある書き方で近いことができるなら知りたい、とのこと。

### 今あるもの(コードで確かめた)

| 部品 | 場所 | 依頼との関係 |
| --- | --- | --- |
| `em.b()`・`em.accent()`・`em.danger()`・`em.muted()`・`em.text()` | `lib/rich.ts` の `em`。`richOf` が `Span[]`(`{text, bold?, tone?}`)に平らにする | 太字と文字の色だけ。地(背景)は無い。色の入れ子(`em.danger(em.muted(..))`)と、文字と同じ色の部品は throw |
| 色だけの強調の規則 `a11y-color-only-emphasis` | `lib/legacy-core.ts` の `colourOnlyEmphasis` | 文書の図(`medium: 'doc'`)で、`em.danger()` / `em.accent()` を `em.b()` なしで使うと warn。`c1`〜`c6` の箱、見出しの帯(ADR 0143)、薄くした箱は除く。見るのは span の `bold` だけで、run が太字かは見ない(下の「今ある不具合」) |
| 文字のコントラスト `a11y-text-contrast` | `lib/legacy-core.ts` の `textContrast` | 箱・banner・caption の run と、色のある span を、箱の塗り(caption はページの色)に対して 4.5:1 で見る。色は `paintOf` で暗い見た目にも直して見る |
| 描いた後の検査 | `lib/svg-lint.ts` | `<text>` の中心を含む塗りの図形を重ねた色を地とし、色の違う `tspan` ごとに輝度の差(70 未満で報告)を見る。地は `<text>` 全体の中心で 1 つに決まる |
| SVG の span | `lib/emit-common.ts` の `spanTspans` | 1 行を 1 つの `<text>` にし、span を位置を書かない `<tspan>` でつなぐ。各 span の `x` は描くときに分からない |
| 表のセルのインラインのコード(ADR 0138) | SVG は `lib/emit-table.ts` の `codeLines`(span ごとに `x` を書き、`<path>` の地 `PALETTE.code` を文字の前に描く。地は文字の高さ + 4px、左右に `CODE_PAD` 2px)、配置は `lib/layout-table.ts` の `wrapCode`(span ごとの `x`・`w`)、HTML は `lib/html-table.ts`(`background` と `box-shadow`)、PPTX は `lib/pptx/table.ts` の `codeRun`(`<a:highlight>`) | **地を敷く仕組みは、表のセルにはもうある**。箱・banner・caption の文には無い |
| 置き換え所 `slot()`(ADR 0137 D5) | `lib/emit-terminal.ts`(`soft` の地と `accent` の下線を `<path>` で)、PPTX は `lib/pptx/text.ts` の `runXml(..., mark)`(`<a:highlight>` と `<a:uFill>`) | `terminal()` の中だけ。PPTX の run に地を付ける引数は、もう `runXml` にある |
| 色分けのトーン `c1`(ADR 0109) | `lib/tokens.ts` の `COLOUR_TONE_COLORS`(黄。明るい塗り `#f7e18b`、暗い塗り `#241f06`) | 箱を黄色に塗れる。語句だけには塗れない |

つまり、語句だけに地を敷く書き方は今は無い。近い代わりは、`em.b()` と色の併用か、語句を別の箱(`tone: 'c1'`)に出すこと。
地を敷く描き方そのものは、表のセルのコード(ADR 0138)と置き換え所(ADR 0137)で 3 経路とも先例がある。

JSON spec には、文の一部を強調する書き方(`em.*` にあたるもの)がそもそも無い(`lib/spec*.ts`・`lib/spec-parts/` に無い。`terminal` の `{"slot": …}` だけ)。

### 試し(spike。リポジトリの外で、`lib/tokens.ts` の `wcagRatio`・`darkOf`・`luminance` で測った)

地の色の候補に対する、文字の色のコントラスト比(文字は 4.5:1 が目安)。「対ページ」は地とページの色の比。暗い見た目は `darkOf` で直した色どうし。

明るい見た目(テーマ `blue`。ほかのテーマで変わるのは `accent` の列だけ。下に別に書く):

| 地 | 色 | 本文 `text` | `accent` | `danger` | `muted` | 対ページ | 灰色の L* |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `c1` の塗り(黄) | `#f7e18b` | 12.47 | 4.95 | 4.96 | 4.33 | 1.30 | 89.6 |
| 新しい黄(案) | `#fde68a` | 13.07 | 5.18 | 5.20 | 4.53 | 1.25 | 91.4 |
| `c2` の塗り(緑) | `#99d393` | 9.37 | 3.72 | 3.73 | 3.25 | 1.74 | 79.3 |
| テーマの `soft` | `#dce9f7` | 13.21 | 5.24 | 5.25 | 4.58 | 1.23 | 91.8 |

テーマごとの `accent` の文字(地が `c1` の塗り / 新しい黄 / `soft`): `blue` 4.95 / 5.18 / 5.24、`teal` と `day: 2` 4.55 / 4.77 / 4.94、
`amber` と `day: 1` **3.59 / 3.76 / 3.72**。`day: 1`・`2` の `text`・`danger`・`muted` は上の表と同じ(地もテーマに依らない。`soft` だけはテーマの `soft`)。

暗い見た目(ページ `#1b1a17`、本文 `#ece6da`):

| 地 | 本文 `text` | `accent`(blue / teal / amber) | `danger` | `muted` | 対ページ |
| --- | --- | --- | --- | --- | --- |
| `#241f06`(`c1` の暗い塗り。`#f7e18b` の今の暗い色) | 13.27 | 7.40 / 7.80 / 7.37 | 4.74 | 6.22 | **1.06** |
| `#3d3510` | 9.85 | 5.50 / 5.79 / 5.47 | 3.52 | 4.62 | 1.42 |
| `#4a4114`(案) | 8.21 | 4.58 / 4.83 / 4.56 | 2.93 | 3.85 | 1.70 |
| `#574c16` | 6.90 | 3.85 / 4.05 / 3.83 | 2.46 | 3.23 | 2.03 |
| `#1f3350`(`blue` の `soft` の暗い色) | 10.26 | 5.72 / — / — | 3.66 | 4.81 | 1.37 |

分かったこと:

- 本文の色は、どの候補の地でも明暗とも 4.5:1 を大きく超える(最小は暗い `#574c16` の 6.90)。
- 色の付いた文字は地の上で落ちる: `amber` / `day: 1` の `accent` は明るい黄で 3.59〜3.76、`muted` は `c1` の塗りで 4.33。暗い見た目で地を見えるほど明るくすると、`danger` が先に 4.5:1 を割る(`#4a4114` で 2.93)。
- `c1` の塗りをそのまま使うと、暗い見た目では地 `#241f06` がページ `#1b1a17` に対して 1.06:1 で、**ほぼ消える**。`DARK_OF` は明るい色 1 つに暗い色 1 つなので、`#f7e18b` のまま別の暗い色にはできない。
- 地とページの比は、明るい見た目でどの黄も 1.25〜1.30 で、灰色で刷ると L* 90 前後(白は 100)。`accent` の箱(塗り `soft`)の上では、新しい黄と `soft` の比は 1.01〜1.04(blue・amber 1.01、teal 1.04)で、灰色ではほぼ見分けられない。
  地は色の手がかりとしては弱い。
- 描いた後の検査(`lib/svg-lint.ts`。ブラウザの `lib/lint-browser.ts` も同じ作り)は、地を `<text>` 全体の箱の中心で 1 つに決め、色の違う `tspan` をすべてその地で判じる。
  そのため、行の一部の地は中心に掛からなければ見落とし、**中心に掛かれば同じ行の地の外の文字も地の上として判じる**。レビューの試しで、暗い見た目で地の掛かった行の `em.danger`(`#f05252`)が
  地 `#4a4114` との輝度の差 67(70 未満)で誤り(`build` を止める)になった。D4 で、地を `tspan` ごとに決めるよう直す。

### 今ある不具合(レビューで見つかった)

太字の run(箱の `title`、banner の `headline`、group の題、`{bold: true}` の行)の中の `em.danger('…')` は、今の main で `a11y-color-only-emphasis` が出る。
`richOf` は run が太字でも span に `bold` を付けず、`colourOnlyEmphasis` は span の `bold` だけを見るため。勧める直し方の `em.danger(em.b('…'))` は「em.b() has no effect here」で throw するので、
**直しようのない警告**になっている。`em.mark` は見出しに使いたくなる部品なので、そのままでは今より踏まれやすい。D4 で U1 のうちに直す。

## 決定

### D1: `em.mark(x)` という部品

- `em.mark(of: string | Styled): Styled`。`{mark: true}` を持つ部品を返す。`Styled` と `Span` に `mark?: true` を足す(`lib/types/text-bands.ts`)。
- 入れ子: `em.mark(em.b('..'))` と `em.b(em.mark('..'))` は「地 + 太字」。`em.mark` と色(`em.accent` など)の入れ子は throw(既定はオーナーの決定 2 の (a)。地の上の文字は本文の色で描く)。
  `em.mark(em.mark(..))` も throw(効果が無い)。文は今の `richOf` の文に合わせる(「a part has one colour」の並び)。
- 書ける所: `em.*` を受ける所すべて(`box` の `title` / `body` / `note` / `lines`、`banner`、`caption`、`group` の題、`stat`、`swimlane` の手順。`richOf` を呼ぶのは `lib/dsl/` の
  `box`・`banner`・`caption`・`group`・`stat`・`swimlane`)。表のセル(`cellTextOf`)は今のまま `em.code()` だけ(見送り)。
- 断る所(throw。検査は `assertSolidText`(`lib/rich.ts`)の中に置き、地は `isSolidTone` ではなく `ownsFillText` で見る。今 `assertSolidText` を呼ぶのは `box`・`banner`・`swimlane`・`lib/dsl/rewrite.ts` の `transform` の 4 か所で、
  `stat` は呼ばないので、`lib/dsl/stat.ts` からも呼ぶ):
  - **オーナーの決定(PR #777 の M1)**: `stat` から呼ぶのは地の検査だけ(`assertSolidText` から切り出した `assertNoMarkOnFill`)。`solid` の `stat` のラベルの `em.danger()` などの色は、今までどおり描き、`a11y-text-contrast` の warn を出す(throw しない)。
  - 塗りが自分の文字の色を持つ箱(`ownsFillText`: `solid`・`solid-danger`・`c1`〜`c6`)。`c1` の箱では地と塗りが同じ黄で消え、`c5`・`c6` では白い文字の中に黒い文字の島ができる。
  - 見出しの帯の付いた group の題(ADR 0143。帯の塗りの上に地を重ねない)。`group({header: 'band'})` で書いたときは `group()` の中で、プロジェクトの `frameStyles` の `header: 'band'` が後から入るときは
    `lib/frame-styles.ts` の `header` を移す所(`data.header = style.header` の直後)で、題の span の `mark` を断る(`textContrast` は帯の題を `ink` と `bandFill` だけで見るので、検査では見つからない)。
  文は「何が悪いか」と「どう直すか」(「地が箱の塗りに紛れる。`em.b()` にするか、箱のトーンを外す」)。
- 太字の run の中の `em.b()` を断る今の文(「em.b() has no effect here … put the words to stress in a body / note / line that is not bold」)は U1 では変えない(公開のメッセージで、`test/rich.test.ts` が見ている)。
  太字の所での書き方は README で伝える(D5)。
- 平らにした後: `richOf` と `lineSpans`・`styledAtoms`(`lib/layout-text.ts`)の、隣どうしをまとめる条件に `mark` を足す(太字・色と同じ扱い)。
  `richOf` が `spans` を返す条件(今は `out.some(sp => sp.bold || sp.tone)`)にも `mark` を足す(足さないと `['a ', em.mark('b')]` が span を失い、地が出ない)。
  `nowrap` の run(`stat` の値)に span があると、今の `withSpans`(`lib/layout-text.ts`)が「a stat value is one unbroken string」で throw するので、地も同じく断られる(変えない)。
  `styledAtoms` は span の境で語を切って `glue` でつなぐので、語の途中で地が始まっても、その語は行で割れない。地のある語句は行をまたいでよく、行ごとに地を敷く。

### D2: 地の色と形

- 色: 新しい固定の 1 対(明るい `#fde68a` / 暗い `#4a4114`。オーナーの決定 1)。`c1`〜`c6` と同じく、テーマ・ブランドの palette・`appearance: {dark}` の差し替えで変わらない。
  `PALETTE` には入れない(`Palette` の型、`THEMES` の拾い方、ブランドの palette が差し替える `PALETTE_TOKEN_KEYS` に触れるため)。別の定数 `MARK = {light: '#fde68a', dark: '#4a4114'}` を `lib/tokens.ts` に置き、
  対を `DARK_OF` に、明るい色を `ALLOWED_COLORS` に(暗い色は `DARK_OF` から `DARK_COLORS` に入る)、ブランドの palette の暗い表(`paletteMapOf` の `COLOUR_TONE_DARK` と同じ所)に足す。
  ブランドの palette の図は、`lint-svg.ts` で許す色が `data-palette-*` と `data-tone-colors` だけになる(`ALLOWED_COLORS` を見ない)。そこで `lib/emit-svg-core.ts` の `data-tone-colors` に、
  ブランドの palette の図で描いた地の色(明暗)を、`COLOUR_TONE_COLORS` と同じく描いたものだけ足す。`test/dark-theme.test.ts` に組を足す。
  `#fde68a` は組み込みの色になる(`c1`〜`c6` と同じ): 利用者が自分の色に `#fde68a` を書くと、暗い見た目では `#4a4114` に置き換わり、`dark` を付けると「組み込みの色」として throw する。自分の色に `dark` を付けるときは別の値にする。
- 文字の色: 地の上の文字は本文の色(`PALETTE.text`)で描く(オーナーの決定 2)。`note` のように `muted` の run の中でも、地の語句は本文の色になる。
- 形: 行の文字の高さに合わせた帯(オーナーの決定 3 の (a))。表のセルのコード(ADR 0138)と同じく、上端は基線から文字の大きさだけ上、下端は基線の 4px 下、左右は字の外へ 2px。
  `LINE_HEIGHT_EM` は 1.4 なので、地の高さ(文字の大きさ + 4)は、`canvas` の `minText` の下限 10px(`MIN_TEXT_ABSOLUTE`)で行の間 14px と接し、それより大きい文字では重ならない(既定の 14px で 19.6px の間に 18px)。
- 薄くした箱(`spotlight` の `dim`)では地を描かない(色を落とす今の扱いと同じ。表のセルのコードも同じ)。

### D3: 描画の 3 経路

- 配置: `layoutBoxContent`(`lib/layout-text.ts`)が、地のある run の各行に、span ごとの行頭からの `x`・`w` と、行の幅(`lineWs`)を持たせる(`wrapCode` と同じ形。測るのは今の `widthOf`)。
  地の無い run は今のまま(型にも値にも何も足さない)。
- SVG(`renderTextRuns`): 地のある run の行は(地の無い行も)、`codeLines` と同じく、行頭の `x0` を揃え(`middle` は `lx - lw/2`、`end` は `lx - lw`)、span ごとに `<tspan x>` を書く。その行の `<text>` には `text-anchor` を書かない(`codeLines` と同じ。残すと `x` を持つ `tspan` ごとに中央・右へ寄せ直され、地と字がずれる)。
  地は `<path>`(4px の格子の検査に数えられない形。`codeLines` と同じ)で、その run(箱なら箱の文字すべて)の地をすべて、文字より先に描く(`codeLines` と同じ。行ごとに地 → 文字と並べると、
  2 行目の地が 1 行目の文字より後に来て、小さい文字や下がりの大きいフォントで「文字の後の図形が文字を覆う」の検査に掛かりうる)。地の無い run は今のバイト列のまま(golden が変わらない)。
- HTML(`lib/html-text-runs.ts` の `spans`): 地の span を `<span style="background:…;box-shadow:0 0 0 2px …">` にする(`lib/html-table.ts` のコードと同じ形。色は `recolor` が暗い見た目に直す)。
  HTML の文字はブラウザが並べるので、地は字に付いてくる。地の高さは `line-height` と `box-shadow` で決まり、SVG の「文字の大きさ + 4」と近いが同じではない(表のセルのコードと同じ)。
- PPTX(`lib/pptx/text.ts` の `runXml`): 地の run に `<a:highlight>` を書く。今の `mark` 引数は下線(`u="sng"` と `<a:uFill>`)と地を必ず両方書くので、下線を省ける形にする(置き換え所の出力は変えない)。
  色は他の run と同じく `paint` を通す。左寄せの行末に `breakSpaces` で戻す空白(`paragraphsOf` が最後の span の run に付ける)は、最後の span が地なら、地の無い別の run にする
  (`lib/pptx/table.ts` のコードと同じ。そうしないと地が 1 字ぶん右に伸びる)。`<a:highlight>` を描かない古い PowerPoint では地が出ない(ADR 0137 D5 と同じ。オーナーの決定 4 の理由の 1 つ)。

### D4: 検査

- `a11y-text-contrast`(`textContrast`): 箱・banner・caption の地のある span について、地の上の文字の色(本文の色)を地の色に対して 4.5:1 で見る。色は今の `paint` で、暗い見た目にも直して見る。
  組み込みの色では明暗とも 8.21:1 以上で出ないが、`appearance: {dark: {text}}` で本文の色を変えた図や、ブランドの palette で出うる(例: 暗い本文を `#9a9a9a` にすると、ページには 6.18:1 だが暗い地には 3.63:1)。
  `.type ===` の比較は増やさない(今の `box`・`banner`・`caption` の分岐の中に足す)。
- `a11y-color-only-emphasis`(`colourOnlyEmphasis`): 地だけで `em.b()` の無い語句を、色だけの強調として数える(オーナーの決定 4 の (a))。文は「地だけで強調した語: 「…」。em.b() も併用する」。同じ図に色だけの語句もあるときは、今の図ごとに 1 件の作りのまま 1 件にまとめ、語の一覧に両方を並べ、文の頭を「色や地だけで強調した語」にする
  (場所の扱い `band-grouped` も今のまま。`test/rule-locations.test.ts` は変わらない)。
  **run が太字(`run.weight === 700`)の span は、`em.b()` を併用したものとして数える**(地も `em.danger` / `em.accent` も)。これで「今ある不具合」の `em.danger` の直しようのない警告も、同じ 1 行で U1 のうちに直る。
  除く所(`c1`〜`c6` の箱、見出しの帯、薄くした箱)は今のまま(D1 でそこには地が書けない)。
- 描いた後の検査: コントラストの地を、`<text>` 全体の中心ではなく、**`placeRuns`(`lib/svg-geom.ts`)が返す 1 片ずつ(位置の決まった `tspan` か文字の節)の箱の中心で**決める。
  **同じ色の片を 1 つの箱にまとめない**(今の `colourGroups`(`lib/svg-dom.ts`)のように色でまとめてから中心を取ると、地の左右に同じ色の片が 1 つずつある行で、和の中心が地の上に来て誤りが残る)。
  ブラウザの `lib/lint-browser.ts` も同じく 1 片ずつの箱(`tspan` の `getBBox()` か文字ごとの範囲)で決める。地の外の片はページ(や箱の塗り)で、地の上の片は地で判じる(行の一部の地の見落としも同時に直る)。
  報告のまとめ方は今と同じく色ごとに 1 件で、同じ色で地の違う片は、地ごとに 1 件にする。地のある行は片ごとに `x` を持つ(D3)ので、片の箱は描いた位置と合う。
  一色の `<text>` は 1 片なので結果は変わらない。色や太さの違う片を持つ行は、下の塗りが一様なら変わらない(既存の lint のテストと、`test/svg-lint-browser.test.ts` の `examples/out` の 2 つのエンジンの一致で確かめる)。
- `off-token-color`: 地の色は `ALLOWED_COLORS` / `DARK_COLORS` に入り、ブランドの palette の図では `data-tone-colors` に入る(D2)ので通る。
- `gray-tone-collision` には入れない(箱のトーンではない)。

### D5: 文書・例

- README の「文の一部だけを太字・色にする(`em`)」の節に `em.mark()` を足す: 書ける所、断る所、地の上は本文の色、`em.b()` との併用を勧めること(ただし、題・見出し・`{bold: true}` の行など太字の所では `em.b()` は書かない。`em.mark('..')` だけで、太字として数える。そこで `em.b()` を書くと今の文で throw する)、JSON spec では書けないこと、
  古い PowerPoint では地が出ないこと。`a11y-color-only-emphasis` の説明に地を足す。`skills/svg-diagram/SKILL.md` の `box` の行に、文の一部に地を敷く `em.mark(em.b(..))` を 1 句足す(今は `em.*` の行が無く、`em.code` が `table` の行にあるだけ)。
- `examples/emphasis.ts` に `em.mark(em.b('..'))` を 1 つ足し、golden を作り直す(固定したフォントの Docker。PPTX の golden も)。

## 実装の順

- U1: D1〜D5。テストで見ること(文字の幅は、`layoutBoxContent` に渡す固定の `widthOf`(1 字 = 文字の大きさ)か、配置の値どうしの関係で見て、マシンのフォントに頼らない):
  - `richOf`: `['a ', em.mark('b'), ' c']` の span、`em.mark(em.b(..))` と `em.b(em.mark(..))` が同じ span、`em.mark(em.accent(..))`・`em.accent(em.mark(..))`・`em.mark(em.mark(..))` の throw。
  - `box({tone: 'c1'})`・`solid` の箱・`stat({tone: 'c1'})`・`transform` で `c1` にした箱・`group({header: 'band'})` の題・プロジェクトの `frameStyles` の `header: 'band'` が入る group の題で、地を書くと throw(文の頭で確かめる)。
  - `richOf`: `['a ', em.mark('b')]` が `spans` を返す。
  - 配置(固定の `widthOf`): 地のある行の span の `x` が前の span の `x + w`、行の幅が span の `w` の和。地が語の途中で始まっても、その語が行で割れない。地のある語句が 2 行に割れると、地が 2 行に出る。
  - SVG: 地のある行の `<path>` が `<text>` より前にあり、`x` が `tspan` の `x - 2`、幅が `w + 4`、上端が基線 − 文字の大きさ、高さが文字の大きさ + 4。中央揃えと右揃えでも行頭が合い、その `<text>` に `text-anchor` が無い。
    地の無い図の SVG が変わらない(既存の golden)。薄くした箱で地を描かない。
  - HTML: 地の span の `background` と `box-shadow`。暗い見た目で `#4a4114` に直る。
  - PPTX: 地の run に `<a:highlight>` があり `<a:uFill>` が無い。地で終わる左寄せの行の、行末に戻した空白が地の外の run にある。置き換え所(`terminal`)の run は今のまま。
  - SVG の並び: 2 行に割れた地の 2 つの `<path>` が、どちらも 1 行目の `<text>` より前にある。
  - 色: 地の明るい色が `ALLOWED_COLORS` に、暗い色が `DARK_COLORS` にある。`appearance: 'dark'`・`'auto'`(`@media` の表)・ブランドの palette で地が暗い色になる。
    ブランドの palette の図(明・暗)で地を描き、`data-tone-colors` に地の色が入り、`lint-svg.ts` に `off-token-color` が出ない(`test/colour-tones.test.ts` のブランドの palette の項目に倣う)。
  - 描いた後の検査: `appearance: 'dark'` と `'auto'` で、地と `em.danger(em.b(..))` が同じ行にある図が `lint-svg` を通る(今の作りでは誤りになる)。
    **地の左右に `em.danger(em.b(..))` が 1 つずつある行**も、`appearance: 'dark'` で通る(色でまとめて中心を取る作りでは落ちる。片ごとに決めることをこれで見分ける)。
    地の上の片は地で判じられる(地の上に地と近い色の片を手で置いた SVG で報告が出る)。`test/svg-lint-browser.test.ts` の手書きの例に地のある行を 1 つ足し、2 つのエンジンで結果が同じ。
    地の無い既存の図の lint の結果が変わらない。
  - 検査: `appearance: {dark: {text: '#9a9a9a'}}` の図で、地の語句に `a11y-text-contrast` が出て、地の無い同じ図では出ない。`box({body: ['a ', em.mark('b')]})` の文書の図で `a11y-color-only-emphasis` が出て、
    `em.mark(em.b('b'))` では出ない。`box({title: ['a ', em.mark('b')]})` と `box({title: ['a ', em.danger('b')]})`(今ある不具合)では出ない。`day` の図(slide)では出ない(今の規則と同じ)。
    同じ図に地だけの語句と色だけの語句があるとき、警告は 1 件(下の D4)。
  - 今のテストの期待が 1 つ変わる: `test/group-header-band.test.ts:136` は帯の無い group の題の `em.accent('実行')` に `a11y-color-only-emphasis` が 1 件出ることを期待するが、group の題は太字の run なので
    D4 の後は 0 件になる。期待を 0 件に変え、134 行のコメント(「the same title without a band has one」)も直す。帯の有無の対比が要るなら、太字でない所(`box` の本文)で見る。
    これは今ある不具合が直った結果で、仕様として決めた変更(実装で決めない)。ほかのテスト・`examples`・golden は、この直しでは変わらない(レビューの試し)。
- U2(要るとき): 表のセル(`cellTextOf`)に `em.mark()` を足す(`wrapCode` の span の `x`・`w` と `codeGround` の描き方に乗る)。

## 見送ったこと

- 地の色を選ぶ引数(`em.mark(x, {tone: 'c2'})` など): 依頼に無い。色ごとに暗い見た目の地を決め、コントラストを測り直すことになる。
- JSON spec の強調: spec には `em.*` にあたる書き方がそもそも無い。足すなら `em.*` 全体を spec に出す別の ADR で。
- 表のセル: U2。セルの文字は `cellTextOf` で `em.code()` だけを受け、`em.b()` も受けない(今の文が「not supported in table cells yet」と言う)。
- `appearance: {dark}` で地の色を差し替えること: `c1`〜`c6` と同じく固定の対にした。要望が来たら `DarkTokens` に足す。
- 下線や波線などの別の印: 依頼は蛍光ペン。

## オーナーに決めてほしいこと

1. **地の色** — 案: (a) 新しい固定の 1 対(明るい `#fde68a` / 暗い `#4a4114`)、(b) `c1` の塗り `#f7e18b` をそのまま使う(新しい色は足さない)、(c) テーマの `soft`(テーマに従う)。
   推奨: (a)。(b) は暗い見た目で地が `#241f06` になり、ページに対して 1.06:1 でほぼ消える(`DARK_OF` は明るい色 1 つに暗い色 1 つなので、`c1` の箱の暗い塗りを変えずに地だけ明るくはできない)。
   (c) は `accent`・`new` の箱(塗りが `soft`)の上で地と塗りが同じ色になって消え、暗い見た目でも 1.34〜1.43 と淡い。(a) も同じ箱の上では輝度の比が 1.01〜1.04 で、灰色では同じく消えるが、色相(黄と青緑)で見分けられる。
   (a) の暗い色は、地がページから 1.70:1 で見え、本文の色が 8.21:1 を保つ所を選んだ(もっと明るい `#574c16` は 2.03:1 / 6.90:1)。明るい色は `c1` の塗りとほぼ同じ見た目(比 1.05)で、L* 91.4。
2. **地の上の文字の色** — 案: (a) いつも本文の色(`em.mark` と色の入れ子は throw)、(b) run や部品の色のまま(`note` なら `muted`、`em.accent` を中に書ける)。
   推奨: (a)。(b) では `note` の中の地の語句が `muted` で 4.33〜4.53:1(`c1` の塗りで 4.5 を割る)、`amber` と `day: 1` の `accent` が 3.59〜3.76:1、暗い見た目の `danger` が 2.93:1 になり、
   書いたとおりに描くと検査の警告が出る組み合わせが多い。(a) なら組み込みの色ではどこでも明 13.07・暗 8.21:1。
3. **形** — 案: (a) 行の文字の高さの帯(表のセルのコードと同じ。上端は基線 − 文字の大きさ、下端は基線 + 4)、(b) 字の下半分だけの帯(基線 − 0.45 × 文字の大きさから基線 + 3。紙に引く「下半分のマーカー」)。
   推奨: (a)。ADR 0138 の地と同じ寸法で、SVG・HTML(`background`)・PPTX(`<a:highlight>`。地は run の文字の高さで、半分にはできない)で形がそろう。(b) は HTML では `linear-gradient`、PPTX では表せず(地は run 全体)、経路ごとに見た目が分かれる。
4. **色だけの強調として数えるか** — 案: (a) `em.b()` の無い地を `a11y-color-only-emphasis` で数える(warn。文書の図だけ)、(b) 数えない(地は形の手がかりとみなす)。
   どちらでも、run が太字の所(題・見出し・`{bold: true}` の行)は数えない(D4。今の `em.danger` の不具合も同じく直す)。
   推奨: (a)(太字の run を除くことが前提。除かないなら、題に書いた地が直しようのない警告になるので (b) のほうがよい)。地とページの比は明るい見た目で 1.25:1、
   灰色で刷ると L* 91 と白 100 の差しかなく、`accent` の箱の上では塗りと 1.01〜1.04:1 で、灰色ではほぼ見えない。
   古い PowerPoint は `<a:highlight>` を描かず、地だけの強調は消える。`em.mark(em.b('..'))` と書けば、どれでも太字が残る。

## レビューで直したこと

| 指摘 | 直したこと |
| --- | --- |
| M1 | D4: run が太字の span は `em.b()` を併用したものとして数える。背景に「今ある不具合」(太字の題の `em.danger` の直しようのない警告)を書き、同じ直しで U1 のうちに直すことにした。U1 に題と本文の両方の場合を足した。決定 4 に、太字の run を除くことを書いた |
| M2 | D4: 描いた後の検査(`lib/svg-lint.ts`・`lib/lint-browser.ts`)が、地を色の違う塊ごとに、その塊の箱の中心で決めるよう直す。背景の検査の行を直し、見送りから「`tspan` ごとに見ること」を外した。U1 に暗い見た目と `auto` の図 |
| M3 | D2: ブランドの palette の図では、描いた地の色を `lib/emit-svg-core.ts` の `data-tone-colors` に足す。D4 の `off-token-color` の行を直した。U1 にブランドの palette の図(明・暗) |
| m1 | D1: 断る検査を `assertSolidText` の中に `ownsFillText` で置き、`stat` からも呼ぶ。`frameStyles` の `header: 'band'` が入る所でも断る。U1 に `stat`・`transform`・`frameStyles` |
| m2 | D1: `richOf` が `spans` を返す条件に `mark` を足す。`nowrap` の run は今の `withSpans` が断る(変えない)。U1 に `spans` を返すこと |
| m3 | D3: PPTX の行末に戻す空白は、地の無い別の run にする。U1 に足した |
| m4 | D3: 地は run(箱)の文字より先にすべて描く。D2 の重ならない条件を 10px(`MIN_TEXT_ABSOLUTE`)で接する、に直した。U1 に並びの項目 |
| m5 | D2: `PALETTE` ではなく別の定数 `MARK` に置くと決めた |
| n1 | 背景と決定 4: 地と `soft` の比を 1.01〜1.04 にした |
| n2 | D3: HTML の地の高さは SVG と近似、と書いた |
| 2 回目 m1 | D4: 地は `placeRuns` の 1 片ずつの箱の中心で決め、同じ色の片をまとめないと書いた。報告のまとめ方と「結果が変わらない」の条件を直した。U1 に地の左右の `em.danger` と、`test/svg-lint-browser.test.ts` の手書きの例 |
| 2 回目 m2 | U1: `test/group-header-band.test.ts:136` の期待が 1 件から 0 件に変わること、コメントを直すこと、ほかは変わらないことを書いた |
| 2 回目 m3 | D5: 太字の所では `em.b()` を書かず `em.mark('..')` だけ、と README に書く。D1: throw の文は U1 では変えない |
| 2 回目 n1 | D3: 地のある行の `<text>` に `text-anchor` を書かない |
| 2 回目 n2 | D4: 地と色が同じ図にあるときは 1 件にまとめる |
| 2 回目 n3 | 決定 1: (a) も灰色では同じで、色相で見分ける、と書いた |
