# ADR 0124 review (Opus, round 2)

Target: docs/adr-deck-video @ 3ce40fcb

## Method

I read `AGENTS.md`, the revised ADR and the round-1 review. I then checked the new claims against the code at this commit:

- `lib/deck-file.ts`: `readDeckFile`, the `checked` stand-ins, `finishDeckFile`
- `lib/deck-spec-core.ts`: `deckIssues`, `areaIssues`, `checkFigure`, `SHAPE`
- `lib/schema-files.ts`: `deckFile()`, `FIGURE_PATH`
- `lib/deck-render-figure.ts`: `loadOnce`, `sourceSearchable`, `drawColumnFigure`, `fillWidthWarning`
- `lib/present/render-deck.ts` and `lib/present/render-thread.ts`
- `lib/present/slide-svg.ts`: how a figure is nested
- `lib/present/ui.ts`: CSS, `draw`, `applyZoom`, the key, touch, wheel, dblclick and mousedown handlers, `loadStatic`, the CSP constants
- `serve-diagram.ts`: `redraw`, `deckMessage`, routes, `publish`, `/deck.pptx`
- `site-diagram.ts` and `lib/site.ts`: `files`, `reads`, `headersFile`, `manifestJson`, `slidesJson`, `largest`
- `pptx-deck-diagram.ts`
- `lib/dsl/image.ts`, `lib/image-sniff.ts`, `lib/verify-image.ts`, `lib/emit-common.ts`
- `docs/deck-site-deploy.md`

I ran nothing and changed nothing.

## Previous round

| Round 1 | Status | Note |
|---|---|---|
| B1 the `.ts` path imports the `.mp4` | Resolved | D3 now specifies the `videos` map, `seedVideos` into the shared `read`, and that every call must pass `read`. `loadOnce` checks the map first. Both callers (`render-deck.ts`, `pptx-deck-diagram.ts`) already pass `read`. The absolute paths make `sourceDir` unnecessary. |
| M1 overlay rect has no data path | Partly resolved | The formula, `laidOut[0]`, `RenderedSlide.videos` and the `slides.json` / `deck` message shape are now specified. The geometry holds: the nested `<svg>` keeps the figure's viewBox and `place.w = max(96, w)·k`. The static page's `loadStatic` is still not covered (new M1). |
| M2 page input handlers fight the video | Partly resolved | Space, ←/→, dblclick, swipe, zoomed mousedown, the rebuild condition and audio stop are covered. Taps, ↑/↓, Home/End and the order of the checks are not (m3). |
| M3 serve misses a video-only change | Resolved | D5 compares `videos` (with names), and the table is swapped only after a complete draw. |
| M4 25 MiB per-file host limit | Resolved | Per-file warning; D7.4 asks the owner. |
| M5 site loads videos into memory, headers | Resolved | Uses `copyFileSync`, `manifest.files`, `reads`/D10, `_headers` for `/:slug/m/*`, and counts videos in `largest`. The hash-then-copy race remains (n2). |
| M6 serve hashing, caching and Range | Mostly resolved | Streaming hash cached by (path, size, mtime), `createReadStream`, a stat check at request time, Range/416/HEAD. The ETag was dropped, so `no-cache` re-downloads every time (m4). |
| m1 stand-ins weaken validation | Partly resolved | Cell count and figure+text are added. The same hole for a slide-level figure next to columns or areas is not mentioned (m2). |
| m2 MCP/Worker refusal placement | Resolved | `checkFigure` gives the message. `SHAPE`'s figure is unconstrained, so only one error appears. `--publish` keeps watching. |
| m3 no content check | Resolved | Magic bytes are checked; GIF/WebP posters are refused; `IMAGE_MAX_BYTES` is in D2. |
| m4 `.mov` and deck-folder limit | Resolved | These are now D7.6 and D7.7, with the reason and the ffmpeg hint. |
| m5 aspect without poster | Resolved (by choice) | 16:9 plate plus guidance in the skill. |
| m6 small-text and ▶ glyph warnings | Not addressed | Carried over as m1. |
| n1 key set, cover/map | Resolved | |
| n2 cost of playing on the projected window | Resolved | D7.2. |
| n3 captions out of scope | Resolved | D4a. |
| n4 AGENTS.md duties in U1 | Resolved | |
| n5 realpath at serve time | Partly resolved | The size/mtime check at request time covers the practical case. Acceptable. |

## Conclusion

