# PR #729 review (Opus, round 4)

Target: feat/orphan-raster @ a7b18ca6 (fix commit e628b102, merge of main a7b18ca6; the merge does not touch `lib/docs-check.ts`, `check-diagram.ts` or their tests). Scope: `git diff 9c868272 e628b102`.

## Conclusion

e628b102 fixes all five round 3 findings, and the tests cover them. The `markdown` flag on `cleanRef` reaches every caller correctly. Adding `.svg` to `LINK` does not change what `scanRasterUses` or `scanPngRefs` return, and `referenced.add` for SVGs from `scanSvgUses` does not hide a real `doc-orphan-svg` or `doc-image-missing`.

The n8 fix adds one regression. The new code-span branch can skip over a backtick run. When the opener backtracks into an unclosed longer run, a code span now reaches past a real HTML comment. An image in that comment is then counted as used. A plain sentence that mentions a triple backtick is enough to trigger it (m10). The same backtracking makes the regex super-linear on adversarial input (n11). Both have a one-token fix.

Checks run on this head:

- `node_modules/.bin/tsc -p .`: exit 0.
- `node --test test/docs-check.test.ts test/cli-usability.test.ts test/side-effects.test.ts`: 48 tests, 0 failures.
- Old vs new `scanRasterUses`, `scanSvgUses` and `scanPngRefs` on all 596 `.md` files in the repo: `scanPngRefs` is unchanged. `scanRasterUses` differs in one file only: the m8 example in the round 3 review keeps its backslashes now. `scanSvgUses` only gains SVGs.
- 50,000 random inline pages (backtick runs, comments, images, no fences or HTML blocks), compared with markdown-it on whether each image is inside a comment (see m10).

## Previous round

- m8 (Minor): fixed. `cleanRef(ref, markdown = true)`. Attributes from `TAG` (`lib/docs-check.ts:79`) and SVG `<image href>` (`check-diagram.ts:281`) pass `false`. `LINK`, `INLINE`, `DEF` and `scanPngRefs` (`check-diagram.ts:303`) keep the default. `<img src="..\_img\a.png">` gives `..\_img\a.png`, and `[r]: <a\_b.svg>` still gives `a_b.svg`.
- m9 (Minor): fixed. `LINK` takes `.svg` (`lib/docs-check.ts:17`). `![](x.svg "t")` and `![](x.svg?v=2)` reach `scanSvgUses`, and the new CLI test proves the picture is no longer reported as an orphan. Two rarer forms are still missed (n12).
- n8 (nit): fixed for the reported page, but the fix adds m10 and n11.
- n9 (nit): fixed. `\n(?![ \t]*\r?\n)`. The CRLF test passes.
- n10 (nit): fixed. `check-diagram.ts:301` adds every existing SVG from `scanSvgUses` to `referenced`.

## Findings

### m10 (Minor, regression from the n8 fix): a code span opened inside an unclosed longer backtick run hides a real comment

`lib/docs-check.ts:42`:

```
(`+)(?:[^`\n]|\n(?![ \t]*\r?\n)|`+(?<!(?<!`)\1)(?!`))*?\1(?!`)
```

The opener `` (`+) `` is not anchored to the whole backtick run. If a run has no closer, the engine retries with a shorter opener, and also from inside the run. Before e628b102 this was harmless: the body could not contain a backtick, so a shorter opener failed at once. The new body accepts a backtick run of a different length. So an opener of one backtick, taken from the end of an unclosed ```` ``` ````, now swallows the rest of that run. It then pairs with the next single backtick, and that shifts every later pair.

Reproduction (one paragraph):

```md
Open a fence with ``` and close it the same way; inline code is `x`. <!-- ![old](old.png) --> Done with `y`.
```

markdown-it renders the ```` ``` ```` as text, `` `x` `` and `` `y` `` as code, and keeps the comment. On 9c868272, `scanRasterUses` and `scanPngRefs` return `[]`. On this head both return `old.png`. The commented-out `old.png` then counts as used, which hides its `doc-orphan-png`. If the file has been deleted, the page also gets a `doc-image-missing` error for an image it does not show. Pages that explain Markdown often mention ```` ``` ```` in a sentence.

In the random comparison with markdown-it, this head is wrong on 132 pages where 9c868272 is right. 9c868272 is wrong on 1 or 2 pages where this head is right. Every new error goes in the same direction: an image inside a comment is counted as used. I found no case where this produces a false orphan.

Fix: anchor the opener to a whole run: `` (?<!`)(`+)(?!`) ``. CommonMark defines the opener as a whole run too. In the same random comparison, the anchored regex is never wrong where 9c868272 or this head is right. It fixes the reproduction above and still passes the round 3 test pages (the double-backtick page and the CRLF page). Add the sentence above to the round 3 `scanRasterUses` test.

### n11 (nit, regression from the n8 fix): super-linear time on adversarial backtick runs

The same backtracking multiplies the work. Every start position inside an unclosed run, and every shorter opener length, now scans to the end of the paragraph. Input: backtick runs of lengths 1 to n, each followed by ` a `, all in one paragraph.

| n (size) | 9c868272 | this head | anchored opener |
| --- | --- | --- | --- |
| 100 (5 kB) | 0 ms | 295 ms | 6 ms |
| 200 (21 kB) | 1 ms | 8.4 s | 74 ms |
| 400 (81 kB) | 4 ms | 224 s | 0.9 s |

A run of 1,000 backticks followed by 100 kB of text takes 351 ms (1 ms before). On the repo's 596 real pages, total time is unchanged (28 ms vs 29 ms). `check --docs` only reads the user's own pages, so this is a nit. The m10 fix brings it down to roughly quadratic in the number of unclosed runs, which is enough.

### n12 (nit): `![](x.svg (title))` and `![](<my fig.svg>)` are still not seen by `scanSvgUses`

`LINK` takes neither a parenthesised title nor a `<wrapped path>` that contains spaces. `INLINE` (`lib/docs-check.ts:16`), which handles both forms, still accepts only `png|jpe?g`. An `<image href>` picture loaded only by such an SVG is still reported as `doc-orphan-png`. These forms are rare, and `scanMarkdown` misses them on `origin/main` too.

Do not just add `svg` to `INLINE`: `scanPngRefs` (`lib/docs-check.ts:49`) also uses `INLINE`, and it would start checking SVGs as rasters. If you fix it, add `svg` to `INLINE` and filter `scanPngRefs` with `isRaster` on the cleaned ref, or leave it for a follow-up.

## Checked with no finding

- `cleanRef` callers: only `check-diagram.ts:281` (SVG attribute, `false`), `check-diagram.ts:303` (Markdown `![]()`, default) and `imageUses`. Nothing else in the repo imports it. `notes-diagram.ts` imports only `notesOf` and `formatNotes`.
- `LINK` with `.svg`: `LINK` is used only in `imageUses`. `scanRasterUses` filters with `isRaster` after cleaning. `[dl](fig.svg)` and `[a](x.svg?y.png)` give no raster, and `![a](fig.svg.png)` still gives `fig.svg.png`, because the lazy path extends past `.svg` when no `)` follows. `scanPngRefs` does not use `LINK`.
- `referenced.add` at `check-diagram.ts:301`: only existing files are added, and `doc-image-missing` for figures is decided separately from `scanMarkdown`. `scanMarkdown` reads raw lines (comments and fences included), so `referenced` was already more generous than `visible()`. A plain link to an SVG now counts as a use. I think that is right, because the page offers the file. Paths are compared with `path.resolve` on both sides, the same as the existing `scanMarkdown` path.

## Verdict

converged: yes (Blocker 0 / Major 0 / Minor 1 / nit 2)
