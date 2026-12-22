# ADR 0123 review (Opus, round 1)

Target: docs/adr/0123-state-diagram-outer-route.md (first draft, base 862878dc)

## Conclusion
Most of the ADR's claims about the code are correct, and I checked them in the code or by running it. `returns: 'outer'` passes only `which: 'all'` (`states.ts:111`). The outer lanes are `stubOf` 18 / `laneStepOf` 14 with `lowShift` (`graph-layout.ts:588-596`). `faceOf` skips heads that have a self-loop and heads with a box between them and the lane (`layered-route.ts:323-341`). `addLabel` penalises only left and right overflow (`states.ts:197`), and so does `statesProblems` (`verify-base.ts:84`). `edge-crossings` counts only `connect()` lines. The spec transition has only from/to/label/line/tone. `flowchart()` passes `e as Transition`. `straighten` skips `outer`. The PPTX connector already handles the degenerate U shape (`MIN_EXT`, `pptx/geom.ts:18`). The repro numbers reproduce exactly (2/1/12, 0/0/14, 0/1/10, 0/0/8), and the `returns: 'outer'` figure fails `build` with `top=12`. The nine examples have 0 crossings and 0 runs at 4px.

The overall design is sound and small: an opt-in per-transition `route`, no dummies, face-to-face lanes, and a hint that is computed only by trial. Four problems need fixing first:
- The ADR ignores the existing near/low side selection and the `laneHeads` retry in `layeredAttempt`, so the D2 side rule and its "lanes never cross" guarantee are not what the current code would produce.
- The D3.6 port offset next to a self-loop puts the lane's leg through the loop's label in `dir: 'right'`.
- The D3.5 port-ordering rule is wrong, or at best ambiguous, at head ends, and no test covers head ends.
- The current outer-lane code is hard-wired to returns, and the ADR does not define the forward edge's geometry, its fallback included.

The owner-decision list also misses the side-selection policy and the `layoutCheck` option for the hint. converged: no.

## Findings

### M1 (Major): D2 ignores the near/low side selection and the `laneHeads` retry of `layeredAttempt`
- Evidence: `layeredAttempt` (`layered-route.ts:1302-1311`) lays out `far`, then `near` and `low` (`selectSides`), and finally a `laneHeads` retry. A `returns: 'outer'` lane can therefore end up on the low side (README:731 documents this). `LayeredOpts.outer.side` is a single value for all outer chains (`graph-layout.ts:591`): `side: 'low'` puts every outer chain on the low side, the forward ones included. The ADR describes only `'far'` as "the current default" and says D2's back side equals it. The selection also runs only when `o.returns` is set (`:1303`). If `route` is passed some other way the selection is skipped silently; if it is passed through `returns`, the `near`/`low` candidates can put the `returns` lanes on the same side as the forward lanes. Then D2's claim "近道と戻りのレーンどうしは交わらない" no longer holds.
- Fix: say what happens when a band has any `route: 'outer'`. Recommended: the side is chosen per chain (forward → low, back → high, as in D2), the `near`/`low` candidates are not tried, and the `laneHeads` retry is replaced by the D3.2 shape. Implement the per-chain side as a function or set in `LayeredOpts.outer`, not a scalar `side`. Make this an owner decision, because it changes where `returns: 'outer'` lanes go in such bands. Add a test in which the `returns` lane would have gone `low` without the `route`.

### M2 (Major): D3.6 puts the lane's leg through the self-loop's label (`dir: 'right'`)
- Evidence: the loop label is centred on the state (`states.ts:235`: x = cx, just above the loop) and is `labelW = text + 12` wide (`states.ts:73`). D3.6 places the outer-face port only `LOOP_W + portStep` = 26px from the centre. Any loop label wider than about 52px (3 Japanese characters at 13-14px) reaches past 26px. The vertical leg from the face to the lane then runs through the chip. That is "label sits on the arrow" in `statesProblems`, and `check` and `build` stop. D3.6 puts the loop and its label inside the lanes, so the leg always crosses that height. In `dir: 'down'` the chip is only `chipH` tall (±11px against legs at ±26), so it is safe there.
- Fix: keep a port at least `max(LOOP_W, loopLabelW/2) + portStep` from the centre. When the face is too narrow for that, use the side-exit fallback of D3.2 for that end, as `faceOf` does today for heads that have a loop. In the self-loop test, assert `checkDiagram` problems = 0 with a loop label of 6 or more characters.

