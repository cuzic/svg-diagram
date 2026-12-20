# ADR 0113 review (Opus, round 1)

Target: `docs/adr/0113-bars-colour-tones-and-groups.md` (first draft) against origin/main `dbe1847d`.

## Conclusion

The ADR's factual claims hold (L* values, owners' "own tone wins", outside labels in `r.fill`, inside labels in `bg`, PPTX draws bars as an image). All six text-on-fill pairs pass the bars contrast threshold in light and dark; outside labels in `ink` are 4.8:1 or better. One Major: bars ignored `tones` overrides while the group legend swatch follows them.

## Findings and what was done

| # | Severity | Finding | Done |
|---|---|---|---|
| 1 | Major | With a `tones` override of c1..c6 the legend swatch (`resolveBoxStyle`) and the bars (`colorOf`) differ. | D1: fill and outline overrides apply to c1..c6 bars at emit time (`barTonePaint`), and in the contrast check. accent/danger/muted bars unchanged. |
| 2 | Minor | How layout knows a bar's outline and text colour is unstated. | D1: layout writes `stroke` on the bar and picks the value colours from `TONES`. |
| 3 | Minor | A 2px inner outline on a bar under 4px is undefined. | D1: under 4px, no outline, filled in the outline colour. |
| 4 | Minor | Spotlight dimming of c1..c6 bars unstated. | D1: dimmed bars look as today; the dim branch of the contrast check comes first. |
| 5 | Minor | `gray-tone-collision` never sees bar tones. | D1: `verify.tones` returns the c1..c6 tones a bars band uses (only those). |
| 6 | Minor | No spec check of group/owner ids across parts. | D3: `checkOwnersAcross` reads a bars part's `groups` too. |
| 7 | Minor | pareto / histogram would inherit an unusable `groups`. | D2: removed from `ParetoOpts` / `HistogramOpts`. |
| 8 | Minor | Reuse of `resolveOwners` unstated; the legend message says 「ノード」. | D2: a separate `barGroups`; the message says 「項目」. |
