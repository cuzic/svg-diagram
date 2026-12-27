# PR #714 review (Opus, round 1)

Target: chore/label-guard @ f657bc42db095be1dee17750e3578c86c317a39b

## Conclusion

The building blocks are sound. NFKC matching, the id-only output on the hit path, the 0600 dictionary file, the fail-open behaviour with no dictionary and the exit-2 hook contract all behave as specified. The wiring into Claude Code's PreToolUse input (`tool_input.command`, `cwd`) is correct. The main gap is the hook's view of a commit. It runs before the Bash command, so in the usual `git add … && git commit -m …` the files being committed are not staged yet and are never checked. Beyond that, the command detection is a narrow regex: several common forms and other public-body `gh` subcommands skip the check entirely, including the command text. Labels are matched only as whole strings, and path names are neither checked nor kept out of the output. Performance is fine: 8,000 words against an 18k-line staged diff took 2.5 s.

All reproductions below use dummy words (`ダミー顧客台帳ゼータ`, `Zetaquix Dummy Ledger`) in temp dirs, with `LABEL_GUARD_DICT` / `LABEL_GUARD_ALLOW` pointing there. `hook "<cmd>"` means piping `{"tool_input":{"command":"<cmd>"},"cwd":"$T/repo"}` into `node scripts/label-guard/check.ts --hook`.

## Previous round

(none)

## Findings

### B1 (Blocker): `git add … && git commit …` in one Bash call never checks the files being committed

- Evidence: `echo ダミー顧客台帳ゼータ > repo/new.md; hook "git add new.md && git commit -m ok"` → rc=0. The same happens with `git add -A && git commit -m ok`. PreToolUse runs before the command, so `git diff --cached` (check.ts:79) does not contain the files that the same command stages. This is the normal way Claude Code commits, so the staged-diff check does nothing in the main path. The `.githooks/pre-commit` would catch it, but it is opt-in. The test (label-guard.test.ts:110) only stages in a separate step.
- Fix: when the command contains `git add` (or `-a`), also check `git diff -U0` and the contents of untracked, non-ignored files (`git ls-files -o --exclude-standard`). Or make the hook also enable or require `core.hooksPath=.githooks`. Then add a test for `git add x && git commit -m ok`.

### M1 (Major): `git commit` forms that the regex misses skip every check, including the `-m` text

- Evidence: check.ts:64-66 returns `[]` unless `git ((-C|-c) \S+)* commit` matches. Each of these returns rc=0 with the dummy label in `-m`: `git --no-pager commit -m '<w>'`, `git -P commit -m '<w>'`, and `git -C "<dir with space>" commit -m '<w>'` (`\S+` breaks on the quoted space). `git merge -m '<w>'` also creates a commit message and is not covered.
- Fix: trigger on any command that contains both `\bgit\b` and `\b(commit|merge|tag|revert)\b`; over-blocking is the safe side. Leave the `-C`/staged-diff extraction best-effort.

### M2 (Major): other `gh` subcommands that publish text are not checked

- Evidence: check.ts:65 only matches `gh (pr|issue) (create|edit|comment)` with nothing between `gh` and `pr`. These all return rc=0 with the label in the body: `gh pr review 1 --comment --body '<w>'`, `gh pr merge 1 --squash --body '<w>'`, `gh pr close 1 --comment '<w>'`, `gh issue close 1 --comment '<w>'`, `gh release create v1 --notes '<w>'`, `gh -R o/r pr create --body '<w>'`. `gh pr review` is how review agents post in this repo.
- Fix: match `\bgh\b` together with any of `pr|issue|release` and check the whole command text. Excluding `gh api` is a spec decision, but say so in the README.

### M3 (Major): body files and staged diffs are looked up from the wrong place or skipped

- Evidence: (a) `cd <other repo> && git commit -m ok`, where the other repo has a staged label: rc=0. The diff is taken from the hook's `cwd` (check.ts:77-79), not from the directory after `cd`. This matters because this repo works across many worktrees. (b) `cd <dir> && gh pr create --body-file b.md` → rc=0 (the file is resolved against the old cwd and silently skipped). (c) Also rc=0: `--body-file ~/x.md`, `--body-file $B`, `git commit -F<file>` (attached form), and `--body "$(cat b.md)"`. Unreadable files are dropped by the empty `catch {}` (check.ts:73).
- Fix: track a leading `cd <dir> &&` for cwd and expand `~` and `$VAR` from `process.env`. When a referenced body file cannot be read, fail closed with exit 2 and a message (without the path text) instead of skipping it. Also read files named in `$(cat <file>)`.

