# ADR 0141 review (Opus, round 1)

## Target

`docs/adr/0141-gray-tone-outline-cue.md` on `docs/adr-0141-0142` at `3f0a0d7d5371162a3cbc861e471488697480428b`.

Code read: `lib/verify-gray-tones.ts`, `lib/legacy-core.ts` (how `samples` and `marks` are gathered), `lib/band-def.ts`, `lib/tokens.ts` (`TONES`, `PALETTE`, `DARK_PALETTE`, `COLOUR_TONE_COLORS`, `BOX_TONES`), `lib/box-style.ts` (`resolveBoxStyle`), `lib/emit-box-frame.ts`, `lib/emit-flow-shape.ts`, `lib/flow-emblem.ts`, `lib/emit-bars.ts`, `lib/emit-route-strip.ts`, `lib/emit-table.ts`, every `verify.tones` / `verify.layoutTones` / `verify.toneMarks` in `lib/bands/`, `README.md`, `skills/svg-diagram/references/`, and the tests that name `gray-tone-collision`.

Spikes (temp dirs, not committed):

1. L* of the fill and the stroke of every tone, through `resolveBoxStyle` + `paintOf`, for the themes `blue` / `teal` / `amber` / `1` / `2`, light and dark.
2. D1 + D2 implemented minimally (`outlined: true` from `box` only, fill gate 5, outline gate 20), then the full `node --test "test/*.test.ts"`.

Measured L* (fill / stroke), light:

| tone | blue | teal | amber |
| --- | --- | --- | --- |
| plain | 100.0 / 12.3 | 100.0 / 12.3 | 100.0 / 12.3 |
| accent, new | 91.8 / 40.0 | 92.7 / 42.3 | 90.9 / 48.8 |
| changed | 100.0 / 40.0 | 100.0 / 42.3 | 100.0 / 48.8 |
| c1 | 89.6 / 47.9 | same | same |

Dark: plain 9.3 / 91.5; accent 21.0 / 71.0 (blue), 22.4 / 72.7 (teal), 20.4 / 70.8 (amber); c1 11.7 / 58.1; c2 21.8 / 62.0.

## Conclusion

The direction holds: in light mode, `plain` vs `accent` / `new` has fill gaps of 7.3 to 9.1 and outline gaps of 27.7 to 36.5. D1 exempts exactly those pairs and keeps every other near pair that warns today (c1 vs accent, changed vs accent / new, dark c1 / c2 vs plain / accent). No Blocker. Four Majors need fixing before implementation:

- The ADR gets several of its own numbers wrong.
- It defers the list of outlined parts to the PR, although the code already settles it.
- It does not plan for the about 11 tests and the example-coverage test that use plain + accent as the pair that "fires".
- It leaves the README and the skill reference saying that plain + accent is the typical hit.

## Findings

### A1 (Major): D4 "nothing fails" is wrong. About 11 tests and the rule-location coverage rely on plain + accent firing

Evidence: with D1 + D2 in place (box only), the full suite fails these tests, and they are caused by the change:

- `test/gray-png.test.ts`: "plain next to accent (soft fill) warns…" and "accept turns it into info".
- `test/slide-figure-warnings.test.ts`: "plain next to accent … still fires (control)", "both sides dashed still fires (control)", "a tone with both dashed and solid boxes shares an outline … (control)", and "a tag is not read as an explanation of the tone … (control)".
- `test/tone-override.test.ts`: "a darker accent fill clears gray-tone-collision…" and "the gray-tone-collision message names both remedies".
- `test/legacy-core.test.ts`: "the core keeps the grayscale, missing legend and tall document findings".
- `test/rule-locations.test.ts`: `column-grid` expects `gray-tone-collision` (l.99). Without it, the coverage test loses its only example that proves where the rule points.

Several of these are controls for other mechanisms (the dashed override, the tag, the tone override, the location). They only use plain + accent as a pair that is known to fire. D4 says the examples' `accept` "stays and does not fail". That is true of `accept`, but not of `rule-locations`. U1 lists none of this.

Fix: add a U1 item that:

- moves every control to a pair that still fires after D1. `changed` vs `accent` works in every standard theme: fill 100 vs 91 to 93, outline the same colour. So does `accent` with `tones: {accent: {stroke: '#22201b'}}`.
- keeps one test that pins plain + accent as not firing.
- picks a new example for `rule-locations` (or changes `column-grid` to the new pair).

### A2 (Major): D3 updates only `RULE_DOCS` and one comment. User-facing docs keep saying plain + accent is the typical hit

Evidence:

- `README.md`, the `gray-tone-collision` entry in the rule list: "soft（L* 約 93）と plain の白（100）が当たり".
- `README.md`, "トーンの色を上書きする": "accent の soft（L* 約 92）が plain の白と近いと言われたとき…".
- `skills/svg-diagram/references/workflow.md` l.34: "典型は plain の白と accent / new の soft".

After D1, all three describe a warning that no longer happens. The skill text is what the agent reads, so it would keep advising darker soft fills or `accept` for a pair that is already clean.

Fix: add these three places to D3. State the new exemption once in the README rule entry. Rewrite the tone-override example around a pair that still fires (for example c1 vs accent).

### A3 (Major): Several numbers in the background table and in D1 are wrong

Evidence (spike 1):

