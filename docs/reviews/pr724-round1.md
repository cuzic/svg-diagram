# PR #724 レビュー round 1（Opus）

対象: `lib/verify-core.ts` で、slide の図（`day`）に残す規則に `glyph-missing` を足す（#717）。

## 結論

Blocker・Major なし。

## 確かめたこと

- slide の図で規則を絞るのは `lib/verify-core.ts` の 1 か所だけ。CLI の check / build、デッキ、pptx、MCP、部品を選んで描く経路も同じ結果を使う。JSON の spec の図は常に doc。
- 二重には出ない。ターミナルの出力（`outs`）は `missingGlyphs` が読む鍵に入らず、ターミナル部品の検査だけが拾う。
- id・図の題名・ノートなど、描かない文字では出ない。
- テストは修正前に落ち、修正後に通る。既存の day の例で新しい警告は出ない。

## 指摘と対応

- Minor: README の `layoutCheck` の段落が「`day:` の図は `density` 以外を検査しない」と古い。→ 直した。
- Minor: ターミナルの `comment`・`note` の ✅ は theme の図でも警告にならない。→ 今回の変更の前からあるので、この PR では変えない（別の issue の候補）。
- Nit: ADR 0137 に #717 の一行を足す。→ ADR は決めたときの記録なので変えない。
- Nit: ブランチが origin/main より古い。→ 重なりは無い。
