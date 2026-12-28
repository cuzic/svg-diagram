# PR #752 review, round 1 (typeless .ts sources resolve as module-typescript; version 0.12.0)

## Target

Branch `fix/typeless-warning` at `c3993ff05f5af12913c207d66f0a0fd308a7eb2d` (commits c28a89b0, c3993ff0), base `origin/main`.
Read: `lib/resolve-hook.ts` (whole file), `test/typeless-source.test.ts`, `package.json`, the readers of the version
(`build-diagram.ts:72`, `drift-cache-io.ts:33-34`, `check-diagram.ts:440-507`, `test/package.test.ts:14-17`, `README.md:37`), `.github/workflows/test.yml`.

Tried (spikes in a temporary directory with a `package.json` that has no `"type"`; the hook loaded with `installResolveHook()` from an `.mjs` and a `.cjs` entry; the base hook from a worktree of `origin/main` for comparison):

| file | base (main) | this PR |
|---|---|---|
| ESM `.ts` (`import` / `export default`) | loads, MODULE_TYPELESS_PACKAGE_JSON warning | loads, no warning (import and require) |
| CJS `.ts` (`module.exports`, no import/export) | loads as CJS | loads as CJS |
| CJS `.ts` with a line `import('node:os').then(...)` | loads as CJS | **fails: `module is not defined in ES module scope`** |
| CJS `.ts` with a template literal whose line starts with `import` | loads as CJS | **fails: `module is not defined in ES module scope`** |
| `import os = require('node:os')` | ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX (strip-only) | same |
| ESM `.ts` with only `import.meta` | loads, warning | loads, warning (unchanged) |
| `.ts` under `node_modules` | ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING | same |
| `x.ts?svg-diagram-fresh=1` importing a CJS helper; `esm.ts?svg-diagram-fresh=2` | loads | loads, no warning, format kept through `tagged` |

The same rows on Node 22.18.0 (the engines floor, via `npx node@22.18.0`): identical results; `module-typescript` is honoured as a
resolve-returned format there, and `node --test test/typeless-source.test.ts` passes on 22.18.0.

Checks on the current Node (25.x): `node --test test/typeless-source.test.ts test/package.test.ts test/side-effects.test.ts` 16/16;
the 50 test files that use `resolve-hook` / `load-source` plus `test/cli.test.ts`: 849 tests, 844 pass, 2 fail
(`sans 700 14px/20px: atoms agree with Chromium`, local Chromium font differences, unrelated to this PR), 3 skipped/todo.
`biome lint .` exits 0. **`tsc -p .` fails** (see B1); CI's `test (1/3)` job fails at its `pnpm typecheck` step for the same reason.

## Conclusion

The approach is sound: Node honours a resolve-returned `module-typescript` on both 22.18 and current Node, the format survives the
fresh-query rewrite, `.mts` / `.cts` / typed packages / svg-diagram's own modules (already `module-typescript` from the package's
`"type": "module"`) are untouched, and `file:///C:/...` URLs read fine through `new URL()`. The version bump is safe: the tool
version is read only into provenance (`build-diagram.ts:72`), the drift-cache hash and `test/package.test.ts`'s `\d+.\d+.\d+` check;
the golden check passes (`check --drift --rebuild` on an example still reports the stored version, and CI's golden job passed).

But the new test does not typecheck, which breaks CI, and the heuristic turns two kinds of working CommonJS `.ts` into ESM.

## Findings

### B1 (Blocker): `test/typeless-source.test.ts` does not typecheck; CI `pnpm typecheck` fails

`test/typeless-source.test.ts:29`: `assert.doesNotMatch(r.stderr, /MODULE_TYPELESS_PACKAGE_JSON/, args[0]);` — under
`noUncheckedIndexedAccess`, `args[0]` is `string | undefined`, and `doesNotMatch`'s message is `string | Error`:
`error TS2769: No overload matches this call`. `tsc -p .` on `origin/main` passes, so this is new. The PR text says tsc passed.

Fix: iterate over named commands, e.g. `for (const [cmd, ...rest] of [['build', ...], ['check', ...]] as const)` and use `cmd`,
or simply pass `` `${args[0]}` `` / `args.join(' ')` as the message.

### m1 (Minor): a CommonJS `.ts` with a line starting `import(` or a template-literal line starting `import`/`export` is forced to ESM

`lib/resolve-hook.ts:63` `const ESM_SYNTAX = /^\s*(?:import|export)\b/m;` matches `import('x').then(...)` (dynamic import is valid
CommonJS) and any line inside a multi-line template literal or string that begins with `import` / `export` (for example a code sample).
Node's own detection loads those files as CommonJS (base: OK, no warning); with this PR they load as ESM and fail with
`module is not defined in ES module scope` — a regression from "works quietly" to "breaks", with an error that does not point at the hook.
Only typeless projects with CommonJS `.ts` helpers are affected, so the population is small. `import x = require()` and `export =` are
not a concern: strip-only mode rejects them with or without the hook.

Fix: exclude the forms that are not module syntax: `/^\s*(?:import\b(?!\s*[(.])|export\b)/m` (also excludes `import.meta`, which is ESM
anyway, so nothing is lost). Checked against the spike files: dynamic import → false, ESM → true, plain CJS → false. The template-literal
case cannot be fixed by a regex; a comment naming it as the known limit is enough. Add the dynamic-import CJS helper to the test.

### n1 (nit): `.ts` under `node_modules` is read for nothing

`lib/resolve-hook.ts:66` reads every `.ts` with no format, including ones under `node_modules`; Node refuses to strip those anyway
(same ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING with and without the hook). Fix: `if (r.format != null || !local(url) || ...)`
(the existing `local()` at line 45), which also states the intent.

### n2 (nit): one synchronous read per resolution, not per file

`lib/resolve-hook.ts:67` re-reads the file on every resolve call, i.e. once per import edge (and again each fresh re-load in `serve`).
Cheap next to type stripping and only in typeless projects, so acceptable; a `Map<url, boolean>` keyed by the query-less URL would
remove the repeats but would then miss an edit that adds the first `import` in a watched file. Leaving it as is is fine; worth a
`shortcut:` comment.

### n3 (nit): false negatives keep the warning

An ESM `.ts` whose only module syntax is `import.meta` or top-level `await` (no import/export line) still warns (confirmed with an
`import.meta`-only file). Diagram sources always have `export default`, so this does not affect the PR's goal; mention it in the comment
at `lib/resolve-hook.ts:60-62` if desired.

## Verdict

converged: no (Blocker 1 / Major 0 / Minor 1 / nit 3)
