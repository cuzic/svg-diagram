# PR #664 レビュー round 4: Claude のスライドへの書き出し(ADR 0122 S2a)

- 対象: `feat/slides-export` の 0c5bfd60(round 3 への修正)。round 3 は `docs/reviews/pr664-round3.md`
- 実行したもの: `node --test test/slides-export.test.ts test/side-effects.test.ts`(13/13 合格)、`tsc --noEmit`(エラーなし)。CLI はスクラッチ(`/tmp/claude-1002/s/094112423389/scratchpad/rev664r4/`)で、手で作ったデッキ、壊れた `uploads.json`(`{bad`・`null`・`{}`・`"str"`・`[null]`・`[1,"x"]`・フォルダ)、`uploads.json` だけのフォルダ、ファイルの `--out`、絵のある書き出しへの `--urls` と再書き出し、ソースが失敗するときの前の書き出し、前の書き出しへのシンボリックリンクを試した。

## 結論

**収束(yes)**。Blocker 0、Major 0、Minor 0、nit 2。

---

## round 3 の指摘の状態

| 指摘 | 状態 |
|---|---|
| M1 手で作ったデッキのスライドを消す | **解決**。`deck.json` と `s01.html` のフォルダは終了 2、`✗ hand is not empty and holds no earlier export of svg-diagram slides (project/deck.json and uploads.json)…` で何も消えない。テストあり |
| m1 壊れた `uploads.json` で消したあとに落ちる | **解決**。読み取りと形の確認を `--out` の確かめへ移した。`{bad`・フォルダは「cannot be read」、`null`・`{}`・`"str"` は「is not a list」で、どれも終了 2、何も消えない。`[null]`・`[1,"x"]` は要素を捨てて通る(`u?.file` と型の確認。消すものは `^assets\/\d+\.(svg|png)$` だけなので害はない) |
| m2 ファイルの `--out` でスタックトレース | **解決**。`✗ f is a file: give a folder`、終了 2 |
| m3 `UNREAD` の道のテスト | 見送り(依頼どおり数えない) |
| n1・n2 | そのまま(nit) |

---

## Blocker

なし。

## Major

なし。

## Minor

なし。

---

## nit

- n1. ADR 0122 の D6 の文(`:115`)は「(と D5 の `assets/`・`uploads.json`)」のままで、`uploads.json` が絵の有無によらず毎回書かれ、前の書き出しの目印になったことが書かれていない。`--out` に渡せるフォルダ(新しい・空・前の書き出し、ほかは断る)の決まりも ADR には無く、README にだけある。1 文足せば揃う。
- n2. round 3 までの nit(大きい `SOURCE_DATE_EPOCH` の文言、最初のソースの設定が壊れたときのスタックトレース、消してから書くので書く途中の失敗で前の書き出しを失うこと)は、そのまま。なお、このコミットより前の版で絵なしに書き出したフォルダ(`uploads.json` が無い)は、今は「前の書き出しでない」として断られるが、まだ出していない版なので数えない。

---

## 確かめて問題がなかったこと

- **毎回の `uploads.json`**: 絵のない書き出し(`chart-combo.ts`)は `uploads.json` に `[]\n` を書く。絵のある書き出し(`image.ts` と `chart-combo.ts`)は `assets/00.png` を並べる。
- **再書き出し**: 絵のある書き出しに `--urls 0=/_blob/abc` を入れたあと、`chart-combo.ts` だけで書き出すと、`s01`・`s02`・`assets/00.png` が消え、`figure.html` と `uploads.json`(`[]`)になる。利用者が置いた `assets/keep.png` と `project/slides/notes.txt` は残る。
- **消す前に断る**: `--out` の確かめ(ファイルか、目印があるか、`uploads.json` が読めて配列か)は、ソースを読む前に終わる。ソースが失敗すると(`nope.ts`)終了 1 で、前の書き出しのファイルは 6 つとも残る。
- **目印の片方だけ**: `uploads.json` だけ(`deck.json` なし)のフォルダは断られる。
- **シンボリックリンク**: 前の書き出しへのリンクを `--out` に渡すと、リンク先を前の書き出しとして扱い、`assets/00.png` を消してから書く。利用者のファイルは残る。
- **`--urls` にファイル**: 「holds no project/slides」で終了 2(このコミットの変更ではないが、揃っている)。
- テストの更新(`files` の並びに `uploads.json`、再書き出しで `[]\n`、手で作ったデッキを断る)と `side-effects.json` の数(227)は、実装と合う。
