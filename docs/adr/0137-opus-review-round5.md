# ADR 0137 review (Opus, round 5)

Target: docs/adr-terminal @ c2656c90 (`docs/adr/0137-terminal.md`, base `origin/main` 7ab3baf3)

## Method

I read `AGENTS.md`, the ADR at c2656c90 (all 579 lines), `0137-opus-review-round4.md`, and the ADR's round-4 table (:567-579).

Code read:

- Flags:
  - `lib/deck-render-figure.ts:18, :79, :142, :146, :167`
  - `lib/deck-layout.ts:518-605` (`Drawn`, `ruleIds`, `wideSearch`, `fillSearch`)
  - `lib/deck-grow.ts:38`, `lib/deck-fill-width.ts:32-41`
  - `lib/spec-edge-core.ts:18-21` (`planFindings`) and its callers `lib/pptx-edge.ts:41`, `lib/pptx-selective-edge.ts:32`
  - `lib/pptx-deck-edge-core.ts:77, :88, :90, :103, :143`
  - `lib/types/verdicts.ts` (`Finding`, `FindingData`), `lib/source-ref.ts`, `lib/spec-result.ts:60-85`
- Verdicts: `lib/verify-core.ts:98-116`
- SVG lint: `lint-svg.ts:212-243` (`coordinate-grid`, its exclusion regex)
- PPTX: `lib/pptx/text.ts:32-36` (`runXml`)
- Colours: `lib/tokens.ts:22-27`

I ran `ruleIds` (copied verbatim) in node on candidate flag strings (results under M1).

I changed nothing in the repo.

## Round-4 findings

| Finding | Status | Note |
|---|---|---|
| M1 one flag site of six | resolved (wiring) | D7 :307-310 names `fillFlags(verdict)` in `deck-layout.ts`. It lists all five `deck-render-figure.ts` sites, and the line numbers match the code (:18 `sized`, :79, :142, :146, :167). It also names `planFindings`, and D10 :378 adds `spec-edge-core.ts`. The test plan :404-405 covers the slide figure, the column figure and the Worker PPTX deck. One gap is left, in how the new id passes through the Worker path (M1 below). |
| M2 per-command flags | resolved in kind, broken in format | `Drawn.flags` are compared as strings by inclusion everywhere: `fillSearch` :602, `wideSearch` :544, `growFigure` (`deck-grow.ts:38`) and `fillWidthNote` (`deck-fill-width.ts:41`). So a per-line id is a new flag by set difference, as D7 :311-312 says. But the written format `terminal-wrapped@<部品の場所>.lines[<行>]` does not survive `ruleIds`, and the Worker path runs it through `ruleIds` (M1 below). Also :305 still says "いちばん広い幅", which round 4 asked to change to 940 (n1 below). |
| m1 `a:highlight` / `a:uFill` | resolved | D5 :209-211. In `CT_TextCharacterProperties` the order is ln → fill → effect → `highlight` → `uLnTx`/`uLn` → `uFillTx`/`uFill` → `latin`/`ea`. "`a:highlight` は塗りの後、`a:uFill` の前" is correct, and `u="sng"` is an attribute. The D10 :373 row still says only "`runXml` の `underline`" (n2). |
| m2 `<path>` decorations | resolved | D2 :116-117. `coordinate-grid` counts `x y x1 y1 x2 y2 cx cy width height` of `rect`/`circle`/`ellipse`/`line`. "枠と題の帯は 4px の格子に乗せた `<rect>`" has to include the **height**, because the frame's height comes from rows of 19.6px. "乗せた" covers it, and the strict lint test at :412-413 would catch a miss. |
| m3 title-band text colour | resolved | D2 :138-139: the title and the shell name are `text` (11.31:1 on `border`). |
| m4 slide-medium whitelist | resolved | D10 :379 adds the `terminal-` rules to the `verify-core.ts:107-108` list. That filter uses exact equality today, so the implementer adds a prefix test. That is clear enough. |
| n1 test plan cmd line | resolved | :393-396. |
| n2-n6 | not addressed | The round-4 table records only "n(テストの計画の cmd の行など)". n2 (`out` break and leading indent), n3 (comic `slot-svg.ts` in the U1 golden note), n4 (`.mono` emitted only when a def sets `mono`), n5 and n6 (:184 "どのテーマも届く") are unchanged. They are carried below as one nit. |

## New findings

### Major

**M1 D7 :311, D10 :378: the per-command flag id is broken by `ruleIds` on the Worker PPTX path, and "部品の場所" is undefined for `.ts` figures.**

