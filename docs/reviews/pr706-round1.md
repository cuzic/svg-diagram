# svg-diagram PR #706 (ADR 0137 U3, the copy buttons of serve and site) — round 1 review

Head 66a817e6 (+ the 31-command test). A fresh reviewer (Opus) exported the branch, ran `tsc`, `test/terminal-copy.test.ts` (7/7, real Chromium)
and the present / site / deck-video / touch tests (31/31), and drove both pages in headless Chromium with its own probes.

Confirmed: the buttons sit within 0.02px of the computed centre at every zoom, pan and frame shape, on the viewer page (`.zbox`) and the
presenter page (`.curwrap`), and stay 24px; none on the next slide or the overview; the layer is rebuilt only when the URL or `copies` change;
the touch / double click / `mousedown` guards are in; no inline handlers, no `innerHTML`; the outline #6f6659 is 5.6:1 on white and about 5:1 on
the terminal's ground; 24 / 44px exactly (`border-box`); the >30 warning goes through `said` (cached slides too); `site` carries `copies`; `serve`
sees a change of `copies`.

Verdict: **no Blocker; 2 Major, 4 Minor, 7 nits.**

## Major

### M1. The fallback box's focus scrolled the slide (`lib/present/ui.ts`)
- `.zbox` hides its overflow, but `ta.focus()` scrolled it: 280px at 1280 wide (32px left after Esc), 184px at 390 wide. The 4-second notice
  (`nowrap`) was cut at the right edge on a phone.
- **Fixed**: `focus({preventScroll: true})` for the box and for the button it gives the focus back to; the frame's scroll is put back to 0 when the
  box opens and closes; the box and the notice are placed beside the button inside the slide (to its left where the right has no room).
  Test: a button at x 0.95 on an `http://` page: the box is inside the slide and the frame's scroll stays 0, 0.

### M2. `loadStatic` refused fewer characters than D1 (`lib/present/ui.ts`)
- 57 characters slipped through, among them U+00A0, U+3000, U+2000–200A, U+202F.
- **Fixed**: the same test as `terminal()`: `/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]|[^\P{Zs} ]/u`. Test: a no-break space and an ideographic space are dropped.

## Minor

### m1. After a click on a button, Space and Enter did not turn the slides
- **Fixed**: a button pressed with the mouse or a finger (`detail > 0`) lets the focus go, so the keys turn the slides as before; from the keyboard
  it keeps the focus and Enter and Space press it. (`:focus-visible` cannot tell the two apart: a key press makes the focus visible.) Test added.

### m2. More than 10 slots dropped the whole button
- **Fixed**: the list of slots is cut at 10, the button kept.

### m3. The test plan's checks not all made (the rebuild condition, the guards by behaviour, the presenter page, exact positions)
- Partly: the positions on the presenter page and the exact centres were checked by the reviewer's probes, not added as tests. The guards are
  tested by Space after a click and Enter with the focus; touch and double click on the button are checked as strings only.

### m4. The ADR's status
- Done on the U1 branch: 実装済み (U1 = #704, U2 = #705, U3 = #706).

## Nits

- The fallback's document `mousedown` listener outlived a rebuilt layer or a second box — **fixed**: one `closeBox`, called when a box opens and
  when the layer is rebuilt.
- `#copylive` set to the same words twice is not read again by some screen readers — **fixed**: emptied first.
- Notices piled up on a quick second copy — **fixed**: the old one is removed.
- `x + w <= 1` and `y + h <= 1` were not checked — **fixed** (test).
- On a touch screen the idle outline stayed grey — **fixed**: the accent colour.
- The `--publish` notice was said at every change — **fixed**: once per run.
- Lengths are counted in UTF-16 units on the page (characters in the DSL) — not changed: a command of supplementary characters near 300 is not a
  case a hands-on deck meets.

converged: no (two Majors, fixed)
