# PR #714 review (Opus, round 5)

Target: chore/label-guard @ c7da86be72971756fdc532bd52139e02aa7c9b3e

## Conclusion

The round-4 fixes work. I ran each one: `$VAR` paths inside `$( … )`, a quoted `-C` path with a space, a mention of the dictionary path in a body, and `gh api -F body=@file`. Every fix is also covered by a test: removing any one of them makes a test fail.

Two Majors remain:

- M1 is a regression from the m3 fix. The dictionary and allow-list files are now skipped everywhere. So if the dictionary file itself is passed as a body file, the guard lets the whole dictionary through with rc=0.
- M2 has been there since round 1. In a command that contains `gh` (or a git commit), any `-F <x>` counts as a body-file option, including `grep -F`. So `gh … | grep -F word` and `gh … | awk -F'\t'` are blocked with "could not read a body file".

No path prints a word. `build-dict.ts` prints counts only, writes the file with mode 0600, and I found nothing new in it.

Setup: dummy words only (`ダミー顧客台帳ゼータ`, `Zetaquix Dummy Ledger`). `HOME` is a temp dir, the dictionary sits at its default path under that temp `HOME`, and `LABEL_GUARD_ALLOW` and `TMPDIR` point into the temp dir. `hook "<cmd>"` means piping `{"tool_input":{"command":"<cmd>"},"cwd":<dir>}` into `node scripts/label-guard/check.ts --hook`. `$B` is a temp file that contains a word. `<dict>` is `~/.config/svg-diagram/private-labels.txt` under the temp `HOME`.

## Previous round

- M1: resolved. All of these give rc=2: `"$(cat $HOME/body.md)"`, `"$(cat "$HOME/body.md")"`, `"$(cat ${HOME}/body.md)"`, `"$(cat $TMPDIR/B.md)"` and `git commit -m "$(cat $TMPDIR/B.md)"`. The second part of the round-4 suggestion was not done: an unresolved `$`-token inside `$( … )` is still not counted as unread (m1).
- m1: resolved. `git -C "<dir with space>" commit -m "<word>"` gives rc=2, and so does `git -C '<dir with space>' commit -am ok` with the word in an untracked file. The same gap remains for `-c key="a b"` (m2).
- m2: not fixed, on purpose (PR body). A file named only inside a heredoc script is still not read. I accept this as Minor.
- m3: resolved. A body that mentions `~/.config/svg-diagram/private-labels.txt` gives rc=0 and prints nothing. The skip goes too far, though (M1).
- m4: not fixed, on purpose (PR body). Naming a large file is slow but stays under the timeout. I accept this.
- m5: resolved. `-F body=@$B`, `-F 'body=@$B'` and `-F body=@$TMPDIR/B.md` all give rc=2.

## Findings

### M1 (Major): passing the dictionary file as a body passes it whole (regression of the round-4 m3 fix)

- Evidence: `read` is seeded with `resolve(DICT)` and `resolve(ALLOW)`. `add()` returns early for them. In the explicit body-file loop, `find()` still succeeds, so the file is neither read nor counted as unread:
  - `gh issue create --title t --body-file <dict>` → rc=0. r4 target: rc=2.
  - `cat <dict> | gh gist create -` → rc=0.
  - `gh pr comment 1 --body "$(cat <dict>)"` → rc=0.
  - `gh pr comment 1 --body-file ~/.config/svg-diagram/./private-labels.txt` → rc=0.
- Why Major: an agent is unlikely to do this by accident. But this is the one file that holds every label. The guard now waves it through when it is the body, and no test covers this.
- Fix: skip the dictionary only where it is mentioned as text. In the body-file loop, and for unquoted tokens (`bare`) in the token loop, block instead: count the file as unread, or print a fixed "辞書そのものは送れません" line. Keep the skip for tokens that appear only inside quoted strings, which is the m3 case. Add a test: `--body-file <dict>` → rc=2.

### M2 (Major): `grep -F` / `awk -F` in a gh or git-commit command is taken for a body file (false block)

