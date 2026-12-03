# PR #552 review (Opus, round 2)

Target: perf/drop-before-routing @ 09a8901ccd018d9931d4632128875ef9fdf96e9d (base: main @ 9330e1fc95dcf9f2eb34e042f84b5679ee8913a5)

## Conclusion
Converged: yes. The new test fails when the `plain.fits` guard is removed, and for the right reason. The comment on `Score` is back and is correct.
`lib/` changed only in that comment, so round 1's differential runs and timings still apply and were not repeated.

## Previous round
- M1 (Major): resolved. With `plain.fits &&` removed from the cut in `pick0`, `layeredAttempt: keeps the fitting straightened candidate when drop is true for both` fails at `picked.fits` (expected true, actual false): the plain layout, which misses, is returned. The other 23 tests of the PR's three files still pass, so this test alone catches it. At the reviewed head all 24 pass.
- n1 (nit): resolved. I read each of the four descriptions against `scoreOf2`: the 4px gap and 4px overlap of `cross`, the lane step of `par`, `real`, and the 0.5px line of `touch` with the pairs already counted as one line left out.

## Findings
None.

## Checked
- **Scope.** Since `18d01b0d` there is one commit. It adds 6 comment lines to `lib/layered-route.ts` and 11 lines to `test/layered-attempt.test.ts`; nothing else changed. The esbuild output of `lib/layered-route.ts` (whitespace minified) is the same at both commits.
- **Close variants of M1**, each applied to the reviewed head and taken back:

| Variant | Result |
| --- | --- |
| `(plain.fits \|\| cand.fits) && ...` | the new test fails |
| `cand.fits && ...` | the new test fails |
| `!cand.fits && ...` | `skips routing when either layout would be discarded` fails |
| a second cut: `plain` misses, `cand` fits and is dropped, return `plain` | the new test fails |
| last line of `pick0` returns `plain` when only `cand` fits | the new test fails |
| the cut removed | `skips routing when either layout would be discarded` fails |
| `!cand.fits` left out of the older cut for two misses | survives; same behaviour: a `cand` that fits where `plain` misses is always narrower |

- **Other checks.** `tsc -p .` and lint on the two changed files pass. `./browser` is 1,139,851 B of 1,140,224 B, as in round 1.
- **CI at the reviewed head.** The `test` workflow succeeded for this SHA: three test shards, `golden (examples/out)` and `ooxml-xsd`. `pptx-golden` last succeeded at `8b488859`; it was not run again, and the emitted code is the same.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 0 / nit 0)
