#!/usr/bin/env node
// Fail when a word of the private label dictionary appears in a commit, a staged diff or a PR / issue body.
// Usage: node scripts/label-guard/check.ts --staged | --file <path> | --hook (Claude Code PreToolUse JSON on stdin)
// Reports only the word's id (sha256 prefix) and position, never the word itself.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const CONFIG = join(homedir(), '.config', 'svg-diagram');
const DICT = process.env.LABEL_GUARD_DICT || join(CONFIG, 'private-labels.txt');
const ALLOW = process.env.LABEL_GUARD_ALLOW || join(CONFIG, 'private-labels-allow.txt');

type Text = { where: string; body: string; lines?: number[] };

const idOf = (w: string): string => createHash('sha256').update(w.normalize('NFKC')).digest('hex').slice(0, 10);

const readLines = (p: string): string[] =>
  existsSync(p)
    ? readFileSync(p, 'utf8')
        .split('\n')
        .map((l) => l.replace(/#.*/, '').trim())
        .filter(Boolean)
    : [];

function loadWords(): { id: string; word: string }[] {
  const allow = new Set(readLines(ALLOW));
  return existsSync(DICT)
    ? readFileSync(DICT, 'utf8')
        .split('\n')
        .map((l) => l.trim().normalize('NFKC'))
        .filter(Boolean)
        .map((word) => ({ id: idOf(word), word }))
        .filter((w) => !allow.has(w.id))
    : [];
}

// Added lines of a unified diff, with "<file>:<new line>" positions.
function addedLines(diff: string): Text[] {
  const out: Text[] = [];
  let file = '';
  let line = 0;
  for (const l of diff.split('\n')) {
    if (l.startsWith('+++ ')) file = l.slice(4).replace(/^b\//, '');
    else if (l.startsWith('@@')) line = Number(/\+(\d+)/.exec(l)?.[1] ?? 0);
    else if (l.startsWith('+')) out.push({ where: `${file}:${line++}`, body: l.slice(1) });
    else if (l.startsWith(' ')) line++;
  }
  return out;
}

const gitDiff = (cwd: string, args: string[]): Text[] =>
  addedLines(execFileSync('git', ['-C', cwd, 'diff', '-U0', ...args], { encoding: 'utf8', maxBuffer: 1 << 28 }));

const fileText = (p: string, label = p): Text[] =>
  readFileSync(p, 'utf8')
    .split('\n')
    .map((body, i) => ({ where: `${label}:${i + 1}`, body }));

function hookTexts(input: { tool_input?: { command?: unknown }; cwd?: unknown }): Text[] {
  const cmd = typeof input.tool_input?.command === 'string' ? input.tool_input.command : '';
  const cwd = typeof input.cwd === 'string' ? input.cwd : process.cwd();
  const gitCommit = /\bgit\b((?:\s+-[Cc]\s+\S+)*)\s+commit\b/.exec(cmd);
  const gh = /\bgh\s+(pr|issue)\s+(create|edit|comment)\b/.test(cmd);
  if (!gitCommit && !gh) return [];
  const texts: Text[] = cmd.split('\n').map((body, i) => ({ where: `command:${i + 1}`, body }));
  for (const m of cmd.matchAll(/(?:--body-file|--file|-F)(?:=|\s+)("[^"]*"|'[^']*'|[^\s;&|)]+)/g)) {
    const f = (m[1] ?? '').replace(/^["']|["']$/g, '');
    if (f === '-') continue;
    try {
      texts.push(...fileText(resolve(cwd, f), f));
    } catch {}
  }
  if (gitCommit) {
    const dir = /-C\s+("[^"]*"|'[^']*'|\S+)/.exec(gitCommit[1] ?? '')?.[1]?.replace(/^["']|["']$/g, '');
    const repo = dir ? resolve(cwd, dir) : cwd;
    try {
      texts.push(...gitDiff(repo, ['--cached']));
      if (/\s(-a|--all|-[a-zA-Z]*a[a-zA-Z]*)\b/.test(cmd.slice(gitCommit.index))) texts.push(...gitDiff(repo, []));
    } catch {}
  }
  return texts;
}

function main(argv: string[]): number {
  const mode = argv[0];
  if (mode !== '--staged' && mode !== '--file' && mode !== '--hook') {
    console.error('使い方: node scripts/label-guard/check.ts --staged | --file <path> | --hook');
    return 1;
  }
  const words = loadWords();
  if (words.length === 0) return 0;
  const texts =
    mode === '--staged'
      ? gitDiff(process.cwd(), ['--cached'])
      : mode === '--file'
        ? fileText(argv[1] ?? '')
        : hookTexts(JSON.parse(readFileSync(0, 'utf8') || '{}'));
  let hits = 0;
  for (const t of texts) {
    const body = t.body.normalize('NFKC');
    for (const w of words)
      if (body.includes(w.word)) {
        console.error(`label-guard: 非公開ラベル id=${w.id} が ${t.where} にあります`);
        hits++;
      }
  }
  if (hits === 0) return 0;
  console.error(
    'label-guard: 文言を伏せるか一般的な言い方に変えてください。誤検知なら id を ~/.config/svg-diagram/private-labels-allow.txt に足してください',
  );
  return mode === '--hook' ? 2 : 1;
}

process.exit(main(process.argv.slice(2)));
