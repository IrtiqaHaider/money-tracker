// Things bought on installments. Payments are ordinary transactions linked with `buy`, of any size and any number.
// `buy.others` holds payments that didn't come from the user's accounts: they count here and nowhere else.
// Their total fills the installments in order, so part payments and extra payments both work.
import { localDate } from './core.js';

export const UNITS = ['week', 'month', 'year'];
/** Missing `every` means monthly. */
export const cycle = buy => buy.every || { n: 1, unit: 'month' };
export const cycleText = ({ n, unit }) => (n === 1 ? `every ${unit}` : `every ${n} ${unit}s`);
/** Installment number i, counted from the first date. Keeps its day, or uses the last day when a month is shorter. */
export function dueDate(first, i, { n, unit } = { n: 1, unit: 'month' }) {
  const [y, m, d] = first.split('-').map(Number);
  if (unit === 'week') return localDate(new Date(y, m - 1, d + i * n * 7));
  i *= unit === 'year' ? n * 12 : n;
  return localDate(new Date(y, m - 1 + i, Math.min(d, new Date(y, m + i, 0).getDate())));
}
export const daysUntil = (date, today) => Math.round((Date.parse(date) - Date.parse(today)) / 864e5);

/** Where one purchase stands. `buy.before` installments were paid before it was added here. */
export function standing(state, buy, today) {
  const payments = [...state.txs.filter(t => t.buy === buy.id), ...(buy.others || []).map(o => ({ ...o, other: true }))], sent = payments.reduce((n, t) => n + t.amount, 0);
  let pool = sent, earlier = 0;
  const rows = buy.amounts.map((amount, i) => {
    let got = amount;
    if (i < buy.before) earlier += amount; else { got = Math.min(pool, amount); pool -= got; }
    const due = dueDate(buy.first, i, cycle(buy)), left = amount - got;
    return { n: i + 1, amount, due, got, left, status: !left ? 'paid' : due < today ? 'late' : got ? 'part' : 'pending' };
  });
  const open = rows.filter(r => r.left), late = rows.filter(r => r.status === 'late');
  return { rows, payments, count: rows.length, done: rows.length - open.length, pending: open.length, next: open[0] || null,
    late: late.length, lateAmount: late.reduce((n, r) => n + r.left, 0), total: buy.amounts.reduce((n, a) => n + a, 0),
    paid: earlier + sent, left: open.reduce((n, r) => n + r.left, 0), extra: pool, end: rows.at(-1).due };
}
/** Unfinished purchases first, soonest due at the top. */
export const allStandings = (state, today) => state.buys.map(buy => ({ buy, ...standing(state, buy, today) }))
  .sort((a, b) => !a.next - !b.next || (a.next && b.next ? a.next.due.localeCompare(b.next.due) : 0));

/** Grows with the latest amount or shortens from the end. */
export const resize = (amounts, count) => Array.from({ length: count }, (_, i) => amounts[i] ?? amounts.at(-1));
export const changeAmount = (amounts, i, amount, later) => amounts.map((a, k) => (k === i || (later && k > i) ? amount : a));
