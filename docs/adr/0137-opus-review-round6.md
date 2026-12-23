# ADR 0137 review (Opus, round 6)

Target: docs/adr-terminal @ 2aab25ee (`docs/adr/0137-terminal.md`, after merging `origin/main` c1230974, which implements ADR 0127 U1/U2 slide lists and ADR 0130 calendar)

## Method

I read `AGENTS.md`, the ADR at 2aab25ee, `0137-opus-review-round5.md`, and the ADR's round-5 table. Round 5's Major was fixed but not re-reviewed, so I checked that fix against the code first.

Code read:

- Flags:
  - `lib/deck-render-figure.ts:18, :79, :142, :146, :167` (unchanged by the merge; the line numbers in D7 still match)
  - `lib/deck-layout.ts` (`ruleIds`, `wideSearch`, `fillSearch`; baseline comparison by inclusion)
  - `lib/spec-edge-core.ts:18-21` (`planFindings`)
  - `lib/pptx-edge.ts:41`, `lib/pptx-selective-edge.ts:32`
  - `lib/pptx-edge-core.ts:7` (`FigurePlan`, a public type of `svg-diagram/pptx/edge`)
  - `lib/pptx-deck-edge-core.ts:77, :88, :90, :103, :143`
- `lib/types/verdicts.ts:10` (`FindingData`), and how `data.band` is filled elsewhere (`verify-edge-bends.ts:36`, `framed-text.ts:45`, `layout-metrics.ts:127`)
- Decks after ADR 0127:
  - `lib/deck-rules.ts` (`specTexts`, `NOT_TEXT`, `deckFindings`, the `forms` digest, `listFindings`, `textWall`)
  - `lib/deck-spec-core.ts:32-34, :77-122` (`DeckColumn.list`, `DeckCell.list`, the schema text for `list`)
  - `lib/present/render-deck.ts:120-170` (videos on the figure and columns; cells arrive as columns with `cell`)
  - `lib/deck-video.ts:35` (`videoOnSlide`), `lib/present/ui.ts:260-284` (`#vids`)
  - `serve-diagram.ts:129`, `site-diagram.ts:247`, `lib/site.ts:153`
- Lint and PPTX: `lint-svg.ts:217` (the exclusion regex), `test/band-type-literals.test.ts` (`deck-rules.ts` max 1), `lib/band-def.ts:190` (`offGrid`), `lib/pptx/*.ts` (`wrap="none"` in `deck.ts:101`, `prims.ts:28`, `shapes.ts:42`), `lib/pptx/text.ts:32-36` (`runXml`)
- Fonts: `lib/tokens.ts:338` (`FONT_STACKS.mono`), `lib/font-metrics.ts:69-93`, `.github/workflows/test.yml:105`, README :2143

I ran these:

1. `ruleIds(['[term-x] a', 'terminal-wrapped@0:3', 'terminal-wrapped@0:5', 'terminal-wrapped@1:3'])` gave `['term-x', 'terminal-wrapped@0:3', 'terminal-wrapped@0:5', 'terminal-wrapped@1:3']`. So a bracket-free id survives `ruleIds`.
2. `deckFindings` with a hypothetical `{type: 'terminal', shell: 'powershell', …}` part on one slide and the title "PowerShell を開く" on another gave `deck-term-variant`: 「PowerShell」 vs 「powershell」. This confirms D8's premise on current main: `specTexts` walks unknown part types.
3. `deckFindings` on 6 slides of `columns: [{figure: terminal}, {list: ['確かめる']}]` gave `deck-same-form` with the form "terminal | text". So a list column is digested as `text`.
4. `fc-match` on this machine: none of the mono stack is installed (everything resolves to DejaVu). Measuring is environment-dependent, as the ADR says. CI's test job checks that `'Liberation Mono'` resolves (`test.yml:105`), and README :2143 says the golden jobs get it the same way. D5's "CI では Liberation Mono" holds.
5. I grepped for `wrap="none"` in `lib/pptx`. It is already used (`deck.ts:101`, `prims.ts:28`, `shapes.ts:42`, `tree.ts:108`), so D5's `bodyPr wrap="none"` has precedent.

The examples are fictional (`acme`, `AcmeCloud`, `acme.example.com`, `Taro Yamada`). I found nothing private.

## Round-5 findings

| Finding | Status | Note |
|---|---|---|
| M1 id collapses in `ruleIds` | partly | The id is bracket-free, and run 1 shows that it survives. But the wiring text contradicts itself, and part of it cannot be built (M1 below). |
| n1 940 | resolved | |
| n2 `runXml` row | resolved | |
| n3 round-4 nits | resolved (recorded as left for the implementation PR) | |
| n4 test plan `<path>` | resolved | |

## New findings

### Major

**M1 D7 (the `fit: 'fill'` paragraph) and D10: the Worker path is described two ways, and one of them cannot be built.**

1. The paragraph first lists `planFindings` among the sites that are "すべてこれに替える" (all replaced with `fillFlags`). Later it says that `planFindings` is not replaced.
2. It then says the id is added "`pptx-deck-edge-core.ts` の flags を作る所で、`ruleIds` の結果に足す", and D10 lists `pptx-deck-edge-core.ts`(flags に id を足す). This part cannot be built as written:
   - `pptx-deck-edge-core.ts` holds only `FigurePlan` (`width`, `height`, `findings: string[]`, `problems`). It has no verdict and no `Finding.data`, so it cannot build `terminal-wrapped@<band>:<line>`.
