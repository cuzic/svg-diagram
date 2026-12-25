# PR #712 のレビュー(Opus、3 回目)

対象: 2 回目の直し(c6fb8946)。2 回目の直しは確かめた。絵の印は `resolveImageBand` だけを囲み、フォントやアイコンは読まない。`recordLoads` は ESM の `.ts`/`.js`、JSON、CommonJS の `require`、`createRequire`、`?svg-diagram-fresh` のどれでも呼ばれる。symlink とハードリンクも正しく扱われる。

| ID | 重さ | 指摘 | 対応 |
| --- | --- | --- | --- |
| M1 | Major | 補助のモジュールが読み込みのときに公開の `renderDiagram()` で `image()` の図を描くと、その絵の読み込みに「スライドの絵」の印がつき、2 枚目より後のスライドが絵の変化に気づかない(2 回目の M1 と同じ種類で、別の公開の入口) | 印をつけるのは、デッキが図を描く呼び出し(`deck-render-figure` の `renderDiagram` に内部の `slidePictures`)の間だけにした。補助の `renderDiagram()` や `checkDiagram()` の読み込みはデータとして (2) に入る。テストを足した(直す前のコードでは落ちる) |
| m1 | Minor | `child_process` や `worker_threads` で読んだものは記録されず、「限界」にも書いていない | ADR の「限界」に書いた |
| n1 | Nit | ローダーが読み込んだ後にファイルを読み直してハッシュしているので、その間の保存を取り違えうる | ローダーが受け取った中身をそのままハッシュする(CommonJS で中身が無いときだけ読み直す) |

Blocker 0・Major 1・Minor 1・Nit 1。Major の直しは小さく、2 回目と同じ種類なので、レビューはこれで終える(3 回の記録が残る)。
