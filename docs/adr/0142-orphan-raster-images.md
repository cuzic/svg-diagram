# ADR 0142: check --docs の孤立した画像を JPG と SVG のフォルダに広げ、意図した画像を設定で外す

- 状態: 提案
- 日付: 2026-12-27
- 基点: `origin/main`
- 関連: `check-diagram.ts` の `--docs`(`doc-orphan-svg`・`doc-orphan-png`)、`lib/docs-check.ts` の `scanPngRefs`、`lib/config.ts`(`.svg-diagram.json`)

## 背景

`check --docs` は、どの文書からも参照されていない画像を 2 つの規則で見る。

- `doc-orphan-svg`: `--svg-dir` の SVG。
- `doc-orphan-png`: 文書が参照している PNG と**同じフォルダ**にある PNG(`check-diagram.ts` の `pngDirs`)。

ある利用者の書籍では、どの章からも参照されていない生成 PNG が 63 枚、`images/` に残っていた。ビルドで配布物に入っていたが、
`check --docs` は報告しなかった。その `images/` で参照されているのは SVG だけで、PNG は 1 枚も参照されていない。
そのため、そのフォルダは `pngDirs` に入らない。JPG(`.jpg` / `.jpeg`)は、参照も孤立も見ていない。

QR コードのように、文書の外(印刷の版下など)から使うために置いている画像もある。これは孤立でないので、外す手段が要る。
今の `accept`(規則ごとに理由を書く)では、規則まるごとが外れる。

オーナーの決定(2026-12-27): 外す画像は `.svg-diagram.json` にパターンで並べ、理由を付ける。

## 決定

### D1: 参照を見る画像に JPG を足す

`scanPngRefs` が拾う参照(`![alt](x.png)`)を、`.png`・`.jpg`・`.jpeg`(大文字小文字を区別しない)に広げる。
ファイルが無い(`doc-image-missing`)、代替テキスト(`doc-alt-empty` / `doc-alt-long`)、ソースが無い(`doc-png-no-source`)の判定も、
JPG に同じように当てる。文言の「PNG」は、その画像の拡張子で言う(`x.jpg に対応する…`)。規則の ID は変えない(既存の `accept` を壊さない)。

### D2: 孤立を探すフォルダを広げる

`doc-orphan-png` が見るフォルダは、次の和集合。

1. 文書が参照している PNG・JPG があるフォルダ(今までどおり)。
2. 文書が参照している SVG があるフォルダ。
3. `--svg-dir`。

そのフォルダ直下(下のフォルダはたどらない)の `.png`・`.jpg`・`.jpeg` のうち、どの文書からも参照されていないものを報告する。
段階表示のフレーム(`*.revealN.svg`)は SVG なので、この規則に入らない。

SVG を書き出すとき一緒に作る PNG(`build --png` など)が、SVG の隣に同名で置かれることがある。
これも参照されていなければ、配布物に入る不要なファイルなので報告する。

文書を絞ったとき(`scoped`)は、今までどおり孤立の検査をしない。

### D3: 意図した画像を外す設定

`.svg-diagram.json` に `docImages` を足す。

```json
{"docImages": {"keep": {"images/qr-*.png": "印刷の版下から使う QR コード"}}}
```

- `keep` のキーは、`.svg-diagram.json` のあるフォルダからの相対パスのパターン。`*` は 1 つのフォルダの中の任意の文字列、`**` はフォルダをまたぐ。
  値は空でない理由の文字列。
- 当たった画像は、`doc-orphan-png`(と `doc-orphan-svg`)を `info` にし、`accepted` に理由を入れる(今の `accept` と同じ出方)。
- 形の検査: `docImages` がオブジェクトでない、`keep` の値が空の文字列、知らないキーは、設定を読むときにエラーにする(今の `accept` と同じ)。
- `pnpm schema` で `schema/` を作り直す。README の「共通設定」と `check --docs` の節に書く。

### D4: 文言

- `doc-orphan-png` の文言を「どの文書からも参照されていない画像(PNG・JPG)」にする。`RULE_DOCS` も同じ。
- 文言の最後に、外し方を 1 行で足す: 「意図して置いているなら .svg-diagram.json の docImages.keep にパターンと理由を書く」。

## 実装の順

- U1: D1〜D4。テストで見ること:
  - SVG だけが参照されているフォルダの、参照されていない PNG と JPG を報告する。
  - `--svg-dir` の参照されていない JPG を報告する。
  - `docImages.keep` に当たった画像は info になり、理由が出る。`**` が下のフォルダに当たる。
  - JPG の参照で、ファイルが無いと `doc-image-missing`。
  - 文書を絞ると孤立の検査をしない(今までどおり)。
  - 設定の形の誤りがエラーになる。

## 見送ったこと

- フォルダを再帰でたどること: 文書と関係のないフォルダ(ソースのアセットなど)まで拾うおそれがある。必要なら後で、フォルダを設定で指定する形にする。
- GIF・WebP: 今回の依頼に無い。拡張子の並びに足すだけなので、要るときに足す。
