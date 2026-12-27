# ADR 0137 review (Opus, round 4)

Target: docs/adr-terminal @ f0de85e0 (`docs/adr/0137-terminal.md`, base `origin/main` 7ab3baf3)

## Method

I read `AGENTS.md`, the ADR at f0de85e0, `0137-opus-review-round3.md`, and the ADR's round-3 table. I also read the diff of the last commit (f0de85e0). It adds the `soft` ground and the PPTX `highlight` for slots.

Code read:

- White space:
  - `lib/svg-geom.ts:197-215` (`placeRuns`, `preserve`, `norm`)
  - `lib/html-overlay.ts:11-28`
  - `lib/html-document.ts:18-19, :31`
  - `lib/present/svg-allow.ts:22`
  - other users of `xml:space` (`lib/measure.ts:162`, `lib/web-measure.ts:31`, `lib/comic/slot-svg.ts:17`)
- Badge and lint: `lib/badge.ts:43-75`, `lint-svg.ts:212-243`
- Fill flags:
  - `lib/deck-layout.ts:518-605` (`Drawn`, `ruleIds`, `wideSearch`, `fillSearch`) and :627-690 (`chooseColumns`)
  - `lib/deck-render-figure.ts:18, :79, :142-146, :167`
  - `lib/deck-grow.ts:38`, `lib/deck-fill-width.ts:32-41`
  - `lib/pptx-deck-edge-core.ts:77-105`, `lib/pptx-edge-core.ts:7`, `lib/pptx-edge.ts:41`, `lib/pptx-selective-edge.ts:32`
  - `lib/spec-edge-core.ts:18-21` (`planFindings`)
- Verdicts: `lib/verify-core.ts:98-116`, `lib/types/verdicts.ts:29-35`, `lib/dsl/diagram.ts:35`, `lib/spec.ts:111`
- Ligatures: `lib/emit-svg-core.ts:39, :62`, `lib/svg-outline.ts:24-26`
- PPTX: `lib/pptx/text.ts:33-37` (`runXml`), and `CT_TextCharacterProperties` in the ECMA-376 transitional `dml-main.xsd`
- Colours: `lib/tokens.ts:15-27` (light), `:35-40` (dark), `wcagRatio`

Scratch run (`c.ts` in this folder), `wcagRatio`:

