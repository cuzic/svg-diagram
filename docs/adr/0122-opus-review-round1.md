# ADR 0122 review (Opus, round 1)

Target: docs/adr-claude-slides-export @ fb67cec1566a2839acc7e303e8e7fd44ddffb201

Method: every example went through `planSlide` (same call as `test/helpers/pptx/golden.ts`). I counted the elements and attributes in the slide XML and in the picture SVGs. Then I checked each claim the ADR makes about the Slides format against the type's own reference: `SKILL.md`, `reference/format.md`, `reference/diagrams.md` and `reference/fonts.md`. Owner decisions (lines are `<x-connector>`, text under 24px only warns, ADR or spike first) are taken as given and are not findings.

## Conclusion

The direction holds up. Reading back the repo's own DrawingML is feasible, and the input is small and regular. The census matches the ADR: 227 figures, 46 pictures, 1922 `p:cxnSp`, 1498 `a:custGeom`, the same preset counts, and 20 tables. Group transforms are all identity (`chExt` = `ext` and `chOff` = `off` everywhere). The only rotation is `rot="5400000"` on connectors, which `evalConnector` already handles. No text is rotated or vertical. The Slides facts the ADR cites (route names, `turn`, head names, `data-group`, outline syntax, svg limits, the scale drop) are correct.

Four decisions are wrong or missing for real inputs, though:

- Freeform lines that are not connectors fall outside D2, which goes against the owner's decision.
- One `<p>` per box cannot hold the mixed sizes that 184 boxes have.
- The picture route breaks for raster images.
- The deck mapping conflicts with the ADR's own checks.

## Findings

### M1 (Major): Freeform lines (`p:sp` + `custGeom`) bypass D2 and would become `<x-shape>` outlines, not `<x-connector>`
- Evidence: D2 maps only `p:cxnSp`. The repo also draws lines as stroke-only `p:sp` with `a:custGeom`, named `line`. There are 134 of them in 35 figures (113 polylines with `lnTo` only, 21 with `cubicBezTo`), and 22 of these carry arrowheads (`arbinger-collusion`, `cycle-pdca`, `immunity-cloud`, `chart-lines`, …). ADR 0055's test notes and ADR 0027 already say that lines PowerPoint cannot hold as connectors are written as `p:sp`. Under D3 every `custGeom` becomes `<x-shape kind="rect" outline=…>`. An x-shape has no heads ("Icons, connectors, and new shapes hold no content"; heads exist only on `<x-connector>`), so the arrowheads are lost. The lines also stop being editable as lines, which goes against the owner's decision.
- Fix: Add a class to D1 or D2 for stroke-only `custGeom`, open path, no text:
  - A path of straight segments becomes a chain of `<x-connector>` (format: "chain several solid `<x-connector>` … only the last segment carries a head"). Diagonal segments are allowed with `route="straight"`.
  - A path with curves becomes the format's documented curve fallback: one `<svg>` path with a `<marker>` head, plus `aria-label` or `data-alt="decorative"`.

  Count both in D7. Add "stroke-only custGeom lines mapped to connectors" to the S1 measurements.

### M2 (Major): "A labelled rect is one `<p>`" (D3) fails for boxes with more than one text size
- Evidence: 184 text bodies in 41 figures mix run sizes across paragraphs (for example `arbinger-iceberg`, `areas-memo`, `canvas-bmc`, `canvas-empathy`, `arrow-weight`): a title line plus smaller detail lines. A Slides `<p>` has one size. Inside a line, "a size, face … → a block of its own". `<span data-words>` is reserved: "write one only to copy type the user already set". `data-lines` sets align, shift, first, line, step and marker, but not size. The D3 mapping would flatten these boxes to one size or break the box apart.
- Fix: D3 maps a rect with one size to one `<p>`. A rect with several sizes becomes a painted `<div>` (format: "a painted `<div>` IS a rectangle" and "holds its own words") holding one `<p>` (or `<h3>`) per run of paragraphs of the same size, at the layout's positions. The neutral part list from D1 has to keep size per paragraph for this. Add "mixed-size boxes" to the S1 counts.

### M3 (Major): The D5 picture route does not work for raster images, and its band list is not the one the code uses
- Evidence:
  - The bands that stay pictures are not the ADR 0027 list. `bands.ts` declares about 20 types as `'image'` (swimlane, sequence, classes, bpmn, comic, chat, cloud, …). `drawBandFallback` first tries `svgShapesXml` and embeds a picture only when that fails. The 46 real pictures are comic-* (13), wordart (12), image-* (6), math-formula (3), people (3), inventory-* (4), chat (2), dots-lane, icons and cloud-architecture.
  - 6 of those SVGs embed raster pictures as `<image href="data:…">` (`image`, `image-annotate`, `image-backdrop`, `image-labels`, `image-spotlight`). Slides' inline `<svg>` allows "No script, on*=, foreignObject or URLs". An `<img>` needs `/_blob/<id>` or `project/ds/…` ("never a `data:` URI"), which needs an upload, and D5 rejects uploads. So the image band has no route at all.
  - All 46 SVGs carry `<style>`. That is allowed ("saved as an image"), but the svg-to-image conversion should be stated.
