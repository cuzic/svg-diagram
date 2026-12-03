# PR #547 review (Opus, round 2)

Target: docs/adr-sketch @ 998833e2ce663d4a3a8d6060e80ab12415c89002

## Conclusion

All round 1 findings are resolved as written. The placement condition of D2 and the side-based rule of D3 are sound. converged: no. The new lane rule of D2 has three problems: the lanes of `loop-side` are too close for any label, loops in different rows or columns are refused although their lines never meet, and the "arrives and leaves" error does not see ordinary links. Whether D3 covers `straight` waits for the owner and is not counted.

How it was tried: the spikes were rerun. About 20 boards of my own were drawn at width 720 with the routes and depths of D2 set on the bands, as `lanes.ts` does. The output was read by eye and by path data. D2 and D3 are not implemented, so refusals are judged from the ADR's text.

## Previous round

- M1 (loop through its own target): resolved. The condition on `areas` refuses both boards, and ends in the same bottom row (or end column) with disjoint ranges cannot run through their own boxes.
- M2 (several loops): resolved as asked: lanes, and errors for the pairs that lanes cannot separate. The new rule has its own problems (M4 to M6).
- M3 (unequal widths, `straight`): resolved. The rule is on the sides, not the path. `sides.ts` gives 576 of 576 bad and 176 clean controls, as stated. It also holds outside the sample: with both ends on the right, the line reaches or leaves the box further right from its left, so it runs through that box or along its edge; the other sides are symmetric.
- m1 (advice): resolved for the three cases listed (see m5 for a fourth).
- m2 (count, threshold, DSL): resolved. I found the same two accepted links in `test/spec-board.test.ts` (one `elbow`, one without `route`); the `g` to `x` one is containment, which D3 exempts.
- m3 (space under the figure) and m4 (own frame, caption): resolved, accepted in writing.
- n1 (sides in the advice): resolved.

## Findings

### M4 (Major): the 28px lanes do not work for `loop-side`: the outer line runs through the inner label, with `ok` and no warning

- Evidence (ran): a `loop-side` label sits beside its leg, starting 8px outside it, so the next lane leaves it 20px.
  - The spike's own case, "nested `loop-side` lanes": the outer leg is at x=280 and "inner" is centred on x=277, so the line goes through the word. The ADR's table counts it as 「誤りも警告もなし」.
  - One label, b→c 「確かめる」, inside an unlabelled a→d: the label is centred on x=288 and the leg is at x=280. `ok`, nothing reported.
  - Labels 「やり直す」 (outer) and 「確かめる」 (inner): error "text over text". `chip: true` gives the same error. The ADR offers no way out, because `dip` is not writable.
  - `loop-under` is fine: three nested labelled loops drew cleanly.
- Fix: for `loop-side`, take the lane's distance from the inner labels' widths, or refuse a label on an inner `loop-side` (and say so); correct the table, and test that no line crosses a label.

### M5 (Major): a set of loops is keyed by container, route and side only, so loops in different rows or columns are refused or pushed out

- Evidence (ran for the drawing, read for the rule):
  - `areas: ['a b c d','e f h i']`, `loop-under` a→c and f→i, `rowGap: 48`: at depth 32 each, the lines are in different rows and never meet; `ok`, clean by eye. Under D2 the column ranges 1-3 and 2-4 partly overlap, so it is an error, with a reason that is false.
  - Two columns with `loop-side` c→a in one and i→f in the other: the same.
  - With equal ranges in two rows (a→c and e→h), one gets lane 1 and a depth of 60, which needs a larger `rowGap` for nothing.
- Fix: add the shared bottom row (`loop-under`) or the shared end column (`loop-side`) to the key of the set. D2's placement condition already computes it.

### M6 (Major): a loop and an ordinary link at the same side of a box still merge into one line

- Evidence (ran): D2 makes "one arrives, another leaves, same box, same side" an error because it looks like one line, but only among loops.
  - `areas: ['a b c','d . .']`, `rowGap: 60`, `loop-under` c→a and the plain link a→d (sides inferred): paths `M600,76 L600,108 L120,108 L120,76` and `M120,76 L120,136`. They share the line from a down to y=108, and the figure reads as c→d. `ok`, no warning.
  - `areas: ['a h','b .','c .']`, `gap: 80`, `loop-side` c→a and the plain link a→h: the same, it reads as c→h.
  - This is the usual shape of a return arrow on a grid: the box returned to also has a forward arrow.
- Fix: apply the rule to every link of the board that uses that side of the box, whatever its `route`, and name the other side for `loop-side`; or move one of the two ends along the edge.

### m5 (Minor): the advice misses a box that lies between the ends, and can go in a circle

- `areas: ['a x','b b','c y']` with `loop-side` c→a hits b, and `areas: ['a b c','d b e']` with `loop-under` a→c hits b (ran). Neither b is a neighbour that `gap` or `rowGap` moves away. The fix is the other side, or another arrangement.
- `areas: ['a a a','. b .']`: D3 recommends `loop-side` for a same-side link, D2 refuses it on both sides, and D2's text for boxes one above the other recommends `loop-side` again (read). The same happens for ends in different containers. Recommend a route only when its own placement condition holds.

### m6 (Minor): "ranges overlap" and "arrives / leaves" need exact definitions

- Ranges are "row or column numbers". Read inclusively, a→b and c→b share b's column and "partly overlap" (an error), while the next bullet allows two that both arrive. `lanes.ts` treats touching ranges as apart, and draws them acceptably. Say that the ranges run between the two end boxes and that touching at a shared box is not an overlap; that also settles ends that span several columns.
- `arrow` can be `start`, `both` or `none`, so "arrives" must be read from the arrowheads, not from `from` / `to`. Say which.

### m7 (Minor): a loop can enter the frame of another group without a message

- Evidence (ran): `areas: ['a b c','g g g']`, `rowGap: 16`, with g a group: the line runs inside g's frame, above its title. `areas: ['a g','b g','c g']`, `gap: 24`: inside g's left padding. A wide group between the ends with an empty inner column is crossed from top to bottom. All `ok`. Frames are not check rectangles, as for any link, and the ends stay readable. But "what D2 accepts" covers only the loop's own group.
- Fix: accept it in writing, or report it with the `gap` / `rowGap` advice.

### n2 (nit): D3's exemption for `via` keeps one bad case

- `areas: ['g b']`, b→a (a inside g), `elbow`, `right` / `right`, `via: 'to'`: the line starts at b's right edge and crosses b; `ok` (ran). The ADR says `via` is untried; this is an example for the list.

## Not checked

The claims that rest on the 13 unpublished figures; PPTX, HTML output, `canvas`; the bundle size of the new checks. At the time of writing, test shards 1 and 2 of CI were still running; the others had passed.

## Verdict

converged: no (Blocker 0 / Major 3 / Minor 3 / nit 1)
