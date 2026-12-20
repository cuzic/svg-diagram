import test from 'node:test';
import assert from 'node:assert/strict';
import {RULE_DOCS} from '../lib/rules.ts';
import {RULE_IDS} from '../lib/rule-ids.ts';

test('RULE_IDS holds exactly the ids of RULE_DOCS (add a new rule\'s id to lib/rule-ids.ts)', () => {
  assert.deepEqual([...RULE_IDS].sort(), Object.keys(RULE_DOCS).sort());
});
