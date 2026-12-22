# ADR 0125 review (Opus, round 2)

Target: docs/adr-route-strip @ 41d8d90a (`docs/adr/0125-route-strip.md`, base `origin/main` 0437a7aa)

## Method

I read `AGENTS.md`, the revised ADR, its section "レビューで直したこと(1 巡目)", the round-1 review, and the original request (item 1 and the shared wishes only). I did not open the request's attachment folder. Then I checked the new claims against the code at this commit:

- Hooks and env: `lib/band-def.ts` (`PublicEnv`, `PublicLayout`, `BandHooks.verify`, `walkDefinedBands`, `definedNestedBandsOf`)
- How core calls the hooks: `lib/core.ts` (width, `padX`, `geometryScale`, `diagramChecks`, `layoutFindings`, `canvasFindings`)
- Canvas height: `lib/layout-core.ts`, `lib/canvas-findings.ts`, `lib/verify-core.ts` (`checkBounds`)
- Sizes: `lib/tokens.ts` (`ROLES`, `SLIDE_CANVAS`, `canvasFontScale`, `geometryScaleOf`), `lineH` in `lib/layout-swimlane-auto.ts`
- Other bands: `lib/bands/states.ts`, `lib/bands/forest.ts`, `lib/forest-rules.ts`, `lib/rules.ts`, `lib/rule-ids.ts`, and the `title` hooks in `lib/bands/*.ts`
- Description: `lib/diagram-description.ts`
- PPTX: `lib/pptx/svg-shapes.ts` (`KNOWN`, `DRAWN`, glue), `lib/pptx/prims.ts` (`dashOfSvg`), `lib/pptx/bands.ts`
- Spec: `lib/spec.ts` (`assemble`), `lib/spec-kit.ts`, `lib/spec-parts/{timeline,r3,r3-common}.ts`, `lib/spec-cli-parts.ts`, `lib/schema-files.ts`
- Tests: `test/spec.test.ts` (`IN_NO_SPEC_YET`), `test/band-type-literals.test.ts`
- Past band additions: `git show --stat` of 27429b2f, cf6f663b, be2165d7 and e189fbf2, and the `lint-svg.ts` diff in e189fbf2

I ran nothing and changed nothing except this file.

Privacy check: the ADR and both commit messages name no session, trip, destination or real place. Every example uses the request's fictional or generic names. Two phrases need care (n5), but neither is a Blocker.

## Previous round

| Round 1 | Status | Note |
|---|---|---|
| M1 point-stop rule depends on k; label position; overhangs | Partly resolved | m_i no longer depends on k. The point-stop case is consistent: with s_P ≥ l/2, `max(mid, s_P+g+n/2)` keeps g above and below. Overhangs are counted (D4.3). The travel after a **stay** is still inconsistent with its own formula, and wrapped travel labels are not counted (new M1). |
| M2 k contradictions, zero division, bisection | Mostly resolved | Off a canvas, `k = H*/T_max`. There is no bisection, a strip lasting 0 minutes is an error, and the 480px test now targets the longest strip. On a canvas, the "solved k near 0" case from round 1 (third bullet) is still open, and the fallback now makes it discontinuous (new M2). |
| M3 canvas budget, stacking, double overflow | Mostly resolved | The B formula, the Σ for stacking and "core reports overflow" are now written. Side by side, the fixed parts differ from strip to strip, and the legend's height depends on k (m1). The overflow finding is not where the ADR says it is, nor as severe (m2). |
| M4 axis-break mark reads backwards | Resolved | Bars and dots stay proportional, and the padding is drawn as a thin `border` line. The legend and decision 3 match. This creates one PPTX glue issue (m5). |
| M5 DSL band cannot see `lang` | Resolved | `opts.lang` goes into the band data, and the spec sets it from `_lang`. `PublicEnv` has no `lang` (`lib/band-def.ts:35-50`), as the ADR says. |
| m1 same text in DSL and spec | Resolved | Relative `path` plus `message`. The "same text" claim is limited to the time and order rules. `pattern` is described as editor-only, which matches `lib/schema-files.ts:22` (`spec-validation.ts` never reads `pattern`). |
| m2 time edge cases | Resolved | Hint for times past midnight, `25:10` printed as written, 0-minute wording, `tone` on a point is an error, `note` on a point is drawn, first and last stays have no ring. |
| m3 width numbers | Resolved | 438 / 284 / 188 check out against `contentWidth = width − 2·max(4, padX·gs)` (`lib/core.ts:141`). The narrow warning fires below a figure width of about 290–300. The test width is 280. |
| m4 PPTX SVG constraints | Resolved | Matches `KNOWN`/`DRAWN` (`lib/pptx/svg-shapes.ts:24-28`). `stroke-linecap` is allowed. `0 6` maps to `sysDot` (`lib/pptx/prims.ts:186-190`). Glue is affected by padding (m5). |
| m5 integration points | Mostly resolved | The D9 table matches the chat and forest commits. The way to walk placed bands for `diagramFindings` is not workable as written (m4). |
| m6 test gaps | Mostly resolved | Most are added. New gaps are in m6. |
| m7 cost and smallest alternative | Resolved | The file count is slightly low (n7). |
| n1–n7 | Resolved | n2: with the hook absent, `fillTextSize` contributes nothing (`lib/core.ts:255`), which is correct. n7: the notices stay Japanese, like every other rule. |

