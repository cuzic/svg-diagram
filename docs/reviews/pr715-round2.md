# PR #715 review (Opus, round 2)

Target: fix/typecheck-files @ 8ee663fc91372aaef4f09b2466dab4af437a719c

## Conclusion

The round 1 fixes hold. The side-effects inventory test passes, files given together with `-p` / `--project` / `--project=` now exit 2 with a reason, a global `.d.ts` that nothing imports is visible again, and the test checks that the temporary config is removed. Removing `include: ['**/*.d.ts']` or the `rmSync` call makes the new test fail. `-p` without files and the plain `typecheck` work as before.

The new `include: ['**/*.d.ts']` / `exclude: ['node_modules', 'dist']` goes too far the other way. It replaces the project's include and exclude, so file mode reads every declaration file in the tree, including folders the project leaves out on purpose. Checking one file can then pass where checking the whole project fails, or fail where it passes. Neither case affects a project made by `init` that has no other `.d.ts` files, so I rate it Minor. Nothing blocks the merge.

## Previous round

- F1 (Major): fixed. `test/side-effects.test.ts` passes locally with count 118.
- F2 (Blocker): fixed for `-p`, `--project x` and `--project=x` (exit 2, with a test). The upper-case spellings `-P` and `--Project` still get through (F8).
- F3 (Minor): fixed. An unimported global `.d.ts` is visible and the test covers it. The fix overshoots (F7).
- F4 (Minor): deliberately unfixed, as stated in the PR body. Unchanged.
- F5 (nit): deliberately unfixed, as stated in the PR body. Unchanged.
- F6 (nit): fixed. The test asserts that no `.svg-diagram-tsconfig.*.json` is left behind, and it fails if the cleanup is removed.

## Findings

### F7 (Minor): file mode ignores the project's include and exclude for declaration files

Evidence: the temporary config sets `include: ['**/*.d.ts']` and `exclude: ['node_modules', 'dist']`. Because these are set on the child config, they replace the project's own `include` / `exclude` instead of narrowing them. In an `init` project whose include is `diagrams/**/*.ts`:

- `--listFiles` for `typecheck diagrams/a.ts` lists `legacy/old.d.ts`, `src/vite-env.d.ts`, `build/out.d.ts` and `packages/a/dist/index.d.ts`. The `dist` exclude only matches the top-level `dist`. Nested `node_modules` stay out, as they should.
- Silent pass: with a project tsconfig of `"exclude": ["diagrams/old"]`, `diagrams/old/o.d.ts` holding `declare const OLD: number;` and `diagrams/z.ts` holding `export const z: number = OLD;`, `typecheck diagrams/z.ts` exits 0. The whole-project `typecheck` fails with `TS2304: Cannot find name 'OLD'`. The same happens for a global that is declared only outside the project's include (`legacy/x.d.ts`).
- False failure: with `--skipLibCheck false`, which is the TypeScript default for a hand-written tsconfig, `typecheck diagrams/a.ts` exits 1 on errors in files the project never checks: TS2451 against `legacy/old.d.ts`, TS2307 and TS2304 in `packages/a/dist/index.d.ts`, and TS2688 for `vite/client` in `src/vite-env.d.ts`. The whole-project check exits 0.

Projects made by `init` have `skipLibCheck: true`, and diagrams rarely use globals, so the realistic impact is small. Speed is not an issue: 100k extra files in the tree added about 0.1 s with TypeScript 7.0.2.

Fix: when there is a project tsconfig, leave `exclude` out of the temporary config so the project's exclude is inherited. Ideally, also build `include` from the project's own include globs narrowed to declarations, for example `diagrams/**/*.ts` becomes `diagrams/**/*.d.ts`. Add a case with an excluded `.d.ts` to the existing test.

### F8 (nit): `-P` / `--Project` bypass the F2 guard

Evidence: tsc reads option names case-insensitively. `typecheck -P tsconfig.other.json diagrams/bad.ts` (also with `--Project` or `--PROJECT`) exits 0 without checking `bad.ts`, where `diagrams/bad.ts` holds `const n: number = 'x'`. That is the F2 silent pass. Few people would type it this way.

Fix: compare the option name case-insensitively, for example `/^(-p|--project)(=|$)/i`.

## CI

All checks pass at the target SHA: golden, ooxml-xsd and test 1/3, 2/3 and 3/3.

## Verdict

converged: yes (Blocker 0 / Major 0 / Minor 1 / nit 1)
