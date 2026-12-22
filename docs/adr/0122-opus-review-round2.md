# ADR 0122 review (Opus, round 2)

Target: docs/adr-claude-slides-export @ 919947fb

Method: I reused the round-1 census, which is the slide XML from `planSlide` for every example. I recounted the new points directly in that XML: custGeom line heads, outer groups, multi-subpath shapes and `bentConnector3` adjust values. I read `lib/pptx/svg-shapes.ts`, `lib/pptx/line-shapes.ts`, `lib/deck-layout.ts` and `lib/deck-sections.ts`. I checked the new decisions against the Slides type's `SKILL.md`, `reference/format.md`, `reference/diagrams.md`, `reference/deck-files.md` and `reference/import.md`. Owner decisions are taken as given and are not findings: lines are editable `<x-connector>`s and glue loss comes with that, text under 24px only warns, and the ADR or spike PR comes first.

## Previous round

| Round 1 | Status | Note |
|---|---|---|
| M1 freeform lines outside D2 | partly | custGeom lines are now in D2. The way heads are found is wrong, and not every open path is a line (new M1 and m1). |
| M2 mixed-size boxes | resolved | A painted `<div>` with pinned `<p>`s matches "a painted `<div>` holds its own words … pinned to it". One detail is left (m4). |
| M3 picture route / raster | partly | The D5 set is now the `drawBandFallback` output. Raster images go through upload plus `--urls`, the same two steps as the type's own import command. `alt` for `<img>` is still undecided, and so is what a placeholder `src` means before `--urls` runs (m5). |
| M4 deck mapping | partly | Mapping the content rectangle fixes the margin clash for the body. The deck's chrome sits outside that rectangle, and D7 still fails the export on margins (new M3). |
| m1 attributes to keep | resolved | D1 lists them. An attribute it cannot keep sends the band to D5. |
| m2 custGeom outline | partly | arcTo to cubic is named, and S1 checks open and multi-subpath outlines. "One `<x-shape>` per subpath" is wrong for icons, and exact ellipses are not mentioned (m2). |
| m3 groups | not resolved | D3 went the other way: every outer `p:grpSp` becomes a `data-group` (new M2). |
| m4 connector details | resolved | Explicit `head="none"`, `head-size` and the 4/5-segment choice with a reason. A new detail about `turn` is in m3. |
| m5 size limits | partly | Both limits are checked before writing. D5 and D7 now disagree about an svg over 500KB (m5). |
| m6 reading order, `lang` | resolved | |
| m7 fonts | resolved | |
| m8 `deck.json` | partly | Literal values and `--created-at` are in. How slide ids are made safe and unique is still missing (m7). |
| m9 S1 exit, "problem" | partly | Problem now means the export fails. S1 has numeric lines, but the list leaves out heads, groups, deck chrome and export (m6). |
| n1–n6 | resolved | The census line in 背景 now says "三角 … は一度も出力されていない", but D2 relies on triangles (see M1). |

## Conclusion

The revision fixes most of round 1, and the overall shape is still right. Three new decisions are wrong for the repo's real output:

- D2 expects arrowheads as separate triangle shapes. They are actually attributes of the line itself.
- D3 turns every outer PPTX group into one `data-group`. In about half of the figures that makes the whole diagram a single block.
- D4/D7 map only the deck's content rectangle but fail the export on anything outside the margins. The breadcrumb, progress bar and page number are outside.

## Findings

### M1 (Major): custGeom line heads are `a:tailEnd`/`a:headEnd` on the line's own `a:ln`, not small triangle shapes
- Evidence:
  - There are 22 headed custGeom lines in 8 figures (`cycle-pdca`, `arbinger-collusion`, `immunity-cloud`, `chart-lines`, …): 23 `triangle` heads and 2 `diamond` heads. Every one is written as `<a:tailEnd type="triangle" w="lg" len="lg"/>` inside the path's own `<a:ln>`.
  - `svg-shapes.ts` maps the SVG `marker-end` to `end: 'triangle'`, and `line-shapes.ts` (`endXml`) writes it as `headEnd`/`tailEnd`.
  - No figure has a separate triangle shape at a line end. The ADR's own census says "三角 … は一度も出力されていない".
  - The small closed custGeom shapes that do exist are chart point markers: 182 named `shape`, in `chart-lines`, `chart-multi`, `chart-radar`, and so on. A rule that turns "small triangle near a line end" into a head would find none of the real heads. Worse, it would delete data markers that sit on chart series ends.
  - 17 of the 22 headed lines are curved, so they take D2's `<svg>` route and need a `<marker>`. The other 5 are straight and need `head-end`.
