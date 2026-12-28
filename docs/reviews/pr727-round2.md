# PR #727 review (Opus, round 2)

Target: feat/gray-tone-outline @ 3a132547

## Conclusion

All four round-1 findings are fixed by 3a132547, which touches only `test/gray-png.test.ts` and
`skills/svg-diagram/references/workflow.md`. `pnpm typecheck` runs `tsc -p .` (the tsconfig includes `test/**/*.ts`) and exits 0.
The new mixed-parts test kills the `every` -> `some` mutation. Nothing new found.

| Check | Result |
| --- | --- |
| `pnpm typecheck` | `tsc -p .`, exit 0 |
| `pnpm lint` | exit 0 (warnings/infos only) |
| `gray-png`, `slide-figure-warnings`, `tone-override`, `legacy-core`, `rule-locations` | 145/145 pass |
| Mutation `lib/verify-gray-tones.ts:39` `every` -> `some` | caught: `gray-png` fails on "accent on a framed box and on a table row" |
| CI at 3a132547 | `test (3/3)` failed in the "Noto Sans JP" font download step (curl exit 22), before install / typecheck / tests ran: infra, not this PR. Other shards were still pending at review time |

## Previous round

- B1: fixed. The helper takes `{theme: Theme; tones?: ToneOverrides}` and passes both explicitly; tsc is clean.
- M1: fixed. A `plain` box, an `accent` box and an `accent` table row must fire; it fires `plain・accent` (checked by message in a spike), and the `some` mutation fails it.
- m1: fixed. workflow.md now limits "does not fire" to plain/accent boxes, and says it fires for outline-less parts and `tones` overrides.
- n1: fixed. The `THEMES.length === 5` assertion is gone; the cast is `theme as Theme`.

## Findings

None.

## Verdict

converged: yes (Blocker 0 / Major 0 / Minor 0 / nit 0)
