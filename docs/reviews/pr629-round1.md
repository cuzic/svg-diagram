# PR #629 review (Opus, round 1)

Target: fix/deck-title-bunsetsu @ 6fa901ff97e78dcfc49558f45b6c357f868decb1

## Conclusion
The reported title (咲き終わってい／る) now breaks between bunsetsu, the fallback to `phrase` is covered by tests, and there is no golden drift and no conflict with another open PR. But the fallback rule ("every bunsetsu fits one line") is too weak: a title with a long hiragana bunsetsu that still fits a line loses its balanced wrap, and its cover drops from 56 px to 40 px. main wraps the same title evenly. converged: no (one Major).

## Previous round
None (round 1).

## Findings
### M1 (Major): A long hiragana bunsetsu that fits a line turns off the balanced title wrap and shrinks the cover title from 56 px to 40 px.
- Evidence: I ran this with `planDeckLayout` and a width function of 1 em per full-width character, at HEAD and at origin/main. Title `この機能を使えばすぐにできるようになりますので安心して使ってください`. Slide heading: HEAD `この機能を使えばすぐにできるようになりますので` / `安心して使ってください` (23 + 11 characters, the stub the balanced wrap is meant to prevent); main `この機能を使えばすぐにできるように` / `なりますので安心して使ってください` (17 + 17). Cover: HEAD 40 px, main 56 px. The cause is in lib/deck-layout.ts:97. The unit `使えばすぐにできるようになりますので` (18 characters) fits the 1040 px line, so `bunsetsu` is chosen. `wrapBalanced` then cannot go narrower than that unit (lib/wrap.ts, `lo = longestUnitWidth(...)`). At 56 px the cover takes 3 lines (2 are allowed), so ADR 0066 D5 falls back to the smallest size.
- Fix: keep `bunsetsu` only when its balanced wrap takes no more lines than the `phrase` wrap does (for the cover, at each size tried). Otherwise use `phrase`. Add this title as a test.

### m1 (Minor): The fallback is decided for the whole title, not for each `\n` paragraph, so one long kana paragraph brings back the original bug in the others.
- Evidence: ran it. Title `庭の花の見本の話花鳥風月：咲き終わっている花を選ぶ判断と、庭の絵の並べ方の共有\nあいうえお…やゆよ` (the second paragraph is 38 kana). At HEAD the first paragraph still wraps as `…咲き終わってい` / `る花を…`, the same as main. lib/deck-layout.ts:97 applies `every` over all paragraphs, but `wrapBalanced` already balances each paragraph on its own.
- Fix: choose the mode per paragraph, for example by splitting on `\n` in `wrappedTitle` and joining the wrapped results.

### m2 (Minor): Words of kanji + okurigana + kanji are still split, and the new test only checks kana/kana breaks.
- Evidence: ran it. `設計の見直しで処理時間を半分にした取り組みの記録と今後の課題についての報告書` wraps as `…取り` / `組みの…` at HEAD, the same as main. In `bunsetsu` mode a kanji after a hiragana starts a new unit (lib/wrap.ts `runGlueOf`), so `取り|組み` and `咲き|終わっている` are legal breaks. The test at test/title-balanced-wrap.test.ts:115 only rejects a break between two kana, so it cannot catch this.
- Fix: in the PR description, say that this is a known limit. Optionally add a test that pins the current behaviour for one compound word.

### m3 (Minor): The PR description says ordinary slide headings in the .pptx are unchanged ("1 段落で PowerPoint が折る"). They are not: the computed lines are written as `<a:br>`.
- Evidence: read lib/pptx/deck.ts:91. `textShape` joins `b.lines` with `<a:br>`, inside one paragraph with `wrap="square"`. So the new line breaks reach every slide heading and every `answer` (both use `wrappedTitle`, lib/deck-layout.ts:142,147), not only the cover. No deck is in `examples/`, so pptx-golden does not see this. I checked: `golden:pptx` gives the same 13 changed / 15 new at HEAD and with main's deck-layout.ts, so the PR adds no drift.
- Fix: correct the description. Note that `answer` changes too.

## Notes (not findings)
- I mutated line 98 to always use `bunsetsu`. Four tests then fail (cover balance ×2, slide heading balance, PPTX cover lines), so the fallback path is covered. The PR reports that reverting to `phrase` fails the new test.
- CI test (1/3) fails only on the `./pptx/deck/edge` bundle-size budget (2023647 > 2023618, from the new `splitAtoms` import). Raising the budget is the owner's decision. `lib/atoms.ts` brings in no `node:*`.
- No other open PR touches lib/deck-layout.ts, lib/wrap.ts or test/title-balanced-wrap.test.ts.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 3 / nit 0)
