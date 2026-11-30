# PR #523 review (Opus, round 2)

Target: feat/adr0088-u4-auto-elbow @ ea68ae638004a7d19c34dc78ad6b55dada92642a

## Conclusion
The round-1 Major is fixed in behaviour. Bundles without a connect no longer carry `lib/connect-retouch.ts` or the shared connect geometry: I checked this with an esbuild metafile of selective entries, not only the budget numbers. All 7 round-1 mutants, plus 3 new ones, are now killed. The merge with U6 lost nothing.
converged: no. CI is red on this head (`test (1/3)`): the pure-export ratchet fails because the new export `refreshConnectorItems` is not named by any test. The ADR §7 text on the size cost of connect bundles is also wrong, since they grow by about 3.6 KB, not 0.6–0.8 KB (Minor).

## Previous round
- **M1: resolved.**
  - `core.ts:317-323` now reaches the pass through `connectDefinition.internal` (`retouchConnects`, `refreshConnectorItems`), and `package.json` drops `layout-connect.js` from `sideEffects`.
  - I built esbuild metafiles of three selective entries, `svg-diagram/core` with `bands/caption`, with `bands/box` + `bands/group`, and with `bands/box` + `bands/connect`, at main d6886e93 and at the head:
    - caption: +261 B. No `connect-*` input appears.
    - group: +323 B. No `connect-*` input appears.
    - connect: +3,582 B (`connect-retouch` 2,138, `connect-geometry` +2,682, `layout-connect` −1,757).
  - The caption and group growth is the 263 B hook block in `core.ts` (see m2).
- **m1: resolved.** I re-ran the round-1 mutants against `test/connect-auto-elbow.test.ts`, `test/adr0088-u1-messages.test.ts` and `test/connect-via-group.test.ts`. Each of these is killed now:
  - drop the R2 title gate
  - R2 order `start, end`
  - innermost frame in `gapBend`
  - drop the fan/plumb/via R2 exclusion
  - drop `autoNote` from the own-end label message
  - `endsOf` never uses end cells
- **m1, new mutants: killed.** I added three more, and each is killed too:
  - no backdrop filter
  - inventory refresh off
  - frame-gap candidate off
- **m1, selective entry: resolved.** It is now covered by `test/selective-bands.test.ts:1831`.
- **m2: resolved.** `connect-retouch.ts` filters `!r.backdrop`, and the test at `test/connect-auto-elbow.test.ts:327` kills the mutant.
- **m3: resolved.** `verify-connect-geometry.ts:85` gives `loop-under` directly to an eligible line that did not switch, and the ADR U4 §5 records the change from D2. Mutant killed.
- **m4: resolved.** `refreshConnectorItems` rebuilds the connector tail, and the test at `test/connect-auto-elbow.test.ts:72` kills the "refresh off" mutant. But the function trips the export ratchet (M1 below).
- **m5: mostly resolved.**
  - The status line now lists U3, and the numbers are re-measured.
  - The new §7 sentence about connect bundles is wrong (m1 below).
- **n1: resolved.** Documented in ADR U4 §2 and in the `repickAuto` doc comment.
- **n2: resolved.** `autoNote` starts with a space.

## Findings
### M1 (Major): CI fails on the head, because the pure-export ratchet rejects the new `refreshConnectorItems`
- Evidence:
  - `gh pr checks 523`: `test (1/3)` fails at `not ok 795 - every untested pure function is on the ratchet, and nothing on it is tested now` with `+ 'inventory-lines:refreshConnectorItems'`.
  - It reproduces locally with `node --test "test/*.test.ts"` (`test/pure-exports.test.ts:59`).
  - `lib/inventory-lines.ts:66` exports the function, and `lib/core.ts:323` uses it through the hook. No test names it: `test/connect-auto-elbow.test.ts:72` exercises it only indirectly.
  - This is not one of the known local failures, and it blocks the merge (merge-pr needs all CI green).
- Fix: add a direct unit test of `refreshConnectorItems`. It should check that band items keep their order, that stale connector items are dropped, and that the fresh tail matches `connectorInventory(connects)`. Do not add the name to `test/fixtures/untested-exports.json`.

