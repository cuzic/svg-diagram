import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

// Dummy words only: never put real labels in this public repository.
const WORD = 'ダミー顧客台帳ゼータ';
const ID = createHash('sha256').update(WORD).digest('hex').slice(0, 10);
const BUILD = join(import.meta.dirname, '..', 'scripts', 'label-guard', 'build-dict.ts');
const CHECK = join(import.meta.dirname, '..', 'scripts', 'label-guard', 'check.ts');

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'label-guard-'));
  const dict = join(dir, 'dict.txt');
  writeFileSync(dict, `${WORD}\n`);
  const env = { ...process.env, LABEL_GUARD_DICT: dict, LABEL_GUARD_ALLOW: join(dir, 'allow.txt') };
  return { dir, dict, env };
}

const run = (script: string, args: string[], opts: { env?: NodeJS.ProcessEnv; cwd?: string; input?: string } = {}) =>
  spawnSync('node', [script, ...args], { encoding: 'utf8', ...opts });

const git = (cwd: string, ...args: string[]) =>
  spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], { cwd, encoding: 'utf8' });

function repo(dir: string): string {
  const r = join(dir, 'repo');
  mkdirSync(r);
  git(r, 'init', '-q');
  return r;
}

test('build-dict: collects labels from .diagram.ts and deck.json, drops short words and words made only of public runs', () => {
  const { dir } = setup();
  const src = join(dir, 'src');
  mkdirSync(join(src, 'node_modules'), { recursive: true });
  writeFileSync(
    join(src, 'a.diagram.ts'),
    `box('${WORD}'); box('短い語'); box("flow"); box('公開済みの語句です'); box('語句を公開済みに'); box(\`\${x}テンプレの語句\`);`,
  );
  writeFileSync(join(src, 'deck.json'), JSON.stringify({ slides: [{ title: 'ダミー議題オメガ', note: 'Zetaquix Dummy Ledger' }] }));
  writeFileSync(join(src, 'node_modules', 'x.diagram.ts'), "box('無視される依存の語')");
  const pub = repo(dir);
  writeFileSync(join(pub, 'README.md'), '公開済みの語句です\n');
  git(pub, 'add', '.');
  const out = join(dir, 'out', 'labels.txt');
  const r = run(BUILD, ['--out', out, '--repo', pub, src]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(readFileSync(out, 'utf8').trim().split('\n'), ['Zetaquix Dummy Ledger', WORD, 'ダミー議題オメガ'].sort());
  assert.match(r.stdout, /words=3/);
  assert.ok(!r.stdout.includes(WORD) && !r.stderr.includes(WORD));
});

test('check --file: reports id and position, never the word', () => {
  const { dir, env } = setup();
  const msg = join(dir, 'msg.txt');
  writeFileSync(msg, `feat: x\n\n${WORD} を直す\n`);
  const r = run(CHECK, ['--file', msg], { env });
  assert.equal(r.status, 1);
  assert.ok(r.stderr.includes(`id=${ID}`) && r.stderr.includes(`${msg}:3`));
  assert.ok(!r.stderr.includes(WORD) && !r.stdout.includes(WORD));
});

test('check --file: matches after NFKC (full-width letters)', () => {
  const { dir, env, dict } = setup();
  writeFileSync(dict, 'ダミーABC帳票\n');
  const msg = join(dir, 'msg.txt');
  writeFileSync(msg, 'ダミーＡＢＣ帳票\n');
  assert.equal(run(CHECK, ['--file', msg], { env }).status, 1);
});

test('check --file: allow-listed id passes', () => {
  const { dir, env } = setup();
  writeFileSync(env.LABEL_GUARD_ALLOW ?? '', `${ID}  # false positive\n`);
  const msg = join(dir, 'msg.txt');
  writeFileSync(msg, `${WORD}\n`);
  assert.equal(run(CHECK, ['--file', msg], { env }).status, 0);
});

test('check --staged: added lines hit, removed lines do not', () => {
  const { dir, env } = setup();
  const r = repo(dir);
  writeFileSync(join(r, 'a.md'), `${WORD}\n`);
  git(r, 'add', '.');
  const hit = run(CHECK, ['--staged'], { env, cwd: r });
  assert.equal(hit.status, 1);
  assert.ok(hit.stderr.includes('a.md:1'));
  git(r, 'commit', '-qm', 'x');
  writeFileSync(join(r, 'a.md'), 'other\n');
  git(r, 'add', '.');
  assert.equal(run(CHECK, ['--staged'], { env, cwd: r }).status, 0);
});

test('check --hook: blocks gh bodies and body files with exit 2, ignores other commands', () => {
  const { dir, env } = setup();
  const hook = (command: string, e = env) =>
    run(CHECK, ['--hook'], { env: e, input: JSON.stringify({ tool_input: { command }, cwd: dir }) });
  assert.equal(hook(`gh pr create --title t --body "${WORD}"`).status, 2);
  writeFileSync(join(dir, 'body.md'), `x\n${WORD}\n`);
  const f = hook('gh issue comment 1 --body-file body.md');
  assert.equal(f.status, 2);
  assert.ok(f.stderr.includes('body.md:2') && !f.stderr.includes(WORD));
  assert.equal(hook(`ls ${WORD}`).status, 0);
  assert.equal(hook(`gh pr create --body "${WORD}"`, { ...env, LABEL_GUARD_DICT: join(dir, 'none.txt') }).status, 0);
});

test('check --hook: git commit checks the staged diff', () => {
  const { dir, env } = setup();
  const r = repo(dir);
  writeFileSync(join(r, 'a.md'), `${WORD}\n`);
  git(r, 'add', '.');
  const res = run(CHECK, ['--hook'], { env, input: JSON.stringify({ tool_input: { command: 'git commit -m ok' }, cwd: r }) });
  assert.equal(res.status, 2);
});