## Conclusion

**No Blocker. Two Majors**, both in D4:

- M1: the travel label after a stay is centred on the travel, but its minimum length assumes the label sits at the top. Wrapped travel labels are not counted at all.
- M2: on a canvas, a strip whose minimum lengths come just under the budget is drawn with k near 0. A slightly larger one is drawn with a 4× larger k.

Each needs about one sentence of fix. The rest is minor: the canvas budget when strips sit side by side, the name and severity of the overflow finding, the worked example's numbers (the `note` role is 14px, not 12), the walker for `diagramFindings`, the PPTX glue under padding, and test-plan gaps. With M1 and M2 fixed, the ADR is ready for the owner's decisions.

## Findings

### Major

**M1 D4.1: the travel after a stay. The label's position contradicts m, and wrapped labels are not counted.**

Where: ADR lines 175 ("一言は移動の中ほどに置く"), 178, and the worked example at 203–205.

What is wrong:
- After a stay, `m = g + n + g + l/2`. That holds only if the label's top sits g below the travel's start. The ADR instead centres the label on the travel. With length L, the label's bottom is at `L/2 + n/2` and the next name's top is at `L − l/2`. The gap is `L/2 − (n+l)/2`. It reaches g only when `L ≥ 2g + n + l`, not at `L = m`.
- Default sizes (`ROLES.note = ROLES.body = 14`, `lib/tokens.ts:361`; `lineH(14) = 20`, `lib/layout-swimlane-auto.ts:26`) give l = n = 20 and g = 4:
  - `m = 38`;
  - at L = 38 the label's line box runs into the next name's line box by 1px;
  - the gap only reaches g at L = 48.
- The ADR's own motivating case (展望台→植物園, L = m) sits in that zone. The point-stop rule avoids the problem only because s_P ≥ l/2. A stay has s = 0.
- The travel label ("車 2時間20分") is one line `n` in every formula. With a 10-character `leg`, "徒歩とバスと電車 10時間30分" is about 18 full-width characters, roughly 250px at 14px. That wraps in any text column under about 250px, which includes columns above the 180px narrow-warning threshold. m is then short by a whole line, and the overlap is real.

Fix:
- Place the label in the free interval, not on the travel's midpoint. Its centre is `(top_free + bottom_free)/2`, where:
  - `top_free` is the travel's start (after a stay), or P's block bottom + g (after a point);
  - `bottom_free` is the next stop's y − l/2 − g.
- This one rule covers both cases, and m is then exact.
- Replace `n` with `h_leg`, the travel label's wrapped height in the text column, in all four m formulas.
- Add a mutation that centres the label on the travel after a stay. The overlap test with "background example at L = m" must then fail.
- Add a test with a 10-character `leg` and a long duration at a width where it wraps.

**M2 D4.4: the canvas k is discontinuous; round-1 M2's third bullet is still open.**

