# PR #711 のレビュー(Opus、1 回目)

対象: 1 回目のコミットの差分(ADR 0140 段階 1b)。関係するテスト 122 件が通る。D2b のテストは、`font-metrics.ts` を main に戻すと「等幅の中の日本語: after another slide」で、その場で測るのを外すと「狭い段で折り返す: alone」で落ちる。

| ID | 重さ | 指摘 | 対応 |
| --- | --- | --- | --- |
| m1 | Minor | 描くスライドの文字が 0 件だと `measureAll` がフォントを試さず、フォントのファイルが無いとき、その場で測るのが誤りを投げてデッキ全体が落ちる(まとめて測れば Chromium に替わるところ) | 誤りは `measure` を自分で選んだときだけ投げ、ほかは今までの仮の幅にする |
| m2 | Minor | README の「どのデッキのどこに置いても同じバイト」は言い過ぎ(ページ番号・目次・道しるべ、`measure: chromium`) | 「スライドに書き込まれるものが同じなら」「chromium では保証しない」に直した |
| m3 | Minor | id の数字が一度変わるのは `site` だけでない(`serve`・`slides`・`overlay`) | README に足した |
| n1 | Nit | `slots(family, weight)` を run ごとに作る | `shape()` の始めに 1 回 |
| n2 | Nit | emoji の 2 番は JA_FONTS では使われない(色の絵文字は輪郭にしない)。edge の道は sans だけを 1 番で借りる(前からの違い) | ADR の「限界」に 1 行 |

Blocker 0・Major 0・Minor 3・Nit 2。Blocker・Major が無いので 2 回目は行わない。
