# PR #525 review (Opus, round 1)

Target: feat/adr0088-u9-frame-styles @ cb6ad588d56265a9fc429659d6c650cead6657b4 (base main d6886e93)

## Conclusion
The DSL / `.svg-diagram.json` paths work as ADR 0088 D1 says: precedence (group-written > style > group default), title ink after the tone, unknown-name errors, the config merge per name, strokes registered in the ToneEnv for SVG / HTML / selective HTML / selective PPTX, and the contrast check on a style stroke (checked by running each). Groups without `frameStyle` are byte-identical (`check --strict examples/*.ts` clean, suite has only the known local failures).
Not converged: the public `renderBands` / `renderBandsHtml` / `renderBandsPptx` take `frameStyles` with no validation at all (silently draws `stroke="red"`, a bogus tone, a dark pair on a token colour; `tones` on the same call is checked), and the `./browser` growth is ~9x the ADR estimate, mostly a second copy of validation that `lib/dsl/group.ts` already has.

## Previous round
None (round 1).

## Findings

### M1 (Major): `renderBands({frameStyles})` (and the HTML / PPTX selective entries) is a public, unvalidated input, and untested
- Evidence: `lib/core.ts:152` takes `opts.frameStyles` as-is into `resolveGroupFrameStyle` (`lib/frame-styles.ts:72-95`); only `diagram()` (`lib/dsl/diagram.ts:69`) and `readConfigFile` (`lib/config.ts:39`) call `checkFrameStyles`. The neighbouring `tones` option is checked on this path (`lib/core.ts:134`). Ran with `lib/bands/group.ts` + `lib/bands/box.ts`, `group([box({title: 'Alpha'})], {title: 'Outside', frameStyle: 's'})`:
  - `frameStyles: {s: {stroke: 'red'}}` → SVG has `stroke="red"`, `verdict.ok === true`, no finding (written `group({stroke: 'red'})` throws).
  - `{s: {tone: 'bogus'}}` → draws, `ok === true`, no error.
  - `{s: {stroke: {light: '#1d5fa8', dark: '#ff0000'}}}` with `appearance: 'dark'` → `stroke="#ff0000"`, `ok === true` (the built-in-colour + dark rule that `group({stroke})` and `checkFrameStyles` enforce is bypassed, so the pair recolours every use of that token colour).
  - `{s: {stroke: '#00A4A6'}}` → emitted un-normalised `stroke="#00A4A6"`.
  - Mutation `const frameStyles = authored?.frameStyles;` (drop `opts.frameStyles`) at `lib/core.ts:152`: `test/frame-styles.test.ts` stays 13/13 green — the selective path is never exercised (the R4 test goes through `renderDiagram`, i.e. the legacy core, not `renderBands`).
- Fix: validate the styles on every entry (e.g. inside the group definition's `resolveFrameStyles` hook, validating only the styles actually used, with the group's own `checkStroke`), name `renderBands({frameStyles})` in that path's messages, and add a `renderBands` / `renderBandsHtml` test with a good style and a bad one.

### M2 (Major): `./browser` +3,541 B vs the ADR's +0.2–0.4 KB; ~2 KB of it duplicates existing checks, and every group bundle pays ~1.4 KB even without `frameStyle`
- Evidence (re-measured on both heads, esbuild metafile of `lib/web.ts`): `./browser` 1,117,951 → 1,121,492 (+3,541; Vite +4,349). By file: `lib/frame-styles.ts` +2,828, `lib/dsl/group.ts` +366, `lib/core.ts` +149, `lib/bands/group.ts` +96, `lib/dsl/diagram.ts` +85. Of `frame-styles.ts`, only ~790 B is the resolver (a `renderBands([group(box(...), {title})])` bundle pulls exactly 789 B of it); the other ~2 KB is `checkFrameStyles` / `checkStyleStroke`, which re-implement `checkStroke` (`lib/dsl/group.ts:10-25` vs `lib/frame-styles.ts:11-29`: same HEX6, same shape test, same `LIGHT_COLORS` rule, a second message) and tone lists that `assertBoxTone` (`lib/dsl/shared.ts:43`) / the existing `TEXT_TONES` sets already cover, each with its own hand-written message. `check-package-bundles.ts` per part (main → PR): Group / Group row / Areas / Selective HTML group / Selective PPTX Group / affinity / board / versus +1,416–1,423 esbuild, +1,741–1,752 Vite, although none writes `frameStyle`.
- Fix: validate lazily at resolve time with the group's own `checkStroke` (export it) plus `assertBoxTone` / the existing text-tone check, so `diagram({frameStyles})` only stores the object and the browser pays the resolver only; keep `readConfigFile` calling the same validator (node only). Also fold the `lib/dsl/group.ts` ternaries (+366 B) into a smaller form. Then re-take the budgets (ceil64, not below main).

