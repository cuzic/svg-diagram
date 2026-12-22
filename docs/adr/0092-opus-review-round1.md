# PR #547 review (Opus, round 1)

Target: docs/adr-sketch @ 9b6f7b1cc08ddd502fe17986cc579a51554a68e0

## Conclusion

The direction holds: no `sketch`, two more routes for `board`, no relative placement. The spike reruns with the results the ADR reports. converged: no. D2 and D3, taken as written, still give `ok: true` for boards whose arrow runs through or along its own boxes, and D2 does not say what several loops on one board do. These three points change behaviour, so an implementer cannot settle them alone.

How it was tried: an uncommitted trial of D2 in `lib/spec-parts/board-definition.ts` (the two routes in the enum, the default sides of D2), about 55 boards through `renderSpecEdge` at widths 440 and 720, and the SVGs read by eye and by path data. D3 was not implemented: its stated condition was applied by hand to the paths.

## Previous round

None.

## Checked

- `spikes/sketch/board.ts` and `sketch.ts` were rerun; the output matches the two spike tables.
- `connect()` has the two routes and the board's links do not (`lib/types/core.ts:65`, the `LINK` schema). `loop-side` without room gives DSL advice (`lib/verify-connect-geometry.ts`, `checkLoopSide`). `via` is refused for both (`viaEnds`).
- ADR 0069 rejected alternative 10 (node x / y) says what the ADR cites.
- Bundle: the base is 1,338,403 bytes, exactly as stated. The trial gives 1,338,551 (+148; it includes default sides but no description text), so +97 for enum and description is plausible.
- CI is green. No file overlap found with the other open PRs in the spec, board or connect code.
- **Not checked**: every claim that rests on the 13 unpublished hand-drawn figures (the counts in the table, "12 of 13", D1's "1 figure", D4's "none"). PPTX, HTML output and `canvas` were not tried either.

## Findings

### M1 (Major): D2 accepts a loop between nodes that sit the wrong way for it, and the line runs through the target box with `ok: true`

- Evidence (ran, 440 and 720):
  - `areas: ['a','b']`, `rowGap: 32`, link `{from:'a', to:'b', route:'loop-under'}`. D2 fills in `bottom` / `bottom`. At 440 the path is `M220,76 L220,196 L220,164`: straight down through b, out below it and back. `ok`, with no warning about the line. The same happens for two boxes stacked in a group.
  - `areas: ['a b .']`, `cols: [3,3,1]`, `gap: 40`, link `{from:'a', to:'b', route:'loop-side'}`. The path is `M156,48 L364,48 L332,48`, across b's title. `ok`; only the advisory "is crossed by path".
  - The cause is that `checkConnects` excuses a path over its own ends (`isOwnConnectEnd`). D2 checks only which sides are written, and its defaults make both inputs valid without any side.
- Fix: decide in D2 that a loop whose path enters one of its own end boxes is refused at `links[i].route`, naming the route that fits (`loop-side` for one above the other, `loop-under` for side by side), and add both boards to U1's acceptance tests.

### M2 (Major): D2 does not decide what several loops on one board do, while it forbids the only remedy (`dip`)

- Evidence (ran): every loop gets the default `dip` of 32, so loops share one line.
  - `areas: ['a .','b .','c .','d .']`, `loop-side` a→c and c→b: the two arrows share the line x=284, so it reads as one branching arrow. `ok`, with no `edge-crossings` warning, because a shared end excuses the overlap for `loop-side` (`edgeStats`).
  - The same board with a→d and b→c: one line with four stubs, so who goes to whom is lost. `ok` with the generic `edge-crossings` warning.
  - `areas: ['a b c d']`, `loop-under` a→d and b→d (720): `ok`, and the warning advises 「外側の戻りに dip を書く（例: dip: 56）」, a field D2 refuses.
  - Nested loops that both carry a label (a→d and b→c, either route): an error, "text over text", with no way to separate them from JSON.
- The ADR lists "several `loop-*` on one board" as unverified but makes no decision. `steps` already solves it: `lib/loop-back-connectors.ts` puts nested loops in lanes (`DIP + lane * LANE`).
- Fix: choose one in D2: lanes assigned automatically as `loopBack` does (with the rule for partly overlapping spans), a `dip` field, or an error for loops that share a run; and put the advice in spec terms.

