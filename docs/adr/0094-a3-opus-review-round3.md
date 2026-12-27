# ADR 0094 追記 A3 レビュー(Opus, 第 3 回)

- 対象: PR #673(`docs/adr-0094-a3`、head 983ebdc3)の「## 追記 A3(2026-12-22)」。round 2 の後の直し 983ebdc3(`git diff d18358c6..983ebdc3`)
- 照らしたコード: 今の main(128c65b1)の `lib/layout-core.ts`、`lib/pptx-deck-edge-core.ts`(`fillWidth`・`plan`)、`lib/deck-fill-width.ts`、`lib/deck-layout.ts`(`fillSearch`)、`lib/states.ts`、`lib/rule-ids.ts`。PR #562 の head(`origin/feat/edge-work-budget`、c90312c4)の `lib/layout-work-budget.ts`(`add`・`reserve`・`trial`・`withEdgeBudget`)、`lib/layout-core.ts`(`beginFigure`・`beginPass`・bunsetsu-soft の `catch`)、`lib/edge-deck-work.ts`(`figureReserve`・`futureSlideWork`)、`lib/pptx-deck-edge-core.ts`(枚ごとの `future` と描き直し)
- 方向(作り直し)と、前の回で事実を確かめた所は問わない。直しが効いているか、直しが新しい穴を作っていないかを見る

## まとめ

round 2 の M1 は直った。`fillWidth` の探索を `used` に数えれば、PR #562 の計数器ではそのまま `trial` の中で数えられ(`add` は `depth > 0` のとき `used` に足す)、予備の「必須の作業」に入らない。`layoutWith` が配置のたびに `beginFigure(0)` を呼ぶので、`fillWidth` の配置の必須の作業も配置をまたいでは積もらない。上限を超えない要求の出力は変わらず(D5)、探索で止まるまでの探索は S と試行 1 つ分で抑えられる(A2-1 の条件 2 の前提が保たれる)。m1〜m3、n1、n2 も、事実は合っている。

ただし、round 2 の M1 の直しの一部として入った「A1-7 のまだ描いていない図の予備に、`fillWidth` を普通の描画での量(探索を含む)で入れる」は誤りで、round 2 の M1 と同じ形の穴(警告のためだけの作業で図が簡易の描画に変わる)を、予備の側に作る(新 M1。round 2 の私の提案がもとの誤り)。ほかに、#674 の `catch` に当てる変異が試験で落ちないこと(m1)、A3-1 の「衝突しない 51 ファイル」の段落が古いこと(n1)がある。

## round 2 の指摘の状態

| ID | 状態 | 確かめたこと |
|---|---|---|
| M1 | 解決(ただし直しの一部が新 M1) | A3-2 は (A) を採り、`fillWidth` の探索を `used` に数える。PR #562 の `LayoutWorkBudget.add` は `if (this.depth && !this.simplified) this.used += units` で、`fillWidth` の `services.plan` → `layoutWith` → 原因ツリーの探索は今の `trial` の中を通るので、特別な扱いなしに `used` に入る。予備は `(total − used − beforeFigure) × max(1, bands / seen)` で、`beginFigure(0)` は `layoutWith` の頭で配置ごとに呼ばれる(`lib/layout-core.ts` 62 行)ので、`fillWidth` の 3 回の配置の必須の作業が 1 つの予備に積もることもない。計数器は止めるまで出力に触らないので、どちらの止め方も働かない要求の結果は `warnings` まで同じ(D5)。S を超えたら、その枚を巻き戻して簡易の描画で描き直す(PR #562 の `pptx-deck-edge-core.ts` の枚ごとの `for (;;)`)。A1-2 の定義で「上限を超えた要求」なので D5 と矛盾しない。A2-1 の条件 2 の前提(探索で止まるまでの探索は S 程度)も、`fillWidth` を含めて成り立つ。ただし、同じ直しで書いた「A1-7 の予備に `fillWidth` を普通の描画での量で入れる」は新 M1 |
| m1 | 解決(変異の書き方は新 m1) | 今の main の `lib/layout-core.ts` 66〜72 行は `data.wrap ?? 'bunsetsu-soft'` と、束縛の無い `catch { out = {...lay('phrase'), …} }`。表の行、D1 の一覧への追加、投げ直して `lay('phrase')` を走らせないこと、A3-4 の 2・A3-5 の (ii) の図の追加が入った。PR #562 の `layoutWith` は既に `if (e instanceof LayoutBudgetReached) throw e;` を持つので、作り直しではこの行を今の main の `wrapFellBack` の扱い(`data.wrap === undefined` なら付けない)と合わせればよい。`git rev-list --count c90312c4..128c65b1` は 634(マージを除くと 438)、衝突は 14 ファイルで、`lib/ladder.ts` と `lib/layout-core.ts` を含む。数は合う |
| m2 | 解決 | A3-6 の 4 は「T を 20 秒のまま #43 を入れるか、3.5 秒に戻すか」の選択になり、推奨とほかの案と、それぞれの後に残るものが書かれた。A3-4 は T に依らないもの(重み・`r_min`・C・`EDGE_HEAVY_UNITS`)を先に測り、`EDGE_TOTAL_BUDGET` と S だけを 4 の答えで決める。3 の「T = 20 秒」と 6 の食い違いも消えた |
| m3 | 解決 | 試験の図が「原因ツリーと、940 で描けない 1 行のフローを `parts` に並べた図」になった。今の main の `fillSearch` は `!first.ok` のとき `wideSearch` に進むので、絞りを「`!first.ok` でも止める」に壊すと、この図は断られて試験が落ちる。「`width: null` で描ける図は 1 回だけ配置する」(回数)も入った |
| n1 | 解決 | ADR 0094 の差分は移さない、`schema/config.schema.json` は `pnpm schema` で作り直す、と書いた。今の main に `lib/rule-ids.ts` と `test/rule-ids.test.ts` があり、「所見」の行に入った |
| n2 | 解決 | A3-1 に「A2-2・A2-4 が名指しする『PR #562』は、作り直した PR と読む」が入った |

