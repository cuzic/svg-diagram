# PR #543 review (Opus, round 2)

Target: feat/palette-u1 @ 61d56fd8bfb76593eba333d9378158b85e7487f2

## Conclusion

Converged: no Blocker or Major remains. All round 1 findings are resolved, and each mutation named there now fails at least one test. Since round 1 only `test/brand-palette.test.ts` and the round 1 review file changed; `lib/brand-palette.ts` is identical. One Minor test gap remains, on the dark side.

## Previous round

- M1: resolved. Ran each mutation alone: `accent` fixed to `#1d5fa8` fails 3 tests, `tint = 0` fails 2, `text` 7 → 6 fails 2. The unmodified suite passes 18 of 18.
- m1: resolved. Deleting the fallback line in `take` fails the new `#000000` on `#ababab` test.
- n1: resolved. Read the PR body: it gives the CI figure, the open question is gone, and the PR is no longer a draft.

## What was checked

- **CI on the reviewed head** (run 47066536180): success. `test` 1/3, 2/3 and 3/3, `golden (examples/out)` and `ooxml-xsd` all passed. The full suite was not rerun locally.
- **Bundles**: the check passed in shard 1 (Node 22.23.5). `Vite (Node): ./markdown` is 920035 bytes against a limit of 920064, the same as in round 1 and on `main` at 75a0642d.
- **New tests** (read): the hue helper computes OKLab in the test file and does not call the code under test. It handles the wrap at 360 degrees and refuses colours whose chroma is too low to compare.
- **More mutations** (ran): making only the dark `accent` constant, removing the tint of only the dark `bg`, and a lightness step of 0.02 each fail at least one test.

## Findings

### m1 (Minor): the dark `soft` and the starting colour of the dark `danger` are not pinned

- Evidence (ran on an uncommitted copy; 18 of 18 tests pass with each change):
  - Dark `soft` with chroma 0 instead of `Math.min(mc * 0.4, 0.05)`, or with a constant hue instead of `mh`.
  - Dark `danger` starting from `#ff9090` instead of `DARK_PALETTE.danger`.
  - The same kinds of change to `soft` on both sides are caught, but only through exact values of other tokens (`#047769` and `#a1000b`). The current output is correct, and `accent` is covered on both sides, so this is a test gap and not a Major.
- Fix: pin `soft` and `danger` on both sides for one chromatic `main`, for example `#f97316` on white.

## Verdict

converged: yes (Blocker 0 / Major 0 / Minor 1 / nit 0)
