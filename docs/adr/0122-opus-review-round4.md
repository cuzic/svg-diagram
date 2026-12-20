# ADR 0122 review (Opus, round 4)

Target: docs/adr-claude-slides-export @ 0bdde820

Method: I reused the round-1 census, which is the slide XML from `planSlide` for every example. Against it I listed every open, unfilled custGeom path with one subpath, straight segments only and at most 5 segments (26 lines). For each one I recorded its own `cNvPr` name and the names of the groups around it. I also read:

- `lib/pptx/slide-core.ts` (`planSlideWith`, `connectXml`), `lib/pptx/connectors.ts` (`freeformXml`), `lib/pptx/bands.ts` and `lib/pptx/selective.ts`;
- `lib/deck-layout.ts` (`TOP`, `BOTTOM`, `MARGIN_X`, `CRUMB`, `crumbText`, `PAGE_NUMBER`).

I checked the connector and marker rules against the Slides type's `reference/diagrams.md`.

Owner decisions are taken as given and are not findings: lines are editable `<x-connector>`s and glue loss comes with that, text under 24px only warns, and the ADR or spike PR comes first. The questions listed under 未決 are not findings.

## Previous round

| Round 3 | Status | Note |
|---|---|---|
| M1 segment table / eligibility | partly | Diagonal lines now become chains of straight connectors, and `hv`/`vh`/`elbow` apply only to lines whose segments are all horizontal or vertical. That part is right. The rule now chooses by band, but D1's input does not carry the band or the annotation flag (new M1). The band list is also open (new m1). |
| m1 S1 criterion 2 | resolved | Criterion 2 now checks D2's own rule and counts the lines sent to svg by band. The glue-loss count is in D7's result, so S2 reports it. Criterion 2 can only be checked once the list in m1 is closed. |
| m2 deck rectangle, footer, breadcrumb | resolved | There is one rectangle per deck, and it matches `deck-layout.ts`: `MARGIN_X` 56, `TOP` 32, `SLIDE_H - BOTTOM` 692, so 1168×660. The breadcrumb (y 8) and page number (y 700) fall outside it. Decks with page numbers map into 1664×792, which ends at y 920. The breadcrumb is shortened again at 24px in 1664px. `crumbText` only needs its width and size passed in. |
| m3 elbow condition | resolved | The first leg must run along the axis where the ends are farther apart. That matches `diagrams.md` ("bend at the midpoint of the longer run"). A tie between the axes is left open (n3). |
| m4 slide ids | resolved | Slides are numbered `s01`, `s02`, … in their final order. These ids always match `[A-Za-z0-9_-]` and are unique. |
| n1 nested `data-group` | resolved | The two are merged into one `data-group`. |
| n2 marker placement and end mapping | partly | `refX` puts the tip on the endpoint, `a:headEnd` maps to the start and `a:tailEnd` to the end. The direction of a start marker is still not stated (n2). |

## Conclusion

The geometry is now right: no line is redrawn with right angles, and the elbow test is the one Slides uses. The deck mapping is fixed and consistent with `deck-layout.ts`. One new problem: D2 now chooses between `<svg>` and `<x-connector>` by band and by "annotation bracket", but D1 says the reader works from `SlidePlan`'s DrawingML. That XML records neither the band nor whether a line is an annotation. The fix is small: say where the reader gets the band type and the annotation flag. The rest is the open band list and details.

## Findings

### M1 (Major): D2's band rule uses facts that D1's input does not contain
- Evidence:
  - D1 reads "`planSlide` の出力(`SlidePlan`)". In that XML the lines carry generic names. Of the 26 lines that pass the geometry test, 19 are named `line`, 4 `bracket` and 1 `emotion-curve`. `plane`, `bars` and `cloud` are drawn by `drawBandFallback` → `svgShapesXml` (`bands.ts`: `plane: 'image'`, `bars: 'image'`), so nothing on their shapes says which band they came from. Some lines sit in a group named after the band (`chart > series: …`, `plane`, `bars`), but that is a naming habit, not a contract, and some lines have no group at all.
  - "注釈の括弧(`annot` の bracket)" is not a band. Annotations are `ld.connects` entries with `c.annot` set. `planSlideWith` draws them after all the bands, in `connectXml`, which sends them to `freeformXml`. That function names every line `freeform-<from>-<to>`, the same name it gives a connector whose route no preset fits (`if (!fit?.ok) return freeformXml(...)`). From the XML, the reader cannot tell the `bracket-callout` and `steps` brackets (3 segments, axis-aligned) from an ordinary unglued connector.
  - As written, the reader cannot apply D2. An implementer has to change D1's input. The way it is changed decides what S1 criterion 2 measures.
- Fix: State in D1 where the facts come from:
  - Band type: call `planSlideWith` with a `bandXml` that records each band's type next to the XML it returns. `selective.ts` already wraps it this way. Span hooks call the same `bandXml` for their child bands, so nested bands are covered too.
  - Annotations: either read `ld.connects[i].annot` beside the XML (the connector lines follow the bands, in `ld.connects` order), or make `freeformXml` name annotation lines by their kind (for example `namedAs('bracket', …)`). Renaming changes only the names in the PPTX output.

### m1 (Minor): The svg list is open ("など"), and real lines fall on both sides of it
- Evidence: Besides the chart, bars and plane series, the 26 geometry-eligible lines include lines that the rule's wording does not settle:
  - 4 timeline `remaining` brackets (`timeline > remaining: …`, named `bracket`). They are brackets, but they are in the timeline band, not `annot`.
  - 3 `cloud` conflict zigzags (5 diagonal segments; `cloud-inferred-marks`, `immunity-cloud`, `toc-cloud`). These are symbols, like the AND gate.
  - The `journey-map` `emotion-curve` (3 diagonal segments, table band). It draws values, but its band is not chart, bars or plane.
  - 1 `inventory-flow` line in a `screens` group.

  Either way the geometry is now drawn correctly, so this is not a rendering bug. But S1 criterion 2 ("D2 が `<x-connector>` にすると決めた線") cannot be checked until the list is closed. Without a closed list, two implementations would also produce different golden files.
- Fix: Replace "など" with a closed list of band types (`chart`, `bars`, `plane`, and `curve` if it is meant) and named parts (annotation `bracket`, timeline `bracket`, the cloud zigzag, `emotion-curve`). Alternatively, say that anything not on the list is a connector or a chain.

### n1 (nit): The head rule for chains is written only in the 4+ segment row
The bold rule for diagonal lines and the 3-segment fallback both chain segments, but neither says where the heads go. Move "頭は最初と最後の区間だけ、間は `head="none"`、端の座標は前の区間の終わりと同じ値" to a sentence that covers every chain.

### n2 (nit): Direction of a start marker on the svg route
`diagrams.md`'s marker uses `orient="auto"`. On `marker-start` that points the head along the path, into the line rather than out of it. For `a:headEnd`, use `orient="auto-start-reverse"` or a mirrored marker. Set its `refX` the same way, so the tip lands on the start point.

### n3 (nit): Elbow with equal distances
When |dx| = |dy|, "端点の離れが大きいほうの軸" is undefined. In Slides, `elbow` bends the other way only when the ends are farther apart vertically, so a tie runs horizontally first. Say so, or send ties to a chain. Also give a tolerance for "その軸の中央" after scaling (for example, within 1px).

### n4 (nit): Where the scaled rectangle sits
The deck rectangle at scale 1.2 is 1401.6 wide inside 1664 (the single-figure case has the same question). D4 does not say whether it is left-aligned at x 128 or centred. The choice moves every heading, and it shows in the golden files. Pick one.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 1 / nit 4)
