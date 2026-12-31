// End-to-end check in headless Chrome at iPhone size. Usage: node test/browser.mjs <folder> [--shots or --shots=30,31] [--icons] [--lock | --update | --buys]
// Every check runs either way; --shots also saves screenshots to the folder, which takes much longer. Name a few by number to save only those.
import { spawn } from 'node:child_process';
import { cp, mkdtemp, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const shots = path.resolve(process.argv[2]), icons = process.argv.includes('--icons');
process.env.PORT = '0';
const copy = process.argv.includes('--update') ? await mkdtemp(path.join(os.tmpdir(), 'pocket-app-')) : null;
if (copy) { await cp(new URL('../app/', import.meta.url), copy, { recursive: true }); process.env.APP_DIR = copy; }
const { server } = await import('../serve.mjs');
if (!server.listening) await new Promise(r => server.once('listening', r));
const url = `http://localhost:${server.address().port}/`;
const profile = await mkdtemp(path.join(os.tmpdir(), 'pocket-test-'));
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const guard = setTimeout(() => { console.error('TIMEOUT'); chrome.kill(); process.exit(1); }, 50000);
const errors = [], on = {}; let id = 0; const pending = new Map();
try {
  const ws = await new Promise((ok, no) => { let b = ''; chrome.stderr.on('data', d => { b += d; const m = /ws:\/\/\S+/.exec(b); if (m) ok(m[0]); }); chrome.once('exit', () => no(new Error('Chrome exited: ' + b))); });
  const targets = await (await fetch(`http://${new URL(ws).host}/json`)).json();
  const sock = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise(r => sock.addEventListener('open', r));
  sock.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id) { pending.get(m.id)(m); pending.delete(m.id); }
    on[m.method]?.(m.params);
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description);
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry.text + ' ' + m.params.entry.url); });
  const cmd = (method, params = {}) => new Promise((ok, no) => { pending.set(++id, m => (m.error ? no(new Error(m.error.message)) : ok(m.result))); sock.send(JSON.stringify({ id, method, params })); });
  const js = async expression => { const r = await cmd('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception.description); return r.result.value; };
  const until = async (e, what = e) => { for (let i = 0; i < 100; i++) { if (await js(e).catch(() => false)) return; await new Promise(r => setTimeout(r, 50)); } throw new Error('Never happened: ' + what); };
  const size = (width, height, k = 1) => cmd('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: k, mobile: k > 1 });
  const wanted = process.argv.find(a => a.startsWith("--shots"))?.slice(8).split(","), pictures = f => wanted && (!wanted[0] || wanted.includes(path.basename(f).split("-")[0]));
  const shot = async (file, full) => { if (!(file instanceof URL) && !pictures(file)) return; await new Promise(r => setTimeout(r, 300)); await writeFile(file, Buffer.from((await cmd('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !!full })).data, 'base64')); };
  await cmd('Page.enable'); await cmd('Runtime.enable');
  if (icons) for (const n of [180, 512]) {
    await size(n, n);
    await js(`document.documentElement.innerHTML='<body style="margin:0"><svg style="display:block" width="${n}" height="${n}" viewBox="0 0 100 100"><rect width="100" height="100" fill="#4a5d43"/><path d="M24 28h52v30c0 12-10 19-26 19S24 70 24 58z" fill="#f3e9d6"/><path d="M24 28h52v10H24z" fill="#e2d2b4"/><path d="M27 38h46M28.500 42v16c0 9 8 14.500 21.500 14.500S71.500 67 71.500 58V42" fill="none" stroke="#a8764a" stroke-width="1.8" stroke-dasharray="4 2.600" stroke-linecap="round"/><circle cx="50" cy="38" r="5.500" fill="#b0603a"/><circle cx="48.300" cy="38" r="1" fill="#f3e9d6"/><circle cx="51.700" cy="38" r="1" fill="#f3e9d6"/></svg>'`);
    await shot(new URL(`../app/icon-${n}.png`, import.meta.url));
  }
  await cmd('Log.enable'); await size(390, 844, 2);
  const nav = async () => { await js('window.old=1'); await cmd('Page.navigate', { url }); await until(`!window.old && !!document.querySelector('nav button')`, 'page load'); };
  const click = s => js(`(()=>{const e=document.querySelector(${JSON.stringify(s)});if(!e)throw new Error('missing '+${JSON.stringify(s)});e.click()})()`);
  const set = (n, v) => js(`(()=>{const e=document.querySelector('#sheet [name=${n}]');e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('change',{bubbles:true}))})()`);
  const submit = () => click('#sheet form .btn:not([type=button])');
  const closed = () => until(`!document.querySelector('#sheet').open`, 'sheet closes');
  const text = () => js(`document.querySelector('#view').innerText`);
  const saved = () => js(`JSON.parse(localStorage.getItem('pocket.v1'))`);
  const pick = name => js(`[...document.querySelectorAll('#sheet [name=account] option')].find(o=>o.text===${JSON.stringify(name)}).value`);
  main: {
  if (copy) { await (await import('./update-flow.mjs')).default({ copy, cmd, js, until, nav, click, set, submit, closed, text, errors, shot: n => shot(path.join(shots, n)) }); break main; }
  if (process.argv.includes('--lock')) { await (await import('./lock-flow.mjs')).default({ on, cmd, js, until, nav, click, set, submit, closed, text, saved, errors, profile, shot: n => shot(path.join(shots, n)) }); break main; }
  if (process.argv.includes('--buys')) { await (await import('./buys-flow.mjs')).default({ js, until, nav, click, set, submit, closed, text, saved, errors, shot: n => shot(path.join(shots, n)) }); break main; }
  await nav(); await shot(path.join(shots, '1-welcome.png'));

  for (const [name, bal, last4, owed] of [['HBL', '85000', '1234'], ['Meezan', '120000', ''], ['Easypaisa', '4,500.50', ''], ['JazzCash', '0', ''], ['Cash', '7000', ''], ['Credit card', '15000', '', true], ['<img src=x onerror=alert(1)>', '0', '']]) {
    await click('[data-tab=accounts]'); await click('[data-act=new-account]');
    await set('name', name); await set('bal', bal); await set('last4', last4); if (owed) await click('#sheet [name=owed]'); await submit(); await closed();
  }
  assert.match(await text(), /PKR 201,500\.50/);
  assert.equal(await js(`document.querySelectorAll('#view img').length`), 0, 'names are escaped');
  await click('[data-act=add]'); await submit(); assert.match(await js(`document.querySelector('.err').textContent`), /amount/);
  await set('amount', '2500'); await submit(); assert.match(await js(`document.querySelector('.err').textContent`), /category/);
  await click('[data-act=type][data-v=in]'); await set('amount', '250000'); await click('[data-v=Salary]'); await submit(); await closed();
  await click('[data-act=add]'); await click('[data-act=paste]');
  await set('msg', 'PKR 2,500.00 debited from A/C **1234 at IMTIAZ. Avail Bal PKR 40,000'); await submit();
  assert.equal(await js(`document.querySelector('[name=amount]').value`), '2500'); assert.equal(await js(`document.querySelector('[name=account]').selectedOptions[0].text`), 'HBL');
  await click('[data-v=Groceries]'); await shot(path.join(shots, '2-add.png')); await submit(); await closed();
  await click('[data-act=add]'); await click('[data-act=type][data-v=transfer]'); await set('amount', '10000'); await set('account', await pick('Meezan')); await submit(); await closed();
  let s = await saved(); assert.equal(s.txs.length, 3); assert.notEqual(s.txs[2].to, s.txs[2].account);
  await click('[data-tab=home]'); let t = await text(); assert.match(t, /PKR 449,000\.50/); assert.match(t, /Left over\s+PKR 247,500/);

  // Correcting a balance must not create income or spending.
  await click('[data-tab=accounts]'); await click('[data-act=edit-account]'); await set('bal', '300000'); await submit(); await closed();
  await click('[data-tab=home]'); assert.match(await text(), /Left over\s+PKR 247,500/);
  // Edit, then two-tap delete.
  await click('[data-tab=activity]'); await click('[data-act=edit-tx]'); await click('[data-act=delete-tx]'); assert.equal((await saved()).txs.length, 3); await click('[data-act=delete-tx]'); await closed(); assert.equal((await saved()).txs.length, 2);

  // A fuller history for looking at the layout.
  await js(`(()=>{const s=JSON.parse(localStorage.getItem('pocket.v1'));s.accounts.pop();const d=new Date();let n=0;for(let i=0;i<6;i++){const m=new Date(d.getFullYear(),d.getMonth()-i,1);const p=m.getFullYear()+'-'+String(m.getMonth()+1).padStart(2,'0');const add=(type,amount,category,day,a,note='')=>s.txs.push({id:'s'+n++,type,amount:amount*100,category,date:p+'-'+day,account:s.accounts[a].id,note,created:n});if(i)add('in',250000,'Salary','01',0);add('out',60000,'Rent','02',1);add('out',18000+i*2500,'Bills','05',2,'Electricity');add('out',32000-i*1500,'Groceries','09',0);add('out',9000+i*4000,'Eating out','14',5);add('out',11000,'Transport','20',3)}localStorage.setItem('pocket.v1',JSON.stringify(s))})()`);
  await nav(); await shot(path.join(shots, '3-home.png'), true);
  assert.equal(await js(`document.querySelectorAll('.chart button').length`), 6);
  for (const x of ['activity', 'accounts', 'more']) { if (x === 'more') await click('[data-tab=home]'); await click(`[data-tab=${x}]`); await shot(path.join(shots, `4-${x}.png`)); }
  await cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }, { name: 'prefers-reduced-motion', value: 'reduce' }] }); await click('[data-tab=home]'); await js('scrollTo(0,0)'); await shot(path.join(shots, '5-dark.png'));
  await size(320, 640, 2); for (const x of ['activity', 'accounts', 'people', 'home', 'more']) { await click(`[data-tab=${x}]`); assert.ok(await js('document.documentElement.scrollWidth<=innerWidth'), 'no sideways scroll: ' + x); }

  // A friend whose money you hold, and a cousin you send money to.
  await size(390, 844, 2); await cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
  await click('[data-tab=home]'); assert.match(await text(), /Time for a backup/); const net = /Left over\s+(PKR [\d,.]+)/.exec(await text())[1];
  const person = async (name, bal, mode) => { await click('[data-tab=people]'); await click('[data-act=new-person]'); await set('name', name); await set('bal', bal); await click('[data-act=settles][data-v=' + mode + ']'); await submit(); await closed(); };
  await person('Ali', '20000', 'yes'); await person('Cousin', '', 'no');
  const openPerson = async n => { await click('[data-tab=people]'); await js(`[...document.querySelectorAll('[data-act=person]')].find(b=>b.innerText.includes('${n}')).click()`); };
  const add = async (type, amount, note) => { await click('[data-act=add-for]'); await click('[data-act=type][data-v=' + type + ']'); await set('amount', amount); await set('note', note); };
  await openPerson('Ali'); await add('in', '300000', 'Advance'); assert.ok(await js(`document.querySelector('#sheet [name=owed]').checked`)); await submit(); await closed();
  await add('out', '180000', 'Materials'); await shot(path.join(shots, '6-add-person.png')); await submit(); await closed();
  assert.match(await text(), /You still owe\s+PKR 140,000/); await shot(path.join(shots, '7-friend.png'));
  await click('[data-tab=home]'); assert.ok((await text()).includes(net), 'held money is not income'); assert.match(await text(), /To settle/);
  await openPerson('Cousin'); await add('out', '45000', 'Fridge'); await click('[data-v=Installments]'); await submit(); await closed();
  assert.match(await text(), /Sent in total\s+PKR 45,000/); assert.doesNotMatch(await text(), /owe/i); assert.match(await text(), /What it was for\s+Installments/);
  await click('[data-act=edit-person]'); assert.ok(await js(`document.querySelector('#settle-part').hidden`)); await shot(path.join(shots, '14-record-form.png')); await set('before', '500000'); await submit(); await closed();
  assert.match(await text(), /Sent in total\s+PKR 545,000/); await js(`document.querySelector('#toast').classList.remove('on')`); await shot(path.join(shots, '15-record.png'));
  // A friend with a starting amount and older payments: balances must not move.
  await click('[data-tab=accounts]'); const total = /PKR [\d,.]+/.exec(await text())[0];
  await person('Omar', '900000', 'yes'); await openPerson('Omar'); await add('out', '300000', 'Paid in October'); await set('account', ''); await shot(path.join(shots, '16-past-payment.png')); await submit(); await closed();
  assert.match(await text(), /You still owe\s+PKR 600,000/); assert.match(await text(), /Started with PKR 900,000/); await js(`document.querySelector('#toast').classList.remove('on')`); await shot(path.join(shots, '17-starting.png'));
  await click('[data-tab=accounts]'); assert.equal(/PKR [\d,.]+/.exec(await text())[0], total);
  // Settle it fully so the savings checks below start from free cash.
  await openPerson('Omar'); await add('out', '600000', 'Rest'); await set('account', ''); await submit(); await closed(); assert.match(await text(), /All settled/);
  await click('[data-tab=home]'); assert.ok(!(await text()).includes('Left over\n' + net)); await js('scrollTo(0,0)'); await shot(path.join(shots, '8-home-people.png'));
  await click('[data-tab=people]'); await shot(path.join(shots, '9-people.png'));
  // Savings: an emergency fund, then a car on installments.
  await click('[data-tab=home]'); await click('[data-tab=goals]'); await click('[data-act=new-goal][data-v=emergency]');
  const type = (n, v) => js(`(()=>{const e=document.querySelector('#sheet [name=${n}]');e.value='${v}';e.dispatchEvent(new Event('input',{bubbles:true}))})()`);
  const inMonths = n => { const d = new Date(); const m = new Date(d.getFullYear(), d.getMonth() + n, 1); return m.getFullYear() + '-' + String(m.getMonth() + 1).padStart(2, '0'); };
  assert.equal(await js(`document.querySelector('#sheet [name=months]').value`), '6'); await type('per', '80000'); await type('months', '5'); await type('date', inMonths(3)); assert.match(await js(`document.querySelector('#outcome').innerText`), /400,000/); await shot(path.join(shots, '10-emergency.png')); await submit(); await closed();
  assert.match(await text(), /This month, move/); assert.match(await text(), /Emergency fund/);
  const spent = async () => { await click('[data-tab=home]'); return /Went out\s+(PKR [\d,.]+)/.exec(await text())[1]; };
  const out0 = await spent(); await click('[data-tab=goals]'); await click('[data-act=move]'); await submit(); await closed();
  assert.equal(await spent(), out0, 'saving is not spending'); assert.match(await text(), /Available to spend/); assert.doesNotMatch(await text(), /Saved\s+PKR 0\s/);
  await js(`document.querySelector('#toast').classList.remove('on')`); await shot(path.join(shots, '11-home-savings.png'), true);
  await click('[data-tab=goals]'); assert.match(await text(), /saved this month's amount/);
  await click('.btn[data-act=new-goal]'); assert.equal(await js(`document.querySelector('#sheet [name=price]').value + document.querySelector('#outcome').innerText`), ''); await type('price', '3000000'); await type('deposit', '600000'); assert.match(await js(`document.querySelector('#outcome').innerText`), /20% down/);
  await type('deposit', '900000'); await type('rate', '15'); assert.match(await js(`document.querySelector('#outcome').innerText`), /49,9\d\d a month for 5 years/); await shot(path.join(shots, '12-car.png')); await submit(); await closed();
  assert.equal((await saved()).goals.length, 2); await js(`document.querySelector('#toast').classList.remove('on')`); await shot(path.join(shots, '13-plan.png'), true);
  const order = async () => (await saved()).goals.map(g => g.kind).join();
  assert.equal(await order(), 'emergency,car'); await click('[data-act=raise-goal]'); assert.equal(await order(), 'car,emergency'); assert.match(await text(), /Car\s+9%[\s\S]*Emergency fund\s+0%/);
  await nav(); assert.equal(await order(), 'car,emergency'); await click('[data-tab=goals]'); await click('[data-act=raise-goal]'); assert.equal(await order(), 'emergency,car');
  await size(320, 640, 2); assert.ok(await js('document.documentElement.scrollWidth<=innerWidth'), 'plan fits a small phone'); await size(390, 844, 2);

  // Everyday shortcuts.
  const quick = async n => { await click('[data-tab=home]'); await js(`[...document.querySelectorAll('[data-act=quick]')].find(b=>b.innerText.trim()==='${n}').click()`); };
  const today = async () => Number(/Today PKR ([\d,]+)/.exec(await text())[1].replace(/,/g, ''));
  await click('[data-tab=home]'); const t0 = await today();
  await quick('inDrive'); assert.equal(await js('document.activeElement.name'), 'amount'); await set('amount', '450'); await submit(); await closed();
  await quick('Breakfast'); await set('amount', '320'); await click('[data-act=details]'); assert.equal(await js(`document.querySelector('#sheet [name=amount]').value + document.querySelector('#sheet [name=note]').value`), '320Breakfast'); await submit(); await closed(); await click('[data-tab=home]'); assert.equal(await today(), t0 + 770);
  await quick('inDrive'); await click('[data-act=amount][data-v="450"]'); await shot(path.join(shots, '22-quick-sheet.png')); await submit(); await closed(); assert.equal(await today(), t0 + 1220);
  const last = (await saved()).txs.at(-1); assert.deepEqual([last.category, last.note, last.amount, 'amounts' in last], ['Transport', 'inDrive', 45000, false]);
  await js(`document.querySelector('#toast').classList.remove('on')`); await js(`document.querySelector('.quick').scrollIntoView({block:'center'})`); await shot(path.join(shots, '23-quick.png'));
  await click('[data-tab=activity]'); await js(`(()=>{const e=document.querySelector('#q');e.value='indrive';e.dispatchEvent(new Event('input',{bubbles:true}))})()`); assert.match(await text(), /2 found\s+PKR 900 out/); await js(`(()=>{const e=document.querySelector('#q');e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))})()`);

  // Missed days and insights, on eight weeks of daily spending.
  await click('[data-tab=home]'); assert.match(await text(), /Learning your habits|Spending insights/);
  await js(`(()=>{const s=JSON.parse(localStorage.getItem('pocket.v1')),a=s.accounts[0].id,d=new Date();for(let i=4;i<60;i++){const x=new Date(d.getFullYear(),d.getMonth(),d.getDate()-i),date=x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0');for(const [note,category,amount] of [['Breakfast','Eating out',i===5?3200:320],['inDrive','Transport',450]])s.txs.push({id:'d'+i+note,type:'out',amount:amount*100,account:a,category,note,date,created:i+1})}localStorage.setItem('pocket.v1',JSON.stringify(s))})()`);
  await nav(); assert.match(await text(), /Nothing recorded on/); assert.match(await text(), /inDrive adds up/); assert.match(await text(), /Breakfast on .* cost PKR 3,200/);
  await js('scrollTo(0,0)'); await shot(path.join(shots, '24-missed.png')); await js(`[...document.querySelectorAll('h2')].find(h=>h.innerText==='Spending insights').parentNode.scrollIntoView({block:'center'})`); await shot(path.join(shots, '25-insights.png'));
  await click('[data-act=add-day]'); assert.notEqual(await js(`document.querySelector('#sheet [name=date]').value`), ''); await click('[data-act=close]');
  for (let i = 0; i < 3 && (await js(`!!document.querySelector('[data-act=quiet]')`)); i++) await click('[data-act=quiet]');
  assert.doesNotMatch(await text(), /Nothing recorded on/); assert.ok((await saved()).quiet.length >= 1);

  // Look: choose, keep after reopening, follow or override the phone's dark setting.
  const css = v => js(`getComputedStyle(document.documentElement).getPropertyValue('--${v}').trim()`);
  await click('[data-tab=home]'); await click('[data-tab=more]'); await js('scrollTo(0,0)'); await shot(path.join(shots, '18-look.png'));
  await click('[data-act=theme][data-v=lavender]'); await click('[data-act=fabric][data-v=knit]'); assert.equal(await css('main'), '#5f5080'); await nav(); assert.equal(await css('main'), '#5f5080'); assert.equal((await saved()).look.fabric, 'knit');
  await shot(path.join(shots, '19-lavender.png'));
  const go = async (theme, fabric, mode) => { await click('[data-tab=home]'); await click('[data-tab=more]'); for (const [k, v] of Object.entries({ theme, fabric, mode })) await click(`[data-act=${k}][data-v=${v}]`); await click('[data-tab=home]'); await js('scrollTo(0,0)'); };
  await go('sea', 'corduroy', 'dark'); assert.ok(await js(`document.documentElement.hasAttribute('data-dark')`)); await shot(path.join(shots, '20-sea-dark.png'));
  await go('rose', 'linen', 'light'); assert.ok(!(await js(`document.documentElement.hasAttribute('data-dark')`))); await shot(path.join(shots, '21-rose.png'));
  await go('rose', 'linen', 'auto'); await cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }, { name: 'prefers-reduced-motion', value: 'reduce' }] }); await until(`document.documentElement.hasAttribute('data-dark')`);
  await click('[data-tab=more]'); await click('[data-act=surprise]'); assert.notEqual((await saved()).look.theme, 'rose'); await go('moss', 'herringbone', 'auto');

  await cmd('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: profile });
  // One tap hides amounts on every page, it is remembered, and sheets still work.
  await click('[data-tab=home]'); const seen = /PKR\s*[−-]?\d/; assert.match(await text(), seen);
  // What is owed to others is left out of the big number, and the line below adds up to the accounts.
  const n = s => Number(s.replace(/,/g, '')), side = i => js(`document.querySelectorAll('.flip .side')[${i}].innerText`), sees = i => until(`getComputedStyle(document.querySelectorAll('.flip .side')[${i}]).visibility==='visible' && getComputedStyle(document.querySelectorAll('.flip .side')[${1 - i}]).visibility==='hidden' && document.querySelectorAll('.flip .side')[${1 - i}].inert && !document.querySelectorAll('.flip .side')[${i}].inert`);
  await sees(0); const front = await side(0); assert.doesNotMatch(front, /owe|Saved|All yours/); const tall = await js(`document.querySelector('.flip').offsetHeight`);
  await click('.flip .side:not(.back) .turner'); await sees(1); await new Promise(r => setTimeout(r, 700)); await shot(path.join(shots, '32-back.png')); assert.equal(await js(`document.querySelector('.flip').offsetHeight`), tall, 'same size on both sides');
  const [, all, owe, free, saved0, mine] = /everyday accounts\s+PKR ([\d,.]+)\s+You owe others\s+−PKR ([\d,.]+)\s+Available to spend\s+PKR ([\d,.]+)\s+Saved\s+\+PKR ([\d,.]+)\s+All yours\s+PKR ([\d,.]+)/.exec(await side(1)).map(n); assert.equal(n(/PKR ([\d,.]+)/.exec(front)[1]), free);
  await click('.flip'); await sees(0); await click('.flip .turner'); await sees(1); await click('[data-tab=home]'); await sees(0); await new Promise(r => setTimeout(r, 500));
  assert.equal(owe, 140000); assert.equal(free, all - owe); assert.equal(mine, free + saved0);
  const dataBefore = JSON.stringify(await saved()); await shot(path.join(shots, '30-shown.png')); await click('[data-act=hide]'); assert.equal(await js(`document.activeElement.dataset.act`), undefined, 'no ring after a tap'); assert.equal(await js(`getComputedStyle(document.querySelector('.hero .icon')).backgroundColor`), 'rgba(0, 0, 0, 0)'); await nav();
  await js(`document.querySelectorAll('details').forEach(d=>d.open=true)`); assert.doesNotMatch(await js(`document.querySelector('#view').innerHTML`), seen); assert.match(await text(), /PKR ••••/); await shot(path.join(shots, '31-hidden.png'));
  for (const go of ['activity', 'accounts', 'people']) { await click(`[data-tab=${go}]`); assert.match(await text(), /PKR ••••/, go); assert.doesNotMatch(await js(`document.querySelector('#view').innerHTML`), seen, go); }
  await click('[data-act=person]'); assert.doesNotMatch(await text(), seen); await click('[data-tab=home]'); await click('[data-tab=goals]'); assert.match(await text(), /PKR ••••/); assert.doesNotMatch(await text(), seen);
  await click('[data-tab=activity]'); await js(`(()=>{const q=document.querySelector('#q');q.value='a';q.dispatchEvent(new Event('input',{bubbles:true}))})()`); assert.doesNotMatch(await text(), seen); await js(`(()=>{const q=document.querySelector('#q');q.value='';q.dispatchEvent(new Event('input',{bubbles:true}))})()`);
  await click('[data-tab=accounts]'); await click('[data-act=edit-account]'); assert.match(await js(`document.querySelector('#sheet [name=bal]').value`), /^\d/); await click('[data-act=close]'); await closed();
  await click('[data-tab=home]'); await click('.hero b'); assert.match(await text(), seen); assert.equal(JSON.stringify(await saved()), dataBefore);
  await click('[data-tab=home]'); await click('[data-act=backup]'); await click('[data-act=backup-open]'); await until(`!/Time for a backup/.test(document.querySelector('#view').innerText)`);
  await click('[data-tab=more]');

  // Restore through the real file picker input, then open with the server stopped.
  await js(`(()=>{const d=new DataTransfer();d.items.add(new File([localStorage.getItem('pocket.v1')],'b.json'));const f=document.querySelector('#file');f.files=d.files;f.dispatchEvent(new Event('change',{bubbles:true}))})()`);
  await until(`!!document.querySelector('[data-act=confirm-restore]')`); await click('[data-act=confirm-restore]'); await closed();
  await js('navigator.serviceWorker.ready.then(()=>1)'); await nav(); await until('!!navigator.serviceWorker.controller');
  assert.deepEqual(errors, []);
  server.closeAllConnections(); await new Promise(r => server.close(r));
  await nav(); assert.match(await text(), /Came in/);
  // Damaged data is kept, not overwritten.
  await js(`localStorage.setItem('pocket.v1','{oops')`); await js('window.old=1'); await cmd('Page.navigate', { url }); await until(`!window.old && /couldn't be read/.test(document.body.innerText)`); assert.equal(await js(`localStorage.getItem('pocket.v1')`), '{oops');
  console.log('All browser checks passed');
  }
  await cmd('Browser.close').catch(() => {});
} catch (e) { console.error(e, errors); process.exitCode = 1; chrome.kill(); }
clearTimeout(guard); server.close();
await new Promise(r => (chrome.exitCode !== null || chrome.signalCode ? r() : chrome.once('exit', r)));
await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {});
if (copy) await rm(copy, { recursive: true, force: true }).catch(() => {});
process.exit();
