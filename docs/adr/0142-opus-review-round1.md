# ADR 0142 review (Opus, round 1)

## Target

`docs/adr/0142-orphan-raster-images.md` on `docs/adr-0141-0142` at `3f0a0d7d5371162a3cbc861e471488697480428b`.

Code read:

- `check-diagram.ts`: the `--docs` block (l.270-372), `add()` and the baseline `fingerprint` (l.203-226), `walkMd`.
- `lib/docs-check.ts`: `scanPngRefs`, `scanMarkdown`, the `IMG` / `PNG` regexes, `globToRegExp`, `matchesAny`.
- `lib/config.ts`: `loadConfig`, `readConfigFile`, `checkAccept`, `svgDirOf`.
- `build-diagram.ts` (`--png`), `site-diagram.ts` (`--png`), `lib/rules.ts`.
- `README.md` §check --docs, `skills/svg-diagram/references/workflow.md`.

## Conclusion

Exempting files by pattern is the right tool, and widening the scan is what the reported case needs. As written, though, the ADR:

- starts from a wrong fact about `accept`.
- breaks `--baseline` users.
- counts only one of the common ways a Markdown page embeds an image, while it widens the scan to folders where the other ways are common.
- extends a figure-only rule (`doc-png-no-source`) to photos.
- leaves `build --png` reveal frames and the pattern's base path undecided.

No Blocker: none of these is silent. Each one shows up as new warnings or a failing `--strict` run. Six Majors.

## Findings

### B1 (Major): `accept` does not apply to `doc-orphan-png` / `doc-orphan-svg` today. The background's premise is wrong

Evidence: in the `--docs` block, `config.accept` is read only for `doc-svg-no-source` (`check-diagram.ts:336-337`). `doc-orphan-svg` (l.363) and `doc-orphan-png` (l.367) are added as `warn` with no `accepted`. `checkAccept` (`lib/config.ts:64-73`) accepts the key, because both rule ids are in `RULE_DOCS`, so `{"accept": {"doc-orphan-png": "…"}}` validates and then does nothing. Today the only way to quiet these rules is `--baseline`. The ADR says "今の accept では、規則まるごとが外れる" and, in D3, "今の accept と同じ出方". There is no existing behaviour for this rule to copy.

Fix: correct the background. Decide whether a rule-level `accept` for `doc-orphan-png` / `doc-orphan-svg` is also honoured. If it is not, `checkAccept` should reject it, so it does not validate and then do nothing. Write the `docImages.keep` output in concrete terms: severity `info`, `accepted` = the reason, and the message suffix used for `doc-svg-no-source`.

### B2 (Major): Changing the `doc-orphan-png` message breaks every existing baseline

Evidence: the baseline fingerprint is `file + rule + message` (`check-diagram.ts:204`). D4 changes the message from "どの文書からも参照されていない PNG" to "…画像(PNG・JPG)" and adds a hint line. Every `doc-orphan-png` recorded by `--write-baseline` then stops matching, comes back as a new `warn`, and `check --docs --strict --baseline FILE` fails after the upgrade. The ADR keeps the rule id "so as not to break accept", but it is the baseline, not `accept`, that users rely on for this rule (B1).

Fix: either keep the message text byte-identical for `.png` (put the extension or the hint somewhere the fingerprint does not include), or say in D4 that baselines must be rewritten and put that in the README / release note. Add a test: a baseline written before the change still covers an orphan PNG after it.

### B3 (Major): Only `![alt](x.png)` counts as a reference, but D2 widens the scan to folders where other forms are common

Evidence: `PNG = /!\[([^\]]*)\]\(([^)\s]+\.png)\)/gi` and `IMG` for SVG (`docs-check.ts:14-15`). The regex needs `.png)` right after the path, so none of these count:

- `<img src="images/x.png" width="400">`. This is the usual way to size an image on GitHub.
- `<picture><source srcset="x-dark.png">`
- `![a](x.png "title")`
- `![a](<my file.png>)`
- reference-style `![a][id]` … `[id]: x.png`
- a linked full-size image `[![](thumb.png)](full.png)` (`full.png` is linked, not embedded).

Today these are only reported when the same folder also has a `![]()`-referenced PNG. D2.2 and D2.3 extend the scan to every folder of a referenced SVG and to `--svg-dir`, which are exactly the image folders where these other forms sit. Every such image becomes a new `doc-orphan-png` warning, and with D1 the same applies to JPG.

Fix: D1 should state which reference forms count, at least the `title` suffix, `<…>` paths, `<img src>` / `srcset`, and link targets. If the ADR keeps the narrow scanner, it should say so as a known limit and point those users to `keep`. Add one test per accepted form.

### B4 (Major): `build --png` writes one PNG per reveal frame. D2 does not decide about them, and it misstates where `build --png` writes

Evidence: `build-diagram.ts:259` pushes `outPath` and every `result.revealPaths` into `written`, and l.282-286 rasterises each file to `<pngDir>/<name>.png`. A staged figure therefore yields `name.png` plus `name.reveal0.png` … `name.revealN.png`. D2 excludes `*.revealN.svg` from the orphan check, which matches `doc-orphan-svg`. It is silent on `*.revealN.png`, which would all be reported, N+1 warnings per staged figure. Separately, `build --png DIR` writes into the folder given (l.80, 210, 285), not "next to the SVG". The PNGs sit beside the SVGs only when the user passes the SVG folder.

