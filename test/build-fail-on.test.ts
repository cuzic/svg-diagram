// build --fail-on: what makes the lint pass fail the build. The default (advisory) is lint --strict; error lets a build whose lint has only
// advisories exit 0 (a script can tell success from failure), and still shows them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {kitchenPng} from './helpers/png.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const BIN = path.join(ROOT, 'bin/svg-diagram.js');

test('build --fail-on error: advisories alone exit 0 and are shown; the default fails on them; a bad value is refused', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fail-on-'));
  try {
    fs.writeFileSync(path.join(dir, 'k.png'), kitchenPng());
    // boxes over the picture, with lines from them to its marks: the lint says (advisory) that a line crosses a label
    fs.writeFileSync(path.join(dir, 'f.ts'), `import {diagram, image, box, connect} from 'svg-diagram';
export default function define() {
  return diagram({theme: 'blue', width: 800, title: 't', legend: false}).add(
    image('./k.png', {alt: 'x', width: 760, marks: [{id: 'm1', rect: [0.6, 0.0, 0.25, 0.12], label: '1'}, {id: 'm2', rect: [0.63, 0.45, 0.33, 0.32], label: '2'}],
      over: [box({id: 'n1', title: '終わると「Completed」'}), box({id: 'n2', title: '入れた数式の説明'})]}),
    connect('n1', 'm1'), connect('n2', 'm2'),
  );
}
`);
    const build = (...args: string[]) => spawnSync(process.execPath, [BIN, 'build', 'f.ts', '--out', 'f.svg', ...args], {cwd: dir, encoding: 'utf8'});
    const strict = build();
    assert.equal(strict.status, 1, strict.stdout + strict.stderr);
    assert.match(strict.stderr, /✗ lint-svg\.ts --strict が通らない（advisory の指摘で失敗/, 'the header says only advisories failed');
    assert.match(strict.stderr, /✗ --strict: \d+ advisory finding\(s\), 0 error\(s\)/, 'the summary agrees with the exit code');
    assert.doesNotMatch(strict.stderr, /✓ 0 error/);
    const lenient = build('--fail-on', 'error');
    assert.equal(lenient.status, 0, lenient.stdout + lenient.stderr);
    assert.match(lenient.stderr, /advisory/);
    assert.doesNotMatch(lenient.stderr + lenient.stdout, /^✗/m, 'a passing build prints no ✗');
    assert.equal(build('--fail-on', 'warn').status, 2);
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
});