- Fix:
  - Define the D5 set as "whatever `planSlide` emits as `p:pic`" (the code's own fallback), not a list of band names.
  - Decide the raster case. One option: the command writes the raster files next to the deck plus a list of uploads, and the publish step (`upload_asset`, then `<img src="/_blob/…" alt=…>`) completes it. The other: report image bands as a problem ("needs upload") instead of claiming one-shot output.
  - `alt` must come from the spec's own description of the picture; Slides forbids guessing.

### M4 (Major): Deck slides (ADR 0055, 0057, 0096) are not mapped, and as written they would trip D7 on every slide
- Evidence:
  - D4 says only "デッキでは、スライドの図の枠に合わせる". The deck layout is 1280×720 with `MARGIN_X = 56` (`lib/deck-layout.ts`), title 37px, lead 19px, callout 16px and source 13px. ADR 0096 D1 adds `areas` (several figures and columns on one slide).
  - Scaled ×1.5 to 1920, the margins are 84px. That is under Slides' 128px frame (left+width ≤ 1792, top+height ≤ 952). D7 turns "pinned boxes inside the margins" into a problem, so every deck slide fails.
  - The source line becomes 19.5px, so every slide with a source warns, and the callout becomes 24px.
  - In the format, the margin is "normally" a guideline. It is not on the read-only Limits list, so making it a problem is stricter than Slides itself.
- Fix:
  - Decide that a deck is laid out again for Slides: 1920×1080, the 128px frame, deck text at ≥24px (`<h2>` title, lead `<p>`, source pinned at `bottom:64px` with the slide's `padding:128px 128px 160px` as `SKILL.md`'s footer band says), figures placed into the remaining area or areas.
  - Make the margin check a warning.
  - State how `areas` and grid columns map: one pinned host per area, each figure scaled into its own area.

### m1 (Minor): D1 does not list the text and paint attributes the reader must keep
- Evidence: All of these appear in the census and all have a Slides target:

  | DrawingML | Count | Slides target |
  |---|---|---|
  | `algn` mixed inside one body | 11 bodies (`class-diagram`, `semnet-pert`) | `data-lines align` |
  | right tab stops (`a:tab algn="r"`) | 12 | `data-tabs "r…"` + `&#9;` |
  | insets `lIns` etc. (0, 85725, 190500, 95250 EMU) | 3533 bodies with explicit insets | `padding` with `box-sizing:border-box` |
  | `anchor` t/ctr/b | 3535 / 80 / 11 | `align-content` |
  | `a:lnSpc` `spcPts` | 4592 | `line-height` |
  | `spcBef` | 2170 | `data-space` or separate blocks |
  | `a:alpha` | 1306 | rgba or `opacity` |
  | `hMerge` / `gridSpan` | 47 / 13 | `data-cells` + `colspan` |
  | dark `p:bg` | 4 figures | section `background` (the type wants one on every section anyway) |
  | `prstDash` dash / sysDot | 304 / 33 | `border-style` / `dash` |

  Without the list, "read everything or fall back" cannot be tested. A reader can "read" an element and still drop an attribute.
- Fix: Add the table to D1. Test, as ADR 0055 does for numeric attributes, that every attribute the writer emits is either mapped or named as dropped. A new attribute in the writer should then fail that test.

### m2 (Minor): `custGeom` to `outline` needs more than D3 says
- Evidence: 232 `custGeom` contain `a:arcTo`, but the outline accepts "absolute `M` `L` `Q` `C` `Z` only". DrawingML `arcTo` is relative to the current point (`wR hR stAng swAng`). `svg-path.ts`'s `arcToCubics` takes SVG endpoint arcs, so it is not a drop-in. 108 have several `moveTo` subpaths. 190 carry text and need `data-group` with a `<p>`.
- Fix: Name an arcTo-to-cubic converter. Have S1 confirm that open and multi-subpath outlines render, and with what fill rule. Use `kind="ellipse"` / `"diamond"` when the geometry is exactly that shape.

### m3 (Minor): What `p:grpSp` becomes is undecided
- Evidence: There are 1283 groups. Slides flattens a pinned `<div>` unless it is painted or holds flow content ("A pinned `<div>` in a host is flattened"). `data-group` is documented for "a labelled `<x-shape>` and its `<p>`". D1 lists "グループ" as a neutral part with no target. Group transforms are identity in every example (checked), so flattening is exact.
- Fix: State that band groups are flattened (with positions in slide space) and that `data-group` is used only for a shape plus its label. Keep the band name somewhere, for example in a comment or in the export report.

### m4 (Minor): D2 details: heads, defaults, curves and long elbows
- Evidence:
  - `<x-connector>` defaults to `head="end"`. 1442 of 1922 connectors have no head, so the writer must write `head="none"` explicitly.
  - 418 of 496 triangle tails are `w="lg" len="lg"` (about 5 line widths in DrawingML). An x-connector head is "about 4 stroke widths" unless `head-size="w l"` sets it. Map `w`/`len` to `head-size`.
  - `curvedConnector3` is never emitted (0 in the census). If it is kept, `turn="h 50 curved"` (an S-curve) fits better than `straight` + `bend`.
  - For 4 and 5 segments the format allows an elbow with "up to three turns" (`turn="h -40px 50 40px"`), which keeps one editable line. Pick it or say why chains are better. Chains also restart the dash pattern.
- Fix: Add the head-size table, the explicit `head="none"`, and the 4/5-segment choice to D2.

### m5 (Minor): Size limits are inconsistent and one is missing
- Evidence: D5 says an svg over 500KB "warns, export continues". Format Limits hold a slide read-only when it is over 500KB, and D7 calls that a problem. One svg over 500KB already makes its slide too big. Limits also hold a slide read-only "over 240 KB outside its drawings and embeds", and D7 does not check that. The densest figures are large: `chart-kde2d` has 714 parts and 452KB of DrawingML, `chart-multi` 591 parts and 491KB. As inline-styled HTML with long outlines they can pass 240KB.
- Fix: Check both limits per slide before writing. When a band pushes a slide over a limit, fall back to the band's svg, or report a problem. Make D5's warning consistent with that.

### m6 (Minor): Accessibility: reading order and language
- Evidence: `diagrams.md`: "Source order is paint order and reading order … only the `<p>`s … none of the lines". DrawingML order is paint order, and edge labels can sit between boxes. The deck is Japanese, and the type wants `lang` on each `<section>` ("In a deck not in English, put its language on each `<section>`"). The ADR mentions neither.
- Fix: Emit `lang` from the spec's language (default `ja`). Write boxes before edge labels where the z-order allows. State that line semantics reach screen readers only through labels or speaker notes.

### m7 (Minor): Fonts
- Evidence: BIZ UDPGothic is on Google Fonts with weights 400 and 700 only. The `faces` link must list exactly those, because "one weight that a family lacks fails the whole link". The monospace runs use BIZ UDGothic (6 runs); D3 says only "等幅の字体". `fonts.md` warns that CJK families outside its licence lists do not travel in the PPTX or offline web export.
- Fix: Name both faces with their weights and a fallback stack. Note the export caveat.

### m8 (Minor): `deck.json` values and the `at` deviation
- Evidence: The type requires exact values for a new index: `"v":5`, `"createdOnFiles":{"v":1,"at":…}`, `"lists":"css"` and `"format":{"v":1,"shared":["project/deck.css"]}`. It also says `at` = now. Slide ids must match `[A-Za-z0-9_-]{1,64}`. D6 lists key names only. A deterministic `at` departs from the type and needs a stated source.
- Fix: Write the literal values. Derive `at` from a fixed constant, or from `SOURCE_DATE_EPOCH` when set; never from mtime. Say how slide ids are made safe and unique.

### m9 (Minor): The S1 exit criteria and the meaning of "problem" are vague
- Evidence: S1 lists things to count but no pass line (for example, 0 bands that cannot be read, 0 lost heads, every M1/M2 case mapped). "Opens and looks right" has no checklist. D7 says "問題" without saying whether a problem stops writing. The owner allows warnings only for small text, so the reader cannot tell what stops the export.
- Fix: Give S1 numeric targets plus a short manual checklist (drag a box, retype a label, move a connector end, PDF and PPTX export). In D7, define a problem as "the file is still written and the result lists the issue", or as "not written". Then classify each check.

### n1 (nit): The census counts glued ends, not lines
"うち端を図形に結んだもの 1202" counts glued ends (617 `stCxn` + 585 `endCxn`), not lines.

### n2 (nit): The text-size row uses a different figure count
The text-size row says "220 枚" while the census has 227 figures. Say which 7 are left out and why.

### n3 (nit): The file count in D1 is off
"`lib/pptx/` の約 20 ファイル" is not what the code shows: 14 of 66 files build `<a:…>`/`<p:…>` strings directly.

### n4 (nit): Two presets in D1/D2 are never emitted
D1's "三角など" and D2's `curvedConnector3` are never emitted. The only `prstGeom` presets are rect, roundRect and ellipse.

### n5 (nit): Open question 3 is already settled
Open question 3 (accept that lines do not follow the boxes) is already decided by the owner's `<x-connector>` choice. Turn it into a stated limit.

### n6 (nit): The SVG of a `p:pic` is not in the slide XML
D1 says it reads `p:pic` (`asvg:svgBlip`), but the slide XML holds only relationship ids. The svg is in `SlidePlan.pictures`. The reader's input is therefore the `SlidePlan`, not the XML alone.

## Verdict
converged: no (Blocker 0 / Major 4 / Minor 9 / nit 6)
