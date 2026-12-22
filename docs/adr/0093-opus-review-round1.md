# PR #548 review (Opus, round 1)

Target: docs/adr-image-annotation @ 026d46542347412b3268dc66c19f53e22a5a8505

## Conclusion
Not converged. Passing pictures by name (D2) is a sound choice, and the spike reproduces every row of the ADR's result tables. The automatic note layout (D1), the mark checks (D4) and the JPEG path (D2) leave ordinary inputs that draw a wrong or unreadable figure with no message. There are also figures at width 940 that the JSON author has no field to repair. The list of entry points leaves out the deck, PPTX and `validateSpec`, which take the same spec.

## Previous round
None (round 1).

## What was checked
- **Spike:** rerun on the reviewed head. All of its verdicts match the ADR.
- **Code claims:** read and confirmed for the sniffing and the 8 MB and 300 KB limits, the slide allowlist (PNG and JPEG only), and `spec` refusing `image` at `parts[0].type`.
- **PPTX:** a one-mark figure with a line was written with `pptx-diagram.ts`. It holds one PNG and one SVG, an `anchor-shot` shape, the note box and the arrow, as the ADR says.
- **Size:** a 7.8 MB random PNG in an `auto` figure goes through render, lint, allowlist, outline and `svgToPng` in under 1 s in total.
- **Rim:** prototyped as a 7px `bg` stroke under the frame. It works in dark, and `check --strict` on the four image examples still passes.
- **CI:** green on the head.
- **Prototypes:** each used a 640x400 picture and `image()`, `row`, `group` and `connect`, as the spike does. None is committed. The D1 and D2 entry points themselves were not built.
- **Not checked:** every claim about the MCP server (private repository), the 15 real screenshots, bundle sizes, and the HTML format.

## Findings

### M1 (Major): D1 chooses between lines and a list by width alone, but the side layout fails at width 940 on mark geometry, and the JSON has no field to repair it
- Evidence (ran, `row([image 440, group(notes)])`, `mN:right` to `nN:left`, width 940, straight lines as in the spike):
  - Two marks at the same height (`[0.05,0.3,0.3,0.15]`, `[0.6,0.3,0.3,0.15]`): problem `connect(m2:right -> n2:left) path overlaps "説明 1" by 3x21px`.
  - Two marks on the left and two on the right: three such problems. Eight stacked marks with bodies: many. The first two are normal screenshots (a menu and a pane).
  - Three marks with a short body, the ADR's own positions: problems at widths 440, 600 and 700, none at 800.
- Cause (read; this is the one the ADR leaves open, and it also explains `lines-04`): `segRect` in `lib/connect-geometry.ts:34` returns the bounding box of a segment plus the stroke pad. `connectSegmentHits` (line 196) tests that rectangle, so a diagonal line "hits" a sibling note that it does not touch. In the drawn SVG, `M438,161 L496,271` reaches x=496, the left edge of every note, only at its own note. A threshold measured with this check would measure the false positive. Changing the check affects every `connect()` user, and D5 does not say whether U2 depends on it.
- With `route: 'elbow'` those path problems disappear, but `edge-crossings` is reported (16 overlaps for the eight marks). In the left/right case the line of mark 1 is drawn straight through the frame of mark 2 and the line of mark 3 through mark 4. No check mentions either one, with straight or elbow lines.
- The example in D1 asks for `width: 560`. In a `row` at width 940 the picture is drawn 440 wide, silently. D1 does not say whether the picture shrinks or the notes move below when both do not fit, nor what happens when `width` is omitted (the default is the full content width).
- Fix: decide the rule on geometry as well as width (for example: draw lines only when no line crosses another mark or another line, else use the numbered list), name the line route, say whether the picture or the notes give way, and say whether `segRect` is fixed first.

