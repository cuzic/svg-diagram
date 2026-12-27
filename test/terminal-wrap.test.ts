// terminal() (ADR 0137 D1, D3): the characters a command may hold, its quotes read per shell, where a long command breaks, and how
// output breaks. Widths are one per character here, so the limits read as character counts.
import test from 'node:test';
import assert from 'node:assert/strict';
import {badCharacter, scanCommand, unitText, wrapCommand, wrapOutput, type CmdUnit} from '../lib/terminal-wrap.ts';
import type {TerminalChunk, TerminalShell} from '../lib/types/terminal.ts';

const w = (s: string): number => [...s].length;
const units = (cmd: string | TerminalChunk[], shell: TerminalShell = 'bash') => scanCommand(typeof cmd === 'string' ? [cmd] : cmd, shell);
const texts = (cmd: string | TerminalChunk[], shell: TerminalShell = 'bash') => units(cmd, shell).units.map(unitText);
const lines = (r: ReturnType<typeof wrapCommand>) => 'lines' in r ? r.lines.map(l => l.map((u, i) => (i ? u.gap : '') + unitText(u)).join('')) : r;

test('a command breaks only at spaces outside quotes and outside slots', () => {
  assert.deepEqual(texts('acme set "a b" c'), ['acme', 'set', '"a b"', 'c']);
  assert.deepEqual(texts(['acme config set user.name "', {slot: 'Taro Yamada'}, '"']), ['acme', 'config', 'set', 'user.name', '"Taro Yamada"']);
  assert.deepEqual(texts(['acme --user ', {slot: 'Taro Yamada'}]), ['acme', '--user', 'Taro Yamada']);
  assert.equal(units(['acme --user ', {slot: 'Taro Yamada'}]).slotSpace, true);
  assert.equal(units(['acme --user "', {slot: 'Taro Yamada'}, '"']).slotSpace, false);
  // the slot's characters stay marked as a slot inside the unit
  const quoted = units(['acme config set user.name "', {slot: 'Taro Yamada'}, '"']).units.at(-1) as CmdUnit;
  assert.deepEqual(quoted.segs, [{s: '"'}, {s: 'Taro Yamada', slot: true}, {s: '"'}]);
  assert.deepEqual(texts('echo "it\'s done" now'), ['echo', '"it\'s done"', 'now']);
});

test('quotes and escapes are read per shell', () => {
  assert.deepEqual(texts('echo "a \\" b" c'), ['echo', '"a \\" b"', 'c']);
  assert.deepEqual(texts('echo a\\ b c'), ['echo', 'a\\ b', 'c']);
  assert.deepEqual(texts("echo 'a \\' b", 'bash'), ['echo', "'a \\'", 'b']); // no escape inside '…' in bash
  assert.deepEqual(texts('echo "a `" b" c', 'powershell'), ['echo', '"a `" b"', 'c']);
  assert.deepEqual(texts('echo "a "" b" c', 'powershell'), ['echo', '"a "" b"', 'c']);
  assert.deepEqual(texts("echo 'a '' b' c", 'powershell'), ['echo', "'a '' b'", 'c']);
  assert.deepEqual(texts("echo don't stop", 'cmd'), ['echo', "don't", 'stop']); // ' is an ordinary character in cmd
  assert.deepEqual(texts('echo "a "" b" c', 'cmd'), ['echo', '"a "" b"', 'c']);
  assert.deepEqual(texts('echo a^ b c', 'cmd'), ['echo', 'a^ b', 'c']);
  assert.equal(units("echo don't", 'bash').error, "引用符 ' が閉じていない(9 字目): 閉じるか、引用符をエスケープする");
  assert.equal(units('echo "a', 'cmd').error, '引用符 " が閉じていない(6 字目): 閉じるか、引用符をエスケープする');
});

test('a trailing comment is refused in bash and PowerShell, not in cmd; # inside a word is not a comment', () => {
  assert.match(units('acme run # later').error ?? '', /comment の行か note/);
  assert.match(units('acme run # later', 'powershell').error ?? '', /comment の行か note/);
  assert.equal(units('acme run # later', 'cmd').error, undefined);
  assert.equal(units('acme run a#b "#x" \\#y').error, undefined);
});

test("after $( $' and --% nothing is broken, and quotes are not read", () => {
  assert.deepEqual(texts('acme run $(acme get "a b") x y'), ['acme', 'run', '$(acme get "a b") x y']);
  assert.deepEqual(texts("acme echo $'a b' c"), ['acme', 'echo', "$'a b' c"]);
  assert.deepEqual(texts('acme run --% a "b c', 'powershell'), ['acme', 'run', '--% a "b c']);
});

