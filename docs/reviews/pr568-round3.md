# PR #568 review (Opus, round 3: main を取り込んだ後の round 1)

Target: feat/compare-transpose @ 9c86882dec6cc4c8097c8c307b2f420e74fa5488（`origin/main` d61d14f6 を merge した commit）

- PR の実際の変更は `git diff origin/main...HEAD`（merge-base は d61d14f6）。
- `docs/reviews/pr568-round1.md`・`round2.md` は 2026-12-10 の branch（8de7e1cf・5e6c234b）に対するレビューで、すでに commit されている。上書きしないよう、このファイルは round 3 とした。中身は、main の 600 件超を取り込んだ後の最初のレビュー（round 1 相当）。

## 結論

正しさの不具合（Blocker / Major）は見つからなかった。

- 入れ替えの対応、描いた向きでの上限、`highlight` の拒否、golden の一致は、取り込み後も成り立つ。
- main で増えたコードのうち比較表のデータを読む所（PowerPoint の表、Claude Slides の書き出し、デッキ、spec の check）にも、向きの食い違いはない。
- 指摘は Minor 1 件と nit 1 件。

converged: no（Blocker 0 / Major 0 / Minor 1 / nit 1）。m1 を直すか、持ち主が「このままでよい」と決めれば収束する。

## 前回の指摘

round 2（5e6c234b）で収束済み。そのとき残った n1（ADR の「比較軸が 7 以上」に上限 20 が抜けている）は、ADR 0088 の追記 2 が「比較軸が 7〜20」になっていて、解決している。

## 確かめたこと（問題なし）

**golden（transpose を書かない表は main と同じ SVG）**
- 確かめ方: `renderDiagram` で、次の組み合わせの 108 通りを描き、`wmain`（d61d14f6）と PR head でバイト比較した。
  - 比較軸 1〜6 × 選択肢 1〜6
  - `{corner}` / `{highlight, highlightLabel}` / なし
  - `null`・`['-', 説明]`・印つきのセル
- 結果: SVG と problems は 108 件とも一致した。
- 違ったのは、上限を超えたときの案内 1 件だけ（7 列、行 6 以下）。`put the options as rows … (transpose)` が `transpose: true (…)` になっていて、意図どおりの変更。
- `node check-diagram.ts --strict examples/chart-compare.ts` も通る。

**セルの対応**
- `cols.map((_k, j) => grid.map(r => r[j] ?? null))` は、正方形でない表でも合う（テストに 2×3 の表がある）。
- 6 比較軸（30 字）× 1・6・20 選択肢を入れ替えて描いた。既定の幅でも幅 1200 でも、problems は 0。

**上限と案内**
- DSL: 上限は描いた向きで数え、案内も向きに合う。7 列・行 6 以下なら `transpose: true`、入れ替えて 7 比較軸・選択肢 6 以下なら `drop transpose`、両方の向きで収まらないなら分割だけ。
- spec: schema が `rows ≤ 20`・`cols ≤ 20` で止め、残りを `check` が場所つきで言う。
- check を通らない経路でも、build が `resolveCompare` で止める。

**main で増えた、比較表のデータを読む所**
- `lib/pptx/chart-table.ts`・`lib/chart-table-source.ts`:
  - 入れ替えた後の `CompareSpec` から、`layoutRatingTable` が残す `tableSrc` を読むので、描いた向きになる。
  - PR のテスト（`chartTableOf`）が、列 5・行 4 と各セルの中身を固定している。
- `lib/slides/`（Claude Slides の書き出し）: PowerPoint の `a:tbl` を読むだけで、比較表に固有の処理はない。
- デッキ（`deck-fill-width`・`deck-layout`・`deck-rules`）、MCP、`worker/`、`bin/`: `CompareSpec` の行を比較軸と決めつける所はない。
- spotlight・reveal: `layoutRatingTable` の行の単位（`partStep('row', i, …)`）で働く。入れ替えると選択肢の行が単位になり、これも描いた向きのまま。

**schema**
- `pnpm schema` で作り直しても差分は出ない。

**テストと確認の実行結果**
- `pnpm -s typecheck` と `pnpm -s lint` は通る（lint の warning は既存）。
- 次のテストは 250 件で失敗 0、skip 4（外部ツールの skip）。
  - `test/charts-compare.test.ts`（31 件）
  - `test/schema-files.test.ts`
  - `test/slides-export.test.ts`・`test/pptx-deck.test.ts`・`test/pptx.test.ts`
  - `test/spec*.test.ts` の一部
