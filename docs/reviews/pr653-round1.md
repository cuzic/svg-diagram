# PR #653 レビュー round 1 — fix(ladder): はい/いいえ の語の白い下地をやめ、箱の枠を消さないようにする

対象: `git diff origin/main...HEAD`(5ea6bc14)。変更は `lib/emit-states.ts`、`lib/pptx/states.ts`、`test/decision-ladder.test.ts`、`examples/out/decision-ladder.svg`、ADR 0121 の状態の行(3 行目)。

## 結論

- Blocker 0 / Major 0 / Minor 1 / nit 3
- **converged: yes**

## 確かめたこと

1. **下地をなくしても、語が線・矢じり・箱に重ならないか**: 重ならない。252 通りを描いて測った。
   - 質問の数: 1 / 2 / 5 / 長い語。形と配置: box / diamond / numbered / 英語の長い語 / stretch とその組み合わせ。図の設定: 14px / width 380・480 / compact / canvas minText 20・26・32 / transparent。
   - いちばん小さいすきま: 線 5.16px、矢じり 5.00px、ひし形 6.55px、番号のバッジ 39px、箱 1.07px(m1)。
   - 「はい」は矢印の 3px 上にあり、「いいえ」は矢印の右 `cx + 6` から始まる。下地はもともと線の上に無く、何も隠していなかった。
2. **ほかに下地に頼っているものはあるか**: 無い。
   - `arrange === 'ladder'` を作るのは `lib/ladder.ts` だけ。verify は layout の labels を見ており、layout は変わっていない。HTML は SVG をそのまま使う。
   - svg-lint を 5 通りの形 × 7 通りの図で回した(既定・compact・canvas 26/32・transparent・dark・auto)。指摘は 0 件。
3. **PPTX の文字の位置**: 変わらない。塗りが `<a:noFill/>` になるだけ。
4. **テストは main で落ちるか**: SVG のテストも PPTX のテストも、main では落ちる。
5. **ladder でない流れ図の下地(Open question 2)**: down / right × 14px・canvas 20/26/32 で、箱の枠に重なる下地は 0 件。今回触らない判断でよい。
6. **ADR 0121 の 3 行目**: U1 = PR #645 は、その PR の題(ADR 0121 U1)と合っている。

## 指摘

| ID | 重さ | 指摘 | 対応 |
| --- | --- | --- | --- |
| m1 | Minor | 下地が無いのに、SVG の文字は snap4 のずれのぶん(最大 2px)動いたままになる。箱の枠に近づき(最悪 1.07px、ずらさなければ 2.43px)、PPTX(`l.ty` そのまま)とも縦位置が違う。 | 直した。ladder の語は `Math.round(l.ty)` に置く。テストで、語の基線が layout の `ty` と同じことを確かめる。golden の語の y が変わる。 |
| n1 | nit | 既存の「yes/no chips … lint」テストの ladder の場合は、chip の rect が無いので `containerOverflow` を確かめていない。 | コメントで、ladder に chip が無いことと、新しいテストを見ることを書いた(verdict の検査は残す)。 |
| n2 | nit | PPTX で、文字が chip に収まらない経路では、ladder でも塗りも線も無い空の chip の図形が残る。 | 直した。ladder ではこの図形を出さない。 |
| n3 | nit | 新しいテストは「下地の rect が無い」ことを見ていて、「語が枠から離れている」という不変条件そのものは見ていない。 | 回帰のテストとしては足りるので、そのままにした。m1 の基線の検査で、語の位置も固定した。 |

## Open questions への意見

- 一般の lint を今は足さない判断は妥当(connect・quadrant・plane などの意図的な重なりを洗い出す必要がある)。
- 安い一般の手当ては、emit 側で下地を内側に寄せること(上と左は ceil、右と下は floor)。必要になったら別の PR にする。

確かめていないこと: 字面は em 箱の近似で、画素では見ていない。PPTX は PowerPoint で開いていない。dim の帯はコードを読んで判断しただけで、描いていない。
