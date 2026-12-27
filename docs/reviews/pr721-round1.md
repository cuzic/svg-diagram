# PR #721 のレビュー(Opus、1 回目)

対象は最初の差分。

確かめたこと:
- golden: 直す前と後で `check-diagram --drift --rebuild examples/*.ts` の結果が同じだった。
- 座標: group・columns・discussion の中に置いても、ラベルと図の大きさは同じ座標で比べている。
- `VerifyCtx` を作るのも、check hook を呼ぶのも `lib/core.ts` の 1 か所だけである。

| ID | 重さ | 指摘 | 対応 |
| --- | --- | --- | --- |
| M1 | Major | `density: 'compact'` の図では「延長申請」が今も図の外に出る(図の上に 14px)。詰めた図に問題があれば通常の間隔に戻す判定が、`statesProblems` を図の大きさなしで呼んでいて、このはみ出しを数えないため | 戻す判定で、帯を上下に `pad.y` だけ広げた枠をはみ出しの基準にした。テストを足した(直す前のコードでは落ちる)。`lib/bands/discussion.ts` で graph と tree を選ぶ判定は変えていない。はみ出すラベルのある graph が選ばれても、`check` で止まる |
| m1 | Minor | `check` が build より厳しい。`svg-lint` は 2px までのはみ出しを許すので、0.5〜2px 出たラベルは build では通るのに、`check` だけが止める | `check` の許容を `svg-lint` と同じ 2px にした |
| m2 | Minor | ADR の「今の図は変わらない」は言い過ぎ。帯の上下に `pad.y` より外まで出ていたラベルは動く(上下の余白が小さい図、帯の間に置いた図) | ADR 0123 D6 の書き足しを「動きうる」に直した |
| n1 | Nit | `VerifyCtx.canvas` は必ず入るので、必須にしてよい | 必須にした |
| n2 | Nit | 2 つ目のテストは `check` の文言しか見ていない | 変異で確かめた(check hook で canvas を渡さないと、`check` は通るのに build は `top` で止まる)。PR 本文に書いた |

Blocker 0・Major 1・Minor 2・Nit 2。Major があったので 2 回目を行う。
