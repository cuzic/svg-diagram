# ADR 0094 追記 A3 レビュー(Opus, 第 2 回)

- 対象: PR #673(`docs/adr-0094-a3`、head bfaff9ae)の「## 追記 A3(2026-12-22)」。round 1 の後の直し 3dd4f6c0 と、MCP の確認結果を足した bfaff9ae(`git diff d73aba33..bfaff9ae`)
- 照らしたコード: 今の main(128c65b1。A3 の基点 fde25a1b の後に #667・#675・#581・#674 が入った)の `lib/pptx-deck-edge-core.ts`、`lib/deck-layout.ts`(`fillSearch`・`wideSearch`・`chooseColumns`)、`lib/deck-fill-width.ts`、`lib/layout-core.ts`、`lib/core.ts`、`lib/pptx/deck.ts`(`slideIssues`)。PR #562 の head(c90312c4)の `lib/layout-work-budget.ts`、`lib/layout-core.ts`、`lib/spec-edge-core.ts`、`bench/edge-budget/calibrate.ts`。cuzic/svg-diagram-mcp-plugin の main(06101f67)と PR #43
- 方向(作り直し)と、round 1 で事実を確かめた所は問わない。直しが効いているか、直しが新しい穴を作っていないかを見る

## まとめ

round 1 の M2・M3 と Minor・nit は、どれも直っている。M1 の「`warnings` まで同じ」は D5 と合うようになった。

ただし、M1 の直しで採った「`fillWidth` の中の探索は探索の量(`used`)に数えない」は、PR #562 の計数器の予備(A1-2)と組み合わさると、A3-2 が言う「警告のためだけの探索で図が変わることはない」が成り立たない。数えない探索は予備の計算で「必須の作業」に入り、帯の数で伸ばされるので、警告のための配置で探索が止まり、簡易の描画に移る。S もその探索を抑えない(新 M1)。

ほかに、基点の後に main に入った #674(既定の折り返しが `bunsetsu-soft` になった)が A3 の表に無いこと(m1)、A3-6 の 4 が MCP の確認結果と食い違うこと(m2)、A3-5 に足した試験が絞りを試さないこと(m3)がある。

## round 1 の指摘の状態

| ID | 状態 | 確かめたこと |
|---|---|---|
| M1 | 一部解決 | 上限を超えない要求では `fillWidth` を省かず、`warnings` まで同じ(D5 と合う)。省くのは簡易の描画の後だけ、残りの量では省かない、と書いた。ただし採った (a) の「`used` に数えない」が新しい穴を作る(新 M1) |
| M2 | 解決 | 絞りは「最初の `width: null` が描けたら止める。描けなければ今の `fillSearch`」。今の main の `fillSearch` は `!first.ok` のとき `wideSearch` に進むので、描ける図は断られない。範囲は数える帯を含む図だけ、`growFigure` は外した、D2 の表を変えると書いた。内訳(null と広い側の 2 回、`width` を書くと 1 + 3 回)も直った。小さい文字は `slideIssues` で警告で、誤りにならないことも確かめた |
| M3 | 解決 | 「`git diff 88a92b00 c90312c4` の全部(64 ファイル)、2 つを除く」とし、分類した一覧を付けた。一覧と `--name-only` を突き合わせ、`lib/` で漏れは無い(`lib/bands/` は 6 つとも括弧に書いてある)。A2 の公開の形、届くことをテストで確かめること、`lib/layered-route.ts` も入った。ファイルの扱いの細部は n1 |
| m1 | 解決 | 表の行を「基点は `Promise.all`、PR #562 は `Promise.allSettled`」に直し、順にする理由を計数器の図ごとの状態にした |
| m2 | 解決 | 表に `withOuterHint` の行を足し、その `catch` を D1 の一覧に足して投げ直す、とした |
| m3 | 解決 | 図の数は `prepareDeck` と `withAreaColumns` の後、表に `prepareDeck` の行、較正に地図のあるデッキ |
| m4 | 解決 | A3-5 を (i) 計数器なし = main、(ii) 計数器あり(上限に当たらない)= 計数器なし、に分け、結果全体のハッシュ(警告を含む)で比べる。159 件の入力を bench に置く。`calibrate.ts` の `heavy` の集まりと `simpleRetry` から作れる |
| m5 | 解決 | A3-4 に「1〜5 は A3-2 を実装した後の版で測る」と、足す図の置き場(`a3.jsonl` など) |
| nit 1 | 解決(ただし m1 で再び古くなった) | 605 コミット・13 ファイルと、数えたコマンド |
| nit 2 | 解決 | `sameAsDefault` を確かめることを A3-2 の最後に書いた |
| nit 3 | 解決 | `*/edge` の export の一覧をテストで固定する、と A3-1 に書いた |

## 確かめたこと

### PR #562 の計数器の予備は、どの深さの `add` でも働く

c90312c4 の `lib/layout-work-budget.ts`:

```ts
add(units: number): void {
  this.total += units;
  if (this.depth && !this.simplified) this.used += units;
  if (!this.simplified && this.seen) {
    const reserve = (this.total - this.used - this.beforeFigure) * Math.max(1, this.bands / this.seen);
    if (this.total + reserve + this.future > this.totalLimit) this.stopped = true;
  }
  this.check();
}
```

- `used` に入るのは `trial` の中(`depth > 0`)の分だけ。予備の判定は `depth` を見ない。
- `beginFigure` は配置のたびに呼ばれる(c90312c4 の `lib/layout-core.ts` 62 行目 `work?.beginFigure(0)`)。`beforeFigure = total − used` が配置の始めに置き直され、`beginBand` は帯ごとに呼ばれる(同 154 行目)。
- そのため、ある配置の中で `used` に入らない量は、全部「その図の必須の作業」として予備に入り、`bands / seen` 倍に伸ばされる。`stopped` は `exceeded` を真にし、要求は簡易の描画に移る。

### 今の main の `fillWidth` は、普通の配置で原因ツリーの探索を全部する

`lib/pptx-deck-edge-core.ts` の `fillWidth` は、`services.plan(rest, engine)`(と広い幅・狭い幅)で `fillWidthNote` → `fillSearch` を回す。これは自分の幅の描画と同じ `planFigureEdge` の道で、原因ツリーの順序探索・行の探索・D12/D13 を全部する。`fit: 'fill'` の枚の、幅を書いた図(列の図を含む。自動の列でも `chosen.figures` ごとに呼ぶ)で走る。

### main の基点の後の変化(128c65b1)

- #674(`feat/wrap-default-bunsetsu`)で、`lib/layout-core.ts` の既定の折り返しが `'phrase'` から `'bunsetsu-soft'` になった: `const setting = data.wrap ?? 'bunsetsu-soft'`。`wrap` を書かない図は全部、`try { out = lay('bunsetsu'); } catch { out = {...lay('phrase'), …}; }` を通る。`lay` は `fitLineScale` を含む配置全体(原因ツリーの探索を含む)。節の箱は `nodeWrap`(`'phrase'`)で測るが、それ以外の帯(題・文など)が文節の折り返しで収まらなければ、図の配置全体をもう一度する。
- `git merge-tree --write-tree --name-only 128c65b1 c90312c4` の衝突は 14 ファイル(fde25a1b の 13 に `lib/ladder.ts` が増えた)。`git rev-list --count c90312c4..128c65b1` は 634。
- `lib/core.ts` に増えた `catch (e)`(ADR 0120 の文言の付け直し)は投げ直すので、合図を飲み込まない。

### MCP(読むだけ)

- cuzic/svg-diagram-mcp-plugin の main(06101f67)の `wrangler.jsonc` は `"limits": {"cpu_ms": 5000}`。PR #43 は OPEN かつ draft で、`wrangler.jsonc`・`wrangler.preview.jsonc`・ADR 0001 を変える(A2-2 の 2 で足すと決めた preview はもう入っている)。A3 の記述と合う。
- 本番の Error 1102 は再現していない(要求を送っていない)。A3 の記述をそのまま前提にした。

## 指摘

### M1(Major): `fillWidth` の探索を `used` に数えないと、予備の判定で「必須の作業」になり、警告のための配置で簡易の描画に移る。S もその探索を抑えない

- 根拠:
  - A3-2 は「その配置は全部の量にだけ数え、探索の量(`used`)には数えない(中の原因ツリーの探索も `trial` の外として数える)。警告のためだけの探索で S を超えて簡易の描画に移り、図が変わることはない」とする
  - 上の「予備は、どの深さの `add` でも働く」のとおり、PR #562 の計数器では、`trial` の外の量は予備の「必須の作業」(`total − used − beforeFigure`)に入り、`bands / seen` 倍に伸ばされる。`fillWidth` の 3 回の配置は原因ツリーの探索を全部するので、その探索の量が丸ごと予備に入り、`total + 予備 + future > EDGE_TOTAL_BUDGET` で `stopped` になる。要求は簡易の描画に移り、その枚(と後の枚)の図が変わる。探索を `used` に数えたときより早く止まる(数えれば予備に入らない)
  - D5 との矛盾ではない(A1-2 は、この止め方が働いた要求を「上限を超えた」と定義している)。ただし、A3-2 の「図が変わることはない」は事実と違い、A3-6 の 2 の前提(上限を超えない要求では警告もヒントも出る、図は変わらない)も、`width` を書いた原因ツリーの図では崩れる
  - S が、その探索を抑えない。`width` を書いた原因ツリーの図は、自分の幅の 1 回(S で抑えられる)と、`fillWidth` の `fillSearch` まるごと(`fillWidthWorthSearching` が真のとき。null と広い側の 2 回に、二分法が走ればさらに最大 4 回、または狭い側の幅)の探索をする。後者を止めるのは予備の判定と全部の量だけ。A2-1 の S の条件 2(`S + 2 × 簡易の描画の最大 ≤ 上限`)は、「探索で止まるまでの作業は S 程度」を前提にしているので、その前提が崩れ、簡易の描画に移った後の残りが足りず断られる(A1-4)要求が出うる。A2-1 の「28fae733 で描けた要求は断られない」は、28fae733 に `fillWidth` が無いので、`width` を書いた原因ツリーのデッキで守れるかが分からない
  - A1-7 の予備に入れる「`fillWidth` の 1 回分」は、A1-7 の決まりでは簡易の描画での量の中央値になる。上限を超えない要求の `fillWidth` は普通の描画(探索を含む)で走るので、見積もりが小さすぎる
- 直し: A3-2 の `fillWidth`(と状態遷移図のヒント。ヒントは数えない帯なので今のままでよい)の扱いを、次のどちらかに決め直す。
  - (A)【推奨】`fillWidth` の中の原因ツリーの探索も、ほかの探索と同じく `used` に数える(`trial` の外にしない)。S が要求の探索の全部を抑え、A2-1 の条件 2 の前提が保たれる。`width` を書いた図は S に早く届き、簡易の描画に移ることがあるが、それは A1-2 の定義で「上限を超えた要求」なので D5 と矛盾しない。A3-2 の「図が変わることはない」は「警告のための探索も S に数える。S を超えれば簡易の描画に移り、その後は `fillWidth` を省く」に直す。A1-2 の 95% の測定に、`width` を書いた原因ツリーの図(デッキ)の組を足し、その組の 95% の点も PR に書く
  - (B) `trial` の外のままにするなら、計数器に「所見のためだけの量」の欄を作り、予備の「必須の作業」から除く。そのうえで `fillWidth` の前に「`total + 予備 + future + この fillWidth の普通の描画での見積もり(探索を含む) > EDGE_TOTAL_BUDGET`」なら `fillWidth` だけを省き、info を `warnings` に出す。これは round 1 の (b) で、A1-2 の 3 つ目の止め方として D5 の定義と境目の試験(W と W − 1)に足す
  - どちらでも、A1-7 の予備に入れる `fillWidth` の量は「普通の描画での量(探索を含む)」と書く。A3-5 の (ii) のデッキの集まりに、`width` を書いた原因ツリーの図を、S の近くと予備の判定の近くの 2 つ足す。当てる変異: 「`fillWidth` の配置を予備の必須の作業から除かない」(B のとき)、「`fillWidth` の探索を `used` に数えない」(A のとき)

### m1(Minor): 基点の後に入った #674(既定の `bunsetsu-soft`)が、表と衝突の数に無い

- 根拠:
  - 今の main(128c65b1)の `lib/layout-core.ts` は `const setting = data.wrap ?? 'bunsetsu-soft'`。`wrap` を書かない図は全部、文節の折り返しで配置し、収まらなければ `catch` で `lay('phrase')` をもう一度する。`lay` は `fitLineScale` と原因ツリーの探索を含む。これまで、この再試行は `wrap: 'bunsetsu-soft'` を書いた図だけのものだった
  - A3 の「main に入った、配置を繰り返す処理」の表にこの行が無い。D1 の `catch` の一覧に bunsetsu-soft の再試行はあるが、今はすべての既定の図がこの `catch` を通るので、投げ直しを落とすと、上限に当たった図ごとに配置全体を 1 回無駄にする
  - D6 の重い設定の一覧の `bunsetsu-soft` は、もう既定。A3 の「分かったこと」の表は fde25a1b で測っている
  - 衝突は 14 ファイル(`lib/ladder.ts` が増えた)、遅れは 634 コミット。`lib/layout-core.ts` の衝突は、この行そのものになる
- 直し: A3 の基点を 128c65b1(以降)に上げる。表に「既定の折り返しの `bunsetsu-soft`(#674)| `wrap` を書かない図のすべてで、文節で収まらなければ配置全体をもう 1 回 | PR #562 の基点では `wrap: 'bunsetsu-soft'` を書いた図だけ」の行を足す。数を 14 ファイル・634 コミットに直す(コマンドは今のまま)。A3-5 の (ii) と D5 の境目の試験に、`wrap` を書かず、題が文節で収まらない原因ツリーの図を足し、「`lay('bunsetsu')` の中で合図が出たら `lay('phrase')` を走らせない」を変異で確かめる。A3-4 の 2 の較正の図に、この再試行が走る図を足す

### m2(Minor): A3-6 の 4 と A3-4 の 6 が、もう出ている MCP の確認結果と食い違う

- 根拠:
  - bfaff9ae で「分かったこと」に確認結果を書いた(GitHub の main は 5,000、#43 は開いたまま、本番は 26.5 秒の要求で 1102)。一方、A3-6 の 4 の推奨は「確認結果を待ってから較正(A3-4)に入る。本番が 5,000 のままなら、#43 を入れるか、T を A1 の 3.5 秒に戻すかを先に決める」のまま。残っている未確認はダッシュボードの値だけで、残る問いは「#43 を入れるか、T を 3.5 秒に戻すか」の選択そのもの。その選択に推奨が無い
  - A3-4 の 3 は「T = 20 秒」と書き、6 は「T は確認結果に合わせる」と書く。結果が「5,000」寄りなので、どちらを使うかが読み取れない
  - 較正の大半は T に依らない。重み(1)、`r_min`(2)、C(3 の一部)、`EDGE_HEAVY_UNITS`(5)は T を使わない。T を使うのは `EDGE_TOTAL_BUDGET = (T − C) × r_min` と、S の条件 2・3 だけ。「待ってから較正に入る」は、要らない待ちを作る
  - 今の本番は、スキーマが受け付ける要求を 503 で落としている。A2-2 の「core の時間の上限 < デプロイされる `cpu_ms`」は、作り直しを待たずに今すでに破れている。A2-2 は「2(#43)と 3(core)の間」の状態を「図は返るので安全」として認めている
- 直し: A3-6 の 4 を次にする。
  - 問い: T を 20 秒のままにする(#43 の draft を外してマージし、オーナーがデプロイする)か、A1 の 3.5 秒に戻すか。
  - 推奨: 20 秒のまま、#43 を先に入れる。A2 の決定と同じで、作り直しを待たずに今の 1102(26.5 秒の要求)をなくせる。デプロイ後、A2-3 の確認(Workers のログの `cpuTime`)で 30 秒が効いていることを確かめる。
  - ほかの案: 3.5 秒に戻す(A1 の定数。作り直しの後も、本番の 1102 は core が上限を持つまで残る)。
  - A3-4 は「1・2・5 と C は T を待たずに測る。`EDGE_TOTAL_BUDGET` と S は 4 の答えの T で決める」に直し、3 の「T = 20 秒」を「T(A3-6 の 4)」にする

### m3(Minor): A3-5 に足した「描ける図を断らない」の試験の図は、絞りの対象にならない

- 根拠: A3-2 の絞りは「数える帯(原因ツリー・whyWhyTree)を含む図」だけに掛かる。A3-5 が挙げる試験の図は「940 で描けず広い幅で描ける図(1 行のフロー図など)」で、原因ツリーを含まないので、簡易の描画の後でも今の `fillSearch` をそのまま通る。絞りを「`!first.ok` でも止める」に壊す変異を当てても、この試験は落ちない
- 直し: 試験の図を「原因ツリーと、940 で描けない 1 行のフローを `parts` に並べた図」のように、数える帯を含み、かつ `width: null` で描けない図にする。上限を超えた後の枚に置き、今の main と同じく広い幅で描かれる(断られない)ことを確かめ、上の変異で落ちることを PR に書く。あわせて「原因ツリーを含み `width: null` で描ける図は、簡易の描画の後は 1 回だけ配置する」(回数で見る)も足す

### n1: 「差分の全部を移す」の中の、移し方が違うファイル

- 根拠: `git diff --name-only 88a92b00 c90312c4` の 64 ファイルには、`docs/adr/0094-layout-work-budget.md`(この ADR。PR #562 が状態の行などを 12 行変えた)と `schema/config.schema.json`(`pnpm schema` の生成物。AGENTS.md は手で直さないとする)が入る。また、今の main には PR #562 の基点に無かった `lib/rule-ids.ts`(`test/rule-ids.test.ts` が `RULE_DOCS` と一致を見る)があり、規則 `layout-budget-reached` はそこにも足す必要がある
- 直し: A3-1 の除くものに ADR 0094 の差分を足し(状態の行は今の ADR で書く)、`schema/` は「移さず `pnpm schema` で作り直す」とする。「所見」の行に `lib/rule-ids.ts` を足す

### n2: A2-2・A2-4 の「PR #562」の読み替え

- 根拠: A2-2 の 1(「PR #562 は A2 の定数に直してからマージする」)と A2-4 の 1(「どちらも PR #562 に入れる」)は PR #562 を名指しする。A3-1 は PR #562 を閉じるとするが、この読み替えを書いていない
- 直し: A3-1 の最後に「A2-2・A2-4 の『PR #562』は、作り直した PR と読む」と 1 行足す

## 判定

round 1 の指摘は、M1 の一部を除いて直っている。M2 の絞りは今の main の `fillSearch` の形に合い、描ける図を断らない。移す物の一覧も PR #562 の差分と突き合って漏れが無い。

ただし、M1 の直しで `fillWidth` の探索を `used` の外に置いたことで、PR #562 の計数器の予備の判定がその探索を「必須の作業」として伸ばし、警告のための配置で簡易の描画に移る。S もその探索を抑えない(新 M1)。決める前に、(A) `used` に数える、か (B) 予備から除いたうえで 3 つ目の止め方にする、のどちらかに直したい。基点の後に入った #674(m1)と、MCP の確認結果に合わせた A3-6 の 4 の問い直し(m2)も、較正の前に要る。

converged: no (Blocker 0 / Major 1 / Minor 3 / nit 2)
