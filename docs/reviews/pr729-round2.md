# PR #729 review (Opus, round 2)

Target: feat/orphan-raster @ 9d45b1d16bb26183984b013877f409a6c3a5c3dd

## Conclusion

The fix commit closes M2 and every Minor and nit it set out to close. But the M1 fix adds a new way to report a used image as an orphan.

The code-span mask lets a code span run across an HTML comment's closing `-->`. A comment that holds one backtick then reaches to the next comment, and it hides every image in between. The page below passes on `origin/main` and on 235ecdc4. On this head, the check reports `img/a.png` as `doc-orphan-png`. I reproduced this with the CLI in a temporary project.

The new quote-aware `TAG` has a similar problem. An `<img>` whose quotes do not pair is no longer counted, although browsers still show the image. The `<image href>` scan only runs for SVGs referenced as `![](x.svg)`, so M2 still happens when the SVG is referenced with `<img src>`.

None of the new patterns backtrack catastrophically. Two are quadratic on inputs that real pages do not have (see n7).

Definition of done, run on this head:

- `pnpm typecheck`: `tsc -p .` ran and exited 0.
- `pnpm lint`: exit 0. Warnings and infos only.
- `test/docs-check.test.ts`, `test/cli-usability.test.ts`, `test/side-effects.test.ts`: 44 tests, 0 failures.
- Full `pnpm test`: 5605 tests, 8 failures. 7 are the known environment-only failures that also occur on `origin/main` (emoji font 2, Japanese glyph 1, Chromium atoms 2, example lint 2). The 8th is a time limit in `test/act-cbt.test.ts` (the concentric layout took 8.9 s while the full suite was running). Run alone, that file passes (26/26), and it does not touch this PR's code.

Timings of `scanRasterUses` on pathological input:

| Input | Time |
| --- | --- |
| 50,000 backticks in one run | <1 ms |
| `` `` ` `` repeated 20,000 times | 11 ms |
| `![a](` followed by `(a)` 50,000 times | 1 ms |
| `](a(` and `](a` repeated 20,000–50,000 times | <1 ms |
| 25,000 fence lines with mixed characters | 10 ms |
| 20,000 HTML comments (220 kB) | 2.9 s |
| `<img a='` repeated 20,000 times, with no `>` (160 kB) | 4.8 s |

## Previous round

- M1: fixed for the reported page (a test was added), but the fix causes the regression in M3 below.
- M2: fixed for SVGs referenced as `![](x.svg)`. SVGs referenced in other forms are still affected (m6 below).
- m1: fixed. A test checks that `keep` wins over the rule-level `accept`.
- m2: fixed. The JSON is also looked up next to the SVG and in `--src-dir`.
- m3: fixed. Balanced parentheses, unquoted `src`, `>` inside a quoted attribute and `<…>` definitions are read. The `TAG` change causes m5 below.
- m4: fixed. A fence closes only with the same character and at least the opening length, indented at most 3 spaces, with nothing after it.
- n1: fixed (test added).
- n2: fixed. A scheme needs at least 2 letters.
- n3: fixed. `&amp;` is decoded in `<img>` and `<image>` attributes.
- n4: fixed. On a different drive, `path.relative` returns an absolute path, which no pattern matches.
- n5: not fixed, by decision. Accepted.

## Findings

### M3 (Major): a backtick inside an HTML comment pairs across the closing `-->` and hides the images that follow

`lib/docs-check.ts` `visible()` masks code spans with `/(`+)[^`]*?\1/g` before it looks for comments. `[^`]*?` also matches newlines and blank lines, and comments are not excluded. So a backtick inside a comment pairs with the next backtick on the page and masks the `-->`. The comment then ends at the next `-->` on the page:

```md
<!-- note: the ` key -->

![a](img/a.png)

Use `x` here.

<!-- end -->
```

`check --docs` reports `docs/img/a.png [doc-orphan-png]`. `scanPngRefs` stops seeing the image too, so its `doc-image-missing` and alt checks are lost. Both `origin/main` and 235ecdc4 count `a.png` as used. The pairing also works the other way: a stray backtick in an earlier paragraph can mask a `<!--`, and then images inside that comment are counted as used and checked as if they were visible.

In CommonMark, a code span cannot cross a blank line, and there are no code spans inside raw HTML. Whichever construct starts first wins. One left-to-right pass does that and also removes the quadratic slice loop (n7):

```ts
const blank = (s: string) => s.replace(/[^\n]/g, ' ');
return t.replace(/(`+)(?:[^`\n]|\n(?![ \t]*\n))*?\1(?!`)|<!--[\s\S]*?-->/g, m => (m.startsWith('<') ? blank(m) : m));
```

I checked this against the page above, the round 1 page (`` `<!--` `` in backticks) and the stray-backtick page: all three give the right result. 20,000 comments take 22 ms. Add the page above as a test.

### m5 (Minor): an `<img>` whose quotes do not pair is no longer counted

The new `TAG`, `/<(?:img|source)\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi`, treats every `'` or `"` as the start of a quoted value. If the quote does not close before the end of the page, the tag never matches. These three tags give `[]` on this head and `["img/a.png"]` on 235ecdc4:

