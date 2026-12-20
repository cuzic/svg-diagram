# PR #647 review (Opus, round 2)

Target: feat/ladder-stretch @ f2efe931e4990abe84199298a41baea5291de191

## Conclusion

The round-1 Major is fixed at its root. `rowsOf` now packs the row gaps with the same `margins` (`env.margins ?? 40`) that `ladder-height-bound` uses to fire, and the `betterW` probes use them too, because `env` passes through to the probes. All three round-1 reproductions now behave correctly. The new regression test fails when the fix is reverted. The README sentence from m1 is now accurate. The n1 decline is reasonable.

The margins change leaves default-pad DSL figures, spec figures without a canvas, and deck figures without a canvas or fill byte-identical in layout. It changes canvas figures and figures that set `pad`, as the PR says. It also changes `fill: true` slide figures that keep the default pad, and neither the PR body nor the commit message mentions that. I found nothing else. One nit.

## Previous round
- **M1: resolved.**
  - `lib/ladder.ts:77` hoists `margins`, and `:85` now calls `tooTall(stacked(rowG), w, margins)`. Firing (`:137`), scoring (`:138-153`) and `verify-flowchart.ts:11` use the same value.
  - Re-run of the round-1 reproductions, real measurer (scratch `r1.ts`):

    | Case | origin/main | PR |
    |---|---|---|
    | canvas 1130 / minText 26, 5 steps, no words | gap 32, h 472 | gap 28, h 452, **no** `ladder-height-bound` (452 + 74 ≤ 0.47 × 1130) |
    | canvas 1130 / minText 32, 4 steps | gap 32 | gap 30, no finding |
    | `pad: 60`, `width: 900` | gap 32 | gap 28, no finding |
    | `pad: 5`, `width: 800`, 5 steps | gap 25 (over-packed) | gap 28, no finding (packs only until it fits) |

  - Mutation: I reverted line 85 to `tooTall(stacked(rowG), w)` in a scratch copy. The new test "…review M1" then fails, so the test guards the fix.
- **m1: resolved.** The README now says 「行の間は、広げる前の列の幅で決める（折り返しが同じなら 'center' と同じ。質問が 1 行に減ると…詰めずに済むことがある）」, which matches the code (`rowsOf(chosen)` runs on the unwidened `qc` / `ac`). The PR body says the same.
- **n1: reasonably declined.** The PR table gives the reason: `'center'` `x0` is already fractional, and the difference is under 1px. This matches round 1's own assessment.

## Findings

### n1 (nit): the stated scope of the margins change leaves out `fill: true` figures, and the README does not say the margins are scaled
- Evidence:
  - The commit message of f2efe931 says 「canvas・pad を書いた図だけが変わる」. The PR body says 「既定の pad 20 の DSL の図は同じ」.
  - In `lib/core.ts:320`, `spacing.pad = Math.round(pad * scale)` applies whenever `canvas || slide`. With `fill: true`, `scale` is the fitted font scale, so `ctx.d.pad` (passed at `:278`) is no longer 20 and `margins` ≠ 40. This happens without `pad` set.
  - Scratch `fz.ts` used `prepareBands`, a stub measurer and `slideFitter`, with `{fill: true, slide: {maxHeight: 580, contentWidth: 1057}}` and 5 steps of `確確確確確N？`:
    - origin/main: gap 22, h 434.
    - PR: gap 20, h 424, margins 72, at the same fontScale 1.79.
  - This is consistent with the rule, since the diagram's real margins are 72. It is still a change that the PR does not list.
  - README 「余白は図の `pad` の 2 倍で、既定 40px」 does not say that on a canvas or with fill the pad is scaled. The finding's own message shows 74 or 92 there, for example 「高さ 606px / 幅 1130px」 on a 1130 canvas.
- Fix:
  - Add 「fill: true の図も（pad に倍率が掛かるので）変わりうる」 to the PR body.
  - Optionally append 「canvas と fill では倍率の掛かった pad」 to the README sentence. The JSDoc of `PublicEnv.pad` says "scaled on a canvas"; it could add "or by fill".

## Attempts that did not break it
- **Default output unchanged.** Scratch `cmp.ts` / `fz.ts` used a stub measurer and compared origin/main with the PR over 3, 5 and 7 steps, `width` 640 and 940, `slide` without fill, and 30 random default-pad figures. All laid-out bands are identical, and only the new `margins` field differs where it is set. Spec figures have no `pad` field (`schema/spec.schema.json`), so spec figures without a canvas are unchanged. Deck figures cannot carry a canvas or fill (`deck-render-figure.ts:128`, `deck-render-spec.ts:18`), so they are unchanged. The only golden ladder, `examples/decision-ladder.ts`, has no `pad` and no `canvas`.
- **Changed cases are all consistent.** Across 120 random main-vs-PR cases (canvas, fill, `pad: 30`), 33 differ. In every one, the difference is the finding's numbers (now the real width and height) or the gap moving to exactly the first value where `h + m ≤ 0.47 (w + m)`. One case (pad 30, h 211, w 499) newly fires, and its gap is already at the floor of 20 in both. No case added a problem.
- **`pad: 0`.** `margins` is 0 and stored as `out.margins = 0`. `verify-flowchart` uses `?? 40`, not `||`, so 0 is kept. At `width: 800`, the PR packs less (gap 30, h 373, which fits) than main (26). At `width: 600` with 7 steps, it fires with 「高さ 470px / 幅 600px」 at gap 25 (the floor with words).
- **`'stretch'` vs `'center'` with real margins.** Scratch `fz2.ts`: 70 random figures with the real measurer, over canvas 20/26/32, `pad` 0/8/40/60, compact, numbered, diamond and empty words. `'stretch'` was never taller, never had more problems, and never fired `ladder-height-bound` where `'center'` did not.
- **Spec.** `justify: 'stretch'` renders with q1 at the band's left edge. `'center'` is centred. `'start'` is rejected by `validateSpec` with a one-line error.
- **Probes.** `layoutLadder(..., env, true)` passes `env` (with `margins`) to every `betterW` probe, so the probes pack by the same rule as the figure.
- **Compact restoration.** `layoutStatesBand` re-runs with `{...env, space: 1}`, which keeps `margins`.
- **Checks.** `tsc -p .` is clean. `node --test test/decision-ladder*.test.ts`: 68 pass. `schema-files`, `docs-check` and `states*` tests: 57 pass.

## Notes (not findings)
- A ladder inside `row` / `areas` still compares its column width plus the diagram's `2 * pad`.
  - Example: `row([box, ladder 5 steps])` at `width: 1100`. The ladder is packed to 25 and told 「高さ 388px / 幅 560px … 段か sub を減らす」, though the whole diagram (about 388 + 40 tall, 1100 wide) fits a slide.
  - main does the same with 40, so this PR does not cause it. With `pad: 40` the PR makes it slightly more eager (margins 80).
  - It existed before this PR and is out of this PR's scope. It is worth an issue.
- On a canvas, `betterW` still probes band widths 380–900 and suggests `diagram({width: N})`, which a canvas figure cannot take. This was the same on main.
- The ADR's note on bundle growth is moot, since main dropped the bundle budgets in #641.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 0 / nit 1)
