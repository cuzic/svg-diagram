# ADR 0127 review (Opus, round 4)

Target: docs/adr-slide-bullets @ 1f31d041 (`docs/adr/0127-slide-lists.md`, base `origin/main` b8980c67)

## Method

I read `AGENTS.md`, rounds 1-3, and the three "レビューで直したこと" tables (lines 392-433). I checked the round-3 fixes against the code at this commit:

- Unit box placement:
  - `lib/deck-layout.ts:26` (`LINE = 1.3`), `:125-126` (`textBlock`: `pitch = round(size · LINE)`)
  - `lib/present/slide-svg.ts:28-46` (`textSvg`: baseline `top + pitch · a/(a+d)`)
  - `lib/pptx/deck.ts:88-104` (`textShape`: exact `spcPts`, no inset change)
  - `lib/pptx/shapes.ts:30-33`, `lib/pptx/table.ts:33-34` (the 0.8 model)
  - `lib/slides/write.ts:50-63` (`textPs`), `:114-126` (the one-`<p>` box branch); `lib/slides/read.ts:84`
  - `lib/font-metrics.ts:161-168` (`textBox` rounds ascent and descent)
- `wrap: 'none'`: `lib/pptx/deck.ts:93-101`, `lib/pptx/xml.ts:9-13` (`WRAP_SLACK_PX`, the 4pt rule), `lib/deck-layout.ts:59` (`TextBlock.wrap`)
- Stat text rule: D6 line 238
- Parity test: `test/slides-export.test.ts` (it already imports `readSlide`, `planMarked`, `writeSection`, `textBox`)
- Others: `lib/deck-prepare.ts:13-16`, `lib/deck-layout.ts:33-40` (`STYLE`), `:166-176` (callouts), `lib/deck-rules.ts:18`, `:163`, `lib/slides/read.ts:58-62` (`a:ln` is read)

Then I read the whole ADR once more for statements that no longer agree after four rounds.

I checked the unit offset by hand with Noto Sans JP's metrics (ascender 1.16 em, descender 0.288 em; `textBox` rounds 40px to 46/12 and 19px to 22/5):

| Drawer | Number's baseline (pitch 52) | Unit's baseline (`y + 21.6`, pitch 25) | Unit − number |
|---|---|---|---|
| SVG (`a/(a+d)`) | y + 41.24 | y + 21.6 + 20.37 = y + 41.97 | +0.7px |
| Claude's slides (CSS half-leading) | y + 43.44 | y + 21.6 + 20.78 = y + 42.38 | −1.1px |
| PowerPoint (0.8 model) | y + 41.6 | y + 21.6 + 20.0 = y + 41.6 | 0 |

Both pitches are now about 1.3 × size (52/40 = 1.30, 25/19 = 1.32). That is where the 0.8 model was measured. I ran no repository code. I changed nothing except this file.

**Privacy check.** D9's people and careers are still marked 架空. Nothing new.

## Conclusion

**No Blocker. No Major. 2 Minor, 9 nit.**

The round-3 fixes are correct:
- **M1 (unit box).** D4.4 (lines 197-203), decision 6 (line 384), the mutation (line 347) and the test (line 343) agree. The arithmetic above matches the ADR's "1px 前後".
  - Claude's slides write every text with `white-space:nowrap` and `line-height: <pitch>px` (`write.ts:60`, `:125`). So the half-leading model applies, and wrapping does not.
- **m1 (`wrap: 'none'`).** `textShape` drops the slack and writes `wrap="none"` for `b.wrap === 'none'` (`pptx/deck.ts:94-101`). The field already exists. Correct for the case it names, but see m1 and m2 below.
- **m2 (stat text).** "Contains a digit" (line 238) passes `+15%`, `¥3億`, `約 200` and refuses `多数`, `十分`, `一流`. Correct.
- **m3 (parity test).** `test/slides-export.test.ts` already has the `.pptx` → `readSlide` → `writeSection` path, so the test is cheap to write. Correct. How to read a "baseline" off each drawer is not said (n7).
- **n1-n5.** Applied (lines 145, 204, 223, 248).

What remains is the same PowerPoint wrapping risk in boxes the round-3 fix did not name (m1), and wording that four rounds have left out of step (m2, nits).

## Findings

### Minor

**m1 D3 (lines 137, 148): the "hugging box wraps in PowerPoint" problem is fixed for the emphasis band only. The chips, the flow boxes, the stat and the unit hug their text too. Give every one-word box `wrap: 'none'`.**

- D3 line 148 says the stat, unit, `when`, chip and flow-box words never wrap. The layout keeps that promise. PowerPoint does not.
- A `square` text box in PowerPoint is `b.width + WRAP_SLACK_PX` (10px) wide (`pptx/deck.ts:96-98`). PowerPoint wraps a line that comes within about 4pt (5.3px) of the box's width (`pptx/xml.ts:9-10`).
- So a box whose width is exactly its word's measured width wraps when the viewer's font is wider by more than about 4.7px. At 3% wider, that is any word over about 157px:
  - a chip of 10 or more characters at 16px (the schema allows 24, D2 line 109);
  - a flow box of 10 or more characters (the schema allows 20);
  - a stat of 4 or more digits at 40px bold (e.g. `1,200`; the schema allows 10).
