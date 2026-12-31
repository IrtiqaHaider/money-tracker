import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../app/core.js';

const acc = (id, name, opening = 0, x = {}) => ({ id, name, kind: 'Bank', last4: '', opening, archived: false, color: 0, ...x });
const tx = (id, type, amount, account, date, x = {}) => ({ id, type, amount, account, date, note: '', created: 1, ...(type === 'transfer' ? {} : { category: 'Other' }), ...x });
const sample = () => ({ ...c.emptyState(), people: [{ id: 'p', name: 'Ali', settles: true, opening: -5000, before: 0 }], accounts: [acc('a', 'HBL', 100000), acc('b', 'Easypaisa', 0)], txs: [
  tx('1', 'in', 5000000, 'a', '2026-12-01', { category: 'Salary' }), tx('2', 'out', 120050, 'a', '2026-12-05', { category: 'Bills' }),
  tx('3', 'transfer', 1000000, 'a', '2026-12-06', { to: 'b' }), tx('4', 'out', 30000, 'b', '2026-11-30') ] });

test('amounts', () => {
  for (const [s, v] of [['1,250.50', 125050], ['0.1', 10], ['12,5', 1250], ['1,250', 125000], ['1,00,000', 10000000], ['.5', 50], ['', null], ['.', null], ['-5', null], ['abc', null], ['1.234', null], ['99999999999999', null]])
    assert.equal(c.parseAmount(s), v, s);
});
test('transfers move balances but are not income or spending', () => {
  const s = sample();
  assert.deepEqual(c.monthTotals(s, '2026-12'), { in: 5000000, out: 120050 });
  assert.equal(c.balance(s, s.accounts[0]), 100000 + 5000000 - 120050 - 1000000);
  assert.equal(c.balance(s, s.accounts[1]), 970000);
  assert.equal(c.totalBalance(s), 100000 + 5000000 - 120050 - 30000);
});
test('money to settle moves balances but is not income or spending', () => {
  const s = sample(), before = c.monthTotals(s, '2026-12'), total = c.totalBalance(s);
  const owed = (id, type, amount) => { const t = tx(id, type, amount, 'a', '2026-12-10', { person: 'p', owed: true }); delete t.category; return t; };
  s.txs.push(owed('5', 'in', 10000000), owed('6', 'out', 4000000));
  assert.equal(c.personBalance(s, s.people[0]), -5000 - 10000000 + 4000000); // you owe
  assert.deepEqual(c.monthTotals(s, '2026-12'), before);
  assert.equal(c.totalBalance(s), total + 6000000);
  s.txs.push(owed('7', 'out', 7000000));
  assert.equal(c.personBalance(s, s.people[0]), 995000); // overpaid, so they owe
  s.txs.push(tx('8', 'out', 2500000, 'a', '2026-12-11', { person: 'p', category: 'Installments' })); // record only
  assert.equal(c.personBalance(s, s.people[0]), 995000);
  assert.equal(c.monthTotals(s, '2026-12').out, before.out + 2500000);
  assert.deepEqual(c.personMonths(s, 'p'), [{ month: '2026-12', in: 10000000, out: 13500000 }]);
  assert.deepEqual(c.readBackup(JSON.stringify(s)), s);
});
test('past payments settle a debt without touching account balances', () => {
  const s = sample(); s.people[0].opening = -90000000; const total = c.totalBalance(s), month = c.monthTotals(s, '2026-10');
  s.txs.push({ id: '9', type: 'out', amount: 40000000, account: '', date: '2026-10-03', note: '', created: 1, person: 'p', owed: true });
  assert.equal(c.personBalance(s, s.people[0]), -50000000); assert.equal(c.totalBalance(s), total); assert.deepEqual(c.monthTotals(s, '2026-10'), month);
  assert.deepEqual(c.readBackup(JSON.stringify(s)), s);
  delete s.txs.at(-1).person; delete s.txs.at(-1).owed; assert.throws(() => c.readBackup(JSON.stringify(s)));
});
test('backups made before People existed still restore', () => { const s = sample(); delete s.people; assert.deepEqual(c.readBackup(JSON.stringify(s)).people, []); });
test('accounts saved before colours existed get one', () => { const s = sample(); s.accounts.forEach(a => delete a.color); assert.deepEqual(c.readBackup(JSON.stringify(s)).accounts.map(a => a.color), [0, 1]); });
test('shortcuts start with everyday costs and learn from use', () => {
  const s = sample(), today = '2026-12-31', labels = () => c.quickAdds(s, today).map(q => q.label);
  assert.deepEqual(labels(), ['Breakfast', 'Meal', 'Chaye', 'inDrive']);
  const add = (note, amount, date, x = {}) => s.txs.push(tx('q' + s.txs.length, 'out', amount, 'b', date, { note, category: 'Transport', ...x }));
  add('indrive', 45000, '2026-12-28'); add('inDrive', 60000, '2026-12-30'); add('InDrive ', 45000, '2026-12-29');
  const q = c.quickAdds(s, today)[0]; assert.deepEqual([q.label, q.count, q.amounts, q.account], ['inDrive', 3, [60000, 45000], 'b']);
  add('Chai', 8000, '2026-12-30', { category: 'Eating out' }); add('Chai', 8000, '2026-12-30'); assert.ok(!labels().includes('Chai')); add('Chai', 8000, '2026-12-31', { category: 'Eating out' }); assert.ok(labels().includes('Chai'));
  for (const d of ['2026-08-01', '2026-08-02', '2026-08-03']) add('Old habit', 100, d); assert.ok(!labels().includes('Old habit'));
  assert.equal(c.spentOn(s, '2026-12-31'), 8000);
});
test('months cross years', () => { assert.equal(c.shiftMonth('2026-12', 1), '2027-01'); assert.equal(c.shiftMonth('2026-01', -1), '2025-12'); });
test('bank messages', () => {
  const accounts = [acc('a', 'HBL', 0, { last4: '1234' }), acc('b', 'Easypaisa')];
  const cases = [
    ['PKR 2,500.00 debited from A/C **1234 at IMTIAZ. Avail Bal PKR 40,000.00', { amount: 250000, type: 'out', account: 'a' }],
    ['Dear customer, your balance is Rs. 9,000. Rs. 500 received in Easypaisa', { amount: 50000, type: 'in', account: 'b' }],
    ['You have sent Rs.1500 to ALI. Fee Rs.10', { amount: 150000, type: 'out', account: null }],
    ['Salary of 150,000 PKR credited to 00991234', { amount: 15000000, type: 'in', account: 'a' }],
    ['Your OTP is 123456', { amount: null, type: null, account: null }],
    ['Avl Bal: PKR 500', { amount: null, type: null, account: null }],
  ];
  for (const [m, want] of cases) assert.deepEqual(c.parseMessage(m, accounts, [{ id: 'p', name: 'Ali' }]), { person: /ALI/.test(m) ? 'p' : null, ...want }, m);
});
test('backup round-trips and rejects bad data', () => {
  assert.deepEqual(c.readBackup(JSON.stringify(sample())), sample());
  for (const change of [s => { s.txs[0].account = 'zzz'; }, s => { s.txs[0].amount = '5'; }, s => { s.txs[2].to = 'a'; }, s => { s.version = 9; }, s => { s.txs[0].person = 'zzz'; }, s => { s.txs[0].owed = true; }, s => { s.txs[2].person = 'p'; }, s => { s.accounts[1].id = 'a'; }]) {
    const s = sample(); change(s); assert.throws(() => c.readBackup(JSON.stringify(s)));
  }
  assert.throws(() => c.readBackup('hello'));
});
test('csv escapes quotes and formulas', () => {
  const s = sample(); s.txs = [tx('1', 'out', 100, 'a', '2026-12-01', { note: '=1+1, "x"' })];
  assert.match(c.toCSV(s), /"'=1\+1, ""x""",$/);
});
