# ADR 0090 レビュー r1 — ガントの予定と実績の 2 段

対象: `docs/adr/0090-gantt-plan-actual.md`(ブランチ `docs/adr-0090-gantt-plan-actual`、c7f57cbc。基点 `origin/main` b82e557b)
比較先: `origin/main` b82e557b、PR #374(`origin/feat/gantt-plan-actual` d61f3fc0。#374 自身のコミットは 8579a3b6・c0e44712・d61f3fc0)、ADR 0080・0054・0022、旧 ADR 0068 の D4b(`origin/docs/adr-0068-xlsx-export~2`)

## 結論

**このままではマージしない。直すのは Blocker 1 つと Major 3 つで、どれも文面の直しで済む。** 入力・検査・軸・SVG の描き方は、旧 0068 D4b と #374 の実装に合っていて、内部の矛盾もない。オーナーの決定(Accepted、遅れを自動で色にしない、#372 の `ganttTable` と `BAND_HANDLERS` を前提にしない)も守っている。

ただし、PowerPoint の今の動きの説明(:33-35、D6、D10)が事実と違う。main のガントは PowerPoint で**絵ではなく、SVG から変換した編集できる図形**になり、ADR 0054 の部品ごとのグループにまとまる。D6 の「PowerPoint のための変更は無い」という結論はたぶんそのまま成り立つ。しかし D10 のテストは、その誤った前提(絵になる)を確かめる形で書かれている。ほかに、大きさの予算(D9)が全部入りの入口を数えていないこと、凡例の文字を `texts` から分ける理由が main では成り立たないこと、#374 の直しの表に漏れがあること、を直す。

- 番号: `0090` は main で使われていない(main の ADR は 0089 まで)。0090 を名乗る PR もこの #534 だけ。
- 公開リポジトリとしての文面: ADR の例(:53-59)も、#374 の `examples/gantt-actual.ts` の題(「在庫管理アプリ 開発計画(予実)」「出典: プロジェクト計画(例)」)も汎用の作り話で、問題はない。

---

## Blocker

### B1. PowerPoint のガントは「絵」ではない。SVG から変換した図形で、部品ごとにグループになる — :33-35, :112-116(D6), :144(D10)

ADR は「`gantt` は `'image'`。帯の `emit` の SVG を絵として貼る」(:33)、「つまり今のガントは、PowerPoint でも **SVG と同じ絵**」(:35)、「実績のバー、進行中の薄い端、凡例は SVG に描かれるので、絵の中にそのまま入る」(:114)と書いている。main のコードは違う。

- `'image'` の帯は `drawBandFallback(band, ctx, index, …, svgShapesXml)` を通る(lib/pptx/bands.ts:35)。この関数は**まず `svgShapesXml` で SVG を図形に変換し**、読めなかったときだけ絵を貼る(lib/pptx/band-fallback.ts:17-35。コメントは「Use editable shapes when the supplied converter can read the SVG」)。
- 選択の入口も同じ作り。`opts.svgShapes` を渡せば変換し、`fallbacks` に載せて `strict` でエラーにするのは、**絵になったときだけ**(lib/pptx/selective.ts:47-50 の `onPicture`)。:34 の「adapter の無い帯は絵になり、`fallbacks` に載る」は、`svgShapes` を渡さないときにしか成り立たない。
- ガントは変換される帯の 1 つとして ADR 0054 に書かれている(0054:26「SVG から変換する帯(…ガント…、`lib/pptx/svg-shapes.ts`)」)。グループはテストで固定されている(test/pptx-groups.test.ts:146 `['gantt', ['task: ', 'axis']]`)。
- #374 の SVG で使う属性(`fill-opacity`、`Q` を含む `path`、`stroke-width="1.5"`)は、どれも `svgShapesXml` が読む(lib/pptx/svg-shapes.ts:25 の `KNOWN`、lib/pptx/svg-path.ts:55)。したがって予実のガントも、**図形に変換される見込みが高い**。

その結果、次のことが ADR から抜けている。
1. D10 の「予実のガントが絵として書き出され(`fallbacks` か `'image'`)」(:144)は、全部入りの入口では成り立たない(`pictures: 0` になる)。このとおりにテストを書くと、テストが落ちるか、間違ったことを確かめるテストになる。
2. ADR 0054 のグループ: 予定のバー・実績のバー・タスク名が同じ `part` のグループに入ること、凡例が `legend` のグループになること。0054 の置き場所の規則(動かすと他の図形を追い越すときはグループにしない。0054 の「実装の結果」の節)で、今日の線と交わる進行中の実績がグループから外れないかも確かめる必要がある。
3. 新しい例を足すと PPTX の golden(`examples/out/pptx-golden.json`。例の名前ごと)が変わる。AGENTS.md の手順では、`pptx-golden.yml` を手で回して取り込む。

