# ADR 0137 review (Opus, round 3)

Target: docs/adr-terminal @ d26b268a (`docs/adr/0137-terminal.md`, base `origin/main` 7ab3baf3)

## Method

I read `AGENTS.md`, the ADR as revised, `docs/adr/0137-opus-review-round2.md`, and the ADR's closing table that maps each round-2 finding to its fix.

Code read to check the fixes and the new claims:

- Wrapping: `lib/wrap.ts:69-160` (`wrapStyledAtoms`, `hang`).
- Deck rules: `lib/deck-rules.ts` (`specDigest` :50, `NOT_TEXT` / `specTexts` :103-116, `forms` and `deck-same-form` :150-211).
- Figure text rules: `lib/term-rules.ts:8-35`, `lib/text-rules.ts:62-127`, `lib/budget.ts:45-58`, `lib/narrow-wrap-findings.ts`.
- Ligatures:
  - `lib/emit-svg-core.ts:60-63`
  - `lib/html-document.ts:15-31`
  - `lib/html-overlay.ts:11-28`
  - `lib/svg-outline.ts:24-26, :140-152, :214`
  - `lib/font-metrics.ts:99-109, :193-225`
  - the harfbuzzjs `shape(font, buffer, features?: Feature[])` signature
- White space: `lib/svg-geom.ts:197-215` (`placeRuns`, `xml:space`), `lib/present/svg-allow.ts:22`, `lib/html-overlay.ts:17-18`.
- Lint: `lint-svg.ts:212-243` (the exemption regex and `coordinate-grid`), `lib/badge.ts:52-75` (`badgeSvg`).
- Fit: `lib/deck-layout.ts:8-20, :518-602` (`Drawn.flags`, `wideSearch`, `fillSearch`), `lib/deck-render-figure.ts:60-95`, `lib/verify-core.ts:98-116` (what reaches `verdict.warnings`).
- Page: `lib/present/ui.ts` (`#vids` :70/:86, `showVideos` :261-275, `applyZoom` :283-284, keydown :474-504, guards :509-563, `loadStatic` :668-680).
- Plumbing: `serve-diagram.ts:129, :201-203, :243`, `lib/site.ts:153`, `site-diagram.ts:247`, `lib/present/render-deck.ts:134-170`, `lib/deck-video.ts:35-43`.
- PPTX: `lib/pptx/text.ts:19-36`, `lib/pptx/slide-core.ts:19-23`.
- Colours: `lib/tokens.ts:15-27`, `wcagRatio`.

Scratch run (`c.ts` in this folder): `wcagRatio` of the theme accents on `PALETTE.code` (`#f6f8fa`):

| Colour | Ratio on `#f6f8fa` |
|---|---|
| amber `#a8632b` | **4.40** |
| teal | 5.58 |
| blue | 6.06 |
| muted | 5.30 |
| `c2` | 5.20 |

I changed nothing in the repo.

**Privacy.** Clean:
- the CLI and service are fictional: `acme`, `AcmeCloud` and `acme.example.com` (a reserved domain);
- the user and prompt examples are fictional: `Taro Yamada`, `taro`, `PS C:\work>`, `(.venv) $`;
- `http://<LAN の IP>` is a placeholder;
- the requester appears only as 「社内向けの研修のスライドを作っている利用者」, with Issue numbers only.

The fix commit's message holds only the title and the trailers.

## Round-2 findings

| Finding | Status | Note |
|---|---|---|
| M1 `hang` / per-line widths | resolved | D3 states W − s and W − i − s and its own loop. `hang` is gone from D3 and D10. |
| M2 `PART_NOT_TEXT` depth | resolved | Any depth, `hint` not read, tests at the right paths. Matches `walk` (:109-113): one extra argument. |
| M3 ligatures in CSS | partly | `.mono` in `emit-svg-core.ts` is right, and `NOT_REPRODUCED_CSS` does not match `font-variant-ligatures`. But the HTML output's mono text uses `.sd-m`, not `.sd-ov .mono` (m1 below). |
| M4 `deck-same-form` example | resolved | 6 + 5 fires, 5 + 5 does not. Both are in the test plan and in decision 6. |
| M5 button size | partly | The minimum sizes are stated. But "same transform as `#vids`" contradicts "size does not change on zoom" (m3). |
| m1 `slot()` shape | resolved | `{slot, hint}`, and no `TEXT_KEYS` names. |
| m2 emoji | resolved | |
| m3 badge / OK `coordinate-grid` | partly | `badgeSvg` cannot carry a class, and the lint regex needs `class` as the first attribute (m2 below). |
| m4 refused characters | resolved | |
| m5 symbol last | resolved | |
| m6 default fit / fill flags | partly | `terminal-wrapped` is info, and info never reaches the fill flags (M3 below). |
| m7 `#copylive` | resolved | |
| m8 text-only column | resolved | |
| m9 limits | resolved | |
| n1-n5, n7 | resolved | |
| n6 | deferred | To the implementation PR's skill note. That is fine. |

