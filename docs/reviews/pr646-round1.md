# PR #646 review (Opus, round 1)

Target: feat/pad-xy @ 319ce6028f504c3d83b3e105c97bcc251dba2776

## Conclusion
The U2 design is carried through correctly where checked: `pad` is normalised once in `prepareBands`, the 4px floor goes on each side after scaling in `prepareLayoutAt`, no reader of the old `d.pad` remains (lib/, bin/, root *.ts, test/; `tsc` exits 0), `width: 'fit'` uses the floored `padX`, and the spec, selective and deck paths accept `pad: {x, y}` and reject a number. The nested-`<svg>` mapping in `svg-lint` handles x/y, viewBox, `preserveAspectRatio` (including `none`), nested-in-nested and transforms, clips to the viewport, and leaves the other four checks unchanged for elements that are not nested. The height deviation (drawn bottom + 4 instead of + padY) is sound. But an existing test pins the old "left/top is not an overflow" rule and now fails, and there are Minor gaps around the nested-`<svg>` fix and the hint text. converged: no

## Previous round
None (round 1).

## Findings
### B1 (Blocker): an existing test still asserts that a shape past the left or top edge is not an overflow, and it now fails
- Evidence: `node --test test/pad-xy.test.ts test/svg-lint.test.ts test/spec*.test.ts` → 390 tests, 1 fail: `overflow: a stroke is not counted; a shape past the left or top edge is not an overflow` (`test/svg-lint.test.ts:129-132`), actual `{dx: -350, dy: -150, left: 50, top: 50}`, expected `null`.
- Fix: keep the stroke assertion; assert the new `{dx: -350, dy: -150, left: 50, top: 50}`. Run the full suite before merge.

### m1 (Minor): the nested `<svg>` clip reads the `overflow` attribute before the `style` property and ignores stylesheet rules
- Evidence: `lib/svg-lint.ts` reads `el.attrs['overflow'] ?? style`. With `overflow="hidden" style="overflow: visible"` geometry gives `null` while the circle draws 24px past the left edge (missed error); the reverse gives a false error. A `<style>.v{overflow:visible}</style>` rule is also missed. No emitter in the repo does this, but `lint` checks foreign SVG too.
- Fix: inline style, then stylesheet, then attribute; add the attribute-vs-style case to the tests.

### m2 (Minor): `lint --engine browser` does not clip nested `<svg>` viewports, so the engines disagree on the new left/top check and on nested-in-nested
- Evidence: face near the left edge: geometry `null`, browser `{"dx":-136,"dy":-86,"left":24}`; nested-in-nested (inner visible, outer hidden): geometry `null`, browser `{"dx":20,"dy":20}`. `svg.getBBox()` does not clip. `test/svg-lint-browser.test.ts` has no nested-`<svg>` scene.
- Fix: hide clipping nested `<svg>`s before `svg.getBBox()` and union in the intersection of their content (mapped through the screen CTMs) with their viewport; add the scenes to the parity test.

### m3 (Minor): the new overflow hint is wrong when only `left` is set, and the sentence prints negative "runs past" amounts
- Evidence: `{dx: -10, dy: -10, left: 6}` → `content runs past the canvas by -10px horizontally and -10px vertically, 6px past the left edge (pad: {x: 0} keeps the top and bottom margin)`. `pad: {x: 0}` cannot fix a left overflow. `lint-svg.ts` prints its Japanese hint for left or top alike.
- Fix: name only the sides exceeded; attach the `pad: {x: 0}` hint to `top` only, and say to raise `pad.x` for `left`. Same in `lint-svg.ts`.

### m4 (Minor): the ADR was not updated for the implemented stage or the deliberate deviation
- Evidence: no `docs/adr/` change; the status line still says `実装は U1 から`; D1.2 still says `描いた下端 + 余白` and that the default height is always larger.
- Fix: update the status line and add the `+ 4` deviation with its reason to D1.2.

### n1 (nit): a nested `<svg>` without numeric width/height ignores its `x`/`y`
- Evidence: `<svg x="-50" y="0"><rect width="40" height="40"/></svg>` → geometry `null`, browser `{"left":50,...}`. Documented by the `shortcut:` comment; no emitter produces it.
- Fix: still translate by `x`/`y`, skipping the viewBox mapping and the clip.

## Notes (not findings)
- Height deviation (`+ 4`): sound. `ceil(bottom/4)*4 + 4` keeps half the thickest stroke below the drawn bottom; with padY ≥ 8 the stacked height already exceeds it, so existing figures do not change. Measured on width 941 with a two-box row: pad 0–3 → box y=4, h=53, H=64; `pad: {y: 0}` → H=64; pad 6 → y=8, H=68. No overflow.
- Edge values: pad 1/2/3 floor to 4; scaled pads never place a box below 4 on either side. The content-width check uses `padX * geometryScale` unrounded, as before.
- Other `.pad` hits are group/image/wireframe/timeline padding. `legacy-core` passes the unscaled pads, so nothing is scaled twice. `ladder.ts`'s hardcoded 40 belongs to U3.
- `validateDeck` accepts `figure.pad: {x: 0}` and rejects `pad: 0`; `test/schema-files.test.ts` passes.
- `screen = transformBox(user, view)` equals the old `transformBox(local, view·m)` because `view` is scale plus translate.
- Other targeted tests pass (canvas, image, svg-lint-browser, timeline-source, decision-ladder, states, selective-bands, schema/purity/web-entry/band-literal, chat/comic/lint CLI except the local `image-labels` contrast). Biome: no problems on changed files.
- Not checked: the full suite, goldens, and the 227-example `pad: {x: 0}` sweep.

## Verdict
converged: no (Blocker 1 / Major 0 / Minor 4 / nit 1)

## How the PR was changed

| Finding | Fix |
|---|---|
| B1 | `test/svg-lint.test.ts` asserts the new `{dx, dy, left, top}`. Full suite run (failures compared with origin/main below the table) |
| m1 | The `style` property wins over the attribute. Stylesheet rules are not read (a `shortcut:` comment; no emitter writes one). Tests in `pad-xy` and the parity test |
| m2 | `lint-browser` hides each outermost clipping nested `<svg>` from `getBBox()` and adds its content cut to its viewport (screen CTMs back to the root's user space). Four scenes added to the parity test's hand-made defects; the reviewer's 9 scenes agree except the stylesheet-rule one (m1's shortcut) |
| m3 | The spec message names only the sides exceeded (`… 6px past the left edge (raise pad.x)`, `… past the top edge (pad: {x: 0} keeps the top margin)`); without left/top the old sentence is kept. `lint-svg.ts` prints the top and left hints separately. `test/fixtures/side-effects.json` count for `lint-svg.ts` updated |
| m4 | ADR status line and a D1.2 note on `+ 4` |
| n1 | A nested `<svg>` without a size is moved to its `x`/`y` (not clipped, viewBox not applied) |
