# PR #750 レビュー round 2（3dc12502: round 1 の M1・m1・m2 の直し）

対象: `fix/spec-findings-744`（3dc12502）。round 1 の版は `ffd3d27e`。
読んだもの: `lib/spec-result.ts:146-180`（`CLI_ONLY`・`DSL_CALL`・`SpecFields`・`fieldsOf`・`inSpecWording`・`locateVerdict`）、
`lib/spec-edge-core.ts`（`renderEdgeResult`・`drawEdgeResult`・`renderDeckSpecEdgeWith`）、`lib/spec-edge.ts`、`lib/spec-render.ts`、
`lib/spec-selective-edge.ts`、`lib/spec-selective-node.ts`、`lib/spec-node-result.ts`、`lib/spec.ts:83`（`partCatalog`）、
`lib/spec-selective.ts:29-69`（`PartOptions`・`registry`）、変わったテスト。

試したこと（スクラッチの一時スクリプト。worktree には何も残していない）:

- `inSpecWording(…, fieldsOf(partCatalog()))` に 20 通り（round 1 の所見の入力と、下の入力）。
- 4 つの経路（`renderSpec`・`renderSpecEdge`・selective の node / edge に `causeTreePart` / `quadrantPart` を渡したもの）で、
  causeTree の spec（`toc-role-indistinct`・`toc-legend-suggested`）と quadrant の空きマスの spec を描いて、finding の文を見た。
- esbuild（minify・esm・browser）で `lib/spec-edge.ts`・`lib/spec-selective-edge.ts`・`lib/spec-selective-node.ts` の大きさを ffd3d27e と 3dc12502 で比べた。
- `fieldsOf(partCatalog())` 1 回の時間を測った。
- `node --test test/spec-findings-wording.test.ts test/schema-files.test.ts test/spec.test.ts test/cause-height-limit.test.ts test/embed-svg.test.ts`: 128 通過・0 失敗。`tsc --noEmit` 通過。

## round 1 の所見の確認

| 所見 | 入力 | ffd3d27e | 3dc12502 | 判定 |
| --- | --- | --- | --- | --- |
| M1 | quadrant の空きマスの spec（4 経路すべて） | `quadrant の部品に "allowEmpty": [[col, row]]` | `quadrant({allowEmpty: [[col, row]]})` のまま | 直った |
| M1 | `swimlane({laneOrder: [a, b]})` | `swimlane の部品に …` | そのまま | 直った |
| M1 | causeTree の spec（4 経路すべて） | `causeTree の部品に "roleTags": true` | 同じ | 書き換えたい所は今までどおり書き換わる |
| m1 | gray-tone-collision の (1)（noCli） | 括弧ごと消え「または片方を solid / muted にする」が消える | `（diagram({tones: …}) で色を変える。または片方を solid / muted にする）` | 直った（spec でできる手が残る） |
| m2 | `diagram({accept: {'r': '部分図, note: 参照'}})` | `"部分図, "note": 参照"` | `"部分図, note: 参照"` | 直った |
| m2 | `diagram({accept: {'r': "it's ok"}})` | `"it"s ok"` | `"it's ok"` | 直った |
| m2 | `'see https://x.y'`・`'it\'s'` | — | `"see https://x.y"`・`"it's"` | 壊れない |

4 つの経路への `fields` の渡し方:

- `lib/spec-render.ts:54` と `lib/spec-edge.ts:48` は `fieldsOf(partCatalog())`。`lib/spec-selective-node.ts:28` と `lib/spec-selective-edge.ts:23` は
  `fieldsOf(options.parts)`。selective の `parts` は `registry`（`lib/spec-selective.ts:49-58`）で `type: 'object'` と `properties.type` を
  持つことが確かめられているので、`fieldsOf` の `properties` は必ずある。全部入りの 71 部品も `properties` を持たないものは無い。
- deck（`renderDeckSpecEdgeWith`）は `draw` に `drawSpecEdge` を渡すので、スライドごとの図も `fields` 付きで通る。
- `fields` を渡さない呼び手（`lib/spec.ts:13` が公開している `locateVerdict` を外から呼ぶ場合）は部品の呼び出しを書き換えない。安全側の既定で正しい。

## 退行の確認

