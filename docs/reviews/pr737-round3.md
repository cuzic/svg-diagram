# PR #737 review (Opus, round 3)

Target: fix/windows-cli @ a3698fbc (fix commit "fix(cli): PR #737 レビュー round 2 の指摘を直す"; reviewed as `git diff 6d8d3a7c HEAD -- . ':!docs'`)

## Conclusion
The round-2 Major is fixed. `typecheck` now builds one `cmd.exe` line with every argument quoted (`lib/win-cmd.ts:4`) and passes no args array (`typecheck.ts:104-107`). In Node's `normalizeSpawnArguments` (lib/child_process.js, v24.x), DEP0190 is emitted only when `args.length > 0`. With `shell: true` and a `cmd.exe` shell, Node builds `['/d', '/s', '/c', `"${command}"`]` with `windowsVerbatimArguments = true`. Node therefore wraps the whole line in one extra pair of quotes, and `/s` strips just that pair, which leaves `"tsc.cmd" "-p" "...\no ts proj\.svg-diagram-tsconfig.<id>.json" "--noEmit"` intact. The new Windows step runs this path for real: a global `npm install -g typescript`, a project with no typescript, and a folder with a space. It passed on Node 22.18.0 and lts/*, with no DEP0190 in the log.

The face check (`nameMatches`) and the macOS no-fontconfig step answer most of round-2 m1. On Windows, index 0 of every listed file is the family itself (Yu Gothic, Meiryo, Consolas, Courier New, Segoe UI Emoji), and each has an English name ID 1 that `getName(1, 'en')` finds (HarfBuzz matches `en` to `en-US`). So a real Windows machine that worked with index 0 still works. The macOS step built and checked `flow.ts` with `fc-match` off PATH, so a sans face of `ヒラギノ角ゴシック W3.ttc` was accepted. Dropping the explicit indexes has one side effect: Menlo's bold now resolves to the Regular face (m1). The new tests are sound. They run only in the Linux test job, so Windows signal semantics are not exercised.

Local runs: `tsc -p .` passes clean. `biome lint .` exits 0. The six named test files pass 115/115.

## Previous round
- M1: fixed. A single quoted command string goes to `shell: true` with no args, so there is no DEP0190 and the spaced `-p` path stays one argument. The new CI step (`.github/workflows/package.yml:119-131`) runs the PATH `tsc.cmd` branch from `no ts proj` and passes. `test/win-cmd.test.ts` covers the builder.
- m1: mostly fixed. Faces are checked against `FONT_STACKS` by name ID 1 (`lib/font-metrics.ts:107-124`), and the macOS table now runs in CI (`package.yml:109-118`). The step does not print which face was taken, and it never exercises mono or bold. Taking out `Menlo.ttc#1` makes the bold mono face wrong (see m1 below).
- m2: fixed. Every `SCRIPTS` command outside the own-help set is asserted to print `^svg-diagram <cmd> `. A same-process test checks that the script's PID is the launcher's and that SIGTERM ends it with signal SIGTERM (`test/cli.test.ts:330-356`). A return to `spawnSync` would fail the PID assertion. It is not flaky: the stub prints its PID in one write before any signal is sent, the 20 s guard kills a hung child, and the test job runs only on ubuntu-latest.
- n1: fixed by dropping Apple Color Emoji from the darwin table (`lib/font-metrics.ts:101`). An emoji is then measured from sans, or as 1em through `WIDE`. That trade-off is stated in the comment.

## Findings

### m1 (Minor): on macOS without fontconfig, bold mono in Menlo now uses the Regular face
Evidence: `lib/font-metrics.ts:100` changed `['Menlo.ttc#0', 'Menlo.ttc#1']` to `['Menlo.ttc', 'Menlo.ttc']`. `systemFont` now returns the first face that `accept` takes (`:114`), and `nameMatches` compares only name ID 1 (`:119-123`). Menlo is a four-style family (Regular, Bold, Italic, Bold Italic in that order), so name ID 1 is "Menlo" for all four faces. The bold lookup therefore accepts index 0, which is the Regular face. Widths do not change, because a monospaced bold face has the same advances. Outlines do change. `outlineFontFromFiles` (`:241-290`) is used by slides, overlay and the deck renderer (`slides-diagram.ts:84`, `overlay-diagram.ts:52`, `lib/present/render-deck.ts:115`), and they would draw bold code in regular strokes. This bites whenever `SFNSMono.ttf` is not accepted first, which depends on that file's name ID 1. On some macOS versions it is a hidden `.SF NS Mono` face rather than "SF Mono". That makes this the common macOS path, because a stock Mac has no `fc-match`. CI does not exercise it: `flow.ts` has no mono text.
Fix: keep a pinned index in the table (`'Menlo.ttc#1'`), and when an entry carries `#n`, have `systemFont` call `accept(file, n)` only. Alternatively, for `weight >= 600`, accept only a face whose name ID 2 / 17 says Bold or whose OS/2 weight is at least 600. Add one unit case, for example with `accept = (_, i) => i === 1` and a pinned bold entry.

### n1 (nit): a face that matches nothing is still loaded and cached in full, up to 16 times
Evidence: for a `.ttc`, `systemFont` tries indexes 0-15 (`lib/font-metrics.ts:114`) whatever the face count. Each try goes through `load()` (`:51-63`), which reads the whole file again, copies it into HarfBuzz, collects its code points and caches the result in `loaded` for the life of the process, rejected faces included. An index past the last face gives an empty face that is still loaded. Spike: 16 loads of a 4.5 MB font through harfbuzzjs took about 150 ms, and RSS reached about 180 MB. A large CJK collection costs proportionally more. This happens only when no face matches. For `sans`, `build` then fails anyway with the existing `measure: "font" — no sans font file found ...` message (`:136`). In the success path, index 0 matches on every Windows file, so the cost is one load.
Fix: optional. Stop at the first face whose name is empty, and read the name without caching (create the face from one shared blob, and call `load()` only for the face that is accepted).

### n2 (nit): within one .ttc, face order wins over stack order
Evidence: `nameMatches` accepts any name in the stack (`lib/font-metrics.ts:123`), and the faces are tried in file order. If `ヒラギノ角ゴシック W3.ttc` lists Hiragino Kaku Gothic ProN before Hiragino Sans, the ProN face is taken, even though Chromium follows the stack and would pick Hiragino Sans. The two share their kana and kanji design, so widths are likely the same. Nothing in CI shows which face was taken.
Fix: try the stack's names in order, as the outer loop, over the file's faces. Alternatively, have the macOS and Windows smoke steps print `resolveFontFile('sans')` and `resolveFontFile('mono', 700)`, as round 2 suggested.

### n3 (nit): `cmdLine` does not escape a backslash before the closing quote
Evidence: `lib/win-cmd.ts:4` wraps each argument as `"${a}"`. Behind `tsc.cmd`, Node's argv parser reads the line with the MSVC rules, where `\"` is a literal quote. A caller argument that ends in a backslash, such as `--outDir C:\out\`, therefore swallows the closing quote and merges with the next argument. The tool's own `-p` path never ends in `\`.
Fix: optional. Double any run of backslashes before the closing quote (`a.replace(/(\\*)$/, '$1$1')`), or note it in the existing `shortcut:` comment.

## CI
At a3698fbc, `smoke` passes on ubuntu, macOS and Windows, on both Node 22.18.0 and lts/*. That includes the new macOS no-fontconfig step and the Windows global-tsc step. `pack`, `golden`, `ooxml-xsd` and all three test shards pass too.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 1 / nit 3)
