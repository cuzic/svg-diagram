# ADR 0142: check --docs の孤立した画像を JPG と SVG のフォルダに広げ、意図した画像を設定で外す

- 状態: 提案
- 日付: 2026-12-27
- 基点: `origin/main`
- 関連: `check-diagram.ts` の `--docs`(`doc-orphan-svg`・`doc-orphan-png`・`doc-png-no-source`・ベースライン)、`lib/docs-check.ts` の
  `scanPngRefs`・`globToRegExp`、`lib/config.ts`(`.svg-diagram.json`)、`build-diagram.ts` の `--png`
- レビュー: Opus 1 回目(`0142-opus-review-round1.md`。Blocker 0・Major 6)。下の「レビューで直したこと」

## 背景

`check --docs` は、どの文書からも参照されていない画像を 2 つの規則で見る。

- `doc-orphan-svg`: `--svg-dir` の SVG(段階表示のフレーム `*.revealN.svg` を除く)。
- `doc-orphan-png`: 文書が `![alt](x.png)` の形で参照している PNG と**同じフォルダ**にある PNG(`check-diagram.ts` の `pngDirs`)。

ある利用者の書籍では、どの章からも参照されていない生成 PNG が 63 枚、`images/` に残っていた。ビルドで配布物に入っていたが、
`check --docs` は報告しなかった。その `images/` で参照されているのは SVG だけで、PNG は 1 枚も参照されていない。
そのため、そのフォルダは `pngDirs` に入らない。JPG(`.jpg` / `.jpeg`)は、参照も孤立も見ていない。

QR コードのように、文書の外(印刷の版下など)から使うために置いている画像もある。これは孤立でないので、外す手段が要る。
今、この 2 つの規則を外す手段はベースライン(`--baseline`)だけで、`.svg-diagram.json` の `accept` は `--docs` では
`doc-svg-no-source` にしか効かない(`doc-orphan-*` に書いても、形の検査は通るが何も起きない)。

オーナーの決定(2026-12-27): 外す画像は `.svg-diagram.json` にパターンで並べ、理由を付ける。

## 決定

### D1: 参照として数える書き方と、JPG

