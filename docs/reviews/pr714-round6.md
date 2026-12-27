# PR #714 review (Opus, round 6)

Target: chore/label-guard @ 195542ae41f77c9d0fa73f2c42770974a4025505

## Conclusion

The round-5 fixes work, and each has a test. Passing the dictionary as a body now blocks with a fixed message and prints no id. `grep -F` and `awk -F` after `|` no longer block. `git -c key="a b" commit` is now checked.

The round-5 change made the token loop skip quoted strings outside `$( … )`, and that caused one new Major. A file named as a quoted argument is no longer read. So `cat "b.md" | gh … -F -`, `gh gist create "b.md"` and `gh api … -F 'body=@b.md'` all pass with rc=0. The same goes for `cat "$HOME/.config/svg-diagram/private-labels.txt" | gh gist create -`, which sends the whole dictionary. Every one of these gave rc=2 at c7da86be (round 5). There is also one new Minor: prose in a quoted body is now taken for a command.

No path prints a word. The common commands in this repo's workflow pass.

Setup: dummy words only (`ダミー顧客台帳ゼータ`, `Zetaquix Dummy Ledger`, and `クワゾロ未使用語ダミー` for the false-block runs). `HOME` and `TMPDIR` are temp dirs. The dictionary sits at its default path under the temp `HOME`, or `LABEL_GUARD_DICT` points at a temp file. `hook "<cmd>"` means piping `{"tool_input":{"command":"<cmd>"},"cwd":<dir>}` into `check.ts --hook`. `b.md` is a temp file in `cwd` that holds a word. "old" means `check.ts` at c7da86be, run the same way.

## Previous round

- M1: resolved. `--body-file <dict>`, `-F <dict>`, `--body-file ~/.config/svg-diagram/./private-labels.txt`, `cat <dict> | gh gist create -`, `"$(cat <dict>)"`, `"$(< <dict>)"`, `"$(cat $HOME/…/private-labels.txt)"` and `gh api -F body=@<dict>` all give rc=2 with "辞書か許可リスト…", and none prints an id. A body that only mentions the path in prose gives rc=0. The token-loop change behind this fix has a gap: a quoted path is not read (new M1).
- M2: resolved. `gh run view … | grep -F "Error:"`, `gh pr view … | grep -F label`, `awk -F"\t"`, `awk -F'\t'` and `git diff --cached | grep -F TODO; git commit -m …` all give rc=0. Tests cover them.
- m1: not fixed, on purpose (PR body). I accept this as Minor, and do not count it again.
- m2: resolved. `git -c user.name="A B" commit -m '<word>'` and `git -c 'user.name=A B' commit …` give rc=2. A test covers this.

## Findings

### M1 (Major): a quoted file argument outside `$( … )` is no longer read (regression from the round-5 M1 fix)

- Evidence: these give rc=0 now and rc=2 at c7da86be.
  - `cat "b.md" | gh pr comment 1 --body-file -`
  - `cat "$TMPDIR/B.md" | gh pr comment 1 -F -`
  - `cat 'b.md' | gh issue create -t x -F -`
  - `sed "s/x/y/" "b.md" | gh pr comment 1 -F -`
  - `gh gist create "b.md"`, `gh gist create "$TMPDIR/B.md"`
  - `gh api … -F 'body=@b.md'`, `-F "body=@$TMPDIR/B.md"`, `--field "body=@b.md"` and `--input "b.md"`. The unquoted forms still give rc=2. Round-4 m5 checked `-F 'body=@$B'`, and that case now passes again.
  - `sh -c 'cat b.md | gh pr comment 1 -F -'`. The file is unquoted inside the script, but the script is a quoted string.
  - `cat "$HOME/.config/svg-diagram/private-labels.txt" | gh gist create -` and `gh gist create "$HOME/.config/svg-diagram/private-labels.txt"`: the whole dictionary passes with rc=0. Without the quotes, both give rc=2.
