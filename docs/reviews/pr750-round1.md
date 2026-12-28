# PR #750 レビュー round 1（#744 causeTree の roleTags を JSON spec に足し、findings の直し方を spec の書き方で言う）

対象: `fix/spec-findings-744`（ffd3d27e）、base `origin/main`。
読んだもの: `lib/spec-result.ts`（`inSpecWording`・`locateVerdict`・`inSpecTerms`）、`lib/spec-edge-core.ts`（`drawEdgeResult`・`planFindings`）、
`lib/spec-node-result.ts:27`（もう 1 つの `locateVerdict` の呼び手）、`lib/spec-parts/cause-tree.ts`、`lib/dsl/cause.ts:90-97`、
`schema/spec.schema.json`、`lib/finding-rules.ts:51`・`lib/toc-rules.ts:47,138`・`lib/verify-quadrant.ts:44`・`lib/verify-gray-tones.ts:54`・
`lib/verify-legend-swatch.ts:42`（書き換えの対象になる実際のメッセージ）、追加されたテスト。

試したこと（スクラッチの一時スクリプト。worktree には何も残していない）:

- `inSpecWording` に 16 通りの文字列（下の各所見の入力）。
- `lib/` の `名前({キー:` の形を全部拾い、名前が spec の部品の型と同じものについて、キーが `schema/spec.schema.json` のその部品にあるかを照らした。
- `renderSpec` / `renderSpecEdge` に `roleTags` を 13 通り（`true`・`false`・`'yes'`・`{}`・`{root: ''}`・`{root: ' '}`・21 文字・`{foo}`・`{root: 1}`・`null`・
  `{goal: null}`・`{root: 'a\nb'}`・`{root: '真因'}`）。quadrant の空きマスの spec を 1 つ。
- `node --test test/spec-findings-wording.test.ts test/schema-files.test.ts`: 17 通過・0 失敗。

## Blocker

なし。

## Major

### M1. 部品の呼び出しは「型が spec にある」だけで書き換えるので、spec の部品に無い欄を spec の書き方で勧める（従うと spec がエラーになる）

- 場所: `lib/spec-result.ts:158-159`（`shortcut:` のコメントどおり、欄は部品の schema と照らしていない）。
- 起きること: `quadrant-empty-cell`（`lib/verify-quadrant.ts:44`）は「意図した空きなら `quadrant({allowEmpty: [[col, row]]})`」と言う。
  spec の quadrant には `allowEmpty` が無い（`known: type, preset, x, y, grid, cells, items, crosshair, centre`）。この PR の前は DSL の書き方のままで
  「spec では書けない」と読めたが、今は `quadrant の部品に "allowEmpty": [[col, row]]` と spec の欄として勧める。書いた人は
  `parts[0].allowEmpty is not a known field` で描けなくなる。照らした中では `swimlane({laneOrder})`（`lib/dsl/swimlane.ts:377`）も spec の swimlane に無い。
- 再現: `renderSpec({version: 1, title: 't', parts: [{type: 'quadrant', x: {title: '効果', low: '低', high: '高'}, y: {title: 'コスト', low: '低', high: '高'}, items: [{label: 'A', at: [0.2, 0.8]}]}]})`
  → finding `…意図した空きなら quadrant の部品に "allowEmpty": [[col, row]] （全部なら true）`。その spec に `allowEmpty: true` を足すと issues に
  `parts[0].allowEmpty: is not a known field`。
- 直し: 部品の欄を知らないなら書き換えない。`schema/spec.schema.json` の `definitions['part.<type>'].properties` は edge でも import できる JSON なので、
  そこにキーがあるときだけ書き換える（catalog が無くても足りる）。テストに quadrant の `allowEmpty` が DSL の書き方のまま残ることを足す。
  （spec で空きマスを許す手段が無いこと自体は別の話。直すなら quadrant の spec に `allowEmpty` を足すか、メッセージを accept に向ける。）

## Minor

### m1. noCli の括弧の削除が、括弧の中にある spec でもできる直し方まで消す

- 場所: `lib/spec-result.ts:149` の 1 つ目の正規表現（`（…(.svg-diagram.json|check --|preview --)…）` を丸ごと消す）。
- 起きること: `gray-tone-collision`（`lib/verify-gray-tones.ts:54`）の「(1) トーンの塗りの明度差を L* 10 以上にする（diagram({tones: …}) か
  .svg-diagram.json の "tones" で色を変える。**または片方を solid / muted にする**）」は、括弧ごと消えて「(1) トーンの塗りの明度差を L* 10 以上にする」だけになる。
  spec では tones を書けないので、(1) で spec の人が取れる唯一の手（solid / muted にする）が消え、取れない手だけが残る。
  `legend-swatch-identical`（`lib/verify-legend-swatch.ts:42`）は「片方のトーンを替えるか、tonesで色を替える」になり、spec に無い `tones` を名前だけで勧める（括弧の前の語が残る）。
- 再現: `inSpecWording(<上の gray-tone-collision の文>, new Set(['mindmap']), true)` → `…(1) トーンの塗りの明度差を L* 10 以上にする、(2) …`。
  `inSpecWording('片方のトーンを替えるか、tones（diagram({tones}) か .svg-diagram.json の "tones"）で色を替える', P, true)` → `片方のトーンを替えるか、tonesで色を替える`。
- 直し: 括弧を丸ごと消すのは「括弧の中が CLI / プロジェクトファイルの話だけ」のときに限り、それ以外は元のメッセージ側で分ける。数が少ない（`lib/` で
  該当する括弧は 10 種）ので、メッセージを「spec でもできる直し」と「CLI の補足」に分けて書き直すほうが確実。少なくとも上の 2 つは
  メッセージ側を直す（gray は「または片方を solid / muted にする」を括弧の外へ、legend-swatch は `tones（…）` を 1 つの括弧にまとめて消えるようにする）。

