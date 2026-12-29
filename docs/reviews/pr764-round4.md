# PR #764 review (Opus, round 4)

対象: base `origin/main` @ `23663c02`(merge-base) … head `feat/deck-ts-named-export` @ `1bf6e7fe`(ADR 0148、決定。U1・U2 実装済み)

## 結論

3 回目の m1 は直っている。3 回目の head(`9f3a7edd`)からの変更は `1bf6e7fe` の 1 つだけで、触ったのは `docs/adr/0148-deck-ts-named-export.md` の状態の行と `docs/reviews/pr764-round3.md`(3 回目のレビューの文書)の 2 ファイル。コードとテストは変わっていないので、3 回目までに確かめたことは崩れていない。

そのうえで、前の round の結論に頼らずに PR 全体をもう 1 度見た。新しい指摘は無い。手で確かめたこと:

- デッキの経路で名前なしに `.ts` の図を読む所が残っていないか: `sources.get(` / `renderDeckFigure(` / `drawColumnFigure(` / `fillWidthWarning(` / `growColumnFigure(` / `loadDiagram(` / `importDefine(` をリポジトリ全体で grep した。デッキの描画は `lib/present/render-deck.ts`(`serve`・`site`)と `lib/deck-plan-node.ts`(`pptx-deck`・`slides <deck.json>`)の 2 つだけで、そのどちらも `named(figureKey(i, j))` を `renderDeckFigure`・`drawColumnFigure`・`fillWidthWarning` に渡している。`growColumnFigure` は `.ts` の図をそのまま返す(ADR D3)。`fillWidthWarning` の中の探索(`base`)と `renderDeckFigure` の中の `fillWidthWarning`・`sourceSearchable` も名前を受け取って渡している。`loadDiagram` を名前なしで呼ぶ残りの所(`build`・`check`・`show`・`pptx`・`notes`・`slides <source.ts>`・`render-source-file`)は、どれも単独の CLI の経路(D6)。`sources` をファイルとして使う所(`render-thread.ts:39`・`site-diagram.ts:194`・`site-cache-io.ts:167-204`)は、パスのままで正しい。`readDeckFile` を呼ぶのは `loadDeck` と `loadDeckSelective` だけで、どちらも `finishDeckFile` を通り、`exports` は落ちない。
- ADR の「確かめ方」と、テストの対応: 切り分け(`a#b.ts`・`a.ts#b.ts`・`#概要`・`#default`・`columns`)、断る形(`plan.ts#`・`#a-b`・`none.ts#a#b`・`#1st`・`x.json#a`・`columns`・`cells`・無いファイルの文に名前が付かないこと)、2 枚のスライドと `cells` と `columns` に置いた 2 つの export(`renderDeck` の `fresh` あり・なし、`planDeckFile`)、D2 の 3 つの文と添え書き、デッキの既定の export の文、`build` の文が今のままであること、`'fill'`、段の探索、自動の段の `deck-fill-width`(`renderDeck`・`planDeckFile`)、読み直し(`.ts` と helper)、`failedSlides`(描いた側の `errors` で)、`placeholderReason`、監視のファイルに `#` が入らないこと、cache(既定の鍵の固定値、`#a` → `#b`、helper、ファイル)、schema、新しい例のデッキ。ADR の項目に抜けは無い。ADR の変異 5 つ(`placeholderReason` の `#`・cache の鍵の `export`・WeakMap・WeakMap の `fresh`・`failedSlides` を `sources` の値で比べる)は、それぞれ上のテストの断言で落ちる形になっている(最後のものは、頭 `plan.ts#boom:` が `plan.ts:` に合わず `null` が返り、`[1]` の断言で落ちる)。
- もっともらしい誤りで通ってしまうテストが無いか: 1 回の import の数の断言は、`fresh: false` の回を `before === 0 ? 1 : 0` とし、Node のモジュールの cache の分を正しく見込んでいる。`fresh: true` の回は 1 回だけ動くことを見ており、WeakMap をやめると落ちる。`planDeckFile` はスライドごとの図の文で 2 つの export の取り違えを捕まえる。`site --keep-going` のテストは、同じファイルの既定の export(1 枚目)・`#boom`(2 枚目)・`#b`(3 枚目)を並べるので、前に寄せる誤りも名前の前方一致(`#b` と `#boom`)の誤りも捕まえる。
- 文書: README の 1 行、`references/slides.md` の 3 行、schema の pattern・`patternErrorMessage`・`description` は実装と合う(`slides <deck.json>` が `planDeckFile` を通ること、`check plan.ts` が既定の export だけを見ること、`examples/` の `.ts` に既定の export が要る理由)。ADR の状態の行は 0146 と同じ書き方(決定の経緯を残し、後ろに「U1 実装済み（#764）。U2 実装済み（#764。…）」)。U2 の中身として挙げた schema・`references/slides.md`・README・2 つの例は、diff にある。
- 例の文: `examples/highlight-table.ts` と `-named-deck.json` は「拠点 A」〜「拠点 J」、「説明用の作り話のデータ」で、人や組織に寄った文は無い。数字は合う(412+368+295=1,075、全 10 拠点 1,981、54.3%、4 位以下は 210 件以下)。テストの文(「仮の表」「項目の説明」「本文」「図 overview」など)も作り話の一般的なもの。
- `npx tsc --noEmit -p .` は通る。`node --test test/deck-ts-named-export.test.ts test/schema-files.test.ts test/pure-exports.test.ts test/side-effects.test.ts test/site.test.ts` は 40 件すべて通る。
- CI(`gh pr checks 764`、head `1bf6e7fe`): golden・ooxml-xsd・pack・smoke (macos-latest, lts/*) が pass。test (1/3)〜(3/3) と、ほかの smoke 5 つは走っている途中(結果はまだ見ていない)。この head の変更は Markdown の 2 ファイルだけなので、3 回目の head と結果は変わらないはず。

converged: yes(Blocker 0・Major 0・Minor 0・Nit 0)。

## 前の round

| 指摘 | 状態 | 確かめたこと |
| --- | --- | --- |
| 1 回目 B1・m1・m2・n1〜n3 | 直ったまま | 3 回目の head から、コードとテストは変わっていない(`git diff 9f3a7edd..1bf6e7fe --stat` は ADR と 3 回目のレビューの 2 ファイルだけ) |
| 2 回目 m1 自動の段の `fillWidthWarning` に名前が届くことを見ていない | 直ったまま | 同上。`test/deck-ts-named-export.test.ts:152-167` はそのまま |
| 3 回目 m1 ADR 0148 の状態の行が「決定」のまま | 直った | `docs/adr/0148-deck-ts-named-export.md:3` が「決定（2026-12-29、…）。U1 実装済み（#764）。U2 実装済み（#764。schema・`references/slides.md`・README・`examples/highlight-table.ts` と `examples/highlight-table-named-deck.json`）」になった。決定の経緯は残っている。AGENTS.md:42 の約束を満たす |

## 指摘

なし。

(参考。指摘にはしない: `lib/deck-render-figure.ts:106` の `/** A reader of .ts figures that reads each once into loaded … */` は、`seedVideos` の JSDoc の上に重なった古い行で、`origin/main` からあるもの。この PR は `loadOnce` の上に正しい JSDoc を書いたので、同じ説明が 2 か所に残っている。消すなら別の小さな直しでよい。)