| Pair | blue | teal | amber (= day 1) |
|---|---|---|---|
| `text` on `soft` (light) | 13.21 | 13.54 | 12.92 |
| `text` on `soft` (dark) | 10.26 | 9.79 | 10.46 |
| `accent` on `soft` (underline, non-text) | 5.24 | 4.94 | 3.72 |
| `soft` on `code` (the slot's ground) | 1.16 | 1.13 | 1.18 |

Other pairs: `muted` on `code` 5.30. `c2` on `code` 5.20. `text` on `border` 11.31. `muted` on `border` **3.92**.

I changed nothing in the repo.

**Privacy.** Clean:
- the CLI, service and domain are fictional: `acme`, `AcmeCloud`, `acme.example.com`;
- so are the people and prompts: `Taro Yamada`, `taro`, `山田 太郎`, `PS C:\work>`, `(.venv) $`;
- `<LAN の IP>` is a placeholder;
- the requester is unnamed;
- the commit messages hold only titles and trailers.

## Round-3 findings

| Finding | Status | Note |
|---|---|---|
| M1 trailing `#` comment | resolved | D3 :163-165 refuses a word-initial `#` outside quotes for bash and PowerShell. It says `#` is ordinary in cmd. Tests are at :392. |
| M2 space runs | resolved | Each claim matches the code (details below this table). Small gaps are in n2 and n3. |
| M3 info is not a flag | partly | `verdict.findings` exists (`verdicts.ts:34`), and the rule-id set is a fair channel. But it is wired at one of six flag sites, and it misses the PPTX edge path (M1). It also cannot see a *second* wrapped command (M2). |
| m1 `.sd-m` | resolved | D2 :129-130, test :395. |
| m2 badge class | resolved | `badgeSvg` gets a class option, written first. The OK mark is a path. The slot's new ground is not covered (m2 below). |
| m3 zoom | resolved | D6 :242-243: the layer is not transformed, and `left` / `top` are recomputed in `applyZoom`. |
| m4 望む幅 | resolved | D7 :298-299. |
| m5 amber | resolved | The slot text is `text` on `soft`: at least 12.9:1 light and 9.8:1 dark. The `accent` underline on `soft` is at least 3.72:1, which passes 3:1 for non-text. |
| m6 W | resolved | D3 :158. |
| n1 | partly | D3 :168-169 keeps the "space at the head" rule, but the test plan :386 still lists "cmd で `"` の前では折らない" (n1 below). |
| n2-n7 | resolved | `terminal-slot-space` was added to D7. |

M2 details, checked against the code:
- `xml:space` is in the slide allow-list (`svg-allow.ts:22`).
- `placeRuns` keeps the runs when an ancestor has `preserve` (`svg-geom.ts:199-207`).
- The overlay's collapse is the single `replace` at `html-overlay.ts:17`.
- `.sd-t` has `white-space: pre` (`html-document.ts:18`).
- D3 :161 says a break eats the whole run of spaces. Tests are at :393.

On PPTX `a:highlight` (asked):
- It is valid DrawingML. `CT_TextCharacterProperties` has `<a:highlight>` (`CT_Color`) after the fill and effect groups and before `uLnTx`/`uLn` and `uFillTx`/`uFill`. `pnpm validate:pptx` checks that order with xmllint.
- PowerPoint draws it only in recent builds (the text highlighter, Microsoft 365 / 2019-and-later era). I could not confirm from here exactly which perpetual versions draw it.
- Older builds ignore the element without a repair prompt, because it is in the schema. So the underline is the only cue that is sure to show, which is the right design.
- The gaps are only in wording (m1).

## Major

**M1 D7 :300-303, D10 :369: `FILL_INFO_RULES` is wired into one flag site. Flags are built in six places, and the PPTX edge path is not in this ADR at all.**

The ADR says "`deck-render-figure.ts` が `verdict.findings` からその規則を flags に足す". In the code, `ruleIds([...verdict.warnings, ...verdict.problems])` is written separately at each of these sites:

| Where | What it feeds |
|---|---|
| `deck-render-figure.ts:79` | the slide figure's `fillSearch` (the one D7 means) |
| `deck-render-figure.ts:167` (`drawColumnFigure`) | `chooseColumns` → `fillSearch` for **each column** (`deck-layout.ts` ~:670) |
| `deck-render-figure.ts:18` (`sized`) | `growFigure` (ADR 0085 larger labels). It rejects a larger text size that adds a flag (`deck-grow.ts:38`) |
| `deck-render-figure.ts:142, :146` | `fillWidthNote` (ADR 0106 D5) |
| `spec-edge-core.ts:18` (`planFindings`), used by `pptx-edge.ts:41` and `pptx-selective-edge.ts:32` | `FigurePlan.findings` → `ruleIds` in `pptx-deck-edge-core.ts:77, :88, :101`. This is the whole PPTX-deck-on-the-edge path (ADR 0055) |

An implementer who changes `:79` only gets these results:
- A terminal in a column, such as D8's own `terminal | terminal` slide, still picks a narrow width that wraps commands.
- So does the Worker's PPTX deck. That deck then differs from `pptx-deck` and `serve` for the same `deck.json`.

`planFindings` is already the precedent for exactly this: it adds the info `cause-line-scale-dropped` to the flags.

Fix:
- Put one helper next to `ruleIds` in `deck-layout.ts`, for example `fillFlags(verdict) = ruleIds([...warnings, ...problems, ...findings.filter(f => FILL_INFO_RULES.has(f.rule)).map(f => `[${f.rule}]`)])`.
- Use it at every `deck-render-figure.ts` site.
- Have `planFindings` add the `FILL_INFO_RULES` findings the same way it adds `cause-line-scale-dropped`.
- Add `lib/spec-edge-core.ts` to D10.
- Add tests: the 563 / 940 test from :394 for a terminal in a column, and for `renderDeckPptxEdgeWith`.

**M2 D7 :300 "いちばん広い幅で折れないコマンドが折れる幅は選ばない": rule-id flags cannot see a second wrapped command.**

- `fillSearch` and `wideSearch` reject a width only when its flags hold an id that the figure "as it is" (940) does not hold (`deck-layout.ts:544, :602`). `ruleIds` dedupes by id.
- So when **any** command already wraps at 940, `terminal-wrapped` is in the baseline. A narrower width that wraps ① and ② as well is then accepted.
- That is the common case: D7's own guide puts a note-column line at about 65 characters, and `acme login --host … --browser edge` is near it.
- The test at :394 (wraps at 563, not at 940) passes either way, so the gap ships silently.
- Wording: the baseline is the figure at 940, not "いちばん広い幅". Under `wideSearch` a wider width only removes wraps.

Fix: make the flag name the command, for example one `terminal-wrapped@<line index>` string per wrapped `cmd`.
- `Drawn.flags` are opaque strings compared by inclusion, so nothing else changes.
- Change the sentence to "940 で折れないコマンドが折れる幅は選ばない".
- Add a test: ③ wraps at 940 and ① wraps only at 563, so 563 is not chosen.

## Minor

**m1 D5 :206, D10 :364: `runXml` needs more than `underline`.**
- f0de85e0 added `soft` as the run's `highlight` and "線の色は `accent`".
- The underline colour is `<a:uFill><a:solidFill>…`, not an attribute.
- The schema order is `solidFill` → `highlight` → `uFill` → `latin`/`ea`. Today `runXml` writes `solidFill` and then `latin`.
- Fix: say "`runXml` に `underline`(`u="sng"` と `a:uFill`)と `highlight`(`a:highlight`)を足す。順は schema のとおり". Say also that older PowerPoint does not draw `highlight` (the underline stays). Update D10.

**m2 D4 :180, D2 :115: the slot's `soft` ground and the note column's "細い縦の線" have no element named.**
- D4 made the underline a `<path>` because measured x is off the 4px grid. The ground, a `<rect>` at the same measured x, has the same problem.
- In the test figure at :401-402 (3 slots), three such rects give 12 off-grid coordinates against about 8 on-grid ones in the frame and title band. `coordinate-grid` then fires (under 70%), and `--strict` fails.
- The divider is a `<line>` at x = command column + W, which is measured too.
- Fix: draw both as `<path>`, or give them `class="terminal"` first. State which.

**m3 D2 :97, :108, :136: no colour is given for the title band's text.**
- The band is `border` (`#e0d6c5`). `text` on it is 11.31:1, but `muted` is **3.92:1**. That is under 4.5:1, and the right-hand shell name ("PowerShell") is the kind of label one would draw in `muted`.
- Fix: say the title and the shell name are `text`, or add a test like the amber one.

**m4 D7 / M1: slide-medium figures (`diagram({day})`) never see the terminal's rules.**
- `verify-core.ts:107-108` filters `lintDiagram` to a fixed whitelist when `medium !== 'doc'`. `medium` is `'slide'` unless `theme` or `palette` is given (`dsl/diagram.ts:35`). JSON specs are always doc (`spec.ts:111`).
- So for a `.ts` slide figure, `terminal-wrapped`, `terminal-long-command` and `terminal-too-many-lines` are dropped, and `FILL_INFO_RULES` has nothing to read.
- Fix: say whether the terminal rules join that whitelist (as `auto-fit-applied` and others do), or that they are doc-only.

## Nits

- **n1 Test plan :386.** It still has "cmd で `"` の前では折らない", the rule that round 3 n1 dropped in favour of D3 :168-169's leading space. Delete it.
- **n2 D3 :174.** For `out`, say whether a break also eats the run of spaces, and whether the continuation keeps the line's leading indent. With `xml:space="preserve"` both now show.
- **n3 D2 :121 / D10 :362.** The overlay change also reaches `lib/comic/slot-svg.ts`, whose `<text>` already has `xml:space="preserve"`, so `build --html` of a comic may change. Name it in the U1 golden note.
- **n4 D2 :129.** `.mono` is emitted only when some band def has `mono` (`emit-svg-core.ts:39`). The terminal def must set it.
- **n5 D7 :280.** The error row does not list the trailing `#` comment, curly quotes, emoji in `cmd`/`prompt`, or the length limits. "D1・D3 の形の誤り" covers them, but the list reads as complete.
- **n6 D4 :181.** "`text` は `soft` の上でどのテーマも届く" holds for the three themes and both day palettes. A brand palette (`paletteMaker`) can pick any `soft`. Say "名前のあるテーマ".

## On the points asked

- **Round-3 Majors:**
  - M1 (trailing `#`) and M2 (`xml:space` and the overlay) are resolved, and correct against `svg-geom.ts`, `html-overlay.ts` and `svg-allow.ts`.
  - M3 is only partly resolved: the channel is right in kind, but it has one wiring site of six (M1 here), and rule ids are too coarse for the promise (M2 here).
- **Round-3 Minors:** m1-m6 are resolved, and each claim holds against the code: `.sd-m`, `badgeSvg` and the lint regex, `applyZoom`, and the contrast numbers above.
- **PPTX `a:highlight`:** valid in the schema, at the position given above. PowerPoint draws it only in recent builds, and the underline is the reliable cue (m1).
- **New problems from the round-3 edits:**
  - M1 and M2, from the `FILL_INFO_RULES` text;
  - m1 and m2, from the `soft` ground added in round 3 and f0de85e0;
  - n1, left over from n1.
- **Owner decisions:** all 13 still stand alone, in plain words, each with a recommendation. Decision 2's promise now holds (M1 of round 3). Decision 6's example matches D8 and the tests.
- **Examples:** fictional only.

Verdict: 0 Blocker, 2 Major, 4 Minor, 6 nits. M1 and M2 are both about the fill flags: one helper used at every flag site, `planFindings` included, and one flag per wrapped command. After them, and m1-m2 (one sentence each), the ADR is ready for the owner.
