# ADR 0112 review (Opus, round 1)

Target: `docs/adr/0112-steps-icon-position.md` (first draft) against origin/main `dbe1847d`.

## Conclusion

The starting assumptions hold: a steps() row is always laid out by `layoutRow`, and a box's width does not depend on where its icon goes. The draft got the PowerPoint alignment wrong, its own motivating example kept `text-narrow-wrap` when numbered, and D3 could not fire under `'auto'`.

## Findings and what was done

| # | Severity | Finding | Done |
|---|---|---|---|
| 1 | Major | PPTX left-aligns a box without `align` (`lib/pptx/shapes.ts:26`); the SVG centres an `iconAt: 'top'` box. `node()` works only because it sets `align: 'center'`. | D1/D4/U1/U2: a top box gets `align: 'center'` explicitly; PPTX test checks `algn="ctr"`. |
| 2 | Major | Numbered 6-item row at 940: with icons on top, the badge indent still breaks one title into 2.3 characters a line; badge-above is disabled for rows with icons. | New D2b: in a top-icon row the badge may go on its own line below the icon (`stepBadgeAt` offset, `badgeAbove` also on the narrow-wrap condition for top-icon boxes only). |
| 3 | Major | D3 cannot fire under `'auto'`: below 32px both placements break the title, so condition 2 fails and the icon stays left and overflows. | D3 is decided first, per box, whatever D2 decides. |
| 4 | Major | Rows where only some steps have an icon are unspecified (mixed alignment and text heights). | D2: `'auto'` only turns rows where every step has an icon; mixed rows stay left (`'top'` to force). Test added. |
| 5 | Major | `'top'` without an internal marker cannot be told from `node()` / `row(box({iconAt: 'top'}))`. | U1: `stepIcon: true` for `'top'`, `'auto'` for auto. |
| 6 | Minor | Order between the icon decision and the badge-above guard unstated. | D2b: the guard reads the boxes after D2/D3; dropped icons count as absent. |
| 7 | Minor | D2 judged the title only; `text-narrow-wrap` judges every run per paragraph. | D2 uses the shared `narrowRun` over every run. |
| 8 | Minor | How the dropped state reaches the warning is unstated. | D3 names `iconDropped`, the fields removed, and the finding pass (U3). |
