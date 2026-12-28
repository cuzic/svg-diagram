# PR #725 review (Opus, round 1)

Target: perf/graphemes-segmenter @ 2f361f4987050149e063f85d9a404dd675e790b9

## Conclusion
The reordered early exit in `breakOverlongUnits` keeps every output the same. I compared the old and new `wrapStyledAtoms` on 600,000 random inputs (whitespace, `\n`, glue, emoji, ZWJ and combining sequences, numbers, empty atoms, three modes) and found no differences. The new code now calls `atomWidth` on one kind of atom it did not measure before, but no production caller can build that input, and the main wrap loop measures every other such atom anyway, so the strict `widthOf` in `lib/core.ts` cannot newly throw. The speedup is real. converged: yes (no Blocker or Major).

## Previous round
None (round 1).

## Findings
### m1 (Minor): the new early exit measures a whitespace atom when it heads a unit with glued atoms after it; before, nothing measured it.
- Evidence: in the fuzz (`wrapStyledAtoms` from origin/main `lib/wrap.ts` against the PR's, recording the set of texts passed to `atomWidth`), 14,616 of 600,000 cases measured a new text. Every one is a whitespace atom (`" "`, `"　"`, `"  "`) followed by a `glue: true` atom, for example `[{text:' '},{text:'192.0.2.10',glue:true}]`. The old code skipped such a unit through the grapheme-count mismatch (whitespace is left out of `chars` but counted in the total) before it measured anything. The main loop of `wrapStyledAtoms` (lib/wrap.ts:96-99) does not measure a whitespace atom at the start of a line, so this text can reach the strict `widthOf` (lib/core.ts:328-334) unregistered. I read every caller that runs with `breakLong` true: layout-text.ts:119 (`styledAtoms` glues only span slices of one `splitAtoms` atom, and whitespace atoms are one character), layout-table.ts:46, image.ts:95 (`wrapNote` glues the atoms inside a bracket after the opening bracket, which is never whitespace, and has already measured the whole group), cloud.ts:47/145, layout-pyramid.ts:39, wireframe-layout-core.ts:120, layout-swimlane.ts:86, seq-table-text.ts:9, layout-util.ts:85, and `wrapText`. None of them builds a whitespace atom followed by glue, so this cannot happen today. It is a latent trap for a future caller.
- Fix: either keep the old guard order for mixed units (for example, return early when any atom in the unit is whitespace, which is what the count mismatch meant), or say in the comment that a unit mixing whitespace and glued text is measured whole.

### n1 (nit): the new comment says whitespace is "never measured here", but in a mixed unit it is (m1).
- Evidence: lib/wrap.ts:299, and the fuzz above.
- Fix: reword the comment, or fix it together with m1.

### n2 (nit): `|| a.text === '\n'` is redundant, because `isWhitespace` (`/^\s+$/`) already matches `\n`.
- Evidence: lib/wrap.ts:31 and 300 (the same pattern was already on the `chars` line).
- Fix: drop it, or leave it as documentation.

### Checked, no finding
- Output identity: 600,000 random cases (`phrase`, `bunsetsu`, `char`; maxWidth 10-89): `diffs: 0`, exceptions included.
- New test: mutating the early exit to drop the `unit.every(...)` check makes `test/wrap-long-words.test.ts` fail (15 pass, 1 fail). It passes again once restored. `node --test test/wrap*.test.ts`: 48 pass.
- Speed: `calibrate.ts simple-ish stress`, D6 cases, thread CPU time, load average about 13. The 5-slide deck with three-column cause trees takes 6,035 / 5,625 ms on origin/main and 2,459 / 2,280 ms on this PR, with the same `total` (11,343,954). The 3840 canvas case takes 1,493 ms before and 1,367 ms after.
- CI: all five checks pass. The open PRs touching the same files: #728 only touches `lib/layout-work-budget.ts`, and it depends on this PR for its calibration.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 1 / nit 2)
