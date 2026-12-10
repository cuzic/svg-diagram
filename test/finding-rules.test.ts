import assert from 'node:assert/strict';
import test from 'node:test';
import {groupFindings as nodeGroupFindings} from '../lib/dsl.ts';
import type {Finding} from '../lib/dsl.ts';
import {applyFindingAcceptance} from '../lib/finding-rules.ts';
import {groupFindings as browserGroupFindings} from '../lib/web.ts';

test('applyFindingAcceptance records the reason and preserves the message suffix', () => {
  const finding: Finding = {rule: 'doc-width', severity: 'warn', message: '幅が広い'};
  assert.deepEqual(applyFindingAcceptance(finding, {'doc-width': '幅を固定した例'}), {
    ...finding, severity: 'info', message: '幅が広い（許容: 幅を固定した例）', accepted: '幅を固定した例',
  });
  assert.equal(applyFindingAcceptance(finding, undefined), finding);
});

test('groupFindings preserves order within fix, note and accepted in both public entries', () => {
  const fix: Finding[] = [
    {rule: 'doc-width', severity: 'warn', message: '幅が広い'},
    {rule: 'density', severity: 'warn', message: '情報量が多い'},
  ];
  const note: Finding[] = [
    {rule: 'draft-status', severity: 'info', message: '下書き'},
    {rule: 'edge-bends', severity: 'info', message: '曲がりが多い'},
  ];
  const accepted: Finding[] = [
    {rule: 'arrow-labels', severity: 'info', message: 'ラベルがない', accepted: '線が近い'},
    {rule: 'graph-orphan-node', severity: 'warn', message: 'つながらない箱がある', accepted: '注記の箱'},
  ];
  const input = Object.freeze([note[0]!, accepted[0]!, fix[0]!, accepted[1]!, fix[1]!, note[1]!]);
  for (const groupFindings of [nodeGroupFindings, browserGroupFindings]) assert.deepEqual(groupFindings(input), {fix, note, accepted});
});
