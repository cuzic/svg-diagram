# ADR 0142 review (Opus, round 2)

## Target

`docs/adr/0142-orphan-raster-images.md` on `docs/adr-0141-0142` at `30440489a9b493ff5cb57a5f5c5518ae8475c90c`.

Code read again:

- `check-diagram.ts`: the `--docs` block, `add()`, the baseline `fingerprint`.
- `lib/docs-check.ts`: `scanPngRefs`, `scanMarkdown`, `globToRegExp`, `matchesAny`, `formatMap`.
- `lib/config.ts`: `loadConfig`, `readConfigFile`, `checkAccept`.
- `lib/rules.ts` (`RULE_DOCS`, `RULE_LOCATION`), `lib/rule-ids.ts` with `test/rule-ids.test.ts`.
- `build-diagram.ts` (`--png`), `annotate-diagram.ts`, `lib/image-file.ts`, `lib/freshness.ts`.

Spikes (temp dir, not committed):

1. `globToRegExp` on edge patterns.
2. `fs.realpathSync.native` on a missing file.

## Conclusion

Every round-1 finding is addressed in the text. The background about `accept` is now true to the code, the PNG message stays byte-identical for baselines, and the keep path base and glob engine are defined. Two decisions still give wrong results:

- The reveal-frame rule contradicts the twin-PNG rule in the same section.
- The widened folder scan reports the input pictures of svg-diagram's own `annotate` figures as orphans.

The rest is Minor: parsing edge cases, realpath details, glob edges, and the registration of the new rule id.

## Previous round

- B1 (Major): fixed. The background matches `check-diagram.ts` (only `doc-svg-no-source` reads `accept`), and D3 now honours a rule-level `accept` for `doc-orphan-*`.
- B2 (Major): fixed. The PNG message is unchanged, and the old-baseline test is in U1. R2-6 covers a path-side risk.
- B3 (Major): fixed in scope. The new forms bring their own edge cases (R2-3).
- B4 (Major): the `build --png` sentence is fixed. The reveal decision conflicts with D2 (R2-1).
- B5 (Major): fixed.
- B6 (Major): fixed. Some glob edges remain (R2-5).
- B7 (Minor): fixed. The new rule id is not registered (R2-4).
- B8 (Minor): fixed, and named in D2. The same widening also catches figure inputs (R2-2).
- B9 (Minor): realpath is decided, but not for missing files, symlinks or folder dedupe (R2-6).
- B10 (Minor): fixed.

## Findings

### R2-1 (Major): The reveal-frame rule exempts `name.revealN.png` when `name.svg` is referenced, while D2 reports `name.png` in the same case

Evidence: `build --png DIR` writes `name.png` and `name.reveal0.png` … `name.revealN.png` for one staged figure (`build-diagram.ts:259`, `:282-286`). D2 says that when `DIR` is the SVG folder, these PNGs "2. で見つかる", that is, they are scanned and reported when not referenced. For a page that references only `name.svg`:

- `name.png` is not referenced. It is reported.
- `name.reveal0.png` … are "referenced" because `name.svg` is. They are not reported.

The frames are the same kind of generated twin as `name.png`, and they are less likely to be wanted. Either reporting twins is right, and then the frames should be reported too, or twins of a referenced SVG are wanted, and then `name.png` should not be reported. The case "the page references one frame, `name.reveal2.svg`" is not decided either: is `name` then referenced?

Fix: pick one rule for the whole family. For example: "a PNG whose own name is not referenced is an orphan. A frame `name.revealN.png` is reported once, as part of `name.png`'s finding, when no member of the family (`name.png`, `name.revealK.png`) is referenced." Then state what referencing `name.svg` or `name.revealK.svg` means for the PNGs, and test both.

### R2-2 (Major): D2.2 reports the input pictures of `annotate` figures as orphans, and deleting them breaks the rebuild

Evidence:

- `svg-diagram annotate shot.json` writes `shot.svg` next to the JSON by default (`annotate-diagram.ts:26`).
- The JSON's `image` is relative to the JSON, and the README's example is `"image": "kitchen.png"`, which puts the picture in the same folder.
- `image()` embeds the picture as a data URI (`image-sniff.ts:50`), so the SVG does not refer to the file, and no page does.
- A page that shows `![](shot.svg)` makes that folder a D2.2 folder, so `kitchen.png` (or `kitchen.jpg`, now that JPG is in) becomes "どの文書からも参照されていない PNG".
- The background frames these findings as stale build output that leaked into the distribution. A user who acts on them deletes the source picture, and the next `annotate` / `build` fails with `image(): cannot read …`.
- The same happens for a `.ts` figure built next to its source that reads `image('./shot.png')`.

`keep` can silence it, but only if the user knows the file is an input. Unlike favicons (B8), this is svg-diagram's own workflow.

