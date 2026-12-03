# PR #546 review (Opus, round 2)

Target: feat/palette-u2a @ 367e97f96bcba51b5697473b3e8d443f0d1f33bc

## Conclusion

Converged: M1, M2, m2, m3, n1 and n2 are resolved, and the changes since round 1 bring no new Blocker or Major. Two things stay open and are not counted: m1 (`heatmap`) and the bundle limits. The code is ready, but CI has not run everything: shard 1 stops at `pnpm bundle-size`, so its third of the tests must still run once the limits are settled, before the merge.

## Previous round

Each mutation was applied alone (uncommitted) and run against `test/brand-palette-render.test.ts`. All the mutations that survived in round 1 now fail a test.

- **M1**: resolved. Each of the five rows fails its own test:
  - `verify-core`: `verification judges solid tone text against the generated palette`
  - `legacy-core`: `the group stroke contrast warning uses the generated base`
  - PPTX `strokeEnv`: `PPTX group strokes and box shapes retain the palette`
  - `html-selective`: `selective HTML paints native boxes with the palette`
  - `layout-core`: `pyramid layout chooses label tokens for a near-black main`
- **M2**: resolved. Letting lint-svg also allow the built-in colours fails the lint test on both sides.
- **m2**: resolved. Resolving the palette without `theme` and `appearance` in `lib/core.ts` fails the three `renderBands rejects palette combined with …` tests.
- **m3**: resolved. `{main, bse}` is refused with `palette のキー "bse" は無効です。main と base を使ってください。`, and removing the check fails a test. `{main, base: undefined}` still works.
- **n1**: resolved. `diagram({})` and `diagram({palette: false})` now name `theme`, `day` and `palette`, and removing the line fails a test. `{theme: 'purple'}` and `{day: 3}` keep the old message.
- **n2**: resolved. Round 1 did not find the route: `emitHtml` on a placed figure does not go through `checkTones`, so the branch is reachable. Removing it now fails a test.

## What was checked

- **Other mutations** (ran): the other 13 of round 1 (dropping `env.pairs` from T, the HTML id, the pair checks, the 70 rule of `pyramid` and so on) still fail at least one test.
- **Changed library code** (read): only `lib/brand-palette.ts` (the key check and messages), `lib/dsl/diagram.ts` (one check) and `lib/tokens.ts` (messages and a comment) changed. No colour or drawing path changed.
- **Shortened messages** (ran, except the built-in colour branch, which was read): each still names what is wrong and what to do.
  - Conflicts with `theme`/`day`, `'auto'` and `{dark}` say what to remove or write instead.
  - A bad value is shown with its key.
  - The dark `base` message still gives `appearance: 'dark'`, `transparent: true`, and that keeping `base` does not help (D2).
  - The pair messages no longer say that the dark colour is already fixed, but still name the token and say to remove `dark`.
- **CI on the reviewed head** (run 47080743035), read from the logs:
  - `golden (examples/out)`, `ooxml-xsd` and `test (3/3)` pass. Shard 3 runs the new palette tests.
  - `test (1/3)`: `typecheck` and `lint` pass, `pnpm bundle-size` fails (`./browser` 5461 bytes over). **The package bundle check, the shard 1 tests and the strict check of the examples were skipped.**
  - `test (2/3)`: 1 failure of 1441, `the browser bundle check reports bytes and gzip and rejects a 1 KB budget`, for the same 5461 bytes. Nothing else fails.
- **Ran locally**, to cover part of what shard 1 skipped:
  - `pnpm typecheck` and `pnpm lint` pass. `node check-diagram.ts --strict examples/*.ts` exits 0.
  - 38 test files near the change (tones, appearance, group, PPTX, HTML, lint and others): 557 of 564 pass, 5 are skipped, 2 fail. One is the browser bundle limit. The other is `the examples, built here, pass lint --strict`, which fails with the same output on the base 176e9a36 on this machine.
  - The full suite and the package bundle check were not run.
- **Other open PRs**: none touches `lib/`, `test/` or `lint-svg.ts`. `main` has not moved since the base.

## Findings

None.

## Open (not counted)

- **m1 of round 1**: `heatmap` is refused in `dark` for some green and cyan `main` colours, because `inkOnShade` ignores the palette. This is a design question for the ADR.
- **Bundle limits and the place of the generator**: waiting for the owner. Measured with esbuild as in round 1 (base → round 1 → now):

  | Bundle | Base | Round 1 | Now | Still above the base |
  |---|---:|---:|---:|---:|
  | `./html/bands` | 80225 | 85464 | 85150 | 4925 |
  | Core | 38060 | 43452 | 43138 | 5078 |
  | `./markdown` (with `harfbuzzjs`) | 1013913 | 1019626 | 1019309 | 5396 |
  | `./browser` | 1140184 | 1145846 | 1145685 | 5501 |

  The shorter messages save about 310 bytes in the first three and 161 in `./browser`. The facts about what can be left out are in round 1.

## Verdict

converged: yes (Blocker 0 / Major 0 / Minor 0 / nit 0)