## 指摘

### M1(Major): 未描画の図の予備(`future`)に `fillWidth` を普通の描画での量で入れると、警告のためだけの見積もりで前の枚が簡易の描画に移る

- 根拠:
  - A3-2 は「A1-7 の、まだ描いていない図の予備に入れる `fillWidth` の量は、普通の描画での量(探索を含む、`fillSearch` まるごと)とする(簡易の描画での中央値では小さすぎる。上限を超えない要求の `fillWidth` は普通の描画で走る)」とする
  - PR #562 の `add` は `total + reserve + this.future > this.totalLimit` で `stopped` にする。`future` は `futureSlideWork(deck.slides, …figureReserve…)` で、後の枚の見積もりの和。`figureReserve` の係数は `// Medians of simplified deck layouts`(`lib/edge-deck-work.ts`)で、A1-7 も「図ごとの値は、同じ条件の図の中央値(簡易の描画での量)」とする。`future` が守るのは「ここで止めて簡易の描画に移ったとき、後の枚を描き切れること」(A1-4 の断りを避ける)で、止めた後の枚は全部簡易の描画になる
  - A3-2 自身が「省くのは、要求が簡易の描画に移った後だけ。その後の `fillWidth` は走らせない」と決めている。止めた後の枚では `fillWidth` は 0 なので、`future` に入れる `fillWidth` の量は 0 が正しい。止める前の枚の `fillWidth` は普通に走るが、その探索は `used`(S)に、必須の作業はその枚の予備に入り、どちらも `add` のたびの判定で抑えられる。`future` から外しても、断りが増える道は無い
  - 普通の描画での `fillSearch` まるごとは、原因ツリーなら探索を含む配置 3 回(A3 の「分かったこと」: 1 回が約 3 秒)。`width` を書いた原因ツリーの図が後ろの枚に 1〜2 つあるだけで、`future` が T の半分近くになり、前の枚の探索がすぐ `stopped` になる。その枚から後は簡易の描画になり、図が変わる。これは round 2 の M1 と同じ形(警告のためだけの作業で、描けた図が簡易の描画に変わる)で、A1-2 の定義の上では D5 と矛盾しないが、A1-7 の「大きすぎ」(予備だけが理由で簡易の描画になったデッキ)を増やす向きにしか働かない
  - A3-6 の 2 の「ほかの案: 出す(その分、予備が増え、断られるデッキが増える)」は、推奨(簡易の描画の後は出さない)なら予備に入らない、という前提で書かれている。A3-2 の予備の行と食い違う
  - もとは round 2 の私の M1 の「直し」の最後の行(「A1-7 の予備に入れる `fillWidth` の量は『普通の描画での量(探索を含む)』と書く」)で、その根拠(「上限を超えない要求の `fillWidth` は普通の描画で走るので、見積もりが小さすぎる」)が `future` の役目を取り違えていた
