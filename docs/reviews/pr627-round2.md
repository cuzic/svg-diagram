# PR #627 review (Opus, round 2)

Target: fix/cli-help @ 599ffa44433445099cbb84201aa8c34794704d10

## Conclusion
The round 1 Major is fixed. `svg-diagram buid --help` prints the command list and exits 2 again, as on main. `--help` / `-h` prints the header line and exits 0 for every command that the header names and that has no help of its own: build, spec, show, lint, preview, icons, diff (both lines), md, serve, typecheck, pptx-deck, deck, init, notes, contact, pptx. The exclusion list (check, overlay, annotate, site) matches the four scripts that handle `--help` themselves, and no other entry script does. converged: yes. Only a nit is left.

## Previous round
- M1 (unknown command + `--help` exits 1 with no output): resolved. By behavior, `buid --help`, `'.*' --help`, `'' --help` and `'build x' --help` all print the command list and exit 2. The new test asserts exit 2 and the list for `buid --help`. Mutation: removing `|| true` from the grep pipeline makes the test fail.
- m1 (no test pins the exclusion list): resolved. The test asserts that `check --help` exits 0 and prints `--format`, which is not in the header line. Mutation: dropping `check|` from the case makes the test fail.
- n1 (option values and `--` are scanned; `$cmd` is read as a regex): partly addressed. `grep -F` now reads `$cmd` literally (`'.*' --help` gives the list, exit 2). The scan still does not stop at option values or at `--` (see n1 below). The author marked this part optional, so it is not counted again as a separate finding.

## Findings
### n1 (nit): `-h` is still taken as help after `--` and as an option value; `grep -F` has no test
- Evidence: `bash bin/svg-diagram deck a.svg --title -h` and `bash bin/svg-diagram build -- -h` both print the usage line and exit 0 instead of running the command. Mutation: replacing `grep -F` with `grep` leaves the test green, because the regex case (`'.*' --help`) is not tested. Both inputs are contrived.
- Fix: optional. Break out of the loop on `--`, and add `'.*' --help` -> exit 2 to the test.

Mechanical checks: on this head, golden and ooxml-xsd pass in CI. The three test shards were still pending when I read them. I ran the new test locally, and it passes. 3 of 4 hand mutations fail it (listed above). The surviving one is the `grep -F` mutation in n1.

Interference: the only other open PR that touches `test/cli.test.ts` is #576, and it edits a different hunk. #576 also changes `check-diagram.ts`, but it does not remove `--format` from check's help, so the new assertion still holds. No other open PR touches `bin/svg-diagram`. The head merges into origin/main without conflicts.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 0 / nit 1)
