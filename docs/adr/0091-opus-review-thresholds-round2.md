# PR #544 review (Opus, round 2)

Target: feat/palette-thresholds @ 257aeb73a2ca26392d43e04dc5127e2bef320e38

## Conclusion

Not converged. The colours named in round 1 are now warned about, but the new condition requires an OKLCH chroma below 0.03, and that lets other nearly black mains through, including `#020617`. This gap comes from the condition I proposed in round 1: I checked it only on the 1728-colour grid, whose channel steps of 23 are too coarse to show it. m1 is resolved.

## Previous round

- M1: partly resolved. Ran the condition on the light side: `#000000`, `#050505`, `#0a0a0a`, `#0c0c0c` and `#111111` all warn on white, and `#000000` and `#0a0a0a` also do on `#faf6ee`, `#d1d5db` and `#ffff00`. The built-in themes do not. Other nearly black mains still do not warn: see M1 below.
- m1: resolved. Read D4: the advice now depends on which token is close, and asks for a lighter `main` (a deeper one on the dark side) when that token is `text`.

## What was checked

- **Numbers** (ran `thresholds.ts`): `text` is 33 / 56 with the second condition and 32 / 56 without it; the one added is `#000000`. `#1f6e73` is at 0.253. All match the ADR.
- **The merge of main**: `lib/` and `test/` are identical to `origin/main` at a13c3d6c. The PR's own changes are the ADR, the round 1 review and the spike.
- **CI on the reviewed head** (run 47070005595): success. `test` 1/3, 2/3 and 3/3, `golden (examples/out)` and `ooxml-xsd` all passed. The bundle check passed in shard 1: `Vite (Node): ./markdown` is 920035 bytes against a limit of 920064. The full suite was not rerun locally.

## Findings

### M1 (Major): nearly black mains with a slight hue are still not warned about on the light side

- Evidence (ran, then rendered in headless Chromium and looked at). `text` is `#222222`, and each `main` is used unchanged as `accent`:

  | `main` | Distance to `text` | Chroma | WCAG ratio to `text` | Warned |
  |---|---|---|---|---|
  | `#020617` | 0.130 | 0.041 | 1.27 | no |
  | `#000814` | 0.126 | 0.034 | 1.26 | no |
  | `#03071e` | 0.122 | 0.051 | 1.25 | no |
  | `#00000a` | 0.192 | 0.045 | 1.31 | no |
  | `#030712` | 0.125 | 0.027 | 1.27 | yes |

  - In the render, the 14px bold text of the four unwarned colours looks black, like that of `#030712` and `#000000`. `#020617` is the darkest slate of the Tailwind CSS palette, so it is a likely input.
  - Of the 1728 colours with every channel from 0 to 22 in steps of 2, 462 are not warned about.
  - D4 gives the purpose as a `main` that is grey or close to black. Near black, OKLab chroma is stretched as lightness is, so a chroma limit has the same weakness as the distance.
- Fix: for `text`, replace the chroma condition with one on the darkness of `accent`: warn when its WCAG ratio to `#000000` is below 1.07. Measured on white:
  - All the colours in the table and those of round 1 are then warned about, by this or by the distance.
  - Over the 1728 mains of the spike it adds `#000000`, `#000017`, `#00002e`, `#170000` and `#170017` on the light side, and nothing on the dark side.
  - In the 0 to 22 set, the number not warned about falls from 462 to 74. Those start at about `#000e10`, at the edge of the limit. A limit of 1.08 leaves 16 and also adds `#17002e`.
  - The exact limit is the author's choice.

### m1 (Minor): the rule's row in the D4 table does not mention the second condition

- Evidence (read): the `palette-accent-neutral` row still says only that the distance is below the threshold. The second condition is in the threshold paragraph below. An implementer of U2 reading the table would leave it out.
- Fix: add it to the row, or point from the row to the paragraph.

### n1 (nit): the sheet and the PR body are behind the decision

- Evidence (read): `thresholds.ts` writes the HTML before the new block, so the nearly black colours are only printed and cannot be looked at. The PR body gives 0.10 / 0.06 / 0.10 without the second condition.
- Fix: draw those colours in the sheet, and update the PR body.

## Verdict

converged: no (Blocker 0 / Major 1 / Minor 1 / nit 1)
