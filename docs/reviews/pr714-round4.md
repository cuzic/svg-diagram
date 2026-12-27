# PR #714 review (Opus, round 4)

Target: chore/label-guard @ cab71e2f681e15e7023dfd5778879dbde21d7e1f

## Conclusion

All five round-3 findings are fixed for the cases they listed. I checked each one by running it. Two small leftovers are listed below as m1 and m2.

The new "read every word in the command that names an existing file" rule has one leak, and it is a regression. Before this round, the exact form `$(cat $HOME/f)` was read. Now the tokenizer splits on `$`, so `$VAR` paths inside a command substitution are neither read nor counted as unread (M1). The trigger now runs on the raw command, and that broke one case from round 1: `git -C "a b" commit` (m1).

I found no false block on this repo's common commands, and no path prints a word. Naming a large file makes the hook slow, but it still stays well under the timeout.

Setup: dummy words only (`ダミー顧客台帳ゼータ`, `Zetaquix Dummy Ledger`). `LABEL_GUARD_DICT` and `LABEL_GUARD_ALLOW` point to temp files, and `HOME` is a temp dir. `hook "<cmd>"` means piping `{"tool_input":{"command":"<cmd>"},"cwd":<dir>}` into `node scripts/label-guard/check.ts --hook`. `$B` is a temp file that contains the word. "r3" means check.ts at cf579632, the round-3 target.

## Previous round

- M1: resolved. These all give rc=2: `bash -c "gh pr comment 1 --body '<word>'"`, `timeout 60 bash -c 'gh pr create … --body "<word>"'`, `sh -c 'gh pr comment 1 --body-file $B'`, `bash -c "git commit -m '<word>'"`, and the `# don't forget …` apostrophe case. There is one leftover: a body file named inside a heredoc script is not read (m2).
- M2: resolved. These all give rc=2: `"$(< $B)"`, `"$(cat $B | head -c 60000)"`, `"$(cat -- $B)"`, `"$(cat ok.md $B)"`, `"$(sed -n 1,50p $B)"`, `cat $B | gh pr create --body-file -`, and `cat $B > new.md && gh pr create --body-file new.md`. The new token rule introduces a different leak with `$VAR` paths (M1).
- m1: resolved. A `--body-file` with `ダミー顧客` on one line and `台帳ゼータ` on the next gives rc=2, reported as "複数行にまたがって".
- m2: resolved. `git commit -F /dev/stdin <<'EOF'`, `gh pr create --body-file /dev/stdin <<'EOF'` and `… | xargs -I{} grep -F -l TODO {}` all give rc=0.
- m3: resolved. The git-failure test and the `my msg.txt:1` assertion are present. All 15 tests pass.

## Findings

### M1 (Major): a `$VAR` path inside `$( … )` is neither read nor fails closed (regression)

- Evidence: the token loop splits `noHeredocs(cmd)` on `[\s;&|()<>"'`$=]`. A `$HOME/body.md` becomes the token `HOME/body.md`, which does not resolve, so the file is skipped silently. `expand()` already handles `$VAR`, but this loop never passes it a `$`. Results (`body.md` under the temp `HOME` contains the word):
  - `gh pr comment 1 --body "$(cat $HOME/body.md)"` → rc=0. r3: rc=2.
  - `gh pr comment 1 --body "$(cat "$HOME/body.md")"` → rc=0.
  - `gh pr comment 1 --body "$(cat ${HOME}/body.md)"` → rc=0.
  - The same happens for `$TMPDIR/…` and `$CLAUDE_PROJECT_DIR/…`, and for `git commit -m "$(cat $X/msg.md)"`.
  - For contrast, `--body-file "$HOME/body.md"` and `"$(cat ~/body.md)"` give rc=2.
- Why it matters: the PR body says `$VAR` is resolved (round-1 M3) and that unreadable body files block. An agent that writes the body to a temp file and passes it with `"$(cat $TMPDIR/x.md)"` leaks it with no message.
- Fix:
  - Split tokens without `$`, `{` and `}`, and pass each token through `expand` as `find` already does, so `$HOME/x` and `${HOME}/x` resolve.
  - Inside each `$( … )`, if a token contains `$` or `/` and does not resolve, count it as unread.
  - Add a test: `--body "$(cat $HOME/b.md)"` with `HOME` set to a temp dir → rc=2.

### m1 (Minor): `git -C "<dir with space>" commit` is not triggered, even with the word in the command (regression of round-1 M1)

- Evidence: `isGit` now runs on the raw command, and the `-C\s+\S+` part of its pattern cannot step over a quoted path with a space. So `hookTexts` returns no texts:
  - `git -C "$T/my dir" commit -m "<word>"` → rc=0. r3: rc=2.
  - `git -C '$T/my dir' commit -am ok` with the word in an untracked file → rc=0. r3: rc=2.
- These paths are rare here, so this is Minor. It is still a silent pass.
- Fix: in `isGit`, use `(?:"[^"]*"|'[^']*'|\S+)` for the option values.
- Test gap: changing `isGit` to test `bare` instead of `cmd` leaves all 15 tests passing. Only the `isGh` mutation is caught. Add `bash -c "git commit -m '<word>'"` → 2.