Fix: count a figure's inputs as referenced. At least for JSON sources: `readProvenance(svg).source` names the `annotate` JSON, and its `image` gives the picture. Name the `.ts` case in D2 and in the README next to B8's paragraph, and point those users to `keep`. Add a U1 test: an `annotate` folder with `shot.json`, `shot.svg` and `kitchen.png`, and a page that references `shot.svg`, reports nothing.

### R2-3 (Minor): The new reference forms need a few parsing decisions, or they will miss real references or count fake ones

Evidence: `scanPngRefs` works line by line, and `PNG` needs `.png)` right after the path.

- **Query and fragment**: `![](logo-dark.png#gh-dark-mode-only)` and `?raw=true` are the usual GitHub forms, and D2.2 now scans the repository root (B8). If the path must end in `.png`, these referenced files are reported. Strip `?…` / `#…` before the extension test and the resolve, for every form.
- **Multi-line HTML**: formatted `<img` / `<picture><source …>` tags often put `src=` / `srcset=` on their own line. A per-line regex that needs `<img` on the same line misses them, and the image is reported. Say that the attribute may sit on a later line of the tag, and add one test.
- **Remote and encoded**: the remote skip (`https?:` / `data:`) and `decodeURI` happen today only for form 1. Say that every form gets them, plus protocol-relative `//…`. Also decode `&amp;` in HTML attributes.
- **False negatives**: `<!-- ![](old.png) -->` (a commented-out figure) and a `[id]: x.png` definition that no `![…][id]` uses count as references. Both hide real orphans. The first one existed before for form 1, but D1 widens it. Either skip HTML comments, or state it as a known limit.

Fix: add these four points to D1 and one test each for the first two.

### R2-4 (Minor): `doc-images-keep-unused` is not registered, and "当たらなかった" is ambiguous

Evidence:

- `test/rule-ids.test.ts` requires `RULE_IDS` (`lib/rule-ids.ts`) to equal the keys of `RULE_DOCS`. `RULE_LOCATION` (`lib/rules.ts:375-379`) gives every `doc-*` rule a scope.
- `check --explain` and `checkAccept` look ids up there.
- D3 names none of them.
- "どの画像にも当たらなかった" can mean "matched no file in the scanned folders" or "matched no orphan finding". With the second reading, a pattern whose image a page now references, or that sits in a folder D2 did not scan in this run (no `--svg-dir` given), is reported as unused although it still names a real file.

Fix: add the id to `RULE_DOCS`, `RULE_IDS` and `RULE_LOCATION` in D3. Define "matched" as matching any `.png` / `.jpg` / `.jpeg` / `.svg` file in the folders scanned in this run. Say that a pattern is not reported when its folder was not scanned.

### R2-5 (Minor): `globToRegExp` edges

Evidence (spike 1):

- `**/qr.png` matches `../shared/qr.png`, and `*/qr.png` matches `../qr.png`. `**` and `*` cross out of the config folder, although D3 says to write `..` for outside paths.
- `./images/qr.png` never matches, because the relative path has no `./`.
- `{a,b}` and `[ab]` are taken literally.
- Matching is case-sensitive.

Only the unused-pattern info catches these, and it does not say why.

Fix: strip a leading `./` from the key. State that braces and classes are not supported, and reject `{` / `[` in a key when the config is read. State that `*` / `**` also match `..` segments, or exclude them.

### R2-6 (Minor): realpath needs three more sentences: missing files, which path is reported, and folder dedupe

Evidence:

- `fs.realpathSync.native` throws `ENOENT` on a missing file (spike 2). Forms 2 to 4 get no `doc-image-missing` check (D1), so nothing guards a dangling `<img src>` or `[id]: x.png` before the realpath.
- D1 does not say which path the finding's `file`, the `--map` row and the `keep` match use. If the realpath leaks into them, two things happen. First, a symlinked `images/` (or a repository under a symlinked home) prints `../assets/…` paths. Second, existing baselines stop matching, because the fingerprint includes `file` (`check-diagram.ts:204`), and a `keep` key written as the user sees the path misses.
- The folder set itself is not deduplicated by realpath. On a case-insensitive volume, `Images/X.PNG` from one page and `images/y.png` from another put the same folder in `pngDirs` twice, so every orphan there is reported twice.

Fix: say that realpath is only the identity key. Existing files only: a missing target of forms 2 to 4 is ignored. Deduplicate the folders by that key. Keep the scanned path (`path.join(dir, f)`, as today) for `file`, `--map` and `keep`. Extend the old-baseline test to a folder reached through a symlink.

### R2-7 (nit): Message and table details

- `doc-alt-empty` / `doc-alt-long` / `doc-png-has-svg` build their messages from `name` with `.png` stripped and `.png` appended (`check-diagram.ts:300-311`). For JPG, D1 should say the messages use the file's own extension, and the PNG messages stay byte-identical (baseline).
- `formatMap` wraps every doc cell in backticks, so a "（許容: 理由）" cell would print as code unless `formatMap` changes.
- When both `keep` and a rule-level `accept` apply, say which reason is shown.

## Verdict

converged: no (Blocker 0 / Major 2 / Minor 4 / nit 1)
