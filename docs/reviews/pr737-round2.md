# PR #737 review (Opus, round 2)

Target: fix/windows-cli @ 3ed2b2d1 (fixes in d615bc63 and 9d9ae1b9; reviewed as `git diff e46e5f39 HEAD -- . ':!docs'`, minus the main merge's own changes)

## Conclusion
The round-1 Blocker and M1 are fixed. `build` and `check` now measure with the stock Windows fonts and need no browser. The smoke jobs at 3ed2b2d1 pass on windows-latest in pwsh, Windows PowerShell 5.1 and cmd, from a folder with a space in its name. The launcher runs the script in its own process. A spike with a stand-in `serve-diagram.ts` behind the launcher showed one process: SIGINT reached the script's own handler, the exit code was 0, and nothing was left running. No dispatched script depends on the launcher being a separate process. Every child that a script spawns (the drift pool, `check --typecheck`, `annotate`→`build`, `build`→`lint`, the markdown worker, `serve`'s render Worker) takes its path from `import.meta.dirname`, `import.meta.filename` or `import.meta.url`, never from `process.argv[1]`. The scripts that read `process.argv` see the rewritten array. The launcher imports only Node built-ins before the version check, and on real Node 18.20.8 and 20.20.2 it still prints the floor message and exits 2.

One half of M2 is still open. The temporary tsconfig path goes through `cmd.exe` unquoted, so the PATH-`tsc.cmd` branch of `typecheck` still breaks in a folder with a space. The new smoke cannot catch this, because it reaches `tsc` through the project's own typescript.

Local runs: `tsc -p .` passes clean. `biome lint .` exits 0 (warnings and infos only). The five named test files pass 113/113.

## Previous round
- B1: fixed. `systemFont()` (lib/font-metrics.ts:85-114) is the fallback when `fc-match` is missing. CI's Windows `build` and `check` pass without Chromium.
- M1: fixed. `process.argv` is rewritten, then the script is imported (bin/svg-diagram.js:75-77). The spike above confirms one PID and the script's own SIGINT handling. The kill test that round 1 asked for was not added (see m2).
- M2: half fixed. A spaced `tsc.cmd` is quoted again, and the dead `cmd /d /s /c` wrapper is gone. A spaced project path still breaks (carried as M1 below).
- m1: fixed. `spec --help` prints its usage line. No test was added (see m2).
- m2: fixed. Each shell step has `!cancelled()`, and each shell first checks that an unknown command fails its step (exit 2).
- m3: partly fixed. `typecheck` and a folder with a space were added. `md`, `notes` and a global install were not, so the PATH `tsc.cmd` branch is still never run (see M1).
- n1: open, deferred as agreed (`isMain` built on `URL.pathname` in three direct-run lib scripts).
- n2: no change was needed. The suggested comment was not added, which is fine.

## Findings

### M1 (Major): `typecheck` through a PATH `tsc.cmd` still breaks when the project folder has a space (round-1 M2, second half)
Evidence: `typecheck.ts:73` makes `temp` absolute (`path.resolve(...)`), and line 98 passes it as `-p`. Lines 103-104 then run `spawnSync('"<tsc.cmd>"', [...tsc.args, '-p', config, '--noEmit', ...tscArgs], {shell: true})`. With `shell: true`, Node joins the command and its arguments with plain spaces. It does not quote them, and Node 25 says so itself: `[DEP0190] DeprecationWarning: Passing args to a child process with shell option true ... the arguments are not escaped, only concatenated.` In `C:\Users\First Last\proj`, `cmd.exe` therefore receives `-p C:\Users\First Last\proj\.svg-diagram-tsconfig.<id>.json`, and tsc reads `-p C:\Users\First`. This branch always writes the temporary config: an install that reaches the PATH branch (for example `pnpm add -g svg-diagram typescript`) also sets `paths`. On Node 24 and later, every run in this branch also prints the DEP0190 warning. The new smoke step (`.github/workflows/package.yml:60`, `:85`) installs typescript into the project. `typecheck` therefore takes the `process.execPath` branch (`typecheck.ts:34`), and the spaced folder passes there without ever reaching this code.
Fix: on the shell path, build one command string with every argument quoted and pass no args array, for example `spawnSync([tsc.cmd, '-p', config, '--noEmit', ...tscArgs].map(a => `"${a}"`).join(' '), {stdio: 'inherit', shell: true})`. That quotes both the spaced path and the user's arguments, and it avoids DEP0190. A smaller fix is to pass `path.basename(temp)` as `-p` (the cwd is the project), but that leaves the caller's own arguments unquoted. Add a unit test for the command builder with a spaced path. In the Windows smoke, add one `typecheck` run from a second spaced folder that has no local typescript, with `pnpm add -g typescript` on PATH and `SVG_DIAGRAM_NO_OWN_TS=1`.

