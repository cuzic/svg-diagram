# PR #740 (docs/deck-highlight-table) review (Opus, round 3)

Scope: base `origin/main` … head `docs/deck-highlight-table` @ `7b4f82bd` (the round 2 fixes: `README.md`, `examples/highlight-table-deck.json`, `skills/svg-diagram/references/slides.md`). I also re-read the whole diff.

## Conclusion

All three round 2 findings are fixed, and the new text holds against the code. I found nothing new. Checked:

- The new README clause (「JSON の図だけを読み、`.ts` の図のスライドは数えない」, `README.md:87`) is true. `specDigest` returns `undefined` for a `.ts` figure (`lib/deck-rules.ts:63`). `judged` needs `!digests.includes(undefined)`, so `tableOnly` is `null` for such a slide whatever its section (`lib/deck-rules.ts:277`, `:296`, `:301-302`). The clause comes before the example pointer, so a reader who follows the link knows the example's two `.ts` slides are not counted.
- The callout now uses full-width parentheses: 「上位 3 拠点で 1,075 件（全 10 拠点の 1,981 件の 54%）」. The numbers are unchanged and still right (412 + 368 + 295 = 1,075; the total of `SITES` is 1,981; 1,075 / 1,981 = 54.3%).
- The slides.md addition (「デッキの JSON に手で書いた数字は、データを変えたら書き直す」) answers n2 in the way round 2 offered. It is accurate: nothing checks numbers written in the deck JSON against the `.ts` data.
- The deck title 「…例(作り話のデータ)」 uses half-width parentheses, but so do the titles of most other example decks (`areas-deck.json`, `lists-deck.json`, `terminal-deck.json` and others). That is the house style for deck titles, so it is not a finding.
- No `.ts` changed in the fix commit, so the SVG and PPTX goldens stay valid. `node --test test/deck-refs.test.ts` passes (9 tests, 0 fail), including the new test that asserts no errors or warnings and the `p.1` / `p.2` references.

converged: yes (Blocker 0, Major 0, Minor 0, Nit 0).

## Previous round

- m1 (README `deck-table-heavy` entry lacked "the `.ts` slides are not counted"): **fixed** (`README.md:87`).
- n1 (half-width parentheses in the new callout): **fixed** (`examples/highlight-table-deck.json:13`).
- n2 (hand-typed totals can drift from `SITES`): **fixed** with the caveat in `skills/svg-diagram/references/slides.md:56`.

## Findings

None.
