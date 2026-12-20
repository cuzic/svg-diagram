# PR #627 review (Opus, round 1)

Target: fix/cli-help @ 4109b6a14b0156565eb33762fab2aa46c059feb7

## Conclusion
`--help` / `-h` works for every known command that has no help of its own (build, spec, show, lint, preview, icons, diff, md, serve, typecheck, pptx-deck, deck; each exits 0 and prints its header line). But the new block also runs for unknown commands. For those, `grep` finds no line, and `set -euo pipefail` stops the script with exit 1 and no output. Before this PR, a typo such as `svg-diagram buid --help` printed the command list and exited 2. converged: no, because this is a regression in the message for a specific input.

## Previous round
(round 1: none)

## Findings
### M1 (Major): `svg-diagram <unknown> --help` now exits 1 silently instead of printing the command list (exit 2)
- Evidence: I ran `bash bin/svg-diagram buid --help`. On this head it prints nothing and exits 1. With `bin/svg-diagram` from origin/main, it prints the usage list and exits 2. Cause: bin/svg-diagram:38. `grep "^# svg-diagram $cmd "` matches nothing, and with `pipefail` plus `set -e` the failed pipeline ends the script before `exit 0` and before the `*)` fallback. CI is green because no test covers this case.
- Fix: print the line only when grep finds one, e.g. `if u=$(grep ...); then echo "${u//# /}"; exit 0; fi`. Otherwise fall through to the existing `*)` branch. Add a test that `<unknown> --help` exits 2 and prints the list.

### m1 (Minor): No test pins the exclusion list (check, overlay, annotate, site)
- Evidence: read. `grep -n -- --help test/*.ts` finds only the new test. If `check|` is dropped from the case at bin/svg-diagram:36, `svg-diagram check --help` prints the one header line instead of check's own longer help, and no test fails.
- Fix: in the new test, assert that `check --help` (through BIN) prints more than the header line, e.g. matches a line found only in check's own help.

### n1 (nit): The `-h` / `--help` scan also catches option values and runs before `--`
- Evidence: read. `svg-diagram deck a.svg --title -h` prints the usage line instead of making a deck titled "-h". `$cmd` is also used as a regex, so `svg-diagram '.*' --help` prints every header line with exit 0. Both inputs are contrived.
- Fix: optional. Stop the scan at `--` and quote `$cmd` for grep (`grep -F` on the `# svg-diagram $cmd ` prefix).

Interference: of the other open PRs, only #576 touches `test/cli.test.ts`, and it edits a different hunk (around line 183). No PR touches `bin/svg-diagram`.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 1 / nit 1)
