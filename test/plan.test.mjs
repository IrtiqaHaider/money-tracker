import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../app/core.js';
import * as p from '../app/plan.js';
const R = 100, L = 80000 * R; // one round unit of money
const acc = (id, kind, opening = 0) => ({ id, name: id, kind, last4: '', opening, archived: false, color: 0 });
let n = 0;
const tx = (type, amount, date, x = {}) => ({ id: 't' + n++, type, amount, account: 'bank', date, note: '', created: n, ...(type === 'transfer' || x.owed ? {} : { category: 'Other' }), ...x });
const goal = (id, target, x = {}) => ({ id, name: id, kind: 'other', target, date: '', account: 'save', calc: {}, ...x });
const base = () => ({ ...c.emptyState(), accounts: [acc('bank', 'Bank', 5 * L), acc('save', 'Savings', 0)] });
const history = s => { for (const m of ['2026-10', '2026-11']) s.txs.push(tx('in', 3 * L, m + '-01', { category: 'Salary' }), tx('out', 1.5 * L, m + '-02'), tx('out', 0.25 * L, m + '-09', { category: 'Eating out' })); return s; };

test('usual month: averages full months, skips a half month, falls back to the estimate', () => {
  const s = base(); assert.equal(p.usual(s, '2026-12-31'), null);
  s.plan = { in: 2 * L, out: L }; assert.equal(p.usual(s, '2026-12-31').in, 2 * L);
  s.txs.push(tx('out', L, '2026-11-20')); assert.equal(p.usual(s, '2026-12-31').months, 0);
  const h = history(base()), u = p.usual(h, '2026-12-31');
  assert.deepEqual([u.in, u.out, u.months, p.essentials(u)], [3 * L, 1.75 * L, 2, 1.5 * L]);
});
test('a dated goal lands on time, then the next one starts', () => {
  const s = history(base()); s.goals = [goal('fund', 6 * L, { kind: 'emergency', date: '2027-05' }), goal('car', 8 * L)];
  const a = p.advise(s, '2026-12-31'); // spare is 1.25 units, so 1 is suggested
  assert.equal(a.safe, L); assert.equal(a.goals[0].goal.id, 'fund'); assert.equal(a.goals[0].need, L);
  assert.equal(a.goals[0].eta, '2027-05'); assert.equal(a.goals[1].eta, '2028-01'); // then 8 months for the car
  assert.deepEqual(a.moves, [{ account: 'save', amount: L }]); assert.equal(a.tips.length, 0);
});
test('money already moved this month is not suggested again', () => {
  const s = history(base()); s.goals = [goal('fund', 6 * L, { kind: 'emergency', date: '2027-05' })];
  s.txs.push(tx('transfer', 0.4 * L, '2026-12-05', { to: 'save' }));
  assert.equal(p.savedIn(s, '2026-12'), 0.4 * L); assert.deepEqual(p.advise(s, '2026-12-31').moves, [{ account: 'save', amount: 0.6 * L }]);
  s.txs.push(tx('transfer', 0.6 * L, '2026-12-06', { to: 'save' }));
  const a = p.advise(s, '2026-12-31'); assert.deepEqual(a.moves, []); assert.equal(a.goals[0].now, L); assert.equal(a.goals[0].eta, '2027-05');
  assert.equal(c.monthTotals(s, '2026-12').out, 0);
});
test("never suggests saving money that belongs to someone else", () => {
  const s = history(base()); s.accounts[0].opening = -2 * L; s.people = [{ id: 'f', name: 'F', settles: true, opening: 0, before: 0 }];
  s.txs.push(tx('in', 3 * L, '2026-12-10', { person: 'f', owed: true })); s.goals = [goal('fund', 6 * L)];
  assert.deepEqual(p.split(s), { spend: 3.5 * L, saved: 0, owed: 3 * L, free: 0.5 * L });
  const a = p.advise(s, '2026-12-31'); assert.equal(a.moves[0].amount, 0.5 * L); assert.ok(a.tips.some(t => t.type === 'limited'));
});
test('goals sharing an account fill in the chosen order; older data keeps emergency first', () => {
  const s = base(); s.accounts[1].opening = 7 * L; s.goals = [goal('car', 8 * L), goal('fund', 6 * L, { kind: 'emergency' })];
  assert.deepEqual(p.progress(s).map(g => [g.goal.id, g.have]), [['car', 7 * L], ['fund', 0]]);
  const old = JSON.parse(JSON.stringify(s)); delete old.ranked; const r = c.readBackup(JSON.stringify(old));
  assert.deepEqual(p.progress(r).map(g => [g.goal.id, g.have]), [['fund', 6 * L], ['car', L]]);
  assert.deepEqual(c.readBackup(JSON.stringify(s)).goals.map(g => g.id), ['car', 'fund']);
});
test('late goals and no spare money are said plainly', () => {
  const s = history(base()); s.goals = [goal('fund', 6 * L, { date: '2027-02' })];
  assert.deepEqual(p.advise(s, '2026-12-31').tips.map(t => t.type), ['late', 'trim']);
  s.txs.push(tx('out', 5 * L, '2026-11-15')); const a = p.advise(s, '2026-12-31'); assert.equal(a.safe, 0); assert.deepEqual(a.moves, []); assert.equal(a.tips[0].type, 'nospare');
});
test('car instalments match the standard formula', () => {
  const x = p.carPlan({ price: 30 * L, deposit: 10 * L, years: 5, rate: 15 });
  assert.ok(Math.abs(x.monthly - 38063.9 * R) < 200, x.monthly); assert.equal(x.loan, 20 * L); assert.equal(x.share, 1 / 3);
  assert.equal(p.carPlan({ price: 30 * L, deposit: 12 * L, years: 5, rate: 0 }).monthly, 24000 * R);
  assert.equal(p.carLimit({ deposit: 10 * L, years: 5, rate: 15 }, x.monthly), 30 * L);
});
test('goals survive a backup and bad ones are refused', () => {
  const s = base(); s.plan = { in: L, out: 1 }; s.goals = [goal('fund', 6 * L, { kind: 'emergency', date: '2027-05', calc: { per: L, months: 6 } })];
  assert.deepEqual(c.readBackup(JSON.stringify(s)), s);
  s.goals[0].account = 'nope'; assert.throws(() => c.readBackup(JSON.stringify(s)));
});
