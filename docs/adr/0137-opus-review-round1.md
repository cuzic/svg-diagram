# ADR 0137 review (Opus, round 1)

Target: docs/adr-terminal @ 6789517e (`docs/adr/0137-terminal.md`, base `origin/main` 7ab3baf3)

## Method

I read `AGENTS.md`, the ADR, and the parts of ADR 0003, 0085, 0095 (D2, D9, D24, D30) and 0124 (D4, D4a, rejected options) that it cites. I used `docs/adr/0130-opus-review-round1.md` as the format.

Code read to check the claims:

- Text rules:
  - `lib/term-rules.ts` (`TEXT_KEYS` :8, `locatedTexts` :10-35, `termVariants`/`caseClass` :43-56)
  - `lib/placeholder-rules.ts`, `lib/stock-phrase-rules.ts:82`
  - `lib/mid-word-findings.ts`, `lib/text-rules.ts` (`midWordBreaksIn` :81-106, `sourceText` :133)
  - `lib/narrow-wrap-findings.ts`, `lib/budget.ts` (`measureBudget` :45-58)
- Deck rules: `lib/deck-rules.ts` (`NOT_TEXT` :103, `specTexts` :105-116, `specDigest` :50, `deckFindings` :147-213, `SAME_FORM_*` :131)
- Wrapping: `lib/wrap.ts` (`wrapStyledAtoms` :78, `wrapAtoms` :330, `breakOverlongAtoms` :335)
- Band definitions:
  - `lib/band-def.ts` (hooks :117-200), `lib/band-table.ts`
  - `test/band-type-literals.test.ts` (`deck-rules.ts` max 1)
- Tokens and fonts:
  - `lib/tokens.ts` (`PALETTE` :15, `COLOUR_TONE_COLORS` :45-51, `ALLOWED_COLORS` :328-332, `FONT_STACKS` :336, `ROLES` :360)
  - `lib/font-metrics.ts` (fc-match :69-93, `fallbackFonts` :113, `outlineFontFromFiles` :193-210)
  - `lib/layout-util.ts:13`
- PPTX:
  - `lib/pptx/slide-core.ts:20-23` (`DEFAULT_MONO_FONT`, `fontsOf`)
  - `lib/pptx/text.ts:32-36` (`runXml`), `lib/pptx/table.ts`, `lib/pptx/prims.ts:28`
  - `lib/pptx/bands.ts` (`BAND_HANDLERS`)
- Page and deck:
  - `lib/present/render-deck.ts` (:150-170), `lib/deck-video.ts`
  - `lib/present/ui.ts` (CSP :8-11, `showVideos` :260-274, keydown :474-503, touch/dblclick/mousedown :509-563, `loadStatic` :673)
  - `lib/present/guard.ts`, `lib/site.ts` (`headersFile` :125, `slidesJson` :153)
  - `serve-diagram.ts:129`, `site-diagram.ts:247`, `lib/present/publish.ts:85-98`
  - `worker/src/presentation.ts` (:10-11, :33, :57, :127)
- Spec: `lib/spec-kit.ts` (`PartDef` :127-149), `lib/spec-parts/table.ts:8`, `lib/rich.ts` (exists)
- Lint: `lint-svg.ts` (`coordinate-grid` :221-241, `--strict` :383-391)
- Integration: `git diff --stat` of the geo-map merge (7ab3baf3, 39 files) and of the commit that added `lib/spec-parts/route-strip.ts` (16 files), compared with D10

I ran code on this checkout. The scratch scripts are in this folder.

1. **`deckFindings` on a mock terminal deck** (`dr.ts`). Three slides:
   - slide 1: title 「PowerShell を開いて acme を入れる」, a `terminal` part with `shell: "powershell"`
   - slides 2 and 3: `shell: "bash"` and `"powershell"`

   Results:
   - `specTexts` returns `{text: 'powershell', at: 'parts[0].shell'}`.
   - `deck-term-variant` fires: 「PowerShell」（1 枚目）、「powershell」（1・3 枚目）. See M1.
2. **`midWordBreaksIn` on an `out` line broken where the ADR allows** (`mw.ts`):
   - `acme-installer-2.1.0-win / dows-x64.msi` → word `windows`
   - `AuthenticationFai / ledException` → word `AuthenticationFailedException`

   This happens when the placed rows carry `{text, lines}`. See M5.
