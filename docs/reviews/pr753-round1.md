# PR #753 レビュー round 1（group の見出しを塗りの帯にする `header: 'band'`。ADR 0143）

対象: `feat/group-header-band`（4869f2c4。575456e0・b564cb96・4869f2c4）、base `origin/main`。
仕様: `docs/adr/0143-group-header-band.md`（D1〜D4・U1）と `docs/adr/0143-opus-review-round1〜3.md`、`AGENTS.md`。
読んだもの: 差分のすべて（`lib/layout-group.ts`・`lib/layout-group-row.ts`・`lib/layout-areas.ts`・`lib/emit-group.ts`・`lib/emit-common.ts`・`lib/html-group.ts`・
`lib/html-text-runs.ts`・`lib/pptx/group-band.ts`・`lib/pptx/text.ts`・`lib/verify-box-like.ts`・`lib/legacy-core.ts`・`lib/verify-gray-tones.ts`・`lib/frame-styles.ts`・
`lib/spec-parts/board-definition.ts`・`lib/dsl/group.ts`・schema・README・skill）と、周りの `lib/emit-box-frame.ts`（`frameGeometry`）・`lib/html-frame.ts`・
`lib/pptx/shapes.ts`（`groupFrameXml`）・`lib/group-strokes.ts`・`lib/verify-core.ts`・`lib/core.ts:425-432`・`lib/bands/caption.ts`・`lib/layout-core.ts`（`placeBoxLike`）・
`lib/source-ref.ts`・`test/group-header-band.test.ts`。

試したこと（スクラッチの一時スクリプト。worktree には何も残していない）:

- `node_modules/.bin/tsc -p .`: 通る。変更した .ts の `biome lint`: 通る。
- `node --test test/group-header-band.test.ts`: 18/18。関連の `band-type-literals`・`core-purity`・`pure-entries`・`pure-exports`・`web-entry`・`emit-html`・`frame-styles`・
  `group-icon-stroke`・`connect-via-group`・`pptx`・`pptx-groups`・`schema-files`・`spec-board`・`spotlight*` ほか（410 件）: 失敗 0。
- `examples/group-header-band.ts` を build: golden と 1 バイトも違わない。`check-diagram --strict` も通る。
- CI: `golden (examples/out)` の SVG の golden は一致し、PowerPoint の golden だけが落ちている。手元の `test/helpers/pptx/golden.ts examples/*.ts` は
  `new: group-header-band` のほかに `icons`・`terminal` が変わると出るが、この 2 つは手元のフォント差（AGENTS.md の注記どおり）で、この PR の経路を通らない。
  PR 本文の「残り」どおり、マージ前に `pptx-golden.yml` の作り直しが要る。
- 3 経路の形と色（c1、`row` の 3 列、幅 517）: SVG の帯は `x−1.25, y−1.25`、幅 `w+2.5`、角 9.25。HTML の帯の `div` も同じ値。PPTX の `round2SameRect` も
  pt に直すと同じ値（14.06pt = 18.75px、112.875pt = 150.5px）。暗い配色では SVG の `path` も HTML の背景も枠の暗い側の色（`#9e8c10`）になる。
  `appearance: 'auto'` の SVG は media 規則で帯の `fill` も塗り替わる（`stroke: {light, dark}` の明るい側の色にも規則が出る）。
- 横並びの帯の高さ: `areas(['a b', 'c d'])`（`b` だけ 2 行）で `[80, 80, 40, 40]`。行ごとにそろう。
- 薄くした group（`spotlight`）: SVG・HTML は帯を描かない。PPTX は帯を描くが、PPTX はもともと `dim` を描かない（帯なしの group の枠も箱も薄くならない）ので、
  PPTX の中では一貫している。
- 変異（手で当てて戻した）: 下の各指摘に書いた。`bandColours` の `strokeDark` の分岐を消す → 1 件落ちる（`ink for a written stroke`）。

確認できたこと（問題なし）:

- D1: 帯の形（`frame.y` から、4 の倍数、題名の上端 `frame.y + 8`、中身は帯の下端から 16px）、`title` が空・`frame: false` で throw、`titleTone` を書けば従い
  `frameStyles` の `titleTone` も書いたもの扱い、`accent` の group の既定の題名色は帯に使わない、`frameStyles` の `header`（group に書いた値が勝つ）。