- Fix:
  - Read `a:headEnd`/`a:tailEnd` on a custGeom line's `a:ln` with the same table D2 uses for `p:cxnSp` (type to `head-start`/`head-end`, `w`/`len` to `head-size`).
  - For curved lines, emit an svg `<marker>`.
  - Drop the triangle-shape rule.
  - Add "heads in = heads out" to S1.

### M2 (Major): Outer `p:grpSp` to one `data-group` locks whole diagrams together
- Evidence:
  - There are 310 outer groups across the examples. 123 figures have a single outer group that holds nearly everything; band groups are named `group`, `row`, `chart`, `tree`, `cause`, `quadrant`, `timeline`, and so on.
  - 137 outer groups hold 20 or more parts (median 17, maximum 575). 166 contain connectors.
  - The type documents `data-group` for one case: "A labelled `<x-shape>` and its `<p>` are both pinned in a sized `<div data-group>`, so they move and resize as one". `diagrams.md` also says "People can't group boxes inside a host, so pin a big diagram … to the section".
  - Under D3 a person who drags one box moves the whole tree. Resizing it scales every box and line. That defeats the "edit as parts" goal in 背景.
  - Flattening nested groups into the outermost one makes this worse: the small groups that do mean "these belong together", such as `step: Do` (circle, label, anchor), are the ones that are lost.
  - Coordinates of `<x-connector>`s inside a `data-group` are also undecided. They are relative to a `position:relative` div.
- Fix: Flatten all `p:grpSp` into slide coordinates (exact, since every transform is identity). Use `data-group` only for one shape plus its own label, as the type documents. Keep group names in the export report, or as an HTML comment, for traceability.

### M3 (Major): Deck chrome lies outside the "content rectangle", and D7 fails the export for it
- Evidence:
  - `lib/deck-layout.ts`: the content area is x 56–1224 and y `TOP` 32 to 720−`BOTTOM` 28. The breadcrumb is at y 8 (`CRUMB.y`), and the page number at y 700 (`PAGE_NUMBER.y`, ADR 0111). The progress bar is "a thin bar along the top edge of each slide" (`deck-sections.ts`, ADR 0097).
  - D4 maps only the content rectangle, so these elements have no place. Scaling them with the same factor puts them outside Slides' 128px margin. D7 keeps "ピン留めの箱が余白の内側" as a problem, and a problem now means "export fails, nothing written". Every deck that uses the trail or page numbers therefore fails.
  - The content rectangle is also not defined in the ADR. Its height matters for the scale: 1168×660 gives ×1.248, not the ×1.42 that the width alone gives. That changes how many slides warn.
- Fix:
  - Define the rectangle as (56, 32)–(1224, 692).
  - Map the chrome to Slides idioms: the page number becomes the `counter(page)` footer (one pinned 24px row at `bottom:64px`, with the slide on `padding:128px 128px 160px`, per `SKILL.md`). The breadcrumb becomes a pinned row in the top margin band, or is dropped with a warning. The progress bar becomes a full-bleed decoration.
  - Either exempt these from the margin check or make the margin check a warning. The type calls the margin "normally" a guideline, and it is not on the read-only Limits list.

### m1 (Minor): "Open stroke-only custGeom = a line" catches glyphs, multi-subpath paths and long chart series
- Evidence:
  - Open, unfilled custGeom shapes include parts that are not lines: `AND` gates (14, `toc-*`), `icon gate` (6, `approval-*`), `bracket` (4, `timeline*`), `brace` (4, `mindmap-brace`), `legend-and-arc` (5) and `emotion-curve` (1). Turning a straight-sided gate glyph into a chain of connectors makes it a set of loose segments.
  - 63 open "line" paths have several `moveTo` subpaths (`bpmn*`, `chart-burndown`, `chart-clustermap`, …). D2 speaks only of "折れ点の列".
  - 34 polylines have 10 or more segments: chart series, up to 120 segments, 56 lines with diagonals. Each becomes a chain of up to 120 `<x-connector>`s. `diagrams.md` offers one svg path for "a many-bend line that nobody will edit piecewise".
- Fix:
  - Classify by the part's name or role, not by geometry alone. Glyphs go to `<x-shape outline>`, confirming in S1 that an open outline renders, or to svg.
  - Split multi-subpath lines into one connector chain per subpath.
  - Ask the owner whether chart series above a segment threshold may be one svg path. This is a scope question on top of the "lines are x-connector" decision.