3. **Colours.** Lint luminance, by hand:
   - muted on the `border` title band: 103 vs 215, a difference of 112
   - in dark: 159 vs 68, a difference of 91
   - `accent` (blue / amber) on `code`: 164 and 134

   All are over 70. `#2d772f` is in `ALLOWED_COLORS` (the c2 light outline) and maps to `#5ea65a` in dark.

I changed nothing in the repo.

**Shell semantics checked.**
- PowerShell: a backtick is a continuation only as the line's last character. Inside `"…"` a backtick escapes the next character, so a backtick plus a line break gives a line break in the string. `'…'` is literal. The ADR's reason holds.
- bash: `\` plus a line break *is* removed inside `"…"`, and is literal only inside `'…'`. Refusing to break inside both is conservative and fine.
- cmd: `^` is literal inside `"…"`. `'` is not a quote character at all (see M2). After a `^` and a line break, the next line's first character is taken literally (see n4).

**Clipboard claims checked.**
- `navigator.clipboard.writeText` needs a secure context. `http://localhost` counts; `http://<LAN IP>` does not. It also needs a user activation, which a click handler gives.
- CSP does not govern it.
- Chromium's `clipboard-write` defaults to `self`. Firefox and Safari do not implement that policy token, but allow `writeText` on a gesture.
- No `Permissions-Policy` header is sent anywhere today (`guard.ts`, `site.ts` `_headers`).
- The claim is correct.

**Privacy check.** The examples are clean:
- `acme`, `AcmeCloud` and `acme.example.com` (a reserved domain).
- `Taro Yamada` / `山田 太郎` / `taro` are generic placeholder names.
- `git config`, `PS C:\work>` and `(.venv) $` are generic.
- 「社内向けの研修のスライドを作っている利用者」 identifies no one.
- The out-of-scope list names features, not topics.
- The commit message holds only the title and the trailers.

## Blocker

**B1 D6 (lines 142-143, 156), D10 (line 219): `copies` never reaches the published viewer pages, and does not reach the local ones either without changes D10 leaves out. 「Worker も `slides.json` と同じ形を配るので、そのまま動く」 is false.**

- **Worker:**
  - `lib/present/publish.ts:86` sends only `{hash, title, text, notes, bytes}`.
  - The Durable Object keeps fixed SQLite columns (`worker/src/presentation.ts:33`: `hash, title, text, notes, bytes`) and inserts only those (:127).
  - Its `deck` message is `{url, title, text}` (:57).
  - So under `serve --publish` nothing is stored and nothing is sent. Decision 5 recommends the button mainly for learners who open the page on their own devices, which is the published case.
- **Local serve:** `serve-diagram.ts:129` (`pageSlides`) builds each slide from named fields `{url, title, text, ...pageVideos}`. `copies` is dropped.
- **site:** `site-diagram.ts:247` and `lib/site.ts:153` (`slidesJson`) also build slides from named fields.
- **Static page:** `lib/present/ui.ts:673` (`loadStatic`) rebuilds each slide as `{url, title, text, videos}`. It would drop `copies` even if `slides.json` held it.
- **Video precedent:** ADR 0124 D4 refused `--publish` for decks with videos. It did not "just work" there either.

Fix:
- Add to D10/U3: `lib/present/publish.ts`, `worker/src/presentation.ts`, `serve-diagram.ts`, `site-diagram.ts`, and `loadStatic` in `lib/present/ui.ts`.
- On the Worker:
  - a schema change (a new column, or a JSON column with a migration for existing presentations);
  - the field in `SlideMeta`;
  - the field in the `deck` message.
- Validate `copies` at the Worker, which is a trust boundary:
  - an array of at most N items per slide;
  - `text` a string within the D9 limit (300);
  - `x`, `y`, `w`, `h` finite numbers in 0..1.
- Coerce types in `loadStatic` as it does for videos.
- Alternatively, state that U3 does not support `--publish`, as ADR 0124 did for videos, and make that its own owner decision. The Worker is deployed separately.

## Major

**M1 D8 (lines 181-183), decision 8: the deck-side exclusion cannot be built as written, and it misses `shell`, which already causes a false `deck-term-variant`.**