- `pnpm build && node scripts/check-package-bundles.ts` も通る。

**変異**（PR 本文の 4 件とは別に当てた。どれも 1 件以上のテストが落ちる）
- DSL の案内の条件を `down.length <= 20` にする
- DSL の案内の条件から `across.length <= 20` を外す
- `transpose` と `highlight` の併用を拒まない
- `corner` を捨てる（4 件が落ちる）
- spec の check で、いつも `(or drop transpose)` を足す
- spec の check で、`highlight` の併用を言わない

**文書**
- README の 2 か所、`skills/svg-diagram/references/charts.md`、DSL の JSDoc、spec の部品説明と `corner`・`cols`・`transpose` の説明は、コードと一致する。

## 指摘

| ID | 重さ | 指摘 |
| --- | --- | --- |
| m1 | Minor | spec の `check` の案内が DSL より弱い。どちらの向きでも収まらない表に対して、使えない `transpose` を勧め、分割を言わない |
| n1 | nit | ADR 0088 の追記 6 と PR 本文が、main でなくなった `./browser` の上限（1,140,224）を前提にしている |

### m1（Minor）: spec の `check` が、どちらの向きでも収まらない表に分割を言わない

**根拠**
- `lib/spec-parts/compare.ts:36-39` が出す文は次の 2 つ。
  - 入れ替えないとき: `has N options; at most 6 (set transpose when there are at most 6 criteria)`
  - 入れ替えたとき: `has N criteria; transposed they are the columns, at most 6`
- 比較軸 7・選択肢 7 の spec で実際に出た文:
  - transpose なし: `parts[0].cols: has 7 options; at most 6 (set transpose when there are at most 6 criteria)`
  - `transpose: true`: `parts[0].rows: has 7 criteria; transposed they are the columns, at most 6`
- 同じ表を DSL で書くと、`resolveCompare` は「split into two figures」とだけ言う。
- JSON spec は MCP（LLM）が書く経路なので、次の 2 点が困る。
  - 1 つ目の文の「set transpose when …」は、比較軸が 7 だと条件に合わない。それでも LLM は transpose を試しがちで、2 つ目の文に行き着く。
  - 2 つ目の文は次の手を何も言わない。
- 分割の案内は、どちらの文にもない。ADR 0088 の追記 2 は「どちらでも収まらないときは分割だけを言う」と書いているので、spec の側はこの約束と食い違う。

**直し方**
- DSL と同じ分け方にする。

  ```ts
  if (part['transpose'] === true) {
    if (rows.length > 6) issues.push({path: `${at}.rows`, message: `has ${rows.length} criteria; transposed they are the columns, at most 6: ${cols.length <= 6 ? 'drop transpose, or ' : ''}split into two figures`});
    …
  } else if (cols.length > 6) issues.push({path: `${at}.cols`, message: `has ${cols.length} options; at most 6: ${rows.length <= 6 ? 'set transpose (the options as rows), or ' : ''}split into two figures`});
  ```

- テストの `msgs(...)` の期待値 3 か所（`test/charts-compare.test.ts` の spec の上限のテストと、案内のテスト）を合わせて直す。
- 7×7 の transpose なしの spec が transpose を勧めないことも、1 行で固定する。

### n1（nit）: ADR 0088 の追記 6 と PR 本文が、なくなった予算の上限を前提にしている

**根拠**
- ADR 0088 の「実装との差（U8 の続き: transpose）」の 6 は、「予算は不変（Q11）… `./browser` は 1,140,221（上限 1,140,224）に収まった。上げた上限はない」と書いている。PR 本文も同じ数字を書いている。
- main の ce7014ac（2026-12-20、持ち主の決定）で、`bundle-budget.json` と `check-package-bundles` の上限は消えた。
- 取り込み後に `pnpm -s bundle-size` で測った値は次のとおり。
  - PR head: 1,223,855
  - main（d61d14f6）: 1,223,368
  - 差: +487 バイト
- 「上限に収まった」という記述は、今の main では意味を持たない。

**直し方**
- 追記 6 を次の趣旨に書き換える。
  - 「`./browser` は main（d61d14f6）比 +487 バイト（1,223,368 → 1,223,855）。上限は ce7014ac でなくなったので、測った値だけを記録する」
- PR 本文の「予算は上げていない」の行も同じように直す。

converged: no (Blocker 0 / Major 0 / Minor 1 / nit 1)
