// After `vite build`: writes .br and .gz copies of the text assets so the API
// server can send them compressed without compressing on every request.
// (index.html is skipped: the server fills in link previews per page.)
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const dist = new URL('../dist/', import.meta.url).pathname;
const TEXT = /\.(js|css|svg|json|txt|xml|webmanifest)$/;

const files = (dir) => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : [join(dir, n)]));

let before = 0;
let after = 0;
for (const file of files(dist).filter((f) => TEXT.test(f))) {
  const data = readFileSync(file);
  if (data.length < 1024) continue; // not worth it
  const br = brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: data.length } });
  writeFileSync(`${file}.br`, br);
  writeFileSync(`${file}.gz`, gzipSync(data, { level: 9 }));
  before += data.length;
  after += br.length;
}
console.log(`precompressed: ${Math.round(before / 1024)} kB → ${Math.round(after / 1024)} kB (brotli)`);