- `PartDef.notText` lives in `lib/spec-kit.ts`, but `deckFindings` gets only the raw figure JSON.
- `deck-rules.ts` has no access to part definitions. It imports only `FIGURE_ACCEPT_MAX`.
- Reaching the part registry from it would pull every part into the deck entries that import it:
  - `lib/pptx-deck-selective-edge.ts:12` and `lib/pptx-deck-edge-core.ts:5`;
  - this breaks the selective bundles that `scripts/check-package-bundles.ts` watches.
- The precedent in this file is a literal table keyed by part type:
  - `ITEM_LISTS` (:56), `CHARTS` (:62), and the `comic` exclusion (:114);
  - a keyed lookup does not count against the band-type-literal ratchet (that counts `.type === '<lit>'`).
- `shell` is not in `NOT_TEXT`, so `specTexts` reads the enum value `powershell`.
- `caseClass` puts `powershell` (plain) and `PowerShell` (mixed) in different classes. Any training deck that writes 「PowerShell」 in a title or lead on another slide gets a `deck-term-variant` warn. This is reproduced (Method 1).
- `bash`/`Bash` do not collide (both plain); `PowerShell` always will.

Fix:
- Replace `PartDef.notText` with a table in `lib/deck-rules.ts` next to `ITEM_LISTS`:

  ```ts
  const PART_NOT_TEXT: Record<string, ReadonlySet<string>> = {terminal: new Set(['cmd', 'out', 'prompt', 'shell'])};
  ```

  Have `walk` skip those keys for a part of that type.
- Add `shell` to the list in D8 and decision 8.
- Add a test: the Method 1 deck gives no `deck-term-variant`.
- Update D10's U2 row (drop `lib/spec-kit.ts`).

**M2 D3 (lines 102-104), D7 error row: the quoting grammar is not specified per shell, and "unclosed quote is an error" will reject valid commands.**

Three things the ADR does not say:

1. Quotes span `fill` fragments. In the ADR's own example (D1 line 54, D9 line 201) the `"` opens in fragment 1 and closes in fragment 3. A per-fragment scan sees two unclosed quotes.
2. Which characters quote, per shell:
   - **cmd.exe has no single-quote quoting.** `acme note add don't` or `echo it's` in `shell: 'cmd'` is valid but would be "an unclosed quote".
   - Inside `"…"`, `'` must be ignored in all three shells. `acme commit -m "it's done"` must not open a `'` quote.
3. Escapes:
   - bash: `\"` inside `"…"` and `\'` outside quotes;
   - PowerShell: `` `" `` and a doubled `""` inside `"…"`, and `''` inside `'…'`;
   - cmd: `""` inside quotes and `^"`.

   A naive scanner closes the quote early (and may then break inside it) or reports it unclosed.

- An implementer must make these choices, which AGENTS.md says not to do in implementation.

