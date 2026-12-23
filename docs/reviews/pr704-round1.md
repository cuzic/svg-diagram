# svg-diagram PR #704 (ADR 0137 U1, terminal() and slot()) — round 1 review

Head 0b3c00ec. A fresh reviewer (Opus) read ADR 0137 and the commit, ran the terminal tests, `typecheck`, `check-diagram --strict examples/terminal.ts`
and `lint-svg --strict` (one figure with the three shells in a group too), tried `<&">` and `]]>` in the SVG, HTML and PPTX output (well formed,
nothing injected), and ran the bash and `pwsh` behaviour of the broken commands it questioned.

Verdict: **1 Major, 5 Minor, 5 nits.** The existing figures change only in the `.mono` `<style>` line (and metadata) of the two mono goldens, as the ADR allows.
`copyTargets`, `FindingData.flag` (`terminal-wrapped@<k>:<line>`, no brackets, the same at every width, `@1` for the second terminal in a group)
and the throw of a unit that fits no width (read as a failed width by the deck's search) agree with what U2 and U3 rely on.

## Major

### M1. `$(` inside double quotes is not a stop (`lib/terminal-wrap.ts:60-67`)
- `echo "v: $(acme get "a b" --x)"` broke inside the inner `"a b"`; in PowerShell the broken line changes the argument (`"a b".Length` 3 → 4 in `pwsh`).
  `echo "$(echo "it's")"` was refused as an unclosed `'`.
- **Fixed**: inside `"…"` a `$(` (bash, PowerShell) and bash's `` ` `` stop the reading (nothing after them is broken), as outside quotes.
  Outside quotes bash's `` ` `` stops too. Tests: both examples, PowerShell, a backtick.

## Minor

### m1. `#` right after `;` `&` `|` `(` is a comment in bash and PowerShell
- **Fixed**: a word starts after an unescaped space or one of `;&|(`. Tests: `a;#b c d`, `a&&#b c`, `a|#b c` refused; cmd's `a;#b` is not.

### m2. The hint is in no PowerPoint text
- **Fixed**: a command's text box has `descr="<the command on one line>(置き換える: <hints>)"` (`sp()` takes an optional `descr`), and its name is the
  command on one line (`TerminalCopy.line` ties a copy target to its line). Test added.

### m3. `glyph-missing` of an `out` is dropped in a `day` figure (`lib/verify-core.ts:112`)
- Not changed: a `day` (slide) figure drops `glyph-missing` for every band today, and the ADR adds only the `terminal-` rules to that list.
  Said in the PR.

### m4. No PPTX golden for `terminal`
- Done in 11092ea8 (pptx-golden.yml with update=true; only the `terminal` entry was added), and again after the fixes here (descr changes the hash).

### m5. Tests missing for the outline's ligatures, the outlined x positions, and the `coordinate-grid` figure with 10 numbers and 6 OK marks
- The repros of M1 and m1 are added. The outline's feature list is tested (`monoFeatures`); a font with ligatures to test the outline with is not
  in the repo. The 10 + 6 figure was checked by hand with `lint-svg --strict` (passes); not added as a test.

## Nits

- Spaces at the end of a command made a line of spaces after a continuation mark — **fixed**: they stay with the last word (test).
- `echo a\ #b` was refused — **fixed**: an escaped space does not start a word (test).
- The PPTX shape name joined the broken rows without a space — **fixed** (the command on one line).
- A hint was not put through `oneLine` in the description — **fixed**.
- The frame's x is `snap4(x0)` while the content starts at `x0` — not changed: the band's x is on the 4px grid in every layout today.

converged: no (one Major, fixed; round 2 below if needed)

# Round 2

Head 17b3f9ee. A fresh reviewer (Opus) ran 34 commands through `scanCommand` against real bash and `pwsh`, and checked the `descr` attribute
(`p:cNvPr`, escaped). The round-1 fixes are right and break no other case (escaped operators, `#` inside a word, quotes and slots).

Verdict: **Major 0, Minor 2, nits 3.**

- m1. A stop inside `"…"` hid an unclosed quote (`echo "abc $(date) more`, bash refuses it) — **fixed**: after a stop inside the quotes, no `"`
  at all after it is an unclosed quote. Tests for bash `$(`, a backtick and PowerShell.
- m2. More places start a comment: PowerShell after `,` `{` `}` `)` and right after a quoted word (`'x'#b`); bash after `)` `<` `>` — **fixed**
  (a word starts after `' ;&|(){},'` in PowerShell, `' ;&|()<>'` in bash, and in PowerShell right after a quote that opened a word). Tests.
- n1. A branch for spaces after the last unit was dead — **removed**.
- n2. The hints went to the copy targets and `descr` without `oneLine` — **fixed** (in the copy targets, which `descr` reads).
- n3. Spaces at the end count in the last word's width — not changed (only a command written to break it meets it).

converged: yes
