import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { cloudUrl, readCloud } from '../app/cloud.js';
import { emptyState, readBackup } from '../app/core.js';
const URL1 = 'https://script.google.com/macros/s/AKfycbTEST_-1234567890abcdef/exec';

test('only a real Google script address is accepted', () => {
  assert.equal(cloudUrl(` ${URL1} `), URL1); assert.ok(cloudUrl(URL1.replace('/macros/', '/a/macros/example.com/')));
  for (const bad of ['', 'http' + URL1.slice(5), URL1.replace('/exec', '/dev'), URL1.replace('google.com', 'google.com.evil.io'), URL1 + '?x=1', 'https://evil.io/' + URL1]) assert.equal(cloudUrl(bad), null, bad);
  const s = { ...emptyState(), cloud: { url: URL1, device: 'ab12' } }; assert.deepEqual(readBackup(JSON.stringify(s)), s);
  assert.deepEqual(readCloud({ url: 'https://evil.io/exec', device: 'ab12' }), {});
});

/** A small stand-in for Google Drive, so the script itself is tested too. */
function google() {
  let now = Date.parse('2026-12-31T10:00Z'); const folders = [], props = {};
  const list = a => { let i = 0; return { hasNext: () => i < a.length, next: () => a[i++] }; };
  const folder = name => { const f = { files: [], trashed: false, id: 'f' + folders.length, getId: () => f.id, isTrashed: () => f.trashed,
    getFiles: () => list(f.files.filter(x => !x.trashed)), getFilesByName: n => list(f.files.filter(x => !x.trashed && x.name === n)),
    createFile: (n, text) => { const x = { name: n, text, at: now, trashed: false, getName: () => n, setContent: t => { x.text = t; }, getDateCreated: () => new Date(x.at), setTrashed: v => { x.trashed = v; } }; f.files.push(x); } }; folders.push(f); return f; };
  class FakeDate extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
  const ctx = vm.createContext({ Date: FakeDate, ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => ({ setMimeType: () => JSON.parse(t) }) }, LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Session: { getScriptTimeZone: () => 'UTC' }, Utilities: { formatDate: d => new Date(d.getTime()).toISOString().slice(0, 10) }, PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k], setProperty: (k, v) => { props[k] = v; } }) },
    DriveApp: { createFolder: folder, getFolderById: id => folders.find(f => f.id === id) } });
  vm.runInContext(readFileSync(new URL('../app/google-backup.txt', import.meta.url), 'utf8'), ctx);
  return { folders, post: b => ctx.doPost({ postData: { contents: typeof b === 'string' ? b : JSON.stringify(b) } }), days: n => { now += n * 864e5; } };
}
const sealed = (n, device = 'ab12') => ({ pocket: 'encrypted', v: 1, pw: { n }, data: { n }, device });
test('the Google script: one file a day, earlier days untouched, plain data refused', () => {
  const g = google(); assert.equal(g.post({ pocket: 'hello' }).ok, true); assert.equal(g.folders.length, 1); assert.equal(g.folders[0].files.length, 0);
  g.post(sealed(1)); g.post(sealed(2)); const f = g.folders[0].files; assert.equal(f.length, 1); assert.match(f[0].text, /"n":2/); assert.equal(f[0].name, 'pocket-backup-2026-12-31-ab12.txt');
  g.days(1); g.post(sealed(3)); assert.equal(f.length, 2); assert.match(f[0].text, /"n":2/); g.post(sealed(4, 'zz99')); assert.equal(f.length, 3);
  assert.equal(g.post({ version: 1, accounts: [] }).ok, false); assert.equal(g.post('junk').ok, false); assert.equal(f.length, 3);
  g.post(sealed(5, '../../x')); assert.match(f.at(-1).name, /-main\.txt$/);
  g.folders[0].trashed = true; assert.equal(g.post(sealed(6)).ok, true); assert.equal(g.folders.length, 2);
});
test('the Google script bins only old backups and always keeps ten', () => {
  const g = google(); for (let i = 0; i < 12; i++) { g.post(sealed(i)); g.days(1); } g.days(200); g.post(sealed(99));
  const live = g.folders[0].files.filter(f => !f.trashed); assert.equal(live.length, 10); assert.match(live.at(-1).text, /99/);
});
