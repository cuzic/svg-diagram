import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

// Dummy words only: never put real labels in this public repository.
const WORD = 'ダミー顧客台帳ゼータ';
const ID = createHash('sha256').update(WORD).digest('hex').slice(0, 10);
const BUILD = join(import.meta.dirname, '..', 'scripts', 'label-guard', 'build-dict.ts');
const CHECK = join(import.meta.dirname, '..', 'scripts', 'label-guard', 'check.ts');

function setup(words = [WORD]) {
  const dir = mkdtempSync(join(tmpdir(), 'label-guard-'));
  const dict = join(dir, 'dict.txt');
  writeFileSync(dict, `${words.join('\n')}\n`);
  const env = { ...process.env, LABEL_GUARD_DICT: dict, LABEL_GUARD_ALLOW: join(dir, 'allow.txt') };
  return { dir, dict, env };
}

const run = (script: string, args: string[], opts: { env?: NodeJS.ProcessEnv; cwd?: string; input?: string } = {}) =>
  spawnSync('node', [script, ...args], { encoding: 'utf8', ...opts });

const git = (cwd: string, ...args: string[]) =>
  spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], { cwd, encoding: 'utf8' });

function repo(dir: string, name = 'repo'): string {
  const r = join(dir, name);
  mkdirSync(r);
  git(r, 'init', '-q');
  return r;
}

const noWord = (r: { stdout: string; stderr: string }, word = WORD) =>
  assert.ok(!r.stdout.includes(word) && !r.stderr.includes(word), 'the word must never be printed');

test('build-dict: collects labels and their private runs, drops short words and words made only of public runs', () => {
  const { dir } = setup();
  const src = join(dir, 'src');
  mkdirSync(join(src, 'node_modules'), { recursive: true });
  writeFileSync(
    join(src, 'a.diagram.ts'),
    `box('${WORD}'); box('短い語'); box("flow"); box('公開済みの語句です'); box('語句を公開済みに'); box(\`\${x}テンプレの語句\`); box('\\u30BC\\u30FC\\u30BF社の台帳'); box('\\u{30EF}\\u30F3ダミー社'); box('履歴語オメガ版');`,
  );
  writeFileSync(join(src, 'deck.json'), JSON.stringify({ slides: [{ title: 'ゼータ商事の受注', note: 'Zetaquix Dummy Ledger' }] }));
  writeFileSync(join(src, 'x.spec.json'), JSON.stringify({ title: 'ダミー仕様カッパ' }));
  writeFileSync(join(src, 'node_modules', 'x.diagram.ts'), "box('無視される依存の語')");
  const pub = repo(dir);
  writeFileSync(join(pub, 'README.md'), '公開済みの語句です 受注 Dummy\n');
  git(pub, 'add', '.');
  git(pub, 'commit', '-qm', '履歴語オメガ版 の話');
  const bodies = join(dir, 'bodies.txt');
  writeFileSync(bodies, 'ゼータ社の台帳\n');
  const out = join(dir, 'out', 'labels.txt');
  const r = run(BUILD, ['--out', out, '--repo', pub, '--public', bodies, src]);
  assert.equal(r.status, 0, r.stderr);
  const words = readFileSync(out, 'utf8').trim().split('\n');
  for (const w of [WORD, 'ゼータ商事の受注', 'ゼータ商事', 'ワンダミー社', 'Zetaquix Dummy Ledger', 'Zetaquix', 'ダミー仕様カッパ']) assert.ok(words.includes(w), w);
  for (const w of ['短い語', 'flow', '語句を公開済みに', 'テンプレの語句', '無視される依存の語', '履歴語オメガ版', 'ゼータ社の台帳'])
    assert.ok(!words.includes(w), w);
  assert.ok(!words.some((w) => w.includes('u30BC')), 'unicode escapes are decoded');
  assert.equal(statSync(out).mode & 0o777, 0o600);
  assert.match(r.stdout, /words=\d+/);
  noWord(r);
});

test('check --file: reports id and position, never the word', () => {
  const { dir, env } = setup();
  const msg = join(dir, 'msg.txt');
  writeFileSync(msg, `feat: x\n\n${WORD} を直す\n`);
  const r = run(CHECK, ['--file', msg], { env });
  assert.equal(r.status, 1);
  assert.ok(r.stderr.includes(`id=${ID}`) && r.stderr.includes(`${msg}:3`));
  noWord(r);
});

test('check --file: matches after NFKC, case and spacing normalization', () => {
  const { dir, env } = setup(['ダミーABC帳票', 'Zetaquix Dummy Ledger']);
  const msg = join(dir, 'msg.txt');
  for (const body of ['ダミーＡＢＣ帳票', 'zetaquix  dummy ledger']) {
    writeFileSync(msg, `${body}\n`);
    assert.equal(run(CHECK, ['--file', msg], { env }).status, 1, body);
  }
});

test('check --file: allow-listed id passes', () => {
  const { dir, env } = setup();
  writeFileSync(env.LABEL_GUARD_ALLOW ?? '', `${ID}  # false positive\n`);
  const msg = join(dir, 'msg.txt');
  writeFileSync(msg, `${WORD}\n`);
  assert.equal(run(CHECK, ['--file', msg], { env }).status, 0);
});