### m2 (Minor): "One `<x-shape>` per subpath" breaks icons, and exact ellipses are not mapped
- Evidence:
  - The closed, filled multi-subpath custGeom shapes are almost all icons: gear, lock, clock, key, dns, fw, lb, vm, document, mail, and about 30 more, in `icons`, `cloud-architecture` and `bundled-icons`. Subpaths there are holes and inner details. Split into separate x-shapes, the holes fill in, and one icon becomes several loose parts.
  - Circles drawn as custGeom (for example `cycle-pdca`'s `item-*`: `moveTo` + two 180° `arcTo`) would become cubic outlines rather than `kind="ellipse"`.
- Fix:
  - Keep an icon as one inline `<svg>` with an `aria-label` from its name, or `data-alt="decorative"`.
  - Split subpaths only when they are disjoint and not nested.
  - Detect an exact ellipse or diamond and use that `kind`.

### m3 (Minor): Elbow `turn` costs connector-ness in PowerPoint, and default elbow orientation differs
- Evidence:
  - `diagrams.md`: "In a PowerPoint file it stays a connector unless curved, rotated, clipped or given a `turn`". 86 of the 195 `bentConnector3` use the default `adj1 = 50000`.
  - Slides' plain `elbow` bends "at the midpoint of the longer run". DrawingML's first leg always follows the rotated x axis. So a no-`turn` elbow is only right when the longer run matches the first leg.
  - 4 connectors use `adj1 = 2400000`, which is a loop outside both ends.
- Fix: Write `turn` only when needed: when the bend is not at 50%, or when the first leg is not the longer run. State the PPTX consequence. Map the out-of-range adjust values to the outside-the-ends `turn` form, and add them to S1.

### m4 (Minor): Mixed-size boxes need per-paragraph positions that `SlidePlan` does not carry
- Evidence: D3 pins each `<p>` "layout の位置どおり", but the reader's input is the DrawingML text body. It has insets, `anchor`, exact `lnSpc spcPts` and `spcBef`, and no paragraph coordinates. `align-content` on a `<div>` is dropped (format: "→ `align-items`").
- Fix: Say that y positions are computed from insets, `spcBef` and exact line spacing, including the `ctr`/`b` anchor offset. Alternatively, flow the `<p>`s in the painted div as a flex column with `justify-content`, which avoids computing them.

### m5 (Minor): D5/D7 disagree on large svgs, and the upload step's intermediate state is undefined
- Evidence:
  - D5 sends a band over 500KB to an `<img>` file. D7 lists "500KB を超える svg" among its returns and "svg 1 つ 500KB" among the limits, where a problem means failure.
  - Before `--urls`, the `<img>` carries a placeholder `src`. The type allows only `/_blob/…` or `project/ds/…` ("never a `data:` URI, other path or http(s) URL"), and an image URL is one of the read-only limits.
  - `alt` for these `<img>`s is not decided. The type forbids guessing.
  - "失敗 … ファイルは書かない" does not say whether it applies to the whole deck or per slide.
- Fix:
  - Make the large-svg case a D5 route, not a D7 problem.
  - Have the result say "incomplete: N uploads pending" until `--urls` runs, and say the files must not be published before then.
  - Take `alt` from the spec's description of the image. When there is none, leave `alt` off and report it, as the type says.
  - State that a deck fails as a whole.

### m6 (Minor): S1 pass criteria miss the items this round found
- Evidence: Criteria 1–3 count unreadable bands, non-curve lines as connectors and type-limit problems. They do not count:
  - heads kept (M1)
  - groups kept only for shape plus label (M2)
  - decks with trail or page numbers (M3)
  - icons and glyphs (m1, m2)
  - the glue-loss count the result reports

  Criterion 4 drops round 1's "Slides → PPTX / PDF export" check, which is where `turn` (m3) and fonts (D3) show.
- Fix: Add "heads in = heads out", "0 `data-group` with more than one shape", "a deck with `breadcrumb.progress` and page numbers exports" and "PPTX and PDF export from Slides opens, connectors stay connectors except where `turn` is written".

### m7 (Minor): Slide ids are still not specified
- Evidence: The type requires `[A-Za-z0-9_-]{1,64}`, and an id is the file name. Deck spec slide names can be Japanese or repeat.
- Fix: Derive ids deterministically, for example `s01`, `s02`, … in deck order, or a slug with a numeric suffix. Test that they are unique.

### n1 (nit): Line semantics for screen readers
D3 orders `<p>`s, but `diagrams.md` notes that readers get "none of the lines". One sentence saying that direction lives only in edge labels or speaker notes would close round-1 m6 fully.

### n2 (nit): `faces` key
The type keys `faces` by the family lowercased with spaces as `-` (`biz-udpgothic`, `biz-udgothic`). Writing the keys literally in D3 or D6 saves a lookup.

### n3 (nit): `--created-at` vs `SOURCE_DATE_EPOCH`
Round 1 suggested honouring `SOURCE_DATE_EPOCH` as well. A flag alone is fine, but say which wins when both are given.

## Verdict
converged: no (Blocker 0 / Major 3 / Minor 7 / nit 3)