### m1 (Minor): `systemFont()` accepts a file without checking which face it is, and the macOS table never runs in CI
Evidence: `lib/font-metrics.ts:106-114` returns the first path in the table that exists. It never compares the face's family name with the stack. `discover()` does make that comparison for fc-match's answer (line 80): "accepted only when it answers with that very family". The `.ttc` indexes are therefore trusted, not checked: `YuGothR.ttc#0` (Yu Gothic, not Yu Gothic UI, whose kana widths differ) and `ヒラギノ角ゴシック W3.ttc#0` (Hiragino Sans, not Hiragino Kaku Gothic ProN). The unit test (`test/font-metrics-unit.test.ts:151-165`) uses empty files, and CI never logs which face was loaded. The macOS runner has Homebrew's `fc-match`, so the `darwin` entries (lines 97-102) never run anywhere. Among them is `SFNSMono.ttf` for 'SF Mono'. That is a system font, and it is unverified whether Chromium resolves 'SF Mono' to it or falls back to Menlo, whose advance differs. The bold of the variable SFNSMono is fine: `advance()` sets `wght` (line 138). Windows-first order (Yu Gothic before Meiryo, Consolas before Courier New, Segoe UI Emoji) matches the Chromium pick, since Hiragino and the earlier mono families are absent there.
Fix: after `load()`, accept the file only if its name-ID-1 family (`Loaded.name`) is one of `FONT_STACKS[family]`, and otherwise try the next entry. In the Windows smoke, print `resolveFontFile('sans')` and `resolveFontFile('mono', 700)` and assert the names ("Yu Gothic", "Consolas"). Run the macOS job once with `fc-match` hidden from PATH. Compare `"measure": "font"` with `"measure": "chromium"` on a short sans and mono line there, or drop the macOS entries until someone has checked them.

### m2 (Minor): the tests round 1 asked for were not added
Evidence: the `--help` test (`test/cli.test.ts:924-925`) still loops over `build`, `pptx-deck` and `deck` only. Nothing asserts that every `SCRIPTS` key outside the own-help set has a usage line, which is the check that would have caught round-1 m1. No test kills the launcher's PID and checks that the command is gone, which is the regression test for round-1 M1. The in-process launcher fixes M1 today, but nothing stops it from going back to `spawnSync`.
Fix: in that test, loop over every `SCRIPTS` key except `check`, `overlay`, `annotate` and `site`, and assert a `^svg-diagram <cmd> ` line. Add a POSIX-only test like the spike: a temporary root with `bin/svg-diagram.js` and a looping `serve-diagram.ts`. Send SIGINT or SIGTERM to the launcher, then assert that its exit status is the script's own and that no process is left.

### n1 (nit): on macOS without fontconfig, an emoji fallback reads Apple Color Emoji whole (~200 MB) into HarfBuzz
Evidence: `lib/font-metrics.ts:101` names `Apple Color Emoji.ttc`. `fallbackFonts()` (line 151) loads it the first time any character is missing from the primary font, and `load()` (lines 56-57) reads the file and then copies it. Spike: a 200 MB blob loaded through harfbuzzjs takes ~0.4 s and ~470 MB RSS. It works (sbix is handled by `lib/emoji-color.ts`), but every such process pays that cost once.
Fix: none needed now. If it shows up in practice, read the advance from a small table, or let `fonts.emoji` in `.svg-diagram.json` name a smaller font.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 2 / nit 1)
