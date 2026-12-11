# ADR 0115 review (Opus, round 1)

Target: `docs/adr/0115-discussion-recommended-and-width.md`, with the prototype in the working tree (feat/discussion-recommended, base dbe1847d).

## Conclusion

No blockers. D1 (`recommended`) holds as written. D3 (spreading the spare width) had two design problems and the ADR omitted the bundle budget.

## Findings and what was done

- **M1 (Major): widening can make the graph taller, and nothing refused it.** The reviewer fuzzed 60 random maps at 5 widths against HEAD: 4 renders came out taller, one with a box moved down its column and a long dashed route.
  - On re-running, all 4 were maps with a `recommended` node. Their longer second line (`・ 推す案`) is what made them taller (HEAD does not know the field), not the widening. With `recommended` left out of the fuzz, main vs this branch gave 161 lower, 139 the same, 0 taller.
  - The point still stands, since a wider box can reorder a column. D3 now keeps a widened graph only when it is no taller than the graph before widening, and says why.
- **M2 (Major): spare width went to columns that did not need it.** Boxes whose text fitted on one line grew to 360px, and with the graph always left-aligned, sparse graphs hugged the left edge.
  - Each column is now capped at the width its widest text needs on one line (`measureNode` up to 360px). A column already at its cap gets nothing.
  - The internal `justify: 'start'` was dropped. The graph stays centred, so it reaches the left edge only when the spare is used up. Both were added to D3's rejected options (c) and (d).
- **M3 (Major): bundle budget exceeded and not in the ADR.** Added a 「バンドルの予算」 section. The raised entries are recorded after measuring.
- **m4 (Minor): numbers wrong or not reproducible.** The 12.8px came from the requester. The background now gives this reproduction's figures (80% and the 9pt warning for the long-label version, 98% and 14px for the short one). The long-label version is now a test (`a wider figure draws a graph of long labels lower`). The 940 result of the short-label example (532 → 512) is stated.
- **m5 (Minor): 「列の箱は、すべて同じ幅」 is not always true.** Now 「列の幅以上」, with the cases where the text wins listed.
- **m6 (Minor): 「論点は左端に」 holds only for the first column.** Reworded in D2 (a `sub_issue_of` issue is in a later column).
- **n7 (Nit): `Math.max(GRAPH_MAX_BOX_W, maxNodeW)` was dead code.** Removed. The cap is now per column.
- **n8 (Nit): an id `__proto__` disabled widening.** `nodeW` is now built with `Object.fromEntries` and read with `Object.hasOwn`. Tested.
- **n9 (Nit): the outline colour is a weak signal.** D1 now says colour is secondary and the words carry the meaning.

## Checked by the reviewer, no change needed

- Other flowcharts are not affected; the public `flowchart()` cannot pass `nodeW`.
- `recommended` validation, the copy in `discussionMap()`, and the tree copies.
- `legend: 'auto'` shows no 「変更」.
- PPTX: white fill with an accent outline.
- The last-try and fallback paths.
- Render time (p95 about 90ms).