Where: ADR lines 190–193.

What is wrong:
- `k = min(H*/T_max, sup{k : F(k) ≤ B})`, with the fallback `k = H*/(4·T_max)` only when `F(0) ≥ B`.
- When `F(0) = Σm` is just under B, the solved k is close to 0:
  - every bar and dotted line shrinks to a few px;
  - bars hit the 6px minimum and stop being proportional (D4.5);
  - almost the whole line is thin padding.
- Only `route-strip-distorted` (a warning) signals this.
- When Σm is just over B, k jumps to `H*/(4·T_max)`, a usable figure that overflows. So adding a stop can make the drawing *more* proportional.
- This zone is common on a slide, not an edge case. On `SLIDE_CANVAS` (1280×720, minText 24 → `geometryScale` 1.72, `lib/tokens.ts:370-377`), l ≈ 34px. One travel with a label after a point costs about 80px of m. The background example alone needs about 320px of m against a budget of roughly 500px.

Fix:
- Use one monotone rule: `k = max(k_floor, min(H*/T_max, sup{k : F(k) ≤ B}))`, with `k_floor = H*/(4·T_max)` (or a legibility floor such as "the shortest stay's bar ≥ 6px").
- When the floor binds, the figure overflows and core reports it (see m2). `route-strip-distorted` still fires when it applies.
- Test: inputs with Σm = B − 1 and Σm = B + 1 give the same k.

### Minor

**m1 D4.3–4.4: the side-by-side budget and the legend make B ill-defined.**

- Side by side, each strip has its own title height (`sub` may wrap to a second line), top overhang and bottom overhang (`h_last − l/2`). "B minus this band's title and overhangs" is a single number. The real constraint is `max_s(fixed_s + H_s(k)) ≤ B₀`. Solve per strip against `B₀ − fixed_s` and take the minimum k. The "1 本の直線の式" sentence should say this, because `max_s H_s` has breakpoints where strips cross, not only at m_i/t_i.
- `F(0) = Σm` should read `max_s Σm` when side by side.
- The legend (D6) gains a sentence when any padding exists, so its wrapped height (at 440 or on a canvas) depends on k, and B depends on the legend. Break the loop: budget for the longer legend, or solve, then re-solve once if the legend's line count changed. Say which.

**m2 The canvas overflow finding is a warning in `lib/canvas-findings.ts`, not an error in `lib/verify-core.ts`.**

- `canvasHeight = max(contentHeight, canvas.height)` when not `fit: 'content'`, and `contentHeight` otherwise (`lib/layout-core.ts:169`). `checkBounds` (`lib/verify-core.ts:50-55`) therefore never fires for vertical overflow.
- What fires is `slide-canvas-overflow`, with `severity: 'warn'` (`lib/canvas-findings.ts:9`).
- Fix D4.4 (lines 192–193), D8 (line 243) and the test plan (line 350, "core のはみ出しの誤りが 1 つだけ出る"). Name the rule and its severity, and say that the fallback figure is not refused.

**m3 The worked example's numbers use the wrong `note` size.**

- `ROLES.note` is 14, not 12 (`lib/tokens.ts:361`), and `lineH` rounds `14·1.4` to 20. For 展望台→植物園, `m = 4 + 20 + 4 + 10 = 38`, the proportional part is 29.4, and the padding is about **9px**, not 5px. (I checked the other three segments: they need no padding, so "one padded segment" still holds.)
- Fix lines 203–205 and the D8 example message (line 247, "5px").
- The background paragraph (line 35, "約 40px") and D4 also differ: with the stay rule, the 2-line block sits in 植物園's own bar. Reword or drop the 40px.

**m4 D8: no walker exists for placed bands, and `walkDefinedBands` does not apply.**

