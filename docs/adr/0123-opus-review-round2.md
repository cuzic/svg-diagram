# ADR 0123 review (Opus, round 2)

Target: docs/adr/0123-state-diagram-outer-route.md (round-2 draft, base 862878dc)

## Round-1 findings
- M1 (side re-selection and `laneHeads`): resolved. D2 fixes the side per arrow (`sideOf`), skips `near`/`low` and `laneHeads` in bands that have a `route`, and owner decision 3 covers it.
- M2 (leg through the loop label): partly. The port rule is right, but with real state sizes it almost never applies, and the side-exit fallback it hands over to crosses the same label (new M2).
- M3 (port order at head ends): resolved. I re-derived the tail face, the head face and a mixed face, and none of them crosses.
- M4 (forward geometry and fallback): partly. The points, `reversed` and the turn gaps are now defined. The new "both ends blocked → draw inline" rule is undefined against the layout (new M3), and the bend count for one blocked end is wrong (n1).
- m1 (dummies as blockers): resolved.
- m2 (circle and pill ends): resolved.
- m3 (`vertexDrops`): resolved. A leftover about shared vertices is in n3.
- m4 (`FlowEdge` inherits `route`): resolved.
- m5 (graph-layout API): partly. The loop room of D3.6 needs a per-side extra gap that is not in the API list, and the face/fallback decision is not shared with `corridorLoad` (m4).
- m6 (hint severity and the trial): resolved.
- m7 (label fallback ignores top and bottom): partly. The least-bad fallback (`crowd`) and `statesProblems` still ignore top and bottom, and `free` ignores all four sides (m1).
- m8 (test-plan gaps): partly. The corpus snapshot depends on fonts, and the dir `down` + loop + return-lane case is missing (m5).
- n1–n4: resolved.

## Conclusion
The round-1 edits are real changes, not rewording. The per-arrow side rule, the head-face port order, the forward chain's points and turn gaps, the dummy blockers, the diamond and circle rules, the `FlowEdge` type and the hint's fixed `dir` all hold up against the code. The geometry still fails, though, once you plug in the sizes the layout produces. A default state is 88×36 (measured on the repro).

In `dir: 'down'` the outer face is the 36px side. D3.5's "no port within `portStep` of the face's ends" therefore leaves room for one port per face. The repro's C, which has C→B and C→A on its right face, must send one of them to the side-exit fallback. The ADR does not say which one goes, and one of the two choices crosses (M1).

D3.6's port distance rules out the top face of almost any state with a labelled loop (a 9-character loop label needs 83px from the centre on a 44px half-face). The fallback then turns in the gap beside the state, and its vertical rises through the loop label, which overhangs the state by 25px while the turn is only 18px out (M2). That is the M2 defect of round 1 again, by another path.

The new "both ends blocked → ignore `route`, draw inline" rule needs dummies that only a second layout can add. It is also broader than its own reason, and it is missing from the owner decisions (M3).

There are smaller gaps in the label fallback, the label thickness, the shared fallback decision, the corpus test and the port coordinates. converged: no.

## Findings

### M1 (Major): which ends fall back when a face is full is undefined, and the face rule is stricter than the side ports (`dir: 'down'` gets one port per face)
- Evidence: D3.5 sends an end to the D3.2 side shape when its port would land within `portStep` (14) of the face's ends. In `dir: 'down'` the outer face is the state's height. A default state is 88×36 (probe on the repro: `nodes 403,20,88,36 | …`), so the usable half-face is 18 − 14 = 4px and only a centred port fits. The existing side ports compress instead: `step = min(portStep, (h-12)/total)`, keeping 6px from the ends (`layered-route.ts:400-407`), which allows ±7 on 36px.
  - In the repro with `dir: 'down'`, C's right face holds C→B (inner) and C→A (outer), so one of them must fall back. D3.5 and D3.2 do not say which.
  - Say C→B keeps the face and C→A falls back. C→A leaves C's top face, turns in the B|C gap and runs right to the outer lane. On its way it crosses the inner lane's vertical, which runs from C's centre up to B. That is a crossing in the headline test ("同じ図を dir: 'down'").
  - The opposite choice is clean.
  - The same applies when several fallback ends turn in one gap. The existing `outerTurns` orders them by edge index (`kt` and `kh` in `turnOuter`, `layered-route.ts:472-478`), not by lane tier. When the inner lane's turn is nearer the state than the outer lane's turn, they cross.
