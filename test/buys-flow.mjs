// Installments, end to end. Run: node test/browser.mjs <folder> --buys
import assert from 'node:assert/strict';
export default async function buysFlow({ js, until, nav, click, set, submit, closed, text, saved, errors, shot }) {
  const type = (n, v) => js(`(()=>{const e=document.querySelector('#sheet [name=${n}]');e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}))})()`);
  const err = re => until(`${re}.test(document.querySelector('.err').textContent)`), day = n => js(`(()=>{const d=new Date();d.setDate(d.getDate()+(${n}));return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')})()`);
  await nav(); await click('[data-act=new-account]'); await set('name', 'Main'); await set('bal', '500000'); await submit(); await closed();
  await click('[data-tab=buys]'); await shot('50-empty.png'); await click('[data-act=new-buy]');
  await submit(); await err('/name/'); await type('name', 'New phone'); await submit(); await err('/one installment/'); await type('amount', '10,000'); await type('count', '6'); await type('before', '7'); await type('first', await day(1)); await submit(); await err('/already paid/');
  await type('before', '1'); await type('down', '20000'); assert.match(await js(`document.querySelector('#outcome').innerText`), /PKR 80,000/); await shot('51-form.png'); await submit(); await closed();
  assert.match(await text(), /1 of 6 paid/); await click('[data-act=buy]'); assert.match(await text(), /Left to pay\s+PKR 50,000/); assert.match(await text(), /5 pending/);
  // One installment in two uneven payments.
  await click('[data-act=pay-buy]'); assert.equal(await js(`document.querySelector('#sheet [name=amount]').value`), '10000'); await shot('52-pay.png'); await set('amount', '4000'); await submit(); await closed(); assert.match(await text(), /PKR 6,000 left/); assert.match(await text(), /1 of 6/);
  await click('[data-act=pay-buy]'); assert.equal(await js(`document.querySelector('#sheet [name=amount]').value`), '6000'); await submit(); await closed(); assert.match(await text(), /2 of 6/);
  // One payment covering more than one.
  await click('[data-act=pay-buy]'); await set('amount', '15000'); await submit(); await closed(); assert.match(await text(), /3 of 6/); assert.match(await text(), /PKR 5,000 left/);
  // The amount goes up from number 5 on.
  await click('[data-act=edit-part][data-v="4"]'); await set('amount', '12000'); await click('[data-act=later][data-v=yes]'); await submit(); await closed(); assert.deepEqual((await saved()).buys[0].amounts, [10, 10, 10, 10, 12, 12].map(n => n * 1e5)); await shot('53-page.png');
  await js(`document.querySelector('#toast').classList.remove('on')`); await js('scrollTo(0,520)'); await shot('54-list.png');
  // It is real spending from the account, and editing keeps the link.
  await click('[data-tab=home]'); assert.match(await text(), /PKR 475,000/); assert.match(await text(), /New phone[\s\S]*3 of 6 paid/); await shot('55-home.png');
  await click('[data-tab=activity]'); assert.match(await text(), /New phone/); await click('[data-act=edit-tx]'); await set('note', 'ref 1'); await submit(); await closed(); assert.equal((await saved()).txs.filter(t => t.buy).length, 3);
  // An ordinary payment can be linked afterwards.
  await click('[data-act=add]'); await set('amount', '5000'); await js(`(()=>{const e=document.querySelector('#sheet [name=buy]');e.value=e.options[1].value;e.dispatchEvent(new Event('change',{bubbles:true}))})()`); await submit(); await closed(); assert.equal((await saved()).txs.at(-1).category, 'Installments');
  await nav(); await click('[data-tab=buys]'); assert.match(await text(), /4 of 6 paid/);
  // Late ones are flagged on Home.
  await click('[data-act=buy]'); await click('[data-act=edit-buy]'); await type('first', await day(-135)); await submit(); await closed(); await click('[data-tab=home]'); assert.match(await text(), /late/i); await shot('56-late.png');
  // Finishing, then deleting keeps the payments.
  await click('[data-act=pay-buy]'); await set('amount', '24000'); await submit(); await closed(); await click('[data-tab=buys]'); assert.match(await text(), /Finished[\s\S]*6 of 6 paid/); await click('[data-act=buy]'); assert.match(await text(), /All paid/);
  await click('[data-act=edit-buy]'); await click('[data-act=delete-buy]'); assert.equal((await saved()).buys.length, 1); await click('[data-act=delete-buy]'); await closed(); const s = await saved(); assert.equal(s.buys.length, 0); assert.equal(s.txs.length, 5); assert.ok(s.txs.every(t => !t.buy));
  assert.deepEqual(errors, []); console.log('All installment checks passed');
}
