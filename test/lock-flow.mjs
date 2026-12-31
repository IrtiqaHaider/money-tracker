// The privacy lock, end to end, with a stand-in for Face ID. Run: node test/browser.mjs <folder> --lock
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
export default async function lockFlow({ on, cmd, js, until, nav, click, set, submit, closed, text, saved, errors, profile, shot }) {
  const PW = 'maple river lantern', NEW = 'quiet copper kettle';
  await cmd('WebAuthn.enable');
  await cmd('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, hasPrf: true, isUserVerified: true, automaticPresenceSimulation: true } });
  // Refusals are faked in the page: the stand-in itself locks for good after a few failed looks.
  await cmd("Page.addScriptToEvaluateOnNewDocument", { source: "{const c=navigator.credentials,g=c.get.bind(c);c.get=o=>localStorage.getItem(\"test.noface\")?Promise.reject(new DOMException(\"refused\",\"NotAllowedError\")):g(o)}" });
  const face = ok => js(ok ? "localStorage.removeItem(\"test.noface\")" : "localStorage.setItem(\"test.noface\",\"1\")");
  const err = () => js(`(document.querySelector('#sheet .err')||{}).textContent||''`);
  const reopen = async () => { await js('window.old=1'); await cmd('Page.navigate', { url: await js('location.href') }); await until(`!window.old && !!document.querySelector('#view > *')`); };
  const unlockForm = async p => { await js(`document.querySelector('[data-form=unlock] [name=password]').value=${JSON.stringify(p)}`); await js(`document.querySelector('[data-form=unlock]').requestSubmit()`); };
  const isLocked = `/Pocket is locked/.test(document.body.innerText)`, isOpen = `/Available|Total across/.test(document.body.innerText)`;
  const away = `document.documentElement.hasAttribute('data-away')`;
  const leave = () => js(`Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))`);
  const comeBack = () => js(`delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))`);
  const back = async () => { await until(isLocked.replace('innerText', 'textContent')); await comeBack(); await js('new Promise(r=>setTimeout(r,300))'); if (await js(isLocked)) await click('[data-act=unlock-face]'); await until(`!${away} && ${isOpen}`); };
  const everything = () => js(`JSON.stringify({...localStorage})`);
  const settings = async () => { await click('[data-tab=home]'); await click('[data-tab=more]'); };

  await nav(); await click('[data-act=new-account]'); await set('name', 'Secret Bank'); await set('bal', '98765'); await submit(); await closed();
  assert.match(await everything(), /Secret Bank/);
  // Turning it on: weak, mismatched and unsaved passwords are refused.
  await click('[data-act=lock-setup]'); await set('password', 'short'); await submit(); await until(`/10 characters/.test(document.querySelector('.err').textContent)`);
  await set('password', PW); await set('again', PW + 'x'); await submit(); await until(`/match/.test(document.querySelector('.err').textContent)`);
  await set('again', PW); await submit(); await until(`/Save the password/.test(document.querySelector('.err').textContent)`); await shot('30-setup.png');
  await click('#sheet [name=kept]'); await submit(); await until(`!!document.querySelector('[data-act=face-go]')`);
  assert.doesNotMatch(await everything(), /Secret Bank|98765|maple/); assert.equal(await saved(), null);
  await click('[data-act=face-go]'); await until(`!document.querySelector('#sheet').open || document.querySelector('.err')?.textContent`);
  if (await js(`document.querySelector('#sheet').open`)) { assert.match(await err(), /once more/); await click('[data-act=face-go]'); await closed(); }
  assert.ok(await js(`!!JSON.parse(localStorage.getItem('pocket.vault')).face`));

  // Changes made while unlocked are encrypted and survive; nothing shows while locked.
  await click('[data-tab=accounts]'); await click('[data-act=edit-account]'); await set('bal', '55555'); await submit(); await closed();
  await face(false); await reopen(); await until(isLocked); assert.doesNotMatch(await js('document.documentElement.innerHTML'), /Secret Bank|55,555/); assert.ok(await js(`document.querySelector('#tabs').hidden`)); await shot('31-locked.png');
  await click('[data-act=unlock-face]'); await until(`/didn't unlock/.test(document.body.innerText)`); assert.ok(await js(isLocked));
  await unlockForm('wrong password'); await until(`/Wrong password/.test(document.body.innerText)`);
  await unlockForm(PW); await until(isOpen); assert.match(await text(), /55,555/);
  await face(true); await settings(); await shot('32-settings.png'); await click('[data-act=lock-now]'); await until(isLocked); await click('[data-act=unlock-face]'); await until(isOpen);
  await reopen(); await until(isOpen, 'Face ID on opening');

  // Leaving the app hides it straight away and locks it.
  await settings(); await click('[data-act=after][data-v="0"]'); await until(`document.querySelector('[data-act=after][data-v="0"]').getAttribute('aria-pressed')==='true'`);
  await leave(); assert.ok(await js(away)); await until(isLocked.replace('innerText', 'textContent'));
  // Coming back always shows the lock screen, never just the cover (innerText skips anything hidden).
  await face(false); await comeBack(); await until(`!${away} && ${isLocked}`); assert.ok(await js(`document.querySelector('[data-act=unlock-face]').checkVisibility({visibilityProperty:true})`)); await shot('35-back.png');
  await unlockForm(PW); await until(isOpen);
  await face(true); await js('new Promise(r=>setTimeout(r,3100))'); await leave(); await back(); // Face ID asks by itself
  // Away longer than the chosen time.
  await settings(); await click('[data-act=after][data-v="60"]'); await until(`document.querySelector('[data-act=after][data-v="60"]').getAttribute('aria-pressed')==='true'`);
  await leave(); await comeBack(); await until(`!${away} && !(${isLocked})`); await face(false); await leave(); await js('window.realNow=Date.now;Date.now=()=>realNow.call(Date)+120000'); await comeBack(); await until(`!${away} && ${isLocked}`);
  await js('Date.now=realNow'); await face(true); await click('[data-act=unlock-face]'); await until(isOpen);
  await settings(); await click('[data-act=after][data-v="0"]'); await until(`document.querySelector('[data-act=after][data-v="0"]').getAttribute('aria-pressed')==='true'`);

  // The backup file is encrypted and has no Face ID part.
  await cmd('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: profile }); await settings(); await click('[data-act=backup]');
  let name; for (let i = 0; i < 60 && !name; i++) { name = (await readdir(profile)).find(f => /^pocket-backup.*\.txt$/.test(f)); await new Promise(r => setTimeout(r, 50)); }
  const file = await readFile(path.join(profile, name), 'utf8'); assert.match(file, /"pocket":"encrypted"/); assert.doesNotMatch(file, /Secret|55555|face/);

  // Automatic Google backup, with Google's side faked at the network.
  const got = []; let google = 'ok';
  on['Fetch.requestPaused'] = p => { got.push(p.request.postData || ''); if (google === 'down') return cmd('Fetch.failRequest', { requestId: p.requestId, errorReason: 'ConnectionRefused' });
    cmd('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 200, responseHeaders: [{ name: 'Access-Control-Allow-Origin', value: '*' }], body: Buffer.from(google === 'ok' ? '{"ok":true}' : '<html>Sign in</html>').toString('base64') }); };
  await cmd('Fetch.enable', { patterns: [{ urlPattern: 'https://script.google.com/*' }] });
  await settings(); await click('[data-act=cloud-setup]'); await shot('33-google.png'); await set('url', 'https://evil.example/exec'); await submit(); await until(`/should start with/.test(document.querySelector('.err').textContent)`); assert.equal(got.length, 0);
  google = 'login'; await set('url', 'https://script.google.com/macros/s/AKfycbTEST_-1234567890abcdef/exec'); await submit(); await until(`/set to Anyone/.test(document.querySelector('.err').textContent)`);
  google = 'ok'; await submit(); await closed(); assert.match(got.at(-1), /"pocket":"encrypted".*"device":"[a-z0-9]{4}"/); assert.doesNotMatch(got.join(), /Secret|55555|face|maple/); assert.match(await text(), /On\. Last saved/); await shot('34-google-on.png');
  // A change is sent on leaving, even though the app locks at the same moment.
  let n = got.length; const edit = async v => { await click('[data-tab=accounts]'); await click('[data-act=edit-account]'); await set('bal', v); await submit(); await closed(); };
  await edit('44444'); await leave(); await back(); for (let i = 0; i < 60 && got.length === n; i++) await new Promise(r => setTimeout(r, 50)); assert.equal(got.length, n + 1);
  // Offline: nothing is lost, it says so, and the next try works.
  google = 'down'; await edit('55555'); await leave(); await back(); await settings(); await until(`/Not saved yet/.test(document.body.innerText)`); assert.ok(await js(`JSON.parse(localStorage.getItem('pocket.backup')).dirty`));
  google = 'ok'; await click('[data-act=cloud-now]'); await until(`/On\\. Last saved/.test(document.body.innerText)`); assert.ok(!(await js(`JSON.parse(localStorage.getItem('pocket.backup')).dirty`)));
  errors.splice(0, errors.length, ...errors.filter(e => !/script\.google\.com/.test(e)));

  // Changing the password asks first; then only the new one works.
  await settings(); await click('[data-act=change-password]'); await set('password', 'nope nope nope'); await submit(); await until(`/Wrong/.test(document.querySelector('.err').textContent)`);
  await click('[data-act=check-face]'); await until(`!!document.querySelector('[data-form=new-password]')`); await set('password', NEW); await set('again', NEW); await submit(); await closed();
  await face(false); await click('[data-act=lock-now]'); await until(isLocked); await unlockForm(PW); await until(`/Wrong/.test(document.body.innerText)`); await unlockForm(NEW); await until(isOpen);

  // Repeated guesses are slowed down.
  await settings(); await click('[data-act=lock-now]'); await until(isLocked);
  for (let i = 0; i < 5; i++) { await js(`document.querySelector('#lock-err').textContent=''`); await unlockForm('guess number ' + i); await until(`/Wrong/.test(document.body.innerText)`); }
  await unlockForm(NEW); await until(`/Too many tries/.test(document.body.innerText)`); assert.ok(await js(isLocked));

  // A new phone: erase, restore the encrypted backup with its own password, and stay protected.
  await click('[data-act=cannot-unlock]'); await submit(); await until(`/Type ERASE/.test(document.querySelector('.err').textContent)`); assert.ok(await js(`!!localStorage.getItem('pocket.vault')`));
  await js('window.old=1'); await set('word', 'erase'); await submit(); await until(`!window.old && /Start with your accounts/.test(document.body.innerText)`);
  await click('[data-tab=more]'); await js(`(()=>{const d=new DataTransfer();d.items.add(new File([${JSON.stringify(file)}],'b.txt'));const f=document.querySelector('#file');f.files=d.files;f.dispatchEvent(new Event('change',{bubbles:true}))})()`);
  await until(`!!document.querySelector('[data-form=open-backup]')`); await set('password', NEW); await submit(); await until(`/doesn't open/.test(document.querySelector('.err').textContent)`);
  await set('password', PW); await submit(); await until(`!!document.querySelector('[data-act=confirm-restore]')`); await click('[data-act=confirm-restore]'); await until(`!!document.querySelector('[data-act=face-go]')`); await click('[data-act=close]'); await closed();
  assert.doesNotMatch(await everything(), /Secret Bank/); await click('[data-tab=accounts]'); assert.match(await text(), /Secret Bank[\s\S]*55,555/);

  // Turning it off asks first and gives the data back intact.
  await settings(); await click('[data-act=lock-off]'); await set('password', PW); await submit(); await closed(); assert.equal((await saved()).accounts[0].name, 'Secret Bank'); assert.equal(await js(`localStorage.getItem('pocket.vault')`), null);
  await reopen(); await until(isOpen); assert.deepEqual(errors, []);
  console.log('All lock checks passed');
}
