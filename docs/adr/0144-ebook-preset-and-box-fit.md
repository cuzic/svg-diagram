# ADR 0144: 文書の図の文字の倍率(`textScale`)、電子書籍向けのまとめ設定(`preset: 'ebook'`)、箱の幅を中身に合わせる(`box({fit: 'content'})`)

- 状態: 提案
- 日付: 2026-12-27
- 基点: `origin/main`
- 関連: `lib/tokens.ts`(`ROLES`・`scaleRoles`・`canvasFontScale`・`geometryScaleOf`)、`lib/core.ts`(余白と間隔の拡大)、
  `lib/dsl/diagram.ts`、`lib/config.ts`(`applyConfig`)、`lib/load-source.ts`・`lib/spec-render.ts`・`lib/deck-render-*.ts`、
  `lib/layout-util.ts`(`rowChildGeometry`)、`lib/layout-connect-gaps.ts`、`lib/layout-areas.ts`、ADR 0017(`minText`)
- レビュー: Opus 1 回目(`0144-opus-review-round1.md`。Blocker 0・Major 8)。下の「レビューで直したこと」

## 背景

書籍の図(幅 940 の文書向けの図)を電子書籍の端末で縮小して表示すると、本文の文字が小さい。利用者は次を求めた。

1. 図全体の文字の倍率(`diagram({textScale: 1.25})`)と、幅・倍率・`showTitle` をまとめて決める設定(`"preset": "ebook"`)。
2. 横長の箱に短い文字が左寄せで並び、余白が多すぎる点を直す指定(箱の幅を中身に合わせる)。

最初の案は、倍率を `canvas`(`minText` で文字が大きくなる)で作るものだった。レビューで、`canvas` は文字だけでなく余白と間隔も
同じ倍率で広げる(幅 640 で中身に使える幅は 588px、今の約 456px 分)こと、本のページの検査 `aspect-tall` を止めること、
JSON spec の `canvas` の範囲(幅 1280〜3840)に入らないことが分かり、文書の図に使うには合わないと分かった。

## 決定

### D1: `diagram({textScale})`: 文書の図の文字だけを大きくする

- `textScale?: number`(1 以上 1.5 以下。既定 1 = 今のまま)。範囲の外・有限でない値は throw。
- 効くもの: すべての役割の文字の大きさ(`scaleRoles(ROLES, textScale)`)、矢印のラベルとタグの文字、文字と一緒に描く印
  (アイコン・BPMN の印など。今 `geometryScaleOf` が `canvas` から決めている倍率を、`textScale` からも決める)。
- 効かないもの: 図の余白・帯の間隔・線の太さ・図の幅。箱の高さと折り返しは、大きくなった文字を測って今の仕組みで決まる。
- `canvas`・`slide`・`fill` の図、`day: 1 | 2` の図とは一緒に書けない(throw。それぞれ自分の文字の大きさの決め方を持つ)。
- 文書の検査はそのまま効く(`aspect-tall`・`doc-width`・はみ出し)。`lint-svg` の最小の文字の検査は 14px の床のまま(大きくするだけなので当たらない)。

### D2: `preset: 'ebook'`

`preset` は、ほかの値の既定をまとめて決める名前。`.svg-diagram.json` の `"preset"` と `diagram({preset})` に書ける。

| 値 | 決めるもの |
| --- | --- |
| `'ebook'` | `width: 640`、`textScale: 1.25`、`showTitle: true`(題名があるときだけ) |

- 図に書いた値が勝つ。`width` を書いた図はその幅(`'fit'` も今どおり)、`textScale` を書いた図はその倍率。
- `diagram({preset: false})`(JSON spec は `"preset": false`)で、案件の `preset` を外し、今の図に戻す(幅 640 に入らない図のため)。
- `showTitle` は、題名(`title`)がある図にだけ効く。題名のない図は今どおり(throw しない)。
- 効くのは、文書の図(`medium: 'doc'`)を `load-source.ts` と `spec-render.ts` で読むときだけ。スライドのデッキの図(`deck-render-*`)、
  `canvas`・`slide`・`fill`・`day` の図には効かない(案件にデッキと本の両方があっても、デッキの図は変わらない)。