### M3 (Major): D3's condition misses the same mistake when the boxes differ in width, and when the route is `straight`

- Evidence (ran on the unpatched routes, 440 and 720):
  - `areas: ['a a','b .']`, `rowGap: 40`, link a→b, `elbow`, `right` / `right`. The path at 440 is `M420,48 L316,48 L316,144 L212,144`: it starts at a's right edge, runs back inside a, and leaves through a's bottom edge. `ok`. The path crosses the edge and lies on none, so "only when the path overlaps the edge of an end box" does not catch it. In the other direction (b→a) the arrow enters a from below and reaches the right edge from inside.
  - `areas: ['a .','b .']`, `right` / `right`, `route: 'straight'` (the default): the path is `M212,144 L212,48`, the same as the `elbow` case D3 is about. `ok`. A writer who gets D3's error and drops `route` is back to the bad figure, now passing. `bottom` / `bottom` in a row does the same.
- Owner decision 3 makes same-side `elbow` an error; the narrowing in D3's second bullet leaves part of it passing, and the ADR does not address the consequence for `straight`.
- Fix: state D3's condition as "the path runs along an edge of, or through the inside of, one of its own end boxes", for `straight` and `elbow` with the same side on both ends. One condition can serve M1 too. If `straight` goes beyond the owner's decision, ask.

### m1 (Minor): the advice for a loop without room covers only the canvas edge

- Evidence (ran): `areas: ['a b c','d e f']`, `loop-under` a→c with `rowGap` 16 or 32 is an error against d, e and f, and `pathHint` returns an empty string for loops; `rowGap: 36` passes. `areas: ['a x','b y','c z']`, `loop-side` c→a with the default gap is the same; `gap: 36` passes. The refusal is safe, but the message names no fix (AGENTS.md asks for one). The vertical counterpart of D2's advice, an empty row of `.`, is refused by `areas`. The label variant of `checkLoopSide` also speaks DSL terms.
- Fix: in D2, list the advice for the three cases: empty column at the canvas edge, larger `gap` beside a column, larger `rowGap` under a row.

### m2 (Minor): the count D3 depends on will be empty, and it has no threshold

- Evidence (read): no file in `examples/` contains a `board` part; they are DSL sources. The board's own catalog example has no same-side link. Counting "`examples/` and the catalog" for a board-only rule therefore gives 0 whatever the effect on users' specs is. Owner decision 3 ("if many, start with a warning") has no number either. The ADR also does not say how a board-only rule is kept off `connect()`, whose checks are shared.
- Fix: say what is counted (for example the board specs in the tests and docs, plus same-side `connect()` in `examples/` as a proxy), what "many" is, and that DSL figures do not change, or that they do.

### m3 (Minor): `loop-under` in an upper row adds blank space at the bottom of the figure

- Evidence (ran): `areas: ['a b c','d e f']`, `rowGap: 40`, `loop-under` a→c: the figure is 232px high instead of 192, with the extra 40px empty under the last row. `layoutConnect` reserves `dip` plus 8 (24 with a label) below the whole stack, once per loop (read), since a board emits its links after `areas()`.
- Fix: say in D2 whether this is accepted, or that the room is reserved only when the loop reaches below the board.

### m4 (Minor): a loop between boxes in a group leaves the group's frame, and a caption in its way is only a warning

- Evidence (ran): a stack a, b, c in a framed group with `loop-side` c→a: the line crosses the frame twice and runs 16px outside it, with no message. `loop-under` in a group with its own `areas` does the same at the bottom. `areas: ['a b c','t t t']` with a caption t: the loop is drawn over the caption's text, `ok` with an advisory. The ADR lists groups as unverified, without a decision.
- Fix: say in D2 that leaving the frame is accepted (and that an empty column in the group's own `areas` keeps the line inside), or refuse it.

### n1 (nit): D3's advice must say to change the sides too

- A `top` / `top` link in a row is told to use `loop-under`, which D2 then refuses because the sides are not `bottom`. The message should say to drop `fromSide` / `toSide`.

## Verdict

converged: no (Blocker 0 / Major 3 / Minor 4 / nit 1)
