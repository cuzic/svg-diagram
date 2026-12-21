# PR #659 レビュー round 1 — fix(curve): canvas で軸の余白が広がった分だけ帯を高くし、線の範囲を縮めない

対象: `git diff origin/main...HEAD`(d6f58287)。レビューは、差分だけを渡した別のエージェント(Opus)がした。

## 結論

- Blocker 0 / Major 1 / Minor 2 / nit 3
- M1・m1・m2・n3 は、このラウンドで直した。n1・n2 は直さない(下の表)。

## 確かめたこと(レビュアー)

- height 220 / 60 / 43 / 42 / 30 / 10 / 0 / −50 を、canvas なし・canvas minText 32 / 64・`'slide'`・`slide + fill`(canvas なし)で試した。canvas なしと fill では帯の高さが `height` のままで、線の範囲は 178px。canvas では線の範囲がちょうど `height − 42` で、丸めの誤差はない。
- minText 64 で高さ 720 を超えると、既存の `slide-canvas-overflow` が出る。
- 新しい finding は checkDiagram・renderDiagram・legacy core のどれでも出る(どれも `layoutFindings` を通る)。
- JSON spec に curve は無い。PPTX は curve を画像で出すので、SVG と同じ。curve の高さを前もって見積もる処理(fit・デッキの予算)は無い。

## 指摘と対応

| ID | 場所 | 指摘 | 対応 |
| --- | --- | --- | --- |
| M1 | `lib/layout-curve.ts` | 横方向も逆になる。canvas では軸ラベルの幅 `round(44k)` が広がるが、`width` を書いた curve は広がらない(minText 64・width 180 で `axisX 751 > axisRight 722`)。finding も出ない | 直した。`axisRight = max(axisX, …)` で押さえ、幅が残らないときも finding を出す。規則名を `curve-plot-height` から `curve-plot-size` にした。テストを足した(変異で落ちることを確認) |
| m1 | `lib/layout-curve.ts` | height 42 以下の帯では、平らにした軸と `xLabel` が帯の下にはみ出す(height 10 で次の帯の文字に重なる)。height 0 以下では帯の高さが 0 以下になる | 直した。帯の高さを `max(height, 42) + 余白の増えた分` にした(height > 42 の出力は同じ)。`curve()` は正の数でない height を throw する。テストを足した(変異で落ちることを確認) |
| m2 | `test/canvas-icon-scale.test.ts` | canvas のテストが `>=` だけなので、帯が広がりすぎる変異では落ちない。境界の 42 / 43 も見ていない | 直した。線の範囲を等号で比べ、height 42 は報告・43 は報告しないこと、width 30 は報告・120 は報告しないことを足した |
| n1 | `lib/bands/curve.ts` | メッセージに実際の height が出ない | 一部対応。残った範囲(幅×高さ)を出す。height そのものは laid-out に持たせない(帯の位置で分かる) |
| n2 | `lib/types/figures.ts` | `CurveOpts.height` の説明に、canvas で帯が高くなることが無い | 直さない。README と ADR 0052 D5 に書いた |
| n3 | `docs/reviews/pr656-round1.md` | m1 の行が「持ち越し」のまま | 直した。この PR で直したと追記した |
