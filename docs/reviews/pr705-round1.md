# svg-diagram PR #705 (ADR 0137 U2, the terminal spec part and the deck's width search) — round 1 review

Head e80ff631. A fresh reviewer (Opus) read ADR 0137 D7–D10 and the test plan, ran `test/spec-terminal.test.ts` and 537 related tests (deck-*, spec,
spec-selective, band-type-literals, side-effects, package, pptx-edge, terminal-band*), `schema-files` and `tsc`, applied four mutations (each
caught), and drove the Worker's path (`planFigureEdge`, `renderDeckPptxEdge`, both full and selective): without the `data.flag` appended by
`planFindings`, a column figure goes from scale 1.34 to 1.5 (a width that breaks the command); with it, that width is not chosen.

Verdict: **no Blocker, no Major; 2 Minor, 6 nits. Approvable.** All five `deck-render-figure.ts` sites use `fillFlags`; `growFigure`,
`fillSearch`, `fillWidthNote` and `chooseColumns` compare it; only `lib/bands/terminal.ts` makes a `data.flag`, so other figures' flags are
unchanged. `validateSpec` runs the part's check only after the schema passes: no message is said twice (about 30 mistakes tried). The limits
match D9. The `deck-same-form` exclusion and `specTexts` skipping at any depth are as the ADR defines them.

## Minor

### m1. The test plan's three paths are not all tested (`test/spec-terminal.test.ts`)
- **Fixed**: a test drives `renderDeckPptxEdge` with a deck whose slide figure and column figure hold a command that breaks at 728 (one line at
  940 and 827 with the Worker's fonts), and one where ① breaks at 940 too: both scales stay below those of a short terminal. Removing the
  `data.flag` from `planFindings` fails it.

### m2. The `cmd` array has a limit of 20 pieces that neither the DSL nor D9 has (`lib/spec-parts/terminal.ts:16`)
- **Fixed**: the array's limit is now `TERMINAL_MAX.cmd` (300); the 300 characters in all is what limits it, as in the DSL.

## Nits

- `PART_NOT_TEXT[type]` with `type` 'constructor' threw — **fixed** (`Object.hasOwn`).
- The rewrite of `.type !== 'comic'` took it out of the band-type-literals ratchet — **fixed**: the expression is as before, and
  `deck-rules.ts: {max: 1}` is back in the list.
- The schema lets `n: false` and `ok: false` through to the check (which refuses them) — not changed: the part schema language has no boolean `const`.
- The test said "in a group" for two parts of one figure — **fixed** (renamed). The group case is in `test/terminal-band.test.ts`.
- `maxLength` counts UTF-16 units in a spec, characters in the DSL; a limit's message is English from the schema and Japanese from the check —
  not changed: both are how every spec part works today.

converged: yes
