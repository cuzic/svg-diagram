# PR #756 レビュー round 2（凡例の見本の指摘で、spec に無い tones を勧めない）

対象: `fix/swatch-tones-spec`（d8439dfa）。round 1（`docs/reviews/pr756-round1.md`）の m1・m2 を直したコミットを見た。
変わったのは `README.md`（1 行）と `test/spec-findings-wording.test.ts`（2 行）だけ。

試したこと:

- `node --test test/spec-findings-wording.test.ts test/legend-swatch.test.ts`: 25 件、失敗 0。
- `tsc --noEmit -p .`: 通る。

## round 1 の指摘

### m1（README の文面）: 直った

`README.md:2079` は `片方のトーンを替える（または diagram({tones}) か .svg-diagram.json の "tones" で色を替える。…）` になり、
`RULE_DOCS`（`lib/rules.ts:59`）の言い方と合う。spec の結果では `.svg-diagram.json` の道だけ、MCP ではトーンの替え方だけを勧めることも書き足してあり、
round 1 で実測した経路ごとの文面（DSL・CLI の spec・edge / MCP）と一致する。

### m2（edge / MCP の経路を描いて確かめる）: 直った

`test/spec-findings-wording.test.ts:49` のテストは `renderSpecEdge` で `mindmap`（`new` / `accent`、`legend: 'auto'`）を実際に描き、
`legend-swatch-identical` が出ることを確かめたうえで、指摘の文面に `diagram({tones})` も `（または` も無いこと、`片方のトーンを替える` があることを見ている。
`verify-legend-swatch.ts` の文面や `inSpecWording` の式が変わって MCP の結果が崩れれば、このテストが落ちる。

## Blocker

なし。

## Major

なし。

## Minor

なし。

## nit

### n4. 新しい assert は、全部の指摘をつないだ文字列に当てている

`text` はこの図のすべての指摘の `message` と `fix` をつないだもの。ほかの規則が将来 `（または` を含む文面を出すと、このテストは
`legend-swatch-identical` と関係なく落ちる。逆に `片方のトーンを替える` の match は、ほかの指摘の文面でも通る。
`r.findings.find(f => f.rule === 'legend-swatch-identical')` の文面だけに当てるほうが的が絞れる。今の図では指摘が少なく実害は無いので、直さなくてよい。

round 1 の n1〜n3 は範囲外のまま（変わりなし）。

## まとめ

m1・m2 とも直っている。Major・Minor は残っていない。マージしてよい。
