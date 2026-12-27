# PR #714 review (Opus, round 2)

Target: chore/label-guard @ 8006a9d10ddad028331500f899035d6b18497dbe

## Conclusion

All round-1 findings are fixed, and I confirmed each one by running it. No path prints a word: hits, masked paths, the unreadable-file message and the exception handler all print ids, positions or fixed text only. Two new problems remain, both caused by the round-1 fixes. (1) The file-argument scan runs over the whole command text, including quoted messages and heredoc bodies. With the new fail-closed rule, every `<`, `-F` or `--file` in a message counts as an unreadable body file. So the hook blocks the repo's standard commit, because the required `Co-Authored-By: … <noreply@anthropic.com>` trailer contains `<`. It also blocks about a third of normal PR bodies. (2) The worktree check fails open with no message when the change set is large. A `RangeError` from `push(...spread)` is swallowed by the `catch {}` that is meant only for "not a git work tree".

All reproductions use dummy words (`ダミー顧客台帳ゼータ`, `Zetaquix Dummy Ledger`) in temp dirs, with `LABEL_GUARD_DICT` / `LABEL_GUARD_ALLOW` pointing there. build-dict was run only with `HOME` set to a temp dir. `hook "<cmd>"` means piping `{"tool_input":{"command":"<cmd>"},"cwd":"$T/repo"}` into `node scripts/label-guard/check.ts --hook`.

## Previous round

- B1: resolved. `git add new.md && git commit -m ok` and `git add -A && git commit -m ok` with the word in an untracked file → rc=2, `new.md:1`.
- M1: resolved. `git --no-pager commit -m '<w in other case/spacing>'`, `git -C "<dir with space>" commit` (staged word there) and `git merge -m '<w>'` → rc=2.
- M2: resolved. `gh pr review --comment --body`, `gh pr merge --body`, `gh pr close --comment`, `gh release create --notes` and `gh -R o/r pr create --body` with the word → rc=2.
- M3: resolved. `cd <other repo> && git commit`, `cd <dir> && gh pr create --body-file b.md`, `--body-file ~/x.md`, `--body-file $B`, `git commit -F<file>` and `--body "$(cat <file>)"` → rc=2. A missing body file → rc=2. The fail-closed rule causes the new M1 below.
- M4: resolved. build-dict on `box('ゼータ商事 受注システム')` / `box('ゼータ商事の顧客台帳')`, with a public repo that contains `受注システム 顧客台帳`, now also writes `ゼータ商事`. `--file` on `ゼータ商事の受注システムの件` and `ゼータ商事 顧客` → rc=1.
- M5: resolved. Staged `Zetaquix Dummy Ledger notes.md` (content `hi`) → rc=1 at `ファイル名`. Staged `Zetaquix Dummy Ledger 2.md` with the word in its content prints `(伏せた名前):1`. The word appears 0 times in stderr. `--file` on that path is masked too.
- M6: resolved. Truncated JSON with the word → rc=2, fixed message, the word appears 0 times in the output.
- m1: partly resolved. `zetaquix   DUMMY<TAB>ledger` → rc=1. A label wrapped across two lines still passes (see m2 below).
- m2: resolved for the listed mutations (tests now cover `-am`, `-C`, `-F`, 0600, the git-log public text and `.spec.json`). New survivors are listed in m3 below.
- m3: resolved. The README describes the novel-run rule, the public text (tracked files, commit messages, `--public`) and what is not checked.
- n1: resolved. `'\u30BC\u30FC\u30BFX社'` becomes `ゼータX社`, and the test asserts it.

## Findings

### M1 (Major): `<`, `-F` and `--file` inside message text are read as body files, so common commits and PR bodies are blocked

- Evidence: the `files` regex (check.ts:121-124) runs over the whole command, quoted strings and heredoc bodies included. Every match that does not resolve to a regular file increments `unread`, and the hook exits 2 with "本文のファイルを N 件読めませんでした". Each of these returns rc=2 with no dictionary word present:
  - the repo's standard commit: `git commit -m "$(cat <<'EOF' … Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com> EOF)"`, and the same trailer passed with `-m '…'`.
  - `gh pr create --body-file - <<'EOF'` with a body that contains `<details>` or `--file <path>`. That is how PR bodies are normally posted, and this PR's own body contains `--file <path>`.
  - `git commit -m "fix: Map<string, number> の型"`, `gh pr create --body "use Array<string> here"`, `gh pr comment 1 --body "a <!-- hidden --> b"`.
  - `git commit -m 'use grep -F to match'`, `gh pr list --json number,additions --jq '.[] | select(.additions < 100)'`, `gh api … -F in_reply_to=123`, `gh pr diff 714 | grep -c '<svg'`, `--body-file /dev/stdin`.
  - Scale: on main, 31 of the last 100 PR bodies and 203 of the last 300 commit messages contain a match for this regex. Most commit matches come from the `<noreply@…>` trailer. This affects only a machine that has a dictionary, which is exactly the owner's. Once the hook blocks every commit, the likely response is to disable it. The message also tells the user to "create the file first", which does not apply here.
  - The tests have no negative case with `<` or `-F` in message text.
