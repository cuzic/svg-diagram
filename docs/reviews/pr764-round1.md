# PR #764 review (Opus, round 1)

対象: base `origin/main` @ `23663c02` … head `feat/deck-ts-named-export` @ `1fe01663`(ADR 0148、決定)

## 結論

ADR 0148 の D1〜D5 はコードにそのまま入っている。手で確かめたこと:

- D1: `readDeckFile`(`lib/deck-file.ts:62-69`)は `.ts` / `.json` で終わる文字列をパスのまま読み、そうでないときだけ最後の `.ts#` で切る。名前の形の確かめはファイルの有無より先、無いファイルの文に名前は付かない、`#default` は `exports` に入らない。誤りの文は ADR と一字一句同じ。`.json#x` は今の「a path must name …」に落ちる。
- D2: `deckExport`(`lib/load-source.ts`)の 3 つの文と添え書き(図そのもの・Promise・undefined・`#svg` / `#html`)、関数の export の一覧(`default` を除く、辞書順、最大 8)は ADR どおり。既定の export が図を返さないときの文も、デッキの経路だけ(`loadOnce` の中)に置かれ、`loadDiagram` / `importDefine` の振る舞いは変わらない(`defaultExport` へ切り出しただけ。誤りの文も同じ)。
- D3: 順は `configureMeasure` → `importModule` → 選ぶ → 呼ぶ → 図か確かめる → `applyConfig` → `sourceDir`(`lib/deck-render-figure.ts:117-133`)。`WeakMap<read, Map<ファイル, Promise<モジュール>>>` で 1 回の描画に 1 回の import、次の描画は新しい `read` なので読み直す。名前は `renderDeckFigure`・`drawColumnFigure`・`fillWidthWarning`・`sourceSearchable` の 2 か所と、`render-deck.ts` / `deck-plan-node.ts` のすべての呼び出しに届いている。`loadDiagram` を名前なしで呼ぶ所はデッキの経路に残っていない(`slides-diagram.ts:124` は `slides <source.ts>` の経路)。`finishDeckFile` は `{...loaded}` で `exports` を落とさない。動画の鍵(ファイルのパス)と `sourceLabel` の鍵は重ならない。
- D3 の公開のサイト: `placeholderReason` の正規表現は `#名前` を含めて頭を切り、誤りの全文を出さない。`failedSlides` は `figureHeads`(`sourceLabel`)で比べ、`:` まで含めて比べるので `#b` と `#boom` を取り違えない。
- D4: 既定の export だけのデッキの鍵は今と同じ(テストが固定した `22a730a3…` を `origin/main` の `slideKey` で計算し直して一致を確かめた)。`#a` → `#b`、`.ts`、helper の書き換えで描き直す。
- D5: schema の pattern・文、README・`references/slides.md` は ADR どおり。例(`examples/highlight-table.ts`・`-named-deck.json`)の文と数字は作り話の一般的なもの。例の `.ts` は既定の export も持つ。
- `npx tsc --noEmit -p .` は通る。`test/deck-ts-named-export.test.ts`・`schema-files`・`site-cache`・`deck-refs`・`deck-fill-width*`・`site`・`core-purity`・`pure-entries`・`web-entry` は通る。

ただし `test/pure-exports.test.ts` が新しい `sourceLabel` で落ちる(B1。CI の test の 1 枠も落ちている)。また、ADR が「渡し忘れると黙って悪くなる」と書いた 2 か所(段の図の `sourceSearchable`、`fillWidthWarning` の中の読み込み)は、名前を消してもテストが落ちない(m1。手で変異を当てて確かめた)。converged: no(Blocker 1・Major 0・Minor 2・Nit 3)。

## 前の round

なし。

## 指摘

### B1 (Blocker): `sourceLabel` を名指しするテストが無く、`test/pure-exports.test.ts` が落ちる
- `lib/deck-spec-core.ts:173`、`test/pure-exports.test.ts:59`。
- 根拠: `node --test test/pure-exports.test.ts` が `new pure functions that no test names: add a test` で落ち、差分は `['deck-spec-core:sourceLabel']`。新しい関数なので main では落ちない。PR の CI でも `test (3/3)` が fail になっている。テストは `figureHeads` を通して間接に使うだけで、`sourceLabel` の名前を書いていない。
- 直し方: `test/deck-ts-named-export.test.ts` で `sourceLabel` を import し、`assert.equal(sourceLabel('/w/plan.ts'), '/w/plan.ts'); assert.equal(sourceLabel('/w/plan.ts', 'a'), '/w/plan.ts#a');` を足す(`UPDATE_FIXTURES=1` でラチェットに載せるのではなく、テストで名指しする)。

