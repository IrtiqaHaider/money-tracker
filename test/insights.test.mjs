import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, readBackup } from '../app/core.js';
import { insights, missedDay, shiftDay } from '../app/insights.js';
const today = '2026-12-31'; let n = 0; // a Thursday
const at = d => new Date(`${d}T12:00`).getTime();
const tx = (date, amount, note, category = 'Eating out', x = {}) => ({ id: 'i' + n++, type: 'out', amount: amount * 100, account: 'a', date, note, category, created: at(date), ...x });
const base = () => ({ ...emptyState(), accounts: [{ id: 'a', name: 'A', kind: 'Bank', last4: '', opening: 0, archived: false, color: 0 }] });
const steady = (days, s = base()) => { for (let i = days - 1; i >= 0; i--) s.txs.push(tx(shiftDay(today, -i), 300, 'Breakfast'), tx(shiftDay(today, -i), 400, 'inDrive', 'Transport')); return s; };
const types = s => insights(s, today).items.map(i => i.type);

test('missed days: tonight, recent gaps, quiet days, and never before first use', () => {
  const s = base(); assert.equal(missedDay(s, today, 21), null);
  s.txs.push(tx('2026-12-29', 100, 'x')); assert.equal(missedDay(s, today, 9), '2026-12-30'); assert.equal(missedDay(s, today, 21), today);
  s.quiet = [today, '2026-12-30']; assert.equal(missedDay(s, today, 21), null);
  assert.deepEqual(readBackup(JSON.stringify(s)), s);
});
test('waits until it has two weeks of days', () => { assert.deepEqual(insights(steady(13), today), { days: 13, ready: false, items: [] }); assert.equal(insights(steady(14), today).ready, true); });
test('steady spending raises no alarm, only what adds up', () => {
  const r = insights(steady(56), today); assert.deepEqual(r.items, [{ type: 'adds', label: 'inDrive', count: 30, amount: 1200000 }]);
});
test('a heavy week and a dear single purchase are flagged with the right figures', () => {
  const s = steady(56); s.txs.push(tx('2026-12-29', 3000, 'Breakfast'));
  const [more, single] = insights(s, today).items;
  assert.deepEqual(more, { type: 'more', category: 'Eating out', now: 510000, usual: 210000, diff: 300000 });
  assert.deepEqual(single, { type: 'single', label: 'Breakfast', amount: 300000, usual: 30000, date: '2026-12-29' });
});
test('rent, money for people and transfers never count as unusual', () => {
  const s = steady(56), before = types(s); s.people = [{ id: 'p', name: 'B', settles: false, opening: 0, before: 0 }];
  s.txs.push(tx('2026-12-30', 90000, '', 'Rent'), tx('2026-12-30', 50000, '', 'Family', { person: 'p' }), { ...tx('2026-12-30', 90000, ''), type: 'transfer', to: 'b' });
  assert.deepEqual(types(s), before);
});
test('a dear weekday and a lighter week are noticed', () => {
  const s = steady(56); for (let i = 6; i < 56; i += 7) s.txs.push(tx(shiftDay(today, -i), 2500, 'Dinner'));
  const w = insights(s, today).items.find(i => i.type === 'weekday'); assert.deepEqual([w.day, w.amount, w.rest], [5, 320000, 70000]);
  const l = steady(56); l.txs = l.txs.filter(t => t.category !== 'Transport' || t.date < '2026-12-25'); assert.equal(insights(l, today).items.find(i => i.type === 'less').category, 'Transport');
});
