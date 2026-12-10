# PR #567 レビュー(第 1 巡)

対象: `docs/narrow-board` @ 2cb1da58(Closes #565)
作業場所: worktree `scratchpad/wt567`(`pnpm install --frozen-lockfile` 済み)

## 確かめたこと(問題なし)

- **README の例が描けて検査が通る**: `node --test test/render-source.test.ts` は 20 件すべて成功。追加のテスト `the README narrow board renders at 440px ...` は README の JSON と TS を取り出して描き、`examples/narrow-board.json` と一致すること、SVG が同じこと、指摘 0 件、`font-size` 14 以上を確かめている。
- **strict 検査**: `node --import ./test/helpers/strict-width.ts check-diagram.ts --strict --svg-dir examples/out examples/narrow-board.ts` → `✓ examples/narrow-board.ts`。golden の文字は 15px(題名・箱とも)。
- **CI**: `gh pr checks 567` で golden / ooxml-xsd / test 1〜3 の 5 件が pass。
- **既存の golden とバンドル**: 差分は `examples/out/narrow-board.svg` の追加だけ。`lib/` に変更なし。
- **実装との一致**:
  - `lib/spec-schema.ts:20` の `width` は `integer`、`SPEC_WIDTH` 320〜940、既定 940。README:302 の「320〜940 の整数」「既定の 940px」と一致。DSL は `lib/dsl/diagram.ts:51,70`(正の数、既定 940)。
  - `appearance` は `lib/spec-schema.ts:18` にあり、`idPrefix` は `renderSpec` のオプション(`lib/spec-render.ts:36`)。README:345 の案内先「HTML に埋め込む」節の説明と食い違いなし。
  - `board` の `areas` / `gap` / `nodes{id,title}` / `links{from,to}` はテストで検証済み。
- **早見表とカタログ**: `partCatalog()` の説明と照合。`board`(a few blocks and the arrows between them)、`steps`(in order, with no dates)、`flowchart`(branches or loops)、`swimlane`(who does what over time)、`sequence`、`stateDiagram`、`tree`(organization / category hierarchy)、`timeline`、`gantt`、`quadrant`、`bars`、`table` のいずれも食い違いなし。12 行で、Issue の 10〜20 行に収まる。
- **リンク先**: GitHub API で branch の README を HTML にして id を抜き出し、`#spec-board`、`#順序だけの出来事steps`、`#判断のある流れ図flowchart`、`#業務フローswimlane-の-cols-auto`、`#部品`、`#状態遷移図statediagram`、`#組織図階層図tree`、`#時間軸と期限timeline`、`#ガントチャートgantt`、`#象限図分類マトリクスquadrant`、`#大きな数値と棒グラフ`、`#html-embedding`、`#web-ページに貼る小さな図` の 13 個すべてが存在した。
- **未実装の記述**: 差分に `loop-under` / `loop-side` や MCP の `render_diagram` の記述はない(README:375 の `connect` 行の `loop-under/loop-side` は main からある既存の記述で、この PR は触れていない)。
- **文体**: 日本語の短い文で、既存の README に合っている。冒頭(README:6)から節へ案内しているのも、Issue の「最初に読む位置」に合う。
- README:106 の「今は `flowchart` / `swimlane` / `sequence`」を「登録済みの部品」に直したのは範囲外だが、カタログ(67 部品)に合わせた正しい修正。

## 指摘

### Minor 1: 幅 440 の `board` で 1 段に箱を 4 つ以上並べると描けないことが書かれていない

- 根拠: Issue は「箱 3〜5 個」の例を求めており、読者は README:304 の例に箱を足しがち。幅 440 で `areas: ['a b c d']`(gap 既定)を描くと次の issue で描けない。
  ```
  [ 'a b c d' ] false  areas: area "a" is only 88px wide (at least 96px). Put the nodes in more rows (areas), ...
  [ 'a b c d e' ] false  areas: area "a" is only 64px wide (at least 96px). ...
  ```
  また、斜めに置いた箱どうしの矢印は `fromSide` / `toSide` が要る(`['a b c', 'd . e']` で `links[3].fromSide ... is needed`)。
- 影響: エラー文は親切なので Blocker ではないが、「小さな図は `board`」と案内した直後に最初の追加でつまずく。
- 修正案: README:304 の段落か例の直後に 1 文足す。例:「幅 440 では、1 段に置ける箱は 3 つまで(1 つの領域は 96px 以上)。多いときは `areas` の段を増やす。斜めの箱を結ぶ矢印には `fromSide` / `toSide` を書く。」

### Minor 2: PPTX の golden(`examples/out/pptx-golden.json`)に新しい例が入っていない

- 根拠: `node test/helpers/pptx/golden.ts examples/narrow-board.ts examples/areas-memo.ts` →
  ```
  new (not in the manifest): narrow-board
  ✗ 0 changed, 1 new of 2
  ```
  `examples/*.ts` に例を足すと、手動のワークフロー `.github/workflows/pptx-golden.yml` の比較が落ちる。過去にも `d92633fc`・`a86adedf`・`f427451c` のように「抜けていた例を足す」コミットが要っている。
- 修正案: `pptx-golden.yml` を `update=true` で走らせ、成果物の manifest(`narrow-board` の 1 行が増えるだけ)をこの PR にコミットする。この PR でやらないなら、PR 本文の「Golden」に後追いが要ることを書く。

### Minor 3: SKILL.md から README への相対リンクが、スキルを置く場所によっては切れる

- 根拠: `skills/svg-diagram/SKILL.md:49` の `[...](../../README.md#web-ページに貼る小さな図)`。README:1851 は `ln -s "$PWD/skills/svg-diagram" ~/.claude/skills/svg-diagram` で使うと案内しており、エージェントがパスを字面で解くと `~/.claude/README.md` になる。SKILL.md のほかの参照(:51、:64、:72、:74)はすべて「README の「…」節」という文字だけで、Markdown のリンクは 1 つもない。
- 修正案: ほかの行に合わせて「README の「Web ページに貼る小さな図」」と文字で書く。

### nit 1: 早見表に「比べる」の行がない

- 根拠: README:110(既存の `board` の段落)は「比べるなら `compare` / `versus`」を先に使えと言い、カタログの `board` も "no typed part fits" のときの部品。一方、README:352〜365 の早見表には比較の行がないので、比較の図を `board` で組んでしまう読者がいる。
- 修正案: 「2 つの案や前後を左右で比べる → `versus`」「案を基準ごとに ◎○△× で比べる → `compare`」の 1〜2 行を足す(表は 14 行で、範囲内)。

### nit 2: 早見表の `board` 行に、TS での書き方の手がかりがない

- 根拠: README:354 は「`board`(JSON spec)」だけ。TS で書く読者には `areas()` + `connect()` が対応する(README:330 で説明済み)。
- 修正案: 「[`board`](#spec-board)(JSON spec。TS では `areas` + `connect`)」。

### nit 3: `sequence` と `table` の行のリンク先が「部品」の表全体

- 根拠: README:358、:365 → `#部品`。他の行は専用の節へ飛ぶ。専用の節がないのでやむを得ないが、飛んだ先で探す必要がある。
- 修正案: そのままでもよい。気になるなら「(部品の表の `sequence` の行)」と添える。

### nit 4: 「例」の表で、追加の行が `inventory-*` の並びの間に入り、1 行だけリンクになっている

- 根拠: README:1834〜1837。`inventory-wireframe.ts` と `inventory-component-spec.ts` の間に入り、ほかの行は `` `name.ts` `` の文字だけ。
- 修正案: `inventory-*` の 3 行の後(か `areas-*` の近く)へ移し、書き方を `` `narrow-board.ts`(JSON は `narrow-board.json`) `` のようにほかの行に合わせる。

### nit 5: `examples/narrow-board.ts:1` のコメントが英語

- 根拠: コメントのある例(`examples/steps.ts:1`、`examples/inventory-flow.ts:1`、`examples/cloud-architecture.ts:3` など)は日本語。
- 修正案: 「narrow-board.json と同じ図を DSL で書いたもの。examples の golden は TypeScript のソースから作る。」など。

## 範囲外の観察(この PR の指摘ではない)

- `steps` を 4 項目で `width: 480` にすると `layout-sibling-size`(info、96/100/100/96px)が出る(440 では出ない)。README の「440〜480」の案内自体は正しいが、480 で info が出る部品があることは別 Issue で見てもよい。

## 受け入れ条件

| 条件 | 結果 |
|---|---|
| README と SKILL.md の例が描けて検査が通る | 満たす(テストと strict) |
| 既存の golden は変わらない | 満たす(SVG)。PPTX の manifest は未追加(Minor 2) |
| バンドルの大きさは変わらない | 満たす(`lib/` 変更なし。PR 本文で前後とも 1,139,736 バイト) |
| 実装と食い違わない | 満たす |
| 文体 | 満たす |

converged: yes (Blocker 0 / Major 0 / Minor 3 / nit 5)