3. The only consumers of `FigurePlan.findings` are the five `ruleIds(p.findings)` calls in `pptx-deck-edge-core.ts`. Run 1 shows that `ruleIds` passes a bracket-free string through. So the one working design is this:
   - `planFindings` appends the ids to its return value;
   - `pptx-deck-edge-core.ts` stays unchanged.
4. `FigurePlan.findings` is a public type (`svg-diagram/pptx/edge`), documented as "`[rule-id] …`". Its doc comment has to change.

**Fix applied.** I rewrote the paragraph as one list:

- the id and the band order (`walkDefinedBands`, depth-first);
- `FindingData.flag`;
- the figure path (`fillFlags` at the five sites);
- the Worker path (`planFindings` appends `data.flag`; `pptx-deck-edge-core.ts` stays unchanged);
- the `FigurePlan.findings` doc.

I also updated the D10 row and added a test line: `planFindings` returns `terminal-wrapped@0:3`, and it survives `ruleIds`.

### Minor

**m1 D7: `data: {band, line}` does not fit `FindingData`.**
- `FindingData` requires `measured` and `threshold`, and has no `line`.
- Its `band` is filled with the band's **name** everywhere today (`verify-edge-bends.ts:36`, `framed-text.ts:45`, `layout-metrics.ts:127`). Putting an index there would change that field's meaning for this one rule.

Fix applied: add `flag?: string` to `FindingData` (the id the fill search compares). `terminal-wrapped` carries `{band: <name>, measured: <wrapped lines>, threshold: 1, flag}`. `fillFlags` reads `data.flag` with no rule-name branch. Added `lib/types/verdicts.ts` to D10.

**m2 Options, row D, misdescribes ADR 0127 as implemented.**
- The row calls `list` a slide field (`slides[i].terminal`, "like ADR 0127's list").
- On main, `list` is a **column/cell** field next to `figure` and `text` (`DeckColumn.list`, `DeckCell.list`, `deck-spec-core.ts:32-34`).
- ADR 0127 did take on the branch that the row cites as a reason to reject.

Fix applied: I rewrote row D as a column/cell field. The reasons to reject it are now accurate:
- it does not work in `.ts` or document figures;
- MCP `render_deck` draws only figures (the schema text for `list` says so), so a column field would not show in MCP;
- the fill search, the PPTX adapter and the copy rect would all have to be rebuilt in the deck layout.

The decision (E) is unchanged.

**m3 D8 and decision 6 do not say how a `list` column counts for `deck-same-form`.**
- Run 3 shows that `terminal | list` is digested as "terminal | text".
- Six such slides (a procedure next to a "what to check" list, a likely training layout) fire `deck-same-form`.
- The ADR only mentioned text columns.

Fix applied: D8 now says that a list column counts as `text`, and that `terminal | list` is not a terminal slide. It records the run. Decision 6 now names this case and an alternative (also exclude `terminal | text`). **The recommendation is unchanged**, and the reason is stated. I added a test line.

### Nits

- **n1** "帯の順" was ambiguous for nested bands. It is now `walkDefinedBands` order, depth-first (fixed with M1).
- **n2** D8 now says to implement the terminal-slide test and `PART_NOT_TEXT` as string-keyed tables, not `.type === 'terminal'`. `deck-rules.ts` already uses its ratchet budget of 1 (the `comic` skip in `specTexts`, `test/band-type-literals.test.ts`). (Fixed.)
- **n3** The status and base lines still said round 5 and 7ab3baf3. (Fixed.)

## Consistency with main (ADR 0127, ADR 0124)

- **Lists.** A terminal is a figure part, so it sits in `figure`, a column or a cell, like any figure.
  - Cells reach `renderDeck` as columns with `cell` (`render-deck.ts:142`). So D6's copies follow the same two sources as videos (`layout.figure`, `layout.columns[j].figure`). A list column has no figure and gives no copies, which is correct.
  - `chooseColumns` and the list measuring added by ADR 0127 do not touch the figure flags. D7 is unaffected.
- **Video layer (ADR 0124).**
  - `#vids` is rebuilt on a `url + srcs` key and follows `img.style.transform` (`ui.ts:263, :284`).
  - D6 deliberately does not transform `#copies`, so the button size stays fixed under zoom (round 3 m3). The key-based rebuild matches.
  - `pageSlides`, `slidesJson` and `loadStatic` rebuild slide fields by name, so `copies` must be added to each. D6 already lists all three.
  - `serve --publish` refuses decks with videos (`serve-diagram.ts:243`). D6 sends anyway and only notes that the copy buttons are missing, which is the right difference.
- **Lint.** The `coordinate-grid` exclusion regex is still `rect|circle|line` with `route-strip|geo-map` (`lint-svg.ts:217`). Adding `terminal` there, and passing the badge class first, matches D2.
  - `BandDef.offGrid` (`band-def.ts:190`) is a layout-origin flag, not a lint exclusion. It does not replace the class.

## Whole-document read

- D1-D10, the test plan and the 13 decisions agree after the fixes.
- AGENTS.md rules:
  - the status is still 提案;
  - the prose is in Japanese;
  - the owner-decision list is kept, each with a recommendation and a reason;
  - there is no `.type ===` outside `lib/bands/` (n2).
- Implementability: every file named in D7/D10 exists at the stated lines on c1230974.

Verdict: 0 Blocker, 1 Major, 3 Minor, 3 nits. All are fixed in the ADR. No recommendation changed; decision 6 gained a stated alternative. The ADR is ready for the owner.