- D1 の横並び: 並べる前に `withRowBands` で求め、行の最大を band の写し（`bandH`）に載せて渡す。2 回の配置のまま。写しは `{...c}` なので、
  `SOURCE` の symbol（列挙可能）・`scope`・`iconGlyph` も一緒に移り、指摘の出所と id の登録は変わらない。測るための `placeBoxLike` は題名の caption に id が無いので
  ctx に何も登録しない。
- D2: SVG は枠の `rect` の後に線なしの `path`、HTML は border なしの `div`、PPTX は線なしの `round2SameRect`。どれも線の外端まで。stamp・アイコンで HTML が SVG に
  戻るときも、帯は SVG 側、題名は HTML で `ink`。
- D3: `textContrast` は帯の題名を `ink` と `bandFill` で見る。caption の `verify.contrast` は書いた `titleTone` を issue にしない。帯の灰色の sample は帯どうしだけで、
  muted を外す扱いと枠の手がかりの対象にしない。直し方の文は帯向け。`a11y-nontext-contrast` は変えていない。
- 帯なしの group: 足した分岐はすべて `band.header === 'band'` か `band.band` / `ink` の有無で閉じている。CI の SVG の golden も一致した。
- D4: `board` の `FIELDS.group` に `header`、`check()` で題名が要る、schema を作り直した。README・skill に `c1` と `c3` の組を書いた。

## Open question の判断: 帯の題名の強調で `a11y-color-only-emphasis` を出さないこと

正しい。この規則は「色**だけ**で語が区別される（色が見えない読み手には区別がつかない）」ことを知らせる。帯の題名は、行も span もすべて `ink` 1 色で描く
（3 経路とも確認した。`em.danger('危険')` も白）。色で区別されている語が無いので、規則の前提が成り立たない。色分けのトーン `c1`〜`c6` の箱を外す既存の扱い
（`lib/legacy-core.ts:173`）と同じで、ADR D1 が「色分けのトーンの箱で span が塗りの文字色になるのと同じ」と書いた扱いとも合う。
抑止の条件（`lib/legacy-core.ts:174` の `'ink' in b && b.ink`）は帯の題名の caption にだけ当たり、`dim` はその前で外れているので、広すぎない。
`header: 'text'` の同じ題名では今どおり出る（確かめた）。

ただし、作者の書いた強調が帯の上では黙って消える（題名はもともと太字なので `em.b()` も効かない）。これは `c1`〜`c6` の箱と同じ性質で、知らせる先も直し方も無いので、
規則を出さないのが正しい。ADR に 1 行書き足すこと（n1）と、テストで押さえること（n1）だけを求める。

## Blocker

なし。

## Major

### M1. `stroke: {light, dark}` の帯で、暗い側の caption の `verify.contrast` が明るい側の色を背景にして見るので、読める図の build が止まる

- 場所: `lib/verify-box-like.ts:28`（`boxFill = band.bandFill`）と `:23`（`paintOf(tones, appearance)`）、その `tones` を作る `lib/verify-core.ts:74`
  （`toneEnv(d.tones, d.palette)`。group の `stroke` の明暗の組が入らない）。レイアウト側は同じ穴を `lib/layout-group.ts:46` の `strokeDark` の分岐で埋めているが、
  検査側には無い。
- 起きること: `bandFill` は書いた `stroke` の明るい側の色（`#rrggbb`）。描く側は、SVG の media 規則・HTML・暗い配色の書き出しのどれも、group の `stroke` の組
  （`lib/group-strokes.ts` の `toneEnvWithGroups`）で暗い側の色に塗り替える。ところが `verify.contrast` に渡る tone の env はその組を持たないので、
  暗い側の検査で `paint(bandFill)` が明るい側の色のまま残り、「暗い側の文字の色」を「明るい側の帯の色」に対して見る。D3 の「描く側の明暗ごとに見る」に反し、
  帯の題名で build を止める issue（読めないと止まる方）が、読める図で出る。警告の方（`textContrast`。`lib/legacy-core.ts:278` の `toneEnvWithStrokes` を使う）は
  正しく見ていて何も出さないので、2 つの検査が食い違う。