The blocker is fixed, and the mechanism (seeding `read` with an in-memory `image()` diagram) now matches the code. What remains is one gap that would ship a silently broken `site`, and a handful of minor holes in the page and in validation. Once M1 is fixed and the minors are answered, the ADR is ready for the owner's D7 decisions.

## Findings

### Major

**M1 The static site page never sees `videos`.**

Where: D4, D4a, D6; `lib/present/ui.ts` `loadStatic()`.

What is wrong:
- `loadStatic` rebuilds each slide as `{url, title, text}` and resolves only `url` against `slides.json`'s base. It drops any `videos` field.
- So `site` would write `m/*.mp4` and `slides.json.videos`, but the page would show no overlay.
- D4a speaks only of the `deck` message. The D6 `site` test checks only the files and `slides.json`.

Fix:
- Say in D4a that `loadStatic` keeps `videos` and resolves `src` and `poster` with `new URL(…, base)`, as it does for `url`.
- Add that to the page-script string checks in D6.

### Minor

**m1 (round-1 m6, still open) The "▶ 動画" label raises warnings on every video slide.**

Where: D3; `lib/emit-common.ts` / `lib/emoji-edge.ts` (U+25B6 matches `\p{Extended_Pictographic}`), `slide-svg.ts` `liveEmoji`, `smallTextWarning`.

What is wrong:
- Every video slide gets "emoji ▶ are left to the viewer's emoji font".
- The glyph may draw as a colour emoji.
- In a column (k ≈ 0.5), the 14 px plate triggers the small-text warning.

Fix:
- Use a text-only label ("動画"), or draw the triangle as a shape.
- Give the label a role or size that stays legible at the column scale.
- Add "no warnings on a plain video slide (full width and column)" to D6.

**m2 The `finishDeckFile` additions miss the slide-level case.**

Where: D1; `deck-file.ts` `checked`, `deck-spec-core.ts` `deckIssues` / `areaIssues`.

What is wrong:
- A slide-level figure that was taken out (video or `.ts`) is absent from `checked`.
- So "has both figure and columns" and "has both areas and figure" are never reported.
- `renderDeck` then draws `sources.get(figureKey(i))` as well as the columns.

Fix: in `finishDeckFile`, report `sources.has(figureKey(i))` together with `columns` or `areas`, using the existing messages. Add the case to D6.

**m3 D4a's list of contested inputs is incomplete.**

Where: D4a; `ui.ts` `touchend`, `keydown`.

What is wrong:
- A tap on the video still runs the double-tap zoom (`tapAt`) and `showNav`. Pressing play twice quickly zooms the slide.
- With the video focused, ↑/↓ still call `step(±1)` and Home/End still jump through the deck.
- The zoomed-arrow pan branch comes before any new check.

Fix:
- State the rule as: a key event whose target is inside `#vids` is left to the video, except PageUp/PageDown and Escape. Check this before the zoom branch.
- Ignore touches that start inside `#vids` for taps as well as swipes.

**m4 serve's `/m/` has no cache validator.**

Where: D5 (`cache-control: no-cache`, no ETag/Last-Modified).

What is wrong: the overlay is rebuilt on every slide change, so each visit re-downloads the video, from every LAN viewer.

Fix: send `etag: "<name>"` and answer `If-None-Match` with 304. Alternatively use `private, max-age=…`: a name is a content hash, and D5 already returns 404 for a name whose file changed.

### Nits

**n1** D7 is numbered 1, 2, 3, 4, 6, 7, 8, 5. Renumber it.

**n2** `site` hashes the file and later copies it. If the file is edited in between, the immutable name holds the wrong bytes. Hash while copying, or `stat` before and after and fail on a difference.

**n3** D1's "same video, different poster/title" error exists only because `read` is keyed by path. Because `title` defaults to the file name, writing the title in one place and leaving it out in another is also an error. Name that in the message, e.g. "write the same poster and title in both places".

**n4** D5's per-file "動画・ポスター: … (n MB)" line: say that serve prints it once per file, as its warnings are, not on every redraw.

**n5** Make `drawColumnFigure`'s `loaded` parameter required (drop `= new Map()`). Then the "always pass `read`" rule is enforced by the type checker, not only by a test.

**n6** Safari needs 206 responses. Add to D6's manual check that playback and seeking work on the documented host (Workers static assets) as well as on the local serve.

---

I did not check the PPTX notes path, `lib/present/publish.ts`, or whether Cloudflare's static assets answer Range requests. The overlay geometry was read from the code, not run.
