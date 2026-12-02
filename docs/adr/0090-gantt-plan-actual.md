# ADR 0090: ガントに予定と実績の 2 段を描く(`gantt({actual: true})`)。新しい帯にせず、既存の `gantt` の入力に足す

- 状態: 承認(Accepted。2026-12-01 オーナー: ADR 0068 の D4b をこの ADR に切り出して先に決める。遅れの自動の色付けはしない。同日、Opus のレビュー 1 回(B1・M1〜M3 と Minor)を反映)
- 日付: 2026-12-01
- 基点: `origin/main`(b82e557b。ADR 0089 まで)
- 関連: ADR 0068(Excel への書き出し。PR #373、提案。予実のガントの Excel のシートは 0068 の D4 の側に残す)、ADR 0080(`BandDef`、出力形式の adapter、大きさの予算)、ADR 0054(部品の名前と PowerPoint のグループ)、ADR 0027(PowerPoint への書き出し)、ADR 0022(今日の線)、ADR 0007(結果が入力だけで決まること)、ADR 0071(JSON Schema)
- 実装: PR #536(#374 を置き換える。元は 2026-11-20 に 0068 D4b に沿って作ったもの。この ADR に合わせる直しが要る。「PR #374 の直し」の節)
- 範囲外: Excel の書き出し(ADR 0068)、PowerPoint の予実のガントをネイティブの表にすること(下の D6)、遅れの自動の色付け(D7)
- 例のデータはすべてこの ADR のための作り話(「要件定義」「画面設計」「結合テスト」など、汎用の文言)

## 背景

予定と実績を 2 行で並べるガントを作りたい、という要望が届いた(利用者、2026-11-20)。利用者は、新しい帯は作らず `gantt` に入力を足すことを決めた。この設計は、最初は ADR 0068(Excel への書き出し)の D4b として書かれ、PR #374 がそれに沿って SVG と PowerPoint の部分を実装した。

ただし 0068 は Excel の部分にオーナーの判断が残っていて、Accepted にできない。#374 は Excel を使っていないのに、その未決に止められていた。2026-12-01、オーナーは次のことを決めた。

- D4b を 0068 から切り出し、この ADR で先に決める。0068 の Excel の作業は、オーナーが始めるまで止めておく。
- 遅れ(実績の終わりが予定の終わりより後)を自動で色にすることは、しない(0068 の未決 5 の既定のまま)。

この ADR は 0068 を読まなくても分かるように、D4b のうち SVG・PowerPoint・入力・検査の部分を、今の `main` に合わせて書き直したものである。予実のガントを Excel にしたときのシートの形は、0068 に残す。

## コードで確かめたこと(`origin/main` b82e557b)

- ガントの帯の定義は `lib/bands/gantt.ts` の `BandDef`。`measure` は `ganttTexts`、`layout` は `layoutGantt`(どちらも lib/gantt.ts)、`emit` は `renderGantt`(lib/emit-gantt.ts:12)、`verify.check` は `ganttProblems`(lib/verify-gantt.ts)、`locations.itemRect` は `bars` を引く。`today: 'auto'` は帯の定義の `withToday` と、`fillAutoToday`(lib/today-auto.ts:12。呼び出しは lib/dsl/diagram.ts:117)で日付になる。
- lib/gantt.ts:
  - `spanOf`(:32)は export された純粋な関数。`axisOf`(:50)は export されていない。`extendToToday`(:54-58)は、`from` / `to` で決めていない側だけを `today` まで広げる。
  - **入力の検査は `layoutGantt` の中に直接書かれている**(:88-114。タスクが無い、名前が無い、`progress` の範囲、id の重複、`after` の未知の id・自分自身・循環、軸の外のタスク、軸の外の `today`)。
  - 行の高さは `ROW_H0 = 32`、バーの高さは `BAR_H0 = 18`(:12)。行の位置は `top + i*ROW_H` で、全部の行が同じ高さ。
  - 目盛りを週から月に切り替える日数は `SHORT_AXIS = 140`(:63)。
- DSL は lib/dsl/gantt.ts(lib/dsl/timeline-gantt.ts は再 export だけ)。型は lib/types/timeline.ts(`GanttTask`、`GanttOpts`、`GanttBand`、`LaidOutGantt`。`extendToToday` は :89)。
- JSON の spec の部品は lib/spec-parts/gantt.ts の `defineGanttPart`(選択の入口は lib/spec-parts/selective/gantt.ts)。`check`(:31-46)が、予定の日付の書式、`end` と `days`、終わりが始まりより前、期間が 3 年(1100 日)を超えることを独自に検査している。`schema/*.schema.json` は `pnpm schema` で作る(ADR 0071)。
- PowerPoint:
  - 全部入りの表 `BAND_HANDLERS`(lib/pptx/bands.ts:23)で、`gantt` は `'image'`(:28)。`'image'` の帯は `drawBandFallback`(lib/pptx/band-fallback.ts:17-35)を通り、**まず `svgShapesXml` で帯の `emit` の SVG を編集できる図形に変換する**。変換できないときだけ、絵(SVG と PNG)を貼る。
  - 選択の入口(`svg-diagram/pptx`、lib/pptx/selective.ts)にも `pptx/bands/gantt` の adapter は無い。adapter の無い帯は同じ経路を通る。`svgShapes` を渡せば図形に変換し、絵になったときだけ `fallbacks` に載る(`strict` ならエラー。:43-50)。
  - つまり今のガントは、PowerPoint では **SVG から変換した図形**で、ADR 0054 の部品(`task:`・`axis`)ごとにグループになる(ADR 0054、test/pptx-groups.test.ts:146)。(書いた時点の記録。その後 #372 が main に入り、予実でないガントはネイティブの表の枠になった。予実のガントの扱いは下の D6 の最後の項。)ADR 0080 D13 S3 で、全帯の表 `BAND_HANDLERS` は帯ごとの adapter にまとめて消す予定だが、adapter の無い帯を変換する既定(selective.ts:47)は残る。
- 部品の名前(ADR 0054)の `LEGEND`(lib/parts.ts:23。項目は中の `entry:` の部品、:22 のコメント)と `GANTT_AXIS`(:29)がある。
- 帯の文字の大きさ(`textSizes`)は `laid.texts` だけを読む(lib/bands/gantt.ts:18、lib/band-text-sizes.ts:11)。文字の重なりとはみ出しの検査(`ganttProblems`)は `labelBoxes` を読む(lib/verify-gantt.ts:14-20)。
- SVG のバーの座標は `ganttBarGeometry`(lib/emit-gantt.ts:8、使う所は :28)で出し、`locations.itemRect` も同じ関数で矩形を返す(lib/bands/gantt.ts:29-31)。
- 大きさの予算: `Gantt` の帯の入口(scripts/check-package-bundles.ts:883-884。esbuild 52800 / Vite 70208。測った値 52762 で、余白は 38 バイト)と、spec の部品 `gantt`(:156。68608 / 89792)。ガントのコードは全部入りの入口(同じファイルの `./browser`・`./spec`・`./spec/edge`・`./pptx/edge`・`./pptx/deck/edge`、:281-320 あたり)と bundle-budget.json の `./browser` にも入る。上げるにはオーナーの承認が要る(ADR 0080 D12)。

## 決定

### D1: 入力 — バンドに `actual: true`、タスクに `actual: {start, end? | days?}`

- `GanttOpts` に `actual?: boolean` を足す。`true` のとき、**どのタスクの行も**予定と実績の 2 段で描く。
  - 2 段にするかどうかをタスクのデータから自動で決めないのは、全部のタスクが未着手(実績が無い)のときにも 2 段の形を保つため。行の高さも全部のタスクで揃う。
  - バンドの `actual` は真偽、タスクの `actual` は日付の組で、同じ名前で意味が違う。JSON の schema の説明にそれぞれを書く。
- `GanttTask` に `actual?: {start: string; end?: string; days?: number}` を足す。
  - 終わりのある実績(`end` か `days`)と、マイルストーンの実績は、予定と同じく `spanOf` で解釈する(書式、`end` と `days` のどちらか一方、`days >= 1`、`end` は最終日を含む)。誤りのメッセージは欄の名前を言う(`"設計" actual.start` など)。`spanOf` に欄の名前の前置き(`actual.`)を渡せるようにする。
  - 進行中の実績(下)は `start` だけを日付として読み、期間を `[start, today + 1)` とする。
  - マイルストーンの実績は `{start}` だけを書く(`end`・`days` は誤り)。実績のマイルストーンは、その 1 日で済んだものとする(進行中にはならない)。
  - マイルストーンでないタスクで、`end` も `days` も無い実績を**進行中**とし、実績のバーを `today` の日まで伸ばす。
- 例:

  ```ts
  gantt([
    {section: '設計'},
    {id: 'req', label: '要件定義', start: '2026-10-05', end: '2026-10-16', actual: {start: '2026-10-05', end: '2026-10-20'}},
    {id: 'ui', label: '画面設計', start: '2026-10-19', end: '2026-10-30', after: 'req', actual: {start: '2026-10-21'}}, // 進行中
    {label: '結合テスト', start: '2026-11-02', days: 10, after: 'ui'},                                                 // 未着手
    {label: 'リリース', start: '2026-11-16', milestone: true},
  ], {today: '2026-10-28', actual: true})
  ```

### D2: 検査とモデルは `ganttModel` にまとめる(レイアウトから切り出す)

- lib/gantt.ts に、純粋な関数 `ganttModel(band): GanttModel` を作って export する。今 `layoutGantt` の中にある入力の検査(上の「確かめたこと」)と、予実の検査、期間(`spanOf`)、軸(`axisOf`)を、この関数に移す。`layoutGantt` と `ganttTexts` はこのモデルを読む。
  - 検査の関数を別に(`checkGanttInput` のような名前で)切り出すことはしない。検査はモデルを作る途中で行い、誤りのある入力からはモデルができない。ADR 0068 の D1 で `checkGanttInput` と書いていた部分は、この `ganttModel` を指す。
  - 形: `{tasks, spans: Map<GanttTask, [number, number]>, actuals: Map<GanttTask, {span: [number, number]; open: boolean}>, from, to, today?}`。日は UTC の通し番号、区間は `[開始, 終了)`。進行中の実績は `[開始, today + 1)` で `open: true`。
  - Excel の書き出し(ADR 0068)は、このモデルを読む。休日(0068 の D4a)は、SVG のガントの束に入れないため、このモデルには足さず、Excel の側の別の関数でモデルから計算する。
- 足す検査(どれも誤り。黙って捨てない):
  - バンドの `actual` が `true` でないのに、タスクに `actual` がある(「ガントに `actual: true` を付ける」と言う)。
  - バンドの `actual` が `true` のときの `progress`。実績のバーで進み具合は見えるので、同じことを 2 通りに描かない。
  - 進行中のタスクがあるのに `today` が無い。
  - `today` があるとき、実績の始まり、または実績の最終日(`end`、`days` から出した日、マイルストーンの日)が `today` より後(まだ来ていない日の実績)。終わりの見込みを書きたいときは、終わりを書かずに進行中にする。`today` が無いときは、この検査をしない。
  - 実績の型が `{start, …}` の形でない(JSON から来たデータの守り)。
- JSON の spec の検査(lib/spec-parts/gantt.ts の `check`)にも、同じ誤りを `path` つきで足す。予定の日付と同じく、実績の日付の書式、`end` と `days`、終わりが始まりより前を検査し、3 年の上限の計算に実績の日付も含める。
- DSL(lib/dsl/gantt.ts)は、バンドの `actual` が真偽でないときに止め、真偽なら帯のデータに**写す**(:19 はオプションを項目ごとに写しているので、書き忘れると `actual: true` が黙って落ちる)。

### D3: 軸 — 決めていない側を実績まで広げる。`extendToToday` はその後

- `axisOf` は、`from` / `to` で決めていない側について、予定と実績の両方の期間(進行中は `today + 1` まで)を含むように広げる。
- そのあとで `extendToToday` を今のとおりに効かせる(決めていない側だけを `today` まで広げる)。
- `from` / `to` で決めた軸の外に実績がかかるときは、予定のバーと同じく誤りにする(「実績 (…) が軸 (from / to) の外」)。
- `today` が軸の外にあるときの誤り(lib/gantt.ts:114)は変えない。進行中の実績があり、`to` を今日より前に書いたときは、本当の原因は `today` なので、**`today` の誤りを実績の誤りより先に**出す(直し方つきの文が出るように)。進行中の実績がある図は、実績が `today` を含むので、`from` / `to` を書かなければこの誤りにならない。
- 軸の目盛りの文字(`ganttTexts` が計測する文字)は、広がった軸から出す。そのため `ganttTexts` も軸を `ganttModel` から取る。

### D4: SVG の描き方

- **行の高さ**: 2 段のガントでは、タスクの行を 1 段のときより高くする(14px の基準で 32px → 44px。`geom` を掛ける)。行の上の段に予定のバー、下の段に実績のバーを置く(それぞれ高さ 14px 程度)。タスク名は行の上下の真ん中に 1 つだけ書く。セクションの行の高さは変えない。
  - マイルストーンの菱形の大きさはバーの高さから決まるので、2 段のときは小さくなる。各段に収めるため、これでよいとする。
  - 行の高さが行ごとに違うので、`layoutGantt` は行の位置を `top + i*ROW_H` ではなく、上からの積み上げで出す。セクションの帯、図の高さ、依存の矢印の経路(行と行の境の線)もこの位置を使う。
- **バー**: 予定のバーは、タスクの色(`tone`)の薄い塗りと、同じ色の細い枠。実績のバーは、タスクの色で塗りつぶす。
- **進行中の実績**: バーを `today` の線(その日の真ん中に引かれる)で止める。右の端は角を丸めず、最後の一部を薄くして、まだ続くことを示す。
  - モデル(と Excel)は `today` の日を丸ごと含める。SVG で今日の真ん中で止めるのは、今日の線とバーの端を揃えるためで、この違いは意図したものとする。
- **マイルストーン**: 予定は枠だけの ◇、実績は塗った ◆。
- **凡例**(`actual: true` のときだけ。1 段のガントの高さは変わらない): 図の下(最後の行の下)に高さ 24px 程度の凡例の帯を足し、左の端に「予定」の薄いバーと「実績」の塗ったバーを、それぞれの語と並べる。
  - 見出しの行に置かないのは、目盛りの日付と `today` の文字が見出しの行の上下をほぼ使い切り、どちらも自分の x を中心に置かれてタスク名の列の上にもはみ出すため。図の下なら何ともぶつからず、タスク名の列の幅も変わらない。
  - 図の高さは凡例の帯の分だけ増える。`plot.y2`(バーの領域の下の端)は変えない。
  - 凡例の部品(ADR 0054 D1)は `LEGEND`(lib/parts.ts:23)のグループで、その中に「予定」「実績」の項目を `entry:` の部品として置く(radar・harvey の凡例と同じ形)。
  - `ganttTexts` に「予定」「実績」を足す。
- **依存の矢印**(`after`)は、予定のバーどうしを結ぶ。経路は、予定と実績の両方のバーをよける。`connect()` の端点になる `id` も予定のバー。
  - 矢印が出るタスクの実績が予定より後ろに延びているときは、その実績を右によけて出る。先頭の行へ入る矢印は、左によけて入る。よけるために押し出したときだけ、図の内側に収める(#374 で足した規則。作り直すときに落とさない)。
- **レイアウトの結果**(`LaidOutGantt`)に足すもの:
  - `bars` の要素に `plan?: true`(予実のガントの予定のバー)。`bars` はタスクと 1 対 1 のまま(依存の矢印 `deps` と矢印の検査がタスクの番号で `bars` を引き、`locations.itemRect` は予定のバーの矩形を探すため)。予定のバーも、今のバーと同じく `ganttBarGeometry` で描く(位置の地図の矩形と描いた矩形を一致させるため)。
  - `actuals: (Rect & {task: number; tone: 'accent' | 'danger' | 'muted'; milestone?: true; open?: true; part?: string})[]`。`task` は `bars` の番号。実績の無いタスクには要素が無いので、タスクと 1 対 1 ではない。部品の名前は、予定のバーと同じタスクの名前。1 段のガントでは空の配列。
  - `legend?: {swatches: (Rect & {kind: 'plan' | 'actual'; part: string})[]; part: string}`(見本の色の矩形だけ)。凡例の「予定」「実績」の文字は、ほかの文字と同じく `texts` に入れ、`part` で凡例の項目と分かるようにする。こうすると、文字の大きさの検査と fit(`textSizes`)に凡例の文字も入る。文字の箱は `labelBoxes` に入れ、重なりとはみ出しの検査の対象にする。今後 PowerPoint の adapter が `texts` を行の名前として読むときは、`part` で凡例を除く。
  - 行の位置の配列(0068 D4b の `rows: {y, h}[]`)は**足さない**。#372 の表の枠(`ganttPptx`)は予実のガントを扱わないので、要らない(D6)。
- **検査**(`ganttProblems`、lib/verify-gantt.ts): 依存の矢印が、実績のバー(自分のタスクの実績を含む)を通るときも問題にする。矢印は予定どうしを結ぶので、実績を通る理由が無い。
- `dim`(spotlight。`selfDimming`)のときは、凡例も含めて今の描き方と同じく弱める。

### D5: 位置(`locations`)と `connect()`

- `connect()` の端点、`g.anchors.<id>`、`locations` の項目は、今のとおり予定のバー(`bars`)から作る。実績のバーには別の項目を作らない。
- `connect()` の線の障害物は帯の `anchors` だけ(lib/verify-rects.ts:16)なので、`connect()` の線が実績のバーを横切っても検査には出ない。今の 1 段のガントで id の無いバーが障害物にならないのと同じ限界として、受け入れる。

### D6: PowerPoint は今と同じく、SVG からの変換(読めなければ絵)で書き出す

- main の PowerPoint は、ガントを帯の `emit` の SVG から `svgShapesXml` で図形に変換し、変換できないときだけ絵を貼る(帯の種類によらない既定の経路。全部入りの `BAND_HANDLERS` の `'image'` も、選択の入口の adapter の無い帯も、これを通る)。予実のガントも**同じ経路**で書き出す。実績のバー、進行中の薄い端(`fill-opacity`)、凡例は SVG に描かれ、どれも `svgShapesXml` が読む属性なので、図形になる見込み。PowerPoint のための変更は無い。
- #372(ネイティブの表)が main に入った後の扱い: `ganttPptx`(lib/pptx/gantt-band.ts)の表の枠は行の高さが全部同じで凡例の帯も持たないため、予実のガント(`legend` がある)では adapter が `undefined` を返し、ほかの adapter の無い帯と同じく SVG からの図形変換の経路で書き出す(上のとおり)。予実でないガントは今までどおり表の枠。表の枠を予実に広げるのは別の作業。
- ADR 0054 のグループ: 予定のバー・実績のバー・タスク名は同じタスクの部品(`task:`)のグループに、凡例は `legend` のグループ(中に `entry:`)になる。0054 の置き場所の規則で、今日の線と交わる進行中の実績がタスクのグループから外れないかを、実装の PR で確かめる。
- 新しい例(`examples/gantt-actual.ts`)で PPTX の golden(`examples/out/pptx-golden.json`)が変わるので、`pptx-golden.yml` を回して取り込む(AGENTS.md)。
- 予実のガントは、#372 の表の枠(`ganttPptx`)に乗せない。ADR 0080 D13 S3 で消える `BAND_HANDLERS` も前提にしない。
- ガントの PowerPoint をネイティブにする作業(#372 で入った `ganttPptx` の表の枠を予実のガントまで広げる)は、この ADR の外とする。その adapter は、予実のガントの行の高さ(D4)、`actuals`、`legend` を扱う必要がある。そのとき必要なら、`LaidOutGantt` に行の位置を足す。

### D7: 遅れは自動で色にしない

実績の終わりが予定の終わりより後、または進行中で `today` が予定の終わりを過ぎたタスクを、自動で `danger` などの色にすることは**しない**(オーナー、2026-12-01)。色はタスクの `tone` だけで決まり、予定と実績で同じ色を使う。遅れを目立たせたいときは、書く人がそのタスクに `tone: 'danger'` を付ける。

### D8: JSON の spec、schema、説明、例

- lib/spec-parts/gantt.ts の部品の `schema` に、バンドの `actual`(真偽)とタスクの `actual`(`start` が必須、`end`・`days` は任意)を足し、`description` に予実のガントの説明を足す。`pnpm schema` で `schema/*.schema.json` を作り直す。
- `check` は D2 のとおり。
- README のガントの節と部品の表に、`actual` を足す。
- `examples/gantt-actual.ts` に予実のガントの例を 1 つ足す(済んだタスク、進行中のタスク、未着手のタスク、実績のあるマイルストーン、依存の矢印を含める)。golden は `scripts/golden-docker.sh --write` で作る。

### D9: 大きさの予算

- 予実の描き方は lib/gantt.ts・lib/emit-gantt.ts・lib/spec-parts/gantt.ts に入るので、ガントを含む束がどれも大きくなる。新しい入口や依存は足さない。
- 確かめる予算(scripts/check-package-bundles.ts と bundle-budget.json):
  - `Gantt` の帯の入口(余白が 38 バイトしか無いので、必ず超える)
  - spec の部品 `gantt`
  - 全部入りの入口 `./browser`・`./spec`・`./spec/edge`・`./pptx/edge`・`./pptx/deck/edge`
  - bundle-budget.json の `./browser`
- 実装の PR で**全部を測り**、超えたものを 1 つの表(入口、今の上限、測った値、新しい上限)にまとめて、**1 回でオーナーの承認を取る**(上げるには承認が要る。ADR 0080 D12)。
- ガントを使わない入口(箱・行など)の束は変わらないこと(`gantt.js`・`emit-gantt.js` が入らないこと)を、今の除外の検査(scripts/check-package-bundles.ts)で確かめる。

### D10: 確かめ方

- 単体のテスト(test/gantt.test.ts、test/spec.test.ts):
  - D2 の誤りのそれぞれ(DSL と JSON の spec の両方。spec は `path` まで)。
  - 軸が実績まで広がること、`from` / `to` を書いたときに軸の外の実績が誤りになること、`extendToToday` との組み合わせ。
  - 進行中のバーが `today` の線で止まり、モデルでは `today + 1` までであること。
  - `bars` がタスクと 1 対 1 のままで、依存の矢印が実績のバーをよけること。矢印が実績のバーを通る入力で `ganttProblems` が問題を出すこと。
  - 1 段のガント(`actual` なし)の出力が変わらないこと(golden のバイトで確かめる)。
  - 凡例の文字が重なりの検査に入ること。
- PowerPoint:
  - 全部入りの入口で、予実のガントが図形に変換される(`pictures` が 0)こと。test/pptx-groups.test.ts の表に予実のガントを足し、`task:`・`axis`・`legend` のグループがあり、タスクのグループに実績の図形が入ることを確かめる。
  - 選択の入口で `svgShapes` を渡さないときは、絵になり `fallbacks` に載ること。
  - `pptx-golden.yml` の結果を取り込む(D6)。
- 例: `node check-diagram.ts --strict examples/*.ts` が通る。SVG と PowerPoint の見た目は、プレビューの PNG を見比べる。
- 新しいコードに変異を当てる(例: 実績のバーを依存の矢印の障害物から外すと、テストが落ちる)。

## 検討した別案

- **予実のガントを新しい帯(`ganttActual` など)にする**: 2 段の描き方を今のガントのコードから切り離せる。しかし軸・セクション・今日の線・依存の矢印・Excel のモデルを共有するので、帯の定義・spec の部品・PowerPoint と Excel の adapter・部品の一覧が 2 つずつ要る。予定だけのガントに実績を書き足すときに、帯の種類を替えることにもなる。入力の `actual` を選ぶ(利用者の決定)。
- **タスクに実績があるときだけ、その行を 2 段にする**: 入力が 1 つ減る。しかし行の高さがそろわず、全部が未着手のときに予実の形にならない。バンドの `actual: true` を選ぶ。
- **凡例を見出しの行に置く**: 図の高さが変わらない。しかし目盛りと今日の文字にぶつかる(D4)。
- **PowerPoint をネイティブの表にする(#372 の `ganttTable` を前提にする)**: 表の枠が編集できる。しかし #372 の表の枠は行の高さが全部同じで凡例の帯も持たない。この ADR では予実のガントを図形変換の経路に乗せ、予実でないガントだけ表の枠にする。予実のネイティブ化は別に扱う(D6)。
- **遅れを自動で色にする**: 一目で遅れが分かる。しかし「遅れ」の判定(終わりの比較、進行中の扱い、許容の日数)を決める必要があり、書く人が付けた `tone` とも競合する。オーナーの決定でしない(D7)。

## PR #374 の直し

#374(`feat/gantt-plan-actual`)は 0068 D4b に沿った実装で、中身(入力、D2 の検査、進行中は `today + 1` まで、`actuals`・`legend`、凡例の位置、矢印の検査)はこの ADR と合っている。ただし #372 の上に積まれ、基点が古いので、次の直しが要る。

| 項目 | #374 の今 | 直し |
|---|---|---|
| 基点 | `feat/pptx-native-rating-tables`(#372)の上 | #372 のコミットを含めないため、`origin/main` から新しいブランチを切り、#374 自身の差分だけを移して PR を出し直す(rebase と force-push はしない約束のため)。#374 は閉じて、新しい PR を指す |
| SVG の描画 | `lib/emit-figures.ts` の `renderGantt` | main では lib/emit-gantt.ts の `renderGantt` に移った |
| 矢印の検査 | `lib/verify-handlers.ts` の `checkGantt` | main では lib/verify-gantt.ts の `ganttProblems` に移った |
| spec の部品 | `lib/spec.ts` の `PARTS` の gantt | main では lib/spec-parts/gantt.ts の `defineGanttPart`。`pnpm schema` で schema を作り直す |
| DSL | `lib/dsl/timeline-gantt.ts` | main では lib/dsl/gantt.ts が本体(timeline-gantt.ts は再 export) |
| PowerPoint の表の枠 | `lib/pptx/frame-tables.ts` の `ganttTable` を行の位置で割る | main に無いので、この変更と test/pptx.test.ts の `ganttTable` のテストを外す。D6 のとおり絵で書き出す |
| `LaidOutGantt.rows` | 足している(表の枠のため) | 足さない(D4)。行の位置は `layoutGantt` の中の値にする |
| lib/gantt.ts | `MS_DAY` を自分で定義し、`ticksOf` / `timelineDay` を `./timeline.ts` から import | main の lib/gantt.ts(どちらも calendar-axis.ts から import)に合わせる。軸の順(実績で広げてから `extendToToday`)は D3 と合っているので、そのまま |
| 検査の置き場所 | `ganttModel` の中 | そのまま(D2)。`checkGanttInput` という関数は作らない |
| コメントと README | 「ADR 0068 D4b」 | 「ADR 0090」に替える |
| 凡例の文字 | `legend.texts`(`texts` の外) | `texts` に入れ、`part` で凡例の項目と分かるようにする。凡例は `LEGEND` の中に `entry:` の項目を置く(D4) |
| バーの座標 | `snap4` を直接書く(emit-figures.ts の頃の形) | main の `renderGantt` と同じく `ganttBarGeometry` で描く(D4) |
| 検査の順 | 実績が軸の外の誤りを、今日が軸の外より先に出す | 今日の誤りを先に出す(D3) |
| PowerPoint のテスト | test/pptx.test.ts の `ganttTable` | test/pptx-groups.test.ts に予実のガントを足す。`pptx-golden.yml` を回す(D6、D10) |
| 大きさの予算 | 無し | D9 の一覧を全部測り、超えたものをまとめてオーナーの承認を取る |
| 利用者向けの説明 | README だけ | `skills/svg-diagram/references/auto-layout.md` のガントの行にも `actual` を足す |
| golden | `examples/out/gantt-actual.svg` を手元で作成 | `scripts/golden-docker.sh --write` で作り直す |

新しい PR が出たら、この ADR の「実装」の行(冒頭)を新しい PR の番号に直す。

## 未決

なし(遅れの色は D7 で決定。予算の引き上げ幅は、実装の PR で測ってからオーナーに聞く)。
