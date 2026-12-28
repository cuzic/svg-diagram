# PR #752 review, round 2 (typeless .ts sources resolve as module-typescript; version 0.12.0)

## Target

Branch `fix/typeless-warning` at `a9005bc84877a673235bccb9317a0ab70c1b6801` (fix commit a9005bc8 on top of the round 1 review
commit ce243bd9). Reviewed `git diff ce243bd9 a9005bc8` (`lib/resolve-hook.ts`, `test/typeless-source.test.ts`) and the whole of
`lib/resolve-hook.ts`.

Checks on Node 25.9: `tsc -p .` exits 0; `biome lint .` exits 0 (warnings/infos only, as on main);
`node --test test/typeless-source.test.ts test/package.test.ts test/side-effects.test.ts` 17/17 pass (the new dynamic-import test included).

Regex probe of `/^\s*(?:import\b(?!\s*[(.])|export\b)/m`: true for `import type {X} from`, `import {x} from`, `import\n{x} from`,
`import x from`, `export default`, `export {}`, `export type A`; false for `import('x')`, `  import ('x')`, `import\n('x')`,
`import.meta.url`, `exports.a = 1`, `importFoo()`. The lookahead's `\s*` backtracks, so `import (` with spaces or a newline before
the paren is still excluded. ESM detection for every static import/export form is intact.

Spike (temporary directory, `package.json` without `"type"`, hook installed with `installResolveHook()`): a CommonJS `.ts` with
`import('node:path')` on its own line loads as CommonJS (fixed); a CommonJS `.ts` whose first line is `import type {Stats} from 'node:fs'`
and that ends in `module.exports = ...` fails (see m2); the same file loads as CommonJS without the hook.

## Conclusion

All round 1 findings are handled. The Blocker is gone (tsc passes), the dynamic-import case is fixed and tested, and switching the guard
to `local()` is correct: it adds the `/node_modules/` exclusion asked for in n1, and its extra `OWN` exclusion only drops svg-diagram's
own `lib/` files, which always resolve with a format already (the package is `"type": "module"`), so `typed()` never changed them.
One remaining case of the same class as m1 (type-only imports in a CommonJS `.ts`) is Minor and does not block.

## Previous round

- B1: fixed — message is now `args.join(' ')`; `tsc -p .` passes.
- m1: fixed — `import(` / `import.` excluded by the lookahead; template-literal limit noted in the comment; regression test added (it would fail with the old regex, whose `^\s*import\b` matches `  import('node:path');`).
- n1: fixed — `!local(url)` skips `node_modules` (and svg-diagram's own files, harmlessly).
- n2: handled — `shortcut:` comment added, no cache (accepted).
- n3: not addressed — `import.meta` / top-level `await` only files still warn; acceptable, diagram sources have `export default`.

## Findings

### m2 (Minor): a CommonJS `.ts` with `import type` / `export type` / `export interface` lines is forced to ESM

`lib/resolve-hook.ts:64`: `import type {X} from '...'` and `export type` / `export interface` are erased by type stripping, so Node's own
detection sees a CommonJS file and loads it as one (base: works, with the warning only for the ESM importer). With this PR the file
resolves as `module-typescript` and breaks: imported by default it fails with
`The requested module './cjs-type.ts' does not provide an export named 'default'`.
Same small population as m1 (typeless projects with CommonJS `.ts` helpers), but type-only imports are common in TypeScript helpers.

Fix: `/^\s*(?:import\b(?!\s*(?:[(.]|type\s))|export\b(?!\s+(?:type|interface)\s))/m` — probed: `import type {X}`, `export type A`,
`export interface I` false; `import {type X}`, `import {x}`, `export default`, `export {}`, `export const` true. An ESM file whose only
module syntax is type-only lines would then warn again, which is harmless. Add the case to the CommonJS test.

### nit1: the new test only builds; it does not assert the warning stays absent for the ESM source

`test/typeless-source.test.ts:35-47` checks `status === 0` only. Fine for its purpose (the CommonJS helper still loads); noting it so no one
reads it as covering the warning.

## Verdict

converged: yes (Blocker 0 / Major 0 / Minor 1 / nit 1)
