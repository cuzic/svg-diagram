# PR #547 review (Opus, round 5)

Target: docs/adr-sketch @ a94d78b5f1638d4a1fa4792a3774c95cd3504396

## Conclusion

M9, m8 and n4 are resolved, and I found no new Blocker or Major in what changed since round 4. A prototype of the overlap check refuses all three M9 figures and passes every board I hold to be good. converged: yes, for the review. The owner's answer on `straight` in D3 is still open and is not counted here; the ADR should not become 「決定」 before it.

## Previous round

- M9 (a loop and an ordinary link on one line): resolved. The check is on the drawn lines, and the sentence about the middle is corrected. Prototyped, see below. The three figures are acceptance tests of U1.
- m8 (PPTX): resolved. The consequence is in the untried list, and U1 looks at it. ADR 0069's behaviour was read, not run.
- n4 (the line, not the padded rectangles): resolved, in the text of D2.

## The overlap check, prototyped

Uncommitted. Routes, lanes and moved ends were set on the bands. A pair with at least one loop is refused when two axis-parallel legs lie less than 6px apart for 8px or more. For two loops that D2 lets share an end, each line's first leg at that end is left out. 28 boards at 440 and 720; 8 of them do not lay out at 440 (four columns at `gap: 24`), so those were judged at 720 only.

| Boards | Result |
|---|---|
| M9's three figures | refused (111px and 66px at distance 0, 32px at distance 2; width 440) |
| M9's third with `rowGap: 16` (4px apart) | refused |
| M9's first with another start (b→f), so no shared box | refused |
| Two `loop-side` that face each other across `gap: 64` | refused, on one line for 132px |
| M9's first with `rowGap: 72` / `76` | refused (4px apart) / passes, so the `rowGap` advice works |
| M9's third with `rowGap: 24` (6px apart) | passes; `edge-crossings` still warns |
| `ends.ts`: under + down, side + across, chained under, chained side | pass |
| Nested, same target, same source (two and three loops), the same two ends twice, two that arrive from opposite directions | pass |
| Two rows of `loop-under`, low boxes in a group, a group's side with a `via` link, several plain links beside a loop, a plain crossing, the spike's return figure | pass |

I had first listed `rowGap: 72` as a board to pass. The prototype refused it, and the paths show it is right: the lines are 4px apart for 111px.

## Findings

### n5 (nit): `gap` does not help when the layout moved the ordinary link's end

- In M9's third figure the overlap comes from the height of k against a, so `gap` changes nothing; the opposite side (recommended first, and it meets the condition there), `rowGap` or another arrangement does. Adding `rowGap` to the `loop-side` advice is enough. An implementer can settle it.

## Not checked

The claims that rest on the 13 unpublished figures; PPTX, HTML output, `canvas`; the bundle size of the new checks; the label check in code. The thresholds 8px and 6px are marked provisional in the ADR, and they separate my boards.

## CI

All five checks passed on a94d78b5: test (1/3), (2/3), (3/3), golden (examples/out) and ooxml-xsd. GitHub reports the PR as mergeable. The commit of this file starts a new run.

## Verdict

converged: yes (Blocker 0 / Major 0 / Minor 0 / nit 1)
