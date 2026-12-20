# PR #646 review (Opus, round 2)

Target: feat/pad-xy @ 65b1f94a2c658972d6b163ee0fef44bd1d4d50f3

## Conclusion
The fix commit deals with every round-1 finding: B1, m4 and n1 fully; m1 for every case its shortcut covers; m2 and m3 with one gap each. The targeted tests pass (`test/pad-xy`, `svg-lint`, `svg-lint-browser`, `side-effects`, `spec`, `spec-edge`: 196/196). A geometry sweep of all 243 `examples/out/*.svg` finds no left or top overflow. The new browser-engine clipping maps coordinates correctly for a root whose width/height differ from its viewBox, a viewBox offset, no viewBox, rotated ancestors, an empty port, a zero-height line, and the chat avatar face. What is left: the outermost-port filter skips a clipping `<svg>` inside a non-clipping one; restoring hidden ports un-hides an author's `display:none` `<svg>` (a regression from main); the top-edge hint is wrong when `pad.y` is already 0; three nits where the engines disagree on foreign SVG. Nothing is Blocker or Major. converged: yes

## Previous round
- B1: fixed (`test/svg-lint.test.ts` asserts `{dx: -350, dy: -150, left: 50, top: 50}`).
- m1: fixed (style wins over the attribute; tests in `pad-xy` and the parity scene). Stylesheet rules are a documented shortcut; a regex gap inside it is n3.
- m2: fixed for one level of nesting; one nesting shape still missed (m1 below).
- m3: fixed for the left edge; the top hint is still wrong for `pad.y = 0` (m3 below).
- m4: fixed (status line names PR #646; D1.2 has the `+ 4` note).
- n1: fixed as specified; opens a parity gap (n2 below).

## Findings
### m1 (Minor): the browser engine does not clip a clipping nested `<svg>` that sits inside a non-clipping nested `<svg>`
- Evidence: the filter dropped a port whenever `e.parentElement?.closest('svg svg')` matched, including a visible outer `<svg>`. Scene `outerVisibleInnerHidden`: geometry `null`, browser `{"dx":-136,"dy":-86,"left":24}` (a false error).
- Fix: list the clipping candidates first, keep those with no candidate ancestor. Add the scene to the parity test.

### m2 (Minor): restoring hidden ports un-hides an author's `<svg style="display:none">`, so its texts are checked (regression from main)
- Evidence: `style.display = 'none'` then `''` drops the author's inline `display:none`. Scene `hiddenPortTexts` (two overlapping texts in a hidden `<svg>`): geometry `[]`, PR browser `[{"a":"Overlapping","b":"Overlapping","ratio":0.77}]`, main browser `[]`.
- Fix: save and restore each element's inline display (for `croppedPics` too), or leave `display:none` elements out of the ports. Add the scene.

### m3 (Minor): the top-edge hint tells someone who already wrote `pad.y: 0` to use `pad: {x: 0}`
- Evidence: a tag on the first row with `pad: {x: 0, y: 0}` → `8px past the top edge (pad: {x: 0} keeps the top margin)`. A spec user can only have set `y` themselves.
- Fix: say `raise pad.y` first, in `lib/spec-result.ts` and `lint-svg.ts`; update the test regex.

### n1 (nit): geometry does not clip `g[clip-path]`, so the left/top check gives false errors on foreign SVG
- Evidence: a rect from (-50, -50) to (150, 150) in a group clipped to 0..100: geometry `{"dx":-250,"dy":-50,"left":50,"top":50}`, both browser engines `null`. Nothing in the repo emits this; the 243-file sweep is clean.
- Fix: clip a `g` with a one-rect clip-path, or add a `shortcut:` comment.

### n2 (nit): a nested `<svg>` without a size is clipped by the browser at 100% but not by geometry
- Evidence: `<svg x="0" y="0"><rect x="-50" …/></svg>`: geometry `left 50`, browser `null`.
- Fix: size it from the parent's viewport, or say so in the `shortcut:` comment.

### n3 (nit): the `overflow` style regex also matches `text-overflow:`
- Evidence: `style="text-overflow: clip; overflow: visible"`: geometry `null`, browser `left 24`.
- Fix: `/(?:^|;)\s*overflow\s*:\s*(\w+)/`, last match.

## Notes (not findings)
- Coordinate mapping agrees between engines for a scaled root, a viewBox offset, no viewBox (both `left 30`), a port under `rotate(45)` (both `left 8`), an empty port and a zero-height line.
- Pre-existing disagreements outside this PR: `<symbol>` + `<use>` content past the symbol viewport; `transform` on a nested `<svg>` itself; a cropped `<image>` inside a port.
- `same()` in the parity test compares every key, so `left`/`top` are compared.
- `test/fixtures/side-effects.json` (402 → 410) passes.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 3 / nit 3)

## How the PR was changed

| Finding | Fix |
|---|---|
| m1 | `lib/lint-browser.ts`: the clipping candidates are listed first; a port is one with no candidate ancestor. Scene "a clipping <svg> in a visible one" in the parity test |
| m2 | The inline `display` of every element hidden for the box (ports and `croppedPics`) is saved and put back; a `display:none` `<svg>` is not a port. Scene "texts in a <svg> the author hid" |
| m3 | Top hint: `raise pad.y; pad: {x: 0} keeps the top margin` (spec) and `上下の余白 pad.y を増やす。…` (lint) |
| n1 | `shortcut:` comment in `lib/svg-lint.ts` |
| n2 | The `shortcut:` comment says the browser clips it at 100% |
| n3 | The regex takes only the `overflow` property, last one wins; a test in `pad-xy` |

The reviewer's scenes after the fix: `outerVisibleInnerHidden` both `null`, `hiddenPortTexts` both `[]`, `textOverflowStyle` both `left 24`. No Major in round 2, so the review stops here.
