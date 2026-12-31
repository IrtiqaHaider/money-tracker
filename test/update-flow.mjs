// New versions arrive without losing anything. Run: node test/browser.mjs <folder> --update
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
export default async function updateFlow({ copy, js, until, nav, click, set, submit, closed, text, errors, shot }) {
  const release = async v => { for (const [f, re, to] of [['app.js', /const VERSION = \d+/, `const VERSION = ${v}`], ['sw.js', /'pocket-\d+'/, `'pocket-${v}'`]]) { const p = path.join(copy, f), s = await readFile(p, 'utf8'); assert.match(s, re); await writeFile(p, s.replace(re, to)); } };
  const find = () => js(`navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>1)`);
  const active = v => until(`caches.keys().then(k=>k.join()==='pocket-${v}')`, `version ${v} active`);
  const settings = async () => { await click('[data-tab=home]'); await click('[data-tab=more]'); };
  await nav(); await js('navigator.serviceWorker.ready.then(()=>1)'); await until('!!navigator.serviceWorker.controller'); await nav();
  await click('[data-act=new-account]'); await set('name', 'Kept Bank'); await set('bal', '777'); await submit(); await closed();

  await settings(); await shot('40-about.png'); await click('[data-act=check-update]'); await until(`/latest version/.test(document.querySelector('#toast').textContent)`);
  // The button fetches and opens the new version.
  await release(901); await js('window.old=1'); await click('[data-act=check-update]'); await until(`!window.old && !!document.querySelector('nav button')`, 'updated by button'); assert.match(await text(), /777/); await settings(); assert.match(await text(), /Version 901/);

  // Typing is never interrupted; the update is offered afterwards.
  await js('new Promise(r=>setTimeout(r,8100))'); await click('[data-tab=accounts]'); await click('[data-act=new-account]'); await set('name', 'Half typed'); await js('window.old=1');
  await release(902); await find(); await active(902); await js('new Promise(r=>setTimeout(r,300))'); assert.ok(await js('window.old===1')); assert.equal(await js(`document.querySelector('#sheet [name=name]').value`), 'Half typed');
  await click('[data-act=close]'); await closed(); await click('[data-tab=home]'); assert.match(await text(), /Update ready/); await shot('41-ready.png'); await click('[data-act=update-now]'); await until(`!window.old && !!document.querySelector('nav button')`); await settings(); assert.match(await text(), /Version 902/);

  // Locked: it updates by itself. Unlocked: it waits.
  await click('[data-act=lock-setup]'); await set('password', 'maple river lantern'); await set('again', 'maple river lantern'); await click('#sheet [name=kept]'); await submit(); await until(`!!document.querySelector('[data-act=face-go]')||!document.querySelector('#sheet').open`); if (await js(`document.querySelector('#sheet').open`)) await click('[data-act=close]'); await closed();
  await js('window.old=1'); await release(903); await find(); await active(903); await until(`/Update ready/.test(document.body.innerText)`); assert.ok(await js('window.old===1'));
  await click('[data-act=lock-now]'); await until(`!window.old && /Pocket is locked/.test(document.body.innerText)`, 'updated once locked');
  await js(`document.querySelector('[data-form=unlock] [name=password]').value='maple river lantern'`); await js(`document.querySelector('[data-form=unlock]').requestSubmit()`); await until(`/777/.test(document.body.innerText)`); await settings(); assert.match(await text(), /Version 903/);
  assert.deepEqual(errors, []); console.log('All update checks passed');
}
