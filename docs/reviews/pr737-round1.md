# PR #737 review (Opus, round 1)

Target: fix/windows-cli @ 1bae7bfa

## Conclusion
The two diagnosed causes are fixed. `build-diagram.ts` now imports through `pathToFileURL`, and a grep of the shipped sources (`*.ts`, `lib/**/*.ts`) finds no other dynamic import of a raw path: everything else goes through `lib/load-source.ts`, uses literal specifiers, or builds `new URL(..., import.meta.url)`. The Node launcher works through the pnpm Windows shim: `--help` passes on windows-latest in the new workflow. It also runs from an extensionless symlink to a clone, from a pnpm-installed tgz, and from a symlink into node_modules. On real Node 18.20 and 20.20 it parses, prints the floor message and exits 2.

The PR still does not meet its own goal. Its new workflow fails on both Windows jobs, because `build` on a stock Windows machine has no font source (B1). The launcher also changed `exec` into a child process, and that leaves long-running commands orphaned when the launcher is killed (M1). The `typecheck` change makes the `tsc.cmd` path worse than main for paths with spaces (M2).

Local runs: `tsc -p .` clean. `biome lint .` exits 0 with warnings only, none in the changed files. The five named test files pass (99/99). `pnpm pack`, then `pnpm add -D` into an empty project, then `build` and `check --strict` all pass on Linux.

## Findings

### B1 (Blocker): `build` still fails on Windows; the new `package` workflow is red on windows-latest (both Node versions)
Evidence: CI run for 1bae7bfa, job "smoke (windows-latest, Node 22.18.0)", step pwsh, line 77 of `.github/workflows/package.yml`:
```
svg-diagram: measure: "font" — no bold sans font file found (fontconfig's fc-match did not find any family of 'Hiragino Sans',...,'Yu Gothic','YuGothic',Meiryo,...)
✗ flow.ts: ...dist\lib\browser.js:34:15: playwright-chromium is not installed, and this needs a browser.
```
`lib/font-metrics.ts:75` finds font files only through `fc-match`. Windows has no fontconfig, so measuring falls back to Chromium, which a fresh `pnpm add -D svg-diagram` does not install. The user's case from the PR body, `svg-diagram build x.ts` on Windows 11, therefore still exits 1. The error is just a different one now. macOS passes only because the runner image happens to ship Homebrew's `fc-match` (`/usr/bin/fc-match` is present there). A stock Mac without Homebrew fontconfig would hit the same path. Linux passes because the workflow installs `fonts-noto-cjk` (line 51).
The Windows PowerShell 5.1 and cmd steps never ran: they come after the failing pwsh step.
Fix: give `discover()` a fallback when `fc-match` is missing. Look up the stack's families in the platform font folders: `%WINDIR%\Fonts` (`YuGothR.ttc`/`YuGothB.ttc`, `meiryo.ttc`/`meiryob.ttc`; `consola.ttf`/`consolab.ttf` for mono; `seguiemj.ttf`) and `/System/Library/Fonts` plus `/Library/Fonts` on macOS (`ヒラギノ角ゴシック W3.ttc`/`W6.ttc`). Then the stock OS fonts measure without a browser. If that is out of scope, the PR must not claim Windows support: the README line "Linux・macOS・Windows で動く" would need to name the `fonts` setting in `.svg-diagram.json` (or `SVG_DIAGRAM_CHROMIUM`) as a requirement, and the workflow would write that config on Windows. The first fix is the one that solves the user's problem.

### M1 (Major): the launcher no longer `exec`s. Killing it orphans the command (`serve`, `show`, `typecheck`'s tsc), and Ctrl-C exit codes change
Evidence: `bin/svg-diagram.js:72-75` uses `spawnSync(process.execPath, [file, ...args], {stdio: 'inherit'})`. The old launcher's `exec node ...` (`git show origin/main:bin/svg-diagram`) replaced the shell, so the PID the caller holds was the command itself. Spike: a stand-in `serve-diagram.ts` that loops, started through the new launcher, then `kill -TERM <launcher pid>`. The launcher exits 143 and the child keeps running. For `svg-diagram serve` that leaves a server holding the port after `timeout`, a CI cancel, a process manager or an agent harness kills the PID it started. Ctrl-C is also different: `serve-diagram.ts:454` handles SIGINT and exits 0, and `typecheck.ts:101` ignores SIGINT so it can delete its temporary config. The launcher has no handler, so it dies at once with 130, and the shell prompt returns while the child is still cleaning up. Every command also pays for a second Node start.
Fix: run the script in the launcher's own process, which is what `exec` did:
```js
process.argv = [process.execPath, file, ...args];
await import(pathToFileURL(file).href);
```
That keeps one PID, so signals, exit codes and stdin behave as before. The `isMain` checks that compare `process.argv[1]` keep working because `argv[1]` is the script. If a child process must stay, use async `spawn` and forward SIGINT/SIGTERM/SIGHUP to it (with no-op handlers in the parent), then exit with the child's code or signal. In either case, add a test that kills the launcher PID and checks that the child is gone.