- 直し: A3-2 の予備の行を次に置き換える。「A1-7 の、まだ描いていない図の予備には `fillWidth` を入れない(0)。予備は止めた後の簡易の描画の量の見積もりで、簡易の描画の後は `fillWidth` を省くため。止める前の `fillWidth` の探索は S に、必須の作業はその枚の予備に入る」。状態遷移図のヒントも同じ(入れない)と 1 行足す。あわせて、A3-2 の「上限を超えない要求(S にも全部の量にも届かない要求)」を「A1-2 の 2 つの止め方(S と、`total + 予備 + 未描画の図の予備 > EDGE_TOTAL_BUDGET`)のどちらも働かない要求」に直す(予備の判定は全部の量に届く前に働くので、今の書き方では予備で止まった要求が「上限を超えない」に読める)。A3-5 の (ii) に「`width` を書いた原因ツリーの図を後ろの枚に置き、前の枚に探索の重い図を置いたデッキ」を足し、変異「`figureReserve` に `fillWidth` の普通の描画の量を足す」で、そのデッキが簡易の描画に移って落ちることを確かめる

### m1(Minor): 「`lay('bunsetsu')` の中で合図が出ても `lay('phrase')` を走らせる」変異は、D5 の境目の試験では落ちない

- 根拠: PR #562 の計数器の「超えた」状態は戻らない(`exceeded` は `stopped || used > limit`、`tooHeavy` は `total > totalLimit`)。変異で合図を飲み込んで `lay('phrase')` を走らせても、`layoutBands` の `stack` の最初の帯の `budget.add(LAYOUT_PART_WORK)` が `check()` を呼び、同じ合図をすぐ投げる。入口は今までどおり簡易の描画でやり直すので、SVG・PPTX・所見はバイト単位で変わらず、変わるのは `total`(最初の帯までの必須の作業と `LAYOUT_PART_WORK` 1 つ)だけ。W と W − 1 の境目の試験(出力と所見を見る)は、この変異で落ちない。A3-5 の「(D5 の境目の試験で落ちる)」は成り立たない
- 直し: A3-5 の変異の行を「`lay('bunsetsu')` の中で合図が出ても `lay('phrase')` を走らせる(`wrap` を書かず題が文節で収まらない原因ツリーの図で、合図の後に `lay` が 2 回目に呼ばれない、または `work.total` が投げ直す版と同じであることを見る試験で落ちる)」に直す。`total` は A2-4 の `work` として結果に出るので、結果の `work.total` を比べれば足りる

### n1: A3-1 の「衝突しない 51 ファイルのうち 24 ファイル」の段落が、基点を 128c65b1 に上げた後も古いまま

- 根拠: `git diff --name-only 88a92b00 c90312c4` の 64 ファイルから、128c65b1 との衝突 14 ファイルを除くと 50 ファイル(`lib/ladder.ts` が衝突に移った)。また、例に挙げた `lib/core.ts` と `lib/types/core.ts` は、fde25a1b のときも 128c65b1 でも衝突の側にある。50 ファイルのうち `88a92b00..128c65b1` で変わったものは、`git rev-list --count` で数えると 18(`lib/legacy-core.ts` 24、`lib/rules.ts` 24、`test/rule-locations.test.ts` 30、`schema/config.schema.json` 28、`lib/band-def.ts` 6 など)
- 直し: 「衝突しない 50 ファイルのうち 18 ファイルも main で変わっている(`lib/legacy-core.ts` 24 コミット、`lib/rules.ts` 24、`lib/band-def.ts` 6 など)」のように、128c65b1 で数え直す(数え方のコマンドも書く)。結論(届くことはテストで確かめる)は変わらない

## A3-6(オーナーへの問い)について

- 1・3・4 は、問いが 1 つの選択になっていて、推奨・ほかの案・それぞれの代償が書かれている。4 は MCP の確認結果に合い、T に依らない較正を先に進められることも書かれた。決める形として足りている
- 2 は、新 M1 を直せば、そのままでよい(「ほかの案: 出す(その分、予備が増え…)」が、推奨では予備に入らないことと合う)

## 判定

round 2 の M1(`fillWidth` の探索を `used` に数える)は、PR #562 の計数器の形のまま成り立ち、D5・S の意味・A2-1 の条件 2 を保つ。#674 の `catch` の扱いも PR #562 の投げ直しと合う。m2 の問い直しで A3-6 は決められる形になった。

ただし、同じ直しで入った「未描画の図の予備に `fillWidth` を普通の描画での量で入れる」が、警告のためだけの見積もりで前の枚を簡易の描画に移す(新 M1)。1 行の置き換え(予備には入れない)で直る。変異の試験の書き方(m1)と、古い数(n1)も合わせて直したい。

converged: no (Blocker 0 / Major 1 / Minor 1 / nit 1)