- Fix: before scanning for file arguments, remove heredoc bodies (`<<-?['"]?(\w+)['"]?` up to the line that is exactly the delimiter) and quoted strings, except when a quoted string is the argument of `--body-file`/`-F`/`--file`/`$(cat`. These texts are still checked as command text. Treat `<` as a redirect only when it is not inside quotes. Do not apply `-F` to `gh api` (there it means a field). Add tests for the heredoc commit with the trailer and for a `--body-file -` heredoc containing `<details>`; both must give rc=0.

### M2 (Major): a large working-tree change makes the git-commit check pass silently

- Evidence: in a temp repo with a commit, an untracked `hit.md` containing the word, and N untracked text files of 5,000 lines each: `hook "git commit -m ok"` → N=25: rc=2 (hit reported), N=30: rc=0 with no output. Cause: `texts.push(...worktreeTexts(d))` (check.ts:134) passes about 150k arguments, which throws `RangeError: Maximum call stack size exceeded`. The `catch {} // not a git work tree` swallows it, so the whole worktree check is skipped. The same happens per file at check.ts:94, where one untracked file under 1 MB with more than about 125k short lines is skipped silently. A git failure such as the 256 MB `maxBuffer` is swallowed the same way. Round 1 asked for fail-closed behaviour; this path is still fail-open. `--staged` is not affected, because it builds the array with array-literal spread.
- Fix: replace `push(...x)` with a loop or `concat`. Decide "not a git work tree" explicitly, with `git rev-parse --is-inside-work-tree` before calling `worktreeTexts`, and let every other error reach `main`'s catch, which exits 2. Add a test with one untracked file of about 200k one-character lines plus the word.

### m1 (Minor): hook cost grows with the change set and the trigger is broad

- Evidence: with an 8,000-word dictionary (the size the PR reports), `hook "git commit -m ok"` took 3.0 s over 20k untracked lines and 17.8 s over 120k lines. That is about 150 ms per 1k lines (every line is tested against every word). `isGit` fires on any command that contains `git` and `commit|merge|tag|revert|cherry-pick` anywhere, e.g. `git diff -- lib/merge.ts` or `git checkout -b feat/tag-x`, and each such command pays the full worktree scan. `.claude/settings.json` sets no `timeout`, and a timed-out hook does not block.
- Fix: test each normalised line once against a single alternation regex of escaped words, or at least skip lines that contain no word's first two characters. Match the subcommand as a token after `git` and its global options rather than anywhere in the command.

### m2 (Minor): a label wrapped across lines still passes (rest of round-1 m1)

- Evidence: a `--file` body of `Zetaquix Dummy` on line 1 and `Ledger` on line 2 → rc=0. Matching is per line (check.ts:155-161), so a hard-wrapped markdown body or commit message can carry a multi-word ASCII label.
- Fix: also match the whole text with newlines folded into the `\s+ → ' '` normalisation, and report the line where the match starts.

### m3 (Minor): test gaps, and limits that the README does not list

- Evidence: these mutations left all 9 tests passing: dropping the 1 MB cap for untracked files (check.ts:92), dropping the NUL (binary) skip (check.ts:94), and dropping `.toLowerCase()` of the public text in build-dict (build-dict.ts:115). Not checked and not listed in the README's "検査しないもの": untracked files over 1 MB, and binary files such as a generated `.pptx` or `.png`. Their text is compressed or drawn, so a label inside them can be committed.
- Fix: add one assertion for the 1 MB cap and one for the case-folded public text. Add "1 MB を超える追跡していないファイル、バイナリ(.pptx など)の中身" to the README list.

## CI

`gh pr checks 714` at the head above: `golden (examples/out)`, `ooxml-xsd` and `test (3/3)` pass. `test (2/3)` failed after 20 s, in the "Noto Sans JP for the edge entries" setup step. That step downloads fonts with curl before any test runs, so the failure is not caused by this PR; re-run it. `test (1/3)` was still running when this review was written. Locally, `node --test test/label-guard.test.ts` gives 9/9 passing.

## Verdict

converged: no (Blocker 0 / Major 2 / Minor 3 / nit 0)