- The second line spills out of the chip's or the flow box's frame, or under the stat's description. This is round 3's m1 again, in boxes that round 3 did not list.
- Fix: in D3 or D4.5, say "数字・単位・`when`・番号・チップの文字・流れの箱の文字・`→` の箱は、折り返さない 1 語なので `wrap: 'none'` にする". Add one row to the test plan: "PowerPoint の 1 語の箱は `wrap="none"`". The SVG and Claude's slides already never wrap, so nothing else changes.

**m2 D3 line 137: "1 行に収まる帯の文字の箱は `wrap: 'none'`" misses a band with both `head` and `text`.**

- An emphasis row may have a `head` and a `text` (D2 line 105). Both are 19px bold (D3 line 137), and the `text` goes under the `head` as in a row (line 134).
- A band like that is two lines tall and hugs the wider of the two. Read literally, "1 行に収まる帯" is false for it, so the implementer keeps `square`. The wider line then wraps in PowerPoint, which is exactly the failure round 3 described.
- The condition that matters is "the band hugs its text", not "the band is one line".
- Fix: "帯を文字の幅に合わせたとき(どの行も折り返さないとき)は、帯の中の文字の箱をすべて `wrap: 'none'` にする。段の幅で折り返した帯は `square` のまま". Add a `head` + `text` band to the test plan.

### nit

- **n1** D8 line 272 says "`withLists` を `withRefs` の後に". This is stale from round 1. D4.1 line 163 puts it last in the `drawn` chain (after `withTrails`, before `withPageNumbers`, round 2 n3). D8 is the implementer's checklist. Fix: copy D4.1's wording into D8.
- **n2** D6 line 239: `deck-list-stat-many` fires at 5. That matches decision 4's "数字 4 つ" (line 377) and D3's four tiles to a row (line 139). But its message says "いちばん効く 3 つにする". Fix: "4 つまでにする", or lower the threshold.
- **n3** D4.3 line 187 and the test plan (line 342) run the "throw on an unregistered string" test on all three D9 examples. Examples 1 and 3 use stat, `when`, flow and chips, which are U2. Fix: say that U1 runs it on example 2, and U2 adds examples 1 and 3.
- **n4** Line 41 says the implementation PR checks how MCP `render_deck` makes its image. Lines 209 and 334 say the check is a prerequisite of U2 and its result goes into this ADR. Fix: make line 41 point at D4 and U2.
- **n5** The "レビューで直したこと" tables keep rows that later rounds replaced:
  - round 1 n4 (line 409), "漢数字を数字に数える";
  - round 2 M1 (line 415), "同じ `pitch`";
  - round 2 n2 (line 423), "数字で始まる".

  A reader who checks the log against D4/D6 finds three contradictions. Fix: add "(3 巡目の M1・m2 で置き換え)" to those rows.
- **n6** D4.4 line 200 cites `lib/slides/write.ts:60` (`textPs`). A deck's unfilled text shape has one size and one pitch, so it goes through the one-`<p>` branch at `:114-126`. The CSS model is the same, so the conclusion stands. Fix: cite `:125`.
- **n7** Test plan line 343, "基準線の差が 3 つの描き手とも 2px 以内":
  - PowerPoint has no renderer in the tests. Its "baseline" is the 0.8 model, which is 0 by construction.
  - Claude's slides give only `top` and `line-height`, and the writer scales by `S` (`write.ts:60`).

  Fix: say the test checks the SVG (the `<text y>`) and Claude's slides, the latter computed as `top + (L − (A+D))/2 + A` from `textBox`, in 1280-px slide units. Round 3 m2 also asked for the stat-text boundary examples (`+15%`, `¥3億`, `約 200`, `多数`, `十分`) in the test plan. Line 346 says only "境目の値の前後", so list them.
- **n8** D3 lines 135 and 140 leave two leading marks unsaid:
  - Does a head-only row get `・` (or its number when `numbered`)?
  - Does a `when` item's right side get `・`? "行と同じ形" suggests it does, but D1 line 89 skips its number.

  Fix: "見出しだけの行にも `・`(番号)を付ける。時の右には付けない" (or the reverse).
- **n9** With `wrap: 'none'`, a hugging band's text overflows to the right when the viewer's font is wider, by about 3% of its width. The 16px right padding covers lines up to about 530px. A one-line emphasis in a full-width cell (up to about 1130px) can poke about 18px past the band. Fix: accept it, and say so in D3 next to the `wrap: 'none'` sentence.
- **n10** D6 line 247 changes only the `DECK_RULE_DOCS` text of `text-two-sentences`. The finding's own message (`lib/deck-rules.ts:163`) says "説明はノートか別の箱へ", which reads oddly for a list item. Fix: give a `list` finding its own message ("説明はノートか次の項目へ").

## Round-3 fixes: verdict

| Round 3 | Verdict |
|---|---|
| M1 | Correct. Own pitch (25) with `y + 0.8 · (52 − 25)`: +0.7 / −1.1 / 0px in SVG / Claude's slides / PowerPoint, both pitches in the measured 1.3 × size regime |
| m1 | Correct for a one-line band. Misses a `head` + `text` band (m2) and the other one-word boxes (m1) |
| m2 | Correct. Boundary examples not yet in the test plan (n7) |
| m3 | Correct. Name how each drawer's baseline is read (n7) |
| n1-n5 | Applied |

## Owner decisions: comments

- 1-8: no change. Agree. Decision 8 keeps the filled band as the user asked. Decision 6 now matches D4.4.