## Major

**M1 D3 (lines 156-158), decision 2: a break inside a trailing `#` comment turns the rest of the comment into a command.**

- D3 now reads a word-initial `#` outside quotes as the start of a comment, but only for quote scanning. "その所から後ろでは折らない" covers only `$'`, `$(` and `--%`. So the greedy loop may break inside the comment.
- In bash and in PowerShell, a comment runs to the end of the physical line:
  - a trailing `\` or `` ` `` inside a comment is part of the comment, not a continuation;
  - so `acme run --x  # このオプションは … \` + newline + `  必要なときだけ` runs `必要なときだけ` as a second command.
- This happens when the command is typed as drawn, and when it is pasted from PowerPoint, so decision 2's promise ("見たとおりに打っても、PowerPoint から複数行で貼っても、1 つのコマンドとして動く") breaks.
- The HTML copy is not affected (it copies the unbroken line).
- D3 also does not scope `#` by shell. In cmd, `#` is an ordinary character (cmd's inline comment is `& REM`). So `acme tag #1 "x` would be let through as "comment" instead of being an unclosed quote.

Fix:
- In D3, treat everything from a word-initial `#` (bash and PowerShell only) to the end as one unit that is never broken, like `$(`. The comment then moves to the next line whole, or the "1 つの塊が入らない" error fires.
- Better still: refuse a trailing `#` comment in `cmd` (`lines[3].cmd: コマンドの中の注釈は comment の行か note に書く`). Comments already have their own line kind. That is one check instead of a rule plus a test.
- Say `#` is not special for `cmd`.
- Add a test: a bash command with a long trailing `#` comment does not end any non-last line inside the comment.

**M2 D1, D2, D5, D6: runs of spaces collapse in SVG and HTML, so the drawn line differs from the measured line and from the copied text.**

