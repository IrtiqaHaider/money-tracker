import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
const read = f => readFileSync(new URL('../app/' + f, import.meta.url), 'utf8');
test('the shown version matches the cached one, and every script works offline', () => {
  const sw = read('sw.js'); assert.equal(/VERSION = (\d+)/.exec(read('app.js'))[1], /'pocket-(\d+)'/.exec(sw)[1]);
  for (const f of readdirSync(new URL('../app/', import.meta.url))) if (/\.(js|css|txt)$/.test(f) && f !== 'sw.js') assert.ok(sw.includes(`'${f}'`), f);
});
