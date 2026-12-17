# ADR 0119 Opus レビュー 2 巡目の記録

1 巡目とは別に、独立した Opus のレビューを受けた。結論は「設計としてマージしてよい」。そのうえで、今のうちに取り込むよう挙がった指摘と、ADR をどう直したか。

| # | 種類 | 指摘 | 直し方 |
|---|---|---|---|
| S1 | 直すべき | ウィジェットは図を `importNode` でページの DOM に入れるので、`<style>` はページ全体に効く。`cssProblems` はセレクタを見ないので、`media-only` の CSS でもウィジェットの UI を隠したり重ねたりできる | ウィジェットの床は core より狭く、`<style>`・`style=""`・`<image>` をデータによらずコードで拒むと書いた。ウィジェットは型の一部だけを実装し、それらが `'none'` でないときや知らない `kind` のときは全部拒む(D2) |
| S2 | 直すべき | `checkSvg` は `renderSpecEdge` の中で走るが、plugin はそのあとで SVG を書き換える(デッキの `prefixIds`、U0 の `lightSideOf`) | 最後の検査は plugin で、`_meta` に入れる文字列そのものに対して行う(D3)。適合テストにデッキの経路(`prefixIds` のあと)と、`dark`・`showTitle`・`sourceLine`・`canvas` の組み合わせを足した(D5) |
| S3 | 直すべき | 検査の違反は core の不具合でモデルには直せないのに、`summary()` が「Fix these and call the tool again」と付けるので、呼び直しが続く | 検査の違反は `issues` / `problems` と別の種類にし、「サーバー側の問題で、呼び直しても直らない」と返す。spec で直せるもの(`profile/emoji` の `forbid`、文字の欠け)とは分けた(D3) |
| S4 | 直すべき | `PROFILE_HASHES` と `widget-profile.lock` は、「狭めただけなら上げなくてよい」と「ハッシュが変われば落ちる」が矛盾する | どちらもやめ、Worker がウィジェットのコードとデータのハッシュから `widget-<hash8>.html` を作る。`widget-*.html` のどの名前(Copilot に固定した古い名前を含む)でも最新を返す(D5、案 G) |
| 削る | 過剰 | ホストからの既定・`target` 引数(U5・D6)、`m365-copilot` の別名の profile と `status`/`aliasOf`、`deck-serve` への移行と `lint --profile`(U4)、Worker での絵文字の変換(U7) | すべて「後で決めること」に移した。範囲は U0〜U3 と U6(Copilot の確認)。Copilot はチェックリストを本文に残すだけ(D6) |
| N1 | 細かい | `plain` の注記が誤り。`svg-allow.ts` は `url(` だけを見て、バックスラッシュを拒むのはウィジェットだけ | 注記を直した(D1) |
| N2 | 細かい | `styleAttr` の `media-only` は `style=""` に合わない名前 | `safe-css` にした(D1) |
| N3 | 細かい | `attrPatterns` に値の規則がない | `{name, value: ValueRule}` にした(D1) |
| N4 | 細かい | 床の「名前空間付きの属性は不可」は、`deck-serve` の `xmlns:xlink`・`xlink:href` とぶつかる | 移すときに profile ごとに分ける、と注記した(D2、後で決めること) |
| N5 | 細かい | plugin のテスト 2 は `<script>` の中だけを見るべきで、床の `'svg'` と UI 自身の `svg`・`rect`・`text` を除く | そう書いた(D5) |
| N6 | 細かい | テストが生の `widget.html` を読むと注入を試したことにならない | Worker とテストが同じ注入の関数 `widgetHtml(profile)` を使う(D4・D5) |
| N7 | 細かい | `PATTERNS` に入れ子の量指定子(ReDoS)がないことのテスト | core のテストに足した(D5) |
| 追記 | 事実 | U0 の不具合は本番で確かめられた(`appearance: 'auto'` で `ok: true`、`<style>@media …</style>` を含む SVG が返り、ウィジェットに捨てられる) | 背景と未決の問題を直した(1 巡目の未決の問題 1 は解けた) |
