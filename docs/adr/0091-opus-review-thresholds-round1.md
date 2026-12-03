# PR #544 review (Opus, round 1)

Target: feat/palette-thresholds @ bdb376ddfae097b1a1a8286461ce4429a020877f

## Conclusion

Not converged. Every number in the new table reproduces, and the built-in themes are not warned about. However, the `text` threshold misses the case D4 names as its purpose: with `main: '#000000'` on the light side, the accent is black on near-black text and no warning fires. The distance is 0.252, about the same as for clearly visible accents, so raising the number alone does not fix it.

## Previous round

None (first round on the thresholds).

## What was checked

- **Counts** (ran `thresholds.ts`): `danger` < 0.10 is 174 / 216, `muted` < 0.06 is 84 / 72, `text` < 0.10 is 32 / 56, of 1728 each, light / dark. All match the ADR. The generator of PR #543 (`lib/brand-palette.ts`) gives the same six counts.
- **Built-in themes** (ran, light / dark distances). The minima in the table are right, and none is below a threshold:

  | Theme | `danger` | `muted` | `text` |
  |---|---|---|---|
  | blue | 0.299 / 0.293 | 0.160 / 0.138 | 0.280 / 0.216 |
  | teal | 0.264 / 0.303 | 0.091 / 0.118 | 0.262 / 0.200 |
  | amber | 0.123 / 0.163 | 0.106 / 0.099 | 0.340 / 0.194 |

- **The sheet** (rendered in headless Chromium and looked at, both sides; the light `text` block also enlarged): the `danger` and `muted` descriptions fit what I saw. I did not raise differences of taste. For `text`, see M1.
- **Colours the ADR discusses**: `#6b7280` is warned about on both sides (`muted` 0.024 / 0.025), `#dc2626`, `#9f1239` and `#f97316` for `danger` on both sides.
- **D4 and D5**: no contradiction in the rule ids, the severities or the order of the steps.
- **CI on the reviewed head** (run 47067981467): success. `test` 1/3, 2/3 and 3/3, `golden (examples/out)` and `ooxml-xsd` all passed. The bundle check passed in shard 1: `Vite (Node): ./markdown` is 920035 bytes against a limit of 920064, as on `main`. The full suite was not rerun locally.

## Findings

### M1 (Major): black and nearly black mains are not warned about on the light side

- Evidence (ran, and looked at a rendered sample of the same form as the sheet):
  - The light `text` is `#222222`. These mains are used unchanged as `accent`:

    | `main` | Distance to `text` | WCAG ratio to `text` | Warned at 0.10 |
    |---|---|---|---|
    | `#000000` | 0.252 | 1.32 | no |
    | `#050505` | 0.137 | 1.28 | no |
    | `#0a0a0a` | 0.107 | 1.24 | no |
    | `#0c0c0c` | 0.098 | 1.23 | yes |
    | `#111111` | 0.074 | 1.19 | yes |

  - In the render, black and `#222222` bold text at 14px look the same, and the fills are hard to tell apart. The distance to `muted` is 0.517, so that check does not catch it either. The result is the same on `#faf6ee` and `#d1d5db` (0.249 and 0.251).
  - D4 says the rule prevents an emphasis that disappears with a `main` that is grey or close to black. Black is the plainest such input, and the warning stops as the colour gets blacker.
  - No single threshold separates them: `#000000` is at 0.252, while the built-in teal is at 0.262 and `main: '#1f6e73'` at 0.253. OKLab lightness is stretched near black.
  - The sheet cannot show this. It stops at 0.15 and shows the three nearest samples per row.
- Fix: keep 0.10 and add a second condition for `text`. For example, also warn when the OKLCH chroma of `accent` is below 0.03 and its WCAG ratio to `text` is below 1.35. Over the 1728 mains this adds exactly `#000000` on the light side and nothing on the dark side, and the built-in themes have ratios of 1.70 or more. It also covers `#050505` and `#0a0a0a`. Add these colours to the sheet.

### m1 (Minor): the advice in D4 does not fit most of the colours the new `text` threshold warns about

- Evidence (ran): 25 of the 32 light mains and 37 of the 56 dark ones have an OKLCH chroma of 0.04 or more. The navy `#0b2545` (chroma 0.068, distance 0.069), which D5 U3 uses as a test colour, is warned about at 0.10 and was not at the starting point of 0.05. The advice is to use a colour with chroma, which these already have; what they need is a different lightness.
- Fix: add to the advice that a dark `main` should be lighter on the light side, and a pale one deeper on the dark side.

## Verdict

converged: no (Blocker 0 / Major 1 / Minor 1 / nit 0)
