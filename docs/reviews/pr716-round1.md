# PR #716 のレビュー(Opus、1 回目)

対象: 1 回目のコミット `6e190ab1`(issue #375、`build --html` のファイルに `<meta charset="utf-8">` を書く)。`test/cli.test.ts` の `build --id-prefix: ids and references …` は通る(手元で `--test-name-pattern` で回した。ファイル全体は、ほかのセッションと重なって 300 秒で打ち切られた)。

## 確かめたこと

- **直す場所は正しい。** `lib/html-document.ts` の `htmlDocument` は `renderDiagram(d, {html: true})` の `html` を作り、`md --html`・remark・markdown-it・MCP がそのまま本文に埋める。ここに足すと、文書の図ごとに `<meta charset>` が本文に入る。ファイルを書くのは `lib/dsl/io.ts` の `finishBuild` だけ(`build-diagram.ts:248` も公開の `build(d, out, {html: true})` もここを通る)なので、`finishBuild` で足すのが最小で正しい。
- **ほかに charset の無い単体の `.html` を書く道は無い。** `deck`(`lib/deck-html.ts:110`)と `site` の 3 ページ(`lib/present/ui.ts` の `head()`)は `<head>` に `<meta charset>` がある。`serve` と worker は `Content-Type: text/html; charset=utf-8` を返す。`overlay` は SVG だけ、`show` / `preview` / `contact` は PNG、`md --html` は Markdown を書く。`slides` の `project/slides/<id>.html` は Slides のプロジェクトに入る `<section>` の断片で、単体で開くものではない。
- **書いた `.html` を読み戻す所は 1 つだけで、壊れない。** `build-diagram.ts:251-255` の `--id-prefix` が読み戻して `prefixSvgIds` を掛ける。`<meta>` に id は無いので変わらない(テストのとおり)。`check --drift`・`deck`・golden(`examples/out/` に `.html` は無い)は `.html` を読まない。
- **効き目を実際に確かめた。** `examples/inventory-wireframe.ts` を `build --html` し、charset を付けない `Content-Type: text/html` で Chromium(`playwright-chromium`、`ja-JP`)に配った。この PR の出力は `document.characterSet` が `UTF-8` で「在庫一覧」と読め、先頭の行を除いたもの(main の出力)は `windows-1252` で「åœ¨åº«ä¸€è¦§」に化けた。

## 指摘

| ID | 重さ | 場所 | 指摘 | 直し方 |
| --- | --- | --- | --- | --- |
| m1 | Minor | `docs/adr/0006-html-css-render.md` の「決定」1、`README.md:329` | AGENTS.md の「公開の振る舞いを変えたら README と該当 ADR を直す」に対し、ADR 0006 は今も `build --html` の出力を「HTML 断片(`<style>` と `<div id class="sd">`)」と書く。README の CLI 一覧(329 行の `# <name>.html も書く…`)も先頭の 1 行に触れない。README に足した 1 文は `deck` の段落の末尾にあり、`build --html` を引く人が読む場所ではない | ADR 0006 の決定 1 に「`build --html` のファイルだけ、先頭に `<meta charset="utf-8">` を 1 行書く(#375)。`renderDiagram` の `html` には付けない」と足す。README の 1 文は 329 行の注記か `build` の説明の近くへ移す(または両方に短く) |
| m2 | Minor | PR 本文「断片を返す API には付けない」、`README.md:58` | 付けない理由を「ほかのページに埋めるとき `<body>` に `<meta charset>` が入るのを避けるため」としているが、ADR 0018 D9 は `build --html` のファイル自体を「Slidev・VitePress・自分の HTML に埋め込むための部品」としている。そのため、文書どおりにファイルを貼る人の本文には、この行が入る。害は小さい。Chromium では本文の `<meta>` は効かず残るだけで、確かめた。ただ、HTML の検査器では誤りになり、図を何枚も貼れば重なる。markdown-it では、段落の直後に空行なしで貼ると `<meta>` が `<p>` の中に入る(`<style>` は段落を割り込めるが、`<meta>` は type 7 の HTML ブロックで割り込めない)ことを確かめた。README はこのことに触れていない | README の 1 文に「ほかのページに貼るときは、先頭の 1 行を除いてよい(残してもブラウザは無視する)」と足す。コードは変えなくてよい |
| n1 | Nit | `test/cli.test.ts:76` | 検査は `--id-prefix` の試験の中にあり、読み戻して書き直したあとのファイルを見ている。`--id-prefix` なしの `build --html` を直接は見ていない(同じ `finishBuild` を通るので、今は同じ結果) | 気になるなら試験名に「and the .html starts with a charset」を足す。または `--id-prefix` なしの `build --html` で 1 行の検査を足す |
| n2 | Nit | `build-diagram.ts:253` | `--id-prefix auto` は本文のハッシュで接頭辞を決めるので、`.html` の自動の接頭辞が、この PR の前と一度だけ変わる(SVG と `.html` の接頭辞は前から別)。`auto` で作った `.html` の id を外から参照している人だけが影響を受ける | 直さなくてよい。気になるなら PR 本文に 1 行書く |

## 結論

Blocker 0・Major 0・Minor 2・Nit 2。直す場所は正しく、ほかに直し漏れの出力も無い。m1(ADR 0006 と README の置き場所)と m2(埋め込むときの 1 文)は文書だけの修正なので、直したらマージしてよい。2 回目のレビューは要らない。
