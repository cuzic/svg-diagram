# PR #559 review (Opus, round 1)

Target: perf/route-stage-memo @ b85dcb72cc8a95515c642e353022971643fedeca (merge base `2e40c8cf`; `main` is now `56951364`, after PR #558). Spec: Issue #557. Design: ADR 0070 D4, ADR 0016 D12/D13.

## Conclusion

Converged. There are no Blockers and no Majors.

- I checked by reading that the stage and cluster keys hold every value that `placeTracks` reads. A process-wide checker that recomputes every lookup found no key that gave two different results.
- Output is byte-identical to the merge base on 826 differential cases and on all 9 `found39` inputs. Each `found39` input was also drawn three times, interleaved with the other inputs in one process, with identical output each time.
- The memo lives only for one `layoutWith` call and is never module-level.
- The PR's speed-up reproduces.

The branch conflicts with `main` in `lib/layout-core.ts`, so it must be merged before it can land (m1). I resolved that conflict in a trial merge, which I did not commit. The trial merge passes the build typecheck, the targeted tests, `bundle-size` and `check-package-bundles`, and its output matches `main`.

## Previous round

None. This is round 1.

## Method

- **Key audit.** I read `stage`, `placeCluster`, `clustersOf`, `constrainedOrder` and `elbows`, and listed every free variable the stage body and the cluster scoring read. The table below maps each one to the key value that covers it.
- **Key-consistency checker.** `routeMemos.create` was replaced by maps whose `get` always misses, so every stage and cluster is computed fresh. A single table kept across every request in the process checks that each key has one result: for the stage, its full `input` array maps to `raw` and `touched`; for the cluster, its key string maps to the chosen positions.
  - On the PR, over 103 to 253 random cause trees per run (AND, canvas, small canvas with `maxNodeW: 'auto'`, width 700/800, `tree` kinds, some as decks): 0 conflicts, from about 470,000 stage stores and 480,000 cluster stores.
  - Positive control: removing `laneIn(g)` from the stage key gave 2,564 stage conflicts.
- **Differential checks**, in each case comparing hashes of the whole result (the SVG or the PPTX hash, issues and findings):
  - Merge base against the PR, 826 cases: 450 random cause trees, 180 of them on canvases; 148 decks and 148 SVGs of the heavy and AND-heavy benchmark figures; 60 generated trees; 20 trees with back edges. 0 differences, 531 of them drawn.
  - `found39`, all 9 inputs: same hashes for the merge base and the PR, and for `main` and the trial merge.
  - Each heavy input drawn three times in one process, interleaved with other figures: stable.
- **Mutations:** 24, listed below.
- **Timing:** CPU time, the base and the PR run concurrently under the same load.
- **Bundles:** `bundle-size` on the PR, `main` and the trial merge; `check-package-bundles` on the trial merge after `tsc -p tsconfig.build.json`.

### What the stage and the cluster read, and where the key has it

| Read by | Value | In the key |
| --- | --- | --- |
| stage body | each ask's `p`, `q`, `lo`/`hi` (from `p`/`q`), `min`, `max`, `home`, current turn | stage: `p`, `q`, `min`, `max`, `home`, `raw` (`cur` follows from `raw`, `p` and `q`) |
| stage body | `runs`, `laneIn(g)`, `LANE` (used by `near` and `constrainedOrder`) | stage: all three. `g` is read only through `laneIn` (checked: `placeCluster` uses `g` only for `step`) |
| `placeCluster` | the other routes in the cluster's x range ± 1 | stage: every segment within the stage's x range ± 1, a superset with the same bounds, numbered in route order so that `within`'s stretches follow. Cluster: the coordinates of those stretches |
| `placeCluster` | the arrows' own routes, rebuilt by `elbows(o.pts, o.turns)` | stage: their current segments, plus the guard (fresh route, exactly one matching vertical, every candidate x strictly inside the gap). Cluster: all of `o.pts` and every turn the cluster leaves alone |
| `shifts` / `centre` | `was`, `track` (from the order's spans and `LANE`) | cluster: `was` in both modes (the old key dropped it when `strict` was false, a second order dependence that this PR also fixes), the order, `LANE`, `step` |
| replay | which asks were touched, by position | each owner appears once per stage (`mark === stamp` falls back to `body()`) |

The stage key and the cluster key each depend only on the figure's coordinates and the line scale. So sharing one memo across `routeOnce` (fixed and spread), across orders, widths and canvas retries, and across bands in one layout is sound. The checker found no conflict across different figures and layouts in one process.

## Findings

### m1 (Minor): the branch conflicts with `main` in `lib/layout-core.ts`

- Evidence:
  - GitHub reports `mergeable: CONFLICTING`.
  - PR #558 added a `maxHeight` parameter to `layoutWith` and `fitLineScale(data, place, maxHeight)`. It also removed `decorate`, so `layoutBands` now takes `d`.
  - This PR rewrote the same lines to thread `routing` through.
  - The two PRs do not interact in behaviour. The retries that #558 added (`withinLimit`) call the same `place` closure, so they share the one memo, and the keys hold everything that changes between those retries (`lineScale` reaches `LANE`, `STUB` and `min`/`max`).
  - My trial resolution:
    - `layoutWith(data, roles, widthOf, maxHeight?)` creates `routing` and calls `services.fitLineScale?.(data, place, maxHeight) ?? place()`.
    - `layoutBands(services, d, roles, widthOf, wrap, routing, lines)` derives `tones`, `keepWords` and `space` from `d`.
  - Results of the trial merge:
    - `tsc -p tsconfig.build.json` succeeds.
    - 77 of 77 tests pass in `route-memo`, `crt-tracks-u4c`, `cause-height-limit` and `cause-order-search`.
    - All 9 `found39` hashes equal `main`'s.
    - `./browser` is 1,139,736 / 1,140,224 bytes.
    - `check-package-bundles` exits 0, with `./pptx/deck/edge` at 1,870,171 / 1,871,360 bytes for Vite and 1,475,757 bytes for esbuild.
- Fix: merge `main` with the resolution above, or an equivalent one, and let CI rerun.

### m2 (Minor): the PR's tests leave most single fields of the stage key unguarded

- Evidence:
  - The 24 mutations (each run against `route-memo.test.ts` and `crt-tracks-u4c.test.ts`):
    - **Killed (10):**
      - the four that the Issue asks for: dropping the segment number, narrowing the margin by 1px, dropping the cluster's own shape, and keeping the memo across requests;
      - dropping `laneIn(g)` from the stage key;
      - dropping `was` from the cluster key;
      - dropping the other turns from the cluster key;
      - dropping the own waypoints from the cluster key;
      - dropping `step` from the cluster key;
      - not restoring the turns when a candidate is rejected.
    - **Survived (14):**
      - from the stage key: `raw`, `min`/`max`, `home`, `LANE`, `runs`, the own-route mark, the stage name, and the 1px margin of the route-extent filter;
      - the three replay guards: fresh route, exactly one matching vertical, inside the gap;
      - from the cluster key: `strict`, `LANE`, and `min`/`max`.
    - Dropping the other routes from the cluster key also survived; with it, 15 mutations survive.
  - None of these survivors produced a key conflict in my checker over about 250 random trees each, so I found no input where the missing field changes output.
  - I treat them as unproven holes rather than as bugs. I also cannot show that they are equivalent: for example, `min`/`max` depend on the gap's box edges, which the route segments do not always pin down.
  - The 60-tree test already runs a disabled pass, but its stage map is in `'skip'` mode, so it cannot catch a stage key that is too small. Only the cluster map is in `'check'` mode.
- Fix: in the disabled pass of `60 cause trees match a fresh computation with both route memos disabled`, use `'check'` for the stage map as well (`set` already asserts equal results for an equal key). That turns the test into the same consistency check I ran, at no extra cost. Consider one hand-built case, like the cluster-memo tests, in which two gaps with the same segments differ only in `runs` or `min`/`max`.

### n1 (nit): the memo is scoped per `layoutWith`, not per request, and its limit counts entries rather than bytes

- Evidence:
  - The PR's slide deck (`found39` case 0, one cause tree) created 3 memos, one for each `layoutWith` call in the request, so reuse stops at each call.
  - The 4,096-entry limit bounds the number of keys, but cluster keys are JSON strings whose length grows with the nearby routes; they reached up to 17.6 KB here.
  - Measured live size per memo, as a UTF-16 upper estimate: at most 4.8 MB for the stage map and 27.2 MB for the cluster map (case 0). Case 2 flushed the stage map 3 times and the cluster map 5 times.
  - The PR body reports a peak heap of +27 MB against `fcf5396b`.
  - All of this is acceptable, and correct whatever the scope, because a miss only recomputes.
- Fix: none needed. Optionally, note in the `ROUTE_MEMO_LIMIT` comment that the bound is per entry and that cluster entries scale with the figure.

### n2 (nit): the replay guards look conservative on these inputs

- Evidence:
  - Removing each guard alone (fresh route; `matches !== 1` relaxed to `< 1`; the inside-the-gap test) gave 0 conflicts in the checker, over 95 to 207 trees.
  - The PR body attributes 11,365 of its 24,871 stage recomputations to these guards.
  - I agree with keeping them: they make the key's sufficiency something you can argue by reading the code.
- Fix: none. This is only a pointer for the next stage of the work.

## Measurements

CPU time, minimum of the iterations shown, with the base and the PR run concurrently on a loaded machine (load average 7 to 15).

| Input | Merge base `2e40c8cf` | PR `b85dcb72` | Change |
| --- | ---: | ---: | ---: |
| `found39` #2, canvas 1280, 21 nodes / 24 links / AND 15 (5 iterations) | 8,514 ms | 6,827 ms | −20% |
| All 9 `found39` inputs, one pass each, summed | 177.0 s | 133.8 s | −24% |

| Input | `main` `56951364` | Trial merge | Change |
| --- | ---: | ---: | ---: |
| #2 (3 iterations) | 7,986 ms | 7,643 ms | −4% |
| #3, same tree ×4, no canvas | 14,705 ms | 10,109 ms | −31% |
| #4, same tree ×4, canvas | 11,946 ms | 9,462 ms | −21% |
| #7, refused ×4, canvas 3840 | 33,368 ms | 28,482 ms | −15% |

- The PR reports −18% on #2 against `fcf5396b`. I measured −20% against the merge base, which agrees.
- Against `main` with #558 merged, #2 gained less: −4% in a single concurrent run, which is within the noise of this machine.
- Memo traffic on #2: the stage map had 33,075 hits and 13,506 misses; the cluster map had 9,220 hits and 21,054 misses. The 21,054 cluster recomputations match the PR's figure.

## Verdict

converged: yes (Blocker 0 / Major 0 / Minor 2 / nit 2)
