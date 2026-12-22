# ADR 0123 review (Opus, round 3)

Target: docs/adr/0123-state-diagram-outer-route.md (round-3 draft, base 862878dc)

## Round-2 findings
- M1 (face full, which ends fall back): partly. The ADR now compresses the ports and never falls back, which is the right call. But the coordinate formula it wrote overflows the face when the ends sit on one side (new M1). The other half of the fix, ordering fallback turns in one gap by lane tier, was not adopted (m3).
- M2 (side-exit vertical through the loop label): resolved. The turn now keeps `(loopLabelW − stateW)/2 + portStep` from the state, and the gap widens when there is not enough room. One dir-`down` nit remains (n3).
- M3 (inline fallback circular with the layout): resolved. The ADR now stops the build for adjacent-layer arrows only, and this is owner decision 9. The stop has more causes than its message and the decision say (m2).
- m1 (label fallback out of band): partly. `free` and `crowd` are fixed for outer labels. The new `statesProblems` top/bottom rule covers every label in a `route` band, and that flags today's inline labels (new m1).
- m2 (approval chip thickness): resolved.
- m3 (D5 vs interleaved crossing): resolved.
- m4 (`faceEnds` shared, `extraGap`): resolved.
- m5 (test-plan gaps, fixed `measure`): resolved.
- m6 (port coordinates): resolved as asked (a formula is given), but the formula is wrong (M1).
- n1: resolved. Line 81 still contradicts the adjacent-layer stop (n2).
- n2: resolved.
- n3: resolved.

## Conclusion
The round-2 edits are real. Compressing the ports instead of falling back, the loop-label clearance for side turns, building the corpus with a fixed `measure`, the `faceEnds`/`extraGap` API, and making the adjacent-layer stop an owner decision all hold up against the code.

Two geometry rules still produce wrong drawings in exactly the cases the ADR uses as examples.

The port formula of D3.5 takes `step` from the total number of ends but places each group on one side of the centre. When all ends of a face belong to one group, the outermost port lands on the box corner (2 ends) or off the face (3 or more). The 2-end case is the repro in `dir: 'down'`, where C's right face carries C→B and C→A, both coming from above (M1).

The tier spacing of D3.4 puts the inner lane's label exactly midway between its own lane and the next lane out (3px from each). That recreates the "label read against the wrong arrow" defect the background measures, and it ties the headline test "各ラベルの中心が自分の矢印にいちばん近い" (M2).

Both are one-formula fixes that need no owner decision. They are Major because the ADR as written specifies the wrong geometry, and its own tests would not catch M1.

The rest is smaller:
- The new `statesProblems` rule is scoped too broadly.
- The adjacent-layer stop fires for loop and circle/diamond ends, which the message and decision 9 do not mention.
- The order of fallback turns within a gap is unspecified.
- One U2 mutation test cannot fail.
- A few wording and staging leftovers remain.

The owner decisions are numbered 1–9, and every one is referenced from the body.

converged: no

## Findings

### M1 (Major): D3.5's port coordinates overflow the face when the ends sit on one side (the repro in `dir: 'down'` lands on C's corner)
- Evidence: D3.5 puts the left group's k-th end at `centre − (k + ½)·step` and the right group's at `centre + (k + ½)·step`, with `step = min(portStep, (len − 12)/n)` where n counts all ends on the face. This `step` comes from the side ports, but the side ports lay all n ends in one row symmetric about the centre: `(offsets[k] − total/2)·step`, with the span `total/2·step ≤ (h − 12)/2` (`layered-route.ts:400-407`). D3.5 keeps that `step` but puts a one-sided group entirely on one half. The outermost port of a group of m is then `(m − ½)·step` from the centre.
  - Repro, `dir: 'down'`: the outer face is C's right side, 36px high. C→B and C→A both have their other end above, so both fall in one group. `step = min(14, 24/2) = 12`. C→A (outer) sits at −6 and C→B at −18, which is C's top corner. That is 0px from the face's end, against D3.5's own 6px margin. The test plan's "再現の例の dir: 'down' で交差 0(C の右の辺に 2 本、詰めた間隔で付く)" still passes, because there is no crossing.
  - 3 ends in one group on a 36px face: `step = 8`, ports at −4, −12, −20. The last one is 2px off the face, so the arrow ends in the air. 4 ends: `step = 6`, the last at −21. The test "1 つの外の辺に 4 本付く図で交差 0" passes too.
  - One-sided groups are the common case. On a return face every outer end of a late state points back to earlier layers, so they are all in one group.
