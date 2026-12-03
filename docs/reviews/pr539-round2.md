# PR #539 review (Opus, round 2)

Target: feat/spec-appearance-auto @ 5de9de7eb7d968fd13d002d9e7d3c3a4c5614dce

## Conclusion

converged: yes. M1 is fixed in all four spec render functions that check the drawn SVG, and nothing I tried made `auto` report anything other than what `light` and `dark` report. The only finding is a nit about code that this PR's task spec put out of scope.

## Previous round

- M1 (Major): resolved, checked by running.
  - The `combo` catalog example with `appearance: 'auto'` now returns `ok: false` from `renderSpecEdge`, the Node `renderSpec`, and both selective entries. The selective entries had only been read in round 1.
  - It carries the two `render-check` problems that `dark` reports, marked ` (暗い配色)` and with the same `path`.
  - `node lint-svg.ts` on the same SVG reports the same two labels, and `svg-diagram spec --part combo` (run as `spec-diagram.ts`) prints both problems and exits with 1.
  - The decision round 1 asked for is recorded in the PR comments: `combo`'s dark colours are left to #540, and the condition is now `auto.ok === (light.ok && dark.ok)`.

## Findings

### n1 (nit, pre-existing code, out of scope here): `lint-svg.ts` still searches the whole SVG for the media block

- Evidence (ran): the `combo` spec with the title `@media (prefers-color-scheme: dark) { example }`. The spec render functions report the two dark problems correctly, because they start the search at `<style>`. `node lint-svg.ts` on the returned SVG reports `not-well-formed-xml` instead: `autoSides(src)` without a start position cuts the text out of `<title>`. It fails safely, needs an artificial title, and was already possible from the DSL. The task spec says not to change `lint-svg.ts`.
- Fix: in a later change, let `autoSides` and `stripAutoBlock` find the stylesheet themselves instead of taking a position from the caller.

## What was tried and held

Each comparison below drew `light`, `dark` and `auto`, and checked `auto.ok === (light.ok && dark.ok)` and `lightSideOf(auto.svg) === light.svg`.

- All 67 catalog examples, Edge and Node, in 3 document variants (402 cases, 0 differences). The variants put `<style>`, `</style>`, the media query, `data-appearance="auto"`, `$&` and `暗い配色` in the title, description and source line. `problems` and `findings` were also compared as sets (path, rule, severity, message): `auto` is `light` plus the marked dark-only entries.
- The selective Edge and Node entries for the 49 catalog parts that the CLI loader table lists under the same name: 3 themes, and 6 tone settings put on every labelled item where the schema accepts them (1086 cases, 0 differences, same set comparison).
- The catalog examples at widths 320, 480 and 640 on Node (179 drawn cases, 42 `render-check` advisories on the light side). The advisories of `auto` equal those of `light`, each once, 0 differences.
- Non-auto figures: the shared function reads the SVG once and pushes the same messages as the removed code (read).
- Mutations, by hand, all caught:

  | Mutation in `lib/spec-render-checks.ts` | Failing tests |
  | --- | --- |
  | skip the dark side | 3 |
  | skip the light side | 1 |
  | check the dark side in place of the light side | 2 |
  | search from the start of the SVG, not from `<style>` | 3 |
  | report errors in place of advisories | 1 (in `test/spec.test.ts`) |

- The five related test files (`spec`, `spec-selective`, `spec-edge`, `pptx-edge`, `schema-files`) pass on the reviewed head: 268 tests.
- Bundle limits: only the three owner-approved numbers changed, and the Node assertion and its message agree.
- CI on the reviewed head: `test` 1/3 to 3/3, `golden` and `ooxml-xsd` pass. `examples/out/` is unchanged.
- README and ADR 0023 now describe what the code does.
- Other open PRs (#373, #444, #454) touch none of these files.

## Verdict

converged: yes (Blocker 0 / Major 0 / Minor 0 / nit 1)
