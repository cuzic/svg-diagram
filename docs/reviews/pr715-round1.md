# PR #715 review (Opus, round 1)

Target: fix/typecheck-files @ ab631c329f3ef259c3f7ac6e4967817c926a7a5e

## Conclusion

The core change works: `svg-diagram typecheck <files>` no longer hits TS5042, checks only the given files (and what they import) with the project's options, keeps the project's `paths` when merging the tool's own `svg-diagram` mapping, overrides a project tsconfig's own `files`/`include`, and handles relative paths, absolute paths, `./` paths, paths outside the cwd, paths with spaces, `.mts` and `.tsx`. The temporary config is removed on every path I tried (pass, type errors, tsc config errors, the missing-file exit 2 which returns before the file is written). `check --typecheck` passes no arguments to typecheck and is unchanged.

Two things block the merge: CI is red because the side-effects inventory was not updated, and an explicit `-p` next to files now silently checks a different project and exits 0 for a file with type errors (on main the same command failed loudly with TS5042).

## Previous round

None.

## Findings

### F1 (Major): CI fails: the side-effects inventory count for typecheck.ts is stale

Evidence: CI `test (3/3)` fails on `test/side-effects.test.ts` "the side-effects inventory matches the TypeScript AST audit": `'typecheck.ts' => 112` actual vs `101` expected. Reproduced locally with `node --test test/side-effects.test.ts` (1 fail). `test (1/3)` failed separately on a 503 while downloading the Noto Sans JP font (infrastructure, unrelated; re-run).

Fix: set `"typecheck.ts": {"count": 112, ...}` in `test/fixtures/side-effects.json`.

### F2 (Blocker): `-p <config>` together with files silently drops the files and can pass a file with type errors

Evidence: in a project with `tsconfig.other.json` = `{"extends":"./tsconfig.json","include":["other/**/*.ts"]}` and `diagrams/bad.ts` containing `const n: number = 'x';`:

```
svg-diagram typecheck -p tsconfig.other.json diagrams/bad.ts   # exit 0, no output
```

The file goes into the temporary config, then the user's `-p` (passed through in `tscArgs` after the tool's own `-p <temp>`) wins, so tsc checks the other project and never sees `bad.ts`. The tool's `paths` mapping for `svg-diagram` is also lost (with a project that includes the file, `TS2307: Cannot find module 'svg-diagram'` appears). On main the same command failed with TS5042, so this turns a loud failure into a silent pass. `--project=x` is rejected by tsc (TS5023), so only the space-separated form is affected.

Fix: when `files.length` and `tscArgs` contains `-p` / `--project`, either exit 2 with a message ("files and -p cannot be combined"), or use that config as the `extends` base instead of `./tsconfig.json` and drop it from `tscArgs`. Add a test for whichever is chosen.

### F3 (Minor): ambient declarations reachable only through the project's `include` are lost

Evidence: `diagrams/env.d.ts` with `declare const GLOBAL_X: number;` and `diagrams/amb.ts` using `GLOBAL_X`: `svg-diagram typecheck` passes for that file, `svg-diagram typecheck diagrams/amb.ts` fails with `TS2304: Cannot find name 'GLOBAL_X'`, because `include: []` drops every non-imported `.d.ts`. This is how `tsc file.ts` behaves too and the result is a loud false failure, not a silent pass; projects made by `init` have no such files.

Fix: keep the project's `.d.ts` files (e.g. `include` = the project's include globs narrowed to `**/*.d.ts`), or mention the limitation in the README line.

### F4 (Minor): an option value that ends in `.ts` is taken as a source file

Evidence: `svg-diagram typecheck --generateTrace trace.ts diagrams/good.ts` exits 2 with "ファイルが見つからない: trace.ts"; if the path existed it would be type-checked as a source and `--generateTrace` would consume the next argument. `isSource` looks at each argument alone, not at whether the previous one is an option that takes a value.

Fix: skip the argument after an option that takes a value (at least `-p`/`--project`, `--generateTrace`, `--tsBuildInfoFile`), or accept this and say "files first, options after" in the usage line.

### F5 (nit): `.js` / `.mjs` sources still give TS5042

Evidence: `svg-diagram typecheck diagrams/j.js` prints `TS5042` (exit 1), since `isSource` only matches `.[cm]?tsx?`. Diagrams are `.ts`, so this rarely matters.

Fix: extend the regex to `\.[cm]?[jt]sx?$`, or leave as is.

### F6 (nit): the new test does not cover the temporary-config cleanup or option pass-through with files

Evidence: the test checks exit codes and messages only. Cleanup and `--pretty false` with files work (checked by hand), but nothing guards them.

Fix: in the existing test, assert no `.svg-diagram-tsconfig.*.json` is left in `dir` after the three runs.

## Verdict

converged: no (Blocker 1 / Major 1 / Minor 2 / nit 2)
