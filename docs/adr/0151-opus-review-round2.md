# ADR 0151 レビュー(Opus、2 回目)

## 対象

`docs/adr/0151-em-mark.md`(ブランチ `docs/adr-mark-hr-icons`、23838f6c。1 回目の指摘を直した版)。

読んだコード(基点 eaac76f9):

- 強調: `lib/rich.ts`(`richOf`・`richBoxFields`・`assertSolidText`)、`lib/dsl/group.ts`・`stat.ts`・`box.ts`・`banner.ts`・`caption.ts`・`swimlane.ts`、`lib/dsl/rewrite.ts`(`patched`)、`lib/frame-styles.ts`
- 配置と描画: `lib/layout-text.ts`(`withSpans`・`captionRuns`・`bannerRuns`・`boxRuns`・`styledAtoms`)、`lib/emit-common.ts`(`renderTextRuns`・`runLineOrigin`)、`lib/emit-table.ts`(`codeLines`)、`lib/pptx/text.ts`(`runXml`・`paragraphsOf`)、`lib/pptx/table.ts`
- 検査: `lib/legacy-core.ts`(`textContrast`・`colourOnlyEmphasis`)、`lib/svg-lint.ts`(コントラスト・`lineOf`)、`lib/svg-geom.ts`(`placeRuns`・`textBoxOf`)、`lib/svg-dom.ts`(`colourGroups`)、`lib/lint-browser.ts`、`lint-svg.ts`(`off-token-color`)、`lib/emit-svg-core.ts`(`data-tone-colors`)、`lib/tokens.ts`(`DARK_OF`・`paletteMapOf`・`baseMapOf`・`ALLOWED_COLORS`・`DARK_COLORS`・`ownsFillText`)
- テスト: `test/group-header-band.test.ts`、`test/rich.test.ts`、`test/colour-tones.test.ts`、`test/rule-locations.test.ts`、`test/svg-lint.test.ts`、`test/svg-lint-browser.test.ts`

試し(リポジトリの外の一時ディレクトリに基点の写しを置いた。コミットしない):

1. M1 の直し: 写しの `colourOnlyEmphasis` の条件に `&& run.weight !== 700` だけを足し、`test/group-header-band.test.ts`・`test/rich.test.ts`・`test/colour-tones.test.ts`・`test/rule-locations.test.ts` を回した。`examples/emphasis.ts` の `check` の結果を、直す前と比べた。
2. M2 の直し: 暗いページ、行の中ほどに地 `#4a4114` の `<path>`、地の左右に `em.danger`(`#f05252`、太字)の `tspan` を 1 つずつ置いた `<text>`(地のある行と同じく `tspan` ごとに `x`)を作り、(a) 今の `geometryChecks`、(b) 色の塊(`colourGroups` と同じく色でまとめた)の箱の和の中心、(c) `placeRuns` が返す塊ごとの中心、の 3 通りで地を決めた。
3. `lib/tokens.ts` の `wcagRatio`・`darkOf` で、ADR に出てくる比を測り直した。地の 2 色が今の色の表と重ならないことを `lib/` で探した。

| 測ったもの | 結果 |
| --- | --- |
| 試し 1: 変わったテスト | **1 つ落ちる**: `test/group-header-band.test.ts` の「a title with an emphasised span is drawn wholly in the ink」(136 行。帯の無い group の題の `em.accent` に 1 件を期待し、0 件になる)。ほかは変わらない(`rich.test.ts` の「tspan-aware lint」は直す前から、この環境のフォントで落ちる) |
| 試し 1: `examples/emphasis.ts` の `check` | 直す前と同じ(`em.danger` / `em.accent` はどれも `em.b()` 併用)。golden は変わらない |
| 試し 2 (a) 今の検査 | `delta 67`、`rgb(240, 82, 82)` on `rgb(74,65,20)`(1 回目の試し 3 と同じ誤り) |
| 試し 2 (b) 色の塊の箱の和 | `#f05252` の塊の中心が**地の上**に来る(左右の 2 片の和の中心が行の中ほど)。誤りは消えない |
| 試し 2 (c) `placeRuns` の塊ごと | 左右の `em.danger` はどちらも地の外、地の語句は地の上。誤りは消える |
| 試し 3: 比 | 明るい地の上の本文 13.07、暗い地の上の本文 8.21、暗い地とページ 1.70、明るい地とページ 1.25、`#9a9a9a` はページ 6.18 / 暗い地 3.63、暗い `muted` 3.85・`danger` 2.93、地と `soft` 1.01 / 1.04 / 1.01、暗い `soft` とページ 1.37 / 1.43 / 1.34。**すべて ADR と一致** |
| 試し 3: 色の重なり | `#fde68a`・`#4a4114` は `lib/` のどこにも無い(`recolor` が別の色を巻き込まない) |