### m1 (Minor): 段の図の `sourceSearchable` と `fillWidthWarning` の中の読み込みに名前が届くことを、どのテストも見ていない
- `lib/deck-render-figure.ts:149`(`fillWidthWarning` の `loadOnce(...)(source, opts.name)`)、`lib/deck-render-figure.ts:178`(`drawColumnFigure` の `sourceSearchable(..., name)`)、`test/deck-ts-named-export.test.ts:129-135`。
- 根拠: 作業用の写しでこの 2 か所の名前を消す(`(source)`・`undefined`)と、`test/deck-ts-named-export.test.ts` の 9 件はすべて通った。どちらも誤りを握りつぶす(`catch { return undefined }` / `false`)ので、既定の export の無いファイルの名前付き export は、段では幅を探さず 940 で組んで縮める(文字が小さくなる)、`'fill'` では `deck-fill-width` の警告が黙って出ない、という壊れ方をし、`errors` にも出ない。ADR D3 が「渡し忘れると … `'fill'` の幅を探さない図になる」と名指しした所で、今の `'fill'` のテストは `renderDeckFigure` を直に呼ぶ 1 か所(`:142` の経路)しか見ていない。
- 直し方: 既定の export の無いファイルで 2 つ足す。(1) 幅を書かない名前付き export を `columns` の 2 段の片方に置いて `renderDeck` で描き、その段の図が 940 でなく段の幅で組まれる(`r.slides[0]` の中の図の幅か、`drawColumnFigure(..., 640, ..., read, 'wide')` が `ok: true` を返す)ことを見る。(2) `width: 600` を書いた名前付き export を `'fill'` で `renderDeckFigure(..., {name, fill})` に渡し、`fillWidth`(`deck-fill-width` の文)が返ることを見る(`test/deck-fill-width-warning.test.ts:76` と同じ形)。

### m2 (Minor): `planDeckFile` の確かめが「ok か」だけで、名前ごとの図を描いたかも 1 回の import も見ていない
- `test/deck-ts-named-export.test.ts:95-98`。
- 根拠: ADR の確かめ方は「それぞれの図が描かれる(`renderDeck` と `pptx-deck` の `planDeckFile` の両方)」。今の断言は `planned.ok` と import の数 0 だけで、数 0 は直前の `renderDeck`(fresh なし)が Node のモジュールの cache に入れたためで、WeakMap が無くても 0 になる(空の確かめ)。`deck-plan-node.ts` で 2 つの export を取り違える(鍵を `figureKey(i)` に固定するなど)誤りは落ちない。集めた `warnings` も見ていない。
- 直し方: `planned` の各スライドの図の文(`図 overview` / `図 detail`)を `renderDeck` と同じ並びで比べ、`warnings` が空であることを断言する。数の断言は「Node の cache による」と注記して残すか、消す(1 回の import は `renderDeck` の fresh ありで見ている)。

### n1 (Nit): 新しい JSDoc が既存の JSDoc と関数の間に入り、`figurePath`・`failedSlides` が自分の説明を失う
- `lib/deck-spec-core.ts:171-174`、`lib/site.ts:164-173`。
- 根拠: `/** Where a figure's issue is … */` の直後に `sourceLabel` の JSDoc が入り、`figurePath` には説明が付かなくなった(エディタのホバーは `sourceLabel` に 2 つ目の説明を出す)。`lib/site.ts` も同じで、`failedSlides` の説明が `figureHeads` の上に残り、`failedSlides` は説明なしになった。
- 直し方: `sourceLabel` を `figurePath` の JSDoc より前に、`figureHeads` を `failedSlides` の JSDoc より前に移す。

### n2 (Nit): `Object.prototype.hasOwnProperty.call` が lint の警告になる
- `lib/load-source.ts:64`。
- 根拠: `biome lint` が `lint/suspicious/noPrototypeBuiltins` を出す(新しい警告。CI の lint を止めるかは設定しだいだが、増やさない方がよい)。
- 直し方: `if (!Object.hasOwn(mod, name))`(Node 22 で使える。モジュールの名前空間でも同じに働く)。

### n3 (Nit): D6 の「`build` / `check` の文は今のまま」の断言が弱い
- `test/deck-ts-named-export.test.ts:125`。
- 根拠: `!e.message.includes('既定の export')` は、`loadDiagram` が別の理由で投げても(例えば読み込み自体の誤り)通る。今の文が何かを固定していない。
- 直し方: `loadDiagram` が `bad-default.ts` で投げる今の文(main と同じもの)を `assert.rejects(..., {message: …})` か正規表現で固定する。または `check`(`checkDiagram(await loadDiagram(...))`)まで通して、今と同じ誤りになることを見る。
