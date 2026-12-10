# PR #578 review (Opus, round 2)

Target: feat/text-placeholder @ 838d0462f02d9dc999c1684a6104fe0e50f966de

## Conclusion
All round 1 findings are resolved in behavior. CI is green at the reviewed head. The 20 raised bundle limits are exactly the CI-measured sizes rounded up to 64 bytes, and only entries that went over were raised. The new D24 matching rules cause no new warning on the 209 examples (`check --strict` is clean). One Major remains: the "brackets (opening and closing)" rule in ADR D24 is implemented with only `()（）[]「」『』`. So `【TBD】` and `［TODO］`, which are the usual way to tag a placeholder in Japanese slides, pass `check` silently. converged: no.

## Previous round
- M1 (bundle budget): resolved. CI run 48498904681 is at head 838d0462 and all jobs pass. I checked that all 20 new limits equal ceil64 of the sizes in the CI log (for example 207973 -> 208000, 1140508 -> 1140544), and that no limit was raised for an entry that stayed under its limit.
- M2 (newline as end of line): resolved. I ran `担当: TBD\n期日: 4月` and got 1 finding. With the mutation `[^\S\n]*(?:\n|$)` -> `\s*$`, 2 tests fail.
- m1 (trailing `（` `？` `!` `→`): resolved. `TBD（後で）`, `TBD？`, `TBD!`, and `TBD→次へ` each give 1 finding. Removing the opening brackets, the arrows, or `?？!！` makes 1, 1, and 2 tests fail.
- m2 (`○○` and `lorem ipsum` anywhere): resolved. `○○様`, `単価 ○○円`, and `Lorem ipsum dolor sit amet` each give 1 finding. `TODO リスト`, `XXL`, `ABCXXX`, and `TODOs` still give 0.
- m3 (README): resolved. README.md lists `text-placeholder`.
- m4 (#576 collision): the test part is resolved, because the accept test now compares only `severity` and `message`. The merge-order and budget part is still open (see m2 below), and the task spec leaves it out of scope.
- n1 (variant spelling): resolved for `xx%`/`XX%` and `???`/`？？？`. Both orders quote `xx%`. Reverting the spelling normalization makes 4 tests fail. A small residue remains (see n1 below).

## Findings
### M1 (Major): ADR D24 says the rule matches when the following character is a bracket, "opening or closing". The implementation accepts only six bracket pairs, so `【TBD】`, `［TODO］`, `〔TBD〕`, `〈TBD〉`, `《TBD》`, `{TBD}`, and `<TBD>` pass `check` with no warning.
- Evidence (ran): `placeholderFindings([box({title: c})])` returns `[]` for each of the strings above. In DSL, `box({title: '【TODO】'})` gives no `text-placeholder` from `check-diagram.ts --format json`, while `stat('TBD', …)` in the same figure is reported. The cause is the lookahead class in `lib/placeholder-rules.ts:8`, `[、。，．,.（(\[「『）)\]」』:：?？!！→←⇒]`. It covers only the pairs listed in the task spec. ADR 0095 D24 states the condition generically: "括弧(開きも閉じも)". `【】` is the most common bracket for marking an unfilled slot in Japanese slides (`【TBD】`, `【要記入】`), and the full-width `［］` is common too. This is the same failure as round 1 M2: a common way of writing the placeholder slips through, and the reader still sees "TBD" on the slide.
- Fix: Add `【】［］〔〕｛｝{}〈〉《》<>` to the following-character class (the preceding side already passes, because these characters are not Latin letters or digits). Then add `【TBD】` and `［TODO］` to the match table.

### m1 (Minor, ADR follow-up): The D24 rules raise warnings on legitimate text.
- Evidence (ran): `●●●○○` (a 5-point dot rating) and `評価: ◎○○△` (a comparison table cell) give a `○○` finding. A kanban column titled `TODO` gives a `TODO` finding. `TODO.md` and `XXX.com` match because `.` counts as following punctuation. All of these follow ADR D24 as written ("○○ … どこに出ても当てる"), and `accept` can lower them to info. With `check --strict` in CI, though, a figure that rates items with circles fails until someone writes an accept.
- Fix: No code change in this PR. On ADR 0095, consider requiring `○○`/`◯◯` not to be preceded or followed by another `○◯●◎`, and consider whether a bare `TODO` heading should match.

### m2 (Minor): The PR textually conflicts with #576 in the bundle budgets, and once both are merged the combined size will exceed both raised limits.
- Evidence (read): #576 changes the same line in `scripts/check-package-bundles.ts` ("Selected table spec on Edge", Vite 158912 -> 158976). This PR sets that line to 160320, which leaves 2 bytes of headroom over the measured 160318. Each PR raised its limit for its own increase only, so the first one merged makes the other's `test (1/3)` fail after rebasing. The task spec defers this ("後で main を通して取り込む").
- Fix: When the second of #576 and #578 is merged, re-measure on the merged tree and raise the limit again, following the same ceil64 rule.

### m3 (Minor): The budget comments in `scripts/check-package-bundles.ts` were not updated, and some now contradict the values next to them.
- Evidence (read): `./pptx/edge` is now `Vite: 1823296`, but its comment still says `Vite 1820000 -> 1823232 (measured 1822812 …)`. The same holds for `./pptx/deck/edge` (1871552 against a comment of `-> 1871360`). None of the 20 raises records the measured size, the ADR, or "owner-approved 2026-12-10", which the file does for every earlier raise. The record exists only in the PR body.
- Fix: Append `; Vite X -> Y (measured Z, ADR 0095 D24, owner-approved 2026-12-10)` to each changed budget comment, and add the same to `bundle-budget.json`'s history if there is one.

### n1 (nit): `lorem ipsum` variants are grouped under the first spelling found.
- Evidence (ran): `LOREM IPSUM` in one box and `Lorem ipsum` in another give one finding that quotes `LOREM IPSUM`. Swapping the order changes the message, and with it the SARIF fingerprint. This is the round 1 n1 issue, limited to this marker. The task spec normalized only `xx%` and `???`.
- Fix: Quote the key (`lorem ipsum`) for this marker too.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 3 / nit 1)
