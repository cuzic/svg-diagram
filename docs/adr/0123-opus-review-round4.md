# ADR 0123 review (Opus, round 4)

Target: docs/adr/0123-state-diagram-outer-route.md (round-4 draft, base 862878dc)

## Round-3 findings
- M1 (port formula overflows the face): resolved. D3.5 now uses one row, `centre + (k − (n − 1)/2)·step` with `step = min(portStep, (len − 12)/(n − 1))`. The outermost port is therefore at most `(len − 12)/2` from the centre. This matches `routeOnce`'s side ports (`layered-route.ts:402-407`) and the `laneHeads` face ports (`:332-336`). The 6px test was added.
- M2 (inner label equidistant from two lanes): resolved. `thickness + 3 + 9` gives a 6px margin, and the test was raised to 4px.
- m1 (`statesProblems` top/bottom rule too broad): resolved. The rule is scoped to outer arrows, including the reshaped `returns: 'outer'` returns, and a test was added.
- m2 (stop causes, slot priority): resolved. The message is now generic and lists the causes, decision 9 lists them too, the outer lane keeps the slot, and the two-loops test was added.
- m3 (order of fallback turns in one gap): partly. The tier rule was added, but its port-order clause is written "上から", which is wrong for the bottom/right lanes. Mixed tail/head turns in one gap are not covered (m1 below).
- m4 (U2 mutation test cannot fail): resolved in intent. The figure is described, not named (n3).
- n1–n5: resolved.

## Conclusion
The round-3 edits hold up against the code.

- **Port row (D3.5):** the single-row formula is the side-port formula. With the D3.5 ordering it gives no crossing in each shared-face case I worked through:
  - C bottom face with C→B and C→A;
  - C top face with A→C and B→C;
  - A top face with A→C and A→D;
  - mixed in/out ends on C's top face.
- **Lane spacing (D3.4):** it now separates the labels strictly, by 6px between label centres in both `dir`s.
- **Scoped rules:** the `statesProblems` rule and the adjacent-layer stop are scoped correctly.

What remains is wording and specification gaps an implementer can settle without the owner:
- The new turn-order clause in D3.2 fixes the port order "from the top". Read literally, that crosses for lanes on the bottom (returns in `dir: 'right'`) and has no meaning in `dir: 'down'`.
- D3.5's single-row formula and D3.6's loop clearance give two different rules for the ports of a loop state.
- A few nits on the spacing numbers, terminology and test fixtures.

No finding makes the design wrong or unimplementable as written.

converged: yes

## Findings

### m1 (Minor): D3.2's port order for fallback turns is fixed "from the top", which crosses on the bottom side, and mixed tail/head turns in one gap are not addressed
- Evidence: D3.2 says: "外のレーンへ行く端ほど、出入りする状態の近くで曲がる。横の辺の端の並び(上から)も同じ順". Read as "outer lane first, from the top":
  - **Top lanes: correct.** Take two forward tails leaving S's right side toward top lanes, with the outer one turning at x_o nearer S and the inner one at x_i > x_o. The outer port must be above the inner one, or the inner one's horizontal at y_pi crosses the outer one's vertical.
  - **Bottom lanes (returns, `dir: 'right'`): wrong.** Two return tails leave S's left side and turn down toward L1 (inner) and L2 (outer, lower), with the outer one turning at x_o nearer S. If the outer port is on top, its vertical at x_o runs from y_po down to L2 and crosses the inner one's horizontal at y_pi > y_po. That horizontal runs from S.x out to x_i < x_o. So on the bottom side the outer port must be the *lowest*.
  - **`dir: 'down'`: no meaning.** The side faces are top and bottom there, and their ports are spread along x.
  - **Mixed turns in one gap:** a fallback tail of layer i and a fallback head of layer i+1 can turn in the same gap toward lanes on the same side. Example in `dir: 'right'`: two stacked states in each of layers i and i+1; U→Q is adjacent with a face tail on U and a fallback head on Q; P→(layer ≥ i+2) has a fallback tail on P. Then "nearer the state it leaves" is not one order, because the two ends sit next to different states. Working it through, exactly one crossing is unavoidable in either order: the head lane against the tail vertical, or the head horizontal against the tail vertical. The ADR does not say so. The test plan item "前向きの 2 本の尾が同じ層の間で…交差 0" covers only tails on top lanes.