### m2 (Minor): a body file named inside a heredoc script is not read

- Evidence: both the file-argument loop and the token loop use `noHeredocs(cmd)`. The trigger and the command-text check now work, but a file is not read when its name appears only in the heredoc body:
  - `bash <<'EOF'` / `gh pr comment 1 --body-file $B` / `EOF` → rc=0.
  - `python3 - <<'EOF'` with `subprocess.run(['gh','pr','comment','1','--body-file','$B'])` → rc=0.
  - A word written in the heredoc itself is caught (rc=2).
- Fix: run the token loop on `cmd`, not on `noHeredocs(cmd)`. That loop only reads files that exist and never counts a file as unread, so reading more cannot cause a false "unread" block.

### m3 (Minor): naming the dictionary file in a body or commit message blocks, and lists one line per word

- Evidence: put the dictionary at its default path under a temp `HOME`. Then `gh pr comment 714 --body "辞書は ~/.config/svg-diagram/private-labels.txt に置く"` reads the dictionary itself and gives rc=2, with one `id=… が ~/.config/svg-diagram/private-labels.txt:<n>` line per word. With the real dictionary, that is thousands of stderr lines. No word is printed. Work on this guard, including this PR's own body, mentions that path.
- Fix: in `find` or `add`, skip `DICT` (and `ALLOW`).

### m4 (Minor): any file named in the command is scanned whole, which is slow for large files

- Evidence: I used an 8,000-word dummy dictionary with this repo as `cwd`.
  - `ls` → 0.10 s. `git commit -m x` → 0.13 s.
  - `git add README.md && git commit -m x` → 1.7 s. README.md is 500 KB.
  - `gh pr comment 714 --body 'updated README.md'` → 1.6 s. Here the body only mentions the file name, yet the whole file is scanned.
  - `git add README.md schema/spec.schema.json && git commit` → 4.7 s.
  - `git add` of all 252 `examples/out/*.svg` → 6.0 s.
- All of these stay under the 120 s timeout, and none blocks falsely. Each match pass runs twice (`whole` and `joined`) per word over every file named.
- Fix, optional: in the token loop, read only tokens inside `$( … )`, after `<`, or in a pipeline that feeds `gh`. Or use a lower size cap there than for explicit body files. Or note the cost in the README.

### m5 (Minor): `gh api … -F body=@file` is not read

- Evidence: `gh api repos/o/r/pulls/1/comments/2/replies -F body=@$B` → rc=0. The `k=v` value is skipped, and the token `@/path` does not resolve. `--input $B` and `-f body="$(cat $B)"` give rc=2.
- The spec leaves `gh api` out of scope, so this is Minor. Still, `-F body=@file` is the usual way to reply to a review comment, and the PR now claims to check every gh command.
- Fix: for `[\w.-]+=@<path>` tokens, read `<path>`.

## CI

`gh pr checks 714` at cab71e2f: `golden (examples/out)` and `ooxml-xsd` pass. `test (1/3)`, `test (2/3)` and `test (3/3)` are pending. Locally, `node --test test/label-guard.test.ts` gives 15/15 passing.

I ran these hand mutations and did not commit them:
- Dropping `joined` → 1 test fails.
- Testing `isGh` on `bare` → 1 test fails.
- Disabling the token-loop read → 1 test fails.
- Removing the `/dev/` skip → 1 test fails.
- Removing the `-` skip → 1 test fails.
- Testing `isGit` on `bare` → 0 tests fail (see m1).

## Verdict

converged: no (Blocker 0 / Major 1 / Minor 5 / nit 0)
