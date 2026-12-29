# PR #754 レビュー round 1（文書の図の文字の倍率 `textScale` と `preset: 'ebook'`。ADR 0144 U1・U2）

対象: `feat/ebook-preset`（d3c3631b。e57f9e11・22d572a7・bf881c7e・d3c3631b）、base `main`（5e12fa59）。
仕様: `docs/adr/0144-ebook-preset-and-box-fit.md`（D1・D2・D4、U1・U2。U3 `box({fit: 'content'})` はこの PR の外）と `docs/adr/0144-opus-review-round1〜3.md`、`AGENTS.md`。
読んだもの: 差分のすべて（`lib/core.ts`・`lib/tokens.ts`・`lib/preset.ts`・`lib/dsl/diagram.ts`・`lib/load-source.ts`・`lib/config.ts`・`lib/spec-selective.ts`・
`lib/spec-schema.ts`・`lib/schema-files.ts`・`lib/spec-result.ts`・`lib/canvas-findings.ts`・`lib/layout-curve.ts`・`lib/layout-swimlane.ts`・`lib/bands/{bars,plane,swimlane}.ts`・
`lib/quadrant.ts`・`lib/layout-util.ts`・`lib/legacy-core.ts`・CLI の 5 つ・README・skill・テスト 2 本）と、周りの `lib/spec.ts`（`assemble`）・`lib/deck-render-figure.ts`・
`lib/deck-render-spec.ts`・`lib/deck-layout.ts`（`widenDiagram`）・`lib/fit.ts`（`smallTextSources`）・`lib/band-text-sizes.ts`・`lib/bands/cause.ts`・`lib/emit-cause.ts`・
`lib/tree.ts`・`lib/layout-cause.ts`・`check-diagram.ts`（drift の鍵と notes）・`drift-cache-io.ts`・`slides-diagram.ts`、`loadDiagram` / `renderSource` の呼び出し元すべて。

試したこと（スクラッチの一時スクリプト。worktree には何も残していない）:

- `node_modules/.bin/tsc -p .`: 通る。変更した .ts の `biome lint`: 通る（info 5 件のみ）。
- `node --test test/text-scale.test.ts test/ebook-preset.test.ts`: 26/26。関連の `canvas*`・`connect-label-canvas`・`crt-canvas-scale`・`deck-figure-*`・`core-purity`・`pure-*`・`web-entry`・
  `schema-files`・`rule-locations`・`render-source`・`spec-selective`・`quadrant`・`plane-*`・`bars-options`・`swimlane-auto`・`width-fit`・`fit-rule` ほか 27 本（449 件）: 失敗 0。
- CI: `golden (examples/out)` の SVG の golden（`pnpm golden --no-cache`）は一致。PowerPoint の golden は `0 changed, 1 new of 241`（`text-scale` が新しいだけ）で落ちている。
  既存の図の SVG・PPTX はどちらも変わっていない。PR 本文の「残り」どおり、マージ前に `pptx-golden.yml` の作り直しが要る。
- 全例（canvas・slide・fill・day を除く）を `textScale: 1.25` で描き、SVG の `font-size` が 18 未満の文字を全部拾って `doc-small-text` と突き合わせた。
  出たのは `chat`・`comic`・`wireframe`・`screens` の 9 例（どれも `doc-small-text` が名前を挙げる）と、`toc-core` の「中核」の印（挙げない。m1）。
- `textScale: 1` を書いた図と書かない図（箱・札・番号・矢印のラベル・`bars`）: 1 バイトも違わない。
- 公開の `renderDiagram(diagram({preset: 'ebook'}))`: 幅 640、本文 18px（3 回目 E1 のとおり、図に書いた preset は `diagram()` で解決されている）。
- 箱の札と手順の番号を最初の行に置いた図（`textScale` 1・1.25・1.5）: どれも problems 0、箱の上端 20 のまま。
- `curve` の軸のラベル: 倍率なし 14px・高さ 260、1.25 で 18px・高さ 272、problems 0。
- JSON spec: `"canvas"` と `"textScale"` を一緒に書くと、`validateSpec` は path `''` で DSL の文（`diagram({textScale}) は…`）を返し、`renderSpec`（selective）は
  `SpecError` でない `renderBands: textScale は…` を投げる（m4）。`"canvas"` と `"preset": "ebook"` は黙って効かない（幅 1280・本文 24px。ADR どおり）。