**直し**:
- :33-35 を次の趣旨に書き直す。「`gantt` は `'image'`(lib/pptx/bands.ts:28)。`'image'` の帯と adapter の無い帯は、`svgShapesXml` で SVG を編集できる図形に変換する。変換できないときだけ絵を貼る(lib/pptx/band-fallback.ts:17-35、selective.ts:47-50)。ガントは変換され、ADR 0054 の部品(`task:`・`axis`)ごとにグループになる(test/pptx-groups.test.ts:146)」。
- D6 の結論は「SVG からの変換(読めなければ絵)という、帯の種類によらない今の経路に乗せる。PowerPoint のための変更は無い」と言い直す。この経路は `BAND_HANDLERS` が消えても(0080 D13 S3)、selective.ts:47 の既定として残るので、オーナーの「`BAND_HANDLERS` を前提にしない」とも合う。
- D10 の PowerPoint の項を、次の 2 つの確かめに替える。(a) 全部入りの入口で予実のガントの `pictures` が 0(変換される)。test/pptx-groups.test.ts の表に `['gantt'(actual: true), ['task: ', 'axis', 'legend']]` を足し、タスクのグループに実績の図形が入ることを確かめる。(b) 選択の入口で `svgShapes` を渡さないときは、絵になり `fallbacks` に載る。
- D8 または D10 に「`pptx-golden.yml` を回し、`gantt-actual` の項目を取り込む」を足す。

---

## Major

### M1. 大きさの予算(D9)が、全部入りの入口を数えていない — :129-133, :37

D9 は、大きくなる束を「`Gantt` の帯の入口と spec の部品 `gantt`」(:131)の 2 つだけとしている。しかし、ガントのコード(lib/gantt.ts・lib/emit-gantt.ts・lib/spec-parts/gantt.ts)は、全部入りの入口の束にも入る。
- scripts/check-package-bundles.ts の `browserDrawCases`: `./browser`(:285、1148000 / 1448000)、`./spec`(:291)、`./spec/edge`(:297)、`./pptx/edge`(:308)、`./pptx/deck/edge`(:320)。
- bundle-budget.json の `./browser`(1132544。scripts/bundle-size.ts:7 が読む)。

`Gantt` の帯の入口には、ほとんど余白がない(上限 52800 に対し、測った値 52762。check-package-bundles.ts:884 のコメント)。#374 の追加は lib/gantt.ts に約 100 行あるので、上限を超えるのは確実である。全部入りの入口がどれだけ余白を持つかは、まだ測っていない。0080 D12 は「上げるには決める人の承認」なので、実装の PR で予算を 1 つずつ超えてから聞き直すと、承認を何度も取ることになる。

**直し**: D9 に、確かめる予算の一覧を書く(`Gantt`・spec の `gantt`・上の 5 つの全部入りの入口・bundle-budget.json の `./browser`)。「実装の PR で全部を測り、超えたものだけを 1 つの表にまとめてオーナーに聞く」と書く。:37 の「確かめたこと」にも、全部入りの入口の行を足す。

### M2. 凡例の文字を `texts` に入れない理由が main では成り立たず、そのせいで `textSizes` の対応も抜けている — :103

:103 は、凡例の文字を `texts` に入れない理由を「`texts` を読む所(文字の重なりの検査、今後の PowerPoint の adapter)が、タスク名の列の文字を行の名前とみなすため」としている。
- 文字の重なりの検査(`ganttProblems`)が読むのは `labelBoxes` で、`texts` は読まない(lib/verify-gantt.ts:14-20)。:103 自身も、凡例の箱は `labelBoxes` に入れると書いている。
- 行の名前とみなす読み手(`isRowLabel`)は #372 の lib/pptx/frame-tables.ts にしかない。オーナーは #372 を前提にしないと決めている。つまり main には、理由に当たる読み手が 1 つも無い。
- 一方、`texts` の外に置くと、`texts` を読む hook から凡例が漏れる。帯の定義の `textSizes: texts`(lib/bands/gantt.ts:18、lib/band-text-sizes.ts:11)は `laid.texts` しか見ない。そのため、凡例の文字は文字の大きさの下限の検査(`canvas` の `slide-min-text`)と、fit の計算(lib/fit.ts:29-31)に入らない。今は凡例も `roles.note` で、ほかの文字と同じ大きさなので結果は変わらない。それでも、これは仕様の抜けである。

**直し**(どちらか):
- (a、推奨)凡例の文字を `texts` に入れ、`part: LEGEND` で区別する。`legend` には `swatches` と `part` だけを持たせる。今後の adapter は `part` で除けばよい。
- (b)分けたままにする。その場合は、理由を「今後の PowerPoint の adapter のため」だけに直し、`textSizes` を `[...texts, ...legend.texts]` にすることを D4 に書く。テスト(D10)に「凡例の文字が `textSizes` に入る」を足す。

### M3. 「PR #374 の直し」の表に漏れがある — :160-173

