# PR #578 review (Opus, round 3)

Target: feat/text-placeholder @ 72494d942d8d7ef9fffe3221afd4f40867d09fe5

## Conclusion
All round 2 findings that were in scope are resolved in behavior, and CI is green at the reviewed head (golden, ooxml-xsd, test 1/3, 2/3, 3/3). The new rating-mark exclusion is too wide, though. It treats `○` itself as a rating mark, and it treats `▲` and `△` (the Japanese minus signs) and `×` (multiplication) as rating context. So the most common Japanese placeholder forms, `株式会社○○○○`, `○○○様`, and `営業利益 ▲○○億円`, pass `check` with no warning, and the test table pins `○○○` as a skip. converged: no.

## Previous round
- M1 (brackets): resolved. `【TBD】`, `［TODO］`, `〔XXX〕`, `〈TBD〉`, `《TBD》`, `{TBD}`, and `<TBD>` each give 1 finding (test table plus a loop over all 24 brackets). Removing `【】` from the class makes 2 tests fail.
- m1 (rating, bare `TODO`, `.` + alphanumeric): implemented as the spec says. `●●●○○`, `◎○○△`, `TODO`, ` todo `, `TODO.md`, and `XXX.com` give 0 findings. Removing the rating exclusion makes 8 tests fail, removing the bare-`TODO` exclusion makes 2 fail, and removing the `.`-alphanumeric lookahead makes 4 fail. The exclusions are too wide, though (M1, M2, m1, m2 below).
- m2 (#576 budget collision): deferred by the spec, as before. Still open for whichever PR merges second.
- m3 (budget comments): resolved. Every raised entry in `scripts/check-package-bundles.ts` now ends with `X -> Y (measured Z, ADR 0095 D24, owner-approved 2026-12-10)`, and the stale `./pptx/edge` and `./pptx/deck/edge` comments now chain correctly (`1823232 -> 1823552`, `1871360 -> 1871744`).
- n1 (`lorem ipsum` spelling): resolved. Both orders quote `lorem ipsum`. Dropping `lorem ipsum` from the normalized keys makes 5 tests fail.

## Findings
### M1 (Major): A run of three or more hollow circles (`○○○`, `○○○○`, `◯◯◯`) is never reported, because `○` and `◯` are in the rating-mark class. So `株式会社○○○○` and `○○○様`, the standard Japanese masks for a company or person name, pass silently.
- Evidence (ran): `placeholderFindings([box({title: t})])` returns `[]` for `株式会社○○○○`, `○○○様`, `○○○`, and `○○○○○`. `test/placeholder-rules.test.ts` lists `'○○○'` and `'◯◯◯'` under "skips", so the test pins the miss. The cause is `lib/placeholder-rules.ts:9`, `(?<![●○◯◎△×▲])(?:○○|◯◯)(?![●○◯◎△×▲])`. In any run of three or more circles, every pair has a circle next to it. ADR D24 gives only rating strings as the reason for the exclusion (`●●●○○`, `◎○○△`), and it says `○○` "can hardly hit a legitimate word". A plain run of hollow circles is not a rating. It is the longer form of the same mask.
- Fix: Exclude a match only when the maximal run of `[●○◯◎△×▲]` that contains it also contains a mark that is not hollow (for example `●` or `◎`). Move `○○○` and `◯◯◯` to the match table, and amend the D24 wording to say this.

### M2 (Major): `▲○○` and `△○○` (a placeholder for a negative amount, since `▲` and `△` are the Japanese minus signs in financial tables) and `○○×3` (multiplication) are excluded as "rating context".
- Evidence (ran): `営業利益 ▲○○億円`, `前年比 △○○%`, and `単価○○×3台` each return `[]`. These are common forms of an unfilled figure on a finance slide, which is the case D24 cites from [M] ("Do not invent a number … to fill a design"). A single `▲`, `△`, or `×` next to the mask is not a rating. A rating string has several marks.
- Fix: Use the run-based test from M1. `▲○○` and `○○×` contain no filled rating mark, so they match, while `◎○○△` and `●●●○○` stay excluded. Add `▲○○億円` and `△○○%` to the match table.

### m1 (Minor): The bare-`TODO` exclusion applies to every text field, not only headings. A table cell or a `stat()` value of exactly `TODO`, the plainest placeholder in a table, is skipped, while `TBD` in the same table is reported.
- Evidence (ran): `table([{label:'項目'},{label:'担当'}], [['設計','TODO'],['実装','TBD']])` gives only the `TBD` finding. `stat('TODO', '売上')` gives none. The check is `text.trim() === marker` in `lib/placeholder-rules.ts:26`, with no regard to the field. ADR D24 gives only "看板の列の見出し" as the reason, and it follows the ADR wording ("文字列の全体"), so this is Minor.
- Fix: Limit the exclusion to title or heading fields (box/column/lane titles), or at least report it in table cells and `stat` values. Record the narrower scope in D24.

### m2 (Minor): The "`.` followed by an alphanumeric" exclusion also hides decimal masks such as `XXX.XX円` and `¥XXX.XX`, and `TBD.2026年`.
- Evidence (ran): all three return `[]`. The second `XX` is not a marker, so nothing in `XXX.XX` matches. This follows the D24 wording, which had file names and domains (`TODO.md`, `XXX.com`) in mind.
- Fix: Apply the exclusion only when a Latin letter follows the `.` (file extension or domain), or when the marker is `TODO`. Keep digits after `.` as a delimiter so that `XXX.XX` matches.

### m3 (Minor): Common Japanese delimiters `…`, `・`, and `/`/`／` are not in the following-character class, so `TBD…`, `TBD・未定`, and `TBD/未定` give no finding.
- Evidence (ran): all three return `[]`. D24 lists "句読点", and `・` (nakaguro) and `…` are standard Japanese punctuation. This is safe-side, since no false positive was found, but it leaves a gap.
- Fix: Add `…‥・／/` to the class, with one table row each.

### m4 (Minor): Textual conflicts with #579 in the same files.
- Evidence (read): #579 changes the same `termFindings(...)` spread line in `lib/legacy-core.ts` and the same `diagramFindings` / `diagramAcceptHint` lines in `lib/spec-selective.ts`. This PR also rewrote the accept-hint chain in `legacy-core.ts` into one regex, which #579 must extend with its own rule. Both PRs export `locatedTexts` identically, so that part merges cleanly. #579 scans `withoutTemplateText(bands)`, which skips default legend labels, and this rule scans all bands. Placeholder markers are unlikely to occur in template text, so the difference is only in consistency.
- Fix: When the second PR merges, put both spreads in place and add `text-stock-phrase` (or its rule name) to the regex in `legacy-core.ts`. Re-measure the budgets as noted in round 2 m2.

## Verdict
converged: no (Blocker 0 / Major 2 / Minor 4 / nit 0)
