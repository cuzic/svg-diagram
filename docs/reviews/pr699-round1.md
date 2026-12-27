# PR #699 レビュー(1 巡目): edge の描画 1 回の作業量の上限(ADR 0094 A3 段階 1、Issue #697)

Opus が、PR #562 の作り直し(head 6c118df5)を ADR 0094 の D1〜D6・A1・A2 と追記 A3 の A3-1・A3-3・A3-5、Issue #697 のスコープと突き合わせた。そのあと main(b5a285c9)を取り込んだ版でも確かめた。

## Method

- `test/edge-work-budget.test.ts` を head で流した(52 件、すべて通る)。
- main を取り込んだ版で `pnpm typecheck`・`pnpm lint`・`pnpm test`・`node check-diagram.ts --strict examples/*.ts` を流した。`pnpm schema` を流し直しても差分は出ない。
- `bench/edge-budget/parity.ts --examples` で、main(`--baseline`)と取り込んだ版の計数なしの結果のハッシュを比べた(A3-5 の (i))。例 231 件・デッキ 8 件のハッシュがすべて一致した(画像の 5 件は両方とも同じく描けない)。
- `pnpm test` は 5,562 件のうち 7 件が落ちる。フォントの環境による失敗(`font-metrics`・`icons`・`raster`・`lint-cli`・`rich`)で、main(b5a285c9)でも同じ 7 件が落ちる。`check-diagram --strict examples/*.ts` は通る。
- 変異: `lib/layout-core.ts` の `lay('bunsetsu')` の `catch` で `LayoutBudgetReached` を投げ直さないようにすると、`test/edge-work-budget.test.ts` の 4 件が落ちる。
- 重い架空の図を edge の入口で描き、main と比べた(`found39.jsonl` の 0 始まりで 7・0・8 行目。Node、負荷平均 7〜11 の機械で 1 回ずつ)。

| 要求 | main | この PR |
|---|---|---|
| 3840×2160 の canvas に同じ原因ツリー 4 つ(`renderSpecEdge`) | (ADR の表で 26.5 秒) | 1.3 秒、簡易の描画、`layout-budget-reached` の所見 1 件、`work.heavy: true` |
| 原因ツリー 1 つのデッキ(`renderDeckPptxEdge`) | 6.2 秒 | 1.0 秒、簡易の描画、`warnings` の先頭に「(1 枚目)」 |
| 原因ツリーと pdpc 4 つのデッキ(main でも描けない) | 5.1 秒、issues 4 件 | 1.1 秒、同じ issues 4 件 |

- 差分を読んだ所: `lib/layout-work-budget.ts`、`lib/edge-deck-work.ts`、`lib/pptx-edge-plan.ts`、6 つの入口と `lib/spec-edge-core.ts`・`lib/pptx-edge-core.ts`・`lib/pptx-deck-edge-core.ts`、`lib/layout-core.ts`、`lib/layout-cause-fit.ts`、`lib/toc.ts`、`lib/states.ts`、`lib/legacy-core.ts`。
- main の取り込みで、edge の入口(`package.json` の `*/edge`)は増えていない。新しい `terminal` の帯は配置を繰り返さないので、数える先は増えない。

## Findings

Blocker・Major は無い。

### Minor

- **m1** 段階 1 のスコープどおり、状態遷移図のヒントの `catch`(`lib/states.ts` の `withOuterHint`)は、まだ中断の合図を飲み込む。計数器の「超えた」状態は戻らないので、入口の描いた後の `work.check()` が拾う(`合図が吸収されても入口は描画後に超過を確認する` のテスト)。出力は正しいが、合図の後もヒントの配置が走る分だけ遅い。A3-2 の一覧どおり段階 2(Issue #698)で直す。

### Nit

- **n1** デッキの `layoutBudgetWarning(simplifiedFrom, deck.slides.length - 1)` は、図の無い後ろの枚まで「〜N 枚目」に含める。
- **n2** デッキが issues で止まったときも、簡易の描画の警告を `warnings` に返す(`none(issues, budgetWarnings)`)。main は issues のときの `warnings` を空で返していた。簡易の描画になった要求なので D5 とは矛盾しない。
- **n3** 列の図の描き直しは、計数器があるとき `previous.then` で順に走らせ、`Promise.allSettled` で待つ。A3-2 のとおり順にしたので `allSettled` の段落は要らなくなるが、段階 2 で整理すればよい。

## 段階 2(Issue #698)に残るもの

- A3-2: `fillWidth` の探索を `used` に数える、`fillWidth`・状態遷移図のヒントの省略(簡易の描画の後)、簡易の描画のデッキでの幅の探索の絞り(`width: null` で描けたら止める)、`withOuterHint` と `lay('phrase')` の `catch` の扱い(`lay` は段階 1 で投げ直し済み)、A1-7 の予備の数え直し。
- 段階 3: A3-4 の較正(定数は PR #562 の暫定値のまま)。

## 結論

マージしてよい。Minor・nit は段階 2 で扱う。