表の各行は合っている(#374 の基点は `feat/pptx-native-rating-tables`、移った先のファイル、`MS_DAY` と `calendar-axis.ts` の import、test/pptx.test.ts の `ganttTable` のテストの hunk)。#374 自身のコミットは 3 つで、触ったファイルは表の行と一致する。ただし、main の側で変わった次の点が表に無い。
1. **emit のバーの座標**: main の `renderGantt` は、バーの座標を `ganttBarGeometry(r)` で出している(lib/emit-gantt.ts:28)。同じ関数を `locations.itemRect` が使っている(lib/bands/gantt.ts:29-31。位置の地図、ADR 0072)。#374 の予定のバー(emit-figures.ts 側)は、`snap4` を直接書いている。移すときは、予定のバーも `ganttBarGeometry` で描く。そうしないと、位置の地図の矩形と描いた矩形が食い違いうる。
2. **PowerPoint のグループと golden**: B1 のとおり(test/pptx-groups.test.ts、`pptx-golden.yml`)。
3. **予算**: 「大きさの予算 | 無し」の行は、M1 の一覧を指すようにする。
4. **利用者向けの skill**: `skills/svg-diagram/references/auto-layout.md:17` のガントの行に `actual` を足す(README と同じ扱い)。
5. **ADR の「実装」の行**: :7 は「実装: PR #374」のままだが、:162 では #374 を閉じて新しい PR を出すと決めている。新しい PR が出たら :7 を直すことを、表か状態の行に書く。

**直し**: 上の 1〜5 を表に足す。

---

## Minor

- m1 :28 「`ROW_H0 = 32`、`BAR_H0 = 18`(:11)」→ lib/gantt.ts:12(:11 は `import {must}`)。
- m2 :27 「:84-115」→ 検査は :88-114(:84 は `layoutGantt` の宣言)。:82 「lib/gantt.ts:115」→ :114。
- m3 :101 「`locations.itemRect` がタスクの番号で `bars` を引く」→ `itemRect` は、矩形の一致で `bars` を探している(lib/bands/gantt.ts:30。コメントも「anchor index need not be the bar index」)。番号で引くのは、`deps` の `from` / `to` と `ganttProblems`(lib/verify-gantt.ts:10-11)。理由を「依存の矢印(`deps`)と矢印の検査がタスクの番号で `bars` を引き、`itemRect` は予定のバーの矩形を探すため」に直す。
- m4 :158 「検査の 4 種」→ D2(:69-73)は 5 種(型の守りを含む)。#374 も 5 種とも実装している。「D2 の検査」と書けば足りる。
- m5 :47 「日付は予定と同じく `spanOf` で解釈する」と書くと、進行中(`end` も `days` も無い)の実績でも、`spanOf` が「needs end or days」で止まるように読める。「終わりのある実績だけを `spanOf` で解釈する。進行中は `start` だけを日付として読み、`[start, today + 1)` とする」と書き分ける(#374 はそう実装している)。
- m6 :75 DSL は、`actual` を止めるだけでなく、バンドに**写す**必要がある。lib/dsl/gantt.ts:19 は、オプションを項目ごとに写している。足し忘れると、`actual: true` が黙って落ち、どのタスクも「`actual: true` を付ける」という誤りになる。「`band` に写す」を一言足す。
- m7 :97 ADR 0054 D1 は「凡例は、凡例の中に項目」とし、`LEGEND` のコメントも「its entries are parts inside it: partStep('entry', …)」(lib/parts.ts:22)としている。凡例の「予定」「実績」をそれぞれ `legend/entry:0|予定` のような項目の部品にするか、2 つしかないので入れ子にしないかを決めて書く。入れ子にしないなら、その理由を書く。
- m8 :81-82 進行中の実績があり、`to` を今日より前に書いたとき、先に「実績が軸の外」の誤りが出る(#374 の検査の順)。この場合の本当の原因は `today` で、「今日が軸の外」の文(直し方つき、lib/gantt.ts:114)のほうが役に立つ。進行中の実績が軸の右にはみ出す場合は、今日の誤りを先に出すか、実績の誤りの文に `today` を言わせる。
- m9 :110 D5 `connect()` の障害物は、帯の `anchors` だけである(lib/verify-rects.ts:16 `figureRects = anchorRects`)。そのため、下から予定のバーへ `connect()` すると、自分の実績のバーを横切っても検査に出ない。今の 1 段のガントで id の無いバーが障害物にならないのと同じ限界として、D5 に一言書く。
- m10 :99 矢印の経路について「予定と実績の両方のバーをよける」としか書いていない。#374 で足した規則(後ろに延びた自分の実績を右へよけて出る、先頭の行へは左へよけて入る、押し出したときだけ図の内側に収める。c0e44712・d61f3fc0)を、1〜2 行で D4 に書く。作り直す PR が、この規則を落とさないようにするため。
