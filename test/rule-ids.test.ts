import test from 'node:test';
import assert from 'node:assert/strict';
import {RULE_DOCS} from '../lib/rules.ts';
import {DECK_RULE_IDS, RULE_IDS} from '../lib/rule-ids.ts';
import {DECK_RULE_DOCS} from '../lib/deck-rules.ts';

test('RULE_IDS holds exactly the ids of RULE_DOCS (add a new rule\'s id to lib/rule-ids.ts)', () => {
  assert.deepEqual([...RULE_IDS].sort(), Object.keys(RULE_DOCS).sort());
});

test('DECK_RULE_IDS holds exactly the ids of DECK_RULE_DOCS', () => {
  assert.deepEqual([...DECK_RULE_IDS].sort(), Object.keys(DECK_RULE_DOCS).sort());
});