- Fix:
  - Use the side-port compression for outer faces: `step = min(portStep, (len-12)/(n-1))`, 6px from the ends.
  - When ends must still fall back, state that the innermost lanes of the face fall back first.
  - Order fallback turns in one gap by tier: the outer lane turns nearer the state's face, so the inner lane's horizontal never passes the outer lane's vertical.
  - Tests: the repro in `dir: 'down'` with crossings 0 asserted, and a face with more ends than fit, crossings 0.

### M2 (Major): the side-exit fallback of a loop state runs through the loop label
- Evidence: D3.6 puts outer-face ports at least `max(LOOP_W, loopLabelW/2) + portStep` from the centre. A face of width 88 has a usable half of 30 (D3.5 rule) or 38 (side-port rule).
  - A 2-character loop label (`保留`, labelW 40) needs 34. A 6-character one needs about 59. `取り置き期間を延長` (labelW 138, measured) needs 83.
  - So the fallback is the normal case for a labelled loop in `dir: 'right'`, and always the case in `dir: 'down'` (half-face 18 < 26 even without a label).
  - The fallback turns in the gap beside the state. Forward tail: the gap after it, counted from the left as the existing head turns are, at x = layerRight + STUB (`within`, `layered-route.ts:470`). Forward head: the gap before it.
  - In the probe (`dir: 'right'`, B = 426..514, loop label 401..539, y 26..48), the turn is at x ≈ 532. That is inside the label's x range, and the vertical rises past y 26..48 to the top lane, which D3.6 puts beyond the loop label.
  - Example: A→B→C→D with `B→D route: 'outer'` and a loop on B labelled with 9 characters. `statesProblems` reports "label sits on the arrow" and `check` stops.
  - The test plan's loop tests ("B に入る外側の矢印がループから portStep 以上離れる", "6 字以上 … 問題 0") would land on this fallback, not on the face port they mean to test.
- Fix: in D3.2, keep a fallback turn beside a state with a loop at least `(loopLabelW − stateW)/2 + portStep` out from the state's side. Alternatively, treat the loop and its label as an obstacle for every vertical in the gaps next to it. Say plainly that a state with a labelled loop normally takes the side shape, and give the loop tests a state wide enough to also exercise the face port. Add the B→D case above to the tests.

### M3 (Major): "both ends blocked → draw inline" is circular with the layout, broader than its reason, and not an owner decision
- Evidence:
  - Whether an end is blocked (a state or dummy between it and the lane) is known only after ordering and coordinates, from a layout in which the edge has no dummies. Drawing it inline needs dummies (`graph-layout.ts:462-479`), which means another layout. That layout reorders the layer and changes which ends of the other `route` edges are blocked. D3.2 defines neither the extra pass nor when it stops.
  - The stated reason ("隣の層どうしで両端が曲がると、1 つの層の間で 2 回曲がって戻る") holds only when the two turn gaps coincide, that is a forward edge between adjacent layers. An edge spanning two or more layers with both ends blocked has the working 4-bend shape that returns use today.
  - Per D3.3, `returns: 'outer'` returns in a `route` band would be pulled inline too, a change nobody asked for.
  - Ignoring an explicit `route` is reported only as info, which plain `check` does not show.
- Fix: apply the inline fallback only when the tail turn gap equals the head turn gap. Otherwise use the 4-bend shape. Specify one extra layout with those edges in `keep`, with no further iteration: whatever that layout gives is final, and ends that become blocked in it take the side shape. Make the policy and its severity (info or warn) an owner decision. Test a both-blocked edge spanning 2 layers (keeps the outer route, 4 bends).

### m1 (Minor): the D3.7 label fallback still lets out-of-band labels through (m7 partly)
- Evidence: D3.7 only marks top and bottom out-of-band candidates as "not free".
  - When no candidate is free, `addLabel` takes the least `crowd`, which penalises only left and right overflow (`states.ts:197`). A top or bottom overflow costs 0 there and can still win.
  - `statesProblems` checks only `outsideX` (`verify-base.ts:81`), so `check` passes and only `build` stops on `svg-lint`. That is the D6 bug, against D3.7's own sentence "check / build が…止まる".
  - In `dir: 'down'` the lanes and their labels are left and right, and `free` does not check the band bounds at all (`states.ts:172`). An out-of-band spot counts as free and is taken before the in-band fallbacks.