1. On the Worker path, `planFindings` does not build flags. It returns `[rule] message` **strings**. Then `pptx-deck-edge-core.ts:77, :88, :90, :103, :143` turn those strings into flags with `ruleIds(p.findings)`.
   - `ruleIds` keeps the first `\[([a-z0-9-]+)\]` match.
   - Run in node: `ruleIds(['[terminal-wrapped@parts[0].lines[3]] x', '[terminal-wrapped@parts[0].lines[5]] y'])` gives `['0']`.
   - So the id collapses to the part index. Every wrap in `parts[0]` becomes the same flag, and round 4's M2 comes back on the Worker deck only.
   - Even without `parts[…]` in the place, `.lines[3]` gives the flag `'3'`. That loses the rule name and collides between two terminals in one figure.
   - A bare string with no `[a-z0-9-]` in brackets passes through unchanged, because `ruleIds` falls back to `?? f`.
   - The obvious source for "部品の場所" in a spec is `SourceRef.specPath`. That has the form `parts[N]` (`spec-result.ts:69-71`), which is exactly the failing case.
2. D7 says to replace `planFindings` with `fillFlags` ("flags を作る所をすべてこれに替える"). But `planFindings` returns messages, not flags, and its output is also used as `FigurePlan.findings`. A literal swap changes what goes into the plan, so the implementer has to guess.
3. `deck-render-figure.ts` also draws `.ts` figures (`source`). Their `Finding.loc` is a stack `SourceRef` with no `specPath`. So "<部品の場所>" has no value there.
4. `Finding` and `FindingData` have no field for a line index. The ADR does not say where `fillFlags` reads the band and the line from.
   - The message has "③", but `n` can be absent.
   - It has no band index.

Fix (a few sentences in D7):
- Define the id with no square brackets, for example `terminal-wrapped@<帯の番号>:<行の番号>`. Here `<帯の番号>` is the band's index in the diagram and `<行の番号>` is the source `lines` index. Both stay the same at every width.
- Carry both numbers on the finding (for example `data: {band: '<帯の番号>', measured, threshold, line}`, or a new field on `FindingData`).
- Say that `fillFlags` appends these ids after `ruleIds(...)`, and does not pass them through it.
- Say that `planFindings` **appends** the same bare id strings to its return value (as it does for `cause-line-scale-dropped`), so that `ruleIds` in `pptx-deck-edge-core.ts` leaves them as they are. It is not replaced by `fillFlags`.
- Make the second-wrap test at :405 run on all three paths (slide figure, column, Worker PPTX deck), like :404. This catches the collapse.

### Minor

None.

### Nits

- **n1 D7 :305.** It still says "いちばん広い幅で折れないコマンドが折れる幅は選ばない". The baseline is the figure as it is (940), or ADR 0106 D5's `baseline`. :311 already says 940. Change it to "940 で折れないコマンド".
- **n2 D10 :373.** "`runXml` の `underline`" should say `underline`・`a:uFill`・`a:highlight`, to match D5 :209-211.
- **n3 Round-4 n2-n6 are unrecorded.** Either apply them (each is one clause), or say in the round-4 table that they are left for the implementation PR. Today the table implies every nit was handled.
- **n4 Test plan :411.** "置き換え所の下線が `<path>`" could also name the `soft` ground and the note divider (D2 :116), since they are the same design point. The `--strict` lint of the same figure already covers them in effect.

## Whole-document read

- No contradictions between sections, apart from n1.
  - D1, D2 and D4 agree on the slot (`text` on `soft`, `accent` underline as `<path>`).
  - D3 and D5 agree on the continuation mark, the indent (`marL`) and no `breakSpaces`.
  - D6 and decisions 4, 5, 12 and 13 agree.
  - D8 and decision 6 agree (6 + 5 fires, 5 + 5 does not).
  - D9 limits match D1 (300 characters, `prompt` 20).
  - D10 lists every file named in D1-D9.
- Code claims checked this round are correct:
  - the five `deck-render-figure.ts` line numbers;
  - `planFindings` as the precedent for `cause-line-scale-dropped`;
  - the `verify-core.ts` whitelist;
  - `coordinate-grid`'s tag set (it counts `rect`, `circle`, `ellipse` and `line`; `path` is not counted, which is what D2 relies on);
  - `runXml` writing `solidFill` then `latin`/`ea`;
  - `soft` and `accent` in all named themes.

## Owner decisions and examples

- All 13 decisions stand alone in plain words, each with a recommendation and a reason. Several also give an alternative (2, 3, 9, 12).
- Decision 6's example matches D8 and the tests. Decision 2's promise (a multi-line paste from PowerPoint works) matches D5.
- The examples are fictional: `acme`, `AcmeCloud`, `acme.example.com`, `Taro Yamada` / `taro` / `山田 太郎`, `PS C:\work>`, `(.venv) $`, `<LAN の IP>`. There are no real names, paths or tokens in the ADR.

Verdict: 0 Blocker, 1 Major, 0 Minor, 4 nits. M1 needs a few sentences in D7: a bracket-free id built from band and line indices, appended after `ruleIds` and by `planFindings`, and a Worker-path test for the second wrap. After that, the ADR is ready for the owner.
