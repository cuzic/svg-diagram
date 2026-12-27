# PR #732 review (Opus, round 2)

Target: fix/combo-dark-label-contrast @ 4f7610bc

## Conclusion
M1 is fixed: exported with `renderPptxEdge` (light and dark), "8%" and "10%" of the catalog combo example sit inside `G series: 利益率`, each as one shape of plate and text. The PPTX group trees of the catalog examples of sankey, bubble, dependencyNetwork and causalLoop are identical to origin/main (sankey and semnet never call `partsByOf`; bubble's plated labels have no `of`). converged: yes (no Blocker or Major).

## Previous round
- M1: resolved (2abdf881).
- m1, m2: left as recorded in the PR body; not new.

## Findings
### n1 (Nit): the #540 test finds a plate as a page-colour rect directly followed by a text, relying on the order `Canvas.text()` pushes them. Fine today.
