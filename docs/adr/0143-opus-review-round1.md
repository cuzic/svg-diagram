# ADR 0143 review (Opus, round 1)

## Target

`docs/adr/0143-group-header-band.md` on `docs/adr-0143-0144` at `ffe554e7452c0f7b88df543b04a49df5b3b2eb3a`.

Code read: `lib/layout-group.ts` (`layoutGroupAt`), `lib/layout-util.ts` (`groupTitleBand`, `groupTitleTone`, `snapGrid`), `lib/layout-group-row.ts`, `lib/layout-areas.ts`, `lib/emit-group.ts`, `lib/emit-box-frame.ts`, `lib/html-group.ts`, `lib/html-selective.ts`, `lib/pptx/group-band.ts`, `lib/pptx/shapes.ts`, `lib/pptx/table.ts`, `lib/pptx/terminal-band.ts`, `lib/legacy-core.ts` (`textContrast`, `legacyDiagramFindings`), `lib/tokens.ts` (`PALETTE`, `DARK_PALETTE`, `COLOUR_TONE_COLORS`, `TONES`, `paintOf`), `lib/box-style.ts`, `lib/frame-styles.ts`, `lib/group-strokes.ts`, `lib/verify-gray-tones.ts`, `lib/spec-parts/board-definition.ts`, `lib/types/core.ts` (`TextTone`).

Spikes (temp dirs, not committed):

1. WCAG ratio of every group tone's band colour (`resolveBoxStyle(...).stroke`, through `paintOf`) against the page colour (`PALETTE.bg`) and the body colour (`PALETTE.text`), themes `blue` / `teal` / `amber` / `1`, light and dark.
2. The same for the title inks (`text` / `accent` / `muted` / `danger`) on each group tone's fill (what D3 adds for `header: 'text'`).
3. D3's `header: 'text'` half implemented in `textContrast` (the title caption checked against its group's fill), then `check-diagram --format json examples/*.ts` against the unpatched baseline.

Band ink, light (`bg` / `text` ratio against the band; the larger one wins under D1):

| tone | blue | amber | dark, blue |
| --- | --- | --- | --- |
| muted | 5.64 / 2.88 | 5.64 / 2.88 | 6.57 / 2.13 |
| accent | 6.45 / 2.52 | 4.68 / 3.48 | 7.81 / 1.79 |
| c1 | 4.84 / 3.36 | same | 5.15 / 2.72 |
| c2 | 5.54 / 2.94 | same | 5.87 / 2.39 |
| c3 | 7.54 / 2.16 | same | 7.13 / 1.96 |
| c4 | 6.48 / 2.51 | same | 9.67 / 1.45 |

With the built-in tones the page colour always wins, light and dark, and every pair is at least 4.68:1. On the slide themes `1` / `2` the `muted` stroke is the pale `border` (`#e0d6c5`), so there the body colour wins (11.31:1).

## Conclusion

The shape of the decision is sound: the band reuses the frame's colour, the built-in tones all clear 4.5:1 with white text, and the table title bar is a real precedent. No Blocker. Five Majors:

- The ADR assumes the group draws its own title. In fact the title is a separate caption, and `TextTone` has no page colour.
- Choosing the ink from the light colours breaks in dark mode for custom strokes, including the schema's own example.
- The c1 to c4 bands are almost the same grey.
- The `header: 'text'` half of D3 makes a default combination warn.
- Bands of groups side by side get different heights.

## Findings

### A1 (Major): the title is not drawn by the group, and there is no text tone for "white"

Evidence:

- `lib/layout-group.ts:43-61` pushes the title as its own `caption` band into `laidOut`. `renderGroup` (`lib/emit-group.ts:11-20`) draws only the rect, the title icon and the stamp. The caption emitter draws the title text in SVG, HTML and PPTX.
- The caption's colour is a `TextTone` (`lib/layout-util.ts:100-104`). `TextTone` is `'text' | 'accent' | 'muted' | 'danger'` (`lib/types/core.ts:42`), so the caption cannot ask for the page colour. The title icon's colour also comes from `textColorOf(tones, t.tone, day)` (`lib/emit-group.ts:16`).
- HTML: `groupHtml` (`lib/html-group.ts:7-11`) draws only a frame `shape`, and it has no "見出しの要素" to colour. It also refuses groups with a stamp or a title icon (`accepts: b => !b.stamp && !b.titleIcon`). Those groups fall back to SVG, while their title caption is still drawn as HTML by `captionHtml`.
- PPTX: `groupPptx` (`lib/pptx/group-band.ts:7-12`) draws the frame only. The title is the caption's text box.

