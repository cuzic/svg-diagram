# PR #689 レビュー(1 巡目): calendar U1(ADR 0130 D1〜D11、D13)

レビューは別のエージェント(Opus)が、コミット 5995a9de を ADR 0130 と、その 3 巡のレビュー、`AGENTS.md`、姉妹の `routeStrip` と突き合わせて行った。ファイルは変えていない。

## Method

- `test/calendar.test.ts`(18 件)と `tsc -p .` が通ることを確かめた。登録まわりのテスト 9 本(exports・rule-locations・selective-bands・spec ほか、あわせて 428 件)も通る。
- 試しのスクリプトで、次のことを確かめた。
  - D4〜D7 の数(行の高さ、`ceil4`、`y0 − env.y`、`geometryScale`)
  - D5・D6 の段の上限と、隠れた帯の「ほか N 件」
  - 上限で書かない予定と、番号の順
  - D8 の誤りの文

## Findings

### Blocker

なし。

### Major

**M1 図に spotlight があると、カレンダーを含む図の `build()` が lint で止まる**(`lib/bands/calendar.ts`、`lib/emit-calendar.ts`)

帯の定義に `selfDimming` が無い。そのため spotlight の外のカレンダーは、共通の `dimBandSvg`(`lib/emit-spotlight.ts`)で塗り直される。これは bg 以外の `fill` をすべて `PALETTE.muted` にするので、札・帯の四角・休みの塗りと、その上の文字が同じ色になる。

- 再現: `diagram({spotlight: 'k'}).add(box({id: 'k'})).add(calendar(背景の例))` を `build()` すると、次で止まる。
  `Low-contrast text: "懇親会" "9" "休館" "合宿" fg=rgb(111,102,89) bg=rgb(111,102,89) delta=0`
- 同じ形の `routeStrip` は、同じ図で `build()` が通る。
- 直し方の案: 定義に `selfDimming: true` を足し、`b.dim` のときは自分で描く。札と帯は紙の色の塗りと `border` の縁、文字は `muted`。

### Minor

**m1 PPTX の golden に calendar が無く、CI の `pnpm golden:pptx` が落ちる**(`examples/out/pptx-golden.json`)

`node test/helpers/pptx/golden.ts examples/calendar.ts examples/calendar-narrow.ts` で `2 new`、`exitCode=1` になる。マージの前に `pptx-golden.yml` を `update=true` で回し、出た golden をコミットする。

**m2 月の境の太い線が、描かないマスに沿って伸びる**(`lib/calendar.ts`)

上の辺は `drawn(r-1,k)` だけ、下の辺は `drawn(r+1,k)` だけで決めていて、1 日の行のそのマス自身が描かれるかを見ていない。

- 再現: `from: '2031-04-29', to: '2031-05-08'` で、描かない 4/27・4/28 の下にも太い線が出る。
- 直し方の案: 両側のマスが描かれる辺だけに引く。

**m3 範囲の休みの重なりを調べるループに、期間による上限が無い**(`lib/dsl/calendar.ts`)

`{from: '1000-01-01', to: '9999-12-31'}` で約 330 万日を `Map` に入れ、検査だけで 840ms かかった。MCP や JSON から来る入力で効く。期間と重なる日だけを調べればよい。

### Nit

- **n1** `test/calendar.test.ts` の正規表現: `|` の前の候補が、どの文にも当たらない。
- **n2** 一覧のテストが、マスの番号と一覧の番号の対応を見ていない。
- **n3** 「測ってある」かのテストの `widthOf` が、文字の大きさと太さを見ていない(実装の誤りは見つからなかった)。
- **n4** 休みの番号の札だけ、詰めずに段をひとりで取る。ADR に 1 行書くとよい。
- **n5** 空の名前の文で、場所が 2 回出る(ADR の文例どおり)。
- **n6** D8 の表のうち、次の行にテストが無い: 休みの `on` が期間の外、範囲の休みが期間と重ならない、帯と休みの空の名前。

### 問題が無かったこと

- 変異を当てると、意図どおりにテストが落ちた。
  - PPTX の `data-part` を外す: 名前の図形が `roundRect` から `rect` に変わる。
  - 休みの塗りを `rect` にする: `lint-svg --strict` で「overflows container by 38px」になる。
- 次の図で、問題 0・`build()` が通った。
  - 幅 440 で 2 桁の番号を詰めた図
  - 月曜はじまり・en・幅 440・`maxPerDay: 1`・隠れた帯 2 本
  - 期間を覆う休みの範囲
  - 1920×1080 の一覧
  - 絵文字の名前
  - 年をまたぐ 93 日

## 対応(52b2774c)

| 指摘 | 対応 |
|---|---|
| M1 | 定義に `selfDimming: true` を足した。`renderCalendar` は `dim` のとき、札と帯を紙の色の塗りと `border` の縁、文字を `muted`、月の境を `muted` で描く。spotlight の図(明・暗)を `build()` に通すテストを足し、`selfDimming` を外すと落ちることを確かめた |
| m1 | `pptx-golden.yml` を `update=true` で回し、新しい 2 項目だけをコミットする(別のコミット) |
| m2 | 両側のマスが描かれる辺だけに引く。`2031-04-29〜05-08` のテストを足した |
| m3 | 期間の中の日だけを調べる。0001〜9999 年の範囲が 100ms 以内で通るテストを足した |
| n1・n6 | 正規表現を直し、足りない誤りの行のテストを足した |
| n2 | 札の中の番号が、部品(`part`)ごとに 1 つで、一覧の順に 1〜4 であることを見るテストにした。番号を逆の順に振る変異で落ちる |
| n3 | 直していない。実装の誤りは無く、変異で落ちる今のテストで足りる |
| n4 | ADR の「実装で変えたこと」に、休みの名前を 1 段目に置くことを優先したと書いた |
| n5 | 直していない。ADR の文例どおりにした |
