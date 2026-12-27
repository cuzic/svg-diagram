# ADR 0142 review (Opus, round 3)

## Target

`docs/adr/0142-orphan-raster-images.md` on `docs/adr-0141-0142` at `9a070bcab5f5f34d12fc3810da78fd499e7acd55`, including the change after round 2: copies of a referenced SVG are reported again.

Code read again: `check-diagram.ts` (`--docs`: `scanPngRefs` loop, `doc-svg-no-source`, orphan loops, scoped note, `--strict` exit, baseline), `lib/freshness.ts` (`readProvenance`, `candidates`, `locateSource`), `annotate-diagram.ts`, `lib/annotate.ts` (`parseAnnotate`, `withConfigSource`), `lib/types/core.ts` (`DiagramSource`), `lib/docs-check.ts` (`globToRegExp`, `matchesAny`), `lib/config.ts` (`_file`, `accept` validation, `applyConfig`), `lib/rules.ts`, `lib/rule-ids.ts`, `README.md` (`build --png`, `annotate`).

## Conclusion

The round-2 fixes hold in substance. The copies/frames rule is now one rule for the family. The reason for reporting copies (250 of the 494 removed PNGs had an SVG of the same name) is stated, and `keep` is named as the remedy. `doc-images-keep-unused` is registered in `RULE_DOCS`, `RULE_IDS` and `RULE_LOCATION`. Realpath is the match key only, the reported path stays the scanned one, and folders are deduplicated. `globToRegExp` already escapes `{}` / `[]`, so "文字どおり" is what the code does. The `../` restriction and the `./` strip close the R2-5 holes. A `keep` key is matched against the scanned path relative to `config._file`'s folder, not against the realpath, so a symlinked `images/` does not break `keep` or old baselines.

No Blocker or Major is left. Five Minors and one nit are left. Two of them are gaps in the R2-2 fix (the `annotate` lookup and the `.ts` case). One is a cost of the deliberate change to copies that the ADR does not state.

## Previous round

- R2-1 (Major): fixed. Copies and frames follow one rule, and the frame family is defined against `name.png`. The cost of this choice is R3-5.
- R2-2 (Major): mostly fixed. The `annotate` input is counted. How the JSON is found is not said (R3-1), and the `.ts` case was dropped (R3-2).
- R2-3 (Minor): fixed (query and fragment, remote, comments, multi-line `<img>`, used definitions only, missing targets). The shortcut and collapsed reference forms are missing (R3-3).
- R2-4 (Minor): fixed. The rule is registered, and "matched" means any image in a scanned folder. Whether `.svg` counts is open (R3-4).
- R2-5 (Minor): fixed.
- R2-6 (Minor): fixed. Which alias a deduplicated folder is reported under is open (R3-6).
- R2-7 (nit): fixed.

## Findings

### R3-1 (Minor): D2 does not say how the `annotate` JSON is found from the provenance, and the obvious way misses it when `check` runs from another folder

Evidence:

- `annotate` writes `source` as `path.relative(process.cwd(), configFile)` (`annotate-diagram.ts`, `withConfigSource`). The path is relative to the cwd of the `annotate` run, not to the SVG.
- The only provenance lookup in `check --docs` today (`doc-svg-no-source`) does `path.resolve(prov.source)`, which is relative to the cwd of `check`. Run `annotate` from the project root and `check --docs` from `docs/`, and that lookup misses.
- D2 says "生成元の JSON が無い・読めないときは何もしない". So a miss silently brings back the R2-2 harm: the input picture is reported as an orphan.
- `lib/freshness.ts` already has the robust lookup. `locateSource(prov, {svgPath})` tries the cwd, the SVG's parent folder and the nearest `.svg-diagram.json` folder.
- The `image` in the JSON is relative to the JSON, or absolute (`parseAnnotate`: `path.isAbsolute(image) ? image : path.join(dir, image)`).

Fix: in D2, find the JSON with `locateSource`, and resolve `image` against the JSON's folder, as `parseAnnotate` does. Add a U1 case that runs `check` from a subfolder.

### R3-2 (Minor): The `.ts` figure that reads its own picture is no longer mentioned

