# ADR 0122 review (Opus, round 6)

Target: docs/adr-claude-slides-export @ 62b6c697

Method: I ran `planSlideWith` over all 227 examples with D1's wrapped `bandXml` (same span hooks and overlay as `planSlide`). For each band I counted its lines in each form, and for each `ld.connects` entry I counted segments and noted whether it has `annot`. I also checked the paint order of parts in the chart dumps. I read the whole ADR once for contradictions left by earlier rounds. I read:

- `lib/pptx/slide-core.ts` (`planSlideWith`, `bandsXml`, `connectXml`, `labelXml`), `bands.ts` (`BAND_HANDLERS`), `group-span.ts`, `swimlane-span.ts`, `slide.ts`, `deck-figure.ts`;
- `lib/pptx/connectors.ts` (`freeformXml`), `lib/pptx/free-line.ts` (`unglued`, `presetLine`);
- `lib/types/containers.ts` (`annot`), `lib/band-table.ts` (`LaidOutType`).

Owner decisions are taken as given and are not findings: lines are editable `<x-connector>`s and glue loss comes with that, text under 24px only warns, and the ADR or spike PR comes first. The questions under 未決 and the counts S1 is set to measure are not findings.

## Previous round

| Round 5 | Status | Note |
|---|---|---|
| M1 band rule covers only custGeom lines | resolved | D2 now decides by origin for both forms. Candidates are listed-band lines and non-annotation `connects`; everything else goes to `<svg>`. The geometry test applies only after that. Charts (846 `p:cxnSp`), bars (177), plane, timeline, screens, cloud, quadrant and table lines now go to svg. The single-segment callout leader (a `straightConnector1`) goes to svg as an annotation. Non-annotation connects have 1 to 3 segments in every example, so none fails the geometry test. |
| n1 "flow" is not a band type | resolved | The list names `chevron`, `funnel`, `cycle`, `venn`, `concentric`, `emblem` and `valueChain`. All 24 names on the list are keys of `BAND_HANDLERS`. (`dots`, `curve` and `journey-map` in the examples of excluded bands are harmless: anything off the list goes to svg.) |
| n2 renaming annotation lines changes the golden | resolved | D1 (2) looks up `c.annot` in `ld.connects` order, with no rename. This holds: `connectXml` takes exactly one `ctx.next()` per connect, after all bands, and connect labels come after all connect lines. Decks call `planSlide` once per figure, so the order holds per figure. |

## Conclusion

The round-5 fix holds. Origin decides the form for both kinds of line, and the list and the annotation lookup work as written. One problem remains, and it was hidden while chart lines were still connectors. D2 sends hundreds of chart lines to "`<svg>` のパス(1 つの絵)", but does not say how many `<svg>`s there are or where they sit in paint order. A chart's lines are not consecutive in paint order. Gridlines come before the bars, and the series line comes after them. So one svg per band cannot sit in the right place, and one svg per line gives the hundreds of separate parts that D2 wants to avoid. The other things I checked (D2 table vs prose, D5 vs D7, stages vs decisions, deck id order) are consistent.

## Findings

### M1 (Major): D2 does not say how svg lines are grouped or where they go in paint order, and the natural reading breaks charts
- Evidence:
  - D2: lines of off-list bands and annotation lines "形によらず `<svg>` のパス(1 つの絵)にする。1 本ずつの線として編集するものではないため". 未決 3 calls the chart series "1 つの絵". D3 says that `<p>` order is paint order. D2, D3 and D5 do not say whether there is one svg per line, one per band, or something in between, or where it goes in that order.
  - `chart-combo` (one chart band) in DrawingML order: gridlines and ticks (ids 8–35, each followed by its label), then the bars (39–58), then the 営業利益率 series line (59, custGeom, x 151–808, y 183–281), then its markers (60–64) on top. The series line crosses the bars (for example, bar 48 at x 753–807, y 99–364).
  - One svg per band placed at the first line puts the series line under the bars. Placed at the last line or at the end, it puts the gridlines over the bars and the line over its markers. Either way the slide no longer looks like the PPTX or the svg.
  - Runs of lines with nothing between them do not help. In the chart dumps, runs are almost as many as lines (`chart-combo` 15 lines / 15 runs, `chart-bubble` 18 / 17, `chart-kde2d` 24 / 17), because each tick is followed by its label. One svg per line means about 1,200 separate pictures across the examples. Each would be a separately draggable part with its own required `aria-label`, which is the opposite of "1 つの絵".
- Fix: Add one rule to D2. Lines of one band that go to svg are merged into one `<svg>` in paint order. A line may join the open svg if no part painted between them overlaps the line's box. Otherwise a new svg starts at that line's place. (In `chart-combo` this gives two svgs: gridlines and ticks under the bars, and the series line over the bars and under its markers.) Each svg's `aria-label` is the band's name, as in D5. Annotation lines are one svg each, after the bands. S1 criterion 2 already counts the svg lines per band type. Add the number of svgs per band to that count.

### n1 (nit): D2's definition of a custGeom line also takes closed unfilled outlines
D2 opens with "custGeom で描いた線(`p:sp` で塗りがないもの)". That also takes closed outlines with no fill: 9 in 3 figures (`bundled-icons`, `chart-cat`, `inventory-component-spec`). Under D2 they fail the "輪郭が開いている" test and go to svg. D3 sends only open outlines to D2 ("開いた輪郭は D2 にする"), so a closed one should become an `<x-shape>` (or one svg if it has several subpaths). The background section already uses the right words ("塗りのない開いた輪郭"). Use them in D2 too.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 0 / nit 1)