- plain stroke `#22201b` is L* 12.3, not 12.6.
- Light outline gaps between plain and accent are 27.7 (blue), 30.0 (teal) and 36.5 (amber). The ADR says "21.0〜36.2". No standard light pair has a gap of 21.
- D1 says "(ダークは 69〜71・約 19〜21)" for fill / outline gaps. Dark fill gaps are 11.1 to 13.1 (the ADR's own next paragraph says 11〜13). "69〜71" is the L* of the dark accent stroke, not a gap.

The conclusions survive: the light margin over `GRAY_OUTLINE_MIN_DL = 20` is 7.7, not 1, and dark pairs pass the 10 gate before D1 applies. But the ADR uses these numbers to justify the thresholds, so they should be right.

Fix: replace the table and the D1 sentence with the measured values above. Say "light margin over 20: at least 7.7".

### A4 (Major): D2 leaves "which parts are outlined" to the PR body, but the code already settles it, and `toneMarks` cannot mark half of the samples

Evidence: exactly five bands report tones. `samples` in `lib/legacy-core.ts:267-270` is `verify.tones` keyed by the band data, plus `verify.layoutTones` keyed by the laid-out object.

| band | how it reports | draws the tone's outline? |
| --- | --- | --- |
| `box` | `tones` + `toneMarks` | yes: `renderBoxRect` uses `resolveBoxStyle(...).stroke` at 2.5px |
| `emblem` | `tones` | yes: every item shape (polygon, path, circle) uses `resolveBoxStyle(...).stroke` at 2px (`emit-flow-shape.ts:19-33`) |
| `bars` | `tones` (c1..c6 only) | yes, but only when the bar is not dimmed and at least 4 by 4 px (`emit-bars.ts:41`) |
| `route-strip` | `tones` + `layoutTones` | no: flat bars filled with the theme accent itself, not soft (`emit-route-strip.ts:15,18`) |
| `table` | `layoutTones` | no: row fill only (`emit-table.ts:65`) |

`marks` is built only from `bands` (`legacy-core.ts:271`) and keyed by the band data. A `layoutTones` sample (table, route-strip) can never carry `outlined`, whatever its definition returns. The ADR does not say this.

The "safe side" default has a real cost for `emblem`. `emblem-shapes` and `emblem-flow-symbols` both `accept` this rule today. If `emblem` is not on the list, a diagram with emblems (default tone `plain`) next to an accent box keeps warning.

Fix: name the list in the ADR: `box` and `emblem` return `outlined: true`, `bars` may (c-tones only, never exempted in practice, see A5). State that `layoutTones` samples are never outlined. Add a U1 test: emblem `plain` + box `accent` does not warn; table row `accent` + box `plain` warns (already in U1).

### A5 (Minor): The ADR does not say that `changed` vs `new` / `accent` keeps warning, so diff diagrams still need `accept`

Evidence: `changed` has fill `bg` (L* 100) and stroke `accent`. `new` / `accent` have fill `soft` (91 to 93) and the same stroke, so the outline gap is 0 and D1.3 keeps the warning. That is correct in grey. But the typical diff diagram (new + changed + plain) will still carry `accept`. The ADR's motivation (124 of 250 figures silenced) does not say which pairs those were, so the expected reduction is unknown. c1 vs accent / new in light (gap 1.3 to 3.1) and c1 / c2 vs plain / accent in dark also keep warning. README l.2008 already says so.

Fix: add one sentence listing the pairs that keep warning (changed with new / accent, c1 with accent / new, and the dark c1 / c2 pairs), and add a test for `changed` + `new`. If possible, count which pairs the 124 accepted figures actually had.

### A6 (Minor): The test "solid と accent の組の扱いが変わらない" cannot fail

Evidence: `solid` fills with accent (L* 40 to 49) and `accent` with soft (91 to 93), so the gap of 42 or more never passes the `GRAY_MIN_DL` gate, with or without D1. `box` cannot even take `solid` (`BOX_TONES` excludes it). An exhaustive pass over every standard tone pair (spike 1, all themes, light and dark) finds exactly one standard pair that only D1.2 keeps warning: theme `teal`, light, `solid` (fill = stroke L* 42.3) vs `c6` (34.0 / 21.9). The fill gap is 8.3 and the outline gap 20.3.

Fix: replace the test with `emblem([{label: 'A', tone: 'solid'}])` next to `box({tone: 'c6'})` in theme `teal`. It must warn, and it fails if D1.2 is removed. The pair is also a reminder that 20.3 sits just above `GRAY_OUTLINE_MIN_DL`.

### A7 (Minor): Two code facts in the ADR are wrong

Evidence:

- "見送ったこと" says box outlines are 1 to 1.5px. `renderBoxRect` draws 2.5px, and emblem and c-tone bars draw 2px.
- D1.2 says the `resolveBoxStyle` stroke may be `null`. It never is: it falls back to the fill colour (`box-style.ts:11`). The check D1.2 needs already exists as `visible` in `verify-gray-tones.ts` (`p(box.stroke) !== p(box.fill)`, after painting for the appearance).

Fix: correct the width. Define D1.2 as "`visible` is true", so the implementation reuses it.

### A8 (nit): A frameless `node({frame: false})` is still a tone sample

Evidence: `emit-box.ts:37` draws no rect at all when `frame === false`, so it draws neither fill nor outline. `box` reports the tone anyway. With D2 it would say `outlined: true`, which happens to give the right answer here (the exemption), but for the wrong reason.

Fix: optionally have `box` report no tone when `frame === false`. Otherwise leave it.

### A9 (nit): "標準の 3 テーマ"

Evidence: `Theme` also has `1` and `2` (the slide themes, with the amber and teal colours). The spike gives the same values. Say "all five themes".

## Verdict

converged: no (Blocker 0 / Major 4 / Minor 3 / nit 2)