## 1 回目の指摘の確かめ

| 指摘 | 判定 | 確かめたこと |
| --- | --- | --- |
| M1 | 直った(m2 を足す) | `colourOnlyEmphasis`(`lib/legacy-core.ts:166-178`)の条件に 1 句足すだけで直る。`run.weight` は `FontWeight`(400 / 700)で、`box` の題・`banner` の見出し・`caption({bold})`・`lines` の `{bold: true}`・`group` の題(`richField` の `bold: true`)の run が 700 になる(`lib/layout-text.ts:27-48`)。`richOf` が「em.b() has no effect here」で断る所(`ctx.bold`)と同じ run なので、警告と throw の食い違いが無くなる。ただし今のテストの期待が 1 つ変わる(m2) |
| M2 | 直った(言い方を m1 で絞る) | D4 の「`placeRuns` が返す塊ごとの箱の中心」で作れば試し 2 (c) のとおり誤りは消える。ただ「色の違う文字の塊」は、今のコード(`colourGroups`・`lint-browser.ts` の `groups`)が色でまとめる塊と読める。その読みで作ると試し 2 (b) のとおり誤りが残る(m1) |
| M3 | 直った | `lib/emit-svg-core.ts:99` の `COLOUR_TONE_COLORS.filter(c => out.includes(c))` に地の 2 色を並べれば、`lint-svg.ts:167` の `custom` に入る。`appearance: 'auto'` の暗い側(`:178`)も `data-tone-colors` を読む。暗い色は `paletteMapOf` の `COLOUR_TONE_DARK` と同じ所(`lib/tokens.ts:95`)に足せば、ブランドの palette の暗い図でも地が `#4a4114` になる |
| m1 | 直った | `assertSolidText`(`lib/rich.ts:109`)は今 `isSolidTone` で早く戻るので、地の検査を `ownsFillText` で足すには、その早い戻りを分ける作りになる(今の色の検査は `isSolidTone` のまま。`c1`〜`c6` の箱の `em.danger` は今も通す)。D1 の「地は `isSolidTone` ではなく `ownsFillText` で見る」で読める。`transform` は group の `header` を変えられない(`lib/dsl/rewrite.ts:28`)ので、帯の題の漏れは `group()` と `frame-styles.ts:91` の 2 か所で足りる |
| m2 | 直った | `richOf` の返す条件(`lib/rich.ts:102`)、`withSpans` の `nowrap` の throw(`lib/layout-text.ts:18`)とも ADR のとおり |
| m3 | 直った | `paragraphsOf` の行末の空白と、`lib/pptx/table.ts:50-52` の扱いに合う |
| m4 | 直った | `MIN_TEXT_ABSOLUTE` は 10、`LINE_HEIGHT_EM` は 1.4(10px で地の高さ 14 と行の間 14 が接する) |
| m5 | 直った | `MARK` を別の定数にする。`ALLOWED_COLORS`・`DARK_COLORS`(`Object.values(DARK_OF)`)・`baseMapOf` の `{...DARK_OF}`(`appearance: {dark}`)に自然に入る |
| n1・n2 | 直った | — |

## 結論

1 回目の Major 3 つは、どれも ADR の作りで直る。M1 は本当に 1 句の変更で、`examples` の golden も `check` の結果も変えない(試し 1)。ただし今のテストの期待が 1 つ変わり、U1 に書かれていない(m2)。M2 は `placeRuns` の塊ごとに作れば直るが、D4 の言い方が今のコードの「色でまとめた塊」とも読め、その読みでは同じ誤りが残る(m1)。M3 はコードと合う。新しい Blocker と Major は無い。

