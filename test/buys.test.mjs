import test from 'node:test';
import assert from 'node:assert/strict';
import { dueDate, daysUntil, standing, allStandings, resize, changeAmount } from '../app/buys.js';
import { emptyState, readBackup, quickAdds, toCSV } from '../app/core.js';
const buy = (o = {}) => ({ id: 'b', name: 'Phone', first: '2026-01-31', amounts: [1000, 1000, 1000, 1000], before: 0, down: 0, ...o });
const pay = (id, amount, o = {}) => ({ id, type: 'out', amount, account: 'a', date: '2026-02-01', note: '', created: 1, category: 'Installments', buy: 'b', ...o });
const state = (b, txs) => ({ ...emptyState(), accounts: [{ id: 'a', name: 'Bank', kind: 'Bank', last4: '', opening: 0, archived: false, color: 0 }], buys: [b], txs });

test('due dates keep their day and fit short months', () => {
  assert.deepEqual([0, 1, 2, 3, 12, 25].map(i => dueDate('2026-01-31', i)), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2027-01-31', '2028-02-29']);
  assert.equal(daysUntil('2027-01-02', '2026-12-31'), 2); assert.equal(daysUntil('2026-12-30', '2026-12-31'), -1);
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
test('payments stay out of Quick add and are named in the export', () => {
  const s = state(buy(), [1, 2, 3].map(i => pay(String(i), 5, { note: 'Part' }))); assert.ok(!quickAdds(s, '2026-02-02').some(q => q.label === 'Part')); assert.match(toCSV(s), /Installment for\r\n.*Phone/);
});
