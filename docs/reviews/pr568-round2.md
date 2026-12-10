# PR #568 review (Opus, round 2)

Target: feat/compare-transpose @ 5e6c234bb48993e9ec6573217075891a7c6e0a45

round 1 は 8de7e1cf。fix commit は 5e6c234b の 1 つ。

## 結論

収束した。round 1 の Minor 3 件（m1〜m3）と nit 5 件（n4〜n8）は、すべて解決している。

- **範囲**: fix commit の変更は、どれも指摘 ID に結びつく。commit 本文も、m1〜n8 の 1 項目ずつに変更を書いている。
  - `RatingTable.fewer`（`lib/charts-rating-table.ts:19-20`）と `CompareSpec.transposed`（`lib/charts-compare.ts:26`）が新しく入ったが、どちらも n6 の文を出すための手段で、それ以外の振る舞いは変えない。
  - harvey は `fewer` を渡さないので、文は前と同じ。`transpose` を書かない表は `transposed` を持たず、`fewer` も渡らない。そのため SVG とメッセージは round 1 の head と同じになる。
  - `examples/` には差分がない。
- **退行**: 見つからない。
  - `node --test test/charts-compare.test.ts test/pptx.test.ts`: 69 件のうち 66 件が通過、失敗 0、skip 3。skip の 3 件は xmllint と LibreOffice の外部判定で、環境による既存の skip。
  - `test/schema-files.test.ts` も通過。
  - `pnpm -s bundle-size`: `./browser` は 1,140,221 で、上限 1,140,224 に収まる。`bundle-budget.json` は変えていない。
  - `origin/main`（d55fb852）とは `git merge-tree` で衝突なしにマージできる。main 側の増分は ADR 0092〜0094 の文書と spike だけ。
- **ADR の追記**: コードと一致している。数値の言い回しに nit が 1 件ある（新しい指摘 n1）。

## 前回の指摘

| 指摘 | 状態 | 根拠 |
| --- | --- | --- |
| m1（corner の意味が転置で直っていない） | 解決 | 下記 |
| m2（ADR がない） | 解決 | 下記 |
| m3（テストの穴 a/b/c） | 解決 | 下記 |
| n4（spec の check が drop transpose を言わない） | 解決 | 下記 |
| n5（highlightLabel の案内が次のエラーへ誘う） | 解決 | 下記 |
| n6（入れ替えた表で「use fewer columns」） | 解決 | 下記 |
| n7（README / JSDoc の書き漏れ） | 解決 | 下記 |
| n8（criteria is / options is） | 解決 | 下記 |

**m1（corner）**
- 次の 4 か所が「行が何か（比較軸）、transpose では選択肢が何か（案）」になった。
  - DSL の型（`lib/charts-compare.ts:16`）
  - spec の `corner`（`lib/spec-parts/compare.ts:18`）
  - 部品の説明（`lib/spec-parts/compare.ts:9` の「rows; transpose swaps them as drawn」）
  - README と `references/charts.md` の「`corner` は選択肢の見出しになる」
- 再生成した `schema/spec.schema.json` は、今のコードと一致する。
- spec の example（`corner: '比較軸'`）は転置なしの例なので、そのままで正しい。

**m2（ADR）**
- `docs/adr/0088-arch-frames-and-compare-cells.md` に「実装との差（U8 の続き: transpose）」の 1〜7 が加わった。
- 状態の行に「#568 で `transpose` を足した」とある。
- commit の題に `(ADR 0088 U8)` がある。

**m3（テストの穴）**
- (a) 正方形でない 2×3 の表を入れ替えたテストを足した。全 6 セルの位置、`null`、`['-', note]`、`transposed` の有無を `deepEqual` で確かめる。
- (b) `chartTableOf` で、入れ替えた表の PowerPoint の表を確かめるテストを足した。確かめる内容は次のとおり。
  - 列の数が 5（corner と、比較軸 2 つ × (印, 説明)）
  - 行が head と選択肢 3 つ
  - 左の列が corner と選択肢の名前
  - 各セルの中身（`null` の `—`、説明だけのセルが 2 枡にまたがる所）
