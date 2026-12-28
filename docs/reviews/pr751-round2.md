# PR #751 レビュー round 2（roleTags の付いた causeTree には toc-legend-suggested を出さない）

対象: `fix/legend-suggested-roletags`（8fdd0642 + 04865426）、round 1 は c152f4e8。
読んだもの: `lib/bands/cause.ts:26-35`、`lib/toc-rules.ts:137-142,158`、`lib/legend-notation.ts:96-106`、`lib/dsl/cause.ts:19,42-60`、
`schema/config.schema.json:299-303`、`test/toc-rules.test.ts:202-212`、`test/spec-selective.test.ts:391-403`、`README.md:1930`、ADR 0029 D1（30 行）。

試したこと（スクラッチの一時テスト。worktree には何も残していない）。`toc-legend-suggested` の件数と、メッセージが roleTags を勧めるか（offer）凡例だけか（legendOnly）:

| 入力 | 結果 |
|---|---|
| `transitionUnits` の tt に `roleTags: true`（round 1 の再現） | 1 件・legendOnly |
| 同じ tt で roleTags 無し | 1 件・offer |
| prt（goal・obstacle・io）に `roleTags: true`（round 1 の再現） | 1 件・legendOnly |
| 同じ prt に `legend: 'auto'` / `legend: false` | 0 / 0 |
| crt（root + 役割なし）に `roleTags: true` / `{}` / `{root: '真因'}` | 0 / 0 / 0 |
| 全役割が tag で書かれる crt + tag 無しの crt | 1 件・offer |
| ude を持つ tag 付き crt + tag 無しの crt | 1 件・offer |
| `pdpc`（tree 無し）に roleTags | 0（対象外のまま） |

spec 経路（`renderSpec` の selected と `renderInBrowser(specToDiagram(...))` の legacy）:
`causeTreePart.example` に roleTags（ude を含む）→ 両方 legendOnly 1 件で一致、それ + tag 無し crt → 両方 offer 1 件で一致、
tag 付き prt → 両方 legendOnly で一致、root だけの tag 付き crt → 両方 0 件で一致。

`node --test test/toc*.test.ts test/spec-selective.test.ts test/rule-locations.test.ts`: 319 通過・0 失敗。

## round 1 の指摘の確認

### M1（roleTags があると band ごと抑止）: 解決

- `lib/bands/cause.ts:32` の判定は `lib/legend-notation.ts:103`（`legend: 'auto'` が見本を出す条件）と同じ式（`effect` / `step` を除き、`b.roleTags?.[role]` で書かれない役割が残るか）。
  roleTags 無しの band は従来どおり無条件に対象。ADR 0029 D1 の「省いたキーを凡例に無いと数えない」とキー単位で一致し、ADR の書き換えは要らない。
- 「lint は凡例を勧めない」と「`legend: 'auto'` は見本を描く」の食い違いは、上の表の範囲では無くなった。
- round 1 で懸念した「ude を持つ普通の crt では roleTags を付けても出続け、また roleTags を勧める」堂々巡りは、`tocLegendFinding(offerRoleTags)` が
  tag 無しの tree が 1 本も無いときに凡例だけを勧める文面にすることで避けている。文面は書かれる 4 役割を名指ししており正確。
- `schema/config.schema.json` と `tocRules` の doc も新しい条件に合わせてある。`README.md:1930` は条件を細かく書いていないので直す必要はない。

### n1（spec 経路のテストに roleTags の場合が無い）: 未対応・Nit のまま

上の通り今は一致する。回帰を捕まえるテストを足すかは任意。

## Blocker

なし。

## Major

なし。

## Minor

なし。

## Nit

### n2. `focused` の band では lint と `legend: 'auto'` の判定がずれる（今回の変更前から）

- 場所: `lib/legend-notation.ts:102`（focus のときは役割でなく tone で見本を出す）、`lib/bands/cause.ts:32`（focus を見ない）。
- 起きること: focus 付きで全役割が tag で書かれる tree は lint が黙るが、auto 凡例は focus の tone の見本を出す。案内が出ないだけで害は小さく、PR の前から同じ。
- 再現: 試していない（読んだだけ）。
- 直し: 不要。気になるなら別 PR。
