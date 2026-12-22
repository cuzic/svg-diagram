# ADR 0124 review (Opus, round 1)

Target: docs/adr-deck-video @ 3c74ce5e

## Method

I read `AGENTS.md` and the ADR, then checked each claim against the code at this commit. Files read: `lib/deck-file.ts` (`readDeckFile`, the `checked` stand-ins, `finishDeckFile`), `lib/deck-spec-core.ts` (`checkFigure`, cell counting), `lib/schema-files.ts`, `lib/deck-render-figure.ts`, `lib/load-source.ts`, `lib/present/{render-deck,render-thread,slide-svg,svg-allow,ui,guard}.ts`, `serve-diagram.ts`, `site-diagram.ts`, `lib/site.ts`, `lib/dsl/image.ts`, `lib/types/image.ts`, `lib/image-file.ts`, `lib/image-sniff.ts`, `lib/emoji-edge.ts`, `worker/src/index.ts` and `docs/deck-site-deploy.md`. I ran nothing and changed nothing.

## Conclusion

Keeping the video out of the slide SVG and laying a `<video>` over the page is the right call. The poster-as-`image()` fallback is also sound: PNG, PDF and PPTX get it for free, and the SVG allowlist is untouched. The ADR is not ready to approve, for four reasons:

- **The core mechanism doesn't work as written.** The ADR says videos go "through the same path as `.ts` figures". That path imports a module from a file path.
- **The serve page and server are underspecified.** Moving the overlay rect from the layout to the page, the page's keyboard and touch handlers, and the redraw "changed" check all need to be spelled out.
- **It ignores the documented hosting limit.** The deploy guide's host allows at most 25 MiB per file.
- **Owner decisions are missing.** Several product choices are fixed in the text that the owner should decide.

## Findings

### B1 Blocker: "the same path as `.ts` figures (`renderDeckFigure`'s source)" does not hold as written

**Where:** D1, D3; `lib/deck-file.ts` (`sources: Map<string, string>`), `lib/deck-render-figure.ts` (`loadOnce`, `sourceSearchable`), `lib/load-source.ts`.

