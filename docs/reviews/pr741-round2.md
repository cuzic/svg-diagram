# PR #741 レビュー round 2（ADR 0146 本線と枝分かれ）

**Blocker 0 / Major 0 / Minor 1 / Nit 2 — converged: yes**

対象: `docs/adr/0146-mainline-branches.md`（bb7148db）。round 1 の指摘ごとに直ったかを確かめ、書き直した所に新しい誤りが無いかを
コードと例で確かめた。

## round 1 の指摘の確認

| 指摘 | 直ったか | 根拠 |
|---|---|---|
| B1 案 A は JSON spec で書けない | 直った | ADR:50-51 に書き、G5（ADR:67）として独立させた。案 B で G5 が消えること（ADR:97）、オーナーへの問い 2（ADR:115）、推奨の条件（ADR:110）も入った |
| M1 `steps` でも `graph-disconnected` | 直った | ADR:47-48、57-59（`connect()` の線だけを数える、と原因まで）、案 A の G2（ADR:78）と案 B（ADR:98）を `steps` にも広げた |
| M2 G3 の原因 | 直った | ADR:61-64 に丸めの判定と `levelSides` を書き、案 A の G3 を `levelSides` の延長に替えた（ADR:80）。golden が変わりうることも問い 3（ADR:116）に入った |
| m1 `--strict` と `accept` | 直った | ADR:59-60 |
| m2 `steps` に `id` が無い | 直った | ADR:94-95 |
| m3 `approvals` でずれる | 直った | ADR:81（オプション名 `approvals` は `lib/steps.ts:56` と合う） |
| m4 `tree` の `from` の不具合 | 直った | ADR:69-70（別の issue にする） |
| n1 列によって違う | 直った | ADR:62「列によっては 2px ほど」 |
| n2 `slides.md` の節 | 直った | ADR:76「新しい節」 |

## Minor

### m1: `.ts` の図をデッキに置くのは `{ref:}` ではなく `"figure": "x.ts"`。`.ts` の図は CLI のデッキだけ

- ADR:51「JSON のデッキでも、`{ref: 'x.ts'}` で `.ts` の図を置くことはできる（PR #740）」、ADR:109「依頼元のデッキは `.ts` の図を `{ref:}` で置いている」
- `{ref:id}` はスライドのページ番号への参照（README:84、ADR 0111）で、図を置く書き方ではない。PR #740 の例は `"figure": "highlight-table-top.ts"`
  （`examples/highlight-table-deck.json:12`、`:21`）で、`{ref:all}` / `{ref:summary}` は callouts と lead の中のページ参照（`:13`、`:20`）。
  `slides.md:57` も「デッキの `figure` に書いた `.ts`」と書いている。
- また `.ts` の図はファイルを読む CLI（`pptx-deck` / `serve` / `site`）のデッキでだけ置ける。`deck-spec-core.ts:1` の図は JSON spec で、MCP のデッキには
  `.ts` を渡せない。ADR:51 の「JSON のデッキでも」は「CLI で描く JSON のデッキなら」と限る。
- 推奨の理由（依頼元のデッキは `.ts` の図を使っている）そのものは正しいので、判断は変わらない。書き方だけ直す:
  「`"figure": "x.ts"` で `.ts` の図を置ける（CLI のデッキだけ。PR #740）」。

## Nit

### n1: G2 の直しは、矢印を描かない `steps`（`arrows: false`）では「つながっている」とみなさないほうがよい

- ADR:78。段の間に矢印の無い `steps` は、見た目も本線ではない。直すときは「段の間に矢印を描く `steps` と `chevron`」に限る、と書いておくと実装で迷わない。

### n2: G3 の直しは PPTX の golden も変わりうる

- ADR:83、116 は SVG の golden だけを書いている。線の経路が変わると `examples/out/pptx-golden.json` も変わる（AGENTS.md「PPTX の出力…レイアウト…の変更でも」）。
  費用の行に「PPTX の golden も」と添える。

## 確かめたが問題なし

- ADR:57-58 の G2 の説明は `lib/verify-connection-graph.ts:18` と合う。
- ADR:62-63 の G3 の説明は `lib/connect-geometry.ts:100` と `lib/layout-connect.ts:44-58` と合う。
- 新しく足した G5 と問い 2 は互いに合い、推奨（案 A を先に、G5 が要るなら案 B）は、依頼元が `.ts` の図を使っていることを前提にして筋が通る。
