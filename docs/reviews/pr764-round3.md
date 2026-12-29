# PR #764 review (Opus, round 3)

対象: base `origin/main` @ `23663c02`(merge-base。今の `origin/main` は `495f525a`) … head `feat/deck-ts-named-export` @ `9f3a7edd`(ADR 0148、決定)

## 結論

2 回目の m1 は直っている。PR 全体を、前の round の結論に頼らずに見直した。コードは ADR 0148 の D1〜D6 と食い違わず、直すべき所は無かった。残ったのは AGENTS.md の約束の 1 件(ADR の状態の行)だけ。

手で確かめたこと:

- D1(`lib/deck-file.ts:61-69`): `.ts` / `.json` で終わるものはパスのまま、そうでないときだけ最後の `.ts#` で切る。名前の形はファイルの有無より先に見る(`none.ts#a#b` は名前の誤りになり、ファイルが無いとは言わない)。無いファイルの文に名前は付かない。`#default` は `exports` に入らない。`x.json#a` は今と同じ誤り。誤りの文は ADR と同じ。
- D2(`lib/load-source.ts:45-74`): 3 つの文、添え書き(図そのもの・Promise・undefined・`#svg` / `#html`)、関数の export の一覧(`default` を除く・辞書順・最大 8)、既定の export の「図を返さなかった」は ADR の文のとおり。`isDiagram`(`add` が関数・`bands` が配列)は、図を作る所が `lib/dsl/diagram.ts` の `diagram()` だけ(`bands: []`)なので、今の既定の export のデッキを誤りにしない。`loadDiagram` / `importDefine` は `importModule` / `defaultExport` に切り出しただけで、`build`・`check`・`show`・`pptx`・`notes`・`slides <source.ts>` の振る舞いと文は変わらない(D6)。
- D3 の名前の届き方: `renderDeckFigure` / `drawColumnFigure` / `fillWidthWarning` を呼ぶ所をリポジトリ全体で grep した。デッキの経路(`lib/present/render-deck.ts:109,129,140`・`lib/deck-plan-node.ts:53,69,81`、中の `sourceAt`・`sourceSearchable`・`fillWidthWarning` の読み込みと探索の `base`)のすべてに名前が届いている。`growColumnFigure` は `.ts` の図をそのまま返し、中の `renderDeckFigure` は spec だけを描く(ADR どおり変えない)。`readDeckFile` を呼ぶのは `loadDeck`(テストだけ)と `loadDeckSelective`(`site`・`planDeckFile`・`serve` の `render-thread`)で、`finishDeckFile` は `loaded` をそのまま渡すので `exports` は落ちない。`slides <deck.json>`・`pptx-deck` は `planDeckFile`、`serve`・`site` は `renderDeck` を通る。名前なしで `.ts` の図を読むデッキの経路は残っていない。
- D3 の 1 回の import: `loadOnce`(`lib/deck-render-figure.ts:113-135`)は図の Map を `sourceLabel` の鍵で先に見て、無いときだけ `WeakMap<read, Map<ファイル, Promise<モジュール>>>` から `importModule(src, {fresh})` を取る。`seedVideos` は受けた Map をそのまま返すので、WeakMap の鍵は 1 回の描画で 1 つ。`fresh` でも 1 回の描画で 1 回、次の描画は新しい `read` なので読み直す。`sourceLabel` の鍵は、名前が識別子(`.` を含まない)なので `a.ts#b.ts`(ファイル)と `a.ts` の `#b` が重ならない。
- 既定の export のデッキ: 図の Map の鍵は `sourceLabel(src, undefined) === src` で今と同じ。`configureMeasure` → import → `applyConfig` → `sourceDir` の順も `loadDiagram` と同じ(`preset` はデッキでは今も使わない)。`serve` の slide の cache は `.ts` の図のあるスライドを今も鍵に入れない(`render-deck.ts:85` の `hasSource`)ので、名前の影響を受けない。
- D3 の公開のサイト: `placeholderReason` の `(?:#[^:\s]+)?` は、`/w/plan.ts#a: …`・`/w/a.ts#b.ts: …`(そういう名前のファイル)・`/w/a#b.ts: …` のどれでも頭をファイル(と名前)まで切り、誤りの全文を出さない。`failedSlides` は `figureHeads` の頭を `:` まで含めて比べるので、既定と `#b`、`#b` と `#boom` を取り違えない。`site-diagram.ts:196` の例外の全文は標準エラーだけ。
- D4: `site-cache-io.ts:171` は名前があるときだけ `export` を足す。既定の export の鍵は固定値(`22a730a3…`)で守られ、`#a` → `#b`・helper・ファイルの書き換えで描き直すことを `site` を回して見ている。`#default` は `exports` に入らないので鍵も同じ。
- D5・D6: schema の pattern と文(`pnpm schema` の生成物と一致。`schema-files` が通る)、README の 1 行、`references/slides.md` の 3 行は ADR と実装に合う(`slides <deck.json>` が `planDeckFile` を通ることも確かめた)。
- 例: `examples/highlight-table.ts` の数字は合う(412+368+295=1,075、全 10 拠点 1,981、54.3%、4 位以下は 210 件以下)。拠点名は「拠点 A」〜「拠点 J」、出典は「説明用の作り話のデータ」、テストの文も「仮の表」「項目の説明」など。作り話の一般的な文だけ。`top()` は `[...SITES].sort()` で写しを並べ替え、既定の export(`export default top`)も持つ。
- `npx tsc --noEmit -p .` は通る。`biome lint`(変えた `.ts`)の警告は `site-diagram.ts:206` の 1 件で、この PR が触っていない行(main からあるもの)。`test/deck-ts-named-export.test.ts`(11 件)と `schema-files`・`site`・`site-cache`・`side-effects`・`pure-exports`・`deck-fill-width-warning`・`deck-fill-width`・`deck-refs`・`core-purity`・`pure-entries`・`web-entry`・`deck-source`・`deck-columns`・`deck-areas`・`deck-video`(計 141 件)は通る。
- CI(`gh pr checks 764`、head `9f3a7edd`): smoke(6)・golden・ooxml-xsd・pack・test (2/3) が pass。test (1/3)・(3/3) は走っている途中(結果はまだ見ていない)。