Fix: add a small table to D3 with columns "quote characters", "escape inside a quote", "escape outside", and "nesting", per shell:
- PowerShell: `"` (escapes `` ` ``, `""`), `'` (escape `''`).
- bash: `"` (escape `\`), `'` (no escape); `\` escapes outside quotes.
- cmd: `"` only; `^` escapes outside quotes.

Also say:
- the scan runs over the joined fragments, and a `fill` is one atom wherever it sits;
- in cmd, `'` is an ordinary character.

Add test rows for each: `"it's"`, `\"`, `` `" ``, `""`, cmd `don't`, and a quote across a `fill`.

**M3 D5 PPTX row (line 128), D6 (lines 157-158), decision 2: the PPTX text structure is under-specified, and the likely reading breaks the "paste from PowerPoint" claim and the alignment.**

- "行は 1 行ごとの段落" does not say where the prompt goes.
  - If `PS> ` is a run in the same paragraph, as in the SVG, selecting the command in PowerPoint copies `PS> acme --version`.
  - Pasted into PowerShell, `PS>` is run as a command. The D6 and decision-2 promise (「そのまま貼れば 1 つのコマンドとして読む」) fails for every line.
- Continuation lines are indented "to the start of the command".
  - With BIZ UDGothic at 0.5 em against the measured Liberation Mono at 0.6 em, an indent made of spaces or a `marL` computed from measured widths does not line up with the command text of line 1.
- `runXml` (`lib/pptx/text.ts:32-36`) has no underline parameter, and no `u="sng"` is emitted anywhere in `lib/pptx/`. The `fill` run needs a change to a shared helper that D10 does not list.
- `fontsOf(font)` (`slide-core.ts:23`) sets `mono: font ?? DEFAULT_MONO_FONT`.
  - Decision 11 keeps this, so a user with `"font": "Meiryo"` gets a proportional face in the terminal.
  - Then 「英数字の幅は 0.5 em…はみ出さない」 no longer holds: `W` and `m` are wider than 0.6 em.

Fix: specify these in D5:
1. The prompt (and the badge and the OK mark) are separate shapes. Each command is one text box at the command column's x, with one paragraph per drawn line, so continuation lines align by construction with no indent.
2. Add `lib/pptx/text.ts` (`runXml` gains `underline`) to D10.
3. Decision 11: say that a configured `font` replaces the mono face too, so the terminal is then not monospaced. Recommend either keeping `DEFAULT_MONO_FONT` for `terminal` regardless of `font`, or accepting this and saying so.
4. Add a PPTX test that no paragraph's text starts with the prompt.

**M4 D1 `fill` (lines 69-70), D6 (lines 140-148): what the copy button puts on the clipboard is under-specified, both for `fill` and for unsafe characters.**

- **`fill`.** "折る前の 1 行" copies the sample value. A learner who copies `acme config set user.name "Taro Yamada"` and presses Enter sets the wrong name. This is the very mistake `fill` exists to prevent.
  - Options:
    - (a) copy the sample as is;
    - (b) copy with the `fill` text removed, leaving the quotes;
    - (c) copy as is, but say 「置き換える所があります: 自分の名前」 after copying, from `hint`.
  - This is an owner choice. It is missing from the list; I would recommend (c).
- **Characters.** D9 limits lengths but not characters.
  - A `cmd` containing `\n`, `\r` or other control characters makes a paste run several commands. How such a line is drawn is undefined too.
  - Bidi controls (U+202A-202E, U+2066-2069) and zero-width characters make the drawn command differ from the copied one. This is "Trojan Source" in a deck that may be machine-written (MCP).
- **Trailing newline.** The ADR does not say the copied text has none. Some terminals execute a pasted trailing newline at once.

Fix:
- Add the `fill` copy behaviour as an owner decision with a recommendation.
- In D1/D9: `cmd`, `out`, `prompt` and `fill` reject C0/C1 control characters (other than none), bidi controls and zero-width characters, with an error that says where and how to fix it.
- In D6: the copied text is exactly the joined fragments, with no trailing newline.
- Test each rule.

**M5 D3 `out` (line 110), D10: the ADR does not say which generic text checks see the terminal's placed text. The natural placed shape makes `text-mid-word-break` fire on behaviour the ADR allows.**

- `midWordBreaksIn` (`lib/text-rules.ts:81-106`) walks every placed object with `lines: string[]` and `text`.
- D3 lets `out` break anywhere when it has no spaces, so placed rows shaped like box runs produce `text-mid-word-break` (warn). Reproduced in Method 2.
  - Under `check --strict` and the `examples` CI step, a warn fails.
- `wrappedRuns` would also bring in:
  - `text-narrow-wrap`;
  - the total text budget (`lib/budget.ts:48-51`, 380 width units: 14 lines × 60 ASCII characters = 420).

Fix: state the placed shape in D2/D10, i.e. which fields it has and that it carries no `wrappedRuns` and no `{text, lines}` pairs. Or list the checks explicitly as "not applied to `terminal`":
- `text-mid-word-break` for `out` and `cmd`;
- `text-narrow-wrap`;
- the total budget.

Test that a long `out` with no spaces gives none of them.

**M6 D2 "文字: 等幅" (line 97), D5 (lines 126-127): programming ligatures change what commands look like.**

- `FONT_STACKS.mono` starts with JetBrains Mono (`lib/tokens.ts:338`), which has contextual ligatures for `--`, `->`, `=>`, `>=`, `!=`, `&&`, `||` and `::`.
- Where it is installed (a common developer setup), both renderers use those ligatures:
  - Outlining: `font-metrics.ts` picks it. `outlineFontFromFiles` shapes with `hb.shape(f.font, buf)` and no feature list (:203-209), so the default `liga`/`calt` apply. The slide outlines then show `--version` with joined dashes.
  - Browsers apply `calt` by default to the SVG `<text>`.
- Widths are unchanged, so no check notices.
- For a part whose purpose is "type exactly what you see", this is a fidelity defect. CI does not see it, because Docker measures Liberation Mono.

Fix: in D2/D5:
- the terminal's text is drawn with `font-variant-ligatures: none` (presentation attribute or inline style, whichever passes the SVG allow-list);
- the outliner shapes mono runs with `-liga,-calt` (add the feature list to `shapeIn`; the measuring path should match);
- add a test that `--` shapes as two glyph ids with a ligature-capable font fixture, or note the limit if no such font can be vendored.

## Minor

**m1 D8 (line 179), test plan (lines 237-238): `comment` is not in `TEXT_KEYS`.**
- 「`comment` と `note` は今のキーで持つ」 means comments are *not* read: `lib/term-rules.ts:8` has `note` but no `comment`.
- So "`comment` の綴りは数える" would fail, and `text-placeholder` and `text-stock-phrase` (which use `locatedTexts`) would skip comments too.
- No band type has a `comment` key today, so adding it is safe.
- Fix: add `'comment'` to `TEXT_KEYS`, or store a comment as `text`, and say which.

**m2 D8 (lines 184-185): ADR 0095 D24 is implemented, not 「未実装」.**
- `text-placeholder` is in `lib/rule-ids.ts:23`, `lib/rules.ts:128`, `lib/spec-selective.ts:152` and `lib/legacy-core.ts:297`. The ADR 0095 status line also says D24 is implemented.
- The conclusion stands (`cmd` is not read), but it now applies on day one.
- Say also that `note`, `title` and (after m1) `comment` are read by it, so `○○` in a comment is reported. That is correct behaviour.

**m3 D10 (lines 211-220): the list of places to change is incomplete.**

Compared with the geo-map band (7ab3baf3) and the routeStrip spec part, it lacks:
- `lib/types/index.ts` (the band union);
- `lib/full-definitions.ts`;
- `lib/rules.ts` (rule docs and scopes);
- `test/fixtures/rule-locations.ts`, `dsl-exports.json` and `public-exports.json`;
- the registry `lib/spec-parts/rN.ts`;
- `lib/schema-files.ts`;
- `package.json` (the selective entry's export);
- `scripts/check-package-bundles.ts`;
- `docs/tree-shaking-checklist.md`;
- the band's `describe` hook (D1 says `hint` goes into the readout);
- the B1/M3 files.

Fix: add them, so the task spec's "files you may touch" is right.

**m4 D4 (line 116), test plan (line 235): `<line>` underlines can fail `coordinate-grid` under `--strict`.**
- The check counts `rect`, `circle`, `ellipse` and `line` coordinates and fails below 70% on the 4px grid (`lint-svg.ts:227-241`). Advisories fail under `--strict` (:383-391).
- An underline's x1/x2 come from measured widths (8.4 px per character) and its y from the baseline. Four off-grid numbers per `fill`, against a handful of frame coordinates, can drop a small terminal under 70%.
- Fix: draw the underline as a `<path>` (not counted), or exempt it with a class as routeStrip and geoMap are (:216).
- Add a test with 3 `fill`s in a 4-line terminal.

**m5 D7 (lines 172-174): the size arithmetic is off.**
- The default figure cap is `MAX_FIGURE_SCALE = 1.25`. 1.5 is only `fit: 'fill'` (`lib/deck-layout.ts:14-19`).
- With "default width = the band's full width" (line 76), k depends on the room, not on the character count. So "about 80/55 characters read at 1.2×" does not follow.
- Under `fit: 'fill'`, the narrower trial widths (ADR 0060, about 12% steps) re-wrap the commands. They can raise the D3 "one word does not fit" error, or change which `terminal-wrapped` findings appear.
- Fix:
  - restate the guidance as "at 940 wide: N characters per line";
  - say whether the terminal's preferred width is the full width or its longest line;
  - say how the D3 error behaves inside the fill search (a failed trial width, not a deck error).

**m6 D6 (lines 144-151): page details that the video precedent handled and this ADR does not mention.**
- The guards on `touchstart`, `dblclick` and `mousedown` (`ui.ts:511`, `:561`, `:563`, `onVideo`): a tap on the button would count toward the double-tap zoom, and a press while zoomed starts a pan.
- `aria-live` on the button itself is announced unreliably. Use a live region: the presenter has `#live`, the viewer needs one.
- `aria-label` with a 300-character command is too long. Prefer 「コマンド ③ をコピー」 or a truncated form.
- Say that the layer is built only with `createElement`, `textContent` and `setAttribute` (no `innerHTML`), and styled through `el.style` (CSSOM is allowed under `style-src 'self'`; a `style` attribute in markup is not).
- Fix: add these to D6 and to the string-level test list.

**m7 D8 (lines 186-189), decision 6: "do not count terminal-only slides" does not say whether they leave the denominator too.**
- Removing them from `body` can *create* findings. For example, 5 tables + 5 terminals gives 50% today, but 5/5 = 100% after removal.
- The ADR also does not say whether a slide with columns `terminal | terminal`, or terminal plus caption, is "terminal-only".
- Fix: define both cases and add tests.

**m8 D2 (lines 95-96), D6 (line 145): two layout gaps.**
- A `note` wrapped to 2 lines next to a 1-line command: does the row grow (a gap inside the terminal), or may the note run into the next row's note?
- The copy button "at the right end of the first line": on a full-width line it covers the last characters, and with a note column it sits on the divider.
- Fix: say that row height = max(command lines, note lines). Either reserve a button-wide gutter at the right of the command column (and say the SVG/PPTX keep it), or place the button outside the frame.

## Nits

**n1 D1/D2/D9 examples disagree.**
- The D2 drawing shows `--browser edge`, which is not in D1's example.
- D9 puts `"title": "acme を入れる"` on the spec (the figure title), not on the part, so its frame title would be 「PowerShell」, unlike D1/D2.
- The D2 drawing starts `# 版を確かめる` at column 0, while commands start after the gutter. Say where comments align.

**n2 D5 (lines 126, 130).**
- Menlo is 0.602 em, slightly wider than Liberation Mono's 0.600 em: about 3 px over 100 characters at 14 px. Say "about the same".
- BIZ UDGothic ships with Windows 10 version 1809 and later.

**n3 D1: the export name `fill` is generic.**
- It sits next to `diagram({fill: true})`, `fit: 'fill'` and tone `{fill}` in the same API and JSON.
- Something like `slot()` / `{"slot": …}` would not be confused. Mention it in decision 3 if kept.

**n4 D3 / decision 2 (cmd).**
- After `^` and a line break, cmd takes the next line's first character literally. A continuation line starting with `"` therefore loses its quoting.
- If PPTX indentation is by position (M3), the copied line has no leading space. Say that for cmd the continuation line starts with a space, or that a break is never placed right before a `"`.

**n5 D1 `n` (lines 72-73): decreasing or repeated numbers are not addressed.**
- For example `n: 2` after ③.
- Say "allowed" or "error".
- D9 also has no limit for the `fill` text or `hint`.

**n6 D6 (line 147): the copy fallback.**
- `document.execCommand('copy')` on the selected textarea still works in insecure contexts and would make the fallback one click.
- `file://` is moot: the static page needs `fetch('slides.json')`, which `file://` does not allow.

**n7 D10 `lib/terminal-wrap.ts` (line 214): call `wrapAtoms`/`wrapStyledAtoms` with `breakLong: false`.**
- The default `true` (`lib/wrap.ts:78`) cuts an overlong atom by character, which is the opposite of D3's error.
- The continuation indent is `wrapStyledAtoms`'s `hang`.
- Decision 3's 「ADR 0003 と同じ書き方」 holds for the DSL (`lib/rich.ts`). JSON spec has no fragment form yet, so `{"fill": …}` is a new JSON shape. Say so.

## On the points asked

- **Shell claims:** correct, apart from M2 (cmd has no `'`) and n4. The reason given for PowerShell `"…"` is right.
- **Clipboard / CSP / Permissions-Policy:** correct (see Method).
- **Owner decisions:**
  - All 11 stand alone and each has a recommendation.
  - Decision 2 rests on the PPTX paste claim that M3 breaks.
  - Decision 8 needs `shell` (M1). Decision 11 needs the `font` override caveat (M3).
  - Two decisions are missing: the `fill` copy behaviour (M4), and `--publish` support for copies if not built (B1).
- **Privacy:** clean.

Verdict: 1 Blocker, 6 Major, 8 Minor, 7 nits. Not ready for owner decisions until B1 and M1-M4 are settled in the text.
