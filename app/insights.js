// Spots missed days and unusual spending from your own records. No DOM, nothing leaves the phone.
import { counts, localDate } from './core.js';

export const LEARN_DAYS = 14;
const rupees = n => Math.round(n / 100) * 100; // averages read better without paisa
const MIN = 50000; // ignore differences under 500 rupees
const FIXED = ['Rent', 'Bills', 'Installments', 'Fees', 'Education']; // lumpy by nature, so never "unusual this week"
export const shiftDay = (date, by) => { const [y, m, d] = date.split('-').map(Number); return localDate(new Date(y, m - 1, d + by)); };
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const median = list => { const s = [...list].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** The latest day with nothing recorded: today once it's evening, otherwise one of the last three days. */
export function missedDay(state, today, hour) {
  if (!state.txs.length) return null;
  const done = new Set([...state.txs.map(t => t.date), ...state.quiet]);
  const start = localDate(new Date(Math.min(...state.txs.map(t => t.created)))); // never ask about days before the app was in use
  if (hour >= 18 && !done.has(today)) return today;
  for (let i = 1; i <= 3; i++) { const d = shiftDay(today, -i); if (d >= start && !done.has(d)) return d; }
  return null;
}

export function insights(state, today) {
  const spend = state.txs.filter(t => t.type === 'out' && counts(t) && !t.person && !FIXED.includes(t.category) && t.date <= today);
  const since60 = shiftDay(today, -59);
  const days = new Set([...state.txs.map(t => t.date), ...state.quiet].filter(d => d >= since60 && d <= today)).size;
  if (days < LEARN_DAYS || !spend.length) return { days, ready: false, items: [] };
  const items = [], sum = list => list.reduce((n, t) => n + t.amount, 0);
  const first = spend.reduce((m, t) => (t.date < m ? t.date : m), today), weekStart = shiftDay(today, -6);

  // This week against a usual week, by category.
  const weeks = Math.min(8, Math.floor(daysBetween(first, weekStart) / 7));
  if (weeks >= 2) {
    const from = shiftDay(weekStart, -7 * weeks), week = [];
    for (const category of new Set(spend.map(t => t.category))) {
      const own = spend.filter(t => t.category === category), now = sum(own.filter(t => t.date >= weekStart));
      const usual = rupees(sum(own.filter(t => t.date >= from && t.date < weekStart)) / weeks);
      if (usual) week.push({ category, now, usual, diff: now - usual });
    }
    week.sort((a, b) => b.diff - a.diff);
    items.push(...week.filter(w => w.diff >= MIN && w.now > w.usual * 1.4).slice(0, 2).map(w => ({ type: 'more', ...w })));
    const less = week.at(-1), recorded = new Set([...state.txs.map(t => t.date), ...state.quiet].filter(d => d >= weekStart && d <= today)).size;
    if (less && recorded >= 6 && -less.diff >= MIN && less.now < less.usual * 0.7) items.push({ type: 'less', ...less });
  }

  // One purchase far above what that thing normally costs.
  const key = t => (t.note.trim() || t.category).toLowerCase(), groups = Map.groupBy ? Map.groupBy(spend, key) : spend.reduce((m, t) => m.set(key(t), [...(m.get(key(t)) || []), t]), new Map());
  const odd = [];
  for (const list of groups.values()) if (list.length >= 6) for (const t of list) {
    const usual = median(list.filter(x => x !== t).map(x => x.amount));
    if (t.date >= shiftDay(today, -13) && t.amount > usual * 2.5 && t.amount - usual >= MIN) odd.push({ type: 'single', label: t.note.trim() || t.category, amount: t.amount, usual: rupees(usual), date: t.date });
  }
  items.push(...odd.sort((a, b) => b.amount - b.usual - (a.amount - a.usual)).slice(0, 1));

  // Small things that add up over 30 days.
  const month = [...groups.values()].map(l => l.filter(t => t.date >= shiftDay(today, -29) && t.note.trim())).filter(l => l.length >= 5)
    .map(l => ({ type: 'adds', label: l[0].note.trim(), count: l.length, amount: sum(l) })).sort((a, b) => b.amount - a.amount)[0];
  if (month) items.push(month);

  // The dearest day of the week, once there are four full weeks.
  const full = Math.min(8, Math.floor((daysBetween(first, today) + 1) / 7));
  if (full >= 4) {
    const from = shiftDay(today, 1 - full * 7), per = Array(7).fill(0);
    for (const t of spend) if (t.date >= from) per[new Date(`${t.date}T12:00`).getDay()] += t.amount / full;
    const top = per.indexOf(Math.max(...per)), rest = (per.reduce((a, b) => a + b, 0) - per[top]) / 6;
    if (per[top] > rest * 1.6 && per[top] - rest >= MIN) items.push({ type: 'weekday', day: top, amount: rupees(per[top]), rest: rupees(rest) });
  }
  return { days, ready: true, items: items.slice(0, 4) };
}
