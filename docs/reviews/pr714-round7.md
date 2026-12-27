# PR #714 review (Opus, round 7)

Target: chore/label-guard @ ef07ec6a47e3f4d570b5fec3f541d81506f4eef5

## Conclusion

The round-6 fixes work, and each has a test. Quoted file arguments are read again: `cat "b.md" | gh … -F -`, `gh gist create "b.md"`, `gh api -F 'body=@b.md'` and `sh -c 'cat b.md | gh … -F -'` all give rc=2. A quoted dictionary path used as an argument gives rc=2 with the fixed message. Prose in a quoted body that shows `gh … --body-file x` no longer blocks.

Every leak case from rounds 1–6 that I re-ran still gives rc=2. No path prints a word. The common commands in this repo's workflow pass. I found no Blocker or Major. Two Minors remain, and both predate round 6: a body passed in single quotes with `'\''` escapes can false-block, and a `cat "<path with a space>"` body is not read.

Setup: dummy words only (`ダミー顧客台帳ゼータ`, `Zetaquix Dummy Ledger`, and `ホゲモゲ未使用語テスト` for the false-block runs). `HOME` and `TMPDIR` are temp dirs. The dictionary sits at its default path under the temp `HOME`. For the false-block runs, `label-sources.txt`, `public-bodies.txt` and the allowlist also exist there, so the "used as an argument" check has real targets. `hook "<cmd>"` means piping `{"tool_input":{"command":"<cmd>"},"cwd":<dir>}` into `check.ts --hook`. `b.md` is a temp file in `cwd` that holds a word. "old" means `check.ts` at an earlier commit of this branch, run the same way.

## Previous round

- M1: resolved. All the round-6 evidence commands now give rc=2: `cat "b.md" | gh pr comment 1 --body-file -`, `cat "$TMPDIR/B.md" | … -F -`, `cat 'b.md' | gh issue create -F -`, `sed "s/x/y/" "b.md" | …`, `gh gist create "b.md"` / `"$TMPDIR/B.md"`, `gh api -F 'body=@b.md'`, `-F "body=@$TMPDIR/B.md"`, `--field "body=@b.md"`, `--input "b.md"` and `sh -c 'cat b.md | gh … -F -'`. The file's id and `b.md:1` are shown. `cat "$HOME/.config/svg-diagram/private-labels.txt" | gh gist create -`, `"${HOME}/…"`, `~/…` and `gh gist create "$HOME/…"` give rc=2 with "辞書・許可リスト…", and no id. Tests cover these.
- m1: resolved. `gh pr comment --body "… | gh pr create --body-file new.md … git commit -F msg.txt; then < x.md"` and a multi-line `git commit -m "… gh api -F body=@q.md"` give rc=0. `docs/reviews/pr714-round1..6.md` and the PR body, passed with `--body "…"`, `git commit -m "…"` and a heredoc, all give rc=0 (at 195542ae, the double-quoted forms of rounds 1–4 and 6 gave rc=2). `sh -c 'gh … --body-file nope.md'` still blocks as unread. A test covers this.

## Findings

### m1 (Minor): a body in single quotes with `'\''` escapes can false-block

- Evidence: with this repo as `cwd`, `gh pr comment 714 --body '<text>'`, where each `'` in the text is written `'\''`, gives rc=2 "本文のファイルを N 件読めませんでした" for `docs/reviews/pr714-round1..6.md` (N = 15, 6, 10, 2, 2, 2). A minimal case: `gh pr comment 714 --body 'It doesn'\''t block now; gh pr create --body-file body.md works.'`. The same text in double quotes, in a heredoc or in `git commit -m "…"` gives rc=0. A single-quoted body with no apostrophe gives rc=0, and so does the PR body.
- Why: `shellArgs` matches `'[^']*'` and does not treat a backslash-escaped `\'` outside quotes as one character. After the first `'\''`, the quote pairing is shifted, so the rest of the body counts as bare text. The body-file loop then takes a line or a `;` segment that starts with `gh`/`git` and holds `--body-file x`, `-F x` or `< x` for a command.
- Not a regression: c7da86be and 195542ae block the same inputs. No leak comes from this: the command text is always checked, and named files are read whatever the quoting.
- Why Minor: it needs an English body in single quotes, an apostrophe, and a line or segment that starts with `gh`/`git` and names a file that does not exist. Agents in this repo pass bodies in heredocs. The message ("create the file first") misleads the user, though.
- Fix: in `shellArgs`, match `\\.` before the quote alternatives and leave it unchanged (`/\\.|"(?:[^"\\]|\\.)*"|'[^']*'/g`, with the callback returning a `\\.` match as is). Add the minimal case above as an rc=0 test.

