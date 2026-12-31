# svg-diagram

文書（仕様書・設計書）に入れる図を、宣言的な DSL で作るツール。構成図、フロー、スイムレーン、シーケンス図、表、**画面のワイヤーフレームと画面遷移図**に対応する。
レイアウト、重なり、コントラスト、ルール（WCAG・凡例・線の交差・幅）の検査まで自動で行う。SVG を手で描かず、ソース（`*.ts`。`*.mjs` も可）を直して再生成する。

スマホや本文の幅に合わせる図は [Web ページに貼る小さな図](#web-ページに貼る小さな図) を参照。

![在庫管理アプリのワイヤーフレーム（例）](examples/out/inventory-wireframe.svg)

## 導入

Node.js 22.18 以上と pnpm が必要。Node.js が 22.18 より古い場合、`svg-diagram` は現在のバージョンを表示し、終了コード 2 で止まる。

Linux・macOS・Windows で動く。Windows では PowerShell(pwsh と Windows PowerShell 5.1)と cmd から打てる(bash は要らない)。CI でパッケージを空の案件に入れ、3 つの OS でコマンドを打って確かめている(`.github/workflows/package.yml`)。

### 案件のリポジトリに入れる（推奨）

npm パッケージとして配る（コンパイル済みの `dist/`＝JS と型定義が入っている）。`pnpm add` だけで入り、ブラウザのダウンロードはない。リリースタグ（`dist/` 入り）からも入る: `github:cuzic/svg-diagram#vX.Y.Z`。

    pnpm add -D typescript @types/node svg-diagram
    pnpm exec svg-diagram init          # package.json に "type": "module"、tsconfig.jsonを用意
    pnpm exec svg-diagram typecheck     # 図のソースを型検査（案件側の tsc を使う。なければ clone 版のこのツール自身の typescript）
    pnpm exec svg-diagram build diagrams/*.ts

**グローバルに入れて使う場合**（`~/.local/bin/svg-diagram` のように、案件に `svg-diagram` を入れない）も `svg-diagram typecheck` は動く。tsconfig.json がない案件でも、`svg-diagram init` が書くのと同じ既定の設定（`diagrams/**/*.ts`）で動く。コンパイラは案件の `typescript`、なければこのツール自身の `typescript`（clone で `pnpm install` した版にだけある）、それもなければ PATH 上の `tsc`（`pnpm add -g typescript`）を使い、案件に `svg-diagram` や `@types/node` がなければ、一時的な tsconfig（`.svg-diagram-tsconfig.<pid>-<乱数>.json`、終了時に消える。並列に走らせても互いに干渉しない。案件の tsconfig を `extends` する）でこのツール自身の型定義へ向ける。手で書くなら、案件の `tsconfig.json` の `compilerOptions` に `"paths": {"svg-diagram": ["<このツールの場所>/lib/dsl.ts"]}` を足す（パッケージ版は `dist/lib/dsl.d.ts`）。

**ブラウザ（`playwright-chromium`）は要らない。** レイアウト、`build`（lint を含む）、`check`、`lint`、`show`、`preview`、`contact`、`renderSource` は、どれもブラウザなしで動く（文字幅はフォントファイルから、描画は resvg、描画後の検査は SVG の幾何から）。ブラウザが要るのは、実ブラウザで確かめたいときだけで、`pnpm add -D playwright-chromium`（pnpm 10 以降は `pnpm approve-builds` も）と `pnpm exec playwright install chromium` で足す: `lint --engine browser`、`show` / `preview` / `contact` の `--engine chromium`、`"measure": "chromium"`、`diagram({slide})` の空き寸法の実測（Slidev のテーマが実際に空ける余白を測る）。
CI で「SVG が最新か」だけ見るなら `svg-diagram check --drift diagrams/*.ts`（ソースのハッシュと SVG の埋め込み情報を比べるだけ。`--rebuild` を付けても、ブラウザは要らない）。

### 開発（このリポジトリ）

    git clone https://github.com/cuzic/svg-diagram.git
    cd svg-diagram
    pnpm install
    ln -s "$PWD/bin/svg-diagram.js" ~/.local/bin/svg-diagram   # dist/ が無ければ .ts を直接実行する

リリース: `package.json` の version を上げてから `pnpm release`（`dist/` を含むコミットにタグ `vX.Y.Z` を付ける。push は手動。そのコミットは main に入れない）。

**たくさんの図を作るとき**は、ソースを 1 回の呼び出しにまとめる（`svg-diagram build diagrams/*.ts --out-dir public/svg`）。文字幅の測定と lint の描画を、1 つのブラウザで済ませる（ソースごとに呼ぶと、そのたびにブラウザを起動して遅い）。
反復の作業中は `--no-lint` で lint を省ける（仕上げの build や `svg-diagram check` で通す）。
`--stale` を付けると、SVG が今のソース・ツールの版・`.svg-diagram.json` から作られたものならスキップする。判定に使うのは SVG に埋め込んだ生成元の情報（ソース・import しているローカルファイル・ツールの版・設定の各ハッシュ）。共通部品を直せば、それを使う図は古いと判定される。import は静的に読むだけなので、相対パスの import だけが対象（`tsconfig` の `paths` の別名や、変数で組み立てた `import()` は追えない。後者は build が警告する）。

**部品とソースの位置の地図（ADR 0072 D6）**: `svg-diagram build flow.ts --locations flow.locations.json` は、SVG と一緒に位置の地図を JSON で書く。複数のソースには `--locations-dir DIR` を使う。各ソースの拡張子を外した名前で `DIR/<name>.locations.json` を書く。`--stale` で SVG が最新でも、地図が無い、`provenance` が今のソースと合わない、または地図が `issues` を持つ場合は、地図を作り直す。

地図には `version: 1`、ソースのパス `source`、生成元の `provenance: {sourceSha256, depsSha256, tool, configSha256?, noSourceLine?}`、SVG の `width` と `height`、`diagram`、`parts`、`connects` がある。`provenance` はソースとローカルの依存ファイルのハッシュ、`svg-diagram` の版を持つ。設定ファイルがあれば `configSha256` にそのハッシュ、`--no-source-line` を使ったときは `noSourceLine: true` を記録する。SVG と地図の鮮度判定は同じ値を比べる。`source` と各 `loc.file` は地図のあるディレクトリからの相対パス。`diagram.loc` は `diagram()` の位置。

部品はレイアウト順に並び、各項目に `loc: {file, line, column}`（行と桁は 1 始まり）、`kind`、`label`、SVG の `viewBox` 座標の `rect: {x, y, w, h}` を持つ。箱・グループ・ノードなどの四角い枠、ガントの棒、`screens()` の画面枠と状態マトリクスのセル枠は、SVG に描く四角と同じ座標を持つ。該当する項目には呼び出し元の `via`、ノード名の `node`（スコープがあれば `scope.id`）、表示段階の `reveal` と `until` が付く。メインの SVG は最終段階を描く。最終段階で消えている部品と接続には `final: false` が付く。グループの題名や `areas()` のセルを包む部品には `generated: true` が付き、`loc` は元の呼び出しを指す。接続は `kind: "connect"` で、`rect` は線とラベルを囲み、`segments` に `[x1, y1, x2, y2]` を並べる。ソース位置が解けた部品と接続だけを収録する。

レイアウト検査に失敗した場合も、地図に `check --format json` の `layout` と同じ形の `issues` を入れてから終了コード 1 を返す。ソースの読み込みや `define()` が失敗した場合は、前回の地図を削除する。`build()` の戻り値からは、列挙されない `laidOut` プロパティで描画に使ったレイアウトを読める。

**ビルドが失敗したとき（古い SVG）**: `build` は、失敗しても既存の SVG（`.html`、`name.revealN.svg` も）を**消さず、書き換えない**。出力先には手で置いた SVG や他のツールの SVG があり、`<img src>` で参照されていることもあるので、削除はしない。そのため前回の成功時の SVG がそのまま残る。失敗した出力が**そのソース自身の前回の出力**（SVG に埋め込んだ `source` が一致する）なら、`✗` の行の次に `⚠ 前回の svg/flow.svg が残っている(ソースと一致しない古い絵)` を出す。手置きの SVG や別のソース由来の SVG、初回の失敗では出ない。
`lint-svg --strict` で落ちた `build` は exit 1 を返すが、その SVG は**新しい内容で既に書かれている**（古い絵ではない）。直すまで、`--no-lint` なしの `build` は exit 1 のまま。スクリプトから使い、誤り（error）だけで失敗にしたいときは `--fail-on error` を付ける（advisory の指摘は表示するが、exit 0 にする。既定は `--fail-on advisory`）。
**古さの警告**: `svg-diagram preview x.svg` と `show x.svg` は、SVG の生成元の情報（`<metadata id="svg-diagram">` のソースと import 先のハッシュ。ファイルの時刻は使わない）を今のソースと比べ、違えば古いと警告する（stderr に理由と `svg-diagram build <ソース>` の直し方。`preview` は stdout の `wrote ...` の行にも ` (古い: ソースが変わっている)` を足し、PNG の上端に赤い帯を描く。`show` は `--png` のときだけ帯）。ソースが見つからない SVG と、メタデータのない SVG（手置き・他ツール）は判定しない。exit code は 0 のまま。`--no-stale-banner`（`preview` のみ）で帯だけ消せる。`--require-fresh` を付けると古いときに exit 1（CI やエージェントの自動手順用）。SVG ファイルは書き換えない。

`svg-diagram preview` / `contact` / `show` は SVG をブラウザなしで描く（Rust 製の resvg。フォントは、文字幅の測定に使うのと同じファイルを、その図で使う字だけに切り詰めて渡す。resvg は描くたびにフォントを丸ごと解析し直すので、14MB の日本語フォントだと 1 枚 3 秒かかるが、切り詰めると 50〜100ms で、画素は同じ）。`--engine chromium` を付けると、実ブラウザが `<img>` として描いた絵になる（`playwright-chromium` が要る）。resvg が読めない環境（ビルド済みバイナリがない）では、`--engine` を省くと自動でブラウザに切り替わる。
`svg-diagram show` は人が端末で見るためのコマンド（Windows Terminal 1.22 以降、WezTerm、foot など sixel 対応の端末）。文書の `<img>` と同じ読み方（XML）で描くので、整形式でない SVG はエラーになる。`.ts` は検証に落ちても描き、問題を stderr に出して終了コード 1 にする。tmux 3.4 未満は sixel を通さないので、`--passthrough`（`set -g allow-passthrough on` が要る）か `--png FILE` を使う。端末のない環境（エージェントなど）は `--png FILE` で書いて画像として読む。
`canvas.minText` を 14 未満に下げた図は、`build` が書き出すたびに標準エラーへ 1 行出す（`⚠ svg/x.svg: 文字の下限を 10px に下げている(fontFloor 10。投影には向かない)`。ビルドは失敗しない。`lint-svg` のお知らせは、`build` が呼ぶときは終了コード 0 で捨てられるので、別に出す）。`build` が `lint-svg` を呼ぶときは、自分が読んだ `.svg-diagram.json` を `--config` で渡すので、出力先の近くに別の設定があっても、許可が食い違わない。詳しくは「スライド 1 枚のキャンバス」と「共通設定」。
動作確認: `pnpm test`、`svg-diagram build examples/inventory-wireframe.ts --out /tmp/x.svg`。

**複数の図をまとめて見る（`svg-diagram deck`）**: `svg-diagram deck a.ts b.svg --out deck.html` は、複数の図を、前へ・次へで見られる 1 つの自己完結 HTML にする（`--out` の既定は `deck.html`）。人が見る・人に渡す用の完成品で、図 1 枚の断片を書く `build --html` や、文書に埋める `md` の代わりではない。`build --html` のファイルは断片だが、単体で開いても日本語が化けないよう、先頭に `<meta charset="utf-8">` を書く（`renderDiagram(d, {html: true})` の `html` や `md --html` の埋め込みには付けない）。ほかのページに貼るときは、この 1 行を除いてよい（残してもブラウザは無視する）。
- 入力は `.ts` と `.svg` を混ぜてよく、**引数の順がスライドの順**。`.ts` はメモリ上で描く（中間ファイルを作らない）。`deck` は `lint-svg` を走らせない: `build` / `check` を通した図を見る道で、検査の代わりではない。
- `--title TEXT` は文書の題、`--cols N`（1 以上の整数）は一覧の列数（既定は幅で自動）、`--csp` は `style-src` / `script-src` を SHA-256 で名指しする `<meta http-equiv="Content-Security-Policy">` を埋める（既定は出さない）。`--render svg` が既定で、`--render html` はまだない（終了コード 2）。
- 操作: `←` `→` / `PageUp` `PageDown` / `Space`（`Shift+Space` で戻る）/ `Home` `End`、`g` で一覧（`Esc` で閉じる。一覧は SVG を複製せず、同じ図を格子に縮める。縮小のボタンで 1 枚に移る）、`z` または図のクリックで等倍（一覧では効かない）。`input` や `Ctrl` / `Alt` / `Meta` 付きのキー、ボタン・リンクにフォーカスがある間の `Space` は奪わない。
- URL ハッシュで 1 枚を指せる: `#3`（1 始まり）、`#<名前>`（拡張子を除いたファイル名）、`#grid`（一覧）。スライドの読み上げ名と一覧のボタンの名前は、図の `<title>`（文書向けの図）、なければファイル名。移動のたびに `replaceState` で更新する（戻るボタンで 1 枚ずつ遡らない）。
- 印刷は 1 枚 1 ページ（`@page` の大きさは最大の図の論理サイズ）で、枠・ボタン・一覧は出ない。JS が使えなくても（無効、または CSP で止まったとき）全スライドが縦に並んで読める。ビューアの枠はダーク設定に追従し、図は図自身の `appearance` に従う。
- 外部への参照は出さない（外部 URL の `<image>` などは `⚠` の warning）。図の id は `s<番号>-<名前>-…` になり、`<metadata>`（ソースのパスとハッシュ）は取り除く。同じ入力から同じバイト列になる（CI で差分を見られる）。
- **1 つでも入力が失敗**（検証、`define` / レイアウトの例外、壊れた XML、ファイルなし）したら、失敗を全部表示して**何も書かず**終了コード 1。既存の `deck.html` は削除も書き換えもせず、前回の deck なら「the previous deck.html is still there, untouched」と知らせる。使い方の誤り（入力なし、未知の旗、`--cols` が整数でない、`.ts` / `.svg` 以外）は終了コード 2。
- まだない（第 2 段）: `--lazy`（大きい図の遅延描画）、全画面（`f`）、図ごとの名前付き `@page`、`--render html`、reveal の段階表示（最終の段階だけを見せる）。

**デッキを発表する（`svg-diagram serve`）**: `svg-diagram serve deck.json` は、`pptx-deck` と同じデッキ（ADR 0055）をブラウザで見せるサーバーを立ち上げる（ADR 0056）。

- スライドは 1 枚の SVG で、文字はすべて輪郭にする（どの端末でも同じ見た目。配置は .pptx と同じ）。輪郭はフォントのファイルから作るので、`.svg-diagram.json` の `fonts` か fontconfig でフォントが見つからなければ、何が足りないかを出して止まる。
- **図の問題はデッキの誤り**(`serve` / `site` / `pptx-deck` / エッジの書き出しのすべて。ADR 0056 の追記): 図が `check` で「問題」になるもの(コマのはみ出し、`comic-band-narrow` など)は、そのスライドの誤りになり、描かれず、ファイルも書かれない(`slides[i].figure: …`)。警告は知らせるだけ。
- 端末に出る URL は 2 つ。`/`（聴き手）と、`/presenter#token=…`（発表者。人に渡さない）。発表者の画面で → / ← などを押すと、**つないでいる全端末が同じスライドに移る**。聴き手の画面は自分では動かない。発表者の画面には、次のスライド、ノート、経過時間、時計、聴き手の数、聴き手の URL の QR、描き直しの誤りが出る。
- デッキ、パスで書いた図、`.ts` が import したファイル、`image()` の画像、`.svg-diagram.json`、フォントを監視し、保存すると描き直す。誤りがあれば前のスライドを残し、誤りは発表者の画面と端末にだけ出す。
- 既定は `127.0.0.1` だけで待ち受ける。同じ LAN の端末に見せるには `--host 0.0.0.0`（QR が出る。LAN は暗号化されないので、会場の Wi-Fi では `--publish` を勧める）。
- `--publish https://<自分の Worker>`（または `SVG_DIAGRAM_PUBLISH_ORIGIN`）と `SVG_DIAGRAM_PUBLISH_TOKEN` で、自分の Cloudflare にデプロイした Worker に送る。手元のサーバーは立ち上げず、保存するたびに送る。Worker のデプロイと設定は `worker/README.md`。
- **表紙**（`pptx-deck` も同じ。ADR 0066）: スライドに `"layout": "cover"` を書くと、`event`（会・シリーズの名前）・`title`・`lead`（副題）・`date`・`presenter` を大きく中央にそろえて描く。`date` と `presenter` は書いたとおりに描く（「2026年11月27日」でも「2026-11-27」でもよい）。表紙は `title` が要り（2 行以上になる題名は、語の途中で割らない範囲で、最後の行が短く落ちないよう、行の長さをそろえて折り返す。ふつうのスライドの見出しも同じ。`title` に `\n` を書くとそこで必ず改行する）、`figure`・`columns`・`areas`・`cols`・`rows`・`cells`・`columnScale`・`fit`・`callouts` は書けない（場所つきの誤り）。`event`・`date`・`presenter` は表紙にだけ書ける。例: `{"layout": "cover", "event": "第3回 図の描き方 勉強会", "title": "図で伝える、要件の話", "lead": "言葉だけでは伝わらないことを、図にして渡す。", "date": "2026年12月4日", "presenter": "山田 花子"}`。
- **名前つきの領域でスライドを割り付ける `areas`**（`pptx-deck` / `serve` / `site` も同じ。ADR 0096 D1）: `figure` や `columns` の代わりに、CSS の grid-template-areas と同じ書き方で、スライドを名前つきの領域に分けて、図や短い文を置ける。`"areas": ["main side", "strip strip"]` は行ごとの文字列で、空白で区切った名前が 1 マス（`.` は空き）。同じ名前のマスは長方形でつながっていれば、列や行をまたぐ 1 つの領域になる。`cols`（列の幅の比、例 `[7, 3]`。既定は等分）と `rows`（行の高さの比か `"auto"`）で大きさを決める。`cells` は領域ごとに 1 つ、`{"area": "main", "figure": {…}}` か `{"area": "strip", "text": "・一つ目\n・二つ目"}` を書き（`caption` も書ける）、書いた順に読み上げ・PowerPoint の図形の順になる。`rows` を書かないと、その行にだけ収まる文のマスしかない行は `"auto"`（文の高さ）、ほかの行は残りを等分する。図はマスの上端にそろえて左右の中央に置き、マスの大きさに合わせて描く（段と同じ。`columnScale: "same"` で図を同じ倍率にそろえる）。列も行も 12 まで、マスは 8 つまで、図のマスは 4 つまで。誤りは `slides[i].cells[k]`・`slides[i].areas`・`slides[i].rows[r]` の場所で出る（名前の無いマス、領域の無い名前、長方形でない領域、`"auto"` の行に図だけがあるとき、など）。`"auto"` の行の文が高すぎて、ほかの行が 48px 未満になるとき（すべての行が `"auto"` なら、文がスライドからはみ出すとき）は、足りない高さを添えて `slides[i].rows` の誤りになり、描かれない。ただし、すべての行が `"auto"` で、はみ出す分を吸える行のいちばん背の高いマスが一覧（`list`）なら、その一覧が入らない項目を `slides[i].cells[k].list[m]` で言う（ADR 0127）。`areas` は `figure` / `columns` と一緒に書けず、表紙にも書けない。`columns` はそのまま使える。例: `{"title": "全体と内訳", "areas": ["main side", "strip strip"], "cols": [7, 3], "cells": [{"area": "main", "figure": {…}}, {"area": "side", "caption": "内訳", "figure": {…}}, {"area": "strip", "text": "・ひとこと"}]}`。
- **段とセルの一覧 `list`**（`pptx-deck` / `serve` / `site` / MCP の `export_deck_pptx` も同じ。ADR 0127）: 段（`columns[j]`）とセル（`cells[k]`）に、`figure`・`text` の代わりに `list` を書くと、箇条書きを見出しと説明・強調・入れ子で描き分ける（`figure`・`text`・`list` のちょうど 1 つ。2 つ書くと `has both text and list` などの誤り）。項目は 16 個まで、文字列（今の `・` の 1 行と同じに描く。頭の `・`・`- ` は取る。120 字まで）か `{"head": "見出し", "text": "説明"}`（見出しは 19px の太字、説明はその下に 16px の灰色。どちらか 1 つは要る）。`"emphasis": true` の行は、`callouts` と同じ色の帯（左に青い棒）に 19px の太字で、帯の幅は文字の幅（段の幅で折り返すときだけ段の幅）。`"sub": ["子", …]` は 1 字下げた 16px の入れ子（6 つまで、1 段だけ）。段・セルの `"numbered": true` で、行に `1` `2` … を振る（強調の行と、数字・時・流れ・チップは数えない。`list` の無い段に書くと誤り）。項目の間は 10px、文字列の項目どうしは今の `text` と同じ 4px。段に入らなければ `slides[i].columns[j].list[k]: the text does not fit the column: shorten the items or split the list into two slides`（セルでは cell）。スライドの代替の文字・表記の揺れの検査は、一覧を「・見出し: 説明」の平文として読む。PowerPoint では項目の見出し・説明・帯がそれぞれ 1 つの図形（`list head`・`list text`・`list band`・`list bar` など。グループにしない）。今の `text` の描き方は変えない。検査（情報。デッキの `accept` で許容できる）: `deck-list-many`（警告。項目が 7 つ以上）、`deck-list-long`（見出し 16 字・説明や文字列の行 50 字・入れ子の行 30 字を超える。空白を除いた字数）、`deck-list-emphasis-many`（警告。1 枚に強調が 2 つ以上）、`deck-list-emphasis-long`（強調の行が 40 字超）、`deck-text-wall`（`list` でない `text` の段・セルが 7 行以上か、1 行が 60 字超。`list` への案内）、`text-two-sentences` は一覧の項目にも当たる。項目の種類はほかに 4 つ（1 項目に 1 種類。2 つ書くと `has both stat and when: write one kind per item` の誤り）: `{"stat": "120", "unit": "社", "text": "研修を担当"}` は 40px の青い太字の数字（10 字まで。単位は 19px で数字と同じ基線、説明は下に 16px）で、続く数字の項目は横に 4 つまでのタイル。`{"when": "2011", "head": "…", "text": "…"}` は 19px の青い太字の時（年・時刻。12 字まで）を左の列に、続く時の項目は列の幅をそろえる（`head`・`text` のどちらかは要る）。`{"flow": ["集める", "決める"], "head": "…"}` は角の丸い枠（2〜8 個、各 20 字）を `→` でつなぐ流れ、`{"chips": ["中小企業診断士", …], "head": "資格"}` は丸い札（1〜16 個、各 24 字）。流れと札は段の幅で次の行へ折り返し、1 つの語が段より広ければ入らない誤り。PowerPoint では角の丸い四角（`list flow`・`list chip`）と 1px の線。検査（情報）: `deck-list-stat-text`（警告。数字の欄に数字が 1 つも無い）、`deck-list-stat-many`（数字が 5 つ以上続く）、`deck-list-flow-long`（流れが 6 段以上）、`deck-list-when-many`（時が 7 つ以上続く）、`deck-list-chips-many`（札が 11 個以上）。MCP の `render_deck` はスライドの図だけを描くので、一覧は `export_deck_pptx` の .pptx で見る。例: `examples/lists-deck.json`。
- **部・節と道しるべ**（`pptx-deck`・`serve`・`site` で同じ。ADR 0097）: デッキに `sections`（部 → コマ → 問い のように 3 階層まで。各節は `id`・`title`・`short`（道しるべに出す短い名前）・`appendix`（`true` で付録。`deck-table-heavy` で数えない））を書き、スライドに `"section": "<id>"` を書くと、スライドの右上の余白に「第 4 部 › コマ 6 › 問 4」を小さく出す。`section` はその後のスライドにも引き継ぐ（次に別の `section` を書くまで）。表紙と `"breadcrumb": false` のスライドには出さない。デッキの `breadcrumb` で、出す階層（`"levels": [1, 2]`）、出さない（`"show": false`）、今の部の中の進み具合の帯（`"progress": true`、スライドの上の端の細い帯）を選べる。道しるべは本文と同じく輪郭の文字で描き、長すぎると外側の名前を「…」にする。上の余白に置くので、見出し・図の位置は変わらない。例: `{"sections": [{"id": "p4", "title": "第 4 部 テストで縛る", "short": "第 4 部", "sections": [{"id": "k6", "title": "コマ 6 受け入れテスト", "short": "コマ 6"}]}], "breadcrumb": {"progress": true}, "slides": [{"title": "…", "section": "k6"}]}`。
- **全体の地図・現在地**（ADR 0098）: スライドに `"map": {}` と書くと、図の代わりに `sections` から作った地図を描く（部の並びの chevron で今の部を強調し、後の部は `muted`。`"detail": "chapters"` で今の部の節を「済・いまここ・これから」の表に、`"questions"` で今の節の問いを「答えた・いまここ・まだ」の表にする。問いの状態はスライドの並びで決まる）。`{"layout": "here", "section": "p4"}` は「現在地」のスライドで、題は節の `title`、リードは節の `question`、図は地図、強調の枠は節の `receives`（前から受け取るもの）と `passes`（次へ渡すもの）。どれもスライドに書けばそちらを使う。
- **問い → 答え**（ADR 0099）: `{"layout": "question", "question": "どこまで書けば足りるか", "answer": "仕様の例が、全部機械で判定できるまで。"}` と書くと、問いを見出しの場所に、答えをその下に大きく太字・青で描き、講師メモの頭に「問い: …」を入れる。図・段・強調の枠・出典は、ふつうのスライドと同じに書ける。問いのスライドには `title`・`lead` を書かない（場所つきの誤り）。
- **議題の項目と一覧の表**（ADR 0110）: デッキに項目の種類 `itemKinds`（`{"id": "discussion", "title": "協議事項", "prefix": "K"}`）と項目 `items`（`{"id": "route", "kind": "discussion", "title": "配送の時間帯の見直し", "owner": "物流チーム", "due": "1 月末"}`。`label` で番号を手で決められる）を一度だけ書き、スライドに `"item": "route"` を書くと、題の頭に番号を付ける（「K1 配送の時間帯の見直し」。題を書かなければ項目の `title`）。番号は種類ごとに、項目の最初のスライドの順で K1, K2, … と振るので、スライドを並べ替えると番号もついてくる。スライドに `"map": {"items": "discussion"}`（種類のリストも可）と書くと、図の代わりに一覧の表（番号・項目・区分・担当・期限・ページ）を描く。ページは項目の最初のスライドの番号（表紙も 1 枚と数える。.pptx のスライド番号と `serve` の `#n` と同じ）。デッキにない項目・種類、番号の重複、題に番号を書いたスライド、スライドにも表にも出ない項目は、場所つきの誤り。
- **項目の状態**（ADR 0116）: 項目に `"status": {"label": "承認済", "tone": "new"}` と書くか、種類に `"statuses": [{"id": "ok", "label": "承認済", "tone": "new"}]` を書いて項目に `"status": "ok"` と書くと、一覧の表に「状態」の列を足し、表のセルの札（ADR 0114）で描く。`label` は 12 字まで、`tone` は箱のトーン（`c1`〜`c6` も可）。状態のある項目が表にないときは列を出さない。状態のない行は「—」。札の言葉は 2〜6 字ほどの短いものを勧める（長い札は列を広げ、それでも折り返す）。絵文字は書けない。種類にない状態の名前は場所つきの誤り。
- **`.ts` の名前付き export を図にする**（`pptx-deck` / `slides` / `serve` / `site` も同じ。ADR 0148）: デッキの `figure`（スライド・`columns[j]`・`cells[k]`）に `"figure": "figs/plan.ts#overview"` と書くと、`plan.ts` の `export function overview() { return diagram(...) }` を描く（`#` が無ければ今と同じ既定の export）。1 つの `.ts` に同じデータから描く図をいくつも置ける。名前は関数の名前の形（`plan.ts#a-b` などは読む前に誤り）。受けるのは引数なしで `diagram()` を返す関数だけで、名前が無い・関数でない・図を返さないときは、そのスライドの誤りが直し方を言う（`✗ …/plan.ts#overvew: "overvew" という export が無い。関数の export: detail, overview（…）`）。デッキの JSON だけの書き方で、`build`・`check`・`slides plan.ts` などは今までどおり既定の export だけを描く（`check plan.ts` は名前付きの図を検査しない。デッキを描くときにスライドごとに検査する）。例: `examples/highlight-table-named-deck.json`。
- **スライド間の参照とページ番号**（ADR 0111）: スライドに `"id": "data"`（英数字・`_`・`-`・`.`）を付け、デッキのどの文字（題・リード・強調の枠・段やセルの文字・出典・メモ・図の中の表のセルやラベル・節や項目の文字）にも `{ref:data}` と書くと、そのスライドのページ「p.12」に置き換わる（表紙も 1 枚と数える。並べ替えても合う）。形はデッキの `refFormat`（例 `"{page} ページ"`）で変えられる。ない `id`・閉じていない `{ref:`・`id` の重複は、書いた場所つきの誤り。長さなどの検証は、置き換えた後の文字で行う。参照か一覧の表（ADR 0110）のあるデッキでは、表紙を除く各スライドの右下の余白にページ番号を描く（.pptx ではスライド番号のフィールド）。`"pageNumbers": true / false` でどちらにも決められる。`.ts` の図の中は置き換えず、`check` が警告 `ref-in-figure` を出す。要点の図と表の全体を同じデータの 2 つの `.ts` で描き、付録の表と `{ref:}` で行き来する例は `examples/highlight-table-deck.json`。
- **スライドの `callouts` は文字列でも書ける**（`pptx-deck` / `serve` / `site` も同じ）: `{"label": "足す一文：", "text": "本文"}` の代わりに `"足す一文：本文"` と書ける。callout には `label` があるので、文字列は最初の `": "`（半角のコロンと空白）か全角の `：` で `label`（コロンまで。半角は後ろの空白も。ラベルと本文はつないで描く）と `text` に分ける。次のときは分けず、全体が `text`: 区切りが無い、片側が空、`label` が 60 字を超える、空白の無い半角のコロン（`12:30`）、両側が数字の全角 `：`（`１２：３０`）。分けたくないときはオブジェクト `{"text": "…"}` で書く。分けたあとの上限（`label` 60 字・`text` 300 字・3 つまで）はオブジェクトと同じで、文字列の誤りは `callouts[j]` の場所で、文字列として読んだことを添えて言う（`pptx-deck` / `serve` / `site` / MCP とも）。MCP プラグインの `render_deck` の説明（「label と text」の書き方）は、プラグインがこの版に上げるときに合わせる。

- **デッキ全体の検査と `accept`**（`pptx-deck` / `serve` / `site` / エッジの書き出し。ADR 0095 C5・C6・D1）: 図を描いたあと、デッキ全体を 1 回だけ検査し、知らせる（情報。描くのは止めない）。`deck-title-polite`（表紙以外のタイトルが「です・ます」で終わる）、`deck-title-label`（タイトルが「課題：」のような 10 字以内のラベルとコロンで始まる。「10:30」のような数字の間のコロンは除く）、`deck-callout-repeats-title`（強調の枠が、空白と句読点を除いてタイトルと同じか、タイトルを含む）。図を読む検査（JSON の図だけ。`.ts` の図のスライドは判定しない）: `deck-chart-no-message`（警告。チャートの部品のスライドに、結論の文のタイトル・`lead`・`callouts`・文の段のどれも無い。「〜の推移」「〜の比較」のような図の名前のタイトルは結論の文と見なさない。英語のタイトルは判定しない）、`deck-title-count`（「3 つのポイント」のように中身の個数を先に示すタイトル）と `deck-title-count-mismatch`（警告。その数と、図がただ 1 つの `steps`・`chevron`・`pyramid` の項目数が違う）、`deck-same-form`（図のある本文のスライドが 6 枚以上あり、その 6 割以上が同じ見せ方（部品の並び。段・セルは列ごと）。比べるための繰り返しなら `accept` に理由を書く）。文を読むもの: `text-two-sentences`（情報。デッキの JSON の図の 1 つの箱に「。」「！」「？」で区切った 2 文以上。かぎ括弧と丸括弧の中は数えない。スライドの `lead`・`notes`・`source` と漫画の吹き出しは対象外）、`deck-term-variant`（警告。カタカナ語の長音や英字の大小の表記が、スライドをまたいで揺れている。タイトル・`lead`・`callouts`・図の文字を合わせて見る。1 枚の中だけの揺れは図の `term-variant` に任せる）。`deck-table-heavy`（警告。ADR 0095 D33: 表だけのスライドが 3 枚続くか、図のスライド 6 枚以上のうち 4 割以上が表だけ。値はデッキの `tableHeavy: {run, share}` で変える。`sections` の節に `"appendix": true` を付けると、その節と中の節のスライドは数えない。JSON の図だけを読み、`.ts` の図のスライドは数えない。要点の図と付録の表を `{ref:}` でつなぐ例は `examples/highlight-table-deck.json`）。`pptx-deck` は `⚠ [規則] 場所: 文`、`serve` / `site` は警告に `[規則] ` を付けて出し、エッジの書き出しは結果の `findings` と、表紙を除くタイトルを順に並べた `outline` に入れる。デッキと図の JSON の最上位に `"accept": {"規則id": "理由"}` を書くと、その指摘を消さずに情報に下げ、理由を添える。デッキの `accept` は、デッキの規則はデッキに、それ以外の id は各図に効く（図の `accept` が勝つ。`.ts` の図にも渡る）。`.svg-diagram.json` の `accept` にもデッキの規則を書ける。どの規則でもない id は誤りにせず、情報 `accept-unknown-rule` で知らせる（全部入りの描画のとき。`pptx-deck` などの JSON の図は部品を選んで描くので出ない）。
- **脚注 `source`**（`pptx-deck` / `serve` / `site` も同じ。ADR 0055 D1 の追記）: スライドの `source` は 800 字まで（以前は 300 字）。調査の種類・標本の大きさ・指標と向き・信頼区間・用語の定義のように長い脚注は、そのまま書ける。長い脚注は、今までと同じ小さい文字（13px）のまま下の端で折り返し、増えた行の分だけ図の置き場が縮む（箱の高さは行数で決まるので、PPTX の脚注の箱も伸びる）。図の文字が 9pt を下回るほど縮めば、いつもの「smallest text」の警告が出る。折り返しが 12 行を超えると、そのスライドの誤り（`slides[i].source: the source (N characters) wraps to M lines …`）になり、描かれない。脚注を短くするか、詳細をノートへ移す。
- **図の文字が小さいときの警告**（`pptx-deck` / `serve` / `site` も同じ。ADR 0085 D1）: スライドに置いた図のいちばん小さい文字が、スライド上で **14px 未満**（約 10.5pt。倍率 1 のときの図の文字の大きさ）になると、`slides[i].figure: figure text is ~Npx on the slide (under 14px, …)` の警告が出る（描画は変わらない。スライドにリードや強調の枠があるかは関係しない。段の図は `slides[i].columns[j].figure`）。9pt 未満まで縮んだ図には、**この警告の代わりに**上の「smallest text」の警告だけが出る（2 つは重ならない）。直し方は図の部品で変わる。concentric・venn・cycle のように図の高さが部品で決まるものは「図の高さを増やす（強調の枠を減らす、または段に置いて本文を横に置く。すでに段の図は「強調の枠を減らす」だけ）」、行を積む部品は「項目を減らす、またはスライドを分ける」、両方が混ざった図は両方、部品の種類が分からない `.ts` の図は「図に場所を与える、項目を減らす、または分ける」という一般の文になる。MCP の `render_deck` は図を文書の図として描くので、この警告は出ない（`export_deck_pptx` は出す）。 警告には、いちばん小さい文字そのもの（「…」、30 字まで）と、9pt（または 14px）に届くには図を何 % 大きく描く必要があるか（図の幅か高さのうち効いているほうを何 % 小さくするか、置き場所を何 % 広げるか）も出す（ADR 0102）。
- **デッキの図の部品の文字を大きくする**（`pptx-deck` / `serve` / `site` も同じ。ADR 0085 D2）: スライドに置いた concentric（`labels: 'inside'`、`sectors` なし）・venn・cycle（`links` なし）の文字は、図をスライドに縮めたとき実効が約 21px（`floor(21 / 倍率)`、最大 22px）になるまで大きく描き直される。14px 未満にはしない。輪の帯・円・節の中にラベルが収まる（使える幅の 0.92 倍）最大の大きさを選び、収まらなければ 14px のまま（その場合は上の 14px 未満の警告が出うる）。図が高くなる大きさは採らない（`frame` のある cycle は枠の題も大きくなって図が高くなるので、14px のまま）。文書の図（`build`・`renderSpec`）と `.ts` の図は変わらない。MCP の `render_deck` は図を文書の図として描くので、この引き上げは受けない（`export_deck_pptx` は受ける）。
- **デッキの図には幅を書かない**（`pptx-deck` / `serve` / `site` も同じ。ADR 0106）: `fit: "fill"`（既定）のスライドは、幅を書いていない図を、マスにいちばん大きく描ける幅で組む。JSON spec の図に加えて、`diagram()` に `width`・`canvas`・`fill`・`slide` を書いていない `.ts` の図も探す（表や文の多い箱のように、幅で高さが変わる図も、横と縦がちょうど埋まる幅を選ぶ。マスが 940px より広ければ、940px より広い幅も試す）。幅を書いた図は、その幅のまま描く。`fit: "width"` のスライドは変わらない。
  - **表をスライドの幅いっぱいにする（`fit: "full"`、ADR 0147）**: スライド（またはデッキ）に `fit: "full"` を書くと、`"fill"` と同じに幅を探した後、空きの幅いっぱいの幅で図を組み直す。表の左右の線が、見出しの左端と強調の枠（`callouts`）の左右の端にそろう（x 56〜1224px。PowerPoint では x 533,400 EMU・幅 11,125,200 EMU）。文字は `"fill"` より小さくならない。幅を書いた図（spec の `width`、`diagram({width})`、`width: 'fit'`）にも効く。図の左右の余白（`pad.x`）は、書いた値に関わらず 0 にする（`.ts` の図は書いたかどうかを区別できないため。線の太さの分の 4px は残り、スライドの余白の側に出る。上下の余白は変えない）。図の spec に `"width": "full"` とは書けない（spec の `width` は 320〜940 の数だけ）。表を幅いっぱいにしたいときは、スライドに `fit: "full"` を書く。広げると高さが空きに入らない・新しい指摘が出る・配置できない図は広げずに描き、スライドに `fit: "full"` を書いたときだけ警告 `deck-full-width` を出す（デッキの `fit` から受け継いだときは出さない。デッキの `accept` で黙らせられる）。`fit: "full"` の図には、広げられなかった図にも `deck-fill-width` を出さない（広げた図は倍率を選び直すので、幅を外しても文字は大きくならない。広げられなかった図は、スライドに `fit: "full"` を書いたときだけ `deck-full-width` が出る。デッキの `fit` から受け継いだときはどちらも出ない）。行が多くて `"fill"` でも縮んで描かれる表は、広げると折り返しが減って低くなるので、空きの高さにも入る最も大きな倍率を選び直す（上限 1.5 まで。文字は `"fill"` より大きくなりうる。高さは折り返しの段で変わるので、上下に少し空きが残ることがある）。`.ts` の `canvas`・`fill`・`slide` の図は今のまま。段（`columns`）とマス（`areas`・`cells`）の図も、それぞれの段・マスの空きの幅いっぱいに広げる（段の幅の比の選び方は `"fill"` と同じ。`columnScale: "same"` では、各段で選び直した倍率のうち最も小さいものにそろえて各段を広げる）。HTML のデッキ・`serve`・`site`・`pptx-deck`・`slides`・エッジの書き出し（MCP の `export_deck_pptx`）で同じ位置になる。MCP の `render_deck` は図を文書の幅で描くので `fit` を見ない。
  - 幅を書いた図がマスを埋めていない（高さで決まって左右が 1 割以上空く、または幅がマスより広くて文字が縮む）ときは、幅を外した図でもう 1 回だけ探し、文字が 1.1 倍以上大きくなるなら警告 `deck-fill-width` を出す（ADR 0106 D5。描くのは書いた幅のまま）。`.ts` の図は「width を N にする(または書かない)と、マスをもっと埋めて描ける(文字が約 X 倍)」(N が 940 を超えるときは `maxWidth` も N にと添える。`check` / `build` の `doc-width` を出さないため)、spec の図は「width を書かないと、…」。`pptx-deck` / `serve` は標準エラー、`serve` は警告の一覧、エッジの書き出し（MCP の `render_deck`）は `warnings` に出る。幅を残す理由があれば、`.ts` の図は `diagram({accept: {'deck-fill-width': '理由'}})`、spec の図はプロジェクトの `.svg-diagram.json` の `accept` で黙らせる（info にも出さない。エッジには黙らせ方が無い）。幅を書いていない図と `fit: "width"` のスライドでは、この探索をしない。`fit: "full"` の図にも出さない（ADR 0147 追補 2026-12-29）。

- **スライドで動画を再生する**（`serve` / `site` / `pptx-deck`。ADR 0124）: `figure`（スライド・`columns[j]`・`cells[k]`）に `{"video": "media/demo.mp4", "poster": "media/demo.jpg", "title": "申請の操作の録画"}` を書く。パスはデッキのファイルからの相対で、デッキのフォルダの中（外・絶対パス・外へのシンボリックリンクは誤り）。動画は中身も確かめた `.mp4` / `.webm`、ポスターは PNG か JPEG（`.mov` は誤りで、mp4 にする ffmpeg のコマンドを添える）。`serve` と `site` は、スライドの SVG の上に、ポスターの絵と同じ位置で `<video controls preload="metadata" playsinline>` を重ねる（自動再生しない。画面ごとに再生し、発表者と聴き手で連動しない。`<video>` に焦点があるとき、スペースと左右の矢印は動画の操作で、PageDown / PageUp はスライドをめくる）。動画とポスターは中身のハッシュの名前で配る（`serve` は `/m/<hash>.mp4`、Range に答える。`site` は `<slug>/m/` に写して `slides.json` に `videos` を書く）。PNG（`site --png`）・印刷のページ・`pptx-deck` では、ポスター（無ければ灰色の板とファイル名）に「▶ 動画」の札を付けた絵になる（PowerPoint に動画は埋め込まず、ノートの先頭に「動画: ファイル名」の行を足す）。動画とポスターごとに大きさを出し、25 MiB を超えると警告する。`serve --publish` は動画のあるデッキを送らず、MCP の `render_deck` など、ファイルの無い所では `slides[i].figure.video` の誤りになる。

**複数のデッキをサイトにする（`svg-diagram site`）**: `svg-diagram site site.json --out dist`（またはデッキを並べて `svg-diagram site a/deck.json b/deck.json --out dist`）は、デッキを静的なサイトに書き出す（ADR 0067）。一覧のページと、デッキごとに `serve` の聴き手と同じ画面（発表者なし）・印刷のページ・スライドの SVG を作る。ノートは書き出さない。ネットワークには触れないので、置くのは自分で行う（Cloudflare なら `npx wrangler deploy`。手順は `docs/deck-site-deploy.md`）。 1 枚のスライドの SVG は、ほかのスライドに左右されず、スライドに書き込まれるもの（ページ番号・目次・道しるべなど）が同じなら、どのデッキで描いても同じバイト（同じファイルの名前）になる（ADR 0140 段階 1b。輪郭の文字の id の番号をフォントの決まった表で振り、デッキのどのスライドも頼んでいない文字はその場で測る。`"measure": "chromium"` では保証しない）。この版で、ほとんどのスライドのファイルの名前が一度だけ変わる（id の数字だけが変わり、絵は変わらない。次のデプロイで全部を送り直す。`serve`・`slides`・`overlay` の SVG も id の数字だけが一度変わる）。 `--png PNGDIR [--scale N]` を足すと、同じ 1 回の実行で全部のスライドを `PNGDIR/<slug>/001.png`… の PNG にも書き出す（既定 2 倍。`--out` なしなら PNG だけ。前の回の番号の PNG は消し、ほかのファイルには触れない。ADR 0100）。スライドは 1 枚ずつ描き、最後の行に全部のデッキのスライドの枚数・描いた枚数・キャッシュから使った枚数・プロセスの始まりからの時間を出す（`✓ 201 slides: 6 drawn, 195 reused from the cache (.svg-diagram-cache/site), 1.6 s`。ADR 0140）。

- 中のリンクはすべて相対なので、サイトの根でも `/slides/` の下でも動く。ページの CSP は `<meta>` に、スライドの CSP と長いキャッシュは `_headers`（Cloudflare・Netlify が読む）に入る。
- どれか 1 枚でも描けなければ何も書かない。`--keep-going` を足すと、描けないスライドを「このスライドは描けませんでした」と理由（1 行、フォルダの名前は除く）の代わりのスライドにして、残りを書く（デッキ全体が読めないときは今までどおり何も書かない）。標準エラーの最後に描けなかったスライドを並べ、終了コードは 1 のまま。`slides.json` の代わりのスライドには `"failed": true`、`manifest.json` のデッキには `failed`（1 からのスライドの番号）が付く（ADR 0134）。`dist/` は丸ごと置き換えるが、`site` が書いていないファイルがあれば止まる（足したいファイルは `site.json` の `extra`）。
- 同じ入力からは同じバイト列ができる。スライドの名前は中身のハッシュなので、デプロイでは変わったものだけが送られる。
- **スライドのキャッシュ**（ADR 0140）: 描いたスライドを作業中のフォルダの `.svg-diagram-cache/site/` に 1 枚ずつ保存し、次の回は、変わっていないスライドを描かずに使う（出力は 1 バイトも違わない）。鍵はスライドの JSON（ノートは除く）・設定・フォント（ファイルの中身も）・svg-diagram の版・作業中のフォルダ・デッキのフォルダ・`.ts` の図とそれが `./` で import するファイルで、ほかに描く間に読んだファイル（絵、`.ts` の図が読むデータ、アイコンの定義など）と、`.ts` の図が import したモジュール（`#imports`・パッケージの名前・`import()`・JSON の import・`createRequire` も。無かったファイルも）を記録して、次の回に確かめる。1 つでも変われば描き直す。受講者用と講師用のように同じスライドを持つ 2 つのデッキを、同じフォルダから順に描けば、2 つ目は違うスライドだけを描く。`--cache-dir DIR` で置き場所を変え（その下の `site/` を使う。`--out`・`--png` と重なると誤り）、`--no-cache` で読みも書きもしない。30 日使われていない項目は消す。Chromium で測るとき（`"measure": "chromium"`）は使わない（最後の行に `(cache off: Chromium measuring)`）。`import()` を変数で組む `.ts` の図のスライドは毎回描く。記録できないもの（`.ts` の図が実行の時刻・乱数・ネットワークを使う、`statSync`・`createReadStream` でファイルを読む、状態を持つ補助のモジュールなど。ADR 0140 の「限界」）があるときは `--no-cache` を付ける。`--keep-going` の代わりのスライドは保存しない。

**Markdown から使う**: 図のソースを画像として書く（`![流れ図](./diagrams/flow.diagram.ts)`。パスは Markdown ファイルからの相対）。

- **対象は `.diagram.ts` で終わるファイルだけ**で、ほかの `.ts` や外部 URL の画像には触らない。対象はソースとして `import` されて実行されるので、**信頼できない Markdown（ユーザー投稿など）には使わない**。絶対パス（`/…`、`//host/…`、`C:/…`）は拒否し、ソースは `root`（既定は作業フォルダ。`md` は `--root`）の中にあるものだけ読む。
- 出力は SVG（既定）か HTML/CSS（`build --html` と同じ。文字を選択でき、CSS から触れる）で、どのプラグインも `render: 'svg' | 'html'` で選ぶ。1 枚だけ変えるときは、画像の対象の後ろに `#html` / `#svg` を付ける（`![](flow.diagram.ts#html)`。こちらが優先）。**HTML 版は `<div>` でできているので、段落に図だけがある場合のみ**（文中の画像は、HTML を選んでいても SVG で描く。`<div>` は開いている `<p>` を閉じてしまう）。
- 画像の `alt` が図の名前（`aria-label`）になる。SVG は、ページに 2 枚置いても id が重ならないよう図ごとに接頭辞を付け、`<style>` はその図だけに効かせ、幅は本文に収める（`max-width:100%`）。
- 検査に通らない図は、既定でエラーにして止める。コードブロック（フェンス・インデント）、インラインコード、HTML コメントの中は触らない。`![alt][ref]` の参照形式は対象外。

**`svg-diagram md page.md --out out/page.md`**: ソースを描いて `out/svg/<名前>-<root からのパスのハッシュ>.svg` に書き、`![流れ図](svg/….svg)` に差し替えた普通の Markdown を出す（どの描画系でも読める。名前にハッシュを付けるので、複数のページが 1 つの `svg/` を共有しても上書きしない）。`--inline` は `<svg>` を、`--html` は HTML/CSS を Markdown に埋め込む。埋め込みは行を単独で占める図だけで、リスト・引用・表の中の `--inline` は SVG ファイルへの画像に戻し（`!` で知らせる）、`--html` はエラーにする。1 つでも失敗すれば何も書かず終了コード 1。プログラムからは `import {expandMarkdown} from 'svg-diagram/markdown'`（`{file, mode, render, root}`）。

**markdown-it**: `import svgDiagram from 'svg-diagram/markdown-it'; new MarkdownIt().use(svgDiagram, {render: 'svg'})`。図だけの段落は `<p>` に入れずブロックにする。パスはページからの相対（`env.path`、なければ `baseDir`、なければ cwd）。markdown-it の描画は同期で、図の描画は非同期なので、図は子プロセスで 1 枚ずつ描いて待つ（1 枚 1〜2 秒。`timeout` 既定 120 秒。ソース・import 先・`.svg-diagram.json`・アイコンの JSON が変わるまでキャッシュ）。図のソースが標準出力に何か書いても、結果には混ざらない。`{strict: false}` なら、検査に通らない図も描き、読めない図はページにエラーを出す。すでに描いた後に作った `.svg-diagram.json` は、次にそのソース（か import 先）を編集するまで気づかない。

**VitePress**: `.vitepress/config.ts` に `import svgDiagram from 'svg-diagram/vitepress'` と `markdown: {config: svgDiagram({render: 'html'})}`（中身は markdown-it プラグイン）。VitePress はページを Vue のテンプレートとして読み、`{{ }}` を式として評価し、`<style>` をクライアント側のビルドから落とし、ハイドレーションで DOM が食い違うので、図は Vue の `v-html` の値として出す（SSR・クライアントとも同じ文字列で、`{{ }}` は文字のまま）。図のソースと import 先・設定ファイルは VitePress の `env.includes` に登録するので、`vitepress dev` で編集するとページが描き直される（`vitepress dev` の再描画は、VitePress の監視の仕組みを読み、`createServer` で図のソースを書き換えて確かめた。`vitepress build` と、ブラウザでのハイドレーション・SPA 遷移後の見た目は実物で確認した）。`v-html` の中の文字は、VitePress のローカル検索の索引には入らない。

**remark**: `import svgDiagram from 'svg-diagram/remark'`、`unified().use(remarkParse).use(svgDiagram, {render: 'svg'}).use(remarkRehype).use(rehypeStringify)`。図は生の `html` ノードではなく本物の要素（hast。`className` `strokeWidth` など hast のプロパティ名）になるので、`allowDangerousHtml` も `rehype-raw` も要らない（`rehype-sanitize` を使うなら、svg と style を許すスキーマが要る）。図だけの段落は段落ごと置き換える。HTML 版は `<div class="svg-diagram">`。MDX・Astro・Docusaurus の remark 設定にも入る（それらでの動作は未確認）。remark の変換は非同期にできるので子プロセスは使わず同じプロセスで描き、同じプロセスでソースを編集すれば描き直す。使った図のファイルは `file.data.svgDiagramDeps` に入る。

## npm パッケージ・tsc の無い環境で使う

**JSON で図を渡す(`svg-diagram/spec`)**: `.ts` のソースはコードとして実行されるので、外部から図を受け取るサーバーには渡せない。`validateSpec()` / `specToDiagram()` は JSON を検査して、登録済みの部品を DSL に変換する。`image()`・`math()`・`slide` / `fill`・`icon` は持たない。間違いは `parts[0].nodes[2].label` のように場所つきで返る。`partCatalog()` は部品ごとの説明・スキーマ・例を返す。図は既定で文書向け(幅 940px、本文の列で等倍に見える大きさ)。スライドや画面に等倍で置く図は `"canvas": {"width": 1920, "height": 1080, "minText": 20, "fit": "content"}` と書く(`diagram({canvas})` と同じ。幅 1280〜3840・高さ 360〜2160・`minText` 14〜24、省略時は 1280×720・24px。文字・箱・間隔とグラフの目盛りなどの寸法は `minText / 14` 倍になるので、広いキャンバスに多くを載せるには `minText` を小さくする。`minText` が 24 を超えると、文字に合わせて大きくならない配置に文字が収まらない部品があるので、spec では断る。ADR 0057)。デッキ(`deck-spec`)の図は、スライドが大きさを決めるので `canvas` を書けない。Node では `svg-diagram/render` の `renderSpec(json)` が、ファイルを書かずに SVG と検査結果を返す(`lintRendering()`、`svgToPng()` も同じ入口にある)。

<a name="spec-board"></a>

**JSON で自由な図を描く(`board`)**: 型のある部品に合わない図(数個の箱と枠と、その間の矢印)は、spec の `board` で書く(ADR 0069 D4)。TS の `areas` + `group` / `box` / `caption` + `connect({via})` をそのまま組み立てるので、同じ図は TS と JSON で同じ SVG になる。型のある部品が合うなら、そちらを先に使う(比べるなら `compare` / `versus`、手順なら `flowchart` / `steps`)。

```json
{"type": "board", "areas": ["head memo convs", ". note note"], "cols": [4, 3, 4], "gap": 64,
 "nodes": [
   {"id": "head", "kind": "group", "title": "担当者の頭の中", "children": [{"title": "提出先の手引き"}, {"title": "社内ルール"}]},
   {"id": "memo", "title": "決定メモ", "body": "1枚に書き出す"},
   {"id": "convs", "kind": "group", "title": "同じ前提で始まる", "children": [{"id": "c1", "title": "今の会話"}, {"id": "c2", "title": "新しい会話"}]},
   {"id": "note", "kind": "caption", "text": "前提は 1 か所にだけ書く"}],
 "links": [{"from": "head", "to": "memo"}, {"from": "memo", "to": "c1", "via": "to"}]}
```

- `nodes` は `kind` で決まる平らなオブジェクト。`box`(既定。`title`・`body`・`lines`・`tone`・`stamp`)、`group`(`title`・`tone`・`dashed`・`valign`・`children`、中を名前の領域で置くなら `areas`・`cols`・`gap`・`rowGap`)、`caption`(`text`・`bold`・`tone`)。ほかの種類の項目を書くと `parts[0].nodes[1].text` のように場所つきで断る。
- `areas` は `areas()` のテンプレートを 1 行 1 文字列で書いたもの。最上位の node の `id` が領域の名前になる(ASCII の英字で始まる英数字・`_`・`-`)。省略すると、書いた順に 1 行に並べる(13 個以上なら `areas` が要る。文書の幅では、短い箱でも 1 行に並ぶのは 8 個ほどで、領域が 96px より細くなると「`areas` で行を分ける」と知らせる)。`areas` のある group の children も `id` が要る。`areas` のない group は children を縦に積む。group の中の group は 1 段まで(board → group → group → box)。
- `links` は同じ board の box か group だけをつなぐ(caption とほかの部品の id は誤り)。`fromSide` / `toSide` を省くと、テンプレートの位置から辺を決める: 両端を含むいちばん内側の容れ物で、左右に並ぶなら右 → 左、上下に並ぶなら下 → 上、縦に積む group では先に書いた方が上。斜めに並ぶときと、group とその中の箱をつなぐときは、辺を書く(書かないと `links[i].fromSide` で知らせる)。`via`(`from` / `to` / `both`)は `connect({via})` と同じく、端を group の枠で止める。枠で止まる端に書いた辺が相手を向いていなければ、配置の前に `links[i].fromSide` で知らせる。同じ link を 2 度書くと誤り。配置で出る `connect(a:… -> b:…)` の誤りは、その link(`parts[0].links[i]`)の場所で返る。
- 矢印の両端が同じ側なら、group とその中の箱を結ぶ場合を除き、配置に合う `loop-*` を使うか、両端を別の側にする。
- 矢印を箱の外へ回すには、下端の行が同じ箱に `route: "loop-under"`、左端か右端の列が同じ箱に `route: "loop-side"` を使う。両端は board の直下か同じ group の直下に置き、回り込む方向の範囲が離れていること(`loop-under` は列、`loop-side` は行)。前者は両端が `bottom`、後者は同じ `left` / `right`(既定は `right`)。片方の辺だけ書けば両端に使う。端は相手の方へずれ、入れ子の矢印は自動で外側の段へ回る。`via` は併用できない。
  PPTX では、回り込む矢印の端をずらした位置に保つため、箱への接続を外す。箱を動かすときは矢印も個別に動かす。
- 右端や左端で回り込む余地が足りなければ、`areas` のその側に空の列(`.`)を足す。隣の列に当たるときは `gap`、次の行に当たるときは `rowGap` を広げる。同じ board の矢印が長く重なるときや、線が回り込む矢印のラベルを通るときは、該当の `links[i].route` / `links[i].label` に誤りが出る。
- 上限は node 24(入れ子を含む)、link 40。デッキ(deck.json)の図も spec なので、`board` を書ける。

Node と Chromium だけの環境(ChatGPT の Code Interpreter など)では、`.ts` をそのまま `node` で動かし、Chromium は playwright を介さず直接動かし、文字幅と PNG は Chromium で測って描く。手順と環境変数は [docs/chatgpt-code-interpreter.md](docs/chatgpt-code-interpreter.md)。

## 会議の論点・賛否マップ（`discussionMap`）

`discussionMap(nodes, edges, {form})` は、会議で出た論点・案・理由・決定を 1 つの帯にして返す（`diagram().add()` に渡す。`svg-diagram/browser` からも使える）。ノードは `{id, kind, label, evidence?: [{id, label?}], recommended?}`、エッジは `{from, to, kind}`。

- ノードの `kind`: `issue`（論点）、`position`（案）、`argument`（理由）、`decision`（決定）、`condition`（条件）、`question`（未解決の問い）、`action`（対応）。
- エッジの `kind` は、参照する側から書く: `responds_to`（案 → 論点・問い、問い・応答・条件 → 対象、対応 → 決定）、`supports` / `objects_to`（理由 → 案・理由・決定・条件・対応）、`resolves`（決定 → 論点・問い）、`adopts`（決定 → 案。**採用した案**）、`assigns`（決定 → 対応）、`sub_issue_of`（下位の論点 → 論点）、`evidence`（ノード → 発話の ID。`label` は任意）。同じ 2 つのノードの間の線は 1 本（重ねて書いたものは最初の 1 本）。組み合わせの誤り・知らない ID・循環・どの論点にもつながらないノード・同じ相手への賛成と異議の両方は、どのエッジかを書いて止まる。
- **採用**: `adopts` で指した案が「採用」（強調色）になり、同じ論点への他の案は「見送り」（薄い色）になる。`adopts` が無ければ、どの案にも印を付けない。
- **推す案**（ADR 0115）: 案のノードに `recommended: true` を書くと、決める前の「提案する側が推す案」として、強調色の枠（地は白）と 2 行目の `案 P2 ・ 推す案` で描く。案以外のノードには書けない。決定が見た目を決め、推す案は言葉で残る: 採用されたら `案 P2 ・ 採用 ・ 推す案`（採用の色）、別の案が採用されたら `案 P2 ・ 見送り ・ 推す案`（見送りの色）。ツリーでも同じ。
- 既定（`form: 'auto'`）は**グラフ**: flowchart を左から右へ、読む順（論点 → 案 → 理由 → 反論・問い、案 → 決定 → 条件・対応）に描く。箱の 2 行目に種類を記号と言葉で書く（`論点 I1`、`案 P1 ・ 採用`、`＋ 賛成 R1（P1・P2 共通）`、`− 懸念 R2`、`− 反論 R3（R1 へ）`、`＋ 賛成 R4 ・ 反論なし`、`？ 未解決の問い Q1`、`■ 決定 D1`、`◇ 条件 C1`、`→ 対応 A1`）。複数の案に共通する理由は 1 つの箱（ある案に賛成で別の案に懸念なら `理由 R1（P1 に賛成・P2 に懸念）`）。発話参照は 2 行目の下に文字で書く（開く操作は呼び出し側）。
- グラフが描けないときは**ツリー**（mindmap）に替わる: 配置で flowchart が止まる（幅に収まらない、矢印が箱を通る）とき、またはノードが 20 個を超えるとき。内容の幅（図の幅から左右の余白を引いた幅）が 720px 以上なら枝を右へ、狭い図や右へ収まらない図は字下げの一覧にする。ツリーでは、共通の理由をそれぞれの枝に下の反論・問いごと繰り返し（`（P2 と共通）`）、決定は採用した案の下に置く。
- **グラフは図の幅を使う**（ADR 0115）: グラフの箱は、まず 200px（収まらなければ 170・140px）までで折り返して置き、図に余った幅があれば、それを列に配って箱を広げ、論点を左端に置き直す（列の箱は同じ幅。箱を高く積んだ列ほど多く配る。箱は 360px まで）。広げると折り返しが減り、図が低くなる。デッキのスライドに置く図は、`diagram({width})` を書かずにデッキの幅の探索（ADR 0106）に任せると、広い幅で描かれて文字が縮みにくい（`width: 940` を書くと、図の中の余りしか使えない）。
- `form: 'graph'` はグラフだけ（描けなければ flowchart の誤りで止まる）、`form: 'tree'` はツリーだけ。
- 形は、図が実際に置かれる幅で配置のときに決まる（グラフを試しに置いて、描けなければ取り消してツリーを置く）。そのため `contentWidth` は要らない（渡しても検査するだけ）。限界: グラフの検査は、配置が止まるか、flowchart 自身の検査（矢印が箱を通る、ラベルが箱に重なる）に当たるかだけを見る。読みにくさ（線の長さ、折り返しの多さ）は判定しない。図全体の `id` を持たないので、`diagram({spotlight})` でノードを指すことはできない（ノードの ID への `connect()` はできる）。

```ts
import {diagram, discussionMap} from 'svg-diagram';

diagram({theme: 'blue', title: '論点・賛否マップ'}).add(discussionMap(
  [{id: 'I1', kind: 'issue', label: '問い合わせ窓口をどう試すか'},
   {id: 'P1', kind: 'position', label: '既存のフォームを改修する'},
   {id: 'P2', kind: 'position', label: '専用窓口を新設する'},
   {id: 'R1', kind: 'argument', label: '引き継ぎの経緯を追いやすい', evidence: [{id: 'u-017', label: '運用担当'}]},
   {id: 'D1', kind: 'decision', label: '改修案で二週間試す'}],
  [{from: 'P1', to: 'I1', kind: 'responds_to'}, {from: 'P2', to: 'I1', kind: 'responds_to'},
   {from: 'R1', to: 'P1', kind: 'supports'}, {from: 'R1', to: 'P2', kind: 'supports'},
   {from: 'D1', to: 'P1', kind: 'adopts'}],
));
```

例は [examples/discussion-map.ts](examples/discussion-map.ts)（11 項目のグラフ）、[examples/discussion-map-narrow.ts](examples/discussion-map-narrow.ts)（同じ入力を 420px で描くとツリー）、[examples/discussion-map-large.ts](examples/discussion-map-large.ts)（25 項目のツリー）、[examples/discussion-map-recommended.ts](examples/discussion-map-recommended.ts)（決める前の 9 項目。推す案と、幅を使うグラフ）。設計は ADR 0107・0115。

## Web ページで使う(`svg-diagram/browser`)

Node もサーバーも使えない場所(単一の HTML、Artifact など)で図を描く入口。`esbuild` / `vite` で、alias もスタブもなしにそのまま束ねられる。文字幅は呼び出し側が測って渡す。`svgMeasurer()` は隠した SVG の `<text>` の `getBBox()` で測る（ブラウザが図の文字を描く箱と一致する。こちらを使う）。`await document.fonts.ready` のあとで測り、使い終わったら `measure.dispose()` で隠した SVG を消す。`canvasMeasurer()` は DOM を使わない近似で、等幅や絵文字で箱をわずかにはみ出すことがある。

```ts
import {cloud, diagram, renderInBrowser, svgMeasurer} from 'svg-diagram/browser';

const d = diagram({theme: 'blue', title: '品質とスピード'}).add(cloud({a: '成功させる', b: '品質', c: '機会', d: '検証', d2: '早く出す'}));
const {svg, verdict, xml} = await renderInBrowser(d, {measure: svgMeasurer()});
if (verdict.ok && !xml.length) document.body.innerHTML = svg;
```

- 使える部品は `svg-diagram` と同じ(`build()` / `renderDiagram()` / `checkDiagram()` を除く)。
- 使えない: `math()` と `image()`(呼ぶと理由つきで投げる)、`diagram({slide, fill})`、HTML 形式。path アイコンは `icon.use(manifest)` で渡したものだけ(絵文字はそのまま)。
- `gantt({today: 'auto'})` の日付は `renderInBrowser(d, {measure, today: '2026-10-27'})` で渡す（ライブラリは時計を読まない）。
- 検証の失敗と XML の不整合は例外ではなく結果で返る(`renderDiagram()` と同じ。`fit` も入る）。レイアウトや組み立ての誤りは投げる。
- 凡例の語は `diagram({legendLabels: {'role:de': '望む結果', 'role:injection': '打ち手', 'edge:and': '合わせて必要'}})` で変えられる(設定ファイルは読まないので、図ごとに渡す。キーは `tone:` / `role:` / `edge:` などの記法)。
- 大きさは minify で約 870KB(gzip 約 300KB)。判断の経緯は ADR 0045。

## ノードの名前を SVG に出す（`data-node`）

文字測定だけ使う場合は `svg-diagram/measure/browser` から `svgMeasurer` または `canvasMeasurer` を import できます。配置済みの図を HTML に書き出す場合は `svg-diagram/html` の `emitHtml(laidOut, {fontBox})` を使います。`fontBox` はフォントのサイズ・太さ・等幅かどうかを受け取り、アセントとディセントを返す関数です。

### 使う帯だけをバンドルする

`svg-diagram/core` の `renderBands` は、配列に渡した帯を縦に並べて SVG に描きます。帯ごとの入口は現在 `svg-diagram/bands/box`、`bands/gantt`、`bands/row`、`bands/grid`、`bands/connect`、`bands/caption`、`bands/spacer`、`bands/block-arrow`、`bands/group`、`bands/group-row`、`bands/areas`、`bands/banner`、`bands/raw`、`bands/curve`、`bands/pyramid`、`bands/chevron`、`bands/funnel`、`bands/cycle`、`bands/venn`、`bands/concentric`、`bands/emblem`、`bands/value-chain`、`bands/people`、`bands/dots`、`bands/timeline`、`bands/status`、`bands/wordart`、`bands/legend`、`bands/quadrant`、`bands/plane`、`bands/bars`、`bands/sequence`、`bands/table`、`bands/wireframe`、`bands/screens`、`bands/fta`、`bands/bowtie`、`bands/cloud`、`bands/classes`、`bands/bpmn`、`bands/states`、`bands/tree`、`bands/cause`、`bands/swimlane`、`bands/radar`、`bands/waterfall`、`bands/sankey`、`bands/heatmap`、`bands/stacked`（`stackedBars` と `mekko`）、`bands/treemap`、`bands/tornado`、`bands/forest`、`bands/butterfly`、`bands/bubble`、`bands/harvey`、`bands/catplot`、`bands/distplot`、`bands/multiplot`、`bands/regplot`、`bands/clustermap`、`bands/combo`、`bands/compare`、`bands/pert`、`bands/causal`、`bands/dependency`、`bands/image`、`bands/comic`、`bands/chat`、`bands/route-strip`、`bands/geo-map`、`bands/calendar` にあります。使う帯だけを import すると、esbuild や Vite は使わない帯の実装をバンドルから除外できます。

本文の表示幅、縦長の図、文節折り返し、表示できない可能性がある絵記号、文字量や箱の数を選択描画で検査するには、`svg-diagram/verify/document` の `documentFindings` と `documentAcceptHint` を `renderBands(bands, {measure, maxWidth, diagramFindings: documentFindings, diagramAcceptHint: documentAcceptHint})` に渡します。デッキ用の `prepareSpecLayout` では自動で検査し、プロジェクトの `terms` に基づく用語の検査も行います。

`svg-diagram/bands/connect` を使う選択描画では、接続線の交差や重なり、一部の矢印にしかラベルが付いていない場合の所見も返します。戻り線の交差や重なりには配置に応じた修正案が付きます。矢印につながらない箱や、矢印でつないだ図が複数に分かれている場合も検査します。

選択描画では、箱・キャプション・バナー・棒グラフ・画像が持つ文字のコントラスト検査も実行します。`appearance: 'auto'` のときは両方の配色を検査し、暗い配色でだけ起きる問題にはその旨を付記します。

因果図、状態遷移図、クラス図、木、故障の木、ボウタイでは、幅に収めるために配置が自動で変わった場合の所見も、対応する帯の入口から返します。

ワイヤーフレームは、注釈に対応しない番号、番号の欠番・重複、読む順と番号が食い違う箇所を、帯の個別入口からも報告します。

SVG の題名を省略すると、表示中のキャプションやバナー、グループ見出し、対応する図形のラベルから題名を補います。題名候補がないときは、文書の検査で警告します。数値ラベルと目盛りを両方隠した棒グラフは、題名があれば説明に数値を含め、題名がなければ警告します。読み上げ用の説明を省略した場合は、表示中の表・シーケンス・スイムレーンの構成や、画像・数式・グラフの説明を各帯から集めます。構成を説明する帯がない場合は箱の見出しを使います。

画像の個別入口は PNG・JPEG・GIF・WebP の data URI を受け取り、SVG 内に埋め込みます。Node.js では `svg-diagram/bands/image/node` の `imageFile(path, {alt, baseDir})` で画像ファイルを読み込み、同じ `renderBands` に渡せます。相対パスは `baseDir`（省略時はカレントディレクトリ）から解決します。`new URL('./picture.png', import.meta.url)` を渡すとモジュールからの相対指定になります。

複数の帯を組み合わせる `canvas`、`hero`、`iconRow`、`versus` は `svg-diagram/compose/canvas`、`compose/hero`、`compose/icon-row`、`compose/versus` から個別に読み込めます。結果は `renderBands` に渡せます。`hero` と `versus` は複数の帯を返すので、配列に展開します。

同じ帯を HTML に描くには `svg-diagram/html/selective` の `renderBandsHtml` を使います。
`svg-diagram/html/bands/box` から箱・行・グリッド・キャプション・バナー・グループのアダプターを、`svg-diagram/html/bands/table` から表の `tableHtml` を選べます。たとえば `adapters: {box: boxHtml}` として使います。まとめて取り込む入口は `svg-diagram/html/bands` です。文字の位置合わせには `fontBox(size, weight, mono)` で ascent と descent を返します。アダプターが描けない帯と接続線はインライン SVG になり、`fallbacks` に載ります。`strict: true` では SVG への切り替えをエラーにできます。

従来の HTML 出力と同じように、SVG フォールバックの文字を選択・検索できる HTML に変換するには、`svg-diagram/html/overlay` の `renderHtmlOverlay` を `renderBandsHtml` の `overlay` に渡します。変換できる図形は CSS になり、`raw` と `wordart` はインライン SVG のままです。

キャプションだけを出力する場合は、`svg-diagram/html/bands/caption` の `captionHtml` または `svg-diagram/pptx/bands/caption` の `captionPptx` を選べます。バナー用には `svg-diagram/html/bands/banner` の `bannerHtml` と `svg-diagram/pptx/bands/banner` の `bannerPptx` があります。行・グリッド・グループも、各出力形式の `bands/row`、`bands/grid`、`bands/group` から選べます。

1 枚の PowerPoint は `svg-diagram/pptx` の `renderBandsPptx` で出力できます。`svg-diagram/pptx/bands/box` から `boxPptx` や `rowPptx` を import し、`bands: {box: boxPptx, row: rowPptx}` を渡すと編集可能な図形になります。箱系に加え、`pptx/bands/table`、`tree`、`quadrant`、`states`、`cause`、`legend`、`flow`、`pyramid`、`timeline` の各入口から対応するアダプターを選べます。絵として埋め込む帯は `fallbacks` に載り、その場合は `rasterize(svg, scale)` が必要です。文字を輪郭化する場合は `outline(svg)` を渡します。`strict: true` は絵への切り替えをエラーにします。 グループやスイムレーンの構成要素を PowerPoint 上でまとめる場合は、`pptx/bands/group` の `groupSpan` や `pptx/bands/swimlane` の `swimlaneSpan` を `spans` に渡します。

専用の PPTX アダプターがない帯も編集可能な図形にしたい場合は、`svg-diagram/pptx/svg-shapes` の `svgShapesXml` を `renderBandsPptx` の `svgShapes` に渡します。変換できる SVG は PowerPoint の図形になり、変換できない帯は通常の画像フォールバックになります。

JSON spec の部品を限定するには、`svg-diagram/spec/selective` の `renderSpec(spec, {parts, measure})` を使います。`svg-diagram/spec/parts/<名前>` から、表（`table`）、ガント図（`gantt`）、フローチャート（`flowchart`）など必要な部品を選び、`parts` に渡します。既存カタログの全66部品に個別入口があります。同じ一覧から `specSchemaFor({parts})` と `partCatalog({parts})` も生成できます。図全体の項目には `lang`、`appearance`、`density`、`desc`、`canvas`、`pad` も指定できます。`showTitle` または `sourceLine` を使う場合は `svg-diagram/bands/caption` から `captionDefinition` を読み込み、`captions` に渡します。`legend: "auto"` を指定する場合は、`svg-diagram/bands/legend` から `autoLegend` を読み込み、`renderSpec`、`validateSpec`、`specSchemaFor` のオプションに渡します。

TOC の因果図では、凡例の指定を省略すると凡例を勧める所見が図全体で一度だけ出ます。部品に紐づく所見の `loc.specPath` には、`parts[0]` のように入力内の位置が入ります。表の行見出し、意味付き表、合計値や構成比の警告では、ルールを許容する設定例も返します。

Edge で選択した JSON spec 部品から PowerPoint を作るには、`svg-diagram/pptx/selective/edge` の `renderPptxEdge(spec, engine, {parts, bands, rasterize})` を使います。`parts` は spec 部品、`bands` は編集可能な図形にする PPTX アダプターです。画像にする帯の文字は、`rasterize` に渡す前に輪郭化します。

複数スライドでは `svg-diagram/pptx/deck/selective/edge` の `renderDeckPptxEdge(deck, engine, {parts, bands, rasterize})` を使います。列の配置や幅調整も行い、無効な図には `slides[0].columns[1].figure` のようにデッキ内の位置を返します。

Edge の入口に渡す `TextEngine` は、`svg-diagram/spec/edge` の `harfbuzzTextEngine(hb, fonts)` で作れます。`hb` は呼ぶ側の harfbuzzjs のモジュール、`fonts` は `{sans: {regular, bold}, mono?: {regular, bold}}`（それぞれ `{data: ArrayBuffer, index?}`）です。`mono` を渡すと等幅の文字（ターミナル、表の `mono` と `{code}`）をそのフォントで合字を切って測り、無い字（日本語など）は同じ太さの `sans` に借ります。等幅の幅と輪郭は Node の `"measure": "font"` と同じです。sans の高さの丸めと、どのフォントにも無い字の幅は違いうります（ADR 0139 D3）。フォントは太さごとの静的なファイルを渡します（可変フォントの太さは当てません）。`mono` を渡さなければ等幅も `sans` で測ります。

Edge で選択した部品を描画して文字を輪郭化するには、`svg-diagram/spec/selective/edge` の `renderSpecEdge(spec, engine, {parts})` を使います。`engine` は `spec/edge` と同じ `TextEngine` です。必要に応じて `captions`、`autoLegend`、`maxHeight` も渡せます。日本語の説明文を付ける場合は spec の `desc` に記述します。Node.js と Edge の選択入口は、帯の検査に加えて、縦長の図や文字量などの文書全体の所見も返します。ブラウザ向けの `svg-diagram/spec/selective` の `renderSpec` は既定では帯の検査だけを返します。文書全体の所見（文節の途中での折り返し、用語、縦長の図など）も欲しい場合は、同じ入口の `specFindings()` を展開して渡します（`renderSpec(spec, {parts, measure, ...specFindings()})`）。渡さなければ、その分はブラウザ向けの束に入りません。

Edge の SVG・PPTX・デッキの結果には作業量 `work: {total, heavy}` が付きます。作業量の上限で拒否した場合は、その issue にも同じ値が付きます。`heavy` は `total` が `EDGE_HEAVY_UNITS` を超えたときに真です。両方の公開定数 `EDGE_HEAVY_UNITS` と `EDGE_TIME_LIMIT_MS`（20,000 ms）は `svg-diagram/spec/edge` から import できます。

検証済みのデッキの図を SVG として描くには、`svg-diagram/spec/edge` の `renderDeckSpecEdge(deck.slides, engine)` を使います。全スライドで作業量の上限を共有し、`slides` に元の順序で図の結果（図のない枚は `null`）を返します。作業量で拒否した場合は `issues` とデッキ全体の `work` が付き、`slides` は空になります。

Node.js では `svg-diagram/spec/selective/node` の `renderSpec(spec, {parts, fonts})` を使えます。`fonts` は従来の `render` 入口と同じフォントファイル指定です。この入口は HarfBuzz のフォント測定を使います。文字測定だけなら `svg-diagram/measure/node` の `fontMeasurer(fonts)`、SVG を PNG に変換する場合は `svg-diagram/png` の `svgToPng(svg, options)` を使います。ZIP だけを作るには `svg-diagram/zip` の `zipEntries(entries)` を使えます。

CLI では `svg-diagram spec 比較.json --part table > 比較.svg` で描画できます。複数の部品を許可する場合は `--part` を繰り返します。名前は `spec/parts` の公開名です。SVG は標準出力、検査結果は標準エラーに出ます。

画面状態マトリクスは `svg-diagram/bands/screens` の `stateMatrix` と `stateRow`、アロー・ダイヤグラムは `svg-diagram/compose/arrow-diagram` の `arrowDiagram` を使います。どちらも `renderBands` に渡して描画できます。

ワイヤーフレームの部品は `svg-diagram/wireframe/parts` から `col`、`text`、`btn` などを名前で import できます。組み立てたノードは従来の `wf` と同じ形式で、`wireframe` や `screens` に渡せます。

基本ウィジェットだけを描画する場合は、`svg-diagram/bands/wireframe/basic` の `wireframe` を使えます。監視用の拡張部品、読み込み中などの状態表示、方向付きロボットマーカーを使う図は `svg-diagram/bands/wireframe` の入口を使います。1枚の図に複数のワイヤーフレームを置く場合は入口を揃えます。

基本ウィジェットの描画も絞る場合は、`svg-diagram/wireframe/renderers` の `createWireframe([colRenderer, textRenderer, btnRenderer])` でビルダーを作ります。ノード配列を渡すと暗黙に縦並びになるため、その場合も `colRenderer` が必要です。同じ図に複数のワイヤーフレームを置く場合は、生成したビルダーを共有します。

監視用ウィジェットも同じ入口から選べます。たとえばバッテリー表示には `batteryRenderer` を登録します。ロボットカード用の `robotRenderer` は、カード内に必要なバッテリーと信号の描画を含みます。

状態表示には `createWireframe(renderers, {states: widgetStates})`、方向や視野付きのロボットマーカーには `createWireframe(renderers, {robotMarkers})` を使います。`widgetStates` と `robotMarkers` は `svg-diagram/wireframe/renderers` から必要なものを import します。

`wf.dialog(title, {body, buttons, at})` の `at`（`'center'`（既定）/ `'top'` / `'bottom'` / `'left'` / `'right'`）で、カードを画面の端（16px の余白）に寄せられる（暗幕は全面のまま。カードが覆わない所は描かれる）。端の余白は、それだけが原因ならカードが収まるまで縮む。カードが画面より大きいとき（本文が長い・画面が低い・`w` が広い）は、左上（題が見える位置）に寄せて描き、`check` が problem `wf-dialog-too-big` で直し方（本文を短く・`w` を狭く・`h` を高く）を示す（`at` が不正なときだけ throw）。

ダイアログは `{dialog: dialogRenderer}`、トーストは `{toast: toastRenderer}` を `createWireframe` のオプションに渡します。ダイアログにボタンを置く場合は `btnRenderer` も部品に登録します。基本描画の一括入口 `bands/wireframe/basic` には両方が含まれます。

画面遷移図と状態マトリクスの描画を絞るには、`svg-diagram/wireframe/renderers` の `const {screens, stateMatrix} = createScreens([textRenderer])` を使います。両方のビルダーで登録を共有できます。片方だけを使う場合は `createScreenGrid([textRenderer])` または `createStateMatrix([textRenderer])` が対応するビルダーを返します。装飾は `createWireframe` と同じ第2引数で指定します。

RACI、FMEA、QFD、チェックシート、マトリクス、ジャーニーマップ、IS/IS NOT、なぜなぜ分析表は `svg-diagram/bands/table` から個別に import できます。木でなぜなぜ分析を描く場合は `svg-diagram/compose/why-why-tree` の `whyWhyTree` を使います。

```ts
import {renderBands} from 'svg-diagram/core';
import {box} from 'svg-diagram/bands/box';
import {svgMeasurer} from 'svg-diagram/measure/browser';

await document.fonts.ready;
const measure = svgMeasurer();
try {
  const {svg} = await renderBands([box({title: '設計', body: '仕様を確認する'})], {
    measure,
    width: 640,
  });
  document.querySelector('#diagram')!.innerHTML = svg;
} finally {
  measure.dispose();
}
```

`renderBands` は実験的な SVG の入口です。`row()` と `grid()` の子には `svg-diagram/bands/box` の `box()`、`node()`、`stat()` を渡せます。手順を番号・強調付きで並べる `steps()` は `svg-diagram/bands/row` から import できます。親和図の `affinity()` は `svg-diagram/compose/affinity` から import し、返された帯の配列を `renderBands()` に渡します。`connect()` は箱の ID や行の列アンカーを参照でき、配列の前に書いても後から配置した端点に接続します。範囲を示す `bracket()`、吹き出しを付ける `callout()`、複数の接続線を作る `branch()` も `svg-diagram/bands/connect` から個別に import できます。行や横向きの `chevron` で `loopBack` を使う場合は `svg-diagram/bands/connect` から `connectDefinition` を import し、`renderBands(bands, {measure, connectors: connectDefinition})` と渡します。グループを含む行には `bands/group-row` の `groupRow()` に `group()` と `box()` を渡します。下書きバッジを図の上部に置くには、帯の配列の先頭に `status('draft')` を渡します。`swimlane()` に `flows` を渡すときは、第4引数に `connectDefinition` を渡します。全規則の検査や他の出力形式には従来の入口を使います。

`svg-diagram/spotlight` の `spotlighter` と `spotlight: 'id'` または `spotlight: {ids, dim, edges}` を `renderBands` に渡すと、指定した帯や行の子・棒などを強調し、焦点外を薄く描きます。

`renderBands` でスライドの予算 `slide: {maxHeight, contentWidth}` や予算に合わせて文字を拡大する `fill: true` を使う場合は、`svg-diagram/slide-fill` の `slideFitter` を `fitter` に渡します。

`renderBands`、`renderBandsHtml`、`renderBandsPptx` で配色を指定する場合は、`svg-diagram/palette` から `paletteMaker` を読み込み、選択肢に `{palette: {main: '#0f766e'}, paletteMaker}` を渡します。`palette` では `base` も指定でき、`appearance` は `'light'` または `'dark'` を使えます。

`renderBands` に `width: 'fit'` を指定すると、`canvas` を使わない図の幅を内容に合わせて最小 320px まで縮めます。描画結果には `fit`（表示倍率と推奨の高さなど）、`fontScale`（描画時の文字倍率）、`laidOut`（配置結果）も含まれます。

スライドの空き寸法をピクセル単位で `slide: {maxHeight, contentWidth}` に渡すと、`fit` がスライド上の縮尺と警告を返します。`fill: true` を併用すると、幅を `contentWidth` に合わせ、空きの高さに収まるように文字を拡大します。

Node.js で TeX を描く場合は `svg-diagram/bands/math` の `math()` を使えます。変換時にオプション依存の `mathjax-full` を読み込みます。この入口は Node.js 専用です。

図を表示するページで「このノードをクリックした」を知りたいとき、`renderDiagram(d, {nodeIds: true})`（ブラウザ入口では `renderInBrowser(d, {measure, nodeIds: true})`）で、`id` を持つノードの図形に `data-node="名前"` が付く。既定は付けない（付けない SVG は 1 バイトも変わらない）。名前は `connect()` や spotlight が使うものと同じ（`scope` があれば `scope.id`）。HTML 出力（`--html`）には付かない。

| 部品 | `data-node` が付く場所 |
|---|---|
| `box`（単独、`row` / `grid` の子、`swimlane` の作業） | 枠の `<rect>` |
| `tree` / `mindmap` | ノードの枠 |
| `causeTree` / `whyWhyTree` | ノードの枠（六角形は付かない）。作り手が付けた名前（`unanchored`）は付かない |
| `bpmn`（`swimlane` の `cols: 'auto'` も） | タスクの枠（イベントとゲートは付かない） |
| `chevron` / `funnel` / `cycle` / `venn` / `concentric` / `emblem` / `valueChain` | 各項目の図形（矢羽根・段・丸・集合・輪・記号・活動の帯。concentric の印も）。項目の文字は付かない |
| `quadrant` | 各項目の印（円・四角・菱形・三角）**と**名前の文字（折り返した行ごと） |

`id` のない項目には付かない。**付かない部品**（`id` は `connect()` で使えるが、`data-node` は出ない）: `cloud`、`gantt`、`states`、`classes`、`fta` / `bowtie`、`chart` 系、`bars`、`image` の印、`causeTree` の六角形、`bpmn` のイベントとゲート。必要になったら `lib/emit-node-ids.ts` の `withNodeIdsBand` に足す。`comic` ではコマの枠・ふきだしの輪郭・穴のグループに付く。

枠の上に重なる文字（`box` や flow shape の項目名）は、`<text>` が枠の兄弟として並ぶので、クリックの `event.target` は `<text>` になる。表示する側で `text { pointer-events: none }` にすると、クリックが枠に届く（`quadrant` は文字にも `data-node` が付くので不要）。

## 使い方

    svg-diagram init [dir]                               # 案件の初期設定（package.json の type、tsconfig.json）
    svg-diagram typecheck                                # 図のソースの型検査
    svg-diagram typecheck <ソース.ts>...                  # 渡したファイルだけを型検査（案件の tsconfig の設定で。ファイルが import する先も見る）
    svg-diagram check --typecheck <ソース.ts>...           # check に型検査も足す（build と check は型を読まないので、実行時に無視される誤った引数・キーが素通りする。tsc が約 3 秒/250 本）
    svg-diagram build <source.ts>... [--out file.svg | --out-dir DIR] [--stale] [--no-lint] [--png DIR [--scale N]]   # 既定の出力: ./svg/<name>.svg（.svg-diagram.json の "outDir" で変えられる）。--png: SVG と同時に PNG も DIR に書く（既定の倍率 2）。透明の図（`transparent: true` / `--transparent`）の PNG は背景も透明
    svg-diagram build <source.ts>... [--locations FILE | --locations-dir DIR]  # 部品の四角とソース位置を JSON で書く
    svg-diagram build <source.ts> --dark --transparent   # 暗い配色／背景の矩形なしで描く（図の appearance / transparent を上書き）
    svg-diagram build <source.ts> --no-source-line       # diagram({sourceLine}) を描かない（スライド用と文書用を 1 つのソースで使い分ける。ソースは変えない。deck も同じフラグを受ける）
    svg-diagram build|check [--today YYYY-MM-DD] <source.ts>...   # gantt({today: 'auto'}) の日付を渡す（環境変数 SVG_DIAGRAM_TODAY、.svg-diagram.json の "today" でも可。「ガントチャート」の節）
    svg-diagram build <source.ts> --html                 # <name>.html も書く（文字・箱・表・線・矢印・曲線を HTML/CSS で。先頭に <meta charset="utf-8">。docs/adr/0006）
    svg-diagram build <source.ts>... --id-prefix <p|auto>   # 複数の図を 1 つの HTML に貼るとき、SVG/HTML の内側の id（svg-title・dsl-arrow など）と参照に <p>-<id> を付ける。ソースが複数なら <p>-<ソース名>-<id>、auto は内容ハッシュ（sd<8 桁>）。<metadata id="svg-diagram"> は書き換えない（check --drift・--stale が読む）。付けなければ出力は 1 バイトも変わらない。`--inline` を足すと、書き出す SVG から width / height を除いて viewBox だけにする（CSS で大きさを決めるページ向け。`check --drift --rebuild` は viewBox を大きさとして見るので、見た目の変化とは言わない）。--stale とは併用しても毎回作り直す（docs/adr/0012 D2）
    svg-diagram check [--strict] [--verbose] <source.ts>...        # ルール検査（SVG は書かない）
    svg-diagram check --forbid-draft <source.ts>...      # diagram({status: 'draft'}) の図を warn にする（公開ジョブだけが付ける。「下書きバッジ」の節）
    svg-diagram check --drift [--svg-dir DIR] [--rebuild [--jobs N] [--no-cache] [--cache-dir DIR]] <source.ts>...   # 生成済み SVG が最新か（--rebuild: 再生成と比べ、違いを言葉で説明。並列＋成功のキャッシュ: 下の「ズレ検査を速くする」）
    svg-diagram check --changed[=REF] <source.ts>...   # 変わった図だけ検査
    svg-diagram check --rules | --explain RULE   # ルールの一覧 / 1 つの意味と許容の書き方
    svg-diagram check [--baseline FILE | --write-baseline FILE] [--format text|json|github|sarif] <source.ts>...   # 既存の警告を凍結して、新しい警告だけ見る / SARIF 出力
    svg-diagram check --covers 表.md|表.csv [--svg-dir DIR] <ソース.ts|図.svg>...   # 表を図に置き換えたとき、表のセルの語・数値が図に残っているか
    svg-diagram check --docs PATH... [--only GLOB]... [--svg-dir DIR] [--src-dir DIR] [--map]   # 文書（Markdown）と図が食い違っていないか（--map: 図・ソース・SVG・文書の対応表を Markdown で出す）
    svg-diagram md <page.md> [--out FILE] [--svg-dir DIR] [--inline | --html]   # Markdown の ![alt](flow.diagram.ts) を図に展開（SVG を書いて画像に差し替える。--inline は <svg>、--html は HTML/CSS を埋め込む）
    svg-diagram notes <source.ts>                        # 図の番号つき注釈を Markdown のリスト（1. **題名**：本文）で出す。文書に貼る
    svg-diagram diff old.svg new.svg                     # 2 つの SVG の違いを言葉で（見た目が変わるか）
    svg-diagram diff --text old.svg new.svg [--no-added] [--strict]   # 手書き SVG を DSL に直したとき、旧の文字・数値が新に残っているか（折り返し・tspan・全角半角・CJK を吸収。--strict: 欠けたら終了コード 1）
    svg-diagram contact a.svg b.svg ... --out sheet.png [--cols N] [--width PX] [--per-page N | --pages N]  # 図の集まりを 1 枚に並べて、一度に目視する（--out の置き場が無ければ作る）
    svg-diagram lint  [file.svg / file.ts / "glob" ...] [--svg-dir DIR] [--strict] [--fix] [--engine geometry|browser] [--config .svg-diagram.json]   # 描画後の検査も、既定は SVG の幾何から（ブラウザなし）。設定は SVG のあるディレクトリから探す（--config で明示）
    svg-diagram preview <in.svg> [out.png] [scale] [--engine resvg|chromium] [--gray] [--no-stale-banner] [--require-fresh] [--transparent]   # 既定の倍率 2。--gray: 白黒で描く。透明の図は想定する背景の色で塗る（--transparent: 塗らない）。ソースより古い SVG は警告と赤い帯（--require-fresh: exit 1）。out を省くと一時ディレクトリに重ならない名前で書き、パスを表示
    svg-diagram deck <a.ts|a.svg>... [--out deck.html] [--title TEXT] [--cols N] [--csp]   # 複数の図を、前へ・次へで見られる 1 つの自己完結 HTML に（一覧・拡大・印刷つき）
    svg-diagram overlay <in.svg> --text 文字 [--at top-right|X,Y] [--size N] [--weight 400|700] [--color #RRGGBB] [--margin N] [--out FILE.svg]   # できた SVG に 1 行の文字を足す。プロジェクトのフォントで輪郭にするので、フォントのない環境でも同じに見える（ADR 0103）
    svg-diagram serve <deck.json> [--port N] [--host ADDR] [--allow-host NAME]... [--open]   # デッキをブラウザで発表する。保存すると描き直し、つないだ全端末が発表者のスライドに合わせる（ADR 0056）
    svg-diagram serve <deck.json> --publish [ORIGIN] [--new-presenter-token | --revoke-presenter-tokens | --delete]   # 自分でデプロイした Worker（worker/）に送り、会場の外の端末にも見せる
    svg-diagram site <deck.json>... | <site.json> --out DIR [--keep-going] [--cache-dir DIR | --no-cache]   # 複数のデッキを静的なサイトに書き出す。置くのは自分で（docs/deck-site-deploy.md、ADR 0067）
    svg-diagram show <file.svg|file.ts>... [--png FILE] [--scale N] [--width PX] [--engine resvg|chromium]   # ターミナルに sixel で直接表示（.ts は SVG を書かずに作って描く）

型もすべて同じ所から取れる: `import type {WfNode, TableCell, TextTone, RawColorTone} from 'svg-diagram'`。変数に切り出した表のセルは `cell('通る', {tone: 'accent'})` で作ると、tone が文字列に広がらない（`as const` でも可）。`row()` に入れられるのは `box()` と `group()`、`grid()` は `box()` だけ（違うものを入れると実行時エラー）。

ソース: `import {diagram, box, ...} from 'svg-diagram'` / `export default () => diagram({theme: 'blue'})...`
`theme`: blue | teal | amber（docs 向け。スライド警告なし）。`day: 1|2` は研修スライド用（slide-fit 警告あり）。

### Web ページに貼る小さな図

スマホや本文の幅に合わせるなら、`width` を 440〜480px にする。既定の 940px で描いてから縮めると、文字も小さくなる。`width` を指定すると、文字の大きさを保ったまま狭い幅に配置する。JSON spec では図の最上位に `"width": 440`、TypeScript の DSL では `diagram({width: 440, ...})` と書く。JSON spec の `width` は 320〜940 の整数。

箱と矢印だけの小さな図で、箱の並びを自分で決めたいときは [spec の `board`](#spec-board) が向く。順序だけなら `steps`、判断のある流れなら `flowchart` が使える。ここでは、中央の決定メモを左右 2 か所へ共有する図を幅 440px で描く。

![中央の決定メモから、左の配布資料と右のサイトへ矢印が伸びる図](examples/out/narrow-board.svg)

JSON spec（[完成例の JSON](examples/narrow-board.json)）

```json
{
  "version": 1,
  "title": "決定メモの共有先",
  "showTitle": true,
  "width": 440,
  "parts": [{
    "type": "board",
    "areas": ["print memo web"],
    "gap": 32,
    "nodes": [
      {"id": "print", "title": "配布資料"},
      {"id": "memo", "title": "決定メモ"},
      {"id": "web", "title": "サイト"}
    ],
    "links": [{"from": "memo", "to": "print"}, {"from": "memo", "to": "web"}]
  }]
}
```

同じ図を [TypeScript の DSL](examples/narrow-board.ts) で書くと、`areas()` で箱を配置し、`connect()` で結ぶ。

```ts
import {areas, box, connect, diagram} from 'svg-diagram';

export default function define() {
  return diagram({theme: 'blue', title: '決定メモの共有先', showTitle: true, width: 440}).add(
    areas(['print memo web'], {
      print: box({title: '配布資料'}),
      memo: box({title: '決定メモ'}),
      web: box({title: 'サイト'}),
    }, {gap: 32}),
    connect('memo:left', 'print:right'),
    connect('memo:right', 'web:left'),
  );
}
```

明暗に合わせる `appearance: 'auto'` と、複数の図の id の衝突を防ぐ `idPrefix` は [HTML に埋め込む](#html-embedding) を参照。

### 描きたい形から部品を選ぶ

| 描きたい形 | 部品 |
|---|---|
| 数個の箱と矢印を自分で並べたい | [`board`](#spec-board)（JSON spec） |
| 日付のない順序だけの出来事 | [`steps`](#順序だけの出来事steps) |
| 判断のある流れ | [`flowchart`](#判断のある流れ図flowchart) |
| 担当ごとに分けた作業と引き継ぎ | [`swimlane`](#業務フローswimlane-の-cols-auto) |
| 参加者の間でやりとりするメッセージの順序 | [`sequence`](#部品) |
| きっかけで状態が移り変わる様子 | [`stateDiagram`](#状態遷移図statediagram) |
| 組織や分類の階層 | [`tree`](#組織図階層図tree) |
| 日付の軸に置く出来事や期限 | [`timeline`](#時間軸と期限timeline) |
| 日程に沿った作業の期間と依存関係 | [`gantt`](#ガントチャートgantt) |
| 1 日の道のり(滞在と移動の長さを時間に比例させる) | [`routeStrip`](#道のり図routestrip) |
| 緯度・経度のある数か所の位置関係と大まかな距離 | [`geoMap`](#簡易地図geomap) |
| 曜日をそろえた表に、日ごとの予定・休みの日・数日続く帯 | [`calendar`](#予定カレンダーcalendar) |
| コマンドラインの手順(プロンプト・番号・出力・置き換える所) | [`terminal`](#ターミナルの画面terminal) |
| 2 つの軸で分けた分類 | [`quadrant`](#象限図分類マトリクスquadrant) |
| 項目ごとの数値を棒の長さで比較 | [`bars`](#大きな数値と棒グラフ) |
| 列と行にそろえた文字や数値 | [`table`](#部品) |

## 部品
| 部品 | 用途 |
|---|---|
| image(src, {alt, marks, labels}) | 絵（PNG / JPEG / GIF / WebP）を部品として置き、上に印（`marks`）と文字（`labels`）を重ねる。画面写真には、枠から線を引いた説明（`marks[].note`）・番号の置き場所（`badge`）・切り抜きとピクセル座標（`crop`・`units: 'px'`）・拡大（`zooms`）も付けられる。ファイルは data URI で SVG に埋め込まれる（下の「絵を置く」） |
| caption / box / banner / spacer / raw | 基本。box は tag・tagAt・tone(new/changed/removed/accent/muted/danger/plain、box / banner / stat は solid / solid-danger も) |
| blockArrow({tone, width, id}) | 縦に積んだ段（箱・group）の間に置く、段の色の太い矢羽根。図の最上位か group の子の並びに書く（row / grid / areas には置けない）。詳細は下の「段の間の太い矢羽根（`blockArrow`）」 |
| row / grid | 横並び（row は cols:N の共有列グリッド、span/col。`cols: [6, 6]` と span を並べて書ける。`id` を付けると、`r.col(5).top` で N 列目を接続点にできる） |
| areas(template, cells, {cols, gap, rowGap, id}) | 名前の領域で置く（CSS の `grid-template-areas` と同じ書き方。ADR 0069 D3）。テンプレートは 1 行 1 段、セルは半角の空白で区切り、`.` 1 文字が空きのセル。同じ名前のセルは長方形にまとまり、行をまたげる。`cells` は名前 → 中身（`box`（`stat` も箱）/ `group`、または `caption`・`table` など。後者は枠なしの `group` に包まれる）。名前がそのまま中身の id になる（`connect('memo:right', …)`）。列の幅は `cols` の比（既定は等分）、行の高さは中身から決まり、box と group の枠はセルの高さに伸びる（group の中身の寄せ方は row と同じ）。中身に `span` / `col` / `flex` / `width` や名前と違う `id` を書くと throw。`row` / `grid` / `areas` はセルに直接置けない（`group` で包む）。`row([areas(…)])` も不可。領域の幅が 96px 未満なら throw（`.` だけの列は細くてよい）。全角の空白は行と桁つきで throw |
| node({icon, label, sub, size, frame}) | 構成図の 1 点: アイコンを大きく（既定 48px）中央に置き、名前を下に付ける。枠は付けない（`frame: true` で付く）。`row()` / `grid()` に並べ、`group()` でネットワーク・VPC・ゾーンの境界を作り、`connect()` で結ぶ。線は枠の無い点ではアイコンに、`frame: true` の点（と `box({iconAt: 'top'})`）では枠の辺に付く（下の「構成図（クラウド・ネットワーク）」） |
| group(children, {title, tone, titleAlign, valign, flex, width, span, col}) | ラベル付きの枠。**入れ子可**（ホスト > コンテナ > プロセス）。`row([group(...), group(...)])` で横に並べると、枠の高さは一番高いものにそろい、低いほうの中身は余りの中で縦中央に寄る（余りが 16px 未満なら動かない。`valign: 'top'` で上詰め、`'stretch'` で箱 1 つが余りを埋める。`frame: false` の group は既定が上詰めで、`valign` を書いたときだけ動く。`flex` / `width` / `span` / `col` は box と同じ。`arrows: 'between'` は不可）。中の box の id も、`connect()` の参照先になる。見出しの左にアイコン（`icon`。`title` が要る）、枠の線の色（`stroke: '#…'` か `{light, dark}`。トーン名は不可）、使い回す見た目（`frameStyle: 'name'`。`diagram({frameStyles})` か `.svg-diagram.json` の `"frameStyles"` に `{icon, stroke, tone, dashed, titleTone, header}` を書く。書いた値が勝つ）、見出しの帯（`header: 'band'`。下の「見出しの帯」）。どれも `frame: false` とは併用不可 |
| versus(left, right, {shared, connectLabels}) | 左右の `group()` を 12 列の半分ずつに並べる対比。各部は `{title, children, tone, id}`。`shared` を付けると、その共通部を下に置いて左右から接続する（3 部すべてに `id` が必要）。接続ラベルは `connectLabels.left` / `.right`、接続線は各部の中央から共通部へ垂直に降りる（`connectRoute` は `'straight'` 既定 / `'elbow'`、`connectArrow: 'none'` で矢頭なし）。各部の `children` は配列（縦積み）で、`direction: 'row'` なら横並び |
| hero({banner, stat, flow, caption, note}) | 章の頭に置く 1 枚: 帯（任意）の下に、流れの箱（`flow: [box(...), ...]`、矢印でつなぐ）とその行き着く大きな数字（`stat: {value, label, tone}`）を 1 行に並べ、その下に一言（`caption`）と出典・注（`note`）。箱が 5 つ以上なら数字を上に置く（`layout: 'stack'`）。既存の部品を並べるだけ。下の「章の頭の 1 枚」 |
| connect / branch | 矢印。route(straight/elbow/loop-under/loop-side)、arrow(end/both/start/none)、line(solid/dashed/dotted/double)、weight(strong)、chip、labelAt、アンカー `id:side@0.2`。`a:right` → `b:left` は、片方の辺の真ん中がもう片方の箱の高さの中にあればその高さで、2 つの高さの重なりが十分にあれば重なりの真ん中で、水平に引く（`branch()` は元の端を動かさない。`@` で位置を書いた端も動かさない）。`a:bottom` → `b:top` の直線（`route: 'straight'`）は、両端の x の違いが 12px 以内なら到着側の端を動かして垂直に引き、素のラベルは線の横に出る（ADR 0146 U2。chevron の段と列の箱のずれなど。elbow と、離れた斜めの線はそのまま）。L 字（3 点）の elbow のラベルとチップは線の上に置く: `labelAt` の位置が脚から 6px 以内ならそのまま、離れるときは、チップは両端の箱に触れない最長の脚、ラベルは横の脚（箱に触れるなら縦の脚の横、それも触れるなら元の位置）。L 字では `labelAt` は元の位置が線の上のときだけ効く（ADR 0089 D4-6）。4 点の elbow に書いた `labelAt` は経路長の割合（0 が始点、1 が終点）。`labelAt` を書いていないラベルは、箱や他の物と重なって誤りになるとき、直線と素の elbow では線に沿って自動で空いた場所へずれる（ADR 0088 U5。書いた `labelAt`・折れ線のチップ・注釈は動かさない）。`via: {to: 'group'}`（`{from: 'group'}`、両端なら `'group'`）で、group の中の箱への端を、その箱を囲む枠のある group の枠の辺で止める（ADR 0069 D2。下の「矢印を group の枠で止める」）。`branch('p:bottom', [{to: 'a:top', label}, …])` で、縦に並べた箱（幅を書いた狭い箱も、折れた線の横の脚の上にかかるとみなす）から、すぐ下の素の row（`justify` が既定の stretch、`cols` なし、`flex` が同じ）の箱へ（`areas` では真下の行の同じ列の箱へ）ラベル付きで扇形に出すと、ラベルが元の箱に重なって止まる間隔のときだけ、上下の間隔が自動で広がる（`spacer` は要らない。検査に通る間隔は変えない。`areas` の `rowGap` は全部の行で共通なので、扇のない行の間も広がる）。対象は `branch()` だけ: `connect` を並べた elbow の扇、group の中の箱から出る扇、ほかの形の row（`justify: 'center'` など）への扇、ラベルのない扇（矢じりだけ）、`labelAt` が 0・1 やその近くで 160px を超えて広げないと足りない扇は広げない（検査に任せる）。辺を書いた `connect('p:bottom', 'a:top')` を並べた 1→3（斜めの直線）は、既定の間隔のままで真ん中の箱をかすめたとはみなされない |
| legend(items) | 線種・トーンの凡例 |
| swimlane(lanes, steps, {flows, phases, boundaries, fit, laneOrder, labelW, cols, dir, focus}) | スイムレーン図。レーン=担当（人・チーム・システム）、列=時間。引き継ぎの矢印を自動で向きづけ。`col` で並行作業を揃える。列が狭くなるときは `fit: 'shrink'` でレーン名の列と列の間隔を詰める `laneOrder: 'auto'` は、`flows` の引き継ぎが最も短くなるレーン順に並べ替える（`fixed: true` のレーンはそのまま。8 本まで。同じ長さなら渡した順）。。手順に `kind`（タスク・開始/終了イベント・ゲートウェイ）、列に `cols: 'auto'` を付けると業務フローになり、列は流れから決まる（詳細は下の「業務フロー」）。**サービスブループリント**: `boundaries: [{between: ['cust', 'front'], label: '相互作用線'}, {between: ['front', 'back'], label: '可視線'}, …]` で、2 つのレーンの境目に太い破線を全幅に引き、`label` をラベル列のチップに書く（隣り合っていなければ throw。`{after: id}` も書ける。チップの分だけ両側のレーンが高くなり、名前が入る幅（`labelW` を書かなければ自動で広がり、書いて足りなければ throw）が要る。`fit: 'shrink'` もその幅より狭めない。失敗点・待ちは手順の `tag`。`examples/service-blueprint.ts`） `focus` で「今ここ」（下の「図の中の「今ここ」」）。 |
| sequence(actors, steps) | シーケンス図。message / self / note / divider、自動番号 |
| table(columns, rows, {title}) | 見出し付き表（ER の entity 兼用）。セルは {text, tone, bold, mono}、`cell('通る', {mark: 'ok'})` で ○△×◎ の記号つき（色だけに頼らない）。`{badge: '承認済', tone: 'new'}` でセルに状態の札（その箱のトーンの小さな角丸の枠に太字の語。tone は箱のトーン（c1〜c6 も）、既定 plain。12 字まで・1 行・セルにはその札だけ。列より広い語は列の幅で折り返す。`rowHeader` の列には置けない。JSON spec の table も同じ。PPTX では表の上の図形。ADR 0114）。列の幅は `flex`（1〜12 の整数、既定 1）の比で決まる（2 : 9 のような比も書ける。細い列は文字が字ごとに折り返すので、`check` と見た目で確かめる） |
| wireframe(root, {title, tag, h, frame, notes, skeleton}) | 画面 1 枚のローファイ・ワイヤーフレーム + 番号つき注釈欄。部品は `wf.*`（下記）。`n:` で番号の丸、`mark:'new'/'changed'` で新規・改修の枠 |
| screens(items, {cols, gap, rowGap, h, skeleton}) | 画面のサムネイルを並べる（画面遷移図）。item の `at:[行, 列]`（列は小数可）で配置、各 `id` を `connect()` で結ぶ。`skeleton` で文字を帯に |
| stateMatrix(cols, rows, {required, cellH, cellFrame}) | 部品の**状態の一覧**。行=部品、列=状態（通常・読み込み中・空・エラー…）。欄は `wf.*` の図、`'na'` / `{na: '理由'}`（対象外）、未指定（**未設計**。`check` が警告）。`required` の列がなければ警告。行は `stateRow('在庫カード', stock, {通常: {}, 読み込み中: 'loading', ...})` で「部品 1 つ + 状態ごとの差分」としても書ける |
| timeline({from?, to?, now?, deadline?, marks?, remaining?}) | 横軸が時間の部品。期限（danger 色の大きな点）、今日、途中の日付（`marks`）を旗で示し、今日から期限までを太い帯と「あと 1 年 5 か月」で見せる。詳細は下の「時間軸と期限」 |
| timeline({unit, from, to, lanes, events, spans}) | **数値の軸**（`unit: 'ms'`、`from: 0`、`to: 700`）の時間軸。レーン・イベント（点と名前と値）・区間（棒、`dim: true` なら寸法線で長さを自動で書く）。下の「数値の時間軸」 |
| steps(items, {numbered, highlight, highlightTone, arrows, id, iconPosition}) | 日付のない「順序だけの出来事」。番号バッジ・アイコン・タグ・本文つきの箱を矢印でつなぎ、1つだけ強調する。中身は普通の `row()`（`id#n` で `connect()`・`bracket()` の端点になる）。下の「順序だけの出来事」 `focus` で「今ここ」（下の「図の中の「今ここ」」）。 |
| bracket(from, to, {label, side, tone}) / callout(target, {text, side}) | 注釈用のコネクタ。`bracket` は 2 つの箱にまたがる括弧、`callout` は箱を指す吹き出し。下の「注釈のコネクタ」 |
| tree(root, {dir, maxNodeW, id, focus}) | 組織図・階層図。配置は自動（親は子の中央、同じ階層は揃う）。節は `{label, sub?, id?, tone?, children?}`。`id` を付けた節は `connect()` の端点になる（`t.anchors.<id>` でも取れる）。詳細は下の「組織図（`tree`）」。**ノードに band を使う**: `{label, band: chevron([...]), w: 600, id?, children?}` で、そのノードが任意の band（矢羽根・swimlane の `[0]`・table・box など）になる。`w`（40 以上）は必須で、`sub` / `tone` は書けない。band の中の id も `connect()` の端点になる。木は band の矩形の辺をつなぐ（`examples/tree-band-nodes.ts`、ADR 0049。`mindmap()` も同じ）。子に `from: 親の band の中の id` を書くと、その部品の辺の両端から子の辺の両端へ、漏斗状に線を引く（tree の `down` と mindmap の `down` / `up` / `org` だけ。矢羽根は矢じりの手前の角から。`examples/tree-band-funnel.ts`）。`edges: false` は木の枝の線を引かない（`connect()` を自分で引くとき。fishbone / timeline の背骨は残る。`from` とは併用不可） |
| mindmap(root, {layout, edges, sides, maxNodeW, id, focus}) | マインドマップ。節は `tree()` と同じ。`focus: 節の id`（配列も可）で「今ここ」を示す（下の「図の中の「今ここ」」）。`layout` で形を選ぶ: `radial`（既定。中央から左右へ）/ `right`・`left`（片側。ロジックチャート）/ `down`・`up`（ツリー）/ `org`（組織図型）/ `list`（リスト・アウトライン型）/ `brace`（ブレース型）/ `fishbone`（特性要因図）/ `timeline`（タイムライン型）。`edges` で枝を `elbow`（既定）・`curve`・`straight` に。`sides: {枝の id: 'left'｜'right'}` は `radial` のとき、ルートの子を左右に固定する。下の「組織図（`tree`）」 |
| stateDiagram(states, transitions, {initial, dir, maxNodeW, id}) | 状態遷移図。状態 `{id, label, sub?, tone?, final?}` と遷移 `{from, to, label?, line?}` を書くだけで、層に分けて自動配置する。戻る矢印・飛ばす矢印・自己ループも、ほかの状態を避けて引く。状態は `connect()` の端点になる。詳細は下の「状態遷移図（`stateDiagram`）」 `focus` で「今ここ」（下の「図の中の「今ここ」」）。 |
| causeTree(nodes, links, {dir, maxNodeW, id}) | TOC（制約理論）の因果の図: 現状ツリー・未来現実ツリー・前提条件ツリー・移行ツリー。実体 `{id, label, role?}` と `{from, to}`（`from` を配列にすると AND）を書くだけで、下が原因・上が結果に自動配置する。詳細は下の「TOC の思考プロセス」 `focus` で「今ここ」（下の「図の中の「今ここ」」）。 |
| cloud({a, b, c, d, d2}, {assumptions, conflictLabel, id}) | TOC のクラウド（対立解消図）。共通目的 A・必要条件 B/C・対立する要望 D/D' の 5 つの箱と、前提の番号付き一覧。詳細は下の「TOC の思考プロセス」 |
| gantt(rows, {from, to, today, actual, id}) | ガントチャート。行は、タスク `{label, start, end｜days, id?, progress?, after?, tone?, milestone?, actual?}` と、見出し `{section}`。日付は `'YYYY-MM-DD'`（`end` はその日を含む。`'2026-10'` のような略記は止まる）。軸・目盛り・今日の線・依存の矢印・進捗は自動。詳細は下の「ガントチャート（`gantt`）」 |
| routeStrip(strips, {height, legend, lang, id}) | 道のり図。1 日の道のりを、時間に比例した長さの縦の線で描く。滞在(`until` のある場所)は太い帯、移動は点線、移動の時間は前後の時刻から計算する。1〜3 本を同じ縮尺で、横に並べるか縦に積む。詳細は下の「道のり図（`routeStrip`）」 |
| geoMap({places, routes, outlines, bounds, units, labels, height, legend, source, lang, id}) | 簡易地図。緯度・経度から、北が上の地図に番号つきの印と名前、立ち寄る順の点線(道の座標列なら実線)、利用者が渡す輪郭の線、距離の目盛り、北の印を描く。詳細は下の「簡易地図（`geoMap`）」 |
| terminal({shell, title, prompt, lines, id}) | ターミナルの画面。コマンドの手順を、プロンプト・左の番号・右の注・出力の OK の印・置き換える所(`slot()`)つきで描く。長いコマンドは引用符の外の空白で折り、シェルの続きの記号を付ける。詳細は下の「ターミナルの画面（`terminal`）」 |
| calendar({from, to, weekStart, events, spans, off, maxPerDay, labels, lang, id}) | 予定カレンダー。週を 1 行にした 7 列の表に、その日の予定(札)、休みの日(塗ったマス)、数日続く帯を載せる。月をまたいでも 1 つの表で、週をまたぐ帯は折り返す。入りきらない名前は番号にして図の下の一覧へ。詳細は下の「予定カレンダー（`calendar`）」 |
| classDiagram(classes, relations, {dir, id}) | UML クラス図。クラス `{id, name?, stereotype?, abstract?, attrs?, methods?, tone?}` と関係 `{from, to, kind?, label?, fromMult?, toMult?}`。親が上になる層に自動配置し、矢印の端の記号は `kind` で決まる。詳細は下の「クラス図（`classDiagram`）」 `focus` で「今ここ」（下の「図の中の「今ここ」」）。 |
| bpmn(lanes, nodes, flows, {id, fit, dir}) | （非推奨の別名。v1.0 で削除）`swimlane` の `cols: 'auto'` と同じ業務フローを描く。レーン（担当）に、タスク・開始/終了イベント・ゲートウェイ（排他 `xor`・並行 `and`・包括 `or`）を置き、矢印で結ぶ。列は流れから、行はレーンから決まる。破線は、レーンをまたぐメッセージ。新しく書く図は `swimlane` に書く。詳細は下の「業務フロー」 `focus` で「今ここ」（下の「図の中の「今ここ」」）。 |
| faultTree(top, {id, maxNodeW, cutSets, quant, quantPeriod}) | 故障の木（FTA）。頂上事象から、ゲート（`and` / `or` / `vote`（`k`）/ `inhibit`（`condition`））で原因をたどり、基本事象（円）・未展開（ひし形）・家（`state`）で終わる。`inhibit` の `condition` は楕円（条件事象）。事象の文は矩形、記号はその下。同じ基本事象は `{ref: id}` で描き直す（線は飛ばさない）。線に矢じりは無い（下へ読む）。幅が足りないとき `maxNodeW` を省略すると縮めて警告、`'auto'` なら注、数値なら縮めず止まる。`ref` は葉の事象だけ。`cutSets: true` は単独で頂上を起こす事象（大きさ 1 の最小カットセット）に太枠とバッジ（基本事象は「単一故障点」、未展開は「未展開・単独で頂上へ」）。カットセットが多すぎる木（途中 5000 超）は止まる。`quant: true` は各葉の `p`（0〜1、ある期間の確率。家形以外の葉はすべて必須。ゲートのある事象と家形には書けない）から頂上の確率を求め、注に書く（`quantPeriod: '1 年間'` で期間も）。独立を仮定し、`ref` で共有した事象は場合分けで厳密に、共有が 12 個を超えると min-cut upper bound の上限（概算）。頻度（/年）は扱わない。`diagram({legend: 'auto'})` は使った事象と**ゲートの記号**の凡例を足す（`legend([{ftaEvent: 'basic', label}, {ftaGate: 'and', label}])` も可）。例は `examples/fta.ts` |
| pareto(items, {top, other, guide, highlight, unit}) | パレート図（QC 七つ道具）。項目 `{label, value}` を大きい順の棒にし、右の 0〜100% の軸に累積比率の折れ線。80% に届くまでの項目だけ色が付く。詳細は下の「QC 七つ道具と新 QC 七つ道具」 |
| histogram(values, {bins, width, lsl, usl, target, normal}) | ヒストグラム。測定値をそのまま渡す。区間の幅は切りのよい数、棒は接し、区間の境目が下に付く。規格の上下限・平均・正規分布の曲線 |
| scatter(points, {x, y, regression}) | 散布図。軸は点に合わせて自動。`group` で層別（色と形が変わる）、`regression: true` で回帰直線と相関係数 r（`plane` を返す） |
| controlChart(type, data, {limits, at, rules}) / xbarR(subgroups) | 管理図。`'x'｜'mr'｜'xbar'｜'r'｜'p'｜'np'｜'c'｜'u'`。中心線と 3σ の管理限界を計算し、外れた点（✕）・連と傾向（○）を赤にする（`plane` を返す） |
| checkSheet(items, columns, {as, total, boxes}) | チェックシート。件数は「正」の字、計の行と列は自動。`counts` なし・`boxes: true` で手書き用の空の用紙（`table` を返す） |
| matrix(rows, cols, cells, {weights, values, total}) | マトリックス図（L 型）。◎ ○ △ × の記号、重み付きの評価点と最高点の印（`table` を返す） |
| canvas(template, content, {title, emphasis, id, h, fit}) | 枠が決まったキャンバス。`bmc`（ビジネスモデルキャンバス）・`lean`・`vpc`・`swot`・`tows`・`errc`・`pest`（`pestle: true` で PESTLE）・`threeC`・`sevenS`・`fiveForces`・`empathy`・`persona`・`a3`。内容は領域ごとの箇条書き（`grid` を返す） |
| affinity(groups, {cols, cardCols}) | 親和図。カードを表札付きのグループに、グループの中にグループを入れ子にできる（`group` と `row` を返す） |
| relationDiagram(nodes, links, {problem, counts}) | 連関図。要因と因果の矢印（戻る矢印も可）。出る矢印・入る矢印の数を書き、出る矢印が最多の要因を主原因に（`causeTree` を返す） |
| discussionMap(nodes, edges, {form}) | 会議の論点・賛否マップ。論点・案・賛成と懸念・反論・問い・決定を、読む順のグラフ（flowchart）で描き、描けない幅や 20 項目を超えるときはツリー（mindmap）に替える。採用は `adopts`。詳細は上の「会議の論点・賛否マップ」 |
| pdpc(nodes, links, {dir}) | PDPC 法。道筋（実線）と、懸念（六角形）・対策（点線）。`role`: start / step / risk / measure / goal（`causeTree` を返す） |
| arrowDiagram(activities, {dir, times, summary}) | アロー・ダイヤグラム。丸が結合点、矢印が作業。最早/最遅の時刻・余裕・クリティカルパス（赤い太線）を計算する（`stateDiagram` を返す） |
| waterfall(steps, {unit, dir, axis, connectors}) | ウォーターフォール図。開始 `{label, value}`・増減（`value` は ± の差）・小計/合計（`kind: 'subtotal'｜'total'`、`value` なしで累計）。棒は前の水準から浮き、コネクタで水準をつなぐ。値は `+220` / `-130` と符号つきで必ず書く。詳細は下の「コンサル系のチャート」 |
| radar(axes, series, {max, values, unit}) | レーダーチャート。3〜12 軸・1〜4 系列。同心の目盛りに値、系列は線の種類と印の形（○ □ ◇ △）が違い、凡例に同じ線と印が出る |
| heatmap(rows, cols, values, {unit, levels, corner, scale}) | ヒートマップ・コホート表・リテンション表。セルには数字を必ず書き、濃さは 3〜6 段階。`null` は空欄（–）。段階の凡例つき |
| lines(series, {x, y, target, annotate}) / strategyCanvas / burndown / burnup | 折れ線（`plane` の薄い層）。系列ごとに印の形と線の種類が違い、名前は線の右端に直接書く。目標線・注目点。戦略キャンバス・バーンダウン・バーンアップのひな形つき |
| stackedBars(columns, {unit, percent}) / mekko(columns, {unit}) | 積み上げ棒（`percent: true` で 100%）とマリメッコ図（列の幅 ∝ 合計、高さ ∝ 構成比）。各部分に数字。入らない部分は描かず `<desc>` に残る |
| treemap(tree, {unit, percent, strict}) | ツリーマップ（squarified）。面積 ∝ 値（グループの枠と見出しの分も補正し、グループの中でも外でも同じ比）。名前と値が入らない小さなセルは描かず `<desc>` に残る（`strict: true` はエラー） |
| sankey(nodes, links, {unit, align, values}) | サンキー図。層に分け、ノードの高さとリボンの太さは値に比例（目盛りは図全体で一つ）、ノードの名前に値、重ならない。リンクのないノードはエラー |
| tornado(items, {base, unit}) | トルネード図（感度分析）。基準値から低ケース・高ケースの棒、幅の大きい順 |
| forest(rows, opts) | フォレストプロット。行ごとの点推定と区間、基準の線（既定 1、対数目盛）、右に数値の列。`{heading}` の見出しの行と `summary: true` の統合のひし形、`weight` で四角の大きさ。差は `{scale: 'linear', ref: 0}`（ADR 0084。spec の部品は `type: 'forest'`、`rows` に同じ形の行） |
| bubble(points, {x, y, sizeTitle, sizeUnit}) | バブルチャート。x・y が数値軸、円の**面積**が 3 つ目の指標（凡例の円つき）。`x.line` / `y.line` で境目の破線。名前は円の中か横、軸は円がはみ出さないよう自動で広がる |
| butterfly(rows, {leftLabel, rightLabel, unit}) | バタフライチャート。中央の項目名をはさんで、左右の群の棒を同じ目盛りで比べる。`sort: 'left'｜'right'` |
| combo(categories, series, {y, y2, stack, stackAreas}) | 複合グラフ（縦棒・折れ線・面）。系列ごとに `axis: 'left'｜'right'` を指定できる（棒と面は既定で左、左軸に棒があるときの折れ線は既定で右）。値は単位つきで全部書き、入らないものは `<desc>` に残る |
| compare(rows, cols, cells, {corner, transpose}) | ○△× と理由を併記した比較表。セルは `[マーク, 理由]`、`null` は未評価。マークはセル左の中央に置き、理由との間を破線で区切る。印のいらないセルは `['-', 理由]`（理由だけを幅いっぱいに書く）。推奨の列は `highlight: [列名]`（枠と塗り、`highlightLabel` の札つき。札は `推奨` が既定で 6 字まで）。`transpose: true` で縦軸と横軸を入れ替えて描く（選択肢を縦、比較軸を横。`cells` の書き方は変わらない。比較軸は 6 つまで、選択肢は 20 まで。`highlight` とは併用できない。`corner` は選択肢の見出しになる）。評価には必ず理由を書く。理由を本文やノートに書いて印だけを並べるなら `matrix`（JSON spec でも、どのセルにも理由が無い compare は `matrix` を案内する誤りになる。ADR 0128） |
| harvey(rows, cols, values, {levels, highlight}) | ハーベイボールの評価表。値は 0〜4（四分円の数）、`null` は未評価。形（扇）で段階を示し、凡例つき。`[3, '理由']` と書くと、ボールの横に破線で区切って理由を書く |
| pyramid / curve | ピラミッド、曲線 |
| people(total, count, {cols, size, gap, align, tone, alt}) / dots(values, {zones, lowLabel, highLabel, min, max, r}) | 人数の絵（`people(100, 76)` = 100 人中 76 人）、レーン上の点の分布。下の「人数の絵とレーン上の点」 |
| math(tex, {role, inline, align, tone, alt}) | TeX の数式（MathJax で輪郭にして SVG へ。Web フォント・foreignObject 不要）。下の「数式」 |
| quadrant({x, y, grid, cells, items, arrows, preset}) / quadrant.preset(name, opts) | 象限図・分類マトリクス（2×2・3×3・任意の N×M）。軸は名前と両端の言葉（`x: {title, low, high, reversed}`）、マスは文字の見出し（`cells[行][列]`: `{title, note, tone}`）、項目は `{label, cell: [列, 行]｜at: [x, y], size?, tone?, group?, id?}`。プリセット `bcg｜ge｜ansoff｜nineBox｜impactEffort｜risk｜stakeholder｜positioning｜eisenhower｜actMatrix`。十字の交点の言葉は `centre`。重なりは出ない。詳細は下の「象限図・分類マトリクス」 |
| chevron / funnel / cycle / venn / concentric / emblem / valueChain | 流れ・絞り込み・循環・集合・階層・図形に入れた文字・価値連鎖を表す flowShapes（`cycle` の `links` で多角形の相互作用、`concentric` の `sectors` で扇形に区切った的も）。各項目の `id` は `connect()` / spotlight の対象。詳細は下の「flowShapes」 `focus` で「今ここ」（下の「図の中の「今ここ」」）。 |
| wordart(text, {style, writing, size, tone, gradient, outline, shadow, glow, bevel, extrude, reflection, arc, rotate, flip, font, plate, limit}) | 太字・縁取り・影・光彩・立体・反射・グラデーション・弧・回転の飾り文字と**縦書き**を band 1 つで。下の「ワードアート・縦書き」 |
| plane({x, y, points, lines, dims, labels}) | 座標平面。軸・目盛り・点・補助線・**寸法線**・ラベルを、座標の単位のまま宣言する（地図 ↔ 画像の座標変換、位置の誤差）。`yDown: true` で画像座標。ラベルが、他のラベル・軸と矢印・目盛り・点・補助線・寸法線に重なる、または図からはみ出すと検査で止まる（寸法線の文字は、その線の上に載るのが正） 。`paths: [{through: [点の id か座標…], smooth?, dashed?, tone?, arrow?, reveal?}]` で複数点を通る線を引く（実線が既定。`smooth: true` は点を必ず通る曲線で、x が増える道筋は単調な 3 次補間（値を行き過ぎない）、そうでない道筋は centripetal Catmull-Rom。`smooth` なしは折れ線。曲線が軸の外に出る・ラベルに重なると検査で止まる。`examples/plane-paths.ts`）。`grow: true` を付けた path は、段階（`reveal`）ごとに、出ている点までの曲線を同じ形のまま伸ばす（`examples/plane-grow.ts`）。点のラベルは `labelAt` を書かなければ右に置き、線や他のラベルと重なるときは空いている側（左・上・下・斜め）へ自動で移る。`labelAt` で側を書くとそのまま、`labelOffset: [dx, dy]` で位置をずらせる。自動の置き場は寸法線（延長線を含む）・補助線・軸・目盛りも避ける。軸に `categories: ['営業', '開発', …]` を書くと、レーン名・段階名が 1, 2, 3 … の位置の目盛りになる（`max` は個数 + 1）。**Wardley Map**: `stages: ['起源', 'カスタム', '製品', 'コモディティ']` で x 軸を名前つきの列に分け（既定は同じ幅。`{name, to}` で右端の x を書ける。列の名前が目盛りで、`x.ticks` / `step` / `categories` とは併用不可。`lines` の `dashed` の既定は実線になる）、境目に破線を引く。点に `evolves: {to: x}` を書くと、移動先に薄い輪と、そこへの破線の矢印を描く（近すぎる・他の点に重なると検査が止まる）。依存線は `lines` の `dashed: false`、y 軸の端ラベルは `ticks: [{at, label}]`（`examples/wardley-map.ts`） |

`wf.*`: col / row / card / spacer、text / btn / input / select / chip / tabs / appbar / seek、kv / stat / list / table / alert、map / video / heat / pointcloud / chart / image。
map・video 等は残りの高さを埋める。`overlay` / `overlayRight` でチップ、`label` / `stamp` で枠内の文字。

**画面全体は粗く、部品は別の図で詳しく**（ワイヤーフレームの進め方）:

- 粗い全体像: `wf.region(名前, {n, emphasis, hint})`。領域の名前と見る順だけを示す。`n: true` で、読む順に自動採番。
- 部品の構成: `wireframe(部品, {frame: 'light' | 'none', h: 'fit'})` で、画面の太い枠を使わず、中身の高さに合わせる。`parts: {level: 1, evidence: 2}`（または `true` で自動採番）で、部品の**内側**に番号を付けられる（`wf.insight`、`wf.robot`、`wf.fusion`、`wf.compare`）。
- 部品の状態: `stateMatrix()`。`state: 'missing' | 'disconnected' | 'loading' | 'empty' | 'stale'` は、**どの部品にも**付けられる（映像・地図は斜線、一覧・カード・数値は骨組み。`stale` は読めるまま、点線の枠と札）。`fusion` の `layers: [{label, state}]` で、層ごとの状態も示せる。
- 部品: `wf.fusion`（カメラ・点群・赤外線の重ね）、`wf.compare`（左右の比較）、`wf.robot` / `battery` / `signal`（機体状態）、`wf.insight`（根拠と取得時刻が必須の所見）、`wf.breadcrumb`、`wf.toggle` / `checkbox` / `radio` / `slider`、`heat` の `scale` / `probe`、地図マーカーの `id` / `shape` / `heading` / `fov`。
- `check` が見ること: 図の番号と注釈の一対一（`wf-callout-no-note` / `wf-note-no-callout` / `wf-callout-gap`）、状態の一覧の「未設計」と必須の状態（`wf-states-todo` / `wf-states-required`）。

### 小さな制約の解消（枠なしの group、表の行高、stamp）

- **見出しの帯** `group(children, {title, header: 'band'})`（ADR 0143）: 題名を、枠の色（トーンの線の色。`stroke` を書けばその色）で塗った帯に載せる。帯は枠の上端から枠の幅いっぱいで、題名が折り返すと帯も高くなる。文字は白と本文の色のうち帯に対して読みやすい方（暗い配色・`appearance: 'auto'` でもその側の色で選ぶ）。`titleTone` を書けばそれに従う（帯の上で読めなければ `a11y-text-contrast` の警告）。`row` / `areas` / JSON の `board` で横に並べた帯は、いちばん高い帯にそろう。`title` が要り、`frame: false` とは併用不可。`frameStyles` にも `header` を書ける。帯の色は枠の色なので、`c1`〜`c4` の帯は白黒にすると近い（L* で 10 以上離れるのは `c1` と `c3` だけ。近い組は `gray-tone-collision` が知らせる）。段ごとに色を変えるなら `c1` と `c3` の組にするか、題名に段の名前を書く。例: `examples/group-header-band.ts`
  ```ts
  row([
    group([box({title: '計画'})], {title: '段 1 計画', tone: 'c1', header: 'band'}),
    group([box({title: '実行'})], {title: '段 2 実行', tone: 'c3', header: 'band'}),
  ])
  ```
- `group(children, {frame: false})`: 枠も title も付けない入れ物（pad 0）。row に table / plane / banner を並べるとき、group で包んでも外枠が二重にならない。`title` / `tone` / `dashed` / `icon` / `stroke` / `frameStyle` と一緒には使えない（出ないので throw）。row の中で高さがそろっても、中身は上詰めのまま（`valign: 'center'` / `'stretch'` を書けば、枠付きの group と同じく動く）。
- `table(columns, rows, {cellH})`: 全行（見出しも）を同じ固定高にして、文字を縦中央にそろえる。足りなければ throw（伸ばさない）。未指定の表は従来どおり。`stateMatrix` の `cellH` と同じ意味。
- 表の行ごとの高さ: 行を `{cells: [...], h: 60}` と書くと、その行だけ固定高にする。見出し行は `table(..., {headerH: 30})`。優先順は 行の `h` > `headerH`（見出し行のみ）> `cellH` > 内容に合わせた高さ。固定した行は文字を縦中央にそろえ、足りなければ `h` / `headerH` / `cellH` のどれが小さいかを書いて throw する（伸ばさない）。
- `table(..., {dense: true})`: 行の上下の余白を 8px から 4px に詰める（文字は 14px のまま。title の帯は変えない）。`cellH` / `h` / `headerH` と併用でき、固定高が優先される。ただし「その行に必要な高さ」は dense の余白で計算するので、dense なしでは足りない高さでも dense なら通る。`h` / `headerH` / `dense` を使わない表の出力は変わらない。例は `examples/table-row-h.ts`。
- `table(columns, rows, {rowHeader: true})`: 左端の列を行ラベルにする。行ラベルのセルは**常に `soft` で塗り、太字**にし、右側に太い縦罫線（幅 3、文字色）を引く（塗りに頼らない区別）。見出し行との左上のセルは見出し行のまま。`cellH` / 行の `h` が無いときは本文と同じく上揃え、あるときは縦中央。行ラベルの折り返しも行の必要高さに入り、`h` / `headerH` / `dense` / `cellH` と併用できる。行の `tone` が `accent` / `new`（塗りが `soft`）だと行ラベルと本文が同じ塗りになるので `rowheader-tone-collides` を warn する（`muted` / `removed` は塗りが `code` なので出ない）。列が 1 つだけだと throw。`rowHeader` を使わない表の出力は変わらない。例は `examples/table-row-header.ts`。左上の見出しは空（`label: ''`）にできる（JSON spec でも、`rowHeader: true` のときの左上だけ。HTML では `<th>` でなく `<td>` になる）。空のセル `''` は何も描かない（ダッシュは出ない。「該当なし」を伝えたいなら `—` や `対象外` と書く）。JSON spec の table も `""` で空のセルを書ける（ADR 0128）。
- **表のインラインのコードと注の行**（ADR 0138）: セルの `text` に文字列と `em.code('acme --version')` の配列を書くと、その所だけ等幅の文字を薄い地（`code`）の上に描く（`{text: [em.code('acme login'), ' でログイン']}`、`cell([...])`）。コードの文字は 1 行・先頭と末尾に空白なし・空白は 1 つずつ。行をまたいで切らない（セルより長いコードだけ空白で折る）。コードの文字は行の色にかかわらず `text`。セル全体が `mono` のセルには書けない。表のセル以外（箱の `body` など）には書けない。行を `{note: '…', tone?}` にすると、全部の列にまたがる注の行になる（左寄せ、既定は `code` の塗りに `muted` の文字、`tone` を書けば `{cells, tone}` の行と同じ色。列の線と `rowHeader` の扱いは注の行で切れる。`note` にも `em.code` を書ける）。注の行だけの表は throw、注の行がセルの行より多いと `table-note-rows` を warn。HTML ではコードが `<code>`、注の行が `<td colspan>`。PPTX では注の行が結合したセル（`gridSpan`）、コードが BIZ UDGothic の run（地は `highlight`。設定の `font` にかかわらない）。JSON spec の table も、列とセルの `mono`（`{"text": "…", "mono": true}`）、`{"text": ["…", {"code": "…"}]}`、`{"note": …}` を書ける。例は `examples/table-code-note.ts`。
- `stamp: '架空の例'`: box / banner / group の右下に小さなチップを出す（「架空の例」「イメージ」「要確認」）。内容の下に 1 段ぶんの帯を確保するので、本文に重ならない。枠より幅が広いスタンプは throw せず、折り返してチップを行数ぶん高くする（`note` は最小の文字なので縮めない）。3 行以上になる、または 1 語がチップより広いときは、全行を描いたまま（チップが行数ぶん高くなる）`check` が問題 `stamp-too-wide`（短くする／枠を広げる）として知らせる。画面部品（wf）の `stamp` は従来のまま。
- **声の吹き出し** `box({title, body, quotes: ['声の例 1', '声の例 2']})`（ADR 0149）: 箱の本文の下に、人の声（短い一言）を小さな吹き出しで並べる。例: `examples/box-quotes.ts`
  - 吹き出しは書いた順に左から右へ流し、入らなければ次の行へ（横の間 8px、行の中は上そろえ）。箱の `align` が `center` / `right` なら、各行をその寄せにする。吹き出しの上の辺から小さなしっぽ（6px）が上を指す。
  - 文字は `note`（14px。`textScale` で大きくなる）で、色は箱のトーンによらず本文の色、塗りは白、線は箱の枠の色（1.5px）。薄くした箱では線も文字も `muted`。`\n` で改行する。`em.*` の強調は受けない。
  - 幅は「文字 + 左右 10px」を 4px の格子に切り上げた値。箱の内側（幅 − 左右の `padX`）より広い声は、内側の幅で折り返す。1 字も入らないとき（`padX` を大きくした狭い箱）は、描いたまま `check` が問題 `quote-too-wide`（箱を広げる／`padX` を小さくする）として知らせる。
  - 箱は声の帯の分だけ高くなる(声のある箱の高さは 4px の格子に切り上げ、帯と枠の下端の間は `padY`、ただし 4px 以上)。帯は枠の下端に寄せる（`stamp` と同じ）ので、`row` で高さがそろった箱どうしでは、声の行が横にそろう。本文と帯の間の空きは `layout-unused-space` に数えない。`stamp` と一緒なら、本文 → 声 → `stamp` の順。
  - 置けるのは枠のある `box()` だけ。`quotes: []`・空白だけの声・`frame: false`（`node()`）は throw。`fit: 'content'` の幅は最も広い吹き出しも含む。HTML では SVG から描き、PPTX では吹き出しが SVG と同じ形のフリーフォーム（文字は折り返さない）になる。JSON spec の `board` にはまだ書けない。
  - 1 行に並ぶ数（箱の幅は図の幅 940 のとき。`preset: 'ebook'` は `textScale: 1.25` で文字 18px）:

    | 箱の幅（内側） | 字 | 6 字 | 11 字 | 16 字 | 25 字 |
    | --- | --- | --- | --- | --- | --- |
    | 全幅 900（860） | 14px | 7 | 4 | 3 | 2 |
    | 2 列 440（400） | 14px | 3 | 2 | 1 | 1 |
    | 3 列 288（248） | 14px | 2 | 1 | 1 | 折り返す |
    | `preset: 'ebook'` の全幅 600（560） | 18px | 4 | 2 | 1 | 1 |
    | `preset: 'ebook'` の 2 列 288（248） | 18px | 1 | 1 | 折り返す | 折り返す |

  - 声の帯が足す高さ（吹き出しの行ごとに、しっぽと上との間の 12px + その行のいちばん高い吹き出し。1 行の吹き出しは 14px で 32px、18px で 40px）:

    | 箱の幅 | 字 | 7 字 × 2 | 11 字 × 3 | 25 字 × 2 |
    | --- | --- | --- | --- | --- |
    | 全幅 900 | 14px | 44px（1 行） | 44px（1 行） | 44px（1 行） |
    | 2 列 440 | 14px | 44px（1 行） | 88px（2 行） | 88px（2 行） |
    | 3 列 288 | 14px | 44px（1 行） | 132px（3 行） | 128px（2 行） |
    | `preset: 'ebook'` の全幅 600 | 18px | 52px（1 行） | 104px（2 行） | 104px（2 行） |
    | `preset: 'ebook'` の 2 列 288 | 18px | 104px（2 行） | 156px（3 行） | 200px（2 行） |

  - 狭い箱では吹き出しが 1 行に 1 つになり、箱がかなり高くなる。狭い箱では声を短くするか、吹き出しにせず `lines` で書く: `box({title: '段 1', lines: [{text: '「声の例 1」', tone: 'muted'}]})`（11 字 × 3 を 3 行で書くと 14px で約 60px）。

### 矢印を group の枠で止める（`connect({via})`）

`connect('memo:right', 'c1:left', {via: {to: 'group'}})` は、`c1` を囲む枠のある group の枠の左辺で矢印を止める。枠の中に線を引き込まず、枠全体が受け手であることを見せる（ADR 0069 D2）。

- 止める枠は、その箱を囲む枠のある group のうち、もう一方の端を含まない**いちばん外側**のもの。辺は参照の `:side`、辺の上の位置は箱の範囲（`@t` も箱の範囲に対して読む）。高さの違う 2 つを水平にそろえる働きも、今と同じに効く。
- `via: 'group'` は、枠のある group の中にある端すべてに効く。`{from: 'group'}` / `{to: 'group'}` は、その端だけ（その端が枠のある group の中になければ誤り）。
- 誤り: 端に辺がない・`center`、辺がもう一方の端と反対を向いている（線が枠を横切る）、端が group の id そのもの（`{from}` / `{to}` のとき。もともと枠の辺に着く）、elbow の最後（最初）の脚が枠の辺の上を走る（`a:right` → `c:top` のように、横から入る折れ線が上辺に着く。相手の端も上下の辺にするか直線にする）、`route` が `loop-under` / `loop-side`。
- `via` のある矢印は、すべての帯を置いた後に引く（重なりの順で最後に描かれる）。グラフの検査（`graph-orphan-node` など）は、今どおり箱どうしの線として読む（枠の中のほかの箱は、つながったことにならない）。

**Claude のスライド（`svg-diagram slides`、ADR 0122）**: `svg-diagram slides <図.ts>... --out <dir>` は、Claude の Slides の型が読むファイル（`project/deck.json`・`project/deck.css`・`project/slides/*.html`）を書く。Slides の型から作ったアーティファクトへ `publish_files` で送ると、編集できるスライドになる。

- 箱と文字は、編集できる部品になる。線は x-connector になるが、箱を動かしても線はついてこない。
- 図形にできない帯は絵になり、中の文字は輪郭にする。
- デッキの JSON（`pptx-deck` と同じもの）を 1 つ渡すと、デッキを 1 枚ずつのスライドにする。どのスライドも同じ倍率で写すので、見出しの大きさと位置がそろう。パンくず・進み具合・頁番号は倍率をかけず、型の決まった場所に 24px で置く。見出しは `<h2>`、ノートは `<aside>` になる。
- 写真などのラスタ画像を含む絵は `assets/` に PNG で書き、`uploads.json` に並べる。アップロードしたあと、`svg-diagram slides --urls <dir> 0=/_blob/<id> ...` で、スライドに画像の住所を入れる。
- `--out` は、新しいフォルダか空のフォルダ、または前の書き出しのフォルダ(`project/deck.json` と `uploads.json` がある。`uploads.json` は絵が無くても `[]` を書く)にする。前の書き出しなら、そのスライドと画像を消してから書く(Slides の型は、フォルダにあるスライドをすべて見せるため)。ほかのフォルダは断り、何も消さない。
- 線は x-connector になるが、箱には付かない(箱を動かしても線はついてこない)。
- 写せない部品(読めない図形や、回転した図形)があれば、問題として止める。
- 24px 未満の字は警告する。Slides の上限（1 枚 500KB など）を超えると、何も書かずに失敗する。

**PowerPoint（`svg-diagram pptx` / `pptx-deck`）での貼り付け**: 矢印の端は、箱の図形に貼り付ける（箱を動かすと線がついてくる）。ただし `via` で枠に止めた端は貼り付けない。箱に貼ると、箱を動かしたとき（LibreOffice では開いたとき）に、線が箱の辺へ、つまり枠の内側へ引き直されるため。貼らない端は、図形を動かしてもついてこない（ラベルが箱について動かないのと同じ種類の制約）。PowerPoint で開いたときの見た目は SVG と同じ。

**知られた制約（LibreOffice）**: LibreOffice Impress は、開いたときに貼り付けから経路を作り直す。そのため、辺の真ん中から動いた端（`'a:right@0.3'`、高さの違う箱を水平にそろえた端、`versus` の共通部への垂直な線）は、LibreOffice では辺の真ん中に戻る。PowerPoint では書かれた座標のまま描き、箱を動かせば線がついてくる。PowerPoint での編集のしやすさを優先している（ADR 0027、ADR 0069 D2）。

## くり返しをまとめる書き方
同じ指定を図の中で何度も書くときの、まとめ方。

### 大きな数値と棒グラフ

`stat(value, label, opts)` は、大きな値と補足ラベルを中央揃えにした plain の `box()` を返すため、そのまま `row()` に入れられる。`size` は `'stat'`（34px、既定）または `'display'`（56px）。`tone` は値の文字色で、ラベルは muted。`'accent'` だけは箱も accent の塗り（`tones.accent.fill` の上書きに従う）にし、白黒でも plain の数値と見分けがつく。`'solid'` / `'solid-danger'` は箱全体を濃く塗り、文字は白。色分けのトーン `'c1'`〜`'c6'`（ADR 0109）は箱をそのトーンで塗り、値とラベルは塗りの上の文字の色（`c5`・`c6` は白）にする。他の tone は箱の見た目を変えない（`'new'`・`'changed'` など stat の型に無い値や打ち間違いは、何も変えず、info の `stat-tone-unused` で知らせる）。値は折り返さない。箱の幅に収まらなければ、1px 刻みで 24px（canvas / fill では `round(24 × 倍率)`。下限は `min(run.size, max(round(24 × 倍率), minText))`）まで自動で縮め、縮めたら info の `stat-fit-shrunk` を出す（同じ列の `stat` と大きさがそろわない。`accept` で許容できる。箱を広げるか値を短くするとそろう）。それでも収まらなければ検証エラーで、下限・実測の幅・箱の幅と `fix:` の行（箱を広げる / 値を短くする / 単位をラベルへ）が出る。`size` の語彙は `'stat'` / `'display'` の 2 段のまま。収まっている図の出力は変わらない。

```ts
row([
  stat('76%', '導入前', {tone: 'danger'}),
  stat('31%', '導入後', {tone: 'accent', size: 'display'}),
])
```

**数字の出典と根拠の強さ**: `stat(value, label, {source, confidence})` は、箱の 3 行目に `出典: <source>  ◎ 一次資料` を足す（14px・muted・中央。`solid` / `accent` の箱では色を付けず箱の文字色）。`confidence` は `'primary'`（◎ 一次資料）/ `'secondary'`（○ 報道・二次資料）/ `'unverified'`（△ 未確認）で、記号と語で伝え、色は使わない（ラベルの差し替えは不可）。`source` は必須で、`confidence` だけを書く・`source` が空や複数行だと throw。`hero({stat: {...}})` でも同じオプションが使える。箱の高さは 3 行目のぶん増え、出典が長いと箱の中で折り返す（長い出典は本文へ）。縮小（上）の対象は値だけで、3 行目は縮めない。`source` を書かない `stat` の出力は変わらない。　記号（◎ ○ △）の意味を図に書かない運用なら、`confidenceStyle: 'text'` で記号なしの語だけ（`一次資料`）にするか、`confidenceLabels: {primary: '一次資料（公的統計）'}` で文言を差し替える。多くの `stat()` に同じ指定をするなら、`const s = (v, l, o) => stat(v, l, {confidenceStyle: 'text', ...o})` のような自作の関数に包む。
`diagram({evidenceCheck: 'info' | 'strict'})` を書いた図だけ、`source` の無い `stat`（`row` / `hero` の中も）ごとに `stat-no-source`（`数字 76% に出典がない`）を出す。`'strict'` で warn（`check --strict` で落とすならこちら）。書かなければ検査は出ない。描画は変わらない。許容する数字は `accept: {'stat-no-source': '理由'}`。`.svg-diagram.json` での既定は未実装。

`bars(data, opts)` は横棒（既定）、縦棒（`dir: 'v'`）、積み上げ（`stack: true`）を描く。`series` は `a | b | c` で、それぞれ accent / text / muted。棒ごとに `tone: 'accent' | 'danger' | 'muted'` も選べる（`danger` が赤。`series` とは併用できない。`examples/spotlight-dim-fill.ts`）。意味を持たない色分けのトーン `c1`〜`c6`（ADR 0109）も書け、その棒はトーンの塗りと枠で描く（箱と同じ見た目。値の文字はトーンの文字の色）。**グループの凡例**: `bars(data, {groups: [{id: 'cloud', label: 'クラウド型', tone: 'c3'}]})` と項目の `group: 'cloud'` で、グループの棒をその色で描き、`legend: 'auto'` がグループの `label` を凡例に載せる（担い手 `owners` と同じ仕組み。グループは 1〜6 個、色は `c1`〜`c6` で 1 つずつ。`group` と `tone`・`series` は併用できない。JSON spec の `bars` にも書ける。例は `examples/bars-groups.ts`、ADR 0113）。`max` を省くと通常は最大値、積み上げでは合計値になる。値ラベルは必ず描かれ、`unit` は値の後ろに付く。各項目の `id` は `connect()` のアンカーとして使える。

**範囲の浮き棒（`range` / `rangeBars`）**: 見積りの幅や信頼区間のように「最小〜最大」を 1 本で描くなら、データに `value` の代わりに `range: [lo, hi]` を書く（`rangeBars([{label: '設計', range: [3.2, 5.8]}], {unit: '万円'})` も同じ。`value` と `range` はどちらか 1 つ）。棒は 0 から伸びず、`lo` から `hi` まで浮く（軸は 0 から。`max` を省くと、いちばん大きい `hi`）。値の文言は `3.2〜5.8万円`、`<desc>` も範囲で書く。`0 <= lo < hi` で、`lo` が負だと止まる。`stack` / `cumulative` / `hideZero` / `replaces` とは併用できない。範囲を読むための凡例は自動では出さない（棒の両端と文言が説明する）。例は `examples/bars-range.ts`。 点推定や基準の線（比・差）が要るなら `forest`（ADR 0084）。

```ts
bars([
  {id: 'before', label: '導入前', value: 76, series: 'a'},
  {id: 'after', label: '導入後', value: 31, series: 'b'},
], {max: 100, unit: '%'})

bars([
  {label: '企画', value: 16, series: 'a'},
  {label: '実装', value: 34, series: 'b'},
  {label: '運用', value: 50, series: 'c'},
], {max: 100, unit: '%', stack: true})
```

出し分けの指定（既定はすべて従来どおり）。

| 指定 | 内容 |
|---|---|
| `labels: 'all' \| 'category' \| 'none'` | 値ラベルとカテゴリラベルの両方（既定）／カテゴリだけ／どちらも出さない |
| `axis: false` | 目盛りの数値・目盛り線・値の軸線を消す。棒の立つ基線は残る（横棒は x = 0 の縦線を引く） |
| `grid` | 目盛りに沿った格子。既定は `axis` に連動。`axis: false, grid: true` は throw |
| `baseline: false` | 基線も消す |
| `valueFormat` | 値の書き方。既定は、整数はそのまま（1055 は 1055）、小数は有効数字 3 桁（ただし整数部は削らない: 1055.5 は 1056）。`'exact'`（与えた数のまま）、小数の桁数（`1` なら 1055.3）、関数（`` v => `${v}件` ``）も書ける |
| `barRatio` | 棒の幅の比率（0 < r ≤ 1）。指定すると最大幅の上限（縦棒 64px）を外す。`1` で棒が接して階段になる。横棒は行の高さ（28+18）に対する棒の高さ。省略時は従来の幅。`stack` とは併用できない |

`labels` が `'all'` でなく `axis: false` のとき、図から値は読めない。ハードル（高さが値に比例する壁）や階段のような「量の感じ」を見せる図で使い、**数値は本文・`caption`・隣の表など図の外に必ず書く**（長さや色だけで量を伝えない）。そのとき SVG の `<desc>` に値の列（`値: A 20%、B 40%`）を自動で追記する（`diagram({desc})` を自分で書いた図には追記しない）。doc 媒体で題名がない図は、`<title>` も `<desc>` も出ないので `bars-values-hidden` で warn する。reveal の段階ごとのファイルの `<desc>` は、その段階で見えている要素だけを挙げる（まだ出ていない値・消えた値は入らない）。目盛りも値ラベルも出さない縦棒は、`height: 60` のような小さい図が書ける（目盛りか値ラベルがあるときの最小の高さは従来のまま）。棒が 1px 以下になる図は throw ではなく `bars-thin-bar` の warn。例は `examples/bars-bare.ts`。

### 人数の絵とレーン上の点（people / dots）

`people(total, count, opts)` は、人のアイコン `total` 個を行ごとに並べ、先頭の `count` 個を強調する（「100 人中 76 人」）。強調は塗りつぶし、残りは輪郭だけなので、色が見えなくても数が読める。`cols` の既定は 10 個以下ならその個数、それ以上なら平方根の切り上げ（100 → 10 列）。

- 色: `tone`（強調の塗り。`'accent'` 既定 / `'danger'` / `'muted'`）と `rest`（輪郭の色。既定 `'muted'`）。「悪い数字」に見せたくないときは `accent`、灰色の図（例: 経営者の認識）は `tone: 'muted'`。
- 2 色: `people(100, [35, 47], {tone: 'accent', tone2: 'danger'})` は、先頭の 35 個を `tone`、続く 47 個を `tone2`、残りを `rest` で描く（`k1 + k2 > total` は throw。`tone2` の既定は `danger`、`tone` が `danger` なら `accent`）。2 色は色だけの違いなので、`side` / `alt` / 近くの文に**どちらが何人かを書く**（`examples/people-two-tone.ts`）。
- 数字: `side: {value: '76%', label: '離脱した', tone?, size?: 'stat' | 'display'}` で、グリッドの右横・縦中央に大きい数字と一行のラベルを置く（`stat()` を下に積むより縦が短い）。`side` の `tone` は数字の色で、アイコンの `tone` とは別に選べる。
- 寸法: アイコンは `size`（既定 28px）、間は `gap`（既定 8px）。10 列の幅（高さ）は `10 × size + 9 × gap` で、`size: 28, gap: 8` なら 352px、`size: 24, gap: 6` なら 294px、`size: 20, gap: 4` なら 236px。`side` を付けると、これに 24px + 数字の幅（`stat` で約 100px、`display` で約 150px）が足される。10×10 を 2 つ縦に積むと 600px を超えるので、スライドでは `size: 20〜24` にするか、`row([group([people(...)], {frame: false}), group([...], {frame: false})])` で横に並べる（`examples/people.ts`）。
- そのほか: `align`（`'center'` 既定 / `'left'`）、`alt`（既定 `76 / 100`）、`id`。列に収まらないときは throw（`cols` / `size` / `gap` を見直す）。`side` を付けない図では数字の文字を持たないので、`stat()` / `caption()` を並べる。数字は図の外にも書く前提（ADR 0002 の量の部品と同じ）。

`dots(values, opts)` は、横のレーン（軸）に点を置く。値は `min`..`max`（既定 0..1）の位置で、近い点は上へ積むので**点は決して重ならない**（座標は 4px 格子に載るので lint の `coordinate-grid` も通る）。`zones: [{from, to, label, tone?}]` はレーンの一部を、淡い色の帯（点の背景）と軸上の濃い帯で示し、ラベルを下に置き、帯の中の点を `tone`（既定 `'danger'`）の濃い色で塗る。点は既定で半径 10px（直径 20px。`r` で 2〜24px）（点ごとに `{at, tone}` で上書き可）。帯は重ねられず、ラベルが互いに重なる・図からはみ出す・`height` が一番高い山に足りないときは throw。`lowLabel` / `highLabel` は両端の文字、`r`（10px）、`width` / `height`、`alt`、`id`（`spotlight` の対象にできる）。`reveal` は付けられない（`examples/dots-lane.ts`）。

```ts
people(100, 76, {tone: 'danger', alt: '100 人中 76 人'})
dots([0.04, 0.1, 0.12, 0.5, 0.9], {
  zones: [{from: 0, to: 0.3, label: 'ついてこれない人'}, {from: 0.3, to: 1, label: 'ついてこれる人', tone: 'accent'}],
  lowLabel: '遅い', highLabel: '速い',
})
```

### 組織図・階層図（`tree`）

```ts
tree({
  label: '開発本部', sub: '本部長', tone: 'accent',
  children: [
    {label: 'プラットフォーム部', id: 'pf', children: [{label: 'インフラ'}, {label: 'SRE'}]},
    {label: 'プロダクト部', children: [{label: 'Web'}, {label: 'モバイル'}]},
  ],
}, {dir: 'down'})
```

- 座標は書かない。親は子の列の中央に、同じ階層は同じ高さ（`dir: 'right'` なら同じ左端）に並び、重ならない。配置の計算は `lib/graph-layout.ts`（ほかの自動配置の図と共通）。
- 節は、太字の `label` と、薄い `sub`（役職・人数など）。`maxNodeW`（既定 200px）を超えると折り返す（句読点はぶら下がることがある）。`tone` は `box` と同じ。
- 兄弟が多くて図の幅を超えるとき、`dir` を省略するか `dir: 'auto'` にすると、節を狭め（`maxNodeW` 200 → 110）、`right` に回して収める（`mindmap` は `layout` を変えず、`maxNodeW` を省略したときだけ狭める）。`dir` / `maxNodeW` を書いた図は変えず、試した案を書いて止まる（`dir: 'right'`、`maxNodeW` を小さく、階層を分ける。`mindmap` は `layout: 'list'`）。詳しくは「幅に収まらない自動配置の図」。
- `id` を付けた節は、`connect()` の端点（`connect('pf', '外部')`）。`tree()` 自身の `id` は、図全体の端点と spotlight の対象。`reveal` は図全体に付く。例は `examples/org-chart.ts`、`examples/org-chart-right.ts`。

`mindmap(root, {layout, edges, sides})` は同じ節の書き方で、`layout` を替えるだけで形が変わる（既定は `radial`）。

| `layout` | 形 | 使いどころ |
|---|---|---|
| `radial` | ルートを中央に、枝が左右へ。書いた順に、前の半分を右、残りを左へ振り分け（高さで釣り合わせ、どちら側も上から下へ）。`sides` でルートの子を左右に固定 | 発想、全体像 |
| `right` / `left` | 起点を左（右）端に置き、片側へ親→子→孫と展開（ロジックチャート） | 大きなテーマを分解する |
| `down` / `up` | 上（下）から下（上）へ分岐するツリー。兄弟が多いと幅を超える | 分類、階層 |
| `org` | ルートの下に子が横一列、各子の下に子孫のリストが字下げでぶら下がる（組織図型） | 組織、役割 |
| `list` | 全ノードを縦に並べ、字下げで階層を示す（アウトライン） | 議題、ToDo |
| `brace` | 右へ展開し、親から子へ `{` のブレースで分解する（ブレースマップ） | 全体と部分の分解 |
| `fishbone` | ルートが魚の頭（右）、背骨に斜めの骨。ルートの子がカテゴリ（大骨）、その子が原因（中骨）、孫以下は原因の下に字下げでぶら下がる（小骨。下半分の骨では上下が逆になり、小骨が原因の上に付く）。特性要因図（`examples/qc-fishbone.ts`） | 原因分析 |
| `timeline` | ルートを左端に、横の軸に沿って子を上下交互に並べ、各子のリストが軸から遠ざかる向きに伸びる | 経緯、計画 |

`edges: 'curve' | 'straight'` は、`radial` / `right` / `left` / `down` / `up` で枝の線を滑らかな S 字・直線にする（ほかの形で指定すると、そう書いて止まる）。`sides` は `radial` のときだけで、ルートの子だけを `id` で左右に固定できる（深い節や未知の id は止まる）。幅を超えるときは、`layout` を `list` / `right` / `left` に替えるか、`maxNodeW` を小さくする。マトリクス型・ツリーテーブル型は、マインドマップの配置ではなく表なので `table()` で描く。節の `id` は `connect()` の端点になる。子の項目の `edge: {tone?: 'accent' | 'muted' | 'danger', line?: 'solid' | 'dashed' | 'dotted'}` は、その子を親とつなぐ線の色と線種（賛成 = accent の実線、反対 = danger の破線など。ADR 0081）。書かない木は今と同じ出力で、書いた木は線の最後の 24px がその項目だけの区間になるよう間隔が広がる。根・`from` の子・`brace` / `fishbone` / `timeline`・`edges: false` では書けない。子の項目の `tags: ['決定', {text: '反対', tone: 'danger'}]` は、その項目の箱の最上段に色付きの札を横に並べる（ADR 0081）。文字列は accent の札、`{text, tone}` の `tone` は `accent` / `danger` / `muted`。札は 1 項目に 3 つまで、1 つ 8 コードポイントまで（空文字・超過・未知の `tone` は、そう書いて止まる）。`sub`（2 行目）は別の情報に使い続けられ、札はその上、`label` の前に入る。札の色は、ふつうは札の色の塗りに白い文字。`solid` の箱の accent の札や `solid-danger` の箱の danger の札のように箱の塗りと同じ色になるときは、白い塗りに札の色の文字へ反転する。項目の `tone` が `muted` の箱、`diagram({spotlight})` で薄くした木では、札は muted の塗りに白い文字。札が広い項目は箱を広げる。帯ノード（`band` を持つ項目）には書けない。例は `examples/mindmap-tags.ts`。`edge` と `tags` は JSON spec の `mindmap` 部品の項目にも同じ形で書ける（`edge` を書けない配置や `edges: false` の図などの誤りは、spec の位置つきで返る）。`legend: 'auto'` は `edge` の色・線種も `tags` も凡例に入れない（意味は図ごとに利用者が決めるため。ADR 0081 D5）ので、必要なら `legend()` を手で書く。

```ts
const pro = {tone: 'accent', line: 'solid'} as const;
const con = {tone: 'danger', line: 'dashed'} as const;

diagram({theme: 'blue'}).add(
  mindmap({label: '導入するか', tone: 'accent', children: [
    {label: '費用が下がる', edge: pro, tags: ['決定']},
    {label: '移行に時間がかかる', edge: con, tags: [{text: '反対', tone: 'danger'}]},
  ]}, {layout: 'right'}),
  legend([{line: 'solid', tone: 'accent', label: '賛成の理由'}, {line: 'dashed', tone: 'danger', label: '反対の理由'}]),
)
```

`edge` / `tags` を書いたときだけ出力 SVG に新しく現れる属性・値（許可リストで SVG を検査する場合の一覧）は、[ADR 0081 の D6](docs/adr/0081-tree-branch-style-and-tags.md) にある。書かない木の出力は変わらない。

例は `examples/mindmap-branch-style.ts`、`examples/mindmap-tags.ts`、`examples/mindmap.ts`（radial）、`examples/mindmap-brace.ts`、`mindmap-fishbone.ts`、`mindmap-org.ts`、`mindmap-timeline.ts`、`mindmap-list.ts`。

### 状態遷移図（`stateDiagram`）

```ts
stateDiagram(
  [{id: 'idle', label: '待機'}, {id: 'run', label: '実行中'}, {id: 'done', label: '完了', final: true}],
  [{from: 'idle', to: 'run', label: '開始'}, {from: 'run', to: 'idle', label: '中止'}, {from: 'run', to: 'run', label: '再試行'}, {from: 'run', to: 'done'}],
  {initial: 'idle', dir: 'right'},
)
```

- 座標は書かない。状態を、遷移の向きに沿って層に分け（循環は、戻る遷移として逆向きに扱う）、交差が減るように並べる。`dir: 'right'`（既定）は左から右、`'down'` は上から下。
- `initial` は、黒い点と、そこから入る矢印。`final: true` の状態は二重の枠。`tone` は箱と同じ（`danger` のほか、主役の `'solid'` と異常の `'solid-danger'` は、塗りつぶして白い文字になる）。戻る遷移は同じ層の間で別の帯を通り、絡まない。
- 幅を超えるとき、`dir` を省略するか `dir: 'auto'` にすると、状態を狭め、`right` ⇄ `down` を替えて収める（書いた `dir` / `maxNodeW` は変えない。「幅に収まらない自動配置の図」）。層を 2 つ以上飛ぶ戻りの遷移は、`returns: 'outer'`（既定 `'inline'`）で状態の外側のレーンに回せる（`dir: 'down'` で自己ループがあると、レーンと重なることがある。`route` を書いた帯では重ならない）。1 本ずつ回すのは遷移の `route: 'outer'`（下）。遷移のラベルは、空いた所があれば帯の上下から図の余白（`pad.y`）より外には出さない。それでも図の上下に出るラベルは、`check` も（build の `svg-lint` と同じく）止める。
- 遷移は、直角に折れる矢印で、層を飛ばすものは間の状態を避けて迂回する。同じ 2 状態の間の行き来や、同じ側に出入りする矢印は、位置をずらして重ならないようにする（1 つから出る矢印は遠い行き先ほど先に、1 つへ入る矢印は近い尾ほど先に曲がり、互いに交差しない）。自己ループは、`dir: 'right'` では状態の上、`'down'` では右に出る。
- ラベルは、矢印の直線部分の脇に置く。矢印の先や、状態・ほかのラベルに重なるときは、矢印に沿って場所を探し、それでも入らなければ矢印の脇に動かす。それも無理なら `check` / `build` が、どのラベルが何に重なるかを書いて止まる。矢印が無関係の状態を貫くときも止まる。ラベルが長いと層の間隔が広がるので、図の幅を超えたら、幅と直し方（`dir: 'down'`、`maxNodeW`、ラベルを短く）を書いて止まる。
- 矢じりはマーカーではなく図形で描く（resvg は、左向きの終端マーカーを回さないため）。状態の `id` は `connect()` の端点で、`t.anchors.<id>` でも取れる。例は `examples/state-diagram.ts`。
- **1 本ずつ外側を回す（`route: 'outer'`。ADR 0123）**: 遷移に `route: 'outer'` と書くと、その矢印は状態の外側のレーンを回る。飛ばす層の数と向きは問わない（1 層の戻り、隣の層への前向きでもよい）。回る側は矢印の向きで決まり、**前向き（頭が後ろの層）は上（`dir: 'down'` で左）、戻り（頭が前の層。循環は、`initial` から、なければ書いた順の深さ優先で切った向きで決まる）は下（右）**。前向きと戻りが反対側に分かれるので、近道と戻りのレーンは交わらない。矢印は状態のレーンを向いた辺から出て、レーンを進み、頭のレーンを向いた辺へ入る（折れ 2）。その辺とレーンの間に別の状態か矢印があると、その端は横の辺から出て、隣の層の間で曲がる。同じ側のレーンは、層をまたぐ数の少ないものほど内側（同じなら書いた順）で、ラベルはレーンの直線の中央の外側に置く（段の間隔はラベルの厚みの分だけ広がる）。範囲が互い違いの 2 本を同じ側に回すと 1 回交わる。横の辺から出る端は、隣の層の間で曲がるので、そこを通るほかの矢印（同じ状態からレーンの側へ向かう中の矢印など）と交わることがある。外側の矢印がひし形の角に付くときは、外側の矢印が角を取り、そのひし形の答えの矢印は角に寄せない（辺から出る）。`route` を 1 本でも書いた帯では、`returns: 'outer'` で外に出る戻りも下（右）に固定し、同じ形で引く。`'inline'` は `returns: 'outer'` の帯でその戻りだけ中に残す。自己ループには書けない（いつも外側に出る）。隣の層どうしの矢印で、両端ともレーンを向いた辺から出せない（別の状態か矢印がある、その側にラベルのある自己ループがある、円・ひし形の辺が埋まっている）ときは、`route` を外すか `dir` を替えるよう言って止まる。書かない図は変わらない。
  ```ts
  stateDiagram([{id: 'a', label: '予約受付'}, {id: 'b', label: '取り置き'}, {id: 'c', label: '貸出中'}], [
    {from: 'a', to: 'b', label: '在庫あり'}, {from: 'b', to: 'c', label: '来館'},
    {from: 'a', to: 'c', label: '窓口で即貸出', route: 'outer'},   // 上を回る
    {from: 'c', to: 'b', label: '延長申請', route: 'outer'},       // 下を回る（内側）
    {from: 'c', to: 'a', label: '返却後に再予約', route: 'outer'}, // 下を回る（外側）
  ])  // 3 状態が横一列、交差 0・折れ 6（route なしでは交差 2・同じ線上の重なり 1・折れ 12）
  ```
- **交差を減らすヒント（`states-outer-hint`、warn）**: 状態遷移図の矢印が交差するか、同じ線上（4px 未満で 4px を超えて並ぶ）に重なるとき、そこに関わる矢印のうち `route` を書いておらず、層を飛ぶ前向きか戻りの矢印を `route: 'outer'` にして、同じ向き・同じ状態の幅で 1 回だけ試しに配置し直す。交差 + 重なりが厳密に減り、`check` の問題が増えないときだけ、名前と試した結果を言う（例: `a → c・c → b・c → a に route: 'outer' を書くと、交差 0 箇所・重なり 0 組になる`）。描く図は変わらない。`flowchart`・`decisionLadder`・`arrowDiagram` には出ない。`accept: {'states-outer-hint': '理由'}` で許容できる。今 `check --strict` を通っているもつれた状態遷移図が、これで新たに止まることがある。

### 判断のある流れ図（`flowchart`）

```ts
flowchart(
  [
    {id: 'start', kind: 'terminator', label: '新人からの相談'},
    {id: 'q1', kind: 'decision', label: '自分で答えられる？'},
    {id: 'a1', label: '回答する', sub: '終了'},
    {id: 'q2', kind: 'decision', label: '調べればわかる？'},
    {id: 'a2', label: '調べて回答する'},
  ],
  [{from: 'start', to: 'q1'}, {from: 'q1', to: 'a1', label: 'Yes'}, {from: 'q1', to: 'q2', label: 'No'}, {from: 'q2', to: 'a2', label: 'Yes'}, {from: 'a2', to: 'q1', label: 'まだ解決しない', line: 'dashed'}],
)
```

- 座標は書かない。`stateDiagram` と同じ配置（層に分け、直角の矢印で結ぶ）で、**既定は上から下**（`dir: 'right'` / `'auto'` も書ける）。節の `kind`: `process`（角丸の箱。既定。`sub` で 2 行目、`tone`、`icon` も）/ `decision`（ひし形。**質問が中に入り、文字の長さに合わせて大きくなる**）/ `terminator`（開始・終了の、両端が丸い箱）。`initial` / `final` は無い（開始・終了は `terminator`）。
- 矢印は `stateDiagram` の遷移と同じ（`label` / `line` / `tone` / `strong`）。判断から出る矢印の `label`（Yes / No など）は、ひし形のそばの矢印の脇に置かれる。判断から真下に出る矢印（2 本なら左右の角から、3 本なら左・下・右の角から）は、答えごとにひし形の角から出る（行き先が角の真下にないときは、ひし形の下の辺から。どの矢印の端も、ひし形の輪郭まで延びる）。
- **戻る矢印（やり直し）は、既定で図の外側を回る**（`returns: 'outer'`。判断へ戻る矢印は横の頂点に入る）。`returns: 'inline'` にもできる（別のノードを通ると build が止まる）。判断・開始終了の自己ループは書けない。
- ひし形は同じ文でも箱の 2〜3 倍の高さになる。判断が多い流れで縦に長くなるときは、`dir: 'right'` にするか、図を分ける（`aspect-tall` が知らせる）。レーン（担当）が要る業務フローは `swimlane` の `cols: 'auto'`（下の「業務フロー」）。
- 検査: 判断から出る矢印が 2 本未満・3 本以上・ラベルなし（情報 `flowchart-decision-edges`）。ほかは `stateDiagram` と同じ（`text-mid-word-break`・`edge-crossings` など）。例は `examples/flowchart.ts`、設計は ADR 0041。

### 判断のはしご（`decisionLadder`）

```ts
diagram({theme: 'blue', title: '来館者の受け付け', width: 640}).add(
  decisionLadder(
    [
      {q: '貸出票は書いてある？', yes: '窓口で受け付ける'},
      {q: '返却期限は守れる？', yes: '貸出の手続きに進む'},
      {q: '次回の入荷を待てる？', yes: '入荷の連絡を登録する', sub: '7 日間有効'},
    ],
    '後日の来館をお願いする',
    {numbered: true}, // 質問に 1〜N の番号（任意）
  ),
)
```

- 判断が **1 本の鎖**(最初に「はい」になった質問が答えを決める)のときの図。質問を左の列に縦に積み、「はい」は右の答えの箱へ、「いいえ」は真下の次の質問へ進み、最後の「いいえ」は最後の箱で終わる。`flowchart` は同じ形が斜めの階段になり、16:9 で 7〜8pt まで縮む。「いいえ」が別の列へ分かれる・戻る流れは `flowchart`。
- 段 `{q, yes, sub?, tone?, yesLabel?, noLabel?}`（`sub` と `tone` は答えの箱）。**最後の箱（第 2 引数）は必須**で、文字か `{label, sub?, tone?}`。選択肢は `yes` / `no`（矢印の言葉。既定 `はい` / `いいえ`。`''` で言葉なし。段の `yesLabel` / `noLabel` が優先）、`question: 'box' | 'diamond'`（既定は角の丸い箱。ひし形は行が高くなり、5 段で 9pt ほどまで縮む）、`numbered: true`（質問に 1〜N の番号を付ける。`box({step})` と同じ丸いバッジが質問の箱の左に付く。答えと最後の箱には付かない。`question: 'diamond'` とは併用できない）、`maxNodeW`、`id`、`scope`、`reveal` / `until`。`focus` / `dir` / `returns` は無い（常に 2 列）。
- 座標は書かない。2 列は図の幅の中央に置かれ(`justify: 'stretch'` なら図の幅いっぱいに広がる。下の項)、矢印はすべて 2 点の直線。anchor は質問 `q1`〜`qN`、答え `a1`〜`aN`、最後の箱 `otherwise`（`connect()` から指せる。同じ図に 2 つ置くときは `scope` を付ける）。
- **幅と高さ**: 行の高さは、質問の箱も答えの箱も同じ（答えの `sub` が 2 行でも、質問の箱は行の高さまで伸びる）ので、箱と箱の間隔はどの行でも同じ。答えの列は、横に余裕があれば `sub` が 1 行に収まる幅まで広がる（`maxNodeW` を書くとその幅で折り返す）。図が 16:9 のスライドより縦長（下の式）になるときは、行の間（既定 32px）を詰める。下限は矢印の言葉のラベルの高さで、25px（`density: 'compact'` では 24px）。`yes` / `no` を空にした図は 20px（矢じり 12px + 8px。`compact` でも 20px）まで詰まる。それでも縦長（高さ + 上下の余白が幅 + 左右の余白の 0.47 倍を超える。余白は図の `pad` の左右と上下それぞれの 2 倍で、既定 40px。canvas・`slide`・`fill` の図では文字の倍率を掛けた `pad`）なら、情報 `ladder-height-bound` を出す。メッセージは、幅を変えて図を組み直したとき、スライドの図の領域（幅の 0.47 倍の高さ）で文字の倍率が 3% 以上大きくなる幅があれば、その `diagram({width: N})` を示す（広げても狭めても、実際に大きくなる幅だけ）。なければ高さで決まるので、段を減らす・`sub` を短くする。`density: 'compact'` はほとんど効かない。2 列が図の幅に入らないときは、直し方（図を広げる・文を短くする）を言って止まる。
- **`justify: 'center' | 'stretch'`**: 既定の `'center'` は、2 列を文字の幅で選んで図の幅の中央に置く。`'stretch'` は、質問の左端を図の左端に、答えの右端を図の右端にそろえ、余りを 2 列の幅の比で足す（ひし形の質問は大きさを変えず、余りはすべて答えの列）。`maxNodeW` を書いていなければ、質問の列は 360px より広くも折り返せるので、canvas の大きい文字でも質問が 1 行に収まりやすい。図は `'center'` より高くならない。列の間（「はい」の矢印）は変わらない。行の間は、広げる前の列の幅で決める（折り返しが同じなら `'center'` と同じ。質問が 1 行に減ると、図が低くなる分、詰めずに済むことがある）。**row の `justify` は既定が `'stretch'` だが、はしごの既定は逆の `'center'`**（今の図の見た目を変えないため。ADR 0121 D2）。
- JSON の spec は `{type: 'decisionLadder', steps, otherwise, yes?, no?, question?, numbered?, justify?}`（`svg-diagram/spec/parts/decision-ladder`）。**1 つの spec に置けるのは 1 つ**（anchor `q1`… `a1`… `otherwise` は固定で、`scope` / `id` は無い）。2 つ以上は DSL で `scope` を付ける。例は `examples/decision-ladder.ts`、設計は ADR 0083。

### TOC の思考プロセス（`causeTree` / `cloud`）

Goldratt の制約理論（TOC）の図は、箱の形より**矢印の意味**が約束事になっている。十分原因（「Xが成り立てばYが起きる」）の現状・未来現実・移行ツリーと、必要条件（「Yのためには X が必要」）の前提条件ツリー・クラウドは、同じ箱と矢印で描いても読み方が違うので、図の見出しか凡例で書く。

```ts
causeTree(
  [{id: 'late', label: '納期に遅れる', role: 'ude'}, {id: 'cost', label: '残業費が膨らむ', role: 'ude'},
   {id: 'switch', label: '作業の切り替えが多い'}, {id: 'rush', label: '急ぎの割り込みが入る'}, {id: 'kpi', label: '稼働率で評価される', role: 'root'}],
  [{from: 'kpi', to: 'switch'}, {from: 'kpi', to: 'rush'}, {from: 'switch', to: 'late'}, {from: ['switch', 'rush'], to: 'cost'}],
)
cloud({a: '製品を成功させる', b: '品質を確保する', c: '市場機会を逃さない', d: '検証に時間をかける', d2: '早くリリースする'},
      {assumptions: [{on: 'bd', text: '品質確保には長い検証期間が必須だ', injection: '自動テストで検証を短くする'}]})
```

| 図 | 書き方 |
|---|---|
| 現状ツリー（CRT） | `causeTree`。好ましくない現象は `role: 'ude'`、根本原因は `role: 'root'`（二重枠） |
| 未来現実ツリー（FRT） | `causeTree`。入れる施策は `role: 'injection'`、望む結果は `role: 'de'`。凡例は `diagram({legend: 'auto'})` で出る |
| 前提条件ツリー（PRT） | `causeTree`。目標 `role: 'goal'`（二重枠）、中間目標 `role: 'io'`、障害 `role: 'obstacle'`（六角形）。中間目標は「〜が得られている」と、障害を越えた状態で書く |
| 移行ツリー（TT） | `causeTree`。行動は `role: 'action'`、ニーズは `role: 'need'`（塗りつぶし）。現在の状態・ニーズ・行動を `from: [...]`（AND）で束ねて、次の状態へ。単位ごとの書き方は `transitionUnits()` |
| ネガティブブランチ（NBR） | `causeTree(…, {tree: 'nbr'})`。施策 `role: 'injection'`、転換点 `role: 'tipping'`（危険色の二重枠）、悪い結果 `role: 'ude'`、転換点を断つ施策 `role: 'trim'`（破線の枠。`kind: 'blocks'` の辺で転換点へ） |
| クラウド | `cloud`。矢印は「A のために B が必要、B のために D が必要」と読む向き（目的へ向かう）。D と D' の間の赤いジグザグが対立 |

- `causeTree` は座標を書かない。`dir: 'up'`（既定。原因が下、結果が上）・`'down'`・`'right'`・`'left'`。`from` が配列のリンク（AND）は、矢じりの手前にまたがる弧で束ねる。束ねずに別々に書いたリンクは、それぞれ独立に十分な原因（OR）。矢印は十分原因・必要条件のどちらでも同じ描き方なので、どちらの論理かは見出しに書く。
- 悪循環・好循環の戻りの矢印（UDE → 根本原因、成果 → 信頼）には `back: true` を付ける（`{from: 'late', to: 'kpi', back: true}`。`from` は 1 つの節で、AND の配列とは併用できない）。宣言した矢印は、層を決めるときに最初から「戻り」として外すので、**節を書く順を変えても層（UDE が根本原因より結果側）が変わらない**。戻りの矢印は太く描く。付けないと、DFS が節の並びの先頭からたどって見つけた辺を戻りにするため、順方向の辺が戻り扱いになり、UDE が根本原因の側へ落ちることがある。付ける辺は、`b` から他の辺をたどって `a` に戻れる辺（循環を閉じる辺）で、1 つの循環に 1 本まで（違うと理由と直し方つきで止まる）。`relationDiagram` / `pdpc` のリンクにも書ける。`back` を書かない図の配置は変わらない。
- `role` は箱の色・形を決める（`tone` を書けば上書き）。`ude`=赤の破線、`root`/`goal`=アクセント色の二重枠、`de`/`io`=薄いアクセント、`injection`/`action`=アクセントの枠、`obstacle`=六角形、`precondition`=灰色の破線（統制できない現状の事実。FRT で `from: ['施策の結果', 'precondition の節']` と AND にする）、`tipping`=危険色の二重枠、`trim`=変更色の破線の枠、`need`=塗りつぶし（`io` の薄い箱と見分けるため）。ふつうの実体は `role` なし。
  統制できるかは役割で分かれる: 統制できる行動は `injection`（FRT の施策）・`action`（移行ツリーの行動）、CRT の根本原因は `root`（二重枠）、統制できない現状の事実は `precondition`。
- リンクに `kind: 'blocks'` を書くと、その実体がその実体を**断つ**（トリミング）辺になる。破線で、矢じりの代わりに横棒（T 字の端）で止まるので、因果の矢印と形で区別できる。ネガティブブランチは、悪い結果を `role: 'ude'` で書き、施策から `blocks` の辺を引く。`from` は 1 つの実体（配列にした AND は書けない）。層の決め方は通常の辺と同じ（断つ側が下、断たれる側が上）。`coreDriver` の到達数には数えない（防ぐ辺は引き起こさない）。辺そのものを断つ（辺への辺）書き方は無い。例は `examples/toc-blocks.ts`。
- **ネガティブブランチ（NBR。`tree: 'nbr'`）**: 施策が招く悪い結果の道と、それを断つ手を 1 枚に描く。道の途中の「複数の条件が揃って越える節」は `role: 'tipping'`（AND の結果で書く）、断つ施策は `role: 'trim'` で、`{from: 'cut', to: 'tip', kind: 'blocks'}` と転換点（またはその手前）へ引く。`trim` の実体には `foldsInto: '施策 1'` を書ける（文字列。`trim` 以外に書くと throw）。辺ではなく、箱の下に「→ 施策 1 に組み込む」の 1 行が付く（組み込み先の節は図に無くてよい。`sub` に足すので文字の幅も測られる）。`coreDriver` は `trim` を数えない。`tree: 'nbr'` は `layer` の既定が `'alap'`。検査は 4 つ（下の「`check` の規則」の TOC の項）。例は `examples/toc-nbr.ts`（`legend: 'auto'`・`tocCheck: 'strict'` で警告なし）。
- **移行ツリーの単位（`transitionUnits(units)`）**: 単位 `{id, current?, need, action, result, resultRole?}` の並びから、3 入力の AND（現状 + ニーズ + 行動 → 結果）の `{nodes, links}` を作り、`causeTree(nodes, links, {tree: 'tt'})` に渡す。`id` は結果の節の id で、ニーズ・行動は `<id>.need`・`<id>.action`、最初の単位の現状は `<id>.current`（`precondition`）になる。2 つ目以降の単位は前の結果から始まるので `current` を書かない（書くと throw。最初の単位は `current` が必須）。結果の役割は既定は `io` で、`resultRole: 'goal'` のように上書きできる。文字が空・`id` の重複も throw。例は `examples/toc-tt.ts`。
- **FRT の望む結果と CRT の UDE の対応（`mirrors`）**: `causeTree(nodes, links, {tree: 'frt', mirrors: crt})` の `crt` は、`tree: 'crt'` の `causeTree` が返した帯。FRT の `role: 'de'` / `'goal'` の節に `mirrors: 'u3'`（CRT の UDE の id）を書くと、`check` が対応を見る（`toc-mirror`）。FRT が持つのは CRT の節の id と UDE の id だけで、ラベルは読まない（`consistency` の用語の揺れにも入らない）。`mirrors` に `tree: 'crt'` でない帯を渡す、`de` / `goal` 以外の節に `mirrors` を書く、と throw。
- **入力側の層（`layer: 'asap' | 'alap'`）**: 原因が入らない実体（と、そこから入る辺だけでできた連鎖。PRT の障害 → 行動 → 中間目標）を、**行き先の 1 つ手前の層**に置くか（`'alap'`）、最初の層に置くか（`'asap'`）。**既定は `tree` が `'prt'` / `'frt'` / `'tt'` / `'nbr'` のとき `'alap'`**、`'crt'` は**前提条件（`role: 'precondition'`）と、前提条件だけから入る連鎖だけ**を行き先の手前へ動かし、ほかの節（役割を付けない入口の節も）は最初の層のまま（ADR 0070 D1。前提条件の無い CRT は従来の図のまま。戻すなら `layer: 'asap'`）、それ以外（`tree` を書かない図、`pdpc` / `relationDiagram`）は `'asap'`（従来の図のまま）。`'alap'` では長い矢印が消え、入力側が行き先の手前に並ぶ。`root` / `injection` / `start` の役割の実体は最初の層に残る。`tree: 'prt' | 'frt' | 'tt'` を書いた図は配置も変わるので、戻すなら `layer: 'asap'`。例は `examples/toc-prt.ts` / `toc-frt.ts` / `toc-tt.ts`。
- `causeTree(nodes, links, {coreDriver: true})` は、起点の実体（原因が入らない実体）ごとに、矢印をたどって届く `ude` の数を数え（AND の各原因も届く。自分は数えない）、最も多く、かつ 2 以上の起点（同数なら全部）に**中核ドライバーの印**を付ける: 太い枠と「中核」のバッジ。`role` は変えない（根本原因は `root` の二重枠のまま）。起点の全部に ``{n}/{total} 件に届く`` が下の行に書かれる（`counts: false` で消す）。「中核」のバッジは箱の**外**に置かれ（端の文字に重ならない）、`coreDriver` を使う図だけ、矢印の向きの軸の両端（`dir` が `up` / `down` なら上下、`left` / `right` なら左右）にバッジの分の余白が付く。`relationDiagram` の「出る矢印の本数」と違い、間接に届く UDE の数。例は `examples/toc-core.ts`。　文言は `coreDriverLabel: '中核（{n}/{total} 件）'` のように差し替えられる（`{n}` は届く数、`{total}` は `ude` の総数）。「中核」のバッジの文字は 14px 固定（文字の倍率に従わない）なので、`canvas` の図で `coreDriver` を使うと `slide-min-text`（`cause の 14px`）が、`textScale` の図では `doc-small-text` が出る。`coreDriver: false` にするか `accept` で許す。
- **役割を文字で書く（`roleTags`）**: `causeTree(…, {roleTags: true})` は、見た目が同じ役割（`root` / `goal` / `start` はアクセント色の二重枠、`injection` もアクセント系）に、節のラベルの下へ `【根本原因】` `【ゴール】` `【施策】` `【開始】` と文字を足す（作者の `sub`・`foldsInto`・`coreDriver` の件数より前）。現状ツリーの根本原因と、未来現実ツリーのゴール・施策が、**別々の図で同じ青い二重枠**に見えて取り違えられるのを、色や凡例に頼らず防ぐ（白黒印刷でも読める）。文言は `roleTags: {root: '真因'}` のように一部を差し替えられる。`legend: 'auto'` は、文字で書いた役割の見本を出さない（二重枠の見本が文言違いで並ぶだけになるため）。既定は off で、書かなければ何も変わらない。例は `examples/toc-prt.ts` / `toc-tt.ts`。
- **FRT の最終のゴール**は、`role: 'de'` でも `role: 'goal'` でもよい（`toc-no-desired-result`（以前は `toc-parts`）は `goal` を `de` と同じに数える。どちらも無いときのエラーは「望む結果（role: 'de'。最終のゴールを 'goal' で書いてもよい）」）。
- PRT の障害は、書き方の流派が分かれる。ここでは `role: 'obstacle'` の六角形から中間目標へ矢印を引く。この矢印だけは、ほかの矢印（尾が頭の十分原因・必要条件）と違い、「この障害を、その中間目標が越える」と読む。障害を矢印の脇に付ける描き方と、矢じりの無い線は、まだ無い。
- `diagram({legend: 'auto'})` は、`causeTree` / `relationDiagram` / `pdpc` で使った**役割**（`ude` 好ましくない現象、`root` 根本原因、`de` 望む結果、`injection` 施策、`precondition` 現状の事実、`goal` 目標、`io` 中間目標、`obstacle` 障害、`action` 行動、`tipping` 転換点、`trim` トリミング(施策)、`need` ニーズ、`start` 開始、`risk` 懸念、`measure` 対策。`effect` と `step` は除く）の見本の箱、AND の弧（`edge:and`）、戻りの矢印（`edge:back`。太い矢印）、断つ辺（`edge:blocks`。破線と横棒）、中核の印（`mark:core`。バッジの無い太枠）を凡例に足す。使っていない役割は出ない。文言は `legendLabels: {'role:precondition': '与件'}` のように差し替える。手書きの `legend([{role: 'ude', label: '…'}, {edge: 'and', label: '…'}, {mark: 'core', label: '…'}])` も書け、自動と二重にならない。`legend-missing` / `legend-incomplete` は従来どおり `role` を数えない。`tone` を直接書いた実体の色は凡例に入らない。例は `examples/toc-legend.ts`。
- 幅に収まらないとき（`dir` は `'up'` が既定）: `dir` を省略するか `dir: 'auto'` にすると、`causeTree` は向きを変えずに、まず `maxNodeW` を 200 → 160 → 130 → 110 と狭め、それでも収まらなければ幅を超える層を**行に折り返す**（`fold`。1 行は図の幅の 100 / 85 / 70 / 55% の順に試す）。折ると層をまたぐ矢印が行を通るので、折れが増える。`pdpc()` / `relationDiagram()`（既定は `down`）は、省略・`'auto'` のとき `right` に回ることもある（`fold` はしない）。`dir` や `maxNodeW` を**書いた図は変えない**: `dir` を書いた図の折り返しは `fold: true` を書いたときだけ（`fold: false` で折らない）。収まらなければ、試した案（幅と高さ）・試さなかった案とその理由・直し方 1 つを書いて止まる（高さだけが予算を超えるときは、幅を広げる案ではなく、図を分ける・`canvas` の高さを増やす案を書く。末尾に `split:` の提案が付く: 下の `split:` の箇条）。変えたことは `check` の `auto-fit-applied`（`dir` を省略したときは warn、`dir: 'auto'` は info）が知らせる。
- **`maxNodeW: 'auto'`**: 箱の幅を、260 から 100 まで 10px 刻み（広い方から）で試し、**幅と高さの予算の両方に収まる最初の値**を選ぶ（最も広い箱。行数が減る）。`dir` を書いた図にも効く（幅の軸だけを自動にする宣言。向きは変えない）。全部だめなら `fold` が最後の手段（`'auto'` では `dir` を書いていても折り返す）。余裕のある図でも 200 より広い箱（最大 260px）になる。高さの予算は、`canvas.height` があれば、バンドの上端 y を引いた値（近似）。`maxDisplayHeight` だけのときは従来どおり（好み扱いで throw しない換算は、まだない）。変えたことは `auto-fit-applied`（info）に、`maxNodeW` / `fold` が `'auto'` による、と書かれる。数値の `maxNodeW` と省略の図は変わらない。
- **収まらないときの `split:`**: `causeTree` が幅にも高さにも収まらず止まるとき、エラーに `split:` の 1 行が付く（図は自動では分けない）。高さの失敗では、幅に収まった最初の案の層のうち、両側が高さの予算に収まる境界で、またぐ矢印が最少（同数なら両側の節数の差が最小）のものを、またぐ矢印の名前つきで書く（戻りの辺は数えない。収まる切り方がなければ「3 つ以上に分ける」）。幅の失敗では、最も狭い案で最も広い層とその節を挙げ、節を 2 つの図に分けるよう書く（層の間で切っても幅は減らない）。`states` / `classes` / `tree` の失敗の文面は変わらない。
- **`cause-crossing` の再探索**: AND のある結果へ入る矢印どうしが交差するとき、`causeTree` は節を書いた順を決定的に変え（逆順、1〜6 個ずらし。最大 7 回の再レイアウト）、**層・高さ・AND の弧が描けること・自動で収めた内容が増えず、点数（AND の矢印の交差、交差、折れ）が厳密に良くなるときだけ**採る。交差が無い図、`pdpc` / `relationDiagram` は 1 回のレイアウトのまま（出力は変わらない）。並走（`cause-parallel`）は経路の問題なので、この再探索では直らない。
- 層を 2 つ以上飛ぶ戻りの矢印は、`returns: 'outer'` で図の外側（右または下）の専用レーン（14px 間隔、長いものほど外。折れは 4 まで）に回せる。`causeTree` / `relationDiagram` の既定は、`back: true` の辺だけ外周、付けない循環は図の中。`pdpc` の既定は全部外周（幅がはみ出すときは自動で図の中に戻す。`returns: 'outer'` と書いて収まらないと、`returns: 'inline'` を案に止まる）。`'inline'` は全部図の中。 外周のレーンは、戻りの両端が近い側（図の上下・左右のどちらか）に付き、図が大きくならず、（交差, 折れ）が厳密に良くなるときだけその側になる（`straighten: false` は従来どおり遠い側だけ）。例は `examples/toc-crt-loop.ts`（CRT の悪循環）。座標は `straighten: false` で従来のままにできる（下の「自動配置の図の共通の注意」）。
- 同じ実体に着く矢印が多いと、その辺が足りなくなる前に実体の方が大きくなる（矢じりが重ならないように）。AND の弧は自分の矢印だけにまたがり、別の AND や OR の矢印には触れない（触れるときは `check` が止める）。
- 循環（フィードバックループ）も書ける（戻る矢印として描く）。AND の矢印が実体の同じ側に着かないときは、弧を描けないので `check` / `build` がそう書いて止まる。幅を超えるときの自動の収め方は、上の「幅に収まらないとき」の箇条を参照（書いた `dir` で収まらなければ、`dir: 'auto'`、`fold: true`、`maxNodeW` を小さくする、のどれかを案に止まる）。
- `cloud` の箱は文字列か `{text, id?, tone?, dashed?, tags?}`（`dashed` と `tags` は下の「推測の印」）。箱の文頭に `A：` `B：` `C：` `D：` `D'：` が付く。`assumptions` は書いた順に 1, 2, … と番号が付き、その番号が `on` の矢印（`ab` `ac` `bd` `cd`、`dd` は対立そのもの）の上に載り、一覧は図の下に出る。`injection` は前提を崩す変更で、一覧の下にアクセント色で出る。`conflictLabel` で対立の矢印に一言添えられる。 箱は列の幅（`maxNodeW`、既定 220px）より広がらず、URL やパスのような区切りの無い語、`wrap: 'bunsetsu'` での長いカタカナの連なりなど、列に入りきらない語は文字ごとに折る（箱を広げて収めることはしない。`text-mid-word-break` の警告が出ることがある）。
- **推測の印（`cloud`、ADR 0087）**: 会議の記録から起こすときなど、話に出たことと推測で補ったことを見分けたいとき、箱は `{text, tone: 'muted', dashed: true, tags: [{text: '推測', tone: 'muted'}]}`、前提は `{on, text, tone: 'muted', tags: [{text: '推測', tone: 'muted'}]}` と書く。書かない箱・前提の出力は今と同じ。
  - 箱（`a` `b` `c` `d` `d2`）の `dashed` は `box()` と同じ真偽値で、`true` が破線、`false` が実線（`tone: 'danger'` / `'removed'` の既定の破線を消せる）。`tags` は箱の最上段に並ぶ札で、文字列（accent）か `{text, tone?}`（`tone`: `accent` / `muted` / `danger`）。
  - 前提の `tone` は `'plain'`（既定）か `'muted'`。`muted` は一覧の番号・本文・注入の行（`→ …`）・矢印の上の番号を灰色にする（注入の行だけ別にはできない。1 つの矢印に複数の前提があるときは、その番号だけが灰色になる）。前提には枠がないので `dashed` はない。`tags` は番号と本文の間の列に置く（札のある前提が 1 つでもあれば、本文の左端は全部の前提でそろう）。
  - 札の上限は **箱も前提も 2 つまで、1 つ 4 文字まで**（木の `tags` より小さい。超えると、そう書いて止まる）。札で箱が広がり、図の幅に入らないときも止まる。
  - 灰色と破線がどちらも推測の印だと読み手に分かるよう、`legend([{label: '話に出たこと'}, {label: '推測で補ったこと', tone: 'muted', dashed: true}])` を手で添える（`legend: 'auto'` は `cloud` の印を書かない）。
  - JSON spec（MCP の `render_diagram` など）でも、`cloud` の箱は文字列か `{text, tone?, dashed?, tags?}`、前提は `{on, text, injection?, tone?, tags?}` と書ける。箱の `id` は spec には出ない。札は 2 つまで、4 文字までで、超えると位置付きのエラーになる。
  - 出力 SVG に新しく現れる属性・値（許可リストで SVG を検査する場合の一覧）は、[ADR 0087 の D6](docs/adr/0087-cloud-box-and-assumption-marks.md) にある。
- 矢じりは図形で描く。実体・箱の `id` は `connect()` の端点。例は `examples/toc-crt.ts`、`examples/toc-cloud.ts`、推測の印は `examples/cloud-inferred-marks.ts`。

### QC 七つ道具と新 QC 七つ道具

どの道具も、データか関係を渡すと、軸・区間・限界・配置を計算して描く。座標は書かない。

| 道具 | 書き方 | 例 |
|---|---|---|
| チェックシート | `checkSheet` | `examples/qc-check-sheet.ts` |
| パレート図 | `pareto` | `examples/qc-pareto.ts` |
| 管理図 | `controlChart` / `xbarR` | `examples/qc-control.ts` |
| ヒストグラム | `histogram` | `examples/qc-histogram.ts` |
| 特性要因図 | `mindmap(root, {layout: 'fishbone'})`（大骨・中骨・小骨の 3 階層以上） | `examples/qc-fishbone.ts` |
| 散布図 | `scatter` | `examples/qc-scatter.ts` |
| 層別 | 図を層ごとに分けて描く。`scatter` は `group` で層ごとに色と形を変える。`bars` は `stack: true` で積む | |
| 親和図法 | `affinity` | `examples/qc-affinity.ts` |
| 連関図法 | `relationDiagram` | `examples/qc-relation.ts` |
| 系統図法 | `tree(root, {dir: 'right'})`（目的が左、手段が右） | `examples/qc-systematic.ts` |
| マトリックス図法 | `matrix`（L 型）。多元の表は `table` | `examples/qc-matrix.ts` |
| アロー・ダイヤグラム法 | `arrowDiagram` | `examples/qc-arrow.ts`（縦向きは `qc-arrow-long.ts`） |
| PDPC 法 | `pdpc` | `examples/qc-pdpc.ts` |
| マトリックス・データ解析法 | 対象外（主成分分析の計算は持たない）。結果の散布図は `scatter` で描く | |

```ts
pareto([{label: '傷', value: 42}, {label: '汚れ', value: 25}, {label: '欠け', value: 12}, {label: 'その他', value: 6}], {unit: '件'})
histogram(lengths, {lsl: 9.8, usl: 10.4, normal: true, unit: '個'})
scatter(points, {x: '温度 (℃)', y: '不良率 (%)', regression: true})
controlChart('xbar', subgroups)            // 群ごとの測定値 number[][]。R 管理図は 'r'、まとめて 2 枚なら ...xbarR(subgroups)
controlChart('p', [{n: 200, d: 6}, ...])   // 不良率。n が変わると限界が段を作る
checkSheet([{label: '傷', counts: [3, 5, 2]}, ...], ['月', '火', '水'], {corner: '不良の種類'})
matrix(['A 案', 'B 案'], ['コスト', '速さ'], [['○', '◎'], ['◎', '△']], {weights: [5, 3]})
```

- **`pareto`**: `max` は合計に固定される（100% が図の上端）。「その他」は大きさに関わらず最後（`other` で名前を変える）。`top: 5` は 5 位までを残して残りを「その他」にまとめる。`guide`（既定 80）の破線、`highlight: false` で色分けなし。累積の折れ線は原点から各棒の右上の角を通る（教科書の形）。
- **`bars` の追加の指定**（縦棒・積み上げなし。`lines` だけは横棒でも使える）: `lines: [{at, label?, tone?}]` は値の位置の基準線（縦棒では横線。横棒（`dir: 'h'`、既定）では、棒の上の行から軸まで引く縦線で、名前は棒の上に置く。近い名前は段をずらし、図の端では線の横に寄せる。線が値の文字にかかるときは、値を棒の中で寄せるか線の反対側に移す。積み上げでは使えない。名前の段の分だけ、`height` を書いた図でもその上に高さが足される）、`vlines` は棒の並びの上の位置（0 が最初の棒の左端、1 が最初と 2 番目の境目）の縦線、`curve: {through: [[位置, 値], …]}` は棒の上に重ねる曲線、`cumulative: {guide?}` は累積の線と右の 0〜100% の軸、`edges: [...]` は棒の境目の下に書く文字（棒の数 + 1 個）。ラベルが重なったら `check` が止める（縦線の文字は、近いものや値の文字にかかるものを段にずらす。縦線にかかる値の文字は棒の中で横へよける。線が文字を貫くときも止まる。曲線だけは文字の上を通ってよい）。
- **`histogram`**: 区間は最大 60（限界がデータから遠いと止まる）。区間の幅はデータだけから決め、限界は範囲を広げるだけ。区間の境目の文字は、混むと k 個おきに書き、度数 0 の棒には値を書かない。区間の幅はデータだけから、1・2・5 × 10 のべき乗のうち `bins`（既定は Sturges の式）に近いものを選ぶ。`width` で指定もできる。境目の値は上の区間に入り、最大値は最後の区間に入る。`lsl` / `usl` の外の区間は赤。平均線は既定で付く（`mean: false` で消す）。`normal: true` で、データの平均と標準偏差の正規分布の曲線を重ねる。
- **`controlChart`** の限界は 3σ（`x` は 2.66 × 移動範囲の平均、`xbar` / `r` は A2・D3・D4 の係数で群の大きさ 2〜10、`p` / `np` / `c` / `u` は二項・ポアソン分布）。`limits: {cl, ucl, lcl}` で、安定した期間から決めた限界を固定できる（外れた点を除いて計算し直すのは、書く側の仕事）。`rules: false` で外れの印を消す。連・傾向は 7 点（JIS Z 9021 の流儀。新しい JIS Z 9020-2 / ISO 7870-2 は連 9 点・傾向 6 点）。限界の一部だけ（`{cl}` だけ）を渡すと、`x` / `xbar` / `r` / `mr` は残りの限界が中心線と同じだけずれ、`p` / `np` / `c` / `u` は与えた中心線（標準の値）から限界を計算し直す。n が変わる p / u 管理図の限界は段になり、ラベルは「UCL（n による）」（最後の標本の下限が 0 のときは下限のラベルを省く）。`lcl < cl < ucl` でないと止まる。`at: ['10/1', …]` は軸の下に書く文字。印は色だけでなく形も違う（外れ ✕、連・傾向 ○）。
- **`xbarR`** の 2 枚は、左の余白がそろう（サンプルが縦に並ぶ）。`limits` と `yLabel` は `{xbar, r}` で別々に、値だけ書くと X̄ 管理図に付く。
- **図の幅**: 区間ラベルの間引きや凡例の並べ方は、図の幅 800px 前後（既定）を前提にする。`diagram({width})` を 640px より狭くすると、ラベルが重なって検査で止まることがある。
- **`scatter`** の層は 4 つまで。回帰直線は最小二乗法で、全体に 1 本。軸の範囲は `x: {label, min, max, step}` で指定できる。
- **`checkSheet`** の「正」の字は、一 丅 下 止 が 1〜4、正が 5（6 以上は 5 ずつ続ける）。`as: 'number'` は数字、`'both'` は両方。`tally(n)` だけ取り出して使うこともできる。
- **`matrix`** の記号は `◎ ○ △ ×`（`best / ok / mid / ng` でも書ける）。`weights`（列の重み）を書くと評価点 = Σ 重み × 点（◎ 9 / ○ 3 / △ 1 / × 0。`values` で変える）が行ごとに付き、最高点に印が付く。`weights` なしでも `total: true` で行ごとの合計。T 型・Y 型・X 型（3 つ以上の要素群の対応）は対象外。
- **`affinity`** は、`groups` の中に `groups` を入れると小さなまとまりから大きなまとまりへ重なる。グループの幅は、中のグループの数だけの列になる。カードは 1 グループ内に縦に並ぶ（`cardCols` で横にも）。
- **`relationDiagram`** は `causeTree` なので、`role`・`dir`・`maxNodeW` や、戻る矢印の描き方も同じ。主原因の印は、出る矢印が 2 本以上で最多の要因にだけ付く（同数なら全部）。`problem`（取り上げる結果）は赤の破線。
- **`pdpc`** も `causeTree` で、既定は上から下（`dir: 'right'` は、道筋が短いときだけ。幅を超えると止まる）。懸念（`risk`）・対策（`measure`）に出入りする矢印は、書かなくても点線になる（`line` で上書き）。
- **`arrowDiagram`**: 作業は `{from, to, name, days}`（結合点は番号か文字）、`dummy: true` は時間のない順序だけの矢印（点線）。始まりの結合点と終わりの結合点は、それぞれ 1 つ（行き止まりはダミーで終点につなぐ）。丸の中は「番号 / 最早/最遅」、余裕のある作業の札には「（余裕 n）」が付き、図の下に全体の長さとクリティカルパスが出る（`summary: false` で消す）。`times: false` で時刻と余裕を消す。横に並べて幅（940px）を超えるときは `dir: 'down'`。矢印の色・太さ（`tone` / `strong`）と丸い節（`shape: 'circle'`）は `stateDiagram` でも使える。
- 計算だけ取り出したいときは、`lib/qc.ts`（`paretoOrder` / `histogramBins` / `capability`（全体の標準偏差から出す Cp・Cpk。群内のばらつきで出す工程能力ではなく、Pp・Ppk に当たる）/ `criticalPath`）と `lib/qc-plane.ts`（`controlStats` / `controlSignals` / `correlation`）が純粋な関数。

### flowShapes（流れ・集合・階層）

よく使うビジネス図を band 1 つで描く。項目の `id` は `connect()` と spotlight のアンカーになり、図の `reveal` / `until` と一緒に現れる。

```ts
chevron([{id: 'plan', label: '計画', sub: '要件を確認'}, {id: 'build', label: '実装'}], {current: 1})
funnel([{label: '訪問', value: 1200}, {label: '成約', value: 52}], {scale: 'value', showRate: true})
cycle([{label: 'Plan'}, {label: 'Do'}, {label: 'Check'}, {label: 'Act'}], {centre: '継続改善'})
venn([{name: '技術'}, {name: '顧客'}], {overlaps: [{sets: ['技術', '顧客'], label: '価値'}]})
concentric([{label: '境界'}, {label: 'アプリ'}, {label: 'データ'}], {centre: '重要情報'})
emblem('重要', {shape: 'triangle', tone: 'danger', sub: '期限厳守', id: 'warn'})
valueChain({support: ['全般管理', '人事・労務管理', '技術開発', '調達活動'], primary: ['購買物流', '製造', '出荷物流', '販売・マーケティング', 'サービス']})
```

- `chevron`: 横（既定）または縦の矢羽根。`first: 'pentagon' | 'chevron'`（先頭の形）、`gap`、`current`（`highlight` も可。色に加えて太い枠で示す）。`sub` は見出しの下に小さく出る。長い文字は矢羽根の内側で折り返し、必要な高さまで伸びる。縦の幅は 360px まで（`width` を書けばその幅）。
- `chevron` の折り返し（ADR 0082）: 横の `chevron` に手順が多いとき（16:9 のスライドに 7 つ以上など）は、`rows`（段数）か `perRow`（1 段に並べる数）で何段かに折り返せる。どの段も矢羽根の幅は同じで、最後の段が短ければ左に寄せる。段の終わりの矢羽根の下から、次の段の最初の矢羽根の上へ、続きを示す矢印が 1 本つく。`rows: 2` なら 7 つは 4 + 3、`perRow: 3` なら 3 + 3 + 1 になる。`rows: 'auto'` は、どの step のラベルも `sub` も折れない最少の段数を選ぶ（最大 4 段で、1 段に 3 つ未満にはしない。5 つ以下なら折り返さない。どの段数でも折れるときは、折れる行が少ない段数）。`rows` も `perRow` も書かない図、`rows: 1`、`perRow` が step の数以上の図は、今までと同じ出力になる。
  - エラーになる書き方: `rows` と `perRow` を両方書く、`direction: 'vertical'` と一緒に書く（縦は折り返さない。横にして使う）、`loopBack` と一緒に書く（2 段以上になりうる指定は、step が 2 つだけでも止まる）。`rows` は 1 以上の整数か `'auto'`、`perRow` は 1 以上の整数。
  - 木（`tree` / `mindmap`）のノードにした `chevron` で、子の `from` が上の段の step を指すと、funnel の線は指した step の高さではなく帯の端から出る。下の段の step から出ているように見えることがあるので、その図は目で確かめる。
  - JSON spec では `chevron` の `rows`（1〜4 または `'auto'`）と `perRow`（1〜8）に書く。steps は 16 まで（16 でも rows: 'auto' は 4 段 × 4 で、16:9 の文字が折れない）（折り返さない図は今までどおり 8 まで）。

```ts
chevron(
  [{label: '手順A', sub: '説明の文'}, {label: '手順B', sub: '説明の文'}, {label: '手順C', sub: '説明の文'}, {label: '手順D', sub: '説明の文'},
   {label: '手順E', sub: '説明の文'}, {label: '手順F', sub: '説明の文'}, {label: '手順G', sub: '説明の文'}],
  {rows: 2, current: 2},   // 4 + 3 に折り返す。{perRow: 4} でも同じ。{rows: 'auto'} は自動
)
```

![7 つの手順を 2 段に折り返した矢羽根（例）](examples/out/chevron-rows.svg)

例は `examples/chevron-rows.ts`。
- `funnel`: 下ほど狭い漏斗。各段は上の段の下端と同じ幅で始まる。`scale: 'value'` は全段の `value` が必要で、幅が値に比例する（下の段で値が増えると警告 `funnel-values-rise`）。`showRate` は前段からの率を段の左に出す（左に余地がなければ段の文字の下）。段に入らない文字は段の右へ出す。
- `cycle`: 3〜8 個の節を、円周に沿った矢印で閉じる（矢印は節の間だけを通り、節や文字に重ならない）。`direction: 'cw' | 'ccw'`、`centre`、各節の `sub`。
- `venn`: 2 または 3 集合。色に加えて線種（実線・破線・点線）を変え、色だけに頼らない。集合の名前はその集合だけの部分に、`overlaps` の 2 集合のラベルはその 2 つだけが重なる部分に、`centre` は全集合が重なる部分に入る（`centre` と全集合の overlap を両方書くと throw）。`universe` で全体の枠（文字列ならその名前）。集合に `items`（短い文字列 1〜4 個）を付けると、名前（太字。`label` も書いたときはそちらが題になり、`name` は重なりの指定にだけ使う）の下に箇条（「・」付き。折り返した行は文字の下にそろえる）として、その集合だけの部分に入る（名前と特徴を分けて置く。3 集合では幅 640〜900px で、8 字ほどの箇条 2〜3 個が目安。収まらないときは `venn: the title and items of set "…" do not fit inside its circle` の problem になるので、箇条を減らす・短くする）。JSON spec の `sets[].items` も同じ。例は `examples/venn-features.ts`。
- `concentric`: 同心円。`order: 'outer-first' | 'inner-first'`（`rings` を書く順）、`centre`。`labels: 'inside'`（既定）は各層の帯の上部に、`'side'` は右の凡例に出して引き出し線で層につなぐ（円とキーは 1 つの塊として帯の幅の中央に置く）。`description` は「ラベル — 説明」で続く。
- `emblem`: 円・三角・四角・ひし形・六角形・台形・平行四辺形・五角形・端子・角丸四角・書類・円柱（`shape: 'circle' | 'square' | 'triangle' | 'diamond' | 'hexagon' | 'trapezoid' | 'inverted-trapezoid' | 'parallelogram' | 'pentagon-down' | 'pill' | 'rounded' | 'document' | 'cylinder'`）の中に、1 語〜数語の文字を入れる。他の作図ツールの「図形（Shape）」「ノード」にあたる、文字入りで単独で置く部品。`emblem('重要', {shape, sub, tone, id})` は 1 個（`id` は図形の id）、`emblem([{label, sub, shape, tone, id}, …], {shape})` は複数（`shape` は項目に書かなかったときの既定、既定は `circle`。`id` は帯の id、項目の id は各項目に書く）。形は文字が入る大きさまで 8px ずつ広がり、同じ帯の中は同じ幅（`minSize` は最小の幅、既定 96、64〜320。8px の刻みに切り上げる）。`pill`・`rounded`・`parallelogram`・`document`・`cylinder` は、幅を揃えたまま**高さを文字の行数で伸ばす**（端子に `sub` を 1 行足しても、同じ帯の他の形は大きくならない）。幅が足りなければ次の行へ折り返す（`gap` は 4px の格子に丸める）。文字は、形ごとに決めた「文字が入る長方形」（三角形は下寄り、ひし形は狭い）に折り返して入れるので、輪郭に触れない（実フォントで 975 通りを測って、文字の箱と輪郭の余白は最小 2.3px）。カタカナ・英数字の語は、240px まで広げて割らずに入れる（割らずに入るのは、全角 14px で円が約 13 字、六角形が約 11 字、ひし形・三角形が約 9 字まで。空白・改行・「・」での折り返しは語を割ったことにならない）。240px でも割れる語がある項目は割ってよく、他の項目の語は守る（割れた語は、320px まで広げて入れる）。320px（帯が狭ければ帯の幅）でも入らない文字、帯より広い `minSize` は throw する（短くする、`sub` に移す、`shape: 'square'`、帯を広げる）。`connect()` の anchor は、`:top` / `:bottom` / `:left` / `:right` が輪郭に乗るように決める（円・四角・ひし形・六角形・五角形・端子・角丸四角・円柱は外接矩形、三角形・台形・平行四辺形は斜辺の中点、書類は波の中央まで）。辺を書かない `connect('a', 'b')` は文字の上を通るので、`connect('a:bottom', 'b:top')` のように辺を書く。同じ帯の下の行を越える線は、経路が止まることがある（`minSize` を下げて 1 行に収める、`width` を広げる）。種類（`shape`）が混ざる行は、各図形の外接矩形を行の中で縦に中央寄せにするので、三角形の文字だけ少し下にある。`tone` は箱と同じ塗り・枠で、**ラベルの文字も tone の文字色**（`accent` は accent 色、`danger` は danger 色、`muted` / `removed` は muted 色、`plain` / `new` / `changed` は通常の色。`sub` はどの tone でも muted）。線種が変わるのは `danger` / `removed`（破線）だけ。`accent` と `new` は文字の色だけ、`plain` と `changed` は枠の色だけの違いなので、意味の違いは `sub` にも書く。`gray-tone-collision`（白黒にすると見分けにくい塗りの組）は `emblem` の tone も数える。`spotlight` は帯単位（`chevron` などと同じ。1 個だけ強調したいときは `emblem` を別の帯に分ける）。他のツールの「判断のひし形」を流れ図で使うなら `flowchart()`（矢印の出口・Yes/No の札・質問文に合わせた大きさ）、判断でない文字入りの図形を 1 個ずつ置くなら `emblem()`。ワイヤーフレームの番号の印 `badge` とは別で、`badge` は短い印、`emblem` は文字を折り返して入れる大きめの図形。流れ図の記号としては、`pill` が端子（開始・終了）、`rounded` が処理、`diamond` が判断、`parallelogram` がデータ（入出力）、`inverted-trapezoid` が手作業、`hexagon` が準備、`document` が書類、`cylinder` がデータベース（ストレージ）、`pentagon-down`（下が尖った家形。正五角形ではなく、`chevron({first: 'pentagon'})` の右向きの家形とも向きが違う）が他ページへの接続。`trapezoid`（上が狭い）はピラミッドの層などにも使える。層状に並べて矢印の出口や Yes/No の札まで付けたいときは `flowchart()`（判断・端子・処理だけ。上の他の記号はまだない）。星形やパス指定の図形はまだない。
- `valueChain`: ポーターの価値連鎖（バリューチェーン）。`support`（支援活動。横長の帯を縦に積む）と `primary`（主活動。矢羽根を横に並べる）に、文字列か `{label, sub, id, tone}` を書く。右端に全体の高さの矢印で `margin`（既定 `'マージン'`、`false` で外す）、帯の上に `titles`（既定 `['支援活動', '主活動']`、`false` で外す）。`support` は省ける。コトラーなどが示す価値連鎖も、活動の名前を変えれば同じ形で描ける。`id` は `connect()` / spotlight の対象。主活動の語が割れるときは `keepWords: true`。
- `concentric` の `sectors`（ADR 0065）: 同心円を扇形に区切り、印を置く（ACT の Values Bullseye、技術レーダー）。`concentric(rings, {sectors, marks, centre, order, fromLegend})`。扇形は 12 時から時計回り（1〜8 個）。`rings` は名前付きの輪のほか、扇形があるときは数（1〜6、名前なしの輪）でもよい。印は `{label, sector, ring｜r, tone, id, from}`：`sector` は番号（1 から）・見出し・id、`ring` は `rings` に書いた順の番号（`order` に従う）か名前、`r` は 0（中心）〜1（外周）。輪の名前は 12 時の区切り線に沿って書く（`labels: 'side'` とは併用できない）。内側の輪ほど少し広く、`centre` の言葉があればいちばん内側の輪がそれに合わせて広がる。
  - 印の見出しは、輪の線・区切り線・ほかの文字・点・自分の移動の矢印に重ならない場所を探す（点を輪に沿って、輪の印は輪の幅の 3 割まで、`r` の印は半径の 8% まで内外にずらし、見出しは右・左・上・下・斜め、収まらなければ 2 行にする）。どうしても線をまたぐ印は警告 `concentric-label-crossing` が名前で知らせる。
  - `from: {ring｜r, sector?}` は前回の位置で、点線の丸から今の点へ矢印を引く。図の下の凡例も同じ点線の丸・矢印・点で描く（言葉は `fromLegend: [前回, 今回]` で変える、`false` で消す）。
  - `layout: 'stack'`: 同じデータ（扇形・輪・印・`from`）を、扇形ごとの列に輪の箱を積み重ねた形で描く。いちばん内側の輪が最上段（技術レーダーなら Adopt が上）、`centre` の言葉は列の上の見出し、扇形の名前は列の下、輪の名前は段の左。`ring` の印はその段の箱に、`r` の印は段の中の高さに置く（`r` を輪に分ける境は円の既定と同じ。円で `centre` の言葉のために内側の輪が広がるときは、境の近くの `r` が別の段になりうる）。`from` は列の中の上下の矢印、別の列からはその列の真ん中から。1 つの箱に印が多いと段が高くなり（見出しは重ならない）、同じ高さの `r` の印は段の中で上下にずれる。列は 96px 以上要る（足りない帯はエラー）。
- `cycle` の `links`（ADR 0065）: 循環の矢印の代わりに、要素を正多角形（3 個は上向きの三角、4 個は正方形、6 個は上下が平らな六角形）に置き、組ごとに結ぶ（CBT の 5 領域モデル、生物・心理・社会モデル）。`links: 'all'`（全部の組を両向き、6 個まで）か `[{from, to, label?, direction?: 'both' | 'forward'}]`（番号・id・見出し）。`direction`（cw / ccw）とは併用できない。`centre` は中心の円に書き、中心を通る矢印はその下をくぐる。円は文字が 1 行に入る大きさまで広がる。
- `cycle` の `frame`（ADR 0065）: 図を囲む枠とその名前（「状況・環境：…」）。枠の幅は中身に合わせる。`links` がなくても使える。
- ラベルが図からはみ出す・ラベル同士が重なると検査で止まる。
- 例: `examples/value-chain.ts`、`examples/chevron-*.ts`、`funnel-*.ts`、`cycle-*.ts`、`venn-*.ts`、`concentric-*.ts`（`concentric-values-bullseye.ts`・`concentric-tech-radar.ts` は扇形と印、`concentric-values-stack.ts`・`concentric-tech-radar-stack.ts` は同じデータの積み重ね版）、`cycle-cbt-five-areas.ts`（`links` と `frame`）、`emblem-*.ts`（`emblem-flow-symbols.ts` は流れ図の記号を並べた例）。

### ワードアート・縦書き（`wordart`）

見出し・表紙・縦長の飾りに使う飾り文字。水平でも縦書きでも同じ飾りが使える。色は token の鍵（`text | accent | muted | danger | bg | soft`）だけで、生の色は持たない。ぼかしフィルタも使わない（光彩は半透明の縁を重ねて作るので、描画器による差が出ない）。

```ts
wordart('新製品発表会', {style: 'sticker', size: 64})
wordart('SALE 50% OFF', {style: 'outline', size: 56})
wordart('虹形の見出し', {style: 'gradient', arc: 120})
wordart('縦書きの見出し、「括弧」も整う。', {writing: 'vertical', size: 32, limit: 300})
```

| 機能 | 書き方 |
|---|---|
| スタイル | `style`: `plain`（細字）｜`bold`（既定）｜`outline`（白抜き + 濃い縁）｜`shadow`｜`sticker`（白い縁 + 濃い縁 + 影）｜`glow`｜`emboss`｜`3d`｜`gradient`｜`reflect`。以下のオプションで個別に上書きする |
| フォント | `font: 'sans' | 'mono'`、`weight: 'normal' | 'bold'`、`spacing`（字間 px） |
| 塗りつぶし | `tone`（token）。`tone: 'none'` は中抜き（縁取りが要る）。`gradient: {from, to, angle?}` は 2 色のグラデーション（`angle` は度、既定 90 = 上から下） |
| 輪郭（縁取り） | `outline`: `true`、`{tone, width}`、または配列（内側から外側へ二重・三重）。`width` は px（省略は文字サイズの 6%） |
| 影 | `shadow`: `true` か `{tone, dx, dy}`（ぼかしなしのずらし影） |
| 光彩 | `glow`: `true` か `{tone, radius}` |
| 面取り | `bevel: true`（左上に明るい縁、右下に暗い縁） |
| 立体 | `extrude`: `true` か `{tone, depth}`（斜め右下へ奥行きを引く） |
| 反射 | `reflection`: `true` か `{opacity, gap}`（文字の下に薄い鏡像。横書きだけ） |
| 変形 | `arc: 度`（正は上に反る虹形、負は下に垂れる笑顔形。1 行の横書きだけ。内側で文字が重なるほどきつい曲げは throw） |
| 回転・反転 | `rotate: 度`（時計回り。帯は回した形の外接箱になる）、`flip: 'horizontal' | 'vertical' | 'both'`（回転より先に適用） |
| サイズ・配置 | `size`（役割名、既定 `display`、または px で 14 以上）、`align`（`start｜center｜end`）、`limit`（横書き: 幅の上限で折り返す / 縦書き: 列の高さ） |
| 板 | `plate`: 文字の下に敷く板の色（白い文字を濃い板に載せる） |

- 縦書き（`writing: 'vertical'`）: 列は右から左、`\n` で列を替える。`limit`（px）を書くと、列がそれを超える手前で次の列へ移る（行頭禁則: `、。）」ー` や小さい仮名は前の列に残す。開き括弧は列末に残さない）。句読点は右上へ寄り、`ー`・`…`・`～`・括弧は縦組みの字形（90° 回転）、1〜2 桁の数字は縦中横、それ以外の英数字（`SVG`・`2026`）は右へ倒して 1 まとまりで置く。1 文字ずつ位置を決めるので、描画器による差が出ない。
- 検査: 文字（グラデーションは途中の色も）が、描かれる色（`appearance: 'dark'` も）で背景（板があれば板）と 3:1 に満たず、縁取りでも読めない指定（縁が細すぎる〔文字の 3% か 1px 未満〕ものも含め、白い文字を縁取りなしで白い紙に置く、中抜きに縁取りがない、など）は `verifyDiagram` が止める。影・光彩・立体・面取り・鏡像・外側の縁取りは `aria-hidden` + `data-decor` の複製で、読み上げ・コピーでは本文が 1 回だけ出る（lint は `data-decor` だけを装飾として扱う）。暗くする（spotlight）と、1 層の muted になる。HTML 出力でも SVG のまま出る。
- デッキのスライドに置く: 10 種の `style` はどれも使える（縁取りの `stroke`・`paint-order`、反射の `clip-path` は、文字を輪郭にするときも引き継ぐ）。グラデーションの文字は、形を図の座標に置き直して塗る。使えないのは `spacing`（字間）と `arc`（弧）を付けた WordArt で、スライドの誤りになる。
- 遠近のある 3-D 回転は持たない（`extrude` の斜めの奥行きで立体感を出す）。今は band として縦に積むだけで、行の中で箱と並べる・箱の中を縦書きにする、は未対応。設計は `docs/adr/0009-vertical-text-and-wordart.md`。
- 例: `examples/wordart.ts`。

### 象限図・分類マトリクス（`quadrant`）

2 本の軸でマスに分ける図（BCG・GE・アンゾフ・人材 9 ボックス・リスクマトリクス・ポジショニングマップ ...）。マスの見出し・軸・項目の置き場所を宣言すると、配置・重ならない調整・凡例は自動。

```ts
quadrant.preset('bcg', {
  sizeTitle: '売上高', sizeUnit: '億円',
  items: [
    {id: 'cloud', label: 'クラウド', at: [0.85, 0.82], size: 120},   // 座標で置く（0〜1。1 が高い側）
    {label: 'パッケージ', at: [0.82, 0.25], size: 300},
    {label: 'AI 新規', cell: [1, 0], size: 40},                       // マスに入れる（[列, 行]。左上が [0, 0]）
  ],
  arrows: [{from: 'cloud', to: [0.5, 0.9], label: '来期'}],
})
quadrant({x: {title: '価格', low: '安い', high: '高い'}, y: {title: '携帯性', low: '重い', high: '軽い'}, crosshair: true, items: [...]})
```

| プリセット | 軸（x × y） | マスの見出し |
|---|---|---|
| `bcg` | 相対市場シェア（高→低）× 市場成長率 | 花形・問題児・金のなる木・負け犬 |
| `ge` | 事業の競争力（強→弱）× 業界の魅力度。3×3 | 投資・成長 / 選別的投資 / 収穫・撤退 |
| `ansoff` | 製品（既存・新規）× 市場（既存・新規） | 市場浸透・新製品開発・新市場開拓・多角化 |
| `nineBox` | 業績 × 潜在能力（右上がスター）。3×3 | スター・中核人材・専門人材・有望株・堅実人材・貢献人材・原石・要改善・要対応 |
| `impactEffort` | 実行容易性 × インパクト | クイックウィン・大型案件・ついでに・後回し |
| `risk` | 影響度 × 発生可能性。3×3 | 「リスク 低｜中｜高｜重大」（発生と影響の積。評価は文字で書く） |
| `stakeholder` | 関心度 × 影響力 | 重点管理・満足させる・情報提供・監視 |
| `positioning` | 自由（価格 × 機能の充実度が既定）。マスの名前なし、十字線 | |
| `eisenhower` | 緊急度（高→低）× 重要度 | 今すぐやる・計画してやる・任せる・やめる |
| `actMatrix` | 行動の向き（離れる away → 向かう toward）× どこで起きるか（心の中 → 五感で感じる）。十字線、交点に「気づいている自分」 | 離れる行動・向かう行動・内側の体験（考え・感情・衝動）・大切な人や物事（価値） |

- **プリセットは上書きできる**: `x` / `y`（書いた項目だけ置き換わる）、`cells`（書いたマスだけ置き換わる）、`grid`。`grid` がプリセットと違うと、プリセットの見出しは使わない。`preset:` を `quadrant({preset})` の option として書いても同じ。
- **項目の置き方**: `cell: [列, 行]` はマスの中に重ならず並べる（置ききれなければ行が伸びる）。`at: [x, y]` は座標（0〜1、**値の空間**で 1 が高い側。軸を逆向きに描いても数字は変わらない）で、マスの見出しを避けて、そのマスの中に置く。ちょうど境目の値は、高い側のマスに入る。
- **重ならない**: 項目と項目、項目と他のラベル・マスの見出し・矢印は重ならない。項目の印とラベルは自分のマスの枠の中に収まる（枠をまたぐと別のマスに見える）。`cell` の項目が多いと、その行が伸びる。座標が近い項目は、同じマスの中で最も近い空きへ動く（動かせないほど混むと、行の高さ（`height` は最小値）を伸ばす。それでも置けなければ、どの項目か書いて throw）。座標から 16px 以上動いた項目は `quadrant-item-moved`（警告）で知らせる。
- **大きさ**: `size` を書くと円の**面積**が値に比例する。1 つに書いたら全部の項目に書く（書かない項目は小さな値に見えるので throw）。図の下に「円の面積 = {sizeTitle}」と基準の円（切りのよい値、`sizeUnit` 付き）が付く。最大の 1/50 ほどより小さい値は最小の円（半径 6px）で描き、`quadrant-size-floor`（警告）で知らせる（面積が値より大きく見える）。
- **色だけにしない**: マスの評価は常に見出し・説明の文字で書く（色・破線は補助）。項目の種類は `group` で分ける（円・四角・ひし形・三角と色の組み合わせ、5 つ目からは中抜きの形。凡例付き。8 グループまで）。1 つに書いたら全部の項目に書く（書かない項目は 1 つ目のグループと同じ印に見えるので throw）。`tone` だけで分けると `quadrant-tone-only`（警告）。凡例の順は `groups: [...]`。
- **斜めの領域（`regions`）**: マスでは切れない領域（フロー理論の「釣り合う帯」など）は `regions: [{title, note?, tone?, points: [[x, y], ...], at?}]` で重ねる。`points` は値の空間（0〜1、1 が高い側。軸を逆向きにしても数字は同じ）の 3 点以上の多角形、`at` は見出しの中心（既定は多角形の中心）。後ろに書いたものが上に描かれる。見出しは領域が持つので、`crosshair: true` で、マスに title / note がない型（`positioning`）と組む（違うと throw）。項目は領域の見出しを避けて置かれる。領域があるとマスは分類でないので、`quadrant-empty-cell` は出ない。例: `examples/quadrant-flow.ts`（`[[0, 0], [0.25, 0], [1, 0.75], [1, 1], [0.75, 1], [0, 0.25]]` が右上がりの帯）。多角形の重ね合わせ・切り取りといった汎用の図形操作は持たない。
- **空のマス**: 項目が 1 つもないマスは「空の枠」が残るので `quadrant-empty-cell`（警告。マスは「見出し [列, 行]」で示す。`allowEmpty` と同じ数え方）。項目を入れるか、意図した空きなら `allowEmpty: [[col, row]]`（上から数えた 0 始まり。全部なら `allowEmpty: true`）で示す。図ごとに理由を残すなら `accept: {'quadrant-empty-cell': '理由'}`（情報に下がる）。
- **矢印**（ポートフォリオの移動）: `arrows: [{from: 項目の id｜[x, y], to: 同左, label?, dashed?}]`。円の縁から縁へ引き、ラベルは線上の白い札。矢印が項目やラベルを横切ると検査で止まる。
- **id**: 項目の `id` は `connect()` と spotlight の対象（図全体の `id` も）。段階表示は図ごと（項目単位の reveal はない）。
- **幅**: x 軸の名前（低・タイトル・高）が 1 行で入らない、1 マスが 90px 未満（列が多すぎる）、1 つのラベルがマスより広いときは throw。
- **交点の言葉（`centre`）**: 2 × 2 で `crosshair: true` のとき、十字の交点に白地の言葉を置く（ACT Matrix の「気づいている自分」。`actMatrix` は既定で置き、`centre: ''` で外す）。下の行の見出しは交点の下へずれ、項目は避ける。
- 例: `examples/quadrant-bcg.ts` / `-ge` / `-ansoff` / `-nine-box` / `-impact-effort` / `-risk` / `-stakeholder` / `-positioning` / `-eisenhower` / `-act-matrix`。

### 枠が決まったキャンバス（`canvas`）

ビジネスモデルキャンバスや SWOT のように、領域の位置と名前が決まっている図。テンプレート名と、領域ごとの内容（短い文の配列）を渡す。領域の位置・大きさ・見出し（日本語）は自動で、文が多い領域は伸びる（行は一番高い領域に揃う）。

```ts
canvas('swot', {
  strengths: ['地域の学校との取引', '目利きのいる選書'],
  weaknesses: ['在庫管理が人頼み'],
  opportunities: ['読書イベントの需要'],
  threats: ['大手ネット書店の値引き'],
}, {title: '現状分析', stamp: '架空の例', id: 'sw'})
```

| テンプレート | 領域の id | 配置 |
|---|---|---|
| `bmc` | `partners` `activities` `resources` `value` `relationships` `channels` `segments` `cost` `revenue` | Strategyzer の配置（5 列、下に 2 つ） |
| `lean` | `problem` `solution` `metrics` `uvp` `unfair` `channels` `segments` `cost` `revenue` | リーンキャンバス（`bmc` と同じ形） |
| `vpc` | `gainCreators` `products` `painRelievers`（価値側）／`gains` `jobs` `pains`（顧客側） | 左が価値提案、右が顧客。同じ高さが対応 |
| `swot` | `strengths` `weaknesses` `opportunities` `threats` | 2 × 2。タグに「内部／外部・プラス／マイナス」 |
| `tows` | `so` `wo` `st` `wt`（と、任意で `strengths` `weaknesses` `opportunities` `threats`） | 左と上が SWOT の見出し、中が 4 つの戦略 |
| `errc` | `eliminate` `raise` `reduce` `create` | 2 × 2（見出しに － ▲ ▼ ＋） |
| `pest` | `political` `economic` `social` `technological`（`legal` `environmental`） | `pestle: true`、または `legal` / `environmental` を書くと 6 領域 |
| `threeC` | `customer` `competitor` `company`（任意で `insight`） | 3 列、下に示唆 |
| `sevenS` | `strategy` `structure` `systems` `style` `staff` `skills` `values` | 中央に共通の価値観、まわりに 6 つ。ハード／ソフトはタグ |
| `fiveForces` | `newEntrants` `suppliers` `rivalry` `buyers` `substitutes` | 十字。中央が業界内の競争。見出しの ▼ ▶ ◀ ▲ が中央へ向かう力 |
| `empathy` | `thinks` `says` `does` `feels` `pains` `gains`（任意で `person`） | 中央に対象、上下左右に 4 つ、下にペインとゲイン |
| `persona` | `profile` `quote` `goals` `frustrations` `behaviors` `needs` | プロフィールと 5 つの欄 |
| `a3` | `background` `current` `goal` `cause` / `countermeasures` `plan` `followup` | 左に現状把握、右に対策と計画 |

- 内容は文字列（1 文）か文字列の配列（箇条書き。先頭の `・` や、後ろに空白のある `- ` `* ` は 1 つの `・` に揃う。`-5%` のように空白のない `-` は文の一部として残る）。テンプレートにない id は型エラーで、実行時にも有効な id の一覧つきで止まる。
- オプション: `fit`（`'content'` 既定 / `'aspect'`）、`title`（上の見出し）、`titles`（領域の見出しの差し替え）、`tone`（領域ごとのトーン）、`emphasis`（重点の領域。アクセント色に「重点」のタグが付き、色だけに頼らない）、`stamp`、`h`（領域部分の最小の高さ。`title` の見出しは含まない。内容が収まらないと、必要な高さを示して止まる。省略すると内容に合わせて伸びる）、`gap`（4px 単位に丸める。領域の縁は 4px の格子に乗り、隙間はどこも同じ幅。2 行目以降の領域にタグがあるときは、上下の隙間を 16px 以上とってタグが上の領域に重ならないようにする）、`requireAll`、`reveal`（領域ごとの段階）、`id`。
- 幅は `diagram({width})` で決まる。領域の幅が 96px 未満になる幅・`gap` は、狭すぎる領域の名前を示して止まる。空白で区切れない長い語（URL など）が領域より広いときも、その語と領域を示して止まる（箱からはみ出させない）。
- 高さは内容で決まる（既定 `fit: 'content'`）。各行は、その行の領域が必要とする高さまでで、記入する領域（内容のある領域と、任意でない空の領域）は 96px を下回らない。見出しだけのセル（`vpc` の上の帯など）と、空の任意の領域には下限がない。書き込み用紙のように広い枠が要るときは `canvas(..., {fit: 'aspect'})`（テンプレートの縦横比を床にする従来の見た目）か `h`。`diagram({canvas: 'slide'})` で `fit: 'aspect'` のときは、縦横比よりスライドの高さ（720px）を優先する（内容が多いときだけ伸び、`slide-canvas-overflow` になる）。
- `id: 'bmc'` を付けると、各領域が `bmc-value` のようなアンカーになる（`connect('bmc-value:right', ...)`、`diagram({spotlight})`、`reveal` がそのまま効く。型でも `bmc-` の後ろは領域の id だけ通る）。
- `requireAll: true` のとき、内容のない領域は `canvas-region-empty`（警告）。任意の領域（`person` / `insight` ほか）は数えない。
- 各領域は `box` なので、はみ出し・コントラスト・密度などの検査は他の部品と同じ。`tone` を自分で選んだ領域は、`legend` が必要（タグで言葉にした既定のトーンは要らない）。
- 例: `examples/canvas-bmc.ts` / `canvas-swot.ts` / `canvas-vpc.ts` / `canvas-seven-s.ts` / `canvas-five-forces.ts` / `canvas-empathy.ts`。
- 対象外: 領域どうしをつなぐ矢印（5 フォースの矢印、VPC の対応線）は描かない（見出しの記号と並びで示す。必要なら `connect` で足す）。7S の六角形・円形の枠は四角で描く。

### ガントチャート（`gantt`）

```ts
gantt([
  {section: '設計'},
  {id: 'req', label: '要件定義', start: '2026-10-05', end: '2026-10-16', progress: 1},
  {label: '実装', start: '2026-10-26', days: 20, after: 'req', tone: 'danger'},
  {label: 'リリース', start: '2026-11-27', milestone: true},
], {today: '2026-10-19'})
```

- 日付だけを書く。軸は最初の開始から最後の終了まで（`from` / `to` で広げられる）。7 日あたりの幅が足りるだけ、週（月曜）の目盛り、約 20 週を超えると月の目盛り。
- `today` は必ず書く（ビルドは時計を読まない）。軸の外だと止まる（文面に軸の範囲と直し方が出る）。`todayLabel` で「今日」を変えられる。
- **今日が軸の外のとき**: `gantt(rows, {today, extendToToday: true})` は、`from` / `to` を書いていない側だけ軸を今日まで広げる（計画の開始日を今日に合わせなくてよい）。`from` / `to` を明示した側は広げず、止まる。書かない図の出力は変わらない。
- **日付をビルドに渡す**: `today: 'auto'` と書くと、ビルドが日付を受け取る。優先順は `--today <YYYY-MM-DD>`（`build` と `check`）、環境変数 `SVG_DIAGRAM_TODAY`、`.svg-diagram.json` の `"today"`。どれも無いと、直し方つきで止まる。実在しない日付はどれも拒否する。時計は読まない（`--today now` は無い）ので、`SVG_DIAGRAM_TODAY=$(date +%F) svg-diagram build gantt.ts` のように呼び出し側が渡す。解決した日付は `<metadata>` の `today` に残り（`today: 'auto'` の図だけ。日付を直接書いた図は変わらない）、`check --drift --rebuild` はそれで作り直す（環境変数の日付が違っても誤報しない）。**限界**: `changed` / `--stale` の判定は日付を見ないので、`today: 'auto'` の図は日付が違っても fresh と出る。日付を進めたら `build` を `--stale` なしで回す。
- `progress`（0〜1）は、バーの塗りつぶしの割合。`milestone: true` は 1 日の菱形（`end` / `days` は要らない）。`tone` は `accent`（既定）/ `danger` / `muted`。
- `after: 'id'`（または id の配列）で、先行タスクの終わりから、このタスクの始まりへ矢印を引く。縦の線は、間の行のバーを避けた最初の空き（先行タスクの終わりのすぐ右から）を通る。そこが空いていない（後続が先に始まる、間のバーが長い）ときは、行と行のあいだの線に沿って、バーのない列まで回る（後ろ向き・上向きの依存も同じ）。軸のどこにも空きがない（間の行のバーが軸いっぱい）ときだけ、どのバーを貫くかを書いて `check` / `build` が止まる（行の並びを替えるか、`from` / `to` で軸を広げる）。`after` が自分自身や輪になると止まる。
- 行のラベルは図の幅の 4 割までの 1 行（超えると、短くするよう書いて止まる）。`id` を付けたタスクは `connect()` の端点で、`g.anchors.<id>` でも取れる。例は `examples/gantt.ts`。
- **予定と実績**: `gantt(rows, {actual: true, today})` で、どのタスクも上の段に予定（薄い塗り）、下の段に実績（塗りつぶし）を描き、図の下に凡例を置く。実績はタスクごとに `actual: {start, end｜days}`。終わりを書かない実績は進行中で、今日の線まで伸び、端が薄くなる。マイルストーンの実績は `{start}` だけ。実績の日付は今日より後にできず（`today` があるとき）、`actual: true` のガントでは `progress` は使えない（どちらも止まる）。依存の矢印は予定のバーどうしを結ぶ。例は `examples/gantt-actual.ts`（ADR 0090）。

### 道のり図（`routeStrip`）

```ts
routeStrip([
  {title: '行き', sub: '海沿いの道', leg: '車', stops: [
    {at: '9:10', label: '駅前'},
    {at: '11:25', until: '12:05', label: '展望台', note: '散歩'},
    {at: '12:35', until: '15:50', label: '植物園', note: '昼食'},
    {at: '17:15', label: '宿'},
  ]},
  {title: '帰り', leg: '車', stops: [{at: '9:20', label: '宿'}, {at: '10:05', until: '11:45', label: '湖畔の公園', note: 'ボート'}, {at: '13:10', label: '駅前'}]},
])
```

- 縦の線の長さが時間に比例する(ADR 0125)。`until` のある場所は滞在で、角の丸い太い帯(`tone`: `accent` 既定 / `muted` / `danger`)。`until` の無い場所は通過の点で、最初と最後は輪。移動は点線で、その右に「車 2時間15分」のように手段(`leg`、本の既定を場所ごとに上書きできる)と、前後の時刻から計算した所要時間を書く。滞在の一言は「40分：散歩」。
- 時刻は `'H:MM'`(0:00〜47:59)。24 時を超える値は翌日(`'25:10'` は翌 1 時 10 分)。時刻の逆転・形の誤り・`until` が `at` より早い・最後の場所の `leg`・通過の点の `tone` は、`strips[0].stops[2].at` のような場所つきで止まる。0 分の移動は誤りにしない。
- 2 本・3 本は同じ縮尺。1 本あたり 300px の幅が取れれば横に並べ(既定の幅 940 で 2 本)、取れなければ縦に積む(幅 440、または 3 本)。横に並べるときは出発を上端にそろえる。比例の部分の長さは、所要時間が最も長い本で、横に並べると 480px、積むと 360px(`height` で 120〜2000 に変える)。canvas の図では、残りの高さに収まるように縮める(1/4 まで)。
- 短すぎて文字が入らない区間は、太い帯と点線を時間に比例したまま描き、その下に時間を表さない細い線(余白)を足す。図の下の注記(`legend: false` で消す)が、細い線の意味を言う。余白が線の 40% を超えると `route-strip-distorted`、名前の欄が 180px(canvas では geometryScale 倍)より狭いと `route-strip-narrow`、細い線があるのに注記を消すと `route-strip-unexplained`(どれも警告)。
- `lang: 'en'` で、所要時間(「2 h 15 min」)・注記・`desc` の文が英語になる。PowerPoint では編集できる図形(帯・輪・点と、それにつながる線)になる。
- 使い分け: 時間を表さない順序だけなら `steps`、何本もの作業の期間なら `gantt`、軸と行が要るなら `timeline`。例は `examples/route-strip.ts`(幅 940、横に並ぶ)と `examples/route-strip-narrow.ts`(幅 440、積む)。
- JSON spec(deck.json・MCP)では部品 `{"type": "routeStrip", "strips": [...], "height"?, "legend"?}` で同じ図になる。時刻と順序の誤りは DSL と同じ文が `parts[0].strips[0].stops[2].at` のような場所つきで返り、spec の `lang: "en"` で所要時間が英語になる。部品だけの入口は `svg-diagram/spec/parts/route-strip`。デッキの例は `examples/route-strip-deck.json`。

### 簡易地図（`geoMap`）

```ts
geoMap({
  places: [
    {id: 'st', lat: 30.252, lon: 148.061, label: '駅前'},
    {id: 'vw', lat: 30.388, lon: 148.193, label: '展望台'},
    {id: 'in', lat: 30.464, lon: 148.088, label: '宿', tone: 'accent'},
  ],
  routes: [{through: ['st', 'vw', 'in'], label: '行き'}],
  outlines: [[[147.90, 30.202], [148.05, 30.209], [148.21, 30.214]]],  // 任意。GeoJSON と同じ [経度, 緯度]
  source: '輪郭: 例のための架空の線',
})
```

- 緯度・経度から、位置関係と大まかな距離がひと目で分かる地図を描く(ADR 0126)。北はいつも上で、横の縮みは表示する範囲の中央の緯度の cos で直す(正距円筒図法)。距離の目盛り(`units`: `'km'` 既定 / `'mi'` / `'both'`)は南北にはどこでも、東西には中央の緯度で正しい。上端と下端で東西の縮尺が 5% を超えてずれる広さ(緯度 35 度で南北およそ 8 度)では `geo-map-distorted`(警告)。
- 地点(1〜30)は書いた順に番号の付いた丸い印になり(`tone`: `accent` / `muted` / `danger`)、名前は印の周りの 8 か所(右・左・上・下・斜め)で空いた所に置く。どこにも置けない名前は、番号だけを地図に残し、図の下の一覧に送る(`geo-map-listed`、info)。`labels: 'list'` で全部を一覧にする。印は本当の位置から動かさない。印が重なって番号が隠れるときは、下の印の番号を描かず `geo-map-markers-overlap`(警告)を出す。`bounds` で範囲を狭めるか、地図を分ける。
- 表示する範囲は地点(と道の座標)から自動で決め、どの向きも 2 km 以上にする。`bounds: {west, south, east, north}` で範囲を決められる(地点が外にあれば誤り)。日付変更線をまたぐ地点は続いた範囲として描く(`bounds` は GeoJSON の bbox と同じく、またぐときだけ `west > east`)。緯度 85 度を超える地点・道の点・`bounds`、経度で 180 度を超えて広がる地点は誤り。地図の枠の高さは範囲の縦横比から決め、幅 940 で 240〜600px、幅 440 で 240〜560px(`height` で 120〜2000 に変える)。canvas の図では残りの高さに収める。
- `routes`(0〜3 本)は `through` の地点を立ち寄る順に結ぶ点線(実際の道の形ではない)。`path`(`[経度, 緯度]` の 2〜5000 点)を書くと、その形の実線になる。既定の色は 1 本目が文字の色、2 本目が `accent`、3 本目が `muted`(3 本目は点の間が広く、道の形の線は細い)。行きと帰りで同じ 2 地点の間を通るときは、2 本の線を少しずらして並べる。書いた `tone` で 2 本の明るさが近く白黒で見分けられないと `geo-map-routes-alike`(警告)。
- `outlines`(海岸線・川・境界)は利用者が渡す `[経度, 緯度]` の線だけを、塗らずに細い線で描く。データは同梱せず、通信もしない。GeoJSON の `LineString` / `MultiLineString` / `Polygon` / `MultiPolygon` は、`coordinates` から線の配列を取り出して渡す(`MultiPolygon` なら `coordinates.flat()`)。線は枠で切り取り、描く点が 2000 を超えないよう間引く(`geo-map-simplified`、info)。渡せる点は輪郭と道で合わせて 20000 まで。点の `[緯度, 経度]` の取り違えは、場所つきの誤り(`outlines[0][3]: [35.02, 138.3] の 2 つ目(緯度)138.3 が範囲の外。点は [経度, 緯度] の順で書く`)になる。
- 図の下に、一覧・凡例(経路が 2 本以上か、`label` のある経路があるとき)・注記(「点線は立ち寄る順で、実際の道の形ではない」)・出典(`source`、書いたとおり)を置く。`legend: false` で凡例と注記を消す(点線があれば `geo-map-unexplained`、警告)。輪郭か道の座標があって `source` が無いと `geo-map-no-source`(info。OpenStreetMap 由来なら出典の表示が要る)。
- `lang: 'en'` で、北の印("N ↑")・注記・`desc` の文が英語になる。PowerPoint では編集できる図形(番号の入った丸、横か縦に近い区間は印につながった点線、輪郭は自由形の線)になる。
- JSON spec(deck.json・MCP)では部品 `{"type": "geoMap", "places": [...], "routes"?, "outlines"?, "bounds"?, "units"?, "labels"?, "height"?, "legend"?, "source"?}` で同じ図になる。緯度と経度の取り違えなどの誤りは DSL と同じ文が `parts[0].outlines[0][3]` のような場所つきで返り(schema は型と個数だけを決め、値の範囲は部品の検査が見る)、spec の `lang: "en"` で北の印と注記が英語になる。MCP で手で書くときは、輪郭は書かないか数十点までにする。部品だけの入口は `svg-diagram/spec/parts/geo-map`。道のり図と段に並べたデッキの例は `examples/geo-map-deck.json`。
- 使い分け: 位置でなく順番だけなら `steps`、時間の長さなら `routeStrip`、軸と目盛りのある座標の図なら `plane`。地図の画像に注記を重ねるなら `image`。例は `examples/geo-map.ts`(幅 940、`bounds` で海岸線まで入れる)と `examples/geo-map-narrow.ts`(幅 440、経路の無い店舗の分布)。

### 予定カレンダー（`calendar`）

```ts
calendar({from: '2031-04-20', to: '2031-05-10',
  events: [{on: '2031-04-22', label: '説明会'}, {on: '2031-04-22', label: '懇親会', tone: 'c2'}],
  off: [{on: '2031-04-29', label: '休館'}, {from: '2031-05-03', to: '2031-05-05', label: '連休'}],
  spans: [{from: '2031-04-24', to: '2031-04-30', label: '合宿'}]})
```

- 曜日をそろえた 7 列の表に、週を 1 行ずつ上から並べる(ADR 0130)。`weekStart` は `'sun'`(既定)か `'mon'`。期間(`from`〜`to`、両端を含めて 93 日まで)の外のマスは描かない。月が変わっても表は 1 つで、月の境は太い線、各月の 1 日は「5/1」と書く。表の上に「2031年4月〜5月」の見出し。
- `events` はその日の予定の札(1 日に 2 件は同じ `on` を 2 回書く。`tone` の既定は `plain`)。`off` は休みの日で、マスを塗って名前(既定「休み」)を書く。1 日(`on`)か範囲(`from`・`to`)。`spans` は数日続く帯(`tone` の既定は `accent`)で、週の終わりで切って次の行に続け、▶ と ◀ の印で続きを示す。期間からはみ出す帯と休みの範囲は端で切る。祝日のデータは持たないので、`off` に書く。
- 入りきらないとき: 1 マスに書くのは `maxPerDay`(1〜6、既定 3)件まで。超えたら「ほか N 件」(狭いと「+N」)を書き、書かなかった予定を図の下の一覧に日付つきで載せる。名前がマスに入らない予定(幅 440 では 1 マス 56px)は番号の札にして、一覧に「1 4/22(火) 説明会」と載せる。1 週の帯は 3 段まで。`labels: 'list'` で、すべての名前を番号にする。一覧に送ると info `calendar-listed`、1 マスが 48px より狭いと警告 `calendar-narrow`。
- 日付は `'YYYY-MM-DD'`。実在しない日付、`to` が `from` より前、期間の外の予定、期間と重ならない帯、同じ日が 2 回休みは、`events[3].on` のような場所つきで止まる。
- `lang: 'en'` で曜日(Sun … Sat)・見出し(April–May 2031)・一覧の日付(Thu Apr 3)・「+2 more」・`desc` の文が英語になる。PowerPoint では編集できる図形(札と帯は名前の入った角丸の四角、マスの枠は線)になる。
- 使い分け: 何本もの作業の期間・依存・進み具合なら `gantt`、曜日の要らない期間の軸なら `timeline`、1 日の中の時刻なら `routeStrip`、日付でない表なら `table`。例は `examples/calendar.ts`(幅 940)と `examples/calendar-narrow.ts`(幅 440、番号と一覧)。
- JSON spec(deck.json・MCP)では部品 `{"type": "calendar", "from", "to", "events"?, "spans"?, "off"?, "weekStart"?, "maxPerDay"?, "labels"?}` で同じ図になる。日付と範囲の誤りは DSL と同じ文が `parts[0].events[3].on` のような場所つきで返り、spec の `lang: "en"` で曜日と日付が英語になる。部品だけの入口は `svg-diagram/spec/parts/calendar`。デッキの例は `examples/calendar-deck.json`(カレンダーを `width: 440` で描き、道のり図と 2 列に並べる)。

### ターミナルの画面（`terminal`）

```ts
import {diagram, slot, terminal} from 'svg-diagram';

terminal({
  shell: 'powershell',              // 'powershell' | 'bash' | 'cmd'
  title: 'acme を入れる',
  lines: [
    {comment: '版を確かめる'},
    {cmd: 'acme --version', n: true, note: '入っているか'},
    {out: 'acme 2.1.0', ok: true},
    {cmd: ['acme config set user.name "', slot('Taro Yamada', '自分の名前'), '"'], n: true, note: '名前を設定'},
  ],
});
```

- 行は `{cmd}`(プロンプトつきのコマンド)・`{out}`(出力、薄い色)・`{comment}`(シェルの注釈の記号つき)のどれか 1 つ。`cmd` には `n`(`true` で上から ①②③…、数で始まりを決める。増えるだけ、20 まで)・`note`(右の列の一言)・`prompt`(この行だけのプロンプト、`''` で無し)、`out` には `ok: true`(左の溝の緑のチェック)と `note` を書ける。プロンプトの既定は `PS>`・`$`・`>`、図全体は `terminal({prompt: 'PS C:\\work>'})` で替える。
- `slot(見本, 説明?)` は受講者が自分の値に置き換える所。薄い地と下線で描く。説明は図には描かず、読み上げ・PowerPoint の代替の文・HTML のコピーの知らせに入る。
- 長いコマンドは、引用符の外の空白でだけ折る(語・引用符の中・置き換える所の中では折らない)。折った行の終わりにシェルの続きの記号(`` ` ``・`\`・`^`)を付けるので、見たとおりに打っても 1 つのコマンドとして動く。1 つの塊が行に入らないと誤り。`out` は空白で、空白が無ければどこででも折る。
- 誤り(場所つきで止まる): 1 行に種類が 0 か 2 つ以上、`ok` が `out` 以外、閉じていない引用符、曲がった引用符(“ ”)、改行・タブ・見えない文字・ノーブレークスペース、`cmd` と `prompt` の絵文字、bash と PowerShell のコマンドの後ろの `#` 注釈(`comment` の行か `note` に書く)、番号が増えない、`cmd` 300 字超。
- 知らせ: `terminal-wrapped`(info、折れた。`check --format json` の `data.flag` はデッキの幅の試しが比べる印)、`terminal-long-command`(3 行以上に折れた)・`terminal-too-many-lines`(折った後で 14 行超)は warn、`terminal-slot-like`(`<your-name>` などが slot になっていない)・`terminal-slot-space`(引用符の外の見本に空白)・`terminal-note-long`(注が 20 字超)は info。
- 文字は等幅(合字は切る: `--` や `->` は打つ文字のまま)。コマンド・出力・プロンプトは表記ゆれの検査(`term-variant`)に数えない(注釈・注・題は数える)。幅 940 で 14px なら、1 行に入るのは注の列が無いとおよそ 95 字、あるとおよそ 65 字。
- PowerPoint では、枠・番号・OK の印が図形、プロンプトは別の文字の箱(コマンドを選んでコピーしてもプロンプトは入らない)、コマンドは折らない文字の箱(折った行ごとに段落、等幅は設定の `font` にかかわらず BIZ UDGothic)、置き換える所は下線と地のある文字になる。PowerPoint の自動の引用符の置き換え(" が “ ” になる)は、コマンドを書き換えるときに切っておく。
- JSON spec(deck.json・MCP)では部品 `{"type": "terminal", "shell": "powershell", "lines": [...]}` で同じ図になる。置き換える所は `{"slot": "Taro Yamada", "hint": "自分の名前"}` を `cmd` の配列に入れる(`"cmd": ["acme config set user.name \"", {"slot": "Taro Yamada"}, "\""]`)。誤りは DSL と同じ文が `parts[0].lines[1].cmd` のような場所つきで返る。部品だけの入口は `svg-diagram/spec/parts/terminal`。
- デッキでは、`fit: "fill"`(既定)の幅の試しが、幅 940 で 1 行のコマンドを折る狭い幅を選ばない。デッキの検査は、コマンド・出力・プロンプト・`shell` を読まず(`shell: "powershell"` と別のスライドの「PowerShell」は表記ゆれにならない)、ターミナルだけのスライドを「同じ見せ方」(`deck-same-form`)の数に入れない。
- `serve`(手元)と `site` のページでは、各コマンドの 1 行目の右端にコピーのボタンが出る。写るのは折る前の 1 本のコマンド(プロンプト・続きの記号・番号・末尾の改行は入らない)。置き換える所があると、写した後に「置き換える所があります: 自分の名前」と 4 秒出る。クリップボードが使えないページ(別の PC から `http://` で開いたとき)では、コマンドを選んだ箱が出るので Ctrl+C で写す。`serve --publish` の公開のページには出ない。1 枚に 30 を超えるコマンドは、最初の 30 だけにボタンが出る(警告が出る)。
- 例は `examples/terminal.ts`、デッキの例は `examples/terminal-deck.json`。

### クラス図（`classDiagram`）

```ts
classDiagram(
  [{id: 'Payable', stereotype: 'interface', methods: ['+ pay(amount: number)']},
   {id: 'Card', name: 'CardPayment', methods: ['+ pay(amount: number)']},
   {id: 'Order', attrs: ['- total: number'], methods: ['+ cancel()']}],
  [{from: 'Card', to: 'Payable', kind: 'implement'}, {from: 'Order', to: 'Payable', kind: 'depend', label: '支払い'}],
)
```

- クラスは、名前（`stereotype` / `abstract` は名前の上に «…»）、属性、メソッドの 3 区画。中身のない区画の仕切りは出ない。メンバーは 1 行ずつの文字列で、折り返さない（長いと図の幅を超えて、止まる）。
- `kind`: `assoc`（線、既定）/ `arrow`（矢印つきの関連）/ `inherit`（子から親へ。親の側に白抜きの三角）/ `implement`（破線 + 三角）/ `compose`・`aggregate`（`from` 側＝全体に、塗りつぶし・白抜きのひし形）/ `depend`（破線 + 開いた矢印）。`fromMult` / `toMult` は両端の多重度（`'1'`、`'0..*'`）、`label` は関係の名前。
- 親が上（`dir: 'right'` なら左）になる層に並ぶ。継承の矢印が同じ親に集まるときは、辺の上で位置をずらす。自分自身への関係は、クラスの右に小さな輪で出る。
- 関係が無関係なクラスを貫く・ラベルや多重度がクラスやほかのラベルに重なると、`check` / `build` が止まる（クラスの順を入れ替える、`dir` を変える、ラベルを短くする）。`id` はクラスごとに必須で、`connect()` の端点（`c.anchors.<id>` でも取れる）。例は `examples/class-diagram.ts`。

### 業務フロー（`swimlane` の `cols: 'auto'`）

```ts
swimlane(
  [{id: 'cust', label: '顧客'}, {id: 'shop', label: '店舗'}],
  [{id: 's', lane: 'cust', kind: 'start', title: '注文'}, {id: 'chk', lane: 'shop', title: '在庫を確認'},
   {id: 'g', lane: 'shop', kind: 'xor', title: '在庫'}, {id: 'e', lane: 'cust', kind: 'end', title: '受け取り'}],
  {cols: 'auto', flows: [{from: 's', to: 'chk'}, {from: 'chk', to: 'g'}, {from: 'g', to: 'e', label: 'あり'}]},
)
```

- 業務フローは `swimlane` に書く: 手順に `kind`、列に `cols: 'auto'` を付けると、列は流れから決まる（ADR 0086）。`bpmn()` は同じ図を描く非推奨の別名で、`check` が `bpmn-deprecated` の warn を出し、v1.0 で削除する。JSON spec / MCP の部品 `bpmn` も同じく非推奨だが動き続け、`swimlane` 部品の `kind` / `cols: 'auto'` / `dir` が新しい書き方。
- 手順の `kind`: `task`（既定。角丸の箱。`title`、2 行目は `body`）/ `start`（細い円）/ `end`（太い円）/ `xor`（×）/ `and`（＋）/ `or`（○）の菱形。イベントの `title` は図形の下に、ゲートウェイの `title` は図形の左上に出る。`cols: 'auto'` を付けない（明示列の）図にも `kind` を書ける（ADR 0089）: 円・ひし形をセルに置き、使える項目は `id` / `lane` / `kind` / `title` / `col` / `row` / `tone` / `reveal` / `until` だけ（ほかを書くと throw）。明示列では、ゲートウェイの `title` は上の頂点の右（左上ではない。Q4）に出る。ゲートウェイから別のレーンへの分岐は上下の頂点から出て 1 回曲がって入り、左辺に 2 本以上入るときは遠いレーンの矢印が上下の頂点に入る。例は `examples/swimlane-kind-explicit.ts`。
- 自動図の手順に使えるのは `id` / `lane` / `kind` / `title` / `body` / `icon`（task のみ）/ `iconTone` / `tone` だけ。`flows` に使えるのは `from` / `to` / `label` / `line` だけで、帯の中に残る（`connect` 帯は生まれないので第 4 引数は要らない）。`phases` / `boundaries` / `labelW` / `colGap`、手順の `col` / `span` / `row` とは併用できず、書くと throw する。
- レーンは上から並ぶ。列は、矢印の向きに沿った層（`start` が先頭）。同じレーンの同じ列に 2 つ以上あれば、縦に積む。レーンの高さは中身に合わせる。
- 矢印は直角に折れる。同じ行なら一直線、ゲートウェイからほかのレーンへは、上か下の頂点から出る。戻る矢印（差し戻し）は、手順の下を回る。間の手順を貫くときは、レーンの縁に沿って迂回し、それでも無関係な手順を貫くと `check` / `build` が止まる。`line: 'dashed'` は、レーンをまたぐメッセージ。ゲートウェイから出る矢印の `label` は、条件。
- **縦向き（`{cols: 'auto', dir: 'v'}`）**: レーンを列、流れを上から下にする（ADR 0042。`dir: 'v'` は `cols: 'auto'` が要る）。列の幅はレーンの数で決まる（1 列は 240px まで。タスクは列より 28px 細い）ので `fit` とは併用できず、レーンが多すぎて列が狭くなると throw する（レーンの数に決まった上限はない。列は 108px 要るので、入るのは「帯の幅 ÷ 108」レーンまで。既定の幅 940px の図（帯 900px）なら 8 レーンまでで、9 レーンで throw する。エラーには、その幅で何レーンまで入るかを書く）。矢印は、出口（下 / 左右の頂点）・入口（上 / 左右）・横線の高さの候補を何百通りも作り、箱・文字・ほかの線に重ならず、短く、曲がりの少ないものを選ぶ。ゲートウェイの 2 本目以降の分岐は、行き先に面した左右の頂点から出る。戻る矢印は、列の外側を回って横から入る。ゲートウェイの名前は、頂点を通る横線の上（右上）に置き、その分の高さを行に取る。図形の右に収まらない名前（列が狭いときの長い語や、1 行 1〜2 字に積まれる日本語）は、開始イベントなら図形の上、終了イベントとゲートウェイなら下に置く（下に名前のあるゲートウェイは左右の頂点から出るので、出る矢印が 3 本以上なら throw する）。例は `examples/bpmn-vertical.ts`（別名のまま残るバイト一致の証拠）。結末が違うなら、終了イベントを分けて、その担当の列に置くと、遠い終了へ長い線を引かずに済む。
- 標準の BPMN のすべては描かない（サブプロセス、タイマーやメッセージのイベント、プール間のメッセージ、データなどは対象外）。
- **幅に収まらないとき**: 図が帯の幅より広いと、何 px 足りないかを書いて throw する（既定のまま）。`fit: 'shrink'` を付けると、収まるまで段階的に詰める（収まる最初の段階で止まる。もともと収まる図は変わらない）。詰める対象は列の決め方で違う: 明示列はレーン名の列・列の間隔・左右の余白、自動列（`cols: 'auto'`）はレーン名の列・列の間隔・タスクの幅・矢印のラベルの余白。詰めすぎて矢印のラベルが箱に重なると `check` / `build` が止まるので、手順を減らすか図を 2 つに分ける。縦向き（レーンを列にして上から下へ）には自動で切り替えない。例は `examples/bpmn-shrink.ts`（別名）。
- 手順の `id` は `connect()` の端点（`b.anchors.<id>` でも取れる）。例は `examples/swimlane-auto.ts`。
- **`bpmn()` からの移行**: 引数の型は同じだが、戻り値の型は `BpmnBand` ではなく `swimlane` の自動図の帯（`SwimlaneAutoBand` と id の宣言・ハンドル・アンカー）に変わった。生の `{type: 'bpmn'}` のデータ（JSON で読んだ図など）は描けず、`bpmn()` か `swimlane({cols: 'auto'})` で作り直す直し方を書いて throw する。
- **数え方と説明**: `bpmn()` の別名で書いた図は、1 図 1 話（`one-story`）に数えず、読み上げの説明（`<desc>`）も出さない（別名の出力が 1 バイトも変わらないため）。`swimlane({cols: 'auto'})` で書いた図は数え、「レーン: …。手順: …」の説明を出す。

### 列を自分で決める図にイベントとゲートウェイを置く（`swimlane` の明示列 + `kind`）

```ts
swimlane(
  [{id: 'cust', label: '顧客'}, {id: 'shop', label: '店舗'}, {id: 'ware', label: '倉庫'}],
  [{id: 's', lane: 'cust', kind: 'start', title: '注文'}, {id: 'chk', lane: 'shop', title: '在庫を確認'},
   {id: 'g', lane: 'shop', kind: 'xor', title: '在庫'}, {id: 'ship', lane: 'ware', title: '出荷する'},
   {id: 'sorry', lane: 'shop', title: '欠品を連絡', col: 4}, {id: 'e', lane: 'cust', kind: 'end', title: '受け取り', col: 5}],
  {phases: [{label: '受付', from: 1, to: 3}, {label: '対応', from: 4, to: 5}],
   flows: [{from: 's', to: 'chk'}, {from: 'chk', to: 'g'}, {from: 'g', to: 'ship', label: 'あり'},
           {from: 'g', to: 'sorry', label: 'なし'}, {from: 'ship', to: 'e'}, {from: 'sorry', to: 'e'}]},
)
```

- `cols: 'auto'` を付けなければ、列は `col`（付けなければ前の手順の次の列）で自分で決める。そのまま `kind` を書くと、円（開始・終了）やひし形（`xor` / `and` / `or`）がセルに入る。`phases`・`boundaries`・`span`・箱の手順との混在もそのまま使える。
- 記号の手順に書ける項目は `id`（必須）/ `lane` / `kind` / `title`（省略可）/ `col` / `row` / `tone` だけ（DSL では `reveal` / `until` も）。`body` / `span` / `note` / `tag` などを書くと throw する（JSON spec は `check` の issue）。開始へ入る矢印・終了から出る矢印、記号の端の `@0.5` 以外の位置もエラー。
- 矢印の辺は DSL が選ぶ（ゲートウェイの分岐は上下の頂点から、合流は遠いレーンの矢印が頂点へ）。記号の 1 つの辺に矢印が 2 本以上着いて重なると `check` が `swimlane-shared-end` の warn を出す。`'id:side'` で別の辺を書くか、列・行を変える。
- JSON spec / MCP の部品 `swimlane` でも同じ: `{type: 'swimlane', lanes, steps: [{id: 's', lane: 'cust', kind: 'start', title: '注文'}, …], flows}`（`cols` を書かない）。ChatGPT / Copilot のプラグインは、core を更新するまでは今の版のまま動く。例は `examples/swimlane-kind-explicit.ts`。

### 自動配置の図の共通の注意（`tree` / `mindmap` / `stateDiagram` / `causeTree` / `cloud` / `gantt` / `classDiagram` / `swimlane`（`cols: 'auto'`） / `bpmn` / `relationDiagram` / `pdpc` / `arrowDiagram`）

- 図の中の節（`id` を付けたもの）は、`connect()` の端点になり、`reveal` では図と一緒に出る。ただし spotlight は図ごと（図の `id`）で、節の `id` を指すと、そう書いて止まる。
- `check` の「自動の凡例」（`legend: 'auto'`）と、色だけに頼る強調の検査は、これらの図の `tone`・破線・点線を数えない（`causeTree` 系の `role`・AND の弧・戻り・断つ辺・中核の印は例外で、凡例に入る）。`new` / `changed` / `removed` や破線の遷移・メッセージを使うときは、自分で `legend()` を置く。
- 節の副題（`sub`）や «ステレオタイプ» の薄い文字は、`accent` / `new` の塗りの上でも 4.5:1 を保つよう、その塗りの上だけ通常の文字色になる。
- ラベルの白いチップは、自分の矢印以外の矢印や、状態・クラス・ノードに乗らないよう置き場所を探す。見つからないときは `check` / `build` が、どれとどれが重なるかを書いて止まる。

### 幅に収まらない自動配置の図（`dir: 'auto'` / `fold` / `maxWidth` / `width: 'fit'`）

自動配置の図が `diagram({width})`（既定 940）より広くなるとき、**`dir` を書かなかった図と `dir: 'auto'` の図だけ**、レイアウトが自分で収める。書いた `dir` と `maxNodeW` は変えない（収まらなければ、試した案とその幅・高さ、試さなかった案とその理由、直し方 1 つを書いて throw する）。最初に収まった案を採るので、もともと収まる図は変わらない。

| 部品 | 試す順 |
|---|---|
| `causeTree` | 向きは変えず、`maxNodeW` を 200 → 160 → 130 → 110、最後に層の行への折り返し（`fold`。上の「TOC の思考プロセス」）。`maxNodeW: 'auto'` は 260 → 100 を 10px 刻みで、幅と高さの両方に収まる最初の値 |
| `pdpc` / `relationDiagram` | `down`・`right` の両方を、`maxNodeW` の各幅で（down@200、right@200、down@160 …）。`fold` はしない |
| `stateDiagram` | `right`・`down` の両方を、`maxNodeW` の各幅で。ループ辺のための幅（`reserve`）も判定に含める |
| `classDiagram` | `down` ⇄ `right` だけ（狭める幅が無い） |
| `tree` | `down`・`right` の両方を、`maxNodeW` の各幅で。以前は throw していた図が `right` に回る |
| `mindmap` | `layout` は変えず、`maxNodeW` を省略したときだけ狭める。収まらなければ `layout: 'list'` などを勧めて止まる |

- `dir` を**省略**した図が変わると、`check` の `auto-fit-applied` が **warn**（`check --strict` が落ち、`build` の警告にも載る。`dir を up から right に変えた(1460→880px)` のように何が変わったかを書く）。`dir: 'auto'` と書くと **info**（変えてよいと宣言した図）。`accept: {'auto-fit-applied': '理由'}` でも外せる。
- `'auto'` のときは、収まる案の中で（交差, 折れ）が最良のものを選ぶ（高さが `canvas.height ?? maxDisplayHeight` を超える案は除く）。省略のときは最初に収まった案。
- `diagram({maxWidth: 1200})` は、その図だけ `doc-width` の閾値を上げる（案件全体は `.svg-diagram.json` の `maxWidth`。図の指定が勝つ。正の有限数でなければ throw。`canvas` の図と `slide` + `fill` の図は検査しない。デッキが描くスライドの図にも出さないが、同じファイルの `check` / `build` は出す）。**図の幅は広がらない**ので、広い図にするなら `width: 1200` も書く。
- **縦に長い図**（情報 `aspect-tall`、`--verbose`）: 文書の図で、高さが幅の 1.5 倍を超えると出る（本の版面は縦横比が 1.5〜1.6 ほど）。使っている部品に応じた直し方を添える（`causeTree` は `fold`、`row` / `group` の積み重ねは `row({cols})` で横に並べる、どれでもなければ図を分ける）。自動では変えない（図の見え方が黙って変わるため）。
- `diagram({width: 'fit'})` は、細い図（`concentric`、縦の `chevron`、`cycle`、`venn`、`funnel`）の幅を内容 + 左右の余白（4px の格子、下限 320px）に縮める。文字の大きさは変わらない。既定の 940 は変えない（文書での図の大きさが変わるので opt-in）。縮むのは flow-shape の帯だけで、box / banner / 表など全幅の帯を持つ図は 940 のまま。`canvas` / `fill` / `slide` とは併用できない（throw）。`layout-figure-narrow`（info）の直し方になる。例は `examples/width-fit.ts`。

### 折れの少ない配置（`straighten` / `returns` / 直線の矢印）と `edge-bends`

層状の自動配置の図（`stateDiagram` / `arrowDiagram` / `causeTree` 系 / `classDiagram` / `pert` / `dependencyNetwork` / `causalLoop`）は、矢印の折れ・交差を減らすために次をする。`tree` / `mindmap` / `bpmn` は変わらない。

- **座標の候補を 2 つ作る**: 従来の座標と、Brandes-Köpf 法で層を飛ぶ長い矢印の鎖を揃えた座標。**（交差, 折れ）が辞書式で厳密に良いときだけ**新しいほうを採る（従来が幅に収まらず新しいほうが収まるときも採る）。描けない AND の弧が増える、無関係な箱を矢印が通る、従来が収まる幅に収まらない候補は捨てる。だから図が悪くなることはない。連関図 `qc-relation` は折れが 64 → 36、交差が 4 → 2 になった。独立した複数の塊は、並びに依らず `gap` で詰めて並ぶ（新しい座標のとき）。
- **戻りの矢印が他の線を横切る箇所の見せ方（`hop: true`。`causeTree` / `relationDiagram` / `pdpc`。ADR 0028）**: 並びの探索で直らない交差（外周のレーンを走る戻りが図を横切る箇所など）は、`hop: true` を書くと、戻りの線が**層の流れに逆らう側へ小さな弧を描いて、他の線を飛び越す**（判定はレイアウトで一度だけ。経路の点は変えない）。付けない箇所: 戻り自身や相手の折れ・矢じり・`blocks` のバーの近く、別の交点が近い箇所、AND の弧の近く、帯や箱の外へ弧が出る箇所、弧の隣に平行な線がある箇所、破線・点線の戻り。`blocks` は対象外。`hop: 'all'` にすると、戻りでない矢印の「層を横切る区間」も、流れに沿って走る線を飛び越す（折れ・矢じり・AND の弧・別の交点が近い交差には弧が付かない。例は `examples/toc-hop-all.ts`）。既定は off（書かない図の SVG は変わらない）。例は `examples/toc-hop.ts`。
- `straighten: false`（`causeTree` / `relationDiagram` / `pdpc` / `stateDiagram` / `arrowDiagram` / `classDiagram` / `pert` / `dependencyNetwork` / `causalLoop`）は、従来の座標のままにする（過去の SVG を動かしたくないとき。既定は `true`。ほかの値は throw）。`returns` とは独立（`straighten: false` でも戻り辺の外周は変わる）。
- **高さの重なる箱への矢印は 1 本の直線にする**: 隣り合う層の 2 つの箱が高さ（`dir: 'right'` なら縦、`'down'` なら横）で重なるとき、端点を同じ高さにそろえて折れずに引く。条件は、箱の辺から 6px 内側、同じ辺のほかの矢印と間隔を保つ、（交差, 折れ）が増えない、ほかの矢印の線と 1 本に見えない。円（`shape: 'circle'`）・六角形（`obstacle` / `risk`）の端と AND の矢印は動かさない。満たせないときは従来どおり肘。
- 層を 2 つ以上飛ぶ戻りの矢印は `returns: 'outer'` で外周の専用レーンに回せる（`causeTree` / `relationDiagram` / `pdpc` / `stateDiagram`。既定は部品ごとに違う。上の「TOC の思考プロセス」）。層を 1 つだけ戻る矢印は、今までどおり同じ層の間で別の帯を通る。`stateDiagram` は遷移ごとに `route: 'outer'` も書ける（向きと層の数によらず外側を回る。前向きは上、戻りは下。上の「状態遷移図」）。矢印がもつれた状態遷移図には、`route` を書く遷移を `states-outer-hint`（warn）が勧める。
- `check` の `edge-bends`（info）が、折れの多い図を知らせる。条件は、1 本の矢印が 5 回以上折れる、または帯ごとの「折れの合計 ÷ 矢印の数」が 3 を超える（閾値は原則から固定で、図に合わせて動かさない）。数える対象は上の層状の帯と `bpmn`（`causalLoop` の `layout: 'ring'` は曲線なので数えない）。`connect()` の線・自己ループ・曲線は数えない。`check --verbose` で出て、`diagram({layoutCheck: 'strict'})` の図だけ warn になる。`accept: {'edge-bends': '理由'}` で許容できる。直し方は、層を飛ぶ矢印・戻る矢印を減らす（節の分け方・辺の向きを見直す）。SVG は変わらない。
- `check` の `edge-parallel`（info、ADR 0070 D2）は、`causeTree` の図で、別の矢印どうしの同じ向きの線がレーンの間隔（14px、`density: 'compact'` で 11px。canvas の図は文字の倍率を掛けた値で、`minText: 18` なら 18px）より近くで 4px を超えて並ぶ所の長さの合計が、レーンの間隔の 2 倍を超えると出る。端を共有する矢印どうしも数える。`pdpc`・`relationDiagram`・`whyWhyTree` と、`states`・`classes` などほかの図は対象外。`diagram({layoutCheck: 'strict'})` で warn、`accept: {'edge-parallel': '理由'}` で許容できる。SVG は変わらない。

### 同じ id を別の帯で使う（`scope`）

自己配置の帯は、中の項目に `id` を持てる。その id は図全体で 1 つなので、別々の帯が同じ id（`p0` など）を持つと `duplicate anchor id` で止まる。帯の opts に `scope` を書くと、項目が `scope.id` の名前で登録され、帯をまたいで同じ素の id を使える。

```ts
chevron([{label: '設計', id: 'p0'}, {label: '実装', id: 'p1'}], {scope: 'plan'})
gantt(rows, {today: '2026-04-01', scope: 'sched'})   // rows の中にも id: 'p0' がある
connect('plan.p0:right', 'sched.p0:left')
```

- `scope` を付けられるのは、`tree` / `mindmap` / `stateDiagram` / `causeTree`（`relationDiagram`・`pdpc` を含む）/ `cloud` / `gantt` / `classDiagram` / `bpmn` / `quadrant` / チャート（`causalLoop` / `pert` / `dependencyNetwork` を含む）/ `bars` / `image` / `swimlane` / `chevron` / `funnel` / `cycle` / `venn` / `concentric` / `emblem`。`group` と、トップレベルの `box` / `row` の `id` は対象外。帯自身の `id`（図全体の名前）も scope の対象外。scope の名前に空白と `:` `@` `#` `.` は使えない。
- 参照は**修飾名** `plan.p0`（常に通る）。素の `p0` は、その名前に決まるものが 1 つのときだけ通る。2 つ以上あると `ambiguous anchor id "p0": plan.p0, sched.p0 — write one of them` で止まり、未知の名前は `did you mean "plan.p0"?` の候補を添える。`connect()` / `reveal` / `until` / `diagram({spotlight: 'plan.p1'})` が修飾名を読む。scope なしの箱 `p0` と scope 付きの `plan.p0` が共存すると素の `p0` は曖昧になるので、片方を scope で書き分ける。
- `resolveAnchor(table, id, has)`（`lib/anchor-scope.ts`。純関数）が、完全一致 → 素の名前が 1 つ → 曖昧（error）→ なし（error）の 4 段で決める。
- ハンドル `.anchors.p0` は、scope 付きの帯では修飾名（`sched.p0:right`）を返すので、同じ素の id が複数あっても使える。型は、`.` を含む参照を形だけで通す（綴り間違いは実行時の候補つきエラーで捕まる。素の id が曖昧かどうかも実行時）。`@` を含む id は従来どおり型エラー。
- `reveal` の段階は項目ごとに記録され、同じ素の id を持つ別の帯と混ざらない（`connect` の `reveal` の自動導出は、参照した側の段階になる）。spotlight は、gantt の task と tree の node を直接は指せない（scope があっても変わらない。図全体の `id` で指す）。
- 複数の SVG を 1 つの HTML に貼るときの内部 id の衝突は、`build --id-prefix`（上の「使い方」）が別に防ぐ（プログラムから描くときは `idPrefix`、下の「HTML に埋め込む」）。

<a name="html-embedding"></a>

### HTML に埋め込む（`idPrefix` / `inline` / `appearance: 'auto'`）

SVG を 1 つの HTML ページ（または Artifact などのページ）に直接貼るときの 3 点。

- **`idPrefix`**: 図ごとに `svg-title`・矢じり・グラデーション・`clipPath` などの id が同じになるので、2 枚目以降の参照が 1 枚目の定義を指してしまう。`idPrefix: 'fig1-'` を付けると、図の id と参照（`url(#…)`・`href` / `xlink:href="#…"`・`aria-labelledby` / `aria-describedby`・`<use>`・`<style>` の `#id`）が `fig1-<id>` になり、図ごとに閉じる。`fig1` と `fig1-` は同じ。付けなければ出力は変わらない。`<metadata id="svg-diagram">` は書き換えない。
- **`inline: true`**: ルート `<svg>` の `width` / `height` を除き、`viewBox` だけにする。大きさは CSS（`svg { width: 100%; height: auto }` など）で決める。
- **`appearance: 'auto'`**: DSL の図や JSON spec に書くと、埋め込み先の `prefers-color-scheme` に追従する（下の「暗い背景と透明背景」）。ページ側の `data-theme` のような手動の切り替えには追従しない。`<style>` を受け付けない表示先には、`svg-diagram/spec/edge` の `lightSideOf(svg)` で、輪郭化した SVG から明るい側を取り出して渡せる。

```ts
import {renderSpec} from 'svg-diagram/render';
const r = await renderSpec(spec, {idPrefix: 'fig1-', inline: true});
if (r.ok) page += r.svg; // 次の図は {idPrefix: 'fig2-', inline: true}
```

`renderSpec`（`svg-diagram/render`・`svg-diagram/spec/selective/node`）、`renderSource`（`svg-diagram/render`）、`renderDiagram`（`svg-diagram`）、`renderInBrowser`（`svg-diagram/browser`）、Workers 向けの `renderSpecEdge`（`svg-diagram/spec/edge`。字の輪郭の `<use href>` の id も図ごとに分かれる。`spec/selective/edge` は、まだ取らない）が同じ 2 つのオプションを取る（ブラウザ版の `svg-diagram/spec/selective` の `renderSpec` は取らない）。`idPrefix` は英数字・`_`・`-` だけで、`idPrefix: 'auto'` は CLI の `--id-prefix auto` と同じ内容ハッシュ（`sd<8 桁>`）。不正な名前は描く前に `{ok: false}` の issue（`renderSpec`）か例外（`renderDiagram`）で返る。既知の限界: `appearance: 'auto'` の暗い配色の規則は `svg[data-appearance="auto"]` で選ぶので、同じページの `auto` の図すべてに掛かる（同じ色でトーンの上書きが違う図どうしは、暗い側で互いの色を変えうる）。CLI は `svg-diagram build <source>... --id-prefix <p|auto> --inline`。PPTX の出力は変わらない。

### コンサル系のチャート（`waterfall` / `radar` / `heatmap` / `lines` / `stackedBars` / `mekko` / `treemap` / `sankey` / `tornado` / `bubble` / `butterfly` / `combo` / `harvey`）

データを渡すと、軸・目盛り・配置・ラベルの避け方を計算して描く。座標は書かない。どれも次を満たす。

- **数字は必ず読める**: 値のラベルを出す。入らないセル・部分は描かずに `<desc>`（`diagram({title})` のある doc 媒体）に値を残す（`treemap({strict: true})` はエラー）。
- **色だけに頼らない**: 増減は符号（`+` / `-`）と棒の向き、系列は線の種類と印の形、濃淡は数字と凡例。
- **`id`**: 図に付けた `id` は図全体の `connect()` / `spotlight` の端点。要素の `id`（`waterfall` の段、`tornado` の行、`sankey` のノード、`treemap` の節、`radar` の系列、`stackedBars` / `mekko` の列）も端点になり、`spotlight` はその要素だけを残して他を薄くする（`treemap` の枠は残す）。`reveal` / `until` は図ごと。
- **`labelRole`**（`'note'`｜`'banner'`｜`'stat'`）で文字の大きさを選べる。暗い背景（`appearance: 'dark'`）でも使える。
- 色は既存のパレット。濃淡は強調色の 3〜6 段階（`pyramid` と同じ考え方）で、白い文字は濃い段にだけ載る（コントラストは `check` が見る）。

| 図 | 書き方 | 例 |
|---|---|---|
| ウォーターフォール図 | `waterfall(steps, {unit, dir: 'v'｜'h'})` | `examples/chart-waterfall.ts` |
| レーダーチャート | `radar(axes, series, {max, values})` | `examples/chart-radar.ts` |
| ヒートマップ / コホート表 | `heatmap(rows, cols, values, {unit, corner})` | `examples/chart-heatmap.ts` |
| 戦略キャンバス | `strategyCanvas(factors, series)` | `examples/chart-lines.ts` |
| バーンダウン / バーンアップ | `burndown({total, days, actual})` / `burnup({scope, days, done})` | `examples/chart-burndown.ts` |
| 折れ線（S カーブ・リテンション・カノモデル） | `lines(series, {x, y, target, annotate})` | |
| 積み上げ棒 / 100% 積み上げ | `stackedBars(columns, {percent})` | `examples/chart-stacked.ts` |
| マリメッコ図 | `mekko(columns)` | `examples/chart-mekko.ts` |
| ツリーマップ | `treemap(tree)` | `examples/chart-treemap.ts` |
| サンキー図 | `sankey(nodes, links)` | `examples/chart-sankey.ts` |
| フォレストプロット | `forest(rows, {valueHeader, favours})` | `examples/forest.ts`、デッキは `examples/forest-deck.json` |
| トルネード図 | `tornado(items, {base})` | `examples/chart-tornado.ts` |
| 回帰つき散布図 / 残差プロット（seaborn の `regplot` / `lmplot` / `residplot`） | `regplot({x, y, group?}, {order, stats})` / `residplot({x, y})` | `examples/chart-reg.ts` |
| パネル分割（seaborn の `FacetGrid` / `col=`） | `...facet({東京: a, 大阪: b}, (名前, 値, _i, axes) => histplot(値, {...axes}), {cols: 3})` | `examples/facet.ts` |
| 2次元の密度（等高線） | `kde2d({x, y})` | `examples/chart-kde2d.ts` |
| クラスタ付きヒートマップ（seaborn の `clustermap`） | `clustermap(行名, 列名, 値の表, {scale, unit})` | `examples/chart-clustermap.ts` |
| 2次元ヒストグラム / ジョイントプロット / 散布図行列（seaborn の `histplot(x, y)` / `jointplot` / `pairplot`） | `hist2d({x, y})` / `jointplot({x, y, group?})` / `pairplot({変数: [..], ...}, {groups, corner})` | `examples/chart-multi.ts` |
| ヒストグラム / KDE / ECDF / ラグ（seaborn の `displot`） | `histplot` / `kdeplot` / `ecdfplot` / `rugplot(values｜groups, {label, stat, binWidth})`、重ねるなら `displot(values, {kind: ['hist', 'kde', 'rug']})` | `examples/chart-dist.ts` |
| 箱ひげ図 / バイオリン / ストリップ / スウォーム / ポイント / 誤差つき棒（seaborn の `catplot`） | `boxplot` / `violinplot` / `stripplot` / `swarmplot` / `pointplot` / `barplot(groups, {label, dir, hues})`、重ねるなら `catplot(groups, {kind: ['violin', 'strip']})` | `examples/chart-cat.ts` |
| バブルチャート | `bubble(points, {x, y, sizeTitle, sizeUnit})` | `examples/chart-bubble.ts` |
| バタフライチャート | `butterfly(rows, {leftLabel, rightLabel, unit})` | `examples/chart-butterfly.ts` |
| 複合グラフ（縦棒・折れ線・面） | `combo(categories, series, {y, y2})` | `examples/chart-combo.ts` |
| ハーベイボール | `harvey(rows, cols, values, {levels, highlight})` | `examples/chart-harvey.ts` |
| 比較表（○△× と理由） | `compare(rows, cols, cells, {corner, transpose})` | `examples/chart-compare.ts` |

```ts
waterfall([{label: '前期', value: 1000}, {label: '価格', value: 220}, {label: '数量', value: -130}, {label: '小計', kind: 'subtotal'}, {label: '今期', kind: 'total'}], {unit: '百万円'})
radar(['品質', '価格', '納期'], [{label: '自社', values: [4, 3, 5]}, {label: 'A 社', values: [5, 2, 3]}], {max: 5, values: true})
heatmap(['4月登録', '5月登録'], ['0か月', '1か月', '2か月'], [[100, 62, 48], [100, 66, null]], {unit: '%', corner: '登録月 ＼ 経過月'})
lines([{label: '自社', values: [3, 4, 5]}, {label: '競合', values: [5, 3, 2]}], {x: {categories: ['価格', '品質', '速さ']}, y: {min: 0, max: 5}})
mekko([{label: '北米', parts: [{label: 'A 社', value: 520}, {label: 'B 社', value: 310}]}, {label: '欧州', parts: [{label: 'A 社', value: 240}, {label: 'B 社', value: 280}]}], {unit: '億円'})
treemap([{label: 'クラウド', children: [{label: 'ストレージ', value: 420}, {label: '計算基盤', value: 310}]}, {label: 'その他', value: 40}], {unit: '億円'})
sankey(['広告', '訪問', '購入', '離脱'], [{from: '広告', to: '訪問', value: 100}, {from: '訪問', to: '購入', value: 15}, {from: '訪問', to: '離脱', value: 85}], {unit: '人'})
tornado([{label: '販売単価', low: 640, high: 1360}, {label: '為替', low: 880, high: 1130}], {base: 1000, unit: '百万円'})
histplot([62, 65, 70, 71, 72, 74, 80], {label: '体重（kg）', stat: 'probability'})
displot({男性: [62, 70, 74, 80], 女性: [48, 55, 58, 66]}, {kind: ['hist', 'kde', 'rug']})
boxplot({東京: [52, 58, 61, 63, 96], 大阪: [41, 47, 50, 55, 71]}, {label: '売上（百万円）', counts: true, values: 'median'})
catplot([{label: '第1四半期', hues: [{name: '新規', values: [32, 35, 41]}, {name: '既存', values: [51, 56, 66]}]}], {kind: ['violin', 'swarm']})
bubble([{label: 'A 事業', x: 1.8, y: 6, size: 520}, {label: 'B 事業', x: 0.7, y: 18, size: 240}], {x: {title: '相対シェア', line: 1}, y: {title: '成長率', unit: '%', line: 10}, sizeTitle: '売上', sizeUnit: '億円'})
butterfly([{label: '品質', left: 82, right: 74}, {label: '価格', left: 58, right: 88}], {leftLabel: '自社', rightLabel: '競合', unit: '点'})
combo(['2024', '2025'], [{label: '売上', type: 'bar', values: [1180, 1330]}, {label: '営業利益率', type: 'line', values: [11, 13]}], {y: {unit: '億円'}, y2: {unit: '%'}})
lines([{label: '国内', values: [60, 90]}, {label: '海外', values: [40, 60]}],
  {x: {categories: ['2024', '2025']}, stack: 'percent'})
combo(['2024', '2025'], [
  {label: '国内売上', type: 'area', values: [60, 90]},
  {label: '海外売上', type: 'area', values: [40, 60]},
  {label: '注文件数', type: 'bar', axis: 'right', values: [1100, 1300]},
], {stackAreas: true, y: {unit: '万円'}, y2: {unit: '件'}})
harvey(['価格', '品質'], ['A 社', 'B 社'], [[4, 2], [1, 3]], {highlight: ['A 社']})
// 行を connect() / spotlight の対象にするなら、行を {label, id} で書く: harvey([{label: '価格', id: 'price'}, '品質'], ...)
```

- **`waterfall`**: 最初の段は開始（`value` が水準）、ほかは増減（`value` が差）。`kind: 'subtotal'｜'total'` は 0 から立つ棒で（先頭には置けない）、`value` を書かなければ累計、書けば累計と合わなければ止まる。水準が 0 をまたいでも、負の合計でも描ける（0 の線が太い）。`dir: 'h'` は横向き（段の名前が長いとき）。棒の色は開始・合計が濃い色、小計が灰色、増加がアクセント、減少が赤（`tone` で変える）。
- **軸をそろえる（`domain` と `chart-axis-mismatch`）**: `waterfall` / `stackedBars`（積み上げ。`percent` と `mekko` は値の軸が無い）/ `tornado` は、値の軸を**自分のデータに合わせて**決める。同じ単位の 2 つを並べると、5.76 と 9.5 の棒がほぼ同じ長さに見える（それぞれ 0〜6、0〜10 の軸だから）。両方に `domain: [0, 10]` を書くと、軸の端が同じになり（目盛りの刻みにそろえて広がる）、同じ値は同じ長さになる。データが `domain` からはみ出すと止まる。`bars` は今まで通り `max` をそろえる。検査 `chart-axis-mismatch`（警告）は、**比べて読む並び**の 2 つのチャート（同じ `row` の別々の `group` の中で、値の軸が縦のもの。または間に別のチャートを挟まず縦に続く、値の軸が横のもの）が、同じ `unit` で軸が違うときに出る。`unit` が無いチャート、向きが違うものどうしは対象外。意図して別の量を別の軸で描くなら `axisGroup: false` か `accept`。注意: 軸の端が同じでも、プロットの幅・高さが違えば長さは揃わない。**横向きのチャート**（`bars` の `dir: 'h'`、`waterfall` の `dir: 'h'`、`tornado`）は、ラベルの列の幅が図ごとに違うので、`plotInset: [左, 右]`（プロット領域が、チャートの左端から何 px で始まり、右端の何 px 手前で終わるか）を同じにすると、同じ値が同じ長さになる。ラベルが入りきらない値を書くと、必要な最小値を挙げて止まるので、並べるチャートのうち最大の値に揃える。縦向きのチャートは `height` を揃える。
- **`radar`**: 軸の値は同じ目盛り（`max`、既定は切りのよい数）。`values: true` で頂点に値を書く。ほかの系列と同じ場所で入らない値は描かず、`<desc>` に残る。系列の見分けは、実線・破線・点線・一点鎖線と、○ □ ◇ △ の印（凡例に同じものが出る）。目盛りの値は、系列の線と印に重ならない軸の横に書く（輪が文字より狭いときは 1 つおき、場所のない輪には書かない）。
- **`heatmap`**: `null` は空欄（点線の枠にダッシュ）。濃さの境目は、`min` / `max` を省くと切りのよい数になり（段数は `levels` が上限）、凡例に範囲が出る。`rowHeader: false` で行の名前を太字にしない。長い行の名前は折り返し、行が高くなる。
- **`lines`**: `plane` を返すので、`labelRole`・`id`・`reveal` はそのまま効く。`x: {categories}` なら系列は値の配列（`null` は途切れ）、数値軸なら `[x, y]` の配列。系列名は線の右端に書き、同じ高さで終わる名前は縦にずらす。早く終わる系列の名前は、近くに空きがなければ右端へ点線でつなぐ。`ideal: true` は破線の計画線（名前は線の途中に付く）、`target: {at, label}` は目標の横線、`annotate: [{at: [x, y]｜{series, index}, label}]` は注目点の輪と名前。カノモデルは `[x, y]` の点と `smooth: true`。系列は 6 つまで（印は ● ■ ◆ ▲ ○ ✕）。`stack: true` で X 座標ごとに入力順の累計を描く（`x: {categories}` のときだけ。`null` は 0 として下に積む）。`stack: 'percent'` で非負の値を 0〜100% に正規化し、合計が 0 の座標は 0% として描く。計画線・目標線の値は表示軸の単位で渡す。
- **`mekko` / `stackedBars`**: 部分の名前は、列の最初の登場順に下から積む。7 つ以上の部分は止まる（「その他」にまとめる）。`stackedBars` の列は数字が入る幅まで広がる（区画の幅まで）。それでも数字が入らない部分は描かず `<desc>` に残る。`mekko` の列は最大 12、`stackedBars` は 20。
- **`treemap`**: 葉は `{label, value}`、グループは `children`（4 階層まで。グループの値は子の合計で、書くなら一致が必要）。葉の `tone: 'accent'｜'danger'` は塗りつぶし。グループの名前が入らないときも `<desc>` に残る。グループの枠と見出しの帯が子の場所を取る分は重みを補正するので、葉の面積はグループの中でも外でも値に比例する。`percent: true` で全体に対する割合を添える。
- **`sankey`**: ノードは文字列か `{id, label?, tone?}`（どのリンクにも出てこないノードはエラー）。層は最長経路で決まり（循環は止まる）、出ていかないノードは最後の層に寄る（`align: 'left'` で寄せない）。ノードの並びは交差が少なくなるように入れ替える。ノードの高さが値に比例するので、名前が収まらないほど低いノードでも、名前の高さ分の場所は空ける。リボンには、両端のどちらの名前にも載っていない値（分岐・合流の途中）だけ数字が入る。`values: false` で、ノードの名前とリボンの数字から値を外す（流れの形だけを見せたいとき。名前だけで折り返し・右の余白を決め、高さと太さ、代替テキスト（alt）の値はそのまま。リボンの数字は `linkLabels` が `true` でも出ない。値は図に題名があるとき `<desc>` に入り、題名がなければ警告 `bars-values-hidden`）。`tone: 'danger'` のリボンは赤の破線で縁取る。
- **`tornado`**: `low` / `high` は「その入力が低い / 高いときの結果」（結果が低いとは限らない）。結果が基準と同じならその棒は描かず数字だけ書く。両方が基準の同じ側に出るときは、棒を 2 段に分ける。
- **`forest`**（ADR 0084）: 行は `{label, estimate, low, high, weight?, id?}`、見出しの行は `{heading}`、統合の行は `{…, summary: true}`（ひし形。`weight` は持たない）。比は対数目盛・基準 1 が既定で、差は `scale: 'linear'`（基準は 0）。`weight` で四角の面積が決まり、`decimals` は右の数値の列の桁。`domain` の外に出る区間は端で切って矢じり（統合はひし形を平らに切る）、点推定が外ならエラー。区間がすべて基準の片側でも、基準の線の向こうに 1 目盛の余白を取る。spec の部品は `type: 'forest'`（`rows` に同じ形の行）。点推定と基準の線が要るときは `rangeBars` でなくこちら。
- **`regplot` / `residplot`**: `{x: [..], y: [..], group?: [..]}`（生の値）。最小二乗の直線（`order: 2｜3` で多項式の曲線）と、平均の 95% 信頼帯（解析解。t 分布）を描き（`lowess: true` は多項式の代わりに LOWESS = 局所回帰の曲線。外れ値に強い反復つきで、`frac`（各点の当てはめに使う点の割合、既定 2/3）が小さいほど細かく追う。帯・式・R² はない（`stats` と併用すると止まる）。`order` とも併用できない）、`band: false` で帯なし、`stats: true` で凡例に式（直線のとき）と R²。グループごとに別の回帰（印・線の種類・色が違う）。x の異なる値が `order + 1` 個、点が `order + 2` 個ないと止まる。`residplot` は同じ当てはめからの残差と、破線の 0 の線（曲がりが残っていれば形に出る）。`lowess: true` は残差の LOWESS 曲線を重ね、直線が取りこぼした形を見せる。
- **`facet(data, make, {cols, share})`**: `data` のキーごとに 1 枚、`make(キー, 値, 番号, axes)` が返す図を枠つき（キーが見出し）で並べる（`cols` 列ずつ、最後の行も同じ列幅）。**軸は既定で全パネル共通**（seaborn の sharex / sharey）: 一度ふつうに描いて各パネルの軸を調べ、全体の範囲を `axes`（`{xRange, yRange}`）として渡して描き直すので、`make` は `axes` をそのまま図の opts に展開する（`histplot(値, {...axes})`）。`share: 'x'｜'y'｜'xy'｜'none'`。共有できるのは `histplot` / `kdeplot` / `ecdfplot` / `displot` / `regplot` / `residplot` のパネル（ほかの図は何もされず、そういうパネルしかないのに `share` を明示すると止まる）。`...facet()` で `.add()` に展開する。
- **`kde2d`**: 2 変数のガウス KDE（各軸 Scott の帯域幅）を、最大密度の 10・30・50・70・90% の 5 段の塗りと等高線（marching squares）で。点を小さく重ねる（400 点まで）。
- **`clustermap`**: 行×列の数の表（40×40 まで）。行と列を平均連結法（ユークリッド距離）で並べ替え、樹形図を上と左に付ける（`rows: false` / `cols: false` でその向きは並べ替えない）。`scale: 'row'｜'col'` は行（列）ごとに 0〜1 にしてからクラスタリングと濃淡を決める（セルの数字は元の値）。`values: false` で数字を省く。木は決まった順で作るので、同じ表は同じ並びになる。
- **`hist2d` / `jointplot` / `pairplot`**: 列ごとの**生の値**を渡す（`{x: [..], y: [..]}`、`pairplot` は `{身長: [..], 体重: [..]}` で 2〜6 変数）。`hist2d` は切りのよい幅の升に点を数え、度数を升に書いて濃淡にする（入らない度数は書かず、凡例の 5 段階に最大値と 0）。`jointplot` は散布図と、上・右に各変数のヒストグラム。`pairplot` は全組の散布図と、対角線にその変数のヒストグラム（`corner: true` は対角線の下だけ）。目盛りは下と左（1 行目だけ右）に 1 回ずつ。`group`（`pairplot` は `groups`）は行ごとのラベルで、4 グループまで。印の形（● ◆ ■ ▲）と、ヒストグラムの輪郭の線の種類（実線・破線…）で見分け、凡例が付く。`bins` は階級数の目安、`xLabel` / `yLabel` は軸名。乱数は使わない。
- **`histplot` ほか（seaborn の distribution plots）**: **生の値**（数の配列、または `{男性: [..], 女性: [..]}` で 4 グループまで）を渡す。`kind` は関数名で決まる 1 層か、描く順の配列（`['hist', 'kde', 'rug']`。`ecdf` は別の軸なので `hist` / `kde` とは重ねられず、`rug` とだけ）。`hist` の階級幅は切りのよい数（`bins` で個数の目安、`binWidth` で幅。グループは階級を共有する）で、`stat` は `count`（既定）／`density`／`probability`／`percent`。`element: 'step'` は棒を輪郭の 1 本線にする（グループが重なるとき見やすい）。`kde` は Scott の帯域幅のガウス KDE（`bw` はその倍率）で、データの両端から帯域幅 2 つ分まで伸ばし、`hist` と重ねると `stat` に合わせて高さが揃う（`kde` だけなら密度）。`ecdf` の `stat` は `probability`（累積割合、既定）／`count`／`percent`。グループは色と線の種類（実線・破線・点線・一点鎖線）の両方で見分け、凡例が付く。乱数は使わない。`id` はグループの端点。
- **`boxplot` ほか（seaborn の categorical plots）**: 集計済みの数字ではなく**生の値**を渡す（`{東京: [..], 大阪: [..]}`、または `[{label, values, id?}]`）。四分位・カーネル密度・信頼区間・ビースウォームは `lib/stats.ts` が計算し、乱数を使わないので同じ値は同じ図になる。`kind` は 1 層（`boxplot` などの関数名で決まる）か、描く順の配列（`['box', 'strip']` は箱の上に点）。`box` はひげが 1.5 IQR 以内の最も遠い値までで、外れ値は○（`strip` / `swarm` を重ねると点が示すので省く）。`violin` は Scott の帯域幅のガウス KDE を、データの範囲で切って（seaborn の `cut=0`）左右対称に描き、中に四分位の太線と中央値の点。`scale: 'area'`（既定。面積が揃う）／`'width'`（どれも幅いっぱい）。`strip` は決まった順の揺らし、`swarm` は点が重ならない配置（入らなければ、幅・高さを上げるか `stripplot` に、と止まる）。`point` は平均と誤差の棒を、hue ごとの線（実線・破線・点線）でつなぐ。`bar` は 0 から平均まで。誤差は `error: 'ci'`（既定。t 分布の 95% 信頼区間）／`'sd'`／`'se'`／`'range'`／`'none'`。`hues: [{name, values}]`（`label` と `values` の代わり）で第二のカテゴリを横に並べる（4 つまで。凡例つき、濃淡と ● ◆ ■ ▲ で見分ける）。`dir: 'h'` は横向き、`values: 'median'｜'mean'` は各グループの値を添える（`bar` は平均が既定）、`counts: true` は `n = …`。`id` はグループの端点。
- **`bubble`**: 面積が値に比例（半径は √値）。`size` は 0 より大きい。軸は点と `x.line` / `y.line` に合わせて自動で、端の円がはみ出すときは目盛りを足して広げる（`x.min` / `x.max` を書いた軸は広げず、はみ出すなら止まる）。名前は円に収まれば中、だめなら右・左・上・下・斜めの順で、他の円・名前・軸の数字に重ならない場所へ（どこにも置けなければ止まる。点を減らすか、`width` / `height` を上げる）。重なる円は大きい方を先に描く。`tone` は円の色（`accent`｜`danger`｜`muted`｜`text`）。
- **`butterfly`**: 左右の棒は同じ目盛り（長い方が半分の幅）。値は棒の外側に書き、0 は棒なしで数字だけ。群の名前は色見本つきで上に出る。行は 20 まで。
- **`combo`**: 縦棒・折れ線・面は各 3 系列まで（折れ線は実線・破線と ● ■ ◆）。棒と面は既定で左軸、左軸に棒があるときの折れ線は既定で右軸で、各系列の `axis` で変えられる。棒と面は薄い塗りで、折れ線とその数字が上を通れる。`stackAreas: true` で面を軸ごとに入力順に積む（値は 0 以上。下の面の `null` は 0 として積む）。右軸の目盛りは左軸の罫線に合わせた間隔にし、合わなければ罫線なしで右軸だけ書く。`null` は棒なし・線と面の途切れ。入らない値は描かず `<desc>` に残る（`values: false` で数字を全部消す）。
- **`combo` の積み上げ**: `stack: true` で棒の系列を軸ごとに 1 本に積み、合計を上に書く（棒は 2 系列以上、値は 0 以上。左右の軸に棒があれば 2 本並ぶ）。各区画の数字は区画に収まり、折れ線に重ならないものだけ書く（残りは `<desc>`）。
- **`harvey`**: 値は 0〜4 の整数（0 = 空、4 = 全塗り）。色ではなく扇の形で示すので、白黒でも読める。`levels` で 5 段階の呼び名を変える（既定 なし / 一部 / 半分 / ほぼ / 十分）。表の中の `—` は未評価。<desc> に「行: 列 呼び名」の形で全部残る。
- 全部の検査（重なり・はみ出し・コントラスト）は `check` で、描画後の確認は `svg-diagram preview`。入らないラベル・列は、エラーに直し方（幅・高さ・省略）が書いてある。
- 計算だけ取り出したいときは、`lib/charts-treemap.ts`（`squarify`）、`lib/charts-sankey.ts`（`layersOf`）、`lib/charts-heatmap.ts`（`heatLevel`）、`lib/charts-base.ts`（`niceScale`）が純粋な関数。
- **`plane` の追加**: 点の `shape` は `dot` / `ring` / `cross`（4px の格子に載る）のほか、頂点にぴったり載る `disc` / `hole` / `square` / `diamond` / `triangle`。`endLabels: true` は `labelAt: 'right'` の点の名前を図の右端に集めて縦にずらす。`labelLeader: true` の点は、空いた側がないとき名前を右端へ移して点線でつなぐ。`labels` の `offset: [dx, dy]` で位置をずらせる。

### 意味付きネットワーク（`pert` / `causalLoop` / `dependencyNetwork`）

ノードとリンクに業務上の意味を持たせたネットワークを、既存の階層型レイアウトで自動配置する。`direction: 'LR' | 'TB'`（既定 LR）、`width` / `height`、`labelRole`、図とノードの `id`、dark theme はチャートと共通。`height` を内容より大きく指定すると、図は縦中央に置かれる（介入点の帯と凡例の間。上詰めに戻す指定は無い）。

```ts
pert([{id: 'design', label: '設計', duration: 4}, {id: 'build', label: '実装', duration: 6, predecessors: ['design']}], {unit: '日'})
causalLoop([{id: 'quality', label: '品質'}, {id: 'orders', label: '受注'}], [{from: 'quality', to: 'orders', polarity: '+'}, {from: 'orders', to: 'quality', polarity: '-', delay: true}])
dependencyNetwork([{id: 'web', label: 'Web', kind: 'app'}, {id: 'api', label: 'API', kind: 'service'}], [{from: 'web', to: 'api', type: 'uses', weight: 3}], {nodeKinds: {app: 'アプリ', service: 'サービス'}, edgeTypes: {uses: '利用'}})
```

- `pert`: activity-on-node の PERT（作業を矢印で描く activity-on-arrow は `arrowDiagram`）。ES / EF / LS / LF / slack を計算し、slack 0 のノードとリンクを強調する。未知の先行タスクと循環はエラー。`compact: true` は小さい箱。純粋関数 `analyzeCriticalPath(tasks)` も公開。
- `causalLoop`: `polarity` は `'+' | '-' | 'same' | 'opposite'`。`delay: true` は `||`。単純ループの負リンクが偶数なら Reinforcing (`R1`)、奇数なら Balancing (`B1`)。番号は R / B それぞれで 1 から振る。純粋関数 `analyzeCausalLoops(nodeIds, links)` も公開。`interventions: [{id, label, to, polarity, delay?}]`（ループの外の介入点。`to` は node id か配列、`polarity` は必須）は、ループの**外側の帯**に描かれる: LR は上、TB は左、`layout: 'ring'` は円の上下（対象が上半分なら上、下半分なら下。上下に分かれる対象を 1 つの介入点に書くと矢印が円を横切るので、箱を貫けば止まる）。箱も矢印も破線で、`+` / `-` と遅延 `||` は矢印に付く。帯の中は対象の中心の順に並び、16px 以上離れる。置けないときは帯を 8px ずつ最大 3 回厚くしてやり直し、それでも駄目なら、どの介入点のどの矢印が何に当たるかを書いて止まる（ラベルを短くする、`to` を減らす、リンクかノードを減らす）。介入点の `id` は `connect()` / `spotlight` の対象になる。alt には `Interventions: …` が入る。R / B の分類とループ名は変わらない。`height` は最小値で、介入点があると図は帯の分だけ高くなる（TB は箱の列の分）。例は `examples/semnet-causal-intervene.ts`。`layout: 'ring'` は、**閉路がちょうど 1 つの図**（全ノードが長さ 2〜8 のそのループの上にあり、ループの辺以外に辺がない。自己ループは可）を楕円の円周に時計回り（先頭が上）に置き、辺を弧で結ぶ。ループ名は中央。満たさない図（8 の字・弦・ループ外のノード・9 ノード以上）と `direction` との併用は、`causalLoop({layout: 'ring'}): the graph must be one loop (...)` で止まる。ループの外のノードは介入点（`interventions`）に回す（介入点つきの輪は、外側の上下の帯に置く）。`height` が足りないと必要な高さを書いて止まる。既定は `'layered'`（今のまま）。例は `examples/semnet-causal-ring.ts`。
- `dependencyNetwork`: ノードの `kind` は色と枠、リンクの `type` は線種、`weight` は線幅と数値に対応する。使用した kind / type の凡例を自動で描き、表示名を `nodeKinds` / `edgeTypes` で指定できる。`blocks` は danger、`relates` は矢じりなし。
- 例は `examples/semnet-pert*.ts`、`examples/semnet-causal*.ts`、`examples/semnet-deps*.ts`。

### 時間軸と期限（`timeline`）

```ts
timeline({
  from: '2026', to: '2029',
  now: {at: '2026-10', label: '今'},
  deadline: {at: '2028-03-31', label: 'サポート終了'},
  marks: [{at: '2027-04', label: '予算申請'}, {at: '2027-10', label: '移行開始の期限', tone: 'accent'}],
})
```

- 日付は `'YYYY'` / `'YYYY-MM'` / `'YYYY-MM-DD'`（年・月だけなら、その初日）。`now` は書くなら日付を明示する（ビルドは時計を読まないので、同じソースは同じ SVG になる）。`from` < `to`、`now` / `deadline` / `marks` が軸の外にある、実在しない日付、`deadline.label` が空、`now` `deadline` `marks` が 1 つも無い、は throw。
- **`now` と `deadline` は省ける**。省いた側の旗・帯・残りの文言は出ない（両方そろったときだけ、今日から期限までの帯と「あと …」が出る）。`from` / `to` も省ける: 省いた端は、`now` / `deadline` / `marks` の最初（最後）の日付から、間隔の 8%（3 日以上）だけ外に取る。期限のない予定の並びは `timeline({marks: [{at: '2026-12-01', label: '試作'}, …]})` だけで描ける（例は `examples/timeline-marks-only.ts`）。日付を持たない「明日・来週・1 か月後」のような相対の点は日付の形では書けない。数値の形（下）で `unit: '日'`、`events: [{at: 1, label: …}, {at: 7, …}, {at: 30, …}]` のように今日からの日数で置く（値が `7日` と添わる）。
- 今日から期限までは太い帯（期限が先なら accent、過ぎていれば danger）で、下の括弧に残りを書く。既定の文言は暦の月で数える（`あと 1 年 5 か月` / `あと 5 か月` / 1 か月未満は `あと 19 日` / 過ぎていれば `期限を 2 か月 過ぎた`）。`remaining: '残り 1.5 年'` で文言を替え、`remaining: false` で文言と括弧を消す（帯は残る）。
- `deadline: {…, line: 'full'}` は、期限の縦線を図の高さいっぱいに引く（danger 色。どの文字もこの線にかからないよう旗の位置を選び、かかるなら verify が止める。期限の旗は線の右に置く）。`span: 'fill'` は、今日から期限までを、軸の上下 12px ずつの淡い面（accent のとき `soft`、期限を過ぎていれば `border` 色）で塗る（既定の `'bar'` は軸上の太線）。目盛りの文字は面にかからないよう 4px 下げる。例は `examples/timeline-line-fill.ts`。
- 旗（今日・期限・`marks`）は、日付が近いと段を変えて階段にする（左の旗が高い）。旗は茎の位置から右へ置き、収まらなければ中央・左へ。最大 5 段で、それでも文字が重なるなら throw（マークを減らす・短くする・幅を広げる）。検査（verify）は、文字どうしの重なりと図からのはみ出しも止める。
- 目盛りは範囲に応じて 1 / 3 / 6 / 12 か月…刻み（約 8 本まで）。軸が 2 か月未満なら、日単位の目盛り（`12/7` の形）を、1 日ごと・2 日ごと・月曜ごと・隔週の月曜ごと（各 16 本まで）の順に、ラベルが重ならない最も細かいものを図の幅で選ぶ（どれも収まらなければ月目盛り）。年をまたぐときは、新しい年の最初の目盛りに年が付く（`2027/1/4`）。`remaining` / `span` は `now` と `deadline` の両方があるときだけ書ける（片方だけなら throw）。文字は 14px 固定。`id` は `connect()` の端点と spotlight の対象になり、`reveal` は図全体に付く。例は `examples/timeline.ts`（ふつう）と `examples/timeline-crowded.ts`（日付が近い旗）。

### 数値の時間軸（`timeline({unit})`）

日付ではなく ms・秒・ステップ数の軸には、`from` / `to` を**数**で書き、`unit` を付ける（`unit` があるとこの形になる。日付の形とは混ぜない）。

```ts
timeline({
  unit: 'ms', from: 0, to: 700,
  lanes: ['UI', '通信'],
  events: [{at: 44, label: '再初期化', lane: 'UI', tone: 'danger'}, {at: 120, label: '要求', lane: '通信', tone: 'accent'}],
  spans: [{from: 44, to: 388, dim: true, lane: 'UI'}, {from: 120, to: 560, label: '応答待ち', lane: '通信'}],
})
```

- 目盛りと値には `unit` が付く（`0ms`、`44ms`）。目盛りは 1・2・5 × 10^n の刻みで 8 本まで（`step` で固定）。
- `lanes` は上から下の行で、名前が左に出る（省くと名前のない 1 行）。JSON の spec では名前は 30 字まで。長い名前は、左の列（図の幅の 28% まで）の中で折り返し、残りは軸に使う。`events` / `spans` の `lane` で行を選ぶ（省くと先頭の行）。
- `events` は点と、名前・値の旗。近いと段を変えて階段にする（それでも収まらなければ、行を分けるか短くするよう言って止まる）。
- `spans` は既定が棒（`label` は棒に収まれば中、収まらなければ横）。`dim: true` は寸法線（両端に目盛り）で、`label` を省くと長さ（`344ms`）を上に書く。重なる区間は行を分ける。
- 範囲外の値・`from >= to`・知らない `lane` は throw。例は `examples/timeline-ms.ts`。

### 順序だけの出来事（`steps`）

```ts
const s = steps([{title: '1回目', body: '原因は不明'}, {title: '4回目', tag: '気づく'}, {title: '5回目', icon: 'shield'}], {numbered: true, highlight: 3, id: 's'});
```

`numbered: true` で各タイトルに番号バッジ、`highlight: n` で n 番目だけを強調（`highlightTone` は既定 `'danger'`、`'accent'` も可）。矢印は既定で付く（`arrows: false` で外す）。項目は `{title, body?, icon?, tag?, tagTone?, tone?}`（`icon` は `box({icon})` と同じ）。返るのは `row()` なので、`s.col(2).left` のように端点にできる。例は `examples/steps.ts`。

**アイコンの置き方（`iconPosition`）**: 既定の `'auto'` は、アイコンを箱の左に置くと文字が 1 行 1〜2 字に折れる（`text-narrow-wrap` が出る）行だけ、その行のアイコンをすべて題の上の中央に置く（5〜6 項目を幅 940 に並べたときなど。行のすべての項目にアイコンがあるときだけ。今この警告が出ていない行は変わらない）。`numbered` のバッジは、アイコンの下・題の上の 1 行に移ることがある。`'left'` は常に左、`'top'` は常に上（32px、題を中央にそろえる）。箱の中の幅がアイコンの 32px より狭いときは、アイコンを外して描き、`steps-icon-dropped` の警告を出す（`'auto'` と `'top'`）。JSON spec の `steps` にも `iconPosition` を書ける（ADR 0112）。

**戻る線・飛ばす線**: `steps` / `chevron` / `row` の箱から**前の箱へ戻る**線（「差し戻し」「繰り返す」）は、`connect('s#4:bottom', 's#2:bottom', {route: 'loop-under', label: '差し戻し'})` と書く。線は箱の下をコの字に回るので、途中の箱を貫かない。`straight` / `elbow` のままだと、途中の箱と重なって build が止まる（`path overlaps`）。戻りを複数書くときは、`dip` で高さをずらす（同じ高さの戻りが重なっても、`4→2` と `3→1` のように交差しても、いまの検査は止めないので、仕上がりを目で確かめる）。

**縦に積んだ箱の戻り（`route: 'loop-side'`）**: 縦の列で、最後の箱から最初の箱へ戻る線は、同じ側どうしのアンカー（`connect('s7:left', 's1:left', {route: 'loop-side'})`）を、箱の外側（`dip` px、既定 32）へ回して結ぶ。`left` / `right` / `top` の同じ側だけ（下は `loop-under`）。**箱が図の幅いっぱいだと、回る余白が無く、線が図の外へ出る**ので `build` が止まる: 各段を `row([box({id, width: 600})], {justify: 'center'})` で狭める。ラベルは線の外側に置かれる（収まらなければ同じく止まる。`chip: true` なら線の上）。

**前の箱へ戻る線（`loopBack`）**: `steps(items, {loopBack: {from: 4, to: 2, label: '差し戻し'}})` は、4 番目から 2 番目へ戻る線を、箱の下に弧（コの字）で描く（`row()` の箱の列、横向きの `chevron()` も同じ。`chevron` は番号のほか項目の `id` でも指せる）。`from` は `to` より後ろ。複数書けて、**入れ子（一方のスパンが他方の内側）なら高さが自動でずれて重ならない**。`4→2` と `3→1` のように範囲が半端に重なる 2 本は交差するので、書くとエラーになる（戻り先か戻り元を変えるか、1 本にまとめる）。`chip: true`（ラベルを線の上の札に）、`tone`、`line: 'dashed'`（例外の経路）も書ける。中身は `connect(…, {route: 'loop-under'})` なので、検査（箱を貫かない・ラベルが矢印を覆わない）も同じように効く。縦向きの `chevron` と、group を含む `row` には書けない。例は `examples/steps-loop-back.ts`。本線の途中から枝が出て別の箱を経て後ろの段へ戻る（または戻らない）形は、本線の上下に `row({cols: 本線の段の数})` の `box({col})` を置き、`connect` の直線でつなぐ（`examples/mainline-branches.ts`。ADR 0146。表の形と部品の対応は `skills/svg-diagram/references/slides.md` の「表を図に替える」）。

### 担い手の色分け（`owners` と `by`）

「AI がする作業」と「人が確かめる作業」のように、**誰がする手順か**を色で分ける（ADR 0096 D4）。`steps`・`flowchart`・`swimlane`・`sequence` の部品ごとに担い手を 2〜4 個並べ、ノードに `by` で担い手を書く。

```ts
const owners = [{id: 'ai', label: 'AI の作業', tone: 'muted'}, {id: 'human', label: '人の確認', tone: 'accent'}] as const;
diagram({theme: 'blue', legend: 'auto'}).add(
  steps([{title: '依頼', by: 'human'}, {title: '下書き', by: 'ai'}, {title: '確認', by: 'human'}, {title: '公開'}], {owners}),
);
```

- `by` のノードは担い手の `tone` で描く。ノードに `tone` もあれば、そちらが勝つ。`steps` の `focus`・`highlight`、`flowchart` / `swimlane` の `focus` も担い手の色より勝つ。
- `tone` は `plain` 以外の箱の色（`accent` `new` `changed` `removed` `muted` `danger`）。1 つの部品の 2 つの担い手に、同じに見える色（同じ tone、または同じ描き方の `accent` と `new`）は付けられない。白黒でも見分けられる組（`accent` と `muted` など）を選ぶ（`check` の `gray-tone-collision` が見る）。`label` は必須（凡例に出る文字）。
- `legend: 'auto'` は、使われた担い手を `label` の文字で凡例に載せる（鍵は `owner:<id>`）。担い手の色で塗ったノードは「色の意味」の行に数えない。担い手の無い箱に同じ色を使うと、その色の行も載り、見本が同じに見えると `legend-swatch-identical` が警告する。`legend: false` なら載せない。凡例を手で書く図で担い手の行が無ければ、`check` が `legend-missing` / `legend-incomplete` で知らせる。担い手の id に `:` は使えない。
- 1 つの図の別々の部品で同じ id の担い手を書くときは、`label` と `tone` を揃える（違えば誤り。凡例には 1 行だけ出る）。
- `sequence` では参加者（`actors` の要素）に `by` を書く。`swimlane` は `cols: 'auto'` でも列を書いた形でも使える。
- JSON spec でも同じ形で書ける（`"owners": [...]` と、ノードの `"by"`）。`by` が担い手に無い・担い手が無い・色が重なる・図の中で同じ id の中身が違う、はどれも位置付きの誤りになる。

### 矢印の上の承認の札（`approvals`）

「ここで人が確かめる」所を、項目の間の矢印の上に置く札で示す（ADR 0096 D4）。札は関所のアイコン（同梱の `gate`）と 1 行の短い文字（16 字まで）。`steps` の `approvals` のほか、flowchart の `edges[i].approval`・swimlane の `flows[i].approval`・sequence の通信の `approval` でも使える（下の「流れ図・レーン図・シーケンス図の札」）。

```ts
const owners = [{id: 'ai', label: 'AI・機械の作業', tone: 'muted'}, {id: 'human', label: '人の判断', tone: 'accent'}] as const;
steps([{title: 'AI が下書き', by: 'ai'}, {title: '機械が照合', by: 'ai'}, {title: '人が判断', by: 'human'}, {title: '清書', by: 'ai'}, {title: '送付', by: 'human'}],
  {numbered: true, owners, approvals: [{after: 2, label: '確認', by: 'human'}]});
```

- `after` は札を置く矢印の手前の項目の番号（1 から）。1 本の矢印に札は 1 つ。`arrows: false` の `steps` には置けない。`loopBack` の線には付かない。
- 色は札の `tone`、無ければ `by` の担い手の `tone`、どちらも無ければ `changed`。`by` は `owners` に無い id だと誤り（`owners` が無いときも）。札だけが使う担い手も `legend: 'auto'` の凡例に載る。`icon` は TS では入れたアイコンの名前も使え（同じ名前ならプロジェクトのものが勝つ）、JSON spec では同梱のアイコンだけ。
- 札の**ある**間隔だけを、その札に合わせて広げる（札の前に線、後ろに線と矢じりが見える幅）。札の無い間隔は今の幅のままで、項目はみな同じ幅で少しずつ細くなる。広げると項目の幅が 80px を下回るときは、要る幅を添えた誤りになる。文字を短くする、項目を減らす、図を広くする（スライドなら `canvas`）のどれかで直す。例は `examples/approval-steps-loop.ts`（戻る線のある 5 項目に札 1 つ）。
- PowerPoint では、札は矢印の上に重ねた角丸の図形（文字入り）とアイコンの自由図形のグループになる。
- JSON spec でも同じ形で書ける（`"approvals": [{"after": 2, "label": "確認", "by": "human"}]`）。`after` が最後の矢印より後ろ・同じ矢印に 2 つ・`by` が担い手に無い、は位置付きの誤りになる。例は `examples/approval-steps.ts`。

**流れ図・レーン図・シーケンス図の札（`approval`）**: 矢印 1 本ごとに `approval: {label, icon, by, tone}` を書く。札は矢印のラベルの代わりに置くので、`label` と一緒には書けない（誤り）。色の決まり・16 字・`by` の扱いは `steps` と同じ。

```ts
flowchart(nodes, [{from: 'calc', to: 'pay', approval: {label: '上長が承認', by: 'human'}}], {owners});
swimlane(lanes, steps, {owners, colGap: 96, flows: [{from: 'check', to: 'ok', approval: {label: '長が確認', by: 'human'}}]});
sequence(actors, [{from: 'desk', to: 'c', approval: {label: '担当が確認して送る', by: 'human'}}], {owners});
```

- flowchart: 札はラベルと同じく矢印の脇に置く。下向き（既定）では段の間を札の高さの分だけ広げる。自分に戻る矢印には付けられない。
- swimlane: `cols: 'auto'`（横・縦 `dir: 'v'` とも）では条件の札と同じ置き方で、列の間は札の幅まで広がる。列を書いた形では、札は矢印の札（`chip`）の場所に描く。入らないと「箱の間を広げる」誤りになるので、`colGap` を広げる（2〜4 字の札で 96 が目安）。`chip` と一緒には書けない。同じ箱に戻る流れには付けられない。
- sequence: 通信（`from` / `to`）の文字の代わりに札を矢印の上に置く。番号付き（既定）なら札の文字の前に番号が付く。`label` も `approval` も無い通信は誤り。自分への呼び出し・注記には付けられない。
- PowerPoint では、flowchart は図形のグループ、swimlane と sequence も図形（絵にはならない）。
- JSON spec でも同じ形（`"approval": {"label": "長が確認", "by": "human"}`）。`label` と両方・`by` が担い手に無い・`chip` と両方（swimlane）は位置付きの誤り。例は `examples/approval-flowchart.ts`・`examples/approval-swimlane.ts`・`examples/approval-sequence.ts`。

### 注釈のコネクタ（`bracket` / `callout`）

- `bracket(a.left, b.right, {label, side: 'below' | 'above'})` は、2 つの箱（行の列でも可）の下（`above` なら上）に、左の端点の x から右の端点の x まで括弧を引き、ラベルを括弧の外に書く。下に付けるときは、括弧とラベルの分の高さを空ける。`connect(arrow: 'none', line: 'dotted')` を 2 本引く代わり。
- `callout('id' または 'id:side', {text, side: 'above' | 'below' | 'left' | 'right'})` は、箱を指す矢印と、その先の吹き出し（1 行）。`side` の既定は `above`。`below` のときだけ高さを空ける（ほかは周りの箱に重ならないよう、余白を見て選ぶ）。`bracket` の `above` と `callout` の `above` / `left` / `right` が図の外にはみ出す、または caption に重なると、検査（verify）が止める。上に余白が要るなら、行の前に `spacer()` を置く。
- どちらも `connect()` の一種で、`reveal` / `until` と `tone` が使える。`diagram({connectDefaults})` は適用されない。例は `examples/bracket-callout.ts`。

### 題名を図の見出しに出す（`showTitle`）

`diagram({title: '離職の流れ', showTitle: true})` は、`title`（SVG の `<title>`）を**図の最初の行**（左寄せ・太字・title の大きさ。group の題名と同じ）にも描く。既定は off（書かなければ、`title` は今までどおりメタデータだけで、SVG は変わらない）。`title` が無いと throw する。`caption(同じ文字列, {bold: true, tone: 'text'})` を先頭に置いていた図は、caption を消して `showTitle` に寄せられる（`check` が情報 `title-duplicated` で知らせる）。移行すると見た目（寄せ・太さ）が変わるので、golden の差分は大量に出る。題名も見出しなので、`cjk-line-long` の対象になる。

### 出典行（`sourceLine`）

`diagram({sourceLine: '出典: 総務省 2025'})` は、出典を**図の最後の 1 行**（左寄せ・muted・14px）に固定する。`add()` の順や他の部品に関係なく、いつも一番下にあるので、本文の部品と重ならない。キャンバスの高さに含まれる。空・複数行の文字列は throw。1 行に収まらず折り返すと `source-wraps` を warn する（出典の細部は本文へ）。文字のコントラストは、他の caption と同じ検査（`a11y-text-contrast`、verify）に通る。`sourceLine` を使わない図の出力は変わらない。例は `examples/timeline.ts`。

**出典行を描かない（`build --no-source-line`）**: `svg-diagram build x.ts --no-source-line` は、`diagram({sourceLine})` を描かずに作る（スライド用と文書用を 1 つのソースで使い分ける。ソースは変えず、`sourceLine` が無い図では何も起きない）。使ったときだけ `<metadata>` に `noSourceLine: true` が残り、`check --drift --rebuild` と `build --stale` はそれを読む（`--stale` は同じフラグで繰り返し作る使い方を想定）。`deck --no-source-line` は `.ts` にだけ効き、入力に `.svg` があれば `⚠ <file>: .svg の出典行は消えない(.ts から描き直す)` を出す。`renderSource({noSourceLine: true})` も同じ。`preview` / `show` にフラグは無い（描画済みの SVG を読むだけ）ので、出典行なしを見たいときは `build --no-source-line --out-dir <別の場所>` の SVG を渡す。環境変数は無い。

### 下書きバッジ（`status`）

`diagram({status: 'draft'})` は、最上段に 1 段（約 28px）足し、右端に破線の札「下書き」を描く（塗りは背景色・枠は muted の破線 1.5px・文字は太字の `note`。`<g role="img" aria-label data-status>`）。`statusLabel: '仮説'` で「仮説」「仮置き」などに差し替える（単一行・非空・`status` と一緒に。`status` は `'draft'` だけで、ほかは throw）。出典行の隣の固定位置なので、本文の部品と重ならず、題にはならない。スライド（`canvas`）では 1 段ぶんの高さが予算に入る。spotlight で暗くならず、ダークでは自動で色が替わる。札が図の幅に入らないと、`statusLabel` を短くするよう書いて止まる。`--html` の出力にも札は出るが、HTML/CSS への写しは未対応（SVG のオーバーレイ）。`<desc>` の先頭に札と同じ文言の「(下書き)」（`statusLabel: '仮説'` なら「(仮説)」）が付き、`desc` を自分で書いていても足される。`<title>` は変わらない。`<metadata>` には `"status":"draft"` が残る。`check` は info の `draft-status`（図が下書きのまま。`--strict` でも失敗しない）を出し、公開ジョブで `check --forbid-draft` を付けると warn になる（`accept` で許容済みのものは info のまま）。`status` を書かない図の出力は変わらない。

### 大きい文字（ロールで選ぶ）

主役の絵の文字は、px ではなく**ロール**で大きくする。入口は次の 4 つ。

| 入口 | 指定 | 大きさ |
|---|---|---|
| `caption` | `caption(text, {role: 'display'})` | `label` 14 / `banner` 16 / `stat` 34 / `display` 56 |
| `stat` | `stat(v, label, {size: 'stat' \| 'display'})` | 値が 34px（既定）/ 56px |
| `banner` | `banner({headline, headlineRole: 'banner' \| 'stat' \| 'display'})` | 見出しが 16px（既定）/ 34px / 56px。banner の高さも増える |
| `bars` / `plane` | `labelRole: 'note' \| 'banner' \| 'stat'` | 図のすべての文字（軸名・目盛り・値・カテゴリ・点・寸法）が 14px（既定）/ 16px / 34px |

`labelRole` を付けると、図の余白・目盛りの間隔・寸法線の離れ・横棒の太さも文字に合わせて広がる（指定しない図は 1 ピクセルも変わらない）。`plane` の `height` が足りなければ throw する。`fill: true` の拡大（最大 1.8 倍）は、`headlineRole` / `labelRole` を付けた文字が **72px を超えない**ところで止まる（`display` の見出しは約 1.28 倍まで。`stat` のラベル 34px は 61px で上限内）。指定のない図は従来どおり 1.8 倍まで。

**縦の位置は 4px の格子に乗る**(ADR 0014 U1b): 箱・banner・見出し・group の枠の上端は、配置の段階で 4px の格子に置く(emit で丸め直さない)。枠の下端は上端 + 高さの 4px への丸めなので、上端も下端も格子に乗り、**枠の上端から文字の baseline までの距離は、図の中の位置によらず一定**になる。以前は枠だけを丸めて文字を丸めなかったので、その距離が位置によって最大 4px 振れ、`padY` が小さい箱・banner では、字面の上端が枠の内側 4px を割って lint が「枠からはみ出す」と言うことがあった(`padY: 0` の 16px の見出しで 4px)。今は `padY` を足さなくても、この振れでは出ない。縦の位置の累積は、丸めた高さではなく実の高さで進めるので、下の帯ほど少しずつずれていくことはない。plane・quadrant・timeline・wireframe・screens・wordart は、内側の座標がまだ格子に乗っていないので、従来どおり丸め前の位置から置く(縦の格子化の対象外)。

**破壊的変更**: `Role` 型と `ROLES` から `hero`（18px）を削除した（どこでも使われていなかった。ADR 0002 の「hero は触らない」を覆す）。`box({size})` は以前から layout も emit も読まない**何もしない引数**で、使うと「効果がない」と warn する（14〜72 の検証はそのまま。次の版で throw にする）。大きい文字は上の表のロールを使う。例は `examples/text-roles.ts`。

### 文の一部だけを太字・色にする（`em`）

箱の文章の一部だけを強調するには、`title` / `body` / `note` / `lines[].text` などに、**文字列と `em.*` の部品の配列**を渡す。`em` は `svg-diagram` から import する。

```ts
import {box, caption, em} from 'svg-diagram';

caption(['ブラウザ操作を ', em.b('Claude in Chrome'), ' に任せる'])
box({title: '許可', body: ['許可は ', em.danger(em.b('ユーザー')), ' が決める'], lines: ['手順 1', {text: ['戻せない操作は ', em.danger(em.b('止まる'))]}]})
```

- 部品は `em.b(x)`（太字）、`em.accent(x)` / `em.danger(x)` / `em.muted(x)` / `em.text(x)`（色。`TextTone` だけ。任意の色は書けない）、`em.mark(x)`（蛍光ペンの地。下を見る）。入れ子は `em.danger(em.b('..'))` と `em.b(em.danger('..'))`（どちらも太字 + 色）と、地との `em.mark(em.b('..'))` / `em.b(em.mark('..'))` だけ。引数は文字列か別の部品。
- **文字列は、どのフィールドでも、書いたとおりの文字**。`'**API**'` や `'{frame: false}'`、`'lib/**/*.ts'` は記号を解釈しない（エスケープも要らない）。配列の中の文字列も同じで、`['API', 's']` は `'APIs'` と同じ出力。`<title>` / `<desc>` や `check` の文言には記号の無い平文が入る。
- 強調を書ける範囲は、`box`（`title` / `body` / `note` / `lines` の `{text}`）、`banner`（`headline` / `sub`）、`caption` の第 1 引数、`group` の `title`、`stat` のラベル、`swimlane` の手順（box と同じ）。**tag / stamp / legend / connect のラベル / レーンの名前 / 表のセル / ワイヤーフレーム**は文字列のまま（`em.*` を渡すと型エラー）。
- `lines` の要素は文字列か `{text: [...]}`。部品を `lines` に直接並べる（`lines: ['a', em.danger('b')]`）と、別々の行になるので型エラー。強調の入る 1 行は `lines: [{text: ['a ', em.danger('b')]}]` と書く。
- エラー（throw）: 太字の文字（`title`、`headline`、group の `title`、`bold: true` の caption / 行）の中の `em.b()`（太字は元から。強調したい語は body など太字でない所に置く）、文字の色と同じ色の部品（`em.danger()` を danger の文字に）、色の入れ子（`em.danger(em.muted(..))`）、部品の単独渡し。`title: []` は `title` を書かないのと同じ。
- 折り返しは太字の幅で測る。`['API'を太字, 's を呼ぶ']` のように語の途中で強調が切れても、語は行の途中で割れない。`spotlight` で薄くした箱は、色の強調が muted に寄り、太字は残る。
- 検査: 描画後の検査（`lint-svg`、`--engine browser` も）は、色の違う `tspan` ごとに、その片の中心の下の地（塗り）に対してコントラストを見る（行の一部に地のある行でも、地の上の片は地で、外の片はページや箱の塗りで判じる）。`verify` は部品の色も箱の塗りに対して見る。`em.danger()` / `em.accent()` / `em.mark()` だけで太字を伴わない強調は、文書向けの図で `a11y-color-only-emphasis`（warn。図ごとに 1 件で、文は「色だけ」「地だけ」「色や地だけ」で強調した語。`em.muted()` は対象外。太字の文字（`title`・`headline`・group の `title`・`bold: true` の caption / 行）の中の部品は、太字と併用したものとして数える）。
- **蛍光ペンの地（`em.mark()`、ADR 0151）**: `em.mark('強調したい語句')` で、語句の下に黄色の地を敷く。書ける所は上の強調と同じ（表のセルは除く）。
  - 地の上の文字は、run の色にかかわらず本文の色（`note` の中でも）。地の色はテーマ・ブランドの palette・`appearance: {dark}` で変わらない固定の 1 対（明るい `#fde68a`、暗い `#4a4114`）。地は行の文字の高さの帯で（基線から文字の大きさだけ上から、基線の 4px 下まで。左右は字の外へ 2px）、行をまたぐ語句は行ごとに敷く。薄くした箱では地を描かない（SVG・HTML・PPTX とも）。**`#fde68a` は組み込みの色になる**: 自分の色（`tones` など）に `#fde68a` を書くと、暗い見た目では `#4a4114` に置き換わり、`dark` を付けると throw する。自分の色に `dark` を付けるときは別の値にする。
  - 白黒の印刷や `accent` の箱（塗り `soft`）の上では地がほとんど見えないので、**太字と併用する**: `em.mark(em.b('..'))`（`em.b(em.mark('..'))` も同じ）。ただし太字の所（`title`・`headline`・group の `title`・`bold: true` の行）では `em.b()` を書かない（今までどおり throw する）。`em.mark('..')` だけで、太字と併用したものとして数える。
  - エラー（throw）: 色との入れ子（`em.mark(em.accent(..))`・`em.accent(em.mark(..))`）、`em.mark(em.mark(..))`、塗りが自分の文字の色を持つ箱（`solid`・`solid-danger`・`c1`〜`c6`。`stat` と `rewrite` で変えたトーンも）の中の地、見出しの帯（`header: 'band'`。`frameStyles` から入るときも）の題の地。`stat` で断るのは地だけで、`solid` の `stat` のラベルの色（`em.danger()` など）は今までどおり描いて `a11y-text-contrast` を warn する。
  - 検査: `a11y-text-contrast` は地の上の文字（本文の色）を地の色に対して 4.5:1 で見る（`appearance: {dark: {text}}` で本文の色を変えたときなど）。
  - HTML では `background` と `box-shadow` の `<span>`、PPTX では run の `highlight`（`<a:highlight>` を描かない古い PowerPoint では地が出ない。太字と併用していれば太字は残る）。JSON spec では書けない。例は `examples/emphasis.ts`。

### 絵を置く（image）

台所の絵のような画像を部品として置き、その上に印と文字を重ねる。ファイルは図を描く（検査する）ときに**一度だけ**読み（`image()` を呼ぶ時点ではディスクに触れない。壊れたファイルのエラーも描くときに出る）、data URI として SVG の中に入れる。SVG 1 つで完結し（隣にファイルを置かない・ネットワークに出ない）、`--html`、ラスタ（resvg）、段階表示の各ファイルでも同じ絵が出る。

```ts
const kitchen = image('./assets/kitchen.png', {            // 相対パスは「図のソースの隣」から（new URL('./a.png', import.meta.url) も可）
  id: 'kitchen', alt: '台所。左にコンロと赤い鍋、右に窓がある', width: 480,
  marks: [                                                    // 絵の中の領域の枠。位置は絵に対する割合 [x, y, w, h]（0〜1）
    {id: 'pot', rect: [0.16, 0.42, 0.24, 0.3], tone: 'danger', label: '火の元'},
    {id: 'window', rect: [0.62, 0.12, 0.3, 0.38], label: '窓'},
  ],
  labels: [{text: '台所', at: [0.02, 0.06], tone: 'solid'}],   // 絵の上の文字（板つき）。at は絵に対する割合 [x, y]
});
d.add(kitchen, row([box({id: 'note', title: '見る所'})]), connect(kitchen.anchors.pot.bottom, 'note:top'));
```

- **大きさ**: 既定は本文の幅いっぱい。`width`（px）か `height`（px）の**どちらか**を書くと、もう一方は画像の縦横比から決まる（両方は throw。本文の幅を超えない）。`align` は幅が余るときの寄せ（既定 `center`）。
- **alt は必須**: 何が写っているかを書く（SVG の `<image>` の名前と `<desc>`（`画像: …`）に入る）。意味のない飾りなら `decorative: true`。
- **印（`marks`）**: 領域の枠線。`id` を付けると `diagram({spotlight: 'pot'})` と `connect(kitchen.anchors.pot.bottom, …)` の対象になる（band の id は絵全体）。`tone` は枠の色（既定 accent）、`label` は枠の左上に付く板。絵の中から出る矢印は、その絵を横切っても衝突として数えない。
- **spotlight**: 印を指すと、その領域だけを明るく残し、絵のほかの部分に白いベール（70%）をかけ、ほかの印は点線にする。印以外（ほかの箱など）を指すと、絵全体がベールで薄くなる。絵の id か、それを含む group を指すと何も薄くならない。
- **ラベルの位置は後から動かせる**: `labels[].at` と `marks[].rect` は絵に対する割合なので、絵ができてから数字だけ直せばよく、絵を差し替えたり `width` を変えても付いてくる。`anchor`（`start` / `middle` / `end`）で板のどの端を `at` に合わせるかを選ぶ。文字の大きさは `labelRole`（絵全体）と、各 `labels` / `marks` の `role`（`'note'` 14px・`'banner'` 16px・`'stat'` 34px。`bars` / `plane` の `labelRole` と同じ語彙）で選び、板は文字に追従して大きくなる。絵の外に出る位置は内側に寄せられる。長い文字や近すぎる位置で板どうしが重なると `verify` が止める。4 つの板の例は `examples/image-labels.ts`。
- **絵を背景にして部品を重ねる（`over`）**: `over: [box(...), row(...), banner(...)]` に書いた部品は、絵の上端（`pad` 分、既定 16px）から group の子のように縦に積まれ、絵の後に描かれる。絵が背景なので、**その絵だけ**は重なり検査と矢印の衝突検査の対象外になる（重ねた部品どうし、ほかの部品との検査は従来どおり）。矢印は `connect()` を図の直下に書き、`over` の中の id や印の id を端点にできる（`connect()` を `over` に入れると throw）。重ねた部品が絵の高さに収まらないと、必要な高さを書いて throw する（`width` / `height` で絵を大きくする）。絵の `reveal` と spotlight は重ねた部品にも及ぶ（重ねた箱を spotlight すると、絵はベールで薄くなり、その箱だけが残る）。例は `examples/image-backdrop.ts`。
  - **重ねた文字の検査**: 不透明な箱・バナーの上の文字と、板つきのラベルだけが許される。`caption` や group の見出しのような**素の文字**を絵の上に置くと、描画後の検査（`lint`）がコントラスト違反として止める（上の「絵の上の文字」と同じ規則）。
- **reveal**: 絵の band、各印、各 label が `reveal` を受ける（印の id を端点にした矢印は、その印の段階に従う）。
- **対応する形式と大きさ**: PNG / JPEG / GIF / WebP。SVG は埋め込まない（ほかの部品で描く）。8 MB を超えると throw。**300 KB を超えると `image-large` の warn**（ファイルがそのまま SVG に入り、段階表示では各ファイルに入る。縮小・圧縮してから使う）。
- **ソースの変更検出**: 絵のファイルの変更は `--stale` / `check --drift` の依存には入らない（`import` を静的に追う仕組みのため）。`--rebuild` で SVG を作り直して比べると見つかる。

**絵の上の文字と、コントラストの検査**: 絵の画素は検査できない。だから文字を絵の裸の上に置く書き方は**用意していない**。`marks` の `label` と `labels` は、必ず**不透明な板**（トーンの塗り。既定は白地に濃い文字、`tone: 'solid'` は accent 地に白）の上に描く。板と文字の組み合わせは、箱と同じ検査（`verify`）でコントラストを確かめる。さらに描画後の検査（`lint`。幾何エンジンも `--engine browser` も）は、`<image>` の上にある文字を調べ、**文字の全体を覆う不透明な図形（不透明度 0.9 以上）が絵と文字のあいだになければ、コントラスト違反として報告する**（`raw()` などで絵の上に直接書いた文字を捕まえるため）。板が文字より小さい・半透明でも同じ。板どうしの重なり、絵からはみ出す板は `verify` が止める。
例は `examples/image.ts`、`examples/image-spotlight.ts`。

#### 画面写真に説明を付ける（note・badge・crop・zooms）

**JSON から作る（`svg-diagram annotate`）**: TypeScript を書かずに、`image()` の設定を JSON に書いて 1 枚を作る（ADR 0101）。`svg-diagram annotate shot.json [--out shot.svg] [--png shot.png] [--scale N]`。JSON は `image()` の欄そのもの（`alt`・`marks`・`labels`・`units`・`crop`・`zooms`・`notes`・`badge` など）に、`image`（画像のパス。JSON の隣から）、任意の `title`（既定は `alt`）・`theme`（既定 `blue`）を足したもの。`build` と同じ検査と配置で描き、SVG はその JSON をソースとして記録する（JSON を直すと `preview` が「古い」と言う）。`over`・`reveal` は JSON に書けない（部品を持つので .ts で書く）。例: `{"image": "kitchen.png", "alt": "台所", "units": "px", "badge": "auto", "marks": [{"rect": [34, 62, 66, 54], "tone": "danger", "label": "1", "note": "火の元"}]}`。

Excel や Web の画面写真に、番号つきの枠と、枠から線を引いた説明を付ける。説明・拡大の小窓・番号の置き場所は自動で決まる。避けるのは、枠・板・ほかの説明と線・`avoid` に書いた範囲と、**写真の中の字や線**（画像を読むときに画素から求める。隣り合う画素の明るさが大きく違う所。Excel の薄い枠線や JPEG のノイズは数えない）。

```ts
image('./shots/kyodo1.png', {
  alt: '取引の表。E 列と F 列が足されている',
  units: 'px', crop: [0, 0, 720, 150],                  // 座標は元の画像のピクセル。crop で見せる範囲を切り抜く（ファイルは丸ごと埋め込まれる）
  notes: 'right',                                       // 説明を写真の右の列に並べる（既定 'over' は写真の上の空いた所）
  badge: 'auto',                                        // 番号の板を、枠の外の空いた所に置く（既定 'inside' は枠の左上の内側）
  minScale: 0.8,                                        // 縮小率がこれ未満なら image-text-small の警告（textPx: 15 なら「元の 15px の字が 10px 未満」で判定）
  marks: [
    {id: 'm1', rect: [246, 12, 130, 128], label: '1', note: 'E 列・F 列が足された'},
    {id: 'm2', rect: [0, 80, 380, 16], label: '2', tone: 'danger', note: {text: '対応表に無いコードは「未登録」', side: 'below'}},
  ],
  zooms: [{id: 'z1', rect: [246, 95, 120, 20], scale: 2}],   // ルーペ：範囲を拡大した小窓と、元の範囲を結ぶ線
  redact: [{rect: [80, 30, 80, 40], style: 'blur'}],          // 塗りつぶし（'fill'）・ぼかし（'blur'）・モザイク（'pixelate'）
  clicks: [{at: [300, 110]}],                                 // 「ここを押す」のカーソルと波紋
  avoid: [[0, 130, 720, 20]],                                 // 自動で置く説明・小窓が避ける範囲（焼き込みの字幕など）
});
```

- **`marks[].note`**: 文字列か `{text, side, at, tone, role, maxWidth}`。説明が複数あるときは、全体で隠すものが最も少なくなる順に置く。`side` は最初に試す向きで、そこに空きが無ければほかの向きも試す。`notes: 'right' | 'left'` のときも、`side` か `at` を書いた説明だけは列でなく写真の上に置く。不透明な札に書き（既定は枠の色の `solid`。`danger` の枠なら `solid-danger`）、札の縁から枠の縁へ、白い縁取りつきの線を引く。`side`（`'auto'`（既定。右・左・下・上の順に近い所）・`'right'`・`'left'`・`'below'`・`'above'`）で向きを、`at`（札の左上）で位置を決められる。文は `maxWidth`（既定 240px。列では列の幅）で、文節の切れ目で折り返し、行の長さをそろえる。かっこの中は、1 行に収まるなら分けない。`\n` でも改行できる。札どうし・札と番号の板の重なりは誤り。空きが見つからずに枠などに重なったとき、線がほかの枠を通るときは `image-note-covers` の警告。札や番号の板が写真の中の字を隠すときは `image-note-covers-content` の警告。
- **`notes: 'right' | 'left'`**: 説明を写真の横の列（幅 `notesWidth`。既定は本文の幅の 30%、160〜280px）に、それぞれの枠の高さになるべくそろえて並べる。線が間にあるほかの枠を通るときは、枠の中で線が通らない高さに合わせる（どの高さでも通るなら `image-note-covers` の警告。ADR 0136）。写真はその分狭くなる。列に並べるときは `side` と `at` を使わない（列の中で上から順に決まる）。背の低い横長の画面写真では、こちらが読みやすい。`zooms` の小窓も同じ列に入る。
- **`badge`**（写真全体）と **`marks[].badge`**: 番号の板の置き場所。`'inside'`（既定）・`'outside-left'`・`'outside-top'`・`'outside-right'`・`'outside-bottom'`・`'auto'`（枠の外側の角に沿った 8 か所のうち、写真に収まり、ほかの枠と板に重ならず、写真の中の字やボタンを最も隠さない所。無ければ内側）。手で選んだ板が写真の中の字を隠すときは、`'auto'` なら置ける空いた所を警告の文に書く（ADR 0136）。
- **`numbers`**: 番号を自動で振る。`numbers: true` は 1 から、`numbers: {start: 5}` は 5 から（手順 5 の図など。0 以上の整数）。`label` を書かない枠に、書いた順に振る。`label: '5-1'` や `label: 'A'` と書いた枠はその文字を出し、`label: false` は番号を出さない（どちらも番号を進めない）。JSON（`svg-diagram annotate`）でも同じに書ける。
- **`crop` と `units: 'px'`**: `crop: [x, y, w, h]` で見せる範囲を決める。`units: 'px'` にすると、`crop`・`marks[].rect`・`labels[].at`・`note.at`・`zooms`・`redact`・`clicks`・`avoid` を元の画像のピクセル（切り抜き前の左上から）で書ける。範囲が画像や切り抜きの外なら、大きさを添えて誤りにする。**切り抜いた部分だけを PNG にして埋め込む**（元のファイルより小さくなるときだけ。大きくなるなら元のファイルを丸ごと埋め込み、切り抜きの外は見せない。`redact` があるときは大きくなっても作り直す）。
- **`scale`**: 元の画像の 1 ピクセルを何 px で描くか（`1` で画面と同じ大きさ）。`width` / `height` とは一緒に書けない。`notes: 'right'` で写真が縮むのを避けたいときに使う。入らなければ、図をあと何 px 広げればよいかを添えて誤りにする。
- **`clamp: true`**: 写真の外に少しはみ出した `marks` / `redact` の枠を、写真の内側に切り詰める（`image-mark-clamped` の警告）。既定でははみ出しは誤り。
- **`zooms`**: `{rect, scale（既定 2）, side, at, tone, id}`。範囲を拡大した小窓を置き、元の範囲を破線で囲んで線で結ぶ。小窓は同じ画像を参照するので、ファイルは 1 回しか埋め込まない。`id` は spotlight と `connect()` の対象になる。
- **`redact`**: `{rect, style（'fill'（既定）・'blur'・'pixelate'）, tone（'fill' の色）}`。読み込むときに**埋め込む画像そのものを作り直し、隠した範囲の元の画素を残さない**（ADR 0129）。SVG・PNG・site・pptx のどれでも同じ。`crop` を変えても、`units: 'px'` の座標は元の画像の位置のまま。作り直した画像は PNG になる（JPEG は大きくなることがある。動く GIF は最初の 1 枚になる）。隠した範囲を `zooms` で拡大してもよい（作り直した画素が拡大される）。**中身を消すのは `'fill'` だけ**: `'blur'` と `'pixelate'` は見た目で、字の数や形の手がかりが残り、字体が分かれば推測できることがある。答えの数字や名前には `'fill'` を使う。PNG・JPEG・GIF 以外（WebP など）は作り直せないので、覆うだけになり元の画素が残る（`image-redact-embedded` の警告。隠した範囲の `zooms` は誤り。`'pixelate'` は `'fill'` と同じ覆いで描く）。図の元の `.ts` と `alt` の文は作り直さない。
- **`clicks`**: `{at, tone（既定 danger）}`。矢印のカーソルと波紋。
- **spotlight**: `diagram({spotlight: ['m2']})` のように id の配列も書ける（`{ids: [...], edges, dim}` と同じ）。光らない枠の説明・小窓・クリックの印は薄くなる。
- **PowerPoint（`svg-diagram pptx` / `pptx-deck`）**: 絵だけを 1 枚の画像にし、その上の `labels`・`marks`・`note` などを編集できる図形（板の文字はテキストを持つ角丸の四角）として重ねる（ADR 0145）。小窓（`zooms`）・`clicks`・spotlight のある帯、作り直せない絵（WebP など）に `redact` がある帯、`crop` で切り取れなかった絵は、今までどおり帯ごと 1 枚の画像になる。引き出し線は図形に貼り付けない（動かしても印や板についてこない）。
- 手順の番号・文・写真を縦に並べるときは、`steps` などの部品と `image()` を `group` / `row` で組み合わせ、`label` に手順と同じ番号を書く。前と後の比較は `row([image(...), image(...)])`。

### 主役以外を薄くする（spotlight）

`diagram({spotlight: 'main'})` は、指定した id 以外を muted 色へ寄せ、主役を残す。group の id なら子孫も主役になり、row の特定の子は `'flow#2'` のように指定できる。矢印は既定で主役に片端でも接するものを残す (`edges: 'touching'`)。両端が主役の矢印だけを残す場合は `spotlight: {ids: ['a', 'b'], edges: 'between'}` とする。`bars` は band の `id` で band ごと（棒も含めて）、棒の `id` で 1 本だけを指せ、`plane({id})` も指せる。band の id は `connect` の端点（`chart:bottom` など）にもなり、棒の id と重ねられない（`bars(): the band's id ... is also a bar's id`）。例は `examples/spotlight-bars-band.ts`。dim 側も破線・点線・二重線など形の手がかりは維持される。薄くした棒は既定では点線の枠だけになるが、`spotlight: {ids: 'wait', dim: 'fill'}` にすると薄い塗り（border 色）が残り、値の長さを読める。muted トーンの箱との併用は見分けにくいため check が警告する（`spotlight-muted`）。意図した併用なら `spotlight: {ids: 'main', mutedOk: true}` と書くと警告しない（dim と muted が形で見分けられると確かめた、という宣言）。

```ts
diagram({theme: 'blue', spotlight: {ids: ['main', 'choices#2'], edges: 'touching'}}).add(
  group([box({id: 'main', title: '今回の判断'})], {id: 'scope'}),
  row([box({title: '候補 A'}), box({title: '候補 B'})], {id: 'choices'}),
)
```

### 図の中の「今ここ」（`focus`）と塗りつぶし

`spotlight` は図全体を単位にするので、図の中の 1 つの項目（マインドマップの枝、状態、手順）だけを残すことはできない。図の中は `focus` を使う（ADR 0051）。項目を持つ図はどれも同じ書き方: `focus: 項目の id`（配列も可。並びの図では 1 始まりの番号も）。

- **規則は 1 つ**: `focus` の項目は塗りつぶし（`solid`、白い文字）、関係する項目は `accent`、ほかは `muted`。項目に書いた `tone` は置き換わる。渡した配列や木は書き換えない（同じデータを使い回して、章ごとに `focus` だけ変えられる）。
- **関係する項目は図の形で決まる**:

| 形 | 図 | 関係する項目と線 |
|---|---|---|
| 木 | `tree` / `mindmap` | focus の下の節と、ルートまでの道の節。その線を強調色で描く |
| 網の目 | `stateDiagram` / `flowchart` / `causeTree` / `pdpc` / `relationDiagram` / `classDiagram` / `bpmn` / `swimlane` | 矢印 1 本でつながる項目（向きは問わない）。focus に触れる矢印は強調色、ほかは灰色 |
| 並び | `chevron` / `funnel` / `cycle` / `steps` / `emblem` / `valueChain` | なし（focus だけが浮く）。番号でも指せる（`valueChain` は支援活動から数える） |

- 知らない id・範囲外の番号・空の配列は、指せる id の一覧を付けて止まる。`chevron` の `current` / `highlight`、`steps` の `highlight` は従来どおり使え（その項目を強調色にするだけの軽い強調）、`focus` と同時には書けない。
- **塗りつぶしの色を直接書く**: 上の図の項目は `tone: 'solid' | 'solid-danger'` を受ける（白い文字。原因の木の二重枠・クラス図の区切り線・BPMN のゲートウェイの記号も白）。レーン・表・ベン図・同心円は対象外。
- `connect` の線に `tone: 'accent' | 'muted' | 'danger'` を付けると、矢じりも同じ色になる（`swimlane` の focus もこれを使う。focus を使わない既存の図でも、色付きの線の矢じりはこの色になる）。
- 例は `examples/mindmap-focus.ts`、`examples/focus.ts`。

```ts
const map = {label: '研修', children: [{label: '6つの条件', id: 'dq', children: [{label: '問い', id: 'q'}, {label: '選択肢', id: 'opt'}]}, /* ... */]};
mindmap(map, {focus: 'opt'})                       // 章「選択肢」の頭（枝の道が強調色）
stateDiagram(states, transitions, {focus: 'mgr'})  // 「課長待ち」と、その前後の状態・矢印
chevron(steps, {focus: 2})                         // 2 番目の工程だけを塗る
```

### 主役・次点・その他の 3 段階（`solid`）

新しい色を足さず、**塗りの有無**で 3 段階を作る。主役 = `tone: 'solid'`（accent の塗り + 白文字）、次点 = `accent`（薄い塗り + accent の枠）、その他 = `plain` / `changed`。`'solid-danger'` は danger の塗り + 白文字（異常の強い方）。白文字は blue 6.45 / teal 5.94 / amber 4.68 で、どのテーマでも 4.5:1 以上になる。

```ts
diagram({theme: 'blue', legend: 'auto'}).add(
  banner({headline: '今期は検索改善に集中する', tone: 'solid'}),
  row([
    box({title: '検索改善', body: '離脱の最大要因', note: '工数 3 人月', tone: 'solid'}),
    box({title: 'オンボーディング', tone: 'accent'}),
    box({title: 'その他の改善'}),
  ]),
  stat('-30%', '検索からの離脱', {tone: 'solid'}),
)
```

- **受ける所**: `box()` / `banner()` / `stat()` / `swimlane()` の手順 / `legend()` の項目だけ。`stat` の `tone` は、`'solid'` / `'solid-danger'` のときだけ箱全体を塗り、それ以外（`accent` など）は従来どおり値の文字色。`group` / `table`（行も）/ `sequence` / `swimlane` のレーンは、中の文字や白い箱が塗りの上で読めなくなるので、型エラーで、JS からは throw になる。
- **文字は自動で白**: title / body / note / lines / stat の値とラベル / banner の見出しと sub は、色を指定しなければ白になる（他の tone では note と stat のラベルは muted）。**solid の上では、文字の色指定（`titleTone` / `bodyTone` / `noteTone` / `iconTone` / `headlineTone` / `subTone`、行の `tone`、`em.accent()` / `em.danger()` / `em.muted()` / `em.text()`）は throw**（塗りと同じ色か暗い色になって読めない）。太字（`em.b()`）は使える。
- **spotlight で薄くした solid の箱**は、他の箱と同じく白地・muted の枠・muted の文字になる。
- **step の番号バッジと tag の pill**は、solid の箱では白い縁が付く（塗りと同じ色で溶けないように）。
- **凡例**: `solid` は「主役」、`solid-danger` は「異常(強)」。**solid を使う図では、`accent` の凡例ラベルが自動で「次点」になる**（「主役 / 強調」だとどちらが上か読めない）。`legendLabels: {'tone:accent': '準主役'}` のように指定すれば、そちらが優先される。ラベルの無い tone で `legend: 'auto'` を使うと、`legendLabels` に足すよう throw する。
- 例: `examples/emphasis-tiers.ts`。

### メタファー用の絵記号（icon）

人・書類・鍵・橋・柵・階段などの小さな絵記号を 2 系統で出せる。SVG パスのアイコンは、本体に**自前の線画 14 個**が入っている（下の「同梱のアイコン」）。それ以外は、プロジェクトごとに `svg-diagram icons add` で入れる（ライセンスの違う無料セットから選ぶので、出典とライセンスをプロジェクト側に残すため）。絵文字は文字なので本体に入っている（`EmojiName`）。

**同梱のアイコン**（ADR 0096 D2）: `person` `robot` `monitor` `browser` `mail` `calendar` `folder` `file` `clock` `note` `pin` `key` `gate` `dial`。24 の格子に描いた線画（線幅 2、端は丸）で、svg-diagram 自身が描いたもの（外部セットのライセンスは付かない）。トーンの色で描くので、ダークテーマや `appearance: 'auto'` にも従う。

- **JSON spec**（MCP の `render_diagram` / `render_deck` など）: `steps` の項目、`flowchart` の処理ノード、`swimlane` のタスク、`sequence` の参加者、`board` の箱に `"icon": "person"` と書ける。名前は上の 14 個だけ（スキーマの enum。ほかの名前は位置付きのエラー）。spec は**どのプロジェクトで描いても同じ同梱アイコン**になる（プロジェクトに同じ名前のアイコンを入れていても使わない）。判断（decision）・開始/終了などの記号のノードには付けられない。
- **TypeScript の DSL**: 入れていない名前のときだけ同梱のものを使う。`svg-diagram.icons.json` に同じ名前があれば、そちらが勝つ（今ある図の見た目は変わらない）。`icons add` で同梱と同じ名前を入れると、そう警告する。`icon.has(name)` は `{path, bundled, emoji}` を返す。ブラウザ向けの DSL（`svg-diagram/browser`）にはこの引き当てが無いので、JSON spec か `icon.use()` を使う。
- 絵文字の名前（`icon.emoji('key')`）とは別物。同じ `key` でも、パスのアイコンは線画、絵文字は 🔑。
- **PowerPoint**: 同梱のアイコンは、箱・状態・swimlane・sequence の中でも編集できる図形（フリーフォーム）になる。図形にできないプロジェクトのアイコン（パス以外の図形や自前の色を持つもの）は、CLI がそう警告し、その帯は画像になる。
- 例: `examples/bundled-icons.ts`。

```sh
svg-diagram icons find key bridge --png sheet.png   # 欲しい絵記号（英語）から、入れられる候補を絵つきで出す
svg-diagram icons search key --set mdi          # Iconify の id を探す（mdi:key-variant など）
svg-diagram icons add mdi:key-variant=key mdi:account=person ./brand/logo.svg=logo
svg-diagram icons sets                          # 用途別のおすすめセット（accounting / office / infra / hr）
svg-diagram icons add-set accounting            # セットを 1 コマンドで入れる（すべて mdi。ライセンス・出典は add と同じ扱い）
svg-diagram icons list                          # 名前・出典・ライセンス
svg-diagram icons remove logo
svg-diagram icons notice                        # 入れたアイコンのクレジットを Markdown で
```

- **`icons find <英単語>...`**: 検索結果から、ライセンスと形が合うものだけを残し、**プロジェクトの主セットを先頭**に出す（`--style fill|line|color`、`--set mdi,lucide`、`--limit N`）。各候補に `icons add` の行が付く。`--png sheet.png` で、`box({icon})` で描いた候補の一覧画像を作る（主セットの枠は色つき）。日本語は英語に直して渡す（Iconify の検索は英語。`svg-diagram` スキルがその手順を持つ）。
- **書き込み先**: `add` / `add-set` / `remove` は、書いた `svg-diagram.icons.json` の絶対パスを毎回出す（親ディレクトリのファイルを遡って書いたときは、その旨も付く）。形式エラーには最小の正しい例 `{"version": 1, "icons": {}}` が付く（空の `{}` は不可）。
- **用途別セット**: `icons sets` で一覧、`icons add-set <名前>` で入れる。`accounting`（領収書・請求書・銀行・承認・印鑑・財布・硬貨・電卓・契約書など 61 個）、`office`（人・会議・文書・メール・予定など）、`infra`（サーバー・DB・ネットワーク・クラウド・コンテナ・監視など）、`hr`（人・気持ち・働き方。気持ちの顔・成長・キャリア・電池・対話・評価・報酬・扉・チーム・感謝など 33 個）。`hr` の `door`・`career`・`voice` は塗りの形でほかより濃く、`exit` は非常口の「走って出る人」の形、疲れの記号 `sleep` は顔ではなく Zzz の形（`tired` という名前は無い。疲れは `burnout`（電池）か `sleep` で表す）。`hr` の `person` は同梱の線画の `person` と同じ名前なので、まだ `person` の無いプロジェクトに入れると警告が出て（`office`・`accounting` を先に入れていれば `person` はそのままで、警告は出ない）、以後 TS の図の `person` は mdi の形になる（JSON spec の icon は同梱のまま。`office`・`accounting` も同じ）。名前は図のソースでそのまま使う（`box({icon: 'receipt'})`）。すでに入っている名前は上書きしない（自分で入れたアイコンはそのまま）。一覧は `lib/icon-sets.ts`（Iconify の id と短い名前の表）。
- **名前がセットに無いとき**: 既定では、無い名前を**全部まとめて**報告して何も入れない（1 つの綴り違いで他が隠れない）。`icons add ... --skip-missing` なら、あるものだけ入れて、無かった名前を「飛ばした」と一覧する（ライセンス・形式のエラーは従来どおり中断。どれも無かったときは何も書かず終了コード 1。全部飛ばされたセットは主セットにならない）。
- **並行実行**: `icons add` / `remove` / `add-pack` / `main` は `svg-diagram.icons.json.lock` で排他し、一時ファイル + rename で書く。複数のプロセスから同時に実行しても更新は失われない（落ちたプロセスのロックは自動で引き継ぐ）。
- **主セット**: 最初に `icons add` した Iconify のセットが `svg-diagram.icons.json` の `mainSet` になり、`find` はそれを優先する（図の中のアイコンの見た目が揃う）。別のセットから入れると警告が出る。`icons main lucide` で変更、`icons main -` で解除。
- 入った先は**カレントかその親の `svg-diagram.icons.json`**（`.svg-diagram.json` と同じ探し方。無ければカレントに作る）。コミットする。図のビルドはネットワークを使わない。
- 取得元は [Iconify](https://iconify.design) の API（`SVG_DIAGRAM_ICONIFY_API` でミラーに替えられる）。`mdi:名前=自分の名前` で名前を付ける。`./logo.svg` のような自作の SVG も入る。
- **入れられる形**: 塗りの 1 パス(mdi・material-symbols など)、**線画**(lucide・tabler・heroicons outline など。線の太さ・端の形は集合のまま)、複数パーツ、`currentColor` + 透明度のデュオトーン(phosphor duotone など)。これらは**トーンの色**で描くので、ダーク背景・spotlight・コントラスト検査がそのまま効く。幅と高さが違うアイコン(ロゴなど)は正方形の中央に置く。
- **取り込み時に拒否するもの**: 図形以外(`<script>` `<style>` `<text>` `<image>`)、グラデーション・マスク・クリップ、`url(...)`、イベント属性、許可リスト外の属性。`svg-diagram.icons.json` は手で書き換えられるので、読み込むたびに同じ検査をする。
- **多色(固定色)**: グラデーション（`<linearGradient>` `<radialGradient>`）と `<clipPath>` も、アイコンの中で定義したものなら使える。 自前の色(`#hex`)を持つアイコン(flat-color-icons、logos など)は **`--color` を付けたときだけ**入る。`icons list` に「固定色」と出る。**トーンにもダークテーマにも従わない**(色トークンの外)ので、検査はこの色を見ない。spotlight で薄くする箱では、色を変えずに透明度 0.35 に落とす。使うのは、色そのものに意味がある 1〜2 枚に留める。
- ライセンス: MIT / ISC / Apache-2.0 / CC0 / 0BSD / Unlicense / BSD は黙って入る。それ以外（CC BY など）は `--allow-license <SPDX>` が要る。出典・ライセンスは各アイコンに記録され、`icons notice` で一覧にできる。
- 入れておらず同梱にも無い名前を `box({icon})` に渡すと、入れ方つきで throw する。`icon.use(manifest)` で、ファイルでなくオブジェクトを使わせることもできる（テストや複数プロジェクトを描くツール向け）。

```ts
// 図形として出す（入れたパスのアイコン）
box({icon: 'key', iconTone: 'accent', title: '鍵の管理', body: '発行と失効'})
iconRow([{icon: 'bridge', label: '橋'}, {icon: 'fence', label: '柵'}, {icon: 'stairs', label: '階段'}])
// 文字列の中に埋め込む（絵文字。本体に入っている）
box({title: `${icon.emoji('key')} 鍵の管理`})
```

| | SVG パス（`box({icon})` / `iconRow()`） | 絵文字（`icon.emoji()`） |
|---|---|---|
| 置ける場所 | 箱の左端（32px）・swimlane の step・table のセル・状態・sankey のノード・bpmn のタスク・sequence の参加者。文字列の中には置けない | タイトル・本文・ラベルなど文字列の中 |
| 見た目 | 入れたセットのとおり（固定）。色は `iconTone`（text / accent / muted / danger）で、spotlight で薄くする箱は muted | 環境の絵文字フォント（Noto Color Emoji / Segoe UI Emoji）で変わる。色は色トークンの外 |
| 数 | 同梱の 14 とプロジェクトが入れた分 | 18（`EMOJI_RE` の範囲内でフォントに実在するものだけ。U+FE0F が要る ⚠️ ⚙️ ☁️ ✅ は無い） |

- **アイコンを付けられる場所**: `box({icon})`（箱の左端 32px、`iconAt: 'top'` で上）と `iconRow()` / `node()`、**swimlane の step**（`{lane, title, icon}`。box の項目はそのまま効く）、**table のセル**（`cell('鍵', {icon: 'key', iconTone?})`。文字の前に 18px。文字が無ければアイコンだけが中身で `role="img"`）、**stateDiagram の状態**（`{id, label, icon}`。ラベルの上に 24px、box も circle も）、**sankey のノード**（`{id, icon}`。ラベルの前に 1 行の高さで）、**bpmn のタスク**（`{id, lane, label, icon, iconTone?}`。ラベルの上に 20px、タスクがその分（24px）高くなる。イベント・ゲートウェイには付けられず throw。`fit: 'shrink'` はそのまま効く）、**sequence の参加者**（`{id, label, icon, iconTone?}`。ヘッダーのラベルの上に 20px。ヘッダーは全員同じ高さのまま、アイコンの無い参加者のラベルは余白の中央）。`canvas` の図では、stateDiagram・sequence のアイコン、bpmn と swimlane `cols: 'auto'` のタスクのアイコン、swimlane / bpmn のイベント・ゲートウェイの記号が、文字と同じ倍率で大きくなる（明示の列の記号は列の幅 − 8px まで。明示の列の step・box のアイコンは固定）。bpmn のタスクと sequence の参加者はラベルが必須なので、アイコンは常に装飾（`aria-hidden`）。入っていない名前はどこでも入れ方つきで throw する。
- **`step` と `icon` は併用できる**: 左からアイコン、丸番号、タイトルの順（`iconAt: 'top'` ならアイコンは上、番号はタイトルの左）。
- `iconRow()` のラベルは、アイコン（32px）の高さの中央に揃う（箱の上寄せで下に余白が出ない）。
- 絵記号は記憶には効くが、理解や検索には効きにくい。**核心の数枚だけ**に使い、全部の箱には付けない。
- アイコンだけで意味を伝えない。`box({icon})` は `title` を併記する（title があるとアイコンは `aria-hidden`、title が無いと `role="img"` と名前を持つ）。`iconRow()` は label が必須。
- `preview` / `show` / `contact` の既定（resvg）も絵文字を色つきで描く。resvg 自体はカラーフォントの色を描けない（Noto Color Emoji はビットマップなので空白、Segoe UI Emoji は単色の輪郭）ので、`lib/emoji-color.ts` が描画の直前だけ、`class="emoji"` の字を透明にして幅だけ残し、同じ絵文字フォントから取り出した絵（CBDT / sbix の PNG は `<image>`、COLR のレイヤーは色つきの `<path>`）を `<text>` の直後に重ねる。ディスクの SVG は変わらない。図 1 枚あたりの増分は絵文字 30 個で約 50ms（1〜数個ならごく僅か）。限界: 肌色や国旗などの絵文字の列は、絵は描けるが、resvg が（絵文字なしでも）その `<text>` ごと落とす。`class="emoji"` の無い自前の `<text>` の絵文字は対象外。実ブラウザの見え方は `--engine chromium` で確かめる。

### 構成図（クラウド・ネットワーク）

Visio のように、**アイコン + 名前**の点を置き、境界の枠で囲み、線でつなぐ。部品は新しいものを 1 つ足しただけで、あとは今の `row()` / `group()` / `connect()` をそのまま使う（重なり・交差・コントラストの検査もそのまま効く）。

```ts
import {connect, diagram, group, node, row} from 'svg-diagram';
diagram({theme: 'blue', title: 'Web サービスの構成'}).add(
  row([node({id: 'user', icon: 'user', label: '利用者'}), node({id: 'dns', icon: 'dns', label: 'DNS', sub: 'example.com'})], {cols: 12}),
  group([row([node({id: 'lb', icon: 'lb', label: 'ロードバランサー'}), node({id: 'app', icon: 'vm', label: 'アプリ'})])], {title: 'VPC 10.0.0.0/16'}),
  connect('user:right', 'dns:left'),
  connect('lb:right', 'app:left'),
)
```

- **`node()`** = `box({icon, iconAt: 'top', title: label, body: sub, frame: false})`。`size`（16〜96px）でアイコンの大きさ、`frame: true` で箱、`tone` で箱の色。例: `examples/cloud-architecture.ts`。
- **線は辺を指す**（`connect('a:right', 'b:left')`）。node の左・右・上は**アイコン**に付き、**下（`:bottom`）は名前の下**に付く。辺を書かないと中心同士を結ぶので、枠のない node では線がアイコンを貫く。
- 境界（VPC・サブネット・ゾーン・リージョン）は `group({title, dashed})` の入れ子。ゾーンを並べるときは `row([group(..), group(..)], {cols: [6, 6]})`。見出しの左にアイコンを付けるときは `icon`（見出しと同じ大きさの正方形。`title` が要る）。枠の線だけ色を変えるときは `stroke: '#7aa116'`（塗り・線幅・破線・見出しの色は `tone` のまま。暗い配色の色も書くときは `{light, dark}`）。どちらも `frame: false` とは併用不可。PowerPoint では枠の色は出るが、見出しのアイコンは出ない（箱のアイコンと同じく、後でまとめて対応）。
- 同じ枠の見た目を使い回すときは `frameStyle` に名前を付ける（`diagram({frameStyles})` か `.svg-diagram.json` の `"frameStyles"` に `{icon, stroke, tone, dashed, titleTone, header}` を書く。図のものが名前ごとに勝つ。group に書いた値がスタイルに勝つ）。例（AWS 風。アイコン名と色は例示）:
```ts
diagram({theme: 'blue', frameStyles: {'private-subnet': {icon: 'aws-private-subnet', stroke: '#00a4a6', dashed: false}}}).add(
  group([...], {title: 'VPC', icon: 'aws-virtual-private-cloud-vpc', stroke: '#8c4fff'}),
  group([...], {title: 'Private subnet', frameStyle: 'private-subnet'}),
)
```
型の注意: `frameStyle` を書いた group は解決前 `tone` が未定のため、`GroupBand.tone` は省略可能になった（`frameStyle` を書かない帯の値は変わらない。解決後は必ず入る）。
- 左右の直線が枠の見出しを横切ると、空いている曲がり位置があれば自動で折れ線になる（曲がりきれなければ今までどおり理由つきで止まる。`route` を書いた線・`branch()`・`via`・上下の線は対象外）。見出し以外の箱や node にかかると、`build` が理由つきで止まる。`route: 'elbow'` の `bend`（0〜1）で曲がる位置をずらす。
- PNG のプレビュー（既定の resvg）でも、曲がる線の矢じりは線の向きに合う（resvg は `orient="auto-start-reverse"` の終端マーカーを曲がり角で横に向けるので、描くときだけ `auto` のマーカーと、始端用の 180° 回した複製に置き換える。SVG 自体は変えない）。

#### アイコンの入手: 汎用は Iconify、公式は `add-pack`

```sh
svg-diagram icons find "load balancer" server database --set carbon --png sheet.png   # 汎用の絵（carbon は Apache-2.0）
svg-diagram icons add carbon:load-balancer-vpc=lb carbon:virtual-machine=vm
# AWS / Azure / Google Cloud / Kubernetes の公式アイコン集: 各社のサイトから zip（かフォルダ）を自分で DL して取り込む
svg-diagram icons add-pack ~/Downloads/Asset-Package.zip --prefix aws --terms https://aws.amazon.com/architecture/icons/ --accept-terms --match "Lambda|EC2|S3"
svg-diagram icons list aws                       # 入った名前（aws-lambda, aws-amazon-ec2 ...）
```

- Iconify には、AWS / Azure / GCP の**公式アーキテクチャアイコンは無い**（技術ロゴと汎用の絵だけ）。公式のものは `add-pack` で入れる。
- **公式集は各社の独自規約**で、オープンなライセンスではない。`--terms`（規約の場所）と `--accept-terms`（読んだ）の**両方が無いと入らない**。どちらも `svg-diagram.icons.json` の `packs` に日付つきで残り、`icons notice` に出る。自動ダウンロードはしない。
- 数百個あるので、`--match`（パスの正規表現）か `--all` が要る。`--list` で名前だけ確認できる（何も書かない）。サイズ違いのファイルは 48px のものを優先する。zip はシステムの `unzip` で展開する（無ければ自分で展開してフォルダを渡す）。
- 公式集のアイコンは**固定色**（`fixed`）で、グラデーションやクリップも使う。取り込み時に検査し、`<style>` / `<text>` / `<image>` / `<use>` / マスク / フィルタ / 外部参照を使うファイルは理由つきで取り込まない。図に同じアイコンを何度置いても、中の id は置く場所ごとに付け替えるので衝突しない。

### 暗い背景と透明背景（`appearance` / `transparent`）
`diagram({theme: 'teal', appearance: 'dark'})` で、暗い配色（文字は明るく、背景は暗い）で描く。トークンは明るい版と 1 対 1 に対応し（`DARK_PALETTE`）、レイアウト・トーン・文字の大きさは変わらない。明るい版の色（`#ffffff` など）を暗い版の色に置き換えるだけなので、新しいトーンに暗い版を別に書く必要はない。`raw()` の中の色はトークンでなければそのまま。
**ダークモードに追従する（`appearance: 'auto'`）**: 1 枚の SVG が、埋め込み先の `prefers-color-scheme` に追従する。図は明るい色で描かれ（背景の矩形も）、`<style>` の末尾に `@media (prefers-color-scheme: dark)` を 1 ブロック足して、**図が実際に使っている色だけ**を暗い版に替える（`svg[data-appearance="auto"] [fill="#ffffff" i] { fill: … }` の形。CSS 変数は使わない）。ルートは `data-appearance="auto"`。`transparent: true` なら背景の矩形が無く、埋め込み先の色に重なる。deck や `inlineSvg` に入れても、規則は自分の図に閉じる。`auto` を使わない図の出力は変わらない。
- JSON spec でも `"appearance": "auto"` を指定できる（既定は `"light"`）。PNG と PPTX は明るい配色で描く。`svg-diagram/spec/edge` の `lightSideOf(svg)` は `auto` の SVG から暗い配色の規則とルートの `data-appearance="auto"` を外し、空になった `<style>` を取り除く。
- Node の `renderSpec` と `renderSpecEdge` は、`auto` の SVG を両方の配色で検査する。`ok` は両方が検査を通ったときに `true` になる。同じ指摘は 1 回だけ返し、暗い配色だけの指摘には ` (暗い配色)` を付ける。
- SVG だけ。`--html` / `html: true` との併用は throw（`'dark'` を使う）。`build --dark` は `'auto'` も `'dark'` に上書きする。
- `<img src>` の追従は、ページの `class="dark"` ではなく OS / ブラウザの設定に従う。Slidev の `html.dark` に追従させたいときは `<object>` かインライン SVG にする（それでも判定は `prefers-color-scheme`）。
- `preview` / `show` / PNG（resvg）は明るい側で描かれる（resvg は `@media (prefers-color-scheme)` を評価しない）。
- **検査は明暗の 2 回**: `check` と `lint-svg`（既定の geometry でも `--engine browser` でも）は、明るい配色と暗い配色の両方で検査する。暗い側にだけ出た指摘は末尾に ` (暗い配色)` が付く（`lint-svg` は `file (暗い配色)`）。許す色も側ごとで、明側に暗い色が混ざると `off-token-color`。`transparent: true` の `auto` は、明るい側は白、暗い側は暗い版の背景の上に置かれたものとして検査する。

`transparent: true` は、背景の矩形を描かない（スライドや Web ページの背景の上にそのまま置く）。`appearance` と組み合わせられる（`HTML` 出力も同じ）。
**コントラスト検査**: `check` / `lint-svg` は、`appearance` の色（暗い図なら暗い版）で比べる。透明の図は、背景色が分からないので、**その図が想定する背景（明るい図は白、暗い図は暗い版の背景）の上に置かれたもの**として検査する（SVG のルートに `data-assumed-bg` として残る）。想定と違う背景に置くと、検査の外になる。
CLI は `svg-diagram build x.ts --dark --transparent`（図の指定を上書きする。`--stale` は無視して再生成する）。`show` / `preview` は図の指定どおりに描く（透明の図の PNG は次の段落）。
**透明の PNG**（ADR 0121）: `build --png DIR` は、透明の図（SVG のルートに `data-assumed-bg` がある図）なら、背景が透明の PNG を書く（PNG は同じ build の SVG の写し。以前は白で塗っていたので、`transparent: true` の図の PNG は白から透明に変わった）。すでにある SVG からは `svg-diagram preview x.svg out.png --transparent` で透明の PNG を書ける。`preview` の `--transparent` は PNG を塗らないだけで、`build --transparent` と違い SVG から背景の矩形を外さない。背景の矩形を持つ図は、旗を付けても不透明の PNG になる。旗なしの `preview` は、透明の図を `data-assumed-bg` の色（検査が想定する背景。暗い図なら暗い版の背景）で塗り、`wrote …` の行に ` (背景は #rrggbb で塗った。透明のまま書くなら --transparent)` を足す（透明の部分を黒で見せる画像の表示でも読めるように）。`--gray` では、その色も灰色にする。`show` / `contact` / `site --png` は今のまま白で塗る。
**色の差し替え**: `appearance: {dark: {bg: '#0b1220', text: '#ffffff', muted: '#94a3b8', accent: '#60a5fa', soft: '#1e3a8a'}}` のように、組み込みの暗い版のうち書いたトークンだけを置き換える（キーは `bg` `text` `muted` `border` `code` `danger` `accent` `soft`、値は `#rrggbb`。`accent` / `soft` はどのテーマにも効く）。コントラスト検査は差し替えた色で行うので、読めない組み合わせは `a11y-text-contrast` で出る。差し替えた色は SVG のルートの `data-palette` に残り、`lint-svg` の off-token-color の対象から外れる。
**濃い赤（danger）**: 既定の暗い版の danger は彩度の高い赤（`#f05252`。暗い背景に対し文字で 4.5:1 以上）。もっと濃い赤（`#dc2626` など）にしたいときは `danger` を差し替える。濃い赤は文字では 4.5:1 に届かないが、棒の塗りや枠は 3:1 で足りる。`bars` の `tone: 'danger'` の棒（塗り）に使う分には検査を通り、その色を文字（`caption` の `tone: 'danger'`、`em.danger()`）に使うと `a11y-text-contrast` が出る。塗り用と文字用の色を分けてはいない（文字に使わなければ濃い赤のままでよい）。例は `examples/dark-bars-wall.ts`。
暗い版の色は `lib/tokens.ts` の `DARK_PALETTE`。全トーン × 全テーマの文字 4.5:1・枠 3:1 は `test/dark-theme.test.ts` が見る。例は `examples/dark-theme.ts`。

### 矢印の太さ（weight）

`connect(from, to, {weight: 'strong'})` は、5px の太い矢印を引く（任意の px は指定できない。「強い流れ」という意味に名前を付けたもの）。「同じ力」の 2 本を並べる、主な流れだけを強調する、といった使い方で、`line: 'solid' | 'dashed' | 'dotted'` と併用できる。`line: 'double'` は別の意味（二重線）を持つので併用すると例外になる。矢じりは線の太さに比例せず固定の大きさで、先端が箱の縁に合う。

```ts
connect('left:right', 'rope:left', {weight: 'strong', label: '100'}),
connect('right:left', 'rope:right', {weight: 'strong', label: '100'}),
connect('rope:bottom', 'note:top'),
```

`legend: 'auto'` は使った weight を「強い流れ」として凡例に足す（`legend([{line: 'solid', weight: 'strong', label: '強い流れ'}])` と手で書くこともできる）。凡例がないと `legend-missing` / `legend-incomplete` で警告する。`check` の矢印の重なり判定は、太い線ほど広い間隔まで重なりとみなす。`diagram({connectDefaults})` には weight を入れられない（個々の矢印に書く）。例: `examples/arrow-weight.ts`。

### 段の間の太い矢羽根（`blockArrow`）

縦に積んだ段（箱や group）の間に、段の区切りとして太い下向きの矢羽根を置く（ADR 0150）。並び（図の最上位の帯の並びか、`group` の子の並び）の中に、段と段の間に書く。上下の段は並びの前後の帯で、`connect` のような参照は持たない。

```ts
diagram({theme: 'blue'}).add(
  group([box({title: '集める'}), box({title: '整える'})], {title: '段 1', tone: 'c1', header: 'band'}),
  blockArrow({tone: 'c1'}),
  group([box({title: '比べる'})], {title: '段 2', tone: 'c2', header: 'band'}),
)
```

- 形: 上の辺に切り欠きのある下向きの矢羽根。高さ 32px、先と切り欠きの深さは 16px。並びの中央に置く。左右の端は 4px の格子に乗るが、先と切り欠きの `x` は幅の中央なので、幅が 8 の倍数でないとき（既定の 148 など）は格子から 2px ずれる。上下には、ほかの帯と同じ `gap` が付く（既定なら段と段の間はおよそ 64px）。
- `width`: 4 の倍数で 48 以上。既定は並びの中身の幅の 1/4 を 4 の倍数に切り下げ、96〜240px に収める（中身 900px で 224、600px で 148）。書いた `width` が並びの中身の幅を越えると例外になる。`width` を書かないときは、既定の幅を中身の幅で頭打ちにする（96px より狭い列でも止まらない。48px より狭い列では、矢羽根を group の外に出すか列を広げるよう言って止まる）。`canvas` の図では、高さ・深さと既定の幅の範囲が文字と一緒に大きくなる。
- `tone`: 段と同じトーン（`c1`〜`c6`・`accent` など）を書くと、そのトーンの**枠の色**で塗る（`group({header: 'band'})` の見出しの帯と同じ色）。既定は `muted`（`group()` の既定と同じ）。線は描かない。文字は持たず、読み上げでは飾りとして扱う（段の順は段の文字で伝える）。
- 色の見やすさ: 組み込みのトーンの枠の色は、文書の図（白地）ではどれも 4.8:1 以上で、図の部品の目安 3:1 を超える。`day: 1`・`2` の図では `muted` の枠は 1.44:1 と淡いので、`muted` 以外の `tone` を書く。`tones` で枠の色を変えたときは、白地に 3:1 以上の色にする。矢羽根の色は検査しない（`a11y-nontext-contrast` の対象外）。
- `spotlight`: 矢羽根は focus の矩形の中に無ければ薄くなる（塗りが枠の線の淡い色になる）。段 1 と段 2 を focus にしても、その間の矢羽根は薄くなるので、点けたいときは矢羽根に `id` を付けて spotlight に入れる（`spotlight: ['s1', 'arrow', 's2']`）。
- 検査 `block-arrow-alone`（警告）: 矢羽根の前か後ろに段が無い（並びの最初・最後、`group` の最初・最後の子、矢羽根が 2 つ続く）。数えるのは書いた帯だけ: 高さの無い帯（`connect`、高さ 0 の `spacer` / `raw`）と、`diagram()` が足す下書きの札（`status`）・`showTitle` / `sourceLine` の行は飛ばして数える。`group` の端の矢羽根は、group の外の段とはつながない。`day` の図（slide）では出ない。
- 図が縦に長くなるので、文書の図では `aspect-tall` に当たりやすい（段を横に並べるなら `chevron` か `row({arrows: 'between'})`）。
- 近い書き方との使い分け: 段そのものを矢羽根にしたい（段の中は見出しと一言だけ）なら `chevron(steps, {direction: 'vertical'})`。箱と箱を線でつなぐなら `connect(a.bottom, b.top, {weight: 'strong'})`（色は `tone` の 4 つだけ）。段の中に箱・group を置き、段の色の区切りを入れたいときが `blockArrow`。
- HTML では SVG の重ねで、PowerPoint では編集できるフリーフォームで描く。JSON spec にはまだ無い。例: `examples/block-arrow.ts`。

![3 つの段を色の矢羽根でつないだ図（例）](examples/out/block-arrow.svg)

### 章の頭の 1 枚

`hero()` は、章の頭に置く「大きな数字 + それを生む流れ + 一言」を 1 回で書く糖衣構文。新しいレイアウト規則は持たない（`banner()`、`row({arrows: 'between'})`、`stat()`、`caption()` を並べるだけ）。

```ts
hero({
  banner: {headline: '承認の待ち時間が 3 日から 1 日に縮んだ', tone: 'accent'},
  stat: {value: '-67%', label: '承認の待ち時間', tone: 'accent'},
  flow: [box({title: '申請'}), box({title: '一次承認'}), box({title: '決裁'})],
  caption: '差し戻しの往復をなくしたのが効いた',
  note: '出典: 社内調査(2026 年上期)',
})
```

- `flow` は `box()` だけ（`id` は `connect()` の端点になる）。`layout: 'side'`（箱が 4 つ以下の既定）は、箱の列の最後に数字を置き、矢印で「流れの行き着く先」として結ぶ。`'stack'`（5 つ以上の既定）は、数字の行を箱の列の上に置く。
- `stat` は `stat()` の `value` / `label` / `tone` / `size`（既定 `'display'`）/ `id`。`banner` は `banner()` の引数そのまま。`caption` は太字、`note` は薄い 1 行。どれも省ける（`stat` と `flow` は必須）。
- 例は `examples/hero.ts`。

### 左右の対比

`versus()` は `row({cols: [6, 6]})`、左右の `group()`、任意の共通部への `connect()` をまとめた糖衣構文。新しいレイアウト規則は持たない。左右だけなら `id` は任意で、`shared` を接続する場合は左右と共通部に `id` を付ける。

```ts
versus(
  {id: 'usual', title: 'よくある見立て', tone: 'muted', children: box({title: '利用者が慣れていない'})},
  {id: 'actual', title: '実際の原因', tone: 'accent', children: box({title: '判断材料が画面にない'})},
  {
    shared: {id: 'evidence', title: '共通して観察するもの', children: box({title: '操作ログと聞き取り'})},
    connectLabels: {left: '見立てを照合', right: '原因を裏づけ'},
  },
)
```

- **children と接続線**: `children` は箱 1 つでも配列でもよい（配列は縦に積む。`direction: 'row'` で横に等幅で並べる）。接続線は左右の枠の中央から共通部へ垂直に降り（以前は共通部の 1/4・3/4 に向かい、数 px 斜めだった）、ラベルは線の右に置く。`connectArrow: 'none'` で矢頭なし。`row()` の子には `box()` / `group()` のほか `caption()` / `banner()` などの帯も置ける（枠なしの `group()` に自動で包まれる）。
- **PNG の矢頭**: `svg-diagram preview` などの PNG（resvg）は、矢頭を線の向きに回して描く（以前は向きを無視して、下向きの線でも右向きに描いていた）。縦の直線に付けた（chip でない）ラベルは、線に貫かれないよう線の右に置く。右に置くと図の外にはみ出すときは線の左に置く。どちらにも入らない接続線のラベルは、切れて描かれる前に `check` / `build` が誤りとして止める（文字幅は推定なので、左右は図の端から 2px 内に収まらなければ図の外とみなす）。
- **帯と幅がそろう**: 枠の右端は、帯と同じ位置で 4px の格子に丸める（以前は幅だけを丸めていたので、`versus()` の右の枠が帯より最大 4px はみ出すことがあった）。
- `group()` に `gap` は無い（書くと throw）。箱の間は、入っている `row([...], {gap})`、帯の間は `diagram({gap})`。グループを並べた行の `gap` はそのまま効く。
- **12 列の行**: `row([a, b], {cols: [6, 6]})`（子ごとの幅だけを並べる。`col` を手で数えない）。`span` を各子に書く形では、`col` は前の子の次の列から自動で進む。`cols` を指定した行は、ラベルつきの接続線のために隙間が広がるとき、**同じ `cols` と `gap` の行すべて**で広がり、列の縁はそろったまま（間に空いた列がある 2 つの子を結ぶ線でも広がる）。ラベルつきの直線で上の帯の `:bottom` から次の帯の `:top` へ結ぶと、帯の間も広がる（ADR 0069 D1。広げられないときは、検査の文言に要る間隔を書く）。
- **`cols: 12` だけで子に `span` / `col` を書かない行**は、子が 12/n 列ずつを等分する（余りは前の子から 1 列ずつ。3 個なら 4+4+4）。以前は 1 列幅ずつになり、名前が縦に折れた。列をそろえたいときは、子に `span`（`span: 1` でもよい）か `col` を書く。
- **別の行の N 列目へ矢印をつなぐ**: `const top = row([...], {cols: 12, id: 'top'})` のあと `connect(a.bottom, top.col(5).top)`、`top.col(5, 6)` は 5〜6 列。`cols` のない行では N 番目の子。列の中の箱は、その端点の一部とみなされ、線が通っても重なりの警告にならない。
- **接続線の既定値**: `diagram({connectDefaults: {chip: true, route: 'elbow'}})` と `d.connect(from, to, {label})`（`d.add(connect(...))` と同じ。`chip` は `label` のある線だけに効く。線ごとに指定した値が優先）。
- **部品を組み合わせる**（ADR 0050）: `const card = styled(box, {tone: 'muted'})` は `box` の既定を決めた版（呼び出しの指定が優先、`undefined` は既定を消さない。重ねるときは先に `const` に束ねる。options が最後の引数の帯は、前に何個引数があるかを `{at}` で言う: `styled(group, {tone: 'accent'}, {at: 1})`、`styled(stat, {tone: 'accent'}, {at: 2})`。`row` / `grid` / `table` も同じ）。`rewrite(bands, when([isType('box'), within('group')], {tone: 'accent'}))` と `diagram({transform: when(isType('connect'), {line: 'dotted'})})` は、条件に合う帯の見た目だけを書き換える（`connectDefaults` の後に走り、勝つ）。書き換えられるのは tone / dashed / 文字の色 / align / line / arrow / weight / reveal / until で、文字・id・つなぐ先は変えられない。
- **ワイヤーフレームの外枠**: `diagram({wireframeDefaults: {appbar: {title, nav, right}, h, frame}})` で、全画面の上にナビが付く。画面ごとに `wireframe(root, {shell: {active: '在庫'}})`（`shell: false` で外枠なし）。構造が違うときは `shell: (content, props) => ...` で包み方を渡す。`screens()` の項目も同じ。
- **状態の一覧**: `stateRow(ラベル, 部品を作る関数, {状態: 差分 | 'loading' | 'na' | {na: 理由} | undefined}, {base, note})`。状態の漏れは型エラー。
- **表の記号セル**: `cell('通る', {mark: 'ok' | 'mid' | 'ng' | 'best'})`（○ △ × ◎ + 文字）。

新部品は「同じパターンが 3 回出たら」が原則だが、ユーザーが明示したときは例外。
既存の `day:` 図の出力が変わらないこと（回帰）を確認してから足す。

### スライド 1 枚のキャンバス（`canvas`）

`diagram({canvas: 'slide'})` は、スライド 1 枚ぶんの図を **16:9（1280×720）で、拡大縮小なしに** 描く。文字は、最小のもの（既定の 14px の role・矢印のラベル・タグ）が 24px になる倍率（1.72 倍）で全体を拡大し、余白・間隔も同じ倍率にする。高さは 720px に固定で、内容が足りなければ下を空ける。`{canvas: {width, height, minText}}` で寸法と最小文字を変えられる（`minText: 30` なら 30px 以上）。

**高さを中身に合わせる（`fit: 'content'`）**: `diagram({canvas: {width: 1280, height: 720, minText: 30, fit: 'content'}})` は、描くキャンバスを中身の高さまで縮める（下に空白の帯を残さない）。`height` は上限として働き、自動配置の図の高さの目安と、超えたときの `slide-canvas-overflow` に使う。Slidev の本文の下に置く図のように、表示する枠に合わせて縮めて見せる図に向く（キャンバスごと縮めると、空白の帯の分だけ図が小さくなる）。書かない図は従来どおり `height` で描く。pptx に書き出すと、スライドの大きさも幅 × 中身の高さになる（16:9 にしたいときは `fit` を書かない）。
**文字に合わせて広がるもの**: キャンバスの図（文字が大きい）では、手順の番号バッジ（`steps({numbered})` / `box({step})`）が見出しの文字に合わせて大きくなり（見出しの行に収まる大きさまで。本文の行には重ならない）、`swimlane` のレーン名の列は既定で `labelW: 'fit'`（いちばん長いレーン名が 1 行に入る幅。128px〜図の幅の 30%）、`quadrant` の項目名の折り返し幅も文字の大きさに比例して広がる。`curve` は軸ラベルと軸の周りの余白が大きくなり、その分だけ帯が高くなる（線を描く範囲は `height − 42` のまま）。文書向けの図（キャンバスなし）の出力は変わらない。

**文字の下限を 14px 未満に下げる（`minText` と `fontFloor`）**: 投影しない、手元・配布用の稠密な `canvas` の図（キャンバスを 1:1 で読む）に限り、`diagram({canvas: {width: 2304, height: 1296, minText: 10}})` のように `minText` を 14 未満（**最小 10**）にできる。10 未満・有限でない値・数でない値は throw する（`canvas.minText must be a number >= 10`）。これは `slide` / `fill` の「実効 12px」（縮小後の文字の下限）とは**別の層**で、`canvas` の図の、キャンバスの単位での下限である。下げるには、案件の `.svg-diagram.json` が許可する必要がある（「共通設定」の `fontFloor`）。許可がない案件では、図の `minText` が 14 未満だと throw する（`canvas: {minText: 10} is below the project's fontFloor (14). Lower "fontFloor" in .svg-diagram.json (10 at the lowest) or raise minText`）。下げた図は、出力の SVG のルートに `data-min-text="10"` が付く（`minText` が 14 以上の図、`canvas: 'slide'`、`canvas` なしの図は 1 バイトも変わらない）。`lint-svg` はこれを `font-size-too-small` の床として読む。`check` は `font-floor-lowered`（info）で知らせ、`build` は 1 行出す。縮めて見せるキャンバスの換算（2304 幅を 1280 に縮めて見せるなら、実効 10px は `minText` 約 18）は著者が行う。

| 検査 | 内容 |
|---|---|
| `slide-min-text`（warn） | `minText` より小さい文字がある。倍率で届かない、固定サイズの文字（`size` を直接指定したもの）で出る。文言の括弧に、その文字を持つ部品（`box「a」の 12px`、`connect のラベルの 14px` など。同じものは 1 度、5 つを超える分は「ほか N 件」）を挙げる |
| `slide-canvas-overflow`（warn） | 内容の高さが `height`（720px）を超える。行・文字を減らすか、図を分ける |

Node・Edge で単体の JSON spec を描くとき、canvas の原因ツリーが出力の高さ上限を超える場合は、上の帯から線の倍率を外して上限に収まる最初の配置を採る。倍率を外すと `cause-line-scale-dropped` が出る。

Edge では、原因ツリー・なぜなぜ分析の探索が要求ごとの作業量の上限を超えると、並びや経路の改善を省いた簡易描画で描き直す。SVG は `layout-budget-reached` の情報を返す。`planFigureEdge` と `planSelectedFigureEdge` は `findings` に `[layout-budget-reached]` の所見を返し、PPTX とデッキは `warnings` に簡易描画した枚の番号を返す。デッキは全体で 1 つの上限を使い、後続の枚の図（列の図を含む）の必須作業を予備に取る。探索を打ち切った枚から簡易描画になる。通常描画と簡易描画を合わせた作業量が要求全体の上限を超えると、図やデッキ全体の描画を断り、理由を `issues` に返す。デッキの断りは「デッキが重すぎて、時間内に描けない。デッキを分ける」。

`slide`（Slidev のスライドの空き寸法を実測して、`<img>` の枠に合わせる）とは別の用途で、**同時には使えない**（`slide` / `fill` と併用すると throw）。`slide` は「本文のあるスライドの中の図」、`canvas` は「図がスライド 1 枚そのもの」。`canvas` の図は表示倍率が 1 なので、`slide` 向けの縮小警告（`on-slide text is ~Npx`）は出さず、`doc-width` も見ない。例: `examples/slide-canvas.ts`。

### 図の外側の余白（`pad`）

`diagram({pad})` は図の外側の余白（px）。数なら 4 辺、`{x, y}` なら左右（`x`）と上下（`y`）で、省いた方は 20。既定 20、0 以上。`canvas`・`slide`・`fill` の図では文字の倍率が掛かる（`minText: 26` で 20 → 37px）。

- **図の左端をスライドの本文の左端にそろえる**: `pad: {x: 0}`。上下の余白は残る（箱の札 `tag` は箱の上にはみ出すので、上の余白が置き場になる）。
- **下限 4px**: 実際の余白は辺ごとに 4px 以上（倍率は掛けない）。枠の線の外側の半分と、4px の格子に乗せた箱のずれが切れないための分で、`pad: {x: 0}` でも枠の線の外側は図の端から 3px ほど内側に来る。保証するのは標準の枠の線だけで、太い飾りの線を端に置くなら `pad` を足す。
- **はみ出しの検査**: 描いたものが図の左端・上端の外に出ると、右と下と同じく `lint` の「Content overflowing declared canvas」で止まる（`left=` `top=`）。`pad: 0` で札のある箱を最初の行に置くとここで止まるので、`pad: {x: 0}` にする。
- **JSON の spec**: 文書の直下に `"pad": {"x": 0}`（`x`・`y` とも整数 0〜40、省けば 20。数の形は無い）。デッキの図も同じ。

### 文書の図の文字の倍率（`textScale`）

`diagram({theme: 'blue', textScale: 1.25})` は、文書の図の**文字だけ**を大きくする（ADR 0144 D1）。1 以上 1.5 以下（既定 1 = 今のまま）。範囲の外・有限でない値は throw。縮小して表示される場所（電子書籍の端末など）で本文を読みやすくするためのもの。

- **大きくなるもの**: 役割（`label`・`body`・`note`・`title` など）の文字すべて、矢印のラベル、箱の札（`tag`）。14px × 1.25 は丸めて 18px。文字に合わせて、アイコン・BPMN のイベントとゲートウェイの印・手順の番号のバッジ・`tree` の札・`quadrant` の項目名の折り返し幅・`routeStrip`・`terminal`・`calendar`・`geoMap` の間隔も広がる。`bars` / `plane` は `labelRole` を書かなければ `labelRole: 'note'` と同じに描く（`canvas` と同じ）。`curve` の軸のラベルも大きくなる。
- **変わらないもの**: 図の幅、図の余白（`pad`）、帯の間隔（`gap`）、線の太さ。幅 940 の図の中身の幅は 900 のまま。
- **まだ倍率に従わない部品**（14〜15px のまま）: ワイヤーフレーム（`wireframe` / `screens`）、チャットの名前、コミックの枠の文字、原因の木（`causeTree`）の「中核」の印、折れ線（`lines`）の DSL が求めるラベルの持ち上げ。これらの文字が `14 × textScale`（丸め）より小さいと、`check` が info の `doc-small-text` に部品の名前と大きさを挙げる。
- `canvas`・`slide`・`fill` の図、medium が `doc` でない図（`day: 1 | 2` の図の既定）とは一緒に書けない（throw。`canvas` の文字は `minText` で決める）。`diagram({theme: 1})` は文書の図なので書ける。
- 文書の検査（`aspect-tall`・`doc-width`・はみ出し）はそのまま効く。SVG・HTML・PowerPoint で同じ大きさの文字になる。
- **JSON の spec**: 文書の直下に `"textScale": 1.25`（1〜1.5 の数）。`canvas` とは一緒に書けない。

### 電子書籍向けのまとめ設定（`preset: 'ebook'`）

`preset` は、ほかの値の既定をまとめて決める名前（ADR 0144 D2）。`diagram({preset: 'ebook'})`、JSON の spec の `"preset": "ebook"`、`.svg-diagram.json` の `"preset": "ebook"`（案件の文書の図すべて）に書ける。

| 値 | 決めるもの |
| --- | --- |
| `'ebook'` | `width: 640`、`textScale: 1.25` |

- **値の理由**: 幅 640 は、6 インチ級の端末で幅いっぱいに表示したときの縮小が小さい幅。倍率 1.25 で本文の 14px が 18px になる。題名（`showTitle`）は入れない（本は Markdown 側で図の題名を付けることが多く、図の中にも描くと二重になる）。
- **図に書いた値が勝つ**: `width` を書いた図はその幅（`'fit'` も今どおり）、`textScale` を書いた図はその倍率。preset が決めた幅は「書いた幅」に数えないので、デッキの `fit: "fill"` は幅を探す。
- **外す**: `diagram({preset: false})`（spec は `"preset": false`）で、案件の `preset` を外して今の図に戻す。
- **効かない図**: `canvas`・`slide`・`fill` の図、medium が `doc` でない図（`day: 1 | 2` の図の既定。throw もしない）。`diagram({theme: 1})` は文書の図なので効く。知らない名前はエラー（設定ファイルはファイル名つき）。
- **案件の `preset` を読む所**: 文書の図を描く `build`、`check`（検査と `--drift --rebuild` の再生成）、`show`、`pptx`、`renderSource`（markdown・remark・図の一覧ページ `svg-diagram deck`）。デッキ（`pptx-deck`・`serve`・`site`・`slides`）は読まない。JSON の spec は、spec に書いた `"preset"` だけを見る。図に書いた `preset` は、どこで描いても効く（デッキでも）。
- PowerPoint は、図の大きさ（幅 640 × 高さ）のスライドになる（今の文書の図と同じ）。例: `examples/text-scale.ts`。

**preset で作れなくなる図**（書いた時点で例のうち 40 図ほど。文字の幅で少し変わる。`test/ebook-preset.test.ts` が種類を確かめる）:

| 種類 | 例 | 直し方 |
| --- | --- | --- |
| 幅に入らない | 4 列以上の `swimlane`、`bowtie`、`bpmn`、`mindmap`・`tree`・`causeTree`・`faultTree` の広い図、列の多い表、アイコンのある 5 段の `steps` | 図を分ける、`preset: false`、`width: 940` |
| 固定の間隔の中のラベルがぶつかる | 縦に積んだ箱の間の矢印のラベル、`plane`・グラフ・ネットワークのラベル、`timeline` の目盛り | `gap` を広げる、`textScale` を下げる |
| px で書いた大きさが足りない | 表の `headerH`、`stat` の箱、`hist2d` の大きさ | 書いた値を大きくする |

### 箱の幅を中身に合わせる（`box({fit: 'content'})`）

`box({title: '受付', body: '申し込みを受け付ける', fit: 'content'})` は、箱の幅を中身に合わせる（ADR 0144 D3）。横長の箱に短い文字が左に寄り、右が大きく空くときに使う。

- **幅**: 折り返さずに描いたときの最も広い行（題名・本文・`lines`・`note`、手順の番号とアイコンの字下げ、`tag`・`stamp`、上のアイコン、`quotes` の最も広い吹き出し）に、左右の余白（既定 20px ずつ）を足し、4px の格子に切り上げた幅。
- **既定の `row`（stretch）**: `fit` の箱はその幅で、残りの幅をほかの箱が今の `flex` で分ける。`fit` の箱の幅の上限は、全部の子で等分したときの幅で、越える箱はその幅で折り返す。全部の子が `fit` なら、まとまりを row の中央に置く。矢印のラベルのための間隔の広げ方は今と同じ。
- **`row({justify: 'center' | 'start'})`**: `fit` の幅を `width` と同じ固定の幅として使う。上限は、行の幅から間隔とほかの子の固定の幅を引いて `fit` の箱の数で割った幅で、越える箱はその幅で折り返す（図の外へ出ない。ただし、ほかの子の固定の幅だけで行を越えるときは上限を当てず、`check` が図の外へ出たことを報告する）。
- **`row({cols})`・`grid`・`areas`**: 箱はマスの中に中身の幅（マスの幅が上限）で、マスの中央に置く。
- **row の外**（縦に積んだ箱、group・列の中）: 置かれる場所の幅が上限で、中央に置く。
- `tagAt` の札は枠の中に収まる幅にする（`tagAt` の 0 と 1 は今どおり角）。幅が 1〜4px 違う `fit` の箱の並びに `layout-sibling-size` は出ない（幅は中身で決まる）。
- `width`・`flex` とは一緒に書けない（throw）。`'content'` のほかの値も throw。swimlane の段・`node()`・`steps()` には無い。
- 既定の row の `box({width})` は今どおり（stretch の row は `width` を読まない）。SVG・HTML・PowerPoint で同じ幅になる。JSON の spec の `board` の箱にはまだ無い。例: `examples/box-fit-content.ts`。

### クリックごとの段階表示

`reveal: n`（1 始まり）を付けると、その要素は n 回目のクリックから表示される。対象は下の表のとおり。未指定の要素は最初から表示される。

| reveal を受ける | 付け方 |
|---|---|
| `box` / `banner` / `stat` / `caption` | opts の `reveal`（`stat` と `caption` は最後の引数の opts） |
| `group` / `table` / `sequence` / `swimlane` / `plane` / `bars` / `image` の band | opts の `reveal`（`swimlane` は枠・手順・つなぎ線がまとめて）。`group` の子は親と自分の大きい方 |
| `row` / `grid` の子 | 各子の `reveal`（`row({reveal})` / `grid({reveal})` は throw） |
| `bars` の各棒 | データの `reveal`（消すのは `until`、置き換えは `replaces`。下記） |
| `image` の印・文字・重ねた部品 | 各 `marks` / `labels` の `reveal` / `until`（絵の band の値との**遅い方**の reveal、早い方の until。絵より先には出ない） |
| `versus` の左・右・共通部 | 各 part の `reveal`（枠と中身。共通部への矢印は両端の大きい方） |
| `quadrant` の band | opts の `reveal` / `until`（項目・矢印は図と一緒。項目単位の reveal はない。項目の id は図の段階で `connect` に出る） |
| `chevron` / `funnel` / `cycle` / `venn` / `concentric` / `emblem` / `valueChain` の band | opts の `reveal` / `until`（各項目の id は図と同じ段階で `connect` に出る） |
| `wordart` の band | opts の `reveal` / `until`（`id` は図と同じ段階で `connect` に出る） |
| `plane` の `points` / `lines` / `paths` / `dims` / `labels` | 要素の `reveal`（点のラベルは点と一緒）。未指定は plane 自身と、`id` で指した点の大きい方（座標で指した端点は 0）。端点より早い明示は警告 |
| `connect` / `branch` | `reveal`（未指定は両端の大きい方） |
| `blockArrow` | opts の `reveal` / `until`（下の段と同じ値を書けば、段と一緒に出る） |
| **受けない** | `legend` / `spacer` / `raw` / `pyramid` / `curve` / `wireframe` / `screens` / `stateMatrix` / `row` / `grid` / `iconRow` の opts。`reveal` を渡すと構築時に throw する |


```ts
const summary = box({id: 'summary', title: '概要'});
const detail = box({id: 'detail', title: '詳細', reveal: 1});

d.add(
  row([summary, detail]),
  connect(summary.right, detail.left), // 両端の reveal の大きい方（ここでは 1）
  bars([
    {label: '導入前', value: 76, reveal: 2},
    {label: '導入後', value: 31, reveal: 3},
  ], {max: 100, unit: '%'}),
);
```

#### 段階で消える・置き換わる（`until` / `replaces`）

`until: n` を付けた要素は、n 回目のクリックで消える（`reveal` から `until` の手前の段階だけ表示される）。`reveal` を受ける要素と同じ場所に書ける（`box` / `banner` / `stat` / `caption` / `group` / `table` / `sequence` / `swimlane` / `plane` / `bars` の band、`row` / `grid` の子、棒のデータ、`connect`。`plane` の中の点・線などは受けない）。`until` は `reveal` より後でなければ throw する。`group` の `until` は子も一緒に消し、`connect` は未指定なら両端のうち先に消える方に合わせて消える。レイアウトは全段階で共通なので、消えた要素の場所は空いたまま残る。

棒を別の棒に置き換えるときは、データに `replaces: '<前の棒の id>'` と `reveal` を書く。新しい棒は前の棒と同じ行（縦棒なら同じ列）に入り、前の棒はその `reveal` の段階で消える（`until` を自分で書く必要はない）。前の棒より後ろに書き、`stack` とは併用できない。同じ場所に重なる 2 本は同時に表示されないので、重なりの検査から外れる。例は `examples/reveal-replace.ts`。箱の置き換えは、消す箱に `until`、出す箱に `reveal` を同じ値で書く（別の場所に並ぶ）。

`group` の子は親と自分の大きい方を継承する。`connect` は未指定なら両端の大きい方になり、端点が `row#N` の場合はその列の子を使う。端点より早い `reveal` を明示した矢印は警告になる。

build は通常の最終形 `name.svg` に加え、段階表示を使う図だけ `name.reveal0.svg`（クリック前）から `name.revealN.svg`（累積）までを生成する。全ファイルは同じレイアウトとキャンバス寸法で、段数を減らして再 build すると古い段階ファイルは削除される。`check --drift` は全段階を再生成して比べ、残った古い段階ファイルも報告する。`doc-orphan-svg` は `*.revealN.svg` を数えない。スライドの高さ計測（`slide-budget`）は `name.svg` でも `name.revealN.svg` でも同じ値になる。

## 数式

`math(tex, opts)` は TeX の数式を 1 つの部品として置く。MathJax（tex → svg、ブラウザ不要）が式を**輪郭（`<path>`）**に変換するので、SVG は自己完結で、フォントがなくても、`<img>` でも、どのビューアでも同じ見た目になる（`<text>` も `<foreignObject>` も使わない）。変換は `math()` を呼んだときに 1 回だけで、MathJax は最初の `math()` で読み込まれる（数式のない図は読み込まない）。

```ts
math(String.raw`\int_{-\infty}^{\infty} e^{-x^2}\,dx = \sqrt{\pi}`, {role: 'stat', alt: 'e の -x 二乗乗を全実数で積分すると √π'})
```

- **日本語は `\text{…}` の中に書く**: 分数の分子・分母、上付き・下付きにも使える（`String.raw`\frac{\text{効果額}-\text{研修費用}}{\text{研修費用}}\times 100``、`(1+r)^{\text{経過年数}}`）。日本語の語は輪郭でなく `<text>`（1 語 1 要素、文字の大きさは `role` のまま、`textLength` で幅を 1 字 = 1 em に固定）で描くので、フォントが違っても式の幅は変わらず、`diff --text` / `check --covers` / `--fidelity` は語として読める。書体は図の他の文字と同じ。上付きは約 70% の大きさになる（TeX の標準）。半角の英数字は MathJax の字形（輪郭）のまま。ADR 0040。
- バックスラッシュが残るよう **`String.raw`** で書く。`\frac` `\sqrt` `\sum` `\mathbf` `\begin{pmatrix}` など MathJax の標準パッケージ一式が使える。
- 大きさは文字の `role`（既定 `'body'`。`'banner'` `'stat'` `'display'` など）で決まり、`fill` モードでは他の文字と一緒に拡大される。段落中の式のように分数や和の添え字を小さく組むときは `inline: true`。
- `align`（`'center'` 既定 / `'left'` / `'right'`）、`tone`（`'text'` 既定 / `'accent'` / `'muted'` / `'danger'`）、`id`（`connect` の端点にできる）。`reveal` は付けられない。
- 使えない TeX は throw する: 読めない式（閉じていない `{`、未定義のコマンド）、絵文字など MathJax のフォントになく幅を決められない文字（日本語は `\text{…}` に書ける: 下）、式番号と相互参照（`\tag` `\ref` `\eqref`。同じく caption で。`\label` は無視される）、列より幅が広い式。式は赤字で図に残らない。`fill` モードでは、列に収まる範囲までしか拡大しない（`canvas` は倍率が決まっているので、収まらなければ throw する）。
- 許可リスト方式のパッケージだけが使える。`\href` `\style` `\class`（属性を図に直接書き込む）、`\color` `\textcolor` `\bbox` `\mmlToken` の色（テーマ・暗色・spotlight に追従しない）、`\unicode` は使えない。出力に属性・リンク・独自の色が混じる式（`\rule` を含む）や、MathJax のフォントにない字（`\upalpha` など）は throw する。色は `tone` で付ける。
- `\def` `\newcommand` は、その `math()` の中だけで効く（次の式にも別の図にも漏れない）。
- MathJax は任意の peer 依存。数式を使う案件で `pnpm add mathjax-full` する（初回の変換に数秒かかる）。
- `alt` の既定は TeX のソースそのもの。読み上げ向けに言葉で書くのが望ましい（`examples/math-formula.ts`）。

## 文書と図の整合（`check --docs`）
`svg-diagram check --docs docs --svg-dir docs/assets/diagrams/svg --src-dir docs/diagrams` は、Markdown の画像参照と、図のソースを突き合わせる。
- 参照先の SVG がない（`doc-image-missing`、エラー）、代替テキストが空・155 文字超（`doc-alt-empty` / `doc-alt-long`）、どの文書からも参照されていない SVG（`doc-orphan-svg`）、参照されている SVG に対応する図のソースがない（`doc-svg-no-source`。ソースを消して SVG だけ残った静的な絵は `--drift` の対象にならず古くなるので、ここで見つける。ソースは `--src-dir`、なければ `./diagrams`、それと SVG の `<metadata>` に記録された生成元から探す。手描きの絵などは `.svg-diagram.json` の `accept` で許容する）。`![alt](images/x.png)` の PNG 参照も見る: ファイルがない（`doc-image-missing`）、同じ名前の図のソース（`--src-dir`）も SVG（`--svg-dir`）もない（`doc-png-no-source`）、参照された PNG と同じフォルダにある、どこからも参照されていない PNG（`doc-orphan-png`。文書を絞ると行わない）。
- **孤立した画像**（`doc-orphan-png` / `doc-orphan-svg`、ADR 0142。文書を絞ると行わない）: 文書が参照している画像（PNG・JPG・SVG）があるフォルダと `--svg-dir` の直下にある PNG・JPG（`.png` `.jpg` `.jpeg`。大文字小文字は問わない）のうち、どの文書からも使われていないものを報告する。
  - 「使われている」に数える書き方: `![alt](x.png "題")`・`![](<my file.jpg>)`・`#…` / `?…` の付いたパス、参照形式（`![a][id]`・`![id][]`・`![id]` と、それが使う `[id]: x.png`）、リンクの先（`[![](thumb.png)](full.jpg)`）、`<img src>`（複数行でもよい）、`<source srcset>`。コードブロックと HTML コメントの中、使われていない `[id]:` の定義は数えない（同じ `id` の定義は最初のものが効く）。参照されている SVG が `<image href>` で読む画像も使われている。`annotate` で作った SVG が参照されていれば、その元画像（JSON の `image`）も使われている。
  - 参照されている SVG の隣にある同じ名前の PNG（`build --png` の写し）も、文書が PNG を参照していなければ報告する（SVG に置き換えたあとに残った古い PNG を見つけるため）。段階表示のフレーム `x.revealN.png` は、`x.png` が参照されていれば使われている。写しを配布に使うなら、写しを `build --png DIR` で別のフォルダに書き、そのフォルダを下の `docImages.keep` で外す。
  - `.ts` の図が `image('./shot.png')` で読む画像は、SVG に埋め込まれるので文書からは使われない。SVG と同じフォルダに置くと報告されるので、図のソースの隣に置くか `docImages.keep` で外す。ページ自身のフォルダやリポジトリの直下（`README.md` が `logo.svg` を見せるとき）も走査の対象になる。
  - **意図して置いている画像を外す**: `.svg-diagram.json` に `{"docImages": {"keep": {"images/qr-*.png": "印刷の版下から使う QR コード"}}}`。パターンは `.svg-diagram.json` のあるフォルダからの相対パス全体と照合する（`*` `?` は 1 つのフォルダの中、`**/` は 0 個以上のフォルダ。ファイル名だけでは当たらない。設定のフォルダの外は `../shared/x.png` のように `../` で書く）。当たった画像は info になり、理由が出る（`--map` の表にも出る）。どの画像にも当たらないパターンは `doc-images-keep-unused`（info）で知らせる。ルールごとの `accept` も `doc-orphan-png` / `doc-orphan-svg` に効く。
- **PNG から SVG への置き換え忘れ**（情報 `doc-png-has-svg`、`--verbose`）: PNG を参照しているのに、同名の SVG（PNG の隣、または `--svg-dir`）もあるとき、書き換える参照（`![](../svg/x.svg)`）を示す。PNG が消えて `doc-image-missing` になるときも、同名の SVG があれば同じ案を添える。PNG を残す意図（EPUB 用など）なら `accept` で許容する。書き換えは手か、`sed` で。
- 図に `notes` があるとき、画像の直後の**番号つきリスト**（`1. **題名**：本文`）と、題名・本文が一致するか（`doc-notes-mismatch` / `doc-notes-missing`）。図と文書の**二重管理**で、片方の直し忘れを見つける。
- **図番号と本文**（警告）: キャプション `図N-M`（代替テキスト、または画像の前後の行の**行頭**）が章内で 1 から連番か・重複や順序の入れ替えがないか・章番号がファイル名の章（`03-x.md` / `ch3.md`）と合うか（`doc-fig-number`）、本文の `図N-M` が、この文書にない図を指していないか（`doc-fig-ref-missing`。別の章への参照とコードブロックは見ない）、代替テキストが `image` / `図` / ファイル名のままでないか（`doc-alt-placeholder`。空は従来どおり `doc-alt-empty`）、図の下の注釈の番号が 1 から順か（`doc-notes-number`）。
- **一章だけ検査する**: `--docs` は**ディレクトリでも .md ファイルでもよく、何度でも**書ける（`--docs A.md B.md dir` のように空白で並べてもよい。後ろの .md とディレクトリはすべて文書で、図のソースではない。.ts / .mjs 以外をソースに渡すと分かるエラーで終わる）。`--only 'docs/03-*.md'`（繰り返し可。`**` はフォルダをまたぎ、`*` `?` は 1 階層内。カレントからの相対パスかファイル名に合わせる）で、対象のページを絞る。**絞ったとき（.md 指定または `--only`）は、孤立 SVG（`doc-orphan-svg`）の検査をしない**（全ページを見ないと「参照されていない」とは言えないため）。その旨を 1 行出す。全体を見るときは、ディレクトリだけを指定する。
- `--map` で、図 / 図のソース / SVG / 使っている文書の**対応表**（Markdown）を標準出力に出す（参照のない SVG は「（参照なし）」）。手で書いた表の代わりに貼る。注釈の文は `svg-diagram notes <ソース>` で出せる（複数の画面に注釈があれば `<!-- 画面 N -->` で区切る）。
- **図に書いた数値・語が本文にあるか**（`--fidelity`、警告 `doc-fidelity-missing`）: 図の `<text>` にある**2 桁以上の数値と英数字の語**が、その図を参照する文書のどこにも書かれていないものを挙げる（`1,240` と `1240`、全角と半角、大文字小文字は同じとみなす。`30` は `300` の一部とみなさない）。`--base REF` を付けると、文書の REF 時点の版に書かれていた語も「書かれている」とみなす（本文を書き直したあとに図だけが古い、を見分けるため）。出版物で「本文にない数値・用語を図に載せない」運用に使う。
- text ではページの行に受け入れ済みの件数を添える。既定では警告（`⚠`）と参考（`ℹ`）の詳細を表示し、`--verbose` ではその後に受け入れ済み（`◦`）の詳細も表示する。詳細行には規則 ID の前に `ファイル:行` を表示する（行番号がなければファイル名のみ）。`--format json`（機械可読）、`--format github`（PR の注釈 `::warning file=…,line=…`）も使える。

## ルールの説明・ベースライン・SARIF（`check`）
- **ソースが読み込めない・`define()` やレイアウトで例外が出るとき**: 失敗したファイルの `✗` の行を出し、**残りのファイルも検査して**、最後に `N 件中 M 件が検査できなかった` を出す。exit は 1（`--strict` なしでも）。位置が検査したソース内なら `✗ src/a.ts:12:5: <メッセージ>`、別ファイル内なら `✗ src/a.ts: src/_parts.ts:12:5: <メッセージ>`、位置が分からなければ `✗ src/a.ts: <メッセージ>` になる。スタックも見るには `SVG_DIAGRAM_DEBUG=1` を使う。`--drift --rebuild` と `--docs --src-dir` の中で読み込めないソースも同じ扱い。
  知らない接続先や見つからない画像など、部品に起因する例外は、その部品を作った呼び出しの行・桁を示す。`spotlight` に知らない id を指定した場合など、部品にひも付かずスタックからも位置が分からない例外は、`diagram()` を呼んだ行・桁を示す。
  `throw 'x'` のように `Error` 以外の値を `define()` やレイアウトで投げると `check` と `build` の `✗` の行に、`raw({draw})` の `draw` 内で投げると `build` の `✗` の行にメッセージが出る。ライブラリから呼ぶ場合は `Error` に包まれて届く。
- **`build-error` の位置**: `--format json` では `findings` の `error` に、検査したファイル内の位置なら 1 始まりの `line` / `column` が入る。別ファイル内の位置なら `location: {file, line, column}` が入り、指摘の `file` は検査したファイルを指す。同じソース内の外側の呼び出しは `via: [{line, column}]` に内側から最大 5 件入る。`--format github` は `line=` / `col=` を、`--format sarif` は `region.startLine` / `region.startColumn` を、誤りがあるファイルに付ける。どちらも位置が別ファイルにあるときは、メッセージの先頭に `src/a.ts: ` のように検査したソースの名前を付ける。
- **`layout` の位置**: 重なりやはみ出しなどのレイアウトの誤りにも、部品を作った呼び出しの位置が付く（text では `✗ <ソース>:` の下の各指摘に `ファイル:行:桁` を付ける）。重なりの相手の位置は JSON の `related` と SARIF の `relatedLocations` に入る。`appearance: 'auto'` で暗い配色だけに同じ文言の誤りが複数の部品で出る場合、位置を捕捉する `check` は部品ごとに報告し、捕捉が無効な場合は 1 件にまとめる。
- **規則の指摘の位置**は対象の部品を作った呼び出しを指し、図の幅や密度など全体を調べる場合は `diagram()` を指す。対象の部品に位置がなければ `diagram()` を指す。色の組などでまとめる規則は、最初の部品を指し、ほかの部品の位置を JSON の `related` と SARIF の `relatedLocations` に最大 10 件出す。矢印のコントラスト不足は最初に該当する矢印の色で 1 件出し、同色の矢印の位置を付ける。警告と参考の text 出力では、規則 ID の前に `ファイル:行:桁` を表示する。JSON と SARIF では受け入れ済みの指摘にも位置が付く。
- `svg-diagram check --rules` はルール ID の一覧、`svg-diagram check --explain edge-crossings` は 1 つのルールの意味と、`accept`（案件全体は `.svg-diagram.json`、1 つの図は `diagram({accept})`）の書き方を出す。
- **図ごとの出力**: text では警告と受け入れ済みの件数を別々に表示し、既定ではエラーと警告の詳細を出す。`--verbose` では警告（`⚠`）、参考（`ℹ`）、受け入れ済み（`◦`）の順に表示する。受け入れ済みの行は `◦ [規則 ID] 受け入れ済み: 理由` の形になる。`--format json` では受け入れ済みの指摘に `accepted` が入り、許容の理由か `ベースライン済み` を読める。spec の描画結果でも `findings` の `accepted` で受け入れの理由を読める。
- **ベースライン**: 警告が多い案件に段階導入する。`check --write-baseline .svg-diagram.baseline.json diagrams/*.ts` で今ある警告を記録し、以後 `check --strict --baseline .svg-diagram.baseline.json diagrams/*.ts` は、**記録にない新しい警告**だけを失敗にする（記録済みは info になり「ベースライン済み」と添える）。照合はファイル・ルール・メッセージで、行番号は見ない。エラーはベースラインに入らない。
- `--format sarif` は SARIF 2.1.0 を標準出力に出す（GitHub Code Scanning などへ）。各結果の `partialFingerprints` にはベースラインと同じ指紋が入る。受け入れ済みの指摘には `suppressions` に理由が入り、`accept` は `inSource`、ベースライン済みは `external` になる。
- **つながりの検査**（`graph-orphan-node` / `graph-disconnected`）: 矢印が 3 本以上ある図で、`id` を持つ箱がどの矢印にもつながっていない、または矢印が互いにつながらない 2 つ以上のかたまりに分かれていると警告する（行・列を端にした矢印は、その中の箱を含む。矢印のある `steps()`・`row({arrows: 'between'})`・`chevron()` の段は、どれかに矢印が付いていれば 1 本の線としてつながっているとみなす）。注記の箱は `id` を付けなければ対象外。意図した形なら `accept` に理由を書く。
- **TOC の図の検査**（`toc-ude-count` / `toc-parts` / `toc-no-desired-result` / `toc-source-has-cause` / `toc-chain-only` / `toc-orphan` / `toc-cycle-undeclared`、NBR・TT・PRT・FRT の `toc-nbr-*` / `toc-tt-unit` / `toc-prt-*` / `toc-obstacle-phrase` / `toc-mirror` / `toc-injection-to-obstacle` / `toc-role-indistinct` / `toc-legend-suggested`）: `causeTree(..., {tree: 'crt' | 'frt' | 'prt' | 'tt' | 'nbr'})` と種類を書いた図だけが対象（書かなければ何も検査しない。`relationDiagram` / `pdpc` は対象外）。`crt` の UDE が 5〜10 個の外（部分図なら `accept` で許容）、`crt` に `root` が無い・`frt` に `injection` か `de` が無い・`frt` に `root` がある、`root`（crt）/ `injection`（frt）/ `precondition` に入る矢印がある、`crt` / `frt` が分岐も合流も AND も無い 1 本鎖、どのリンクにも出てこない実体、`back: true` の戻り・`kind: 'blocks'` を除いた因果の辺に循環が残るのに戻りの矢印に `back: true` が付いていない（`toc-cycle-undeclared`。配置が戻りとして扱った矢印を名指しする）。数える辺は `back` と `kind: 'blocks'` を除く。既定は info（`check --verbose`）で、`diagram({tocCheck: 'strict'})` の図だけ warn（`check --strict` が落ちる）。`layoutCheck` とは別の指定で、描画は変わらない。
  - `nbr`: `toc-nbr-parts`（`trim` か `ude` が無い）、`toc-nbr-no-tipping`（`tipping` を通らずに、原因を持たない実体から `ude` へ至る因果の道がある。たどるのは因果の辺だけで、`blocks` と `back` は通らない）、`toc-nbr-tipping-not-and`（`tipping` が AND の結果でない）、`toc-nbr-trim-too-late`（`trim` の `blocks` が、転換点より結果側を断つ。転換点そのものを断つのは可）。`toc-source-has-cause` は `nbr` の `injection` と `trim` にも効く。
  - `tt`: `toc-tt-unit`（AND の結果が、ニーズ（`need` または `precondition`）と行動（`action`）の両方を原因に持たない。OR は単位でないので対象外）。
  - `toc-role-indistinct`（情報）と `toc-legend-suggested`（情報）は、`tree` を書いた図で root / goal / start が見分けにくい・凡例の指定がないときの案内（`roleTags: true`、`legend: 'auto'`）。`check --strict` は落ちない。`legend: false` と書けば後者は出ない。
  - `prt`: `toc-prt-bottom-not-action`（中間目標の鎖の底、つまり入る辺に `io` が無い `io` に、`action` がつながっていない。障害は入る辺の無い節で書くことが多いので、「入る辺が無い節」では見ない）、`toc-prt-one-to-one`（`io` が 2 つ以上で、障害と中間目標が全部 1 対 1 だけ）、`toc-obstacle-phrase`（障害のラベルが「ない」「無い」「不足」で終わる。末尾の句読点・閉じ括弧は除く。**常に info**で、`tocCheck: 'strict'` でも warn にならない。日本語の文末の判定なので偽陽性は `accept` で外す）。
  - `frt` + `mirrors`: `toc-mirror`（`mirrors` の id が UDE でない・UDE に対応する望む結果が無い・同じ UDE を複数が `mirrors` している、の 3 つを 1 つの規則で。部分図は `accept` で理由を書く）。

- **原因分析の図の検査の重大度**（`diagram({rcaCheck: 'strict'})`）: 故障の木・IS/IS NOT・なぜなぜ・ボウタイの検査（ADR 0025 / 0026）を warn にする。既定は info。`tocCheck` / `layoutCheck` とは別に指定でき、絵は変わらない。検査は図ごとに足してある（故障の木・IS/IS NOT・なぜなぜ・ボウタイ。下に規則を並べる）。
  - 故障の木: `fta-gate-one-input`（AND / OR / vote の入力が 1 つ）、`fta-vote-degenerate`（k が 1 か入力の数。OR / AND と同じ）、`fta-top-is-leaf`（頂上にゲートが無い）、`fta-undeveloped-left`（展開していない事象が残っている。常に info）、`fta-single-point`（単独で頂上を起こす事象がある。常に info）。
  - IS/IS NOT 表: `isisnot-no-isnot`（IS NOT が空の行）、`isisnot-no-distinct-at-all`（「違い」が 1 つも無い）、`isisnot-no-hypothesis-stands`（説明できない行が 0 の仮説が無い。常に info）。
  - なぜなぜ分析: `whywhy-no-root`（真因の無い鎖）、`whywhy-measure-without-root`（真因が無いのに対策がある）、`whywhy-single-chain`（鎖が 1 本だけ。常に info）、`whywhy-dig-below-root`（真因の下を掘っている。木のみ・常に info）。
  - ボウタイ図: `bowtie-barrier-missing`（バリアが 1 つも無い脅威・結果）。
  - マンガ（`comic`）: `comic-cast-similar`（`cast` の 2 人の内蔵の顔が全項目で同じ）、`comic-bubble-wide`（ふきだしの文が全角 11 字より広い）、`comic-orphan-line`（最後の行が 2 字以下）、`comic-follower-split`（穴の後ろの短いひらがなが穴から切れている）。データの誤りと配置の誤り（話し手が舞台にいない、ふきだしが頭の上の帯に積みきれない、しっぽが口を向かない ほか）は規則名つき(`[comic-…]`)の問題として `check` が止める（ADR 0074）。

## 表記・数値の整合と差分だけの検査（`check`）
- **表記の揺れ**（`term-variant`）: 1 つの図の中で、同じ語が `ユーザ` / `ユーザー`（末尾の長音）や `API` / `Api`（大文字・大小混在）のように揺れていると警告する。`Server` と `server` のような文頭の大文字だけの差、数字や `-` `_` を含む ID は見ない。
- **用語集**（`term-avoid`）: `.svg-diagram.json`（または `diagram({terms})`）に `"terms": {"ユーザー": ["利用者", "ユザー"]}` と書くと、右の語が図に出たとき「ユーザーに統一」と警告する（用語集が決めている揺れは `term-variant` で二重に出さない）。
- **表の合計**（`table-sum-mismatch`）: 表の「合計」「小計」「計」の行・列が、並ぶ値の和と合わないと警告する（小計をはさんだ合計、`%` の丸めは許す）。`table-share-not-100`: 「構成比」「割合」の列が、合計行なしで 100% にならないとき。
- **`--changed[=REF]`**: 図のソースと一緒に使うと、変わったものだけを検査する。ソース自身・`import` しているファイル・（`--drift` のとき）コミット済みの SVG のどれかが、作業ツリーと REF 以降のコミットで変わったもの。REF の既定は `origin/main`（なければ `main`）との共通祖先で、`.svg-diagram.json` が変わったときは全部を検査する。変わったものがなければ何も検査せず終了コード 0。編集中の速い確認と、図が多い案件の PR の検査に。

## 表と図の突き合わせ（`check --covers`）
`svg-diagram check --covers table.md --svg-dir svg diagrams/flow.ts` は、本文の Markdown 表（または CSV）を図に置き換えたとき、表のセルの文字列が図の `<text>` に残っているかを調べ、欠けたセルを `covers-missing`（警告）で一覧する。
- 全角/半角・大文字小文字・空白・句読点・桁区切りの違いは無視する（`ＡＢＣ１２３` = `abc123`、`1,200 円` = `1200円`）。
- 数値は数値として比べる（`30` は `300` の一部とみなさない。`3.5` と `35` は別）。
- Markdown は見出し行と `|---|` の行がある GFM の表を読む（外側の `|` は省略可、コードブロックの中は読まない）。CSV は引用符の中のカンマ・改行・`""` を扱う。表が見つからなければ終了コード 2。
- セルがそのまま見つからなければ、固有名詞と数値のトークン（英単語、カタカナ語、漢字 2 字以上の語、数値）で判定し、欠けたトークンを示す。ひらがなの助詞や言い換えでは警告しない。
- ソース（`.ts`）は、`--svg-dir`（既定 `./svg`）の生成済み SVG を読む。`.svg` を直接渡してもよい。

## 図の違いの説明（`--rebuild`、`diff`）
### ズレ検査を速くする（`check --drift --rebuild`: 並列とキャッシュ、ADR 0038）

数百枚の図でも待たないように、`--rebuild` は次の 2 つをする。出力は、どちらも使わない場合（`--jobs 1 --no-cache`）と 1 文字も変わらず、引数の順に並ぶ。
- **並列**: 子プロセスに図を配る（`--jobs N`。指定しなければ、空いているコアの数（最大 8）で、1 つの子に 8 枚以上が回る数まで。小さい図が多いと子の起動（約 2 秒）のほうが高くつくため。足りなければ順番に処理する。`1` でも順番）。時間のほとんどは配置と経路探索（`layered-route` / `polyline-metrics` / `graph-layout` で計った時間の約半分）で、1 つの関数が支配していないので、プロセスを増やすのが効く。
- **キャッシュ**: 再生成がコミット済みの SVG と一致した（成功した）ときだけ、`./.svg-diagram-cache/`（`--cache-dir DIR` で変更。中身は `.gitignore` で自分を除外）に残す。次の実行で、鍵と、ビルドが読んだファイルがすべて同じなら、再生成を飛ばす。**鍵**: ソースと import 先の内容、コミット済みの SVG（と reveal）の内容、`<metadata>`、ツール自身のコード（`lib/` 全体）と依存パッケージ・Node の版、解決した `.svg-diagram.json`、`fc-list` のフォント一覧と `SVG_DIAGRAM_*` 環境変数。**ビルドが読んだファイル**: 絵、アイコンの定義、フォントなど、鍵に入らないものは、読んだ内容のハッシュと「あるか」を記録し、1 つでも違えば飛ばさずに再生成する。失敗はキャッシュしない。`import()` を変数で組む図と Chromium 計測（`SVG_DIAGRAM_MEASURE=chromium`）はキャッシュしない。**飛ばしたくないとき**は `--no-cache`（CI で毎回確かめるなど）。

`check --drift --rebuild` は、再生成した SVG が違うとき、**何が変わったか**を示す（メタデータのみ / 不可視の下地 / 文字の移動 / 図形の増減 / キャンバスの大きさ）。
「見た目は変わらない。再生成してよい」か「見た目が変わる。再生成して、目で確かめる」かが分かる。`<metadata>` に残した `today`（`gantt` の `today: 'auto'`）と `noSourceLine`（`build --no-source-line`）も読んで、同じ条件で作り直す。`pnpm golden` は、`examples/out/` の SVG が、今のコードの再生成と一致するかを調べる。

## 日本語の折り返し（`diagram({wrap})`）
**既定の折り方**: `wrap` を書かない図は、文章の箱（box・表・グラフの文字・キャンバスなど）を `'bunsetsu-soft'` で折る（ひらがなを前の語に付けて文節で折り、収まらない図は `'phrase'` に戻る。既定のときは `wrap-fell-back` を出さない）。木の図・フロー図の箱（tree・mindmap・causeTree・stateDiagram・faultTree・bowtie・decisionLadder・cloud・swimlane / bpmn・classes・discussion など）は、既定では今まで通り `'phrase'` で折る。`wrap` を書けば、どちらもその折り方になる。

ラベルは文節に近い単位で折り返す（`wrap: 'phrase'`）。**カタカナの連続**と**漢字の連続**は 1 語として扱い、「アプリ」が「ア / プ / リ」に割れない。英数字の連続は以前から割らない。折り返したあと、行末が「・」で次の行が英数字の語で始まるときは、「・」の前の語（と開き括弧）を次の行へ移す（「JDK・ / Python」が「JDK・Python」になる）。次の行に入りきるときだけ移すので、行がはみ出すことも、行が増えることもない。書いた改行はまたがない。禁則（行頭に句読点・小書きかな、行末に開き括弧を置かない）はそのまま。語が 1 行より長いときだけ、その語を 1 文字ずつ折る。従来どおり 1 文字ごとに折るなら `diagram({wrap: 'char'})`。外部の分かち書きライブラリは使わず、文字種で決める簡易な方式（ひらがなの中の助詞では切らない）。`'phrase'` と `'char'` は辞書を持たず、`'bunsetsu'` も形態素解析（`Intl.Segmenter`）は使わない（ICU の版で切れ目が変わり、出力が環境で変わるため）。

日本語の長い文を**文節で**折るなら `diagram({wrap: 'bunsetsu'})`。ひらがなは直前の文字（漢字・カタカナ・英数字・ひらがな）に付き、折るのは「ひらがなの直後で、次がひらがな以外（漢字・カタカナ・英数字・記号）」のときと、`、` `。` の後だけ（「評価されるため / 仕掛りが」）。禁則・1 文字だけの最終行の直し・単位が 1 行より長いときの文字ごとの折り返しは `'phrase'` と同じ。`tree` / `mindmap` / `causeTree` / `stateDiagram` などの箱は、最も長い単位に合わせて広がる（`maxNodeW` の 1.5 倍まで。`maxNodeW` は語を割らない範囲での目安になる）。`wrap` は図全体の指定で、帯ごとには変えられない。既定の折り方は上のとおり。

**カタカナの語を割らない（`keepWords`）**: 箱が最長の語より狭いと、`phrase` でも「コンテキス/ト」と割れる（語が 1 行より広いと、文字単位に戻すため）。`diagram({keepWords: true})`（`.svg-diagram.json` の `"keepWords": true` で案件全体にも書ける）は、箱を**最長のカタカナの語より狭くしない**（内側の幅で 240px まで。それより長い語は割れる）。`causeTree` / `tree` / `mindmap` / `faultTree` / `stateDiagram`（円のノードを除く）/ `bpmn` の task に効く。`cloud`、枠が先に決まる `chevron` / `cycle` / `swimlane` には効かない。`maxNodeW` を書いた図にも効く。幅に収まらないときは、語を守る試行（狭める → 折る）を先に全部試し、それでも収まらなければ、語を守らない試行（従来と同じ）に戻る（割れは `text-mid-word-break` が報告する）。既定は off で、書かなければ何も変わらない。

**文節で折る、収まらなければ従来に戻る（`wrap: 'bunsetsu-soft'`）**: 狭い箱で「確/かめられる」「育てら/れる」のように、ひらがなの手前で行が割れるのは、`wrap: 'bunsetsu'`（ひらがなを直前の文字に付けて、文節で折る）で防げる。ただし文節の単位は長いので、密な図は 940px に収まらず build が止まる。`'bunsetsu-soft'` は、まず `bunsetsu` で配置し、**収まらない図だけ**従来の折り方（`phrase`）で配置する（止まらない。`check` が情報 `wrap-fell-back` で、従来の折り方にしたことを知らせる。図を 2 枚に分ける・文言を短くすると文節で折れる）。`.svg-diagram.json` の `"wrap": "bunsetsu-soft"` で案件全体に効く（図の `wrap` が優先）。図の中に収まらない帯が 1 つでもあると、その図は全体が `phrase` になる。

### 画像（PNG）を図に置き換えるとき: 原画の語が残っているか

`check --covers` は表だけでなく、**1 行 1 語の CSV** も受け付ける。PNG の原画を画像が読めるエージェント（または人）が読み、見えた語を 1 行 1 語の CSV に書き出して、新しい図と突き合わせる。

```
# 原画の語（崩れた字は見えたまま書く。そのほうが差が出る）
echo '効果額' > words.csv; echo '研修費用' >> words.csv
svg-diagram check --covers words.csv --svg-dir svg diagrams/formula.ts
```

欠けた語は `covers-missing`（警告）で出る。原画の読み間違い（書き起こしの誤字）と、図に書き写し忘れた語は、どちらもここで見つかるので、出た語は原画で見直す。逆向き（図にだけある語）は `diff --text 旧.svg 新.svg` の「追加」で見る。数式（`math()`）の中の日本語も `<text>` なので、語として見つかる。

## 共通設定（`.svg-diagram.json`）
カレントディレクトリから上へたどって見つかる。`{"accept": {"rule-id": "理由"}, "maxWidth": 940}`。図ごとの `accept` が優先される。`maxWidth` も図ごとに `diagram({maxWidth: 1200})` で変えられる（`doc-width` の閾値だけで、図の幅は変えない。広い図にするなら `width: 1200` も書く。図の値が設定ファイルに勝つ）。`accept` のキーはルール ID（`RULE_DOCS` にある名前）で、知らない ID・空の理由はファイル名つきのエラー（綴り違いで何も許容されないのを防ぐ）。許容された指摘は info に下がり、理由が添えられる。

**並列で使うときの注意**: 複数のエージェントが同じディレクトリで動くとき。
- `build` は**引数に書いたソースだけ**を作る（glob の展開は呼び出し側。他の人のソースまで巻き込まないよう、自分のソースだけを書く）。書いたファイルは 1 行ずつ `✓ svg/x.svg (WxH)` で出る。
- `.svg-diagram.json` は、ソースの場所ではなく**カレントディレクトリから上へ**探す。別のディレクトリから走らせると、その図の設定（`accept`・`maxWidth`・`fonts`）が読まれず、結果が揺れる。ディレクトリごとの設定は、そのディレクトリ（または上）に `.svg-diagram.json` を置き、そこへ `cd` して走らせる。
- `typecheck` の一時ファイル（`.svg-diagram-tsconfig.<pid>-<乱数>.json`）は実行ごとに名前が違うので、並列に走らせても互いに消さない。
- `check --drift --rebuild` のキャッシュ（`.svg-diagram-cache/`）は共有してよい（書き込みは rename で原子的）。
- `pkill -f svg-diagram` のような名前での強制終了は、他の人のビルドも止める。止めるなら自分の PID だけ。
- **TOC の `toc-ude-count` / `toc-no-desired-result` は既定で info**（`diagram({tocCheck: 'strict'})` の図だけ警告）なので、章単位の部分図でも `accept` は要らない。出したくなければ、図のディレクトリの `.svg-diagram.json` に `{"accept": {"toc-ude-count": "章単位の部分図"}}` を 1 つ置く。`gray-tone-collision` や `density` を帳票の図でまとめて許容するのも同じ（案件の `.svg-diagram.json` の `accept`）。

**電子書籍向けのまとめ設定（`preset`）**: `"preset": "ebook"` は、`preset` を書いていない文書の図すべての既定になる（幅 640・`textScale: 1.25`。図の `width` / `textScale` が勝ち、`diagram({preset: false})` で外す）。`build`・`check`・`show`・`pptx`・`renderSource` だけが読み、デッキは読まない。上の「電子書籍向けのまとめ設定」の節。

**出力先（`outDir`）**: `"outDir": "images"` は、`build` の既定の出力先（`./svg` の代わり。`.svg-diagram.json` のあるフォルダからの相対）で、`lint`（引数なし）と `check --drift` が SVG を探す先でもある。`--out` / `--out-dir` が優先される。

**`lint` の引数**: `.svg`、引用符つきの glob、図のソース（`.ts`。それが作る SVG を探す）を渡せる。パスはカレントから、なければ上のフォルダから順に探す（リポジトリのルートからのパスもそのまま通る）。見つからないときは、探した場所を全部出す。ブラウザなしの `--engine geometry` が既定。`--engine browser` でブラウザがないときは、原因と `--engine geometry` への切り替えを案内する。

**`check` が図として扱わないもの**: 先頭が `_` のファイル（共通部品）と、default export の関数がない `.ts` は、失敗にせず info で飛ばす。

**今日の日付（`today`）**: `"today": "2026-10-19"` は、`gantt({today: 'auto'})` の日付になる（`--today` と環境変数 `SVG_DIAGRAM_TODAY` が優先。実在しない日付はファイル名つきのエラー）。「ガントチャート」の節。

**文字の下限（`fontFloor`）**: `"fontFloor": 10` のように、**`diagram({canvas: {minText}})` を 14 未満に下げてよい下限**を案件として許可する（10〜14 の数。既定は 14。範囲外・数でない値はファイル名つきのエラー）。`fontFloor` だけでは図は小さくならない（許可であって、文字を縮める設定ではない）。図の `minText` が `fontFloor ?? 14` 未満だと、描画の時点で throw する（`canvas` の図だけが対象。文書向けの図、`canvas: 'slide'` / `fill`、`size` の直接指定の下限 14 は変わらない）。対象は、投影しない手元・配布用の稠密な `canvas` の図で、`slide` / `fill` の実効 12px とは別の層（「スライド 1 枚のキャンバス」）。`lint-svg` も同じ設定を、SVG のあるディレクトリから探して読む。

**gray-tone-collision と solid × solid-danger**: `solid` は accent、`solid-danger` は danger の色で塗る。danger は全テーマ共通の赤（L* 約 40）、accent はテーマごとに違うので、テーマに依らず明度差を付ける既定色は作れない（danger を変えると danger を使う全図の見た目が変わる）。出たら `diagram({tones: {'solid-danger': {fill: '#7f1d1d'}}})`（案件全体なら `"tones"`）で濃くするか、`accept` で許容する。

**凡例の既定**: `"legend": false`（凡例は要らない）または `"legend": "auto"` を書くと、`diagram({legend})` を書いていない図すべての既定になる（図ごとの指定が優先）。凡例の文言は `"legendLabels": {"tone:accent": "注意", "tone:solid": "結論"}` で案件全体を揃える（図の `legendLabels` がキーごとに優先）。キーは `diagram({legendLabels})` と同じ（知らないキー・`legend` の他の値・空の文言は、ファイル名つきのエラー）。

**トーンの色を上書きする**: `diagram({tones: {accent: {fill: '#e6d3bd'}}})`、または `.svg-diagram.json` の `"tones"`（案件の図すべて。図の `tones` が色ごとに優先）。トーンごとに `fill`（塗り）・`stroke`（枠線）・`text`（その塗りの上の文字。solid / solid-danger の箱の文字、ワイヤーフレームのチップなど）・`ink`（そのトーンを色として使う所: タグ・矢印の線・「そのトーンで書いた文字」）を `#rrggbb` で替えられる。効くのはトーンで色を決める所（箱・バナー・凡例・タグ・矢印・文字・ワイヤーフレーム・画像の札）で、テーマの色をそのまま使う所（グラフ・ガント・年表・スイムレーンのレーン名・表の題名帯・手順番号）は変わらない。`appearance: 'dark'` の図で使う色は `dark: {fill: '#2a4a70'}` で書く（書かなければ明るい色のまま描かれるので、暗い背景で見えにくいときはコントラストの警告が出る。組み込みの色と同じ明るい色や、2 か所で違う暗い色を付けた明るい色はエラー）。トーン名は `plain` `accent` `danger` `muted` `new` `changed` `removed` `solid` `solid-danger` `c1`〜`c6`（`ok` / `warn` / `off` の別名は不可）。知らないトーン名・色のキー・`#rrggbb` でない値はエラーになる。上書きした色は、描画と同じ経路で `a11y-text-contrast` / `a11y-nontext-contrast` / `gray-tone-collision` の検査に入る。例: accent の soft（L* 約 92）が changed の白と近いと言われたとき（枠が同じ色なので枠では見分けられない） `{"tones": {"accent": {"fill": "#d7c1a8"}}}` のように濃くして L* の差を 10 以上にする（`new` は塗りも色も別のトーンなので、そろえるなら両方書く）。

**意味を持たない色分けのトーン `c1`〜`c6`**（ADR 0109）: ただ箱を色で分けたいとき（4 つの段階を 4 色にする、担い手を色で分ける、など）は、意味のあるトーン（`new`・`changed` など）を借りず、`tone: 'c1'`〜`'c6'` を使う。`box`・`row` / `steps` の項目・`flowchart` のノード・`table` の行・担い手（`owners` の `tone`）など、箱のトーンを受け取る所のすべてで使え、JSON の spec でも同じ名前で書ける。色相は順に 黄・緑・水色・橙・紫・藍、どれも実線の枠。白黒でも見分けられるよう、塗りの明るさを番号ごとに固定の段にしてある（明るい見た目で L* 約 90・79・69・59・46・34、暗い見た目で 12・22・32・43・58・70。どの 2 つも 10 以上離れる）。塗りの上の文字は、`c1`〜`c4` が本文の色、`c5`・`c6` が白（暗い見た目では、`c1`〜`c4` が明るい文字、`c5`・`c6` が暗い地の色）。補足の行と、`em.accent()` などの色の付いた文字も、その塗りの上の文字の色で描く。`cycle()` の項目は、そのトーンの枠の色の輪になる。文字のトーン（`TextTone`）・矢印・グラフ・ワイヤーフレームには無い。
- **意味が無いので、凡例には自動で載せない**: `legend: 'auto'` は `c1`〜`c6` を凡例に入れず、使っていても `legend-missing` / `legend-incomplete` にしない。色に意味を持たせるなら、作者が凡例の項目を書く（`legend([{tone: 'c2', label: '外部の作業'}])`。書いた項目は、ほかのトーンと同じに描く）か、箱の言葉で分かるようにする。色だけが手がかりでも検査は知らせない。担い手の色に使ったときは、従来どおり担い手の名前で凡例に載る。
- **今のトーンとの白黒の衝突**: 明るさの近い組を同じ図で使うと `gray-tone-collision` が知らせる。明るい見た目では `c1` と `accent`・`new`（淡い色）、`c5` と `solid`。暗い見た目では `c1`・`c2` と `accent`・`new`、`c6` と `solid`（暗い見た目では `c1` は地の色にも近い）。
- 色は上の `tones` で上書きできる（`{"tones": {"c2": {"fill": "#…"}}}`）。ブランドの配色（`diagram({palette})`）は `c1`〜`c6` の色を変えない（配色を使った暗い見た目では、`c1`〜`c4` の上の文字が配色の文字の色になるので、コントラストの警告が出たら色を上書きする）。例: `examples/colour-tones.ts`。

**文字幅の測定**: 既定は、文字幅と高さをフォントファイルから読む（`"measure": "font"`。HarfBuzz。kerning・合字込みで、ブラウザは起動しない）。Chromium で測るなら `{"measure": "chromium"}`（または環境変数 `SVG_DIAGRAM_MEASURE=chromium`）。`measure` を書いていないのにフォントが見つからないときは、警告を出して Chromium で測る（`"font"` と書いたのに見つからないときはエラー）。
使うフォントは、`FONT_STACKS` の先頭から見て最初に入っているファミリー（fontconfig の `fc-match` で探す）。ファイルを直接指定するなら（相対パスは、`.svg-diagram.json` のあるフォルダ基準。どこから実行しても同じ） `{"fonts": {"sans": {"regular": "/path/YuGothR.ttc#0", "bold": "/path/YuGothB.ttc#0"}}}`（`#N` は .ttc の何番目か。`mono` `emoji` も同じ）。fontconfig のない環境（macOS など）や、どのマシンでも同じ値にしたいときは指定する。
Chromium の値との差は `test/font-metrics.test.ts` が見る。sans（Yu Gothic）は幅 1px・高さ 1px 以内、mono（Consolas など hinting の効くフォント）は Chromium が advance を整数ピクセルに丸める（切り上げることもある）ため、1 字あたり 1px 以内。例の図 3 つは、どちらの方式でも SVG がバイト単位で同じだった。フォントに無い字は emoji → sans のフォントで測り、どれにも無ければ 1em（全角）か 0.5em。`lint-svg` と `show` と `preview` は引き続き Chromium を使う。

**エディタで補完・検査する（JSON Schema）**: パッケージの `schema/` に、JSON のファイルの JSON Schema がある（ADR 0071）。先頭に `"$schema"` を書くと、VS Code などがフィールドの補完・説明・誤りの表示をする（部品の `type` は全種類から選べ、説明と例のひな形が出る）。CLI と `svg-diagram/spec` などの検査は、先頭の文字列の `$schema` を読み飛ばす（文字列でなければ知らないフィールドとして誤り）。

| ファイル | 書く `$schema`（案件の根からの例） |
|---|---|
| `.svg-diagram.json` | `"./node_modules/svg-diagram/schema/config.schema.json"` |
| デッキ（`deck.json` など） | `"./node_modules/svg-diagram/schema/deck.schema.json"` |
| デッキが指す図の `.json`（JSON の spec。`canvas` は書けない） | `"./node_modules/svg-diagram/schema/figure.schema.json"` |
| `site.json` | `"./node_modules/svg-diagram/schema/site.schema.json"` |

パスはそのファイルからの相対なので、サブフォルダのファイルは `../node_modules/...` にする。spec・図・デッキのスキーマは CLI が検査に使うものから作り、`site.json` と `.svg-diagram.json` のものは型とテストで CLI の検査に合わせている（部品を足したら `pnpm schema` で作り直す。古いままならテストが落ちる）。図とデッキのスキーマは隣の `spec.schema.json` を参照するので、5 つのファイルは同じフォルダに置いたまま使う。形で言えることだけを言う: 部品ごとの規則（id の重複、表紙に書けない項目、文字数の合計など）は CLI が最後に検査する。パッケージの出口は `svg-diagram/schema/<名前>.schema.json`。

## check のルール（規則 ID と説明は lib/rules.ts）
`legend-missing` / `legend-incomplete`（`legend: 'auto'` で補える。記法が少なく凡例が要らない図は `diagram({legend: false})` で「凡例は要らない」と宣言する。凡例を足すためだけに足さない）、`legend-swatch-identical`（警告: 意味の違う 2 つの凡例の見本が同じ見た目。片方のトーンを替える（または `diagram({tones})` か `.svg-diagram.json` の `"tones"` で色を替える。JSON spec には tones が無いので、spec の結果では `.svg-diagram.json` の道だけ、MCP ではトーンの替え方だけを勧める）。同じトーン由来の組は別の role にするか accept。線の見本は対象外）、`quadrant-empty-cell`（`quadrant()` に項目のないマスがある。意図した空きは `allowEmpty`）、`a11y-text-contrast`（WCAG 4.5:1）、`a11y-nontext-contrast`（3:1）、
`a11y-no-title`、`box-size-ignored`（警告: `box({size})` は効果がない。大きい文字は `stat()` などの役割で。次の版で throw する）、`source-wraps`（出典行が折り返している）、`connect-label-covers-arrow`（警告: 矢印のラベルが経路の 6 割超を覆い、見える部分が 20px 未満。箱の間隔を、文言に書いた要る間隔まで広げる・ラベルを短くする）、`glyph-missing`（警告: 絵文字として扱われない絵記号 ✅ ❌ など。字形が無いと空白になる。`icon.emoji()` か SVG アイコンへ）、`text-mid-word-break`（警告: カタカナ・英数字の語の途中で行が割れている。箱を広げる・`maxNodeW` や `dir` を変える・文言を短くする。漢字の途中は対象外）、`text-narrow-wrap`（警告: 箱の文字が、3 行以上・1 行平均 4 字未満に折れている。狭い列で `sub` などが 1〜2 字ずつ折れ、縦書きのように読める。列・箱の幅を広げる、文言を短くする。`\n` で分けた段落ごとに判定）、`text-placeholder`（警告: 図の文字に `TBD`・`TODO`・`○○` などの仮の文字が残っている。中身を書くか、その文字を消す。列・レーン・グループ・節などの見出しに使う単独の `TODO`、`●` か `◎` を含む評価の記号列、`TODO.md` のようにピリオドの後で小文字の英字 2〜4 文字で終わる表記は対象外）、`stat-fit-shrunk`（情報: `stat()` の値が箱に収まらず、自動で縮めた。`accept` で許容）、`draft-status`（情報: `diagram({status: 'draft'})` のまま。`check --forbid-draft` で warn。`accept` で許容）、`stat-no-source`（`diagram({evidenceCheck})` を書いた図だけ。出典のない `stat()` の数字。info、`'strict'` で warn）、`cjk-line-long`（見出し＝caption の title / display / stat と banner の headline の 1 行が、全角換算で本文幅 600px に収まる字数 — title 40・banner 37・stat 17・display 10 字 — を超える。半角は 0.5 字。目安以内でも、図が狭くて見出しが自動で折り返したときも出す。改行で分けるか短くする）、`a11y-color-only-emphasis`（色や地（`em.mark()`）だけの強調。`em.b()` を併用する。太字の文字の中は数えない）、`swimlane-lane-order`（レーン間の距離が最小になる順を提案。`fixed: true` のレーンは動かさない）、`swimlane-lanes`（6 本まで）、`rowheader-tone-collides`（表の行ラベルと同じ塗りの行トーン）、`shrink-narrow-text`（`bpmn` / `swimlane` の `fit: 'shrink'` で詰めた結果、task / step の本文が 1 行 2〜3 字ずつ折れている。図を縦向きにする・2 つに分ける・文言を短くする・`maxWidth` を広げる）、`gray-tone-collision`（使っている 2 つのトーンの塗りが、白黒にすると見分けにくい。塗りを CIE L* にして、差が 10 未満なら警告。10 は、紙の白黒印刷で 2 つの平らな灰色が「違う」と読めなくなるあたり。soft（L* 約 93）と plain の白（100）は差が 10 未満だが、塗りの差が 5 以上あり、どちらのトーンも枠を描く部品（枠のある箱・`emblem`）だけで使われ、枠の明度差が 20 以上なら、枠で見分けられるとして除く（ADR 0141。明るいテーマの plain と accent / new がこれに当たる）。枠も同じ色の changed と accent / new は当たり、solid との組は当たらない。控えめにするトーン（muted / removed）は除く。破線の有無が違う組と、塗りが同じ組（new と accent、changed と plain。色でも塗りでは見分けていない）は除く。canvas() の、ピル（重点・中心など）で言葉にした領域は数えない。箱ごとの `dashed` で一方が全部破線・他方が全部実線の組も除く（`solid` / `solid-danger` は枠が塗りと同じ色なので、`dashed` を書いても見分けにならず除かない）。`diagram({accept})` で許容できる。`legend-missing` / `legend-incomplete` も、2 本以上の破線・点線の `connect()` がすべて同じ `label` を持てば、その線種は数えない（1 本でも `label` がない・label が違う・1 本だけ、なら従来どおり。値のラベルと区別できないため）。`preview --gray` で目でも確かめる）、
`image-large`（埋め込んだ画像が 300 KB 超）、`edge-crossings`、`edge-bends`（情報: 自動配置の図の矢印が 5 回以上折れる、または帯の平均が 3 回超。下の `layoutCheck` の節の隣）、`auto-fit-applied`（`dir` を省略した自動配置の図を、幅に収めるためにレイアウトが変えた。warn。`dir: 'auto'` は info）、`one-story`、`canvas-region-empty`（`canvas({requireAll})` で内容のない領域）、`slide-min-text` / `slide-canvas-overflow`（`diagram({canvas})` の図だけ。上の節）、`curve-plot-size`（`curve()` の `height` が 42px 以下か `width` が軸ラベルの幅より狭く、軸の間に線を描く範囲が残らない。warn。上下・左右を逆にせず、軸は帯の中に平らに描く。`height` が正の数でなければ throw）、`font-floor-lowered`（情報: `canvas.minText` が 14 未満の図。「文字の下限を 14px から Npx に下げている（最小の文字 Mpx）。キャンバスは 1:1 で読まれる前提。投影には向かない」。`accept` で理由つきの info のまま許容できる）、`doc-width`（940px 以下。`maxWidth` で変更。図ごとは `diagram({maxWidth})`。`canvas` の図と `slide` + `fill` の図は見ない。デッキが描くスライドの図は出さない（`renderDeck` / `pptx-deck`）が、同じファイルを単独で `check` / `build` すると出る。`slide` だけで `fill` のない図は幅が自前なので見る。`fig/*.ts` を `check --strict` するなら `accept` か案件の `maxWidth` で）、`density`、`arrow-labels`（情報: 矢印の一部にだけラベルがある。全部ラベルなしの図は「依存・次」を示す約束とみなして指摘しない）、`wf-callout-order`（情報: 図の番号が読む順でない。次の番号が、下の行か右の列にあれば順どおり。上かつ左へ戻るときだけ指摘）。案件全体で許容するなら `.svg-diagram.json` の `accept` に理由を書く（図ごとの `accept` が優先）。
`lint-svg`（描画後の検査: コントラスト・キャンバスのはみ出し・文字の重なり・枠からのはみ出し・図形が文字に被る）は、SVG の幾何と文字の箱（レイアウトと同じフォントファイル）から調べる。`--engine browser` は同じ検査を実ブラウザで行う（`test/svg-lint-browser.test.ts` が両方を同じ SVG に当てて比べる。丸めの境界で 1px 違うことと、回転したグループの中のコントラストの比べ方（ブラウザ版は文字と図形を別々の座標系で比べていた）だけが違う）。
`lint-svg` の文字の下限（`font-size-too-small`）は 14px。ただし図のルートに `data-min-text="N"`（`canvas.minText` を 14 未満にした図）があれば、それが下限になる（`--fix` も N まで引き上げる）。案件の `fontFloor ?? 14` より小さい値、または 10 以上の数でない値だと、`font-floor-not-permitted`（**エラー**）。許可された図には、失敗に数えない第 3 の階層「お知らせ」に `font-floor-lowered`（`minText Npx(案件の fontFloor M)`）を 1 行出す（`--strict` でも失敗しない）。設定は、cwd ではなく**各 SVG のあるディレクトリから上へ**探し、`--config <path>` で明示できる（`fonts` の設定も同じ設定から読む）。`data-min-text` のない SVG の挙動は変わらない。
描画後の検査は、**後から描かれた図形が文字を覆う、または線が文字を貫く**ものも報告する（意図した重なりは、図形に `data-allow-cover`）。
残す警告は `diagram({accept: {'rule-id': '理由'}})`。`theme:` の図（文書向け）だけが対象で、`day:` の図（スライド）は従来どおり。

### 整列と余白の指標（`layout-*`、情報）と `diagram({layoutCheck})`

生成した図の整列・余白を測る規則である（`lib/layout-metrics.ts`。描かれる座標＝枠の縁を 4px の格子に丸めた後の値で測る）。**既定は情報（`info`）**なので、`check --strict` は落ちない。閾値は原則から固定している（4px の格子、1 行 24px の 2 倍＝48px、40%、50%）。図に合わせて動かさない。並びは同じ row / grid / quadrant（または同じ親の group）の中の同じ種類の枠だけを見る。

| 規則 | 内容 |
|---|---|
| `layout-sibling-size` | 横に並ぶ枠の幅が 1〜4px だけ違う。`cols` の等分で余りの格子を配った幅（900 幅・4 列 = 216 / 212 / 212 / 212）は数えない。直し方は `cols` / `flex` |
| `layout-edge-misalign` | 隣り合う枠の左端・右端・上端が 1〜4px ずれている（0 は一致、5px 以上は別物） |
| `layout-gutter-uneven` | 横に並ぶ 3 枠以上の間隔が 2px 以上不均一 |
| `layout-unused-space` | 枠の中身の下に 48px 以上かつ枠の高さの 40% 以上の空き（行の高さ揃え・canvas の床。stamp の帯と、枠の下端に寄せた `quotes` の帯の上は数えない） |
| `layout-figure-offset` | 内容（題・凡例・出典行を除く）の左右の余白が 48px 以上違う（`diagram({canvas})` の図は対象外） |
| `layout-figure-narrow` | 内容の幅が図の幅の 50% 未満。`diagram({width})` で狭められる。細い図（`concentric`・縦の `chevron`・`cycle` など）は `diagram({width: 'fit'})` |
| `layout-align-mixed` | 横に並ぶ箱で `align`（左・中央）が混在 |

木・マインドマップ・層状の自動配置の帯、`raw` / ワイヤーフレーム / `plane` など座標を手で置く帯、画像の上に重ねた部品、枠のない箱は測らない。`flex` / `span` / `width` が違う兄弟は等分ではないので `layout-sibling-size` の対象外。`layout-align-mixed` は書き手が `align` を書いた箱だけを見る。`layout-figure-*` の内容の範囲は、題・凡例・出典行（caption と legend）を除いた全部の帯。`check --format json` の各所見には、`data: {band, measured, threshold, fix}`（測った値・閾値・直し方）が付く（text の出力は 1 行のまま）。

**この図だけ warn にする**には `diagram({layoutCheck: 'strict'})`（既定は `'info'`。他の値は throw）。その図の `layout-*` と `edge-bends`（矢印の折れ。上の「折れの少ない配置」）が警告になり、`check --strict` が落ちる。描画（SVG）は 1 バイトも変わらない。意図した所見は規則ごとに理由つきで許容できる。

```ts
diagram({
  theme: 'blue',
  layoutCheck: 'strict',
  accept: {'layout-align-mixed': '数字の札は中央、説明の札は左（意図）'},
})
```

`layoutCheck: 'strict'` は文書向けの図（`theme:`）だけで使える。スライド向け（`day:`）の図は一部の規則（`density`・`glyph-missing`・`terminal-` で始まる規則など）しか検査せず `layout-*` も検査しないので、警告にならないまま素通りしないよう throw する。

文書向けの図の SVG には `role="img"`・`<title>`・`<desc>`・生成元（ソースの SHA-256）が入る。`pnpm test` でルールの単体テスト。

## コンパイル時に検出されるもの
図のソースを `.ts` で書き `npx tsc -p .`（エディタでも同じ）を通すと、`check` や実行時エラーが後で見つける問題の多くを、**書いた場所で**型エラーにできる。
実行時の検査は**そのまま残る**（`.mjs` のソースや JS の呼び出しには型が付かないため）。型を通る・通らないで、出力される SVG は変わらない。

| 問題 | 置き換える検査（ルール / 実行時エラー） | 型での検出 | 注意 |
|---|---|---|---|
| `connect()` の参照先の id がない | `connect(): unknown anchor id` | `add()` が、同じ呼び出しの中の id と、チェーンした前の `add()` の id を集めて突き合わせる。box / 行・グリッドの子 / group / banner / screens の項目 / wireframe / table / sequence / swimlane の step の id が対象 | **別々の `add()` をまたぐ前方参照は型エラー**（実行時は通る）。`d.add(a); d.add(connect(...))` のように結果を受け取らない書き方では、前の id を型が知らず、id を宣言しない呼び出しは検査されない。**1 回の `d.add(...)` にまとめるか、`d.add(a).add(b)` とつなぐ**と検査される。`string`（実行時に決まる id）や `` `step${n}` `` は検査せず通す |
| 参照の書式（`id:side@t`）の誤り | 実行時は黙って中央扱い | side は `left｜right｜top｜bottom｜center`、`@t` は 0〜1 の数。`connect()` を書いた場所で、メッセージつきの型エラー | `@` の範囲は形だけ見る（`@0.5` ○、`@x` ×、`@7` ×） |
| swimlane の step の `lane` が未宣言 | `swimlane(): step ... uses unknown lane` | `lane` は宣言したレーンの id だけ | レーンを `string[]` で渡すと検査されない |
| swimlane の flow の `from` / `to` が step にない | `swimlane(): flow ... unknown step id` | step の id（`:side[@t]` つき可）だけ。step の id の重複も型エラー | |
| イベント・ゲートウェイの同じ辺に矢印が 2 本以上着く（warn） | `swimlane-shared-end` | 空いた辺・脚の通れる L がなければ辺を分け合い、`check` が辺の名前で知らせる | 書いた `bend` の流れは動かさない（`'id:side'` で別の辺を書く） |
| レーンが 7 本以上 | `swimlane-lanes` | レーンの個数が 1〜6 でないと型エラー | レーンを配列変数で渡すと検査されない |
| `box({step})` に `title` がない | `box({step}) needs a title` | `step` を書くと `title` が必須 | |
| `diagram({fill: true})` に `slide` がない | `diagram({fill: true}) needs diagram({slide})` | `fill: true` なら `slide` が必須。`theme` / `day` のどちらかも必須 | |
| `connect()` の `dip` / `bend` / `bendOffset` / `chip` / `labelAt` の組み合わせ違い | 実行時は黙って無視 | `dip` は `route: 'loop-under'` だけ、`bend` / `bendOffset` は `route: 'elbow'` だけ（`branch()` は既定が elbow）、`chip` / `labelAt` は `label` があるときだけ | |
| `grid()` に `cols` がない | `grid(children, {cols}) needs cols` | `opts` と `cols` が必須 | |
| `pyramid()` の段が 2 未満、`curve()` の点が 2 未満・`y` が数でない | `pyramid(layers) needs at least 2 layers` ほか | 2 要素以上のタプル型。`y` は `number` | 配列変数（`string[]`）は渡せない。リテラルで書く |
| `raw()` に `draw` がない | `raw({draw}) needs a draw(ctx) function` | `draw` が必須の関数 | |
| 14px 未満の文字 | `font-size N is below the 14px floor` | `size` は 14〜72 の整数のリテラル型（`MIN_FONT_SIZE` から導出） | 下限を下げるのは `canvas` の `minText`（案件の `fontFloor` が許すときだけ。「スライド 1 枚のキャンバス」） |
| 状態の一覧の `required` が列にない | `wf-states-required` | `required` の要素は `cols` のいずれか | 列を `string[]` で渡すと検査されない |
| 状態の一覧の行のセルが列より多い | `wf-states-ragged`（`N cells for M columns`） | `cells` の長さは列の数と**ちょうど同じ** | |
| 状態の一覧の行のセルが列より少ない（「未設計」が黙って出る） | `wf-states-todo` | 同上。未設計にするなら、明示的に `undefined` を書く。`'na'` / `{na: '理由'}` は今までどおり | |
| sequence の `from` / `to` / `self` / `over` が actor にない、自分宛ての `from === to` | `sequence(): unknown actor` / `has from === to` | actor の id だけ。`from` と `to` は別の actor | actor を `string` の id で渡すと検査されない |
| 強調の部品を範囲外に渡す、`lines` に部品を直接置く、帯に配列を渡す | 実行時の検査はない（部品はオブジェクトで、文字として描かれない） | `em.*` は `box` / `banner` / `caption` / `group` / `stat` / swimlane の手順の文字だけが受ける。tag / stamp / ラベル / 表 / wf は `string`。`lines` の要素は `string` か `{text}`。`add()` に渡す帯の `title` などは `string` | `lines` の部品の直置きは、実行時にも throw |
| オプションの綴り違い・値の違い | 実行時は黙って無視 | `tone` / `mark` / `state` / `route` / `arrow` などは文字列のリテラル型、`at` は `[row, col]`、オプションの未知のキーはエラー | 変数に入れてから渡すとキーの余りは検査されない |

### 推奨の書き方: ハンドル（id を文字列で打ち直さない）
`id` つきで作った帯は、そのまま**接続点のハンドル**になる。`connect()` に `list.right` のように渡すと、存在しない id・存在しない辺を**作れない**（別々の文や `add()` をまたいでも、検査の取りこぼしがない）。

```ts
const list = box({id: 'list', title: '一覧'});
const detail = box({id: 'detail', title: '詳細'});
d.add(row([list, detail]), connect(list.right, detail.left), connect(list.at('bottom', 0.25), detail.top));
const flow = screens([{id: 'a', root: …}, {id: 'b', root: …}]);
d.add(flow, connect(flow.anchors.a.right, flow.anchors.b.left));   // screens() / swimlane() は .anchors.<id>
```
`left / right / top / bottom / center` と `at(辺, t)` がある（box / banner / group / table / sequence / wireframe）。実行時はただの文字列（`'list:right'`）で、ハンドルの部品は列挙されないプロパティなので SVG は変わらない。
文字列の書き方（`'list:right'`）も使えて、同じ検査を受ける。`accept` のキーはルール ID、`legendLabels` のキーは凡例のキー（`'tone:new'` など）に限られ、綴りを間違えると型エラーになる（`RULE_DOCS` と `DEFAULT_LEGEND_LABELS` から導出しているので、表と型がずれない）。

型エラーのメッセージは、たとえば `unknown anchor id "zzz" — declare it with {id: 'zzz'} (declared ids: a | b | c)` のように、原因と宣言済みの id が出る。
型の仕組みは `lib/strict.ts`、保証の一覧は `test/types/*.ts`（`@ts-expect-error` つきの型テスト。`npx tsc -p .` で検査される）。
**型で検出できないもの**: 番号つき注釈と `n:` の対応（`wf-callout-*`。`n: true` の自動採番と、`wf.*` の入れ子・関数での組み立てを型で数えるのは割に合わない）、コントラスト・凡例・線の交差・幅・密度などの描画結果に依存するルール、`row({cols})` の `col` / `span` が枠をはみ出すこと。これらは従来どおり `build` / `check` が見つける。

## 意味付き表（RACI / FMEA / QFD / カスタマージャーニー）

`table()` と同じレイアウト・段階表示・ハンドルを使いながら、セルの値を検証し、集計値と意味のある印を自動で付ける。どれも `{title, width, dense, id, reveal, until}` を受ける。

| 部品 | 入力と自動処理 |
|---|---|
| `raci(tasks, roles, assignments, opts)` | 行ごとの `R` / `A` / `C` / `I`（`A/R` も可）。各タスクは A がちょうど 1 つ、R が 1 つ以上。A が不要な表だけ `allowNoA: true`。`legend: true` で凡例行。空の役割列は check の警告になる |
| `fmea(rows, opts)` | `{item, mode, effect, cause, action, s, o, d, after?}`。S/O/D は 1〜10 の整数で、RPN = S×O×D を自動計算。`sort: 'rpn'`（降順）、`threshold`（既定 100 以上が danger）/ `midThreshold`（既定その半分以上が accent）で段階、最大の RPN は太字、`after: {s,o,d}` で改善後 RPN。見出しは `labels` で変えられる |
| `isIsNot(rows, opts)` / `isIsNotTests(rows, hypotheses, opts)` | KT 法の IS/IS NOT 表。`rows: {dim, is, isNot, distinct?, change?}[]`（`dim` は `'what'`〔何に〕/ `'where'` / `'when'` / `'extent'`、または自分の見出し）。**違い**（IS と IS NOT の差）と**変化**（その差に関わる最近の変更）は別の列。`isIsNotTests` は仮説ごとに、スペックの行ごとの `'yes'`（説明できる）/ `'ifAssumed'`（仮定すれば。`assumes` に仮定を書く）/ `'no'`（できない）を `results` に並べる。`no` が 0 個の仮説の行は太字、そのうち仮定が最少のものに「最少の仮定」と出る（図が原因を選ぶのではなく、手がかり。`◎○△×` は QFD の ◎ = 9 点と紛れるので使わない）。検査は `isisnot-*`（下の「`check` の規則」） |
| `whyWhyTable(problem, chains, opts)` | なぜなぜ分析の表。`chains: {whys: string[], trueCause?, measure?}[]`（1 鎖 = 1 行）。列は 問題 | なぜ 1…N（最も長い鎖）| 真因 | 対策。同じ原因を共有する鎖は同じ文を繰り返す（表に行の結合は無い）。検査は `whywhy-*`。木で描く `whyWhyTree` は別の関数 |
| `whyWhyTree(problem, whys, {id, maxNodeW, readingNote})` | なぜなぜ分析の木（`causeTree` で描く）。`whys: {why, because?, trueCause?: true, measure?, id?}[]`（`because` は「なぜ?」の答え）。問題を上に、答えを下へ並べ（辺は原因 → 結果で、矢印は問題へ向かう）、**なぜ n は枝が変わっても同じ段**（折り返さない。幅が足りなければ、折り返さずに理由つきで止まる）。真因（`trueCause: true`）は二重枠（役割 `root`）、`measure` は破線の箱で真因を「断つ」辺（棒）で結ぶ。`legend: 'auto'` では「根本原因」「対策」「断つ」が出る（`legendLabels: {'role:root': '真因'}` で言い換える）。返り値は木と、読む向きの 1〜2 行（`.add()` に渡す。`readingNote: false` で外す）。`opts.id` を付けると節は `<id>.problem`（問題）/ `<id>.w1` / `<id>.w1.1` / `<id>.w1.m`（対策）のアンカーになる（型も通る。ただし 1 回の `add()` に展開（`...`）と `connect()` を混ぜると型の追跡が切れるので、`.add(...whyWhyTree(...)).add(connect(...))` のように分けるか、展開せずに `.add(box, tree, connect(...))` と渡す）。付けない図では、自分で `id` を書いた節だけがアンカー（同じ図に 2 つ置いても衝突しない）。段が多いとスライドの高さを超えやすい（スライドなら `whyWhyTable`、または段を減らす）。例は `examples/why-why.ts` |
| `bowtie({hazard?, top, threats, consequences}, {id, maxNodeW})` | ボウタイ図。中央が頂上事象（`top`。制御を失うこと。説明は矩形、結び目の円をその上に添える）で、上に `hazard`（何を制御しているか）。左は `threats: {label, barriers?}[]`（脅威から順に予防バリア）、右は `consequences`（頂上事象から順に低減バリア、最後が結果）。流れはすべて左から右で、矢じりは流れの先に付く。脅威と結果の行数が違うときは少ない側を縦に均等に置く。幅が足りないとき `maxNodeW` を省略すると縮めて警告（`'auto'` なら注、数値なら縮めず止まる）。収まる量の目安は、1 行（脅威 + 予防バリア + 頂上事象 + 低減バリア + 結果）の箱が左右合わせて 6 個ほどまで（既定の幅 900px。箱は 88px、頂上事象は 150px より縮まない）。劣化要因・バリアの種類の印・凡例は未実装。検査は `bowtie-barrier-missing`。例は `examples/bowtie.ts` |
| `comic(sheet, {id, aspect, fontSize, scope, characters})` / `speechBubble(dialogue)` | 穴(空欄 `{id}`)のあるマンガ(ADR 0074)。`sheet` は意味が先のデータ(`{version: 1, title, layout: '1x4' \| '2x2' \| '1x3' \| '1x2' \| '2x1' \| '3x1' \| '4x1', cast, panels: [{id, stage: [{who, at, expression}], dialogue: [{id, who, kind: 'say' \| 'think' \| 'shout' \| 'narration', tpl, slots}]}]}`)で、座標や大きさは書かない。コマ・人物・ふきだし(しっぽは話し手の口へ)は決まりから置く。コマの縦横比 `aspect` は `'6:5'`(既定。2×2 は `'1:1'`、横並びの `2x1` / `3x1` / `4x1` は `'3:4'`)/ `'7:5'`。横並びのコマの幅は、図の幅(`canvas: 'slide'` なら 1212px)を列で割って決まる(4×1 は 280px、3×1 は 380px、上限 420px)。ふきだしは文字の幅で、2 人が話すコマでは横に並ぶ。`fontSize`(14〜28 の整数、既定 18)でふきだしの文字を大きくでき、行・穴・番号札・ふきだしも比例して大きくなる。スライドの文字の下限(24px)には、`numbering: false` と `blank: 'line'` も要る。ふきだしの大きさは穴を最大の字数で数えて決めるので、値を入れても動かない。`renderComic(sheet, {measure, values, characters, aspect, fontSize, nodeIds})` は、文字列で穴を埋め、`null` で飛ばし、キーの省略で空にする。`geometry` はコマ・ふきだし・穴・頭の矩形と頭・口の点を SVG 座標で返す。`findings` は値の形式・字数・候補・切れ・未知の穴の id を報告する。`thumbnail(panelId, {width})` は指定のコマを縮小し、穴は下線だけで描く。コマの指定を `undefined` にすると `thumb: true` のコマか先頭を選ぶ。**実験的(`svg-diagram/browser` の `renderComic` と `geometry` は semver の保証の対象外)**。コマ・ふきだし・穴を `connect()` の端にできる。穴を端にすると、経路はその穴を含むコマとふきだしを通れる。途中で別のコマやふきだしに重なると報告する。`speechBubble()` は台詞 1 つを検査して返す(ADR の名前は `bubble()` だが、バブルチャートの `bubble` がある)。1 つのコマに穴は 2 個まで。例は `examples/comic-column.ts`、`comic-grid.ts`、`comic-row.ts`(横 4×1)。人物は内蔵の顔(8 つの表情。`face: {hue?, hair?: 'short' | 'long' | 'bob' | 'none', hairColor?, skin?, glasses?: 'none' | 'round' | 'square', top?}`。色は名前だけで `#rrggbb` は誤り。名前で呼べる人物 `preset: 'person1'`〜`'person6'` は髪型と眼鏡の組がどれも違い、白黒でも見分けられる。`preset: 'robot'` か `face: {kind: 'robot', hue?}` はロボットで、頭は人物の頭の円に収まる。`face` の項目はプリセットに項目ごとに勝つ。`preset` と `asset` は一緒に書けない。全項目が同じ 2 人は `comic-cast-similar`(助言)。例は `examples/comic-cast.ts`)、または絵師の素材(`cast` の `asset` と `comic(sheet, {characters: {[id]: manifest}})`。manifest は箱・アンカー・表情ごとの断片・ライセンス。任意の `anchors.top` は全表情を通した絵の上端の y 座標(`box[1]` 以上、`head.cy - head.r` 以下)。省略時は頭の円の上端を使う。頭より上の範囲は箱の幅いっぱいを確かめる。絵が箱より狭いと横のふきだしでも `comic-bubble-zone` が出るので、箱を絵に合わせて切る。ライセンスが無いと `comic-license-missing` で止まる)。素材や表情が見つからない場合は内蔵の顔を描き、`comic-asset-missing` を報告する。例は `examples/comic-faces.ts`。PowerPoint には、図 1 枚の絵(PNG と SVG)として出る |
| `chat(sheet, {id, self, width, fontSize, separators, input, scope, characters})` | チャット画面(ADR 0074 D7)。マンガと同じ `sheet`(`{version: 1, title, layout, cast, panels}`)か、台詞の列(`{version: 1, title, cast, dialogue: [{id, who, kind, tpl, slots}]}`)を、コマの順に縦へ積む。`self`(既定 `'me'`。`cast` のキー)の台詞は右、ほかは左で、左は丸く切った顔(素材ならその頭の部分)と名前を、続けて話すときは最初の吹き出しにだけ付ける。吹き出しは角丸で、しっぽは小さく、話し始めの吹き出しの外側の片側だけに付く。時刻や既読は出さない。吹き出しの幅は、列(既定 400px)の 70%(内側 280px)で折り返した最長の行で決まり、列を超えない(列より広い語は 1 字ずつ折る)。`fontSize`(14〜28、既定 18。`comic` と同じで、同じ `fontSize` なら穴は同じ大きさ)で文字の大きさを変える。`width`(480〜880、4 の倍数。既定 480)で帯の幅を変えると、列と 70% の折り返し幅も比例して変わる(800 なら 1 行が約 28 字で、長いやり取りの高さはおよそ半分)。台詞の `\n` は改行(`\n\n` で空行)。`self` を省いて `cast` に `me` が無いと `chat-self-missing`(全員が左になる)。大きさと折り返しの規則・穴の状態・値はマンガと共有なので、`renderChat(sheet, {measure, values, characters, self, separators, input, nodeIds})`(実験的。`svg-diagram/browser`)で埋めた値はマンガと同じに描かれ、値で配置は動かない。`separators: true` でコマの境に細い線を引く(`sheet` がコマを持つとき)。`input: '案内'`(20 字まで)か `input: true`(「メッセージを入力」)で、下にメッセージ欄(案内の文字と送信ボタン)を描く(ADR にない拡張)。台詞の `id` と穴の `id` は同じにできない。話し手の `cast` は `comic` と同じ検査で、`preset`(`person1`〜`person6`、`robot`)と `face` の項目もアバターに効く。選択入口は `svg-diagram/bands/chat`。例は `examples/chat-draft.ts`、`chat-sheet.ts`。`canvas: 'slide'` では、チャットでいちばん小さい字はメッセージ欄の案内(16px 固定)で、次が名前と穴の案内(`fontSize` の 14/18 倍)なので、24px に届かず `slide-min-text` が出る(`accept` で許す)。PowerPoint には、図 1 枚の絵(PNG と SVG)として出る。JSON の spec ではまだ使えない |
| `qfd(demands, characteristics, relations, opts)` | 要求 `{label, importance}` × 品質特性に `◎`(9) / `○`(3) / `△`(1) / `×`(0)。下段に得点（重要度 × 9 / 3 / 1 / 0 の列合計）と相対 %。単独首位の得点は太字（`highlight: false` で無効） |
| `journeyMap(stages, lanes, opts)` | レーン `{id, label, cells}` をステージ横断で表示。`id: 'emotion'` は数値範囲（既定 -2〜+2）を検証し、行の上側に値と記号（中央より上 ◎、中央 △、下 ×）、その下に折れ線と点を描く。破線は範囲の中央。範囲は `emotionRange: [min, max]` |

```ts
fmea([
  {item: '駆動軸', mode: '摩耗', effect: '停止', cause: '潤滑不足', action: '定期給油', s: 8, o: 5, d: 4,
   after: {s: 8, o: 2, d: 2}},
], {sort: 'rpn', threshold: 100});
```

色は補助で、RACI の文字、FMEA/QFD/感情の数値・記号を常に残す。感情曲線は専用の高さを確保した行の下側だけに描き、上側のスコア文字とは重ならない。

## 例
`examples/` に架空の在庫管理アプリの例がある（生成済みの SVG は `examples/out/`）。

| ソース | 内容 |
|---|---|
| `inventory-wireframe.ts` | 画面のワイヤーフレーム。番号つき注釈、トースト、確認ダイアログ、地図の凡例 |
| `inventory-flow.ts` | 画面遷移図。画面のサムネイルを並べ、`connect()` で結ぶ |
| [`narrow-board.json`](examples/narrow-board.json) / [`narrow-board.ts`](examples/narrow-board.ts) | Web ページ向けの幅 440px の `board`。3 個の箱を 2 本の矢印で結ぶ |
| `inventory-component-spec.ts` | 部品の仕様。粗い全体の領域、部品の構成（内側の番号）、状態の一覧 |
| `cloud-architecture.ts` | クラウド構成図: `node()` + `group()` の入れ子 + `connect()` |
| `icons.ts` | 絵記号の一覧と、メタファー図の例（`icon()` と `box({icon})`）。このリポジトリの `svg-diagram.icons.json` のアイコンを使う |
| `emphasis.ts` | 文の一部だけの太字・色・地（`em.b()` / `em.danger()` / `em.mark()` ほか） |
| `text-roles.ts` | 大きい文字: `banner` の `headlineRole: 'display'` と、`bars` / `plane` の `labelRole` |
| `dark-theme.ts` | 暗い背景＋背景なし（`appearance: 'dark'`、`transparent: true`） |
| `dark-bars-wall.ts` | 濃い背景の資料の色＋濃い赤の danger で描く棒グラフ（透明） |
| `chart-waterfall.ts` ほか `chart-*.ts` | コンサル系のチャート（ウォーターフォール・レーダー・ヒートマップ・戦略キャンバス・バーンダウン・積み上げ・マリメッコ・ツリーマップ・サンキー・トルネード・ヒストグラム／KDE／ECDF・回帰・クラスタ付きヒートマップ・2次元ヒストグラム／ジョイント／散布図行列・箱ひげ／バイオリン／スウォーム） |
| `raci-project.ts` / `fmea-basic.ts` / `qfd-basic.ts` / `journey-map.ts` | 意味付き表（責任分担、故障リスク、品質機能展開、顧客体験） |
| `semnet-*.ts` | 意味付きネットワーク（PERT、因果ループ、型付き・重み付き依存関係） |
| `emphasis-tiers.ts` | 主役（solid）/ 次点（accent）/ その他（plain）の 3 段階と、凡例の「次点」 |

## Claude Code のスキル
`skills/svg-diagram/SKILL.md` は、Claude Code で図を作る手順（ビルド → 検査 → スクリーンショットで目視 → ズレ検査）をまとめたスキル。
`ln -s "$PWD/skills/svg-diagram" ~/.claude/skills/svg-diagram` で使える。

## ライセンス
MIT

## 開発（TypeScript）

全ソースは TypeScript（`.ts`）。ビルド工程はなく、Node の型ストリップ（Node ≥ 22.18）でそのまま実行する。このため `enum` / `namespace` などの非消去構文は使えない（`erasableSyntaxOnly`）。
型検査は `pnpm typecheck`（`tsc -p .`）、`strict: true`。図・画面の型は `lib/types.ts` にまとまっている（`Band`、`WfNode`、`LaidOutDiagram` など）。図のソースを `.ts` で書くと `import {diagram, box} from 'svg-diagram'` にも型が付く（`tsconfig` の `paths` で `lib/dsl.ts` を指す）。

`LaidOutDiagram.inventory.items` には、配置後の内容の目録が入る。箱とキャプションの文字は余白をつけた行ごとの矩形で記録する。コネクタは折れ線・矢じり・ラベルの矩形を持ち、`row()` や `steps()` の箱を結ぶ矢印も目録に入る。タグの矩形は描画時の格子に合わせる。個別の目録に未対応の帯は、帯全体を表す `whole` として記録する。段階表示で隠れる内容も含む（ADR 0078 D3）。

**枠の中の字の検査（ADR 0120 D3・D5・D7）**: 枠に収まるべき字を宣言する部品は、目録に `framed-text` の項目を足す（`{kind: 'framed-text', owner, size, lines, frame, ruled}`。`lines` は描く行ごとの基線の位置・寄せ・太さごとの文字、`frame` は枠の線のインクの内側の辺、`ruled` は線のある辺）。`check` と `build` は、この行を描く文字列のまま、描く太さで測り直し、線のある辺について判定する。字が線のインクに重なる・越えると problem（`[text-crosses-rule]`、不合格）。左右の線に 2px 未満まで近いと警告 `text-near-rule`。上下は越えたときだけ（密な表の上下の余白は 4px なので、近さは出さない）。上下の字の範囲は build の lint と同じ、基線から字の大きさの 0.88 倍上・0.25 倍下。表は今までの `whole` を残したまま、セルごとに `framed-text` を足す（`InventoryItem` の種類が 1 つ増えた）。
- 検査が効く部品: `box`・`banner`・`grid` / `row` / `group-row` / `areas` の中の箱（`steps()` を含む）・`table` のセル（`test/framed-text.test.ts` の D7 の一覧）。枠の無い箱（`frame: false`）、表の題の帯は対象外。
- この検査がまだ効かない部品: 上に無いすべての部品（sequence・swimlane・flowchart・表の形のグラフ・canvas の枠など。ADR 0120 の U3 以降で足す）。長い語を折らない折り返し（`breakLong: false`）を使う部品: グラフの文字（`lib/charts-base.ts`。表の形の図表（compare・harvey・heatmap）の見出しと注記は、語のまま入らないときだけ語の中で折る。#639）・コマ漫画の予約（`lib/comic/reserve.ts`）。

### 外部プラグインの型（ADR 0080）

外部プラグインの定義には、`import type {PluginDef} from 'svg-diagram/plugin'` と `satisfies PluginDef` を使えます。帯の型名はプラグインの `id` と帯のキーから決まり、たとえば `rating-demo:stars` になります。U1a では定義と帯の構築までを扱います。構築関数を公開する `svg-diagram/core` は後続の段階で追加します。

帯のキーは英小文字で始め、英小文字・数字・ハイフンを使います。プラグインの `build()` はプレーンオブジェクトを返してください。`type`・`id`・`scope`・`reveal`・`until` はホストが使う名前です。`id`・`scope`・`reveal`・`until` は構築オプションで値を渡した場合だけ帯に設定されます。外部の帯を描画しようとすると、プラグイン名を含む `BandError` が発生します。配置と描画は U2〜U3 で追加します。

`pnpm bundle-size` はブラウザ入口の esbuild バンドルを計測し、minify 後のバイト数と gzip サイズを表示します。大きさの上限はありません（表示するだけで、失敗しません）。

### golden（`examples/out`）の検査と作り直し

`examples/out/*.svg` は golden（正解の出力）で、CI の `golden (examples/out)` のジョブが `pnpm golden --no-cache`（`check --drift --rebuild`。何も書き換えない）で、今のコードの再生成と 1 バイトずつ比べる。違えば CI が落ちる。

**golden は、固定した Noto Sans JP で測る。** 文字幅はフォントのファイルから測る（fontconfig が選ぶファイル。`lib/font-metrics.ts`）ので、フォントが違うと幅が変わり、golden と一致しない。golden の文字幅は、Worker（MCP）が同梱して測るのと同じ Noto Sans JP（`notofonts/noto-cjk` の `f8d15753` の SubsetOTF。SHA-256 を固定）で測る。CI の golden のジョブと Docker は、`scripts/golden-docker/install-noto-sans-jp.sh` でこのフォントを fontconfig に入れる。このスクリプトは、`'Noto Sans JP'` がこのファイルに解決されることも確かめ、解決されなければ失敗する。CI の golden のジョブ（`pptx-golden` も）は、Docker と同じ環境にするため、`ubuntu-24.04` と Node 22.23.5 に固定している（`ubuntu-latest` は使わない。変えるときは Dockerfile も一緒に変える）。そのほかのフォント（等幅の Liberation Mono、絵文字の Noto Color Emoji など）は、test ジョブと同じ（`fonts-noto-cjk` と `playwright install --with-deps chromium` が入れるもの）。

`fonts-noto-cjk` だけでは足りない（ファミリー名が `Noto Sans CJK JP` で、`'Noto Sans JP'` に一致しない。`sans-serif` に落ちて DejaVu Sans で測られる）。

手元に同じ Noto Sans JP（Regular と Bold）が入っていれば、手元の `pnpm golden` もほぼ一致する。2026-11 の時点で、Noto Sans JP を入れ、Noto Color Emoji の無い Ubuntu では、191 枚のうち `icons` の 1 枚だけがずれた（絵文字の幅が違い、行の折り返しが変わる）。フォントが違う手元（macOS の Hiragino など）では、多くの図がずれる。迷ったら Docker の結果を正とする。

CI と同じフォントの Docker で、検査と作り直しをする（Docker が要る。イメージは `scripts/golden-docker/Dockerfile` から初回に作る）。

    scripts/golden-docker.sh            # CI と同じ検査（pnpm golden）
    scripts/golden-docker.sh --write    # 検査で一致しなかった図を examples/out に作り直す

- `--write` は、ずれた図を作り直したあと、もう一度検査する（まだずれていれば失敗する）。古い段階表示のフレーム（`drift-orphan-reveal`）は消さないので、`git rm` で消す。
- `--write` のあとは、`git diff --stat examples/out` で変わった図を確かめ、`contact-sheet.ts` で前後を並べて目で見てからコミットする（前の版は `git show HEAD:examples/out/x.svg > /tmp/old.svg` で取り出す。`svg-diagram diff /tmp/old.svg examples/out/x.svg` は違いを言葉で説明する）。意図しない図が変わっていたら、作り直さずに原因を調べる。
- コンテナの `node_modules` と pnpm のストアは `.cache/golden-docker/` に置く（手元の `node_modules` は別の OS 用のことがあるため使わない）。`docker` に sudo が要るなら `DOCKER="sudo docker" scripts/golden-docker.sh`。
- PowerPoint の golden（`examples/out/pptx-golden.json`、`pnpm golden:pptx`）も、同じ測り方（同じ Noto Sans JP）で決まる。CI の `golden (examples/out)` のジョブが、PR ごとに `pnpm golden:pptx` で比べる（違えば落ちる）。作り直しは手で動かす workflow `pptx-golden`（`update=true`）で行い、artifact の `pptx-golden.json` をコミットする（ADR 0027）。Docker でも `pnpm golden:pptx` で比べられる。

### 非公開ラベルのガード（開発者向け）

このリポジトリは公開なので、手元の非公開の図の文言（ラベル）を commit・PR・Issue に書かない。`scripts/label-guard/` がこれを機械的に止める。

    node scripts/label-guard/build-dict.ts [--public <file>]... <ディレクトリかファイル>...   # 辞書を作る

- 辞書は `~/.config/svg-diagram/private-labels.txt`（リポジトリの外、mode 0600）。元は、渡したパスの下の `*.diagram.ts`・`deck.json`・`*.spec.json`（ファイルを直に渡せば任意の `.ts` / `.json`）の文字列。パスを省くと `~/.config/svg-diagram/label-sources.txt`（1 行 1 パス）を読む。表示するのは件数だけで、語そのものは出さない。
- 誤検知を抑えるため、語を漢字・カタカナ・英字のかたまりに分け、公開済みの文章に無いかたまりを 1 つも持たない語は入れない。公開済みの文章は、このリポジトリの追跡ファイル、commit メッセージ、`--public` のファイル（省くと `~/.config/svg-diagram/public-bodies.txt` があればそれ。PR・Issue の本文を `gh pr list --state all --json body -q '.[].body'` などで書き出しておく）。公開済みの文章に無いかたまり（和文は 4 文字以上、英字は 6 文字以上）も、それだけで辞書に入れる（別の言い回しで漏れても当たる）。4 文字未満の和文、空白を含む 12 文字以上でない英語、数字・記号だけの語は入れない。
- `node scripts/label-guard/check.ts --staged | --file <path> | --hook` が検査する。照合は NFKC・大文字小文字・空白の数を区別しない。当たると、語の id（sha256 の先頭 10 桁）と位置だけを出して失敗する（語を含むファイル名は伏せる）。誤検知なら、その id を `~/.config/svg-diagram/private-labels-allow.txt` に 1 行ずつ足す。辞書が無ければ何も検査しない。
- Claude Code は `.claude/settings.json` の PreToolUse hook が、`git` の `commit`・`merge`・`tag` などを含むコマンド（コマンドの文字、staged・未 stage・追跡していないファイルの中身と名前。`cd` と `-C` の先も）と、`gh` を含むコマンド（コマンドの文字、`--body-file`・`-F`・`<` のファイル）を止める。`bash -c "…"` や heredoc の中の `git`・`gh` も対象。コマンドの中で実在するファイルを指す語（`$(< f)`・`cat "f" | gh …` など。引用符の中も）は、そのファイルも読む（改行をまたぐ照合は、コマンドの文字と `--body-file` などで指した本文だけ）。`~/.config/svg-diagram/` の下のファイルは読まず、引数として使われたら止める。`--body-file` などで指した本文のファイルが読めなければ止める。hook が効くのは、Claude Code を起動した checkout にこのスクリプトがあるときだけ。
- 検査しないもの: `git push`、変数に入れた本文、コマンドの外で作られて読めない場所にある本文、追跡していない 1 MB 超のファイルとバイナリ（`.pptx` など）の中身。引用符と heredoc の中は本文として検査するが、そこの `<`・`-F`・`cd` はファイルやディレクトリとして扱わない。
- git の hook は任意: `git config core.hooksPath .githooks`（pre-commit が staged diff、commit-msg がメッセージを見る）。
