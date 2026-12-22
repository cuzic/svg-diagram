# ADR 0125 review (Opus, round 1)

Target: docs/adr-route-strip @ cbfb2b08 (`docs/adr/0125-route-strip.md`, base `origin/main` 0437a7aa)

## Method

I read `AGENTS.md`, the ADR and the original request (item 1 and the shared wishes only). I did not open the request's attachment folder. Then I checked the ADR's claims against the code at this commit. Files read:

- Band definitions and hooks: `lib/band-def.ts`, `lib/band-table.ts`, `lib/types/index.ts`, `lib/types/core.ts`, `lib/bands/forest.ts`, `lib/forest-rules.ts`, `lib/rules.ts`, `lib/rule-ids.ts`
- Layout and canvas: `lib/core.ts` (width, `padX`, `geometryScale`, the `place(...)` env), `lib/tokens.ts`, `lib/slide-fill-text.ts`, `lib/bands/plane.ts`, `lib/bands/states.ts`, `lib/states.ts`, `lib/verify-core.ts`
- Timeline and spec: `lib/timeline.ts`, `lib/spec.ts` (`assemble`), `lib/spec-validation.ts`, `lib/spec-parts/{r3,r3-common,timeline,forest}.ts`, `lib/spec-cli-parts.ts`, `lib/schema-files.ts`, `lib/spec-result.ts`
- PPTX: `lib/pptx/{bands,band-fallback,image-band,image-band-core,svg-shapes,prims}.ts`, `test/pptx-edge.test.ts`, `test/approval-graphs.test.ts`
- Past band additions: `git show --stat` of 27429b2f, cf6f663b, be2165d7 and e189fbf2, plus the diffs of `test/spec.test.ts`, `test/package.test.ts` and `lint-svg.ts` in e189fbf2
- `test/band-type-literals.test.ts`, `test/fixtures/source-locations-builders.ts`, `lib/diagram-description.ts`

I ran nothing and changed nothing except this file.

Privacy check: the ADR, its commit message and its examples hold no session name, no real trip, destination or place, and no date beyond the ADR's own. The places (駅前・展望台・植物園・宿・湖畔の公園・海沿いの道) are the request's fictional ones or generic. One sentence states an assumption the request does not give (n5).

## Conclusion

**No Blocker. Five Majors.** Making this a new band rather than stretching `timeline` is the right call. The PPTX route (D10) works with the converter as it is. The error table and the integration list are close to complete.

The ADR is not ready to approve. The core of the design, the length rule in D4, has holes an implementer would have to fill by guessing:

- The label-height rule cannot be computed as written (M1).
- The choice of k contradicts itself and fails on easy inputs (M2).
- The canvas and stacking budget is missing (M3).

Two more Majors:

- The proposed "stretched" mark reads, by convention, as the opposite of what it means (M4).
- The DSL band has no way to learn the figure's language (M5).

The request's requirements for item 1 are all addressed. The shared wishes are too: JSON spec (U2), widths 440 and 940, light/dark, and the "3 occurrences" question as owner decision 1.

## Findings

### Major

**M1 D4.1: the rule for a point stop's name against the next segment is incoherent, and the travel label position conflicts with it.**

Where: D2 ("移動の一言 … 移動の線の中ほどの右"), D4.1 third bullet ("名前が次の区間より高いときは、その差を次の区間の m に足す").

What is wrong:
- The text column holds three blocks for a point stop P, travel T and the next stop Q, top to bottom:
  - P's name, which starts at P;
  - T's label, which D2 centres on T;
  - Q's name, which starts at Q.
- "The difference between the name and the next segment" compares a height with a length that is only known after k is chosen. m_i must not depend on k, or the bisection in D4.3 is no longer over a fixed function.
- With the label centred, no overlap needs `L_T ≥ 2·(h_P + g) + h_label`, not `h_P + h_label`. The ADR's own example hits this: the point stop 駅前 is followed by the travel 車 2時間20分. With a short first leg, 駅前's name and the travel label overlap.
- A 0-minute travel with no label (m = 8px) after a point stop puts P's name on top of Q's name and Q's time. The test plan's "0 分の移動が 3 つ続く本" would fail, or the implementer would invent a rule.
- The last stop's name (and the first ring's top half and the first time) reach past the line's ends. H in D4.3 counts only the line, so the band height and the canvas budget (M3) are short by those amounts.

Fix: state m_i without k, and fix the label position.
- Travel after a stay: `m = h_label + 2g`, label centred.
- Travel after a point stop P: `m = h_P + g + h_label + 2g`. The label sits at `max(mid, P's name bottom + g)`. With no label: `m = h_P + g`.
- Band height = line length + the first ring's radius (or the first time's ascent, whichever is larger) + the last stop's name block. Use this height in D4.3 (canvas) and in D5 (stacking).
- Add a test: a 10-minute travel after a point stop with a 2-line name, at widths 440 and 940, with `checkDiagram` reporting 0 problems.

