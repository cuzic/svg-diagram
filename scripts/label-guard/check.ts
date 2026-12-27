#!/usr/bin/env node
// Fail when a word of the private label dictionary appears in a commit, a staged diff or a gh body.
// Usage: node scripts/label-guard/check.ts --staged | --file <path> | --hook (Claude Code PreToolUse JSON on stdin)
// Reports only the word's id (sha256 prefix) and position, never the word itself.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const CONFIG = join(homedir(), '.config', 'svg-diagram');
const DICT = process.env.LABEL_GUARD_DICT || join(CONFIG, 'private-labels.txt');
const ALLOW = process.env.LABEL_GUARD_ALLOW || join(CONFIG, 'private-labels-allow.txt');

type Text = { where: string; body: string };
type Word = { id: string; word: string };

const idOf = (w: string): string => createHash('sha256').update(w.normalize('NFKC')).digest('hex').slice(0, 10);
// Case- and spacing-insensitive, so ASCII labels match however they are typed.
const norm = (s: string): string => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ');

const readLines = (p: string): string[] =>
  existsSync(p)
    ? readFileSync(p, 'utf8')
        .split('\n')
        .map((l) => l.replace(/#.*/, '').trim())
        .filter(Boolean)
    : [];

function loadWords(): Word[] {
  const allow = new Set(readLines(ALLOW));
  return existsSync(DICT)
    ? readFileSync(DICT, 'utf8')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((w) => ({ id: idOf(w), word: norm(w) }))
        .filter((w) => !allow.has(w.id))
    : [];
}

const git = (cwd: string, args: string[]): string =>
  execFileSync('git', ['-C', cwd, '-c', 'core.quotePath=false', ...args], {
    encoding: 'utf8',
    maxBuffer: 1 << 28,
    stdio: ['ignore', 'pipe', 'ignore'],
  });

// Added lines of a unified diff, with "<file>:<new line>" positions.
function addedLines(diff: string): Text[] {
  const out: Text[] = [];
  let file = '';
  let line = 0;
  for (const l of diff.split('\n')) {
    if (l.startsWith('+++ ')) file = l.slice(4).replace(/^b\//, '').replace(/\t$/, '');
    else if (l.startsWith('@@')) line = Number(/\+(\d+)/.exec(l)?.[1] ?? 0);
    else if (l.startsWith('+')) out.push({ where: `${file}:${line++}`, body: l.slice(1) });
    else if (l.startsWith(' ')) line++;
  }
  return out;
}

const names = (list: string): Text[] =>
  list
    .split('\0')
    .filter(Boolean)
    .map((body) => ({ where: 'ファイル名', body }));

const fileText = (p: string, label = p): Text[] =>
  readFileSync(p, 'utf8')
    .split('\n')
    .map((body, i) => ({ where: `${label}:${i + 1}`, body }));

// concat, not push(...): a spread of a huge diff overflows the stack.
const stagedTexts = (cwd: string): Text[] =>
  names(git(cwd, ['diff', '--cached', '--name-only', '-z'])).concat(addedLines(git(cwd, ['diff', '--cached', '-U0'])));

// Everything a commit made by this command could contain: the hook runs before `git add … && git commit`,
// so staged, unstaged and untracked (non-ignored) changes are all checked.
function worktreeTexts(dir: string): Text[] {
  let base = 'HEAD';
  try {
    git(dir, ['rev-parse', '--verify', 'HEAD']);
  } catch {
    base = git(dir, ['hash-object', '-t', 'tree', '/dev/null']).trim(); // no commits yet
  }
  const untracked = git(dir, ['ls-files', '-o', '--exclude-standard', '-z']);
  let texts = names(git(dir, ['diff', base, '--name-only', '-z']))
    .concat(addedLines(git(dir, ['diff', base, '-U0'])))
    .concat(names(untracked));
  for (const f of untracked.split('\0').filter(Boolean)) {
    const p = join(dir, f);
    try {
      if (statSync(p).size > 1 << 20) continue;
      const buf = readFileSync(p);
      if (!buf.includes(0)) texts = texts.concat(fileText(p, f));
    } catch {}
  }
  return texts;
}

const unquote = (s: string): string => s.replace(/^(["'])(.*)\1$/, '$2');
// Heredoc bodies and quoted strings are text, not arguments: they are checked as command text, but a `<`, `-F`
// or `cd` inside them must not be taken for a file or directory. Quoted strings become \0n\0 placeholders.
const noHeredocs = (cmd: string): string =>
  cmd.replace(/<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n\s*\2(?=\n|$)/g, (m) => m.slice(0, m.indexOf('\n')));
function shellArgs(cmd: string): { bare: string; arg: (token: string) => string } {
  const quoted: string[] = [];
  const bare = noHeredocs(cmd).replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, (q) => `\0${quoted.push(q.slice(1, -1)) - 1}\0`);
  return { bare, arg: (t) => t.replace(/\0(\d+)\0/g, (_, i: string) => quoted[Number(i)] ?? '') };
}
const expand = (s: string, cwd: string): string =>
  resolve(
    cwd,
    unquote(s)
      .replace(/^~(?=\/|$)/, homedir())
      .replace(/\$\{?(\w+)\}?/g, (_, v: string) => process.env[v] ?? ''),
  );
const TOKEN = String.raw`("[^"]*"|'[^']*'|[^\s;&|)<>]+)`;

function hookTexts(input: { tool_input?: { command?: unknown }; cwd?: unknown }): { texts: Text[]; unread: number } {
  const cmd = typeof input.tool_input?.command === 'string' ? input.tool_input.command : '';
  const cwd = typeof input.cwd === 'string' ? input.cwd : process.cwd();
  const { bare, arg } = shellArgs(cmd);
  // `git [global options] <commit|merge|…>`; `git diff -- merge.ts` is not a commit.
  const isGit = /\bgit(?:\s+(?:-[Cc]\s+\S+|--(?:git-dir|work-tree|namespace)\s+\S+|-\S+))*\s+(?:commit|merge|tag|revert|cherry-pick)\b/.test(
    bare,
  );
  // Any gh call can publish text (pr/issue/release bodies, review comments); the whole command is checked.
  const isGh = /\bgh\b/.test(bare);
  let unread = 0;
  if (!isGit && !isGh) return { texts: [], unread };
  let texts = cmd.split('\n').map((body, i) => ({ where: `command:${i + 1}`, body }));
  // shortcut: `cd` / `-C` targets are tried in order as possible working directories, not tracked per sub-command.
  const dirs = [cwd];
  for (const m of bare.matchAll(new RegExp(String.raw`(?:\bcd|\s-C)\s+${TOKEN}`, 'g'))) dirs.push(expand(arg(m[1] ?? ''), cwd));
  const written = new Set<string>();
  for (const m of bare.matchAll(new RegExp(String.raw`>>?\s*${TOKEN}`, 'g'))) written.add(arg(m[1] ?? ''));
  const files = new RegExp(
    String.raw`(?:--(?:body-file|notes-file|file|template)(?:=|\s+)|\s-F\s*|\$\(\s*cat\s+|(?<!<)<(?![<(])\s*)${TOKEN}`,
    'g',
  );
  // `$(cat f)` is read even inside double quotes (the shell expands it there).
  const catFiles = [...noHeredocs(cmd).matchAll(/\$\(\s*cat\s+("[^"]*"|'[^']*'|[^\s;&|)<>"]+)\s*\)/g)].map((m) => unquote(m[1] ?? ''));
  const bareFiles = [...bare.matchAll(files)].map((m) => arg(m[1] ?? '')).filter((f) => !/^[\w.-]+=/.test(f)); // gh api -F k=v
  for (const f of new Set([...catFiles, ...bareFiles])) {
    if (f === '-' || written.has(f)) continue; // stdin, or written by this command (its text is in the command)
    const p = dirs.map((d) => expand(f, d)).find((x) => existsSync(x) && statSync(x).isFile());
    if (p) texts = texts.concat(fileText(p, f));
    else unread++;
  }
  if (isGit)
    for (const d of new Set(dirs)) {
      try {
        git(d, ['rev-parse', '--is-inside-work-tree']);
      } catch {
        continue; // not a git work tree
      }
      texts = texts.concat(worktreeTexts(d)); // other failures propagate and block
    }
  return { texts, unread };
}

function main(argv: string[]): number {
  const mode = argv[0];
  if (mode !== '--staged' && mode !== '--file' && mode !== '--hook') {
    console.error('使い方: node scripts/label-guard/check.ts --staged | --file <path> | --hook');
    return 1;
  }
  const words = loadWords();
  if (words.length === 0) return 0;
  let texts: Text[];
  let unread = 0;
  if (mode === '--staged') texts = stagedTexts(process.cwd());
  else if (mode === '--file') texts = fileText(argv[1] ?? '');
  else ({ texts, unread } = hookTexts(JSON.parse(readFileSync(0, 'utf8') || '{}')));
  // One pass over the whole text per word (fast, and catches a label wrapped over lines); lines only for hits.
  const whole = norm(texts.map((t) => t.body).join('\n'));
  const found = words.filter((w) => whole.includes(w.word));
  const lines = found.length ? texts.map((t) => norm(t.body)) : [];
  const hidden = (where: string): boolean => words.some((w) => norm(where).includes(w.word));
  let hits = 0;
  for (const w of found) {
    let shown = false;
    texts.forEach((t, i) => {
      if (!lines[i]?.includes(w.word)) return;
      // A path can itself hold a word: then only its line number is shown.
      const where = hidden(t.where) ? `(伏せた名前):${t.where.split(':').pop()}` : t.where;
      console.error(`label-guard: 非公開ラベル id=${w.id} が ${where} にあります`);
      shown = true;
    });
    if (!shown) console.error(`label-guard: 非公開ラベル id=${w.id} が複数行にまたがってあります`);
    hits++;
  }
  if (unread)
    console.error(`label-guard: 本文のファイルを ${unread} 件読めませんでした。中身を検査できないので止めます。ファイルを作ってから実行してください`);
  if (hits === 0 && unread === 0) return 0;
  if (hits)
    console.error(
      'label-guard: 文言を伏せるか一般的な言い方に変えてください。誤検知なら id を ~/.config/svg-diagram/private-labels-allow.txt に足してください',
    );
  return mode === '--hook' ? 2 : 1;
}

try {
  process.exit(main(process.argv.slice(2)));
} catch {
  // Never print the error: its message can quote the input (and so a word).
  console.error('label-guard: 検査できませんでした(入力が読めないか git が失敗しました)。止めます');
  process.exit(process.argv[2] === '--hook' ? 2 : 1);
}