### m2. JS のリテラルを JSON にする変換が、値の中の `, 語:` と `'` を壊す

- 場所: `lib/spec-result.ts:153`（`'` を全部 `"` にし、`[{,]\s*語:` を全部キーとみなす。文字列の中かどうかを見ない）。
- 起きること / 再現:
  - `inSpecWording("diagram({accept: {'r': '部分図, note: 参照'}})", P)` → `spec の最上位に "accept": {"r": "部分図, "note": 参照"}`（値の中に `"` が入り、JSON として読めない）。
  - `inSpecWording(`diagram({accept: {'r': "it's ok"}})`, P)` → `"accept": {"r": "it"s ok"}`。
  - 今のメッセージは値に `'理由'` などの決まった語しか入れない（`lib/finding-rules.ts:51`）ので、今日の出力では起きない。メッセージに作者の語や
    URL（`, https:`）を入れた時点で壊れる。
- 直し: 文字列リテラルを先に取り出して（`'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"`）`JSON.stringify` で書き直し、キーの置き換えはその外側だけにする。
  テストに上の 2 つを足す。

## Nit

### n1. 最初のキーしか見ないので、spec に無い欄が後ろにあっても丸ごと spec の書き方にする

- 場所: `lib/spec-result.ts:155-157`。
- 再現: `inSpecWording('diagram({width: 900, tones: {}}) にする', P)` → `spec の最上位に "width": 900, "tones": {} にする`（`tones` は spec に無い）。
  今のメッセージにこの形は無い（2 つ以上のキーを持つ `diagram({…})` は doc コメントだけ）。M1 の直しでキーを照らすなら、全キーを照らす。

### n2. `\b` は `.` の後でも効き、引用された作者の文字列の中も書き換える

- 場所: `lib/spec-result.ts:150`・`:149`。書き換えはメッセージ全体にかかり、メッセージが引用した作者のラベルも対象になる。
- 再現: `inSpecWording("「diagram({title: 'x'})」というラベル", P)` → `「spec の最上位に "title": "x"」というラベル`。
  `inSpecWording('ラベル「a（.svg-diagram.json）b」が長い', P, true)` → `ラベル「ab」が長い`。`foo.diagram({title: 'x'})` → `foo.spec の最上位に …`。
- DSL の解説図など、ラベルに DSL を書く図でだけ起きる。`「…」` の中を飛ばす（`QUOTED` と同じ切り分け）か、`(?<![.\w])` にする。

### n3. noCli でも半角括弧の CLI の補足と、呼び出しの外の `accept: {'r': '理由'}` は残る

- 場所: `lib/spec-result.ts:149`（全角の `（）` だけ）、`:150`（`名前({…})` の形だけ）。
- 再現: `inSpecWording('揃える(詳しくは check --explain r)', P, true)` → そのまま。`gray-tone-collision` の「`accept: {'gray-tone-collision': '理由'}` で許容する」は
  JS の書き方のまま（spec の書き方なら `"accept": {"gray-tone-collision": "理由"}`）。`lib/` の今のメッセージで半角括弧の CLI の補足は見つからなかったので、後者だけ直すとよい。
- また、MCP の pptx / deck の経路（`lib/spec-edge-core.ts:20` `planFindings` → `lib/pptx-edge-core.ts:57`・`lib/pptx-edge-plan.ts:41`）は `problems` の文を
  `inSpecWording` に通さないので、DSL と CLI の言い方が残る。#744 の範囲を spec の SVG に限るなら、PR 本文にそう書いておく。

## 確認して問題なかったこと

- noCli の経路: `locateVerdict(…, true)` は `lib/spec-edge-core.ts:121` の `drawEdgeResult` だけ。`renderSpecEdge`（`lib/spec-edge.ts`）と selective の
  `lib/spec-selective-edge.ts` はどちらも `renderEdgeResult` → `drawEdgeResult` を通るので、edge の SVG の両方に効く。node 側（`lib/spec-node-result.ts:27`）は
  CLI がある前提なので `false` で正しい。
- `SPEC_FIELDS`（`lib/spec-result.ts:147`）は `schema/spec.schema.json` の最上位の欄から `$schema`・`version`・`parts` を除いたものと一致する。
  `layoutCheck`・`tocCheck`・`rcaCheck`・`tones` は spec に無いので、書き換えずに残るのは正しい。
- `problems` の組み立て（`lib/spec-result.ts:171`）は前と同じ `message`・`fix` だけを持ち、場所は書き換える前の文で探している（`locateMessage(spec, message, loc)`）ので、場所の特定は変わらない。
- `roleTags` の schema: `true`・`{}`・`{root: '真因'}` は通り、`false`・`'yes'`・`null`・空文字・空白だけ・21 文字・改行・未知のキー・数値・`null` の値は
  node / edge とも欄の場所つきの issue になる。DSL（`lib/dsl/cause.ts:90`）が投げる入力はすべて schema で先に止まる。`false` を拒むのも DSL と同じ。
  `{}` は既定の語で描く（DSL と同じ）。
- DSL_CALL の入れ子: 本体の中の `{}` は 2 段まで（`diagram({tones: {accent: {fill: '#…'}}})` は合う）。3 段（`diagram({accept: {'r': {a: {b: 1}}}})`）は合わずにそのまま残るので、壊れはしない。
- 1 つのメッセージに呼び出しが 2 つ（`toc-legend-suggested`: `diagram({legend: 'auto'})` と `causeTree({roleTags: true})`）は、両方とも書き換わる。

## 判定

M1（spec に無い欄を spec の書き方で勧める）を直してからのマージをすすめる。m1 はメッセージ側の書き直し、m2 は変換の直しで小さく済む。
