# PR #548 review (Opus, round 2)

Target: docs/adr-image-annotation @ 346434965ea2a94e575a09aaff68506dcbdd8295

## Conclusion
Not converged. Dropping automatic lines for a numbered list, and keeping `image` out of the full catalogue, resolve most of round 1. Two Majors remain. The orientation rule covers JPEG only, and Chromium rotates PNG the same way. The new plate placement puts the number under the arrow of a `connect()` to a small mark, which is readable today.

## Previous round

| Finding | Status | How checked |
|---|---|---|
| M1 | resolved | No lines and one form at every width. The ADR's example with three boxes below the picture has no problems at widths 440 and 320 (prototype). `width` now has a rule. |
| M2 | resolved for the spec | No line is drawn. Whether lines are left out is waiting for the owner and is not counted. |
| M3 | partly resolved | JPEG is refused in the spec and warned about in `image()`. PNG is not covered: see M7. |
| M4 | mostly resolved | Prototyped: the 28x21 and 28x25 marks are now visible with the plates outside, and the own plate is counted. Remaining cases are m4, and the side effect is M8. |
| M5 | resolved | The table names the entries. One path around it is m5. |
| M6 | resolved | Numbers are automatic, `note` with `label` is an error, and the list uses the same numbers. |
| m1 | mostly resolved | Under 1px is refused and truncation goes to the README. The sentence "壊れた PNG を断る" in the spike results is still there (n2). |
| m2 | resolved | Own properties, unused and repeated names, `=`, and paths and URLs are all decided. |
| m3 | resolved | The tests pass a small PNG, and `canvas` is in U2. |
| n1 | resolved | No lines, so the suppression is gone. |

Correction to round 1 M4: it said that nothing warns. The `verdict` is silent, but the post-render lint gives an advisory (`containerOverflow`, "1" over by 7px and "2" by 3px). It speaks of text out of its box, not of a hidden target, and it does not fire for every case. The finding stands, with that evidence corrected.

## What was checked
- Placement, own-plate and other-plate coverage (0.4), and a 7px `bg` rim were prototyped in `lib/image.ts` and `lib/emit-image.ts`, then discarded. The gap between plate and mark was 4px (my choice).
- The four image examples still pass `check --strict` with them.
- A toolbar of five adjacent 24px icons gets five readable plates (left, below, below, below, right).
- On a 1280x720 canvas, width 560 with three notes passes. With `width` omitted, `slide-canvas-overflow` is reported, so this is not silent.
- CI when read: `golden`, `ooxml-xsd`, `test (2/3)` and `test (3/3)` passed; `test (1/3)` was pending.
- Not checked: claims about the MCP server (private repository), bundle sizes, the HTML format, WebP orientation, and Firefox and Safari.

## Findings

### M7 (Major): a PNG with an eXIf orientation has the same wrong marks as the JPEG, and D2 accepts it without a word
- Evidence (ran, Chromium 151): a 640x400 PNG with a red block at the top left and an `eXIf` chunk with Orientation=6.
  - The browser reports a natural size of 400x640.
  - In an SVG `<image>` with `preserveAspectRatio="none"`, which is what `renderImage` emits, the block is drawn at the top right.
- `sniffImage` reads only IHDR, so marks are placed for the unrotated picture. D2 and `image-orientation` in D4 both name JPEG only.
- Fix: apply the same rule to PNG `eXIf` in D2 and D4. For `image()`, say whether WebP is included (not tested).

### M8 (Major): the plate placement ignores connectors, so it puts the number under the arrow of an existing `connect()` to a small mark
- Evidence (ran, prototype of D4): `connect('a:right', 'm1:left')` from a box at the left to a 24x20 mark with label "1".
  - Today the plate sits on the mark, the arrow stops at its edge, and "1" is readable.
  - With D4 the first candidate is the left. The line and its arrowhead then run over the plate and hide the "1".
  - The `verdict` has no problems or warnings. Only the post-render advisory (`covered`, "crosses") says it.
- D1 tells people who want lines to use the DSL `connect()`, so this is the recommended route. Owner decision 3 covers the rim, not moving plates in existing figures.
- Fix: leave out the side that a connector uses (or any candidate that a connector crosses), or place plates outside only for the spec's numbers and leave `image()` as it is. Say which, and that existing plates move.

### m4 (Minor): the placement rule does not help two ordinary cases, and both are reported
- Evidence (ran, prototype):
  - A 28x25 mark inside a larger frame: every candidate overlaps the outer mark, so the plate stays on the target and `image-mark-covered` fires. D4 itself calls nested frames normal. There is free space beside the target.
  - Four adjacent table rows (0.07 high, picture 400px wide, figure width 440): each plate hides well under 4割 of its own row, so none moves, and the result is three errors of the form `label "1" overlaps label "2" by 25x8px (move one …)`. The author cannot move a number plate. The same rows pass at 940.
- Fix: do not count a mark that contains the target as an obstacle, and also move a plate that would overlap another one. Otherwise make the message name what the JSON author can change.

### m5 (Minor): the CLI's part list is also the deck's, so `--part image` opens the deck's check to `image`
- Evidence (read and ran with a stub part in `specPartLoaders`):
  - `loadDeckSelective` (used by `pptx-deck`, `site` and the presenter) and `renderDeckSpec` take parts from `loadSpecPartsFor`, which reads `specPartLoaders`.
  - A part that passes shape-only validation without `images`, as D2 says, makes `loadDeckSelective` return ok, while `validateDeck` refuses the same deck. When `build` throws, the load is refused at `parts[0].type` as the table says. When it does not, `pptx-deck` writes a file.
- The table does not name the selective deck and PPTX entries (`pptx/selective/edge`, `pptx/deck/selective/edge`), where a caller can register `imagePart` without `images`.
- Fix: say that `loadSpecPartsFor` leaves `image` out, and add the two selective entries to the table.

### n2 (nit): the spike results still say that `image()` refuses "壊れた PNG"
- Evidence (read): D2 now says that a truncated picture cannot be found. The sentence should say "a file whose header is not a PNG".

### n3 (nit): the number clash rule covers `label` on marks, not `labels[].text`
- Evidence (read): a free label "1" beside an automatic 1 is as ambiguous.

## Verdict
converged: no (Blocker 0 / Major 2 / Minor 2 / nit 2)
