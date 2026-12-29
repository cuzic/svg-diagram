# PR #754 レビュー round 2（文書の図の文字の倍率 `textScale` と `preset: 'ebook'`。ADR 0144 U1・U2）

対象: `feat/ebook-preset`（c8f3b428）。round 1（6a952a79）のあとの直し 23706db7・f43f50d8・edd193d9・17a315ca・c8f3b428 と、`origin/main` との差分のすべて。
仕様: `docs/adr/0144-ebook-preset-and-box-fit.md`、`docs/reviews/pr754-round1.md`、`AGENTS.md`。
m5 の owner の決定: `theme: 1` の図は文書の図。`day` の図は medium（`doc` かどうか）で見分け、`textScale` と preset はどちらの経路でも `theme: 1` に効く。

読んだもの: 直しの差分のすべて（`lib/bands/cause.ts`・`lib/cause-roles.ts`・`lib/emit-cause.ts`・`lib/core.ts`・`lib/dsl/diagram.ts`・`lib/preset.ts`・`lib/schema-files.ts`・
`lib/spec-kit.ts`・`lib/spec-schema.ts`・`lib/spec-selective.ts`・`lib/spec.ts`・`lib/types/{core,project}.ts`・`test/ebook-preset.test.ts`・`test/text-scale.test.ts`・
`test/fixtures/side-effects.json`・ADR・README）と、周りの `lib/fit.ts`（`minTextSize`・`analyzeFit`・`smallTextSources`）・`lib/canvas-findings.ts`・`lib/load-source.ts`・
`slides-diagram.ts`・`show-diagram.ts`・`pptx-diagram.ts`、`presetDefaults` / `resolvePreset` の呼び出し元すべて。

試したこと（スクラッチの一時スクリプトと、`origin/main` を展開した別の木。worktree には何も残していない）:

- `node_modules/.bin/tsc -p .`: 通る。
- `node --test`: `text-scale`・`ebook-preset`・`canvas*`・`cause-*`・`crt-*`・`toc*`・`deck-figure-*`・`fit-*`・`spec*`・`spec-r1〜r7`・`spec-edge`・`pptx-edge`・
  `schema-files`・`side-effects`・`rule-locations`・`render-source*`・`core-purity`・`pure-*`・`web-entry` の 54 本（934 件）: 失敗 0。
- CI: `golden (examples/out)` は通る（23706db7 で `pptx-golden.json` に `text-scale` が入った。round 1 の「残り」は済み）。
- 原因の木（`coreDriver: true`）を 4 つの形で、このブランチと `origin/main` で描き比べた（SVG の hash と findings）:
  文書の図・`day: 1`・`theme: 'blue', medium: 'slide'` は SVG も findings も同じ。`canvas: 'slide'` は SVG が同じで、このブランチだけ `slide-min-text`（warn）
  「最小の文字が 14px(cause の 14px)」が出る（m1）。`day: 1` の役割は本文 14 なので、印を足しても `effectiveFont` は変わらない。
- medium で見分ける直しの影響: `examples/` に `medium: 'slide'`・`medium: 'doc'` と `day` の組・`palette` と `day` の組・`theme: 1 | 2` の図は無い。
  `day: 1 | 2`（medium を書かない）は今も `slide` なので、preset を受けず `textScale` で throw する（`test/ebook-preset.test.ts:64`・`:120` が見る）。
  `canvas`・`slide`・`fill` の除外は前のまま。JSON spec の経路（`prepareSpec`）は medium を持たず、文書の図として扱う（前と同じ）。
- 変異（手で当てて戻した）:
  - `lib/bands/cause.ts` の `textSizes` を `texts` に戻す → 1 件落ちる（中核の印のテスト）。m1 は直っている。
  - `lib/preset.ts` の medium の条件を消す → 4 件落ちる。`lib/dsl/diagram.ts` の throw を `opts.day !== undefined` に戻す → 1 件落ちる。
    `presetDefaults(preset, {...opts, medium})` を `opts` に戻す → 1 件落ちる。m5 は直っている。
  - `lib/spec.ts`・`lib/spec-selective.ts` の `TEXT_SCALE_WITH_CANVAS` の行をそれぞれ消す → どちらも 1 件落ちる。m4 は直っている。
  - `lib/spec-selective.ts:149` を `given.width ?? doc.width` にする → 1 件落ちる。m3 は直っている。
  - `lib/layout-curve.ts:11` の `|| ctx.d.textScale !== undefined` を消す → 1 件落ちる。ADR D1 にも `curve` が入った。m6 は直っている。
  - `pptx-diagram.ts:36` の `{preset: true}` を消す → 1 件落ちる。`slides-diagram.ts:124` に `{preset: true}` を足す → 1 件落ちる。m2 は直っている。
  - `show-diagram.ts:114` の `{preset: true}` を消す → 通る（round 1 で「`show` は呼び出しの 1 行なので、レビューで見る」とした分。行はある）。

確認できたこと（問題なし）:

- m1: 中核の印の大きさは `CORE_BADGE_SIZE`（`lib/cause-roles.ts`）1 つになり、emit と `textSizes` が共有する。印のある帯だけ足す。
- m4: 両方の `assemble` が、`width` と `canvas` の検査の隣で path `textScale`、spec の言葉の文を返す。selective は `prepareSpec` で `SpecError` になる。
- m5: `presetDefaults` と `diagram()` の throw が、どちらも「medium が `doc` でない」で判定する。図の preset・案件の preset・`textScale` で `theme: 1` の扱いが揃い、
  `theme: 'blue', medium: 'slide'` はどれも受けない。ADR D2 に owner の決定が 1 行入った。