- 再現:
  `diagram({theme: 'blue', legend: false, appearance: 'dark'}).add(group([box({title: 'x'})], {title: '段 1', header: 'band', stroke: {light: '#a0d8ff', dark: '#1e3a5f'}}))`
  → 描かれる帯は `#1e3a5f`、文字は本文の色の暗い側（`#ece6da`）で十分読めるのに、`verdict.problems` が
  `"段 1" (#22201b on #a0d8ff, in "段 1") has low contrast (delta=27, want >= 70)` で build が止まる。`appearance: 'auto'` でも `(暗い配色)` 付きで同じく止まる。
  `a11y-text-contrast` は 0 件。
  テストの組 `{light: '#00a4a6', dark: '#004f50'}` で出ないのは、たまたま明度差が 70 を超えるからで、明るい側が淡く暗い側が濃い（暗い配色向けの普通の）組なら必ず起きる。
- テスト: `test/group-header-band.test.ts:69-76` は `{light, dark}` の ink の選び方だけを見て、build が通ることを見ていない。
- 直し: 検査の tone の env に group の `stroke` の組を入れる。`lib/verify-core.ts:74` を `lib/emit-svg-core.ts:36` と同じ
  `strokeEnvDefOf(bands)?.strokeEnv?.(d.tones, bands, d.palette) ?? toneEnv(d.tones, d.palette)` にする（`d.bands` が届くなら）。
  届かないなら、caption に暗い側の帯の色（`bandFillDark`）も持たせ、`verify-box-like.ts` で `isDarkAppearance(appearance)` のときそちらを使う。
  どちらでも `lib/layout-group.ts:46` の分岐と同じ答えになる。上の再現（`dark` と `auto`）を、`verdict.problems` が空であることを見るテストとして足す。

## Minor

### m1. 薄くした group の帯も `gray-tone-collision` の sample に入る（描かれない帯で警告が出る）

- 場所: `lib/verify-gray-tones.ts:61`（`g.band ? [...] : []`）、呼ぶ側 `lib/legacy-core.ts:284`。
- 起きること: `spotlight` で薄くした group は帯を描かない（`lib/emit-group.ts` の `headerBand`・`lib/html-group.ts` の `headerBand` は `dim` で空）。
  それでもレイアウトは `band` を持たせるので、`headerBandSamples` は描かれない帯を sample に数える。D3 の帯の sample は「描く側の明暗で塗った色」であり、
  描かれない色は白黒で見分ける対象にならない。
- 再現: `diagram({theme: 'blue', legend: false, spotlight: ['x']}).add(row([group([box({title: 'x'})], {title: 'a', tone: 'c1', header: 'band'}), group([box({title: 'x'})], {title: 'b', tone: 'c2', header: 'band'})]), box({id: 'x', title: 'y'}))`
  → SVG に帯の `path` は 0 本なのに、`gray-tone-collision`（`帯 c1・帯 c2（L* 48 と 44）`）が 1 件出る。
- 補足: 箱の sample（`grayToneFindings`）も入力の band から取るので `dim` を見ないが、こちらは `side.laidOut` から取っており `dim` が分かる場所にある。
- 直し: `g.band && !g.dim`（型に `dim?: boolean` を足す）。上の再現を `gray-tone-collision` 0 件のテストとして足す。

### m2. D2 が U1 で求める「破線の group の上の辺が 3 つとも実線」を、HTML と PPTX では確かめていない

- 場所: `test/group-header-band.test.ts:182-192`（HTML は `background` と `border-radius`、PPTX は `round2SameRect` と塗りと線なしだけを見る）、
  `:50-57`（SVG だけ位置を見る）。
- 起きること: 帯が上の辺を実線に見せるのは、線の外端（`−1.25`、幅 `+2.5`）まで塗るからで、その値がずれると破線の上の辺の外側半分が破線のまま見える。
  今の値は正しい（上の「試したこと」で 3 経路の値をそろえて確かめた）が、テストは守っていない。