**M2 D4.3–4: how k is chosen contradicts itself and breaks on easy inputs.**

What is wrong:
- D4.3 says H* applies to "最も長い本 (所要時間が最大)". It then solves each strip for H* and takes the minimum k (D4.4). The strip that ends up 480px tall is the one with the most label height, not the longest. The test "最も長い本の線が 480px(±1)" can then fail.
- An infeasible strip (Σm_s > H*) forces `k_min = (H*/4)/T_max` on every strip. Example: a 90-minute strip with 12 stops beside an 8-hour strip with 3 stops. The 8-hour strip shrinks to about 120px of proportional line plus stretched segments, because of its neighbour.
- k is floored at k_min only when Σm > H*. When Σm is just under H*, bisection returns k near 0. Almost every segment is then stretched, and the only signal is `route-strip-distorted`.
- If all of a strip's times are equal (T = 0), `Σ max(k·0, m)` is constant, so the bisection has no root and `H*/4 / T_max` divides by zero. D3 allows this, since 0-minute legs are not errors.
- Bisection with no tolerance or iteration count makes the goldens depend on floating-point noise.

Fix:
- Define one function `F(k) = max_s H_s(k)`, and set `k = max(k_min, sup{k : F(k) ≤ H*})`. This is the same as the minimum over strips when all of them fit, and it is defined when one does not.
- Compute it exactly. Each H_s is piecewise linear with breakpoints at m_i/t_i, so sort the breakpoints and solve one linear piece. No bisection is needed.
- Say what an over-tall result means off a canvas: drawn taller than H*, with `route-strip-distorted` firing as usual.
- Make a strip with total duration 0 a located error, or draw it with k unused, and say which.
- Rewrite the 480px test as "the tallest strip's line is H*".

**M3 D4.3 and D5: the canvas budget ignores stacking, and the band cannot compute the budget as described.**

What is wrong:
- When strips are stacked (width 440, or 3 strips at 940), the canvas constraint is on `Σ_s band_height_s + gaps + titles`, not on each strip. D4.3 checks each strip against the available height, so two stacked strips can overflow by about a factor of 2.
- "canvas.height から見出し・注記・余白を引いた値": a band's `layout` gets `PublicEnv` (`lib/band-def.ts:35`), which has `y`, `padY` and `canvas` but nothing about bands below it. `states` passes the whole `canvas.height` as a budget (`lib/bands/states.ts:29`).
- Overflowing a canvas is already reported by core (`lib/verify-core.ts:52`). A second "収まらない" error from the band's `check` would report it twice.
- Off a canvas, the default 480px per strip stacked at width 440 gives a figure over 1000px tall. The ADR rejects another option for being "640px を超え、スマホで 2 画面", so it should apply the same test to its own default.

Fix:
- Budget = `canvas.height − env.y − env.padY − (this band's titles + legend)`. Say that bands below are not counted (the same as `states`).
- When stacked, solve M2's F with `F(k) = Σ_s H_s(k) + fixed parts` against that budget.
- Drop the band's own overflow error and rely on core's, or say why both are needed.
- Add an owner decision on the stacked default height (for example, H* is the total of the stack at width ≤ 600).

**M4 D4.5: the axis-break mark means "shortened" by convention, the opposite of "stretched"; and the legend's glyph is not the drawn mark.**

What is wrong:
- The ADR draws "線を横切る短い斜めの 2 本線 (軸を省略するときに使う形)". On a chart axis, that mark means a part of the scale was cut out, so the real length is longer than drawn. Here the segment is drawn longer than its real length. Readers who know the convention will read it backwards.
- The legend says "≈ の区間" but the mark is two slanted strokes, not the ≈ character. A reader has to match a glyph that does not appear on the line.
- On a dotted travel line (3px dots, 6px pitch), two short muted slanted strokes are hard to tell from the dots at width 440.
- On an 8px 0-minute segment between two bars, the mark has no room and overlaps the bars' rounded ends.
- The background-coloured cuts misbehave in two ways (see m4):
  - with `transparent: true`, they show as stripes;
  - in PPTX, they are separate line shapes that stay where they are when the bar is moved.

