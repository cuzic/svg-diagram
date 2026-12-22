# PR #629 review (Opus, round 2)

Target: fix/deck-title-bunsetsu @ 39ce1c1385f89231bce7bcaa086ecf5f19b1a74d

## Conclusion
The cover part of M1 is fixed (the long-kana title is 56 px and 17 + 17 again), m1 is fixed in behaviour (each `\n` paragraph is decided on its own), and m2 / m3 are now in the PR description. `\n` edge cases (`a\n\nb`, a leading or trailing `\n`) give the same lines as main. But the new rule compares only the number of lines. A slide heading where `bunsetsu` and `phrase` both take two lines still takes `bunsetsu`, so a long kana bunsetsu can still leave a 2-character last line, which is the stub the balanced wrap exists to prevent. converged: no (one Major).

## Previous round
- M1: partly resolved. Cover: resolved. I ran `planDeckLayout` with a width of 1 em per full-width character. The M1 title on a cover now gives 56 px, `この機能を使えばすぐにできるように` / `なりますので安心して使ってください`, the same as main. Slide heading: not resolved. The same title still gives `…ようになりますので` / `安心して使ってください` (23 + 11) at HEAD, against 17 + 17 on main. Round 1 reported both. See M1 below.
- m1: resolved in behaviour. With round 1's title (38 kana paragraph, then the 咲き終わっている paragraph), the second paragraph now breaks as `…咲き終わっている` / `花を…`, on the cover and on the slide. The test does not pin it (see m1 below).
- m2: resolved as a documented limit. The PR description now names 取り／組み as out of scope. HEAD still gives `…取り` / `組みの…`, the same as main.
- m3: resolved. The description now says the `<a:br>` line breaks reach every heading in the .pptx.

## Findings
### M1 (Major): A slide heading with a long kana bunsetsu still loses its balanced wrap when both modes take the same number of lines, down to a 2-character last line.
- Evidence: I ran this with `planDeckLayout({title})` and the fixed-width function from the test, at HEAD and with main's lib/deck-layout.ts. Title `手順をおぼえればだれにでもかんたんにできるようになっているので安心`. HEAD: `手順をおぼえればだれにでもかんたんにできるようになっているので` / `安心` (31 + 2). main: 17 + 16. Title `新しい機能を使えばすぐにできるようになりますのでどうぞよろしくお願いします`. HEAD: `新しい機能を` / `使えば…お願いします` (6 + 31). main: 19 + 18. The same holds for `answer`, which uses the same function. The cause is lib/deck-layout.ts:103, `bunsetsu.length <= phrase.length`. When the long unit fits a line and both wraps take two lines, `bunsetsu` wins, and `wrapBalanced` cannot make a line narrower than that unit. The function's own comment (line 93) promises "lines alike in length (no stub on the last line)".
- Fix: compare the balance too, not only the count. For example, keep `bunsetsu` only when its widest line is no wider than the `phrase` wrap's widest line plus a small tolerance (a bunsetsu or two). Otherwise use `phrase`. Add the `…ので安心` title as a slide-heading test.

### m1 (Minor): The per-paragraph decision has no test that fails without it.
- Evidence: I changed `wrappedTitle` back to one decision for the whole title (`[text].flatMap`, with the "unit wider than a line" check over all paragraphs) and kept the line-count rule. All 15 tests in test/title-balanced-wrap.test.ts still pass. The new test's first paragraph is 30 kana, which fits a 37 px slide line. So the whole-title check would choose `bunsetsu` anyway, and the test cannot tell the two apart. (Dropping the line-count rule does fail the new test, so that part is covered.)
- Fix: make the first paragraph longer than a slide line (for example 38 kana, as in round 1), so that a whole-title decision would fall back to `phrase`.

## Notes (not findings)
- CI at the time of writing: `ooxml-xsd` passed; test (1/3, 2/3, 3/3) and golden were still pending. Round 1 measured the `./pptx/deck/edge` budget at 2023647 > 2023618 bytes. This round adds no import (`splitAtoms` and `longestUnitWidth` were already imported), so the overrun should be the same. Raising the budget is the owner's decision.
- lib/deck-layout.ts still imports no `node:*`.
- No other open PR touches lib/deck-layout.ts, lib/wrap.ts or test/title-balanced-wrap.test.ts.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 1 / nit 0)
