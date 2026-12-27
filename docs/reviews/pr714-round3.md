# PR #714 review (Opus, round 3)

Target: chore/label-guard @ cf5796327924832d5559c2e10746c852a6a05e3a

## Conclusion

All five round-2 findings are fixed, and I confirmed each one by running it. The standard heredoc commit with the `<noreply@…>` trailer and heredoc PR bodies that contain `<details>` now pass. A large change set is now checked and blocked. Hook cost is small (0.4 s for 120k untracked lines with an 8,000-word dictionary). No path prints a word.

The new quote masking still causes two leaks, and both are regressions from round 2:

1. The trigger (`isGit` / `isGh`) is tested on the masked text. A `gh` or `git commit` inside quotes is not checked at all, even when the word is written in the command itself. Examples: `bash -c "gh pr comment 1 --body '<word>'"`, or a stray apostrophe earlier in the command.
2. Inside double quotes, only the exact form `$(cat <file>)` is read. `"$(< f)"`, `"$(cat f | head …)"`, `"$(cat -- f)"` and `"$(sed … f)"` send the file to gh without reading it and without failing closed. Round 2 read most of these.

Reproduction setup: dummy words (`ダミー顧客台帳ゼータ`, `Zetaquix Dummy Ledger`) in temp dirs, with `LABEL_GUARD_DICT` / `LABEL_GUARD_ALLOW` pointing there, and `HOME` set to a temp dir. `hook "<cmd>"` means piping `{"tool_input":{"command":"<cmd>"},"cwd":"$T/repo"}` into `node scripts/label-guard/check.ts --hook`. `$B` is a temp file that contains the word. "old" means check.ts at c73d83dd (the round-2 target).

## Previous round

- M1: resolved. These all give rc=0: the heredoc commit with the `Co-Authored-By: … <noreply@anthropic.com>` trailer, the same trailer with `-m '…'`, `--body "$(cat <<'EOF' … <details> --file <path> Map<string, number> … EOF)"`, `-m "Map<string, number>"`, `--body 'a <!-- x --> b'`, `--jq 'select(.additions < 100)'`, `gh pr diff | grep -c '<svg'`, and `gh api … -F in_reply_to=123`. `/dev/stdin` still blocks (see m2).
- M2: resolved. 30 untracked files of 5,000 lines each plus `hit.md` → rc=2. A single untracked file of 200k lines with the word at the end → rc=2 at `one.txt:200001`. The fail-closed branch has no test (see m3).
- m1: resolved. With an 8,000-word dictionary, `git commit -m ok` takes 0.16 s over 20k untracked lines and 0.40 s over 120k. `git diff -- lib/merge.ts`, `git checkout -b feat/tag-x` and `git log --grep=merge` no longer trigger the work-tree scan. The hook timeout is 120.
- m2: resolved for ASCII: `Zetaquix Dummy` / `Ledger` on two lines → rc=2, "複数行にまたがって". A Japanese label wrapped across lines still passes (see m1).
- m3: resolved. The README lists untracked files over 1 MB and binaries. A case-folded public-text test was added. The NUL-skip mutation still survives; I accept that.

## Findings

### M1 (Major): the trigger is tested on quote-masked text, so `gh` / `git commit` inside quotes is not checked, even for words in the command itself (regression)

- Evidence: `isGit` and `isGh` run on `bare`, where every quoted string has been replaced by a placeholder. When the trigger does not match, `hookTexts` returns no texts, so the command text is not checked either. Each of these gives rc=0 and has the word in the command or in `$B`:
  - `bash -c "gh pr comment 1 --body '<word>'"` → rc=0. Old: rc=2.
  - `timeout 60 bash -c 'gh pr create --title t --body "<word>"'` → rc=0.
  - `sh -c 'gh pr comment 1 --body-file $B'` → rc=0. Old: rc=2.
  - `bash -c "git commit -m '<word>'"` → rc=0. Old: rc=2.
  - `bash <<'EOF'` / `gh pr comment 1 --body-file $B` / `EOF` → rc=0. Here the heredoc is masked.
  - A comment with an apostrophe before the command: `# don't forget the base` and then `gh pr create --title 'x' --body-file $B` → rc=0. The `'t … '` span hides the whole `gh` line.
  - `"git" commit -am ok` with the word in an untracked file → rc=0. This one is rare.