### M2 (Major): leader lines have no rim and take the page's ink, so they vanish on a light screenshot in dark mode
- Evidence (ran): the 440px side layout with `appearance: 'dark'` draws the line as `#ece6da` over the picture's `#fafafa`, a contrast of 1.19:1. The line cannot be followed across the picture. Problems are empty, and the only warning is `graph-disconnected`.
- A light figure with a dark-mode screenshot is the same case: `#22201b` on `#282828` is 1.10:1 (computed). `auto` has the first case in its dark half.
- The owner's rim is for mark frames. With the rim prototyped, the frames are readable in dark and the lines are still lost. D1 starts every line on a mark inside the picture, so this is the default output of `note`.
- Fix: say how the part of a line over the picture stays visible (the same rim, or start the line at the picture's edge), and add dark and `auto` with a light and a dark picture to the acceptance conditions.

### M3 (Major): a JPEG with an EXIF orientation puts every mark on the wrong place, differently in the browser and in resvg
- Evidence (ran): a 640x400 JPEG with a red block at the top left, given an Orientation=6 tag, with mark `[0,0,0.25,0.25]` on the block.
  - resvg (`svgToPng`): the red block is under the mark.
  - Chromium: the picture is rotated and then squeezed into 560x352. The block is at the top right, and the mark frames empty grey. The browser reports a natural size of 400x640.
  - `verdict` has no problems and no warnings.
- Cause: `sniffImage` reads the SOF size and ignores EXIF, and `<image>` is emitted with `preserveAspectRatio="none"`. PPTX carries both an SVG and a resvg PNG, so its two pictures can differ as well.
- The ADR mentions EXIF only as a privacy matter and decides that it stays in the file. D2 admits JPEG, and D1 makes positions fractions "of the picture" without saying which orientation. Phone photos of a screen have this tag.
- Fix: decide it in D2 (refuse an orientation other than 1 with a message on how to fix the file, or normalise it), for `image()` too.

### M4 (Major): D4 excludes a mark's own plate, which is the one that hides small targets
- Evidence (ran): at picture width 560, marks `[0.82,0.2,0.05,0.06]` and `[0.7,0.82,0.05,0.07]` with labels "1" and "2" are 28x21 and 28x25 px. Their plates are at least 24x28 px and cover almost all of them. The thing pointed at cannot be seen. No problem, no warning.
- In a 320px figure, a switch of 0.11x0.1 is hidden the same way.
- Neither D4 rule fires: `image-mark-covered` counts only a plate that is "自分のものではない", and both sides are over 12px. Numbered frames on buttons are the requested use. The 12px limit is below the 28px height of a 14px plate, and the rim takes more of the inside.
- Fix: include the mark's own plate in `image-mark-covered`, or place the plate outside a small mark, and say which.

### M5 (Major): D2 names only `renderSpec`, `renderSpecEdge` and the selective renderers, but `image` in the spec catalogue reaches entries that have no way to receive pictures
- Evidence (read):
  - `lib/deck-spec.ts:11-19` builds the deck schema from `specSchema` and validates figures with `validateSpec`. `lib/deck-render-figure.ts:42` and `lib/pptx-edge.ts:25` call `specToDiagram(spec)`. The selective deck loaders call `validateSpec` too.
  - After U2 a deck would accept `image` in its schema and then either always fail or fail late. D2 limits the formats to PNG and JPEG because of slides, yet gives decks no `images`.
  - `validateSpec(spec)` and `specToDiagram(spec)` take no options. Whether a spec with a name and no `images` is valid is a public behaviour the ADR does not choose.
- The same applies to D3. It removes `image` from the list of `render_diagram` only. The core hands `specSchema`, `deckSchema` and `validateSpec` to callers, so a server that also draws decks or only checks or saves diagrams gets `image` through those. (The server itself was not checked.)
- Fix: list every entry that takes a spec and say for each "takes `images`" or "refuses `image` with this message", and give `validateSpec` without `images` a defined result. One option is to leave `image` out of the full catalogue and offer it only as a selective part.

### M6 (Major): in the list form, a mark with a `note` but no `label` cannot be matched to its text
- Evidence (read): D1 makes `label` and `note` independent fields and drops the lines when the width is short, replacing them with "番号つきの一覧". The only link left is the number on the plate, and nothing requires a plate, a number in it, or distinct labels. The same JSON is clear at 940 and loses the correspondence at 440.
- The order is by position (top to bottom), so labels written 3, 1, 2 give a list out of order. D1 does not say whether the list number comes from `label` or is generated.
- Fix: decide it (for example, require a unique `label` when `note` is given, or number noted marks automatically) and say what the list prints.

### m1 (Minor): "壊れた PNG を断る" holds only for a broken header
- Evidence (ran): the first 33 bytes of the PNG (signature and IHDR only) are accepted, and the figure has a blank picture with no problems or warnings. A header claiming 4000x1 gives `<image height="0">`, also silently. The spike tries only `AAAA`.
- Fix: correct the sentence, and say in D2 whether a truncated file and a picture that rounds to 0px are refused.

### m2 (Minor): the rules for the `images` map are incomplete
- Evidence (read; the object lookup was run): `constructor` and `toString` match the allowed name pattern, and `{}['constructor']` is a function, so the lookup must use own properties only. The ADR does not cover a picture given but not used, a repeated `--image` name, a path containing `=`, or an `images` value that is a path or URL. That last case must be refused before the full `image()`, because `renderDiagram` would read the path.
- The `JsonSchema` subset in `lib/spec-kit.ts` has no `pattern`, so the name rule belongs in `check`. `check` and `build` receive no render options today.
- Fix: add one line for each case to D2.

### m3 (Minor): the catalogue's example cannot be drawn under the current contract
- Evidence (read): `test/spec.test.ts:308` and `:780` and `scripts/check-package-bundles.ts:204` draw or bundle every catalogue example with no pictures. `:780` also draws each on the canvases.
- Fix: say in U2 where the example's picture comes from, and include `canvas` in the acceptance conditions.

### n1 (nit): suppressing `graph-disconnected` for this form should not silence it for the other parts of the same spec
- Evidence (read): the rule works on the whole diagram (`lib/verify-connection-graph.ts`). An `accept` on the diagram would also hide a real break in a `board` beside the picture.

## Owner decisions
- Names only, not in MCP at first, and the rim are taken as given. Their unaddressed consequences are M2 (the rim does not reach the lines) and M5 (the other tools and the deck).

## Interference
- PR #546 (palette) and PR #547 (`board` loops) are open. D4 changes `lib/emit-image.ts` and the golden files of the image examples. No conflict with this PR's two files.

## Verdict
converged: no (Blocker 0 / Major 6 / Minor 3 / nit 1)
