# PR #690 レビュー(1 巡目): calendar U2(ADR 0130 D12)

別のエージェント(Opus)が、U2 で足した分(`feat/calendar...feat/calendar-spec`)を ADR 0130 の D12・D10・テストの計画と、姉妹の `routeStrip` の spec の部品と突き合わせた。ファイルは変えていない。

## Method

- 次のテストがすべて通ることを確かめた(237 件)。
  - `test/spec-calendar.test.ts`・`spec-selective`・`pptx-groups`・`schema-files`・`spec.test.ts`・`package.test.ts`・side-effects
- `pnpm schema` を流し直しても差分が出ないことを確かめた。
- `pptx-deck` でデッキの例を描いた。画像(`<p:pic>`)は 0 で、小さい文字の警告も出ない。
- 試しのスクリプトで、スキーマと DSL の食い違いを探した。
  - スキーマを通ったあと、`check` が DSL と同じ文で断るもの: `maxPerDay: 2.5`、`off: [{}]`、`off: [{label}]`、`'2031-04-01 '`
  - スキーマが先に断るもの: 決まった値でない `weekStart`・`labels`
  - 通るもの: はみ出す帯
  - 次の組み合わせでも、組み立ては投げない: `lang: en` と `labels: 'list'`・`weekStart: 'mon'`・`maxPerDay: 1`
  - 「スキーマが受け付けたのに、`calendar()` が場所の無い文で投げる」値は無かった。
- `build` に `weekStart`・`labels`・`maxPerDay` と `lang` が渡ることを確かめた。

## Findings

Blocker・Major は無い。

### Minor

- **m1** `off` の 2 つの書き方(`on` か、`from` と `to` の組)が排他であることが、MCP の説明に無い。LLM が混ぜて書きやすい。

### Nit

- **n1** 説明の `'5/1'`・`'ほか N 件'` は日本語の見え方。英語での見え方も書くとよい。
- **n2** 空白だけの日付も、spec では `must not be empty` になる。ADR の表は名前のことしか書いていない。
- **n3** 字数を、spec は UTF-16 の単位、DSL はコードポイントで数える。全部品に共通の既存の挙動で、spec の方が厳しいだけ。
- **n4** ADR の D10・D11 の本文が、まだ「`ALLOWED_DIFFERENT` に足す」と書いている。
- **n5** `examples/calendar-deck.json` を自動で確かめるテストが無い。

`ALLOWED_DIFFERENT` に足さなかった判断は妥当とした。理由は 3 つ。

- 比べるのは部品の表の例だけで、その例には休みの日から始まる帯が無い。
- `data-part` で図形が変わる形は、U1 の `test/calendar.test.ts` が見る。
- 例を変えて休みの日から始まる帯を入れれば、このテストが落ちて気付ける。

判定: マージしてよい(m1 を直すことを勧める)。

## 対応

| 指摘 | 対応 |
|---|---|
| m1 | `off` の項目の説明に「on か、from と to の組。両方は書かない」を足し、部品の説明にも `{on}` か `{from, to}` と書いた |
| n1 | 英語での見え方(`'May 1'`・`'+N more'`)を併記した |
| n2 | ADR の行を「空白だけの名前と日付」にした |
| n3 | 直していない(全部品に共通。この PR の範囲の外) |
| n4 | D10 の表と D11 の本文に「U2 で見送り」を書いた |
| n5 | デッキの例の図がどれも `validateSpec` を通り、カレンダーが `width: 440` であることを見るテストを足した |