- (c) 列が 7 のとき「`transpose: true (the options as rows and the criteria as columns), or split into two figures`」と言うことを、正規表現で固定した。

**n4（spec の check）**
- `lib/spec-parts/compare.ts:37` で、選択肢が 6 以下のときだけ「(or drop transpose)」を足すようになった。
- 両方の向きで収まらない 7×7 の表には足さないことも、テストで固定している。
- DSL の条件（`down.length <= 6 && across.length <= 20`）とは、schema の上限（rows ≤ 20）を前提にすると同じ意味になる。

**n5（highlightLabel）**
- transpose で `highlightLabel` だけを書いたとき、「drop highlightLabel」と言うようになった。DSL（`lib/charts-compare.ts:56`）と spec（`lib/spec-parts/compare.ts:40`）の両方を、テストで固定している。
- 転置しない表のメッセージは前と同じ。

**n6（幅に収まらないときの文）**
- `layoutCompare` が、入れ替えた表のときだけ `fewer: 'fewer criteria, or drop transpose'` を渡す（`lib/charts-compare.ts:97`）。
- `lib/charts-rating-table.ts:52` が、その文に差し替える。
- 幅 300 で次の 2 つを確かめた。
  - 入れ替えた表: 「use fewer criteria, or drop transpose」
  - 転置しない表: 「use fewer columns」のまま
- harvey は従来の文のまま。

**n7（書き漏れ）**
- `README.md:351` に、上限（比較軸 6・選択肢 20）と highlight を併用できないことを書いた。
- `README.md:1015` は `{corner, transpose}` になった。
- `lib/dsl/compare.ts:17` の JSDoc に transpose の 1 行がある。

**n8（文法）**
- 「criteria are over」「options are over」に直り、既存のテストの正規表現も直っている。
- 転置しない側の「columns is over / rows is over」は前からの文で、golden とテストが固定しているので、この PR では触れないのが妥当。

## ADR の追記とコードの照合

| ADR の項 | 照合 |
| --- | --- |
| 1（描き方だけ入れ替える。`transposed: true` を持つ） | `lib/charts-compare.ts:64` と一致。代替テキスト・採寸・SVG・`tableSrc` が入れ替えた後の spec から作られることも、round 1 で確かめたとおり。 |
| 2（上限と案内。schema の `maxItems` 6 → 20、check、build の守り） | 一致。数値の言い回しは n1 を参照。 |
| 3（`highlight` と併用不可。`highlightLabel` だけのときは外すよう言う） | 一致。 |
| 4（`corner`） | 一致。 |
| 5（`RatingTable.fewer`。harvey は今までどおり） | 一致。 |
| 6（`./browser` 1,140,221 / 1,140,224、上限は上げない） | 実測と一致。 |
| 7（golden は変わらない） | `examples/` に差分がなく、転置しない表は `transposed` も `fewer` も持たない。 |

## 新しい指摘

### n1（nit）: ADR の追記 2 の「比較軸が 7 以上」には上限 20 が抜けている

- 根拠: `lib/charts-compare.ts:33` の条件は `down.length <= 6 && across.length <= 20`。
- 入れ替えた表で、比較軸が 21 以上・選択肢が 6 以下（DSL だけで起きる。spec は schema が rows ≤ 20 で止める）のとき、コードは分割だけを言う。ADR の文を字のとおりに読むと、この場合も「drop transpose」を勧めることになる。
- 次の文の「どちらでも収まらないときは分割だけを言う」で、意味は通じる。転置しない側の「列が 7〜20」と揃えて「比較軸が 7〜20」と書けば正確になる。
- 直さなくても収束は妨げない。

converged: yes (Blocker 0 / Major 0 / Minor 0 / nit 1)
