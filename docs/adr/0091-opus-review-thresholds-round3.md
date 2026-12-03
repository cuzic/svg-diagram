# PR #544 review (Opus, round 3)

Target: feat/palette-thresholds @ 6305adee216799fe3f530adef8d0258cfc0bb1a1

## Conclusion

Converged: no Blocker or Major remains. The new condition (WCAG ratio of `accent` to `#000000` below 1.15) covers the nearly black mains of both earlier rounds and all 15 new ones I tried. It leaves the clearly coloured dark mains I tried alone, apart from a few saturated navies (m1, Minor).

## Previous round

- M1: resolved. Ran the condition: `#020617`, `#000814`, `#03071e` and `#00000a` warn. In the set of 1728 colours with channels 0 to 22, the number not warned about is 0 (462 in round 2).
- m1: resolved. Read the D4 table: the `palette-accent-neutral` row now points to the second condition.
- n1: resolved. Rendered the sheet: it now has a nearly black block. The PR body states the second condition.

## What was checked

- **Numbers** (ran): `text` is 40 / 56, and 32 / 56 by distance alone. The 0 to 55 set leaves 25 not warned about. `#000080` is at 1.31. The built-in light accents are at 3.25, 3.54 and 4.48. All match the ADR.
- **The 25 left over** (ran): greens and olives at 1.55 or more, and purples at 1.16 to 1.24. None is nearly black.
- **Dark side** (ran): over the 1728 mains, the lowest ratio of a dark `accent` to black is 7.26, so the condition never applies there, as the ADR says.
- **New nearly black mains** (ran, and looked at on white): `#0d0221` `#04080f` `#0b090a` `#011627` `#0d1b2a` `#10002b` `#1a0f0f` `#000b18` `#050a30` `#0d1117` `#160c28` `#001219` `#1b0000` `#0a1500` `#120a00`. All warn, by the distance or the new condition.
- **Mains that should not warn** (ran, and looked at on white): `#3c096c` `#6a040f` `#002366` `#191970` `#4b0082` `#800020` `#006400` `#1b4332`. None warns, and each is visibly coloured.
- **Other bases** (ran): on `#faf6ee`, `#d1d5db` and `#ffff00`, `#000000`, `#011627`, `#10002b` and `#0d0221` warn; `#1f6e73`, `#6a040f` and `#002366` do not.
- **CI on the reviewed head** (run 47071700187): not finished when this was written, and not waited for, as instructed. State then: test (1/3) pending, test (2/3) pending, test (3/3) pending, ooxml-xsd pass, golden (examples/out) pending. The change since round 2 is only in the ADR and the spike.

## Findings

### m1 (Minor): saturated navies warn although they can be told from `text`, and the sheet cannot show them

- Evidence (ran, and looked at): `#000046` (ratio 1.088, distance 0.144) and `#00005a` (1.148, 0.152) warn only by the new condition. Beside `#222222` the fills are plainly navy, and the 14px bold text of `#00005a` looks blue. `#03045e` (1.183, 0.148) looks much the same and does not warn.
- The nearly black block takes channels only up to 55, so it has no such blue, and its 1.15 and 1.2 rows repeat the same few purples. The ADR's sentence that everything up to 1.12 is nearly black therefore does not hold for `#000046`.
- This errs on the safe side, since the warning can be accepted, and the exact limit is the author's choice.
- Fix: add saturated blues to the block and say in the ADR that dark saturated blues are also warned about, or leave the limit for U2 to revisit with real figures, as the ADR already plans.

## Verdict

converged: yes (Blocker 0 / Major 0 / Minor 1 / nit 0)
