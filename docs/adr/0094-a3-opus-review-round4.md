# ADR 0094 追記 A3 レビュー(Opus, 第 4 回)

- 対象: PR #673(`docs/adr-0094-a3`、head e6c31185)の「## 追記 A3(2026-12-22)」。round 3 の後の直し e6c31185(`git diff 38e5035a..e6c31185`、ADR の 4 行)
- 照らしたコード: PR #562 の head(`origin/feat/edge-work-budget`、c90312c4)の `lib/layout-work-budget.ts`(`add`・`check`・`exceeded`・`tooHeavy`)と `lib/edge-deck-work.ts`(`figureReserve`・`futureSlideWork`)。今の main は 88e57e6e(128c65b1 から 11 コミット進んだが、`lib/layout-core.ts`・`lib/states.ts`・`lib/pptx-deck-edge-core.ts`・`lib/deck-layout.ts`・`lib/deck-fill-width.ts` は変わっていない。A3 の基点 128c65b1 の記述はそのまま使える)
- 方向と、前の回までに事実を確かめた所は問わない。直しが効いているか、新しい穴を作っていないかを見て、A3 の節を通して読み直した

## まとめ

round 3 の M1・m1・n1 は、どれも直った。新しい Blocker・Major は無い。古いまま残った状態の行(nit 1 つ)は、この回で直した。

## round 3 の指摘の状態

| ID | 状態 | 確かめたこと |
|---|---|---|
| M1 | 解決 | A3-2 の予備の行が「A1-7 の、まだ描いていない図の予備には `fillWidth` を入れない(0)」になった。PR #562 の `add` は `total + reserve + this.future > this.totalLimit` で `stopped` にし、`future` は `futureSlideWork` の後の枚の `figureReserve` の和で、その係数は `// Medians of simplified deck layouts`。止めた後の枚は簡易の描画で、A3-2 はその後の `fillWidth` を省くので、0 が正しい。止める前の枚の `fillWidth` の探索は `trial` の中で `used` に入り(`if (this.depth && !this.simplified) this.used += units`)、必須の作業は `reserve`(`total − used − beforeFigure`)に入って、どちらも `add` のたびに比べられる。外しても、断りが増える道は無い(`stopped` は `total + reserve + future > totalLimit` で、`tooHeavy` の `total > totalLimit` より先に、または同時に働く)。状態遷移図のヒントも同じ扱いと書かれた。「上限を超えない要求」は「A1-2 の 2 つの止め方のどちらも働かない要求」に直った。A3-5 の (ii) に変異「`figureReserve` に `fillWidth` の普通の描画の量を足す」と、それで落ちるデッキ(後ろの枚に `width` を書いた原因ツリー、前の枚に探索の重い図)が入った |
| m1 | 解決 | 変異「`lay('bunsetsu')` の中で合図が出ても `lay('phrase')` を走らせる」の落ち方が、`work.total` が投げ直す版と同じこと(または `lay` が 2 回目に呼ばれないこと)を見る試験になった。PR #562 の `add` は `this.total += units` の後に `check()` を呼ぶので、変異では `lay('phrase')` の最初の帯の `LAYOUT_PART_WORK` が `total` に足されてから投げられ、`work.total` が少なくとも `LAYOUT_PART_WORK` だけ増える。試験で落ちる |
| n1 | 解決 | 「衝突しない 50 ファイルのうち 18 ファイル」を数え直した。`git merge-tree --write-tree --name-only 128c65b1 c90312c4` の衝突 14 を `git diff --name-only 88a92b00 c90312c4` の 64 から除くと 50、そのうち `git rev-list --count 88a92b00..128c65b1 -- <file>` が 1 以上のものは 18(`lib/legacy-core.ts` 24、`lib/rules.ts` 24、`test/rule-locations.test.ts` 30、`schema/config.schema.json` 28、`lib/band-def.ts` 6。ほかに `README.md` 133 など)。ADR の数と例は合う。数え方のコマンドも書かれた |

## 通して読んだときの整合

- A3-6 の 2 の「ほかの案: 出す(その分、予備が増え、断られるデッキが増える)」は、新しい予備の行と合う。推奨(簡易の描画の後は出さない)なら止めた後の枚に `fillWidth` は無いので予備は 0、ほかの案なら止めた後の枚でも `fillWidth` が走るので予備に入れる必要があり、予備が増える
- A3-5 の 1 つ目の変異の「上限を超えない要求が簡易の描画に移って落ちる」は、A3-2 で直した「上限を超えない」の定義(2 つの止め方のどちらも働かない)で読める
- A3-2 の「省くのは、要求が簡易の描画に移った後だけ」「残りの量が足りないことを理由には省かない」と、予備の行(後の枚の見積もりは簡易の描画の量)は食い違わない
- A3-4 の「T に依らないものは先に測る」と A3-6 の 4、A3-1 の数と A3 の「分かったこと」の数(634・438・14・64)も合う

## 指摘

### nit 1: 状態の行とレビューの節が round 3 の前のまま

- 根拠: ADR の 3 行目は「Opus のレビュー round 1 を反映、round 2 はまだ」、A3 の「状態」は「round 3 はまだ」、A3 の「レビュー」の節の最後も「round 3 はまだ」のまま
- 直し: この回で直した(3 行目・A3 の状態・レビューの節に、round 2・3 の反映と round 4 での収束を書いた)

## 判定

round 3 の 3 つは解決し、直しが新しい Blocker・Major を作っていない。A3 の節の中も食い違わない。A3 の状態は、A3-6 のオーナーの答えを待つ「提案」のまま。

converged: yes (Blocker 0 / Major 0 / Minor 0 / nit 1、この回で直した)
