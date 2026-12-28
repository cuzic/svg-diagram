# PR #738 review (Opus, round 2)

対象: `feat/deck-table-heavy` @ `709b088d`(ADR 0095 D33、round 1 の指摘への修正)

## 結論

B1・M1 は直っている。付録は `slidePaths(written)` で引き継ぎを見て判定し(付録の最初の 1 枚・扉の表紙・入れ子の付録の節・付録の問いのスライドで出ないことを手で確かめた)、表の判定は書き手が `figure`・`columns`・`cells` を書いたスライドだけにした(部 1 つの `here`、`map: {}` の章の表、`map: {items}` の一覧の表のどれも数えないことを手で確かめた)。`areas`/`cells` の表は数える。

`written` と `deck` の食い違いも見た。`prepareDeck` の各段(`withRefs`・`withItems`・`withMaps`・`withQuestions`・`withTrails`・`withLists`・`withPageNumbers`)はどれも `slides.map` で、枚数も順も変えない。`map`・`here` のスライドは検証で `figure`・`columns`・`areas`・`cells` を書けない(`lib/deck-sections.ts:96`)ので、`writersOwn` が書き手の図と取り違えることも無い。呼び出し元 3 つ(`lib/deck-plan-node.ts:105`・`lib/present/render-deck.ts:204`・`lib/pptx-deck-edge-core.ts:59`/`:243`)は、どれも `prepareDeck` の前の同じデッキを `written` に渡す(ノードは `finishDeckFile` の `written: loaded.deck`)。`.ts` の図のスライドは `figure` が抜かれているので `writersOwn` が false になるが、もともと判定しない(`digests` に `undefined`)ので結果は同じ。

手で当てた変異: `writersOwn` を外す、付録の判定をスライド自身の `section` に戻す、`- 1e-9` を外す。どれも `test/deck-rules.test.ts` の D33 が落ちる。`node --test test/deck-rules.test.ts`(24 件)と `npx tsc --noEmit -p .` は通る。

残るのは、round 1 の m1・m2 で頼んだテストの 2 件の抜けと、`written` を渡さないときの戻り、ADR の部品名の書き方。converged: yes(Blocker 0・Major 0)。

## 前の round

| 指摘 | 対応 | 判定 |
| --- | --- | --- |
| B1 付録の引き継ぎ | `slidePaths` を export し、`slidePaths(written)` で判定。テストに扉の表紙・付録の最初の 1 枚・本編へ戻る形を足した | 直った |
| M1 デッキが作る表 | `writersOwn` で書き手の図だけ判定。ADR D33 に 1 行。テストに部 1 つの `here` | 直った(`map: {items}` のテストは無い。m4) |
| m1 警告が 2 件 | ADR D33 に「2 件出す(続きは場所、割合はデッキ全体)」と決めた | 答えとして妥当(件数を固定するテストは無い。m4) |
| m2 テストの抜け | 表の `columns` をオブジェクトに、`validateDeck` で妥当を確かめ、`accept`・`run` だけ・`share` だけ・浮動小数の境目を足した | ほぼ直った(m4) |
| m3 説明の抜け | README 79 行目に `appendix`、workflow.md に「6 枚以上のうち」 | 直った(MCP プラグインの件は PR 本文で確認のこと) |
| n1 `limits` | `written.tableHeavy` だけに | 直った |
| n2 浮動小数 | `- 1e-9`。0.07・100 枚のテスト | 直った |
| n3 数えない部品 | ADR D33 に 1 行 | 直った(名前の書き方は n5) |

## 指摘

### m4 (Minor): round 1 で頼んだテストが 2 つ足りない
- `test/deck-rules.test.ts:278-287`。
- 根拠:
  - M1 の場面のうち `map: {items}` の一覧の表(`lib/deck-items.ts` の `itemTableFigure`)のテストが無い。`here` は `withMaps`、`map: {items}` は `withItems` と、表を作る経路が別なので、片方のテストでは他方を守れない。手で確かめたところ今は数えない(`items`・`itemKinds` と `{title: '宿題の一覧', map: {items: 'q'}}` + 表 2 枚 + 図 4 枚で 0 件)。
  - m1 の答えとして ADR D33 に「続きと割合の両方に当たれば 2 件出す」と決めたが、2 件出ることを固定するテストが無い(今のテストは、どれも 1 件か 0 件)。
- 直し方: 上の `map: {items}` のデッキで `[]` を、`{slides: [...tab(3), ...fig(3)]}` で続きと割合の 2 件(`['slides[0] 表だけのスライドが 3 枚続く（1〜3 枚目）', 'slides 図のスライド 6 枚のうち 3 枚（50%）が表だけ']`)を見る 2 行を足す。

### n4 (Nit): `written` を渡さないと、デッキが作る表をまた数える
- `lib/deck-rules.ts:261`(`written: DeckSpec = deck`)と `:304`(`writersOwn`)、`lib/deck-file.ts:14`(`written?: DeckSpec`)。
- 根拠: `writersOwn` は `written` のスライドに `figure` があるかを見る。`written` を省くと `deck`(`prepareDeck` の後)を見るので、`withMaps`・`withItems` が入れた `figure` を書き手のものと読み、M1 が戻る(上の 3 つのデッキで、`deckFindings(prepareDeck(d))` だけで呼ぶと 2 件出る)。`render-deck.ts:204` は `loaded.written` を渡すが、型は省けるので、`finishDeckFile` を通らない `LoadedDeck`(テストの組み立てなど)では黙って戻る。今の本番の呼び出しはすべて渡しているので実害は無い。
- 直し方: `deckFindings` の doc comment に「D33 の書き手の図の判定は `written` を見る。`prepareDeck` の後のデッキを渡すなら `written` も渡す」と 1 行足す。型で守るなら `LoadedDeck.written` を必須にする(この PR の範囲外でよい)。

### n5 (Nit): ADR D33 の数えない部品の名前が、部品の `type` と違う
- `docs/adr/0095-slide-writing-rules.md`(D33 の「表の形の部品のうち、`whywhy` の表・チェックシート・is/is-not …」の行)。
- 根拠: 部品の `type` は `whyWhyTable`・`checkSheet`・`isIsNot`(`lib/spec-parts/why-why-table.ts` ほか)。`whywhy` という `type` は無いので、コードの `TABLES` と照らし合わせる人が探せない。
- 直し方: `whyWhyTable`・`checkSheet`・`isIsNot` と `type` の名前で書く。

## 数

Blocker 0 / Major 0 / Minor 1 / nit 2
