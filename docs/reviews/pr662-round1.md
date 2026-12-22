# PR 662 review (Opus, round 1)

Target: feat/deck-video @ 46342696

## Method

- Read `AGENTS.md`, ADR 0124 at the PR's merge base (3ce40fcb) and at the base branch's tip (38448ae7, rounds 2 and 3), and the round-3 review.
- Read the diff `docs/adr-deck-video...feat/deck-video` and the code around it: `deck-file`, `deck-render-figure` (every `renderDeckFigure`, `drawColumnFigure`, `growColumnFigure` and `fillWidthWarning` caller), `render-deck`, `render-thread`, `serve-diagram`, `site-diagram`, `pptx-deck-diagram`, `ui.ts` and `deck-spec-core`.
- HEAD was exported with `git archive` to a scratch folder, so the tests ran on the commit. Typecheck and lint pass; `test/deck-video.test.ts` with the purity, schema, site, present, serve, deck, pptx-deck and worker tests: 344 pass; `test/side-effects.test.ts` and the pure-function ratchet: 2 fail.
- Probes: cover slide, the same video twice on one slide, cells, a `fill` slide, three video columns (each `videos` rect matches the nested `<image>`, no warnings); `serve` on `examples/video-deck.json` with curl against `/m/` (200, 206, 416, 304, 404, HEAD); a Node script copying the `createReadStream(...).pipe(res)` pattern with aborted clients.

## Conclusion

The design follows the final ADR. Path checks, symlinks, the slide SVG allowlist (no `<video>` in any slide SVG), the CSP, the `read` seeding and the `videos` rects hold up. Output for existing figures and PPTX does not change: every new branch needs a `video` key or a non-empty `videos`. It cannot merge as it stands: CI red (B1), fd leak on aborted media requests (M1), missing serve tests (M2), ADR still 提案 (M3).

## Findings

**B1: `pnpm test` fails at HEAD.** `test/fixtures/side-effects.json` counts for `site-diagram.ts` and `pptx-deck-diagram.ts` are stale; the untested-pure-function ratchet flags `deck-video:isVideoFigure`, `videoDiagram`, `videoOnSlide`. Fix: commit the inventory update and direct tests.

**M1: `serve-diagram.ts` leaks a read stream for every aborted media request.** `createReadStream(...).pipe(res)` does not destroy the source when `res` closes early; browsers cancel range requests on every seek. Fix: `stream.pipeline(rs, res, () => {})`.

**M2: no `serve` test for `/m/`, which ADR D6 asks for** (200, 206, 404, HEAD, 304, stat-mismatch 404, the `deck` message carrying `videos` after a video is replaced). Fix: spawn `serve-diagram.ts` on a test deck and check these.

**M3: ADR status is not updated; it is still 提案.** The D7 decisions are implemented as the recommendations without a recorded decision; the branch sits on 3ce40fcb, not the base tip. Fix: get the D7 decisions; merge `docs/adr-deck-video`; list D7 under Open questions until the owner answers.

**m1: `lib/deck-video.ts` `byteRange` returns 416 for a malformed Range** (`bytes=20-10`, `bytes=-`); RFC 9110 and ADR D5 treat it as no Range (200). Fix: return `null` for those; keep `'bad'` for a start at or past `size` and `-0`.

**m2: placement is tested only for a whole-slide figure and a column**, not cells or `fill`. Fix: add a cells slide.

**m3: `examples/video-deck.json` is not loaded by any test.** Fix: load and render it with no errors or warnings.

**n1: `lib/deck-file.ts` says "on an earlier slide"** even when the clash is on the same slide. Fix: "elsewhere in the deck".

**n2: `rel.startsWith('..')` rejects a file such as `..clip.mp4` inside the deck folder.** Fix: `rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)`.

**n3: `site`'s summary counts `files.size` only**, not the copied media. Fix: `files.size + copies.size`.

**n4: `serve` hashes changed videos on the main thread.** Acceptable for U1.

Not checked: playback in a real browser (Safari 206, touch, focus and keys); golden-docker and pptx-golden.

## Response

| Finding | Fix |
|---|---|
| B1 | e7468c2a `test(deck)`: direct tests for the three functions, side-effects counts updated (pushed before this review was saved) |
| M1 | `stream.pipeline` in `sendMedia` |
| M2 | `test/deck-video-serve.test.ts`: 200, 206 with `content-range`, 416, 304 by ETag, 404 for an unknown name, and a replaced video gets a new name in the next `deck` message while the old one answers 404. Mutation: the 304 branch removed → fails |
| M3 | The branch merges `docs/adr-deck-video` (round 3 text). The ADR stays 提案 on purpose: D7 is for the owner, listed under Open questions; this PR stays a draft and is not merged |
| m1 | `byteRange` returns `null` for backwards and empty ranges; test updated |
| m2 | a cells slide added to the test deck (its `videos` rect checked against the SVG) |
| m3 | `examples/video-deck.json` loaded and drawn with no error or warning |
| n1–n3 | as proposed |
| n4 | left for now (recordings for slides are small; ADR D5 warns past 25 MiB) |
