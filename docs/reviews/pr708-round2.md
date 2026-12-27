# PR #708 のレビュー(Opus、2 回目)

対象: 38fccdc3。1 回目の 8 件(B1・M1・M2・m1・m2・m3・n1・n2)はすべて直った。固定した Liberation Mono で 3 つの試し 59 件と `helpers/text-engine` を読む 66 ファイルが通り、固定しない機(DejaVu Sans Mono)でも落ちるものは無い。`WIDE` は U+0000〜U+10FFFF で origin/main と同じ。

| ID | 重さ | 指摘 | 対応 |
| --- | --- | --- | --- |
| n1′ | Nit | `EngineFonts` の注が、Node も `wght` を当てないように読める | 「Node の道は可変フォントに当てる」と書き直した |
| n3 | Nit | `spec-terminal.test.ts` の注が文の途中で終わる | 文を閉じた |
| n4 | Nit | ADR 0137 に足した行が、MCP が今そうなっているように読める | 「MCP は ADR 0139 D5 の後」と足した |
| n5 | Nit | PR 本文の「35 ファイル」は今 36 | PR 本文を直した |

Blocker 0・Major 0・Minor 0・Nit 4。