Fix (and offer the options in owner decision 3):
- Preferred: keep the **ink proportional**. Draw the `k·t` part normally and the padding (`L − k·t`) as a thin hairline in `border` or a gap. The line then never lies about time, and no new symbol is needed. The legend reads "細い線の部分は文字のための余白で、時間を表さない".
- Alternative: keep a mark, but draw the same mark as a sample in the legend (a small inline SVG piece, not a character). Use a shape that does not carry the axis-break meaning, for example a small "↕" or a bracket beside the segment.
- Either way:
  - give the mark's minimum length, and fold it into m;
  - draw it in `text` colour, not `muted`;
  - for bars, split the bar into two rounded rects with a gap instead of painting background-coloured lines on it.

**M5 D3 and D11: the DSL band cannot see the figure's `lang`.**

What is wrong:
- D3 says the language comes from "図の `lang` (spec は `_lang` の印、`timeline` と同じ)". The env a band's `layout` gets (`PublicEnv`, `lib/band-def.ts:35`) has no `lang`. `describe(data, stage)` gets only data.
- `DiagramOpts.lang` is documented as "Language for writing checks" (`lib/types/core.ts:117`), not for drawn words.
- `timeline` does not read it either. The spec computes the English words in `build` (`lib/spec-parts/timeline.ts:28-33`) and passes them as data.
- So `formatDuration`, the legend (D6) and `describe` have no language input on the DSL path.

Fix:
- Add `lang?: 'ja' | 'en'` to `routeStrip`'s opts (D1), stored in the band data. The spec part's `build` sets it from `english(part)`.
- Say that `describe` and the legend read it from the data.
- Either drop "図の lang" or extend `PublicEnv` with `lang`, a core change that D9 says it avoids.
- Test the DSL path in English, not only `_lang`.

### Minor

**m1 D3 and D11: "the same text and path in DSL and spec" does not hold as specified.**

- `assemble` runs the schema validation first and returns early on any issue (`lib/spec.ts:92`). The count rules (`stops` 2–12, `strips` 1–3) and the text limits therefore come back as the schema's generic English messages ("is 31 characters; the limit is 30", `lib/spec-validation.ts:21`), never from `routeStripIssues`.
- The runtime validator ignores `pattern`, which is only for editors (`lib/schema-files.ts`). The time shape check therefore does reach `check`, which is right, but the ADR says "形だけ" as if the schema enforced it.
- Spec issues carry the path separately, and their messages are English (`lib/spec-parts/r3-common.ts:71-87`). The ADR's messages embed `routeStrip: strips[0].stops[2].at` in Japanese text, so the spec would show the path twice.

Fix:
- `routeStripIssues(input)` returns `{path: 'strips[0].stops[2].at', message: '…'}` with the path relative.
- The DSL throws `routeStrip: ${path} ${message}`. The spec pushes `{path: `${at}.${path}`, message}`.
- Pick one language for both and say which (the code base uses English for spec and builder errors, while AGENTS.md asks for Japanese).
- Scope the "same text" claim to the order and time rules. Add `patternErrorMessage` to the time pattern.

**m2 D3: time edge cases.**

- The natural way to cross midnight, `'23:30'` then `'0:40'`, is reported as a reversal. The message should add "翌日なら '24:40' と書く".
- `'25:10'` "書いたとおりに出す" is a Japanese convention. In English, say how it is shown (for example "1:10 (+1)"), or make that part of owner decision 6.
- A 0-minute leg is always "stretched" (k·0 = 0), so the `route-strip-stretched` message "1.6 倍" becomes infinite. Give it its own wording.
- D1 allows `note` and `tone` on a point stop, but D2 only draws them for stays. Either make them errors or say what is drawn.
- A first or last stop with `until` has no ring. Say whether that is intended.

**m3 D5: the width numbers are inconsistent with the layout.**

- `env.w` is the figure width minus `2 × padX` (default padX 20, `lib/core.ts:139-141`). At width 940 two strips get (900 − 24)/2 = 438px, not 458. Write the rule on `env.w`.
- 300px is multiplied by `geometryScale` but 180px (`route-strip-narrow`) is not, so on a canvas the narrow warning is effectively off. Scale both.
- With stacking below 300px per strip, the text column is at least about 228px when side by side. When stacked it is `env.w − time column − line column`.
  - The test "幅 360 で route-strip-narrow" cannot fire: content width 320 leaves a text column of about 250px. The warning only fires at a figure width below about 290px. Fix the test width, or raise the threshold.
- "名前が 5 字ほどで折れる" at 180px is wrong for 14px `body` text (about 12 full-width characters).

**m4 D10: PPTX. The route works, but the SVG constraints and colours need stating.**

