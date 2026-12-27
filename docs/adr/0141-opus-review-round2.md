# ADR 0141 review (Opus, round 2)

## Target

`docs/adr/0141-gray-tone-outline-cue.md` on `docs/adr-0141-0142` at `30440489a9b493ff5cb57a5f5c5518ae8475c90c`.

Code read again: `lib/verify-gray-tones.ts`, `lib/legacy-core.ts` (samples / marks), `lib/box-style.ts`, `lib/emit-box.ts`, `lib/emit-box-frame.ts`, `lib/emit-flow-shape.ts`, `lib/bands/box.ts`, `lib/bands/emblem.ts`, `lib/dsl/node.ts`, `lib/dsl/group.ts`, `test/rule-locations.test.ts`, `examples/column-grid.ts`.

Spikes (temp dirs, not committed):

1. Every pair of standard tones, themes `blue` / `teal` / `amber` / `1` / `2`, light and dark: today's gates, then D1.1 to D1.3.
2. D1 + D2 implemented as written: `toneMarks` returns `outlined: data.frame !== false` for `box` and `outlined: true` for `emblem`. The rule skips a pair when the fill gap is at least 5, both tones are `visible`, every sample of both tones is outlined, and the outline gap is at least 20. Then the full `node --test "test/*.test.ts"`, plus a few diagrams through `checkDiagram`.
3. `check --verbose` on the 7 examples that `accept` this rule, with and without the spike.

## Conclusion

The round-1 fixes hold against the code. All the numbers are right now: plain stroke 12.3, light outline gaps 27.7 / 30.0 / 36.5, the teal `solid` vs `c6` pair at 8.3 / 20.3. With the spike, the failing tests are exactly the ones D4 lists, plus `rule-locations`. The other failures in the run (emoji / font / `image-labels` lint) also fail without the change.

Spike 1 shows that D1 exempts exactly `plain` vs `accent` / `new` in light, in all five themes, and nothing in dark.

One new Major comes from the A8 fix: frameless nodes. Two Minors.

## Previous round

- A1 (Major): fixed. The spike reproduces the D4 list: gray-png 2, slide-figure-warnings 4, tone-override 2, legacy-core 1, rule-locations `column-grid`. See R2-3 for the example.
- A2 (Major): fixed. D3 names the README rule entry, the README tone-override example and `workflow.md` l.34. No other user-facing text says plain + accent.
- A3 (Major): fixed. The numbers match the spike.
- A4 (Major): fixed. The table matches the code, and `layoutTones` samples are never outlined.
- A5 (Minor): fixed. One sentence is still wrong (R2-2).
- A6 (Minor): fixed. The teal `solid` emblem vs `c6` pair is the only standard pair that D1.2 alone keeps warning. Theme `2` gives the same pair.
- A7 (Minor): fixed.
- A8 (nit): the chosen fix (`outlined: false`) gives a wrong result. See R2-1.
- A9 (nit): fixed.

## Findings

### R2-1 (Major): A frameless `node()` draws no fill, but it still counts as a non-outlined `plain` sample, so architecture diagrams keep the warning

Evidence:

- `node()` is frameless by default (`lib/dsl/node.ts:34`: `...(frame ? {} : {frame: false})`). It is the documented building block for network and architecture diagrams.
- `emit-box.ts:37` draws no rect at all when `frame === false`: no fill and no outline. Only the text and the icon are drawn.
- `box`'s `verify.tones` still reports `data.tone ?? 'plain'`.
- Under D2, one frameless node makes the `plain` tone "not all outlined", so D1 stops applying to the whole diagram.

Spike 2 results:

- `box()` + `box({tone: 'accent'})`: no warning (correct).
- `emblem([{label}])` + accent box: no warning (correct).
- `node({label, icon})` + `box()` + `box({tone: 'accent'})`: warns `plain・accent（L* 100 と 92）`.
- `node({label, icon})` + `box({tone: 'accent'})`: warns `plain・accent`, although the diagram has only one drawn fill.

The U1 test "`frame: false` の `accent` の箱と `plain` の箱も警告する" pins this false positive as intended behaviour. The code already says elsewhere that a frameless thing has no tone to show:

- `group({frame: false})` refuses a tone ("nothing would show them", `lib/dsl/group.ts:49`).
- `box`'s `locations.drawsFrame` is `laid.frame !== false`.

Fix: a frameless box reports no tone (`verify.tones` returns `[]` when `frame === false`), as round 1 suggested. Then `outlined` is simply `true` for `box`. Change the U1 test to "a frameless accent node next to a plain box does not warn", and add "frameless node + plain box + accent box does not warn". This also removes today's false positive for a frameless node next to any boxed tone.

### R2-2 (Minor): Two sentences in D1 do not match the measured pairs

Evidence (spike 1):

- "`c1`〜`c6` どうしで塗りの差が小さい組は、枠の差もほとんどが 20 未満". No standard pair of c-tones has a fill gap under 10 in any theme or appearance, so this case does not exist. The c-tone pairs that keep warning are:
  - light: `c1` vs `accent` / `new` (fill 1.3 to 3.1).
  - dark: `c1` / `c2` / `c3` vs `plain` / `accent` / `new` / `changed`. For example, dark `plain` vs `c1` is fill 2.5 / outline 33.4, kept only by D1.1.
  - `solid` / `solid-danger` vs `c5` / `c6` (kept by D1.2, and in some cases also by D1.1 or D1.3).
- "閾値に対して 7 以上の余裕" is true of the outline gate only (27.7 vs 20). The fill gate margin is 2.3 to 4.1 (teal 7.3 vs 5). A project `tones` that pales `soft` by 3 L* loses the exemption.

Fix: replace the c-tone sentence with the list above. Say "outline margin at least 7.7, fill margin at least 2.3".

### R2-3 (Minor): After D1, no example fires the rule, so moving `rule-locations` to "the same pair" changes a checked-in example, contrary to D4's "golden は変わらない"

Evidence (spike 3): today, all 7 examples that `accept` `gray-tone-collision` fire it: `column-grid`, `drama-triangle`, `emblem-flow-symbols`, `emblem-shapes`, `emphasis`, `hero`, `stat`. With D1 + D2, none of them does. `rule-locations` needs an example that fires (l.99). D4 says to change `column-grid` to `changed` + `accent`. That redraws `examples/out/column-grid.svg`, and the example's `accept` reason ("入力（accent）と処理（plain）…") goes stale. These 7 `accept` entries become dead text. They do not fail, but they keep telling readers that plain + accent needs an excuse.

Fix: say in D4 that `column-grid` (its SVG and its `accept` reason) changes, or add a small example for `rule-locations` instead. Optionally remove the 7 dead `accept` entries, or reword them, in the same PR.

## Verdict

converged: no (Blocker 0 / Major 1 / Minor 2 / nit 0)
