# PR #740 (docs/deck-highlight-table) review (Opus, round 2)

Scope: base `origin/main` … head `docs/deck-highlight-table` @ `97f91a51` (the round 1 fixes: `skills/svg-diagram/references/slides.md`, `README.md`, `examples/highlight-table-deck.json`). I also re-read the whole diff.

## Conclusion

Three of the four round 1 findings are fixed, and the claims hold against the code. m1 is fixed in the guide but not in the README. Because the README's `deck-table-heavy` entry now links to this example (the n2 fix), the missing caveat there matters a little more than before. Checked:

- The slides.md caveat (「`deck-table-heavy` が読むのは JSON の図だけで、`.ts` の表のスライドは節にかかわらず数えない」) is true. `judged` needs `!digests.includes(undefined)`, and `specDigest` of a `.ts` figure is `undefined`. So `tableOnly` is `null` for any `.ts` slide, in an appendix or not (`lib/deck-rules.ts:267`, `:296`, `:301-302`).
- The new callout's numbers are right: 412 + 368 + 295 = 1,075, the total of all 10 sites is 1,981, and 1,075 / 1,981 = 54.3%, so 「54%」 is correct. The callout doesn't repeat the title (`deck-callout-repeats-title`). It is one sentence, and it is well under 300 characters.
- `node --test test/deck-refs.test.ts` passes (0 fail). The new test still asserts `[errors, warnings]` = `[[], []]` with two callouts. `./bin/svg-diagram site examples/highlight-table-deck.json --png …` draws both slides. In slide 1's PNG, both callouts fit on one line each above the source line, with nothing clipped or overlapping.
- No `.ts` changed in the fix commit, so the SVG and PPTX goldens (`highlight-table-top`/`-all`) stay valid. The deck JSON has no golden.
- The n1 sentence (「データだけの `.ts` を別に置き、両方の図から `import` してもよい」) is accurate: any module can be imported, and only the figure files need a default export.

converged: no (Minor 1, Nit 2; no Blocker or Major).

## Previous round

- m1 (`.ts` tables never counted by `deck-table-heavy`): **partly fixed.** The guide (`slides.md:59`) is fixed. The README `deck-table-heavy` entry is not (see m1 below).
- m2 (the title's 「半分あまり」 had no total or share on any slide): **fixed.** The callout 「上位 3 拠点で 1,075 件(全 10 拠点の 1,981 件の 54%)」 is on slide 1. The guide also adds the general rule (「タイトルで言う数字…は、要点のスライドの `callouts` か表に書く」).
- n1 (data could live in a data-only `.ts`): **fixed** (`slides.md:57`).
- n2 (README `deck-table-heavy` bullet had no pointer to the example): **fixed** (`README.md:87`).

## Findings

### m1 (Minor): the README's `deck-table-heavy` entry still doesn't say `.ts` slides are never counted, and it now points at a `.ts`-only example
- `README.md:87`, in the `deck-table-heavy`（警告。ADR 0095 D33 …）entry. It ends 「…その節と中の節のスライドは数えない。要点の図と付録の表を `{ref:}` でつなぐ例は `examples/highlight-table-deck.json`」.
- Why it matters: the entry comes after the 「文を読むもの:」 list, so the 「図を読む検査（JSON の図だけ…）」 qualifier earlier in the paragraph doesn't clearly cover it. A reader who arrives from the warning follows the new pointer to an example whose two figures are both `.ts`. The rule ignores both slides, so the example's appendix makes no difference to the check (round 1 confirmed `warnings: []` without `"appendix": true`). This is the README half of round 1's m1, which asked for 「the same clause to the `deck-table-heavy` entry at README:87」.
- Fix: before the example pointer, add one clause like 「JSON の図の表だけを数え、`.ts` の図のスライドは節にかかわらず数えない」.

### n1 (Nit): the new callout uses half-width parentheses
- `examples/highlight-table-deck.json:13`: 「1,075 件(全 10 拠点の 1,981 件の 54%)」.
- The rest of the PR's Japanese text (`highlight-table-*.ts` titles and comments, slides.md) uses full-width 「（）」. No other example deck's callout uses half-width parentheses. In the PNG, 「件(全」 looks cramped. Fix: use 「（全 10 拠点の 1,981 件の 54%）」. This changes no golden.

### n2 (Nit): the share is now written by hand in the deck JSON, so it can drift from `SITES`
- `examples/highlight-table-deck.json:13` against `examples/highlight-table-top.ts:7-18`.
- The guide's point is 「データは 1 つの `.ts` に 1 度だけ書く…数字が 2 か所でずれない」. The callout's 1,075 / 1,981 / 54% is a second copy of the data that no test checks. That can't be avoided in JSON, and the title has the same issue. Round 1's alternative, a 「計」 row in `highlight-table-all.ts` computed from `SITES`, would keep the total computed. Optional: either do that, or add half a sentence to `slides.md:56` saying that numbers written in the deck JSON must be kept in step by hand. Leaving it as is is also fine.
