# ADR 0137 review (Opus, round 2)

Target: docs/adr-terminal @ 30b9111c (`docs/adr/0137-terminal.md`, base `origin/main` 7ab3baf3)

## Method

I read `AGENTS.md`, the ADR as revised, `docs/adr/0137-opus-review-round1.md`, and the ADR's closing table that maps each round-1 finding to its fix.

Code read to check the fixes and the new claims:

- Deck rules: `lib/deck-rules.ts`
  - `specDigest` :50, `ITEM_LISTS` :44, `NOT_TEXT` :103, `specTexts`/`walk` :105-116
  - `forms` and `deck-same-form` :150-168, :203-211, `SAME_FORM_MIN` :131
- Figure text rules:
  - `lib/term-rules.ts` (`TEXT_KEYS` :8, `locatedTexts` :10-35)
  - `lib/text-rules.ts` (`isPlaced` :62, `midWordBreaksIn` :81-106, `missingGlyphs` :113-127)
  - `lib/budget.ts` :45-58
- Wrapping: `lib/wrap.ts` (`wrapStyledAtoms` :69-160, what `hang` and `breakLong` do, `CANNOT_START_LINE` :24)
- Shaping and outlines:
  - `lib/font-metrics.ts` (`advance` :99-109, `outlineFontFromFiles`/`shapeIn` :193-225)
  - `lib/svg-outline.ts` (`NOT_REPRODUCED` :24-26, the check :147-152)
  - `lib/emit-svg-core.ts:60-63` (the `.mono` rule), `lib/html-document.ts:31`
- Slide allow-list:
  - `lib/present/svg-allow.ts` (`ALLOWED_ATTRIBUTES` :20-42, `cssProblems` :98-110, `attributeProblems` :123-125)
  - `lib/present/render-deck.ts:150-158` (what happens to `unsupported`)
- Page: `lib/present/ui.ts`
  - `#live` in both pages :79, :86; `draw` :233-241; `showVideos` :261-275; `.vids` CSS :144
  - keydown :474-504, touch/dblclick/mousedown guards :509-563, `loadStatic` :669-680
- Slide data:
  - `lib/present/render-deck.ts:134-170`, `lib/deck-video.ts:35-43`
  - `serve-diagram.ts:129, :201`, `lib/site.ts:153`, `site-diagram.ts:247`
- Deck fit: `lib/deck-spec-core.ts:72` (`fitOf`), `lib/deck-layout.ts:8-20, :497-535`, `lib/deck-render-figure.ts:70-84`
- PPTX: `lib/pptx/text.ts` (`breakSpaces` :19-30, `runXml` :32-36), `lib/pptx/slide-core.ts:19-23`
- Lint: `lint-svg.ts:216-241` (`coordinate-grid`), `lib/layout-util.ts:13` (`LINE_HEIGHT_EM` 1.4), `lib/badge.ts:54-61`
- Names: `lib/terminal.ts` and `test/terminal.test.ts` (both exist today)

I ran code on this checkout. The scratch scripts are in this folder.

1. **`specTexts` on a mock terminal part** (`dr2.ts`). The strings it reads today are at these paths:
   - `parts[0].shell`, `parts[0].title`, `parts[0].prompt`
   - `parts[0].lines[0].comment`, `parts[0].lines[1].cmd`, `parts[0].lines[1].note`, `parts[0].lines[2].out`
   - `parts[0].lines[3].cmd[0]`, `…cmd[1].slot`, `…cmd[1].hint`, `…cmd[2]`, `parts[0].lines[3].prompt`

   If the skip applies only to the part's own keys, every `cmd`, `out`, `slot` and per-line `prompt` still leaks. See M2.
2. **`deck-same-form` with 5 tables + 5 terminals, and 6 + 5** (`dr2.ts`). Both give 0 findings today. Once terminal slides leave the count, the 5 + 5 deck has 5 body slides, under `SAME_FORM_MIN` 6, so still 0. See M4.
3. **`locatedTexts` with two shapes of `slot()`** (`tr2.ts`):
   - `{text: 'Taro Yamada', hint}` gives `acme | Taro Yamada | 名前`, so the sample is read.
   - `{slot: 'Taro Yamada', hint}` gives `acme | 名前`.

   See m1.