## 指摘

### m1(Minor): D4 の「色の違う文字の塊」が、色でまとめた塊と読めて、その読みでは M2 の誤りが残る

- 節: D4(描いた後の検査)、U1(描いた後の検査)、「レビューで直したこと」の M2 の行
- 問題: 今の `lib/svg-lint.ts:146`(`colourGroups`、`lib/svg-dom.ts:63`)と `lib/lint-browser.ts:78-84` は、`<text>` の文字を**色ごとに 1 つにまとめる**(位置は見ない)。D4 は「色の違う文字の塊(`tspan` か文字の節)ごとに、その塊の箱の中心で」と書き、直したことの表も「色の違う塊ごと」と書く。今のコードを延ばす素直な作りは「色の塊の箱の和の中心」だが、そうすると、地の左右に `em.danger(em.b(..))` が 1 つずつある行で、2 片の和の中心が地の上に来て、暗い見た目で同じ誤り(`delta 67`)が残る(試し 2 (b))。U1 の「地と `em.danger(em.b(..))` が同じ行にある図が通る」は `em.danger` が 1 片だけなら、どちらの作りでも通るので、この違いを見分けない。
  あわせて: (1) D4 の「地の無い図は、塊の中心の地が行の中心の地と同じなので、結果は変わらない」は、行の下の塗りが一様なときだけ正しい。色や太さの違う `tspan` を持つ行が塗りの境をまたぐと(箱の外にはみ出した caption など)、塊ごとの中心は行の中心と違う地を拾い、報告が増えも減りもしうる。(2) `lint-browser.ts` を直すと、`test/svg-lint-browser.test.ts` の 2 つのエンジンの一致の検査(`examples/out` すべてと手書きの例)にも掛かる。U1 は `lint-svg` 側しか挙げていない。
- なぜ大事か: M2 の害(正しく描けた図が暗い見た目でだけ `build` で止まる)が、U1 のテストを通ったまま残りうる。
- 直し方: D4 を「`placeRuns`(`lib/svg-geom.ts`)が返す 1 片ずつ(位置の決まった `tspan` か文字の節)の箱の中心で地を決める。同じ色の片を 1 つの箱にまとめない」と書く。報告は今と同じく色ごとに 1 件(同じ色で地の違う片は、地ごとに 1 件)など、まとめ方も 1 句書く。U1 に「地の左右に `em.danger(em.b(..))` が 1 つずつある行が、`appearance: 'dark'` で `lint-svg` を通る」と、`test/svg-lint-browser.test.ts` の手書きの例に地のある行を 1 つ(2 つのエンジンで結果が同じ)を足す。「結果は変わらない」は「一色の `<text>` は 1 片なので変わらない。色や太さの違う片を持つ行は、下の塗りが一様なら変わらない(既存の lint のテストと `examples/out` の一致の検査で確かめる)」に直す。

### m2(Minor): M1 の直しで、今のテストの期待が 1 つ変わることが U1 に無い

- 節: D4(`a11y-color-only-emphasis`)、U1(検査)
- 問題: `test/group-header-band.test.ts:136` は「帯の無い group の題の `em.accent('実行')` には `a11y-color-only-emphasis` が 1 件出る」を期待し、134 行のコメントも「the same title without a band has one」と言う。group の題は太字の run(`lib/dsl/group.ts:48` の `bold: true`)なので、D4 の直しの後は 0 件になり、このテストが落ちる(試し 1)。これは意図した変化(今ある不具合が直った結果)だが、AGENTS.md の約束では、仕様に無い判断(今のテストの期待を変えてよいか)を実装で決めない。U1 の項目は新しい期待(`box` の題で出ない)だけで、この変更に触れていない。
- なぜ大事か: 実装の PR がここで止まるか、黙ってテストを書き換える。帯の有無の対比というテストの意図も、題では作れなくなる。
- 直し方: U1 の検査の項目に「`test/group-header-band.test.ts:136` の期待を 0 件に変え、コメントを直す(帯の無い group の題も太字なので出ない)。帯の有無の対比が要るなら、太字でない所(`box` の本文)で見る」と書く。ほかのテスト・`examples`・golden は変わらない(試し 1)ことも 1 句書けば、実装の確かめが短くなる。

