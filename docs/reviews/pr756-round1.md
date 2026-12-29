# PR #756 レビュー round 1（凡例の見本の指摘で、spec に無い tones を勧めない）

対象: `fix/swatch-tones-spec`（51dc07a0）。`lib/rules.ts`・`lib/verify-legend-swatch.ts`・`lib/spec-result.ts`・`schema/config.schema.json`・
`test/legend-swatch.test.ts`・ADR 0088 の追記。
オーナーの決定（2026-12-29）: spec に `tones` は足さない。文面だけを直す。

読んだもの: 差分のすべてと、`inSpecWording` の呼び出し元（`locateVerdict` → `lib/spec-node-result.ts:27`（`noCli = false`）・
`lib/spec-edge-core.ts:121`（`noCli = true`））、`lib/spec-selective-{edge,node}.ts`、`lib/schema-files.ts`（`RULE_DOCS` → config schema）、README・skill の記述。

試したこと（スクラッチの一時スクリプト。worktree には何も残していない）:

- `node --test test/legend-swatch.test.ts test/spec-findings-wording.test.ts test/rule-locations.test.ts`: 117 件、失敗 0。
- `node --test test/schema*.test.ts`: 13 件、失敗 0（`schema/config.schema.json` は生成物と一致）。
- `tsc --noEmit -p .`: 通る。`npm run bundle-size`: 通る。
- `mindmap` の `new` / `accent`（`legend: 'auto'`）を経路ごとに描いて、`legend-swatch-identical` の文面を見た:

  | 経路 | 文面の末尾 |
  |---|---|
  | DSL | `片方のトーンを替える（または diagram({tones}) か .svg-diagram.json の "tones" で色を替える）`（テストどおり） |
  | CLI の spec（`renderSpec`） | `片方のトーンを替える（または .svg-diagram.json の "tones" で色を替える）` |
  | edge / MCP（`renderSpecEdge`） | `片方のトーンを替える` |
  | selective（edge・node） | `mindmapPart` だけでは凡例が描かれず、指摘が出ない（下の n3） |

  MCP の道筋: `BARE_UNWRITABLE` が `diagram({tones}) か ` を先に消し、残った `（または .svg-diagram.json の "tones" で色を替える）` を
  `CLI_ONLY` の 2 つ目の式が括弧ごと消す。1 つ目の式（`か .svg-diagram.json …`）は `か` がもう無いので当たらない。順序に依って正しく動いている。
- `lib/` 全体で `diagram({x}) か` の形を探した（`grep -rnE 'diagram\(\{\w+\}\)\s*か' lib/`）: 当たるのは今回の 2 か所（`lib/rules.ts:59`・
  `lib/verify-legend-swatch.ts:42`）だけ。`RULE_DOCS` は spec の結果に流れない（config schema と `accept` の検査だけ）ので、`lib/rules.ts` 側は当たっても害が無い。
  ほかの指摘の `diagram({legend: "auto"})` などは `:` を持つので `\w+` に当たらない。ほかの文面を誤って削る例は見つからなかった。

## Blocker

なし。

## Major

なし。

## Minor

### m1. README の規則の説明が古い文面のまま

`README.md:2079` は `片方のトーンを替えるか tones（diagram({tones}) か .svg-diagram.json の "tones"）で色を替える` のまま。
`RULE_DOCS` と config schema は直ったが、README の同じ説明が食い違う。文言を `RULE_DOCS` に合わせてほしい。
（`skills/svg-diagram/references/workflow.md:40` の「`diagram({tones})` で色を替える」は DSL の手順の中なので、そのままでよい。）

### m2. edge（MCP）の経路で `diagram({tones})` が出ないことを、描いた結果では確かめていない

新しいテスト（`test/legend-swatch.test.ts:74`）は `inSpecWording` に文字列を直に渡す単体のテストで、文字列は手で写したもの。
`verify-legend-swatch.ts` の文面がまた変わると、このテストは通ったまま MCP の結果だけが崩れうる。
`test/spec-findings-wording.test.ts:49` の edge のテストは `.svg-diagram.json`・`check --`・`preview --` が無いことしか見ていない。
そこに `assert.doesNotMatch(text, /diagram\(\{tones\}\)/)` を足すか、`legend-swatch-identical` の文面が `片方のトーンを替える` で終わることを見てほしい
（実測では `凡例の『新規』と『強調』の見本が同じに見える。片方のトーンを替える` になり、正しい）。

## nit

### n1. `BARE_UNWRITABLE` に語の境目が無く、spec の欄にある鍵の裸の形は DSL の言い方のまま残る

`/diagram\(\{(\w+)\}\)\s*か\s*/g` は `\b` が無いので `subdiagram({x}) か` にも当たる。また、鍵が `SPEC_FIELDS` にあるとき（例 `diagram({legend}) か`）は
そのまま残し、続く `DSL_CALL` も `:` が無いので書き換えない。結果、spec の結果に DSL の `diagram({legend})` が出る。今はそういう文面が無いので実害は無い。
直すなら `\bdiagram` にし、欄にある鍵の裸の形は `spec の最上位の "k"` に替える。いま直す必要はない。

### n2. MCP では手がかりが「片方のトーンを替える」だけになる

オーナーの決定どおり。ただ、どちらのトーンをどう替えるか（例 `accent` を `warn` に）が書かれないので、モデルが迷うかもしれない。今回の範囲外。

### n3. selective の経路は文面を通る道が同じだが、描いて確かめられなかった

`spec-selective-edge.ts` は `renderEdgeResult`（`spec-edge-core.ts:121`、`noCli = true`）、`spec-selective-node.ts` は `finishNodeSpec`
（`spec-node-result.ts:27`、`noCli = false`）を通るので、文面は edge・CLI の spec と同じになるはず。`mindmapPart` だけを渡すと凡例が描かれず指摘が出ないため、
結果では確かめていない（PR の前からの挙動。この PR の範囲外）。

## まとめ

DSL・CLI の spec・edge / MCP のどれでも、オーナーの決定どおりの文面になる。`BARE_UNWRITABLE` がほかの文面を削る例は無い。
m1（README の文面）と m2（edge の結果に対するテスト）を直せばマージしてよい。