- Why: the token loop scans `bare`, where each quoted string is a `\0n\0` placeholder that is then turned into a space, plus the `$( … )` and backtick bodies. A quoted word that is a whole argument is never seen. The body-file loop does not help either. It skips `body=@…` as a gh api field, and quoted text only counts there when it starts with `gh`/`git`.
- Why Major: an agent quotes paths often (`"$TMPDIR/body.md"`, paths with `$VAR`), and `cat "<file>" | gh … -F -` is one of the round-3 M2 forms. This is a realistic input that silently passes, and no test covers the quoted form.
- Fix: in the token loop, also scan each quoted string that holds no whitespace once `$VAR` is expanded. That is a path-like word, and the prose mentions that round-4 m3 meant to skip all have spaces. Also scan, as script text, each quoted string that the body-file loop already treats as a gh/git segment (the `sh -c '…'` case). Split on `=@` as now. Add tests: `cat "b.md" | gh … -F -`, `gh api -F 'body=@b.md'` and `cat "<dict>" | gh gist create -` → rc=2.

### m1 (Minor): prose in a quoted body is taken for a command (false block, regression)

- Evidence: the body-file loop now also runs over every quoted string, split on `;`, `&`, `|` and newlines. In a body or message passed directly in quotes, a piece of prose that starts with `gh`/`git` and has `--body-file x`, `-F x` or `< x` after it counts as an unread body file. I made a dictionary of one unused dummy word, ran `gh pr comment 714 --body "<text>"` and `git commit -m "<text>"` with this repo as `cwd`, and used `docs/reviews/pr714-round1..4.md` as the text. Both forms block with rc=2, "本文のファイルを 5 / 6 / 1 / 1 件読めませんでした". Old: rc=0. One trigger in round 3 is the segment ` gh pr create --body-file new.md`, after a `|` in the prose.
- Not affected: heredoc bodies (`--body "$(cat <<'EOF' … EOF)"`), because `noHeredocs` runs first; `--body-file`; and this PR's own body passed in quotes (rc=0).
- Why Minor: a body that describes gh/git commands, passed as a literal quoted string instead of a heredoc or file, is uncommon. The message ("create the file first") misleads the user, though.
- Fix: run the body-file loop over a quoted string only when it is a script argument, for example when it follows `-c` in `bare` (`sh -c`, `bash -c`). Or skip quoted strings that hold a newline and do not start with gh/git.

## Common commands (no false block)

These give rc=0 with this repo as `cwd`: `gh pr checks 714`, `gh pr view 714 --json body -q .body`, `gh api … -F per_page=100 --paginate`, `gh api graphql -F query=@q.graphql`, `gh api graphql -f query="…"`, `gh run view 1 --log-failed | grep -F -e "Error" | head`, `git commit -m '…'`, `git add <file> && git commit -m …`, `gh pr create --title t --body "$(cat <<'EOF' … gh pr create --body-file x.md … git commit -F msg.txt … EOF)"`, `gh pr merge --squash --subject x --body y`, `gh pr review -b …`, `gh workflow run ci.yml -f ref=main`, `gh secret set X < /dev/null`, `git commit --amend --no-edit` and `gh pr create --fill`.

These earlier leak cases still give rc=2: `"$(< b.md)"`, `"$(sed -n 1p b.md)"`, `"$(cat "b.md")"`, `` "`cat b.md`" ``, `cat b.md | gh … --body-file -`, `sh -c 'gh … --body-file b.md'`, `sh -c 'gh … --body-file nope.md'` (unread), `bash -c "gh … --body <word>"`, `bash -c "gh … --body-file b.md"`, `"$(cat $HOME/body.md)"`, `${HOME}`, `"$HOME/…"`, `$TMPDIR`, `gh api -F body=@b.md` (unquoted), `-f body="$(cat b.md)"`, `-Fb.md`, `--body-file=b.md`, `< b.md`, `< "b.md"`, `cd '<dir with space>' && … --body-file b.md`, `git commit -F b.md`, `git commit -F "b.md"`, `--file="b.md"`, `--notes-file "b.md"`, a word split over lines in a heredoc body, and ASCII case and spacing variants.

## CI

`gh pr checks 714` at 195542ae: `golden (examples/out)` and `ooxml-xsd` pass. `test (1/3)`, `test (2/3)` and `test (3/3)` are pending. Locally, `node --test test/label-guard.test.ts` passes 15/15. The tests added in round 5 cover the round-5 M1, M2 and m2 fixes. No test uses a quoted file argument outside `$( … )`, which is why M1 went unnoticed. I ran no hand mutations this round. The fix diff is small, and the behavior runs above show what is covered.

## Verdict

converged: no (Blocker 0 / Major 1 / Minor 1 / nit 0)