### m1 (Minor): ADR U4 §7 understates what U4 costs a bundle with a connect
- Evidence: `docs/adr/0088-arch-frames-and-compare-cells.md:426` says connect bundles keep only `+576〜768`. I measured with `scripts/check-package-bundles.ts` (instrumented locally to print every row) at main d6886e93 and at the head:

  | Bundle | Main | Head | Growth |
  | --- | --- | --- | --- |
  | `Connect` esbuild | 114,884 | 118,468 | +3,584 |
  | `Connect` Vite | 146,615 | 151,420 | +4,805 |
  | `Spec catalog: board` esbuild | 165,807 | 169,452 | +3,645 |
  | `Spec catalog: steps`, `versus`, `swimlane`, `Composer Versus`, `branch`, `bracket`, `callout`, `Row loop-back` | | | +3.6 / +4.8 KB each |

  - The `+576〜768` is apparently the delta against U4's first, inflated measurement, or against old loose budgets, not against main.
  - The units table at line 215 still says `+0.6〜1 KB`, while `./browser` is +3,579 B against main's measurement (1,117,951 → 1,121,530).
- Judgement: the ./browser growth is justified. A metafile diff shows it is the feature itself:
  - `connect-retouch` 2,138 B
  - about 925 B net in the shared geometry (`elbowPoints` split, `connectSegmentHits`, the m3 advice text)
  - 263 B for the hook in `core.ts`
  - 132 B for `written` in `dsl/defaults.ts`
  - 125 B for the inventory refresh

  I found no dead or duplicated module in `./browser`. The only trimmable part is small: `relabelled`'s straight-label formula and the twice-written candidate list in `connect-retouch.ts`, about 0.2 KB at most.
- Fix: in §7, state connect bundles as about +3.6 KB esbuild / +4.8 KB Vite against main, and say why the estimate of 0.6–1 KB was missed (the retouch module is about 2.1 KB on its own).

### m2 (Minor): every `svg-diagram/core` bundle still pays 263 B for the hook, though ADR §1 says "connect の帯がない図は…bundle にも…増分が入らない"
- Evidence:
  - 361 of the 440 measured rows grow 100–400 B against main, for example Selective HTML caption at 55,692 → 55,955.
  - The metafile puts all of it on `lib/core.ts` (+263 B). Two `internal` lookups, the identity loop and the inventory rebuild stay on the shared path.
  - This is small and close to the ADR's own D2b pattern, but the ADR text says zero.
- Fix: fold the identity check and the inventory refresh into one connect hook (for example `retouch(placed, rects)` that returns `{connects, inventory}`), so `core.ts` keeps one optional call. Or correct the ADR text to "+~0.26 KB per core bundle".

### n1 (nit): two budgets are one 64-byte step looser than ceil64 of their recorded measurement
- Evidence:
  - `scripts/check-package-bundles.ts:261` (Comic base) records 90,159 but sets 90,208. ceil64 is 90,176.
  - `:277` (Chat base) records 80,180 but sets 80,256. ceil64 is 80,192.
  - All the other changed rows equal ceil64 of the head measurement, or of the max over a shared row (bracket/branch/callout).
- Fix: set the two budgets to 90,176 and 80,192.

## Checked and fine
- **Merge ea68ae63 (with main d6886e93, U6):**
  - The ADR keeps both the `## 実装との差（U6）` section (line 403) and the U4 section (line 416). The status line carries U1–U3.
  - The U6 changes to `scripts/check-package-bundles.ts` survive. The `Selected table spec` comment is kept, and its assert is raised to 121,152 (ceil64 of 121,101).
  - The legend, `Selected Edge PPTX deck`, `Prepared table spec with description` and `./render` rows are re-measured.
  - `bundle-budget.json` is 1,121,536, which is ceil64 of the measured 1,121,530 (`node scripts/bundle-size.ts` passes).
- **Per-part budgets:** the full `check-package-bundles.ts` run exits 0 at the head, and no row is over its limit.
- **D2 acceptance for U4:**
  - A written `route: 'straight'` stays an error with the U1 text, in both the DSL and the selective entry.
  - `connectDefaults` straight counts as written.
  - `branch`, `via`, vertical lines, `bracket` and `callout` are excluded, both by the eligibility test (`connect-retouch.ts:22-23`) and by tests.
  - When no candidate clears, the line stays straight with `loop-under` advice (m3).
  - A written `bend: 'auto'` that is clear keeps its path, and R2 re-picks only one that crosses a title.
  - JSON board specs go through `connect()`, so a written route there is tracked too (`spec-parts/board-definition.ts:313`).
  - Every render path (legacy-core, spec-selective, html-selective) goes through `core.ts` `prepareBands`, so check and draw see the same retouched geometry.
- **Golden:** the CI `golden (examples/out)` job passes. `node check-diagram.ts --strict examples/*.ts` gives all ✓ (exit 0).
- **Tests:** `node --test "test/*.test.ts"`: 4,454 tests, 9 fail. Eight of them are the known local ones (Chromium atoms ×2, emoji ×2, Japanese system font, layout-budget, lint examples, tspan lint). The ninth is M1.
- **Privacy:** the new tests use the ADR's placeholder wording only.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 2 / nit 1)