- Checked: `svgShapesXml` reads only top-level `rect` (with `rx` → `roundRect`), `circle`, `line` (with `stroke-dasharray`) and plain `text`. Any `<g>`, `transform`, `opacity`, `font-family`, or `<tspan>` other than an emoji's sends the whole band to a picture (`lib/pptx/svg-shapes.ts:22-25, 161-173`). Write these constraints into D9/D10 so the emitter does not use the shared styled-text helpers (`lib/emit-common.ts:44-50` writes `<tspan>`).
- `dashOfSvg` maps a first dash value of 2 or less to `sysDot` and anything larger to `sysDash` (`lib/pptx/prims.ts:186-190`). Give the exact `stroke-dasharray` (for example `0 6` with round caps). Otherwise "点の間隔 6" may come out as dashes.
- The slide recolours light colours to dark (`image-band-core.ts` comment, "drawn light"). Background-coloured cuts and the ring's background fill depend on that mapping, and with `transparent: true` they show as solid stripes in SVG. M4's split bar removes the cut problem. Say that the ring stays background-filled.
- Travel lines that end on a bar or ring will be glued as connectors (`glueAt`). That is fine, but the PPTX test should assert it, so a later change does not leave loose lines.

**m5 D9: missing integration points, based on the chat and forest commits.**

- U1 must add `routeStrip` to `IN_NO_SPEC_YET` in `test/spec.test.ts`, and U2 must remove it. Without that, U1 fails the "every builder decided" test.
- The `./bands/route-strip` entry has to be added to the export list in `test/package.test.ts`, and the spec entry in U2.
- Also needed: `test/fixtures/side-effects.json`, `test/fixtures/untested-exports.json` (forest U2) and `test/selective-bands.test.ts` (chat).
- The `spec-cli-parts.ts` key follows the kebab convention: `'route-strip'`, while the spec `type` stays `routeStrip`.
- The overlap and minimum-text checks: return `texts` (`TextItem[]`) from `layout` and `verify.rects`, so core's checks run. Do not write a custom `check` for "文字どうしの重なり" that duplicates them.
- With several `tone`s, provide `verify.tones` / `layoutTones` for the diagram-wide grayscale comparison.
- `forestFindings` only descends `row` and `grid` (`lib/bands/forest.ts:20`). A copy would miss a `routeStrip` inside a `group`. Notes need a per-note severity, because forest's are all info.

**m6 The test plan has gaps.**

Add tests for:
- M1's point-stop/short-travel case.
- An infeasible strip beside a feasible one (the k of the feasible strip is unchanged, after M2).
- A strip whose total duration is 0.
- Stacked strips on a canvas fitting the budget (M3).
- DSL `lang: 'en'` (M5).
- The `'23:30'` → `'0:40'` message hint.
- `transparent: true`.
- PPTX in dark: the cut or gap and the ring fill.
- The 0-minute stretched info message.
- A mutation that centres the travel label after a point stop (M1).

Also:
- Fix the narrow-warning width (m3).
- Add a dark golden, or state that the light goldens plus the dark `checkDiagram` runs are enough.

**m7 "Should this be a part": the case is fair but needs its cost and its smallest alternative.**

- The ADR is honest that there are 2 real occurrences (same trip) and that the other five uses are hypothetical.
- The owner should also see the cost: about 20 files over two units (D9), new public API, a schema and a package entry.
- The reason "AI が JSON から書くと誤る" is an assertion. Back it with the request's own finding (the `plane` attempt for the map stopped on overlaps), or drop it.
- Reason 3 (`lib/clock.ts` reused by the time-window ADR) is real but small. That module can be added without this band.
- Recommendation stands: build it. Present the choice in owner decision 1 as "build (cost X) / skill recipe with `plane` (cost: authors compute times and overlaps)".

### Nit

**n1** With M2's exact solution, "二分法" can go. If bisection stays, give its bounds and stopping rule.

**n2** D7 "`fillTextSize` は `plane` と同じく": `plane` returns `roles[labelRole]` only when the author sets `labelRole` (`lib/slide-fill-text.ts:5`, `lib/bands/plane.ts:15`). Say what `routeStrip` returns: `roles.note` always, or 0.

**n3** D1 `title` + `sub` on one line at width 440 stacked: say that `sub` wraps under the title when they don't fit.

**n4** Reason 3 and decision 1 call the time-window figure "4 本目の依頼". In the request it is item 3, and it is fourth only in the owner's order. Write "オーナーの順で 4 本目" once.

**n5** D5 and decision 4: one reason given for aligning the strips by their start is an assumption the request does not state. Drop it; the reasoning stands without it (the two strips need not share a clock).

**n6** D2: say how the time text is aligned to its stop (top, centre or baseline). The first stop's time and ring rise above the line's start, which affects the band's top (M1).

**n7** D8 `route-strip-stretched` example message uses 展望台/植物園 (fictional, fine). Give the English form too, since `_lang: 'en'` changes the other words.
