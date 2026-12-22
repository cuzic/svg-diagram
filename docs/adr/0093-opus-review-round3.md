# PR #548 review (Opus, round 3)

Target: docs/adr-image-annotation @ 01a5dfc7788e3c3a78b9db3266ea918e38f9a711

## Conclusion
Converged. Both round 2 Majors are resolved in the text, and the rewritten plate placement handles the two cases that failed in round 2 when prototyped. What remains is two nits. The open question to the owner about leader lines is not counted.

## Previous round

| Finding | Status | How checked |
|---|---|---|
| M7 | resolved | D2 refuses and D4 warns for an orientation other than 1 in JPEG APP1 and in PNG `eXIf`. A PNG with `eXIf` is in U2's acceptance conditions. WebP is stated as not looked at. |
| M8 | resolved | Plates move only in the spec's `image`, which has no `connect()` to its marks. `image()` keeps its plates. |
| m4 | resolved | Prototyped, see below. Both cases now draw with no problems. Where no place is left, the message must name what the JSON author can change. |
| m5 | resolved | The table has the selective deck and PPTX entries, `loadSpecPartsFor` leaves `image` out for decks, and validation without `images` now refuses as drawing does. |
| n2 | resolved | The sentence now speaks of a file whose head is not a PNG. |
| n3 | resolved | `labels[].text` is in the clash rule. |

## What was checked
The new placement rule was prototyped in `lib/image.ts` and then discarded: it triggers on 40% of the own mark or on an overlap with another plate, leaves out marks that contain the target, and works in written order. The gap was 4px (my choice). The moves were applied to `image()` directly, since the spec part does not exist.

| Figure | Result |
|---|---|
| Small mark inside a frame | The plate moves to the left of the target, with no problems |
| Four adjacent rows at width 440 | No problems; plates 1 and 3 are at the left, 2 and 4 on their rows |
| Eight adjacent rows at width 440 | No problems |
| Five toolbar icons; two separate small marks | No problems |
| The ADR's marks with a list, at widths 440 and 320 | No problems |
| Nine icons in a tight 3x3 grid | No place for the middle one; `image-mark-covered` fires for it, as D4 says |
| Four rows over the full width of the picture at 440 | One plate overlap is still an error, so it is not silent; D4 asks for a message with a remedy |

- Not checked: the D1 and D2 entry points and the orientation reader (not built), claims about the MCP server (private repository), bundle sizes, the HTML format, WebP orientation, and Firefox and Safari.
- CI when read: `golden` and `ooxml-xsd` passed; the three `test` jobs were still pending. The change since round 2 is documentation only.

## Findings

### n4 (nit): the new row of the D2 table lists `loadDeckSelective` and `renderDeckSpec` as places to register `imagePart`
- Evidence (read): both choose parts through `loadSpecPartsFor` and take no `parts` from a caller. Only the two `selective/edge` entries do. The outcome (refused) is clear either way.

### n5 (nit): "確かめていないこと" credits the reviewer's runs as M2 to M4 only
- Evidence (read): the PNG orientation (M7) and the arrow over a moved plate (M8) were also run only by the reviewer.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 0 / nit 2)
