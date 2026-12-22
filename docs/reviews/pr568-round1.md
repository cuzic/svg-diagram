# PR #568 review (Opus, round 1)

Target: feat/compare-transpose @ 8de7e1cf2080c5b97f91a2d3a8140dc0be178f06

## Conclusion

正しさの不具合（Blocker / Major）は見つからなかった。指摘はドキュメントの不足、ADR の慣例、テストの穴で、どれも Minor か nit。持ち主の方針で、すべてマージ前に直す。converged: no（Minor を直してから round 2 で確かめる）。

## Previous round

None (first round).

## 確かめて問題がなかった点

- **入れ替えたセルの対応**: `lib/charts-compare.ts` の `cols.map((_k, j) => grid.map(r => r[j] ?? null))` は、正方形でない表（3×10、2×8）でも合う。`null` と `['-', note]` もそのまま運ばれる。
- **上限の判定**: 描いた表の向きで数え、案内も整合する（入れ替えないで 7×7 なら分割だけ、入れ替えて比較軸 7・選択肢 1 なら `drop transpose`、21 行なら分割だけ）。
- **schema の上限を 20 に広げた件**: JSON spec の 2 つの経路（`lib/spec.ts`・`lib/spec-selective.ts`）は build の前に必ず `check()` を通り、build も `resolveCompare()` で同じ上限を判定するので、7 列以上の表は描かれない。
- **ほかの使い手**: `compareAlt`・`compareTexts`・PowerPoint の `tableSrc` は入れ替えた後の spec から作られ、SVG と同じ向きになる。wireframe の `compare` は別の部品。lint・MCP・`worker/`・`bin/` に `CompareSpec` の行を比較軸と決めつける所はない。
- **長い見出し**: 30 字の比較軸 6 つが列見出しになっても、既定の幅で problems は出ない。
- `test/charts-compare.test.ts`（28 件）と `test/schema-files.test.ts` は通る。

## 指摘

| ID | 重さ | 指摘 |
| --- | --- | --- |
| m1 | Minor | `corner` の説明（`lib/charts-compare.ts`、`lib/spec-parts/compare.ts` の部品説明・`corner`・example）が「比較軸」のまま。入れ替えると選択肢の列の上に載るので、example に `transpose: true` だけ足すと、選択肢の上に「比較軸」と書かれた表になり、検査は何も言わない。 |
| m2 | Minor | ADR がない。公開の振る舞い（DSL のオプション、spec の `maxItems` 6 → 20）を変えるのに、AGENTS.md の約束（該当 ADR の状態の行を直す、コミットに ADR を書く）を満たしていない。上限と転置の案内は ADR 0088 D6/U8 が決めた所なので、そこへの追記が要る。 |
| m3 | Minor | テストの穴。(a) セルの対応を `deepEqual` で確かめるのは 2×2 だけ。(b) 入れ替えた表の PowerPoint の表（`tableSrc`）のテストがない。(c) 入れ替えないで列が 7〜20 のとき `transpose: true` を勧める文を固定したテストがない。 |
| n4 | nit | 入れ替えて比較軸 7・選択肢 6 以下のとき、DSL は `drop transpose` を勧めるが、spec の check は「at most 6」と言うだけ。 |
| n5 | nit | `{transpose: true, highlightLabel}`（highlight なし）で「needs highlight」と案内され、従うと「cannot be used with transpose」で拒まれる。 |
| n6 | nit | 入れ替えた表が幅に収まらないと `lib/charts-rating-table.ts` が「use fewer columns」と言うが、減らすべきは比較軸（入力の `rows`）。 |
| n7 | nit | README の一覧（転置の上限、highlight 併用不可）と例の表（`{corner}` のまま）、DSL の JSDoc（`lib/dsl/compare.ts`）に書き足し漏れ。 |
| n8 | nit | 「7 criteria is over the limit」は `are`。 |

converged: no (Blocker 0 / Major 0 / Minor 3 / nit 5)
