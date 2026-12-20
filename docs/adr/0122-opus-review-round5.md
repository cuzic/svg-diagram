# ADR 0122 review (Opus, round 5)

Target: docs/adr-claude-slides-export @ 078a5668

Method: I ran `planSlideWith` over every example with the wrapper that D1 now describes: `bands.ts`'s `bandXml`, wrapped, with the same `group` / `swimlane` span hooks and overlay as `planSlide`. For each band call the wrapper recorded the band type, the `cNvPr` ids in the XML it returned, and the lines it returned in each form (`p:cxnSp`, or an open unfilled custGeom `p:sp`). I also listed the `ld.connects` entries that have `annot`. I read:

- `lib/pptx/slide-core.ts` (`bandsXml`, `planSlideWith`, `connectXml`), `lib/pptx/selective.ts`, `group-span.ts`, `swimlane-span.ts` and `bands.ts` (`BAND_HANDLERS`);
- `lib/pptx/connectors.ts` (`freeformXml`) and `lib/pptx/free-line.ts` (`unglued`, `presetLine`);
- `test/helpers/pptx/golden.ts`, `examples/out/pptx-golden.json` and `.github/workflows/pptx-golden.yml`.

Owner decisions are taken as given and are not findings: lines are editable `<x-connector>`s and glue loss comes with that, text under 24px only warns, and the ADR or spike PR comes first. The questions under 未決 are not findings.

## Previous round

| Round 4 | Status | Note |
|---|---|---|
| M1 band and annotation facts missing from D1's input | resolved | Wrapping `bandXml` works. `bandsXml` passes the wrapped function to the span hooks' `drawBand` and `drawChildren`, nested spans included. `drawBandFallback` → `svgShapesXml` and the chart and gantt overlays all run inside the band's call. In every example, every shape id except the root and the span hooks' own `p:grpSp` (which D3 flattens) falls inside exactly one wrapped call. Connector lines come after all the bands. The annotation name works too, but it has a cost (n2). |
| m1 open svg list | partly | The list is now closed and anything not on it goes to svg, so two implementations agree, except for the "flow" entry (n1). But the rule covers only custGeom lines, while most lines in the excluded bands are `p:cxnSp` (new M1). |
| n1 heads on chains | resolved | One sentence now covers every chain: the start head goes on the first segment, the end head on the last, and every other end is `none`. |
| n2 start-marker direction | resolved | `orient="auto-start-reverse"`. With it the marker is mirrored, so the same `refX` puts the tip on the start point. |
| n3 elbow tie and tolerance | resolved | A tie counts as horizontal, which matches Slides. The tolerance is 0.5px. |
| n4 placement of the scaled rectangle | resolved | It is centred, both for a single figure and for a deck's content rectangle. |

## Conclusion

The round-4 mechanics hold. Wrapping `bandXml` gives every shape a band, spans included. The chain, elbow, marker and centring rules are settled. One problem remains. The band rule, which sends excluded bands and annotations to `<svg>`, is written for custGeom lines only. But the PPTX writer turns every straight line, and every H-V-H or V-H-V elbow, into a `p:cxnSp` (`unglued` → `presetLine`), and D2 makes every `p:cxnSp` a connector. So a chart becomes hundreds of loose `<x-connector>`s, and a straight callout leader stays a connector. That is the opposite of what D2 intends, and 未決 3 asks the owner about the intended version. The fix is one sentence.

## Findings

### M1 (Major): The band rule covers only custGeom lines, but most lines in the excluded bands are `p:cxnSp`
- Evidence:
  - D2: "custGeom の線を `<x-connector>` にするかは、まず帯で決める". No rule limits `p:cxnSp`, so every `p:cxnSp` becomes an `<x-connector>` through the segment table.
  - Band lines are written by `freeformPathXml` / `connectorShapeXml`, and `svgShapesXml` uses the same functions. `unglued` (`free-line.ts`) writes "a straight segment or an orthogonal 3-segment elbow" as a `p:cxnSp` (`straightConnector1` / `bentConnector3`). Only the other shapes stay custGeom.
  - Lines by band type and form, over all examples (`p:cxnSp` / custGeom): chart 846 / 42, bars 177 / 2, plane 34 / 62, timeline 77 / 4, screens 52 / 1, cloud 12 / 3, quadrant 10 / 0, table 1 / 1. Under the ADR as written, about 1,200 gridlines, ticks, bars and straight series segments in bands that D2 says to draw "形によらず `<svg>`" would become separate `<x-connector>`s. In the same chart, the multi-segment series would go to svg. 未決 3 ("グラフの系列の折れ線を…1 つの絵にしてよいか") assumes the chart is one picture.
  - Annotations: `connectXml` sends an `annot` line to `freeformXml` → `unglued`. A one-segment callout leader (as in `bracket-callout`) is therefore a `straightConnector1` `p:cxnSp`, and "注釈の線(`annot` の bracket・callout)は、形によらず `<svg>`" does not reach it.
  - This changes S1 criterion 2 too. Under the current wording, the spike would pass while turning these charts into hundreds of loose connectors.
- Fix: Make the rule depend on where the line comes from, not on its form. Any line drawn inside a band (`p:cxnSp` or custGeom, using D1's recorded band type) whose band is not on the list goes to `<svg>`, and so does every annotation line. Only after that does the geometry test apply: one subpath, straight segments, at most 5. Lines from `connects` that are not annotations stay connectors in either form. Change the opening sentence of D2's band paragraph to match.

### n1 (nit): "flow の図形(chevron など)" is not a band type
D1 records `band.type`, and no `LaidOutType` is named `flow`. Write out the types `BAND_HANDLERS` maps to `flowPptx`: `chevron`, `funnel`, `cycle`, `venn`, `concentric`, `emblem`, `valueChain`. This matters for `cycle` (17 custGeom lines) and `concentric` (34 `p:cxnSp`). A reader of "など" could leave them off and send them to svg. The other names on the list match `LaidOutType` exactly. (`journey-map` in the excluded examples is not a type; its line is in the `table` band. That is harmless, because anything off the list goes to svg anyway.)

### n2 (nit): Renaming annotation lines changes the PPTX golden, and it is not needed
`examples/out/pptx-golden.json` hashes the slide XML, so `annot-…` names change the hashes of the examples that have annotation connects (`bracket-callout`, `steps`, …). Updating the manifest requires running `pptx-golden.yml` by hand with `update=true` (fonts pinned in CI). The ADR does not mention this. The flag is also available without a rename: `connectXml` takes exactly one `ctx.next()` per connect, after every band, in `ld.connects` order. The reader can therefore map those ids to `ld.connects[i].annot`, and the PPTX output does not change. Either say so and keep the PPTX bytes, or keep the rename and add the golden update to S2.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 0 / nit 2)
