# PR #559 review (Opus, round 2)

Target: perf/route-stage-memo @ 2c7056e9cc7c89c43e2d709ea7d6c4e487abe083 (`main` 56951364). Fix spec: the latest [codex] comment on the PR.

## Conclusion

Converged. Both Minors from round 1 are resolved, and nothing new was found.

- **m1.** The merge resolution keeps PR #558's `maxHeight` and keeps one memo per `layoutWith` call. The merged `lib/` is byte-identical to the trial merge I verified in round 1.
- **m2.** The 60-tree test now recomputes stages and checks the stage results as well.
- **Output.** Output is identical to `main` on all 9 `found39` inputs and on 826 differential cases.
- **CI.** CI is green at this head, and GitHub now reports the PR as mergeable.

## Previous round

| Finding | Status | Evidence |
| --- | --- | --- |
| m1 (conflict with `main`) | Resolved | See below. |
| m2 (stage-key mutants unguarded) | Resolved | See below. |
| n1 (per-`layoutWith` scope, entry-count limit) | Unchanged, as intended | The fix spec did not ask for a change. |
| n2 (conservative replay guards) | Unchanged, as intended | Pointer only. |

**m1 (conflict with `main`).**
- Merge commit `2c7056e9` has parents `4e32531d` and `56951364`.
- Every file under `lib/` at this head is byte-identical to my round 1 trial resolution, and the file list is the same:
  - `layoutWith(data, roles, widthOf, maxHeight?)` creates one `routing` object and calls `services.fitLineScale?.(data, place, maxHeight) ?? place()`;
  - `layoutBands` takes `d` and derives `tones`, `keepWords` and `space` from it.
- Apart from the merge, the only change since round 1 (`cec861af`) is in `test/route-memo.test.ts`.

**m2 (stage-key mutants unguarded).**
- In `60 cause trees match a fresh computation with both route memos disabled`, the stage map in the fresh pass now uses `'check'` instead of `'skip'`.
- A new assertion (`stage.checks > 0`) proves that repeated stage inputs really are compared.
- Control: removing `laneIn(g)` from the stage key is killed (I reran it).
- I also reran one round 1 survivor: dropping `runs` from the stage key still survives, as the PR body says.

## Assessment of the survivor explanations

The PR body lists 15 survivors. Each explanation comes down to "no input was found where the remaining key matches and the result differs". A few add a structural argument:
- `laneIn(g)` stays in the key when `LANE` is dropped;
- `gapSegments` keeps the 1px margin when the route-extent filter loses it;
- stages A and B collect different ask lists and runs.

This matches what I measured independently in round 1. With each of these mutants applied, my process-wide key-consistency checker found 0 conflicts over about 250 random trees each, while the checker found 2,564 conflicts for the `laneIn(g)` control.

The explanations are credible as evidence, though they are not proofs. Two things make the remaining risk small:
- Every one of these fields is still in the real key, so the survivors are only potential holes in the test's coverage, not holes in the code.
- The test now checks the stage results, so a future change that makes the key too small in a way the corpus reaches will fail.

I see no output risk.

## Findings

None.

## Verification at this head

- Targeted tests: 89 of 89 pass (`route-memo`, `crt-tracks-u4c`, `cause-height-limit`, `cause-order-search`, `crt-canvas-scale`).
- `found39`: all 9 hashes equal `main`'s. Summed CPU time was 103.9 s on `main` and 78.8 s at this head, one pass each under load. The `main` figure comes from round 1, measured under different load; I did not rerun it.
- Differential against `main`, the same 826-case set as in round 1 (random cause trees, 180 of them on canvases, plus heavy and AND-heavy decks and SVGs, generated trees and back edges): 0 differences, 531 of them drawn.
- `bundle-size`: `./browser` is 1,139,736 / 1,140,224 bytes.
- `check-package-bundles` passed (exit 0) on the identical trial `lib/` in round 1, with `./pptx/deck/edge` at 1,870,171 / 1,871,360 bytes for Vite.
- CI at `2c7056e9`: tests 1/3, 2/3 and 3/3, `golden (examples/out)` and `ooxml-xsd` all pass.

## Verdict

converged: yes (Blocker 0 / Major 0 / Minor 0 / nit 0)
