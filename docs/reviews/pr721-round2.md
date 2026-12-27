# PR #721 のレビュー(Opus、2 回目)

対象は 1 回目の直しまでの差分。

| ID | 重さ | 指摘 | 対応 |
| --- | --- | --- | --- |
| M1 | Major | テストで `density`(`'compact' \| undefined`)を `assert` のメッセージに渡していて、`pnpm typecheck` が落ちる | `String(density)` にした |
| m1 | Minor | compact から通常の間隔に戻す条件が厳しくなった(帯の上下 + `pad.y` を見る)。`density-compact-restored` の知らせの文が、図の上下に出るラベルに触れていない | ADR 0123 D6 に書き足した。知らせの文と規則の説明に「図の上下に出るラベル」を足した(`pnpm schema` で作り直した) |
| n1 | Nit | `room` の計算が 2 か所にある | `labelRoom(env)` 1 つにまとめた |

Blocker 0・Major 1(テストの型だけで、作り直しの範囲は狭い)・Minor 1・Nit 1。収束とした。
