# PR #520 review (Opus, round 2)

Target: feat/adr0088-u2-group-icon-stroke @ d0026be1f113090f687b67a7328e4a8ec9664121

## Conclusion
All round-1 findings are resolved. I checked each one by its behaviour: I re-ran the mutants and repros, re-measured every bundle, and diffed metafiles against the base. One Major remains, which round 1 missed and is present since 9505f06d. The selective HTML entry (`renderBandsHtml` with the public `./html/bands/group` adapter) builds its tone env without the group strokes, so a `{light, dark}` stroke is drawn in the light colour on a dark figure. The branch also conflicts with origin/main (#519 merged at 14:11Z) in the two budget files and in ADR 0088. It needs a merge and a re-measure before it can go in. converged: no.

## Previous round
- M1 resolved. `captionHtml` and `groupHtml` now refuse `titleIcon`, so the frame, the icon and the title go through the SVG overlay. `emitHtml` with `icon: 'monitor'` contains `data-icon="monitor"` (new test, and I ran it for light and dark). ADR 実装との差 item 1 is corrected.
- M2 resolved. A new test, `dark PPTX and dark HTML draw the dark side…`, covers these paths. I applied the round-1 mutants to the new code paths, and each one fails at least one test: `slide-core.ts:80` hook → `toneEnv(ld.tones)` fails 1; `emit-html.ts:31` bands → `[]` fails 1; the `emit-svg-core.ts:35` hook removed fails 3; `strokeEnv` removed from `bands/group.ts` fails 5. The unreachable `LIGHT_COLORS` guard is deleted.
- M3 resolved. After `pnpm build && node scripts/check-package-bundles.ts` on the head, every value raised or touched in this PR equals ceil64(measured): 46 sides plus the Node selective assert. Each "(measured …)" number in the comments appears in the run's output. None exceeds ceil64. `./browser` is 1,114,807, so its limit is 1,114,816 = ceil64. Some values went **below** their old ones (bowtie, cycle, harvey, sankey, grid, Selective HTML caption, Composer Arrow and others). That is tighter, which is fine, but see "Merge with main" below.
- m1 resolved, as far as an esbuild metafile can show. I compared the base f5ac7f0c, round 1 (9505f06d) and the head:
  - `compose/selective/versus`: the icon inputs go from 7,757 B (base) and 8,387 (r1) to 763 (`icon-svg` + 184 B of `icon-store`, no registry). The whole bundle is 93,649 B, below the base's 97,813. `compose/versus`: from 6,967 / 7,591 to 0.
  - Caption-only (`bands/caption`, `emit-caption`): from 763 B in r1 to 0, the same as the base. `Selective HTML caption` is 55,654 / 71,905, below the base's 55,521 + growth from round 1.
  - Affinity (`dsl/affinity`, `compose/selective/affinity`): the registry is **still there** (icon-store 5,087 + registry 1,366 + icons 1,349). It is also there in the base, through `dsl/box`, so this PR does not add it. The remaining +2.8 KB over the base is `dsl/group` +1,132, `group-strokes` +631, `tokens` +566, `layout-group` +323 and `emit-group` +172. That matches the ADR's explanation. (d) is done: the duplicate check is removed.
- m2 resolved (behaviour changed; judged against the ADR). The per-alignment moves are gone, and the title keeps the narrowed wrap width (`t.w` = full − icon − 6, so PPTX `wrap="square"` keeps its slack). The icon sits at the start of the widest line. I measured left / centre / right with a 1-line title and a 2-line title (`Edge\nA much longer second line`). The icon + text block is flush left (0), exactly centred (394.7 / 394.7 and 327.36 / 327.36 from the content edges) and flush right (0). The icon is always left of the text. That is what D1 (「アイコン + 文字のかたまりを中央 / 右に寄せる（アイコンはいつも文字の左）」) and Q3 a ask for. The mutant on the centre `inkX` fails a test. One case differs: a centred or right-aligned title whose first line is shorter than a later one. There the gap between the icon and the first line's text is larger than 6px (about 86px for `Edge`). The ADR note (item 1) now records this as the block rule, which was round 1's second option. See n2.
- m3 resolved. The frame is judged against `min(fill, page)`. `#8a8a8a` on accent warns at 2.8:1, and on plain it passes at 3.45:1. Mutant F (page only) fails 1 test.
- n1 resolved (the internal type is renamed `CollectedStroke`). n2 resolved (the height union is removed; `inkBox` = the title band). n3 resolved (the bands are walked once).

## Findings

### M1 (Major): selective HTML draws a group's `{light, dark}` stroke in the light colour on a dark figure
- Evidence: `lib/html-selective.ts:24` sets `const tones = toneEnv(placed.tones);`. It never adds the group strokes, unlike `emitHtml` (`toneEnvWithGroups`) and the SVG and PPTX cores (the `strokeEnv` hook). I ran `renderBandsHtml([group([box({title:'Cache'})], {title:'Outside', stroke:{light:'#7aa116', dark:'#9bc53d'}})], {appearance:'dark', adapters:{group: groupHtml, caption: captionHtml, box: boxHtml}, …})`. It gives `fallbacks []`, `box-shadow:inset 0 0 0 2.5px #7aa116`, and no `#9bc53d`. Without adapters (the SVG fallback), the same figure gives `#9bc53d`, so only the native group adapter is wrong. `./html/bands/group` is a public export, so this is a silent wrong colour for a valid input. I patched line 24 locally to `strokeEnvDefOf(placed.bands)?.strokeEnv?.(placed.tones, placed.bands) ?? toneEnv(placed.tones)` (not committed), and the dark output became `#9bc53d` with no `#7aa116`. (`'auto'` has no `@media` block in either HTML path, with or without this PR, so it is out of scope here.)
- Fix: use the `strokeEnv` hook at `html-selective.ts:24`, as `emit-svg-core` does. Add a `renderBandsHtml` test with the group adapter and `appearance: 'dark'` that asserts `#9bc53d` and no `#7aa116`.

### m1 (Minor): ADR 実装との差 item 6 says versus both lost and kept the icon registry
- Evidence: item 6 (a) says the registry was removed from 「箱を作らない group の bundle … `versus` の単体で確認」. Under 削れなかったもの it lists 「箱も作る bundle（`affinity`・`versus`・`Composer Affinity`）の `icon-registry`」. The metafile shows that `compose/selective/versus` has no registry, and that affinity and Composer Affinity keep it (it is in the base too).
- Fix: drop `versus` from 削れなかったもの, or say which versus bundle (the spec catalog versus) still has the registry.

### n1 (nit): the caption-side `!b.titleIcon` guard is untested and probably not needed
`lib/html-caption.ts:11`: with `&& !b.titleIcon` removed, the test file still passes 18/18. The icon is drawn by `renderGroup`, and the group already falls back, so a native HTML title would still sit next to the icon. Either drop the guard, which keeps the title as real HTML text, or add a test for the reason it is there.

### n2 (nit): a centred or right-aligned multi-line title with a short first line leaves a wide gap between the icon and the first line
In this case the icon is about 86px from `Edge`, not 6px. This is the documented block rule, and it meets D1's 「かたまり」. D1's 6px still holds for the widest line. Worth a look in the U9 README example. No change needed for U2.

## Merge with main (required)
origin/main has moved to 87b4771a (#519, ADR 0088 U1). `git merge-tree` reports conflicts in `bundle-budget.json`, `scripts/check-package-bundles.ts` and `docs/adr/0088-arch-frames-and-compare-cells.md`. The budgets in this PR are now ceil64 of sizes measured **without** U1, while U1 grew `verify-connect-geometry`. For example, main needs `dsl/bracket|callout|branch` Vite at 146,944 (U1 alone), and this PR sets it to 146,112. Main's `./browser` limit is 1,112,384, and this PR's head measures 1,114,807 without U1. The PR therefore needs `git merge origin/main` (not a rebase), conflict resolution, then `pnpm build && node scripts/check-package-bundles.ts` and `pnpm bundle-size`, and every touched value set to ceil64 of the merged measurement.

## Other checks (no finding)
- Mutants killed: H (no icon in `renderGroup`, fails 4), I (icon tone forced to `text`, fails 1), J (centre `inkX` without the halving, fails 1), K (dimmed icon not muted, fails 1), E (`groupHtml` accepts `titleIcon`, fails 1).
- `groupBand()` is used only by affinity, versus, facet and container-children, and none of them passes `icon`. `groupBand` with `icon` throws a clear internal error. `group()` behaves as before: `bands/group.ts` → `dsl/group.ts`.
- The selective SVG (`renderBands`, `appearance: 'dark'`) draws `#9bc53d` through the hook. Full HTML with an icon group in light and dark draws the icon and the right stroke side.
- The PPTX caption still reads `x` / `w`. The frame stroke and its dark side are right, and no icon picture is drawn (Q4 a).
- Privacy: fictional labels only.
- CI on d0026be1: test 1/3, 2/3, 3/3 pass, golden (examples/out) pass (figures that write neither option are byte-identical), ooxml-xsd pass. pptx-golden: see the next line.
- pptx-golden on d0026be1 (run 46437588236, update=false): `compare` fails with `0 changed, 2 new of 206`, the same as round 1. The 2 new entries (`cloud-inferred-marks` and `swimlane-auto`) are also missing from main's manifest, so this PR changes no PPTX output.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 1 / nit 2)
