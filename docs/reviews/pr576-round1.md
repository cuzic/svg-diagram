# PR #576 review (Opus, round 1)

Target: feat/accepted-findings @ 2b18ae44d1ce24ef51fab2ef759bce3ff35b44bb

## Conclusion
The PR does what Issue #574 asks. `Finding.accepted` is set by `applyFindingAcceptance`, by `--baseline` and by the docs check. `--forbid-draft` reads the field now, not the message. Per-figure text, JSON and SARIF separate accepted findings, and the tests catch the three listed mutations. CI is green (5/5), and the related tests pass locally (11/11 in finding-rules, check-cli and status-check). One gap remains against ADR C1: `check --docs` still prints accepted and baselined findings as plain `ℹ` lines next to unaccepted info, and this PR is the one that adds `accepted` to that path. converged: no.

## Previous round
none

## Findings
### M1 (Major): `check --docs` text output does not use the three-way split that ADR C1 requires for "CLI の check の出力", even though this PR sets `accepted` on that path.
- Evidence (ran): I built a project with two SVGs that have no source, set `.svg-diagram.json` `{"accept":{"doc-svg-no-source":"手描きの図"}}`, and ran `node check-diagram.ts --docs docs --svg-dir svg --src-dir src`. Without `--verbose`, each accepted `doc-svg-no-source` prints as `ℹ docs/page.md:3 [doc-svg-no-source] …（許容: 手描きの図）`, the same mark that unaccepted info such as `doc-png-has-svg` and `doc-notes-mismatch` gets. The page line is `△ docs/page.md（図 2）` and has no `受け入れ済み n`. After `--write-baseline` and `--baseline`, the baselined `doc-alt-empty` and `doc-alt-placeholder` also print as `ℹ …（ベースライン済み）`. The JSON output carries `accepted` (covered by `test/docs-check.test.ts`), but the text path ignores it: `check-diagram.ts:360` maps severity straight to `✗/⚠/ℹ`, and `check-diagram.ts:347` counts only non-info findings. ADR 0095 C1 says "CLI の `check` の出力も同じ分け方にする", and its stated reason is to stop a reader from taking accepted findings as things to fix. Issue #574 lists only the per-figure line, but the ADR decision covers every `check` output.
- Fix: Run the docs findings through `groupFindings`. Print accepted findings with `✓` after the other findings (or only with `--verbose`, as for figures). Add `受け入れ済み n` to the `（図 n）` page line, and add a text assertion to the docs-check test.

### m1 (Minor): The spec result type drops `accepted`, so the MCP path cannot do the C1 split without another core change.
- Evidence (read): `lib/spec-result.ts:139` (`locateVerdict`) maps each `Finding` to `{path, message, rule, severity, fix?}`, and `LocatedMessage` (`lib/spec-result.ts:51-57`) has no `accepted` field. `renderSpecEdge` and `finishNodeSpec` (`lib/spec-edge-core.ts:70`, `lib/spec-node-result.ts:27`) return these objects. MCP `render_diagram` and `check_diagram` read this result, and C1 asks them to split it. Nothing reaches it today, because a JSON spec has no `accept` until C6. Once C6 lands, MCP will have to parse `（許容:` from the message, which is the string match C1 removes.
- Fix: Add `accepted?: string` to `LocatedMessage` and copy it in `locateVerdict`, here or in the C6 PR. Note the follow-up in the PR body.

### m2 (Minor): Merging with #578 will exceed the `./browser` bundle budget and break #578's accept test.
- Evidence (ran): `node scripts/bundle-size.ts` reports `./browser` at 1139736 bytes on the base and 1139918 bytes on this head (+182, for the `groupFindings` export). The budget is 1140224. #578's own review reports 37 bytes of headroom on that branch, which means #578 adds about 451 bytes. With both merged the bundle is about 1140369 bytes, about 145 bytes over the budget. Separately, `test/placeholder-rules.test.ts:76` in #578 compares a whole accepted finding with `deepEqual` and no `accepted` key, so it fails once this PR merges. #578's round 1 review also records this. `test/rule-locations.test.ts` is edited by both PRs, in different hunks.
- Fix: Agree on a merge order. Raise the budget in whichever PR merges second, and loosen #578's comparison.

### n1 (nit): `✓` now marks both a figure that passed (column 0) and an accepted finding (indented). With `--verbose`, the accepted lines print the full message, while C1 keeps only the count and rule id for MCP. A distinct mark, or `[rule] reason`, would read more clearly.

### n2 (nit): `export {groupFindings}` in `lib/dsl-pure.ts:195` sits between two `export type *` lines, under the comment "Every public type …". Moving it next to the other value exports would keep that comment accurate.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 2 / nit 2)