test('check --staged: added lines and file names hit, removed lines do not; a path holding a word is hidden', () => {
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
  git(r, 'commit', '-qm', 'y');
  writeFileSync(join(r, `${WORD}.md`), `${WORD}\n`);
  git(r, 'add', '.');
  const name = run(CHECK, ['--staged'], { env, cwd: r });
  assert.equal(name.status, 1);
  assert.ok(name.stderr.includes('ファイル名') && name.stderr.includes('(伏せた名前):1'));
  noWord(name);
});

const hook = (env: NodeJS.ProcessEnv, cwd: string, command: string) =>
  run(CHECK, ['--hook'], { env, input: JSON.stringify({ tool_input: { command }, cwd }) });

test('check --hook: blocks gh bodies, body files and other gh text with exit 2, ignores other commands', () => {
  const { dir, env } = setup();
  for (const c of [
    `gh pr create --title t --body "${WORD}"`,
    `gh -R o/r pr review 1 --comment --body '${WORD}'`,
    `gh release create v1 --notes "${WORD}"`,
  ])
    assert.equal(hook(env, dir, c).status, 2, c);
  writeFileSync(join(dir, 'body.md'), `x\n${WORD}\n`);
  for (const c of [
    'gh issue comment 1 --body-file body.md',
    'gh pr create -Fbody.md',
    'gh pr create --body "$(cat body.md)"',
    `cd ${dir} && gh pr create --body-file ./body.md`,
    `gh pr create --body-file - < ${join(dir, 'body.md')}`,
  ]) {
    const f = hook(env, '/', c);
    assert.equal(f.status, 2, c);
    noWord(f);
  }
  assert.ok(hook(env, dir, 'gh issue comment 1 --body-file body.md').stderr.includes('body.md:2'));
  assert.equal(hook(env, dir, `ls ${WORD}`).status, 0);
  assert.equal(hook(env, dir, "gh pr create --body-file - <<'EOF'\nok\nEOF").status, 0);
  assert.equal(hook(env, dir, 'cat > b2.md <<EOF\nok\nEOF\ngh pr create --body-file b2.md').status, 0);
  assert.equal(hook(env, dir, 'gh pr create --body-file missing.md').status, 2);
  assert.equal(hook({ ...env, LABEL_GUARD_DICT: join(dir, 'none.txt') }, dir, `gh pr create --body "${WORD}"`).status, 0);
});

test('check --hook: git commit checks staged, unstaged and untracked changes, also after cd / -C', () => {
  const { dir, env } = setup();
  const r = repo(dir);
  writeFileSync(join(r, 'new.md'), `${WORD}\n`);
  for (const c of [
    'git add new.md && git commit -m ok',
    'git --no-pager commit -m ok',
    `git -C ${r} commit -m ok`,
    `cd ${r} && git commit -m ok`,
  ]) {
    const res = hook(env, c.includes(r) ? dir : r, c);
    assert.equal(res.status, 2, c);
    noWord(res);
  }
  git(r, 'add', '.');
  git(r, 'commit', '-qm', 'x');
  writeFileSync(join(r, 'new.md'), `${WORD} edited\n`);
  assert.equal(hook(env, r, 'git commit -am ok').status, 2);
  git(r, 'checkout', '-q', '--', '.');
  assert.equal(hook(env, r, 'git commit -m ok').status, 0);
  writeFileSync(join(r, `${WORD}.md`), 'clean\n');
  assert.equal(hook(env, r, 'git add -A && git commit -m ok').status, 2, 'untracked file name');
  git(r, 'clean', '-qfd');
  writeFileSync(join(dir, 'msg.txt'), `${WORD}\n`);
  assert.equal(hook(env, r, `git commit -F ${join(dir, 'msg.txt')}`).status, 2);
  assert.equal(hook(env, r, `git merge -m '${WORD}' x`).status, 2);
});

test('check --hook: malformed input blocks without printing the word', () => {
  const { env } = setup();
  const res = run(CHECK, ['--hook'], { env, input: `{"tool_input":{"command":"gh pr create --body ${WORD}"` });
  assert.equal(res.status, 2);
  noWord(res);
});

test('build-dict: without --public, ~/.config/svg-diagram/public-bodies.txt counts as public text', () => {
  const { dir } = setup();
  const home = join(dir, 'home');
  mkdirSync(join(home, '.config', 'svg-diagram'), { recursive: true });
  writeFileSync(join(home, '.config', 'svg-diagram', 'public-bodies.txt'), 'ダミー公開本文イプシロン\n');
  const src = join(dir, 'src');
  mkdirSync(src);
  writeFileSync(join(src, 'a.diagram.ts'), `box('ダミー公開本文イプシロン'); box('${WORD}');`);
  const pub = repo(dir);
  const out = join(dir, 'labels.txt');
  const r = run(BUILD, ['--out', out, '--repo', pub, src], { env: { ...process.env, HOME: home } });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(readFileSync(out, 'utf8').trim().split('\n'), [WORD]);
});
