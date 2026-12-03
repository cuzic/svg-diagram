# PR #547 review (Opus, round 4)

Target: docs/adr-sketch @ 0347300b279de706c32bb9c0bc89fa5b85e2b8fa

## Conclusion

Moving the loop ends off the middle is a good answer to M7, and the drawn check of lines over labels answers M8. converged: no, with one Major left. D2 now drops the refusal for a loop beside an ordinary link, on the ground that the ordinary link sits at the middle so the lines cannot overlap. That does not hold for an `elbow` through a gap of 64, nor for an end the layout levels. One drawn check, like the one D2 already adds for labels, would close it. The `straight` question waits for the owner and is not counted.

How it was tried: `ends.ts` was rerun; it prints 32px shared with ends in the middle and 0px moved, for all 4 cases at both widths, as the ADR says. Eleven boards of my own were drawn at 440 and 720 with D2's routes, depths and moved ends set on the bands, and read by path data; those at 440 also by eye. D2 and D3 are not implemented.

## Previous round

- M7 (advice for links that meet at one side): resolved. The refusal and its advice are gone, and the ADR's acceptance board draws two separate arrows. The new ground for allowing the pair is incomplete: M9.
- M8 (a line through a loop's label): resolved. The error is decided on the drawn figure, for every link's line and the loop's own, so it covers all three round 3 cases. The advice (shorten, drop, or use `body`) works.
- n3 (`via` tests): resolved. The existing message comes alone.

## Findings

### M9 (Major): a loop and an ordinary link of the same box can still run on one line, with `ok` and no warning

- Evidence (ran, 440 and 720; no error and no `edge-crossings` in the first three):
  - `areas: ['a b c','d e f']`, `gap: 24`, `rowGap: 64`, `loop-under` c→a and a→e (`bottom` → `top`, `elbow`). An `elbow` turns halfway, at 32px, which is the depth of lane 0. At 440 the paths are `329,76 329,108 107,108 107,76` and `78,76 78,108 218,108 218,140`. They share 111px, and the figure reads as c→e.
  - `areas: ['a h','b k','c m']`, `gap: 64`, `rowGap: 24`, `loop-side` c→a and a→k (`right` → `left`, `elbow`). The same: the shared vertical at x=220 makes it read as c→k. 64 is the `gap` of the board's catalog example.
  - `areas: ['a h','a k','b .']`, `gap: 64`, `rowGap: 8`, `loop-side` b→a and the plain link a→k. The plain link does not sit at a's middle: `levelSides` moves its end to k's middle, y=112, and the loop arrives at y=110. The two lines are 2px apart for 32px and look like one thick line.
  - The same board with `rowGap` 16 or 24: 4px and 6px apart. These get an `edge-crossings` warning, but the figure is hard to read.
- Cause: `edgeStats` excuses an overlap of two links that share an end, except between two `loop-under`. The ADR's sentence 「普通の矢印は今のまま中央に付くので、線が重ならない」 is true only for the first leg of an end that is not levelled.
- Fix: in D2, make it an error on the drawn figure when a loop's line and an ordinary link's line of the same board run along each other for more than a few px (a distance of about 3px counts as the same line), unless both have an arrowhead, or both have none, at a shared end. Place it at the later `links[i].route`; advise another `gap` / `rowGap`, or the opposite side for `loop-side`. Correct the sentence, and add the first board to U1's tests.

### m8 (Minor): the moved ends are not kept in every PPTX reader, and the ADR does not say so

- Evidence (read): ADR 0069 records that a connector glued to a shape ignores `@t`; PowerPoint draws the written coordinates until the shape is moved, and LibreOffice rebuilds the route from the glue when it opens the file. So the loop and the ordinary link may merge again there. Not run; PPTX is already in the ADR's untried list.
- Fix: name this consequence in that list, or say it is accepted.

### n4 (nit): the label check needs the line itself, not the checks' rectangles

- The box of a plain `loop-under` label ends 2px above its own line, and the segment rectangles of `pathSegments` are padded by 3px. Built from those two, the new check would refuse every such label. An implementer can settle it; a word in D2 ("the drawn line, without the padding") saves a round.

## Also tried, no finding

- Low boxes (52px) stacked in a group, with a loop arriving, a loop leaving and an ordinary link at one side: 13 to 14px apart, and readable.
- A loop to a group's side with a `via` link from a box inside: separate lines, with a crossing warning.
- Lanes with moved ends: two loops that arrive at one box from the same side share the last leg, as intended, and a loop on the other side of the box is separate.
- A long `chip` on a short `loop-under`: the pill covers the run, and the legs still read.
- A slanted `straight` link from the same side crosses the loop's corner, near the box; readable.

## Not checked

The claims that rest on the 13 unpublished figures; PPTX, HTML output, `canvas`; the bundle size of the new checks. The three test shards of CI were still running when I looked; golden and ooxml-xsd had passed.

## Verdict

converged: no (Blocker 0 / Major 1 / Minor 1 / nit 1)
