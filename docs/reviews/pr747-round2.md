# レビュー: PR #747(ADR 0146 U3 本線と枝分かれの例と「表を図に替える」) 2 回目

- レビュアー: Opus
- 回: 2 回目(head 3c143a9a)
- 件数: **Blocker 0・Major 0・Minor 1・Nit 2**(収束)
- 方法: 差分を読み、ワークツリーで `./bin/svg-diagram check --strict` を走らせた(例そのものと、下に書く 3 つの変形)。変形のファイルは確かめた後に消した

## 1 回目の指摘の扱い

| 指摘 | 扱い | 確かめたこと |
|---|---|---|
| M1 gap 48 と spacer | 直った(私の指摘の理由が誤り) | 下の「M1 について」 |
| M2 golden 未追跡 | 指摘が誤り(push 前の状態を読んでいた) | `examples/out/mainline-branches.svg` と `pptx-golden.json` の項目がコミットに入っている |
| m1 MCP のデッキ | 直った | 「CLI のデッキには置ける。MCP の `render_deck` には置けない」 |
| m2 例の筋 | 直った | 既存の顧客は審査から枝に入り、前回の契約 → 変更点の確認 → 更新の合意 を経て、承認・契約を飛ばして準備へ戻る。筋が通る |
| m3 G1・G4 | 直った | 「書き間違えても検査は気づかない」「枝に置ける箱の数は、分かれる段から戻る段までの列の数まで」が足された |
| m4 例の 1 行目 | 直った | 「上へ出る枝は本線に戻らずに終わる」 |
| m5 `route: 'straight'` | 直った | 例から外し、「`elbow` にしない」と書いている |

`check --strict examples/mainline-branches.ts` は `accept` なしで ✓。SVG の上下の 3 本の線は、どれも x が両端で同じ(378、234、670)で、ラベルは線の横(x + 22〜43)に出ている。

### M1 について(1 回目の私の指摘の誤り)

コーディネーターの試した結果は正しい。gap を外すと、ラベル付きの上下の 3 本の線がどれも「label overlaps its own end」で止まる(私も再現した)。私の読み落としは次のとおり。

- `prepareConnectorGaps` の `idsIn`(`lib/layout-connect-gaps.ts` 24 行)は、帯の `id` と `childrenOf` の子しかたどらない。`chevron` の段の `id`(c1〜c6)は子の帯ではなく項目の中にあるので、`verticalGaps` の `above.has(f.id)` / `below.has(t.id)` が当たらず、ADR 0069 D1 の自動の広げが効かない。
- spacer を挟むかどうかとは関係がなかった。spacer を外して gap を残すいまの形が正しい。

## Minor

### m1. 「`diagram({gap: 48})` くらい」の数字の根拠

gap を 32 と 40 に替えても `check --strict` は通った(このラベルの長さで)。検査のメッセージも「widen the gap between the boxes to 32px or more」と言っている。48 で困ることはないが、ガイドの数字が根拠のある値に見えてしまう。

- 直し方の案: 「既定の間では、ラベルが端の箱に重なって止まる。検査が示す値(このラベルなら 32px 以上)まで `gap` を広げる」とする。
- あわせて、chevron の段の id を自動の広げが見ないこと(上の M1 について)は、この PR の外の直し(`idsIn` に chevron の項目の id を入れる)になる。gap を書かずに済むようにするなら、別の issue にする。ADR 0146 の「あわせて見つかった既存の不具合」に 1 行足すのでもよい。

## Nit

- n1. `steps` で書く人のために、段の指し方を 1 つ書くとよい: `steps(items, {id: 's'})` と `connect('s#2:bottom', 'b1:top', …)`。例の chevron を `steps` に替え、`s#n` で指す変形を作って `check --strict` で確かめたところ、通った。上下の線も垂直になった(x 234→234、380→380)。なので、1 回目の n4 の「steps でもそろうか」は解消した。
- n2. 表の「判断で分かれる流れ」の行の、例の欄が空のまま(1 回目の n1)。直さなくても困らない。

## 結論

Blocker・Major はない。上の Minor と Nit は、直しても直さなくてもマージしてよい。