参照を拾う走査(今の `scanPngRefs`)を、PNG・JPG(`.png`・`.jpg`・`.jpeg`。大文字小文字を区別しない)について、次の書き方に広げる。
コードの囲み(```` ``` ````)の中は今までどおり数えない。

1. `![alt](path)`。パスのあとの題(`![a](x.png "題")`)と、`<…>` で囲んだパス(`![a](<my file.png>)`)も。
2. 参照形式の画像の定義 `[id]: path`(`![a][id]` が使う)。
3. リンクの先 `[…](path)`(`[![](thumb.png)](full.png)` の `full.png`)。
4. HTML の `<img src="path">` と `<source srcset="path 2x, …">`(`srcset` は各項目の最初の語)。

どの書き方で拾った参照も、孤立の判定(D2)で「参照されている」に数える。ファイルが無い(`doc-image-missing`)・代替テキスト
(`doc-alt-empty` / `doc-alt-long`)・同名の SVG(`doc-png-has-svg`)の判定は、今までどおり 1. の書き方の PNG だけに当て、JPG にも当てる。
2.〜4. の書き方には当てない(代替テキストの場所が書き方ごとに違い、今回の依頼の範囲を越える)。

`doc-png-no-source`(同名の図のソースも SVG も無い)は PNG だけに当て、JPG には当てない。JPG はほとんどが写真や画面の写しで、
図のソースを持たないため。

参照と、フォルダを読んだファイルの突き合わせは、両方を `fs.realpathSync.native` にしてから比べる(macOS・Windows で
`Images/X.PNG` と書いた参照が `images/x.png` を指すとき、孤立と言わない)。

### D2: 孤立を探すフォルダ

`doc-orphan-png` が見るフォルダは、次の和集合。

1. 文書が参照している PNG・JPG があるフォルダ(今までどおり)。
2. 文書が参照している SVG があるフォルダ。
3. `--svg-dir`(あるときだけ。無いフォルダは飛ばす)。

そのフォルダ直下(下のフォルダはたどらない)の `.png`・`.jpg`・`.jpeg` のうち、どの文書からも参照されていないものを報告する。

- 段階表示のフレームの PNG(`name.revealN.png`。`build --png` がフレームごとに書く)は、`name.png` か `name.svg` が参照されていれば
  参照されているとみなす。どちらも参照されていなければ、`name.png` と同じく孤立として報告する(フレームの数だけ出る)。
- `build --png DIR` は `DIR` に PNG を書く。`DIR` が SVG のフォルダのとき、PNG は SVG の隣に並ぶので、2. で見つかる。
- 2. で、文書のページ自身のフォルダ(ページの隣に SVG を置く書き方)やリポジトリの直下(`README.md` が `logo.svg` を見せる)も
  対象になる。そこにある favicon・SNS 用の画像・Issue 用の画面の写しなども、参照されていなければ報告する。規則の定義どおりなので
  そのままにし、意図して置いているものは D3 で外す。README にこの結果を書く。

文書を絞ったとき(`scoped`)は、今までどおり孤立の検査をしない。そのときの知らせ(`ℹ 文書を絞っているので…`)は、D2 で走査する
フォルダが 1 つでもあれば「画像(PNG・JPG。doc-orphan-png)」と言う。

### D3: 意図した画像を外す設定

`.svg-diagram.json` に `docImages` を足す。

```json
{"docImages": {"keep": {"images/qr-*.png": "印刷の版下から使う QR コード"}}}
```

- パスの基準: 画像の絶対パスを、`.svg-diagram.json` のあるフォルダ(`config._file` のフォルダ)からの相対パスにし、`\` を `/` にした文字列。
  キーのパターンは、`lib/docs-check.ts` の `globToRegExp` で、この相対パス**全体**と照合する(ファイル名だけでは照合しない)。
  `*`・`?` は 1 つのフォルダの中、`**/` は 0 個以上のフォルダ。設定のフォルダの外の画像は `../shared/x.png` のように `..` で書く。
- 値は空でない理由の文字列。
- 当たった画像の `doc-orphan-png` と `doc-orphan-svg` は、`severity: 'info'`・`accepted: 理由` にし、文言の後ろに `（許容: 理由）` を付ける
  (`doc-svg-no-source` の `accept` と同じ出方)。`--map` の表では、外した SVG の「使っている文書」の欄に `（許容: 理由）` を書く。
- 走査を絞っていない実行で、どの画像にも当たらなかった `keep` のパターンは、`.svg-diagram.json` を位置にした `info` で知らせる
  (フォルダの名前を変えたあとに残ったパターンを見つけるため)。規則の ID は `doc-images-keep-unused`。
- 形の検査: `docImages` がオブジェクトでない、`keep` がオブジェクトでない、値が空の文字列、知らないキーは、設定を読むときにエラーにする。
- `pnpm schema` で `schema/` を作り直す。README の「共通設定」と `check --docs` の節に書く。

あわせて、規則ごとの `accept` も `doc-orphan-png`・`doc-orphan-svg` に効くようにする(`doc-svg-no-source` と同じ。今は形の検査を
通って何も起きないので、それを直す)。

### D4: 文言とベースライン

ベースラインは `file + rule + message` で照合する。既存のベースラインを壊さないため、PNG の `doc-orphan-png` の文言は今のまま
(`どの文書からも参照されていない PNG`)にする。JPG は `どの文書からも参照されていない JPG` と言う。
外し方(`docImages.keep`)は文言に入れず、`RULE_DOCS['doc-orphan-png']`(`check --explain`)と README に書く。
`RULE_DOCS` の説明は「PNG・JPG」に直す。

## 実装の順

- U1: D1〜D4。テストで見ること:
  - SVG だけが参照されているフォルダの、参照されていない PNG と JPG を報告する。`--svg-dir` の参照されていない JPG を報告する。
  - 無い `--svg-dir` で落ちない。
  - D1 の各書き方(題つき、`<…>`、参照形式、リンクの先、`<img src>`、`srcset`)で参照した画像は孤立と言わない。
  - JPG の `![]()` 参照で、ファイルが無いと `doc-image-missing`。参照された JPG に `doc-png-no-source` を出さない。
  - `name.reveal0.png` は、`name.svg` が参照されていれば報告しない。
  - `docImages.keep` に当たった PNG と SVG は info になり、理由が出る。`**/` が下のフォルダに当たる。`..` のパターンが設定のフォルダの外に当たる。
    サブフォルダで `check` を走らせても、設定のフォルダからの相対パスで当たる。ファイル名だけのパターンは、別のフォルダの同名の画像に当たらない。
  - 当たらない `keep` のパターンは `doc-images-keep-unused` の info。
  - 規則ごとの `accept` が `doc-orphan-png` に効く。
  - 変更の前に書いたベースラインが、変更のあとも PNG の孤立を覆う。
  - 文書を絞ると孤立の検査をせず、知らせが「画像(PNG・JPG)」と言う。
  - 設定の形の誤りがエラーになる。

## 見送ったこと

- フォルダを再帰でたどること: 文書と関係のないフォルダ(ソースのアセットなど)まで拾うおそれがある。必要なら後で、フォルダを設定で指定する形にする。
- GIF・WebP: 今回の依頼に無い。拡張子の並びに足すだけなので、要るときに足す。
- D1 の 2.〜4. の書き方への代替テキストの検査。

## レビューで直したこと

| 指摘 | 直したこと |
| --- | --- |
| B1 | 背景を直した(`accept` は `--docs` では `doc-svg-no-source` にしか効かない)。D3 で、規則ごとの `accept` も `doc-orphan-*` に効かせることにし、`keep` の出方(info・accepted・文言の後ろ)を書いた |
| B2 | D4: PNG の文言を変えない。外し方は `RULE_DOCS` と README に書く。古いベースラインのテストを足した |
| B3 | D1: 参照として数える書き方を 4 つに広げ、テストを足した |
| B4 | D2: `*.revealN.png` の扱いを決め、`build --png DIR` の書き先を直した |
| B5 | D1: `doc-png-no-source` は JPG に当てない |
| B6 | D3: パスの基準(設定のフォルダからの相対、`\` は `/`)、`globToRegExp` で全体を照合、`..` の書き方を決め、テストを足した |
| B7 | D3: `--map` の表の書き方と、当たらないパターンの info(`doc-images-keep-unused`)を決めた |
| B8 | D2: ページのフォルダやリポジトリの直下も対象になることを書いた |
| B9 | D1: `realpathSync.native` で突き合わせる |
| B10 | D2: 無い `--svg-dir` を飛ばす。絞ったときの知らせの条件と文言を直す |
