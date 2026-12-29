# PR #753 レビュー round 2（group の見出しを塗りの帯にする `header: 'band'`。ADR 0143）

対象: `feat/group-header-band`（61540400）、base `origin/main`。round 1 の直しは 5ead8ba1（M1・m1〜m3・n2・n3）、2692f26e（n1 の ADR）、61540400（PowerPoint の golden）。
仕様: `docs/adr/0143-group-header-band.md`（D1〜D4・U1）、`AGENTS.md`、round 1 の `docs/reviews/pr753-round1.md`。
読んだもの: 3 つの直しのコミットのすべてと、`origin/main` からの差分のすべて（とくに `lib/verify-core.ts`・`lib/verify-box-like.ts`・`lib/verify-gray-tones.ts`・
`lib/group-strokes.ts`・`lib/band-def.ts` の `strokeEnvDefOf`・`lib/emit-svg-core.ts`・`lib/html-selective.ts`・`lib/pptx/slide-core.ts`・`lib/legacy-core.ts`・
`lib/layout-group.ts`・`lib/layout-group-row.ts`・`lib/layout-areas.ts`・`lib/html-group.ts`・`lib/pptx/group-band.ts`・`lib/dsl/group.ts`・
`lib/frame-styles.ts`・`lib/spec-parts/board-definition.ts`・`test/group-header-band.test.ts`）。

試したこと（スクラッチの一時スクリプト。worktree には何も残していない）:

- `node_modules/.bin/tsc -p .`: 通る。変更した .ts の `biome lint`: 通る。
- `node --test test/group-header-band.test.ts`: 22/22。関連の `appearance-auto`・`areas`・`connect-via-group`・`deck-areas`・`emit-html`・`frame-styles`・
  `group-icon-stroke`・`pptx-groups`・`spec-board`・`spec-board-loops`・`spotlight*`・`verify-dispatch`・`verify-handlers`・`core-purity`・`pure-entries`・
  `pure-exports`・`web-entry`・`schema-files`・`band-type-literals`（243 件）: 失敗 0。
- golden: `check-diagram --drift --rebuild` で `group-header-band`・`dark-theme`・`dark-bars-wall` が最新。`test/helpers/pptx/golden.ts examples/group-header-band.ts`
  も 61540400 の manifest と一致する。CI の `test`・`golden` はこのレビューの時点でまだ走っている（smoke・pack・ooxml-xsd は通った）。
- round 1 の再現をそのまま流した（下の各項）。ほかに、明暗の組の帯の組み合わせを試した:
  - `stroke: {light: '#ffe08a', dark: '#5a4a00'}`（`auto`）: issue 0、`a11y-text-contrast` 0。
  - `stroke: {light: '#ffe08a', dark: '#fff0b0'}`（`auto`、両側とも淡い）: build が止まり、文に直し方が付く。`a11y-text-contrast` も同じ組を警告する。
  - `stroke: '#ffe08a', titleTone: 'accent'`（`auto`）: issue 0、`a11y-text-contrast` が暗い側の 1 件だけ（D3 どおり、書いた `titleTone` は警告だけ）。
  - 帯なしの group の `stroke: {light, dark}`（`dark`）: issue 0。

## round 1 の指摘の確かめ

各直しに当てた変異（手で当てて戻した）と、そのとき落ちるテストの数:

| 指摘 | 直し | 変異 | 結果 |
|------|------|------|------|
| M1 | `lib/verify-core.ts:76` を `emit-svg-core.ts:36` と同じ `strokeEnvDefOf(d.bands)?.strokeEnv?.(…) ?? toneEnv(…)` にした | `toneEnv(d.tones, d.palette)` だけに戻す | 1 件落ちる |
| m1 | `lib/verify-gray-tones.ts:61` を `g.band && !g.dim` にした | `!g.dim` を消す | 1 件落ちる |
| m2 | HTML の帯の `left`・`top`・`width` が枠の `div` と同じこと、PPTX の帯の `a:off`・`a:ext` が枠から `−1.25px`・`+2.5px` であることを見る | HTML の `x − 1.25`・`y − 1.25` を `x`・`y` に／HTML の幅の `+ 2.5` を消す／PPTX の `r` を枠の値にする | どれも 1 件落ちる |
| m3 | `areas(['a b', 'c d'])` と `areas(['a b', 'a c'])` のテスト | `lib/layout-areas.ts:28` の `rowOf` を消す | 1 件落ちる |
| n1 | テストに `a11y-color-only-emphasis` が 0 件（帯なしなら 1 件）を足し、ADR D3 に 1 行足した | `lib/legacy-core.ts:174` の条件を `false` にする | 1 件落ちる |
| n2 | 題名のアイコンが `#ffffff` で描かれることを見る | `lib/emit-group.ts:16` の `t.ink ?? ` を消す | 1 件落ちる |
| n3 | 帯の題名のときだけ文の末尾に `BAND_FIX` を足した | `${ink ? BAND_FIX : ''}` を消す | 1 件落ちる |

- M1: round 1 の再現（`stroke: {light: '#a0d8ff', dark: '#1e3a5f'}`、`dark` と `auto`）で `verdict.problems` が空になった。build を止める検査の tone の env が、
  描く側（SVG・HTML の選択バンドル・PPTX）と同じ作り方になったので、2 つの検査の食い違いの根も消えた。`toneEnvWithStrokes` が投げる
  （1 つの明るい色に 2 つの暗い色）のは、もともと `lib/legacy-core.ts:278` の警告の側で verify の中から投げていたので、新しく投げる場面は増えない。
  帯のない図でも、書いた `stroke` の明るい色と同じ色の塗りは暗い側で描く色で見るようになるが、これは描く側と同じ答えで、正しい方への変化。
- m1: round 1 の再現で `gray-tone-collision` が 0 件。`dim` は `side.laidOut` の各帯に載っているので、`auto` の両側でも同じく効く。
- m2・m3・n1・n2・n3: 上の表どおり、どの変異もテストが捕まえる。
- PowerPoint の golden（round 1 で「マージ前に作り直しが要る」とした件）: 61540400 で `group-header-band` の 1 行だけが足され、手元の値と一致する。
  ほかの行は動いていない。

## 直しで新しく入った問題

なし（下の nit 2 つは見た目と文の細部だけ）。

## Blocker

なし。

## Major

なし。

## Minor

なし。

## Nit

### n1. `BAND_FIX` の文が、`stroke` にもう暗い側がある帯でも「暗い側を書け」と言う

- 場所: `lib/verify-box-like.ts:22`（`BAND_FIX`）、`:36`。
- 起きること: `appearance: 'auto'` で `stroke: {light: '#ffe08a', dark: '#fff0b0'}`（両側とも淡い）→ build が止まり、文は
  `fix: give the group's stroke a dark side ({light, dark}) ...` と言う。作者はもう `{light, dark}` を書いているので、「暗い側をもっと濃い色にする」が正しい直し方。
  `titleTone` の方の直しは当たっており、まれな組なので nit。
- 直し（任意）: 文を「give the group's stroke a (darker) dark side ({light, dark})」のように、書いてあっても読める言い方にする。

### n2. テストの assert の行末に、次の段落の説明コメントがくっついている

- 場所: `test/group-header-band.test.ts:226`（`assert.match(slide, …段 1…);  // the band reaches the outer edge …`）。
- 起きること: コメントは次の行からの HTML・PPTX の位置の確かめの説明だが、PPTX の文字色の assert の行末に付いていて、読み手には何の説明か分かりにくい。
  改行が抜けただけに見える。
- 直し: コメントを次の行に移す。

## 判定

converged: yes（Blocker 0 / Major 0 / Minor 0 / nit 2）。round 1 の M1・m1〜m3・n1〜n3 はすべて直り、どの新しいテストも変異を捕まえる。
nit 2 つは直さずにマージしてよい。マージ前に CI の `test`・`golden` が通ることだけ確かめること。