```html
<img src="img/a.png" alt='Bob's photo'>
<img alt=it's src="img/a.png">
<img alt="5" inch" src="img/a.png">
```

Browsers show all three images. The HTML is careless but common in hand-written pages, and the image then becomes a false orphan. When a later `'` does appear on the page, the tag instead swallows the text up to it and skips the `<img>` tags in between. Their `src` is usually still found by the attribute scan inside the swallowed text, but only by chance.

Fix: also scan with the old `/<(?:img|source)\b[^>]*>/gi` and take the union. Counting too many uses is the safe direction. Do not add a bare `["']` alternative to `TAG`: it would overlap with the quoted forms and backtrack.

### m6 (Minor): the `<image href>` scan misses SVGs referenced in other ways than `![](x.svg)`

The scan (`check-diagram.ts:324`) sits in the loop over `scanMarkdown` figures. That loop only sees `![alt](path.svg)` with no title, fragment or angle brackets. In a README, an SVG is often shown with `<img src="img/hand.svg" width="300">` to set its size. If another image in `img/` is referenced, or `img/` is the `--svg-dir`, the folder is scanned. Then `img/bg.png`, which only `hand.svg` loads, is reported as `doc-orphan-png`. I reproduced this with the CLI.

Fix: let `scanRasterUses` (or a sibling) also return the local `.svg` references it finds in all forms, and run the `<image href>` scan on each of them that exists. Alternatively, write down the limit in the README next to the `<image href>` sentence.

### m7 (Minor): a backslash-escaped parenthesis now gives a false `doc-image-missing` error

`![a](img/fig\(1\).png)` is valid CommonMark for `img/fig(1).png`, and some editors write it that way. The new balanced-parentheses pattern matches it, but the backslashes are kept: `scanPngRefs` returns `img/fig\(1\).png`. That file does not exist, so `doc-image-missing` (an error) is reported, and `fig(1).png` is not counted as used. On `origin/main` and 235ecdc4 the pattern did not match, so nothing was reported.

Fix: in `cleanRef`, drop backslash escapes before ASCII punctuation (``ref.replace(/\\([!-/:-@[-`{-~])/g, '$1')``).

### n6 (nit): a backtick fence whose info string holds a backtick is still treated as a fence

In CommonMark, a line like ```` ```js``` ```` or ```` ```` ``` ```` ```` is not a backtick fence, because the info string contains a backtick. `visible()` opens a fence there. The fence never closes, so the rest of the page is hidden. 235ecdc4 also hid it, so this is not a regression. Fix: for a backtick opener, require `` /^ {0,3}`{3,}[^`]*$/ ``.

### n7 (nit): two quadratic paths

- The comment loop in `visible()` rebuilds the whole string for every comment. 20,000 comments in 220 kB take 2.9 s. The single `replace` in M3 removes this.
- When `TAG` finds no closing `'` or `>`, every `<img` start scans to the end of the page. `<img a='` repeated 20,000 times takes 4.8 s. Real pages do not look like this.

## Verdict

converged: no (Blocker 0 / Major 1 / Minor 3 / nit 2)
