# ADR 0124 review (Opus, round 3)

Target: docs/adr-deck-video @ 67963d06

## Method

I read `AGENTS.md`, the ADR at this commit, and the reviews from rounds 1 and 2. I compared the round-3 diff (3ce40fcb..67963d06) with round 2's findings, then checked the new claims against the code:

- `lib/deck-file.ts`: `readDeckFile` (the `resolve` function and the `checked` stand-ins), `finishDeckFile`, `hasSource`
- `lib/deck-spec-core.ts`: the cover and map early returns, the "both figure and columns" check, `areaIssues` (counting `figures++`), `checkFigure`
- `lib/deck-render-figure.ts`: `loadOnce`, `renderDeckFigure`, `drawColumnFigure`, `growColumnFigure` (returns early when there is a `source`), `fillWidthWarning`
- `lib/present/render-deck.ts` and `pptx-deck-diagram.ts`: every figure call passes `read`
- `lib/present/render-thread.ts` and `site-diagram.ts`: how `sources` and `files` end up in the watched files and in `reads`
- `lib/present/ui.ts`: the `keydown`, `touchstart`/`touchend`, `dblclick` and `mousedown` handlers, `draw`, `applyZoom`, `.curwrap` (16:9), `loadStatic`, `PAGE_CSP_META`
- `serve-diagram.ts`: routes and `/s/` access
- `lib/site.ts`: `headersFile`
- `lib/svg-outline.ts` (`liveEmoji`), `lib/deck-layout.ts` `smallTextWarning` (`MIN_FIGURE_TEXT_PX = 14`), `lib/dsl/image.ts`

I ran only one check: `/\p{Extended_Pictographic}/u.test('▶')`, which returns true. I changed nothing.

## Previous round

| Round 2 | Status | Note |
|---|---|---|
| M1 `loadStatic` drops `videos` | Resolved | D4a now says `loadStatic` keeps `videos` and resolves `src`/`poster` against `slides.json`, as it does for `url`. D6 checks this in the page script. |
| m1 "▶ 動画" label warnings | Partly resolved | D6 now promises no emoji or small-text warning, but D3 does not say how. See m1. |
| m2 slide-level figure with columns/areas | Resolved | D1 adds the check to `finishDeckFile` using the existing messages. |
| m3 contested inputs | Resolved | Rule: while the video has focus it gets every key except PageDown, PageUp and Esc. This is checked before the zoom-pan branch. Taps and swipes that start on the video are ignored, and so are dblclick and mousedown. |
| m4 no cache validator on `/m/` | Resolved | `etag: "<name>"` plus `If-None-Match` answered with 304. |
| n1 D7 numbering | Resolved | Now 1–8 in order. |
| n2 hash-then-copy race | Mostly resolved | Size and mtime are compared before and after the copy. The moment of the first stat is not pinned down (n2). |
| n3 poster/title mismatch message | Resolved | |
| n4 size line printed once | Resolved | Printed only when the page's `videos` change. |
| n5 make `loaded` required | Declined, with reason | The default stays for the existing tests. D6's "no call without `read`" test covers the risk. Acceptable: both production callers pass `read`, and `growColumnFigure` never loads when there is a `source`. |
| n6 Range on the deployed host | Resolved | Added to the manual check in D6. |

## Conclusion

There is no Blocker and no Major finding. Round 2's Major (M1) is fixed, and the new text matches the code:
- Every load path gets `read`.
- `sources` feeds both the serve watcher and `site`'s `reads`.
- `.curwrap` is fixed at 16:9, so fractional positions map directly.
- The key and touch rules fit the current handlers.

What is left is one minor finding (the label warnings that D6 promises but D3 does not deliver) and three nits. The ADR is ready for the owner's D7 decisions.

## Findings

### Minor

**m1 D6 promises "no small-text or emoji warning on a video slide (full width and column)", but D3 gives no way to get there.**

Where: D3 (the "▶ 動画" label), D6 (warnings); `render-deck.ts` `smallText`, `smallTextWarning`, `svg-outline.ts` `emojiParts`.

What is wrong:
- **Emoji.** ▶ (U+25B6) is outlined only when the deck's configured `fonts` cover it. Otherwise `liveEmoji` reports it. The ADR's reason, "「▶」は同梱のフォントで輪郭になる" (▶ is outlined by the bundled font), holds for typical CJK fonts but is not guaranteed: decks use the user's `.svg-diagram.json` fonts.
- **Small text.** A slide figure's text must be at least 14 px after scaling (`MIN_FIGURE_TEXT_PX`). D3 sets no label size, and does not say whether `videoDiagram` leaves its width unset (so that it gets laid out at the column's width). If the image is drawn at document width and the column scales it to about 0.5, a label of about 14 px lands near 7 px and is warned about. The D6 test would then fail, or the implementer would have to choose a size the spec does not give.

Fix:
- In D3, draw the triangle as a shape, or make the label "動画" only.
- State the label size (`image()` `textPx`, or a role) and state that `videoDiagram` gives no width, so the deck lays it out at the room it has (ADR 0106 D1). Then the column case passes by construction.

### Nits

**n1** D3 puts only the video into `sources`, which holds one path per key. D5 says the poster is watched "like the `.ts` figures", but it cannot also go into `sources`. Say that the poster goes into `LoadedDeck.files`. That one list feeds both the serve watcher (`render-thread.ts`) and `site`'s `reads`, so the D10 protection covers posters too.

**n2** D5 says "名前を決めた時と写した後" (when the name is decided, and after the copy). Take the first stat before the streaming hash starts, not after it ends. Otherwise an edit made during hashing passes the check. The same applies to serve's (path, size, mtime) hash cache.

**n3** D4a: once the video has focus, ← and → no longer turn slides, and at 100% zoom Esc does nothing. Make Esc also blur the video so keyboard control comes back. Also, Safari usually does not focus a `<video>` on click, so Space there turns the slide. Mention this, or test on Safari in D6's manual check.

---

I did not check `lib/present/publish.ts`, the PPTX notes path, or whether `laidOut.laidOut[0]` is always the image band when labels are present. I did not run anything beyond the one regex check.

## Response (after round 3)

No Blocker or Major, so the review rounds stop here. m1 and n1–n3 are taken into the ADR: `videoDiagram` gives no width (the deck lays it out at its room; the implementation's test shows no warning for a full-width and a column video with the bundled fonts), the poster goes into `LoadedDeck.files`, `site` compares the copy's hash with its name, and Esc blurs the video (Safari's focus noted for the manual check).