- D1 allows any run of U+0020 in `cmd` and `out`. CLI output is full of runs and leading indentation:
  - aligned columns such as `NAME      STATUS   AGE`;
  - indented YAML or JSON;
  - the ADR's own example `acme run  # don't`.
- Without `xml:space="preserve"`:
  - SVG `<text>` collapses each run to one space and drops leading spaces.
  - The outliner reproduces exactly that (`svg-geom.ts:199-214`: `norm` collapses unless an ancestor has `xml:space="preserve"`).
  - The HTML overlay collapses unconditionally (`html-overlay.ts:17-18`), even though `.sd-t` has `white-space: pre`.
- Measuring (`font-metrics.ts` `advance`) counts every space. So:
  - the terminal's columns and right edge are laid out for the full text but drawn shorter;
  - aligned output loses its alignment;
  - the copied text (from the source) differs from what is drawn. That breaks D1's own goal, 「描いた文字とコピーされる文字を必ず同じにする」.
- PPTX keeps the spaces in `<a:t>`, so PPTX and SVG would also differ.
- D3 also does not say which space of a run a break consumes.

Fix:
- In D2, the terminal's `<text>` elements carry `xml:space="preserve"`:
  - it is in the slide allow-list (`svg-allow.ts:22`);
  - the outliner honours it (`svg-geom.ts:199`).
- In `html-overlay.ts`, skip the collapse for a `<text>` with `xml:space="preserve"` (`.sd-t` already has `white-space: pre`). Add that file to D10.
- In D3, a break replaces the whole run of spaces it falls in. The continuation line starts at the next non-space character.
- Tests:
  - an `out` with aligned columns keeps its x positions in SVG, outlined SVG and HTML;
  - a leading-indent `out` keeps its indent.

**M3 D7 (lines 289-290), D3 (lines 164-165): "`terminal-wrapped` を、幅の候補を比べる知らせの一覧に入れる" has no channel. Info findings never reach the fill flags.**

- The fill search compares `Drawn.flags`. `deck-render-figure.ts` builds them as `ruleIds([...verdict.warnings, ...verdict.problems])`.
- `verdict.warnings` holds only `severity === 'warn'` findings (`verify-core.ts:113`). `terminal-wrapped` is `info` (D7's table), so it is never a flag.
- So under the deck default `fit: 'fill'`, the search will pick a narrower width that wraps a command, in exchange for larger text. D7 says this must not happen.
- The implementer has to invent one of three things:
  - make the rule `warn`, which conflicts with the table and with "折れたままでよければこのまま";
  - read `verdict.findings` for info as well, which changes the fill choice of every figure that has a width-dependent info finding, and so changes goldens;
  - special-case the rule id in `deck-render-figure.ts`.
- The same gap undercuts D7's "望む幅" story (m4): under `fill`, the terminal only narrows to its no-wrap width if wrapping is a flag.

Fix: say which, in D7. Recommended:

```ts
flags: ruleIds([...r.result.verdict.warnings, ...r.result.verdict.problems]),
fitFlags: r.result.verdict.findings.filter(f => f.rule === 'terminal-wrapped').map(f => f.rule)
```

- Better: a small `FILL_INFO_RULES` set next to `ruleIds` in `deck-layout.ts`, with `terminal-wrapped` its only member. It is named by rule id, not by band type, so the ADR 0080 D2b ratchet does not apply.
- Add D10 rows for `lib/deck-layout.ts` and `lib/deck-render-figure.ts`.
- Add a test: a terminal that wraps at 563 but not at 940 is not drawn at 563 under `fill`.

## Minor

**m1 D2 (line 123), D10: the HTML output's mono text is `.sd-m`, not `.sd-ov .mono`.**
- `html-overlay.ts:23` turns every `<text class="mono">` into `<div class="sd-t sd-m">`. `html-text-runs.ts:26` and `html-table.ts:13` do the same.
- `html-document.ts:31` (`.sd-ov .mono`) styles almost nothing after that conversion. `.sd-m` (:19) is the rule that applies.
- An implementer who edits only the rule the ADR points at leaves ligatures on in `build --html`. That is the one output where the text is selectable.

Fix: name `.sd-m` (`html-document.ts:19`) in D2, together with `.sd-ov .mono`, and add a test that `.sd-m` has `font-variant-ligatures: none`.

**m2 D2 (lines 119-120), D4 (line 175), D10: the `coordinate-grid` exemption cannot be reached as written.**
- `badgeSvg` writes `<circle cx=…>` or `<rect x=…>` (for a wide label such as "10") with no class, and takes no class option (`badge.ts:52-75`).
- The lint's exemption is `/<(?:rect|circle|line) class="(?:route-strip|geo-map)"[^>]*>/` (`lint-svg.ts:217`). It needs `class` as the **first** attribute.
- So a `badgeSvg` option is needed (`lib/badge.ts`, which D10 does not list), and the class must come first.
- D2 also says "OK の印の丸" needs the class, but D4 makes the OK mark one `<path>`, and paths are not counted.

Fix:
- Add `lib/badge.ts` (a `cls?` option, written first) to D10.
- Drop "OK の印の丸" from D2, or say the OK mark is a path and needs no exemption.
- Alternative: no exemption at all. Pass `snap4` and no `baseline`, so the badges land on the grid, at up to 2 px off the text's centre.

**m3 D6 (lines 232, 241): "ズームでは同じ変形を掛ける" contradicts "ズームでは位置だけを動かし、ボタンの大きさは変えない".**
- `#vids` gets `img.style.transform`, which is `translate(…) scale(z)` (`ui.ts:283-284`). Put on `#copies`, that scales the buttons by z.

Fix: say either of these.
- The layer gets the same transform, and each button carries `scale(1/z)` around its centre.
- Or the layer is not transformed, and the buttons' `left` / `top` are recomputed from `zoom` in `applyZoom`.

