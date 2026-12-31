// Savings goals and suggestions: plain arithmetic on your own records. No DOM, nothing leaves the phone.
import { balance, byCategory, monthTotals, personBalance, shiftMonth } from './core.js';

export const FLEXIBLE = ['Eating out', 'Shopping', 'Fun'];
export const KEEP_BACK = 0.2; // share of your usual leftover that is never suggested for saving
const STEP = 50000; // suggestions are rounded to 500 rupees
const roundDown = n => Math.floor(n / STEP) * STEP, roundUp = n => Math.ceil(n / STEP) * STEP;
const isSavings = a => a?.kind === 'Savings';
const monthsBetween = (a, b) => (b.slice(0, 4) - a.slice(0, 4)) * 12 + (b.slice(5, 7) - a.slice(5, 7));

/** Moved from everyday accounts into savings in a month, minus anything taken back out. */
export function savedIn(state, month, accountId = null) {
  const kind = new Map(state.accounts.map(a => [a.id, isSavings(a)]));
  let sum = 0;
  for (const t of state.txs) {
    if (t.type !== 'transfer' || !t.date.startsWith(month) || kind.get(t.account) === kind.get(t.to)) continue;
    const into = kind.get(t.to), id = into ? t.to : t.account;
    if (!accountId || id === accountId) sum += into ? t.amount : -t.amount;
  }
  return sum;
}

/** Everyday money, savings, and how much of the everyday money you owe to other people. */
export function split(state) {
  const r = { spend: 0, saved: 0, owed: 0, free: 0 };
  for (const a of state.accounts) if (!a.archived) r[isSavings(a) ? 'saved' : 'spend'] += balance(state, a);
  for (const p of state.people) r.owed += Math.max(0, -personBalance(state, p));
  r.free = r.spend - r.owed;
  return r;
}

/** A usual month: the average of up to three full recorded months, or the user's own estimate until there is one. */
export function usual(state, today) {
  const cur = today.slice(0, 7);
  const first = state.txs.filter(t => t.type !== 'transfer' && !t.owed).reduce((m, t) => (t.date < m ? t.date : m), '9999-12-31');
  const start = +first.slice(8) <= 5 ? first.slice(0, 7) : first.startsWith('9999') ? cur : shiftMonth(first.slice(0, 7), 1); // skip a month joined halfway
  const months = [-1, -2, -3].map(n => shiftMonth(cur, n)).filter(m => m >= start).filter(m => { const t = monthTotals(state, m); return t.in || t.out; });
  if (!months.length) return state.plan ? { ...state.plan, months: 0, cats: {} } : null;
  const r = { in: 0, out: 0, months: months.length, cats: {} };
  for (const m of months) {
    const t = monthTotals(state, m); r.in += t.in; r.out += t.out;
    for (const c of byCategory(state, m, 'out')) r.cats[c.category] = (r.cats[c.category] || 0) + c.amount;
  }
  const mean = n => Math.round(n / months.length / 100) * 100; // whole rupees
  r.in = mean(r.in); r.out = mean(r.out);
  for (const c in r.cats) r.cats[c] = mean(r.cats[c]);
  return r;
}
export const essentials = u => u.out - FLEXIBLE.reduce((n, c) => n + (u.cats[c] || 0), 0);

/** Goals are in the user's own priority order; those sharing an account are filled from the top down. */
function fill(state, potOf) {
  const pots = new Map(state.accounts.map(a => [a.id, Math.max(0, potOf(a))]));
  return state.goals.map(goal => {
    const have = Math.min(goal.target, pots.get(goal.account) || 0);
    pots.set(goal.account, (pots.get(goal.account) || 0) - have);
    return { goal, have, left: goal.target - have };
  });
}
export const progress = state => fill(state, a => balance(state, a));

/** What to move this month, when each goal lands, and what is worth knowing. */
export function advise(state, today) {
  const cur = today.slice(0, 7), u = usual(state, today), now = progress(state);
  const spare = u ? u.in - u.out : 0, safe = Math.max(0, roundDown(spare * (1 - KEEP_BACK)));
  // Plan from the start of the month, so money already moved this month isn't suggested twice.
  const goals = fill(state, a => balance(state, a) - savedIn(state, cur, a.id)).map((g, i) => {
    const n = g.goal.date ? Math.max(1, monthsBetween(cur, g.goal.date) + 1) : 0;
    return { ...g, now: now[i].have, nowLeft: now[i].left, need: n ? roundUp(g.left / n) : 0, share: 0, eta: null };
  });
  const left = goals.map(g => g.left);
  for (let k = 0; k < 600 && safe && left.some(Boolean); k++) {
    let pot = safe;
    goals.forEach((g, i) => {
      const put = Math.min(left[i], pot, g.need || Infinity);
      if (!k) g.share = put;
      left[i] -= put; pot -= put;
      if (!left[i] && !g.eta && g.left) g.eta = shiftMonth(cur, k);
    });
  }
  const { free } = split(state), byAccount = new Map();
  for (const g of goals) byAccount.set(g.goal.account, (byAccount.get(g.goal.account) || 0) + g.share);
  let cash = Math.max(0, free), limited = false;
  const moves = [];
  for (const [account, share] of byAccount) {
    const want = share - Math.max(0, savedIn(state, cur, account)), amount = Math.min(want, cash);
    if (amount < want) limited = true;
    if (amount >= 100) { moves.push({ account, amount: Math.floor(amount / 100) * 100 }); cash -= amount; }
  }
  const late = goals.filter(g => g.nowLeft && g.goal.date && u && (!g.eta || g.eta > g.goal.date));
  const tips = [];
  if (u && spare <= 0 && goals.length) tips.push({ type: 'nospare', amount: -spare });
  for (const g of late) if (safe) tips.push({ type: 'late', goal: g.goal, eta: g.eta, need: g.need });
  if (limited) tips.push({ type: 'limited', amount: Math.max(0, free) });
  if (u?.months) {
    const [cat, avg] = FLEXIBLE.map(c => [c, u.cats[c] || 0]).sort((a, b) => b[1] - a[1])[0];
    if ((late.length || spare <= 0) && avg > u.out * 0.02) tips.push({ type: 'trim', category: cat, amount: avg, frees: roundDown(avg / 5) || Math.round(avg / 5) });
    const high = byCategory(state, cur, 'out').map(c => ({ ...c, over: c.amount - (u.cats[c.category] || 0) }))
      .filter(c => u.cats[c.category] && c.over > u.cats[c.category] * 0.3 && c.over > u.out * 0.05).sort((a, b) => b.over - a.over)[0];
    if (high) tips.push({ type: 'high', category: high.category, amount: high.over });
  }
  return { usual: u, spare, safe, goals, moves, limited, tips };
}

/** Instalments on a reducing balance, the way banks normally quote them. */
export function carPlan({ price, deposit, years, rate }) {
  const loan = Math.max(0, price - deposit), n = years * 12, r = rate / 1200;
  const monthly = Math.ceil((r ? (loan * r) / (1 - (1 + r) ** -n) : loan / n) / 100) * 100;
  return { loan, monthly, markup: Math.max(0, monthly * n - loan), total: deposit + monthly * n, share: price ? deposit / price : 0 };
}
/** The dearest car whose instalment fits a monthly budget with this deposit. */
export function carLimit({ deposit, years, rate }, monthly) {
  const n = years * 12, r = rate / 1200;
  return Math.floor((deposit + (r ? (monthly * (1 - (1 + r) ** -n)) / r : monthly * n)) / 1e6) * 1e6;
}
