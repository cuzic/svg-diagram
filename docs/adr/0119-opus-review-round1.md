# ADR 0119 Opus レビュー 1 巡目の記録

ADR と、core・plugin(`origin/main` と PR #46)のコードの場所だけを渡し、Opus に読んでもらった。指摘と、ADR をどう直したか。

| # | 重さ | 指摘 | 直し方 |
|---|---|---|---|
| C1 | Critical | ウィジェットがサーバーの注入したデータで判定するので、データを 1 か所誤って広げると core とウィジェットが同時に広がり、二重の守りが独立でなくなる | データで緩められない床(根は svg・`on*`・名前空間・禁止要素・`#id` 以外の `href`/`url()`・data URL は `<image>` だけ)を core とウィジェットの両方にコードで持つ(D2)。案 F を足した |
| C2 | Critical | 注入を `String.replace` で書くと、置き換え文字列の `$'` などで HTML が静かに壊れる | `split(placeholder).join(json)` と明記(D4) |
| M1 | Major | `<` の置き換え後の文字が抜けていた(書き出しでエスケープが消えた)。注入の失敗時の扱いがない | 文章で書き直し、プレースホルダの残り・JSON の失敗・形の不一致・正規表現のコンパイル失敗で全部拒む(fail closed)と書いた(D4) |
| M2 | Major | 「何でもよいが `url(` とバックスラッシュは拒む」という今の既定の規則が型にない | `{kind: 'plain'}` を足した(D1) |
| M3 | Major | `globalAttrs` が全要素に付くので、PR #46 の `<text>` に `id`・`transform` が通るようになる | `ElementRule.inheritGlobal` を足した(D1) |
| M4 | Major | `content` に文字と子要素の混在がない。`<style>` と `style=""` が 1 つの値。CSS の検査を名前だけでは表せない | `content: 'mixed'` を足し、`styleElement` と `styleAttr` に分け、`media-only` は解釈器の固定のコードを指すと定義した(D1) |
| M5 | Major | number・paint・fragment などを二つの解釈器が別々に書くとずれる(`#id` の規則がすでに違う) | 値の種類はすべて名前付きの正規表現 `PATTERNS` としてデータに 1 回だけ置き、解釈器はコンパイルするだけにした(D1) |
| M6 | Major | `id` がウィジェット自身の部品の id と重ならない、はデータで表せない | 「ウィジェットだけの追加の制限」を拒む方向に限って認め、契約 (a) を破らないことをテストで保つ(D4) |
| M7 | Major | トークナイザと `DOMParser` は悪意のある入力で同じ判定にならない | 契約を (a) 正しい例はウィジェットも通す、(b) 悪い例はどちらも拒む、に分けた(D5) |
| M8 | Major | キャッシュされた古いウィジェットでは「サーバーが通したものを捨てない」が成り立たない | 「最新の URI のウィジェットでは」に限定。データを広げたら必ず URI を上げ、狭めただけなら不要と書き分けた(D3・D5) |
| M9 | Major | 手で上げる `revision` は上げ忘れる | `revision` をやめ、データのハッシュ `PROFILE_HASHES` を core のテストで計算し直して比べる。plugin の lock もハッシュ(D5) |
| M10 | Major | `include_svg` の添付とウィジェットが同じ SVG を使うので、`svg-file` の target はウィジェットを壊す | `svg-file` をやめ、添付を別の profile で描くならもう 1 回描く、と書いた(D6) |
| M11 | Major | 輪郭化は `renderEdgeResult` の中で常に行われるので、後段の `applyProfile` では `live` に戻せない | 描画に profile を渡して段 2・3 を分ける形にした(D3) |
| M12 | Major | `appearance: 'auto'` はスキーマで受け、plugin は `lightSideOf` を使っていないので、未決ではなく既知の不具合 | 背景に既知の不具合として書き、U0(plugin の小さな修正)を足した。本番での再現は未確認と残した |
| M13 | Major | U1 は未マージの PR #46 を写す。U1 だけではずれを防げない。tgz の同梱の段が要る | #46 のマージを前提に、U1 と U2 は続けて出す、U1 で tgz を作り U2 で同梱し直す、と書いた |
| N1 | Minor | `EMOJI_EM` は ADR 0045 にない(`lib/emoji-edge.ts`) | 参照を直した |
| N2 | Minor | 正規表現のアンカーの書き方が混在。`u` フラグの制約、後読み | アンカーなし・`u` でコンパイル・後読みと後方参照は禁止・コンパイルをテストで確かめる(D1・D5) |
| N3 | Minor | plugin のテスト 1 は作り方からほぼ常に通る。テスト 2 は `new Map([` を見逃す | 配信された HTML から JSON を取り出して比べる。要素名のリテラルが残っていないことを確かめる(D5) |
| N4 | Minor | 実ブラウザの試験は Chromium だけ | 制約として書き、Copilot のチェックリストに WebView の `DOMParser` を足した(D5・D7) |
| N5 | Minor | 今はどのホストも同じ profile なので D6 の表は意味がない。Claude Code も `claude` になる | ホストからの既定(U5)を U6 の結果のあとに回し、そのことを書いた(D6) |
| N6 | Minor | 過剰: 制約なしの profile、`fonts`・`limits`、checklist のデータ化とテスト | `browser`・`png-resvg`・`pptx-picture`・`fonts`・`limits` を今は作らない(未決の問題 4)。checklist は ADR の本文だけにした。`status`/`aliasOf` は「未確認」を状態として持つ依頼なので残した |
| N7 | Minor | 公開リポジトリとして、顧客名・テナント・ID は見つからない | 変更なし |