- 変異（手で当てて戻した。2 本のテストで見た）:
  - `lib/bands/plane.ts` の条件を `canvas &&` に戻す → 1 件落ちる（全例の一覧）。`lib/quadrant.ts:492` の `roles.tag` の分岐を消す → 1 件落ちる。
  - `lib/layout-curve.ts:11` の `|| ctx.d.textScale !== undefined` を消す → 26/26 通る（m6）。
  - `show-diagram.ts:114`・`pptx-diagram.ts:36` の `{preset: true}` を消す → どちらも 26/26 通る（m2）。
  - `lib/spec-selective.ts:149` を `given.width ?? doc.width` にする → 26/26 通る（m3）。
  - `lib/core.ts:149` の `marginScale` を `geometryScale` にする → 26/26 通る（実装者の報告どおり。n1）。

確認できたこと（問題なし）:

- 余白の倍率と文字の倍率は分かれている。レイアウトが使う余白と間隔は `prepareLayoutAt` の `spacing`（`lib/core.ts:343-345`。`canvas || slide` のときだけ `scale` で広がる）で、
  `textScale` は届かない。文字の倍率は `rolesAt(!!canvas || textScale !== 1, scale)`（`canvasRoles`。矢印のラベル・札も）と、帯に渡る `geometryScale`（`:141`、`:288`）。
  幅 940・倍率 1.25 で箱の `x` は 20、幅は 900（テスト `test/text-scale.test.ts:20` も実際の箱の幅を見ている）。線の太さも変わらない。
- D1 の「従うもの」: swimlane の 2 か所（`lib/layout-swimlane.ts:97`・`lib/bands/swimlane.ts:73`）、`plane`・`bars` の `labelRole: 'note'`、`roles.tag` を読む手順の番号・
  `quadrant` の折り返し幅・`tree` の札。コメントも直っている（3 回目 E3）。
- D1 の throw: 範囲の外・有限でない値・文字列、`canvas`・`slide`・`fill`・`day` との組み合わせ（`lib/dsl/diagram.ts:68-71`、`lib/core.ts:138` も同じ条件で守る）。
- D1 の `doc-small-text`: `canvas` でないときだけ、`round(14 × textScale)` 未満の文字を info で出す。`slide-min-text` は出ない。`aspect-tall` は効く。
- D2 の解決の場所: 図に書いた preset は `diagram()`（DSL）と `prepareSpec`（selective）、`specToDiagram` は `diagram()` を通るので同じ。preset が決めた幅は `widthSet` にならない。
  案件の preset は `loadDiagram(…, {preset: true})` を渡す 6 か所（`build-diagram.ts:227`、`check-diagram.ts:461`・`:510`、`lib/render-source-file.ts:55`、
  `pptx-diagram.ts:36`、`show-diagram.ts:114`）だけで、`loadDiagram` の既定は off。`check-diagram.ts:362`（notes の突き合わせ）・`notes-diagram.ts`・`slides-diagram.ts:124`・
  `lib/deck-render-figure.ts:115` は渡さない。`applyConfig` には入っていない。drift の鍵（`drift-cache-io.ts:118`）は設定全体を含むので、preset を変えれば作り直される。
- `preset: false`・書いた `width`（`'fit'` も）・書いた `textScale` が preset に勝つ（図の preset と案件の preset の両方）。`preset: false` の図は今とバイト単位で同じ。
- `showTitle` は preset に入っていない。知らない名前は図では throw、設定ファイルではファイル名つき。設定ファイルの `false` は断る。
- JSON spec・schema: `textScale`（1〜1.5）と `preset`（`'ebook'` か `false`）。`schema/*.schema.json` は作り直されている（`schema-files` が通る）。`SPEC_FIELDS` にも足してある。
- README・skill の `workflow.md`・ADR の状態の行。

