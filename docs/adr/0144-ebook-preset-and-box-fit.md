# ADR 0144: 文書の図の文字の倍率(`textScale`)、電子書籍向けのまとめ設定(`preset: 'ebook'`)、箱の幅を中身に合わせる(`box({fit: 'content'})`)

- 状態: 実装済み(U1 `textScale`・U2 `preset: 'ebook'`・U3 `box({fit: 'content'})`)
- 日付: 2026-12-27
- 基点: `origin/main`
- 関連: `lib/tokens.ts`(`ROLES`・`scaleRoles`・`canvasFontScale`・`geometryScaleOf`)、`lib/core.ts`(余白と間隔の拡大)、
  `lib/dsl/diagram.ts`、`lib/config.ts`(`applyConfig`)、`lib/load-source.ts`・`lib/spec-render.ts`・`lib/deck-render-*.ts`、
  `lib/layout-util.ts`(`rowChildGeometry`)、`lib/layout-connect-gaps.ts`、`lib/layout-areas.ts`、ADR 0017(`minText`)
- レビュー: Opus 1 回目(Blocker 0・Major 8)、2 回目(Blocker 0・Major 6)、3 回目(`0144-opus-review-round3.md`。収束。Minor 2・nit 2)。下の「レビューで直したこと」

## 背景

書籍の図(幅 940 の文書向けの図)を電子書籍の端末で縮小して表示すると、本文の文字が小さい。利用者は次を求めた。

1. 図全体の文字の倍率(`diagram({textScale: 1.25})`)と、幅・倍率・`showTitle` をまとめて決める設定(`"preset": "ebook"`)。
2. 横長の箱に短い文字が左寄せで並び、余白が多すぎる点を直す指定(箱の幅を中身に合わせる)。

最初の案は、倍率を `canvas`(`minText` で文字が大きくなる)で作るものだった。レビューで、`canvas` は文字だけでなく余白と間隔も
同じ倍率で広げる(幅 640 で中身に使える幅は 588px、今の約 456px 分)こと、本のページの検査 `aspect-tall` を止めること、
JSON spec の `canvas` の範囲(幅 1280〜3840)に入らないことが分かり、文書の図に使うには合わないと分かった。

## 決定

### D1: `diagram({textScale})`: 文書の図の文字だけを大きくする

- `textScale?: number`(1 以上 1.5 以下。既定 1 = 今のまま)。範囲の外・有限でない値は throw。`diagram()` は書いた値をそのまま持つ(既定を入れない)。
- レイアウトへの入力を 2 つに分ける: **余白の倍率**(今の `canvas` / `slide` の倍率。`textScale` では 1 のまま)と**文字の倍率**(`textScale`。`canvas` では今どおり
  `canvasFontScale(minText)`)。中身の幅(`contentWidth`)は余白の倍率だけで決まる(幅 940 なら今どおり 900)。
- 役割の大きさは `canvasRoles(textScale)`(矢印のラベル・タグも含む)。14px × 1.25 は丸めて 18px になる。`roles.tag` を読む step のバッジ・quadrant の矢印のラベル幅・
  tree のタグも大きくなる(意図どおり。コードの「canvas だけ」という注は直す)。
