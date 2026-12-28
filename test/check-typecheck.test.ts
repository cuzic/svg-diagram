import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const BIN = path.join(ROOT, 'bin', 'svg-diagram.js');
const src = (opts: string) => `import {diagram, caption} from '${path.join(ROOT, 'lib', 'dsl.ts')}';\nexport default function define() { return diagram({theme: 'blue', title: 't'}).add(caption('x'${opts})); }\n`;

test('check --typecheck runs tsc too: a key the runtime ignores but the types refuse fails it; without the flag nothing reads the types', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'check-tc-'));
  fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}\n');
  assert.equal(spawnSync(BIN, ['init'], {cwd: dir, encoding: 'utf8'}).status, 0);
  fs.mkdirSync(path.join(dir, 'diagrams'));
  fs.writeFileSync(path.join(dir, 'diagrams', 'a.ts'), src(', {bogus: 1}'));
  const plain = spawnSync(BIN, ['check', 'diagrams/a.ts'], {cwd: dir, encoding: 'utf8'});
  assert.equal(plain.status, 0, plain.stdout + plain.stderr);
  const typed = spawnSync(BIN, ['check', '--typecheck', 'diagrams/a.ts'], {cwd: dir, encoding: 'utf8'});
  assert.equal(typed.status, 1);
  assert.match(typed.stdout + typed.stderr, /TS2353.*bogus/);
  fs.writeFileSync(path.join(dir, 'diagrams', 'a.ts'), src(''));
  const ok = spawnSync(BIN, ['check', '--typecheck', 'diagrams/a.ts'], {cwd: dir, encoding: 'utf8'});
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /✓ typecheck/);
});

test('check --typecheck is not silently ignored with --format json: a type error still fails, and stdout stays the report', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'check-tc-json-'));
  fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}\n');
  assert.equal(spawnSync(BIN, ['init'], {cwd: dir, encoding: 'utf8'}).status, 0);
  fs.mkdirSync(path.join(dir, 'diagrams'));
  fs.writeFileSync(path.join(dir, 'diagrams', 'a.ts'), src(', {bogus: 1}'));
  const typed = spawnSync(BIN, ['check', '--typecheck', '--format', 'json', 'diagrams/a.ts'], {cwd: dir, encoding: 'utf8'});
  assert.equal(typed.status, 1);
  assert.doesNotThrow(() => JSON.parse(typed.stdout), typed.stdout);
  assert.match(typed.stderr, /TS2353.*bogus/);
});

test('typecheck with files checks just those files (no TS5042), with the project options', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-files-'));
  fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}\n');
  assert.equal(spawnSync(BIN, ['init'], {cwd: dir, encoding: 'utf8'}).status, 0);
  fs.mkdirSync(path.join(dir, 'diagrams'));
  fs.writeFileSync(path.join(dir, 'diagrams', 'good.ts'), src(''));
  fs.writeFileSync(path.join(dir, 'diagrams', 'bad.ts'), src(', {bogus: 1}'));
  const good = spawnSync(BIN, ['typecheck', 'diagrams/good.ts'], {cwd: dir, encoding: 'utf8'});
  assert.equal(good.status, 0, good.stdout + good.stderr);
  assert.doesNotMatch(good.stdout + good.stderr, /TS5042/);
  const bad = spawnSync(BIN, ['typecheck', 'diagrams/bad.ts'], {cwd: dir, encoding: 'utf8'});
  assert.equal(bad.status, 1);
  assert.match(bad.stdout + bad.stderr, /bad\.ts.*TS2353.*bogus/);
  const none = spawnSync(BIN, ['typecheck', 'diagrams/nope.ts'], {cwd: dir, encoding: 'utf8'});
  assert.equal(none.status, 2);
  assert.match(none.stderr, /見つからない: diagrams\/nope\.ts/);
  const withP = spawnSync(BIN, ['typecheck', '-p', 'tsconfig.json', 'diagrams/bad.ts'], {cwd: dir, encoding: 'utf8'});
  assert.equal(withP.status, 2, 'a -p of the caller would silently drop the files');
  assert.match(withP.stderr, /-p \/ --project/);
  assert.equal(spawnSync(BIN, ['typecheck', '--Project', 'tsconfig.json', 'diagrams/bad.ts'], {cwd: dir, encoding: 'utf8'}).status, 2, 'tsc option names are case-insensitive');
  // a global declaration that no file imports stays visible
  fs.writeFileSync(path.join(dir, 'diagrams', 'globals.d.ts'), 'declare const BOOK_TITLE: string;\n');
  fs.writeFileSync(path.join(dir, 'diagrams', 'uses.ts'), 'export const t: string = BOOK_TITLE;\n');
  const decl = spawnSync(BIN, ['typecheck', 'diagrams/uses.ts'], {cwd: dir, encoding: 'utf8'});
  assert.equal(decl.status, 0, decl.stdout + decl.stderr);
  assert.deepEqual(fs.readdirSync(dir).filter(f => f.startsWith('.svg-diagram-tsconfig')), [], 'the temporary config is removed');
});