- Fix: for outer arrows' labels, treat any candidate outside the band on any of the four sides as not free, and give it the largest penalty in `crowd`. Alternatively, add top and bottom to `statesProblems` for bands that have a `route`. Test a `dir: 'down'` outer label that does not fit on its run.

### m2 (Minor): D3.4 measures label thickness by `chipH` and ignores approval chips
- Evidence: transitions can carry `approval`, which is a taller and wider chip (`chipOf`/`approvalSize`, `states.ts:72-75`). D3.4 spaces the tiers by `chipH` (`dir: 'right'`) or the label width + 6 (`down`), so an approval chip on an inner lane overlaps the next lane.
- Fix: use `chipOf(t) ?? labelW/chipH` for the thickness and test one approval on an outer arrow.

### m3 (Minor): D3.4 says the interleaved crossing is "D5 の知らせの対象", but D5 can never address it
- Evidence: D5's candidates exclude arrows that already have a `route`. An interleaved pair of `route: 'outer'` lanes leaves no candidate, so the trial is meaningless.
- Fix: drop that clause, and in D5 skip the trial when the candidate set is empty.

### m4 (Minor): the decision "face end or side end" must be one function, shared with `crowdOf` and `corridorLoad`, and its inputs must reach graph-layout
- Evidence: D3.2 says face ends do not count in `crowdOf` or `corridorLoad`. But `corridorLoad(lay)` (`layered-route.ts:1081`, used by `regap`) sees only `LayeredLayout`. It cannot apply the face-full rule or the D3.6 loop rule, which need `portStep`, loop label widths and port counts. It would then undercount the fallback turns, and the gap would not be widened for them. D3.6's loop room (`stubOf + LOOP + label + 6` on one side) is also not among the D3.1 options (`pick`/`keep`/`sideOf`/`stepAfter`), and graph-layout knows nothing about loops.
- Fix: name one function `faceEnds(lay, loops, portStep)` that the router, `crowdOf` and `corridorLoad` all call. Add an option such as `outer.extraGap?: {low?: number; high?: number}` for the loop room.

### m5 (Minor): test-plan gaps
- The 50-figure corpus compares layout JSON written on `main`. Positions depend on text measurement, and AGENTS.md says the font-dependent golden must be made in Docker. Generate the corpus with a fixed `measure` (the diagram accepts one, see `checkDiagram` → `measureAll(requests, d.measure)`), or the snapshot will differ between machines.
- Missing: `dir: 'down'` with a self-loop on a state that has return lanes on the right. This is the side where D3.6 changes things and where the README documents today's overlap.
- Missing: the repro in `dir: 'down'` with crossings 0 asserted (M1), a face with more ends than fit (M1), a forward fallback beside a loop with a long label (M2), and a both-blocked edge spanning 2 layers (M3).
- Missing: an out-of-band label fallback in `dir: 'down'` (m1), and an approval chip on an outer arrow (m2).

### m6 (Minor): D3.5 gives an order, not coordinates
- Evidence: the ADR does not say where the first port of a group sits (the centre, or half a step off it), how the left group and the right group share the centre, or whether a lone arrow stays centred (the side ports keep a lone port centred, `layered-route.ts:403`). These choices decide whether a leg is straight and whether the left and right groups collide at the centre.
- Fix: give the formula. For example, the left group at `centre − (k + ½)·step`, the right group at `centre + (k + ½)·step`, and a lone arrow on a face at the centre.

### n1 (nit): D3.2 "片方だけ出せないとき … 折れ 4": one side end plus one face end has 3 bends (side → gap vertical → lane → face).
### n2 (nit): the spec gets `route: 'inline' | 'outer'`, but the spec has no `returns`, so `'inline'` does nothing there. Say so in the schema description, or offer only `'outer'` in the spec.
### n3 (nit): diamonds. Outer arrows are excluded from `vertexDrops`, but an inline drop can still take the vertex that D3.5 gives to the single outer arrow. `cornerUsed` (`states.ts:216-222`) shifts only arrows coming in. Say which arrow keeps the vertex when an outer arrow leaves from it.

## How the ADR was changed
See the "レビューで直したこと(2 巡目)" table in the ADR.
