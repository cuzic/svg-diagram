# PR #742 レビュー round 2（ADR 0146 U1）

対象: `git diff 8c400b86..43c976d1`（round 1 の指摘の直し）。

確かめたこと:

- `node --test test/band-type-literals.test.ts test/rules.test.ts`: 12 件とも通る（B1 のラチェットが main と同じに戻った）。
- `node --test test/connect-via-group.test.ts`: 通る（`graphFindings` を 3 引数で呼ぶ既存の呼び出し。第 4 引数の既定 `() => undefined` で動く）。
- `tsc -p .` と、変えたファイルへの `biome lint`: 通る（`pnpm typecheck` / `pnpm lint` は手元の pnpm の deps 状態チェックで止まったので直接呼んだ）。
- `node check-diagram.ts --strict examples/*.ts`: 落ちるものなし。
- 一時ファイルで `./bin/svg-diagram check --strict`（終わってから消した）:

| 場面 | 期待 | 結果 |
| --- | --- | --- |
| scope 付き chevron に `id: 'cv'`、枝を `cv`（全体）と `p.c` に | つながる | 通る |
| 同じ段 id（a・b・c）の chevron を scope `p` と `q` に 2 本、`p.a` 側と `q.c` 側が別のかたまり | disconnected のまま | disconnected（偽陰性なし） |
| `steps({id: 'm'})` と `steps({id: 'mm'})`、`m#1` 側と `mm#3` 側が別のかたまり | disconnected のまま | disconnected（`m#` の前方一致が `mm#` を拾わない） |

round 1 の指摘への対応:

| 指摘 | 対応 | 判定 |
| --- | --- | --- |
| B1 ラチェット | `BandDef.mainLine` を row / chevron の定義に置き、connect.ts から第 4 引数で渡す | 解消 |
| M1 全体 id・範囲 | `names` に帯の id、行は `prefix#` の前方一致で `m#2-3` も拾う | 解消（テストあり） |
| M2 `cols` の行 | 列番号を数えず、触れた `m#…` をそのまま線に入れる | 解消（テストあり） |
| m1 テスト | 5 場面を追加（全体・範囲・`cols`・scope・id 付きの箱の行） | 解消 |
| m2 README | 1924 行に一文 | 解消 |
| n1 `__n` | 削除 | 解消 |
| n2 メッセージの `m#1` | 触れた名前と書き手の id だけ足す | 解消 |
| n3 | 触れた線の箱は orphan にしない。触れない線は従来どおり | 了解（ADR の線引きどおり） |

## Blocker

なし。

## Major

なし。

## Minor

なし。

## Nit

### n1. 素の名前での一致（`line.names.includes(id)`）が要る理由がコメントに無い

- 場所: `lib/verify-connection-graph.ts:42`
- scope 付きの帯の項目は `qualify(scope, id)` で登録され、`resolveRef` もその名前を返すので、`fromId` / `toId` が素の名前になるのは
  帯の id が qualify されずに登録される場合だけのはず。素の名前で一致させても、同じ素の id を持つ scope なしの別の項目を
  取り違える心配はない（scope 付きの項目と同じ素の id は `resolveAnchor` が「ambiguous anchor id」で止めるので、矢印の端にならない）。
  ただ、読んだ人にはそれが分からないので、「どの名前が素で登録されるか」を 1 行コメントに書くとよい。直さなくても動く。

### n2. `mainLine` の JSDoc が「steps / chevron」だけを挙げている

- 場所: `lib/band-def.ts:174-175`
- 実際には `row({arrows: 'between'})` 全般（`compose/hero.ts` の流れの行も）に効く。README の一文（`row({arrows: 'between'})` も挙げている）と揃えると親切。

## 判定

**Approve** — round 1 の指摘はすべて解消。新しい問題は Nit 2 件だけで、マージを止めない。
