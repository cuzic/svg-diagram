# PR #669 レビュー round 8（head 734434ea）

round 7 からの差分は `keepDotWithWord` の 3 点。1 つ目は、次の行の最初の atom の直前が「・」のときだけ移す（書いた改行と「・ Python」のときは移さない）。2 つ目は、語を集めるのを前の「・」で止める。3 つ目は、移す部分の頭が `CANNOT_START_LINE` のときと、残る行の末尾が `CANNOT_END_LINE` のときは移さない。

結果: **Blocker 0 / Major 0 / Minor 1 / nit 0。収束した。**

確かめたこと: `biome lint .` はエラー 0（warning 28 は既存）。`tsc --noEmit` は OK。`node --test test/wrap*.test.ts test/layout*.test.ts test/steps*.test.ts` は 103/103 pass。

## round 7 の指摘の確認

| 指摘 | 入力（幅） | main | round 7 | この PR |
|---|---|---|---|---|
| M1 | `JDK・データ・Go`（80） | `JDK・データ・` / `Go` | `JDK` / `・データ・Go` | `JDK・` / `データ・Go` |
| M1 | `（P1・データ・P2）`（80） | `（P1・データ・` / `P2）` | `（P1` / `・データ・P2）` | `（P1・` / `データ・P2）` |
| M1 | `言語は JDK・アプリ・Python を使う`（150） | `言語は JDK・アプリ・` / `Python を使う` | `言語は JDK` / `・アプリ・…` | `言語は JDK・` / `アプリ・Python を使う` |
| M1 | `基盤・API・データ・JDK`（120） | `基盤・API・データ・` / `JDK` | `基盤・API` / `・データ・JDK` | `基盤・API・` / `データ・JDK` |
| M1 | `あいうー・Python を`、`あいう・・Python を`（100） | （変わらず） | 行頭が `ー` `・` | main と同じ |
| m2 | `あいう（ JDK・Python`（100）、`（ P1・P1`（50） | （変わらず） | 行末に `（` | main と同じ |
| m3 | `言語は JDK・ Python を使う`（140） | `言語は JDK・` / `Python を使う` | 空白が消える | main と同じ |

M1、m2、m3 は直った。phrase と bunsetsu の両方で確かめた。round 7 の n1 もテストに入った。

## Minor

### m1（round 7 の m1 のまま）. glue でつながった英字の語のうち、途中のかけらが記号で始まると、語が割れる

`あ`,` `,`Foo`,`-`(glue),`Bar`(glue),`・`,`Go` を幅 100 で折ると、`あ Foo-` / `Bar・Go` になる（main は `あ Foo-Bar・` / `Go`）。`Node`,`.`(glue),`js`(glue) でも同じ。`styledAtoms` で、語の中に span の境目が 2 つあるときにしか起きない、まれな入力。直すなら、`from` を戻すときに、`line[from].glue` の間は続けて戻る。この PR のままでもよい。

## ランダム比較（main 対この PR。round 7 の m3.ts と real.ts を、そのまま流した）

| スクリプト | 比べた数 | 差 | main より悪い出力（はみ出し・禁則違反・行数・語の分割） |
|---|---|---|---|
| m3 dot | 489,272 | 1,770 | 0 |
| m3 nodot | 630,728 | 0 | 0 |
| m3 all | 1,120,000 | 1,770 | 0 |
| real | 960,000 | 106,322 | 0 |

round 7 で増えていた禁則違反（m3 all 1,522、real 7,322）は 0 になった。