## Open question の判断: `curve` の軸のラベルを `textScale` に従わせること

従わせるのが正しい。理由は 3 つ。

1. D1 の「従うもの」は「役割を読む部品すべて」で、`curve` の軸のラベルは `canvas` では `roles.note` で描き、そのとおりに測り（`measure`）、そのとおりに報告する
   （`textSizes`。`test/canvas-icon-scale.test.ts:55`）。倍率なしの 14px は「役割が 14 だから」の固定で、役割から外れた部品ではない。
2. ADR は `plane`・`bars` の「`canvas` のときだけ」の分岐を、文字の倍率が 1 でないときにも効かせると決めている。`curve` の `ctx.d.canvas ?` も同じ種類の分岐で、
   広げ方（ラベルの周りの余白を `k` 倍し、描く領域の高さは保つ）も `canvas` で検証済みのものをそのまま使っている。
3. 従わせないと、本文 18px の図に 14px の軸のラベルが残り、`doc-small-text` が「まだ従わない部品」として出す。D1 の「従わないもの」の一覧は閉じていて `curve` は無いので、
   従わせない方が ADR から外れる。

ただし、ADR の D1 に `curve` の名前が無く、テストも無い（m6）。

## Blocker

なし。

## Major

なし。

## Minor

### m1. 原因の木の「中核」の印（14px）を `doc-small-text` が挙げない

- 場所: `lib/emit-cause.ts:28`（`font-size="14"` の固定）、`lib/bands/cause.ts:40`（`textSizes: texts`。`band.texts` だけを見て、印の大きさを入れない）、
  `lib/core.ts:430`（`smallTextSources` は `textSizes` から求める）。
- 起きること: D1 は「中核」の印を「従わないもの」に挙げ、`round(14 × textScale)` より小さい文字を `doc-small-text` で知らせると決めている。README の textScale の節も
  「これらの文字が … より小さいと、`check` が info の `doc-small-text` に部品の名前と大きさを挙げる」と書く。ところが印は `textSizes` に入っていないので、出ない。
  ADR の 3 回目のレビューは `cause.ts:36` が `textSizes` を通すとしたが、通るのは帯の本文だけだった。
- 再現: `examples/toc-core.ts` を `textScale: 1.25` で描く → SVG に `font-size="14" … >中核<` が残り、本文は 18px、`doc-small-text` は 0 件。全例を走査して、拾えなかったのはこれだけ。
- テスト: `test/text-scale.test.ts:78` は wireframe だけを見る。
- 直し: `causeDefinition.textSizes` に、中核の印がある帯なら 14 を足す（`lib/cause-roles.ts` の印の定数の横に大きさの定数を置き、emit と共有する）。
  これは `canvas` の `slide-min-text` にも効くので、`canvas` の原因の木の例の指摘が増えないかを確かめる（増えるなら、それも今まで見逃していた分）。
  `toc-core` 型の小さな図で `doc-small-text` が `cause` を挙げるテストを足す。

### m2. `show` と `pptx` が案件の preset を読むこと、`slides` が読まないことをテストが守っていない

- 場所: `show-diagram.ts:114`、`pptx-diagram.ts:36`、`slides-diagram.ts:124`。テストは `test/ebook-preset.test.ts:116-143`（`loadDiagram`・デッキ・`renderSource`）と `:168`（build・check・drift）。
- 起きること: ADR U2 のテストは「デッキの `.ts` の図・デッキの JSON の図・`slides` に効かない」を求め、3 回目 E2 は `show` を呼ぶ所に足した。`slides` に効かないことのテストが無い。
  `show`・`pptx` の `{preset: true}` を消しても 26/26 通るので、preview と PowerPoint が `build` と違う図を出すようになっても気づかない。
