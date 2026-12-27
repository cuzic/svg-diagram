# ADR 0141 review (Opus, round 3)

## Target

`docs/adr/0141-gray-tone-outline-cue.md` on `docs/adr-0141-0142` at `9a070bcab5f5f34d12fc3810da78fd499e7acd55`.

Code read again: `lib/legacy-core.ts` (`samples` / `marks`), `lib/verify-gray-tones.ts`, `lib/band-def.ts` (`verify.tones` / `toneMarks`), `lib/bands/box.ts`, `lib/bands/emblem.ts`, `lib/emit-box.ts`, `lib/dsl/node.ts`, `lib/dsl/box.ts` (no per-box stroke option), `test/rule-locations.test.ts`, `test/fixtures/rule-locations.ts`.

Spike (temp worktree, not committed): D1 + D2 as written now. `box` reports `[]` when `frame === false`, else `[tone ?? 'plain']`, with `toneMarks` `{dashed, outlined: true}`. `emblem` gets `toneMarks: () => ({outlined: true})`. The rule skips a pair when the fill gap is at least 5, both tones are `visible` and outlined in every sample, and the outline gap is at least 20. Then the full `node --test "test/*.test.ts"`.

## Conclusion

The round-2 fixes hold, and the revision broke nothing I could find.

- `verify.tones` has one reader: `legacyDiagramFindings` builds `samples` from it, and `samples` goes only to `grayToneFindings`. Legends (`legendNotation`), contrast (`verify.contrast`), `legend-missing` and the other rules read the band data or the laid-out band directly. So `[]` for a frameless box changes only this rule.
- No per-box stroke colour exists (`BOX_KEYS`), so the tone's stroke is the outline that is drawn. The `outlined` flag of a framed box is always right.
- With the spike, the failing tests are the ones D4 lists: gray-png, slide-figure-warnings, tone-override and legacy-core (11 in all), plus `rule-locations` `column-grid`. The emoji, font and `image-labels` lint failures also fail without the change. The R2-1 fix (frameless boxes report no tone) makes no other existing test fail.
- The R2-3 plan fits the test as it stands. `ruleLocationFixtures()` already runs inline diagrams through `checkDiagram` and the same `check()`. Coverage of `gray-tone-collision` and `graph-orphan-node` comes back once `column-grid` drops the rule and a `changed` + `accent` fixture is added. The fixture's finding has scope `band-grouped`, so it must point to one of its own boxes, and it does.

## Previous round

- R2-1 (Major): fixed. A frameless box reports no tone, and the U1 tests cover `node()` next to plain and accent boxes. No side effects (see Conclusion).
- R2-2 (Minor): fixed. The c-tone sentence is gone, and the margins are split: fill 2.3 to 4.1, outline at least 7.7.
- R2-3 (Minor): fixed. The examples stay unchanged, and the location test uses an inline diagram. The 7 dead `accept` entries stay on purpose (D4).

## Findings

None.

## Verdict

converged: yes (Blocker 0 / Major 0 / Minor 0 / nit 0)
