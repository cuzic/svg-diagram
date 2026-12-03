# PR #547 review (Opus, round 3)

Target: docs/adr-sketch @ d56916815648e88c60ecec668bbb227fc6732efa

## Conclusion

The round 2 findings are resolved, except that the label rule from M4 covers only part of the same defect. converged: no, with two Majors left. Both are narrow and can be fixed with a sentence or two in D2: the advice for links that meet at one side leads to a figure broken without an error, and a line can still run through a loop's label in three layouts D2 allows. The `straight` question waits for the owner and is not counted.

How it was tried: `lanes.ts` was rerun (same output). The boards below were drawn at widths 440 and 720 with the routes and depths of D2 set on the bands; path data and text positions were read from the SVG. D2 and D3 are not implemented, so refusals are judged from the text.

## Previous round

- M4 (`loop-side` lanes and labels): resolved for loops of one set (only the outermost may carry a label, and the table is corrected). The same defect remains elsewhere: M8.
- M5 (key of a set): resolved. The bottom row or end column is in the key, and the two-row board is an acceptance test.
- M6 (a loop and an ordinary link at one side): resolved as a refusal, for every route and read from the arrowheads. Its advice is wrong for `loop-under`: M7.
- m5 (a box between the ends, circular advice): resolved. A route is recommended only when its own condition holds.
- m6 (definitions): resolved. With column or row numbers from the last of the first box to the first of the next, nested, touching and spanning ends all sort as intended.
- m7 (another group's frame): resolved, accepted in writing.
- n2 (`via`): resolved, D3 now covers it. The existing check already makes a `via` end face the other end, so a same-side `via` link between boxes that do not contain each other always runs through the other box; nothing valid is lost.

## Findings

### M7 (Major): for `loop-under`, the advice "put the ordinary link on another side" leads to a line through its own box, with `ok`

- Evidence (ran, 440 and 720): the ADR's own acceptance board, `areas: ['a b c','d . .']`, `gap: 40`, `rowGap: 60`, `loop-under` c→a and the ordinary link a→d. I drew a→d with all 16 pairs of sides, `straight` and `elbow`. Only `bottom` → `top`, the pair that is refused, stays off its own boxes. The other 15 pairs run through or along a or d.
  - Example at 440: `fromSide: 'right'`, `toSide: 'top'`, `elbow` gives `98,48 → 98,136` inside a. No error; at most a warning.
  - D3 refuses the 4 same-side pairs; the other 11 pass, in both routes.
- For `loop-side` c→a with the ordinary link a→h (`areas: ['a h','b .','c .']`), moving the start of a→h to any other side of a also runs through or along a. The ADR's second piece of advice, the opposite side for the loop, is the one that works there.
- Why it matters: the message is for a writer, often a model, that does what it says. It would trade a refusal for a broken figure that passes.
- Fix: do not recommend another side for the ordinary link. Recommend the opposite side for `loop-side`; and for `loop-under`, making the ordinary link a `loop-side` when D2's placement condition holds (a→d meets it), or else rearranging the boxes or dropping one link.

### M8 (Major): a line still runs through a loop's label in layouts D2 allows, with `ok` and no warning

- Evidence (ran). No check compares a link's line with a link's label.
  - Its own legs: `areas: ['a b c']`, `gap: 40`, width 440, `loop-under` a→b with 「前に覚えた区分をそのまま使う」 (14 characters, about 196px, centred on x=146, so about 48 to 244). The legs are at x=72 and x=220, so both go through the text. No error, no warning. At 720 the label fits.
  - The same with `loop-under` b→c as the inner of two: its own legs at x=220 and x=368 go through the label (about 196 to 392). D2 says `loop-under` labels have no limit.
  - Another set: `areas: ['b b .','a . .','c . .','d d .']`, `cols: [4,1,2]`, `gap: 16`, `loop-side` b→d, and a→c with 「前に覚えた区分」. The end columns differ, so each loop is alone in its set and the label is allowed. At 440 the label spans about 272 to 370 and the outer leg is at x=332. No error, no warning.
- U1's acceptance test "no line runs through a label" cannot hold with the rule as written, and whether to refuse, warn or move the label is a choice of behaviour.
- Fix: in D2, make it an error when the line of any loop (its own legs included) crosses the label of a loop on the same board, at `links[i].label`, with the advice to shorten or drop the label. This check on the drawn figure can stand beside the "outermost only" rule.

### n3 (nit): D3 and the `via` tests

- `test/spec-board.test.ts` expects exactly one issue for a same-side link whose `via` end does not face the other (two cases). With D3 covering `via`, say that the existing `via` message comes first and D3 adds nothing to it.

## Not checked

The claims that rest on the 13 unpublished figures; PPTX, HTML output, `canvas`; the bundle size of the new checks. The three test shards of CI were still running when I looked; golden and ooxml-xsd had passed.

## Verdict

converged: no (Blocker 0 / Major 2 / Minor 0 / nit 1)
