# ADR 0137 review (Opus, round 7)

Target: docs/adr-terminal @ eac768b6 (`docs/adr/0137-terminal.md`, after the round-6 fixes)

## Method

I read the ADR at eac768b6 and the round 1-6 records. Round 6's fixes (M1, m1-m3) were not re-reviewed, so I checked them
against the code first, then did a whole-ADR pass (D-sections, owner decisions, test plan, file list).

Code read:

- `lib/spec-edge-core.ts:18-21` (`planFindings`), `lib/pptx-edge.ts:41`, `lib/pptx-selective-edge.ts:32`
- `lib/pptx-edge-core.ts:7` (`FigurePlan`; `package.json` exports it as `./pptx/edge` -> `dist/lib/pptx-edge.js`, which re-exports the type)
- `lib/pptx-deck-edge-core.ts:77, :88, :90, :103, :143` (every `ruleIds(p.findings)`), `lib/deck-render-figure.ts:18, :79, :142, :146, :167`
- `lib/deck-layout.ts:709-735, :793` (`ruleIds`, `fillSearch`: flags compared by inclusion)
- `lib/types/verdicts.ts:10` (`FindingData`), `lib/layout-metrics.ts:26` (its only other reader)
- `lib/core.ts:160, :250-:260, :385-:404` (how `findings`, `layoutFindings` and `diagramFindings` are called), `lib/band-def.ts:82-93, :136-158` (`VerifyCtx`, the verify hooks)
- `lib/layout-group-row.ts:28-38`, `lib/types/containers.ts` (`GroupBand`, `LaidOutRow`, `LaidOutGrid`, `AreasBand`)
- `lib/deck-rules.ts:214, :233-:306` (`forms`, `digests`, `deck-same-form`), `lib/deck-spec-core.ts:106` (the `list` description)
- `lib/verify-core.ts:112` (the slide-medium filter)
- Existence of every file named in D10 and in the background table (all exist; `lib/pptx/text.ts` has `breakSpaces` :19 and `runXml` :32; `DEFAULT_MONO_FONT` is not exported yet, as D10 says).

## What I ran

1. `npx tsx` script calling the real `ruleIds` and `planFindings`:
   - `ruleIds(['[density] x', 'terminal-wrapped@0:3', 'terminal-wrapped@0:3', 'msg [deck-x]'])` -> `['density', 'terminal-wrapped@0:3', 'deck-x']`.
   - A verdict `{warnings: ['[warn-b] w'], problems: ['p [prob-a]'], findings: [{rule: 'terminal-wrapped', severity: 'info', data: {measured: 2, threshold: 1, flag: 'terminal-wrapped@0:3'}}]}`:
     `planFindings` gives `['[warn-b] w', 'p [prob-a]']`; with the flag appended as D7 says, `ruleIds` gives `['warn-b', 'prob-a', 'terminal-wrapped@0:3']`.
     That is the same set as the Node path's `fillFlags` (`ruleIds(warnings+problems)` then the flags). So the Worker path and the Node path agree, and `pptx-deck-edge-core.ts` needs no change.
2. `grep` for every reader of `FigurePlan.findings`: only the 5 `ruleIds(...)` calls in `pptx-deck-edge-core.ts` (and a test, `test/deck-figure-text-parity.test.ts:108`, which appends to it). Nothing shows these strings to a user, so a bare flag id cannot leak into a message.
3. `grep` for `FindingData`: `lib/types/verdicts.ts`, `lib/layout-metrics.ts:26`, and the type name in `test/fixtures/public-exports.json`. Adding an optional `flag` changes no caller.

## Round-6 fixes

| Round 6 | Verdict |
|---|---|
| M1 Worker path: append `data.flag` in `planFindings`, keep `pptx-deck-edge-core.ts` | Correct (run 1, 2). The 5 line numbers in D7 match. The public doc of `FigurePlan.findings` (`pptx-edge-core.ts:7`) is the right place to note bare flag ids |
| m1 `FindingData.flag?: string` | Correct (run 3). `data.flag` also shows in `check --format json` (the type's doc says so); harmless (n1) |
| m2 option D | Correct: `deck-spec-core.ts:106` says "render_deck draws only the figures of the slides" |
| m3 `terminal \| list` | Correct: `deck-rules.ts:242` gives a list holder the digest `null`, and `:265` names it `text`. Pushing `null` into `forms` for a terminal slide removes it from both the numerator and `body` (:301), as D8 says |

## Findings

Blocker 0, Major 0, Minor 2, nit 3.

### m1: the band number cannot be computed by the hooks the ADR implies

D7 (from round 6 n1) numbers a terminal by its place in `walkDefinedBands` over the defined bands. But a band's rule hooks get one band:
`findings(data, ctx)` and `layoutFindings(laid, ctx)` (`band-def.ts:152-153`; `VerifyCtx` has no index). So the terminal cannot know
its number, and an implementer would have to invent a mechanism.

`diagramFindings(diagram)` gets the whole laid-out figure, once per figure (`core.ts:160` is a `Set` of functions). Every nested band ends up
flat in `laidOut` (`group` through `ctx.stack()`, a `group` in a `row` through `layout-group-row.ts:28-38`; `grid` and `areas` hold
boxes or groups only). So "the n-th terminal in `diagram.laidOut`" is a number every width gives the same, and needs no walker.

Fixed: D7 now says `terminal-wrapped` is produced in `verify.diagramFindings`, numbered by the terminals' order in `laidOut`, and why.
A test line: the second terminal (in a `group`) gets `terminal-wrapped@1:<line>` at every width.

### m2: the round-5 section says round 6 was not run

"レビューは 5 巡で打ち切り(上限)…6 巡目は回していない" contradicts rounds 6 and 7. Fixed, and the status line says 7 rounds.

### Nits (not changed)

- n1: `data.flag` appears in `check --format json`. Fine; mention it in the rules doc when implementing.
- n2: the round-3 table still names `FILL_INFO_RULES`, superseded by `fillFlags` in round 4. It is history; left as is.
- n3: D7 and D10 cite line numbers (`:18`, `:77`, ...). They match today; the implementation PR should not rely on them.

## Whole-ADR pass

- D1-D9 against decisions 1-13: consistent. D6 and decision 13 (no copy buttons on `--publish`), D8 and decision 6 (terminal slides out of
  both counts; `terminal | list` counted as text), D5 and decision 11 (BIZ UDGothic), D4 and decision 9 (`c2`) agree.
- Test plan covers every D7 rule, the three fill paths, `specTexts`, the `deck-same-form` cases (6 terminals, 6+5, 5+5, terminal|text,
  terminal|list), PPTX, copy. Added the band-number test above.
- D10 lists every file the D-sections change; `lib/core.ts` needs no change with `diagramFindings`.
- No recommendation changed.