### m1 (Minor): bundles without groups still pay 150–280 B
- Evidence: ~22 bundles grow by <100 B, but most no-group spec bundles grow 150–280 B (e.g. Spec catalog: swimlane Vite 275,918 → 276,198, relation-diagram +271); the cost is the `frameStyles` field and the definition loop in `lib/core.ts:152,183-187` plus `lib/legacy-core.ts:319`. The ADR text (実装との差 U9 §3) says a bundle without groups pays nothing for this. The `legacy-core.ts:319` line is redundant (`authored?.frameStyles` already covers the legacy path).
- Fix: reuse one walk (as `strokeEnvDefOf` does) and drop the redundant pass-through, or correct the ADR sentence.

### m2 (Minor): test holes — mutations survive
- Evidence: in `test/frame-styles.test.ts`, removing the style `titleTone` line (`lib/frame-styles.ts:92`) passes 13/13 (the style `titleTone: 'danger'` is never asserted); replacing the style-icon-needs-a-title check (`lib/frame-styles.ts:93`) with `if (false)` passes 13/13.
- Fix: assert the title ink from a style `titleTone`, and the error for a style icon on an untitled group.

### m3 (Minor): `rewrite({tone: 'plain'})` on a `frameStyle` group sets a derived `dashed: true` that then beats the style's `dashed: false`
- Evidence: `lib/dsl/rewrite.ts:58-59` fills `dashed = true` when a rewrite sets `tone: 'plain'` and `dashed` is unset; `resolveGroupFrameStyle` (`lib/frame-styles.ts:87-90`) then treats it as group-written, so the plain default wins over the style (D1 order: written > style > default).
- Fix: skip the derived dash in `rewrite` when the band still carries `frameStyle` (the resolver applies the plain default itself).

### m4 (Minor): the unknown-name message names only `diagram({frameStyles})` / `.svg-diagram.json`, also for `renderBands` callers
- Evidence: `lib/frame-styles.ts:76`; on `renderBands` neither place applies.
- Fix: pass the place to name into the resolver (or add `renderBands({frameStyles})` on that path).

### m5 (Minor): `GroupBand.tone` became optional in the public type
- Evidence: `lib/types/containers.ts:72`; a strict TS consumer reading `band.tone` in a `rewrite` callback now gets `BoxTone | undefined` (the PR had to change `test/compose.test.ts:93`). Documented in the ADR (実装との差 U9 §9), but not in README / release notes.
- Fix: mention it where the release notes for U9 go, or keep `tone` required on the resolved type.

### n1 (nit): the R4 test's first `assert.equal` (`test/frame-styles.test.ts`, "R4" test) has a no-op `.replace('a.svg', 'a.svg')` chain; the second assert already says it.

## Checked and fine
- Precedence and title ink after tone; plain default when the style has no `dashed`; written `stroke` keeps the style's `{light, dark}` out entirely.
- `.svg-diagram.json "frameStyles"` merge per name with the diagram winning; check CLI from the config's folder applies it and `a11y-nontext-contrast` fires on a pale style stroke; `build --html` carries the stroke.
- Selective HTML and selective PPTX with a style produce output identical to the same group written by hand.
- Resolution runs once per `prepareBands`, on the `cloneData` copy (the caller's bands keep `frameStyle`, retries re-resolve from the clone); auto legend reads box tones only, so running before the resolve does not matter; ToneEnv / a11y / inventory read the resolved bands after layout.
- Budgets are ceil64 of measured and not below main (`./browser` 1,121,536; e.g. affinity 120,320, versus 153,088).
- `node --test "test/*.test.ts"`: 8 failures, all the known local ones. `node check-diagram.ts --strict examples/*.ts`: clean. No other open PR touches these files (#523 is connect routing).

## Verdict
converged: no (Blocker 0 / Major 2 / Minor 5 / nit 1)