### m3(Minor): 太字の run では `em.mark(em.b(..))` が throw するのに、README は `em.b()` との併用を勧める

- 節: D1(入れ子)、D5(README)、オーナーの決定 4
- 問題: D5 は README に「`em.b()` との併用を勧めること」を書き、決定 4 も「`em.mark(em.b('..'))` と書けば、どれでも太字が残る」と言う。しかし題・見出し・`{bold: true}` の行では `em.b()` は `richOf` が「em.b() has no effect here … put the words to stress in a body / note / line that is not bold」で断る(`lib/rich.ts:92`)。README のとおりに題で書くと throw し、その文は「語句を本文に移せ」と勧める。D4 の直しの後は、題では `em.mark('..')` だけ(太字として数えられる)が正しい書き方なので、文の勧めとずれる。
- なぜ大事か: `em.mark` は見出しに使いたくなる部品(ADR の背景)。勧めどおりに書いた利用者が、題で throw に当たり、誤った直し方へ導かれる。
- 直し方: D5 の README の勧めに「題・見出しなど太字の所では `em.b()` は書かない(`em.mark('..')` だけで、太字として数える)」を足す。throw の文を「その語句はもう太字。`em.b()` を外す(色・地だけで足りる)」に変えるかは、公開のメッセージの変更なので、D1 か D5 にどちらにするかを書く(変えるなら、今の文を見ているテストも挙げる)。

### n1(nit): D3 の SVG で、地のある行の `<text>` から `text-anchor` を外すことを書く

`renderTextRuns`(`lib/emit-common.ts:79-84`)は、中央・右揃えの run の `<text>` に `text-anchor="middle"` / `"end"` を書く。地のある行は行頭の `x0` を出して `tspan` ごとに `x` を書く(D3)ので、`text-anchor` が残ると、`x` を持つ `tspan` ごとに新しい文字の塊として中央・右に寄せられ、地と字がずれる。`codeLines`(`lib/emit-table.ts:38`)は `text-anchor` を書かない。D3 に「地のある行の `<text>` は `text-anchor` を書かない(`codeLines` と同じ)」と 1 句、U1 の「中央揃えと右揃えでも行頭が合う」に「`text-anchor` が無い」を足す。

### n2(nit): 地と色を同じ図で使ったとき、警告が 1 件か 2 件かを書く

今の `colourOnlyEmphasis` は図ごとに 1 件(文「色だけで強調した語: …」、場所は `band-grouped`)。D4 は地に別の文(「地だけで強調した語: …」)を書くが、同じ図に両方があるとき 1 件にまとめるか、2 件にするかが無い。`test/rule-locations.test.ts` の場所の扱いにも掛かるので、1 句書く。

### n3(nit): 決定 1 の (c) を退ける理由は、(a) にも半分当たる

(c) の理由「`accent`・`new` の箱(塗りが `soft`)の上で地と塗りが同じ色になって消える」は正しい。ただ (a) も同じ箱の上で輝度の比は 1.01〜1.04 で、違うのは色相だけ(灰色ではどちらも消える)。決定 4 には書いてあるので、決定 1 の (c) の行にも「(a) も灰色では同じ。(a) は色相で見分けられる」と書くと、比べ方が公平になる。

## オーナーの決定の推奨について

- 1(地の色): (a) でよい。数は試し 3 で確かめた。n3 の 1 句を足す。
- 2(地の上の文字の色): (a) でよい。
- 3(形): (a) でよい。
- 4(色だけの強調として数えるか): (a) でよい。太字の run を除く前提は、M1 の直しで今のコードに 1 句で入ることを確かめた(m2 のテストの変更は要る)。m3 のとおり、太字の所での書き方を README に書く。

推奨を変えるものは無い。

## 判定

収束した(Blocker 0 / Major 0 / Minor 3 / nit 3)