- **バンドルの大きさ**: `spec-edge.ts` は 1,585,314 → 1,585,617 バイト（gzip 583,040 → 583,149、+109）、`spec-selective-edge.ts` は 132,070 → 132,229（gzip +78）、
  `spec-selective-node.ts` は 126,115 → 126,266（gzip +70）。`spec-edge.ts`・`spec-render.ts` はもともと `specToDiagram` のために `spec.ts`（`PARTS`）を取り込んでいるので、
  `partCatalog` を呼んでも新しいモジュールは入らない。selective は呼び手の `parts` を使うだけで、全部の部品を引き込まない。
- **描くたびの `partCatalog()`**: `PARTS.map` で 71 個の浅いオブジェクトを作るだけ（schema は作り直さず参照を渡す）。`fieldsOf(partCatalog())` と 1 回の照会で約 3.5µs。
  図のレイアウトに比べて無視できる。`fieldsOf` は照会のたびに `find` するが、1 つのメッセージで呼ばれるのは部品の呼び出しの数だけ。
- **CLI_ONLY の順序の入れ替え**: 先に `か .svg-diagram.json の {…}|"…"` を消し、そのあとで CLI の言葉を含む括弧を消す。
  `accept` の文（`lib/finding-rules.ts:51`）・`terms` の括弧・`（確認は preview --gray）`・`（詳しくは check --explain r）` は前と同じ結果になる
  （既存のテストも通る）。括弧が 2 つ並ぶ `（A か .svg-diagram.json の "x"）（B）` は `（A）（B）` で、余計なものは消さない。
- **JSON への変換**: 文字列のリテラルを先に取り、外側の `識別子:` だけをキーにする。`{"r": '理由'}` のように引用符の種類が混ざっても `"accept": {"r": "理由"}`。

## Blocker / Major / Minor

なし。

## Nit

### n4. noCli で `か .svg-diagram.json …` だけを消すようになったので、spec に無い `tones` が DSL の書き方で残る

- 場所: `lib/spec-result.ts:150`（1 つ目の正規表現が括弧を空にしなくなった）、メッセージは `lib/verify-legend-swatch.ts:42`・`lib/verify-gray-tones.ts:54`。
- 再現（noCli、つまり MCP の `renderSpecEdge`）:
  - legend-swatch-identical: `片方のトーンを替えるか、tones（diagram({tones}) か .svg-diagram.json の "tones"）で色を替える` → `片方のトーンを替えるか、tones（diagram({tones})）で色を替える`。
  - gray-tone-collision の (1): `…（diagram({tones: {accent: {fill: '#…'}}}) で色を変える。または片方を solid / muted にする）`。
- spec にも MCP にも `tones` は無いので、spec で描く人に取れない手が DSL の形で残る。「spec で書けない呼び出しはそのまま残す」という `inSpecWording` の方針どおりで、
  spec でできる手（片方のトーンを替える・solid / muted にする）も残っているので害は小さい。round 1 の m1 の後半（メッセージ側で分ける）で、直すならメッセージ側。

### n5. `inSpecWording` の JSDoc が `SpecFields` の上に来ている

- 場所: `lib/spec-result.ts:152-154`。`/** \`diagram({accept: …})\` → … */` と `/** Whether a part of this type has this field … */` が続けて `export type SpecFields` に付き、
  `inSpecWording`（`:158`）には doc が無い。エディタのホバーで説明が入れ替わる。`:152` の行を `:158` の直前へ移すだけ。

### n6. 単引用符の中のエスケープは `\'` しか戻さない

- 場所: `lib/spec-result.ts:160-161`。`'a\nb'`（メッセージの文字としてのバックスラッシュと n）は `"a\\nb"` になる（JS の `'a\nb'` は改行なので、JSON なら `"a\nb"`）。
- 今のメッセージにバックスラッシュを含むリテラルは無いので、今日の出力では起きない。記録だけ。

round 1 の n1（最初のキーしか見ない。`diagram({width: 900, tones: {}})` → `"width": 900, "tones": {}`）・n2（`\b` と引用されたラベル）・n3（半角括弧と、呼び出しの外の `accept: {…}`、
pptx の経路）は変わらず残る。部品の側も `fields` で照らすのは最初のキーだけ（`:163,166`）。

## 判定

M1・m1・m2 はすべて直っていて、4 つの経路に `fields` が届いている。バンドルは gzip で 100 バイト前後しか増えず、描くたびの `partCatalog()` の費用も無視できる。
Major・Minor は残っていないので、この PR は収束した。n4〜n6 と round 1 の n1〜n3 はマージを止めない。
