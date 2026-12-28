// A project whose package.json has no "type" (what `pnpm add` alone makes): sources build without Node's MODULE_TYPELESS_PACKAGE_JSON
// warning (lib/resolve-hook.ts), and a CommonJS .ts helper there still loads as CommonJS.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

const BIN = path.join(import.meta.dirname, '..', 'bin', 'svg-diagram.js');

test('build / check in a package without "type": no MODULE_TYPELESS_PACKAGE_JSON warning; a CommonJS .ts helper still works', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'typeless-'));
  try {
    fs.writeFileSync(path.join(dir, 'package.json'), '{"name": "x", "private": true}\n');
    fs.writeFileSync(path.join(dir, 'count.ts'), 'const count: number = 3;\nmodule.exports = {count};\n');
    fs.writeFileSync(path.join(dir, 'flow.ts'), `import {diagram, flowchart} from 'svg-diagram';
import helper from './count.ts';

export default function define() {
  return diagram({theme: 'blue', title: \`手順 \${helper.count}\`}).add(
    flowchart([{id: 'a', kind: 'terminator', label: '申請'}, {id: 'b', label: '確認する'}], [{from: 'a', to: 'b'}]),
  );
}
`);
    for (const args of [['build', 'flow.ts', '--out', 'flow.svg'], ['check', '--strict', 'flow.ts']]) {
      const r = spawnSync(process.execPath, [BIN, ...args], {cwd: dir, encoding: 'utf8'});
      assert.equal(r.status, 0, `${args.join(' ')}: ${r.stdout}${r.stderr}`);
      assert.doesNotMatch(r.stderr, /MODULE_TYPELESS_PACKAGE_JSON/, args.join(' '));
    }
    assert.match(fs.readFileSync(path.join(dir, 'flow.svg'), 'utf8'), /手順 3/);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('a CommonJS .ts helper with import type / export type lines and a dynamic import() stays CommonJS', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'typeless-cjs-'));
  try {
    fs.writeFileSync(path.join(dir, 'package.json'), '{"name": "x", "private": true}\n');
    fs.writeFileSync(path.join(dir, 'lazy.ts'), "import type {Stats} from 'node:fs';\nexport type N = number;\nconst later = () =>\n  import('node:path');\nconst s: Stats | null = null;\nmodule.exports = {count: 2, later, s};\n");
    fs.writeFileSync(path.join(dir, 'flow.ts'), `import {diagram, flowchart} from 'svg-diagram';
import helper from './lazy.ts';

export default () => diagram({theme: 'blue', title: \`手順 \${helper.count}\`}).add(flowchart([{id: 'a', label: '申請'}], []));
`);
    const r = spawnSync(process.execPath, [BIN, 'build', 'flow.ts', '--out', 'flow.svg'], {cwd: dir, encoding: 'utf8'});
    assert.equal(r.status, 0, r.stdout + r.stderr);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});
