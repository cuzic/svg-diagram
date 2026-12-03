# PR #543 review (Opus, round 1)

Target: feat/palette-u1 @ 3d1ee72810684ecae2d68929b78fa8efbcac9f70

## Conclusion

Not converged. I found no input for which the implementation breaks D2. However, the tests do not check the main purpose of the function: the suite stays green when `accent` ignores `main` and when the neutral tokens ignore the hue of `base`. The fix is in the tests only. The 13-byte bundle overrun in the PR's Open questions is not real on CI, where `./markdown` has the same size as on `main` and is under the limit.

## Previous round

None (first round).

## What was checked

- **CI on the reviewed head** (run 47063980282): success. `test` 1/3, 2/3 and 3/3, `golden (examples/out)` and `ooxml-xsd` all passed. The full suite was not rerun locally.
- **Bundles**: `pnpm build && node scripts/check-package-bundles.ts` passed in shard 1 (Node 22.23.5). `Vite (Node): ./markdown` is 920035 bytes against a limit of 920064. The base commit 75a0642d on `main` (run 47061797147) also measures 920035, so this PR adds 0 bytes there. No library module or public entry imports `lib/brand-palette.ts`. The headroom is only 29 bytes, which matters for U2.
- **Invariants** (ran): 150000 pseudo-random `main` × `base` pairs, a third of them with a light `base`. 79694 gave a palette, and none of those broke a contrast minimum, the eight distinct colours, or `light.bg === base`. The other 70306 all raised the `base` error.
- **Against the spike** (ran): over the issue's 4096 × 5 set, 15 tokens differ. All are `accent` on a side where the spike had a collision. On a separate set of 83040 pairs, both versions accept and refuse the same pairs.
- **Hue** (ran, 4096 colours on white, where both colours have OKLCH chroma of at least 0.04): `accent` stays within 2.1 degrees of `main`, which is in line with 8-bit rounding.
- **Input**: `null`, a missing `main`, `#fff`, `#rrggbbaa`, a trailing newline and an array are all refused with the field name and value.
- **Purity**: the module imports only `lib/tokens.ts` and a type, and has no side effects.
- **Other open PRs**: in the file lists of the open PRs, none of the others touches a palette, colour, theme or bundle-check file.
- **Threshold decision** (D5 U1): not in this PR, as issue #542 says.

## Findings

### M1 (Major): no test fails when the palette stops following `main` and `base`

- Evidence (ran on an uncommitted copy; 12 of 12 tests in `test/brand-palette.test.ts` pass with each change, and also with the first two together):
  - `readable(main, 4.5)` → `readable("#1d5fa8", 4.5)`. `accent` is then always the same blue: on `#faf6ee`, both `#0f766e` and `#5eead4` give `#1d5fa8` instead of `#007068` and `#057063`.
  - `const tint = Math.min(bc, 0.012)` → `const tint = 0`. On `#faf6ee`, `text`, `muted`, `border` and `code` become pure greys (`#222222`, `#636363`, `#cfcfcf`, `#efefef`).
  - `text` ratio 7 → 6. The five test bases never need `text` to move, so the 7:1 adjustment is not exercised. The output changes for other bases: on `#52d021` with `main: '#9142e5'`, light `text` changes from `#070a06` to `#191d18`.
  - D2 requires all three: `accent` from the hue and chroma of `main`, the neutrals from the hue of `base`, and 7:1 for `text`. The existing property tests check only contrast, distinctness and `bg`, which a constant palette also meets.
- Fix: in `test/brand-palette.test.ts`, assert that a `main` that is already readable comes back unchanged as `accent`, pin an adjusted one (`#5eead4` on white → light `#047769`, dark `#5eead4`), pin the neutrals on `#faf6ee`, and check 7:1 on an accepted base where `text` has to move (`#52d021`). Run the three mutations again.

### m1 (Minor): the fallback to the other lightness direction has no test

- Evidence: deleting the `if (colour === undefined && used.has(hex) && contrasts(hex))` line in `take` leaves 12 of 12 tests passing. The line is reachable: in a comparison of 103520 pairs, only `main: '#000000'`, `base: '#ababab'` changed, from a valid palette (`text` `#000000`, `accent` `#010101`) to the `base` error.
- Fix: add that pair as a test.

### n1 (nit): the PR body's open question is out of date

- Evidence: CI measures 920035 bytes for `./markdown`, not 920077. The local figure came from Node 25.9.0.
- Fix: replace the open question with the CI figure. The bundle check is no longer a reason to keep the PR as a draft.

## Verdict

converged: no (Blocker 0 / Major 1 / Minor 1 / nit 1)