- Evidence: the `files` pattern matches `\s-F\s*<token>` anywhere in the command, whatever command `-F` belongs to. I ran these with this repo as `cwd`:
  - `gh run view 123 --log-failed | grep -F "Error:"` → rc=2, "本文のファイルを 1 件読めませんでした".
  - `gh pr view 714 --json files -q ".files[].path" | grep -F label` → rc=2.
  - `gh run list -L 5 | awk -F"\t" "{print \$3}"` → rc=2.
  - `gh pr list … | awk -F'\t' '{print $1}'` → rc=2 (2 unread).
  - `git diff --cached | grep -F TODO; git commit -m "fix: x"` → rc=2.
  - These pass only because the next word starts with `-`: `grep -F -n TODO` and `grep -nF TODO` give rc=0.
- Why Major: filtering gh output with `grep -F` or `awk -F` is a normal way to read CI logs and PR data. The block message tells the user to "create the file first", which points them the wrong way. This dates from round 1 (8006a9d1), so it is not a regression.
- Fix: count `-F <x>` (and `--file`) as a body file only in a sub-command whose first word is `gh` or `git`. For example, split `bare` on `|`, `;`, `&&` and `||` before matching. Or, when the `-F` value does not resolve and its segment does not start with `gh`/`git`, skip it. Add a test: `gh run view 1 --log-failed | grep -F x` → rc=0.
- Related, Minor: `gh pr create --template bug_report.md` and `gh repo create x --template owner/repo` are also blocked as unread. There `--template` names a template, not a file in `cwd`. Both are rare in this repo.

### m1 (Minor): a `$VAR` that the hook cannot resolve inside `$( … )` still passes silently

- Evidence: `X=$HOME; gh pr comment 1 --body "$(cat $X/body.md)"` → rc=0. `gh pr comment 1 --body "$(cat $NOPE/body.md)"` → rc=0. `"$(cat ${TMPDIR:-/tmp}/B.md)"` → rc=0, because `${VAR:-…}` is not expanded. The same form after `--body-file` blocks as unread.
- The README lists "変数に入れた本文" as not checked, so this is partly documented. It is Minor because the common forms (`$HOME`, `$TMPDIR`, `~`, literal paths) are caught.
- Fix, optional: inside `$( … )`, count a token that holds `$` or `/` and does not resolve as unread. This is the round-4 suggestion.

### m2 (Minor): `git -c key="a b" commit` is not triggered

- Evidence: `git -c user.name="A B" commit -m '<word>'` → rc=0. `\S+` stops at the space inside the value, so `isGit` fails and not even the command text is checked. `git --git-dir="<path>" commit` works (rc=2). This form is rare.
- Fix: use `(?:"[^"]*"|'[^']*'|[^\s"']*(?:"[^"]*"|'[^']*')?)` for option values, or match `\bgit\b[^|;&\n]*\s(?:commit|merge|…)\b`.

## build-dict.ts (re-read)

Nothing new at Major or above. It prints only `files= parse_errors= candidates= words=`. The output file is 0600: it is written with `mode`, then `chmod` covers an existing 0644 file. JSON parse errors are counted, and their messages are never printed. I checked with a temp `HOME` and repo: `\u` escapes are decoded, and an apostrophe in a comment does not break extraction on the next line. One note that the spec intends: a single ASCII word (no space) never enters the dictionary, even when it is a client name, so an English one-word name is not guarded. The README says so ("空白を含む 12 文字以上でない英語").

## CI

`gh pr checks 714` at c7da86be: `golden (examples/out)` and `ooxml-xsd` pass. `test (1/3)`, `test (2/3)` and `test (3/3)` are pending. Locally, `node --test test/label-guard.test.ts` gives 15/15 passing.

I ran these hand mutations and did not commit them. Each one fails 1 test:
- Not expanding `$VAR` before tokenizing.
- Dropping the quoted `-C` alternative in `isGit`.
- Not skipping DICT/ALLOW.
- Dropping `@` from the token delimiters.
- Removing the `/dev/` skip.

No test covers M1 or M2.

## Verdict

converged: no (Blocker 0 / Major 2 / Minor 2 / nit 0)
