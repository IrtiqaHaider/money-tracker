import test from 'node:test';
import assert from 'node:assert/strict';
import * as v from '../app/vault.js';
const pw = 'maple river lantern', text = JSON.stringify({ secret: 'PKR 123,456 ₨' });
const made = v.createVault(pw, text);
test('data is unreadable without the password', async () => {
  const { vault } = await made, stored = JSON.stringify(vault); assert.ok(!/secret|123|maple/.test(stored.replace(/"(iv|ct|salt)":"[^"]*"/g, '')));
  assert.equal(await v.unlockWithPassword(vault, 'maple river lanterm'), null); assert.equal(await v.readData(vault, await v.unlockWithPassword(vault, pw)), text);
});
test('Face ID secret unlocks, a different one does not', async () => {
  const { vault, key } = await made, s = v.randomBytes(32), f = await v.addFace(vault, key, v.randomBytes(16), v.randomBytes(32), s);
  assert.equal(await v.readData(f, await v.unlockWithFace(f, s)), text); assert.equal(await v.unlockWithFace(f, v.randomBytes(32)), null); assert.ok(v.parseVault(JSON.stringify(f)).face);
});
test('changing the password shuts out the old one and keeps the data', async () => {
  const { vault, key } = await made, n = await v.setPassword(vault, key, 'another good phrase');
  assert.equal(await v.unlockWithPassword(n, pw), null); assert.equal(await v.readData(n, await v.unlockWithPassword(n, 'another good phrase')), text);
});
test('backups leave Face ID out, open with the password, and tampering is caught', async () => {
  const { vault, key } = await made, f = await v.addFace(vault, key, v.randomBytes(16), v.randomBytes(32), v.randomBytes(32)), file = v.exportBackup(f);
  assert.ok(!file.includes('face')); const b = v.parseBackup(file), k = await v.unlockWithPassword(b, pw); assert.equal(await v.readData(b, k), text);
  const ct = b.data.ct; b.data = { ...b.data, ct: (ct[0] === 'A' ? 'B' : 'A') + ct.slice(1) }; await assert.rejects(v.readData(b, k));
  assert.equal(v.parseBackup('{"version":1}'), null); assert.equal(v.parseBackup('junk'), null); assert.throws(() => v.parseBackup('{"pocket":"encrypted","v":1}'));
  assert.throws(() => v.parseVault(JSON.stringify({ ...vault, pw: { ...vault.pw, iter: 1e12 } }))); // cannot freeze the phone
});
test('every save uses a fresh nonce', async () => { const { vault, key } = await made; const a = await v.saveData(vault, key, text), b = await v.saveData(vault, key, text); assert.notEqual(a.data.iv, b.data.iv); assert.notEqual(a.data.ct, b.data.ct); });
test('weak passwords are refused', () => { for (const p of ['short', '1234567890', 'aaaaaaaaaaaa', 'password123']) assert.ok(v.weakPassword(p), p); assert.equal(v.weakPassword(pw), ''); });
