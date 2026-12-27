# PR #710 のレビュー(Opus、2 回目)

対象: 62c07224。1 回目の M1・m1・m2・n1 の対応は正しい。`beforeFail` に TDZ は無く、使い方の誤り(`usage`、終了コード 2)では 1 行を出さず、1 行が 2 回出る道も無い。

| ID | 重さ | 指摘 | 対応 |
| --- | --- | --- | --- |
| m4 | Minor | `--png` の PNG を書く所(`mkdirSync`・`rmSync`・`writeFileSync`)が try の外で、投げると 1 行を出さずに落ちる | try で囲み、`fail()` に流す(`cannot write the PNGs to DIR: …`) |
| m5 | Minor | 全部のデッキが読めないときも `✓ 0 slides: …` を出してから `✗ nothing was written` | ADR D4 のとおり誤りの前に出す。印と数え方は 1 回目の m3 と同じく段階 1c で(PR の Open questions 2) |
| n4 | Nit | その段で何もしないスライドでも戻る | 費用は無視できる。直さない |
| n5 | Nit | `>= 18` は何もしない段の戻りも数える | 図の段だけ戻さない変異は 12 回で落ちる。直さない |
| n6 | Nit | 1 つのデッキの誤りの並びが、終わった順からスライドの順になる | PR 本文に書いた |

Blocker 0・Major 0・Minor 2・Nit 3。