### m2 (Minor): `cat "<path with a space>" | gh … -F -` is not read

- Evidence: with `my body.md` holding a word, `cat "my body.md" | gh pr comment 1 -F -`, `gh pr comment 1 --body "$(cat "my body.md")"` and `"$(cat my\ body.md)"` give rc=0. `--body-file "my body.md"` gives rc=2.
- Why: `words()` splits quoted strings on whitespace too, so the path is looked up as `my` and `body.md`. The body-file loop handles a quoted token as a whole, but a `cat` argument only goes through `words()`.
- Not a regression: cab71e2f (round 3), c7da86be and 195542ae also give rc=0.
- Why Minor: a body file whose path holds a space is rare in agent workflows (temp files and the scratchpad have no spaces). It is a silent pass, though, so it is worth a line in README's "検査しないもの" or a small fix: also try each whole quoted string with `find()`, as you already do for those with no space.

## Re-run of earlier leak cases (all rc=2, no word printed)

`"$(< b.md)"`, `"$(sed -n 1p b.md)"`, `"$(cat "b.md")"`, `` "`cat b.md`" ``, `cat b.md | gh … --body-file -`, `sh -c 'gh … --body-file b.md'`, `bash -c "gh … --body <word>"`, `bash -c "gh … --body-file b.md"`, `"$(cat $HOME/body.md)"`, `${HOME}`, `--body-file "$HOME/body.md"`, `--body-file $TMPDIR/B.md`, `gh api -F body=@b.md`, `-f body="$(cat b.md)"`, `-f body="<word>"`, `-Fb.md`, `--body-file=b.md`, `--body-file - < b.md` and `< "b.md"`, `cd '<dir with space>' && … --body-file c.md`, `gh release create --notes-file "b.md"`, `--body-file="b.md"`, `--body-file nope.md` (unread), a word split over lines in a heredoc body, ASCII case, spacing and full-width variants, and `gh pr review -b`, `gh pr edit --body`.

git, in a temp repo: `git commit -F b.md`, `git add -A && git commit -m ok` (untracked file), `git -C <repo> commit`, `cd <repo> && git commit`, `git -c user.name="A B" commit`, `git --no-pager commit`, `git merge -m ok x`, a word in an untracked file's name (shown as `ファイル名`), and a word wrapped over lines in a heredoc `-m`. `--staged` (rc=1, `s.txt:1`) and `--file` (rc=1, `m.txt:1`) also work.

## Common commands (no false block)

With this repo as `cwd`, these give rc=0: `gh pr checks 714`, `gh pr view 714 --json body,title -q .body`, `gh pr list`, `gh api … -F per_page=100 --paginate`, `gh api graphql -F query=@q.graphql`, `gh api … -f body='LGTM, thanks!'`, `gh run view 1 --log-failed | grep -F -e "Error" | head`, `git add <file> && git commit -m '…' -m 'Co-Authored-By: …'`, a heredoc `git commit -m "$(cat <<'EOF' … Co-Authored-By … EOF)"`, a heredoc `gh pr create --body` with an apostrophe and the Claude Code footer, `gh pr create --body '<markdown with backticks>'`, `gh pr comment --body "… \`path\` …"`, `gh pr review --comment -b '…'`, `gh pr edit --add-label`, `gh pr merge --squash`, `gh pr checkout 714 && git pull --no-rebase origin chore/label-guard`, `gh issue comment --body "… it's …"` and `git diff -- merge.ts`. `README`'s new section and the PR body, passed as a body, also give rc=0.

## CI and tests

`gh pr checks 714` at ef07ec6a: `golden (examples/out)` and `ooxml-xsd` pass. `test (1/3)`, `test (2/3)` and `test (3/3)` are still running. Locally, `node --test test/label-guard.test.ts` passes 16/16 (with a temp `HOME`). I ran four hand mutations on the round-6 fix, and each one fails at least one test: scanning only `bare` for file words, running the body-file loop over every quoted string again, dropping the no-space quoted strings from the argument words, and removing the dictionary-argument block.

## Verdict

converged: yes (Blocker 0 / Major 0 / Minor 2 / nit 0)