### M2 (Major): `typecheck` via `cmd.exe /d /s /c` breaks when `tsc.cmd` or the temporary config sits under a path with spaces. Main handled the first case
Evidence: `typecheck.ts:38` sets `tsc = {cmd: ComSpec, args: ['/d', '/s', '/c', g]}`, and line 104 spawns it with the default argument quoting. libuv quotes each argument that contains a space on its own, so the command line becomes `cmd.exe /d /s /c "C:\Program Files\nodejs\tsc.cmd" -p C:\proj\.svg-diagram-tsconfig.json --noEmit`. With `/s`, cmd strips the first and the last quote on the line, which leaves `C:\Program` as the command. The temporary config is always used on this branch (a global install sets `paths`), so a project under `C:\Users\First Last\...` or `OneDrive - Company` breaks the same way. Main called `spawnSync('"<tsc.cmd>"', args, {shell: true})`, and Node wraps the whole line in one more pair of quotes, so a spaced `tsc.cmd` worked there. Lines 102-104 are now dead: `tsc.args` is never empty, so `shell` is always false. The comment there ("quoted: it may sit under Program Files") describes code that no longer runs.
Fix: do what Node's `shell: true` does, with each argument quoted:
`spawnSync(ComSpec, ['/d', '/s', '/c', `"${[g, ...rest].map(a => `"${a}"`).join(' ')}"`], {windowsVerbatimArguments: true, stdio: 'inherit'})`, and delete the dead `shell` branch. Add a unit test of the command-line builder for a path with spaces. CI on Linux cannot reach the branch, and the workflow does not run `typecheck`.

### m1 (Minor): `svg-diagram spec --help` now prints an empty line and exits 0 (was: its usage line)
Evidence: `bin/svg-diagram.js:9-29` copied only header lines 2-20 of the old script into `USAGE`. The old `--help` grep also matched line 23 (`# svg-diagram spec <spec.json> --part ...`). `spec` is in `SCRIPTS` and not in the own-help list, so line 66 prints `''.join` → `\n`. Confirmed: the new launcher prints an empty line with status 0, and the old one printed the spec line.
Fix: keep the spec usage in a separate list that `--help` consults, the way the old header did, and add `spec` to the test at `test/cli.test.ts` "bin --help / -h". Better still, assert that every key of `SCRIPTS` outside the own-help set has at least one usage line.

### m2 (Minor): the workflow hides later shells behind the first failure and never checks that a failing command fails each shell's step
Evidence: `.github/workflows/package.yml:70`, `:81` and `:90` are sequential steps with the default `if: success()`. In this run the 5.1 and cmd steps were skipped after pwsh failed, so they were never exercised. Each shell's error handling (`$PSNativeCommandUseErrorActionPreference`, `if ($LASTEXITCODE)`, `call ... || exit /b 1`) is checked only by chance. Here pwsh did fail correctly, but cmd's `call <shim> || exit /b 1` has never been seen failing.
Fix: add `if: runner.os == 'Windows' && !cancelled()` to each Windows shell step. In each shell, also assert one expected failure, for example that `svg-diagram nosuch` exits 2 (pwsh: `& pnpm exec svg-diagram nosuch; if ($LASTEXITCODE -ne 2) { throw }`; cmd: `call pnpm exec svg-diagram nosuch` followed by `if not errorlevel 2 exit /b 1`).

### m3 (Minor): the smoke covers only `--help`, `build` and `check`. The other Windows-sensitive paths go unexercised
Evidence: the PR changes `typecheck` (M2) and claims Windows support for the CLI as a whole, but `package.yml` runs neither `typecheck` nor `md`, `notes` or `icons list`, and it has no global install (`pnpm add -g`), which is the only way to reach the PATH `tsc.cmd` branch.
Fix: add `notes flow.ts` and `md` on a one-line page. Add `typecheck` in the project, after `pnpm add -D typescript @types/node`. Also run a working directory with a space in its name (for example `"$RUNNER_TEMP/my proj"`), which would have caught M2.

### n1 (Nit): `isMain` checks built on `new URL(import.meta.url).pathname` are wrong on Windows
Evidence: `lib/slide-budget.ts:76`, `lib/slide-index.ts:95` and `lib/export-and-check.ts:102`. `pathname` is `/C:/...`, so the comparison with `path.resolve(argv[1])` never matches. These files are not on the CLI paths (direct-run scripts for the Slidev export, already listed under "残したもの"), so this is a nit.
Fix: `fileURLToPath(import.meta.url)`, when they are next touched.

### n2 (Nit): the Node-floor test fakes `process.versions.node` through `--import data:`
That checks the comparison and the message, which is what changed, and both layouts (dist/ and source) are covered. It cannot show that the file parses on an old Node, because the test always runs on the current one. This round checked that by hand: on Node 18.20.8 and 20.20.2 the launcher exits 2 with the expected message. No change needed. A comment in the test could say the launcher must stay plain ESM with no syntax newer than Node 18.

## Verdict
converged: no (Blocker 1 / Major 2 / Minor 3 / nit 2)
