# ADR 0094 追記 A3 レビュー(Opus, 第 1 回)

- 対象: PR #673(`docs/adr-0094-a3`、head ddacafeb)の「## 追記 A3(2026-12-22)」
- 照らしたコード: 今の main(fde25a1b)の `lib/pptx-deck-edge-core.ts`、`lib/deck-layout.ts`(`fillSearch`・`wideSearch`・`chooseColumns`)、`lib/deck-fill-width.ts`、`lib/deck-grow.ts`、`lib/deck-prepare.ts`、`lib/deck-sections.ts`、`lib/states.ts`、`lib/bands/discussion.ts`、`lib/slides/`。PR #562 の head(c90312c4)の `lib/layout-work-budget.ts`、`lib/pptx-deck-edge-core.ts`、`lib/spec-edge.ts`、`lib/toc.ts`、`lib/graph-layout.ts`、`lib/route-search.ts`、`bench/edge-budget/parity.ts`・`calibrate.ts`。PR #562 の本文
- 方向(PR #562 を main に取り込まず、今の main から作り直す)は問わない。事実・正しさ・抜けを見る

## まとめ

作り直す方向と、A3-3(バンドルの上限は main で消えた)、A3-4 の「負荷の高い表を較正に使わない」は成り立つ。main に入ったコミット(baba1efe・d34f9e65・5bd67a8a・8bca8a2f・7df6e129・ce7014ac・3727eea8)は、どれも PR #562 に入っていないことを確かめた。デッキの配置の回数(1 図で 3 回、`width: 940` で 4 回、pdpc と原因ツリーの 5 図で 15 回、`examples/areas-deck.json` で 15 回)も、数えて合った。

ただし、次の 3 つは決める前に直したい。

- `fillWidth` を省く条件は、上限を超えない要求の出力(結果の `warnings`)を変える。D5 と矛盾し、A3-2 の「省いても出力が変わらない」は事実と違う(M1)
- 簡易の描画のデッキで幅の探索を `width: null` の 1 回に絞ると、940 で描けず広い幅でだけ描ける図が断られる。絞る範囲が原因ツリー以外の図にも及び、D2 の表を変えることも書いていない。3 回の内訳も違う(`growFigure` は原因ツリーを描き直さない)(M2)
- A3-1 の移す物の一覧が足りない。PR #562 は 64 ファイルを変えていて、A2 で決めた公開の形(`renderDeckSpecEdge`、`EDGE_TIME_LIMIT_MS`)や簡易の描画の中身(`lib/toc.ts`・`lib/layout-cause-fit.ts`)が一覧にない(M3)

## 確かめたこと

### デッキの配置の回数(今の main、`services.plan` の呼び出しを数えた)

スクラッチの `renderDeckPptxEdgeWith` に、数えるだけの `plan` を渡した。Node、負荷平均 6.5〜7.1(32 コア)。

| 入力 | 回数 | 内訳(幅 → 描いた大きさ) | CPU |
|---|---:|---|---:|
| found39 の 0 行目(原因ツリー 1 枚のデッキ) | 3 | null → 940×3136、1056 → 1056×1606、1168 → 1168×2218 | 8.9 秒 |
| 同じ、図に `width: 940` | 4 | 940(自分の幅)、null → 940×3136、1056、1168(この 3 回が `fillWidth`) | 12.0 秒 |
| 同じ、`fit: 'width'` | 1 | null | 5.0 秒 |
| found39 の 6 行目(原因ツリー + pdpc 4) | 15 | 図ごとに null・1056・1168。原因ツリーは 1 回 0.6〜0.85 秒、pdpc は 1 回 8〜21ms | 4.3 秒 |
| found39 の 5 行目(原因ツリー 2 つ) | 6 | 図ごとに null・1056・1168 | 8.0 秒 |
| `examples/areas-deck.json` | 15 | bars は null と狭い側 5 回、steps は null と狭い側 8 回 | 0.3 秒 |

- 合計の回数は A3 の記述と合う。内訳は違う(M2)。
- 1 枚のデッキの 8.9 秒は、A3 の表の 8.4 秒と同じ程度(負荷が違うので比べるのは目安まで)。

### 「PR #562 の後に main に入った処理」の表

| 行 | 判定 |
|---|---|
| `wideSearch` の二分法(ADR 0106 U1) | 正しい。PR #562 の `fillSearch` には `wideWidths` の 2 つの幅だけがあり、二分法はない。広い側は最大で 2 + 4 回 |
| `fillWidth`(ADR 0106 D5) | 回数は正しい。「出力は変えず」は誤り(M1) |
| `areas` / `cells`(ADR 0096 D1) | 正しい。PR #562 の基点の edge のデッキは `withAreaColumns` も `prepareDeck` も呼んでいない。`prepareDeck` の抜けは m3 |
| 列の図の描き直しは main が `Promise.all`、PR #562 は順に | 誤り。基点(88a92b00)も `Promise.all`、PR #562 は `Promise.allSettled` で並べて走らせる(m1) |
| ADR 0059 の文書の幅での描き直し | 正しい |
| `route: 'outer'`(ADR 0123) | 足りない。D5 のヒントのための 2 回目の配置と、合図を飲み込む `catch` がある(m2) |
| 長い語の途中での折り返し(ADR 0120 D1) | 読んだ範囲では、配置を繰り返す処理ではない。重みの較正で吸収する、でよい |
| `deckReview` と Slides への書き出し(ADR 0122) | 正しい。`deckReview` は描かない。`lib/slides/` は `slides-diagram.ts`(Node の CLI)からだけ使われる |

`layoutLayered(`・`routeLayered(`・`searchRoute(`・`searchLayerRows(` を呼ぶ場所の数は、基点と main で同じ(5・2・2・2)。計数器の差し込み口は増えていない。会議の論点マップ(`discussionMap`、ADR 0107・0115)は配置を繰り返し、`Error` を受け止めて別の形に移るが、JSON spec と schema にないので edge には来ない。

### A3-2 で全部の量が抑えられるか

全部の量は、どの `add` でも上限を確かめる(PR #562 の `LayoutWorkBudget.add` → `check`)。今の main の edge のデッキの道(`fit: 'fill'` の `fillSearch`、幅を書いた図と `fillWidth`、`fit: 'width'`、`chooseColumns`(候補 7 つ、幅ごとに使い回し)、列の狭い幅から文書の幅への描き直し、`areas`)は、どれもループの回数が有限で、各回が `services.plan` を通る。計数器が `plan` に届く限り、どの道でも `EDGE_TOTAL_BUDGET` + 1 回の `add` で止まる。抑えが崩れるのは、計数器が届かない呼び出しがあるときだけで、それは M3 の移す範囲の問題になる。

### MCP の状態(読むだけ)

`/home/cuzic/src/svg-diagram-mcp-plugin*` の `wrangler.jsonc` は、`-cpu`・`-entralog` の 2 つの作業用の checkout が 30000、ほかは 5000。cuzic/svg-diagram-mcp-plugin#43 は OPEN(マージされていない)。A3 の「`cpu_ms` を 30 秒にした後は」は仮定として読める。

## 指摘

### M1(Major): `fillWidth` を省くと、上限を超えない要求の結果が変わる

- 根拠:
  - `lib/pptx-deck-edge-core.ts` の `fillWidth` は、見つけた幅を `fallbacks.push({path, message: fillWidthMessage(...)})` で足し、それが結果の `warnings` になる(`const warnings = [...fallbacks]`)。省けば `warnings` から 1 件消える。PPTX のバイトは変わらないが、`DeckEdgeResult` は変わる。D2 は、PPTX とデッキでは警告の欄を所見として使うと決めている
  - A3-2 の 2 つ目の条件(`total + 予備 + この fillSearch の見積もり > EDGE_TOTAL_BUDGET`)は、探索の上限にも全部の量の上限にも当たっていない要求で働く。A1-2 は「上限を超えない」を「2 つの止め方のどちらも働かない」と決めたので、この 3 つ目の止め方では、上限を超えていない要求の出力が変わる。D5 と A3-5 の「出力が変わらない」に反する
  - 測った例: found39 の 0 行目に `width: 940` を書くと、`[deck-fill-width] width を書かないと、マスをもっと埋めて描ける(文字が約 2.0 倍)` が出る。省けばこの警告は出ない
  - `fillWidth` の配置は原因ツリーの探索を含むので、探索の量(`used`)にも入る。A3-2 は `fillWidth` の配置が `used` に入るかを書いていない。入るなら、警告のためだけの探索で S を超えて簡易の描画に移り、図そのものが変わる
  - PR #562 の `calibrate.ts parity` は結果全体(警告を含む)のハッシュを比べる。この条件を入れると、そこで不一致になる
- 直し: A3-2 を次のどちらかにする。
  - (a) `fillWidth` の配置は全部の量にだけ数え、探索の量には数えない(原因ツリーの探索も `trial` の外として数える)。省くのは簡易の描画に移った後だけにする。全部の量の上限に当たったら、今の A1-4 のとおり断る
  - (b) 残りで省くなら、それを A1-2 の 3 つ目の止め方として D5 の「上限を超えない」の定義に入れ、省いたときは info `layout-budget-reached`(または専用の文)を `warnings` に出す。D5 の境目の試験(W と W − 1)に、この止め方の境目も足す
  - どちらでも、A3-2 と A3-6 の 1 の「省いても図は同じ」「出力を変えない」は「PPTX は同じ、`warnings` は変わる」に直す。A1-7 の、まだ描いていない図の予備に `fillWidth` を入れるかも書く(省けるなら入れない)

### M2(Major): 簡易の描画で幅の探索を 1 回に絞ると、描けていた図が断られる。範囲と内訳も直す

- 根拠:
  - `fillSearch` は、最初の `width: null` が描けない(`!first.ok`。940 に収まらない 1 行のフロー図など。B6)と `wideSearch` に進み、広い幅で描く。A3-2 の「`width: null` の 1 回だけ」では、その図は issues になり、デッキ全体が断られる。今の main と、絞らない簡易の描画では描ける
  - A3-2 は「簡易の描画に移った図と、移った後の図」に掛ける。移った後のデッキの枚には、原因ツリーでない図(pdpc・表・venn など)も入る。D2 は簡易の描画で変えるのを数える帯に限り、表の最後の行で「デッキのループ(`growFigure`、`chooseColumns`、幅の候補) | する」と決めている。A3-2 はこれを変えるのに、A1-3 のように D2 の表を変える、と書いていない
  - 原因ツリーでない図では、絞っても時間はほとんど減らない。測った pdpc の 1 回は 8〜21ms、原因ツリーの 1 回は 0.6〜3 秒
  - 3 回の内訳が違う。`growFigure` が描き直すのは `concentric`・`venn`・`cycle` を含む図だけ(`lib/deck-grow.ts` の `GROWN_PARTS`)で、原因ツリーは描き直さない。測った 3 回は `fillSearch` の null・1056・1168(広い側の 2 回)で、文字を大きくする描き直しは 0 回。`width: 940` の 4 回も、自分の幅の 1 回と `fillWidth` の 3 回で、`fillWidth` は 1 回ではない
  - A3-6 の 2 の推奨「3 回の配置を 1 回にできる」は回数としては合うが、`growFigure` をしないことでは 1 回も減らない
- 直し:
  - A3-2 の絞りは「最初の `width: null` が描けたら、そこで止める(広い側・狭い側を試さない)。描けなければ今の `fillSearch` のまま」にする
  - 絞るのは、数える帯(原因ツリー・whyWhyTree)を含む図だけにする。ほかの図は今のまま描く。`growFigure` は原因ツリーに効かないので、A3-2 から外す(または外す理由を書く)
  - 「A1-3 に足す。D2 の表の『デッキのループ』の行を、この範囲で変える」と書く
  - 「分かったこと」の内訳を「`fillSearch` の 3 回(null と広い側の 2 回)。文字を大きくする描き直しは原因ツリーではしない」「`width` を書くと、自分の幅の 1 回と `fillWidth` の `fillSearch` の 3 回」に直す
  - 受け入れ(A3-5)に、「簡易の描画のデッキで、今の main で描ける図が断られない」ことと、そのための図(940 で描けず広い幅で描ける図を、上限を超えた後の枚に置いたデッキ)を足す

### M3(Major): A3-1 の移す物の一覧が、PR #562 の変更の一部しか挙げていない

- 根拠:
  - PR #562 は基点から 64 ファイル(+2,752 / −340)を変えている。A3-1 が挙げる移す物は、計数器の 3 ファイル・テスト・bench と、衝突した関数への引数の通し直しだけ
  - 衝突しないが、仕組みの中身を持つファイルが一覧にない。簡易の描画と A1-3 の `lib/toc.ts`(`layoutCauseBand` の線の倍率なしの再試行と `base` の扱い、+72 行)と `lib/layout-cause-fit.ts`、数える側の `lib/graph-layout.ts`(`opts.budget?.place`、行の探索を `trial` で包む)・`lib/route-search.ts`(A* の歩数)、合図を通す `lib/spec-edge-core.ts`・`lib/pptx-edge-core.ts`・`lib/pptx-edge.ts`・`lib/pptx-selective-edge.ts`・`lib/legacy-core.ts`、規則 `layout-budget-reached` の `lib/rules.ts`、`schema/config.schema.json`、`test/rule-locations.test.ts`
  - A2 で PR #562 に入れると決めた公開の形が一覧にない。`lib/spec-edge.ts` の `renderDeckSpecEdge`(MCP の `render_deck` が上限を共有する入口。A2-2 の 3)、`EDGE_TIME_LIMIT_MS`・`EDGE_HEAVY_UNITS`・`EdgeWorkReport` の export(A2-4 の 1)、結果の `work`
  - 衝突は 13 ファイル(`git merge-tree` で数えた)。A3-1 の関数の一覧には `lib/layered-route.ts` がない(経路の使い回しと、その数え方がある所。main で 4 コミット変わった)
  - 自動で取り込めるファイルでも、PR #562 が触ったファイルのうち 24 ファイルは main で変わっている(`lib/core.ts` 18 コミット、`lib/legacy-core.ts` 24、`lib/rules.ts` 20、`lib/types/core.ts` 17 など)。衝突しないことは、計数器が今の呼び出しに届くことを意味しない
- 直し: A3-1 を次に直す。
  - 移す物は「PR #562 の基点からの差分の全部(`git diff 88a92b00 c90312c4`)。ただし `bundle-budget.json` と `scripts/check-package-bundles.ts` は除く(A3-3)」とし、ファイルの一覧を付ける
  - 衝突の一覧に `lib/layered-route.ts` を足し、「13 ファイル」に直す
  - A2 の公開の形(`renderDeckSpecEdge`、`work`、3 つの定数の export)を移す物として明記する
  - 計数器が届くことを、型でなくテストで確かめる: edge の各入口で、原因ツリー・状態遷移図・pdpc・`areas` のデッキ・地図のある deck(m3)を描き、`total` が部品の固定の量より大きくなることを確かめる(A2-3 の「`時間 ≤ total / r_min + C`」の試験と兼ねてよい)

### m1(Minor): 列の図の `Promise.all` についての事実が違う

- 根拠: 基点 88a92b00 の `lib/pptx-deck-edge-core.ts` も `Promise.all` で列の図を描き直していた。PR #562 は `Promise.allSettled` で並べて走らせ、`lib/layout-work-budget.ts` の先頭に「a deck with concurrent column plans」と書いている。A3 の表の「PR #562 は順に走らせた」は誤り。なお、この描き直しは `growsText` の図(`concentric`・`venn`・`cycle`)でしか `plan` を呼ばない
- 直し: 表の行を「main も PR #562 も並べて走らせる(PR #562 は `allSettled`)」に直す。A3-2 の「順に走らせる」の理由は、決定性でなく、計数器の図ごとの状態(`beginFigure` の `beforeFigure`・`bands`・`seen`)が並べた図で混ざり、A1-2 の予備が狂うこと、と書く。順にするなら D3 の `allSettled` の段落は要らなくなる、と 1 行足す

### m2(Minor): 状態遷移図のヒントのための 2 回目の配置と、合図を飲み込む `catch`

- 根拠: `lib/states.ts` の `withOuterHint`(ADR 0123 D5)は、交差か重なりのある状態遷移図を、`route: 'outer'` にした形でもう一度配置して、ヒント(`states-outer-hint`)だけを出す。図は変えない。書き手が `route` を書かなくても走るので、`fillWidth` と同じ「所見のためだけの配置」になる。`try { trial = layoutStatesBandAt(...) } catch { return out; }` は例外を全部飲み込み、D1・A1-4 の中断の合図も飲み込む。D1 の `catch` の一覧に無い
- 直し: A3 の表の ADR 0123 の行に、D5 のヒントの配置(状態遷移図 1 つにつき最大 1 回)を足す。この `catch` を D1 の一覧に足し、`LayoutBudgetReached`(`LayoutTooHeavy` を含む)は投げ直す。上限が近いときにヒントの配置を省くかは、M1 で決めた `fillWidth` と同じ扱いにする

### m3(Minor): A1-7 の「図の数」は、`prepareDeck` と `withAreaColumns` の後で数える

- 根拠: 今の main の edge のデッキは、描く前に `prepareDeck`(ADR 0110 D7)を通す。`withMaps`(`lib/deck-sections.ts`)は地図の枚に `figure` を作る(ADR 0098)ので、書かれた spec より描く図が増える。基点の edge のデッキは `prepareDeck` を呼んでいない。A3 の表は `areas` だけを挙げ、地図を挙げていない
- 直し: A3-2 の「領域の図を数える」を「A1-7 の図の数と予備は、`prepareDeck` と `withAreaColumns` の後のデッキで数える(地図の図、領域の図を含む)」にする。表に `prepareDeck` の行を足す。較正の図の一覧(A3-4 の 2)に、地図のあるデッキを足す

### m4(Minor): A3-5 の比べ方では、デッキの道と警告が試されない

- 根拠:
  - A3-5 が挙げる `bench/edge-budget/parity.ts` は、DSL の単体の図を `LayoutWorkBudget(Infinity)` で描いて比べる。edge のデッキ、`fillWidth`、本物の上限(A1-2 の予備が働く)を通らない。それを通るのは `calibrate.ts parity`(デッキを含み、結果全体のハッシュを比べる)
  - 「作り直した PR の上限なしの描画と今の main で同じ」は、計数器なしの道の比べ方。D5 にはもう 1 つ、「同じ PR で、計数器あり(上限に当たらない)と計数器なしが同じ」が要る
  - 「PR #562 の 159 件」は、PR #562 の本文にしかなく、リポジトリのどのファイルからも作れない
- 直し: A3-5 の 1 つ目を次にする。(i) PR の計数器なし = 今の main(`examples/` の golden と `parity.ts --examples`)、(ii) PR の計数器あり(上限に当たらない)= PR の計数器なし(`parity.ts` と `calibrate.ts parity random|examples|heavy|decks`。結果全体のハッシュで、警告を含む)。デッキの集まりに、`width` を書いた図(`fillWidth`)、`areas`、地図、自動の列、状態遷移図を足す。159 件は、作る入力の一覧(jsonl)とコマンドをリポジトリに置き、28fae733 での結果を bench の出力として残す

### m5(Minor): 較正の順と、足す図の置き場

- 根拠: A2-1 の S の条件 2(`S + 2 × 簡易の描画の最大 ≤ 上限`)の「簡易の描画の最大」は、A3-2 の簡易の描画のデッキの絞り(M2)で変わる。A3-4 は、A3-2 を入れてから測る、という順を書いていない。A3-4 の 2 で足す図(`fillWidth` が走るデッキ、`areas` のデッキ、広い側の二分法が走る図)を、どのファイルに置くかも書いていない
- 直し: A3-4 に「1〜5 は A3-2 を実装した後の版で測る」と、「足す図は `bench/edge-budget/` の jsonl に名前を付けて置く」を足す

### nit 1: 数の食い違い

- 根拠: `git rev-list --count c90312c4..fde25a1b` は 605(マージを除くと 419、first-parent で 88)。A3 は「565 コミット遅れ」。衝突は 13 ファイル(A3 は 12)
- 直し: 数え方(どのコマンドか)と一緒に直す

### nit 2: `width: 940` の図の `fillWidth` は 1 回減らせる

- 根拠: `fillWidthNote` には、自分の幅が既定の幅と同じときに最初の描画を使い回す `sameAsDefault` がある。Node の `.ts` の図(`fillWidthWarning`)は使うが、edge のデッキは渡さない。測った例では、`width: 940` の図の `fillWidth` の最初の 1 回(null)は、自分の幅の描画と同じ 940×3136 だった
- 直し: 作り直しとは別に、spec の `width` が 940 のときに `sameAsDefault` を渡せるか(所見まで同じか)を確かめる、と書く。同じなら出力を変えずに、その図の配置が 4 回から 3 回になる

### nit 3: これからの入口

- 根拠: ADR 0122 は、MCP の道具から Slides に書き出すことを S2 の後で決めるとしている。そうした入口が足されると、計数器の無い edge の道になりうる
- 直し: A3-1 に「edge の入口を足すときは、計数器を通す。`package.json` の `*/edge` の export の一覧を試験で固定し、増えたら落ちるようにする」と 1 行足す

## 判定

A3 の方向と、測った回数・main に入ったコミットの事実はおおむね正しい。ただし、`fillWidth` を省くと上限を超えない要求の結果が変わる(M1)。簡易の描画のデッキで幅の探索を絞ると、今は描ける図が断られうる(M2)。移す物の一覧が足りず、A2 の公開の形が抜けている(M3)。

converged: no (Blocker 0 / Major 3 / Minor 5 / nit 3)