- Fix:
  - Write the port order side-neutrally: "the end bound for the outer lane takes the port nearest the lane's side (topmost for top lanes, lowest for bottom lanes; leftmost / rightmost in `dir: 'down'`)".
  - State that a tail turn and a head turn in one gap toward the same side cross once, like the interleaved lanes of D3.4, and are not ordered further.
  - Add the bottom-lane twin of the two-tails test: two return tails from one state turning in one gap, `dir: 'right'`, crossings 0.

### m2 (Minor): D3.5's port row and D3.6's loop clearance give different coordinates for a loop state's outer face
- Evidence: D3.5 puts n ends in one row centred on the face ("1 本なら中央"). D3.6 requires every outer end on a loop state's face to be at least `max(LOOP_W, loopLabelW/2) + portStep` from the centre. A lone end at the centre violates D3.6, and a row of two that is ±7px from the centre usually violates it too. Neither section says:
  - where the row goes instead: on the side of each end's group (left group to the left of the loop, right group to the right), or all on one side;
  - what `len` is in the `step` formula then (the face minus the exclusion zone, per side);
  - whether there is one loop-free "spot" or two. D3.5's tie-break speaks of "D3.6 のループを避けた場所" as a single contested place.
- Fix: say that on a loop state's outer face, each D3.5 group forms its own row in the free stretch on its side of the exclusion zone, with D3.5's formula applied to that stretch (`len` = the stretch, centred on its middle). An end whose side has no stretch of at least 12px falls back to D3.2's side form, with the outer lane winning as already written. A test with A→C and B→C both on C's top face, C with a labelled loop and a long name, should give crossings 0 and every port outside the exclusion zone.

### n1 (nit): D3.4's "3px / 9px" holds only for `dir: 'right'`
In `dir: 'down'`, `addLabel` puts a vertical run's chip 6px off the line (`states.ts:183`), and D3.4's thickness is `chip width + 6`. So the gap is `w + 18`: the label is 6px from its own lane and 12px from the next. The 6px margin between the label centres still holds, but the parenthetical should say "(`dir: 'down'` では 6px と 12px)". The canvas test (line 142) still asserts "段の間隔が札の高さ + 6 以上". That is stale: the design gives `chipH + 12`, so assert that.

### n2 (nit): "飛ぶ" counts layers two different ways
D3.2 (line 83) says "層を 2 つ以上飛ぶ矢印…はこの場合に当たらない", meaning span ≥ 2 (as in the background: `returns: 'outer'` takes C→A). D5 says "層を 1 つ以上飛ぶ前向き" for the same set. Pick one word: 跨ぐ for span, 飛ばす for skipped layers.

### n3 (nit): name the U2 "same count" figure
The obvious interleaved pair, A→B→C→D with A→C and B→D, gives 0 crossings inline on main (fixed `measure`, both `dir`s), so the trial never runs. A→B→C→D→E with A→D and B→E gives 1 crossing inline in both `dir`s. With both arrows outer, the top lanes still interleave, so the count stays 1. I probed this with `layoutStatesBand` plus `crossingsOf` (scratch probe2.ts). Name this figure in the plan, so the "does not show" test and the mutation test both exercise it.

### n4 (nit): the line-129 test is vacuous for "B に入る外側の矢印がループから portStep 以上離れる"
In the repro in `dir: 'right'`, the only outer arrow into B is C→B. It enters B's bottom face, and the loop is on top. Put the loop on C, which A→C enters from the top, or drop the clause. Line 133 already covers loop-state ports.

## How the ADR was changed
See the "レビューで直したこと(4 巡目)" table in the ADR.
