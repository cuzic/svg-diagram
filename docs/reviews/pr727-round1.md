# PR #727 review (Opus, round 1)

Target: feat/gray-tone-outline @ 48e15f71

## Conclusion

The rule change matches ADR 0141 D1–D4: the two thresholds (`GRAY_FILL_WITH_OUTLINE_DL = 5`, `GRAY_OUTLINE_MIN_DL = 20`), the
`visible` check, the every-part rule, `layoutTones` samples never outlined (they are never keys of `marks`), frameless boxes reporting no
tone, and `toneMarks.dashed` still read. A brute force over all 15 standard tones x 5 themes x light/dark (calling `grayToneFindings`
with every sample outlined vs none) shows the only pairs that stop firing are light `plain`–`accent` and `plain`–`new` on every theme,
as the ADR states. `appearance: 'auto'` evaluates each side separately and merges, so `changed`–`accent` still fires there (spiked).
`verify.tones` / `toneMarks` have exactly one consumer (`lib/legacy-core.ts:268-279` -> `grayToneFindings`): no legend, spec part,
PPTX or MCP path reads them, so returning `[]` for a frameless box has no other side effect.

But the PR does not pass its definition of done: `pnpm typecheck` fails on a new test helper (CI `test (1/3)` fails on the same
line). That is a Blocker. Also, the every-part rule (D2) is not pinned by any test.

## Definition of done

| Check | PR | main (4e770fd2) |
| --- | --- | --- |
| `pnpm typecheck` | **fails** (`test/gray-png.test.ts(39,31)` TS2345) | passes |
| `pnpm lint` | passes (warnings/infos only) | – |
| `pnpm test` | 5598 tests, 7 fail | the same 7 fail (emoji font x2, Japanese system glyph, Chromium atoms x2, two example-lint tests) |
| `node check-diagram.ts --strict examples/*.ts` | passes, no `gray-tone-collision` | – |

The PR's own suites (`gray-png`, `slide-figure-warnings`, `tone-override`, `legacy-core`, `rule-locations`) pass at runtime.

## Mutations

| Mutation (`lib/verify-gray-tones.ts:39`) | Result |
| --- | --- |
| drop `visible &&` | caught (teal `solid` emblem vs `c6` box) |
| `[...parts].every(...)` -> `[...parts].some(...)` | **survives** (`gray-png`, `slide-figure-warnings` all pass) |
| box `verify.tones` reverted to report `plain` for `frame: false` | caught by the frameless-node test (reasoned from the fixture: the node joins `plain`'s parts with no `outlined`) |

## Findings

### B1 (Blocker): `pnpm typecheck` fails; CI is red

`test/gray-png.test.ts:38` types the helper as `opts: Omit<DiagramOpts, 'fill'>` and spreads it into `diagram({title, legend, ...opts})`
(line 39). `Omit` over the `DiagramOpts` union loses the discriminant, so `palette?: BrandPaletteInput | false` no longer matches any
`DiagramInput` member: TS2345 at 39,31. main passes `tsc -p .`; the PR fails it, and the GitHub check `test (1/3)` fails on exactly this
annotation. Fix: type `opts` as the narrow shape the tests pass (e.g. `{theme?: Theme; tones?: ToneOverrides}`), or as
`Parameters<typeof diagram>[0]` without `Omit`.

### M1 (Major): D2's "every part" rule is not tested; replacing `every` with `some` passes the suite

`lib/verify-gray-tones.ts:39` takes the outline cue only when every sample of the tone is outlined. The only control for it
(`test/gray-png.test.ts:56`, "a table row draws no outline") uses `accent` solely in a table row, so `accent` has one part, and
`every` and `some` both give `false`. With the mutation `every` -> `some`, `test/gray-png.test.ts` and
`test/slide-figure-warnings.test.ts` still pass (25/25). The ADR names this rule as the core of D2 ("1 つでも描かない部品…がそのトーンを
使っていれば、今までどおり警告する"). The current code is right — a spike with a `plain` box, an `accent` box and an `accent` table row
fires `plain・accent` — but nothing keeps it right. Add that mixed case (a framed `accent` box plus an `accent` table row, next to a
`plain` box: fires).

### m1 (Minor): workflow.md says plain/accent never fires, which is too broad

`skills/svg-diagram/references/workflow.md:34`: "plain と accent は枠の明度で見分けられるので出ない". It still fires when either tone is
also used by a part that draws no outline (a table row, `bars`, `route-strip`), and under a `tones` override that brings the fill
or outline lightness closer. The README rule-list entry and `RULE_DOCS` state the condition correctly; the skill text should qualify
it in the same way (e.g. "枠のある箱・emblem だけで使うなら出ない").

### n1 (nit): the theme count assertion is brittle

`test/gray-png.test.ts:43` asserts `THEMES.length === 5`. A new theme would fail this test for a reason that is not about the rule. Looping
over `THEMES` is enough, and the cast `theme as 'blue'` could become `theme as Theme`.

## Verdict

converged: no (Blocker 1 / Major 1 / Minor 1 / nit 1)
