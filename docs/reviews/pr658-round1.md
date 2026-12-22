# PR #658 レビュー round 1

対象: `origin/main...0a97b6c9`(ci/pptx-golden-on-pr)。レビュアー: Opus(新しいエージェント、差分だけを渡した)。

## 結論

Blocker・Major なし。`if:` の条件は正しく、ブラウザも要らない(`golden.ts` は文字幅をフォントのファイルから測り、PNG のフォールバックはハッシュに含めない。同じジョブの SVG の golden もブラウザ本体なしで通っている)。manifest の 227 件と `examples/*.ts` の 227 件は一致している。

## Minor

| ID | 指摘 | 対応 |
| --- | --- | --- |
| m1 | `golden.ts:40,45-49`: manifest にあって examples に無い名前(消した・改名した例)を見ない。`--update` はマージなので古いキーが残る | 見送り。この PR は「比べる場所を変える」だけで、`golden.ts` の判定は変えない。別の PR で直す |
| m2 | `test.yml`: 案内に run-id の調べ方と、`gh run download` の展開先が無い | 直した。`gh run list … -L 1` と `-D <一時ディレクトリ>` → `examples/out/` にコピー、と書いた |
| m3 | `pptx-golden.yml` はブラウザ本体まで入れ、比べる側は `install-deps` だけ。フォントが無いとき測り方が Chromium に落ち、作り直す側だけ黙って違うハッシュを書きうる | 直した。`pptx-golden.yml` も `playwright install-deps chromium` にした |

## Nit

| ID | 指摘 | 対応 |
| --- | --- | --- |
| n4 | `pptx-golden.yml:4`「compared and rewritten here」が古い | 直した |
| n5 | `test.yml` の golden ジョブ冒頭のコメントが SVG のことだけ | 直した |
| n6 | 「about 10 seconds」が未確認 | CI の実測(6 秒)に直した |
