# PR (docs/deck-highlight-table) review (Opus, round 1)

Scope: base `origin/main` (merge-base `2dff5011`) … head `docs/deck-highlight-table` @ `29bab3bc` (ADR 0095 D33 guide example, ADR 0111 `{ref:}`).

## Conclusion

The example is sound and every factual claim in the guide text holds against the code. Checked by hand:

- `{ref:}` inside a `.ts` figure is not replaced, and `check` warns `ref-in-figure` (`lib/document-findings.ts:45-48`).
- A deck's `.ts` figure draws only its default export (`lib/load-source.ts:17-23`; `lib/deck-file.ts:56` hands the path to it).
- Appendix slides are left out of `deck-table-heavy` (`lib/deck-rules.ts:304-305`, `appendix` from `slidePaths`).
- A title starting with `付録:` hits `deck-title-label`. `LABEL = /^([^:：]{1,10})[:：]/` is at `lib/deck-rules.ts:51`. I confirmed it with a probe deck whose slide 2 title was `付録: 全拠点の件数`, and `renderDeck` reported `[deck-title-label] slides[1].title`.
- Numbers: the total is 1,981 and the top 3 sum to 1,075 (54.3%), so 「半分あまり」 is correct. The 4th site is D = 210, so 「210 件以下」 is correct (inclusive).
- Cross-imports between examples already exist (`calendar-narrow.ts`, `route-strip-narrow.ts`), and `SITES` is copied before sorting (`[...SITES].sort`), so the shared array is not mutated. The tests that glob `examples/*.ts` pass: `node --test test/deck-refs.test.ts test/source-ref.test.ts test/pure-entries.test.ts test/pptx-lines.test.ts test/check-layout-locations.test.ts test/show.test.ts` gives 62 pass, 0 fail.
- `lint-cli`'s examples test fails locally only on `image-labels` and `inventory-component-spec`, which are local-font differences unrelated to this PR. `check-diagram.ts --drift` says both new goldens are up to date. `test/helpers/pptx/golden.ts` matches the manifest for both (the second commit added them). `check-diagram.ts --strict` is clean.
- The test is meaningful. I re-ran its logic on variants of the deck:
  - Without the refs, neither `p.2` nor `p.1` appears, so the test fails.
  - With the refs swapped, slide 1 shows `p.1`, so the test fails.
  - The matches come from the replaced text (`aria-label="10 拠点すべての数字はp.2の表に載せた"`, `"要点はp.1。"`), not from the page numbers.

The one real gap is that the guide presents the appendix as the way out of `deck-table-heavy`, but this example's table is a `.ts` figure, which that rule never counts (m1). converged: no (Minor 2, Nit 2; no Blocker or Major).

## Previous round

None.

## Findings

### m1 (Minor): the guide ties the `.ts` recipe to `deck-table-heavy`, but `.ts` table slides are never counted
- `skills/svg-diagram/references/slides.md:56` and `:59`; also `README.md:87` (the `deck-table-heavy` entry).
- Why: `lib/deck-rules.ts:267` (comment) and `:299-305`. `tableOnly` is `null` (not judged) for "a cover, no figure, a .ts figure, an appendix", because `judged` needs every holder to have a JSON `specDigest`. I confirmed it with a probe: after removing `"appendix": true` from the example deck, `renderDeck` still gives `warnings: []`. So the appendix section in this example changes nothing for the check. And a reader who follows the recipe (tables as `.ts`) would never see the warning, even with 10 table slides in a row in the body. The README's `deck-table-heavy` entry sits outside the 「図を読む検査（JSON の図だけ…）」 list, so it doesn't say this either.
- Fix: in slides.md line 59, after 「`deck-table-heavy` で数えない」, add a note that the check reads only JSON figures (「この検査は JSON の図の表だけを数え、`.ts` の図のスライドは節にかかわらず数えない。付録に回すのは、読み手のため」). Add the same clause to the `deck-table-heavy` entry at README:87.

### m2 (Minor): the summary slide's title states a share that nothing on either slide shows
- `examples/highlight-table-deck.json:11` (「問い合わせの半分あまりが、上位 3 拠点に集まっている」), `examples/highlight-table-top.ts:22-24` (bars of 3 counts, `max: 500`), and `examples/highlight-table-all.ts:10-11` (no total row).
- What happens: the reader sees 412 / 368 / 295 but neither the total (1,981) nor the share (54%), on the highlight slide or in the full table. The title's claim is true, but neither slide shows it. This guide teaches "conclusion title backed by the figure", so the example should model that.
- Fix (smallest): put the numbers in the callout or the `lead` of slide 1, for example a second callout 「上位 3 拠点で 1,075 件（全 1,981 件の 54%）」. Another option is a 「計」 row in the full table (`highlight-table-all.ts`, computed from `SITES`). Either way, regenerate the golden only if the `.ts` changes.

### n1 (Nit): the guide implies the data must live in a figure's `.ts`
- `skills/svg-diagram/references/slides.md:57` (「要点の図の `.ts` がデータを `export const` し」).
- In `examples/` that is required, because every `examples/*.ts` is drawn by the golden, lint and pure-entries globs and needs a default export. In a user's project, a plain data module (for example `sites.ts`, imported by both figures) works just as well and is arguably clearer. Fix: say 「(例のように図の .ts から export しても、データだけの .ts を両方から import してもよい)」, or leave as is.

### n2 (Nit): the README points to the example only from the ADR 0111 bullet
- `README.md:84`. A reader who arrives from the `deck-table-heavy` warning reads `README.md:87`, which has no pointer. Fix: add 「例: `examples/highlight-table-deck.json`」 to the `deck-table-heavy` entry too (it can be combined with the m1 fix).
