# PR #647 review (Opus, round 1)

Target: feat/ladder-stretch @ 0b0f85221d0275dbb2231b70971e0600ddadd09b

## Conclusion

The `'stretch'` placement follows ADR 0121 D2. It adds the candidate widths above 360, decides the row gaps before widening, splits the spare width by the column-width ratio, gives all the spare width to the answers for diamonds, keeps the final box the same width as the question column, and moves the badge with its box. `'stretch'` was never taller than `'center'` in a 146-case fuzz. `'center'` SVG output is byte-identical to `origin/main` across 60 random figures, including canvas and `pad` cases.

There is one Major problem, in the `ladder-height-bound` margins change. The finding now uses `2 * pad`, but the row-gap packing still uses 40. The finding can now fire on a figure whose gaps were never packed, and it tells the author to cut steps. On a 1130 / minText 26 canvas, which is the setting this ADR is for, this is a new false finding compared with main. There is also one README inaccuracy and one nit.

## Findings

### M1 (Major): `ladder-height-bound` uses `2 * pad`, but gap packing still uses 40, so the finding fires on unpacked figures (new false info on canvas figures)
- Evidence:
  - `lib/ladder.ts` `rowsOf`: `while (tooTall(stacked(rowG), w) && …)` uses the default margins of 40. The firing check uses `tooTall(out.h, w, margins)` at `lib/ladder.ts:137`, and `lib/verify-flowchart.ts:12` uses `b.margins`. The rule's own comment (`verify-flowchart.ts:10`) says "taller than a 16:9 slide allows **even with its row gaps packed**". ADR D2 says 行の間の詰め方は同じ規則.
  - Reproduction (scratch `g.ts`): `diagram({canvas: {width: 1130, minText: 26, fit: 'content'}}).add(decisionLadder(5 steps like {q: 'N 番目の確認？', yes: 'N 番へ'}, '終わり', {yes: '', no: ''}))`.
    - PR: band h 472, w 1056, margins 74, **row gap 32 (unpacked)**. `ladder-height-bound` fires with "高さで大きさが決まり、幅を変えても文字は大きくならない。段か sub を減らす".
    - origin/main: same layout, no finding.
    - Packing with the real margins would bring the figure to about 412px, and 412 + 74 < 0.47 × 1130, so it would fit. The advice to cut steps is wrong.
    - The same happens at minText 32 with 4 steps and no words.
  - Plain `pad` (scratch `a.ts`, 4 steps of `N 番目の確認はできている？`):
    - `pad: 60, width: 900`: gap 32 (unpacked), yet it fires ("高さ 435px / 幅 900px = 0.48").
    - `pad: 5, width: 800`, 5 steps: the gaps are packed to 25, yet no finding fires. The figure was squeezed for nothing.
  - The `betterW` search scores the probe layouts with the real margins, but those layouts were packed with 40. Its advice therefore mixes the two rules.
  - The PR's margins test (`decision-ladder-stretch.test.ts`, the "2 * pad" test) uses an 8-step figure that is packed at either margin, so it cannot catch this.
- Fix: hoist `const margins = env.margins ?? 40` above `rowsOf` and use `tooTall(stacked(rowG), w, margins)` there too, so packing and firing use the same rule.
  - The goldens stay the same. The only example ladder is `examples/decision-ladder.ts`, which has no `pad` and no `canvas`.
  - Canvas or `pad` ladders made by users will pack differently. Say so in the PR.
  - Add a test: the canvas case above has no `ladder-height-bound` (or has its gaps packed). For `pad: 60`, a figure that fires has gap < 32 unless it is at the floor.

### m1 (Minor): README says the row gap does not change under `'stretch'`, but it does when the wrap changes
- Evidence: the README `justify` bullet says 「列の間（「はい」の矢印）と行の間は変わらない」. The PR body says the same.
  - Reproduction (scratch `h.ts`): `[{q: '本'×29 + '？', yes: '答え'}, 4 × {q: '短い？', yes: '答え'}]` with `'終わり'` at `width: 908`.
    - `'center'`: q1 has 2 lines, gap 30 (packed), h 386.
    - `'stretch'`: q1 has 1 line, gap 32, h 383.
  - The fuzz found the same in 6 of 146 cases (for example 28 → 32 and 20 → 26). This is correct behaviour (the height is still ≤ `'center'`), but the sentence is false.
- Fix: write 「行の間は同じ規則で、広げる前の幅で決まる（行が減ると詰め方が変わることがある）」, or keep only the 列の間 claim.

### n1 (nit): the stretched rects in the layout are fractional, while the SVG snaps them to the 4px grid
- Evidence (scratch `d.ts`, numbered, width 900): the layout has q at w 419.2 and the answers at x 513.2, w 366.8. The SVG draws `width="420"` and `x="512"`. PPTX and the anchors use 419.2. The difference is under 1px, and `'center'` already has fractional `x0` from `/2`, so this follows existing behaviour.
- Fix (optional): round the question column's share to `grid4` and give the rest to the answers, so the layout, the SVG and the PPTX agree.

## Attempts that did not break it
- **Height and errors (146 cases).** I fuzzed random widths from 420 to 972, canvas minText 20/26/32, `density: 'compact'`, numbered, diamond, empty and long yes/no words, 2 to 7 steps, and optional `sub`. `'stretch'` was never taller than `'center'`, and it never added a problem compared with `'center'`.
- **`'center'` unchanged.** Across 60 random figures, including canvas and `pad` 8/40, `'center'` SVGs are byte-identical to `origin/main`. The findings differ only through the intended margins change.
- **Diamonds.** A 40-character diamond at 940 and 1200 keeps its size (320 × 200). The diamond is left-aligned, and the height is equal to `'center'`.
- **Inside a row.** A ladder inside `row([box, ladder])` at 1100 fills its column exactly (560 → 1080). There are no problems.
- **Badges and edges.** Numbered badges sit at `r.x + 12 + r`. The final box has the question column's width. The answers end at the band's right edge (exact in the SVG after snapping).
- **Spec and schema.** The spec part passes `justify` through `build`. `schema-files` tests pass.
- **Test run.** `node --test test/decision-ladder*.test.ts`: 67 pass.
- **Cost.** About 2.5× layout time for `'stretch'` on wide figures (around 80 ms against 30 ms), with the same number of `betterW` probes. This is acceptable.
- **Canvas numbers.** The `ladder-height-bound` message now says 「幅 1130px」 on a 1130 canvas (main said 1096/1140). This is a real improvement.

## Notes (not findings)
- When the widest-wrap candidate is taller after packing, the code falls back to the `'center'` wrap. It does not try the best wider candidate that is not taller. This is safe but not optimal; I have no case where it matters.
- Inside row or areas columns, the finding still compares the column width plus the diagram's `2 * pad`. This approximation existed before the PR.
- There is no spec-level test that renders a `justify: 'stretch'` spec. The pass-through is trivial.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 1 / nit 1)