D2 describes each path as if the group places the title text on its band ("見出しの要素に…文字の色", "題名の文字をその上に置く"). As written, the band would come out with the title in the old ink. A white title is not expressible without new plumbing.

Fix: decide in D1 that layout resolves the band once and stores it on both the `LaidOutGroup` and its title caption, for example `band: {y, h, fill, ink}` on the group and `ink` (a resolved colour, not a `TextTone`) on the caption. Every reader then uses that value: the SVG caption, the HTML caption, the PPTX caption, the title icon in `renderGroup`, `textContrast`, and the dim path. Rewrite D2 in those terms. Say that the HTML group adapter draws a band `div`, also when it falls back. Add a U1 test that the three outputs agree on the ink.

### A2 (Major): picking the ink from the light colours fails in dark mode for custom strokes, including the documented example

Evidence: the dark appearance is drawn with the light tokens and recoloured at the end (`lib/tokens.ts:30-33`, `recolor`). A group `stroke` without a dark pair stays as it is (`lib/group-strokes.ts:29-43` adds a pair only for `{light, dark}`). The schema and the error messages use `{"private-subnet": {"stroke": "#00a4a6"}}` as their example (`lib/schema-files.ts:185`, `lib/frame-styles.ts:48`). Spike 1:

- light: page colour 3.06:1 and body colour 5.32:1, so D1 picks the body colour;
- dark: the body colour becomes `#ece6da` on the unchanged `#00a4a6`, which is 2.46:1, while the dark page colour would give 5.69:1.

`appearance: 'auto'` emits one SVG for both sides, so a single token cannot win on both. `textContrast` checks each side (`lib/legacy-core.ts:273-287`), so the check warns, but D1 promises "明暗…で帯の色が変わっても読めるように".

Fix: in D1, choose the ink on the painted colours of the side being drawn (`paintOf(tones, appearance)`). For `'auto'`, choose the token with the better worse-side ratio. When neither side reaches 4.5:1, D3 warns. U1 adds the `#00a4a6` stroke in light, dark and auto, plus a `stroke: {light, dark}` case.

### A3 (Major): in grayscale the c1 to c4 bands are nearly one grey; the book use case loses the tier cue

Evidence: the bands are painted with the tones' outlines. Their L* values are 47.9 / 44.2 / 35.8 / 39.9 (`lib/tokens.ts:45-50`, comment). The gaps are c1-c2 3.7, c3-c4 4.1, c2-c4 4.3, c1-c4 8.0 and c2-c3 8.4. Only c1-c3 (12.1) reaches `GRAY_MIN_DL` = 10 (`lib/verify-gray-tones.ts:13`). The c tones keep apart in grey through their fills (89.6 / 79.3 / 69.2 / 58.9), and the band hides most of that cue in the header. The ADR's motivation is a book figure, and ADR 0144 targets e-book readers, many of which show only grey. D3 says `gray-tone-collision` is unchanged, and groups are not among its samples anyway: `bands/group.ts` has no `verify.tones`.

Fix: in D3, add each band colour (painted, per side) to the gray-tone samples as a fill when two or more groups with `header: 'band'` and different tones appear. The rule then warns at L* < 10 with the existing remedies. In the README, recommend pairs that clear it (for example c1 with c3, or a band with the tier name in the title). U1 adds a c1 + c2 band test that warns.

### A4 (Major): the `header: 'text'` half of D3 makes a default combination warn; not listed

Evidence: spike 2. In the `amber` theme and the slide theme `1`, `group({tone: 'accent', title})` draws its title in accent by default (`groupTitleTone`, `lib/layout-util.ts:100`). That is `#a8632b` on the soft fill `#f1e3d3`, 3.72:1. With `titleTone: 'accent'`, a default `muted` group gives 4.40:1 there. In `blue` and `teal` all the defaults pass. Spike 3: no file in `examples/` hits, so the golden is safe. User figures in amber, and training-deck figures on `day: 1`, would get a new `a11y-text-contrast` warning for a combination that the library chose. D4 says only "既存の図は変わらない".