- n1: `lib/core.ts` の検査の値に「レイアウトの余白ではない」のコメント。n2: README の総数を消した。
- n3: schema の `enum` は `Object.keys(PRESETS)`（spec は `false` を足す）、型は `PresetName`。`pnpm schema` の出力は変わらず（`schema-files` が通る）。
  `test/fixtures/side-effects.json` の `lib/schema-files.ts` 16 → 17 は、モジュールの最上位に増えた `Object.keys(PRESETS)` の呼び出し 1 つ分で、数は合う
  （`side-effects` のテストが通る）。`lib/types/*.ts` の `import type` は実行時の依存を足さない（`core-purity`・`pure-*`・`web-entry` が通る）。

## Blocker

なし。

## Major

なし。

## Minor

### m1. `canvas` の原因の木（`coreDriver`）に、新しく `slide-min-text`（warn）が出る。README にも PR 本文にも書いていない

- 場所: `lib/bands/cause.ts:41`（`textSizes` に `CORE_BADGE_SIZE` を足す）、`lib/fit.ts:29`（`minTextSize` は `textSizes` から求め、`analyzeFit` の `effectiveFont` になる）、
  `lib/core.ts:430`（`canvasFindings` は `effectiveFont < minText` で warn）。
- 起きること: round 1 m1 の直しは文書の図の `doc-small-text` のためだが、同じ `textSizes` を `canvas` の `slide-min-text` も読む。中核の印は `canvas` でも 14px 固定で描くので、
  `coreDriver` を使う `canvas` の図はどれも「最小の文字が 14px(cause の 14px)。スライド用キャンバスは 24px 以上」の warn になる。描かれる SVG は変わらない。
  - 印は本当に 14px なので、見逃していた指摘が出るようになっただけで、検査としては正しい（round 1 でもそう見込んだ）。
  - ただ、利用者は印を大きくできない（ADR D1 で倍率に従わないと決めた部品）。直す手は `coreDriver: false` か `accept` だけ。`check --strict` を CI で回す案件の
    `canvas` の原因の木は、上げただけで落ちる。JSON spec の `canvas` と `coreDriver` を使う MCP の図も、毎回同じ warn を受ける。
  - 文が「cause の 14px」で、本文（24px 以上）でなく印のことだと読み取れない。`doc-small-text` の文も同じ（`test/text-scale.test.ts:141` が `cause.*14px` を見る）。
  - slide の図（`day`）でも `effectiveFont` は印を含むようになる。本文が 14px の今の役割では値は変わらない（確かめた）が、`fill` で文字を広げた原因の木では
    `effectiveFont` が下がり、`recommendedMaxHeight` と `<img>` の `max-height` が変わりうる（`fill` の図では確かめていない）。
- 再現: `diagram({theme: 'blue', title: 't', legend: false, canvas: 'slide'}).add(causeTree([...4 ノード], [...3 本], {coreDriver: true}))` を `checkDiagram` に渡す →
  このブランチは `slide-min-text:warn`、`origin/main` は findings 0。SVG の hash は同じ。
- 直し: README の `canvas` か `causeTree` の節に、chat の行（README の `chat(...)` の表の「`slide-min-text` が出る(`accept` で許す)」）と同じ書き方で 1 行足す。
  「`canvas` で `coreDriver` を使うと、中核の印（14px 固定）で `slide-min-text` が出る。`accept` で許す」。PR 本文の挙動の変わる所にも書く。
  文に印だと分かる言葉を入れたいなら、`smallTextSources` の名前の付け方を変える必要があり、この PR の外でよい（ADR D1 の「後で役割から読むように直す」で消える）。

## Nit

### n1. `textScale` の throw の文と、いくつかの注・README が、まだ「`day` の図」で書いている

- 場所: `lib/dsl/diagram.ts:70`（文「canvas・slide・fill・day とは一緒に書けない」）、`lib/preset.ts:2`（「a canvas / slide / fill / day figure is never changed」）、
  `lib/types/core.ts` の `DiagramOpts.preset`・`textScale` の注（「day figure」「Not with … day」）、`README.md:1851`（「`day: 1 | 2` の図とは一緒に書けない」）。
- 起きること: 判定は medium になった。`diagram({theme: 'blue', medium: 'slide', textScale: 1.25})` は throw するが、文は利用者が書いていない `day` を挙げ、`medium` を挙げない。
  逆に `diagram({day: 1, medium: 'doc', textScale: 1.25})` は throw しないが、README の文面では書けないことになる（どちらも `examples/` には無い形）。
- 直し: 文を「文書の図(medium が doc)の文字の倍率。canvas・slide・fill・medium: 'slide'(day の図)とは一緒に書けない」のようにし、注と README の 1 行も
  「medium が `doc` でない図（`day: 1 | 2` の既定）」に揃える。`theme: 1` に効くことを README にも 1 行書くとよい（ADR D2 にはある）。

## 判定

converged: yes（Blocker 0 / Major 0 / Minor 1 / nit 1）。round 1 の m1〜m6・n1〜n3 はすべて直っていて、m1〜m6 は新しいテストが変異で落ちる（`show` だけは round 1 の判断どおりテストなし）。
medium で見分ける直しは、既存の `day: 1 | 2`・`canvas`・`slide`・`fill` の図の扱いを変えない。残る m1 は README と PR 本文への 1 行で足り、コードを変える必要はない。
