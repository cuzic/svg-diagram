// dist/ for pack (Node, not rm / cp, so it runs on Windows too):
//   node scripts/dist-files.ts clean    removes dist/, so a pack builds it from scratch
//   node scripts/dist-files.ts assets   copies the deck viewer's plain .js / .css files, which tsc does not copy
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..'), what = process.argv[2];
if (what === 'clean') fs.rmSync(path.join(root, 'dist'), {recursive: true, force: true});
else if (what === 'assets') {
  const from = path.join(root, 'lib', 'deck-viewer'), to = path.join(root, 'dist', 'lib', 'deck-viewer');
  fs.mkdirSync(to, {recursive: true});
  for (const f of fs.readdirSync(from)) if (/\.(?:js|css)$/.test(f)) fs.copyFileSync(path.join(from, f), path.join(to, f));
} else { console.error('usage: node scripts/dist-files.ts clean|assets'); process.exit(2); }
