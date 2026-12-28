# PR #748 レビュー 2 巡目(head a525f1d0)

- Blocker: 0
- Major: 0
- Minor: 2
- Nit: 0

確かめたこと: `npx tsc --noEmit -p .` は通る。`node --test` で `charts-compare`(32)・`framed-text`(7)・`wrap-long-words`(16)・`charts-bubble-butterfly-combo-harvey`(21)はすべて通る。1 巡目と同じ入力の組(compare の注記 12 種 × 幅 7 通り、heatmap の行名・列見出し・corner)を origin/main と比べ直した。今まで通っていた入力で出力が変わったのは `heatmap` の `corner: 'Internationalization'`(幅 640)だけだった。この語は幅 138px で、89px の列(入る幅 `rowW - 8` = 81px)には語のまま入らない。前は列からはみ出していたので、折れたのは正しい。

## 1 巡目の指摘の扱い

| 指摘 | 結果 |
|---|---|
| B1 D7 のテストが落ちる | 直った。正規表現を `/breakLong(: \| = )false/` に変え、rating table の引数を `breakLong?: boolean` にして数えられないようにした。一覧は `['charts-base.ts', 'comic/reserve.ts']` のまま。README 2177 行も直した |
| m1 heatmap の corner | 直った。`cornerLs = cellWrap(corner, rowW - 12, rowW - 8, true)` を 1 回だけ計算する。語のままで試してから折る。描く位置は `x + 4` なので、右端は `rowW - 4` で収まる(n1 もこれで解消) |
| m2 ruled の見出しを折る幅 | 直った。折るときの幅は ruled なら `colW - 16`、そうでなければ `colW - 8` |
| m3 注記も語のままで先に試す | 直った。`tryFit(...) ?? fit(..., true)`。上の比較で、前から通っていた注記の出力は 1 つも変わっていない |
| m4 `fail` の文言 | 変えない、とのこと。今もメッセージは出うるので、それでよい |
| m5 テスト | 一部直った(heatmap の行名と `problems` が空であること、harvey の注記)。残りは下の m1 |
| m6 説明書き | README は直った。残りは下の m2 |
| n2・n3 | 直していない。どちらも直さなくてよい |

## Minor

### m1. 回帰のテストがまだ無い(1 巡目の m5 の残り)
この PR の要点は「語のままで入るなら折らない」で、heads の 2 段目(`colW - 8` で語のままで試す)と、今回足した注記・corner を語のままで先に試すところがそれにあたる。どれを消しても、今のテストは通ってしまう。例として、余白 2〜8px に入る列名を 1 つ置き、その列名が 1 行のまま描かれることを確かめる。ruled と unruled の両方で、ruled の 1 段目(`colW - 16`)と 2 段目が分かれる所を 1 件ずつ入れれば足りる。

### m2. skills の参考資料と ADR 0120 に一言(1 巡目の m6 の残り)
- `skills/svg-diagram/references/charts.md`: compare・harvey・heatmap は、セルより長い語(URL など)を語の中で折る、と 1 行。今までは拒否されるので、図を作る側が語を短くしていた。
- `docs/adr/0120-text-within-rules.md`: D1 の `breakLong: false` の呼び手の所か U3 の行に、「表の形の図表のセルは #639 で折る(rating table の行名は割らない)」と 1 行。issue では U3 と一緒にやる予定だったので、先に入ったことを残しておく。

どちらも、マージを止める理由にはならない。