- Fix: say that the face is laid out like a side, as one row. Sort the ends left-group first (inner lane outermost, outer lane nearest the centre), then the right group (outer lane nearest the centre). Place them at `centre + (k − (n − 1)/2)·step` with `step = min(portStep, (len − 12)/(n − 1))`. A lone end stays at the centre. This keeps the D3.5 order, keeps every port at least 6px inside the face, and reuses the side-port code. Tests: assert that every face port lies inside `[edge + 6, edge + len − 6]` for the repro in `dir: 'down'` and for 4 one-sided ends on a 36px face.

### M2 (Major): D3.4's tier spacing puts the inner lane's label equidistant from its own lane and the next lane
- Evidence: D3.7 puts a lane's label on the outer side of its long run, the way `addLabel` places run labels today: centre at `lane ± (lh/2 + 3)` (`states.ts:178`). For `dir: 'right'` with `chipH(14) = 22` (`atoms.ts:30`), the label covers `lane+3 … lane+25` and its centre is at `lane+14`. D3.4 puts the next lane at `max(laneStepOf, 22 + 6) = lane+28`. The label's centre is therefore 14px from its own lane and 14px from the outer lane, with 3px clearance on each side.
  - In the repro (`dir: 'right'`), the label of C→B ("延長申請", x ≈ 523..591) lies within the x range of C→A's lane (A's centre to C's centre). It reads equally well as a label of either arrow.
  - The same tie holds in `dir: 'down'`. The label covers `lane+6 … lane+6+lw` and the next lane is at `lane+lw+12`, so the label is 6px from each.
  - This is the "ラベルの取り違え" measure of the background table, and the headline U1 assertion "各ラベルの中心が自分の矢印にいちばん近い" is a tie, not a pass.