### M4 (Major): whole-label matching misses a leaked part of a label

- Evidence: build-dict with dummy sources `box('ゼータ商事 受注システム')` and `box('ゼータ商事の顧客台帳')`, plus a public repo containing `受注システム` and `顧客台帳`. Both labels are kept (correct: `ゼータ商事` is the novel chunk). But `--file` on `ゼータ商事の受注システムの件` or `ゼータ商事 顧客` → rc=0. The private part is exactly the novel chunk that build-dict.ts:119 already finds, but only whole labels are stored, so a commit that mentions the customer name in a different phrase passes.
- Fix: also write the novel chunks of 4 or more characters (the `!isPublic(c)` chunks) to the dictionary. This also covers paraphrased leaks.

### M5 (Major): file names are not checked, and they are echoed in the output

- Evidence: in a temp repo, staging `ダミー顧客台帳ゼータ.md` (content `x`) and `Zetaquix Dummy Ledger notes.md` (content `hi`), then running `--staged` → rc=0. The label goes public as a path. A file `Zetaquix Dummy Ledger 2.md` whose content hits is reported as `… が Zetaquix Dummy Ledger 2.md\t:1 にあります`, which prints the dictionary word to stderr. Causes: the `+++` header is used only as a location (check.ts:45, 47), and git's trailing tab is left in the name. The same applies to `--file <path>` and `--body-file` locations.
- Fix: check the `+++ b/` path, or better `git diff --cached --name-only -z` with `core.quotePath=false`, as text. In locations, print a path only if it contains no dictionary word, otherwise print its id.

### M6 (Major): malformed hook input prints the word and fails open

- Evidence: `printf '{"tool_input":{"command":"gh pr create --body <w>"' | node check.ts --hook` → uncaught `SyntaxError` with a stack trace, rc=1. Node's JSON error text includes a snippet of the input, so the word appeared on stderr (grep count 1). Exit 1 does not block in Claude Code. The spec says the word is never printed, "例外のメッセージ" (exception messages) included.
- Fix: wrap `main` in try/catch, print a fixed message with no `err.message`, and exit 2 in `--hook` mode (1 otherwise).

### m1 (Minor): matching is case- and whitespace-sensitive for ASCII labels

- Evidence: dictionary `Zetaquix Dummy Ledger`: the body `zetaquix dummy ledger` → rc=0, and `Zetaquix  Dummy Ledger` (two spaces) → rc=0. A line-wrapped label in a markdown body also misses, because matching is per line.
- Fix: lowercase and collapse whitespace on both sides before `includes`.

### m2 (Minor): tests do not cover several key paths

- Evidence: these mutations all left the 7 tests passing: dropping the `-a` working-tree diff (check.ts:80), ignoring `-C` (check.ts:78), dropping `mode: 0o600` and `chmodSync`, skipping `git log` in the public text (build-dict.ts:84), dropping `-F`/`--file` from the body-file regex, and dropping `.spec.json`. Also untested: `git commit -F`, heredoc bodies, and the "nothing printed" check on the hook's git-commit path.
- Fix: add one assertion each for `git commit -am`, `git -C dir commit`, `-F file`, the mode bits (`statSync(out).mode & 0o777`), and a word excluded only through a commit message.

### m3 (Minor): the README does not describe the PR's own exclusion rule

- Evidence: the README section says words "already in tracked files" are excluded. In fact the rule is the novel-chunk rule, and the public text includes commit messages. It also does not say that `git push`, `gh api` and the bodies listed in M2 are not checked, or that the hook only works when the checkout has the script (the PR's open question).
- Fix: one sentence each in the README section.

### n1 (nit): build-dict's `.ts` string extraction mangles escapes

- Evidence: `'\u30BC\u30FC\u30BFX社'` becomes the dictionary word `u30BCu30FCu30BFX社` (build-dict.ts:40), and `\\n` is turned into a newline.
- Fix: decode `\uXXXX` / `\u{…}` before the generic unescape.

## CI

`gh pr checks 714` at the head above: all 5 checks pass (test 1/3, 2/3, 3/3, golden, ooxml-xsd). The new tests pass locally (7/7).

## Verdict

converged: no (Blocker 1 / Major 6 / Minor 3 / nit 1)