4. **The outliner's CSS filter** (`css.ts`). `NOT_REPRODUCED_CSS`:
   - does not match `font-variant-ligatures: none` or `font-feature-settings: "liga" 0` in a `<style>` rule;
   - does match `font-variant: no-common-ligatures`.

   `cssProblems` does not restrict properties. See M3.

I changed nothing in the repo.

**Shell semantics in the D3 table.**
- PowerShell rows are right: a backtick escapes the next character; inside `"…"` a doubled `""` is a quote; inside `'…'` a doubled `''` is a quote.
- bash rows are right. Note that `\` plus a line break is removed inside `"…"` too, so the only unsafe place to break in bash is `'…'`.
- cmd: `"` only, and `^` escapes outside quotes, which is right. Treating `""` as an escape or as close-and-reopen leaves the same quoted state, so the table's choice is harmless.
- Gaps the table does not model are in m4 and n2: smart quotes, `#` comments, `$'…'`, quotes nested in `$(…)`, and `--%`.

**Privacy.** Clean:
- `acme`, `AcmeCloud` and `acme.example.com` (reserved);
- `Taro Yamada`, `taro`, `PS C:\work>`, `(.venv) $`;
- 「社内向けの研修のスライドを作っている利用者」, and Issue numbers only.

The fix commit's message holds only the title and the trailers. No names, addresses or real hosts.

## Round-1 findings

| Finding | Status | Note |
|---|---|---|
| B1 `copies` never reaches the pages | resolved | Carried by `pageSlides`, `slidesJson` and `loadStatic`, with type checks. `--publish` is deferred as decision 13, with a printed line. |
| M1 `PartDef.notText`, `shell` | partly | The table form and `shell` are right, but the keys sit under `lines[j]`, not on the part (M2 below). |
| M2 quoting grammar per shell | resolved | Table, joined fragments, cmd `'`. Edge cases remain (m4, n2). |
| M3 PPTX structure | resolved | The continuation symbol must end the paragraph with no trailing space (m5). `DEFAULT_MONO_FONT` is not exported (n4). |
| M4 what is copied | resolved | The character list has gaps (m4). |
| M5 generic text checks | resolved | The placed shape also hides the text from `missingGlyphs` (m2). `slot()`'s own shape can still leak (m1). |
| M6 ligatures | partly | The SVG attributes chosen do nothing in browsers. The outliner change is scoped differently from the SVG one (M3 below). |
| m1 `comment` in `TEXT_KEYS` | resolved | |
| m2 D24 implemented | resolved | |
| m3 files to change | resolved | Add `lib/pptx/slide-core.ts` (n4). |
| m4 underline and `coordinate-grid` | resolved for the underline | The badges and OK circles are the larger risk (m3). |
| m5 scale arithmetic | partly | `fit: 'fill'` is the deck default, so the cap is 1.5, not 1.25. My round-1 note was wrong too (m6). |
| m6 page details | resolved | The viewer already has `#live` (m7). |
| m7 denominator | partly | The 5 + 5 example contradicts `SAME_FORM_MIN` (M4). A text-only column is undefined (m8). |
| m8 note height, button gap | resolved | |
| n1-n6 | resolved | |
| n7 `breakLong: false` and `hang` | not | My round-1 note was wrong: `hang` is not an indent (M1 below). |

## Major

**M1 D3 (lines 134-136), D10 (line 306): `wrapStyledAtoms(…, {breakLong: false, hang})` cannot do what D3 asks. `hang` is not a continuation indent, and the function has one width for every line.**

- `hang` is "room past maxWidth … where a line-ending 「、」「。」 may sit" (`lib/wrap.ts:76-77`, used only at :133-134). It neither indents nor reserves room for a symbol.
- I suggested it in round-1 n7. That was my error.
- `wrapStyledAtoms` takes one `maxWidth` for all lines (:78). D3 needs different widths:
  - line 1: W minus the symbol;
  - middle lines: W minus the 2-character indent minus the symbol;
  - last line: W minus the indent, with no symbol.
- It also brings rules that are wrong for commands:
  - kinsoku on `CANNOT_START_LINE` (:24-26, :135-150) moves the unit before a `・`, `：` or `！` along;
  - `phrase`-mode glue (:93) joins katakana and kanji runs;
  - the orphan fix rearranges the last lines.

  On a unit list that is already "words and quoted groups", these can move a break the quote scan chose.
