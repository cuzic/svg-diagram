# ADR 0122 review (Opus, round 3)

Target: docs/adr-claude-slides-export @ 89b7a423

Method: I reused the round-1 census, which is the slide XML from `planSlide` for every example. Against it I recounted:

- the open, unfilled custGeom paths that D2's new rule accepts as `<x-connector>`s, split by segment count and whether each segment is axis-aligned;
- the axis of the first leg of each `bentConnector3`;
- the groups that D3 keeps as `data-group`.

I read `lib/deck-layout.ts`, `lib/deck-prepare.ts` and `lib/deck-refs.ts`, and checked the changes against the Slides type's `reference/format.md`, `reference/diagrams.md` and `reference/layout.md`. Owner decisions are taken as given and are not findings: lines are editable `<x-connector>`s and glue loss comes with that, text under 24px only warns, and the ADR or spike PR comes first. The questions listed under 未決 are not findings.

## Previous round

| Round 2 | Status | Note |
|---|---|---|
| M1 custGeom line heads | resolved | Heads come from `a:headEnd`/`a:tailEnd` on the line's own `a:ln`, and the triangle-shape rule is gone. S1 #4 counts them. For the svg route, the `<marker>` placement still needs a detail (n2). |
| M2 outer groups | resolved | Groups are flattened. `data-group` is kept only for one shape plus text frames with no lines. That matches 252 of the 1283 groups. One detail is left (n1). |
| M3 deck chrome | partly | The chrome has a place, and the margin check is now a warning. The content rectangle is still defined per slide, the footer band is given less room than the type requires, and the breadcrumb does not fit at 24px (m2). |
| m1 open custGeom = line | partly | Multi-subpath, curved and over-five-segment paths now go to svg. The eligibility rule is still geometry only, and it accepts diagonal segments that the segment table then draws wrongly (new M1). |
| m2 icons, exact ellipses | resolved | |
| m3 elbow `turn` | partly | Writing no `turn` is right, but the condition is worded so that it can be read the wrong way for 47 real connectors (m3). |
| m4 paragraph positions | resolved | |
| m5 large svg, upload state | resolved | It is a D5 route now. The `<img>` without `src` is valid in the type ("the editor shows a checkerboard"). `alt` comes from a picture the tool drew itself, which the type allows. A deck fails as a whole. |
| m6 S1 criteria | partly | Heads, groups, chrome and the PPTX/PDF round trip were added. Criterion 2 now contradicts D2 (m1). |
| m7 slide ids | partly | The rules are written down, but the ids they use are gone by the time `SlidePlan` exists (m4). |
| n1 line semantics | resolved | |
| n2 `faces` keys | resolved | |
| n3 `SOURCE_DATE_EPOCH` | resolved | Precedence is `--created-at`, then `SOURCE_DATE_EPOCH`, then now. |

## Conclusion

Round 2's three Majors are fixed. Groups and chrome now follow the type's own idioms. One new decision is wrong for real inputs: D2's segment table assumes every segment is horizontal or vertical. 18 of the 26 custGeom lines it accepts have diagonal segments, and 16 of the 26 are chart series that D2's own text says go to svg. The other findings are wording or detail: the S1 criteria, the elbow condition, the deck rectangle and footer, and slide ids.

## Findings

### M1 (Major): D2's segment table assumes axis-aligned segments, and the eligibility rule does not pick what D2's text says
- Evidence:
  - 26 open custGeom paths pass "one subpath, straight segments only, at most 5 segments". 18 of them have at least one diagonal segment: 2 with 2 segments, 9 with 3, 1 with 4 and 6 with 5.
  - The table sends every 2-segment line to `route="hv"` or `"vh"`. `chart-cat`'s two 2-segment series are diagonal (for example (0,797242) → (2731770,409575) → (5463540,0)). `hv`/`vh` would redraw them as right angles, which changes the data shape.
  - The 3-segment row compares the bend with "the middle of the longer run". That test only means something when the segments are orthogonal. The fallback to a chain (one straight connector per segment) happens to be right for diagonals, but the table never says so.
  - D2's text says chart series and symbols such as brackets go to `<svg>` ("AND ゲートや括弧などの記号、グラフの系列の折れ線"). The rule is geometry only, so 16 of the 26 accepted lines are short chart series: `chart-cat`, `chart-combo*`, `chart-lines`, `qc-pareto`, `plane-paths`, and others. They become connector chains, while the longer series in the same chart (for example `chart-lines`' 8-subpath series) become an svg. The 4 timeline `bracket`s and the 2 step/callout freeforms also become 3-connector chains, not svg. An implementer cannot follow both the text and the rule.