- 文字の倍率に従うもの: 役割を読む部品すべて、アイコン・BPMN の印など今 `geometryScale` が広げるもの(route-strip・terminal・calendar・地図の間隔もこれに従う。
  文字に合わせて広がるのは意図どおりとする)、swimlane の 2 か所(今は `canvas` から直接読んでいる)、`plane`・`bars` のラベル(今 `canvas` のときだけ
  `labelRole: 'note'` にしている分岐を、文字の倍率が 1 でないときにも効かせる)、`curve` の軸のラベル(`canvas` と同じく `note` の役割で描き、周りの余白も同じ比で広げる。PR #754 round 1 m6)。
- 従わないもの(今の版では 14〜15px のまま): ワイヤーフレーム(`S` / `T`)、チャットの名前、コミックの枠の文字、原因の木の「中核」の印、折れ線の DSL が
  `ROLES` から求めるラベルの持ち上げ。これらは後で役割から読むように直す(この ADR では一覧を README に書く)。
- 小さいまま残った文字を知らせる: `smallTextSources` を `canvas` でなくても `textScale` が 1 でないときに走らせ、`round(14 × textScale)` より小さい文字を
  info の `doc-small-text`(「文字の倍率に従わない部品」)として出す。`slide-min-text` は使わない。
- 効かないもの: 図の余白・帯の間隔・線の太さ・図の幅。
- `canvas`・`slide`・`fill` の図、`day: 1 | 2` の図とは一緒に書けない(throw)。
- 文書の検査はそのまま効く(`aspect-tall`・`doc-width`・はみ出し)。

### D2: `preset: 'ebook'`

`preset` は、ほかの値の既定をまとめて決める名前。`.svg-diagram.json` の `"preset"`、`diagram({preset})`、JSON spec の `"preset"` に書ける。

| 値 | 決めるもの |
| --- | --- |
| `'ebook'` | `width: 640`、`textScale: 1.25` |

- 図に書いた値が勝つ。`width` を書いた図はその幅(`'fit'` も今どおり。`diagram()` の `widthSet` で見分ける)、`textScale` を書いた図はその倍率。
- `diagram({preset: false})`(JSON spec は `"preset": false`)で、案件の `preset` を外し、今の図に戻す。
- 図に書いた `preset` は、書いた場所(`diagram()`・`specToDiagram`・`prepareSpec`)で解決する(どの経路で描いても同じ図になる)。
- 案件の `"preset"` は `resolvePreset(data, projectPreset)` で解決し、呼ぶ所を決める:
  - 文書の図を作る呼び出し元だけで渡す: `build-diagram.ts`、`check-diagram.ts`(drift の再生成と検査本体の 2 か所。設定を読むだけの所は要らない)、
    `lib/render-source-file.ts`(公開の `renderSource` と、文書の図の一覧ページ `svg-diagram deck` を含む。これは図を並べて見るためのもので、スライドのデッキではない)、
    `pptx-diagram.ts`、`show-diagram.ts`(preview)。
    `loadDiagram(abs, cfg, {preset: true})` の既定は off にし、デッキ(`deck-render-figure.ts`・`deck-render-spec.ts`)、`slides-diagram.ts`、`lib/present/*` には
    作りとして届かない。`applyConfig` には入れない。
  - JSON spec は、spec に書いた `"preset"` だけを見る(`spec-render.ts` には案件の設定が届かないため)。
- `showTitle` は preset に入れない(本は Markdown 側で図の題名を付けることが多く、図の中にも描くと二重になり、`title-duplicated` の手がかりも消えるため)。
- `canvas`・`slide`・`fill`・`day` の図には効かない。知らない名前はエラー(設定ファイルは場所つき、図は throw)。
- 「`day` の図」は medium で見分ける(medium が `doc` でない図)。`diagram({theme: 1})` は文書の図なので、図の preset・案件の preset・`textScale` のどれも効く(PR #754 round 1 m5、owner の決定)。
- 値の理由: 幅 640 は、6 インチ級の端末で幅いっぱいに表示したとき縮小が小さく、倍率 1.25 で本文 14px が 18px になる。README に理由を書く。
- preset で作れなくなる図がある(試した 248 例で、幅 640 だけで 27、preset で 37。幅 940 のまま倍率 1.25 でも 11)。README に種類と直し方を書く:
  - 幅に入らない: 4 列以上の `swimlane`、`bowtie`、`bpmn`、列の多い表 → 図を分ける、`preset: false`、`width: 940`。
  - 固定の間隔の中のラベルがぶつかる: 縦に積んだ箱の間の矢印のラベル、グラフ・ネットワークのラベル → `gap` を広げる、`textScale` を下げる。
  - px で書いた大きさが足りない: 表の `headerH` など → 書いた値を大きくする。
- U2 で全部の例を preset で描き、作れない図の一覧をテストの期待として持つ(増えたら気づく)。

### D3: `box({fit: 'content'})`

- 幅: その箱を、折り返さずに描いたときの最も広い行(題名・本文・補足・注・タグ・番号・アイコンなど、`placeBoxLike` が描くもの全部)
  の幅 + 左右の余白(`BOX_PAD_X` × 2)。レイアウトがすでにしている測り方を使う。
- 求めた幅は、`width` とは別の値(`fitWidth`)として持ち、`rowChildGeometry` を使う 2 つの処理(矢印の間隔の事前の計算と本番の配置)の**前に**求める。
  今の stretch の row は子の `width` を読まない(`row([box({width: 200}), box()])` は 2 つとも同じ幅)。この ADR はその動きを変えない(既存の図が変わるため)。
- `row`(既定の stretch): `rowChildGeometry` の stretch の分岐に、「`fitWidth` の子はその幅、残りの幅を `fit` でない子が今の `flex` で分ける」を足す。
  `fitWidth` の上限は、全部の子で等分したときの幅(`(中身の幅 − (n − 1) × gap) / n`)。上限を越える箱は上限の幅で折り返す。
  全部の子が `fit` のときは、まとまりを row の中央に置く。矢印の間隔の事前の計算(`layout-connect-gaps.ts`)も同じ分岐を通る。
- `row({justify: 'center' | 'start'})`: `fit` の箱は、`fitWidth` を固定の幅として使う(`width` を書いたのと同じ)。ただし上限は、
  (行の幅 − 間隔 − ほかの子の固定の幅の合計) ÷ `fit` の箱の数(4px に切り捨て)で、越える箱はその幅で折り返す(PR #755 round 1 Q1、owner の決定)。ほかの子の固定の幅だけで行を越えるときは上限を当てない(verify が報告する)。
- `row({cols})`・`grid`・`areas`: 箱はマスの中に、中身の幅(マスの幅が上限)で、マスの中央に置く。
- row の外(縦に積んだ帯)の箱は、置かれる場所の幅(図の中身、または group・列の中ならその幅)が上限で、中央に置く。
- 実装の注: 幅が等しい場合に先に返る `gridColumns` より前で `fitWidth` を見る。
- 札: `0 < tagAt < 1` の札は、札の中心から近い方の端まで `tw / 2 + 12` が入る幅、`(tw / 2 + 12) / min(tagAt, 1 − tagAt)` を下限にする。
  `tagAt` が無い・0.5 では今の `tw + 24`、0 と 1(角に置く書き方)は `tw + 24` のまま(PR #755 round 1 Q3、owner の決定)。
- `fit` の箱を含む並びは、`layout-sibling-size` の対象にしない(幅は中身で決まり、`flex` と一緒に書けないため。PR #755 round 1 Q2、owner の決定)。
- `width`・`flex` と一緒には書けない(throw)。
- HTML の文字はすでに `white-space: pre`、PPTX は余白がなければ `wrap="none"` なので、`fit` の箱のために足すものはない。
- JSON spec の `board` の箱には足さない(DSL だけ)。要るなら後で足す。

### D4: JSON spec・schema・文書

- JSON spec の `diagram` に `textScale` と `preset`(`'ebook'` か `false`)を足す(`spec-selective` も読む)。`.svg-diagram.json` の schema に `preset` を足す。
- README の「共通設定」と diagram・box の節、`skills/svg-diagram/references/` に書く。`examples/text-scale.ts`・`examples/box-fit-content.ts` を足す。
- PPTX は、図の大きさ(幅 640 × 高さ)のスライドになる(今の文書の図と同じ扱い)。

## 実装の順

- U1: D1(`textScale`)。テスト: 幅 940・倍率 1.25 で中身の幅が 900 のまま、矢印のラベルが 18px、`labelRole` のないグラフ、アイコンのある swimlane、
  余白・間隔・線の太さは変わらない、従わない部品で `doc-small-text`、範囲の外と `canvas` などとの組み合わせで throw、`aspect-tall` が効く、SVG・HTML・PPTX で文字の大きさが同じ。
- U2: D2(`preset`)。テスト: 既定が入る、図に書いた `width` / `textScale` が勝つ、`preset: false` で今の図と同じバイト列、デッキの `.ts` の図・デッキの JSON の図
  (2 つの経路)・`slides` に効かない、`canvas` の図に効かない、知らない名前のエラー、JSON spec の `"preset"`(`specToDiagram` と `spec-selective`)、全部の例の作れない図の一覧。
- U3: D3(`fit: 'content'`)。owner の決定(PR #755 round 1): `center`・`start` の行の上限(Q1)、`layout-sibling-size` から外す(Q2)、`tagAt` の札の下限(Q3)。テスト: 箱の幅が中身の幅になる、stretch の row で兄弟が残りを分ける、等分の上限で折り返す、全部が `fit` の row が中央に寄る、
  `cols`・`grid`・`areas` でマスの中央、`width` / `flex` と一緒で throw、既定の row の `box({width})` が今と同じ、矢印の間隔、SVG・HTML・PPTX で同じ幅。
- 既存の図と golden は変わらない(どれも書かない図には効かない)。

## 見送ったこと

- 倍率を `canvas`(`minText`)で作る案: 余白・間隔も広がり、本の検査が止まる(背景)。
- ほかのプリセット(`'slide'` など): 依頼がない。`preset` の表に足すだけにする。
- `fit: 'content'` を `node()`・`steps()` の項目・`flowchart()` のノードに足すこと: それぞれ自分の幅の決め方を持つ。

## レビューで直したこと

| 指摘 | 直したこと |
| --- | --- |
| A1 | 倍率を `canvas` で作るのをやめ、文書の図の文字だけを大きくする `textScale` にした(D1)。`preset: false` で外せる。幅 640 に入らない部品を README に書く |
| A2 | D2: 図に書いた `width` はその幅、`'fit'` も今どおり(`canvas` を使わないので食い違わない) |
| A3 | `canvas` を使わないので、`aspect-tall` は効き、`slide-*` の規則は出ない |
| A4 | `canvas` を使わないので、spec の `canvas` の範囲に関わらない。D4 で `textScale`・`preset` を spec に足す |
| A5 | D2: 文書の図を `load-source.ts` と `spec-render.ts` で読むときだけ効き、デッキの図には効かない |
| A6 | D3: stretch の row の `justify` を変えず、兄弟は残りの幅を `flex` で分ける |
| A7 | D3: 等分の上限、`cols`・`grid`・`areas` の扱いを決めた。JSON の `board` には足さない |
| A8 | D2: `showTitle` は題名がある図にだけ効く |
| B1 | D3: 2 つの処理の前に `width` に直す |
| B2 | D3: 幅は `placeBoxLike` が描く行全部で測る。HTML は `nowrap` |
| B3 | `canvas` を使わなくなったので、該当の文は消えた |
| n1 | D4: PPTX のスライドの大きさを書いた |
| 2 回目 C1 | D2: 案件の preset は文書の図の呼び出し元 5 か所だけで渡す。`loadDiagram` の既定は off、`applyConfig` には入れない |
| 2 回目 C2 | D1・D2: `diagram()` は書いた値をそのまま持ち、`resolvePreset` で解決する。spec は spec の `"preset"` だけ、`spec-selective` も同じ関数 |
| 2 回目 C3 | D1: 余白の倍率と文字の倍率を分け、中身の幅は余白の倍率だけ。役割は `canvasRoles`。swimlane・plane・bars も読む |
| 2 回目 C4 | D1: 従わない部品を書き、`doc-small-text`(info)で知らせる。lint-svg の文は消した |
| 2 回目 C5 | D2: 作れなくなる図の種類と直し方を README に。U2 で一覧をテストの期待に |
| 2 回目 C6 | D3: `fitWidth` を別に持ち、stretch の分岐に足す。`width` の今の扱いは変えない |
| 2 回目 C7 | D2: `showTitle` を preset から外した |
| 2 回目 n1 | 18px に直した |
| 3 回目 E1 | D2: 図に書いた preset は書いた場所で解決し、`resolvePreset` は案件の preset だけ |
| 3 回目 E2 | D2: check の 2 か所、`show-diagram.ts`、`render-source-file.ts` の一覧ページとデッキの区別を書いた |
| 3 回目 E3 | D1: `roles.tag` を読む部品も大きくなると書いた |
| 3 回目 E4 | D3: `nowrap` の項目を消し、`gridColumns` の順と、row の外の上限を直した |
