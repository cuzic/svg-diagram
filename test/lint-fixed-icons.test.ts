// lint-svg: the vendor colours of a fixed-colour (pack) icon are the icon's own and are not off-token-color; colours written elsewhere still are.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {box, closeMeasurer, diagram, icon, renderDiagram, row} from '../lib/dsl.ts';
import {stripFixedIcons} from '../lib/icon-svg.ts';

test.after(() => closeMeasurer());

const lint = (svg: string): string => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fixed-icons-lint-'));
  const f = path.join(dir, 'a.svg');
  fs.writeFileSync(f, svg);
  const r = spawnSync(process.execPath, [new URL('../lint-svg.ts', import.meta.url).pathname, f], {encoding: 'utf8'});
  return `${r.stdout}\n${r.stderr}`;
};

const render = async (appearance?: 'auto'): Promise<string> => {
  icon.use({version: 1, icons: {
    badge: {vb: [0, 0, 24], body: '<g><circle cx="12" cy="12" r="9" fill="#8c4fff"/><path d="M6 6h12v12z" fill="#ed7100"/></g>', fixed: true, from: 'pack:demo/badge.svg', license: 'vendor:demo'},
  }});
  try {
    const {svg} = await renderDiagram(diagram({theme: 'blue', ...(appearance ? {appearance} : {})}).add(row([box({icon: 'badge', title: 'ひとつ', body: '本文'})])), {name: 'fixed.svg', budget: 'cacheOnly'});
    return svg;
  } finally { icon.use(undefined); }
};

test('stripFixedIcons removes a fixed icon group with nested groups and keeps the rest', () => {
  const s = '<g data-icon-fixed="true" data-icon="a"><g><rect fill="#111111"/></g><circle fill="#222222"/></g><rect fill="#333333"/>';
  assert.equal(stripFixedIcons(s), '<rect fill="#333333"/>');
  assert.equal(stripFixedIcons('<g data-icon="a"><rect fill="#111111"/></g>'), '<g data-icon="a"><rect fill="#111111"/></g>');
});

test('a fixed-colour pack icon\'s brand colours are not off-token-color', async () => {
  const svg = await render();
  assert.match(svg, /data-icon-fixed="true"/);
  assert.match(svg, /#8c4fff/);
  assert.doesNotMatch(lint(svg), /off-token-color/);
});

test('a colour the author wrote outside the icon is still off-token-color', async () => {
  const svg = await render();
  const bad = svg.replace('</svg>', '<rect x="0" y="0" width="4" height="4" fill="#123abc"/></svg>');
  assert.match(lint(bad), /off-token-color[\s\S]*#123abc/);
  assert.doesNotMatch(lint(bad), /#8c4fff/);
});

test('appearance auto: the dark side does not report the icon\'s vendor colours either, and an outside colour is still reported', async () => {
  const svg = await render('auto');
  assert.match(svg, /data-appearance="auto"/);
  assert.doesNotMatch(lint(svg), /off-token-color/);
  const bad = svg.replace('</svg>', '<rect x="0" y="0" width="4" height="4" fill="#123abc"/></svg>');
  assert.match(lint(bad), /off-token-color[\s\S]*#123abc/);
});