- Fix:
  - Use `hv`/`vh`/`elbow` only when every segment is horizontal or vertical. Any other line of 2 to 5 segments becomes a chain of straight connectors.
  - Choose one source of truth for chart series and symbols. Either classify by the part's name (`line` under a chart band, `bracket`), or drop the claim in D2's text and accept that short series become chains. If the owner's answer to 未決 3 is "svg", the rule must classify by name.

### m1 (Minor): S1 criterion 2 cannot pass under D2
- Evidence: Criterion 2 is "every line except those with curved segments is an `<x-connector>`". D2 sends multi-subpath and over-five-segment straight paths to `<svg>`: 100 straight open paths in 29 figures (chart series of up to 120 segments, grid lines, the BPMN gateway `X`, `icon gate`). The spike either fails its own exit or breaks D2.
- Fix: Reword the criterion as "every line that D2 accepts is an `<x-connector>`, and every other line is in an svg". Also count the glue-loss number that D2 says the result reports, so S1 records it.

### m2 (Minor): Deck mapping: the rectangle must be one per deck, the footer band needs 792px, and the breadcrumb does not fit at 24px
- Evidence:
  - D4 defines the content rectangle as "the title's top edge to the source's bottom edge". In `deck-layout.ts` the source is pushed to `SLIDE_H - BOTTOM` (692) only when there is one, and some slides have no title. Read literally, the scale changes from slide to slide, and so do the heading's size and position. `layout.md` names that as a common flaw ("the heading … stays put when the viewer flips from slide to slide").
  - `layout.md` § Footer band: on a slide with a footer, "give that slide `padding:128px 128px 160px` … and keep pinned content at `top+height ≤ 920`" (a 792px budget). D4 sets that padding but still maps the content into 1664×824. A deck rectangle of 1168×660 is limited by its height, so the content ends at y 952, inside the footer band. The margin warning (≤952) does not catch it.
  - The breadcrumb is shortened by `CRUMB` to fit 1168px at 13px. At 24px with no scale it can need up to about 2156px, so a long trail runs past 1664px. D4 says "倍率は掛けず、字は 24px" but does not say how it is shortened again.
- Fix:
  - Make the rectangle fixed: (56, 32)–(1224, 692), with one scale for the whole deck.
  - On decks with page numbers, map into 1664×792.
  - Run the breadcrumb's shortening again at 24px in 1664px.

### m3 (Minor): The elbow condition must name the first leg's axis
- Evidence:
  - Of the 86 `bentConnector3` with the default `adj1 = 50000`, only 39 have their first leg along the longer run. In the other 47 (`gantt`, `bowtie`, `cloud-architecture`, `mindmap-*`, …) the first leg is the shorter one.
  - A plain Slides `elbow` bends "at the midpoint of the longer run". `diagrams.md` adds: "If the points are farther apart up-and-down than sideways, `elbow` bends the other way."
  - "曲がる位置が長いほうの区間の中央" can be read as true for all 86, because their bend is always at the midpoint of the first leg's axis. That reading draws 47 of them with the legs swapped.
- Fix: Write the condition as "the first leg runs along the axis where the ends are farther apart, and the middle leg is at the midpoint of that axis". The 47 others become chains. `turn="h 50"` would keep them as one line in Slides, but `diagrams.md` says a `turn` stops it being a connector in PowerPoint. If the ADR prefers a chain to keep the PowerPoint connector, say so.

### m4 (Minor): ADR 0111 slide ids are gone, and slides may have been added, by the time `SlidePlan` exists
- Evidence:
  - `prepareDeck` runs `withRefs` first, and `withRefs` deletes each slide's `id` (`deck-refs.ts`: `const {id: _id, ...rest} = s`).
  - After that, `withMaps` and `withQuestions` can insert slides. So D1's input (the `planSlide` output of the prepared deck) has no ids, and its slides do not match the written slides by index.
  - D6 says decks "use the slide id (ADR 0111)".
- Fix: Do one of these:
  - Carry the id through `prepareDeck` in a field that is not drawn.
  - Read the ids from the written deck and match them by object identity before `withRefs`.
  - Use `s01`, `s02`, … for every slide and drop the ADR 0111 rule.

  Also, apply the `-2`/`-3` suffix after the generated `sNN` ids too, and cut to leave room for the suffix within 64 characters.

### n1 (nit): A kept group whose one shape already becomes a `data-group`
2 of the 252 kept groups hold a custGeom shape that has its own text. D3 already wraps that shape in `<div data-group>`, so the result would be one `data-group` nested in another. Say that they merge into one.

### n2 (nit): Marker placement and head ends on the svg route
`diagrams.md`'s marker puts the tip 2 stroke widths past the path's last point. DrawingML puts the tip at the endpoint. Either set `refX` at the tip or shorten the path. Also state the end mapping: `a:headEnd` is the path's start (`head-start`, `marker-start`) and `a:tailEnd` is its end.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 4 / nit 2)