- The test "続きの記号の幅を取る(付けてちょうど入る / 1 字はみ出す の境目)" (line 329) has no defined boundary until the per-line widths are stated.

Fix:
- In D3, state the widths:
  - line 1 = W − w(" " + symbol);
  - lines 2.. = W − w(indent) − w(" " + symbol);
  - the last line needs no symbol (or say a symbol's room is kept on every line, which is simpler and only costs 2 characters).
- Have `lib/terminal-wrap.ts` run its own greedy loop over the units the quote scan gives. It is about 15 lines and has no kinsoku.
- Keep `wrapText` for `out` and `comment`, as D3 already says.
- Say which width the "1 つの塊が入らない" error uses. Recommended: the continuation-line width, since any unit after the first can land there.
- Drop `hang` from D3 and D10.

**M2 D8 (lines 268-270): `PART_NOT_TEXT` as worded skips nothing that matters. The keys are not on the part; they are under `lines[j]`.**

- "`walk` は、その種類の部品のそのキーを飛ばす" reads as the part's own keys. On a terminal part those are `shell` and the figure-wide `prompt`.
- `cmd`, `out`, `slot` and the per-line `prompt` are at `parts[0].lines[j].cmd`, `…cmd[k].slot` and `…lines[j].prompt` (Method 1). They would all still reach `deck-term-variant` and `text-two-sentences`.
- So the deck-side half of decision 8 would not hold. The planned test (line 343) would catch it only if it uses a `cmd`, not only `shell`.
- `hint` is not decided. It sits inside `cmd`, so a skip at any depth drops it, and a skip by key name keeps it. It is 地の文 (「自分の名前」).

Fix:
- In D8: "for a part of that type, `walk` skips those keys at any depth inside the part". Carry the set down the recursion; it is one argument.
- Say that `hint` is not read: it lives inside `cmd`, and its text is the learner's own value, not the deck's wording.
- Make the test assert that none of `parts[0].lines[3].cmd[1].slot`, `…lines[1].cmd`, `…lines[2].out` or `…lines[3].prompt` is returned. Also assert that `…lines[0].comment` and `…lines[1].note` are.

**M3 D2 (lines 110-114), D5 SVG row (line 162): the ligature fix uses attributes that browsers ignore. The one attribute they would honour makes outlined slides fail.**

- `font-variant-ligatures` and `font-feature-settings` are CSS properties, not SVG presentation attributes. They are not in SVG 2's list of presentation attributes, so `<text font-variant-ligatures="none">` has no effect.
- So the `build` SVG in a browser with JetBrains Mono still joins `--` and `->`, which is the defect M6 was about.
- They are also not in the slide allow-list (`svg-allow.ts:20-42`). The ADR's "通らなければ許可リストに足す" would widen it for nothing, because outlined slides have no `<text>` left.
- The attribute that is a presentation attribute, `font-variant` (allowed, `svg-allow.ts:28`), is in the outliner's `NOT_REPRODUCED` (`svg-outline.ts:24`). It lands in `unsupported`, and `render-deck.ts:154-158` refuses the slide.
- D2 also scopes the change two ways:
  - SVG: "ターミナルの文字";
  - outliner: "等幅の run", which is every mono run, including `bodyMono` and table `mono`, because `OutlineFont.shape` only knows the family.

  The two would disagree for those other parts.

Fix:
- Put the property in the stylesheet the SVG already has: `.mono { font-family: …; font-variant-ligatures: none; }` (`emit-svg-core.ts:62`, and `html-document.ts:31` for the HTML overlay).
  - It passes `cssProblems`.
  - `NOT_REPRODUCED_CSS` does not match it (Method 4).
  - The outliner leaves the `.mono` rule in place (:214 strips only `text` / `.emoji`).
- Scope the whole change to every mono run, in both places:
  - The outliner's `shapeIn` passes `-liga,-calt,-dlig` when `family === 'mono'`. No interface change is needed.
  - The measuring side (`advance`) does the same. For a monospace face this changes no width; say so.
- U1's golden note: the `<style>` text changes in every golden that uses mono, even under Docker's Liberation Mono. List them in the PR rather than "if any".
- Drop the allow-list sentence.

**M4 D8 (lines 278-279), test plan (line 344), decision 6 (line 387): the worked example contradicts the rule stated next to it.**

- D8 says terminal slides leave the numerator and the denominator, and that `SAME_FORM_MIN` (6) is applied after removal.
- Its example (表 5 枚 + ターミナル 5 枚: today 50%, after removal 100%) then has 5 body slides, under 6, so nothing fires. The test "表 5 枚 + ターミナル 5 枚で出る" cannot pass.
- Today the same deck gives 0 findings (Method 2).
- Decision 6's "表ばかりのデッキでは今より出やすくなる" rests on this example. The owner would decide on a case that does not happen.

Fix:
- Use 6 tables + 5 terminals:
  - today: 6/11 = 55%, no finding (Method 2 gives 0);
  - after removal: 6/6, a finding.
- Change the test row, D8 and decision 6 to match.
- Add the 5 + 5 deck as a "no finding" row, so the `SAME_FORM_MIN`-after-removal rule is tested too.

**M5 D2 (line 107), D6 (lines 209-210), decision 5: the button is sized by the slide, so on a phone it is far too small to tap. A phone is the case decision 5 recommends it for.**

- The button sits in a 24 px gap in figure units. That becomes a fraction of the slide (D6), as videos are placed (`deck-video.ts:35-43`, `ui.ts:270`).
- On a 390-CSS-px-wide phone the slide is drawn at about 0.30×. At the 'fill' cap of 1.5, the gap is 24 × 1.5 × 0.30 ≈ 11 CSS px.
  - WCAG 2.2 SC 2.5.8 asks for 24 × 24 CSS px.
  - Touch guidance is 44 px.
- A video is big, so sizing it by percentage is fine. A button is not.
- The ADR does not say the button has a size of its own, so an implementer copying `showVideos` will make it the gap's size.

Fix:
- In D6: the gap only anchors the button. The button is at least 24 × 24 CSS px, or 44 × 44 under `@media (pointer: coarse)`. It is centred on the gap's centre and may extend over the frame.
- Its icon does not scale with zoom. Either apply the zoom transform only to its position, or say it scales and keep the minimum.
- Add a string-level test for the minimum size rule.

## Minor

**m1 D1 (lines 69-73), D8 (lines 262-265): the shape `slot()` returns is not fixed, and the natural one leaks into `term-variant` and `text-placeholder`.**
- `locatedTexts` walks the DSL band. Under a non-text key it still reads any child key in `TEXT_KEYS`, and `text` is one (`term-rules.ts:8`, :29).
- A `slot()` that returns `{text, hint}`, or a builder that stores the joined command as `text`, puts `Taro Yamada` into the figure's text (Method 3).
- `rich.ts` uses `of`, not `text` (:18), but a terminal author will not know to avoid `text`.

Fix:
- State the DSL shape as `{slot, hint}`, the same as JSON.
- State that neither the band nor its chunks may use a `TEXT_KEYS` name (`text`, `label`, `body`, `items`, `rows` …) for `cmd`, `out`, `prompt` or `slot` text.
- Add a test with a sample that collides, for example `slot('AcmeCloud')` in a figure whose `note` says `acmecloud`.

**m2 D7 (lines 246-248): the placed shape that keeps the generic checks out also keeps `missingGlyphs` out, and emoji are common in CLI output.**
- `missingGlyphs` reads only the keys `text`, `lines`, `label` and `title` (`text-rules.ts:122`).
- `{kind, chunks, y}` hides the terminal's text from it. An `out: '✅ done'` (U+2705 is outside `EMOJI_RE`) comes out blank in resvg and the PNG, and nothing reports it.
- Any emoji is about 1 em wide against the mono 0.6 em, so the columns after it shift.

Fix: decide in D1 either way.
- Recommended: emoji are an error in `cmd` and `prompt`. In `out`, they are drawn through the emoji `<tspan>` path, and the band calls the glyph check on its chunks.
- Or: emoji are an error in all four.

**m3 D2 (line 109), D4 (line 150), test plan (line 336): the underline fix leaves the badges and OK circles, which are the bigger `coordinate-grid` risk.**
- The row pitch is 14 × 1.4 = 19.6 px (`layout-util.ts:13`).
- Each numbered row has a `badgeSvg` circle. With a given baseline, its centre follows the ink and is off the grid (`badge.ts:60-61`).
- If the OK mark's 丸 is a `<circle>`, each OK row adds another.
- Take 10 numbered rows + 6 OK rows:
  - 16 circles give 32 counted coordinates, about half off the grid;
  - the frame, title band and divider give about 12 on the grid;
  - that is about 64%, under the 70% that `--strict` fails (`lint-svg.ts:233-238`).

Fix: either
- snap the row pitch to 20 px (and say the terminal's line height is 20/14, not `LINE_HEIGHT_EM`), or
- give the badge and OK shapes `class="terminal"` and exempt that class as `route-strip` and `geo-map` are (:216).

Also add a 10 + 6 row test.

**m4 D1 (lines 79-82): the list of refused characters misses some that look like ordinary text but paste differently.**
- **No-break space U+00A0** (and the other `\p{Zs}` apart from U+0020) looks like a space. bash and PowerShell do not split on it, so `acme --version` becomes "command not found". It is the most common copy-paste fault in training material that went through Word.
- **Smart quotes** “ ” ‘ ’:
  - PowerShell treats them as quote characters, but the D3 scanner does not, so it may break inside a real PowerShell string.
  - bash and cmd treat them as literal.
- **Other invisible characters** the list leaves out: U+061C, U+180E, U+2028 and U+2029, and the tag characters U+E0000-E007F (invisible text).

Fix:
- Refuse `[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]`, plus any `\p{Zs}` other than U+0020, in `cmd`, `prompt` and `slot`. Cf already covers the bidi controls, the zero-width characters, U+FEFF and the tags.
- Refuse smart quotes in `cmd`, with a fix-it message: `“ は曲がった引用符: " に直す`.
- Have `loadStatic` drop a copy whose `text` matches the same pattern. That costs one regex and covers an old or hand-edited `slides.json`.

**m5 D3 (line 134), D5 (lines 171-172): the continuation symbol must be the last character of its line.**
- In PowerShell, a backtick followed by a space is not a continuation.
- In bash, `\ ` is an escaped space.
- So `… acme.example.com ` + "`" + one trailing space, pasted from PowerPoint, runs as two commands. That breaks decision 2's promise.
- `breakSpaces` (`pptx/text.ts:19-30`) adds such a space to left-aligned lines broken at a space. It would bail out here only because the symbol is not in the source text, which is luck rather than design.

Fix: state that the symbol ends the paragraph with no trailing space, and that the terminal adapter does not use `breakSpaces`. Add a PPTX test that every non-last paragraph of a command ends with the symbol.

**m6 D7 (lines 254-258), decision 7 (line 389): the deck default is `fit: 'fill'`, so the cap is 1.5, not 1.25.**
- `fitOf` defaults to `'fill'` (`deck-spec-core.ts:72`, `deck-layout.ts:15`). My round-1 m5 said otherwise and was wrong.
- A terminal narrower than its room is drawn at up to 21 px, not 17.5 px.
- Under 'fill', the search passes over a width only when it raises a rule id that the figure at full width does not (`deck-layout.ts:527-535`, from `verdict.warnings` and `problems`).
- The ADR does not say whether `terminal-wrapped` (info) counts there. If it does not, 'fill' can pick a narrower layout that wraps a command in exchange for larger text.

Fix:
- Restate the numbers: 1.5 by default, and 1.25 only under `fit: 'width'`.
- Base decision 7's "14 行" on 21 px, or say it holds at both sizes.
- Say that a width at which a command wraps that does not wrap at full width is passed over. Recommended: route `terminal-wrapped` into the flags.

**m7 D6 (line 214), D10 (line 314): "閲覧ページには `#live` を足す" is wrong. Both pages already have one.**
- The viewer has `#live` at `ui.ts:79` and the presenter at :86.
- `draw()` overwrites it on every state message (:241). A linked presenter's page turn can cut the copy notice off.

Fix:
- Drop the addition.
- Either use a second polite region for copy notices, or accept that a slide change replaces the notice and say so.

**m8 D8 (lines 276-277): a terminal next to a text-only column is undefined.**
- A column with `text` and no figure has the form `text` (`deck-rules.ts:168`). "図を置いた所の図が、どれも terminal" can be read to include that slide, since the text column holds no figure.
- Fix: say that a slide with any holder whose form is not `terminal`, a text column included, is counted as today. Add a test row.

**m9 D9 (line 295), D6 (line 201): the limits differ by path, and the page drops data silently.**
- The 300-character and 30-per-slide limits are checked in JSON (D9) and in `loadStatic`. They are not checked in the DSL or in `pageSlides`.
- So a `.ts` figure with a 320-character command gets a button under `serve` but none on the `site`.
- Two 20-command terminals in columns give 40 copies, and the site drops 10 of them with no message.

Fix:
- Apply the `cmd` limit in D1 for the DSL too, as an error.
- Have `renderDeck` warn when a slide has more than 30 copy targets, or raise the cap to fit `lines` × columns.

## Nits

**n1 Names.** `lib/terminal.ts` (the TTY query for `show`) and `test/terminal.test.ts` already exist.
- Name the new tests `test/terminal-band*.test.ts` / `test/terminal-wrap.test.ts`. Mention it in D10 so the task spec does not overwrite the existing test.

**n2 D3: forms the scanner does not model.** List them as known limits, or handle them:
- a word-initial `#` outside quotes starts a comment in bash and PowerShell, so `acme run  # don't` must not be "an unclosed quote";
- bash `$'it\'s'` uses backslash escapes;
- `"$(acme get "a b")"` nests quotes in both bash and PowerShell;
- after PowerShell's `--%` a backtick is literal.

Recommended: handle `#`. For the rest, never break after `$'`, inside `$(` or after `--%`, and report an error if the command is then too long.

**n3 D3 (lines 137-139).** For cmd, the continuation line gets a real space and the 2-character indent by position, so it draws 3 characters in, while the other shells draw 2. Either indent cmd by 1 character, or accept it and say so.

**n4 D5 (line 174), D10.** `DEFAULT_MONO_FONT` is not exported (`pptx/slide-core.ts:20`). Add `lib/pptx/slide-core.ts` to D10.

**n5 D6 (line 220).** Two details of the key handling:
- Exempt only the copy buttons (for example `.closest('.copy')`) from Space and Enter, so the toolbar buttons keep today's behaviour.
- The global handler returns early for `TEXTAREA` (`ui.ts:475`), so Esc on the fallback textarea needs its own listener.

**n6 D5.** PowerPoint's AutoCorrect turns `"` into “ ” when someone edits a command in PowerPoint. One line in the skill guide is enough.

**n7 D6 (line 210), accessibility.** The button's name gives only the number, so a screen-reader user cannot hear the command.
- Add `aria-describedby` pointing at a visually hidden element whose `textContent` is the command. It is read after the name, and only on demand.
- The faint resting state should keep 3:1 non-text contrast (WCAG 1.4.11), or say it is exempt because it becomes clear on hover and focus.

## On the points asked

- **Round-1 fixes:**
  - B1, M2, M3, M4, M5, m1, m2, m3, m6 and m8 are resolved in the text and can be built.
  - M1, M6, m5 and m7 are partly resolved (M2, M3, m6 and M4 above).
  - Round-1 n7 was my error, and it is carried into the ADR (M1 above).
- **Claims about the code:**
  - Wrong: `hang` (M1), the ligature attributes (M3), the default fit (m6) and the viewer's missing `#live` (m7).
  - Correct: the `pageSlides`, `slidesJson` and `loadStatic` plumbing, the `fill`-trial error handling (a width that fails is passed over: `deck-render-figure.ts:74-77`), `runXml` and `fontsOf`, and the `<path>` exemption from `coordinate-grid`.
- **Security of the copy layer.** Sound:
  - `createElement`/`textContent` only, data read from the array at click time, no `innerHTML`;
  - CSSOM positioning under `style-src 'self'`;
  - no CSP or Permissions-Policy change is needed.

  Two gaps: m4 (characters that look the same but paste differently, plus a matching check in `loadStatic`) and M5/n7 (tap size and the button's name).
- **Owner decisions:**
  - All 13 stand alone, are in plain words, and each has a recommendation.
  - Decision 6 rests on the wrong example (M4).
  - Decision 7's size basis is off (m6).
  - Decision 5's phone use needs M5.
  - Decision 2's PPTX-paste claim holds only with m5.
- **Privacy:** clean (see Method).

Verdict: 0 Blocker, 5 Major, 9 Minor, 7 nits. Fix M1-M5 in the text (all are wording or small spec changes) before the owner decides; no new round is needed for the Minors.