**What is wrong:**
- `sources` holds only an absolute path. Every `source` goes to `loadOnce`, which calls `loadDiagram` and so `import(pathToFileURL(abs))`. A `.mp4` in `sources` would be imported as a JavaScript module.
- `sources` has no room for `poster` or `title`. The ADR does not say where the in-memory `diagram(image(...))` is built.
- That diagram also needs `applyConfig` and a `sourceDir` (the deck's folder), or `resolveImages` cannot find the poster.
- Codex would have to decide all of this while implementing, which `AGENTS.md` forbids.

**Fix:** state the mechanism in D1/D3:
- Keep `sources` (still path → path, so `render-thread` watches the video file and `site` puts it in `reads`).
- Add `videos: Map<figureKey, {video, poster?, title?}>` to `LoadedDeck`.
- In `renderDeck` and `pptx-deck-diagram.ts`, before drawing, seed the shared `read` map: `read.set(videoAbs, Promise.resolve(applyConfig(videoDiagram(v, deckDir), cfg)))`. `loadOnce` checks `loaded.get(src)` first, so `renderDeckFigure`, `drawColumnFigure`, `fillWidthWarning` and `sourceSearchable` then work unchanged.
- Say that every call must pass `loaded: read`. `drawColumnFigure`'s default `new Map()` would otherwise import the `.mp4`.
- Add a test that fails if any path imports a video.

### Major

**M1 The overlay rect has no data path from layout to page.**

Where: D4, D6; `lib/present/render-deck.ts` (`RenderedSlide`, `CachedSlide`), `render-thread.ts` (`RenderReply`), `serve-diagram.ts` (`deckMessage`), `lib/site.ts` (`slidesJson`).

What is wrong:
- `RenderedSlide` carries only `svg`/`hash`/`text`/`title`/`notes`. The layout's `FigurePlace` and the laid-out `LaidOutImage` rect are thrown away inside `renderDeck`.
- The ADR gives the output format `{x, y, w, h}` but not how to compute it.
- The image band has `outer` (picture plus notes) besides its own rect. The nested `<svg>` keeps the figure's `viewBox="0 0 width canvasHeight"`. Its `place.w` is `max(96, width) * k`.

Fix: specify the following.
- Add `videos?: {key, src, poster?, title, x, y, w, h}[]` to `RenderedSlide`, computed in `renderDeck` after `planDeckLayout`:
  - `x = (place.x + img.x * place.w / max(96, lo.width)) / 1280`
  - same pattern for y and h with `canvasHeight`
  - use the `LaidOutImage` rect (the picture), not `outer`.
- Carry `videos` and the hash → path table in `RenderReply`.
- Put `videos` in `deckMessage` and `slidesJson`, and map it in `loadStatic`, resolving `src`/`poster` against `slides.json`'s base as it does for `url`.
- The test in D6 ("matches the image rect") should check a column slide and a `fill` slide, not only a full-width one.

**M2 The page's input handlers fight the video's controls.**

Where: D4; `lib/present/ui.ts`, which has document `keydown`, plus `touchend`, `dblclick`, `mousedown` and `wheel` on `#stage`.

What is wrong:
- `keydown` skips only INPUT and TEXTAREA. Space or the arrow keys on a focused `<video>` turn the slide (`step(1)` plus `preventDefault`).
- On a phone, dragging the seek bar more than 50 px is a swipe and turns the slide.
- `dblclick` on the video zooms the page.
- When zoomed, `mousedown` calls `preventDefault`, so the controls cannot be clicked.
- `draw()` runs on every `state` message, including a link toggle. Rebuilding the `<video>` there resets playback.
- Nothing stops the audio when the slide changes.

Fix: add to D4:
- Ignore events whose target is inside the overlay (`e.target.closest('video')`) in `keydown`, the touch handlers, `dblclick`, `mousedown` and `wheel`.
- Rebuild the overlay only when the slide index or `src` changes. Pause and remove it on slide change.
- Order the layers: overlay above the `img`, below `#spot`/`#laser`.
- For zoom: wrap the `img` and the overlay layer in one element with `transform-origin: 0 0` and transform that wrapper in `applyZoom`. Spot and laser read `img.getBoundingClientRect()`, which still works.
- Add these behaviours to the string checks in D6.

**M3 serve does not resend the deck when only a video changes.**

Where: D5 ("redraw on save"); `serve-diagram.ts` `redraw()`.

What is wrong:
- `changed` compares only `s.hash`, the slide SVG.
- Replace the `.mp4` but not the poster: the SVG hash is the same, so no `deckMessage` is sent. Pages keep `/m/<oldhash>.mp4`, which the rebuilt table answers with 404.
- The ADR also does not say that the media table must be swapped only together with `slides` when a draw completes. On a failed draw the old table must stay.

Fix:
- Include the `videos` entries (src and poster hashes) in the `changed` (or `notesChanged`-like) comparison, so a change to them alone sends `deckMessage`.
- Swap `byHash` and the media table in the same `complete` branch.

**M4 The documented host's 25 MiB per-file limit is ignored.**

Where: D5, D7.4; `docs/deck-site-deploy.md:49` says "1 ファイル 25 MiB".

What is wrong: the ADR warns only when the total passes 100 MB. A one-minute screen recording often exceeds 25 MiB, so a site would build cleanly and then fail to deploy.

Fix:
- Warn per file above 25 MiB, naming that host.
- Keep the total warning or drop it.
- Update the deploy doc.
- Make the threshold an owner decision (D7.4) instead of "no limit".

**M5 `site` would load every video into memory, and the headers are not specified.**

Where: D4/D5 `site`; `site-diagram.ts` (`files: Map<string, string | Buffer>`, `writeFileSync`, `largest` via `Buffer.byteLength`), `lib/site.ts` `headersFile()`.

Fix:
- Keep media as `{from: path}` entries and copy them with `fs.copyFileSync`.
- Hash the copy, or hash while streaming, so the name matches the bytes written.
- Count their size with `stat`.
- Add `/:slug/m/*` to `_headers` (`Cache-Control: public, max-age=31536000, immutable`; nosniff is already on `/*`).
- Say that video and poster paths are added to `reads`, so the D10 check ("nothing read may be inside DIR") protects them. B1's `sources` route does this. Name it explicitly anyway, because losing the source video when DIR is replaced is data loss.

**M6 serve's hashing and caching of media are unspecified and fragile.**

Where: D5.

What is wrong:
- Hashing every video with SHA-256 on every redraw (each save of any figure) is slow for hundreds of MB, and `readFileSync` holds the whole file in memory.
- Serving later from the path while sending `immutable` headers, as for `/s/`, lets bytes edited after the hash be cached forever under the old name.
- `send()` buffers the whole body.

Fix:
- Cache the hash by `(realpath, size, mtimeMs, ino)` and compute it by streaming.
- Serve with `fs.createReadStream`.
- At request time, check that the file's `size`/`mtimeMs` still match the snapshot; otherwise answer 404 and `schedule()`.
- Use `cache-control: no-cache` plus an ETag on the local serve (as for `ASSET_JS`); keep `immutable` only for `site`.
- Spell out Range handling:
  - `bytes=a-`, `bytes=a-b` and `bytes=-n` → 206 with `Content-Range`;
  - unsatisfiable → 416 with `Content-Range: bytes */size`;
  - several ranges → 200 with the whole file;
  - `Accept-Ranges: bytes` on 200;
  - HEAD supported.

### Minor

**m1 The stand-ins in `checked` weaken the validation the ADR relies on.**

Where: D1 ("the limit stays `MAX_FIGURE_CELLS`"); `deck-file.ts` `checked`, `deck-spec-core.ts:254`.

What is wrong:
- A cell whose figure was taken out gets `{text: '-'}` without its figure, so `figures++` never counts it. Eight video cells pass the `MAX_FIGURE_CELLS = 4` check.
- The stand-in also overwrites an author's `text`, so "figure and text together" on a column or cell is never reported.
- Both gaps already exist for `.ts` figures.

Fix: count source/video cells in `finishDeckFile` (as `autoRowIssues` does), and report `text` written next to a path or video figure. Or drop the claim from D1.

**m2 The MCP and Worker refusal is not placed in the code.**

Where: D4.

What is wrong:
- MCP `render_deck` calls `validateDeck` on the raw JSON. A `{video}` object reaches `checkFigure` as a spec and gets a spec-catalog error, not the promised message.
- For `serve --publish`, the ADR doesn't say whether the local serve keeps running.

Fix:
- In `checkFigure`, when the object has `video`, emit the fixed message ("動画のあるデッキは serve(手元)か site で見せる").
- Add `video` to `FIGURE_PATH`'s sibling branch only in `deckFile()`, never in `deckSchema`.
- For `--publish`, specify: refuse at `publish()`, keep the local serve, print once.
- Consider publishing the poster-only slides with a warning instead of stopping. This could be an owner decision.

**m3 Not inspecting the content at all is too lax.**

Where: D2 ("the content (codec) is not checked").

What is wrong:
- A `.mp4` that is really WebM gets the wrong `content-type` under nosniff.
- `sniffImage` also accepts GIF and WebP, so D2.5 must reject them explicitly.
- The poster's 8 MB `IMAGE_MAX_BYTES` limit belongs in D2 so its error is placed under `slides[i].figure.poster`.

Fix: check the container's magic bytes (`ftyp` at byte 4 for mp4, `1A45DFA3` for webm; a few bytes, no codec parsing). Add the size limit to D2.

**m4 `.mov` and the deck-folder limit will hurt common use.**

Where: D2.1–3.

What is wrong:
- macOS screen recording (Cmd+Shift+5) saves `.mov`. Converting it needs ffmpeg, which the ADR deliberately avoids.
- "Inside the deck's folder" rules out a shared `../media/`, while `image()` in `.ts` figures may read any path.

Fix: make both owner decisions. The error for `.mov` should say how to convert. A stricter containment rule for files served over HTTP is defensible; say that this is the reason.

**m5 The aspect ratio is unknown without a poster.**

Where: D3.

What is wrong: the 16:9 grey placeholder letterboxes a 9:16 phone recording into a sliver.

Fix: an optional `aspect` field, or a warning that suggests a poster, or read the width and height from mp4 `tkhd` / webm `PixelWidth` (small code). Pick one.

**m6 Small-text and glyph warnings will fire on video slides.**

Where: D3.

What is wrong:
- The "▶ 動画" plate is 14 px at layout scale. In a column (k ≈ 0.5), `smallTextWarning` fires for every video.
- U+25B6 falls back to a live emoji, with a warning, when the outline font lacks it.
- A long file name on the placeholder plate can run past the picture.

Fix:
- Use `role: 'banner'` and draw the triangle as a shape, or confirm the bundled fonts cover U+25B6.
- Shorten the shown file name to its basename with a length cap.

### Nits

**n1** D1 says that mixing in spec keys is an error, but `title` is both a spec key and a video key. Define the shape as: has `video` → allowed keys exactly `{video, poster, title}`. A video on a `cover` or `map` slide (left as written by `readDeckFile`) should get the cover/map message, not a spec error.

**n2** D7.2 says to play the video on the projected screen. In the usual laptop-plus-projector setup that means clicking in the other window. Add this cost to the owner question.

**n3** Captions (`<track>`) for videos with sound are out of scope. Say so (accessibility), and note that `media-src 'self'` would also cover a track file.

**n4** Add the `AGENTS.md` duties to U1: README, the skill's `references`, `pnpm schema`, and the ADR status line.

**n5** D2's realpath check runs at read time, and serve opens the file later. Re-check the realpath, or the D2 containment, when serving.

---

I did not check `lib/deck-spec.ts`, `lib/image.ts` (`imageSize`), `lib/pptx/deck.ts`'s notes path or `lib/present/publish.ts` in detail, and I ran no tests. The geometry in M1 is worked out from reading the code and has not been tried.