- 変異: 上の「試したこと」のとおり、`show-diagram.ts:114`・`pptx-diagram.ts:36` の `{preset: true}` を消す → どちらも通る。
- 直し: `:168` の CLI のテストに、同じ案件で `pptx-diagram.ts src/fig.ts` を回し、スライドの幅（`p:sldSz` の `cx`）が 640px 相当であること、`slides-diagram.ts` の図が 940 のままであることを足す。
  `show` は preview を開く CLI なので、子プロセスで回せないなら `pptx` と `slides` だけでよい（`show` は呼び出しの 1 行なので、レビューで見る）。

### m3. selective の spec で、書いた `width` が preset に勝つことをテストしていない

- 場所: `lib/spec-selective.ts:149`（`doc.width ?? given.width`）、`test/ebook-preset.test.ts:156-166`（`own` は `textScale` だけを書く）。
- 起きること: `:145` のテストは `specToDiagram`（`diagram()` を通る経路）では `width: 800` が勝つことを見るが、MCP と Edge が使う selective の経路では見ていない。
  `given.width ?? doc.width` に入れ替えても通るので、`"preset": "ebook", "width": 800` の spec が MCP でだけ 640 で描かれる回帰を止められない。
- 直し: `:156` のテストの `own` に `width: 800` を足し、`own.width === 800` を見る。

### m4. JSON spec で `"textScale"` と `"canvas"` を一緒に書いたときの誤りが、spec の誤りとして返らない

- 場所: `lib/spec.ts:94`・`lib/spec-selective.ts:86`（`width` と `canvas` は spec の誤りとして断るが、`textScale` は無い）、`lib/core.ts:138`。
- 起きること:
  - `validateSpec`（`spec.ts` の経路）は `diagram()` の throw を拾って path `''`、文は DSL の書き方（`diagram({textScale}) は文書の図(theme)の…`）で返す。
    spec を書く側（MCP の利用者や AI）には、どの欄が悪いかも、spec での直し方も分からない。
  - selective の経路（MCP・Edge）は `assemble` を通り抜け、`prepareBands` が `SpecError` でない `renderBands: textScale は…` を投げる。
    「検証の誤り」と「レイアウトの誤り」を分ける Edge では、spec の誤りがレイアウトの誤りとして返る。
- 再現: `{version: 1, title: 'J', canvas: {}, textScale: 1.25, parts: [{type: 'pyramid', layers: ['a', 'b']}]}` を `validateSpec` と `renderSpec` に渡す（上の「試したこと」）。
- 直し: 2 つの `assemble` の `width` と `canvas` の検査の隣に、`textScale` と `canvas` の組を path `textScale`、
  文「does not go with canvas: a canvas sizes its text with canvas.minText; leave textScale out」のような spec の言葉で足す。両方の経路で同じ issue が出ることをテストに足す。

### m5. 図の preset と案件の preset で、「`day` の図」の見分け方が違う（`theme: 1` の図）

- 場所: `lib/preset.ts:16`（`typeof figure.day === 'number'`）、それを `diagram()` は `opts` に（`lib/dsl/diagram.ts:66`）、`resolvePreset` は `DiagramData` に（`lib/preset.ts:23`）当てる。
  `lib/dsl/diagram.ts:70` の throw は `opts.day !== undefined` を見る。
- 起きること: `Theme` の型は `1 | 2` を含み、`diagram({theme: 1})` は medium が `doc` の文書の図になる（`lib/dsl/diagram.ts:35-36`）。このとき `opts.day` は無いが、`DiagramData.day` は `1`。
  - `diagram({theme: 1, preset: 'ebook'})` → 640・1.25 になる（`opts` に `day` が無い）。
  - `diagram({theme: 1})` に案件の `"preset": "ebook"` → 何も変わらない（`d.day` が数）。
  - `diagram({theme: 1, textScale: 1.25})` → throw しない（`opts.day` が無い）。
  同じ図が、preset を図に書くか案件に書くかで違う図になり、D2 の「どの経路で描いても同じ図」に反する。逆向きに、`diagram({theme: 'blue', medium: 'slide'})` は
  どちらの preset も受ける。