Evidence: round 2 named the second case: a `.ts` figure built next to its source that calls `image('./shot.png')`. `DiagramSource` records only `source`, `sourceSha256`, `configSha256` and `depsSha256`, not the files the figure reads, so D2 cannot exempt that picture. D2 and the README plan say nothing about it. A user who deletes the reported picture breaks the next `build` (`image(): cannot read …`), which is the R2-2 failure.

Fix: one sentence in D2 and in the README paragraph that D2 plans: a picture read by a `.ts` figure is reported when it sits in a scanned folder. Keep it with `keep`, or move it next to the source.

### R3-3 (Minor): Reference-style images: only the full form `![…][id]` counts as a use, so shortcut and collapsed uses make a used definition look unused

Evidence: D1.2 counts a `[id]: path` definition only when "本文の `![…][id]` か `[…][id]` が使っている". CommonMark also has the collapsed form `![logo][]` and the shortcut form `![logo]`, both using `[logo]: logo.png`, and labels match case-insensitively (`![Logo]` uses `[logo]:`). Under D1.2 as written, such a definition is unused, so `logo.png` is reported as an orphan. That is a false positive on a page that shows the image.

Fix: count full, collapsed and shortcut uses, with labels compared case-insensitively and with whitespace collapsed (CommonMark label matching). Add one test for the shortcut form.

### R3-4 (Minor): `doc-images-keep-unused` does not say whether `.svg` files count as "matched", while `keep` also applies to `doc-orphan-svg`

Evidence: D3 lets `keep` turn a `doc-orphan-svg` finding into info. The unused check is "D2 で走査したフォルダのどの画像…にも当たらなかった". D2's scan covers only `.png` / `.jpg` / `.jpeg`. If SVGs are not counted, a pattern such as `images/print-*.svg` that is actively silencing an orphan SVG in `--svg-dir` is also reported as unused. Round 2 proposed counting `.svg` as well.

Fix: define "matched" as matching any file that either orphan rule looked at in this run: the `.png` / `.jpg` / `.jpeg` files in the D2 folders, and the `.svg` files in `--svg-dir`. Add a test where a `keep` for an orphan SVG gives no `doc-images-keep-unused`.

### R3-5 (Minor): Reporting copies has a cost that D2 does not state: `build --png` projects break under `--strict`, and the only remedy, a `keep` glob, also hides real orphans

Evidence:

- `build --png DIR` is documented, and D2 says that when `DIR` is the SVG folder, the PNGs are found by D2.2. For such a project, after upgrading, every figure gives one `doc-orphan-png` warning, plus one per reveal frame. `check --docs --strict` exits 1 on any warning (`check-diagram.ts:566`), so CI that passed before fails.
- The remedy D2 names is `keep` with a pattern like `images/*.png`. That pattern also silences the stale PNGs whose SVG was deleted, and hand-made rasters nobody references. For that folder, the check then finds nothing, and these are the files the ADR was written to find.
- A project that ships copies on purpose has no way to say "copies of a referenced SVG are intended, everything else is not". The owner chose to report copies, and this finding does not reopen that choice. It asks the ADR to state the trade-off.

Fix: in D2, state the cost: a `keep` glob for copies also hides non-copies in the same folder, and `--strict` CI fails until `keep` or a baseline is added. In the README plan, add the upgrade note: run `check --docs --write-baseline` once, or add `keep`. Optionally, list a narrower opt-out (for example `docImages.keepCopies: true`) under 見送ったこと, so the gap is recorded.

### R3-6 (nit): Which path a folder deduplicated by realpath is reported under

When two scanned paths reach the same folder (a symlink, or `Images/` and `images/` on a case-insensitive volume), D1 reports the orphan once, but does not say under which alias. That path is the finding's `file`, so it feeds the baseline fingerprint and the `keep` match. `keep` matching is case-sensitive (`globToRegExp`). If the alias depends on page order, a `keep` key or a baseline entry can stop matching from one run to the next. Say "the first alias in sorted order", and let `keep` match any alias of the folder.

## Verdict

converged: yes (Blocker 0 / Major 0 / Minor 5 / nit 1)
