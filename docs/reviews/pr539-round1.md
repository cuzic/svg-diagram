# PR #539 review (Opus, round 1)

Target: feat/spec-appearance-auto @ c51370b51fa6de9e3ab7db5f91885714b543133c

## Conclusion

`lightSideOf` and the schema change held up against everything I tried. The drawn-figure checks of the spec render functions, however, look only at the light side of an `auto` figure. The catalog's own `combo` example therefore comes back `ok: true` with `appearance: 'auto'`, although `svg-diagram lint` fails that same SVG on its dark side and `appearance: 'dark'` is refused. converged: no (one Major).

## Previous round

None (first round).

## Findings

### M1 (Major): the render checks of a spec skip the dark side of an `auto` figure, so a figure with unreadable dark labels is returned as `ok: true` (ADR 0023 D4)

- Evidence (ran): `{version: 1, title: 'T', parts: [<catalog example of combo>], appearance}`, measured with the test fonts.

  | Call | light | dark | auto |
  | --- | --- | --- | --- |
  | `renderSpec` (Node) | ok | not ok, 2 `render-check` problems | **ok, no problems** |
  | `renderSpecEdge` | ok | not ok, the same 2 problems | **ok, no problems, no findings** |
  | `node lint-svg.ts` on the SVG from `renderSpec` | 0 errors | 2 errors | **2 errors, marked `(暗い配色)`** |

  The problems are `low contrast: "8%" (rgb(240, 82, 82) on rgb(65,86,109))` and the same for `"10%"`. They occur in all three themes (blue, teal, amber). With the plain catalog examples, `combo` is the only part whose `ok` differs between `auto` and `dark`.
- Cause (read): `renderEdgeResult` (`lib/spec-edge-core.ts`, `lintGeometry(r.svg, …)`) and `finishNodeSpec` (`lib/spec-node-result.ts`, `lintRendering(r.svg, …)`) pass the `auto` SVG as it is, and the geometry check does not evaluate `@media`. `lint-svg.ts:269` splits the figure with `autoSides` first. Both helpers are shared with the selective entries, so those have the same gap (read, not run). The code is older than this PR, but a spec could not be `auto` before, so this PR is what makes it reachable. The verdict from `verifyDiagram` does cover both sides; only the checks on the drawn SVG do not.
- The PR body ("D4 の明暗の検査も既存の処理を通ります") and the new line in ADR 0023 ("既存の SVG 描画と明暗の検査を使い") are therefore not true for `render-check`. The catalog test asserts `auto.ok` for every part, so it pins the miss. The issue's pre-trial ("the same number of findings as light") shows the same blind spot.
- Fix: in both helpers, run the geometry check on `autoSides(svg).light` and `.dark` when `isAuto(svg)`, merge them with `mergeSides`, and mark dark-only messages with `DARK_NOTE`; add a test that `auto` reports what `dark` reports.
- Needs a decision in the task spec: with this fix the `combo` example becomes `ok: false` for `auto`, which conflicts with the acceptance condition that all 67 examples pass. Either `combo`'s dark label colours are fixed (it already fails with `appearance: 'dark'`), or the test excludes it explicitly. The bundle budgets have only about 20 bytes of room, so the size of the fix must be measured as well.

## What was tried and held

- All 67 catalog examples through `renderSpecEdge`, in 3 document variants (plain; teal with `showTitle`, an emoji and a `sourceLine` containing `@media (prefers-color-scheme: dark) {` and `<style>`; amber, compact, with a canvas), each with and without `idPrefix: 'fig1'` + `inline: true` (402 cases). The title contained `>` and `data-appearance="auto"`. `lightSideOf(auto)` was byte-identical to light every time, and light and dark SVGs passed through unchanged.
- For the plain variant, the dark side of `auto` (the block's colours applied) equals the `appearance: 'dark'` figure apart from `<style>` and the root attributes.
- 795 further specs (3 themes, every tone put wherever the schema accepts it): no light-side difference. The only dark problems missed by `auto` were `render-check` ones (M1), also for `chevron` with `tone: 'solid'`, where light already fails.
- Not outlined (Node `renderSpec`: flowchart, bars, table): `lightSideOf(auto)` equals light and keeps the font rules.
- HTML form: no spec render function has an HTML output (read), so D5 needs no new refusal. A deck slide takes the light side through `stripAutoBlock` (read).
- Mutations, by hand: dropping `'auto'` from the schema fails 5 tests, keeping the empty `<style>` fails 2, keeping the root attribute fails 3.
- The shortened `lang` and `width` descriptions keep their defaults, range and unit.
- CI on the reviewed head: `test` 1/3 to 3/3, `golden` and `ooxml-xsd` pass. `examples/out/` is unchanged.
- Other open PRs (#373, #444, #454) touch only `docs/adr/` and `spikes/` files that this PR does not.

## Verdict

converged: no (Blocker 0 / Major 1 / Minor 0 / nit 0)