Fix: decide about `*.revealN.png`, either excluded like the SVG frames or reported only when the base `name.png` is itself unreferenced, and add a test. Reword the `build --png` sentence: "when `--png` is given the SVG folder".

### B5 (Major): `doc-png-no-source` on JPG turns every referenced photo into a warning

Evidence: `doc-png-no-source` (`check-diagram.ts:305-306`) fires for any referenced raster that has neither `--src-dir/<name>.ts|.mjs` nor `--svg-dir/<name>.svg`, whenever either flag is given. The documented workflow passes both (`skills/svg-diagram/references/workflow.md` step 6). A PNG is often a raster copy of a figure. A JPG is almost always a photo or a screenshot that has no figure source by nature. D1 applies the rule to JPG unchanged. `docImages.keep` (D3) only covers the orphan rules, so these warnings cannot be exempted per file. The only way out is `--baseline` or a rule-wide `accept`, which `doc-png-no-source` does not read either.

Fix: do not apply `doc-png-no-source` to `.jpg` / `.jpeg` (keep missing-file and alt-text checks), or make `keep` cover `doc-png-no-source` too. State which in D1 and test it.

### B6 (Major): The base path and the glob semantics of `keep` are underspecified and differ from the paths users see

Evidence:

- `.svg-diagram.json` is found by walking up from the working folder (`config.ts:14-22`). Finding paths are relative to the working folder (`check-diagram.ts:367`), and `--only` globs match the path relative to the working folder or the bare file name (`matchesAny`, `docs-check.ts:165`). D3 makes `keep` relative to the config file's folder. When `check` runs in a subfolder, the path printed in the warning is not the path to put in `keep`.
- The glob engine is not named. `globToRegExp` exists, with `**/` as zero or more folders, `*` / `?` inside one folder, and no character classes. If it is reused through `matchesAny`, a bare `qr-*.png` would also match by file name anywhere, which may or may not be intended.
- Nothing says how an image outside the config folder (`../shared/x.png`) is written, or that Windows `\` is normalised.

Fix: specify that the image's absolute path is made relative to `path.dirname(config._file)`, `\` is turned into `/`, and the result is matched with `globToRegExp` against the full relative path only (no bare-name match), with `..` allowed. Have the `doc-orphan-png` hint (D4) print the exact `keep` key for the file. Add tests: run from a subfolder; a `**` pattern; a pattern containing `..`.

### B7 (Minor): `keep` on `doc-orphan-svg` and stale patterns

Evidence: D3 applies `keep` to `doc-orphan-svg` too, but the U1 tests cover only PNG / JPG. An orphan SVG is also pushed to the `--map` table as "(参照なし)" (`check-diagram.ts:362`), and D3 does not say whether a kept SVG still appears there. A `keep` pattern that matches nothing (a renamed QR folder) silently does nothing.

Fix: add a `doc-orphan-svg` keep test. Decide the `--map` row (show the reason in the "使っている文書" column). Report an `info` for a `keep` pattern that matched no file in an unscoped run.

### B8 (Minor): D2.2 can bring the page folder or the repository root into the scan

Evidence: a page that embeds `![](flow.svg)` next to itself makes the page's own folder an image folder. A root `README.md` under `--docs .` (`walkMd` skips only `html`, `node_modules`, `.git`) that shows `logo.svg` makes the repository root one. Every PNG / JPG there (social preview image, favicon, screenshots for issues) is then reported. This is not wrong by the rule's definition, but it is broader than "the image folders" the background describes, and it adds to B3.

Fix: name this consequence in D2. Optionally limit D2.2 to folders that hold no `.md` page.

### B9 (Minor): Comparison by exact path on case-insensitive file systems

Evidence: `pngReferenced` stores `path.resolve(...)` of the written reference, and the scan compares it with `path.join(dir, f)` from `readdirSync`. On macOS / Windows, a page that writes `Images/X.PNG` finds the file (`existsSync` is true), but the scan sees `images/x.png` and reports it as an orphan. This bug exists today, but D1's "case-insensitive extensions" invites mixed case, and D2 widens the folders.

Fix: compare with `fs.realpathSync.native` on both sides, or lower-case on case-insensitive volumes. One sentence in D1 is enough.

### B10 (Minor): Two leftovers in the scan code

Evidence:

- The loop `for (const dir of pngDirs) fs.readdirSync(dir)` (l.366) has no existence check. The dirs come from files that exist today, but D2.3 adds `--svg-dir`, which may not exist (the SVG check guards it with `fs.existsSync(svgDir)`, l.360). It would crash with `ENOENT`.
- The scoped-run notice (l.359) mentions `PNG（doc-orphan-png）` only when `pngDirs.size` is non-zero. After D2 it should mention it whenever any image folder would have been scanned, and say "画像(PNG・JPG)".

Fix: guard `--svg-dir` with `existsSync`. Update the notice's condition and wording. Add both to U1.

## Verdict

converged: no (Blocker 0 / Major 6 / Minor 4 / nit 0)