- Fix: make the gap after a labelled lane asymmetric, for example `thickness + 3 + 9` with the label 3px from its own lane and at least 9px from the next one, so the nearest-arrow test holds strictly. Assert it strictly (a label's centre at least 4px nearer its own arrow than any other) in the repro test, in both `dir`s.

### m1 (Minor): the new `statesProblems` top/bottom rule flags ordinary inline labels in a `route` band
- Evidence: D3.7 adds "route のある帯に限って、ラベルが帯の上下の外に出ること" for all labels. Today the label of a horizontal inline arrow on the top row sits above the band. A probe on `main` with the repro chain A→B→C gives a band with y = 20. The label "在庫あり" sits at y = 13 and "来館" at y = 13, or at 6 when C→B is added. D6 says this too ("横の矢印のラベルは帯の上端より上にある").
  - A `route` band without a forward lane gets no extra room at the top. Examples are the repro with only `C→B route: 'outer'`, and the test-plan items "1 層の戻りの route" and "隣の層への前向きの route" in `dir: 'right'` when the lane is at the bottom.
  - In those bands `check` would report the inline labels and fail figures that are fine.
- Fix: limit the new `statesProblems` rule to the labels of outer arrows, which is the same scope as the `free` and `crowd` change in the previous sentence of D3.7. Say whether "外側の矢印" includes `returns: 'outer'` returns that D3.3 reshapes in a `route` band (it should). Test: a band whose only `route` is a 1-layer return, `checkDiagram` problems 0.

### m2 (Minor): the adjacent-layer stop has causes that the message and owner decision 9 do not name
- Evidence: D3.2 stops the build when both ends of an adjacent-layer arrow "cannot use the face". Besides "another state or arrow between it and the lane", an end also falls back in these cases:
  - D3.6: a state with a labelled loop on the lane side. That is almost always the case in `dir: 'right'` for forward arrows, and always in `dir: 'down'` for returns, where the 36px face cannot hold `LOOP_W + portStep` = 26 from the centre.
  - D3.5: the second end on a circle, diamond or pill face, or a diamond vertex already taken by an inline drop.
  - So `C→B route: 'outer'` in `dir: 'down'` between two states that both have a self-loop stops the build. The message then says "both states have another state or arrow between them and the lane", which is false and points the author at the wrong fix.
  - D3.5 also does not say which end keeps the single circle/diamond slot, or the loop-free spots of D3.6, when several compete. This is the round-2 M1 question again, on shaped and loop states.
- Fix: word the error by cause, or generically ("neither end can reach the lane from its outer side here"), and list the loop and shape causes in decision 9. Settle slot priority the way M1 orders a face: the outermost lane keeps the face, and inner lanes fall back first. Test: the two-loops 1-layer return in `dir: 'down'`.

### m3 (Minor): the order of fallback turns within one gap is still unspecified (rest of round-2 M1)
- Evidence: `turnOuter` numbers outer turns in a gap by edge index (`kt`/`kh`, `layered-route.ts:472-478`). Consider two fallback ends that turn in the same gap toward lanes on the same side, for example two forward tails leaving right toward top lanes.
  - If the inner lane's vertical is farther from the state than the outer lane's, the inner lane's horizontal crosses the outer lane's vertical.
  - D3.2 now adds forward fallbacks, and D3.6 makes them the norm for loop states, so this case becomes more common.
- Fix: in D3.2, order turns in a gap by tier, with the outer lane's turn nearer the state whose side it leaves. Also order the side ports to match, so the horizontals do not cross. Test: two forward `route` arrows whose tails both fall back into one gap, crossings 0.

### m4 (Minor): the U2 mutation test cannot fail on the figure the plan names
- Evidence: the plan says to mutate "厳密に減る" into "増えない", and the "not improved" figure would then show the hint. But that figure is "前向きで隣の層の矢印どうしだけが交差する図". Adjacent-layer forward arrows are not candidates (D5: "層を 1 つ以上飛ぶ前向き" or a return), so the candidate set is empty and the trial never runs, with or without the mutation.
- Fix: add a figure where candidates exist and the trial gives the same count (for example an interleaved pair that crosses once both inline and outer). Use it for the "does not show" test and for the mutation.

### n1 (nit): staging. "flowchart() の辺に route を書くと止まる" is listed under U2, but it is D4 (U1), and the `FlowEdge` type change ships in U1. Move it to U1.
### n2 (nit): D3.2 line 81 says "両端とも出せないときは、今の戻りと同じ折れ 4 の形", and the next bullet stops the build for adjacent layers. Add "(隣の層の矢印を除く。次の項)". The round-1 table row M4 still describes `states-route-ignored` (info). Mark it as superseded by round-2 M3.
### n3 (nit): D3.6 computes the side-turn clearance from the loop label's width minus the state's width in both `dir`s. In `dir: 'down'` the overhang that matters is along the face axis (label height vs state height, which is usually negative), so the formula over-widens the gaps there. Use the label's extent along the face.
### n4 (nit): D4 says a self-loop `route` in the spec is reported by the part's `check` and not thrown. But D1 makes `statesBandOf` throw, so the spec part must drop `route` from self-loops before it builds. Say so. The test-plan line "spec はスキーマの誤りの文" applies to bad values only, not to self-loops.
### n5 (nit): owner decision 9 is separated from 8 by a blank line, which turns the list loose in some renderers. Remove the blank line.

## How the ADR was changed
See the "レビューで直したこと(3 巡目)" table in the ADR.
