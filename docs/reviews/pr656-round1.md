# PR #656 レビュー round 1 — fix(canvas): swimlane・bpmn の記号とアイコン、stateDiagram のアイコン、curve の軸ラベルを文字と同じ倍率にする

対象: `git diff origin/main...HEAD`(7a54e9cf)。レビューは、差分だけを渡した別のエージェント(Opus)がした。

## 結論

- Blocker 0 / Major 2 / Minor 3 / nit 1
- Major 2 件と m2・n1 は、このラウンドで直した。m1・m3 は持ち越す(下の表)。

## 確かめたこと(レビュアー)

- canvas の無い図の SVG は、親コミットとバイト単位で同じ(stateDiagram、明示の列の swimlane、`cols: 'auto'` の横・縦、curve)。例外は slide の `fill` の curve で、M2 として指摘された。
- PPTX は SVG と合う。swimlane・bpmn・curve は画像で出し、stateDiagram は laid-out の `ic.size` を使う。
- curve の描く大きさ・測る大きさ・`textSizes` は、canvas の上で一致する。
- 流れのラベルのチップの評価の変更(上下の端)を元に戻すと、`test/spec.test.ts` の catalog × canvas のテストが落ちる。
- 全テスト: 7 件が落ちる。どれもフォント・絵文字・lint の環境に由来し、親コミットでも同じように落ちる。

## 指摘と対応

| ID | 場所 | 指摘 | 対応 |
| --- | --- | --- | --- |
| M1 | `lib/layout-swimlane.ts` | 明示の列の記号が `round(44 × g)` まで大きくなる。そのため列の幅が狭い(`fit: 'shrink'`、列が 13〜14)と、記号が隣の箱に重なる。それでも何も報告されない | 直した。記号の大きさを `min(拡大後, floor(列の幅 − 8))` に抑える。canvas の外では列の幅が 60px 以上なので、この上限は効かない(golden は変わらない)。テストを足した(変異で落ちることを確認) |
| M2 | `lib/layout-curve.ts` | canvas の無い slide の `fill` で、curve の軸ラベルが 14px から変わる。依頼の「canvas の無い図は同じ」に反する | 直した。軸ラベルを note の役割で描くのは canvas の上だけにした。canvas の外(`fill` を含む)は 14px のまま。テストを足した(変異で落ちることを確認) |
| m1 | `lib/layout-curve.ts` | 軸の周りの余白は `k` 倍になるが、帯の高さは変わらない。そのため minText が大きいと描く範囲が縮む(高さ 220 で minText 64 なら 28px)。高さが小さいと軸が上下で逆になる | 持ち越し。既定の高さと canvas の上限(minText 32 で 124px)では読める。height の拡大か下限の検査は、別の Issue で判断する。→ PR #659 で直した(帯を余白の増えた分だけ高くする。`curve-plot-size`) |
| m2 | ADR 0089 D3 | 「列の幅・`fit` で変えない」に canvas の扱いが書かれていない | 直した。D3 に「canvas では文字と同じ倍率。列の幅 − 8px まで(#531、PR #656)」と書き足した |
| m3 | `test/canvas-icon-scale.test.ts` | 大きさしか見ていない。配置(stateDiagram の `ICON_H`、curve の `labelGap`・`AXIS_BOTTOM_GAP`)の変異は落ちない | 一部対応。M1・M2 の再現テストを足した。配置の幾何のテストは持ち越す |
| n1 | README / icons.md | 「swimlane のタスク」の範囲が、README と icons.md で食い違う | 直した。両方を「bpmn と swimlane `cols: 'auto'` のタスク」にそろえた。明示の列の step・box のアイコンは固定だと書いた |
