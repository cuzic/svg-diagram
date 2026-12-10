# PR #578 review (Opus, round 1)

Target: feat/text-placeholder @ 4ae965ce5fae9b78aa6aa0d3f3352cdec9fb7d8d

## Conclusion
The rule follows Issue #575 closely. The wiring (legacy core, selective spec, accept hints, `RULE_DOCS`, `RULE_LOCATION`, config schema) is correct and covered by tests: the mutations I applied were caught. The PR's own CI is red, though. The change pushes the "Selected Edge PPTX deck" bundle over its budget, and the PR body does not mention it. The boundary rule also misses a placeholder at the end of any `\n`-separated paragraph except the last one, which is a common way to write a box body. converged: no.

## Previous round
none

## Findings

### M1 (Major): The PR breaks CI because the "Selected Edge PPTX deck" esbuild bundle goes over its budget.
- Evidence: CI job `test (1/3)` (run 48492961128, job 148968211337) fails in `scripts/check-package-bundles.ts:1238` with `esbuild: Selected Edge PPTX deck が 207360 バイトを超えています (207740)`. The base `30b69133` run (48490376868) measured 207115 bytes, so this PR adds +625 bytes. The cause is that `specFindings` in `lib/spec-selective.ts:140` now pulls `placeholder-rules.ts` (and its `\p{sc=Latin}` regex) into the selective Edge deck. The PR body reports only the `./browser` figure (1,140,187 / 1,140,224) and says the bundle audit passed.
- Fix: Shrink the selective path, or raise the `Selected Edge PPTX deck` budget with the measured value and owner OK, following the budget-comment convention. Then re-run `node scripts/check-package-bundles.ts`.

### M2 (Major): The rule misses a placeholder at the end of a paragraph that is followed by a newline, so `check` passes a figure that still shows "TBD".
- Evidence (ran): `placeholderFindings([box({body: '担当: TBD\n期日: 4月'})])` returns `[]`. `'TBD\n'` does match. The lookahead in `lib/placeholder-rules.ts:15` is `(?=\s*$|…)` without the `m` flag, so a newline counts as "whitespace followed by more text". In this library, `\n` is the paragraph separator of a box body (README: `text-narrow-wrap` is judged "`\n` で分けた段落ごとに"). The reader sees "担当: TBD" as a complete line. The ADR's exclusion rationale ("XXL", "TODO リスト": the word continues) does not apply to a line break. Issue #575 says "後ろが空白のときは、空白の後が文字列の終わりのときだけ", which did not consider newlines. The implementation follows the Issue's wording but misses the ADR's intent for the most common multi-line layout ("担当: TBD\n期日: …").
- Fix: Treat a newline as the end of the string, for example `(?=[^\S\n]*(?:\n|$)|[…])`. Add `'担当: TBD\n期日: 4月'` to the match table, and record the clarification in the Issue or ADR follow-up.

### m1 (Minor): Several trailing characters that end a placeholder visually are not accepted after it, so the rule misses those placeholders.
- Evidence (ran): `値: TBD（後で）`, `日程は TBD？`, `TBD!`, and `TBD→次へ` all return `[]`. The ADR's "括弧" was narrowed in the Issue to closing brackets only, and "句読点" to `、。，．,.`, which leaves out `？！`.
- Fix: Add the opening brackets `（(「[` and `？！?!` to the allowed following characters, or record the exclusion as intended in the ADR.

### m2 (Minor, ADR follow-up): Under the boundary rule, the two mask families almost never fire in real text.
- Evidence (ran): `Lorem ipsum dolor sit amet, consectetur`, which is the canonical dummy text, plus `○○様`, `単価 ○○円`, and `○○株式会社` all return `[]`. The Issue explicitly lists `lorem ipsum dolor` and `○○株式会社` as non-matches, so the PR is conforming. In practice, `lorem ipsum` and `○○` are only caught when they stand alone.
- Fix: No change is needed in this PR. Raise it on ADR 0095 D24: allow any following text for `lorem ipsum`, and allow kanji or kana after `○○`.

### m3 (Minor): The README's list of check rules does not mention `text-placeholder`.
- Evidence: README.md around line 1723 lists `text-mid-word-break` and `text-narrow-wrap` with their meanings, and around line 1636 it lists `term-avoid`. The PR updates only `skills/svg-diagram/references/workflow.md`.
- Fix: Add a one-line `text-placeholder（警告: …）` entry next to `text-narrow-wrap` in README.md.

### m4 (Minor): The PR will collide with the parallel PR #576, which is stacked on the same base.
- Evidence (read): #576 adds `accepted: why` to every accepted finding (`lib/finding-rules.ts` `applyFindingAcceptance`). After both merge, `test/placeholder-rules.test.ts:76` (a `deepEqual` without `accepted`) will fail. #576 also exports `groupFindings` from `lib/dsl-pure.ts`, which is in `./browser`, while this PR leaves only 37 bytes of headroom in `./browser`. Both PRs also edit `test/rule-locations.test.ts`.
- Fix: In the accept test, compare only the fields this test is about (`severity` and `message`), and agree on a merge order or budget bump with #576.

### n1 (nit): Grouping by capture group merges different spellings under the first one's message.
- Evidence (ran): `xx%` in one box and `XX%` in another give a single finding, `仮の文字「xx%」…`. The `XX%` location then appears in `related` under a message that quotes a different string. The SARIF `partialFingerprints` includes the message, so it changes depending on which spelling comes first.
- Fix: Key by the normalized spelling and quote it in the message. Otherwise, document that variants are grouped.

## Verdict
converged: no (Blocker 0 / Major 2 / Minor 4 / nit 1)
