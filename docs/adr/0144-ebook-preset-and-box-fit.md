# ADR 0144: 電子書籍向けのまとめ設定(`preset: 'ebook'`)と、箱の幅を中身に合わせる(`box({fit: 'content'})`)

- 状態: 提案
- 日付: 2026-12-27
- 基点: `origin/main`
- 関連: `diagram({canvas: {width, height, minText, fit: 'content'}})`(文字の倍率は `minText / 14`)、`lib/config.ts`(`.svg-diagram.json`)、
  `row({justify, width})`(`lib/types/containers.ts`)、`showTitle`、ADR 0017(`minText` と `fontFloor`)

## 背景

書籍の図(幅 940 の文書向けの図)を電子書籍の端末で縮小して表示すると、本文の文字が小さい。利用者は次の 2 つを求めた。

1. 図全体の文字の倍率(`diagram({textScale: 1.25})`)と、幅・倍率・`showTitle` をまとめて決める設定(`.svg-diagram.json` の `"preset": "ebook"`)。
2. 横長の箱に短い文字が左寄せで並び、余白が多すぎる点を直す指定(箱の幅を中身に合わせる)。

1 の倍率は、今の `canvas` でできる。`diagram({canvas: {width: 640, height: 2000, minText: 18, fit: 'content'}})` は、すべての役割の文字を
`18 / 14` 倍にし、高さを中身に合わせて縮める(手元で確かめた: 14px → 18px、高さ 182 → 213)。ただし、図ごとに `canvas` を書くのは長く、
`height` の上限の意味も文書の図には要らない。2 は、`row({justify: 'center', width})` で子の幅をそろえて中央に寄せられるが、
1 つずつの箱の幅を文字に合わせる指定は無い。

## 決定

### D1: `"preset": "ebook"`(案件の設定)と `diagram({preset: 'ebook'})`

`preset` は、ほかの値の既定をまとめて決める名前。図に書いた値が勝つ(今の `.svg-diagram.json` と図の関係と同じ)。

| 値 | 決めるもの |
| --- | --- |
| `'ebook'` | `canvas: {width: 640, height: 4000, minText: 18, fit: 'content'}`、`showTitle: true` |

- `canvas` を書いた図・`slide` / `fill` の図には効かない(それぞれの大きさを持つ)。`width` を書いた図は、`canvas.width` にその値を使う。
- 知らない名前はエラー(設定ファイルは場所つき、図は throw)。
- 幅 640・文字 18px は、6 インチ級の端末で幅いっぱいに表示したとき、本文の 14px の文字が紙の本の本文に近い大きさになる値として選ぶ
  (端末と表示の仕方で変わるので、値は README に理由とともに書き、後で変えられるようにする)。
- `textScale` という別の値は足さない。倍率は `minText` で決まるので、2 通りの書き方を作らない。README の「図全体の文字を大きくする」に
  `canvas.minText` と `preset` を書く。

### D2: `box({fit: 'content'})`

- 箱の幅を、題名・本文・アイコンの、折り返さないときの幅 + 左右の余白(今の `padX`)にする。行(`row`)の中では、その幅を固定の幅として扱い
  (`width` を書いたのと同じ)、残りの幅は `row` の `justify` に従って配る。`justify` を書かない `row`(既定の stretch)に `fit: 'content'` の箱が
  あるときは、その row の既定を `'center'` にする。
- 中身が row の 1 列の幅より広いときは、今の幅で折り返す(はみ出さない)。
- `width` と `fit: 'content'` は一緒に書けない(throw)。`flex` も同じ。
- row の外(縦に積んだ帯)の箱は、図の幅の中で中央に置く。
- `node()`・`steps()` の項目・`flowchart()` のノードには足さない(それぞれ自分の幅の決め方を持つ)。

### D3: 検査・JSON spec・文書

- 今の `layout-*` の検査(はみ出し・重なり)がそのまま効く。新しい規則は足さない。
- JSON spec の `box` に `fit`、`diagram` に `preset` を足し、schema を作り直す。`.svg-diagram.json` の schema に `preset` を足す。
- README の「共通設定」と box の節、`skills/svg-diagram/references/` に書く。`examples/box-fit-content.ts` を足す。

## 実装の順

- U1: D1(`preset`)。テスト: `preset` の既定が入る、図に書いた値が勝つ、`canvas` の図に効かない、知らない名前のエラー。
- U2: D2(`box({fit: 'content'})`)。テスト: 箱の幅が中身の幅になる、row の中で中央に寄る、広い中身は折り返す、`width` / `flex` と一緒で throw、
  SVG・HTML・PPTX で同じ幅。
- 既存の図と golden は変わらない(どちらも書かない図には効かない)。

## 見送ったこと

- `diagram({textScale})`: `canvas.minText` と同じことの 2 通り目になる。
- 文書向けの図(キャンバスなし)の文字の倍率: 役割の大きさ・余白・線の太さを一緒に変える仕組みは `canvas` にあり、もう 1 つ作らない。
- ほかのプリセット(`'slide'` など): 依頼がない。`preset` の表に足すだけにする。
