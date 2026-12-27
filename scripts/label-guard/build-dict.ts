#!/usr/bin/env node
// Build the private label dictionary from local (non-public) diagrams and decks.
// Usage: node scripts/label-guard/build-dict.ts [--out <file>] [--repo <dir>] [--public <file>]... <path>...
// Without <path>, reads ~/.config/svg-diagram/label-sources.txt (one path per line).
// Prints counts only, never the words themselves.
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';

const CONFIG = join(homedir(), '.config', 'svg-diagram');
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'out']);
const SEPARATORS = /[\n\t/|、。,:：()（）「」[\]【】]/;

const expandHome = (p: string): string => (p === '~' || p.startsWith('~/') ? join(homedir(), p.slice(1)) : p);

const isTarget = (name: string): boolean =>
  name.endsWith('.diagram.ts') || name === 'deck.json' || name.endsWith('.spec.json');

function collect(path: string, explicit: boolean, out: string[]): void {
  if (!existsSync(path)) return;
  const st = statSync(path);
  if (st.isDirectory()) {
    for (const e of readdirSync(path, { withFileTypes: true })) {
      if (e.isDirectory() ? SKIP_DIRS.has(e.name) : !isTarget(e.name)) continue;
      collect(join(path, e.name), false, out);
    }
  } else if (explicit ? /\.(ts|json)$/.test(path) : isTarget(basename(path))) {
    out.push(path);
  }
}

// shortcut: regex extraction also picks up strings in comments; fine for a dictionary.
function stringsOfTs(src: string): string[] {
  const out: string[] = [];
  const re = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g;
  for (const m of src.matchAll(re)) {
    const s = m[1] ?? m[2] ?? m[3] ?? '';
    if (m[3] !== undefined && s.includes('${')) continue;
    out.push(
      s.replace(/\\u\{([0-9a-fA-F]+)\}|\\u([0-9a-fA-F]{4})|\\(.)/g, (_, cp?: string, u?: string, c?: string) =>
        cp || u ? String.fromCodePoint(Number.parseInt(cp ?? u ?? '', 16)) : c === 'n' ? '\n' : (c ?? ''),
      ),
    );
  }
  return out;
}

function stringsOfJson(v: unknown, out: string[]): void {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) for (const x of v) stringsOfJson(x, out);
  else if (v && typeof v === 'object') for (const x of Object.values(v)) stringsOfJson(x, out);
}

function wordsOf(s: string): string[] {
  return s
    .normalize('NFKC')
    .split(SEPARATORS)
    .map((w) => w.trim())
    .filter(keepWord);
}

function keepWord(w: string): boolean {
  if (/^https?:/.test(w) || /[/\\]/.test(w)) return false;
  if (/^[\p{N}\p{P}\p{S}\s]*$/u.test(w)) return false;
  // biome-ignore lint/suspicious/noControlCharactersInRegex: ASCII range check
  if (/^[\x00-\x7f]*$/.test(w)) return w.includes(' ') && w.length >= 12;
  return [...w].length >= 4;
}

function repoText(repo: string): string {
  const files = execFileSync('git', ['-C', repo, 'ls-files', '-z'], { encoding: 'utf8', maxBuffer: 1 << 28 })
    .split('\0')
    .filter(Boolean);
  const parts: string[] = [];
  for (const f of files) {
    const p = join(repo, f);
    try {
      const st = statSync(p);
      if (!st.isFile() || st.size > 1 << 20) continue;
      const buf = readFileSync(p);
      if (buf.includes(0)) continue;
      parts.push(buf.toString('utf8').normalize('NFKC'));
    } catch {}
  }
  // Commit messages are public too.
  try {
    parts.push(execFileSync('git', ['-C', repo, 'log', '--format=%B'], { encoding: 'utf8', maxBuffer: 1 << 28 }).normalize('NFKC'));
  } catch {} // no commits yet
  return parts.join('\n');
}

// Kanji / katakana / Latin runs of a word (hiragana, digits, spaces and punctuation split them).
const chunksOf = (w: string): string[] =>
  w.split(/[\p{Script=Hiragana}\p{N}\p{P}\p{S}\s]+/u).filter((c) => [...c].length >= 2);

function buildDict(paths: string[], repo: string, extra: string[]) {
  const files: string[] = [];
  for (const p of paths) collect(p, true, files);
  let parseErrors = 0;
  const candidates = new Set<string>();
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    const strings: string[] = [];
    if (f.endsWith('.json')) {
      try {
        stringsOfJson(JSON.parse(src), strings);
      } catch {
        parseErrors++;
        continue;
      }
    } else strings.push(...stringsOfTs(src));
    for (const s of strings) for (const w of wordsOf(s)) candidates.add(w);
  }
  const pub = [repoText(repo), ...extra.map((f) => readFileSync(f, 'utf8').normalize('NFKC'))].join('\n').toLowerCase(); // matching in check.ts is case-insensitive
  const known = new Map<string, boolean>();
  const isPublic = (c: string): boolean => {
    let v = known.get(c);
    if (v === undefined) known.set(c, (v = pub.includes(c.toLowerCase())));
    return v;
  };
  // Keep a word only if it has a run never seen in public text: generic phrases made of public runs are dropped.
  const words = new Set<string>();
  for (const w of candidates) {
    const novel = chunksOf(w).filter((c) => !isPublic(c));
    if (novel.length === 0) continue;
    words.add(w);
    // The private part alone (e.g. a customer name) catches a leak in other wording.
    for (const c of novel) if (/[^ -~]/.test(c) ? [...c].length >= 4 : c.length >= 6) words.add(c);
  }
  return { files: files.length, parseErrors, candidates: candidates.size, words: [...words].sort() };
}

function main(argv: string[]): number {
  let out = join(CONFIG, 'private-labels.txt');
  let repo = '';
  const extra: string[] = [];
  const paths: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] ?? '';
    if (a === '--out') out = expandHome(argv[++i] ?? '');
    else if (a === '--repo') repo = argv[++i] ?? '';
    else if (a === '--public') extra.push(expandHome(argv[++i] ?? ''));
    else paths.push(expandHome(a));
  }
  if (paths.length === 0) {
    const list = join(CONFIG, 'label-sources.txt');
    if (existsSync(list))
      for (const line of readFileSync(list, 'utf8').split('\n')) {
        const t = line.trim();
        if (t && !t.startsWith('#')) paths.push(expandHome(t));
      }
  }
  if (paths.length === 0) {
    console.error(
      '使い方: node scripts/label-guard/build-dict.ts [--out <file>] [--repo <dir>] [--public <file>]... <path>...(または ~/.config/svg-diagram/label-sources.txt に 1 行 1 パスで書く)',
    );
    return 1;
  }
  const bodies = join(CONFIG, 'public-bodies.txt');
  if (extra.length === 0 && existsSync(bodies)) extra.push(bodies);
  if (!repo) repo = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  const r = buildDict(paths, repo, extra);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, r.words.length ? `${r.words.join('\n')}\n` : '', { mode: 0o600 });
  chmodSync(out, 0o600);
  console.log(
    `files=${r.files} parse_errors=${r.parseErrors} candidates=${r.candidates} words=${r.words.length}`,
  );
  return 0;
}

process.exit(main(process.argv.slice(2)));
