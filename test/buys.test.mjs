import test from 'node:test';
import assert from 'node:assert/strict';
import { cycle, cycleText, dueDate, daysUntil, standing, allStandings, resize, changeAmount } from '../app/buys.js';
import { emptyState, readBackup, quickAdds, toCSV, balance, monthTotals } from '../app/core.js';
const buy = (o = {}) => ({ id: 'b', name: 'Phone', first: '2026-01-31', amounts: [1000, 1000, 1000, 1000], before: 0, down: 0, ...o });
const pay = (id, amount, o = {}) => ({ id, type: 'out', amount, account: 'a', date: '2026-02-01', note: '', created: 1, category: 'Installments', buy: 'b', ...o });
const state = (b, txs) => ({ ...emptyState(), accounts: [{ id: 'a', name: 'Bank', kind: 'Bank', last4: '', opening: 0, archived: false, color: 0 }], buys: [b], txs });

test('due dates keep their day and fit short months', () => {
  assert.deepEqual([0, 1, 2, 3, 12, 25].map(i => dueDate('2026-01-31', i)), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2027-01-31', '2028-02-29']);
  assert.equal(daysUntil('2027-01-02', '2026-12-31'), 2); assert.equal(daysUntil('2026-12-30', '2026-12-31'), -1);
});
test('any time cycle: weeks, months or years, monthly unless chosen', () => {
  const at = (first, n, unit) => [0, 1, 2].map(i => dueDate(first, i, { n, unit }));
  assert.deepEqual(at('2026-11-30', 3, 'month'), ['2026-11-30', '2027-02-28', '2027-05-30']); assert.deepEqual(at('2028-02-29', 1, 'year'), ['2028-02-29', '2029-02-28', '2030-02-28']); assert.deepEqual(at('2026-12-25', 2, 'week'), ['2026-12-25', '2027-01-08', '2027-01-22']);
  const b = buy({ every: { n: 1, unit: 'year' } }), s = state(b, []); assert.equal(standing(s, b, '2026-06-01').late, 1); assert.equal(standing(s, b, '2026-06-01').end, '2029-01-31'); assert.deepEqual(readBackup(JSON.stringify(s)), s);
  assert.deepEqual([cycleText(cycle(buy())), cycleText({ n: 3, unit: 'month' })], ['every month', 'every 3 months']);
  for (const every of [null, {}, { n: 0, unit: 'week' }, { n: 1.5, unit: 'month' }, { n: 61, unit: 'month' }, { n: 1, unit: 'day' }]) assert.throws(() => readBackup(JSON.stringify(state(buy({ every }), []))), JSON.stringify(every));
});
test('several payments make one installment, and one payment can cover several', () => {
  const s = standing(state(buy(), [pay('1', 400), pay('2', 600), pay('3', 1500)]), buy(), '2026-02-10');
  assert.deepEqual(s.rows.map(r => [r.status, r.left]), [['paid', 0], ['paid', 0], ['part', 500], ['pending', 1000]]);
  assert.deepEqual([s.done, s.pending, s.paid, s.left, s.next.n], [2, 2, 2500, 1500, 3]);
});
test('late, finished and overpaid', () => {
  let s = standing(state(buy(), [pay('1', 1200)]), buy(), '2026-03-31'); assert.deepEqual([s.late, s.lateAmount, s.rows[1].status, s.rows[2].status], [1, 800, 'late', 'pending']);
  s = standing(state(buy(), [pay('1', 4300)]), buy(), '2027-01-01'); assert.deepEqual([s.pending, s.next, s.left, s.extra, s.late], [0, null, 0, 300, 0]);
});
test('installments paid earlier, and amounts that change', () => {
  const b = buy({ before: 2, amounts: changeAmount([1000, 1000, 1000, 1000], 2, 1300, true) }), s = standing(state(b, [pay('1', 1300)]), b, '2026-02-01');
  assert.deepEqual(b.amounts, [1000, 1000, 1300, 1300]); assert.deepEqual([s.done, s.paid, s.left, s.total], [3, 3300, 1300, 4600]);
  assert.deepEqual(changeAmount([1, 1, 1], 1, 5, false), [1, 5, 1]); assert.deepEqual(resize([1, 2], 4), [1, 2, 2, 2]); assert.deepEqual(resize([1, 2, 3], 2), [1, 2]);
});
test('unfinished and soonest first', () => {
  const st = { ...state(buy(), [pay('1', 4000)]), buys: [buy(), buy({ id: 'c', first: '2026-06-01' }), buy({ id: 'd', first: '2026-05-01' })] };
  assert.deepEqual(allStandings(st, '2026-03-01').map(x => x.buy.id), ['d', 'c', 'b']);
});
test('backups keep purchases, still open older files, and refuse damage', () => {
  const s = state(buy(), [pay('1', 500)]); assert.deepEqual(readBackup(JSON.stringify(s)), s);
  const { buys, ...old } = state(buy(), []); assert.deepEqual(readBackup(JSON.stringify(old)).buys, []);
  assert.equal(readBackup(JSON.stringify({ ...s, buys: [] })).txs[0].buy, undefined);
  for (const o of [{ amounts: [] }, { amounts: [0] }, { amounts: [1.5] }, { before: 9 }, { first: '2026-02-31' }, { first: 'x' }, { name: 1 }, { person: 'nobody' }]) assert.throws(() => readBackup(JSON.stringify(state(buy(o), []))), JSON.stringify(o));
});
test('payments not from an account count here and nowhere else', () => {
  const b = buy({ others: [{ id: 'o1', amount: 1500, date: '2026-01-05', note: 'Fridge given', created: 1 }] }), s = state(b, [pay('1', 700)]), r = standing(s, b, '2026-02-10');
  assert.deepEqual([r.done, r.paid, r.left, r.payments.length], [2, 2200, 1800, 2]);
  assert.equal(balance(s, s.accounts[0]), -700); assert.deepEqual(monthTotals(s, '2026-01'), { in: 0, out: 0 });
  assert.deepEqual(readBackup(JSON.stringify(s)), s); assert.match(toCSV(s), /2026-01-05,outside,15\.00,PKR,,,Installments,,,Fridge given,Phone/);
  const o = b.others[0]; for (const others of [{}, [{ ...o, amount: 0 }], [{ ...o, date: 'x' }], [o, o], [null]]) assert.throws(() => readBackup(JSON.stringify(state(buy({ others }), []))), JSON.stringify(others));
});
test('payments stay out of Quick add and are named in the export', () => {
  const s = state(buy(), [1, 2, 3].map(i => pay(String(i), 5, { note: 'Part' }))); assert.ok(!quickAdds(s, '2026-02-02').some(q => q.label === 'Part')); assert.match(toCSV(s), /Installment for\r\n.*Phone/);
});
