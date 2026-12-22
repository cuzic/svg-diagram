import path from 'node:path';
import {gzipSync} from 'node:zlib';
import {build} from 'esbuild';

const root = path.resolve(import.meta.dirname, '..');

const {outputFiles: [bundle]} = await build({
  absWorkingDir: root, entryPoints: ['lib/web.ts'], bundle: true, write: false,
  minify: true, format: 'esm', platform: 'browser',
});
if (!bundle) throw new Error('./browser のバンドルがありません。esbuild の設定を確認してください');
const bytes = bundle.contents.byteLength;
const gzip = gzipSync(bundle.contents).byteLength;

console.log('入口         バイト   gzip (バイト)');
console.log(`./browser ${String(bytes).padStart(8)} ${String(gzip).padStart(14)}`);