### M3 (Major): the D3.5 port order is wrong, or ambiguous, at head ends
- Evidence: D3.5 says "a lane that runs left goes to the left of the face, and among the same direction the outer lane goes farther from the way it runs". Take a head face with two incoming forward lanes, A→C (outer) and B→C (inner), on top of C. Both travel right. Read literally, the rule puts A→C to the left of B→C. A→C's vertical then crosses B→C's inner lane, which runs from B up to its own port, further right. The order that avoids the crossing is the one stated in terms of the other end: lean toward the side where the other end is, and put the outer lane farther from that side. The repro checks only a tail face (C's bottom), so the test plan would not catch this. The same applies to two lanes that share an end where one leaves and one arrives.
- Fix: restate D3.5 in terms of the direction from the face toward the lane's other end, not the arrow's travel direction. Add tests: a shared head face (A→C and B→C on top of C, crossings 0) and a shared face with one arriving and one leaving lane.

### M4 (Major): the forward outer geometry is not specified, and the current outer code is hard-wired to returns
- Evidence: in the outer chain, `graph-layout.ts:614-616` emits `reversed: true` and the lane points `at2(a, -1)` / `at2(b, +1)`. `routeOnce` picks the side of the end from those points (`:368-370`, `:802-804`), which gives the tail's left side and the head's right side. `turnOuter` turns in the gap `layerOf(from) - 1` / `layerOf(to)` (`:473-478`). `crowdOf` (`:353`) and `corridorLoad` (`:1094`) count turns in gaps `[l1-1, l2]`. Reusing this for a forward edge A(0)→C(2) gives a gap of -1 for the tail and an arrow that leaves A backwards and enters C from the far side. D3.1 says only "make it an outer chain too", and D3.2's fallback ("今の戻りの形") is defined only for returns. In D1, a 1-layer return or an adjacent forward edge with the fallback has both turns in the same gap, which is also undefined.
- Fix: in D3, define the forward chain's points and `reversed` flag, and the fallback: the tail leaves its right side and turns in gap `l1`, the head turns in gap `l2-1` and enters from its left side. Define what happens when both turns fall in one gap. Say that face-to-face ends add nothing to `crowdOf`/`corridorLoad`, so gaps are not widened for turns that do not exist. Add tests for a blocked forward end, an adjacent forward `route`, and a 1-layer return with a blocked end.

### m1 (Minor): the "no box between end and lane" test ignores dummies
- Evidence: the `faceOf` check (`layered-route.ts:338`) looks only at `lay.nodes`. An inline long edge that crosses the end's layer through a dummy placed between the state and the lane is not seen, so the leg crosses it. Nothing reports this: `edge-crossings` does not look at state diagrams, and the D5 hint is only for figures without `route`.
- Fix: also treat dummy slots of the same layer (the inline routes' runs in that layer) as blockers, or accept the crossing explicitly in D3.2 and cover it in a test.

### m2 (Minor): the claim about circles and pills is false
- Evidence: D3.5 says circles keep "the rule that keeps them to the middle". `round` only disables straightening (`layered-route.ts:907,924`). Only diamonds have an outline projection (`ontoDiamond`). A circle's ports at ±14 end on its bounding box, about 5px off the outline for r = 22, and a short pill's ports can land on its curved ends.
- Fix: give circles one central port per face (fall back to the side shape when there are several), or add a circle/pill projection and test it with `arrowDiagram`-sized circles.

### m3 (Minor): diamonds: `vertexDrops` may move outer edges
- Evidence: `states.ts:207-213` collects every non-loop edge from a diamond that has a route, outer edges included, and may move its start to a vertex. In `dir: 'right'` the vertices are the top and bottom, which are exactly the outer faces.
- Fix: exclude outer edges from `drops`, or define how they interact, and add a diamond test.

### m4 (Minor): `FlowEdge` inherits `route` at the type level
- Evidence: `FlowEdge = Omit<Transition, 'approval'> & …` (`types/diagrams.ts:137`). Adding `route` to `Transition` offers it to `flowchart()` users in TypeScript, and then it throws at runtime. The skill says that flowchart arrows are "遷移と同じ" (`references/auto-layout.md:15`).
- Fix: `Omit<Transition, 'approval' | 'route'>`, and update the skill line.

### m5 (Minor): the D1 `'inline'` override and the D3.4 variable lane step need graph-layout API that is not named
- Evidence: the outer predicate exists twice (`graph-layout.ts:415` in fold, `:469`). D3.1 adds only "or selected"; overriding with `'inline'` also needs an exclusion. `outer.step` is one constant (`:594-595`), while D3.4 needs a step per lane that depends on label sizes, which graph-layout does not know.
- Fix: specify `outer: {…, edges?: Set<number>, inline?: Set<number>, stepAfter?: (index) => number}` (or similar), applied in both predicates.

### m6 (Minor): the D5 severity and its trial need tighter rules, and the owner decision is incomplete
- Evidence: `edge-bends` is info and becomes warn only under `diagram({layoutCheck: 'strict'})` (`verify-edge-bends.ts:28`). D5 is warn by default, so existing `check --strict` pipelines and MCP `check_diagram` results change for tangled state diagrams nobody opted into. Owner decision 4 offers only warn or info. The trial also does not say whether it must keep the original `dir`/`fitApplied` (with `dir` omitted, `planFit` could switch direction, so "試した結果" would mix two changes), or what happens when the trial throws or does not fit.
- Fix: add the `layoutCheck: 'strict'` pattern as an option in decision 4, and state the impact on existing `--strict` users. Require the trial to keep the same `dir`; no hint on NoFit or on a throw.

### m7 (Minor): "check / build stop as today" is only half true for the label fallback
- Evidence: the D3.7 fallback hands the label to `addLabel`, which does not look at the top or bottom. `statesProblems` checks only `outsideX`, so `check` passes and only `build` stops, which is the D6 bug again. With interleaved lanes (D3.4), an inner label can also sit on an outer leg, which is a hard error, not the counted crossing D3.4 describes.
- Fix: in D3.7, keep the fallback candidates inside the lane tier (or make D6 a prerequisite for `route`), and say what happens to labels with interleaved lanes.

### m8 (Minor): gaps in the test plan
- Evidence and fix: add
  - a shared head face (M3), a loop label wider than 52px (M2), a blocked forward end, adjacent forward and 1-layer return `route`s (M4);
  - a `returns: 'outer'` band whose return would choose `low`/`near` (M1);
  - diamond, circle and pill ends (m2, m3);
  - `straighten: false` with `route`;
  - existing tests that assert empty findings for tangled state diagrams (D5).

  For "unchanged unless opted in", golden is weak evidence: no example has a crossing, and none has a self-loop together with outer lanes. Add a small randomised corpus whose state-diagram layouts are snapshotted on main and compared.

### n1 (nit): `decision-ladder` does not go through the layered layout (`states.ts:68`); "状態遷移図の配置を通る 9 枚" should say `layoutStatesBand`.
### n2 (nit): D5 `data.edges` as `'a -> c'` is ambiguous when two transitions join the same pair; add the transition index.
### n3 (nit): a `route` on a spec self-loop should be reported by the part's `check` with a path (`transitions[i].route`), not by a builder throw.
### n4 (nit): D3.4's "disjoint lanes do not share a tier" costs height; say it is for simplicity, or allow sharing tiers later.

## How the ADR was changed
See the "レビューで直したこと(1 巡目)" table in the ADR.