- 再現: 上の 3 つを `resolvePreset(d, 'ebook')` のあと `checkDiagram` に渡す → `640/1.25`、`940/undefined`、`940/1.25`。
- 直し: 見分けを 1 つにする。ADR の意図（文書の図だけ）に合わせるなら、`presetDefaults` と `diagram()` の throw の両方を「medium が `doc` でない」で判定する
  （`DiagramData.medium` と、`diagram()` の中で決めた `medium`）。`theme: 1` を文書の図として扱うか day の図として扱うかは ADR に 1 行書く。テストに `theme: 1` の組を足す。

### m6. `curve` の軸のラベルが倍率に従うことを、ADR もテストも持っていない

- 場所: `lib/layout-curve.ts:11`、ADR 0144 D1 の「文字の倍率に従うもの」。
- 起きること: Open question の判断のとおり、従わせるのは正しい。ただ、変異（`|| ctx.d.textScale !== undefined` を消す）で 26/26 通る。
  ADR の一覧にも名前が無いので、次に D1 を読んだ人が「一覧に無いから従わない」と直す余地がある。
- 直し: ADR D1 の「従うもの」に「`curve` の軸のラベル(`canvas` と同じく `note` の役割で描き、周りの余白も同じ比で広げる)」を足す。
  `test/text-scale.test.ts` に、`curve` の 3 つのラベルが 1.25 で 18px、倍率なしで 14px、`doc-small-text` が出ないことを見るテストを足す（`test/canvas-icon-scale.test.ts:55` の形をそのまま使える）。

## Nit

### n1. 生き残った変異（中身の幅の計算）は、検査用の値だけに効くので実害はない。ただし名前が誤解を招く

- 場所: `lib/core.ts:149-150`。
- 判断: `contentWidth` は `size('content width', contentWidth, 1)` の検査にしか使われない（`lib/core.ts` の中で他に読まれない）。レイアウトの中身の幅は `spacing.padX`
  （`:345`）から決まり、それはテスト `test/text-scale.test.ts:20` が箱の幅 900 で押さえている。`marginScale` を `geometryScale` にする変異で変わるのは、
  幅がおよそ 51px 未満の図で「中身の幅が 1 未満」と誤って throw するかどうかだけ。テストで押さえる価値は低い。
- 直し（任意）: 検査を `spacing` と同じ式から求める（`padX * marginScale` でなく、`prepareLayoutAt` と同じ `grown` を使う）か、`contentWidth` を `contentWidthFloorCheck` のような
  名前にして「レイアウトの幅ではない」とコメントで書く。変異の報告は「検査の値だけで、レイアウトには届かない」と PR 本文に書けば十分。

### n2. README の「例の 248 図のうち 37」は、テストが描く数（241）と合わない

- 場所: `README.md:1870`、`test/ebook-preset.test.ts:197`。
- 起きること: 248 は ADR の試算の数で、今の `examples/` は 241 ファイル（`_` で始まるものを除く。CI の PPTX golden も `of 241`）。数が変わるたびにずれる。
- 直し: 「例のうち 37 図（一覧は `test/ebook-preset.test.ts`）」のように総数を書かないか、241 にする。

### n3. preset の名前を 4 か所で手で並べている

- 場所: `lib/preset.ts:5`（`PRESETS`）、`lib/schema-files.ts:189`（`enum: ['ebook']`）、`lib/spec-schema.ts:22`（`enum: ['ebook', false]`）、`lib/types/core.ts`・`lib/types/project.ts`（`'ebook'`）。
- 起きること: ADR は「ほかのプリセットは表に足すだけ」とするが、足すと schema 2 つと型 3 つも直す必要があり、直し忘れても `PRESETS` 側のテストは通る。
- 直し: schema の `enum` を `Object.keys(PRESETS)`（spec は `[...Object.keys(PRESETS), false]`）から作り、型は `PresetName` を使う。

## 判定

converged: yes（Blocker 0 / Major 0 / Minor 6 / nit 3）。余白と文字の倍率の分離、中身の幅、preset を読む場所、`preset: false` と書いた幅の優先は ADR どおりで、既存の golden も変わらない。
Minor はどれもこの PR の中で小さく直せる。マージ前に `pptx-golden.yml` の作り直しが要る（PR 本文の「残り」）。