Add it to the page-script string tests.

**m4 D1 (line 92) vs D7 (lines 286-288): two meanings of "width".**
- D1: the terminal fills the band (default) or `width`.
- D7: the terminal has a 望む幅 (longest line + gutter + …), capped at the band's width, "だから短いコマンドだけの図は細くなり".
- No band has an intrinsic width today. The deck scales by `laidOut.width` (the diagram's), so a terminal narrower than its 940 diagram is not drawn larger.
- Under `fit: 'width'` there is no search, so "細くなり" is not true there.

Fix:
- Drop 望む幅 and say what happens. Under `fill`, the search picks the narrowest width at which nothing new wraps (this needs M3). Under `width`, the figure stays at its width.
- If a band-level natural width is meant, D1 must say the terminal is narrower than the band in documents too. Say how it is aligned.

**m5 D4 (line 172): the amber accent on the terminal's ground is under 4.5:1.**
- `#a8632b` on `PALETTE.code` is 4.40:1 (Method). That is under WCAG AA for 14 px body text (theme `amber`, `day: 1`).
- Blue (spec default) and teal pass.
- A brand palette (`paletteMaker`) can be anything.
- D2 and D4 give the band no `verify.contrast` hook, so nothing would say so.

Fix: one of
- draw the slot in `text` with the accent underline only;
- or use the theme's darker accent when the ratio is under 4.5;
- or add a `contrast` hook to the band.

Add a test for `theme: 'amber'`.

**m6 D2 (line 116), D3 (line 151): W and the button gap.**
- It is not said whether the 24 px gap is inside or outside W, the "コマンドの桁の幅".
- If it is inside, line 1 of a long command can run under the button.

Fix: "W はコマンドの桁から、ボタンの空き 24px を引いた幅".

## Nits

- **n1 D3 line 159-161.** With a space always put at the head of a cmd continuation line, the rule "続きの行が `"` で始まる所では折らない" never applies. Keep one of the two.
- **n2 D1 line 76.** Say what happens when `n: true` counts past 20, for example a 21st numbered `cmd`. Recommended: the same error as `n: 21`.
- **n3 D8 line 311.** A figure with two terminal parts (`terminal+terminal`) is not "部品 terminal 1 つだけ", so it is counted. Say whether that is intended.
- **n4 D2 line 127-128.** harfbuzzjs takes `Feature[]` objects (`shape(font, buffer, features?)`), not the string `-liga,-calt,-dlig`. Wording only.
- **n5 D6 line 224.** `loadStatic` type-checks `text`, `x`, `y`, `w` and `h`, but not `slots`. Say "strings, at most 60 characters, at most 10".
- **n6 D6 line 253.** The over-30 warning must be in `said`, so that `renderDeck`'s cache replays it on a hit (`render-deck.ts:137`, :166).
- **n7 D7.** A `slot` sample with a space outside quotes (`--user ` + `slot('Taro Yamada')`) copies as two arguments. That is worth a `terminal-slot-like`-style info, or one line in the skill guide.

## On the points asked

- **Round-2 fixes:**
  - M1, M2 and M4 are resolved correctly against the code.
  - M3 and M5 are partly resolved (m1, m3).
  - Of the Minors, m3 and m6 are partly resolved (m2 here, and M3 here). The rest are resolved.
- **New problems the round-2 edits introduced:**
  - M1: the `#` comment rule added for n2 leaves breaks inside comments.
  - M3: the "flags" sentence added for m6 has no channel.
  - m3: the zoom contradiction added for M5.
  - m4: D1 against D7.
- **Present before and not caught:** M2 (space runs).
- **Wrong claims about the code:**
  - `.sd-ov .mono` as the HTML rule (m1);
  - the lint exemption being "add to the list" (m2);
  - info findings being flags (M3).
- **Owner decisions:**
  - All 13 still stand alone, are in plain words, and each has a recommendation.
  - Decision 2's promise needs M1.
  - Decision 7's numbers and decision 6's example are now right.
- **Privacy:** clean.

Verdict: 0 Blocker, 3 Major, 6 Minor, 7 nits. M1-M3 are text-level fixes (a rule, an attribute plus one file, a named channel). After them the ADR is ready for the owner; no further round is needed for the Minors.