- 変異:
  - `lib/html-group.ts:18` の `left:${px(x - 1.25)};top:${px(y - 1.25)}` を `left:${px(x)};top:${px(y)}` にする → 18/18 通る。
  - `lib/pptx/group-band.ts:14` の `r` を `{x: band.x, y: band.band.y, w: band.w, h: band.band.h}` にする → 18/18 通る。
- 直し: 182 行のテストで、HTML の帯の `left`・`top`・`width`・`height` が枠の `div`（`lib/html-frame.ts:19` の値）の `left`・`top`・`width` と同じであること、
  PPTX の帯の `a:off`・`a:ext` が枠の `a:off` から `−1.25px`（`emu`）・幅 `+2.5px` であることを見る。

### m3. `areas` の「マスが始まる行をその帯の行とする」をテストが通していない

- 場所: `lib/layout-areas.ts:28`（`i => must(band.place[i]).row`）、`test/group-header-band.test.ts:168-170`（テンプレートが `['a b']` の 1 行だけ）。
- 起きること: `rowOf` を渡し忘れると、どの子も 0 行目とみなされ、図全体でいちばん高い帯にそろってしまう。`withRowBands` の単体テスト（`:140-158`）は
  `rowOf` の働きを見るが、`layout-areas.ts` がそれを渡していることは見ない。
- 変異: `lib/layout-areas.ts:28` の `, i => must(band.place[i]).row` を消す → 18/18 通る。そのとき `areas(['a b', 'c d'], …)`（`b` だけ 2 行）の帯の高さは
  `[80, 80, 40, 40]` から `[80, 80, 80, 80]` に変わる。
- 直し: 168 行のテストを `['a b', 'c d']` にし、1 行目どうし・2 行目どうしがそろい、2 行目は 1 行目より低いことを見る（行をまたぐマスが始まる行で数えられることも、
  `['a b', 'a c']` などで 1 つ見るとよい）。

## Nit

### n1. `a11y-color-only-emphasis` を出さない扱いが、テストにも ADR にも無い

- 場所: `lib/legacy-core.ts:174`、`test/group-header-band.test.ts:107-116`（描かれる色だけを見る）。
- 変異: 174 行を消す → 18/18 通る。
- 直し: 107 行のテストに `findings(d, 'a11y-color-only-emphasis')` が空であることを足す（同じ題名で `header` なしなら 1 件出ることも並べると、抑止が帯に限ることが分かる）。
  ADR 0143 D3 に「帯の題名は強調も `ink` で描くので `a11y-color-only-emphasis` の対象にしない（色分けのトーンの箱と同じ）」と 1 行足す（PR の Open question の決着）。

### n2. 題名のアイコンが `ink` で描かれることをテストが見ていない

- 場所: `lib/emit-group.ts:16`（`t.ink ?? textColorOf(...)`）。D1「題名のアイコンは、`ink` の色で、今と同じ位置に描く」。
- 変異: `t.ink ?? ` を消す → 18/18 通る（白い題名の横に本文の色のアイコンが描かれる）。
- 直し: `group({title, icon, tone: 'c1', header: 'band'})` の SVG で、アイコンの色が `#ffffff` であることを見るテストを 1 つ足す（HTML は SVG に戻るので同じ。
  PPTX は今も題名のアイコンを描かない）。

### n3. 選んだ `ink` でも読めない帯（`auto` で淡い `stroke` を明暗の組なしで書いた）の build を止める文に、直し方が無い

- 場所: `lib/verify-box-like.ts:33`（箱と共通の `has low contrast (delta=…, want >= 70)`）。
- 起きること: `appearance: 'auto'` で `stroke: '#ffe08a'` → 白と本文の色のどちらも片側で読めず（ADR D1 どおり、低い側がましな白を選ぶ）、build が止まる。
  これは ADR どおりだが、文は「どう直すか」を言わない（AGENTS.md の約束）。帯では直し方が決まっている（`stroke` を `{light, dark}` にする、か `titleTone` を書く）。
- 直し: 帯の題名のときだけ、文の末尾に「`stroke` に暗い側の色を `{light, dark}` で書くか、`titleTone` を書く」を足す。

## 判定

converged: no（Blocker 0 / Major 1 / Minor 3 / nit 3）。M1 を直せば、ほかは同じ PR で片付く小さなものだけ。
