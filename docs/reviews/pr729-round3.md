# PR #729 review (Opus, round 3)

Target: feat/orphan-raster @ 9c868272e310d7a709e854ca892fb523bd8ba686

## Conclusion

The fix commit closes M3, m5, m7 and n6. The new single-pass `visible()` handles the round 2 pages, and none of my probes found a case where it reports a used image as an orphan when 235ecdc4 did not.

Two problems can still report a used image as an orphan:

- m6 is only partly fixed. An SVG referenced as `![](x.svg "title")` or `![](x.svg?v=2)` is seen by neither `scanMarkdown` nor `scanSvgUses`. A picture that only this SVG loads with `<image href>` is reported as `doc-orphan-png`. On `origin/main` the same project reports no such PNG. I reproduced this with the CLI.
- The m7 fix unescapes backslashes in every reference. In `<img src>`, `<source srcset>` and SVG `<image href>`, a backslash is a literal character, not an escape. On Windows, `path.resolve` treats `\` as a separator, so `<img src="..\_images\a.png">` used to find `_images/a.png`. It now looks for `.._images\a.png`, and `_images/a.png` becomes an orphan.

Definition of done, run on this head:

- `pnpm typecheck`: `tsc -p .` ran and exited 0.
- `pnpm lint`: exit 0 (31 warnings, 16 infos, no errors).
- `test/docs-check.test.ts`, `test/cli-usability.test.ts`, `test/side-effects.test.ts`: 46 tests, 0 failures.
- I did not run the full `pnpm test`. The fix commit only touches `lib/docs-check.ts`, `check-diagram.ts`, the docs-check tests and the side-effects count, and the three files above cover all of them.

Timings of `scanRasterUses` on this head:

| Input | Time |
| --- | --- |
| 20,000 HTML comments (220 kB) | 23 ms (2.9 s in round 2) |
| `<!-- ` repeated 20,000 times, never closed | 533 ms |
| 20,000 lines with one backtick each | 5 ms |
| `` `` ` `` repeated 20,000 times | 6 ms |
| `<img a ` repeated 20,000 times, with no `>` (140 kB) | 8.6 s |

The last row is the n7 case. The fallback `/<(?:img|source)\b[^>]*>/gi` added for m5 scans to the end of the page from every `<img` that has no `>`, so the quadratic path no longer needs a quote. 235ecdc4 used the same pattern. n7 stays accepted.

## Previous round

- M3: fixed. A code span no longer crosses a blank line, and whichever of a comment or a code span starts first wins. A test was added, and the round 1 and round 2 pages give the right result.
- m5: fixed. The fallback scan to the first `>` is unioned with `TAG`. Counting a use twice is harmless.
- m6: partly fixed. `<img src>`, `<source srcset>` and `[id]: x.svg` definitions now lend their `<image href>` pictures. `![](x.svg "title")` and `![](x.svg?query)` still do not (m9 below).
- m7: fixed for Markdown. The unescape also reaches HTML and SVG attributes (m8 below).
- n6: fixed. A tilde fence with a backtick in its info string still opens, which is correct.
- n7: not fixed, by decision. The `<img` without `>` case is now quadratic without a quote too (timings above). Accepted.

## Findings

### m8 (Minor): Markdown backslash escapes are also removed from HTML and SVG attributes