- `walkDefinedBands` walks authored `Band` data through the `children` hook (`lib/band-def.ts:255-268`). `diagramFindings` receives a `LaidOutDiagram`.
- `layoutFindings` is called only for top-level placed bands (`lib/core.ts:398-401`).
- `forestFindings` descends only `row` and `grid` (`lib/bands/forest.ts:19`).
- Core calls each `diagramFindings` with a third argument, `placedDefinition` (`lib/core.ts:396`). The `DiagramFindings` type declares only two (`lib/band-def.ts:28`).
- Fix: say that `routeStripFindings` recurses through `placedDefinition(b)?.verify?.targets?.(b)` (as `leaves` does at `lib/core.ts:385`) or through the placed `children`, and widen the type to accept the third argument. Add a test with a `routeStrip` inside a `group` that raises `route-strip-distorted`.

**m5 D10 and the PPTX test: padding breaks the "travel line is a connector at both ends" claim.**

- `svg-shapes.ts` glues a line's end only to a box it touches (a rect, circle or diamond; lines 6, 49, 232-234).
- With padding, a padded travel is drawn as two `line`s: dots, then a thin line. The dotted line's lower end touches the thin line, not a box, so it is not glued. The thin line is glued at the next stop. After a padded stay, the dotted line's upper end touches the stay's thin line, not the bar.
- Moving a bar in PowerPoint then leaves the dots behind.
- Fix: state which ends are glued when padding exists, or end the dotted part on the next shape and lay the thin line beside it. Change the test at line 356 to cover a padded and an unpadded travel separately.

**m6 Test-plan gaps (after the rewrite).**

- M1: a mutation for the label after a stay, and a wrapped `leg` label.
- M2: the Σm = B ± 1 test.
- The canvas fixtures must be feasible as stated:
  - On `SLIDE_CANVAS`, 2 strips sit side by side, because `(1211 − 24)/2 = 593 ≥ 300·1.72 = 516`. "積んだ 2 本" needs a narrower `canvas.width`. Give one.
  - "12 stops in a 90-minute strip fits the budget" (line 345): with `leg` on every travel, Σm ≈ 11 × 80 ≈ 880px > 720. Compute Σm for each fixture in the plan, or the test will contradict the fallback.
- m1: two strips side by side whose titles have different heights (`sub` wraps on one). Check that the solved k keeps both within budget.
- m4: a strip nested in a `group`.
- m2: the overflow test asserts `slide-canvas-overflow` (warn).
- m7: the DSL `height` range.

**m7 D3: the DSL does not check `height`.**

- The spec schema limits `height` to 120–2000 (line 318). D1 and D3 give the DSL no check. `height: 0` gives k = 0, and a negative value gives a negative k.
- Add a row to the D3 table, in `routeStripIssues`, so both paths say the same.

### Nit

**n1** D4.5 (lines 197–198): a bar whose proportional part is under 6px (a 1–5-minute stay at about 1px/min) cannot be both "at least 6px wide" and "not a squashed round". Say what is drawn, for example a 6×6 rounded square or a 3px-wide line of the true length.

**n2** D11 (line 321): `PartDef.check` pushes into `issues` (`check(part, at, issues)`, `lib/spec-parts/r3-common.ts:68`). It does not return. Reword "返す".

**n3** D5 and D7: the 24px gap between strips, and the title rows, are not listed among the values scaled by `geometryScale`. Say whether they scale; the canvas widths in m6 assume they do not.

**n4** D9 `describe`: `BandDescription` is `[section, text]` (`lib/diagram-description.ts:17`). Name the section (probably `'structure'`). For `title`, follow the `[2, first label]` precedent (`lib/bands/chevron.ts:18`) and say so. With two strips, "行き" as the figure's inferred title is weak. Consider not providing `title`.

**n5** Privacy wording (not a Blocker):
- Lines 57 and 398 say "同じ旅の往路と復路". That states a fact about the requester's own trip that the ADR does not need. "往路と復路の 2 本" says enough.
- Line 21 describes the requester's hand-drawn mock. It names no place or date, and "40分：散歩" matches the ADR's fictional example (10:50–11:30, 散歩), so it is acceptable. Keep any future description of the mock to layout only.

**n6** D4.4: for strips side by side, "折れ目を並べて 1 本の直線の式を解けば" should read "solve each strip, take the smallest k" (see m1).

**n7** Decision 1 and the cost paragraph: D9 lists 9 new `lib/` files, 3 examples, plus test files. "新しいファイル約 10" undercounts; "約 15" is closer.
