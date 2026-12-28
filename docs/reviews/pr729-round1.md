# PR #729 review (Opus, round 1)

Target: feat/orphan-raster @ 235ecdc4110416d677c6ba2b19cd3bd818919d2e

## Conclusion

The PR implements ADR 0142 D1–D4 almost as written. Keep paths are relative to the config folder, `../` is guarded, `./` is dropped, the PNG message is unchanged so old baselines still match, rule-level `accept` works, folders are deduplicated by realpath, reveal frames are handled, and `doc-images-keep-unused` is reported.
The regexes have no catastrophic backtracking: 8,000 repeats of `![` or `](` on one line take under 250 ms.

Two problems can make the check call a used image an orphan, which would lead users to delete it. One is a regression in the new HTML-comment stripping. The other is a case the ADR does not cover, which the wider folder scan now exposes. Both have small fixes.

Definition of done, run on this head:

- `pnpm typecheck`: `tsc -p .` ran and exited 0.
- `pnpm lint`: exit 0. Warnings and infos only.
- `pnpm test`: 5603 tests, 7 failures. The same 7 fail on `origin/main` (emoji font 2, Japanese glyph 1, Chromium atoms 2, example lint 2). I confirmed this by running the 5 affected test files on main.
- `node check-diagram.ts --strict examples/*.ts`: exit 0.
- `check --docs docs --svg-dir examples/out` on this repository, main against PR: no new orphan findings. The only differences are `doc-image-missing` lines from the ADR 0142 review texts that quote examples.

Mutations (run with `node --test test/docs-check.test.ts`):

| Mutation | Caught |
| --- | --- |
| Drop the `../` guard in `keptFor` | yes |
| No realpath dedup of folders | yes |
| No HTML-comment stripping | yes |
| Rule-level `accept` ignored | yes |
| No realpath on references | yes |
| `config.accept` wins over `keep` | **no** |
| Last `[id]:` definition wins over the first | **no** |

## Findings

### M1 (Major): an unclosed `<!--` in inline code hides every image up to the next real comment

`lib/docs-check.ts:36` blanks `/<!--[\s\S]*?-->/g` over the whole page after fences are removed, but it ignores code spans. Take a page like this:

```md
Use `<!--` to start a comment.

![写真](img/photo.png)

<!-- todo -->
```

On this page, `img/photo.png` is reported as `doc-orphan-png`. It also loses its `doc-image-missing` and alt checks, because `scanPngRefs` now uses `visible()` too. On `origin/main` the same page reports nothing for `photo.png`. I reproduced this with the CLI in a temporary project.

CommonMark does not recognise raw HTML inside a code span, and pages that explain Markdown or HTML (textlint, Marp, Re:VIEW) quote `<!--` in backticks. This is a regression for PNGs that were counted before, and the worst outcome the ADR wants to avoid.

Fix: mask code spans (`` `[^`\n]*` ``, kept the same length) in a copy of the text. Find the comment ranges in that copy, then blank only those ranges in the original. Add the page above as a test.

### M2 (Major): raster images that a referenced SVG links to (`<image href="bg.png">`) are now reported in SVG-only folders

D2.2 adds the folder of every referenced SVG (`check-diagram.ts:321`). Hand-made or exported SVGs (draw.io, Inkscape "link" mode) often load a PNG or JPG next to them through `<image href="bg.png">` / `xlink:href`.

With `![手描き](img/hand.svg)`, and `img/bg.png` used only by that SVG, the PR reports `docs/img/bg.png [doc-orphan-png]`. On main the folder was not scanned, so nothing was reported. Deleting the file breaks the figure. The ADR covers images embedded by `.ts` `image()` and by `annotate`, but not images linked from the SVG itself, so the change goes beyond what the ADR states.

Fix (a few lines): for each referenced SVG that exists, read its `href` / `xlink:href` values that are not `data:` and end in a raster extension. Pass each through `use()`, resolved from the SVG's folder. Alternatively, record this as a known limit in the ADR and README, next to the `.ts` `image()` note.

### m1 (Minor): `keep` taking precedence over a rule-level `accept` is untested

D3 says that when both apply, the reason from `keep` is shown. The code does this (`check-diagram.ts:379`, `keptFor(abs) ?? config.accept?.[rule]`). But swapping the order to `config.accept?.[rule] ?? keptFor(abs)` passes every test. No test has an image matched by both. Add one assertion with `accept` and `keep` both set, and check that the `keep` reason is the one shown.

### m2 (Minor): the annotate JSON is not looked up where the ADR says

D2 says the JSON is found with the existing `--docs` lookup, which searches "the SVG's folder, the working folder, `--src-dir`". `check-diagram.ts:324` calls `freshness.locateSource` instead. That searches the cwd, the parent of the SVG's folder and the folder of the nearest `.svg-diagram.json`. It never searches `--src-dir` or the SVG's own folder.

So with no config file, a check run from another folder than the build does not find the JSON, and the source picture is reported. The PR's choice is reasonable, but either add `--src-dir` as a candidate or correct the ADR text so that code and decision agree.

### m3 (Minor): some valid Markdown and HTML forms are not counted, so their images become false orphans

These were checked with `scanRasterUses`. All return `[]`:

- `![a](img/fig(1).png)`: CommonMark allows balanced parentheses, and names like `Screenshot (1).png` are common. Both `INLINE` and `LINK` stop at `)` (`lib/docs-check.ts:16-17`).
- `<img src=img/u.png>`: an unquoted attribute (`lib/docs-check.ts:59` needs quotes).
- `<img alt="a > b" src="img/g.png">`: `TAG` (`lib/docs-check.ts:20`) stops at the first `>`.
- `[s]: <img/s p.png>`: `DEF` does not accept an angle-bracketed destination that contains a space.

The parentheses case existed before for form 1, but the folder scan now reaches far more folders. Fix it, or list all four as known limits in the README.

### m4 (Minor): fence toggling still ignores the fence's length and character

`visible()` (`lib/docs-check.ts:30-35`, carried over from main) treats any line that starts with ```` ``` ```` or `~~~` as a fence toggle. A ```` ````md ```` block that shows a ```` ``` ```` line, or a ```` ``` ```` block that shows `~~~`, flips the state, so everything after it is blanked. The bug predates this PR, but D2 and the comment stripping widen what it hides. To close a fence, require the same character and at least the opening length.

### n1 (nit): the first `[id]:` definition winning is untested

`lib/docs-check.ts:53` keeps the first definition, as CommonMark does. Removing `!defs.has(...)` passes every test.

### n2 (nit): `cleanRef` skips any `scheme:` prefix, including Windows drive letters

`lib/docs-check.ts:25`: a reference to `C:/book/img/x.png` now counts as remote and is skipped. Before, only `http:`, `https:` and `data:` were skipped.

### n3 (nit): `&amp;` in HTML attributes is not decoded

`<img src="img/a&amp;b.png">` yields `img/a&amp;b.png`. Round 2 of the ADR review asked for this decoding, but the ADR text does not mention it.

### n4 (nit): on Windows, a `keep` pattern can match images on another drive

On Windows, `path.relative` across drives returns an absolute `D:\...` path. That path does not start with `../`, so `**/*.png` matches images on another drive (`check-diagram.ts:374`).

### n5 (nit): `doc-image-missing` can point to the wrong line

`INLINE`'s alt text `[^\]]*` now spans lines, because the scan is no longer line by line. When the alt text is wrapped, `doc-image-missing` points at the line of `![`, not the line of the path.

## Verdict

converged: no (Blocker 0 / Major 2 / Minor 4 / nit 5)