- 知らない名前はエラー(設定ファイルは場所つき、図は throw)。
- 値の理由: 幅 640 は、6 インチ級の端末で幅いっぱいに表示したとき縮小が小さく、倍率 1.25 で本文 14px が 17.5px になる。
  README に理由を書き、後で変えられるようにする。
- 幅 640 では、横に広い部品(4 列以上の `swimlane`、`bowtie`、`bpmn`、列の多い表など)が収まらないことがある。そのときは今どおり
  `layout` のエラーになるので、図を分けるか、`preset: false` / `width: 940` を書く。README にこの一覧を書く。

### D3: `box({fit: 'content'})`

- 幅: その箱を、折り返さずに描いたときの最も広い行(題名・本文・補足・注・タグ・番号・アイコンなど、`placeBoxLike` が描くもの全部)
  の幅 + 左右の余白(`BOX_PAD_X` × 2)。レイアウトがすでにしている測り方を使う。
- `fit: 'content'` は、`rowChildGeometry` を使う 2 つの処理(矢印の間隔を決める事前の計算と、本番の配置)の**前に** `width` に直し、
  後の処理はそれを `width` として扱う(2 つの処理で幅が食い違わないように)。
- `row`(既定の stretch): `fit` の箱はその幅を取り、上限は、全部の子で等分したときの幅(`(中身の幅 − (n − 1) × gap) / n`)。
  上限を越える箱は上限の幅で折り返す。残りの幅は、`fit` でない子が今の `flex` で分け合う(`justify` は変えない。兄弟の箱は縮まない)。
  全部の子が `fit` のときは、まとまりを row の中央に置く。
- `row({justify: 'center' | 'start'})`: `fit` の箱は、その幅を固定の幅として使う(`width` を書いたのと同じ)。
- `row({cols})`・`grid`・`areas`: 箱はマスの中に、中身の幅(マスの幅が上限)で、マスの中央に置く。
- row の外(縦に積んだ帯)の箱は、図の中身の幅が上限で、中央に置く。
- `width`・`flex` と一緒には書けない(throw)。
- HTML では、`fit` の箱の文字を折り返さない(`white-space: nowrap`。ブラウザの文字幅の差で、余りのない箱が折り返さないように)。
  ただし上限で折り返した箱は今どおり折り返す。
- JSON spec の `board` の箱には足さない(DSL だけ)。要るなら後で足す。

### D4: JSON spec・schema・文書

- JSON spec の `diagram` に `textScale` と `preset`(`'ebook'` か `false`)を足す。`.svg-diagram.json` の schema に `preset` を足す。
- README の「共通設定」と diagram・box の節、`skills/svg-diagram/references/` に書く。`examples/text-scale.ts`・`examples/box-fit-content.ts` を足す。
- PPTX は、図の大きさ(幅 640 × 高さ)のスライドになる(今の文書の図と同じ扱い)。

## 実装の順

- U1: D1(`textScale`)。テスト: 役割・矢印のラベル・タグ・アイコンが倍率で大きくなる、余白・間隔・線の太さは変わらない、範囲の外と
  `canvas` などとの組み合わせで throw、`aspect-tall` が効く、SVG・HTML・PPTX で文字の大きさが同じ。
- U2: D2(`preset`)。テスト: 既定が入る、図に書いた `width` / `textScale` が勝つ、`preset: false` で今の図と同じバイト列、題名のない図、
  デッキの図(両方の経路)に効かない、`canvas` の図に効かない、知らない名前のエラー、JSON spec。
- U3: D3(`fit: 'content'`)。テスト: 箱の幅が中身の幅になる、stretch の row で兄弟の幅が縮まない、等分の上限で折り返す、全部が `fit` の row が
  中央に寄る、`cols`・`grid`・`areas` でマスの中央、`width` / `flex` と一緒で throw、矢印の間隔が `width` と書いた場合と同じ、SVG・HTML・PPTX で同じ幅。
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