test('the characters drawn and copied must be the same: control, format and odd spaces, curly quotes, emoji', () => {
  for (const [s, re] of [['a\nb', /U\+000A/], ['a\rb', /U\+000D/], ['a\u0007b', /U\+0007/], ['a\u0085b', /U\+0085/], ['a‮b', /U\+202E/],
    ['a​b', /U\+200B/], ['a﻿b', /U\+FEFF/], ['a\u{E0041}b', /U\+E0041/], ['a b', /空白に見える.*U\+00A0/], ['a b', /U\+2028/]] as const) {
    assert.match(badCharacter(s, 'cmd') ?? '', re, JSON.stringify(s));
    assert.match(badCharacter(s, 'out') ?? '', re, JSON.stringify(s));
  }
  assert.match(badCharacter('a\tb', 'out') ?? '', /タブ/);
  assert.equal(badCharacter('“a”', 'cmd'), '“ は曲がった引用符: " に直す');
  assert.equal(badCharacter('“a”', 'out'), undefined);
  assert.match(badCharacter('acme 🚀', 'cmd') ?? '', /絵文字/);
  assert.match(badCharacter('🚀>', 'prompt') ?? '', /絵文字/);
  assert.equal(badCharacter('done 🚀', 'out'), undefined);
});

test('wrapping: one line when the whole command fits; else the first line to `first`, the others to `rest`; the spaces at a break go', () => {
  const u = units('aaaa bbbb   cccc dddd').units;
  assert.deepEqual(lines(wrapCommand(u, w, 21, 19, 17)), ['aaaa bbbb   cccc dddd']);
  // 'aaaa bbbb   cccc' is 16: it fits a first line of 16 exactly, not of 15
  assert.deepEqual(lines(wrapCommand(u, w, 20, 16, 14)), ['aaaa bbbb   cccc', 'dddd']);
  assert.deepEqual(lines(wrapCommand(u, w, 20, 15, 14)), ['aaaa bbbb', 'cccc dddd']);
  assert.deepEqual(lines(wrapCommand(u, w, 20, 15, 8)), ['aaaa bbbb', 'cccc', 'dddd']);
  // a unit longer than a continuation line is an error, whatever line it would land on
  const r = wrapCommand(units('aaaa "bb bb bb"').units, w, 10, 8, 8);
  assert.ok('tooLong' in r && unitText(r.tooLong) === '"bb bb bb"');
});

test('output breaks at spaces, and inside a word that does not fit; the first line keeps its indent', () => {
  assert.deepEqual(wrapOutput('NAME   STATE   AGE', w, 12), ['NAME   STATE', 'AGE']);
  assert.deepEqual(wrapOutput('abcdefghij', w, 4), ['abcd', 'efgh', 'ij']);
  assert.deepEqual(wrapOutput('  indented line here', w, 12), ['  indented', 'line here']);
  assert.deepEqual(wrapOutput('', w, 4), ['']);
});

test('a command inside double quotes, a comment after an operator, an escaped space, spaces at the end (review of U1)', () => {
  // "$(…)" holds quotes of its own: nothing after it is read or broken, and its inner quotes are no error
  assert.deepEqual(texts('echo "v: $(acme get "a b" --x)"'), ['echo', '"v: $(acme get "a b" --x)"']);
  assert.equal(units('echo "$(echo "it\'s")"').error, undefined);
  assert.deepEqual(texts('echo "v: $(acme get "a b")"', 'powershell'), ['echo', '"v: $(acme get "a b")"']);
  assert.deepEqual(texts('echo "v: `acme get "a b"`" x'), ['echo', '"v: `acme get "a b"`" x']);
  // bash and PowerShell read `#` after ; & | ( as a comment too
  for (const c of ['echo a;#b c d', 'echo a&&#b c', 'echo a|#b c']) assert.match(units(c).error ?? '', /注釈/, c);
  assert.equal(units('echo a;#b', 'cmd').error, undefined);
  // an escaped space does not start a word
  assert.equal(units('echo a\\ #b').error, undefined);
  // spaces at the end stay with the last word
  assert.deepEqual(lines(wrapCommand(units('aaaa bbbb   ').units, w, 10, 8, 8)), ['aaaa', 'bbbb   ']);
});

test('round 2: an unclosed quote after a stop inside it, and where PowerShell and bash start a comment', () => {
  for (const [c, sh] of [['echo "abc $(date) more', 'bash'], ['echo "abc `date` more', 'bash'], ['echo "abc $(Get-Date) more', 'powershell']] as const) assert.match(units(c, sh).error ?? '', /引用符 " が閉じていない/, c);
  assert.equal(units('echo "v: $(acme get "a b")"').error, undefined);
  for (const c of ['Write-Output a,#b c', 'Write-Output "x"#b c', "Write-Output 'x'#b c", 'Write-Output @(1)#b c', 'echo {#b} c']) assert.match(units(c, 'powershell').error ?? '', /注釈/, c);
  assert.match(units('(echo a)#b c').error ?? '', /注釈/);
  for (const c of ['echo a#b', 'echo "x"#b', 'echo $#', 'echo ${#x}']) assert.equal(units(c).error, undefined, c);
  assert.equal(units('echo a"x"#b', 'powershell').error, undefined, 'a quote inside a word does not end it');
});
