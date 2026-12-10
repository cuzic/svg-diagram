import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {diagram} from '../lib/dsl-pure.ts';
import {specToDiagram} from '../lib/spec.ts';
import type {DiagramData} from '../lib/types/core.ts';

test('DSL and full spec preserve the diagram language', () => {
  const parts = [{type: 'steps', items: [{title: '申請'}, {title: '承認'}]}];
  for (const lang of ['ja', 'en', undefined] as const) {
    const d: DiagramData = diagram({theme: 'blue', lang});
    assert.equal(d.lang, lang);
    const language = lang === undefined ? {} : {lang};
    assert.equal(specToDiagram({version: 1, title: '利用状況', ...language, parts}).lang, lang);
  }
});

test('diagram rejects an unknown language at runtime', () => {
  assert.throws(() => diagram({theme: 'blue', lang: 'fr' as never}), /lang.*'ja'.*'en'/);
});

test('the published package includes the third-party license notice', () => {
  const {files} = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.ok(files.includes('THIRD_PARTY_NOTICES.md'));
});