Fix: either change the default title ink of an accent group to `text` when accent on soft is below 4.5:1 (amber, `1`), or keep the default and say in D3 that amber and `day: 1` accent groups start to warn, with the one-line remedy (`titleTone: 'text'`). Either way, U1 adds the amber accent group case.

### A5 (Major): groups side by side get bands of different heights

Evidence: `layoutGroupRow` (`lib/layout-group-row.ts:18-41`) and `areas()` (`lib/layout-areas.ts:30-52`) lay each group out alone and then stretch only the frame height. The title is placed before `plan.top` (`lib/layout-group.ts:42-66`), so a title that wraps to 2 lines in a narrow column pushes only its own group's content down. With a text title this is barely visible. With a filled band, the band bottoms are visibly ragged across the row. Columns of banded groups (`row`, `grid`, `areas`, the JSON `board`) are the common layout, and at the 640px width of ADR 0144 titles wrap more often.

Fix: in D1, decide that groups with a band in the same `row` / `grouprow` / `areas` track take the tallest band of that track: lay out, take the maximum band height, and lay out again with it, as the stretch pass already does. Otherwise state that ragged bands are accepted. U1 adds a row of two banded groups, one title wrapping.

### B1 (Minor): the band must hang from the snapped frame top, not from the cursor

Evidence: `frame.y = snapGrid(top0)`, but the title and the content start from `ctx.y = top0` (`lib/layout-group.ts:33-40`). These can differ by up to 2px. D1 says "枠の上端に接する" and measures the band from the title's line height. If the title is placed from the cursor, it can sit off-centre in the band, or touch its edge.

Fix: say that the band spans `frame.y .. frame.y + bandH`, and that the title's top is `frame.y + 8`. Rounding to 4 applies to `bandH`.

### B2 (Minor): dashed frames under a solid band

Evidence: `renderBoxRect` draws a 2.5px stroke centred on the rect edge, dashed for `danger`, `removed`, `dashed: true` and frameStyles' plain default (`lib/emit-box-frame.ts:15-22`, `lib/frame-styles.ts:82-85`). A band drawn after the rect covers only the inner half of the top stroke. The outer 1.25px stays dashed above a solid band, and the dashed cue of the top edge is lost.

Fix: draw the band as a path that also strokes the top edge (solid), or inset it by the stroke and say so. Add `dashed` to the U1 shape test.

### B3 (Minor): the accent default ink and a frameStyle `titleTone` must not reach the band

Evidence: `groupTitleTone` makes an accent group's title accent when nothing is written (`lib/layout-util.ts:100`). On the accent band, accent text is 1.0:1. `resolveGroupFrameStyle` copies a style's `titleTone` into the group as if it were written (`lib/frame-styles.ts:86`). D1 says only that a written `titleTone` is followed.

Fix: state that with `header: 'band'` the derived accent default is not used, and that a `titleTone` from a frameStyle counts as written (it then warns through D3). Add both to the U1 ink tests.

### B4 (Minor): the JSON spec "group part" is the `board` node, and it has no `titleTone` or `icon`

Evidence: the JSON group is `kind: 'group'` in `board` (`lib/spec-parts/board-definition.ts:33-37`, `FIELDS.group`). Its fields are id, title, tone, dashed, valign, children, areas, cols, gap and rowGap.

Fix: name `board`'s `FIELDS.group` in D4, and add `header` there with the "needs a title" check in its `check()`. Groups there sit in `areas`, so A5 applies.

### B5 (Minor): other text inside a coloured group is still checked on white

Evidence: `textContrast` checks every caption against `PALETTE.bg` (`lib/legacy-core.ts:142-144`). D3 fixes only the group title. A caption child in a `c3` group, or a muted caption in a c2 group (3.25:1, spike 2), has the same false pass.

Fix: either extend D3 to every caption inside a framed group (the innermost framed ancestor's fill, from `span`), or list it under 見送ったこと.

### n1 (nit): "灰色の帯" is not true on the slide themes

On `day: 1 | 2` the muted stroke is `slideStroke: 'border'` (`lib/tokens.ts:165`, `lib/box-style.ts:9-11`). The band is pale beige with dark text, not grey. Say so in D1.

## Verdict

converged: no (Blocker 0 / Major 5 / Minor 5 / nit 1)