converged: yes(Blocker 0・Major 0・Minor 1・Nit 0)。m1 は文書の 1 行で、コードは直さなくてよい。

## 前の round

| 指摘 | 状態 | 確かめたこと |
| --- | --- | --- |
| 1 回目 B1・m1・m2・n1〜n3 | 直ったまま | 2 回目で確かめたものから、該当する行は変わっていない(`9f3a7edd` はテストと 2 回目のレビューの文書だけ) |
| 2 回目 m1 自動の段の `fillWidthWarning` に名前が届くことを見ていない | 直った | `test/deck-ts-named-export.test.ts:152-167` が、既定の export の無い `t.ts`(`fixed` は `width: 1200`、`free` は幅なし)を `columns: [{figure: 't.ts#fixed'}, {figure: 't.ts#free'}]` で描き、`renderDeck` の `warnings` と `planDeckFile` の `warn` のそれぞれに `^slides[0].columns[0].figure: [deck-fill-width]` が 1 行あることを断言する。作業用の写しで `lib/present/render-deck.ts:140` の `name: named(figureKey(i, j))` を消すと、このテストが落ちた。`lib/deck-plan-node.ts:81` の同じ所を消しても落ちた(どちらも `pass 0 / fail 1`)。既定の export の無いファイルなので、名前を落とすと読み込みの誤りが握りつぶされて警告が消え、それをテストが捕まえる |

## 指摘

### m1 (Minor): ADR 0148 の状態の行が「決定」のまま。U1・U2 を実装したことが書かれていない
- `docs/adr/0148-deck-ts-named-export.md:3`(この PR の diff に ADR のファイルが無い)。
- 根拠: AGENTS.md:42「公開の振る舞い(CLI の出力・オプション・公開 API・メッセージ)を変えたら README と、該当 ADR の状態の行を直す」。この PR はデッキの `figure` の新しい書き方と、D1・D2 の新しい誤りの文を足す(公開の振る舞いとメッセージ)。README は直したが、ADR の状態の行は直していない。ほかの ADR は実装の PR で直している(0143 は `4869f2c4` で「実装済み」、0146 は「U1 実装済み（#742）。U2 実装済み（…）」)。今のままだと、ADR を読んだ人(と AGENTS.md:6 の「担当する ADR を読む」エージェント)が、まだ実装されていないと読む。
- 直し方: `docs/adr/0148-deck-ts-named-export.md:3` を `- 状態: 実装済み（U1・U2、#764）。決定（2026-12-29、オーナーが推奨をすべて採った: …）` のように直す(決定の経緯は残す。0146 と同じ書き方)。コードとテストは変えなくてよい。