- Fix: decide the trigger on the unmasked command. Test `isGh` on `cmd`: it only adds a command-text check, which is cheap. Test `isGit` on `noHeredocs(cmd)` with the quote characters removed, not on `bare`. Keep `bare` only for extracting file and directory arguments. Add a test: `bash -c "gh pr comment 1 --body '<word>'"` → 2.

### M2 (Major): a body built by command substitution inside quotes, other than the exact form `$(cat f)`, is neither read nor fails closed (partly a regression)

- Evidence: inside double quotes, only `catFiles` sees the text, and it matches only `$(cat <one token>)`. Results:
  - `--body "$(< $B)"` → rc=0. Old: rc=2.
  - `--body "$(cat $B | head -c 60000)"` → rc=0. Old: rc=2.
  - `--body "$(cat -- $B)"` → rc=0.
  - `--body "$(cat ok.md $B)"` → rc=0.
  - `--body "$(sed -n 1,50p $B)"` → rc=0. Old: also 0.
  - Already present before this round: `cat $B | gh pr create --body-file -` → rc=0, because `-` is skipped even when stdin is a pipe. `cat $B > new.md && gh pr create --body-file new.md` → rc=0, because `written` skips `new.md` although its text is not in the command.
  - The PR states the rule as "読めない本文のファイルがあれば止める". These forms break that rule silently.
- Fix:
  - For every `$( … )` in `noHeredocs(cmd)`, quoted or not, other than a `cat <<` heredoc: read every token that resolves to an existing regular file. If none resolves, count it as unread. Reading too much is harmless.
  - Treat `--body-file -` and `-F -` as unread unless stdin comes from `<<`, `<<<` or `< f`.
  - Skip a `written` file only when its writer is a heredoc or here-string in the same command (`cat > f <<…`, `cat <<… > f`). Otherwise read the writer's file arguments.
  - Add tests: `"$(< f)"` and `cat f | gh … --body-file -` → 2.

### m1 (Minor): a Japanese label wrapped across lines still passes

- Evidence: a `--body-file` with `ダミー顧客` on line 1 and `台帳ゼータ` on line 2 → rc=0. The whole-text pass folds the newline into a space, so the joined text is `ダミー顧客 台帳ゼータ`, which does not contain the word. Japanese hard-wrapped Markdown joins lines without a space.
- Fix: for words without ASCII spaces, also match against the whole text with whitespace removed. Or add this case to the README's "検査しないもの".

### m2 (Minor): false blocks on `/dev/stdin` and option tokens after `-F`

- Evidence: `git commit -F /dev/stdin <<'EOF'` and `gh pr create --body-file /dev/stdin <<'EOF'` → rc=2 "読めませんでした", because `statSync(...).isFile()` is false for a character device. `gh pr diff 714 --name-only | xargs -I{} grep -F -l TODO {}` → rc=2, because `-l` is taken as the `-F` file.
- Fix: treat `/dev/stdin` like `-`. Ignore tokens that start with `-`.

### m3 (Minor): the fail-closed and quoted-path fixes have no test that pins them

- Evidence:
  - Mutation: wrapping `texts.concat(worktreeTexts(d))` in `try { … } catch {}`. This undoes round-2 M2's "other failures propagate". All 14 tests still pass.
  - Mutation: `arg()` returns the placeholder instead of the quoted text. All 14 tests still pass. The `git commit -F "…/my msg.txt"` test asserts only rc=2, and the command still blocks through the unread-file path. So it does not show that the file was read.
- Fix:
  - Add a test where git fails inside a work tree. For example, make HEAD a broken ref with `echo 'ref: refs/heads/x y' > .git/HEAD` or similar, then assert rc=2.
  - In the quoted-path test, assert that stderr contains `my msg.txt:1`.

## CI

`gh pr checks 714` at cf579632: `golden (examples/out)` and `ooxml-xsd` pass. `test (1/3)`, `test (2/3)` and `test (3/3)` were still pending when this review was written. Locally, `node --test test/label-guard.test.ts` gives 14/14 passing.

## Verdict

converged: no (Blocker 0 / Major 2 / Minor 3 / nit 0)
