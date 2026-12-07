import assert from 'node:assert/strict';
import {test} from 'node:test';
import {causeTree} from '../lib/bands/cause.ts';
import {LayoutBudgetReached, LayoutWorkBudget} from '../lib/layout-work-budget.ts';
import {layoutCauseBand, searchStats} from '../lib/toc.ts';
import type {Roles} from '../lib/types/core.ts';
import {randomCrts} from './helpers/random-crt.ts';

const figure = randomCrts(102)[101]!;
const band = causeTree(figure.nodes, figure.links, {tree: 'crt', dir: figure.dir});
const roles = {body: 14, note: 12} as Roles;
const widthOf = (label: string, size: number) => label.length * size;
const env = {wrap: 'phrase', keepWords: false} as const;

test('0094 D1: 上限と等しい試行は通り、次の試行は始める前に止まる', () => {
  const budget = new LayoutWorkBudget(4);
  budget.add(10);
  assert.equal(budget.used, 0);
  budget.trial(() => budget.add(3));
  assert.equal(budget.used, 4);
  assert.equal(budget.exceeded, false);
  let called = false;
  assert.throws(() => budget.trial(() => { called = true; }), LayoutBudgetReached);
  assert.equal(called, false);
  assert.equal(budget.exceeded, true);
  assert.throws(() => budget.check(), LayoutBudgetReached);
});

test('0094 D1: 計数を加えても図は同じで、上限を超えた後は帯の配置を始めない', () => {
  const normal = layoutCauseBand(band, 0, 0, 1800, widthOf, roles, env);
  const budget = new LayoutWorkBudget(Infinity);
  const measured = layoutCauseBand(band, 0, 0, 1800, widthOf, roles, {...env, work: budget});
  assert.deepEqual(measured, normal);
  assert.ok(budget.used > 0);
  const exact = new LayoutWorkBudget(budget.used);
  assert.deepEqual(layoutCauseBand(band, 0, 0, 1800, widthOf, roles, {...env, work: exact}), normal);
  assert.equal(exact.exceeded, false);
  const short = new LayoutWorkBudget(budget.used - 1);
  try { layoutCauseBand(band, 0, 0, 1800, widthOf, roles, {...env, work: short}); }
  catch (error) { if (!(error instanceof LayoutBudgetReached)) throw error; }
  assert.equal(short.exceeded, true);
  const {layouts} = searchStats;
  assert.throws(() => layoutCauseBand(band, 0, 0, 1800, widthOf, roles, {...env, work: short}), LayoutBudgetReached);
  assert.equal(searchStats.layouts, layouts);
});

test('0094 D2: 簡易の描画は順序と行を探索しない', () => {
  const simplified = {wrap: 'phrase', keepWords: false, work: 'simplified'} as const;
  const {laid, rowSearches} = searchStats;
  layoutCauseBand(band, 0, 0, 1800, widthOf, roles, simplified);
  assert.equal(searchStats.laid - laid, 0);
  assert.equal(searchStats.rowSearches - rowSearches, 0);
});