`cleanRef` now runs ``ref.replace(/\\([!-/:-@[-`{-~])/g, '$1')`` on every reference. Backslash escapes are a Markdown feature. In an HTML attribute or in the SVG's XML, `\` is a literal character, and a browser on a `file:` or `http:` URL reads it as `/`.

On Windows, `path.resolve` also treats `\` as a separator. So before this commit, `<img src="..\_images\a.png">` and `<image href="assets\.cache\bg.png">` resolved to the real files. Now `\_` becomes `_` and `\.` becomes `.`, giving `.._images\a.png` and `assets.cache\bg.png`. These files do not exist, so the real `_images/a.png` is reported as `doc-orphan-png`. Folder names that start with punctuation are common (`_images`, `_static`, `.assets`).

On Linux and macOS, a backslash path never resolved, so nothing changes there. CI runs only on Linux.

Fix: move the unescape out of `cleanRef` and apply it only to references read from Markdown: `LINK`, `INLINE`, `DEF`, and the `ref` that `scanPngRefs` returns. Leave the `TAG` attributes and `svgImages` as written.

### m9 (Minor): an SVG referenced with a title or a query still does not lend its `<image href>` pictures

`scanMarkdown`'s `IMG` is `/!\[([^\]]*)\]\(([^)\s]+\.svg)\)/`. It does not match `![Hand](../svg/hand.svg "Hand")` or `![Hand](../svg/hand2.svg?v=2)`. `imageUses` reads `![…](…)` only through `LINK` and `INLINE`, and both accept only `png|jpe?g`. So `scanSvgUses` does not return these SVGs either, and `svgImages` never reads them.

Reproduction: `svg/hand.svg` holds `<image href="bg.png"/>`, `svg/bg.png` exists, and the page holds `![Hand](../svg/hand.svg "Hand")`. Run `check --docs docs --svg-dir svg`. This head reports `svg/bg.png [doc-orphan-png]`. `origin/main` does not report it, because it does not scan `--svg-dir` for PNGs. The same happens with `?v=2`. The `<img src>` form is fixed.

Fix: let `LINK` and `INLINE` in `imageUses` also accept `.svg` (`\.(?:png|jpe?g|svg)`). `scanRasterUses` still keeps only rasters, and `scanSvgUses` then sees every inline form. Add the titled form to the round 2 `<img src>` test.

### n8 (nit): a code span that contains a shorter run of backticks is not recognised

The code-span branch only allows `[^`\n]` inside the span. In CommonMark, ``` ``<!-- `x`` ``` is a code span whose content is ``<!-- `x``, because the single backtick does not close a double-backtick span. `visible()` fails on the double run. It then matches the first two backticks as an empty single-backtick span and opens a comment at `<!--`. That comment runs to the next `-->` on the page, and the images in between become orphans:

```md
Write ``<!-- `x`` here.

![a](a.png)

<!-- end -->
```

`scanRasterUses` returns `[]`. 235ecdc4 had the same character class, and `origin/main` does not mask code spans at all, so this is not a regression. Real pages rarely put an unclosed `<!--` and a stray backtick in one code span. If you fix it, allow a backtick run of a different length inside the span, for example ``(?:[^`\n]|\n(?![ \t]*\r?\n)|`+(?<!(?<!`)\1)(?!`))``. I checked it on the page above and the round 1 and round 2 pages: all give the right result, and 20,000 repeats of mixed backtick runs take under 10 ms.

### n9 (nit): a blank line written with CRLF is not seen as a blank line

The code-span branch checks for a blank line with `\n(?![ \t]*\n)`. In a CRLF file the next line is `\r\n`, and `[ \t]*` does not match `\r`. A stray backtick then pairs across paragraphs again. In the round 2 test page saved with CRLF (`stray ` here`, blank line, `<!-- ![h](h.png) -->`, blank line, `end `x``), `h.png` is counted as used, and `scanPngRefs` checks it as visible. That can give a `doc-image-missing` error for a commented-out image. This direction never creates a false orphan, and 235ecdc4 crossed blank lines in every file. Fix: `\n(?![ \t]*\r?\n)`.

### n10 (nit, pre-existing): an SVG used through `<img src>` or a definition is still reported as `doc-orphan-svg`

In the m9 project, all three SVGs (`![](x.svg "t")`, `![](x.svg?v=2)` and `<img src="x.svg">`) are reported as `doc-orphan-svg`, on this head and on `origin/main`. The warning tells users to delete a figure the page shows. This PR now collects these SVGs in `scanSvgUses`. Adding each existing one to `referenced` at `check-diagram.ts:300` would fix it in one line. This is outside ADR 0142's scope, so a follow-up is fine.

## Verdict

converged: no (Blocker 0 / Major 0 / Minor 2 / nit 3)
