# PR #629 review (Opus, round 3)

Target: fix/deck-title-bunsetsu @ 707ece9a21fd285aeb9eeefcceaaf841a64ada52

## Conclusion
Round 2's Major is fixed in behaviour. `wrappedTitle` now keeps the `bunsetsu` wrap only when it takes no more lines than `phrase` and its widest line is at most two characters (2 × size) wider. Both of round 2's slide headings are now broken as on main. Round 2's Minor is fixed too: the per-paragraph test now has a 60-kana first paragraph, and a whole-title decision fails it. A random sweep found no title where HEAD is worse than main. The PR description has not caught up with the new rule (one nit). converged: yes.

## Previous round
- M1: resolved. I ran `planDeckLayout({title})` with the fixed-width function from the test, at HEAD and with main's lib/deck-layout.ts. `手順をおぼえればだれにでもかんたんにできるようになっているので安心` and `新しい機能を使えばすぐにできるようになりますのでどうぞよろしくお願いします` now give the same lines as main (17 + 16 and 19 + 18), on a slide heading and on a cover. The new test pins this. Removing the `widest(...)` condition fails it, and so do a 0 × size or a 6 × size tolerance.
- m1: resolved. I changed the "unit wider than a line" check back to run over the whole title (`splitAtoms(text)`). The new test fails (14 pass, 1 fail).

## Findings
### n1 (nit): The PR description does not state the width rule.
- Evidence: "何を・なぜ" says a paragraph falls back to `phrase` when a bunsetsu does not fit a line or when the bunsetsu wrap takes more lines. It does not mention the third condition added in 707ece9: a line more than two characters wider than the `phrase` wrap. The code comment at lib/deck-layout.ts:98-99 does state it.
- Fix: add one clause to the description, for example "or when breaking at bunsetsu makes the longest line more than two characters longer".

## Attempts that did not break it
- A sweep of 4000 random titles built from Japanese bunsetsu, with some ASCII and punctuation, each checked as a slide heading and as a cover (8000 layouts). I compared HEAD with main. No layout had a smaller cover title size, more lines, or a gap between the longest and shortest line more than 6 characters wider than main's.
- Hand-picked titles, with the fixed width and with a proportional width (ASCII 0.55 em). Mixed titles (`Kubernetes クラスタの…`, `API Gateway と Lambda を使っ／た…`, `…120%とな／り、…`, `…につい／て(2027年4月から)`) now break between bunsetsu, and the lines are as even as on main or within two characters. English-only titles give the same lines as main.
- `answer` uses the same `wrappedTitle` (lib/deck-layout.ts:154), so it gets the same behaviour. The cover's size choice (two lines or fewer) cannot get worse, because `bunsetsu` is never taken with more lines.
- lib/deck-layout.ts, lib/wrap.ts and lib/atoms.ts import no `node:*`.

## Notes (not findings)
- CI at the time of writing: `golden (examples/out)` and `ooxml-xsd` passed. The test jobs (1/3, 2/3, 3/3) were still pending. test/title-balanced-wrap.test.ts passes locally (15/15). This round adds no import, so the `./pptx/deck/edge` budget overrun measured in round 1 (2023647 > 2023618 bytes) should be unchanged. Raising the budget is the owner's decision.
- No other open PR touches lib/deck-layout.ts, lib/wrap.ts, lib/atoms.ts or test/title-balanced-wrap.test.ts.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 0 / nit 1)
