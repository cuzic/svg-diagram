import test from 'node:test';
import assert from 'node:assert/strict';
import {cmdLine} from '../lib/win-cmd.ts';

test('cmdLine: the .cmd and every argument quoted, so a path with a space stays one argument; a quote is doubled', () => {
  assert.equal(cmdLine('C:\\Program Files\\nodejs\\tsc.cmd', ['-p', 'C:\\Users\\First Last\\proj\\.svg-diagram-tsconfig.json', '--noEmit']),
    '"C:\\Program Files\\nodejs\\tsc.cmd" "-p" "C:\\Users\\First Last\\proj\\.svg-diagram-tsconfig.json" "--noEmit"');
  assert.equal(cmdLine('tsc.cmd', ['a"b']), '"tsc.cmd" "a""b"');
});
