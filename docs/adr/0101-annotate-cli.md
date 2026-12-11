# ADR 0101: `svg-diagram annotate`: 画面写真の注釈を JSON から作る

- 状態: 実装済み(2026-12-11)
- 基点: `main`(83b3e0f5、PR #583 の画面写真の注釈まで)
- 関連: ADR 0093(画面写真の注釈)、ADR 0071(JSON の Schema)

## 背景

研修の資料作りで、画面写真に囲み・番号・吹き出しを重ねる処理(`scripts/annotate.sh`)だけ、別の版の svg-diagram を使っていた(利用者の要望 7、2026-12-11)。注釈の機能(`image()` の `marks`・`labels`・`note`・`badge`・`crop`・`zooms`)は PR #583 で main に入った(v0.11.0 の後。次の版で配る版に入る)。残るのは、設定を JSON で渡して 1 枚を作る CLI。注釈のたびに .ts を書くのは手間で、スクリプトから作るには JSON のほうが扱いやすい。

## 決定

- D1. **`svg-diagram annotate <config.json> [--out FILE.svg] [--png FILE.png] [--scale N]`**。既定の出力は JSON の隣の `<名前>.svg`。
- D2. **JSON は `image()` の欄そのもの**に、次の 3 つを足したもの: `image`(画像のパス、JSON の隣から。必須)、`title`(図の名前。既定は `alt`)、`theme`(既定 `blue`。`diagram()` は色の指定を求める)。`alt`(または `decorative: true`)は必須。ほかの欄は書かれたまま `image()` に渡す。`image()` の欄を写して別の Schema を持つと、注釈の機能が増えるたびに 2 か所を直すことになるので、検査は `image()` に任せる。
- D3. **描き方**: JSON から小さな図のソース(`diagram().add(image(...))`)を、JSON のフォルダの中の一時フォルダに書き、`build` で描く(`--png` なら `build --png`)。`build` と同じ検査・説明の置き方・PNG になり、プロジェクトの `.svg-diagram.json`(フォント)も .ts と同じに見つかる。一時フォルダは終わったら消す。メッセージの中の一時ファイルの名前は、JSON のパスに置き換える(行・桁は JSON のものではないので外す)。
- D4. **SVG が記録するソースは JSON**: `<metadata>` の `source` と `sourceSha256` を、JSON のパスとその SHA-256 に書き換える。JSON を直すと `preview` が「古い」と言い、作り直す方法として `svg-diagram annotate <JSON>` を示す(`.json` のソースのとき。`.ts` なら今までどおり `build`)。
- D5. **JSON に書けないもの**: `over`(部品を重ねる)と `reveal`(段階表示)は、部品や段の指定を持つので誤りにする(「.ts で書く」)。
- D6. 既存の出力は変わらない。`preview` の「古い」の文で変わるのは、ソースが `.json` のときだけ(今まで `.json` をソースに記録する出力はない)。

## 検討したほかの案

- **JSON の spec(`svg-diagram spec`)に `image` の部品を足す**: spec はネットワークの外(Worker・MCP)でも描けることが前提で、ファイルを読む部品は入れていない(ADR 0071)。手元の CLI に閉じた。
- **`image()` の欄の Schema を作る**: D2。

## 確かめたこと

- テストは `test/annotate.test.ts`(JSON の読み方と誤り、作るソース、記録するソースと「古い」の文、コマンドの SVG・PNG・一時フォルダが残らないこと・`image()` の誤りが JSON の名前で出ること)。
- 台所の画像に番号つきの枠 2 つ・説明 2 つ・板 1 つを付けた JSON から、SVG と PNG を作って見た。

## レビューで直したこと

- `--out` の名前が config と違うとき、`--png` が作業フォルダの PNG を見つけられなかった(build は PNG を `--out` の名前で書く)。
- SVG に記録する source を、build と同じく作業フォルダ(cwd)からの相対にする(古さの判定がその基準で探す)。
- build の PNG の行(作業フォルダの、消える PNG を指す)は出さない。
- ツールの場所を `import.meta.dirname` で取る(空白や日本語のパスでも動く)。
